# Rapport de fin de phase — Étape 1b — Agent 1 (Architecte) — Backend Python, 0 €, alpha

Date : 2026-10-22. Phase : conception uniquement (aucun code, aucune installation, aucun compte, aucune commande git).

## 1. Contexte et consignes reçues

Quatre consignes successives de l'orchestrateur, intégrées dans une **v2 unique** :
1. **D-007** : backend **Python** (le propriétaire veut pouvoir le maintenir), PHP exclu, frontend React + TypeScript sur Netlify.
2. **Budget 0 €** non négociable, en développement comme en production, sans dépassement facturé.
3. **MVP minimal** : la solution la plus simple, sûre et portable, sans infrastructure de montée en charge.
4. **Alpha-test d'environ 3 utilisateurs** (et non une bêta).

Les exigences de sécurité restent entières : l'alpha manipule de vraies données.

## 2. Fichiers produits ou modifiés

| Fichier | Contenu |
|---|---|
| `docs/conception/L01-architecture.md` | **v2** : stack Python, schéma Mermaid, secrets, contrôles, framework, CVE, hébergement gratuit, proxy, règles métier, environnements, quotas, « ce que le gratuit ne permet pas », RB face au 0 €, portabilité, MVP vs plus tard, coût. Annexe B : options payantes vérifiées. **Annexe A : v1 TypeScript intégrale** |
| `docs/conception/L02-comparaison-netlify-supabase.md` | **v2** : PostgreSQL gratuits (Neon, Supabase, options écartées), sauvegardes à 0 €. **Annexe A : v1 intégrale** |
| `docs/conception/L06-structure-depot.md` | **v2** : arborescence `backend/` Python, propriétaires, variables, `.env.example`, branches, outils MVP / plus tard, `.gitignore`. **Annexe A : v1 intégrale** |
| `docs/conception/rapports/etape1b-architecte-python.md` | Ce rapport |

Le rapport `etape1-architecte.md` (v1) n'a pas été modifié : il reste l'historique de l'étape 1.

## 3. Décisions proposées (toutes soumises au propriétaire)

1. **Django 5.2 LTS + Django Ninja + django-allauth (headless, MFA) + Argon2id + Gunicorn (WSGI)**. FastAPI est écarté parce qu'il faudrait assembler soi-même sessions, CSRF, MFA et migrations, contraire à l'exigence « solution d'authentification éprouvée » de L05 §4.
2. **Hébergement à 0 €** : Netlify Free (interface + proxy signé) + **Render Free, Francfort** (API) + **Neon Free, Francfort** (2 projets : production et préproduction) + **GitHub Actions** (sauvegardes et CI, dépôt privé).
3. **Proxy Netlify signé** (`x-nf-sign`, contrôle du `deploy_context` côté API) : même origine sans domaine payant ; double barrière contre l'accès d'une preview aux données réelles (RB-08).
4. **Règles horaires** : Python fait foi ; copie TypeScript minimale pour l'affichage ; **cas de test JSON communs** exécutés par pytest et Vitest.
5. **Migrations** jamais lancées par l'API (RB-10) : job GitHub Actions manuel avec `raynox_owner`.
6. **Sauvegarde quotidienne** : `pg_dump` → restauration de test dans le job → chiffrement `age` (clé publique) → artefact GitHub (30 jours) ; test mensuel du déchiffrement par le propriétaire avec sa clé privée hors ligne.
7. **Admin Django désactivée** en production.
8. **Règle d'exploitation** : n'enregistrer aucune carte bancaire. Sans moyen de paiement, chaque service coupe au lieu de facturer.

## 4. Vérifications réalisées (2026-10-22)

