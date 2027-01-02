// CORREO · BORRADOR — ERP David (1-ene-2027, Rubén: la factura de Prior, como borrador en el correo de David; «Autorizo»).
// v2 (1-ene-2027, Rubén): la cuenta que envía va siempre en copia, y las facturas de Juan ya no salen del correo de David:
//     se entrega un fichero .eml que se abre como mensaje sin enviar desde admin@ (igual que las de Cade).
// Nunca envía nada. ?llave=.. (robot_llaves 'correo-borrador')
//   &ver=prior | &ver=cade → últimos correos con Muestrarios Prior, o de Cade que hablen de «proveedor», en el Gmail de David (solo lectura)
//   &borrador=<factura>   → POST { para?, asunto, cuerpo }. De David: borrador en su Gmail. De Juan: .eml en documentacion/
//   &comprobar=<borrador> → destinatario, asunto y adjuntos de un borrador de Gmail
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const G = 'https://gmail.googleapis.com/gmail/v1/users/me';
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const utf = (t: string) => new TextEncoder().encode(t);
const enc = (t: string) => `=?UTF-8?B?${b64(utf(t))}?=`;
const lineas = (t: string) => t.replace(/.{76}/g, '$&\r\n');

async function gmail() {
  const { data } = await sb.from('robot_credenciales').select('cuenta, usuario, password').eq('plataforma', 'google').eq('activo', true);
  const app = data?.find((c) => c.cuenta === 'app'), tok = data?.find((c) => c.cuenta === 'cartero');
  if (!app || !tok) throw new Error('sin credenciales de Google');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: app.usuario, client_secret: app.password, refresh_token: tok.password, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!r.ok) throw new Error('Google: ' + (j.error ?? r.status));
  const H = { Authorization: `Bearer ${j.access_token}`, 'Content-Type': 'application/json' };
  const pedir = async (ruta: string, o: RequestInit = {}) => { const x = await fetch(G + ruta, { headers: H, ...o }); const y = await x.json(); if (!x.ok) throw new Error('Gmail: ' + JSON.stringify(y).slice(0, 250)); return y; };
  return { pedir, buzon: tok.usuario as string };
}
const cab = (m: any, n: string) => m.payload?.headers?.find((h: any) => h.name.toLowerCase() === n)?.value ?? null;
const partes = (p: any): any[] => p ? [p, ...(p.parts ?? []).flatMap(partes)] : [];
const texto = (m: any) => { const p = partes(m.payload).find((x) => x.mimeType === 'text/plain' && x.body?.data); if (!p) return m.snippet ?? '';
  return new TextDecoder().decode(Uint8Array.from(atob(p.body.data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))).slice(0, 1200); };
const resumen = (m: any) => ({ id: m.id, de: cab(m, 'from'), para: cab(m, 'to'), cc: cab(m, 'cc'), asunto: cab(m, 'subject'), fecha: cab(m, 'date'), etiquetas: m.labelIds,
  adjuntos: partes(m.payload).filter((p) => p.filename).map((p) => ({ nombre: p.filename, bytes: p.body?.size })), texto: texto(m) });

function mime(de: string, para: string | undefined, asunto: string, cuerpo: string, nombre: string, pdf: Uint8Array, sinEnviar: boolean) {
  const bnd = 'b' + crypto.randomUUID();
  return [`From: ${de}`, ...(para ? [`To: ${para}`] : []), `Cc: ${de}`, `Subject: ${enc(asunto)}`, ...(sinEnviar ? ['X-Unsent: 1'] : []), 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${bnd}"`, '',
    `--${bnd}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lineas(b64(utf(cuerpo))),
    `--${bnd}`, `Content-Type: application/pdf; name="${nombre}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${nombre}"`, '', lineas(b64(pdf)), `--${bnd}--`, ''].join('\r\n');
}

Deno.serve(async (req) => {
  const u = new URL(req.url), k = u.searchParams.get('llave');
  const { data: ll } = await sb.from('robot_llaves').select('llave').eq('robot', 'correo-borrador').maybeSingle();
  if (!k || !ll?.llave || ll.llave !== k) return new Response('no', { status: 403 });
  try {
    const ver = u.searchParams.get('ver');
    if (ver === 'prior' || ver === 'cade') {
      const { pedir, buzon } = await gmail();
      const q = encodeURIComponent(ver === 'prior' ? 'in:anywhere {muestrarios prior} newer_than:400d' : 'in:anywhere cade-distribucion.com proveedor newer_than:400d');
      const l = await pedir(`/messages?q=${q}&maxResults=12`);
      const out = []; for (const m of l.messages ?? []) out.push(resumen(await pedir(`/messages/${m.id}?format=full`)));
      return Response.json({ buzon, n: out.length, out });
    }
    const c = u.searchParams.get('comprobar');
    if (c) { const { pedir, buzon } = await gmail(); const d = await pedir(`/drafts/${encodeURIComponent(c)}?format=full`); return Response.json({ buzon, borrador: d.id, ...resumen(d.message) }); }

    const fid = u.searchParams.get('borrador');
    if (!fid) return Response.json({ error: 'nada que hacer' }, { status: 400 });
    const { para, asunto, cuerpo } = await req.json();
    const { data: f } = await sb.from('facturas_emitidas').select('numero_factura, pdf_ruta, emisor, fecha_factura').eq('id', fid).single();
    if (!f?.pdf_ruta) throw new Error('factura sin PDF');
    const { data: blob, error } = await sb.storage.from('documentacion').download(f.pdf_ruta);
    if (error || !blob) throw new Error('no se pudo leer el PDF');
    const pdf = new Uint8Array(await blob.arrayBuffer());
    const nombre = `FACTURA_${f.numero_factura}.pdf`;

    if (f.emisor !== 'DAVID') {
      const { data: em } = await sb.from('config_emisores').select('email_envio').eq('emisor', f.emisor).single();
      if (!em?.email_envio) throw new Error('emisor sin correo de envío');
      const eml = mime(em.email_envio, para, asunto, cuerpo, nombre, pdf, true);
      const ruta = `paquetes/${f.emisor}/${String(f.fecha_factura).slice(0, 7)}/Factura ${f.numero_factura}.eml`;
      const up = await sb.storage.from('documentacion').upload(ruta, utf(eml), { upsert: true, contentType: 'message/rfc822' });
      if (up.error) throw new Error(up.error.message);
      await sb.from('robot_log').insert({ fuente: 'correo_borrador', estado: 'ok', detalle: `correo de la factura ${f.numero_factura} preparado para ${em.email_envio} (sin enviar)` });
      return Response.json({ ok: true, sale_de: em.email_envio, ruta, eml });
    }
    const { pedir, buzon } = await gmail();
    const raw = mime(buzon, para, asunto, cuerpo, nombre, pdf, false);
    const d = await pedir('/drafts', { method: 'POST', body: JSON.stringify({ message: { raw: b64(utf(raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') } }) });
    await sb.from('robot_log').insert({ fuente: 'correo_borrador', estado: 'ok', detalle: `borrador de la factura ${f.numero_factura} en ${buzon} (sin enviar)` });
    return Response.json({ ok: true, borrador: d.id, mensaje: d.message?.id, buzon });
  } catch (e) { return Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 }); }
});
