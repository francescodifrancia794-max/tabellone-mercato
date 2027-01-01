import { pulisciIndirizzo } from '../src/db.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifica } from '../src/motore/classifica.js';
import { leggiFeed } from '../src/motore/feed.js';
import { leggiData, pulisci, accorcia, parole, somiglianza } from '../src/motore/testo.js';
import { creaIndice, trovaSquadre, trovaGiocatori, nomeNuovo, nomiCitati } from '../src/motore/riconosci.js';
import { ricavaMossa, costoDa, contrattoDa, versoClub, aUnPasso } from '../src/motore/operazioni.js';
import { tipoAvviso } from '../src/motore/notifiche.js';
import { urlPulito } from '../src/motore/raccolta.js';
import { SQUADRE } from '../dati/squadre.js';
import { FONTI } from '../dati/fonti.js';

const g = (id, nome, team_id, prestito_da = null) => ({ id, nome, team_id, prestito_da });
const ix = creaIndice(SQUADRE, [g('1', 'Lorenzo Lucca', 'napoli'), g('2', 'Artem Dovbyk', 'bologna', 'roma'), g('3', 'Federico Chiesa', 'liverpool'), g('4', 'Alex Amorim', 'genoa'), g('5', 'Kenan Yıldız', 'juventus'), g('6', 'Lautaro Martínez', 'inter'), g('7', 'Josep Martínez', 'inter'), g('8', 'Gvidas Gineitis', 'torino'), g('9', 'Lorenzo Insigne', 'sampdoria'), g('10', 'Marco Festa', 'cremonese'), g('11', 'Virgil van Dijk', 'liverpool'), g('12', 'Kevin De Bruyne', 'napoli'), g('13', 'Hakan Çalhanoğlu', 'inter')], ['Ruben Amorim']);
const M = (titolo, x = {}) => classifica({ titolo, url: 'https://x.it/calciomercato/a', ...x });
const sq = (t) => trovaSquadre(t, ix).map((s) => s.id); const gi = (t) => trovaGiocatori(t, ix, sq(t)).map((x) => x.g.nome);
const mossa = (titolo, x = {}) => { const c = M(titolo, x); return { c, m: ricavaMossa({ titolo, ...c, squadre: trovaSquadre(titolo, ix), giocatori: trovaGiocatori(titolo, ix, [...sq(titolo), ...(x.team ? [x.team] : [])]), squadraFonte: x.team ?? null, ix }) }; };

