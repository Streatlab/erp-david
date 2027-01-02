// v4 (2-ene-2027, auditoría): solo entra el sello de GitHub (fuera el token manual); con menos de 2 DNI se coteja por nombre
// y nunca se asigna al titular de la empresa; dos documentos distintos del mismo mes ya no se pisan (sufijo -2, -3…).
// Además el lector de PDF recibe una copia (vaciaba los bytes antes de guardarlos) y un fichero guardado vacío se repone.
// NÓMINAS · SUBIDA — ERP David (v3, 15-dic-2026: entra el robot mensual de GitHub sin claves, con su sello OIDC)
// Recibe el PDF de una nómina descargada de Gestorum, lee DNI y periodo del propio PDF,
// la guarda en el cubo privado «nominas» y la apunta en «Mi carpeta» del repartidor (empleado_documentos).
// Entrada: POST { nombre_fichero, pdf_b64 } · POST { accion: 'credenciales' } devuelve el acceso a Gestorum.
// Quién puede llamar: solo con la cabecera x-github-oidc
// (sello firmado por GitHub para el flujo nominas-gestorum.yml de Streatlab/erp-david en master).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { getDocumentProxy, extractText } from 'npm:unpdf@0.12.1';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'nominas_subir', estado, detalle: detalle.slice(0, 900) }]);
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const MES: Record<string, string> = { ENE: '01', FEB: '02', MAR: '03', ABR: '04', MAY: '05', JUN: '06', JUL: '07', AGO: '08', SEP: '09', OCT: '10', NOV: '11', DIC: '12' };
const MES_TXT = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const GH = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));
async function selloGithub(jwt: string | null): Promise<boolean> {
  if (!jwt) return false;
  try {
    const { payload: p } = await jwtVerify(jwt, GH, { issuer: 'https://token.actions.githubusercontent.com', audience: 'nominas-subir' });
    return p.repository === 'Streatlab/erp-david' && p.ref === 'refs/heads/master'
      && String(p.workflow_ref ?? '').startsWith('Streatlab/erp-david/.github/workflows/nominas-gestorum.yml@');
  } catch { return false; }
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

// Huella del contenido: el texto del PDF sin espacios, fechas ni horas (la de impresión cambia), porque
// Gestorum puede generar bytes distintos cada vez que se descarga la misma nómina.
const huella = (s: string) => norm(s)
  .replace(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b|\b\d{1,2}\s+DE\s+[A-Z]+\s+(DE\s+)?\d{4}\b|\b\d{1,2}:\d{2}(:\d{2})?\b/g, '')
  .replace(/\s+/g, '');
async function textoGuardado(b: Blob): Promise<string | null> {
  try {
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(await b.arrayBuffer())), { mergePages: true });
    return huella(text as string);
  } catch { return null; }
}
const soloAlfa = (s: string) => norm(s).replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'solo POST' }, 405);
  if (!(await selloGithub(req.headers.get('x-github-oidc')))) return json({ error: 'no autorizado' }, 401);

  const { nombre_fichero = '', pdf_b64, accion, detalle } = await req.json().catch(() => ({}));
  if (accion === 'credenciales') {
    const { data: g } = await sb.from('robot_credenciales').select('usuario, password').eq('plataforma', 'gestorum').eq('activo', true).maybeSingle();
    return g ? json(g) : json({ error: 'sin acceso a Gestorum' }, 404);
  }
  if (accion === 'aviso') { await log('error', String(detalle ?? 'robot de nóminas: fallo')); return json({ ok: true }); }
  if (!pdf_b64) return json({ error: 'falta pdf_b64' }, 400);
  const bytes = Uint8Array.from(atob(pdf_b64), (c) => c.charCodeAt(0));
  const { text } = await extractText(await getDocumentProxy(bytes.slice()), { mergePages: true }); // copia: el lector vacía lo que recibe
  const t = norm(text as string);

  const per = t.match(/MENS\s+(\d{2})\s+([A-Z]{3})\s+(\d{4})\s+A\s+(\d{2})\s+([A-Z]{3})\s+(\d{4})/);
  if (!per || !MES[per[5]]) { await log('error', `sin periodo: ${nombre_fichero}`); return json({ error: 'sin periodo' }, 422); }
  const anio = per[6], mes = MES[per[5]];
  const fecha = `${anio}-${mes}-${per[4]}`; // último día del periodo

  // Repartidor: por DNI/NIE del PDF; si la ficha no lo tiene, por nombre del fichero («Nómina de APELLIDO,NOMBRE.pdf»).
  const { data: todosCs } = await sb.from('conductores').select('id, nombre, apellidos, dni');
  // El titular de la empresa (Juan) no cobra nómina: se reconoce por su NIF o nombre completo y se excluye siempre.
  const { data: empresa } = await sb.from('config_emisores').select('nif, nombre').eq('emisor', 'JUAN').maybeSingle();
  const nifEmpresa = soloAlfa(String(empresa?.nif ?? ''));
  const palabrasDe = (s: string) => norm(s).split(/[^A-Z]+/).filter(Boolean).sort().join(' ');
  const cs = (todosCs ?? []).filter((x) => !(
    (x.dni && nifEmpresa && soloAlfa(x.dni) === nifEmpresa)
    || (x.apellidos && empresa?.nombre && palabrasDe(`${x.nombre} ${x.apellidos}`) === palabrasDe(empresa.nombre))
  ));
  // El primer DNI del PDF es el de la empresa (Juan); el del trabajador va después.
  const todos = [...new Set([...t.matchAll(/\b([XYZ]?\d{7,8}[A-Z])\b/g)].map((m) => m[1]))];
  // Con un solo DNI no se sabe si es el de la empresa o el del trabajador: primero se coteja por nombre.
  const dnis = todos.length >= 2 ? todos.slice(1) : todos;
  const porDni = cs.find((x) => x.dni && dnis.includes(norm(x.dni).replace(/[^A-Z0-9]/g, '')));
  let c = todos.length >= 2 ? porDni : undefined;
  let via = 'dni';
  if (!c) {
    const nf = norm(nombre_fichero);
    // El nombre del fichero debe cuadrar con el PDF: todas sus palabras largas aparecen en el texto.
    const titular = nf.replace(/^.*NOMINA DE /, '').replace(/\.PDF$/, '');
    const palabras = titular.split(/[^A-Z]+/).filter((w) => w.length >= 4);
    const cuadra = palabras.length > 0 && palabras.every((w) => t.includes(w));
    const cands = cs.filter((x) => x.nombre && new RegExp(`\\b${norm(x.nombre)}\\b`).test(titular));
    if (cuadra && cands.length === 1) { c = cands[0]; via = 'nombre'; }
  }
  if (todos.length < 2 && porDni && nifEmpresa) {
    // El único DNI no es el de la empresa: vale si el nombre no lo contradice.
    if (!c) { c = porDni; via = 'dni'; }
    else if (c.id !== porDni.id) c = undefined;
  }
  if (!c) { await log('error', `sin repartidor: ${nombre_fichero} · DNI ${dnis.join('/')}`); return json({ error: 'sin repartidor', dnis }, 422); }

  // Primer hueco libre del mes, o el que ya tenga este mismo contenido. Nunca se sobrescribe.
  const nueva = huella(text as string);
  let n = 1, ruta = '', yaGuardada = false, vacio = false;
  for (; n <= 9; n++) {
    ruta = `${c.id}/${anio}-${mes}${n > 1 ? `-${n}` : ''}.pdf`;
    const { data: previo } = await sb.storage.from('nominas').download(ruta);
    if (!previo) break;
    if (previo.size === 0) { vacio = true; break; } // quedó sin contenido: se repone
    if ((await textoGuardado(previo)) === nueva) { yaGuardada = true; break; }
  }
  if (n > 9) { await log('error', `demasiados documentos del mismo mes: ${nombre_fichero}`); return json({ error: 'demasiados documentos del mismo mes' }, 409); }
  if (!yaGuardada) {
    const { error: eUp } = await sb.storage.from('nominas').upload(ruta, bytes, { contentType: 'application/pdf', upsert: vacio });
    if (eUp) { await log('error', `subida ${ruta}: ${eUp.message}`); return json({ error: eUp.message }, 500); }
  }
  const nombre = `Nómina ${MES_TXT[Number(mes) - 1]} ${anio}${n > 1 ? ` (${n})` : ''}`;
  const tipo = n > 1 ? `nómina ${n}` : 'nómina'; // el índice único es (conductor, tipo, fecha)
  const { error: eDoc } = await sb.from('empleado_documentos')
    .upsert([{ conductor_id: c.id, tipo, nombre, url: `nominas/${ruta}`, fecha }], { onConflict: 'conductor_id,tipo,fecha' });
  if (eDoc) { await log('error', `apunte ${ruta}: ${eDoc.message}`); return json({ error: eDoc.message }, 500); }
  await log('ok', `${c.nombre} · ${nombre} (por ${via})`);
  return json({ ok: true, repartidor: c.nombre, nombre, via });
});
