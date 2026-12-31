-- Rubén, 31-dic-2026: los WhatsApp del banco a David, nunca antes de las 9:00 (Madrid). Los de Rubén, igual. (Ya aplicada.)
alter table public.avisos_whatsapp add column if not exists banco_desde time;
comment on column public.avisos_whatsapp.banco_desde is 'Hora mínima (Madrid) para los avisos del banco. Vacío = al momento.';
update public.avisos_whatsapp set banco_desde = '09:00' where nombre = 'David';

create table if not exists public.avisos_en_espera (
  id bigint generated always as identity primary key,
  destino text not null,
  banco text not null,
  mensaje text not null,
  enviar_desde timestamptz not null,
  estado text not null default 'pendiente',
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz
);
alter table public.avisos_en_espera enable row level security;

create or replace function public.enviar_avisos_en_espera() returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_cred record; r record; v_base text; n int := 0; c int := 0;
begin
  if (now() at time zone 'Europe/Madrid')::time < time '09:00' then return 'aun no son las 9'; end if;
  select usuario, password, url_base into v_cred from robot_credenciales where plataforma='green_api' and activo limit 1;
  if v_cred.usuario is null then return 'sin_whatsapp_configurado'; end if;
  v_base := rtrim(coalesce(v_cred.url_base,'https://api.green-api.com'),'/');
  for r in select * from avisos_en_espera where estado='pendiente' and enviar_desde <= now() order by id for update skip locked loop
    if r.creado_en < now() - interval '20 hours'
       or exists (select 1 from banco_sesiones s where s.banco=r.banco and s.estado='autorizada' and s.valida_hasta > now() + interval '15 days') then
      update avisos_en_espera set estado='descartado', resuelto_en=now() where id=r.id; c := c+1; continue;
    end if;
    perform net.http_post(url := v_base||'/waInstance'||v_cred.usuario||'/sendMessage/'||v_cred.password,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('chatId', regexp_replace(r.destino,'\D','','g')||'@c.us', 'message', r.mensaje));
    update avisos_en_espera set estado='enviado', resuelto_en=now() where id=r.id; n := n+1;
  end loop;
  if n + c > 0 then
    insert into robot_log (fuente, estado, detalle) values ('avisos_en_espera','ok', n||' aviso(s) del banco enviados a las 9:00, '||c||' descartado(s)');
  end if;
  return n||' enviados, '||c||' descartados';
end $$;
revoke all on function public.enviar_avisos_en_espera() from public, anon, authenticated;

select cron.schedule('avisos-banco-9h', '0 7,8 * * *',
  $c$ select public.enviar_avisos_en_espera() where extract(hour from now() at time zone 'Europe/Madrid') = 9; $c$);
