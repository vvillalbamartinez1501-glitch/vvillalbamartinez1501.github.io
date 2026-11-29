(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Reloj local (Madrid) ---------- */
  const clock = document.getElementById('clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
    const tick = () => { clock.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 15000);
  }

  /* ---------- Nombre: letras individuales ---------- */
  const letters = [];
  let i = 0;
  document.querySelectorAll('[data-split]').forEach((line) => {
    const text = line.textContent;
    line.textContent = '';
    line.setAttribute('aria-hidden', 'true');
    for (const char of text) {
      const span = document.createElement('span');
      span.className = 'ch';
      span.style.setProperty('--i', i++);
      span.textContent = char === ' ' ? ' ' : char;
      line.appendChild(span);
      if (char !== ' ') letters.push(span);
    }
  });

  /* ---------- Nombre: el peso de cada letra sigue al cursor ---------- */
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!reduceMotion && finePointer && letters.length) {
    const BASE = 800, MIN = 250, MAX = 900, RADIUS = 260;
    let mx = -9999, my = -9999, frame = null;

    const paint = () => {
      frame = null;
      for (const el of letters) {
        const r = el.getBoundingClientRect();
        const dx = mx - (r.left + r.width / 2);
        const dy = my - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        const t = Math.max(0, 1 - d / RADIUS);           // 1 cerca, 0 lejos
        const w = t > 0 ? MIN + (MAX - MIN) * (1 - t) * (1 - t) : BASE;
        el.style.fontWeight = Math.round(t > 0 ? Math.min(w, BASE) : BASE);
      }
    };
    const hero = document.querySelector('.hero');
    hero.addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    });
    hero.addEventListener('pointerleave', () => {
      mx = my = -9999;
      if (!frame) frame = requestAnimationFrame(paint);
    });
  }

  /* ---------- Copiar email ---------- */
  const copyBtn = document.getElementById('copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const value = copyBtn.dataset.copy;
      try {
        await navigator.clipboard.writeText(value);
        copyBtn.textContent = 'Copiado ✓';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById('mail'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        copyBtn.textContent = 'Seleccionado';
      }
      setTimeout(() => { copyBtn.textContent = 'Copiar'; }, 2000);
    });
  }

  /* ---------- Aparición al hacer scroll (solo lo que está fuera de pantalla) ---------- */
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const targets = document.querySelectorAll('.project, .award, .section__head, .split > *');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('is-pending');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px' });

    targets.forEach((el) => {
      el.classList.add('reveal');
      if (el.getBoundingClientRect().top > window.innerHeight) {
        el.classList.add('is-pending');
        io.observe(el);
      }
    });
  }
})();
