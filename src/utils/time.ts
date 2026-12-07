/**
 * Utilidades de tiempo puras para el Workout Player.
 *
 * Los temporizadores guardan instantes absolutos (epoch ms) y la UI deriva el valor
 * mostrado a partir de `Date.now()`, así sobreviven a segundo plano y a reinicios.
 */

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** "mm:ss" (< 1 h) o "h:mm:ss". Valores negativos o no finitos se tratan como 0. */
export function formatDuration(totalSeconds: number): string {
  const s = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${pad2(minutes)}:${pad2(seconds)}`;
}

/** Segundos restantes hasta `endsAt` (redondeo hacia arriba, nunca negativo). `null` -> 0. */
export function computeRemainingSeconds(endsAt: number | null, now: number): number {
  if (endsAt === null) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** Segundos transcurridos desde `startedAt` (redondeo hacia abajo, nunca negativo). */
export function computeElapsedSeconds(startedAt: number, now: number): number {
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}
