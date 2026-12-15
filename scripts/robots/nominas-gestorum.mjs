// ROBOT DE NÓMINAS (Gestorum → «Mi carpeta») — lo lanza GitHub Actions cada mes (nominas-gestorum.yml).
// Entra en Gestorum, baja las nóminas aceptadas del mes que muestra y del anterior, y manda cada PDF
// a la función nominas-subir, que lee DNI y periodo y lo guarda en la carpeta del repartidor (sin duplicar).
// Sin claves en el repo: se identifica ante la función con el sello OIDC de GitHub (OIDC_TOKEN).
import { chromium } from 'playwright';

const FN = 'https://rribmludsuirmyprfkop.supabase.co/functions/v1/nominas-subir';
const cab = { 'Content-Type': 'application/json', 'x-github-oidc': process.env.OIDC_TOKEN ?? '', ...(process.env.ROBOT_TOKEN ? { 'x-robot-token': process.env.ROBOT_TOKEN } : {}) };
const llamar = async (cuerpo) => {
  const r = await fetch(FN, { method: 'POST', headers: cab, body: JSON.stringify(cuerpo) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const acc = await llamar({ accion: 'credenciales' });
  if (acc.status !== 200) throw new Error(`sin acceso a Gestorum (${acc.status})`);

  const nav = await chromium.launch();
  const pg = await nav.newPage({ viewport: { width: 1400, height: 900 } });
  await pg.goto('https://gestorum.eportal.es/intranet/portal/login.zul', { waitUntil: 'networkidle' });
  await pg.fill('input[placeholder="Usuario"]', acc.body.usuario);
  await pg.fill('input[placeholder="Password"]', acc.body.password);
  await pg.keyboard.press('Enter');
  await espera(5000);
  // Avisos de entrada: «Información» → Cancelar; «Solicitud de Alta cliente» → aspa.
  try { await pg.getByRole('button', { name: 'Cancelar' }).first().waitFor({ timeout: 20000 }); await pg.getByRole('button', { name: 'Cancelar' }).first().click(); } catch { /* sin aviso */ }
  await espera(1500);
  for (let k = 0; k < 3 && await pg.locator('.z-modal-mask:visible').count(); k++) {
    await pg.locator('.z-window-modal:visible .z-window-close').last().click({ force: true });
    await espera(1500);
  }
  await pg.getByText('Laboral', { exact: true }).first().click(); await espera(4000);
  await pg.getByText('Nóminas', { exact: true }).first().click(); await espera(4000);
  await pg.getByText('Aceptadas', { exact: true }).first().click(); await espera(4000);

  // Meses a revisar: el anterior al actual y el de antes (las nóminas salen a primeros de mes).
  const hoy = new Date();
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const objetivos = [1, 2].map((n) => { const d = new Date(hoy.getFullYear(), hoy.getMonth() - n, 1); return [MESES[d.getMonth()], String(d.getFullYear())]; });
  let subidas = 0; const fallos = [];
  for (const [mesTxt, anioTxt] of objetivos) {
    const selMes = pg.locator('select:visible').filter({ has: pg.locator('option', { hasText: 'Enero' }) }).first();
    const selAnio = pg.locator('select:visible').filter({ has: pg.locator('option', { hasText: anioTxt }) }).first();
    await selAnio.selectOption({ label: anioTxt }); await espera(3000);
    await selMes.selectOption({ label: mesTxt }); await espera(4000);
    console.log(`Mes ${mesTxt} ${anioTxt}`);
    const filas = pg.locator('tr').filter({ hasText: 'MENS' });
    const idx = [];
    for (let i = 0; i < await filas.count(); i++) {
      const t = await filas.nth(i).innerText();
      if (t.length < 250 && !t.includes('Nombre Trabajador') && /[XYZ0-9]\d{7}[A-Z]/.test(t)) idx.push(i);
    }
    for (const i of idx) {
      await filas.nth(i).locator('button, .z-button').first().click(); await espera(5000);
      const src = (await pg.$$eval('iframe, embed, object', (els) => els.map((e) => e.src || e.data || ''))).find((x) => x.includes('.pdf'));
      if (src) {
        const pdf_b64 = await pg.evaluate(async (u) => {
          const a = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = '';
          for (const x of a) s += String.fromCharCode(x); return btoa(s);
        }, src);
        const nombre_fichero = decodeURIComponent(src.split('/').pop());
        const r = await llamar({ nombre_fichero, pdf_b64 });
        if (r.status === 200) subidas++; else fallos.push(`${nombre_fichero}: ${r.body.error ?? r.status}`);
        console.log(r.status, r.status === 200 ? `${r.body.repartidor} · ${r.body.nombre}` : r.body.error);
      } else fallos.push('fila sin PDF');
      for (let k = 0; k < 3 && await pg.locator('.z-window:visible .z-window-close').count(); k++) {
        await pg.locator('.z-window:visible .z-window-close').last().click({ force: true }); await espera(1000);
      }
    }
  }
  await nav.close();
  console.log(`Nóminas guardadas: ${subidas}. Fallos: ${fallos.length}`);
  if (fallos.length) { await llamar({ accion: 'aviso', detalle: `robot de nóminas: ${fallos.join(' | ')}` }); process.exit(1); }
}

main().catch(async (e) => {
  console.error(e);
  await llamar({ accion: 'aviso', detalle: `robot de nóminas parado: ${String(e).slice(0, 300)}` }).catch(() => {});
  process.exit(1);
});
