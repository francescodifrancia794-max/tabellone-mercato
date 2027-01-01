import './tendine.js';
import { apri, aperto } from './sipario.js';
import { h, icona, api, io, avviso, ora, quando, vuoto } from './base.js';
import * as V from './viste.js';
import * as C from './conto.js';
import * as G from './fanta.js';
const PAGINE = [[/^\/$/, V.home, '', 'Tabellone Mercato'], [/^\/news$/, V.news, 'news', 'News'], [/^\/news\/(\d+)$/, V.notizia, 'news', 'Notizia'], [/^\/mercato$/, V.mercato, 'mercato', 'Mercato'], [/^\/operazione\/(\d+)$/, V.operazione, 'mercato', 'Operazione'], [/^\/prestiti$/, V.prestiti, 'mercato', 'Prestiti'], [/^\/archivio$/, V.archivio, 'mercato', 'Archivio sessioni'], [/^\/classifiche$/, V.classifiche, 'mercato', 'Classifiche'], [/^\/contratti$/, V.contratti, 'mercato', 'Contratti in scadenza'], [/^\/svincolati$/, V.svincolati, 'mercato', 'Svincolati'], [/^\/allenatori$/, V.allenatori, 'mercato', 'Allenatori'],
  [/^\/giocatori$/, G.giocatori, 'squadre', 'Giocatori'], [/^\/fantacalcio$/, G.fantacalcio, 'fanta', 'Fantacalcio'], [/^\/squadre$/, V.squadre, 'squadre', 'Squadre'], [/^\/squadra\/([\w-]+)$/, V.squadra, 'squadre', 'Squadra'], [/^\/giocatore\/(\w+)$/, V.giocatore, 'squadre', 'Giocatore'], [/^\/cerca$/, V.cerca, '', 'Cerca'], [/^\/profilo$/, C.profilo, 'profilo', 'Profilo'], [/^\/notifiche$/, C.notifiche, 'profilo', 'Notifiche'], [/^\/admin(?:\/(\w+))?$/, async (...a) => (await import('./admin.js')).admin(...a), 'profilo', 'Pannello']];
const vista = document.getElementById('vista'), barra = document.querySelector('.barra'), quandoEl = document.getElementById('quando');
document.getElementById('lente').append(icona('lente')); const campana = document.getElementById('campana'); campana.append(icona('campana'));
barra.append(...[['/', 'Home', 'casa', ''], ['/news', 'News', 'news', 'news'], ['/mercato', 'Mercato', 'mercato', 'mercato'], ['/squadre', 'Squadre', 'maglia', 'squadre'], ['/fantacalcio', 'Fanta', 'fanta', 'fanta'], ['/profilo', 'Profilo', 'persona', 'profilo']].map(([u, t, i, k]) => h('a', { href: u, 'data-k': k || 'home' }, icona(i), t)));
const memoria = new Map(); let giro = 0, adesso = '', ultima = null, prontoStato;
const fermo = matchMedia('(prefers-reduced-motion: reduce)');
const qui = () => location.pathname + location.search;
if (!history.state) history.replaceState({ n: 0 }, ''); history.scrollRestoration = 'manual';
const PRINCIPALI = new Set(['/', '/news', '/mercato', '/squadre', '/fantacalcio', '/profilo']);
const attesa = () => h('div', { class: 'attesa', 'aria-label': 'Caricamento' }, h('i'), h('i'), h('i'));