test('ufficiale solo quando il titolo lo afferma', () => {
  assert.equal(M("André al Napoli, è ufficiale: la nota del club").stato, 'ufficiale'); assert.equal(M('Lucca al Genoa: il comunicato ufficiale').stato, 'ufficiale');
  for (const t of ['Lucca al Genoa è ufficiale?', 'Lucca-Genoa, manca solo l’ufficialità', "Per il Napoli è il giorno di André: subito le visite mediche a Roma e poi l’annuncio ufficiale", 'Lucca: "Il mio passaggio al Genoa è ufficiale"', 'Lucca al Genoa non è ufficiale', 'Attesa per Lucca: domani il comunicato ufficiale']) assert.notEqual(M(t).stato, 'ufficiale', t);
});
test('trattative, rumor, sfumate e semplici notizie', () => {
  assert.equal(M('Roma, ultimi dettagli per prestito Dovbyk al Valencia').stato, 'avanzata'); assert.equal(M('PSV, passi in avanti per De Bruyne').stato, 'corso'); assert.equal(M('Yildiz nel mirino del PSG').stato, 'rumor');
  assert.equal(M('Dovbyk, sfuma il trasferimento al Valencia').stato, 'sfumata'); assert.equal(M('Cosa cambia nel calciomercato dal 2027').stato, null); assert.equal(M("Milan, Amorim: \"Obiettivo scudetto\"").stato, null);
  assert.notEqual(M('Now not the time for Shaw contract talks').stato, 'corso'); assert.equal(M('Dovbyk al Valencia: accordo trovato?').stato, 'rumor');
  for (const t of ['Calciomercato, le ultime news di oggi in diretta live', 'Calciomercato 2027, tutte le news di martedì 29 dicembre', '🚨 OFFER TO REAL! ARSENAL BID IN! NUSA PLAN! VINI: THE TRUTH!']) assert.equal(M(t).stato, null, t); assert.equal(M('Napoli, idea Mastantuono: le news di oggi di calciomercato').stato, 'rumor'); assert.equal(M('Gineitis, nuovi contatti ma non solo').stato, 'corso'); assert.equal(M('Farke signs new Leeds deal until 2029').tipo, 'rinnovo'); assert.equal(M('Kerr rejoins Chelsea', { categorie: ["Women's football"] }).mercato, false);
  assert.equal(M("Endrick, lungo stop! L'infortunio è serio: cambiano i piani mercato del Milan").mercato, false); assert.equal(M('Fiorentina, Antonello è il nuovo amministratore delegato: è ufficiale').stato, null);
});
test('le formule del prestito non vengono inventate', () => {
  assert.equal(M('Vitik al Gladbach in prestito secco: domani le visite mediche').formula, 'secco'); assert.equal(M('Ufficiale: Lucca in prestito con obbligo di riscatto').formula, 'obbligo'); assert.equal(M('Ufficiale: Lucca in prestito con diritto di riscatto e controriscatto').formula, 'controriscatto');
  const r = M('Ufficiale: Lucca al Genoa in prestito'); assert.equal(r.tipo, 'prestito'); assert.equal(r.formula, null);
});
test('squadre e giocatori: nessuna attribuzione nel dubbio', () => {
  assert.deepEqual(sq('Inter-Real Betis'), ['inter', 'betis']); assert.deepEqual(sq('Real Sociedad e Real'), ['real-sociedad', 'real-madrid']); assert.deepEqual(sq('Hull City in campo'), []); assert.deepEqual(sq('Inter Miami su Messi'), ['inter-miami']); assert.deepEqual(sq('Inter Women in campo'), []);
  assert.deepEqual(gi('La chiesa di San Siro'), []); assert.deepEqual(gi('Liverpool, Chiesa resta'), ['Federico Chiesa']); assert.deepEqual(gi("Milan, Amorim: 'Crescere'"), []); assert.deepEqual(gi('Inter, Martinez para tutto'), []); assert.deepEqual(gi('Lautaro Martinez segna'), ['Lautaro Martínez']);
  assert.deepEqual(gi('Calhanoglu e Van Dijk'), ['Hakan Çalhanoğlu', 'Virgil van Dijk']);
});
test('giocatori nuovi solo in frasi chiare', () => { assert.equal(nomeNuovo('André al Napoli, è ufficiale', ix), 'André'); assert.equal(nomeNuovo('Deket si avvicina alla Lazio', ix), 'Deket'); assert.equal(nomeNuovo('Mercato al via', ix), null); assert.equal(nomeNuovo('Ufficiale al Napoli', ix), null); assert.equal(nomeNuovo('Roma al lavoro', ix), null); });
test('direzione del trasferimento', () => {
  let { m } = mossa('Lucca saluta il Napoli, ufficiale al Genoa'); assert.equal(m.da, 'napoli'); assert.equal(m.a, 'genoa'); ({ m } = mossa('Roma, ultimi dettagli per prestito Dovbyk al Valencia')); assert.equal(m.da, 'roma'); assert.equal(m.a, 'valencia');
  ({ m } = mossa('Bologna-Torino, previsti nuovi contatti per Gineitis')); assert.equal(m.da, 'torino'); assert.equal(m.a, 'bologna'); ({ m } = mossa('Insigne prolunga il contratto con la Sampdoria fino al 2028', { team: 'sampdoria', categoriaFonte: 'club' })); assert.equal(m.a, 'sampdoria');
  ({ m } = mossa('Marco Festa ceduto alla Dolomiti Bellunesi', { team: 'cremonese', categoriaFonte: 'club' })); assert.equal(m.da, 'cremonese'); assert.equal(m.a, null); assert.equal(m.aNome, 'Dolomiti Bellunesi');
  assert.equal(mossa('Yildiz, la Juve aspetta').m, null); assert.equal(mossa('Lucca piace a Roma, Milan e Juve').m, null);
});
test('un titolo con più giocatori non crea un trasferimento inventato', () => { assert.equal(M('Da Chiesa a De Bruyne, calciomercato nel vivo: il desiderio di Allegri e le mosse della Roma').stato, null); for (const t of ['Dal Napoli al Genoa: Lucca è ufficiale', 'Lucca al Genoa è ufficiale']) assert.equal(M(t).stato, 'ufficiale', t); assert.notEqual(M('Lucca al Genoa non è ufficiale').stato, 'ufficiale'); });
test('cifre e contratti solo se scritti', () => { assert.equal(costoDa('offrono 4 milioni più 1 di bonus'), '4 milioni più 1 di bonus'); assert.equal(costoDa('€20m deal'), '€20m'); assert.equal(costoDa('Lucca al Genoa'), null); assert.equal(contrattoDa('contratto fino al 30 giugno 2029'), 2029); assert.equal(contrattoDa('resta fino al termine'), null); });
test('feed: date, entità, immagini, righe non valide', () => {
  const ora = Date.UTC(2027, 0, 1, 15); assert.equal(+leggiData('ven, 01 gen 2027 12:40:34 GMT', ora), Date.UTC(2027, 0, 1, 12, 40, 34)); assert.equal(+leggiData('Fri, 01 Jan 2027 14:15:00 +0100', ora), Date.UTC(2027, 0, 1, 13, 15)); assert.equal(leggiData('boh'), null); assert.equal(leggiData('2030-01-01', ora), null);
  const r = leggiFeed(`<rss><channel><item><title>L&amp;#039;Inter &lt;b&gt;su&lt;/b&gt; Rossi</title><link>https://x.it/a</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate><description><![CDATA[<img src="http://x.it/f.jpg"><script>alert(1)</script><p>Testo &egrave; qui</p>]]></description></item><item><title>Senza data</title><link>https://x.it/b</link></item><item><title>Link cattivo</title><link>javascript:alert(1)</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item></channel></rss>`, { adesso: ora });
  assert.equal(r.length, 1); assert.equal(r[0].titolo, "L'Inter su Rossi"); assert.equal(r[0].sommario, 'Testo è qui'); assert.equal(r[0].immagine, 'https://x.it/f.jpg'); assert.throws(() => leggiFeed('<html><body>errore</body></html>'));
});
test('testi: pulizia, riassunto corto, somiglianza', () => { assert.equal(pulisci('a&nbsp;&#8211; b'), 'a – b'); assert.ok(accorcia('parola '.repeat(100)).length <= 221); assert.ok(somiglianza(parole('Napoli, André è in Italia: oggi le visite mediche'), parole('Napoli, André in Italia per le visite mediche')) > .5); assert.ok(somiglianza(parole('Lautaro rinnova con Inter'), parole('Milan, vittoria a Monza')) < .2); assert.equal(urlPulito('https://x.it/a?utm_source=rss&id=3#z'), 'https://x.it/a?id=3'); });
test('avvisi: il tipo dipende dalla squadra seguita', () => { const o = { stato: 'ufficiale', tipo: 'acquisto', da_team: 'napoli', a_team: 'genoa' }; assert.equal(tipoAvviso(o, new Set(['genoa'])), 'ufficiale'); assert.equal(tipoAvviso(o, new Set(['napoli'])), 'cessione'); assert.equal(tipoAvviso({ ...o, tipo: 'prestito' }, new Set()), 'prestito'); assert.equal(tipoAvviso({ ...o, stato: 'rumor' }, new Set()), 'interesse'); assert.equal(tipoAvviso({ ...o, stato: 'sfumata' }, new Set()), null); });
test('elenchi di base coerenti', () => { assert.equal(new Set(SQUADRE.map((s) => s.id)).size, SQUADRE.length); assert.equal(SQUADRE.filter((s) => s.campionato === 'Serie A').length, 20); const ids = new Set(SQUADRE.map((s) => s.id)); for (const f of FONTI) { assert.match(f.url, /^https:/); if (f.team_id) assert.ok(ids.has(f.team_id)); } for (const n of ['Inter', 'Milan', 'Juventus', 'Napoli', 'Roma', 'Lazio', 'Atalanta', 'Fiorentina', 'Bologna', 'Torino', 'Genoa', 'Sampdoria', 'Udinese', 'Cagliari', 'Parma', 'Como', 'Lecce', 'Verona', 'Sassuolo', 'Cremonese', 'Real Madrid', 'Barcellona', 'Atlético Madrid', 'Manchester City', 'Manchester United', 'Liverpool', 'Arsenal', 'Chelsea', 'Tottenham', 'Bayern Monaco', 'Borussia Dortmund', 'Bayer Leverkusen', 'PSG', 'Olympique Marsiglia']) assert.ok(SQUADRE.some((s) => s.nome === n && s.principale), n); });

