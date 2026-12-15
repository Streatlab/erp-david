-- Repartidores sin correo: entran con nombre + PIN de 4 cifras que pone un admin (Rubén, 15-dic-2026).
-- El PIN va cifrado (bcrypt). Los PIN antiguos de usuarios.pin_hash no valen: solo cuenta uno fijado desde hoy.
alter table public.usuarios
  add column if not exists pin_fijado_en timestamptz,
  add column if not exists pin_intentos int not null default 0,
  add column if not exists pin_bloqueado_hasta timestamptz;

create or replace function public.usuario_pin_fijar(p_id int, p_pin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un administrador puede poner PIN'; end if;
  if p_pin !~ '^\d{4}$' then raise exception 'El PIN debe tener 4 cifras'; end if;
  update public.usuarios
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')), pin_fijado_en = now(), pin_intentos = 0, pin_bloqueado_hasta = null
   where id = p_id and perfil = 'repartidor';
  if not found then raise exception 'Solo los repartidores entran con nombre + PIN'; end if;
end $$;
revoke all on function public.usuario_pin_fijar(int, text) from public, anon;
grant execute on function public.usuario_pin_fijar(int, text) to authenticated;

-- Solo la usa la función «acceso» (llave de servicio). 5 fallos → 15 minutos bloqueado.
create or replace function public.usuario_pin_comprobar(p_id int, p_pin text)
returns table(resultado text, bloqueado_hasta timestamptz, restantes int)
language plpgsql security definer set search_path = public as $$
declare r public.usuarios%rowtype;
begin
  select * into r from public.usuarios where id = p_id and activo and perfil = 'repartidor';
  if not found or r.pin_fijado_en is null or r.pin_hash is null then return query select 'sin_pin_nombre'::text, null::timestamptz, 0; return; end if;
  if r.pin_bloqueado_hasta is not null and r.pin_bloqueado_hasta > now() then return query select 'bloqueado'::text, r.pin_bloqueado_hasta, 0; return; end if;
  if r.pin_hash = extensions.crypt(p_pin, r.pin_hash) then
    update public.usuarios set pin_intentos = 0, pin_bloqueado_hasta = null where id = p_id;
    return query select 'ok'::text, null::timestamptz, 5; return;
  end if;
  if r.pin_intentos + 1 >= 5 then
    update public.usuarios set pin_intentos = 0, pin_bloqueado_hasta = now() + interval '15 minutes' where id = p_id;
    return query select 'bloqueado'::text, now() + interval '15 minutes', 0; return;
  end if;
  update public.usuarios set pin_intentos = r.pin_intentos + 1 where id = p_id;
  return query select 'incorrecto'::text, null::timestamptz, 5 - (r.pin_intentos + 1);
end $$;
revoke all on function public.usuario_pin_comprobar(int, text) from public, anon, authenticated;
