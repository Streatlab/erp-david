-- Recordatorios diarios por correo hasta marcarlos como hechos (Rubén, 18-dic-2026).
-- Aplicada desde el chat; la llave del robot es aleatoria y vive en robot_llaves (no aquí).
create table if not exists public.recordatorios (
  id bigserial primary key, asunto text not null, texto text not null, para text not null,
  activo boolean not null default true, ultimo_envio date, hecho_en timestamptz, created_at timestamptz not null default now());
alter table public.recordatorios enable row level security;
create policy recordatorios_admin on public.recordatorios for all to authenticated using (public.es_admin()) with check (public.es_admin());
-- cron: recordatorios-diario '20 7 * * *' → función recordatorios?llave=(robot_llaves 'recordatorios')
