// Da una notizia classificata a un'operazione (giocatore, da, a) con storico degli stati. Nessun salto: ogni stato ha una notizia che lo prova.
import { q, uno } from '../db.js';
import { piano } from './testo.js';
import { nomeNuovo } from './riconosci.js';
export const GRADO = { sfumata: 0, rumor: 1, corso: 2, avanzata: 3, ufficiale: 4 };
export const livello = (stato, categoriaFonte) => stato === 'ufficiale' ? (['club', 'competizione'].includes(categoriaFonte) ? 'verificato' : 'confermato') : stato === 'sfumata' ? 'sfumato' : stato === 'rumor' ? 'rumor' : stato ? 'trattativa' : 'notizia';

/** "A un passo dal Valencia" indica dove si va, non da dove si parte. Si applica al testo piano che precede il nome del club. */
const A_UN_PASSO = /\b(?:ad? un (?:passo|soffio)|vicinissim[oa]) (?:dal|dalla|dallo|dall'|al|alla|allo|all')\s*$/;

/** Ricava {giocatore, da, a} dal titolo. Restituisce null se il quadro non è chiaro. Funzione pura. */
export function ricavaMossa({ titolo, tipo, stato, squadre, giocatori, squadraFonte = null, ix, nomiSquadre }) {
  const g = giocatori.length === 1 ? giocatori[0] : null;
  if (giocatori.length > 1) return null; // se ne occupa chi chiama, frase per frase
  const nuovo = g ? null : nomeNuovo(titolo, ix);
  if (!g && !nuovo) return null;
  const nome = g ? g.g.nome : nuovo, attuali = g ? [g.g.team_id, g.g.prestito_da].filter(Boolean) : [];
  const ids = [...new Set(squadre.map((s) => s.id))];
  const t = piano(titolo); const base = { player_id: g?.g.id ?? null, giocatore: nome, daNome: null, aNome: null };
  if (tipo === 'rinnovo') { const sq = squadraFonte ?? (ids.find((i) => attuali.includes(i)) ?? (g ? g.g.team_id : ids.length === 1 ? ids[0] : null)); return sq ? { ...base, da: sq, a: sq } : null; }
  const prima = (s) => t.slice(Math.max(0, s.i - 22), s.i);
  const passo = (s) => A_UN_PASSO.test(prima(s));
  const verso = squadre.filter((s) => passo(s) || /\b(al|alla|allo|all'|verso (il|la|l'|lo)|to|joins|for|dal .{0,12}al)\s*$/.test(prima(s)) && !/(contro|davanti|in casa|vicino|agente|ds|tecnico) (al|alla|all')\s*$/.test(prima(s)));
  const daqui = squadre.filter((s) => !passo(s) && /\b(dal|dalla|dallo|dall'|from|lascia (il|la|l')|saluta (il|la|l')|addio al|addio alla|addio all')\s*$/.test(prima(s))).map((s) => s.id);
  if (squadraFonte) { // comunicato del club
    const fuori = t.match(/\b(?:cedut[oa]|in prestito|a titolo (?:definitivo|temporaneo)|trasferit[oa])\s+(?:(?:in prestito|a titolo (?:definitivo|temporaneo))\s+)?(alla|allo|all'|al)\s*(.+?)(?:[.,:;!–-]\s|\s(?:a titolo|in prestito|con |fino |per |e )|[.!]?$)/);
    if (fuori) { const i = fuori.index + fuori[0].lastIndexOf(fuori[2]); const dest = squadre.find((s) => s.id !== squadraFonte)?.id ?? null; return { ...base, da: squadraFonte, a: dest, aNome: dest ? null : titolo.slice(i, i + fuori[2].length).trim().slice(0, 40) }; }
    if (/\b(ceduto|ceduta|cessione|saluta|risoluzione|grazie)\b/.test(t)) return { ...base, da: squadraFonte, a: null };
    return { ...base, da: attuali.find((x) => x !== squadraFonte) ?? ids.find((x) => x !== squadraFonte) ?? null, a: squadraFonte };
  }
  if (tipo === 'svincolo') { const sq = attuali[0] ?? ids[0]; return sq && /\b(risol|resciss|svincol|released)/.test(t) ? { ...base, da: sq, a: null } : null; }
  // La rosa può essere già aggiornata: "Lucca al Genoa" resta un arrivo anche se ormai risulta al Genoa.
  const gia = [...new Set(verso.map((s) => s.id))].filter((i) => i === g?.g.team_id);
  if (gia.length === 1 && ['ufficiale', 'avanzata'].includes(stato) && !daqui.includes(gia[0])) return { ...base, da: ids.find((i) => i !== gia[0]) ?? (g.g.prestito_da !== gia[0] ? g.g.prestito_da : null) ?? null, a: gia[0] };
  const altre = ids.filter((i) => !attuali.includes(i) && !daqui.includes(i));
  const mete = [...new Set(verso.map((s) => s.id))].filter((i) => !attuali.includes(i));
  const a = mete.length === 1 ? mete[0] : mete.length === 0 && altre.length === 1 ? altre[0] : null;
  if (!a) return null;
  // Senza la squadra attuale e senza una voce diretta ("al", "punta", "su") il legame è troppo debole per un rumor.
  if (stato === 'rumor' && !mete.length && !/\b(punta|su|per|piace|vuole|sogna|idea|obiettivo|mirino|interess\w*|sondaggio|valuta|pensa|cerca|want|wants|target|eye|linked|interested|nel mirino del\w*)\b/.test(t)) return null;
  if (!g && mete.length === 0 && stato !== 'ufficiale' && stato !== 'avanzata') return null;
  const da = daqui.find((x) => x !== a) ?? (g ? g.g.prestito_da && ids.includes(g.g.prestito_da) ? g.g.prestito_da : g.g.team_id : ids.find((x) => x !== a) ?? null);
  return { ...base, da: da === a ? null : da, daNome: da ? null : g?.g.squadra_nome ?? null, a };
}

export function contrattoDa(t) {
  const m = piano(t).match(/\b(?:fino al|until|scadenza)\s+(?:(?:30\s+)?giugno\s+)?(20[2-3]\d)\b/); return m ? +m[1] : null;
}
export function costoDa(t) { return t.match(/(?:[€£$]\s?\d+(?:[.,]\d+)?\s?(?:m|mln|milioni)?|\d+(?:[.,]\d+)?\s?(?:milioni|mln)(?:\s+(?:più|piu|\+)\s+\d+(?:[.,]\d+)?(?:\s+(?:di\s+)?bonus)?)?(?:\s+di euro)?)/i)?.[0] ?? null; }

/** Registra la notizia nell'operazione corrispondente, creandola se serve. */
export async function registra(n, mossa, fonte) {
  const chiNome = piano(mossa.giocatore);
  const finestra = new Date(+n.data - 150 * 864e5);
  // Stessa persona, stesso tipo di movimento e stessa destinazione negli ultimi mesi = stessa operazione.
  const tipi = n.tipo === 'prestito' || n.tipo === 'acquisto' ? ['prestito', 'acquisto'] : [n.tipo];
  let op = (await q(`select * from transactions where sessione is null and tipo = any($1) and aggiornata > $2 and coalesce(a_team,'') = $3 and (($4::text is not null and player_id=$4) or lower(giocatore)=lower($5)) order by aggiornata desc limit 1`, [tipi, finestra, mossa.a ?? '', mossa.player_id, mossa.giocatore]))[0];
  const aff = livello(n.stato, fonte.categoria);
  let cambiato = false;
  if (!op) {
    const chiave = `${chiNome}|${n.tipo}|${mossa.a ?? mossa.aNome ?? '-'}|${n.id}`;
    op = await uno(`insert into transactions (chiave,player_id,giocatore,da_team,da_nome,a_team,a_nome,tipo,stato,affidabilita,creata,aggiornata,news_id,ricerca) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13) returning *`,
      [chiave, mossa.player_id, mossa.giocatore, mossa.da, mossa.daNome, mossa.a, mossa.aNome, n.tipo, n.stato, aff, n.data, n.id, chiNome]);
    await q('insert into transaction_history (transaction_id,quando,stato_prima,stato_dopo,news_id,source_id) values ($1,$2,null,$3,$4,$5)', [op.id, n.data, n.stato, n.id, fonte.id]);
    cambiato = true;
  } else {
    const sale = GRADO[n.stato] > GRADO[op.stato]; const ultima = +new Date(op.aggiornata);
    // Si sale di stato con ogni prova nuova; si scende solo se una fonte dice che è sfumata. L'ufficiale è definitivo.
    const passa = !op.bloccata && op.stato !== 'ufficiale' && +n.data >= ultima - 36e5 && (n.stato === 'sfumata' ? op.stato !== 'sfumata' : op.stato === 'sfumata' ? GRADO[n.stato] >= 2 && +n.data > ultima + 864e5 : sale);
    const conferma = !op.bloccata && n.stato === 'ufficiale' && op.stato === 'ufficiale' && aff === 'verificato' && op.affidabilita !== 'verificato';
    // "Acquisto" è il valore generico dei titoli che non precisano la formula: non cancella un prestito già dichiarato, salvo "a titolo definitivo".
    const definitivo = /titolo definitivo|permanent (deal|transfer)/i.test(`${n.titolo} ${n.sommario ?? ''}`);
    const gia = op.tipo === 'acquisto' && n.tipo === 'prestito' && await uno(`select 1 as x from transaction_news x join news n on n.id=x.news_id where x.transaction_id=$1 and n.ricerca ~ 'titolo definitivo|permanent (deal|transfer)' limit 1`, [op.id]);
    const tipo = op.bloccata ? op.tipo : op.tipo === 'prestito' && n.tipo === 'acquisto' ? (definitivo ? 'acquisto' : 'prestito') : op.tipo === 'acquisto' && n.tipo === 'prestito' && !gia && GRADO[n.stato] >= Math.min(2, GRADO[op.stato]) ? 'prestito' : op.tipo;
    if (tipo !== op.tipo) await q('update transactions set tipo=$2 where id=$1', [op.id, tipo]);
    if (passa) {
      await q('insert into transaction_history (transaction_id,quando,stato_prima,stato_dopo,news_id,source_id) values ($1,$2,$3,$4,$5,$6)', [op.id, n.data, op.stato, n.stato, n.id, fonte.id]);
      await q('update transactions set stato=$2, affidabilita=$3, aggiornata=greatest(aggiornata,$4), news_id=$5, tipo=$6, da_team=coalesce(da_team,$7), player_id=coalesce(player_id,$8) where id=$1', [op.id, n.stato, aff, n.data, n.id, tipo, mossa.da, mossa.player_id]);
      cambiato = true;
    } else if (conferma) {
      await q('insert into transaction_history (transaction_id,quando,stato_prima,stato_dopo,news_id,source_id,nota) values ($1,$2,$3,$3,$4,$5,$6)', [op.id, n.data, 'ufficiale', n.id, fonte.id, 'Confermato dal comunicato del club']);
      await q(`update transactions set affidabilita='verificato', news_id=$2 where id=$1`, [op.id, n.id]);
    } else await q('update transactions set aggiornata=greatest(aggiornata,$2) where id=$1', [op.id, n.data]);
  }
  await q('insert into transaction_news values ($1,$2) on conflict do nothing', [op.id, n.id]);
  const attuale = await uno('select * from transactions where id=$1', [op.id]);
  const testo = `${n.titolo} ${n.sommario ?? ''}`; const costo = ['ufficiale', 'avanzata'].includes(n.stato) ? costoDa(testo) : null, anno = contrattoDa(testo);
  if (attuale.tipo === 'prestito') await q('insert into loans (transaction_id,formula,costo) values ($1,$2,$3) on conflict (transaction_id) do update set formula=coalesce(excluded.formula,loans.formula), costo=coalesce(loans.costo,excluded.costo)', [op.id, n.formula, costo]);
  if (['acquisto', 'rinnovo', 'svincolo', 'prestito'].includes(attuale.tipo)) await q('insert into transfers (transaction_id,costo,contratto,annuncio,link_ufficiale) values ($1,$2,$3,$4,$5) on conflict (transaction_id) do update set costo=coalesce(transfers.costo,excluded.costo), contratto=coalesce(transfers.contratto,excluded.contratto), annuncio=coalesce(transfers.annuncio,excluded.annuncio), link_ufficiale=coalesce(transfers.link_ufficiale,excluded.link_ufficiale)',
    [op.id, costo, anno && n.stato === 'ufficiale' ? `fino al ${anno}` : null, n.stato === 'ufficiale' ? n.data : null, aff === 'verificato' ? n.url : null]);
  if (anno && n.stato === 'ufficiale' && mossa.player_id) await q('update players set contratto_fino=$2, contratto_fonte=$3 where id=$1 and not bloccato', [mossa.player_id, `${anno}-06-30`, fonte.nome]);
  if (n.stato === 'rumor') await q('insert into rumors (transaction_id,news_id,source_id,data,stato) values ($1,$2,$3,$4,$5) on conflict (news_id) do nothing', [op.id, n.id, fonte.id, n.data, 'rumor']);
  if (cambiato) await q('update rumors set stato=$2 where transaction_id=$1', [op.id, attuale.stato]);
  return { op: attuale, cambiato };
}

/** "Dovbyk torna in campo ma è a un passo dal Valencia": giocatore e club nella stessa frase, e il club non è il suo. Basta a dire che si parla di mercato anche senza altre parole chiave. Se in mezzo c'è un altro club è una classifica, non una trattativa. */
export function aUnPasso(t, giocatori, squadre) {
  return squadre.some((s) => A_UN_PASSO.test(piano(t.slice(Math.max(0, s.i - 30), s.i))) && giocatori.some((x) => x.f <= s.i && x.g.team_id !== s.id && !/[.;:!?|]\s/.test(t.slice(x.f, s.i)) && !squadre.some((o) => o.i >= x.f && o.i < s.i)));
}

/** "Vitinha verso il Cagliari": il giocatore è seguito subito da "verso" e da un club che non è il suo. Da solo non basta (può essere una partita): chi chiama controlla che si parli di mercato. */
export function versoClub(t, giocatori, squadre) {
  const x = giocatori[0]; if (!x) return false; const m = t.slice(x.f).match(/^\s+verso\s+(?:il|la|lo|l['’])\s*/i); if (!m) return false;
  const s = squadre.find((y) => y.i === x.f + m[0].length); return !!s && s.id !== x.g.team_id;
}
