-- // v1 (2-ene-2027, auditoría): cobros con confirming y agrupados, dos avisos nuevos, tope anual por año,
-- //    registro de destinos de WhatsApp y limpieza de conexiones de banco a medias.
-- APLICADO el 2-ene-2027 con el sí de Rubén («A») y probado. Va después de 20270102_auditoria_mejoras.sql. Se puede ejecutar varias veces.
-- Parte de las definiciones reales leídas de la base el 2-ene-2027.

-- =====================================================================================
-- (d.1) Registro de WhatsApp enviados (para saber a cuántos destinos distintos se escribe al mes).
--       Va primero porque las funciones de abajo apuntan aquí cada envío.
-- =====================================================================================
create table if not exists public.whatsapp_enviados (
  id bigint generated always as identity primary key,
  destino text not null,
  robot text not null,
  enviado_en timestamptz not null default now()
);
create index if not exists idx_whatsapp_enviados_fecha on public.whatsapp_enviados (enviado_en);
-- RLS sin políticas: desde la web no se ve ni se toca; solo las funciones de la base y los robots.
alter table public.whatsapp_enviados enable row level security;
revoke all on table public.whatsapp_enviados from public, anon, authenticated;

-- Destinos distintos a los que se ha escrito en el mes en curso (hora de Madrid).
create or replace function public.whatsapp_destinatarios_mes() returns integer
language sql stable security definer set search_path to 'public' as $$
  select count(distinct regexp_replace(destino, '\D', '', 'g'))::int
    from public.whatsapp_enviados
   where date_trunc('month', enviado_en at time zone 'Europe/Madrid')
       = date_trunc('month', now() at time zone 'Europe/Madrid')
$$;
revoke all on function public.whatsapp_destinatarios_mes() from public, anon, authenticated;
grant execute on function public.whatsapp_destinatarios_mes() to service_role;

-- =====================================================================================
-- (a) Casar cobros.
-- =====================================================================================

-- A qué emisor pertenece la cuenta donde entró un ingreso. conciliacion.cuenta_origen guarda el IBAN
-- o, si el banco no lo da, el identificador de la cuenta (cuentas_bancarias.cuenta_uid).
-- Devuelve null (no se casa) si la cuenta no coincide con config_emisores.cuenta_iban, si coincide con
-- más de un emisor o si la cuenta está marcada como «cobro vía Juan».
create or replace function public.emisor_de_cuenta(p_cuenta text) returns text
language sql stable security definer set search_path to 'public' as $$
  with origen as (
    select regexp_replace(upper(coalesce(p_cuenta, '')), '[^A-Z0-9]', '', 'g') as v
  ), ibanes as (
    select v as iban from origen where v <> ''
    union
    select regexp_replace(upper(cb.iban), '[^A-Z0-9]', '', 'g')
      from public.cuentas_bancarias cb where cb.cuenta_uid = p_cuenta and cb.iban is not null
  )
  select case when count(distinct e.emisor) = 1 then min(e.emisor) end
    from public.config_emisores e
    join ibanes i on i.iban = regexp_replace(upper(coalesce(e.cuenta_iban, '')), '[^A-Z0-9]', '', 'g')
   where i.iban <> ''
     and not exists (
       select 1 from public.cuentas_bancarias cb
        where cb.cobro_via_juan
          and (cb.cuenta_uid = p_cuenta or regexp_replace(upper(coalesce(cb.iban, '')), '[^A-Z0-9]', '', 'g') = i.iban))
$$;
revoke all on function public.emisor_de_cuenta(text) from public, anon, authenticated;

