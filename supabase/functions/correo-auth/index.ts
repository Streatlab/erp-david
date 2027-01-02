// v3 (2-ene-2027, auditoría): entrada con ticket de 10 minutos para administradores, vuelta de Google con código de un solo uso, no cambia de buzón, comprueba que se guarda y textos escapados.
// CORREO · PERMISO DE GOOGLE — buzón de David (cartero) y buzón de Juan (admin@streatlab.com)
// POST {accion:'ticket'} (admin) → ?t=..&accion=conectar[&cuenta=juan] → pantalla de permisos de Google
// Google vuelve con ?code=..&state=<cuenta>.<código> → guarda el permiso permanente
// Permisos: leer, enviar y preparar borradores (los borradores los revisa y envía Rubén).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const LLAVE = Deno.env.get('LLAVE_CORREO') ?? ''; // la llave no se guarda en el repo (ver README)
const REDIRECT = 'https://rribmludsuirmyprfkop.supabase.co/functions/v1/correo-auth';
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
].join(' ');
const CUENTAS: Record<string, { clave: string; nombre: string }> = {
  david: { clave: 'cartero', nombre: 'David (davidsanzn@gmail.com)' },
  juan: { clave: 'cartero-juan', nombre: 'Juan (admin@streatlab.com)' },
};
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const VALE_MIN = 10;
const ESTADO_MIN = 30; // tiempo para completar la pantalla de Google
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'correo_auth', estado, detalle }]);

async function cred(cuenta: string) {
  const { data } = await sb.from('robot_credenciales').select('usuario, password').eq('plataforma', 'google').eq('cuenta', cuenta).maybeSingle();
  return data as { usuario: string; password: string } | null;
}

async function esAdmin(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const c = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await c.auth.getUser();
  if (!u?.user) return false;
  const { data } = await c.rpc('es_admin');
  return data === true;
}

const aleatorio = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, '0')).join('');
const desdeHace = (min: number) => new Date(Date.now() - min * 60000).toISOString();

// POST {"accion":"ticket"} con la sesión de un administrador → dirección de un solo rato para abrir la página.
async function darTicket(req: Request): Promise<Response> {
  const responder = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status, headers: cors });
  const body = await req.json().catch(() => null);
  if (body?.accion !== 'ticket') return responder({ error: 'Petición no reconocida.' }, 400);
  if (!(await esAdmin(req))) return responder({ error: 'Solo un administrador con la sesión iniciada puede hacer esto.' }, 401);
  await sb.from('accesos_tickets').delete().lt('creado_en', desdeHace(24 * 60));
  const ticket = aleatorio();
  const { error } = await sb.from('accesos_tickets').insert([{ ticket, robot: 'correo' }]);
  if (error) {
    await log('ticket_error', error.message.slice(0, 300));
    return responder({ error: 'No se ha podido abrir la conexión. Inténtalo de nuevo en un momento.' }, 500);
  }
  return responder({ url: `${REDIRECT}?t=${ticket}&accion=conectar&cuenta=david` });
}

// Devuelve el parámetro de acceso que deben arrastrar los enlaces internos, o null si no puede pasar.
async function acceso(url: URL): Promise<string | null> {
  const t = url.searchParams.get('t');
  if (t) {
    const { data } = await sb.from('accesos_tickets').select('ticket')
      .eq('ticket', t).eq('robot', 'correo').gte('creado_en', desdeHace(VALE_MIN)).maybeSingle();
    if (data) return `t=${encodeURIComponent(t)}`;
  }
  // Transición: la llave antigua solo vale si se activa a propósito.
  if (Deno.env.get('ACEPTAR_LLAVE_ANTIGUA') === '1' && LLAVE && url.searchParams.get('llave') === LLAVE) {
    return `llave=${encodeURIComponent(LLAVE)}`;
  }
  return null;
}

