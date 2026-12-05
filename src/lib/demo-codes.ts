/**
 * Desk/owner/store codes come from env. The public demo fallback exists for
 * local dev only: in production an unset code matches nothing (fail closed).
 */
export function codeFromEnv(
  name: string,
  demoDefault: string,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const set = env[name]?.trim();
  if (set) return set.toLowerCase();
  return env.NODE_ENV === "production" ? null : demoDefault.toLowerCase();
}

export function lookupOwnCode(codes: Record<string, string>, code: string): string | null {
  const value = codes[code];
  return Object.hasOwn(codes, code) && typeof value === "string" && value ? value : null;
}