create or replace function public.casar_cobros()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare f record; c record; g record; v_ids uuid[]; v_num int; n integer := 0;
begin
  if auth.uid() is not null and not public.es_admin() then raise exception 'solo administradores'; end if;
  -- Que el botón del ERP y la tarea nocturna no casen a la vez.
  perform pg_advisory_xact_lock(hashtext('casar_cobros'));

  -- 1) Como siempre: mismo importe (±1 €) en los 15 días siguientes a la factura.
  for f in select id, fecha_factura, total from public.facturas_emitidas
           where estado = 'PENDIENTE' and total is not null and fecha_factura is not null
           order by fecha_factura, numero_factura loop
    select id, fecha into c from public.conciliacion m
     where m.importe > 0 and abs(m.importe - f.total) <= 1
       and m.fecha between f.fecha_factura and f.fecha_factura + 15
       and not exists (select 1 from public.facturas_emitidas x where x.cobro_conciliacion_id = m.id)
     order by m.fecha, abs(m.importe - f.total) limit 1;
    if found then
      update public.facturas_emitidas
         set estado = 'COBRADA', fecha_cobro = c.fecha, cobro_conciliacion_id = c.id, cobro_auto = true
       where id = f.id;
      n := n + 1;
    end if;
  end loop;

  -- 2) Pagos de Cade con descuento de confirming (0 % a 1,3 % por debajo, hasta 45 días), de una factura
  --    o de todas las pendientes de un mismo emisor y periodo. Solo si el ingreso admite UNA sola lectura.
  for c in
    select m.id, m.fecha, m.importe, public.emisor_de_cuenta(m.cuenta_origen) as emisor
      from public.conciliacion m
     where m.importe > 0 and m.cuenta_origen is not null
       and m.fecha >= (select min(fecha_factura) from public.facturas_emitidas
                        where estado = 'PENDIENTE' and upper(cliente) like '%CADE%')
       and not exists (select 1 from public.facturas_emitidas x where x.cobro_conciliacion_id = m.id)
     order by m.fecha, m.id
  loop
    continue when c.emisor is null;
    -- Si ya hay una factura marcada cobrada a mano (sin enlace) que explica este ingreso, no se toca.
    -- Al marcarla a mano se guarda el día en que se pulsa, no el del banco: si se marcó más tarde y el ingreso
    -- cae en su plazo de 45 días, también cuenta (si no, se asignaría a la factura del mes siguiente).
    continue when exists (
      select 1 from public.facturas_emitidas x
       where x.emisor = c.emisor and x.estado = 'COBRADA' and x.cobro_conciliacion_id is null
         and x.fecha_cobro >= c.fecha - 3
         and (x.fecha_cobro <= c.fecha + 3 or x.fecha_factura between c.fecha - 45 and c.fecha)
         and c.importe between x.total * 0.987 - 0.01 and x.total + 1);

    v_num := 0; v_ids := null;
    for g in
      with p as (
        select id, periodo, fecha_factura, numero_factura, total from public.facturas_emitidas
         where estado = 'PENDIENTE' and emisor = c.emisor and upper(cliente) like '%CADE%'
           and total > 0 and fecha_factura is not null
      )
      select array[p.id] as ids from p
       where c.fecha between p.fecha_factura and p.fecha_factura + 45
         and c.importe between p.total * 0.987 - 0.01 and p.total + 0.01
      union all
      select array_agg(p.id order by p.fecha_factura, p.numero_factura) from p
       group by p.periodo
      having count(*) >= 2
         and c.fecha >= max(p.fecha_factura) and c.fecha <= min(p.fecha_factura) + 45
         and c.importe between sum(p.total) * 0.987 - 0.01 and sum(p.total) + 0.01
    loop
      v_num := v_num + 1; v_ids := g.ids;
    end loop;
    continue when v_num <> 1;   -- nada o dudoso: lo decide una persona

    -- El ingreso se enlaza solo en la primera factura (restricción única en cobro_conciliacion_id).
    update public.facturas_emitidas
       set estado = 'COBRADA', fecha_cobro = c.fecha, cobro_conciliacion_id = c.id, cobro_auto = true
     where id = v_ids[1];
    if array_length(v_ids, 1) > 1 then
      update public.facturas_emitidas
         set estado = 'COBRADA', fecha_cobro = c.fecha, cobro_auto = true,
             notas = concat_ws(' · ', nullif(notas, ''),
               'Cobrada junto con la factura ' || (select numero_factura from public.facturas_emitidas where id = v_ids[1])
               || ' en un solo ingreso de ' || translate(to_char(c.importe, 'FM999,999,990.00'), ',.', '.,')
               || ' € del ' || to_char(c.fecha, 'DD/MM/YYYY'))
       where id = any(v_ids[2:]);
    end if;
    n := n + array_length(v_ids, 1);
  end loop;

  return n;
end $function$;
revoke all on function public.casar_cobros() from public, anon;
grant execute on function public.casar_cobros() to authenticated, service_role;

