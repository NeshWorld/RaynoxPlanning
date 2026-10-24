"""
Middlewares du prototype de la phase 0 (JETABLE).

NetlifySignatureMiddleware
    Vérifie l'en-tête x-nf-sign envoyé par le proxy Netlify : un JWS signé en
    HMAC HS256, avec les revendications deploy_context, exp, iss ("netlify"),
    netlify_id, site_url [Vérifié : documentation Netlify « Rewrites and proxies »,
    consultée le 2026-10-24].
    - Fermé par défaut : toute requête sans signature valide reçoit le MÊME 403
      générique, quelle que soit la cause (tests SG-01 à SG-12 de L09).
    - Une seule exemption : GET /healthz, chemin exact, sans paramètre (A-02, SG-15 à SG-17).
    - Il passe AVANT tout autre middleware qui pourrait lire X-Forwarded-*.

NoStoreMiddleware
    Ajoute Cache-Control: private, no-store à toutes les réponses (L05 T-23, RB-12)
    et retire ETag / Last-Modified (Netlify peut mettre en cache sinon).
"""
from __future__ import annotations

import logging

import jwt
from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse

logger = logging.getLogger("proto.signature")

# Liste blanche : UNE seule entrée, comparée exactement (test SG-17).
SIGNATURE_EXEMPT_PATHS = frozenset({"/healthz"})

# Au-delà, le jeton est refusé sans même être décodé (SG-09 : 10 Ko de données).
MAX_TOKEN_LENGTH = 4096
# Un secret HMAC trop court est refusé (fermé par défaut).
MIN_SECRET_LENGTH = 32


def forbidden_response() -> JsonResponse:
    """Corps unique pour tous les refus de signature (SG-12 : aucun indice sur la cause)."""
    return JsonResponse(
        # Un seul code, quel que soit le motif (absente, expirée, mauvais émetteur...).
        {"error": {"code": "SIGNATURE_INVALID", "message": "Accès refusé.", "details": {}}},
        status=403,
    )


def is_signature_exempt(request: HttpRequest) -> bool:
    """Seul GET /healthz exact, sans chaîne de requête, échappe à la signature."""
    return (
        request.method == "GET"
        and request.path in SIGNATURE_EXEMPT_PATHS
        and not request.META.get("QUERY_STRING")
    )


def verify_netlify_signature(token: str | None) -> bool:
    """Renvoie True seulement si le jeton x-nf-sign est entièrement valide."""
    secret = settings.NETLIFY_PROXY_SIGNING_SECRET
    if not secret or len(secret) < MIN_SECRET_LENGTH:
        return False  # SG-10 : secret absent ou trop court → tout est refusé
    if not token or len(token) > MAX_TOKEN_LENGTH:
        return False
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],  # algorithme IMPOSÉ, jamais celui annoncé par le jeton (SG-03)
            issuer="netlify",  # SG-06
            options={"require": ["exp", "iss"], "verify_exp": True},
            leeway=0,  # SG-05 : exp dépassé d'une seconde → refus
        )
    except jwt.PyJWTError:
        return False
    except Exception:  # noqa: BLE001 — un jeton malformé ne doit jamais produire un 500 (SG-09)
        logger.warning("Jeton x-nf-sign illisible (erreur inattendue du décodeur).")
        return False

    if claims.get("deploy_context") != settings.EXPECTED_DEPLOY_CONTEXT:
        return False  # SG-07 : signature d'un autre contexte
    expected_site = settings.EXPECTED_SITE_URL
    if expected_site and str(claims.get("site_url", "")).rstrip("/") != expected_site:
        return False  # SG-08 : autre site
    return True


class NetlifySignatureMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        if is_signature_exempt(request):
            return self.get_response(request)

        # Exception de développement : seulement en local, avec DEBUG, et si aucun
        # secret n'est configuré (SG-10, deuxième test).
        if settings.IS_LOCAL and settings.DEBUG and not settings.NETLIFY_PROXY_SIGNING_SECRET:
            return self.get_response(request)

        token = request.META.get("HTTP_X_NF_SIGN")
        if not verify_netlify_signature(token):
            # On journalise le fait, jamais le jeton ni aucun en-tête.
            logger.info("Requête refusée : signature x-nf-sign absente ou invalide (%s %s).",
                        request.method, request.path)
            return forbidden_response()

        request.netlify_signature_valid = True
        return self.get_response(request)


class NoStoreMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        response = self.get_response(request)
        response["Cache-Control"] = "private, no-store"
        response["Pragma"] = "no-cache"
        for header in ("ETag", "Last-Modified"):
            if header in response:
                del response[header]
        return response
