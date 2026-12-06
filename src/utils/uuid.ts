/**
 * Genera un UUID v4 (RFC 4122).
 *
 * Usa `crypto.randomUUID` cuando el runtime lo expone (Node, web, Hermes recientes)
 * y, si no, un fallback basado en `Math.random`. Para una base de datos local de
 * un solo usuario el riesgo de colisión del fallback es despreciable.
 */
export function randomUUID(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
