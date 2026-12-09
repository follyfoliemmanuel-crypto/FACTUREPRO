import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findFreeFloatingPlacement, type RectLike } from "../src/components/guide/floating-placement";

function rectFor(viewportWidth: number, viewportHeight: number, right: number, bottom: number, size = 48): RectLike {
  const left = viewportWidth - right - size;
  const top = viewportHeight - bottom - size;
  return { left, top, right: left + size, bottom: top + size };
}

function overlaps(a: RectLike, b: RectLike, margin = 0): boolean {
  return !(a.right + margin <= b.left || a.left - margin >= b.right || a.bottom + margin <= b.top || a.top - margin >= b.bottom);
}

function placementFree(viewportWidth: number, viewportHeight: number, obstacles: RectLike[], output: { right: number; bottom: number }) {
  const rect = rectFor(viewportWidth, viewportHeight, output.right, output.bottom);
  assert.ok(rect.left >= 0 && rect.top >= 0 && rect.right <= viewportWidth && rect.bottom <= viewportHeight, `${viewportWidth}x${viewportHeight}`);
  assert.ok(!obstacles.some((obstacle) => overlaps(rect, obstacle, 4)), `${viewportWidth}x${viewportHeight}`);
}

const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440];

describe("Responsive adaptatif : bouton flottant d'aide", () => {
  for (const viewportWidth of WIDTHS) {
    for (const viewportHeight of [420, 800, 1000]) {
      it(`${viewportWidth}x${viewportHeight} évite barre mobile + barre action`, () => {
        const mobile = viewportWidth < 1024;
        const obstacles: RectLike[] = [];
        if (mobile) {
          obstacles.push({ left: 0, top: viewportHeight - 68, right: viewportWidth, bottom: viewportHeight });
          obstacles.push({ left: 0, top: viewportHeight - 116, right: viewportWidth, bottom: viewportHeight - 68 });
        }
        const output = findFreeFloatingPlacement({
          viewportWidth,
          viewportHeight,
          obstacles,
          preferredBottom: mobile ? 80 : 24,
          safeBottom: 12,
          safeTop: 12,
          safeRight: 12,
          defaultRight: 16,
          margin: 10,
        });
        if (output.visible) placementFree(viewportWidth, viewportHeight, obstacles, output);
      });
    }
  }

  it("portrait / paysage sans supposition de modèle appareil", () => {
    for (const [viewportWidth, viewportHeight] of [[360, 800], [800, 360], [768, 1024], [1024, 768], [1194, 834], [834, 1194]]) {
      const output = findFreeFloatingPlacement({ viewportWidth, viewportHeight, obstacles: [], preferredBottom: 80 });
      assert.ok(output.visible);
      placementFree(viewportWidth, viewportHeight, [], output);
    }
  });

  it("évite un bouton d'action ou un composant déjà fixe en bas à droite", () => {
    const viewportWidth = 390;
    const viewportHeight = 800;
    const obstacle = { left: 250, top: 650, right: 390, bottom: 800 };
    const output = findFreeFloatingPlacement({ viewportWidth, viewportHeight, obstacles: [obstacle], preferredBottom: 80 });
    assert.ok(output.visible);
    placementFree(viewportWidth, viewportHeight, [obstacle], output);
  });

  it("si aucune place libre n'existe, rend invisible proprement (menu Aide reste disponible)", () => {
    const output = findFreeFloatingPlacement({ viewportWidth: 320, viewportHeight: 480, obstacles: [{ left: 0, top: 0, right: 320, bottom: 480 }] });
    assert.equal(output.visible, false);
  });
});
