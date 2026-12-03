import { useEffect, useState } from 'react'
import { Plus, Trash2, Bell } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fmtDate } from '@/lib/format'
import { INK, ARENA, BLANCO, GRIS, OLIVA, NARANJA, AMBAR, TERRA, MARINO, OSW, LEX } from '@/styles/neobrutal'
import { Banda, TablaWrap, thNeo, tdNeo, tdEstado, BadgeNeo, BotonNeo } from '@/components/neo/NeoUI'
import { campo, Etiqueta, nombreFurgo, aNumero } from '@/components/flota/FormFlota'
import type { FurgoMin } from '@/components/flota/FormFlota'
import { diasHasta } from '@/lib/seguros'

/* Próximos vencimientos por furgoneta (ITV, seguro, recibos y revisiones del plan) y plan de revisiones.
   El robot «aviso-vehiculos» manda cada mañana WhatsApp y correo con lo que entra en plazo. */

interface Venc { furgoneta_id: string; clase: string; que: string; detalle: string | null; fecha: string | null; km_objetivo: number | null; km_actual: number | null; preaviso_dias: number | null; clave: string }
interface Plan { id: string; furgoneta_id: string; tipo: string; cada_meses: number | null; cada_km: number | null; ultima_fecha: string | null; ultimo_km: number | null; proxima_fecha: string | null; preaviso_dias: number; activo: boolean; notas: string | null }

const TIPOS_PLAN = ['Revisión', 'Neumáticos', 'Frenos', 'Carga / batería', 'Filtros', 'Otro']

function estado(v: Venc): { color: string; txt: string; orden: number } {
  const d = diasHasta(v.fecha)
  const faltaKm = v.km_objetivo != null && v.km_actual != null ? v.km_objetivo - v.km_actual : null
  if ((d !== null && d < 0) || (faltaKm !== null && faltaKm <= 0)) return { color: TERRA, txt: 'Vencido', orden: 0 }
  if ((d !== null && d <= Math.max(7, 0)) || (faltaKm !== null && faltaKm <= 1000)) return { color: NARANJA, txt: 'Urgente', orden: 1 }
  if (d !== null && d <= (v.preaviso_dias ?? 30)) return { color: AMBAR, txt: 'En plazo de aviso', orden: 2 }
  return { color: OLIVA, txt: 'Al día', orden: 3 }
}

export function ProximosVehiculos({ furgos }: { furgos: FurgoMin[] }) {
  const [lista, setLista] = useState<Venc[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    supabase.from('v_vencimientos_vehiculos').select('*').then(({ data, error: e }) => {
      if (e) setError(e.message); else setLista((data ?? []) as Venc[])
      setCargando(false)
    })
  }, [])
  const porId = Object.fromEntries(furgos.map(f => [f.id, f]))
  const orden = [...lista].sort((a, b) => estado(a).orden - estado(b).orden || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'))

  return (
    <Banda bg={BLANCO}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: LEX, fontSize: 13, marginBottom: 14 }}>
        <Bell size={15} /> Cada mañana llega un WhatsApp y un correo con lo que entra en plazo: al empezar el preaviso, a 15, 7 y 1 días, el mismo día y una vez por semana si se pasa.
      </div>
      {error && <div style={{ color: TERRA, fontWeight: 700 }}>ERROR: {error}</div>}
      {!cargando && orden.length === 0 ? (
        <div style={{ fontFamily: OSW, fontWeight: 700, textTransform: 'uppercase', color: GRIS, padding: 18, background: ARENA }}>
          Nada apuntado todavía. Pon la ITV y el seguro en la ficha de cada furgoneta y crea su plan de revisiones en la pestaña «Plan».
        </div>
      ) : (
        <TablaWrap>
          <thead><tr>{['Estado', 'Furgoneta', 'Qué toca', 'Fecha', 'Cuándo', 'Por km'].map(h => <th key={h} style={thNeo}>{h}</th>)}</tr></thead>
          <tbody>
            {orden.map((v, i) => {
              const e = estado(v)
              const d = diasHasta(v.fecha)
              const faltaKm = v.km_objetivo != null && v.km_actual != null ? v.km_objetivo - v.km_actual : null
              return (
                <tr key={v.clave}>
                  <td style={tdEstado(i % 2 === 1, e.color)}><BadgeNeo color={e.color}>{e.txt}</BadgeNeo></td>
                  <td style={tdNeo(i % 2 === 1)}>{nombreFurgo(porId[v.furgoneta_id])}</td>
                  <td style={{ ...tdNeo(i % 2 === 1), whiteSpace: 'normal' }}>{v.que}{v.detalle ? <span style={{ color: GRIS }}> · {v.detalle}</span> : null}</td>
                  <td style={{ ...tdNeo(i % 2 === 1), fontFamily: OSW, fontWeight: 700 }}>{v.fecha ? fmtDate(v.fecha) : '—'}</td>
                  <td style={tdNeo(i % 2 === 1)}>{d === null ? '—' : d < 0 ? `hace ${-d} días` : d === 0 ? 'hoy' : `en ${d} días`}</td>
                  <td style={tdNeo(i % 2 === 1)}>{v.km_objetivo == null ? '—' : faltaKm == null ? `a los ${v.km_objetivo.toLocaleString('es-ES')} km` : faltaKm <= 0 ? `pasada ${(-faltaKm).toLocaleString('es-ES')} km` : `faltan ${faltaKm.toLocaleString('es-ES')} km`}</td>
                </tr>
              )
            })}
          </tbody>
        </TablaWrap>
      )}
    </Banda>
  )
}

