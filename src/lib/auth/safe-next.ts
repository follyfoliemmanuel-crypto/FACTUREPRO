/** N'autorise que des redirections internes (module partagé serveur/navigateur). */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  const v = raw ?? "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}
