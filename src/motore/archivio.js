// Porta nel database rose, schede, carriere e trasferimenti conclusi. Le correzioni fatte a mano (bloccato/bloccata) non vengono toccate.
import { readFile } from 'node:fs/promises';
import { q, inserisci, impostazione } from '../db.js';
import { SQUADRE } from '../../dati/squadre.js';
import { FONTI, TESTATE_ARCHIVIO } from '../../dati/fonti.js';
import { piano } from './testo.js';
import { formulaPrestito } from './classifica.js';
import { azzeraIndice } from './raccolta.js';

export async function seminaBase() {
  await inserisci('teams', ['id', 'wikidata', 'nome', 'campionato', 'colori', 'motivo', 'alias', 'principale'], SQUADRE.map((s) => ({ ...s, wikidata: s.q })), 'on conflict (id) do update set nome=excluded.nome, campionato=excluded.campionato, colori=excluded.colori, motivo=excluded.motivo, alias=excluded.alias, principale=excluded.principale');
  await inserisci('sources', ['id', 'nome', 'tipo', 'url', 'sito', 'categoria', 'team_id', 'lingua', 'solo_calcio', 'minuti', 'attiva', 'nota', 'errori'], FONTI.map((f) => ({ lingua: 'it', solo_calcio: true, minuti: 10, attiva: true, team_id: null, nota: null, errori: 0, ...f })));
}
export async function importa(a) {
  const nomi = new Map(SQUADRE.map((s) => [s.id, s.nome]));
  await inserisci('players', ['id', 'nome', 'nome_ricerca', 'completo', 'nato', 'nazionalita', 'ruolo', 'altezza', 'capitano', 'team_id', 'squadra_nome', 'numero', 'in_prestito', 'prestito_da', 'prestito_fine', 'foto', 'foto_fonte', 'pagina', 'fonte_dati', 'svincolato', 'aggiornato', 'bloccato'],
    a.giocatori.map((g) => ({ id: g.id, nome: g.nome, nome_ricerca: piano(g.nome), completo: g.completo, nato: g.nato, nazionalita: g.naz, ruolo: g.ruolo, altezza: g.altezza, capitano: g.capitano, team_id: g.squadra, squadra_nome: g.squadraNome, numero: g.numero, in_prestito: g.prestito, prestito_da: g.prestitoDa, prestito_fine: g.prestitoFine, foto: g.foto ?? null, foto_fonte: g.foto ? 'Wikimedia Commons' : null, pagina: g.pagina, fonte_dati: 'Wikipedia', svincolato: false, aggiornato: new Date().toISOString(), bloccato: false })),
    `on conflict (id) do update set nome=excluded.nome, nome_ricerca=excluded.nome_ricerca, completo=excluded.completo, nato=excluded.nato, nazionalita=excluded.nazionalita, ruolo=excluded.ruolo, altezza=excluded.altezza, capitano=excluded.capitano, team_id=excluded.team_id, squadra_nome=excluded.squadra_nome, numero=excluded.numero, in_prestito=excluded.in_prestito, prestito_da=excluded.prestito_da, prestito_fine=excluded.prestito_fine, foto=coalesce(excluded.foto,players.foto), pagina=excluded.pagina, aggiornato=excluded.aggiornato where not players.bloccato`);
  // Chi non compare più in nessuna rosa seguita non resta nella vecchia squadra.
  const ids = a.giocatori.map((g) => g.id);
  await q(`update players set team_id=null, numero=null, in_prestito=false, prestito_da=null, prestito_fine=null, capitano=false where not bloccato and fonte_dati='Wikipedia' and not (id = any($1))`, [ids]);
  await q(`delete from career where fonte='Wikipedia' and player_id = any($1)`, [ids]);
  await inserisci('career', ['player_id', 'ordine', 'squadra', 'team_id', 'anni', 'prestito', 'presenze', 'gol', 'fonte'], a.giocatori.flatMap((g) => g.carriera.map((c, i) => ({ player_id: g.id, ordine: i, squadra: c.squadra, team_id: c.team, anni: c.anni, prestito: c.prestito, presenze: c.presenze, gol: c.gol, fonte: 'Wikipedia' }))), '');
  for (const [id, nome] of Object.entries(a.allenatori)) await q('update teams set allenatore=$2, rosa_aggiornata=$3 where id=$1', [id, nome, a.aggiornate[id] ?? null]);

  const principali = new Set(SQUADRE.filter((s) => s.principale).map((s) => s.id)); const ora = new Map(a.giocatori.map((g) => [g.id, g]));
  const mov = a.movimenti.filter((m) => principali.has(m.da) || principali.has(m.a)).filter((m) => !/loan return/i.test(m.costo)).map((m) => {
    const prestito = /loan/i.test(m.costo), slug = `${m.nota ?? ''} ${decodeURIComponent(m.link ?? '').replace(/[-_/]/g, ' ')}`; let host = ''; try { host = new URL(m.link).host; } catch { /* senza rimando */ }
    const svincolato = /unattached|free agent|svincolat/i.test(m.daNome), rilasciato = /released|unattached/i.test(m.costo + m.aNome);
    const eur = /undisclosed/i.test(m.costo) ? 'Cifra non comunicata' : /^free/i.test(m.costo) ? (svincolato ? 'Da svincolato' : 'A parametro zero') : prestito || rilasciato ? null : m.costo;
    const s = m.sessione.replace('summer', 'Estate').replace('winter', 'Inverno'); const g = ora.get(m.player), finita = m.sessione !== 'summer 2026';
    return { ricerca: piano(m.nome), chiave: `arch|${piano(m.nome)}|${m.data}|${m.a ?? m.aNome}`, player_id: m.player, giocatore: m.nome, da_team: m.da, da_nome: m.da ? null : svincolato ? 'Svincolato' : m.daNome || null, a_team: m.a, a_nome: m.a ? null : /unattached|released/i.test(m.aNome) ? 'Svincolato' : m.aNome || null,
      tipo: prestito ? 'prestito' : rilasciato ? 'svincolo' : 'acquisto', stato: 'ufficiale', affidabilita: host && !TESTATE_ARCHIVIO.test(host) ? 'verificato' : 'confermato', creata: m.data + 'T12:00:00Z', aggiornata: m.data + 'T12:00:00Z', automatica: false, bloccata: true, nascosta: false, sessione: s,
      costo: eur, contratto: slug.match(/fino al (?:30 giugno )?(20[23]\d)/i) ? `fino al ${slug.match(/fino al (?:30 giugno )?(20[23]\d)/i)[1]}` : null, annuncio: m.data, link_ufficiale: m.link, formula: prestito ? formulaPrestito(slug.toLowerCase()) ?? (/obbligo/.test(slug) ? 'obbligo' : /diritto/.test(slug) ? 'diritto' : null) : null, fine: m.fine ?? (g?.prestito && g.prestitoDa === m.da ? g.prestitoFine : null), rientrato: !!(prestito && finita && g && !g.prestito && g.squadra === m.da), conferma: m.riscatto };
  });
  const unici = [...new Map(mov.map((m) => [m.chiave, m])).values()];
  await inserisci('transactions', ['chiave', 'player_id', 'giocatore', 'da_team', 'da_nome', 'a_team', 'a_nome', 'tipo', 'stato', 'affidabilita', 'creata', 'aggiornata', 'automatica', 'bloccata', 'nascosta', 'sessione', 'ricerca'], unici, 'on conflict (chiave) do nothing');
  const perChiave = new Map((await q(`select id,chiave from transactions where chiave like 'arch|%'`)).map((r) => [r.chiave, r.id])); const con = unici.map((m) => ({ ...m, transaction_id: perChiave.get(m.chiave), stato_dopo: 'ufficiale', quando: m.creata, autore: 'archivio', nota: m.conferma ? 'Era già in prestito: il passaggio è diventato definitivo' : null }));
  await inserisci('transfers', ['transaction_id', 'costo', 'contratto', 'annuncio', 'link_ufficiale'], con);
  await inserisci('loans', ['transaction_id', 'formula', 'fine', 'rientrato'], con.filter((m) => m.tipo === 'prestito'), 'on conflict (transaction_id) do update set formula=coalesce(loans.formula,excluded.formula), fine=coalesce(excluded.fine,loans.fine), rientrato=excluded.rientrato');
  const con2 = await q('select count(*) as n from transaction_history where autore=$1', ['archivio']); if (+con2[0].n < con.length) { await q(`delete from transaction_history where autore='archivio'`); await inserisci('transaction_history', ['transaction_id', 'quando', 'stato_dopo', 'autore', 'nota'], con, ''); }
  for (const g of con.filter((m) => m.contratto && m.player_id && ora.get(m.player_id)?.squadra === m.a_team)) await q('update players set contratto_fino=$2, contratto_fonte=$3 where id=$1 and contratto_fino is null and not bloccato', [g.player_id, g.contratto.slice(-4) + '-06-30', 'Comunicato del club, ' + new URL(g.link_ufficiale).host.replace('www.', '')]);
  await impostazione('rose_data', a.data); azzeraIndice();
  return { giocatori: a.giocatori.length, movimenti: unici.length, squadre: nomi.size };
}
export async function seminaArchivio() {
  if (await impostazione('rose_data')) return null;
  return importa(JSON.parse(await readFile(new URL('../../dati/archivio.json', import.meta.url), 'utf8')));
}
/** Una volta al giorno, mentre l'app è sveglia, rilegge rose e prestiti. */
export async function aggiornaRose() {
  const { costruisciArchivio } = await import('./rose.js'); const r = await importa(await costruisciArchivio());
  await impostazione('rose_controllo', new Date().toISOString()); await impostazione('rose_errore', ''); return r;
}
