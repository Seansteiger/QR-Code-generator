/**
 * Validates that a URL string uses a safe HTTP or HTTPS protocol.
 * Prevents dangerous schemes such as javascript:, data:, or file:.
 */
export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
