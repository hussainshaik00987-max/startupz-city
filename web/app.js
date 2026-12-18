import { MiniatureCity3D } from './city3d.js';

const canvas = document.getElementById('city-canvas');
const calloutLayer = document.getElementById('callout-layer');
const episodeBadge = document.getElementById('episode-badge');
const drawer = document.getElementById('showcase-drawer');
const drawerContent = document.getElementById('drawer-content');
const drawerCloseBtn = document.getElementById('drawer-close-btn');
const joinCommunityBtn = document.getElementById('join-community-header-btn');
const claimBusinessBtn = document.getElementById('claim-business-header-btn');
const searchInput = document.getElementById('city-search');
const searchResults = document.getElementById('search-results');

let city3d = null;
let cityData = null;

const camState = {
  targetX: -3.7,
  targetZ: -3.6,
  yaw: 0.24,
  pitch: 0.52,
  dist: 26,
  minDist: 10,
  maxDist: 48
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function loadCityData() {
  for (const url of ['./city_data.json', '../city_data.json', '/city_data.json']) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch (_) {
      // try next
    }
  }
  throw new Error('Could not load city_data.json');
}

function getInstagramUrl() {
  return cityData?.instagram_profile_url || 'https://instagram.com/sihuspot';
}

function getWhatsAppUrl() {
  return cityData?.whatsapp_community_url || 'https://chat.whatsapp.com/REPLACE_WITH_YOUR_COMMUNITY_LINK';
}

function focusPlot(plot) {
  const cols = cityData.grid_cols || 6;
  const rows = cityData.grid_rows || 4;
  camState.targetX = (plot.col - (cols - 1) / 2) * 7.4;
  camState.targetZ = (plot.row - (rows - 1) / 2) * 7.2;
  camState.dist = 18;
}

function updateCamera() {
  if (!city3d) return;
  const x = camState.targetX + camState.dist * Math.sin(camState.yaw) * Math.cos(camState.pitch);
  const y = 1.5 + camState.dist * Math.sin(camState.pitch);
  const z = camState.targetZ + camState.dist * Math.cos(camState.yaw) * Math.cos(camState.pitch);
  city3d.camera.position.set(x, y, z);
  city3d.camera.lookAt(camState.targetX, 1.2, camState.targetZ);
}

const pinElements = new Map();

function syncCallouts() {
  if (!city3d) return;
  const projected = city3d.getProjectedCallouts();
  const activeIds = new Set();

  for (const item of projected) {
    const id = item.plot.id;
    activeIds.add(id);
    let el = pinElements.get(id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'pin-callout';
      el.innerHTML = `
        <div class="pin-card">${escapeHtml(item.plot.callout_label || item.plot.brand_name)}</div>
        <div class="pin-stem"></div>
        <div class="pin-badge"></div>
      `;
      el.addEventListener('click', () => openPlotAction(item.plot));
      calloutLayer.appendChild(el);
      pinElements.set(id, el);
    }
    el.style.left = `${item.x}px`;
    el.style.top = `${item.y}px`;
    el.style.display = 'flex';
  }

  for (const [id, el] of pinElements.entries()) {
    if (!activeIds.has(id)) {
      el.style.display = 'none';
    }
  }
}

