import type { AppUser, CharacterSummary, Result } from "@samiam/shared";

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

/** Data abstraction for the signed-in user's records. */
export interface DataAdapter {
  listCharacters(ctx: AuthedContext): Promise<CharacterSummary[]>;
  updateProfile(ctx: AuthedContext, patch: { displayName: string }): Promise<Result<AppUser>>;
}

export interface Backend {
  mode: BackendMode;
  auth: AuthAdapter;
  data: DataAdapter;
}
