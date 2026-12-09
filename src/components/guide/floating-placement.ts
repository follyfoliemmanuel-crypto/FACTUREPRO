export type FloatingPlacement = { right: number; bottom: number; visible: boolean };
export type RectLike = { left: number; top: number; right: number; bottom: number };

function clamp(value: number, min: number, max: number): number {
  return max < min ? min : Math.max(min, Math.min(value, max));
}

function overlaps(a: RectLike, b: RectLike, margin = 0): boolean {
  return !(a.right + margin <= b.left || a.left - margin >= b.right || a.bottom + margin <= b.top || a.top - margin >= b.bottom);
}

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values.map((value) => Math.round(value)))].sort((a, b) => a - b);
}

/**
 * Recherche une place réellement libre pour un bouton carré `size`.
 * Les coordonnées `right` / `bottom` sont en pixels depuis les bords de la fenêtre.
 */
export function findFreeFloatingPlacement({
  viewportWidth,
  viewportHeight,
  obstacles,
  size = 48,
  margin = 12,
  safeTop = 12,
  safeRight = 12,
  safeBottom = 12,
  defaultRight = 16,
  preferredBottom,
}: {
  viewportWidth: number;
  viewportHeight: number;
  obstacles: RectLike[];
  size?: number;
  margin?: number;
  safeTop?: number;
  safeRight?: number;
  safeBottom?: number;
  defaultRight?: number;
  preferredBottom?: number;
}): FloatingPlacement {
  if (viewportWidth <= 0 || viewportHeight <= 0) return { right: defaultRight, bottom: preferredBottom ?? 80, visible: true };

  const maxBottom = viewportHeight - safeTop - size;
  const maxRight = viewportWidth - safeRight - size;
  if (maxBottom < safeBottom || maxRight < safeRight) return { right: defaultRight, bottom: safeBottom, visible: false };

  const initialBottom = preferredBottom ?? (viewportWidth < 1024 ? 80 : 24);
  const preferred = clamp(initialBottom, safeBottom, maxBottom);
  const rightStart = clamp(defaultRight, safeRight, maxRight);

  const candidateRect = (right: number, bottom: number): RectLike => {
    const left = viewportWidth - right - size;
    const top = viewportHeight - bottom - size;
    return { left, top, right: left + size, bottom: top + size };
  };
  const free = (right: number, bottom: number) => !obstacles.some((obstacle) => overlaps(candidateRect(right, bottom), obstacle, margin));

  // Première passe : conserver la colonne droite, chercher une hauteur libre.
  const bottomCandidates = uniqueSorted([
    preferred,
    ...Array.from({ length: Math.floor((maxBottom - safeBottom) / 8) + 1 }, (_, i) => safeBottom + i * 8),
    safeBottom,
    maxBottom,
  ]).filter((value) => value >= safeBottom && value <= maxBottom);
  for (const bottom of [preferred, ...bottomCandidates]) {
    if (free(rightStart, bottom)) return { right: rightStart, bottom, visible: true };
  }

  // Deuxième passe : chercher à droite / à gauche sans jamais sortir de l'écran.
  const rightCandidates = uniqueSorted([
    rightStart,
    ...Array.from({ length: Math.floor((maxRight - safeRight) / 8) + 1 }, (_, i) => safeRight + i * 8),
    safeRight,
    maxRight,
  ]).filter((value) => value >= safeRight && value <= maxRight);
  for (const right of rightCandidates) {
    for (const bottom of bottomCandidates) {
      if (free(right, bottom)) return { right, bottom, visible: true };
    }
  }

  return { right: defaultRight, bottom: preferred, visible: false };
}
