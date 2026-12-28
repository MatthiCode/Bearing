/* Bearing — app de productivité minimaliste. Zéro dépendance, tout reste dans localStorage. */
'use strict';
(() => {

/* ============================== Constantes ============================== */
const R = self.BearingReminders;
const ico = self.ico;              // icônes Papicons (icons.js)
const KEY = 'bearing:v1';
const HOLD_MS = 1500;          // durée d'appui pour récolter l'XP
const LONG_PRESS_MS = 520;     // durée d'appui pour ouvrir la fiche d'une tâche
const XP_TASK = 10, XP_SUB = 2, XP_TIP = 5;   // xp d'une tâche, d'une étape, d'une fiche lue (la 1re fois)
// Pièces : gagnées seulement en ouvrant l'app chaque jour (10, puis +2 par jour d'affilée, jusqu'à 30).
// Le code promo PROMO débloque tout ce qui est payant.
const COIN_DAY = 10, COIN_STEP = 2, COIN_DAY_MAX = 30, FREEZE_PRICE = 50, FREEZE_MAX = 2, THEME_PRICE = 120;
// Coffres : un par journée entièrement terminée, un aux paliers de série, d'autres en boutique.
// Chaque rareté a son tirage : pièces, xp, boost d'xp ×2 (minutes) ou gel de série. Le légendaire donne des pièces + un autre lot.
// Les trois raretés s'appellent rare, épique et légendaire (les clés internes restent commun / rare / epique).
const CHEST = {
  commun: { name: 'rare', roll: [['coins', 40], ['xp', 25], ['boost', 20], ['freeze', 15]], coins: [3, 8], xp: 15, boost: 15 },
  rare: { name: 'épique', roll: [['coins', 35], ['xp', 20], ['boost', 25], ['freeze', 20]], coins: [6, 14], xp: 40, boost: 30 },
  epique: { name: 'légendaire', roll: [['freeze', 35], ['boost', 35], ['xp', 30]], coins: [12, 20], xp: 100, boost: 60, extra: true },
};
// Pièces d'un coffre : peu, pour que les pièces viennent surtout de l'ouverture de l'app chaque jour (20 au plus, légendaire).
// Un gel tiré alors que la réserve est pleine devient l'xp du coffre, jamais des pièces : le plafond tient.
// Tout coffre commence rare. Il faut le toucher CHEST_TAPS fois ; à chaque toucher avant le dernier,
// il a une chance de monter d'un cran (rare → épique → légendaire).
const CHEST_TAPS = 4, CHEST_UP = { commun: .22, rare: .18 }, CHEST_NEXT = { commun: 'rare', rare: 'epique' };
const CHEST_PRICE = { commun: 90, rare: 180, epique: 360 }, CHEST_MAX = 20, BOOST_PRICE = 60, BOOST_MIN = 60;
const REROLL_PRICE = 40, REROLL_MAX = 5;                   // relances de la quête à deux proposée dans la journée
// Paliers de série : atteindre n jours d'affilée rapporte des pièces, une seule fois par palier.
const GOALS = [{ n: 3, c: 10 }, { n: 7, c: 30 }, { n: 14, c: 60 }, { n: 30, c: 120 }, { n: 50, c: 200 }, { n: 100, c: 400 }, { n: 200, c: 700 }, { n: 365, c: 1000 }];
const PROMO = 'freebearing';
// Annonce d'une nouveauté (la même que la notification envoyée par le serveur, push/worker.js) : un coffre offert,
// une seule fois, à la prochaine ouverture de l'app, jusqu'à la date until, dans une fenêtre qui décrit la nouveauté.
// Une nouvelle installation ne le reçoit pas.
const ANNOUNCE = {
  id: 'coffres-2026-12', until: '2027-01-15', title: 'les coffres s’ouvrent en grand',
  points: [
    ['Color', 'un écran plein à la couleur de la rareté : bleu, violet ou orange'],
    ['Sparkles', '4 touchers pour ouvrir : à chacun, ton coffre peut monter en épique, voire en légendaire'],
    ['Star', 'il saute, s’ouvre dans une lumière dorée, puis file vers le bas'],
    ['ArrowUp', 'tes récompenses montent une à une, en grand, dans une vague de bulles'],
  ],
};
const dayCoins = run => Math.min(COIN_DAY_MAX, COIN_DAY + COIN_STEP * (run - 1));
const XP_STREAK = 2, XP_STREAK_MAX = 20;      // bonus de série : xp par jour d’affilée, plafonné
const streakBonus = n => Math.min(XP_STREAK * n, XP_STREAK_MAX);

// Rangs en lettres, du rang F au rang Ω (au-dessus de S : S+, puis X, puis Ω, le dernier).
const RANKS = [
  { name: 'F',   xp: 0 },
  { name: 'E',   xp: 100 },
  { name: 'D',   xp: 300 },
  { name: 'C',   xp: 650 },
  { name: 'B',   xp: 1200 },
  { name: 'A',   xp: 2000 },
  { name: 'S',   xp: 3200 },
  { name: 'S+',  xp: 5000 },
  { name: 'X',   xp: 8000 },
  { name: 'Ω',   xp: 12000 },
];
const rankLabel = i => 'rang ' + RANKS[i].name;
// Couleurs de l'app (paramètres) : les teintes sont dans style.css (:root[data-theme]).
const THEMES = [
  { id: '',       name: 'noir',       a: '#ffffff', bg: '#000000' },
  { id: 'violet', name: 'violet',     a: '#b9a2ff', bg: '#08060f' },
  { id: 'nuit',   name: 'bleu nuit',  a: '#8fb0ff', bg: '#04070f' },
  { id: 'rose',   name: 'vieux rose', a: '#e8a6b6', bg: '#0d0709' },
  { id: 'sable',  name: 'sable',      a: '#e9c98f', bg: '#0b0906' },
  { id: 'lagon',  name: 'lagon',      a: '#8fd6e0', bg: '#040a0c' },
];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];                 // lundi → dimanche (valeurs de getDay)
const DAY_INITIAL = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DAY_SHORT = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const FREQS = [['once', 'une fois'], ['daily', 'jour'], ['weekly', 'semaine'], ['monthly', 'mois']];
// Catégories de tâches (icônes Papicons, une couleur chacune ; jamais de rouge, réservé au retard). La catégorie est devinée d'après le titre (steps.js) et modifiable.
const CATS = [
  { id: 'sport',    name: 'sport',    ico: 'Walk', color: '#6fdc5a' },
  { id: 'sante',    name: 'santé',    ico: 'Heart', color: '#ff7eb6' },
  { id: 'etudes',   name: 'études',   ico: 'GraduationHat', color: '#8c95ff' },
  { id: 'travail',  name: 'travail',  ico: 'Bolt', color: '#ffd23f' },
  { id: 'maison',   name: 'maison',   ico: 'Home', color: '#4cc9ff' },
  { id: 'social',   name: 'social',   ico: 'Users', color: '#d68bff' },
  { id: 'finances', name: 'finances', ico: 'PiggyBank', color: '#35d6c4' },
  { id: 'perso',    name: 'perso',    ico: 'Star', color: '#ff9f43' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const catCount = (c, id) => c.cats[id] || 0;

/* Succès : `val(c)` lit le contexte calculé par achCtx() ; le succès tombe dès que val(c) >= goal.
   Les succès à objectif unique (goal 1) n'ont pas de barre de progression. */
const ACH = [
  { g: 'débuts', id: 'first',     name: 'premier pas',        desc: 'termine ta première tâche',                 goal: 1,   val: c => c.done },
  { g: 'débuts', id: 'harvest',   name: 'première récolte',   desc: "récolte ton premier xp",                    goal: 1,   val: c => c.xp },
  { g: 'débuts', id: 'name',      name: 'à ton nom',          desc: 'choisis ton pseudo',                        goal: 1,   val: c => c.named },
  { g: 'débuts', id: 'goal',      name: 'cap fixé',           desc: 'définis ton objectif principal',            goal: 1,   val: c => c.goal },
  { g: 'débuts', id: 'look',      name: 'à ton image',        desc: 'ajoute une photo ou une bannière',          goal: 1,   val: c => c.look },
  { g: 'débuts', id: 'split',     name: 'stratège',           desc: 'compartimente une tâche en étapes',         goal: 1,   val: c => c.split },
  { g: 'débuts', id: 'ritual',    name: 'rituel',             desc: 'crée une tâche récurrente',                 goal: 1,   val: c => c.recurring },
  { g: 'débuts', id: 'timed',     name: "à l'heure",          desc: 'donne une heure à une tâche',               goal: 1,   val: c => c.timed },
  { g: 'débuts', id: 'sentinel',  name: 'sentinelle',         desc: 'active les rappels',                        goal: 1,   val: c => c.notif },
  { g: 'débuts', id: 'full',      name: 'carte d’identité',   desc: 'pseudo, objectif, photo et bannière',       goal: 1,   val: c => c.full },
  { g: 'débuts', id: 'weekly',    name: 'hebdo',              desc: 'crée une tâche hebdomadaire',               goal: 1,   val: c => c.weekly },
  { g: 'débuts', id: 'monthly',   name: 'au mois',            desc: 'crée une tâche mensuelle',                  goal: 1,   val: c => c.monthly },
  { g: 'débuts', id: 'ahead',     name: 'prévoyant',          desc: 'planifie une tâche pour un autre jour',     goal: 1,   val: c => c.ahead },
  { g: 'débuts', id: 'suggest',   name: 'bien conseillé',     desc: 'ajoute une étape suggérée',                 goal: 1,   val: c => c.sugg },

  { g: 'tâches', id: 'done5',     name: 'mousse',             desc: 'termine 5 tâches',                          goal: 5,   val: c => c.done },
  { g: 'tâches', id: 'done10',    name: 'équipage',           desc: 'termine 10 tâches',                         goal: 10,  val: c => c.done },
  { g: 'tâches', id: 'done25',    name: 'matelot',            desc: 'termine 25 tâches',                         goal: 25,  val: c => c.done },
  { g: 'tâches', id: 'done50',    name: 'vent en poupe',      desc: 'termine 50 tâches',                         goal: 50,  val: c => c.done },
  { g: 'tâches', id: 'done100',   name: 'centurion',          desc: 'termine 100 tâches',                        goal: 100, val: c => c.done },
  { g: 'tâches', id: 'done250',   name: 'traversée',          desc: 'termine 250 tâches',                        goal: 250, val: c => c.done },
  { g: 'tâches', id: 'done500',   name: 'grand large',        desc: 'termine 500 tâches',                        goal: 500, val: c => c.done },
  { g: 'tâches', id: 'done1000',  name: 'mille milles',       desc: 'termine 1 000 tâches',                      goal: 1000, val: c => c.done },
  { g: 'tâches', id: 'done2000',  name: 'odyssée',            desc: 'termine 2 000 tâches',                      goal: 2000, val: c => c.done },
  { g: 'tâches', id: 'subs10',    name: 'méthodique',         desc: 'termine 10 étapes',                         goal: 10,  val: c => c.subs },
  { g: 'tâches', id: 'subs25',    name: 'pas à pas',          desc: 'termine 25 étapes',                         goal: 25,  val: c => c.subs },
  { g: 'tâches', id: 'subs100',   name: 'orfèvre',            desc: 'termine 100 étapes',                        goal: 100, val: c => c.subs },
  { g: 'tâches', id: 'subs250',   name: 'horloger',           desc: 'termine 250 étapes',                        goal: 250, val: c => c.subs },
  { g: 'tâches', id: 'subs500',   name: 'mécanique de précision', desc: 'termine 500 étapes',                    goal: 500, val: c => c.subs },
  { g: 'tâches', id: 'split5',    name: 'architecte',         desc: 'compartimente 5 tâches',                    goal: 5,   val: c => c.splitN },
  { g: 'tâches', id: 'recur5',    name: 'routine',            desc: 'aie 5 tâches récurrentes',                  goal: 5,   val: c => c.recurN },

  { g: 'constance', id: 'streak3',   name: 'premier sillage',  desc: '3 jours de série',                        goal: 3,   val: c => c.best },
  { g: 'constance', id: 'streak7',   name: 'semaine pleine',   desc: '7 jours de série',                        goal: 7,   val: c => c.best },
  { g: 'constance', id: 'streak14',  name: 'quinzaine',        desc: '14 jours de série',                       goal: 14,  val: c => c.best },
  { g: 'constance', id: 'streak21',  name: 'habitude',         desc: '21 jours de série',                       goal: 21,  val: c => c.best },
  { g: 'constance', id: 'streak30',  name: 'mois de cap',      desc: '30 jours de série',                       goal: 30,  val: c => c.best },
  { g: 'constance', id: 'streak60',  name: 'inébranlable',     desc: '60 jours de série',                       goal: 60,  val: c => c.best },
  { g: 'constance', id: 'streak100', name: 'centenaire',       desc: '100 jours de série',                      goal: 100, val: c => c.best },
  { g: 'constance', id: 'streak200', name: 'phare',            desc: '200 jours de série',                      goal: 200, val: c => c.best },
  { g: 'constance', id: 'streak365', name: 'tour du monde',    desc: '365 jours de série',                      goal: 365, val: c => c.best },
  { g: 'constance', id: 'active7',   name: 'première semaine', desc: '7 jours actifs, série ou pas',            goal: 7,   val: c => c.active },
  { g: 'constance', id: 'active30',  name: 'habitué',          desc: '30 jours actifs, série ou pas',           goal: 30,  val: c => c.active },
  { g: 'constance', id: 'active50',  name: 'cinquantaine',     desc: '50 jours actifs, série ou pas',           goal: 50,  val: c => c.active },
  { g: 'constance', id: 'active100', name: 'fidèle au poste',  desc: '100 jours actifs, série ou pas',          goal: 100, val: c => c.active },
  { g: 'constance', id: 'active200', name: 'loup de mer',      desc: '200 jours actifs, série ou pas',          goal: 200, val: c => c.active },
  { g: 'constance', id: 'active365', name: 'une année à bord', desc: '365 jours actifs, série ou pas',          goal: 365, val: c => c.active },
  { g: 'constance', id: 'month20',   name: 'mois rempli',      desc: '20 jours actifs dans un même mois',       goal: 20,  val: c => c.monthMax },
  { g: 'constance', id: 'weekend4',  name: 'week-ends au cap', desc: 'agis 4 week-ends entiers (samedi et dimanche)', goal: 4, val: c => c.weekends },
  { g: 'constance', id: 'weekend',   name: 'même le week-end', desc: 'agis un samedi et le dimanche suivant',   goal: 1,   val: c => c.weekend },

  { g: 'intensité', id: 'busy5',     name: 'journée chargée',  desc: '5 actions en un jour',                    goal: 5,   val: c => c.maxDay },
  { g: 'intensité', id: 'busy10',    name: 'tempête',          desc: '10 actions en un jour',                   goal: 10,  val: c => c.maxDay },
  { g: 'intensité', id: 'busy20',    name: 'ouragan',          desc: '20 actions en un jour',                   goal: 20,  val: c => c.maxDay },
  { g: 'intensité', id: 'busy30',    name: 'déluge',           desc: '30 actions en un jour',                   goal: 30,  val: c => c.maxDay },
  { g: 'intensité', id: 'perfect',   name: 'sans faute',       desc: 'termine toutes les tâches du jour (3 minimum)', goal: 1, val: c => c.perfect },
  { g: 'intensité', id: 'perfect5',  name: 'précision',        desc: '5 journées sans faute (3 tâches minimum)', goal: 5,  val: c => c.perfectDays },
  { g: 'intensité', id: 'perfect20', name: 'impeccable',       desc: '20 journées sans faute (3 tâches minimum)', goal: 20, val: c => c.perfectDays },
  { g: 'intensité', id: 'dawn',      name: 'aube',             desc: 'coche quelque chose entre 4 h et 7 h',    goal: 1,   val: c => c.early },
  { g: 'intensité', id: 'night',     name: 'veilleur',         desc: 'coche quelque chose entre 23 h et 4 h',   goal: 1,   val: c => c.night },
  { g: 'intensité', id: 'noon',      name: 'pause active',     desc: 'coche quelque chose entre 12 h et 14 h',  goal: 1,   val: c => c.noon },

  // Sport : « tac, tac, tac », on enchaîne.
  { g: 'sport', id: 'sport1',     name: 'échauffement',       desc: 'termine ta première tâche sport',           goal: 1,   val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sport5',     name: 'en jambes',          desc: 'termine 5 tâches sport',                    goal: 5,   val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sportTac',   name: 'tac, tac, tac',      desc: '3 tâches sport le même jour',               goal: 3,   val: c => c.sportMaxDay },
  { g: 'sport', id: 'sport10',    name: 'sportif',            desc: 'termine 10 tâches sport',                   goal: 10,  val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sportWeek3', name: 'rythme',             desc: 'du sport 3 jours dans la même semaine',     goal: 3,   val: c => c.sportWeek },
  { g: 'sport', id: 'sportDawn',  name: 'lève-tôt sportif',   desc: 'une tâche sport cochée avant 8 h',           goal: 1,   val: c => c.sportEarly },
  { g: 'sport', id: 'sport25',    name: 'athlète',            desc: 'termine 25 tâches sport',                   goal: 25,  val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sportWeek5', name: 'semaine d’athlète',  desc: 'du sport 5 jours dans la même semaine',     goal: 5,   val: c => c.sportWeek },
  { g: 'sport', id: 'sportRun7',  name: 'discipline de fer',  desc: 'du sport 7 jours d’affilée',                goal: 7,   val: c => c.sportRun },
  { g: 'sport', id: 'sport50',    name: 'marathonien',        desc: 'termine 50 tâches sport',                   goal: 50,  val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sport100',   name: 'triathlète',         desc: 'termine 100 tâches sport',                  goal: 100, val: c => catCount(c, 'sport') },
  { g: 'sport', id: 'sportRun30', name: 'machine',            desc: 'du sport 30 jours d’affilée',               goal: 30,  val: c => c.sportRun },
  { g: 'sport', id: 'sport250',   name: 'olympien',           desc: 'termine 250 tâches sport',                  goal: 250, val: c => catCount(c, 'sport') },

  { g: 'catégories', id: 'tagged20',  name: 'bien rangé',          desc: '20 tâches avec une catégorie',          goal: 20, val: c => c.tagged },
  { g: 'catégories', id: 'allround',  name: 'touche-à-tout',       desc: 'termine des tâches dans 5 catégories',  goal: 5,  val: c => CATS.filter(k => catCount(c, k.id)).length },
  { g: 'catégories', id: 'sante10',   name: 'prends soin de toi',  desc: 'termine 10 tâches santé',               goal: 10, val: c => catCount(c, 'sante') },
  { g: 'catégories', id: 'sante50',   name: 'pleine forme',        desc: 'termine 50 tâches santé',               goal: 50, val: c => catCount(c, 'sante') },
  { g: 'catégories', id: 'etudes10',  name: 'studieux',            desc: 'termine 10 tâches études',              goal: 10, val: c => catCount(c, 'etudes') },
  { g: 'catégories', id: 'etudes50',  name: 'tête bien faite',     desc: 'termine 50 tâches études',              goal: 50, val: c => catCount(c, 'etudes') },
  { g: 'catégories', id: 'travail10', name: 'au charbon',          desc: 'termine 10 tâches travail',             goal: 10, val: c => catCount(c, 'travail') },
  { g: 'catégories', id: 'travail50', name: 'bourreau de travail', desc: 'termine 50 tâches travail',             goal: 50, val: c => catCount(c, 'travail') },
  { g: 'catégories', id: 'maison10',  name: 'fée du logis',        desc: 'termine 10 tâches maison',              goal: 10, val: c => catCount(c, 'maison') },
  { g: 'catégories', id: 'maison50',  name: 'maison nickel',       desc: 'termine 50 tâches maison',              goal: 50, val: c => catCount(c, 'maison') },
  { g: 'catégories', id: 'social10',  name: 'bien entouré',        desc: 'termine 10 tâches social',              goal: 10, val: c => catCount(c, 'social') },
  { g: 'catégories', id: 'finances10', name: 'gestionnaire',       desc: 'termine 10 tâches finances',            goal: 10, val: c => catCount(c, 'finances') },
  { g: 'catégories', id: 'perso10',   name: 'temps pour soi',      desc: 'termine 10 tâches perso',               goal: 10, val: c => catCount(c, 'perso') },

  ...[2, 4, 5, 7, 9].map(i => ({ g: 'rangs', id: 'rank' + i, name: rankLabel(i), desc: `atteins le rang ${RANKS[i].name} (${RANKS[i].xp.toLocaleString('fr-FR')} xp)`, goal: RANKS[i].xp, val: c => c.xp })),

  // Rubriques : lire les fiches de conseils et les mettre en pratique.
  { g: 'rubriques', id: 'read1',    name: 'curieux',            desc: 'lis ta première fiche conseil',             goal: 1,   val: c => c.read },
  { g: 'rubriques', id: 'read5',    name: 'apprenti',           desc: 'lis 5 fiches conseils',                     goal: 5,   val: c => c.read },
  { g: 'rubriques', id: 'read12',   name: 'assidu',             desc: 'lis 12 fiches conseils',                    goal: 12,  val: c => c.read },
  { g: 'rubriques', id: 'rubric',   name: 'spécialiste',        desc: 'lis toutes les fiches d’une rubrique',      goal: 1,   val: c => c.rubFull },
  { g: 'rubriques', id: 'readAll',  name: 'encyclopédie',       desc: 'lis toutes les fiches conseils',            goal: self.BearingTips ? BearingTips.ALL.length : 24, val: c => c.read },
  { g: 'rubriques', id: 'tried1',   name: 'mise en pratique',   desc: 'ajoute une tâche depuis une fiche',         goal: 1,   val: c => c.tried },
  { g: 'rubriques', id: 'tried5',   name: 'cobaye',             desc: 'essaie 5 conseils des rubriques',           goal: 5,   val: c => c.tried },

  // Collection : compte les succès déjà débloqués (lu en direct pendant la vérification).
  ...[[10, 'collectionneur'], [25, 'chasseur de succès'], [50, 'légende vivante']].map(([n, name]) => ({ g: 'collection', id: 'achv' + n, name, desc: `débloque ${n} succès`, goal: n, val: () => Object.keys(S.achv).length })),
];

/* ---- Distinctions : des badges à niveaux. Chaque niveau franchi rapporte un coffre. ----
   tiers : seuils des niveaux ; unit : [singulier, pluriel] ; art : icône du badge ; hue : ses deux couleurs. */
const CAT_TIERS = [5, 10, 25, 50, 100, 250];
const DIST = [
  { id: 'tasks',   name: 'bâtisseur',           unit: ['tâche terminée', 'tâches terminées'],     art: 'Check',         hue: ['#5ff0a0', '#0f8a4c'], tiers: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2000], val: c => c.done },
  { id: 'streak',  name: 'flamme éternelle',    unit: ['jour de série', 'jours de série'],        art: 'Flame',         hue: ['#ffc061', '#e8481e'], tiers: [3, 7, 14, 30, 60, 100, 200, 365], val: c => c.best },
  { id: 'xp',      name: 'récolteur',           unit: ['xp récolté', 'xp récoltés'],              art: 'Xp',            hue: ['#fff07a', '#e89a00'], tiers: [100, 500, 1000, 2500, 5000, 10000, 25000, 50000], val: c => c.xp },
  { id: 'active',  name: 'fidèle au poste',     unit: ['jour actif', 'jours actifs'],             art: 'Calendar',      hue: ['#7cc8ff', '#2662d9'], tiers: [7, 30, 50, 100, 200, 365, 500], val: c => c.active },
  { id: 'subs',    name: 'pas à pas',           unit: ['étape terminée', 'étapes terminées'],     art: 'Tasks',         hue: ['#6ff0db', '#0d8a80'], tiers: [10, 25, 100, 250, 500, 1000], val: c => c.subs },
  { id: 'busy',    name: 'ouragan',             unit: ['action en un jour', 'actions en un jour'], art: 'Bolt',         hue: ['#d0a6ff', '#6a35d9'], tiers: [5, 10, 15, 20, 30], val: c => c.maxDay },
  { id: 'perfect', name: 'sans faute',          unit: ['journée parfaite', 'journées parfaites'], art: 'Star',          hue: ['#ffe27a', '#d08400'], tiers: [1, 5, 20, 50, 100], val: c => c.perfectDays },
  { id: 'dawn',    name: 'au chant du coq',     unit: ['action avant 8 h', 'actions avant 8 h'],  art: 'Clock',         hue: ['#ffc996', '#ea5f34'], tiers: [1, 10, 25, 50, 100, 250], val: c => c.am },
  { id: 'chests',  name: 'chasseur de trésors', unit: ['coffre ouvert', 'coffres ouverts'],       art: 'Coin',          hue: ['#f9dc7c', '#a8650f'], tiers: [1, 5, 10, 25, 50, 100], val: c => c.chestsOpen },
  { id: 'read',    name: 'encyclopédie',        unit: ['fiche lue', 'fiches lues'],               art: 'Lightbulb',     hue: ['#fff38a', '#d6a300'], tiers: [1, 5, 12, self.BearingTips ? BearingTips.ALL.length : 24], val: c => c.read },
  { id: 'sport',   name: 'olympien',            unit: ['tâche sport', 'tâches sport'],            art: 'Walk',          hue: ['#ff9a8a', '#d1302b'], tiers: [1, 5, 10, 25, 50, 100, 250], val: c => catCount(c, 'sport') },
  { id: 'sante',   name: 'pleine forme',        unit: ['tâche santé', 'tâches santé'],            art: 'Heart',         hue: ['#ffa6d2', '#d12d7c'], tiers: CAT_TIERS, val: c => catCount(c, 'sante') },
  { id: 'etudes',  name: 'tête bien faite',     unit: ['tâche études', 'tâches études'],          art: 'GraduationHat', hue: ['#a9b2ff', '#3b46cf'], tiers: CAT_TIERS, val: c => catCount(c, 'etudes') },
  { id: 'travail', name: 'bourreau de travail', unit: ['tâche travail', 'tâches travail'],        art: 'Gears',         hue: ['#b8c6d9', '#45566e'], tiers: CAT_TIERS, val: c => catCount(c, 'travail') },
  { id: 'maison',  name: 'maison nickel',       unit: ['tâche maison', 'tâches maison'],          art: 'Home',          hue: ['#93e6ff', '#1b86b3'], tiers: CAT_TIERS, val: c => catCount(c, 'maison') },
  { id: 'social',  name: 'bien entouré',        unit: ['tâche social', 'tâches social'],          art: 'Users',         hue: ['#f6a3ff', '#9e2bbd'], tiers: CAT_TIERS, val: c => catCount(c, 'social') },
  { id: 'finances', name: 'gestionnaire',       unit: ['tâche finances', 'tâches finances'],      art: 'PiggyBank',     hue: ['#a3f7bd', '#1b9452'], tiers: CAT_TIERS, val: c => catCount(c, 'finances') },
];

/* ============================== Utilitaires ============================== */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const ymd = R.ymd;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = R.addDays;
const today = () => ymd(new Date());
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const hexColor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '';
const img = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
const fmtDay = ds => parse(ds).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const fmtFull = ds => parse(ds).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, a, b) => n > 1 ? b : a;

/* ---- Garde-robe de la mascotte ----
   Trois emplacements (S.outfit) : chapeau, cou, décor. Ce qui est acheté est dans S.closet. Chaque pièce est dessinée dans le
   repère du corps (chapeau, cou : elle bouge avec lui) ou derrière la mascotte (décor). box : cadrage de sa vignette. */
const WEAR_SLOTS = [['hat', 'chapeaux'], ['neck', 'autour du cou'], ['bg', 'décors']];
// Sans contour, comme la mascotte : des aplats doux en dégradé, l'ombre en bas à droite. Les chapeaux englobent le crâne
// (de x = -2 à 140, bord juste au-dessus des yeux), le cou suit la ligne du menton.
const scarfArt = (c, over = '') => `<g class="mz-scarf"${c ? ` style="--sc:${c}"` : ''}><path d="M64 156Q78 172 77 189Q84 193 91 188Q92 168 80 150Z"/>${lo('M64 156Q78 172 77 189Q84 193 91 188Q92 168 80 150Z', .22)}<path d="M48 156Q50 178 42 199Q51 206 62 203Q71 180 70 156Z"/>${lo('M61 158Q63 182 54 204L62 203Q71 180 70 156Z', .14)}<path d="M39 139Q72 151 106 128Q117 130 116 142Q86 171 44 163Q31 152 39 139Z"/>${over}${lo('M40 157Q84 164 116 138Q117 141 116 143Q86 171 44 163Q41 160 40 157Z', .2)}${shine('M47 146Q76 151 102 136', 4, .28)}<path d="M50 144Q61 140 71 145Q76 154 71 165Q60 170 50 164Q45 154 50 144Z"/>${lo('M50 160Q62 164 73 158Q73 162 71 165Q60 170 50 164Z', .2)}${shine('M55 149Q60 147 65 148.5', 3.5, .4)}</g>`;
// Lumière et ombre des accessoires, dans le même sens que celles de la mascotte (d'en haut à gauche).
const lo = (d, o = .2) => `<path d="${d}" fill="#0a1238" opacity="${o}" stroke="none"/>`;
const shine = (d, w = 3.5, o = .6) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
const wearStar = (x, y, r, c = '#fff', o = 1) => `<path d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z" fill="${c}" opacity="${o}"/>`;
const wearBg = (k, id, stops, body) => `<defs><linearGradient id="${k}${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient><clipPath id="${k}${id}c"><circle cx="78" cy="122" r="112"/></clipPath></defs>
  <g clip-path="url(#${k}${id}c)"><rect x="-40" y="5" width="236" height="236" fill="url(#${k}${id})"/>${body}</g>`;
const wearFill = (k, id, a, b, c) => `<linearGradient id="${k}${id}" x1=".15" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const HAT_BOX = '-42 -44 212 132', NECK_BOX = '18 122 116 86', BG_BOX = '-36 8 228 228';
const WEAR = [
  { id: 'fleur', slot: 'hat', name: 'fleur', price: 60, box: '66 -8 84 84', art: k => `<defs>${wearFill(k, 'wf', '#ffc2da', '#ff93bd', '#f56ea3')}${wearFill(k, 'wg', '#ffe78a', '#ffcf45', '#f5a823')}</defs><g transform="translate(108 35) rotate(-8)"><path d="M10 14Q28 12 36 28Q18 34 8 20Z" fill="#4fc99a"/>${shine('M16 19Q24 20 29 25', 2.2, .4)}${[0, 72, 144, 216, 288].map(a => `<path d="M0 -3C-15 -10 -15 -30 0 -29C15 -30 15 -10 0 -3Z" fill="url(#${k}wf)" transform="rotate(${a})"/>`).join('')}${[0, 72, 144, 216, 288].map(a => `<path d="M0 -10V-17" stroke="#e0558f" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round" transform="rotate(${a})"/>`).join('')}<circle r="8.5" fill="url(#${k}wg)"/><circle cx="-2.5" cy="-2.8" r="2.6" fill="#fff" opacity=".6"/></g>` },
  { id: 'bonnet', slot: 'hat', name: 'bonnet', price: 90, box: HAT_BOX, art: k => `<defs>${wearFill(k, 'wa', '#74b2ff', '#4488ee', '#2b62c8')}${wearFill(k, 'wb', '#ffffff', '#eef4fe', '#c6d5ef')}</defs><circle cx="82" cy="-21" r="17" fill="url(#${k}wb)"/>${shine('M72 -25Q75 -32 82 -33', 3.5, .95)}<path d="M-1 60C-4 16 36 -14 80 -13C124 -12 146 14 139 50Q68 34 -1 60Z" fill="url(#${k}wa)"/><path d="M34 38Q36 6 64 -9M70 32Q74 6 78 -9M106 33Q110 6 96 -8" fill="none" stroke="#1f4fae" stroke-opacity=".28" stroke-width="4" stroke-linecap="round"/>${shine('M13 34Q20 12 40 2', 5, .4)}<path d="M-3 53Q66 25 138 41Q148 45 144 57Q142 64 134 62Q68 47 8 73Q-3 76 -7 66Q-10 57 -3 53Z" fill="url(#${k}wb)"/><path d="M10 54l3 11M28 48l2 11M47 43l2 12M67 41l1 12M87 41v11M106 43l-1 10M124 46l-1 10" fill="none" stroke="#8ea8d6" stroke-opacity=".6" stroke-width="3.4" stroke-linecap="round"/>` },
  { id: 'casquette', slot: 'hat', name: 'casquette', price: 110, box: HAT_BOX, art: k => `<defs>${wearFill(k, 'wa', '#ff8a7a', '#ee5648', '#c93a34')}${wearFill(k, 'wb', '#ef6152', '#d8453b', '#b02f2d')}</defs><ellipse cx="82" cy="-11" rx="8" ry="5" fill="#c93a34"/><path d="M0 60C-3 16 36 -11 80 -11C124 -11 146 16 139 51Q136 57 128 55Q68 42 12 64Q1 67 0 60Z" fill="url(#${k}wa)"/><path d="M80 -10Q58 8 60 44M82 -10Q112 6 112 47" fill="none" stroke="#8f201f" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>${shine('M14 34Q21 14 40 4', 5, .42)}${wearStar(34, 29, 12, '#fff', .95)}<path d="M66 45Q20 42 -8 54Q-34 64 -40 74Q-42 83 -30 82Q4 70 36 63Q58 59 72 58Q80 50 66 45Z" fill="url(#${k}wb)"/>${shine('M-28 72Q-6 58 26 52', 4, .32)}` },
  { id: 'paille', slot: 'hat', name: 'chapeau de paille', price: 150, box: '-46 -44 232 144', art: k => `<defs>${wearFill(k, 'wa', '#fff0bd', '#f8d98a', '#dcae55')}${wearFill(k, 'wb', '#fbe3a0', '#efc974', '#cf9d47')}${wearFill(k, 'wc', '#ff8577', '#ea5749', '#c33c37')}</defs><g transform="rotate(-9 70 46)"><path d="M-26 50C-26 38 20 32 70 32S166 38 166 50S122 68 70 68S-26 62 -26 50Z" fill="url(#${k}wb)"/><path d="M-26 50C-26 62 18 68 70 68S166 62 166 50Q150 60 70 61Q-10 60 -26 50Z" fill="#a8752a" opacity=".22"/>${shine('M-12 47Q6 40 28 38', 4, .5)}<path d="M20 47C18 -4 38 -24 70 -24S122 -4 120 47Q70 62 20 47Z" fill="url(#${k}wa)"/><path d="M29 6Q70 18 111 6M40 -11Q70 -4 100 -11" fill="none" stroke="#b98230" stroke-opacity=".32" stroke-width="2.6" stroke-linecap="round"/>${shine('M32 14Q35 -5 50 -13', 5, .6)}<path d="M19.6 29Q70 44 120.4 29L120 47Q70 62 20 47Z" fill="url(#${k}wc)"/></g>` },
  { id: 'sorcier', slot: 'hat', name: 'chapeau de sorcier', price: 220, box: '-48 -80 240 176', art: k => `<defs>${wearFill(k, 'wa', '#a98aff', '#7a55e2', '#5032ae')}${wearFill(k, 'wb', '#8763ec', '#6240c6', '#432896')}${wearFill(k, 'wc', '#ffe58c', '#ffc93f', '#ee9f1e')}</defs><g transform="rotate(-8 70 46)"><path d="M-26 50C-26 38 20 33 70 33S166 38 166 50S122 67 70 67S-26 62 -26 50Z" fill="url(#${k}wb)"/><path d="M-26 50C-26 62 18 67 70 67S166 62 166 50Q150 59 70 60Q-10 59 -26 50Z" fill="#1c0d52" opacity=".25"/>${shine('M-12 47Q6 41 24 39', 4, .3)}<path d="M12 46C33 18 47 -18 60 -46C68 -66 98 -72 118 -50Q124 -42 114 -42C102 -42 98 -34 101 -22C106 6 113 28 122 47Q70 62 12 46Z" fill="url(#${k}wa)"/>${lo('M114 -42C102 -42 98 -34 101 -22C106 6 112 28 120 47Q110 51 98 53C96 20 88 -6 84 -26C84 -40 98 -47 114 -42Z', .16)}${shine('M42 18Q56 -10 66 -38', 5, .32)}<path d="M22 33Q70 47 116.5 33L122 47Q70 62 12 46Z" fill="url(#${k}wc)"/><rect x="59" y="38" width="22" height="17" rx="5" fill="#fff4c8"/><rect x="65" y="43" width="10" height="7" rx="2.5" fill="#6240c6"/></g>${wearStar(62, 8, 12, '#ffe08a')}${wearStar(84, -20, 7, '#ffe08a')}${wearStar(98, 16, 5, '#ffe08a', .8)}` },
  { id: 'couronne', slot: 'hat', name: 'couronne', price: 350, box: HAT_BOX, art: k => `<defs>${wearFill(k, 'wa', '#ffea96', '#ffcb3d', '#f0a21f')}${wearFill(k, 'wb', '#ffd95c', '#f7b42b', '#dc8a14')}</defs><g transform="rotate(-7 70 44)"><circle cx="4" cy="-8" r="7.5" fill="#ffe596"/><circle cx="70" cy="-26" r="9" fill="#ffe596"/><circle cx="136" cy="-8" r="7.5" fill="#ffc94a"/><path d="M12 46L2 0Q1 -8 9 -4L38 15Q42 17 45 13L64 -17Q70 -25 76 -17L95 13Q98 17 102 15L131 -4Q139 -8 138 0L128 46Q126 52 119 54Q70 66 21 54Q14 52 12 46Z" fill="url(#${k}wa)"/><path d="M9.5 35Q70 53 130.5 35L128 46Q126 52 119 54Q70 66 21 54Q14 52 12 46Z" fill="url(#${k}wb)"/>${shine('M13 10L17 28', 5, .6)}${shine('M55 8L66 -9', 4, .5)}<circle cx="70" cy="26" r="9" fill="#ff5f7a"/><circle cx="36" cy="25" r="5.5" fill="#4fd3e0"/><circle cx="104" cy="25" r="5.5" fill="#4fd3e0"/><g fill="#fff" opacity=".75"><circle cx="67" cy="23" r="2.6"/><circle cx="34.5" cy="23.5" r="1.6"/><circle cx="102.5" cy="23.5" r="1.6"/><circle cx="67.5" cy="-28.5" r="2.4"/></g></g>` },
  { id: 'rouge', slot: 'neck', name: 'écharpe rouge', price: 60, box: NECK_BOX, art: () => scarfArt('#ee5648') },
  { id: 'noeud', slot: 'neck', name: 'nœud papillon', price: 90, box: NECK_BOX, art: k => `<defs>${wearFill(k, 'wn', '#74b2ff', '#4488ee', '#2b62c8')}</defs><path d="M44 139Q74 149 103 130Q109 133 108 139Q78 160 45 149Q41 144 44 139Z" fill="#2b62c8"/><g transform="translate(68 151) rotate(-9)"><path d="M0 -4Q-20 -20 -32 -17Q-38 -15 -38 0Q-38 15 -32 17Q-20 20 0 4Q20 20 32 17Q38 15 38 0Q38 -15 32 -17Q20 -20 0 -4Z" fill="url(#${k}wn)"/><path d="M-12 -2L-25 -5M-12 3L-24 7M12 -2L25 -5M12 3L24 7" stroke="#1f4fae" stroke-opacity=".35" stroke-width="2.6" stroke-linecap="round"/>${shine('M-30 -10Q-22 -11 -15 -7M16 -8Q23 -12 30 -10', 3.2, .45)}<rect x="-9" y="-10" width="18" height="20" rx="7.5" fill="#8cc0ff"/></g>` },
  { id: 'rayee', slot: 'neck', name: 'écharpe rayée', price: 110, box: NECK_BOX, art: () => scarfArt('#2fae7d', '<g fill="#f6f4ec"><path d="M80 142.6L87.5 140Q93 150 92 160L84.5 163Q86 152 80 142.6Z"/><path d="M99 133L105.5 128.5Q112 137 111 147L104 153Q106 142 99 133Z"/><path d="M47.5 181L67.4 185.5L65.2 193.5L44.9 189Z"/><path d="M77.2 175L91.2 174.5L91.2 182L77.2 182.5Z"/></g>') },
  { id: 'medaille', slot: 'neck', name: 'médaille d’or', price: 180, box: NECK_BOX, art: k => `<defs>${wearFill(k, 'wm', '#ffea96', '#ffcb3d', '#f0a21f')}${wearFill(k, 'wr', '#74a4ff', '#4a7cf2', '#2f57c4')}</defs><path d="M103 131L91 136L64 167L78 172Z" fill="#2f57c4"/><path d="M44 138L58 139.5L82 167L68 172Z" fill="url(#${k}wr)"/><circle cx="73" cy="181" r="18" fill="url(#${k}wm)"/><circle cx="73" cy="181" r="12.5" fill="#f2a828" opacity=".55"/>${shine('M60 175Q63 168 70 166.5', 3.4, .8)}${wearStar(73, 181, 10, '#fff8dc')}` },
  { id: 'etoiles', slot: 'bg', name: 'nuit étoilée', price: 150, box: BG_BOX, art: k => wearBg(k, 'be', ['#0d1440', '#27357f', '#5a4fa8'], `<circle cx="146" cy="62" r="17" fill="#ffe9b0"/><circle cx="154" cy="56" r="15" fill="#1a2560"/>${wearStar(2, 74, 8)}${wearStar(-12, 128, 5, '#fff', .8)}${wearStar(166, 122, 7)}${wearStar(150, 166, 4, '#fff', .8)}${wearStar(40, 28, 5, '#fff', .8)}${wearStar(8, 172, 4, '#fff', .7)}`) },
  { id: 'montagne', slot: 'bg', name: 'montagne', price: 180, box: BG_BOX, art: k => wearBg(k, 'bm', ['#6fb7ea', '#cfeaf7'], '<path d="M-40 190L14 92L58 160L118 70L196 190V240H-40Z" fill="#5f7fa6"/><path d="M14 92L-3 123L10 116L19 126L32 120ZM118 70L95 105L110 98L121 110L134 100L141 106Z" fill="#fff"/><path d="M-40 206Q40 174 100 196T196 190V240H-40Z" fill="#3f8a5c"/>') },
  { id: 'plage', slot: 'bg', name: 'plage', price: 180, box: BG_BOX, art: k => wearBg(k, 'bp', ['#ff8f6b', '#ffc27a', '#ffe3a6'], '<circle cx="138" cy="128" r="24" fill="#fff3c9"/><rect x="-40" y="146" width="236" height="52" fill="#2f9fc4"/><path d="M-20 160h36M120 158h44M136 172h34M-24 178h26" stroke="#bdeaf5" stroke-width="4" stroke-linecap="round"/><path d="M-40 202Q40 184 110 196T196 192V240H-40Z" fill="#f0cf8e"/>') },
  { id: 'neige', slot: 'bg', name: 'forêt enneigée', price: 200, box: BG_BOX, art: k => wearBg(k, 'bn', ['#24405f', '#6d93b5'], `<path d="M-4 108L-28 160H-14L-34 200H26L6 160H20ZM152 96L126 152H140L120 198H184L164 152H178Z" fill="#1f5a4c"/><path d="M-4 108L-15 132L-4 127L7 132ZM152 96L140 121L152 116L164 121Z" fill="#fff"/><path d="M-40 204Q40 182 100 198T196 192V240H-40Z" fill="#eef6fb"/>${[[24, 40], [60, 22], [118, 46], [148, 70], [-10, 84], [176, 118], [108, 20], [12, 66], [-22, 128]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${3 + i % 3}" fill="#fff" opacity=".85"/>`).join('')}`) },
];
const wearOf = id => WEAR.find(w => w.id === id);
const ownsWear = id => S.premium || S.closet.includes(id);
const wearIco = w => `<svg class="wd-art" viewBox="${w.box}" aria-hidden="true">${w.art('wi' + w.id)}</svg>`;
// Au moins une pièce portée n'est plus à soi (code promo désactivé) : elle retourne en boutique.
function dropUnowned() { for (const [k] of WEAR_SLOTS) if (S.outfit[k] && !ownsWear(S.outfit[k])) S.outfit[k] = ''; }
function openWard() { renderWard(); openSub('wardPage'); haptic('light'); }
function renderWard() {
  $('#wardBody').innerHTML = `<nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button><span class="purse ${S.coins < 0 ? 'neg' : ''}">${ico('Coin')}<b>${S.coins.toLocaleString('fr-FR')}</b></span></nav>
    <h1 class="sub-t">garde-robe</h1>
    <div class="wd-hero" id="wdHero">${mascotSvg('happy')}</div>
    ${WEAR_SLOTS.map(([slot, name]) => `<h2 class="sh-sec">${name}</h2><div class="wd-grid">${WEAR.filter(w => w.slot === slot).map(w => {
      const own = ownsWear(w.id), on = S.outfit[slot] === w.id;
      return `<button class="sh-card wd-item ${on ? 'on' : ''}" data-wear="${w.id}"${own ? ` aria-pressed="${on}"` : ''}>
        ${wearIco(w)}<b>${w.name}</b>${on ? `<span class="wd-st on">${ico('Check')}porté</span>` : own ? '<span class="wd-st">mettre</span>'
          : `<span class="sh-price ${S.coins < w.price ? 'short' : ''}">${ico('Coin')}${w.price}</span>`}</button>`; }).join('')}</div>`).join('')}`;
}
function setWear(w, on) {
  S.outfit[w.slot] = on ? w.id : '';
  save(); renderWard(); if (tab === 'shop') renderShop();
  haptic(on ? 'light' : 'tick'); sfx(on ? 'pop' : 'uncheck');
  const h = $('#wdHero'); if (h && on) h.classList.add('pop');
}
function tapWear(id) {
  const w = wearOf(id); if (!w) return;
  if (ownsWear(id)) return setWear(w, S.outfit[w.slot] !== id);
  // Avant d'acheter, la fenêtre montre la mascotte avec la pièce sur elle.
  confirmBuy(w.name, w.price, `<div class="wd-try">${mascotSvg('happy', '', { ...S.outfit, [w.slot]: id })}</div>`, () => { S.closet.push(id); S.outfit[w.slot] = id; setTimeout(() => { const h = $('#wdHero'); if (h) h.classList.add('pop'); }); });
}

/* ============================== État & stockage ============================== */
const fresh = () => ({
  v: 1,
  profile: { name: '', goal: '', avatar: '', banner: '', bannerColor: '' },
  tasks: [], rewards: [], xp: 0, log: {}, since: today(),
  coins: 0, lastLogin: '', loginRun: 0, premium: false, promoFz: 0, freezes: 0, frozen: {}, owned: [], shop: [], bought: [],
  closet: [], outfit: { hat: '', neck: '', bg: '' },   // garde-robe de la mascotte : pièces achetées, pièces portées
  achv: {}, stats: { done: 0, subs: 0, early: 0, night: 0, noon: 0, sugg: 0, sportEarly: 0, cats: {}, pop: '', tried: 0, am: 0, chestsOpen: 0 },
  read: {},                                         // fiches de conseils lues : id → date
  rubChest: {},                                     // coffres des rubriques déjà ouverts : id de rubrique → 1
  quiz: {},                                         // quiz des rubriques : id de rubrique → meilleur score (bonnes réponses)
  xpLog: {}, recapSeen: '',                         // xp récoltée par jour (pour le récap) · lundi du dernier récap vu
  lbLog: {},                                        // xp qui compte au classement, par jour : sans l'xp des coffres ni le bonus des boosts
  chests: [], chestDay: '',                         // coffres à ouvrir (raretés) · jour du dernier coffre de journée terminée
  boost: { x: 1, until: 0 },                        // boost d'xp : multiplicateur jusqu'à until (ms)
  dist: {},                                         // distinctions : id → dates des niveaux franchis (« - » : déjà franchi avant, sans coffre)
  distOpen: [],                                     // coffres de distinction à récupérer : un id par niveau franchi, ouvert en touchant la distinction
  twins: {},                                        // flammes jumelles déjà annoncées : id de l'ami → 1
  questPop: '',                                     // jour de la dernière quête à deux proposée (une par jour)
  rerolls: 0,                                       // relances de quête achetées en boutique (au plus REROLL_MAX)
  goals: {},                                        // paliers de série atteints : n → date (« - » : déjà franchi avant les paliers, sans pièces)
  tuto: 0,                                          // tuto : 0 jamais vu, 2 guidage en cours, 1 terminé
  news: ANNOUNCE.id, newsPop: ANNOUNCE.id,          // annonce : coffre offert et fenêtre vue dernière annonce reçue (son coffre offert) ; une nouvelle installation est à jour
  coach: { i: 0, t0: 0 },                           // guidage : étape en cours, début (pour retrouver la tâche du tuto)
  settings: { notif: false, time: '09:00', level: 'regular', haptics: true, sound: true, theme: '', calm: false, week: false, doneOpen: false },
});

// Lien d'une tâche : http(s) seulement ; « exemple.fr/page » devient « https://exemple.fr/page ».
// Renvoie '' si vide, null si ce n'est pas un lien.
function cleanLink(v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
  try {
    const u = new URL(v);
    if (!/^https?:$/.test(u.protocol) || !(u.hostname.includes('.') || u.hostname === 'localhost')) return null;
    return u.href.length <= 600 ? u.href : null;
  } catch { return null; }
}
const linkHost = l => { try { return new URL(l).hostname.replace(/^www\./, ''); } catch { return 'lien'; } };

// Quantité d'une tâche : n doses (2 à 99) et le nom d'une dose (« 100 ml », « verre »…), facultatif.
const QTY_MAX = 99;
// Bio du profil : 50 caractères au plus, sur une ligne, sans caractères invisibles.
const BIO_MAX = 50;
const cleanBio = v => typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()].slice(0, BIO_MAX).join('').trim() : '';
// Note d'une tâche : texte libre, sur plusieurs lignes.
const NOTE_MAX = 2000;
const cleanNote = v => { const n = str(v, NOTE_MAX).replace(/\r\n?/g, '\n'); return n.trim() ? n : ''; };
function cleanQty(q) {
  if (!q || typeof q !== 'object') return null;
  const n = Math.floor(Number(q.n));
  return n >= 2 ? { n: Math.min(n, QTY_MAX), u: str(q.u, 24).trim() } : null;
}
function cleanTask(t) {
  if (!t || typeof t !== 'object' || !str(t.title, 1)) return null;
  const o = {
    id: str(t.id, 32) || uid(), title: str(t.title, 120),
    freq: ['once', 'daily', 'weekly', 'monthly'].includes(t.freq) ? t.freq : 'once',
    time: /^\d{2}:\d{2}$/.test(t.time) ? t.time : '',
    rem: R.remList(t.rem),                         // rappels, en minutes avant l'heure (0 = à l'heure)
    date: isDate(t.date) ? t.date : today(),
    days: Array.isArray(t.days) ? [...new Set(t.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : [],
    subs: [], done: {}, subDone: {}, created: Number(t.created) || Date.now(),
    cat: CAT[t.cat] ? t.cat : '',
    link: cleanLink(t.link) || '',
    note: cleanNote(t.note),
    skip: {},                                      // jours sautés d'une tâche récurrente (repoussée au lendemain)
    prog: {},                                      // jours où elle a été passée « en cours » (glisser à droite)
    qty: cleanQty(t.qty), count: {},               // quantité : n fois une dose (ex. 10 × 100 ml), et où on en est chaque jour
    until: isDate(t.until) && t.until >= (isDate(t.date) ? t.date : '') ? t.until : '',   // dernier jour (tâche proposée pour quelques jours)
    post: t.post && isDate(t.post.from) ? { from: t.post.from, n: clamp(Math.round(Number(t.post.n)) || 1, 1, 999) } : null,   // repoussée : jour prévu au départ, nombre de fois
    ord: Number.isFinite(t.ord) ? t.ord : null,    // place choisie à la main dans la liste (glisser pour réordonner)
  };
  if (o.qty && t.count && typeof t.count === 'object') for (const k in t.count) {
    const v = Math.floor(Number(t.count[k]));
    if (isDate(k) && v > 0) o.count[k] = Math.min(v, o.qty.n);
  }
  if (t.skip && typeof t.skip === 'object') for (const k in t.skip) if (isDate(k)) o.skip[k] = 1;
  if (t.prog && typeof t.prog === 'object') for (const k in t.prog) if (isDate(k)) o.prog[k] = 1;
  if (o.freq === 'weekly' && !o.days.length) o.days = [parse(o.date).getDay()];
  (Array.isArray(t.subs) ? t.subs : []).forEach(s => { if (s && str(s.title, 1)) o.subs.push({ id: str(s.id, 32) || uid(), title: str(s.title, 100) }); });
  if (t.done && typeof t.done === 'object') for (const k in t.done) if (isDate(k)) o.done[k] = 1;
  if (t.subDone && typeof t.subDone === 'object') for (const k in t.subDone) {
    if (isDate(k) && Array.isArray(t.subDone[k])) o.subDone[k] = t.subDone[k].filter(x => typeof x === 'string').slice(0, 100);
  }
  return o;
}

function sanitize(o) {
  const s = fresh();
  if (!o || typeof o !== 'object') return s;
  const p = o.profile || {};
  s.profile = { name: str(p.name, 24), bio: cleanBio(p.bio), goal: str(p.goal, 120), avatar: img(p.avatar), banner: img(p.banner), bannerColor: hexColor(p.bannerColor) };
  s.tasks = (Array.isArray(o.tasks) ? o.tasks : []).map(cleanTask).filter(Boolean);
  s.rewards = (Array.isArray(o.rewards) ? o.rewards : []).filter(r => r && typeof r.key === 'string' && Number.isFinite(r.amount) && isDate(r.date))
    .map(r => ({ key: str(r.key, 80), tid: str(r.tid, 32), amount: Math.max(0, Math.round(r.amount)), label: str(r.label, 120), date: r.date, claimed: !!r.claimed, coins: Math.max(0, Math.round(Number(r.coins) || 0)), got: Math.max(0, Math.round(Number(r.got) || 0)), lbd: isDate(r.lbd) ? r.lbd : '' }));
  s.xp = Math.max(0, Math.round(Number(o.xp) || 0));
  if (o.log && typeof o.log === 'object') for (const k in o.log) if (isDate(k) && o.log[k] > 0) s.log[k] = Math.round(o.log[k]);
  s.since = isDate(o.since) ? o.since : (Object.keys(s.log).sort()[0] || today());
  // Succès : compteurs (reconstitués depuis les tâches existantes si la sauvegarde est ancienne) et dates de déblocage.
  const os = o.stats && typeof o.stats === 'object' ? o.stats : null, cnt = v => Math.max(0, Math.round(Number(v) || 0));
  s.stats = os
    ? { done: cnt(os.done), subs: cnt(os.subs), early: os.early ? 1 : 0, night: os.night ? 1 : 0, noon: os.noon ? 1 : 0, sugg: os.sugg ? 1 : 0, sportEarly: os.sportEarly ? 1 : 0, cats: {}, pop: isDate(os.pop) ? os.pop : '', tried: cnt(os.tried), am: cnt(os.am), chestsOpen: cnt(os.chestsOpen) }
    : { done: s.tasks.reduce((a, t) => a + Object.keys(t.done).length, 0), subs: s.tasks.reduce((a, t) => a + Object.values(t.subDone).reduce((b, l) => b + l.length, 0), 0), early: 0, night: 0, noon: 0, sugg: 0, sportEarly: 0, cats: {}, tried: 0, am: 0, chestsOpen: 0 };
  // Tâches terminées par catégorie (reconstituées depuis les tâches si la sauvegarde n'en a pas).
  if (os && os.cats && typeof os.cats === 'object') CATS.forEach(c => { if (os.cats[c.id] > 0) s.stats.cats[c.id] = cnt(os.cats[c.id]); });
  else s.tasks.forEach(t => { if (t.cat) s.stats.cats[t.cat] = (s.stats.cats[t.cat] || 0) + Object.keys(t.done).length; });
  s.tuto = o.tuto === 1 || o.tuto === 2 ? o.tuto : (o.profile && str(o.profile.name, 1) ? 1 : 0);
  if (o.coach && typeof o.coach === 'object') s.coach = { i: Math.max(0, Math.round(Number(o.coach.i)) || 0), t0: Number(o.coach.t0) || 0 };   // ancien utilisateur (déjà un pseudo) : pas de tuto
  if (o.read && typeof o.read === 'object' && self.BearingTips) BearingTips.ALL.forEach(t => { if (isDate(o.read[t.id])) s.read[t.id] = o.read[t.id]; });
  if (o.rubChest && typeof o.rubChest === 'object' && self.BearingTips) BearingTips.RUBRIQUES.forEach(r => { if (o.rubChest[r.id]) s.rubChest[r.id] = 1; });
  if (o.quiz && typeof o.quiz === 'object' && self.BearingTips) BearingTips.RUBRIQUES.forEach(r => { const v = Math.round(Number(o.quiz[r.id])); if (r.quiz && v > 0) s.quiz[r.id] = Math.min(v, r.quiz.length); });
  if (o.achv && typeof o.achv === 'object') ACH.forEach(a => { if (isDate(o.achv[a.id])) s.achv[a.id] = o.achv[a.id]; });
  // Pièces, gels de série, couleurs achetées.
  s.coins = Number.isFinite(o.coins) ? Math.round(o.coins) : 0;
  s.lastLogin = isDate(o.lastLogin) ? o.lastLogin : '';
  s.loginRun = Math.max(0, Math.round(Number(o.loginRun) || 0));
  s.premium = o.premium === true;
  s.promoFz = clamp(Math.round(Number(o.promoFz) || 0), 0, FREEZE_MAX);   // gels achetés avant le code promo (rendus s'il est désactivé)
  s.freezes = clamp(Math.round(Number(o.freezes) || 0), 0, FREEZE_MAX);
  if (o.frozen && typeof o.frozen === 'object') for (const k in o.frozen) if (isDate(k)) s.frozen[k] = 1;
  if (o.goals && typeof o.goals === 'object') GOALS.forEach(g => { const v = o.goals[g.n]; if (isDate(v) || v === '-') s.goals[g.n] = v; });
  else if (o.log) s.goals = null;
  if (o.dist && typeof o.dist === 'object') DIST.forEach(d => { const v = o.dist[d.id]; if (Array.isArray(v)) s.dist[d.id] = v.filter(x => isDate(x) || x === '-').slice(0, d.tiers.length); });
  else if (o.log) s.dist = null;                     // sauvegarde d'avant les distinctions : niveaux marqués sans coffre (distReady)
  s.distOpen = (Array.isArray(o.distOpen) ? o.distOpen : []).filter(id => DIST.some(d => d.id === id)).slice(0, 200);
  s.chests = (Array.isArray(o.chests) ? o.chests : []).filter(r => CHEST[r]).slice(0, CHEST_MAX);
  s.chestDay = isDate(o.chestDay) ? o.chestDay : '';
  s.questPop = isDate(o.questPop) ? o.questPop : '';
  s.rerolls = clamp(Math.round(Number(o.rerolls) || 0), 0, REROLL_MAX);
  if (o.twins && typeof o.twins === 'object') Object.keys(o.twins).slice(0, 200).forEach(k => { if (/^[\w-]{1,32}$/.test(k)) s.twins[k] = 1; });
  const xl = o.xpLog && typeof o.xpLog === 'object' ? o.xpLog : {}, xmin = addDays(today(), -70);
  for (const k in xl) if (isDate(k) && k >= xmin && Number(xl[k]) > 0) s.xpLog[k] = Math.round(Number(xl[k]));
  // Sauvegarde d'avant le classement sans coffres ni boosts : on repart de l'xp récoltée (la semaine en cours seulement en dépend).
  const ll = o.lbLog && typeof o.lbLog === 'object' ? o.lbLog : s.xpLog;
  for (const k in ll) if (isDate(k) && k >= xmin && Number(ll[k]) > 0) s.lbLog[k] = Math.round(Number(ll[k]));
  s.recapSeen = isDate(o.recapSeen) ? o.recapSeen : '';
  s.news = typeof o.news === 'string' ? o.news.slice(0, 40) : '';
  s.newsPop = typeof o.newsPop === 'string' ? o.newsPop.slice(0, 40) : '';
  const bo = o.boost || {};
  s.boost = Number(bo.until) > Date.now() ? { x: clamp(Math.round(Number(bo.x)) || 2, 2, 3), until: Math.min(Number(bo.until), Date.now() + 864e5) } : { x: 1, until: 0 };                    // sauvegarde d'avant les paliers : marqués au démarrage (voir init)
  s.owned = Array.isArray(o.owned) ? THEMES.filter(t => t.id && o.owned.includes(t.id)).map(t => t.id) : [];
  s.closet = Array.isArray(o.closet) ? WEAR.filter(w => o.closet.includes(w.id)).map(w => w.id) : [];
  WEAR_SLOTS.forEach(([k]) => { const w = o.outfit && wearOf(o.outfit[k]); if (w && w.slot === k && (s.premium || s.closet.includes(w.id))) s.outfit[k] = w.id; });
  s.shop = (Array.isArray(o.shop) ? o.shop : []).filter(x => x && typeof x.title === 'string' && x.title.trim())
    .slice(0, 30).map(x => ({ id: str(x.id, 16) || uid(), title: str(x.title, 40).trim(), price: clamp(Math.round(Number(x.price) || 0), 1, 9999) }));
  s.bought = (Array.isArray(o.bought) ? o.bought : []).filter(x => x && isDate(x.date)).slice(0, 50).map(x => ({ title: str(x.title, 40), price: Math.max(0, Math.round(Number(x.price) || 0)), date: x.date }));
  const st = o.settings || {};
  s.settings = { notif: !!st.notif, time: '09:00', level: 'regular', haptics: st.haptics !== false, sound: st.sound !== false, theme: THEMES.some(t => t.id === st.theme) ? st.theme : '', calm: st.calm === true, week: st.week === true, doneOpen: st.doneOpen === true };
  if (s.settings.theme && !s.owned.includes(s.settings.theme)) s.owned.push(s.settings.theme);   // couleur choisie avant la boutique : offerte
  return s;
}

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); if (raw) return sanitize(JSON.parse(raw)); }
  catch {
    // Sauvegarde illisible : on la met de côté (jamais écrasée) avant de repartir de zéro, pour pouvoir la récupérer.
    try { if (raw && !localStorage.getItem(KEY + ':secours')) localStorage.setItem(KEY + ':secours', raw); } catch {}
  }
  return fresh();
}

let S = load();

/* ---- Retours haptiques ----
   Android/Chrome : Vibration API.
   iPhone/iPad : Safari n'a pas de vibrate(), et depuis iOS 26.5 le tic d'un <input type=checkbox switch> ne se joue
   plus quand le code le bascule : il faut que ce soit le doigt de l'utilisateur qui le touche. On glisse donc un
   interrupteur invisible (.hx) dans certains boutons : le vrai toucher le bascule. */
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const CAN_VIBRATE = typeof navigator.vibrate === 'function';
// Effets sonores (sfx.js), coupables dans les paramètres.
const sfx = (name, ...a) => { if (self.BearingSfx && S.settings.sound) BearingSfx.play(name, ...a); };
// kind : un nom de motif, ou directement un motif [vibre, pause, vibre…] en millisecondes.
const HAPTIC = {
  tick: [8], light: [12], medium: [20], heavy: [35], success: [15, 50, 30], rank: [20, 60, 20, 60, 40], nope: [30, 60, 30],
  ignite: [8, 40, 12, 35, 18, 30, 26, 25, 70],                       // la flamme s'embrase : crescendo
  cascade: [6, 54, 6, 54, 6, 54, 6, 54, 6, 54, 6, 54, 6],            // les 7 jours de la semaine apparaissent
  party: [40, 70, 40, 70, 40, 70, 120],                              // palier atteint
};
const haptic = kind => {
  if (!CAN_VIBRATE || !S.settings.haptics) return;
  try { navigator.vibrate(Array.isArray(kind) ? kind : HAPTIC[kind] || HAPTIC.tick); } catch {}
};
/* ---- Une vibration à chaque toucher ----
   Android : un tic au clic pour tout ce qui se touche (les actions qui ont leur propre retour le remplacent aussitôt).
   iPhone : l'interrupteur invisible ne va que là où il ne gêne rien. C'est un contrôle natif : posé sur une zone où
   l'on fait défiler la page, il garde le glissé pour lui (la page ne défile plus). Et il ne doit jamais apparaître ou
   disparaître sous le doigt pendant un toucher : Safari choisit la cible du tap au début du geste et abandonne le clic
   si, à la fin, ce n'est plus le même élément (d'où des boutons qu'il fallait toucher plusieurs fois).
   Il est donc posé une fois pour toutes dans la barre de navigation, les messages, les bulles du tuto et les
   interrupteurs des paramètres (y compris celui de « vibrations », même éteint : activer comme désactiver se sent). */
const TAP = 'button, a[href], [role="button"], [role="switch"], summary';
const HX = '<input class="hx" type="checkbox" switch aria-hidden="true" tabindex="-1">';
const hxSpot = b => b.matches('.tgl') || !!b.closest('.tabbar, .toast, .coach-tip, .sf, .ch-stage, .sp-flame, .qz-foot');   // + écran de série et coffre : aucun défilement à gêner
function syncSwitches() {
  const ios = IOS && !CAN_VIBRATE;
  document.querySelectorAll(TAP).forEach(b => {
    const want = ios && (S.settings.haptics || b.id === 'tglHaptics') && !b.disabled && hxSpot(b);
    const has = b.querySelector(':scope > .hx');
    if (want && !has) {
      b.insertAdjacentHTML('beforeend', HX);
      if (getComputedStyle(b).position === 'static') b.classList.add('hx-host');
    } else if (!want && has) has.remove();
  });
}
/* ---- Défiler n'est pas toucher ----
   L'interrupteur invisible se bascule même quand le doigt le traverse en glissant, et son « click » déclencherait alors
   le bouton. Si le doigt a bougé de plus de quelques pixels, ce clic-là est ignoré. Les autres clics ne sont pas
   concernés : le navigateur n'en envoie pas après un défilement, et un tap un peu appuyé doit rester un tap. */
const SLOP = 10;
let touch0 = null, slid = false, slidAt = 0;
function guardScrollTaps() {
  const opt = { capture: true, passive: true };
  document.addEventListener('touchstart', e => { const t = e.touches[0]; touch0 = { x: t.clientX, y: t.clientY }; slid = e.touches.length > 1; slidAt = 0; }, opt);   // nouveau geste : l'ancien glissé ne compte plus
  document.addEventListener('touchmove', e => {
    if (!touch0 || slid) return;
    const t = e.touches[0];
    if (Math.hypot(t.clientX - touch0.x, t.clientY - touch0.y) > SLOP) slid = true;
  }, opt);
  document.addEventListener('touchend', () => { if (slid) slidAt = performance.now(); touch0 = null; }, opt);
  document.addEventListener('touchcancel', () => { if (touch0) slidAt = performance.now(); touch0 = null; slid = false; }, opt);
  document.addEventListener('click', e => {
    if (!slidAt || performance.now() - slidAt > 700) return;
    if (!(e.target.classList && e.target.classList.contains('hx'))) return;
    slidAt = 0;
    // le bouton ne réagit pas, mais l'interrupteur garde son comportement normal (le contrarier perturbe le défilement)
    e.stopImmediatePropagation();
  }, true);
}

let hxQueued = false;
function watchTaps() {
  new MutationObserver(() => {
    if (hxQueued || !(IOS && !CAN_VIBRATE)) return;
    hxQueued = true; requestAnimationFrame(() => { hxQueued = false; syncSwitches(); });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', e => {
    const x = e.target;
    // iPhone : le doigt a touché l'interrupteur invisible. Si son bouton doit faire quelque chose par défaut
    // (envoyer un formulaire, ouvrir un lien), on le lui fait faire nous-mêmes.
    if (x.classList && x.classList.contains('hx')) {
      const host = x.parentElement;
      if (host && host.matches('a[href]')) { e.stopPropagation(); window.open(host.href, host.target || '_self', host.target === '_blank' ? 'noopener' : ''); }
      else if (host && (host.matches('label') || (host.tagName === 'BUTTON' && host.type === 'submit' && host.form))) { e.stopPropagation(); host.click(); }
      return;
    }
    // Android : un tic pour tout ce qui se touche.
    if (CAN_VIBRATE && x.closest && x.closest(TAP + ', .main-row, li.sub, label, input[type="date"], input[type="time"], .harvest')) haptic('tick');
  }, true);
}

// Compte (connexion Google, synchro) : déclaré ici car save() prévient la synchro. Le reste est dans « Compte et amis ».
const ACCT_KEY = 'bearing:acct', NONCE_KEY = 'bearing:authN', FR_KEY = 'bearing:fr', INV_KEY = 'bearing:inv', SEEN_KEY = 'bearing:frSeen';
const readJ = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let acct = (a => a && a.token ? a : null)(readJ(ACCT_KEY));
const wasDirty = !!(acct && acct.dirty);               // changements d'une session précédente pas encore envoyés
let FR = acct ? readJ(FR_KEY) : null;                    // dernière liste d'amis reçue (affichée tout de suite à l'ouverture)
function saveAcct() { try { acct ? localStorage.setItem(ACCT_KEY, JSON.stringify(acct)) : localStorage.removeItem(ACCT_KEY); } catch {} paintSync(); }
let applying = false;
let cloudT = null, cloudBusy = false, cloudReady = false, cloudErr = '';   // cloudErr : pourquoi le dernier envoi a échoué ('net', 'heavy')
function cloudSoon() {
  if (!acct || applying) return;
  if (!acct.dirty) { acct.dirty = 1; saveAcct(); }
  if (!cloudReady) return;
  clearTimeout(cloudT); cloudT = setTimeout(cloudPush, 4000);
}

let warnedStorage = false;
function save() {
  S.rewards = S.rewards.filter(r => !r.claimed || r.date === today());   // l'historique réclamé n'a plus besoin d'être gardé
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch {
    if (!warnedStorage) { warnedStorage = true; nope('stockage plein : exporte tes données'); }
  }
  syncMetaSoon(); cloudSoon();
}

/* ============================== Domaine ============================== */
const task = id => S.tasks.find(t => t.id === id);
const subsDone = (t, ds) => (t.subDone[ds] || []).filter(id => t.subs.some(s => s.id === id));
const rankIndex = xp => RANKS.reduce((acc, r, i) => xp >= r.xp ? i : acc, 0);
const pendingFor = id => S.rewards.filter(r => !r.claimed && r.tid === id).reduce((a, r) => a + r.amount, 0);
const timeCmp = (a, b) => (a.time || '99:99') < (b.time || '99:99') ? -1 : (a.time || '99:99') > (b.time || '99:99') ? 1 : 0;

function occursOn(t, ds) {
  if (ds < t.date || (t.until && ds > t.until) || (t.skip && t.skip[ds])) return false;
  switch (t.freq) {
    case 'once': return ds === t.date;
    case 'daily': return true;
    case 'weekly': return t.days.includes(parse(ds).getDay());
    case 'monthly': {
      const d = parse(ds), anchor = parse(t.date).getDate();
      return d.getDate() === Math.min(anchor, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
    }
  }
  return false;
}

function bump(ds, n) {
  const v = Math.max(0, (S.log[ds] || 0) + n);
  if (v) S.log[ds] = v; else delete S.log[ds];
}
function addReward(key, tid, amount, label, ds) {
  if (!S.rewards.some(r => r.key === key)) S.rewards.push({ key, tid, amount, label, date: ds, claimed: false });
}
/* ---- Classement de la semaine : seule l'xp gagnée soi-même compte (tâches, étapes, série, fiches, quiz, quêtes),
   sans le bonus d'un boost ni l'xp trouvée dans les coffres. Elle a son propre journal (S.lbLog), à côté de S.xpLog. */
function rankXp(n, ds = today()) {
  const v = Math.max(0, (S.lbLog[ds] || 0) + n);
  if (v) S.lbLog[ds] = v; else delete S.lbLog[ds];
}
// Récolte : chaque récompense compte pour son montant de base au classement, le jour où elle est récoltée.
function claimRewards(list, m) {
  const td = today();
  list.forEach(r => { r.claimed = true; r.lbd = td; if (m > 1) r.got = r.amount * m; });   // boost : l'xp doublée est retirée telle quelle si on décoche
  rankXp(list.reduce((a, r) => a + r.amount, 0), td);
}
function removeReward(key) {
  const i = S.rewards.findIndex(r => r.key === key);
  if (i < 0) return;
  if (S.rewards[i].claimed) {
    S.xp = Math.max(0, S.xp - (S.rewards[i].got || S.rewards[i].amount)); S.coins -= S.rewards[i].coins || 0;   // pièces reprises (même si déjà dépensées)
    rankXp(-S.rewards[i].amount, S.rewards[i].lbd || S.rewards[i].date);   // décocher reprend aussi l'xp du classement
  }
  S.rewards.splice(i, 1);
}

function setMain(t, ds, on) {
  if (!!t.done[ds] === on) return false;
  const key = `${t.id}|${ds}|m`;
  if (on) { t.done[ds] = 1; addReward(key, t.id, XP_TASK, t.title, ds); bump(ds, 1); S.stats.done++; }
  else { delete t.done[ds]; removeReward(key); bump(ds, -1); S.stats.done = Math.max(0, S.stats.done - 1); }
  if (t.cat) S.stats.cats[t.cat] = Math.max(0, (S.stats.cats[t.cat] || 0) + (on ? 1 : -1));
  if (on && t.cat === 'sport' && new Date().getHours() < 8) S.stats.sportEarly = 1;
  return true;
}
// Change la catégorie d'une tâche ; ses jours déjà faits passent dans la nouvelle catégorie.
function setCat(t, cat) {
  if (t.cat === cat) return;
  const n = Object.keys(t.done).length;
  if (t.cat) S.stats.cats[t.cat] = Math.max(0, (S.stats.cats[t.cat] || 0) - n);
  if (cat) S.stats.cats[cat] = (S.stats.cats[cat] || 0) + n;
  t.cat = cat;
}

function setSub(t, sid, ds, on) {
  const arr = t.subDone[ds] || (t.subDone[ds] = []);
  const has = arr.includes(sid), key = `${t.id}|${ds}|s${sid}`;
  if (has === on) { if (!arr.length) delete t.subDone[ds]; return false; }
  if (on) { arr.push(sid); addReward(key, t.id, XP_SUB, (t.subs.find(s => s.id === sid) || {}).title || '', ds); bump(ds, 1); S.stats.subs++; }
  else { arr.splice(arr.indexOf(sid), 1); if (S.rewards.some(r => r.key === key)) { removeReward(key); bump(ds, -1); }   // cochée un autre jour (carrySubs) : rien à reprendre à celui-ci
    S.stats.subs = Math.max(0, S.stats.subs - 1); }
  if (!arr.length) delete t.subDone[ds];
  return true;
}

// Tâche déplacée de « from » à « to » : ses étapes cochées la suivent, sans redonner d'xp (déjà gagnée le jour où on les a cochées).
function carrySubs(t, from, to, into = t) {
  const ids = subsDone(t, from); if (!ids.length || (into === t && from === to)) return;
  into.subDone[to] = [...new Set([...(into.subDone[to] || []), ...ids])];
  if (into === t) delete t.subDone[from];
}

// Un jour « gelé » (gel de série) ne compte pas dans la série mais ne la casse pas.
function streakAt(ds) { let n = 0; while (S.log[ds] > 0 || S.frozen[ds]) { if (S.log[ds] > 0) n++; ds = addDays(ds, -1); } return n; }
function currentStreak() { const t = today(); return S.log[t] > 0 ? streakAt(t) : streakAt(addDays(t, -1)); }
function bestStreak() {
  let best = 0, run = 0, prev = null;
  for (const d of [...new Set([...Object.keys(S.log), ...Object.keys(S.frozen)])].sort()) {
    if (!(prev && addDays(prev, 1) === d)) run = 0;
    if (S.log[d] > 0) run++;
    best = Math.max(best, run); prev = d;
  }
  return best;
}
// Bonus d'XP de série : accordé à la première action du jour, dès le 2ᵉ jour d'affilée.
function syncStreakReward(ds) {
  const key = `streak|${ds}`, has = S.rewards.some(r => r.key === key), n = streakAt(ds);
  if (S.log[ds] > 0 && n >= 2) { if (!has) addReward(key, 'streak', streakBonus(n), `Série de ${n} jours`, ds); }
  else if (has) removeReward(key);
}

/* ============================== Interface : profil, stats ============================== */
let view = today();
let curDay = today();

// Fond de bannière : image, sinon couleur unie (avec un léger dégradé pour le relief), sinon le dégradé par défaut.
const BANNER_COLORS = ['#2c2c30', '#3b5ba5', '#5a48b5', '#a3466f', '#c2683b', '#b38f3a', '#3f7d6b', '#64788f'];
function paintBanner(el, image, color) {
  el.style.backgroundColor = !image && color ? color : '';
  el.style.backgroundImage = image ? `url("${image}")` : color ? 'linear-gradient(135deg, rgba(255,255,255,.12), rgba(0,0,0,.28))' : '';
}

function renderProfile() {
  const p = S.profile, i = rankIndex(S.xp), cur = RANKS[i], next = RANKS[i + 1];
  $('#name').textContent = p.name || 'Voyageur';
  $('#pBio').textContent = p.bio || ''; $('#pBio').hidden = !p.bio;
  $('#avatar').style.backgroundImage = p.avatar ? `url("${p.avatar}")` : '';
  $('#avatarInitial').textContent = p.avatar ? '' : (p.name || 'V').trim().charAt(0).toUpperCase();
  paintBanner($('#banner'), p.banner, p.bannerColor);
  $('#me').style.backgroundImage = p.avatar ? `url("${p.avatar}")` : '';
  $('#meInitial').textContent = p.avatar ? '' : (p.name || 'V').trim().charAt(0).toUpperCase();
  $('#rankRoman').textContent = cur.name;
  $('#rank').dataset.r = cur.name;
  $('#rank').setAttribute('aria-label', `${rankLabel(i)} : voir tous les rangs`);
  const pct = next ? Math.min(100, Math.max(0, (S.xp - cur.xp) / (next.xp - cur.xp) * 100)) : 100;
  $('#xpFill').style.width = pct + '%';
  $('#xpFill').classList.toggle('empty', pct < 1);
  $('#xpGauge').setAttribute('aria-valuenow', Math.floor(pct));
  $('#xpNow').innerHTML = `<b>${S.xp.toLocaleString('fr-FR')}</b> xp`;
  // Une seule indication d'avancement : la jauge, bornée par la lettre du rang actuel et celle du suivant.
  $('#xpEnds').hidden = !next;
  $('#xpFrom').textContent = cur.name;
  $('#xpNext').textContent = next ? next.name : '';
  renderDuos();
}

function renderStats() {
  const cur = currentStreak(), lit = S.log[today()] > 0 && cur > 0;
  $('#streakNow').textContent = cur;
  $('#statStreak').classList.toggle('lit', lit);
  $('#homeStreakN').textContent = cur;
  $('#homeStreak').classList.toggle('lit', lit);
  $('#homeStreak').setAttribute('aria-label', `Série : ${plural(cur, 'jour', 'jours')}`);
  $('#statStreak').title = cur === 0 ? 'série' : lit ? plural(cur, 'jour de série', 'jours de série') : 'série à garder';
  setFt($('#homeStreak'), cur); setFt($('#statStreak'), cur);
  ['#homeStreak', '#statStreak'].forEach(id => { const o = $(id + ' svg.pi'); if (o && !o.classList.contains('ff')) o.outerHTML = flameSvg('pi flame'); });
}

// Anneau autour de la photo de l'accueil : la part des tâches d'aujourd'hui déjà faites (toujours aujourd'hui, même si on regarde un autre jour).
function renderRing() {
  const td = today(), l = dayTasks(td), n = l.filter(t => t.done[td]).length, me = $('#me');
  let r = me.querySelector('.me-ring');
  if (!r) { me.insertAdjacentHTML('beforeend', '<svg class="me-ring" viewBox="0 0 40 40" aria-hidden="true"><circle class="trk" cx="20" cy="20" r="18.6"/><circle class="run" cx="20" cy="20" r="18.6" pathLength="100"/></svg>'); r = me.querySelector('.me-ring'); }
  r.classList.toggle('none', !l.length); r.classList.toggle('zero', !n); r.classList.toggle('full', l.length > 0 && n === l.length);
  r.querySelector('.run').style.strokeDashoffset = l.length ? (100 - 100 * n / l.length).toFixed(2) : 100;
  me.setAttribute('aria-label', `Ton profil${l.length ? `, ${n} sur ${l.length} ${plural(l.length, 'tâche faite', 'tâches faites')} aujourd’hui` : ''}`);
}
// Lumière de l'accueil selon l'heure : aube, jour, soir, nuit (couleurs dans style.css, mêlées à celle de l'app).
function paintSky() {
  const h = new Date().getHours(), sky = h < 5 || h >= 21 ? 'nuit' : h < 10 ? 'aube' : h < 17 ? 'jour' : 'soir';
  if (document.documentElement.dataset.sky !== sky) document.documentElement.dataset.sky = sky;
}

function renderHarvest() {
  const pend = S.rewards.filter(r => !r.claimed), sum = pend.reduce((a, r) => a + r.amount, 0);
  const st = pend.filter(r => r.tid === 'streak').reduce((a, r) => a + r.amount, 0), m = boostX();
  // Deux fois le même contenu : la copie pleine (.hv-on) se dévoile de gauche à droite pendant l'appui.
  const row = `<span class="hv-ico">${ico('Xp')}</span><b>+${(sum * m).toLocaleString('fr-FR')}</b><span class="hv-u">xp</span>${m > 1 ? `<em class="hv-boost">${ico('Bolt')}×${m}</em>` : ''}`;
  $('#harvest').innerHTML = sum ? `
    <button class="harvest" data-claim="all" style="--hold:${HOLD_MS}ms" aria-label="Récolter ${sum * m} xp : maintenir appuyé">
      <span class="hv-row">${row}</span><span class="hv-row hv-on" aria-hidden="true">${row}</span>
    </button>` : '';
}

/* ============================== Interface : liste du jour ============================== */
let openId = null, justId = null;

function freqLabel(t) {
  if (t.until && t.freq === 'daily') return `↻ chaque jour · jusqu’au ${fmtDay(t.until)}`;
  switch (t.freq) {
    case 'daily': return '↻ chaque jour';
    case 'weekly': return t.days.length === 7 ? '↻ chaque jour' : '↻ ' + DAY_ORDER.filter(d => t.days.includes(d)).map(d => DAY_SHORT[d]).join(' · ');
    case 'monthly': return `↻ le ${parse(t.date).getDate()} du mois`;
  }
  return '';
}

// À partir de 21 h, une flèche repousse à demain ce qui n'est pas fait (sauf les tâches quotidiennes : elles reviennent demain de toute façon).
const LATE_H = 21;
const isLate = () => new Date().getHours() >= LATE_H;
/* ---- Quantités ----
   Une tâche « boire 1 litre » en 10 × 100 ml : chaque toucher ajoute une dose, l'anneau se remplit d'un dixième,
   et la dixième dose coche la tâche. */
const qtyOf = t => t.qty && t.qty.n > 1 ? t.qty : null;
const countOf = (t, ds) => { const q = qtyOf(t); return !q ? 0 : t.done[ds] ? q.n : Math.min((t.count || {})[ds] || 0, q.n - 1); };
// « 100 ml » → { v: 100, unit: 'ml' } ; « verre » → { v: null, unit: 'verre' }.
function doseOf(q) {
  const m = q.u.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  return m ? { v: parseFloat(m[1].replace(',', '.')), unit: m[2].trim() } : { v: null, unit: q.u };
}
// Une quantité lisible : 1000 ml → 1 l, 1500 g → 1,5 kg…
const BIG_UNIT = { ml: ['l', 1000], cl: ['l', 100], g: ['kg', 1000], m: ['km', 1000], min: ['h', 60] };
function amount(v, unit) {
  const big = BIG_UNIT[unit.toLowerCase()];
  if (big && v >= big[1]) { v /= big[1]; unit = big[0]; }
  return `${(Math.round(v * 100) / 100).toLocaleString('fr-FR')}${unit ? ' ' + unit : ''}`;
}
// Ce qui est fait sur le total : « 300 ml / 1 l », ou « 3/10 verres ».
function qtyLabel(q, k) {
  const d = doseOf(q);
  if (k >= q.n) return d.v !== null ? amount(q.n * d.v, d.unit) : `${q.n}${d.unit ? ' ' + d.unit : ''}`;   // fini : le total seul
  if (d.v !== null) return `${amount(k * d.v, d.unit)} / ${amount(q.n * d.v, d.unit)}`;
  return `${k}/${q.n}${d.unit ? ' ' + d.unit : ''}`;
}
// L'anneau : un cercle qui se remplit d'une part à chaque dose, coché quand il est plein.
function qtyRing(q, k) {
  return `<span class="qty ${k >= q.n ? 'full' : ''}" aria-hidden="true">
    <svg viewBox="0 0 40 40"><circle class="trk" cx="20" cy="20" r="17"/><circle class="run" cx="20" cy="20" r="17" pathLength="100" style="stroke-dashoffset:${(100 - 100 * k / q.n).toFixed(2)}"/></svg>
    ${k >= q.n ? `<span class="q-n">${ico('Check')}</span>` : ''}</span>`;
}
// Tâche repoussée (flèche du soir) : « repoussée », « repoussée 3 fois », avec le jour prévu au départ pour les lecteurs d'écran.
const postTxt = t => `repoussée${t.post.n > 1 ? ` ${t.post.n} fois` : ''}`;
const postTag = t => `<span class="t-post" title="prévue au départ le ${fmtDay(t.post.from)}" aria-label="${postTxt(t)}, prévue au départ le ${fmtDay(t.post.from)}">${ico('ArrowRight')}${postTxt(t)}</span>`;
/* ---- Tenue d'une tâche qui se répète : combien de fois de suite elle a été faite. Pour information seulement (ni xp, ni
   pièces). Seuls les jours où elle était prévue comptent ; aujourd'hui pas encore fait ne casse rien, un jour gelé non plus. */
const runUnit = (t, n) => t.freq === 'weekly' && t.days.length < 7 ? 'fois de suite' : t.freq === 'monthly' ? 'mois' : plural(n, 'jour', 'jours');
function taskRun(t, ds = today()) {
  if (t.freq === 'once') return 0;
  let n = t.done[ds] ? 1 : 0;
  for (let d = addDays(ds, -1); d >= t.date; d = addDays(d, -1)) {
    if (t.done[d]) n++;
    else if (occursOn(t, d) && !S.frozen[d]) break;
  }
  return n;
}
function bestTaskRun(t) {
  let best = 0, run = 0;
  if (t.freq !== 'once') for (let d = t.date, td = today(); d <= td; d = addDays(d, 1)) {
    if (t.done[d]) best = Math.max(best, ++run);
    else if (d < td && occursOn(t, d) && !S.frozen[d]) run = 0;
  }
  return best;
}
function runTag(t, ds) {
  const n = ds <= today() ? taskRun(t, ds) : 0;
  return n < 2 ? '' : `<span class="t-run ${t.done[ds] ? 'on' : ''}" aria-label="tenue ${n} ${runUnit(t, n)}">${ico('Flame')}${n} ${runUnit(t, n)}</span>`;
}
// En haut de la fiche : tout ce que la liste ne montre pas (avancement du jour, répétition, tenue, report, étapes, lien).
function taskInfo(t) {
  const ds = today(), on = occursOn(t, ds), done = !!t.done[ds], q = qtyOf(t), l = [];
  if (on && !done && t.prog && t.prog[ds]) l.push(`<span class="t-prog">${ico('Play')}en cours</span>`);
  if (t.post && !done) l.push(postTag(t));
  if (q) l.push(`<span>${esc(qtyLabel(q, on ? countOf(t, ds) : 0))}</span>`);
  if (t.freq !== 'once') l.push(`<span>${esc(freqLabel(t))}</span>`);
  const run = runTag(t, ds); if (run) l.push(run);
  if (t.subs.length) l.push(`<span>${on ? `${subsDone(t, ds).length}/` : ''}${t.subs.length} ${plural(t.subs.length, 'étape', 'étapes')}</span>`);
  if (t.link) l.push(`<a class="t-link" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer" aria-label="Ouvrir le lien ${esc(linkHost(t.link))}">${ico('Link')}${esc(linkHost(t.link))}</a>`);
  return l.join('');
}
function renderInfo() { const t = task(editing), el = $('#tInfo'); if (t && el) { el.innerHTML = taskInfo(t); el.hidden = !el.innerHTML; } }
function taskHTML(t, ds, isToday, nowHM) {
  const done = !!t.done[ds], sd = subsDone(t, ds), pend = pendingFor(t.id);
  const later = isToday && !done && t.freq !== 'daily' && nowHM >= pad(LATE_H) + ':00'
    ? `<button class="later" data-later aria-label="Repousser à demain">${ico('ArrowRight')}</button>` : '';
  // Sous le titre : l'heure et la catégorie, rien d'autre. Le reste est en haut de la fiche (taskInfo).
  const meta = [], prog = !done && !!(t.prog && t.prog[ds]);
  if (t.time) meta.push(`<span class="${isToday && !done && t.time < nowHM ? 'late' : ''}">${t.time}</span>`);
  if (t.cat) meta.push(catTag(t));
  const q = qtyOf(t), k = countOf(t, ds);
  const subs = t.subs.length ? `<ul class="subs">${t.subs.map(s =>
    `<li class="sub ${sd.includes(s.id) ? 'done' : ''}" data-sub="${esc(s.id)}">${esc(s.title)}</li>`).join('')}</ul>` : '';
  const xp = pend ? `<button class="xp" data-claim="${esc(t.id)}" style="--hold:${HOLD_MS}ms" aria-label="Maintenir pour récolter ${pend} XP">
      <svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="16"/><circle class="prog" cx="18" cy="18" r="16" pathLength="100"/></svg><span>+${pend * boostX()}</span></button>` : '';
  return `<li class="task ${openId === t.id ? 'open' : ''} ${justId === t.id ? 'just' : ''}" data-id="${esc(t.id)}">
    <button class="trash" data-del aria-label="Supprimer">${ico('Trash')}</button>
    <div class="go ${prog ? 'fin' : ''}" aria-hidden="true">${prog ? `${ico('Check')}<span>finir</span>` : `${ico('Play')}<span>en cours</span>`}</div>
    <div class="card ${done ? 'done' : ''} ${prog ? 'prog' : ''}">
      <div class="main-row ${q ? 'has-qty' : ''}" tabindex="0" role="checkbox" aria-checked="${done}"${q ? ` aria-label="${esc(t.title)}, ${esc(qtyLabel(q, k))}"` : ''}>
        ${q ? qtyRing(q, k) : ''}<div class="txt"><div class="title">${prog ? `<span class="t-play" role="img" aria-label="en cours">${ico('Play')}</span>` : ''}<span class="tt">${esc(t.title)}</span></div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>
        ${later}${xp}
      </div>${subs}
    </div></li>`;
}

function renderDate() {
  const wk = S.settings.week;
  $('#dateLabel').textContent = wk ? weekRange(weekStart(view)) : parse(view).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#backToday').hidden = wk ? weekStart(view) === weekStart() : view === today();
  const b = $('#weekBtn');
  b.textContent = wk ? 'jour' : 'semaine';
  b.setAttribute('aria-label', wk ? 'Revenir à la vue du jour' : 'Voir la semaine');
}

/* ---- Vue semaine : les 7 jours (lundi → dimanche) de la semaine du jour regardé, avec leurs tâches. Toucher un jour
   (ou une de ses tâches) l'ouvre en vue du jour ; flèches ou glisser pour changer de semaine. */
function weekRange(mon) {
  const sun = addDays(mon, 6), a = parse(mon), b = parse(sun);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  const o = { day: 'numeric', month: 'short' };
  return `${a.toLocaleDateString('fr-FR', o)} – ${b.toLocaleDateString('fr-FR', o)}`;
}
function setWeek(on) {
  S.settings.week = on; save(); haptic('tick');
  closeRows(); renderList();
}
function shiftWeek(n) {
  const mon = addDays(weekStart(view), 7 * n), td = today();
  view = weekStart(td) === mon ? td : mon;               // la semaine en cours s'ouvre sur aujourd'hui, les autres sur le lundi
  haptic('tick'); renderList(n);
}
function renderWeek(dir = 0) {
  const td = today(), mon = weekStart(view);
  const now = new Date(), nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map(ds => {
    const items = dayTasks(ds), done = items.filter(t => t.done[ds]).length;
    const name = parse(ds).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' });
    const rows = items.map(t => {
      const ok = !!t.done[ds], meta = [];
      if (t.time) meta.push(`<span class="${ds === td && !ok && t.time < nowHM ? 'late' : ''}">${t.time}</span>`);
      if (t.cat) meta.push(catTag(t));
      return `<li class="wv-t ${ok ? 'done' : ''}"><i class="wv-c" aria-hidden="true">${ok ? ico('Check') : ''}</i>
        <span class="wv-tt"><span>${esc(t.title)}</span>${meta.length ? `<span class="meta">${meta.join('')}</span>` : ''}</span></li>`;
    }).join('');
    const cls = [ds === td && 'today', ds < td && 'past', ds === view && 'sel', S.log[ds] > 0 && 'lit'].filter(Boolean).join(' ');
    const label = `${fmtFull(ds)}${items.length ? ` · ${done} sur ${items.length} ${plural(items.length, 'tâche faite', 'tâches faites')}` : ' · rien de prévu'}`;
    return `<li class="wv-day ${cls}"><button class="wv-open" data-wkday="${ds}" aria-label="${esc(label)}">
      <span class="wv-head"><b>${name}</b>${ds === td ? '<em>aujourd’hui</em>' : ''}<small>${items.length ? `${done}/${items.length}` : ''}</small></span>
      ${rows ? `<ul class="wv-list">${rows}</ul>` : '<span class="wv-none">rien de prévu</span>'}</button></li>`;
  }).join('');
  $('#week').innerHTML = `
    <div class="wv-nav">
      <button class="cal-nav" data-wknav="-1" aria-label="Semaine précédente">${ico('ChevronLeft')}</button>
      <span class="wv-title">${mon === weekStart(td) ? 'cette semaine' : mon === addDays(weekStart(td), 7) ? 'semaine prochaine' : mon === addDays(weekStart(td), -7) ? 'semaine dernière' : 'semaine du ' + fmtDay(mon)}</span>
      <button class="cal-nav" data-wknav="1" aria-label="Semaine suivante">${ico('ChevronRight')}</button>
    </div>
    <ol class="wv-days ${dir < 0 ? 'from-left' : dir > 0 ? 'from-right' : ''}">${days}</ol>`;
}
function bindWeek() {
  $('#weekBtn').onclick = () => setWeek(!S.settings.week);
  const el = $('#week');
  el.addEventListener('click', e => {
    const nav = e.target.closest('[data-wknav]'), day = e.target.closest('[data-wkday]');
    if (nav) shiftWeek(+nav.dataset.wknav);
    else if (day) { view = day.dataset.wkday; haptic('light'); setWeek(false); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); }
  });
  let sx = null, sy = 0;                                 // glisser à gauche / à droite : semaine suivante / précédente
  el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftWeek(dx < 0 ? 1 : -1);
  }, { passive: true });
}

/* ---- Calendrier : tout l'écran, le mois entier, et dans chaque jour ses tâches (celles de tous les jours n'y sont pas :
   elles rempliraient chaque case). calFit garde ce qui tient dans une case et résume le reste en « +3 ». ---- */
let calMonth = null;                          // 1er du mois affiché (AAAA-MM-01)
const monthStart = ds => ds.slice(0, 8) + '01';
const shiftMonth = (ms, n) => { const d = parse(ms); return ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)); };

function openCal() {
  calMonth = monthStart(view);
  $('#dlgCal').showModal();
  if (!calHist) { calHist = true; history.pushState({ tab, cal: 1 }, ''); }   // le « retour » du téléphone ferme le calendrier
  renderCal();
}
let calHist = false, calPop = false;
function calFit() {
  const cells = [...document.querySelectorAll('#calBody .cal-ts')], one = cells.find(c => c.firstElementChild);
  if (!one) return;
  const h = one.clientHeight, first = one.firstElementChild, step = first.offsetHeight + parseFloat(getComputedStyle(one).rowGap || 0);
  const max = Math.max(1, Math.floor((h + step - first.offsetHeight) / step));
  cells.forEach(c => {
    const t = [...c.querySelectorAll('.cal-t')], more = c.querySelector('.cal-more');
    if (more) more.remove();
    const show = t.length > max ? Math.max(1, max - 1) : t.length;
    t.forEach((x, i) => { x.hidden = i >= show; });
    if (t.length > show) c.insertAdjacentHTML('beforeend', `<span class="cal-more">+${t.length - show}</span>`);
  });
}

function renderCal(dir = 0) {
  const first = parse(calMonth), td = today();
  const lead = (first.getDay() + 6) % 7;                         // lundi en premier
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const title = first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const ds = calMonth.slice(0, 8) + pad(d), items = dayTasks(ds).filter(t => t.freq !== 'daily');
    const cls = [ds === td && 'today', ds === view && 'sel', ds < td && 'past', S.log[ds] > 0 && 'lit'].filter(Boolean).join(' ');
    const label = `${fmtFull(ds)}${items.length ? ` · ${items.length} ${plural(items.length, 'tâche', 'tâches')}` : ''}`;
    cells += `<button class="${cls}" data-day="${ds}" aria-label="${esc(label)}"${ds === view ? ' aria-current="date"' : ''}>
      <b>${d}</b><span class="cal-ts">${items.map(t => `<span class="cal-t ${t.done[ds] ? 'done' : ''}"${t.cat ? ` style="--cc:${CAT[t.cat].color}"` : ''}>${esc(t.title)}</span>`).join('')}</span></button>`;
  }
  for (let i = lead + days; i % 7; i++) cells += '<span></span>';
  const weeks = Math.ceil((lead + days) / 7), here = calMonth === monthStart(td) && view === td;
  $('#calBody').innerHTML = `
    <div class="cal-head">
      <button class="cal-nav" data-close aria-label="Fermer le calendrier">${ico('Cross')}</button>
      <h2 tabindex="-1">${title}</h2>
      ${here ? '' : '<button class="cal-now" data-today>aujourd’hui</button>'}
      <button class="cal-nav" data-nav="-1" aria-label="Mois précédent">${ico('ChevronLeft')}</button>
      <button class="cal-nav" data-nav="1" aria-label="Mois suivant">${ico('ChevronRight')}</button>
    </div>
    <div class="cal-week" aria-hidden="true">${DAY_ORDER.map(d => `<span>${DAY_INITIAL[d]}</span>`).join('')}</div>
    <div class="cal-grid ${dir < 0 ? 'from-left' : dir > 0 ? 'from-right' : ''}" style="--weeks:${weeks}">${cells}</div>`;
  if (!dir) $('#calBody h2').focus({ preventScroll: true });
  calFit();
}

function bindCal() {
  $('#dateBtn').onclick = () => { haptic('tick'); openCal(); };
  const body = $('#calBody'), dlg = $('#dlgCal');
  addEventListener('resize', () => { if (dlg.open) calFit(); });
  dlg.addEventListener('close', () => { if (calHist) { calHist = false; calPop = true; history.back(); } });
  const go = n => { calMonth = shiftMonth(calMonth, n); haptic('tick'); renderCal(n); };
  body.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]'), day = e.target.closest('[data-day]');
    if (nav) go(+nav.dataset.nav);
    else if (e.target.closest('[data-close]')) dlg.close();
    else if (day) { view = day.dataset.day; haptic('light'); closeRows(); renderList(); dlg.close(); }
    else if (e.target.closest('[data-today]')) { view = today(); closeRows(); renderList(); dlg.close(); }
  });
  // Glisser à gauche / à droite pour changer de mois.
  let sx = null, sy = 0;
  body.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  body.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
}

// Ordre d'une journée : à faire puis fait ; dans chaque groupe, l'ordre choisi en glissant (ord), puis l'heure, puis la création.
// Une tâche ajoutée après un réordonnancement (sans ord) se place après les tâches rangées à la main.
const hasOrd = t => Number.isFinite(t.ord);
const ordCmp = (a, b) => (hasOrd(b) - hasOrd(a)) || (hasOrd(a) ? a.ord - b.ord : 0);
const dayTasks = ds => S.tasks.filter(t => occursOn(t, ds)).sort((a, b) => (!!a.done[ds] - !!b.done[ds]) || ordCmp(a, b) || timeCmp(a, b) || a.created - b.created);
// Nouvel ordre d'une journée (ids dans l'ordre voulu) : chaque tâche affichée prend sa place.
function setOrder(ids) {
  ids.forEach((id, i) => { const t = task(id); if (t) t.ord = i; });
  save();
}
// Clavier : Alt + ↑ / ↓ déplace la tâche d'un cran dans son groupe (à faire ou fait).
function moveTask(id, dir) {
  const ds = view, list = dayTasks(ds), i = list.findIndex(t => t.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length || !!list[j].done[ds] !== !!list[i].done[ds]) return;
  [list[i], list[j]] = [list[j], list[i]];
  setOrder(list.map(t => t.id)); haptic('tick'); renderList();
  const row = $(`.task[data-id="${CSS.escape(id)}"] .main-row`); if (row) row.focus();
}

/* ---- Jour sans tâche : la mascotte propose 3 idées, ajoutées d'un toucher ----
   Selon le moment de la journée, une par catégorie, jamais une tâche qu'on a déjà ; « d'autres idées » en tire trois nouvelles. */
const IDEAS = {
  matin: ['faire mon lit', 'boire un grand verre d’eau', 'm’étirer 5 minutes', 'noter mes 3 priorités', 'aérer la chambre', 'prendre un vrai petit-déjeuner', 'répondre à un mail en attente', 'marcher 10 minutes'],
  jour: ['marcher 15 minutes', 'ranger mon bureau', 'boire un grand verre d’eau', 'prendre des nouvelles d’un ami', 'réviser 20 minutes', 'lire 10 pages', 'lancer une lessive', 'payer une facture en attente', 'trier mes mails'],
  soir: ['préparer mes affaires pour demain', 'lire 10 pages', 'm’étirer 5 minutes', 'faire la vaisselle', 'écrire 3 choses positives', 'appeler un proche', 'poser le téléphone 30 minutes', 'me coucher avant 23 h'],
};
let ideaTurn = 0;
function ideasFor(ds) {
  const h = new Date().getHours(), slot = ds !== today() ? 'jour' : h >= 18 || h < 5 ? 'soir' : h < 11 ? 'matin' : 'jour';
  const norm = self.BearingSteps ? BearingSteps.norm : s => s.toLowerCase(), have = new Set(S.tasks.filter(t => t.freq !== 'once' || t.date >= today()).map(t => norm(t.title)));
  const l = IDEAS[slot].filter(x => !have.has(norm(x))), k = (+ds.slice(8) + ideaTurn) * 3;
  return { slot, list: l.length <= 3 ? l : [0, 1, 2].map(i => l[(k + i) % l.length]) };
}
function renderIdeas(ds) {
  const { slot, list } = ideasFor(ds), late = ds === today() && isLate(), goal = S.profile.goal;
  const say = late ? 'rien de prévu ce soir. tu peux te reposer, ou finir en douceur.' : goal ? `une petite action vers « ${goal} » ?` : ds === today() ? 'rien de prévu. on commence par quoi ?' : 'rien de prévu ce jour-là. une idée ?';
  const key = [ds, slot, late, goal, list].join('|'), old = $('#list > .ideas');
  if (old && old.dataset.key === key) return;                 // déjà affiché : la mascotte ne réapparaît pas à chaque rendu
  const adds = list.map((x, i) => { const c = CAT[self.BearingSteps ? BearingSteps.category(x) : '']; return `<button class="id-add" data-idea="${esc(x)}" style="--i:${i}" aria-label="Ajouter : ${esc(x)}">${ico(c ? c.ico : 'Sparkles', 'id-ico')}<span>${esc(x)}</span><b aria-hidden="true">+</b></button>`; }).join('');
  if (old && old.dataset.say === say) { old.dataset.key = key; old.querySelector('.id-list').innerHTML = adds; return; }   // seules les idées changent
  $('#list').innerHTML = `<li class="empty ideas" data-key="${esc(key)}" data-say="${esc(say)}">
    <div class="mz-row in id-mz">${mascotHTML('happy', '', late ? 'sleep' : 'wave')}<div class="mz-say on"><p>${esc(say)}</p></div></div>
    <div class="id-list">${adds}</div>
    <button class="id-more" data-more>d’autres idées</button></li>`;
}
function addIdea(title) {
  const keep = draft;                                         // les options en cours de réglage ne concernent pas l'idée
  draft = newDraft(); addTask(title);
  if (keep.dateSet || keep.freq !== 'once' || keep.time) { draft = keep; renderOpts(); }
  haptic('light');
}
/* Toucher « 3 faites » : les tâches se déplient l'une après l'autre sous la ligne, et se replient par le bas en sens inverse. */
const foldRows = () => { const out = []; let el = $('#list > .fold'); while (el && (el = el.nextElementSibling)) out.push(el); return out; };
let foldRun = 0;
function toggleFold() {
  const open = S.settings.doneOpen = !S.settings.doneOpen, run = ++foldRun;
  save(); haptic('tick'); closeRows();
  const focus = () => $('#list [data-fold]')?.focus({ preventScroll: true });
  const move = (rows, show) => rows.map((el, i) => {
    const k = Math.min(show ? i : rows.length - 1 - i, 8), h = el.offsetHeight;
    const shut = { height: 0, opacity: 0, transform: 'translateY(-.8rem) scale(.97)', overflow: 'hidden' }, full = { height: h + 'px', opacity: 1, transform: 'none', overflow: 'hidden' };
    return el.animate(show ? [shut, full] : [full, shut], { duration: show ? 380 : 240, delay: k * (show ? 45 : 25), easing: show ? 'cubic-bezier(.2, 1.15, .35, 1)' : 'cubic-bezier(.4, 0, .7, .2)', fill: 'both' });
  });
  const turn = () => { if (!calm.matches) $('#list .fold-ch')?.animate([{ transform: `rotate(${open ? 0 : 180}deg)` }, { transform: `rotate(${open ? 180 : 0}deg)` }], { duration: 320, easing: 'cubic-bezier(.3, 1.4, .5, 1)' }); };
  if (open || calm.matches) {
    renderList(); focus(); turn();
    if (!calm.matches) { const an = move(foldRows(), true); Promise.allSettled(an.map(a => a.finished)).then(() => an.forEach(a => a.cancel())); }
    return;
  }
  $('#list [data-fold]').setAttribute('aria-expanded', 'false'); turn();
  Promise.allSettled(move(foldRows(), false).map(a => a.finished)).then(() => { if (run === foldRun) { renderList(); focus(); } });
}
/* ---- En retard : les tâches ponctuelles des 30 derniers jours jamais faites, au-dessus de la liste du jour. « aujourd'hui »
   remet la tâche dans la journée, la corbeille la supprime, toucher son titre ouvre sa fiche. Les tâches qui se répètent n'y
   sont pas : elles reviennent d'elles-mêmes. */
const OD_DAYS = 30, OD_SHOW = 3;
let odOpen = false;                                      // « voir les autres » touché
function overdue() {
  const td = today(), from = addDays(td, -OD_DAYS);
  return S.tasks.filter(t => t.freq === 'once' && t.date < td && t.date >= from && !Object.keys(t.done).length)
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.time || '99') < (b.time || '99') ? -1 : 1);
}
function odDay(ds) {
  const n = R.dayDiff(ds, today());
  return n === 1 ? 'hier' : n < 7 ? parse(ds).toLocaleDateString('fr-FR', { weekday: 'long' }) : parse(ds).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
function renderOverdue() {
  const el = $('#overdue'), l = view === today() && !S.settings.week && S.tuto === 1 ? overdue() : [];
  el.hidden = !l.length;
  if (l.length <= OD_SHOW) odOpen = false;
  const rest = odOpen ? 0 : l.length - OD_SHOW;
  el.innerHTML = l.length ? `<h2 class="od-h">en retard <small>${l.length}</small></h2>
    <ul class="od-c">${l.slice(0, odOpen ? l.length : OD_SHOW).map(t => `<li class="od-r" data-od="${esc(t.id)}">
      <button class="od-t" data-od-open><b>${esc(t.title)}</b><span class="meta"><span class="late">${odDay(t.date)}</span>${catTag(t)}</span></button>
      <button class="od-go" data-od-go aria-label="Remettre à aujourd’hui : ${esc(t.title)}">aujourd’hui</button>
      <button class="od-x" data-od-del aria-label="Supprimer : ${esc(t.title)}">${ico('Trash')}</button></li>`).join('')}
    ${rest > 0 ? `<li><button class="od-more" data-od-more>${rest > 1 ? `voir les ${rest} autres` : 'voir l’autre'}</button></li>` : ''}</ul>` : '';
}
function overdueToday(id) {
  const t = task(id), td = today(); if (!t || t.freq !== 'once' || t.date >= td) return;
  const was = { date: t.date, post: t.post };
  t.post = { from: was.post ? was.post.from : was.date, n: (was.post ? was.post.n : 0) + 1 };
  t.date = td; carrySubs(t, was.date, td);
  haptic('tick'); sfx('add'); save(); render();
  const li = $(`#list .task[data-id="${CSS.escape(id)}"]`); if (li) li.classList.add('enter');
  toast('remise à aujourd’hui', 'annuler', () => { Object.assign(t, was); carrySubs(t, td, was.date); haptic('tick'); sfx('undo'); save(); render(); });
}
function bindOverdue() {
  $('#overdue').addEventListener('click', e => {
    const li = e.target.closest('[data-od]'), id = li && li.dataset.od;
    if (e.target.closest('[data-od-more]')) { odOpen = true; haptic('tick'); renderOverdue(); const n = document.querySelectorAll('#overdue .od-t')[OD_SHOW]; if (n) n.focus({ preventScroll: true }); return; }
    if (!id) return;
    if (e.target.closest('[data-od-open]')) { haptic('tick'); openTask(id); return; }
    const go = e.target.closest('[data-od-go]'), del = e.target.closest('[data-od-del]');
    if (!go && !del || li.classList.contains('off')) return;
    li.classList.add('off');                             // un seul toucher compte
    setTimeout(() => go ? overdueToday(id) : deleteTask(id), calm.matches || S.settings.calm ? 0 : 180);
  });
}
function renderList(dir = 0) {
  const ds = view, isToday = ds === today();
  const now = new Date(), nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const items = dayTasks(ds), wk = S.settings.week;
  renderDate(); followView(); renderRing();
  $('#list').hidden = wk; $('#week').hidden = !wk; renderOverdue();
  if (wk) { renderWeek(dir); justId = null; return; }
  if (!items.length && ds >= today() && S.tuto === 1) { renderIdeas(ds); justId = null; return; }
  // Les tâches faites sont repliées sous « 3 faites » (sauf pendant le tuto, qui montre la tâche cochée).
  const row = t => taskHTML(t, ds, isToday, nowHM), done = S.tuto === 2 ? [] : items.filter(t => t.done[ds]), open = S.settings.doneOpen;
  const fold = done.length ? `<li class="fold"><button data-fold aria-expanded="${open}">${ico('Check')}<span>${done.length} ${plural(done.length, 'faite', 'faites')}</span>${ico('ChevronDown', 'fold-ch')}</button></li>` : '';
  $('#list').innerHTML = items.length ? items.filter(t => !done.includes(t)).map(row).join('') + fold + (open ? done.map(row).join('') : '') : `
    <li class="empty">${S.profile.goal
      ? `<b>quelle est la prochaine action vers « ${esc(S.profile.goal)} » ?</b>`
      : '<b>rien de prévu.</b>'}<br>écris-la ci-dessus.</li>`;
  justId = null;
}

/* ============================== Interface : tracker ============================== */
const level = n => n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4;

function renderHeat() {
  const end = today(), weeks = 53;
  const wd = (parse(end).getDay() + 6) % 7;                       // 0 = lundi
  const start = addDays(end, -(wd + (weeks - 1) * 7));
  let months = '', cells = '', prev = -1, total = 0, active = 0;
  for (let w = 0; w < weeks; w++) {
    const col = addDays(start, w * 7), d = parse(col), m = d.getMonth();
    if (m !== prev && (w > 0 || d.getDate() <= 7)) months += `<span style="grid-column:${w + 1}">${d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span>`;
    prev = m;
    for (let r = 0; r < 7; r++) {
      const ds = addDays(col, r);
      if (ds > end) { cells += '<i class="c void"></i>'; continue; }
      const n = S.log[ds] || 0;
      total += n; if (n) active++;
      cells += `<i class="c l${level(n)}${!n && S.frozen[ds] ? ' fz' : ''}${ds === end ? ' today' : ''}" data-d="${ds}" data-n="${n}"></i>`;
    }
  }
  $('#heat').style.setProperty('--cols', weeks);
  $('#heat').innerHTML = `<div class="months">${months}</div><div class="cells">${cells}</div>`;
}

function heatInfo(el) {
  const n = +el.dataset.n;
  $('#heatInfo').textContent = `${fmtFull(el.dataset.d)} · ${n ? `${n} ${plural(n, 'action', 'actions')}` : S.frozen[el.dataset.d] ? 'série gelée' : 'rien'}`;
}

function render() { renderProfile(); renderStats(); renderBoost(); renderChest(); renderHarvest(); renderList(); renderHeat(); renderAchv(); renderCoins(); if (tab === 'shop') renderShop(); if (sub === 'streakPage') renderStreakPage(); if (sub === 'wardPage') renderWard(); if ($('#dlgFind').open) renderFind(); renderFocusBar(); if (tab === 'settings') renderSettings(); }

/* ============================== Toast & effets ============================== */
let toastT;
function toast(msg, label, fn, ms = 3600, no = false) {
  const t = $('#toast');
  t.classList.toggle('no', no);
  // Le bouton est une petite pastille noire ; pour « annuler », un anneau s'y vide avec le temps qui reste.
  const ring = label === 'annuler' ? `<svg class="t-ring" viewBox="0 0 20 20" aria-hidden="true"><circle class="trk" cx="10" cy="10" r="7.5"/><circle class="run" cx="10" cy="10" r="7.5" pathLength="100" style="animation-duration:${ms}ms"/></svg>` : '';
  t.innerHTML = `${no ? ico('CrossCircle', 't-no') : ''}<span>${esc(msg)}</span>${label ? `<button class="t-btn">${ring}${esc(label)}</button>` : ''}`;
  if (label) t.querySelector('button').onclick = () => { fn(); t.classList.remove('show'); };
  t.classList.add('show');
  if (POP && document.querySelector('dialog[open]')) {          // au-dessus d'une fiche ouverte (couche supérieure)
    try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch {}
  }
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), ms);
}

// Action impossible : seule touche de couleur de l'app, un peu de rouge (croix dans le message, élément qui secoue).
function nope(msg, el) {
  toast(msg, null, null, 3600, true);
  haptic('nope'); sfx('nope');
  if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); setTimeout(() => el.classList.remove('nope'), 700); }
}

// Particules : une gerbe de points lumineux et de petites étoiles qui jaillit du centre d'un élément.
// Dans une fenêtre ouverte (quiz…), elle se pose dans la fenêtre pour passer au-dessus.
function burst(el, { color = '#fff', n = 14, dist = 4.5, stars = .35 } = {}) {
  if (!el || calm.matches) return;
  const r = el.getBoundingClientRect(), host = el.closest('dialog[open]') || $('#fx'), rnd = (a, b) => a + Math.random() * (b - a);
  const g = document.createElement('div');
  g.className = 'pb'; g.style.left = (r.left + r.width / 2) + 'px'; g.style.top = (r.top + r.height / 2) + 'px'; g.style.setProperty('--pc', color);
  g.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${Math.random() < stars ? 'st' : ''}" style="--a:${(i / n * 360 + rnd(-14, 14)).toFixed(0)}deg;--d:${rnd(dist * .5, dist).toFixed(2)}rem;--s:${rnd(.26, .58).toFixed(2)}rem;--t:${rnd(0, .07).toFixed(2)}s;--du:${rnd(.55, .95).toFixed(2)}s"></i>`).join('');
  host.append(g);
  setTimeout(() => g.remove(), 1200);
}

// « +xp » qui s'envole au-dessus d'un élément.
function fx(el, text) {
  if (!text) return;
  const r = el.getBoundingClientRect(), f = document.createElement('div');
  f.className = 'float'; f.textContent = text; f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top + r.height / 2 - 12) + 'px';
  $('#fx').append(f);
  setTimeout(() => f.remove(), 1200);
}

/* ============================== Mascotte de Bearing ==============================
   Petite créature blanche aux yeux turquoise et aux aigrettes sur la tête (dessin fourni pour Bearing). Elle apparaît dans
   un nuage, respire, cligne des yeux, agite ses aigrettes, et parle dans une bulle dont le texte s'écrit lettre par lettre. */
let mzN = 0;
const MZ_BODY = 'M99.0446 130.5C124.378 114.667 164.645 74.4 123.045 40C81.4446 5.6 16.5 28.4082 2.0446 61.5C-3.28874 84.3334 -1.4554 131.5 48.5446 137.5C42.0446 159.5 31.7446 206.8 42.5446 220L42.5446 224.5C44.7112 228.667 53.4446 234.5 71.0446 224.5C88.6446 214.5 76.0446 210.091 72.0446 209C67.3805 207.728 63.1798 205.333 63.0446 200.5C63 198.908 62.2112 198.667 66.0446 199.5C69.8779 200.333 77.9446 202.7 79.5446 205.5C80.254 206.742 81.7813 208.235 83.6802 210.091C87.1344 213.468 91.8182 218.047 95.0446 224.5C99.0446 232.5 105.711 236.5 108.545 237.5C114.878 238.5 127.645 238.7 128.045 231.5C128.445 224.3 128.211 222.167 128.045 222L122.045 198C124.045 195 128.045 188.5 128.045 186.5C128.045 185.96 127.778 185.457 127.352 185C131.916 184.167 141.145 182.5 141.545 182.5C142.045 182.5 158.545 176 146.045 162C145.711 158.167 143.945 151.9 139.545 157.5C128.211 149 104.245 131.7 99.0446 130.5ZM121.343 183.702C121.218 183.834 121.09 183.97 120.959 184.107C120.042 185.07 118.98 186.12 118.045 186.5C116.472 187.139 109.878 180.667 106.545 177L122.545 182.5C122.225 182.766 121.81 183.206 121.343 183.702Z';
const MZ_TUFTS = ['M71.1762 3.91538C33.7088 18.9901 12.5763 45.4405 6.58911 57.0913C18.7558 55.0913 46.8891 46.6913 62.0891 29.0913C72.4833 17.0559 75.5203 9.79023 75.7088 5.91931C75.8202 3.63007 73.3025 3.05988 71.1762 3.91538Z',
  'M78.2165 14.7803C66.8034 17.138 49.3263 25.8386 40.5865 30.7478L64.3613 35.5824C73.4593 29.1379 78.7904 23.8811 81.726 20.1111C84.0281 17.1547 81.886 14.0223 78.2165 14.7803Z',
  'M149.07 0.018034C134.369 0.528826 109.719 11.7933 91.783 21.4194C86.6084 24.1965 87.2532 31.6267 92.7579 33.6733L114.449 41.7379C116.713 42.5797 119.263 42.1954 121.152 40.6899C140.151 25.5493 149.305 13.5042 153.014 6.27774C154.607 3.17421 152.556 -0.103102 149.07 0.018034Z',
  'M144.641 22.1133C126.998 22.1251 94.0929 36.8737 78.1715 45.1914L114.138 60.2016C134.172 46.5445 144.063 35.3292 148.224 28.4868C150.05 25.4855 148.154 22.111 144.641 22.1133Z'];
const MZ_EYE_R = 'M92.3431 66.6258C79.2877 69.3319 41.5446 78.583 41.5446 89C41.5445 94.5899 41.5445 97.4439 43.3247 99.4844C49.8602 106.976 62.4761 105.479 71.5464 101.409C90.2303 93.0258 96.5199 75.8154 96.5438 68.9217C96.5512 66.7749 94.4452 66.1901 92.3431 66.6258Z';
const MZ_EYE_L = 'M15.9219 107.5C18.4219 101.833 20.3219 87.6 7.92191 76C4.08858 85.1667 0.321912 104.3 15.9219 107.5Z';
const MZ_BODY_FILL = `<path d="${MZ_BODY}" fill-rule="evenodd"/>`;
// Volume : tout est peint à l'intérieur de la silhouette (découpe), sans filtre, pour rester léger. La lumière vient d'en
// haut à gauche ; l'ombre bleutée tourne sous le menton, le long du dos et derrière le bras ; un reflet turquoise au bord.
const MZ_VOL = k => `<g clip-path="url(#${k}c)">
      <rect x="-10" y="-5" width="180" height="250" fill="url(#${k}w)"/>
      <ellipse cx="72" cy="78" rx="98" ry="84" transform="rotate(-24 72 78)" fill="url(#${k}h)"/>
      <path d="M20 130Q72 146 101 130.5Q114 123 122 114L152 150V180H20Z" fill="url(#${k}n)"/>
      <path d="M101 133Q92 150 98 168Q108 178 128 187L122 199L128 224L150 240V160Q124 140 101 133Z" fill="#8fa5d3" opacity=".2"/>
      <path d="M99 160Q109 175 124 182" fill="none" stroke="#7088bd" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="64" cy="184" rx="22" ry="32" transform="rotate(9 64 184)" fill="url(#${k}y)"/>
      <path d="M38 214Q56 232 80 212V240H36Z" fill="#8fa5d3" opacity=".3"/><path d="M94 224Q112 236 130 224V244H94Z" fill="#8fa5d3" opacity=".34"/>
      <path d="M52 224q1 3 4 4M59 223q1 3 4 4M110 230q1 3 4 4M117 229q1 3 4 3" fill="none" stroke="#7088bd" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>
      <path d="M133 160Q142 156 146 164" fill="none" stroke="#7088bd" stroke-opacity=".4" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M2 62Q-4 110 26 130" fill="none" stroke="#7df3ee" stroke-opacity=".55" stroke-width="7" stroke-linecap="round"/>
      <ellipse cx="60" cy="42" rx="34" ry="14" transform="rotate(-26 60 42)" fill="#fff" opacity=".85"/>
    </g>`;
// Les aigrettes : blanches à la base, turquoise vers la pointe, avec leurs plumes marquées.
const MZ_TUFT_ART = (k, hat) => MZ_TUFTS.map((d, i) => hat && i < 2 ? '' : `<path d="${d}" fill="url(#${k}${i < 2 ? 't' : 'u'})"/>`).join('')
  + '<g fill="none" stroke="#6f8ec4" stroke-opacity=".5" stroke-width="2.2" stroke-linecap="round">' + (hat ? '' : '<path d="M64 14Q42 27 29 43"/>') + '<path d="M141 9Q121 18 108 28"/><path d="M137 29Q120 38 110 45"/></g>';
// Un œil : blanc nacré teinté, iris turquoise, pupille, deux reflets, et une paupière sombre qui donne le regard.
const mzEye = (k, d, side) => side === 'r'
  ? `<g class="mz-eye"><path d="M41.5 90Q52 69 94.5 67.5Q88 86 70 90Z" fill="url(#${k}e)"/><path d="${d}" fill="url(#${k}e)"/><g clip-path="url(#${k}er)"><ellipse cx="65" cy="87" rx="18" ry="20" fill="url(#${k}i)"/><ellipse cx="63" cy="87" rx="8.5" ry="12" fill="#06303d"/><path d="M36 92Q52 74 100 71V58H36Z" fill="#06303d" opacity=".25"/></g><path d="M41.5 90Q52 69 94.5 67.5" fill="none" stroke="#0d3a49" stroke-width="4.6" stroke-linecap="round"/><ellipse cx="55.5" cy="83.5" rx="5" ry="4.4" fill="#fff"/><circle cx="70" cy="96" r="2.4" fill="#fff" opacity=".85"/></g>`
  : `<g class="mz-eye"><path d="${d}" fill="url(#${k}e)"/><g clip-path="url(#${k}el)"><ellipse cx="9" cy="94" rx="7" ry="12" fill="url(#${k}i)"/><ellipse cx="8" cy="94" rx="3.4" ry="7.5" fill="#06303d"/></g><path d="M8.5 77Q18 87 17 98" fill="none" stroke="#0d3a49" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="6.8" cy="89" rx="2" ry="2.6" fill="#fff"/></g>`;
const MZ_MOUTH = {
  smile: '<path d="M20 114Q26 121 35 116" fill="none" stroke="#2b5364" stroke-width="3" stroke-linecap="round"/>',
  open: '<path d="M19 113Q28 116 37 113Q36 126 27 125Q20 124 19 113Z" fill="#2b5364"/><path d="M22.5 121Q28 117.5 33.5 121Q31 125 27 125Q24 124.5 22.5 121Z" fill="#ff8fa6"/>',
  oh: '<ellipse cx="27" cy="117" rx="4.2" ry="5.2" fill="#2b5364"/>',
};
/* Positions : le corps est déplacé ou tourné, avec un détail dessiné autour et des yeux qui vont avec.
   wave « coucou » · sleep couchée, endormie · jump en l'air, ravie · flip la tête en bas · cold emmitouflée dans son écharpe. */
const MZ_LINE = 'fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"';
const MZ_POSE = {
  wave: { t: 'rotate(7 88 230)', deco: `<g class="mz-deco" ${MZ_LINE}><path d="M-12 34Q-24 18-18 0"/><path d="M-30 46Q-48 22-38-4"/></g>` },
  sleep: { t: 'translate(0 78) rotate(78 88 118)', eyes: 'zz', shadow: [88, 236, 104, 7], deco: `<g class="mz-zzz" ${MZ_LINE}><path d="M84 66h20l-20 24h20"/><path d="M116 28h15l-15 18h15"/><path d="M140 0h11l-11 13h11"/></g>` },
  jump: { t: 'translate(0 -22) rotate(-9 88 118) scale(1 1.03)', eyes: 'joy', shadow: [88, 238, 26, 4], deco: `<g class="mz-deco" ${MZ_LINE}><path d="M20 214v16"/><path d="M156 206v18"/><path d="M-10 168v12"/></g>` },
  flip: { t: 'rotate(180 88 118)', eyes: 'wow', deco: `<g class="mz-deco" ${MZ_LINE}><path d="M-6 196Q-20 186-20 170"/><path d="M182 196Q196 186 196 170"/></g>` },
  cold: { t: '', eyes: 'wow', over: scarfArt('') },
};
const MZ_SHUT = {
  zz: ['M46 86Q70 104 95 77', 'M4 92Q10 100 16 91'],        // paupières baissées
  joy: ['M46 98Q64 66 95 76', 'M6 98Q10 83 17 90'],          // yeux qui rient
};
function mascotSvg(mood = 'happy', pose = '', fit = S.outfit) {
  const k = `mz${++mzN}`;   // dégradé et grain par dessin : un autre écran fermé garde les siens
  const hat = wearOf(fit.hat), neck = wearOf(fit.neck), bg = wearOf(fit.bg);
  const P = MZ_POSE[pose] || {}, shut = MZ_SHUT[P.eyes], sh = P.shadow || [88, 236, 46, 6];
  if (P.eyes === 'wow') mood = 'wow';
  const lid = d => `<path d="${d}" fill="none" stroke="#12707c" stroke-width="7.5" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4fe3e0" stroke-width="3" stroke-linecap="round"/>`;
  // Humeurs : « wink » ferme le grand œil (un trait), « wow » ouvre grand les yeux et la bouche.
  const eyeR = mood === 'wink' ? `<g class="mz-wink">${lid('M45 97Q62 76 93 77')}</g>` : mzEye(k, MZ_EYE_R, 'r');
  const mouth = P.eyes === 'zz' ? '' : MZ_MOUTH[P.eyes === 'joy' || mood === 'wink' ? 'open' : mood === 'wow' ? 'oh' : 'smile'];
  const g = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${k}${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return `<svg class="mz-svg mz-${mood}${pose ? ' mz-p-' + pose : ''}" viewBox="-28 -6 212 252" aria-hidden="true">
    <defs>
      ${g('w', 30, 0, 110, 240, [[0, '#ffffff'], [.6, '#f4f8ff'], [1, '#dfe8f8']])}
      ${g('t', 60, 34, 10, 56, [[0, '#ffffff'], [.45, '#e9fbfb'], [1, '#8feeea']])}
      ${g('u', 98, 40, 154, 4, [[0, '#ffffff'], [.4, '#eafafb'], [1, '#79e8e5']])}
      ${g('e', 0, 66, 0, 106, [[0, '#bff5f0'], [.5, '#f2fffb'], [1, '#d3faf4']])}
      ${g('i', 0, 72, 0, 106, [[0, '#0b7f92'], [.45, '#19bcc4'], [1, '#7ffbf0']])}
      <radialGradient id="${k}h"><stop offset=".62" stop-color="#8da6da" stop-opacity="0"/><stop offset=".86" stop-color="#8da6da" stop-opacity=".34"/><stop offset="1" stop-color="#7b93cc" stop-opacity=".5"/></radialGradient>
      <linearGradient id="${k}n" gradientUnits="userSpaceOnUse" x1="66" y1="134" x2="72" y2="170"><stop offset="0" stop-color="#6f88c4" stop-opacity=".62"/><stop offset="1" stop-color="#6f88c4" stop-opacity="0"/></linearGradient>
      <radialGradient id="${k}y"><stop offset=".35" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${k}b"><stop offset="0" stop-color="#ff9db4" stop-opacity=".7"/><stop offset="1" stop-color="#ff9db4" stop-opacity="0"/></radialGradient>
      <radialGradient id="${k}s"><stop offset=".3" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <clipPath id="${k}c"><path d="${MZ_BODY}" clip-rule="evenodd"/></clipPath><clipPath id="${k}er"><path d="${MZ_EYE_R}"/><path d="M41.5 90Q52 69 94.5 67.5L80 90Z"/></clipPath><clipPath id="${k}el"><path d="${MZ_EYE_L}"/></clipPath>
    </defs>
    ${bg ? bg.art(k) : ''}<ellipse cx="${sh[0]}" cy="${sh[1]}" rx="${sh[2] * 1.2}" ry="${sh[3] * 1.5}" fill="url(#${k}s)"/>${P.deco || ''}
    <g class="mz-float"><g${P.t ? ` transform="${P.t}"` : ''}><g class="mz-body">
      <g fill="#f7faff">${MZ_BODY_FILL}</g>${MZ_VOL(k)}
      <g class="mz-tufts">${MZ_TUFT_ART(k, hat && hat.id !== 'fleur')}</g>
      <g class="mz-face"><ellipse cx="74" cy="114" rx="13" ry="8" fill="url(#${k}b)"/>${mouth}</g>
      <g class="mz-eyes">${shut ? shut.map(lid).join('') : eyeR + mzEye(k, MZ_EYE_L, 'l')}
      </g>${neck ? neck.art(k) : P.over || ''}${hat ? `${hat.id === 'fleur' ? '' : `<path d="M-6 60Q68 40 146 50V62Q70 55 2 82Z" fill="#4a66ad" opacity=".24" clip-path="url(#${k}c)"/>`}${hat.art(k)}` : ''}
    </g></g></g></svg>`;
}
// Le nuage d'apparition : des bulles blanches qui gonflent puis s'effacent.
const PUFF = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return `<i style="--x:${(Math.cos(a) * 2.6).toFixed(2)}rem;--y:${(Math.sin(a) * 2.2).toFixed(2)}rem;--s:${(2 + (i % 3) * .7).toFixed(1)}rem;--t:${(i % 4) * .03}s"></i>`; }).join('');
function mascotHTML(mood, cls = '', pose = '') {
  return `<div class="mz ${cls}"><span class="mz-puff">${PUFF}<i class="mz-c" style="--x:0rem;--y:0rem;--s:4.4rem;--t:0s"></i></span>${mascotSvg(mood, pose)}</div>`;
}
// Bulle : le texte s'écrit lettre par lettre (petit tic toutes les quelques lettres). Renvoie une fonction pour l'arrêter.
function mascotSay(el, text, delay = 0) {
  if (!el) return () => {};
  const p = el.querySelector('p') || el; p.textContent = '';
  el.setAttribute('aria-label', text);
  if (calm.matches) { p.textContent = text; el.classList.add('on'); return () => {}; }
  let i = 0, iv = 0;
  const t0 = setTimeout(() => {
    el.classList.add('on');
    iv = setInterval(() => {
      i++; p.textContent = text.slice(0, i);
      if (i % 4 === 0) haptic([4]);
      if (i >= text.length) clearInterval(iv);
    }, 32);
  }, delay);
  return () => { clearTimeout(t0); clearInterval(iv); p.textContent = text; };
}

// La mascotte et sa bulle, côte à côte. mzShow : le nuage gonfle, la mascotte en sort d'un bond, puis elle parle.
const mzRow = (mood, cls = '', pose = '') => `<div class="mz-row ${cls}">${mascotHTML(mood, '', pose)}<div class="mz-say" role="status"><p></p></div></div>`;
function mzShow(row, text, delay = 0) {
  if (!row) return;
  const go = () => { row.classList.add('in'); sfx('pop'); haptic([10]); mascotSay(row.querySelector('.mz-say'), text, calm.matches ? 0 : 420); };
  if (calm.matches || !delay) go(); else setTimeout(go, delay);
}
// Confettis : avec la classe « now » ils tombent dès l'insertion ; sinon ils attendent l'état .go de l'écran.
function confettiHTML(n, cls = '') {
  const rnd = (a, b) => a + Math.random() * (b - a);
  return `<div class="sf-confetti ${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="c${i % 4}" style="--x:${rnd(0, 100).toFixed(1)}%;--r:${rnd(-540, 540).toFixed(0)}deg;--dx:${rnd(-4, 4).toFixed(1)}rem;--du:${rnd(2.2, 3.6).toFixed(2)}s;--t:${rnd(0, .7).toFixed(2)}s;--w:${rnd(.35, .7).toFixed(2)}rem"></i>`).join('')}</div>`;
}
// Un nombre qui compte de 0 à sa valeur, en ralentissant à la fin.
function countUp(el, to, ms = 700) {
  if (!el) return;
  if (calm.matches || !to) { el.textContent = to.toLocaleString('fr-FR'); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('fr-FR'); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// Première action du jour : la série prend +1 → popup animée (une fois par jour).
// Sinon, petit mot d'encouragement si la journée est entièrement terminée.
function cheerAfter(litBefore, ds) {
  const won = dayChest(ds);                            // journée terminée : écran de fin de journée puis coffre (après la série, s'il y en a une)
  if (!litBefore && S.log[ds] > 0) {                   // à chaque fois que la journée s'allume (plus de limite par jour)
    const prev = streakAt(addDays(ds, -1)), n = streakAt(ds);
    setTimeout(() => showStreakUp(prev, n), calm.matches ? 0 : 650);   // on laisse d'abord le trait rayer la tâche
    return true;
  }
  const items = S.tasks.filter(t => occursOn(t, ds));
  if (won) { maybeDay(calm.matches ? 0 : 700); return true; }
  if (items.length && items.every(t => t.done[ds])) { toast(R.cheer('done', { name: S.profile.name }, Math.floor(Date.now() / 864e5)), null, null, 4200); return true; }
  return false;
}

/* ============================== Actions sur les tâches ============================== */
function guardToday(el) {
  if (view === today()) return true;
  nope('tu peux cocher uniquement le jour même', el);
  return false;
}

// L'anneau et la quantité d'une tâche, mis à jour sur place (sans redessiner la liste : l'anneau glisse jusqu'à sa part).
function paintQty(t, ds, pop) {
  const q = qtyOf(t), li = $(`.task[data-id="${CSS.escape(t.id)}"]`);
  if (!q || !li) return;
  const k = countOf(t, ds), ring = li.querySelector('.qty');
  if (ring) {
    ring.outerHTML = qtyRing(q, k);
    const r = li.querySelector('.qty'), run = r.querySelector('.run'), to = run.style.strokeDashoffset;
    if (pop && !calm.matches) {                                     // part d'avant, puis la nouvelle : l'anneau glisse
      run.style.transition = 'none'; run.style.strokeDashoffset = (100 - 100 * (k - pop) / q.n).toFixed(2);
      void r.getBoundingClientRect(); run.style.transition = ''; run.style.strokeDashoffset = to;
    }
    if (pop && !calm.matches) r.classList.add(pop > 0 ? 'q-up' : 'q-down');
  }
  li.querySelector('.main-row').setAttribute('aria-label', `${t.title}, ${qtyLabel(q, k)}`);
}
// Une dose de plus (ou de moins, pour « annuler »). La dernière coche la tâche.
function addDose(t, dir = 1) {
  const q = qtyOf(t), ds = today(), k = countOf(t, ds) + dir;
  t.count = t.count || {};
  if (!q || t.done[ds] || k < 0) return;
  if (k >= q.n) { delete t.count[ds]; return completeTask(t); }
  if (k) t.count[ds] = k; else delete t.count[ds];
  save(); paintQty(t, ds, dir);
  if (dir < 0) { haptic('tick'); sfx('uncheck'); return; }
  haptic([Math.round(8 + 14 * k / q.n)]); sfx('sub'); stampHour();               // un peu plus fort à mesure que l'anneau se remplit
  const d = doseOf(q), ring = $(`.task[data-id="${CSS.escape(t.id)}"] .qty`);
  if (ring) fx(ring, d.v !== null ? `+${amount(d.v, d.unit)}` : '+1');
  if (!qtyHinted) { qtyHinted = true; toast('touche deux fois pour enlever une dose', null, null, 3000); }
}
// Double toucher : une dose de moins (sur une tâche remplie, elle se décoche et repasse à n − 1).
function removeDose(t) {
  const ds = today(), row = $(`.task[data-id="${CSS.escape(t.id)}"] .main-row`);
  if (!guardToday(row)) return;
  if (t.done[ds]) return completeTask(t);
  if (countOf(t, ds) > 0) return addDose(t, -1);
  nope('rien à enlever', row);
}
// Une tâche à quantité attend un instant avant de compter le toucher : si un deuxième suit, c'est un double toucher.
const DBL_MS = 260;
let tapT = 0, tapId = null, qtyHinted = false;
function tapTask(id) {
  const t = task(id);
  if (!t || !qtyOf(t)) return toggleTask(id);
  if (tapT && tapId === id) { clearTimeout(tapT); tapT = 0; tapId = null; return removeDose(t); }
  if (tapT) { clearTimeout(tapT); toggleTask(tapId); }               // une autre tâche touchée entre-temps : la première compte
  tapId = id;
  tapT = setTimeout(() => { tapT = 0; tapId = null; toggleTask(id); }, DBL_MS);
}
function toggleTask(id) {
  const t = task(id); if (!t || !guardToday($(`.task[data-id="${CSS.escape(id)}"] .main-row`))) return;
  if (qtyOf(t)) {
    if (!t.done[today()]) return addDose(t);
    const ring = $(`.task[data-id="${CSS.escape(id)}"] .qty`);           // déjà remplie : un toucher ne la décoche pas
    if (ring && !calm.matches) { ring.classList.remove('q-up', 'q-down'); void ring.offsetWidth; ring.classList.add('q-up'); }
    haptic('tick'); toast('déjà rempli · touche deux fois pour enlever', null, null, 2400);
    return;
  }
  completeTask(t);
}
function completeTask(t) {
  const id = t.id, q = qtyOf(t);
  const ds = today(), lit = S.log[ds] > 0, target = $(`.task[data-id="${CSS.escape(id)}"] .title`);
  const completing = !t.done[ds];
  if (q) {
    t.count = t.count || {};                           // l'anneau finit de se remplir (ou perd sa dernière part) avant que la tâche bouge
    if (completing) delete t.count[ds]; else t.count[ds] = q.n - 1;
  }
  if (completing) {
    setMain(t, ds, true);
    t.subs.forEach(s => setSub(t, s.id, ds, true));
    haptic('light'); sfx('check'); stampHour();
  } else { setMain(t, ds, false); sfx('uncheck'); }
  justId = id;
  syncStreakReward(ds); save();
  if (q) { paintQty(t, ds, completing ? 1 : -1); $('#toast').classList.remove('show'); }
  // Le trait se dessine sur la tâche, à sa place, avant qu'elle ne descende en bas de la liste.
  const card = target && target.closest('.card');
  // Décocher : le trait se retire de droite à gauche et le texte se rallume, puis la tâche reprend sa place.
  if (card && !calm.matches) {
    card.classList.remove('striking', 'unstriking'); void card.offsetWidth;
    card.classList.toggle('done', completing); card.classList.add(completing ? 'striking' : 'unstriking');
    setTimeout(() => { if (card.isConnected) slideRender(id); }, completing ? 520 : 440);
  } else render();
  if (completing) openXp(t, ds, () => achv(cheerAfter(lit, ds) ? 4500 : 700));   // page de récolte de l'xp, puis la suite
  else achv(700);
}

// Glisser une tâche à droite : la 1re fois elle passe « en cours » (un signe « lecture » devant son titre), la 2e fois elle est finie.
function advanceTask(id) {
  const t = task(id), row = $(`.task[data-id="${CSS.escape(id)}"] .main-row`);
  if (!t || !guardToday(row)) return;
  const ds = today();
  if (t.done[ds]) { haptic('tick'); toast('déjà finie'); return; }
  t.prog = t.prog || {};
  if (!t.prog[ds]) {
    t.prog[ds] = 1; save();
    haptic('light'); sfx('sub');
    justId = id; render();
    const pill = $(`.task[data-id="${CSS.escape(id)}"] .t-play`);
    if (pill && !calm.matches) pill.classList.add('in');
    return;
  }
  delete t.prog[ds];
  completeTask(t);
}

function toggleSub(id, sid) {
  const t = task(id); if (!t || !guardToday($(`.task[data-id="${CSS.escape(id)}"] li.sub[data-sub="${CSS.escape(sid)}"]`))) return;
  const ds = today(), lit = S.log[ds] > 0, on = !subsDone(t, ds).includes(sid), wasDone = !!t.done[ds];
  setSub(t, sid, ds, on);
  if (on && t.subs.every(s => subsDone(t, ds).includes(s.id))) setMain(t, ds, true);   // dernière étape → tâche faite
  haptic('tick'); sfx(on ? (t.done[ds] ? 'check' : 'sub') : 'uncheck'); if (on) stampHour();
  syncStreakReward(ds); save(); slideRender(id);
  if (on && !wasDone && t.done[ds]) openXp(t, ds, () => achv(cheerAfter(lit, ds) ? 4500 : 700));   // dernière étape : la tâche est finie
  else achv(on && cheerAfter(lit, ds) ? 4500 : 700);
}

let undo = null;
function deleteTask(id) {
  if (!task(id)) return;
  haptic('medium'); sfx('del');
  const li = $(`.task[data-id="${CSS.escape(id)}"]`);
  const finish = () => {
    const i = S.tasks.findIndex(t => t.id === id); if (i < 0) return;   // recalculé : une autre tâche a pu partir entre-temps
    undo = { t: S.tasks[i], i };
    S.tasks.splice(i, 1); openId = null;
    save(); render();
    toast('tâche supprimée', 'annuler', () => {
      S.tasks.splice(Math.min(undo.i, S.tasks.length), 0, undo.t); undo = null; sfx('undo'); save(); render();
    }, 5000);
  };
  if (li) { li.classList.add('leaving'); setTimeout(finish, 220); } else finish();
}

// Repousser à demain : une tâche ponctuelle change de date ; une tâche hebdo / mensuelle saute aujourd'hui
// et une copie ponctuelle est prévue demain (sauf si elle revient déjà demain).
function postpone(id) {
  const t = task(id), td = today(), tm = addDays(td, 1), li = $(`.task[data-id="${CSS.escape(id)}"]`);
  if (!t) return;
  if (t.done[td]) return nope('déjà faite aujourd’hui', li);
  let copy = null;
  const post0 = t.post;
  if (t.freq === 'once') { t.date = tm; carrySubs(t, td, tm); t.post = { from: post0 ? post0.from : td, n: (post0 ? post0.n : 0) + 1 }; }
  else {
    t.skip[td] = 1;
    if (!occursOn(t, tm)) {
      copy = cleanTask({ ...t, id: uid(), freq: 'once', date: tm, days: [], done: {}, subDone: {}, skip: {}, count: {}, created: Date.now(), post: { from: td, n: 1 } });
      carrySubs(t, td, tm, copy); S.tasks.push(copy);
    } else carrySubs(t, td, tm);
  }
  haptic('tick'); sfx('later'); save();
  const finish = () => {
    render();
    toast('repoussée à demain', 'annuler', () => {                // 3 s pour revenir en arrière
      if (t.freq === 'once') { t.date = td; t.post = post0; } else delete t.skip[td];
      if (!copy) carrySubs(t, tm, td);
      if (copy) S.tasks = S.tasks.filter(x => x !== copy);
      haptic('tick'); sfx('undo'); save(); render();
      const back = $(`.task[data-id="${CSS.escape(id)}"]`); if (back) back.classList.add('enter');
    }, 3000);
  };
  if (li) { li.classList.add('leaving', 'to-right'); setTimeout(finish, 220); } else finish();
}

// La tâche glisse jusqu'à sa nouvelle place (les autres remontent ou descendent pour lui laisser la place),
// avec un tic à chaque tâche qu'elle dépasse. Technique « FLIP » : on mesure avant et après le rendu, puis on anime l'écart.
function slideRender(id) {
  const list = $('#list'), before = new Map(), l0 = list.getBoundingClientRect().top;
  list.querySelectorAll('.task').forEach(li => before.set(li.dataset.id, li.getBoundingClientRect()));
  render();
  const lis = [...list.querySelectorAll('.task')], mover = lis.find(l => l.dataset.id === id), m0 = mover && before.get(id);
  if (!calm.matches && !mover && before.has(id)) {        // rangée sous « 3 faites » : les suivantes remontent, le compteur sursaute
    lis.forEach(li => {
      const b = before.get(li.dataset.id), dy = b ? b.top - li.getBoundingClientRect().top : 0;
      if (dy && li.animate) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.45, 0, .2, 1)' });
    });
    const f = list.querySelector('.fold'); if (f) f.classList.add('bump');
  }
  if (calm.matches || !mover || !m0 || !mover.animate) return;
  // Rang dans la liste avant / après (la liste entière peut aussi glisser, ex. quand la récolte d'xp apparaît au-dessus).
  const shift = list.getBoundingClientRect().top - l0, rel = li => li.getBoundingClientRect().top - shift;
  const dir = Math.sign(m0.top - rel(mover));
  if (!dir) return;
  // tâches dépassées : celles qui bougent dans l'autre sens dans la liste
  const passed = lis.filter(li => li !== mover && before.has(li.dataset.id) && Math.sign(before.get(li.dataset.id).top - rel(li)) === -dir);
  const dur = Math.min(380 + passed.length * 90, 900), ease = 'cubic-bezier(.45, 0, .2, 1)';
  lis.forEach(li => {
    const b = before.get(li.dataset.id); if (!b) return;
    const dy = b.top - li.getBoundingClientRect().top; if (!dy) return;
    li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: dur, easing: ease });
  });
  mover.style.zIndex = 2;
  mover.animate([{ scale: 1 }, { scale: 1.025, offset: .3 }, { scale: 1.025, offset: .7 }, { scale: 1 }], { duration: dur, easing: 'ease-in-out' });
  // un palier = le centre de la tâche qui croise le centre d'une tâche dépassée
  const mid = r => r.top + r.height / 2, side = li => Math.sign(mid(mover.getBoundingClientRect()) - mid(li.getBoundingClientRect()));
  const state = new Map(passed.map(li => [li, side(li)])), end = performance.now() + dur;
  let passes = 0;
  const step = () => {
    if (!mover.isConnected) return;
    state.forEach((s, li) => { const now = side(li); if (now && now !== s) { haptic('tick'); sfx('pass', passes++); state.delete(li); } });
    if (state.size && performance.now() < end + 50) requestAnimationFrame(step);
    else setTimeout(() => { mover.style.zIndex = ''; }, 60);
  };
  requestAnimationFrame(step);
}

/* ============================== Composer ============================== */
// Jour d'une nouvelle tâche : celui qu'on regarde dans le calendrier (aujourd'hui s'il est passé), tant qu'on n'a pas
// choisi soi-même une date dans « quand » (dateSet).
const viewDate = () => { const td = today(); return view > td ? view : td; };
const newDraft = () => ({ freq: 'once', time: '', rem: [...R.REM_DEFAULT], date: viewDate(), dateSet: false, days: [], cat: null, link: '', qn: 1, qu: '' });   // cat null = devinée d'après le titre
let draft = newDraft();
function followView() {
  const d = viewDate();
  if (draft.dateSet || draft.date === d) return;
  draft.date = d;
  if (!$('#addOpts')) return;
  paintWhen($('#addOpts [data-pane="when"]'), whenRows(draft, 'opt', today()));
  markOpts();
}

// Lignes « répéter / jour / heure / rappels », partagées par la zone d'écriture et la fiche d'une tâche.
// p : préfixe des identifiants (opt = création, tw = modification) ; min : première date proposée.
// Les champs date et heure du téléphone sont posés, invisibles, sur un bouton de l'app (.pick) : un champ vide reste lisible.
const pickField = (type, id, value, txt, label, cls = '', extra = '') => `<label class="pick ${cls}"><span>${txt}</span><input type="${type}" id="${id}" value="${value}" aria-label="${label}"${extra}></label>`;
function whenRows(d, p, min) {
  const td = today(), tm = addDays(td, 1), other = d.date !== td && d.date !== tm;
  const short = parse(d.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  const dateIn = (cls, txt) => pickField('date', `${p}Date`, d.date, txt, 'Jour', cls, ` min="${min}"`);
  const seg = l => `<div class="seg">${l}</div>`;
  let when = '';
  if (d.freq === 'once') when = seg([[td, 'aujourd’hui'], [tm, 'demain']].map(([ds, l]) => `<button type="button" data-when="${ds}" class="${d.date === ds ? 'on' : ''}" aria-pressed="${d.date === ds}">${l}</button>`).join('') + dateIn(other ? 'on' : '', other ? short : 'autre jour'));
  else if (d.freq === 'monthly') when = `<div class="opt-line">${ico('Calendar', 'ol-ico')}<span class="ol-t">chaque ${parse(d.date).getDate()} du mois</span>${dateIn('val on', short)}</div>`;
  else if (d.freq === 'weekly') when = `<div class="days">${DAY_ORDER.map(n => `<button type="button" data-day="${n}" class="${d.days.includes(n) ? 'on' : ''}" aria-pressed="${d.days.includes(n)}" aria-label="${DAY_SHORT[n]}">${DAY_INITIAL[n]}</button>`).join('')}</div>`;
  return `<div class="opt-b"><span class="lbl">répéter</span>${seg(FREQS.map(([k, l]) => `<button type="button" data-freq="${k}" class="${d.freq === k ? 'on' : ''}" aria-pressed="${d.freq === k}">${l}</button>`).join(''))}</div>
    ${when ? `<div class="opt-b"><span class="lbl">${d.freq === 'weekly' ? 'quels jours' : 'quel jour'}</span>${when}</div>` : ''}
    <div class="opt-line">${ico('Clock', 'ol-ico')}<span class="ol-t">heure${d.time ? '' : '<small>pour recevoir un rappel</small>'}</span>${pickField('time', `${p}Time`, d.time, d.time || 'ajouter', 'Heure', d.time ? 'val on' : 'val')}${d.time ? `<button type="button" class="ol-x" data-clear-time aria-label="Effacer l’heure">${ico('Cross')}</button>` : ''}</div>
    ${remRow(d, p)}`;
}
// Redessine ces lignes sans toucher au champ en cours de réglage : le remplacer refermerait la roue du téléphone.
function paintWhen(el, html) {
  if (!el) return;
  const a = document.activeElement, tmp = document.createElement('div'); tmp.innerHTML = html;
  const twin = a && a.id && el.contains(a) && a.matches('.pick input') && tmp.querySelector('#' + a.id);
  if (!twin) { el.innerHTML = html; return; }
  const melt = (old, neu) => {
    const k = [...old.childNodes].find(n => n.contains(a)), m = [...neu.childNodes], i = m.findIndex(n => n.contains(twin));
    [...old.childNodes].forEach(n => { if (n !== k) n.remove(); });
    m.slice(0, i).forEach(n => old.insertBefore(n, k)); old.append(...m.slice(i + 1));
    if (k === a) { if (a.value !== twin.value) a.value = twin.value; } else { k.className = m[i].className; melt(k, m[i]); }
  };
  melt(el, tmp);
}
// Ordinateur : un clic n'importe où sur le bouton ouvre le calendrier ou l'horloge du navigateur (sur téléphone, c'est déjà le cas).
document.addEventListener('click', e => { if (e.target.matches('.pick input') && matchMedia('(hover: hover) and (pointer: fine)').matches) try { e.target.showPicker(); } catch {} });
// Ligne « rappels » : une semaine, un jour, quelques heures ou minutes avant l'heure de la tâche (plusieurs au choix),
// plus « autre » pour un délai à soi (nombre + unité). Sans heure, rien à programmer.
const REM_PRESETS = [0, 5, 15, 30, 60, 180, 1440, 10080];
const REM_UNITS = [[1, 'min'], [60, 'h'], [1440, 'jours'], [10080, 'semaines']];
const remOf = t => Array.isArray(t.rem) ? t.rem : R.REM_DEFAULT;
const remAdd = { opt: false, tw: false };          // formulaire « autre » ouvert (création / modification)
function remRow(d, p) {
  if (!d.time) return '';
  const cur = remOf(d), all = [...new Set([...REM_PRESETS, ...cur])].sort((a, b) => a - b);
  const chips = all.map(o => { const on = cur.includes(o);
    return `<button type="button" data-rem="${o}" class="${on ? 'on' : ''}" aria-pressed="${on}">${R.remLabel(o)}</button>`; }).join('');
  const add = remAdd[p] ? `<div class="rem-add"><input type="number" class="inp" id="${p}RemN" inputmode="numeric" min="1" max="99" value="2" aria-label="Combien">
      <select class="inp" id="${p}RemU" aria-label="Unité">${REM_UNITS.map(([v, l]) => `<option value="${v}"${v === 1440 ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <span class="opt-note">avant</span><button type="button" class="pill solid" data-rem-ok>ajouter</button></div>` : '';
  const off = !S.settings.notif && cur.length ? `<p class="rem-note">${ico('Bell')}<span>active les notifications pour recevoir ces rappels</span><button type="button" class="chip-x" data-rem-notif>activer</button></p>` : '';
  return `<div class="opt-b"><span class="lbl">rappels</span><div class="rem-chips">${chips}<button type="button" data-rem-add class="rem-more${remAdd[p] ? ' on' : ''}" aria-expanded="${remAdd[p]}">${ico('Plus')}autre</button></div>${add}${off}</div>`;
}
// Ajoute ou retire un rappel ; renvoie la nouvelle liste, ou null (refusé : trop de rappels, trop loin).
function remToggle(list, o, el) {
  if (list.includes(o)) return list.filter(x => x !== o);
  if (o > R.REM_MAX) { nope('4 semaines avant, au plus', el); return null; }
  if (list.length >= R.REM_COUNT) { nope(`${R.REM_COUNT} rappels au plus`, el); return null; }
  return R.remList([...list, o]);
}
function remAddOk(p) {
  const o = remCustom(p); if (o === null) return;
  const t = p === 'tw' ? task(editing) : null, cur = t ? remOf(t) : draft.rem;
  const l = cur.includes(o) ? cur : remToggle(cur, o, $(`#${p}RemN`));
  if (!l) return;
  remAdd[p] = false; haptic('tick');
  if (t) { t.rem = l; save(); renderWhen(); } else { draft.rem = l; renderOpts(); }
}
document.addEventListener('keydown', e => {             // Entrée dans « autre » : ajoute le rappel
  if (e.key === 'Enter' && /^(opt|tw)RemN$/.test(e.target.id)) { e.preventDefault(); remAddOk(e.target.id.slice(0, -4)); }
});
function remCustom(p) {
  const n = Math.floor(+($(`#${p}RemN`) || {}).value), u = +($(`#${p}RemU`) || {}).value || 1;
  if (!(n >= 1)) { nope('choisis un nombre', $(`#${p}RemN`)); return null; }
  return n * u;
}

// Ligne « quantité » : combien de fois (− 10 +) et ce que vaut une fois (« 100 ml »). 1 fois = tâche simple.
function qtyNote(n, u) {
  if (n < 2) return 'une touche suffit pour la cocher. ajoute des fois pour la remplir petit à petit.';
  const d = doseOf({ n, u });
  return d.v !== null ? `${n} touches de ${amount(d.v, d.unit)} : ${amount(n * d.v, d.unit)} en tout` : `${n} touches pour la cocher${u ? `, une par ${u}` : ''}`;
}
function qtyRows(n, u, p) {
  return `<div class="opt-line">${ico('Tasks', 'ol-ico')}<span class="ol-t">nombre de fois</span>
    <div class="stepper"><button type="button" data-qn="-1" aria-label="Une fois de moins"${n <= 1 ? ' disabled' : ''}>−</button><label><small>×</small><input type="number" id="${p}QtyN" inputmode="numeric" min="1" max="${QTY_MAX}" value="${n}" aria-label="Nombre de fois"></label><button type="button" data-qn="1" aria-label="Une fois de plus"${n >= QTY_MAX ? ' disabled' : ''}>+</button></div></div>
    <label class="opt-line">${ico('Pen', 'ol-ico')}<span class="ol-t">une fois, c’est</span><input class="ol-in qty-u" id="${p}QtyU" value="${esc(u)}" maxlength="24" placeholder="100 ml, 1 page…" autocomplete="off"></label>
    <p class="qty-note" id="${p}QtyNote">${esc(qtyNote(n, u))}</p>`;
}
/* ---- Rubriques des réglages ----
   Les réglages d'une tâche sont rangés par rubrique : une seule s'affiche à la fois, un point marque celles qui sont réglées. */
let optTab = 'when', taskTab = 'subs';
const OPT_TABS = [['when', 'quand'], ['qty', 'quantité'], ['link', 'lien'], ['cat', 'catégorie']];
const TASK_TABS = [['subs', 'étapes'], ['note', 'note'], ...OPT_TABS];
const TAB_ICO = { subs: 'Tasks', note: 'Pen', when: 'Calendar', link: 'Link', cat: 'Tag' };
const tabBar = (tabs, cur) => `<div class="otabs" role="tablist">${tabs.map(([k, l]) =>
  `<button type="button" role="tab" data-otab="${k}" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}"><i aria-hidden="true">${TAB_ICO[k] ? ico(TAB_ICO[k]) : '×2'}</i><span>${l}</span></button>`).join('')}</div>`;
const pane = (k, cur, html) => `<div class="opane" data-pane="${k}" role="tabpanel"${k === cur ? '' : ' hidden'}>${html}</div>`;
function showTab(root, k) {
  root.querySelectorAll('[data-otab]').forEach(b => { const on = b.dataset.otab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== k; });
  if (k === 'cat') placeCat(root, null);
}
function markTabs(root, set) { root.querySelectorAll('[data-otab]').forEach(b => b.classList.toggle('set', !!set[b.dataset.otab])); }
const draftSet = () => ({ when: draft.freq !== 'once' || !!draft.time || draft.dateSet, qty: draft.qn > 1, link: !!draft.link, cat: draft.cat !== null });
const taskSet = t => ({ subs: t.subs.length > 0, note: !!cleanNote(t.note), when: t.freq !== 'once' || !!t.time, qty: !!qtyOf(t), link: !!t.link, cat: !!t.cat });
function markTaskTabs() { const t = task(editing), b = $('#taskBody'); if (t && b) { markTabs(b, taskSet(t)); renderInfo(); } }
const qtyN = v => clamp(Math.floor(Number(v)) || 1, 1, QTY_MAX);
function markOpts() {
  const set = draftSet();
  $('#optBtn').classList.toggle('set', Object.values(set).some(Boolean));
  markTabs($('#addOpts'), set);
}
function renderOpts() {
  const d = draft, prevCat = catScroll($('#addOpts'));
  $('#addOpts').innerHTML = `<div class="opts-inner"><div class="opt-card">${tabBar(OPT_TABS, optTab)}
    ${pane('when', optTab, whenRows(d, 'opt', today()))}
    ${pane('qty', optTab, qtyRows(d.qn, d.qu, 'opt'))}
    ${pane('link', optTab, `<label class="opt-line">${ico('Link', 'ol-ico')}<input type="url" class="ol-in link-in" id="optLink" value="${esc(d.link)}" placeholder="colle un lien ici" aria-label="Lien" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false"></label>`)}
    ${pane('cat', optTab, catPicker(d.cat === null ? 'auto' : d.cat, true))}</div></div>`;
  markOpts();
  placeCat($('#addOpts'), prevCat);
}

// Sélecteur de catégorie (création : « auto » en plus ; édition : « aucune »).
// Catégories de la plus utilisée à la moins utilisée : tâches terminées dans la catégorie + tâches qui la portent
// (une catégorie choisie pour une nouvelle tâche compte tout de suite). À égalité, l'ordre d'origine.
function catsByUse() {
  const use = {};
  S.tasks.forEach(t => { if (t.cat) use[t.cat] = (use[t.cat] || 0) + 1; });
  return CATS.map((c, i) => ({ c, i, n: (use[c.id] || 0) + catCount(S.stats, c.id) })).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.c);
}
function catPicker(cur, withAuto) {
  const opts = [...(withAuto ? [{ id: 'auto', name: 'auto', ico: 'Sparkles' }] : []), ...catsByUse(), ...(withAuto ? [] : [{ id: '', name: 'aucune', ico: '' }])];
  return `<div class="cats">${opts.map(c => `<button type="button" data-cat="${c.id}" class="${cur === c.id ? 'on' : ''}" aria-pressed="${cur === c.id}"${c.color ? ` style="--cc:${c.color}"` : ''}>${c.ico ? ico(c.ico) : ''}${c.name}</button>`).join('')}</div>`;
}
// Défilement du sélecteur : on garde la position d'avant le rendu tant que la catégorie choisie reste visible ;
// sinon (première ouverture), on l'amène à l'écran. Un clic, lui, ne fait jamais bouger la liste (markCat).
const catScroll = root => { const el = root.querySelector('.cats'); return el ? el.scrollLeft : null; };
function placeCat(root, prev) {
  const el = root.querySelector('.cats'), on = el && el.querySelector('.on');
  if (!el) return;
  if (prev !== null) el.scrollLeft = prev;
  if (!on) return;
  const l = on.offsetLeft - el.offsetLeft, visible = l >= el.scrollLeft && l + on.offsetWidth <= el.scrollLeft + el.clientWidth;
  if (prev === null || !visible) el.scrollLeft = l - 24;
}
// Toucher un bouton du sélecteur ne doit pas lui donner le focus : sinon le navigateur fait défiler pour le montrer en entier.
document.addEventListener('mousedown', e => { if (e.target.closest('.cats button')) e.preventDefault(); });
function markCat(btn) {
  btn.closest('.cats').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === btn); b.setAttribute('aria-pressed', b === btn); });
}
const catTag = t => t.cat ? `<span class="cat-tag" style="--cc:${CAT[t.cat].color}">${ico(CAT[t.cat].ico)}${CAT[t.cat].name}</span>` : '';

function setOpen(on) {
  $('#composer').classList.toggle('open', on);
  $('#optBtn').setAttribute('aria-expanded', on);
}

function addTask(title) {
  title = title.trim(); if (!title) return;
  const d = draft, td = today();
  const typed = $('#optLink') && cleanLink($('#optLink').value);       // lien tapé sans quitter le champ
  if (typed) d.link = typed;
  const m = title.match(/(?:https?:\/\/|www\.)\S+/i), found = m && cleanLink(m[0]);   // lien collé dans le titre
  if (found) { if (!d.link) d.link = found; title = title.replace(m[0], '').replace(/\s{2,}/g, ' ').trim() || linkHost(found); }
  const date = (d.freq === 'once' || d.freq === 'monthly') ? (isDate(d.date) && d.date >= td ? d.date : td) : td;
  const t = {
    id: uid(), title, freq: d.freq, time: d.time, rem: [...d.rem], date,
    days: d.freq === 'weekly' ? (d.days.length ? [...d.days].sort() : [parse(td).getDay()]) : [],
    subs: [], done: {}, subDone: {}, skip: {}, prog: {}, created: Date.now(),
    cat: d.cat !== null ? d.cat : (self.BearingSteps ? BearingSteps.category(title) : ''),
    link: d.link || '',
    qty: cleanQty({ n: d.qn, u: $('#optQtyU') ? $('#optQtyU').value : d.qu }), count: {},
  };
  S.tasks.push(t); save(); sfx('add');
  achv();
  view = occursOn(t, view) ? view : (occursOn(t, td) ? td : view);
  justId = null;
  render();
  const li = $(`.task[data-id="${CSS.escape(t.id)}"]`);
  if (li) li.classList.add('enter');
  if (!occursOn(t, view)) {
    let d2 = td, k = 0; while (!occursOn(t, d2) && k++ < 400) d2 = addDays(d2, 1);
    toast(`ajoutée pour le ${fmtDay(d2)}`, 'voir', () => { view = d2; renderList(); });
  }
  draft = newDraft(); optTab = 'when'; remAdd.opt = false; renderOpts();
}

/* ============================== Gestes sur la liste ============================== */
let g = null;
const openWidth = li => li.querySelector('.trash').offsetWidth;
const goWidth = li => Math.min(li.querySelector('.go').offsetWidth, li.offsetWidth * .35);   // seuil du glissé à droite
function closeRows(except) {
  document.querySelectorAll('.task.open').forEach(li => { if (li !== except) li.classList.remove('open'); });
  if (!except) openId = null;
}
function endGesture() {
  if (!g) return;
  clearTimeout(g.timer); clearTimeout(g.pressT);
  g.card.classList.remove('pressing');
  if (g.mode === 'lift') g.li.classList.remove('lifted');
  g = null;
}

/* ---- Glisser pour réordonner : appui long, la tâche se soulève (vibration) ; relâcher sans bouger ouvre la tâche,
   glisser vers le haut ou le bas la déplace (les autres s'écartent, un tic à chaque place). Une tâche reste dans son
   groupe : à faire avec les tâches à faire, faite avec les faites. Près du haut ou du bas de l'écran, la page défile. */
function startSort(e) {
  const { li } = g, ds = view, done = !!(task(g.id) || { done: {} }).done[ds];
  const all = [...$('#list').querySelectorAll('.task')];
  const group = all.filter(x => !!(task(x.dataset.id) || { done: {} }).done[ds] === done);
  const rects = group.map(x => x.getBoundingClientRect()), from = group.indexOf(li);
  const gap = group.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
  g.mode = 'sort';
  g.sort = { all, group, from, to: from, y0: g.y, sy0: scrollY, mids: rects.map(r => r.top + scrollY + r.height / 2), h: rects[from].height + gap, raf: 0, y: e.clientY };
  li.classList.remove('lifted'); li.classList.add('sorting');
  group.forEach(x => { if (x !== li) x.classList.add('shifting'); });
  try { g.card.setPointerCapture(g.pid); } catch {}
  const tick = () => {                                   // défilement automatique près des bords
    if (!g || g.mode !== 'sort') return;
    const y = g.sort.y, top = 70, bottom = innerHeight - 150;
    const v = y < top ? -Math.min(14, (top - y) / 4) : y > bottom ? Math.min(14, (y - bottom) / 4) : 0;
    if (v) { scrollBy(0, v); moveSort(y); }
    g.sort.raf = requestAnimationFrame(tick);
  };
  g.sort.raf = requestAnimationFrame(tick);
}
function moveSort(y) {
  const so = g.sort, li = g.li;
  so.y = y;
  const dy = y - so.y0 + (scrollY - so.sy0);
  li.style.transform = `translateY(${dy}px)`;
  const c = so.mids[so.from] + dy;                       // centre de la tâche portée, dans la page
  let to = so.from;
  while (to < so.group.length - 1 && c > so.mids[to + 1]) to++;
  while (to > 0 && c < so.mids[to - 1]) to--;
  if (to === so.to) return;
  so.to = to; haptic('tick'); sfx('pass', 0);
  so.group.forEach((x, i) => {
    if (x === li) return;
    const off = so.from < to && i > so.from && i <= to ? -so.h : so.from > to && i < so.from && i >= to ? so.h : 0;
    x.style.transform = off ? `translateY(${off}px)` : '';
  });
}
function endSort(ok) {
  const so = g.sort, { id, li } = g;
  cancelAnimationFrame(so.raf);
  g = null;
  const clean = () => { so.group.forEach(x => { x.style.transform = ''; x.classList.remove('shifting', 'sorting'); }); };
  if (!ok || so.to === so.from) { clean(); if (ok) li.classList.add('settle'); return; }
  const ids = so.group.map(x => x.dataset.id);
  ids.splice(so.to, 0, ids.splice(so.from, 1)[0]);
  const others = dayTasks(view).map(t => t.id).filter(x => !ids.includes(x));   // les tâches repliées comptent aussi
  const doneFirst = !!(task(id) || { done: {} }).done[view];
  setOrder(doneFirst ? [...others, ...ids] : [...ids, ...others]);
  haptic('light');
  clean(); renderList();
  const back = $(`.task[data-id="${CSS.escape(id)}"]`); if (back) back.classList.add('settle');
}

function bindList() {
  const list = $('#list');
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-idea]');
    if (b) addIdea(b.dataset.idea);
    else if (e.target.closest('[data-fold]')) toggleFold();
    else if (e.target.closest('[data-more]')) { ideaTurn++; haptic('tick'); renderList(); }
  });

  list.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.xp, .trash, .later')) return;
    const card = e.target.closest('.card'); if (!card) return;
    endGesture();
    const li = card.parentElement;
    g = {
      id: li.dataset.id, li, card, x: e.clientX, y: e.clientY, pid: e.pointerId, mode: null, dx: 0,
      base: li.classList.contains('open') ? -openWidth(li) : 0, past: li.classList.contains('open'), del: false, go: false,
      sub: (e.target.closest('[data-sub]') || {}).dataset?.sub || null,
    };
    g.pressT = setTimeout(() => g && g.card.classList.add('pressing'), 140);
    g.timer = setTimeout(() => {                      // appui long : la tâche se soulève (relâcher = l'ouvrir, glisser = la déplacer)
      if (!g || g.mode) return;
      g.mode = 'lift'; haptic('medium');
      g.card.classList.remove('pressing'); g.li.classList.add('lifted');
    }, LONG_PRESS_MS);
  });

  list.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.pid) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.mode === 'lift') { if (Math.hypot(dx, dy) > 6) startSort(e); else return; }
    if (g.mode === 'sort') { moveSort(e.clientY); return; }
    if (!g.mode) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        g.mode = 'swipe'; clearTimeout(g.timer); clearTimeout(g.pressT);
        g.card.classList.remove('pressing'); g.card.classList.add('dragging');
        try { g.card.setPointerCapture(g.pid); } catch {}
        closeRows(g.li);
      } else if (Math.abs(dy) > 8) { g.mode = 'scroll'; endGesture(); return; }
    }
    if (g.mode === 'swipe') {
      // À droite (poubelle fermée) : la carte suit le doigt, puis résiste au-delà du seuil « en cours / finir ».
      const raw = g.base + dx, gw = goWidth(g.li);
      g.dx = raw > 0 && g.base === 0 ? (raw <= gw ? raw : gw + (raw - gw) * .35) : clamp(raw, -g.li.offsetWidth, 0);
      g.card.style.transform = `translateX(${g.dx}px)`;
      g.li.style.setProperty('--dx', Math.abs(g.dx) + 'px');             // la poubelle et « en cours » se découvrent au bord de la carte
      g.li.classList.toggle('going', g.dx > 0);
      const go = g.dx >= gw;
      if (go !== g.go) { g.go = go; g.li.classList.toggle('go-on', go); haptic(go ? 'medium' : 'tick'); }
      const past = g.dx < -openWidth(g.li) / 2, del = g.dx < -g.li.offsetWidth * 0.62;
      if (past !== g.past) { g.past = past; haptic('tick'); }          // seuil « poubelle visible »
      if (del !== g.del) { g.del = del; haptic('medium'); }            // seuil « suppression directe »
    }
  });

  const up = e => {
    if (!g || e.pointerId !== g.pid) return;
    const { id, li, card, mode, dx, sub } = g;
    const wasOpen = li.classList.contains('open'), ow = openWidth(li);
    clearTimeout(g.timer);
    if (mode === 'sort') { endSort(e.type === 'pointerup'); return; }
    if (mode === 'lift') { endGesture(); if (e.type === 'pointerup') openTask(id); return; }
    if (e.type === 'pointercancel') { card.style.transform = ''; card.classList.remove('dragging'); li.classList.remove('going', 'go-on'); endGesture(); return; }
    if (mode === 'swipe') {
      card.classList.remove('dragging'); card.style.transform = '';
      li.classList.remove('going', 'go-on');
      endGesture();
      if (dx >= goWidth(li)) { advanceTask(id); }
      else if (dx < -li.offsetWidth * 0.62) { deleteTask(id); }
      else if (dx < -ow / 2) { li.classList.add('open'); openId = id; }
      else { li.classList.remove('open'); openId = null; }
      return;
    }
    endGesture();
    if (mode) return;                                 // appui long ou scroll : déjà traité
    if (wasOpen) { closeRows(); return; }             // un tap referme la poubelle
    if (sub) toggleSub(id, sub); else tapTask(id);
  };
  list.addEventListener('pointerup', up);
  list.addEventListener('pointercancel', up);
  list.addEventListener('contextmenu', e => e.preventDefault());
  // Tâche soulevée ou portée : le doigt ne fait plus défiler la page.
  list.addEventListener('touchmove', e => { if (g && (g.mode === 'lift' || g.mode === 'sort') && e.cancelable) e.preventDefault(); }, { passive: false });

  list.addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) return deleteTask(del.closest('.task').dataset.id);
    const lat = e.target.closest('[data-later]');
    if (lat) return postpone(lat.closest('.task').dataset.id);
  });
  list.addEventListener('keydown', e => {
    const row = e.target.closest('.main-row');
    if (!row || e.target.closest('.later')) return;
    const id = row.closest('.task').dataset.id;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moveTask(id, e.key === 'ArrowUp' ? -1 : 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTask(id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteTask(id); }
  });

  document.addEventListener('pointerdown', e => {
    const open = document.querySelector('.task.open');
    if (open && !open.contains(e.target)) closeRows();
  });
}

/* ============================== Récolte d'XP (appui long) ============================== */
let hold = null, holdHinted = false;

function startHold(el, e) {
  stopHold();
  el.classList.add('holding');
  haptic('tick');
  hold = {
    el, x: e.clientX, y: e.clientY, pid: e.pointerId, t0: performance.now(),
    timer: setTimeout(() => {
      const h = hold; hold = null;
      clearInterval(h.tick); h.el.classList.remove('holding');
      haptic('success'); sfx('harvest');
      claim(h.el.dataset.claim, h.el);
    }, HOLD_MS),
    tick: setInterval(() => { haptic('tick'); sfx('charge', Math.min((performance.now() - hold.t0) / HOLD_MS, 1)); }, 300),           // la récolte « monte » sous le doigt
  };
}
/* ---- Appui maintenu pour valider : boutons [data-hold="ms"] ; l'action (HOLDS[id]) part quand la jauge est pleine ---- */
const HOLDS = {};
let press = null;
function startPress(el, x = 0, y = 0, pid = null) {
  endPress();
  const ms = +el.dataset.hold || 1500;
  el.style.setProperty('--hold', ms + 'ms'); el.classList.add('holding');
  haptic('tick');
  press = {
    el, x, y, pid, t0: performance.now(),
    timer: setTimeout(() => {
      const p = press; press = null; clearInterval(p.tick); p.el.classList.remove('holding');
      haptic('success');
      const fn = HOLDS[p.el.id]; if (fn) fn();
    }, ms),
    tick: setInterval(() => { haptic('tick'); sfx('charge', Math.min((performance.now() - press.t0) / ms, 1)); }, 300),
  };
}
function endPress(hint) {
  if (!press) return;
  clearTimeout(press.timer); clearInterval(press.tick);
  press.el.classList.remove('holding');
  if (hint && performance.now() - press.t0 < 400 && press.el.dataset.holdHint) toast(press.el.dataset.holdHint);
  press = null;
}
function bindPress() {
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest('[data-hold]');
    if (el && !el.disabled) startPress(el, e.clientX, e.clientY, e.pointerId);
  });
  document.addEventListener('pointermove', e => { if (press && e.pointerId === press.pid && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 28) endPress(); });
  document.addEventListener('pointerup', () => endPress(true));
  document.addEventListener('pointercancel', () => endPress());
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
  // Un simple toucher ne valide rien (on laisse passer le clic pour la vibration iPhone, sans le propager).
  document.addEventListener('click', e => { if (e.target.closest('[data-hold]')) e.stopPropagation(); }, true);
  document.addEventListener('keydown', e => { const el = e.target.closest && e.target.closest('[data-hold]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) startPress(el); } });
  document.addEventListener('keyup', e => { if (press && !press.pid && (e.key === 'Enter' || e.key === ' ')) endPress(); });
}

function stopHold(hint) {
  if (!hold) return;
  clearTimeout(hold.timer); clearInterval(hold.tick);
  hold.el.classList.remove('holding');
  if (hint && performance.now() - hold.t0 < 350 && !holdHinted) { holdHinted = true; toast("maintiens appuyé pour récolter l'xp"); }
  hold = null;
}

function bindHold() {
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest('[data-claim]');
    if (el) startHold(el, e);
  });
  document.addEventListener('pointermove', e => {
    if (hold && e.pointerId === hold.pid && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 28) stopHold();
  });
  document.addEventListener('pointerup', () => stopHold(true));
  document.addEventListener('pointercancel', () => stopHold());
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-claim]')) e.preventDefault(); });
}

function claim(scope, el) {
  const list = S.rewards.filter(r => !r.claimed && (scope === 'all' || r.tid === scope));
  if (!list.length) return;
  const m = boostX(), sum = list.reduce((a, r) => a + r.amount, 0) * m, before = rankIndex(S.xp);
  claimRewards(list, m);
  fx(el, `+${sum} xp`);
  S.xp += sum; S.xpLog[today()] = (S.xpLog[today()] || 0) + sum;
  save(); render();
  const x = $('#xpNow'); x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump');
  const after = rankIndex(S.xp);
  if (after > before) setTimeout(() => showRankUp(after, before), 900);
  achv(after > before ? 1800 : 1200);
  lbSoon();
}

/* ============================== Navigation : barre flottante ============================== */
// Grand écran (iPad, ordinateur) : la barre est à la verticale, à gauche ; sur ordinateur, elle porte le nom des onglets.
// Onglets : « home » (l'écran principal), « tips » (rubriques), « panel » (progression, plein écran sur téléphone ;
// sur grand écran il est toujours affiché à droite, l'onglet disparaît).
const wide = matchMedia('(min-width: 744px) and (min-height: 500px)');
let tab = 'home';
const PAGES = { panel: '#panel', tips: '#tips', settings: '#settings', shop: '#shopPage', friends: '#friendsPage' };
function setTab(name, fromHistory) {
  if (name === 'panel' && wide.matches) name = 'home';
  if (sub && !fromHistory) { const n = distOn ? 2 : 1; closeDist(true); closeSub(true); pendingTab = name; history.go(-n); return; }   // on referme d'abord la page ouverte
  if (name === tab) { if (fromHistory) return; const sb = calm.matches ? 'auto' : 'smooth'; if (name !== 'home') $(PAGES[name]).scrollTo({ top: 0, behavior: sb }); else scrollTo({ top: 0, behavior: sb }); return; }
  const prev = tab; tab = name; sfx('tab');
  $('#panel').classList.toggle('open', name === 'panel');
  $('#tips').classList.toggle('open', name === 'tips');
  $('#settings').classList.toggle('open', name === 'settings');
  $('#shopPage').classList.toggle('open', name === 'shop');
  $('#friendsPage').classList.toggle('open', name === 'friends');
  if (name === 'shop') { renderShop(); $('#shopPage').scrollTop = 0; }
  if (name === 'friends') { renderFriends(); $('#friendsPage').scrollTop = 0; loadFriends(); if (acct && acct.handle && readJ(INV_KEY)) setTimeout(inviteAfterLogin, 300); }
  if (name === 'settings') { renderSettings(); $('#settings').scrollTop = 0; loadLinks(); showVer(); }
  document.body.classList.toggle('panel-open', name !== 'home');
  if (name === 'panel') requestAnimationFrame(() => { const s = $('#heatScroll'); s.scrollLeft = s.scrollWidth; });
  if (name === 'tips') { renderTips(); $('#tips').scrollTop = 0; }
  if (name === 'panel') $('#panel').scrollTop = 0;
  // Bouton « retour » d'Android : revient à l'écran principal au lieu de quitter l'app.
  if (!fromHistory) { if (prev === 'home') history.pushState({ tab: name }, ''); else if (name === 'home') history.back(); else history.replaceState({ tab: name }, ''); }
  placePill();
}
/* ---- Barre « liquide » : la bulle s'étire d'un onglet à l'autre comme une goutte, suit le doigt quand on glisse
   sur la barre, et la barre ondule à chaque changement. Sur Chrome / Android, le verre réfracte aussi ce qui passe dessous. */
/* ---- Mode calme : le réglage de l'app (paramètres → animations) ou celui du téléphone (réduire les animations).
   En JS, calm.matches saute les animations ; en CSS, la classe .calm sur <html> les coupe toutes (style.css). */
const calmOS = matchMedia('(prefers-reduced-motion: reduce)'), calmFns = [];
const calm = {
  get matches() { return !!S.settings.calm || calmOS.matches; },
  addEventListener: (type, fn) => { calmFns.push(fn); calmOS.addEventListener?.(type, fn); },
};
function applyCalm() {
  document.documentElement.classList.toggle('calm', calm.matches);
  calmFns.forEach(fn => fn());
}
calmOS.addEventListener?.('change', () => document.documentElement.classList.toggle('calm', calm.matches));
let pillAt = null;                                   // position actuelle de la bulle { x, w }
// Le long de la barre : x et w sont une position et une longueur, horizontales ou verticales selon l'écran.
const tabAt = b => wide.matches ? { x: b.offsetTop, w: b.offsetHeight } : { x: b.offsetLeft, w: b.offsetWidth };
const pillCss = (x, w, sq = 1) => wide.matches ? { width: '', height: w + 'px', transform: `translateY(${x}px) scaleX(${sq})` } : { width: w + 'px', height: '', transform: `translateX(${x}px) scaleY(${sq})` };
function setPill(x, w) { Object.assign($('#tabPill').style, pillCss(x, w)); pillAt = { x, w }; }
function placePill(instant) {
  const btn = document.querySelector(`.tab[data-tab="${tab}"]`), pill = $('#tabPill');
  document.querySelectorAll('.tab[data-tab]').forEach(b => { const on = b === btn; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  pill.style.opacity = btn ? '' : '0';                // profil et paramètres : pas d'onglet, la bulle s'efface
  if (!btn || !btn.offsetWidth) return;
  const from = pillAt, to = tabAt(btn);
  if (pill.getAnimations) pill.getAnimations().forEach(a => a.cancel());
  setPill(to.x, to.w);
  if (instant === true || !from || calm.matches || !pill.animate || (Math.abs(from.x - to.x) < 1 && Math.abs(from.w - to.w) < 1)) return;
  // Les deux bords ne bougent pas ensemble : celui de devant file, celui de derrière traîne, puis tout se resserre.
  const fl = from.x, fr = from.x + from.w, tl = to.x, tr = to.x + to.w, right = tl > fl;
  const at = (lead, trail) => {
    const l = right ? fl + (tl - fl) * trail : fl + (tl - fl) * lead, r = right ? fr + (tr - fr) * lead : fr + (tr - fr) * trail;
    return { l, w: Math.max(r - l, 8) };
  };
  const k = (f, sq) => { const c = pillCss(f.l, f.w, sq); return wide.matches ? { height: c.height, transform: c.transform } : { width: c.width, transform: c.transform }; };
  const over = right ? { l: tl + 3, w: to.w - 1 } : { l: tl - 3, w: to.w - 1 };
  pill.animate([
    { ...k({ l: fl, w: from.w }, 1), easing: 'cubic-bezier(.4,0,.6,1)' },
    { ...k(at(.72, .14), .84), offset: .3, easing: 'ease-in-out' },
    { ...k(at(1.03, .8), .94), offset: .58, easing: 'ease-in-out' },
    { ...k(over, 1.04), offset: .8, easing: 'ease-out' },
    k({ l: tl, w: to.w }, 1),
  ], { duration: 600 });
  wobble();
}
function wobble() {
  const bar = $('#tabbar');
  if (calm.matches || !bar.animate) return;
  if (wide.matches) return;                          // à la verticale, la bulle bouge seule
  bar.animate([{ scale: '1 1' }, { scale: '1.025 .96' }, { scale: '.992 1.015' }, { scale: '1 1' }], { duration: 480, easing: 'ease-out' });
}

function bindTabbar() {
  const bar = $('#tabbar'), pill = $('#tabPill'), tabs = [...bar.querySelectorAll('.tab')];
  let d = null, eat = false;
  const mid = b => { const p = tabAt(b); return p.x + p.w / 2; }, along = e => wide.matches ? e.clientY : e.clientX;
  const under = x => tabs.reduce((a, b) => Math.abs(mid(b) - x) < Math.abs(mid(a) - x) ? b : a);
  bar.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    d = { x0: along(e), id: e.pointerId, on: false, hov: null };
  });
  bar.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.abs(along(e) - d.x0) < 8) return;
      d.on = true; try { bar.setPointerCapture(d.id); } catch {}
      if (pill.getAnimations) pill.getAnimations().forEach(a => a.cancel());
      pill.classList.add('drag'); bar.classList.add('dragging');
    }
    const box = bar.getBoundingClientRect(), x = along(e) - (wide.matches ? box.top : box.left), h = under(x), first = tabs[0], last = tabs[tabs.length - 1];
    const w = tabAt(h).w, min = tabAt(first).x, max = tabAt(last).x + tabAt(last).w - w;
    setPill(clamp(x - w / 2, min - 6, max + 6), w);                 // un peu d'élasticité au bout de la barre
    if (h !== d.hov) { if (d.hov) d.hov.classList.remove('hov'); h.classList.add('hov'); if (d.hov) haptic('tick'); d.hov = h; }
  });
  const up = e => {
    if (!d || e.pointerId !== d.id) return;
    const { on, hov } = d; d = null;
    if (!on) return;
    eat = true; setTimeout(() => { eat = false; }, 0);              // le « click » qui suit le glissé ne compte pas
    pill.classList.remove('drag'); bar.classList.remove('dragging'); if (hov) hov.classList.remove('hov');
    if (e.type === 'pointercancel' || !hov) return placePill();
    if (hov.dataset.tab) { if (hov.dataset.tab === tab) placePill(); else { setTab(hov.dataset.tab); haptic('tick'); } }
    else { placePill(); hov.onclick && hov.onclick(); }               // les rappels : la bulle revient, la fiche s'ouvre
  };
  bar.addEventListener('pointerup', up);
  bar.addEventListener('pointercancel', up);
  bar.addEventListener('click', e => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
  liquidLens();
  addEventListener('resize', liquidLens);
}

// Réfraction du verre (Chrome / Android seulement : Safari ne sait pas appliquer un filtre SVG à l'arrière-plan).
// Une carte de déplacement en forme de gélule pousse ce qui est près des bords vers l'intérieur, comme une lentille.
function liquidLens() {
  const bar = $('#tabbar');
  if (IOS || !/Chrome\//.test(navigator.userAgent) || !bar.offsetWidth) return;
  const W = Math.round(bar.offsetWidth), H = Math.round(bar.offsetHeight), r = Math.min(W, H) / 2, band = Math.min(18, r);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = clamp(x + .5, r, W - r), cy = clamp(y + .5, r, H - r), vx = x + .5 - cx, vy = y + .5 - cy, len = Math.hypot(vx, vy) || 1;
    const edge = r - len, m = edge < band ? Math.pow(1 - Math.max(edge, 0) / band, 2) : 0;
    const i = (y * W + x) * 4;
    img.data[i] = 128 - (vx / len) * m * 127; img.data[i + 1] = 128 - (vy / len) * m * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  let svg = $('#liquidSvg');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'liquidSvg';
    svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    document.body.appendChild(svg);
  }
  svg.innerHTML = `<filter id="liquidLens" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${c.toDataURL()}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  bar.classList.add('refract');
}

/* ============================== Rubriques (conseils) ==============================
   La bibliothèque : en haut, la fiche du jour avec la mascotte, puis une carte par rubrique. Les cartes sont celles de la
   boutique ; la couleur d'une rubrique ne teinte que son icône. Toucher une
   carte ouvre la rubrique (#rubPage) : ses fiches, toutes libres, puis son quiz (ouvert une fois les fiches lues) et
   son coffre (une fois le quiz réussi). La 1re lecture d'une fiche et la 1re réussite d'un quiz rapportent de l'xp. */
let tipOpen = null;             // fiche affichée dans la page
let rubOpen = null;             // rubrique ouverte : une fiche lue depuis elle y ramène
const T = self.BearingTips;
const rubOf = id => T.RUBRIQUES.find(r => r.id === id);
const readIn = r => r.tips.filter(t => S.read[t.id]).length;
const RUB_COLOR = { start: '#ff8a4c', focus: '#5b8cff', plan: '#35c98a', habits: '#b58cff', energy: '#f2b928', mind: '#ff6f91' };
const rubColor = r => RUB_COLOR[r.id] || '#8a8a92';
const QUIZ_PASS = 3, XP_QUIZ = 5;          // bonnes réponses pour réussir un quiz (sur 4) · xp par bonne réponse à la 1re réussite
const quizPassed = rid => (S.quiz[rid] || 0) >= QUIZ_PASS;
const quizLocked = r => readIn(r) < r.tips.length && !quizPassed(r.id);
const rubFull = r => readIn(r) === r.tips.length && quizPassed(r.id);
const rubBar = r => `<span class="bib-bar" aria-hidden="true">${r.tips.map((t, i) => `<i class="${i < readIn(r) ? 'on' : ''}"></i>`).join('')}</span>`;
let ptJust = null;              // fiche lue ou quiz réussi à l'instant : sa ligne (ou sa carte) « éclate » au retour
function celebrateJust() {
  const id = ptJust; ptJust = null;
  if (!id || tab !== 'tips' || (sub && sub !== 'rubPage')) return;
  const rid = id.startsWith('quiz:') ? id.slice(5) : T.byId(id).r;
  const el = $(sub ? `#rubBody [data-step="${CSS.escape(id)}"]` : `#tipsBody .bib-tile[data-rub="${rid}"]`); if (!el) return;
  el.classList.remove('just'); void el.offsetWidth; el.classList.add('just');
  burst(el.querySelector('.bib-ic') || el, { color: rubColor(rubOf(rid)), n: 18, dist: 5 }); haptic('success'); sfx('done');
  const chest = sub && $('#rubBody .bib-chest.ready');
  if (chest) setTimeout(() => { burst(chest.querySelector('.bib-ic'), { color: '#ffc83d', n: 20, dist: 5.5, stars: .5 }); haptic([10, 40, 14, 40, 22]); sfx('up'); }, 520);
}
/* La carte du haut, dans l'ordre : un coffre à ouvrir, un quiz à passer, sinon la prochaine fiche à lire (d'abord dans la
   rubrique la plus avancée). Une fois tout fini, une fiche à relire, différente chaque jour. */
function dayPick() {
  const R = T.RUBRIQUES;
  const ch = R.find(r => rubFull(r) && !S.rubChest[r.id]); if (ch) return { k: 'chest', r: ch };
  const q = R.find(r => readIn(r) === r.tips.length && !quizPassed(r.id)); if (q) return { k: 'quiz', r: q };
  const r = R.filter(x => readIn(x) < x.tips.length).sort((a, b) => readIn(b) - readIn(a))[0];
  if (r) return { k: 'tip', r, t: r.tips.find(t => !S.read[t.id]) };
  const t = T.ALL[Math.floor(Date.parse(today()) / 864e5) % T.ALL.length];
  return { k: 'again', r: rubOf(t.r), t };
}
function dayHTML() {
  const d = dayPick(), { r, t } = d, readToday = Object.values(S.read).includes(today());
  const [small, title, go, attr] = d.k === 'chest' ? ['rubrique terminée', 'ton coffre t’attend', 'ouvrir', `data-chest="${r.id}"`]
    : d.k === 'quiz' ? [`${r.name} · quiz`, 'prêt pour le quiz ?', 'commencer', `data-quiz="${r.id}"`]
    : [`${d.k === 'again' ? 'à relire' : readToday ? 'encore une ?' : 'fiche du jour'} · ${t.min} min`, t.t, d.k === 'again' ? 'relire' : 'lire', `data-tip="${t.id}"`];
  return `<button class="bib-day" style="--c:${rubColor(r)}" ${attr}>
      <span class="bib-day-txt"><small>${esc(small)}</small><b>${esc(title)}</b><span class="bib-go">${go}${ico('ChevronRight')}</span></span>
      <span class="bib-day-art" aria-hidden="true">${d.k === 'chest' ? chestArt('commun', {}) : mascotSvg(d.k === 'quiz' ? 'wink' : 'happy')}</span></button>`;
}
function renderTips() {
  const body = $('#tipsBody');
  if (!T) { body.innerHTML = ''; return; }
  const total = T.ALL.length, lus = T.ALL.filter(t => S.read[t.id]).length;
  body.innerHTML = `
    <header class="shop-head"><h1>rubriques</h1><span class="purse bib-count" aria-label="${lus} fiches lues sur ${total}">${ico('Rubrique')}<b>${lus}<small>/${total}</small></b></span></header>
    ${dayHTML()}
    <div class="bib-grid">${T.RUBRIQUES.map(r => {
      const n = readIn(r), done = rubFull(r) && S.rubChest[r.id], call = rubFull(r) && !done ? 'coffre' : n === r.tips.length && !done ? 'quiz' : '';
      return `<button class="bib-tile ${done ? 'done' : ''}" data-rub="${r.id}" style="--c:${rubColor(r)}" aria-label="${esc(r.name)}, ${n} ${plural(n, 'fiche lue', 'fiches lues')} sur ${r.tips.length}${done ? ', terminée' : call ? `, ${call} à ouvrir` : ''}">
        <span class="bib-tile-top"><span class="bib-ic">${ico(r.ico || 'Star')}</span>${done ? `<span class="bib-ok">${ico('Check')}</span>` : call ? `<span class="bib-call">${call}</span>` : ''}</span>
        <b>${esc(r.name)}</b>${rubBar(r)}</button>`;
    }).join('')}</div>`;
  if (rubOpen) renderRub();
}
// La page d'une rubrique : son en-tête en couleur, ses fiches, son quiz et son coffre.
function renderRub() {
  const r = rubOf(rubOpen); if (!r) return;
  const n = readIn(r), all = r.tips.length, qOk = quizPassed(r.id), qLk = quizLocked(r), opened = !!S.rubChest[r.id], ready = rubFull(r) && !opened;
  const left = all - n, nq = r.quiz ? r.quiz.length : 0, best = S.quiz[r.id] || 0;
  const row = (cls, attr, ic, title, meta, end) => `<button class="bib-row ${cls}" ${attr}><span class="bib-ic">${ic}</span><span class="bib-txt"><b>${title}</b><small>${meta}</small></span><span class="bib-end" aria-hidden="true">${end}</span></button>`;
  $('#rubBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button><span class="pg-count">${n}/${all} ${plural(n, 'lue', 'lues')}</span></nav>
    <div class="bib" style="--c:${rubColor(r)}">
      <header class="bib-head"><h1 class="sub-t">${esc(r.name)}</h1><p>${esc(r.desc)}</p>${rubBar(r)}</header>
      <div class="bib-list bib-tips">${r.tips.map((t, k) => {
        const read = !!S.read[t.id];
        return row(read ? 'read' : '', `data-tip="${t.id}" data-step="${t.id}"`, read ? ico('Check') : `<em>${k + 1}</em>`, esc(t.t), read ? 'lue' : `${t.min} min · +${XP_TIP * boostX()} xp`, ico('ChevronRight'));
      }).join('')}</div>
      <div class="bib-list bib-win">
        ${nq ? row(`bib-quiz ${qOk ? 'read' : qLk ? 'locked' : ''}`, `data-quiz="${r.id}" data-step="quiz:${r.id}"`, ico(qOk ? 'Check' : 'HelpCircle'), 'le quiz',
          qLk ? `encore ${left} ${plural(left, 'fiche', 'fiches')} à lire` : qOk ? `réussi · ${best}/${nq}` : `${nq} questions · jusqu’à +${XP_QUIZ * nq * boostX()} xp`, ico(qLk ? 'Lock' : 'ChevronRight')) : ''}
        ${row(`bib-chest ${opened ? 'opened' : ready ? 'ready' : 'locked'}`, `data-chest="${r.id}"`, chestArt('commun', { open: opened }), 'le coffre',
          opened ? 'déjà ouvert' : ready ? 'il est à toi' : 'réussis le quiz pour l’ouvrir', ready ? '<span class="cc-go">ouvrir</span>' : ico(opened ? 'Check' : 'Lock'))}
      </div>
    </div>`;
}
function openRub(id) {
  rubOpen = id; renderRub(); haptic('light'); sfx('node');
  openSub('rubPage');
}
// Quitter une fiche ouverte depuis sa rubrique : on revient à la rubrique, là où on l'avait laissée.
function backToRub() {
  const top = $('#rubPage').scrollTop;
  renderRub(); openSub('rubPage'); $('#rubPage').scrollTop = top;
  if (ptJust) setTimeout(celebrateJust, 420);
}
function tapQuiz(rid) {
  const r = rubOf(rid); if (!r) return;
  if (quizLocked(r)) { sfx('locked'); nope('lis d’abord les fiches de la rubrique'); return; }
  openQuiz(rid);
}
// Coffre d'une rubrique finie (fiches lues, quiz réussi) : il rejoint les coffres et s'ouvre tout de suite.
function tapRubChest(rid) {
  const r = rubOf(rid); if (!r) return;
  if (S.rubChest[rid]) { haptic('tick'); toast('tu as déjà ouvert ce coffre'); return; }
  if (!rubFull(r)) { sfx('locked'); nope(readIn(r) < r.tips.length ? 'lis les fiches, puis réussis le quiz' : 'réussis d’abord le quiz'); return; }
  if (!giveChest()) { toast('tu as déjà trop de coffres en attente · ouvre-les d’abord'); return; }
  S.rubChest[rid] = 1; save(); renderTips(); renderChest();
  haptic('success'); openChest();
}

/* ---- Quiz d'une rubrique : plein écran. Une question à la fois (réponses mélangées) : on choisit, on vérifie, une
   bande en bas dit si c'est juste et pourquoi, puis « continuer ». À la fin : le score, l'xp (à la 1re réussite :
   5 xp par bonne réponse) et « recommencer » si le quiz est raté. */
let qz = null;
function openQuiz(rid) {
  const r = T.RUBRIQUES.find(x => x.id === rid); if (!r || !r.quiz) return;
  if (quizLocked(r)) return;
  const mix = a => a.map(v => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  qz = { r, qs: r.quiz.map(q => ({ q: q.q, why: q.why, good: q.a[0], a: mix(q.a) })), i: 0, pick: null, checked: false, right: 0, res: [] };
  renderQuiz();
  const dlg = $('#dlgQuiz'); if (!dlg.open) dlg.showModal();
  haptic('light'); sfx('quiz');
}
function renderQuiz() {
  if (!qz) return;
  const { r } = qz, body = $('#quizBody'), n = qz.qs.length;
  body.style.setProperty('--c', rubColor(r));
  if (qz.i >= n) return renderQuizEnd();
  const q = qz.qs[qz.i], ok = qz.checked && qz.pick === q.good;
  body.innerHTML = `
    <header class="qz-top"><button class="qz-x" id="qzX" aria-label="Quitter le quiz">${ico('Cross')}</button>
      <div class="qz-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${qz.i + (qz.checked ? 1 : 0)}"><i style="width:${((qz.i + (qz.checked ? 1 : 0)) / n * 100).toFixed(1)}%"></i></div></header>
    <div class="qz-main">
      <p class="qz-k">question ${qz.i + 1}/${n} · ${esc(r.name)}</p>
      <h2 class="qz-q">${esc(q.q)}</h2>
      <div class="qz-ans">${q.a.map((a, k) => {
        const st = !qz.checked ? (qz.pick === a ? 'pick' : '') : a === q.good ? 'right' : qz.pick === a ? 'wrong' : 'off';
        return `<button class="qz-a ${st}" data-ans="${k}" ${qz.checked ? 'disabled' : ''}><span class="qz-l">${'abc'[k]}</span><span>${esc(a)}</span></button>`;
      }).join('')}</div>
    </div>
    <footer class="qz-foot ${qz.checked ? (ok ? 'ok' : 'ko') : ''}">
      ${qz.checked ? `<div class="qz-fb"><b>${ico(ok ? 'Check' : 'Cross')}${ok ? 'bien joué !' : 'pas tout à fait'}</b>
        ${ok ? '' : `<p class="qz-good">bonne réponse : ${esc(q.good)}</p>`}<p>${esc(q.why)}</p></div>` : ''}
      <button class="qz-go" id="qzGo" ${!qz.checked && qz.pick === null ? 'disabled' : ''}>${qz.checked ? 'continuer' : 'vérifier'}</button>
    </footer>`;
  if (qz.checked && !calm.matches) body.querySelector('.qz-fb').classList.add('in');
}
function renderQuizEnd() {
  const { r } = qz, n = qz.qs.length, sc = qz.right, pass = sc >= QUIZ_PASS;
  if (pass) setTimeout(() => { const m = $('#quizBody .qz-mz'); if (m) burst(m, { color: rubColor(r), n: 22, dist: 7, stars: .5 }); }, 350);
  $('#quizBody').innerHTML = `${pass ? confettiHTML(sc === n ? 46 : 26, 'now') : ''}
    <div class="qz-end ${pass ? 'pass' : 'fail'}">
      <div class="qz-mz" aria-hidden="true">${mascotSvg(pass ? 'happy' : 'wow')}</div>
      <h2>${sc === n ? 'sans faute !' : pass ? 'quiz réussi !' : 'presque !'}</h2>
      <p class="qz-score"><b>${sc}</b>/${n} bonnes réponses</p>
      <div class="qz-dots">${qz.res.map(v => `<i class="${v ? 'ok' : 'ko'}">${ico(v ? 'Check' : 'Cross')}</i>`).join('')}</div>
      ${qz.xp ? `<p class="qz-xp">+${qz.xp} xp</p>` : ''}
      <p class="qz-msg">${pass ? (qz.firstPass ? 'le coffre de la rubrique t’attend.' : `tu connais bien « ${esc(r.name)} ».`) : `il faut ${QUIZ_PASS} bonnes réponses sur ${n}. relis les fiches si besoin, puis retente ta chance.`}</p>
    </div>
    <footer class="qz-foot qz-end-foot">
      ${pass ? '' : `<button class="qz-go qz-again" id="qzAgain">recommencer</button>`}
      <button class="qz-go ${pass ? '' : 'soft'}" id="qzDone">${pass ? 'continuer' : 'retour'}</button>
    </footer>`;
}
// Fin du quiz : meilleur score gardé ; la 1re réussite rapporte l'xp des bonnes réponses.
function finishQuiz() {
  const rid = qz.r.id, was = quizPassed(rid), sc = qz.right;
  S.quiz[rid] = Math.max(S.quiz[rid] || 0, sc);
  qz.firstPass = !was && quizPassed(rid);
  if (qz.firstPass) ptJust = 'quiz:' + rid;
  qz.xp = 0;
  if (qz.firstPass) {
    const before = rankIndex(S.xp), n = sc * XP_QUIZ * boostX();
    S.xp += n; S.xpLog[today()] = (S.xpLog[today()] || 0) + n; qz.xp = n; rankXp(sc * XP_QUIZ);
    const after = rankIndex(S.xp);
    if (after > before) qz.rankUp = [after, before];
  }
  save(); renderProfile(); renderTips();
  haptic(sc === qz.qs.length ? 'party' : sc >= QUIZ_PASS ? 'success' : 'nope'); sfx(sc === qz.qs.length ? 'perfect' : sc >= QUIZ_PASS ? 'win' : 'fail');
  if (qz.firstPass) achv(900);
}
function bindQuiz() {
  const dlg = $('#dlgQuiz');
  $('#quizBody').addEventListener('click', e => {
    if (!qz) return;
    const a = e.target.closest('[data-ans]');
    if (a && !qz.checked) { qz.pick = qz.qs[qz.i].a[+a.dataset.ans]; haptic('tick'); sfx('pick'); renderQuiz(); return; }
    if (e.target.closest('#qzX, #qzDone')) { sfx('tab'); dlg.close(); return; }
    if (e.target.closest('#qzAgain')) { openQuiz(qz.r.id); return; }
    if (e.target.closest('#qzGo')) {
      const q = qz.qs[qz.i];
      if (!qz.checked) {
        if (qz.pick === null) return;
        qz.checked = true; const ok = qz.pick === q.good; qz.res.push(ok); if (ok) qz.right++;
        if (ok) { haptic('success'); sfx('right'); } else { haptic('nope'); sfx('wrong'); }
        renderQuiz();
        const card = $('#quizBody .qz-a.right');
        if (ok && card) burst(card, { color: '#4fe0a0', n: 16, dist: 5, stars: .45 });
        if (ok) { const bar = $('#quizBody .qz-bar'); if (bar) { bar.classList.remove('glow'); void bar.offsetWidth; bar.classList.add('glow'); } }
      } else {
        qz.i++; qz.pick = null; qz.checked = false; if (qz.i < qz.qs.length) { haptic('tick'); sfx('next'); }
        if (qz.i >= qz.qs.length) finishQuiz();
        renderQuiz();
      }
    }
  });
  dlg.addEventListener('close', () => {
    const ru = qz && qz.rankUp; qz = null; renderTips();
    if (ru) setTimeout(() => showRankUp(ru[0], ru[1]), 400);
    else if (ptJust) setTimeout(celebrateJust, 380);
  });
}

// Pages pleines (fiche, succès, boutique) : elles s'ouvrent par-dessus l'onglet en cours,
// et le bouton « retour » d'Android (ou Échap) les referme.
let sub = null, pendingTab = null;
let distOn = false, distPop = false;   // fiche d'une distinction ouverte par-dessus les succès ; distPop : retour déjà traité
function openSub(id) {
  const pg = $('#' + id);
  if (sub !== id) {
    if (sub) $('#' + sub).classList.remove('open'); else history.pushState({ tab, sub: 1 }, '');
    sub = id; pg.classList.add('open');
  }
  pg.scrollTop = 0;
}
function closeSub(fromHistory) {
  if (!sub) return;
  if (sub === 'tipPage' && rubOpen && !fromHistory) { backToRub(); return; }
  const was = sub; rubOpen = null;
  $('#' + sub).classList.remove('open'); sub = null;
  if (was === 'tipPage' && ptJust) setTimeout(celebrateJust, 420);
  if (!fromHistory) history.back();
}
function openTip(id) {
  const t = T.byId(id); if (!t) return;
  tipOpen = id;
  const first = !S.read[id];
  if (first) {
    S.read[id] = today(); ptJust = id;
    const before = rankIndex(S.xp), n = XP_TIP * boostX();       // la 1re lecture rapporte de l'xp
    S.xp += n; S.xpLog[today()] = (S.xpLog[today()] || 0) + n; rankXp(XP_TIP);
    save(); renderProfile();
    toast(`+${n} xp · fiche lue`); sfx('xp');
    const after = rankIndex(S.xp);
    if (after > before) setTimeout(() => showRankUp(after, before), 900);
  }
  renderTip();
  sfx('page');
  openSub('tipPage');
  renderTips();
  if (first) achv(900);
}
function renderTip() {
  const t = T.byId(tipOpen), r = T.RUBRIQUES.find(x => x.id === t.r);
  const i = r.tips.findIndex(x => x.id === t.id), nt = r.tips[i + 1] || null;   // byId renvoie une copie : comparer les id
  // La suite : la fiche d'après, sinon une fiche sautée plus haut, sinon le quiz s'il reste à faire.
  const next = nt || r.tips.find(x => !S.read[x.id]) || null, quiz = !next && r.quiz && !quizPassed(r.id);
  const has = t.task && S.tasks.some(x => x.title.toLowerCase() === t.task.title.toLowerCase());
  const freq = t.task ? { once: 'une fois', daily: 'chaque jour', weekly: 'chaque semaine', monthly: 'chaque mois' }[t.task.freq || 'once'] : '';
  $('#tipBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" id="tipClose">${ico('ChevronLeft')}retour</button><span class="pg-count">${i + 1}/${r.tips.length}</span></nav>
    <article class="art">
      <h1 class="art-t">${esc(t.t)}</h1>
      ${t.p.map((x, k) => `<p class="art-p${k ? '' : ' lead'}">${esc(x)}</p>`).join('')}
      <section class="art-try">
        <h2>${ico('Sparkles')}à essayer</h2>
        <p>${esc(t.try)}</p>
        ${t.task ? `<p class="art-task">« ${esc(t.task.title)} » · ${freq}</p>
          <button class="pill soft wide" id="tipAdd" ${has ? 'disabled' : ''}>${ico(has ? 'Check' : 'Add')}${has ? 'déjà dans tes tâches' : 'ajouter à mes tâches'}</button>` : ''}
      </section>
    </article>
    <footer class="art-foot">
      ${next ? `<button class="pill solid wide" id="tipNext" data-next="${next.id}"><span>fiche suivante</span>${ico('ChevronRight')}</button>
        <p class="art-next">${esc(next.t)}</p>`
      : quiz ? `<button class="pill solid wide" id="tipQuiz"><span>faire le quiz</span>${ico('ChevronRight')}</button>
        <p class="art-next">tu as lu toute la rubrique</p>`
      : `<button class="pill soft wide" id="tipDone">${ico('Check')}terminer</button>`}
    </footer>`;
}

function tryTip() {
  const t = T.byId(tipOpen); if (!t || !t.task) return;
  if (S.tasks.some(x => x.title.toLowerCase() === t.task.title.toLowerCase())) return;
  S.stats.tried++;
  draft = { ...newDraft(), freq: t.task.freq || 'once', cat: t.task.cat || null };
  setTab('home');
  addTask(t.task.title);
  haptic('success');
}

function bindTips() {
  const go = e => {
    const on = k => { const el = e.target.closest(`[data-${k}]`); return el && el.dataset[k]; };
    const rub = on('rub'), tip = on('tip'), qz = on('quiz'), chest = on('chest');
    if (rub) openRub(rub); else if (tip) openTip(tip); else if (qz) tapQuiz(qz); else if (chest) tapRubChest(chest);
  };
  $('#tipsBody').addEventListener('click', go); $('#rubBody').addEventListener('click', go);
  $('#tipBody').addEventListener('click', e => {
    const nx = e.target.closest('#tipNext');
    if (nx) openTip(nx.dataset.next);                     // data-next (pas data-tip) : rien d'autre ne l'intercepte
    else if (e.target.closest('#tipQuiz')) { const rid = T.byId(tipOpen).r; closeSub(); tapQuiz(rid); }
    else if (e.target.closest('#tipClose, #tipDone')) closeSub();
    else if (e.target.closest('#tipAdd')) tryTip();
  });
}

/* ============================== Dialogues ============================== */
// Toucher le fond ferme la fenêtre… sauf juste après son ouverture : sur téléphone, le « clic » du toucher qui
// l'a ouverte (cocher une tâche, par ex.) arrive après coup et tomberait sur le fond (popup série refermée aussitôt).
function wireDialog(dlg) {
  let openedAt = 0;
  new MutationObserver(() => { if (dlg.open) openedAt = performance.now(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  dlg.addEventListener('click', e => { if (e.target === dlg && performance.now() - openedAt > 600) dlg.close(); });
}

// ---- Profil
let pd = { avatar: '', banner: '', bannerColor: '' };

// L'aperçu de la fenêtre profil se met à jour en direct (images, initiale, pseudo, compteurs).
function paintPick() {
  const b = $('#pickBanner'), a = $('#pickAvatar'), name = $('#fName').value.trim(), goal = $('#fGoal').value;
  paintBanner(b, pd.banner, pd.bannerColor); b.classList.toggle('has', !!(pd.banner || pd.bannerColor));
  $('#bannerEmpty').innerHTML = pd.banner || pd.bannerColor ? '' : `${ico('Camera')}personnaliser`;
  $('#bannerChip').innerHTML = pd.banner || pd.bannerColor ? ico('Camera') : '';
  $('#bannerImg').innerHTML = `${ico('Camera')}${pd.banner ? 'recadrer l’image' : 'choisir une image'}`;
  const cur = pd.banner ? 'img' : pd.bannerColor || '';
  $('#bannerColors').innerHTML = `
    <button type="button" class="sw sw-none ${cur === '' ? 'on' : ''}" data-color="" aria-label="Fond par défaut"></button>
    ${BANNER_COLORS.map(c => `<button type="button" class="sw ${cur === c ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Couleur ${c}"></button>`).join('')}
    <label class="sw sw-custom ${cur && cur !== 'img' && !BANNER_COLORS.includes(cur) ? 'on' : ''}" style="${cur && cur !== 'img' && !BANNER_COLORS.includes(cur) ? `--c:${cur}` : ''}" aria-label="Autre couleur"><input type="color" id="bannerPick" value="${cur && cur !== 'img' ? cur : '#3b5ba5'}"></label>`;
  a.style.backgroundImage = pd.avatar ? `url("${pd.avatar}")` : ''; a.classList.toggle('has', !!pd.avatar);
  $('#pickInitial').textContent = pd.avatar ? '' : (name || 'V').charAt(0).toUpperCase();
  $('#avatarBadge').innerHTML = ico('Camera');
  $('#fNameN').textContent = `${$('#fName').value.length}/24`;
  $('#fGoalN').textContent = `${goal.length}/120`;
  $('#fBioN').textContent = `${$('#fBio').value.length}/${BIO_MAX}`;
}
function bannerMenu(open) {
  const m = $('#bannerMenu');
  m.classList.toggle('open', open); m.inert = !open;
  $('#pickBanner').classList.toggle('editing', open);
  $('#pickBanner').setAttribute('aria-expanded', open);
}
function openProfile(first = false, focus = null) {
  pd = { avatar: S.profile.avatar, banner: S.profile.banner, bannerColor: S.profile.bannerColor };
  $('#profileTitle').textContent = first ? 'bienvenue sur bearing' : 'ton profil';
  $('#profileSub').hidden = !first;
  bannerMenu(false);
  $('#profileSub').textContent = 'un pseudo, une photo, un cap.';
  $('#saveProfile').textContent = first ? 'commencer' : 'enregistrer';
  $('#fName').value = S.profile.name === 'Voyageur' ? '' : S.profile.name; $('#fGoal').value = S.profile.goal; $('#fBio').value = S.profile.bio || '';
  paintPick();
  $('#dlgProfile').showModal();
  if (focus) setTimeout(() => $(focus).focus(), 60);
}

// Réduction de qualité : on divise par deux tant que l'image est plus de 2× trop grande (un seul drawImage
// d'une photo de 4 000 px vers 1 000 px saute des pixels et donne une image granuleuse), lissage « high » partout.
function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return [c, x]; }
function stepDown(src, scale) {
  let cur = src, w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  while (scale < .5) {
    w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2));
    const [c, x] = canvasOf(w, h); x.drawImage(cur, 0, 0, w, h);
    cur = c; scale *= 2;
  }
  return cur;
}

// Lit un fichier image et le réduit (côté le plus long ≤ max) : évite de manipuler des photos de 12 Mpx.
async function shrink(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url), k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const src = stepDown(img, k), [c, x] = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    x.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.95);
  } finally { URL.revokeObjectURL(url); }
}

/* ---- Recadrage de la photo et de la bannière : glisser pour déplacer, pincer / molette / curseur pour zoomer ---- */
// Bannière en 3:1, comme à l'affichage (.p-banner), et assez grande pour un écran « retina » ×3 de tablette.
const IMG_OUT = { avatar: [384, 384], banner: [1500, 500] };
const ZOOM_MAX = 5;
// Bannière : au départ l'image est montrée en entier (pas rognée) ; les bords vides sont remplis par une copie floutée.
const zMinOf = (key, img, W, H) => key === 'banner' ? Math.min(1, Math.min(W / img.naturalWidth, H / img.naturalHeight) / Math.max(W / img.naturalWidth, H / img.naturalHeight)) : 1;
const orig = { avatar: '', banner: '' };       // image d'origine (session en cours) : on peut recadrer sans perte
let crop = null;

function loadImg(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

async function openCrop(key, url, existing = false) {
  let img;
  try { img = await loadImg(url); } catch { nope('image illisible, essaie un autre fichier'); return; }
  const [W, H] = IMG_OUT[key];
  const zMin = zMinOf(key, img, W, H);
  crop = { key, url, img, W, H, zMin, z: zMin, x: 0, y: 0 };
  $('#cropOther').innerHTML = `${ico('Camera')}autre image`;
  $('#cropRemove').innerHTML = `${ico('Trash')}retirer`;
  $('#cropRemove').hidden = !existing;                // une image toute neuve : « annuler » suffit
  $('#cropTitle').textContent = key === 'avatar' ? 'recadre ta photo' : 'recadre ta bannière';
  const fr = $('#cropFrame');
  fr.className = 'crop-frame crop-' + key;
  fr.style.aspectRatio = `${W} / ${H}`;
  $('#cropImg').src = url; $('#cropBg').src = key === 'banner' ? url : '';
  $('#cropZoom').min = zMin; $('#cropZoom').value = zMin;
  const d = $('#dlgCrop'); if (!d.open) d.showModal();
  requestAnimationFrame(paintCrop);
}

// Géométrie : l'image couvre toujours le cadre ; x, y = décalage de son centre en fractions de la taille du cadre.
function cropGeom() {
  const fr = $('#cropFrame').getBoundingClientRect(), { img, z } = crop;
  const k = Math.max(fr.width / img.naturalWidth, fr.height / img.naturalHeight) * z;
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  const mx = Math.abs(w - fr.width) / 2 / fr.width, my = Math.abs(h - fr.height) / 2 / fr.height;   // plus petite que le cadre : on la déplace dedans
  crop.x = clamp(crop.x, -mx, mx); crop.y = clamp(crop.y, -my, my);
  return { fw: fr.width, fh: fr.height, w, h };
}
function paintCrop() {
  if (!crop) return;
  const g = cropGeom(), el = $('#cropImg');
  el.style.width = g.w + 'px'; el.style.height = g.h + 'px';
  el.style.transform = `translate(${(g.fw - g.w) / 2 + crop.x * g.fw}px, ${(g.fh - g.h) / 2 + crop.y * g.fh}px)`;
}
function zoomCrop(z) { crop.z = clamp(z, crop.zMin, ZOOM_MAX); $('#cropZoom').value = crop.z; paintCrop(); }

// Fond flou : l'image couvre le cadre, floutée et assombrie pour que l'image nette ressorte. Sans ctx.filter,
// on la réduit en vignette puis on l'agrandit par paliers ×2 (flou doux).
let canFilter = null;   // ctx.filter fonctionne-t-il vraiment ? (absent ou sans effet sur d'anciens Safari)
function blurFill(ctx, img, W, H) {
  if (canFilter === null) {
    const [, x] = canvasOf(3, 1); x.filter = 'blur(1px)'; x.fillStyle = '#fff'; x.fillRect(1, 0, 1, 1);
    canFilter = x.getImageData(0, 0, 1, 1).data[3] > 0;
  }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (canFilter) {
    const k = Math.max(W / nw, H / nh) * 1.15, src = stepDown(img, k);
    ctx.filter = `blur(${Math.round(W / 40)}px) brightness(.8)`;
    ctx.drawImage(src, (W - nw * k) / 2, (H - nh * k) / 2, nw * k, nh * k);
    ctx.filter = 'none';
    return;
  }
  const tw = 64, th = Math.max(1, Math.round(tw * H / W)), [t, tx] = canvasOf(tw, th);
  const k = Math.max(tw / nw, th / nh) * 1.1;
  tx.drawImage(stepDown(img, k), (tw - nw * k) / 2, (th - nh * k) / 2, nw * k, nh * k);
  let cur = t, w = tw, h = th;
  while (w * 2 < W) { w *= 2; h *= 2; const [c, x] = canvasOf(w, h); x.drawImage(cur, 0, 0, w, h); cur = c; }
  ctx.drawImage(cur, 0, 0, W, H);
  ctx.fillStyle = 'rgba(0, 0, 0, .2)'; ctx.fillRect(0, 0, W, H);
}

function cropResult(q = 0.92) {
  const { img, W, H } = crop, g = cropGeom(), s = W / g.fw;
  const [c, ctx] = canvasOf(W, H);
  if (crop.key === 'banner') blurFill(ctx, img, W, H); else { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, W, H); }
  const dw = g.w * s, dh = g.h * s, src = stepDown(img, dw / img.naturalWidth);
  ctx.drawImage(src, ((g.fw - g.w) / 2 + crop.x * g.fw) * s, ((g.fh - g.h) / 2 + crop.y * g.fh) * s, dw, dh);
  return c.toDataURL('image/jpeg', q);
}

function bindCrop() {
  const fr = $('#cropFrame'), pts = new Map();
  let last = null;                               // { x, y, dist } du geste précédent
  const gesture = () => {
    const p = [...pts.values()];
    const x = p.reduce((a, q) => a + q.x, 0) / p.length, y = p.reduce((a, q) => a + q.y, 0) / p.length;
    return { x, y, dist: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, n: p.length };
  };
  fr.addEventListener('pointerdown', e => { fr.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = gesture(); });
  fr.addEventListener('pointermove', e => {
    if (!crop || !pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture(), r = fr.getBoundingClientRect();
    if (last && last.n === g.n) {
      crop.x += (g.x - last.x) / r.width; crop.y += (g.y - last.y) / r.height;
      if (g.dist && last.dist) crop.z = clamp(crop.z * g.dist / last.dist, crop.zMin, ZOOM_MAX);
      $('#cropZoom').value = crop.z; paintCrop();
    }
    last = g;
  });
  const up = e => { pts.delete(e.pointerId); last = pts.size ? gesture() : null; };
  fr.addEventListener('pointerup', up); fr.addEventListener('pointercancel', up);
  fr.addEventListener('wheel', e => { if (!crop) return; e.preventDefault(); zoomCrop(crop.z * Math.exp(-e.deltaY / 400)); }, { passive: false });
  fr.addEventListener('dblclick', () => crop && zoomCrop(crop.z > crop.zMin + .01 ? crop.zMin : Math.max(1, crop.zMin * 2)));
  $('#cropZoom').addEventListener('input', e => crop && zoomCrop(+e.target.value));
  window.addEventListener('resize', () => { if ($('#dlgCrop').open) paintCrop(); });
  $('#cropOther').onclick = () => crop && $(crop.key === 'avatar' ? '#fileAvatar' : '#fileBanner').click();
  $('#cropCancel').onclick = () => $('#dlgCrop').close();
  $('#cropRemove').onclick = () => {
    if (!crop) return;
    pd[crop.key] = ''; orig[crop.key] = '';
    paintPick(); haptic('tick'); $('#dlgCrop').close();
  };
  $('#cropOk').onclick = () => {
    if (!crop) return;
    pd[crop.key] = cropResult(); orig[crop.key] = crop.url;
    if (crop.key === 'banner') bannerMenu(false);
    paintPick(); haptic('success'); $('#dlgCrop').close();
  };
  $('#dlgCrop').addEventListener('close', () => { crop = null; pts.clear(); });
}

function bindProfile() {
  // Pas encore d'image → on en choisit une ; sinon on la recadre (bouton « autre image » pour la changer).
  $('#pickAvatar').onclick = () => pd.avatar ? openCrop('avatar', orig.avatar || pd.avatar, true) : $('#fileAvatar').click();
  // Toucher la bannière ouvre (ou referme) son menu : couleurs + image.
  $('#pickBanner').onclick = () => bannerMenu(!$('#bannerMenu').classList.contains('open'));
  $('#bannerImg').onclick = () => pd.banner ? openCrop('banner', orig.banner || pd.banner, true) : $('#fileBanner').click();
  const pick = (input, key) => input.addEventListener('change', async () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    // On garde une copie réduite (3 000 px max pour la bannière) de l'original pour pouvoir recadrer à nouveau sans perte.
    try { openCrop(key, await shrink(f, key === 'banner' ? 3000 : 2000)); } catch { nope('image illisible, essaie un autre fichier'); }
  });
  pick($('#fileAvatar'), 'avatar');
  pick($('#fileBanner'), 'banner');
  bindCrop();
  // Une couleur remplace l'image de bannière (on garde l'original de la session pour pouvoir la remettre).
  const setColor = c => { pd.bannerColor = hexColor(c); pd.banner = ''; paintPick(); };
  $('#bannerColors').addEventListener('click', e => { const sw = e.target.closest('button[data-color]'); if (sw) { setColor(sw.dataset.color); haptic('tick'); } });
  $('#bannerColors').addEventListener('input', e => { if (e.target.id === 'bannerPick') setColor(e.target.value); });
  $('#fName').addEventListener('input', paintPick);
  $('#fGoal').addEventListener('input', paintPick);
  $('#fBio').addEventListener('input', paintPick);
  $('#profileForm').addEventListener('submit', () => {
    S.profile = { name: $('#fName').value.trim().slice(0, 24) || 'Voyageur', bio: cleanBio($('#fBio').value), goal: $('#fGoal').value.trim().slice(0, 120), avatar: pd.avatar, banner: pd.banner, bannerColor: pd.bannerColor };
    save(); render(); achv();
  });
  $('#dlgProfile').addEventListener('close', () => {
    if (!S.profile.name) { S.profile.name = 'Voyageur'; save(); render(); }
  });
  $('#avatar').onclick = $('#name').onclick = () => openProfile(!S.profile.name);
  // La photo en haut de l'écran principal ouvre le profil (pendant le tuto, ou sans pseudo : la fiche à remplir).
  $('#me').onclick = () => { if (!S.profile.name || wide.matches) openProfile(!S.profile.name); else { setTab('panel'); haptic('tick'); } };
  $('#pSettings').onclick = () => { setTab('settings'); haptic('tick'); };
  $('#pClose').onclick = () => { setTab('home'); haptic('tick'); };
  $('#homeStreak').onclick = openStreakPage;
  $('#homeCoins').onclick = openShop;
}

// ---- Modification d'une tâche : titre, répétition, jour, heure, catégorie, étapes
let editing = null;
// En pleine page, avec sa propre entrée d'historique : le geste retour d'Android la referme.
let taskHist = false, taskPop = false;
function openTask(id) {
  const d = $('#dlgTask');
  if (editing !== id) { $('#taskBody').innerHTML = ''; taskTab = 'subs'; }   // nouvelle tâche : on repart des étapes
  editing = id; remAdd.tw = false;
  if (!d.open) { d.showModal(); d.scrollTop = 0; if (!taskHist) { taskHist = true; history.pushState({ tab, task: 1 }, ''); } }
  renderTaskDlg();                                        // après l'ouverture : les positions sont mesurables
}

function renderTaskDlg(focusSub) {
  const t = task(editing);
  if (!t) { $('#dlgTask').close(); return; }
  if (focusSub) taskTab = 'subs';
  const prevCat = catScroll($('#taskBody')), tb = taskTab;
  $('#taskBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" id="tBack">${ico('ChevronLeft')}retour</button></nav>
    <h1 class="sub-t">modifier la tâche</h1>
    <label class="field"><span>tâche</span><input id="tTitle" value="${esc(t.title)}" maxlength="120"></label>
    <div class="meta t-info" id="tInfo" hidden></div>
    <button class="pill soft fc-open" id="tFocus">${ico('Clock')}${fc && fc.id === t.id ? 'voir le minuteur' : 'se concentrer dessus'}</button>
    <div class="opt-card">${tabBar(TASK_TABS, tb)}
    ${pane('subs', tb, `${t.subs.length ? `<div class="sub-edit">${t.subs.map(s => `<div class="sub-line"><span>${esc(s.title)}</span><button data-rm="${esc(s.id)}" aria-label="Retirer">${ico('Cross')}</button></div>`).join('')}</div>` : ''}
      <form id="subForm"><input class="inp" id="subInput" maxlength="100" placeholder="ajouter une étape…" autocomplete="off" enterkeyhint="done" style="width:100%"></form>`)}
    ${pane('note', tb, `<textarea class="inp t-note" id="tNote" maxlength="${NOTE_MAX}" rows="6" placeholder="détails, adresse, idées…" aria-label="Note">\n${esc(t.note || '')}</textarea>`)}
    ${pane('when', tb, `<div class="t-when" id="tWhen">${whenHtml(t)}</div>`)}
    ${pane('qty', tb, `<div class="t-when" id="tQty">${qtyRows(t.qty ? t.qty.n : 1, t.qty ? t.qty.u : '', 'tq')}</div>`)}
    ${pane('link', tb, `<div class="opt-line" id="tLinkRow">${linkRow(t)}</div>`)}
    ${pane('cat', tb, catPicker(t.cat, false))}</div>
    <div class="row-end"><button class="ghost danger hold-btn" id="tDelete" data-hold="2500" data-hold-hint="maintiens appuyé pour supprimer la tâche">${ico('Trash')}supprimer la tâche</button><button class="primary" id="tOk">ok</button></div>`;
  placeCat($('#taskBody'), prevCat);
  markTaskTabs();
  if (focusSub) $('#subInput').focus();
}

// Répétition, jour et heure d'une tâche existante. Tout s'applique tout de suite, comme la catégorie.
function nextOn(t) {
  let d = today(), k = 0;
  while (!occursOn(t, d) && k++ < 400) d = addDays(d, 1);
  return k > 400 ? '' : d;
}
function whenHtml(t) {
  const td = today(), nx = nextOn(t);
  const lbl = !nx ? '' : nx === td ? 'aujourd’hui' : nx === addDays(td, 1) ? 'demain' : 'le ' + fmtDay(nx);
  const note = t.freq === 'once' && t.date < td ? `prévue le ${fmtDay(t.date)}, déjà passée`
    : lbl ? (t.freq === 'once' ? `prévue ${lbl}` : `prochaine fois : ${lbl}`) : '';
  const post = t.post ? `<p class="when-next when-post">${ico('ArrowRight')}${postTxt(t)} · prévue au départ le ${fmtDay(t.post.from)}</p>` : '';
  const rec = bestTaskRun(t), cur = taskRun(t);
  const run = rec > 1 ? `<p class="when-next when-run">${ico('Flame')}${cur ? `tenue ${cur} ${runUnit(t, cur)}` : 'à reprendre'} · record : ${rec} ${runUnit(t, rec)}</p>` : '';
  // Lien direct vers Google Agenda, tâche déjà remplie : sans compte. Inutile si l'agenda est connecté.
  const g = self.BearingCal && !(LK && LK.gcal && LK.gcal.on) && (t.freq !== 'once' || t.date >= td) ? BearingCal.googleLink(t, zone() || 'Europe/Paris', td) : '';
  const cal = g ? `<a class="link-open when-cal" href="${esc(g)}" target="_blank" rel="noopener noreferrer">${ico('Calendar')}ajouter à google agenda</a>` : '';
  return `${whenRows(t, 'tw', t.date < td ? t.date : td)}${note ? `<p class="when-next">${note}${t.time ? ` · ${t.time}` : ''}</p>` : ''}${run}${post}${cal}`;
}
function linkRow(t) {
  return `${ico('Link', 'ol-ico')}<input type="url" class="ol-in link-in" id="tLink" aria-label="Lien" value="${esc(t.link)}" placeholder="colle un lien ici" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false">
    ${t.link ? `<a class="link-open" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer">${ico('Link')}ouvrir</a>` : ''}`;
}
function renderWhen() { const t = task(editing), el = $('#tWhen'); if (t) paintWhen(el, whenHtml(t)); }

function editWhen(t, patch, el) {
  const td = today(), n = { freq: t.freq, time: t.time, date: t.date, days: [...t.days], ...patch };
  if ('date' in patch) {
    const no = msg => { nope(msg, el && el.closest('.pick') || el); if (el && el.matches('input')) el.value = t.date; };   // on remet l'ancienne date sans redessiner : l'élément secoue
    if (!isDate(n.date) || n.date === t.date) { if (el && el.matches('input')) el.value = t.date; return; }
    if (n.date < td) return no('impossible de prévoir dans le passé');
    if (t.freq === 'once' && t.done[t.date]) return no('déjà faite, elle reste à sa date');
  }
  if (patch.freq && patch.freq !== t.freq) {
    const keep = t.date <= td && (t.freq !== 'once' || t.done[t.date]);   // garder le début pour ne pas effacer l'historique
    if (n.freq === 'daily' || n.freq === 'weekly') n.date = keep ? t.date : td;
    else n.date = t.date >= td || (n.freq === 'monthly' && keep) ? t.date : td;
    n.days = n.freq === 'weekly' ? (t.days.length ? t.days : [parse(td).getDay()]) : [];
  }
  if (n.freq === 'weekly' && !n.days.length) return nope('garde au moins un jour', el);
  if (patch.freq && patch.freq !== t.freq) { t.until = ''; t.post = null; }   // nouvelle répétition choisie à la main : plus de date de fin, plus de report
  if (t.freq === 'once' && n.freq === 'once') carrySubs(t, t.date, n.date);
  t.freq = n.freq; t.time = n.time; t.date = n.date; t.days = n.freq === 'weekly' ? [...n.days].sort() : [];
  haptic('tick'); save(); render(); renderWhen(); achv();
}

// Quantité d'une tâche existante : s'applique tout de suite. Une fois = tâche simple.
function editQty(t, n, u) {
  const was = t.qty ? t.qty.n : 1;
  t.qty = { n: qtyN(n), u: str(u, 24).trim() };
  t.count = t.count || {};
  save(); render();
  if (t.qty.n !== was) { const el = $('#tQty'); if (el) el.innerHTML = qtyRows(t.qty.n, t.qty.u, 'tq'); }
  else $('#tqQtyNote').textContent = qtyNote(t.qty.n, t.qty.u);
}
function bindTaskDlg() {
  const body = $('#taskBody'), dlg = $('#dlgTask');
  body.addEventListener('submit', e => {
    e.preventDefault();
    const inp = $('#subInput'), title = inp.value.trim(), t = task(editing);
    if (!title || !t) return;
    t.subs.push({ id: uid(), title });
    save(); render(); renderTaskDlg(true); achv();
  });
  body.addEventListener('change', e => {
    const tw = task(editing);
    if (tw && e.target.id === 'tqQtyN') return editQty(tw, e.target.value, $('#tqQtyU').value);
    if (tw && e.target.id === 'tqQtyU') return editQty(tw, tw.qty ? tw.qty.n : 1, e.target.value);
    if (tw && e.target.id === 'twTime') return editWhen(tw, { time: /^\d{2}:\d{2}$/.test(e.target.value) ? e.target.value : '' });
    if (tw && e.target.id === 'twDate') return editWhen(tw, { date: e.target.value }, e.target);
    if (tw && e.target.id === 'tLink') {
      const l = cleanLink(e.target.value);
      if (l === null) { nope('ce n’est pas un lien', e.target); e.target.value = tw.link; return; }
      tw.link = l; save(); render(); $('#tLinkRow').innerHTML = linkRow(tw); return;
    }
    if (e.target.id !== 'tTitle') return;
    const t = task(editing), v = e.target.value.trim();
    if (t && v) { t.title = v; save(); render(); }
    else if (t) e.target.value = t.title;
  });
  // La note s'enregistre pendant qu'on l'écrit : rien n'est perdu si l'app se ferme.
  let noteT = 0;
  body.addEventListener('input', e => {
    const t = task(editing); if (!t || e.target.id !== 'tNote') return;
    t.note = cleanNote(e.target.value); markTaskTabs();
    clearTimeout(noteT); noteT = setTimeout(save, 400);
  });
  dlg.addEventListener('close', () => { if (noteT) { clearTimeout(noteT); noteT = 0; save(); } });
  body.addEventListener('click', () => setTimeout(markTaskTabs));         // le point des rubriques suit les réglages
  body.addEventListener('change', () => setTimeout(markTaskTabs));
  body.addEventListener('click', e => {
    const t = task(editing); if (!t) return;
    const ot = e.target.closest('[data-otab]');
    if (ot) { taskTab = ot.dataset.otab; haptic('tick'); showTab(body, taskTab); return; }
    const rm = e.target.closest('[data-rm]');
    const cb = e.target.closest('[data-cat]');
    const fq = e.target.closest('#tWhen [data-freq]'), dy = e.target.closest('#tWhen [data-day]');
    if (fq) { editWhen(t, { freq: fq.dataset.freq }, fq); return; }
    const wd = e.target.closest('#tWhen [data-when]');
    if (wd) { editWhen(t, { date: wd.dataset.when }, wd); return; }
    const qn = e.target.closest('[data-qn]');
    if (qn) { haptic('tick'); editQty(t, (t.qty ? t.qty.n : 1) + +qn.dataset.qn, $('#tqQtyU').value); return; }
    if (dy) { const k = +dy.dataset.day; editWhen(t, { days: t.days.includes(k) ? t.days.filter(x => x !== k) : [...t.days, k] }, dy); return; }
    if (e.target.closest('#tWhen [data-clear-time]')) { editWhen(t, { time: '' }); return; }
    const rq = e.target.closest('#tWhen [data-rem]');
    if (rq) { const l = remToggle(remOf(t), +rq.dataset.rem, rq); if (l) { t.rem = l; haptic('tick'); save(); renderWhen(); } return; }
    if (e.target.closest('#tWhen [data-rem-add]')) { remAdd.tw = !remAdd.tw; haptic('tick'); renderWhen(); if (remAdd.tw) $('#twRemN').select(); return; }
    if (e.target.closest('#tWhen [data-rem-ok]')) { remAddOk('tw'); return; }
    if (e.target.closest('#tWhen [data-rem-notif]')) { setNotif(true).then(renderWhen); return; }
    if (e.target.closest('#tFocus')) { const id = t.id; dlg.close(); if ($('#dlgFind').open) $('#dlgFind').close(); openFocus(id); return; }
    if (cb) { setCat(t, cb.dataset.cat); markCat(cb); haptic('tick'); save(); render(); achv(); return; }
    if (rm) { t.subs = t.subs.filter(s => s.id !== rm.dataset.rm); save(); render(); renderTaskDlg(); }
    else if (e.target.closest('#tOk, #tBack')) dlg.close();
  });
}

// ---- Rangs : une page plein écran. En haut, le badge du rang actuel et ce qu'il manque pour le suivant ; puis comment
// gagner de l'xp ; puis tous les rangs avec leur badge (ceux pas encore atteints sont éteints).
/* ============================== Recherche ==============================
   Dans toutes les tâches, passées comprises : titre, étapes, note, catégorie et lien. Sans accents ni majuscules ; tous les
   mots tapés doivent s'y trouver, dans n'importe quel ordre. */
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'");
const FIND_MAX = 60;
let findQ = '';
// Texte échappé, avec les mots trouvés surlignés (les accents du texte d'origine sont gardés).
function markHits(text, words) {
  let flat = ''; const at = [];                         // at[i] : caractère d'origine de la i-ième lettre sans accent
  const chars = [...text];
  chars.forEach((c, i) => { const p = plain(c); for (let k = 0; k < p.length; k++) at.push(i); flat += p; });
  const on = new Set();
  words.forEach(w => { for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + w.length)) for (let k = 0; k < w.length; k++) on.add(at[i + k]); });
  let out = '', open = false;
  chars.forEach((c, i) => { if (on.has(i) !== open) { out += open ? '</mark>' : '<mark>'; open = !open; } out += esc(c); });
  return out + (open ? '</mark>' : '');
}
// Bout de note autour du premier mot trouvé.
function noteBit(note, words) {
  const flat = note.replace(/\s+/g, ' ').trim(), p = plain(flat), i = Math.min(...words.map(w => p.indexOf(w)).filter(k => k >= 0));
  if (!Number.isFinite(i)) return '';
  const a = Math.max(0, i - 24);
  return (a ? '…' : '') + flat.slice(a, a + 90) + (a + 90 < flat.length ? '…' : '');
}
// Jour à montrer pour une tâche : sa date, sinon sa prochaine fois, sinon la dernière où elle a été faite.
const findDay = t => t.freq === 'once' ? t.date : nextOn(t) || Object.keys(t.done).sort().pop() || t.date;
function findTasks(words) {
  const td = today();
  return S.tasks.filter(t => { const h = plain([t.title, ...t.subs.map(s => s.title), t.note, t.cat ? CAT[t.cat].name : '', t.link].join('\n')); return words.every(w => h.includes(w)); })
    .map(t => { const day = findDay(t), p = plain(t.title); return { t, day, past: day < td || (t.freq === 'once' && !!t.done[day]), top: words.every(w => p.includes(w)) }; })
    .sort((a, b) => (a.past - b.past) || (b.top - a.top) || (a.past ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));
}
function renderFind() {
  const words = [...new Set(plain(findQ).split(/\s+/).filter(Boolean))], td = today(), el = $('#findList');
  if (!words.length) { el.innerHTML = `<p class="note fd-note">${S.tasks.length ? 'cherche un titre, une étape, une note ou une catégorie, même dans les tâches passées.' : 'aucune tâche pour l’instant.'}</p>`; return; }
  const all = findTasks(words), list = all.slice(0, FIND_MAX);
  const row = ({ t, day, past }) => {
    const ok = t.freq === 'once' && !!t.done[day], sub = t.subs.find(s => words.some(w => plain(s.title).includes(w))), bit = t.note ? noteBit(t.note, words) : '';
    const when = t.freq === 'once' ? (day === td ? 'aujourd’hui' : day === addDays(td, 1) ? 'demain' : fmtDay(day) + (day.slice(0, 4) !== td.slice(0, 4) ? ' ' + day.slice(0, 4) : '')) : esc(freqLabel(t));
    return `<li class="fd-row"><button class="fd-open ${ok ? 'done' : ''}" data-find="${esc(t.id)}"><b>${markHits(t.title, words)}</b>
      <span class="meta"><span>${when}</span>${t.time ? `<span>${t.time}</span>` : ''}${catTag(t)}${ok ? `<span class="fd-ok">${ico('Check')}faite</span>` : past && t.freq === 'once' ? '<span>pas faite</span>' : ''}</span>
      ${sub ? `<small>étape : ${markHits(sub.title, words)}</small>` : ''}${bit ? `<small>note : ${markHits(bit, words)}</small>` : ''}</button>
      <button class="fd-day" data-find-day="${day}" aria-label="Voir le ${fmtDay(day)}">${ico('Calendar')}</button></li>`;
  };
  const part = (name, l) => l.length ? `<h2 class="sec">${name}</h2><ul class="fd-list">${l.map(row).join('')}</ul>` : '';
  el.innerHTML = all.length ? part('à venir', list.filter(x => !x.past)) + part('passées ou faites', list.filter(x => x.past))
      + (all.length > FIND_MAX ? `<p class="note fd-note">${all.length - FIND_MAX} autres : précise ta recherche.</p>` : '')
    : `<p class="note fd-note">rien pour « ${esc(findQ.trim())} ».</p>`;
}
function bindFind() {
  const d = $('#dlgFind'), q = $('#findQ');
  $('#findBtn').onclick = () => { findQ = q.value = ''; renderFind(); d.showModal(); d.scrollTop = 0; q.focus(); haptic('tick'); };
  $('#findBack').onclick = () => d.close();
  $('#findForm').addEventListener('submit', e => { e.preventDefault(); q.blur(); });
  q.addEventListener('input', () => { findQ = q.value; renderFind(); });
  $('#findList').addEventListener('click', e => {
    const day = e.target.closest('[data-find-day]'), o = e.target.closest('[data-find]');
    if (o) { haptic('light'); openTask(o.dataset.find); }
    else if (day) { view = day.dataset.findDay; S.settings.week = false; save(); d.close(); haptic('light'); renderList(); scrollTo({ top: 0 }); }
  });
}

/* ============================== Minuteur de concentration ==============================
   Lancé depuis la fiche d'une tâche. L'heure de fin est gardée à part (FOCUS_KEY, sur cet appareil) : il continue de compter si
   on réduit l'écran, si l'app passe en arrière-plan ou si elle est relancée. fc = { id, dur, left, end, on } en millisecondes. */
const FOCUS_KEY = 'bearing:focus', FOCUS_MIN = [5, 15, 25, 45, 60];
let fc = null, fcFor = null, fcPick = 25, fcT = 0, fcLock = null;
const fcLeft = () => !fc ? 0 : fc.on ? Math.max(0, fc.end - Date.now()) : fc.left;
const fcClock = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };
function fcSave() { try { fc ? localStorage.setItem(FOCUS_KEY, JSON.stringify(fc)) : localStorage.removeItem(FOCUS_KEY); } catch {} }
// L'écran reste allumé tant que le minuteur tourne sous les yeux.
async function fcWake() {
  const want = !!(fc && fc.on) && $('#dlgFocus').open && !document.hidden;
  if (!want) { if (fcLock) { fcLock.release().catch(() => {}); fcLock = null; } return; }
  if (fcLock || !navigator.wakeLock) return;
  try { const l = await navigator.wakeLock.request('screen'); if (fcLock) return l.release(); fcLock = l; l.addEventListener('release', () => { if (fcLock === l) fcLock = null; }); if (!(fc && fc.on) || !$('#dlgFocus').open) fcWake(); } catch {}
}
function fcSync() { clearInterval(fcT); fcT = fc && fc.on ? setInterval(fcTick, 250) : 0; fcSave(); renderFocusBar(); fcWake(); }
function openFocus(id) {
  if (!task(id)) return;
  fcFor = id; renderFocus();
  if (!$('#dlgFocus').open) $('#dlgFocus').showModal();
  fcWake();
}
function startFocus() {
  const t = task(fcFor), td = today(); if (!t) return;
  const ms = fcPick * 60000;
  fc = { id: t.id, dur: ms, left: ms, end: Date.now() + ms, on: true };
  if (occursOn(t, td) && !t.done[td]) { t.prog = t.prog || {}; if (!t.prog[td]) { t.prog[td] = 1; save(); renderList(); } }   // la tâche passe « en cours »
  haptic('medium'); sfx('node'); fcSync(); renderFocus();
}
function toggleFocus() {
  if (!fc) return;
  if (fc.on) { fc.left = fcLeft(); fc.on = false; if (!fc.left) return fcEnd(); } else { fc.end = Date.now() + fc.left; fc.on = true; }
  haptic('tick'); sfx('toggle', fc.on); fcSync(); renderFocus();
}
function moreFocus(min) {
  if (!fc) return;
  const ms = min * 60000, was = fcLeft();
  if (!was) { fc.dur = fc.left = ms; fc.end = Date.now() + ms; fc.on = true; }
  else { fc.dur += ms; if (fc.on) fc.end += ms; else fc.left += ms; }
  haptic('tick'); sfx('next'); fcSync(); renderFocus();
}
function stopFocus() { fc = null; fcSync(); $('#dlgFocus').close(); }
function fcEnd() {
  fc.on = false; fc.left = 0; fcSync();
  const t = task(fc.id);
  sfx('win'); haptic('success');
  if (document.hidden && notifOn()) showNotif({ title: 'minuteur terminé', body: t.title }, 'focus').catch(() => {});
  if ($('#dlgFocus').open ? fcFor === fc.id : !document.querySelector('dialog[open]')) openFocus(fc.id);
  else toast('minuteur terminé');
}
function fcTick() {
  if (!fc) return;
  if (!task(fc.id)) { fc = null; fcSync(); if ($('#dlgFocus').open) $('#dlgFocus').close(); return; }   // tâche supprimée entre-temps
  if (fc.on && !fcLeft()) return fcEnd();
  paintFocus();
}
function paintFocus() {
  if (!fc) return;
  const left = fcLeft(), txt = fcClock(left), a = $('#fcTime'), b = $('#fbTime'), run = $('#fcRun');
  if (b && b.textContent !== txt) b.textContent = txt;
  if (fcFor !== fc.id) return;
  if (a && a.textContent !== txt) a.textContent = txt;
  if (run) run.style.strokeDashoffset = (100 * (1 - left / fc.dur)).toFixed(2);
}
// Barre de l'accueil : le minuteur réduit. La toucher le rouvre.
function renderFocusBar() {
  const el = $('#focusBar'), t = fc && task(fc.id);
  el.hidden = !t; if (!t) return;
  const end = !fcLeft();
  el.classList.toggle('end', end);
  el.innerHTML = `${ico(end ? 'Check' : 'Clock')}<span>${esc(t.title)}</span>${end ? '<b>terminé</b>' : `${fc.on ? '' : '<small>en pause</small>'}<b id="fbTime">${fcClock(fcLeft())}</b>`}`;
  el.setAttribute('aria-label', `Ouvrir le minuteur : ${t.title}`);
}
function renderFocus() {
  const t = task(fcFor); if (!t) return;
  const mine = !!fc && fc.id === fcFor, left = mine ? fcLeft() : fcPick * 60000, end = mine && !left, td = today();
  const can = occursOn(t, td) && !t.done[td], other = fc && !mine && fcLeft() ? task(fc.id) : null;
  $('#focusBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" data-fc="close">${ico(mine && !end ? 'ChevronDown' : 'ChevronLeft')}${mine && !end ? 'réduire' : 'retour'}</button></nav>
    <div class="fc-mid"><p class="fc-k">${end ? 'temps écoulé' : mine ? (fc.on ? 'concentration' : 'en pause') : 'se concentrer sur'}</p>
      <h2 class="fc-t">${esc(t.title)}</h2>
      <div class="fc-ring ${end ? 'end' : ''}" role="timer"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="54"/><circle class="run" id="fcRun" cx="60" cy="60" r="54" pathLength="100" style="stroke-dashoffset:${mine ? (100 * (1 - left / fc.dur)).toFixed(2) : 0}"/></svg>
        ${end ? ico('Check', 'fc-ok') : `<b id="fcTime">${fcClock(left)}</b>`}</div>
      ${mine ? '' : `<div class="fc-pick" role="radiogroup" aria-label="Durée">${FOCUS_MIN.map(m => `<button role="radio" aria-checked="${m === fcPick}" class="${m === fcPick ? 'on' : ''}" data-fc-min="${m}">${m}<small>min</small></button>`).join('')}</div>`}
      ${other ? `<p class="note">remplace le minuteur de « ${esc(other.title)} ».</p>` : ''}</div>
    <div class="fc-foot">${!mine ? '<button class="pill solid wide" data-fc="start">démarrer</button>'
      : end ? `${can ? `<button class="pill solid wide" data-fc="done">${qtyOf(t) ? 'ajouter une fois' : 'cocher la tâche'}</button>` : ''}<button class="pill soft wide" data-fc="more">encore 5 min</button><button class="ghost" data-fc="stop">fermer</button>`
      : `<button class="pill solid wide" data-fc="toggle">${fc.on ? 'pause' : 'reprendre'}</button><button class="pill soft wide" data-fc="more">+ 5 min</button><button class="ghost" data-fc="stop">arrêter</button>`}</div>`;
}
function bindFocus() {
  const d = $('#dlgFocus');
  $('#focusBody').addEventListener('click', e => {
    const m = e.target.closest('[data-fc-min]'), b = e.target.closest('[data-fc]');
    if (m) { fcPick = +m.dataset.fcMin; haptic('tick'); renderFocus(); return; }
    if (!b) return;
    const k = b.dataset.fc;
    if (k === 'close') { if (fc && fc.id === fcFor && !fcLeft()) stopFocus(); else d.close(); }
    else if (k === 'start') startFocus();
    else if (k === 'toggle') toggleFocus();
    else if (k === 'more') moreFocus(5);
    else if (k === 'stop') stopFocus();
    else if (k === 'done') {
      const id = fcFor; stopFocus();
      if (tab !== 'home') setTab('home');
      view = today(); if (S.settings.week) S.settings.week = false; renderList();
      setTimeout(() => { const t = task(id); if (t && !t.done[today()]) toggleTask(id); }, calm.matches ? 0 : 250);
    }
  });
  d.addEventListener('close', () => { fcWake(); renderFocusBar(); });
  $('#focusBar').onclick = () => { if (fc) openFocus(fc.id); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fcTick(); fcWake(); });
  const o = readJ(FOCUS_KEY);
  if (o && task(o.id) && o.dur > 0 && o.end > Date.now() - 6 * 36e5 && Number.isFinite(o.left)) fc = { id: o.id, dur: +o.dur, left: Math.max(0, +o.left), end: +o.end, on: o.on === true };
  fcSync();
}

function openRanks() {
  const cur = rankIndex(S.xp), next = RANKS[cur + 1];
  const left = next ? next.xp - S.xp : 0;
  $('#ranksBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button></nav>
    <div class="rk-hero">
      ${rankBadge(cur, 'rk-big')}
      <h1>${rankLabel(cur)}</h1>
      <p>${next ? `<b>${left.toLocaleString('fr-FR')} xp</b> avant le ${rankLabel(cur + 1)}` : 'tu as atteint le dernier rang.'}</p>
      <div class="rk-bar"><i style="width:${rankPct(S.xp).toFixed(1)}%"></i></div>
    </div>
    <div class="rules">
      <div><b>+${XP_TASK}</b>tâche terminée</div>
      <div><b>+${XP_SUB}</b>étape terminée</div>
      <div><b>+${XP_STREAK}/jour</b>de série (max ${XP_STREAK_MAX})</div>
    </div>
    <div class="rank-list">${RANKS.map((r, i) => `
      <div class="rank-item ${i <= cur ? 'reached' : ''} ${i === cur ? 'current' : ''}">
        ${rankBadge(i, 'rk-sm')}<b>${rankLabel(i)}</b><span class="xpv">${r.xp.toLocaleString('fr-FR')} xp</span></div>`).join('')}
    </div>`;
  openSub('ranksPage');
  haptic('light');
}

/* ---- Passage de rang : montée en puissance ----
   L'ancienne lettre se charge d'énergie et se fissure, éclate en morceaux, puis la nouvelle s'abat avec une onde de choc.
   Chaque palier a son métal : bronze (F à D), argent (C, B), or (A), prisme (S et au-delà). Plus le rang est haut,
   plus il y a d'étincelles. Tout se joue seul ; un toucher passe directement à la fin. */
const rankTier = i => i <= 2 ? 'bronze' : i <= 4 ? 'argent' : i === 5 ? 'or' : 'prisme';
const rankBadge = (i, cls = '') => `<span class="rb rb-${rankTier(i)} ${cls}" style="--len:${RANKS[i].name.length}"><span class="rb-in"><b>${RANKS[i].name}</b></span></span>`;
let ru = null, ruT = [];
function showRankUp(i, from = i - 1) {
  from = clamp(from, 0, i - 1);
  const rnd = (a, b) => a + Math.random() * (b - a), pow = i / (RANKS.length - 1);
  const into = Array.from({ length: 22 }, (_, k) => `<i style="--a:${(k * 16.4 + rnd(-6, 6)).toFixed(0)}deg;--d:${rnd(7, 11).toFixed(1)}rem;--t:${rnd(0, .9).toFixed(2)}s;--s:${rnd(.18, .36).toFixed(2)}rem"></i>`).join('');
  const cracks = ['M50 50 L41 34 L44 22 L36 8', 'M50 50 L63 41 L74 44 L90 33', 'M50 50 L57 64 L53 76 L61 93', 'M50 50 L36 57 L24 53 L9 63', 'M50 50 L58 30 L68 20', 'M50 50 L40 70 L28 84']
    .map((d, k) => `<path d="${d}" pathLength="100" style="--k:${k}"/>`).join('');
  const P = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];
  const shards = P.map((a, k) => {
    const b = P[(k + 1) % 8], mx = (a[0] + b[0]) / 2 - 50, my = (a[1] + b[1]) / 2 - 50, len = Math.hypot(mx, my) || 1;
    return `<span class="ru-shard" style="clip-path:polygon(50% 50%, ${a[0]}% ${a[1]}%, ${b[0]}% ${b[1]}%);--dx:${(mx / len * rnd(8, 12)).toFixed(1)}rem;--dy:${(my / len * rnd(8, 12) + 2).toFixed(1)}rem;--r:${rnd(-140, 140).toFixed(0)}deg">${rankBadge(from)}</span>`;
  }).join('');
  const sparks = Array.from({ length: 16 + i * 3 }, (_, k) => `<i class="${k % 3 ? '' : 'star'}" style="--a:${(k * (360 / (16 + i * 3)) + rnd(-8, 8)).toFixed(0)}deg;--d:${rnd(7, 13).toFixed(1)}rem;--s:${rnd(.22, .5).toFixed(2)}rem;--t:${rnd(0, .1).toFixed(2)}s"></i>`).join('');
  const embers = Array.from({ length: 8 + i }, (_, k) => `<i style="--x:${rnd(-9, 9).toFixed(1)}rem;--dx:${rnd(-2, 2).toFixed(1)}rem;--du:${rnd(2.4, 4).toFixed(1)}s;--t:${(k * .3).toFixed(2)}s;--s:${rnd(.15, .32).toFixed(2)}rem"></i>`).join('');
  const body = $('#rankUpBody'), tier = rankTier(i);
  body.className = `ru rb-${tier}`;
  body.style.setProperty('--pow', pow.toFixed(2));
  body.innerHTML = `
    <div class="ru-flash"></div>
    <div class="ru-stage" aria-hidden="true">
      <div class="ru-rays"></div><div class="ru-glow"></div>
      <i class="ru-wave"></i><i class="ru-wave two"></i>
      <div class="ru-into">${into}</div>
      <div class="ru-old">${rankBadge(from)}<svg class="ru-cracks rb-${rankTier(from)}" viewBox="0 0 100 100">${cracks}</svg></div>
      <div class="ru-shards">${shards}</div>
      <div class="ru-new">${rankBadge(i)}</div>
      <div class="ru-sparks">${sparks}</div><div class="ru-embers">${embers}</div>
    </div>
    <div class="ru-txt">
      <p class="ru-kick">nouveau rang</p>
      <h2>rang <b>${RANKS[i].name}</b></h2>
    </div>
    <button class="pill solid wide ru-ok" id="rankUpOk">continuer</button>${confettiHTML(30 + i * 4)}`;
  const dlg = $('#dlgRankUp');
  if (!dlg.open) dlg.showModal();
  ru = { done: false };
  ruT.forEach(clearTimeout); ruT = [];
  const at = (ms, fn) => ruT.push(setTimeout(() => { if (ru) fn(); }, ms));
  if (calm.matches) { body.classList.add('charge', 'burst', 'land', 'done'); ru.done = true; haptic('rank'); sfx('rank'); return; }
  requestAnimationFrame(() => body.classList.add('charge'));
  // L'énergie monte : vibrations et grondement de plus en plus forts.
  [0, 230, 450, 650, 830, 990, 1130, 1250, 1350].forEach((ms, k, a) => at(ms, () => { const p = k / (a.length - 1); haptic([Math.round(6 + p * 26)]); sfx('rise', p); }));
  at(1450, () => { body.classList.add('burst'); haptic([70]); sfx('shatter'); });                        // la lettre éclate
  at(1800, () => { body.classList.add('land'); haptic([90, 50, 40, 50, 25]); sfx('slam'); });              // la nouvelle s'abat
  at(1950, () => sfx('rank'));
  at(2500, () => { body.classList.add('done'); ru.done = true; haptic('success'); });
}
// Toucher pendant l'animation : on passe à la fin.
function skipRankUp() {
  if (!ru || ru.done) return;
  ruT.forEach(clearTimeout); ruT = [];
  $('#rankUpBody').classList.add('charge', 'burst', 'land', 'done', 'skip');
  ru.done = true; haptic('success');
}

// ---- Série : la journée s'allume → plein écran : la flamme grise se transforme et renaît en couleur, le compteur
// passe de n-1 à n, la semaine se coche (demain est marqué), et un palier atteint rapporte ses pièces.
const DAY_L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
function weekRow(anim) {
  const td = today(), tm = addDays(td, 1), mon = addDays(td, -((parse(td).getDay() + 6) % 7));
  return `<div class="wk">${DAY_L.map((l, i) => {
    const ds = addDays(mon, i), st = ds > td ? 'next' : S.log[ds] > 0 ? 'done' : S.frozen[ds] ? 'frz' : 'miss';
    return `<div class="wk-d ${st}${ds === td ? ' today' : ''}${anim && ds === td ? ' pop' : ''}${anim && ds === tm ? ' tmr' : ''}" style="--i:${i}"><span>${l}</span><i>${st === 'done' ? ico('Check') : st === 'frz' ? ico('Snow') : anim && ds === tm ? ico('Flame') : ''}${anim && ds === td ? `<em class="wk-coin" aria-hidden="true"><span class="wk-c"><b class="f">${ico('Flame')}</b>${'<u></u>'.repeat(7)}<b class="k">${ico('Check')}</b></span></em>` : ''}</i></div>`;
  }).join('')}</div>`;
}
const nextGoal = n => GOALS.find(g => g.n > n);
// Évolution de la flamme : elle change d'aspect à 7, 14, 30, 60, 120 et 365 jours de série, puis à chaque année de plus.
// Chaque forme a sa couleur (data-ft, dans style.css) ; à partir du brasier un halo, de l'astrale des étoiles qui
// scintillent, de l'or des rayons qui tournent, et l'éternelle passe par toutes les couleurs.
const FLAMES = [
  { n: 0, name: 'étincelle' }, { n: 7, name: 'flamme vive' }, { n: 14, name: 'brasier' }, { n: 30, name: 'flamme bleue' },
  { n: 60, name: 'flamme astrale' }, { n: 120, name: 'flamme d’or' }, { n: 365, name: 'flamme éternelle' },
];
const FT_FX = [['ft-glow', 2], ['ft-stars', 4], ['ft-rays', 5], ['ft-rainbow', 6]];
function flameOf(n) {
  let k = 0; FLAMES.forEach((f, i) => { if (n >= f.n) k = i; });
  const y = Math.floor(n / 365);
  return { k, n: FLAMES[k].n, name: y >= 2 ? `${FLAMES[k].name} · ${y} ans` : FLAMES[k].name };
}
const flameEvolves = (prev, n) => n > prev && (flameOf(n).k > flameOf(prev).k || (n >= 730 && Math.floor(n / 365) > Math.floor(prev / 365)));
const nextFlame = n => { const f = FLAMES.find(f => f.n > n); return f ? { n: f.n, name: f.name } : { n: (Math.floor(n / 365) + 1) * 365, name: `${FLAMES[6].name} · ${Math.floor(n / 365) + 1} ans` }; };
const ftCls = k => FT_FX.filter(([, at]) => k >= at).map(([c]) => ' ' + c).join('');
function setFt(el, n) {
  if (!el) return;
  const k = flameOf(n).k;
  el.dataset.ft = k;
  FT_FX.forEach(([c, at]) => el.classList.toggle(c, k >= at));
}
const FL_DECO = `<span class="fl-rays" aria-hidden="true"></span><span class="fl-stars" aria-hidden="true">${'<i></i>'.repeat(5)}</span>`;
// Sauvegarde d'avant les paliers (ou importée) : ceux déjà franchis sont marqués, sans pièces.
function goalsReady() {
  if (S.goals) return;
  S.goals = {}; const best = bestStreak();
  GOALS.forEach(g => { if (best >= g.n) S.goals[g.n] = '-'; });
  save();
}
// Paliers atteints par la série en cours : pièces versées une seule fois.
function reachGoals(n) {
  goalsReady();
  const got = GOALS.filter(g => n >= g.n && !S.goals[g.n]);
  got.forEach(g => { S.goals[g.n] = today(); S.coins += g.c; if (giveChest()) chestAuto = true; });
  if (got.length) { save(); renderCoins(); renderChest(); }
  return got;
}
// Flamme de la série : une silhouette ronde avec une grande pointe et une petite à gauche, une couche intermédiaire et
// un cœur en goutte plus clair. Les tracés ont 6 courbes : la couche du milieu est à mi-chemin entre les deux autres.
const FLAME = {
  out: [60, 6, 66, 10, 90, 48, 89, 76, 88, 100, 70, 114, 50, 114, 30, 114, 11, 100, 11, 78, 11, 62, 15, 46, 23, 36, 27, 36, 36, 50, 41, 52, 44, 34, 54, 10, 60, 6],
  core: [53, 60, 62, 74, 70, 84, 70, 94, 70, 104, 61, 110, 50, 110, 39, 110, 30, 104, 30, 94, 30, 86, 34, 80, 39, 74, 43, 70, 47, 66, 50, 62, 51, 61, 52, 60, 53, 60],
  // Le temps d'une évolution : plus haute, trois pointes. Les deux premières courbes en plus forment la pointe de droite.
  crown: [54, -26, 58, -8, 63, 12, 69, 32, 78, 30, 87, 22, 90, 10, 88, 34, 98, 48, 98, 76, 98, 100, 76, 114, 50, 114, 24, 114, 2, 100, 2, 76, 2, 52, 14, 42, 12, 16, 17, 30, 25, 38, 33, 36, 40, 20, 50, -2, 54, -26],
};
const flamePath = a => { const f = i => `${+a[i].toFixed(1)},${+a[i + 1].toFixed(1)}`; let s = `M${f(0)}`; for (let i = 2; i < a.length; i += 6) s += `C${f(i)} ${f(i + 2)} ${f(i + 4)}`; return s + 'Z'; };
const flameSvg = (cls = '') => `<svg class="ff fl-live ${cls}" viewBox="0 0 100 120" overflow="visible" aria-hidden="true"><path class="ff-o" d="${flamePath(FLAME.out)}"/><path class="ff-c" d="${flamePath(FLAME.core)}"/></svg>`;

/* ---- Flammes vivantes ----
   Deux formes seulement : la flamme et son cœur. Chaque flamme allumée à l'écran (.fl-live) est redessinée à chaque
   image, et bouge peu : une onde lente monte du pied à la pointe, qui penche et s'étire à peine ; le cœur suit en retard.
   _gust : un coup de vent (embrasement, toucher) l'agite, puis tout se calme en une seconde. Chaque flamme a sa graine.
   Une flamme éteinte ne bouge pas ; rien ne bouge en mode calme. */
const LIVE = (() => {
  const SUB = 7;                                                     // points par courbe
  const cutUp = (a, subs = []) => { const p = []; for (let i = 0; i + 7 < a.length; i += 6) for (let j = 0, n = subs[i / 6] || SUB; j < n; j++) {
    const t = j / n, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    p.push(b[0] * a[i] + b[1] * a[i + 2] + b[2] * a[i + 4] + b[3] * a[i + 6], b[0] * a[i + 1] + b[1] * a[i + 3] + b[2] * a[i + 5] + b[3] * a[i + 7]); } return p; };
  const PTS = { out: cutUp(FLAME.out), core: cutUp(FLAME.core) };
  // Évolution (el._morph, de 0 à 1) : deux fois plus de points, qui se répondent un à un d'une silhouette à l'autre.
  const FINE = Array(6).fill(SUB * 2), MORPH = { out: cutUp(FLAME.out, FINE), crown: cutUp(FLAME.crown, [5, 4, 5, ...FINE.slice(1)]) };
  const blend = q => MORPH.out.map((v, i) => v + (MORPH.crown[i] - v) * q);
  const near = (x, y, cx, cy, r2) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / r2);
  // t : l'heure de la flamme (elle passe plus vite sous le vent) ; k : l'ampleur du mouvement.
  function shape(a, t, k, s, tips) {
    const out = new Array(a.length), breath = Math.sin(t * 1.1 + s);
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i], y = a[i + 1], h = Math.max(0, (114 - y) / 108);
      const sway = Math.sin(t * 1.9 - h * 2.6 + s) * 3.4 + Math.sin(t * 3.1 - h * 4.4 + s * 2.1) * 1.1;
      const T = tips ? near(x, y, 60, 6, 420) : 0, L = tips ? near(x, y, 24, 38, 150) : 0;
      out[i] = 50 + (x - 50) * (1 + Math.sin(t * 2.2 - h * 3.6 + s) * .022 * k) + sway * h ** 1.45 * k;
      out[i + 1] = y - (breath * 1.8 * h * h + (1 + breath) * 1.6 * T + (1 + Math.sin(t * 1.4 + s * 1.7)) * 1.6 * L) * k;
    }
    return out;
  }
  // Contour lissé : chaque point devient le sommet d'une courbe entre les milieux de ses voisins.
  const path = a => { const n = a.length, f = v => Math.round(v * 10) / 10; let d = '';
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, mx = (a[i] + a[j]) / 2, my = (a[i + 1] + a[j + 1]) / 2;
      d += i ? `Q${f(a[i])} ${f(a[i + 1])} ${f(mx)} ${f(my)}` : `M${f((a[0] + a[n - 2]) / 2)} ${f((a[1] + a[n - 1]) / 2)}Q${f(a[0])} ${f(a[1])} ${f(mx)} ${f(my)}`; }
    return d + 'Z'; };
  const REST = { o: flamePath(FLAME.out), c: flamePath(FLAME.core) };
  let els = [], dirty = true, raf = 0;
  const lit = el => el.closest('.lit, .sp-evo.on, .sf-fire.hot, .sf-evo');
  function frame(now) {
    raf = 0;
    if (dirty) { els = [...document.querySelectorAll('.fl-live')]; dirty = false; }
    if (calm.matches || document.hidden || !els.length) {
      if (calm.matches) els.forEach(el => { if (el._lv) rest(el); });
      return;
    }
    const t = now / 1000;
    for (const el of els) {
      const v0 = el._lv || (el._lv = { p: ['.ff-o', '.ff-c'].map(q => el.querySelector(q)), on: false });
      if (!v0.p[0]) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;            // pas à l'écran : on ne dessine pas
      if (!lit(el)) { if (v0.on) rest(el); continue; }                                 // éteinte : posée, immobile
      if (!v0.on) Object.assign(v0, { on: true, sd: Math.random() * 100, born: t, ph: 0, at: t });
      const v = v0, gust = el._gust ? el._gust.a * Math.exp(-(t - el._gust.t) * 2.6) : 0;
      const k = Math.min(1, (t - v.born) / .35) * (1 + 1.6 * Math.max(0, gust));
      v.ph += Math.min(.05, t - v.at) * (1 + 1.4 * Math.max(0, gust)); v.at = t;
      v.p[0].setAttribute('d', path(shape(el._morph == null ? PTS.out : blend(el._morph), v.ph + v.sd, k, v.sd, true)));
      v.p[1].setAttribute('d', path(shape(PTS.core, v.ph + v.sd - .22, k * .75, v.sd, false)));
    }
    raf = requestAnimationFrame(frame);
  }
  function rest(el) { const p = el._lv.p; p[0].setAttribute('d', REST.o); p[1].setAttribute('d', REST.c); el._lv = null; }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new MutationObserver(() => { dirty = true; go(); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', go);
  calm.addEventListener?.('change', go);
  return { go, gust: (el, a = 1.5) => { if (el) el._gust = { t: performance.now() / 1000, a }; } };
})();

/* ---- Apparition de la flamme : la braise ----
   1. La flamme de la veille, froide et grise, s'affaisse et se condense en une braise posée au sol.
   2. La braise respire : elle aspire la lumière alentour, bat de plus en plus fort, une onde au sol à chaque battement.
   3. Elle retient son souffle : tout se resserre en un point, noir, un dixième de seconde.
   4. Embrasement : une colonne de feu jaillit, l'air se déchire en étincelles, et la flamme se dresse, trop grande,
      puis trouve sa taille dans un ressort. Elle est déjà vivante (LIVE) : rien ne se fige entre l'entrée et la suite.
   Chaque forme de flamme ajoute quelque chose : deux geysers (brasier), une double hélice (bleue), des étoiles et un
   éclair (astrale), des ailes de feu et la terre qui tremble (d'or), toutes les couleurs (éternelle). Après un an,
   chaque année en ajoute encore un peu. Le feu est dessiné en direct sur un canevas qui couvre tout l'écran. */
const BLAZE = [
  { ms: 620, beats: 2, rate: 90, h: 1, sparks: 14 },                                                                              // étincelle
  { ms: 850, beats: 2, rate: 150, h: 1.25, sparks: 22 },                                                                          // flamme vive
  { ms: 1000, beats: 3, rate: 180, h: 1.35, sparks: 30, ring: 1, jets: 1 },                                                       // brasier
  { ms: 1150, beats: 3, rate: 190, h: 1.5, sparks: 36, ring: 2, jets: 1, helix: 1 },                                              // flamme bleue
  { ms: 1300, beats: 4, rate: 200, h: 1.6, sparks: 42, ring: 2, helix: 1, stars: 18, flash: 1 },                                  // astrale
  { ms: 1450, beats: 4, rate: 210, h: 1.7, sparks: 52, ring: 3, helix: 1, stars: 22, flash: 1, wings: 1, pillar: 1, shake: 1 },   // d'or
  { ms: 1650, beats: 5, rate: 220, h: 1.85, sparks: 64, ring: 3, helix: 1, stars: 30, flash: 1, wings: 1, pillar: 1, shake: 1, rainbow: 1 },   // éternelle
];
const HOLD = 110;                                                    // le souffle retenu, avant l'embrasement
function blazeOf(n, evolve) {
  const k = flameOf(n).k, y = Math.max(0, Math.floor(n / 365) - 1);
  const c = y ? { ...BLAZE[k], ms: Math.min(2100, BLAZE[k].ms + y * 80), sparks: Math.min(110, BLAZE[k].sparks + y * 8) } : BLAZE[k];
  return evolve ? { ...c, evo: true, ms: 2900 + k * 100, h: c.h + .2, sparks: c.sparks + 24, stars: (c.stars || 0) + 12, ring: Math.max(2, c.ring || 0) } : c;
}
/* ---- Évolution de la flamme : la métamorphose ----
   Les jours où la flamme change de forme, la braise laisse place à une vraie transformation :
   1. La flamme d'avant est là, vivante, dans ses couleurs. L'écran s'assombrit, elle s'élève et frémit.
   2. Elle devient lumière : une silhouette blanche, qui bascule entre sa forme et une autre, plus haute, à trois pointes,
      de plus en plus vite. Des rayons tournent derrière elle, et le halo passe de l'ancienne couleur à la nouvelle.
   3. Tout se condense en un point, un dixième de seconde.
   4. L'embrasement habituel, dans les nouvelles couleurs : la flamme jaillit couronnée, puis retrouve sa silhouette, et
      son nouveau nom apparaît. */
const EVO_FLIPS = 7;                                                 // nombre impair : elle finit sur sa grande forme
const evoFlipAt = (ms, i) => ms * (.2 + .68 * (1 - (1 - i / EVO_FLIPS) ** 1.5));
const smooth = x => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
// Couleurs (rgb) d'une forme de flamme, lues dans la feuille de style : l'accent et le cœur.
function flamePal(host, ft) {
  const i = document.createElement('i'); if (ft != null) i.dataset.ft = ft; host.appendChild(i);
  const g = v => { i.style.color = `var(${v})`; const c = getComputedStyle(i).color, m = (c.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number); return /^color\(/.test(c) ? m.map(x => x * 255) : m; };
  const o = { a: g('--accent'), k: g('--flame-core') }; i.remove(); return o;
}
function runBlaze(cv, svg, cfg, ft, from) {
  const rc = cv.getBoundingClientRect(), rf = svg.getBoundingClientRect(), dpr = Math.min(rc.width > 900 ? 1.5 : 2, devicePixelRatio || 1);
  cv.width = Math.round(rc.width * dpr); cv.height = Math.round(rc.height * dpr);
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, TAU = Math.PI * 2, U = rf.height * dpr;      // U : hauteur de la flamme
  const gx = (rf.left - rc.left + rf.width / 2) * dpr, gy = (rf.top - rc.top + rf.height * .95) * dpr;       // le sol, sous la flamme
  const rnd = (a, b) => a + Math.random() * (b - a), bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
  const { a: A, k: K } = flamePal(svg.parentNode, ft), rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const puff = css => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    [[0, 1], [.3, .62], [.65, .16], [1, 0]].forEach(([o, a]) => r.addColorStop(o, css(a))); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; };
  const WHITE = puff(a => rgba([255, 252, 240], a)), HOT = puff(a => rgba(K, a)), WARM = puff(a => rgba(A, a)), DEEP = puff(a => rgba(A.map(v => v * .6), a));
  const RAIN = cfg.rainbow ? Array.from({ length: 12 }, (_, i) => puff(a => `hsla(${i * 30},100%,62%,${a})`)) : null;
  const glow = (s, x, y, r, a) => { if (r <= 0 || a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(s, x - r, y - r, r * 2, r * 2); };
  const fire = [], sparks = [], motes = [], stars = [], waves = [], soft = Math.min(...A) > 200 ? .5 : 1;     // flamme blanche : plus légère
  const flame = (x, y, vx, vy, r, life, hue) => fire.length < 520 && fire.push({ x, y, vx, vy, r, life, b: 0, hue });
  const t0 = performance.now(), boom = cfg.ms + HOLD, span = 420 + cfg.rate;
  let last = t0, owed = 0, nextBeat = 0, burst = false;
  const beatAt = Array.from({ length: cfg.beats }, (_, i) => cfg.ms * (.42 + .5 * i / Math.max(1, cfg.beats - 1)));
  const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * .26 : r, a = i * Math.PI / 4; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); };
  // La métamorphose (jour d'évolution), jusqu'à l'embrasement.
  const old = cfg.evo ? flamePal(svg.parentNode, from) : null, OLD = old && puff(a => rgba(old.a, a)), core = svg.querySelector('.ff-c');
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), LIGHT = [255, 253, 246], pulls = [];
  const tint = (a, k, w) => { svg.style.color = rgba(mix(a, LIGHT, w), 1); core.style.fill = rgba(mix(k, LIGHT, w), 1); };
  let flips = 0;
  const morph = (e, dt, now) => {
    const p = Math.min(1, e / cfg.ms), held = Math.max(0, (e - cfg.ms) / HOLD), up = smooth(p / .25), c = Math.max(0, (p - .9) / .1), cy = gy - U * (.5 + .1 * up) * (1 - c * c);
    while (flips < EVO_FLIPS && e >= evoFlipAt(cfg.ms, flips)) { flips++; pulls.push(now); }
    const since = flips ? smooth((e - evoFlipAt(cfg.ms, flips - 1)) / 150) : 1, q = flips % 2 ? since : flips ? 1 - since : 0;      // 0 : sa forme, 1 : la grande
    const w = smooth((p - .06) / .16), hue = smooth((p - .25) / .55), out = (1 - c) * (1 - held);
    // Elle s'élève, frémit de plus en plus, puis s'étire et se condense au sol.
    const sx = (1 + .05 * q) * (1 - c) ** 1.4, sy = (1 + .04 * q + .5 * Math.sin(c * Math.PI)) * (1 - c ** 3);
    svg._morph = q; tint(old.a, old.k, w);
    svg.style.transform = `translate(${(Math.sin(now * .085) * rf.width * .014 * p * (1 - c)).toFixed(2)}px,${(-rf.height * .1 * up * (1 - c)).toFixed(2)}px) scale(${Math.max(.01, sx).toFixed(3)},${Math.max(.01, sy).toFixed(3)})`;
    svg.style.opacity = c < 1 ? '' : 0;
    // Les rayons, derrière elle.
    const R = U * (.9 + 1.5 * w * p + .25 * q), col = mix(old.a, A, hue);
    const ray = (c0, c1, c2) => { const g = ctx.createRadialGradient(gx, cy, U * .1, gx, cy, R); [[0, c0], [.45, c1], [1, c2]].forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    const g = RAIN ? null : ray(rgba(mix(col, LIGHT, .5), .6), rgba(col, .28), rgba(col, 0));
    ctx.globalAlpha = w * out * soft;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + now * .00035 * (i % 2 ? 1 : -1.5), h = (i % 2 ? .05 : .1) * (1 + .5 * Math.sin(now * .004 + i * 2.4)) * (.6 + p);
      ctx.fillStyle = g || ray(`hsla(${i * 26},100%,80%,.6)`, `hsla(${i * 26},100%,64%,.32)`, `hsla(${i * 26},100%,64%,0)`);
      ctx.beginPath(); ctx.moveTo(gx, cy); ctx.lineTo(gx + Math.cos(a - h) * R, cy + Math.sin(a - h) * R); ctx.lineTo(gx + Math.cos(a + h) * R, cy + Math.sin(a + h) * R); ctx.fill();
    }
    // Le halo passe de l'ancienne couleur à la nouvelle.
    const hr = U * (.85 + .35 * p + .3 * q);
    glow(OLD, gx, cy, hr, (.3 + .35 * w) * (1 - hue) * out * soft); glow(WARM, gx, cy, hr, .65 * hue * out * soft); glow(HOT, gx, cy, hr * .7, .5 * w * p * out * soft);
    // La lumière est aspirée en spirale ; à chaque bascule, un anneau se referme sur elle.
    if (p > .1 && p < .86) { owed += dt * (30 + cfg.rate * .8 * p); while (owed > 1) { owed--; motes.push({ a: rnd(0, TAU), d: U * rnd(1, 1.7 + p * .5), sw: rnd(.8, 1.7), b: now, du: rnd(380, 640), h: Math.random() * 12 | 0 }); } }
    ctx.lineCap = 'round';
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i], u = (now - m.b) / m.du; if (u >= 1) { motes.splice(i, 1); continue; }
      const at = v => { const d = m.d * (1 - v ** 1.9), a = m.a + m.sw * v; return [gx + Math.cos(a) * d, cy + Math.sin(a) * d]; }, [x1, y1] = at(u), [x0, y0] = at(Math.max(0, u - .1));
      ctx.globalAlpha = Math.min(1, u * 3) * (1 - held); ctx.lineWidth = U * .018 * (.5 + u); ctx.strokeStyle = RAIN ? `hsl(${m.h * 30} 100% 68%)` : rgba(m.h % 3 ? col : K, 1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    for (let i = pulls.length - 1; i >= 0; i--) {
      const u = (now - pulls[i]) / 420; if (u >= 1) { pulls.splice(i, 1); continue; }
      ctx.globalAlpha = Math.sin(u * Math.PI) * .7 * out; ctx.lineWidth = U * .02 * (.4 + u); ctx.strokeStyle = rgba(mix(col, LIGHT, .4), 1);
      ctx.beginPath(); ctx.arc(gx, cy, U * (1.5 - 1.1 * u * u), 0, TAU); ctx.stroke();
    }
    if (c > 0) { const r = U * .16 * Math.sin(Math.min(1, c) * Math.PI / 2) * (1 - held) ** 2, y = gy - U * .07; glow(WARM, gx, y, r * 4, .8 * soft); glow(WHITE, gx, y, r, 1); }
  };
  const draw = now => {
    const e = now - t0, dt = Math.min(.04, (now - last) / 1000); last = now;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
    if (!sf || !cv.isConnected || (e > boom + span && !fire.length && !sparks.length && !stars.length)) { svg.style.transform = svg.style.opacity = svg.style.color = core.style.fill = ''; svg._morph = null; return; }
    ctx.globalCompositeOperation = 'lighter';
    if (e < boom && cfg.evo) morph(e, dt, now);
    else if (e < boom) {                                             // ---- la flamme froide s'affaisse, la braise respire
      const p = Math.min(1, e / cfg.ms), sink = Math.min(1, p / .42), s3 = sink * sink * (3 - 2 * sink), held = Math.max(0, (e - cfg.ms) / HOLD);
      svg.style.transform = `scale(${(1 + .16 * Math.sin(sink * Math.PI) - .84 * s3).toFixed(3)},${(1 - .9 * s3).toFixed(3)})`;
      svg.style.opacity = (1 - Math.max(0, (sink - .75) / .25)).toFixed(2);
      while (nextBeat < beatAt.length && e >= beatAt[nextBeat]) waves.push({ b: now, k: (nextBeat++ + 1) / beatAt.length });
      const beat = beatAt.reduce((m, b) => e >= b ? Math.max(m, Math.exp(-(e - b) / 95)) : m, 0);
      const r = U * (.05 + .07 * p + .06 * beat * p) * Math.min(1, p / .3) * (1 - held) ** 2, ey = gy - U * .07;
      if (p < .93) { owed += dt * (50 + cfg.rate * .8 * p); while (owed > 1) { owed--; const a = rnd(-Math.PI * 1.02, Math.PI * .02); motes.push({ a, d: U * rnd(.55, .9 + cfg.h * .5), sw: rnd(.5, 1.3) * (Math.random() < .5 ? -1 : 1), b: now, du: rnd(300, 520), h: Math.random() * 12 | 0 }); } }
      for (let i = motes.length - 1; i >= 0; i--) {                  // la lumière est aspirée en tournoyant
        const m = motes[i], q = (now - m.b) / m.du; if (q >= 1) { motes.splice(i, 1); continue; }
        const at = u => { const d = m.d * (1 - u ** 2.1), a = m.a + m.sw * u; return [gx + Math.cos(a) * d, ey + Math.sin(a) * d * .9]; };
        const [x1, y1] = at(q), [x0, y0] = at(Math.max(0, q - .09));
        ctx.globalAlpha = Math.min(1, q * 3); ctx.lineCap = 'round'; ctx.lineWidth = U * .017 * (.5 + q); ctx.strokeStyle = RAIN ? `hsl(${m.h * 30} 100% 68%)` : rgba(m.h % 3 ? A : K, 1);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      glow(WARM, gx, ey, r * 5.5, (.32 + .4 * beat) * soft); glow(WARM, gx, ey, r * 2.4, .9 * soft); glow(HOT, gx, ey, r * 1.5, 1); glow(WHITE, gx, ey, r * (.8 + .4 * beat), .95);
    } else {                                                         // ---- l'embrasement
      const s = (e - boom) / 1000, D = span / 1000;
      if (!burst) {
        burst = true; motes.length = 0; svg.style.opacity = '';
        for (let i = 0; i < cfg.sparks; i++) { const a = rnd(-Math.PI * .97, -Math.PI * .03), v = U * rnd(2.2, 5.6); sparks.push({ x: gx, y: gy - U * .1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 1.1, b: now, du: rnd(500, 1050), w: rnd(.012, .026), h: Math.random() * 12 | 0 }); }
        for (let i = 0; i < 26; i++) flame(gx, gy - U * .04, (i % 2 ? 1 : -1) * U * rnd(1.2, 4.4), -U * rnd(0, .35), U * rnd(.06, .14), rnd(.22, .42), i);      // le feu court au sol
        for (let i = 0; i < (cfg.stars || 0); i++) { const a = rnd(0, TAU), v = U * rnd(.7, 2.1); stars.push({ x: gx, y: gy - U * .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - U * .5, b: now + rnd(0, 180), du: rnd(900, 1700), r: U * rnd(.03, .075), sp: rnd(-2, 2), h: Math.random() * 12 | 0 }); }
        waves.push({ b: now, k: 2.6 });
      }
      // La flamme se dresse trop haut, s'écrase, trouve sa taille (ressort).
      const sp = Math.exp(-5.4 * s) * Math.cos(13.5 * s), sy = s > 1.3 ? 1 : 1 - sp + (cfg.h - 1) * .5 * Math.exp(-(((s - .22) / .13) ** 2)), sx = s > 1.3 ? 1 : 1 + sp * .32 - .6 * Math.exp(-s * 16);
      svg.style.transform = s > 1.3 ? '' : `scale(${Math.max(.05, sx).toFixed(3)},${Math.max(.02, sy).toFixed(3)})`;
      if (cfg.evo) {                                                 // elle sort couronnée et blanche, puis refroidit et se pose
        svg._morph = s < .9 ? 1 - smooth((s - .15) / .75) : null;
        if (s < .4) tint(A, K, 1 - smooth(s / .4)); else svg.style.color = core.style.fill = '';
      }
      if (s < D) {
        const f = 1 - s / D; owed += dt * cfg.rate * 1.5 * (.35 + f);
        while (owed > 1) { owed--;                                    // la colonne de feu
          const g = bell(); flame(gx + g * U * .2, gy - U * rnd(.02, .3), g * U * .75, -U * rnd(1.6, 4.6) * cfg.h * (.45 + .55 * f), U * rnd(.1, .24) * (.6 + .4 * f), rnd(.38, .8), s * 20 + g * 3);
          if (cfg.jets && s < .3) for (const d of [-1, 1]) if (Math.random() < .3) { const a = -Math.PI / 2 + d * rnd(.75, .95), v = U * rnd(2.6, 4.6); flame(gx + d * U * .2, gy - U * .06, Math.cos(a) * v, Math.sin(a) * v, U * rnd(.06, .13), rnd(.35, .6), 4); }
          if (cfg.helix) for (const d of [0, Math.PI]) if (Math.random() < .28) { const a = s * 17 + d; flame(gx + Math.sin(a) * U * .5, gy - U * (.1 + s * 3.4), Math.cos(a) * U * .5, -U * 1.1, U * .11 * (1 + .4 * Math.cos(a)), .45, 7 + d * 2); }
          if (cfg.wings && s > .06) for (const d of [-1, 1]) if (Math.random() < .62) {          // les ailes s'ouvrent, puis se replient vers le haut
            const op = Math.min(1, (s - .06) / .3), q = Math.random() ** .8 * op, feather = Math.random(), lift = Math.sin(Math.min(1, s / D) * Math.PI) * .35;
            flame(gx + d * U * (.28 + 1.55 * q), gy - U * (.5 + (1.25 + lift) * Math.sin(q * 2.2) - feather * .55 * Math.sin(q * 2.6)), d * U * .55, -U * rnd(.05, .5) + feather * U * .5, U * rnd(.06, .13) * (1.25 - .6 * q), rnd(.3, .55), q * 9 + 2);
          }
        }
      }
      if (s < .5) glow(WHITE, gx, gy - U * .45, U * (.5 + s * 4), Math.max(0, 1 - s / .32) ** 2 * .8 * soft);          // l'éclat
      glow(WARM, gx, gy - U * .45, U * (1.2 + Math.min(1, s * 2) * .6), Math.max(0, 1 - s / 1.4) * .5 * soft);
    }
    for (let i = fire.length - 1; i >= 0; i--) {                     // le feu : blanc, puis le cœur, puis l'accent, puis il s'assombrit
      const f = fire[i]; f.b += dt; const q = f.b / f.life; if (q >= 1) { fire.splice(i, 1); continue; }
      const drag = Math.exp(-2.6 * dt); f.vx = f.vx * drag + Math.sin(f.y / U * 7 + now * .011) * U * 2.4 * dt; f.vy = f.vy * drag - U * .5 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      const sp = q < .07 ? WHITE : RAIN ? RAIN[((f.hue + now * .004) % 12 + 12) % 12 | 0] : q < .38 ? HOT : q < .78 ? WARM : DEEP;
      glow(sp, f.x, f.y, f.r * (.75 + .7 * Math.sin(Math.min(1, q * 1.25) * Math.PI)), (1 - q) ** .8 * .4 * soft);
    }
    ctx.lineCap = 'round';
    for (let i = sparks.length - 1; i >= 0; i--) {                   // les étincelles filent et retombent
      const o = sparks[i], q = (now - o.b) / o.du; if (q >= 1) { sparks.splice(i, 1); continue; }
      const drag = Math.exp(-1.5 * dt); o.vx *= drag; o.vy = o.vy * drag + U * 4.6 * dt; o.x += o.vx * dt; o.y += o.vy * dt;
      ctx.globalAlpha = (1 - q) ** .6; ctx.lineWidth = U * o.w * (1 - q * .6); ctx.strokeStyle = RAIN ? `hsl(${o.h * 30} 100% 70%)` : rgba(q < .3 ? [255, 250, 235] : o.h % 2 ? K : A, 1);
      ctx.beginPath(); ctx.moveTo(o.x - o.vx * .028, o.y - o.vy * .028); ctx.lineTo(o.x, o.y); ctx.stroke();
    }
    for (let i = stars.length - 1; i >= 0; i--) {                    // les étoiles s'éloignent en tournant et scintillent
      const o = stars[i], q = (now - o.b) / o.du; if (q >= 1) { stars.splice(i, 1); continue; } if (q < 0) continue;
      const drag = Math.exp(-2 * dt); o.vx *= drag; o.vy = o.vy * drag + U * .25 * dt; o.x += o.vx * dt; o.y += o.vy * dt;
      ctx.globalAlpha = Math.min(1, q * 8) * (1 - q) * (.65 + .35 * Math.sin(now * .02 + o.h)); ctx.fillStyle = RAIN ? `hsl(${o.h * 30} 100% 74%)` : rgba(o.h % 2 ? K : [255, 255, 255], 1);
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.sp * q); star(0, 0, o.r * (1.2 - .5 * q)); ctx.restore();
    }
    for (let i = waves.length - 1; i >= 0; i--) {                    // les ondes au sol
      const o = waves[i], q = (now - o.b) / (o.k > 2 ? 620 : 420); if (q >= 1) { waves.splice(i, 1); continue; }
      const r = U * (.15 + (1 - (1 - q) ** 3) * .75 * o.k); ctx.globalAlpha = (1 - q) * .8; ctx.lineWidth = U * .022 * (1 - q) * Math.min(2, 1 + o.k * .3); ctx.strokeStyle = rgba(K, 1);
      ctx.beginPath(); ctx.ellipse(gx, gy, r, r * .24, 0, 0, TAU); ctx.stroke();
    }
    requestAnimationFrame(draw);
  };
  draw(t0);
}
let streakT, sf = null;
function showStreakUp(prev, n) {
  const got = reachGoals(n), evolve = flameEvolves(prev, n), fl = flameOf(n), milestone = R.MILESTONES.includes(n) || got.length || evolve;
  const fx = blazeOf(n, evolve);
  const msg = R.MILESTONES.includes(n) ? R.cheer('streak', { name: S.profile.name, n }, n)
    : n === 1 ? 'reviens demain pour faire grandir ta flamme.' : 'reviens demain, sinon ta série repart à zéro.';
  const goal = got.length
    ? `<div class="sf-goal won">${ico('Coin')}<span><b>palier de ${got[got.length - 1].n} jours atteint</b><small>+${coinTxt(got.reduce((a, g) => a + g.c, 0))} · ${got.length > 1 ? `${got.length} coffres` : 'un coffre'}</small></span></div>`
    : '';
  const evoCard = evolve ? `<div class="sf-goal won sf-evo"><span class="sf-evo-f">${flameSvg()}</span><span><b>ta flamme a évolué !</b><small>${esc(fl.name)} · prochaine à ${nextFlame(n).n} jours</small></span></div>` : '';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const body = $('#streakBody');
  body.className = 'sf';
  setFt(body, evolve ? prev : n);                 // jour d'évolution : la flamme d'avant est là, et se transforme sous nos yeux
  body.style.setProperty('--hit', `${(fx.ms + HOLD) / 1000}s`);   // le nombre bascule à l'embrasement
  if (fx.shake) body.classList.add('shake');
  body.innerHTML = `${evolve ? '<i class="sf-veil"></i>' : ''}
    <div class="sf-top">
      <div class="sf-fw" id="sfFw">
        <div class="sf-flame" id="sfFlame">
          ${fx.pillar ? `<i class="sf-pillar" data-ft="${fl.k}"></i>` : ''}<i class="sf-shadow"></i>${FL_DECO}<span class="sf-rings">${'<i></i>'.repeat(fx.ring || 0)}</span>${flameSvg(evolve ? 'sf-fire hot' : 'sf-fire')}
        </div>
        <div class="sf-count"><span class="su-roll"><b>${prev}</b><b>${n}</b></span></div>
        <p class="sf-label">${plural(n, 'jour de série', 'jours de série')}</p>
        ${evolve ? `<p class="sf-cue" aria-hidden="true">ta flamme évolue…</p><p class="sf-name${fl.name.length > 20 ? ' long' : ''}">${esc(fl.name)}</p>` : ''}
      </div>
      <div class="sf-done">
        <div class="sf-card">${weekRow(true)}<p class="sf-msg">${esc(msg)}</p></div>
        ${evoCard}${goal}
      </div>
    </div>
    <button class="pill solid wide sf-ok" id="streakOk">continuer</button>${milestone ? confettiHTML(46) : ''}<canvas class="sf-cv" aria-hidden="true"></canvas>${fx.flash ? '<i class="sf-flash"></i>' : ''}`;
  const dlg = $('#dlgStreak');
  if (dlg.open) dlg.close();
  dlg.classList.toggle('milestone', !!milestone);
  sf = { got, milestone: !!milestone, n, prev, evolve, fx };
  dlg.showModal();
  haptic('light');
  clearTimeout(streakT);
  streakT = setTimeout(sfPlay, calm.matches ? 0 : 400);   // l'écran apparaît (le nombre d'hier, pas encore de flamme), puis tout se lance
}
// Vibrations et sons calés sur l'animation (annulés si l'écran se ferme).
let sfHxT = [];
const sfHx = (ms, kind) => sfHxT.push(setTimeout(() => { if (sf) haptic(kind); }, ms));
const sfAt = (ms, fn) => sfHxT.push(setTimeout(() => { if (sf) fn(); }, ms));
// Tout se joue seul : la braise se charge, la flamme s'embrase pendant que le nombre bascule, le libellé apparaît, puis
// tout remonte pour laisser place à la carte de la semaine, où aujourd'hui se coche.
function sfPlay() {
  if (!sf) return;
  const body = $('#streakBody'), fw = $('#sfFw'), fire = body.querySelector('.sf-fire'), k = flameOf(sf.n).k;
  if (calm.matches) { setFt(body, sf.n); fire.classList.add('hot'); body.classList.add('play', 'snap', 'titled', 'show', 'go'); haptic(sf.milestone ? 'party' : 'success'); return; }
  const fx = sf.fx, HIT = fx.ms + HOLD, END = HIT + (sf.evolve ? 1500 : 0);   // évolution : le temps de lire le nouveau nom
  body.classList.add('play');
  if (sf.evolve) body.classList.add('evo');
  runBlaze(body.querySelector('.sf-cv'), fire, fx, k, flameOf(sf.prev).k);
  sfHx(0, [8]);                                            // elle s'affaisse (ou s'élève, si elle évolue)
  if (sf.evolve) {
    LIVE.gust(fire, .8);
    for (let i = 0; i < EVO_FLIPS; i++) sfAt(evoFlipAt(fx.ms, i), () => { sfx('morph', i); haptic([5 + i * 2]); });   // à chaque bascule
    sfAt(fx.ms * .9, () => sfx('rise', 1));                // elle se condense
    sfAt(HIT + 420, () => body.classList.add('named'));
    sfAt(END + 700, () => body.classList.remove('named'));
  } else for (let i = 0; i < fx.beats; i++) {                     // la braise bat, de plus en plus fort et de plus en plus aigu
    const q = (i + 1) / fx.beats, at = fx.ms * (.42 + .5 * i / Math.max(1, fx.beats - 1));
    sfAt(at, () => { sfx('rise', q); haptic([4 + Math.round(10 * q)]); });
  }
  sfAt(HIT, () => {                                        // l'embrasement : la flamme (la nouvelle, si elle évolue) se dresse
    if (sf.evolve) { setFt(body, sf.n); body.classList.remove('evo'); body.classList.add('evolved'); }
    body.classList.add('boom'); fire.classList.add('hot'); LIVE.gust(fire, 1.6);
    sfx(sf.evolve ? 'evolved' : 'streak'); haptic('ignite');
    if (k >= 2 || sf.evolve) sfx('slam');
    if (k >= 4) sfHx(120, 'heavy');
  });
  sfAt(HIT + 170, () => body.classList.add('up'));         // dressée : le brasier passe derrière elle
  sfAt(END + 760, () => body.classList.add('titled'));     // « jours de série »
  sfAt(END + 1150, () => {                                 // tout remonte, la carte de la semaine arrive
    const y0 = fw.getBoundingClientRect().top;
    body.classList.add('show');
    const dy = y0 - fw.getBoundingClientRect().top;
    if (dy) {
      fw.style.transition = 'none'; fw.style.transform = `translateY(${dy}px)`;
      void fw.offsetWidth;
      fw.style.transition = 'transform .6s cubic-bezier(.3, .7, .2, 1)'; fw.style.transform = '';
    }
    haptic([6]);
  });
  sfAt(END + 1600, () => {                                   // aujourd'hui se coche : la pastille tombe en tournoyant
    body.classList.add('go');
    sfAt(280, () => sfx('later'));
    [520, 680, 840, 1000].forEach((d, k) => sfHx(d, [4 + k * 3]));
    sfAt(1060, () => sfx('knock', 2));
    sfHx(1060, 'heavy');
    sfHx(1480, [10]);
    sfHx(1520, sf.milestone ? 'party' : 'success');
    sfAt(500, () => { if (sf.got.length) sfx('harvest'); });
  });
}
function bindStreakUp() {
  const dlg = $('#dlgStreak'), body = $('#streakBody');
  body.addEventListener('click', e => { if (e.target.closest('#streakOk')) dlg.close(); });
  dlg.addEventListener('close', () => { clearTimeout(streakT); sfHxT.forEach(clearTimeout); sfHxT = []; sf = null; body.className = 'sf'; if (sub === 'streakPage') renderStreakPage(); maybeDay(300); });
}

/* ============================== Coffres & boost d'xp ============================== */
// Boost d'xp : toutes les récoltes sont multipliées tant qu'il dure (cumulable, 24 h au plus).
const boostX = () => S.boost.until > Date.now() ? S.boost.x : 1;
function addBoost(min, x = 2) {
  const now = Date.now(), from = boostX() > 1 ? S.boost.until : now;
  S.boost = { x, until: Math.min(from + min * 60000, now + 864e5) };
}
function fmtLeft(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + pad(m % 60) : ''}`;
}
function renderBoost() {
  const c = $('#boostChip'), m = boostX();
  c.hidden = m < 2;
  if (m > 1) { c.innerHTML = `${ico('Bolt')}×${m} · ${fmtLeft(S.boost.until - Date.now())}`; c.title = `boost d'xp ×${m}`; }
}
// Toutes les 15 s : le compte à rebours avance ; à la fin du boost, tout revient à ×1.
function tickBoost() {
  if (!S.boost.until) return;
  if (S.boost.until <= Date.now()) { S.boost = { x: 1, until: 0 }; save(); render(); toast('boost d’xp terminé'); }
  else renderBoost();
}

// Icône d'un coffre en une seule couleur (petites tailles), selon sa rareté ; en couleurs : chestArt.
const CHEST_ICO = { commun: 'ChestRare', rare: 'ChestEpic', epique: 'ChestLegend' };
const chestIco = (cls = '', rar = 'commun') => ico(CHEST_ICO[rar] || CHEST_ICO.commun, ('chest-ico ' + cls).trim());
let chestAuto = false, dayAuto = false, ch = null, chT = [];
// Un coffre gagné attend son tour ; un coffre acheté (rareté choisie) passe devant pour s'ouvrir tout de suite.
function giveChest(rar) {
  if (S.chests.length >= CHEST_MAX) return false;
  if (rar) S.chests.unshift(rar); else S.chests.push('commun');
  return true;
}
// Coffre de la journée : une fois par jour, quand toutes les tâches du jour sont cochées.
function dayChest(ds) {
  if (ds !== today() || S.chestDay === ds) return false;
  const items = S.tasks.filter(t => occursOn(t, ds));
  if (!items.length || !items.every(t => t.done[ds])) return false;
  S.chestDay = ds; dayAuto = true;
  if (giveChest()) chestAuto = true;
  save(); renderChest();
  return true;
}
// Ouverture automatique d'un coffre gagné, quand rien d'autre n'est affiché (pas pendant le tuto).
function maybeChest(delay = 0) {
  if (!chestAuto || !S.chests.length || S.tuto !== 1) return;
  setTimeout(() => {
    if (!chestAuto || document.querySelector('dialog[open]')) return;
    chestAuto = false; openChest();
  }, delay);
}
/* ---- Journée terminée : toutes les tâches du jour sont cochées.
   Le titre s'électrise, trois cartes tombent l'une après l'autre (xp, tâches, série) et leurs nombres défilent,
   puis les confettis et la mascotte. Le coffre du jour s'ouvre ensuite. */
const DAY_MSG = ['tout est coché. belle journée !', 'journée parfaite. tu peux souffler.', 'rien ne t’a échappé aujourd’hui.', 'liste vide, esprit léger.', 'c’est plié pour aujourd’hui. bravo !'];
let dyT = [];
function maybeDay(delay = 0) {
  if (!dayAuto) return maybeChest(delay);
  if (S.tuto !== 1) { dayAuto = false; return maybeChest(delay); }
  setTimeout(() => {
    if (!dayAuto || document.querySelector('dialog[open]')) return;
    dayAuto = false; showDay();
  }, delay);
}
function showDay() {
  const td = today(), done = S.tasks.filter(t => occursOn(t, td) && t.done[td]).length, fast = calm.matches;
  const cards = [['Xp', 'xp', S.rewards.filter(r => r.date === td).reduce((a, r) => a + r.amount, 0)], ['Check', plural(done, 'tâche', 'tâches'), done], ['Flame', 'série', currentStreak()]];
  const zap = (a, d) => `<svg class="dy-zap" viewBox="0 0 20 40" style="--a:${a}deg;--d:${d}s" aria-hidden="true"><path d="M13 2 5 19h9L6 38" pathLength="100"/></svg>`;
  const body = $('#dayBody'), dlg = $('#dlgDay');
  body.className = 'dy';
  body.innerHTML = `
    <div class="dy-top">
      <h2 class="dy-title"><span class="dy-zaps l">${zap(-35, .35)}${zap(-70, .45)}${zap(-105, .4)}</span><span class="dy-t">journée<br>terminée !</span><span class="dy-zaps r">${zap(35, .4)}${zap(70, .5)}${zap(105, .45)}</span></h2>
      <div class="dy-cards">${cards.map(([ic, l, v], i) => `<div class="dy-card" style="--i:${i}"><b>${l}</b><span>${ico(ic)}<em data-n="${v}">0</em></span></div>`).join('')}</div>
      ${mzRow('happy', 'dy-mz', 'jump')}
    </div>
    <button class="pill solid wide dy-ok" id="dayOk">continuer</button>${confettiHTML(44)}`;
  dyT.forEach(clearTimeout); dyT = [];
  const at = (ms, fn) => dyT.push(setTimeout(() => { if (dlg.open) fn(); }, fast ? 0 : ms));
  dlg.showModal();
  haptic([14]); sfx('up', false);
  at(380, () => haptic([8, 30, 8, 30, 8]));                                   // les éclairs
  body.querySelectorAll('.dy-card').forEach((c, i) => at(700 + i * 260, () => {   // chaque carte atterrit, son nombre défile
    haptic([18]); sfx('knock', i);
    const em = c.querySelector('em'); countUp(em, +em.dataset.n, 650);
  }));
  at(1750, () => { body.classList.add('go'); haptic('party'); sfx('harvest'); });
  mzShow(body.querySelector('.mz-row'), DAY_MSG[Math.floor(Date.now() / 864e5) % DAY_MSG.length], fast ? 0 : 2000);
  requestAnimationFrame(() => body.classList.add('in'));
}
function bindDay() {
  const dlg = $('#dlgDay');
  $('#dayBody').addEventListener('click', e => { if (e.target.closest('#dayOk')) dlg.close(); });
  dlg.addEventListener('close', () => { dyT.forEach(clearTimeout); dyT = []; $('#dayBody').className = 'dy'; maybeChest(300); });
}

/* ---- Récolte de l'xp : dès qu'une tâche est finie, une page plein écran s'ouvre. Une grosse bulle d'xp à maintenir
   appuyée : son anneau se charge, elle éclate, l'xp file vers la jauge du rang qui se remplit, puis la mascotte dit un mot.
   « plus tard » : l'xp reste à récolter dans la liste. Le reste (série, journée terminée, coffre) suit à la fermeture. */
let xr = null, xrT = [];
const xpOf = (tid, ds) => S.rewards.filter(r => !r.claimed && r.date === ds && (r.tid === tid || r.tid === 'streak'));
const rankPct = xp => { const i = rankIndex(xp), cur = RANKS[i], next = RANKS[i + 1]; return next ? Math.min(100, Math.max(0, (xp - cur.xp) / (next.xp - cur.xp) * 100)) : 100; };
const nfr = n => n.toLocaleString('fr-FR');
const xrAt = (ms, fn) => { const me = xr; xrT.push(setTimeout(() => { if (xr && xr === me) fn(); }, ms)); };
// Écran de fin de niveau : les gains s'additionnent ligne par ligne, puis un toucher envoie l'xp dans la jauge.
function openXp(t, ds, then) {
  const list = xpOf(t.id, ds);
  if (xr || S.tuto !== 1 || !list.length || document.querySelector('dialog[open]')) { then(); return; }   // une page à la fois
  const m = boostX(), base = list.reduce((a, r) => a + r.amount, 0), sum = base * m;
  const own = list.filter(r => r.tid === t.id).reduce((a, r) => a + r.amount, 0), st = base - own;
  const sl = list.find(r => r.tid === 'streak'), n = sl && (String(sl.label).match(/\d+/) || [])[0];
  const i = rankIndex(S.xp), next = RANKS[i + 1];
  const rows = [{ ic: 'Check', l: esc(t.title), v: own }];
  if (st) rows.push({ ic: 'Flame', l: `série${n ? ` · ${n} j` : ''}`, v: st });
  if (m > 1) rows.push({ ic: 'Bolt', l: 'boost', x: m });
  const me = xr = { tid: t.id, ds, then, phase: 'intro', from: S.xp, ri: i, sum, rows };
  const body = $('#xpBody');
  body.className = 'xr';
  body.innerHTML = `
    <h2 class="xr-h">bien joué !</h2>
    <div class="xr-mid">
      <ul class="xr-rows">${rows.map(r => `<li class="${r.x ? 'x2' : ''}"><span class="xr-l">${ico(r.ic)}<span>${r.l}</span></span><b>${r.x ? '×' + r.x : '+' + nfr(r.v)}</b></li>`).join('')}</ul>
      <div class="xr-sum" id="xrSum"><b>+${nfr(sum)}</b><span>xp</span></div>
      <div class="xr-gauge">
        ${rankBadge(i, 'xr-rb')}
        <div class="xr-bar" id="xrBar"><i id="xrFill" style="width:${rankPct(S.xp).toFixed(1)}%"></i></div>
        <span class="xr-next">${next ? next.name : ''}</span>
      </div>
      <p class="xr-total"><b id="xrNow">${nfr(S.xp)}</b> xp</p>
    </div>
    <div class="xr-foot"><button class="pill wide solid xr-go" id="xrGo">récolter</button><button class="xr-later" id="xrOk">plus tard</button></div>
    <div class="xr-fly" aria-hidden="true"></div>`;
  setTimeout(() => {
    if (xr !== me) return;
    if (document.querySelector('dialog[open]')) { xr = null; me.then(); return; }
    $('#dlgXp').showModal();
    if (calm.matches) { xrSkip(); return; }
    requestAnimationFrame(() => { body.classList.add('in'); haptic('medium'); sfx('pop'); });
    const lis = body.querySelectorAll('.xr-rows li');
    rows.forEach((r, k) => xrAt(420 + k * 330, () => {          // chaque gain arrive et compte jusqu'à sa valeur
      lis[k].classList.add('on');
      if (r.x) { haptic('heavy'); sfx('up', false); }
      else { countFrom(lis[k].querySelector('b'), 0, r.v, 300, '+'); haptic([8, 40, 8]); sfx('pass', 2 + k * 2); }
    }));
    const at = 420 + rows.length * 330 + 120;
    xrAt(at, () => {                                             // le total s'abat
      $('#xrSum').classList.add('on'); countFrom($('#xrSum b'), 0, sum, 380, '+');
      xrAt(200, () => { body.classList.add('shake'); haptic('heavy'); sfx('achv'); });
    });
    xrAt(at + 620, () => { body.classList.add('ready'); me.phase = 'ready'; });
  }, calm.matches ? 0 : 560);                                  // le trait finit de rayer la tâche
}
// Un toucher pendant l'arrivée des lignes : tout s'affiche d'un coup.
function xrSkip() {
  if (!xr || xr.phase !== 'intro') return;
  xrT.forEach(clearTimeout); xrT = [];
  const body = $('#xpBody');
  body.classList.add('snap', 'in', 'ready'); body.classList.remove('shake');
  body.querySelectorAll('.xr-rows li').forEach((li, k) => { li.classList.add('on'); const r = xr.rows[k]; li.querySelector('b').textContent = r.x ? '×' + r.x : '+' + nfr(r.v); });
  $('#xrSum').classList.add('on'); $('#xrSum b').textContent = '+' + nfr(xr.sum);
  xr.phase = 'ready';
}
// Un nombre qui défile d'une valeur à une autre.
function countFrom(el, from, to, ms, pre = '') {
  if (!el) return;
  if (calm.matches) { el.textContent = pre + nfr(to); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms); el.textContent = pre + nfr(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// « récolter » : l'xp part en billes qui vont remplir la jauge, une par une.
function xrHarvest() {
  const x = xr;
  if (!x || x.phase !== 'ready') return;
  const list = xpOf(x.tid, x.ds);
  if (!list.length) { $('#dlgXp').close(); return; }
  const m = boostX(), sum = list.reduce((a, r) => a + r.amount, 0) * m;
  claimRewards(list, m);                                       // comme la récolte de la liste
  S.xp += sum; S.xpLog[today()] = (S.xpLog[today()] || 0) + sum;
  save(); render();
  x.phase = 'fly'; x.to = S.xp; x.ri2 = rankIndex(S.xp);
  const body = $('#xpBody'), up = x.ri2 > x.ri, fill = $('#xrFill'), bar = $('#xrBar'), now = $('#xrNow');
  const p0 = rankPct(x.from), p1 = up ? 100 : rankPct(x.to);
  body.classList.add('fly'); haptic('medium'); sfx('add');
  if (calm.matches) { fill.style.width = p1.toFixed(1) + '%'; now.textContent = nfr(x.to); xrDone(up); return; }
  const N = Math.max(10, Math.min(26, Math.round(sum / 3)));
  const box = body.getBoundingClientRect(), src = $('#xrSum b').getBoundingClientRect(), dst = bar.getBoundingClientRect();
  const sx0 = src.left + src.width / 2 - box.left, sy = src.top + src.height / 2 - box.top, ey = dst.top + dst.height / 2 - box.top;
  const layer = body.querySelector('.xr-fly'), rnd = (a, b) => a + Math.random() * (b - a);
  for (let k = 0; k < N; k++) {
    const p = p0 + (p1 - p0) * (k + 1) / N, val = x.from + Math.round(sum * (k + 1) / N);
    const delay = k * 48, dur = rnd(560, 760);
    const sx = sx0 + rnd(-src.width / 3, src.width / 3), ex = dst.left + dst.width * p / 100 - box.left;
    const cx = sx + rnd(-110, 110), cy = sy - rnd(50, 150);    // elles jaillissent vers le haut, puis plongent dans la jauge
    const b = document.createElement('i');
    if (k % 4 === 3) b.className = 's';
    layer.appendChild(b);
    b.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(0)`, easing: 'cubic-bezier(.2, .8, .4, 1)' },
      { transform: `translate(${cx}px, ${cy}px) scale(1.4)`, offset: .38, easing: 'cubic-bezier(.6, 0, .9, .5)' },
      { transform: `translate(${ex}px, ${ey}px) scale(.5)` }
    ], { duration: dur, delay, fill: 'both' }).onfinish = () => b.remove();
    xrAt(delay + dur, () => {
      fill.style.width = p.toFixed(1) + '%'; now.textContent = nfr(val);
      bar.classList.remove('bump'); void bar.offsetWidth; bar.classList.add('bump');
      haptic([4 + (k % 3) * 3]); sfx('pass', Math.min(8, Math.floor(k * 9 / N)));
      if (k === N - 1) xrDone(up);
    });
  }
}
function xrDone(up) {
  if (!xr) return;
  const body = $('#xpBody');
  $('#xrFill').style.width = (up ? 100 : rankPct(xr.to)).toFixed(1) + '%'; $('#xrNow').textContent = nfr(xr.to);
  xr.phase = 'done'; body.classList.add('done');
  if (up) body.classList.add('full');
  haptic(up ? 'heavy' : 'success'); sfx('harvest');
  $('#xrGo').textContent = 'continuer';
}
function bindXp() {
  const dlg = $('#dlgXp');
  $('#xpBody').addEventListener('click', e => {
    if (!xr) return;
    if (xr.phase === 'intro') { xrSkip(); return; }
    if (e.target.closest('#xrOk')) dlg.close();
    else if (e.target.closest('#xrGo')) { if (xr.phase === 'done') dlg.close(); else xrHarvest(); }
  });
  dlg.addEventListener('close', () => {
    xrT.forEach(clearTimeout); xrT = [];
    const x = xr; xr = null; $('#xpBody').className = 'xr';
    if (!x) return;
    if (x.phase === 'fly' || x.phase === 'done') {
      lbSoon();                                                  // xp récoltée : peut-être un rappel du classement
      if (x.ri2 > x.ri) {                                       // nouveau rang : son écran d'abord, puis la suite (série, journée…)
        setTimeout(() => { showRankUp(x.ri2, x.ri); $('#dlgRankUp').addEventListener('close', () => x.then(), { once: true }); }, calm.matches ? 0 : 250);
        return;
      }
    }
    x.then();
  });
}

/* ---- Dégel : un gel vient de sauver la série. La flamme est prise dans la glace ; on touche pour la libérer :
   la glace se fend à chaque coup, éclate au dernier, la flamme renaît dans un éclair, puis les confettis et la mascotte. */
let tw = null, twT = [], thawWant = 0, thawNext = null;
function maybeThaw() {
  const n = thawWant; thawWant = 0;
  if (!n) return;
  if (S.tuto === 1 && !document.querySelector('dialog[open]')) return showThaw(n);
  const cur = currentStreak();
  toast(`${n > 1 ? `${n} gels utilisés` : 'gel utilisé'} · ta série de ${cur} ${plural(cur, 'jour', 'jours')} est sauve`);
  if (thawNext) { const f = thawNext; thawNext = null; setTimeout(f, 4000); }
}
function showThaw(n) {
  const body = $('#thawBody'), dlg = $('#dlgThaw'), cur = currentStreak(), rnd = (a, b) => a + Math.random() * (b - a);
  const cracks = ['M50 52 L42 36 L46 24 L38 10', 'M50 52 L64 44 L72 47 L88 36', 'M50 52 L56 66 L52 78 L60 92', 'M50 52 L35 58 L26 54 L12 64', 'M50 52 L60 32 L70 22', 'M50 52 L40 72 L30 86']
    .map(d => `<path d="${d}" pathLength="100"/>`).join('');
  const shards = Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2 + rnd(-.2, .2), d = rnd(8, 13);
    return `<i style="--dx:${(Math.cos(a) * d).toFixed(1)}rem;--dy:${(Math.sin(a) * d + 3).toFixed(1)}rem;--r:${rnd(-260, 260).toFixed(0)}deg;--w:${rnd(.9, 1.8).toFixed(2)}rem;--t:${rnd(0, .08).toFixed(2)}s"></i>`; }).join('');
  const sparks = Array.from({ length: 16 }, (_, k) => `<i class="${k % 3 ? '' : 'star'}" style="--a:${(k * 22.5 + rnd(-8, 8)).toFixed(0)}deg;--d:${rnd(5, 9).toFixed(1)}rem;--s:${rnd(.25, .55).toFixed(2)}rem;--t:${rnd(0, .12).toFixed(2)}s"></i>`).join('');
  body.className = 'tw';
  body.style.setProperty('--k', 0);
  body.innerHTML = `
    <div class="tw-top">
      <div class="tw-stage" aria-hidden="true">
        <i class="tw-rays"></i><i class="tw-glow"></i>
        <div class="tw-fire">${flameSvg()}</div>
        <div class="tw-ice"><span class="tw-frozen"><svg class="ff" viewBox="0 0 100 120"><path class="ff-o" d="${flamePath(FLAME.out)}"/><path class="ff-c" d="${flamePath(FLAME.core)}"/></svg></span><i class="tw-frost"></i><svg class="tw-cracks" viewBox="0 0 100 100">${cracks}</svg></div>
        <div class="tw-shards">${shards}</div><span class="tw-burst">${sparks}</span>
      </div>
      <div class="tw-count"><b>${cur}</b><span>${plural(cur, 'jour de série', 'jours de série')}</span></div>
      <p class="tw-hint" id="twHint">touche pour dégeler</p>
      ${mzRow('happy', 'tw-mz', 'cold')}
    </div>
    <button class="pill solid wide tw-ok" id="thawOk">continuer</button>${confettiHTML(36)}`;
  tw = { taps: 0, need: 3, done: false, msg: n > 1 ? `ouf ! ${n} gels ont protégé ta flamme.` : 'ouf ! ton gel a protégé ta flamme.' };
  twT.forEach(clearTimeout); twT = [];
  dlg.showModal();
  haptic('light');
}
function tapThaw() {
  if (!tw || tw.done) return;
  const body = $('#thawBody');
  tw.taps++;
  body.style.setProperty('--k', (tw.taps / tw.need).toFixed(3));
  if (tw.taps >= tw.need) return meltThaw();
  body.classList.remove('hit'); void body.offsetWidth; body.classList.add('hit');
  haptic(tw.taps > 1 ? 'medium' : 'light'); sfx('crack', tw.taps);
}
function meltThaw() {
  tw.done = true;
  const body = $('#thawBody'), fast = calm.matches;
  const at = (ms, fn) => twT.push(setTimeout(() => { if (tw) fn(); }, fast ? 0 : ms));
  body.classList.remove('hit'); body.classList.add('melt');           // la glace éclate
  haptic([60]); sfx('shatter');
  at(320, () => { body.classList.add('lit'); haptic('ignite'); sfx('streak'); });   // la flamme renaît
  at(1100, () => { body.classList.add('go'); haptic('success'); });
  mzShow(body.querySelector('.mz-row'), tw.msg, fast ? 0 : 1500);
}
function bindThaw() {
  const dlg = $('#dlgThaw'), body = $('#thawBody');
  body.addEventListener('click', e => {
    if (e.target.closest('#thawOk')) return dlg.close();
    tapThaw();                                             // toucher n'importe où frappe la glace
  });
  dlg.addEventListener('keydown', e => { if (tw && !tw.done && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapThaw(); } });
  dlg.addEventListener('close', () => {
    twT.forEach(clearTimeout); twT = []; tw = null;
    if (sub === 'streakPage') renderStreakPage();
    if (thawNext) { const f = thawNext; thawNext = null; setTimeout(f, 600); }
  });
}

function renderChest() {
  const n = S.chests.length, b = $('#chestBtn');
  if (n) preChests();
  $('.tab[data-tab="shop"]').classList.toggle('ping', n > 0);   // un coffre attend dans la boutique
  if (!b) return;
  b.classList.toggle('ready', n > 0);
  b.innerHTML = n ? `
    <span class="cc-ico cc-chest">${chestArt(S.chests[0])}${n > 1 ? `<em>${n}</em>` : ''}</span>
    <span class="cc-txt"><b>${n > 1 ? `${n} coffres` : 'coffre'}</b></span>
    <span class="cc-go">ouvrir</span>` : `
    <span class="cc-ico cc-chest ${S.chestDay === today() ? '' : 'off'}">${chestArt('commun')}</span>
    <span class="cc-txt"><b>coffre du jour</b></span>${S.chestDay === today() ? `<span class="cc-done">${ico('Check')}</span>` : ''}`;
}

// Tirage d'un coffre : liste de lots { k, n }.
function lootOf(rar) {
  const c = CHEST[rar], pick = () => {
    let r = Math.random() * c.roll.reduce((a, x) => a + x[1], 0);
    for (const [k, w] of c.roll) { if ((r -= w) < 0) return k; }
    return c.roll[0][0];
  };
  const coins = () => ({ k: 'coins', n: c.coins[0] + Math.floor(Math.random() * (c.coins[1] - c.coins[0] + 1)) });
  const one = k => k === 'coins' ? coins() : k === 'xp' ? { k, n: c.xp } : k === 'boost' ? { k, n: c.boost } : { k, n: 1 };
  return c.extra ? [coins(), one(pick())] : [one(pick())];
}
// Les lots sont versés tout de suite (gel de série en trop → pièces).
function applyLoot(list, rar = 'commun') {
  return list.map(l => {
    if (l.k === 'freeze' && (S.premium || S.freezes >= FREEZE_MAX)) l = { k: 'xp', n: (CHEST[rar] || CHEST.commun).xp, conv: true };
    if (l.k === 'coins') S.coins += l.n;
    else if (l.k === 'xp') { S.xp += l.n; S.xpLog[today()] = (S.xpLog[today()] || 0) + l.n; }   // xp d'un coffre : hors classement
    else if (l.k === 'boost') { l.more = boostX() > 1; addBoost(l.n); }
    else if (l.k === 'freeze') { S.freezes++; l.used = useFreezes(false); }
    return l;
  });
}
// Écran de récompense : un lot à la fois, en grand, sur sa couleur. L'icône est remplie d'un dégradé (le gel garde son dessin).
const RW_FILL = { coins: ['#fff3b0', '#ffc23d', '#e8840f'], xp: ['#fff7c4', '#ffd84a', '#f29b10'], boost: ['#ffffff', '#fff1a6', '#ffc93c'] };
const RW_ICO = { coins: 'Coin', xp: 'Xp', boost: 'Bolt', freeze: 'Snow' };
function rwArt(l) {
  if (l.k === 'freeze') return SHOP_ART.freeze;
  const c = RW_FILL[l.k], id = 'rwf' + l.k;
  return `<svg class="rw-svg" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient></defs>
    <g fill="url(#${id})">${self.ICONS[RW_ICO[l.k]]}</g></svg>`;
}
// Le grand chiffre et la phrase, avec la partie importante mise en couleur.
function rwInfo(l) {
  const n = l.n.toLocaleString('fr-FR'), mins = l.n % 60 ? `les ${l.n} prochaines minutes` : l.n === 60 ? 'la prochaine heure' : `les ${l.n / 60} prochaines heures`;
  if (l.k === 'coins') return [`+${n}`, `bien joué ! <em>${n} pièces</em> à dépenser dans la boutique.`];
  if (l.k === 'xp') return [`+${n} xp`, l.conv ? `tes gels sont au max : il devient <em>${n} xp</em>.` : `bien joué ! tes <em>${n} xp</em> filent directement sur ta jauge.`];
  if (l.k === 'boost') return ['×2', l.more ? `ajouté à ton boost : ton xp compte double <em>${fmtLeft(l.n * 60000)} de plus</em>.` : `bien joué ! ton xp compte double pendant <em>${mins}</em>.`];
  return ['+1 gel', l.used ? `ton gel a servi tout de suite : <em>ta série est sauve</em>.` : `bien joué ! il protège ta série <em>pendant un jour</em> · ${S.freezes}/${FREEZE_MAX}.`];
}

/* ---- Les coffres, en vraie 3D ----
   Images rendues d'avance (dossier chests/) à partir des dessins ChestRare, ChestEpic et ChestLegend d'icons.js ;
   le modèle est dans tools/chests/. Une bande par rareté : 14 images, du couvercle fermé au couvercle ouvert. */
const CHEST_N = 14, CHEST_OPEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const chestKey = rar => CHEST[rar] ? rar : 'commun';
// Le même coffre en petit : fermé, ou ouvert (rubriques, toujours rare).
const chestArt = (rar, { open = false } = {}) => `<img class="chest-art" src="chests/${open ? 'commun-petit-ouvert' : chestKey(rar) + '-petit'}.webp" alt="" width="256" height="256" draggable="false">`;
// Le grand coffre : l'image voulue de sa bande. On garde les trois bandes chargées : il peut changer de rareté à chaque toucher.
const chestSvg = rar => `<i class="ch-fr" style="background-image:url(chests/${chestKey(rar)}.webp)"></i>`;
let chestPre = null, chestRaf = 0;
function preChests() {
  chestPre = chestPre || Object.keys(CHEST).map(r => { const im = new Image(); im.src = `chests/${r}.webp`; if (im.decode) im.decode().catch(() => {}); return im; });
}
function chestFrames(list, ms) {
  cancelAnimationFrame(chestRaf);
  const el = $('#chChest .ch-fr'), show = f => { el.style.backgroundPositionX = `${f / (CHEST_N - 1) * 100}%`; }, t0 = performance.now();
  if (!el) return;
  if (calm.matches) return show(list[list.length - 1]);
  const step = now => {
    const k = Math.min(1, Math.max(0, now - t0) / ms);
    show(list[Math.min(list.length - 1, Math.floor(k * list.length))]);
    if (k < 1 && el.isConnected) chestRaf = requestAnimationFrame(step);
  };
  step(t0);
}
const rand = (a, b) => a + Math.random() * (b - a);
// Écran du coffre : tout le fond à la couleur de la rareté, son nom en blanc en haut, le coffre au milieu dans une
// nuée d'étincelles qui scintillent et montent, « touche pour ouvrir ! » dessous.
function openChest() {
  if (!S.chests.length) return;
  preChests();
  const rar = S.chests[0], body = $('#chestBody'), dlg = $('#dlgChest');   // rare au départ, sauf un coffre acheté épique ou légendaire
  chT.forEach(clearTimeout); chT = [];
  body.className = `ch ${rar}`;
  body.style.animation = 'none'; void body.offsetWidth; body.style.animation = '';
  body.style.removeProperty('--dy');
  const sparks = Array.from({ length: 16 }, (_, i) => {
    const a = i / 16 * Math.PI * 2 + rand(-.2, .2), r = rand(.75, 1.2) * (wide.matches ? 1.5 : 1);
    return `<i class="ch-sp ${i % 3 ? '' : 'dr'}" style="--x:${(Math.cos(a) * 8.5 * r).toFixed(2)}rem;--y:${(Math.sin(a) * 7 * r).toFixed(2)}rem;--s:${rand(.45, 1).toFixed(2)};--du:${rand(1.8, 3.2).toFixed(2)}s;--de:-${rand(0, 3).toFixed(2)}s"></i>`;
  }).join('');
  body.innerHTML = `
    <p class="ch-rar" id="chRar">${CHEST[rar].name}</p>
    <div class="ch-stage" id="chStage" role="button" tabindex="0" aria-label="Ouvrir le coffre">
      <i class="ch-rays"></i><i class="ch-glow"></i><i class="ch-beam"></i>${sparks}
      <div class="ch-bob"><div class="chest" id="chChest">${chestSvg(rar)}</div></div>
      <i class="ch-shadow"></i>
    </div>
    <p class="ch-hint" id="chHint">touche pour ouvrir !</p>
    <div class="ch-dots" aria-hidden="true">${'<i></i>'.repeat(CHEST_TAPS)}</div>`;
  ch = { rar, open: false, taps: 0, rank: rankIndex(S.xp), loot: [], i: 0 };
  body.style.setProperty('--k', 0);
  if (!dlg.open) dlg.showModal();
  haptic('light');
}
// Il faut toucher plusieurs fois : à chaque coup le coffre sursaute un peu plus fort, le couvercle se soulève et la
// lumière filtre davantage ; chaque coup avant le dernier peut le faire monter d'un cran. Au dernier, il s'ouvre.
function tapChest() {
  if (!ch || ch.open) return;
  const body = $('#chestBody');
  ch.taps++;
  const k = ch.taps / CHEST_TAPS;
  body.style.setProperty('--k', k.toFixed(3));
  body.querySelectorAll('.ch-dots i').forEach((d, i) => d.classList.toggle('on', i < ch.taps));
  if (ch.taps >= CHEST_TAPS) return crackChest();
  const left = CHEST_TAPS - ch.taps;
  $('#chHint').textContent = left === 1 ? 'encore une fois !' : `encore ${left}`;
  if (CHEST_UP[ch.rar] && Math.random() < CHEST_UP[ch.rar]) return upgradeChest();
  body.classList.remove('hit', 'up'); void body.offsetWidth; body.classList.add('hit');
  chestFrames([[0, 1, 1, 1, 0], [0, 1, 2, 2, 1, 0], [0, 2, 3, 3, 2, 1, 0]][ch.taps - 1] || [0], 340);   // le couvercle se soulève, de plus en plus
  haptic(k > .5 ? 'medium' : 'light'); sfx('knock', ch.taps - 1);
}
// Le coffre monte d'un cran : éclair, le fond prend la couleur de la nouvelle rareté, le coffre change de matière et grandit.
function upgradeChest() {
  const body = $('#chestBody');
  ch.rar = CHEST_NEXT[ch.rar];
  body.classList.remove('hit', 'up', 'commun', 'rare', 'epique'); void body.offsetWidth;
  body.classList.add(ch.rar, 'up');
  cancelAnimationFrame(chestRaf); $('#chChest').innerHTML = chestSvg(ch.rar);
  $('#chRar').textContent = CHEST[ch.rar].name;
  burst($('#chChest'), { color: '#fff', n: 16, dist: 6, stars: .5 });
  haptic('success'); sfx('up', ch.rar === 'epique');
}
// Le coffre s'écrase, saute, le couvercle s'ouvre par le haut et une lumière dorée jaillit dans une gerbe d'étincelles ;
// aussitôt le premier lot en sort, pendant que le coffre quitte la page par le bas et que le fond prend sa couleur.
function crackChest() {
  ch.open = true;
  const body = $('#chestBody');
  const at = chAt;
  S.chests.shift();
  S.stats.chestsOpen = (S.stats.chestsOpen || 0) + 1;
  ch.loot = applyLoot(lootOf(ch.rar), ch.rar);
  save(); render();                                    // versé tout de suite : rien ne se perd si l'app se ferme
  body.classList.remove('hit', 'up'); body.classList.add('go', 'squash');
  haptic('medium');
  at(240, () => {
    body.classList.add('open'); chestFrames(CHEST_OPEN, 420);
    haptic('success'); sfx('chest');
    burst($('#chChest'), { color: '#fff', n: 24, dist: 8, stars: .6 });
  });
  at(560, () => showReward(0));                       // tout de suite : le lot sort, le coffre part, le fond change
  achv(5000);
}
const chAt = (ms, fn) => chT.push(setTimeout(() => { if (ch) fn(); }, calm.matches ? 0 : ms));
// Une récompense : des bulles à sa couleur montent du bas et recouvrent l'écran, puis le lot sort du coffre (caché
// derrière sa façade tant qu'il est dedans), monte jusqu'en haut, et son chiffre et sa phrase apparaissent dessous.
// Le premier lot sort du coffre, qui part en même temps par le bas ; les suivants montent du bas de l'écran.
// D'autres bulles, avec son icône, montent ensuite doucement derrière.
function showReward(i) {
  const body = $('#chestBody'), l = ch.loot[i];
  ch.i = i; ch.ready = false;
  const wipe = Array.from({ length: 10 }, (_, j) => `<i style="--x:${rand(5, 95).toFixed(0)}%;--y:${(100 - j / 9 * 100 + rand(-8, 8)).toFixed(0)}%;--s:${rand(50, 100).toFixed(0)}vmax;--t:${(j * .05 + rand(0, .04)).toFixed(2)}s"></i>`).join('');
  const bubs = Array.from({ length: 11 }, () => `<i class="rw-b" style="--x:${rand(-8, 92).toFixed(0)}%;--s:${rand(3, 8.5).toFixed(1)}rem;--du:${rand(7, 13).toFixed(1)}s;--de:-${rand(0, 12).toFixed(1)}s;--w:${rand(-1.5, 1.5).toFixed(1)}rem">${ico(RW_ICO[l.k])}</i>`).join('');
  body.querySelectorAll('.rw-fly:not(.gone), .rw-ui:not(.gone)').forEach(x => x.classList.add('gone'));   // le lot d'avant s'envole
  const olds = [...body.querySelectorAll('.rw-back, .rw-flyw, .rw-ui')];
  body.insertAdjacentHTML('beforeend', `<div class="rw-back lk-${l.k}"><div class="rw-wipe">${wipe}</div><div class="rw-bg"></div><div class="rw-bubs">${bubs}</div></div>`);
  chAt(1300, () => olds.forEach(x => x.remove()));
  sfx('bubbles'); haptic('light');
  chAt(i ? 380 : 0, () => emerge(l, i));
}
function emerge(l, i) {
  const body = $('#chestBody'), b = body.getBoundingClientRect(), c = $('#chChest').getBoundingClientRect();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, size = 8 * rem;
  const y1 = Math.max(size * .6, b.height * .25), cut = i ? b.height : c.top - b.top + c.height * .36, y0 = i ? b.height + size * .6 : cut + size * .55;
  body.style.setProperty('--iy', y1.toFixed(0) + 'px');
  body.insertAdjacentHTML('beforeend', `<div class="rw-flyw" style="clip-path:inset(0 0 ${(b.height - cut).toFixed(0)}px 0)">
    <div class="rw-fly lk-${l.k}" style="--y0:${y0.toFixed(0)}px;--y1:${y1.toFixed(0)}px"><div class="rw-art">${rwArt(l)}</div></div></div>`);
  sfx('pop'); haptic('medium');
  if (!i) { body.classList.add('drop'); sfx('jump', false); }                       // le coffre part aussitôt par le bas
  chAt(620, () => {
    burst(body.querySelector('.rw-fly:not(.gone) .rw-art'), { color: '#fff', n: 18, dist: 6, stars: .6 });
    sfx(l.k === 'coins' ? 'harvest' : 'xp'); haptic('success');
  });
  chAt(380, () => {
    const [val, txt] = rwInfo(l), last = i === ch.loot.length - 1, left = S.chests.length;
    const btns = !last ? `<button class="rw-ok" id="rwNext">continuer</button>`
      : left ? `<button class="rw-ok" id="chNext">coffre suivant · ${left}</button><button class="rw-later" id="chLater">plus tard</button>`
      : `<button class="rw-ok" id="chOk">continuer</button>`;
    body.insertAdjacentHTML('beforeend', `<div class="rw-ui lk-${l.k}" aria-live="polite">
      <div class="rw-in"><b class="rw-val">${val}</b><p class="rw-txt">${txt}</p></div><div class="rw-btns">${btns}</div></div>`);
    ch.ready = true;
  });
}
function bindChest() {
  const dlg = $('#dlgChest'), body = $('#chestBody');
  body.addEventListener('click', e => {
    if (e.target.closest('#rwNext')) { if (ch && ch.ready && ch.i < ch.loot.length - 1) { sfx('next'); showReward(ch.i + 1); } return; }
    if (e.target.closest('#chNext')) { sfx('next'); return openChest(); }
    if (e.target.closest('#chOk, #chLater')) return dlg.close();
    if (ch && !ch.open) tapChest();                      // toucher n'importe où ouvre le coffre
  });
  dlg.addEventListener('keydown', e => { if (ch && !ch.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapChest(); } });
  dlg.addEventListener('close', () => {
    chT.forEach(clearTimeout); chT = [];
    const r0 = ch ? ch.rank : rankIndex(S.xp), r1 = rankIndex(S.xp);
    ch = null; render();
    if (r1 > r0) setTimeout(() => showRankUp(r1, r0), 300);
  });
  $('#shopBody').addEventListener('click', e => {          // le coffre du jour est dans la boutique
    if (!e.target.closest('#chestBtn')) return;
    if (S.chests.length) { sfx('tab'); return openChest(); }
    toast(S.chestDay === today() ? 'coffre du jour déjà récupéré · reviens demain' : 'termine toutes tes tâches du jour pour gagner un coffre');
  });
}

// ---- Page « série » (en touchant la série) : flamme, compteur, semaine, record, gels et paliers.
function renderStreakPage() {
  goalsReady();
  const cur = currentStreak(), lit = S.log[today()] > 0 && cur > 0, ng = nextGoal(cur), fl = flameOf(cur), nf = nextFlame(cur);
  const evo = [...FLAMES.map((f, k) => ({ ...f, k })), ...(cur >= 365 ? [{ n: nf.n, name: nf.name, k: 6 }] : [{ n: 730, name: 'et chaque année', k: 6, more: true }])];
  const msg = lit ? 'ta flamme est allumée aujourd’hui.' : cur ? 'coche une tâche aujourd’hui pour garder ta série.' : 'coche une tâche pour allumer ta flamme.';
  $('#streakPageBody').innerHTML = `
    <nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button></nav>
    <div class="sp-hero ${lit ? 'lit' : ''}${ftCls(fl.k)}" data-ft="${fl.k}">
      <button class="sp-flame" aria-label="Toucher la flamme">${FL_DECO}${flameSvg()}</button>
      <div class="sp-num"><b>${cur}</b><span>${plural(cur, 'jour de série', 'jours de série')}</span><em class="sp-tier">${fl.name}</em></div>
    </div>
    <p class="sp-msg">${msg}</p>
    <div class="sp-card">${weekRow(false)}</div>
    <div class="sp-facts">
      <span><b>${bestStreak()}</b> ${plural(bestStreak(), 'jour', 'jours')} de record</span>
      <span>${ico('Snow')}<b>${S.premium ? '∞' : S.freezes}</b> ${plural(S.premium ? 2 : S.freezes, 'gel', 'gels')} de série</span>
    </div>
    <h2 class="rub-title">évolutions de la flamme</h2>
    <div class="sp-evos">${evo.map(f => {
      const on = cur >= f.n && !f.more, now = f.n === nf.n && !f.more, here = on && f.k === fl.k;
      return `<div class="sp-evo${on ? ' on' : ''}${here ? ' cur' : ''}${now ? ' next' : ''}${ftCls(f.k)}" data-ft="${f.k}">
        <span class="sp-evo-f">${f.k >= 4 ? FL_DECO : ''}${flameSvg()}</span><b>${esc(f.name)}</b>
        <small>${here ? 'ta flamme' : now ? `encore ${f.n - cur} ${plural(f.n - cur, 'jour', 'jours')}` : f.n ? `${f.n} jours` : 'dès le 1er jour'}</small>
      </div>`;
    }).join('')}</div>
    <h2 class="rub-title">paliers de série</h2>
    <div class="sp-goals">${GOALS.map(g => {
      const done = !!S.goals[g.n], now = !done && ng && g.n === ng.n;
      return `<div class="sp-goal ${done ? 'done' : ''} ${now ? 'now' : ''}">
        <b>${g.n} jours</b>
        <span>${done ? `${ico('Check')}${S.goals[g.n] === '-' ? 'déjà franchi' : 'atteint'}` : now ? `encore ${g.n - cur} ${plural(g.n - cur, 'jour', 'jours')} · <em>${ico('Coin')}+${g.c}</em>` : `<em>${ico('Coin')}+${g.c}</em>`}${done ? '' : `<em class="sp-chest">${chestIco()}</em>`}</span>
      </div>`;
    }).join('')}</div>`;
}
function openStreakPage() { renderStreakPage(); openSub('streakPage'); haptic('light'); }
// Toucher la flamme de la page série : elle sursaute et vibre (embrasement si la série est allumée aujourd'hui).
function pokeFlame(el) {
  const lit = el.closest('.sp-hero').classList.contains('lit');
  el.classList.remove('poke'); void el.offsetWidth; el.classList.add('poke');
  if (lit) LIVE.gust(el.querySelector('.ff'));
  haptic(lit ? 'ignite' : [12, 50, 12]); sfx(lit ? 'streak' : 'tab');
}

/* ============================== Succès ============================== */
// Heure de la dernière action : « aube » et « veilleur » en dépendent.
function stampHour() {
  const h = new Date().getHours();
  if (h >= 4 && h < 8) S.stats.am = (S.stats.am || 0) + 1;      // distinction « au chant du coq »
  if (h >= 4 && h < 7) S.stats.early = 1; else if (h >= 23 || h < 4) S.stats.night = 1; else if (h >= 12 && h < 14) S.stats.noon = 1;
}

// Sport : jours avec au moins une tâche sport faite (tâches actuelles) → max par jour, par semaine, et série.
function sportCtx() {
  const perDay = {};
  S.tasks.forEach(t => { if (t.cat === 'sport') for (const d in t.done) perDay[d] = (perDay[d] || 0) + 1; });
  const days = Object.keys(perDay).sort(), perWeek = {};
  days.forEach(d => { const w = addDays(d, -((parse(d).getDay() + 6) % 7)); perWeek[w] = (perWeek[w] || 0) + 1; });   // semaine du lundi
  let run = 0, best = 0, prev = null;
  days.forEach(d => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
  return { sportMaxDay: Math.max(0, ...Object.values(perDay)), sportWeek: Math.max(0, ...Object.values(perWeek)), sportRun: best };
}

function achCtx() {
  const td = today(), days = Object.keys(S.log).sort(), items = S.tasks.filter(t => occursOn(t, td));
  const perMonth = {};
  days.forEach(d => { perMonth[d.slice(0, 7)] = (perMonth[d.slice(0, 7)] || 0) + 1; });
  // Journées sans faute : au moins 3 tâches prévues ce jour-là, toutes faites.
  const perfectDays = days.filter(d => { const it = S.tasks.filter(t => occursOn(t, d)); return it.length >= 3 && it.every(t => t.done[d]); }).length;
  const p = S.profile;
  return {
    full: p.name && p.name !== 'Voyageur' && p.goal && p.avatar && (p.banner || p.bannerColor) ? 1 : 0,
    weekly: S.tasks.some(t => t.freq === 'weekly') ? 1 : 0, monthly: S.tasks.some(t => t.freq === 'monthly') ? 1 : 0,
    ahead: S.tasks.some(t => t.freq === 'once' && t.date > ymd(new Date(t.created))) ? 1 : 0,
    sugg: S.stats.sugg, noon: S.stats.noon, tried: S.stats.tried, read: Object.keys(S.read).length,
    rubFull: self.BearingTips && BearingTips.RUBRIQUES.some(r => r.tips.every(t => S.read[t.id])) ? 1 : 0,
    cats: S.stats.cats, sportEarly: S.stats.sportEarly, tagged: S.tasks.filter(t => t.cat).length, ...sportCtx(),
    splitN: S.tasks.filter(t => t.subs.length).length, recurN: S.tasks.filter(t => t.freq !== 'once').length,
    monthMax: Math.max(0, ...Object.values(perMonth)), perfectDays,
    weekends: days.filter(d => parse(d).getDay() === 6 && S.log[addDays(d, 1)] > 0).length,
    done: S.stats.done, subs: S.stats.subs, early: S.stats.early, night: S.stats.night,
    best: bestStreak(), active: days.length, maxDay: days.reduce((m, d) => Math.max(m, S.log[d]), 0),
    weekend: days.some(d => parse(d).getDay() === 6 && S.log[addDays(d, 1)] > 0) ? 1 : 0,
    perfect: items.length >= 3 && items.every(t => t.done[td]) ? 1 : 0,
    xp: S.xp, am: S.stats.am || 0, chestsOpen: S.stats.chestsOpen || 0,
    named: S.profile.name && S.profile.name !== 'Voyageur' ? 1 : 0,
    goal: S.profile.goal ? 1 : 0, look: S.profile.avatar || S.profile.banner || S.profile.bannerColor ? 1 : 0,
    split: S.tasks.some(t => t.subs.length) ? 1 : 0, recurring: S.tasks.some(t => t.freq !== 'once') ? 1 : 0,
    timed: S.tasks.some(t => t.time) ? 1 : 0, notif: S.settings.notif ? 1 : 0,
  };
}

// Marque les succès nouvellement mérités (sans sauvegarder) et les renvoie.
function checkAchv() {
  const c = achCtx(), td = today(), got = [];
  for (const a of ACH) if (!S.achv[a.id] && a.val(c) >= a.goal) { S.achv[a.id] = td; got.push(a); }
  return got;
}

// Distinctions : niveaux nouvellement franchis (un coffre chacun ; coffres pleins : 50 pièces à la place).
const distLv = d => (S.dist[d.id] || []).length;
function distReady() {
  if (S.dist) return;
  S.dist = {}; const c = achCtx();
  DIST.forEach(d => { const n = d.tiers.filter(t => d.val(c) >= t).length; if (n) S.dist[d.id] = Array(n).fill('-'); });
}
function checkDist() {
  distReady();
  const c = achCtx(), td = today(), got = [];
  DIST.forEach(d => {
    const n = d.tiers.filter(t => d.val(c) >= t).length, have = S.dist[d.id] || (S.dist[d.id] = []);
    while (have.length < n) {
      have.push(td);
      S.distOpen.push(d.id);                        // le coffre attend sur la distinction : on le récupère en la touchant
      got.push({ d, lv: have.length });
    }
  });
  return got;
}
function announceDist(list, delay, tries = 0) {
  setTimeout(() => {
    if (document.querySelector('dialog[open]') && tries < 20) return announceDist(list, 1200, tries + 1);
    const last = list[list.length - 1];
    haptic('success'); sfx('up', last.lv >= last.d.tiers.length);
    toast(list.length === 1 ? `${last.d.name} · niveau ${last.lv}` : `${list.length} niveaux de distinction`, 'voir', () => openAchv(), 5000);
  }, delay);
}

// À appeler après une action : débloque, sauvegarde et annonce.
function achv(delay = 700) {
  const got = checkAchv(), lv = checkDist();
  if (!got.length && !lv.length) return;
  save(); renderAchv(); renderChest(); renderCoins();
  if (lv.length) announceDist(lv, delay);
}

function renderCoins() {
  $('#homeCoinsN').textContent = S.coins.toLocaleString('fr-FR');
  $('#homeCoins').setAttribute('aria-label', `${S.coins} pièces : ouvrir la boutique`);
}

function renderAchv() {
  if (!S.dist) return;
  $('#achvCount').textContent = `${DIST.reduce((a, d) => a + distLv(d), 0)}/${DIST.reduce((a, d) => a + d.tiers.length, 0)}`;
  $('#achvBtn').classList.toggle('claim', S.distOpen.length > 0);              // un coffre attend dans les succès
}

/* ---- Badges des distinctions ----
   Un médaillon festonné en métal (bronze, argent, or, puis prisme au dernier niveau ; gris tant qu'il est verrouillé),
   un disque aux couleurs de la distinction avec son icône, et le prochain seuil écrit en gros en bas. */
const DIST_METAL = {
  lock: ['#55555c', '#2a2a2f'], bronze: ['#ffd2a8', '#9a5a2c'], argent: ['#ffffff', '#7d8896'], or: ['#fff3c0', '#c28a0e'],
};
let distSeq = 0;
function distBadge(d, lv) {
  const n = d.tiers.length, max = lv >= n, num = d.tiers[Math.max(0, Math.min(lv, n) - 1)], id = 'db' + (++distSeq);
  const metal = lv === 0 ? 'lock' : max ? 'prisme' : lv / n >= .6 ? 'or' : lv / n >= .3 ? 'argent' : 'bronze';
  const frame = metal === 'prisme'
    ? ['#ff8fa8', '#ffd36b', '#8dffbf', '#7fd0ff', '#c79bff', '#ff8fa8'].map((c, i, a) => `<stop offset="${i / (a.length - 1)}" stop-color="${c}"/>`).join('')
    : `<stop offset="0" stop-color="${DIST_METAL[metal][0]}"/><stop offset=".55" stop-color="${DIST_METAL[metal][1]}"/><stop offset="1" stop-color="${DIST_METAL[metal][0]}"/>`;
  const hue = lv ? d.hue : ['#4a4a50', '#232327'];
  const bumps = Array.from({ length: 16 }, (_, k) => { const a = k / 16 * Math.PI * 2; return `<circle cx="${(50 + 39 * Math.cos(a)).toFixed(2)}" cy="${(46 + 39 * Math.sin(a)).toFixed(2)}" r="7.6"/>`; }).join('');
  const art = ico(d.art).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const txt = num.toLocaleString('fr-FR').replace(/\s/g, ' '), fs = txt.length <= 2 ? 25 : txt.length === 3 ? 22 : txt.length === 4 ? 19 : 16;
  return `<svg class="db ${metal}" viewBox="0 0 100 112" aria-hidden="true">
    <defs><linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1">${frame}</linearGradient>
      <radialGradient id="${id}i" cx=".35" cy=".28" r=".95"><stop offset="0" stop-color="${hue[0]}"/><stop offset="1" stop-color="${hue[1]}"/></radialGradient></defs>
    <g fill="url(#${id}f)">${bumps}<circle cx="50" cy="46" r="41"/></g>
    <circle cx="50" cy="46" r="33.5" fill="url(#${id}i)"/>
    <ellipse cx="40" cy="30" rx="20" ry="11" fill="#fff" opacity="${lv ? .2 : .06}" transform="rotate(-25 40 30)"/>
    <svg x="29" y="25" width="42" height="42" viewBox="0 0 24 24" fill="#fff" opacity="${lv ? 1 : .35}" class="db-art">${art}</svg>
    <text x="50" y="${102 - (25 - fs) / 3}" text-anchor="middle" font-size="${fs}" class="db-n" stroke="${lv ? hue[1] : '#1c1c1f'}" fill="${lv ? '#fff' : '#77777d'}">${txt}</text>
  </svg>`;
}
const distOf = id => DIST.find(d => d.id === id);
const distClaims = id => S.distOpen.filter(x => x === id).length;
const claimBubble = id => { const k = distClaims(id); return k ? `<i class="d-claim">${chestIco()}${k > 1 ? `<em>${k}</em>` : ''}</i>` : ''; };
function distCard(d) {
  const lv = distLv(d), n = d.tiers.length, k = distClaims(d.id);
  return `<button class="dist ${lv ? '' : 'locked'} ${k ? 'claim' : ''}" data-dist="${d.id}" aria-label="${esc(d.name)}, niveau ${lv} sur ${n}${k ? ' : ouvrir le coffre' : ''}">
    <span class="d-wrap">${distBadge(d, lv)}${claimBubble(d.id)}</span><b>${esc(d.name)}</b><small>${lv >= n ? 'niveau max' : `${lv} sur ${n}`}</small></button>`;
}
// Toucher une distinction qui a un coffre en attente : le coffre s'ouvre directement (coffres pleins : 50 pièces).
function claimDist(id) {
  const i = S.distOpen.indexOf(id); if (i < 0) return false;
  S.distOpen.splice(i, 1);
  if (giveChest('commun')) { save(); render(); renderAchvPage(); openChest(); }
  else { S.coins += 50; save(); render(); renderAchvPage(); toast('+50 pièces'); sfx('harvest'); haptic('success'); }
  return true;
}
function openAchv(focus) {
  renderAchvPage();
  openSub('achvPage');
  if (focus) setTimeout(() => openDist(focus), 350);
}
function renderAchvPage() {
  distReady();
  const recent = DIST.flatMap(d => (S.dist[d.id] || []).map((at, i) => ({ d, lv: i + 1, at })).filter(x => x.at !== '-'))
    .sort((a, b) => b.at.localeCompare(a.at) || b.lv - a.lv).slice(0, 10);
  const levels = DIST.reduce((a, d) => a + distLv(d), 0), total = DIST.reduce((a, d) => a + d.tiers.length, 0);
  $('#achvBody').innerHTML = `<nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button></nav>
    <h1 class="sub-t">succès</h1>
    ${recent.length ? `<div class="d-recent">${recent.map((x, k) => { const c = distClaims(x.d.id) && recent.findIndex(y => y.d.id === x.d.id) === k;   // le coffre se montre sur le plus récent niveau de la distinction
      return `<button class="d-card ${c ? 'claim' : ''}" data-dist="${x.d.id}"><span class="d-wrap">${distBadge(x.d, x.lv)}${c ? claimBubble(x.d.id) : ''}</span><b>${esc(x.d.name)}</b><small>${fmtDay(x.at)}</small></button>`; }).join('')}</div>` : ''}
    <div class="d-sec"><h2 class="d-h">distinctions</h2><small>${levels} sur ${total}</small></div>
    <div class="d-grid">${DIST.map(distCard).join('')}</div>`;
}
// Détail d'une distinction, en pleine page par-dessus les succès : son badge en grand, la progression et tous ses niveaux.
// Elle a sa propre entrée d'historique : « retour » (ou le geste retour d'Android) ramène aux succès.
function closeDist(fromHistory) {
  if (!distOn) return;
  distOn = false; $('#distPage').classList.remove('open');
  if (!fromHistory) { distPop = true; history.back(); }
}
function openDist(id) {
  const d = distOf(id); if (!d) return;
  const lv = distLv(d), n = d.tiers.length, v = d.val(achCtx()), next = d.tiers[lv], at = S.dist[d.id] || [];
  const pct = next ? clamp(v / next, 0, 1) * 100 : 100;
  $('#distBody').innerHTML = `<nav class="pg-bar"><button class="pill soft" id="distBack">${ico('ChevronLeft')}retour</button></nav>
    <div class="dd">
    <div class="dd-badge">${distBadge(d, lv)}</div>
    <h2>${esc(d.name)}</h2>
    ${next ? `<p class="dd-goal">${v.toLocaleString('fr-FR')} / ${next.toLocaleString('fr-FR')} ${esc(d.unit[next > 1 ? 1 : 0])}</p>
      <div class="xp-track dd-bar"><div class="xp-fill" style="width:${pct}%"></div></div>` : `<p class="dd-goal">${v.toLocaleString('fr-FR')} ${esc(d.unit[v > 1 ? 1 : 0])}</p>`}
    <div class="dd-tiers">${d.tiers.map((t, i) => `<div class="${i < lv ? 'on' : i === lv ? 'now' : ''}">
      <b>${t.toLocaleString('fr-FR')}</b><small>${i < lv ? (at[i] && at[i] !== '-' ? fmtDay(at[i]) : ico('Check')) : i === lv ? '&nbsp;' : ico('Lock')}</small></div>`).join('')}</div>
    </div>`;
  const pg = $('#distPage');
  if (!distOn) { distOn = true; history.pushState({ tab, sub: 1, dist: 1 }, ''); pg.classList.add('open'); }
  pg.scrollTop = 0;
  haptic('light');
}

/* ============================== Rappels (notifications) ============================== */
const META_KEY = '/__bearing_meta';       // lu aussi par le service worker (cache API)
const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;
const notifOn = () => S.settings.notif && canNotify() && Notification.permission === 'granted';

/* ---- Notifications push : un petit serveur (dossier push/) envoie les rappels à l'heure, app fermée, même sur iPhone.
   L'app s'y abonne et lui envoie le même résumé que lit le service worker ; lui décide quand rappeler. */
const PUSH_URL = 'https://bearing-push.bearing.workers.dev';   // serveur push (Cloudflare Worker, dossier push/)
const canPush = () => !!PUSH_URL && canNotify() && 'PushManager' in window;
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const u8 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let pushSub = null, pushT;
async function pushApi(path, body, keepalive = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (acct && !(body && body.logout)) headers.Authorization = 'Bearer ' + acct.token;   // l'abonnement est rattaché au compte
  return fetch(PUSH_URL + path, body ? { method: 'POST', headers, body: JSON.stringify(body), keepalive } : {});
}
// Clé publique du serveur : gardée sur l'appareil pour pouvoir s'abonner tout de suite au toucher (exigé par iOS).
let keyP = null;
function pushKey() {
  const k = localStorage.getItem('bearing:pushkey');
  if (k) return Promise.resolve(k);
  return keyP = keyP || pushApi('/key').then(r => r.json()).then(j => { localStorage.setItem('bearing:pushkey', j.key); return j.key; }).finally(() => { keyP = null; });
}
// S'abonne (ou vérifie l'abonnement) et envoie l'état. Renvoie vrai si le serveur prend le relais.
async function pushStart() {
  if (!canPush() || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.ready, key = await pushKey();
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey && b64(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(key) });
    const r = await pushApi('/sub', { sub: sub.toJSON(), meta: buildMeta(), tz: zone() });
    if (!r.ok) throw new Error('sub ' + r.status);
    pushSub = sub; writeMeta({ push: true });
    return true;
  } catch (e) { pushSub = null; writeMeta({ push: false }); return false; }
}
async function pushStop() {
  clearTimeout(pushT);
  const sub = pushSub; pushSub = null; writeMeta({ push: false });
  try {
    const s = sub || (canPush() ? await (await navigator.serviceWorker.ready).pushManager.getSubscription() : null);
    if (s) { pushApi('/unsub', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
  } catch {}
}
// L'état change (tâche cochée, réglage…) : le serveur est prévenu peu après, et tout de suite quand l'app passe en arrière-plan.
function pushMetaSoon(now = false) {
  if (!pushSub) return;
  clearTimeout(pushT);
  const go = async () => {                           // keepalive : la requête part même si iOS gèle l'app juste après
    try { const r = await pushApi('/meta', { endpoint: pushSub.endpoint, meta: buildMeta(), tz: zone() }, now); if (r.status === 404) pushStart(); } catch {}
  };
  if (now) go(); else pushT = setTimeout(go, 2000);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pushMetaSoon(true); });

async function readMeta() {
  try { const r = await (await caches.open('bearing-meta')).match(META_KEY); return r ? await r.json() : {}; } catch { return {}; }
}
async function writeMeta(patch) {
  try {
    const cur = await readMeta();
    await (await caches.open('bearing-meta')).put(META_KEY, new Response(JSON.stringify({ ...cur, ...patch }), { headers: { 'content-type': 'application/json' } }));
  } catch {}
}

// Résumé de l'état que lit le moteur de rappels — y compris depuis le service worker, app fermée.
function buildMeta() {
  const td = today(), active = Object.keys(S.log).filter(d => S.log[d] > 0).sort(), last = active[active.length - 1] || '';
  const pend = S.tasks.filter(t => occursOn(t, td) && !t.done[td]).sort(timeCmp);
  return {
    enabled: S.settings.notif, level: S.settings.level, time: S.settings.time,
    name: S.profile.name, goal: S.profile.goal, since: S.since,
    lastActive: last, streak: last ? streakAt(last) : 0,
    pending: { date: td, count: pend.length, title: pend[0] ? pend[0].title : '' },
    xp: S.rewards.filter(r => !r.claimed).reduce((a, r) => a + r.amount, 0),
    timed: timedSoon(),
  };
}
// Tâches à heure fixe pas encore faites, avec leurs rappels (r, en minutes avant l'heure) : le serveur push (ou, sans
// lui, le téléphone) prévient à chacun. On envoie celles dont le prochain rappel tombe dans les 8 jours.
function timedSoon() {
  const td = today(), now = R.localMin(), out = [];
  const far = S.tasks.reduce((m, t) => t.time ? Math.max(m, ...remOf(t)) : m, 0);
  for (let i = 0, span = 8 + Math.ceil(far / 1440); i <= span; i++) {
    const ds = addDays(td, i);
    S.tasks.forEach(t => {
      const r = remOf(t);
      if (!t.time || !r.length || !occursOn(t, ds) || t.done[ds]) return;
      const at = R.stamp(ds, t.time), next = r.map(o => at - o).filter(m => m + 30 > now);
      if (!next.length || Math.min(...next) > now + 8 * 1440) return;
      out.push({ d: ds, t: t.time, title: t.title.slice(0, 80), k: t.id, r: [...r], f: Math.min(...next) });
    });
  }
  return out.sort((a, b) => a.f - b.f).slice(0, 60).map(({ f, ...x }) => x);
}
// Sans serveur push : tant que l'app vit (même en arrière-plan), un minuteur vise le prochain rappel de tâche.
let tremTimer;
function scheduleTaskRem() {
  clearTimeout(tremTimer);
  if (!notifOn() || pushSub) return;
  const nowMs = (() => { const d = new Date(); return R.localMin(d) * 60000 + d.getSeconds() * 1000 + d.getMilliseconds(); })();
  const next = Math.min(...timedSoon().flatMap(x => R.remList(x.r).map(o => (R.stamp(x.d, x.t) - o) * 60000)).filter(ms => ms > nowMs));
  if (!Number.isFinite(next)) return;
  tremTimer = setTimeout(async () => { await fireTaskRem(); scheduleTaskRem(); }, Math.min(next - nowMs + 500, 2 ** 31 - 1));
}
async function fireTaskRem() {
  if (!notifOn() || pushSub) return;
  const meta = await readMeta(), sent = meta.sentT || {}, due = R.timedDue(timedSoon(), R.localMin(), sent);
  if (!due.length) return;
  due.forEach(d => d.keys.forEach(k => { sent[k] = 1; }));
  await writeMeta({ sentT: R.pruneSent(sent, today()) });
  const reg = await navigator.serviceWorker.ready;
  for (const d of due) { try { await reg.showNotification(d.msg.title, { body: d.msg.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.msg.tag }); } catch {} }
}
let metaT;
function syncMetaSoon() { clearTimeout(metaT); metaT = setTimeout(() => { writeMeta(buildMeta()); scheduleTaskRem(); }, 250); pushMetaSoon(); }

async function showNotif(msg, key) {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(msg.title, { body: msg.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'bearing-' + (key || Date.now()) });
}
async function registerPeriodic(on) {
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!('periodicSync' in reg)) return;
    if (on) await reg.periodicSync.register('bearing-daily', { minInterval: 3 * 3600 * 1000 });
    else await reg.periodicSync.unregister('bearing-daily');
  } catch {}
}

// Tant que l'app vit (même en arrière-plan), un minuteur vise le prochain créneau.
let remTimer;
function scheduleReminders() {
  clearTimeout(remTimer); scheduleTaskRem();
  if (!notifOn() || pushSub) return;                 // le serveur push s'en charge
  const times = R.slots(S.settings.level, S.settings.time), now = new Date();
  const at = t => { const [h, m] = t.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0); return d; };
  let next = times.map(at).find(d => d > now);
  if (!next) { next = at(times[0]); next.setDate(next.getDate() + 1); }
  remTimer = setTimeout(async () => {
    if (document.hidden) {                       // si tu regardes l'app, pas besoin de te la rappeler
      const d = R.due({ ...(await readMeta()), ...buildMeta() }, new Date());
      if (d) { await writeMeta({ lastSlot: d.key }); if (d.msg) { try { await showNotif(d.msg, d.key); } catch {} } }
    }
    scheduleReminders();
  }, Math.min(next - now, 2 ** 31 - 1) + 500);
}

async function setNotif(on) {
  if (on) {
    if (!canNotify()) { nope('notifications indisponibles sur cet appareil'); return; }
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') { S.settings.notif = false; save(); renderNotif(); nope('notifications refusées'); return; }
    S.settings.notif = true;
    if (!(await pushStart())) registerPeriodic(true);  // sans serveur : rappels du téléphone seul
  } else { S.settings.notif = false; registerPeriodic(false); pushStop(); }
  save(); writeMeta(buildMeta()); scheduleReminders(); renderNotif(); achv();
}

/* ---- Ajout à l'écran d'accueil ---- */
// Ouverte dans le navigateur (pas depuis l'icône) : à chaque ouverture, on propose d'ajouter Bearing à l'écran d'accueil.
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;                         // Chrome / Edge / Android : invite d'installation native
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => { installEvt = null; if ($('#dlgAsk').open) $('#dlgAsk').close(); if ($('#dlgTuto').open) renderTuto(); else toast('bearing est sur ton écran d\'accueil'); });

const SHARE_ICO = ico('Upload', 'ico-inline');
const PLUS_ICO = ico('Plus', 'ico-inline');

function installSteps() {
  if (isIOS()) return `<ol class="steps">
      <li>touche ${SHARE_ICO} <b>partager</b> dans la barre de ${/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent) ? 'ton navigateur' : 'safari'}</li>
      <li>choisis ${PLUS_ICO} <b>sur l'écran d'accueil</b></li>
      <li>touche <b>ajouter</b>, puis ouvre bearing depuis l'icône</li></ol>`;
  return `<ol class="steps">
      <li>ouvre le menu <b>⋮</b> du navigateur</li>
      <li>choisis <b>ajouter à l'écran d'accueil</b> ou <b>installer l'application</b></li></ol>`;
}

function askInstall() {
  if (document.querySelector('dialog[open]')) return;
  $('#askBody').innerHTML = `
    <div class="big">${ico('Download', 'ico-big')}</div>
    <h3>ajoute bearing</h3>
    <p>sur ton écran d'accueil : elle s'ouvre comme une vraie app, en plein écran${isIOS() ? ', et les rappels deviennent possibles' : ''}.</p>
    ${installEvt ? '' : installSteps()}
    ${installEvt ? '<button class="primary" id="installYes">ajouter</button>' : '<button class="primary" id="installOk">compris</button>'}
    <button class="ghost" id="askNo">plus tard</button>`;
  $('#dlgAsk').showModal();
}

/* ---- Tuto de première ouverture : des écrans qu'on fait glisser, le premier pour installer l'app ---- */
let tutoI = 0, tutoInstalled = false, tutoStart = false, tutoReview = false;
function tutoSlides() {
  const inst = installed() || tutoInstalled, ios = isIOS();
  const install = inst
    ? `<div class="tuto-art on">${ico('Check')}</div><h2>bearing est installé</h2>
       <p>tu l'ouvres depuis ton écran d'accueil, comme une vraie app, en plein écran.</p>`
    : `<div class="tuto-art">${ico('Download')}</div><h2>ajoute bearing à ton écran d'accueil</h2>
       <p>elle s'ouvrira comme une vraie app, en plein écran${ios ? ', et les rappels deviendront possibles' : ''}.</p>
       ${installEvt ? `<button class="primary tuto-act" id="tutoInstall">${ico('Download')}ajouter à l'écran d'accueil</button>` : installSteps()}
       ${ios ? `<p class="tuto-note">sur iPhone, l'app installée repart de zéro : ouvre-la depuis l'icône pour continuer le tuto.</p>` : ''}`;
  const review = tutoReviewSlides(install, ios);
  if (review) return review;
  return [
    install,
    `<div class="tuto-art on">${ico('Sparkles')}</div><h2>fais le tour de bearing</h2>
     <p>on fait le tour de bearing ensemble, sur le vrai écran : tes tâches et leurs étapes, le calendrier, ton profil, tes progrès, les rubriques et les rappels.</p>
     <p class="tuto-go"><i></i>touche simplement ce qui s'allume en vert</p>`,
  ];
}
// Première forme du tuto (diapos d'explication) : c'est elle qu'on revoit depuis les réglages.
function tutoReviewSlides(install, ios) {
  const nOk = notifOn(), nCan = canNotify() && Notification.permission !== 'denied' && (!ios || installed());
  const notif = `<div class="tuto-art ${nOk ? 'on' : ''}">${ico('Bell')}</div><h2>les rappels</h2>
    <p>quelques rappels dans la journée pour ne pas oublier tes tâches ni perdre ta série. tu peux les couper quand tu veux dans les paramètres.</p>
    ${nOk ? `<p class="tuto-ok">${ico('Check', 'ico-inline')}rappels activés</p>`
      : nCan ? `<button class="primary tuto-act" id="tutoNotif">${ico('Bell')}activer les rappels</button>`
      : `<p class="tuto-note">${ios && !installed() ? 'possible une fois bearing ouvert depuis ton écran d’accueil.' : 'tu pourras les activer plus tard.'}</p>`}`;
  if (!tutoReview) return null;
  return [
    install,
    `<div class="tuto-art">${ico('Tasks')}</div><h2>tes tâches</h2>
     <p>écris une tâche et valide : elle s'ajoute à aujourd'hui. le bouton à droite règle la répétition, l'heure et la catégorie.</p>
     <ul class="tuto-gest">
       <li><b>appui</b><span>c'est fait</span></li>
       <li><b>appui long</b><span>découper en étapes</span></li>
       <li><b>glisser à droite</b><span>en cours, puis finie</span></li>
       <li><b>glisser à gauche</b><span>supprimer</span></li>
     </ul>`,
    `<div class="tuto-art">${ico('Flame')}</div><h2>garde ta flamme allumée</h2>
     <p>chaque jour où tu coches au moins une tâche fait grimper ta série. récolte ton xp, monte en rang et débloque des succès.</p>
     <ul class="tuto-chips"><li>${ico('Flame')}série</li><li>${ico('Xp')}xp et rangs</li><li>${ico('Crown')}${DIST.length} distinctions</li></ul>`,
    `<div class="tuto-art">${ico('Rubrique')}</div><h2>les rubriques</h2>
     <p>des fiches de conseils de productivité qui se lisent en deux minutes, dans l’ordre que tu veux, un quiz à la fin de chaque rubrique, et des idées de tâches à essayer en un appui.</p>`,
    notif,
    `<div class="tuto-art on">${ico('Sparkles')}</div><h2>à toi de jouer</h2>
     <p>ton pseudo et ton cap se changent en touchant ta photo. tout reste sur cet appareil, rien n'est envoyé nulle part.</p>`,
  ];
}
function renderTuto() {
  const sl = tutoSlides(), last = sl.length - 1, keep = $('#tutoTrack') ? $('#tutoTrack').scrollLeft : 0;
  $('#tutoBody').innerHTML = `
    <button class="tuto-skip" id="tutoSkip">passer</button>
    <div class="tuto-track" id="tutoTrack">${sl.map((h, i) => `<section class="tuto-slide" aria-label="${i + 1} sur ${sl.length}"><div class="tuto-in">${h}</div></section>`).join('')}</div>
    <div class="tuto-foot">
      <div class="tuto-dots">${sl.map((_, i) => `<i data-go="${i}"></i>`).join('')}</div>
      <button class="primary" id="tutoNext"></button>
    </div>`;
  const tr = $('#tutoTrack');
  tr.scrollLeft = keep;
  const sync = () => {
    tutoI = clamp(Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)), 0, last);
    $('#tutoBody').querySelectorAll('.tuto-dots i').forEach((d, i) => d.classList.toggle('on', i === tutoI));
    $('#tutoNext').textContent = tutoI === last ? (tutoReview ? 'terminer' : 'c’est parti') : tutoI === 0 && !tutoReview && !installed() && !tutoInstalled ? 'plus tard' : 'suivant';
    $('#tutoSkip').hidden = tutoI === last;
  };
  tr.addEventListener('scroll', sync, { passive: true });
  sync();
}
const tutoGo = i => { const tr = $('#tutoTrack'); tr.scrollTo({ left: i * tr.clientWidth, behavior: calm.matches ? 'auto' : 'smooth' }); };
function openTuto(review = false) {
  tutoReview = review; tutoI = 0;
  if ($('#tutoTrack')) $('#tutoTrack').scrollLeft = 0;
  renderTuto();
  $('#dlgTuto').showModal();
  if (document.activeElement) document.activeElement.blur();      // pas de contour de focus sur « passer » à l'ouverture
}
function bindTuto() {
  const dlg = $('#dlgTuto');
  $('#tutoBody').addEventListener('click', async e => {
    const go = e.target.closest('[data-go]');
    if (go) tutoGo(+go.dataset.go);
    else if (e.target.closest('#tutoSkip')) dlg.close();
    else if (e.target.closest('#tutoNext')) { if (tutoI >= tutoSlides().length - 1) { tutoStart = true; dlg.close(); } else tutoGo(tutoI + 1); haptic('tick'); }
    else if (e.target.closest('#tutoInstall')) {
      const ev = installEvt; if (!ev) return;
      ev.prompt();
      try { const r = await ev.userChoice; if (r && r.outcome === 'accepted') { installEvt = null; tutoInstalled = true; renderTuto(); haptic('success'); } } catch {}
    }
    else if (e.target.closest('#tutoNotif')) { await setNotif(true); renderTuto(); if (notifOn()) haptic('success'); }
  });
  addEventListener('resize', () => { if (dlg.open) tutoGo(tutoI); });
  // « c'est parti » lance le guidage ; « passer » saute tout le tuto.
  dlg.addEventListener('close', () => {
    if (tutoReview) { tutoReview = false; return; }              // simple relecture : rien d'autre à faire
    if (tutoStart) { S.tuto = 2; S.coach = { i: 0, t0: Date.now() }; S.settings.week = false; save(); renderList(); coachRun(); }
    else { S.tuto = 1; save(); if (!S.profile.name) openProfile(true); }
    tutoStart = false;
  });
}

/* ---- Tuto actif : un tour guidé de toute l'app, sur le vrai écran. L'élément à toucher est entouré de vert, une bulle
   dit quoi faire ; l'étape avance toute seule quand l'action est faite. L'étape en cours est mémorisée (S.coach). ---- */
const tutoTask = () => S.tasks.filter(t => t.created >= S.coach.t0 && occursOn(t, today())).slice(-1)[0] || null;
const tutoRow = () => { const t = tutoTask(); return t ? `.task[data-id="${CSS.escape(t.id)}"]` : null; };
const isOpen = id => $('#' + id).open;
const inputTyped = () => !!$('#addInput').value.trim();
const STEPS = [
  // pg : page où se trouve l'élément (home, panel, tips) ; '*' = la barre du bas. dlg : fenêtre où il se trouve.
  { ch: 'tâches', pg: 'home', sel: () => '#addForm', t: 'écris ta première tâche ici', s: 'par exemple : réviser les maths, courir 20 minutes…',
    done: () => inputTyped() || !!tutoTask() },
  { ch: 'tâches', pg: 'home', sel: () => '#optBtn', t: 'touche ici pour régler ta tâche', s: 'répétition, heure, jour et catégorie',
    done: () => $('#composer').classList.contains('open') || !!tutoTask(), back: () => !inputTyped() && !tutoTask() },
  { ch: 'tâches', pg: 'home', sel: () => '#addGo', up: true, t: `règle-la, puis touche ${ico('Check', 'ico-inline')}`, s: 'répétition, heure, catégorie… garde-la pour aujourd’hui pour la suite',
    done: () => !!tutoTask(), back: () => !inputTyped() && !tutoTask() },
  { ch: 'étapes', pg: 'home', task: 1, sel: () => tutoRow() + ' .main-row', t: 'maintiens ta tâche appuyée', s: 'pour la découper en petites étapes',
    done: () => isOpen('dlgTask') },
  { ch: 'étapes', dlg: 'dlgTask', task: 1, sel: () => '#subInput', t: 'ajoute une étape', s: 'écris-la et valide',
    done: () => tutoTask().subs.length > 0 || !isOpen('dlgTask') },
  { ch: 'étapes', dlg: 'dlgTask', task: 1, sel: () => '#tOk', up: true, t: 'touche ok quand c’est bon', s: 'chaque étape cochée rapporte de l’xp',
    done: () => !isOpen('dlgTask') },
  { ch: 'tâches', pg: 'home', task: 1, sel: () => tutoRow() + ' .main-row', t: 'c’est fait ? touche ta tâche pour la cocher', s: 'ses étapes se cochent avec. tu peux aussi cocher une étape seule',
    done: () => !!tutoTask().done[today()] },
  { ch: 'xp', pg: 'home', sel: () => '#harvest .harvest', t: 'maintiens appuyé pour récolter ton xp', s: 'garde le doigt dessus jusqu’au bout',
    done: () => !S.rewards.some(r => !r.claimed) },
  { ch: 'calendrier', pg: 'home', sel: () => '#dateBtn', t: 'touche la date pour ouvrir le calendrier', s: 'tout ton mois d’un coup d’œil, avec les tâches prévues',
    done: () => isOpen('dlgCal') },
  { ch: 'calendrier', dlg: 'dlgCal', sel: () => { const d = `#calBody [data-day="${addDays(today(), 1)}"]`; return $(d) ? d : '#calBody .today'; }, t: 'touche un jour pour y aller', s: 'demain par exemple, pour préparer tes tâches à l’avance',
    done: () => !isOpen('dlgCal') },
  { ch: 'calendrier', pg: 'home', sel: () => '#backToday', t: 'reviens à aujourd’hui', s: 'ce bouton apparaît dès que tu regardes un autre jour',
    skip: () => view === today(), done: () => view === today() },
  { ch: 'profil', pg: 'home', sel: () => '#me', t: 'touche ici pour créer ton profil', s: 'pseudo, objectif, photo et bannière',
    done: () => isOpen('dlgProfile') },
  { ch: 'profil', dlg: 'dlgProfile', sel: () => '#fName', t: 'choisis ton pseudo', s: 'bearing te dira bonjour avec',
    done: () => !isOpen('dlgProfile') || ($('#fName').value.trim() && document.activeElement !== $('#fName')) },
  { ch: 'profil', dlg: 'dlgProfile', sel: () => '#fGoal', t: 'écris ton cap', s: 'ce vers quoi tu avances. tu peux aussi ajouter une photo et une bannière au-dessus',
    done: () => !isOpen('dlgProfile') || ($('#fGoal').value.trim() && document.activeElement !== $('#fGoal')) },
  { ch: 'profil', dlg: 'dlgProfile', sel: () => '#saveProfile', up: true, t: 'enregistre', s: '',
    done: () => !isOpen('dlgProfile') },
  { ch: 'progrès', pg: '*', sel: () => tab === 'home' ? '#me' : '.tab[data-tab="home"]', t: 'touche ta photo pour ouvrir ton profil', s: 'ta série, ton rang, tes succès et ta boutique',
    skip: () => wide.matches, done: () => tab === 'panel' },
  { ch: 'progrès', pg: 'panel', sel: () => '#statStreak', t: 'ta série : touche-la', s: 'chaque jour avec au moins une tâche cochée l’allonge. des paliers rapportent des pièces',
    done: () => sub === 'streakPage' },
  { ch: 'progrès', pg: 'panel', sel: () => '#rank', t: 'ton rang : touche-le', s: 'l’xp que tu récoltes te fait monter de rang',
    done: () => sub === 'ranksPage' },
  { ch: 'progrès', pg: 'panel', sel: () => '#achvBtn', t: 'tes succès', s: `${DIST.length} distinctions, chaque niveau rapporte un coffre`,
    done: () => sub === 'achvPage' },
  { ch: 'progrès', pg: 'panel', sel: () => '#heatScroll', up: true, t: 'ton activité sur l’année', s: 'touche un carré pour voir le détail du jour',
    enter: c => { c.heat = $('#heatInfo').textContent; }, done: c => $('#heatInfo').textContent !== c.heat },
  { ch: 'rubriques', pg: '*', sel: () => '.tab[data-tab="tips"]', t: 'ouvre les rubriques', s: 'des conseils de productivité',
    done: () => tab === 'tips' },
  { ch: 'rubriques', pg: 'tips', sel: () => '.bib-day', t: 'touche la fiche du jour', s: 'chaque fiche rapporte de l’xp. en dessous, toutes les rubriques sont libres : un quiz et un coffre clôturent chacune',
    done: () => sub === 'tipPage' || sub === 'rubPage' || !!qz },
  { ch: 'paramètres', pg: '*', sel: () => tab === 'panel' || wide.matches ? '#pSettings' : tab === 'home' ? '#me' : '.tab[data-tab="home"]', t: 'ouvre les paramètres', s: 'ta photo ouvre ton profil, la roue en haut à droite les paramètres',
    done: () => tab === 'settings' },
  { ch: 'paramètres', pg: 'settings', sel: () => '#tglNotif', t: 'active les rappels ici', s: 'pour ne pas oublier tes tâches ni perdre ta série. tu peux aussi les laisser éteints et revenir à tes tâches',
    done: () => notifOn() || tab !== 'settings' },
  { ch: 'gestes', pg: '*', sel: () => '.tab[data-tab="home"]', t: 'reviens à tes tâches', s: '',
    done: () => tab === 'home' },
  { ch: 'gestes', pg: 'home', task: 1, sel: () => tutoRow(), t: 'dernier geste : glisse ta tâche vers la gauche', s: 'ça sert à supprimer. pas d’inquiétude, elle reste là tant que tu ne touches pas la corbeille',
    done: () => !!$(tutoRow() + '.open') },
  { ch: 'fin', pg: '*', end: true, sel: () => '#tabbar', t: 'tu connais tout bearing', s: 'bonne route ! tes tâches et les rubriques sont ici, ton profil et les paramètres sur ta photo, en haut.' },
];
let coachRaf = 0, coachIn = -1, coachEl = null, coachLayer = null, cx = {};
const POP = typeof HTMLElement.prototype.showPopover === 'function';
function layer(el, on, raise) {
  if (!POP) { el.hidden = !on; return; }
  if (el.hidden) el.hidden = false;                           // le popover gère lui-même l'affichage
  const open = el.matches(':popover-open');
  if (open && (!on || raise)) el.hidePopover();
  if (on && (!open || raise)) el.showPopover();
}
function coachRun() { if (!coachRaf && S.tuto === 2) coachRaf = requestAnimationFrame(coachTick); }
function coachStop(finish) {
  cancelAnimationFrame(coachRaf); coachRaf = 0; coachIn = -1; coachLayer = null;
  if (coachEl) coachEl.classList.remove('coach-on'); coachEl = null;
  layer($('#coachRing'), false); layer($('#coachTip'), false);
  document.body.classList.remove('coaching');
  if (finish) { S.tuto = 1; save(); closeRows(); }
}
function coachTick() {
  coachRaf = 0;
  if (S.tuto !== 2) return coachStop();
  document.body.classList.add('coaching');                    // messages en haut : la bulle reste lisible
  // Avance (ou recule) tant que les conditions sont remplies.
  for (let k = 0; k < 60; k++) {
    const i = S.coach.i, st = STEPS[i];
    if (i !== coachIn) { if (coachIn >= 0) sfx('step'); coachIn = i; cx = {}; if (st.enter) st.enter(cx); }
    if (st.end) break;
    if (st.task && !tutoTask()) { S.coach.i = 0; save(); continue; }
    if (st.task && view !== today()) { view = today(); renderList(); }
    if (st.skip && st.skip()) { S.coach.i++; continue; }
    if (st.back && st.back()) { S.coach.i--; continue; }
    if (st.done(cx)) { S.coach.i++; save(); if (k === 0) haptic('tick'); continue; }
    break;
  }
  const i = S.coach.i, st = STEPS[i], tip = $('#coachTip'), ring = $('#coachRing');
  if (tip.dataset.i !== String(i)) {
    tip.dataset.i = i;
    tip.innerHTML = `<i class="coach-arrow"></i>
      <span class="coach-k">${st.end ? 'tuto terminé' : `${st.ch} · ${i + 1}/${STEPS.length - 1}`}</span>
      <b>${st.t}</b>${st.s ? `<small>${st.s}</small>` : ''}
      <div class="coach-foot">${st.end ? '<button class="coach-ok" id="coachOk">terminer</button>' : '<button class="coach-skip" id="coachSkip">passer le tuto</button>'}</div>`;
    if (st.pg !== '*' && i > 2) setTimeout(() => { const el = $(st.sel() || 'x'); if (el) el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); }, 250);
  }
  const sel = st.sel(), el = sel && $(sel), r = el && el.getBoundingClientRect();
  const pg = st.pg === 'panel' && wide.matches ? 'home' : st.pg;
  const dialogs = document.querySelectorAll('dialog[open]').length;
  let show = !!(el && r.width) && (st.dlg ? isOpen(st.dlg) : !dialogs && !(sub && pg !== '*') && (pg === '*' || pg === tab));
  if (coachEl !== el) { if (coachEl) coachEl.classList.remove('coach-on'); coachEl = el; if (el) el.classList.add('coach-on'); }
  const key = show ? (st.dlg || '') : null, raise = show && key !== coachLayer;   // au-dessus de la fenêtre ouverte
  coachLayer = key;
  layer(ring, show, raise); layer(tip, show, raise);
  if (show) {
    const pad = 6, rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px', borderRadius: rad + pad + 'px' });
    const vw = innerWidth, vh = (visualViewport && visualViewport.height) || innerHeight, w = tip.offsetWidth, h = tip.offsetHeight;
    const fitsBelow = r.bottom + pad + 14 + h < vh - 8, fitsAbove = r.top - pad - 14 - h > 8;
    const below = st.up ? !fitsAbove && fitsBelow : fitsBelow || !fitsAbove;
    const x = clamp(r.left + r.width / 2 - w / 2, 16, vw - w - 16);
    const beside = wide.matches && !!el.closest('.tabbar');
    tip.classList.toggle('beside', beside);
    if (beside) {
      const cy = r.top + r.height / 2, y = clamp(cy - h / 2, 8, vh - h - 8);
      Object.assign(tip.style, { left: r.right + pad + 14 + 'px', top: y + 'px' }); tip.classList.remove('up'); tip.style.setProperty('--ay', clamp(cy - y, 18, h - 18) + 'px');
      coachRaf = requestAnimationFrame(coachTick); return;
    }
    tip.style.left = x + 'px';
    tip.style.top = clamp(below ? r.bottom + pad + 14 : r.top - pad - 14 - h, 8, vh - h - 8) + 'px';
    tip.classList.toggle('up', !below);
    tip.style.setProperty('--ax', clamp(r.left + r.width / 2 - x, 22, w - 22) + 'px');
  }
  coachRaf = requestAnimationFrame(coachTick);
}
function bindCoach() {
  $('#coachTip').addEventListener('click', e => {
    if (e.target.closest('#coachOk')) { coachStop(true); haptic('success'); setTimeout(askOnOpen, 600); }
    else if (e.target.closest('#coachSkip')) { coachStop(true); if (!S.profile.name) openProfile(true); }
  });
  const input = $('#addInput'), go = $('#addGo');
  const sync = () => { go.hidden = !input.value.trim(); };
  input.addEventListener('input', sync);
  $('#addForm').addEventListener('submit', () => setTimeout(sync));
}

// À chaque ouverture : dans le navigateur → ajout à l'écran d'accueil ; depuis l'icône → rappels.
function askOnOpen() {
  if (backDays) {                                        // retour après une absence : d'abord ce que le compte a reçu d'un autre appareil (3 s au plus)
    Promise.race([cloudIn, new Promise(r => setTimeout(r, 3000))]).then(() => {
      if (document.querySelector('dialog[open]')) { document.querySelector('dialog[open]').addEventListener('close', () => setTimeout(askOnOpen, 700), { once: true }); return; }
      if (!maybeBack()) askOnOpen();
    });
    return;
  }
  if (newsWant) return;                                  // l'annonce d'une nouveauté passe d'abord
  if (recapDue()) return openRecap();                   // dimanche midi : le récap passe avant les invitations
  if (!installed()) askInstall(); else askNotif();
}

// À chaque ouverture : si les rappels ne sont pas actifs, on propose de les activer en un clic (niveau max).
function askNotif() {
  if (!canNotify() || notifOn() || Notification.permission === 'denied') return;
  if (document.querySelector('dialog[open]')) return;
  $('#askBody').innerHTML = `
    <div class="big">${ico('Bell', 'ico-big')}</div><h3>on te rappelle ?</h3>
    <p>${S.profile.name && S.profile.name !== 'Voyageur' ? esc(S.profile.name) + ', des' : 'Des'} rappels pour garder ton cap et ta série.</p>
    <button class="primary" id="askYes">activer</button>
    <button class="ghost" id="askNo">pas maintenant</button>`;
  $('#dlgAsk').showModal();
}

// Dans les paramètres, seul un vrai blocage est signalé (pas de sous-texte d'explication).
const notifWarn = () => !canNotify() ? notifNote() : Notification.permission === 'denied' ? notifNote() : '';
function notifNote() {
  if (!canNotify()) return "indisponible ici. sur iPhone et iPad : partager → « sur l'écran d'accueil », puis rouvre bearing depuis l'icône.";
  if (Notification.permission === 'denied') return 'bloquées pour ce site : autorise-les dans les réglages du navigateur.';
  if (!S.settings.notif) return "des rappels qui insistent un peu, comme un coach. ils s'arrêtent dès que tu as coché une tâche.";
  if (pushSub) return "ils arrivent à l'heure, même app fermée. ils s'arrêtent dès que tu as coché une tâche.";
  return "android + chrome, app installée : ils arrivent même app fermée (heure approximative). iPhone, iPad et le reste : ils partent tant que l'app tourne en arrière-plan.";
}

// ---- Paramètres : profil, rappels, vibrations, tuto, données
function renderNotif() { if (tab === 'settings') renderSettings(); }
/* ---- Couleur de l'app ---- */
function applyTheme() {
  const t = THEMES.find(x => x.id === S.settings.theme) || THEMES[0];
  if (t.id) document.documentElement.dataset.theme = t.id; else delete document.documentElement.dataset.theme;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t.bg;   // barre d'état / Android
}

/* ============================== Pièces & boutique ============================== */
const ownsTheme = id => !id || S.premium || S.owned.includes(id);
const coinTxt = n => `${n.toLocaleString('fr-FR')} ${plural(Math.abs(n), 'pièce', 'pièces')}`;

function pickTheme(id) {
  if (S.settings.theme === id) return;
  if (!ownsTheme(id)) return buyTheme(id);
  S.settings.theme = id; save(); applyTheme(); renderSettings(); if (tab === 'shop') renderShop(); sfx('toggle', true);
}
function buyTheme(id) {
  const t = THEMES.find(x => x.id === id);
  confirmBuy(`la couleur ${t.name}`, THEME_PRICE, SHOP_ART.theme(t.a), () => {
    S.owned.push(id); S.settings.theme = id; applyTheme();
    toast(`couleur ${t.name} débloquée`);
  });
}

// Achat : vérifie le solde, demande confirmation, débite, sauvegarde.
function confirmBuy(label, price, icon, fn) {
  if (S.premium) { fn(); save(); render(); renderSettings(); haptic('success'); sfx('achv'); return; }   // code promo : tout est offert
  if (S.coins < price) return nope(`il te manque ${coinTxt(price - S.coins)}`);
  $('#askBody').innerHTML = `
    ${icon ? `<div class="buy-art">${icon}</div>` : `<div class="big buy-big">${ico('Coin', 'ico-big')}</div>`}<h3>${esc(label)}</h3>
    <p class="buy-price"><b>${ico('Coin')}${price.toLocaleString('fr-FR')}</b></p>
    <button class="primary hold-btn" id="askBuy" data-hold="1500" data-hold-hint="maintiens appuyé pour acheter">acheter</button>
    <button class="ghost" id="askNo">annuler</button>`;
  HOLDS.askBuy = () => {
    $('#dlgAsk').close();
    if (S.coins < price) return;
    S.coins -= price; fn(); save(); render(); renderSettings();
    haptic('success'); sfx('achv');
  };
  $('#dlgAsk').showModal();
}

// Gel de série : chaque jour manqué juste avant aujourd'hui (au plus FREEZE_MAX) consomme un gel, si une série était en cours.
// Renvoie true si un message « gel utilisé » va s'afficher.
function useFreezes(show = true) {
  if (S.premium) S.freezes = FREEZE_MAX;              // code promo : gels toujours pleins
  if (!S.freezes) return false;
  const missed = [];
  let d = addDays(today(), -1);
  while (!(S.log[d] > 0) && !S.frozen[d] && d >= S.since && missed.length <= S.freezes) { missed.push(d); d = addDays(d, -1); }
  if (!missed.length || missed.length > S.freezes || !(S.log[d] > 0 || S.frozen[d])) return false;
  missed.forEach(x => { S.frozen[x] = 1; });
  S.freezes = S.premium ? FREEZE_MAX : S.freezes - missed.length;
  save();
  if (show) { thawWant = missed.length; whenReady(() => setTimeout(maybeThaw, 350)); }   // écran de dégel (ou un message si un autre écran est ouvert)
  return true;
}

// Annonce d'une nouveauté : une fenêtre qui la décrit, avec un coffre offert, une fois, après le tuto
// (50 pièces si les coffres sont pleins). Elle attend qu'aucune autre fenêtre ne soit ouverte ; les invitations
// (installer l'app, rappels) passent après elle.
let newsWant = false;
function newsGift(wait = 900) {
  if (S.tuto !== 1 || (S.news === ANNOUNCE.id && S.newsPop === ANNOUNCE.id)) return;
  if (today() > ANNOUNCE.until) { S.news = S.newsPop = ANNOUNCE.id; return save(); }
  let ok = true;                                     // le coffre n'est donné qu'une fois, même si la fenêtre n'avait pas été vue
  if (S.news !== ANNOUNCE.id) { S.news = ANNOUNCE.id; ok = giveChest('commun'); if (!ok) S.coins += 50; }
  S.newsPop = ANNOUNCE.id;
  save(); render();
  newsWant = true;
  const tryShow = () => {
    const d = document.querySelector('dialog[open]');
    if (d) return d.addEventListener('close', () => setTimeout(tryShow, 700), { once: true });
    if (backDays) return void setTimeout(tryShow, 700);     // l'accueil de retour passe d'abord
    openNews(ok);
  };
  whenReady(() => setTimeout(tryShow, calm.matches ? 0 : wait));
}
function openNews(gift) {
  const sparks = Array.from({ length: 6 }, (_, i) => `<i style="--a:${i * 60 + 20}deg;--t:${(i * .45).toFixed(2)}s"></i>`).join('');
  $('#newsBody').innerHTML = `
    <div class="nw-art">${sparks}<span class="nw-chest">${SHOP_ART.chest('commun')}</span></div>
    <span class="nw-tag">nouveau</span>
    <h3>${ANNOUNCE.title}</h3>
    <ul class="nw-list">${ANNOUNCE.points.map(([ic, t], i) => `<li style="--i:${i}"><i>${ico(ic)}</i><span>${t}</span></li>`).join('')}</ul>
    <p class="nw-gift">${ico(gift ? 'ChestRare' : 'Coin')}<span>${gift ? 'pour fêter ça, <b>un coffre t’est offert</b>' : 'pour fêter ça, <b>50 pièces t’ont été offertes</b> (tes coffres sont pleins)'}</span></p>
    <button class="primary" id="newsGo">${gift && S.chests.length ? 'ouvrir mon coffre' : 'super !'}</button>
    ${gift && S.chests.length ? '<button class="ghost" id="newsLater">plus tard</button>' : ''}`;
  $('#dlgNews').showModal();
  haptic('success'); sfx('up', false);
}
function bindNews() {
  const dlg = $('#dlgNews');
  wireDialog(dlg);
  dlg.addEventListener('click', e => {
    if (e.target.closest('#newsLater')) return dlg.close();
    if (!e.target.closest('#newsGo')) return;
    const gift = !!$('#newsLater');
    dlg.close();
    if (gift && S.chests.length) { openShop(); setTimeout(openChest, calm.matches ? 0 : 350); }
  });
  dlg.addEventListener('close', () => {
    if (!newsWant) return;
    newsWant = false;
    if (!$('#dlgChest').open) setTimeout(() => { if (!document.querySelector('dialog[open]')) askOnOpen(); }, 900);
  });
}

// Pièces du jour : à la première ouverture de chaque journée (ou au passage de minuit, app ouverte).
// after : un autre message passe d'abord (gel utilisé) → celui des pièces attend son tour.
/* ---- Retour après une absence (2 jours ou plus sans ouvrir l'app) : la mascotte accueille, dans une position différente
   selon la durée. Jamais en même temps que l'écran de dégel, et pas si on était simplement sur un autre appareil. */
let backDays = 0, backNext = null, cloudIn = Promise.resolve();
const BACK = [
  { max: 3, pose: 'wave', t: 'te revoilà !', m: ['ça fait plaisir. on reprend en douceur ?', 'je t’ai gardé ta place. une petite tâche pour repartir ?'] },
  { max: 7, pose: 'sleep', t: 'hein ? déjà là ?', m: ['je faisais une sieste en t’attendant. on s’y remet ?', 'je dormais en t’attendant… une petite tâche pour nous réveiller ?'] },
  { max: 20, pose: 'flip', t: 'je m’ennuyais !', m: ['à force d’attendre, j’ai appris un nouveau tour. à toi maintenant ?', 'sans toi, tout est à l’envers. on remet ça d’aplomb ?'] },
  { max: 1e9, pose: 'jump', t: 'enfin toi !', m: ['quel plaisir ! on repart de zéro, sans pression : une seule tâche.', 'c’est un nouveau départ. choisis une chose, la plus petite possible.'] },
];
function maybeBack() {
  if (!backDays) return false;
  const seen = Object.keys(S.log).filter(d => S.log[d] > 0 && d < today()).sort().pop();
  const n = Math.min(backDays, seen ? R.dayDiff(seen, today()) - 1 : backDays);
  backDays = 0;
  if (n < 2 || S.loginRun > 1 || S.tuto !== 1) { if (backNext) { const f = backNext; backNext = null; f(); } return false; }
  const b = BACK.find(x => n <= x.max), td = today(), todo = dayTasks(td).filter(t => !t.done[td]).length, rec = bestStreak();
  $('#backBody').innerHTML = `
    <div class="bk-n"><b>${n}</b> jours sans toi</div>
    <h3>${b.t}</h3>
    ${mzRow('happy', 'bk-mz', b.pose)}
    <p>${todo ? `${todo} ${plural(todo, 'tâche t’attend', 'tâches t’attendent')} aujourd’hui.` : 'rien de prévu aujourd’hui : la voie est libre.'}${rec > 2 ? ` ton record de ${rec} jours, lui, est toujours là.` : ''}</p>
    <button class="primary" id="backGo">c’est reparti</button>`;
  const d = $('#dlgBack');
  d.showModal(); haptic('success');
  mzShow(d.querySelector('.mz-row'), b.m[+td.slice(8) % b.m.length], 200);
  return true;
}
function bindBack() {
  const d = $('#dlgBack');
  wireDialog(d);
  d.addEventListener('click', e => { if (e.target.closest('#backGo')) d.close(); });
  d.addEventListener('close', () => {
    const f = backNext; backNext = null;
    if (f) setTimeout(f, 300);
    if (!newsWant) setTimeout(() => { if (!document.querySelector('dialog[open]')) askOnOpen(); }, f ? 4600 : 900);
  });
}
function dailyLogin(after = false) {
  const td = today();
  if (S.lastLogin === td) return;
  backDays = S.lastLogin && !after ? Math.max(0, R.dayDiff(S.lastLogin, td) - 1) : 0;
  if (backDays < 2) backDays = 0;
  S.loginRun = S.lastLogin === addDays(td, -1) ? S.loginRun + 1 : 1;
  S.lastLogin = td;
  const gain = dayCoins(S.loginRun);
  S.coins += gain; save(); renderCoins();
  if (S.tuto !== 1) return;                          // pendant le tuto : pièces créditées sans message
  const show = () => { toast(`connexion du jour · +${gain} pièces${S.loginRun > 1 ? ` · ${S.loginRun} jours d'affilée` : ''}`, 'boutique', openShop, 4200); sfx('harvest'); };
  if (after && thawWant) thawNext = show;              // après l'écran de dégel
  else if (backDays) backNext = show;                  // après l'accueil de retour
  else whenReady(() => setTimeout(show, after ? 4200 : 500));
}

function redeem(code) {
  if (code.trim().toLowerCase() !== PROMO) return nope('code invalide', $('#promoIn'));
  if (S.premium) return toast('code déjà activé');
  S.promoFz = S.freezes; S.premium = true; S.freezes = FREEZE_MAX;
  save(); render(); renderSettings();
  haptic('success'); sfx('rank');
  toast('code activé · tout est débloqué');
}
// Désactiver le code (maintenir 2,5 s) : ce qui était offert ne l'est plus ; ce qui a été payé en pièces reste.
HOLDS.promoOff = () => dropPromo();
HOLDS.tDelete = () => { const id = editing; $('#dlgTask').close(); if (id) deleteTask(id); };
function dropPromo() {
  if (!S.premium) return;
  S.premium = false;
  S.freezes = Math.min(S.freezes, S.promoFz); S.promoFz = 0;
  if (S.settings.theme && !S.owned.includes(S.settings.theme)) { S.settings.theme = ''; applyTheme(); }   // couleur offerte : retour au noir
  dropUnowned();
  save(); render(); renderSettings();
  haptic('tick'); sfx('toggle', false);
  toast('code désactivé');
}

function openShop() { setTab('shop'); }   // la boutique est un onglet de la barre
// Illustrations de la boutique, dessinées pour Bearing : des objets en volume (lumière en haut à gauche) posés sur leur ombre.
const SHOP_ART = (() => {
  const svg = (body, defs = '') => `<svg class="sh-svg" viewBox="0 0 64 64" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
  const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const shadow = (rx = 22) => `<ellipse cx="32" cy="58" rx="${rx}" ry="3.6" fill="#000" opacity=".5"/>`;
  const star = (x, y, r, o = 1) => `<path d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z" fill="#fff" opacity="${o}"/>`;

  // Boost d'xp : l'icône xp en grand, remplie d'un dégradé doré-orangé, avec un reflet clair en haut et des étoiles.
  const XPA = self.ICONS.Xp;
  const boost = svg(`${shadow(17)}
    <circle cx="32" cy="31" r="27" fill="url(#bxA)"/>
    <g transform="translate(6 5) scale(2.1667)"><g fill="url(#bxL)">${XPA}</g></g>
    <clipPath id="bxC"><g transform="translate(6 5) scale(2.1667)">${XPA}</g></clipPath>
    <rect x="0" y="0" width="64" height="25" fill="#fff" opacity=".22" clip-path="url(#bxC)"/>
    ${star(52, 10, 3.2)}${star(11, 16, 2, .75)}`,
    `${lin('bxL', ['#ffe27a', '#ffa41f', '#e86a00'])}<radialGradient id="bxA"><stop offset=".3" stop-color="#ffb43d" stop-opacity=".35"/><stop offset="1" stop-color="#ffb43d" stop-opacity="0"/></radialGradient>`);

  // Coffres : le même dessin que l'écran d'ouverture, avec un halo et des étoiles pour l'épique et le légendaire.
  const chest = (r = 'commun') => chestArt(r);

  // Gel : le glaçon de l'écran de dégel (.tw-ice), la flamme de série prise dedans.
  const ICE = 'M15.7 5h31.2A12.6 12.6 0 0 1 59.5 17.6v32.2A9.5 9.5 0 0 1 50 59.3H16.1A11.6 11.6 0 0 1 4.5 47.7V16.2A11.2 11.2 0 0 1 15.7 5z';
  const freeze = svg(`<path d="${ICE}" fill="#9fd8ff" opacity=".4" filter="url(#gzG)"/>
    <path d="${ICE}" fill="#0b151c"/><path d="${ICE}" fill="url(#gzL)"/>
    <path d="${ICE}" fill="#fff" opacity=".45" filter="url(#gzB)"/>
    <g transform="translate(16.8 13.4) scale(.304)">
      <path d="${flamePath(FLAME.out)}" fill="#fff" opacity=".5" filter="url(#gzF)"/>
      <path d="${flamePath(FLAME.out)}" fill="#cfe3f3"/><path d="${flamePath(FLAME.core)}" fill="#f1f4f6"/>
    </g>
    <path d="${ICE}" fill="none" stroke="#bfe3ff" stroke-width="1.1"/>`,
    `<linearGradient id="gzL" x1=".1" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#cbe6fb"/><stop offset=".45" stop-color="#6d8ba6"/><stop offset="1" stop-color="#3a5163"/></linearGradient>
     <filter id="gzG" x="-.4" y="-.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="4"/></filter>
     <filter id="gzB" x="-.2" y="-.2" width="1.4" height="1.4"><feGaussianBlur stdDeviation="4"/><feComposite in="SourceGraphic" operator="out"/></filter>
     <filter id="gzF" x="-.4" y="-.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="8"/></filter>`);

  // Couleur : une goutte de peinture brillante, de la teinte de l'app.
  // Couleur de l'app : l'icône palette, remplie de la couleur (dégradé clair → foncé) avec un reflet en haut.
  const theme = c => {
    const k = 'st' + c.replace(/\W/g, ''), art = self.ICONS.Color;
    return svg(`${shadow(18)}
      <g transform="translate(6 4) scale(2.1667)"><g fill="${c}">${art}</g><g fill="url(#${k})">${art}</g></g>
      <circle cx="19" cy="15" r="2.2" fill="#fff" opacity=".5"/>`,
      `<linearGradient id="${k}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`);
  };
  // Relance de quête : un dé rose-violet penché, cinq points, une flèche qui tourne autour et deux étoiles.
  const reroll = svg(`${shadow(18)}
    <circle cx="32" cy="31" r="27" fill="url(#rrA)"/>
    <g transform="rotate(-14 32 31)">
      <rect x="15" y="17" width="34" height="34" rx="9" fill="#7a3fb8"/>
      <rect x="15" y="14" width="34" height="34" rx="9" fill="url(#rrL)"/>
      <rect x="18" y="16" width="28" height="9" rx="4.5" fill="#fff" opacity=".22"/>
      ${[[23, 22], [41, 22], [32, 31], [23, 40], [41, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#fff"/>`).join('')}
    </g>
    <path d="M54 22a24 24 0 0 0-9-11" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".85"/>
    <path d="M47 7.5l-2.6 4.6 5.2.8" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
    ${star(10, 14, 3)}${star(55, 44, 2.2, .8)}`,
    `${lin('rrL', ['#ff9ad1', '#c86bff', '#8a4cf0'], .4, 1)}<radialGradient id="rrA"><stop offset=".3" stop-color="#d27bff" stop-opacity=".35"/><stop offset="1" stop-color="#d27bff" stop-opacity="0"/></radialGradient>`);
  return { boost, chest, freeze, theme, reroll };
})();
function renderShop() {
  const fz = S.freezes, full = fz >= FREEZE_MAX, chFull = S.chests.length >= CHEST_MAX, boosting = boostX() > 1;
  const price = n => S.premium ? `<span class="sh-price free">offert</span>`
    : `<span class="sh-price ${S.coins < n ? 'short' : ''}">${ico('Coin')}${n.toLocaleString('fr-FR')}</span>`;
  const card = ({ buy, art, name, meta = '', tag = '', right, off = false }) => `
      <button class="sh-card ${tag ? 'tagged' : ''}" ${buy ? `data-buy="${buy}"` : ''} ${off ? 'disabled' : ''}>
        ${tag ? `<span class="sh-tag">${tag}</span>` : ''}
        <span class="sh-art">${art}</span>
        <span class="sh-name"><b>${name}</b>${meta ? `<small>${meta}</small>` : ''}</span>
        ${right}
      </button>`;
  $('#shopBody').innerHTML = `
    <header class="shop-head"><h1>boutique</h1><span class="purse ${S.coins < 0 ? 'neg' : ''}">${ico('Coin')}<b id="shopCoins">${S.coins.toLocaleString('fr-FR')}</b></span></header>

    <section class="sh-grp g-b">
    <h2 class="sh-sec">bonus</h2>
    ${card({ buy: 'boost', art: SHOP_ART.boost, name: 'boost ×2', meta: fmtLeft(BOOST_MIN * 60000),
      tag: boosting ? `${ico('Bolt')}${fmtLeft(S.boost.until - Date.now())}` : '', right: price(BOOST_PRICE) })}

    </section>
    <section class="sh-grp g-c">
    <h2 class="sh-sec">coffres</h2>
    <button class="chest-card" id="chestBtn"></button>
    ${['commun', 'rare', 'epique'].map(r => card({ buy: 'chest-' + r, art: SHOP_ART.chest(r), name: CHEST[r].name, off: chFull,
      right: chFull ? '<span class="sh-price max">max</span>' : price(CHEST_PRICE[r]) })).join('')}

    </section>
    <section class="sh-grp g-p">
    <h2 class="sh-sec">protection</h2>
    ${card({ buy: 'freeze', art: SHOP_ART.freeze, name: 'gel de série', meta: S.premium ? '' : `${fz}/${FREEZE_MAX}`, off: S.premium || full,
      right: S.premium ? '<span class="sh-price free">∞</span>' : full ? '<span class="sh-price max">max</span>' : price(FREEZE_PRICE) })}

    </section>
    <section class="sh-grp g-q">
    <h2 class="sh-sec">quêtes à deux</h2>
    ${card({ buy: 'reroll', art: SHOP_ART.reroll, name: 'relance de quête', meta: S.premium ? '' : `${S.rerolls}/${REROLL_MAX}`, off: S.premium || S.rerolls >= REROLL_MAX,
      right: S.premium ? '<span class="sh-price free">∞</span>' : S.rerolls >= REROLL_MAX ? '<span class="sh-price max">max</span>' : price(REROLL_PRICE) })}

    </section>
    <section class="sh-grp g-m">
    <h2 class="sh-sec">mascotte</h2>
    <button class="sh-card" id="wardBtn"><span class="sh-art wd-mini">${mascotSvg('happy')}</span>
      <span class="sh-name"><b>garde-robe</b><small>${WEAR.filter(w => ownsWear(w.id)).length}/${WEAR.length} · chapeaux, écharpes, décors</small></span>${ico('ChevronRight', 'wd-go')}</button>

    </section>
    <section class="sh-grp g-t">
    <h2 class="sh-sec">couleurs</h2>
    <div class="sh-themes">
      ${THEMES.filter(t => t.id).map(t => {
        const own = ownsTheme(t.id), on = S.settings.theme === t.id;
        return `<button class="sh-card sh-theme ${on ? 'on' : ''}" data-theme="${t.id}" style="--ta:${t.a}">
          <span class="sh-art">${SHOP_ART.theme(t.a)}${own ? '' : `<i class="sh-lock">${ico('Lock')}</i>`}</span>
          <b>${t.name}</b>${own ? (on ? `<span class="sh-price on">${ico('Check')}</span>` : '<span class="sh-price">&nbsp;</span>') : price(THEME_PRICE)}</button>`;
      }).join('')}
    </div>

    </section>
    <section class="sh-grp g-k">
    <h2 class="sh-sec">code promo</h2>
    ${S.premium ? `<div class="set-card set-list"><button class="set-row set-danger hold-btn" id="promoOff" data-hold="2500" data-hold-hint="maintiens appuyé 2,5 secondes pour désactiver le code">${ico('Sparkles', 'set-ico')}<span>désactiver Freebearing</span></button></div>`
      : `<form class="promo" id="promoForm"><input id="promoIn" placeholder="entre ton code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="32"><button class="pill soft" type="submit">valider</button></form>`}
    </section>`;
  renderChest();
}
function buyReroll(then) {
  if (S.premium || S.rerolls >= REROLL_MAX) return;
  confirmBuy('une relance de quête', REROLL_PRICE, SHOP_ART.reroll, () => { S.rerolls++; toast(`relance prête · ${S.rerolls}/${REROLL_MAX}`); if (then) then(); });
}
function bindShop() {
  const body = $('#shopBody');
  body.addEventListener('click', e => {
    const th = e.target.closest('.sh-theme[data-theme]');
    if (e.target.closest('[data-buy="freeze"]')) {
      if (S.freezes >= FREEZE_MAX) return;
      confirmBuy('un gel de série', FREEZE_PRICE, SHOP_ART.freeze, () => { S.freezes++; if (!useFreezes()) toast(`gel prêt · ${S.freezes}/${FREEZE_MAX}`); });   // gel utilisé tout de suite : son propre message
    } else if (e.target.closest('[data-buy="reroll"]')) {
      buyReroll();
    } else if (e.target.closest('[data-buy="boost"]')) {
      confirmBuy("un boost d'xp ×2", BOOST_PRICE, SHOP_ART.boost, () => { addBoost(BOOST_MIN); toast(`boost ×2 actif · encore ${fmtLeft(S.boost.until - Date.now())}`); });
    } else if (e.target.closest('[data-buy^="chest-"]')) {
      const r = e.target.closest('[data-buy^="chest-"]').dataset.buy.slice(6);
      if (!CHEST[r] || S.chests.length >= CHEST_MAX) return;
      confirmBuy(`un coffre ${CHEST[r].name}`, CHEST_PRICE[r], SHOP_ART.chest(r), () => { giveChest(r); setTimeout(openChest, calm.matches ? 0 : 350); });
    } else if (e.target.closest('#wardBtn')) openWard();
    else if (th) pickTheme(th.dataset.theme);
  });
  $('#wardBody').addEventListener('click', e => { const w = e.target.closest('[data-wear]'); if (w) tapWear(w.dataset.wear); });
  body.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'promoForm') redeem($('#promoIn').value);
  });
}

/* ---- Connexions : les tâches recopiées dans Google Agenda et dans Notion (serveur : push/links.js) ----
   La section n'apparaît que pour ce que le serveur sait faire (identifiants configurés). */
const LINK_INFO = { gcal: { name: 'google agenda', ico: 'Calendar', open: 'ouvrir google agenda' }, notion: { name: 'notion', ico: 'Tasks', open: 'ouvrir le tableau' } };
let LK = null, lkT = null;
const lkKinds = () => LK ? Object.keys(LINK_INFO).filter(k => LK[k] && LK[k].ok) : [];
function linkSection() {
  if (!acct || !lkKinds().length) return '';
  const note = k => {
    const l = LK[k], n = LINK_INFO[k];
    if (!l.on) return '';
    if (l.err) return `<p class="note set-note">${l.err === 'gone' ? `${n.name} : l’endroit où allaient tes tâches n’existe plus.` : `${n.name} : la connexion a expiré.`} <button class="lk-again" data-link-again="${k}">reconnecter</button></p>`;
    return `<p class="note set-note">${n.name} : ${l.wait ? 'envoi en cours, ' : ''}${l.n} ${plural(l.n, 'tâche envoyée', 'tâches envoyées')}${l.url ? ` · <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${n.open}</a>` : ''}</p>`;
  };
  return `
    <section class="set-sec">
      <h2 class="set-h">connexions</h2>
      <div class="set-card set-list">
        ${lkKinds().map(k => `<div class="switch set-row"><span>${ico(LINK_INFO[k].ico, 'set-ico')}${LINK_INFO[k].name}</span><button class="tgl ${LK[k].on ? 'on' : ''}" data-link="${k}" role="switch" aria-checked="${LK[k].on}" aria-label="Envoyer mes tâches dans ${LINK_INFO[k].name}"></button></div>`).join('')}
      </div>
      ${lkKinds().map(note).join('') || '<p class="note set-note">tes tâches s’y ajoutent et se mettent à jour toutes seules.</p>'}
    </section>`;
}
async function loadLinks() {
  clearTimeout(lkT);
  if (!acct) return;
  try {
    const { s, j } = await api('/link');
    if (s !== 200 || !acct) return;
    const was = JSON.stringify(LK); LK = j;
    if (tab !== 'settings') return;
    if (was !== JSON.stringify(j)) renderSettings();
    if (lkKinds().some(k => j[k].wait)) { clearTimeout(lkT); lkT = setTimeout(loadLinks, 4000); }   // premier envoi : le compte avance sous les yeux
  } catch {}
}
async function linkOn(k) {
  haptic('light');
  try {
    if (acct.dirty) await cloudPush();                       // le serveur part de la dernière version des tâches
    const { s, j } = await api('/link/start', { k });
    if (s === 200 && /^https:\/\/(accounts\.google\.com|api\.notion\.com)\//.test(j.url)) location.assign(j.url);
    else nope('impossible pour le moment');
  } catch { nope('serveur injoignable'); }
}
async function linkOff(k) {
  try {
    const { s, j } = await api('/link/off', { k });
    if (s !== 200) { nope('impossible pour le moment'); return; }
    LK = j; renderSettings(); haptic('light'); toast(`${LINK_INFO[k].name} déconnecté`);
  } catch { nope('serveur injoignable'); }
}
// Retour de Google ou de Notion (?lien=…). Sur iPhone, la page peut s'ouvrir hors de l'app : on y renvoie.
function linkReturn() {
  const q = new URLSearchParams(location.search), k = q.get('lien');
  if (!k) return;
  q.delete('lien');
  history.replaceState(history.state, '', APP_URL + (String(q) ? '?' + q : ''));
  whenReady(() => {
    if (!LINK_INFO[k]) nope('connexion impossible, réessaie');
    else if (!acct) elsewhere();
    else { setTab('settings'); toast(`${LINK_INFO[k].name} connecté`); }
  });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab === 'settings') loadLinks(); });

// Rappels : on les accepte ou on les refuse, rien d'autre à régler. Même rythme pour tous (settings.level et time, fixes).
const slotsNote = () => { const l = R.slots(S.settings.level, S.settings.time).map(x => +x.slice(0, 2) + ' h'); return `à ${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}, tant que rien n’est coché`; };
// Une ligne de réglage : un titre, et s'il le faut une phrase courte dessous. Un interrupteur se touche sur toute sa ligne.
const setT = (l, sub = '') => `<span class="set-t">${l}${sub ? `<small>${sub}</small>` : ''}</span>`;
const setSwitch = (id, ic, l, on, sub = '') => `<div class="switch set-row"><span>${ico(ic, 'set-ico')}${setT(l, sub)}</span><button class="tgl ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${!!on}" aria-label="${l}"></button></div>`;
const setTgl = (id, on) => { const b = $('#' + id); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } };   // sans redessiner : le bouton glisse
let appVer = '';
async function showVer() {                                 // version installée : le nom du cache du service worker
  try { appVer = ((await caches.keys()).map(k => /^bearing-v(\d+)$/.exec(k)).filter(Boolean).map(m => +m[1]).sort((a, b) => b - a)[0] || '') + ''; } catch {}
  const el = $('#setVer'); if (el && appVer) el.textContent = `bearing · version ${appVer}`;
}
function renderSettings() {
  const st = S.settings, on = notifOn(), p = S.profile, i = rankIndex(S.xp);
  const prevScroll = $('#settings').scrollTop, foc = $('#setBody').contains(document.activeElement) ? document.activeElement.id : '';
  $('#setBody').innerHTML = `
    <nav class="pg-bar set-back"><button class="pill soft" id="setBack">${ico('ChevronLeft')}profil</button></nav>
    <header class="top"><h1 class="word"><span>paramètres</span></h1></header>
    <div class="set-cols"><div>
    <section class="set-sec">
      <button class="set-card set-profile" id="setProfile">
        <span class="me set-av" style="${p.avatar ? `background-image:url(&quot;${esc(p.avatar)}&quot;)` : ''}">${p.avatar ? '' : esc((p.name || 'V').trim().charAt(0).toUpperCase())}</span>
        <span class="set-id"><b>${esc(p.name || 'Voyageur')}</b><small>photo, nom, bio</small></span>
        ${ico('ChevronRight', 'set-go')}
      </button>
    </section>
    ${accountSection()}
    ${linkSection()}
    <section class="set-sec">
      <h2 class="set-h">notifications</h2>
      <div class="set-card">
        ${setSwitch('tglNotif', 'Bell', 'rappels', on, on ? slotsNote() : 'pour tes tâches et ta série')}
      </div>
      ${notifWarn() ? `<p class="note set-note">${notifWarn()}</p>` : ''}
    </section>
    </div><div>
    <section class="set-sec">
      <h2 class="set-h">couleur</h2>
      <div class="set-card themes" role="radiogroup" aria-label="Couleur de l'app">
        ${THEMES.map(t => `<button class="theme ${st.theme === t.id ? 'on' : ''} ${ownsTheme(t.id) ? '' : 'locked'}" data-theme="${t.id}" role="radio" aria-checked="${st.theme === t.id}" style="--ta:${t.a};--tb:${t.bg}"><i>${ownsTheme(t.id) ? '' : ico('Lock')}</i><span>${t.name}</span>${ownsTheme(t.id) ? '' : `<small>${ico('Coin')}${THEME_PRICE}</small>`}</button>`).join('')}
      </div>
    </section>
    <section class="set-sec">
      <h2 class="set-h">sons et animations</h2>
      <div class="set-card set-list">
        ${setSwitch('tglSound', 'Volume', 'effets sonores', st.sound)}
        ${setSwitch('tglHaptics', 'Bolt', 'vibrations', st.haptics)}
        ${setSwitch('tglCalm', 'Play', 'mode calme', st.calm, calmOS.matches && !st.calm ? 'déjà actif : ton appareil demande moins d’animations' : 'coupe les animations')}
      </div>
    </section>
    <section class="set-sec">
      <h2 class="set-h">données</h2>
      <div class="set-card set-list">
        <button class="set-row" id="exportBtn">${ico('Download', 'set-ico')}${setT('exporter une sauvegarde', 'un fichier à garder')}</button>
        <button class="set-row" id="importBtn">${ico('Upload', 'set-ico')}${setT('importer une sauvegarde', 'remplace tes données actuelles')}</button>
        <button class="set-row set-danger hold-btn" id="resetBtn" data-hold="3000" data-hold-hint="maintiens appuyé 3 secondes pour tout effacer">${ico('Trash', 'set-ico')}${setT('tout effacer', acct ? 'sur cet appareil ; ton compte est gardé' : 'tes tâches et ta progression')}</button>
      </div>
    </section>
    <section class="set-sec">
      <h2 class="set-h">aide</h2>
      <div class="set-card set-list">
        <button class="set-row" id="replayTuto">${ico('Sparkles', 'set-ico')}${setT('revoir le tuto')}${ico('ChevronRight', 'set-go')}</button>
        <a class="set-row" href="privacy.html" target="_blank" rel="noopener">${ico('Lock', 'set-ico')}${setT('confidentialité')}${ico('ChevronRight', 'set-go')}</a>
      </div>
      <p class="note set-ver" id="setVer">${appVer ? `bearing · version ${appVer}` : ''}</p>
    </section>
    </div></div>`;
  $('#settings').scrollTop = prevScroll;
  if (foc && $('#' + foc)) $('#' + foc).focus({ preventScroll: true });   // le clavier ne perd pas sa place
}

function bindNotif() {
  const body = $('#setBody');
  body.addEventListener('click', async e => {
    const row = e.target.closest('.switch');
    if (row && !e.target.closest('.tgl')) { row.querySelector('.tgl').click(); return; }
    const th = e.target.closest('.theme[data-theme]');
    if (th) pickTheme(th.dataset.theme);
    else if (e.target.closest('#setProfile')) openProfile(!S.profile.name);
    else if (e.target.closest('#setLogin')) googleLogin();
    else if (e.target.closest('#setHandle')) openHandle();
    else if (e.target.closest('#setSync')) syncNow();
    else if (e.target.closest('#tglSugg')) setSugOff(!FR.me.sugOff);
    else if (e.target.closest('[data-link]')) { const k = e.target.closest('[data-link]').dataset.link; if (LK[k].on) linkOff(k); else linkOn(k); }
    else if (e.target.closest('[data-link-again]')) linkOn(e.target.closest('[data-link-again]').dataset.linkAgain);
    else if (e.target.closest('#setLogout')) { haptic('light'); signedOut(); toast('déconnecté'); }
    else if (e.target.closest('#setLogoutAll')) {
      try { const { s } = await api('/logout', { all: true }); if (s !== 200) { nope('impossible pour le moment'); return; } } catch { nope('serveur injoignable'); return; }
      haptic('light'); signedOut(true); toast('déconnecté de tous tes appareils');
    }
    else if (e.target.closest('#setBack')) { setTab(wide.matches ? 'home' : 'panel'); haptic('tick'); }
    else if (e.target.closest('#tglHaptics')) { S.settings.haptics = !S.settings.haptics; save(); setTgl('tglHaptics', S.settings.haptics); syncSwitches(); renderList(); haptic('success'); sfx('toggle', S.settings.haptics); }
    else if (e.target.closest('#tglCalm')) { S.settings.calm = !S.settings.calm; save(); applyCalm(); if (calmOS.matches) renderSettings(); else setTgl('tglCalm', S.settings.calm); haptic('light'); sfx('toggle', S.settings.calm); }
    else if (e.target.closest('#tglSound')) { S.settings.sound = !S.settings.sound; save(); setTgl('tglSound', S.settings.sound); if (S.settings.sound) { BearingSfx.unlock(); sfx('toggle', true); } }
    else if (e.target.closest('#tglNotif')) { sfx('toggle', !notifOn()); setNotif(!notifOn()); }
    else if (e.target.closest('#replayTuto')) openTuto(true);
    else if (e.target.closest('#exportBtn')) exportData();
    else if (e.target.closest('#importBtn')) $('#fileImport').click();
  });
}

/* ============================== Compte et amis ============================== */
/* Connexion Google (le serveur push/ vérifie le jeton), pseudo, sauvegarde synchronisée, amis : classement de la semaine,
   séries à deux, profils publics, encouragements. Le compte est rangé à part (bearing:acct), jamais dans S. */
const GOOGLE_ID = '43577623667-4pehcfnvj0hlrl1dcbc572nte18ujqqh.apps.googleusercontent.com';   // identifiant client OAuth Google (type « application Web »)
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');
const GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

async function api(path, body) {
  const h = {};
  if (body) h['Content-Type'] = 'application/json';
  if (acct) h.Authorization = 'Bearer ' + acct.token;
  const r = await fetch(PUSH_URL + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && acct && path !== '/auth') signedOut(true);
  return { s: r.status, j };
}
const rnd = () => b64(crypto.getRandomValues(new Uint8Array(18)));

/* ---- Connexion : on part chez Google, qui revient sur l'app avec #id_token=… (le jeton prouve le compte, le serveur le vérifie) */
function googleLogin() {
  if (!GOOGLE_ID) { nope('connexion bientôt disponible'); return; }
  const n = rnd();
  localStorage.setItem(NONCE_KEY, JSON.stringify({ n, at: Date.now() }));
  const q = new URLSearchParams({ client_id: GOOGLE_ID, redirect_uri: APP_URL, response_type: 'id_token', scope: 'openid', nonce: n, state: n, prompt: 'select_account' });
  haptic('light');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
const pendingNonce = () => { const p = readJ(NONCE_KEY); return p && Date.now() - p.at < 15 * 60e3 ? p.n : ''; };
// Retour de Google. Sur iPhone, il arrive que la page s'ouvre ailleurs que dans l'app : le serveur garde alors
// le jeton quelques minutes et l'app le récupère en revenant au premier plan (authPoll).
let authing = false;
function authReturn() {
  const h = new URLSearchParams(location.hash.slice(1)), tok = h.get('id_token'), st = h.get('state') || '';
  if (!tok && !h.get('error')) return;
  history.replaceState(history.state, '', APP_URL + location.search);
  if (!tok) { localStorage.removeItem(NONCE_KEY); return; }
  const mine = st && st === pendingNonce();
  if (mine) localStorage.removeItem(NONCE_KEY);        // le relais (authPoll) n'a plus lieu d'être
  authing = true;
  // Connexion lancée ici : la session est pour cette page. Sinon (page ouverte hors de l'app, ou lien fabriqué par
  // quelqu'un d'autre) : jamais de session ici ; le serveur la garde 2 min pour l'app, sur le même réseau seulement.
  api('/auth', { id_token: tok, nonce: st, handoff: !mine }).then(({ s, j }) => {
    authing = false;
    if (s !== 200) { whenReady(() => nope('connexion impossible')); return; }
    if (mine && j.token) signedIn(j.token, j.me);
    else if (j.handoff) whenReady(elsewhere);
  }).catch(() => { authing = false; whenReady(() => nope('serveur injoignable')); });
}
function elsewhere() {
  const d = $('#dlgAcct');
  $('#acctBody').innerHTML = `${mzRow('happy', 'ac-mz', 'wave')}<button class="primary" id="acOk">ok</button>`;
  d.oncancel = null;
  d.onclick = e => { if (e.target.closest('#acOk')) d.close(); };
  d.showModal(); mzShow(d.querySelector('.mz-row'), 'c’est bon ! retourne dans bearing.', 200);
}
async function authPoll() {
  const n = pendingNonce();
  if (!n || acct || authing) return;
  try {
    const { j } = await api('/auth/poll?n=' + encodeURIComponent(n));
    if (!j.token) return;
    localStorage.removeItem(NONCE_KEY);
    acct = { token: j.token, id: '', handle: '', rev: 0 };
    const me = await api('/me');
    if (me.s === 200) signedIn(j.token, me.j.me); else { acct = null; saveAcct(); }
  } catch {}
}
// Connecté : on décide quelle sauvegarde garder, puis le pseudo, puis les amis.
async function signedIn(token, me) {
  acct = { token, id: me.id, handle: me.handle, inv: me.inv, rev: 0, dirty: 0 }; saveAcct();
  cloudReady = true;
  haptic('success'); sfx('streak');
  const local = S.tasks.length || S.xp > 0 || Object.keys(S.log).length;
  if (me.hasBackup) {
    const b = await api('/backup');
    if (b.s === 200 && b.j.data) {
      if (!local) { applyBackup(b.j); toast('sauvegarde récupérée'); }
      else { await pickBackup(b.j); }
    } else await cloudPush(true);
  } else await cloudPush(true);
  if (notifOn() && canPush()) pushStart();                 // l'abonnement push est rattaché au compte (encouragements, amis)
  await loadFriends();
  whenReady(() => { if (!acct.handle) openHandle(true); else inviteAfterLogin(); });
  renderSettings();
}
function signedOut(expired) {
  if (!acct) return;
  const tok = acct.token; acct = null; FR = null; LK = null; cloudErr = ''; saveAcct();
  try { localStorage.removeItem(FR_KEY); } catch {}
  dropBase();
  if (pushSub) pushApi('/meta', { endpoint: pushSub.endpoint, meta: buildMeta(), tz: zone(), logout: true }).catch(() => {});
  if (!expired) fetch(PUSH_URL + '/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }).catch(() => {});
  renderFriends(); renderSettings(); frDot();
}

/* ---- Deux sauvegardes : celle du téléphone et celle du compte → on choisit */
function pickBackup(bk) {
  let cloud;
  try { cloud = sanitize(JSON.parse(bk.data)); } catch { return cloudPush(true); }
  const line = s => `${s.tasks.length} ${plural(s.tasks.length, 'tâche', 'tâches')} · ${s.xp.toLocaleString('fr-FR')} xp`;
  return new Promise(res => {
    $('#acctBody').innerHTML = `
      ${mzRow('wow', 'ac-mz')}
      <div class="ac-pick">
        <button class="ac-opt" data-keep="cloud">${ico('Users', 'ac-ico')}<b>ton compte</b><small>${line(cloud)}</small></button>
        <button class="ac-opt" data-keep="local">${ico('Home', 'ac-ico')}<b>ce téléphone</b><small>${line(S)}</small></button>
      </div>`;
    const d = $('#dlgAcct');
    d.onclick = async e => {
      const o = e.target.closest('[data-keep]'); if (!o) return;
      d.onclick = null; d.close();
      if (o.dataset.keep === 'cloud') { applyBackup(bk); toast('sauvegarde du compte récupérée'); }
      else await cloudPush(true);
      res();
    };
    d.oncancel = e => e.preventDefault();               // il faut choisir
    d.addEventListener('close', function again() { if (d.onclick) setTimeout(() => d.showModal(), 50); else d.removeEventListener('close', again); });
    whenReady(() => { d.showModal(); mzShow(d.querySelector('.mz-row'), 'deux sauvegardes ! laquelle on garde ?', 200); });
  });
}
/* ---- Dernière version commune à ce téléphone et au compte : elle dit qui a changé quoi quand deux appareils ont écrit
   chacun de leur côté (merge.js). Les images y sont remplacées par leur empreinte, pour ne pas les garder deux fois. */
const BASE_KEY = 'bearing:base', IMGS = ['avatar', 'banner'];
const imgHash = v => v ? '#' + BearingMerge.hash(v) : '';
function setBase(json) {
  try {
    const o = JSON.parse(json), pic = {};
    IMGS.forEach(k => { pic[k] = imgHash((o.profile || {})[k]); if (o.profile) o.profile[k] = ''; });
    localStorage.setItem(BASE_KEY, JSON.stringify({ id: acct.id, pic, o }));
  } catch { dropBase(); }                                  // plus de place : sans base, la fusion garde tout des deux côtés
}
function dropBase() { try { localStorage.removeItem(BASE_KEY); } catch {} }
// Un autre appareil a écrit entre-temps : on fusionne sa version avec la nôtre. Renvoie false si c'est impossible pour l'instant.
async function cloudMerge() {
  const { s, j } = await api('/backup');
  if (s !== 200 || !acct || !self.BearingMerge) return false;
  if (j.data) {
    if (!(acct.sent || []).includes(BearingMerge.hash(j.data))) {         // sinon : c'est notre propre envoi, dont la réponse s'était perdue
      let theirs; try { theirs = sanitize(JSON.parse(j.data)); } catch { return false; }
      const mine = sanitize(JSON.parse(JSON.stringify(S))), b = readJ(BASE_KEY), base = b && b.o && b.id === acct.id ? sanitize(b.o) : null;
      const pics = {};
      [mine, theirs].forEach(x => IMGS.forEach(k => { const v = x.profile[k]; x.profile[k] = imgHash(v); if (v) pics[x.profile[k]] = v; }));
      if (base) Object.assign(base.profile, b.pic);
      const out = BearingMerge.merge(base, mine, theirs, { dayCoins, goals: GOALS });
      IMGS.forEach(k => { out.profile[k] = pics[out.profile[k]] || ''; });
      applying = true;
      try {
        S = sanitize(out); if (!S.dist) distReady(); if (!S.goals) goalsReady(); checkAchv(); save(); applyTheme(); applyCalm(); render(); scheduleReminders();
        if (tab === 'settings') renderSettings();
      } finally { applying = false; }
    }
    setBase(j.data);
  }
  acct.rev = j.rev || 0; acct.dirty = 1; acct.sent = []; saveAcct();
  return true;
}
function applyBackup(bk) {
  let data; try { data = sanitize(JSON.parse(bk.data)); } catch { return false; }
  applying = true;
  S = data; if (!S.dist) distReady(); checkAchv(); save(); view = today(); applyTheme(); applyCalm(); render(); scheduleReminders();
  applying = false;
  cloudErr = ''; acct.rev = bk.rev; acct.at = bk.at || acct.at; acct.dirty = 0; saveAcct(); setBase(bk.data);
  if (tab === 'settings') renderSettings();
  return true;
}

/* ---- Synchro : chaque changement part ~4 s plus tard (tout de suite si l'app passe en arrière-plan) ;
   à l'ouverture, on récupère d'abord ce qu'un autre appareil aurait envoyé. */
// Images du profil public, réduites : photo 128 × 128, bannière 900 × 300 (gardées en mémoire tant qu'elles ne changent pas).
const pubPic = {};
function smallPic(key, W, H, q, max) {
  const src = S.profile[key] || '', c0 = pubPic[key];
  if (c0 && c0.src === src) return Promise.resolve(c0.out);
  if (!src) { pubPic[key] = { src, out: '' }; return Promise.resolve(''); }
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'), k = Math.max(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
      c.width = W; c.height = H; c.getContext('2d').drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
      let out = ''; try { out = c.toDataURL('image/jpeg', q); } catch {}
      pubPic[key] = { src, out: out.length < max ? out : '' }; res(pubPic[key].out);
    };
    im.onerror = () => { pubPic[key] = { src, out: '' }; res(''); };
    im.src = src;
  });
}
const avatarSmall = () => smallPic('avatar', 128, 128, .8, 60000);
const bannerSmall = () => smallPic('banner', 900, 300, .72, 160000);
const weekStart = (td = today()) => addDays(td, -((parse(td).getDay() + 6) % 7));
const myWeekXp = () => { const from = weekStart(), td = today(); return Object.entries(S.lbLog).reduce((a, [d, v]) => d >= from && d <= td ? a + v : a, 0); };
// Tâches cochées par jour et par catégorie sur les 14 derniers jours : le serveur en tire l'avancement des quêtes à deux.
function catDays() {
  const from = addDays(today(), -13), out = {};
  S.tasks.forEach(t => Object.keys(t.done).forEach(d => {
    if (d < from) return;
    const c = CAT[t.cat] ? t.cat : 'autre';
    (out[d] = out[d] || {})[c] = (out[d][c] || 0) + 1;
  }));
  return out;
}
async function buildPub() {
  const xpDays = {};                                    // xp du classement (sans coffres ni boosts)
  Object.keys(S.lbLog).sort().slice(-21).forEach(d => { xpDays[d] = S.lbLog[d]; });
  return {
    name: S.profile.name, bio: S.profile.bio || '', avatar: await avatarSmall(), banner: await bannerSmall(), color: S.profile.bannerColor || '', rank: rankIndex(S.xp), xp: S.xp,
    streak: currentStreak(), best: bestStreak(), dist: DIST.reduce((a, d) => a + distLv(d), 0),
    days: Object.keys(S.log).filter(d => S.log[d] > 0).sort().slice(-400), xpDays, cats: catDays(),
  };
}
async function cloudPush(force = false) {
  if (!acct) return;
  clearTimeout(cloudT);
  if (cloudBusy) { cloudT = setTimeout(() => cloudPush(force), 1500); return; }
  cloudBusy = true;
  try {
    for (let n = 0; n < 4 && acct; n++) {
      const pub = await buildPub(), data = JSON.stringify(S);
      if (!acct) return;
      if (self.BearingMerge) { acct.sent = [...(acct.sent || []), BearingMerge.hash(data)].slice(-8); saveAcct(); }   // envois sans réponse connue
      const { s, j } = await api('/sync', { data, pub, base: acct.rev || 0, tz: zone(), force });
      if (!acct) return;
      if (s === 409) { if (await cloudMerge()) continue; return; }   // un autre appareil a écrit entre-temps : on fusionne, puis on renvoie
      if (s !== 200) { cloudErr = s === 413 ? 'heavy' : 'net'; return; }
      cloudErr = ''; acct.rev = j.rev; acct.at = j.at; acct.dirty = 0; acct.sent = []; setBase(data);
      if (JSON.stringify(S) !== data) { acct.dirty = 1; clearTimeout(cloudT); cloudT = setTimeout(cloudPush, 4000); }   // modifié pendant l'envoi : à renvoyer
      saveAcct();
      return;
    }
  } catch { cloudErr = 'net'; } finally { cloudBusy = false; paintSync(); }
}
async function cloudPull() {
  if (!acct) return;
  try {
    const { s, j } = await api('/me');
    if (s !== 200 || !acct) return;
    acct.handle = j.me.handle; acct.inv = j.me.inv; acct.id = j.me.id; saveAcct();
    if ((j.me.rev || 0) > (acct.rev || 0) && !acct.dirty) {
      const b = await api('/backup');
      if (b.s === 200 && b.j.data && !acct.dirty) applyBackup(b.j);
    } else if (acct.dirty) cloudPush();
  } catch {}
}
// Ouverture : une session précédente avait des changements en attente → ils partent ; sinon on récupère avant d'écrire.
async function cloudStart() {
  if (!acct) return;
  if (wasDirty) { cloudReady = true; await cloudPush(); }
  else {
    acct.dirty = 0;                                      // ce que l'ouverture a écrit (connexion du jour…) attend la récupération
    await cloudPull(); cloudReady = true;
    if (acct && acct.dirty) cloudSoon();
  }
  loadFriends();
}
document.addEventListener('visibilitychange', () => {
  if (!acct) { if (!document.hidden) authPoll(); return; }
  if (document.hidden) { if (acct.dirty && cloudReady) cloudPush(); }
  else { cloudPull(); if (tab === 'friends') loadFriends(); }
});

/* ---- Pseudo */
const slug = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9_.]/g, '').replace(/^\.+|\.+$/g, '').slice(0, 20);
let hT = null;
function openHandle(first) {
  const d = $('#dlgAcct');
  let v = acct.handle || slug(S.profile.name);
  if (v.length < 3) v = 'voyageur' + Math.floor(Math.random() * 900 + 100);
  $('#acctBody').innerHTML = `
    <form class="ac-handle" id="hForm">
      <h3>ton pseudo</h3>
      <label class="ac-in"><span>@</span><input id="hIn" value="${esc(v)}" maxlength="20" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>
      <small class="ac-state" id="hState">&nbsp;</small>
      <button class="primary" id="hOk" type="submit">valider</button>
      ${first ? '' : '<button class="ghost" type="button" id="hNo">annuler</button>'}
    </form>`;
  d.oncancel = null; d.onclick = e => { if (e.target.closest('#hNo')) d.close(); };
  d.showModal();
  const inp = $('#hIn'), st = $('#hState'), ok = $('#hOk');
  const check = async () => {
    const h = inp.value.toLowerCase().trim();
    if (h === acct.handle) { st.className = 'ac-state ok'; st.innerHTML = `${ico('Check')}c'est le tien`; ok.disabled = false; return; }
    if (!/^[a-z0-9_.]{3,20}$/.test(h)) { st.className = 'ac-state'; st.textContent = '3 à 20 lettres, chiffres, . ou _'; ok.disabled = true; return; }
    try {
      const { j } = await api('/handle?h=' + encodeURIComponent(h));
      if (inp.value.toLowerCase().trim() !== h) return;
      st.className = 'ac-state ' + (j.free ? 'ok' : 'no'); st.innerHTML = j.free ? `${ico('Check')}libre` : 'déjà pris'; ok.disabled = !j.free;
      if (!j.free && first && h === v && !inp.dataset.typed) { inp.value = (h.slice(0, 17) + Math.floor(Math.random() * 90 + 10)); check(); }
    } catch { st.textContent = ''; ok.disabled = false; }
  };
  inp.oninput = () => { inp.dataset.typed = 1; inp.value = inp.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''); clearTimeout(hT); hT = setTimeout(check, 280); };
  check();
  $('#hForm').onsubmit = async e => {
    e.preventDefault();
    const h = inp.value.toLowerCase().trim(); ok.disabled = true;
    try {
      const { s, j } = await api('/handle', { handle: h });
      if (s !== 200) { st.className = 'ac-state no'; st.textContent = j.error || 'impossible'; return; }
      acct.handle = j.me.handle; saveAcct(); d.close(); haptic('success');
      toast('@' + acct.handle); loadFriends(); renderSettings();
      if (first) inviteAfterLogin();
    } catch { nope('serveur injoignable'); } finally { ok.disabled = false; }
  };
}

/* ---- Liens : …/?ami=<pseudo>&c=<code> (invitation, amis tout de suite) ou …/?ami=<pseudo> (profil public) */
let openAmis = false;
function readInvite() {
  const q = new URLSearchParams(location.search), h = (q.get('ami') || '').toLowerCase();
  if (q.get('tab') === 'amis') { openAmis = true; history.replaceState(history.state, '', APP_URL + location.hash); }
  if (!h) return;
  history.replaceState(history.state, '', APP_URL + location.hash);
  if (/^[a-z0-9_.]{3,20}$/.test(h)) localStorage.setItem(INV_KEY, JSON.stringify({ h, c: (q.get('c') || '').slice(0, 20), at: Date.now() }));
}
function inviteAfterLogin() {
  const v = readJ(INV_KEY);
  if (!v || Date.now() - v.at > 7 * 864e5) return;
  if (acct && v.h === acct.handle) { localStorage.removeItem(INV_KEY); return; }
  localStorage.removeItem(INV_KEY);
  if (tab !== 'friends') setTab('friends');
  openFriend(v.h, v.c);
}
async function shareInvite() {
  if (!acct) return googleLogin();
  if (!acct.handle) return openHandle();
  const url = `${APP_URL}?ami=${encodeURIComponent(acct.handle)}&c=${encodeURIComponent(acct.inv || '')}`;
  haptic('light');
  try { if (navigator.share) { await navigator.share({ title: 'bearing', text: `on fait une série ensemble sur bearing ? je suis @${acct.handle}`, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('lien copié'); } catch { prompt('ton lien', url); }
}

/* ---- Onglet amis */
let frBusy = false, frAt = 0;
async function loadFriends() {
  if (!acct || frBusy) return;
  frBusy = true;
  try {
    const { s, j } = await api('/friends');
    if (s === 200 && acct) { FR = j; frAt = Date.now(); try { localStorage.setItem(FR_KEY, JSON.stringify(j)); } catch {} if (j.me) { acct.handle = j.me.handle; acct.inv = j.me.inv; saveAcct(); } }
  } catch {} finally { frBusy = false; }
  if (tab === 'friends') renderFriends();
  frDot(); renderDuos(); await claimDuos(); await claimGifts(); maybeQuestPop();
}
// Point sur l'onglet : une demande d'ami ou une nouvelle pas encore vue.
function frDot() {
  const t = document.querySelector('.tab[data-tab="friends"]'); if (!t) return;
  const seen = +localStorage.getItem(SEEN_KEY) || 0;
  t.classList.toggle('ping', !!(FR && acct && ((FR.reqIn || []).length || (FR.sug || []).length || newsNow(FR).some(n => n.at > seen))));
}
const frName = u => u.name || '@' + u.handle;
const newsNow = F => ((F && F.news) || []).filter(n => Date.now() - (n.at || 0) < 864e5);   // nouvelles des dernières 24 h
function avHTML(u, cls = '') {
  const c = /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : '';
  return u.avatar ? `<span class="fr-av ${cls}" style="background-image:url(&quot;${esc(u.avatar)}&quot;)"></span>`
    : `<span class="fr-av ${cls}" ${c ? `style="--fc:${c}"` : ''}>${esc(frName(u).replace('@', '').charAt(0).toUpperCase() || '?')}</span>`;
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'à l’instant' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} j`;
}
const NEWS = { req: 'veut être ton ami', friend: 'et toi êtes amis', cheer: 't’encourage', pass: 't’a dépassé', sugok: 'a ajouté ta tâche', gift: 't’offre un gel de série',
  qnew: 'lance une quête à deux avec toi', qdone: 'et toi avez réussi une quête à deux' };
let frSaid = false;
function renderFriends() {
  const b = $('#friendsBody'); if (!b) return;
  if (!acct) {
    b.innerHTML = `
      <header class="shop-head"><h1>amis</h1></header>
      <div class="fr-hello">
        ${mzRow('wink', 'fr-mz')}
        <button class="fr-google" id="frLogin">${GOOGLE_G}<span>continuer avec google</span></button>
      </div>`;
    mzShow(b.querySelector('.mz-row'), 'à deux, les séries tiennent plus longtemps.', calm.matches ? 0 : 250);
    return;
  }
  const F = FR || { friends: [], reqIn: [], reqOut: [], news: [] }, td = today();
  // Un 2ᵉ rendu juste après (liste d'amis reçue) reprend l'animation là où elle en est, au lieu de la couper.
  const board = lbBoard(), going = lbAnim && Date.now() - lbAnim.at < 3000 && lbAnim.key === board.map(lbId).join();
  const lbPrev = going ? lbAnim.prev : lbSeen(), lbD = lbDelta(board, lbPrev);
  const series = [...F.friends].sort((a, c) => c.fs.n - a.fs.n || c.fs.lit - a.fs.lit);
  const seen = +localStorage.getItem(SEEN_KEY) || 0, news = newsNow(F).slice(0, 8);
  const daysLeft = 6 - ((parse(td).getDay() + 6) % 7);
  b.innerHTML = `
    <header class="shop-head"><h1>amis</h1><button class="pill solid" id="frInvite">${ico('Plus')}inviter</button></header>
    ${acct.handle ? '' : `<button class="set-card set-row fr-need" id="frHandle">${ico('User', 'set-ico')}<span>choisis ton pseudo</span>${ico('ChevronRight', 'set-go')}</button>`}
    ${F.reqIn.length ? `<h2 class="sh-sec">demandes</h2><div class="fr-list">${F.reqIn.map(u => `
      <div class="fr-row"><button class="fr-who" data-prof="${esc(u.handle)}">${avHTML(u)}<span><b>${esc(frName(u))}</b><small>@${esc(u.handle)}</small></span></button>
        <button class="fr-act yes" data-acc="${esc(u.id)}" aria-label="Accepter">${ico('Check')}</button><button class="fr-act" data-dec="${esc(u.id)}" aria-label="Refuser">${ico('Cross')}</button></div>`).join('')}</div>` : ''}
    ${(F.sug || []).length ? `<h2 class="sh-sec">propositions</h2><div class="fr-list">${F.sug.map(x => `
      <div class="fr-row fr-sug"><button class="fr-who" data-prof="${esc(x.who.handle)}">${avHTML(x.who)}<span><b>${esc(x.title)}</b><small>${esc(frName(x.who))}${CAT[x.cat] ? ` · <i class="cat-tag" style="--cc:${CAT[x.cat].color}">${esc(CAT[x.cat].name)}</i>` : ''} · ${x.days > 1 ? sugDays(x.days) : 'aujourd’hui'}</small></span></button>
        <button class="fr-act yes" data-sok="${esc(x.id)}" aria-label="Ajouter la tâche">${ico('Plus')}</button><button class="fr-act" data-sno="${esc(x.id)}" aria-label="Refuser">${ico('Cross')}</button></div>`).join('')}</div>` : ''}
    ${F.friends.length ? `
      <h2 class="sh-sec">séries à deux</h2>
      <div class="fs-scroll">${series.map(f => `
        <button class="fs-item ${f.fs.lit ? 'lit' : ''} ${f.fs.n ? '' : 'zero'} ${isTwin(f.duo) ? 'twin' : ''}" data-prof="${esc(f.handle)}">
          ${avHTML(f, 'fs-av')}<span class="fs-n">${flameIco(f.duo)}<b>${f.fs.n}</b></span><small>${esc(frName(f))}</small>
        </button>`).join('')}</div>
      <h2 class="sh-sec lb-h"><span>classement</span><small>${daysLeft ? `encore ${daysLeft} j` : 'dernier jour'}</small></h2>
      <div class="lb" ${going ? `style="--el:${((Date.now() - lbAnim.at) / 1000).toFixed(2)}s"` : ''}>${lbRows(board, lbPrev)}</div>`
    : `${mzRow('happy', 'fr-mz')}<button class="primary fr-big" id="frInvite2">${ico('Link')}inviter un ami</button>`}
    ${news.length ? `<h2 class="sh-sec">nouvelles</h2><div class="fr-news">${news.map(n => `
      <button class="fr-new ${n.at > seen ? 'new' : ''}" data-prof="${esc(n.who.handle)}">${avHTML(n.who)}<span><b>${esc(frName(n.who))}</b> ${NEWS[n.k] || ''}${n.title ? ` « ${esc(n.title)} »` : ''}</span><small>${ago(n.at)}</small></button>`).join('')}</div>` : ''}
    ${suggHTML(F)}
    <h2 class="sh-sec">ajouter</h2>
    <form class="promo fr-search" id="frSearch"><input id="frQ" placeholder="@pseudo" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="21" enterkeyhint="search"></form>
    <div class="fr-list" id="frHits"></div>
    ${F.reqOut.length ? `<div class="fr-list fr-out">${F.reqOut.map(u => `
      <div class="fr-row"><button class="fr-who" data-prof="${esc(u.handle)}">${avHTML(u)}<span><b>${esc(frName(u))}</b><small>@${esc(u.handle)}</small></span></button><span class="fr-wait">${ico('Clock')}</span></div>`).join('')}</div>` : ''}`;
  if (!F.friends.length) { const r = b.querySelector('.mz-row'); if (frSaid) { r.classList.add('in'); mascotSay(r.querySelector('.mz-say'), 'invite un ami : vos séries avancent ensemble.'); } else { frSaid = true; mzShow(r, 'invite un ami : vos séries avancent ensemble.', 250); } }
  if (news.length) setTimeout(() => { localStorage.setItem(SEEN_KEY, String(Math.max(seen, ...news.map(n => n.at)))); frDot(); }, 1500);
  if (F.friends.length) {                                   // place gagnée ou perdue depuis la dernière fois : on la joue une fois
    if (!going && lbPrev && lbPrev.ids.join() !== board.map(lbId).join()) lbAnim = { prev: lbPrev, at: Date.now(), key: board.map(lbId).join() };
    lbMark(board);
    if (lbD.d && !going) setTimeout(() => { haptic(lbD.d > 0 ? 'success' : 'light'); if (lbD.d > 0) sfx('up', false); }, calm.matches ? 0 : 500);
  }
}
/* ---- Classement de la semaine : places gagnées ou perdues, rappel après une tâche
   On garde l'ordre vu la dernière fois (cette semaine). Au rendu suivant, les lignes qui ont bougé glissent de leur
   ancienne place à la nouvelle, et la tienne porte « ▲ 1 » ou « ▼ 1 ». Après une récolte d'xp, une petite fenêtre
   montre le classement : toujours si tu viens de prendre ou de perdre une place, sinon de temps en temps (au hasard,
   2 fois par jour au plus, 2 h d'écart au moins). */
const LB_KEY = 'bearing:lb', LBP_KEY = 'bearing:lbPop';
let lbAnim = null;                                           // animation du classement en cours : ordre d'avant, début
function lbBoard() {
  const F = FR || { friends: [] };
  const meRow = { id: acct ? acct.id : '', handle: acct ? acct.handle : '', name: S.profile.name, avatar: S.profile.avatar || '', color: S.profile.bannerColor, wk: myWeekXp(), me: true };
  return [meRow, ...(F.friends || [])].sort((a, c) => c.wk - a.wk || (a.me ? -1 : c.me ? 1 : 0));
}
const lbId = u => u.me ? 'me' : u.id;
const lbSeen = () => { const v = readJ(LB_KEY); return v && v.wk === weekStart() && Array.isArray(v.ids) ? v : null; };
const lbMark = board => { try { localStorage.setItem(LB_KEY, JSON.stringify({ wk: weekStart(), ids: board.map(lbId) })); } catch {} };
// Places gagnées (amis passés derrière toi) moins places perdues (amis passés devant), parmi ceux déjà là la dernière fois.
function lbDelta(board, prev) {
  if (!prev) return { d: 0, won: [], lost: [] };
  const was = prev.ids, me0 = was.indexOf('me'), me1 = board.findIndex(u => u.me);
  if (me0 < 0) return { d: 0, won: [], lost: [] };
  const won = [], lost = [];
  board.forEach((u, i) => {
    if (u.me) return;
    const o = was.indexOf(u.id); if (o < 0) return;
    if (o < me0 && i > me1) won.push(u); else if (o > me0 && i < me1) lost.push(u);
  });
  return { d: won.length - lost.length, won, lost };
}
// Lignes du classement (de from à to) ; div : pas de toucher (dans la fenêtre de rappel).
function lbRows(board, prev, from = 0, to = board.length, div = false) {
  const was = prev ? prev.ids : null, dl = lbDelta(board, prev).d;
  return board.slice(from, to).map((u, j) => {
    const i = from + j, o = was ? was.indexOf(lbId(u)) : -1;
    const off = o >= 0 && o !== i ? clamp(o, from, to - 1) - i : 0;
    const cls = ['lb-row', u.me && 'lb-me', i < 3 && u.wk && 't' + (i + 1), off && 'moved', u.me && dl > 0 && 'up', u.me && dl < 0 && 'down'].filter(Boolean).join(' ');
    const tag = div ? 'div' : 'button', act = div ? '' : u.me ? 'data-me' : `data-prof="${esc(u.handle)}"`;
    const badge = u.me && dl ? `<em class="lb-dl ${dl > 0 ? 'up' : 'down'}">${ico(dl > 0 ? 'ArrowUp' : 'ArrowDown')}${Math.abs(dl)}</em>` : '';
    return `<${tag} class="${cls}" ${act} style="--i:${j};--from:${off}">
          <i class="lb-pos">${i === 0 && u.wk ? ico('Crown') : i + 1}</i>${avHTML(u)}
          <b class="lb-name">${u.me ? 'toi' : esc(frName(u))}</b>${badge}<span class="lb-xp"><b>${u.wk.toLocaleString('fr-FR')}</b> xp</span>
        </${tag}>`;
  }).join('');
}
const ordinal = n => n + 'ᵉ';                                 // la 1re place s'écrit « en tête »
// Après une récolte : attendre que les autres fenêtres (série, coffre, rang…) soient fermées, puis peut-être le rappel.
let lbWait = null;
function lbSoon() {
  clearInterval(lbWait);
  let k = 0;
  lbWait = setInterval(() => {
    if (++k > 40) { clearInterval(lbWait); return; }
    if (document.querySelector('dialog[open]') || xr || splashOn || document.hidden) return;
    clearInterval(lbWait); setTimeout(() => maybeLbPop(), 700);
  }, 500);
}
async function maybeLbPop(force = false) {
  if (!acct || S.tuto !== 1 || !FR || !(FR.friends || []).length) return;
  if (Date.now() - frAt > 2 * 60e3) await loadFriends();         // l'xp des amis à jour
  if (document.querySelector('dialog[open]') || xr || tab === 'friends') return;   // déjà sous les yeux dans l'onglet amis
  const board = lbBoard(), prev = lbSeen(), dl = lbDelta(board, prev);
  const td = today(), st = readJ(LBP_KEY) || {}, n = st.d === td ? st.n || 0 : 0;
  const random = n < 2 && Date.now() - (st.at || 0) > 2 * 3600e3 && Math.random() < .3;
  if (!force && !dl.d && !random) { if (!prev) lbMark(board); return; }
  try { localStorage.setItem(LBP_KEY, JSON.stringify({ d: td, n: n + 1, at: Date.now() })); } catch {}
  openLbPop(board, prev, dl);
}
function openLbPop(board, prev, dl) {
  const me = board.findIndex(u => u.me), N = board.length;
  const from = N <= 5 ? 0 : clamp(me - 2, 0, N - 5), to = Math.min(N, from + 5);
  const above = board[me - 1], below = board[me + 1];
  const title = dl.d > 0 ? (me === 0 ? 'tu passes en tête !' : `tu passes ${ordinal(me + 1)} !`) : dl.d < 0 ? `${esc(frName(dl.lost[0]))} vient de te doubler` : me === 0 ? 'tu es en tête !' : `tu es ${ordinal(me + 1)} cette semaine`;
  const sub = dl.d > 0 ? `tu viens de doubler ${esc(frName(dl.won[dl.won.length - 1]))}.` : dl.d < 0 ? `tu es ${ordinal(me + 1)} : une tâche ou deux pour reprendre ta place ?` : '';
  const gap = above ? `encore <b>${nfr(above.wk - board[me].wk + 1)} xp</b> pour passer devant ${esc(frName(above))}`
    : below ? `<b>${nfr(board[me].wk - below.wk)} xp</b> d’avance sur ${esc(frName(below))}` : '';
  const days = 6 - ((parse(today()).getDay() + 6) % 7);
  $('#acctBody').innerHTML = `
    <div class="lbp ${dl.d > 0 ? 'up' : dl.d < 0 ? 'down' : ''}">
      <small class="lbp-k">classement de la semaine · ${days ? `encore ${days} j` : 'dernier jour'}</small>
      <h3 class="lbp-t">${title}</h3>
      ${sub ? `<p class="lbp-s">${sub}</p>` : ''}
      <div class="lb lbp-lb">${lbRows(board, prev, from, to, true)}</div>
      ${gap ? `<p class="lbp-gap">${gap}</p>` : ''}
      <button class="primary" id="lbpGo">${ico('Users')}voir le classement</button>
      <button class="ghost" type="button" id="lbpNo">continuer</button>
    </div>`;
  lbMark(board);
  const dlg = $('#dlgAcct');
  dlg.oncancel = null;
  dlg.onclick = e => {
    if (e.target.closest('#lbpNo')) dlg.close();
    else if (e.target.closest('#lbpGo')) { dlg.close(); setTab('friends'); }
  };
  dlg.showModal();
  if (dl.d > 0) { haptic('party'); setTimeout(() => sfx('up', false), calm.matches ? 0 : 900); }
  else haptic(dl.d < 0 ? 'light' : 'medium');
  if (dl.d > 0 && !calm.matches) setTimeout(() => { const r = $('#acctBody .lb-me'); if (r && dlg.open) burst(r, { color: '#ffc83d', n: 16, dist: 4, stars: .5 }); }, 1150);
}
let qT = null;
async function searchFriends(q) {
  const box = $('#frHits'); if (!box) return;
  q = q.toLowerCase().replace(/^@/, '').trim();
  if (q.length < 2) { box.innerHTML = ''; return; }
  try {
    const { j } = await api('/search?q=' + encodeURIComponent(q));
    if (($('#frQ') || {}).value === undefined) return;
    box.innerHTML = (j.users || []).map(u => `
      <div class="fr-row"><button class="fr-who" data-prof="${esc(u.handle)}">${avHTML(u)}<span><b>${esc(frName(u))}</b><small>@${esc(u.handle)}</small></span></button>
        ${u.rel === 'friend' ? `<span class="fr-wait">${ico('Check')}</span>` : u.rel === 'sent' ? `<span class="fr-wait">${ico('Clock')}</span>` : `<button class="fr-act yes" data-add="${esc(u.id)}" aria-label="Ajouter">${ico('Plus')}</button>`}</div>`).join('')
      || `<p class="fr-none">personne avec ce pseudo</p>`;
  } catch {}
}
/* ---- Suggestions d'amis : les amis de tes amis (calculées par le serveur), avec le nombre d'amis en commun.
   « + » envoie une demande, « × » masque la suggestion (elle ne revient pas avant 90 jours). */
function suggHTML(F) {
  const list = (F.sugg || []).filter(u => u && u.handle);
  if (!list.length) return '';
  return `<h2 class="sh-sec">suggestions</h2><div class="fr-list fr-sugg">${list.map(u => `
    <div class="fr-row"><button class="fr-who" data-prof="${esc(u.handle)}">${avHTML(u)}<span><b>${esc(frName(u))}</b><small>${u.common} ${plural(u.common, 'ami', 'amis')} en commun</small></span></button>
      <button class="fr-act yes" data-sgadd="${esc(u.id)}" aria-label="Demander ${esc(frName(u))} en ami">${ico('Plus')}</button><button class="fr-act" data-sghide="${esc(u.id)}" aria-label="Masquer cette suggestion">${ico('Cross')}</button></div>`).join('')}</div>`;
}
const dropSugg = id => { if (FR && FR.sugg) { FR.sugg = FR.sugg.filter(u => u.id !== id); try { localStorage.setItem(FR_KEY, JSON.stringify(FR)); } catch {} } };
async function addSugg(btn) {
  const id = btn.dataset.sgadd; btn.disabled = true;
  try {
    const { s, j } = await api('/friend/add', { id });
    if (s !== 200) { btn.disabled = false; nope(j.error || 'impossible', btn); return; }
    haptic('success'); toast(j.status === 'friend' ? 'nouvel ami' : 'demande envoyée');
    dropSugg(id); renderFriends(); loadFriends();
  } catch { btn.disabled = false; nope('serveur injoignable', btn); }
}
async function hideSugg(btn) {
  const id = btn.dataset.sghide;
  haptic('light'); dropSugg(id); renderFriends();         // tout de suite à l'écran ; le serveur s'en souvient
  try { await api('/friend/hide', { id }); } catch {}
}
async function setSugOff(off) {
  try {
    const { s, j } = await api('/privacy', { sugOff: off });
    if (s !== 200 || !j.me) { nope('impossible pour le moment'); return; }
    if (FR) FR.me = { ...(FR.me || {}), sugOff: !!j.me.sugOff };
    haptic('light'); sfx('toggle', !off); renderSettings();
  } catch { nope('serveur injoignable'); }
}

async function frAction(path, id, msg) {
  try {
    const { s, j } = await api(path, { id });
    if (s !== 200) { nope(j.error || 'impossible'); return null; }
    if (msg) toast(msg);
    await loadFriends();
    return j;
  } catch { nope('serveur injoignable'); return null; }
}
function bindFriends() {
  const b = $('#friendsBody');
  b.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('#frLogin')) googleLogin();
    else if (t.closest('#frInvite') || t.closest('#frInvite2')) shareInvite();
    else if (t.closest('#frHandle')) openHandle();
    else if (t.closest('[data-acc]')) { const j = await frAction('/friend/accept', t.closest('[data-acc]').dataset.acc); if (j) { haptic('party'); sfx('streak'); toast('nouvel ami'); } }
    else if (t.closest('[data-dec]')) { haptic('light'); frAction('/friend/decline', t.closest('[data-dec]').dataset.dec); }
    else if (t.closest('[data-sgadd]')) addSugg(t.closest('[data-sgadd]'));
    else if (t.closest('[data-sghide]')) hideSugg(t.closest('[data-sghide]'));
    else if (t.closest('[data-sok]')) answerSug(t.closest('[data-sok]').dataset.sok, true, t.closest('[data-sok]'));
    else if (t.closest('[data-sno]')) answerSug(t.closest('[data-sno]').dataset.sno, false, t.closest('[data-sno]'));
    else if (t.closest('[data-add]')) {
      const btn = t.closest('[data-add]'); btn.disabled = true;
      try { const { s, j } = await api('/friend/add', { id: btn.dataset.add }); if (s === 200) { haptic('success'); toast(j.status === 'friend' ? 'nouvel ami' : 'demande envoyée'); loadFriends(); } else nope(j.error || 'impossible'); } catch { nope('serveur injoignable'); }
    }
    else if (t.closest('[data-prof]')) openFriend(t.closest('[data-prof]').dataset.prof);
    else if (t.closest('[data-me]')) { haptic('tick'); openProfile(false); }
  });
  b.addEventListener('submit', e => { e.preventDefault(); searchFriends($('#frQ').value); });
  b.addEventListener('input', e => { if (e.target.id === 'frQ') { clearTimeout(qT); qT = setTimeout(() => searchFriends(e.target.value), 300); } });
  $('#friendPage').addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('#fpCheer')) cheer();
    else if (t.closest('#fpSug')) openSuggest();
    else if (t.closest('#fpGift')) openGift();
    else if (t.closest('[data-qcancel]')) cancelQuest(t.closest('[data-qcancel]'));
    else if (t.closest('#fpAdd')) addFromProfile();
    else if (t.closest('#fpAcc')) { const j = await frAction('/friend/accept', fp.u.id); if (j) { haptic('party'); sfx('streak'); toast('nouvel ami'); refreshFriend(); } }
    else if (t.closest('#fpLogin')) googleLogin();
    else if (t.closest('.fp-flame')) { const f = t.closest('.fp-flame'); f.classList.remove('poke'); void f.offsetWidth; f.classList.add('poke'); haptic(f.classList.contains('lit') ? 'ignite' : [12, 50, 12]); }
  });
}
HOLDS.fpRemove = async () => {
  if (!fp || !fp.u) return;
  const j = await frAction('/friend/remove', fp.u.id, 'ami retiré');
  if (j) closeSub();
};

/* ---- Profil d'un ami (ou de quelqu'un d'autre) */
let fp = null;
function openFriend(handle, code = '') {
  const known = FR && [...(FR.friends || []), ...(FR.reqIn || []), ...(FR.reqOut || [])].find(u => u.handle === handle);
  fp = { handle, code, u: known ? { ...known, rel: (FR.friends || []).includes(known) ? 'friend' : (FR.reqIn || []).includes(known) ? 'asked' : 'sent' } : null, err: '' };
  renderFriend(); openSub('friendPage'); haptic('light');
  refreshFriend();
}
async function refreshFriend() {
  if (!fp) return;
  const h = fp.handle;
  try {
    const { s, j } = await api('/p/' + encodeURIComponent(h));
    if (!fp || fp.handle !== h) return;
    if (s === 200) { const f = FR && (FR.friends || []).find(x => x.id === j.id); fp.u = { ...j, cheered: f ? f.cheered : false }; }
    else fp.err = 'introuvable';
  } catch { if (!fp.u) fp.err = 'serveur injoignable'; }
  renderFriend();                                         // un lien d'invitation n'ajoute personne sans un toucher sur « devenir amis »
}
function renderFriend() {
  const body = $('#friendBody'), u = fp && fp.u;
  const bar = `<nav class="pg-bar"><button class="pill soft" data-back>${ico('ChevronLeft')}retour</button></nav>`;
  if (!u) { body.innerHTML = bar + (fp && fp.err ? `<div class="fr-hello"><p class="fr-none">${esc(fp.err)}</p></div>` : `<div class="fp-hero fp-skel"><div class="fp-banner"></div><span class="fr-av fp-av"></span></div>`); return; }
  const isMe = acct && u.id === acct.id, rel = isMe ? 'me' : u.rel || (acct ? 'none' : 'out'), fs = u.fs || { n: 0, lit: false };
  const c = /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : '';
  const stat = (n, l) => `<div class="fp-stat"><b>${(+n || 0).toLocaleString('fr-FR')}</b><small>${l}</small></div>`;
  const action = rel === 'friend' ? (u.cheered ? `<button class="primary fp-main" disabled>${ico('Heart')}encouragé aujourd’hui</button>` : `<button class="primary fp-main" id="fpCheer">${ico('Heart')}encourager</button>`)
    : rel === 'asked' ? `<button class="primary fp-main" id="fpAcc">${ico('Check')}accepter</button>`
    : rel === 'sent' ? `<button class="primary fp-main" disabled>${ico('Clock')}demande envoyée</button>`
    : rel === 'none' ? `<button class="primary fp-main" id="fpAdd">${ico('Plus')}${fp.code ? 'devenir amis' : 'ajouter'}</button>`
    : rel === 'out' ? `<button class="fr-google fp-main" id="fpLogin">${GOOGLE_G}<span>continuer avec google</span></button>` : '';
  body.classList.toggle('fp-again', fp.drawn === u.id); fp.drawn = u.id;   // rafraîchi : pas de nouvelle entrée animée
  const ban = u.banner && /^data:image\/(jpeg|png|webp);base64,/.test(u.banner) ? u.banner : '';
  body.innerHTML = `${bar}
    <div class="fp-hero" ${c ? `style="--fc:${c}"` : ''}>
      <div class="fp-banner ${ban ? 'img' : c ? 'col' : ''}" ${ban ? `style="background-image:url(&quot;${esc(ban)}&quot;)"` : ''}></div>
      ${avHTML(u, 'fp-av')}
      <h1 class="fp-name">${esc(frName(u))}</h1>
      <small class="fp-handle">@${esc(u.handle)}</small>
      ${u.bio ? `<p class="fp-bio">${esc(u.bio)}</p>` : ''}
      ${rankBadge(Math.min(u.rank || 0, RANKS.length - 1), 'fp-rank')}
    </div>
    ${rel === 'friend' ? `<button class="fp-flame ${fs.lit ? 'lit' : ''} ${isTwin(u.duo) ? 'twin' : ''}" aria-label="Série à deux${isTwin(u.duo) ? ', flamme jumelle' : ''}">${flameIco(u.duo)}<b>${fs.n}</b><span>${plural(fs.n, 'jour ensemble', 'jours ensemble')}</span></button>` : ''}
    <div class="fp-stats">${stat(u.streak, plural(u.streak, 'jour de série', 'jours de série'))}${stat(u.best, 'record')}${stat(u.wk, 'xp cette semaine')}${stat(u.dist, plural(u.dist, 'succès', 'succès'))}</div>
    ${duosRow(u.duos, 'fp-duos')}
    ${action}
    ${rel === 'friend' ? questsHTML(u) : ''}
    ${rel === 'friend' ? (sugDone(u.id) ? `<button class="pill soft wide fp-sug" id="fpSug" disabled>${ico('Check')}tâche proposée aujourd’hui</button>`
      : `<button class="pill soft wide fp-sug" id="fpSug">${ico('Tasks')}proposer une tâche</button>`) : ''}
    ${rel === 'friend' && FR && FR.giftTo ? (giftDone(u.id) ? `<button class="pill soft wide fp-sug" id="fpGift" disabled>${ico('Check')}gel offert aujourd’hui</button>`
      : `<button class="pill soft wide fp-sug" id="fpGift">${ico('Snow')}offrir un gel</button>`) : ''}
    ${rel === 'friend' ? `<button class="set-row set-danger hold-btn fp-rm" id="fpRemove" data-hold="2000" data-hold-hint="maintiens appuyé pour retirer cet ami">${ico('Cross', 'set-ico')}<span>retirer des amis</span></button>` : ''}`;
}
async function cheer() {
  const btn = $('#fpCheer'); if (!btn || !fp) return;
  btn.disabled = true;
  try {
    const { s, j } = await api('/cheer', { id: fp.u.id });
    if (s === 200 || s === 429) {
      fp.u.cheered = true; renderFriend(); haptic('success'); sfx('pop');
      const m = $('#friendBody .fp-main'); if (m) { m.classList.add('sent'); m.insertAdjacentHTML('beforeend', `<span class="fp-hearts" aria-hidden="true">${'<i></i>'.repeat(7)}</span>`); }
      if (s === 200) toast('encouragement envoyé'); loadFriends();
    } else { nope(j.error || 'impossible'); btn.disabled = false; }
  } catch { nope('serveur injoignable'); btn.disabled = false; }
}
// Offrir un gel de série : un des siens, sinon au prix de la boutique. 1 par jour et par ami (vérifié par le serveur) ;
// rien n'est retiré tant que le serveur n'a pas accepté.
const giftDone = id => !!(FR && (FR.giftTo || []).includes(id));
function openGift() {
  if (!fp || !fp.u) return;
  const to = fp.u, own = S.premium || S.freezes > 0;
  if (giftDone(to.id)) return nope('déjà un gel offert aujourd’hui');
  if (!own && S.coins < FREEZE_PRICE) return nope(`il te manque ${coinTxt(FREEZE_PRICE - S.coins)}`);
  $('#askBody').innerHTML = `
    <div class="buy-art">${SHOP_ART.freeze}</div><h3>un gel pour ${esc(frName(to))}</h3>
    <p>il protège sa série pendant un jour manqué.</p>
    <p class="buy-price">${S.premium ? '' : own ? `il te restera ${S.freezes - 1} ${plural(S.freezes - 1, 'gel', 'gels')}` : `<b>${ico('Coin')}${FREEZE_PRICE}</b>`}</p>
    <button class="primary hold-btn" id="askGift" data-hold="1500" data-hold-hint="maintiens appuyé pour offrir">offrir</button>
    <button class="ghost" id="askNo">annuler</button>`;
  let sent = false;
  HOLDS.askGift = async () => {
    if (sent) return;
    sent = true; $('#dlgAsk').close();
    try {
      const { s, j } = await api('/gift', { id: to.id });
      if (s === 429 && /aujourd/.test(j.error || '') && FR) { FR.giftTo = [...(FR.giftTo || []), to.id]; renderFriend(); }
      if (s !== 200) return nope(j.error || 'impossible');
      if (!S.premium) { if (own && S.freezes > 0) S.freezes--; else S.coins = Math.max(0, S.coins - FREEZE_PRICE); }
      if (FR) FR.giftTo = [...(FR.giftTo || []), to.id];
      save(); render(); renderFriend();
      haptic('success'); sfx('achv'); toast(`gel offert à ${frName(to)}`);
    } catch { nope('serveur injoignable'); }
  };
  $('#dlgAsk').showModal();
}
// Gels reçus : récupérés tout seuls dès qu'il y a de la place, et utilisés aussitôt si un jour vient d'être manqué.
let gifting = false;
async function claimGifts() {
  if (!acct || !FR || gifting) return;
  gifting = true;
  try {
    for (const g of [...(FR.gifts || [])]) {
      if (!S.premium && S.freezes >= FREEZE_MAX) break;     // réserve pleine : il attend chez le serveur
      const { s } = await api('/gift/claim', { gid: g.id });
      if (!acct || !FR) return;
      if (s !== 200 && s !== 404) break;
      FR.gifts = (FR.gifts || []).filter(x => x.id !== g.id);
      if (s === 404) continue;                             // déjà pris par un autre appareil
      if (!S.premium) S.freezes = Math.min(FREEZE_MAX, S.freezes + 1);
      save();
      const used = useFreezes(); render();
      haptic('success'); sfx('achv');
      if (!used) toast(`${g.who ? frName(g.who) : 'un ami'} t’offre un gel de série${S.premium ? '' : ` · ${S.freezes}/${FREEZE_MAX}`}`);
    }
  } catch {} finally { gifting = false; }
}
// Proposer une tâche à un ami : 1 par jour et par ami. Un titre, une catégorie (« auto » : devinée d'après le titre
// chez l'ami) et une durée : aujourd'hui seulement, ou chaque jour pendant 3 jours, 1 semaine ou 1 mois.
const SUG_DAYS = [[1, '1 jour'], [3, '3 jours'], [7, '1 semaine'], [30, '1 mois']];
const sugDays = n => (SUG_DAYS.find(x => x[0] === n) || SUG_DAYS[0])[1];
const sugHint = n => n > 1 ? `chaque jour pendant ${sugDays(n)}` : 'aujourd’hui seulement';
const sugDone = id => !!(FR && (FR.sugTo || []).includes(id));
function openSuggest() {
  if (!fp || !fp.u) return;
  const to = fp.u;
  if (sugDone(to.id)) { nope('déjà une tâche proposée aujourd’hui'); return; }
  const d = $('#dlgAcct');
  let days = 1, cat = 'auto';
  $('#acctBody').innerHTML = `
    <form class="ac-handle ac-sug" id="sgForm">
      <div class="ac-sug-top">${avHTML(to, 'ac-sug-av')}<p><small>une tâche pour</small><b>${esc(frName(to))}</b></p></div>
      <label class="ac-in"><input id="sgIn" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="ex. lire 10 pages" aria-label="la tâche à proposer"></label>
      <p class="ac-sug-k">catégorie</p>
      <div class="ac-sug-cat" id="sgCat">${catPicker(cat, true)}</div>
      <p class="ac-sug-k">durée</p>
      <div class="seg ac-seg" id="sgDays">${SUG_DAYS.map(([n, l]) => `<button type="button" data-days="${n}" class="${n === days ? 'on' : ''}" aria-pressed="${n === days}">${l}</button>`).join('')}</div>
      <small class="ac-sug-hint" id="sgHint">${sugHint(days)}</small>
      <button class="primary" id="sgOk" type="submit" disabled>${ico('ArrowRight')}proposer</button>
      <button class="ghost" type="button" id="sgNo">annuler</button>
    </form>`;
  d.oncancel = null;
  d.onclick = e => {
    if (e.target.closest('#sgNo')) d.close();
    const f = e.target.closest('[data-days]'), c = e.target.closest('#sgCat [data-cat]');
    if (f) { days = +f.dataset.days; d.querySelectorAll('#sgDays button').forEach(b => { b.classList.toggle('on', b === f); b.setAttribute('aria-pressed', b === f); }); $('#sgHint').textContent = sugHint(days); haptic('tick'); sfx('pick'); }
    if (c) { cat = c.dataset.cat; d.querySelectorAll('#sgCat [data-cat]').forEach(b => { const on = b === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); haptic('tick'); sfx('pick'); }
  };
  d.showModal();
  const inp = $('#sgIn'), ok = $('#sgOk');
  inp.oninput = () => { ok.disabled = !inp.value.trim(); };
  setTimeout(() => inp.focus(), 60);
  $('#sgForm').onsubmit = async e => {
    e.preventDefault();
    const title = inp.value.trim(); if (!title) return;
    ok.disabled = true;
    try {
      const { s, j } = await api('/suggest', { id: to.id, title, cat: cat === 'auto' ? '' : cat, days });
      if (s === 429 && /aujourd/.test(j.error || '') && FR) { FR.sugTo = [...(FR.sugTo || []), to.id]; renderFriend(); }
      if (s !== 200) { nope(j.error || 'impossible'); ok.disabled = false; return; }
      if (FR) FR.sugTo = [...(FR.sugTo || []), to.id];
      d.close(); haptic('success'); sfx('add'); toast(`proposée à ${frName(to)}`); renderFriend();
    } catch { nope('serveur injoignable'); ok.disabled = false; }
  };
}
// Réponse à une tâche proposée : « + » l'ajoute à ta liste, « × » la refuse.
async function answerSug(sid, ok, btn) {
  if (btn) btn.disabled = true;
  try {
    const { s, j } = await api('/suggest/answer', { sid, ok });
    if (s !== 200 && s !== 404) { nope(j.error || 'impossible'); if (btn) btn.disabled = false; return; }
    if (ok && j.task) {
      const n = [1, 3, 7, 30].includes(+j.task.days) ? +j.task.days : (j.task.freq === 'daily' ? 30 : 1), td = today();
      const t = cleanTask({ id: uid(), title: j.task.title, freq: n > 1 ? 'daily' : 'once', date: td, until: n > 1 ? addDays(td, n - 1) : '', created: Date.now(),
        cat: CAT[j.task.cat] ? j.task.cat : self.BearingSteps ? BearingSteps.category(j.task.title) : '' });
      if (t) { S.tasks.push(t); save(); sfx('add'); achv(); render(); }
      haptic('success'); toast('tâche ajoutée', 'voir', () => setTab('home'));
    } else haptic('light');
    if (FR) FR.sug = (FR.sug || []).filter(x => x.id !== sid);
    renderFriends(); frDot(); loadFriends();
  } catch { nope('serveur injoignable'); if (btn) btn.disabled = false; }
}
/* ---- Quêtes à deux
   Une fois par jour, à une heure tirée au hasard (10 h – 19 h), une fenêtre propose une quête de 7 jours avec un ami
   pris au hasard : « accomplir pendant 5 (ou 7) jours une tâche sport » (les deux cochent une tâche de la catégorie
   le même jour) ou, une fois sur trois, un « objectif commun » de 10, 20 ou 30 tâches à deux. On n'a rien à choisir :
   « commencer » ou « plus tard ». Une seule quête de chaque sorte à la fois par duo. Réussie : 50 xp et un coffre
   pour chacun, une quête de plus pour le duo (badge sur les deux profils), et dès 3 quêtes la flamme jumelle. */
const DUO_LV = [[1, 'duo'], [3, 'duo soudé'], [7, 'duo de choc'], [15, 'duo légendaire']];
const TWIN_AT = 3, QUEST_XP = 50, Q_GOAL = [10, 20, 30], Q_SAME = [5, 7];
const duoLv = w => DUO_LV.reduce((a, [n], k) => w >= n ? k : a, -1);
const isTwin = d => !!d && (d.wins || 0) >= TWIN_AT;
const flameIco = d => isTwin(d) ? `<span class="twin-fl">${ico('Flame')}${ico('Flame')}</span>` : ico('Flame');
const duoBadge = w => { const i = duoLv(w); return i < 0 ? '' : `<span class="duo-b lv${i}">${ico('Users')}${DUO_LV[i][1]}</span>`; };
function duosRow(list, cls = '') {
  list = (list || []).filter(d => d.wins > 0);
  if (!list.length) return '';
  return `<section class="duos ${cls}"><h2 class="duos-h">duos</h2><div class="duos-list">${list.map(d => `
    <div class="duo-it">${avHTML(d, 'duo-av')}<span class="duo-who"><b>${esc(frName(d))}</b>${duoBadge(d.wins)}</span><small>${d.wins} ${plural(d.wins, 'quête', 'quêtes')}</small></div>`).join('')}</div></section>`;
}
// Mes duos (profil) : d'après la dernière liste d'amis reçue.
function renderDuos() {
  const el = $('#pDuos'); if (!el) return;
  const list = acct && FR ? (FR.friends || []).filter(f => f.duo && f.duo.wins).map(f => ({ ...f, wins: f.duo.wins })).sort((a, b) => b.wins - a.wins).slice(0, 3) : [];
  el.innerHTML = duosRow(list, 'p-duos');
}
const questCat = q => CAT[q.cat] ? CAT[q.cat].name : '';
const questName = q => q.k === 'goal' ? `${q.n} tâches à deux${questCat(q) ? ' (' + questCat(q) + ')' : ''}` : `accomplir pendant ${q.n} jours une tâche${questCat(q) ? ' ' + questCat(q) : ''}`;
const questDesc = (q, who) => q.k === 'goal'
  ? `cochez ${q.n} tâches à vous deux${questCat(q) ? ' ' + questCat(q) : ''} en 7 jours, chacun à son rythme.`
  : `${esc(who)} et toi cochez une tâche${questCat(q) ? ' ' + questCat(q) : ''} le même jour, ${q.n === 7 ? 'chaque jour de la semaine' : `${q.n} jours sur les 7 prochains`}.`;
function questLeft(q) {
  const n = Math.round((parse(q.to) - parse(today())) / 864e5);
  return n <= 0 ? 'dernier jour' : `encore ${n + 1} j`;
}
function questCard(q, who) {
  const pct = v => Math.min(100, v / q.n * 100).toFixed(1);
  const c = CAT[q.cat], style = c ? ` style="--qc:${c.color}"` : '';
  const head = `<div class="dq-top"><span class="dq-ico">${ico(q.k === 'goal' ? 'Tasks' : c ? c.ico : 'Calendar')}</span>
    <span class="dq-t"><small>${q.k === 'goal' ? 'objectif commun' : 'quête à deux'}</small><b>${esc(questName(q))}</b></span>
    <em class="dq-left">${q.done ? `${ico('Check')}réussie` : questLeft(q)}</em></div>`;
  const bar = q.k === 'goal'
    ? `<div class="dq-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${q.n}" aria-valuenow="${q.got}"><i class="q-me" style="width:${pct(Math.min(q.mine, q.n))}%"></i><i class="q-th" style="width:${pct(Math.max(0, Math.min(q.theirs, q.n - q.mine)))}%"></i></div>
       <p class="dq-info"><span><i class="dot q-me"></i>toi ${q.mine}</span><span><i class="dot q-th"></i>${esc(who)} ${q.theirs}</span><b>${q.got}/${q.n}</b></p>`
    : `<div class="dq-days">${Array.from({ length: q.n }, (_, i) => `<i class="${i < q.got ? 'on' : ''}">${i < q.got ? ico('Check') : ''}</i>`).join('')}</div>
       <p class="dq-info"><span>toi ${q.mine} j</span><span>${esc(who)} ${q.theirs} j</span><b>${q.got}/${q.n} ensemble</b></p>`;
  return `<div class="dq ${q.done ? 'done' : ''}"${style}>${head}${bar}${q.done ? '' : `<button class="dq-x" data-qcancel="${esc(q.id)}">abandonner</button>`}</div>`;
}
function questsHTML(u) {
  const d = u.duo || { wins: 0, q: [] }, who = frName(u);
  const twin = isTwin(d) ? `<p class="dq-twin on">${flameIco(d)}flamme jumelle débloquée</p>`
    : `<p class="dq-twin">${ico('Flame')}flamme jumelle : ${d.wins || 0}/${TWIN_AT} quêtes réussies</p>`;
  return `<section class="dqs">
    <h2 class="dqs-h"><span>quêtes à deux</span>${duoBadge(d.wins || 0)}</h2>
    ${(d.q || []).map(q => questCard(q, who)).join('')}
    ${(d.q || []).length ? '' : '<p class="dq-none">pas de quête en cours : une nouvelle te sera proposée dans la journée.</p>'}
    ${twin}
  </section>`;
}
// Proposition du jour : un ami et une quête tirés au hasard, parmi ce qui est libre (pas déjà une quête de cette sorte).
const pick = a => a[Math.floor(Math.random() * a.length)];
function questHour(d) { let h = 0; for (const c of d + (acct ? acct.id : '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 10 + h % 10; }
// same : quête à éviter (relance) ; on retombe dessus seulement s'il n'y a rien d'autre.
function rollQuest(same) {
  const friends = ((FR && FR.friends) || []).filter(f => f.id);
  const free = (f, k) => !((f.duo && f.duo.q) || []).some(q => q.k === k && !q.done);
  const one = () => {
    const kinds = Math.random() < 1 / 3 ? ['goal', 'same'] : ['same', 'goal'];
    for (const k of kinds) {
      const ok = friends.filter(f => free(f, k));
      if (!ok.length) continue;
      const f = pick(ok);
      return k === 'goal' ? { f, q: { k, cat: '', n: pick(Q_GOAL) } } : { f, q: { k, cat: pick(CATS).id, n: pick(Q_SAME) } };
    }
    return null;
  };
  const key = r => r && [r.f.id, r.q.k, r.q.cat, r.q.n].join('|');
  let r = one();
  for (let i = 0; same && r && key(r) === key(same) && i < 20; i++) r = one();
  return r;
}
let qpBusy = false;
async function maybeQuestPop(force = false) {
  const td = today();
  if (qpBusy || !acct || S.tuto !== 1 || S.questPop === td || splashOn || document.hidden) return;
  if (!force && new Date().getHours() < questHour(td)) return;
  if (document.querySelector('dialog[open]') || xr) return;
  qpBusy = true;
  try {
    if (Date.now() - frAt > 10 * 60e3) await loadFriends();          // liste d'amis à jour (quêtes déjà en cours)
    if (S.questPop === td || !FR || !(FR.friends || []).length) return;
    const r = rollQuest();
    if (!r) { S.questPop = td; save(); return; }                  // tous les duos ont déjà leurs quêtes
    await new Promise(res => setTimeout(res, 1500));               // laisser passer ce qui s'ouvre au démarrage
    if (S.questPop === td || document.hidden || document.querySelector('dialog[open]') || xr) return;
    openQuestPop(r.f, r.q);
  } finally { qpBusy = false; }
}
const REROLL_ICO = '<svg class="re-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4h-4"/></svg>';
function openQuestPop(f, q) {
  S.questPop = today(); save();
  const dlg = $('#dlgAcct');
  let cur = { f, q };
  const me = { avatar: S.profile.avatar || '', name: S.profile.name || 'toi', color: S.profile.bannerColor || '' };
  const reBtn = () => S.premium || S.rerolls > 0
    ? `<button class="qp-re" type="button" id="qpRe">${REROLL_ICO}relancer${S.premium ? '' : ` <b>${S.rerolls}</b>`}</button>`
    : `<button class="qp-re buy" type="button" id="qpBuy">${REROLL_ICO}relancer <span>${ico('Coin')}${REROLL_PRICE}</span></button>`;
  const draw = spin => {
    const { f, q } = cur, c = CAT[q.cat];
    $('#acctBody').innerHTML = `
    <div class="qp ${spin ? 'spin' : ''}"${c ? ` style="--qc:${c.color}"` : ''}>
      <div class="qp-avs">${avHTML(me, 'qp-av')}<span class="qp-ico">${ico(q.k === 'goal' ? 'Tasks' : c ? c.ico : 'Calendar')}</span>${avHTML(f, 'qp-av')}</div>
      <small class="qp-k">${q.k === 'goal' ? 'objectif commun' : 'nouvelle quête'} avec ${esc(frName(f))}</small>
      <h3 class="qp-t">${q.k === 'goal' ? `commencer un objectif commun de ${q.n} tâches` : esc(questName(q))}</h3>
      <p class="qp-d">${questDesc(q, frName(f))}</p>
      <p class="qp-r">${ico('Xp')}+${QUEST_XP} xp ${ico('ChestEpic')}un coffre <span>chacun</span></p>
      <button class="primary" id="qpGo">${ico('Sparkles')}commencer</button>
      <div class="qp-foot"><button class="ghost" type="button" id="qpNo">plus tard</button>${reBtn()}</div>
    </div>`;
  };
  const reroll = () => {
    const r = rollQuest(cur);
    if (!r) { nope('pas d’autre quête possible'); return; }
    if (!S.premium) S.rerolls--;
    save(); cur = r; draw(true); haptic('medium'); sfx('pick');
  };
  draw(false);
  dlg.oncancel = null;
  dlg.onclick = async e => {
    if (e.target.closest('#qpNo')) { dlg.close(); haptic('light'); return; }
    if (e.target.closest('#qpRe')) { reroll(); return; }
    if (e.target.closest('#qpBuy')) { buyReroll(() => setTimeout(() => { if (dlg.open) draw(false); }, 0)); return; }
    const go = e.target.closest('#qpGo'); if (!go) return;
    go.disabled = true;
    const { f, q } = cur;
    try {
      const { s, j } = await api('/duo/start', { id: f.id, k: q.k, cat: q.cat, n: q.n });
      if (s !== 200) { nope(j.error || 'impossible'); go.disabled = false; return; }
      setDuo(f.id, j.duo);
      dlg.close(); haptic('success'); sfx('add'); toast(`quête lancée avec ${frName(f)}`);
    } catch { nope('serveur injoignable'); go.disabled = false; }
  };
  dlg.showModal(); haptic('medium'); sfx('pop');
}
// Garde le duo à jour dans la page ouverte et dans la liste d'amis.
function setDuo(id, duo) {
  if (!duo) return;
  if (fp && fp.u && fp.u.id === id) { fp.u.duo = duo; renderFriend(); }
  const f = FR && (FR.friends || []).find(x => x.id === id);
  if (f) { f.duo = duo; try { localStorage.setItem(FR_KEY, JSON.stringify(FR)); } catch {} }
  if (tab === 'friends') renderFriends();
  renderDuos();
}
async function cancelQuest(btn) {
  if (!fp || !fp.u) return;
  if (!btn.classList.contains('sure')) { btn.classList.add('sure'); btn.textContent = 'touche encore pour abandonner'; haptic('light'); setTimeout(() => { if (btn.isConnected) { btn.classList.remove('sure'); btn.textContent = 'abandonner'; } }, 3000); return; }
  btn.disabled = true;
  try {
    const { s, j } = await api('/duo/cancel', { id: fp.u.id, qid: btn.dataset.qcancel });
    if (s !== 200) { nope(j.error || 'impossible'); btn.disabled = false; return; }
    setDuo(fp.u.id, j.duo); haptic('light'); toast('quête abandonnée');
  } catch { nope('serveur injoignable'); btn.disabled = false; }
}
// Quêtes réussies pas encore récupérées : la récompense arrive toute seule (une fois par compte, vérifié par le serveur).
let claiming = false;
async function claimDuos() {
  if (!acct || !FR || claiming) return;
  const todo = [];
  (FR.friends || []).forEach(f => ((f.duo && f.duo.q) || []).forEach(q => { if (q.done && !q.claimed) todo.push([f, q]); }));
  if (!todo.length) return;
  claiming = true;
  try {
    for (const [f, q] of todo) {
      const { s, j } = await api('/duo/claim', { id: f.id, qid: q.id });
      if (s !== 200) continue;
      addReward(`duo|${q.id}`, 'duo', QUEST_XP, `quête à deux avec ${frName(f)}`, today());
      const chest = giveChest('rare');
      const twinNow = j.wins >= TWIN_AT && !S.twins[f.id];
      if (twinNow) S.twins[f.id] = 1;
      save(); render();
      setDuo(f.id, j.duo);
      haptic('party'); sfx('streak');
      toast(twinNow ? `flamme jumelle débloquée avec ${frName(f)} !` : `quête réussie avec ${frName(f)} : +${QUEST_XP} xp${chest ? ' et un coffre' : ''}`);
    }
  } catch {} finally { claiming = false; }
}
async function addFromProfile() {
  if (!fp || !fp.u) return;
  if (!acct) return googleLogin();
  const code = fp.code; fp.code = '';
  try {
    const { s, j } = await api('/friend/add', { id: fp.u.id, code });
    if (s !== 200) { nope(j.error || 'impossible'); return; }
    if (j.status === 'friend') { haptic('party'); sfx('streak'); toast(`toi et ${frName(fp.u)}, c’est parti`); $('#friendBody').insertAdjacentHTML('beforeend', confettiHTML(36, 'now')); }
    else { haptic('success'); toast('demande envoyée'); }
    await loadFriends(); refreshFriend();
  } catch { nope('serveur injoignable'); }
}

/* ---- Paramètres : compte */
// Où en est la sauvegarde sur le compte (la ligne se met à jour sans redessiner la page).
function syncText() {
  if (acct.dirty && cloudErr) return cloudErr === 'heavy' ? 'trop lourde : allège tes notes' : 'non envoyée · réessayer';
  if (acct.dirty) return 'envoi en cours…';
  if (!acct.at) return 'à jour';
  const d = new Date(acct.at), day = ymd(d);
  return `à jour · ${day === today() ? '' : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}, `}${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}
function paintSync() {
  const el = $('#setSync'); if (!el || !acct) return;
  el.querySelector('small').textContent = syncText();
  el.classList.toggle('bad', !!(acct.dirty && cloudErr));
}
async function syncNow() {
  if (!cloudReady || cloudBusy) return;
  haptic('light');
  if (acct.dirty) { cloudErr = ''; paintSync(); await cloudPush(); } else await cloudPull();
  if (!acct) return;
  if (acct.dirty && cloudErr) nope(cloudErr === 'heavy' ? 'sauvegarde trop lourde' : 'sauvegarde impossible pour le moment');
  paintSync();
}
function accountSection() {
  if (!acct) return `
    <section class="set-sec">
      <h2 class="set-h">compte</h2>
      <button class="set-card set-row fr-google-row" id="setLogin">${GOOGLE_G}<span class="set-t">continuer avec google<small>ta sauvegarde et tes amis</small></span>${ico('ChevronRight', 'set-go')}</button>
    </section>`;
  return `
    <section class="set-sec">
      <h2 class="set-h">compte</h2>
      <div class="set-card set-list">
        <button class="set-row" id="setHandle">${ico('User', 'set-ico')}${setT(acct.handle ? '@' + esc(acct.handle) : 'choisis ton pseudo')}${ico('ChevronRight', 'set-go')}</button>
        <button class="set-row ${acct.dirty && cloudErr ? 'bad' : ''}" id="setSync">${ico('Upload', 'set-ico')}${setT('sauvegarde', syncText())}</button>
        ${FR && FR.me && 'sugOff' in FR.me ? setSwitch('tglSugg', 'Users', 'suggestions d’amis', !FR.me.sugOff, 'te proposer à leurs amis') : ''}
        <button class="set-row" id="setLogout">${ico('ArrowRight', 'set-ico')}${setT('se déconnecter')}</button>
        <button class="set-row" id="setLogoutAll">${ico('Lock', 'set-ico')}${setT('se déconnecter partout', 'sur tous tes appareils')}</button>
        <button class="set-row set-danger hold-btn" id="delAcct" data-hold="3000" data-hold-hint="maintiens appuyé 3 secondes pour supprimer ton compte">${ico('Trash', 'set-ico')}${setT('supprimer mon compte', 'tes tâches restent sur cet appareil')}</button>
      </div>
    </section>`;
}
HOLDS.delAcct = async () => {
  try {
    const { s } = await api('/account/delete', {});
    if (s !== 200) { nope('impossible pour le moment'); return; }
    signedOut(true); toast('compte supprimé');
  } catch { nope('serveur injoignable'); }
};

/* ============================== Données ============================== */
function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `bearing-${today()}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

HOLDS.resetBtn = () => resetAll();
// Avec un compte : on envoie ce qui attend, puis on se déconnecte avant d'effacer, sinon la page vide écraserait la sauvegarde du compte.
async function resetAll() {
  for (let i = 0; i < 30 && cloudBusy; i++) await new Promise(ok => setTimeout(ok, 200));   // un envoi déjà parti se termine d'abord
  if (acct && acct.dirty) await cloudPush();
  if (acct && acct.dirty && !confirm('Tes derniers changements ne sont pas encore sur ton compte. Tout effacer quand même ?')) return;
  signedOut();
  localStorage.removeItem(KEY); fc = null; fcSync();
  S = fresh(); S.tuto = 1; view = today(); save(); applyTheme(); applyCalm(); setTab('home'); render(); openProfile(true);
}
function bindData() {

  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const data = sanitize(JSON.parse(await f.text()));
      if (!confirm(`Remplacer tes données actuelles par cette sauvegarde (${data.tasks.length} tâches, ${data.xp} XP) ?`)) return;
      S = data; distReady(); checkAchv(); save(); view = today(); applyTheme(); applyCalm(); render(); scheduleReminders();
      toast('sauvegarde importée');
    } catch { nope('fichier invalide'); }
  });
}

/* ============================== Initialisation ============================== */
function bindComposer() {
  const input = $('#addInput'), comp = $('#composer');
  $('#optBtn').onclick = () => setOpen(!comp.classList.contains('open'));
  document.addEventListener('pointerdown', e => { if (!comp.contains(e.target) && !input.value.trim()) setOpen(false); });
  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    addTask(input.value);
    input.value = ''; input.blur(); setOpen(false);
  });
  $('#addOpts').addEventListener('click', e => {
    const f = e.target.closest('[data-freq]'), d = e.target.closest('[data-day]'), c = e.target.closest('[data-cat]');
    const qn = e.target.closest('[data-qn]'), ot = e.target.closest('[data-otab]');
    if (ot) { optTab = ot.dataset.otab; haptic('tick'); showTab($('#addOpts'), optTab); return; }
    const rm = e.target.closest('[data-rem]');
    if (rm) { const l = remToggle(draft.rem, +rm.dataset.rem, rm); if (l) { draft.rem = l; haptic('tick'); renderOpts(); } return; }
    if (e.target.closest('[data-rem-add]')) { remAdd.opt = !remAdd.opt; haptic('tick'); renderOpts(); if (remAdd.opt) $('#optRemN').select(); return; }
    if (e.target.closest('[data-rem-ok]')) { remAddOk('opt'); return; }
    if (e.target.closest('[data-rem-notif]')) { setNotif(true).then(renderOpts); return; }
    const wd = e.target.closest('[data-when]');
    if (f || d || c || qn || wd) haptic('tick');
    if (wd) { draft.date = wd.dataset.when; draft.dateSet = draft.date !== viewDate(); renderOpts(); return; }
    if (qn) { draft.qn = qtyN(draft.qn + +qn.dataset.qn); renderOpts(); return; }
    if (c) {                                       // pas de nouveau rendu : la liste ne bouge pas
      draft.cat = c.dataset.cat === 'auto' ? null : c.dataset.cat; markCat(c);
      markOpts();
      return;
    }
    if (f) {
      draft.freq = f.dataset.freq;
      if (draft.freq === 'weekly' && !draft.days.length) draft.days = [new Date().getDay()];
      renderOpts();
    } else if (d) {
      const n = +d.dataset.day;
      draft.days = draft.days.includes(n) ? draft.days.filter(x => x !== n) : [...draft.days, n];
      renderOpts();
    } else if (e.target.closest('[data-clear-time]')) { draft.time = ''; renderOpts(); }
  });
  $('#addOpts').addEventListener('input', e => {
    if (e.target.id === 'optQtyU') { draft.qu = e.target.value.trim(); $('#optQtyNote').textContent = qtyNote(draft.qn, draft.qu); }
  });
  const repaint = () => { paintWhen($('#addOpts [data-pane="when"]'), whenRows(draft, 'opt', today())); markOpts(); };
  $('#addOpts').addEventListener('change', e => {
    if (e.target.id === 'optQtyN') { draft.qn = qtyN(e.target.value); renderOpts(); }
    else if (e.target.id === 'optTime') { draft.time = e.target.value; repaint(); }
    else if (e.target.id === 'optDate') { draft.date = e.target.value || viewDate(); draft.dateSet = !!e.target.value; repaint(); }
    else if (e.target.id === 'optLink') {
      const l = cleanLink(e.target.value);
      if (l === null) { draft.link = ''; nope('ce n’est pas un lien', e.target); }
      else { draft.link = l; e.target.value = l; }
      markOpts();
    }
  });
  renderOpts();
}

function bindNav() {
  bindCal();
  $('#backToday').onclick = () => { view = today(); closeRows(); renderList(); };
  bindWeek();
  $('#rank').onclick = openRanks;
  $('#achvBtn').onclick = () => openAchv();
  document.addEventListener('click', e => { if (e.target.closest('[data-back]')) closeSub(); });
  bindShop(); bindFind(); bindOverdue(); bindFriends(); wireDialog($('#dlgAcct'));
  // Toucher le compteur de série rejoue l'animation « série +1 ».
  $('#statStreak').onclick = openStreakPage;
  $('#streakPageBody').addEventListener('click', e => { const f = e.target.closest('.sp-flame'); if (f) pokeFlame(f); });
  $('#statStreak').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStreakPage(); } };
  document.querySelectorAll('.tab[data-tab]').forEach(b => { b.onclick = () => { setTab(b.dataset.tab); haptic('tick'); }; });
  wide.addEventListener('change', () => { if (tab === 'panel') setTab('home'); placePill(true); liquidLens(); });
  addEventListener('resize', () => placePill(true));
  bindTabbar();
  addEventListener('popstate', e => {
    if (taskPop) { taskPop = false; return; }
    if (calPop) { calPop = false; return; }
    if (calHist) { calHist = false; $('#dlgCal').close(); return; }
    if (taskHist) { taskHist = false; $('#dlgTask').close(); return; }
    if (distPop) { distPop = false; return; }
    if (distOn) { closeDist(true); return; }
    if (sub === 'tipPage' && rubOpen) { history.pushState({ tab, sub: 1 }, ''); backToRub(); return; }   // d'une fiche, on revient à sa rubrique
    if (sub) { closeSub(true); return; }
    if (pendingTab) { const n = pendingTab; pendingTab = null; setTab(n); return; }
    setTab(e.state && e.state.tab || 'home', true);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (distOn) closeDist(); else if (sub) closeSub(); else setTab('home'); } });
  // Raccourcis (ordinateur, clavier d'iPad) : 1 à 4 = onglets, N = nouvelle tâche, / ou Ctrl/⌘ K = rechercher.
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.repeat || e.altKey || S.tuto !== 1 || document.querySelector('dialog[open]')) return;
    const find = (e.key || '').toLowerCase() === 'k' && (e.ctrlKey || e.metaKey);
    if (!find && (e.ctrlKey || e.metaKey || e.target.closest('input, textarea, select, [contenteditable]'))) return;
    if (find || e.key === '/') { e.preventDefault(); $('#findBtn').click(); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); if (sub || tab !== 'home') setTab('home'); setTimeout(() => $('#addInput').focus(), 60); }
    else {                                             // la touche physique : en azerty, les chiffres demandent maj
      const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (n) { e.preventDefault(); setTab(['home', 'tips', 'shop', 'friends'][n[1] - 1]); }
    }
  });
  requestAnimationFrame(() => placePill(true));
  if (document.fonts) document.fonts.ready.then(() => { placePill(true); liquidLens(); });

  const heat = $('#heat');
  heat.addEventListener('click', e => { const c = e.target.closest('[data-d]'); if (c) heatInfo(c); });
  heat.addEventListener('mouseover', e => { const c = e.target.closest('[data-d]'); if (c) heatInfo(c); });
}

/* ============================== Récap de la semaine ============================== */
// Chaque dimanche à midi : un récap plein écran façon « story » (on touche pour avancer) avec les chiffres de la semaine.
// Avant dimanche midi, c'est la semaine précédente qui est résumée.
const DAY_FULL = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const recapReady = () => { const d = new Date(); return d.getDay() === 0 && d.getHours() >= 12; };
function recapMonday() {
  const td = today(), mon = addDays(td, -((parse(td).getDay() + 6) % 7));
  return recapReady() ? mon : addDays(mon, -7);
}
function weekLabel(mon) {
  const a = parse(mon), b = parse(addDays(mon, 6)), d = x => x.getDate() === 1 ? '1er' : x.getDate();
  const m = x => x.toLocaleDateString('fr-FR', { month: 'long' });
  return a.getMonth() === b.getMonth() ? `du ${d(a)} au ${d(b)} ${m(b)}` : `du ${d(a)} ${m(a)} au ${d(b)} ${m(b)}`;
}
// Profil de la semaine : une petite étiquette qui résume ta façon d'avancer.
const CAT_PERSONA = {
  sport: ['en mouvement', 'le sport a mené ta semaine. ton corps te dit merci.'],
  sante: ['en pleine forme', 'tu as pris soin de toi en priorité. c’est la base de tout.'],
  etudes: ['tête bien pleine', 'tu as nourri ton cerveau cette semaine. ça finit toujours par payer.'],
  travail: ['plein régime', 'le travail a avancé, tâche après tâche. solide.'],
  maison: ['nid douillet', 'ton chez-toi a eu droit à de l’attention. on s’y sent mieux.'],
  social: ['bien entouré', 'tu as fait de la place aux autres. c’est précieux.'],
  finances: ['comptes au carré', 'tes finances ont été tenues. ton futur toi apprécie.'],
  perso: ['temps pour soi', 'tu t’es accordé du temps à toi. continue.'],
};
function recapData(mon) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), end = days[6], td = today();
  const per = days.map(ds => S.log[ds] || 0), total = per.reduce((a, b) => a + b, 0);
  const prevTotal = Array.from({ length: 7 }, (_, i) => S.log[addDays(mon, i - 7)] || 0).reduce((a, b) => a + b, 0);
  const active = per.filter(Boolean).length, best = per.indexOf(Math.max(...per));
  const inWeek = ds => ds >= mon && ds <= end;
  const cats = {}, tasks = [];
  S.tasks.forEach(t => {
    const n = Object.keys(t.done).filter(inWeek).length;
    if (!n) return;
    if (t.cat) cats[t.cat] = (cats[t.cat] || 0) + n;
    tasks.push({ title: t.title, n });
  });
  const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  const topTask = tasks.sort((a, b) => b.n - a.n)[0];
  const xp = days.reduce((a, ds) => a + (S.xpLog[ds] || 0), 0);
  const read = Object.values(S.read).filter(inWeek).length, ach = Object.values(S.dist || {}).flat().filter(inWeek).length, frz = days.filter(ds => S.frozen[ds]).length;
  const streak = end >= td ? currentStreak() : streakAt(end);
  const weekend = per[5] + per[6];
  const persona = !total ? ['en pause', 'une semaine calme. la prochaine est une page blanche : à toi de l’écrire.']
    : active === 7 ? ['l’inarrêtable', '7 jours sur 7. rien ne t’a arrêté cette semaine.']
    : total >= 4 && weekend / total >= .5 ? ['guerrier du week-end', 'tu as gardé le meilleur pour la fin : ton week-end a tout porté.']
    : active <= 3 && per[best] >= 4 ? ['le sprinteur', 'peu de jours, mais de grosses journées. quand tu t’y mets, tu fonces.']
    : topCat && CAT_PERSONA[topCat[0]] ? CAT_PERSONA[topCat[0]]
    : active >= 5 ? ['le régulier', 'presque tous les jours au rendez-vous. c’est comme ça qu’on avance.']
    : ['en route', 'chaque tâche cochée compte. la semaine prochaine, vise un jour de plus.'];
  return { mon, days, per, total, prevTotal, active, best, topCat, topTask, xp, read, ach, frz, streak, persona };
}

let rc = null;   // récap ouvert : { slides, i, d }
function recapSlides(d) {
  const kinds = ['intro', 'total'];
  if (d.total) kinds.push('days', 'chart');
  if (d.topCat || (d.topTask && d.topTask.n > 1)) kinds.push('top');
  if (d.xp || d.read || d.ach || d.frz) kinds.push('extra');
  kinds.push('persona', 'end');
  return kinds;
}
function recapSlideHTML(k, d) {
  const max = Math.max(1, ...d.per), num = (v, cls = '') => `<b class="rc-num ${cls}" data-to="${v}">0</b>`;
  const diff = d.prevTotal ? Math.round((d.total - d.prevTotal) / d.prevTotal * 100) : null;
  switch (k) {
    case 'intro': return `
      <p class="rc-k">bearing · récap</p>
      <h2 class="rc-big">ta semaine<br>en bref</h2>
      <p class="rc-sub">${weekLabel(d.mon)}</p>
      <p class="rc-tap">touche pour continuer</p>`;
    case 'total': return d.total ? `
      <p class="rc-k">cette semaine, tu as terminé</p>
      ${num(d.total, 'xl')}
      <p class="rc-big s">${plural(d.total, 'tâche', 'tâches')}</p>
      <p class="rc-chip">${diff === null ? 'ta première semaine résumée' : diff > 0 ? `↑ ${diff} % par rapport à la semaine d’avant` : diff < 0 ? `↓ ${-diff} % par rapport à la semaine d’avant` : 'autant que la semaine d’avant'}</p>` : `
      <p class="rc-k">cette semaine</p>
      <h2 class="rc-big">c’était calme</h2>
      <p class="rc-sub">aucune tâche cochée. pas grave : une nouvelle semaine commence, et une seule tâche suffit pour rallumer la flamme.</p>`;
    case 'days': return `
      <p class="rc-k">tu as été là</p>
      <p class="rc-big">${num(d.active, 'in')} ${plural(d.active, 'jour', 'jours')}<span class="rc-of"> sur 7</span></p>
      <div class="rc-week">${d.per.map((v, i) => `<i class="${v ? 'on' : ''}" style="--i:${i}"><span>${DAY_L[i]}</span></i>`).join('')}</div>
      <p class="rc-sub">${d.streak ? `ta série en est à <b>${d.streak} ${plural(d.streak, 'jour', 'jours')}</b>` : 'ta série est à rallumer'}${d.frz ? ` · ${d.frz} ${plural(d.frz, 'gel utilisé', 'gels utilisés')}` : ''}</p>`;
    case 'chart': return `
      <p class="rc-k">ton meilleur jour</p>
      <h2 class="rc-big">${DAY_FULL[d.best]}</h2>
      <p class="rc-sub">${d.per[d.best]} ${plural(d.per[d.best], 'tâche terminée', 'tâches terminées')}</p>
      <div class="rc-bars" role="img" aria-label="Tâches terminées par jour, du lundi au dimanche : ${d.per.join(', ')}">${d.per.map((v, i) => `
        <div class="rc-bar ${i === d.best ? 'best' : ''}" style="--h:${(v / max * 100).toFixed(1)}%;--i:${i}" title="${DAY_FULL[i]} · ${v} ${plural(v, 'tâche', 'tâches')}">
          ${i === d.best ? `<em>${v}</em>` : ''}<i></i><span>${DAY_L[i]}</span></div>`).join('')}
      </div>`;
    case 'top': {
      const c = d.topCat && CAT[d.topCat[0]];
      return `
      ${c ? `<p class="rc-k">ta catégorie phare</p>
      <div class="rc-cat">${ico(c.ico)}</div>
      <h2 class="rc-big">${c.name}</h2>
      <p class="rc-sub">${d.topCat[1]} ${plural(d.topCat[1], 'tâche', 'tâches')} ${c.name === 'santé' ? 'pour ta santé' : 'dans cette catégorie'}</p>` : ''}
      ${d.topTask && d.topTask.n > 1 ? `<div class="rc-card"><small>ta tâche la plus cochée</small><b>${esc(d.topTask.title)}</b><span>${d.topTask.n} fois cette semaine</span></div>` : ''}`;
    }
    case 'extra': return `
      <p class="rc-k">et aussi</p>
      <div class="rc-grid">
        ${d.xp ? `<div>${ico('Xp')}${num(d.xp)}<span>xp récoltée</span></div>` : ''}
        ${d.read ? `<div>${ico('Rubrique')}${num(d.read)}<span>${plural(d.read, 'fiche lue', 'fiches lues')}</span></div>` : ''}
        ${d.ach ? `<div>${ico('Crown')}${num(d.ach)}<span>${plural(d.ach, 'niveau de distinction', 'niveaux de distinction')}</span></div>` : ''}
        ${d.frz ? `<div>${ico('Snow')}${num(d.frz)}<span>${plural(d.frz, 'gel utilisé', 'gels utilisés')}</span></div>` : ''}
      </div>`;
    case 'persona': return `
      <p class="rc-k">ton profil de la semaine</p>
      <h2 class="rc-big rc-persona">${d.persona[0]}</h2>
      <p class="rc-sub">${d.persona[1]}</p>`;
    case 'end': return `
      <p class="rc-k">${weekLabel(d.mon)}</p>
      <div class="rc-sum">
        <div class="rc-sum-head"><span class="me rc-av" style="${S.profile.avatar ? `background-image:url(&quot;${esc(S.profile.avatar)}&quot;)` : ''}">${S.profile.avatar ? '' : esc((S.profile.name || 'V').trim().charAt(0).toUpperCase())}</span><b>${esc(S.profile.name || 'Voyageur')}</b><em>${d.persona[0]}</em></div>
        <div class="rc-sum-grid">
          <div><b>${d.total}</b><span>${plural(d.total, 'tâche', 'tâches')}</span></div>
          <div><b>${d.active}/7</b><span>jours actifs</span></div>
          <div><b>${d.streak}</b><span>jours de série</span></div>
          <div><b>${d.total ? DAY_FULL[d.best].slice(0, 3) + '.' : '—'}</b><span>meilleur jour</span></div>
        </div>
      </div>
      <div class="rc-btns"><button class="pill solid wide" id="rcShare">${ico('Upload')}partager en story</button><p class="rc-hint">une image est créée : choisis instagram dans le menu de partage</p><button class="ghost" id="rcClose">fermer</button></div>`;
  }
  return '';
}
function openRecap(mon = recapMonday()) {
  const d = recapData(mon), slides = recapSlides(d), dlg = $('#dlgRecap');
  rc = { d, slides, i: -1 };
  $('#recapBody').innerHTML = `
    <div class="rc-bars-top">${slides.map(() => '<i><b></b></i>').join('')}</div>
    <button class="rc-x" id="rcX" aria-label="Fermer">${ico('Cross')}</button>
    ${slides.map((k, i) => { const t = k === 'end' ? 0 : i % 3; return `<section class="rc-slide rc-${k} rc-t${t}" data-i="${i}" data-t="${t}">${recapSlideHTML(k, d)}</section>`; }).join('')}`;
  if (recapReady() && mon === recapMonday()) { S.recapSeen = mon; save(); writeMeta({ recapSent: today() }); renderRecapBtn(); }
  if (!dlg.open) dlg.showModal();
  recapGo(0);
}
function recapGo(i) {
  if (!rc) return;
  if (i < 0) i = 0;
  if (i >= rc.slides.length) return $('#dlgRecap').close();
  rc.i = i;
  const body = $('#recapBody');
  body.dataset.t = body.querySelector(`.rc-slide[data-i="${i}"]`).dataset.t;   // couleur de la page : la barre du haut et la croix suivent
  body.classList.remove('paused');
  body.querySelectorAll('.rc-slide').forEach((s, j) => { s.classList.toggle('on', j === i); s.classList.toggle('past', j < i); });
  body.querySelectorAll('.rc-bars-top i').forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'run' : ''; });
  const bar = body.querySelectorAll('.rc-bars-top i')[i];
  if (bar && i < rc.slides.length - 1) { void bar.offsetWidth; } else if (bar) bar.className = 'done';
  // Les nombres comptent jusqu'à leur valeur, avec un tic qui suit le défilement et un coup sourd à l'arrivée
  rcHx.forEach(clearTimeout); rcHx = [];
  const nums = body.querySelectorAll(`.rc-slide[data-i="${i}"] .rc-num`);
  nums.forEach((el, n) => {
    const to = Number(el.dataset.to) || 0, t0 = performance.now(), dur = calm.matches ? 0 : 900;
    let last = 0, lastT = 0;
    const step = now => {
      if (!rc || rc.i !== i) return;
      const p = dur ? Math.min(1, (now - t0) / dur) : 1, v = Math.round(to * (1 - Math.pow(1 - p, 3)));
      el.textContent = v.toLocaleString('fr-FR');
      if (n === 0 && v !== last && now - lastT > 70 && p < 1) { haptic([4 + Math.round(p * 10)]); lastT = now; }
      last = v;
      if (p < 1) requestAnimationFrame(step); else if (n === 0 && to) haptic([28]);
    };
    requestAnimationFrame(step);
  });
  rcHaptics(rc.slides[i], i);
  if (i >= rc.slides.length - 2 && !rc.fileP) rc.fileP = recapImage(rc.d).then(f => { if (rc) rc.file = f; return f; }).catch(() => null);   // l'image se prépare en avance
  haptic('tick'); sfx(i === rc.slides.length - 1 ? 'achv' : 'pass', i);
}
// Vibrations calées sur les animations de chaque page (annulées si on change de page).
let rcHx = [];
function rcHaptics(k, i) {
  if (calm.matches) return;
  const at = (ms, v) => rcHx.push(setTimeout(() => { if (rc && rc.i === i) haptic(v); }, ms));
  const d = rc.d;
  if (k === 'intro') { at(150, [10]); at(330, [16]); at(520, [26]); }                       // le titre monte en puissance
  else if (k === 'days') d.per.forEach((v, j) => at(600 + j * 90 + 120, v ? [22] : [5]));     // un coup par jour actif, un frôlement sinon
  else if (k === 'chart') {
    d.per.forEach((v, j) => at(500 + j * 70 + 250, j === d.best ? [40] : [6 + Math.round(v / Math.max(1, ...d.per) * 14)]));   // les barres poussent
    at(1450, 'success');                                                                      // le meilleur jour s'affiche
  }
  else if (k === 'top') { at(200, [18]); at(560, [12, 40, 22]); }
  else if (k === 'extra') [d.xp, d.read, d.ach, d.frz].filter(Boolean).forEach((_, j) => at(200 + j * 200, [12]));
  else if (k === 'persona') { at(150, [8]); at(300, [8]); at(450, [12]); at(650, 'success'); }   // roulement, puis le profil tombe
  else if (k === 'end') at(250, 'party');
}
// Image à poster en story (Instagram, etc.) : 1080 × 1920, dessinée sur un canvas aux couleurs de l'app.
// Préparée dès l'arrivée sur la dernière page : au toucher, le partage part tout de suite (Safari exige un geste direct).
async function recapImage(d) {
  const W = 1080, H = 1920, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  const bg = v('--bg') || '#000', acc = v('--accent') || '#fff', onAcc = v('--on-accent') || '#000', surf = v('--surface') || '#121212', surf2 = v('--surface-2') || '#1b1b1b', muted = '#8a8a8e';
  const F = 'Collab Sans, system-ui, sans-serif';
  try { await Promise.all([700, 600, 500].map(w => document.fonts.load(`${w} 40px "Collab Sans"`))); } catch {}
  const font = (w, s) => { x.font = `${w} ${s}px ${F}`; };
  const glow = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, acc); g.addColorStop(1, 'transparent'); x.globalAlpha = a; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.globalAlpha = 1; };
  const rrect = (X, Y, w, h, r, fill) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = fill; x.fill(); };
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  glow(W - 120, 260, 620, .38); glow(120, H - 200, 560, .22);
  // En-tête
  x.textBaseline = 'alphabetic'; x.fillStyle = muted; font(600, 40); x.fillText('bearing · récap de la semaine', 90, 230);
  x.fillStyle = '#fff'; font(700, 128); x.fillText('ma semaine', 90, 370); x.fillText('en bref', 90, 495);
  x.fillStyle = muted; font(500, 46); x.fillText(weekLabel(d.mon), 90, 580);
  // Profil : photo (ou initiale), pseudo, profil de la semaine
  const ay = 720, ar = 70;
  x.save(); x.beginPath(); x.arc(90 + ar, ay, ar, 0, Math.PI * 2); x.closePath(); x.fillStyle = surf2; x.fill(); x.clip();
  let drew = false;
  if (S.profile.avatar) {
    try { const im = new Image(); im.src = S.profile.avatar; await im.decode(); x.drawImage(im, 90, ay - ar, ar * 2, ar * 2); drew = true; } catch {}
  }
  if (!drew) { x.fillStyle = '#fff'; font(600, 64); x.textAlign = 'center'; x.fillText((S.profile.name || 'V').trim().charAt(0).toUpperCase(), 90 + ar, ay + 22); x.textAlign = 'left'; }
  x.restore();
  x.fillStyle = '#fff'; font(700, 54); x.fillText(S.profile.name || 'Voyageur', 260, ay - 8);
  x.fillStyle = muted; font(500, 38); x.fillText('profil de la semaine', 260, ay + 48);
  // Le profil en grand, sur un aplat de la couleur de l'app
  font(700, 96);
  const pw = Math.min(W - 180, x.measureText(d.persona[0]).width + 110);
  rrect(90, 840, pw, 170, 85, acc);
  x.fillStyle = onAcc; x.fillText(d.persona[0], 145, 958);
  // Les quatre chiffres
  const tiles = [[String(d.total), plural(d.total, 'tâche terminée', 'tâches terminées')], [`${d.active}/7`, 'jours actifs'],
    [String(d.streak), plural(d.streak, 'jour de série', 'jours de série')], [d.total ? DAY_FULL[d.best] : '—', 'meilleur jour']];
  tiles.forEach(([val, lab], i) => {
    const tx = 90 + (i % 2) * 460, ty = 1060 + Math.floor(i / 2) * 230;
    rrect(tx, ty, 440, 210, 44, surf);
    x.fillStyle = '#fff'; font(700, val.length > 6 ? 72 : 96); x.fillText(val, tx + 44, ty + 118);
    x.fillStyle = muted; font(500, 34); x.fillText(lab, tx + 44, ty + 174);
  });
  // Les 7 jours en barres (le meilleur en couleur)
  const max = Math.max(1, ...d.per), bx = 90, by = 1760, bw = (W - 180 - 6 * 22) / 7, bh = 140;
  x.fillStyle = muted; font(600, 34); x.fillText('jour par jour', 90, 1575);
  d.per.forEach((n, i) => {
    const h = Math.max(10, n / max * bh), X = bx + i * (bw + 22);
    x.beginPath(); x.roundRect(X, by - h, bw, h, [12, 12, 0, 0]); x.fillStyle = i === d.best && d.total ? acc : 'rgba(255,255,255,.16)'; x.fill();
    x.fillStyle = muted; font(600, 32); x.textAlign = 'center'; x.fillText(DAY_L[i], X + bw / 2, by + 46); x.textAlign = 'left';
  });
  x.fillStyle = muted; font(500, 34); x.textAlign = 'center'; x.fillText('fait avec bearing', W / 2, H - 45); x.textAlign = 'left';
  return new Promise(res => c.toBlob(b => res(b ? new File([b], `bearing-semaine-${d.mon}.png`, { type: 'image/png' }) : null), 'image/png'));
}
async function shareRecap() {
  const file = rc && (rc.file || await rc.fileP);
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch {}
    return;
  }
  if (file) {                                              // pas de partage de fichier : on enregistre l'image
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('image enregistrée · publie-la en story depuis instagram');
    return;
  }
  try { await navigator.clipboard.writeText(recapText()); toast('récap copié'); } catch {}
}
function recapText() {
  const d = rc.d;
  return `ma semaine sur bearing (${weekLabel(d.mon)}) : ${d.total} ${plural(d.total, 'tâche', 'tâches')} · ${d.active}/7 jours actifs · série de ${d.streak} ${plural(d.streak, 'jour', 'jours')} · profil : ${d.persona[0]}`;
}
function bindRecap() {
  const dlg = $('#dlgRecap'), body = $('#recapBody');
  let down = 0, held = false, holdT;
  body.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    down = performance.now(); held = false;
    holdT = setTimeout(() => { held = true; body.classList.add('paused'); haptic([8]); }, 220);   // appui long : pause
  });
  const release = () => { clearTimeout(holdT); if (held) body.classList.remove('paused'); };
  body.addEventListener('pointerup', release);
  body.addEventListener('pointercancel', release);
  body.addEventListener('click', async e => {
    if (e.target.closest('#rcX, #rcClose')) return dlg.close();
    if (e.target.closest('#rcShare')) return shareRecap();
    if (held || !rc) return;
    if (e.target.closest('.rc-end')) return;                  // dernière page : seuls ses boutons agissent
    recapGo(e.clientX < innerWidth * .3 ? rc.i - 1 : rc.i + 1);
  });
  // La barre du haut se remplit : à la fin, page suivante
  body.addEventListener('animationend', e => { if (rc && e.target.matches('.rc-bars-top i.run b')) recapGo(rc.i + 1); });
  dlg.addEventListener('keydown', e => {
    if (!rc) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); recapGo(rc.i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); recapGo(rc.i - 1); }
  });
  dlg.addEventListener('close', () => { rc = null; rcHx.forEach(clearTimeout); rcHx = []; });
  $('#recapBtn').addEventListener('click', () => { sfx('tab'); openRecap(); });
}
function renderRecapBtn() {
  const mon = recapMonday(), fresh = recapReady() && S.recapSeen !== mon;
  const b = $('#recapBtn');
  b.classList.toggle('ready', fresh);
  b.innerHTML = `<span class="cc-ico">${ico('Sparkles')}</span>
    <span class="cc-txt"><b>${recapReady() ? 'ta semaine en bref' : 'ta semaine dernière'}</b></span>
    ${fresh ? '<span class="cc-go">voir</span>' : ico('ChevronRight', 'rc-go')}`;
}
// Ouverture automatique : dimanche à partir de midi, une fois par semaine, si l'app est ouverte et que rien d'autre n'est affiché.
const recapDue = () => recapReady() && S.tuto === 1 && S.recapSeen !== recapMonday() && Object.keys(S.log).length > 0;   // jamais rien coché : pas de récap
function maybeRecap() {
  if (splashOn || !recapDue() || document.hidden || document.querySelector('dialog[open]')) return;
  openRecap();
}
// Notification du dimanche midi (si les rappels sont activés et l'app en arrière-plan).
let recapT;
function scheduleRecap() {
  clearTimeout(recapT);
  const now = new Date(), at = new Date(now);
  at.setDate(now.getDate() + ((7 - now.getDay()) % 7)); at.setHours(12, 0, 5, 0);
  if (at <= now) at.setDate(at.getDate() + 7);
  recapT = setTimeout(async () => {
    renderRecapBtn();
    if (document.hidden && notifOn()) {
      const meta = await readMeta();
      if (meta.recapSent !== today()) { await writeMeta({ recapSent: today() }); try { await showNotif({ title: 'ta semaine en bref est prête', body: 'tes chiffres de la semaine t’attendent dans bearing' }, 'recap'); } catch {} }
    } else maybeRecap();
    scheduleRecap();
  }, Math.min(at - now, 2 ** 31 - 1));
}

let lateShown = isLate(), recapWas = recapReady();
function checkNewDay() {
  paintSky();
  if (recapReady() !== recapWas) { recapWas = recapReady(); renderRecapBtn(); }
  maybeRecap(); maybeQuestPop();
  if (isLate() !== lateShown) { lateShown = isLate(); if (view === today()) renderList(); }   // 21 h : les flèches apparaissent
  const td = today();
  if (td === curDay) return;
  if (view === curDay) view = td;
  curDay = td;
  dailyLogin(useFreezes());
  render(); writeMeta(buildMeta()); scheduleReminders();
  if (backDays) setTimeout(askOnOpen, 600);            // app restée ouverte en arrière-plan pendant des jours
}

/* ---- Écran de chargement : la tête de la mascotte, immobile, le temps que l'app se prépare ; puis l'app apparaît en
   fondu. Ce qui devait s'ouvrir au démarrage (tuto, dégel, messages) attend la fin. */
let splashOn = !!document.getElementById('splash');
const splashQ = [], whenReady = fn => splashOn ? splashQ.push(fn) : fn();
function hideSplash() {
  const el = document.getElementById('splash');
  if (!el) { splashOn = false; return; }
  requestAnimationFrame(() => {                       // l'app est dessinée derrière avant que la tête s'efface
    el.classList.add('out');
    setTimeout(() => { el.remove(); splashOn = false; splashQ.splice(0).forEach(f => f()); }, calm.matches ? 0 : 260);
  });
}

function init() {
  readInvite(); authReturn(); linkReturn();
  applyTheme(); applyCalm(); paintSky();
  const login = S.lastLogin !== today();
  dailyLogin(useFreezes());
  newsGift(login ? 1800 : 900);                       // juste après le message des pièces du jour
  // Les navigateurs n'autorisent le son qu'après un premier toucher : on réveille l'audio à ce moment-là.
  const wake = () => { if (self.BearingSfx && S.settings.sound) BearingSfx.unlock(); };
  document.addEventListener('pointerdown', wake, { capture: true, passive: true });
  document.addEventListener('keydown', wake, { capture: true });
  ['#dlgProfile', '#dlgRankUp', '#dlgAsk', '#dlgStreak', '#dlgChest', '#dlgRecap'].forEach(s => wireDialog($(s)));
  $('#achvBody').addEventListener('click', e => { const b = e.target.closest('[data-dist]'); if (b && !claimDist(b.dataset.dist)) openDist(b.dataset.dist); });
  $('#distBody').addEventListener('click', e => { if (e.target.closest('#distBack')) closeDist(); });
  bindStreakUp(); bindChest(); bindNews(); bindQuiz(); bindDay(); bindXp(); bindThaw(); bindBack(); bindRecap(); renderRecapBtn(); scheduleRecap();
  goalsReady();
  $('#dlgTask').addEventListener('close', () => { editing = null; render(); if (taskHist) { taskHist = false; taskPop = true; history.back(); } });
  $('#askBody').addEventListener('click', async e => {
    if (e.target.closest('#askNo') || e.target.closest('#installOk')) $('#dlgAsk').close();
    else if (e.target.closest('#installYes')) {
      const ev = installEvt; installEvt = null;
      $('#dlgAsk').close();
      if (ev) { ev.prompt(); try { await ev.userChoice; } catch {} }
    }
    else if (e.target.closest('#askYes')) {
      $('#dlgAsk').close();
      await setNotif(true);
      if (notifOn()) toast('rappels activés');
    }
  });
  $('#rankUpBody').addEventListener('click', e => { if (e.target.closest('#rankUpOk')) $('#dlgRankUp').close(); else skipRankUp(); });
  $('#dlgRankUp').addEventListener('close', () => { ruT.forEach(clearTimeout); ruT = []; ru = null; });
  guardScrollTaps(); syncSwitches(); watchTaps();
  if (!S.dist) { distReady(); save(); }              // ancienne sauvegarde : niveaux déjà atteints marqués, sans coffre
  if (checkAchv().length) save();                    // succès déjà mérités par une sauvegarde existante : débloqués sans fanfare
  document.querySelectorAll('[data-ico]').forEach(e => { e.innerHTML = ico(e.dataset.ico); });   // icônes des éléments fixes de la page
  bindList(); bindHold(); bindPress(); bindProfile(); bindTaskDlg(); bindNotif(); bindData(); bindComposer(); bindNav(); bindTips(); bindTuto(); bindCoach(); bindFocus();
  render();
  requestAnimationFrame(() => { const s = $('#heatScroll'); s.scrollLeft = s.scrollWidth; });

  setInterval(checkNewDay, 30000);
  setInterval(tickBoost, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkNewDay(); syncMetaSoon(); } });
  window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); applyTheme(); applyCalm(); render(); } });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {      // nouvelle version déployée → on la charge
      if (hadController && !reloaded && !document.querySelector('dialog[open]')) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js').then(async () => {
      writeMeta(buildMeta());
      if (canPush()) pushKey().catch(() => {});            // clé prête pour un abonnement au toucher
      if (notifOn() && canPush()) await pushStart();          // abonnement vérifié, état à jour
      scheduleReminders(); renderNotif();
      if (S.settings.notif && !pushSub) registerPeriodic(true);
    }).catch(() => {});
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}

  // Le petit délai laisse à Chrome le temps d'envoyer « beforeinstallprompt » (bouton « ajouter » en un clic).
  // Première ouverture : le tuto (installation, puis découverte), et le profil à la fin. Il couvre déjà l'installation
  // et les rappels : pas de proposition en plus cette fois-ci.
  whenReady(() => {
    if (!S.tuto) openTuto();
    else if (S.tuto === 2) coachRun();
    else if (!S.profile.name) { openProfile(true); $('#dlgProfile').addEventListener('close', () => setTimeout(askOnOpen, 500), { once: true }); }
    else setTimeout(askOnOpen, 800);
    // Lien d'invitation (?ami=…) : profil de l'ami ; sans compte, le bouton Google l'y ramène après la connexion.
    const v = readJ(INV_KEY);
    if (openAmis && S.tuto === 1 && !v) setTab('friends');
    if (v && S.tuto === 1 && !authing) { if (acct && acct.handle) setTimeout(inviteAfterLogin, 600); else if (!acct) { setTab('friends'); openFriend(v.h, v.c); } }
  });
  cloudIn = cloudStart(); authPoll(); frDot();
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.tab === 'friends' && S.tuto === 1) { if (document.querySelector('dialog[open]')) return; setTab('friends'); } });
  hideSplash();
}

init();
})();
