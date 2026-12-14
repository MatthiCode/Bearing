/* Bearing — rubriques : petites fiches de conseils de productivité, et un quiz de 4 questions par rubrique.
   Chaque fiche : id stable (sert à mémoriser ce qui a été lu), titre, durée de lecture, paragraphes,
   et un « à essayer » concret. `task` propose de l'ajouter directement comme tâche (titre, catégorie, fréquence). */
(function (root) {
  'use strict';
  const RUBRIQUES = [
    {
      id: 'start', name: 'passer à l’action', ico: 'Play', desc: 'vaincre la procrastination et se lancer',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'une chose prend moins de deux minutes. que fais-tu ?', a: ['je la fais tout de suite', 'je la note pour plus tard', 'je la garde pour la fin de journée'], why: 'la noter coûte plus cher que de la faire : c’est la règle des 2 minutes.' },
        { q: 'pourquoi repousse-t-on souvent « préparer l’exposé » ?', a: ['la tâche est trop floue', 'elle n’est pas importante', 'on manque de temps'], why: 'on procrastine sur une tâche floue : cherche la plus petite étape suivante, concrète et visible.' },
        { q: 'quand faire la tâche que tu redoutes le plus ?', a: ['le matin, en premier', 'le soir, quand tout le reste est fait', 'quand l’envie arrive'], why: 'le matin, ta volonté et ta concentration sont à leur maximum.' },
        { q: 'le perfectionnisme te bloque. quelle est la bonne idée ?', a: ['faire exprès un premier jet moche', 'attendre d’avoir l’idée parfaite', 'tout planifier avant de commencer'], why: 'un brouillon imparfait se corrige, une page blanche non.' },
      ],
      tips: [
        {
          id: 'two-min', t: 'la règle des 2 minutes', min: 1,
          p: [
            'si une chose prend moins de deux minutes, fais-la tout de suite. répondre à ce message, ranger ce verre, envoyer ce fichier : les noter coûte plus cher que de les faire.',
            'la règle marche aussi dans l’autre sens pour les grosses habitudes : réduis-les à une version de deux minutes. « lire » devient « lire une page », « courir » devient « mettre mes chaussures ».',
            'le but n’est pas de faire peu, mais de démarrer. une fois lancé, continuer est beaucoup plus facile.',
          ],
          try: 'repère trois petites choses qui traînent et règle-les maintenant, avant de lire la suite.',
        },
        {
          id: 'tiny-step', t: 'la plus petite étape suivante', min: 2,
          p: [
            'on procrastine rarement sur une tâche, on procrastine sur une tâche floue. « préparer l’exposé » ne dit pas par où commencer, donc le cerveau préfère autre chose.',
            'demande-toi : quelle est l’action physique, visible, la plus petite possible pour avancer ? « ouvrir un document et écrire le titre » est une vraie étape.',
            'dans bearing, appuie longtemps sur une tâche pour la découper en étapes : l’app te propose même des suggestions.',
          ],
          try: 'prends la tâche que tu repousses le plus et découpe-la en étapes de moins de 15 minutes.',
        },
        {
          id: 'frog', t: 'commencer par le plus dur', min: 2,
          p: [
            'le matin, ta volonté et ta concentration sont à leur maximum. c’est le meilleur moment pour la tâche que tu redoutes.',
            'une fois qu’elle est faite, le reste de la journée paraît léger, et tu profites de l’élan de cette victoire.',
            'choisis-la la veille au soir, pour ne pas perdre ta meilleure énergie à te demander par quoi commencer.',
          ],
          try: 'décide dès maintenant quelle sera ta tâche difficile de demain matin.',
          task: { title: 'faire la tâche difficile en premier', freq: 'daily' },
        },
        {
          id: 'bad-first', t: 's’autoriser à mal commencer', min: 1,
          p: [
            'le perfectionnisme est une forme de procrastination : tant que ce n’est pas commencé, ça ne peut pas être raté.',
            'donne-toi la permission de faire un premier jet moche. un brouillon imparfait se corrige, une page blanche non.',
            'tu peux même te fixer l’objectif de faire « exprès » une version brouillon : la pression retombe d’un coup.',
          ],
          try: 'lance un minuteur de 10 minutes et produis la pire version possible de ce que tu repousses.',
        },
      ],
    },
    {
      id: 'focus', name: 'concentration', ico: 'Clock', desc: 'travailler en profondeur sans se disperser',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'la technique pomodoro, c’est…', a: ['25 minutes de travail, 5 minutes de pause', '50 minutes de travail sans pause', '5 tâches en 25 minutes'], why: 'et après quatre cycles, une pause plus longue de 15 à 30 minutes.' },
        { q: 'où poser ton téléphone pendant le travail concentré ?', a: ['dans une autre pièce', 'retourné sur la table', 'à côté de toi, en silencieux'], why: 'même retourné, un téléphone visible capte une partie de ton attention.' },
        { q: 'le multitâche…', a: ['fait perdre du temps à chaque bascule', 'permet de finir plus vite', 'marche bien pour les tâches importantes'], why: 'le cerveau bascule d’une tâche à l’autre, et chaque bascule coûte du temps et de l’énergie.' },
        { q: 'une idée parasite surgit en plein travail. que faire ?', a: ['la noter sur la liste parking et continuer', 'la traiter tout de suite', 's’arrêter pour y réfléchir'], why: 'une fois notée, ton esprit la lâche : tu la traiteras à la pause.' },
      ],
      tips: [
        {
          id: 'pomodoro', t: 'la technique pomodoro', min: 2,
          p: [
            'travaille 25 minutes sur une seule tâche, puis fais 5 minutes de vraie pause. après quatre cycles, prends une pause plus longue de 15 à 30 minutes.',
            'la limite de temps rend le démarrage plus facile (« seulement 25 minutes ») et les pauses régulières évitent l’épuisement.',
            'adapte la durée à toi : certains préfèrent 50 minutes de travail et 10 de pause. l’important est le rythme.',
          ],
          try: 'fais un premier cycle de 25 minutes sur ta tâche principale du jour.',
          task: { title: 'faire 2 pomodoros', freq: 'daily', cat: 'travail' },
        },
        {
          id: 'phone-away', t: 'le téléphone dans une autre pièce', min: 1,
          p: [
            'même retourné sur la table, un téléphone visible capte une partie de ton attention : une part de ton cerveau surveille les notifications.',
            'le plus efficace est aussi le plus simple : pendant le travail concentré, pose-le dans une autre pièce, ou au moins dans un sac.',
            'si tu en as besoin, active le mode concentration pour ne laisser passer que les appels importants.',
          ],
          try: 'pour ta prochaine session de travail, éloigne ton téléphone hors de ta vue.',
        },
        {
          id: 'single-task', t: 'une seule chose à la fois', min: 2,
          p: [
            'le multitâche n’existe pas vraiment : le cerveau bascule d’une tâche à l’autre, et chaque bascule coûte du temps et de l’énergie.',
            'ferme les onglets et les applications qui n’ont rien à voir avec ce que tu fais. une fenêtre, une tâche.',
            'tu finiras plus vite deux tâches l’une après l’autre que deux tâches en même temps.',
          ],
          try: 'pendant une heure, garde un seul onglet ou une seule app ouverte pour ton travail.',
        },
        {
          id: 'parking', t: 'la liste parking', min: 1,
          p: [
            'en plein travail, une idée surgit : « il faut que je réponde à léa », « acheter du pain ». si tu t’arrêtes, tu perds le fil.',
            'garde une feuille ou une note à côté de toi et écris-y chaque pensée parasite, sans la traiter. ton esprit la lâche, car elle est en sécurité.',
            'à la pause, vide ta liste : ajoute à bearing ce qui mérite d’être une tâche, et barre le reste.',
          ],
          try: 'prépare une note « parking » avant ta prochaine session de concentration.',
        },
      ],
    },
    {
      id: 'plan', name: 'organisation', ico: 'Calendar', desc: 'choisir quoi faire, et quand',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'combien de priorités choisir pour ta journée ?', a: ['trois', 'une dizaine', 'autant que possible'], why: 'trois choses qui, une fois faites, rendent ta journée réussie. le reste est du bonus.' },
        { q: 'quand préparer ta journée ?', a: ['la veille au soir', 'le matin en arrivant', 'au fil de la journée'], why: 'cinq minutes le soir valent une demi-heure le matin.' },
        { q: 'une tâche importante mais pas urgente, tu…', a: ['la planifies', 'la supprimes', 'la délègues'], why: 'c’est là que se cachent les vrais progrès : réserve-leur du temps.' },
        { q: 'par combien multiplier tes estimations de temps ?', a: ['1,5', '1', '3'], why: 'on sous-estime presque toujours le temps d’une tâche, même les experts.' },
      ],
      tips: [
        {
          id: 'big-three', t: 'trois priorités par jour', min: 2,
          p: [
            'une liste de vingt tâches donne l’impression d’échouer chaque soir. choisis plutôt trois choses qui, une fois faites, rendront ta journée réussie.',
            'tout le reste est du bonus. ce petit nombre oblige à trier ce qui compte vraiment.',
            'si tu n’en fais qu’une, fais celle qui te rapproche le plus de ton cap.',
          ],
          try: 'écris tes trois priorités de demain, pas une de plus.',
          task: { title: 'choisir mes 3 priorités', freq: 'daily' },
        },
        {
          id: 'eve', t: 'préparer sa journée la veille', min: 1,
          p: [
            'cinq minutes le soir valent une demi-heure le matin. en sachant déjà quoi faire, tu démarres directement au lieu de réfléchir.',
            'regarde ce qui est prévu demain, ajoute ce qui manque, retire ce qui n’est pas réaliste.',
            'le cerveau continue de travailler la nuit sur ce que tu lui as donné : tu te réveilles souvent avec des idées.',
          ],
          try: 'ce soir, ouvre bearing, choisis le jour de demain dans le calendrier et prépare-le.',
          task: { title: 'préparer la journée de demain', freq: 'daily' },
        },
        {
          id: 'eisenhower', t: 'urgent ou important ?', min: 2,
          p: [
            'classe tes tâches selon deux questions : est-ce urgent ? est-ce important ? important et urgent : fais-le. important mais pas urgent : planifie-le.',
            'urgent mais pas important : délègue-le ou expédie-le vite. ni l’un ni l’autre : supprime-le sans culpabiliser.',
            'les vrais progrès se cachent dans la case « important mais pas urgent » : le sport, apprendre, les projets de fond. ils ne crient jamais, alors réserve-leur du temps.',
          ],
          try: 'trie ta liste du jour et supprime au moins une tâche qui ne sert à rien.',
        },
        {
          id: 'buffer', t: 'prévoir plus large', min: 1,
          p: [
            'on sous-estime presque toujours le temps que prend une tâche : c’est un biais connu, qui touche même les experts.',
            'multiplie tes estimations par 1,5. et laisse des trous dans ta journée pour les imprévus, qui arrivent toujours.',
            'une journée moins remplie mais tenue motive bien plus qu’une journée parfaite sur le papier et ratée dans les faits.',
          ],
          try: 'pour ta prochaine tâche, note combien de temps tu penses mettre, puis compare avec la réalité.',
        },
      ],
    },
    {
      id: 'habits', name: 'habitudes', ico: 'Sparkles', desc: 'faire durer ce qui compte',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'quelle formule pour accrocher une nouvelle habitude ?', a: ['« après…, je… »', '« si j’ai le temps, je… »', '« demain, je commencerai à… »'], why: 'l’habitude que tu as déjà sert de déclencheur : plus besoin de t’en souvenir.' },
        { q: 'tu as raté ton habitude hier. aujourd’hui…', a: ['tu reprends, même en version minuscule', 'tu attends lundi pour recommencer', 'tu laisses tomber cette habitude'], why: 'c’est le deuxième jour raté qui installe une mauvaise habitude.' },
        { q: 'pour te défaire d’une mauvaise habitude, il faut…', a: ['lui ajouter de la friction', 'la rendre plus visible', 'compter sur ta volonté'], why: 'ton environnement décide plus que ta volonté.' },
        { q: 'quelle phrase aide le plus à tenir sur la durée ?', a: ['« je suis quelqu’un qui court »', '« je veux courir un marathon »', '« je dois courir plus »'], why: 'les objectifs se terminent, les identités restent.' },
      ],
      tips: [
        {
          id: 'stack', t: 'empiler les habitudes', min: 2,
          p: [
            'accroche une nouvelle habitude à une habitude que tu as déjà. la formule : « après [habitude actuelle], je [nouvelle habitude] ».',
            'par exemple : « après mon café, je lis deux pages », « après m’être brossé les dents, je prépare mes affaires ».',
            'l’habitude existante sert de déclencheur : plus besoin de s’en souvenir ni de se motiver.',
          ],
          try: 'écris ta phrase « après…, je… » et crée la tâche quotidienne correspondante.',
        },
        {
          id: 'never-twice', t: 'ne jamais rater deux fois', min: 1,
          p: [
            'rater un jour arrive à tout le monde. ce n’est pas grave : c’est le deuxième jour raté qui commence une nouvelle (mauvaise) habitude.',
            'si tu as manqué hier, la priorité absolue d’aujourd’hui est de reprendre, même en version minuscule.',
            'ta série dans bearing est là pour ça : la flamme te rappelle de ne pas laisser filer deux jours.',
          ],
          try: 'si tu as raté une habitude récemment, fais-en une version de deux minutes aujourd’hui.',
        },
        {
          id: 'easy', t: 'rendre ça évident et facile', min: 2,
          p: [
            'ton environnement décide plus que ta volonté. pour une bonne habitude, rends-la visible et sans effort : la guitare sortie de sa housse, les baskets près de la porte.',
            'pour une mauvaise, ajoute de la friction : déconnecte-toi de l’app, range le paquet de gâteaux en hauteur.',
            'chaque obstacle retiré, même de quelques secondes, augmente tes chances de passer à l’action.',
          ],
          try: 'prépare ce soir tout ce dont tu as besoin pour ta prochaine habitude.',
        },
        {
          id: 'identity', t: 'devenir quelqu’un, pas seulement atteindre un but', min: 2,
          p: [
            'au lieu de « je veux courir un marathon », pense « je suis quelqu’un qui court ». chaque séance devient un vote pour cette identité.',
            'les objectifs se terminent, les identités restent. une fois la ligne d’arrivée passée, celui qui « est un coureur » continue.',
            'ton cap dans bearing peut refléter ça : écris qui tu veux devenir, pas seulement ce que tu veux obtenir.',
          ],
          try: 'reformule ton objectif principal en « je suis quelqu’un qui… ».',
        },
      ],
    },
    {
      id: 'energy', name: 'énergie', ico: 'Bolt', desc: 'le corps est ton premier outil',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'un manque de sommeil…', a: ['ne se compense par aucune méthode', 'se rattrape avec du café', 'n’affecte que l’humeur'], why: 'une nuit courte réduit la concentration, la mémoire et la patience.' },
        { q: 'combien de marche suffit à améliorer l’humeur pour plusieurs heures ?', a: ['10 minutes', '1 heure', '30 secondes'], why: 'c’est l’une des pauses les plus efficaces qui existent.' },
        { q: 'pendant ton pic d’énergie, tu fais…', a: ['ton travail le plus exigeant', 'tes mails et ton rangement', 'une longue pause'], why: 'garde les tâches simples pour les creux, comme le début d’après-midi.' },
        { q: 'une légère déshydratation peut provoquer…', a: ['fatigue et baisse de concentration', 'un regain d’énergie', 'rien du tout'], why: 'souvent sans même qu’on ressente la soif.' },
      ],
      tips: [
        {
          id: 'sleep', t: 'le sommeil avant tout', min: 2,
          p: [
            'une nuit courte réduit la concentration, la mémoire et la patience autant que quelques verres d’alcool. aucune méthode ne compense un manque de sommeil.',
            'vise des horaires réguliers, même le week-end : le corps adore la routine.',
            'coupe les écrans 30 minutes avant de dormir, et garde la chambre fraîche et sombre.',
          ],
          try: 'fixe une heure de coucher pour ce soir, et tiens-la.',
          task: { title: 'écrans coupés 30 min avant de dormir', freq: 'daily', cat: 'sante' },
        },
        {
          id: 'move', t: 'bouger pour mieux penser', min: 1,
          p: [
            'une marche de 10 minutes améliore l’humeur et la créativité pour plusieurs heures. c’est l’une des pauses les plus efficaces qui existent.',
            'quand tu bloques sur un problème, lève-toi et marche : beaucoup de solutions arrivent loin du bureau.',
            'toutes les heures, lève-toi au moins une minute. ton dos et ton cerveau te remercieront.',
          ],
          try: 'fais une marche de 10 minutes aujourd’hui, sans téléphone si possible.',
          task: { title: 'marcher 10 minutes', freq: 'daily', cat: 'sport' },
        },
        {
          id: 'peaks', t: 'suivre ses pics d’énergie', min: 2,
          p: [
            'ton énergie n’est pas la même toute la journée. certains sont vifs dès le réveil, d’autres trouvent leur rythme le soir.',
            'observe-toi quelques jours : à quel moment es-tu le plus concentré ? réserve ce créneau à ton travail le plus exigeant.',
            'garde les tâches simples (mails, rangement, courses) pour les creux, comme le début d’après-midi.',
          ],
          try: 'note à trois moments de la journée ton niveau d’énergie sur 10.',
        },
        {
          id: 'water', t: 'boire de l’eau', min: 1,
          p: [
            'une légère déshydratation suffit à provoquer fatigue, maux de tête et baisse de concentration, souvent sans qu’on ressente la soif.',
            'garde une bouteille d’eau visible sur ton bureau : la voir suffit à y penser.',
            'un grand verre au réveil est un bon début de journée, avant le café.',
          ],
          try: 'pose une bouteille d’eau à portée de main dès maintenant.',
          task: { title: 'boire un grand verre d’eau au réveil', freq: 'daily', cat: 'sante' },
        },
      ],
    },
    {
      id: 'mind', name: 'état d’esprit', ico: 'Heart', desc: 'rester motivé et serein sur la durée',
      // quiz : la 1re réponse est la bonne (l'ordre est mélangé à l'affichage) ; why l'explique après coup.
      quiz: [
        { q: 'combien de temps prévoir pour la revue de la semaine ?', a: ['15 minutes', '2 heures', '1 minute'], why: 'regarde en arrière, puis devant : les trois choses importantes de la semaine qui vient.' },
        { q: 'tu te sens débordé. que faire ?', a: ['écrire tout ce qui te passe par la tête', 'tout garder en tête', 'ajouter encore des tâches'], why: 'sorti de ta tête, tout paraît plus petit et plus clair.' },
        { q: 'pourquoi célébrer les petites victoires ?', a: ['le sentiment de progresser motive', 'pour se reposer sur ses lauriers', 'ça ne sert à rien'], why: 'c’est le rôle de l’xp et des succès dans bearing : rendre tes progrès visibles.' },
        { q: 'avant d’accepter un engagement, demande-toi…', a: ['est-ce que ça me rapproche de mon cap ?', 'est-ce que ça fera plaisir ?', 'est-ce que j’ai déjà dit non cette semaine ?'], why: 'chaque « oui » à quelque chose est un « non » à autre chose.' },
      ],
      tips: [
        {
          id: 'weekly-review', t: 'la revue de la semaine', min: 2,
          p: [
            'une fois par semaine, prends 15 minutes pour regarder en arrière : qu’est-ce qui a marché ? qu’est-ce qui a coincé ? qu’est-ce que je change ?',
            'puis regarde devant : quelles sont les trois choses importantes de la semaine qui vient ?',
            'c’est le moment où l’on reprend le contrôle, au lieu de subir les semaines les unes après les autres.',
          ],
          try: 'bloque un créneau fixe chaque semaine pour ta revue.',
          task: { title: 'faire ma revue de la semaine', freq: 'weekly' },
        },
        {
          id: 'brain-dump', t: 'vider sa tête', min: 1,
          p: [
            'quand tout se mélange et que tu te sens débordé, écris absolument tout ce qui te passe par la tête : tâches, soucis, idées, envies.',
            'sorti de ta tête, tout paraît plus petit et plus clair. tu peux ensuite trier : à faire, à planifier, à oublier.',
            'dix minutes suffisent, et l’effet sur le stress est souvent immédiat.',
          ],
          try: 'prends 10 minutes pour tout écrire, puis ajoute à bearing seulement ce qui compte.',
        },
        {
          id: 'small-wins', t: 'célébrer les petites victoires', min: 1,
          p: [
            'le sentiment de progresser est l’un des plus grands moteurs de motivation, même quand les progrès sont petits.',
            'prends une seconde pour remarquer ce que tu as fait : chaque tâche cochée, chaque jour de série compte.',
            'c’est exactement le rôle de l’xp et des succès dans bearing : rendre tes progrès visibles.',
          ],
          try: 'ce soir, note une chose dont tu es fier aujourd’hui, même minuscule.',
        },
        {
          id: 'say-no', t: 'savoir dire non', min: 2,
          p: [
            'chaque « oui » à quelque chose est un « non » à autre chose : ton temps et ton énergie sont limités.',
            'avant d’accepter, demande-toi : est-ce que ça me rapproche de mon cap ? si la réponse n’est pas un oui franc, c’est probablement non.',
            'tu peux dire non avec gentillesse : « merci d’avoir pensé à moi, mais je ne peux pas m’y engager en ce moment ».',
          ],
          try: 'repère un engagement qui te pèse et réfléchis à comment t’en libérer.',
        },
      ],
    },
  ];
  const ALL = RUBRIQUES.flatMap(r => r.tips.map(t => ({ ...t, r: r.id })));
  const byId = id => ALL.find(t => t.id === id);
  root.BearingTips = { RUBRIQUES, ALL, byId };
})(typeof self !== 'undefined' ? self : this);
