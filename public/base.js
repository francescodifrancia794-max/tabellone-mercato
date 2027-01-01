// Mattoni dell'interfaccia. I testi delle fonti entrano sempre come testo, mai come HTML.
export function h(tag, attr, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr ?? {})) { if (v === null || v === undefined) continue; if (/^aria-(pressed|checked)$/.test(k)) { e.setAttribute(k, String(!!v)); continue; } if (v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x); else if (k in e && ['value', 'checked', 'disabled', 'selected', 'open', 'hidden'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...figli.flat(4).filter((f) => f !== null && f !== undefined && f !== false)); return e;
}
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a, ...f) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
const SEGNI = { fanta: 'M7.5 4h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 5.500H4c0 3 1.200 4.800 3.700 5M16.500 5.500H20c0 3-1.200 4.800-3.700 5M12 14v4.500M8.500 20.500h7', spunta: 'M5 12.500 10 17.500 19 7', telefono: 'M7.500 3h9a1.500 1.500 0 0 1 1.500 1.500v15a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 19.500v-15A1.500 1.500 0 0 1 7.500 3zM10.500 18h3', casa: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5.5h4V20', news: 'M4 5h13v14.5H6A2 2 0 0 1 4 17.500zM17 9h3v8.500a2 2 0 0 1-3 1.700M7.5 9h6M7.5 12.500h6M7.5 16h3.5', mercato: 'M4 8.500h14.500M15 5l3.5 3.500L15 12M20 15.500H5.500M9 12l-3.5 3.500L9 19', maglia: 'M8.5 4 4 6.5 2.5 11l3.5 1V20h12v-8l3.5-1L20 6.5 15.5 4c-.6 1.7-1.9 2.5-3.5 2.500S9.1 5.7 8.5 4z', persona: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.500c.8-3.8 3.7-5.5 7.5-5.500s6.7 1.7 7.5 5.5', campana: 'M6 16.500V11a6 6 0 1 1 12 0v5.500l1.5 1.500h-15zM10 20.500h4', lente: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20.5 20.5', segnalibro: 'M6.5 4h11v16.500L12 16.500l-5.5 4z', stella: 'm12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z', indietro: 'M14.5 5 7.5 12l7 7', freccia: 'M4 12h15M13.5 6.5 19 12l-5.5 5.5', condividi: 'M12 15V3.500M7.5 7.5 12 3.500l4.5 4M5 12v8.500h14V12' };
export const icona = (n, l = 24) => s('svg', { viewBox: '0 0 24 24', width: l, height: l, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, s('path', { d: SEGNI[n] }));
const SAGOMA = 'M8.4 2.5 3 5.3 1 11l4 1.400V22h14v-9.600L23 11l-2-5.7-5.4-2.800c-.6 1.7-1.9 2.6-3.6 2.600s-3-.9-3.6-2.600z';
let nClip = 0;
/** Maglia disegnata nei colori del club; se è disponibile lo stemma ufficiale, usa quello. */
export function maglia(t, grande) {
  const cl = 'maglia' + (grande ? ' grande' : ''); if (!t) return null;
  if (t.logo) return h('img', { class: cl, src: t.logo, alt: '', loading: 'lazy', onerror(e) { e.target.replaceWith(maglia({ ...t, logo: null }, grande)); } });
  const [a, b] = t.colori, id = 'm' + ++nClip, g = s('g', { 'clip-path': `url(#${id})` }, s('rect', { width: 24, height: 24, fill: a })); const r = (x, y, w, k) => g.append(s('rect', { x, y, width: w, height: k, fill: b }));
  if (t.motivo === 'strisce') for (const x of [1.7, 7.1, 12.5 + 1.9, 19.8]) r(x, 0, 2.7, 24); else if (t.motivo === 'cerchi') for (const y of [7, 13, 19]) r(0, y, 24, 2.8); else if (t.motivo === 'meta') r(12, 0, 12, 24); else if (t.motivo === 'fascia') r(0, 10.5, 24, 3.6); else g.append(s('path', { d: 'M8.4 2.500c.6 1.7 1.9 2.6 3.6 2.600s3-.9 3.6-2.600l1.9 1c-.9 2.6-2.9 4-5.5 4s-4.6-1.4-5.5-4z', fill: b }));
  return s('svg', { viewBox: '0 0 24 24', class: cl, 'aria-hidden': 'true' }, s('clipPath', { id }, s('path', { d: SAGOMA })), g, s('path', { d: SAGOMA, fill: 'none', stroke: 'rgb(255 255 255 / .28)', 'stroke-width': '.8' }));
}
export const STATI = { ufficiale: 'Ufficiale', avanzata: 'Trattativa avanzata', corso: 'Trattativa in corso', rumor: 'Rumor', sfumata: 'Sfumata' };
export const BREVI = { ...STATI, avanzata: 'Avanzata', corso: 'In corso' };
export const TIPI = { acquisto: 'Trasferimento', prestito: 'Prestito', rinnovo: 'Rinnovo', svincolo: 'Svincolo', allenatore: 'Allenatore' };
export const FORMULE = { diritto: 'con diritto di riscatto', obbligo: 'con obbligo di riscatto', secco: 'secco', controriscatto: 'con contro-riscatto' };
export const LIVELLI = { verificato: 'Verificato', confermato: 'Confermato da una fonte giornalistica', trattativa: 'In trattativa', rumor: 'Rumor', sfumato: 'Sfumato' };
export const stato = (x, breve) => (x ? h('span', { class: 'stato s-' + x }, (breve ? BREVI : STATI)[x]) : null);
const F = (o) => new Intl.DateTimeFormat('it-IT', o); const fOra = F({ hour: '2-digit', minute: '2-digit' }), fGiorno = F({ day: 'numeric', month: 'short' }), fAnno = F({ day: 'numeric', month: 'long', year: 'numeric' }), fAnnoB = F({ day: 'numeric', month: 'short', year: 'numeric' });
export const ora = (d) => fOra.format(new Date(d));
export function quando(d) { const x = new Date(d), m = (Date.now() - x) / 60000; if (m < 1) return 'adesso'; if (m < 60) return `${Math.floor(m)} min fa`; const o = new Date(); if (x.toDateString() === o.toDateString()) return `oggi alle ${ora(x)}`; o.setDate(o.getDate() - 1); if (x.toDateString() === o.toDateString()) return `ieri alle ${ora(x)}`; return x.getFullYear() === new Date().getFullYear() ? `${fGiorno.format(x)}, ${ora(x)}` : fAnnoB.format(x); }
export const tempo = (d, pieno) => h('time', { datetime: new Date(d).toISOString(), title: `${fAnno.format(new Date(d))}, ${ora(d)}` }, pieno ? `${fAnno.format(new Date(d))} alle ${ora(d)}` : quando(d));
const g = (d) => new Date(String(d).slice(0, 10) + 'T12:00:00'); export const giorno = (d) => (d ? fAnno.format(g(d)) : null); export const giornoBreve = (d) => (d ? fAnnoB.format(g(d)) : null);
export const eta = (d) => { const n = g(d), o = new Date(); return o.getFullYear() - n.getFullYear() - (o < new Date(o.getFullYear(), n.getMonth(), n.getDate()) ? 1 : 0); };
export function foto(url, alt, credito) { const c = h('div', { class: 'foto' + (url ? '' : ' senza') }); if (!url) { c.append(icona('maglia', 38)); return c; } c.append(h('img', { src: url, alt: alt ?? '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror() { c.replaceChildren(icona('maglia', 38)); c.classList.add('senza'); } })); if (credito) c.append(h('span', { class: 'credito' }, 'Foto: ' + credito)); return c; }
const ini = (n) => n.split(/\s+/).map((x) => x[0]).filter((x, i, a) => i === 0 || i === a.length - 1).join('');
export const urlFoto = (p, l = 240) => (!p?.foto ? null : p.foto_fonte === 'API-Football' || /^https:/.test(p.foto) ? p.foto : `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.foto)}?width=${l}`);
export function viso(p, cl = '') { const c = h('span', { class: 'viso ' + cl, 'aria-hidden': 'true' }, ini(p.nome ?? p.giocatore ?? '?')); const u = urlFoto(p, cl === 'grande' ? 330 : 120); if (u) c.append(h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onload(e) { c.replaceChildren(e.target); }, onerror(e) { e.target.remove(); }, style: { position: 'absolute', opacity: 0 } })); if (u) { const im = c.lastChild; im.addEventListener('load', () => im.removeAttribute('style')); } return c; }
export class ErroreApi extends Error { constructor(m, st) { super(m); this.stato = st; } }
export async function api(p, metodo = 'GET', dati) {
  let r; try { r = await fetch('/api/' + p, { method: metodo, headers: dati !== undefined || metodo !== 'GET' ? { 'content-type': 'application/json' } : {}, body: metodo === 'GET' ? undefined : JSON.stringify(dati ?? {}) }); } catch { throw new ErroreApi('Non riesco a collegarmi. Controlla la connessione e riprova.', 0); }
  const j = await r.json().catch(() => null); if (!r.ok) throw new ErroreApi(j?.errore ?? 'Il server non risponde correttamente. Riprova tra poco.', r.status); return j;
}
let timer; export function avviso(t, azione, fai) { const a = document.getElementById('avviso'); clearTimeout(timer); a.replaceChildren(t, ...(azione ? [h('button', { type: 'button', onclick() { a.classList.remove('su'); fai(); } }, azione)] : [])); a.classList.add('su'); timer = setTimeout(() => a.classList.remove('su'), azione ? 12000 : 3200); }
export const query = (o) => { const u = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); const t = u.toString(); return t ? '?' + t : ''; };
export const io = { utente: null, preferiti: new Set(), privata: false };
export const vuoto = (t, d, ...az) => h('div', { class: 'vuoto' }, h('b', {}, t), d, az.length ? h('div', { class: 'fila' }, az) : null);
/** Bottone salva/segui, collegato all'account. */
export function segui(tipo, rif, testi, cl = 'salva') {
  const k = `${tipo}:${rif}`; const b = h('button', { type: 'button', class: cl }); const ico = icona(tipo === 'news' ? 'segnalibro' : 'stella', 21);
  const mostra = () => { const on = io.preferiti.has(k); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? testi[1] : testi[0]); b.replaceChildren(ico, ...(cl === 'salva' ? [] : [on ? testi[1] : testi[0]])); }; mostra();
  b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); if (!io.utente) return avviso('Serve un account.', 'Accedi', () => document.dispatchEvent(new CustomEvent('vai', { detail: '/profilo' }))); const on = io.preferiti.has(k); on ? io.preferiti.delete(k) : io.preferiti.add(k); mostra(); try { await api(`preferiti/${tipo}/${encodeURIComponent(rif)}`, on ? 'DELETE' : 'PUT'); avviso(on ? 'Tolto dai preferiti' : tipo === 'news' ? 'Notizia salvata nel profilo' : 'Aggiunto ai preferiti'); } catch (er) { on ? io.preferiti.add(k) : io.preferiti.delete(k); mostra(); avviso(er.message); } }); return b;
}
export async function condividi(titolo, url) { try { if (navigator.share) return await navigator.share({ title: titolo, text: titolo, url }); await navigator.clipboard.writeText(`${titolo}\n${url}`); avviso('Link copiato'); } catch (e) { if (e.name !== 'AbortError') avviso('Non riesco a condividere da questo browser'); } }

