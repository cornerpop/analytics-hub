const state = {
  latest: null,
  history: [],
  inbox: [],
  quickReplies: [],
  view: "brands", // "brands" | "detail"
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

// Orijinal renkli platform logoları (global igGradGlobal ile çakışmasız)
const PLATFORM_ICONS = {
  youtube: `<svg class="plat-icon" viewBox="0 0 24 24" aria-label="YouTube"><title>YouTube</title><path fill="#FF0000" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8z"/><path fill="#FFFFFF" d="M9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>`,
  instagram: `<svg class="plat-icon" viewBox="0 0 24 24" aria-label="Instagram"><title>Instagram</title><rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#igGradGlobal)"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="#FFFFFF" stroke-width="1.9"/><circle cx="17.3" cy="6.7" r="1.2" fill="#FFFFFF"/></svg>`,
  facebook: `<svg class="plat-icon" viewBox="0 0 24 24" aria-label="Facebook"><title>Facebook</title><circle cx="12" cy="12" r="11" fill="#1877F2"/><path fill="#FFFFFF" d="M15.3 12.8l.5-3.2h-3.1V7.5c0-.9.4-1.7 1.8-1.7H16V3.1s-1.3-.2-2.5-.2c-2.6 0-4.2 1.6-4.2 4.4v2.3H6.5v3.2h2.8V21h3.4v-8.2h2.6z"/></svg>`,
  tiktok: `<svg class="plat-icon" viewBox="0 0 24 24" aria-label="TikTok"><title>TikTok</title><path fill="#25F4EE" d="M16.1 5.4A4.3 4.3 0 0 1 15 2.6h-3.1v12.4a2.6 2.6 0 0 1-2.6 2.5 2.6 2.6 0 0 1-2.6-2.6 2.6 2.6 0 0 1 3.4-2.5V9.3a5.7 5.7 0 0 0-6.5 5.6 5.7 5.7 0 0 0 5.7 5.7 5.7 5.7 0 0 0 5.7-5.7V8.6a7.3 7.3 0 0 0 4.3 1.4V6.9s-1.9.1-3.2-1.5z"/><path fill="#FE2C55" d="M17.1 6.2A4.3 4.3 0 0 1 16 3.4h-3.1v12.4a2.6 2.6 0 0 1-2.6 2.5 2.6 2.6 0 0 1-2.6-2.6 2.6 2.6 0 0 1 3.4-2.5v-3.1a5.7 5.7 0 0 0-6.5 5.6 5.7 5.7 0 0 0 5.7 5.7 5.7 5.7 0 0 0 5.7-5.7V9.4a7.3 7.3 0 0 0 4.3 1.4V7.7s-1.9.1-3.2-1.5z"/><path fill="#FFFFFF" d="M16.6 5.8a4.3 4.3 0 0 1-1.1-2.8h-3.1v12.4a2.6 2.6 0 0 1-2.6 2.5 2.6 2.6 0 0 1-2.6-2.6 2.6 2.6 0 0 1 3.4-2.5V9.7a5.7 5.7 0 0 0-6.5 5.6A5.7 5.7 0 0 0 9.8 21a5.7 5.7 0 0 0 5.7-5.7V9a7.3 7.3 0 0 0 4.3 1.4V7.3s-1.9.1-3.2-1.5z"/></svg>`,
};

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
  return (brand.accounts || []).filter(
    (a) => !(a.status === "skipped" && String(a.message || "").includes("Devre dışı"))
  );
}

function avatarHtml(brand, size = "md") {
  const name = brand?.name || "?";
  const initial = esc(name.trim().charAt(0).toUpperCase());
  if (brand?.logo) {
    return `<img class="brand-avatar ${size}" src="${esc(brand.logo)}" alt="${esc(name)}" loading="lazy" />`;
  }
  return `<span class="brand-avatar ${size}">${initial}</span>`;
}

