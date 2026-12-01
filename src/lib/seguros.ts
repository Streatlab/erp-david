/* Seguros (coche, hogar, vida…): cálculos puros del módulo. Sin acceso a la base. */

export const TIPOS_SEGURO = [
  { id: 'coche', label: 'Coche' },
  { id: 'furgoneta', label: 'Furgoneta' },
  { id: 'moto', label: 'Moto' },
  { id: 'hogar', label: 'Hogar' },
  { id: 'vida', label: 'Vida' },
  { id: 'salud', label: 'Salud' },
  { id: 'accidentes', label: 'Accidentes' },
  { id: 'responsabilidad_civil', label: 'Responsabilidad civil' },
  { id: 'decesos', label: 'Decesos' },
  { id: 'autonomo', label: 'Autónomo / baja' },
  { id: 'otro', label: 'Otro' },
] as const
export type TipoSeguro = typeof TIPOS_SEGURO[number]['id']
export const etiquetaTipo = (t: string) => TIPOS_SEGURO.find(x => x.id === t)?.label ?? t

export const FORMAS_PAGO = ['anual', 'semestral', 'trimestral', 'mensual'] as const
export type FormaPago = typeof FORMAS_PAGO[number]
const PAGOS_ANO: Record<FormaPago, number> = { anual: 1, semestral: 2, trimestral: 4, mensual: 12 }

/* Coberturas básicas que se proponen al dar de alta cada tipo (se pueden quitar o añadir). */
export const COBERTURAS_TIPICAS: Record<TipoSeguro, string[]> = {
  coche: ['Responsabilidad civil obligatoria', 'Responsabilidad civil voluntaria', 'Defensa jurídica', 'Asistencia en viaje', 'Lunas', 'Robo', 'Incendio', 'Daños propios', 'Conductor'],
  furgoneta: ['Responsabilidad civil obligatoria', 'Responsabilidad civil voluntaria', 'Defensa jurídica', 'Asistencia en viaje', 'Lunas', 'Robo', 'Incendio', 'Daños propios', 'Mercancía transportada'],
  moto: ['Responsabilidad civil obligatoria', 'Responsabilidad civil voluntaria', 'Defensa jurídica', 'Asistencia en viaje', 'Robo', 'Conductor'],
  hogar: ['Continente', 'Contenido', 'Responsabilidad civil', 'Daños por agua', 'Robo', 'Rotura de cristales', 'Asistencia en el hogar', 'Fenómenos atmosféricos'],
  vida: ['Fallecimiento', 'Invalidez absoluta y permanente', 'Fallecimiento por accidente'],
  salud: ['Medicina general', 'Especialistas', 'Pruebas diagnósticas', 'Hospitalización', 'Urgencias', 'Dental'],
  accidentes: ['Fallecimiento por accidente', 'Invalidez por accidente', 'Asistencia sanitaria'],
  responsabilidad_civil: ['Responsabilidad civil de explotación', 'Responsabilidad civil patronal', 'Defensa jurídica'],
  decesos: ['Servicio funerario', 'Traslado', 'Asistencia en viaje'],
  autonomo: ['Baja por enfermedad', 'Baja por accidente', 'Hospitalización'],
  otro: [],
}

export interface Cobertura { nombre: string; incluida: boolean; limite?: string | null; franquicia?: string | null }

export interface Seguro {
  id: string
  tipo: TipoSeguro
  titular: string | null
  bien_asegurado: string | null
  furgoneta_id: string | null
  compania: string
  numero_poliza: string | null
  modalidad: string | null
  mediador_nombre: string | null
  mediador_telefono: string | null
  telefono_asistencia: string | null
  email: string | null
  coberturas: Cobertura[]
  franquicia_eur: number | null
  capital_asegurado_eur: number | null
  prima_anual_eur: number | null
  forma_pago: FormaPago
  fecha_inicio: string | null
  fecha_renovacion: string | null
  fecha_proximo_cobro: string | null
  renovacion_automatica: boolean
  preaviso_dias: number
  estado: 'activa' | 'en_revision' | 'cancelada'
  documento_url: string | null
  notas: string | null
}

/* Días entre hoy y una fecha ISO (negativo = ya pasó). */
export function diasHasta(fechaIso: string | null | undefined, hoy: Date = new Date()): number | null {
  if (!fechaIso) return null
  const f = new Date(fechaIso.slice(0, 10) + 'T00:00:00')
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  return Math.round((f.getTime() - h.getTime()) / 864e5)
}

/* Próxima renovación real: si la fecha guardada ya pasó y renueva sola, se adelanta de año en año. */
export function proximaRenovacion(s: Pick<Seguro, 'fecha_renovacion' | 'renovacion_automatica'>, hoy: Date = new Date()): string | null {
  if (!s.fecha_renovacion) return null
  if (!s.renovacion_automatica) return s.fecha_renovacion.slice(0, 10)
  const [y, m, d] = s.fecha_renovacion.slice(0, 10).split('-').map(Number)
  let ano = y
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  while (new Date(ano, m - 1, d) < h) ano++
  return `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export type Semaforo = 'vencida' | 'avisar' | 'proxima' | 'al_dia' | 'sin_fecha' | 'cancelada'

/* vencida: pasó sin renovar · avisar: dentro del preaviso (hay que decidir si renovar o cambiar)
   proxima: en los 30 días siguientes al preaviso · al_dia: lejos */
export function semaforoRenovacion(s: Pick<Seguro, 'fecha_renovacion' | 'renovacion_automatica' | 'preaviso_dias' | 'estado'>, hoy: Date = new Date()): Semaforo {
  if (s.estado === 'cancelada') return 'cancelada'
  const fecha = proximaRenovacion(s, hoy)
  const dias = diasHasta(fecha, hoy)
  if (dias === null) return 'sin_fecha'
  if (dias < 0) return 'vencida'
  const preaviso = s.preaviso_dias ?? 30
  if (dias <= preaviso) return 'avisar'
  if (dias <= preaviso + 30) return 'proxima'
  return 'al_dia'
}

export const pagosAlAno = (f: FormaPago) => PAGOS_ANO[f] ?? 1
export const importeRecibo = (prima: number | null, f: FormaPago) => (prima == null ? null : Math.round((prima / pagosAlAno(f)) * 100) / 100)

/* Resumen para la cabecera: gasto anual y mensual de las pólizas no canceladas. */
export function resumenSeguros(lista: Seguro[], hoy: Date = new Date()) {
  const vivas = lista.filter(s => s.estado !== 'cancelada')
  const anual = vivas.reduce((t, s) => t + Number(s.prima_anual_eur ?? 0), 0)
  const sem = vivas.map(s => semaforoRenovacion(s, hoy))
  return {
    polizas: vivas.length,
    anual: Math.round(anual * 100) / 100,
    mensual: Math.round((anual / 12) * 100) / 100,
    avisar: sem.filter(x => x === 'avisar' || x === 'vencida').length,
    sinFecha: sem.filter(x => x === 'sin_fecha').length,
    sinPrima: vivas.filter(s => s.prima_anual_eur == null).length,
  }
}

export const coberturasIniciales = (t: TipoSeguro): Cobertura[] => (COBERTURAS_TIPICAS[t] ?? []).map(nombre => ({ nombre, incluida: true, limite: null, franquicia: null }))
