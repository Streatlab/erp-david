// DOCUMENTACIÓN CADE · ENVÍO — ERP David (2-ene-2027, Rubén: «automatizar la solicitud y envío de documentación»).
// Cada hora mira, emisor por emisor, si ya está subida TODA la documentación del mes de Cade (el mes anterior).
// Cuando un emisor la tiene completa, prepara UNA vez el correo a Cade con todos los PDF:
//   DAVID → borrador en su Gmail (o enviado solo, si configuracion.cade_documentacion_envio_auto = 'si').
//   JUAN  → fichero .eml sin enviar (admin@ no es Gmail), con enlace de 7 días.
// Y avisa por WhatsApp (destinos con tema 'todo'). Destino, copia y asunto salen de config_emisores.
// ?llave=.. (robot_llaves 'documentacion-enviar') · &prueba=1 → solo dice qué haría · &emisor=DAVID|JUAN · &rehacer=1
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const llaveOk = async (k: string | null) => { if (!k) return false; const { data } = await sb.from('robot_llaves').select('llave').eq('robot', 'documentacion-enviar').maybeSingle(); return !!data?.llave && data.llave === k; };
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'documentacion_enviar', estado, detalle: detalle.slice(0, 900) }]);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const utf = (t: string) => new TextEncoder().encode(t);
const enc = (t: string) => `=?UTF-8?B?${b64(utf(t))}?=`;
const lineas = (t: string) => t.replace(/.{76}/g, '$&\r\n');
const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

type Adj = { nombre: string; bytes: Uint8Array };

function mime(de: string, para: string, cc: string, asunto: string, cuerpo: string, adj: Adj[], sinEnviar: boolean) {
  const bnd = 'b' + crypto.randomUUID();
  return [`From: ${de}`, `To: ${para}`, ...(cc ? [`Cc: ${cc}`] : []), `Subject: ${enc(asunto)}`, ...(sinEnviar ? ['X-Unsent: 1'] : []), 'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${bnd}"`, '', `--${bnd}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lineas(b64(utf(cuerpo))),
    ...adj.flatMap((a) => [`--${bnd}`, `Content-Type: application/pdf; name="${a.nombre}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${a.nombre}"`, '', lineas(b64(a.bytes))]),
    `--${bnd}--`, ''].join('\r\n');
}

async function gmail() {
  const { data } = await sb.from('robot_credenciales').select('cuenta, usuario, password').eq('plataforma', 'google').eq('activo', true);
  const app = data?.find((c) => c.cuenta === 'app'), tok = data?.find((c) => c.cuenta === 'cartero');
  if (!app || !tok) throw new Error('el buzón de David no está conectado con Google');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: app.usuario, client_secret: app.password, refresh_token: tok.password, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!r.ok || !j.access_token) throw new Error('Google no da permiso para el buzón de David');
  return { token: j.access_token as string, buzon: tok.usuario as string };
}

