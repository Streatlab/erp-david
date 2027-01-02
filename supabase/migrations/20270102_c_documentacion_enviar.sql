-- 2-ene-2027 (Rubén: «automatizar la solicitud y envío de documentación»). APLICADO.
-- La llave del robot se crea aleatoria en robot_llaves (no va aquí).
update config_emisores set email_cade_documentacion='rrhh@cade-distribucion.com',
  email_cade_documentacion_cc = case emisor when 'DAVID' then 'davidsanzn@gmail.com' when 'JUAN' then 'admin@streatlab.com' end
 where emisor in ('DAVID','JUAN');
select cron.schedule('documentacion-enviar-cada-hora', '10 7-20 * * *', $c$ select net.http_get(url:='https://rribmludsuirmyprfkop.supabase.co/functions/v1/documentacion-enviar?llave='||(select llave from public.robot_llaves where robot='documentacion-enviar'), timeout_milliseconds:=120000) $c$);
