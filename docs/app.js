const state = {
  latest: null,
  history: [],
  inbox: [],
  quickReplies: [],
  view: "brands", // "brands" | "detail" | "inbox"
  selectedBrandId: null,
  selectedPlatform: "all",
  detailTab: "posts",
  chartMetric: "views",
  hideReplied: false,
  repliedIds: new Set(JSON.parse(localStorage.getItem("ah_replied_ids") || "[]")),
  chart: null,
};

const PLATFORM_NAMES = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
};

const PLATFORM_ICONS = {
  youtube: `<svg class="plat-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>`,
  instagram: `<svg class="plat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>`,
  facebook: `<svg class="plat-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>`,
  tiktok: `<svg class="plat-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"/></svg>`,
};

function deltaBadgeHtml(pct) {
  if (pct === null || Number.isNaN(pct)) {
    return `<span class="delta-badge">0%</span>`;
  }
  const rounded = Math.abs(pct) < 0.05 ? 0 : Number(pct.toFixed(1));
  if (rounded > 0) return `<span class="delta-badge up">+${rounded}%</span>`;
  if (rounded < 0) return `<span class="delta-badge down">${rounded}%</span>`;
  return `<span class="delta-badge">0%</span>`;
}

function calcBrandDeltaPct(brandId, metric = "views") {
  if (!state.history || state.history.length < 2) return null;
  const prev = Number(state.history[state.history.length - 2]?.brands?.[brandId]?.[metric] || 0);
  const curr = Number(state.history[state.history.length - 1]?.brands?.[brandId]?.[metric] || 0);
  if (prev === 0) return curr > 0 ? 100 : 0;
  return ((curr - prev) / prev) * 100;
}

function calcTotalDeltaPct(metric) {
  if (!state.history || state.history.length < 2) return null;
  const sumAt = (snap) =>
    Object.values(snap?.brands || {}).reduce((acc, b) => acc + Number(b?.[metric] || 0), 0);
  const prev = sumAt(state.history[state.history.length - 2]);
  const curr = sumAt(state.history[state.history.length - 1]);
  if (prev === 0) return curr > 0 ? 100 : 0;
  return ((curr - prev) / prev) * 100;
}

function fmt(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + "M";
  if (num >= 1_000) return (num / 1_000).toFixed(1) + "K";
  return num.toLocaleString("tr-TR");
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function esc(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Panoya kopyalandı");
  } catch {
    showToast("Kopyalama başarısız");
  }
}

