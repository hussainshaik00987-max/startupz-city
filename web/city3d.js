import * as THREE from './vendor/three.module.min.js';

function makeWeatheredAsphaltTextures() {
  const colC = document.createElement('canvas');
  colC.width = 512;
  colC.height = 512;
  const ctx = colC.getContext('2d');
  ctx.fillStyle = '#2B2F36';
  ctx.fillRect(0, 0, 512, 512);

  // Directional weathered tire/rain streaks like M02_FlatAsphalt in preview.png
  for (let i = 0; i < 650; i++) {
    const y = (i * 47) % 512;
    const x = (i * 97) % 512;
    const w = 60 + (i % 140);
    const v = 34 + (i % 24);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 7},0.35)`;
    ctx.fillRect(x, y, w, 2);
  }
  const colorTex = new THREE.CanvasTexture(colC);
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(6, 6);
  colorTex.colorSpace = THREE.SRGBColorSpace;

  const roughC = document.createElement('canvas');
  roughC.width = 512;
  roughC.height = 512;
  const rctx = roughC.getContext('2d');
  rctx.fillStyle = '#6E6E6E';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 400; i++) {
    const y = (i * 53) % 512;
    const x = (i * 113) % 512;
    const w = 80 + (i % 160);
    const g = 55 + (i % 90);
    rctx.fillStyle = `rgb(${g},${g},${g})`;
    rctx.fillRect(x, y, w, 3);
  }
  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(6, 6);

  return { colorTex, roughTex };
}

function makeBrickTexture(colorA, colorB, mortarHex, repX = 4, repY = 3) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 6;
  const bh = 256 / rows;
  const bw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = (r + col) % 3 === 0 ? colorB : colorA;
      ctx.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeConcreteTexture(baseHex, repX = 2, repY = 2) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 61) % 256;
    const y = (i * 109) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(lines, bgColor = '#1E2229', textColor = '#FFFFFF') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines.length === 1) {
    ctx.font = '800 44px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(lines[0], c.width / 2, c.height / 2);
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
  ctx.fillStyle = '#14171C';
  ctx.fillRect(0, 0, 256, 192);

  const cols = 4;
  const rows = 3;
  const pad = 9;
  const cw = (256 - pad * (cols + 1)) / cols;
  const ch = (192 - pad * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = pad + col * (cw + pad);
      const y = pad + r * (ch + pad);
      const grad = ctx.createLinearGradient(x, y, x, y + ch);
      grad.addColorStop(0, '#FCD34D');
      grad.addColorStop(1, '#B45309');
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
    this.scene.fog = new THREE.Fog('#D8CEBE', 52, 125);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.plotPickMeshes = [];
    this.activeAnchors = [];
    this.vehicles = [];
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
    grad.addColorStop(0, '#BCCAD6');
    grad.addColorStop(0.6, '#DDD2C2');
    grad.addColorStop(1, '#D8CEBE');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = skyTex;

    const hemi = new THREE.HemisphereLight('#FFF0D4', '#5A783C', 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFE2B0', 1.75);
    sun.position.set(22, 24, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 105;
    sun.shadow.camera.left = -42;
    sun.shadow.camera.right = 42;
    sun.shadow.camera.top = 42;
    sun.shadow.camera.bottom = -42;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
  }

  _buildWorld() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: '#587A3C', roughness: 0.94 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this._buildHorizonFlats();
    this._buildRoadsAndMarkings();
    this._buildPlots();
    this._buildOuterTrees();
    this._buildArchway();
    this._buildTraffic();
  }

  _buildHorizonFlats() {
    const flatMats = [
      new THREE.MeshStandardMaterial({ map: makeConcreteTexture('#C2BEB6', 2, 4), roughness: 0.78 }),
      new THREE.MeshStandardMaterial({ map: makeBrickTexture('#8E5038', '#7A422D', '#57534E', 3, 5), roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ map: makeConcreteTexture('#9CA3AF', 2, 4), roughness: 0.76 })
    ];
    for (let i = -10; i <= 10; i++) {
      const h = 6.0 + (Math.abs(i * 11) % 7) * 1.5;
      const w = 4.0 + (Math.abs(i * 5) % 3) * 0.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), flatMats[Math.abs(i) % flatMats.length]);
      box.position.set(i * 5.2, h / 2 - 0.1, -34 - (Math.abs(i * 3) % 5) * 2.2);
      box.castShadow = true;
      this.scene.add(box);
    }
  }

  _buildRoadsAndMarkings() {
    const cols = this.cityData.grid_cols || 6;
    const rows = this.cityData.grid_rows || 4;
    const { colorTex, roughTex } = makeWeatheredAsphaltTextures();
    const roadMat = new THREE.MeshStandardMaterial({
      map: colorTex,
      roughnessMap: roughTex,
      roughness: 0.55,
      metalness: 0.14
    });
    const dashMat = new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.75 });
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
      new THREE.CylinderGeometry(0.14 * scale, 0.18 * scale, 1.5 * scale, 8),
      new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.9 })
    );
    trunk.position.y = 0.75 * scale;
    trunk.castShadow = true;
    grp.add(trunk);

    // Soft sage-olive rounded foliage matching preview.png
    const leavesMatA = new THREE.MeshStandardMaterial({ color: '#618B44', roughness: 0.85 });
    const leavesMatB = new THREE.MeshStandardMaterial({ color: '#75A152', roughness: 0.85 });
    const puffs = [
      [0, 1.75, 0, 0.82, leavesMatA],
      [0.4, 1.52, 0.28, 0.58, leavesMatB],
      [-0.36, 1.58, -0.25, 0.62, leavesMatA],
      [0.15, 1.95, -0.3, 0.52, leavesMatB]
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
      new THREE.CylinderGeometry(0.045, 0.06, 1.95, 8),
      new THREE.MeshStandardMaterial({ color: '#1F242B', roughness: 0.4, metalness: 0.8 })
    );
    pole.position.y = 0.98;
    grp.add(pole);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#FFF3C4' })
    );
    bulb.position.y = 2.02;
    grp.add(bulb);

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);
  }

  _buildPlots() {
    const paverTex = makeBrickTexture('#B8BDC4', '#9CA3AF', '#64748B', 5, 5);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.78 });
    const grassPadMat = new THREE.MeshStandardMaterial({ color: '#789A56', roughness: 0.88 });
    const winTex = makeWindowTexture();

    const facadePalettes = ['#CFCAC0', '#BFB9AE', '#A7B4C2', '#C9BBA9'];

    for (let idx = 0; idx < this.cityData.plots.length; idx++) {
      const plot = this.cityData.plots[idx];
      const { x, z } = this._gridToWorld(plot.col, plot.row);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 5.0), sidewalkMat);
      pad.position.set(x, 0.07, z);
      pad.receiveShadow = true;
      this.scene.add(pad);

      const lawn = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.16, 4.15), grassPadMat);
      lawn.position.set(x, 0.08, z);
      lawn.receiveShadow = true;
      this.scene.add(lawn);

      this._addLamp(x + 2.28, z + 2.18);
      if ((plot.plot_number + plot.col) % 2 === 0 && !plot.is_cafe) {
        this._addTree(x - 2.2, z + 2.0, 0.9);
      }

      if (plot.is_cafe) {
        this._buildBigTexturedCafe(plot, x, z, winTex);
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

  _buildBigTexturedCafe(plot, x, z, winTex) {
    // Big textured 1.5-story SIHU Cafe with terracotta brick, timber fascia, stone patio & 4 umbrella tables
    const grp = new THREE.Group();
    const patioMat = new THREE.MeshStandardMaterial({
      map: makeBrickTexture('#D6D3D1', '#A8A29E', '#78716C', 6, 6),
      roughness: 0.76
    });
    const brickWallMat = new THREE.MeshStandardMaterial({
      map: makeBrickTexture('#9E4728', '#80361D', '#57534E', 6, 4),
      roughness: 0.84
    });
    const timberMat = new THREE.MeshStandardMaterial({
      map: makeConcreteTexture('#5C3A21', 3, 2),
      roughness: 0.72
    });
    const awningMat = new THREE.MeshStandardMaterial({
      map: makeBrickTexture('#15803D', '#166534', '#DCFCE7', 4, 2),
      roughness: 0.55
    });

    const patio = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.16, 4.55), patioMat);
    patio.position.y = 0.08;
    patio.receiveShadow = true;
    grp.add(patio);

    // Big cafe main body
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.45, 2.25, 2.25), brickWallMat);
    body.position.set(-0.35, 1.22, -0.75);
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    // Heavy timber roof slab + parapet
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 2.6), timberMat);
    roof.position.set(-0.35, 2.46, -0.72);
    roof.castShadow = true;
    grp.add(roof);

    // Large glowing cafe windows (front & right side)
    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 1.35), new THREE.MeshBasicMaterial({ map: winTex }));
    frontWin.position.set(-0.35, 1.22, 0.39);
    grp.add(frontWin);

    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.25), new THREE.MeshBasicMaterial({ map: winTex }));
    sideWin.rotation.y = Math.PI / 2;
    sideWin.position.set(1.39, 1.22, -0.75);
    grp.add(sideWin);

    // Wide striped green awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 0.78), awningMat);
    awning.position.set(-0.35, 1.92, 0.74);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    grp.add(awning);

    // Rooftop "SIHU Cafe" signboard
    const signTex = makeSignTexture(['SIHU Cafe'], '#4A321F', '#FFFFFF');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.78, 0.18),
      [timberMat, timberMat, timberMat, timberMat, new THREE.MeshBasicMaterial({ map: signTex }), timberMat]
    );
    signBoard.position.set(-0.35, 2.94, 0.22);
    signBoard.castShadow = true;
    grp.add(signBoard);

    // 4 outdoor wooden dining tables with umbrellas
    const umbColors = ['#B91C1C', '#D97706', '#15803D', '#1D4ED8'];
    [
      [-1.55, 1.25],
      [-0.45, 1.25],
      [0.65, 1.25],
      [1.7, 0.55]
    ].forEach(([ux, uz], idx) => {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), timberMat);
      table.position.set(ux, 0.48, uz);
      grp.add(table);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6), timberMat);
      pole.position.set(ux, 0.74, uz);
      grp.add(pole);
      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(0.48, 0.26, 10),
        new THREE.MeshStandardMaterial({ color: umbColors[idx], roughness: 0.55 })
      );
      umb.position.set(ux, 1.38, uz);
      umb.castShadow = true;
      grp.add(umb);
    });

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);

    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x - 0.35, 3.6, z)
    });
  }

  _buildStudioBuilding(plot, x, z, winTex, wallHex) {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      map: makeConcreteTexture(wallHex, 3, 2),
      roughness: 0.76
    });
    const winMat = new THREE.MeshBasicMaterial({ map: winTex });
    const roofSlateMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.55 });
    const darkSignMat = new THREE.MeshStandardMaterial({ color: '#1E2229', roughness: 0.4 });
    const acMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.35, metalness: 0.6 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.55, 2.55, 3.15), wallMat);
    body.position.y = 1.35;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.68), winMat);
    frontWin.position.set(0, 1.4, 1.59);
    grp.add(frontWin);

    const rightWin = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.58), winMat);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(1.79, 1.4, 0);
    grp.add(rightWin);

    const leftWin = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.58), winMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-1.79, 1.4, 0);
    grp.add(leftWin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.28, 3.5), roofSlateMat);
    roof.position.y = 2.74;
    roof.castShadow = true;
    grp.add(roof);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.7), acMat);
    ac.position.set(0.85, 3.04, -0.7);
    grp.add(ac);

    const signTex = makeSignTexture([plot.rooftop_label || plot.brand_name], '#1E2229', '#FFFFFF');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.85, 0.18),
      [
        darkSignMat, darkSignMat, darkSignMat, darkSignMat,
        new THREE.MeshBasicMaterial({ map: signTex }),
        darkSignMat
      ]
    );
    signBoard.position.set(0, 3.3, 1.38);
    signBoard.castShadow = true;
    grp.add(signBoard);

    grp.position.set(x, 0.08, z);
    this.scene.add(grp);

    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x, 3.9, z + 0.4)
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

    const tex = makeSignTexture(['Your Brand', 'Here'], '#F5F0E6', '#0F172A');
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

    const archTex = makeSignTexture(['Startupz City'], '#ECE8DF', '#0F172A');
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
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.2, metalness: 0.32 });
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

    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.95), new THREE.MeshStandardMaterial({ color: '#CBD5E1' }));
    ac.position.set(0, 1.75, -0.4);
    grp.add(ac);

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
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.18, metalness: 0.4 });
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

  _buildTraffic() {
    const specs = [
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
