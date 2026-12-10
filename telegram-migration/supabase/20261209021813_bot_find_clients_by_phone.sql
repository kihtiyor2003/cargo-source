-- Server-only lookup by the same last-nine-digit rule used by the Apps Script bot.
create index if not exists bot_clients_phone_suffix_idx
  on public.bot_clients ((right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 9)));

create or replace function public.bot_find_clients_by_phone(p_phone text)
returns table(client_code text, full_name text, phone text)
language sql
stable
security invoker
set search_path = public
as $$
  select c.client_code, c.full_name, c.phone
  from public.bot_clients c
  where length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) >= 7
    and right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 9)
        = right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);
$$;
revoke all on function public.bot_find_clients_by_phone(text) from public, anon, authenticated;
grant execute on function public.bot_find_clients_by_phone(text) to service_role;
