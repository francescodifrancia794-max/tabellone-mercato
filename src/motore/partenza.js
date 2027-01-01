// Stima di quanto è probabile che un giocatore di Serie A lasci la sua squadra nella sessione di mercato in corso (o nella prossima).
// È una regola dichiarata, non una previsione certa: parte da un valore di base e sale solo per fatti presenti nel database, ognuno con la sua fonte.
import { q } from '../db.js';

const GIORNO = 864e5;
export const PESI = { base: { gennaio: 5, estate: 12 }, avanzata: 85, corso: 50, rumor: 22, voce: 8 };
/** Quota delle partenze dalla Serie A dirette fuori dalla Serie A: 130 su 158 a gennaio 2026, dall'archivio. */
const FUORI = .82;
const NOMI = { avanzata: 'Trattativa avanzata', corso: 'Trattativa in corso', rumor: 'Rumor' };

/** Da settembre al 3 febbraio si guarda al mercato di gennaio, poi a quello estivo. */
export function sessione(d = new Date()) {
  const m = d.getUTCMonth(), g = d.getUTCDate();
  return m >= 8 || m === 0 || (m === 1 && g <= 3) ? 'gennaio' : 'estate';
}
const insieme = (l) => 1 - l.reduce((r, p) => r * (1 - p), 1);
const tondo = (p) => { const n = p * 100; return n < 10 ? Math.max(1, Math.round(n)) : Math.min(95, Math.round(n / 5) * 5); };

/** p: giocatore con squadra attuale; ops: operazioni che lo riguardano (dalla più recente); voci: notizie di mercato senza destinazione. */
export function stima(p, ops = [], voci = [], adesso = new Date()) {
  const s = sessione(adesso), sq = p.squadra, vecchia = p.squadra_scelta, giorni = (d) => (adesso - new Date(d)) / GIORNO;
  const meta = (o) => o.a?.nome ?? o.a_nome;
  // Conta solo l'ultimo movimento ufficiale: chi è partito e poi tornato è ancora in rosa. Quelli d'archivio sono già dentro le rose.
  const ultimo = ops.find((o) => o.stato === 'ufficiale' && ['acquisto', 'prestito', 'svincolo'].includes(o.tipo));
  const partenza = ultimo && giorni(ultimo.aggiornata) < (ultimo.sessione && sq ? 45 : 120) && (!sq || (ultimo.da?.id === sq.id && ultimo.a?.id !== sq.id)) ? ultimo : null;
  if (partenza) return { stato: 'partito', perc: 100, fuori: partenza.a?.campionato === 'Serie A' ? 0 : 100, motivi: [{ testo: meta(partenza) ? `Ufficiale: va al club ${meta(partenza)}` : 'Ufficiale: lascia la squadra', fonte: partenza.fonte, operazione: partenza.id, peso: 'ufficiale' }] };
  if (sq && sq.campionato !== 'Serie A') return { stato: 'partito', perc: 100, fuori: 100, motivi: [{ testo: `Ora risulta nella rosa di ${sq.nome}`, fonte: 'Wikipedia', peso: 'ufficiale' }] };
  if (!sq) return { stato: 'ignoto', perc: null, fuori: null, motivi: [{ testo: `Non compare più nella rosa${vecchia ? ' di ' + vecchia.nome : ''}, ma nessuna fonte annuncia dove è andato`, fonte: 'Wikipedia', peso: 'nota' }] };

  const motivi = []; let base = PESI.base[s] / 100, freno = 1;
  if (vecchia && vecchia.id !== sq.id) motivi.push({ testo: `Ha cambiato squadra: ora è al club ${sq.nome}`, fonte: 'Wikipedia', peso: 'nota' });
  const arrivo = ops.find((o) => o.stato === 'ufficiale' && o.tipo !== 'rinnovo' && o.a?.id === sq.id && o.da?.id !== sq.id && giorni(o.aggiornata) < 60);
  if (arrivo) { base = .02; motivi.push({ testo: 'È appena arrivato', fonte: arrivo.fonte, operazione: arrivo.id, peso: 'resta' }); }
  const rinnovo = ops.find((o) => o.tipo === 'rinnovo' && o.stato === 'ufficiale' && o.a?.id === sq.id && giorni(o.aggiornata) < 180);
  if (rinnovo) { base *= .4; freno = .6; motivi.push({ testo: 'Ha rinnovato da poco', fonte: rinnovo.fonte, operazione: rinnovo.id, peso: 'resta' }); }

  const anno = adesso.getUTCFullYear(), fineEstate = `${anno}-08-31`;
  if (!arrivo && p.in_prestito) {
    const da = p.prestito_da ? ` dal club ${p.prestito_da}` : '';
    if (p.formula === 'obbligo') motivi.push({ testo: `In prestito${da}, con obbligo di riscatto`, peso: 'resta' });
    else if (s === 'estate' && p.prestito_fine && p.prestito_fine <= fineEstate) { base = Math.max(base, .55); motivi.push({ testo: `Prestito${da} in scadenza in estate`, fonte: 'Wikipedia', peso: 'sale' }); }
    else { base += .04; motivi.push({ testo: `È in prestito${da}`, fonte: 'Wikipedia', peso: 'sale' }); }
  }
  if (!rinnovo && p.contratto_fino && p.contratto_fino <= `${s === 'gennaio' && adesso.getUTCMonth() >= 8 ? anno + 1 : anno}-08-31`) {
    if (s === 'estate') base = Math.max(base, .5); else base += .08;
    motivi.push({ testo: 'Contratto in scadenza a giugno', fonte: p.contratto_fonte, peso: 'sale' });
  }

  const tutte = [base], fuori = [base * FUORI];
  for (const o of ops) {
    const g = giorni(o.aggiornata);
    if (o.sessione || !['acquisto', 'prestito'].includes(o.tipo) || o.a?.id === sq.id || g > 90 || (arrivo && new Date(o.aggiornata) < new Date(arrivo.aggiornata))) continue;
    if (o.stato === 'sfumata') { if (g < 30) motivi.push({ testo: `Sfumata la pista ${meta(o) ?? 'di mercato'}`, fonte: o.fonte, operazione: o.id, peso: 'resta' }); continue; }
    if (!PESI[o.stato]) continue;
    // Più testate diverse ne parlano, più la voce pesa; più passa il tempo senza novità, meno pesa.
    const fonti = Math.min(4, o.fonti || 1), eta = Math.max(0, g - (o.stato === 'avanzata' ? 7 : 3));
    const peso = (1 - (1 - PESI[o.stato] / 100) * .92 ** (fonti - 1)) * .5 ** (eta / 14) * freno;
    tutte.push(peso); fuori.push(o.a?.campionato === 'Serie A' ? 0 : peso);
    motivi.push({ testo: `${NOMI[o.stato]}${meta(o) ? `: ${meta(o)}` : ''}`, fonte: o.fonte + (fonti > 1 ? ` e ${fonti === 2 ? 'un’altra fonte' : `altre ${o.fonti - 1} fonti`}` : ''), quando: o.aggiornata, operazione: o.id, peso: o.stato });
  }
  const sparse = voci.filter((v) => giorni(v.pubblicata) < 10 && !(arrivo && new Date(v.pubblicata) < new Date(arrivo.aggiornata))).slice(0, 3);
  for (const v of sparse) { const x = PESI.voce / 100 * freno; tutte.push(x); fuori.push(v.in_serie_a ? 0 : x * FUORI); motivi.push({ testo: v.titolo, fonte: v.fonte, quando: v.pubblicata, notizia: v.id, peso: 'rumor' }); }
  if (!motivi.length) motivi.push({ testo: 'Nessuna voce di mercato nelle fonti lette', peso: 'resta' });
  const perc = tondo(insieme(tutte)); return { stato: 'stima', perc, fuori: Math.min(perc, tondo(insieme(fuori))), motivi };
}

