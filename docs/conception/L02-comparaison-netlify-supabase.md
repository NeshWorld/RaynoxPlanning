# L02 — Comparaison Netlify Database / Supabase (et Neon)

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Cybersécurité, Base de données |
| Statut | Version 1 — recommandation, décision au propriétaire |
| Date des vérifications | **2026-10-22** (toutes les sources ci-dessous consultées ce jour) |

Légende : **[Vérifié]** (lien officiel consulté le 2026-10-22), **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

> Les tarifs et quotas changent souvent. Avant toute souscription, revérifier les pages citées.

---

## 1. Les options étudiées

- **A. Netlify Database** + Netlify Functions + bibliothèque d'authentification côté serveur (Better Auth).
- **B. Supabase** (PostgreSQL + **Supabase Auth**) utilisé **uniquement depuis les Netlify Functions** ; le navigateur ne parle jamais à Supabase.
  - **B′ (variante recommandée)** : Supabase utilisé **uniquement comme PostgreSQL géré** (API de données désactivée) + **Better Auth** dans les fonctions.
- **C. Supabase avec accès direct du navigateur** via la clé publique (« publishable key ») + RLS.
- **D. Neon en direct** (PostgreSQL serverless) + Netlify Functions + Better Auth.

*RLS (Row Level Security) : règles écrites dans PostgreSQL qui décident, ligne par ligne, ce qu'un utilisateur peut lire ou modifier. Pooler : réservoir de connexions partagé (voir L01 §5). PITR (Point-In-Time Recovery) : restauration de la base à n'importe quel instant passé dans une fenêtre donnée, et pas seulement à l'heure d'une sauvegarde.*

---

## 2. Faits vérifiés par fournisseur

### 2.1 Netlify Database (option A)

- **État** : **disponible en version générale (GA) depuis le 28 avril 2026** ; la bêta (« Netlify DB », propulsée par **Neon** depuis juin 2025) n'accepte plus de nouvelles bases depuis le 13 avril 2026. [Vérifié] https://www.netlify.com/changelog/2026-04-28-netlify-database/ ; https://www.netlify.com/changelog/2026-04-13-netlify-db-ga-coming-soon/
- **Fournisseur sous-jacent de la version GA** : **non indiqué** par la documentation ni le changelog GA (qui mentionne seulement que la bêta utilisait une extension Neon). [Non vérifié]
- **Disponibilité** : uniquement sur les forfaits « à crédits » (Free, Personal, Pro). Stockage gratuit **jusqu'au 1er juillet 2026**, tarif annoncé « à l'avance » ensuite ; **à la date du 2026-10-22 je n'ai pas trouvé le tarif de stockage en vigueur**. [Vérifié pour le texte, Non vérifié pour le tarif actuel] https://docs.netlify.com/build/data-and-storage/netlify-database/
- **Limites par forfait** [Vérifié] https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/ :

| Limite | Free | Personal | Pro |
|---|---|---|---|
| Bases par compte | 3 | 5 | 50 |
| Branches par base | 20 | 100 | 300 |
| Unités de calcul min/max | 1/1 | 1/4 | 1/16 |
| Unités de calcul totales par période | 48 | illimité | illimité |
| Mise en veille après inactivité | 5 min (fixe) | 5 min | 5 min ou toujours actif |
| Données écrites / période | 5 Go | 100 Go | 100 Go |
| Bande passante sortante / période | 5 Go | 100 Go | 100 Go |
| Stockage max | 5 Go | 100 Go | 100 Go |
| Sauvegardes planifiées (1/jour) | **3 jours** | 7 jours | 30 jours |
| Sauvegardes « à la publication » | dernière seule | 3 dernières | 10 dernières |

  Coût : 10 crédits par unité de calcul, 20 crédits par Go de bande passante (même source).
