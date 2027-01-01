// CORREO · BORRADOR — ERP David (1-ene-2027, Rubén: la factura de Prior, como borrador en el correo de David; «Autorizo»).
// Nunca envía nada. ?llave=.. (robot_llaves 'correo-borrador')
//   &ver=prior            → últimos correos con Muestrarios Prior en el Gmail de David (solo lectura)
//   &borrador=<factura>   → deja un borrador con el PDF de la factura. POST { para?, asunto, cuerpo }
//   &comprobar=<borrador> → destinatario, asunto y adjuntos de un borrador
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const G = 'https://gmail.googleapis.com/gmail/v1/users/me';
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const utf = (t: string) => new TextEncoder().encode(t);
const enc = (t: string) => `=?UTF-8?B?${b64(utf(t))}?=`;
const lineas = (t: string) => t.replace(/.{76}/g, '$&\r\n');

async function tokenGmail() {
  const { data } = await sb.from('robot_credenciales').select('cuenta, usuario, password').eq('plataforma', 'google').eq('activo', true);
  const app = data?.find((c) => c.cuenta === 'app'), tok = data?.find((c) => c.cuenta === 'cartero');
  if (!app || !tok) throw new Error('sin credenciales de Google');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: app.usuario, client_secret: app.password, refresh_token: tok.password, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!r.ok) throw new Error('Google: ' + (j.error ?? r.status));
  return { token: j.access_token as string, buzon: tok.usuario as string };
}
const cab = (m: any, n: string) => m.payload?.headers?.find((h: any) => h.name.toLowerCase() === n)?.value ?? null;
const partes = (p: any): any[] => p ? [p, ...(p.parts ?? []).flatMap(partes)] : [];
const texto = (m: any) => { const p = partes(m.payload).find((x) => x.mimeType === 'text/plain' && x.body?.data); if (!p) return m.snippet ?? '';
  return new TextDecoder().decode(Uint8Array.from(atob(p.body.data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))).slice(0, 1200); };
const resumen = (m: any) => ({ id: m.id, de: cab(m, 'from'), para: cab(m, 'to'), cc: cab(m, 'cc'), asunto: cab(m, 'subject'), fecha: cab(m, 'date'), etiquetas: m.labelIds,
  adjuntos: partes(m.payload).filter((p) => p.filename).map((p) => ({ nombre: p.filename, bytes: p.body?.size })), texto: texto(m) });

Deno.serve(async (req) => {
  const u = new URL(req.url), k = u.searchParams.get('llave');
  const { data: ll } = await sb.from('robot_llaves').select('llave').eq('robot', 'correo-borrador').maybeSingle();
  if (!k || !ll?.llave || ll.llave !== k) return new Response('no', { status: 403 });
  try {
    const { token, buzon } = await tokenGmail();
    const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const pedir = async (ruta: string, o: RequestInit = {}) => { const r = await fetch(G + ruta, { headers: H, ...o }); const j = await r.json(); if (!r.ok) throw new Error('Gmail: ' + JSON.stringify(j).slice(0, 250)); return j; };

    if (u.searchParams.get('ver') === 'prior') {
      const q = encodeURIComponent('in:anywhere {muestrarios prior} newer_than:400d');
      const l = await pedir(`/messages?q=${q}&maxResults=12`);
      const out = []; for (const m of l.messages ?? []) out.push(resumen(await pedir(`/messages/${m.id}?format=full`)));
      return Response.json({ buzon, n: out.length, out });
    }
    const c = u.searchParams.get('comprobar');
    if (c) { const d = await pedir(`/drafts/${encodeURIComponent(c)}?format=full`); return Response.json({ buzon, borrador: d.id, ...resumen(d.message) }); }

    const fid = u.searchParams.get('borrador');
    if (!fid) return Response.json({ error: 'nada que hacer' }, { status: 400 });
    const { para, asunto, cuerpo } = await req.json();
    const { data: f } = await sb.from('facturas_emitidas').select('numero_factura, pdf_ruta').eq('id', fid).single();
    if (!f?.pdf_ruta) throw new Error('factura sin PDF');
    const { data: blob, error } = await sb.storage.from('documentacion').download(f.pdf_ruta);
    if (error || !blob) throw new Error('no se pudo leer el PDF');
    const pdf = new Uint8Array(await blob.arrayBuffer());
    const nombre = `FACTURA_${f.numero_factura}.pdf`, bnd = 'b' + crypto.randomUUID();
    const raw = [`From: ${buzon}`, ...(para ? [`To: ${para}`] : []), `Subject: ${enc(asunto)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${bnd}"`, '',
      `--${bnd}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lineas(b64(utf(cuerpo))),
      `--${bnd}`, `Content-Type: application/pdf; name="${nombre}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${nombre}"`, '', lineas(b64(pdf)), `--${bnd}--`, ''].join('\r\n');
    const d = await pedir('/drafts', { method: 'POST', body: JSON.stringify({ message: { raw: b64(utf(raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') } }) });
    await sb.from('robot_log').insert({ fuente: 'correo_borrador', estado: 'ok', detalle: `borrador de la factura ${f.numero_factura} en ${buzon} (sin enviar)` });
    return Response.json({ ok: true, borrador: d.id, mensaje: d.message?.id, buzon });
  } catch (e) { return Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 }); }
});