const SQ = (c) => `(select json_build_object('id',t.id,'nome',t.nome,'campionato',t.campionato,'colori',t.colori,'motivo',t.motivo,'logo',t.logo) from teams t where t.id=${c})`;
/** Stime per un gruppo di giocatori, con poche letture del database. scelte: id → squadra al momento della scelta. */
export async function partenze(ids, scelte = {}, adesso = new Date()) {
  if (!ids.length) return [];
  const [gioc, ops, voci, squadre] = await Promise.all([
    q(`select p.id,p.nome,p.ruolo,p.foto,p.foto_fonte,p.in_prestito,to_char(p.prestito_fine,'YYYY-MM-DD') as prestito_fine,to_char(p.contratto_fino,'YYYY-MM-DD') as contratto_fino,p.contratto_fonte,coalesce((select nome from teams t where t.id=p.prestito_da),p.prestito_da) as prestito_da,${SQ('p.team_id')} as squadra,
      (select l.formula from transactions o join loans l on l.transaction_id=o.id where o.player_id=p.id and o.a_team=p.team_id and o.stato='ufficiale' and not o.nascosta and l.formula is not null order by o.aggiornata desc limit 1) as formula from players p where p.id = any($1)`, [ids]),
    q(`select o.id,o.player_id,o.tipo,o.stato,o.aggiornata,o.sessione,o.da_nome,o.a_nome,${SQ('o.da_team')} as da,${SQ('o.a_team')} as a,coalesce(s.nome,'Archivio trasferimenti') as fonte,
      (select count(distinct s2.nome)::int from transaction_news x join news n2 on n2.id=x.news_id join sources s2 on s2.id=n2.source_id where x.transaction_id=o.id and not n2.nascosta) as fonti
      from transactions o left join news n on n.id=o.news_id left join sources s on s.id=n.source_id where o.player_id = any($1) and not o.nascosta and o.aggiornata > $2 order by o.aggiornata desc`, [ids, new Date(+adesso - 200 * GIORNO)]),
    q(`select distinct on (np.player_id,coalesce(n.gruppo,n.id)) np.player_id,n.id,n.titolo,n.pubblicata,s.nome as fonte,exists (select 1 from news_teams nt join teams t on t.id=nt.team_id where nt.news_id=n.id and nt.nel_titolo and t.campionato='Serie A' and t.id is distinct from (select team_id from players where id=np.player_id)) as in_serie_a from news_players np join news n on n.id=np.news_id join sources s on s.id=n.source_id
      where np.player_id = any($1) and np.nel_titolo and not n.nascosta and n.mercato and n.stato in ('rumor','corso','avanzata') and n.tipo in ('acquisto','prestito') and n.pubblicata > $2 and not exists (select 1 from transaction_news x join transactions o on o.id=x.transaction_id where x.news_id=n.id and o.player_id=np.player_id)
      order by np.player_id,coalesce(n.gruppo,n.id),n.pubblicata desc`, [ids, new Date(+adesso - 10 * GIORNO)]),
    q('select id,nome from teams where id = any($1)', [Object.values(scelte).filter(Boolean)])]);
  const nome = new Map(squadre.map((t) => [t.id, t]));
  return gioc.map((p) => { const mia = (x) => x.player_id === p.id; const { in_prestito, prestito_fine, contratto_fino, contratto_fonte, prestito_da, formula, ...resto } = p;
    return { ...resto, partenza: stima({ ...p, squadra_scelta: nome.get(scelte[p.id]) }, ops.filter(mia), voci.filter(mia).sort((a, b) => new Date(b.pubblicata) - new Date(a.pubblicata)), adesso) }; });
}
