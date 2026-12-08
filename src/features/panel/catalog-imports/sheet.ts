import type { components } from '@/api/schema'

export type ImportPreview = components['schemas']['CatalogImportPreviewResource']
export type ImportRow = ImportPreview['filas'][number]

/** The same limit as the API (R53), which checks the file again and has the last word. */
export const MAX_SHEET_BYTES = 5 * 1024 * 1024

/** The columns that the API needs, with the header that a sheet usually gives each one. */
export const COLUMNS = [
  { field: 'marca', label: 'Marca' },
  { field: 'nombre', label: 'Nombre' },
  { field: 'ml', label: 'ML' },
  { field: 'costo', label: 'Costo' },
] as const

export const IMPORT_STATES: Record<ImportPreview['estado'], string> = {
  previewed: 'Vista previa',
  confirmed: 'Confirmada',
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' })

export function formatImportDate(instant: string): string {
  return DATE_FORMAT.format(new Date(instant))
}

/** Why a file cannot be sent, or null. Only its name, its type and its size: the API reads what is inside. */
export function sheetError(file: File): string | null {
  const isCsv = /\.csv$/i.test(file.name)
  const isXlsx = /\.xlsx$/i.test(file.name)

  // A browser leaves the type empty, or says Excel for a CSV, depending on what the computer has installed.
  if ((!isCsv && !isXlsx) || /^(image|video|audio)\/|pdf/.test(file.type)) {
    return 'El archivo debe ser una hoja CSV o XLSX.'
  }

  return file.size > MAX_SHEET_BYTES ? 'El archivo pesa más de 5 MB. Elige uno más liviano.' : null
}

/** The headers of a CSV, to offer them as the columns. An Excel sheet gives none: the owner writes their names. */
export async function csvHeaders(file: File): Promise<string[]> {
  if (!/\.csv$/i.test(file.name)) {
    return []
  }

  const firstLine = (await file.text()).replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? ''

  return firstLine
    .split(firstLine.includes(';') ? ';' : ',')
    .map((header) => header.trim().replace(/^"|"$/g, ''))
    .filter((header) => header !== '')
}

export function rowErrors(row: ImportRow): string[] {
  return Object.values(row.errores)
}
