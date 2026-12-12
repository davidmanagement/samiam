import type { AppUser, Character, CharacterInput, CharacterSummary, Result } from "@samiam/shared";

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
  updateProfile(ctx: AuthedContext, patch: { displayName: string }): Promise<Result<AppUser>>;
}

export interface Backend {
  mode: BackendMode;
  auth: AuthAdapter;
  data: DataAdapter;
}
