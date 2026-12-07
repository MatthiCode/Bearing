/* Bearing — suggestions automatiques d'étapes pour compartimenter une tâche.
   Tout est local : on reconnaît des mots-clés dans le titre et on propose un découpage type.
   {x} est remplacé par l'objet de la tâche (le titre sans son verbe), ex. « réviser les maths » → « les maths ». */
(function (root) {
  'use strict';

  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();

  // Du plus précis au plus général : la première règle qui correspond l'emporte.
  const RULES = [
    { k: ['ecrire un mail', 'ecrire un email', 'envoyer un mail', 'envoyer un email', 'mail a', 'mail au', 'mail pour', 'email a', 'email au'], s: ['noter le but du message', 'écrire le brouillon', 'ajouter les pièces jointes', 'relire', 'envoyer'] },
    { k: ['mail', 'email', 'courriel', 'repondre', 'boite de reception', 'inbox'], s: ['ouvrir la boîte de réception', 'supprimer l’inutile', 'répondre aux urgents', 'classer le reste', 'noter les actions à faire'] },
    { k: ['menage', 'nettoyer', 'nettoyage', 'faire le propre'], s: ['ranger ce qui traîne', 'dépoussiérer', 'passer l’aspirateur', 'laver le sol', 'sortir les poubelles'] },
    { k: ['ranger', 'rangement', 'trier', 'desencombrer'], s: ['tout sortir', 'trier : garder, donner, jeter', 'nettoyer l’espace', 'remettre en place', 'évacuer ce qui part'] },
    { k: ['lessive', 'linge', 'machine a laver'], s: ['trier le linge', 'lancer la machine', 'étendre', 'plier', 'ranger'] },
    { k: ['vaisselle'], s: ['débarrasser', 'remplir le lave-vaisselle ou laver', 'essuyer', 'ranger', 'nettoyer l’évier'] },
    { k: ['courses', 'supermarche', 'faire les achats'], s: ['vérifier le frigo et les placards', 'écrire la liste', 'prendre les sacs', 'faire les courses', 'ranger les courses'] },
    { k: ['cuisiner', 'cuisine', 'recette', 'repas', 'diner', 'dejeuner', 'meal prep'], s: ['choisir la recette', 'vérifier les ingrédients', 'préparer les ingrédients', 'cuisiner', 'ranger et nettoyer'] },
    { k: ['demenag', 'carton'], s: ['faire l’inventaire', 'trouver des cartons', 'emballer pièce par pièce', 'étiqueter les cartons', 'réserver le transport'] },
    { k: ['bricol', 'reparer', 'monter le', 'monter la', 'monter un', 'peindre', 'peinture'], s: ['lister le matériel', 'acheter ce qui manque', 'préparer l’espace', 'faire le travail', 'nettoyer et ranger les outils'] },
    { k: ['jardin', 'plantes', 'tondre', 'arroser'], s: ['sortir les outils', 'désherber', 'tondre ou tailler', 'arroser', 'ranger les outils'] },

    { k: ['reviser', 'revision', 'examen', 'partiel', 'controle', 'interro', 'bac'], s: ['relire le cours', 'faire une fiche résumé', 'apprendre les points clés', 'faire des exercices', 'corriger ses erreurs'] },
    { k: ['devoir', 'exercice', 'dm '], s: ['relire la consigne', 'revoir le cours', 'faire un brouillon', 'rédiger', 'relire'] },
    { k: ['expose', 'presentation', 'oral', 'slides', 'diaporama', 'powerpoint'], s: ['définir le message principal', 'faire le plan', 'rassembler les sources', 'créer les slides', 'répéter à voix haute'] },
    { k: ['lire', 'lecture', 'livre', 'chapitre', 'roman'], s: ['choisir un moment calme', 'lire la première partie', 'noter les idées clés', 'finir la lecture', 'résumer en 3 phrases'] },
    { k: ['apprendre', 'cours en ligne', 'formation', 'tuto', 'langue', 'anglais', 'espagnol', 'vocabulaire', 'duolingo'], s: ['choisir la leçon', 'regarder ou lire la leçon', 'prendre des notes', 'pratiquer', 'réviser le lendemain'] },

    { k: ['cv', 'lettre de motivation', 'candidature', 'postuler', 'job', 'stage', 'alternance', 'emploi'], s: ['lire l’offre en détail', 'adapter le cv', 'écrire la lettre', 'relire', 'envoyer et noter la date de relance'] },
    { k: ['entretien'], s: ['se renseigner sur l’entreprise', 'préparer ses réponses', 'préparer ses questions', 'choisir la tenue', 'vérifier le trajet ou le lien'] },
    { k: ['reunion', 'meeting', 'call', 'visio'], s: ['définir l’objectif', 'préparer l’ordre du jour', 'envoyer l’invitation', 'animer la réunion', 'envoyer le compte rendu'] },
    { k: ['appeler', 'telephoner', 'rappeler', 'coup de fil'], s: ['trouver le numéro', 'noter ce qu’il faut dire', 'appeler', 'noter la réponse'] },
    { k: ['rendez-vous', 'rdv', 'medecin', 'dentiste', 'docteur'], s: ['trouver un créneau', 'prendre rendez-vous', 'préparer les papiers', 'noter l’heure et l’adresse'] },
    { k: ['papiers', 'administratif', 'dossier', 'formulaire', 'impots', 'declaration', 'caf', 'banque', 'factures', 'facture'], s: ['rassembler les documents', 'remplir le formulaire', 'vérifier', 'envoyer', 'classer une copie'] },
    { k: ['dissertation', 'redaction', 'rediger', 'ecrire', 'article', 'memoire', 'rapport', 'essai'], s: ['rassembler les idées', 'faire le plan', 'écrire un premier jet', 'relire et corriger', 'mettre en forme'] },
    { k: ['budget', 'comptes', 'depenses', 'finances'], s: ['récupérer les relevés', 'lister les dépenses', 'classer par catégorie', 'fixer les limites', 'planifier l’épargne'] },
    { k: ['projet', 'lancer', 'creer', 'site', 'application', 'appli', 'app '], s: ['définir l’objectif', 'lister les étapes', 'faire la première partie', 'tester', 'finaliser'] },
    { k: ['coder', 'code', 'programmer', 'bug', 'debug', 'feature', 'fonctionnalite'], s: ['comprendre le besoin', 'écrire le code', 'tester', 'corriger', 'commit et push'] },
    { k: ['planifier', 'organiser', 'planning', 'semaine', 'agenda'], s: ['lister tout ce qu’il y a à faire', 'choisir les 3 priorités', 'placer dans l’agenda', 'prévoir des pauses'] },

    { k: ['sport', 'muscu', 'seance', 'entrainement', 'salle', 'gym', 'workout'], s: ['préparer ses affaires', 'échauffement', 'séance principale', 'étirements', 'boire et noter la séance'] },
    { k: ['courir', 'course a pied', 'footing', 'running', 'jogging', 'km'], s: ['mettre sa tenue', 'échauffement', 'courir', 'retour au calme', 'étirements'] },
    { k: ['velo', 'natation', 'nager', 'piscine', 'yoga', 'pilates', 'marche'], s: ['préparer ses affaires', 'échauffement', 'activité', 'étirements', 'récupérer'] },
    { k: ['mediter', 'meditation', 'respiration'], s: ['trouver un endroit calme', 'mettre un minuteur', 'méditer', 'noter ce qu’on ressent'] },
    { k: ['voyage', 'vacances', 'week-end', 'weekend', 'partir'], s: ['choisir les dates', 'réserver le transport', 'réserver le logement', 'faire la valise', 'vérifier les papiers'] },
    { k: ['valise', 'sac'], s: ['faire la liste', 'vêtements', 'trousse de toilette', 'chargeurs et papiers', 'vérifier la liste'] },
    { k: ['anniversaire', 'fete', 'soiree', 'cadeau'], s: ['fixer le budget', 'trouver l’idée', 'acheter ou préparer', 'emballer', 'écrire un petit mot'] },
  ];

  // Selon le verbe du début, quand aucun mot-clé ne correspond.
  const VERBS = [
    { v: ['preparer', 'prep'], s: ['lister ce qu’il faut pour {x}', 'rassembler le nécessaire', 'préparer {x}', 'vérifier'] },
    { v: ['finir', 'terminer', 'boucler', 'achever'], s: ['faire le point sur {x}', 'lister ce qui reste', 'faire le plus gros', 'finitions', 'vérifier'] },
    { v: ['commencer', 'demarrer', 'debuter'], s: ['définir la première action', 'préparer le nécessaire', 'faire 15 minutes sur {x}', 'noter la suite'] },
    { v: ['acheter', 'commander'], s: ['comparer les options', 'vérifier le budget', 'acheter {x}', 'noter la livraison'] },
    { v: ['envoyer'], s: ['préparer {x}', 'vérifier le destinataire', 'relire', 'envoyer'] },
  ];

  const GENERIC = ['définir le résultat attendu', 'rassembler ce qu’il faut', 'faire la première moitié', 'faire la seconde moitié', 'vérifier et terminer'];

  // Mot-clé en début de mot (« reparer » ne doit pas matcher « preparer ») ; mot entier pour les très courts.
  const has = (t, k) => k.length <= 3 ? (' ' + t + ' ').includes(' ' + k + ' ') : (' ' + t).includes(' ' + k);

  /** Étapes suggérées pour un titre ; `existing` = titres d'étapes déjà présents (exclus). */
  function suggest(title, existing = [], max = 5) {
    const t = norm(title);
    if (!t) return [];
    const words = t.split(' ');
    const verb = VERBS.find(r => r.v.includes(words[0]));
    const rule = RULES.find(r => r.k.some(k => has(t, norm(k))));
    const rest = String(title).trim().split(/\s+/).slice(1).join(' ');
    const obj = verb && rest ? rest : String(title).trim();          // « préparer le repas » → « le repas »
    const list = rule ? rule.s : verb ? verb.s : GENERIC;
    const seen = new Set(existing.map(norm));
    return list.map(s => s.replace(/\{x\}/g, obj).replace(/\s+/g, ' ').trim())
      .filter(s => !seen.has(norm(s))).slice(0, max);
  }

  /** true si le titre correspond à un découpage connu (mot-clé ou verbe), pas seulement au découpage générique. */
  function known(title) {
    const t = norm(title);
    return !!t && (RULES.some(r => r.k.some(k => has(t, norm(k)))) || VERBS.some(r => r.v.includes(t.split(' ')[0])));
  }

  /* ---- Catégorie devinée d'après le titre (la plus citée l'emporte ; à égalité, l'ordre ci-dessous) ---- */
  const CAT_KEYS = {
    sport: ['sport', 'muscu', 'musculation', 'seance', 'entrainement', 'salle de sport', 'gym', 'courir', 'course a pied', 'footing', 'running', 'jogging', 'velo', 'natation', 'nager', 'piscine', 'yoga', 'pilates', 'foot', 'basket', 'tennis', 'rugby', 'handball', 'boxe', 'escalade', 'danse', 'randonnee', 'rando', 'abdos', 'pompes', 'squat', 'cardio', 'crossfit', 'stretching', 'etirement', 'etire*', 'workout', 'match', 'km', 'marathon', 'trail', 'ski', 'surf', 'skate', 'badminton', 'volley', 'judo', 'karate', 'velotaf'],
    sante: ['sante', 'medecin', 'dentiste', 'docteur', 'medicament', 'vitamine', 'dormir', 'sommeil', 'se coucher', 'boire de l eau', 'hydrat*', 'mediter', 'meditation', 'respiration', 'kine', 'osteo', 'psy', 'therapie', 'manger sain', 'legumes', 'fruits', 'ordonnance', 'pharmacie', 'check-up', 'prise de sang', 'ophtalmo', 'soin', 'skin*', 'skincare', 'detox'],
    finances: ['budget', 'comptes', 'depenses', 'banque', 'epargne', 'impots', 'facture', 'loyer', 'payer', 'virement', 'rembours*', 'assurance', 'abonnement', 'mutuelle', 'argent', 'finances', 'invest*', 'bourse'],
    etudes: ['reviser', 'revision', 'examen', 'partiel', 'controle', 'interro', 'bac', 'brevet', 'devoir', 'exercice', 'dm', 'cours', 'lecon', 'expose', 'dissertation', 'memoire', 'these', 'fiche', 'maths', 'physique', 'chimie', 'histoire', 'geo', 'philo', 'francais', 'anglais', 'espagnol', 'allemand', 'svt', 'ses', 'prof', 'fac', 'ecole', 'lycee', 'college', 'universite', 'etudier', 'apprendre', 'vocabulaire', 'flashcards', 'td', 'tp'],
    travail: ['travail', 'boulot', 'taf', 'reunion', 'meeting', 'call', 'visio', 'client', 'rapport', 'projet', 'mail', 'email', 'presentation', 'deadline', 'bureau', 'collegue', 'manager', 'cv', 'candidature', 'postuler', 'entretien', 'stage', 'alternance', 'coder', 'code', 'bug', 'devis', 'livrable', 'linkedin'],
    maison: ['menage', 'nettoyer', 'ranger', 'rangement', 'lessive', 'linge', 'vaisselle', 'courses', 'cuisiner', 'cuisine', 'repas', 'aspirateur', 'poubelle', 'bricol*', 'reparer', 'jardin', 'plantes', 'demenag*', 'faire le lit', 'salle de bain', 'frigo', 'repassage', 'serpill*'],
    social: ['appeler', 'telephoner', 'anniversaire', 'fete', 'soiree', 'amis', 'ami', 'famille', 'maman', 'papa', 'mamie', 'papi', 'grand-mere', 'grand-pere', 'frere', 'soeur', 'copain', 'copine', 'diner avec', 'dejeuner avec', 'cafe avec', 'rdv avec', 'voir', 'message', 'cadeau', 'invit*'],
    perso: ['lire', 'lecture', 'livre', 'journal', 'musique', 'guitare', 'piano', 'chanter', 'dessin', 'dessiner', 'peindre', 'photo', 'film', 'serie', 'jeu', 'hobby', 'tricot', 'podcast', 'blog', 'ecrire', 'puzzle', 'loisir'],
  };
  // Mot ou expression entière (pluriel en s/x accepté) ; « racine* » = début de mot.
  const esc = k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasWord = (t, k) => k.endsWith('*') ? (' ' + t).includes(' ' + k.slice(0, -1)) : new RegExp('(^| )' + esc(k) + '[sx]?( |$)').test(t);
  function category(title) {
    const t = norm(title).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    let best = '', score = 0;
    for (const [cat, keys] of Object.entries(CAT_KEYS)) {
      const n = keys.filter(k => hasWord(t, norm(k))).length;
      if (n > score) { best = cat; score = n; }
    }
    return best;
  }

  root.BearingSteps = { suggest, known, category, norm };
})(typeof self !== 'undefined' ? self : this);
