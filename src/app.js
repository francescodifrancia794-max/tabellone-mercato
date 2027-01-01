import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { q, uno, impostazione, conServer } from './db.js';
import * as L from './interroga.js';
import * as U from './utenti.js';
import { aggiorna, staAggiornando } from './motore/raccolta.js';
import { chiaviPush, spedisci, PREDEFINITE, TIPI_NOTIFICA } from './motore/notifiche.js';
import { admin } from './admin.js';

const TIPI = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
export class Errore extends Error { constructor(msg, stato = 400) { super(msg); this.stato = stato; } }
export const corpo = async (c) => { if (!/^application\/json/i.test(c.req.header('content-type') ?? '')) throw new Errore('Richiesta non valida', 415); const j = await c.req.json().catch(() => null); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Errore('Richiesta non valida'); return j; };
export const numero = (v) => { if (!/^\d{1,15}$/.test(v ?? '')) throw new Errore('Non trovato', 404); return +v; };
const testo = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function creaApp() {
  const app = new Hono(); const privata = !!process.env.CODICE_INVITO; const statici = new Map(); const base = new URL('../public/', import.meta.url);
  for (const f of await readdir(base)) { const b = await readFile(new URL(f, base)); statici.set('/' + f, { b, tipo: TIPI[f.split('.').pop()] ?? 'application/octet-stream', tag: `"${createHash('sha1').update(b).digest('base64url').slice(0, 20)}"` }); }
  // Il service worker porta l'impronta di tutta l'interfaccia: a ogni pubblicazione i telefoni se ne accorgono da soli.
  { const sw = statici.get('/sw.js'), v = createHash('sha1').update([...statici].map(([n, f]) => n + f.tag).sort().join()).digest('hex').slice(0, 12); sw.b = Buffer.from(sw.b.toString().replace('__VERSIONE__', v)); sw.tag = `"${v}"`; }
  const accessi = U.limitatore(10, 15 * 60000), nuovi = U.limitatore(8, 3600000), veloci = U.limitatore(400, 60000);
  // Su Render davanti all'app c'è Cloudflare: l'ultimo indirizzo di x-forwarded-for è il suo, quello del telefono sta in cf-connecting-ip (Cloudflare lo riscrive sempre, quindi non si può falsificare).
  const chi = (c) => (process.env.RENDER && c.req.header('cf-connecting-ip')?.trim()) || c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || c.env?.incoming?.socket?.remoteAddress || 'locale';

  app.use(compress());
  app.use(async (c, next) => {
    await next(); const h = c.res.headers;
    h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'no-referrer'); h.set('x-frame-options', 'DENY'); h.set('x-robots-tag', 'noindex, nofollow'); h.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    h.set('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (c.req.header('x-forwarded-proto') === 'https') h.set('strict-transport-security', 'max-age=31536000');
  });
  app.onError((e, c) => { if (e instanceof Errore) return c.json({ errore: e.message }, e.stato); if (e.status === 413 || e.getResponse) return e.getResponse(); console.error(c.req.method, c.req.path, e); return c.json({ errore: 'Qualcosa non ha funzionato sul server. Riprova tra poco.' }, 500); });
  app.get('/salute', (c) => c.json({ ok: true }));

  const api = new Hono();
  api.onError((e, c) => { if (e instanceof Errore) return c.json({ errore: e.message }, e.stato); console.error(c.req.method, c.req.path, e); return c.json({ errore: 'Qualcosa non ha funzionato sul server. Riprova tra poco.' }, 500); });
  api.use(bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ errore: 'Richiesta troppo grande' }, 413) }));
  api.use(async (c, next) => {
    if (!veloci(chi(c))) throw new Errore('Troppe richieste: aspetta un minuto', 429);
    if (!['GET', 'HEAD'].includes(c.req.method)) { const o = c.req.header('origin'); let h = null; try { h = new URL(o).host; } catch { /* assente o "null" */ } if (o && h !== (c.req.header('x-forwarded-host') ?? c.req.header('host'))) throw new Errore('Richiesta rifiutata', 403); }
    const t = getCookie(c, 'sessione'); c.set('utente', t ? await U.daSessione(t) : null); c.header('cache-control', 'no-store');
    if (privata && !c.get('utente') && !['/api/stato', '/api/accedi', '/api/registrati'].includes(c.req.path)) throw new Errore('Accedi per continuare', 401);
    await next();
  });
  const mio = (c) => c.get('utente') ?? (() => { throw new Errore('Accedi per usare questa funzione', 401); })();
  const entra = async (c, id) => setCookie(c, 'sessione', await U.apriSessione(id), { httpOnly: true, sameSite: 'Lax', secure: c.req.header('x-forwarded-proto') === 'https', path: '/', maxAge: U.GIORNI * 86400 });
  const profilo = (u) => u && { id: u.id, email: u.email, nome: u.nome, admin: u.ruolo === 'admin', notifiche: { ...PREDEFINITE, ...u.preferenze?.notifiche } };

  api.get('/stato', async (c) => {
    const u = c.get('utente'); const agg = await impostazione('ultimo_aggiornamento'); if (!agg || Date.now() - +new Date(agg) > 10 * 60000) aggiorna().catch((e) => console.error(e));
    return c.json({ aggiornato: agg, inCorso: staAggiornando(), privata, utente: profilo(u), daLeggere: u ? (await uno('select count(*)::int as n from notifications where user_id=$1 and not letta', [u.id])).n : 0, ultima: !privata || u ? (await uno('select max(id) as m from news where not nascosta')).m : null, preferiti: u ? await q('select tipo,rif from favorites where user_id=$1', [u.id]) : [] });
  });
  api.post('/aggiorna', async (c) => { const agg = await impostazione('ultimo_aggiornamento'); if (agg && Date.now() - +new Date(agg) < 2 * 60000) return c.json({ recente: true, aggiornato: agg }); const r = await Promise.race([aggiorna(), new Promise((ok) => setTimeout(ok, 25000, null))]); return c.json({ ...r, aggiornato: await impostazione('ultimo_aggiornamento') }); });
  api.get('/home', async (c) => c.json(await L.home(c.get('utente'))));
  api.get('/filtri', async (c) => c.json(await L.filtriDisponibili()));
  api.get('/news', async (c) => c.json(await L.notizie(c.req.query())));
  const trovato = (x) => x ?? (() => { throw new Errore('Non trovato', 404); })();
  api.get('/news/:id', async (c) => c.json(trovato(await L.notizia(numero(c.req.param('id'))))));
  const letta = U.limitatore(1, 6 * 3600000);
  api.post('/news/:id/letta', async (c) => { const id = numero(c.req.param('id')); if (letta(`${c.get('utente')?.id ?? chi(c)}|${id}`)) await q('update news set letture=letture+1 where id=$1', [id]); return c.json({ ok: true }); });
  api.get('/operazioni', async (c) => c.json(await L.operazioni(c.req.query())));
  api.get('/operazioni/:id', async (c) => c.json(trovato(await L.operazione(numero(c.req.param('id'))))));
  api.get('/prestiti', async (c) => c.json(await L.prestiti(c.req.query())));
  api.get('/squadre', async (c) => c.json(await L.squadre()));
  api.get('/squadre/:id', async (c) => c.json(trovato(await L.squadra(c.req.param('id')))));
  api.get('/rose', async (c) => c.json(await L.rose()));
  api.get('/fanta', async (c) => c.json(await L.fanta(mio(c).id)));
  api.put('/fanta/:id', async (c) => { const u = mio(c), id = c.req.param('id'); const p = await uno(`select p.id,p.team_id from players p join teams t on t.id=p.team_id where p.id=$1 and t.campionato='Serie A'`, [id]); if (!p) throw new Errore('Questo giocatore non è in una rosa di Serie A', 404); if ((await uno('select count(*)::int as n from fanta where user_id=$1', [u.id])).n >= 60) throw new Errore('Puoi scegliere al massimo 60 giocatori'); await q('insert into fanta (user_id,player_id,team_id) values ($1,$2,$3) on conflict do nothing', [u.id, id, p.team_id]); return c.json({ ok: true }); });
  api.delete('/fanta/:id', async (c) => { await q('delete from fanta where user_id=$1 and player_id=$2', [mio(c).id, c.req.param('id')]); return c.json({ ok: true }); });
  api.get('/giocatori/:id', async (c) => c.json(trovato(await L.giocatore(c.req.param('id')))));
  api.get('/cerca', async (c) => c.json(await L.trova(c.req.query('q') ?? '')));
  api.get('/classifiche', async (c) => c.json(await L.classifiche()));

  api.post('/registrati', async (c) => {
    if (!nuovi(chi(c))) throw new Errore('Troppi tentativi: riprova tra un\'ora', 429); const b = await corpo(c); const email = testo(b.email, 200).toLowerCase(), nome = testo(b.nome, 40);
    if (privata && testo(b.codice, 100) !== process.env.CODICE_INVITO.trim()) throw new Errore('Il codice invito non è giusto. Chiedilo a chi ti ha invitato.');
    if (!U.emailOk(email)) throw new Errore('Controlla l\'indirizzo email'); if (!nome) throw new Errore('Scrivi il tuo nome'); if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) throw new Errore('La password deve avere almeno 8 caratteri');
    const u = await uno('insert into users (email,nome,password_hash) values ($1,$2,$3) on conflict (email) do nothing returning *', [email, nome, await U.cifra(b.password)]); if (!u) throw new Errore('Esiste già un account con questa email: accedi', 409);
    await entra(c, u.id); return c.json({ utente: profilo(u) }, 201);
  });
  api.post('/accedi', async (c) => { const b = await corpo(c); const email = testo(b.email, 200).toLowerCase(); if (!accessi(chi(c)) || !accessi('e:' + email)) throw new Errore('Troppi tentativi: riprova tra un quarto d\'ora', 429); const u = typeof b.password === 'string' && b.password.length <= 200 ? await U.verifica(email, b.password) : null; if (!u) throw new Errore('Email o password non corrette', 401); await entra(c, u.id); return c.json({ utente: profilo(u) }); });
  api.post('/esci', async (c) => { const t = getCookie(c, 'sessione'); if (t) await U.chiudiSessione(t); deleteCookie(c, 'sessione', { path: '/' }); return c.json({ ok: true }); });
  api.patch('/profilo', async (c) => {
    const u = mio(c), b = await corpo(c);
    if (b.notifiche && typeof b.notifiche === 'object') { const n = { ...PREDEFINITE, ...u.preferenze?.notifiche }; for (const k of Object.keys(PREDEFINITE)) if (typeof b.notifiche[k] === 'boolean') n[k] = b.notifiche[k]; await q('update users set preferenze=$2::jsonb where id=$1', [u.id, JSON.stringify({ ...u.preferenze, notifiche: n })]); }
    if (b.nome !== undefined) { const n = testo(b.nome, 40); if (!n) throw new Errore('Scrivi il tuo nome'); await q('update users set nome=$2 where id=$1', [u.id, n]); }
    if (b.nuova !== undefined) { if (!accessi('p:' + u.id)) throw new Errore('Troppi tentativi: riprova più tardi', 429); if (!(await U.verifica(u.email, String(b.attuale ?? '')))) throw new Errore('La password attuale non è corretta'); if (typeof b.nuova !== 'string' || b.nuova.length < 8 || b.nuova.length > 200) throw new Errore('La nuova password deve avere almeno 8 caratteri'); await q('update users set password_hash=$2 where id=$1', [u.id, await U.cifra(b.nuova)]); await q('delete from sessions where user_id=$1', [u.id]); await entra(c, u.id); }
    return c.json({ utente: profilo(await uno('select * from users where id=$1', [u.id])) });
  });
  api.delete('/profilo', async (c) => { const u = mio(c), b = await corpo(c); if (!accessi('p:' + u.id)) throw new Errore('Troppi tentativi: riprova più tardi', 429); if (!(await U.verifica(u.email, String(b.password ?? '')))) throw new Errore('La password non è corretta'); if (u.ruolo === 'admin') throw new Errore('L\'account amministratore si toglie dalle impostazioni del server'); await q('delete from users where id=$1', [u.id]); deleteCookie(c, 'sessione', { path: '/' }); return c.json({ ok: true }); });

  const ESISTE = { team: 'select 1 from teams where id=$1 and principale', player: 'select 1 from players where id=$1', news: 'select 1 from news where id::text=$1' };
  api.get('/preferiti', async (c) => { const u = mio(c); const f = await q('select tipo,rif from favorites where user_id=$1 order by creato desc', [u.id]); const di = (t) => f.filter((x) => x.tipo === t).map((x) => x.rif);
    const sq = await L.squadre(); const gioc = await q('select p.id,p.nome,p.foto,t.nome as squadra from players p left join teams t on t.id=p.team_id where p.id = any($1) order by p.nome', [di('player')]); const news = (await Promise.all(di('news').slice(0, 60).map((i) => L.notizia(+i)))).filter(Boolean); return c.json({ squadre: sq.filter((s) => di('team').includes(s.id)), giocatori: gioc, notizie: news }); });
  api.put('/preferiti/:tipo/:rif', async (c) => { const u = mio(c), { tipo, rif } = c.req.param(); if (!Object.hasOwn(ESISTE, tipo) || !(await uno(ESISTE[tipo], [rif]))) throw new Errore('Non trovato', 404); await q('insert into favorites (user_id,tipo,rif) values ($1,$2,$3) on conflict do nothing', [u.id, tipo, rif]); return c.json({ ok: true }); });
  api.delete('/preferiti/:tipo/:rif', async (c) => { const u = mio(c); await q('delete from favorites where user_id=$1 and tipo=$2 and rif=$3', [u.id, c.req.param('tipo'), c.req.param('rif')]); return c.json({ ok: true }); });

  api.get('/notifiche', async (c) => { const u = mio(c); const r = await q('select id,tipo,titolo,testo,url,creata,letta from notifications where user_id=$1 order by creata desc limit 60', [u.id]); return c.json({ righe: r, tipi: TIPI_NOTIFICA }); });
  api.post('/notifiche/lette', async (c) => { await q('update notifications set letta=true where user_id=$1', [mio(c).id]); return c.json({ ok: true }); });
  api.get('/push/chiave', async (c) => { mio(c); return c.json({ chiave: (await chiaviPush()).publicKey }); });
  api.post('/push', async (c) => { const u = mio(c), b = await corpo(c); const s = b.iscrizione; let ok = false; try { const x = new URL(s.endpoint); ok = x.protocol === 'https:' && /(^|\.)(googleapis\.com|mozilla\.com|push\.apple\.com|windows\.com)$/.test(x.hostname) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'; } catch { /* sotto */ } if (!ok) throw new Errore('Questo browser usa un servizio di notifiche non riconosciuto');
    await q('insert into push_subscriptions (endpoint,user_id,dati) values ($1,$2,$3::jsonb) on conflict (endpoint) do update set user_id=excluded.user_id, dati=excluded.dati', [s.endpoint, u.id, JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } })]); return c.json({ ok: true }); });
  api.delete('/push', async (c) => { const b = await corpo(c); await q('delete from push_subscriptions where user_id=$1 and endpoint=$2', [mio(c).id, String(b.endpoint)]); return c.json({ ok: true }); });
  api.post('/push/prova', async (c) => { const r = await spedisci(mio(c).id, { titolo: 'Notifica di prova', testo: 'Le notifiche funzionano su questo dispositivo.', url: '/profilo', tag: 'prova' }); if (!r.inviate) throw new Errore(r.errore ?? 'Nessun dispositivo attivo: attiva prima le notifiche', 502); return c.json(r); });
  api.route('/admin', admin);
  api.all('*', () => { throw new Errore('Non trovato', 404); });

  app.route('/api', api);
  app.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /\n'));
  app.get('*', (c) => {
    const p = c.req.path; let f = statici.get(p); if (!f) { if (/\.\w{1,12}$/.test(p)) return c.text('Non trovato', 404); f = statici.get('/index.html'); }
    c.header('etag', f.tag); c.header('cache-control', /\.(woff2|png)$/.test(p) ? 'public, max-age=604800' : 'no-cache'); if (c.req.header('if-none-match')?.includes(f.tag.slice(1, -1))) return c.body(null, 304);
    c.header('content-type', f.tipo); return c.body(f.b);
  });
  return { app, conServer };
}
