// v11 (2-ene-2027, auditoría): el número de factura lo pone la base; máximo 3 intentos y estado 'sin_pdf'; se comprueban los errores al guardar; no se duplican incidencias ni facturas; sin emisor por defecto. Incluye lo desplegado (v9: código por conductor).
// LIQUIDACIÓN CADE · LECTOR + FACTURA + ENVÍOS — ERP David (v11)
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { getDocumentProxy } from 'npm:unpdf@0.12.1';

const BUCKET = 'correo';
const FACTURAR_DESDE = '2026-09-01';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
// 5-dic-2026: la llave es aleatoria y vive en la tabla robot_llaves (no en el código ni en el repo).
const llaveOk = async (k: string | null) => { if (!k) return false; const { data } = await sb.from('robot_llaves').select('llave').eq('robot', 'liquidacion-parser').maybeSingle(); return !!data?.llave && data.llave === k; };
const log = (estado: string, detalle: string) => sb.from('robot_log').insert([{ fuente: 'liquidacion_parser', estado, detalle: detalle.slice(0, 900) }]);
let DEBUG = '';
const MAX_INTENTOS = 3;
const intentosDe = (detalle: string | null) => Number(detalle?.match(/^Intento (\d+) de /)?.[1] ?? 0);
const comprobar = (r: { error: { message: string } | null }, que: string) => { if (r.error) throw new Error(`${que}: ${r.error.message}`); };

const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const fecha = (d: string) => { const [dd, mm, yy] = d.split('/'); return `20${yy}-${mm}-${dd}`; };
const eur = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

interface Entrega { cliente: string; ref: string; fecha: string; destino: string; kilos: number; base: number; compl: number; fijo: number; importe: number }
interface Dia { fecha: string; entregas: number; base: number; compl: number; fijo: number; total: number }
interface Inc { codigo: string; fecha: string; importe: number }

const reEnt = /^(\S+) (\S+) (\d{3,4}) (\d\d\/\d\d\/\d\d) (.+?) (-?[\d.,]+) (-?[\d.,]+) (-?[\d.,]+) (-?[\d.,]+) (-?[\d.,]+)$/;
const reInc = /^([A-Z][A-Z.\-]*(?: [A-Z][A-Z.\-]*){0,2}) (\d{3,4}) (\d\d\/\d\d\/\d\d) (-?[\d.,]+) ([\d.,]+) ([\d.,]+) (-?[\d.,]+)$/;
const reDia = /TOTAL CONDUCTOR (\d+) ENTREGAS (\d+) (-?[\d.,]+) (-?[\d.,]+) (-?[\d.,]+) (-?[\d.,]+)/;
const reTot = /T\s?O\s?T\s?A\s?L ENTREGAS (\d+) (.*)$/;

async function textoConLineas(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const out: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const items = (tc.items as any[]).filter(i => typeof i.str === 'string' && i.str.trim() !== '')
      .map(i => ({ x: i.transform[4] as number, y: i.transform[5] as number, s: i.str as string }));
    items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const lineas: { y: number; items: { x: number; s: string }[] }[] = [];
    for (const it of items) {
      const l = lineas.length ? lineas[lineas.length - 1] : null;
      if (l && Math.abs(l.y - it.y) <= 2.5) l.items.push({ x: it.x, s: it.s });
      else lineas.push({ y: it.y, items: [{ x: it.x, s: it.s }] });
    }
    for (const l of lineas) { l.items.sort((a, b) => a.x - b.x); out.push(l.items.map(i => i.s.trim()).join(' ')); }
  }
  return out.join('\n');
}

function cabecera(texto: string, entregas: Entrega[]) {
  const t = texto.replace(/\s+/g, ' ');
  const cab = t.match(/Transportista:\s*(\d+)\s*,?\s*Fecha registro:\s*(\d\d)\/(\d\d)\/(\d\d)\s*\.\.\s*(\d\d)\/(\d\d)\/(\d\d)/);
  if (cab) return { codigo: cab[1], desde: `20${cab[4]}-${cab[3]}-${cab[2]}`, hasta: `20${cab[7]}-${cab[6]}-${cab[5]}` };
  // El código real es el del conductor de cada fila; la cabecera puede traer un rango ("Transportista: 9711..972").
  const c = t.match(/TOTAL CONDUCTOR (\d{3,4})/) ?? t.match(/Transportista:\s*(?:\d{3,4}\.\.)?(\d{3,4})/);
  if (!c || !entregas.length) return null;
  const fs = entregas.map(e => e.fecha).sort();
  const m = fs[Math.floor(fs.length / 2)].slice(0, 7);
  const ult = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
  return { codigo: c[1], desde: `${m}-01`, hasta: `${m}-${String(ult).padStart(2, '0')}` };
}

