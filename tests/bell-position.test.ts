import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBellPanelPosition } from "../src/components/notifications/bell-position";

const cases = [
  // Cloche de la barre latérale admin (desktop) : la place manque à gauche, il faut ouvrir vers la droite.
  { name: "sidebar admin 1280x800", anchor: { left: 18, top: 108, right: 58, bottom: 148 }, viewport: { width: 1280, height: 800 } },
  // Cloche d'en-tête à droite : alignement à droite du bouton.
  { name: "header droite 1440x900", anchor: { left: 1330, top: 12, right: 1370, bottom: 52 }, viewport: { width: 1440, height: 900 } },
  // Mobile étroit.
  { name: "mobile 360x640", anchor: { left: 296, top: 12, right: 336, bottom: 52 }, viewport: { width: 360, height: 640 } },
  // Barre latérale réduite.
  { name: "sidebar réduite 1024x700", anchor: { left: 36, top: 100, right: 76, bottom: 140 }, viewport: { width: 1024, height: 700 } },
  // Petite hauteur : bascule vers le haut.
  { name: "hauteur faible 1280x420", anchor: { left: 18, top: 300, right: 58, bottom: 340 }, viewport: { width: 1280, height: 420 } },
];

for (const { name, anchor, viewport } of cases) {
  describe(`panneau notifications · ${name}`, () => {
    const position = computeBellPanelPosition(anchor, viewport);

    it("reste entièrement dans l'écran", () => {
      assert.ok(position.left >= 0, `left=${position.left}`);
      assert.ok(position.top >= 0, `top=${position.top}`);
      assert.ok(position.left + position.width <= viewport.width, `right=${position.left + position.width}`);
      assert.ok(position.top + position.maxHeight <= viewport.height + 1, `bottom=${position.top + position.maxHeight}`);
    });

    it("a une largeur et une hauteur utilisables", () => {
      assert.ok(position.width >= 240, `width=${position.width}`);
      assert.ok(position.maxHeight >= 160, `maxHeight=${position.maxHeight}`);
    });

    it("chevauche horizontalement le bouton", () => {
      assert.ok(position.left <= anchor.right && position.left + position.width >= anchor.left);
    });
  });
}

describe("panneau notifications · barre latérale", () => {
  it("ouvre vers la droite quand la gauche est insuffisante", () => {
    const p = computeBellPanelPosition({ left: 18, top: 108, right: 58, bottom: 148 }, { width: 1280, height: 800 });
    assert.equal(p.left, 18);
  });

  it("s'aligne à droite d'un bouton placé à droite", () => {
    const p = computeBellPanelPosition({ left: 1330, top: 12, right: 1370, bottom: 52 }, { width: 1440, height: 900 });
    assert.equal(p.left + p.width, 1370);
  });
});
