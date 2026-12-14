# Omnia — suivi des dons et des aides aux familles

[![CI](https://github.com/MaramHadjAli/omnia-charity-tracking/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MaramHadjAli/omnia-charity-tracking/actions/workflows/ci.yml)

Plateforme web d'une association humanitaire tunisienne : elle permet de **suivre chaque aide depuis le dépôt qui la stocke jusqu'à la famille qui la reçoit**, de **prioriser les familles** les plus vulnérables et de **planifier les visites** sur le terrain.

![Page d'accueil](docs/screenshots/accueil.png)

## Le problème résolu

Dans une association qui distribue de la nourriture, des médicaments ou de l'argent, trois questions reviennent sans cesse :

| Question | Ce que fait Omnia |
|---|---|
| Où va mon don ? | Une chaîne de traçabilité relie chaque aide à ses distributions, aux visites et aux familles bénéficiaires. Le tableau de bord d'impact est public. |
| Qui aider en premier ? | Chaque famille reçoit un score de vulnérabilité (taille du foyer, handicap, personne âgée, enfant scolarisé). Une **recommandation explicable** propose les aides à donner, avec le poids et la raison de chaque facteur. |
| Comment organiser les visites ? | Les équipes disposent d'un planning qui classe les familles par vulnérabilité et par proximité. |

## Captures d'écran

Données de démonstration issues de `npm run seed`.

| | |
|---|---|
| ![Tableau de bord public](docs/screenshots/tableau-de-bord.png)<br>**Impact public** : familles, visites, distributions et répartition des aides. | ![Liste des familles](docs/screenshots/familles.png)<br>**Familles** classées par score de vulnérabilité (ADMIN et EMPLOYEE). |
| ![Fiche famille et recommandation](docs/screenshots/fiche-famille-recommandation.png)<br>**Fiche famille** : aides recommandées, avec le poids et la raison de chaque facteur. | ![Chatbot](docs/screenshots/chatbot.png)<br>**Chatbot** : l'explication du score vient du même module de calcul que le reste de l'application. |
| ![Espace administration](docs/screenshots/administration.png)<br>**Administration** : familles, aides, visites et utilisateurs (ADMIN). | |

## Architecture

```mermaid
flowchart LR
  subgraph Navigateur
    SPA["Frontend React 19 + Vite<br/>pages chargées à la demande"]
  end
  subgraph Backend["Backend NestJS 11 — préfixe /api"]
    GUARDS["JwtAuthGuard + RolesGuard<br/>ValidationPipe global"]
    API["Modules métier<br/>family, visit, aid, aid-distribution, deposit,<br/>dashboard, traceability, recommandation, chatbot"]
    CRON["Tâches planifiées à minuit<br/>statistiques, visites, frontières de villes"]
  end
  DB[("MySQL 8")]
  OAI["OpenAI (optionnel)"]
  OSM["Nominatim / OpenStreetMap"]

  SPA -->|"HTTP + JWT"| GUARDS --> API --> DB
  CRON --> DB
  API -.->|"questions hors règles du chatbot"| OAI
  API -.->|"géocodage des visites"| OSM
  CRON -.->|"frontières de villes"| OSM
```

En production, le backend sert aussi le frontend compilé (`frontend/dist`) : un seul processus écoute sur le port 3000 (voir la `Dockerfile`, qui construit le frontend puis le backend).

### Modèle de données

```mermaid
erDiagram
  USER }o--o{ VISIT : "participe"
  FAMILY }o--o{ VISIT : "est visitée lors de"
  FAMILY ||--o{ FAMILY_NEED : "a des besoins"
  FAMILY ||--o| LOCATION : "est localisée"
  VISIT ||--o{ AID_DISTRIBUTION : "livre"
  AID ||--o{ AID_DISTRIBUTION : "est distribuée"
  DEPOSIT ||--o{ AID : "stocke"
  DEPOSIT ||--o{ AID_DISTRIBUTION : "source"
  FAMILY |o--o{ AID_DISTRIBUTION : "bénéficie"
```

### Recommandation explicable

Pour chaque type d'aide qui répond à un besoin de la famille, un score sur 100 est la somme de quatre facteurs. Chacun renvoie son poids, sa contribution et une raison.

| Facteur | Poids | Valeur |
|---|---|---|
| Besoin déclaré | 40 | priorité du besoin (1 à 5) ÷ 5 |
| Vulnérabilité | 20 | score de la famille ÷ 10, plafonné à 1 |
| Aides déjà reçues | 25 | 1 si ce type d'aide n'a jamais été reçu, sinon jours écoulés ÷ 60, plafonné à 1 |
| Stock des dépôts | 15 | stock disponible ÷ quantité suggérée, plafonné à 1 |

Le calcul est un module pur (`src/ai-recommendation/recommendation-engine.ts`), sans accès à la base : les poids sont des constantes nommées, faciles à ajuster.

### Accès par rôle

| Rôle | Pages |
|---|---|
| Public | Accueil, impact, chatbot, contact, mentions légales |
| `USER` | + traçabilité, profil |
| `EMPLOYEE` | + familles, visites |
| `ADMIN` | + administration (familles, aides, visites, utilisateurs) |

L'API est **fermée par défaut** : toute route exige un jeton JWT, sauf celles marquées `@Public()`, et `@Roles()` restreint par rôle.

## Lancement en 3 commandes

Prérequis : **Node.js 20 ou plus** (la CI et la `Dockerfile` utilisent Node 22) et **Docker** avec Compose v2. Sous Windows, démarrez Docker Desktop d'abord.

```bash
npm run setup                                      # crée .env et .env.docker (secrets aléatoires) et installe les dépendances
docker compose up -d --wait mysql && npm run seed # démarre MySQL, crée le schéma et les données de démonstration
npm run dev                                        # API sur :3000 et frontend sur :5173
```

Ouvrez ensuite http://localhost:5173.

- `npm run setup` ne remplace jamais un fichier existant et n'affiche aucun secret.
- MySQL est publié sur le port **3307** de la machine. Si 3000, 3307 ou 5173 sont occupés, libérez-les d'abord.
- `npm run seed` est répétable. `npm run seed:reset` vide les tables avant de re-créer les données.

## Comptes de démonstration

Créés par `npm run seed`. **À ne jamais utiliser en production.**

| Rôle | Email | Mot de passe |
|---|---|---|
| Administrateur | `admin@omnia.org` | `Admin123!` |
| Employé | `worker@omnia.org` | `Worker123!` |
| Utilisateur | `user@omnia.org` | `User123!` |

## Tests et qualité

```bash
npm test               # tests unitaires (repositories mockés)
npm run test:e2e       # tests e2e sur une vraie base MySQL « omnia_test » (MySQL doit tourner)
npm run lint:check     # ESLint sans correction automatique
npm run build          # compilation du backend
cd frontend && npm run lint && npm run build
```

Les tests e2e créent leur propre base `omnia_test` (ils ne touchent jamais à la base de développement). Ils lisent `MYSQL_ROOT_PASSWORD` dans `.env.docker`, ou `E2E_DB_ROOT_PASSWORD` si défini. Ils prouvent notamment qu'un appel anonyme reçoit **401** et qu'un mauvais rôle reçoit **403** sur chaque route protégée.

La CI GitHub Actions (`.github/workflows/ci.yml`) exécute le lint, le build et les tests du backend (avec un service MySQL), puis le lint et le build du frontend.

## Mes améliorations

Travail de la branche `amelioration-v2`, avec des mesures prises avant et après.

| Domaine | Avant | Après |
|---|---|---|
| **Sécurité de l'API** | Écritures anonymes possibles sur `/aid`, `/visit`, `/deposits` et `/location` ; secrets JWT par défaut ; fichiers `.env` suivis par git | Guards globaux (`@Public` / `@Roles`), `ValidationPipe` strict, démarrage refusé sans secrets, `.env` hors du suivi git, tests e2e 401/403 |
| **Recommandation d'aide** | Valeur codée en dur (`food`, `100`) | Score explicable à quatre facteurs, avec raisons et poids, affiché sur la fiche famille |
| **Chatbot** | Explication du score inventée (+25/+20/+10) ; « don » détecté dans « pardon » | Explication dérivée du module de calcul ; détection par mots entiers, insensible aux accents |
| **Tests** | 14 suites unitaires sur 15 en échec | 21 suites, 244 tests unitaires, et 177 tests e2e |
| **Lint** | 2 468 problèmes ESLint (dont les types manquants de `bcrypt` et `passport-jwt`) | 0 problème sur le backend |
| **Performance** | Un bundle de 1 036 kB (304 kB gzip) | Point d'entrée de 245 kB (79 kB gzip) et une page par chunk ; recharts et Leaflet ne sont chargés que par leurs pages |
| **Démarrage** | Ordre piégeux : le seed échouait sur une base vide | `npm run setup`, `npm run seed`, `npm run dev` |
| **CI** | Aucune | GitHub Actions : lint, build et tests des deux projets |

Plusieurs défauts ont été trouvés en chemin et corrigés : l'inscription n'enregistrait pas l'email normalisé (impossible de se reconnecter avec des majuscules), `Visit.endDate` était mal typé, et six modules (traçabilité, planning, vulnérabilité…) n'étaient pas branchés et répondaient 404.

## Limites connues

- **Deux formules de score** coexistent : la fiche famille affiche les facteurs de `VulnerabilityService` (base 10, poids 25/20/10) à côté du score de `common/vulnerability-score.ts` (membres + 1 point par critère), que le tableau de bord, le chatbot et la recommandation utilisent. Il faudrait n'en garder qu'une.
- **Carte des visites** : les tuiles `basemaps.cartocdn.com` exigent désormais une clé API (« API KEY REQUIRED » s'affiche sur la carte). Il faut changer de fournisseur de tuiles dans `frontend/src/pages/VisitsPage.tsx`.
- **Récence des aides** : la recommandation compte aussi les distributions rattachées à une visite planifiée, qui n'ont pas encore eu lieu.
- **Besoins des familles** : l'API permet de les renseigner, mais le frontend n'a pas d'écran pour le faire.
- **Administration des utilisateurs** : `PATCH` et `DELETE /api/user/:id` n'existent pas côté API alors que l'espace admin les appelle.
- **Frontend** : `npm run lint` signale 9 avertissements React (effets de chargement), sans erreur.
- **Secrets historiques** : d'anciens secrets (`.env.docker`, `.notenv`) restent dans l'historique git. Il faut les faire tourner (JWT, MySQL, clé OpenAI).

## Organisation du dépôt

| Dossier | Contenu |
|---|---|
| `src/` | Backend NestJS : un dossier par module métier, `common/` pour le calcul du score |
| `frontend/` | Application React (pages dans `src/pages`, appels API dans `src/services/api.ts`) |
| `test/` | Tests e2e et leur installation (base `omnia_test`) |
| `scripts/` | `setup-env.mjs`, création des fichiers d'environnement |
| `docs/` | Captures d'écran et description des entités exposées |

## Crédits

Projet développé par l'équipe Omnia. Contributeurs d'après l'historique git :

- **MaramHadjAli**
- **KhUssef**

Les améliorations de la branche `amelioration-v2` ont été réalisées avec l'aide de Claude Code (Anthropic).

Aucune licence n'est déclarée (`UNLICENSED` dans `package.json`).
