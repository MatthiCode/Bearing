# Bearing

Une app de productivité minimaliste pour garder le cap. Pas de compte, pas de serveur : **tout est enregistré en local** dans ton navigateur (`localStorage`). HTML/CSS/JS pur, sans build, installable comme une app (PWA) et utilisable hors-ligne.

## Fonctionnement

L'écran principal ne montre que l'essentiel : un « bonjour / bonsoir » avec ton prénom en titre et ta photo de profil à côté (touche-la pour modifier ton profil), ton objectif, la date, la zone d'écriture et tes tâches. Le reste passe par la **barre de navigation flottante** en bas : tâches, rubriques, progrès (la flamme, avec ta série) et paramètres. Elle est en « verre liquide » : la bulle s'étire d'un onglet à l'autre comme une goutte, on peut aussi la faire glisser du doigt, et la barre ondule à chaque changement (sur Chrome / Android, le verre déforme en plus ce qui passe dessous). Le bouton « retour » d'Android ramène à l'écran des tâches.

- **Tâches** : écris-la et appuie sur Entrée, elle est ajoutée à aujourd'hui. Le bouton ⟲ à droite ouvre les options : répétition (une fois / jour / semaine / mois), heure et jour. La date en haut à droite ouvre le calendrier pour consulter un autre jour : un point sous chaque jour qui a des tâches ponctuelles (les tâches répétées ne comptent pas ; point creux = tout est fait), flèches ou glisser pour changer de mois.
- **Gestes** : appui = fait · **appui long** = modifier la tâche (titre, lien, répétition, jour, heure, catégorie, étapes) · **glisser à gauche** = poubelle (avec « annuler »).
- **Paramètres** (dernier onglet) : le profil (touche la carte pour modifier pseudo, cap, photo et bannière), les rappels (activer / désactiver, rythme, heure, tester), la **couleur de l'app**, les vibrations, les sons, « revoir le tuto » et les données (exporter, importer, tout effacer). « Tout effacer » demande de **rester appuyé 3 secondes** : une jauge se remplit, et un simple toucher n'efface rien.
- **Vibrations** : un petit tic à chaque toucher (boutons, onglets, profil, interrupteurs, liens…), et des retours plus marqués pour les moments forts. Sur iPhone, un interrupteur invisible est glissé dans chaque bouton pour que le doigt déclenche le tic (seule façon permise par Safari) ; celui de « vibrations » reste actif même éteint, pour sentir aussi la réactivation.
- **Sons** : de petits effets sonores, générés à la volée (Web Audio, aucun fichier) : tâche cochée / décochée, étape, ajout, suppression, report à demain, annulation, un tic par palier quand une tâche glisse, changement d'onglet, récolte d'xp (qui monte pendant l'appui), série, rang, succès, action impossible. Coupables dans les paramètres ; sur iPhone ils suivent le mode silencieux et ne coupent pas la musique. Code dans `sfx.js`.
- **Le soir** : à partir de 21 h, une petite flèche apparaît sur les tâches du jour pas encore faites ; la toucher les repousse à demain ; un message en bas permet d’annuler pendant 3 secondes (un petit anneau dans le bouton montre le temps qui reste). Une tâche hebdo ou mensuelle saute aujourd'hui et revient demain, une seule fois. Pas de flèche sur les tâches quotidiennes : elles reviennent demain de toute façon.
- **Liens** : une tâche peut avoir un lien (cours, document, vidéo…), à la création (bouton ⟲ → lien), dans « modifier la tâche », ou simplement collé dans le titre. Le site s'affiche sous la tâche ; le toucher ouvre le lien sans cocher la tâche.
- **Catégories** : sport, santé, études, travail, maison, social, finances, perso. La catégorie est devinée d'après le titre (« courir 5 km » → sport, « réviser les maths » → études) ; on peut la choisir à la création (bouton ⟲ → catégorie) ou la changer d'un appui long. Mots-clés dans `steps.js`.
- **Suggestions d'étapes** : en compartimentant, l'app propose des étapes selon le titre (révisions, ménage, courses, sport, CV, mail, voyage…) ; un appui les ajoute, « tout ajouter » les prend toutes. Quand une nouvelle tâche est reconnue, un petit message propose de la découper. Tout est local : règles et mots-clés dans `steps.js`.
- **Pièces et boutique** : les pièces se gagnent **seulement en ouvrant l'app chaque jour** : 10 pièces le premier jour, puis +2 par jour d'affilée, jusqu'à 30 par jour. Un message les annonce à la première ouverture de la journée. Cocher des tâches et débloquer des succès ne rapporte plus de pièces. La boutique s'ouvre en **pleine page** depuis l'onglet progrès (ligne « boutique », avec le solde), avec un bouton « retour » en haut. On y trouve :
  - le **gel de série** (50 pièces, 2 au maximum) : si tu rates un jour, un gel est utilisé tout seul et ta série continue. Le jour gelé ne compte pas dans la série, mais ne la casse pas ; il apparaît avec un contour bleu glacé dans la grille d'activité ;
  - les **couleurs de l'app** : 120 pièces chacune. Le noir est gratuit, et une couleur choisie avant la boutique reste offerte.
  Chaque achat demande une confirmation qui montre le prix et ce qu'il restera. Pour valider, il faut **maintenir le bouton 1,5 seconde** : une jauge se remplit sous le doigt, avec de petites vibrations. Un simple toucher n'achète rien et rappelle qu'il faut maintenir.
  **Code promo** (en bas de la boutique) : « Freebearing », en majuscules ou en minuscules, rend tout ce qui est payant gratuit sur l'appareil : toutes les couleurs, des gels de série toujours rechargés (jusqu'à 2 jours manqués d'affilée), sans confirmation. Il se **désactive** depuis la même section : ligne « désactiver Freebearing », sur le modèle de « tout effacer », qu'il faut **maintenir 2,5 secondes** : les couleurs et gels offerts ne le sont plus (la couleur active repasse au noir si elle n'avait pas été achetée), mais ce qui a été payé en pièces reste, y compris les gels qu'on avait avant d'activer le code.
- **Couleur de l'app** (paramètres → couleur) : noir (d'origine), violet, bleu nuit, vieux rose, sable ou lagon. Les couleurs verrouillées montrent leur prix ; les toucher propose de les acheter. La couleur choisie remplace le blanc partout où quelque chose est « rempli » : boutons principaux, onglet actif, barre d'xp, grille d'activité, interrupteurs, calendrier, catégories. Les fonds deviennent aussi légèrement teintés. Le texte reste blanc, et le rouge (action impossible) et le vert (tuto) gardent leur sens. Les teintes sont définies dans `style.css` (`:root[data-theme]`).
- **Fenêtre profil** : un aperçu en direct, comme dans l'onglet progrès (bannière, photo, pseudo, rang), qui se met à jour pendant la saisie. Toucher la photo (pastille appareil photo) pour en ajouter une ou la recadrer. Pseudo et cap sont regroupés dans une seule carte, avec un compteur de caractères qui s'affiche pendant la saisie, et un grand bouton « enregistrer ». Toucher la bannière ouvre son menu (et le referme) : une rangée de pastilles pour lui donner une **couleur unie** à la place d'une image, et un bouton « choisir une image » (ou « recadrer l'image ») : 8 couleurs, plus une couleur au choix (pastille arc-en-ciel) et le fond par défaut.
- **Photo et bannière** : après le choix d'une image, un écran de recadrage s'ouvre : glisser pour déplacer, pincer (ou curseur, molette, double-tap) pour zoomer. Toucher une image déjà en place permet de la recadrer ; « autre image » pour la changer, « retirer » pour l'enlever. Une image de bannière n'est plus rognée d'office : elle s'affiche **en entier**, et les bords vides sont remplis par une copie floutée et assombrie de la même image. On peut toujours zoomer pour remplir tout le cadre. La bannière est enregistrée en 1500×500 (format 3:1, le même qu'à l'affichage, donc ce qu'on recadre est exactement ce qu'on voit) et la photo de profil en 384×384. Les images sont réduites par étapes successives avec un lissage de haute qualité, pour éviter le grain et le flou.
- **Couleur** : l'app reste noir et blanc, sauf un rouge discret quand une action est impossible (cocher un autre jour que le jour même, image illisible, fichier invalide, notifications refusées…) : croix rouge dans le message et l'élément touché secoue en rouge.
- **Rubriques** : 24 fiches de conseils de productivité, rangées en 6 rubriques (passer à l'action, concentration, organisation, habitudes, énergie, état d'esprit), avec un conseil du jour. Chaque fiche se lit en 1 à 2 minutes et se termine par un « à essayer » ; certaines proposent d'ajouter directement la tâche correspondante (« marcher 10 minutes » chaque jour, « faire ma revue de la semaine »…). Chaque fiche s'ouvre en **pleine page**, écrite en grand, avec un titre bien marqué, une première phrase mise en avant et l'encadré « à essayer ». En bas, « fiche suivante » enchaîne directement sur la fiche d'après en revenant en haut de la page, avec son titre affiché dessous. Le bouton « retour » d'Android ferme la fiche. Les boutons des rubriques ont tous la même forme, une pilule : blanche pour l'action principale, grise pour les autres. Les fiches lues sont cochées. Contenu dans `tips.js`.
- **Progression** (onglet progrès) : profil (pseudo, photo, bannière), rang, série et record, grille d'activité sur un an façon GitHub.
- **Expérience** : tâche terminée +20 XP, étape +5 XP, bonus de série (+5 × nombre de jours, plafonné à 50) dès le 2ᵉ jour d'affilée. L'XP se **récolte en maintenant l'appui 1,5 s** sur le bouton qui pulse.
- **Succès** : 99 succès à débloquer, rangés par thème (débuts, tâches, constance, intensité, sport, catégories, rangs, rubriques, collection). Le thème sport s'enchaîne : première tâche sport, 5, 10, 25… jusqu'à 250, « tac, tac, tac » (3 tâches sport le même jour), 3 puis 5 jours de sport dans la semaine, 7 puis 30 jours d'affilée. Bouton « succès » dans le panneau de progression : il ouvre une **pleine page** (bouton « retour » en haut, ou le geste retour d'Android) où chaque succès affiche sa description, sa progression ou sa date de déblocage. Chaque catégorie se **plie et se déplie** d'un toucher sur son titre, qui montre aussi combien de ses succès sont débloqués (« 4/14 ») ; les catégories pliées le restent à la prochaine ouverture (mémorisé sur l'appareil, hors sauvegarde). Un petit message apparaît à chaque déblocage. Catalogue et conditions : tableau `ACH` en haut de `app.js`. Les succès déjà mérités par une ancienne sauvegarde sont débloqués au chargement.
- **Série +1** : à la première tâche cochée de la journée, une popup s'ouvre : la flamme s'allume et le compteur passe de n à n + 1. Elle revient chaque fois que la journée s'allume (même après avoir décoché puis recoché), et toucher le compteur de série dans le panneau la rejoue.
- **Rangs** : 10 rangs, d'Égaré (0 XP) à Cap Nord (12 000 XP). Seuils et gains : constantes en haut de `app.js`.
- **Tuto** : à la toute première ouverture. D'abord l'installation sur l'écran d'accueil (bouton « ajouter » sur Chrome / Android, étapes sur iPhone), puis un **tour guidé actif de toute l'app**, sur le vrai écran : écrire une tâche, ouvrir ses options, l'ajouter, la découper en étapes (appui long, suggestion), la cocher, récolter l'xp, ouvrir le calendrier et changer de jour, créer son profil (pseudo, cap), ouvrir les progrès (série, rang, succès, activité), les rubriques (conseil du jour, une rubrique), les paramètres (rappels), et le glisser pour supprimer. L'élément à toucher est entouré d'un fin contour vert (le seul vert de l'app) et une bulle dit quoi faire ; l'étape avance toute seule quand c'est fait, y compris dans les fenêtres. « passer le tuto » est toujours possible ; s'il est interrompu, il reprend à la même étape. Les utilisateurs qui avaient déjà un pseudo ne le voient pas. Pour revoir le tuto à tout moment : onglet paramètres → « revoir le tuto », sous sa forme en diapos (installation, tâches et gestes, série et xp, rubriques, rappels).
- **Écran d'accueil** : ouverte dans le navigateur, l'app propose à chaque ouverture de s'ajouter à l'écran d'accueil (bouton « ajouter » en un clic sur Chrome / Android, sinon les étapes à suivre, avec celles de Safari sur iPhone et iPad). Ouverte depuis l'icône, elle propose les rappels à la place.
- **iPhone / iPad** : l'interface s'adapte à la taille de l'écran. Sur iPad en paysage (ou grand écran), la progression reste affichée dans une colonne à droite.

