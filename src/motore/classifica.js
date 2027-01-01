// Regole esplicite e verificabili. Principio: nel dubbio si sceglie lo stato PIÙ PRUDENTE.
import { piano } from './testo.js';
const T = {
  ufficiale: /(\be' ufficiale|\bufficiale\s*[:!,]|^\W*ufficiale\b|\bufficiale (al|alla|all'|il|la|l'|lo)\b|,\s*ufficiale\b|\bcomunicato ufficiale\b|\bufficializza\w*|\bha firmato\b|\bofficially\b|^\W*official\b|\bconfirmed\b|\bsigns? for\b|\bre?joins\b|\bcompletes? (move|transfer|signing))/,
  club: /\b(benvenuto|benvenuta|welcome|ceduto|ceduta|acquisito|acquisit[oa]|acquistat[oa]|a titolo (definitivo|temporaneo)|in prestito|rinnov\w+|prolung\w+|nuovo (giocatore|acquisto|allenatore)|risoluzione|signs|signed|new signing|contract extension|nuovo contratto|has joined|e' un (nuovo )?giocatore)\b/,
  avanzata: /\b(here we go|visite mediche|visite|accordo (totale|raggiunto|trovato|fatto|definito|definitivo|verbale|con|col)|ultimi dettagli|limano i dettagli|agree to sign|trovato l'accordo|raggiunto l'accordo|c'e' l'accordo|fumata bianca|a un passo|ad un passo|a un soffio|ai dettagli|in chiusura|chiude per|chiuso|affare fatto|fatta per|e' fatta|tutto fatto|definit[oa]|in arrivo|vicinissim[oa]|accelerata definitiva|a ore|medical|agreed|agree (a )?(deal|fee)|deal done|done deal|set to (join|sign))\b/,
  corso: /\b(trattativ\w+|tratta|trattano|contatt\w+|offert\w+|offre|offrono|propost\w+|incontro|sprint|pressing|accelera\w*|passi? (in )?avanti|rilanci\w+|negozi\w+|dialog\w+|assalto|forcing|si lavora|al lavoro|lavora (a|per|su)|summit|bid|talks|negotiat\w+|advances?|stringe|insiste)\b/,
  rumor: /\b(interess\w+|piace|piacciono|sogn\w+|idea|idee|obiettiv\w+|nel mirino|mirino|sondaggi\w*|ipotesi|potrebbe|valuta|valutano|pensa a|pensano|punta|puntano|occhi su|osserva|monitora\w*|segue|seguono|suggestion\w+|tentazione|candidat\w+|nome nuovo|lista|futuro|addio|via da|lascia|partenza|cerca|cercano|vuole|vogliono|interested|want|wants|target\w*|eye|eyeing|linked|could|consider\w*|rumou?rs?)\b/,
  sfumata: /\b(salta (l'affare|la trattativa|il trasferimento|tutto)|sfum\w+|saltat[oa]|tramont\w+|rifiuta (l'|il |la )?(offerta|trasferimento|proposta|inter|milan|juve\w*|napoli|roma)|ha detto no|dice no|niente (da fare|accordo)|stop alla trattativa|trattativa (chiusa|interrotta|saltata)|deal off|collapsed?|falls through|rejected move)\b/,
};
const MERCATO = /\b(calciomercato|mercato|trasferiment\w+|cession\w+|ceder\w+|cedut[oa]|acquist\w+|prestit\w+|riscatt\w+|parametro zero|svincolat\w+|clausola|rinnov\w+|scadenza|contratt\w+|cartellino|transfer\w*|loan|signing|sign|signs|signed|free agent|contract|deal|bomba|bombas|colpo|nel mirino|nuovo (allenatore|tecnico)|esonerat\w+|a parametro|ingaggi\w+)\b/;
const MISTER = /\b(allenator\w+|mister|panchina|tecnico|esoner\w+|traghettatore|ct|head coach|manager|sacked|appoint\w*)\b/;
export const TIPI = { acquisto: 'Acquisto', prestito: 'Prestito', rinnovo: 'Rinnovo', svincolo: 'Svincolo', allenatore: 'Allenatore' };

export function formulaPrestito(t) {
  if (/contro-?\s?riscatto/.test(t)) return 'controriscatto';
  if (/obblig\w+ (di|del) (riscatto|acquisto)|obligation to buy/.test(t)) return 'obbligo';
  if (/diritt\w+ (di|del) (riscatto|opzione)|opzione (di|per il) riscatto|option to buy|buy option/.test(t)) return 'diritto';
  if (/prestito secco|straight loan/.test(t)) return 'secco';
  return null;
}

export function classifica({ titolo, sommario = '', url = '', categorie = [], categoriaFonte = 'testata', indizio = false }) {
  const t = piano(titolo), s = piano(sommario), tutto = `${t} . ${s}`;
  const daClub = categoriaFonte === 'club'; const rinnovato = /\b(ha rinnovato|rinnova fino|prolunga fino|ha prolungato|signs new|signed a new)\b/.test(t);
  const sezione = /calcio-?mercato|\/mercato\/|transfer/.test(url.toLowerCase()) || categorie.some((c) => /mercato|transfer/i.test(c));
  // Anteprime, pagelle, partite, biglietti: non sono operazioni anche se citano parole di mercato.
  const altro = /\b(pagelle|probabili formazioni|highlights?|conferenza stampa|press conference|biglietti|tickets?|diretta|dove vederla|sintesi|risultat\w+|classifica|infortun\w+|abbonament\w+|store|maglia|kit|quiz|women|femminile|primavera|under|u\d\d|partnership|sponsor|best of|goals?|fantacalcio|compleanno|birthday)\b/.test(t);
  const mister = MISTER.test(t) && !/\b(in|dalla) panchina\b|agente|procuratore/.test(t);
  const dirigente = /\b(amministratore delegato|direttore|ds|dirigent\w+|ceo|presidente|proprieta'|ausilio|giuntoli|marotta|sartori)\b/.test(t) && !/\b(su|per|contatto|tra)\b/.test(t);
  const infortunio = /\b(infortun\w+|frattura|lesione|lungo stop|ko di|injur\w+)\b/.test(t);
  const donne = /\b(women|womens|femminil\w*|wsl|nwsl)\b/.test(`${t} ${url.toLowerCase().replace(/[-_/]/g, ' ')} ${categorie.join(' ').toLowerCase()}`);
  // Formula dei comunicati: il titolo può essere fantasioso ("C'è il colpo Lucca"), l'atto sta nel testo.
  const atto = daClub && !altro && !/\b(partner\w*|sponsor\w*|abbonament\w+|women|femminil\w+)\b/.test(tutto) && /\b(comunica(no)?|rende noto|annuncia(no)?|ufficializza)\b[^.]{0,140}\b(acquisizione|acquisito|acquistato|cessione|ceduto|prolungato|prolungamento|rinnovato|rinnovo|risoluzione|titolo (temporaneo|definitivo))\b/.test(s);
  const mercato = !infortunio && !donne && (daClub ? atto || T.club.test(t) && !altro && !/\b(partner|sponsor|store|campagna|abbonat\w+|stadio|progett\w+)\b/.test(t) : (sezione || indizio || MERCATO.test(t) || (MERCATO.test(s) && (T.corso.test(t) || T.avanzata.test(t)))) && !(altro && !sezione));
  const categoria = mister ? 'allenatori' : mercato ? 'mercato' : infortunio ? 'infortuni' : 'calcio';
  if (!mercato) return { mercato: false, stato: null, tipo: null, formula: null, categoria };

  // Riepiloghi del giorno e video con tanti argomenti: nessuno stato unico sarebbe vero.
  const riepilogo = /^da (?!parte\b).+ (a|ad|fino a) .+[,:]/.test(t) || /\b(diretta live|ultime news di oggi|(tutte )?le (news|trattative)( e le trattative)? (del|di (oggi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica))|tutte le trattative|il punto sul mercato|i nomi per|transfer (targets|window)|every .* club)\b/.test(t) && !/^[^:]*\b(idea|piace|punta|obiettivo|accordo|ufficiale|offerta)\b/.test(t) || (titolo.match(/!/g)?.length ?? 0) >= 3;
  if (dirigente || riepilogo) return { mercato: true, stato: null, tipo: null, formula: null, categoria };

  const domanda = /\?/.test(titolo);
  // Testo fra virgolette = dichiarazione: non prova che l'operazione sia avvenuta.
  const fuori = t.replace(/["“«][^"”»]*["”»]/g, ' ');
  const nega = /\b(non|no|not|mai|nessun\w*|manca|attesa|in attesa|prima del|senza)\b/.test(fuori.replace(/\bnon solo\b/g, ''));
  let stato;
  if (atto) stato = 'ufficiale';
  else if (T.sfumata.test(fuori)) stato = 'sfumata';
  else if (!domanda && !nega && (T.ufficiale.test(fuori) || /(^|[\s,:])è ufficiale(?=$|[\s,.:;!])/i.test(titolo.replace(/["“«][^"”»]*["”»]/g, ' ')) || rinnovato || (daClub && T.club.test(fuori)))) stato = 'ufficiale';
  else if (!domanda && !nega && T.avanzata.test(fuori)) stato = 'avanzata';
  else if (!domanda && !(nega && !T.avanzata.test(fuori)) && (T.corso.test(fuori) || (T.corso.test(s) && !T.rumor.test(fuori)))) stato = 'corso';
  else if (T.rumor.test(fuori) || T.rumor.test(s) && /\?/.test(titolo) || (domanda || nega) && (T.corso.test(t) || T.avanzata.test(t) || T.ufficiale.test(t))) stato = 'rumor';
  else if (nega && T.avanzata.test(fuori)) stato = 'corso';
  else return { mercato: true, stato: null, tipo: null, formula: null, categoria }; // si parla di mercato, ma non c'è una voce precisa
  // "ufficiale" riferito ad altro (maglia, data, sponsor) o preceduto da "manca solo l'ufficialità".
  if (stato === 'ufficiale' && !daClub && (/\b(manca|attesa|ore|presto|a breve|domani|poi)\b.*ufficial/.test(t) || (/\bvisite\b/.test(t) && !/e' ufficiale/.test(t)))) stato = 'avanzata';

  const prestito = /\b(prestit\w+|titolo temporaneo|loan)\b/.test(tutto);
  let tipo = 'acquisto';
  if (mister) tipo = 'allenatore';
  else if (/\b(rinnov\w+|prolung\w+|contract extension|new (\w+ )?(contract|deal)|adeguamento)\b/.test(atto ? tutto : t)) tipo = 'rinnovo';
  else if (/\b(svincol\w+|parametro zero|risol\w+ (il contratto|consensuale)|rescission\w+|free agent|released)\b/.test(atto ? tutto : t)) tipo = 'svincolo';
  else if (prestito) tipo = 'prestito';
  return { mercato, stato, tipo, formula: prestito ? formulaPrestito(tutto) : null, categoria, ...(atto ? { atto } : {}) };
}
