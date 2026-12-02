import type { components } from '@/api/schema'

export type Member = components['schemas']['MemberResource']

/** The role of a person of the store, in Spanish. */
export function roleLabel(role: Member['rol']): string {
  return role === 'dueno' ? 'Dueño' : 'Colaborador'
}
