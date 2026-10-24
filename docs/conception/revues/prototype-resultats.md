# Phase 0 — Résultats du prototype

Rédigé par l'**Agent 0 (Orchestrateur)** le 2026-10-24, d'après le rapport de la page de test (exporté en PDF par le propriétaire, aucune valeur sensible : cookies, jetons et adresses IP masqués par la page).

## Résultats automatiques (page de test, 1er passage)

| # | Test | Résultat | Ce que cela prouve |
|---|---|---|---|
| 1 | Réveil (`/api/proto/health`) | ✔ (0,7 s, serveur déjà éveillé) | La requête signée par Netlify est acceptée par l'API |
| 2 | Cookie CSRF | ✔ | Un `Set-Cookie` de Django traverse le proxy ; cookie `__Host-csrftoken` reçu |
| 3 | Connexion factice | ✔ | Cookie de session posé, **illisible par la page** (HttpOnly effectif) |
| 4 | Session renvoyée (`/me`) | ✔ | **Le cookie de session revient à l'API à travers le proxy** (cœur de RB-17) |
| 5 | Écriture avec jeton CSRF | ✔ | CSRF de Django fonctionnel derrière le proxy (cas autorisé) |
| 6 | Écriture sans jeton CSRF | ✔ (403 `CSRF_FAILED`) | CSRF refuse bien l'écriture non protégée, et le refus vient du CSRF, pas de la signature |
| 7 | En-têtes vus par Django | ✔ | `x-nf-sign` présent et **valide** ; `Host` = hôte Render ; `x-forwarded-proto: https` ; IP client fournie par `x-nf-client-connection-ip` |
| 8 | Droits de la base (`/db-check`) | ? À vérifier (`DATABASE_URL_NOT_SET`) | Volontairement non configuré ; DDL refusé déjà prouvé en SQL (V-03 à V-05) |
| 9 | Déconnexion | ✔ | La session est supprimée à travers le proxy |
| 10 | Pas de cache | ✔ (10 réponses en `no-store`) | Aucune réponse d'API mise en cache par Netlify |

Vérifications faites par le propriétaire dans Neon (scripts `prototype/db/`) : déclarées conformes. Accès direct à l'API Render sans signature : 403 observé dans les journaux Render.

## Analyse de l'orchestrateur

- **RB-17 est levé pour l'essentiel** : le cookie traverse le proxy dans les deux sens (tests 2 à 4 et 9), le CSRF fonctionne (5, 6), la signature est vérifiée (7), aucune mise en cache (10).
- Les attributs sont en grande partie prouvés indirectement : le navigateur n'accepte un cookie au préfixe `__Host-` que s'il est `Secure`, avec `Path=/` et sans `Domain`, et la page n'a pas pu lire le cookie de session (`HttpOnly`). **Reste à constater `SameSite=Strict`** dans les outils du navigateur.
- **Apport pour la phase 1** (P-08) : derrière le proxy signé, l'IP du client est disponible dans `x-nf-client-connection-ip`, fiable uniquement une fois `x-nf-sign` vérifié. La limitation de débit par IP pourra s'appuyer dessus, en plus de la limite par compte.

## Reste à faire

1. ~~Constater `SameSite=Strict`~~ **Fait** : confirmé par le propriétaire dans les outils du navigateur pour `__Host-sessionid` et `__Host-csrftoken`. **RB-17 est levé.**
2. ~~Test du réveil réel (P-04)~~ **Fait** : après plus de 20 min sans visite, réponse en **33,4 s** et 2 tentatives. 1re tentative : **504 au bout de 29,1 s** (le proxy Netlify abandonne vers 26 s pendant que Render démarre) ; 2e tentative : **200 en 3,2 s**. Cela confirme la conception des contrats d'API (§4.2) : écran « Démarrage du serveur… », réessai automatique côté interface, et écritures rejouables sans doublon (clé d'idempotence). Le 504 est attendu, ce n'est pas une panne.
3. Facultatif : téléphone (6-19), deux navigateurs (6-17), lien externe (6-16).
4. ~~**Étape 8 : tout supprimer**~~ **Fait le 2026-10-24** par le propriétaire : nettoyage Neon puis suppression du projet, service Render, site Netlify et secret de signature supprimés. Les tests manuels facultatifs 6-16, 6-17 et 6-19 n'ont pas été faits ; ils seront repris en phase 1 sur la vraie application.

## Conclusion

**Phase 0 réussie.** L'architecture gratuite Netlify Free + Render Free + Neon Free, avec proxy signé et session Django en cookie `__Host-` `HttpOnly` `Secure` `SameSite=Strict`, est validée. Temps de réveil mesuré : environ 33 s (504 du proxy puis réessai).