function pagina(titulo: string, cuerpo: string, ok = true, status = 200) {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title><style>
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F5ECD9;color:#1C1A14;margin:0;padding:24px;line-height:1.55}
.card{background:#FDF8EC;border:1px solid rgba(22,53,92,.14);border-radius:14px;padding:24px;max-width:520px;margin:40px auto}
h1{font-size:20px;margin:0 0 12px;color:${ok ? '#16355C' : '#C94A2C'}}p{font-size:14px;margin:8px 0}
a.btn{display:block;background:#F26B1F;color:#FDF8EC;text-decoration:none;padding:14px 16px;border-radius:10px;font-weight:500;text-align:center;margin:12px 0}
</style></head><body><div class="card"><h1>${titulo}</h1>${cuerpo}</div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'POST') return await darTicket(req);
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const accion = url.searchParams.get('accion');

  if (code) {
    // El código de vuelta se creó al pulsar «Conectar» y se gasta aquí: sirve una sola vez.
    const state = url.searchParams.get('state') ?? '';
    const { data: gastado } = await sb.from('accesos_tickets').delete()
      .eq('ticket', state).eq('robot', 'correo-state').gte('creado_en', desdeHace(ESTADO_MIN)).select('ticket');
    if (!gastado?.length) {
      await log('permiso_rechazado', 'vuelta de Google sin código válido o caducado');
      return pagina('No se pudo completar', '<p>Esta conexión ha caducado. Entra en el ERP y pulsa otra vez el botón de conectar el correo.</p>', false, 401);
    }
    const cuenta = CUENTAS[state.split('.')[0]] ?? CUENTAS.david;
    const app = await cred('app');
    if (!app) return pagina('Falta configurar', '<p>No hay credenciales de Google guardadas.</p>', false);
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: app.usuario, client_secret: app.password, redirect_uri: REDIRECT, grant_type: 'authorization_code' }),
    });
    const j = await r.json();
    if (!r.ok || !j.refresh_token) {
      await log('token_error', JSON.stringify(j).slice(0, 400));
      return pagina('No se pudo completar', `<p>Google no devolvió permiso permanente.</p><p>Vuelve a intentarlo y acepta todas las casillas.</p>`, false);
    }
    let buzon = 'desconocido';
    try {
      const p = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${j.access_token}` } });
      buzon = (await p.json()).emailAddress ?? buzon;
    } catch { /* da igual */ }
    // Solo se renueva el mismo buzón que ya estaba conectado (o el primero, si no había ninguno).
    const { data: previo, error: errPrevio } = await sb.from('robot_credenciales').select('usuario')
      .eq('plataforma', 'google').eq('cuenta', cuenta.clave).maybeSingle();
    if (errPrevio) {
      await log('permiso_error', `${cuenta.clave}: leer buzón anterior: ${errPrevio.message}`.slice(0, 400));
      return pagina('No se pudo completar', '<p>No se ha podido guardar la conexión. Vuelve a intentarlo desde el ERP.</p>', false);
    }
    const anterior = String(previo?.usuario ?? '').trim().toLowerCase();
    if (anterior && anterior !== 'desconocido' && anterior !== buzon.trim().toLowerCase()) {
      await log('permiso_rechazado', `${cuenta.clave}: se autorizó ${buzon} y el conectado es ${previo?.usuario}`);
      const motivo = buzon === 'desconocido'
        ? 'No se ha podido comprobar qué buzón has autorizado.'
        : `Has entrado con <b>${esc(buzon)}</b>, que no es el buzón que estaba conectado.`;
      return pagina('No se ha cambiado nada', `<p>${motivo}</p><p>Vuelve al ERP, pulsa conectar y elige <b>${esc(previo?.usuario)}</b>.</p>`, false);
    }
    const { error: errGuardar } = await sb.from('robot_credenciales').upsert([{ plataforma: 'google', cuenta: cuenta.clave, usuario: buzon, password: j.refresh_token, activo: true }], { onConflict: 'plataforma,cuenta' });
    if (errGuardar) {
      await log('permiso_error', `${cuenta.clave}: ${errGuardar.message}`.slice(0, 400));
      return pagina('No se pudo completar', '<p>No se ha podido guardar la conexión. Vuelve a intentarlo desde el ERP.</p>', false);
    }
    await log('permiso_ok', `${cuenta.clave}: buzón ${buzon} autorizado`);
    return pagina('Correo conectado', `<p>Buzón <b>${esc(buzon)}</b> conectado para ${cuenta.nombre}.</p><p>El ERP ya puede leer las liquidaciones y dejarte los correos preparados en borradores.</p><p>Puedes cerrar esta página.</p>`);
  }

  const paso = await acceso(url);
  if (!paso) return pagina('Este enlace ya no sirve', '<p>Ha caducado o es antiguo. Entra en el ERP y pulsa otra vez el botón de conectar el correo.</p>', false, 401);
  const cuentaKey = url.searchParams.get('cuenta') === 'juan' ? 'juan' : 'david';

  if (accion === 'estado') {
    const d = await cred('cartero'), jn = await cred('cartero-juan');
    return Response.json({ david: d?.usuario ?? null, juan: jn?.usuario ?? null });
  }

  if (accion === 'conectar') {
    const app = await cred('app');
    if (!app) return pagina('Falta un paso previo', '<p>Todavía no están guardadas las credenciales de Google del ERP.</p>', false);
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    auth.searchParams.set('client_id', app.usuario);
    auth.searchParams.set('redirect_uri', REDIRECT);
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('scope', SCOPES);
    auth.searchParams.set('access_type', 'offline');
    auth.searchParams.set('prompt', 'consent');
    auth.searchParams.set('include_granted_scopes', 'true');
    const state = `${cuentaKey}.${aleatorio()}`;
    const { error } = await sb.from('accesos_tickets').insert([{ ticket: state, robot: 'correo-state' }]);
    if (error) {
      await log('permiso_error', `crear código: ${error.message}`.slice(0, 400));
      return pagina('No se pudo abrir Google', '<p>Inténtalo de nuevo en un momento.</p>', false);
    }
    auth.searchParams.set('state', state);
    if (cuentaKey === 'juan') auth.searchParams.set('login_hint', 'admin@streatlab.com');
    return Response.redirect(auth.toString(), 302);
  }

  const c = CUENTAS[cuentaKey];
  return pagina(`Correo · ${c.nombre}`,
    `<p>Conecta el buzón de ${c.nombre} para leer las liquidaciones de Cade y dejarte los correos de facturas preparados como borrador.</p>
     <a class="btn" href="${REDIRECT}?${paso}&accion=conectar&cuenta=${cuentaKey}">Conectar el correo</a>
     <p style="font-size:12px;color:#7A5A3A">Permisos: leer, enviar y preparar borradores. Nada sale sin que tú lo envíes.</p>`);
});
