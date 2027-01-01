import { Hono } from 'hono';
import { q, uno, impostazione, conServer } from './db.js';
import { Errore, corpo, numero } from './app.js';
import { aggiorna, staAggiornando } from './motore/raccolta.js';
import { aggiornaRose } from './motore/archivio.js';
import { scarica, leggiFeed } from './motore/feed.js';
import { livello } from './motore/operazioni.js';
import { parole, somiglianza, piano } from './motore/testo.js';
import * as API from './motore/apifootball.js';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const admin = new Hono();
admin.use(async (c, next) => { if (c.get('utente')?.ruolo !== 'admin') throw new Errore('Riservato all\'amministratore', 403); await next(); });
const STATI = ['ufficiale', 'avanzata', 'corso', 'rumor', 'sfumata'], FORMULE = ['secco', 'diritto', 'obbligo', 'controriscatto'];
const t = (v, max) => { const s = typeof v === 'string' ? v.trim().slice(0, max) : ''; return s || null; };
const data = (v) => { if (v === null || v === '') return null; if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(+new Date(v))) throw new Errore('Data non valida'); return v; };
const collegamento = (v) => { if (!v) return null; try { const u = new URL(v); if (/^https?:$/.test(u.protocol)) return u.href; } catch { /* sotto */ } throw new Errore('Il link non è valido'); };

admin.get('/quadro', async (c) => {
  const [fonti, log, conti, operaz] = await Promise.all([q(`select s.*,(select count(*)::int from news n where n.source_id=s.id) as notizie,(select max(pubblicata) from news n where n.source_id=s.id) as ultima from sources s order by attiva desc,categoria,nome`),
    q('select l.*,s.nome from fetch_log l left join sources s on s.id=l.source_id where not l.ok order by l.quando desc limit 40'),
    uno(`select (select count(*)::int from news) as notizie,(select count(*)::int from news where raccolta > now() - interval '24 hours') as oggi,(select count(*)::int from users) as utenti,(select count(*)::int from transactions where sessione is null) as operazioni,(select count(*)::int from players) as giocatori`),
    q(`select count(*)::int as giri,coalesce(sum(nuove),0)::int as nuove,date_trunc('hour',quando) as ora from fetch_log where quando > now() - interval '24 hours' and ok group by 3 order by 3 desc limit 24`)]);
  for (const f of fonti) { delete f.etag; delete f.modificato; }
  return c.json({ fonti, errori: log, conti, attivita: operaz, aggiornato: await impostazione('ultimo_aggiornamento'), inCorso: staAggiornando(), databaseEsterno: conServer, rose: { data: await impostazione('rose_data'), controllo: await impostazione('rose_controllo'), errore: await impostazione('rose_errore') || null }, api: { attiva: API.attiva(), uso: await API.uso(), errore: await impostazione('api_errore') || null } });
});
admin.post('/aggiorna', async (c) => c.json(await aggiorna({ forza: true })));
let rose = null;
admin.post('/rose', async (c) => c.json(await (rose ??= aggiornaRose().catch(async (e) => { await impostazione('rose_errore', e.message); throw new Errore('Rose non aggiornate: ' + e.message, 502); }).finally(() => { rose = null; }))));

