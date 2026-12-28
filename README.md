# Bearing

Une app de productivité minimaliste pour garder le cap. Sans compte, **tout reste sur ton appareil** (`localStorage`). HTML/CSS/JS pur, sans build ni dépendance, installable comme une app (PWA) et utilisable hors-ligne.

Ce que l'app collecte, et comment l'effacer : [page de confidentialité](privacy.html) (aussi dans paramètres → aide).

## L'essentiel

- **Tâches** : écris-la, Entrée, c'est ajouté. Options (bouton à droite du champ) : répétition, jour, heure et rappels, quantité (« 10 × 100 ml »), lien, catégorie (devinée d'après le titre ; dans le choix, les plus utilisées viennent en premier).
- **Gestes** : toucher = fait · glisser à droite = en cours, puis finie · glisser à gauche = supprimer (avec « annuler ») · **appui long** = la tâche se soulève : relâcher l'ouvre (titre, étapes, réglages), **glisser vers le haut ou le bas la déplace**. Au clavier : Entrée coche, Alt + ↑ / ↓ déplace.
- **Ordre** : à faire puis fait ; dans chaque groupe, l'ordre choisi à la main, sinon l'heure. Une tâche ajoutée ensuite se range après. Les tâches faites sont repliées sous « 3 faites » : toucher la ligne les montre (le choix est gardé).
- **En retard** : une tâche ponctuelle pas faite reste affichée au-dessus de la liste du jour, 30 jours au plus. « aujourd'hui » la remet dans la journée (sa fiche garde le jour prévu au départ), la corbeille la supprime ; les deux s'annulent. Les étapes déjà cochées suivent une tâche qu'on repousse ou qu'on change de jour. Les tâches qui se répètent n'y sont pas.
- **Infos d'une tâche** : dans la liste, seulement l'heure (en rouge si elle est passée) et la catégorie. Avancement, répétition, tenue, report, étapes et lien sont en haut de sa fiche (`taskInfo`).
- **Note** : fiche d'une tâche → note. Texte libre (2 000 caractères), enregistré pendant l'écriture. Elle n'est pas envoyée à Google Agenda ni à Notion.
- **Recherche** : la loupe en haut de l'accueil cherche dans toutes les tâches, passées comprises (titre, étapes, note, catégorie, lien), sans tenir compte des accents. Toucher un résultat ouvre sa fiche, le calendrier à droite va à son jour.
- **Minuteur** : fiche d'une tâche → « se concentrer dessus », de 5 à 60 minutes. Démarrer passe la tâche « en cours » ; réduit, il reste en barre sur l'accueil. Il continue de compter si l'app est fermée, mais la notification de fin ne part que si le téléphone laisse l'app tourner en arrière-plan (elle ne passe pas par le serveur).
- **Le soir** (dès 21 h) : une flèche repousse à demain une tâche pas faite. Sa fiche porte alors « repoussée » (ou « repoussée 3 fois »), en orange, et rappelle le jour prévu au départ.
- **Jour ou semaine** : le bouton « semaine » à côté de la date montre les 7 jours (lundi → dimanche) avec leurs tâches ; flèches ou glisser pour changer de semaine, toucher un jour pour l'ouvrir. La date ouvre le calendrier du mois, en plein écran, avec les tâches de chaque jour (sauf celles de tous les jours).
- **Accueil** : l'anneau autour de la photo montre la part des tâches du jour déjà faites ; la lumière du fond suit l'heure (aube, jour, soir, nuit), mêlée à la couleur de l'app ; un jour sans tâche, la mascotte propose 3 idées à ajouter d'un toucher.
- **Tenue d'une tâche** : la fiche d'une tâche qui se répète dit depuis combien de jours (ou de fois) elle est tenue, et son record. Pour information : ni xp, ni pièces. Les jours non prévus et les jours gelés ne la cassent pas.
- **Retour après une absence** (2 jours ou plus) : la mascotte accueille, dans une position qui dépend de la durée (`BACK`, `MZ_POSE` dans `app.js`).
- **Progression** : xp (tâche +10, étape +2, bonus de série +2 par jour, 20 au plus), 10 rangs de F à Ω, série quotidienne avec gels, paliers et flamme qui évolue, succès et distinctions, récap du dimanche.
- **Pièces et boutique** : des pièces chaque jour d'ouverture ; boost d'xp ×2, coffres (rare bleu, épique violet, légendaire orange), gels de série, couleurs de l'app, **garde-robe** de la mascotte (chapeaux, écharpes, décors : `WEAR` dans `app.js`), portée partout où elle apparaît.
- **Rubriques** : 24 fiches de conseils en 6 rubriques, toutes libres. La fiche du jour en haut, une carte par rubrique ; un quiz s'ouvre quand ses fiches sont lues, puis un coffre.
- **Paramètres** : profil, compte (dont l'état de la sauvegarde, à toucher pour réessayer), connexions, notifications, couleur, sons et animations, données, aide et numéro de version. « Tout effacer » vide l'appareil et déconnecte ; le compte garde sa sauvegarde.
- **Mode calme** (paramètres → sons et animations) : coupe toutes les animations et transitions de l'app (écrans de série, coffres, flammes vivantes, bulle de la barre…). Il s'active aussi tout seul si le téléphone demande moins d'animations. Seules les jauges d'appui maintenu restent, puisqu'elles disent combien de temps tenir.

## Grands écrans

À partir de 744 px de large et 500 px de haut (iPad en portrait compris), l'accueil et le profil sont côte à côte, et la boutique se range en grille (les paramètres passent sur deux colonnes dès 980 px).

- **iPad** : la barre de navigation devient une barre verticale à gauche, avec la même bulle à glisser.
- **Ordinateur** (dès 1100 px, avec une souris) : une vraie barre latérale, avec le nom des onglets et leurs raccourcis.
- **Clavier** : `1` à `4` changent d'onglet, `N` écrit une nouvelle tâche, `/` ou `Ctrl`/`⌘` + `K` ouvre la recherche, `Échap` revient à l'accueil.

## Style

Les couleurs, tailles et arrondis sont des variables en haut de `style.css` : s'en servir plutôt que d'écrire une valeur.

- **Texte** : 8 tailles, `--fs-1` (.7rem) à `--fs-8` (2.6rem), plus `--fs-big` et `--fs-huge` pour les grands nombres des écrans de fête.
- **Arrondis** : `--r-1` à `--r-5`, et `--r-pill`.
- **Couleurs** : fonds, traits et textes neutres, puis celles qui ont un sens (`--danger`, `--ok`, `--warn`, `--coin`, `--pink`, `--ice`). Le **rouge** ne sert qu'au retard, aux erreurs, à la suppression et au point « nouveau ». Seuls les dessins (coffres, flammes, médailles, mascotte) gardent leurs propres teintes.

## Dessins

Tout est du SVG écrit dans `app.js`, sans image à télécharger.

- **Coffres** : les tracés des icônes `ChestRare`, `ChestEpic` et `ChestLegend` (`icons.js`) en vraie 3D, mate et sans contour, rendus d'avance dans `chests/`. L'ouverture joue une bande de 14 images par rareté (`chestFrames`) ; les petites images servent à la boutique, au parcours et à l'annonce.
- **Mascotte** : `mascotSvg`, ses positions `MZ_POSE` et ses tenues `WEAR`.
- **Flamme** : `FLAME` (couleurs de chaque palier) et `flameSvg`. Deux formes, la flamme et son cœur, que `LIVE` fait onduler doucement ; `runBlaze` joue l'arrivée d'un nouveau jour de série : des braises se rassemblent, prennent feu, et la flamme jaillit. Les jours d'évolution, la flamme d'avant se transforme : silhouette de lumière qui bascule entre deux formes de plus en plus vite, puis embrasement dans les nouvelles couleurs et nouveau nom.

## Rappels

Rien à régler, on les accepte ou on les refuse : rappels à 9 h, 14 h et 19 h, ton adapté à la situation (série en danger, xp à récolter…), silence dès qu'une tâche est cochée. Les tâches à heure fixe ont leurs propres rappels (à l'heure, 5 min… 1 semaine avant). Messages et moteur : `reminders.js`, partagé par la page, le service worker et le serveur.

