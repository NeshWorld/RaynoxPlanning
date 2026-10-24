#!/bin/sh
# =====================================================================
# Prototype RaynoxPlanning — phase 0 — PROJET JETABLE
# Exécuté par Netlify comme commande de build (voir netlify.toml).
#
# Rôle : remplacer le marqueur __API_ORIGIN__ de netlify.toml par la
# valeur de la variable d'environnement API_ORIGIN du contexte de
# déploiement (production ou deploy preview).
#
# Ce script n'affiche JAMAIS le secret de signature : il vérifie
# seulement que la variable existe.
# =====================================================================
set -eu

fail() {
  echo "ERREUR (build du prototype) : $1" >&2
  exit 1
}

# 1. API_ORIGIN doit exister et ressembler à « https://nom-du-service.onrender.com »
#    (https obligatoire, pas de chemin, pas de barre finale, pas d'espace).
#    Cette vérification empêche aussi d'injecter des caractères dans sed.
API_ORIGIN="${API_ORIGIN:-}"
[ -n "$API_ORIGIN" ] || fail "la variable API_ORIGIN est vide. Définissez-la dans Netlify pour ce contexte."
if ! printf '%s' "$API_ORIGIN" | grep -Eq '^https://[A-Za-z0-9.-]+(:[0-9]+)?$'; then
  fail "API_ORIGIN doit être de la forme https://nom.onrender.com (sans chemin ni barre finale)."
fi

# 2. Le secret de signature doit exister (sa valeur n'est jamais affichée).
[ -n "${API_PROXY_SIGNING_SECRET:-}" ] || fail "la variable API_PROXY_SIGNING_SECRET est vide pour ce contexte."

# 3. Le marqueur doit être présent une seule fois avant le remplacement.
count=$(grep -c '__API_ORIGIN__' netlify.toml || true)
[ "$count" = "1" ] || fail "netlify.toml doit contenir exactement une fois le marqueur (trouvé : $count)."

# 4. Remplacement (méthode « sed » décrite par la documentation Netlify).
sed -i "s|__API_ORIGIN__|${API_ORIGIN}|g" netlify.toml

# 5. Plus aucun marqueur ne doit subsister.
if grep -q '__API_ORIGIN__' netlify.toml; then
  fail "le marqueur est toujours présent après remplacement."
fi

# 6. Aucun fichier statique ne doit exister sous public/api/ (il serait
#    servi à la place de l'API sans la règle force, et il ne doit pas exister).
[ ! -e public/api ] || fail "le dossier public/api ne doit pas exister."

# 7. Trace utile (l'origine de l'API n'est pas un secret).
echo "Prototype : proxy /api/proto/* -> ${API_ORIGIN}/api/proto/ (contexte : ${CONTEXT:-inconnu})"
