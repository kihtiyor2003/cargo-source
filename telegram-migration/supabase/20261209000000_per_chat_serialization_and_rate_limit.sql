-- Per-chat serialization and the source bot's six-updates-per-minute limit.
alter table public.bot_rate_limits
  add column if not exists window_started_at timestamptz,
  add column if not exists window_count integer not null default 0,
  add column if not exists lease_token text,
  add column if not exists lease_until timestamptz;

create or replace function public.bot_claim_chat_update(
  p_chat_id text,
  p_token text,
  p_now timestamptz,
  p_bypass_rate boolean default false
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  r public.bot_rate_limits%rowtype;
  window_start timestamptz;
  count_now integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_chat_id), 4);
  insert into public.bot_rate_limits(chat_id, last_update_at, in_flight, window_started_at, window_count)
  values (p_chat_id, p_now, 0, p_now, 0)
  on conflict (chat_id) do nothing;

  select * into r from public.bot_rate_limits where chat_id = p_chat_id for update;
  if r.lease_until is not null and r.lease_until > p_now then
    return 'busy';
  end if;

  window_start := r.window_started_at;
  count_now := coalesce(r.window_count, 0);
  if window_start is null or p_now - window_start >= interval '60 seconds' then
    window_start := p_now;
    count_now := 0;
  end if;

  if not p_bypass_rate and count_now >= 6 then
    update public.bot_rate_limits
      set window_started_at = window_start, window_count = count_now, last_update_at = p_now
      where chat_id = p_chat_id;
    return 'rate_limited';
  end if;

  if not p_bypass_rate then count_now := count_now + 1; end if;
  update public.bot_rate_limits
    set window_started_at = window_start, window_count = count_now,
        lease_token = p_token, lease_until = p_now + interval '30 seconds',
        last_update_at = p_now, in_flight = 1
    where chat_id = p_chat_id;
  return 'ok';
end;
$$;

create or replace function public.bot_release_chat_update(p_chat_id text, p_token text)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  changed integer;
begin
  update public.bot_rate_limits
    set lease_token = null, lease_until = null, in_flight = 0
    where chat_id = p_chat_id and lease_token = p_token;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.bot_claim_chat_update(text,text,timestamptz,boolean) from public, anon, authenticated;
revoke all on function public.bot_release_chat_update(text,text) from public, anon, authenticated;
grant execute on function public.bot_claim_chat_update(text,text,timestamptz,boolean) to service_role;
grant execute on function public.bot_release_chat_update(text,text) to service_role;
