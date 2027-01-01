// Prova l'app intera senza rete: database, raccolta, accessi, filtri, pannello. Con TEST_DATABASE_URL usa un PostgreSQL vero.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; else { delete process.env.DATABASE_URL; process.env.DATI_LOCALI = 'memoria'; }
Object.assign(process.env, { ADMIN_EMAIL: 'capo@prova.it', ADMIN_PASSWORD: 'password-capo', CODICE_INVITO: 'amici2027' }); delete process.env.APIFOOTBALL_KEY;
const { apriDb, chiudiDb, q, uno, impostazione } = await import('../src/db.js'); const { seminaBase, seminaArchivio } = await import('../src/motore/archivio.js'); const { elabora } = await import('../src/motore/raccolta.js'); const { creaAdmin } = await import('../src/utenti.js'); const { creaApp } = await import('../src/app.js'); const { serve } = await import('@hono/node-server'); const { sincronizza } = await import('../src/motore/apifootball.js');
let server, B, fonti; const ora = Date.now(); const v = (titolo, minFa, x = {}) => ({ guid: titolo, url: 'https://esempio.it/calciomercato/' + encodeURIComponent(titolo), titolo, sommario: '', immagine: null, data: new Date(ora - minFa * 60000), categorie: [], ...x });
function cliente() { let cookie = ''; return async (p, metodo = 'GET', dati, h = {}) => { const r = await fetch(B + p, { method: metodo, headers: { ...(dati !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...h }, body: dati !== undefined ? JSON.stringify(dati) : undefined }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { st: r.status, j, h: r.headers }; }; }
const capo = cliente(), amico = cliente(), anonimo = cliente();
before(async () => { await apriDb(); await seminaBase(); await seminaArchivio(); await creaAdmin(); await impostazione('ultimo_aggiornamento', new Date().toISOString()); fonti = Object.fromEntries((await q('select * from sources')).map((f) => [f.id, f])); const { app } = await creaApp(); await new Promise((ok) => { server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (i) => { B = `http://127.0.0.1:${i.port}/api`; ok(); }); }); });
after(async () => { server.close(); server.closeAllConnections?.(); await chiudiDb(); });

test('app privata: senza account non si legge nulla', async () => {
  for (const p of ['/home', '/news', '/operazioni', '/squadre/inter', '/cerca?q=inter', '/classifiche', '/admin/quadro', '/notifiche']) assert.equal((await anonimo(p)).st, 401, p);
  const s = (await anonimo('/stato')).j; assert.equal(s.privata, true); assert.equal(s.ultima, null); assert.equal((await anonimo('/registrati', 'POST', { email: 'a@b.it', nome: 'A', password: 'abcdefgh', codice: 'sbagliato' })).st, 400);
});
test('registrazione, accesso, permessi', async () => {
  let r = await amico('/registrati', 'POST', { email: 'Amico@Prova.it', nome: 'Amico', password: 'password1', codice: 'amici2027' }); assert.equal(r.st, 201); assert.match(r.h.get('set-cookie'), /HttpOnly; SameSite=Lax/i); assert.equal(r.j.utente.admin, false); assert.equal(JSON.stringify(r.j).includes('hash'), false);
  assert.equal((await anonimo('/registrati', 'POST', { email: 'amico@prova.it', nome: 'X', password: 'password1', codice: 'amici2027' })).st, 409); assert.equal((await anonimo('/accedi', 'POST', { email: 'amico@prova.it', password: 'no' })).st, 401); assert.equal((await capo('/accedi', 'POST', { email: 'capo@prova.it', password: 'password-capo' })).j.utente.admin, true);
  for (const [p, m, d] of [['/admin/quadro', 'GET'], ['/admin/utenti', 'GET'], ['/admin/news/1', 'PATCH', {}], ['/admin/fonti', 'POST', {}], ['/admin/aggiorna', 'POST', {}]]) assert.equal((await amico(p, m, d)).st, 403, p);
  assert.equal((await amico('/profilo', 'PATCH', { nome: 'X' }, { origin: 'https://cattivo.it' })).st, 403); assert.equal((await fetch(B + '/accedi', { method: 'POST', body: 'email=x' })).status, 415);
});
test('raccolta: niente doppioni, storico dei titoli, notizie unite', async () => {
  const sky = fonti['sky-mercato'], cds = fonti['corsport-mercato']; let r = await elabora(sky, [v('Yildiz nel mirino del PSG', 600)]); assert.equal(r.nuove, 1); r = await elabora(sky, [v('Yildiz nel mirino del PSG', 600)]); assert.equal(r.nuove, 0);
  const a = v('Juventus, Yildiz: contatti con il PSG per il trasferimento', 300, { guid: 'yy' }); await elabora(sky, [a]); r = await elabora(sky, [{ ...a, titolo: 'Juventus, Yildiz: nuovi contatti con il PSG per il trasferimento' }]); assert.deepEqual(r, { nuove: 0, aggiornate: 1 });
  const m = await uno(`select u.* from news_updates u join news n on n.id=u.news_id where n.guid='yy'`); assert.equal(m.prima, a.titolo); await elabora(cds, [v('Yildiz, contatti PSG-Juventus per il trasferimento', 250)]); assert.equal((await uno(`select count(distinct gruppo)::int as n from news where stato='corso'`)).n, 1);
});
test('un’operazione sale di stato con la prova, non torna indietro, e conserva tutto', async () => {
  const sky = fonti['sky-mercato']; const di = async () => uno(`select o.* from transactions o where sessione is null and giocatore like 'Kenan%' and a_team='psg'`);
  assert.equal((await di()).stato, 'corso'); await elabora(sky, [v('Yildiz al PSG, accordo raggiunto: domani le visite mediche', 120)]); assert.equal((await di()).stato, 'avanzata'); await elabora(sky, [v('Yildiz piace sempre al PSG', 100)]); assert.equal((await di()).stato, 'avanzata');
  await elabora(sky, [v('Yildiz al PSG è ufficiale: il comunicato', 30)]); const o = await di(); assert.equal(o.stato, 'ufficiale'); assert.equal(o.affidabilita, 'confermato'); assert.equal(o.da_team, 'juventus');
  const h = (await amico('/operazioni/' + o.id)).j; assert.deepEqual(h.storico.map((x) => x.stato_dopo), ['rumor', 'corso', 'avanzata', 'ufficiale']); assert.ok(h.storico.every((x) => x.fonte && x.url)); await elabora(sky, [v('Yildiz al PSG, salta l’affare', 5)]); assert.equal((await di()).stato, 'ufficiale');
});
test('il comunicato del club rende l’operazione verificata', async () => { await elabora(fonti['club-genoa'], [v('Yeboah ceduto al Potenza a titolo definitivo', 20)]); const o = await uno(`select * from transactions where sessione is null and da_team='genoa' order by id desc limit 1`); assert.equal(o.affidabilita, 'verificato'); assert.equal(o.a_nome, 'Potenza'); });
test('un prestito dichiarato resta prestito anche se un titolo non precisa la formula', async () => {
  const sky = fonti['sky-mercato'], di = () => uno(`select tipo,stato from transactions where sessione is null and giocatore like '%Pellegrini' and a_team='cagliari'`);
  await elabora(sky, [v('Pellegrini al Cagliari, accordo con la Roma per il prestito con diritto di riscatto', 90)]); await elabora(sky, [v('Roma, Pellegrini al Cagliari: accordo raggiunto', 80)]); await elabora(sky, [v('Pellegrini saluta la Roma, ufficiale al Cagliari', 70)]); assert.deepEqual({ ...(await di()) }, { tipo: 'prestito', stato: 'ufficiale' });
});
test('comunicato dal titolo fantasioso: vale il testo, e la formula arriva da un articolo precedente', async () => {
  const di = () => uno(`select o.*,l.formula from transactions o left join loans l on l.transaction_id=o.id where sessione is null and giocatore='Andrea Cambiaso' and a_team='genoa'`);
  await elabora(fonti['sky-mercato'], [v('Cambiaso saluta la Juventus, ufficiale al Genoa', 60)]); await elabora(fonti['club-genoa'], [v('C’è il colpo Cambiaso per la fascia', 50, { sommario: 'Genova – Genoa CFC comunica di aver definito con Juventus FC l’acquisizione, a titolo temporaneo con opzione […]' })]);
  await elabora(fonti['corsport-mercato'], [v('Cambiaso al Genoa, accordo con la Juve per il prestito con diritto di riscatto', 200)]); const o = await di(); assert.equal(o.tipo, 'prestito'); assert.equal(o.affidabilita, 'verificato'); assert.equal(o.formula, 'diritto'); assert.equal(o.da_team, 'juventus');
  await elabora(fonti['club-genoa'], [v('Genoa vs Monza, promo attive', 40, { sommario: 'Il Genoa CFC comunica che è in corso la prevendita dei biglietti' }), v('In bocca al lupo Messias', 39, { sommario: 'Il Genoa CFC comunica la cessione a titolo definitivo del calciatore Junior Messias alla società Spezia' })]); assert.equal((await uno(`select stato from news where titolo like 'Genoa vs Monza%'`)).stato, null);
  const m = await uno(`select * from transactions where sessione is null and giocatore like '%Messias%' order by id desc limit 1`); assert.equal(m.da_team, 'genoa'); assert.notEqual(m.a_team, 'genoa'); assert.equal(m.stato, 'ufficiale');
});
test('ogni filtro restituisce solo ciò che promette', async () => {
  const L = async (p) => (await amico(p)).j.righe; for (const s of ['ufficiale', 'rumor', 'corso', 'avanzata']) { const r = await L('/operazioni?stato=' + s); assert.ok(r.every((x) => x.stato === s)); } assert.ok((await L('/operazioni?stato=trattativa')).every((x) => ['avanzata', 'corso'].includes(x.stato)));
  let r = await L('/operazioni?squadra=napoli&direzione=entrata&stato=ufficiale'); assert.ok(r.length > 3 && r.every((x) => x.a?.id === 'napoli')); r = await L('/operazioni?squadra=napoli&direzione=uscita'); assert.ok(r.length > 3 && r.every((x) => x.da?.id === 'napoli'));
  r = await L('/operazioni?sessione=Estate%202026&dal=2026-08-01&al=2026-08-10'); assert.ok(r.length && r.every((x) => x.annuncio >= '2026-08-01' && x.annuncio <= '2026-08-10')); r = await L('/operazioni?q=yildiz'); assert.ok(r.length && r.every((x) => /Yıldız/.test(x.giocatore)));
  assert.ok((await L('/news?fonte=Corriere%20dello%20Sport')).every((x) => x.fonte === 'Corriere dello Sport')); assert.ok((await L('/news?squadra=psg')).every((x) => x.squadre.some((s) => s.id === 'psg'))); assert.ok((await L('/prestiti?vista=obbligo')).every((x) => x.formula === 'obbligo')); assert.ok((await L('/prestiti?vista=rientrati')).every((x) => x.rientrato));
  const sc = (await amico('/prestiti?vista=scadenza')).j.persone; assert.ok(sc.length > 50); assert.deepEqual(sc.map((x) => x.prestito_fine), sc.map((x) => x.prestito_fine).toSorted()); for (const p of ['/news?prima=x_1', '/news?prima=2026-01-01_9;drop', "/news?q=%27%20or%201=1--", '/operazioni?salta=-5&stato=boh', '/news?dal=2026-99-99', '/operazioni?dal=x', '/prestiti?vista=boh', '/news?q=%25']) assert.equal((await amico(p)).st, 200, p);
});
test('pagine: niente notizie ripetute scorrendo', async () => { const visti = new Set(); let c = null, giri = 0; do { const j = (await amico('/operazioni?sessione=Estate%202026' + (c ? '&salta=' + c : ''))).j; for (const x of j.righe) { assert.ok(!visti.has(x.id)); visti.add(x.id); } c = j.prossima; } while (c && ++giri < 5); assert.ok(visti.size > 100); });
test('squadre e giocatori completi', async () => { const s = (await amico('/squadre')).j; assert.equal(s.length, 37); for (const t of s) { const x = (await amico('/squadre/' + t.id)).j; assert.ok(x.rosa.length >= 20, `${t.id}: ${x.rosa.length}`); assert.ok(x.allenatore, t.id); } const p = (await amico('/giocatori/Q21484126')).j; assert.equal(p.nome, 'Lautaro Martínez'); assert.equal(p.nazionalita, 'Argentina'); assert.ok(p.carriera.length); assert.equal(p.valore, null); });
test('preferiti, notifiche, profilo', async () => {
  assert.equal((await amico('/preferiti/team/inter', 'PUT', {})).st, 200); assert.equal((await amico('/preferiti/team/inesistente', 'PUT', {})).st, 404); assert.equal((await amico('/preferiti/constructor/x', 'PUT', {})).st, 404);
  await elabora(fonti['sky-mercato'], [v('Koopmeiners alla Roma è ufficiale: il comunicato', 3), v('Barella al Chelsea, accordo raggiunto: domani le visite mediche', 2)]); let n = (await amico('/notifiche')).j.righe; assert.equal(n.length, 1); assert.match(n[0].titolo, /^BOMBA DI MERCATO: Nicolò Barella/);
  await amico('/profilo', 'PATCH', { notifiche: { soloPreferite: false, ufficiale: true } }); await elabora(fonti['sky-mercato'], [v('Dimarco al Milan è ufficiale: il comunicato', 1)]); n = (await amico('/notifiche')).j.righe; assert.equal(n.length, 2); assert.match(n[0].titolo, /^CESSIONE UFFICIALE/);
  assert.equal((await amico('/push', 'POST', { iscrizione: { endpoint: 'https://169.254.169.254/x', keys: { p256dh: 'a', auth: 'b' } } })).st, 400); assert.equal((await amico('/profilo', 'PATCH', { attuale: 'sbagliata', nuova: 'nuovissima' })).st, 400); assert.equal((await amico('/profilo', 'PATCH', { attuale: 'password1', nuova: 'nuovissima' })).st, 200); assert.equal((await amico('/preferiti')).j.squadre[0].id, 'inter');
});
test('rose sfogliabili e fantacalcio', async () => {
  const r = (await amico('/rose')).j; assert.equal(r.length, 37); assert.ok(r.every((t) => t.giocatori.length >= 20)); const id = (sq, n) => r.find((t) => t.id === sq).giocatori.find((p) => p.nome.includes(n)).id;
  const barella = id('inter', 'Barella'), lautaro = id('inter', 'Lautaro'), inglese = r.find((t) => t.id === 'arsenal').giocatori[0].id;
  for (const x of [barella, lautaro, lautaro]) assert.equal((await amico('/fanta/' + x, 'PUT', {})).st, 200); assert.equal((await amico('/fanta/' + inglese, 'PUT', {})).st, 404); assert.equal((await amico('/fanta/boh', 'PUT', {})).st, 404); assert.equal((await anonimo('/fanta')).st, 401);
  const f = (await amico('/fanta')).j.giocatori; assert.equal(f.length, 2); assert.equal(f[0].id, barella); assert.ok(f[0].partenza.perc >= 80); assert.match(f[0].partenza.motivi[0].testo, /Trattativa avanzata: Chelsea/); assert.ok(f[1].partenza.perc < 20); assert.deepEqual((await capo('/fanta')).j.giocatori, []);
  assert.ok((await amico('/giocatori/' + barella)).j.partenza.perc >= 80); assert.equal((await amico('/giocatori/' + inglese)).j.partenza, null);
  // Gli avvisi arrivano anche per chi è nella rosa del fantacalcio, senza seguire la squadra.
  await amico('/profilo', 'PATCH', { notifiche: { soloPreferite: true, interesse: true } }); const avvisi = async () => (await amico('/notifiche')).j.righe.length, prima = await avvisi(), loca = id('juventus', 'Locatelli');
  await elabora(fonti['sky-mercato'], [v('Locatelli nel mirino del Chelsea', 2)]); assert.equal(await avvisi(), prima); await amico('/fanta/' + loca, 'PUT', {}); await elabora(fonti['sky-mercato'], [v('Locatelli nel mirino del Tottenham', 1)]); assert.equal(await avvisi(), prima + 1); await amico('/fanta/' + loca, 'DELETE', {});
  await amico('/fanta/' + lautaro, 'DELETE', {}); assert.equal((await amico('/fanta')).j.giocatori.length, 1);
});
test('pannello: correzioni tracciate, niente ufficiale senza comunicato', async () => {
  const o = await uno(`select * from transactions where giocatore like 'Nicolò Barella' and sessione is null`); assert.equal((await capo('/admin/operazioni/' + o.id, 'PATCH', { stato: 'ufficiale' })).st, 400); assert.equal((await capo('/admin/operazioni/' + o.id, 'PATCH', { stato: 'sfumata', nota: 'Smentita del club' })).st, 200); const d = (await amico('/operazioni/' + o.id)).j; assert.equal(d.stato, 'sfumata'); assert.equal(d.storico.at(-1).nota, 'Smentita del club'); assert.equal(d.storico.at(-1).autore, 'amministratore');
  const n = (await capo('/admin/news?q=barella')).j[0]; assert.equal((await capo('/admin/news/' + n.id, 'PATCH', { titolo: 'Titolo corretto' })).st, 200); assert.equal((await amico('/news/' + n.id)).j.modifiche[0].prima, n.titolo); await capo('/admin/news/' + n.id, 'PATCH', { nascosta: true }); assert.equal((await amico('/news/' + n.id)).st, 404);
  for (const url of ['http://localhost/x', 'https://127.0.0.1/x', 'https://[::1]/f', 'https://169.254.169.254/latest', 'file:///etc/passwd']) assert.notEqual((await capo('/admin/fonti', 'POST', { nome: 'x', url })).st, 201, url);
  assert.equal((await capo('/admin/giocatori/Q21484126', 'PATCH', { valore: '85 milioni' })).st, 400); assert.equal((await capo('/admin/giocatori/Q21484126', 'PATCH', { valore: '85 milioni', valore_fonte: 'Fonte X', valore_data: '2026-12-01' })).st, 200); assert.equal((await amico('/giocatori/Q21484126')).j.valore_fonte, 'Fonte X');
  const a = (await uno(`select id from news where titolo like 'Dimarco%'`)).id, b = (await uno(`select id from news where titolo like 'Koopmeiners%'`)).id; assert.equal((await capo('/admin/unisci', 'POST', { tieni: a, unisci: b })).st, 200); assert.equal((await amico('/news/' + a)).j.altre.length, 1); await capo(`/admin/news/${b}/separa`, 'POST', {}); assert.equal((await amico('/news/' + a)).j.altre.length, 0); assert.equal((await capo('/admin/doppioni')).st, 200); assert.equal((await capo('/admin/quadro')).j.conti.utenti, 2);
  const u = (await capo('/admin/utenti')).j.find((x) => x.email === 'amico@prova.it'); await capo('/admin/utenti/' + u.id, 'PATCH', { attivo: false }); assert.equal((await amico('/home')).st, 401); await capo('/admin/utenti/' + u.id, 'PATCH', { attivo: true }); assert.equal((await capo('/admin/utenti/' + u.id, 'DELETE', {})).st, 200);
});
test('stemmi e foto da API-Football (risposta simulata del servizio)', async () => {
  assert.equal(await sincronizza(), null); process.env.APIFOOTBALL_KEY = 'finta'; let n = 0; const chiedi = async (u) => { n++; const e = new URL(u); const response = e.pathname === '/teams' ? [{ team: { id: 505, name: e.searchParams.get('search'), country: 'Italy', national: false, logo: 'https://media.api-sports.io/football/teams/505.png' } }] : [{ players: [{ id: 1, name: 'L. Martínez', photo: 'https://media.api-sports.io/football/players/1.png' }] }]; return new Response(JSON.stringify({ errors: [], response })); };
  await sincronizza({ chiedi, pausa: 0, massimo: 200 }); assert.ok(n <= 90); assert.equal((await uno(`select logo from teams where id='inter'`)).logo, 'https://media.api-sports.io/football/teams/505.png'); await sincronizza({ chiedi: async () => new Response(JSON.stringify({ errors: { token: 'chiave errata' }, response: [] })), pausa: 0 }); delete process.env.APIFOOTBALL_KEY;
});

test('su Render il blocco dei tentativi vale per il singolo telefono, non per tutti', async () => {
  process.env.RENDER = 'true';
  try {
    const prova = (ip, n) => fetch(B + '/accedi', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, 'x-forwarded-for': `${ip}, 172.70.0.1` }, body: JSON.stringify({ email: `nessuno${ip}-${n}@prova.it`, password: 'sbagliata' }) }).then((r) => r.status);
    const a = []; for (let i = 0; i < 11; i++) a.push(await prova('203.0.113.7', i));
    assert.deepEqual([a[9], a[10]], [401, 429]); assert.equal(await prova('203.0.113.8', 0), 401);
  } finally { delete process.env.RENDER; }
});

