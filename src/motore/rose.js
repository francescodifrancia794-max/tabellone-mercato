// Rose, prestiti, schede, carriere, allenatori e trasferimenti conclusi, letti da Wikipedia (in inglese) e Wikidata.
import { SQUADRE } from '../../dati/squadre.js';
import { NAZIONI } from './nazioni.js';
import { sparql } from './sparql.js';
import { pagine, testo, collegamento, campi, modelli } from './wikipedia.js';


export async function costruisciArchivio() {
  const squadre = SQUADRE.filter((s) => s.q);
  const art = (await sparql(`SELECT ?c ?a WHERE { VALUES ?c { ${squadre.map((s) => 'wd:' + s.q).join(' ')} } ?a schema:about ?c; schema:isPartOf <https://en.wikipedia.org/>. }`)).map((x) => [squadre.find((s) => s.q === x.c).id, decodeURIComponent(x.a.split('/wiki/')[1]).replace(/_/g, ' ')]);
  const titoloSquadra = new Map(art.map(([id, t]) => [t, id]));
  const club = await pagine(art.map((x) => x[1]));
  const RUOLI = { GK: 'Portiere', DF: 'Difensore', MF: 'Centrocampista', FW: 'Attaccante' };
  const MESI = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
  const iso = (s) => { const m = s?.match(/(\d{1,2}) (\w+) (\d{4})/); return m && MESI[m[2]] ? `${m[3]}-${String(MESI[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
  // Le voci dei club cambiano nome ("SS Lazio" / "S.S. Lazio"): si confronta senza punti, sigle e anni.
  const nudo = (s) => s?.normalize('NFD').replace(/[\u0300-\u036f.]/g, '').replace(/\b(FC|AC|AS|SS|SSC|US|UC|CF|CFC|BC|SE|AFC|ACF|Calcio|18\d\d|19\d\d|Football Club)\b/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const perNudo = new Map([...[...titoloSquadra].map(([t, id]) => [nudo(t), id]), ...SQUADRE.flatMap((s) => [s.nome, ...s.alias].filter((a) => a.length > 4 && /^[A-Z]/.test(a)).map((a) => [nudo(a), s.id]))]);
  const idClub = (wiki) => { const t = testo(wiki); if (/\b(U\d\d|Under|Women|Primavera|Youth|Academy|Next Gen|Futuro| II| B)\b/.test(t)) return null; return titoloSquadra.get(collegamento(wiki)) ?? perNudo.get(nudo(collegamento(wiki) ?? t)) ?? perNudo.get(nudo(t)) ?? null; };

  const allenatori = {}, schede = new Map(), aggiornate = {};
  for (const [id, titolo] of art) {
    const { testo: w, agg } = club[titolo]; aggiornate[id] = agg;
    const box = campi(modelli(w, 'Infobox football club')[0] ?? '');
    const m = testo(box.manager || box['head coach'] || box.coach || box.mgrtitle && box.manager); allenatori[id] = m && !/vacant|tbd/i.test(m) ? m.replace(/\s*\(.*$/, '') : null;
    const sezioni = w.split(/^(?==+[^=\n]+=+\s*(?:<!--.*)?$)/m).map((s) => ({ t: s.match(/^=+\s*(.*?)\s*=+/)?.[1] ?? '', s }));
    let trovata = false;
    for (const { t, s } of sezioni) {
      const fuori = /out on loan|loaned out/i.test(t);
      const rosa = /(current|first[- ]team) squad|under contract/i.test(t) || (/^players$/i.test(t) && !trovata);
      if (!fuori && !rosa) continue;
      for (const g of modelli(s, 'fs player|football squad player')) {
        const c = campi(g); const pagina = collegamento(c.name), nome = testo(c.name).replace(/\s*\(.*\)$/, ''); if (!nome) continue;
        if (!fuori) trovata = true;
        const altro = testo(c.other), wikiAltro = c.other ?? '';
        const k = pagina ?? `${id}:${nome}`; const prec = schede.get(k);
        const daPrestito = altro.match(/on loan from (.+?)(?:,| until|$)/i), a = altro.match(/^\W*(?:at|on loan (?:at|to)) (.+?)(?:,| until|$)/i);
        const v = { pagina, nome, ruolo: RUOLI[c.pos?.trim().toUpperCase()] ?? null, nat: c.nat?.trim().slice(0, 3).toUpperCase() ?? null, fine: iso(altro) };
        if (fuori) { const dove = wikiAltro.match(/\[\[.*?\]\]/)?.[0] ?? a?.[1]; const dest = dove ? idClub(dove) : null;
          schede.set(k, { ...v, ...prec, fine: v.fine ?? prec?.fine, squadra: prec?.squadra ?? dest, squadraNome: prec?.squadraNome ?? (dest ? null : testo(dove)), numero: prec?.numero ?? null, prestito: true, prestitoDa: id }); continue; }
        const proprieta = daPrestito ? idClub(wikiAltro.slice(wikiAltro.search(/from/i)).match(/\[\[.*?\]\]/)?.[0] ?? daPrestito[1]) ?? daPrestito[1] : prec?.prestitoDa ?? null;
        schede.set(k, { ...prec, ...v, fine: v.fine ?? prec?.fine, squadra: id, squadraNome: null, numero: testo(c.no) || null, prestito: !!(daPrestito || prec?.prestito), prestitoDa: proprieta, capitano: /\bcaptain\b/i.test(altro) && !/vice/i.test(altro) });
      }
    }
    if (!trovata) console.warn('Rosa non trovata:', id);
  }

  const voci = await pagine([...schede.values()].map((s) => s.pagina).filter(Boolean), true);
  const ignote = new Set(), giocatori = [], visti = new Set();
  for (const s of schede.values()) {
    const p = voci[s.pagina] ?? {}; const b = campi(modelli(p.testo ?? '', 'Infobox football biography')[0] ?? '');
    const id = p.q ?? 'n' + s.nome.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase(); if (visti.has(id)) continue; visti.add(id);
    const nascita = (b.birth_date ?? '').match(/\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/);
    const carriera = [];
    for (let i = 1; i < 40; i++) {
      const c = testo(b['clubs' + i]); if (!c) continue;
      carriera.push({ squadra: c.replace(/^→\s*/, '').replace(/\s*\((loan|prestito)\)/i, ''), team: idClub(b['clubs' + i]), anni: testo(b['years' + i]).replace(/-/g, '–'), prestito: /→|\(loan\)/i.test(c), presenze: +testo(b['caps' + i]) || null, gol: testo(b['goals' + i]) === '' ? null : +testo(b['goals' + i]) || 0 });
    }
    const alt = (b.height ?? '').match(/(\d)[.](\d\d)/) ?? (b.height ?? '').match(/\bm\s*=\s*(\d)\.(\d+)/);
    giocatori.push({ id, nome: s.nome, completo: testo(b.fullname || b.full_name) || null, nato: nascita ? `${nascita[1]}-${nascita[2].padStart(2, '0')}-${nascita[3].padStart(2, '0')}` : null, naz: NAZIONI.get(s.nat) ?? (s.nat && ignote.add(s.nat), null), ruolo: s.ruolo, altezza: alt ? +(alt[1] + alt[2].padEnd(2, '0')) : null,
      squadra: s.squadra ?? null, squadraNome: s.squadraNome || null, numero: s.numero, capitano: !!s.capitano, prestito: s.prestito, prestitoDa: s.prestitoDa, prestitoFine: s.fine ?? null, pagina: p.titolo ?? null, carriera });
  }
  const conQ = giocatori.filter((g) => g.id.startsWith('Q'));
  for (let i = 0; i < conQ.length; i += 400) for (const x of await sparql(`SELECT ?p ?img WHERE { VALUES ?p { ${conQ.slice(i, i + 400).map((g) => 'wd:' + g.id).join(' ')} } ?p wdt:P18 ?img }`)) { const g = conQ.find((y) => y.id === x.p); g.foto ??= decodeURIComponent(x.img.split('/').pop()); }

  // Trasferimenti completati nelle sessioni passate, con rimando al comunicato.
  const sessioni = []; for (const [paese, s] of ['Italian', 'English'].flatMap((p) => ['summer 2025', 'winter 2025–26', 'summer 2026'].map((s) => [p, s]))) sessioni.push({ paese, s, pagina: `List of ${paese} football transfers ${s}` });
  const elenchi = await pagine(sessioni.map((x) => x.pagina)), movimenti = [];
  const perPagina = new Map(giocatori.filter((g) => g.pagina).map((g) => [g.pagina, g.id]));
  for (const { s, pagina } of sessioni) {
    const w = elenchi[pagina]?.testo; if (!w) { console.warn('manca', pagina); continue; }
    const note = new Map(); for (const m of w.matchAll(/<ref\s+name\s*=\s*"?([^">/]+?)"?\s*>([\s\S]*?)<\/ref>/g)) note.set(m[1].trim(), m[2]);
    for (const tab of w.split(/^\{\|/m).slice(1)) {
      let data = null, ripeti = 0;
      const corpo = tab.split(/^\|\}/m)[0]; const intest = corpo.split(/^\|-/m).find((r) => /^!/m.test(r)) ?? ''; if (!/moving|from|fee/i.test(intest)) continue;
      const conFine = /end date/i.test(intest); // tabella dei prestiti: inizio, fine, giocatore, da, a
      const resta = {}; // celle unite (rowspan)
      for (const riga of corpo.split(/^\|-.*$/m)) {
        if (/^!/m.test(riga)) continue;
        const celle = []; let liv = 0, cur = null;
        for (const l of riga.split('\n')) { if (/^\|(?![}-])/.test(l) && liv <= 0) { if (cur !== null) celle.push(cur); cur = l.slice(1); } else if (cur !== null) cur += '\n' + l; liv = ((cur ?? '').match(/\{\{/g)?.length ?? 0) - ((cur ?? '').match(/\}\}/g)?.length ?? 0); }
        if (cur !== null) celle.push(cur);
        const piatte = celle.flatMap((c) => c.split(/\|\|/)); if (!piatte.length) continue;
        const r = []; let k = 0;
        for (let col = 0; col < 5; col++) {
          if (resta[col]?.n > 0) { r.push(resta[col].v); resta[col].n--; continue; }
          let c = piatte[k++] ?? ''; const sp = c.match(/^[^|\[{]*rowspan\s*=\s*"?(\d+)"?[^|\[{]*\|(?!\|)/i); c = c.replace(/^\s*(?:(?:rowspan|align|style|scope|data-sort-value|colspan)\s*=\s*(?:"[^"]*"|\S+)\s*)+\|(?!\|)/i, '');
          if (sp) resta[col] = { n: +sp[1] - 1, v: c }; r.push(c);
        }
        let fine = null; if (conFine) { fine = iso(testo(r[1])); r.splice(0, 5, r[0], r[2], r[3], r[4], 'Loan' + (r[1].match(/<ref[\s\S]*$/)?.[0] ?? '')); }
        const dts = r[0].match(/\|(\d{4})\|(\d{1,2})\|(\d{1,2})/); const d = dts ? `${dts[1]}-${dts[2].padStart(2, '0')}-${dts[3].padStart(2, '0')}` : iso(testo(r[0]));
        const sn = r[1].match(/\{\{\s*sortname\s*\|([^|}]+)\|([^|}]+)(?:\|([^}]*))?\}\}/i);
        const nome = (sn ? `${sn[1]} ${sn[2]}` : testo((r[1].match(/\[\[[^\]]+\]\]/) ?? [r[1].replace(/\{\{\s*(flagicon|flagg?)[^}]*\}\}/gi, '').split('|').at(-1)])[0])).replace(/[{}]/g, '').replace(/\s*\(.*\)$/, '').trim();
        const pag = sn ? (sn[3] && !/=/.test(sn[3]) && sn[3].trim() ? sn[3].split('|')[0].trim() : /dab\s*=\s*([^|}]+)/.test(sn[3] ?? '') ? `${nome} (${sn[3].match(/dab\s*=\s*([^|}]+)/)[1].trim()})` : nome) : collegamento(r[1]);
        if (!d || !nome) continue;
        const da = idClub(r[2]), a = idClub(r[3]); if (!da && !a) continue;
        const costo = testo(r[4].replace(/\{\{\s*ntsh[^}]*\}\}/g, '')); const rif = r[4].match(/<ref\s+name\s*=\s*"?([^">/]+?)"?\s*\/>/g)?.map((x) => note.get(x.match(/name\s*=\s*"?([^">/]+?)"?\s*\/>/)[1].trim())).filter(Boolean) ?? [];
        if (!/undisclosed|loan|free|released|swap|nominal|[€£$]/i.test(costo)) continue; // riga letta male: meglio scartarla
        const link = [...(r[4] + rif.join(' ')).matchAll(/url\s*=\s*(https?:\/\/[^|\s}]+)/g)].map((m) => m[1])[0] ?? null;
        movimenti.push({ sessione: s, data: d, nome, player: perPagina.get(pag) ?? perPagina.get(nome) ?? null, da, daNome: testo(r[2]), a, aNome: testo(r[3]), costo, fine, riscatto: /name="loan"/.test(r[4]), link, nota: [...(r[4] + rif.join(' ')).matchAll(/title\s*=\s*([^|}]+)/g)].map((m) => testo(m[1])).join(' ').slice(0, 200) || null });
      }
    }
  }
  if (ignote.size) console.warn('codici nazione ignoti', [...ignote]);
    if (giocatori.length < 900) throw new Error(`Rose incomplete (${giocatori.length} giocatori): tengo quelle precedenti`);
    return { fonte: 'Wikipedia', data: new Date().toISOString().slice(0, 10), aggiornate, allenatori, giocatori, movimenti };
}