function parsear(texto: string) {
  const lineas = texto.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const entregas: Entrega[] = []; const dias: Dia[] = []; const incs: Inc[] = []; const otras: string[] = [];
  let totalPdf: { entregas: number; total: number } | null = null;
  let ultimaFecha = '';
  for (const l of lineas) {
    const md = l.match(reDia);
    if (md) { dias.push({ fecha: ultimaFecha, entregas: +md[2], base: num(md[3]), compl: num(md[4]), fijo: num(md[5]), total: num(md[6]) }); continue; }
    const mt = l.match(reTot);
    if (mt && !/CONDUCTOR/.test(l)) { const nums = mt[2].match(/-?\d{1,3}(?:\.\d{3})*,\d\d/g) ?? []; totalPdf = { entregas: +mt[1], total: num(nums[nums.length - 1]) }; continue; }
    const me = l.match(reEnt);
    if (me) {
      ultimaFecha = fecha(me[4]);
      entregas.push({ cliente: me[1], ref: me[2], fecha: ultimaFecha, destino: me[5].replace(/\s*-\s*$/, '').trim(), kilos: num(me[6]), base: num(me[7]), compl: num(me[8]), fijo: num(me[9]), importe: num(me[10]) });
      continue;
    }
    const mi = l.match(reInc);
    if (mi) { incs.push({ codigo: mi[1], fecha: fecha(mi[3]), importe: num(mi[7]) }); ultimaFecha = fecha(mi[3]); continue; }
    if (/\d,\d\d/.test(l) && !/^Cliente |Transportista:|PRORRATEO|Pág|asalgado/.test(l)) otras.push(l);
  }
  const cab = cabecera(texto, entregas);
  if (!cab) throw new Error('no encuentro el código de transportista ni el periodo');
  if (!totalPdf) throw new Error(`no encuentro la línea TOTAL ENTREGAS (leídas ${lineas.length} líneas, ${entregas.length} entregas, ${dias.length} días)`);
  const sumaDias = Math.round(dias.reduce((s, d) => s + d.total, 0) * 100) / 100;
  const cuadra = Math.abs(sumaDias - totalPdf.total) < 0.02;
  const vistos = new Map<string, number>(); const dups: string[] = [];
  for (const e of entregas) { const k = `${e.fecha}|${e.ref}`; vistos.set(k, (vistos.get(k) ?? 0) + 1); }
  for (const [k, n] of vistos) if (n > 1) dups.push(k);
  const alertas: string[] = [];
  if (!cuadra) alertas.push(`No cuadra: días suman ${eur(sumaDias)} y el PDF dice ${eur(totalPdf.total)} (diferencia ${eur(totalPdf.total - sumaDias)})`);
  if (otras.length) alertas.push(`Líneas no reconocidas: ${otras.slice(0, 6).join(' | ')}`);
  if (dups.length) alertas.push(`${dups.length} referencia(s) repetida(s) el mismo día: ${dups.map(d => d.split('|')[1]).join(', ')}`);
  const diasAlta = dias.filter(d => d.total > 0 && d.compl / d.total > 0.7).length;
  if (diasAlta) alertas.push(`${diasAlta} día(s) con más del 70% de garantía (poca carga de trabajo)`);
  return { ...cab, entregas, dias, incs, totalPdf, sumaDias, cuadra, dups, alertas, otras };
}

async function emisorDe(codigo: string, f: string): Promise<string> {
  const { data, error } = await sb.rpc('emisor_de', { p_transportista: codigo, p_fecha: f });
  if (error) throw new Error(`no he podido saber quién factura el código ${codigo}: ${error.message}`);
  if (!data) throw new Error(`el código ${codigo} no tiene emisor asignado a fecha ${f}`);
  return data as string;
}

