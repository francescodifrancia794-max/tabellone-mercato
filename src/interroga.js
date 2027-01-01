// Tutte le letture per l'interfaccia. Ogni filtro passa come parametro, mai concatenato nel testo SQL.
import { q, uno, impostazione } from './db.js';
import { piano } from './motore/testo.js';
import { partenze, sessione } from './motore/partenza.js';

const SQ = (col) => `(select json_build_object('id',t.id,'nome',t.nome,'colori',t.colori,'motivo',t.motivo,'logo',t.logo,'principale',t.principale) from teams t where t.id=${col})`;
const OPERAZIONE = `o.id,o.player_id,o.giocatore,o.tipo,o.stato,o.affidabilita,o.creata,o.aggiornata,o.sessione,o.da_nome,o.a_nome,o.automatica,${SQ('o.da_team')} as da,${SQ('o.a_team')} as a,
  p.foto,p.foto_fonte,p.ruolo,p.nato,p.nazionalita,tr.costo,tr.contratto,tr.annuncio,tr.link_ufficiale,l.formula,l.fine as prestito_fine,l.rientrato,
  n.titolo as notizia,n.url as notizia_url,n.sommario as notizia_sommario,n.immagine as notizia_foto,s.nome as fonte,
  (select count(distinct s2.nome)::int from transaction_news x join news n2 on n2.id=x.news_id join sources s2 on s2.id=n2.source_id where x.transaction_id=o.id) as fonti`;
const DA_OPERAZIONI = `from transactions o left join players p on p.id=o.player_id left join transfers tr on tr.transaction_id=o.id left join loans l on l.transaction_id=o.id left join news n on n.id=o.news_id left join sources s on s.id=n.source_id`;
const NOTIZIA = `n.id,n.titolo,n.sommario,n.url,n.immagine,n.pubblicata,n.raccolta,n.mercato,n.stato,n.tipo,n.formula,n.categoria,n.affidabilita,n.letture,n.breaking,s.nome as fonte,s.categoria as fonte_tipo,s.tipo as fonte_canale,s.lingua,
  coalesce((select json_agg(${SQ('nt.team_id')} order by nt.nel_titolo desc) from news_teams nt where nt.news_id=n.id and nt.nel_titolo),'[]') as squadre,
  coalesce((select json_agg(json_build_object('id',pl.id,'nome',pl.nome)) from news_players np join players pl on pl.id=np.player_id where np.news_id=n.id and np.nel_titolo),'[]') as giocatori,
  (select json_build_object('id',o.id,'giocatore',o.giocatore,'player_id',o.player_id,'stato',o.stato,'tipo',o.tipo,'da',${SQ('o.da_team')},'a',${SQ('o.a_team')},'da_nome',o.da_nome,'a_nome',o.a_nome) from transaction_news x join transactions o on o.id=x.transaction_id where x.news_id=n.id and not o.nascosta order by o.aggiornata desc limit 1) as operazione,
  (select count(distinct s2.nome)::int from news g join sources s2 on s2.id=g.source_id where g.gruppo=n.gruppo and s2.nome<>s.nome and not g.nascosta) as altre_fonti`;
const DA_NOTIZIE = 'from news n join sources s on s.id=n.source_id';
const STATI = ['ufficiale', 'avanzata', 'corso', 'rumor', 'sfumata'], TIPI = ['acquisto', 'prestito', 'rinnovo', 'svincolo', 'allenatore'];
const giorno = (v) => (/^\d{4}-\d\d-\d\d$/.test(v ?? '') && !Number.isNaN(+new Date(v)) ? v : null);

function filtri() { const cond = [], par = []; return { cond, par, con(sql, v) { par.push(v); cond.push(sql.replaceAll('?', `$${par.length}`)); return this; }, dove: () => (cond.length ? 'where ' + cond.join(' and ') : '') }; }
const spezza = (v, ammessi) => String(v ?? '').split(',').filter((x) => ammessi.includes(x));
const cerca = (v) => `%${piano(v).replace(/[%_\\]/g, '')}%`;

