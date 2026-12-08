/**
 * The name of a perfume with its brand, as screen readers, the cart and the titles say it. Many names of the pilot
 * catalog already start with the brand ("4711 Original Eau de Cologne" by 4711), so the brand is not said twice.
 * Only a whole word counts: "Diorissimo" by Dior does not start with the brand, so it is said "Dior Diorissimo".
 */
export function perfumeName(brand: string, name: string): string {
  const trimmedBrand = brand.trim()
  const trimmedName = name.trim()

  if (!trimmedBrand) return trimmedName

  const lowerBrand = trimmedBrand.toLocaleLowerCase('es')
  const lowerName = trimmedName.toLocaleLowerCase('es')
  if (lowerName === lowerBrand || lowerName.startsWith(`${lowerBrand} `)) return trimmedName

  return `${trimmedBrand} ${trimmedName}`
}