function deltaBadgeHtml(pct) {
  if (pct === null || Number.isNaN(pct)) {
    return `<span class="delta-badge">0%</span>`;
  }
  const rounded = Math.abs(pct) < 0.05 ? 0 : Number(pct.toFixed(1));
  if (rounded > 0) return `<span class="delta-badge">+${rounded}%</span>`;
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

function buildSparkline(brandId) {
  const vals = state.history.map((h) => Number(h.brands?.[brandId]?.views || 0));
  if (vals.length < 2) return "";
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const pts = vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * 68 + 2;
      const y = 21 - ((v - min) / span) * 17;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg class="sparkline" viewBox="0 0 72 24" fill="none" aria-hidden="true">
    <polyline points="${pts}" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

function setView(viewName) {
  state.view = viewName;
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");
  window.scrollTo({ top: 0, behavior: "instant" });
}

/* ---------------- VIEW 1: BRAND SHOWCASE ---------------- */
function renderBrandShowcase() {
  const brands = state.latest?.brands || [];
  document.getElementById("brandCountLabel").textContent = `${brands.length} AKTİF MARKA`;

  const container = document.getElementById("brandShowcase");
  container.innerHTML = brands
    .map((b) => {
      const activeAccs = getActiveAccounts(b);
      const brandDelta = calcBrandDeltaPct(b.id, "views");
      const unreadComments = state.inbox.filter(
        (c) => c.brand_id === b.id && !state.repliedIds.has(c.id)
      ).length;

      const platBoxes = activeAccs
        .map((a) => {
          const icon = PLATFORM_ICONS[a.platform] || "";
          const isOk = a.status === "ok";
          const followers = isOk ? fmt(a.metrics?.followers) : "—";
          // Instagram'da izlenme izni yoksa beğeni göster, varsa izlenme göster
          const viewsVal = Number(a.metrics?.views || 0);
          const likesVal = Number(a.metrics?.likes || 0);
          const secondLabel = a.platform === "instagram" && viewsVal === 0 && likesVal > 0 ? "Beğeni" : "İzlenme";
          const secondVal = isOk ? fmt(secondLabel === "Beğeni" ? likesVal : viewsVal) : "—";

          return `
            <div class="plat-stat-box">
              <div class="plat-stat-head">${icon}</div>
              <div class="plat-stat-pair">
                <div>
                  <div class="k">Takipçi</div>
                  <div class="v">${followers}</div>
                </div>
                <div>
                  <div class="k">${secondLabel}</div>
                  <div class="v">${secondVal}</div>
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
            <span class="tile-comments-pill">Yorumlar <strong>${unreadComments}</strong></span>
            ${buildSparkline(b.id)}
          </div>
        </button>`;
    })
    .join("");

  container.querySelectorAll(".brand-tile").forEach((tile) => {
    tile.onclick = () => openBrand(tile.dataset.brand);
  });

  // Web Siteleri (Bugün / 7 Gün / 30 Gün + Top Sayfalar + Trafik Kaynakları)
  const sites = state.latest?.websites || [];
  const webBox = document.getElementById("websitesList");
  if (!sites.length) {
    webBox.innerHTML = `<div class="empty-state">Henüz web sitesi eklenmedi.</div>`;
  } else {
    webBox.innerHTML = sites
      .map((w) => {
        const m = w.metrics || {};
        if (w.status !== "ok") {
          return `
            <div class="web-card">
              <div class="web-card-head">
                <a class="web-title" href="${esc(w.url || "#")}" target="_blank" rel="noopener">${esc(w.name)} ↗</a>
                <span class="mono muted" style="font-size:0.78rem">${esc(w.message || "GA4 bekleniyor")}</span>
              </div>
            </div>`;
        }

        const avgSec = Number(m.avg_session_sec || 0);
        const avgStr = avgSec >= 60 ? `${Math.floor(avgSec / 60)}dk ${avgSec % 60}sn` : `${avgSec}sn`;

        const dailyVals = (m.daily_7d || []).map((d) => Number(d.users || 0));
        let webSpark = "";
        if (dailyVals.length >= 2) {
          const min = Math.min(...dailyVals);
          const max = Math.max(...dailyVals);
          const span = max - min || 1;
          const pts = dailyVals
            .map((v, i) => `${((i / (dailyVals.length - 1)) * 68 + 2).toFixed(1)},${(21 - ((v - min) / span) * 17).toFixed(1)}`)
            .join(" ");
          webSpark = `<svg class="sparkline" viewBox="0 0 72 24" fill="none" aria-hidden="true"><polyline points="${pts}" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
        }

        const pagesHtml = (m.top_pages || []).length
          ? (m.top_pages || [])
              .map(
                (p) => `<div class="web-mini-row"><span class="web-mini-path" title="${esc(p.path)}">${esc(p.path)}</span><span class="mono muted">${fmt(p.views)}</span></div>`
              )
              .join("")
          : `<div class="muted" style="font-size:0.8rem">Veri yok</div>`;

        const sourcesHtml = (m.top_sources || []).length
          ? (m.top_sources || [])
              .map(
                (s) => `<div class="web-mini-row"><span class="web-mini-path">${esc(s.source)}</span><span class="mono muted">${fmt(s.sessions)}</span></div>`
              )
              .join("")
          : `<div class="muted" style="font-size:0.8rem">Veri yok</div>`;

        return `
          <div class="web-card">
            <div class="web-card-head">
              <div>
                <a class="web-title" href="${esc(w.url || "#")}" target="_blank" rel="noopener">${esc(w.name)} ↗</a>
                <div class="mono muted" style="font-size:0.74rem;margin-top:2px">Son 7 gün değişim</div>
              </div>
              <div style="display:flex;align-items:center;gap:10px">
                ${deltaBadgeHtml(m.delta_7d_pct ?? 0)}
              </div>
            </div>

            <div class="web-periods">
              <div class="web-period-box highlight">
                <div class="pk">Bugün</div>
                <div class="pv">${fmt(m.today_users)}</div>
                <div class="ps">${fmt(m.today_views)} gör.</div>
              </div>
              <div class="web-period-box">
                <div class="pk">Son 7 Gün</div>
                <div class="pv">${fmt(m.users_7d)}</div>
                <div class="ps">${fmt(m.views_7d)} gör.</div>
              </div>
              <div class="web-period-box">
                <div class="pk">Son 30 Gün</div>
                <div class="pv">${fmt(m.active_users_30d)}</div>
                <div class="ps">${fmt(m.pageviews_30d)} gör.</div>
              </div>
            </div>

            <div class="web-meta-row">
              <span>Etkileşim <strong>%${m.engagement_rate ?? 0}</strong> · Ort. Süre <strong>${avgStr}</strong></span>
              ${webSpark}
            </div>

            <div class="web-lists">
              <div>
                <div class="web-sub-title">Popüler Sayfalar</div>
                ${pagesHtml}
              </div>
              <div>
                <div class="web-sub-title">Trafik Kaynakları</div>
                ${sourcesHtml}
              </div>
            </div>
          </div>`;
      })
      .join("");
  }
}

/* ---------------- VIEW 2: BRAND DETAIL ---------------- */
function openBrand(brandId, initialTab = "posts") {
  state.selectedBrandId = brandId;
  state.selectedPlatform = "all";
  state.detailTab = initialTab;
  setView("detail");
  renderBrandDetail();
}

function getSelectedBrand() {
  return (state.latest?.brands || []).find((b) => b.id === state.selectedBrandId);
}

function renderBrandDetail() {
  const brand = getSelectedBrand();
  if (!brand) return;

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

  const activeAccs = getActiveAccounts(brand);
  document.getElementById("detailHero").innerHTML = `
    <div>
      <span class="eyebrow">MARKA DETAYI</span>
      <div class="detail-title-row" style="margin-top:10px">
        ${avatarHtml(brand, "lg")}
        <h1 class="detail-title">${esc(brand.name)}</h1>
      </div>
    </div>
    <div class="mono muted">${activeAccs.length} aktif platform</div>
  `;

  // SADECE bu markanın aktif platformları (renkli ikonlarla)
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
        `<button class="plat-tab ${state.selectedPlatform === p ? "active" : ""}" data-plat="${esc(p)}" type="button" title="${esc(PLATFORM_NAMES[p] || p)}">${PLATFORM_ICONS[p] || esc(p)}</button>`
    ),
  ];
  platBar.innerHTML = platBtns.join("");
  platBar.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      state.selectedPlatform = btn.dataset.plat;
      renderBrandDetail();
    };
  });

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
  const wrap = document.getElementById("detailTrendBars");
  if (!wrap) return;

  const recent = state.history.slice(-10);
  const points = recent.map((h) => ({
    date: h.date.slice(5),
    val: Number(h.brands?.[brand.id]?.[state.chartMetric] || 0),
  }));

  if (!points.length) {
    wrap.innerHTML = `<div class="empty-state">Henüz tarihçe verisi oluşmadı.</div>`;
    return;
  }

  const maxVal = Math.max(...points.map((p) => p.val), 1);
  const latestVal = points[points.length - 1].val;
  const delta = calcBrandDeltaPct(brand.id, state.chartMetric);

  const cols = points
    .map((p, i) => {
      const pct = Math.max(8, Math.round((p.val / maxVal) * 100));
      const isLast = i === points.length - 1;
      return `
        <div class="tbar-col ${isLast ? "latest" : ""}">
          <span class="tbar-val">${fmt(p.val)}</span>
          <div class="tbar-track">
            <div class="tbar-fill" style="height:${pct}%"></div>
          </div>
          <span class="tbar-date">${esc(p.date)}</span>
        </div>`;
    })
    .join("");

  wrap.innerHTML = `
    <div class="trend-bars-head">
      <span class="trend-big-val">${fmt(latestVal)}</span>
      ${deltaBadgeHtml(delta)}
    </div>
    <div class="trend-bars-grid">${cols}</div>
  `;
}

function renderDetailTabs(brand, scopedAccs) {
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
                ${PLATFORM_ICONS[p.platform] || ""}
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
              ${PLATFORM_ICONS[a.platform] || ""}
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
              ${PLATFORM_ICONS[c.platform] || ""}
              <strong style="color:var(--ink)">${esc(c.author)}</strong>
            </div>
            <span class="mono muted" style="font-size:0.78rem">${fmtDate(c.published_at)}</span>
          </div>
          <div class="muted" style="font-size:0.84rem;margin-top:4px">${esc(c.post_title)}</div>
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
      if (state.view === "detail") renderBrandDetail();
      else renderBrandShowcase();
    };
  });
}

/* ---------------- THEME & EVENTS ---------------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("ah_theme_v2", theme);
  if (state.view === "detail" && getSelectedBrand()) {
    renderDetailChart(getSelectedBrand());
  }
}

function bindEvents() {
  // Açılışta varsayılan doğrudan koyu ekran
  const savedTheme = localStorage.getItem("ah_theme_v2") || "dark";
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

  document.getElementById("detailHideReplied").onchange = (e) => {
    state.hideReplied = e.target.checked;
    renderBrandDetail();
  };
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

  renderBrandShowcase();
}

init();
