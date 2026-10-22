# Rapport de fin de phase — Étape 1 — Agent 5 (Cybersécurité)

| Champ | Valeur |
|---|---|
| Agent | Agent 5 — Cybersécurité |
| Date | 2026-10-22 |
| Phase | Étape 1 : analyse initiale des menaces, indépendante de la stack |
| Destinataire | Agent 0 — Orchestrateur |

## 1. Travail effectué

- Lecture intégrale de `00-cahier-des-charges.md` et `00-cadrage.md`.
- Rédaction de `L05-analyse-risques.md` version 1 : actifs classés par sensibilité (S1 à S4), question RGPD de l'absence maladie, 8 acteurs de menace, 26 menaces analysées avec la méthode STRIDE (scénario, impact, probabilité, prévention, détection, responsable), exigences d'authentification, rôles PostgreSQL proposés, journal d'audit, pistes RGPD, 16 risques bloquants, checklist de déploiement v1, liste des vérifications de l'étape 2.
- Recherche documentaire sur des sources officielles (OWASP, NIST, CNIL, Vite, Netlify), toutes consultées le 2026-10-22 et listées au §11 de L05.
- Aucun code, aucune installation, aucun compte, aucun scan, aucune commande git. Aucun secret, même fictif.

## 2. Fichiers

| Fichier | Action |
|---|---|
| `docs/conception/L05-analyse-risques.md` | Créé (v1) |
| `docs/conception/rapports/etape1-cybersecurite.md` | Créé (ce rapport) |

