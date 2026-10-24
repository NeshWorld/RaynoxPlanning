"""
Réglages du prototype de la phase 0 (JETABLE).

Tout vient des variables d'environnement. Aucune valeur secrète n'est écrite ici.
Voir README.md pour la liste des variables.

Choix propres au prototype (différents du futur vrai code) :
- aucune base de données Django : pas d'ORM, pas de migrations. La route
  /api/proto/db-check se connecte elle-même avec psycopg ;
- sessions dans un cookie signé (backend « signed_cookies ») : le rôle raynox_app
  ne peut pas créer la table django_session, et le prototype ne teste que le
  transit du cookie à travers le proxy. Le vrai code utilisera des sessions EN BASE
  (révocables, L05 §4.10).
"""
import os

from django.core.exceptions import ImproperlyConfigured


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _env_list(name: str) -> list[str]:
    return [item.strip() for item in _env(name).split(",") if item.strip()]


# --- Environnement --------------------------------------------------------
APP_ENV = _env("APP_ENV", "prototype")
if APP_ENV not in {"local", "prototype"}:
    raise ImproperlyConfigured("APP_ENV doit valoir 'local' ou 'prototype'.")

IS_LOCAL = APP_ENV == "local"

# DEBUG n'est possible qu'en local, et seulement si on le demande explicitement.
DEBUG = IS_LOCAL and _env("DJANGO_DEBUG") == "1"
if _env("DJANGO_DEBUG") == "1" and not IS_LOCAL:
    # Test SG-13 : refuser de démarrer avec DEBUG hors local.
    raise ImproperlyConfigured("DJANGO_DEBUG=1 est interdit hors APP_ENV=local.")

SECRET_KEY = _env("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if IS_LOCAL:
        SECRET_KEY = "local-only-insecure-key-CHANGE_ME"
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY est obligatoire hors local.")

# --- Hôtes et origines ------------------------------------------------------
# Derrière le proxy Netlify, l'en-tête Host reçu est probablement celui de Render
# (<service>.onrender.com) [Hypothèse : à vérifier avec /api/proto/request-info].
ALLOWED_HOSTS = _env_list("ALLOWED_HOSTS")
_render_host = _env("RENDER_EXTERNAL_HOSTNAME")  # fourni par Render [Hypothèse]
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_host)
if IS_LOCAL and not ALLOWED_HOSTS:
    ALLOWED_HOSTS = ["localhost", "127.0.0.1"]

# Origine EXACTE du site Netlify, sans joker (L04 §4.2, RB-18).
CSRF_TRUSTED_ORIGINS = _env_list("CSRF_TRUSTED_ORIGINS")
for _origin in CSRF_TRUSTED_ORIGINS:
    if "*" in _origin:
        raise ImproperlyConfigured("CSRF_TRUSTED_ORIGINS ne doit contenir aucun joker.")

# --- Signature du proxy Netlify --------------------------------------------
NETLIFY_PROXY_SIGNING_SECRET = _env("NETLIFY_PROXY_SIGNING_SECRET")
EXPECTED_DEPLOY_CONTEXT = _env("EXPECTED_DEPLOY_CONTEXT", "production")
EXPECTED_SITE_URL = _env("EXPECTED_SITE_URL").rstrip("/")  # facultatif ; vide = non vérifié

# On ne sait pas encore si Netlify transmet le Host du site ou celui de Render
# [Non vérifié : c'est l'objet du test P-08]. Pour que /api/proto/request-info
# réponde dans les deux cas, l'hôte du site attendu est aussi accepté. Cela n'ouvre
# rien : toute requête doit de toute façon porter une signature valide.
if EXPECTED_SITE_URL:
    from urllib.parse import urlsplit

    _site_host = urlsplit(EXPECTED_SITE_URL).hostname or ""
    if _site_host and _site_host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(_site_host)

# Revue Cyber (2026-10-24) : aucun joker dans ALLOWED_HOSTS non plus (RB-18).
# « * » accepterait n'importe quel Host ; « .exemple » accepterait tous les sous-domaines.
for _host in ALLOWED_HOSTS:
    if "*" in _host or _host.startswith("."):
        raise ImproperlyConfigured("ALLOWED_HOSTS ne doit contenir aucun joker ('*' ou '.domaine').")

# --- Applications et middlewares -------------------------------------------
INSTALLED_APPS: list[str] = []  # volontairement vide : ni admin, ni auth, ni ORM

MIDDLEWARE = [
    # 1. Cache-Control: no-store sur TOUTES les réponses, y compris les 403 de signature.
    "proto.middleware.NoStoreMiddleware",
    # 2. Signature x-nf-sign, avant toute lecture d'en-tête X-Forwarded-* (RB-18).
    "proto.middleware.NetlifySignatureMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "proto_project.urls"
WSGI_APPLICATION = "proto_project.wsgi.application"
APPEND_SLASH = False  # pas de redirection automatique (/healthz/ doit rester un 403)

DATABASES: dict = {}  # pas d'ORM

# --- Sessions et cookies ------------------------------------------------------
SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"  # prototype seulement
SESSION_COOKIE_AGE = 30 * 60
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Strict"
CSRF_COOKIE_SAMESITE = "Strict"
CSRF_COOKIE_HTTPONLY = False  # le JavaScript doit lire le jeton (doc Django, AJAX)
CSRF_HEADER_NAME = "HTTP_X_CSRFTOKEN"
CSRF_FAILURE_VIEW = "proto.views.csrf_failure"  # 403 JSON {"error":{"code":"CSRF_FAILED"}}

if IS_LOCAL:
    # En http://localhost, un cookie « Secure » et le préfixe __Host- ne sont pas
    # garantis : noms sans préfixe en local seulement.
    SESSION_COOKIE_NAME = "sessionid"
    CSRF_COOKIE_NAME = "csrftoken"
    SESSION_COOKIE_SECURE = False
    CSRF_COOKIE_SECURE = False
else:
    # Préfixe __Host- : exige Secure, Path=/ et aucun attribut Domain.
    # Django pose Path=/ par défaut et n'ajoute pas Domain si *_COOKIE_DOMAIN vaut None.
    SESSION_COOKIE_NAME = "__Host-sessionid"
    CSRF_COOKIE_NAME = "__Host-csrftoken"
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SESSION_COOKIE_DOMAIN = None
    CSRF_COOKIE_DOMAIN = None
    SESSION_COOKIE_PATH = "/"
    CSRF_COOKIE_PATH = "/"
    # Render termine le TLS et transmet X-Forwarded-Proto [Hypothèse : à vérifier
    # avec /api/proto/request-info]. Cet en-tête n'est lu qu'APRÈS la vérification
    # de la signature (le middleware de signature passe avant tout le reste).
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# --- En-têtes de sécurité ----------------------------------------------------
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"

USE_TZ = True
TIME_ZONE = "UTC"
LANGUAGE_CODE = "fr"
DATA_UPLOAD_MAX_MEMORY_SIZE = 16 * 1024  # le prototype n'accepte que de petits corps

# --- Journaux : console seulement, jamais de cookie ni de secret --------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