export function PlanRevisiones({ furgos }: { furgos: FurgoMin[] }) {
  const [planes, setPlanes] = useState<Plan[]>([])
  const [alta, setAlta] = useState<Record<string, string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    supabase.from('furgonetas_revisiones_plan').select('*').eq('activo', true).order('furgoneta_id').then(({ data, error: e }) => {
      if (e) setError(e.message); else setPlanes((data ?? []) as Plan[])
    })
  }, [tick])
  const porId = Object.fromEntries(furgos.map(f => [f.id, f]))

  async function guardar() {
    if (!alta?.furgoneta_id || !alta.tipo) { setError('Elige furgoneta y tipo'); return }
    if (!alta.cada_meses && !alta.cada_km && !alta.proxima_fecha) { setError('Pon cada cuántos meses o km toca, o la próxima fecha'); return }
    const { error: e } = await supabase.from('furgonetas_revisiones_plan').insert({
      furgoneta_id: alta.furgoneta_id, tipo: alta.tipo, cada_meses: aNumero(alta.cada_meses), cada_km: aNumero(alta.cada_km),
      ultima_fecha: alta.ultima_fecha || null, ultimo_km: aNumero(alta.ultimo_km), proxima_fecha: alta.proxima_fecha || null,
      preaviso_dias: aNumero(alta.preaviso_dias) ?? 30, notas: alta.notas || null,
    })
    if (e) { setError(e.message); return }
    setError(null); setAlta(null); setTick(t => t + 1)
  }
  async function quitar(id: string) {
    const { error: e } = await supabase.from('furgonetas_revisiones_plan').update({ activo: false }).eq('id', id)
    if (e) setError(e.message); else setTick(t => t + 1)
  }
  const proxima = (p: Plan) => p.proxima_fecha ?? (p.ultima_fecha && p.cada_meses ? (() => { const d = new Date(p.ultima_fecha + 'T00:00:00'); d.setMonth(d.getMonth() + p.cada_meses); return d.toISOString().slice(0, 10) })() : null)
  const inp = (k: string, ph?: string, type = 'text') => <input type={type} value={alta?.[k] ?? ''} placeholder={ph} onChange={e => setAlta(a => ({ ...(a ?? {}), [k]: e.target.value }))} style={campo} />

  return (
    <Banda bg={ARENA}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ fontFamily: LEX, fontSize: 13, maxWidth: 640 }}>Cada cuánto toca cada revisión por furgoneta. Al registrar un mantenimiento del mismo tipo en el historial, la próxima fecha se recalcula sola.</div>
        <BotonNeo onClick={() => setAlta({ preaviso_dias: '30' })} disabled={!furgos.length}><Plus size={14} style={{ marginRight: 6 }} /> Añadir revisión al plan</BotonNeo>
      </div>
      {error && <div style={{ color: TERRA, fontWeight: 700, marginBottom: 10 }}>ERROR: {error}</div>}
      {alta && (
        <div style={{ background: BLANCO, border: `3px solid ${INK}`, padding: 16, marginBottom: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <Etiqueta txt="Furgoneta">
            <select value={alta.furgoneta_id ?? ''} onChange={e => setAlta(a => ({ ...(a ?? {}), furgoneta_id: e.target.value }))} style={campo}>
              <option value="">—</option>{furgos.map(f => <option key={f.id} value={f.id}>{nombreFurgo(f)}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta txt="Tipo">
            <select value={alta.tipo ?? ''} onChange={e => setAlta(a => ({ ...(a ?? {}), tipo: e.target.value }))} style={campo}>
              <option value="">—</option>{TIPOS_PLAN.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta txt="Cada (meses)">{inp('cada_meses', '12')}</Etiqueta>
          <Etiqueta txt="Cada (km)">{inp('cada_km', '30000')}</Etiqueta>
          <Etiqueta txt="Última vez (fecha)">{inp('ultima_fecha', '', 'date')}</Etiqueta>
          <Etiqueta txt="Última vez (km)">{inp('ultimo_km')}</Etiqueta>
          <Etiqueta txt="O próxima fecha fija">{inp('proxima_fecha', '', 'date')}</Etiqueta>
          <Etiqueta txt="Avisar con (días)">{inp('preaviso_dias', '30')}</Etiqueta>
          <Etiqueta txt="Notas">{inp('notas', 'Taller, qué incluye…')}</Etiqueta>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <BotonNeo onClick={guardar}>Guardar</BotonNeo>
            <BotonNeo bg={ARENA} onClick={() => setAlta(null)}>Cancelar</BotonNeo>
          </div>
        </div>
      )}
      {planes.length === 0 ? (
        <div style={{ fontFamily: OSW, fontWeight: 700, textTransform: 'uppercase', color: GRIS, padding: 18, background: BLANCO }}>Sin plan todavía. Añade la primera revisión (por ejemplo, revisión general cada 12 meses o 30.000 km, según el manual de la furgoneta).</div>
      ) : (
        <TablaWrap>
          <thead><tr>{['Furgoneta', 'Tipo', 'Cada', 'Última', 'Próxima', 'Aviso', ''].map(h => <th key={h} style={thNeo}>{h}</th>)}</tr></thead>
          <tbody>
            {planes.map((p, i) => (
              <tr key={p.id}>
                <td style={tdNeo(i % 2 === 1)}>{nombreFurgo(porId[p.furgoneta_id])}</td>
                <td style={{ ...tdNeo(i % 2 === 1), fontFamily: OSW, fontWeight: 700, color: MARINO }}>{p.tipo}</td>
                <td style={tdNeo(i % 2 === 1)}>{[p.cada_meses ? `${p.cada_meses} meses` : null, p.cada_km ? `${p.cada_km.toLocaleString('es-ES')} km` : null].filter(Boolean).join(' o ') || '—'}</td>
                <td style={tdNeo(i % 2 === 1)}>{[p.ultima_fecha ? fmtDate(p.ultima_fecha) : null, p.ultimo_km != null ? `${p.ultimo_km.toLocaleString('es-ES')} km` : null].filter(Boolean).join(' · ') || '—'}</td>
                <td style={{ ...tdNeo(i % 2 === 1), fontFamily: OSW, fontWeight: 700 }}>{[proxima(p) ? fmtDate(proxima(p)!) : null, p.cada_km && p.ultimo_km != null ? `${(p.ultimo_km + p.cada_km).toLocaleString('es-ES')} km` : null].filter(Boolean).join(' · ') || '—'}</td>
                <td style={tdNeo(i % 2 === 1)}>{p.preaviso_dias} días antes</td>
                <td style={tdNeo(i % 2 === 1)}><button onClick={() => quitar(p.id)} title="Quitar del plan" style={{ background: 'none', border: 'none', cursor: 'pointer', color: GRIS }}><Trash2 size={15} /></button></td>
              </tr>
            ))}
          </tbody>
        </TablaWrap>
      )}
    </Banda>
  )
}