-- =====================================================================================
-- (b) y (d) Aviso diario de robots: igual que hoy, más facturas de Cade vencidas y
--     liquidaciones que faltan, y apuntando cada envío.
-- =====================================================================================
create or replace function public.aviso_robots(p_enviar boolean default true) returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  v_msg text := ''; v_cred record; v_dest record; r record; n int := 0; v_base text; v_banco boolean := false;
  v_ult record;
  v_hoy date := (now() at time zone 'Europe/Madrid')::date;
  v_dia_txt text; v_dia int; v_total int := 0;
  v_meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  for r in select banco, max(valida_hasta) filter (where estado='autorizada' and valida_hasta > now()) as hasta,
                  max(valida_hasta) as ultima
             from banco_sesiones where estado in ('autorizada','caducada') group by banco order by banco loop
    if r.hasta is null then
      v_msg := v_msg || E'\n• ' || r.banco || ': conexión caducada el ' || to_char(r.ultima at time zone 'Europe/Madrid','DD/MM') || '. No entran sus movimientos.';
      v_banco := true;
    elsif r.hasta < now() + interval '10 days' then
      v_msg := v_msg || E'\n• ' || r.banco || ': la conexión caduca el ' || to_char(r.hasta at time zone 'Europe/Madrid','DD/MM') || '.';
      v_banco := true;
    end if;
  end loop;
  select detalle into r from robot_salud where fuente='banco_sync';
  if found and r.detalle ~* '(EXPIRED|CLOSED)_SESSION|401' and not v_banco then
    v_msg := v_msg || E'\n• Alguna cuenta del banco no deja leer movimientos.'; v_banco := true;
  end if;
  for r in select fuente, estado, ultima_ejecucion, ultimo_dato, detalle from robot_salud where fuente in ('cartero','cartero_juan') loop
    if r.ultima_ejecucion < now() - interval '2 days' then
      v_msg := v_msg || E'\n• El correo de ' || case r.fuente when 'cartero' then 'David' else 'Juan' end || ' no se lee desde el ' || to_char(r.ultima_ejecucion at time zone 'Europe/Madrid','DD/MM') || '.';
    elsif r.estado <> 'ok' then
      v_msg := v_msg || E'\n• El correo de ' || case r.fuente when 'cartero' then 'David' else 'Juan' end || ' no entra' ||
        case when r.detalle ~* 'AUTHENTICATIONFAILED|CLAVE RECHAZADA' then ': el servidor rechaza la clave del buzón' else '' end ||
        coalesce(' (último correo leído: ' || to_char(left(r.ultimo_dato::text,10)::date,'DD/MM') || ')', '') || '.';
    end if;
  end loop;
  select ultima_ejecucion into r from robot_salud where fuente='banco_sync';
  if found and r.ultima_ejecucion < now() - interval '2 days' then
    v_msg := v_msg || E'\n• El robot del banco no se ejecuta desde el ' || to_char(r.ultima_ejecucion at time zone 'Europe/Madrid','DD/MM') || '.';
  end if;
  for r in select case fuente when 'factura_prior' then 'La factura automática de Prior' when 'aviso_vehiculos' then 'El aviso de furgonetas'
                  when 'recordatorios' then 'Los recordatorios por correo' when 'aviso_documentacion' then 'El aviso de documentación'
                  when 'banco_saldos' then null when 'banco_sync' then null when 'cartero' then null when 'cartero_juan' then null
                  when 'liquidacion_parser' then 'El lector de liquidaciones' when 'nominas_subir' then 'La subida de nóminas'
                  when 'correo_borrador' then 'El preparador de correos' else fuente end as nombre, count(*) as veces
             from robot_log where created_at > now() - interval '24 hours' and estado in ('error','fallo','volcado_error')
              and fuente not like 'banco\_%' group by 1 loop
    if r.nombre is not null then
      v_msg := v_msg || E'\n• ' || r.nombre || ' ha fallado ' || r.veces || case when r.veces = 1 then ' vez' else ' veces' end || ' desde ayer.';
    end if;
  end loop;

  -- Facturas a Cade sin cobrar pasado el día límite del mes siguiente al trabajado (misma regla que la pantalla).
  -- Sin día confirmado en configuración no se avisa de nada.
  select trim(valor) into v_dia_txt from configuracion where clave = 'cade_dia_cobro_limite';
  if v_dia_txt ~ '^\d{1,2}$' then v_dia := v_dia_txt::int; end if;
  if v_dia between 1 and 31 then
    for r in select emisor, numero_factura, periodo, total,
                    (date_trunc('month', periodo) + interval '1 month')::date + (v_dia - 1) as limite,
                    count(*) over () as cuantas
               from facturas_emitidas
              where estado = 'PENDIENTE' and upper(cliente) like '%CADE%'
                and v_hoy > (date_trunc('month', periodo) + interval '1 month')::date + (v_dia - 1)
              order by periodo, emisor, numero_factura limit 6 loop
      v_total := r.cuantas;
      v_msg := v_msg || E'\n• Cade no ha pagado la factura ' || r.numero_factura || ' de ' || initcap(r.emisor)
        || ' (' || v_meses[extract(month from r.periodo)::int] || ' de ' || extract(year from r.periodo)::int
        || coalesce(', ' || translate(to_char(r.total, 'FM999,999,990.00'), ',.', '.,') || ' €', '')
        || '). Tenía que estar cobrada el ' || to_char(r.limite, 'DD/MM') || '.';
    end loop;
    if v_total > 6 then v_msg := v_msg || E'\n• Y ' || (v_total - 6) || ' factura(s) más de Cade sin cobrar.'; end if;
  end if;

  -- Liquidaciones del mes anterior que faltan, a partir del día 10 (misma lógica que auditoria_rapida).
  if extract(day from v_hoy) >= 10 then
    for r in select t.transportista, t.repartidor, x.m
               from (select transportista, max(repartidor) as repartidor from emisores_transportistas
                      where vigente_hasta is null group by transportista) t,
                    (select (date_trunc('month', v_hoy) - interval '1 month')::date as m) x
              where not exists (select 1 from liquidaciones_cade l where l.transportista = t.transportista and l.mes = x.m)
              order by t.transportista loop
      v_msg := v_msg || E'\n• Falta la liquidación de ' || v_meses[extract(month from r.m)::int] || ' del repartidor '
        || coalesce(r.repartidor || ' (código ' || r.transportista || ')', 'con código ' || r.transportista) || '.';
    end loop;
  end if;

  if v_msg = '' then return 'ok'; end if;
  if v_banco then v_msg := v_msg || E'\nBancos: se renuevan en el ERP, Ajustes ▸ Bancos ▸ «Conectar banco».'; end if;
  v_msg := E'⚠️ ERP David · Revisión diaria' || v_msg;
  if not p_enviar then return v_msg; end if;
  select detalle, created_at into v_ult from robot_log where fuente='aviso_robots' and estado='alerta' order by id desc limit 1;
  if found and v_ult.created_at > now() - interval '70 hours' and position(v_msg in v_ult.detalle) = 1 then
    return 'sin cambios: no se repite';
  end if;
  select usuario, password, url_base into v_cred from robot_credenciales where plataforma = 'green_api' and activo limit 1;
  if v_cred.usuario is null then return 'sin_whatsapp_configurado'; end if;
  v_base := rtrim(coalesce(v_cred.url_base, 'https://api.green-api.com'), '/');
  for v_dest in select destino from avisos_whatsapp where activo and ('todo' = any(temas) or 'robots' = any(temas)) loop
    perform net.http_post(
      url := v_base || '/waInstance' || v_cred.usuario || '/sendMessage/' || v_cred.password,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('chatId', regexp_replace(v_dest.destino, '\D', '', 'g') || '@c.us', 'message', v_msg, 'linkPreview', false));
    insert into whatsapp_enviados (destino, robot) values (regexp_replace(v_dest.destino, '\D', '', 'g'), 'aviso_robots');
    n := n + 1;
  end loop;
  insert into robot_log (fuente, estado, detalle) values ('aviso_robots', 'alerta', v_msg || ' · enviado a ' || n);
  return 'enviado a ' || n;
