/* Bearing — chiffres des joueurs, pour le tableau de bord privé (dashboard.html).
   Rien n'est collecté en plus : tout vient des comptes déjà enregistrés (u:<id>, voir social.js). Les tâches cochées par
   catégorie, les sauvegardes, les bios, les photos et les identifiants Google n'en sortent jamais.
   Accès : la clé ADMIN_KEY (secret du serveur, 16 caractères au moins). Sans elle, la page est fermée à tout le monde. */
import { view, localDay } from './social.js';

export const SPAN = 180;                                   // jours d'activité renvoyés
const PAGE = 50;                                           // comptes lus à la fois : leurs photos pèsent lourd en mémoire
const num = day => Date.parse(day + 'T00:00:00Z') / 864e5;
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

// Comparaison sur les empreintes, en temps constant.
export async function isAdmin(req, env) {
  const key = String(env.ADMIN_KEY || ''), m = /^Admin (.{16,200})$/.exec(req.headers.get('Authorization') || '');
  if (key.length < 16 || !m) return false;
  let given = m[1];
  try { given = decodeURIComponent(given); } catch { return false; }   // la clé peut contenir des accents
  const a = await sha(given), b = await sha(key);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

// Une ligne par joueur ; « days » : jours actifs, en nombre de jours avant aujourd'hui (0 = aujourd'hui).
function row(u, day) {
  const v = view(u), t = num(day);
  const days = [...new Set((u.pub?.days || []).map(d => Math.max(0, t - num(d))))].sort((a, b) => a - b);   // fuseau en avance sur Paris : compté aujourd'hui
  return {
    handle: v.handle, name: v.name, rank: v.rank, xp: v.xp, wk: v.wk, streak: v.streak, best: v.best, friends: (u.friends || []).length,
    created: u.created ? Math.max(0, t - num(localDay('Europe/Paris', new Date(u.created)))) : null,
    last: days.length ? days[0] : null, days: days.filter(n => n < SPAN),
  };
}
export async function stats(st) {
  const day = localDay('Europe/Paris'), players = [];
  for (let startAfter; ;) {
    const page = await st.list({ prefix: 'u:', limit: PAGE, ...(startAfter ? { startAfter } : {}) });
    for (const [k, u] of page) { startAfter = k; if (u && u.id) players.push(row(u, day)); }
    if (page.size < PAGE) break;
  }
  return { day, at: Date.now(), span: SPAN, players };
}
