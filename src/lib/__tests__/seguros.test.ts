import { describe, it, expect } from 'vitest'
import { diasHasta, proximaRenovacion, semaforoRenovacion, importeRecibo, resumenSeguros, coberturasIniciales, type Seguro } from '../seguros'

const HOY = new Date(2026, 11, 1) // 1-dic-2026

const base = (p: Partial<Seguro>): Seguro => ({
  id: 'x', tipo: 'coche', titular: null, bien_asegurado: null, furgoneta_id: null, compania: 'A', numero_poliza: null, modalidad: null,
  mediador_nombre: null, mediador_telefono: null, telefono_asistencia: null, email: null, coberturas: [], franquicia_eur: null,
  capital_asegurado_eur: null, prima_anual_eur: null, forma_pago: 'anual', fecha_inicio: null, fecha_renovacion: null,
  fecha_proximo_cobro: null, renovacion_automatica: true, preaviso_dias: 30, estado: 'activa', documento_url: null, notas: null, ...p,
})

describe('seguros', () => {
  it('cuenta días hasta una fecha', () => {
    expect(diasHasta('2026-12-11', HOY)).toBe(10)
    expect(diasHasta('2026-11-30', HOY)).toBe(-1)
    expect(diasHasta(null, HOY)).toBeNull()
  })
  it('adelanta la renovación automática que ya pasó', () => {
    expect(proximaRenovacion({ fecha_renovacion: '2025-03-15', renovacion_automatica: true }, HOY)).toBe('2027-03-15')
    expect(proximaRenovacion({ fecha_renovacion: '2025-03-15', renovacion_automatica: false }, HOY)).toBe('2025-03-15')
  })
  it('pone el semáforo según el preaviso', () => {
    expect(semaforoRenovacion(base({ fecha_renovacion: '2026-12-20' }), HOY)).toBe('avisar')
    expect(semaforoRenovacion(base({ fecha_renovacion: '2027-01-20' }), HOY)).toBe('proxima')
    expect(semaforoRenovacion(base({ fecha_renovacion: '2027-06-01' }), HOY)).toBe('al_dia')
    expect(semaforoRenovacion(base({ fecha_renovacion: '2026-11-01', renovacion_automatica: false }), HOY)).toBe('vencida')
    expect(semaforoRenovacion(base({}), HOY)).toBe('sin_fecha')
    expect(semaforoRenovacion(base({ estado: 'cancelada', fecha_renovacion: '2026-12-05' }), HOY)).toBe('cancelada')
  })
  it('reparte la prima según la forma de pago', () => {
    expect(importeRecibo(600, 'mensual')).toBe(50)
    expect(importeRecibo(600, 'trimestral')).toBe(150)
    expect(importeRecibo(null, 'anual')).toBeNull()
  })
  it('resume gasto anual y mensual sin las canceladas', () => {
    const r = resumenSeguros([base({ prima_anual_eur: 600 }), base({ prima_anual_eur: 600, estado: 'cancelada' }), base({ prima_anual_eur: 360, fecha_renovacion: '2026-12-10' })], HOY)
    expect(r).toMatchObject({ polizas: 2, anual: 960, mensual: 80, avisar: 1, sinFecha: 1, sinPrima: 0 })
  })
  it('propone coberturas típicas por tipo', () => {
    expect(coberturasIniciales('hogar').map(c => c.nombre)).toContain('Continente')
    expect(coberturasIniciales('otro')).toEqual([])
  })
})
