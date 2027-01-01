import { XMLParser } from 'fast-xml-parser';
import { pulisci, accorcia, leggiData } from './testo.js';
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: false, htmlEntities: false, cdataPropName: undefined, trimValues: true, isArray: (n) => ['item', 'entry', 'enclosure', 'media:content', 'media:thumbnail', 'category', 'link'].includes(n) });
const txt = (v) => (Array.isArray(v) ? txt(v[0]) : v && typeof v === 'object' ? v['#text'] ?? '' : v ?? '');
const httpUrl = (u, base) => { try { const x = new URL(pulisci(u), base); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

export function leggiFeed(corpo, { adesso = Date.now(), sito } = {}) {
  if (!/<(rss|feed|rdf:RDF)\b/i.test(corpo.slice(0, 3000))) throw new Error('La risposta non è un feed');
  const j = xml.parse(corpo); const atom = j.feed;
  const voci = atom ? atom.entry ?? [] : j.rss?.channel?.item ?? j['rdf:RDF']?.item ?? [];
  const out = [];
  for (const v of voci) {
    const titolo = pulisci(txt(v.title)); let url;
    if (atom) url = httpUrl((v.link ?? []).find((l) => l['@rel'] === 'alternate')?.['@href'] ?? v.link?.[0]?.['@href'], sito);
    else url = httpUrl(txt(v.link) || (txt(v.guid).startsWith?.('http') ? txt(v.guid) : ''), sito);
    const data = leggiData(pulisci(txt(v.pubDate) || txt(v.published) || txt(v['dc:date']) || txt(v.updated)), adesso);
    if (!titolo || !url || !data) continue; // senza data certa non si pubblica: potrebbe essere una notizia vecchia
    const html = String(txt(v.description) || txt(v['skyit:article_summary']) || txt(v['media:group']?.['media:description']) || txt(v.summary) || '');
    // YouTube: le descrizioni sono soprattutto promozionali, conta il titolo.
    const sommario = atom ? '' : accorcia(pulisci(html));
    const media = [...(v['media:content'] ?? []), ...(v['media:thumbnail'] ?? []), ...(v['media:group']?.['media:thumbnail'] ?? [])].sort((a, b) => (+b['@width'] || 0) - (+a['@width'] || 0));
    const enc = (v.enclosure ?? []).find((e) => /image/.test(e['@type'] ?? '') || /\.(jpe?g|png|webp)/i.test(e['@url'] ?? ''));
    const img = enc?.['@url'] ?? media[0]?.['@url'] ?? txt(v['skyit:image']) ?? '';
    const daHtml = (html + txt(v['content:encoded'])).replace(/&lt;/g, '<').replace(/&quot;/g, '"').match(/<img[^>]+src=["']([^"']+)/i)?.[1];
    let immagine = httpUrl(img || daHtml || '', url); if (!(img || daHtml)) immagine = null;
    if (immagine) immagine = immagine.replace(/^http:/, 'https:');
    if (atom && immagine?.includes('ytimg.com')) immagine = immagine.replace(/\/[a-z]*default\.jpg/, '/hqdefault.jpg');
    out.push({ guid: pulisci(txt(v.guid) || txt(v.id)) || url, url, titolo: accorcia(titolo, 300), sommario: sommario === titolo ? '' : sommario, immagine, data, categorie: (v.category ?? []).map((c) => pulisci(typeof c === 'object' ? c['#text'] ?? c['@term'] : c)).filter(Boolean) });
  }
  return out;
}

export async function scarica(fonte) {
  const h = { 'user-agent': 'TabelloneMercato/1.0 (lettore di feed RSS)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5' };
  if (fonte.etag) h['if-none-match'] = fonte.etag; if (fonte.modificato) h['if-modified-since'] = fonte.modificato;
  const r = await fetch(fonte.url, { headers: h, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
  if (r.status === 304) return { invariato: true };
  if (!r.ok) { await r.body?.cancel(); throw new Error(`Il sito ha risposto ${r.status}`); }
  const pezzi = []; let n = 0;
  for await (const c of r.body) { n += c.length; if (n > 6_000_000) throw new Error('Feed troppo grande'); pezzi.push(c); }
  const buf = Buffer.concat(pezzi); const cs = (r.headers.get('content-type')?.match(/charset=["']?([\w-]+)/i)?.[1] ?? buf.subarray(0, 200).toString('latin1').match(/encoding=["']([\w-]+)/i)?.[1] ?? 'utf-8');
  let corpo; try { corpo = new TextDecoder(cs).decode(buf); } catch { corpo = buf.toString('utf8'); }
  return { corpo, etag: r.headers.get('etag'), modificato: r.headers.get('last-modified') };
}
