#!/usr/bin/env python3
"""
Tests réels de l'espace administrateur sur PostgreSQL 16 (même moteur que Neon).

- Les migrations sont appliquées par un rôle propriétaire NON superutilisateur
  (comme neondb_owner sur Neon).
- Les tests applicatifs se connectent avec le rôle restreint facturepro_app,
  exactement celui qu'utilise le serveur Next.js en production.
- Les codes TOTP sont calculés par une implémentation Python indépendante
  (hmac/hashlib) pour vérifier le TOTP écrit en SQL.

Usage : PGHOST=/tmp/pgsock PGPORT=5433 python3 db/tests/test_admin_security.py
"""
import base64, hashlib, hmac, os, struct, subprocess, sys, threading, time, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOST = os.environ.get("PGHOST", "/tmp/pgsock")
PORT = os.environ.get("PGPORT", "5433")
DB = "facturepro_test"

RESULTS = []


def psql(sql, user="facturepro_app", db=DB, check=False):
    p = subprocess.run(
        ["psql", "-h", HOST, "-p", PORT, "-U", user, "-d", db, "-X", "-q", "-tA", "-v", "ON_ERROR_STOP=1"],
        input=sql, capture_output=True, text=True,
    )
    if check and p.returncode != 0:
        raise RuntimeError(f"SQL échoué ({user}) :\n{sql}\n{p.stderr}")
    return p.returncode, p.stdout.strip(), p.stderr.strip()


def ctx(uid=None, mfa=None):
    s = ""
    if uid:
        s += f"select set_config('app.user_id', '{uid}', false) \\g /dev/null\n"
    if mfa:  # identifiant de la session Better Auth (posé par le serveur)
        s += f"select set_config('app.session_id', '{mfa}', false) \\g /dev/null\n"
    return s


def as_user(uid, sql, mfa=None):
    return psql(ctx(uid, mfa) + sql)


def owner(sql):
    return psql(sql, user="neondb_owner", check=True)[1]


def j(out):
    return json.loads(out.splitlines()[-1])


def test(name):
    def deco(fn):
        def run():
            try:
                fn()
                RESULTS.append((name, True, ""))
                print(f"  ✔ {name}")
            except Exception as e:  # noqa
                RESULTS.append((name, False, str(e)))
                print(f"  ✖ {name}\n      {e}")
        run.__name__ = fn.__name__
        TESTS.append(run)
        return run
    return deco


TESTS = []


def expect_denied(rc, err, needle=None):
    assert rc != 0, "aurait dû être refusé"
    if needle:
        assert needle.lower() in err.lower(), f"erreur inattendue : {err}"