test('errori trovati sulle notizie vere', () => {
  const ix2 = creaIndice(SQUADRE, [g('a', 'Vitinha', 'psg'), g('b', 'Vitinha', 'genoa'), g('c', 'Gianluca Rossi', 'genoa'), g('d', 'Alessio Cacciamani', 'torino')], ['Daniele De Rossi']); const tr = (t, ctx = []) => trovaGiocatori(t, ix2, trovaSquadre(t, ix2).map((x) => x.id), ctx).map((x) => x.g.id);
  assert.deepEqual(tr('Vitinha al Cagliari: la trattativa con De Rossi e quella sfida con il Genoa'), ['b']); assert.deepEqual(tr('Toro, piace Cimignani: contatti per il Cacciamani del Lugano'), []); assert.deepEqual(tr('Torino, piace Cimignani: contatti per il Cacciamani del Lugano'), []); assert.deepEqual(tr('Torino, contatti per Cacciamani'), ['d']);
  assert.deepEqual(tr('Vitinha verso il Cagliari'), []); assert.deepEqual(tr('Vitinha verso il Cagliari', ['genoa', 'udinese']), ['b']); assert.deepEqual(tr('Vitinha verso il Cagliari', ['genoa', 'psg']), []);
  const vc = (t, i) => versoClub(t, trovaGiocatori(t, i, trovaSquadre(t, i).map((x) => x.id), ['genoa']), trovaSquadre(t, i)); assert.equal(vc('Vitinha verso il Cagliari: prestito', ix2), true); assert.equal(vc('Genoa verso il Cagliari: le scelte', ix2), false); assert.equal(vc('Lucca verso il Napoli', ix), false);
});

