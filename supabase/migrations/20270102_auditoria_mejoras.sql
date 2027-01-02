-- Auditoría 2-ene-2027 (Rubén: «Sí, aplica las 8 mejoras»). Todo reversible.

-- 1) Numeración de facturas: nunca dos con el mismo número, emisor, serie y año.
create unique index if not exists uq_factura_numero_anio on public.facturas_emitidas
  (emisor, coalesce(serie,''), (extract(year from fecha_factura)), numero_factura);

-- 2) El lector de liquidaciones numeraba con el máximo histórico, sin mirar el año: en 2027 habría seguido en 28, 29…
--    Las facturas que crea el lector toman aquí el siguiente número de su emisor y su año (con candado contra dobles).
create or replace function public.facturas_numero_por_anio() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if coalesce(new.serie,'') = '' and new.notas like 'Generada desde liquidación%' and new.fecha_factura is not null then
    perform pg_advisory_xact_lock(hashtext('factura-numero-' || new.emisor));
    select coalesce(max(numero_factura),0) + 1 into new.numero_factura from facturas_emitidas
     where emisor = new.emisor and coalesce(serie,'') = ''
       and extract(year from fecha_factura) = extract(year from new.fecha_factura);
  end if;
  return new;
end $$;
drop trigger if exists trg_facturas_numero_por_anio on public.facturas_emitidas;
create trigger trg_facturas_numero_por_anio before insert on public.facturas_emitidas
  for each row execute function public.facturas_numero_por_anio();

-- 3) Aviso diario de robots: en cristiano, sin códigos, sin repetir el mismo banco tres veces,
--    vigila también los robots que no tenían salud, y si nada cambia solo lo repite cada 3 días.
create or replace function public.aviso_robots(p_enviar boolean default true) returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  v_msg text := ''; v_cred record; v_dest record; r record; n int := 0; v_base text; v_banco boolean := false;
  v_ult record;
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
    n := n + 1;
  end loop;
  insert into robot_log (fuente, estado, detalle) values ('aviso_robots', 'alerta', v_msg || ' · enviado a ' || n);
  return 'enviado a ' || n;
end $$;
revoke all on function public.aviso_robots(boolean) from public, anon, authenticated;

-- 4) Chequeo rápido para el chat.
create or replace function public.auditoria_rapida() returns table(tema text, aviso text)
language sql security definer set search_path to 'public' as $$
  select 'festivos', 'Faltan los festivos de ' || a::text from (select extract(year from now())::int a union all
      select extract(year from now())::int + 1 where extract(month from now()) = 12) y
    where not exists (select 1 from festivos where extract(year from fecha) = y.a)
  union all select 'festivos locales', 'Faltan los festivos locales de ' || extract(year from now())::int
    where not exists (select 1 from festivos where extract(year from fecha) = extract(year from now()) and ambito in ('Alcoi','Ontinyent'))
  union all select 'cobros', 'Factura ' || numero_factura || ' de ' || emisor || ' a ' || cliente || ' sin cobrar desde el ' || to_char(fecha_factura,'DD/MM/YYYY')
    from facturas_emitidas where estado = 'PENDIENTE' and fecha_factura < current_date - 40
  union all select 'liquidaciones', 'Falta la liquidación de ' || to_char(m,'MM/YYYY') || ' del código ' || t.transportista
    from (select distinct transportista from emisores_transportistas where vigente_hasta is null) t,
         (select date_trunc('month', current_date - interval '1 month')::date m) x
    where extract(day from current_date) > 10 and not exists (select 1 from liquidaciones_cade l where l.transportista = t.transportista and l.mes = x.m)
  union all select 'facturas', 'Liquidación ' || transportista || ' ' || to_char(mes,'MM/YYYY') || ' sin factura'
    from liquidaciones_cade where factura_id is null and mes >= current_date - 100
  union all select 'bancos', banco || ' sin conexión válida' from banco_sesiones where estado in ('autorizada','caducada')
    group by banco having max(valida_hasta) filter (where estado = 'autorizada' and valida_hasta > now()) is null
  union all select 'robots', fuente || ': ' || estado from robot_salud where estado not in ('ok','caduca_pronto','caducada','aviso')
  union all select 'robots', fuente || ' falló ' || count(*) || ' vez/veces en 24 h' from robot_log
    where created_at > now() - interval '24 hours' and estado in ('error','fallo','volcado_error') group by fuente
  union all select 'crons', j.jobname || ' falló ' || count(*) || ' vez/veces en 24 h' from cron.job_run_details d join cron.job j on j.jobid = d.jobid
    where d.start_time > now() - interval '24 hours' and d.status <> 'succeeded' group by j.jobname
  union all select 'correo', count(*) || ' correo(s) de liquidación sin procesar' from correo_entrante
    where tipo = 'liquidacion' and estado in ('error','nuevo','pendiente_parser') having count(*) > 0
  union all select 'avisos', count(*) || ' aviso(s) en espera sin salir' from avisos_en_espera
    where estado = 'pendiente' and enviar_desde < now() - interval '2 hours' having count(*) > 0
  union all select 'tareas', 'Tarea abierta hace más de 30 días: ' || titulo from tareas where upper(estado) <> 'HECHA' and created_at < now() - interval '30 days'
  union all select 'tope', emisor || ' lleva el ' || pct_consumido || ' % del tope anual' from v_tope_facturacion where pct_consumido >= 80
$$;
revoke all on function public.auditoria_rapida() from public, anon, authenticated;

-- 5) Funciones antiguas de acceso que ya no usa nadie: fuera del alcance de la web.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('admin_guardar_usuario','admin_listar_usuarios','login_pin','login_google') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
  end loop;
end $$;

-- 6) El historial de tareas programadas crecía sin fin: se guarda solo una semana.
select cron.schedule('limpiar-historial-cron', '40 2 * * *',
  $c$ delete from cron.job_run_details where end_time < now() - interval '7 days' $c$);