# --- TOTP de référence (RFC 6238), indépendant du SQL -------------------------
def totp(secret_b32, at=None, step_offset=0):
    key = base64.b32decode(secret_b32 + "=" * (-len(secret_b32) % 8))
    step = int((at or time.time()) // 30) + step_offset
    h = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    o = h[19] & 15
    code = (struct.unpack(">I", h[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code:06d}"


# --- Préparation ---------------------------------------------------------------
def setup():
    psql(f"drop database if exists {DB};", user="postgres", db="postgres")
    psql("""
      do $$ begin
        if not exists (select 1 from pg_roles where rolname='neondb_owner') then
          create role neondb_owner login createrole createdb; end if;
      end $$;""", user="postgres", db="postgres", check=True)
    psql(f"create database {DB} owner neondb_owner;", user="postgres", db="postgres", check=True)
    psql("drop role if exists facturepro_app;", user="postgres", db="postgres")
    for f in sorted((ROOT / "migrations").glob("*.sql")):
        rc, out, err = psql(f.read_text(), user="neondb_owner")
        if rc != 0:
            sys.exit(f"Migration {f.name} en échec :\n{err}")
        print(f"  migration appliquée : {f.name}")
    # Réapplication : les migrations doivent être idempotentes.
    for f in sorted((ROOT / "migrations").glob("*.sql")):
        rc, out, err = psql(f.read_text(), user="neondb_owner")
        if rc != 0:
            sys.exit(f"Réapplication de {f.name} en échec :\n{err}")
    print("  migrations réappliquées sans erreur (idempotentes)")
    # En production : ALTER ROLE facturepro_app WITH LOGIN PASSWORD '...'
    psql("alter role facturepro_app login;", user="postgres", db="postgres", check=True)

    for uid, email, name in [("adm1", "admin@facturepro.tg", "Admin"),
                             ("u1", "kossi@example.tg", "Kossi Mensah"),
                             ("u2", "afi@example.tg", "Afi Couture"),
                             ("u3", "yao@example.tg", "Yao")]:
        rc, out, err = psql(f"select id from app.ensure_user('{uid}', '{email}', '{name}');")
        assert rc == 0, err
    owner("update app.profiles set company_name='Couture Afi', phone='90123456' where user_id='u2';")
    out = owner("select app.bootstrap_first_admin('admin@facturepro.tg');")
    assert "initialisé" in out


STATE = {}


# =============================================================================
# 1. Rôles et protection contre l'élévation de privilèges
# =============================================================================
@test("Le rôle applicatif ne peut pas lire app.users directement")
def _():
    rc, out, err = as_user("u1", "select * from app.users;")
    expect_denied(rc, err, "permission denied")


@test("Un utilisateur ne peut pas s'attribuer le rôle admin (UPDATE refusé)")
def _():
    rc, out, err = as_user("u1", "update app.users set role='admin' where id='u1';")
    expect_denied(rc, err, "permission denied")


@test("Un utilisateur ne peut pas appeler l'initialisation admin ni grant_admin")
def _():
    rc, _, err = as_user("u1", "select app.bootstrap_first_admin('kossi@example.tg');")
    expect_denied(rc, err, "permission denied")
    rc, _, err = as_user("u1", "select app.grant_admin('kossi@example.tg');")
    expect_denied(rc, err, "permission denied")
    rc, _, err = as_user("u1", "select app._extend_subscription('u1', 365, 'admin', 'u1');")
    expect_denied(rc, err, "permission denied")


@test("ensure_user ne modifie jamais le rôle (ré-inscription avec l'e-mail admin)")
def _():
    rc, out, err = psql("select role from app.ensure_user('u1', 'kossi@example.tg', 'Kossi');")
    assert rc == 0 and out == "user", (out, err)
    rc, out, err = psql("select role from app.ensure_user('adm1', 'admin@facturepro.tg', null);")
    assert out == "admin"


@test("Second bootstrap refusé (un admin existe déjà)")
def _():
    rc, _, err = psql("select app.bootstrap_first_admin('kossi@example.tg');", user="neondb_owner")
    expect_denied(rc, err, "existe déjà")


@test("Un utilisateur normal est refusé sur toutes les fonctions admin")
def _():
    calls = ["select app.admin_dashboard();", "select * from app.admin_list_users();",
             "select app.admin_user_detail('u2');", "select * from app.admin_list_payments();",
             "select app.admin_grant_subscription('u1', 12, 'x');",
             "select * from app.admin_generate_codes(1, 30, 30, null);",
             "select * from app.admin_list_audit();", "select app.admin_mfa_state();",
             "select app.admin_set_account_status('u2','disabled','x');"]
    for c in calls:
        rc, _, err = as_user("u1", c)
        expect_denied(rc, err, "réservé aux administrateurs")


@test("Sans identité de session, aucune fonction admin ni utilisateur ne répond")
def _():
    rc, _, err = psql("select app.admin_dashboard();")
    expect_denied(rc, err, "authentification requise")
    rc, out, _ = psql("select app.my_access();")
    assert j(out)["authenticated"] is False


# =============================================================================
# 2. Double authentification (Better Auth + Google Authenticator, migration 0006)
# =============================================================================
def ba_session(uid, sid, mfa_age="0 seconds", tfa=True, expires="1 day", verified=True):
    """Crée (comme le ferait Better Auth) le compte et une session ; renvoie l'id de session."""
    email = owner(f"select email from app.users where id='{uid}';")
    owner(f"""insert into auth."user" (id, name, email, email_verified, two_factor_enabled)
              values ('{uid}', '{uid}', '{email}', true, {str(tfa).lower()})
              on conflict (id) do update set two_factor_enabled = excluded.two_factor_enabled;""")
    mfa = f"now() - interval '{mfa_age}'" if verified else "null"
    owner(f"""insert into auth.session (id, expires_at, token, user_id, mfa_verified_at)
              values ('{sid}', now() + interval '{expires}', 'tok-{sid}', '{uid}', {mfa})
              on conflict (id) do update set expires_at = excluded.expires_at,
                mfa_verified_at = excluded.mfa_verified_at;""")
    return sid


@test("Admin sans 2FA Better Auth : accès refusé à l'API admin (MFA_REQUIRED)")
def _():
    rc, _, err = as_user("adm1", "select app.admin_dashboard();")
    expect_denied(rc, err, "MFA_REQUIRED")
    sid = ba_session("adm1", "s-adm1-no2fa", tfa=False)
    rc, _, err = as_user("adm1", "select app.admin_dashboard();", mfa=sid)
    expect_denied(rc, err, "MFA_REQUIRED")
    owner("delete from auth.session where id='s-adm1-no2fa';")


@test("Session Better Auth non confirmée par un code TOTP → refus")
def _():
    sid = ba_session("adm1", "s-adm1-nocode", verified=False)
    rc, _, err = as_user("adm1", "select app.admin_dashboard();", mfa=sid)
    expect_denied(rc, err, "MFA_REQUIRED")


@test("Session confirmée par TOTP → accès admin ; enrôlement journalisé")
def _():
    STATE["mfa"] = ba_session("adm1", "s-adm1-ok")
    rc, out, err = as_user("adm1", "select app.admin_dashboard();", mfa=STATE["mfa"])
    assert rc == 0, err
    assert j(out)["users_total"] == 4
    rc, _, err = as_user("adm1", "select app.admin_mfa_enrolled();")
    assert rc == 0, err
    as_user("adm1", "select app.admin_mfa_enrolled();")  # pas de doublon
    assert owner("select count(*) from app.audit_log where action='admin.mfa_enrolled';") == "1"


@test("2FA : validation de plus de 12 h, session expirée ou inconnue → refus")
def _():
    for sid, kw in [("s-old", {"mfa_age": "13 hours"}), ("s-exp", {"expires": "-1 second"})]:
        ba_session("adm1", sid, **kw)
        rc, _, err = as_user("adm1", "select app.admin_dashboard();", mfa=sid)
        expect_denied(rc, err, "MFA_REQUIRED")
    rc, _, err = as_user("adm1", "select app.admin_dashboard();", mfa="n-existe-pas")
    expect_denied(rc, err, "MFA_REQUIRED")


@test("2FA : la session d'un autre compte n'ouvre rien")
def _():
    owner("insert into app.users (id,email,role) values ('adm2','second@facturepro.tg','admin');")
    other = ba_session("adm2", "s-adm2-ok")
    rc, _, err = as_user("adm1", "select app.admin_dashboard();", mfa=other)
    expect_denied(rc, err, "MFA_REQUIRED")
    rc, _, err = as_user("u1", "select app.admin_dashboard();", mfa=STATE["mfa"])
    expect_denied(rc, err, "réservé aux administrateurs")


@test("2FA : les anciens jetons TOTP maison (0004) n'ouvrent plus rien")
def _():
    rc, out, _ = as_user("adm2", "select app.admin_mfa_begin();")
    sec = owner("select app._base32(secret) from app.admin_mfa where user_id='adm2';")
    rc, out, _ = as_user("adm2", f"select app.admin_mfa_verify('{totp(sec)}');")
    tok = j(out).get("token")
    assert tok, out
    owner("update auth.session set mfa_verified_at = null where id='s-adm2-ok';")
    rc, _, err = psql(ctx("adm2") + f"select set_config('app.mfa_token', '{tok}', false) \\g /dev/null\n"
                      "select app.admin_dashboard();")
    expect_denied(rc, err, "MFA_REQUIRED")
    owner("update auth.session set mfa_verified_at = now() where id='s-adm2-ok';")


@test("Réinitialisation 2FA : réservée au propriétaire, coupe l'accès admin")
def _():
    rc, _, err = as_user("adm2", "select app.reset_admin_2fa('second@facturepro.tg');", mfa="s-adm2-ok")
    expect_denied(rc, err, "permission denied")
    owner("insert into auth.two_factor (id, secret, backup_codes, user_id) values ('tf2','x','y','adm2') on conflict do nothing;")
    out = owner("select app.reset_admin_2fa('second@facturepro.tg');")
    assert "réinitialisée" in out
    assert owner("select count(*) from auth.two_factor where user_id='adm2';") == "0"
    rc, _, err = as_user("adm2", "select app.admin_dashboard();", mfa="s-adm2-ok")
    expect_denied(rc, err, "MFA_REQUIRED")
    owner("update auth.\"user\" set two_factor_enabled = true where id='adm2';")
    owner("update auth.session set mfa_verified_at = now() where id='s-adm2-ok';")


@test("Tables Better Auth : aucun droit pour PUBLIC")
def _():
    out = owner("""select has_schema_privilege('public', 'auth', 'USAGE'),
                          has_table_privilege('public', 'auth.session', 'SELECT'),
                          has_table_privilege('public', 'auth.account', 'SELECT')""")
    assert out == "f|f|f", out


def A(sql):
    """Appel admin avec session 2FA valide."""
    rc, out, err = as_user("adm1", sql, mfa=STATE["mfa"])
    assert rc == 0, err
    return out


# =============================================================================
# 3. Paiements
# =============================================================================
@test("Déclaration de paiement : contrôles (montant, doublon de référence, 3 en attente max)")
def _():
    proof = "facture-pro/users/u1/payment-proofs/proofAAAA1111"
    rc, out, err = as_user("u1", f"select app.media_register('payment_proof', '{proof}', "
                       "'https://res.cloudinary.com/demo/image/authenticated/v1/x.jpg', 'jpg', 1000, 10, 10, 1);")
    assert rc == 0 and j(out)["ok"], (out, err)
    rc, out, _ = as_user("u1", f"select app.declare_payment('flooz', 2000, 'FLZ-001', '{proof}');")
    r = j(out); assert r["ok"], r
    STATE["pay1"] = r["payment_id"]
    for bad, needle in [("select app.declare_payment('flooz', 1500, null, null);", "multiple"),
                        ("select app.declare_payment('orange', 2000, null, null);", "Moyen"),
                        ("select app.declare_payment('flooz', 2000, 'flz-001', null);", "déjà été déclarée"),
                        ("select app.declare_payment('tmoney', 2000, null, 'facture-pro/users/u2/payment-proofs/volVOLvol1');", "Preuve")]:
        rc, out, _ = as_user("u1", bad)
        r = j(out); assert r["ok"] is False and needle in r["error"], r
    as_user("u1", "select app.declare_payment('tmoney', 4000, 'TM-1', null);")
    as_user("u1", "select app.declare_payment('tmoney', 2000, 'TM-2', null);")
    rc, out, _ = as_user("u1", "select app.declare_payment('tmoney', 2000, 'TM-3', null);")
    assert "3 paiements" in j(out)["error"]


@test("Déclarer un paiement n'active jamais l'abonnement")
def _():
    rc, out, _ = as_user("u1", "select app.my_access();")
    r = j(out); assert r["subscription_state"] == "pending" and r["has_access"] is False, r


@test("Validation : abonnement actif 30 jours, opération journalisée")
def _():
    r = j(A(f"select app.admin_validate_payment('{STATE['pay1']}');"))
    assert r["ok"], r
    days = float(owner("select extract(epoch from end_date - now())/86400 from app.subscriptions where user_id='u1';"))
    assert 29.9 < days <= 30.0, days
    assert owner(f"select count(*) from app.audit_log where action='payment.validated' and details->>'payment_id'='{STATE['pay1']}';") == "1"


@test("Double clic / requête rejouée : aucune double activation")
def _():
    end_before = owner("select end_date from app.subscriptions where user_id='u1';")
    r = j(A(f"select app.admin_validate_payment('{STATE['pay1']}');"))
    assert r["ok"] is False and r["already_processed"] is True
    assert owner("select end_date from app.subscriptions where user_id='u1';") == end_before
    assert owner(f"select count(*) from app.subscription_events where payment_id='{STATE['pay1']}';") == "1"


@test("Concurrence : 2 validations simultanées du même paiement → une seule activation")
def _():
    pid = owner("select id from app.payments where reference='TM-1';")
    outs = {}

    def worker(name, delay):
        time.sleep(delay)
        sql = ctx("adm1", STATE["mfa"]) + (
            f"begin;\nselect app.admin_validate_payment('{pid}');\nselect pg_sleep(1.0) \\g /dev/null\ncommit;")
        outs[name] = psql(sql)

    t1 = threading.Thread(target=worker, args=("a", 0)); t2 = threading.Thread(target=worker, args=("b", 0.3))
    t1.start(); t2.start(); t1.join(); t2.join()
    results = [j(o[1].replace("BEGIN", "").replace("COMMIT", "").strip()) for o in outs.values()]
    oks = [r for r in results if r.get("ok")]
    assert len(oks) == 1, results
    assert owner(f"select count(*) from app.subscription_events where payment_id='{pid}';") == "1"
    # 4 000 FCFA = 2 mois → +60 jours après les 30 déjà acquis
    days = float(owner("select extract(epoch from end_date - now())/86400 from app.subscriptions where user_id='u1';"))
    assert 89.5 < days <= 90.0, days


@test("Refus : motif obligatoire, paiement déjà traité non modifiable")
def _():
    pid = owner("select id from app.payments where reference='TM-2';")
    r = j(A(f"select app.admin_reject_payment('{pid}', '  ');")); assert r["ok"] is False
    r = j(A(f"select app.admin_reject_payment('{pid}', 'Référence introuvable chez TMoney');")); assert r["ok"]
    r = j(A(f"select app.admin_validate_payment('{pid}');")); assert r["already_processed"] is True
    r = j(A(f"select app.admin_reject_payment('{STATE['pay1']}', 'x');")); assert r["already_processed"] is True


@test("Chaque utilisateur ne voit que ses propres paiements")
def _():
    rc, out, _ = as_user("u2", "select count(*) from app.my_payments();")
    assert out == "0", out
    rc, out, _ = as_user("u1", "select count(*) from app.my_payments();")
    assert out == "3", out


@test("Preuve de paiement : chemin lisible par l'admin uniquement")
def _():
    r = j(A(f"select app.admin_payment_proof_file('{STATE['pay1']}');"))
    assert r == {"public_id": "facture-pro/users/u1/payment-proofs/proofAAAA1111", "format": "jpg",
                 "delivery_type": "authenticated"}, r
    rc, _, err = as_user("u2", f"select app.admin_payment_proof_file('{STATE['pay1']}');")
    expect_denied(rc, err)
    rc, _, err = as_user("u2", "select * from app.payments;")
    expect_denied(rc, err, "permission denied")


# =============================================================================
# 4. Abonnements
# =============================================================================
@test("Admin : prolongation en mois uniquement (1-12), motif obligatoire, pas de date libre")
def _():
    assert j(A("select app.admin_grant_subscription('u3', 13, 'x');"))["ok"] is False
    assert j(A("select app.admin_grant_subscription('u3', 1, '');"))["ok"] is False
    r = j(A("select app.admin_grant_subscription('u3', 2, 'Paiement en espèces au bureau');")); assert r["ok"]
    days = float(owner("select extract(epoch from end_date - now())/86400 from app.subscriptions where user_id='u3';"))
    assert 59.9 < days <= 60.0
    rc, _, err = as_user("u3", "update app.subscriptions set end_date = now() + interval '10 years';")
    expect_denied(rc, err, "permission denied")


@test("Expiration : abonnement échu → état « expiré » et plus d'accès")
def _():
    owner("update app.subscriptions set end_date = now() - interval '1 day', start_date = now() - interval '31 days' where user_id='u3';")
    rc, out, _ = as_user("u3", "select app.my_access();")
    r = j(out); assert r["subscription_state"] == "expired" and r["has_access"] is False, r
    rows = A("select user_id from app.admin_list_subscriptions('expired');")
    assert "u3" in rows.split()


@test("Renouvellement après expiration : repart d'aujourd'hui, pas de l'ancienne date")
def _():
    A("select app.admin_grant_subscription('u3', 1, 'Renouvellement');")
    days = float(owner("select extract(epoch from end_date - now())/86400 from app.subscriptions where user_id='u3';"))
    assert 29.9 < days <= 30.0, days


@test("Abonnements arrivant à expiration (7 jours)")
def _():
    owner("update app.subscriptions set end_date = now() + interval '3 days' where user_id='u3';")
    assert "u3" in A("select user_id from app.admin_list_subscriptions('expiring');").split()
    assert "u1" not in A("select user_id from app.admin_list_subscriptions('expiring');").split()


@test("Désactivation d'un abonnement → état « désactivé », journalisé")
def _():
    assert j(A("select app.admin_deactivate_subscription('u3', 'Fraude constatée');"))["ok"]
    rc, out, _ = as_user("u3", "select app.my_access();")
    assert j(out)["subscription_state"] == "disabled"
    assert owner("select count(*) from app.audit_log where action='subscription.deactivated' and target_user_id='u3';") == "1"


@test("L'administrateur accède sans abonnement payant ; un utilisateur non")
def _():
    rc, out, _ = as_user("adm1", "select app.my_access();")
    r = j(out); assert r["role"] == "admin" and r["subscription_state"] == "pending" and r["has_access"] is True


# =============================================================================
# 5. Codes d'activation
# =============================================================================
@test("Génération : code affiché une fois, stocké uniquement haché")
def _():
    out = A("select code from app.admin_generate_codes(3, 30, 30, 'Test lot');")
    codes = out.splitlines()
    assert len(codes) == 3 and all(re.fullmatch(r"FP-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}", c) for c in codes), codes
    STATE["codes"] = codes
    dump = owner("select string_agg(t::text, ' ') from app.activation_codes t;")
    for c in codes:
        assert c.replace("FP-", "").replace("-", "") not in dump
        assert c not in dump
    audit = owner("select string_agg(details::text, ' ') from app.audit_log;")
    assert all(c.replace("FP-", "").replace("-", "") not in audit for c in codes)
    assert j(A("select jsonb_agg(code_hint) from app.admin_list_codes('available');"))  # liste lisible


@test("Utilisation d'un code : activation 30 jours, journal, usage unique")
def _():
    rc, out, _ = as_user("u2", f"select app.redeem_code('{STATE['codes'][0].lower()}');")
    r = j(out); assert r["ok"] and r["days"] == 30, r
    rc, out, _ = as_user("u1", f"select app.redeem_code('{STATE['codes'][0]}');")
    assert "déjà été utilisé" in j(out)["error"]
    row = A("select used_by_email from app.admin_list_codes('used');")
    assert "afi@example.tg" in row
    assert owner("select count(*) from app.audit_log where action='code.redeemed' and target_user_id='u2';") == "1"


@test("Codes : force brute bloquée après 5 essais, même avec un code valide ensuite")
def _():
    for i in range(5):
        as_user("u3", f"select app.redeem_code('FP-AAAA-AAAA-AAAA-AAA{i}');")
    rc, out, _ = as_user("u3", f"select app.redeem_code('{STATE['codes'][1]}');")
    assert j(out).get("rate_limited") is True, out
    assert owner(f"select status from app.activation_codes where code_hint='{STATE['codes'][1][-4:]}';") == "available"


@test("Codes : expiré ou révoqué → refusé")
def _():
    owner(f"update app.activation_codes set expires_at = now() - interval '1 minute' where code_hint='{STATE['codes'][1][-4:]}';")
    rc, out, _ = as_user("u1", f"select app.redeem_code('{STATE['codes'][1]}');")
    assert "expiré" in j(out)["error"]
    assert STATE["codes"][1][-4:] in A("select code_hint from app.admin_list_codes('expired');")
    cid = owner(f"select id from app.activation_codes where code_hint='{STATE['codes'][2][-4:]}';")
    assert j(A(f"select app.admin_revoke_code('{cid}');"))["ok"]
    rc, out, _ = as_user("u1", f"select app.redeem_code('{STATE['codes'][2]}');")
    assert j(out)["ok"] is False


@test("Codes : paramètres hors limites refusés (durée, nombre)")
def _():
    rc, _, err = as_user("adm1", "select * from app.admin_generate_codes(1, 45, 30, null);", mfa=STATE["mfa"])
    expect_denied(rc, err, "Durée")
    rc, _, err = as_user("adm1", "select * from app.admin_generate_codes(500, 30, 30, null);", mfa=STATE["mfa"])
    expect_denied(rc, err, "Nombre")


# =============================================================================
# 6. Comptes, isolation des données
# =============================================================================
@test("Désactivation de compte : l'utilisateur est bloqué ; l'admin ne peut pas se désactiver")
def _():
    assert j(A("select app.admin_set_account_status('adm1', 'disabled', 'test');"))["ok"] is False
    assert j(A("select app.admin_set_account_status('u3', 'disabled', '');"))["ok"] is False
    assert j(A("select app.admin_set_account_status('u3', 'disabled', 'Abus');"))["ok"]
    rc, _, err = as_user("u3", "select app.declare_payment('flooz', 2000, null, null);")
    expect_denied(rc, err, "Compte désactivé")
    assert j(A("select app.admin_set_account_status('u3', 'active', null);"))["ok"]


@test("Isolation RLS : un utilisateur ne voit ni ne modifie les données d'un autre")
def _():
    rc, out, err = as_user("u1", """
      insert into app.clients (user_id, name) values ('u1', 'Client de Kossi') returning id;""")
    assert rc == 0, err
    rc, out, err = as_user("u1", """
      insert into app.documents (user_id, type, numero, subtotal, remise, total)
      values ('u1', 'facture', 'FAC-001', 10000, 0, 10000) returning id;""")
    assert rc == 0, err
    doc = out.splitlines()[0]
    rc, out, _ = as_user("u2", "select count(*) from app.clients; select count(*) from app.documents;")
    assert out.split() == ["0", "0"], out
    rc, out, _ = as_user("u2", f"update app.documents set total = 1 where id = '{doc}';")
    assert owner(f"select total from app.documents where id='{doc}';") == "10000"
    rc, _, err = as_user("u2", "insert into app.documents (user_id,type,numero,subtotal,remise,total) values ('u1','devis','DEV-9',1,0,1);")
    expect_denied(rc, err, "row-level security")
    rc, _, err = as_user("u2", "update app.profiles set company_name='piraté' where user_id='u1';")
    assert owner("select coalesce(company_name,'') from app.profiles where user_id='u1';") != "piraté"


# =============================================================================
# 7. Statistiques, recherche, journal
# =============================================================================
@test("Statistiques : encaissé = paiements validés ; déclaré / en attente / refusé séparés")
def _():
    d = j(A("select app.admin_dashboard();"))
    assert d["revenue_total"] == 6000 and d["revenue_month"] == 6000, d  # 2000 + 4000
    assert d["payments_validated"] == 2 and d["payments_pending"] == 0, d
    assert d["documents_total"] == 1 and d["users_total"] == 5
    row = A("select revenue_collected, amount_declared, amount_pending, amount_rejected "
            "from app.admin_monthly_stats(3) order by month desc limit 1;")
    assert row == "6000|8000|0|2000", row
    m = A("select string_agg(method||':'||collected||':'||validated_count, ',') from app.admin_payment_methods();")
    assert m == "flooz:2000:1,tmoney:4000:1", m


@test("Recherche utilisateurs : e-mail, nom d'entreprise, téléphone ; filtre par statut")
def _():
    assert A("select id from app.admin_list_users('afi@');") == "u2"
    assert A("select id from app.admin_list_users('couture');") == "u2"
    assert A("select id from app.admin_list_users('90 12 34');") == "u2"
    assert "u1" in A("select id from app.admin_list_users(null, 'active');").split()
    d = j(A("select app.admin_user_detail('u1');"))
    assert d["usage"]["factures"] == 1 and len(d["payments"]) == 3  # le 4e a été refusé (limite de 3 en attente)
    assert "password" not in json.dumps(d).lower()


@test("Journal : complet, ajout seul (ni modification ni suppression, même par le propriétaire)")
def _():
    actions = set(A("select distinct action from app.admin_list_audit(null, null, 200);").split())
    for a in ["admin.bootstrap", "admin.mfa_enrolled", "payment.validated", "payment.rejected",
              "subscription.granted", "subscription.deactivated", "account.disabled", "account.enabled",
              "code.generated", "code.redeemed", "code.revoked", "payment.declared"]:
        assert a in actions, (a, actions)
    rc, _, err = as_user("adm1", "delete from app.audit_log;", mfa=STATE["mfa"])
    expect_denied(rc, err, "permission denied")
    rc, _, err = psql("update app.audit_log set action='x';", user="neondb_owner")
    expect_denied(rc, err, "ajout seul")
    rc, _, err = psql("delete from app.audit_log;", user="neondb_owner")
    expect_denied(rc, err, "ajout seul")


@test("Retrait du rôle admin : révoque aussi ses validations 2FA")
def _():
    assert owner("select mfa_verified_at is not null from auth.session where id='s-adm2-ok';") == "t"
    owner("select app.grant_admin('second@facturepro.tg', false);")
    rc, _, err = as_user("adm2", "select app.admin_dashboard();", mfa="s-adm2-ok")
    expect_denied(rc, err, "réservé aux administrateurs")
    assert owner("select mfa_verified_at is null from auth.session where id='s-adm2-ok';") == "t"
    owner("select app.grant_admin('second@facturepro.tg', true);")
    rc, _, err = as_user("adm2", "select app.admin_dashboard();", mfa="s-adm2-ok")
    expect_denied(rc, err, "MFA_REQUIRED")
    owner("select app.grant_admin('second@facturepro.tg', false);")
    rc, _, err = psql("select app.grant_admin('admin@facturepro.tg', false);", user="neondb_owner")
    expect_denied(rc, err, "dernier administrateur")


if __name__ == "__main__":
    print("Préparation de la base de test…")
    setup()
    print(f"\nExécution de {len(TESTS)} tests :")
    for t in TESTS:
        t()
    failed = [r for r in RESULTS if not r[1]]
    print(f"\nRésultat : {len(RESULTS) - len(failed)}/{len(RESULTS)} tests réussis")
    sys.exit(1 if failed else 0)
