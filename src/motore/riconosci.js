// Trova squadre e giocatori citati. Nel dubbio non attribuisce: meglio un'assenza che un'attribuzione sbagliata.
import { piano } from './testo.js';
// Cognomi che sono anche parole, città, nomi propri o personaggi non calciatori.
const AMBIGUI = new Set(('costa romano mercato bianco rossi russo greco serra leone gallo conte marino porto villa santos silva lopez garcia martinez gomez rodriguez fernandez gonzalez sanchez perez hernandez diaz torres moreno ramos pereira ferreira oliveira alves souza sousa lima mendes cruz reis rocha '
  + 'king white young james jones smith johnson williams wilson wood stones rice walker ward taylor brown hall hill grey gray cook ' + 'chiesa parisi comuzzo mario angelo franco pablo paulo marco luca matteo andrea simone daniel david bruno gabriel pedro nico juan jose carlos luis miguel rafael samuel thomas martin max leo emerson wesley ederson '
  + 'carboni milan roma como parma lecce verona venezia monza torino genoa serie coppa europa champions calcio gennaio estate inverno centro destro sinistro ultimo primo nuovo vero dele pio esposito bernardo palma prati sala conti pinto juan angel').split(' '));
const PREC_VIETATA = /^(leicester|stoke|norwich|hull|cardiff|swansea|bristol|birmingham|coventry|salt|kansas|new|york|oxford|cambridge|leeds|newcastle|west|sheffield|adelaide|melbourne|dundee|rotherham|ham|exeter|lincoln|minnesota|atlanta|d\.c\.|mexico|guatemala|quezon)$/;

