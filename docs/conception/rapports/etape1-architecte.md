# Rapport de fin de phase — Étape 1 — Agent 1 (Architecte)

Date : 2026-10-22. Phase : conception uniquement (aucun code, aucune installation, aucun compte, aucune commande git).

## 1. Travail effectué

- Lecture intégrale de `00-cahier-des-charges.md` et `00-cadrage.md` ; lecture de `L05-analyse-risques.md` (Cyber, déjà présent) pour aligner les noms et les exigences.
- Vérification en ligne des faits externes (forfaits, sauvegardes, régions, langages, état des bibliothèques), avec sources officielles et date.
- Rédaction de trois livrables et de ce rapport.

## 2. Fichiers produits

| Fichier | Contenu |
|---|---|
| `docs/conception/L01-architecture.md` | Architecture, schéma Mermaid (secrets, contrôles, ce que le navigateur peut atteindre), stack justifiée, partage de la logique métier, connexions serverless, environnements et risque des previews, évolutions, RGPD/régions, section Python, principe des sauvegardes |
| `docs/conception/L02-comparaison-netlify-supabase.md` | Options A, B/B′, C, D (Neon) : faits vérifiés, tableau, analyse, recommandation, questions aux fournisseurs, sources |
| `docs/conception/L06-structure-depot.md` | Arborescence, propriétaires/relecteurs par dossier, variables d'environnement et `.env.example`, branches et revues, outils qualité, ajouts au `.gitignore` |
| `docs/conception/rapports/etape1-architecte.md` | Ce rapport |

Aucun autre fichier modifié. Le `.gitignore` n'a **pas** été modifié : les ajouts sont proposés dans L06 §7.

## 3. Décisions (propositions, toutes soumises au propriétaire)

1. **Stack** : React + TypeScript + Vite + Tailwind ; Netlify Functions TypeScript, une seule fonction `api` avec le routeur Hono ; Zod ; Kysely + migrations en SQL pur ; Better Auth (sessions en base, cookie `HttpOnly`) ; Vitest + Playwright ; npm workspaces avec paquets partagés `domain` (règles pures) et `contracts` (schémas Zod).
2. **Base** : option **B′** = Supabase, région **Paris**, uniquement depuis les fonctions, API de données désactivée, rôle `raynox_app` à moindre privilège (noms de rôles alignés sur L05 §5.2) ; aucune clé `service_role` utilisée.
3. **Option C** (navigateur + RLS) **non recommandée** ; **option A** (Netlify Database) **non recommandée pour la production** tant que la région n'est pas documentée et que les previews copient les données de production.
4. **Forfaits payants avant les vraies données** : Netlify Pro (région UE des fonctions, scopes des variables) + Supabase Pro (sauvegardes) ≈ 45 $/mois.
5. **Sauvegarde logique externe chiffrée** (`pg_dump` via GitHub Actions) + test de restauration, indépendamment du fournisseur.
6. **Backend en TypeScript, pas en Python** (recommandation ; Python reste utile pour les scripts d'exploitation).
7. Nommage des rôles : j'ai repris les noms de Cyber (`raynox_owner`, `raynox_app`, `raynox_readonly`, `raynox_backup`).

## 4. Vérifications réalisées (sources consultées le 2026-10-22)

Faits **[Vérifiés]** principaux :
- Netlify Database **GA le 28/04/2026**, bêta propulsée par Neon ; fournisseur de la GA **non indiqué** ; sauvegardes 3 j (Free) / 7 j / 30 j + sauvegarde avant chaque publication ; restauration par le Team Owner ; pas de PITR ; **les deploy previews reçoivent une copie des données de production** ; variable `NETLIFY_DB_URL` ; migrations SQL `<numéro>_<slug>.sql`. Région **non documentée**.
- Netlify Functions : TypeScript, JavaScript, Go (pas Python) ; défaut **Ohio** ; changement de région (Francfort, Irlande ; Paris sur demande) **Pro/Enterprise uniquement** ; limites 60 s / 15 min / 30 s ; scopes de variables Pro uniquement ; analyse de secrets au build ; previews privées par défaut sur forfaits à crédits.
- Netlify : Free 0 $ (300 crédits), Personal 9 $, Pro 20 $.
- Supabase Free : 500 Mo, pause après 7 jours, **aucune sauvegarde** ; Pro 25 $ : sauvegardes quotidiennes 7 j, PITR ≈ 100 $/mois ; régions UE dont Paris ; API de données désactivable ; pooler mode transaction pour le serverless ; SMTP intégré limité à 2 e-mails/h ; clés publishable/secret (la secrète contourne la RLS).
- Neon : Free restauration 6 h ; Launch restauration 7 j à l'usage ; Francfort/Londres.
- Better Auth maintenu (1.7.12), a repris Auth.js (09/2025), a rejoint Vercel (07/2026) ; scrypt par défaut, Argon2 possible.
- Netlify Identity : statut contradictoire (déprécié en 2025, maintenu en 2026, doc encore « deprecated »).
- Versions npm : drizzle-orm 0.45.4 (1.0 en RC), kysely 0.29.7, prisma `latest` = 8.0.0-rc, zod 4.6.7.
- Vite : seules les `VITE_*` vont au bundle ; `envPrefix` modifiable (risque).

Liens complets : L02 §7 et dans le texte de L01/L06.

**[Non vérifié]** : région et fournisseur réel de Netlify Database ; tarif de son stockage après le 01/07/2026 ; pooling Netlify Database ; comportement officiel à l'épuisement des crédits Netlify Free (le forum signale des pauses, parfois erronées) ; DPA Supabase et Netlify (vu seulement via résultats de recherche) ; paramètres scrypt par défaut de Better Auth ; extensions MFA/passkey de Better Auth ; compatibilité Better Auth + Kysely + Hono sur Netlify (à prototyper) ; support Node 22/24 par Netlify ; CodeQL sur dépôt privé.

## 5. Risques identifiés

| # | Risque | Gravité | Mesure proposée |
|---|---|---|---|
| A-1 | Sur Netlify Free/Personal, fonctions aux **États-Unis** : latence forte vers une base en UE et traitement de données personnelles hors UE | Élevée | Netlify Pro avant production, région `fra` (ou `cdg` sur demande) |
| A-2 | Previews avec données réelles (Netlify Database par construction ; ailleurs par erreur de configuration) | **Bloquante** (RB-08) | Base staging fictive par contexte ; marqueur d'environnement vérifié au démarrage ; refus de l'option A en production en l'état |
| A-3 | Aucune sauvegarde sur Supabase Free | **Bloquante** pour la production (RB-07) | Supabase Pro + sauvegarde externe chiffrée + test de restauration dès la phase 1 |
| A-4 | Netlify Free : site mis en pause si crédits épuisés (rapports du forum) | Moyenne | Forfait payant en production ; surveillance de la consommation |
| A-5 | Better Auth mal configuré (cookies, débit, hachage) | Élevée | Relecture Cyber obligatoire de `server/src/auth/`, tests d'intégration, configuration Argon2id explicite |
| A-6 | Épuisement des connexions PostgreSQL | Faible à notre échelle | Pooler mode transaction, pool de 1–2 par instance, délais d'attente |
| A-7 | Divergence des calculs front/back | Moyenne | Paquet `domain` unique ; le serveur recalcule toujours |
| A-8 | Dépendance à des outils encore en 0.x (Kysely, Drizzle) | Faible | Migrations en SQL pur, indépendantes de l'outil |
| A-9 | Fournisseurs américains (CLOUD Act) même en région UE | À qualifier (juridique) | Décision du propriétaire, avis Cyber |

## 6. Questions non résolues

1. Le propriétaire accepte-t-il ≈ 45 $/mois en production ?
2. Réinitialisation des mots de passe : par l'admin seulement (v1, recommandé) ou par e-mail (fournisseur d'e-mails à choisir) ?
3. PostgreSQL local : Docker Desktop ou installation Windows native ?
4. Dépôt GitHub privé (recommandé) ?
5. Hébergeurs américains avec région UE : acceptable juridiquement ?
6. Questions à poser au support Netlify (L02 §6) si l'on veut garder l'option A ouverte.
7. Pour BDD/Backend : format de stockage des créneaux (instants UTC vs date + heures locales), outil de migration, entité `store` dès la v1.

