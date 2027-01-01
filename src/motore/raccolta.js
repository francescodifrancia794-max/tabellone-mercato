import { q, uno, impostazione } from '../db.js';
import { leggiFeed, scarica } from './feed.js';
import { classifica } from './classifica.js';
import { creaIndice, trovaSquadre, trovaGiocatori } from './riconosci.js';
import { parole, somiglianza, piano } from './testo.js';
import { ricavaMossa, registra, livello, versoClub, aUnPasso } from './operazioni.js';
import { avvisa, avvisaNotizia } from './notifiche.js';

let indice = null, inCorso = null;
export const azzeraIndice = () => { indice = null; };
export async function prendiIndice() {
  if (!indice) {
    const sq = await q('select id,nome,alias,allenatore,principale,campionato from teams'); const g = await q('select id,nome,team_id,prestito_da,squadra_nome from players');
    indice = { ...creaIndice(sq, g, sq.map((s) => s.allenatore)), principali: new Set(sq.filter((s) => s.principale && s.campionato !== 'Serie B').map((s) => s.id)) };
  }
  return indice;
}
const PESO = { club: 3, competizione: 2, giornalista: 1, testata: 1 };
/** Indirizzo senza parametri di tracciamento, per riconoscere lo stesso articolo in due feed. */
export const urlPulito = (u) => { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(utm_|at_|ref|cmp|intcmp|refresh_ce|fbclid|gclid)/i.test(k)) x.searchParams.delete(k); x.hash = ''; return x.href; };