Pour des notifications à l'heure même app fermée (iPhone compris, iOS 16.4+ avec l'app sur l'écran d'accueil), un petit serveur les envoie : `push/`, un Cloudflare Worker (Web Push chiffré et signé VAPID à la main, `push/webpush.js`). Sans lui, l'app retombe sur les rappels du téléphone seul (Periodic Background Sync sur Android, sinon tant que l'app est ouverte).

## Amis et compte (facultatif)

Connexion avec Google (seul l'identifiant anonyme du compte est gardé), pseudo, sauvegarde synchronisée entre appareils, amis par lien d'invitation ou `@pseudo`, séries à deux, quêtes à deux, encouragements, tâches proposées, gels offerts.

**Offrir un gel de série** : profil d'un ami → offrir un gel. On donne un des siens, sinon il coûte 50 pièces ; 1 par jour et par ami. L'ami le reçoit à sa prochaine ouverture, et il sert aussitôt si sa série vient d'être coupée. Réserve pleine (2) : il attend sur le serveur, 2 au plus. Routes `/gift` et `/gift/claim`.

**Suggestions d'amis** : l'onglet amis propose jusqu'à 6 amis de tes amis, classés par nombre d'amis en commun (seul ce nombre est montré). « + » envoie une demande, « × » masque la suggestion pendant 90 jours. Ne sont jamais proposés : les demandes en cours, quelqu'un qui a refusé ta demande il y a moins de 30 jours, ni ceux qui ont coupé paramètres → compte → suggestions d’amis. Serveur : `suggestions()` dans `push/social.js`, routes `/friend/hide` et `/privacy`.

**Classement de la semaine** : l'xp gagnée depuis lundi, toi et tes amis. Seule compte l'xp gagnée soi-même (tâches, étapes, série, fiches, quiz, quêtes) : **ni l'xp des coffres, ni le bonus des boosts**. L'app tient pour cela un journal à part (`S.lbLog`), envoyé au serveur dans le profil public ; décocher une tâche retire aussi son xp du classement.

Côté serveur, tout vit dans le même Worker (`push/social.js`) : limites de débit, sessions qui expirent, garde-fous contre le spam.

**Deux appareils** : si chacun a changé des choses de son côté (hors ligne, par exemple), les deux versions sont fusionnées tâche par tâche à partir de la dernière version commune (`merge.js`, copie locale `bearing:base`). Un ajout n'est jamais perdu, une suppression est respectée sauf si l'autre appareil a modifié la tâche entre-temps, et l'xp n'est pas comptée deux fois.

## Google Agenda et Notion (facultatif)

- **Sans compte** : fiche d'une tâche → quand → « ajouter à google agenda » ouvre Google Agenda avec la tâche déjà remplie (répétition comprise). C'est une copie : elle ne suit pas les changements.
- **Avec un compte** : paramètres → connexions. Les tâches partent toutes seules à chaque sauvegarde, dans un agenda « Bearing » à part et / ou un tableau « Bearing » dans Notion. Ajout, modification, tâche unique cochée et suppression suivent. **Sens unique** : ce qui est changé là-bas ne revient pas dans Bearing.
- Une tâche qui se répète est un évènement répété dans l'agenda (ses jours cochés n'y sont pas marqués) et une seule ligne dans Notion, à sa prochaine date à faire. Les tâches uniques passées depuis plus de 7 jours ne sont pas envoyées.
- Code : `cal.js` (tâche → évènement ou ligne), `push/links.js` (connexions et envoi par petits lots, le reste toutes les 5 minutes). Tests : `cd push && npm test`.

