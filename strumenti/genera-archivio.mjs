// Rigenera dati/archivio.json, la base con cui l'app parte al primo avvio. Uso: npm run archivio
import { writeFileSync } from 'node:fs';
import { costruisciArchivio } from '../src/motore/rose.js';
const a = await costruisciArchivio();
writeFileSync(new URL('../dati/archivio.json', import.meta.url), JSON.stringify(a));
console.log('giocatori', a.giocatori.length, 'movimenti', a.movimenti.length);