async function procesarPdf(bytes: Uint8Array, fichero: string, correoId: number | null) {
  const text = await textoConLineas(bytes);
  if (DEBUG === 'texto') return { texto: text.slice(0, 6000) } as any;
  if (DEBUG) { const p = parsear(text); return { codigo: p.codigo, mes: p.desde, suma: p.sumaDias, total: p.totalPdf.total, incs: p.incs, otras: p.otras, n_dias: p.dias.length } as any; }
  const p = parsear(text);
  const mes = p.desde.slice(0, 7) + '-01';
  const emisor = await emisorDe(p.codigo, p.hasta);
  const baseEnt = Math.round(p.dias.reduce((s, d) => s + d.base, 0) * 100) / 100;
  const compl = Math.round(p.dias.reduce((s, d) => s + d.compl, 0) * 100) / 100;
  const recortes = Math.round(p.incs.filter(i => i.importe < 0).reduce((s, i) => s + i.importe, 0) * 100) / 100;
  const { data: rep } = await sb.from('emisores_transportistas').select('repartidor').eq('transportista', p.codigo).lte('vigente_desde', p.hasta).or(`vigente_hasta.is.null,vigente_hasta.gte.${p.hasta}`).order('vigente_desde', { ascending: false }).limit(1).maybeSingle();
  const facturable = mes >= FACTURAR_DESDE;
  // Si ya estaba facturada (o enviada / cobrada), releer el PDF no la hace retroceder.
  const { data: previa, error: e0 } = await sb.from('liquidaciones_cade').select('estado, factura_id').eq('transportista', p.codigo).eq('mes', mes).maybeSingle();
  if (e0) throw new Error('liquidaciones_cade: ' + e0.message);
  const estadoFijo = previa?.factura_id ? (['facturada', 'enviada', 'cobrada'].includes(previa.estado) ? previa.estado : 'facturada') : null;
  const fila = {
    transportista: p.codigo, mes, entregas: p.entregas.length, importe_entregas: baseEnt, complemento_minimo: compl,
    total: p.totalPdf.total, emisor, recortes, recortes_detalle: p.incs.map(i => `${i.codigo} ${i.fecha} ${eur(i.importe)}`).join(' · ') || null,
    correo_id: correoId, fichero, estado: estadoFijo ?? (!p.cuadra ? 'error_cuadre' : (facturable ? 'cuadrada' : 'facturada_fuera_erp')), dias: p.dias.length, total_pdf: p.totalPdf.total,
    alertas: p.alertas, fecha_registro_desde: p.desde, fecha_registro_hasta: p.hasta,
  };
  const { data: liq, error: e1 } = await sb.from('liquidaciones_cade').upsert([fila], { onConflict: 'transportista,mes' }).select('id, factura_id').single();
  if (e1) throw new Error('liquidaciones_cade: ' + e1.message);
  const liqId = liq.id as string;
  comprobar(await sb.from('liquidaciones_cade_lineas').delete().eq('liquidacion_id', liqId), 'borrar líneas');
  comprobar(await sb.from('liquidaciones_cade_entregas').delete().eq('liquidacion_id', liqId), 'borrar entregas');
  comprobar(await sb.from('liquidaciones_cade_incidencias').delete().eq('liquidacion_id', liqId).eq('estado', 'propuesta'), 'borrar incidencias');
  comprobar(await sb.from('liquidaciones_cade_lineas').insert(p.dias.map(d => ({
    liquidacion_id: liqId, transportista: p.codigo, repartidor_nombre: rep?.repartidor ?? null, fecha: d.fecha,
    entregas: d.entregas, importe_entregas: d.base, garantia_aplicada: d.compl,
    penalizacion: Math.abs(p.incs.filter(i => i.fecha === d.fecha && i.importe < 0).reduce((s, i) => s + i.importe, 0)),
    penalizacion_motivo: p.incs.filter(i => i.fecha === d.fecha && i.importe < 0).map(i => i.codigo).join(', ') || null,
    extra: p.incs.filter(i => i.fecha === d.fecha && i.importe > 0).reduce((s, i) => s + i.importe, 0),
    extra_motivo: p.incs.filter(i => i.fecha === d.fecha && i.importe > 0).map(i => i.codigo).join(', ') || null,
    total_linea: d.total,
  }))), 'guardar líneas');
  const dupSet = new Set(p.dups);
  for (let i = 0; i < p.entregas.length; i += 200) {
    comprobar(await sb.from('liquidaciones_cade_entregas').insert(p.entregas.slice(i, i + 200).map(e => ({
      liquidacion_id: liqId, transportista: p.codigo, fecha: e.fecha, cliente: e.cliente, ref_cliente: e.ref, destino: e.destino,
      kilos: e.kilos, importe_base: e.base, complemento: e.compl, fijo: e.fijo, importe: e.importe, duplicada: dupSet.has(`${e.fecha}|${e.ref}`),
    }))), 'guardar entregas');
  }
  // Las que quedan tras borrar las "propuesta" ya están reclamadas o tratadas: no se vuelven a crear.
  const { data: tratadas, error: e3 } = await sb.from('liquidaciones_cade_incidencias').select('fecha, codigo, importe').eq('liquidacion_id', liqId);
  if (e3) throw new Error('leer incidencias: ' + e3.message);
  const claveInc = (i: { fecha: string; codigo: string; importe: number }) => `${i.fecha}|${i.codigo}|${Number(i.importe).toFixed(2)}`;
  const yaHay = (tratadas ?? []).map(claveInc);
  const negativas = p.incs.filter(i => i.importe < 0).filter(i => { const n = yaHay.indexOf(claveInc(i)); if (n < 0) return true; yaHay.splice(n, 1); return false; });
  if (negativas.length) comprobar(await sb.from('liquidaciones_cade_incidencias').insert(negativas.map(i => ({
    liquidacion_id: liqId, transportista: p.codigo, fecha: i.fecha, codigo: i.codigo, importe: i.importe,
    descripcion: `${i.codigo} aplicado por Cade el ${i.fecha}: ${eur(i.importe)}`,
  }))), 'guardar incidencias');
  let facturaId = liq.factura_id as string | null;
  const buscarFactura = async () => {
    const { data, error } = await sb.from('facturas_emitidas').select('id').eq('transportista', p.codigo).eq('periodo', mes).order('created_at').limit(1);
    if (error) throw new Error('facturas_emitidas: ' + error.message);
    return (data?.[0]?.id ?? null) as string | null;
  };
  const enlazar = async (id: string) => comprobar(await sb.from('liquidaciones_cade').update({ factura_id: id, estado: 'facturada' }).eq('id', liqId), 'enlazar factura');
  const d = new Date(mes); const mesTxt = `${MESES[d.getMonth()]} ${d.getFullYear()}`;
  if (p.cuadra && facturable && !facturaId) {
    facturaId = await buscarFactura();
    if (facturaId) await enlazar(facturaId);
  }
  if (p.cuadra && facturable && !facturaId) {
    // Sin numero_factura: lo pone el disparador de la base (solo si las notas empiezan por «Generada desde liquidación»).
    const { data: fac, error: e2 } = await sb.from('facturas_emitidas').insert([{
      cliente: 'CADE', concepto: `Reparto a domicilio ${mesTxt} (CADE ${p.codigo})`, transportista: p.codigo, periodo: mes,
      fecha_factura: p.hasta, base_imponible: p.totalPdf.total, iva_pct: 21, estado: 'PENDIENTE', emisor,
      notas: `Generada desde liquidación ${fichero}`,
    }]).select('id, numero_factura').single();
    // 23505: otra ejecución la ha creado a la vez; se usa la que ya existe.
    if (e2 && e2.code === '23505') facturaId = await buscarFactura();
    else if (e2) throw new Error('facturas_emitidas: ' + e2.message);
    else facturaId = fac.id;
    if (!facturaId) throw new Error('facturas_emitidas: ' + e2!.message);
    await enlazar(facturaId);
  }
  if (facturaId) {
    const { data: f, error: e4 } = await sb.from('facturas_emitidas').select('emisor, numero_factura, base_imponible, estado, notas').eq('id', facturaId).single();
    if (e4) throw new Error('facturas_emitidas: ' + e4.message);
    const base = Number(f.base_imponible);
    if (Math.abs(base - p.totalPdf.total) >= 0.02) {
      p.alertas.push(`La factura nº ${f.numero_factura} no cuadra: su base es ${eur(base)} y la liquidación leída suma ${eur(p.totalPdf.total)}`);
      comprobar(await sb.from('liquidaciones_cade').update({ alertas: p.alertas }).eq('id', liqId), 'guardar alerta');
    }
    // El borrador del correo se crea si falta, solo para facturas pendientes que ha generado este lector.
    if (p.cuadra && facturable && f.estado === 'PENDIENTE' && String(f.notas ?? '').startsWith('Generada desde liquidación')) {
      const { data: envios, error: e5 } = await sb.from('envios_cade').select('id').eq('factura_id', facturaId).eq('tipo', 'factura').limit(1);
      if (e5) throw new Error('envios_cade: ' + e5.message);
      if (!envios?.length) {
        const { data: cfg, error: e6 } = await sb.from('config_emisores').select('nombre, email_envio, firma_html').eq('emisor', f.emisor).maybeSingle();
        if (e6) throw new Error('config_emisores: ' + e6.message);
        const { data: docs, error: e7 } = await sb.from('documentacion_cade').select('nombre').eq('activa', true).eq('obligatorio', true);
        if (e7) throw new Error('documentacion_cade: ' + e7.message);
        const totalIva = Math.round(base * 1.21 * 100) / 100;
        comprobar(await sb.from('envios_cade').insert([{
          liquidacion_id: liqId, tipo: 'factura', emisor: f.emisor, transportista: p.codigo, factura_id: facturaId,
          destinatario: 'proveedor@cade-distribucion.com',
          asunto: `Factura ${f.numero_factura} — ${cfg?.nombre ?? f.emisor} — liquidación ${p.codigo} ${mesTxt}`,
          cuerpo: `Buenos días,\n\nAdjunto la factura nº ${f.numero_factura} correspondiente a la liquidación del transportista ${p.codigo} de ${mesTxt}: base ${eur(base)}, IVA 21%, total ${eur(totalIva)}.\n\n${(docs ?? []).length ? 'Adjunto también: ' + docs!.map(x => x.nombre).join(', ') + '.\n\n' : ''}Un saludo,\n${cfg?.nombre ?? f.emisor}`,
          adjuntos: [{ tipo: 'factura', factura_id: facturaId }, { tipo: 'liquidacion', ruta: fichero }],
          estado: 'borrador', detalle: `Sale desde ${cfg?.email_envio ?? '(sin buzón configurado)'}`,
        }]), 'preparar borrador del correo');
      }
    }
  }
  await log(p.cuadra ? 'ok' : 'error_cuadre', `${fichero}: ${p.codigo} ${mes} → ${p.entregas.length} entregas, ${p.dias.length} días, total ${eur(p.totalPdf.total)}, ${p.incs.length} incidencia(s), ${p.alertas.length} alerta(s)`);
  return { liquidacion_id: liqId, codigo: p.codigo, mes, emisor, entregas: p.entregas.length, dias: p.dias.length, total: p.totalPdf.total, cuadra: p.cuadra, incidencias: p.incs, alertas: p.alertas, factura_id: facturaId, facturable };
}

