-- 5-dic-2026 · Seguridad: llaves aleatorias de robots en tabla (no en código); funciones internas sin ejecución pública.
create table if not exists public.robot_llaves (robot text primary key, llave text not null default encode(gen_random_bytes(24),'hex'), creada timestamptz not null default now());
alter table public.robot_llaves enable row level security;
revoke all on public.robot_llaves from anon, authenticated;
insert into public.robot_llaves(robot) values ('aviso-documentacion'),('aviso-vehiculos'),('factura-prior'),('liquidacion-parser') on conflict do nothing;
-- Los cron leen la llave: '...?llave=' || (select llave from public.robot_llaves where robot='<robot>')
revoke execute on function public.aviso_calendario_laboral(boolean) from public, anon, authenticated;
revoke execute on function public.aviso_robots(boolean) from public, anon, authenticated;
revoke execute on function public.revisar_dias_no_pagados() from public, anon, authenticated;
revoke execute on function public.casar_cobros() from public, anon;
revoke execute on function public.generar_facturas_cade(date) from public, anon;
-- casar_cobros y generar_facturas_cade: al inicio 'if auth.uid() is not null and not public.es_admin() then raise exception ''solo administradores''; end if;'