export async function elabora(fonte, voci, { adesso = Date.now(), notifica = true } = {}) {
  const ix = await prendiIndice(); let nuove = 0, aggiornate = 0;
  for (const v of voci.sort((a, b) => a.data - b.data)) {
    const url = urlPulito(v.url);
    const prec = await uno('select id,titolo,sommario,corretta,source_id from news where url=$1 or (source_id=$2 and guid=$3)', [url, fonte.id, v.guid]);
    if (prec) { // già nota: si registra solo un titolo cambiato dalla stessa testata
      if (prec.source_id === fonte.id && !prec.corretta && prec.titolo !== v.titolo) {
        await q('insert into news_updates (news_id,campo,prima,dopo) values ($1,$2,$3,$4)', [prec.id, 'titolo', prec.titolo, v.titolo]);
        await q('update news set titolo=$2, sommario=$3, aggiornata=$4, ricerca=$5 where id=$1', [prec.id, v.titolo, v.sommario, new Date(adesso), piano(`${v.titolo} ${v.sommario}`)]); aggiornate++;
      }
      continue;
    }
    const squadre = trovaSquadre(v.titolo, ix); const ids = [...new Set([...(fonte.team_id ? [fonte.team_id] : []), ...squadre.map((s) => s.id)])];
    const secSq = v.sommario ? [...new Set(trovaSquadre(v.sommario, ix).map((s) => s.id))].filter((i) => !ids.includes(i)) : [];
    const giocatori = trovaGiocatori(v.titolo, ix, ids, secSq);
    if (fonte.solo_calcio === false && !squadre.length && !giocatori.length) continue; // canale generalista: solo ciò che è chiaramente calcio
    const c = classifica({ ...v, url, categoriaFonte: fonte.categoria, indizio: aUnPasso(v.titolo, giocatori, squadre) });
    if (!c.stato && c.mercato && giocatori.length === 1 && versoClub(v.titolo, giocatori, squadre) && /\b(prestito|riscatto|cessione|titolo definitivo|milioni)\b/i.test(v.titolo)) Object.assign(c, { stato: 'corso', tipo: c.tipo ?? (/prestito/i.test(v.titolo) ? 'prestito' : 'acquisto') });
    if (['corso', 'rumor'].includes(c.stato) && !giocatori.length && !squadre.length) Object.assign(c, { stato: null, tipo: null, formula: null }); // una voce senza protagonisti non è una voce
    // Dai canali video ufficiali si tengono mercato, conferenze e comunicati: non highlights e clip promozionali.
    if (fonte.tipo === 'youtube' && ['club', 'competizione'].includes(fonte.categoria) && !(c.mercato && c.stato) && !/conferenz|press conference|presentazion|comunicat|unveil|announce/i.test(v.titolo)) continue;
    const secG = v.sommario ? trovaGiocatori(v.sommario, ix, [...ids, ...secSq]).map((x) => x.g.id).filter((i) => !giocatori.some((g) => g.g.id === i)) : [];
    const importante = c.mercato && ['ufficiale', 'avanzata'].includes(c.stato) && ['acquisto', 'prestito', 'allenatore'].includes(c.tipo) && ids.some((i) => ix.principali.has(i));
    const riga = await uno(`insert into news (source_id,guid,url,titolo,sommario,immagine,pubblicata,raccolta,aggiornata,mercato,stato,tipo,formula,categoria,affidabilita,breaking,ricerca) values ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,$13,$14,$15,$16) on conflict do nothing returning id`,
      [fonte.id, v.guid, url, v.titolo, v.sommario || null, v.immagine, v.data, new Date(adesso), c.mercato, c.stato, c.tipo, c.formula, c.categoria, livello(c.stato, fonte.categoria), importante, piano(`${v.titolo} ${v.sommario}`)]);
    if (!riga) continue;
    nuove++;
    for (const i of ids) await q('insert into news_teams values ($1,$2,true) on conflict do nothing', [riga.id, i]);
    for (const i of secSq.slice(0, 5)) await q('insert into news_teams values ($1,$2,false) on conflict do nothing', [riga.id, i]);
    for (const g of giocatori) await q('insert into news_players values ($1,$2,true) on conflict do nothing', [riga.id, g.g.id]);
    for (const i of secG.slice(0, 5)) await q('insert into news_players values ($1,$2,false) on conflict do nothing', [riga.id, i]);
    await raggruppa({ id: riga.id, ...v, ...c, giocatori: giocatori.map((g) => g.g.id), squadre: ids }, fonte);
    if (!c.stato) continue;
    const n = { id: riga.id, url, ...v, ...c }; const mosse = [];
    if (c.atto) { const g = giocatori.length ? giocatori : trovaGiocatori(v.sommario, ix, [...ids, ...secSq]); const m = g.length === 1 && ricavaMossa({ titolo: v.sommario, ...c, squadre: trovaSquadre(v.sommario, ix), giocatori: g, squadraFonte: fonte.team_id, ix }); if (m) mosse.push([n, m]); }
    else if (giocatori.length <= 1) { const m = ricavaMossa({ titolo: v.titolo, ...c, squadre, giocatori, squadraFonte: fonte.categoria === 'club' ? fonte.team_id : null, ix }); if (m) mosse.push([n, m]); }
    else for (const frase of v.titolo.split(/(?<=[.;:!?|])\s+|,\s+/)) { // titolo con più giocatori: ogni frase deve reggersi da sola
      const sq = trovaSquadre(frase, ix), g = trovaGiocatori(frase, ix, ids, secSq).slice(0, 3); if (g.length !== 1) continue;
      const cf = classifica({ ...v, titolo: frase, sommario: '', url, categoriaFonte: fonte.categoria, indizio: aUnPasso(frase, g, sq) }); if (!cf.stato && c.mercato && versoClub(frase, g, sq)) Object.assign(cf, { stato: 'corso', tipo: 'acquisto' }); if (!cf.stato) continue;
      const m = ricavaMossa({ titolo: frase, ...cf, squadre: sq, giocatori: g, squadraFonte: fonte.categoria === 'club' ? fonte.team_id : null, ix }); if (m) mosse.push([{ ...n, ...cf }, m]);
    }
    if (!mosse.length && notifica && adesso - +v.data < 6 * 36e5) await avvisaNotizia(n, { squadre, giocatori: giocatori.map((g) => g.g.id), principali: ix.principali }, fonte).catch((e) => console.error('Notifiche:', e.message));
    for (const [nn, m] of mosse) {
      const r = await registra(nn, m, fonte);
      if (r.cambiato && notifica && adesso - +v.data < 6 * 36e5) await avvisa(r.op, nn, fonte).catch((e) => console.error('Notifiche:', e.message));
    }
  }
  return { nuove, aggiornate };
}

async function raggruppa(n, fonte) {
  const mie = parole(n.titolo); let scelta = null, max = 0;
  const vicine = await q(`select n.id,n.gruppo,n.titolo,n.stato,n.immagine,s.categoria as cat,n.source_id,coalesce((select array_agg(player_id) from news_players p where p.news_id=n.id and p.nel_titolo),'{}') as g,coalesce((select array_agg(team_id) from news_teams t where t.news_id=n.id and t.nel_titolo),'{}') as sq
    from news n join sources s on s.id=n.source_id where n.id<>$1 and n.pubblicata between $2 and $3 and not n.nascosta`, [n.id, new Date(+n.data - 36 * 36e5), new Date(+n.data + 36 * 36e5)]);
  for (const v of vicine) {
    let s = somiglianza(mie, parole(v.titolo));
    const comuni = v.g.filter((x) => n.giocatori.includes(x)).length, sq = v.sq.filter((x) => n.squadre.includes(x)).length;
    const contrasto = (v.g.length && n.giocatori.length && !comuni) || (v.sq.length && n.squadre.length && !sq);
    if (contrasto) continue;
    if (comuni && sq && n.stato && v.stato === n.stato) s += .22;
    if (v.source_id === fonte.id) s -= .15;
    if (s > max) { max = s; scelta = v; }
  }
  if (!scelta || max < .5) return q('update news set gruppo=id where id=$1', [n.id]);
  const capo = vicine.find((v) => v.id === scelta.gruppo) ?? scelta;
  const meglio = PESO[fonte.categoria] > PESO[capo.cat] || (!capo.immagine && n.immagine && PESO[fonte.categoria] >= PESO[capo.cat]);
  await q('update news set gruppo=$2 where id=$1', [n.id, scelta.gruppo]);
  if (meglio) await q('update news set gruppo=$2 where gruppo=$1', [scelta.gruppo, n.id]);
}

