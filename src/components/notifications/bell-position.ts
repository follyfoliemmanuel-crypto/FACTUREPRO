export type BellAnchor = { left: number; top: number; right: number; bottom: number };
export type BellPanelPosition = { left: number; width: number; maxHeight: number; top?: number; bottom?: number };

/**
 * Positionne le panneau de notifications dans la fenêtre visible.
 * - Horizontalement : aligné à droite du bouton si la place existe (en-tête),
 *   sinon à sa gauche (barre latérale), sinon borné à l'écran.
 * - Verticalement : collé au bouton (dessous ou dessus), avec bascule si un côté manque de place.
 */
export function computeBellPanelPosition(
  anchor: BellAnchor,
  viewport: { width: number; height: number },
  options: { placement?: "down" | "up"; margin?: number; maxWidth?: number } = {},
): BellPanelPosition {
  const { placement = "down", margin = 8, maxWidth = 390 } = options;
  const vw = Math.max(0, viewport.width);
  const vh = Math.max(0, viewport.height);
  const width = Math.min(maxWidth, Math.max(0, vw - margin * 2));

  const spaceLeft = anchor.right - margin;
  const spaceRight = vw - anchor.left - margin;
  let left: number;
  if (spaceLeft >= width) left = anchor.right - width;
  else if (spaceRight >= width) left = anchor.left;
  else left = Math.min(Math.max(margin, anchor.left), Math.max(margin, vw - width - margin));

  const below = vh - anchor.bottom - margin * 2;
  const above = anchor.top - margin * 2;
  let up = placement === "up";
  if (up && above < 240 && below > above) up = false;
  if (!up && below < 240 && above > below) up = true;

  const maxHeight = Math.max(160, Math.min(Math.min(vh * 0.72, 640), up ? above : below));

  return up
    ? { left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), bottom: Math.round(Math.max(margin, vh - anchor.top + margin)) }
    : { left: Math.round(left), width: Math.round(width), maxHeight: Math.round(maxHeight), top: Math.round(Math.min(Math.max(margin, anchor.bottom + margin), Math.max(margin, vh - margin - 160))) };
}