const TAB = ['home', 'news', 'mercato', 'squadre', 'fanta', 'profilo']; let tabPrima = null;
const segno = h('span', { class: 'segno', 'aria-hidden': 'true' }); barra.append(segno);
// Passaggi tra le pagine: la vecchia svanisce al tocco, la nuova scorre dentro nel verso in cui ci si sposta. Solo opacità e spostamento, così non dipende dal lavoro in corso.
const CURVA = 'cubic-bezier(.25, .8, .25, 1)'; let moto = null;
const muovi = (da, a, o) => { moto?.cancel(); moto = fermo.matches || !vista.firstElementChild?.animate || aperto() || document.visibilityState !== 'visible' ? null : vista.firstElementChild.animate([da, a], o); };
async function mostra({ indietro = false, filtro = false, pronta = false } = {}) {
  const mio = ++giro, url = qui(); const r = PAGINE.find(([re]) => re.test(location.pathname)); await prontoStato;
  const k = r?.[2] ?? '-'; const tab = k || (location.pathname === '/' ? 'home' : '-'); for (const a of barra.querySelectorAll('a')) a.toggleAttribute('aria-current', a.dataset.k === tab);
  const iTab = TAB.indexOf(tab), daTab = tabPrima; segno.classList.toggle('spento-tab', iTab < 0); if (iTab >= 0) segno.style.setProperty('--i', iTab); tabPrima = iTab;
  let nodo, scorri = 0; const salvato = indietro && memoria.get(url);
  if (!salvato && !filtro && vista.firstElementChild) muovi({ opacity: 1 }, { opacity: 0 }, { duration: 130, easing: 'ease-in', fill: 'forwards' });
  if (salvato) { nodo = salvato.nodo; scorri = salvato.y; } else {
    const lento = setTimeout(() => { if (mio === giro && !filtro) { vista.replaceChildren(attesa()); scrollTo(0, 0); muovi({ opacity: 0 }, { opacity: 1 }, { duration: 200 }); } }, 180);
    try { nodo = r ? await (io.privata && !io.utente && k !== 'profilo' ? C.accesso() : r[1](Object.fromEntries(new URLSearchParams(location.search)), location.pathname.match(r[0])[1])) : V.pagina('Pagina non trovata', null, vuoto('Questo indirizzo non esiste', 'Forse il link è incompleto.', h('a', { class: 'bottone secondo', href: '/' }, 'Torna alla home'))); }
    catch (e) { if (e.stato === 401) { await stato(); nodo = C.accesso(); } else nodo = h('div', { class: 'pagina', style: { 'padding-top': '22px' } }, vuoto(e.stato === 404 ? 'Non trovato' : 'Non riesco a mostrare questa pagina', e.stato === 404 ? 'Potrebbe essere stato tolto.' : e.stato === undefined ? 'C’è stato un errore nell’app. Riprova.' : e.message, h('button', { class: 'bottone secondo', type: 'button', onclick: () => mostra() }, 'Riprova'), h('a', { class: 'bottone secondo', href: '/' }, 'Home'))); if (e.stato === undefined) console.error(e); }
    clearTimeout(lento);
  }
  if (mio !== giro) return; const strisce = filtro ? [...vista.querySelectorAll('.gettoni, .linguette')].map((x) => x.scrollLeft) : []; const y = scrollY;
  // Verso del passaggio: dentro un contenuto si va avanti, col tasto indietro si torna, tra le sezioni si segue l'ordine della barra.
  const verso = filtro ? 'filtro' : indietro ? 'indietro' : PRINCIPALI.has(location.pathname) && iTab >= 0 && daTab !== null && iTab !== daTab ? (iTab > daTab ? 'avanti' : 'indietro') : PRINCIPALI.has(location.pathname) ? 'indietro' : 'avanti';
  const metti = () => { vista.replaceChildren(nodo); adesso = url; document.title = (nodo.querySelector('h1')?.textContent && location.pathname !== '/' ? nodo.querySelector('h1').textContent.slice(0, 70) + ' | ' : '') + 'Tabellone Mercato'; [...vista.querySelectorAll('.gettoni, .linguette')].forEach((x, i) => { x.scrollLeft = strisce[i] ?? 0; const a = x.querySelector('[aria-current]'); if (a) { const d = a.offsetLeft - x.offsetLeft; if (d < x.scrollLeft || d + a.offsetWidth > x.scrollLeft + x.clientWidth) x.scrollLeft = d - 30; } }); scrollTo(0, filtro ? Math.min(y, 90) : scorri); };
  metti(); if (pronta) { moto?.cancel(); moto = null; } else if (verso === 'filtro') muovi({ opacity: .35 }, { opacity: 1 }, { duration: 220, easing: 'ease-out' }); else muovi({ opacity: 0, transform: `translateX(${verso === 'avanti' ? 32 : -32}px)` }, { opacity: 1, transform: 'none' }, { duration: 300, easing: CURVA });
  apri();
  const f = vista.querySelector('[data-fuoco]'); if (f && !indietro) f.focus(); else if (!filtro && !indietro && mio > 1) vista.focus({ preventScroll: true });
}
const ricorda = () => { if (!adesso || !vista.firstElementChild || vista.querySelector('.attesa')) return; memoria.set(adesso, { nodo: vista.firstElementChild, y: scrollY }); if (memoria.size > 12) memoria.delete(memoria.keys().next().value); };
function vai(u, filtro = false) { const d = new URL(u, location.origin); if (d.href === location.href) { memoria.delete(qui()); scrollTo({ top: 0, behavior: fermo.matches ? 'auto' : 'smooth' }); return mostra({ filtro: true }); } ricorda(); history.pushState({ n: (history.state?.n ?? 0) + 1 }, '', d); return mostra({ filtro }); }
// Su iPhone il gesto di ritorno è già animato dal sistema: non lo si anima due volte.
addEventListener('popstate', (e) => { ricordaPer(adesso); mostra({ indietro: true, pronta: e.hasUAVisualTransition === true }); }); const ricordaPer = (u) => { if (u && vista.firstElementChild) memoria.set(u, { nodo: vista.firstElementChild, y: 0 }); };
document.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.origin !== location.origin || a.classList.contains('salta')) return; e.preventDefault(); vai(a.href, a.hasAttribute('data-filtro')); });
document.addEventListener('vai', (e) => vai(e.detail)); document.addEventListener('rifai', () => mostra({ filtro: true })); document.addEventListener('dimentica', () => memoria.clear()); document.addEventListener('stato', () => { memoria.clear(); prontoStato = stato(); });

