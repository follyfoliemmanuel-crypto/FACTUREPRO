import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  isNotificationAllowed,
  notificationCategory,
  type NotificationPreferences,
} from "../src/lib/data/notifications";
import { isValidPushEndpoint } from "../src/lib/push";

const prefs = (overrides: Partial<NotificationPreferences> = {}): NotificationPreferences => ({
  ...DEFAULT_NOTIFICATION_PREFERENCES,
  ...overrides,
});

describe("Notifications : catégories et préférences", () => {
  it("chaque type est rattaché à la bonne catégorie", () => {
    assert.equal(notificationCategory("payment_declared"), "payments");
    assert.equal(notificationCategory("payment_approved"), "payments");
    assert.equal(notificationCategory("activation_code"), "activations");
    assert.equal(notificationCategory("code_redeemed"), "activations");
    assert.equal(notificationCategory("subscription_expiring"), "subscription");
    assert.equal(notificationCategory("security_alert"), "security");
    assert.equal(notificationCategory("login_new_device"), "security");
    assert.equal(notificationCategory("mfa_disabled"), "security");
  });

  it("un type inconnu n'est jamais bloqué par une préférence", () => {
    assert.equal(notificationCategory("autre_evenement"), null);
    assert.equal(
      isNotificationAllowed(prefs({ payments: false, activations: false, subscription: false, security: false }), "autre_evenement"),
      true,
    );
  });

  it("désactiver une catégorie bloque uniquement cette catégorie", () => {
    const p = prefs({ payments: false });
    assert.equal(isNotificationAllowed(p, "payment_approved"), false);
    assert.equal(isNotificationAllowed(p, "activation_code"), true);
    assert.equal(isNotificationAllowed(p, "subscription_expiring"), true);
    assert.equal(isNotificationAllowed(p, "security_alert"), true);
  });

  it("les préférences par défaut autorisent toutes les catégories", () => {
    for (const type of ["payment_declared", "activation_code", "subscription_expiring", "security_alert"]) {
      assert.equal(isNotificationAllowed(DEFAULT_NOTIFICATION_PREFERENCES, type), true);
    }
  });
});

describe("Web Push : validation des abonnements", () => {
  it("accepte un endpoint HTTPS réaliste", () => {
    assert.equal(
      isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz:APA91bF-exemple"),
      true,
    );
    assert.equal(isValidPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/exemple-de-jeton"), true);
  });

  it("refuse les endpoints non HTTPS, trop courts ou contenant des espaces", () => {
    assert.equal(isValidPushEndpoint("http://fcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz"), false);
    assert.equal(isValidPushEndpoint("https://court"), false);
    assert.equal(isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc def ghijklmnopqrstuvwxyz"), false);
    assert.equal(isValidPushEndpoint("javascript:alert(1)"), false);
    assert.equal(isValidPushEndpoint(`https://exemple.test/${"a".repeat(2100)}`), false);
  });
});