/** Giro completo: ogni fonte è indipendente, se una non risponde le altre proseguono. */
export function aggiorna({ forza = false, adesso } = {}) { return (inCorso ??= giro(forza, adesso).finally(() => { inCorso = null; })); }
export const staAggiornando = () => !!inCorso;
async function giro(forza, adesso) {
  const fonti = (await q('select * from sources where attiva and url is not null')).filter((f) => forza || !f.ultimo_controllo || Date.now() - +new Date(f.ultimo_controllo) > (f.minuti * (f.errori > 4 ? 6 : 1) - .5) * 60000);
  const coda = [...fonti], pronte = []; const tot = { fonti: fonti.length, ok: 0, nuove: 0, aggiornate: 0 };
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f; (f = coda.shift());) {
      const t = Date.now();
      try { const r = await scarica(f); pronte.push({ f, ms: Date.now() - t, r, voci: r.invariato ? [] : leggiFeed(r.corpo, { sito: f.sito }) }); if (r.corpo) r.corpo = null; }
      catch (e) { const m = e.name === 'TimeoutError' ? 'Il sito non ha risposto in tempo' : e.message === 'fetch failed' ? `Sito non raggiungibile (${e.cause?.code ?? 'rete'})` : e.message;
        await q('update sources set ultimo_controllo=now(), ultimo_errore=$2, errori=errori+1 where id=$1', [f.id, m.slice(0, 200)]); await q('insert into fetch_log (source_id,ok,ms,errore) values ($1,false,$2,$3)', [f.id, Date.now() - t, m.slice(0, 200)]); }
    }
  }));
  // Prima i comunicati dei club, così se più fonti danno la stessa notizia guida quella ufficiale. L'elaborazione è in ordine, una fonte alla volta.
  // Le notizie si leggono in ordine di tempo, mescolando le fonti: così ogni trattativa ha la sua storia completa.
  pronte.sort((a, b) => PESO[b.f.categoria] - PESO[a.f.categoria]); const limite = Date.now() - 45 * 864e5;
  for (const x of pronte) x.e = { nuove: 0, aggiornate: 0 };
  for (const { x, v } of pronte.flatMap((x) => x.voci.filter((v) => +v.data > limite).map((v) => ({ x, v }))).sort((a, b) => a.v.data - b.v.data)) {
    if (x.guasto) continue; try { const e = await elabora(x.f, [v], { adesso }); x.e.nuove += e.nuove; x.e.aggiornate += e.aggiornate; } catch (e) { x.guasto = e; }
  }
  for (const { f, ms, r, e, guasto } of pronte) {
    try {
      if (guasto) throw guasto; tot.ok++; tot.nuove += e.nuove; tot.aggiornate += e.aggiornate;
      await q('update sources set ultimo_controllo=now(), ultimo_successo=now(), ultimo_errore=null, errori=0, etag=$2, modificato=$3 where id=$1', [f.id, r.etag ?? f.etag, r.modificato ?? f.modificato]);
      await q('insert into fetch_log (source_id,ok,nuove,aggiornate,ms) values ($1,true,$2,$3,$4)', [f.id, e.nuove, e.aggiornate, ms]);
    } catch (e) { console.error('Elaborazione', f.id, e); await q('update sources set ultimo_controllo=now(), ultimo_errore=$2, errori=errori+1 where id=$1', [f.id, 'Errore interno: ' + e.message.slice(0, 160)]); await q('insert into fetch_log (source_id,ok,ms,errore) values ($1,false,$2,$3)', [f.id, ms, e.message.slice(0, 200)]); }
  }
  if (tot.ok) await impostazione('ultimo_aggiornamento', new Date().toISOString());
  await q(`delete from fetch_log where quando < now() - interval '14 days'`);
  return tot;
}