end $$;
revoke all on function public.aviso_robots(boolean) from public, anon, authenticated;

-- (d) Aviso de calendario laboral: igual que hoy, apuntando el envío y respetando la columna temas
--     (antes iba a todos los destinos activos, también a quien solo debe recibir facturas).
create or replace function public.aviso_calendario_laboral(p_enviar boolean default true) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_anio int := extract(year from now())::int + 1;
  v_locales int;
  v_msg text;
  v_cred record;
  v_dest record;
  v_base text;
  n int := 0;
begin
  select count(*) into v_locales from public.festivos
   where fecha >= make_date(v_anio,1,1) and fecha <= make_date(v_anio,12,31) and ambito in ('Alcoi','Ontinyent');
  if v_locales > 0 then return 'ok: ya hay '||v_locales||' festivos locales de '||v_anio; end if;
  v_msg := E'⚠️ ERP David · Falta el calendario laboral de '||v_anio||E'\nNo están cargados los festivos locales de Alcoi y Ontinyent. Sin ellos, el ERP marcaría como "día sin pagar" los festivos de Cade.\nAbre el chat con Claude y dile: "actualiza el calendario laboral de '||v_anio||E'".';
  if not p_enviar then return v_msg; end if;
  select usuario, password, url_base into v_cred from public.robot_credenciales where plataforma='green_api' and activo limit 1;
  if v_cred.usuario is null then return 'sin_whatsapp_configurado'; end if;
  v_base := rtrim(coalesce(v_cred.url_base,'https://api.green-api.com'),'/');
  for v_dest in select destino from public.avisos_whatsapp where activo and ('todo' = any(temas) or 'robots' = any(temas)) loop
    perform net.http_post(
      url := v_base||'/waInstance'||v_cred.usuario||'/sendMessage/'||v_cred.password,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('chatId', regexp_replace(v_dest.destino,'\D','','g')||'@c.us', 'message', v_msg));
    insert into public.whatsapp_enviados (destino, robot) values (regexp_replace(v_dest.destino,'\D','','g'), 'calendario_laboral');
    n := n + 1;
  end loop;
  insert into public.robot_log (fuente, estado, detalle) values ('calendario_laboral','alerta','Aviso de calendario '||v_anio||' enviado a '||n||' destino(s)');
  return 'enviado a '||n;
