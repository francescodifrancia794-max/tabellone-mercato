import { serve } from '@hono/node-server';
import { apriDb, chiudiDb, impostazione, conServer } from './db.js';
import { seminaBase, seminaArchivio, aggiornaRose } from './motore/archivio.js';
import { aggiorna } from './motore/raccolta.js';
import { sincronizza } from './motore/apifootball.js';
import { creaAdmin } from './utenti.js';
import { creaApp } from './app.js';

// Online (Render) senza database si perderebbero i dati a ogni riavvio, e senza codice invito potrebbe iscriversi chiunque: meglio non partire.
if (process.env.RENDER) {
  const manca = [!conServer && 'DATABASE_URL (deve iniziare con postgresql://)', !process.env.CODICE_INVITO?.trim() && 'CODICE_INVITO'].filter(Boolean);
  if (manca.length) { console.error(`Non parto: manca o non è valido ${manca.join(' e ')}. Aggiungilo su Render, sezione Environment.`); process.exit(1); }
}
await apriDb(); await seminaBase(); await seminaArchivio(); const admin = await creaAdmin();
const { app } = await creaApp(); const porta = +(process.env.PORT ?? 4020);
const server = serve({ fetch: app.fetch, port: porta, hostname: process.env.HOST ?? '0.0.0.0' }, () => {
  console.log(`Pronta su http://localhost:${porta}`);
  if (!conServer) console.log('Dati salvati solo su questo computer: per pubblicarla imposta DATABASE_URL.');
  if (!admin) console.log('Pannello amministratore spento: imposta ADMIN_EMAIL e ADMIN_PASSWORD.');
});
const giro = async () => { try { const r = await aggiorna(); if (r.nuove) console.log(`${r.nuove} notizie nuove da ${r.ok} fonti`); } catch (e) { console.error('Aggiornamento:', e.message); } };
const lento = async () => {
  try { const u = await impostazione('rose_controllo'); if (!u || Date.now() - +new Date(u) > 24 * 36e5) await aggiornaRose(); } catch (e) { console.error('Rose:', e.message); await impostazione('rose_errore', e.message).catch(() => {}); await impostazione('rose_controllo', new Date(Date.now() - 20 * 36e5).toISOString()).catch(() => {}); }
  await sincronizza().catch((e) => console.error('API-Football:', e.message));
};
let timer, timer2;
if (process.env.SENZA_AGGIORNAMENTI !== '1') { giro().then(lento); timer = setInterval(giro, 10 * 60000); timer2 = setInterval(lento, 60 * 60000); }
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { clearInterval(timer); clearInterval(timer2); server.close(); setTimeout(() => process.exit(0), 3000).unref(); chiudiDb().finally(() => process.exit(0)); });
