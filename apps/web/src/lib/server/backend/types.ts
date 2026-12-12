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

/** Auth abstraction. Implemented by the local dev store and by Supabase Auth. */
export interface AuthAdapter {
  signUp(input: SignUpInput): Promise<Result<SignUpOutcome>>;
  signIn(email: string, password: string): Promise<Result<SessionTokens>>;
  signOut(tokens: SessionTokens): Promise<void>;
  getUser(tokens: SessionTokens): Promise<AppUser | null>;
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

export interface ProfilePatch {
  displayName?: string;
  /** null = use the app default. */
  dailyMessageCap?: number | null;
}

export interface Backend {
  mode: BackendMode;
  auth: AuthAdapter;
  data: DataAdapter;
  /** null when the server has no privileged credentials (Supabase: SUPABASE_SERVICE_ROLE_KEY unset). */
  billing: BillingAdmin | null;
}
