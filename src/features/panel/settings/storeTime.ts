/**
 * The clock of the store for the fields of the panel: a `datetime-local` field holds the hour as the store reads it,
 * and the API takes it back with the offset of the store, never with the one of the browser.
 */

/** The offset of a time zone at a local date and hour (`2026-12-02T10:00`), such as `-06:00`. */
export function offsetIn(timeZone: string, local: string): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(new Date(`${local}:00Z`))
      .find((item) => item.type === 'timeZoneName')?.value

    const offset = part?.replace('GMT', '') ?? ''

    return /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+00:00'
  } catch {
    return '+00:00'
  }
}

/** A local date and hour of the store as an instant of the API: `2026-12-02T10:00` gives `2026-12-02T10:00:00-06:00`. */
export function instantIn(timeZone: string, local: string): string {
  return local ? `${local}:00${offsetIn(timeZone, local)}` : ''
}

/** The local date and hour of an instant of the API, for a `datetime-local` field: the text the store wrote. */
export function localOf(instant: string): string {
  return instant.slice(0, 16)
}

/** A day `AAAA-MM-DD` moved by some days. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)

  return date.toISOString().slice(0, 10)
}
