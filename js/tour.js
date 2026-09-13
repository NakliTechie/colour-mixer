/**
 * Guided tour for Colour Mixer — seven stops, a spotlight cut-out over each,
 * and a card fixed at the foot of the viewport. Runs once on a first visit
 * (never on a shared ?mix= link, never for automation) and any time from Help.
 */
(() => {
  "use strict";

  const SEEN_KEY = "cm.tour.v1";
  const $ = (sel) => document.querySelector(sel);

  const STEPS = [
    {
      target: ".mode-toggle",
      title: "Start with the medium",
      text: "Watercolour, gouache, acrylic, oil or ink. The controls follow: water for washes; white, black and body for opaque paint.",
    },
    {
      target: ".palette-panel",
      title: "Pick up to four paints",
      text: "The limited palette, 62 brand lines, common names, your saved sets, or any colour. Tap a swatch to add it to the mix.",
    },
    {
      target: "#mixer",
      title: "The mix is pigment, not pixels",
      text: "Parts, water, white and black feed a Kubelka–Munk blend, so blue and yellow make green the way they do on a palette.",
      sampleText: " Ultramarine + Burnt Sienna is loaded as a sample — Undo puts back whatever you had.",
      prepare: loadSampleIfEmpty,
    },
    {
      target: ".value-block",
      title: "Tints, tones and shades",
      text: "Each row pushes the mix one way: toward white or water, toward its complement (it names the tube), toward black. Tap a step to load it.",
    },
    {
      target: "#decks-panel",
      title: "Mixing decks",
      text: "Themed recipe cards, every ratio between two paints, the N×N chart for a whole palette, and reverse-matching a colour or a photo.",
    },
    {
      target: "#library-panel",
      title: "Paint library",
      text: "Search about 3,700 real paints by name or pigment code, and find the closest dupes in other brands by ΔE.",
    },
    {
      target: "#open-help",
      title: "That is the bench",
      text: "Everything stays on this device — no account, no server. Help (the ? key) has the full map whenever you want it.",
    },
  ];

  let el = null;
  let index = -1;
  let lastFocus = null;
  let loadedSample = false;
  let raf = 0;

  function reduceMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function loadSampleIfEmpty() {
    const core = window.MixerCore;
    if (!core || core.getState().slots.length) return;
    $("#try-sample-mix")?.click();
    loadedSample = true;
  }

  // Everything except the tour goes inert while it runs, so focus cannot walk
  // into the dimmed page — the same rule the Help modal follows.
  function backdropEls() {
    return Array.from(document.body.children).filter(
      (n) => n !== el.root && n.tagName !== "SCRIPT"
    );
  }

  function markSeen() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* private mode — the tour will offer itself again next time */
    }
  }

  function seen() {
    try {
      return localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      return true;
    }
  }

  function cardHeight() {
    return el.card.getBoundingClientRect().height + 24;
  }

  /** Height of the phone's sticky result bar when it is showing, so the target clears it. */
  function topPad() {
    const bar = $("#sticky-result");
    const h = bar && !bar.hidden ? bar.getBoundingClientRect().height : 0;
    return h + 12;
  }

  /** Scroll so the target sits in the space between the sticky bar and the card — centred when it fits, top-aligned when it does not. */
  function alignTarget(target) {
    const rect = target.getBoundingClientRect();
    const top = topPad();
    const avail = window.innerHeight - cardHeight() - top;
    const delta =
      rect.height >= avail ? rect.top - top : rect.top + rect.height / 2 - (top + avail / 2);
    if (Math.abs(delta) < 8) return;
    window.scrollBy({ top: delta, behavior: reduceMotion() ? "instant" : "smooth" });
  }

  function placeSpot() {
    raf = 0;
    const step = STEPS[index];
    const target = step && $(step.target);
    if (!target) return;
    const r = target.getBoundingClientRect();
    const pad = 8;
    const maxH = window.innerHeight - cardHeight() - 16;
    const h = Math.min(r.height + pad * 2, maxH);
    Object.assign(el.spot.style, {
      top: `${r.top - pad}px`,
      left: `${r.left - pad}px`,
      width: `${r.width + pad * 2}px`,
      height: `${h}px`,
    });
  }

  function scheduleSpot() {
    if (!raf) raf = requestAnimationFrame(placeSpot);
  }

  function show(i) {
    index = Math.max(0, Math.min(STEPS.length - 1, i));
    const step = STEPS[index];
    if (step.prepare) step.prepare();
    const target = $(step.target);
    const fold = target && target.closest("details");
    if (fold) fold.open = true;

    el.count.textContent = `${index + 1} of ${STEPS.length}`;
    el.title.textContent = step.title;
    el.text.textContent =
      step.text + (step.sampleText && loadedSample ? step.sampleText : "");
    el.back.disabled = index === 0;
    el.next.textContent = index === STEPS.length - 1 ? "Done" : "Next";

    if (target) alignTarget(target);
    placeSpot();
    el.next.focus();
  }

  function start() {
    if (!el || !el.root.hidden) return;
    if ($("#help-modal") && !$("#help-modal").hidden) $("#close-help")?.click();
    lastFocus = document.activeElement;
    loadedSample = false;
    el.root.hidden = false;
    backdropEls().forEach((n) => n.setAttribute("inert", ""));
    window.addEventListener("scroll", scheduleSpot, { passive: true });
    window.addEventListener("resize", scheduleSpot);
    show(0);
  }

  function end() {
    if (!el || el.root.hidden) return;
    el.root.hidden = true;
    backdropEls().forEach((n) => n.removeAttribute("inert"));
    window.removeEventListener("scroll", scheduleSpot);
    window.removeEventListener("resize", scheduleSpot);
    markSeen();
    index = -1;
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function onKey(e) {
    if (!el || el.root.hidden) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      end();
    } else if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
      e.stopPropagation(); // Help waits until the tour is over
      e.preventDefault();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (index === STEPS.length - 1) end();
      else show(index + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      show(index - 1);
    }
  }

  function shouldAutoStart() {
    if (seen() || navigator.webdriver) return false;
    if (/[?&]mix=/.test(location.search)) return false;
    return window.innerWidth >= 360;
  }

  function init() {
    const root = $("#tour");
    if (!root) return;
    el = {
      root,
      spot: $("#tour-spot"),
      card: root.querySelector(".tour-card"),
      count: $("#tour-count"),
      title: $("#tour-title"),
      text: $("#tour-text"),
      back: $("#tour-back"),
      next: $("#tour-next"),
      skip: $("#tour-skip"),
    };
    el.next.addEventListener("click", () => {
      if (index === STEPS.length - 1) end();
      else show(index + 1);
    });
    el.back.addEventListener("click", () => show(index - 1));
    el.skip.addEventListener("click", end);
    // Capture phase so Escape reaches the tour before the Help handler.
    document.addEventListener("keydown", onKey, true);
    document.querySelectorAll("[data-start-tour]").forEach((btn) => {
      btn.addEventListener("click", start);
    });

    if (shouldAutoStart()) setTimeout(start, 900);
  }

  window.MixerTour = { start, end };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
