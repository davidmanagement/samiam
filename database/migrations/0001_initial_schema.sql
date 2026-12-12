-- SamIAm initial schema (Supabase / PostgreSQL 15+)
-- Apply with the Supabase SQL editor or: supabase db push
-- Every table has row-level security. Billing tables are read-only to users;
-- they are written only by trusted server code using the service role.

-- ============ Types ============
create type public.app_role as enum ('admin', 'moderator', 'support');
create type public.character_visibility as enum ('private', 'unlisted', 'public');
create type public.character_status as enum ('draft', 'active', 'archived');
create type public.content_rating as enum ('general', 'teen', 'mature');
create type public.conversation_mode as enum ('text', 'voice', 'video');
create type public.message_role as enum ('user', 'assistant', 'system');
create type public.memory_kind as enum ('fact', 'preference', 'event', 'summary');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');
create type public.usage_kind as enum ('chat', 'voice', 'video', 'memory', 'credit_purchase', 'credit_grant', 'adjustment');
create type public.pricing_model as enum ('free', 'subscription', 'one_time', 'per_message');
create type public.publish_status as enum ('pending_review', 'published', 'unpublished', 'suspended');
create type public.transaction_status as enum ('pending', 'succeeded', 'refunded', 'failed');

-- ============ Helpers ============
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============ Users & roles ============
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_url text,
  -- Age gate: set when the user confirms they meet the minimum age at sign-up.
  age_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_roles r where r.user_id = auth.uid() and r.role = 'admin'
  );
$$;

create table public.creator_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  bio text check (char_length(bio) <= 500),
  payout_account_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ Characters ============
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  tagline text check (char_length(tagline) <= 140),
  description text,
  visibility public.character_visibility not null default 'private',
  status public.character_status not null default 'draft',
  content_rating public.content_rating not null default 'general',
  -- Humility Code: every character is labeled as AI. This cannot be turned off.
  is_ai_labeled boolean not null default true check (is_ai_labeled),
  -- Humility Code: no real person's likeness without documented consent.
  based_on_real_person boolean not null default false,
  likeness_consent_ref text,
  constraint likeness_requires_consent check (not based_on_real_person or likeness_consent_ref is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index characters_owner_idx on public.characters (owner_id);

create table public.character_personalities (
  character_id uuid primary key references public.characters (id) on delete cascade,
  traits text[] not null default '{}',
  background_story text,
  communication_style text,
  behaviors jsonb not null default '[]',
  knowledge jsonb not null default '[]',
  conversational_preferences jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table public.character_appearances (
  character_id uuid primary key references public.characters (id) on delete cascade,
  avatar_provider text,
  avatar_ref text,
  image_url text,
  attributes jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.voice_configs (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null unique references public.characters (id) on delete cascade,
  provider text not null,
  voice_ref text not null,
  settings jsonb not null default '{}',
  is_cloned boolean not null default false,
  consent_ref text,
  constraint cloned_voice_requires_consent check (not is_cloned or consent_ref is not null),
  updated_at timestamptz not null default now()
);

-- ============ Conversations ============
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  title text,
  mode public.conversation_mode not null default 'text',
  created_at timestamptz not null default now(),
  last_message_at timestamptz
);
create index conversations_user_idx on public.conversations (user_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role public.message_role not null,
  content text not null,
  input_tokens integer,
  output_tokens integer,
  cost_micros bigint,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.memory_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  kind public.memory_kind not null default 'fact',
  content text not null,
  importance smallint not null default 3 check (importance between 1 and 5),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
create index memory_records_lookup_idx on public.memory_records (user_id, character_id);

-- ============ Billing (server-written only) ============
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null,
  status public.subscription_status not null,
  provider text not null,
  provider_ref text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

create table public.credit_balances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table public.usage_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.usage_kind not null,
  credits_delta bigint not null,
  cost_micros bigint not null default 0,
  conversation_id uuid references public.conversations (id) on delete set null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index usage_transactions_user_idx on public.usage_transactions (user_id, created_at desc);

-- ============ Marketplace ============
create table public.published_characters (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null unique references public.characters (id) on delete cascade,
  creator_id uuid not null references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  pricing_model public.pricing_model not null default 'free',
  price_cents integer not null default 0 check (price_cents >= 0),
  status public.publish_status not null default 'pending_review',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_transactions (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references auth.users (id) on delete set null,
  creator_id uuid references auth.users (id) on delete set null,
  published_character_id uuid references public.published_characters (id) on delete set null,
  gross_cents integer not null check (gross_cents >= 0),
  platform_fee_cents integer not null check (platform_fee_cents >= 0),
  creator_earnings_cents integer not null check (creator_earnings_cents >= 0),
  currency text not null default 'usd',
  provider_ref text,
  status public.transaction_status not null default 'pending',
  created_at timestamptz not null default now(),
  constraint split_adds_up check (platform_fee_cents + creator_earnings_cents = gross_cents)
);
create index marketplace_tx_buyer_idx on public.marketplace_transactions (buyer_id);
create index marketplace_tx_creator_idx on public.marketplace_transactions (creator_id);

-- ============ updated_at triggers ============
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger creator_profiles_updated before update on public.creator_profiles for each row execute function public.set_updated_at();
create trigger characters_updated before update on public.characters for each row execute function public.set_updated_at();
create trigger personalities_updated before update on public.character_personalities for each row execute function public.set_updated_at();
create trigger appearances_updated before update on public.character_appearances for each row execute function public.set_updated_at();
create trigger voice_configs_updated before update on public.voice_configs for each row execute function public.set_updated_at();
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();
create trigger credit_balances_updated before update on public.credit_balances for each row execute function public.set_updated_at();
create trigger published_characters_updated before update on public.published_characters for each row execute function public.set_updated_at();

-- ============ New user bootstrap ============
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, age_confirmed_at)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), ''), 60),
    case when (new.raw_user_meta_data ->> 'age_confirmed') = 'true' then now() else null end
  );
  insert into public.credit_balances (user_id, balance) values (new.id, 0);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Row-level security ============
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.characters enable row level security;
alter table public.character_personalities enable row level security;
alter table public.character_appearances enable row level security;
alter table public.voice_configs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.memory_records enable row level security;
alter table public.subscriptions enable row level security;
alter table public.credit_balances enable row level security;
alter table public.usage_transactions enable row level security;
alter table public.published_characters enable row level security;
alter table public.marketplace_transactions enable row level security;

