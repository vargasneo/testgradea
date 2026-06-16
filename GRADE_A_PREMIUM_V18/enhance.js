/* ==========================================================================
   GRADE A — Premium Enhancement Layer  (enhance.js)
   Micro-interacciones de alto rendimiento. Aditivo: no toca la lógica
   del cotizador, sectores ni catálogo. Se ejecuta tras el DOM.
   ========================================================================== */
(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const docEl = document.documentElement;

  const onReady = (fn) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    } else {
      fn();
    }
  };

  /* ----------------------------------------------------------------------
     1. Barra de progreso de scroll
     ---------------------------------------------------------------------- */
  function initScrollProgress() {
    const bar = document.createElement("div");
    bar.className = "ax-scroll-progress";
    document.body.appendChild(bar);

    let ticking = false;
    const update = () => {
      const max = docEl.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      bar.style.transform = "scaleX(" + ratio + ")";
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
  }

  /* ----------------------------------------------------------------------
     2. Grano de película
     ---------------------------------------------------------------------- */
  function initGrain() {
    const grain = document.createElement("div");
    grain.className = "ax-grain";
    grain.setAttribute("aria-hidden", "true");
    document.body.appendChild(grain);
  }

  /* ----------------------------------------------------------------------
     3. Stagger por grupos (se suma al IntersectionObserver existente)
     ---------------------------------------------------------------------- */
  function initStagger() {
    const groups = document.querySelectorAll(
      ".category-wall, .solutions-flow, .future-shell, .process-rail"
    );
    if (!groups.length) return;
    groups.forEach((g) => g.classList.add("ax-stagger"));

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    groups.forEach((g) => io.observe(g));
  }

  /* ----------------------------------------------------------------------
     4. Botones — ripple al click
     ---------------------------------------------------------------------- */
  function initRipple() {
    const targets = document.querySelectorAll(".btn, .main-quote-fab, .ax-to-top");
    targets.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        if (reduceMotion) return;
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const span = document.createElement("span");
        span.className = "ax-ripple";
        span.style.width = span.style.height = size + "px";
        span.style.left = (e.clientX - rect.left - size / 2) + "px";
        span.style.top = (e.clientY - rect.top - size / 2) + "px";
        btn.appendChild(span);
        span.addEventListener("animationend", () => span.remove(), { once: true });
      });
    });
  }

  /* ----------------------------------------------------------------------
     5. Botones magnéticos (solo puntero fino)
     ---------------------------------------------------------------------- */
  function initMagnetic() {
    if (!finePointer || reduceMotion) return;
    const magnets = document.querySelectorAll(
      ".hero-actions .btn, .nav-actions .btn, .quote-main-card .btn, .contact-actions .btn-primary"
    );
    magnets.forEach((el) => {
      const strength = 0.32;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const mx = e.clientX - (r.left + r.width / 2);
        const my = e.clientY - (r.top + r.height / 2);
        el.style.transform = "translate(" + mx * strength + "px," + my * strength + "px)";
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
  }

  /* ----------------------------------------------------------------------
     6. Tilt 3D + spotlight reactivo al cursor
     ---------------------------------------------------------------------- */
  function initTiltSpotlight() {
    if (!finePointer) return;
    const cards = document.querySelectorAll(
      ".wall-card, .solutions-flow article, .future-card, .process-step, .intro-points article"
    );
    const MAX = 6; // grados

    cards.forEach((card) => {
      card.classList.add("ax-spotlight");
      // El tilt 3D solo en el muro de categorías (sin hover-translate que compita)
      const tiltable = !reduceMotion && card.classList.contains("wall-card");
      if (tiltable) card.classList.add("ax-tilt");
      let raf = null;

      const move = (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--ax-mx", (px * 100) + "%");
        card.style.setProperty("--ax-my", (py * 100) + "%");
        if (tiltable) {
          card.style.setProperty("--ax-ry", ((px - 0.5) * MAX * 2).toFixed(2) + "deg");
          card.style.setProperty("--ax-rx", (-(py - 0.5) * MAX * 2).toFixed(2) + "deg");
        }
      };

      card.addEventListener("pointerenter", () => card.classList.add("is-pointer"));
      card.addEventListener("pointermove", (e) => {
        if (raf) return;
        raf = window.requestAnimationFrame(() => { move(e); raf = null; });
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("is-pointer");
        card.style.setProperty("--ax-rx", "0deg");
        card.style.setProperty("--ax-ry", "0deg");
      });
    });
  }

  /* ----------------------------------------------------------------------
     7. Hero — parallax de video y contenido al hacer scroll
     ---------------------------------------------------------------------- */
  function initHeroParallax() {
    if (reduceMotion) return;
    const hero = document.querySelector(".hero");
    const video = document.querySelector(".hero-video");
    const content = document.querySelector(".hero-content");
    if (!hero) return;

    let ticking = false;
    const update = () => {
      const y = window.scrollY;
      if (y < window.innerHeight) {
        if (video) video.style.setProperty("--ax-hero-shift", (y * 0.18).toFixed(1) + "px");
        if (content) {
          content.style.transform = "translateY(" + (y * 0.22).toFixed(1) + "px)";
          content.style.opacity = String(Math.max(0, 1 - y / (window.innerHeight * 0.85)));
        }
      }
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
  }

  /* ----------------------------------------------------------------------
     8. Indicador de scroll en el hero
     ---------------------------------------------------------------------- */
  function initScrollCue() {
    const hero = document.querySelector(".hero");
    if (!hero || hero.querySelector(".ax-scroll-cue")) return;
    const cue = document.createElement("div");
    cue.className = "ax-scroll-cue";
    cue.setAttribute("aria-hidden", "true");
    cue.innerHTML = '<span class="ax-mouse"></span><span>Scroll</span>';
    hero.appendChild(cue);

    window.addEventListener("scroll", () => {
      cue.style.opacity = window.scrollY > 80 ? "0" : "";
    }, { passive: true });
  }

  /* ----------------------------------------------------------------------
     9. Navegación — resaltado de sección activa (scroll spy)
     ---------------------------------------------------------------------- */
  function initScrollSpy() {
    const links = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
    if (!links.length) return;
    const map = new Map();
    links.forEach((l) => {
      const id = l.getAttribute("href").slice(1);
      const sec = document.getElementById(id);
      if (sec) map.set(sec, l);
    });
    if (!map.size) return;

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const link = map.get(entry.target);
        if (!link) return;
        if (entry.isIntersecting) {
          links.forEach((l) => l.classList.remove("ax-active"));
          link.classList.add("ax-active");
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    map.forEach((_link, sec) => io.observe(sec));
  }

  /* ----------------------------------------------------------------------
     10. Botón "volver arriba"
     ---------------------------------------------------------------------- */
  function initToTop() {
    const btn = document.createElement("button");
    btn.className = "ax-to-top";
    btn.type = "button";
    btn.setAttribute("aria-label", "Volver arriba");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(btn);

    btn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });

    let ticking = false;
    const update = () => {
      btn.classList.toggle("is-visible", window.scrollY > window.innerHeight * 0.9);
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
  }

  /* ----------------------------------------------------------------------
     Init
     ---------------------------------------------------------------------- */
  onReady(() => {
    try { initScrollProgress(); } catch (e) {}
    try { initGrain(); } catch (e) {}
    try { initStagger(); } catch (e) {}
    try { initRipple(); } catch (e) {}
    try { initMagnetic(); } catch (e) {}
    try { initTiltSpotlight(); } catch (e) {}
    try { initHeroParallax(); } catch (e) {}
    try { initScrollCue(); } catch (e) {}
    try { initScrollSpy(); } catch (e) {}
    try { initToTop(); } catch (e) {}
  });
})();
