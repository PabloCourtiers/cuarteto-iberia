/* =========================================================
   main.js — interacciones globales
   1) Toggle del menú móvil
   2) Animación de entrada del collage (randomizada, 2.5s)
   ========================================================= */

(() => {
  /* ----- 1) NAV mobile ----- */
  const nav    = document.querySelector('.nav');
  const burger = document.querySelector('.nav__burger');
  if (nav && burger) {
    burger.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(isOpen));
    });
    nav.querySelectorAll('.nav__link').forEach(link => {
      link.addEventListener('click', () => {
        nav.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ----- 2) Collage: entrada randomizada -----
     Cada pieza recibe:
       --enter-scale  → entre 0.8 y 1.2
       --enter-rotate → entre -30deg y +30deg (≈20-30 abs)
       --enter-delay  → entre 0 y 2.1s (último para la foto central)
     Total: ~2.5s. La foto del cuarteto siempre la última. */
  const collage = document.querySelector('.hero__collage');
  if (!collage) return;

  const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return; // CSS ya deja todo visible sin animar

  const pieces = Array.from(collage.querySelectorAll('.piece'));
  const quartet = collage.querySelector('[data-quartet]');
  const others = pieces.filter(p => p !== quartet);

  const rand = (min, max) => Math.random() * (max - min) + min;
  const signedAngle = () => {
    const sign = Math.random() < 0.5 ? -1 : 1;
    return sign * rand(3, 5);            // |3°..5°|
  };

  /* Distribuye delays para 'others' entre 0 y 2.5s.
     El cuarteto arranca desde el inicio (delay 0) y tarda
     los 3.5s completos en aparecer. Total animación: 3.5s. */
  const maxDelayOthers = 2.5;
  const shuffled = others.map(p => ({ p, k: Math.random() })).sort((a,b) => a.k - b.k).map(o => o.p);
  shuffled.forEach((piece, i) => {
    const delay = (i / (shuffled.length - 1)) * maxDelayOthers;
    const jitter = rand(-0.05, 0.05);
    piece.style.setProperty('--enter-scale',  rand(0.81, 1.25).toFixed(3));
    piece.style.setProperty('--enter-rotate', signedAngle().toFixed(2) + 'deg');
    piece.style.setProperty('--enter-delay',  Math.max(0, (delay + jitter)).toFixed(3) + 's');
  });

  if (quartet) {
    quartet.style.setProperty('--enter-scale',  '0.875');
    quartet.style.setProperty('--enter-rotate', '0deg');
    quartet.style.setProperty('--enter-delay',  '0s');
    quartet.style.setProperty('--enter-dur',    '3.5s');
  }

  /* ----- 2b) Collage: parallax post-carga con el ratón -----
     Cada pieza se mueve según la posición del cursor dentro del hero,
     con una "profundidad" distinta por capa (las texturas de fondo
     casi no se mueven, las fotos individuales más, el cuarteto —
     protagonista y ya animado en su propia posición— se queda quieto
     como ancla). Usa `translate` (independiente de `transform`), así
     no interfiere con la animación de entrada ni con las rotaciones
     fijas de cada pieza. Se desactiva en touch (sin puntero fino). */
  const hasFinePointer = matchMedia('(pointer: fine)').matches;
  if (hasFinePointer) {
    const depthByClass = [
      [/piece--(coral-tex|ink|shapes|platform)/, 2],
      [/piece--(paper|newspaper|teal|coral)\b/,   3.5],
      [/piece--(violinist|cellist)/,              6],
    ];
    const depthFor = (piece) => {
      const match = depthByClass.find(([re]) => re.test(piece.className));
      return match ? match[1] : 3;
    };

    const targets = others.map(piece => ({ piece, depth: depthFor(piece), x: 0, y: 0 }));
    let targetX = 0.5, targetY = 0.5; // normalizado 0..1, centro por defecto
    let loopRunning = false;

    // Suavizado por interpolación (lerp) frame a frame — no usamos
    // `transition` CSS porque no interpola bien un valor que depende
    // de custom properties sin registrar (@property). EASE bajo =
    // arrastre lento y suave (efecto "flotante", no un seguimiento directo).
    const EASE = 0.02;
    const SETTLE = 0.01; // por debajo de esto, para el loop (ahorra CPU)

    const tick = () => {
      const dx = (targetX - 0.5) * 2; // -1..1
      const dy = (targetY - 0.5) * 2;
      let stillMoving = false;

      targets.forEach(t => {
        const goalX = dx * t.depth;
        const goalY = dy * t.depth * 0.6;
        t.x += (goalX - t.x) * EASE;
        t.y += (goalY - t.y) * EASE;
        if (Math.abs(goalX - t.x) > SETTLE || Math.abs(goalY - t.y) > SETTLE) stillMoving = true;
        t.piece.style.setProperty('--parallax-x', t.x.toFixed(2) + 'px');
        t.piece.style.setProperty('--parallax-y', t.y.toFixed(2) + 'px');
      });

      if (stillMoving) {
        requestAnimationFrame(tick);
      } else {
        loopRunning = false;
      }
    };

    const ensureLoop = () => {
      if (!loopRunning) {
        loopRunning = true;
        requestAnimationFrame(tick);
      }
    };

    collage.addEventListener('pointermove', (e) => {
      const rect = collage.getBoundingClientRect();
      targetX = (e.clientX - rect.left) / rect.width;
      targetY = (e.clientY - rect.top) / rect.height;
      ensureLoop();
    });

    collage.addEventListener('pointerleave', () => {
      targetX = 0.5; targetY = 0.5;
      ensureLoop();
    });
  }
})();

/* ----- 3) Modales de músicos (página El Cuarteto) ----- */
(() => {
  document.querySelectorAll('.musician__btn').forEach(btn => {
    const li = btn.closest('[data-musician]');
    if (!li) return;
    const id = 'modal-' + li.dataset.musician;
    const modal = document.getElementById(id);
    if (!modal) return;

    btn.addEventListener('click', () => {
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.setAttribute('open', '');
      document.body.style.overflow = 'hidden';
    });

    const closeBtn = modal.querySelector('.musician-modal__close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.close();
        document.body.style.overflow = '';
      });
    }
    // click en el backdrop (fuera del inner) → cerrar
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.close();
        document.body.style.overflow = '';
      }
    });
    // ESC nativo también dispara 'close' en <dialog>
    modal.addEventListener('close', () => {
      document.body.style.overflow = '';
    });
  });
})();

/* ----- 4) Lightbox para la galería de Media ----- */
(() => {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  const img    = lb.querySelector('.lightbox__img');
  const dlBtn  = lb.querySelector('.lightbox__download');
  const close  = lb.querySelector('.lightbox__close');

  function openWith(src, alt) {
    img.src = src;
    img.alt = alt || '';
    dlBtn.href = src;
    // Extrae el nombre del archivo de la URL para que el download
    // se guarde con un nombre legible.
    const fname = src.split('/').pop() || 'imagen.jpg';
    dlBtn.setAttribute('download', fname);
    if (typeof lb.showModal === 'function') lb.showModal();
    else lb.setAttribute('open', '');
  }

  document.querySelectorAll('.gallery__item img').forEach(thumb => {
    thumb.addEventListener('click', () => openWith(thumb.src, thumb.alt));
    // hace que la imagen sea accesible con teclado
    thumb.setAttribute('tabindex', '0');
    thumb.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openWith(thumb.src, thumb.alt);
      }
    });
  });

  close.addEventListener('click', () => lb.close());
  // click en el fondo (fuera de la imagen) → cerrar
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
})();
