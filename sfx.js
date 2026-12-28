/* Bearing — effets sonores.
   Tout est synthétisé à la volée avec Web Audio : aucun fichier son, rien à télécharger, rien à licencier.
   Des sons courts et doux, dans la même gamme (pentatonique de do), pour rester agréables à force.
   Sur iPhone, ils suivent le bouton silencieux (session audio « ambient ») et ne coupent pas ta musique. */
(function (root) {
  'use strict';
  let ctx = null, out = null, enabled = true;

  function ac() {
    if (!ctx) {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}
      ctx = new C();
      // Petite compression puis volume général : aucun son ne dépasse les autres.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      out = ctx.createGain(); out.gain.value = .55;
      out.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  // Une note : oscillateur + enveloppe (attaque courte, chute exponentielle), glissando possible.
  function tone(f, at, dur, o = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.vol == null ? .2 : o.vol, a = o.attack || .004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + dur + .02);
  }
  // Un souffle filtré (glissement, suppression).
  function hiss(at, dur, o = {}) {
    const t = ctx.currentTime + at, n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = o.q || 1.2;
    f.frequency.setValueAtTime(o.from || 800, t);
    f.frequency.exponentialRampToValueAtTime(o.to || 2400, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol || .08, t + dur * .3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t); src.stop(t + dur + .02);
  }

  // Do majeur pentatonique, de do5 à mi7.
  const N = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32, 2637.02];

  const SOUNDS = {
    check() { tone(N[4], 0, .12, { type: 'triangle', vol: .16 }); tone(N[7], .055, .22, { vol: .14 }); },     // petit « ding » qui monte
    uncheck() { tone(N[5], 0, .1, { type: 'triangle', vol: .12, to: N[2] }); },
    sub() { tone(N[6], 0, .09, { type: 'triangle', vol: .11 }); },
    add() { tone(N[2], 0, .1, { vol: .15, to: N[5] }); tone(N[7], .06, .08, { vol: .05 }); },                   // « pop »
    del() { tone(N[2], 0, .16, { type: 'triangle', vol: .14, to: 196 }); hiss(0, .14, { from: 1600, to: 400, vol: .04 }); },
    later() { hiss(0, .28, { from: 500, to: 3200, vol: .06 }); tone(N[3], .08, .12, { vol: .07, to: N[6] }); },  // « whoosh » vers la droite
    undo() { hiss(0, .22, { from: 3000, to: 600, vol: .05 }); tone(N[6], .05, .1, { vol: .08, to: N[3] }); },
    pass(i = 0) { tone(N[Math.min(4 + i, N.length - 1)], 0, .045, { type: 'triangle', vol: .07 }); },          // un palier, de plus en plus aigu
    tab() { tone(N[9], 0, .035, { type: 'triangle', vol: .05 }); },
    toggle(on) { tone(on ? N[5] : N[2], 0, .06, { type: 'triangle', vol: .09, to: on ? N[7] : N[0] }); },
    charge(p = 0) { tone(N[Math.round(p * 6)], 0, .06, { type: 'triangle', vol: .06 }); },                     // la récolte monte
    harvest() { [N[5], N[7], N[8], N[10]].forEach((f, i) => tone(f, i * .06, .3, { vol: .1 })); },
    streak() { [N[0], N[2], N[3], N[5]].forEach((f, i) => tone(f, i * .09, .7, { type: 'triangle', vol: .09, attack: .02 })); },
    rank() { [N[0], N[2], N[3], N[5], N[7], N[8]].forEach((f, i) => tone(f, i * .08, .6, { type: 'triangle', vol: .09, attack: .01 })); tone(N[10], .5, .9, { vol: .06, attack: .05 }); },
    achv() { tone(N[6], 0, .18, { vol: .1 }); tone(N[8], .1, .4, { vol: .1 }); },
    step() { tone(N[7], 0, .07, { vol: .06 }); },
    knock(i = 0) { tone(180 + i * 30, 0, .08, { type: 'triangle', vol: .12, to: 120 }); hiss(0, .06, { from: 900, to: 500, vol: .03 }); },   // le coffre tremble
    up(big) { hiss(0, .3, { from: 600, to: 4000, vol: .06 }); (big ? [N[3], N[5], N[7], N[8], N[10], N[12]] : [N[3], N[5], N[7], N[9]]).forEach((f, i) => tone(f, i * .055, .35, { type: 'triangle', vol: .09 })); },   // le coffre monte en rareté
    chest() { hiss(0, .5, { from: 400, to: 5000, vol: .07 }); [N[2], N[5], N[7], N[9], N[12]].forEach((f, i) => tone(f, .12 + i * .07, .8, { vol: .08, attack: .01 })); },   // le couvercle s'ouvre : souffle + carillon
    bubbles() { [0, 1, 2, 3, 4, 5].forEach(i => tone(N[2 + i] * (1 + Math.random() * .04), i * .06 + Math.random() * .02, .09, { vol: .07, to: N[5 + i] })); hiss(0, .35, { from: 500, to: 2400, vol: .03 }); },   // les bulles de la récompense poussent
    // Passage de rang : l'énergie monte, la lettre éclate, la nouvelle s'abat.
    rise(p = 0) { tone(110 + p * 330, 0, .16, { type: 'sawtooth', vol: .025 + p * .03, to: 140 + p * 420 }); hiss(0, .14, { from: 300 + p * 2000, to: 800 + p * 3000, vol: .02 + p * .03 }); },
    // Évolution de la flamme : deux notes qui alternent en montant, puis la nouvelle forme éclate en accord.
    morph(i = 0) { tone(N[Math.min(N.length - 1, i + (i % 2 ? 4 : 0))], 0, .16, { type: 'triangle', vol: .07 + i * .006 }); hiss(0, .12, { from: 900 + i * 300, to: 2000 + i * 500, vol: .02 + i * .004 }); },
    evolved() { hiss(0, .6, { from: 500, to: 6000, vol: .07 }); [N[0], N[2], N[3], N[5], N[7]].forEach((f, i) => tone(f, i * .05, 1.1, { type: 'triangle', vol: .08, attack: .01 })); [N[8], N[10], N[12]].forEach((f, i) => tone(f, .42 + i * .09, .9, { vol: .055, attack: .02 })); },
    shatter() { hiss(0, .45, { from: 6000, to: 1800, vol: .12, q: .7 }); [N[12], N[10], N[11], N[9], N[8]].forEach((f, i) => tone(f, .02 + i * .035, .25, { type: 'triangle', vol: .05 })); },
    slam() { tone(150, 0, .5, { vol: .32, to: 42 }); tone(75, 0, .6, { type: 'triangle', vol: .18, to: 38 }); hiss(0, .35, { from: 1200, to: 160, vol: .09, q: .6 }); },
    pop() { tone(N[4], 0, .07, { vol: .12, to: N[9] }); hiss(0, .08, { from: 2500, to: 900, vol: .03 }); },          // la mascotte sort de son nuage
    crack(i = 0) { hiss(0, .12, { from: 5200 - i * 600, to: 1500, vol: .1, q: .8 }); tone(1400 + i * 260, 0, .05, { type: 'triangle', vol: .05, to: 700 }); },   // la glace se fend
    // ---- Parcours des rubriques et quiz
    node() { tone(N[3], 0, .09, { vol: .13, to: N[7] }); tone(N[9], .045, .07, { type: 'triangle', vol: .04 }); },          // une bulle s'ouvre : « blop » qui monte
    locked() { tone(220, 0, .11, { type: 'triangle', vol: .12, to: 150 }); hiss(0, .07, { from: 700, to: 400, vol: .025 }); },   // étape verrouillée : un toc sourd
    page() { hiss(0, .16, { from: 1800, to: 5200, vol: .045, q: .9 }); tone(N[7], .07, .07, { type: 'triangle', vol: .04 }); },  // une fiche s'ouvre : page qu'on tourne
    xp() { [N[7], N[9], N[11]].forEach((f, i) => tone(f, .1 + i * .055, .22, { vol: .06 })); },                              // de l'xp gagnée : trois étincelles
    done() { tone(N[2], 0, .1, { vol: .14, to: N[5] }); [N[7], N[9], N[12]].forEach((f, i) => tone(f, .08 + i * .05, .3, { type: 'triangle', vol: .07 })); },   // une étape vient d'être faite
    jump(up) { hiss(0, .3, { from: up ? 600 : 3400, to: up ? 3400 : 600, vol: .05 }); tone(up ? N[3] : N[8], 0, .22, { vol: .06, to: up ? N[8] : N[3] }); },
    quiz() { [N[0], N[2], N[4], N[7]].forEach((f, i) => tone(f, i * .05, .2, { type: 'triangle', vol: .08 })); },            // le quiz s'ouvre
    pick() { tone(N[5], 0, .05, { type: 'triangle', vol: .09 }); tone(N[6], .03, .04, { vol: .04 }); },                       // on choisit une réponse
    right() { tone(N[5], 0, .12, { type: 'triangle', vol: .13 }); tone(N[7], .08, .14, { type: 'triangle', vol: .13 }); tone(N[10], .16, .4, { vol: .1 }); hiss(.14, .2, { from: 4000, to: 7000, vol: .025 }); },   // bonne réponse : « ding-ding » brillant
    wrong() { tone(233, 0, .14, { type: 'square', vol: .04, to: 200 }); tone(175, .13, .22, { type: 'square', vol: .04, to: 140 }); },   // mauvaise réponse : deux notes qui descendent
    next() { tone(N[4], 0, .06, { type: 'triangle', vol: .08, to: N[6] }); },
    win() { [N[0], N[2], N[4], N[5]].forEach((f, i) => tone(f, i * .1, .45, { type: 'triangle', vol: .1, attack: .01 })); tone(N[9], .42, .7, { vol: .08, attack: .02 }); },   // quiz réussi : petite fanfare
    perfect() { [N[0], N[2], N[4], N[5], N[7], N[9]].forEach((f, i) => tone(f, i * .08, .5, { type: 'triangle', vol: .1, attack: .01 })); [N[10], N[12]].forEach((f, i) => tone(f, .5 + i * .12, .9, { vol: .07, attack: .02 })); hiss(.45, .6, { from: 3000, to: 8000, vol: .04 }); },   // sans-faute
    fail() { [N[4], N[2], N[0]].forEach((f, i) => tone(f, i * .14, .3, { type: 'triangle', vol: .09 })); tone(392, .42, .5, { type: 'triangle', vol: .07, to: 370 }); },   // quiz raté : trois notes qui descendent, sans dureté
    nope() { tone(196, 0, .09, { type: 'square', vol: .035 }); tone(165, .11, .13, { type: 'square', vol: .035 }); },   // « non » grave, discret
  };

  root.BearingSfx = {
    play(name, ...a) {
      if (!enabled || !SOUNDS[name]) return;
      const c = ac(); if (!c) return;
      const go = () => { try { SOUNDS[name](...a); } catch {} };
      if (c.state === 'running') go(); else c.resume().then(go).catch(() => {});
    },
    // À appeler pendant un geste de l'utilisateur : les navigateurs n'autorisent le son qu'après un premier toucher.
    unlock() { if (enabled) ac(); },
    set(on) { enabled = !!on; },
  };
})(self);