export async function notizie(f = {}, limite = 24) {
  const w = filtri(); w.cond.push('not n.nascosta'); if (!f.fonte) w.cond.push('n.gruppo=n.id');
  const stati = spezza(f.stato === 'trattativa' ? 'avanzata,corso' : f.stato, STATI), tipi = spezza(f.tipo, TIPI);
  if (stati.length) w.con('n.stato = any(?)', stati); if (tipi.length) w.con('n.tipo = any(?)', tipi);
  if (f.mercato === '1') w.cond.push('n.mercato'); if (f.cat) w.con('n.categoria=?', f.cat); if (f.internazionale === '1') w.cond.push(`exists(select 1 from news_teams x join teams t on t.id=x.team_id where x.news_id=n.id and t.campionato not in ('Serie A','Serie B'))`);
  if (f.campionato) w.con('exists(select 1 from news_teams x join teams t on t.id=x.team_id where x.news_id=n.id and x.nel_titolo and t.campionato=?)', f.campionato);
  if (f.squadra) w.con('exists(select 1 from news_teams x where x.news_id=n.id and x.team_id=? and x.nel_titolo)', f.squadra);
  if (f.squadre?.length) w.con('exists(select 1 from news_teams x where x.news_id=n.id and x.team_id = any(?) and x.nel_titolo)', f.squadre);
  if (f.giocatore) w.con('exists(select 1 from news_players x where x.news_id=n.id and x.player_id=?)', f.giocatore);
  if (f.fonte) w.con('s.nome=?', f.fonte); if (f.ufficiali === '1') w.cond.push(`s.categoria in ('club','competizione')`);
  if (giorno(f.dal)) w.con('n.pubblicata >= ?::date', f.dal); if (giorno(f.al)) w.con(`n.pubblicata < ?::date + interval '1 day'`, f.al);
  // Acquisti e cessioni hanno senso rispetto a una squadra: serve l'operazione collegata.
  if (['entrata', 'uscita'].includes(f.direzione) && f.squadra) w.con(`exists(select 1 from transaction_news x join transactions o on o.id=x.transaction_id where x.news_id=n.id and o.${f.direzione === 'entrata' ? 'a_team' : 'da_team'}=? and o.tipo<>'rinnovo')`, f.squadra);
  else if (['entrata', 'uscita'].includes(f.direzione)) w.cond.push(`exists(select 1 from transaction_news x join transactions o on o.id=x.transaction_id join teams t on t.id=o.${f.direzione === 'entrata' ? 'a_team' : 'da_team'} where x.news_id=n.id and t.principale and o.tipo<>'rinnovo')`);
  if (f.q) w.con(`n.ricerca like ?`, cerca(f.q));
  const [pd, pid] = String(f.prima ?? '').split('_'); if (pid && !Number.isNaN(+new Date(pd)) && /^\d+$/.test(pid)) { w.par.push(pd, pid); w.cond.push(`(n.pubblicata,n.id) < ($${w.par.length - 1}::timestamptz,$${w.par.length}::bigint)`); }
  const righe = await q(`select ${NOTIZIA} ${DA_NOTIZIE} ${w.dove()} order by n.pubblicata desc,n.id desc limit ${limite + 1}`, w.par);
  const altre = righe.length > limite; if (altre) righe.pop(); const u = righe.at(-1);
  return { righe, prossima: altre ? `${new Date(u.pubblicata).toISOString()}_${u.id}` : null };
}

