"""
Endpoints de test du prototype de la phase 0 (JETABLE).

Règles communes :
- Cache-Control: private, no-store sur toutes les réponses (NoStoreMiddleware) ;
- aucune réponse ne contient la VALEUR d'un cookie, d'un jeton, de x-nf-sign,
  de DATABASE_URL ou d'un secret : seulement des booléens, des noms, des codes ;
- les écritures (POST) passent par la protection CSRF de Django (CsrfViewMiddleware) ;
  aucune vue n'est marquée csrf_exempt.
"""
from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timezone

from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.middleware.csrf import get_token, rotate_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

logger = logging.getLogger("proto.views")

PROCESS_STARTED_AT = time.time()  # pour repérer un démarrage à froid (réveil de Render)
PROTO_SESSION_KEY = "proto_user"
PROTO_FAKE_USER = "testeur-proto"  # identifiant fictif, aucun compte réel

# En-têtes dont on renvoie la VALEUR (non secrète), pour le test P-08.
# Tout autre en-tête n'apparaît que par son NOM.
HEADER_VALUES_WHITELIST = (
    "HTTP_HOST",
    "HTTP_ORIGIN",
    "HTTP_X_FORWARDED_PROTO",
    "HTTP_X_FORWARDED_FOR",
    "HTTP_X_NF_CLIENT_CONNECTION_IP",
)


def _now_utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _header_name(meta_key: str) -> str:
    """HTTP_X_NF_SIGN → x-nf-sign ; CONTENT_TYPE → content-type."""
    if meta_key.startswith("HTTP_"):
        meta_key = meta_key[5:]
    return meta_key.replace("_", "-").lower()


def _session_valid(request: HttpRequest) -> bool:
    return request.session.get(PROTO_SESSION_KEY) == PROTO_FAKE_USER


def csrf_failure(request: HttpRequest, reason: str = "") -> JsonResponse:
    """Vue d'échec CSRF (réglage CSRF_FAILURE_VIEW) : 403 JSON, sans le motif détaillé
    de Django ni aucune valeur de cookie ou de jeton. no-store est ajouté par NoStoreMiddleware."""
    logger.info("Refus CSRF (%s %s).", request.method, request.path)
    return JsonResponse(
        {"error": {"code": "CSRF_FAILED", "message": "Vérification CSRF échouée.", "details": {}}},
        status=403,
    )


@require_GET
def healthz(request: HttpRequest) -> HttpResponse:
    """Sonde de Render, sans signature (seule exemption). Ne lit rien, ne renvoie que « ok »."""
    return HttpResponse("ok", content_type="text/plain; charset=utf-8")


@require_GET
def health(request: HttpRequest) -> JsonResponse:
    """Mesure du réveil : horodatage serveur et ancienneté du processus (sans version ni hôte)."""
    started = time.perf_counter()
    uptime = time.time() - PROCESS_STARTED_AT
    return JsonResponse({
        "status": "ok",
        "serverTimeUtc": _now_utc(),
        "processUptimeSeconds": round(uptime, 1),
        "coldStartLikely": uptime < 120,  # processus démarré depuis moins de 2 min
        "handlingMs": round((time.perf_counter() - started) * 1000, 2),
    })


@require_GET
@ensure_csrf_cookie
def csrf(request: HttpRequest) -> JsonResponse:
    """Pose le cookie CSRF (Set-Cookie). Le jeton n'est PAS renvoyé dans le corps :
    la page de test le lit dans document.cookie, comme le fera la vraie interface."""
    get_token(request)
    return JsonResponse({"csrfCookieSet": True, "csrfCookieName": settings.CSRF_COOKIE_NAME})


@require_POST
def login(request: HttpRequest) -> JsonResponse:
    """Connexion FACTICE : aucun mot de passe, aucun compte réel.
    Crée une session, change son identifiant et le jeton CSRF (comme une vraie connexion),
    ce qui produit DEUX Set-Cookie dans la même réponse (test P-01a)."""
    request.session.flush()
    request.session[PROTO_SESSION_KEY] = PROTO_FAKE_USER
    request.session["login_at"] = _now_utc()
    request.session.cycle_key()
    rotate_token(request)
    logger.info("Connexion factice : session créée.")
    return JsonResponse({
        "loggedIn": True,
        "sessionCookieName": settings.SESSION_COOKIE_NAME,
        "csrfCookieName": settings.CSRF_COOKIE_NAME,
    })


@require_POST
def logout(request: HttpRequest) -> JsonResponse:
    """Déconnexion (P-01d), CSRF exigé : vide la session ; Django supprime le cookie de session.
    Un GET /me suivant renvoie sessionValid=false (et sessionCookieReceived=false si le
    navigateur a bien appliqué la suppression du cookie)."""
    request.session.flush()
    return JsonResponse({"loggedIn": False})


