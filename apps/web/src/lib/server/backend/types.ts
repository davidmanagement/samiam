import type { PlanId, SubscriptionRecord, SubscriptionStatus } from "@samiam/payments";
import type {
  AppUser,
  Character,
  CharacterInput,
  CharacterSummary,
  ChatMessageRecord,
  Conversation,
  ConversationListItem,
  MemoryItem,
  NewChatMessage,
  NewMemoryItem,
  Result,
  UsageRecordInput,
} from "@samiam/shared";

export type BackendMode = "local" | "supabase";

export interface SessionTokens {
  accessToken: string;
  refreshToken?: string;
}

export interface SignUpInput {
  email: string;
  password: string;
  displayName: string;
}

export type SignUpOutcome = { status: "signed-in"; tokens: SessionTokens } | { status: "confirm-email" };

/** "mfa-required": the password was right but the account has two-step login on; `tokens` are first-factor only and unusable until the code is verified. */
export type SignInOutcome =
  | { status: "signed-in"; tokens: SessionTokens }
  | { status: "mfa-required"; tokens: SessionTokens; factorId: string };

export type SignOutScope = "local" | "global" | "others";

export interface MfaFactor {
  id: string;
  friendlyName: string;
  verified: boolean;
}

export interface MfaEnrollment {
  factorId: string;
  /** Base32 setup key to type into an authenticator app. */
  secret: string;
  /** otpauth:// URI. */
  uri: string;
  /** SVG data URI of the QR code, when the backend provides one. */
  qrCode: string | null;
}

/** Auth abstraction. Implemented by the local dev store and by Supabase Auth. */
export interface AuthAdapter {
  signUp(input: SignUpInput): Promise<Result<SignUpOutcome>>;
  signIn(email: string, password: string): Promise<Result<SignInOutcome>>;
  /** Re-checks a password (re-authentication before sensitive actions). Never creates a session. */
  verifyPassword(email: string, password: string): Promise<boolean>;
  /** "local" ends this session only, "global" every session, "others" every session except this one. */
  signOut(tokens: SessionTokens, scope?: SignOutScope): Promise<void>;
  /** Returns null for unknown/expired sessions AND for first-factor-only sessions of accounts with two-step login on. */
  getUser(tokens: SessionTokens): Promise<AppUser | null>;

  // Two-step login (TOTP authenticator app)
  mfaFactors(tokens: SessionTokens): Promise<MfaFactor[]>;
  /** Starts enrolling an authenticator app. Not active until mfaVerify succeeds with the first code. */
  mfaEnroll(tokens: SessionTokens): Promise<Result<MfaEnrollment>>;
  /** Checks a 6-digit code (login challenge or enrollment confirmation). Returns the fully authenticated session. */
  mfaVerify(tokens: SessionTokens, factorId: string, code: string): Promise<Result<SessionTokens>>;
  /** Turns off a factor. Needs a fully authenticated (second-factor) session. */
  mfaUnenroll(tokens: SessionTokens, factorId: string): Promise<Result<void>>;

  /** Sets a new password on an authenticated session (caller has already validated it and re-checked the old one). */
  changePassword(tokens: SessionTokens, newPassword: string): Promise<Result<void>>;
  /** Sends a reset email if the account exists. Always resolves the same way so callers can't probe for accounts. */
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
}

export interface AuthedContext {
  user: AppUser;
  tokens: SessionTokens;
}

/**
 * Data abstraction for the signed-in user's records.
 * Character inputs are validated (including content safety) BEFORE they reach an adapter.
 */
export interface DataAdapter {
  listCharacters(ctx: AuthedContext): Promise<CharacterSummary[]>;
  getCharacter(ctx: AuthedContext, id: string): Promise<Character | null>;
  createCharacter(ctx: AuthedContext, input: CharacterInput): Promise<Result<Character>>;
  updateCharacter(ctx: AuthedContext, id: string, input: CharacterInput): Promise<Result<Character>>;
  deleteCharacter(ctx: AuthedContext, id: string): Promise<Result<void>>;
  /** Permanently deletes the account and everything it owns. Needs migration 0008 on Supabase (or the service role key). */
  deleteAccount(ctx: AuthedContext): Promise<Result<void>>;
  updateProfile(ctx: AuthedContext, patch: ProfilePatch): Promise<Result<AppUser>>;

  // Conversations and messages (Phase 3)
  listConversations(ctx: AuthedContext, characterId?: string): Promise<ConversationListItem[]>;
  createConversation(ctx: AuthedContext, characterId: string): Promise<Result<Conversation>>;
  getConversation(ctx: AuthedContext, id: string): Promise<Conversation | null>;
  deleteConversation(ctx: AuthedContext, id: string): Promise<Result<void>>;
  listMessages(ctx: AuthedContext, conversationId: string): Promise<ChatMessageRecord[]>;
  /** Appends a message, bumps last_message_at and sets the title from the first user message. */
  appendMessage(ctx: AuthedContext, conversationId: string, message: NewChatMessage): Promise<Result<ChatMessageRecord>>;
  updateConversationSummary(ctx: AuthedContext, conversationId: string, summary: string, summarizedCount: number): Promise<Result<void>>;

