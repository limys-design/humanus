/* Humanus — single-page front end (no build step, no dependencies). */
(() => {
  "use strict";

  // ------------------------------------------------------------------------
  // Field metadata & icons
  // ------------------------------------------------------------------------
  const ICON = {
    "humanities": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 18 32 7l22 11H10Z"/><path d="M14 22h36"/><path d="M19 26v20M27 26v20M37 26v20M45 26v20"/><path d="M14 50h36M10 55h44"/><circle cx="32" cy="14" r="2.4" fill="#D97757" stroke="none"/></svg>`,
    "natural-sciences": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><ellipse cx="32" cy="32" rx="25" ry="9"/><ellipse cx="32" cy="32" rx="25" ry="9" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="25" ry="9" transform="rotate(120 32 32)"/><circle cx="32" cy="32" r="4" fill="#D97757" stroke="none"/></svg>`,
    "formal-sciences": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="32" cy="32" r="23"/><path d="M32 9 52 43.5H12Z"/><circle cx="32" cy="32" r="11.5"/><path d="M32 9v46"/><circle cx="32" cy="32" r="2.6" fill="#D97757" stroke="none"/></svg>`,
    "social-sciences": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="32" cy="15" r="6"/><circle cx="14" cy="46" r="6"/><circle cx="50" cy="46" r="6"/><path d="M28.5 20 17.5 41M35.5 20l11 21M20 46h24"/><circle cx="32" cy="36" r="3" fill="#D97757" stroke="none"/><path d="M32 21v12M18.5 42l11-4.5M45.5 42l-11-4.5" stroke-dasharray="2 3"/></svg>`,
    "applied-sciences": `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="11" r="4"/><path d="M30 15 15 56M34 15l15 41"/><path d="M19 44c8 5 18 5 26 0"/><path d="M32 7V3"/><circle cx="32" cy="11" r="1.6" fill="#D97757" stroke="none"/></svg>`,
  };

  const FIELD_INFO = {
    "humanities": { short: "Humanities", blurb: "How people think, remember, speak and create — the record of human meaning." },
    "natural-sciences": { short: "Natural Sciences", blurb: "Inquiry into the physical world, from subatomic particles to living systems and planets." },
    "formal-sciences": { short: "Formal Sciences", blurb: "Abstract systems of logic, number and computation — truth by proof." },
    "social-sciences": { short: "Social Sciences", blurb: "How people behave, decide, organize and govern themselves together." },
    "applied-sciences": { short: "Applied & Professional", blurb: "Knowledge put to work — building, healing, judging and trading." },
  };

  const ARROW = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
  const ARROW_UR = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 12 12 4M5.5 4H12v6.5"/></svg>`;
  const SEARCH_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.8"/><path d="m10.5 10.5 3.5 3.5"/></svg>`;
  const PAUSE_ICON = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>`;
  const PLAY_ICON = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.8v10.4a.6.6 0 0 0 .9.5l8.3-5.2a.6.6 0 0 0 0-1L5.4 2.3a.6.6 0 0 0-.9.5Z"/></svg>`;
  const DOC_ICON =`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 1.5h5.5L13 5v9.5H4z"/><path d="M9.5 1.5V5H13"/></svg>`;

  const SWATCH = {
    "humanities": "var(--f-humanities)", "natural-sciences": "var(--f-natural)", "formal-sciences": "var(--f-formal)",
    "social-sciences": "var(--f-social)", "applied-sciences": "var(--f-applied)",
  };

  // ------------------------------------------------------------------------
  // State & utilities
  // ------------------------------------------------------------------------
  const state = { user: null, fields: [], total: 0, researchers: 0 };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $("#app");

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DATE_FMT = { year: "numeric", month: "short", day: "numeric" };
  const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString("en-US", DATE_FMT);
  // "2026-11-11" -> "Nov 11, 2026" (parsed as a local date so it never shifts a day)
  const fmtISO = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-US", DATE_FMT); };
  const pubLabel = (r) => r.pub_date ? fmtISO(r.pub_date) : (r.year ? String(r.year) : "");
  const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  const fmtSize = (b) => !b ? "" : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
  const initials = (n) => (n || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const fieldBySlug = (slug) => state.fields.find((f) => f.slug === slug);
  const readB64 = (f) => new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => res(String(rd.result).split(",")[1] || "");
    rd.onerror = () => rej(new Error("Could not read the file."));
    rd.readAsDataURL(f);
  });
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: opts.body ? { "Content-Type": "application/json" } : {},
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* empty */ }
    if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
    return data;
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function go(path) { location.hash = "#" + path; }

  function parseHash() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [path, query = ""] = raw.split("?");
    return { path, params: new URLSearchParams(query) };
  }

  async function refreshFields() {
    const d = await api("/api/fields");
    state.fields = d.fields; state.total = d.total; state.researchers = d.researchers;
  }

  // ------------------------------------------------------------------------
  // Chrome: header, dropdowns, footer
  // ------------------------------------------------------------------------
  function renderHeader() {
    const ha = $("#headerActions");
    if (state.user) {
      ha.innerHTML = `
        <a class="btn btn-sm" href="#/upload">Upload research</a>
        <div class="user-menu">
          <button class="user-chip" id="userToggle" aria-expanded="false">
            <span class="avatar">${esc(initials(state.user.display_name))}</span>${esc(state.user.username)}
          </button>
          <div class="dropdown-panel" id="userMenu">
            <div class="dd-head"><b>${esc(state.user.display_name)}</b><small>${esc(state.user.affiliation || "@" + state.user.username)}</small></div>
            <a href="#/mine">My research</a>
            <a href="#/upload">Upload research</a>
            <button id="logoutBtn">Log out</button>
          </div>
        </div>`;
      $("#userToggle").onclick = (e) => { e.stopPropagation(); togglePanel($("#userMenu"), $("#userToggle")); };
      $("#logoutBtn").onclick = async () => {
        await api("/api/logout", { method: "POST" });
        state.user = null; renderHeader(); toast("You’ve been logged out."); go("/");
      };
    } else {
      ha.innerHTML = `
        <a class="nav-link" href="#/login">Log in</a>
        <a class="btn btn-sm" href="#/signup">Get started</a>`;
    }
  }

  function renderFieldsMenu() {
    $("#fieldsMenu").innerHTML = state.fields.map((f) => `
      <a href="#/field/${f.slug}">
        <span class="dd-icon bg-${f.slug}">${ICON[f.slug]}</span>
        <span><strong>${esc(f.name)}</strong><small>${f.subfields.map((s) => esc(s.name)).join(", ")}</small></span>
      </a>`).join("") + `
      <a href="#/browse" style="grid-column:1/-1;justify-content:space-between;align-items:center;border-top:1px solid var(--ivory-3);border-radius:0 0 12px 12px;margin-top:4px">
        <strong>Browse all research</strong>${ARROW}
      </a>`;
    $("#footerFields").innerHTML = `<h4>Fields</h4>` + state.fields.map((f) => `<a href="#/field/${f.slug}">${esc(f.name)}</a>`).join("");
  }

  function togglePanel(panel, btn) {
    const open = !panel.classList.contains("open");
    closePanels();
    if (open) { panel.classList.add("open"); btn?.setAttribute("aria-expanded", "true"); }
  }
  function closePanels() {
    $$(".dropdown-panel.open").forEach((p) => p.classList.remove("open"));
    $$("[aria-expanded=true]").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }
  $("#fieldsToggle").addEventListener("click", (e) => { e.stopPropagation(); togglePanel($("#fieldsMenu"), $("#fieldsToggle")); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".dropdown-panel")) closePanels(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanels(); });
  $("#menuBtn").addEventListener("click", () => document.body.classList.toggle("menu-open"));
  window.addEventListener("scroll", () => $(".site-header").classList.toggle("scrolled", scrollY > 8), { passive: true });
  $("#year").textContent = new Date().getFullYear();

  // ------------------------------------------------------------------------
  // Shared fragments
  // ------------------------------------------------------------------------
  function researchItem(r) {
    return `
      <a class="r-item fade-in" href="#/research/${r.id}">
        <div class="r-meta">
          <span class="r-tag"><span class="swatch" style="background:${SWATCH[r.field]}"></span>${esc(r.subfield)}</span>
          <span>${esc(FIELD_INFO[r.field]?.short || r.field_name)}</span>
        </div>
        <div>
          <h3 class="r-title">${esc(r.title)}</h3>
          <div class="r-authors">${esc(r.authors)}</div>
          <p class="r-abstract">${esc(r.abstract)}</p>
        </div>
        <div class="r-side">
          <span>${pubLabel(r) ? esc(pubLabel(r)) : fmtDate(r.created_at)}</span>
          ${r.has_file ? `<span class="file-pill">${DOC_ICON}${esc((r.file_name || "").split(".").pop().toUpperCase())}</span>` : ""}
        </div>
      </a>`;
  }

  function emptyState({ title, text, cta }) {
    return `
      <div class="empty fade-in">
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="14" y="8" width="36" height="48" rx="3"/><path d="M22 20h20M22 28h20M22 36h12"/><circle cx="44" cy="44" r="8" fill="var(--ivory)"/><path d="M44 40v8M40 44h8" stroke="#D97757"/></svg>
        <h3 class="serif">${title}</h3>
        <p>${text}</p>
        ${cta || ""}
      </div>`;
  }

  // ------------------------------------------------------------------------
  // Motion: scroll reveals, expanding media, word highlight, count-up
  // ------------------------------------------------------------------------
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const HEADER_H = 72;

  function splitWords(text, offset = 0) {
    return text.split(" ").map((w, i) => `<span class="w"><span style="--i:${i + offset}">${esc(w)}</span></span>`).join(" ");
  }

  const REVEAL_SEL = [
    ".section-head", ".stat", ".feature-banner > div", ".field-card", ".r-item", ".goal-card", ".team-strip",
    ".goal-row", ".member-card", ".member-add", ".about-block", ".tax-row", ".meta-strip", ".abstract-block",
    ".form-card", ".upload-intro", ".mission-grid .eyebrow", ".empty", ".field-hero-inner", ".page-head .wrap",
    ".detail-head", ".read-head", ".hm-add-wrap", ".proj-feature", ".proj-row", ".proj-card", ".proj-head", ".proj-cover",
    ".toc", ".article-section", ".proj-info", ".home-proj",
  ].join(",");

  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    let batch = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, d = Math.min(batch++, 6) * 0.08;
      io.unobserve(el);
      el.style.setProperty("--d", d + "s");
      el.classList.add("in");
      if (el.querySelector("[data-count]")) countUp(el);
      setTimeout(() => { el.classList.remove("rv", "in"); el.style.removeProperty("--d"); }, 1150 + d * 1000);
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 }) : null;

  function revealScan(root) {
    if (!io || reduceMotion.matches) return;
    const els = [...(root.matches?.(REVEAL_SEL) ? [root] : []), ...root.querySelectorAll(REVEAL_SEL)];
    els.forEach((el) => {
      if (el.dataset.rv) return;
      el.dataset.rv = "1";
      if (el.parentElement?.closest(".rv")) return;   // parent already animates
      el.classList.remove("fade-in");
      el.classList.add("rv");
      io.observe(el);
    });
  }
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) revealScan(n); })))
    .observe(app, { childList: true, subtree: true });

  function countUp(el) {
    $$("[data-count]", el).forEach((b) => {
      const target = Number(b.dataset.count) || 0;
      if (!target) return;
      const t0 = performance.now(), dur = 1400;
      const step = (t) => {
        const k = clamp((t - t0) / dur);
        b.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      b.textContent = "0";
      requestAnimationFrame(step);
    });
  }

  let fxRaf = 0;
  function runScrollFx() {
    fxRaf = 0;
    const vh = innerHeight, s = scrollY, reduce = reduceMotion.matches;

    // 1. Expanding hero: inset rounded frame → full-bleed, then caption fades in
    const track = $("#xpTrack"), frame = $("#xpFrame");
    if (track && frame) {
      const A = track.getBoundingClientRect().top + s;          // track top in page coords
      const s0 = Math.max(0, A - vh), s1 = A - HEADER_H + vh * 0.55;
      const p = reduce ? 1 : clamp((s - s0) / Math.max(1, s1 - s0));
      const c = reduce ? 1 : clamp((s - (A - HEADER_H + vh * 0.4)) / (vh * 0.3));
      frame.style.setProperty("--p", p.toFixed(4));
      frame.style.setProperty("--c", c.toFixed(4));
    }

    // 2. Elements that widen to full-bleed as they enter the viewport
    $$("[data-expand]").forEach((el) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--p", (reduce ? 1 : clamp((vh - r.top) / (vh * 0.8))).toFixed(4));
    });

    // 3. Mission statement lights up word by word
    $$("[data-words]").forEach((el) => {
      if (!el.dataset.split) {
        el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="mw">${esc(w)}</span>`).join(" ");
        el.dataset.split = "1";
      }
      const r = el.getBoundingClientRect();
      const p = reduce ? 1 : clamp((vh * 0.82 - r.top) / (r.height + vh * 0.28));
      const words = el.children, lit = Math.round(p * words.length);
      for (let i = 0; i < words.length; i++) words[i].classList.toggle("lit", i < lit);
    });

    // 4. Gentle parallax on field illustrations
    if (!reduce) $$(".fc-icon, .fh-icon").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      el.style.transform = `translateY(${((r.top + r.height / 2 - vh / 2) * -0.06).toFixed(1)}px)`;
    });
  }
  const requestFx = () => { if (!fxRaf) fxRaf = requestAnimationFrame(runScrollFx); };
  addEventListener("scroll", requestFx, { passive: true });
  addEventListener("resize", requestFx);

  const loading = () => { app.innerHTML = `<div class="loading"><div class="spinner"></div></div>`; };

  function uploadCTA(field) {
    const href = state.user ? `#/upload${field ? "?field=" + field : ""}` : `#/login?next=${encodeURIComponent("/upload" + (field ? "?field=" + field : ""))}`;
    return `<a class="btn" href="${href}">Upload research</a>`;
  }

  /** Builds the toolbar + list used by both the field page and browse page. */
  function mountListing(container, { field = "", subfield = "", showFieldTabs = false, onSubChange }) {
    const f = field ? fieldBySlug(field) : null;
    const tabs = showFieldTabs
      ? [{ key: "", label: "All", count: state.total }, ...state.fields.map((x) => ({ key: x.slug, label: FIELD_INFO[x.slug].short, count: x.count }))]
      : [{ key: "", label: "All", count: f.count }, ...f.subfields.map((s) => ({ key: s.name, label: s.name, count: s.count }))];
    let active = showFieldTabs ? field : subfield;
    let q = "", sort = "recent";

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs" role="tablist">
          ${tabs.map((t) => `<button class="tab ${t.key === active ? "active" : ""}" data-key="${esc(t.key)}">${esc(t.label)}<i>${t.count}</i></button>`).join("")}
        </div>
        <div class="toolbar-right">
          <label class="search">${SEARCH_ICON}<input type="search" placeholder="Search titles, authors, keywords" aria-label="Search research"></label>
          <select class="select-sm" aria-label="Sort">
            <option value="recent">Newest uploads</option>
            <option value="year">Publication date</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
      </div>
      <div class="result-count"></div>
      <div class="listing" style="margin-top:12px"></div>`;

    const listEl = $(".listing", container), countEl = $(".result-count", container);

    async function load() {
      const p = new URLSearchParams();
      if (showFieldTabs) { if (active) p.set("field", active); }
      else { p.set("field", field); if (active) p.set("subfield", active); }
      if (q) p.set("q", q);
      p.set("sort", sort);
      listEl.style.opacity = ".5";
      const { research } = await api("/api/research?" + p);
      listEl.style.opacity = "";
      countEl.textContent = research.length ? `${research.length} ${research.length === 1 ? "study" : "studies"}` : "";
      if (research.length) {
        listEl.innerHTML = `<div class="r-list">${research.map(researchItem).join("")}</div>`;
      } else if (q) {
        listEl.innerHTML = emptyState({ title: "No matches", text: `Nothing matched “${esc(q)}”. Try a different word or clear the search.` });
      } else {
        const where = showFieldTabs ? (active ? fieldBySlug(active).name : "Humanus") : (active || f.name);
        listEl.innerHTML = emptyState({
          title: "Nothing here yet",
          text: `No research has been filed under ${esc(where)} yet. Be the first to contribute.`,
          cta: uploadCTA(showFieldTabs ? active : field),
        });
      }
    }

    $$(".tab", container).forEach((b) => b.addEventListener("click", () => {
      active = b.dataset.key;
      $$(".tab", container).forEach((x) => x.classList.toggle("active", x === b));
      onSubChange?.(active);
      load();
    }));
    $("input[type=search]", container).addEventListener("input", debounce((e) => { q = e.target.value.trim(); load(); }));
    $("select", container).addEventListener("change", (e) => { sort = e.target.value; load(); });
    load();
  }

  // ------------------------------------------------------------------------
  // Pages
  // ------------------------------------------------------------------------
  async function pageHome() {
    await refreshFields();
    const [{ research }, team, site, { projects }] = await Promise.all([api("/api/research?limit=5"), api("/api/team"), api("/api/site"), api("/api/projects")]);
    const disciplines = state.fields.reduce((n, f) => n + f.subfields.length, 0);
    const featured = research[0];
    const hero = site.hero;

    app.innerHTML = `
      <section class="xp-hero ${hero ? "has-media" : "no-media"}" id="hero">
        <div class="hm-progress" id="heroProgress"><span></span></div>
        <div class="wrap xp-intro">
          <span class="eyebrow intro-fade" style="--i:0"><span class="dot"></span>A library of human inquiry</span>
          <h1 class="display split one-line" id="heroTitle"><span class="fit-inner">${splitWords("Every question,")} <em>${splitWords("in its place.", 2)}</em></span></h1>
          <div class="xp-intro-row">
            <p class="lede intro-fade" style="--i:6">Humanus gathers research across the humanities and the sciences and files each study under the field it advances, so the people who need it can find it.</p>
            <div class="hero-cta intro-fade" style="--i:7">
              ${uploadCTA()}
              <a class="btn btn-ghost" href="#/browse">Explore research</a>
            </div>
          </div>
        </div>
        ${hero ? `
        <div class="xp-track" id="xpTrack">
          <div class="xp-sticky">
            <div class="xp-frame" id="xpFrame">
              <div class="xp-media">${hero.type === "video"
                ? `<video id="heroVideo" src="${esc(hero.url)}" autoplay muted loop playsinline preload="auto"></video>`
                : `<img src="${esc(hero.url)}" alt="">`}</div>
              <div class="xp-shade"></div>
              <div class="xp-caption">
                <div class="wrap">
                  <span class="eyebrow"><span class="dot"></span>${state.fields.length} fields · ${disciplines} disciplines</span>
                  <h2 class="display">One shelf for everything we try to understand.</h2>
                </div>
              </div>
              <div class="hm-controls">
                ${hero.type === "video" ? `<button class="hm-btn" id="heroPlay" aria-label="Pause video">${PAUSE_ICON}</button>` : ""}
                ${site.can_edit ? `<button class="hm-btn hm-btn-text" id="heroChange">Change photo/video</button><button class="hm-btn hm-btn-text" id="heroRemove">Remove</button>` : ""}
              </div>
            </div>
          </div>
        </div>` : site.can_edit ? `
        <div class="wrap hm-add-wrap">
          <button class="hm-add" id="heroAdd">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="26" height="20" rx="3"/><circle cx="11" cy="13" r="2.5"/><path d="m3 23 8-7 6 5 4-3 8 6"/></svg>
            <span><b>Add a photo or video</b><small>It expands to fill the screen as visitors scroll · JPG, PNG, MP4, MOV up to 200 MB</small></span>
          </button>
        </div>` : ""}
        <input type="file" id="heroInput" accept="image/*,video/mp4,video/webm,video/quicktime,.mov,.m4v" hidden>
      </section>

      <section class="wrap">
          <div class="stats">
            <div class="stat"><b data-count="${state.total}">${state.total}</b><span>Studies filed</span></div>
            <div class="stat"><b data-count="${state.researchers}">${state.researchers}</b><span>Contributing researchers</span></div>
            <div class="stat"><b data-count="${state.fields.length}">${state.fields.length}</b><span>Fields of study</span></div>
            <div class="stat"><b data-count="${disciplines}">${disciplines}</b><span>Disciplines</span></div>
          </div>
      </section>

      ${featured ? `
      <section class="feature-band bg-${featured.field} xp-band" data-expand>
        <div class="wrap feature-banner">
          <div>
            <span class="eyebrow" style="color:var(--slate)">Featured · Latest in ${esc(featured.subfield)}</span>
            <h2 class="h2" style="margin:14px 0 12px">${esc(featured.title)}</h2>
            <p class="feature-sub">${esc(featured.authors)}${pubLabel(featured) ? " · " + esc(pubLabel(featured)) : ""}</p>
          </div>
          <div class="feature-actions">
            <a class="btn" href="#/research/${featured.id}">Read more</a>
            <a class="btn btn-ghost btn-on-color" href="#/field/${featured.field}">Explore ${esc(FIELD_INFO[featured.field].short)}</a>
          </div>
        </div>
      </section>` : ""}

      <section class="section" style="padding-top:24px">
        <div class="wrap">
          <div class="section-head">
            <div>
              <h2 class="h2">Explore by field</h2>
              <p class="lede">Five branches of knowledge, nineteen disciplines.</p>
            </div>
            <a class="link-arrow" href="#/about">How we organize research ${ARROW}</a>
          </div>
          <div class="field-grid">
            ${state.fields.map((f) => `
              <a class="field-card bg-${f.slug} fade-in" href="#/field/${f.slug}">
                <div>
                  <div class="fc-icon">${ICON[f.slug]}</div>
                  <h3>${esc(f.name)}</h3>
                  <p style="margin:0 0 20px;color:var(--slate);font-size:15px;max-width:360px">${esc(FIELD_INFO[f.slug].blurb)}</p>
                  <div class="chips">${f.subfields.map((s) => `<span class="chip">${esc(s.name)}${s.count ? `<i>${s.count}</i>` : ""}</span>`).join("")}</div>
                </div>
                <div class="fc-foot">
                  <span>${f.count} ${f.count === 1 ? "study" : "studies"}</span>
                  <span class="fc-arrow">${ARROW_UR}</span>
                </div>
              </a>`).join("")}
          </div>
        </div>
      </section>

      ${projects.length ? `
      <section class="section" style="padding-top:24px">
        <div class="wrap">
          <div class="section-head">
            <div>
              <span class="eyebrow"><span class="dot"></span>Projects</span>
              <h2 class="h2" style="margin-top:12px">Inside the work</h2>
            </div>
            <a class="link-arrow" href="#/projects">All projects ${ARROW}</a>
          </div>
          <div class="proj-cards home-proj">${projects.slice(0, 3).map(projectCard).join("")}</div>
        </div>
      </section>` : ""}

      <section class="section" style="padding-top:24px">
        <div class="wrap">
          <div class="section-head">
            <div>
              <span class="eyebrow"><span class="dot"></span>Team</span>
              <h2 class="h2" style="margin-top:12px">What we’re working toward</h2>
            </div>
            <div class="carousel-controls" id="goalCtl">
              <span class="carousel-count" id="goalCount"></span>
              <button class="circle-btn" data-dir="-1" aria-label="Previous goal"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M13 8H3M7 4 3 8l4 4"/></svg></button>
              <button class="circle-btn" data-dir="1" aria-label="Next goal">${ARROW}</button>
            </div>
          </div>
          <div class="carousel" id="goalTrack">
            ${team.goals.length ? team.goals.map((g, i) => goalCard(g, i)).join("") : `
              <a class="goal-card goal-card-empty" href="#/team?s=goals">
                <span class="goal-num">01</span>
                <div><h3 class="serif">Set your first goal</h3><p>Write down what your group is working toward, so members and visitors can see it.</p></div>
                <span class="link-arrow">Add a goal ${ARROW}</span>
              </a>`}
          </div>
          <div class="team-strip">
            <div class="avatar-stack">
              ${team.members.slice(0, 6).map((m) => `<span class="stack-av" style="background:${SWATCH[m.field] || "var(--ivory-3)"}">${memberPhoto(m, "sm")}</span>`).join("")}
              ${team.members.length > 6 ? `<span class="stack-av stack-more">+${team.members.length - 6}</span>` : ""}
            </div>
            <p>${team.members.length
              ? `<b>${team.members.length} ${team.members.length === 1 ? "member" : "members"}</b> across ${new Set(team.members.map((m) => m.field).filter(Boolean)).size || "our"} ${new Set(team.members.map((m) => m.field).filter(Boolean)).size === 1 ? "field" : "fields"}.`
              : "Introduce the people behind Humanus."}</p>
            <a class="link-arrow" href="#/team">Meet the team ${ARROW}</a>
          </div>
        </div>
      </section>

      <section class="section section-alt xp-band" data-expand>
        <div class="wrap">
          <div class="section-head">
            <div>
              <h2 class="h2">Recently filed</h2>
              <p class="lede">The latest contributions from researchers on Humanus.</p>
            </div>
            <a class="link-arrow" href="#/browse">View all research ${ARROW}</a>
          </div>
          ${research.length
            ? `<div class="r-list">${research.map(researchItem).join("")}</div>`
            : emptyState({ title: "The shelves are empty", text: "No research has been uploaded yet. Create an account and file the first study.", cta: uploadCTA() })}
        </div>
      </section>

      <section class="section mission">
        <div class="wrap mission-grid">
          <h3 class="eyebrow"><span class="dot"></span>Our mission</h3>
          <p class="mission-text" data-words>Humanus exists so that good research isn’t lost. We give every study a clear place among the fields of human knowledge and keep it open to anyone who wants to learn from it.</p>
        </div>
      </section>

      <section class="cta-full">
        <div class="wrap cta-inner">
          <h2>Share what you’ve discovered.</h2>
          <p>Upload a paper, thesis or dataset in a few minutes. File it under its field and it will sit beside related work.</p>
          <div class="actions">
              ${state.user
                ? `<a class="btn" href="#/upload">Upload research</a><a class="btn btn-ghost" href="#/mine">My research</a>`
                : `<a class="btn" href="#/signup">Create an account</a><a class="btn btn-ghost" href="#/login">Log in</a>`}
          </div>
        </div>
        <svg class="glyph" viewBox="0 0 32 32"><path d="M6 26V6M26 26V6M6 16h20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>
      </section>`;
    setupCarousel($("#goalTrack"), $("#goalCtl"), $("#goalCount"));
    setupHero(hero);
    requestFx();
  }

  /** Scale the hero headline so the whole sentence fits on one line. */
  function fitHeadline() {
    const h = $("#heroTitle"), inner = h && $(".fit-inner", h);
    if (!inner) return;
    h.style.fontSize = "";
    const base = parseFloat(getComputedStyle(h).fontSize);
    const avail = h.clientWidth, w = inner.getBoundingClientRect().width;
    if (!w || !avail) return;
    const max = 128, min = 22;
    h.style.fontSize = Math.max(min, Math.min(max, base * (avail * 0.98) / w)).toFixed(1) + "px";
  }
  addEventListener("resize", debounce(fitHeadline, 80));

  function setupHero(hero) {
    fitHeadline();
    document.fonts?.ready.then(fitHeadline);
    const vid = $("#heroVideo"), play = $("#heroPlay");
    if (vid && play) {
      const sync = () => { play.innerHTML = vid.paused ? PLAY_ICON : PAUSE_ICON; play.setAttribute("aria-label", vid.paused ? "Play video" : "Pause video"); };
      play.onclick = () => { vid.paused ? vid.play() : vid.pause(); };
      vid.addEventListener("play", sync); vid.addEventListener("pause", sync);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) vid.pause();
    }
    const input = $("#heroInput");
    const pick = () => input.click();
    $("#heroAdd")?.addEventListener("click", pick);
    $("#heroChange")?.addEventListener("click", pick);
    $("#heroRemove")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Click again to remove"; return; }
      try { await api("/api/site/hero", { method: "DELETE" }); toast("Photo/video removed."); pageHome(); }
      catch (err) { toast(err.message); }
    });
    input.addEventListener("change", () => {
      const f = input.files[0];
      if (!f) return;
      if (f.size > 200 * 1024 * 1024) return toast("That file is larger than 200 MB. Try compressing it first.");
      const bar = $("#heroProgress");
      bar.classList.add("show");
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", "/api/site/hero");
      xhr.setRequestHeader("X-Filename", encodeURIComponent(f.name));
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const pct = Math.round((e.loaded / e.total) * 100);
        $("span", bar).style.width = pct + "%";
        $("span", bar).dataset.pct = pct;
      };
      xhr.onload = () => {
        bar.classList.remove("show");
        let data = {}; try { data = JSON.parse(xhr.responseText); } catch (_) { /* empty */ }
        if (xhr.status >= 200 && xhr.status < 300) { toast("Home page updated."); pageHome(); }
        else toast(data.error || "Upload failed.");
      };
      xhr.onerror = () => { bar.classList.remove("show"); toast("Upload failed. Is the server still running?"); };
      xhr.send(f);
    });
  }

  function setupCarousel(track, ctl, countEl) {
    const cards = () => $$(".goal-card", track);
    const n = cards().length;
    const pad = (x) => String(x).padStart(2, "0");
    const update = () => {
      const left = track.scrollLeft;
      let idx = 0;
      cards().forEach((c, i) => { if (c.offsetLeft - track.offsetLeft <= left + 20) idx = i; });
      countEl.textContent = `${pad(idx + 1)} / ${pad(n)}`;
      $$("button", ctl)[0].disabled = left <= 2;
      $$("button", ctl)[1].disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    };
    $$("button", ctl).forEach((b) => b.addEventListener("click", () => {
      const w = cards()[0]?.getBoundingClientRect().width || 400;
      track.scrollBy({ left: Number(b.dataset.dir) * (w + 20), behavior: "smooth" });
    }));
    track.addEventListener("scroll", debounce(update, 60), { passive: true });
    update();
  }

  // ------------------------------------------------------------------------
  // Team helpers
  // ------------------------------------------------------------------------
  const STATUS_CLASS = { "Planned": "st-planned", "In progress": "st-progress", "Achieved": "st-done" };
  const pad2 = (i) => String(i + 1).padStart(2, "0");

  function statusPill(s) {
    const icon = s === "Achieved"
      ? `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m2.5 6.5 2.5 2.5 4.5-6"/></svg>`
      : `<span class="st-dot"></span>`;
    return `<span class="status ${STATUS_CLASS[s] || ""}">${icon}${esc(s)}</span>`;
  }

  function goalCard(g, i) {
    return `
      <a class="goal-card" href="#/team?s=goals">
        <span class="goal-num">${pad2(i)}</span>
        <div><h3 class="serif">${esc(g.title)}</h3>${g.description ? `<p>${esc(g.description)}</p>` : ""}</div>
        <div class="goal-foot">${statusPill(g.status)}${g.target ? `<span class="muted">${esc(g.target)}</span>` : ""}</div>
      </a>`;
  }

  function memberPhoto(m, size = "") {
    return m.has_photo
      ? `<img src="/api/members/${m.id}/photo?v=${esc(m.photo_v)}" alt="${esc(m.name)}" loading="lazy">`
      : `<span class="initials ${size}">${esc(initials(m.name))}</span>`;
  }

  /** Small modal dialog. Returns { el, close }. */
  function openModal(title, bodyHTML) {
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head"><h2 class="serif">${esc(title)}</h2>
          <button class="modal-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>
        <div class="form-error" id="err"></div>
        ${bodyHTML}
      </div>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => wrap.classList.add("open"));
    const close = () => {
      wrap.classList.remove("open");
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      setTimeout(() => wrap.remove(), 200);
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(); });
    $(".modal-x", wrap).onclick = close;
    setTimeout(() => $("input, textarea", wrap)?.focus(), 50);
    return { el: wrap, close };
  }

  function disciplineOptions(selected) {
    return `<option value="">— None —</option>` + state.fields.map((f) =>
      `<optgroup label="${esc(f.name)}">${f.subfields.map((s) => `<option ${s.name === selected ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</optgroup>`).join("");
  }

  function memberForm(m, onSaved) {
    m = m || {};
    let photo = null, removePhoto = false;
    const { el, close } = openModal(m.id ? "Edit member" : "Add a member", `
      <form id="mf" novalidate>
        <div class="photo-row">
          <div class="photo-preview" id="pp">${m.id ? memberPhoto(m) : `<span class="initials">+</span>`}</div>
          <div>
            <button type="button" class="btn btn-ghost btn-sm" id="pickPhoto">Choose photo</button>
            ${m.has_photo ? `<button type="button" class="btn btn-ghost btn-sm" id="rmPhoto">Remove</button>` : ""}
            <p class="hint" style="margin:8px 0 0">Optional · PNG, JPG or WEBP · up to 5 MB</p>
          </div>
          <input type="file" id="photoInput" accept=".png,.jpg,.jpeg,.webp,.gif" hidden>
        </div>
        <div class="field-row"><label for="mn">Name</label><input class="input" id="mn" value="${esc(m.name || "")}" required></div>
        <div class="grid-2">
          <div class="field-row"><label for="mr">Role</label><input class="input" id="mr" value="${esc(m.role || "")}" placeholder="e.g. Principal Investigator"></div>
          <div class="field-row"><label for="md">Discipline</label><select class="select" id="md">${disciplineOptions(m.discipline)}</select></div>
        </div>
        <div class="field-row"><label for="mb">Introduction</label><textarea class="textarea" id="mb" style="min-height:120px" placeholder="A few sentences about their background and research interests.">${esc(m.bio || "")}</textarea></div>
        <div class="field-row"><label for="ml">Website or email <span class="muted">(optional)</span></label><input class="input" id="ml" value="${esc((m.link || "").replace(/^mailto:/, ""))}" placeholder="https://… or name@university.edu"></div>
        <div class="form-actions" style="margin-top:24px">
          ${m.id ? `<button type="button" class="btn btn-danger" id="delM" style="margin-right:auto">Delete</button>` : ""}
          <button type="button" class="btn btn-ghost" id="cancelM">Cancel</button>
          <button class="btn" type="submit">${m.id ? "Save changes" : "Add member"}</button>
        </div>
      </form>`);
    $("#cancelM", el).onclick = close;
    $("#pickPhoto", el).onclick = () => $("#photoInput", el).click();
    $("#rmPhoto", el)?.addEventListener("click", () => { removePhoto = true; photo = null; $("#pp", el).innerHTML = `<span class="initials">${esc(initials($("#mn", el).value))}</span>`; });
    $("#photoInput", el).onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 5 * 1024 * 1024) return showErr("That photo is larger than 5 MB.");
      photo = f; removePhoto = false;
      $("#pp", el).innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
    };
    $("#delM", el)?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Click again to delete"; return; }
      try { await api(`/api/members/${m.id}`, { method: "DELETE" }); close(); toast("Member removed."); onSaved(); }
      catch (err) { showErr(err.message); }
    });
    $("#mf", el).addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", el); btn.disabled = true;
      try {
        const body = { name: $("#mn", el).value.trim(), role: $("#mr", el).value.trim(), discipline: $("#md", el).value,
          bio: $("#mb", el).value.trim(), link: $("#ml", el).value.trim(), remove_photo: removePhoto };
        if (photo) body.photo = { name: photo.name, data: await readB64(photo) };
        await api(m.id ? `/api/members/${m.id}` : "/api/members", { method: m.id ? "PUT" : "POST", body });
        close(); toast(m.id ? "Member updated." : "Member added."); onSaved();
      } catch (err) { showErr(err.message); btn.disabled = false; }
    });
  }

  function goalForm(g, statuses, onSaved) {
    g = g || {};
    const { el, close } = openModal(g.id ? "Edit goal" : "Add a goal", `
      <form id="gf" novalidate>
        <div class="field-row"><label for="gt">Goal</label><input class="input" id="gt" value="${esc(g.title || "")}" placeholder="e.g. Publish 20 peer-reviewed studies" required></div>
        <div class="field-row"><label for="gd">Description</label><textarea class="textarea" id="gd" style="min-height:120px" placeholder="Why it matters and how you’ll get there.">${esc(g.description || "")}</textarea></div>
        <div class="grid-2">
          <div class="field-row"><label for="gs">Status</label><select class="select" id="gs">${statuses.map((s) => `<option ${s === (g.status || "In progress") ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></div>
          <div class="field-row"><label for="gtg">Target <span class="muted">(optional)</span></label><input class="input" id="gtg" value="${esc(g.target || "")}" placeholder="e.g. Spring 2027"></div>
        </div>
        <div class="form-actions" style="margin-top:24px">
          ${g.id ? `<button type="button" class="btn btn-danger" id="delG" style="margin-right:auto">Delete</button>` : ""}
          <button type="button" class="btn btn-ghost" id="cancelG">Cancel</button>
          <button class="btn" type="submit">${g.id ? "Save changes" : "Add goal"}</button>
        </div>
      </form>`);
    $("#cancelG", el).onclick = close;
    $("#delG", el)?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Click again to delete"; return; }
      try { await api(`/api/goals/${g.id}`, { method: "DELETE" }); close(); toast("Goal removed."); onSaved(); }
      catch (err) { showErr(err.message); }
    });
    $("#gf", el).addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", el); btn.disabled = true;
      try {
        await api(g.id ? `/api/goals/${g.id}` : "/api/goals", { method: g.id ? "PUT" : "POST", body: {
          title: $("#gt", el).value.trim(), description: $("#gd", el).value.trim(), status: $("#gs", el).value, target: $("#gtg", el).value.trim(),
        } });
        close(); toast(g.id ? "Goal updated." : "Goal added."); onSaved();
      } catch (err) { showErr(err.message); btn.disabled = false; }
    });
  }

  async function pageTeam(params) {
    await refreshFields();
    const team = await api("/api/team");
    const reload = () => pageTeam(new URLSearchParams()).then(() => {});
    const loginHref = `#/login?next=${encodeURIComponent("/team")}`;
    const counts = Object.fromEntries(team.statuses.map((s) => [s, team.goals.filter((g) => g.status === s).length]));
    const editIcon = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M11 2.5 13.5 5 6 12.5H3.5V10z"/></svg>`;

    app.innerHTML = `
      <section class="page-head fade-in" style="padding-bottom:56px">
        <div class="wrap">
          <span class="eyebrow"><span class="dot"></span>Team</span>
          <h1 class="display" style="margin:20px 0 28px;max-width:980px">The people behind the work, and what we’re working toward.</h1>
          <div class="team-intro">
            <p class="lede" style="margin:0">Humanus is built by researchers from many disciplines. Here’s who we are and the goals that guide us.</p>
            <div class="hero-cta">
              ${state.user
                ? `<button class="btn" id="addMember">Add a member</button><button class="btn btn-ghost" id="addGoal">Add a goal</button>`
                : `<a class="btn" href="${loginHref}">Log in to edit</a>`}
            </div>
          </div>
          <nav class="jump"><a href="#" data-jump="goals">Our goals <i>${team.goals.length}</i></a><a href="#" data-jump="members">Members <i>${team.members.length}</i></a></nav>
        </div>
      </section>

      <section class="section" id="goals" style="padding-top:24px">
        <div class="wrap">
          <div class="section-head">
            <div>
              <h2 class="h2">Our goals</h2>
              ${team.goals.length ? `<p class="lede">${team.statuses.filter((s) => counts[s]).map((s) => `${counts[s]} ${s.toLowerCase()}`).join(" · ")}</p>` : ""}
            </div>
          </div>
          ${team.goals.length ? `
            <ol class="goal-list">
              ${team.goals.map((g, i) => `
                <li class="goal-row fade-in">
                  <span class="goal-num">${pad2(i)}</span>
                  <div><h3 class="serif">${esc(g.title)}</h3>${g.description ? `<p>${esc(g.description)}</p>` : ""}</div>
                  <div class="goal-side">
                    ${statusPill(g.status)}
                    ${g.target ? `<span class="muted">Target: ${esc(g.target)}</span>` : ""}
                    ${g.can_edit ? `<button class="icon-btn" data-edit-goal="${g.id}" aria-label="Edit goal">${editIcon} Edit</button>` : ""}
                  </div>
                </li>`).join("")}
            </ol>`
          : emptyState({ title: "No goals yet", text: "Set out what your group is working toward. Goals appear here and on the home page.",
              cta: state.user ? `<button class="btn" data-add="goal">Add a goal</button>` : `<a class="btn" href="${loginHref}">Log in to add goals</a>` })}
        </div>
      </section>

      <section class="section section-alt xp-band" data-expand id="members">
        <div class="wrap">
          <div class="section-head">
            <div>
              <h2 class="h2">Members</h2>
              <p class="lede">${team.members.length ? `${team.members.length} ${team.members.length === 1 ? "person" : "people"} contributing to Humanus.` : "Introduce the researchers in your group."}</p>
            </div>
          </div>
          ${team.members.length ? `
            <div class="member-grid">
              ${team.members.map((m) => `
                <article class="member-card fade-in">
                  <div class="member-photo" style="background:${SWATCH[m.field] || "var(--ivory-3)"}">${memberPhoto(m, "lg")}</div>
                  <div class="member-body">
                    <h3 class="serif">${esc(m.name)}</h3>
                    ${m.role ? `<div class="member-role">${esc(m.role)}</div>` : ""}
                    ${m.discipline ? `<a class="chip member-disc" href="#/field/${m.field}?sub=${encodeURIComponent(m.discipline)}"><span class="swatch" style="background:${SWATCH[m.field]}"></span>${esc(m.discipline)}</a>` : ""}
                    ${m.bio ? `<p class="member-bio">${esc(m.bio)}</p>` : ""}
                    <div class="member-foot">
                      ${m.link ? `<a class="link-arrow" href="${esc(m.link)}" ${m.link.startsWith("mailto:") ? "" : 'target="_blank" rel="noopener noreferrer"'}>${m.link.startsWith("mailto:") ? "Email" : "Website"} ${ARROW_UR}</a>` : "<span></span>"}
                      ${m.can_edit ? `<button class="icon-btn" data-edit-member="${m.id}" aria-label="Edit ${esc(m.name)}">${editIcon} Edit</button>` : ""}
                    </div>
                  </div>
                </article>`).join("")}
              ${state.user ? `<button class="member-add" data-add="member"><span>+</span>Add a member</button>` : ""}
            </div>`
          : emptyState({ title: "No members yet", text: "Add a short introduction for each person in your group, with a photo, role and discipline.",
              cta: state.user ? `<button class="btn" data-add="member">Add a member</button>` : `<a class="btn" href="${loginHref}">Log in to add members</a>` })}
        </div>
      </section>`;

    const openMember = (m) => memberForm(m, reload);
    const openGoal = (g) => goalForm(g, team.statuses, reload);
    $("#addMember")?.addEventListener("click", () => openMember());
    $("#addGoal")?.addEventListener("click", () => openGoal());
    $$("[data-add=member]").forEach((b) => b.onclick = () => openMember());
    $$("[data-add=goal]").forEach((b) => b.onclick = () => openGoal());
    $$("[data-edit-member]").forEach((b) => b.onclick = () => openMember(team.members.find((m) => m.id == b.dataset.editMember)));
    $$("[data-edit-goal]").forEach((b) => b.onclick = () => openGoal(team.goals.find((g) => g.id == b.dataset.editGoal)));
    $$("[data-jump]").forEach((a) => a.onclick = (e) => { e.preventDefault(); $("#" + a.dataset.jump).scrollIntoView({ behavior: "smooth" }); });
    const s = params.get("s");
    if (s === "goals" || s === "members") setTimeout(() => $("#" + s)?.scrollIntoView({ behavior: "smooth" }), 80);
  }

  async function pageField(slug, params) {
    await refreshFields();
    const f = fieldBySlug(slug);
    if (!f) return pageNotFound();
    const sub = params.get("sub") || "";
    app.innerHTML = `
      <section class="field-hero bg-${slug} fade-in">
        <div class="wrap field-hero-inner">
          <div>
            <div class="breadcrumb"><a href="#/">Home</a><span>/</span><a href="#/browse">Research</a><span>/</span><span>${esc(f.name)}</span></div>
            <h1 class="h1">${esc(f.name)}</h1>
            <p class="lede" style="margin:16px 0 28px">${esc(FIELD_INFO[slug].blurb)}</p>
            ${uploadCTA(slug)}
          </div>
          <div class="fh-icon">${ICON[slug]}</div>
        </div>
      </section>
      <section class="wrap" style="padding-bottom:96px" id="listing"></section>`;
    mountListing($("#listing"), {
      field: slug, subfield: f.subfields.some((s) => s.name === sub) ? sub : "",
      onSubChange: (s) => history.replaceState(null, "", `#/field/${slug}${s ? "?sub=" + encodeURIComponent(s) : ""}`),
    });
  }

  async function pageBrowse(params) {
    await refreshFields();
    const field = params.get("field") || "";
    app.innerHTML = `
      <section class="page-head fade-in">
        <div class="wrap">
          <span class="eyebrow"><span class="dot"></span>The library</span>
          <div class="page-head-row" style="margin-top:16px">
            <h1 class="h1">All research</h1>
            ${uploadCTA()}
          </div>
        </div>
      </section>
      <section class="wrap" style="padding-bottom:96px" id="listing"></section>`;
    mountListing($("#listing"), {
      showFieldTabs: true, field: fieldBySlug(field) ? field : "",
      onSubChange: (s) => history.replaceState(null, "", `#/browse${s ? "?field=" + s : ""}`),
    });
  }

  async function pageDetail(id) {
    let r;
    try { ({ research: r } = await api(`/api/research/${id}`)); }
    catch (e) { return pageNotFound("This study could not be found."); }
    app.innerHTML = `
      <article class="detail fade-in">
        <header class="read-head">
            <div class="breadcrumb"><a href="#/">Home</a><span>/</span><a href="#/field/${r.field}">${esc(r.field_name)}</a><span>/</span><a href="#/field/${r.field}?sub=${encodeURIComponent(r.subfield)}">${esc(r.subfield)}</a></div>
            <span class="eyebrow"><span class="dot" style="background:${SWATCH[r.field]};outline:1px solid rgba(0,0,0,.15)"></span>${esc(r.subfield)} · ${esc(r.field_name)}</span>
            <h1>${esc(r.title)}</h1>
            <div class="authors">${esc(r.authors)}</div>
            <div class="detail-actions">
              ${r.has_file ? `<a class="btn" href="/api/research/${r.id}/file" target="_blank" rel="noopener">${DOC_ICON} Download ${esc((r.file_name.split(".").pop() || "").toUpperCase())} · ${fmtSize(r.file_size)}</a>` : ""}
              ${r.link ? `<a class="btn btn-ghost" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">View external link ${ARROW_UR}</a>` : ""}
              ${r.is_owner ? `<button class="btn btn-danger" id="delBtn">Delete this research</button>` : ""}
            </div>
        </header>
        <div class="meta-col">
          <dl class="meta-strip">
            <div><dt>Field</dt><dd><a href="#/field/${r.field}" style="border-bottom:1px solid var(--faint)">${esc(r.field_name)}</a></dd></div>
            <div><dt>Discipline</dt><dd>${esc(r.subfield)}</dd></div>
            ${pubLabel(r) ? `<div><dt>Published</dt><dd>${esc(pubLabel(r))}</dd></div>` : ""}
            <div><dt>Uploaded by</dt><dd>${esc(r.owner.display_name)}</dd></div>
            <div><dt>Filed on</dt><dd>${fmtDate(r.created_at)}</dd></div>
            ${r.keywords.length ? `<div class="meta-wide"><dt>Keywords</dt><dd class="kw">${r.keywords.map((k) => `<span>${esc(k)}</span>`).join("")}</dd></div>` : ""}
          </dl>
        </div>
        <div class="read-col">
          <section class="abstract-block">
            <div class="abstract-label">Abstract</div>
            <div class="abstract">${r.abstract.replace(/\r/g, "").split(/\n\s*\n/).map((para) => `<p>${esc(para.trim()).replace(/\n/g, "<br>")}</p>`).join("")}</div>
          </section>
        </div>
        <div id="relatedResearch"></div>
      </article>`;
    api(`/api/research?field=${r.field}&limit=4`).then(({ research }) => {
      const rel = research.filter((x) => x.id !== r.id).slice(0, 3);
      if (!rel.length || !$("#relatedResearch")) return;
      $("#relatedResearch").innerHTML = `
        <section class="section section-alt xp-band" data-expand>
          <div class="wrap">
            <div class="section-head"><h2 class="h2">Related research</h2><a class="link-arrow" href="#/field/${r.field}">View more ${ARROW}</a></div>
            <div class="r-list">${rel.map(researchItem).join("")}</div>
          </div>
        </section>`;
      requestFx();
    }).catch(() => {});
    $("#delBtn")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Click again to confirm"; return; }
      b.disabled = true;
      try { await api(`/api/research/${r.id}`, { method: "DELETE" }); toast("Research deleted."); go("/mine"); }
      catch (err) { toast(err.message); b.disabled = false; }
    });
  }

  function authLayout(inner, quote) {
    app.innerHTML = `
      <section class="auth-full fade-in">
        <svg class="orbits" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#141413" stroke-width=".6" aria-hidden="true">
          ${[120, 210, 300, 390, 480, 570, 660].map((r) => `<circle cx="600" cy="400" r="${r}"/>`).join("")}
          <circle cx="600" cy="100" r="7" fill="#D97757" stroke="none"/><circle cx="990" cy="400" r="4.5" fill="#141413" stroke="none"/><circle cx="270" cy="560" r="3.5" fill="#141413" stroke="none"/>
        </svg>
        <div class="auth-card">${inner}</div>
        <blockquote class="auth-quote">${quote}</blockquote>
      </section>`;
  }

  function pageLogin(params) {
    const next = params.get("next") || "/";
    if (state.user) return go(next);
    authLayout(`
      <h1 class="serif">Welcome back</h1>
      <p class="sub">Log in with your Humanus ID to upload and manage research.</p>
      <div class="form-error" id="err"></div>
      <form id="f" novalidate>
        <div class="field-row"><label for="u">ID</label><input class="input" id="u" name="username" autocomplete="username" required autofocus></div>
        <div class="field-row"><label for="p">Password</label><input class="input" id="p" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn btn-block" type="submit">Log in</button>
      </form>
      <p class="form-foot">New to Humanus? <a href="#/signup${next !== "/" ? "?next=" + encodeURIComponent(next) : ""}">Create an account</a></p>`,
      `“Knowledge grows only when it is shared and set beside the work of others.”<footer>The principle behind Humanus</footer>`);
    $("#f").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", e.target); btn.disabled = true;
      try {
        const { user } = await api("/api/login", { method: "POST", body: { username: $("#u").value, password: $("#p").value } });
        state.user = user; renderHeader(); toast(`Welcome back, ${user.display_name}.`); go(next);
      } catch (err) { showErr(err.message); btn.disabled = false; }
    });
  }

  function pageSignup(params) {
    const next = params.get("next") || "/upload";
    if (state.user) return go(next);
    authLayout(`
      <h1 class="serif">Create your account</h1>
      <p class="sub">Choose an ID and password. You’ll use them to upload and manage your research.</p>
      <div class="form-error" id="err"></div>
      <form id="f" novalidate>
        <div class="field-row"><label for="u">ID</label><input class="input" id="u" autocomplete="username" required autofocus><span class="hint">3–32 characters: letters, numbers, dot, dash or underscore.</span></div>
        <div class="field-row"><label for="d">Full name</label><input class="input" id="d" autocomplete="name" placeholder="As it should appear on your research"></div>
        <div class="field-row"><label for="a">Affiliation <span class="muted">(optional)</span></label><input class="input" id="a" autocomplete="organization" placeholder="University, lab or institute"></div>
        <div class="field-row"><label for="p">Password</label><input class="input" id="p" type="password" autocomplete="new-password" required><span class="hint">At least 8 characters.</span></div>
        <div class="field-row"><label for="p2">Confirm password</label><input class="input" id="p2" type="password" autocomplete="new-password" required></div>
        <button class="btn btn-block" type="submit">Create account</button>
      </form>
      <p class="form-foot">Already have an account? <a href="#/login${next !== "/upload" ? "?next=" + encodeURIComponent(next) : ""}">Log in</a></p>`,
      `“The humanities ask what it means to be human; the sciences ask how the world works. Both belong on the same shelf.”<footer>Why we built Humanus</footer>`);
    $("#f").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("#p").value !== $("#p2").value) return showErr("Passwords don’t match.");
      const btn = $("button[type=submit]", e.target); btn.disabled = true;
      try {
        const { user } = await api("/api/register", { method: "POST", body: {
          username: $("#u").value.trim(), display_name: $("#d").value.trim(), affiliation: $("#a").value.trim(), password: $("#p").value,
        } });
        state.user = user; renderHeader(); toast("Account created. Welcome to Humanus."); go(next);
      } catch (err) { showErr(err.message); btn.disabled = false; }
    });
  }

  function showErr(msg) {
    const el = $("#err"); el.textContent = msg; el.classList.add("show");
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function pageUpload(params) {
    if (!state.user) return go("/login?next=" + encodeURIComponent("/upload" + (params.toString() ? "?" + params : "")));
    await refreshFields();
    let field = fieldBySlug(params.get("field")) ? params.get("field") : "";
    let subfield = "";
    let file = null;

    app.innerHTML = `
      <section class="upload-page fade-in">
        <div class="wrap upload-grid">
          <div class="upload-intro">
            <span class="eyebrow"><span class="dot"></span>Contribute</span>
            <h1 class="serif">Upload research</h1>
            <p class="muted" style="margin:0">Your study will be filed under the field and discipline you choose, and anyone can find it there.</p>
            <ol>
              <li>Choose the field and discipline your work belongs to.</li>
              <li>Describe it with a title, authors and an abstract.</li>
              <li>Attach the paper or add a link. You can delete it at any time.</li>
            </ol>
          </div>
          <form class="form-card" id="uf" novalidate>
            <div class="form-error" id="err"></div>
            <div class="form-section">
              <h2 class="serif">Field of study</h2>
              <div class="field-picker">
                ${state.fields.map((f) => `<button type="button" class="field-option" data-slug="${f.slug}">${ICON[f.slug]}<span>${esc(f.name)}</span></button>`).join("")}
              </div>
              <div class="field-row" id="subRow" style="display:none;margin-bottom:0">
                <label>Discipline</label>
                <div class="sub-picker" id="subPicker"></div>
              </div>
            </div>
            <div class="form-section">
              <h2 class="serif">About the research</h2>
              <div class="field-row"><label for="t">Title</label><input class="input" id="t" maxlength="300" required></div>
              <div class="grid-2">
                <div class="field-row"><label for="au">Author(s)</label><input class="input" id="au" value="${esc(state.user.display_name)}" placeholder="Separate with commas"></div>
                <div class="field-row"><label for="y">Date of publication</label><input class="input" id="y" type="date" min="1000-01-01" max="2100-12-31" value="${todayISO()}"><span class="hint" id="yPreview"></span></div>
              </div>
              <div class="field-row"><label for="ab">Abstract</label><textarea class="textarea" id="ab" placeholder="Summarize the question, method and findings."></textarea></div>
              <div class="field-row"><label for="kw">Keywords <span class="muted">(optional)</span></label><input class="input" id="kw" placeholder="e.g. epistemology, virtue ethics"><span class="hint">Separate with commas.</span></div>
            </div>
            <div class="form-section">
              <h2 class="serif">Files &amp; links</h2>
              <div id="fileSlot"></div>
              <input type="file" id="fileInput" hidden accept=".pdf,.doc,.docx,.txt,.md,.rtf,.odt,.tex,.ppt,.pptx,.xls,.xlsx,.csv,.zip">
              <div class="field-row" style="margin-top:18px;margin-bottom:0"><label for="ln">External link <span class="muted">(optional)</span></label><input class="input" id="ln" type="url" placeholder="https://doi.org/…"></div>
            </div>
            <div class="form-actions">
              <a class="btn btn-ghost" href="#/">Cancel</a>
              <button class="btn btn-clay" type="submit" id="submitBtn">Publish to Humanus</button>
            </div>
          </form>
        </div>
      </section>`;

    const renderSubs = () => {
      $$(".field-option").forEach((b) => b.classList.toggle("selected", b.dataset.slug === field));
      const f = fieldBySlug(field);
      $("#subRow").style.display = f ? "" : "none";
      if (!f) return;
      if (!f.subfields.some((s) => s.name === subfield)) subfield = "";
      $("#subPicker").innerHTML = f.subfields.map((s) => `<button type="button" class="tab ${s.name === subfield ? "active" : ""}" data-sub="${esc(s.name)}">${esc(s.name)}</button>`).join("");
      $$("#subPicker .tab").forEach((b) => b.onclick = () => { subfield = b.dataset.sub; renderSubs(); });
    };
    $$(".field-option").forEach((b) => b.onclick = () => { field = b.dataset.slug; renderSubs(); });
    renderSubs();

    const renderFile = () => {
      const slot = $("#fileSlot");
      if (file) {
        slot.innerHTML = `<div class="file-chosen"><span class="fi">${esc(file.name.split(".").pop().slice(0, 4))}</span><span class="fn"><b>${esc(file.name)}</b><small>${fmtSize(file.size)}</small></span><button type="button" id="rmFile" aria-label="Remove file"><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.6"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>`;
        $("#rmFile").onclick = () => { file = null; $("#fileInput").value = ""; renderFile(); };
      } else {
        slot.innerHTML = `<div class="dropzone" id="dz" tabindex="0" role="button">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M16 21V7M10 12l6-6 6 6"/><path d="M6 20v5h20v-5"/></svg>
          <strong>Drop your file here, or click to browse</strong>
          <p>PDF, Word, LaTeX, slides, spreadsheets or ZIP · up to 25 MB</p></div>`;
        const dz = $("#dz");
        dz.onclick = () => $("#fileInput").click();
        dz.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#fileInput").click(); } };
        dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("drag"); };
        dz.ondragleave = () => dz.classList.remove("drag");
        dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove("drag"); pick(e.dataTransfer.files[0]); };
      }
    };
    const pick = (f) => {
      if (!f) return;
      if (f.size > 25 * 1024 * 1024) return showErr("That file is larger than 25 MB.");
      file = f; renderFile();
    };
    $("#fileInput").onchange = (e) => pick(e.target.files[0]);
    renderFile();

    const yPrev = () => { const v = $("#y").value; $("#yPreview").textContent = v ? "Shown as " + fmtISO(v) : "Optional"; };
    $("#y").addEventListener("input", yPrev); yPrev();

    $("#uf").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!field) return showErr("Please choose a field of study.");
      if (!subfield) return showErr("Please choose a discipline within " + fieldBySlug(field).name + ".");
      const btn = $("#submitBtn"); btn.disabled = true; btn.textContent = "Publishing…";
      try {
        const body = {
          field, subfield,
          title: $("#t").value.trim(), authors: $("#au").value.trim(), pub_date: $("#y").value,
          abstract: $("#ab").value.trim(), keywords: $("#kw").value, link: $("#ln").value.trim(),
        };
        if (file) body.file = { name: file.name, data: await readB64(file) };
        const { id } = await api("/api/research", { method: "POST", body });
        toast("Your research has been filed.");
        go(`/research/${id}`);
      } catch (err) {
        showErr(err.message); btn.disabled = false; btn.textContent = "Publish to Humanus";
      }
    });
  }

  async function pageMine() {
    if (!state.user) return go("/login?next=/mine");
    const { research } = await api("/api/research?mine=1");
    const byField = {};
    research.forEach((r) => { byField[r.field] = (byField[r.field] || 0) + 1; });
    app.innerHTML = `
      <section class="page-head fade-in">
        <div class="wrap">
          <span class="eyebrow"><span class="dot"></span>${esc(state.user.display_name)}${state.user.affiliation ? " · " + esc(state.user.affiliation) : ""}</span>
          <div class="page-head-row" style="margin-top:16px">
            <h1 class="h1">My research</h1>
            <a class="btn" href="#/upload">Upload research</a>
          </div>
          ${research.length ? `<div class="chips" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:24px">${Object.entries(byField).map(([k, n]) => `<span class="chip" style="background:${SWATCH[k]}">${esc(FIELD_INFO[k].short)}<i>${n}</i></span>`).join("")}</div>` : ""}
        </div>
      </section>
      <section class="wrap" style="padding-bottom:96px">
        ${research.length
          ? `<div class="r-list">${research.map(researchItem).join("")}</div>`
          : emptyState({ title: "You haven’t filed anything yet", text: "Upload your first study and it will appear here and in its field.", cta: `<a class="btn" href="#/upload">Upload research</a>` })}
      </section>`;
  }

  async function pageAbout() {
    await refreshFields();
    app.innerHTML = `
      <section class="page-head fade-in" style="padding-bottom:24px">
        <div class="wrap">
          <span class="eyebrow"><span class="dot"></span>About Humanus</span>
          <h1 class="display" style="margin:20px 0 24px;max-width:900px">A shared shelf for everything we try to understand.</h1>
          <p class="lede">Humanus organizes research by the field it advances. Researchers create an account, upload their work and file it under one of five branches of knowledge. Anyone can browse and read what’s there.</p>
          <div class="about-blocks">
            <div class="about-block"><span class="num">01</span><h3 class="serif">Organized</h3><p>Every study sits in one field and one discipline, so related work stays together.</p></div>
            <div class="about-block"><span class="num">02</span><h3 class="serif">Open</h3><p>Browsing and reading need no account. Only uploading does, so contributors are accountable for what they file.</p></div>
            <div class="about-block"><span class="num">03</span><h3 class="serif">Yours</h3><p>You control your uploads and can remove them at any time from your research page.</p></div>
          </div>
        </div>
      </section>
      <section class="section">
        <div class="wrap">
          <h2 class="h2">The taxonomy</h2>
          <div class="taxonomy">
            ${state.fields.map((f) => `
              <a class="tax-row" href="#/field/${f.slug}">
                ${ICON[f.slug]}
                <div><h3 class="serif">${esc(f.name)}</h3><p class="muted" style="margin:6px 0 0;font-size:14px">${esc(FIELD_INFO[f.slug].blurb)}</p></div>
                <div class="chips" style="display:flex;flex-wrap:wrap;gap:6px">${f.subfields.map((s) => `<span class="chip">${esc(s.name)}</span>`).join("")}</div>
              </a>`).join("")}
          </div>
        </div>
      </section>`;
  }

  function pageNotFound(msg) {
    app.innerHTML = `<section class="wrap" style="padding:120px 32px">${emptyState({ title: "Page not found", text: esc(msg || "We couldn’t find what you were looking for."), cta: `<a class="btn" href="#/">Back to home</a>` })}</section>`;
  }

  // ------------------------------------------------------------------------
  // Projects
  // ------------------------------------------------------------------------
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDay = (iso, ts) => {
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; }
    return ts ? fmtDate(ts) : "";
  };
  const projTitle = (p) => p.name && p.headline
    ? `<b>${esc(p.name)}:</b> ${esc(p.headline)}`
    : `<b>${esc(p.name || p.headline)}</b>`;
  const projTitleText = (p) => p.name && p.headline ? `${p.name}: ${p.headline}` : (p.name || p.headline);

  /** Tiny formatter: **bold**, *italic*, [text](url), [^n] footnotes, "- " bullets, "> " quotes, blank-line paragraphs. */
  function richText(src) {
    const inline = (t) => esc(t)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\[\^(\d+)\]/g, '<sup class="fn-ref"><button type="button" data-fn="$1" id="fnref-$1">$1</button></sup>');
    const kindOf = (l) => /^\s*[-•]\s+/.test(l) ? "ul" : /^\s*\d+[.)]\s+/.test(l) ? "ol" : /^\s*>\s?/.test(l) ? "q" : l.trim() ? "p" : "";
    const strip = { ul: (l) => l.replace(/^\s*[-•]\s+/, ""), ol: (l) => l.replace(/^\s*\d+[.)]\s+/, ""), q: (l) => l.replace(/^\s*>\s?/, ""), p: (l) => l };
    const groups = [];
    String(src || "").replace(/\r/g, "").split("\n").forEach((l) => {
      const k = kindOf(l), last = groups[groups.length - 1];
      if (!k) { groups.push(null); return; }
      if (last && last.k === k) last.lines.push(strip[k](l)); else groups.push({ k, lines: [strip[k](l)] });
    });
    return groups.filter(Boolean).map(({ k, lines }) =>
      k === "ul" ? `<ul>${lines.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`
      : k === "ol" ? `<ol>${lines.map((l) => `<li>${inline(l)}</li>`).join("")}</ol>`
      : k === "q" ? `<blockquote>${inline(lines.join(" "))}</blockquote>`
      : `<p>${lines.map(inline).join("<br>")}</p>`).join("");
  }

  function mediaTag(a, cls = "") {
    if (!a) return "";
    return a.kind === "video"
      ? `<video class="${cls}" src="${esc(a.url)}" autoplay muted loop playsinline controls preload="metadata"></video>`
      : `<img class="${cls}" src="${esc(a.url)}" alt="" loading="lazy">`;
  }
  const coverURL = (p) => p.cover ? `/media/${p.cover}` : "";
  const isVideo = (name) => /\.(mp4|webm|mov|m4v)$/i.test(name || "");

  function coverThumb(p, cls = "") {
    if (!p.cover) return `<div class="${cls} cover-ph bg-${p.field}">${ICON[p.field] || ""}</div>`;
    return `<div class="${cls}">${isVideo(p.cover)
      ? `<video src="${coverURL(p)}" muted loop playsinline autoplay preload="metadata"></video>`
      : `<img src="${coverURL(p)}" alt="" loading="lazy">`}</div>`;
  }

  function projectRow(p) {
    return `
      <a class="proj-row" href="#/projects/${p.id}">
        <span class="proj-date">${fmtDay(p.date, p.created_at)}</span>
        <span class="proj-title">${projTitle(p)}</span>
        <span class="proj-field"><span class="swatch" style="background:${SWATCH[p.field]}"></span>${esc(p.discipline || FIELD_INFO[p.field]?.short || "")}</span>
      </a>`;
  }

  function projectCard(p) {
    return `
      <a class="proj-card" href="#/projects/${p.id}">
        ${coverThumb(p, "proj-card-media")}
        <div class="proj-card-body">
          <span class="eyebrow">${esc(p.discipline || FIELD_INFO[p.field]?.short || "")} · ${fmtDay(p.date, p.created_at)}</span>
          <h3 class="serif">${projTitle(p)}</h3>
        </div>
      </a>`;
  }

  async function pageProjects(params) {
    await refreshFields();
    let field = fieldBySlug(params.get("field")) ? params.get("field") : "";
    const { projects: all } = await api("/api/projects");
    const newBtn = state.user ? `<a class="btn" href="#/projects/new">New project</a>`
      : `<a class="btn" href="#/login?next=${encodeURIComponent("/projects/new")}">Log in to write a project</a>`;

    app.innerHTML = `
      <section class="page-head" style="padding-bottom:40px">
        <div class="wrap">
          <span class="eyebrow"><span class="dot"></span>Projects</span>
          <div class="page-head-row" style="margin-top:18px">
            <h1 class="display" style="max-width:900px">Projects</h1>
            ${newBtn}
          </div>
          <p class="lede" style="margin-top:20px">Long-form write-ups of the work behind the research: why we did it, how it was done, what we found and what it means.</p>
        </div>
      </section>
      <section class="wrap" style="padding-bottom:110px">
        <div id="projBody"></div>
      </section>`;

    const render = () => {
      const list = field ? all.filter((p) => p.field === field) : all;
      const counts = Object.fromEntries(state.fields.map((f) => [f.slug, all.filter((p) => p.field === f.slug).length]));
      const [feat, ...rest] = list;
      $("#projBody").innerHTML = `
        <div class="tabs" style="margin-bottom:40px">
          <button class="tab ${!field ? "active" : ""}" data-f="">All<i>${all.length}</i></button>
          ${state.fields.map((f) => `<button class="tab ${field === f.slug ? "active" : ""}" data-f="${f.slug}">${esc(FIELD_INFO[f.slug].short)}<i>${counts[f.slug]}</i></button>`).join("")}
        </div>
        ${!feat ? emptyState({ title: "No projects yet", text: "Write up a project with sections, figures, references and a PDF. It will appear here.", cta: newBtn }) : `
          <a class="proj-feature" href="#/projects/${feat.id}">
            ${coverThumb(feat, "proj-feature-media")}
            <div class="proj-feature-body">
              <span class="eyebrow"><span class="dot"></span>${esc(feat.field_name)}${feat.discipline ? " · " + esc(feat.discipline) : ""}</span>
              <h2 class="serif">${projTitle(feat)}</h2>
              ${feat.dek ? `<p>${esc(feat.dek)}</p>` : ""}
              <span class="proj-feature-foot">${fmtDay(feat.date, feat.created_at)}<span class="link-arrow">Read the project ${ARROW}</span></span>
            </div>
          </a>
          ${rest.length ? `<div class="proj-list">${rest.map(projectRow).join("")}</div>` : ""}`}`;
      $$("#projBody .tab").forEach((b) => b.onclick = () => {
        field = b.dataset.f;
        history.replaceState(null, "", "#/projects" + (field ? "?field=" + field : ""));
        render();
      });
    };
    render();
  }

  async function pageProject(id) {
    let p;
    try { ({ project: p } = await api(`/api/projects/${id}`)); }
    catch (_) { return pageNotFound("This project could not be found."); }
    const A = p.assets || {};
    const parts = [];
    if (p.summary.length) parts.push({ key: "summary", title: "Summary", html: `<ul class="summary-list">${p.summary.map((s) => `<li>${richText(s).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ul>` });
    let figN = 0;
    p.sections.forEach((s, i) => parts.push({
      key: "s" + i, title: s.heading,
      html: richText(s.body) + (s.figure && A[s.figure.asset] ? `
        <figure class="figure">
          ${mediaTag(A[s.figure.asset])}
          ${s.figure.caption ? `<figcaption><b>Figure ${++figN}.</b> ${esc(s.figure.caption)}</figcaption>` : ""}
        </figure>` : ""),
    }));
    if (p.references.length) parts.push({ key: "refs", title: "References", html: `<ol class="ref-list">${p.references.map((r) => `<li>${richText(r).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ol>` });
    if (p.footnotes.length) parts.push({ key: "fns", title: "Footnotes", html: `<ol class="fn-list">${p.footnotes.map((f, i) => `<li id="fn-${i + 1}">${richText(f).replace(/^<p>|<\/p>$/g, "")} <button type="button" class="fn-back" data-back="${i + 1}" aria-label="Back to text">↩</button></li>`).join("")}</ol>` });
    if (p.authors || p.acknowledgements) parts.push({ key: "ack", title: "Authors & acknowledgements", html: `${p.authors ? `<p><strong>Authors:</strong> ${esc(p.authors)}</p>` : ""}${p.acknowledgements ? richText(p.acknowledgements) : ""}` });
    const pad = (i) => String(i + 1).padStart(2, "0");
    const year = (p.date || "").slice(0, 4) || new Date(p.created_at * 1000).getFullYear();
    const url = `${location.origin}/#/projects/${p.id}`;
    const firstAuthor = (p.authors || p.owner.display_name).split(/,|;| and /)[0].trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z]/g, "") || "humanus";
    const bib = `@misc{${firstAuthor}${year}${(p.name || p.headline).split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, "")},
  author       = {${p.authors || p.owner.display_name}},
  title        = {{${projTitleText(p)}}},
  year         = {${year}},
  howpublished = {Humanus},
  url          = {${url}}
}`;
    const pdf = p.pdf && A[p.pdf];
    const cover = p.cover && A[p.cover];

    app.innerHTML = `
      <article class="project">
        <header class="wrap proj-head">
          <div class="breadcrumb"><a href="#/projects">Projects</a><span>/</span><a href="#/projects?field=${p.field}">${esc(p.field_name)}</a></div>
          <h1 class="proj-h1 serif">${projTitle(p)}</h1>
          ${p.dek ? `<p class="lede proj-dek">${esc(p.dek)}</p>` : ""}
          <div class="proj-meta">
            <span>${fmtDay(p.date, p.created_at)}</span>
            <span><span class="swatch" style="background:${SWATCH[p.field]}"></span>${esc(p.discipline || p.field_name)}</span>
            ${p.authors ? `<span>${esc(p.authors.length > 80 ? p.authors.slice(0, 80) + "…" : p.authors)}</span>` : ""}
          </div>
          <div class="proj-actions">
            ${pdf ? `<a class="btn" href="${esc(pdf.url)}" target="_blank" rel="noopener">${DOC_ICON} Read in PDF</a>` : ""}
            ${p.can_edit ? `<a class="btn btn-ghost" href="#/projects/${p.id}/edit">Edit project</a>` : ""}
          </div>
        </header>
        ${cover ? `<div class="wrap proj-cover">${mediaTag(cover)}</div>` : ""}
        <div class="proj-body">
          ${parts.length > 1 ? `
          <nav class="toc" aria-label="Contents">
            <div class="toc-label">Contents</div>
            <ol>${parts.map((x, i) => `<li><button type="button" data-jump="${x.key}"><span>${pad(i)}</span>${esc(x.title)}</button></li>`).join("")}</ol>
          </nav>` : ""}
          ${parts.map((x, i) => `
            <section class="article-section" id="sec-${x.key}">
              <h2 class="sec-h"><span class="sec-num">${pad(i)}</span>${esc(x.title)}</h2>
              <div class="prose">${x.html}</div>
            </section>`).join("")}
          <section class="article-section">
            <h2 class="sec-h"><span class="sec-num">${pad(parts.length)}</span>Cite this project</h2>
            <div class="cite-box"><pre>${esc(bib)}</pre><button type="button" class="btn btn-ghost btn-sm" id="copyCite">Copy</button></div>
          </section>
          <dl class="proj-info">
            <div><dt>Published</dt><dd>${fmtDay(p.date, p.created_at)}</dd></div>
            <div><dt>Field</dt><dd><a href="#/field/${p.field}">${esc(p.field_name)}</a></dd></div>
            ${p.discipline ? `<div><dt>Discipline</dt><dd>${esc(p.discipline)}</dd></div>` : ""}
            <div><dt>Posted by</dt><dd>${esc(p.owner.display_name)} <span class="muted">@${esc(p.owner.username)}</span></dd></div>
            ${p.tags.length ? `<div class="wide"><dt>Topics</dt><dd class="kw">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</dd></div>` : ""}
          </dl>
        </div>
        ${p.related.length ? `
        <section class="section section-alt xp-band" data-expand>
          <div class="wrap">
            <div class="section-head"><h2 class="h2">Related projects</h2><a class="link-arrow" href="#/projects">View more ${ARROW}</a></div>
            <div class="proj-cards">${p.related.map(projectCard).join("")}</div>
          </div>
        </section>` : ""}
      </article>`;

    const offsetScroll = (el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 100, behavior: "smooth" });
    $$("[data-jump]").forEach((b) => b.onclick = () => offsetScroll($("#sec-" + b.dataset.jump)));
    $$("[data-fn]").forEach((b) => b.onclick = () => { const t = $("#fn-" + b.dataset.fn); if (t) { offsetScroll(t); t.classList.add("flash"); setTimeout(() => t.classList.remove("flash"), 1600); } });
    $$("[data-back]").forEach((b) => b.onclick = () => { const t = $("#fnref-" + b.dataset.back); if (t) offsetScroll(t); });
    $("#copyCite").onclick = async (e) => {
      try { await navigator.clipboard.writeText(bib); } catch (_) {
        const ta = document.createElement("textarea"); ta.value = bib; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      }
      e.target.textContent = "Copied"; setTimeout(() => (e.target.textContent = "Copy"), 1500);
    };
  }

  function uploadAsset(file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", "/api/assets");
      xhr.setRequestHeader("X-Filename", encodeURIComponent(file.name));
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let d = {}; try { d = JSON.parse(xhr.responseText); } catch (_) { /* empty */ }
        xhr.status < 300 ? resolve(d) : reject(new Error(d.error || "Upload failed."));
      };
      xhr.onerror = () => reject(new Error("Upload failed. Is the server still running?"));
      xhr.send(file);
    });
  }

  /** A small upload widget. kind: "media" (image/video) or "pdf". */
  function assetSlot(el, { kind, value, info, label, onChange }) {
    let cur = value ? { stored: value, ...(info || {}), url: `/media/${value}` } : null;
    const accept = kind === "pdf" ? ".pdf,application/pdf" : "image/*,video/mp4,video/webm,video/quicktime,.mov,.m4v";
    const draw = (pct) => {
      if (pct != null) { el.innerHTML = `<div class="asset-up"><div class="bar"><span style="width:${pct}%"></span></div><small>Uploading… ${pct}%</small></div>`; return; }
      if (cur) {
        const thumb = kind === "pdf" ? `<span class="fi">PDF</span>` : `<span class="asset-thumb">${(cur.kind || (isVideo(cur.stored) ? "video" : "image")) === "video" ? `<video src="${esc(cur.url)}" muted preload="metadata"></video>` : `<img src="${esc(cur.url)}" alt="">`}</span>`;
        el.innerHTML = `<div class="file-chosen">${thumb}<span class="fn"><b>${esc(cur.name || cur.stored)}</b><small>${cur.size ? fmtSize(cur.size) : ""}</small></span>
          <button type="button" class="btn btn-ghost btn-sm" data-act="replace">Replace</button>
          <button type="button" data-act="remove" aria-label="Remove"><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.6"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>`;
      } else {
        el.innerHTML = `<button type="button" class="dropzone dz-sm" data-act="replace">
          <strong>${esc(label)}</strong><p>${kind === "pdf" ? "PDF up to 50 MB" : "Image up to 25 MB, or MP4 / MOV video up to 200 MB"}</p></button>`;
      }
      $$("[data-act=replace]", el).forEach((b) => b.onclick = () => input.click());
      $("[data-act=remove]", el)?.addEventListener("click", () => { cur = null; onChange(null); draw(); });
    };
    const input = document.createElement("input");
    input.type = "file"; input.accept = accept; input.hidden = true;
    el.after(input);
    input.onchange = async () => {
      const f = input.files[0]; input.value = "";
      if (!f) return;
      try {
        const r = await uploadAsset(f, (pct) => draw(pct));
        cur = r; onChange(r.stored, r); draw();
      } catch (err) { draw(); showErr(err.message); }
    };
    draw();
  }

  async function pageProjectEdit(id) {
    if (!state.user) return go("/login?next=" + encodeURIComponent(id ? `/projects/${id}/edit` : "/projects/new"));
    await refreshFields();
    let p = { field: "", discipline: "", name: "", headline: "", dek: "", date: new Date().toISOString().slice(0, 10), authors: state.user.display_name,
      tags: [], cover: null, pdf: null, summary: [], sections: [{ heading: "Why we did this", body: "", figure: null }], footnotes: [], references: [], acknowledgements: "", assets: {} };
    if (id) {
      try { ({ project: p } = await api(`/api/projects/${id}`)); } catch (_) { return pageNotFound("This project could not be found."); }
      if (!p.can_edit) return pageNotFound("You can only edit your own projects.");
    }
    const A = p.assets || {};
    let sections = p.sections.map((s) => ({ ...s, figure: s.figure ? { ...s.figure } : null }));

    app.innerHTML = `
      <section class="upload-page">
        <div class="wrap upload-grid">
          <div class="upload-intro">
            <span class="eyebrow"><span class="dot"></span><a href="#/projects">Projects</a></span>
            <h1 class="serif">${id ? "Edit project" : "New project"}</h1>
            <p class="muted" style="margin:0">Build a long-form page: a cover, a summary, numbered sections with figures, references and a PDF. Sections are numbered and listed in a table of contents automatically.</p>
          </div>
          <form class="form-card" id="pf" novalidate>
            <div class="form-error" id="err"></div>
            <div class="form-section">
              <h2 class="serif">Field</h2>
              <div class="field-picker">${state.fields.map((f) => `<button type="button" class="field-option" data-slug="${f.slug}">${ICON[f.slug]}<span>${esc(f.name)}</span></button>`).join("")}</div>
              <div class="field-row" id="discRow" style="margin-bottom:0"><label>Discipline <span class="muted">(optional)</span></label><div class="sub-picker" id="discPicker"></div></div>
            </div>
            <div class="form-section">
              <h2 class="serif">Title</h2>
              <div class="grid-2">
                <div class="field-row"><label for="pn">Project name</label><input class="input" id="pn" value="${esc(p.name)}" placeholder="e.g. Project Swap"><span class="hint">Shown in bold before the headline.</span></div>
                <div class="field-row"><label for="pd">Date</label><input class="input" id="pd" type="date" value="${esc(p.date)}"></div>
              </div>
              <div class="field-row"><label for="ph">Headline</label><input class="input" id="ph" value="${esc(p.headline)}" placeholder="e.g. What happens when two disciplines trade methods"></div>
              <div class="field-row"><label for="pk">Short description <span class="muted">(optional)</span></label><textarea class="textarea" id="pk" style="min-height:80px">${esc(p.dek)}</textarea></div>
              <div class="grid-2">
                <div class="field-row"><label for="pa">Authors</label><input class="input" id="pa" value="${esc(p.authors)}" placeholder="Separate with commas"></div>
                <div class="field-row"><label for="pt">Topics <span class="muted">(optional)</span></label><input class="input" id="pt" value="${esc(p.tags.join(", "))}" placeholder="e.g. Methods, Collaboration"></div>
              </div>
            </div>
            <div class="form-section">
              <h2 class="serif">Cover &amp; PDF</h2>
              <div class="grid-2">
                <div class="field-row"><label>Cover image or video</label><div id="coverSlot"></div></div>
                <div class="field-row"><label>Full paper as PDF <span class="muted">(optional)</span></label><div id="pdfSlot"></div><span class="hint">Adds a “Read in PDF” button.</span></div>
              </div>
            </div>
            <div class="form-section">
              <h2 class="serif">Summary</h2>
              <div class="field-row" style="margin-bottom:0"><label for="ps">Key findings</label><textarea class="textarea" id="ps" style="min-height:120px" placeholder="One finding per line">${esc(p.summary.join("\n"))}</textarea><span class="hint">One per line. Shown as a bulleted list in section 01.</span></div>
            </div>
            <div class="form-section">
              <div class="sec-head-row"><h2 class="serif">Sections</h2><span class="hint">Formatting: **bold**, *italic*, [link](https://…), lines starting with “- ” become bullets, [^1] links to footnote 1.</span></div>
              <div id="secList"></div>
              <button type="button" class="btn btn-ghost" id="addSec">+ Add section</button>
            </div>
            <div class="form-section">
              <h2 class="serif">Back matter</h2>
              <div class="field-row"><label for="pr">References <span class="muted">(optional)</span></label><textarea class="textarea" id="pr" style="min-height:120px" placeholder="One reference per line">${esc(p.references.join("\n"))}</textarea></div>
              <div class="field-row"><label for="pfn">Footnotes <span class="muted">(optional)</span></label><textarea class="textarea" id="pfn" style="min-height:100px" placeholder="One footnote per line. Line 1 is [^1], line 2 is [^2]…">${esc(p.footnotes.join("\n"))}</textarea></div>
              <div class="field-row" style="margin-bottom:0"><label for="pac">Acknowledgements <span class="muted">(optional)</span></label><textarea class="textarea" id="pac" style="min-height:90px">${esc(p.acknowledgements)}</textarea></div>
            </div>
            <div class="form-actions">
              ${id ? `<button type="button" class="btn btn-danger" id="delP" style="margin-right:auto">Delete project</button>` : ""}
              <a class="btn btn-ghost" href="${id ? `#/projects/${id}` : "#/projects"}">Cancel</a>
              <button class="btn btn-clay" type="submit" id="saveP">${id ? "Save changes" : "Publish project"}</button>
            </div>
          </form>
        </div>
      </section>`;

    let field = p.field, discipline = p.discipline;
    const drawField = () => {
      $$(".field-option").forEach((b) => b.classList.toggle("selected", b.dataset.slug === field));
      const f = fieldBySlug(field);
      $("#discRow").style.display = f ? "" : "none";
      if (!f) return;
      if (!f.subfields.some((s) => s.name === discipline)) discipline = "";
      $("#discPicker").innerHTML = f.subfields.map((s) => `<button type="button" class="tab ${s.name === discipline ? "active" : ""}" data-sub="${esc(s.name)}">${esc(s.name)}</button>`).join("");
      $$("#discPicker .tab").forEach((b) => b.onclick = () => { discipline = discipline === b.dataset.sub ? "" : b.dataset.sub; drawField(); });
    };
    $$(".field-option").forEach((b) => b.onclick = () => { field = b.dataset.slug; drawField(); });
    drawField();

    assetSlot($("#coverSlot"), { kind: "media", value: p.cover, info: A[p.cover], label: "Add a cover image or video", onChange: (v, info) => { p.cover = v; if (info) A[v] = info; } });
    assetSlot($("#pdfSlot"), { kind: "pdf", value: p.pdf, info: A[p.pdf], label: "Attach a PDF", onChange: (v, info) => { p.pdf = v; if (info) A[v] = info; } });

    const syncSections = () => $$(".sec-card").forEach((c, i) => {
      sections[i].heading = $(".sec-heading", c).value;
      sections[i].body = $(".sec-body", c).value;
      if (sections[i].figure) sections[i].figure.caption = $(".sec-caption", c)?.value || "";
    });
    const drawSections = () => {
      $("#secList").innerHTML = sections.map((s, i) => `
        <div class="sec-card" data-i="${i}">
          <div class="sec-card-top">
            <span class="sec-num">${String(i + 1).padStart(2, "0")}</span>
            <input class="input sec-heading" value="${esc(s.heading)}" placeholder="Section heading">
            <div class="sec-tools">
              <button type="button" class="icon-btn" data-mv="-1" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
              <button type="button" class="icon-btn" data-mv="1" ${i === sections.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
              <button type="button" class="icon-btn" data-rm aria-label="Remove section">Remove</button>
            </div>
          </div>
          <textarea class="textarea sec-body" placeholder="Write this section…">${esc(s.body)}</textarea>
          <div class="sec-fig">
            <label>Figure <span class="muted">(optional image or video)</span></label>
            <div class="fig-slot"></div>
            ${s.figure ? `<input class="input sec-caption" value="${esc(s.figure.caption || "")}" placeholder="Caption, e.g. How participants were paired across fields.">` : ""}
          </div>
        </div>`).join("");
      $$(".sec-card").forEach((c) => {
        const i = Number(c.dataset.i);
        const fig = sections[i].figure;
        assetSlot($(".fig-slot", c), { kind: "media", value: fig?.asset, info: A[fig?.asset], label: "Add a figure",
          onChange: (v, info) => { if (info) A[v] = info; syncSections(); sections[i].figure = v ? { asset: v, caption: sections[i].figure?.caption || "" } : null; drawSections(); } });
        $$("[data-mv]", c).forEach((b) => b.onclick = () => {
          syncSections(); const j = i + Number(b.dataset.mv);
          [sections[i], sections[j]] = [sections[j], sections[i]]; drawSections();
        });
        $("[data-rm]", c).onclick = (e) => {
          const b = e.currentTarget;
          if (b.dataset.confirm !== "1" && (sections[i].body || sections[i].figure)) { b.dataset.confirm = "1"; b.textContent = "Click to confirm"; return; }
          syncSections(); sections.splice(i, 1); drawSections();
        };
      });
    };
    drawSections();
    $("#addSec").onclick = () => { syncSections(); sections.push({ heading: "", body: "", figure: null }); drawSections(); $$(".sec-heading").pop().focus(); };

    $("#delP")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Click again to delete"; return; }
      try { await api(`/api/projects/${id}`, { method: "DELETE" }); toast("Project deleted."); go("/projects"); }
      catch (err) { showErr(err.message); }
    });

    $("#pf").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!field) return showErr("Please choose a field.");
      syncSections();
      const btn = $("#saveP"); btn.disabled = true;
      try {
        const body = {
          field, discipline, name: $("#pn").value, headline: $("#ph").value, dek: $("#pk").value, date: $("#pd").value,
          authors: $("#pa").value, tags: $("#pt").value, cover: p.cover, pdf: p.pdf,
          summary: $("#ps").value, sections, references: $("#pr").value, footnotes: $("#pfn").value, acknowledgements: $("#pac").value,
        };
        const r = await api(id ? `/api/projects/${id}` : "/api/projects", { method: id ? "PUT" : "POST", body });
        toast(id ? "Project updated." : "Project published.");
        go(`/projects/${r.id}`);
      } catch (err) { showErr(err.message); btn.disabled = false; }
    });
  }

  // ------------------------------------------------------------------------
  // Router
  // ------------------------------------------------------------------------
  async function route() {
    closePanels();
    document.body.classList.remove("menu-open");
    const { path, params } = parseHash();
    $$(".main-nav .nav-link").forEach((a) => a.classList.toggle("active",
      (a.getAttribute("href") === "#/browse" && path === "/browse") || (a.getAttribute("href") === "#/about" && path === "/about") || (a.getAttribute("href") === "#/team" && path === "/team") || (a.getAttribute("href") === "#/projects" && path.startsWith("/projects")) || (a.id === "fieldsToggle" && path.startsWith("/field/"))));
    loading();
    window.scrollTo(0, 0);
    let m;
    try {
      if (path === "/") await pageHome();
      else if ((m = path.match(/^\/field\/([\w-]+)$/))) await pageField(m[1], params);
      else if ((m = path.match(/^\/research\/(\d+)$/))) await pageDetail(m[1]);
      else if (path === "/browse") await pageBrowse(params);
      else if (path === "/login") pageLogin(params);
      else if (path === "/signup") pageSignup(params);
      else if (path === "/upload") await pageUpload(params);
      else if (path === "/mine") await pageMine();
      else if (path === "/about") await pageAbout();
      else if (path === "/team") await pageTeam(params);
      else if (path === "/projects") await pageProjects(params);
      else if (path === "/projects/new") await pageProjectEdit(null);
      else if ((m = path.match(/^\/projects\/(\d+)\/edit$/))) await pageProjectEdit(m[1]);
      else if ((m = path.match(/^\/projects\/(\d+)$/))) await pageProject(m[1]);
      else pageNotFound();
      const titles = { "/": "Research, organized by field", "/browse": "All research", "/team": "Team & goals", "/projects": "Projects", "/projects/new": "New project", "/login": "Log in", "/signup": "Create account", "/upload": "Upload research", "/mine": "My research", "/about": "About" };
      document.title = `Humanus — ${titles[path] || (path.startsWith("/field/") ? (fieldBySlug(path.split("/")[2])?.name || "") : $("h1")?.textContent || "")}`;
    } catch (err) {
      console.error(err);
      app.innerHTML = `<section class="wrap" style="padding:120px 32px">${emptyState({ title: "Something went wrong", text: esc(err.message) + "<br>Is the Humanus server still running?", cta: `<button class="btn" onclick="location.reload()">Try again</button>` })}</section>`;
    }
    app.focus({ preventScroll: true });
    requestFx();
  }

  async function boot() {
    try {
      const [{ user }] = await Promise.all([api("/api/me"), refreshFields()]);
      state.user = user;
    } catch (_) { /* server offline — route() will show error */ }
    renderHeader();
    renderFieldsMenu();
    window.addEventListener("hashchange", route);
    route();
  }
  boot();
})();