end $function$;
revoke all on function public.aviso_calendario_laboral(boolean) from public, anon, authenticated;

-- (d) Avisos del banco en espera: igual que hoy, apuntando el envío y descartando los de un destino
--     que entre tanto se haya desactivado o ya no reciba avisos de robots.
create or replace function public.enviar_avisos_en_espera() returns text
language plpgsql security definer set search_path to 'public' as $function$
declare v_cred record; r record; v_base text; n int := 0; c int := 0;
begin
  -- Nunca antes de las 9:00 de Madrid, se llame cuando se llame.
  if (now() at time zone 'Europe/Madrid')::time < time '09:00' then return 'aun no son las 9'; end if;
  select usuario, password, url_base into v_cred from robot_credenciales where plataforma='green_api' and activo limit 1;
  if v_cred.usuario is null then return 'sin_whatsapp_configurado'; end if;
  v_base := rtrim(coalesce(v_cred.url_base,'https://api.green-api.com'),'/');
  for r in select * from avisos_en_espera where estado='pendiente' and enviar_desde <= now() order by id for update skip locked loop
    -- Si el banco ya se ha renovado mientras tanto, o el aviso es viejo, no se manda.
    if r.creado_en < now() - interval '20 hours'
       or exists (select 1 from banco_sesiones s where s.banco=r.banco and s.estado='autorizada' and s.valida_hasta > now() + interval '15 days')
       or not exists (select 1 from avisos_whatsapp w where w.activo
                       and regexp_replace(w.destino,'\D','','g') = regexp_replace(r.destino,'\D','','g')) then
      update avisos_en_espera set estado='descartado', resuelto_en=now() where id=r.id; c := c+1; continue;
    end if;
    perform net.http_post(url := v_base||'/waInstance'||v_cred.usuario||'/sendMessage/'||v_cred.password,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('chatId', regexp_replace(r.destino,'\D','','g')||'@c.us', 'message', r.mensaje, 'linkPreview', false));
    insert into whatsapp_enviados (destino, robot) values (regexp_replace(r.destino,'\D','','g'), 'avisos_en_espera');
    update avisos_en_espera set estado='enviado', resuelto_en=now() where id=r.id; n := n+1;
  end loop;
  if n + c > 0 then
    insert into robot_log (fuente, estado, detalle) values ('avisos_en_espera','ok', n||' aviso(s) del banco enviados a las 9:00, '||c||' descartado(s)');
  end if;
  return n||' enviados, '||c||' descartados';
end $function$;
revoke all on function public.enviar_avisos_en_espera() from public, anon, authenticated;

