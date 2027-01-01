const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù', Agrave: 'À', Egrave: 'È', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '–', hellip: '…', euro: '€', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä', ntilde: 'ñ', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', laquo: '«', raquo: '»' };
const entita = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => cp(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => cp(+n)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
const cp = (n) => (n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ');
/** Testo semplice da un campo del feed: via tag ed entità, anche codificate due volte. */
export const pulisci = (s) => entita(entita(String(s ?? ''))).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** Riassunto breve: mai l'articolo intero. */
export function accorcia(s, max = 220) {
  if (s.length <= max) return s;
  const t = s.slice(0, max);
  const fine = Math.max(t.lastIndexOf('. '), t.lastIndexOf('! '), t.lastIndexOf('? '));
  return fine > max * .55 ? t.slice(0, fine + 1) : t.slice(0, t.lastIndexOf(' ')).replace(/[,;:\s]+$/, '') + '…';
}
const SPECIALI = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', þ: 'th' };
export const piano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[øłđðßæœıþ]/g, (c) => SPECIALI[c]).replace(/[’‘`´]/g, "'");

const MESI = { gen: 0, feb: 1, mar: 2, apr: 3, mag: 4, giu: 5, lug: 6, ago: 7, set: 8, ott: 9, nov: 10, dic: 11, jan: 0, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, dec: 11 };
/** Data di pubblicazione; null se manca o non è credibile (mai "adesso" al suo posto). */
export function leggiData(s, adesso = Date.now()) {
  if (!s) return null;
  let d = new Date(s);
  if (Number.isNaN(+d)) {
    const m = String(s).match(/(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})\s+(\d\d):(\d\d)(?::(\d\d))?\s*(GMT|UTC|Z|[+-]\d{4})?/i);
    if (!m || MESI[m[2].toLowerCase()] === undefined) return null;
    const z = m[7]?.match(/([+-])(\d\d)(\d\d)/);
    d = new Date(Date.UTC(+m[3], MESI[m[2].toLowerCase()], +m[1], +m[4], +m[5], +(m[6] ?? 0)) - (z ? (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +z[3]) * 60000 : 0));
  }
  if (Number.isNaN(+d) || +d < Date.UTC(2000, 0, 1)) return null;
  return +d > adesso + 30 * 60000 ? null : d; // date nel futuro: articolo programmato o errore
}
const VUOTE = new Set('il lo la i gli le un uno una di a da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai nel nello nella nei sul sullo sulla sui e o ma che non si ha hanno ed ad come piu anche the a an of to in on for and with is are at by from e dell all dall nell sull l d un'.split(' '));
export const parole = (s) => piano(s).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !VUOTE.has(p)).map((p) => p.slice(0, 6));
export function somiglianza(a, b) {
  const A = new Set(a), B = new Set(b); let c = 0;
  for (const x of A) if (B.has(x)) c++;
  return c ? c / (A.size + B.size - c) : 0;
}
