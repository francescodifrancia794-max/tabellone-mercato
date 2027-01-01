// Legge pagine di Wikipedia in inglese a blocchi (CC BY-SA; si usano solo dati di fatto: chi gioca dove, da quando).
const attesa = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function blocco(titoli, soloInizio) {
  const out = {}; let cont = {};
  do {
    let r;
    for (let t = 0; t < 7; t++) {
      r = await fetch('https://en.wikipedia.org/w/api.php', { method: 'POST', signal: AbortSignal.timeout(40000), headers: { 'user-agent': 'TabelloneMercato/1.0 (app privata di notizie)' },
        body: new URLSearchParams({ action: 'query', prop: 'revisions|pageprops', ppprop: 'wikibase_item', rvprop: 'content|timestamp', rvslots: 'main', redirects: '1', format: 'json', formatversion: '2', titles: titoli.join('|'), ...(soloInizio ? { rvsection: '0' } : {}), ...cont }) });
      if (r.ok) break;
      await attesa(Math.min(30, +(r.headers.get('retry-after') ?? 0) || 3 * (t + 1)) * 1000);
    }
    if (!r.ok) throw new Error(`Wikipedia ${r.status}`);
    const j = await r.json(); const da = new Map();
    for (const x of j.query.normalized ?? []) da.set(x.to, [x.from]);
    for (const x of j.query.redirects ?? []) da.set(x.to, [...(da.get(x.to) ?? []), x.from, ...(da.get(x.from) ?? [])]);
    for (const p of j.query.pages ?? []) for (const k of [p.title, ...(da.get(p.title) ?? [])]) {
      const v = (out[k] ??= { titolo: p.title });
      if (p.revisions) { v.testo = p.revisions[0].slots.main.content; v.agg = p.revisions[0].timestamp; }
      if (p.pageprops?.wikibase_item) v.q = p.pageprops.wikibase_item;
    }
    cont = j.continue ?? null;
  } while (cont);
  return out;
}
export async function pagine(titoli, soloInizio = false) {
  const gruppi = []; for (let i = 0; i < titoli.length; i += 40) gruppi.push(titoli.slice(i, i + 40));
  const out = {};
  await Promise.all([0, 1, 2].map(async () => { for (let g; (g = gruppi.shift());) Object.assign(out, await blocco(g, soloInizio)); }));
  return out;
}
/** Testo leggibile da wikitesto: [[A|B]] → B, via modelli, note e commenti. */
export function testo(s) {
  let t = String(s ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<br\s*\/?>/gi, ', ');
  t = t.replace(/\{\{\s*(?:nowrap|nobold|small|lang\|[a-z-]+)\s*\|([^{}]*)\}\}/gi, '$1');
  for (let i = 0; i < 4; i++) t = t.replace(/\{\{[^{}]*\}\}/g, '');
  return t.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
export const collegamento = (s) => String(s ?? '').match(/\[\[([^\]|#]+)/)?.[1]?.replace(/_/g, ' ').trim() ?? null;
/** Campi "| nome = valore" di un modello, rispettando parentesi annidate. */
export function campi(modello) {
  const out = {}; let liv = 0, pezzo = '', pezzi = [];
  for (let i = 0; i < modello.length; i++) {
    const c2 = modello.slice(i, i + 2);
    if (c2 === '{{' || c2 === '[[') { liv++; pezzo += c2; i++; } else if (c2 === '}}' || c2 === ']]') { liv--; pezzo += c2; i++; }
    else if (modello[i] === '|' && liv === 0) { pezzi.push(pezzo); pezzo = ''; } else pezzo += modello[i];
  }
  pezzi.push(pezzo);
  for (const p of pezzi.slice(1)) { const k = p.indexOf('='); if (k > 0) out[p.slice(0, k).trim().toLowerCase()] = p.slice(k + 1).trim(); }
  return out;
}
/** Estrae il contenuto (senza graffe esterne) di ogni modello che inizia col nome dato. */
export function modelli(t, nome) {
  const out = [], re = new RegExp(`\\{\\{\\s*(?:${nome})\\s*(?=[|\\n}])`, 'gi');
  for (let m; (m = re.exec(t));) {
    let liv = 0, i = m.index;
    for (; i < t.length - 1; i++) { const c = t.slice(i, i + 2); if (c === '{{') { liv++; i++; } else if (c === '}}') { liv--; i++; if (!liv) break; } }
    out.push(t.slice(m.index + 2, i - 1));
  }
  return out;
}