@require_GET
def me(request: HttpRequest) -> JsonResponse:
    """Indique seulement si les cookies sont reçus et si la session est valide."""
    session_received = settings.SESSION_COOKIE_NAME in request.COOKIES
    session_valid = _session_valid(request)
    logger.info("GET /me : cookie de session reçu=%s, session valide=%s.",
                session_received, session_valid)
    return JsonResponse({
        "sessionCookieReceived": session_received,
        "sessionValid": session_valid,
        "csrfCookieReceived": settings.CSRF_COOKIE_NAME in request.COOKIES,
        "requestSecure": request.is_secure(),
    })


@require_POST
def write(request: HttpRequest) -> JsonResponse:
    """Écriture factice. Si on arrive ici, le contrôle CSRF de Django a réussi
    (sinon CsrfViewMiddleware a déjà répondu 403). Rien n'est enregistré."""
    return JsonResponse({
        "written": True,
        "csrfCheckPassed": True,
        "sessionValid": _session_valid(request),
        "serverTimeUtc": _now_utc(),
    })


@require_GET
def request_info(request: HttpRequest) -> JsonResponse:
    """Test P-08 : NOMS des en-têtes reçus, quelques valeurs non secrètes en liste blanche.
    Jamais la valeur de Cookie, de x-nf-sign, ni d'aucun autre en-tête hors liste blanche."""
    names = sorted(
        _header_name(key)
        for key in request.META
        if key.startswith("HTTP_") or key in ("CONTENT_TYPE", "CONTENT_LENGTH")
    )
    values = {
        _header_name(key): request.META[key]
        for key in HEADER_VALUES_WHITELIST
        if key in request.META
    }
    return JsonResponse({
        "headerNames": names,
        "nonSecretHeaderValues": values,
        "xNfSignPresent": "HTTP_X_NF_SIGN" in request.META,
        "xNfSignValid": getattr(request, "netlify_signature_valid", False),
        "clientIpFromNetlify": request.META.get("HTTP_X_NF_CLIENT_CONNECTION_IP"),
        "remoteAddr": request.META.get("REMOTE_ADDR"),
        "cookieNames": sorted(request.COOKIES.keys()),
        "requestSecure": request.is_secure(),
    })


@require_GET
def db_check(request: HttpRequest) -> JsonResponse:
    """Connexion à Neon avec DATABASE_URL (rôle raynox_app) et vérifications.
    Réservée à une session factice valide, pour ne pas ouvrir la base à n'importe quel appel.
    Ne renvoie jamais DATABASE_URL, ni de message d'erreur complet (seulement des codes)."""
    if not _session_valid(request):
        return JsonResponse(
            {"error": {"code": "UNAUTHENTICATED", "message": "Connexion factice requise.", "details": {}}},
            status=401,
        )

    dsn = os.environ.get("DATABASE_URL", "").strip()
    if not dsn:
        return JsonResponse({"connected": False, "reason": "DATABASE_URL_NOT_SET"})

    import psycopg  # import local : le reste du prototype fonctionne sans base
    from psycopg import errors

    result: dict = {"connected": False}
    started = time.perf_counter()
    try:
        with psycopg.connect(dsn, connect_timeout=15, autocommit=False) as conn:
            result["connected"] = True
            result["connectMs"] = round((time.perf_counter() - started) * 1000)
            with conn.cursor() as cur:
                cur.execute("SELECT current_user, current_setting('search_path'), "
                            "current_setting('server_version')")
                user, search_path, server_version = cur.fetchone()
                result["currentUser"] = user
                result["searchPath"] = search_path
                result["serverVersion"] = server_version
                cur.execute("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = %s)",
                            ("btree_gist",))
                result["btreeGistInstalled"] = bool(cur.fetchone()[0])
            conn.rollback()

            # Tentative de DDL : ATTENDU = refus (raynox_app n'a aucun droit DDL, RB-10).
            try:
                with conn.cursor() as cur:
                    cur.execute("CREATE TABLE proto_ddl_probe (id integer)")
                result["createTable"] = "UNEXPECTED_SUCCESS"  # annulée ci-dessous
            except errors.InsufficientPrivilege:
                result["createTable"] = "REFUSED_AS_EXPECTED"
            except psycopg.Error as exc:
                result["createTable"] = "OTHER_ERROR"
                result["createTableSqlState"] = getattr(exc, "sqlstate", None)
            finally:
                conn.rollback()  # rien ne doit rester, même en cas de succès inattendu
    except psycopg.OperationalError as exc:
        result["reason"] = "CONNECTION_FAILED"
        result["sqlState"] = getattr(exc, "sqlstate", None)
    except psycopg.Error as exc:
        result["reason"] = "DATABASE_ERROR"
        result["sqlState"] = getattr(exc, "sqlstate", None)

    result["totalMs"] = round((time.perf_counter() - started) * 1000)
    return JsonResponse(result)
