-- Módulo Seguros (coche, hogar, vida, salud…): aplicada en la base de David el 1-dic-2026.
create table if not exists public.seguros (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'coche' check (tipo in ('coche','furgoneta','moto','hogar','vida','salud','accidentes','responsabilidad_civil','decesos','autonomo','otro')),
  titular text,
  bien_asegurado text,
  furgoneta_id uuid references public.furgonetas(id) on delete set null,
  compania text not null,
  numero_poliza text,
  modalidad text,
  mediador_nombre text,
  mediador_telefono text,
  telefono_asistencia text,
  email text,
  coberturas jsonb not null default '[]'::jsonb,
  franquicia_eur numeric(10,2),
  capital_asegurado_eur numeric(12,2),
  prima_anual_eur numeric(10,2),
  forma_pago text not null default 'anual' check (forma_pago in ('anual','semestral','trimestral','mensual')),
  fecha_inicio date,
  fecha_renovacion date,
  fecha_proximo_cobro date,
  renovacion_automatica boolean not null default true,
  preaviso_dias int not null default 30,
  estado text not null default 'activa' check (estado in ('activa','en_revision','cancelada')),
  documento_url text,
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.seguros is 'Pólizas de seguro (coche, hogar, vida, salud...). Coberturas: [{nombre, incluida, limite, franquicia}]';
alter table public.seguros enable row level security;
create policy p_seguros_admin on public.seguros for all to authenticated using (es_admin()) with check (es_admin());
create index if not exists seguros_renovacion_idx on public.seguros (fecha_renovacion) where estado <> 'cancelada';
create or replace function public.seguros_touch() returns trigger language plpgsql set search_path = public as $$ begin new.updated_at := now(); return new; end $$;
create trigger seguros_touch before update on public.seguros for each row execute function public.seguros_touch();
