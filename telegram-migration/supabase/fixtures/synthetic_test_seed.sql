-- Synthetic-only fixtures for the isolated migration test database.
-- No real people, phone numbers, Telegram chats, staff keys, or parcel tracks.
begin;

insert into public.bot_clients(client_code,full_name,phone,price_per_kg,created_at)
values
 ('0001','Тестовый Клиент Один','000000000001',255,now()-interval '20 days'),
 ('0002','Тестовый Клиент Два','000000000002',255,now()-interval '10 days')
on conflict (client_code) do nothing;

insert into public.bot_telegram_accounts(chat_id,connected,display_name,status,updated_at)
values ('900000001',true,'Test Telegram Account','test fixture',now())
on conflict (chat_id) do nothing;

insert into public.bot_client_telegram_links(client_code,chat_id,linked_at)
values ('0001','900000001',now())
on conflict (client_code,chat_id) do nothing;

insert into public.bot_chat_sessions(chat_id,language,step,state_json,full_name,phone,is_admin,updated_at,client_codes)
values ('900000001','ru','', '{}'::jsonb,'Тестовый Администратор','000000000001',true,now(),'["0001"]'::jsonb)
on conflict (chat_id) do update set language=excluded.language,is_admin=true,client_codes=excluded.client_codes,updated_at=now();

insert into public.bot_staff(display_name,credential_hash,role,active,source_payload)
values ('Test Admin','sha256:7e73a6a883b816fee4f2eb20072b469bf184946072fe651380c9988233fe64c2','admin',true,'{"fixture":true}'::jsonb)
on conflict do nothing;

insert into public.bot_parcels(batch_name,received_at,client_code,tracking_code,weight_kg,shelf,price_per_kg,amount,paid_amount,issued,issued_at,status,source_sheet,source_payload)
values
 ('TEST-2026-01',now()-interval '9 days','0001','TESTTRACK0001',1.250,'A-01',255,318.75,0,false,null,'ждёт','fixture','{"fixture":true}'::jsonb),
 ('TEST-2026-01',now()-interval '8 days','0001','TESTTRACK0002',0.750,'A-02',255,191.25,0,true,now()-interval '2 days','долг','fixture','{"fixture":true}'::jsonb)
on conflict (batch_name,tracking_code) do nothing;

insert into public.bot_settings(setting_key,setting_value,updated_at)
values
 ('warehouse_address','TEST ONLY — no real warehouse address',now()),
 ('remind_days','7',now()),
 ('remind_max','3',now())
on conflict (setting_key) do update set setting_value=excluded.setting_value,updated_at=now();

commit;
