// Apertura: le tessere compongono il nome, poi lo schermo si divide lungo la cerniera. Resta finché la prima pagina è pronta davvero.
const s = document.getElementById('sipario'), testo = document.getElementById('sipario-testo');
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
let giaVisto = false; try { giaVisto = sessionStorage.getItem('aperta') === '1'; sessionStorage.setItem('aperta', '1'); } catch { /* memoria bloccata */ }
// Alla prima apertura il nome si compone per intero; se la pagina si ricarica nella stessa visita, non si fa aspettare nessuno.
const minimo = fermo || giaVisto ? 0 : 1150; const inizio = performance.now();
s.classList.add('vivo'); if (giaVisto) s.classList.add('subito');
const tempi = [
  setTimeout(() => s.classList.add('aspetta'), 1500),
  setTimeout(() => dice('Il server era a riposo: lo sto svegliando.'), 4000),
  setTimeout(() => dice('Ci siamo quasi: può volerci un minuto.'), 20000),
  setTimeout(() => apri(), 90000), // rete di sicurezza: il sipario non resta mai chiuso per sempre
];
function dice(t) { if (!navigator.onLine) return; testo.textContent = t; testo.classList.add('su'); }
let chiuso = false; export const aperto = () => !chiuso;
export async function apri() {
  if (chiuso) return; chiuso = true;
  const manca = minimo - (performance.now() - inizio); if (manca > 0) await new Promise((ok) => setTimeout(ok, manca));
  tempi.forEach(clearTimeout);
  // Un fotogramma di respiro: la pagina sotto è già disegnata quando le due metà partono.
  await new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok(); })); });
  document.body.classList.remove('avvio'); if (fermo) return s.remove();
  s.classList.add('apre'); setTimeout(() => s.remove(), 640);
}