Non traités à cette étape (attribués à l'Agent 5 dans le cadrage §5, mais pas demandés maintenant) : `L04-matrice-autorisations.md`, `strategie-protection-donnees.md` (avec la BDD).

## 3. Décisions et propositions de l'Agent 5

Ce sont des **recommandations**. Aucune n'est une décision définitive.

1. **Absence maladie traitée comme une donnée de santé** (art. 9 RGPD, par prudence). Les collègues voient « Absent » sans aucun indice sur le motif. Le filtrage se fait **côté serveur** (le champ motif n'est pas renvoyé par l'API). Aucun diagnostic, aucune pièce justificative, aucune note libre sur ce type d'absence.
2. **« Voir en tant que… »** : la session reste celle du SUPER_ADMIN, toute écriture est refusée côté serveur en mode aperçu, le paramètre est refusé pour les autres rôles, et le début et la fin de l'aperçu sont journalisés.
3. **MFA obligatoire pour SUPER_ADMIN** et pour tous les comptes techniques (hébergeur, base, Git, e-mail de récupération). Passkey ou clé de sécurité de préférence, TOTP acceptable, pas de SMS.
4. **Hachage** : Argon2id avec au minimum les paramètres OWASP (19 MiB, t=2, p=1), ou bcrypt avec un coût d'au moins 10.
5. **Politique de mots de passe** inspirée du NIST et de la CNIL : longueur minimale plutôt que règles de composition, liste de mots de passe interdits, pas de rotation forcée, ralentissement puis verrouillage temporaire après 10 échecs.
6. **Rôles PostgreSQL** : `raynox_owner` (migrations), `raynox_app` (lecture et écriture des données sans DDL, ajout seul dans l'audit), `raynox_readonly` (diagnostics, motifs masqués). À valider par la BDD.
7. **Trois environnements** séparés (local, préproduction/preview, production). Les secrets de production ne sont disponibles que dans le contexte Production.
8. **Récupération du SUPER_ADMIN** : codes de récupération conservés hors ligne, puis en dernier recours un script relu exécuté avec le rôle propriétaire de la base. Aucun mot de passe maître et aucune route secrète.
9. **Journal d'audit** conservé 12 mois (la CNIL recommande 6 mois à 1 an), avec une liste explicite de ce qu'on n'y écrit jamais.

## 4. Vérifications réalisées

| Fait | Source | Statut |
|---|---|---|
| Paramètres Argon2id, bcrypt, scrypt, PBKDF2 | OWASP Password Storage Cheat Sheet | [Vérifié] |
| Mot de passe d'au moins 15 caractères en facteur unique, 8 avec MFA, au moins 64 acceptés, pas de composition imposée, pas de rotation, liste de mots interdits, au plus 100 échecs | NIST SP 800-63B-4 | [Vérifié] (document lu partiellement) |
| Entropie de 80 ou 50 bits, blocage après 10 échecs, renouvellement pour les comptes à privilèges, notification sous 72 h | CNIL, mots de passe | [Vérifié] |
| Attributs des cookies et durées de session | OWASP Session Management | [Vérifié] |
| Défenses CSRF (SameSite seulement en complément) | OWASP CSRF | [Vérifié] |
| Les variables `VITE_*` sont intégrées au bundle | Documentation Vite | [Vérifié] |
| Par défaut, les deploy previews Netlify reçoivent les mêmes valeurs de variables que la production | Documentation Netlify | [Vérifié] |
| Article 9, définition large des données de santé, registre obligatoire même sous 250 salariés | CNIL | [Vérifié] |
| Journaux conservés 6 mois à 1 an | CNIL | [Vérifié] via les résultats de recherche (PDF non lu en entier) |
| Guide ANSSI MFA et mots de passe (v2.0 de 2021, mise à jour possible en 2026) | cyber.gouv.fr | **[Non vérifié]** : la page n'a pas pu être lue |
| Recommandation CNIL MFA (2025) | PDF CNIL | **[Non vérifié]** : le PDF n'a pas pu être lu |
| Durées de conservation RH précises (plannings, absences) | Référentiel CNIL du 2 avril 2026 | **[Non vérifié]** : page lue, PDF non lu |

## 5. Risques identifiés (les plus importants)

1. **IDOR et accès à d'autres rayons** (T-01, T-02) : probabilité élevée, au premier rang de l'OWASP.
2. **Fuite du motif d'absence maladie** (T-04) : impact critique (donnée de santé).
3. **Exposition de secrets et previews branchés sur la production** (T-13, T-14). Sur Netlify, c'est le comportement par défaut.
4. **Sauvegardes non testées et erreurs de manipulation en production** (T-15, T-22) : probabilité élevée avec un propriétaire débutant.
5. **Compromission du compte SUPER_ADMIN** (T-20), y compris par les comptes techniques non protégés.

## 6. Risques bloquants

Les 16 conditions RB-01 à RB-16 sont détaillées au §8 de L05. En résumé :

- un secret exposé (bundle, `VITE_*`, Git et son historique, journaux) ;
- un accès privilégié du navigateur à la base ;
- une autorisation contrôlée seulement dans l'interface, ou des tests d'autorisation qui échouent ;
- pas de MFA sur le SUPER_ADMIN ou sur les comptes techniques ;
- un hachage inadapté ;
- pas de restauration testée ;
- des previews avec accès à la production ;
- un aperçu « Voir en tant que… » qui permet d'écrire ;
- un rôle applicatif avec DDL ou contournement des politiques ;
- du SQL construit par concaténation ;
- des réponses mises en cache partagé ;
- de vraies données utilisées sans validation sécurité et RGPD ;
- des journaux contenant des secrets ou des motifs médicaux ;
- une vulnérabilité critique non traitée dans une dépendance ;
- une route d'initialisation ou un compte de test en production.

## 7. Points de vigilance pour l'Architecte (Agent 1)

- **Accès direct du navigateur à la base** : si la stack le permet (par exemple l'API automatique de Supabase), chaque table exposée doit avoir la RLS activée, avec des politiques testées. Sinon, toutes les lectures et écritures passent par les fonctions serveur. L'Agent 5 préfère que les données sensibles (contrats, absences, motifs, comptes) passent par les fonctions serveur dans tous les cas **[Recommandation]**.
- **Clés publiques** : une clé « publique » (anon) n'est acceptable dans le bundle que si la sécurité repose entièrement sur la RLS. Toute clé de service doit rester côté serveur (RB-02).
- **Variables d'environnement** : séparer les valeurs par contexte (production, previews, branches) et vérifier si les secrets des fonctions sont aussi exposés au build.
- **Authentification** : vérifier que le produit choisi satisfait le §4 de L05 (MFA passkey ou TOTP, cookies `HttpOnly`, révocation, lutte contre la force brute). Si le produit utilise des JWT, le rôle doit être relu en base pour les actions sensibles.
- **CDN** : imposer `Cache-Control: private, no-store` sur l'API. Configurer les en-têtes de sécurité (CSP, HSTS, `frame-ancestors`).
- **Quotas du forfait gratuit** : prévoir des alertes et une limitation de débit.
- **Région UE** pour la base et, si possible, pour les fonctions.

## 8. Points de vigilance pour l'Ingénieur BDD (Agent 4)

- Valider ou adapter les rôles `raynox_owner`, `raynox_app` et `raynox_readonly` (§5 de L05), y compris la contrainte d'ajout seul sur la table d'audit.
- Séparer nettement le brouillon de la version publiée (T-03).
- Stocker le motif d'absence de façon à pouvoir le masquer : colonne ou table séparée, vue de diagnostic sans motif.
- Mettre les tables d'authentification dans un schéma séparé, inaccessible à `raynox_readonly`.
- Ajouter un numéro de version (verrouillage optimiste), les contraintes d'intégrité et les transactions de publication et de duplication.
- Préférer la désactivation à la suppression. Éviter `ON DELETE CASCADE` sur les données métier sans décision explicite.
- Prévoir la purge et l'anonymisation automatiques selon les durées de conservation.
- Imposer TLS sur les connexions et limiter le nombre de connexions par rôle.
- Définir la stratégie de sauvegarde : chiffrement, copie hors du fournisseur, test de restauration trimestriel.

## 9. Questions non résolues et décisions du propriétaire

1. Les **managers** voient-ils le motif « maladie », ou seulement « Absent », le motif restant réservé au SUPER_ADMIN ?
2. Le **MFA est-il obligatoire pour les managers** ? L'Agent 5 le recommande, et le juge obligatoire si les managers voient le motif maladie.
3. **Longueur minimale** du mot de passe des salariés : 12 caractères (plus pratique) ou 15 (aligné sur le NIST pour un facteur unique) ?
4. **Durées de session** par rôle, et faut-il autoriser « Rester connecté » pour les salariés ?
5. Qui peut **réinitialiser le mot de passe** d'un salarié (SUPER_ADMIN seul, ou aussi les managers) ? Les salariés ont-ils tous une adresse e-mail ?
6. **Continuité** : que se passe-t-il si le propriétaire, seul SUPER_ADMIN, est indisponible ? Faut-il un compte de secours ou une enveloppe scellée ?
7. Un salarié en **affectation temporaire** voit-il le planning publié du rayon d'accueil ?
8. Comportement d'un planning **modifié après publication** (les salariés voient-ils l'ancienne version jusqu'à la republication ?).
9. Faut-il tronquer l'**adresse IP** dans le journal d'audit ?
10. **Questions pour un juriste ou un DPO** : base légale des données d'absence maladie, durées de conservation, AIPD, information des salariés, consultation du CSE, sous-traitants et transferts hors UE, contenu du registre.

## 10. Prochaines étapes pour l'Agent 5

- Étape 2 : compléter L05 §10 selon la stack retenue (RLS, clés, injection de la chaîne de connexion, previews, CDN, quotas).
- Rédiger L04 (matrice des autorisations) et, avec la BDD, `strategie-protection-donnees.md`.
- Lire en entier le guide ANSSI en vigueur, le référentiel CNIL RH, la recommandation CNIL sur la journalisation et la recommandation CNIL sur le MFA.
- Relire L01, L02, L03 et `contrats-api.md` du point de vue des surfaces d'attaque.