async function fetchJson(path, fallback) {
  try {
    const res = await fetch(`${path}?t=${Date.now()}`);
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

function getActiveAccounts(brand) {
  // Sadece devre dışı bırakılmamış (aktif) platformları döndür
  return (brand.accounts || []).filter(
    (a) => !(a.status === "skipped" && String(a.message || "").includes("Devre dışı"))
  );
}

function avatarHtml(brand, size = "md") {
  const name = brand?.name || "?";
  const initial = esc(name.trim().charAt(0).toUpperCase());
  const color = esc(brand?.color || "#111");
  if (brand?.logo) {
    return `<img class="brand-avatar ${size}" src="${esc(brand.logo)}" alt="${esc(name)}" loading="lazy" />`;
  }
  return `<span class="brand-avatar ${size}" style="border-color:${color}">${initial}</span>`;
}

function getBrandById(brandId) {
  return (state.latest?.brands || []).find((b) => b.id === brandId);
}

function buildSparkline(brandId, color) {
  const vals = state.history.map((h) => Number(h.brands?.[brandId]?.views || 0));
  if (vals.length < 2) return "";
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const pts = vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * 60 + 2;
      const y = 20 - ((v - min) / span) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg class="sparkline" viewBox="0 0 64 22" fill="none" aria-hidden="true">
    <polyline points="${pts}" stroke="${esc(color)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

function setView(viewName) {
  state.view = viewName;
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");
  window.scrollTo({ top: 0, behavior: "instant" });
}

function updateGlobalInboxCount() {
  const unread = state.inbox.filter((c) => !state.repliedIds.has(c.id)).length;
  document.getElementById("globalInboxCount").textContent = unread;
}

/* ---------------- VIEW 1: BRAND SHOWCASE ---------------- */
function renderBrandShowcase() {
  const brands = state.latest?.brands || [];
  let totF = 0, totV = 0, totEng = 0;
  brands.forEach((b) => {
    totF += Number(b.totals?.followers || 0);
    totV += Number(b.totals?.views || 0);
    totEng += Number(b.totals?.likes || 0) + Number(b.totals?.comments || 0);
  });
  const unread = state.inbox.filter((c) => !state.repliedIds.has(c.id)).length;

  const fDelta = calcTotalDeltaPct("followers");
  const vDelta = calcTotalDeltaPct("views");
  const lDelta = calcTotalDeltaPct("likes");

  document.getElementById("summaryStrip").innerHTML = `
    <div class="summary-cell"><div class="label">Toplam Takipçi</div><div class="val">${fmt(totF)}</div><div class="summary-delta">${deltaBadgeHtml(fDelta)}</div></div>
    <div class="summary-cell"><div class="label">Toplam İzlenme</div><div class="val">${fmt(totV)}</div><div class="summary-delta">${deltaBadgeHtml(vDelta)}</div></div>
    <div class="summary-cell"><div class="label">Etkileşim</div><div class="val">${fmt(totEng)}</div><div class="summary-delta">${deltaBadgeHtml(lDelta)}</div></div>
    <div class="summary-cell"><div class="label">Bekleyen Yorum</div><div class="val">${unread}</div><div class="summary-delta"><span class="delta-badge">Inbox</span></div></div>
  `;

  document.getElementById("brandCountLabel").textContent = `${brands.length} AKTİF MARKA`;

  const container = document.getElementById("brandShowcase");
  container.innerHTML = brands
    .map((b) => {
      const activeAccs = getActiveAccounts(b);
      const brandDelta = calcBrandDeltaPct(b.id, "views");

      const platBoxes = activeAccs
        .map((a) => {
          const icon = PLATFORM_ICONS[a.platform] || "";
          const pname = PLATFORM_NAMES[a.platform] || a.platform;
          const followers = a.status === "ok" ? fmt(a.metrics?.followers) : "—";
          const views = a.status === "ok" ? fmt(a.metrics?.views) : "—";
          return `
            <div class="plat-stat-box">
              <div class="plat-stat-head">
                ${icon}
                <span>${esc(pname)}</span>
              </div>
              <div class="plat-stat-pair">
                <div>
                  <div class="k">Takipçi</div>
                  <div class="v">${followers}</div>
                </div>
                <div>
                  <div class="k">İzlenme</div>
                  <div class="v">${views}</div>
                </div>
              </div>
            </div>`;
        })
        .join("");

      return `
        <button class="brand-tile" data-brand="${esc(b.id)}" type="button">
          <div>
            <div class="tile-top">
              <div class="tile-brand-head">
                ${avatarHtml(b, "md")}
                <h2 class="tile-name">${esc(b.name)}</h2>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                ${deltaBadgeHtml(brandDelta)}
                <span class="tile-arrow">↗</span>
              </div>
            </div>

            <div class="tile-platforms-grid">
              ${platBoxes || '<div class="muted">Aktif platform yok</div>'}
            </div>
          </div>

          <div class="tile-footer">
            <span class="mono muted" style="font-size:0.72rem">${activeAccs.length} aktif platform</span>
            ${buildSparkline(b.id, "var(--accent)")}
          </div>
        </button>`;
    })
    .join("");

  container.querySelectorAll(".brand-tile").forEach((tile) => {
    tile.onclick = () => openBrand(tile.dataset.brand);
  });

  // Web Siteleri
  const sites = state.latest?.websites || [];
  const webBox = document.getElementById("websitesList");
  if (!sites.length) {
    webBox.innerHTML = `<div class="empty-state">Henüz web sitesi eklenmedi.</div>`;
  } else {
    webBox.innerHTML = sites
      .map((w) => {
        const right =
          w.status === "ok"
            ? `<span class="mono">${fmt(w.metrics?.active_users_30d)} kullanıcı · ${fmt(w.metrics?.pageviews_30d)} gör.</span>`
            : `<span class="mono muted">Bağlanmaya hazır (sources.json)</span>`;
        return `
          <div class="web-card">
            <div>
              <a href="${esc(w.url || "#")}" target="_blank" rel="noopener">${esc(w.name)}</a>
              <div class="mono muted" style="font-size:0.74rem">${esc(w.url || "")}</div>
            </div>
            <div>${right}</div>
          </div>`;
      })
      .join("");
  }
}

/* ---------------- VIEW 2: BRAND DETAIL ---------------- */
function openBrand(brandId) {
  state.selectedBrandId = brandId;
  state.selectedPlatform = "all";
  state.detailTab = "posts";
  setView("detail");
  renderBrandDetail();
}

function getSelectedBrand() {
  return (state.latest?.brands || []).find((b) => b.id === state.selectedBrandId);
}

function renderBrandDetail() {
  const brand = getSelectedBrand();
  if (!brand) return;

  // Üst marka değiştirici
  const switcher = document.getElementById("brandSwitcher");
  switcher.innerHTML = (state.latest?.brands || [])
    .map(
      (b) =>
        `<button class="switch-btn ${b.id === brand.id ? "active" : ""}" data-id="${esc(b.id)}" type="button">${avatarHtml(b, "sm")}<span>${esc(b.name)}</span></button>`
    )
    .join("");
  switcher.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => openBrand(btn.dataset.id);
  });

  // Başlık
  const activeAccs = getActiveAccounts(brand);
  document.getElementById("detailHero").innerHTML = `
    <div>
      <span class="eyebrow">MARKA DETAYI</span>
      <div class="detail-title-row" style="margin-top:8px">
        ${avatarHtml(brand, "lg")}
        <h1 class="detail-title" style="margin-top:0">${esc(brand.name)}</h1>
      </div>
    </div>
    <div class="mono muted">${activeAccs.length} aktif platform</div>
  `;

  // Dinamik Platform Barı (SADECE bu markanın aktif platformları!)
  const platBar = document.getElementById("detailPlatforms");
  const platforms = activeAccs.map((a) => a.platform);
  if (state.selectedPlatform !== "all" && !platforms.includes(state.selectedPlatform)) {
    state.selectedPlatform = "all";
  }

  const platBtns = [
    ...(platforms.length > 1
      ? [`<button class="plat-tab ${state.selectedPlatform === "all" ? "active" : ""}" data-plat="all" type="button">Tümü</button>`]
      : []),
    ...platforms.map(
      (p) =>
        `<button class="plat-tab ${state.selectedPlatform === p ? "active" : ""}" data-plat="${esc(p)}" type="button">${esc(PLATFORM_NAMES[p] || p)}</button>`
    ),
  ];
  platBar.innerHTML = platBtns.join("");
  platBar.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      state.selectedPlatform = btn.dataset.plat;
      renderBrandDetail();
    };
  });

  // KPIs
  const scopedAccs = activeAccs.filter(
    (a) => state.selectedPlatform === "all" || a.platform === state.selectedPlatform
  );
  let f = 0, v = 0, l = 0, c = 0;
  scopedAccs.forEach((a) => {
    if (a.status === "ok" && a.metrics) {
      f += Number(a.metrics.followers || 0);
      v += Number(a.metrics.views || 0);
      l += Number(a.metrics.likes || 0);
      c += Number(a.metrics.comments || 0);
    }
  });

  document.getElementById("detailKpis").innerHTML = `
    <div class="dkpi"><div class="k">Takipçi</div><div class="v">${fmt(f)}</div></div>
    <div class="dkpi"><div class="k">İzlenme</div><div class="v">${fmt(v)}</div></div>
    <div class="dkpi"><div class="k">Beğeni</div><div class="v">${fmt(l)}</div></div>
    <div class="dkpi"><div class="k">Yorum</div><div class="v">${fmt(c)}</div></div>
  `;

  renderDetailChart(brand);
  renderDetailTabs(brand, scopedAccs);
}