test('indirizzo del database accettato anche se incollato con il comando psql', () => {
  const u = 'postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
  for (const v of [u, ` ${u}\n`, `psql '${u}'`, `"${u}"`]) assert.equal(pulisciIndirizzo(v), u);
  assert.equal(pulisciIndirizzo('password'), ''); assert.equal(pulisciIndirizzo(undefined), '');
});

test('"a un passo dal Valencia" è una trattativa verso il Valencia; una classifica o un record no', () => {
  const ixP = creaIndice(SQUADRE, [g('do', 'Artem Dovbyk', 'bologna', 'roma'), g('fe', 'Lewis Ferguson', 'bologna'), g('la', 'Lautaro Martínez', 'inter'), g('ke', 'Moise Kean', 'fiorentina')]);
  const leggi = (t) => { const sq = trovaSquadre(t, ixP), gi = trovaGiocatori(t, ixP, sq.map((x) => x.id), []); const c = classifica({ titolo: t, indizio: aUnPasso(t, gi, sq) }); return { c, m: c.stato && gi.length === 1 ? ricavaMossa({ titolo: t, ...c, squadre: sq, giocatori: gi, ix: ixP }) : null }; };
  const d = leggi('Dovbyk torna in campo ma è a un passo dal Valencia'); assert.equal(d.c.stato, 'avanzata'); assert.equal(d.m.a, 'valencia'); assert.equal(d.m.da, 'bologna');
  const k = leggi('Fiorentina, Kean vicinissimo al Napoli'); assert.equal(k.c.stato, 'avanzata'); assert.equal(k.m.a, 'napoli'); assert.equal(k.m.da, 'fiorentina');
  for (const t of ['Lautaro trascina l’Inter a un passo dal Napoli', 'Lautaro a un passo dal record', 'Napoli a un passo dal Milan in classifica', 'Ferguson torna a disposizione. Bologna a un passo dal Como', 'Lautaro a un passo dal gol contro il Milan']) assert.equal(leggi(t).c.stato, null, t);
  assert.notEqual(leggi('Fiorentina, Kean non è a un passo dal Napoli').c.stato, 'avanzata'); assert.notEqual(leggi('Fiorentina, Kean a un passo dal Napoli?').c.stato, 'avanzata');
});

test('nomi citati: servono a non ripetere un avviso, senza club e luoghi', () => {
  const n = (t) => [...nomiCitati(t, trovaSquadre(t, ix))].join(); assert.equal(n('Parma scatenato, dopo Zwarts arriva anche Zanotti. Accordo col Lugano per 3 milioni più bonus'), 'zwarts,zanotti');
  assert.equal(n('Parma, colpo in attacco: in arrivo Joel Zwarts dal CSKA Sofia'), 'joel,zwarts'); assert.equal(n('André in Italia: visite mediche a Roma e poi la firma con il Napoli'), 'andre'); assert.equal(n("Calcio: il Napoli ufficializza l'acquisto di André"), 'andre');
});
