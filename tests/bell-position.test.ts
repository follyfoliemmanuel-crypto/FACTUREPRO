import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBellPanelPosition, type BellAnchor } from "../src/components/notifications/bell-position";

const cases: { name: string; anchor: BellAnchor; viewport: { width: number; height: number } }[] = [
  // Cloche de la barre latérale admin (desktop) : la place manque à gauche, il faut ouvrir vers la droite.
  { name: "barre latérale admin 1280x800", anchor: { left: 18, top: 108, right: 58, bottom: 148 }, viewport: { width: 1280, height: 800 } },
  // Cloche d'en-tête à droite : alignement à droite du bouton.
  { name: "en-tête à droite 1440x900", anchor: { left: 1330, top: 12, right: 1370, bottom: 52 }, viewport: { width: 1440, height: 900 } },
  // Mobile étroit.
  { name: "mobile 360x640", anchor: { left: 296, top: 12, right: 336, bottom: 52 }, viewport: { width: 360, height: 640 } },
  // Cloche en bas de la barre latérale : doit s'ouvrir vers le haut, collée au bouton.
  { name: "cloche en bas 1280x800", anchor: { left: 191, top: 537, right: 231, bottom: 577 }, viewport: { width: 1280, height: 800 } },
  // Barre latérale réduite.
  { name: "barre latérale réduite 1024x700", anchor: { left: 36, top: 100, right: 76, bottom: 140 }, viewport: { width: 1024, height: 700 } },
  // Petite hauteur : bascule vers le haut.
  { name: "hauteur faible 1280x420", anchor: { left: 18, top: 300, right: 58, bottom: 340 }, viewport: { width: 1280, height: 420 } },
];

for (const { name, anchor, viewport } of cases) {
  describe(`panneau notifications · ${name}`, () => {
    const position = computeBellPanelPosition(anchor, viewport);
    const top = position.top ?? Math.max(0, viewport.height - (position.bottom ?? 0) - position.maxHeight);

    it("reste entièrement dans l'écran", () => {
      assert.ok(position.left >= 0, `left=${position.left}`);
      assert.ok(top >= 0, `top=${top}`);
      assert.ok(position.left + position.width <= viewport.width, `right=${position.left + position.width}`);
      assert.ok(top + position.maxHeight <= viewport.height + 1, `bottom=${top + position.maxHeight}`);
    });

    it("reste collé au bouton", () => {
      const margin = 8;
      if (position.bottom !== undefined) {
        assert.equal(viewport.height - position.bottom, Math.max(margin, anchor.top - margin), "collé au-dessus du bouton");
      } else {
        assert.equal(position.top, Math.min(Math.max(margin, anchor.bottom + margin), Math.max(margin, viewport.height - margin - 160)), "collé sous le bouton");
      }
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

describe("panneau notifications · cas précis", () => {
  it("ouvre vers la droite quand la gauche est insuffisante", () => {
    const p = computeBellPanelPosition({ left: 18, top: 108, right: 58, bottom: 148 }, { width: 1280, height: 800 });
    assert.equal(p.left, 18);
  });

  it("s'aligne à droite d'un bouton placé à droite", () => {
    const p = computeBellPanelPosition({ left: 1330, top: 12, right: 1370, bottom: 52 }, { width: 1440, height: 900 });
    assert.equal(p.left + p.width, 1370);
  });

  it("s'ouvre vers le haut au ras du bouton bas de la barre latérale", () => {
    const viewport = { width: 1280, height: 800 };
    const anchor = { left: 191, top: 537, right: 231, bottom: 577 };
    const p = computeBellPanelPosition(anchor, viewport);
    assert.equal(p.top, undefined);
    assert.equal(p.bottom, 800 - anchor.top + 8);
  });
});