- **Sauvegardes et restauration** [Vérifié] https://docs.netlify.com/build/data-and-storage/netlify-database/backup-and-recovery/ : une sauvegarde complète par jour + une **juste avant chaque publication en production** ; restauration en un clic depuis le tableau de bord, **réservée au « Team Owner »** ; la restauration crée une branche de secours contenant l'état d'avant restauration ; **pas de PITR** documenté (restauration seulement à l'instant d'une sauvegarde) ; **revenir à un ancien déploiement ne restaure pas la base**.
- **Branches et previews** [Vérifié] (page d'accueil citée) : seules les productions accèdent à la base principale ; **chaque deploy preview reçoit une branche contenant une copie des données de production**.
- **Migrations** [Vérifié] https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/ : fichiers **SQL purs** `<numéro>_<slug>.sql` dans `netlify/database/migrations/`, appliqués automatiquement juste avant la publication (échec = publication bloquée) ; système optionnel.
- **Connexion** [Vérifié] https://docs.netlify.com/build/data-and-storage/netlify-database/tooling/ : variable **`NETLIFY_DB_URL`** injectée automatiquement dans builds, fonctions et edge functions ; pilotes `pg`/`postgres` ; adaptateur Drizzle natif.
- **Contrôle d'accès** [Vérifié] https://docs.netlify.com/build/data-and-storage/netlify-database/access-control/ : rôles de l'équipe Netlify (Owner : tout ; Developer : chaîne de connexion **lecture seule** en production). La documentation ne décrit pas de **rôles PostgreSQL applicatifs** à moindre privilège pour les fonctions. [Non vérifié : peut-on créer ses propres rôles avec `CREATE ROLE` ?]
- **Région / localisation des données** : **non documentée** dans les pages consultées (overview, getting started, billing, access control, dashboard, troubleshooting, index `llms.txt`). [Non vérifié] — à demander au support.
- **Conformité** : non certifiée PCI-DSS ; pas HIPAA par défaut ; rien sur le RGPD/la résidence des données (page billing). [Vérifié]
- **Forfaits Netlify** [Vérifié] https://www.netlify.com/pricing/ : Free 0 $ (300 crédits/mois), Personal 9 $ (1 000 crédits), Pro 20 $ (3 000 crédits). 15 crédits par déploiement de production, 20 crédits/Go de bande passante, 10 crédits/Go-heure de calcul, 2 crédits par 10 000 requêtes.
- **Épuisement des crédits sur Free** : les fils du forum de 2026 font état de projets « en pause » et de déploiements de production bloqués, y compris par erreur. Règle officielle [Non vérifiée] ; https://answers.netlify.com/t/production-deploys-paused-all-projects-still-paused-after-monthly-credits-reset-to-300-300/168121

### 2.2 Supabase (options B, B′, C)

- **Forfait Free** [Vérifié] https://supabase.com/pricing : base de **500 Mo** par projet, 5 Go de bande passante sortante (+ 5 Go en cache), **50 000 utilisateurs actifs mensuels** pour Auth, **2 projets actifs**, **pause après 1 semaine d'inactivité**, journaux conservés 1 jour, **aucune sauvegarde automatique ni PITR**.
- **Forfait Pro** [Vérifié] même page : **à partir de 25 $/mois** (dont 10 $ de crédit de calcul, une instance « Micro ») ; **sauvegardes quotidiennes conservées 7 jours** ; PITR en option **≈ 100 $/mois par 7 jours de rétention** ; pas de mise en pause ; plafond de dépense activé par défaut.
- **Sauvegardes** [Vérifié] https://supabase.com/docs/guides/platform/backups : quotidiennes à partir de Pro ; pour Free, Supabase **recommande d'exporter régulièrement soi-même** (`supabase db dump`) et de garder des copies hors site.
- **Régions UE** [Vérifié] https://supabase.com/docs/guides/platform/regions : **Paris `eu-west-3`**, Francfort `eu-central-1`, Irlande `eu-west-1`, Stockholm `eu-north-1` (Londres et Zurich : Europe hors UE ; la région générique « Europe » peut y aboutir).
- **Clés** [Vérifié] https://supabase.com/docs/guides/api/api-keys : clé **publishable** (publique, rôle `anon`/`authenticated`, soumise à la RLS) ; clé **secret** (rôle `service_role`, **contourne toute RLS**, serveur uniquement, refusée si envoyée depuis un navigateur) ; anciennes clés `anon`/`service_role` dépréciées d'ici fin 2026.
- **API de données désactivable** [Vérifié] https://supabase.com/docs/guides/api/securing-your-api : « Enable Data API » peut être coupé ; plus aucun point d'accès REST généré ne répond ; c'est la recommandation de Supabase quand l'application n'utilise que des connexions PostgreSQL directes.
- **Connexions** [Vérifié] https://supabase.com/docs/guides/database/connecting-to-postgres : pooler **mode transaction (port 6543) recommandé pour le serverless** ; connexion directe (5432, IPv6 ou IPv4 payant) pour migrations et `pg_dump` ; pooler partagé IPv4.
- **Auth** [Vérifié] https://supabase.com/docs/guides/auth/rate-limits : SMTP intégré limité à **2 e-mails/heure** → SMTP personnalisé nécessaire en usage réel.

### 2.3 Neon (option D)

- **Free** [Vérifié] https://neon.com/pricing : 100 unités de calcul-heure par projet, mise en veille après 5 min (non désactivable), 1 Go de stockage par projet, **historique de restauration 6 h** (limité à 1 Go), 1 instantané manuel, pas d'instantanés planifiés, 5 Go de sortie.
- **Launch** (premier payant, à l'usage, sans minimum) [Vérifié] même page : 0,106 $/unité-heure, 0,35 $/Go-mois, restauration instantanée jusqu'à **7 jours** (0,20 $/Go-mois).
- **Régions** [Vérifié] https://neon.com/docs/introduction/regions : Francfort `aws-eu-central-1`, Londres `aws-eu-west-2`.

---

## 3. Tableau comparatif

| Critère | A. Netlify Database | B. Supabase serveur uniquement (Auth Supabase) / B′ (Better Auth) | C. Supabase navigateur + RLS | D. Neon direct |
|---|---|---|---|---|
| Forfait gratuit : stockage | 5 Go | 500 Mo | 500 Mo | 1 Go |
| Mise en veille | 5 min, réveil auto (démarrage à froid) | Pause du **projet** après 7 jours sans activité (réactivation manuelle) | idem B | 5 min, réveil auto |
| **Sauvegardes sur gratuit** | **Oui : 3 jours + dernière publication, restauration 1 clic** | **Aucune** (export manuel recommandé) | **Aucune** | 6 h d'historique, 1 instantané manuel |
| Sauvegardes 1er payant | Personal 9 $ : 7 j ; Pro 20 $ : 30 j ; pas de PITR | Pro 25 $ : 7 j quotidiennes ; PITR +≈100 $ | idem B | Launch (usage) : restauration à la minute sur 7 j |
| Coût production réaliste (avec Netlify Pro 20 $ pour la région UE des fonctions) | 20 $ + crédits base [Non vérifié : tarif stockage post-juillet 2026] | 20 $ + 25 $ ≈ **45 $** | 20 $ + 25 $ ≈ 45 $ | 20 $ + usage [Hypothèse : quelques $ à quelques dizaines de $] |
| Région UE de la base | **[Non vérifié]** | **Paris**, Francfort, Irlande, Stockholm | idem | Francfort, Londres |
| Navigateur ↔ base | Impossible (seules les fonctions ont l'URL) | Impossible si API de données désactivée | **Oui, par conception** (clé publique) | Impossible |
| Chaîne de connexion | Injectée **automatiquement** (`NETLIFY_DB_URL`) partout (builds compris) | Copiée par nous dans une variable Netlify secrète, scope Functions (Pro) | Clé publique dans le bundle ; clé secrète côté serveur si besoin | Comme B |
| Comptes techniques à moindre privilège | Non documenté [Non vérifié] | Oui : `CREATE ROLE` possible, rôle dédié `raynox_app` [Hypothèse forte, standard PostgreSQL] | Rôles `anon`/`authenticated` imposés + RLS | Oui (rôles Neon) [Hypothèse] |
| RLS | Possible (PostgreSQL) mais non outillée | Possible, en défense en profondeur | **Indispensable : seule barrière** | Possible |
| Données de prod dans les previews | **Oui, copie automatique** | Non : on choisit la base par contexte | Non | Non (branches seulement si on les crée) |
| Complexité débutant | **La plus faible** au démarrage (zéro configuration) | Moyenne (deux consoles, pooler, rôle dédié) | Faible pour coder, **élevée pour sécuriser** (chaque table, chaque politique) | Moyenne |
| Dépendance fournisseur | Forte sur l'intégration (branches, migrations auto, crédits) ; le SQL reste portable | B : moyenne (utilisateurs dans `auth` Supabase) ; **B′ : faible** | **Forte** (client Supabase partout dans le front, RLS liée à `auth.uid()`) | Faible |
| Maturité | GA depuis 6 mois ; doc encore lacunaire (région, pooling) | Élevée | Élevée | Élevée |
| Outil d'administration pour apprendre SQL | Éditeur de données dans le tableau de bord | **Éditeur SQL + éditeur de tables** très complets | idem | Éditeur SQL |

---

## 4. Analyse

### 4.1 Option A — Netlify Database

**Points forts.** C'est la solution la plus simple pour un débutant : un seul fournisseur, une seule facture, aucune chaîne de connexion à copier, migrations SQL appliquées automatiquement au bon moment, **sauvegarde automatique avant chaque publication** (excellent garde-fou contre une mauvaise migration) et **restauration en un clic** dès le forfait gratuit.

**Points bloquants (pour de vraies données RH)** :
1. **Région des données non documentée** : impossible d'affirmer que les données restent dans l'UE. [Non vérifié]
2. **Copie des données de production dans chaque deploy preview** : les données RH réelles seraient dupliquées dans des branches servies par du code non validé. Contraire à la minimisation (RGPD) et à l'exigence de données fictives hors production. Pas d'option de désactivation trouvée. Cela correspond, à mon avis, au risque bloquant **RB-08** de L05 (« les deploy previews ou branches ont accès à la base ou aux secrets de production ») : la preview n'écrit pas dans la production, mais elle a accès à **ses données**.
3. **Chaîne de connexion injectée partout, y compris dans les builds** : une dépendance compromise exécutée pendant le build pourrait la lire. Aucun compte à moindre privilège documenté.
4. **Jeunesse** (GA d'avril 2026) et documentation incomplète (pooling, limites de connexions, fournisseur réel, tarif du stockage depuis juillet 2026).
5. Restauration réservée au Team Owner — c'est le propriétaire, donc acceptable — mais **pas de PITR**.

**Verdict** : excellente pour la phase de développement avec données fictives ; **non recommandée pour la production** tant que les points 1 et 2 ne sont pas levés par écrit par Netlify.

### 4.2 Option B / B′ — Supabase uniquement depuis les fonctions

**Points forts.** Région **Paris** explicite ; produit mature ; API de données **désactivable** (le navigateur n'a littéralement rien à joindre) ; on crée un rôle PostgreSQL `raynox_app` limité (pas de DDL, pas de `BYPASSRLS`) et c'est sa chaîne de connexion — et elle seule — qui va dans les fonctions ; la clé `service_role` n'est **pas utilisée du tout** ; base de staging fictive séparée (2 projets gratuits) ; console SQL très pédagogique.

**Points faibles.** **Aucune sauvegarde sur le forfait gratuit** → passage au Pro (25 $/mois) obligatoire avant les vraies données, et sauvegarde externe (pg_dump) à mettre en place nous-mêmes **dès le départ** ; pause du projet gratuit après 7 jours d'inactivité (gênant seulement en développement) ; deux consoles à connaître (Netlify, Supabase).

**B vs B′.** Supabase Auth est conçu pour être appelé **depuis le navigateur** ; l'appeler uniquement depuis nos fonctions fonctionne mais sort du chemin le plus documenté, et lie nos utilisateurs au schéma `auth` de Supabase. Better Auth (B′) place les tables d'authentification dans **notre** schéma, sous nos migrations, avec des sessions révocables et un cookie `HttpOnly` émis par notre propre domaine. En contrepartie, B′ nous rend responsables d'une configuration correcte (limitation de débit, cookies, e-mails). **[Recommandation] B′**, sous réserve de l'avis de Cyber (voir rapport, désaccords anticipés).

### 4.3 Option C — Supabase avec accès direct du navigateur + RLS

**La tension avec l'exigence n° 3** (« aucun accès direct privilégié à PostgreSQL depuis le navigateur ») :

- Littéralement, l'option C **respecte** l'exigence : la clé publique n'est pas privilégiée, elle est soumise à la RLS, et le navigateur passe par l'API PostgREST de Supabase, pas par une connexion PostgreSQL brute.
- Mais **la surface d'attaque change de nature**. Dans C, **la base elle-même devient l'API publique** : n'importe quel visiteur peut, avec la clé publique (visible dans le bundle), envoyer des requêtes arbitraires de lecture/écriture sur toutes les tables exposées. La sécurité repose **entièrement** sur :
  - l'activation de la RLS sur **chaque** table (une seule table oubliée = fuite, ou modification par n'importe qui) ;
  - l'exactitude de **chaque** politique (une politique `USING (true)` laissée par erreur, une confusion entre `USING` et `WITH CHECK`) ;
  - les droits par défaut sur les nouveaux objets (Supabase recommande de les révoquer, [Vérifié] securing-your-api) ;
  - les fonctions SQL `SECURITY DEFINER` exposées par erreur.
- Nos règles métier ne s'y prêtent pas bien : « un manager peut modifier les créneaux de son rayon **uniquement en brouillon**, un salarié ne voit **que la version publiée**, un super-admin en mode « Voir en tant que… » ne peut **rien** écrire, recalcul faisant foi des pauses et du repos de 11 h » — ces règles devraient être écrites en SQL/PLpgSQL (politiques, triggers), plus difficiles à lire, à tester et à faire évoluer pour un débutant que du TypeScript testé.
- Le recalcul faisant foi (durées, pauses) ne pourrait plus se faire dans un code serveur partagé avec le front : il faudrait le dupliquer en SQL ou ajouter des Edge Functions, ce qui ramène vers B.
- Le cahier des charges impose « aucune règle de sécurité ne dépend uniquement du frontend » et « backend testable indépendamment de l'interface » : avec C, il n'y a pas de backend applicatif ; la base joue ce rôle.

**Verdict** : C n'est pas « interdit », mais elle fait porter toute la sécurité sur une couche (la RLS) que le propriétaire maîtrise le moins, et elle rend la base directement attaquable depuis Internet. **Non recommandée.** La RLS reste en revanche intéressante **en seconde barrière** dans B/B′.

### 4.4 Option D — Neon en direct

Techniquement très proche de B′ (PostgreSQL pur, région Francfort, comptes à moindre privilège), avec une **meilleure restauration sur le premier forfait payant** (restauration à la minute sur 7 jours, à l'usage) et un coût probablement plus bas. Moins adapté à un débutant : facturation à l'usage moins prévisible, console moins riche que Supabase, pas de région Paris. **Alternative crédible à B′** : si le propriétaire préfère payer à l'usage, D est un bon choix. Le passage de B′ à D (ou l'inverse) est facile : même PostgreSQL, mêmes migrations, même authentification.

---

## 5. Recommandation argumentée

**[Recommandation] Option B′ : Supabase utilisé comme PostgreSQL géré, région Paris (`eu-west-3`), API de données désactivée, accès uniquement depuis les Netlify Functions avec un rôle `raynox_app` à moindre privilège, authentification par Better Auth dans les fonctions.**

Arguments, par ordre d'importance :
1. **Sécurité** : le navigateur n'a aucune route vers la base ; la seule chaîne de connexion déployée est celle d'un compte limité ; aucune clé contournant la RLS n'est utilisée.
2. **RGPD** : région UE (France) explicite et documentée ; données réelles jamais copiées vers des previews.
3. **Sauvegardes restaurables** : sauvegardes quotidiennes 7 jours en Pro **+** notre sauvegarde chiffrée indépendante + test de restauration. (Aucune option gratuite ne satisfait à elle seule l'exigence n° 9 pour une vraie production.)
4. **Portabilité** : migrations SQL pures + authentification dans nos tables → changer pour Neon, Netlify Database ou un autre PostgreSQL est une opération de sauvegarde/restauration, pas une réécriture.
5. **Pédagogie** : console SQL de Supabase pour apprendre ; un seul langage côté serveur.

Conditions de la recommandation :
- **[Décision à prendre par le propriétaire]** Passer à **Supabase Pro (≈ 25 $/mois)** et **Netlify Pro (20 $/mois)** **avant** l'arrivée des vraies données. Pendant le développement (données fictives), les forfaits gratuits suffisent.
- Mettre en place la **sauvegarde logique externe chiffrée** dès la phase 1, même sur données fictives, pour la tester tôt.
- Revérifier ces tarifs au moment de souscrire.

**Quand reconsidérer l'option A** : si Netlify documente (1) une région UE pour la base et (2) une option pour que les previews n'utilisent pas de copie des données de production (ou si l'on renonce aux previews en production). Elle deviendrait alors la plus simple à administrer. Notre architecture portable permet ce changement plus tard.

---

## 6. Questions à poser aux fournisseurs (avant production)

1. Netlify : dans quelle région sont stockées les données de Netlify Database ? Peut-on la choisir ? Quel fournisseur sous-jacent ? Peut-on désactiver la copie des données de production dans les branches de preview ? Tarif actuel du stockage ?
2. Netlify : comportement exact quand les crédits du forfait sont épuisés (site en pause ? fonctions coupées ?).
3. Supabase : DPA signable et liste des sous-traitants [Non vérifié dans cette étape — à faire par Cyber].
4. Netlify : DPA et région de stockage des journaux de fonctions [Non vérifié].

---

## 7. Sources consultées (2026-10-22)

- https://www.netlify.com/changelog/2026-04-28-netlify-database/
- https://www.netlify.com/changelog/2026-04-13-netlify-db-ga-coming-soon/
- https://neon.com/blog/netlify-db-powered-by-neon
- https://docs.netlify.com/build/data-and-storage/netlify-database/ (+ `getting-started`, `billing-and-usage`, `backup-and-recovery`, `access-control`, `tooling`, `migrations`, `dashboard`, `troubleshooting`)
- https://www.netlify.com/pricing/
- https://docs.netlify.com/build/functions/optional-configuration/
- https://docs.netlify.com/build/environment-variables/overview/
- https://docs.netlify.com/build/environment-variables/secrets-controller/
- https://www.netlify.com/knowledge-base/how-to-password-protect-a-netlify-site-or-deploy-previews/
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/regions
- https://supabase.com/docs/guides/api/api-keys
- https://supabase.com/docs/guides/api/securing-your-api
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/auth/rate-limits
- https://neon.com/pricing
- https://neon.com/docs/introduction/regions
- https://answers.netlify.com/t/production-deploys-paused-all-projects-still-paused-after-monthly-credits-reset-to-300-300/168121 (forum, non officiel)
