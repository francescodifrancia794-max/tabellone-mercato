// Tutti i giocatori, squadra per squadra, e il fantacalcio: scegli i tuoi e vedi chi può lasciare la squadra.
import { h, icona, maglia, viso, eta, quando, api, io, avviso, query, vuoto } from './base.js';
import { pagina, sezione } from './viste.js';
import { accesso } from './conto.js';
const RUOLI = [['Portiere', 'Portieri', 'P'], ['Difensore', 'Difensori', 'D'], ['Centrocampista', 'Centrocampisti', 'C'], ['Attaccante', 'Attaccanti', 'A'], [null, 'Altri', '']];
const piano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ð/g, 'd').replace(/ß/g, 'ss').replace(/æ/g, 'ae');

/** Una tendina per squadra; le righe si creano alla prima apertura. Con la ricerca diventa un elenco unico. */
function sfoglia(squadre, riga) {
  let testo = '', ruolo = ''; const corpo = h('div', { 'aria-live': 'polite' });
  const gruppi = (l, sq) => RUOLI.map(([r, nome]) => { const g = l.filter((p) => (p.ruolo ?? null) === r); return g.length ? [ruolo ? null : h('h3', { class: 'ruolo' }, nome), h('div', { class: 'elenco piatto' }, g.map((p) => riga(p, sq)))] : null; });
  const disegna = () => {
    const tra = (t) => t.giocatori.filter((p) => !ruolo || p.ruolo === ruolo);
    if (testo.length >= 2) { const l = squadre.flatMap((t) => tra(t).filter((p) => piano(p.nome).includes(testo)).map((p) => [p, t])); corpo.replaceChildren(l.length ? h('div', { class: 'elenco' }, l.slice(0, 40).map(([p, t]) => riga(p, t, true))) : vuoto('Nessun giocatore trovato', 'Prova con il solo cognome.')); return; }
    corpo.replaceChildren(...squadre.map((t) => { const l = tra(t); if (!l.length) return ''; const dentro = h('div', { class: 'rosa' }); const riempi = () => { if (!dentro.firstChild) dentro.append(...gruppi(l, t).flat(3).filter(Boolean)); };
      return h('details', { class: 'filtri squadra' }, h('summary', { onpointerdown: riempi, onclick: riempi }, maglia(t), h('span', {}, t.nome), h('small', {}, `${l.length}`, h('span', { class: 'solo-voce' }, ' giocatori'))), dentro); }));
  };
  const campo = h('input', { type: 'search', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Cerca un giocatore', placeholder: 'Cerca un giocatore', oninput(e) { testo = piano(e.target.value.trim()); disegna(); } });
  const gettoni = h('div', { class: 'corsia gettoni' }, [['', 'Tutti'], ...RUOLI.slice(0, 4)].map(([r, n]) => h('button', { type: 'button', class: 'gettone', 'aria-pressed': r === '', onclick(e) { ruolo = r; for (const b of gettoni.children) b.setAttribute('aria-pressed', b === e.currentTarget); disegna(); } }, n)));
  disegna(); return [h('form', { class: 'cerca-campo', role: 'search', onsubmit(e) { e.preventDefault(); campo.blur(); } }, icona('lente', 22), campo), gettoni, h('div', { style: { 'margin-top': '16px' } }, corpo)];
}

export async function giocatori(f) {
  const tutte = await api('rose'), camp = ['Serie A', 'Serie B', 'Premier League', 'Liga', 'Bundesliga', 'Ligue 1'].filter((c) => tutte.some((t) => t.campionato === c)), c = camp.includes(f.campionato) ? f.campionato : 'Serie A';
  return pagina('Giocatori', 'Tocca una squadra per aprire la sua rosa.',
    h('nav', { class: 'linguette', 'aria-label': 'Campionato' }, camp.map((x) => h('a', { href: '/giocatori' + query({ campionato: x === 'Serie A' ? '' : x }), 'data-filtro': '', 'aria-current': x === c ? 'page' : null }, x))),
    ...sfoglia(tutte.filter((t) => t.campionato === c), (p, t, conSquadra) => h('a', { href: '/giocatore/' + p.id }, conSquadra ? maglia(t) : h('span', { class: 'numero' }, p.numero ?? ''), viso(p, 'piccolo'), h('span', { class: 'nome' }, h('b', {}, p.nome), h('small', {}, conSquadra ? `${t.nome}${p.ruolo ? ', ' + p.ruolo.toLowerCase() : ''}` : [p.nazionalita, p.nato ? `${eta(p.nato)} anni` : null].filter(Boolean).join(', '))), p.in_prestito ? h('span', { class: 'fine' }, 'in prestito') : null)),
    h('p', { class: 'nota', style: { 'margin-top': '26px' } }, 'Rose da Wikipedia, rilette ogni giorno quando l’app è attiva.'));
}

const conta = (l) => RUOLI.slice(0, 4).map(([r, , s]) => [l.filter((p) => p.ruolo === r).length, s]).filter(([n]) => n).map(([n, s]) => `${n} ${s}`).join(', ');
async function scegli(miei) {
  const serieA = (await api('rose')).filter((t) => t.campionato === 'Serie A'), per = new Map(serieA.flatMap((t) => t.giocatori.map((p) => [p.id, p]))); for (const p of miei) if (!per.has(p.id)) per.set(p.id, p);
  const scelti = new Set(miei.map((p) => p.id)), attesa = new Set();
  const totale = h('span', {}); const barra = h('div', { class: 'conto-fanta' }, totale, h('a', { class: 'bottone', href: '/fantacalcio' }, 'Chi se ne va?'));
  const segna = () => { const l = [...scelti].map((i) => per.get(i)); totale.replaceChildren(h('b', {}, l.length === 1 ? '1 scelto' : `${l.length} scelti`), h('small', {}, conta(l))); barra.hidden = !l.length; }; segna();
  const riga = (p, t, conSquadra) => {
    const b = h('button', { type: 'button', class: 'scelta', role: 'checkbox', 'aria-checked': scelti.has(p.id), async onclick() {
      if (attesa.has(p.id)) return; attesa.add(p.id); const on = scelti.has(p.id); const metti = (si) => { si ? scelti.add(p.id) : scelti.delete(p.id); b.setAttribute('aria-checked', si); segna(); }; metti(!on);
      try { await api('fanta/' + encodeURIComponent(p.id), on ? 'DELETE' : 'PUT'); document.dispatchEvent(new CustomEvent('dimentica')); } catch (e) { metti(on); avviso(e.message); } attesa.delete(p.id);
    } }, viso(p, 'piccolo'), h('span', { class: 'nome' }, h('b', {}, p.nome), h('small', {}, conSquadra ? `${t.nome}${p.ruolo ? ', ' + p.ruolo.toLowerCase() : ''}` : [p.nato ? `${eta(p.nato)} anni` : null, p.in_prestito ? 'in prestito' : null].filter(Boolean).join(', '))), h('span', { class: 'casella' }, icona('spunta', 18))); return b;
  };
  return [...sfoglia(serieA, riga), barra];
}

const cifre = (p) => h('span', { class: 'cifre', 'aria-hidden': 'true' }, [...(p === null ? '?' : p + '%')].map((c) => h('i', {}, c)));
const fascia = (x) => (x.stato === 'partito' ? 'partito' : x.stato === 'ignoto' ? 'ignoto' : x.perc >= 50 ? 'alto' : x.perc >= 20 ? 'medio' : 'basso');
export const motivi = (x) => h('ul', { class: 'motivi' }, x.motivi.map((m) => { const u = m.operazione ? '/operazione/' + m.operazione : m.notizia ? '/news/' + m.notizia : null; return h('li', { class: 'm-' + m.peso }, h(u ? 'a' : 'span', { href: u }, m.testo), m.fonte ? h('small', {}, [m.fonte, m.quando ? quando(m.quando) : null].filter(Boolean).join(', ')) : null); }));
const fuori = (x) => (x.stato !== 'stima' ? null : h('p', { class: 'nota' }, `Possibilità che lasci anche la Serie A: ${x.fuori}%.`));
/** Riquadro per la scheda del singolo giocatore. */
export const riquadro = (x) => h('div', { class: 'partenza f-' + fascia(x) }, h('div', { class: 'fila' }, cifre(x.perc), h('p', {}, x.perc === null ? 'Situazione da verificare' : x.stato === 'partito' ? 'Ha lasciato la squadra' : `Stima per il mercato ${x.sessione === 'gennaio' ? 'di gennaio' : 'estivo'}`)), motivi(x), fuori(x));

export async function fantacalcio(f) {
  if (!io.utente) return accesso(); const d = await api('fanta'); const l = d.giocatori, mercato = d.sessione === 'gennaio' ? 'di gennaio' : 'estivo', scelta = f.scheda === 'scegli' || !l.length;
  const capo = h('nav', { class: 'linguette', 'aria-label': 'Fantacalcio' }, [['/fantacalcio', 'Chi se ne va', !scelta], ['/fantacalcio?scheda=scegli', 'Scegli i giocatori', scelta]].map(([u, t, on]) => h('a', { href: u, 'data-filtro': '', 'aria-current': on ? 'page' : null }, t)));
  if (scelta) return pagina('Fantacalcio', l.length ? 'Tocca un giocatore per metterlo o toglierlo dalla tua rosa.' : 'Scegli i giocatori che hai in rosa: l’app ti dice quanto è probabile che lascino la loro squadra.', l.length ? capo : null, ...(await scegli(l)));
  const riga = (p) => h('details', { class: 'fanta f-' + fascia(p.partenza) }, h('summary', { 'aria-label': `${p.nome}, ${p.partenza.perc === null ? 'da verificare' : p.partenza.perc + ' per cento'}` }, viso(p, 'piccolo'), h('span', { class: 'nome' }, h('b', {}, p.nome), h('small', {}, [p.squadra?.nome ?? 'Fuori dalle rose', p.ruolo?.toLowerCase()].filter(Boolean).join(', '))), cifre(p.partenza.perc)),
    h('div', { class: 'perche' }, motivi(p.partenza), fuori(p.partenza), h('div', { class: 'fila' }, h('a', { class: 'bottone secondo', href: '/giocatore/' + p.id }, 'Scheda'), h('button', { type: 'button', class: 'bottone secondo', async onclick() { try { await api('fanta/' + encodeURIComponent(p.id), 'DELETE'); document.dispatchEvent(new CustomEvent('dimentica')); avviso(`${p.nome} tolto dalla rosa`); document.dispatchEvent(new CustomEvent('rifai')); } catch (e) { avviso(e.message); } } }, 'Togli dalla rosa'))));
  const G = [['partito', 'Già partiti'], ['ignoto', 'Da verificare'], ['alto', 'Possono partire'], ['medio', 'Da tenere d’occhio'], ['basso', 'Dovrebbero restare']]; const n = l.filter((p) => p.partenza.stato === 'stima' && p.partenza.perc >= 50).length;
  return pagina('Fantacalcio', `${l.length === 1 ? 'Un giocatore' : l.length + ' giocatori'} in rosa (${conta(l)}). ${n ? (n === 1 ? 'Uno ha' : n + ' hanno') + ' almeno il 50% di probabilità di partire' : 'Nessuno arriva al 50% di probabilità di partire'} nel mercato ${mercato}.`, capo,
    G.map(([k, t]) => { const g = l.filter((p) => fascia(p.partenza) === k); return g.length ? sezione(t, null, h('div', { class: 'lista-fanta' }, g.map(riga))) : null; }),
    h('details', { class: 'filtri', style: { 'margin-top': '30px' } }, h('summary', {}, 'Come si calcola la percentuale'), h('div', { class: 'perche nota' }, h('p', {}, `È una stima dell’app, non una certezza. Senza voci si parte dal 5% a gennaio e dal 12% in estate.`), h('p', {}, 'Un rumor vale circa il 22%, una trattativa in corso il 50%, una avanzata l’85%. Se ne parlano più testate il valore sale; se passano i giorni senza novità scende. Un rinnovo o un arrivo recente lo abbassano, un prestito o un contratto in scadenza lo alzano.'), h('p', {}, 'Il 100% compare solo quando la partenza è ufficiale. Tocca un giocatore per vedere da quali notizie nasce il suo numero.'))));
}