## Rappels façon Duolingo

Réglages dans l'onglet paramètres : **rythme** doux (2 par jour), régulier (3) ou insistant (5), à partir de l'heure choisie.

- Le ton dépend de ta situation : message du matin, relance avec le nom de ta prochaine tâche, **série en danger** le soir (plus pressant après 21 h), XP à récolter, puis un ton de plus en plus inquiet si tu disparais plusieurs jours. Après 14 jours d'absence, plus aucun rappel.
- Dès que tu as coché quelque chose dans la journée, les rappels s'arrêtent.
- Dans l'app, un petit mot d'encouragement apparaît quand tu termines ta journée ; les caps de série (3, 7, 14, 30 jours…) ont un message spécial dans la popup de série.
- Les messages sont dans `reminders.js` (moteur partagé par la page et le service worker).

**Limite à connaître** : sans serveur de push, une page web ne peut pas programmer de notification à heure fixe quand elle est fermée.

| Appareil | Rappels |
| --- | --- |
| Android + Chrome, app installée | même app fermée, heure approximative (Periodic Background Sync) |
| iPhone / iPad (app ajoutée à l'écran d'accueil) | tant que l'app tourne en arrière-plan |
| Ordinateur | tant que l'onglet reste ouvert |

Pour des rappels à l'heure exacte partout, il faut un service de push côté serveur.

## Mettre en ligne (GitHub Pages)

1. Fusionne la branche dans `main`.
2. Sur GitHub : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` publie l'app à chaque push sur `main` : `https://<utilisateur>.github.io/Bearing/`.

Pour l'essayer en local : `python3 -m http.server` puis http://localhost:8000.

## Icônes

Icônes [Papicons](https://icons.papillon.bzh) (paquet npm `@getpapillon/papicons`), dessinées par Tom Things pour Papillon, sous licence MIT © 2025 Association Papillon. Seules les icônes utilisées sont reprises, dans `icons.js` (avec la licence). La flamme de série est propre à Bearing : Papicons n'en a pas.

## Tes données

Elles ne quittent jamais l'appareil. Elles sont donc propres à chaque navigateur : utilise **Réglages → Exporter / Importer** pour sauvegarder ou changer d'appareil. Vider les données du site efface la progression.

## Police

L'app utilise **Collab Sans** (Yugal, d'après Inter de Rasmus Andersson — https://github.com/yugalone/collab-sans), sous licence SIL Open Font License 1.1 (`fonts/OFL.txt`). Les fichiers d'origine sont repris tels quels, pour les graisses utilisées (200 à 700), et gardés hors ligne par le service worker.
