-- Mantenimiento de furgonetas: plan de revisiones, vista de vencimientos y registro de avisos (aplicada 3-dic-2026).
-- Ver la migración aplicada en la base (vehiculos_vencimientos_avisos) para el texto completo de la vista.
create table if not exists public.furgonetas_revisiones_plan (
  id uuid primary key default gen_random_uuid(),
  furgoneta_id uuid not null references public.furgonetas(id) on delete cascade,
  tipo text not null, cada_meses int, cada_km int, ultima_fecha date, ultimo_km int, proxima_fecha date,
  preaviso_dias int not null default 30, activo boolean not null default true, notas text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.furgonetas_revisiones_plan enable row level security;
create policy p_revplan_admin on public.furgonetas_revisiones_plan for all to authenticated using (es_admin()) with check (es_admin());
create trigger revplan_touch before update on public.furgonetas_revisiones_plan for each row execute function public.seguros_touch();
create or replace function public.revplan_desde_historial() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update furgonetas_revisiones_plan p set ultima_fecha = new.fecha, ultimo_km = coalesce(new.km, p.ultimo_km), proxima_fecha = null
   where p.furgoneta_id = new.furgoneta_id and lower(p.tipo) = lower(coalesce(new.tipo,'')) and (p.ultima_fecha is null or p.ultima_fecha <= new.fecha);
  return new;
end $$;
create trigger revplan_desde_historial after insert on public.furgonetas_mantenimientos_hist for each row execute function public.revplan_desde_historial();
-- v_vencimientos_vehiculos: une ITV, seguros de furgoneta (sin «Mockup»), pólizas del módulo Seguros ligadas a furgoneta y plan de revisiones.
create table if not exists public.avisos_vehiculos_log (
  id bigserial primary key, clave text not null, umbral text not null, fecha_objetivo date,
  enviado_en timestamptz not null default now(), canal text, unique (clave, umbral, fecha_objetivo)
);
alter table public.avisos_vehiculos_log enable row level security;
create policy p_avlog_admin on public.avisos_vehiculos_log for select to authenticated using (es_admin());
-- cron: aviso-vehiculos-diario '5 7 * * *' → edge function aviso-vehiculos