## 7. Désaccords anticipés

### Avec l'agent Cybersécurité
1. **Better Auth (bibliothèque) vs service géré.** L05 §4 exige une solution « éprouvée » et de ne pas développer soi-même la cryptographie. Better Auth respecte la lettre (on ne code pas la cryptographie), mais Cyber peut préférer un service géré (Supabase Auth) pour réduire notre responsabilité de configuration. Mon argument : portabilité, aucun service tiers joint par le navigateur, données d'authentification sous nos migrations et nos sauvegardes. Je considère B (Supabase Auth côté serveur) comme repli acceptable.
2. **Algorithme de hachage** : Cyber préfère Argon2id ; le défaut de Better Auth est scrypt. Je propose de configurer Argon2id : désaccord probablement résolu.
3. **RLS partout ou ciblée.** Cyber pourrait demander la RLS sur toutes les tables en défense en profondeur. Je la juge coûteuse pour un débutant et délicate avec le pooler en mode transaction (`SET LOCAL` obligatoire dans chaque transaction) ; je propose de la limiter aux tables les plus sensibles (absences, congés, authentification).
4. **Netlify Database** : Cyber peut juger l'option A totalement inacceptable (RB-08), ou au contraire acceptable si les previews sont privées. Ma position : non pour la production en l'état, oui pour le développement.
5. **Forfaits payants** : Cyber exigera sans doute région UE + sauvegardes, donc des forfaits payants ; pas de désaccord sur le fond, mais c'est un coût pour le propriétaire.
6. **Codes 403 vs 404** pour les ressources hors périmètre : à trancher par Cyber (L04).
7. **SameSite `Lax` vs `Strict`** et protection CSRF : à trancher par Cyber.

### Avec l'agent BDD
- Choix **Kysely + SQL pur** contre Drizzle (schéma TypeScript, `drizzle-kit`) ; outil de migration ; stockage du temps (instants UTC vs heures locales) ; ajout d'une table `store` dès la v1 ; emplacement des tables Better Auth (schéma séparé, comme le demande L05).

### Avec l'agent Backend
- Une seule fonction routeur (Hono) contre une fonction par point d'accès ; organisation `routes/services/policies/repositories` ; sauvegarde du brouillon par lot ou par créneau (lien avec l'annulation Ctrl+Z côté navigateur) ; marqueur d'environnement vérifié au démarrage.

## 8. Suite proposée

- Revue croisée de L01/L02 par Cyber, BDD et Backend ; de L06 par l'orchestrateur et Cyber.
- Au début du développement : **prototype technique** (« spike ») d'une demi-journée pour valider Better Auth + Kysely + Hono + Netlify Functions + pooler Supabase, avant toute fonctionnalité.
- Ouvrir un ADR par décision validée (`docs/adr/`).
