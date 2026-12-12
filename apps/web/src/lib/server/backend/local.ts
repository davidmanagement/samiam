import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  MAX_CHARACTERS_PER_USER,
  err,
  isValidEmail,
  normalizeEmail,
  ok,
  validateDisplayName,
  validatePassword,
  type AppUser,
  type Character,
  type CharacterInput,
  type CharacterSummary,
} from "@samiam/shared";
import type { Backend, SessionTokens } from "./types";

/**
 * Local development store: a single JSON file. Zero cost, zero setup.
 * Not for production: single process, no email verification, no backups.
 */

interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

interface StoredCharacter extends Character {
  ownerId: string;
}

interface DbShape {
  version: 1;
  users: StoredUser[];
  sessions: StoredSession[];
  characters: StoredCharacter[];
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const empty = (): DbShape => ({ version: 1, users: [], sessions: [], characters: [] });

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, 64, (e, key) => (e ? reject(e) : resolve(key))),
  );
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const toAppUser = (u: StoredUser): AppUser => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  createdAt: u.createdAt,
});

const toCharacter = (c: StoredCharacter): Character => {
  const copy: Partial<StoredCharacter> = structuredClone(c);
  delete copy.ownerId;
  return copy as Character;
};

const toSummary = (c: StoredCharacter): CharacterSummary => ({
  id: c.id,
  name: c.name,
  tagline: c.tagline || null,
  visibility: c.visibility,
  createdAt: c.createdAt,
  appearance: { ...c.appearance },
});

class JsonFileStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string) {}

  private async load(): Promise<DbShape> {
    try {
      return JSON.parse(await fs.readFile(this.file, "utf8")) as DbShape;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return empty();
      throw e;
    }
  }

  private async save(db: DbShape): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = this.file + "." + process.pid + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    await fs.rename(tmp, this.file);
  }

  /** Serializes all access within this process so concurrent requests don't clobber each other. */
  run<T>(fn: (db: DbShape) => T | Promise<T>, write: boolean): Promise<T> {
    const next = this.queue.then(async () => {
      const db = await this.load();
      const result = await fn(db);
      if (write) await this.save(db);
      return result;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}

export function createLocalBackend(file: string): Backend {
  const store = new JsonFileStore(file);

  const newSession = (db: DbShape, userId: string): SessionTokens => {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    db.sessions = db.sessions.filter((s) => Date.parse(s.expiresAt) > now);
    db.sessions.push({ tokenHash: hashToken(token), userId, expiresAt: new Date(now + SESSION_TTL_MS).toISOString() });
    return { accessToken: token };
  };

  const findUser = (db: DbShape, tokens: SessionTokens) => {
    const h = hashToken(tokens.accessToken);
    const session = db.sessions.find((s) => s.tokenHash === h && Date.parse(s.expiresAt) > Date.now());
    return session ? db.users.find((u) => u.id === session.userId) : undefined;
  };

  return {
    mode: "local",
    auth: {
      async signUp({ email, password, displayName }) {
        const normalized = normalizeEmail(email);
        if (!isValidEmail(normalized)) return err("Please enter a valid email address.");
        const pwError = validatePassword(password);
        if (pwError) return err(pwError);
        const nameError = validateDisplayName(displayName);
        if (nameError) return err(nameError);
        const salt = randomBytes(16);
        const hash = await scrypt(password, salt);
        return store.run((db) => {
          if (db.users.some((u) => u.email === normalized)) {
            return err("An account with this email already exists. Try logging in.");
          }
          const user: StoredUser = {
            id: randomUUID(),
            email: normalized,
            displayName: displayName.trim(),
            passwordHash: hash.toString("hex"),
            salt: salt.toString("hex"),
            createdAt: new Date().toISOString(),
          };
          db.users.push(user);
          return ok({ status: "signed-in" as const, tokens: newSession(db, user.id) });
        }, true);
      },

      async signIn(email, password) {
        const normalized = normalizeEmail(email);
        const user = await store.run((db) => db.users.find((u) => u.email === normalized), false);
        // Always run scrypt so response time doesn't reveal whether the email exists.
        const salt = user ? Buffer.from(user.salt, "hex") : randomBytes(16);
        const hash = await scrypt(password, salt);
        if (!user || !timingSafeEqual(hash, Buffer.from(user.passwordHash, "hex"))) {
          return err("Email or password is incorrect.");
        }
        return ok(await store.run((db) => newSession(db, user.id), true));
      },

      async signOut(tokens) {
        const h = hashToken(tokens.accessToken);
        await store.run((db) => {
          db.sessions = db.sessions.filter((s) => s.tokenHash !== h);
        }, true);
      },

      async getUser(tokens) {
        const user = await store.run((db) => findUser(db, tokens), false);
        return user ? toAppUser(user) : null;
      },
    },
    data: {
      async listCharacters(ctx) {
        return store.run(
          (db) =>
            db.characters
              .filter((c) => c.ownerId === ctx.user.id)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map(toSummary),
          false,
        );
      },

      async getCharacter(ctx, id) {
        return store.run((db) => {
          const c = db.characters.find((x) => x.id === id && x.ownerId === ctx.user.id);
          return c ? toCharacter(c) : null;
        }, false);
      },

      async createCharacter(ctx, input: CharacterInput) {
        return store.run((db) => {
          if (db.characters.filter((c) => c.ownerId === ctx.user.id).length >= MAX_CHARACTERS_PER_USER) {
            return err("You've reached the limit of " + MAX_CHARACTERS_PER_USER + " characters. Delete one to make room.");
          }
          const now = new Date().toISOString();
          const stored: StoredCharacter = {
            ...structuredClone(input),
            id: randomUUID(),
            ownerId: ctx.user.id,
            visibility: "private",
            createdAt: now,
            updatedAt: now,
            fictionalConfirmed: true,
          };
          db.characters.push(stored);
          return ok(toCharacter(stored));
        }, true);
      },

      async updateCharacter(ctx, id, input: CharacterInput) {
        return store.run((db) => {
          const idx = db.characters.findIndex((x) => x.id === id && x.ownerId === ctx.user.id);
          if (idx < 0) return err("That character no longer exists.");
          const prev = db.characters[idx];
          db.characters[idx] = {
            ...structuredClone(input),
            id: prev.id,
            ownerId: prev.ownerId,
            visibility: prev.visibility,
            createdAt: prev.createdAt,
            updatedAt: new Date().toISOString(),
            fictionalConfirmed: true,
          };
          return ok(toCharacter(db.characters[idx]));
        }, true);
      },

      async deleteCharacter(ctx, id) {
        return store.run((db) => {
          const before = db.characters.length;
          db.characters = db.characters.filter((x) => !(x.id === id && x.ownerId === ctx.user.id));
          return db.characters.length < before ? ok(undefined) : err("That character no longer exists.");
        }, true);
      },

      async updateProfile(ctx, patch) {
        const nameError = validateDisplayName(patch.displayName);
        if (nameError) return err(nameError);
        return store.run((db) => {
          const user = db.users.find((u) => u.id === ctx.user.id);
          if (!user) return err("Account not found.");
          user.displayName = patch.displayName.trim();
          return ok(toAppUser(user));
        }, true);
      },
    },
  };
}
