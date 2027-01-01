// Tendine fluide: l'altezza scorre tra chiuso e aperto, e un tocco a metà inverte il movimento da dove si trova.
const fermo = matchMedia('(prefers-reduced-motion: reduce)');
const CURVA = 'cubic-bezier(.25, .8, .25, 1)';
const inCorso = new WeakMap();

document.addEventListener('click', (e) => {
  const titolo = e.target.closest('summary');
  const tendina = titolo?.parentElement;
  if (!tendina || tendina.tagName !== 'DETAILS' || fermo.matches || !tendina.animate) return;
  e.preventDefault();

  const partenza = tendina.getBoundingClientRect().height;
  const apre = !tendina.open || tendina.classList.contains('chiude');
  inCorso.get(tendina)?.forEach((a) => a.cancel());
  tendina.open = true;
  tendina.classList.toggle('chiude', !apre);

  const dentro = [...tendina.children].filter((f) => f !== titolo);
  const bordi = tendina.offsetHeight - tendina.clientHeight;
  const arrivo = apre ? tendina.getBoundingClientRect().height : titolo.getBoundingClientRect().height + bordi;
  // Più strada c'è da fare, più tempo serve: la velocità percepita resta la stessa.
  const duration = Math.min(420, 220 + Math.abs(arrivo - partenza) * .5);
  tendina.style.overflow = 'hidden';
  const altezza = tendina.animate({ height: [`${partenza}px`, `${arrivo}px`] }, { duration, easing: CURVA });
  const testo = dentro.map((f) => f.animate(
    apre ? { opacity: [0, 1], transform: ['translateY(-8px)', 'none'] } : { opacity: [1, 0], transform: ['none', 'translateY(-8px)'] },
    { duration: apre ? duration : duration * .7, easing: CURVA, fill: apre ? 'backwards' : 'both' }));
  inCorso.set(tendina, [altezza, ...testo]);

  altezza.onfinish = () => {
    if (!apre) { tendina.open = false; tendina.classList.remove('chiude'); testo.forEach((a) => a.cancel()); }
    tendina.style.overflow = '';
    inCorso.delete(tendina);
    // Se il testo aperto finisce sotto lo schermo, lo si porta in vista.
    if (apre && tendina.getBoundingClientRect().bottom > innerHeight) tendina.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
});
