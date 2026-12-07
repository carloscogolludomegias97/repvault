import { useEffect, useState } from 'react';

/**
 * Devuelve `Date.now()` y fuerza un re-render cada `intervalMs`. El valor mostrado siempre se
 * deriva de instantes absolutos; el intervalo solo provoca el repintado. Con `enabled = false`
 * no crea ningún intervalo.
 */
export function useNow(intervalMs = 500, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);
  return now;
}
