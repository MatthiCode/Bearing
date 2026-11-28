# Bearing

Une app de productivité minimaliste pour garder le cap. Pas de compte, pas de serveur : **tout est enregistré en local** dans ton navigateur (`localStorage`). HTML/CSS/JS pur, sans build, installable comme une app (PWA) et utilisable hors-ligne.

## Fonctionnement

- **Profil** : pseudo, photo, bannière et un **objectif principal** toujours visible.
- **Tâches** : écris-la, elle est ajoutée à aujourd'hui. Les options en dessous règlent la répétition (une fois / jour / semaine / mois), l'heure et le jour.
- **Gestes** : appui = fait · **appui long** = compartimenter en sous-tâches · **glisser à gauche** = poubelle (avec « Annuler »).
- **Tracker** : grille d'activité sur un an, façon GitHub, et **série** de jours consécutifs (avec record).
- **Expérience** : tâche terminée +20 XP, sous-tâche +5 XP, bonus de série (+5 × nombre de jours, plafonné à 50) dès le 2ᵉ jour d'affilée.
  L'XP se **récolte en maintenant l'appui 1,5 s** sur le bouton qui pulse.
- **Rangs** : 10 rangs, d'Égaré (0 XP) à Cap Nord (12 000 XP). Les seuils et les gains sont des constantes en haut de `app.js`.
- **Rappel quotidien** (réglages) : une notification pour te rappeler de te connecter.

## Mettre en ligne (GitHub Pages)

1. Fusionne la branche dans `main`.
2. Sur GitHub : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` publie l'app à chaque push sur `main` : `https://<utilisateur>.github.io/Bearing/`.

Pour l'essayer en local : `python3 -m http.server` puis http://localhost:8000.

## Tes données

Elles ne quittent jamais l'appareil. Elles sont donc propres à chaque navigateur : utilise **Réglages → Exporter / Importer** pour sauvegarder ou changer d'appareil. Vider les données du site efface la progression.

## À propos des notifications

Une page web ne peut pas planifier une notification exacte quand elle est fermée sans serveur de push. Ce que fait Bearing :

- **Android / Chrome, app installée** : le navigateur réveille périodiquement l'app (Periodic Background Sync) ; le rappel arrive donc même app fermée, mais l'heure est **approximative**.
- **Ailleurs** : le rappel est envoyé à l'heure choisie tant que l'app reste ouverte en arrière-plan.
- **iPhone** : ajoute d'abord l'app à l'écran d'accueil (Partager → Sur l'écran d'accueil), sinon les notifications ne sont pas disponibles.

Dans tous les cas, le rappel n'est envoyé que si tu ne t'es pas déjà connecté (ou n'as rien coché) aujourd'hui. Pour un rappel à l'heure exacte quel que soit l'appareil, il faudrait un petit service de push côté serveur.
