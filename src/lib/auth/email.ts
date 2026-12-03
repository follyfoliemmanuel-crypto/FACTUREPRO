import "server-only";

/**
 * Envoi de l'e-mail « mot de passe oublié » via l'API HTTP de Resend
 * (intégration Vercel Marketplace, offre gratuite suffisante). Optionnel :
 * sans RESEND_API_KEY + EMAIL_FROM, la réinitialisation par e-mail est
 * désactivée et l'interface le dit clairement (rien n'est simulé).
 */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function sendPasswordResetEmail(to: string, url: string): Promise<void> {
  if (!emailConfigured()) throw new Error("Envoi d'e-mails non configuré");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: "FACTURE PRO — réinitialiser votre mot de passe",
      text: `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 15 minutes) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\nFACTURE PRO`,
      html: `<p>Bonjour,</p><p>Pour choisir un nouveau mot de passe, ouvrez ce lien (valable 15 minutes) :</p><p><a href="${escapeHtml(url)}">Réinitialiser mon mot de passe</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p><p>FACTURE PRO</p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend a refusé l'envoi (HTTP ${res.status})`);
}
