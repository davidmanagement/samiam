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
  type ChatMessageRecord,
  type Conversation,
  type MemoryItem,
  type UsageRecordInput,
} from "@samiam/shared";
import { effectivePlanId, FOUNDER_PROVIDER_PREFIX, type SubscriptionRecord } from "@samiam/payments";
import { usageRowCostMicros } from "../budget";
import { generateTotpSecret, otpauthUri, verifyTotp } from "../security/totp";
import { titleFrom, validateMessageCap } from "./common";
import type { Backend, SessionTokens, SignOutScope } from "./types";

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
  dailyMessageCap?: number | null;
  /** Authenticator-app factors (two-step login). */
  factors?: StoredFactor[];
}

interface StoredFactor {
  id: string;
  name: string;
  secret: string;
  verified: boolean;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  /** 2 once a second factor has been verified for this session (or the account has none). */
  aal?: 1 | 2;
}

interface StoredCharacter extends Character {
  ownerId: string;
}

interface StoredConversation extends Conversation {
  ownerId: string;
}

interface StoredMessage extends ChatMessageRecord {
  inputTokens?: number;
  outputTokens?: number;
  costMicros?: number;
}

interface StoredMemory extends MemoryItem {
  ownerId: string;
}

interface StoredUsage extends Omit<UsageRecordInput, "conversationId" | "kind"> {
  kind: UsageRecordInput["kind"] | "voice";
  conversationId: string;
  /** Text-to-speech characters, for kind "voice" rows. */
  chars?: number;
  id: string;
  ownerId: string;
  createdAt: string;
}

interface StoredSubscription extends SubscriptionRecord {
  updatedAt: string;
}

interface StoredPass {
  keyHash: string;
  userId: string;
  licenseKey: string;
  verifiedAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

interface DbShape {
  version: 1;
  subscriptions?: StoredSubscription[];
  passes?: StoredPass[];
  users: StoredUser[];
  sessions: StoredSession[];
  characters: StoredCharacter[];
  conversations: StoredConversation[];
  messages: StoredMessage[];
  memories: StoredMemory[];
  usage: StoredUsage[];
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const empty = (): DbShape => ({ version: 1, users: [], sessions: [], characters: [], conversations: [], messages: [], memories: [], usage: [] });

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
  dailyMessageCap: u.dailyMessageCap ?? null,
});

const strip = <T extends { ownerId: string }>(row: T): Omit<T, "ownerId"> => {
  const copy: Partial<T> = { ...row };
  delete copy.ownerId;
  return copy as Omit<T, "ownerId">;
};

const toMessage = (m: StoredMessage): ChatMessageRecord => ({
  id: m.id,
  conversationId: m.conversationId,
  role: m.role,
  content: m.content,
  createdAt: m.createdAt,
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
      // Files from earlier phases lack the chat collections; fill them in.
      return { ...empty(), ...(JSON.parse(await fs.readFile(this.file, "utf8")) as Partial<DbShape>) } as DbShape;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return empty();
      throw e;
    }
  }

  private async save(db: DbShape): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = this.file + "." + process.pid + "." + randomUUID() + ".tmp";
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

type Store = Pick<JsonFileStore, "run">;
const STORES = Symbol.for("samiam.localJsonStores");

/**
 * One store (and one write queue) per file for the whole process. Next.js can bundle this module into
 * several server chunks (pages, server actions, route handlers); without this they would write concurrently.
 */
function storeFor(file: string): Store {
  const g = globalThis as typeof globalThis & { [STORES]?: Map<string, Store> };
  const stores = (g[STORES] ??= new Map<string, Store>());
  let store = stores.get(file);
  if (!store) {
    store = new JsonFileStore(file);
    stores.set(file, store);
  }
  return store;
}

