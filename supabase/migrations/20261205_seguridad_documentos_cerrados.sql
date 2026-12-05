-- 5-dic-2026 · Seguridad: el almacén de documentos (facturas, certificados, recibos) deja de estar abierto a anon.
drop policy if exists doc_insert on storage.objects;
drop policy if exists doc_select on storage.objects;
drop policy if exists doc_update on storage.objects;
drop policy if exists portal_fotos_subir on storage.objects;
create policy doc_insert on storage.objects for insert to authenticated with check (bucket_id = 'documentacion' and public.es_admin());
create policy doc_select on storage.objects for select to authenticated using (bucket_id = 'documentacion' and public.es_admin());
create policy doc_update on storage.objects for update to authenticated using (bucket_id = 'documentacion' and public.es_admin());
create policy portal_fotos_subir on storage.objects for insert to authenticated with check (bucket_id = 'portal-fotos');
revoke execute on function public.revplan_desde_historial() from public, anon, authenticated;
