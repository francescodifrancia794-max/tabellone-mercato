import * as webpush from 'web-push';
import { q, impostazione } from '../db.js';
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
  const utenti = await q(`select u.id,u.preferenze,coalesce((select array_agg(rif) from favorites f where f.user_id=u.id and f.tipo='team'),'{}') as squadre,array(select rif from favorites f where f.user_id=u.id and f.tipo='player' union select player_id from fanta x where x.user_id=u.id) as giocatori from users u where u.attivo`);
  for (const u of utenti) {
    const pref = { ...PREDEFINITE, ...u.preferenze?.notifiche }, sq = new Set(u.squadre); const segue = sq.has(op.da_team) || sq.has(op.a_team) || u.giocatori.includes(op.player_id);
    const tipo = tipoAvviso(op, sq); if (!tipo || !pref[tipo] || (pref.soloPreferite && !segue)) continue;
    const titolo = `${TIPI_NOTIFICA[tipo]}: ${op.giocatore}`, testo = `${n.titolo} (${fonte.nome})`, url = `/operazione/${op.id}`;
    await q('insert into notifications (user_id,tipo,titolo,testo,url) values ($1,$2,$3,$4,$5)', [u.id, tipo, titolo, testo, url]);
    await spedisci(u.id, { titolo, testo, url, tag: `op-${op.id}` });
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
