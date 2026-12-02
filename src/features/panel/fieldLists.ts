import type { ApiProblem } from '@/api/problem'

/** A list of the API as one text separated by commas, to edit it in a single field: "Bergamota, Pimienta rosa". */
export function listToText(items: readonly unknown[] | null | undefined): string {
  return (items ?? []).map(String).join(', ')
}

/** The items of a text separated by commas, without blanks: "Bergamota, , Pimienta rosa" gives two. */
export function textToList(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

/**
 * A 422 of the API names each item of a list (`notas.salida.1`); the form edits the list in one field, so its
 * messages go to the field of the list (`notas.salida`) and the field shows them and takes the focus.
 */
export function foldListErrors(problem: ApiProblem | null, lists: readonly string[]): ApiProblem | null {
  if (!problem) {
    return null
  }

  const fieldErrors: Record<string, string[]> = {}

  for (const [field, messages] of Object.entries(problem.fieldErrors)) {
    const list = lists.find((name) => field.startsWith(`${name}.`))
    const key = list ?? field
    fieldErrors[key] = [...(fieldErrors[key] ?? []), ...messages.filter((message) => !(fieldErrors[key] ?? []).includes(message))]
  }

  return { ...problem, fieldErrors }
}