export function creaIndice(squadre, giocatori, allenatori = []) {
  // Un allenatore omonimo ("Amorim") rende ambiguo il solo cognome.
  const mister = new Set(allenatori.filter(Boolean).map((n) => piano(n).split(/\s+/).slice(1).join(' ')));
  const voci = [];
  for (const t of squadre) for (const a of [t.nome, ...(t.alias ?? [])]) voci.push({ a: a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), id: t.id, generico: /^(City|United|Forest|Blues|Reds|Boca|Gala|OM|Sporting|Eintracht)$/.test(a) });
  voci.sort((x, y) => y.a.length - x.a.length);
  const perAlias = new Map(voci.map((v) => [v.a.replace(/\\/g, ''), v]));
  const reSquadre = new RegExp(`(?<![\\p{L}\\p{N}])(${voci.map((v) => v.a).join('|')}|Real)(?![\\p{L}\\p{N}])`, 'gu');
  const interi = new Map(), cognomi = new Map();
  for (const g of giocatori) {
    const n = piano(g.nome).replace(/[^a-z' -]/g, ' ').replace(/-/g, ' ').trim(); const p = n.split(/\s+/);
    if (p.length > 1 || n.length > 4) (interi.get(n) ?? interi.set(n, []).get(n)).push(g);
    // "van Dijk", "de Bruyne", "Lo Celso": il cognome comprende la particella.
    const dopo = p.slice(1); const i = dopo.findIndex((x) => /^(van|von|de|di|da|del|della|lo|la|el|al|ter|ten|den|dos|mac)$/.test(x));
    const cog = new Set([p.at(-1)]); if (i >= 0 && i < dopo.length - 1) { cog.clear(); cog.add(dopo.slice(i).join(' ')); }
    for (const c of cog) if (c.length >= 4) (cognomi.get(c) ?? cognomi.set(c, []).get(c)).push(g);
  }
  const nomiPropri = new Set(giocatori.map((g) => piano(g.nome).split(/[\s-]+/)).filter((p) => p.length > 1).map((p) => p[0]));
  return { reSquadre, perAlias, interi, cognomi, nomiPropri, mister, maxParole: 4 };
}

export function trovaSquadre(testo, ix) {
  const out = [];
  for (const m of testo.matchAll(ix.reSquadre)) {
    const prima = testo.slice(0, m.index), dopo = testo.slice(m.index + m[0].length);
    let id = ix.perAlias.get(m[1])?.id;
    if (m[1] === 'Real') { if (/^[\s-]+(?!Madrid)\p{Lu}/u.test(dopo)) continue; id = 'real-madrid'; }
    const prec = prima.match(/([\p{L}.]+)[\s-]$/u)?.[1];
    if (ix.perAlias.get(m[1])?.generico && prec && (PREC_VIETATA.test(piano(prec)))) continue;
    if (/\b(Women|Femminile|Primavera|Under|U\d\d)\b/.test(dopo.slice(0, 14))) continue;
    // "Torino-Lione" come strada/città o "Porto Alegre" restano casi rari e accettati.
    if (id === 'porto' && /^\s+(Alegre|Cervo|Rico|Sant)/.test(dopo)) continue;
    out.push({ id, i: m.index, f: m.index + m[0].length });
  }
  return out;
}

/** contesto: squadre citate nel riassunto, usate solo per distinguere due omonimi con lo stesso nome intero (i due Vitinha). */
export function trovaGiocatori(testo, ix, idSquadre = [], contesto = []) {
  const urlato = (testo.match(/\p{Lu}/gu)?.length ?? 0) > (testo.match(/\p{Ll}/gu)?.length ?? 0);
  const tok = [...testo.matchAll(/[\p{L}][\p{L}'’]*/gu)].flatMap((m) => {
    // "dell'Inter", "l'Osimhen": si separa l'articolo.
    const a = m[0].match(/^(l|d|un|dell|all|dall|nell|sull)['’](.+)$/i);
    return a ? [{ t: a[2], i: m.index + m[0].length - a[2].length }] : [{ t: m[0], i: m.index }];
  }).map((x) => ({ ...x, p: piano(x.t).replace(/'s$/, ''), su: /^\p{Lu}/u.test(x.t) }));
  const suaSquadra = (g) => idSquadre.includes(g.team_id) || idSquadre.includes(g.prestito_da);
  const scelti = new Map(), usati = new Set();
  const scegli = (lista) => {
    if (lista.length === 1) return lista[0];
    for (const f of [suaSquadra, (g) => contesto.includes(g.team_id)]) { const noti = lista.filter(f); if (noti.length) return noti.length === 1 ? noti[0] : null; }
    return null;
  };
  // "De Rossi" allenatore: le sue parole non possono diventare un giocatore di cognome Rossi.
  for (const n of [3, 2]) for (let k = 0; k + n <= tok.length; k++) { const w = tok.slice(k, k + n); if (ix.mister.has(w.map((x) => x.p).join(' ')) && !ix.cognomi.has(w.map((x) => x.p).join(' '))) w.forEach((x) => usati.add(x.i)); }
  for (let n = ix.maxParole; n >= 1; n--) {
    for (let k = 0; k + n <= tok.length; k++) {
      const pezzo = tok.slice(k, k + n);
      if (pezzo.some((x) => usati.has(x.i)) || !(pezzo[0].su || /^(van|de|di|von)$/.test(pezzo[0].p)) || !pezzo.at(-1).su) continue;
      const nome = pezzo.map((x) => x.p).join(' ');
      let g = null;
      if (ix.interi.has(nome)) g = scegli(ix.interi.get(nome));
      if (!g && ix.cognomi.has(nome)) {
        const lista = ix.cognomi.get(nome), prec = tok[k - 1], attaccato = prec && /^\s$/.test(testo.slice(prec.i + prec.t.length, pezzo[0].i));
        // Un nome di battesimo diverso subito prima ("Pietro Comuzzo" ≠ "Christian Comuzzo") esclude l'attribuzione.
        const altroNome = !urlato && attaccato && prec.su && !usati.has(prec.i) && !lista.some((x) => piano(x.nome).split(/[\s-]+/).includes(prec.p)) && ix.nomiPropri?.has(prec.p);
        const perSquadra = lista.filter(suaSquadra);
        // "Il Cacciamani del Lugano" è un paragone: parla di un altro.
        const paragone = /(^|[^\p{L}])(il|lo|la|un|una|nuovo)\s+$/iu.test(testo.slice(0, pezzo[0].i)) && /^\s+(del|della|dello|dei|dell['’])\s*\p{Lu}/u.test(testo.slice(pezzo.at(-1).i + pezzo.at(-1).t.length));
        if (!altroNome && !paragone) {
          if (perSquadra.length === 1) g = perSquadra[0];
          else if (!AMBIGUI.has(nome) && !ix.mister.has(nome) && lista.length === 1 && nome.length >= 5) g = lista[0];
        }
      }
      if (g) { pezzo.forEach((x) => usati.add(x.i)); if (!scelti.has(g.id)) scelti.set(g.id, { g, i: pezzo[0].i, f: pezzo.at(-1).i + pezzo.at(-1).t.length }); }
    }
  }
  return [...scelti.values()].sort((a, b) => a.i - b.i);
}

const MAI_NOMI = new Set('ufficiale calciomercato mercato serie premier league liga bundesliga champions europa conference supercoppa coppa italia italy gennaio video foto live news colpo addio rinnovo prestito visite accordo fatta clamoroso retroscena esclusiva ultim ultime tutto ecco caso oggi domani ieri notte bomba inghilterra spagna francia germania arabia turchia il la lo le gli i un una non dopo prima per da in su con chi cosa come quando ora poi dal del al nuovo nuova presidente mister tecnico allenatore attaccante difensore portiere centrocampista talento breaking here we go official done deal excl exclusive sirene re big doppio tris calcio'.split(' '));
/** Possibili cognomi citati in un titolo, in forma piana. Serve solo a non avvisare due volte dello stesso affare: mai a dire chi si muove. */
export function nomiCitati(titolo, squadre = []) {
  const out = new Set();
  for (const m of titolo.matchAll(/[\p{L}][\p{L}-]*/gu)) {
    const p = piano(m[0]), prima = titolo.slice(0, m.index);
    if (!/^\p{Lu}/u.test(m[0]) || p.length < 4 || MAI_NOMI.has(p) || squadre.some((s) => m.index >= s.i && m.index < s.f)) continue;
    if (/(^|[^\p{L}])(?:(?:[Dd]al|[Dd]alla|[Cc]ol|[Cc]on il|[Aa]l|[Aa]lla|[Dd]el|[Dd]ella|[Ii]n|[Aa]|[Nn]el|[Nn]ella)\s+|(?:[Dd]all|[Aa]ll|[Dd]ell|[Nn]ell)['’])(?:\p{Lu}\p{L}*\s+)?$/u.test(prima)) continue; // "dal CSKA Sofia", "col Lugano", "in Italia": luoghi e club
    out.add(p);
  }
  return out;
}

/** Nome di un giocatore che non è ancora in archivio ("André al Napoli"): solo in costruzioni senza equivoci. */
export function nomeNuovo(titolo, ix) {
  const N = "((?:\\p{Lu}[\\p{L}'’.-]+)(?:\\s+(?:(?:de|da|di|van|der|el|al|dos)\\s+)?\\p{Lu}[\\p{L}'’-]+){0,2})";
  const prove = [`^(?:[Uu]fficiale|UFFICIALE|[Ff]atta|[Cc]olpo|[Cc]alciomercato)?[\\s:,!-]*${N}\\s+(?:è\\s+)?(?:(?:ufficiale|ceduto|in prestito|a un passo|vicin[oa]|verso|si avvicina|si trasferisce|passa|vola|va)\\s+)?(?:al|alla|allo|all['’]|dal|dalla|dall['’])\\s*`, `^[^,:]{3,24}[,:]\\s+(?:ufficiale\\s+|visite mediche per\\s+|ecco\\s+|preso\\s+|colpo\\s+)?${N}\\s+(?:è\\s+(?:ufficiale|in Italia|arrivato|fatta)|in arrivo|a un passo|a titolo|in prestito|ha firmato)`, `${N}\\s+(?:ceduto|in prestito|prolunga|rinnova|joins|signs for|completes)\\b`, `[Cc]olpo\\s+${N}\\s+è ufficiale`];
  for (const p of prove) {
    const nome = titolo.match(new RegExp(p, 'u'))?.[1];
    if (!nome || !/^\p{Lu}/u.test(nome) || nome.length < 4) continue;
    const w = piano(nome).split(/[\s'-]+/);
    if (w.some((x) => MAI_NOMI.has(x)) || trovaSquadre(nome, ix).length || ix.mister.has(piano(nome)) || ix.mister.has(w.at(-1))) continue;
    return nome.replace(/['’.-]+$/, '');
  }
  return null;
}