async function procesarCorreo(id: number) {
  const { data: c, error: ec } = await sb.from('correo_entrante').select('id, adjuntos, detalle').eq('id', id).single();
  if (ec || !c) throw new Error('correo no encontrado');
  const pdfs = ((c.adjuntos ?? []) as any[]).filter(a => /^\d{3,4}\.pdf$/i.test(a.nombre ?? ''));
  const marcar = async (cambios: Record<string, unknown>) => {
    const { error } = await sb.from('correo_entrante').update(cambios).eq('id', id);
    if (error) await log('fallo', `correo ${id}: no se ha podido guardar su estado: ${error.message}`);
  };
  const res: unknown[] = [];
  if (!pdfs.length && !DEBUG) {
    const falta = c.detalle?.match(/Falta un adjunto.*/)?.[0];
    await marcar({ estado: 'sin_pdf', detalle: `Este correo no trae ningún PDF de liquidación (el nombre debe ser el código, por ejemplo 9711.pdf).${falta ? ' ' + falta : ''}` });
    // 'sin_pdf' ya no cuenta como pendiente: se anota una vez para que salga en el aviso diario y no se pierda.
    await log('fallo', `Un correo de liquidación (nº ${id}) no trae un PDF con el código como nombre y no se ha leído. Revísalo en Papeleo.`);
    return res;
  }
  for (const a of pdfs) {
    const { data: f, error } = await sb.storage.from(BUCKET).download(a.ruta);
    if (error || !f) { await log('fallo', `${a.ruta}: ${error?.message ?? 'no descargado'}`); res.push({ fichero: a.nombre, error: error?.message ?? 'no descargado' }); continue; }
    try { res.push(await procesarPdf(new Uint8Array(await f.arrayBuffer()), a.ruta, id)); }
    catch (e) { await log('fallo', `${a.ruta}: ${(e as Error).message}`); res.push({ fichero: a.nombre, error: (e as Error).message }); }
  }
  if (DEBUG) return res;
  const malos = res.filter((r: any) => r.error).map((r: any) => r.fichero);
  const intento = intentosDe(c.detalle) + 1;
  await marcar({
    estado: malos.length ? 'error' : 'procesado',
    detalle: malos.length
      ? `Intento ${intento} de ${MAX_INTENTOS}: no se ha podido leer ${malos.join(', ')}.${intento >= MAX_INTENTOS ? ' Ya no se reintenta solo: hay que revisarlo a mano.' : ''}`
      : `Leído: ${pdfs.map(a => a.nombre).join(', ')}.`,
    liquidacion_id: (res.find((r: any) => r.liquidacion_id) as any)?.liquidacion_id ?? null,
  });
  return res;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (!(await llaveOk(url.searchParams.get('llave')))) return new Response('no', { status: 401 });
  DEBUG = url.searchParams.get('debug') ?? '';
  try {
    if (req.method === 'POST') {
      const ct = req.headers.get('content-type') ?? '';
      let bytes: Uint8Array; let nombre: string;
      if (ct.includes('application/json')) {
        const j = await req.json();
        if (!j.pdf_b64) return Response.json({ error: 'falta pdf_b64' }, { status: 400 });
        bytes = Uint8Array.from(atob(j.pdf_b64), c => c.charCodeAt(0)); nombre = j.nombre ?? 'liquidacion.pdf';
      } else {
        const form = await req.formData();
        const f = form.get('pdf') as File | null;
        if (!f) return Response.json({ error: 'falta el fichero pdf' }, { status: 400 });
        bytes = new Uint8Array(await f.arrayBuffer()); nombre = f.name;
      }
      const ruta = `manual/${new Date().toISOString().slice(0, 10)}/${nombre}`;
      await sb.storage.from(BUCKET).upload(ruta, bytes, { upsert: true, contentType: 'application/pdf' });
      return Response.json(await procesarPdf(bytes, ruta, null));
    }
    const correoId = url.searchParams.get('correo_id');
    if (correoId) return Response.json(await procesarCorreo(+correoId));
    const ruta = url.searchParams.get('ruta');
    if (ruta) {
      const { data: f, error } = await sb.storage.from(BUCKET).download(ruta);
      if (error || !f) return Response.json({ error: error?.message ?? 'no descargado' }, { status: 404 });
      return Response.json(await procesarPdf(new Uint8Array(await f.arrayBuffer()), ruta, null));
    }
    if (url.searchParams.get('pendientes')) {
      const { data: cs, error } = await sb.from('correo_entrante').select('id, estado, detalle').eq('tipo', 'liquidacion').in('estado', ['pendiente_parser', 'nuevo', 'error']).order('recibido_en');
      if (error) throw new Error('correo_entrante: ' + error.message);
      const out: Record<string, unknown> = {};
      for (const c of cs ?? []) if (!(c.estado === 'error' && intentosDe(c.detalle) >= MAX_INTENTOS)) out[c.id] = await procesarCorreo(c.id);
      return Response.json(out);
    }
    return Response.json({ uso: '?correo_id=N | ?pendientes=1 | ?ruta=... | POST pdf' });
  } catch (e) {
    await log('fallo', String((e as Error)?.message ?? e));
    return Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 });
  }
});
