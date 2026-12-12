-- 0004: explicit API grants (D-030). Projects created with "auto-grant API access" off
-- need these. Row-level security (enabled on every table) still limits which rows each user sees.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
