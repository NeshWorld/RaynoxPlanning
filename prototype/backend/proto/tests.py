"""
Tests du middleware de signature et des endpoints (prototype, JETABLE).

NON EXÉCUTÉS à l'écriture (Python n'est pas installé sur le poste du propriétaire).
À lancer plus tard, en local :  APP_ENV=local python manage.py test proto
Ils reprennent une partie des tests SG-xx de L09 §5.4. Le secret ci-dessous est
généré au lancement, jamais écrit en dur.
"""
import secrets
import time

import jwt
from django.test import Client, SimpleTestCase, override_settings

SECRET = secrets.token_urlsafe(48)
SITE = "https://exemple.invalid"


def make_token(**overrides):
    claims = {
        "deploy_context": "production",
        "exp": int(time.time()) + 60,
        "iss": "netlify",
        "netlify_id": "00000000-0000-0000-0000-000000000000",
        "site_url": SITE,
    }
    claims.update(overrides)
    return jwt.encode(claims, SECRET, algorithm="HS256")


SIGNED_SETTINGS = dict(
    IS_LOCAL=False,
    DEBUG=False,
    NETLIFY_PROXY_SIGNING_SECRET=SECRET,
    EXPECTED_DEPLOY_CONTEXT="production",
    EXPECTED_SITE_URL=SITE,
    ALLOWED_HOSTS=["testserver"],
)


@override_settings(**SIGNED_SETTINGS)
class SignatureTests(SimpleTestCase):
    def get(self, path, token=None):
        headers = {"HTTP_X_NF_SIGN": token} if token is not None else {}
        return self.client.get(path, **headers)

    def test_sg01_absent(self):
        response = self.get("/api/proto/health")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "SIGNATURE_INVALID")
        self.assertEqual(response["Cache-Control"], "private, no-store")

    def test_sg02_valid(self):
        response = self.get("/api/proto/health", make_token())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Cache-Control"], "private, no-store")

    def test_sg03_wrong_algorithms(self):
        none_token = jwt.encode({"iss": "netlify", "exp": int(time.time()) + 60,
                                 "deploy_context": "production", "site_url": SITE},
                                key=None, algorithm="none")
        hs512 = jwt.encode({"iss": "netlify", "exp": int(time.time()) + 60,
                            "deploy_context": "production", "site_url": SITE},
                           SECRET, algorithm="HS512")
        for token in (none_token, hs512):
            self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    def test_sg04_other_secret(self):
        token = jwt.encode({"iss": "netlify", "exp": int(time.time()) + 60,
                            "deploy_context": "production", "site_url": SITE},
                           secrets.token_urlsafe(48), algorithm="HS256")
        self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    def test_sg05_expired(self):
        token = make_token(exp=int(time.time()) - 1)
        self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    def test_sg06_issuer(self):
        self.assertEqual(self.get("/api/proto/health", make_token(iss="autre")).status_code, 403)

    def test_sg07_context(self):
        token = make_token(deploy_context="deploy-preview")
        self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    def test_sg08_site(self):
        token = make_token(site_url="https://autre.invalid")
        self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    def test_sg09_garbage(self):
        for token in ("abc", "a.b.c", "x" * 10_000):
            self.assertEqual(self.get("/api/proto/health", token).status_code, 403)

    @override_settings(NETLIFY_PROXY_SIGNING_SECRET="")
    def test_sg10_missing_secret_fails_closed(self):
        self.assertEqual(self.get("/api/proto/health", make_token()).status_code, 403)

    def test_sg12_same_body(self):
        bodies = {self.get("/api/proto/health", t).content
                  for t in (None, "abc", make_token(iss="autre"), make_token(exp=1))}
        self.assertEqual(len(bodies), 1)

    def test_sg15_healthz(self):
        response = self.get("/healthz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"ok")

    def test_sg16_exact_path_only(self):
        for path in ("/healthz/", "/healthz?x=1", "/HEALTHZ", "/api/healthz", "/api/proto/health"):
            self.assertEqual(self.get(path).status_code, 403, path)
        self.assertEqual(self.client.post("/healthz").status_code, 403)

    def test_request_info_never_returns_secret_values(self):
        response = self.client.get("/api/proto/request-info", HTTP_X_NF_SIGN=make_token(),
                                   HTTP_COOKIE="__Host-sessionid=VALEUR_SECRETE")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(b"VALEUR_SECRETE", response.content)
        self.assertNotIn(SECRET.encode(), response.content)
        self.assertNotIn(make_token().split(".")[2].encode(), response.content)


@override_settings(**SIGNED_SETTINGS)
class CsrfTests(SimpleTestCase):
    def test_write_without_csrf_is_refused(self):
        client = Client(enforce_csrf_checks=True)
        response = client.post("/api/proto/write", HTTP_X_NF_SIGN=make_token())
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "CSRF_FAILED")
        self.assertEqual(response["Cache-Control"], "private, no-store")

    def test_logout_invalidates_session(self):
        client = Client()  # sans contrôle CSRF : on teste ici seulement la session
        sign = {"HTTP_X_NF_SIGN": make_token()}
        client.post("/api/proto/login", **sign)
        self.assertTrue(client.get("/api/proto/me", **sign).json()["sessionValid"])
        client.post("/api/proto/logout", **sign)
        self.assertFalse(client.get("/api/proto/me", **sign).json()["sessionValid"])
