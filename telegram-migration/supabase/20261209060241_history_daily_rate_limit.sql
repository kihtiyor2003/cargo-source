-- Enforce the source bot's maximum of five history requests per chat per day.
create or replace function public.bot_take_history_slot(p_chat_id text, p_day text)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  k text := 'history:' || p_chat_id || ':' || p_day;
  used integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_chat_id), 3);
  select coalesce(nullif(setting_value, '')::integer, 0)
    into used
    from public.bot_settings
    where setting_key = k
    for update;
  if coalesce(used, 0) >= 5 then
    return false;
  end if;
  insert into public.bot_settings(setting_key, setting_value, updated_at)
  values (k, (coalesce(used, 0) + 1)::text, now())
  on conflict (setting_key) do update
    set setting_value = excluded.setting_value, updated_at = now();
  return true;
end;
$$;
revoke all on function public.bot_take_history_slot(text, text) from public, anon, authenticated;
grant execute on function public.bot_take_history_slot(text, text) to service_role;
