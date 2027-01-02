-- v1 (2-ene-2027, auditoría): tickets de un rato para abrir las páginas de conectar banco y correo.
-- SIN EJECUTAR. Aplicar ANTES de desplegar banco-auth y correo-auth.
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