  // Memory: what a character remembers about this user
  listMemories(ctx: AuthedContext, characterId: string): Promise<MemoryItem[]>;
  /** Inserts a memory. A memory with a key replaces the existing memory in that slot. */
  saveMemory(ctx: AuthedContext, memory: NewMemoryItem): Promise<Result<MemoryItem>>;
  deleteMemory(ctx: AuthedContext, id: string): Promise<Result<void>>;
  clearMemories(ctx: AuthedContext, characterId: string): Promise<Result<number>>;

  // Usage
  recordUsage(ctx: AuthedContext, usage: UsageRecordInput): Promise<Result<void>>;
  /** Number of chat replies recorded since the given time (memory/summary calls not counted). */
  countChatUsageSince(ctx: AuthedContext, since: Date): Promise<number>;
  /**
   * Estimated AI cost in USD across ALL users since the given time (global monthly budget).
   * Returns only the aggregate; throws if it can't be computed.
   */
  monthlyAiSpendUsd(ctx: AuthedContext, since: Date): Promise<number>;
  /**
   * Reserves `chars` text-to-speech characters against this user's daily cap (UTC day).
   * "cap" = the reservation would exceed the cap; "unavailable" = usage can't be recorded (e.g. migration 0006 not run).
   */
  reserveTtsChars(ctx: AuthedContext, chars: number, cap: number): Promise<"ok" | "cap" | "unavailable">;

  // Plans and billing (D-037, D-038)
  /** The signed-in user's plan. Falls back to "free" if it can't be read (e.g. migration 0007 not run). */
  getPlan(ctx: AuthedContext): Promise<PlanId>;
  /** The user's most recent subscription (for the billing section and the customer portal), or null. */
  getSubscription(ctx: AuthedContext): Promise<SubscriptionSummary | null>;
  /** This user's own estimated AI cost in USD since the given time. Throws if it can't be computed. */
  userMonthlyAiSpendUsd(ctx: AuthedContext, since: Date): Promise<number>;
}

export interface SubscriptionSummary {
  plan: PlanId;
  status: SubscriptionStatus;
  customerRef: string | null;
  currentPeriodEnd: string | null;
}

/** Trusted server-side writes that no user may make (Stripe webhook). */
export interface BillingAdmin {
  saveSubscription(record: SubscriptionRecord): Promise<void>;
}

/** What Settings shows about a user's Founding Member Pass (D-051). */
export interface PassSummary {
  status: "active" | "expired" | "revoked";
  /** ISO time the 12 months end. */
  expiresAt: string;
}

export type PassClaimResult = "ok" | "already-yours" | "taken" | "has-active" | "revoked" | "error";

/** Trusted server-side pass storage (service role). One key can belong to one account, once. */
export interface PassAdmin {
  claim(input: { userId: string; keyHash: string; licenseKey: string; expiresAt: string }): Promise<PassClaimResult>;
  summary(userId: string): Promise<PassSummary | null>;
  /** The user's live pass whose last Gumroad check is older than staleBeforeIso, or null. */
  due(userId: string, staleBeforeIso: string): Promise<{ keyHash: string; licenseKey: string } | null>;
  /** Records a successful re-check. */
  touch(keyHash: string): Promise<void>;
  /** Ends the entitlement (refund, dispute or chargeback). */
  revoke(keyHash: string): Promise<void>;
}

export interface ProfilePatch {
  displayName?: string;
  /** null = use the app default. */
  dailyMessageCap?: number | null;
}

/** Shared rate-limit counter. true = allowed, false = over the limit, null = unavailable. */
export type DurableRateLimit = (key: string, limit: number, windowSec: number) => Promise<boolean | null>;

export interface Backend {
  mode: BackendMode;
  auth: AuthAdapter;
  data: DataAdapter;
  /** null when the server has no privileged credentials (Supabase: SUPABASE_SERVICE_ROLE_KEY unset). */
  billing: BillingAdmin | null;
  /** Founding Member Pass storage; null or absent when the server has no privileged credentials. */
  passes?: PassAdmin | null;
  /** Cross-instance rate limiting; null when not available (migration 0008 + service role key). */
  rateLimit: DurableRateLimit | null;
  /**
   * Anonymous daily safety counters (migration 0011, D-059). Sends only the kind; never awaited by chat, never throws.
   * Absent on backends that don't keep counters (local dev store).
   */
  recordSafetyEvent?: (kind: SafetyEventKind, tokens: SessionTokens) => Promise<void>;
}

export type SafetyEventKind = "crisis_referral";
