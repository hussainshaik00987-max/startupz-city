import { MiniatureCity3D } from './city3d.js';

const canvas = document.getElementById('city-canvas');
const calloutLayer = document.getElementById('callout-layer');
const episodeBadge = document.getElementById('episode-badge');
const drawer = document.getElementById('showcase-drawer');
const drawerContent = document.getElementById('drawer-content');
const drawerCloseBtn = document.getElementById('drawer-close-btn');
const dialog = document.getElementById('reserve-dialog');
const openReserveBtn = document.getElementById('open-reserve-btn');
const closeReserveBtn = document.getElementById('close-reserve-btn');
const cancelReserveBtn = document.getElementById('cancel-reserve-btn');
const reserveForm = document.getElementById('reserve-form');
const reserveFeedback = document.getElementById('reserve-feedback');
const selectedPlotInput = document.getElementById('selected-plot-id');

let city3d = null;
let cityData = null;

// Orbit camera state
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
  for (const url of ['../city_data.json', './city_data.json', '/city_data.json']) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch (_) {
      // try next
    }
  }
  throw new Error('Could not load city_data.json');
}

function updateCamera() {
  if (!city3d) return;
  const x = camState.targetX + camState.dist * Math.sin(camState.yaw) * Math.cos(camState.pitch);
  const y = 1.5 + camState.dist * Math.sin(camState.pitch);
  const z = camState.targetZ + camState.dist * Math.cos(camState.yaw) * Math.cos(camState.pitch);
  city3d.camera.position.set(x, y, z);
  city3d.camera.lookAt(camState.targetX, 1.2, camState.targetZ);
}

function syncCallouts() {
  if (!city3d) return;
  const projected = city3d.getProjectedCallouts();
  calloutLayer.innerHTML = '';
  for (const item of projected) {
    const el = document.createElement('div');
    el.className = 'pin-callout';
    el.style.left = `${item.x}px`;
    el.style.top = `${item.y}px`;
    el.innerHTML = `
      <div class="pin-card">${escapeHtml(item.plot.brand_name)}</div>
      <div class="pin-stem"></div>
      <div class="pin-badge"></div>
    `;
    el.addEventListener('click', () => openPlotDrawer(item.plot));
    calloutLayer.appendChild(el);
  }
}

function openPlotDrawer(plot) {
  if (!plot) return;
  if (plot.occupied) {
    const servicesHtml = (plot.services || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('');
    const ig = (plot.instagram || '@SihuSpot').replace(/^@/, '');
    drawerContent.innerHTML = `
      <div class="drawer-badges">
        <span class="badge-dark">${escapeHtml(plot.plot_label)}</span>
        <span class="badge-green">${escapeHtml(plot.status || 'DAY 01 HQ')}</span>
      </div>
      <h2 class="drawer-title">${escapeHtml(plot.brand_name)}</h2>
      <p class="drawer-cat">${escapeHtml(plot.category || 'Startup')}</p>
      <p class="drawer-tagline">${escapeHtml(plot.tagline || '')}</p>
      ${servicesHtml ? `<ul class="service-list">${servicesHtml}</ul>` : ''}
      <div class="drawer-links">
        <a class="link-chip" href="${escapeHtml(plot.website || '#')}" target="_blank" rel="noopener noreferrer">Website ↗</a>
        <a class="link-chip" href="https://instagram.com/${escapeHtml(ig)}" target="_blank" rel="noopener noreferrer">Instagram ${escapeHtml(plot.instagram || '@SihuSpot')}</a>
      </div>
      <button type="button" class="btn-primary drawer-cta" id="drawer-claim-btn">
        Claim Your Building in Startupz City
      </button>
    `;
    drawer.hidden = false;
    document.getElementById('drawer-claim-btn')?.addEventListener('click', () => openReserveModal());
  } else {
    drawer.hidden = true;
    openReserveModal(plot.id);
  }
}

function openReserveModal(plotId = '') {
  selectedPlotInput.value = plotId;
  reserveFeedback.hidden = true;
  reserveFeedback.textContent = '';
  if (!dialog.open) dialog.showModal();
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
      if (plot) openPlotDrawer(plot);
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
    camState.yaw = 0.24;
    camState.pitch = 0.52;
    camState.dist = 26;
  });

  drawerCloseBtn.addEventListener('click', () => {
    drawer.hidden = true;
  });

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    openReserveBtn.addEventListener('click', () => openReserveModal());
    closeReserveBtn.addEventListener('click', () => dialog.close('cancel'));
  }
  cancelReserveBtn.addEventListener('click', () => dialog.close('cancel'));

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOut = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOut = outside(e); });
    dialog.addEventListener('pointerup', (e) => { if (pressedOut && outside(e)) dialog.close('backdrop'); });
  }
  dialog.addEventListener('close', () => { dialog.returnValue = ''; });

  const fields = reserveForm.querySelectorAll('input[required], select[required]');
  const validateField = (input) => {
    const errEl = document.getElementById(`err-${input.id}`);
    if (!errEl) return input.checkValidity();
    errEl.textContent = input.validity.valueMissing
      ? 'This field is required.'
      : input.validity.tooShort
      ? `Enter at least ${input.minLength} characters.`
      : input.validity.patternMismatch
      ? 'Enter a valid 10–15 digit WhatsApp number.'
      : '';
    input.setAttribute('aria-invalid', input.checkValidity() ? 'false' : 'true');
    return input.checkValidity();
  };

  fields.forEach((f) => {
    f.addEventListener('blur', () => validateField(f));
    f.addEventListener('input', () => {
      if (f.getAttribute('aria-invalid') === 'true') validateField(f);
    });
  });

  reserveForm.addEventListener('submit', (e) => {
    e.preventDefault();
    let firstInvalid = null;
    fields.forEach((f) => {
      if (!validateField(f) && !firstInvalid) firstInvalid = f;
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const fd = new FormData(reserveForm);
    const payload = {
      brand_name: String(fd.get('brand_name') || '').trim(),
      owner_name: String(fd.get('owner_name') || '').trim(),
      category: String(fd.get('category') || ''),
      whatsapp: String(fd.get('whatsapp') || '').trim(),
      handle: String(fd.get('handle') || '').trim(),
      preferred_plot_id: String(fd.get('preferred_plot_id') || ''),
      episode_target: (cityData?.episode || 1) + 1,
      created_at: new Date().toISOString()
    };

    try {
      const list = JSON.parse(localStorage.getItem('startupz_city_reservations') || '[]');
      list.push(payload);
      localStorage.setItem('startupz_city_reservations', JSON.stringify(list));
    } catch (_) {}

    reserveFeedback.hidden = false;
    reserveFeedback.innerHTML = `
      <strong>Building Reserved for Part 0${payload.episode_target}!</strong><br>
      <strong>${escapeHtml(payload.brand_name)}</strong> is queued. @SihuSpot will reach out on WhatsApp (${escapeHtml(payload.whatsapp)}).
    `;
    reserveForm.reset();
  });
}

async function init() {
  cityData = await loadCityData();
  const built = cityData.plots.filter((p) => p.occupied).length;
  const total = cityData.total_plots || cityData.plots.length;
  const epPad = String(cityData.episode || 1).padStart(2, '0');
  episodeBadge.textContent = `Day ${epPad} • ${built}/${total} Offices Built`;

  city3d = new MiniatureCity3D(canvas, cityData);
  const doResize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    city3d.resize(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, 2));
  };
  window.addEventListener('resize', doResize);
  doResize();
  bindControls();

  const hq = cityData.plots.find((p) => p.occupied);
  if (hq) openPlotDrawer(hq);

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
