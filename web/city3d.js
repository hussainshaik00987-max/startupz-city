import * as THREE from './vendor/three.module.min.js';

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#23272D';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 28 + ((i * 19) % 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePaverTexture(baseHex = '#CBD5E1', lineHex = '#94A3B8', repX = 4, repY = 4) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = off; x < 128; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(lines, bgColor = '#111827', textColor = '#FFFFFF', accentTop = '#22C55E') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);

  if (accentTop) {
    ctx.fillStyle = accentTop;
    ctx.fillRect(0, 0, c.width, 14);
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines.length === 1) {
    ctx.font = '800 44px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(lines[0], c.width / 2, c.height / 2 + 4);
  } else {
    ctx.font = '800 42px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(lines[0], c.width / 2, c.height * 0.38);
    ctx.font = '700 36px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(lines[1], c.width / 2, c.height * 0.70);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181B20';
  ctx.fillRect(0, 0, 256, 192);

  const cols = 4;
  const rows = 3;
  const pad = 10;
  const cw = (256 - pad * (cols + 1)) / cols;
  const ch = (192 - pad * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = pad + col * (cw + pad);
      const y = pad + r * (ch + pad);
      const grad = ctx.createLinearGradient(x, y, x, y + ch);
      grad.addColorStop(0, '#FDE68A');
      grad.addColorStop(1, '#D97706');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MiniatureCity3D {
  constructor(canvas, cityData) {
    this.canvas = canvas;
    this.cityData = cityData;

    this.plotSpacingX = 8.4;
    this.plotSpacingZ = 8.2;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#DECDB8', 48, 115);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.plotPickMeshes = [];
    this.activeAnchors = [];
    this.vehicles = [];
    this.pedestrians = [];
    this.signboardFocusPos = new THREE.Vector3(0, 1.2, 0);
    this.hqFocusPos = new THREE.Vector3(0, 1.8, 0);

    this._setupSkyAndLights();
    this._buildWorld();
  }

  resize(width, height, dpr = 1) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
  }

  _gridToWorld(col, row) {
    const cols = this.cityData.grid_cols || 6;
    const rows = this.cityData.grid_rows || 4;
    const x = (col - (cols - 1) / 2) * this.plotSpacingX;
    const z = (row - (rows - 1) / 2) * this.plotSpacingZ;
    return { x, z };
  }

  _setupSkyAndLights() {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#C7D9E8');
    grad.addColorStop(0.55, '#E8DAC6');
    grad.addColorStop(1, '#DECDB8');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = skyTex;

    const hemi = new THREE.HemisphereLight('#FFF3DC', '#4A6B2D', 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFE4B5', 1.65);
    sun.position.set(24, 32, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 105;
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  _buildWorld() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: '#4E7A34', roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this._buildHorizonFlats();
    this._buildRoadsAndMarkings();
    this._buildPlots();
    this._buildOuterTrees();
    this._buildArchway();
    this._buildTrafficAndPedestrians();
  }

  _buildHorizonFlats() {
    const flatColors = ['#D6CFC4', '#C4BCB0', '#94A3B8', '#B87A5C', '#E2D9C8'];
    for (let i = -10; i <= 10; i++) {
      const h = 5.5 + (Math.abs(i * 11) % 7) * 1.4;
      const w = 3.8 + (Math.abs(i * 5) % 3) * 0.7;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        new THREE.MeshStandardMaterial({ color: flatColors[Math.abs(i) % flatColors.length], roughness: 0.78 })
      );
      box.position.set(i * 5.2, h / 2 - 0.1, -34 - (Math.abs(i * 3) % 5) * 2.2);
      box.castShadow = true;
      this.scene.add(box);
    }
  }

  _buildRoadsAndMarkings() {
    const cols = this.cityData.grid_cols || 6;
    const rows = this.cityData.grid_rows || 4;
    const roadTex = makeAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.42, metalness: 0.08 });
    const dashMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.7 });
    const roadW = 3.0;

    for (let c = 0; c <= cols; c++) {
      const x = (c - cols / 2) * this.plotSpacingX;
      const len = rows * this.plotSpacingZ + 26;
      const road = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.06, len), roadMat);
      road.position.set(x, 0.03, 2);
      road.receiveShadow = true;
      this.scene.add(road);

      for (let z = -len / 2 + 2; z < len / 2 + 2; z += 2.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.95), dashMat);
        dash.position.set(x, 0.036, z);
        this.scene.add(dash);
      }
    }

    const spanW = cols * this.plotSpacingX + 24;
    for (let r = 0; r <= rows; r++) {
      const z = (r - rows / 2) * this.plotSpacingZ;
      const road = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.06, roadW), roadMat);
      road.position.set(0, 0.03, z);
      road.receiveShadow = true;
      this.scene.add(road);

      for (let x = -spanW / 2 + 2; x < spanW / 2 - 2; x += 2.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.14), dashMat);
        dash.position.set(x, 0.036, z);
        this.scene.add(dash);
      }
    }
  }

  _addTree(x, z, scale = 1) {
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13 * scale, 0.17 * scale, 1.3 * scale, 8),
      new THREE.MeshStandardMaterial({ color: '#4A321F', roughness: 0.9 })
    );
    trunk.position.y = 0.65 * scale;
    trunk.castShadow = true;
    grp.add(trunk);

    const leavesMatA = new THREE.MeshStandardMaterial({ color: '#3B7A28', roughness: 0.82 });
    const leavesMatB = new THREE.MeshStandardMaterial({ color: '#4F9A36', roughness: 0.82 });
    const puffs = [
      [0, 1.55, 0, 0.72, leavesMatA],
      [0.35, 1.38, 0.25, 0.52, leavesMatB],
      [-0.32, 1.42, -0.22, 0.54, leavesMatA]
    ];
    for (const [px, py, pz, r, m] of puffs) {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), m);
      c.position.set(px * scale, py * scale, pz * scale);
      c.castShadow = true;
      grp.add(c);
    }
    grp.position.set(x, 0.04, z);
    this.scene.add(grp);
  }

  _buildOuterTrees() {
    const spots = [
      [-28, -16, 1.2], [-28, -6, 1.0], [-28, 5, 1.3], [-28, 15, 1.1],
      [28, -16, 1.2], [28, -5, 1.1], [28, 6, 1.3], [28, 15, 1.0],
      [-15, -21, 1.2], [-5, -21, 1.1], [6, -21, 1.3], [16, -21, 1.0],
      [-15, 20, 1.1], [15, 20, 1.2]
    ];
    for (const [tx, tz, ts] of spots) {
      this._addTree(tx, tz, ts);
    }
  }

  _addLamp(x, z) {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 1.85, 8),
      new THREE.MeshStandardMaterial({ color: '#1E242B', roughness: 0.4, metalness: 0.8 })
    );
    pole.position.y = 0.92;
    grp.add(pole);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' })
    );
    bulb.position.y = 1.9;
    grp.add(bulb);

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);
  }

  _buildPlots() {
    const paverTex = makePaverTexture('#CBD5E1', '#94A3B8', 4, 4);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.78 });
    const grassPadMat = new THREE.MeshStandardMaterial({ color: '#588138', roughness: 0.88 });
    const winTex = makeWindowTexture();

    const facadePalettes = ['#E5DEC9', '#CFC7B8', '#B8C4D0', '#D4C5B4'];

    for (let idx = 0; idx < this.cityData.plots.length; idx++) {
      const plot = this.cityData.plots[idx];
      const { x, z } = this._gridToWorld(plot.col, plot.row);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 5.0), sidewalkMat);
      pad.position.set(x, 0.07, z);
      pad.receiveShadow = true;
      this.scene.add(pad);

      const lawn = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 4.2), grassPadMat);
      lawn.position.set(x, 0.08, z);
      lawn.receiveShadow = true;
      this.scene.add(lawn);

      this._addLamp(x + 2.25, z + 2.15);
      if ((plot.plot_number + plot.col) % 2 === 0 && !plot.is_cafe) {
        this._addTree(x - 2.15, z + 2.0, 0.85);
      }

      if (plot.is_cafe) {
        this._buildCafeLot(plot, x, z, winTex);
      } else if (plot.occupied) {
        this._buildStudioBuilding(plot, x, z, winTex, facadePalettes[idx % facadePalettes.length]);
        if (plot.plot_number === 1) this.hqFocusPos.set(x, 1.8, z);
      } else if (plot.signboard) {
        this._buildWoodenSignboard(x, z);
        if (plot.plot_number === 8 || plot.plot_number === 15) {
          this.signboardFocusPos.set(x, 0.85, z);
        }
      }

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, plot.occupied ? 3.8 : 1.4, 5.0),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(x, plot.occupied ? 1.9 : 0.7, z);
      hitMesh.userData.plot = plot;
      this.scene.add(hitMesh);
      this.plotPickMeshes.push(hitMesh);
    }
  }

  _buildCafeLot(plot, x, z, winTex) {
    const grp = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ map: makePaverTexture('#D6D3D1', '#A8A29E', 5, 5), roughness: 0.76 });
    const brickMat = new THREE.MeshStandardMaterial({ map: makePaverTexture('#B45309', '#78350F', 5, 3), roughness: 0.82 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.72 });
    const awningMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.55 });

    const patio = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 4.3), stoneMat);
    patio.position.y = 0.08;
    patio.receiveShadow = true;
    grp.add(patio);

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.8, 1.8), brickMat);
    body.position.set(-0.55, 1.0, -0.75);
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 2.1), timberMat);
    roof.position.set(-0.55, 2.0, -0.72);
    roof.castShadow = true;
    grp.add(roof);

    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), new THREE.MeshBasicMaterial({ map: winTex }));
    win.position.set(-0.55, 1.02, 0.16);
    grp.add(win);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.65), awningMat);
    awning.position.set(-0.55, 1.54, 0.45);
    awning.rotation.x = 0.2;
    grp.add(awning);

    const signTex = makeSignTexture(['SIHU Cafe'], '#78350F', '#FFFFFF', '#22C55E');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.66, 0.16),
      [timberMat, timberMat, timberMat, timberMat, new THREE.MeshBasicMaterial({ map: signTex }), timberMat]
    );
    signBoard.position.set(-0.4, 2.42, 0.12);
    signBoard.castShadow = true;
    grp.add(signBoard);

    const umbColors = ['#DC2626', '#F59E0B', '#16A34A'];
    [-1.2, 0.15, 1.45].forEach((ux, idx) => {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12), timberMat);
      table.position.set(ux, 0.48, 1.1);
      grp.add(table);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), timberMat);
      pole.position.set(ux, 0.72, 1.1);
      grp.add(pole);
      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: umbColors[idx], roughness: 0.55 })
      );
      umb.position.set(ux, 1.32, 1.1);
      umb.castShadow = true;
      grp.add(umb);
    });

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);

    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x - 0.4, 3.05, z)
    });
  }

  _buildStudioBuilding(plot, x, z, winTex, wallHex) {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      map: makePaverTexture(wallHex, '#9CA3AF', 4, 3),
      roughness: 0.72
    });
    const winMat = new THREE.MeshBasicMaterial({ map: winTex });
    const fasciaMat = new THREE.MeshStandardMaterial({ color: plot.roof_color || '#1E293B', roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: plot.accent_color || '#22C55E', roughness: 0.45 });
    const acMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.35, metalness: 0.6 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.5, 3.1), wallMat);
    body.position.y = 1.32;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.65), winMat);
    frontWin.position.set(0, 1.38, 1.56);
    grp.add(frontWin);

    const rightWin = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.55), winMat);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(1.76, 1.38, 0);
    grp.add(rightWin);

    const leftWin = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.55), winMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-1.76, 1.38, 0);
    grp.add(leftWin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.28, 3.45), fasciaMat);
    roof.position.y = 2.7;
    roof.castShadow = true;
    grp.add(roof);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.7), acMat);
    ac.position.set(0.85, 3.0, -0.7);
    grp.add(ac);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.65), accentMat);
    awning.position.set(0, 0.72, 1.78);
    grp.add(awning);

    const signTex = makeSignTexture([plot.rooftop_label || plot.brand_name], '#111827', '#FFFFFF', '#22C55E');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.85, 0.18),
      [
        fasciaMat, fasciaMat, fasciaMat, fasciaMat,
        new THREE.MeshBasicMaterial({ map: signTex }),
        fasciaMat
      ]
    );
    signBoard.position.set(0, 3.26, 1.35);
    signBoard.castShadow = true;
    grp.add(signBoard);

    grp.position.set(x, 0.08, z);
    this.scene.add(grp);

    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x, 3.85, z + 0.4)
    });
  }

  _buildWoodenSignboard(x, z) {
    const grp = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.8 });

    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), postMat);
    p1.position.set(-0.62, 0.52, 0);
    p1.castShadow = true;
    grp.add(p1);

    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), postMat);
    p2.position.set(0.62, 0.52, 0);
    p2.castShadow = true;
    grp.add(p2);

    const tex = makeSignTexture(['Your Brand', 'Here'], '#F5F0E6', '#0F172A', '#22C55E');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.88, 0.1),
      [
        new THREE.MeshStandardMaterial({ color: '#E2DDD3' }),
        new THREE.MeshStandardMaterial({ color: '#E2DDD3' }),
        new THREE.MeshStandardMaterial({ color: '#E2DDD3' }),
        new THREE.MeshStandardMaterial({ color: '#E2DDD3' }),
        new THREE.MeshBasicMaterial({ map: tex }),
        new THREE.MeshStandardMaterial({ color: '#E2DDD3' })
      ]
    );
    board.position.set(0, 1.02, 0.08);
    board.castShadow = true;
    grp.add(board);

    grp.position.set(x, 0.14, z + 0.35);
    this.scene.add(grp);
  }

  _buildArchway() {
    const grp = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#ECE8DF', roughness: 0.65 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.4 });

    const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.7), pillarMat);
    leftP.position.set(-2.3, 1.6, 0);
    leftP.castShadow = true;
    grp.add(leftP);

    const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.7), pillarMat);
    rightP.position.set(2.3, 1.6, 0);
    rightP.castShadow = true;
    grp.add(rightP);

    const archTex = makeSignTexture(['Startupz City'], '#ECE8DF', '#0F172A', '#22C55E');
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.35, 0.55),
      [
        pillarMat, pillarMat, greenMat, pillarMat,
        new THREE.MeshBasicMaterial({ map: archTex }),
        new THREE.MeshBasicMaterial({ map: archTex })
      ]
    );
    beam.position.set(0, 3.05, 0);
    beam.castShadow = true;
    grp.add(beam);

    grp.position.set(0, 0, 18.2);
    this.scene.add(grp);
  }

  _makeBusMesh(colorHex) {
    const grp = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.22, metalness: 0.3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.08, metalness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.32, 3.4), bodyMat);
    body.position.y = 0.92;
    body.castShadow = true;
    grp.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 3.3), whiteMat);
    roof.position.y = 1.63;
    grp.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.48, 2.7), glassMat);
    win.position.y = 1.08;
    grp.add(win);

    const led = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.06), new THREE.MeshBasicMaterial({ color: '#F59E0B' }));
    led.position.set(0, 1.46, 1.71);
    grp.add(led);

    for (const wx of [-0.54, 0.54]) {
      for (const wz of [-1.0, 1.0]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 16), tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.27, wz);
        grp.add(tire);
      }
    }
    return grp;
  }

  _makeAutoMesh() {
    const grp = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.35 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.38, 1.35), greenMat);
    lower.position.y = 0.34;
    lower.castShadow = true;
    grp.add(lower);

    const top = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.48, 1.05), goldMat);
    top.position.set(0, 0.76, -0.12);
    grp.add(top);

    const wF = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 12), tireMat);
    wF.rotation.z = Math.PI / 2;
    wF.position.set(0, 0.15, 0.52);
    grp.add(wF);
    return grp;
  }

  _makeBikeMesh() {
    const grp = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.25 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.95), redMat);
    frame.position.y = 0.42;
    grp.add(frame);
    for (const wz of [-0.36, 0.36]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.18, wz);
      grp.add(w);
    }
    return grp;
  }

  _makeCarMesh(colorHex) {
    const grp = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.2, metalness: 0.35 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.25 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 1.95), bodyMat);
    chassis.position.y = 0.38;
    chassis.castShadow = true;
    grp.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.36, 1.1), cabinMat);
    cabin.position.set(0, 0.72, -0.1);
    grp.add(cabin);
    return grp;
  }

  _buildTrafficAndPedestrians() {
    // All vehicles run strictly on road centerlines (x = 0, ±8.4; z = 0, ±8.2)
    const specs = [
      // Dedicated SIHU Cafe teal bus running past Plot #10
      { mesh: this._makeBusMesh('#0F766E'), axis: 'x', fixed: 0, dir: 1, min: -24, max: 24, speed: 3.0, offset: 0.72, phase: 0.58 },
      { mesh: this._makeBusMesh('#B91C1C'), axis: 'z', fixed: 0, dir: 1, min: -18, max: 20, speed: 3.2, offset: 0.72, phase: 0.25 },
      { mesh: this._makeBusMesh('#D97706'), axis: 'z', fixed: 0, dir: -1, min: -18, max: 20, speed: 2.9, offset: -0.72, phase: 0.65 },
      { mesh: this._makeCarMesh('#1D4ED8'), axis: 'x', fixed: 0, dir: -1, min: -24, max: 24, speed: 4.1, offset: -0.72, phase: 0.35 },
      { mesh: this._makeCarMesh('#DC2626'), axis: 'z', fixed: 8.4, dir: -1, min: -18, max: 20, speed: 3.9, offset: -0.72, phase: 0.15 },
      { mesh: this._makeAutoMesh(), axis: 'z', fixed: -8.4, dir: 1, min: -18, max: 20, speed: 3.3, offset: 0.72, phase: 0.4 },
      { mesh: this._makeAutoMesh(), axis: 'x', fixed: 8.2, dir: 1, min: -24, max: 24, speed: 3.5, offset: 0.72, phase: 0.75 },
      { mesh: this._makeBikeMesh(), axis: 'x', fixed: 8.2, dir: -1, min: -24, max: 24, speed: 4.8, offset: -0.72, phase: 0.2 },
      { mesh: this._makeBikeMesh(), axis: 'z', fixed: 0, dir: 1, min: -18, max: 20, speed: 4.6, offset: 0.72, phase: 0.8 }
    ];

    for (const s of specs) {
      this.scene.add(s.mesh);
      this.vehicles.push(s);
    }
  }

  update(timeSec) {
    for (const v of this.vehicles) {
      const span = v.max - v.min;
      const frac = ((timeSec * v.speed) / span + v.phase) % 1;
      const pos = v.dir > 0 ? v.min + frac * span : v.max - frac * span;
      if (v.axis === 'z') {
        v.mesh.position.set(v.fixed + v.offset, 0.04, pos);
        v.mesh.rotation.y = v.dir > 0 ? 0 : Math.PI;
      } else {
        v.mesh.position.set(pos, 0.04, v.fixed + v.offset);
        v.mesh.rotation.y = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  getPlotWorldPos(plotId) {
    const plot = this.cityData.plots.find((p) => p.id === plotId);
    if (!plot) return this.hqFocusPos.clone();
    const { x, z } = this._gridToWorld(plot.col, plot.row);
    return new THREE.Vector3(x, plot.occupied ? 1.8 : 0.85, z);
  }

  getProjectedCallouts() {
    const out = [];
    for (const anc of this.activeAnchors) {
      const v = anc.worldPos.clone().project(this.camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * this.width;
      const sy = (-v.y * 0.5 + 0.5) * this.height;
      out.push({ plot: anc.plot, x: sx, y: sy });
    }
    return out;
  }

  pickPlotAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.plotPickMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.plot;
    }
    return null;
  }
}