/** Un indirizzo inserito a mano non deve poter raggiungere la rete interna del server. */
async function pubblico(u) {
  const x = new URL(u); if (x.protocol !== 'https:' || (x.port && x.port !== '443') || x.username) throw new Errore('Serve un indirizzo https normale');
  const ip = isIP(x.hostname.replace(/[[\]]/g, '')) ? [{ address: x.hostname.replace(/[[\]]/g, '') }] : await lookup(x.hostname, { all: true }).catch(() => { throw new Errore('Questo sito non esiste o non risponde'); });
  if (ip.some(({ address: a }) => /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|22[4-9]|2[3-5]\d)\./.test(a) || /^(::|::1|f[cde]|::ffff:)/i.test(a))) throw new Errore('Questo indirizzo non è pubblico');
}
const provaFonte = async (f) => { await pubblico(f.url).catch((e) => { if (e instanceof Errore) throw e; throw new Errore('Il link non è valido'); }); try { const r = await scarica({ ...f, etag: null, modificato: null }); const v = leggiFeed(r.corpo, { sito: f.sito }); if (!v.length) throw new Error('il feed è vuoto'); return v; } catch (e) { throw new Errore('La fonte non funziona: ' + e.message, 502); } };
admin.post('/fonti', async (c) => {
  const b = await corpo(c), nome = t(b.nome, 60), url = collegamento(b.url); if (!nome || !url) throw new Errore('Servono nome e indirizzo del feed'); const categoria = ['testata', 'giornalista', 'club', 'competizione'].includes(b.categoria) ? b.categoria : 'testata'; const team = categoria === 'club' ? (await uno('select id from teams where id=$1', [b.team_id ?? '']))?.id : null; if (categoria === 'club' && !team) throw new Errore('Scegli il club');
  if (await uno('select 1 from sources where url=$1', [url])) throw new Errore('Questa fonte c\'è già', 409); const v = await provaFonte({ url, sito: url });
  const id = 'm-' + piano(nome).replace(/[^a-z0-9]+/g, '-').slice(0, 30) + '-' + Date.now().toString(36); await q('insert into sources (id,nome,tipo,url,sito,categoria,team_id,lingua) values ($1,$2,$3,$4,$5,$6,$7,$8)', [id, nome, /youtube\.com\/feeds/.test(url) ? 'youtube' : 'rss', url, new URL(url).origin, categoria, team, b.lingua === 'en' ? 'en' : 'it']); return c.json({ id, trovate: v.length, esempio: v[0].titolo }, 201);
});
admin.patch('/fonti/:id', async (c) => { const b = await corpo(c), f = await uno('select * from sources where id=$1', [c.req.param('id')]); if (!f) throw new Errore('Non trovata', 404); await q('update sources set attiva=$2, minuti=$3, errori=0 where id=$1', [f.id, typeof b.attiva === 'boolean' ? b.attiva : f.attiva, Number.isInteger(b.minuti) ? Math.min(240, Math.max(5, b.minuti)) : f.minuti]); return c.json({ ok: true }); });
admin.post('/fonti/:id/prova', async (c) => { const f = await uno('select * from sources where id=$1', [c.req.param('id')]); if (!f) throw new Errore('Non trovata', 404); const v = await provaFonte(f); return c.json({ trovate: v.length, esempio: v[0].titolo, data: v[0].data }); });
admin.delete('/fonti/:id', async (c) => { const id = c.req.param('id'); if (!id.startsWith('m-')) throw new Errore('Le fonti di base si spengono, non si eliminano'); if (await uno('select 1 from news where source_id=$1 limit 1', [id])) throw new Errore('Ha già notizie in archivio: spegnila, così lo storico resta'); await q('delete from fetch_log where source_id=$1', [id]); await q('delete from sources where id=$1', [id]); return c.json({ ok: true }); });