-- =====================================================================================
-- (c) Tope de facturación por año (todos los años con facturas). v_tope_facturacion no se toca.
--     El tope es el que hay hoy en config_emisores: no se guarda el de años anteriores.
-- =====================================================================================
create or replace view public.v_tope_facturacion_anual with (security_invoker = true) as
  select e.emisor,
         a.anio,
         e.tope_anual_base as tope,
         round(coalesce(sum(f.base_imponible), 0), 2) as facturado,
         round(e.tope_anual_base - coalesce(sum(f.base_imponible), 0), 2) as margen_restante,
         round(coalesce(sum(f.base_imponible), 0) / nullif(e.tope_anual_base, 0) * 100, 1) as pct_consumido
    from public.config_emisores e
   cross join (select distinct extract(year from fecha_factura)::int as anio from public.facturas_emitidas) a
    left join public.facturas_emitidas f
      on f.emisor = e.emisor and extract(year from f.fecha_factura)::int = a.anio
   group by e.emisor, a.anio, e.tope_anual_base;
revoke all on public.v_tope_facturacion_anual from public, anon, authenticated;
grant select on public.v_tope_facturacion_anual to authenticated, service_role;

-- =====================================================================================
-- (e) Conexiones de banco que se empezaron y no se terminaron: se marcan, no se borran.
-- =====================================================================================
create or replace function public.limpiar_conexiones_a_medias() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  update banco_sesiones set estado = 'abandonada', updated_at = now()
   where estado = 'esperando_autorizacion' and created_at < now() - interval '2 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.limpiar_conexiones_a_medias() from public, anon, authenticated;
grant execute on function public.limpiar_conexiones_a_medias() to service_role;

-- Opcional (no se pidió programarla): quitar los dos guiones para que se ejecute sola cada noche.
-- select cron.schedule('limpiar-conexiones-banco', '50 2 * * *', $c$ select public.limpiar_conexiones_a_medias() $c$);

