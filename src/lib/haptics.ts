/** Short vibration where supported. Silent everywhere else. */
export function buzz(pattern: number | number[] = 30): void {
  try { navigator.vibrate?.(pattern) } catch { /* not supported */ }
}