async function whatsapp(texto: string): Promise<number> {
  const { data: c } = await sb.from('robot_credenciales').select('usuario, password, url_base').eq('plataforma', 'green_api').eq('activo', true).limit(1).maybeSingle();
  if (!c?.usuario) return 0;
  const base = String(c.url_base ?? 'https://api.green-api.com').replace(/\/$/, '');
  const { data: dest } = await sb.from('avisos_whatsapp').select('destino, temas').eq('activo', true);
  let n = 0;
  for (const d of dest ?? []) {
    if (!((d.temas ?? ['todo']) as string[]).includes('todo')) continue;
    const num = String(d.destino).replace(/\D/g, '');
    // Sin el texto del error: la dirección de envío lleva la clave
    const ok = await fetch(`${base}/waInstance${c.usuario}/sendMessage/${c.password}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId: num + '@c.us', message: texto, linkPreview: false }) }).then((r) => r.ok, () => false);
    if (ok) { n++; await sb.from('whatsapp_enviados').insert([{ destino: num, robot: 'documentacion_enviar' }]); }
  }
  return n;
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (!(await llaveOk(u.searchParams.get('llave')))) return new Response('no', { status: 401 });
  const prueba = !!u.searchParams.get('prueba'), rehacer = !!u.searchParams.get('rehacer'), solo = u.searchParams.get('emisor');
  const res: Record<string, unknown> = {};
  try {
    const [anio, mesN] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()).split('-').map(Number);
    const mes = new Date(Date.UTC(anio, mesN - 2, 1)).toISOString().slice(0, 10); // mes de Cade: el anterior
    const mesTxt = `${MESES[+mes.slice(5, 7) - 1]} de ${mes.slice(0, 4)}`;
    const { data: ya, error: e0 } = await sb.from('documentacion_enviada').select('mes').eq('mes', mes).maybeSingle();
    if (e0) throw new Error(e0.message);
    if (ya) return Response.json({ mes, nada: 'ese mes ya está marcado como enviado' });
    const { data: pend, error: e1 } = await sb.from('v_documentacion_pendiente').select('emisor, documento, estado');
    if (e1) throw new Error(e1.message);
    const { data: ems, error: e2 } = await sb.from('config_emisores').select('emisor, nombre, email_envio, email_cade_documentacion, email_cade_documentacion_cc, asunto_documentacion');
    if (e2) throw new Error(e2.message);
    const { data: cfg } = await sb.from('configuracion').select('valor').eq('clave', 'cade_documentacion_envio_auto').maybeSingle();
    const auto = String(cfg?.valor ?? '').trim().toLowerCase() === 'si';

    for (const em of ems ?? []) {
      if (solo && em.emisor !== solo) continue;
      const suyos = (pend ?? []).filter((p) => p.emisor === em.emisor);
      if (!suyos.length) continue; // emisor sin documentación que mandar
      const faltan = suyos.filter((p) => p.estado === 'pedir').map((p) => p.documento);
      if (faltan.length) { res[em.emisor] = { faltan }; continue; }
      const clave = `${em.emisor}-${mes}`;
      if (!rehacer) {
        const { data: hecho, error: e3 } = await sb.from('avisos_enviados').select('id').eq('tipo', 'doc-cade-correo').eq('clave', clave).maybeSingle();
        if (e3) throw new Error(e3.message);
        if (hecho) { res[em.emisor] = { ya_preparado: true }; continue; }
      }
      const para = String(em.email_cade_documentacion ?? '').trim();
      if (!para) { res[em.emisor] = { error: 'falta la dirección de Cade para la documentación' }; continue; }

      const { data: docs, error: e4 } = await sb.from('documentos_emisor').select('documento, ruta').eq('emisor', em.emisor).eq('periodo', mes).not('ruta', 'is', null).order('documento').order('id');
      if (e4) throw new Error(e4.message);
      const adj: Adj[] = []; const veces = new Map<string, number>();
      for (const d of docs ?? []) {
        const { data: blob, error } = await sb.storage.from('documentacion').download(d.ruta);
        if (error || !blob) throw new Error(`no se puede leer «${d.documento}» de ${em.emisor}`);
        const n = (veces.get(d.documento) ?? 0) + 1; veces.set(d.documento, n);
        adj.push({ nombre: `${limpio(d.documento)}${n > 1 ? `_${n}` : ''}.pdf`, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      const sinFichero = suyos.map((p) => p.documento).filter((x) => !veces.has(x));
      if (sinFichero.length) { res[em.emisor] = { error: `sin fichero guardado: ${sinFichero.join(', ')}` }; continue; }

      const nombre = String(em.nombre ?? em.emisor).split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
      const asunto = `${em.asunto_documentacion ?? `Documentación ${nombre}`} — ${mesTxt}`;
      const lista = [...veces.keys()].map((d) => `- ${d}`).join('\n');
      const cuerpo = `Buenos días:\n\nAdjunto la documentación de ${mesTxt} de ${nombre}:\n\n${lista}\n\nSaludos,\n${nombre}`;
      const cc = String(em.email_cade_documentacion_cc ?? '').trim();
      if (prueba) { res[em.emisor] = { prepararia: { para, cc, asunto, adjuntos: adj.map((a) => a.nombre), envio_solo: auto && em.emisor === 'DAVID' } }; continue; }

      let como = '', aviso = '';
      if (em.emisor === 'DAVID') {
        const { token, buzon } = await gmail();
        const raw = b64(utf(mime(buzon, para, cc, asunto, cuerpo, adj, false))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${auto ? 'messages/send' : 'drafts'}`, { method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(auto ? { raw } : { message: { raw } }) });
        if (!r.ok) throw new Error(`Gmail no ha aceptado el correo de David (${r.status})`);
        como = auto ? `enviado desde ${buzon}` : `borrador en ${buzon}`;
        aviso = auto ? `Enviada a Cade desde el correo de David (${adj.length} documentos).` : `Correo preparado como borrador en el Gmail de David (${adj.length} documentos): revísalo y envíalo.`;
      } else {
        const de = String(em.email_envio ?? '').trim();
        if (!de) { res[em.emisor] = { error: 'falta el correo de envío del emisor' }; continue; }
        const fichero = `Documentación ${nombre} ${mes.slice(0, 7)}.eml`;
        const ruta = `paquetes/${em.emisor}/${mes.slice(0, 7)}/${limpio(fichero.replace(/\.eml$/, ''))}.eml`;
        const up = await sb.storage.from('documentacion').upload(ruta, utf(mime(de, para, cc, asunto, cuerpo, adj, true)), { upsert: true, contentType: 'message/rfc822' });
        if (up.error) throw new Error(up.error.message);
        const { data: firma, error: eF } = await sb.storage.from('documentacion').createSignedUrl(ruta, 7 * 24 * 3600, { download: fichero });
        if (eF || !firma?.signedUrl) throw new Error('no se ha podido crear el enlace del correo');
        como = `correo sin enviar para ${de}`;
        aviso = `Correo preparado sin enviar desde ${de} (${adj.length} documentos). Ábrelo, revísalo y envíalo (el enlace dura 7 días): ${firma.signedUrl}`;
      }
      const { error: e5 } = await sb.from('avisos_enviados').upsert([{ tipo: 'doc-cade-correo', clave, destinatario: para, detalle: como }], { onConflict: 'tipo,clave' });
      if (e5) await log('fallo', `${em.emisor}: correo preparado, pero no se ha podido apuntar: ${e5.message}`);
      const w = await whatsapp(`📎 ERP David · Documentación de ${mesTxt} de ${nombre} completa.\n${aviso}`);
      await log('ok', `${em.emisor} ${mes}: ${como} · ${adj.length} documentos · WhatsApp a ${w}`);
      res[em.emisor] = { hecho: como, adjuntos: adj.length, whatsapp: w };
    }
    return Response.json({ mes, ...res });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (!prueba) await log('fallo', msg);
    return Response.json({ error: msg, ...res }, { status: 500 });
  }
});
