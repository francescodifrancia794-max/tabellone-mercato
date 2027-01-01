import './tendine.js';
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
const attesa = () => h('div', { class: 'attesa', 'aria-label': 'Caricamento' }, h('i'), h('i'), h('i'));

async function mostra({ indietro = false, filtro = false } = {}) {
  const mio = ++giro, url = qui(); const r = PAGINE.find(([re]) => re.test(location.pathname)); await prontoStato;
  const k = r?.[2] ?? '-'; for (const a of barra.children) a.toggleAttribute('aria-current', a.dataset.k === (k || (location.pathname === '/' ? 'home' : '-')));
  let nodo, scorri = 0; const salvato = indietro && memoria.get(url);
  if (salvato) { nodo = salvato.nodo; scorri = salvato.y; } else {
    const lento = setTimeout(() => { if (mio === giro && !filtro) { vista.replaceChildren(attesa()); scrollTo(0, 0); } }, 180);
    try { nodo = r ? await (io.privata && !io.utente && k !== 'profilo' ? C.accesso() : r[1](Object.fromEntries(new URLSearchParams(location.search)), location.pathname.match(r[0])[1])) : V.pagina('Pagina non trovata', null, vuoto('Questo indirizzo non esiste', 'Forse il link è incompleto.', h('a', { class: 'bottone secondo', href: '/' }, 'Torna alla home'))); }
    catch (e) { if (e.stato === 401) { await stato(); nodo = C.accesso(); } else nodo = h('div', { class: 'pagina', style: { 'padding-top': '22px' } }, vuoto(e.stato === 404 ? 'Non trovato' : 'Non riesco a mostrare questa pagina', e.stato === 404 ? 'Potrebbe essere stato tolto.' : e.stato === undefined ? 'C’è stato un errore nell’app. Riprova.' : e.message, h('button', { class: 'bottone secondo', type: 'button', onclick: () => mostra() }, 'Riprova'), h('a', { class: 'bottone secondo', href: '/' }, 'Home'))); if (e.stato === undefined) console.error(e); }
    clearTimeout(lento);
  }
  if (mio !== giro) return; const strisce = filtro ? [...vista.querySelectorAll('.gettoni, .linguette')].map((x) => x.scrollLeft) : []; const y = scrollY;
  const metti = () => { vista.replaceChildren(nodo); adesso = url; document.title = (nodo.querySelector('h1')?.textContent && location.pathname !== '/' ? nodo.querySelector('h1').textContent.slice(0, 70) + ' | ' : '') + 'Tabellone Mercato'; [...vista.querySelectorAll('.gettoni, .linguette')].forEach((x, i) => { x.scrollLeft = strisce[i] ?? 0; const a = x.querySelector('[aria-current]'); if (a) { const d = a.offsetLeft - x.offsetLeft; if (d < x.scrollLeft || d + a.offsetWidth > x.scrollLeft + x.clientWidth) x.scrollLeft = d - 30; } }); scrollTo(0, filtro ? Math.min(y, 90) : scorri); };
  if (document.startViewTransition && !fermo.matches && document.visibilityState === 'visible') { const t = document.startViewTransition(metti); t.ready.catch(() => {}); t.finished.catch(() => {}); await t.updateCallbackDone.catch(() => {}); } else metti();
  const f = vista.querySelector('[data-fuoco]'); if (f && !indietro) f.focus(); else if (!filtro && !indietro && mio > 1) vista.focus({ preventScroll: true });
}
const ricorda = () => { if (!adesso || !vista.firstElementChild || vista.querySelector('.attesa')) return; memoria.set(adesso, { nodo: vista.firstElementChild, y: scrollY }); if (memoria.size > 12) memoria.delete(memoria.keys().next().value); };
function vai(u, filtro = false) { const d = new URL(u, location.origin); if (d.href === location.href) { memoria.delete(qui()); scrollTo({ top: 0, behavior: fermo.matches ? 'auto' : 'smooth' }); return mostra({ filtro: true }); } ricorda(); history.pushState({ n: (history.state?.n ?? 0) + 1 }, '', d); return mostra({ filtro }); }
addEventListener('popstate', () => { ricordaPer(adesso); mostra({ indietro: true }); }); const ricordaPer = (u) => { if (u && vista.firstElementChild) memoria.set(u, { nodo: vista.firstElementChild, y: 0 }); };
document.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.origin !== location.origin || a.classList.contains('salta')) return; e.preventDefault(); vai(a.href, a.hasAttribute('data-filtro')); });
document.addEventListener('vai', (e) => vai(e.detail)); document.addEventListener('rifai', () => mostra({ filtro: true })); document.addEventListener('dimentica', () => memoria.clear()); document.addEventListener('stato', () => { memoria.clear(); prontoStato = stato(); });

async function stato() {
  try {
    const s = await api('stato'); Object.assign(io, { utente: s.utente, privata: s.privata, preferiti: new Set(s.preferiti.map((p) => `${p.tipo}:${p.rif}`)) }); quandoEl.textContent = s.aggiornato ? `Aggiornato ${Date.now() - new Date(s.aggiornato) < 36e5 ? quando(s.aggiornato) : 'alle ' + ora(s.aggiornato)}` : 'Primo aggiornamento…'; quandoEl.title = s.aggiornato ? `Ultima lettura delle fonti: ${new Date(s.aggiornato).toLocaleString('it-IT')}` : '';
    campana.replaceChildren(icona('campana'), ...(s.daLeggere ? [h('b', { 'aria-hidden': 'true' }, s.daLeggere > 99 ? '99+' : s.daLeggere)] : [])); campana.setAttribute('aria-label', s.daLeggere ? `Notifiche, ${s.daLeggere} da leggere` : 'Notifiche');
    if (ultima !== null && s.ultima > ultima) { memoria.clear(); if (['/', '/news', '/mercato'].includes(location.pathname)) { if (!vista.querySelector('.apertura, .scheda, .tabellone') || scrollY < 40 && location.pathname === '/') mostra({ filtro: true }); else avviso('Ci sono notizie nuove.', 'Mostra', () => { scrollTo(0, 0); mostra({ filtro: true }); }); } } if (s.ultima !== null || !s.inCorso) ultima = s.ultima ?? 0;
    return s;
  } catch (e) { quandoEl.textContent = e.stato === 0 ? 'Sei offline' : 'Server non raggiungibile'; return null; }
}
const bott = document.getElementById('aggiorna');
bott.addEventListener('click', async () => { if (bott.classList.contains('gira')) return; bott.classList.add('gira'); quandoEl.textContent = 'Leggo le fonti…'; try { const r = await api('aggiorna', 'POST'); if (r.recente) avviso('È già aggiornato: le fonti sono state lette da poco.'); else if (r.nuove) { avviso(`${r.nuove} ${r.nuove === 1 ? 'notizia nuova' : 'notizie nuove'}`); ultima = null; memoria.clear(); mostra({ filtro: true }); } else avviso('Nessuna notizia nuova.'); } catch (e) { avviso(e.message); } bott.classList.remove('gira'); stato(); });
prontoStato = stato(); prontoStato.then(async (s) => { if (s && !s.aggiornato) for (let i = 0; i < 30; i++) { await new Promise((ok) => setTimeout(ok, 4000)); const x = await stato(); if (x?.aggiornato) { ultima = x.ultima; if (location.pathname === '/') mostra(); break; } } });
mostra(); setInterval(() => { if (document.visibilityState === 'visible') stato(); }, 60000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') stato(); });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
