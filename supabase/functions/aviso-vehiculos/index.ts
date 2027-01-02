// v3 (2-ene-2027, auditoría): WhatsApp cuenta solo si Green API responde bien y va sin vista previa; solo se apunta como
// avisado si salió por algún canal; se comprueban los errores del registro; lo vencido repite cada 7 días sin depender del año;
// los avisos por km llevan los km de la revisión para volver a avisar en el ciclo siguiente.
// AVISO VEHÍCULOS — ERP David
// Cada mañana repasa lo que vence en cada furgoneta (ITV, renovación y recibo del seguro, revisiones del plan
// de mantenimiento por fecha o por km) y avisa por WhatsApp (destinos con tema 'todo' o 'flota') y por correo a Rubén.
// Cada cosa avisa una vez por tramo: al entrar en su preaviso, a 15, 7 y 1 días, el mismo día y, si se pasa, una vez por semana.
// ?llave=..          → ejecución normal
// ?llave=..&prueba=1 → solo dice qué avisaría, sin mandar ni apuntar nada
import { createClient } from 'jsr:@supabase/supabase-js@2';

const PARA = 'ruben@streatlab.com';
const ERP = 'https://davidparte.vercel.app/mantenimiento';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
// 5-dic-2026: la llave es aleatoria y vive en la tabla robot_llaves (no en el código ni en el repo).
const llaveOk = async (k: string | null) => { if (!k) return false; const { data } = await sb.from('robot_llaves').select('llave').eq('robot', 'aviso-vehiculos').maybeSingle(); return !!data?.llave && data.llave === k; };
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'aviso_vehiculos', estado, detalle: detalle.slice(0, 900) }]);
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fechaCorta = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
const miles = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

interface Venc { furgoneta_id: string; codigo: string | null; matricula: string | null; km_actual: number | null; clase: string; que: string; detalle: string | null; fecha: string | null; km_objetivo: number | null; preaviso_dias: number | null; clave: string }
interface Aviso { clave: string; umbral: string; fecha: string | null; texto: string; urgente: boolean }