function renderDetailChart(brand) {
  const ctx = document.getElementById("detailChart");
  if (!ctx) return;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const tickColor = isDark ? "#8b8982" : "#6c6a64";
  const gridColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(17,17,17,0.06)";

  const labels = state.history.map((h) => h.date.slice(5));
  const data = state.history.map((h) => Number(h.brands?.[brand.id]?.[state.chartMetric] || 0));

  if (state.chart) state.chart.destroy();
  state.chart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: brand.name,
          data,
          borderColor: brand.color || (isDark ? "#f2f1ec" : "#111111"),
          backgroundColor: (brand.color || "#111111") + "14",
          borderWidth: 2,
          pointRadius: 2.5,
          tension: 0.3,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: tickColor, font: { family: "JetBrains Mono", size: 11 } }, grid: { display: false } },
        y: { ticks: { color: tickColor, font: { family: "JetBrains Mono", size: 11 } }, grid: { color: gridColor } },
      },
    },
  });
}

function renderDetailTabs(brand, scopedAccs) {
  // Sekme durumları
  document.querySelectorAll(".dtab").forEach((t) => {
    t.classList.toggle("active", t.dataset.dtab === state.detailTab);
  });
  document.querySelectorAll(".dtab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `dtab-${state.detailTab}`);
  });

  // 1. İçerikler
  const posts = (state.latest?.recent_posts || []).filter(
    (p) =>
      p.brand_id === brand.id &&
      (state.selectedPlatform === "all" || p.platform === state.selectedPlatform)
  );
  document.getElementById("detailPostsCount").textContent = posts.length;
  const postsEl = document.getElementById("detailPostsList");
  postsEl.innerHTML = posts.length
    ? posts
        .map(
          (p) => `
          <div class="row-item">
            <div>
              <a class="row-title" href="${esc(p.url || "#")}" target="_blank" rel="noopener">${esc(p.title)}</a>
              <div class="row-meta">
                <span class="plat-chip">${esc(PLATFORM_NAMES[p.platform] || p.platform)}</span>
                <span class="mono">${fmtDate(p.published_at)}</span>
              </div>
            </div>
            <div class="row-stats">
              <span>${fmt(p.views)} <span class="muted">izl</span></span>
              <span>${fmt(p.likes)} <span class="muted">beğ</span></span>
              <span>${fmt(p.comments)} <span class="muted">yor</span></span>
            </div>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Bu filtrede henüz içerik yok.</div>`;

  // 2. Yorumlar + Hazır Cevaplar
  const brandComments = state.inbox.filter(
    (c) =>
      c.brand_id === brand.id &&
      (state.selectedPlatform === "all" || c.platform === state.selectedPlatform)
  );
  const unreadBrand = brandComments.filter((c) => !state.repliedIds.has(c.id)).length;
  document.getElementById("detailInboxCount").textContent = unreadBrand;

  renderQuickReplyStrip("detailQuickReplies", brand.id);
  renderCommentsList("detailInboxList", brandComments, brand.id);

  // 3. Hesap Durumu
  const accsEl = document.getElementById("detailAccountsList");
  accsEl.innerHTML = scopedAccs
    .map((a) => {
      const stCls = a.status === "ok" ? "status-txt-ok" : a.status === "skipped" ? "status-txt-skipped" : "status-txt-error";
      const labelHtml = a.profile_url
        ? `<a class="row-title" href="${esc(a.profile_url)}" target="_blank" rel="noopener">${esc(a.profile_name || a.label)}</a>`
        : `<span class="row-title">${esc(a.label)}</span>`;
      return `
        <div class="row-item">
          <div>
            ${labelHtml}
            <div class="row-meta">
              <span class="plat-chip">${esc(PLATFORM_NAMES[a.platform] || a.platform)}</span>
              <span class="mono ${stCls}">${esc(a.status.toUpperCase())}</span>
              ${a.message ? `<span>· ${esc(a.message)}</span>` : ""}
            </div>
          </div>
          <div class="row-stats">
            <span>${fmt(a.metrics?.followers)} <span class="muted">takipçi</span></span>
            <span>${fmt(a.metrics?.views)} <span class="muted">izlenme</span></span>
          </div>
        </div>`;
    })
    .join("");
}