export function createLocalBackend(file: string): Backend {
  const store = storeFor(file);

  const newSession = (db: DbShape, userId: string, aal: 1 | 2 = 2): SessionTokens => {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    db.sessions = db.sessions.filter((s) => Date.parse(s.expiresAt) > now);
    db.sessions.push({ tokenHash: hashToken(token), userId, aal, expiresAt: new Date(now + SESSION_TTL_MS).toISOString() });
    return { accessToken: token };
  };

  const findSession = (db: DbShape, tokens: SessionTokens) => {
    const h = hashToken(tokens.accessToken);
    return db.sessions.find((s) => s.tokenHash === h && Date.parse(s.expiresAt) > Date.now());
  };

  const verifiedFactors = (u: StoredUser) => (u.factors ?? []).filter((f) => f.verified);

  /** A user with two-step login on only counts as signed in once the session has passed the second factor. */
  const findUser = (db: DbShape, tokens: SessionTokens) => {
    const session = findSession(db, tokens);
    const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
    if (!user || !session) return undefined;
    if (verifiedFactors(user).length > 0 && session.aal !== 2) return undefined;
    return user;
  };

  const checkPassword = async (user: StoredUser | undefined, password: string): Promise<boolean> => {
    // Always run scrypt so response time doesn't reveal whether the email exists.
    const salt = user ? Buffer.from(user.salt, "hex") : randomBytes(16);
    const hash = await scrypt(password, salt);
    return Boolean(user) && timingSafeEqual(hash, Buffer.from((user as StoredUser).passwordHash, "hex"));
  };

  return {
    mode: "local",
    rateLimit: null,
    auth: {
      async signUp({ email, password, displayName }) {
        const normalized = normalizeEmail(email);
        if (!isValidEmail(normalized)) return err("Please enter a valid email address.");
        const pwError = validatePassword(password, { email: normalized, displayName });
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
        if (!(await checkPassword(user, password)) || !user) return err("Email or password is incorrect.");
        const factor = verifiedFactors(user)[0];
        if (factor) {
          const tokens = await store.run((db) => newSession(db, user.id, 1), true);
          return ok({ status: "mfa-required" as const, tokens, factorId: factor.id });
        }
        return ok({ status: "signed-in" as const, tokens: await store.run((db) => newSession(db, user.id, 2), true) });
      },

      async verifyPassword(email, password) {
        const normalized = normalizeEmail(email);
        const user = await store.run((db) => db.users.find((u) => u.email === normalized), false);
        return checkPassword(user, password);
      },

      async signOut(tokens, scope: SignOutScope = "local") {
        const h = hashToken(tokens.accessToken);
        await store.run((db) => {
          const me = db.sessions.find((s) => s.tokenHash === h);
          if (scope === "local" || !me) {
            db.sessions = db.sessions.filter((s) => s.tokenHash !== h);
          } else if (scope === "global") {
            db.sessions = db.sessions.filter((s) => s.userId !== me.userId);
          } else {
            db.sessions = db.sessions.filter((s) => s.userId !== me.userId || s.tokenHash === h);
          }
        }, true);
      },

      async getUser(tokens) {
        const user = await store.run((db) => findUser(db, tokens), false);
        return user ? toAppUser(user) : null;
      },

      async mfaFactors(tokens) {
        return store.run((db) => {
          const session = findSession(db, tokens);
          const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
          return (user?.factors ?? []).map((f) => ({ id: f.id, friendlyName: f.name, verified: f.verified }));
        }, false);
      },

      async mfaEnroll(tokens) {
        return store.run((db) => {
          const session = findSession(db, tokens);
          const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
          if (!user || !session) return err("Please log in again.");
          if (verifiedFactors(user).length > 0 && session.aal !== 2) return err("Please log in again.");
          // Drop abandoned, never-verified attempts.
          user.factors = (user.factors ?? []).filter((f) => f.verified);
          const factor: StoredFactor = { id: randomUUID(), name: "Authenticator app", secret: generateTotpSecret(), verified: false };
          user.factors.push(factor);
          return ok({ factorId: factor.id, secret: factor.secret, uri: otpauthUri(factor.secret, user.email), qrCode: null });
        }, true);
      },

      async mfaVerify(tokens, factorId, code) {
        return store.run((db) => {
          const session = findSession(db, tokens);
          const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
          const factor = user?.factors?.find((f) => f.id === factorId);
          if (!user || !session || !factor || !verifyTotp(factor.secret, code)) return err("That code didn't work. Check the code in your app and try again.");
          factor.verified = true;
          session.aal = 2;
          return ok(tokens);
        }, true);
      },

      async mfaUnenroll(tokens, factorId) {
        return store.run((db) => {
          const session = findSession(db, tokens);
          const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
          if (!user || !session || session.aal !== 2) return err("Please log in again.");
          user.factors = (user.factors ?? []).filter((f) => f.id !== factorId);
          return ok(undefined);
        }, true);
      },

      async changePassword(tokens, newPassword) {
        const salt = randomBytes(16);
        const hash = await scrypt(newPassword, salt);
        return store.run((db) => {
          const session = findSession(db, tokens);
          const user = session ? db.users.find((u) => u.id === session.userId) : undefined;
          if (!user || !session) return err("Please log in again.");
          const pwError = validatePassword(newPassword, { email: user.email, displayName: user.displayName });
          if (pwError) return err(pwError);
          user.passwordHash = hash.toString("hex");
          user.salt = salt.toString("hex");
          return ok(undefined);
        }, true);
      },

      async requestPasswordReset() {
        // The local dev store has no email delivery.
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
          if (db.characters.length === before) return err("That character no longer exists.");
          // Cascade like the database: conversations, their messages, and memories go with the character.
          const gone = new Set(db.conversations.filter((c) => c.characterId === id && c.ownerId === ctx.user.id).map((c) => c.id));
          db.conversations = db.conversations.filter((c) => !gone.has(c.id));
          db.messages = db.messages.filter((m) => !gone.has(m.conversationId));
          db.memories = db.memories.filter((m) => !(m.characterId === id && m.ownerId === ctx.user.id));
          for (const u of db.usage) if (gone.has(u.conversationId)) u.conversationId = "";
          return ok(undefined);
        }, true);
      },

      async deleteAccount(ctx) {
        return store.run((db) => {
          const id = ctx.user.id;
          const convs = new Set(db.conversations.filter((c) => c.ownerId === id).map((c) => c.id));
          db.users = db.users.filter((u) => u.id !== id);
          db.sessions = db.sessions.filter((x) => x.userId !== id);
          db.characters = db.characters.filter((c) => c.ownerId !== id);
          db.conversations = db.conversations.filter((c) => c.ownerId !== id);
          db.messages = db.messages.filter((m) => !convs.has(m.conversationId));
          db.memories = db.memories.filter((m) => m.ownerId !== id);
          db.usage = db.usage.filter((u) => u.ownerId !== id);
          db.subscriptions = (db.subscriptions ?? []).filter((x) => x.userId !== id);
          db.passes = (db.passes ?? []).filter((x) => x.userId !== id);
          return ok(undefined);
        }, true);
      },

      async updateProfile(ctx, patch) {
        if (patch.displayName !== undefined) {
          const nameError = validateDisplayName(patch.displayName);
          if (nameError) return err(nameError);
        }
        if (patch.dailyMessageCap !== undefined) {
          const capError = validateMessageCap(patch.dailyMessageCap);
          if (capError) return err(capError);
        }
        return store.run((db) => {
          const user = db.users.find((u) => u.id === ctx.user.id);
          if (!user) return err("Account not found.");
          if (patch.displayName !== undefined) user.displayName = patch.displayName.trim();
          if (patch.dailyMessageCap !== undefined) user.dailyMessageCap = patch.dailyMessageCap;
          return ok(toAppUser(user));
        }, true);
      },

      async listConversations(ctx, characterId) {
        return store.run(
          (db) =>
            db.conversations
              .filter((c) => c.ownerId === ctx.user.id && (!characterId || c.characterId === characterId))
              .map((c) => {
                const ch = db.characters.find((x) => x.id === c.characterId);
                return ch ? { ...strip(c), characterName: ch.name, characterAppearance: { ...ch.appearance } } : null;
              })
              .filter((c): c is NonNullable<typeof c> => c !== null)
              .sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt)),
          false,
        );
      },

      async createConversation(ctx, characterId) {
        return store.run((db) => {
          if (!db.characters.some((c) => c.id === characterId && c.ownerId === ctx.user.id)) return err("That character no longer exists.");
          const conv: StoredConversation = {
            id: randomUUID(),
            ownerId: ctx.user.id,
            characterId,
            title: null,
            summary: null,
            summarizedCount: 0,
            createdAt: new Date().toISOString(),
            lastMessageAt: null,
          };
          db.conversations.push(conv);
          return ok(strip(conv));
        }, true);
      },

      async getConversation(ctx, id) {
        return store.run((db) => {
          const c = db.conversations.find((x) => x.id === id && x.ownerId === ctx.user.id);
          return c ? strip(c) : null;
        }, false);
      },

      async deleteConversation(ctx, id) {
        return store.run((db) => {
          const before = db.conversations.length;
          db.conversations = db.conversations.filter((x) => !(x.id === id && x.ownerId === ctx.user.id));
          if (db.conversations.length === before) return err("That conversation no longer exists.");
          db.messages = db.messages.filter((m) => m.conversationId !== id);
          for (const m of db.memories) if (m.conversationId === id) m.conversationId = null;
          return ok(undefined);
        }, true);
      },

      async listMessages(ctx, conversationId) {
        return store.run((db) => {
          if (!db.conversations.some((c) => c.id === conversationId && c.ownerId === ctx.user.id)) return [];
          return db.messages.filter((m) => m.conversationId === conversationId).map(toMessage);
        }, false);
      },

      async appendMessage(ctx, conversationId, message) {
        return store.run((db) => {
          const conv = db.conversations.find((c) => c.id === conversationId && c.ownerId === ctx.user.id);
          if (!conv) return err("That conversation no longer exists.");
          const now = new Date().toISOString();
          const stored: StoredMessage = {
            id: randomUUID(),
            conversationId,
            role: message.role,
            content: message.content.slice(0, 8000),
            createdAt: now,
            inputTokens: message.inputTokens,
            outputTokens: message.outputTokens,
            costMicros: message.costMicros,
          };
          db.messages.push(stored);
          conv.lastMessageAt = now;
          if (!conv.title && message.role === "user") conv.title = titleFrom(message.content);
          return ok(toMessage(stored));
        }, true);
      },

      async updateConversationSummary(ctx, conversationId, summary, summarizedCount) {
        return store.run((db) => {
          const conv = db.conversations.find((c) => c.id === conversationId && c.ownerId === ctx.user.id);
          if (!conv) return err("That conversation no longer exists.");
          conv.summary = summary.slice(0, 2000);
          conv.summarizedCount = summarizedCount;
          return ok(undefined);
        }, true);
      },

      async listMemories(ctx, characterId) {
        return store.run(
          (db) =>
            db.memories
              .filter((m) => m.ownerId === ctx.user.id && m.characterId === characterId)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map(strip),
          false,
        );
      },

      async saveMemory(ctx, memory) {
        return store.run((db) => {
          if (!db.characters.some((c) => c.id === memory.characterId && c.ownerId === ctx.user.id)) return err("That character no longer exists.");
          if (memory.key) {
            db.memories = db.memories.filter((m) => !(m.ownerId === ctx.user.id && m.characterId === memory.characterId && m.key === memory.key));
          }
          const stored: StoredMemory = { ...memory, content: memory.content.slice(0, 500), id: randomUUID(), ownerId: ctx.user.id, createdAt: new Date().toISOString() };
          db.memories.push(stored);
          return ok(strip(stored));
        }, true);
      },

      async deleteMemory(ctx, id) {
        return store.run((db) => {
          const before = db.memories.length;
          db.memories = db.memories.filter((m) => !(m.id === id && m.ownerId === ctx.user.id));
          return db.memories.length < before ? ok(undefined) : err("That memory was already forgotten.");
        }, true);
      },

      async clearMemories(ctx, characterId) {
        return store.run((db) => {
          const before = db.memories.length;
          db.memories = db.memories.filter((m) => !(m.ownerId === ctx.user.id && m.characterId === characterId));
          return ok(before - db.memories.length);
        }, true);
      },

      async recordUsage(ctx, usage) {
        return store.run((db) => {
          if (!db.conversations.some((c) => c.id === usage.conversationId && c.ownerId === ctx.user.id)) return err("That conversation no longer exists.");
          db.usage.push({ ...usage, id: randomUUID(), ownerId: ctx.user.id, createdAt: new Date().toISOString() });
          return ok(undefined);
        }, true);
      },

      async countChatUsageSince(ctx, since) {
        const iso = since.toISOString();
        return store.run((db) => db.usage.filter((u) => u.ownerId === ctx.user.id && u.kind === "chat" && u.createdAt >= iso).length, false);
      },

      async reserveTtsChars(ctx, chars, cap) {
        const dayStart = new Date().toISOString().slice(0, 10);
        return store.run((db) => {
          const used = db.usage
            .filter((u) => u.ownerId === ctx.user.id && u.kind === "voice" && u.createdAt.slice(0, 10) === dayStart)
            .reduce((sum, u) => sum + (u.chars ?? 0), 0);
          if (used + chars > cap) return "cap" as const;
          db.usage.push({
            kind: "voice",
            conversationId: "",
            messageId: null,
            provider: "elevenlabs",
            model: "eleven_flash_v2_5",
            inputTokens: 0,
            outputTokens: 0,
            costMicros: 0,
            chars,
            id: randomUUID(),
            ownerId: ctx.user.id,
            createdAt: new Date().toISOString(),
          });
          return "ok" as const;
        }, true);
      },

      async getPlan(ctx) {
        return store.run((db) => effectivePlanId((db.subscriptions ?? []).filter((x) => x.userId === ctx.user.id)), false);
      },

      async getSubscription(ctx) {
        return store.run((db) => {
          const latest = (db.subscriptions ?? [])
            .filter((x) => x.userId === ctx.user.id && !x.providerRef.startsWith(FOUNDER_PROVIDER_PREFIX))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          return latest ? { plan: latest.plan, status: latest.status, customerRef: latest.customerRef, currentPeriodEnd: latest.currentPeriodEnd } : null;
        }, false);
      },

      async userMonthlyAiSpendUsd(ctx, since) {
        const iso = since.toISOString();
        return store.run((db) => {
          const micros = db.usage
            .filter((u) => u.ownerId === ctx.user.id && u.createdAt >= iso && (u.kind === "chat" || u.kind === "memory"))
            .reduce((sum, u) => sum + usageRowCostMicros(u), 0);
          return Math.round(micros) / 1_000_000;
        }, false);
      },

      async monthlyAiSpendUsd(_ctx, since) {
        const iso = since.toISOString();
        return store.run((db) => {
          const micros = db.usage
            .filter((u) => u.createdAt >= iso && (u.kind === "chat" || u.kind === "memory"))
            .reduce((sum, u) => sum + usageRowCostMicros(u), 0);
          return Math.round(micros) / 1_000_000;
        }, false);
      },
    },
    billing: {
      async saveSubscription(record) {
        await store.run((db) => {
          const subs = (db.subscriptions ??= []);
          const i = subs.findIndex((x) => x.providerRef === record.providerRef);
          const row = { ...record, updatedAt: new Date().toISOString() };
          if (i >= 0) subs[i] = row;
          else subs.push(row);
        }, true);
      },
    },
    passes: {
      async claim({ userId, keyHash, licenseKey, expiresAt }) {
        return store.run((db) => {
          const passes = (db.passes ??= []);
          const now = Date.now();
          const existing = passes.find((p) => p.keyHash === keyHash);
          if (existing) {
            if (existing.userId !== userId) return "taken" as const;
            return existing.revokedAt ? ("revoked" as const) : ("already-yours" as const);
          }
          if (passes.some((p) => p.userId === userId && !p.revokedAt && Date.parse(p.expiresAt) > now)) return "has-active" as const;
          passes.push({ keyHash, userId, licenseKey, verifiedAt: new Date(now).toISOString(), expiresAt, revokedAt: null });
          const subs = (db.subscriptions ??= []);
          const ref = FOUNDER_PROVIDER_PREFIX + keyHash;
          const row = { userId, plan: "plus" as const, status: "active" as const, providerRef: ref, customerRef: null, priceId: null, currentPeriodEnd: expiresAt, updatedAt: new Date(now).toISOString() };
          const i = subs.findIndex((x) => x.providerRef === ref);
          if (i >= 0) subs[i] = row;
          else subs.push(row);
          return "ok" as const;
        }, true);
      },
      async summary(userId) {
        return store.run((db) => {
          const latest = (db.passes ?? []).filter((p) => p.userId === userId).sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];
          if (!latest) return null;
          const status = latest.revokedAt ? "revoked" : Date.parse(latest.expiresAt) > Date.now() ? "active" : "expired";
          return { status, expiresAt: latest.expiresAt } as const;
        }, false);
      },
      async due(userId, staleBeforeIso) {
        return store.run((db) => {
          const p = (db.passes ?? []).find((x) => x.userId === userId && !x.revokedAt && Date.parse(x.expiresAt) > Date.now() && x.verifiedAt < staleBeforeIso);
          return p ? { keyHash: p.keyHash, licenseKey: p.licenseKey } : null;
        }, false);
      },
      async touch(keyHash) {
        await store.run((db) => {
          const p = (db.passes ?? []).find((x) => x.keyHash === keyHash);
          if (p) p.verifiedAt = new Date().toISOString();
        }, true);
      },
      async revoke(keyHash) {
        await store.run((db) => {
          const p = (db.passes ?? []).find((x) => x.keyHash === keyHash);
          if (p && !p.revokedAt) p.revokedAt = new Date().toISOString();
          const s = (db.subscriptions ?? []).find((x) => x.providerRef === FOUNDER_PROVIDER_PREFIX + keyHash);
          if (s) s.status = "canceled";
        }, true);
      },
    },
  };
}