**[Vérifié] sur sources officielles :**
- Netlify Functions : TypeScript, JavaScript, Go seulement. Proxy 200 : délai de **26 s**, signature `x-nf-sign` (contenu du JWS), mise en cache possible si `ETag`. Redirections de `netlify.toml` **globales** (par contexte via `_redirects` généré au build). Free : 300 crédits, **plafond strict, projets en pause à l'épuisement, aucun achat possible** ; 15 crédits par déploiement de production, previews gratuites, 2 crédits par 10 000 requêtes.
- Django : versions et calendrier de support (5.2 LTS jusqu'en avril 2028) ; **liste complète des avis 2025-2026** (7 injections SQL dans des usages avancés de l'ORM, avis spécifiques à ASGI) ; politique de sécurité ; Argon2id disponible.
- Versions PyPI de tous les composants ; avis OSV 2025-2026 : django-ninja 0, DRF 8 (dont 3 HIGH le 2026-10-22), django-allauth 3 MODERATE, psycopg 0, Starlette plusieurs (dont BadHost).
- django-allauth : MFA (TOTP, WebAuthn, passkeys, codes) et mode headless pour SPA. Django Ninja : CSRF automatique avec l'authentification par cookie.
- **Render Free** : pas de carte exigée ; veille après 15 min, ~1 min de réveil, 750 h/mois ; « **Do not use them for production applications** » ; suspension (pas de facture) sans moyen de paiement ; base gratuite supprimée après 30 + 14 jours ; ports e-mail bloqués ; retour arrière en un clic. Francfort est la seule région UE de Render.
- **Neon Free** : **sans carte** ; suspension au dépassement, aucune donnée supprimée ; veille après 5 min ; 6 h d'historique, 1 instantané ; Francfort ; **rôles SQL sans `neon_superuser`**.
- Supabase Free : pas de facturation ; pause après ~7 jours de faible activité, e-mail une semaine avant, reprise manuelle (fenêtre 90 jours ou 1 an selon l'endroit de la page) ; aucune sauvegarde.
- Koyeb : **carte exigée** (pré-autorisation de 29 $, forfait Pro sélectionné par défaut). Google Cloud Run : **compte de facturation et carte exigés**. Fly.io : **pas d'offre gratuite**. alwaysdata Free : **usage lucratif interdit**. PythonAnywhere Beginner : **sortie Internet limitée** à une liste de sites HTTP(S), pas de PostgreSQL. Clever Cloud : pas d'application gratuite (pico ≈ 4,56 €/mois via l'API publique de tarification) ; base DEV « testing only » sans sauvegarde ; sur les bases payantes, seuls le propriétaire et des utilisateurs en lecture seule peuvent être créés.
- GitHub Actions (Free, dépôt privé) : 2 000 min, 500 Mo d'artefacts, **blocage** sans moyen de paiement ; rétention des artefacts de 1 à 400 jours en privé.

**[Non vérifié]** : disponibilité de Francfort sur **Render Free** ; passage des `Set-Cookie` à travers le proxy Netlify (seulement un message du forum Netlify) ; carte exigée sur Netlify Free et Supabase Free ; conditions générales complètes et DPA de Netlify, Render et Neon en offre gratuite ; durée de conservation des journaux de Render Free ; désactivation des workflows planifiés en dépôt privé après 60 jours ; durée du réveil de Neon ; statut « maintenance » de fastapi-users ; CVE-2026-97764 d'allauth (vu via agrégateurs) ; compatibilité Django 5.2 / Python 3.13.

## 5. Risques identifiés

| # | Risque | Gravité | Mesure |
|---|---|---|---|
| P-1 | **Render déconseille son offre gratuite pour la production**, alors que l'alpha utilise de vraies données | **Élevée** (RB-13) | Décision explicite du propriétaire avec avis Cyber ; à défaut, rester en données fictives |
| P-2 | Le réveil de Render (~1 min) dépasse le délai de 26 s du proxy | Moyenne | Message « réveil du serveur », nouvelles tentatives sur les lectures, **clé d'idempotence** sur les écritures |
| P-3 | `Set-Cookie` non garanti à travers le proxy | **Bloquant pour l'architecture** si le test échoue | Premier test du prototype ; il n'existe **aucune alternative à 0 €** (le sous-domaine exige un domaine payant) |
| P-4 | Changement de conditions d'un fournisseur gratuit | Moyenne | Portabilité stricte ; base de secours Supabase Free ; **aucun hébergeur Python de secours gratuit, sans carte et en UE n'a été trouvé** |
| P-5 | Épuisement des 300 crédits Netlify (déploiements) → site en pause | Faible à moyenne | Au plus ~15 déploiements de production par mois ; previews gratuites |
| P-6 | Données qui transitent par un CDN mondial et des sociétés américaines | À qualifier (RGPD) | Registre, information des 3 testeurs, minimisation des données |
| P-7 | Perte de la clé privée `age` | Élevée | Deux copies hors ligne ; test mensuel |
| P-8 | Pas d'envoi d'e-mails à 0 € | Faible | Réinitialisation par l'administrateur |
| P-9 | Deux implémentations des règles horaires | Moyenne | Cas de test communs obligatoires en CI |
| P-10 | Injections SQL de l'ORM Django dans des usages avancés | Moyenne | Règles d'usage (L01 v2 §5.3), Ruff `S`, revue Cyber, mises à jour dans la semaine |

## 6. Questions non résolues

1. Le propriétaire accepte-t-il P-1 (Render Free avec de vraies données en alpha) ?
2. Accepte-t-il le temps de réveil et l'absence de garantie de disponibilité ?
3. Le transit par le CDN Netlify et des sociétés américaines est-il acceptable (avis Cyber) ?
4. PostgreSQL local : Docker Desktop ou installation Windows ?
5. Rétention des sauvegardes (30 jours proposés) ?
6. allauth complet ou django-otp seul pour le MVP (Backend + Cyber) ?

## 7. Désaccords anticipés

**Avec Cybersécurité**
- **RB-13 et Render Free** : Cyber peut considérer l'usage d'une offre « pas pour la production » avec de vraies données comme bloquant. Ma position : c'est un risque contractuel et de disponibilité, pas une faille de sécurité ; la décision revient au propriétaire. Je recommande des données minimales et des testeurs informés.
- **Absence de liste blanche d'IP** sur la base (IP sortantes non fixes à 0 €) : Cyber pourrait la vouloir. À 0 €, la protection repose sur TLS, des mots de passe longs et des rôles minimaux.
- **Clé `age` et test de restauration** : Cyber pourrait préférer un test de déchiffrement automatisé. Cela supposerait de mettre une clé de déchiffrement dans GitHub. Je propose plutôt une restauration testée avant chiffrement à chaque sauvegarde, et un test de déchiffrement manuel chaque mois.
- **MFA pour les managers** et **allauth contre django-otp** : arbitrage entre sécurité et simplicité du MVP.
- La détection « intelligente » de secrets de Netlify n'existe pas sur Free : gitleaks devient la barrière principale.

**Avec BDD**
- Migrations Django plutôt que SQL pur (v1). Le SQL reste relu via `sqlmigrate` dans chaque PR.
- Rôles créés en SQL sur Neon (pas depuis la console).
- Propriété des scripts de sauvegarde.

**Avec Backend**
- Une API strictement compatible avec la version précédente de l'interface ; clés d'idempotence imposées par la mise en veille ; vérification de la signature en mode « fermé par défaut ».

**Avec Frontend**
- Maintenir une copie TypeScript des règles, relue par Backend ; gestion de l'état « serveur en réveil ».

## 8. Suite proposée

1. Revue croisée de L01/L02/L06 v2 par Cyber, BDD, Backend et l'orchestrateur.
2. **Prototype** (L01 v2 §17), en priorité le passage des cookies par le proxy et la création d'un service Render Free à Francfort.
3. Décisions du propriétaire (L01 v2 §16), consignées dans `00-cadrage.md` et `L11-decisions-ouvertes.md` par l'orchestrateur.