/** Installazione sul telefono: su Android il pulsante apre la finestra del sistema, su iPhone serve il menu di Safari. */
export const installata = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let invito = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invito = e; document.querySelectorAll('.installa').forEach((x) => x.aggiorna()); }); addEventListener('appinstalled', () => { invito = null; document.querySelectorAll('.installa').forEach((x) => x.remove()); avviso('App installata: la trovi tra le altre'); });
export function installa(chiudibile) {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent), android = /Android/.test(navigator.userAgent); let chiusa = false; try { chiusa = localStorage.getItem('installa') === 'no'; } catch { /* memoria bloccata */ }
  if (installata() || (chiudibile && (chiusa || !(iphone || android)))) return null;
  const passi = h('p', {}), fai = h('button', { type: 'button', class: 'bottone', async onclick() { const i = invito; invito = null; i.prompt(); await i.userChoice; box.aggiorna(); } }, 'Installa');
  const box = h('section', { class: 'installa', 'aria-label': 'Installa l’app' }, icona('telefono', 30), h('div', {}, h('b', {}, 'Mettila sul telefono'), passi), h('div', { class: 'fila' }, fai, chiudibile ? h('button', { type: 'button', class: 'bottone secondo', onclick() { try { localStorage.setItem('installa', 'no'); } catch { /* pazienza */ } box.remove(); } }, 'Non ora') : null));
  box.aggiorna = () => { fai.hidden = !invito; passi.textContent = invito ? 'Si apre a tutto schermo, con la sua icona.' : iphone ? 'Apri questa pagina in Safari, tocca Condividi e poi “Aggiungi alla schermata Home”.' : android ? 'Apri il menu del browser (i tre puntini) e tocca “Installa app” o “Aggiungi a schermata Home”.' : 'Apri questo indirizzo dal telefono per installarla.'; }; box.aggiorna(); return box;
}
