import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { q, uno } from './db.js';
const derivata = promisify(scrypt); const P = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function cifra(pw) { const sale = randomBytes(16); return `s1$${sale.toString('base64url')}$${(await derivata(pw.normalize('NFKC'), sale, 32, P)).toString('base64url')}`; }
export async function combacia(pw, hash) { const [v, s, h] = String(hash).split('$'); if (v !== 's1') return false; return timingSafeEqual(Buffer.from(h, 'base64url'), await derivata(pw.normalize('NFKC'), Buffer.from(s, 'base64url'), 32, P)); }
const impronta = (t) => createHash('sha256').update(t).digest('hex');
const FINTA = await cifra(randomBytes(12).toString('hex'));
export const GIORNI = 60;
export async function apriSessione(id) { const t = randomBytes(32).toString('base64url'); await q(`insert into sessions values ($1,$2,now() + interval '${GIORNI} days')`, [impronta(t), id]); await q('delete from sessions where scade < now()'); return t; }
export const chiudiSessione = (t) => q('delete from sessions where token_hash=$1', [impronta(t)]);
export const daSessione = (t) => uno('select u.id,u.email,u.nome,u.ruolo,u.preferenze from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.scade > now() and u.attivo', [impronta(t)]);
export const emailOk = (e) => typeof e === 'string' && e.length < 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
export async function verifica(email, pw) { const u = await uno('select * from users where email=$1', [email.toLowerCase().trim()]); const ok = await combacia(pw, u?.password_hash ?? FINTA); return ok && u?.attivo ? u : null; }
export async function creaAdmin() {
  const e = process.env.ADMIN_EMAIL?.toLowerCase().trim(), p = process.env.ADMIN_PASSWORD; if (!e || !p) return false;
  if (!emailOk(e) || p.length < 10) { console.warn('ADMIN_EMAIL o ADMIN_PASSWORD non validi (password di almeno 10 caratteri): amministratore non creato.'); return false; }
  const u = await uno('select * from users where email=$1', [e]);
  if (!u) await q(`insert into users (email,nome,password_hash,ruolo) values ($1,'Amministratore',$2,'admin')`, [e, await cifra(p)]);
  else if (u.ruolo !== 'admin' || !(await combacia(p, u.password_hash))) { await q(`update users set ruolo='admin', attivo=true, password_hash=$2 where id=$1`, [u.id, await cifra(p)]); await q('delete from sessions where user_id=$1', [u.id]); }
  return true;
}
/** Limite di tentativi in memoria. */
export function limitatore(max, ms) { const m = new Map(); return (k) => { const ora = Date.now(); if (m.size > 5000) for (const [x, v] of m) if (v.fine < ora) m.delete(x); const v = m.get(k); if (!v || v.fine < ora) { m.set(k, { n: 1, fine: ora + ms }); return true; } return ++v.n <= max; }; }
