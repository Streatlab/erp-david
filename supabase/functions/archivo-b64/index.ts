// ARCHIVO B64 — ERP David. Devuelve en base64 un fichero del almacén «documentacion» (solo lectura).
// Uso interno del asistente para entregar a Rubén facturas y relaciones en el chat.
// ?llave=..&ruta=paquetes/DAVID/2026-11/...zip   (la llave vive en el secreto ARCHIVO_LLAVE, nunca en el repo)
import { createClient } from 'jsr:@supabase/supabase-js@2';
const LLAVE = Deno.env.get('ARCHIVO_LLAVE') ?? '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (!LLAVE || u.searchParams.get('llave') !== LLAVE) return new Response('no', { status: 401 });
  const ruta = u.searchParams.get('ruta') ?? '';
  if (!ruta || ruta.includes('..')) return Response.json({ error: 'ruta' }, { status: 400 });
  const { data, error } = await sb.storage.from('documentacion').download(ruta);
  if (error || !data) return Response.json({ error: error?.message ?? 'no existe' }, { status: 404 });
  const b = new Uint8Array(await data.arrayBuffer());
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return Response.json({ ruta, bytes: b.length, b64: btoa(s) });
});
