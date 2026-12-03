#!/usr/bin/env python3
"""
Tests réels de la migration 0005 (fichiers Cloudinary + surveillance des connexions)
sur PostgreSQL 16, avec le rôle restreint facturepro_app utilisé en production.
Réutilise la préparation et la session admin 2FA de test_admin_security.py.

Usage : PGHOST=/tmp/pgsock PGPORT=5433 python3 db/tests/test_media_auth_security.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import test_admin_security as base  # noqa: E402

psql, owner, as_user, j, expect_denied = base.psql, base.owner, base.as_user, base.j, base.expect_denied
TESTS, RESULTS = [], []


def test(name):
    def deco(fn):
        def run():
            try:
                fn()
                RESULTS.append((name, True))
                print(f"  ✔ {name}")
            except Exception as e:  # noqa
                RESULTS.append((name, False))
                print(f"  ✖ {name}\n      {e}")
        TESTS.append(run)
        return run
    return deco


def A(sql):
    return base.A(sql)


URL = "https://res.cloudinary.com/demo/image/upload/v1/x.png"


def reg(user, kind, pid, fmt="png"):
    return as_user(user, f"select app.media_register('{kind}', '{pid}', '{URL}', '{fmt}', 1000, 100, 100, 1);")


def record(email, reason="invalid_password", ip="192.0.2.10", details="{}"):
    em = "null" if email is None else f"'{email}'"
    return psql(f"select app.auth_record('login_failure', 'failure', '{reason}', 'password', {em}, '{ip}', "
                f"'Mozilla/5.0 (Linux; Android 14)', 'Chrome', 'Android', 'mobile', null, '{details}'::jsonb);")


def check(email, ip="192.0.2.10"):
    rc, out, err = psql(f"select app.auth_check('{email}', '{ip}');")
    assert rc == 0, err
    return j(out)


# =============================================================================
# FICHIERS CLOUDINARY
# =============================================================================
@test("Logo : enregistrement dans le dossier de l'utilisateur, référence mise à jour")
def _():
    rc, out, err = reg("u2", "logo", "facture-pro/users/u2/logos/logoAAAA1111")
    assert rc == 0 and j(out)["ok"] and j(out)["to_delete"] == [], (out, err)
    assert owner("select logo_pathname from app.profiles where user_id='u2';") == "facture-pro/users/u2/logos/logoAAAA1111"


@test("Remplacement : l'ancien logo est renvoyé pour suppression APRÈS mise à jour, un seul logo actif")
def _():
    rc, out, _ = reg("u2", "logo", "facture-pro/users/u2/logos/logoBBBB2222")
    r = j(out)
    assert r["ok"] and r["to_delete"] == ["facture-pro/users/u2/logos/logoAAAA1111"], r
    assert owner("select count(*) from app.media_files where user_id='u2' and kind='logo' and status='active';") == "1"
    assert owner("select logo_pathname from app.profiles where user_id='u2';").endswith("logoBBBB2222")
    assert owner("select status from app.media_files where public_id like '%logoAAAA1111';") == "delete_pending"


@test("Un fichier actif n'est jamais supprimé ; l'ancien l'est après confirmation")
def _():
    rc, out, _ = psql("select app.media_mark_deleted('facture-pro/users/u2/logos/logoBBBB2222');")
    assert out == "f", out
    rc, out, _ = psql("select app.media_mark_deleted('facture-pro/users/u2/logos/logoAAAA1111');")
    assert out == "t", out


@test("Impossible d'enregistrer un fichier dans le dossier d'un autre utilisateur ou hors dossier")
def _():
    for pid in ["facture-pro/users/u1/logos/volVOLvol1", "facture-pro/users/u2/logos/../u1/x1234567",
                "facture-pro/users/u2/photos/logoCCCC3333", "autre/u2/logos/abcdefgh12",
                "facture-pro/users/u2/logos/court"]:
        rc, out, err = reg("u2", "logo", pid)
        assert rc == 0 and j(out)["ok"] is False, (pid, out, err)


@test("Types contrôlés : un PDF ne peut pas être un logo")
def _():
    rc, _, err = reg("u2", "logo", "facture-pro/users/u2/logos/pdfPDFpdf1", fmt="pdf")
    expect_denied(rc, err, "media_kind_delivery")


@test("Suppression du logo par son propriétaire uniquement ; photo d'autrui introuvable")
def _():
    rc, out, _ = reg("u1", "photo", "facture-pro/users/u1/photos/photoAAAA11")
    pid = owner("select id from app.media_files where public_id like '%photoAAAA11';")
    rc, out, _ = as_user("u2", f"select app.media_remove('photo', '{pid}');")
    assert j(out)["ok"] is False
    rc, out, _ = as_user("u1", f"select app.media_remove('photo', '{pid}');")
    assert j(out)["ok"] and j(out)["to_delete"].endswith("photoAAAA11")
    rc, out, _ = as_user("u2", "select app.media_remove('logo');")
    assert j(out)["ok"] and j(out)["to_delete"].endswith("logoBBBB2222")
    rc, out, _ = as_user("u2", "select app.media_current_logo();")
    assert out in ("", "null") or out.strip() == "", out
    assert owner("select coalesce(logo_pathname,'') from app.profiles where user_id='u2';") == ""


@test("Preuve non rattachée : retirable par son auteur ; preuve rattachée à un paiement : jamais")
def _():
    rc, out, _ = reg("u3", "payment_proof", "facture-pro/users/u3/payment-proofs/orphanORPH1", fmt="jpg")
    mid = j(out)["media_id"]
    rc, out, _ = as_user("u3", f"select app.media_remove('payment_proof', '{mid}');")
    assert j(out)["ok"] and j(out)["to_delete"].endswith("orphanORPH1"), out
    used = owner("select id from app.media_files where public_id='facture-pro/users/u1/payment-proofs/proofAAAA1111';")
    rc, out, _ = as_user("u1", f"select app.media_remove('payment_proof', '{used}');")
    assert j(out)["ok"] is False, out


@test("Limite de photos par utilisateur (préserve les crédits Cloudinary)")
def _():
    owner("update app.settings set value='2' where key='media_max_photos_per_user';")
    for i in range(2):
        rc, out, _ = reg("u3", "photo", f"facture-pro/users/u3/photos/limitLIM{i}00")
        assert j(out)["ok"], out
    rc, out, _ = reg("u3", "photo", "facture-pro/users/u3/photos/limitLIM900")
    assert j(out)["ok"] is False and "maximal" in j(out)["error"]
    owner("update app.settings set value='20' where key='media_max_photos_per_user';")


@test("Une preuve de paiement encore référencée n'est jamais proposée à la suppression")
def _():
    owner("update app.media_files set status='delete_pending', replaced_at=now()-interval '1 hour' "
          "where public_id='facture-pro/users/u1/payment-proofs/proofAAAA1111';")
    rc, out, _ = psql("select string_agg(public_id, ',') from app.media_pending_deletions(50);")
    assert "proofAAAA1111" not in out, out
    rc, out, _ = psql("select app.media_mark_deleted('facture-pro/users/u1/payment-proofs/proofAAAA1111');")
    assert out == "f"
    owner("update app.media_files set status='active', replaced_at=null "
          "where public_id='facture-pro/users/u1/payment-proofs/proofAAAA1111';")


@test("Le rôle applicatif ne lit pas directement la table des fichiers")
def _():
    rc, _, err = as_user("u1", "select * from app.media_files;")
    expect_denied(rc, err, "permission denied")


# =============================================================================
# CONNEXIONS : TEMPORISATION, BLOCAGE, DÉBLOCAGE
# =============================================================================
@test("Aucun échec : connexion autorisée sans délai")
def _():
    assert check("kossi@example.tg") == {"allowed": True, "delay_ms": 0}


@test("Mot de passe incorrect : motif « invalid_password », e-mail du compte conservé")
def _():
    record("kossi@example.tg")
    row = owner("select failure_reason||'|'||coalesce(email,'')||'|'||coalesce(user_id,'')||'|'||retention_class "
                "from app.auth_events where event_type='login_failure' order by id desc limit 1;")
    assert row == "invalid_password|kossi@example.tg|u1|standard", row


@test("Temporisation progressive puis blocage temporaire au 5e échec")
def _():
    record("kossi@example.tg")
    assert check("kossi@example.tg")["delay_ms"] == 500
    record("kossi@example.tg")
    assert check("kossi@example.tg")["delay_ms"] == 1000
    record("kossi@example.tg")
    assert check("kossi@example.tg")["delay_ms"] == 2000
    rc, out, _ = record("kossi@example.tg")
    assert j(out)["locked"] is True
    c = check("kossi@example.tg")
    assert c["allowed"] is False and 800 <= c["retry_after_seconds"] <= 900, c
    assert owner("select count(*) from app.auth_events where event_type='account_locked' and user_id='u1';") == "1"


@test("Le blocage vise l'e-mail, pas l'IP : un autre compte depuis la même IP reste autorisé")
def _():
    assert check("afi@example.tg")["allowed"] is True


@test("Déblocage automatique à l'expiration (aucun blocage définitif)")
def _():
    owner("update app.auth_lockouts set locked_until = now() - interval '1 second' where scope='email';")
    assert check("kossi@example.tg")["allowed"] is True


@test("E-mail inexistant : motif « unknown_email », adresse non conservée (masquée + empreinte, rétention courte)")
def _():
    record("inconnu.total@gmail.com", reason="invalid_password", ip="192.0.2.77")
    row = owner("select failure_reason||'|'||coalesce(email,'∅')||'|'||email_masked||'|'||retention_class||'|'||"
                "(email_hash is not null) from app.auth_events order by id desc limit 1;")
    assert row == "unknown_email|∅|i***@gmail.com|short|true", row
    dump = owner("select string_agg(t::text, ' ') from app.auth_events t;")
    assert "inconnu.total@gmail.com" not in dump


@test("Blocages répétés : durée allongée (60 min) et UNE alerte « compte ciblé » sans doublon")
def _():
    for _ in range(2):  # 2e et 3e blocage dans les 24 h
        owner("update app.auth_lockouts set locked_until = now() - interval '1 second' where scope='email';")
        for _ in range(5):
            record("afi@example.tg", ip="192.0.2.20")
        if owner("select count(*) from app.auth_lockouts where scope='email' and email_masked='a***@example.tg';") == "1":
            pass
    owner("update app.auth_lockouts set locked_until = now() - interval '1 second' where scope='email';")
    for _ in range(5):
        record("afi@example.tg", ip="192.0.2.20")
    mins = float(owner("select extract(epoch from max(locked_until) - now())/60 from app.auth_lockouts "
                       "where email_masked='a***@example.tg';"))
    assert 55 < mins <= 60, mins
    assert owner("select count(*) from app.security_alerts where kind='account_targeted';") == "1"
    assert int(owner("select occurrences from app.security_alerts where kind='account_targeted';")) >= 1


@test("Plusieurs comptes visés depuis une IP : activité suspecte, blocage de l'IP, alerte unique")
def _():
    ip = "203.0.113.9"
    for i in range(6):
        record(f"cible{i}@example.com", ip=ip)
    assert owner(f"select count(*) from app.auth_events where event_type='suspicious_activity' and ip='{ip}';") == "1"
    assert check("nimporte@qui.tg", ip=ip)["allowed"] is False
    assert owner(f"select count(*) from app.security_alerts where kind='credential_stuffing';") == "1"
    record("cible9@example.com", ip=ip)  # le même incident ne crée pas de seconde alerte
    assert owner("select count(*) from app.security_alerts where kind='credential_stuffing';") == "1"


@test("Échecs répétés depuis une IP (peu de comptes) : blocage de l'IP + alerte « force brute »")
def _():
    ip = "198.51.100.7"
    for i in range(5):
        for _ in range(6):
            record(f"bf{i}@example.com", ip=ip)
    assert owner(f"select count(*) from app.auth_lockouts where scope='ip' and lock_key='{ip}';") == "1"
    assert owner("select count(*) from app.security_alerts where kind='ip_bruteforce';") == "1"


@test("Pic global d'échecs : une seule alerte « failure_spike » (seuil configurable)")
def _():
    owner("update app.settings set value='60' where key='auth_global_failure_alert';")
    record("spike@example.com", ip="192.0.2.200")
    record("spike@example.com", ip="192.0.2.200")
    assert owner("select count(*) from app.security_alerts where kind='failure_spike';") == "1"
    owner("update app.settings set value='100' where key='auth_global_failure_alert';")


@test("Aucune fausse alerte en usage normal : une connexion réussie n'en crée pas")
def _():
    before = owner("select count(*) from app.security_alerts;")
    psql("select app.auth_record('login_success','success',null,'password','yao@example.tg','192.0.2.55',"
         "'UA','Firefox','Windows','desktop',null,'{}'::jsonb);")
    assert owner("select count(*) from app.security_alerts;") == before


@test("Mot de passe oublié : 3 demandes/heure par e-mail, puis refus (journalisé)")
def _():
    res = []
    for _ in range(4):
        rc, out, _ = psql("select app.auth_reset_request('yao@example.tg', '192.0.2.60', 'UA', 'Safari', 'iOS', 'mobile');")
        res.append(j(out)["allowed"])
    assert res == [True, True, True, False], res
    assert owner("select count(*) from app.auth_events where event_type='password_reset_request' and result='blocked';") == "1"


@test("Mot de passe oublié : 10 demandes/heure par IP")
def _():
    res = []
    for i in range(11):
        rc, out, _ = psql(f"select app.auth_reset_request('r{i}@example.com', '192.0.2.61', 'UA', null, null, null);")
        res.append(j(out)["allowed"])
    assert res == [True] * 10 + [False], res


@test("Jamais de mot de passe, code ni jeton dans les journaux")
def _():
    record("kossi@example.tg", ip="192.0.2.90", details='{"password":"S3cret!","token":"tok","code":"123456","note":"ok"}')
    d = owner("select details::text from app.auth_events where event_type='login_failure' and ip='192.0.2.90' order by id desc limit 1;")
    assert d == '{"note": "ok"}', d
    cols = owner("select string_agg(column_name, ',') from information_schema.columns "
                 "where table_schema='app' and table_name='auth_events';")
    for forbidden in ["password", "token", "otp", "secret"]:
        assert forbidden not in cols, cols
    dump = owner("select string_agg(t::text, ' ') from app.auth_events t;")
    assert "S3cret!" not in dump and "123456" not in dump


@test("Connexion Google (nouvelle session) : un succès « oauth » journalisé une seule fois")
def _():
    sql = ("select id from app.ensure_user_session('u2','afi@example.tg','Afi','sessionref0123456789abcdef',"
           "'192.0.2.70','UA','Chrome','Android','mobile');")
    psql(sql)
    psql(sql)  # même session revue : aucun doublon
    assert owner("select count(*) from app.auth_events where method='oauth' and user_id='u2';") == "1"
    # Juste après une connexion par mot de passe, la nouvelle session n'est pas comptée deux fois
    psql("select id from app.ensure_user_session('u3','yao@example.tg','Yao','sessionrefYAO0123456789',"
         "'192.0.2.70','UA','Chrome','Android','mobile');")
    assert owner("select count(*) from app.auth_events where method='oauth' and user_id='u3';") == "0"


# =============================================================================
# ACCÈS AUX JOURNAUX ET ADMINISTRATION
# =============================================================================
@test("Utilisateur normal : aucun accès aux journaux (fonctions ni tables)")
def _():
    for sql in ["select app.admin_security_overview();", "select * from app.admin_list_auth_events();",
                "select app.admin_auth_event_detail(1);", "select * from app.admin_list_security_alerts();"]:
        rc, _, err = as_user("u1", sql)
        expect_denied(rc, err, "réservé aux administrateurs")
    rc, _, err = as_user("u1", "select * from app.auth_events;")
    expect_denied(rc, err, "permission denied")


@test("Admin sans 2FA : refusé ; admin avec 2FA : indicateurs réels")
def _():
    rc, _, err = as_user("adm1", "select app.admin_security_overview();")
    expect_denied(rc, err, "MFA_REQUIRED")
    o = j(A("select app.admin_security_overview();"))
    assert o["failure_today"] >= 60 and o["success_today"] >= 2 and o["open_alerts"] >= 4, o
    assert o["suspicious_today"] >= 2 and o["locked_ips"] >= 2, o


@test("Filtres : réussites, échecs, suspects, e-mail (connu ou inconnu), IP")
def _():
    assert set(A("select distinct event_type from app.admin_list_auth_events('success', null, null, null, null, 200);").split()) == {"login_success"}
    assert set(A("select distinct event_type from app.admin_list_auth_events('suspicious', null, null, null, null, 200);").split()) <= {"suspicious_activity", "account_locked"}
    n_kossi = int(A("select count(*) from app.admin_list_auth_events('failure', null, null, 'KOSSI@example.tg', null, 200);"))
    assert n_kossi >= 6, n_kossi
    assert A("select email_display from app.admin_list_auth_events('failure', null, null, 'inconnu.total@gmail.com', null, 5);") == "i***@gmail.com"
    assert int(A("select count(*) from app.admin_list_auth_events('all', null, null, null, '203.0.113.9', 200);")) >= 7
    assert A("select count(*) from app.admin_list_auth_events('all', now() + interval '1 day', null, null, null, 10);") == "0"
    rc, _, err = as_user("adm1", "select * from app.admin_list_auth_events('all', null, null, null, 'pas-une-ip', 5);", mfa=base.STATE["mfa"])
    expect_denied(rc, err, "IP invalide")


@test("Détail d'un événement : contexte utile, sans jeton")
def _():
    eid = owner("select max(id) from app.auth_events where event_type='login_failure' and user_id='u1';")
    d = j(A(f"select app.admin_auth_event_detail({eid});"))
    assert d["email"] == "kossi@example.tg" and d["device"] == "mobile" and d["same_email_failures_24h"] >= 6, d
    assert "token" not in json.dumps(d).lower()


@test("Alertes : acquittement journalisé ; blocage levé manuellement (journalisé)")
def _():
    aid = owner("select id from app.security_alerts where kind='credential_stuffing';")
    assert j(A(f"select app.admin_ack_alert({aid});"))["ok"]
    assert j(A(f"select app.admin_ack_alert({aid});"))["ok"] is False
    lid = owner("select id from app.auth_lockouts where scope='ip' and lock_key='203.0.113.9' and lifted_at is null;")
    assert j(A(f"select app.admin_lift_lockout({lid});"))["ok"]
    assert check("x@y.tg", ip="203.0.113.9")["allowed"] is True
    actions = owner("select string_agg(distinct action, ',') from app.audit_log where action like 'security.%';")
    assert "security.alert_acknowledged" in actions and "security.lock_lifted" in actions, actions


@test("Journaux non modifiables (même par le propriétaire) ; purge seule autorisée")
def _():
    rc, _, err = psql("update app.auth_events set result='success';", user="neondb_owner")
    expect_denied(rc, err, "non modifiable")
    rc, _, err = psql("delete from app.auth_events;", user="neondb_owner")
    expect_denied(rc, err, "non modifiable")


@test("Purge : anciens journaux supprimés selon la rétention (180 j standard, 30 j e-mails inconnus)")
def _():
    owner("""insert into app.auth_events (created_at, event_type, result, retention_class) values
      (now() - interval '200 days', 'logout', 'info', 'standard'),
      (now() - interval '40 days', 'login_failure', 'failure', 'short'),
      (now() - interval '10 days', 'login_failure', 'failure', 'short'),
      (now() - interval '100 days', 'logout', 'info', 'standard');""")
    before = int(owner("select count(*) from app.auth_events;"))
    rc, out, err = psql("select app.purge_security_logs();")
    r = j(out)
    assert r["auth_events"] == 1 and r["auth_events_unknown_email"] == 1, (r, err)
    assert int(owner("select count(*) from app.auth_events;")) == before - 2


@test("0006 : un compte créé par Better Auth (pas encore dans le miroir) est reconnu par la surveillance")
def _():
    owner("""insert into auth."user" (id, name, email) values ('ba-only', 'Nouveau', 'nouveau@example.tg')
             on conflict do nothing;""")
    rc, out, err = psql("select app.auth_record('login_failure', 'failure', 'invalid_password', 'password', "
                        "'Nouveau@Example.tg', '203.0.113.77', 'ua', 'Chrome', 'Android', 'mobile', null, '{}');")
    assert rc == 0, err
    row = owner("select failure_reason, user_id, email from app.auth_events where ip = '203.0.113.77' order by id desc limit 1;")
    assert row == "invalid_password|ba-only|nouveau@example.tg", row


if __name__ == "__main__":
    print("Préparation (schéma complet + scénario admin)…")
    base.setup()
    for t in base.TESTS:  # rejoue le scénario de base (crée la session admin 2FA)
        t()
    if any(not ok for _, ok, *__ in base.RESULTS):
        sys.exit("Le scénario de base a échoué : arrêt.")
    print(f"\nTests de la migration 0005 ({len(TESTS)}) :")
    for t in TESTS:
        t()
    failed = [r for r in RESULTS if not r[1]]
    print(f"\nRésultat 0005 : {len(RESULTS) - len(failed)}/{len(RESULTS)} tests réussis")
    sys.exit(1 if failed else 0)