**Mise en service** (une fois). Chaque connexion n'apparaît dans l'app que si ses secrets existent dans GitHub (Settings → Secrets and variables → Actions) ; relancer ensuite le workflow « Deploy push server ». Adresse de retour à déclarer des deux côtés : `https://bearing-push.bearing.workers.dev/link/cb`.

- *Google* : dans le projet Google Cloud de la connexion, activer « Google Calendar API », ajouter l'autorisation `calendar.app.created` à l'écran de consentement, l'adresse de retour à l'identifiant client existant, puis mettre son code secret dans `GOOGLE_CLIENT_SECRET`. Écran de consentement publié (« en production ») : en mode test, Google coupe la connexion au bout de 7 jours.
- *Notion* : créer une intégration publique (OAuth) avec l'adresse de retour et les droits lire, modifier et insérer du contenu, puis mettre `NOTION_CLIENT_ID` et `NOTION_CLIENT_SECRET`.

## Sécurité

- **Content Security Policy** dans `index.html` : scripts de l'app seulement (le petit script en ligne du `<head>` est autorisé par son empreinte SHA-256, **à recalculer s'il change**), connexions vers l'app et le serveur push/comptes, images `data:` / `blob:` pour les photos. Styles en ligne permis (l'app pose couleurs et positions dans des attributs `style`).
- Liens des tâches en `https` uniquement, ouverts sans « referrer ». Données importées et sauvegardes nettoyées champ par champ (`sanitize`).

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `style.css`, `app.js` | l'app |
| `privacy.html` | page de confidentialité |
| `dashboard.html`, `dashboard.js` | tableau de bord privé des joueurs (`push/stats.js`) : ajouter le secret `ADMIN_KEY` au dépôt (16 caractères au moins), relancer « Deploy push server », puis ouvrir la page et entrer la clé. Seuls les comptes connectés y figurent |
| `reminders.js` | moteur des rappels (page, service worker, serveur) |
| `steps.js`, `tips.js`, `sfx.js`, `icons.js` | catégories devinées, fiches et quiz, sons Web Audio, icônes |
| `chests/` | images des coffres (3D rendue d'avance) ; pour les refaire : `cd tools/chests && npm i three three-bvh-csg three-mesh-bvh esbuild playwright && npx esbuild model.js --bundle --minify --outfile=model.min.js && node render.js && python3 pack.py` (Pillow) |
| `cal.js` | une tâche en évènement d'agenda ou en ligne Notion (page et serveur) |
| `merge.js` | fusion de deux sauvegardes modifiées en parallèle |
| `sw.js` | hors-ligne et rappels en arrière-plan (augmenter `VERSION` à chaque mise en ligne) |
| `push/` | serveur Cloudflare : notifications, comptes, amis, connexions |

## Mettre en ligne

**App (GitHub Pages)** : Settings → Pages → Source : GitHub Actions. `.github/workflows/pages.yml` publie à chaque push sur `main`. En local : `python3 -m http.server` puis http://localhost:8000.

**Serveur push** (une fois) : compte Cloudflare gratuit, jeton d'API « Edit Cloudflare Workers », puis secrets GitHub `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`. `.github/workflows/push.yml` déploie `push/` et affiche l'adresse à mettre dans `PUSH_URL` (`app.js`) — et dans `connect-src` de la CSP si elle change.

**Connexion Google** (une fois) : dans Google Cloud Console, écran de consentement OAuth et identifiant client « application Web » (origine `https://matthicode.github.io`, redirection `https://matthicode.github.io/Bearing/`), à mettre dans `GOOGLE_ID` (`app.js`) et `GOOGLE_CLIENT_ID` (`push/wrangler.toml`). La page `privacy.html` peut servir de lien « règles de confidentialité » de l'écran de consentement.

## Crédits

- Icônes [Papicons](https://icons.papillon.bzh) (Tom Things pour Papillon, MIT © 2025 Association Papillon), reprises dans `icons.js` avec leur licence. Flamme, jeton, coffres et mascotte propres à Bearing.
- Police **Collab Sans** (Yugal, d'après Inter — https://github.com/yugalone/collab-sans), SIL Open Font License 1.1 (`fonts/OFL.txt`).