admin.get('/news', async (c) => { const x = `%${piano(c.req.query('q') ?? '').replace(/[%_\\]/g, '')}%`; return c.json(await q(`select n.id,n.titolo,n.sommario,n.url,n.pubblicata,n.stato,n.tipo,n.formula,n.mercato,n.nascosta,n.breaking,n.corretta,n.gruppo,s.nome as fonte from news n join sources s on s.id=n.source_id where n.ricerca like $1 ${c.req.query('solo') === 'rumor' ? `and n.stato='rumor'` : c.req.query('solo') === 'nascoste' ? 'and n.nascosta' : ''} order by n.pubblicata desc limit 60`, [x])); });
const annota = (id, campo, prima, dopo, chi) => q('insert into news_updates (news_id,campo,prima,dopo,autore) values ($1,$2,$3,$4,$5)', [id, campo, prima === null ? null : String(prima), dopo === null ? null : String(dopo), chi]);
admin.patch('/news/:id', async (c) => {
  const id = numero(c.req.param('id')), b = await corpo(c), n = await uno('select n.*,s.categoria as cat from news n join sources s on s.id=n.source_id where n.id=$1', [id]); if (!n) throw new Errore('Non trovata', 404); const chi = 'amministratore', v = { ...n };
  if (b.titolo !== undefined) v.titolo = t(b.titolo, 300) ?? n.titolo; if (b.sommario !== undefined) v.sommario = t(b.sommario, 300); if (b.stato !== undefined) { if (b.stato && !STATI.includes(b.stato)) throw new Errore('Stato non valido'); v.stato = b.stato || null; }
  if (b.tipo !== undefined) { if (b.tipo && !['acquisto', 'prestito', 'rinnovo', 'svincolo', 'allenatore'].includes(b.tipo)) throw new Errore('Tipo non valido'); v.tipo = b.tipo || null; } for (const k of ['nascosta', 'breaking']) if (typeof b[k] === 'boolean') v[k] = b[k];
  for (const k of ['titolo', 'sommario', 'stato', 'tipo', 'nascosta', 'breaking']) if (v[k] !== n[k]) await annota(id, k, n[k], v[k], chi);
  await q('update news set titolo=$2,sommario=$3,stato=$4,tipo=$5,nascosta=$6,breaking=$7,affidabilita=$8,mercato=$9,ricerca=$10,corretta=true,aggiornata=now() where id=$1', [id, v.titolo, v.sommario, v.stato, v.tipo, v.nascosta, v.breaking, livello(v.stato, n.cat), n.mercato || !!v.stato, piano(`${v.titolo} ${v.sommario ?? ''}`)]);
  if (v.nascosta && !n.nascosta && n.gruppo === id) { const altra = await uno('select id from news where gruppo=$1 and id<>$1 and not nascosta order by pubblicata limit 1', [id]); if (altra) await q('update news set gruppo=$2 where gruppo=$1 and id<>$1', [id, altra.id]); } return c.json({ ok: true });
});
admin.get('/doppioni', async (c) => {
  const r = await q(`select n.id,n.titolo,n.gruppo,n.pubblicata,s.nome as fonte from news n join sources s on s.id=n.source_id where not n.nascosta and n.gruppo=n.id and n.pubblicata > now() - interval '5 days' order by n.pubblicata desc limit 500`); for (const x of r) x.p = parole(x.titolo); const out = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const s = somiglianza(r[i].p, r[j].p); if (s >= .38) out.push({ simili: Math.round(s * 100), a: r[i], b: r[j] }); }
  for (const x of r) delete x.p; return c.json(out.sort((a, b) => b.simili - a.simili).slice(0, 40));
});
admin.post('/unisci', async (c) => { const b = await corpo(c); const a = numero(String(b.tieni)), d = numero(String(b.unisci)); if (a === d) throw new Errore('Scegli due notizie diverse'); const x = await uno('select gruppo from news where id=$1', [a]), y = await uno('select gruppo from news where id=$1', [d]); if (!x || !y) throw new Errore('Non trovata', 404); await q('update news set gruppo=$2 where gruppo=$1', [y.gruppo, x.gruppo]); await annota(d, 'unita a', y.gruppo, x.gruppo, 'amministratore'); return c.json({ ok: true }); });
admin.post('/news/:id/separa', async (c) => { const id = numero(c.req.param('id')); const n = await uno('select gruppo from news where id=$1', [id]); if (!n) throw new Errore('Non trovata', 404); if (n.gruppo === id) { const altra = await uno('select id from news where gruppo=$1 and id<>$1 order by pubblicata limit 1', [id]); if (altra) await q('update news set gruppo=$2 where gruppo=$1 and id<>$1', [id, altra.id]); } else await q('update news set gruppo=id where id=$1', [id]); return c.json({ ok: true }); });