function renderQuickReplyStrip(containerId, brandId) {
  const el = document.getElementById(containerId);
  const list = state.quickReplies.filter(
    (q) => !brandId || q.brand === "all" || q.brand === brandId
  );
  el.innerHTML = list
    .map(
      (q) => `
      <button class="qr-chip" data-text="${esc(q.text)}" type="button">
        <small>${esc(q.title)}</small>
        ${esc(q.text)}
      </button>`
    )
    .join("");
  el.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => copyText(btn.dataset.text);
  });
}

function renderCommentsList(containerId, items, fallbackBrandId) {
  const el = document.getElementById(containerId);
  const visible = state.hideReplied ? items.filter((c) => !state.repliedIds.has(c.id)) : items;

  if (!visible.length) {
    el.innerHTML = `<div class="empty-state">Bekleyen yorum yok.</div>`;
    return;
  }

  el.innerHTML = visible
    .map((c) => {
      const done = state.repliedIds.has(c.id);
      const reply =
        state.quickReplies.find((q) => q.brand === c.brand_id)?.text ||
        state.quickReplies.find((q) => q.brand === fallbackBrandId)?.text ||
        state.quickReplies[0]?.text ||
        "Thanks for watching!";

      return `
        <div class="comment-row ${done ? "replied" : ""}">
          <div class="comment-top">
            <div class="row-meta" style="margin-top:0">
              ${avatarHtml(getBrandById(c.brand_id) || { name: c.brand_name, color: c.brand_color }, "xs")}
              <strong style="color:var(--ink)">${esc(c.author)}</strong>
              <span class="plat-chip">${esc(c.brand_name)}</span>
              <span class="plat-chip">${esc(PLATFORM_NAMES[c.platform] || c.platform)}</span>
            </div>
            <span class="mono muted" style="font-size:0.74rem">${fmtDate(c.published_at)}</span>
          </div>
          <div class="muted" style="font-size:0.78rem;margin-top:4px">${esc(c.post_title)}</div>
          <div class="comment-body">${esc(c.text)}</div>
          <div class="comment-actions">
            <button class="action-btn copy-btn" data-text="${esc(reply)}" type="button">Hazır Cevabı Kopyala</button>
            <a class="action-btn solid" href="${esc(c.reply_url || c.post_url || "#")}" target="_blank" rel="noopener">Yoruma Git ↗</a>
            <button class="action-btn done-btn" data-id="${esc(c.id)}" type="button">${done ? "Geri Al" : "Yanıtlandı"}</button>
          </div>
        </div>`;
    })
    .join("");

  el.querySelectorAll(".copy-btn").forEach((b) => (b.onclick = () => copyText(b.dataset.text)));
  el.querySelectorAll(".done-btn").forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id;
      if (state.repliedIds.has(id)) state.repliedIds.delete(id);
      else state.repliedIds.add(id);
      localStorage.setItem("ah_replied_ids", JSON.stringify([...state.repliedIds]));
      updateGlobalInboxCount();
      if (state.view === "detail") renderBrandDetail();
      else if (state.view === "inbox") renderGlobalInbox();
      else renderBrandShowcase();
    };
  });
}