export async function operazioni(f = {}, limite = 24) {
  const w = filtri(); w.cond.push('not o.nascosta');
  const stati = spezza(f.stato === 'trattativa' ? 'avanzata,corso' : f.stato, STATI), tipi = spezza(f.tipo, TIPI);
  if (stati.length) w.con('o.stato = any(?)', stati); if (tipi.length) w.con('o.tipo = any(?)', tipi);
  if (f.sessione === 'attuale') w.cond.push('o.sessione is null'); else if (f.sessione) w.con('o.sessione=?', f.sessione);
  if (f.campionato) w.con('exists(select 1 from teams t where t.id in (o.da_team,o.a_team) and t.campionato=?)', f.campionato);
  if (f.internazionale === '1') w.cond.push(`exists(select 1 from teams t where t.id in (o.da_team,o.a_team) and t.campionato not in ('Serie A','Serie B'))`);
  if (f.squadra) w.con(f.direzione === 'entrata' ? 'o.a_team=?' : f.direzione === 'uscita' ? 'o.da_team=?' : '? in (o.da_team,o.a_team)', f.squadra);
  if (['entrata', 'uscita'].includes(f.direzione)) { w.cond.push(`o.tipo<>'rinnovo'`); if (!f.squadra) w.cond.push(`exists(select 1 from teams t where t.id=o.${f.direzione === 'entrata' ? 'a_team' : 'da_team'} and t.principale)`); }
  if (f.squadre?.length) w.con('(o.da_team = any(?) or o.a_team = any(?))', f.squadre);
  if (f.giocatore) w.con('o.player_id=?', f.giocatore); if (f.fonte) w.con('exists(select 1 from transaction_news x join news m on m.id=x.news_id join sources z on z.id=m.source_id where x.transaction_id=o.id and z.nome=?)', f.fonte);
  if (giorno(f.dal)) w.con('o.aggiornata >= ?::date', f.dal); if (giorno(f.al)) w.con(`o.aggiornata < ?::date + interval '1 day'`, f.al);
  if (f.q) w.con(`o.ricerca like ?`, cerca(f.q));
  if (f.vista === 'rientrati') w.cond.push('l.rientrato'); if (f.formula) w.con('l.formula=?', f.formula); if (f.vista === 'precisare') w.cond.push('l.formula is null');
  const salta = Math.max(0, Math.min(5000, parseInt(f.salta) || 0));
  const righe = await q(`select ${OPERAZIONE} ${DA_OPERAZIONI} ${w.dove()} order by o.aggiornata desc,o.id desc limit ${limite + 1} offset ${salta}`, w.par);
  const altre = righe.length > limite; if (altre) righe.pop(); return { righe, prossima: altre ? salta + limite : null };
}
export async function operazione(id) {
  const o = await uno(`select ${OPERAZIONE} ${DA_OPERAZIONI} where o.id=$1 and not o.nascosta`, [id]); if (!o) return null;
  o.storico = await q(`select h.quando,h.stato_prima,h.stato_dopo,h.nota,h.autore,n.titolo,n.url,s.nome as fonte from transaction_history h left join news n on n.id=h.news_id left join sources s on s.id=h.source_id where h.transaction_id=$1 order by h.quando,h.id`, [id]);
  o.notizie = await q(`select ${NOTIZIA} ${DA_NOTIZIE} join transaction_news y on y.news_id=n.id where y.transaction_id=$1 and not n.nascosta order by n.pubblicata desc limit 40`, [id]);
  o.altre = o.player_id ? (await operazioni({ giocatore: o.player_id }, 8)).righe.filter((x) => x.id !== o.id) : []; return o;
}
export async function notizia(id) {
  const n = await uno(`select ${NOTIZIA},n.gruppo,n.corretta ${DA_NOTIZIE} where n.id=$1 and not n.nascosta`, [id]); if (!n) return null;
  n.altre = await q(`select n.id,n.titolo,n.url,n.pubblicata,s.nome as fonte ${DA_NOTIZIE} where n.gruppo=$1 and n.id<>$2 and not n.nascosta order by n.pubblicata`, [n.gruppo, id]);
  n.modifiche = await q('select quando,campo,prima,dopo,autore from news_updates where news_id=$1 order by quando', [id]);
  n.correlate = n.squadre.length ? (await notizie({ squadra: n.squadre[0].id }, 7)).righe.filter((x) => x.id !== n.id).slice(0, 6) : []; return n;
}
const ROSA = `p.id,p.nome,p.numero,p.ruolo,p.nazionalita,p.nato,p.foto,p.capitano,p.in_prestito,p.prestito_fine,p.contratto_fino,p.squadra_nome,${SQ('p.team_id')} as squadra,coalesce((select nome from teams t where t.id=p.prestito_da),p.prestito_da) as prestito_da`;
export const squadre = () => q(`select id,nome,campionato,colori,motivo,logo,allenatore,(select count(*)::int from players p where p.team_id=t.id) as giocatori,(select count(*)::int from news_teams x join news n on n.id=x.news_id where x.team_id=t.id and x.nel_titolo and n.pubblicata > now() - interval '7 days') as notizie from teams t where principale order by nome`);
export async function squadra(id) {
  const t = await uno('select id,nome,campionato,colori,motivo,logo,allenatore,rosa_aggiornata,principale from teams where id=$1', [id]); if (!t) return null;
  const [rosa, fuori, arrivi, partenze, voci, news, ufficiali, fonti] = await Promise.all([
    q(`select ${ROSA} from players p where p.team_id=$1 order by case p.ruolo when 'Portiere' then 1 when 'Difensore' then 2 when 'Centrocampista' then 3 when 'Attaccante' then 4 else 5 end, nullif(regexp_replace(coalesce(p.numero,''),'\\D','','g'),'')::int nulls last, p.nome`, [id]),
    q(`select ${ROSA} from players p where p.prestito_da=$1 and p.in_prestito and p.team_id is distinct from $1 order by p.nome`, [id]),
    operazioni({ squadra: id, direzione: 'entrata', stato: 'ufficiale' }, 14), operazioni({ squadra: id, direzione: 'uscita', stato: 'ufficiale' }, 14),
    operazioni({ squadra: id, stato: 'avanzata,corso,rumor,sfumata', sessione: 'attuale' }, 20), notizie({ squadra: id }, 12), notizie({ squadra: id, ufficiali: '1' }, 8), q(`select nome,url,sito,tipo from sources where team_id=$1 and attiva`, [id])]);
  return { ...t, rosa, prestiti_uscita: fuori, prestiti_entrata: rosa.filter((p) => p.in_prestito), arrivi: arrivi.righe, partenze: partenze.righe, voci: voci.righe, notizie: news.righe, ufficiali: ufficiali.righe, canali: fonti };
}
export async function giocatore(id) {
  const p = await uno(`select p.*,${SQ('p.team_id')} as squadra,coalesce((select nome from teams t where t.id=p.prestito_da),p.prestito_da) as prestito_da_nome from players p where p.id=$1`, [id]); if (!p) return null;
  const [carriera, ops, news, storia] = await Promise.all([q(`select c.squadra,c.anni,c.prestito,c.presenze,c.gol,${SQ('c.team_id')} as club from career c where c.player_id=$1 order by c.ordine desc`, [id]), operazioni({ giocatore: id }, 30), notizie({ giocatore: id }, 12),
    q(`select h.quando,h.stato_dopo,h.nota,h.autore,o.id as operazione,o.tipo,o.da_nome,o.a_nome,${SQ('o.da_team')} as da,${SQ('o.a_team')} as a,coalesce(n.titolo,'') as titolo,coalesce(n.url,tr.link_ufficiale) as url,s.nome as fonte,tr.costo from transaction_history h join transactions o on o.id=h.transaction_id left join transfers tr on tr.transaction_id=o.id left join news n on n.id=h.news_id left join sources s on s.id=h.source_id where o.player_id=$1 and not o.nascosta order by h.quando desc,h.id desc limit 60`, [id])]);
  for (const k of ['nome_ricerca', 'bloccato', 'api_id', 'cognome']) delete p[k];
  const interessate = new Map(); for (const o of ops.righe) if (!o.sessione && ['rumor', 'corso', 'avanzata'].includes(o.stato) && o.a && o.tipo !== 'rinnovo') interessate.set(o.a.id, { ...o.a, stato: o.stato, operazione: o.id });
  const partenza = p.squadra && (await uno('select campionato from teams where id=$1', [p.squadra.id])).campionato === 'Serie A' ? { ...(await partenze([id]))[0].partenza, sessione: sessione() } : null;
  return { ...p, partenza, carriera, operazioni: ops.righe, notizie: news.righe, linea: storia, interessate: [...interessate.values()] };
}
/** Tutte le rose seguite, leggere: servono per sfogliare i giocatori e per scegliere la squadra del fantacalcio. */
export async function rose() {
  const [t, g] = await Promise.all([q('select id,nome,campionato,colori,motivo,logo from teams where principale order by nome'), q(`select p.id,p.nome,p.ruolo,p.numero,p.foto,p.foto_fonte,p.in_prestito,p.nazionalita,p.nato,p.team_id from players p join teams t on t.id=p.team_id where t.principale order by nullif(regexp_replace(coalesce(p.numero,''),'\\D','','g'),'')::int nulls last,p.nome`)]);
  const per = new Map(t.map((x) => [x.id, []])); for (const { team_id, ...p } of g) per.get(team_id).push(p); return t.map((x) => ({ ...x, giocatori: per.get(x.id) }));
}
export async function fanta(utente) {
  const r = await q('select player_id,team_id from fanta where user_id=$1', [utente]); const scelte = Object.fromEntries(r.map((x) => [x.player_id, x.team_id]));
  return { sessione: sessione(), giocatori: (await partenze(Object.keys(scelte), scelte)).sort((a, b) => (b.partenza.perc ?? 101) - (a.partenza.perc ?? 101) || a.nome.localeCompare(b.nome, 'it')) };
}
const inScadenza = () => q(`select ${ROSA} from players p where p.in_prestito and p.prestito_fine is not null and p.prestito_fine >= current_date order by p.prestito_fine,p.nome limit 400`);
export async function prestiti(f) {
  if (f.vista === 'scadenza') { const r = await inScadenza(); return { persone: r.filter((p) => !f.squadra || p.squadra?.id === f.squadra), prossima: null }; }
  const mappa = { diritto: 'diritto', obbligo: 'obbligo', secco: 'secco', controriscatto: 'controriscatto' };
  return operazioni({ ...f, tipo: 'prestito', stato: f.vista === 'voci' ? 'avanzata,corso,rumor' : 'ufficiale', formula: mappa[f.vista] });
}
export async function trova(testo) {
  const t = piano(testo).trim().slice(0, 60); if (t.length < 2) return { giocatori: [], squadre: [], allenatori: [], operazioni: [], notizie: [] };
  const a = `%${t.replace(/[%_\\]/g, '')}%`, inizio = `${t.replace(/[%_\\]/g, '')}%`;
  const [g, sq, op, n] = await Promise.all([
    q(`select ${ROSA} from players p where p.nome_ricerca like $1 order by (p.nome_ricerca like $2 or p.nome_ricerca like '% '||$2) desc, (p.team_id is not null) desc, p.nome limit 7`, [a, inizio]),
    q('select id,nome,campionato,colori,motivo,logo,allenatore,alias from teams where principale order by nome'), operazioni({ q: t }, 5), notizie({ q: t }, 6)]);
  return { giocatori: g, squadre: sq.filter((s) => [s.nome, ...s.alias].some((x) => piano(x).startsWith(t) || piano(x).includes(' ' + t))).slice(0, 5), allenatori: sq.filter((s) => s.allenatore && piano(s.allenatore).includes(t)).slice(0, 4), operazioni: op.righe, notizie: n.righe };
}
export const bombe = (limite = 6) => q(`select ${OPERAZIONE} ${DA_OPERAZIONI} where not o.nascosta and o.sessione is null and o.tipo in ('acquisto','prestito') and o.stato in ('ufficiale','avanzata','corso') and o.aggiornata > now() - interval '14 days' and exists(select 1 from teams t where t.id in (o.da_team,o.a_team) and t.principale) and (select count(distinct s2.nome) from transaction_news x join news n2 on n2.id=x.news_id join sources s2 on s2.id=n2.source_id where x.transaction_id=o.id) >= 2 order by fonti desc,o.aggiornata desc limit ${limite}`);
export const piuLette = (limite = 10) => q(`select ${NOTIZIA} ${DA_NOTIZIE} where not n.nascosta and n.letture > 0 and n.pubblicata > now() - interval '7 days' order by n.letture desc,n.pubblicata desc limit ${limite}`);
export async function classifiche() {
  const recenti = `o.sessione is null and not o.nascosta and o.stato<>'sfumata' and o.aggiornata > now() - interval '30 days'`;
  const [lette, b, attive, richiesti, contratti, svincolati, all, newsAll] = await Promise.all([piuLette(), bombe(10),
    q(`select t.id,t.nome,t.colori,t.motivo,t.logo,count(distinct o.id)::int as operazioni,count(distinct o.id) filter (where o.stato='ufficiale')::int as ufficiali from teams t join transactions o on t.id in (o.da_team,o.a_team) where t.principale and ${recenti} group by t.id order by operazioni desc,ufficiali desc,t.nome limit 12`),
    q(`select p.id,p.nome,p.foto,${SQ('p.team_id')} as squadra,count(distinct o.a_team)::int as interessate,(select count(*)::int from news_players x join news n on n.id=x.news_id where x.player_id=p.id and n.mercato and n.pubblicata > now() - interval '30 days') as notizie from players p join transactions o on o.player_id=p.id where ${recenti} and o.stato<>'ufficiale' and o.tipo in ('acquisto','prestito') group by p.id order by interessate desc,notizie desc,p.nome limit 12`),
    q(`select ${ROSA},p.contratto_fonte from players p where p.contratto_fino is not null and p.team_id is not null order by p.contratto_fino,p.nome limit 60`),
    q(`select distinct on (o.giocatore) ${OPERAZIONE} ${DA_OPERAZIONI} where not o.nascosta and (o.tipo='svincolo' or o.a_nome='Svincolato') and o.stato='ufficiale' and not exists(select 1 from transactions z where z.giocatore=o.giocatore and z.creata > o.creata and z.stato='ufficiale') and p.team_id is null order by o.giocatore,o.aggiornata desc limit 40`),
    q(`select id,nome,campionato,colori,motivo,logo,allenatore from teams where principale and allenatore is not null order by campionato,nome`), notizie({ cat: 'allenatori' }, 10)]);
  return { lette, bombe: b, attive, richiesti, contratti, svincolati, allenatori: all, notizie_allenatori: newsAll.righe };
}
export async function home(utente) {
  const preferite = utente ? (await q(`select rif from favorites where user_id=$1 and tipo='team'`, [utente.id])).map((r) => r.rif) : [];
  const [ult, mercato, uff, rumor, tratt, serieA, estero, b, lette, mie] = await Promise.all([
    q(`select ${NOTIZIA} ${DA_NOTIZIE} where not n.nascosta and n.gruppo=n.id and n.breaking and n.pubblicata > now() - interval '24 hours' order by (select count(*) from news g where g.gruppo=n.gruppo) desc,n.pubblicata desc limit 5`),
    notizie({ mercato: '1' }, 8), operazioni({ stato: 'ufficiale', sessione: 'attuale' }, 8), operazioni({ stato: 'rumor', sessione: 'attuale' }, 8), operazioni({ stato: 'trattativa', sessione: 'attuale' }, 8), notizie({ campionato: 'Serie A' }, 8), notizie({ internazionale: '1' }, 8), bombe(6), piuLette(5), preferite.length ? notizie({ squadre: preferite }, 8) : { righe: [] }]);
  // In apertura la notizia più seguita del giorno: breaking se c'è, altrimenti quella ripresa da più fonti.
  const apertura = ult[0] ?? (await uno(`select ${NOTIZIA} ${DA_NOTIZIE} where not n.nascosta and n.gruppo=n.id and n.immagine is not null and n.pubblicata > now() - interval '36 hours' order by (select count(distinct source_id) from news g where g.gruppo=n.gruppo) desc,n.mercato desc,n.pubblicata desc limit 1`));
  return { apertura, breaking: ult.slice(1), mercato: mercato.righe, ufficiali: uff.righe, rumor: rumor.righe, trattative: tratt.righe, serieA: serieA.righe, estero: estero.righe, bombe: b, lette, mie: mie.righe, preferite };
}
export async function filtriDisponibili() {
  return { fonti: (await q(`select distinct nome from sources where attiva or exists(select 1 from news n where n.source_id=sources.id) order by nome`)).map((r) => r.nome), campionati: ['Serie A', 'Serie B', 'Premier League', 'Liga', 'Bundesliga', 'Ligue 1'],
    sessioni: (await q(`select sessione,count(*)::int as n,max(creata) as m from transactions where sessione is not null group by sessione order by m desc`)).map((r) => ({ nome: r.sessione, n: r.n })), rose: await impostazione('rose_data') };
}
