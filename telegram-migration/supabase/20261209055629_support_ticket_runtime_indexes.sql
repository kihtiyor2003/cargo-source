-- Sequential support-ticket IDs for the isolated bot runtime.
create or replace function public.bot_next_support_ticket()
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  next_num bigint;
begin
  perform pg_advisory_xact_lock(7777, 2);
  select coalesce(max(nullif(regexp_replace(ticket_no, '[^0-9]', '', 'g'), '')::bigint), 0) + 1
    into next_num
    from public.bot_support_tickets;
  return next_num::text;
end;
$$;
revoke all on function public.bot_next_support_ticket() from public, anon, authenticated;
grant execute on function public.bot_next_support_ticket() to service_role;

create index if not exists bot_support_tickets_status_idx
  on public.bot_support_tickets(status, created_at);
create index if not exists bot_support_tickets_assignee_idx
  on public.bot_support_tickets(assigned_admin, status);

create index if not exists bot_parcels_client_received_idx
  on public.bot_parcels(client_code, received_at);