-- profiles: own row (admins can read all). Inserted by trigger only.
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- admin_roles: users can see their own roles; changes only via service role.
create policy admin_roles_select on public.admin_roles for select using (user_id = auth.uid() or public.is_admin());

-- creator_profiles: public handles; owners manage their own.
create policy creator_profiles_select on public.creator_profiles for select using (true);
create policy creator_profiles_insert on public.creator_profiles for insert with check (user_id = auth.uid());
create policy creator_profiles_update on public.creator_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- characters: owners have full control; published public characters are readable by anyone.
create policy characters_select on public.characters for select using (
  owner_id = auth.uid()
  or public.is_admin()
  or (
    visibility = 'public'
    and exists (
      select 1 from public.published_characters p
      where p.character_id = characters.id and p.status = 'published'
    )
  )
);
create policy characters_insert on public.characters for insert with check (owner_id = auth.uid());
create policy characters_update on public.characters for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy characters_delete on public.characters for delete using (owner_id = auth.uid());

-- personalities and voices: owner only (a creator's prompt and voice setup are their IP).
create policy personalities_owner on public.character_personalities for all
  using (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));
create policy voice_configs_owner on public.voice_configs for all
  using (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));

-- appearances: visible wherever the character is visible; writable by the owner.
create policy appearances_select on public.character_appearances for select
  using (exists (select 1 from public.characters c where c.id = character_id));
create policy appearances_write on public.character_appearances for all
  using (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid()));

-- conversations: only the participant, and only with characters they can see.
create policy conversations_owner on public.conversations for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.characters c where c.id = character_id));

create policy messages_owner on public.messages for all
  using (exists (select 1 from public.conversations v where v.id = conversation_id and v.user_id = auth.uid()))
  with check (exists (select 1 from public.conversations v where v.id = conversation_id and v.user_id = auth.uid()));

-- memory: users can view and delete what characters remember about them.
create policy memory_owner on public.memory_records for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- billing: read-only for the user; written by the server with the service role.
create policy subscriptions_select on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());
create policy credit_balances_select on public.credit_balances for select using (user_id = auth.uid() or public.is_admin());
create policy usage_select on public.usage_transactions for select using (user_id = auth.uid() or public.is_admin());

-- published characters: anyone sees published listings; creators manage their own,
-- but only moderators/admins (service role) can move a listing to 'published' or 'suspended'.
create policy published_select on public.published_characters for select
  using (status = 'published' or creator_id = auth.uid() or public.is_admin());
create policy published_insert on public.published_characters for insert
  with check (
    creator_id = auth.uid()
    and status in ('pending_review', 'unpublished')
    and exists (select 1 from public.characters c where c.id = character_id and c.owner_id = auth.uid())
  );
create policy published_update on public.published_characters for update
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid() and status in ('pending_review', 'unpublished'));

create policy marketplace_tx_select on public.marketplace_transactions for select
  using (buyer_id = auth.uid() or creator_id = auth.uid() or public.is_admin());
