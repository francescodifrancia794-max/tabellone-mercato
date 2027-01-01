// Interroga Wikidata (dati liberi, CC0) rispettando i limiti: una richiesta alla volta, con attesa se richiesto.
export async function sparql(q, tentativi = 5) {
  for (let i = 0; ; i++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', signal: AbortSignal.timeout(70000),
      headers: { accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'RadarMercato/1.0 (app privata di notizie)' }, body: new URLSearchParams({ query: q }) }).catch((e) => ({ status: 0, e }));
    if (r.ok) return (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
    if (i >= tentativi) throw new Error(`Wikidata ${r.status}`);
    await new Promise((ok) => setTimeout(ok, Math.min(60, +(r.headers?.get('retry-after') ?? 0) || 4 * (i + 1)) * 1000));
  }
}
