// v2 (2-ene-2027, auditoría): entrada con ticket de 10 minutos para administradores (la llave fija solo con ACEPTAR_LLAVE_ANTIGUA=1), comprueba que la conexión se guarda, cuentas nuevas con descarga activada y textos escapados.
// BANCO · AUTORIZACIÓN (Enable Banking) — ERP David
// Flujo: POST {accion:'ticket'} (admin) → ?t=...&accion=menu | accion=bancos | accion=iniciar&banco=..&psu=personal|business
// El banco redirige aquí con ?code=..&state=.. y se guarda la sesión.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const API = 'https://api.enablebanking.com';
const LLAVE = Deno.env.get('LLAVE_BANCO') ?? ''; // la llave no se guarda en el repo (ver README)
const REDIRECT = 'https://rribmludsuirmyprfkop.supabase.co/functions/v1/banco-auth';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const VALE_MIN = 10;

const b64url = (b: ArrayBuffer | Uint8Array) => {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const txt = (s: string) => b64url(new TextEncoder().encode(s));
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'banco_auth', estado, detalle }]);

async function credenciales() {
  const { data } = await sb.from('robot_credenciales')
    .select('usuario, password').eq('plataforma', 'enablebanking').eq('cuenta', 'david').eq('activo', true).maybeSingle();
  if (!data?.usuario || !data?.password) throw new Error('sin credenciales de enablebanking para david');
  return { appId: data.usuario as string, pem: data.password as string };
}

