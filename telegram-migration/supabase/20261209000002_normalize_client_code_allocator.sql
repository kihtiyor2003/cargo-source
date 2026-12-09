-- Handle either normalized client codes ("0194") or source-style codes ("7777-0194").
create or replace function public.bot_next_client_code()
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  next_num bigint;
  candidate text;
begin
  perform pg_advisory_xact_lock(7777, 1);
  select coalesce(max(nullif(regexp_replace(regexp_replace(client_code, '^.*-', ''), '[^0-9]', '', 'g'), '')::bigint), 0) + 1
    into next_num
    from public.bot_clients;
  loop
    candidate := lpad(next_num::text, 4, '0');
    exit when not exists (
      select 1 from public.bot_clients
      where client_code = candidate or client_code = '7777-' || candidate
    );
    next_num := next_num + 1;
  end loop;
  return candidate;
end;
$$;
revoke all on function public.bot_next_client_code() from public, anon, authenticated;
grant execute on function public.bot_next_client_code() to service_role;