test('il distintivo delle notifiche è una sagoma trasparente servita come immagine', async () => {
  const r = await fetch(B.replace('/api', '/distintivo.png')); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png');
  const b = Buffer.from(await r.arrayBuffer()); assert.equal(b[25], 6, 'serve un PNG con trasparenza'); assert.match(await (await fetch(B.replace('/api', '/sw.js'))).text(), /badge: '\/distintivo\.png'/);
});

test('il service worker porta l’impronta dell’interfaccia e conserva solo file che esistono', async () => {
  const R = B.replace('/api', ''), sw = await (await fetch(R + '/sw.js')).text(); assert.match(sw, /tabellone-[0-9a-f]{12}'/); assert.doesNotMatch(sw, /__VERSIONE__/);
  for (const f of sw.match(/const FILE = \[(.*?)\]/)[1].split(',').map((x) => x.trim().slice(1, -1))) assert.equal((await fetch(R + f)).status, 200, f);
});

test('"a un passo dal" un club, senza altre parole di mercato: chi segue la squadra riceve l’avviso, una volta sola', async () => {
  const sky = fonti['sky-mercato'], avvisi = () => q(`select n.titolo,n.tipo from notifications n join users u on u.id=n.user_id where u.email='capo@prova.it' and n.titolo like '%alhano%'`);
  assert.equal((await capo('/preferiti/team/inter', 'PUT')).st, 200); assert.equal((await avvisi()).length, 0);
  const t = { url: 'https://esempio.it/serie-a/calhanoglu-passo' }; await elabora(sky, [v('Inter, Calhanoglu si allena ma è a un passo dal Chelsea', 6, t)]); const a = await avvisi(); assert.equal(a.length, 1); assert.equal(a[0].tipo, 'bomba');
  await elabora(sky, [v('Calhanoglu, conferme: a un passo dal Chelsea', 3, { url: t.url + '-2' })]); assert.equal((await avvisi()).length, 1);
});

test('affare avanzato con il giocatore non chiaro: avviso con il titolo, una volta sola, senza attribuire nomi', async () => {
  const sky = fonti['sky-mercato'], cds = fonti['corsport-mercato'], utente = `(select id from users where email='capo@prova.it')`; const avvisi = () => q(`select tipo,titolo,testo,url from notifications where user_id=${utente} and url like '/news/%' order by id`);
  const op = async () => (await uno('select count(*)::int as n from transactions where sessione is null')).n; const prima = await op();
  await elabora(sky, [v('Parma scatenato, dopo Zwarts arriva anche Zanotti. Accordo col Lugano', 9)]); assert.equal((await avvisi()).length, 0, 'squadra non seguita');
  assert.equal((await capo('/preferiti/team/parma', 'PUT')).st, 200);
  await elabora(sky, [v('Parma, colpo in attacco: in arrivo Joel Zwarts dal CSKA Sofia', 8)]); let a = await avvisi(); assert.equal(a.length, 1); assert.equal(a[0].tipo, 'bomba'); assert.match(a[0].titolo, /Parma$/); assert.match(a[0].testo, /^Parma, colpo in attacco/);
  await elabora(cds, [v('Parma scatenato, dopo Zwarts arriva anche Zanotti. Accordo col Lugano per 3 milioni', 7)]); assert.equal((await avvisi()).length, 2, 'Zanotti è una novità');
  await elabora(cds, [v('Visite mediche per Zanotti, il Parma aspetta la firma', 6)]); await elabora(sky, [v('Zwarts in Italia: visite mediche per il Parma', 5)]); assert.equal((await avvisi()).length, 2, 'già detto');
  await elabora(sky, [v('Parma, interessa Rossini: primi contatti', 4)]); assert.equal((await avvisi()).length, 2, 'le voci senza un nome certo non avvisano');
  await elabora(sky, [v('Parma, visite mediche per Verdini', 60 * 8)]); assert.equal((await avvisi()).length, 2, 'notizie vecchie: nessun avviso');
  assert.equal(await op(), prima, 'nessuna scheda inventata'); assert.equal((await capo('/news/' + a[0].url.split('/').pop())).st, 200);
});
