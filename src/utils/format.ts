/**
 * Formateo y parseo de valores del Workout Player (puro, sin dependencias de RN).
 */

/** Acepta coma o punto decimal. Devuelve `null` si está vacío o no es un número >= 0. */
export function parseDecimalInput(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (normalized === '') return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** Entero >= 0 o `null` (vacío / inválido). */
export function parseIntegerInput(text: string): number | null {
  const normalized = text.trim();
  if (!/^\d+$/.test(normalized)) return null;
  return Number(normalized);
}

/** "40", "42,5" (coma española); `null` -> "". */
export function formatNumberInput(value: number | null): string {
  if (value === null) return '';
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

/** "40 kg × 10". */
export function formatSetReference(weightKg: number, reps: number): string {
  return `${formatNumberInput(weightKg)} kg × ${reps}`;
}

/** Volumen en kg con formato es-ES (p. ej. "980 kg", "12.500 kg"; es-ES no agrupa cifras de 4 dígitos). */
export function formatVolumeKg(kg: number): string {
  return `${Math.round(kg).toLocaleString('es-ES')} kg`;
}

/** "sáb, 6 dic 2026" */
export function formatSessionDate(date: Date): string {
  return date.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Descanso legible: 0 -> "Sin descanso", 90 -> "90s". */
export function formatRestSeconds(seconds: number): string {
  return seconds <= 0 ? 'Sin descanso' : `${seconds}s`;
}

/** "3 × 10-12 · Descanso 90s" (o "3 × 10 · Sin descanso"). */
export function formatRoutineTarget(sets: number, reps: string, restSeconds: number): string {
  const rest = restSeconds <= 0 ? 'Sin descanso' : `Descanso ${restSeconds}s`;
  return `${sets} × ${reps} · ${rest}`;
}

/** "6 dic 2026, 18:30" (es-ES). */
export function formatDateTime(epochMs: number): string {
  return new Date(epochMs).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