/* ---------------- VIEW 3: GLOBAL INBOX ---------------- */
function renderGlobalInbox() {
  renderQuickReplyStrip("globalQuickReplies", null);
  renderCommentsList("globalInboxList", state.inbox, null);
}

/* ---------------- THEME & EVENTS ---------------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("ah_theme", theme);
  if (state.view === "detail" && getSelectedBrand()) {
    renderDetailChart(getSelectedBrand());
  }
}

function bindEvents() {
  const savedTheme = localStorage.getItem("ah_theme") || "light";
  applyTheme(savedTheme);

  document.getElementById("themeToggle").onclick = () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  };

  document.getElementById("homeBtn").onclick = () => {
    setView("brands");
    renderBrandShowcase();
  };

  document.getElementById("backToBrands").onclick = () => {
    setView("brands");
    renderBrandShowcase();
  };

  document.getElementById("backFromInbox").onclick = () => {
    setView("brands");
    renderBrandShowcase();
  };

  document.getElementById("globalInboxBtn").onclick = () => {
    setView("inbox");
    renderGlobalInbox();
  };

  document.querySelectorAll(".dtab").forEach((btn) => {
    btn.onclick = () => {
      state.detailTab = btn.dataset.dtab;
      renderBrandDetail();
    };
  });

  document.querySelectorAll("#chartMetricGroup .seg").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll("#chartMetricGroup .seg").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.chartMetric = btn.dataset.metric;
      if (getSelectedBrand()) renderDetailChart(getSelectedBrand());
    };
  });

  const syncHide = (checked) => {
    state.hideReplied = checked;
    document.getElementById("detailHideReplied").checked = checked;
    document.getElementById("globalHideReplied").checked = checked;
    if (state.view === "detail") renderBrandDetail();
    if (state.view === "inbox") renderGlobalInbox();
  };

  document.getElementById("detailHideReplied").onchange = (e) => syncHide(e.target.checked);
  document.getElementById("globalHideReplied").onchange = (e) => syncHide(e.target.checked);
}

async function init() {
  bindEvents();
  const [latest, history, inboxData, quickReplies] = await Promise.all([
    fetchJson("data/latest.json", null),
    fetchJson("data/history.json", []),
    fetchJson("data/inbox.json", { items: [] }),
    fetchJson("data/quick_replies.json", []),
  ]);

  if (!latest) {
    document.getElementById("lastUpdated").textContent = "Veri yok";
    return;
  }

  state.latest = latest;
  state.history = Array.isArray(history) ? history : [];
  state.inbox = inboxData.items || [];
  state.quickReplies = Array.isArray(quickReplies) ? quickReplies : [];

  document.getElementById("hubName").textContent = (latest.hub_name || "ANALYTICS HUB").toUpperCase();
  document.getElementById("lastUpdated").textContent = fmtDate(latest.generated_at);

  const badge = document.getElementById("modeBadge");
  badge.textContent = latest.mode === "live" ? "CANLI" : "DEMO";
  badge.classList.toggle("live", latest.mode === "live");

  updateGlobalInboxCount();
  renderBrandShowcase();
}

init();