function openPlotAction(plot) {
  if (!plot) return;
  if (plot.occupied) {
    if (plot.is_landmark) {
      camState.targetX = 0;
      camState.targetZ = 0;
      camState.dist = 16;
    } else {
      focusPlot(plot);
    }
    const servicesHtml = (plot.services || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('');
    const igHandle = plot.instagram || '@SihuSpot';
    const igSlug = igHandle.replace(/^@/, '');
    const igProfileUrl = getInstagramUrl();
    const websiteBtn = plot.website
      ? `<a class="link-chip" href="${escapeHtml(plot.website)}" target="_blank" rel="noopener noreferrer">Visit Website ↗</a>`
      : '';

    const titleDisplay = plot.plot_number
      ? `Plot #${String(plot.plot_number).padStart(2, '0')} • ${plot.brand_name}`
      : plot.brand_name;

    drawerContent.innerHTML = `
      <div class="drawer-badges">
        <span class="badge-dark">${escapeHtml(plot.plot_label)}</span>
        <span class="badge-green">${escapeHtml(plot.status || 'LIVE IN STARTUPZ CITY')}</span>
      </div>
      <h2 class="drawer-title">${escapeHtml(titleDisplay)}</h2>
      <p class="drawer-cat">${escapeHtml(plot.category || 'Startup')}</p>
      <p class="drawer-tagline">${escapeHtml(plot.tagline || '')}</p>
      ${servicesHtml ? `<ul class="service-list">${servicesHtml}</ul>` : ''}
      <div class="drawer-links">
        ${websiteBtn}
        <a class="link-chip" href="https://instagram.com/${escapeHtml(igSlug)}" target="_blank" rel="noopener noreferrer">Instagram ${escapeHtml(igHandle)}</a>
      </div>
      <a class="btn-primary drawer-cta" href="${escapeHtml(igProfileUrl)}" target="_blank" rel="noopener noreferrer">
        Claim Your Business Plot
      </a>
    `;
    drawer.hidden = false;
  } else {
    // Clicking any "Your Brand Here" empty plot immediately opens Instagram DM profile
    window.open(getInstagramUrl(), '_blank', 'noopener,noreferrer');
  }
}

function setupSearch() {
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q || !cityData) {
      searchResults.hidden = true;
      searchResults.innerHTML = '';
      return;
    }

    const allItems = [...(cityData.landmarks || []), ...cityData.plots];
    const matches = allItems
      .filter((p) => {
        const hay = [p.brand_name, p.callout_label, p.category, p.plot_label, p.plot_number ? `plot ${p.plot_number}` : '']
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);

    if (matches.length === 0) {
      searchResults.innerHTML = `<div class="search-item"><span>No matching startup or plot</span></div>`;
      searchResults.hidden = false;
      return;
    }

    searchResults.innerHTML = '';
    for (const p of matches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-item';
      btn.innerHTML = `
        <strong>${escapeHtml(p.occupied ? p.brand_name : `${p.plot_label} — Your Brand Here`)}</strong>
        <span>${escapeHtml(p.occupied ? (p.category || 'Built Office') : 'Tap to Claim on Instagram')}</span>
      `;
      btn.addEventListener('click', () => {
        searchResults.hidden = true;
        searchInput.value = '';
        openPlotAction(p);
      });
      searchResults.appendChild(btn);
    }
    searchResults.hidden = false;
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box')) {
      searchResults.hidden = true;
    }
  });
}

function bindControls() {
  const pointers = new Map();
  let dragDist = 0;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragDist = 0;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (pointers.size === 1 && pointers.has(e.pointerId)) {
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      dragDist += Math.hypot(dx, dy);
      camState.yaw -= dx * 0.0055;
      camState.pitch = Math.max(0.22, Math.min(1.18, camState.pitch + dy * 0.0045));
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  });

  const endPtr = (e) => {
    pointers.delete(e.pointerId);
    if (e.type === 'pointerup' && dragDist < 6 && city3d) {
      const plot = city3d.pickPlotAt(e.clientX, e.clientY);
      if (plot) openPlotAction(plot);
    }
  };

  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camState.dist = Math.max(camState.minDist, Math.min(camState.maxDist, camState.dist + e.deltaY * 0.018));
    },
    { passive: false }
  );

  document.getElementById('zoom-in-btn').addEventListener('click', () => {
    camState.dist = Math.max(camState.minDist, camState.dist - 3.5);
  });
  document.getElementById('zoom-out-btn').addEventListener('click', () => {
    camState.dist = Math.min(camState.maxDist, camState.dist + 3.5);
  });
  document.getElementById('reset-cam-btn').addEventListener('click', () => {
    camState.targetX = -3.7;
    camState.targetZ = -3.6;
    camState.yaw = 0.24;
    camState.pitch = 0.52;
    camState.dist = 26;
  });

  drawerCloseBtn.addEventListener('click', () => {
    drawer.hidden = true;
  });

  setupSearch();
}

async function init() {
  cityData = await loadCityData();
  const officeCount = cityData.plots.filter((p) => p.occupied && !p.is_cafe).length;
  const epPad = String(cityData.episode || 1).padStart(2, '0');
  const cafePlot = cityData.plots.find((p) => p.is_cafe);
  episodeBadge.textContent = cafePlot
    ? `DAY ${epPad} • ${officeCount} OFFICES + SIHU CAFE LIVE (Plot #${String(cafePlot.plot_number).padStart(2, '0')})`
    : `Day ${epPad} • ${officeCount}/${cityData.total_plots || 24} Offices Built`;

  joinCommunityBtn.href = getWhatsAppUrl();
  claimBusinessBtn.href = getInstagramUrl();

  city3d = new MiniatureCity3D(canvas, cityData);
  const doResize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    city3d.resize(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, 2));
  };
  window.addEventListener('resize', doResize);
  doResize();
  bindControls();

  const hq = cityData.plots.find((p) => p.occupied);
  if (hq) openPlotAction(hq);

  const start = performance.now();
  function animate(now) {
    const t = (now - start) / 1000;
    updateCamera();
    city3d.update(t);
    syncCallouts();
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}

init();