let sveglia = false, cadute = 0;
async function stato() {
  try {
    const s = await api('stato'); Object.assign(io, { utente: s.utente, privata: s.privata, preferiti: new Set(s.preferiti.map((p) => `${p.tipo}:${p.rif}`)) }); quandoEl.textContent = s.aggiornato ? `Aggiornato ${Date.now() - new Date(s.aggiornato) < 36e5 ? quando(s.aggiornato) : 'alle ' + ora(s.aggiornato)}` : 'Primo aggiornamento…'; quandoEl.title = s.aggiornato ? `Ultima lettura delle fonti: ${new Date(s.aggiornato).toLocaleString('it-IT')}` : '';
    campana.replaceChildren(icona('campana'), ...(s.daLeggere ? [h('b', { 'aria-hidden': 'true' }, s.daLeggere > 99 ? '99+' : s.daLeggere)] : [])); campana.setAttribute('aria-label', s.daLeggere ? `Notifiche, ${s.daLeggere} da leggere` : 'Notifiche');
    if (ultima !== null && s.ultima > ultima) { memoria.clear(); if (['/', '/news', '/mercato'].includes(location.pathname)) { if (!vista.querySelector('.apertura, .scheda, .tabellone') || scrollY < 40 && location.pathname === '/') mostra({ filtro: true }); else avviso('Ci sono notizie nuove.', 'Mostra', () => { scrollTo(0, 0); mostra({ filtro: true }); }); } } if (s.ultima !== null || !s.inCorso) ultima = s.ultima ?? 0;
    return s;
  } catch (e) { sveglia = [0, 502, 503, 504].includes(e.stato) && (e.stato !== 0 || ++cadute < 4); quandoEl.textContent = e.stato === 0 ? 'Sei offline' : 'Server non raggiungibile'; return null; }
}
const bott = document.getElementById('aggiorna');
bott.addEventListener('click', async () => { if (bott.classList.contains('gira')) return; bott.classList.add('gira'); quandoEl.textContent = 'Leggo le fonti…'; try { const r = await api('aggiorna', 'POST'); if (r.recente) avviso('È già aggiornato: le fonti sono state lette da poco.'); else if (r.nuove) { avviso(`${r.nuove} ${r.nuove === 1 ? 'notizia nuova' : 'notizie nuove'}`); ultima = null; memoria.clear(); mostra({ filtro: true }); } else avviso('Nessuna notizia nuova.'); } catch (e) { avviso(e.message); } bott.classList.remove('gira'); stato(); });
/** All'avvio il server gratuito può essere addormentato: si aspetta che si svegli, invece di mostrare subito un errore. */
async function avvio() {
  const fine = Date.now() + 75000; let s = await stato();
  while (!s && navigator.onLine && Date.now() < fine && sveglia) { await new Promise((ok) => setTimeout(ok, 2500)); s = await stato(); }
  return s;
}
prontoStato = avvio(); prontoStato.then(async (s) => { if (s && !s.aggiornato) for (let i = 0; i < 30; i++) { await new Promise((ok) => setTimeout(ok, 4000)); const x = await stato(); if (x?.aggiornato) { ultima = x.ultima; if (location.pathname === '/') mostra(); break; } } });
mostra(); setInterval(() => { if (document.visibilityState === 'visible') stato(); }, 60000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') stato(); });
if ('serviceWorker' in navigator) {
  const aveva = !!navigator.serviceWorker.controller, apertaAlle = Date.now(); let toccato = false; addEventListener('pointerdown', () => { toccato = true; }, { once: true });
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  // Versione nuova: se si è appena aperta l'app la si prende subito, altrimenti alla prossima apertura, senza interrompere chi legge.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!aveva) return; if (!toccato && Date.now() - apertaAlle < 8000) location.reload(); else avviso('C’è una versione nuova dell’app.', 'Aggiorna', () => location.reload()); });
}
