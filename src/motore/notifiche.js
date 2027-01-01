import * as webpush from 'web-push';
import { q, impostazione } from '../db.js';
import { piano } from './testo.js';
import { nomiCitati } from './riconosci.js';
const GRADI = { sfumata: 0, rumor: 1, corso: 2, avanzata: 3, ufficiale: 4 };
const destinatari = () => q(`select u.id,u.preferenze,coalesce((select array_agg(rif) from favorites f where f.user_id=u.id and f.tipo='team'),'{}') as squadre,array(select rif from favorites f where f.user_id=u.id and f.tipo='player' union select player_id from fanta x where x.user_id=u.id) as giocatori from users u where u.attivo`);
/** Avvisi recenti nati da una notizia senza scheda del trasferimento. */
const recenti = (utente) => q(`select tipo,testo,url from notifications where user_id=$1 and url like '/news/%' and creata > now() - interval '3 days'`, [utente]);
const cognome = (nome) => piano(nome).split(/\s+/).at(-1);
let chiavi;
export async function chiaviPush() {
  if (chiavi) return chiavi;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) chiavi = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  else { const s = await impostazione('vapid'); chiavi = s ? JSON.parse(s) : webpush.generateVAPIDKeys(); if (!s) await impostazione('vapid', JSON.stringify(chiavi)); }
  return chiavi;
}
export const TIPI_NOTIFICA = { ufficiale: 'UFFICIALE', bomba: 'BOMBA DI MERCATO', prestito: 'PRESTITO UFFICIALE', interesse: 'INTERESSE DI MERCATO', rinnovo: 'RINNOVO UFFICIALE', cessione: 'CESSIONE UFFICIALE' };
export const PREDEFINITE = { ufficiale: true, bomba: true, prestito: true, interesse: false, rinnovo: true, cessione: true, soloPreferite: true };

/** Tipo di avviso per un utente: dipende da quali squadre segue. */
export function tipoAvviso(op, preferite) {
  if (op.stato === 'ufficiale') {
    if (op.tipo === 'prestito') return 'prestito'; if (op.tipo === 'rinnovo') return 'rinnovo';
    if (op.da_team && preferite.has(op.da_team) && !preferite.has(op.a_team)) return 'cessione';
    return 'ufficiale';
  }
  if (op.stato === 'avanzata') return 'bomba';
  return ['corso', 'rumor'].includes(op.stato) ? 'interesse' : null;
}
export async function avvisa(op, n, fonte) {
  for (const u of await destinatari()) {
    const pref = { ...PREDEFINITE, ...u.preferenze?.notifiche }, sq = new Set(u.squadre); const segue = sq.has(op.da_team) || sq.has(op.a_team) || u.giocatori.includes(op.player_id);
    const tipo = tipoAvviso(op, sq); if (!tipo || !pref[tipo] || (pref.soloPreferite && !segue)) continue;
    if ((await recenti(u.id)).some((r) => r.tipo === tipo && nomiCitati(r.testo).has(cognome(op.giocatore)))) continue; // già avvisato con il solo titolo
    const titolo = `${TIPI_NOTIFICA[tipo]}: ${op.giocatore}`, testo = `${n.titolo} (${fonte.nome})`, url = `/operazione/${op.id}`;
    await q('insert into notifications (user_id,tipo,titolo,testo,url) values ($1,$2,$3,$4,$5)', [u.id, tipo, titolo, testo, url]);
    await spedisci(u.id, { titolo, testo, url, tag: `op-${op.id}` });
  }
}
/**
 * Affare avanzato o ufficiale di cui non si ricava con certezza chi va dove ("dopo Zwarts arriva anche Zanotti"): si avvisa con il titolo della testata
 * e la squadra citata, senza attribuire il nome a nessuno. Un avviso per affare, anche se ne scrivono in tanti.
 */
export async function avvisaNotizia(n, { squadre, giocatori, principali }, fonte) {
  if (!['ufficiale', 'avanzata'].includes(n.stato) || !squadre.length) return;
  const ids = [...new Set(squadre.map((s) => s.id))], nomi = nomiCitati(n.titolo, squadre);
  // Nomi che hanno già la loro scheda, allo stesso punto o più avanti: di quelli si è già detto tutto.
  const noti = (await q(`select giocatore,stato from transactions where sessione is null and aggiornata > now() - interval '30 days' and (da_team = any($1) or a_team = any($1))`, [ids])).filter((o) => GRADI[o.stato] >= GRADI[n.stato]).flatMap((o) => piano(o.giocatore).split(/[\s-]+/));
  const detti = (gia) => nomi.size > 0 && [...nomi].every((x) => gia.some((k) => k === x || x.split('-').includes(k))); if (detti(noti)) return;
  const stesse = new Set((await q('select id from news where gruppo=(select gruppo from news where id=$1)', [n.id])).map((x) => `/news/${x.id}`));
  const nome = Object.fromEntries((await q('select id,nome from teams where id = any($1)', [ids])).map((t) => [t.id, t.nome]));
  for (const u of await destinatari()) {
    const pref = { ...PREDEFINITE, ...u.preferenze?.notifiche }, sua = ids.find((i) => u.squadre.includes(i)), segue = sua || giocatori.some((i) => u.giocatori.includes(i));
    const tipo = n.stato === 'avanzata' ? 'bomba' : ['prestito', 'rinnovo'].includes(n.tipo) ? n.tipo : 'ufficiale';
    if (!pref[tipo] || (!segue && (pref.soloPreferite || !ids.some((i) => principali.has(i))))) continue;
    const prima = (await recenti(u.id)).filter((r) => r.tipo === tipo); if (prima.some((r) => stesse.has(r.url)) || detti([...noti, ...prima.flatMap((r) => [...nomiCitati(r.testo)])])) continue;
    const titolo = `${TIPI_NOTIFICA[tipo]}: ${nome[sua ?? ids[0]] ?? 'calciomercato'}`, testo = `${n.titolo} (${fonte.nome})`, url = `/news/${n.id}`;
    await q('insert into notifications (user_id,tipo,titolo,testo,url) values ($1,$2,$3,$4,$5)', [u.id, tipo, titolo, testo, url]);
    await spedisci(u.id, { titolo, testo, url, tag: `news-${n.id}` });
  }
}
export async function spedisci(userId, dati) {
  const k = await chiaviPush(); const opz = { vapidDetails: { subject: process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'https://example.com', ...k }, TTL: 6 * 3600, timeout: 10_000 };
  let inviate = 0, errore = null;
  for (const s of await q('select * from push_subscriptions where user_id=$1', [userId])) {
    try { await webpush.sendNotification(s.dati, JSON.stringify(dati), opz); inviate++; }
    catch (e) { if ([404, 410].includes(e.statusCode)) await q('delete from push_subscriptions where endpoint=$1', [s.endpoint]); else errore = `Servizio notifiche: ${e.statusCode ?? e.message}`; }
  }
  return { inviate, errore };
}
