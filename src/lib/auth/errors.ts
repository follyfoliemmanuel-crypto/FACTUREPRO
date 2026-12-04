/** Extrait code / statut HTTP d'une erreur Better Auth (APIError) sans dépendre de sa classe. */
export function authErrorInfo(e: unknown): { code: string; status: number; message: string } {
  const err = (e ?? {}) as { statusCode?: unknown; status?: unknown; body?: { code?: unknown; message?: unknown }; message?: unknown };
  const status = typeof err.statusCode === "number" ? err.statusCode : Number(err.status) || 0;
  return { code: String(err.body?.code ?? ""), status, message: String(err.body?.message ?? err.message ?? "") };
}

/** Message affiché après un échec de connexion / inscription côté navigateur (réponse de authClient). */
export function authErrorMessage(err: { status?: number; code?: string } | null | undefined, kind: "signin" | "signup" | "reset"): string {
  if (!err) return "";
  if (err.status === 429) return "Trop de tentatives. Pour votre sécurité, réessayez dans quelques minutes.";
  if (kind === "signin") return "E-mail ou mot de passe incorrect.";
  if (kind === "signup") {
    if (/PASSWORD/i.test(err.code ?? "")) return "Mot de passe refusé : 10 caractères minimum.";
    return "Inscription impossible. Ce compte existe peut-être déjà : essayez de vous connecter.";
  }
  return "Lien invalide ou expiré (valable 15 minutes). Refaites une demande.";
}
