// Ordenar arrastrando (src/admin/arrastre.js): dónde cae y cómo queda el orden.
import { describe, it, expect } from 'vitest'
import { indiceDestino, moverA, reordenarGrupo, mismoOrden } from '../../src/admin/arrastre.js'

const cajas = [{ top: 0, height: 50 }, { top: 60, height: 50 }, { top: 120, height: 50 }]

describe('arrastrar para ordenar', () => {
  it('indiceDestino: cuenta las cajas cuyo centro queda por encima del puntero', () => {
    expect(indiceDestino(cajas, -10)).toBe(0)
    expect(indiceDestino(cajas, 24)).toBe(0)
    expect(indiceDestino(cajas, 26)).toBe(1)
    expect(indiceDestino(cajas, 90)).toBe(2)
    expect(indiceDestino(cajas, 500)).toBe(3)
    expect(indiceDestino([], 10)).toBe(0)
  })
  it('moverA: pone el elemento en la posición indicada (contada sin él)', () => {
    expect(moverA(['a', 'b', 'c', 'd'], 'a', 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moverA(['a', 'b', 'c', 'd'], 'd', 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moverA(['a', 'b', 'c'], 'b', 99)).toEqual(['a', 'c', 'b'])
    expect(moverA(['a', 'b'], 'x', 0)).toEqual(['a', 'b'])
  })
  it('reordenarGrupo: solo se mueve el grupo; las demás hermanas se quedan donde estaban', () => {
    // Raíz del árbol: inicio, servicios (s1, s2, s3), trabajos, otras (o1) y blog.
    const hermanas = ['inicio', 's1', 'trabajos', 's2', 'o1', 's3', 'blog']
    expect(reordenarGrupo(hermanas, ['s3', 's1', 's2'])).toEqual(['inicio', 's3', 'trabajos', 's1', 'o1', 's2', 'blog'])
    expect(reordenarGrupo(['a', 'b'], ['b', 'a'])).toEqual(['b', 'a'])
  })
  it('mismoOrden', () => {
    expect(mismoOrden(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(mismoOrden(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(mismoOrden(['a'], ['a', 'b'])).toBe(false)
  })
})
