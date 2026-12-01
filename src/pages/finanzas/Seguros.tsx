import { useEffect, useMemo, useState } from 'react'
import { Plus, Phone, FileText, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtEur, fmtDate } from '@/lib/format'
import { INK, ARENA, BLANCO, GRIS, OLIVA, NARANJA, AMBAR, MARINO, CELESTE, TERRA, OSW, LEX, BORDER_CARD, SHADOW } from '@/styles/neobrutal'
import { PageNeo, CabeceraNeo, Banda, KpiNeo, PillsNeo, AvisoNeo, BadgeNeo, BotonNeo, HeroNeo } from '@/components/neo/NeoUI'
import Modal, { FormRow, Input, TextArea, Select, BtnPrimary, BtnGhost } from '@/components/Modal'
import {
  TIPOS_SEGURO, FORMAS_PAGO, etiquetaTipo, semaforoRenovacion, proximaRenovacion, diasHasta, importeRecibo,
  resumenSeguros, coberturasIniciales, type Seguro, type Cobertura, type TipoSeguro, type Semaforo,
} from '@/lib/seguros'

/* Seguros: todas las pólizas (coche, hogar, vida, salud…) con sus datos, coberturas y fechas de renovación.
   El semáforo avisa dentro del preaviso de cada póliza; Hoy también avisa de las renovaciones y recibos cercanos. */

const SEM: Record<Semaforo, { color: string; txt: string }> = {
  vencida: { color: TERRA, txt: 'Vencida' },
  avisar: { color: NARANJA, txt: 'Renueva pronto' },
  proxima: { color: AMBAR, txt: 'En 2 meses' },
  al_dia: { color: OLIVA, txt: 'Al día' },
  sin_fecha: { color: GRIS, txt: 'Sin fecha' },
  cancelada: { color: GRIS, txt: 'Cancelada' },
}
const ORDEN: Semaforo[] = ['vencida', 'avisar', 'proxima', 'al_dia', 'sin_fecha', 'cancelada']

type Borrador = Omit<Seguro, 'id'> & { id?: string }
const VACIO = (tipo: TipoSeguro = 'coche'): Borrador => ({
  tipo, titular: '', bien_asegurado: '', furgoneta_id: null, compania: '', numero_poliza: '', modalidad: '', mediador_nombre: '',
  mediador_telefono: '', telefono_asistencia: '', email: '', coberturas: coberturasIniciales(tipo), franquicia_eur: null,
  capital_asegurado_eur: null, prima_anual_eur: null, forma_pago: 'anual', fecha_inicio: null, fecha_renovacion: null,
  fecha_proximo_cobro: null, renovacion_automatica: true, preaviso_dias: 30, estado: 'activa', documento_url: '', notas: '',
})

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\./g, '').replace(',', '.')))
const txt = (v: string | null) => (v && v.trim() ? v.trim() : null)

