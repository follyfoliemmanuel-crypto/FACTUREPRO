"use client";
import * as React from "react";
import { authClient } from "@/lib/auth/client";

/** Pas plus d'un appel toutes les 30 minutes par onglet (Better Auth ne prolonge qu'une fois par jour). */
const MIN_INTERVAL_MS = 30 * 60 * 1000;
let lastCall = 0;

/**
 * Prolonge la session pendant que l'utilisateur se sert de l'application.
 *
 * Appelle GET /api/auth/get-session (Better Auth) à l'ouverture de l'espace et
 * quand l'onglet redevient visible. Quand la session a plus d'un jour, Better
 * Auth la prolonge de 30 jours en base ET renvoie un nouveau cookie : c'est le
 * seul endroit où le cookie peut être réécrit (un composant serveur ne le peut
 * pas). Aucun jeton n'est lu ni stocké ici : le cookie reste HttpOnly.
 *
 * Une erreur réseau est ignorée : elle ne déconnecte jamais l'utilisateur.
 */
export function SessionKeepAlive() {
  React.useEffect(() => {
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastCall < MIN_INTERVAL_MS) return;
      lastCall = now;
      authClient.getSession().catch(() => undefined);
    };
    ping();
    document.addEventListener("visibilitychange", ping);
    return () => document.removeEventListener("visibilitychange", ping);
  }, []);
  return null;
}