/* =====================================================================================
   PRUEBAS
   Ejecutar cada bloque DO por separado, DESPUÉS de aplicar lo de arriba. Todos terminan con un error
   a propósito que deshace lo que hayan tocado (incluidos los WhatsApp encolados, que no llegan a salir).
   Si el mensaje empieza por «PRUEBA BIEN», la parte funciona.

-- (a) Confirming, agrupado y cuenta desconocida
do $p$
declare v_iban text := 'ES0000000000000000000001'; v_ok int; v_enl int; v_pend text;
begin
  insert into config_emisores (emisor, nombre, nif, cuenta_iban) values ('PRUEBA1', 'Prueba', '00000000T', v_iban);
  insert into facturas_emitidas (emisor, cliente, concepto, periodo, fecha_factura, numero_factura, base_imponible, iva_pct) values
    ('PRUEBA1','CADE','confirming','2099-01-01','2099-01-31',9001,1000,21),
    ('PRUEBA1','CADE','grupo 1','2099-05-01','2099-05-31',9002,500,21),
    ('PRUEBA1','CADE','grupo 2','2099-05-01','2099-05-31',9003,700,21),
    ('PRUEBA1','CADE','cuenta desconocida','2099-09-01','2099-09-30',9004,300,21);
  insert into conciliacion (fecha, concepto, importe, tipo, cuenta_origen, dedup_key) values
    ('2099-03-05','PRUEBA A',1200.32,'ingreso',v_iban,'prueba-cobro-a'),
    ('2099-07-05','PRUEBA B',1440.00,'ingreso',v_iban,'prueba-cobro-b'),
    ('2099-11-05','PRUEBA C', 360.00,'ingreso','ES9999999999999999999999','prueba-cobro-c');
  perform casar_cobros();
  select count(*) filter (where estado='COBRADA'), count(cobro_conciliacion_id) into v_ok, v_enl
    from facturas_emitidas where emisor='PRUEBA1';
  select estado into v_pend from facturas_emitidas where emisor='PRUEBA1' and numero_factura=9004;
  if v_ok <> 3 or v_enl <> 2 or v_pend <> 'PENDIENTE' then
    raise exception 'PRUEBA MAL: cobradas %, enlazadas %, la 9004 está %', v_ok, v_enl, v_pend;
  end if;
  raise exception 'PRUEBA BIEN (a): 3 cobradas, 2 enlazadas, la de cuenta desconocida sigue pendiente. Todo deshecho.';
end $p$;

-- (b) Líneas nuevas del aviso (no envía: p_enviar = false)
do $p$
declare v text;
begin
  insert into configuracion (clave, valor) values ('cade_dia_cobro_limite','1')
    on conflict (clave) do update set valor = '1';
  insert into facturas_emitidas (emisor, cliente, concepto, periodo, fecha_factura, numero_factura, base_imponible, iva_pct)
    values ('PRUEBA1','CADE','vencida','2020-01-01','2020-01-31',9001,100,21);
  v := aviso_robots(false);
  if position('Cade no ha pagado la factura 9001' in v) = 0 then raise exception 'PRUEBA MAL: %', v; end if;
  raise exception 'PRUEBA BIEN (b). Así quedaría el mensaje (las liquidaciones solo salen desde el día 10): %', v;
end $p$;

-- (c) La vista cuadra con las facturas
do $p$
declare a numeric; b numeric;
begin
  select coalesce(sum(facturado),0) into a from v_tope_facturacion_anual;
  select coalesce(sum(round(s,2)),0) into b from (
    select sum(f.base_imponible) s from facturas_emitidas f join config_emisores e on e.emisor = f.emisor
     group by f.emisor, extract(year from f.fecha_factura)) x;
  if a <> b then raise exception 'PRUEBA MAL: vista % y facturas %', a, b; end if;
  raise exception 'PRUEBA BIEN (c): % € en la vista y en las facturas', a;
end $p$;

-- (d) Apunte de envíos. Desactiva los destinos reales y usa uno falso; todo se deshace.
do $p$
declare v_antes int; v_despues int; v_cal text; v_esp text; v_filas int;
begin
  update avisos_whatsapp set activo = false;
  insert into avisos_whatsapp (destino, nombre, activo, temas) values ('34000000000','Prueba',true,'{todo}');
  v_antes := whatsapp_destinatarios_mes();
  v_cal := aviso_calendario_laboral(true);
  insert into avisos_en_espera (destino, banco, mensaje, enviar_desde) values ('34000000000','PRUEBA','prueba', now() - interval '1 minute');
  v_esp := enviar_avisos_en_espera();
  insert into whatsapp_enviados (destino, robot) values ('34000000001','prueba'), ('34 000 000 001','prueba');
  v_despues := whatsapp_destinatarios_mes();
  select count(*) into v_filas from whatsapp_enviados where destino = '34000000000';
  if v_despues - v_antes not in (1, 2) then raise exception 'PRUEBA MAL: antes %, después %', v_antes, v_despues; end if;
  raise exception 'PRUEBA BIEN (d): calendario «%», en espera «%», % envío(s) apuntados al destino falso (0 solo si ya hay festivos y aún no son las 9)', v_cal, v_esp, v_filas;
end $p$;

-- (e) Solo se marca la conexión vieja
do $p$
declare v_vieja text; v_nueva text; i1 bigint; i2 bigint;
begin
  insert into banco_sesiones (banco, estado, created_at) values ('PRUEBA','esperando_autorizacion', now() - interval '3 days') returning id into i1;
  insert into banco_sesiones (banco, estado) values ('PRUEBA','esperando_autorizacion') returning id into i2;
  perform limpiar_conexiones_a_medias();
  select estado into v_vieja from banco_sesiones where id = i1;
  select estado into v_nueva from banco_sesiones where id = i2;
  if v_vieja <> 'abandonada' or v_nueva <> 'esperando_autorizacion' then raise exception 'PRUEBA MAL: vieja %, nueva %', v_vieja, v_nueva; end if;
  raise exception 'PRUEBA BIEN (e). Todo deshecho.';
end $p$;

-- Permisos (solo lectura): ninguna debe dar acceso a anon; authenticated solo casar_cobros.
select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as autenticado
  from pg_proc p where p.pronamespace = 'public'::regnamespace
   and p.proname in ('casar_cobros','emisor_de_cuenta','aviso_robots','aviso_calendario_laboral',
                     'enviar_avisos_en_espera','whatsapp_destinatarios_mes','limpiar_conexiones_a_medias');
===================================================================================== */

-- v1 (2-ene-2027, auditoría): tickets de un rato para abrir las páginas de conectar banco y correo.
-- APLICADO el 2-ene-2027. Aplicar ANTES de desplegar banco-auth y correo-auth.
-- robot: 'banco' | 'correo' (ticket, 10 minutos) · 'correo-state' (código de vuelta de Google, un solo uso).
create table if not exists public.accesos_tickets (
  ticket text primary key,
  robot text,
  creado_en timestamptz default now()
);
-- RLS activado y sin políticas: solo los robots (clave de servicio) pueden leer o escribir.
alter table public.accesos_tickets enable row level security;
revoke all on public.accesos_tickets from anon, authenticated;
grant select, insert, update, delete on public.accesos_tickets to service_role;
