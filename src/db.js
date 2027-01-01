// Un solo dialetto (PostgreSQL). Con DATABASE_URL usa il server vero; senza, un Postgres incorporato su disco per provare in locale.
import { readFile } from 'node:fs/promises';
let interno;
/** Accetta l'indirizzo anche se incollato con `psql '…'`, virgolette o spazi attorno. */
export const pulisciIndirizzo = (v) => (/postgres(?:ql)?:\/\/[^\s'"`]+/.exec(v ?? '') ?? [''])[0];
const indirizzo = pulisciIndirizzo(process.env.DATABASE_URL);
export const conServer = !!indirizzo;

export async function apriDb(cartella = process.env.DATI_LOCALI ?? './.dati') {
  if (conServer) {
    const { default: pg } = await import('pg');
    pg.types.setTypeParser(20, Number); // bigint
    pg.types.setTypeParser(1082, (v) => v); // date come testo
    const locale = /@(localhost|127\.0\.0\.1)/.test(indirizzo);
    const pool = new pg.Pool({ connectionString: indirizzo, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000, ssl: locale || /sslmode=/.test(indirizzo) ? undefined : true });
    pool.on('error', (e) => console.error('Database:', e.message)); // una connessione chiusa dal server non deve fermare l'app
    interno = { query: async (t, p) => (await pool.query(t, p)).rows, exec: (t) => pool.query(t), chiudi: () => pool.end() };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = await PGlite.create(cartella === 'memoria' ? undefined : cartella, { parsers: { 1082: (v) => v, 20: Number } });
    interno = { query: async (t, p) => (await db.query(t, p)).rows, exec: (t) => db.exec(t), chiudi: () => db.close() };
  }
  await interno.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}
export const q = (testo, parametri = []) => interno.query(testo, parametri);
export const uno = async (testo, parametri = []) => (await q(testo, parametri))[0] ?? null;
export const chiudiDb = () => interno.chiudi();

/** Inserisce molte righe in una sola istruzione: passa un array di oggetti come JSON. */
export async function inserisci(tabella, colonne, righe, coda = 'on conflict do nothing') {
  for (let i = 0; i < righe.length; i += 1000) {
    await q(`insert into ${tabella} (${colonne.join(',')}) select ${colonne.join(',')} from jsonb_populate_recordset(null::${tabella}, $1::jsonb) ${coda}`, [JSON.stringify(righe.slice(i, i + 1000))]);
  }
}
export async function impostazione(k, v) {
  if (v === undefined) return (await uno('select v from settings where k=$1', [k]))?.v ?? null;
  await q('insert into settings(k,v) values($1,$2) on conflict(k) do update set v=excluded.v', [k, v]);
}
