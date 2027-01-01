// Facoltativo: con APIFOOTBALL_KEY aggiunge stemmi ufficiali e foto dei giocatori. Il piano gratuito ha un tetto giornaliero, qui ci si ferma prima.
import { q, impostazione } from '../db.js';
import { piano } from './testo.js';
const TETTO = 90, PAESI = { 'Serie A': 'Italy', 'Serie B': 'Italy', 'Premier League': 'England', Liga: 'Spain', Bundesliga: 'Germany', 'Ligue 1': 'France' };
const RICERCA = { psg: 'Paris Saint Germain', bayern: 'Bayern', dortmund: 'Borussia Dortmund', marsiglia: 'Marseille', milan: 'AC Milan', roma: 'AS Roma', barcellona: 'Barcelona', 'atletico-madrid': 'Atletico Madrid' };
export const attiva = () => !!process.env.APIFOOTBALL_KEY;
const oggi = () => new Date().toISOString().slice(0, 10);
export async function uso() { const [g, n] = (await impostazione('api_uso') ?? '').split('|'); return g === oggi() ? +n : 0; }
async function chiama(percorso, chiedi) {
  const n = await uso(); if (n >= TETTO) return null; await impostazione('api_uso', `${oggi()}|${n + 1}`);
  const r = await chiedi('https://v3.football.api-sports.io' + percorso, { headers: { 'x-apisports-key': process.env.APIFOOTBALL_KEY }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`API-Football ha risposto ${r.status}`);
  const j = await r.json(); const err = Array.isArray(j.errors) ? j.errors : Object.values(j.errors ?? {}); if (err.length) throw new Error(`API-Football: ${String(err[0]).slice(0, 160)}`);
  return j.response;
}
export async function sincronizza({ chiedi = fetch, pausa = 7000, massimo = 8 } = {}) {
  if (!attiva()) return null; let fatte = 0;
  try {
    for (const t of await q(`select * from teams where principale and (api_id is null or logo is null) order by id limit $1`, [massimo])) {
      const r = await chiama('/teams?search=' + encodeURIComponent(RICERCA[t.id] ?? t.nome.normalize('NFD').replace(/[^\w ]/g, '')), chiedi); if (!r) break; fatte++;
      const nomi = [RICERCA[t.id], t.nome, ...t.alias].filter(Boolean).map(piano); const giusto = r.filter((x) => x.team.country === PAESI[t.campionato] && !x.team.national && !/\b(W|U\d\d|II|B)$/.test(x.team.name)); const x = giusto.find((y) => nomi.includes(piano(y.team.name))) ?? (giusto.length === 1 ? giusto[0] : null);
      if (x && /^https:\/\/media[\w.-]*\.api-sports\.io\//.test(x.team.logo)) await q('update teams set api_id=$2, logo=$3 where id=$1', [t.id, x.team.id, x.team.logo]);
      if (pausa) await new Promise((ok) => setTimeout(ok, pausa)); // piano gratuito: 10 richieste al minuto
    }
    const fatti = JSON.parse(await impostazione('api_rose') ?? '{}');
    for (const t of (await q('select id,api_id from teams where api_id is not null and principale')).filter((t) => !(Date.now() - fatti[t.id] < 14 * 864e5)).slice(0, Math.max(0, massimo - fatte))) {
      const r = await chiama('/players/squads?team=' + t.api_id, chiedi); if (!r) break; fatte++;
      const nostri = await q('select id,nome,foto from players where team_id=$1', [t.id]);
      for (const g of r[0]?.players ?? []) {
        const p = piano(g.name).split(/[\s.]+/).filter(Boolean); const adatti = nostri.filter((n) => { const m = piano(n.nome).split(/\s+/); return m.at(-1) === p.at(-1) && m[0][0] === p[0][0]; });
        if (adatti.length === 1 && /^https:\/\/media[\w.-]*\.api-sports\.io\//.test(g.photo ?? '')) await q(`update players set api_id=$2, foto=coalesce(foto,$3), foto_fonte=case when foto is null then 'API-Football' else foto_fonte end where id=$1`, [adatti[0].id, g.id, g.photo]);
      }
      fatti[t.id] = Date.now(); await impostazione('api_rose', JSON.stringify(fatti)); if (pausa) await new Promise((ok) => setTimeout(ok, pausa));
    }
    await impostazione('api_errore', '');
  } catch (e) { await impostazione('api_errore', `${new Date().toISOString()}|${e.message}`); }
  return { fatte };
}