async function jwt(appId: string, pem: string): Promise<string> {
  const cuerpo = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(cuerpo), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const ahora = Math.floor(Date.now() / 1000);
  const cab = txt(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: appId }));
  const carga = txt(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: ahora, exp: ahora + 3600 }));
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${cab}.${carga}`));
  return `${cab}.${carga}.${b64url(firma)}`;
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
  const { error } = await sb.from('accesos_tickets').insert([{ ticket, robot: 'banco' }]);
  if (error) {
    await log('ticket_error', error.message.slice(0, 300));
    return responder({ error: 'No se ha podido abrir la conexión. Inténtalo de nuevo en un momento.' }, 500);
  }
  return responder({ url: `${REDIRECT}?t=${ticket}&accion=menu` });
}

// Devuelve el parámetro de acceso que deben arrastrar los enlaces internos, o null si no puede pasar.
async function acceso(url: URL): Promise<string | null> {
  const t = url.searchParams.get('t');
  if (t) {
    const { data } = await sb.from('accesos_tickets').select('ticket')
      .eq('ticket', t).eq('robot', 'banco').gte('creado_en', desdeHace(VALE_MIN)).maybeSingle();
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
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titulo}</title><style>
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F5ECD9;color:#1C1A14;margin:0;padding:24px;line-height:1.55}
.card{background:#FDF8EC;border:1px solid rgba(22,53,92,.14);border-radius:14px;padding:24px;max-width:520px;margin:40px auto}
h1{font-size:20px;margin:0 0 12px;color:${ok ? '#16355C' : '#C94A2C'}}
p{font-size:14px;margin:8px 0}
a.btn{display:block;background:#F26B1F;color:#FDF8EC;text-decoration:none;padding:14px 16px;border-radius:10px;font-weight:500;text-align:center;margin:10px 0}
</style></head><body><div class="card"><h1>${titulo}</h1>${cuerpo}</div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'POST') return await darTicket(req);
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const accion = url.searchParams.get('accion');

  // ── Vuelta del banco ────────────────────────────────────────────────
  if (code) {
    try {
      const { appId, pem } = await credenciales();
      const token = await jwt(appId, pem);
      const r = await fetch(`${API}/sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const j = await r.json();
      if (!r.ok) {
        await log('sesion_error', JSON.stringify(j).slice(0, 500));
        return pagina('No se pudo completar', `<p>El banco no devolvió permiso válido. Vuelve a intentarlo.</p>`, false);
      }

      const bruto = (j.accounts_data ?? j.accounts ?? []) as any[];
      const cuentas = bruto.map((a: any) => ({
        uid: typeof a === 'string' ? a : (a.uid ?? a.resource_id ?? null),
        iban: typeof a === 'string' ? null : (a.account_id?.iban ?? a.iban ?? null),
        nombre: typeof a === 'string' ? null : (a.name ?? a.product ?? null),
      })).filter((c: any) => c.uid);

      const banco = j.aspsp?.name ?? url.searchParams.get('state')?.split('|')[0] ?? 'banco';
      const validez = j.access?.valid_until ?? null;

      const { error: errSesion } = await sb.from('banco_sesiones').insert([{
        titular: 'david', banco, session_id: j.session_id ?? null,
        estado: 'autorizada', cuentas, valida_hasta: validez,
      }]);
      if (errSesion) throw new Error(`guardar sesión ${banco}: ${errSesion.message}`);

      // Si una cuenta falla se sigue con las demás y se avisa al final.
      const fallos: string[] = [];
      for (const c of cuentas) {
        // Con IBAN se busca por IBAN; sin él, por el identificador de la cuenta.
        const { data: existe, error: errBusca } = await sb.from('cuentas_bancarias')
          .select('id').eq(c.iban ? 'iban' : 'cuenta_uid', c.iban ?? c.uid).order('created_at').limit(1).maybeSingle();
        if (errBusca) { fallos.push(`buscar: ${errBusca.message}`); continue; }
        const { error: errCuenta } = existe?.id
          ? await sb.from('cuentas_bancarias').update({ cuenta_uid: c.uid, banco, activa: true }).eq('id', existe.id)
          : await sb.from('cuentas_bancarias').insert([{
            alias: c.nombre ?? `${banco} ${(c.iban ?? c.uid).slice(-4)}`,
            banco, iban: c.iban, iban_mask: c.iban ? `…${c.iban.slice(-4)}` : '—',
            cuenta_uid: c.uid, titular: 'david', activa: true, descargar: true,
          }]);
        if (errCuenta) fallos.push(`guardar: ${errCuenta.message}`);
      }
      if (fallos.length) throw new Error(`cuentas ${banco} (${fallos.length} de ${cuentas.length}): ${fallos.join(' · ')}`.slice(0, 500));

      await log('sesion_ok', `${banco}: ${cuentas.length} cuentas, válida hasta ${validez}`);
      return pagina('Banco conectado', `<p><b>${esc(banco)}</b> conectado correctamente.</p><p>${cuentas.length} cuenta(s) enlazada(s).</p><p>Ya puedes cerrar esta página y conectar el siguiente banco.</p>`);
    } catch (e) {
      await log('sesion_fallo', String((e as Error)?.message ?? e));
      return pagina('No se pudo completar', '<p>La conexión con el banco no se ha podido guardar entera. Vuelve a conectar este banco desde el ERP.</p>', false);
    }
  }

  const paso = await acceso(url);
  if (!paso) return pagina('Este enlace ya no sirve', '<p>Ha caducado o es antiguo. Entra en el ERP, en Bancos y Cuentas, y pulsa otra vez el botón de conectar.</p>', false, 401);

  const { appId, pem } = await credenciales();
  const token = await jwt(appId, pem);
  const cab = { Authorization: `Bearer ${token}`, accept: 'application/json', 'Content-Type': 'application/json' };

  // ── Listado de bancos disponibles en España ─────────────────────────
  if (accion === 'bancos') {
    const r = await fetch(`${API}/aspsps?country=ES`, { headers: cab });
    const j = await r.json();
    const lista = (j.aspsps ?? []).map((a: any) => ({ name: a.name, psu_types: a.psu_types, beta: a.beta ?? false }));
    return new Response(JSON.stringify({ total: lista.length, aspsps: lista }, null, 2), { headers: { 'Content-Type': 'application/json' } });
  }

  // ── Menú de conexión para David ─────────────────────────────────────
  if (accion === 'menu') {
    const bancos = ['BBVA', 'CaixaBank', 'N26'];
    const enlaces = bancos.map((b) =>
      `<a class="btn" href="${REDIRECT}?${paso}&accion=iniciar&banco=${encodeURIComponent(b)}">Conectar ${b}</a>`).join('');
    return pagina('Conectar tus bancos', `<p>Pulsa cada banco y entra con tus claves habituales. Solo damos permiso de <b>lectura</b> de movimientos.</p>${enlaces}<p style="color:#7A5A3A;font-size:12px">El permiso dura 90 días y se renueva igual de fácil.</p>`);
  }

  // ── Iniciar autorización de un banco ────────────────────────────────
  if (accion === 'iniciar') {
    const banco = url.searchParams.get('banco') ?? 'BBVA';
    const psu = url.searchParams.get('psu') ?? 'personal';
    const validUntil = new Date(Date.now() + 89 * 86400000).toISOString().replace(/\.\d{3}Z$/, '.000+00:00');
    const r = await fetch(`${API}/auth`, {
      method: 'POST',
      headers: cab,
      body: JSON.stringify({
        access: { valid_until: validUntil },
        aspsp: { name: banco, country: 'ES' },
        state: `${banco}|david`,
        redirect_url: REDIRECT,
        psu_type: psu,
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.url) {
      await log('auth_error', `${banco}: ${JSON.stringify(j).slice(0, 400)}`);
      return pagina('No se pudo abrir el banco', `<p>${esc(banco)} no aceptó la petición. Inténtalo de nuevo en unos minutos.</p><p><a class="btn" href="${REDIRECT}?${paso}&accion=menu">Volver</a></p>`, false);
    }
    const { error } = await sb.from('banco_sesiones').insert([{ titular: 'david', banco, estado: 'esperando_autorizacion' }]);
    if (error) await log('auth_error', `${banco}: ${error.message}`.slice(0, 400));
    return Response.redirect(j.url, 302);
  }

  return pagina('Banco · David', `<p><a class="btn" href="${REDIRECT}?${paso}&accion=menu">Conectar bancos</a></p>`);
});
