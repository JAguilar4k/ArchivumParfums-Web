/**
 * The name of a perfume with its brand, as screen readers, the cart and the titles say it. Many names of the pilot
 * catalog already start with the brand ("4711 Original Eau de Cologne" by 4711), so the brand is not said twice.
 */
export function perfumeName(brand: string, name: string): string {
  const trimmedBrand = brand.trim()
  const trimmedName = name.trim()

  if (!trimmedBrand) return trimmedName
  if (trimmedName.toLocaleLowerCase('es').startsWith(trimmedBrand.toLocaleLowerCase('es'))) return trimmedName

  return `${trimmedBrand} ${trimmedName}`
}