admin.get('/operazioni', async (c) => { const x = `%${piano(c.req.query('q') ?? '').replace(/[%_\\]/g, '')}%`; return c.json(await q(`select o.*,a.nome as a_squadra,d.nome as da_squadra,tr.costo,tr.contratto,tr.link_ufficiale,l.formula,l.fine,exists(select 1 from rumors r where r.transaction_id=o.id and r.verificato) as verificato from transactions o left join teams a on a.id=o.a_team left join teams d on d.id=o.da_team left join transfers tr on tr.transaction_id=o.id left join loans l on l.transaction_id=o.id where o.ricerca like $1 ${c.req.query('q') ? '' : 'and o.sessione is null'} order by o.aggiornata desc limit 60`, [x])); });
admin.patch('/operazioni/:id', async (c) => {
  const id = numero(c.req.param('id')), b = await corpo(c), o = await uno('select * from transactions where id=$1', [id]); if (!o) throw new Errore('Non trovata', 404); const nota = t(b.nota, 300);
  if (b.stato !== undefined && b.stato !== o.stato) { if (!STATI.includes(b.stato)) throw new Errore('Stato non valido'); const link = collegamento(b.link_ufficiale); if (b.stato === 'ufficiale' && !link) throw new Errore('Per segnarla come ufficiale serve il link al comunicato');
    await q('insert into transaction_history (transaction_id,quando,stato_prima,stato_dopo,nota,autore) values ($1,now(),$2,$3,$4,$5)', [id, o.stato, b.stato, nota, 'amministratore']); await q('update transactions set stato=$2,affidabilita=$3,aggiornata=now(),automatica=false where id=$1', [id, b.stato, b.stato === 'ufficiale' ? 'verificato' : livello(b.stato, 'testata')]); await q('update rumors set stato=$2 where transaction_id=$1', [id, b.stato]); }
  else if (nota) await q('insert into transaction_history (transaction_id,quando,stato_prima,stato_dopo,nota,autore) values ($1,now(),$2,$2,$3,$4)', [id, o.stato, nota, 'amministratore']);
  if (typeof b.nascosta === 'boolean') await q('update transactions set nascosta=$2 where id=$1', [id, b.nascosta]); if (typeof b.bloccata === 'boolean') await q('update transactions set bloccata=$2 where id=$1', [id, b.bloccata]); if (typeof b.verificato === 'boolean') await q('update rumors set verificato=$2 where transaction_id=$1', [id, b.verificato]);
  if (['costo', 'contratto', 'link_ufficiale'].some((k) => b[k] !== undefined)) await q('insert into transfers (transaction_id,costo,contratto,link_ufficiale) values ($1,$2,$3,$4) on conflict (transaction_id) do update set costo=case when $5 then $2 else transfers.costo end, contratto=case when $6 then $3 else transfers.contratto end, link_ufficiale=case when $7 then $4 else transfers.link_ufficiale end', [id, t(b.costo, 80), t(b.contratto, 60), collegamento(b.link_ufficiale), b.costo !== undefined, b.contratto !== undefined, !!b.link_ufficiale]);
  if (o.tipo === 'prestito' && (b.formula !== undefined || b.fine !== undefined)) { if (b.formula && !FORMULE.includes(b.formula)) throw new Errore('Formula non valida'); await q('insert into loans (transaction_id,formula,fine) values ($1,$2,$3) on conflict (transaction_id) do update set formula=excluded.formula, fine=excluded.fine', [id, b.formula || null, data(b.fine ?? null)]); } return c.json({ ok: true });
});

admin.get('/utenti', async (c) => c.json(await q(`select id,nome,email,ruolo,attivo,creato,(select count(*)::int from favorites f where f.user_id=u.id) as preferiti,(select count(*)::int from push_subscriptions p where p.user_id=u.id) as dispositivi from users u order by creato`)));
admin.patch('/utenti/:id', async (c) => { const id = numero(c.req.param('id')), b = await corpo(c); if (id === c.get('utente').id) throw new Errore('Non puoi modificare il tuo stesso account da qui'); const u = await uno('select * from users where id=$1', [id]); if (!u) throw new Errore('Non trovato', 404); const attivo = typeof b.attivo === 'boolean' ? b.attivo : u.attivo, ruolo = ['utente', 'admin'].includes(b.ruolo) ? b.ruolo : u.ruolo; await q('update users set attivo=$2,ruolo=$3 where id=$1', [id, attivo, ruolo]); if (!attivo) await q('delete from sessions where user_id=$1', [id]); return c.json({ ok: true }); });
admin.delete('/utenti/:id', async (c) => { const id = numero(c.req.param('id')); if (id === c.get('utente').id) throw new Errore('Non puoi eliminare il tuo stesso account'); await q('delete from users where id=$1', [id]); return c.json({ ok: true }); });
admin.get('/giocatori', async (c) => { const x = piano(c.req.query('q') ?? '').replace(/[%_\\]/g, ''); if (x.length < 2) return c.json([]); return c.json(await q('select p.id,p.nome,p.valore,p.valore_fonte,p.valore_data,p.contratto_fino,p.contratto_fonte,p.bloccato,t.nome as squadra from players p left join teams t on t.id=p.team_id where p.nome_ricerca like $1 order by p.nome limit 30', [`%${x}%`])); });
admin.patch('/giocatori/:id', async (c) => { const b = await corpo(c), id = c.req.param('id'); const p = await uno('select * from players where id=$1', [id]); if (!p) throw new Errore('Non trovato', 404); const valore = t(b.valore, 40), vf = t(b.valore_fonte, 80), vd = data(b.valore_data || null), cf = data(b.contratto_fino || null), cfo = t(b.contratto_fonte, 80);
  if (valore && (!vf || !vd)) throw new Errore('Il valore di mercato va inserito con fonte e data'); if (cf && !cfo) throw new Errore('La scadenza del contratto va inserita con la fonte'); await q('update players set valore=$2,valore_fonte=$3,valore_data=$4,contratto_fino=$5,contratto_fonte=$6 where id=$1', [id, valore, valore ? vf : null, valore ? vd : null, cf, cf ? cfo : null]); return c.json({ ok: true }); });
