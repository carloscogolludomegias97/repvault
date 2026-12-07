/**
 * Normaliza texto para búsquedas: minúsculas y sin diacríticos ("Élite" → "elite").
 * Se hace en JS porque lower()/LIKE de SQLite solo pliegan ASCII.
 */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Coincidencia literal (sin comodines), insensible a mayúsculas y acentos. */
export function matchesSearch(text: string, query: string | undefined): boolean {
  const q = normalizeSearchText(query?.trim() ?? '');
  return q === '' || normalizeSearchText(text).includes(q);
}
