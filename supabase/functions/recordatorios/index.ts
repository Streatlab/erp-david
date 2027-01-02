// v2 (2-ene-2027, auditoría): si no se pueden leer los recordatorios o apuntar el envío, queda registrado como error.
// RECORDATORIOS POR CORREO — ERP David (18-dic-2026)
// Cada día (cron recordatorios-diario, 8:20 Madrid) manda por Gmail cada recordatorio activo de la tabla
// «recordatorios», una vez al día, hasta que se marque como hecho (activo = false). ?llave=.. (robot_llaves)
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const llaveOk = async (k: string | null) => { if (!k) return false; const { data } = await sb.from('robot_llaves').select('llave').eq('robot', 'recordatorios').maybeSingle(); return !!data?.llave && data.llave === k; };
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hoyMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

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

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (!(await llaveOk(url.searchParams.get('llave')))) return new Response('no', { status: 401 });
  const hoy = hoyMadrid();
  const { data: lista, error } = await sb.from('recordatorios').select('*').eq('activo', true);
  if (error) {
    await sb.from('robot_log').insert([{ fuente: 'recordatorios', estado: 'error', detalle: `no se han podido leer los recordatorios: ${error.message}`.slice(0, 500) }]);
    return Response.json({ error: 'No se han podido leer los recordatorios' }, { status: 500 });
  }
  const pendientes = (lista ?? []).filter((r) => r.ultimo_envio !== hoy);
  if (!pendientes.length) return Response.json({ enviados: 0 });
  const res: string[] = [];
  try {
    const token = await tokenGmail();
    for (const r of pendientes) {
      const html = `<p>${esc(r.texto)}</p><p>— ERP David</p>`;
      const raw = [`To: ${r.para}`, `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(r.asunto)))}?=`, 'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', '', html].join('\r\n');
      const g = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }),
      });
      if (!g.ok) { res.push(`${r.id}: Gmail ${g.status}`); continue; }
      const { error: errApunte } = await sb.from('recordatorios').update({ ultimo_envio: hoy }).eq('id', r.id);
      res.push(errApunte ? `${r.id}: enviado, pero no se ha podido apuntar` : `${r.id}: ok`);
    }
  } catch (e) { res.push(String((e as Error).message ?? e)); }
  const fallo = res.some((x) => !x.endsWith('ok'));
  await sb.from('robot_log').insert([{ fuente: 'recordatorios', estado: fallo ? 'error' : 'ok', detalle: res.join(' · ').slice(0, 500) }]);
  return Response.json({ resultado: res }, { status: fallo ? 500 : 200 });
});