export default function Seguros() {
  const [lista, setLista] = useState<Seguro[]>([])
  const [furgos, setFurgos] = useState<{ id: string; etiqueta: string }[]>([])
  const [filtro, setFiltro] = useState('Todos')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [edit, setEdit] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    Promise.all([
      supabase.from('seguros').select('*').order('fecha_renovacion', { ascending: true, nullsFirst: false }),
      supabase.from('furgonetas').select('id, codigo, matricula'),
    ]).then(([s, f]) => {
      if (s.error) setError(s.error.message)
      setLista(((s.data ?? []) as Seguro[]).map(x => ({ ...x, coberturas: Array.isArray(x.coberturas) ? x.coberturas : [] })))
      setFurgos(((f.data ?? []) as { id: string; codigo: string | null; matricula: string | null }[]).map(x => ({ id: x.id, etiqueta: [x.codigo, x.matricula].filter(Boolean).join(' · ') })))
      setCargando(false)
    })
  }, [tick])

  const hoy = new Date()
  const res = useMemo(() => resumenSeguros(lista), [lista])
  const tiposPresentes = useMemo(() => TIPOS_SEGURO.filter(t => lista.some(s => s.tipo === t.id)).map(t => t.label), [lista])
  const visibles = lista
    .filter(s => filtro === 'Todos' || etiquetaTipo(s.tipo) === filtro)
    .sort((a, b) => ORDEN.indexOf(semaforoRenovacion(a, hoy)) - ORDEN.indexOf(semaforoRenovacion(b, hoy))
      || (proximaRenovacion(a, hoy) ?? '9999').localeCompare(proximaRenovacion(b, hoy) ?? '9999'))

  async function guardar() {
    if (!edit) return
    if (!edit.compania.trim()) { setError('Falta la compañía'); return }
    setGuardando(true)
    const { id, ...resto } = edit
    const fila = {
      ...resto,
      titular: txt(resto.titular), bien_asegurado: txt(resto.bien_asegurado), numero_poliza: txt(resto.numero_poliza), modalidad: txt(resto.modalidad),
      mediador_nombre: txt(resto.mediador_nombre), mediador_telefono: txt(resto.mediador_telefono), telefono_asistencia: txt(resto.telefono_asistencia),
      email: txt(resto.email), documento_url: txt(resto.documento_url), notas: txt(resto.notas), compania: resto.compania.trim(),
      coberturas: resto.coberturas.filter(c => c.nombre.trim()),
    }
    const r = id ? await supabase.from('seguros').update(fila).eq('id', id) : await supabase.from('seguros').insert(fila)
    setGuardando(false)
    if (r.error) { setError(r.error.message); return }
    setError(null); setEdit(null); setTick(t => t + 1)
  }

  async function borrar() {
    if (!edit?.id) return
    const r = await supabase.from('seguros').update({ estado: 'cancelada' }).eq('id', edit.id)
    if (r.error) { setError(r.error.message); return }
    setEdit(null); setTick(t => t + 1)
  }

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setEdit(e => (e ? { ...e, [k]: v } : e))
  const setCob = (i: number, c: Partial<Cobertura>) => setEdit(e => (e ? { ...e, coberturas: e.coberturas.map((x, j) => (j === i ? { ...x, ...c } : x)) } : e))

  const proxima = visibles.find(s => ['vencida', 'avisar'].includes(semaforoRenovacion(s, hoy)))

  return (
    <PageNeo>
      <CabeceraNeo eyebrowTxt="Dinero" titulo="Seguros">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {tiposPresentes.length > 1 && <PillsNeo value={filtro} onChange={setFiltro} options={['Todos', ...tiposPresentes]} />}
          <BotonNeo onClick={() => setEdit(VACIO())}><Plus size={14} style={{ verticalAlign: -2 }} /> Nueva póliza</BotonNeo>
        </div>
      </CabeceraNeo>

      <HeroNeo
        eyebrowTxt="Gasto en seguros"
        cifra={lista.length === 0 ? '—' : fmtEur(res.mensual)}
        color={res.avisar > 0 ? NARANJA : OLIVA}
        frase={lista.length === 0 ? 'Aún no hay pólizas. Da de alta la primera con «Nueva póliza».'
          : res.avisar > 0 ? `al mes · ${res.avisar} póliza${res.avisar > 1 ? 's' : ''} por renovar: revisa precio y coberturas antes de que se renueve${res.avisar > 1 ? 'n' : ''} sola${res.avisar > 1 ? 's' : ''}.`
          : 'al mes · ninguna renovación dentro del preaviso.'}
        apoyo={lista.length === 0 ? undefined : [
          { label: 'Al año', valor: fmtEur(res.anual) },
          { label: 'Pólizas activas', valor: String(res.polizas) },
          ...(proxima ? [{ label: 'Próxima', valor: `${etiquetaTipo(proxima.tipo)} · ${fmtDate(proximaRenovacion(proxima, hoy)!)}` }] : []),
        ]}
      />
      {error && <AvisoNeo>ERROR: {error}</AvisoNeo>}

      {!cargando && lista.length > 0 && (
        <Banda bg={ARENA}>
          {(res.sinFecha > 0 || res.sinPrima > 0) && (
            <div style={{ marginBottom: 16, fontFamily: LEX, fontSize: 13, color: INK }}>
              Faltan datos: {res.sinFecha > 0 && `${res.sinFecha} sin fecha de renovación`}{res.sinFecha > 0 && res.sinPrima > 0 && ' · '}{res.sinPrima > 0 && `${res.sinPrima} sin prima`}. Sin ellos no hay aviso ni gasto real.
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 18 }}>
            {visibles.map(s => {
              const sem = semaforoRenovacion(s, hoy)
              const fr = proximaRenovacion(s, hoy)
              const dias = diasHasta(fr, hoy)
              const incl = s.coberturas.filter(c => c.incluida)
              return (
                <button key={s.id} onClick={() => setEdit({ ...s })}
                  style={{ textAlign: 'left', background: BLANCO, border: BORDER_CARD, boxShadow: SHADOW, padding: 0, cursor: 'pointer', fontFamily: LEX, color: INK, opacity: sem === 'cancelada' ? 0.6 : 1 }}>
                  <div style={{ background: MARINO, color: ARENA, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontFamily: OSW, fontWeight: 700, fontSize: 15, textTransform: 'uppercase', letterSpacing: 0.5 }}>{etiquetaTipo(s.tipo)}</span>
                    <BadgeNeo color={SEM[sem].color}>{SEM[sem].txt}</BadgeNeo>
                  </div>
                  <div style={{ padding: '12px 14px', display: 'grid', gap: 6 }}>
                    <div style={{ fontFamily: OSW, fontWeight: 700, fontSize: 20 }}>{s.compania}</div>
                    <div style={{ fontSize: 13 }}>{[s.bien_asegurado, s.titular].filter(Boolean).join(' · ') || '—'}</div>
                    <div style={{ fontSize: 12, color: GRIS }}>Póliza {s.numero_poliza ?? '—'}{s.modalidad ? ` · ${s.modalidad}` : ''}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `2px solid ${INK}`, paddingTop: 8, marginTop: 4 }}>
                      <div>
                        <div style={{ fontFamily: OSW, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' }}>Renovación</div>
                        <div style={{ fontFamily: OSW, fontWeight: 700, fontSize: 16 }}>{fr ? fmtDate(fr) : '—'}</div>
                        {dias !== null && sem !== 'cancelada' && <div style={{ fontSize: 11, color: SEM[sem].color === OLIVA ? GRIS : SEM[sem].color, fontWeight: 700 }}>{dias < 0 ? `hace ${-dias} días` : dias === 0 ? 'hoy' : `en ${dias} días`}</div>}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontFamily: OSW, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' }}>Prima · {s.forma_pago}</div>
                        <div style={{ fontFamily: OSW, fontWeight: 700, fontSize: 16 }}>{fmtEur(s.prima_anual_eur, { decimals: 2 })}/año</div>
                        {s.forma_pago !== 'anual' && <div style={{ fontSize: 11, color: GRIS }}>{fmtEur(importeRecibo(s.prima_anual_eur, s.forma_pago), { decimals: 2 })} por recibo</div>}
                      </div>
                    </div>
                    <div style={{ fontSize: 12 }}>
                      <b>{incl.length}</b> coberturas{incl.length ? `: ${incl.slice(0, 4).map(c => c.nombre).join(', ')}${incl.length > 4 ? '…' : ''}` : ''}
                    </div>
                    {s.telefono_asistencia && <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}><Phone size={12} /> Asistencia {s.telefono_asistencia}</div>}
                  </div>
                </button>
              )
            })}
          </div>
        </Banda>
      )}

      {!cargando && lista.length > 0 && (
        <Banda bg={BLANCO}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16 }}>
            {TIPOS_SEGURO.filter(t => lista.some(s => s.tipo === t.id && s.estado !== 'cancelada')).map(t => {
              const del = lista.filter(s => s.tipo === t.id && s.estado !== 'cancelada')
              const anual = del.reduce((x, s) => x + Number(s.prima_anual_eur ?? 0), 0)
              return <KpiNeo key={t.id} label={t.label} valor={fmtEur(anual)} sub={`${del.length} póliza${del.length > 1 ? 's' : ''} · ${fmtEur(anual / 12)}/mes`} color={CELESTE} />
            })}
          </div>
        </Banda>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `${etiquetaTipo(edit.tipo)} · ${edit.compania}` : 'Nueva póliza'}
        footer={<>
          {edit?.id && edit.estado !== 'cancelada' && <BtnGhost onClick={borrar}><Trash2 size={13} style={{ verticalAlign: -2 }} /> Dar de baja</BtnGhost>}
          <BtnGhost onClick={() => setEdit(null)}>Cerrar</BtnGhost>
          <BtnPrimary onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</BtnPrimary>
        </>}>
        {edit && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <FormRow label="Tipo" required>
                <Select value={edit.tipo} onChange={e => {
                  const t = e.target.value as TipoSeguro
                  setEdit(x => x ? { ...x, tipo: t, coberturas: x.id || x.coberturas.some(c => !coberturasIniciales(x.tipo).some(b => b.nombre === c.nombre)) ? x.coberturas : coberturasIniciales(t) } : x)
                }}>
                  {TIPOS_SEGURO.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                </Select>
              </FormRow>
              <FormRow label="Compañía" required><Input value={edit.compania} onChange={e => set('compania', e.target.value)} placeholder="Mapfre, Línea Directa…" /></FormRow>
              <FormRow label="Nº de póliza"><Input value={edit.numero_poliza ?? ''} onChange={e => set('numero_poliza', e.target.value)} /></FormRow>
              <FormRow label="Modalidad"><Input value={edit.modalidad ?? ''} onChange={e => set('modalidad', e.target.value)} placeholder="Todo riesgo con franquicia…" /></FormRow>
              <FormRow label="Titular / tomador"><Input value={edit.titular ?? ''} onChange={e => set('titular', e.target.value)} /></FormRow>
              <FormRow label="Qué se asegura"><Input value={edit.bien_asegurado ?? ''} onChange={e => set('bien_asegurado', e.target.value)} placeholder="Matrícula, dirección, persona…" /></FormRow>
              {(edit.tipo === 'furgoneta' || edit.tipo === 'coche') && furgos.length > 0 && (
                <FormRow label="Furgoneta de la flota">
                  <Select value={edit.furgoneta_id ?? ''} onChange={e => set('furgoneta_id', e.target.value || null)}>
                    <option value="">— Ninguna —</option>
                    {furgos.map(f => <option key={f.id} value={f.id}>{f.etiqueta}</option>)}
                  </Select>
                </FormRow>
              )}
              <FormRow label="Estado">
                <Select value={edit.estado} onChange={e => set('estado', e.target.value as Seguro['estado'])}>
                  <option value="activa">Activa</option><option value="en_revision">En revisión</option><option value="cancelada">Cancelada</option>
                </Select>
              </FormRow>
            </div>

            <Seccion titulo="Dinero y fechas">
              <FormRow label="Prima anual (€)"><Input inputMode="decimal" value={edit.prima_anual_eur ?? ''} onChange={e => set('prima_anual_eur', num(e.target.value))} /></FormRow>
              <FormRow label="Forma de pago">
                <Select value={edit.forma_pago} onChange={e => set('forma_pago', e.target.value as Seguro['forma_pago'])}>
                  {FORMAS_PAGO.map(f => <option key={f} value={f}>{f}</option>)}
                </Select>
              </FormRow>
              <FormRow label="Franquicia (€)"><Input inputMode="decimal" value={edit.franquicia_eur ?? ''} onChange={e => set('franquicia_eur', num(e.target.value))} /></FormRow>
              <FormRow label="Capital asegurado (€)"><Input inputMode="decimal" value={edit.capital_asegurado_eur ?? ''} onChange={e => set('capital_asegurado_eur', num(e.target.value))} /></FormRow>
              <FormRow label="Inicio"><Input type="date" value={edit.fecha_inicio ?? ''} onChange={e => set('fecha_inicio', e.target.value || null)} /></FormRow>
              <FormRow label="Renovación"><Input type="date" value={edit.fecha_renovacion ?? ''} onChange={e => set('fecha_renovacion', e.target.value || null)} /></FormRow>
              <FormRow label="Próximo recibo"><Input type="date" value={edit.fecha_proximo_cobro ?? ''} onChange={e => set('fecha_proximo_cobro', e.target.value || null)} /></FormRow>
              <FormRow label="Avisar con (días)"><Input type="number" min={0} value={edit.preaviso_dias} onChange={e => set('preaviso_dias', Number(e.target.value) || 0)} /></FormRow>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginTop: 18 }}>
                <input type="checkbox" checked={edit.renovacion_automatica} onChange={e => set('renovacion_automatica', e.target.checked)} /> Se renueva sola cada año
              </label>
            </Seccion>

            <Seccion titulo="Contacto">
              <FormRow label="Teléfono de asistencia"><Input value={edit.telefono_asistencia ?? ''} onChange={e => set('telefono_asistencia', e.target.value)} /></FormRow>
              <FormRow label="Mediador / agente"><Input value={edit.mediador_nombre ?? ''} onChange={e => set('mediador_nombre', e.target.value)} /></FormRow>
              <FormRow label="Teléfono del mediador"><Input value={edit.mediador_telefono ?? ''} onChange={e => set('mediador_telefono', e.target.value)} /></FormRow>
              <FormRow label="Correo"><Input value={edit.email ?? ''} onChange={e => set('email', e.target.value)} /></FormRow>
            </Seccion>

            <div>
              <div style={{ fontFamily: OSW, fontWeight: 700, fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8 }}>Coberturas</div>
              <div style={{ display: 'grid', gap: 6 }}>
                {edit.coberturas.map((c, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '24px 1fr 110px 110px 28px', gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" checked={c.incluida} onChange={e => setCob(i, { incluida: e.target.checked })} title="Incluida" />
                    <Input value={c.nombre} onChange={e => setCob(i, { nombre: e.target.value })} />
                    <Input value={c.limite ?? ''} onChange={e => setCob(i, { limite: e.target.value || null })} placeholder="Límite" />
                    <Input value={c.franquicia ?? ''} onChange={e => setCob(i, { franquicia: e.target.value || null })} placeholder="Franquicia" />
                    <button onClick={() => set('coberturas', edit.coberturas.filter((_, j) => j !== i))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GRIS }} title="Quitar"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
              <button onClick={() => set('coberturas', [...edit.coberturas, { nombre: '', incluida: true, limite: null, franquicia: null }])}
                style={{ marginTop: 8, background: 'none', border: `2px dashed ${INK}`, padding: '4px 10px', cursor: 'pointer', fontFamily: OSW, fontWeight: 700, fontSize: 12 }}>
                <Plus size={12} style={{ verticalAlign: -2 }} /> Añadir cobertura
              </button>
            </div>

            <FormRow label="Enlace a la póliza (Drive)"><Input value={edit.documento_url ?? ''} onChange={e => set('documento_url', e.target.value)} placeholder="https://drive.google.com/…" /></FormRow>
            {edit.documento_url && /^https?:\/\//.test(edit.documento_url) && (
              <a href={edit.documento_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: MARINO, fontWeight: 600, display: 'inline-flex', gap: 5, alignItems: 'center' }}><FileText size={13} /> Abrir póliza</a>
            )}
            <FormRow label="Notas"><TextArea rows={3} value={edit.notas ?? ''} onChange={e => set('notas', e.target.value)} /></FormRow>
          </div>
        )}
      </Modal>
    </PageNeo>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontFamily: OSW, fontWeight: 700, fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8 }}>{titulo}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>{children}</div>
    </div>
  )
}
