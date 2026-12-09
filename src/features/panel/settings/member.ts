import type { components } from '@/api/schema'

export type Member = components['schemas']['MemberResource']

/** The role of a person of the store, in Spanish. */
export function roleLabel(member: Member): string {
  return member.rol_nombre ?? (member.rol === 'dueno' ? 'Dueño' : 'Colaborador')
}

export function roleValue(member: Member): string {
  return member.rol_id ?? member.rol
}