function hoyMadrid(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
const dias = (f: string, hoy: string) => Math.round((Date.parse(f + 'T00:00:00Z') - Date.parse(hoy + 'T00:00:00Z')) / 864e5);

export function calcularAvisos(lista: Venc[], hoy: string): Aviso[] {
  const out: Aviso[] = [];
  for (const v of lista) {
    const quien = [v.codigo ? `Furgoneta ${v.codigo}` : null, v.matricula].filter(Boolean).join(' · ');
    const que = `${v.que}${v.detalle ? ` (${v.detalle})` : ''}`;
    if (v.fecha) {
      const d = dias(v.fecha, hoy);
      const pre = Math.max(0, v.preaviso_dias ?? 30);
      const tramos = [...new Set([pre, 15, 7, 1, 0])].filter(t => t <= pre).sort((a, b) => a - b);
      let umbral: string | null = null;
      if (d < 0) umbral = `vencido-s${Math.floor((-d - 1) / 7)}`; // un aviso por cada 7 días desde que vence
      else { const t = tramos.find(t => d <= t); if (t !== undefined) umbral = `d${t}`; }
      if (umbral) out.push({
        clave: v.clave, umbral, fecha: v.fecha, urgente: d <= 7,
        texto: `${quien}: ${que} — ${d < 0 ? `VENCIDO hace ${-d} días` : d === 0 ? 'HOY' : d === 1 ? 'mañana' : `en ${d} días`} (${fechaCorta(v.fecha)})`,
      });
    }
    if (v.km_objetivo != null && v.km_actual != null) {
      const falta = v.km_objetivo - v.km_actual;
      const umbral = falta <= 0 ? `km0-${v.km_objetivo}` : falta <= 1000 ? `km1000-${v.km_objetivo}` : null;
      if (umbral) out.push({
        clave: v.clave, umbral, fecha: null, urgente: falta <= 0,
        texto: `${quien}: ${que} — ${falta <= 0 ? `pasada por ${miles(-falta)} km` : `faltan ${miles(falta)} km`} (toca a los ${miles(v.km_objetivo)} km, lleva ${miles(v.km_actual)})`,
      });
    }
  }
  return out;
}

async function tokenGmail(): Promise<string> {
  const { data: app } = await sb.from('robot_credenciales').select('usuario,password').eq('plataforma', 'google').eq('cuenta', 'app').single();
  const { data: tok } = await sb.from('robot_credenciales').select('usuario,password').eq('plataforma', 'google').eq('cuenta', 'cartero').single();
  if (!app || !tok) throw new Error('faltan credenciales de Google');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: app.usuario, client_secret: app.password, refresh_token: tok.password, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('token Google: ' + JSON.stringify(j).slice(0, 200));
  return j.access_token;
}

async function correo(avisos: Aviso[]): Promise<string> {
  const token = await tokenGmail();
  const filas = avisos.map(a => `<li${a.urgente ? ' style="font-weight:600"' : ''}>${esc(a.texto)}</li>`).join('');
  const html = `<p>Hola, Rubén:</p><p>Esto vence pronto en las furgonetas:</p><ul>${filas}</ul><p><a href="${ERP}">Abrir Mantenimiento en el ERP</a></p><p>— ERP David</p>`;
  const asunto = `Furgonetas: ${avisos.length} aviso${avisos.length > 1 ? 's' : ''} de ITV, seguro o mantenimiento`;
  const raw = [`To: ${PARA}`, `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(asunto)))}?=`, 'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', '', html].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }),
  });
  if (!r.ok) throw new Error(`Gmail ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return 'correo ok';
}

async function whatsapp(texto: string): Promise<{ enviados: number; detalle: string }> {
  const { data: c, error: errCred } = await sb.from('robot_credenciales').select('usuario, password, url_base').eq('plataforma', 'green_api').eq('activo', true).limit(1).maybeSingle();
  if (errCred) throw new Error(errCred.message);
  if (!c?.usuario) return { enviados: 0, detalle: 'sin_whatsapp' };
  const base = String(c.url_base ?? 'https://api.green-api.com').replace(/\/$/, '');
  const { data: dest, error: errDest } = await sb.from('avisos_whatsapp').select('destino, temas').eq('activo', true);
  if (errDest) throw new Error(errDest.message);
  let n = 0;
  let mal = 0;
  for (const d of dest ?? []) {
    const temas: string[] = d.temas ?? ['todo'];
    if (!temas.includes('todo') && !temas.includes('flota')) continue;
    // Sin el mensaje del error: puede llevar dentro la dirección con la clave de Green API.
    const ok = await fetch(`${base}/waInstance${c.usuario}/sendMessage/${c.password}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId: String(d.destino).replace(/\D/g, '') + '@c.us', message: texto, linkPreview: false }) })
      .then(r => r.ok, () => false);
    if (ok) n++; else mal++;
  }
  return { enviados: n, detalle: mal ? `whatsapp a ${n}, falló en ${mal}` : `whatsapp a ${n}` };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (!(await llaveOk(url.searchParams.get('llave')))) return new Response('no', { status: 401 });
  const prueba = !!url.searchParams.get('prueba');
  try {
    const hoy = hoyMadrid();
    const { data, error } = await sb.from('v_vencimientos_vehiculos').select('*');
    if (error) throw new Error(error.message);
    const todos = calcularAvisos((data ?? []) as Venc[], hoy);
    // Solo el registro de lo que hay ahora, por páginas. Si no se puede leer, no se avisa (se reenviaría todo).
    const claves = [...new Set(todos.map(a => a.clave))];
    const hecho = new Set<string>();
    for (let desde = 0; claves.length; desde += 1000) {
      const { data: ya, error: errYa } = await sb.from('avisos_vehiculos_log').select('clave, umbral, fecha_objetivo').in('clave', claves).order('id').range(desde, desde + 999);
      if (errYa) throw new Error('no se ha podido leer lo ya avisado: ' + errYa.message);
      for (const x of ya ?? []) hecho.add(`${x.clave}|${x.umbral}|${x.fecha_objetivo ?? ''}`);
      if ((ya?.length ?? 0) < 1000) break;
    }
    const nuevos = todos.filter(a => !hecho.has(`${a.clave}|${a.umbral}|${a.fecha ?? ''}`));
    if (prueba) return Response.json({ hoy, avisaria: nuevos.map(a => a.texto), ya_avisados: todos.length - nuevos.length });
    if (!nuevos.length) { await log('ok', 'nada nuevo que avisar'); return Response.json({ enviado: false }); }

    nuevos.sort((a, b) => Number(b.urgente) - Number(a.urgente));
    const texto = `🚐 ERP David · Furgonetas\n${nuevos.map(a => `${a.urgente ? '⚠️' : '•'} ${a.texto}`).join('\n')}\n${ERP}`;
    const canales: string[] = [];
    const wa = await whatsapp(texto).catch(e => ({ enviados: 0, detalle: `whatsapp falló: ${e.message}` }));
    canales.push(wa.detalle);
    let correoOk = false;
    canales.push(await correo(nuevos).then(r => { correoOk = true; return r; }, e => `correo falló: ${e.message}`));
    // Si no ha salido por ningún canal no se apunta: se vuelve a intentar en la siguiente ejecución.
    if (!wa.enviados && !correoOk) {
      await log('error', `${nuevos.length} avisos sin enviar · ${canales.join(' · ')}`);
      return Response.json({ enviado: false, avisos: nuevos.length, canales }, { status: 500 });
    }
    const { error: errApunte } = await sb.from('avisos_vehiculos_log').insert(nuevos.map(a => ({ clave: a.clave, umbral: a.umbral, fecha_objetivo: a.fecha, canal: canales.join(' · ') })));
    if (errApunte) canales.push(`el registro falló (se repetirá el aviso): ${errApunte.message}`);
    const fallo = canales.some(c => /falló/.test(c));
    await log(fallo ? 'error' : 'ok', `${nuevos.length} avisos · ${canales.join(' · ')}`);
    return Response.json({ enviado: true, avisos: nuevos.length, canales });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    await log('error', msg);
    return Response.json({ error: msg }, { status: 500 });
  }
});
