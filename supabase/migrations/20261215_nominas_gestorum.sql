-- Nóminas de Gestorum → «Mi carpeta» del portal (15-dic-2026).
-- Cubo privado: cada repartidor solo lee su carpeta (primer tramo de la ruta = su conductor_id); admin, todo.
insert into storage.buckets (id, name, public) values ('nominas', 'nominas', false)
on conflict (id) do nothing;

drop policy if exists nominas_lectura on storage.objects;
create policy nominas_lectura on storage.objects for select to authenticated
using (bucket_id = 'nominas' and (public.es_admin() or split_part(name, '/', 1) = public.mi_conductor_id()::text));

-- Una nómina por persona y mes: el robot puede repetir sin duplicar.
create unique index if not exists empleado_documentos_unico on public.empleado_documentos (conductor_id, tipo, fecha);
