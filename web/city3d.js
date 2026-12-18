import * as THREE from './vendor/three.module.min.js';

function makeSignTexture(lines, bgColor = '#111827', textColor = '#FFFFFF', accentTop = null) {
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
  ctx.fillStyle = '#1E242B';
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
      grad.addColorStop(1, '#F59E0B');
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

    this.plotSpacingX = 7.4;
    this.plotSpacingZ = 7.2;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#DCEEFB', 46, 110);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.plotPickMeshes = [];
    this.activeAnchors = [];
    this.cars = [];
    this.pedestrians = [];
    this.clouds = [];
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
    // Sky dome gradient
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#CFE8FC');
    grad.addColorStop(0.65, '#EAF4FC');
    grad.addColorStop(1, '#DCEEFB');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = skyTex;

    const hemi = new THREE.HemisphereLight('#F0F8FF', '#5AC85A', 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFFBEB', 1.35);
    sun.position.set(22, 34, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 95;
    sun.shadow.camera.left = -35;
    sun.shadow.camera.right = 35;
    sun.shadow.camera.top = 35;
    sun.shadow.camera.bottom = -35;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  _buildWorld() {
    // Grass ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshLambertMaterial({ color: '#5AC85A' })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this._buildHorizonSkyline();
    this._buildClouds();
    this._buildRoadsAndMarkings();
    this._buildPlots();
    this._buildArchway();
    this._buildTrafficAndPedestrians();
  }

  _buildHorizonSkyline() {
    const mat = new THREE.MeshLambertMaterial({ color: '#C6D9E8' });
    for (let i = -14; i <= 14; i++) {
      const h = 6 + ((Math.abs(i * 17) % 11) * 1.1);
      const w = 2.4 + (Math.abs(i * 7) % 3) * 0.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
      box.position.set(i * 4.5, h / 2 - 0.1, -38 - (Math.abs(i * 5) % 6));
      this.scene.add(box);
    }
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });
    const positions = [
      [-18, 17, -28],
      [-5, 19, -32],
      [9, 16.5, -26],
      [21, 18.5, -30]
    ];
    for (const [cx, cy, cz] of positions) {
      const grp = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.2, 0.9, 1.3],
        [-1.4, -0.2, 0.2, 1.4, 0.7, 1.1],
        [1.5, -0.15, -0.1, 1.5, 0.75, 1.1]
      ];
      for (const [px, py, pz, sx, sy, sz] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cloudMat);
        m.scale.set(sx, sy, sz);
        m.position.set(px, py, pz);
        grp.add(m);
      }
      grp.position.set(cx, cy, cz);
      this.scene.add(grp);
      this.clouds.push(grp);
    }
  }

  _buildRoadsAndMarkings() {
    const cols = this.cityData.grid_cols || 6;
    const rows = this.cityData.grid_rows || 4;
    const roadMat = new THREE.MeshLambertMaterial({ color: '#1E242B' });
    const dashMat = new THREE.MeshBasicMaterial({ color: '#F8FAFC' });
    const roadW = 2.5;

    // Vertical roads between columns + main boulevard down center
    for (let c = 0; c <= cols; c++) {
      const x = (c - cols / 2) * this.plotSpacingX;
      const len = rows * this.plotSpacingZ + 32;
      const road = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.06, len), roadMat);
      road.position.set(x, 0.03, 4);
      road.receiveShadow = true;
      this.scene.add(road);

      for (let z = -len / 2 + 2; z < len / 2 + 4; z += 2.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 1.0), dashMat);
        dash.position.set(x, 0.035, z);
        this.scene.add(dash);
      }
    }

    // Horizontal roads between rows
    const spanW = cols * this.plotSpacingX + 18;
    for (let r = 0; r <= rows; r++) {
      const z = (r - rows / 2) * this.plotSpacingZ;
      const road = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.06, roadW), roadMat);
      road.position.set(0, 0.03, z);
      road.receiveShadow = true;
      this.scene.add(road);

      for (let x = -spanW / 2 + 2; x < spanW / 2 - 2; x += 2.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.14), dashMat);
        dash.position.set(x, 0.035, z);
        this.scene.add(dash);
      }
    }
  }

  _addTree(x, z, scale = 1) {
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * scale, 0.15 * scale, 0.65 * scale, 8),
      new THREE.MeshLambertMaterial({ color: '#78350F' })
    );
    trunk.position.y = 0.32 * scale;
    trunk.castShadow = true;
    grp.add(trunk);

    const crown1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.56 * scale, 12, 10),
      new THREE.MeshLambertMaterial({ color: '#3FA34D' })
    );
    crown1.position.y = 0.85 * scale;
    crown1.castShadow = true;
    grp.add(crown1);

    const crown2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.4 * scale, 10, 8),
      new THREE.MeshLambertMaterial({ color: '#5AC85A' })
    );
    crown2.position.set(0.18 * scale, 1.12 * scale, 0.1 * scale);
    grp.add(crown2);

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);
  }

  _addLamp(x, z) {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 1.5, 8),
      new THREE.MeshLambertMaterial({ color: '#1E242B' })
    );
    pole.position.y = 0.75;
    grp.add(pole);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#FEF9C3' })
    );
    bulb.position.y = 1.54;
    grp.add(bulb);

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);
  }

  _buildPlots() {
    const sidewalkMat = new THREE.MeshLambertMaterial({ color: '#CBD5E1' });
    const grassPadMat = new THREE.MeshLambertMaterial({ color: '#4BB84B' });
    const winTex = makeWindowTexture();

    for (const plot of this.cityData.plots) {
      const { x, z } = this._gridToWorld(plot.col, plot.row);

      // Raised sidewalk pad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.12, 4.5), sidewalkMat);
      pad.position.set(x, 0.06, z);
      pad.receiveShadow = true;
      this.scene.add(pad);

      // Inner green lawn
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 4.0), grassPadMat);
      lawn.position.set(x, 0.07, z);
      lawn.receiveShadow = true;
      this.scene.add(lawn);

      // Corner streetlamp & tree
      if ((plot.plot_number + plot.col) % 2 === 0) {
        this._addTree(x - 2.0, z + 1.8, 0.92);
      } else {
        this._addLamp(x + 2.05, z + 1.9);
      }

      if (plot.is_cafe) {
        this._buildCafeLot(plot, x, z);
      } else if (plot.occupied) {
        this._buildStudioBuilding(plot, x, z, winTex);
        this.hqFocusPos.set(x, 1.8, z);
      } else if (plot.signboard) {
        this._buildWoodenSignboard(x, z);
        if (plot.plot_number === 9 || plot.plot_number === 15) {
          this.signboardFocusPos.set(x, 0.85, z);
        }
      }

      // Invisible pick hitbox for web raycasting
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.7, plot.occupied ? 3.8 : 1.4, 4.5),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(x, plot.occupied ? 1.9 : 0.7, z);
      hitMesh.userData.plot = plot;
      this.scene.add(hitMesh);
      this.plotPickMeshes.push(hitMesh);
    }
  }

  _buildStudioBuilding(plot, x, z, winTex) {
    const grp = new THREE.Group();
    const creamMat = new THREE.MeshLambertMaterial({ color: '#F4F1EA' });
    const winMat = new THREE.MeshBasicMaterial({ map: winTex });
    const fasciaColor = plot.roof_color || '#0F172A';
    const fasciaMat = new THREE.MeshLambertMaterial({ color: fasciaColor });
    const accentMat = new THREE.MeshLambertMaterial({ color: plot.accent_color || '#22C55E' });

    // Main 2-story body
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.35, 3.0), creamMat);
    body.position.y = 1.24;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    // Front & side golden grid windows
    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.65), winMat);
    frontWin.position.set(0, 1.32, 1.51);
    grp.add(frontWin);

    const rightWin = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.55), winMat);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(1.71, 1.32, 0);
    grp.add(rightWin);

    const leftWin = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.55), winMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-1.71, 1.32, 0);
    grp.add(leftWin);

    // Roof fascia slab
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.28, 3.3), fasciaMat);
    roof.position.y = 2.55;
    roof.castShadow = true;
    grp.add(roof);

    // Front entrance awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.65), accentMat);
    awning.position.set(0, 0.68, 1.72);
    grp.add(awning);

    // Rooftop 3D Brand Signboard
    const signTex = makeSignTexture([plot.rooftop_label || plot.brand_name], '#111827', '#FFFFFF', '#22C55E');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.85, 0.18),
      [
        fasciaMat, fasciaMat, fasciaMat, fasciaMat,
        new THREE.MeshBasicMaterial({ map: signTex }),
        fasciaMat
      ]
    );
    signBoard.position.set(0, 3.12, 1.25);
    signBoard.castShadow = true;
    grp.add(signBoard);

    grp.position.set(x, 0.08, z);
    this.scene.add(grp);

    // Anchor for floating green-pin white callout card
    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x, 3.7, z + 0.4)
    });
  }

  _buildWoodenSignboard(x, z) {
    const grp = new THREE.Group();
    const postMat = new THREE.MeshLambertMaterial({ color: '#78350F' });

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
        new THREE.MeshLambertMaterial({ color: '#E2DDD3' }),
        new THREE.MeshLambertMaterial({ color: '#E2DDD3' }),
        new THREE.MeshLambertMaterial({ color: '#E2DDD3' }),
        new THREE.MeshLambertMaterial({ color: '#E2DDD3' }),
        new THREE.MeshBasicMaterial({ map: tex }),
        new THREE.MeshLambertMaterial({ color: '#E2DDD3' })
      ]
    );
    board.position.set(0, 1.02, 0.08);
    board.castShadow = true;
    grp.add(board);

    grp.position.set(x, 0.14, z + 0.35);
    this.scene.add(grp);
  }

  _buildArchway() {
    // White concrete Startupz City entrance archway spanning the central boulevard (x = 0, z = 16.2)
    const grp = new THREE.Group();
    const pillarMat = new THREE.MeshLambertMaterial({ color: '#ECE8DF' });
    const greenMat = new THREE.MeshLambertMaterial({ color: '#22C55E' });

    const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.7), pillarMat);
    leftP.position.set(-2.3, 1.6, 0);
    leftP.castShadow = true;
    grp.add(leftP);

    const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.7), pillarMat);
    rightP.position.set(2.3, 1.6, 0);
    rightP.castShadow = true;
    grp.add(rightP);

    const topCapL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.95), greenMat);
    topCapL.position.set(-2.3, 3.25, 0);
    grp.add(topCapL);

    const topCapR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.95), greenMat);
    topCapR.position.set(2.3, 3.25, 0);
    grp.add(topCapR);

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

    grp.position.set(0, 0, 16.2);
    this.scene.add(grp);
  }

  _buildCafeLot(plot, x, z) {
    const grp = new THREE.Group();
    const stoneMat = new THREE.MeshLambertMaterial({ color: '#E2E8F0' });
    const terracottaMat = new THREE.MeshLambertMaterial({ color: '#C2410C' });
    const timberMat = new THREE.MeshLambertMaterial({ color: '#78350F' });
    const awningMat = new THREE.MeshLambertMaterial({ color: '#15803D' });

    // Paved stone patio courtyard on Plot #08
    const patio = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.15, 4.0), stoneMat);
    patio.position.y = 0.08;
    patio.receiveShadow = true;
    grp.add(patio);

    // Pedestrian entrance walkway connecting to Plot #08 sidewalk
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.6), stoneMat);
    walkway.position.set(0, 0.085, 2.05);
    grp.add(walkway);

    // 1.5-story artisanal terracotta & timber cafe building
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.75, 1.75), terracottaMat);
    body.position.set(-0.55, 0.96, -0.82);
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    // Timber fascia & stepped roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.22, 2.05), timberMat);
    roof.position.set(-0.55, 1.92, -0.78);
    roof.castShadow = true;
    grp.add(roof);

    // Large glowing glass windows
    const glassMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.05), glassMat);
    frontGlass.position.set(-0.55, 0.98, 0.07);
    grp.add(frontGlass);

    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.95), glassMat);
    sideGlass.rotation.y = Math.PI / 2;
    sideGlass.position.set(0.78, 0.98, -0.82);
    grp.add(sideGlass);

    // Outdoor shaded awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 0.65), awningMat);
    awning.position.set(-0.55, 1.48, 0.36);
    awning.rotation.x = 0.2;
    grp.add(awning);

    // Small 3D coffee-cup roof emblem + rooftop signboard "SIHU Cafe"
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.32, 10),
      new THREE.MeshLambertMaterial({ color: '#FFFFFF' })
    );
    cup.position.set(-1.55, 2.2, -0.78);
    grp.add(cup);

    const signTex = makeSignTexture(['SIHU Cafe'], '#78350F', '#FFFFFF', '#22C55E');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.16),
      [timberMat, timberMat, timberMat, timberMat, new THREE.MeshBasicMaterial({ map: signTex }), timberMat]
    );
    signBoard.position.set(-0.35, 2.34, 0.08);
    signBoard.castShadow = true;
    grp.add(signBoard);

    // 4 outdoor wooden dining tables with umbrellas
    const umbrellaColors = ['#EF4444', '#F59E0B', '#22C55E', '#3B82F6'];
    const tableSpots = [
      [-1.35, 0.85],
      [-0.25, 0.85],
      [0.85, 0.85],
      [1.35, -0.15]
    ];
    tableSpots.forEach(([tx, tz], idx) => {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10), timberMat);
      table.position.set(tx, 0.45, tz);
      grp.add(table);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), timberMat);
      pole.position.set(tx, 0.68, tz);
      grp.add(pole);

      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.24, 8),
        new THREE.MeshLambertMaterial({ color: umbrellaColors[idx % umbrellaColors.length] })
      );
      umb.position.set(tx, 1.24, tz);
      umb.castShadow = true;
      grp.add(umb);
    });

    // Potted plants
    const potMat = new THREE.MeshLambertMaterial({ color: '#9A3412' });
    const leafMat = new THREE.MeshLambertMaterial({ color: '#22C55E' });
    for (const [px, pz] of [[-1.85, 1.65], [1.65, 1.65], [1.65, -1.65]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.22, 8), potMat);
      pot.position.set(px, 0.24, pz);
      grp.add(pot);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), leafMat);
      leaf.position.set(px, 0.45, pz);
      grp.add(leaf);
    }

    // Bike/scooter parking rack
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.18, 0.18),
      new THREE.MeshLambertMaterial({ color: '#475569' })
    );
    rack.position.set(1.35, 0.24, -1.35);
    grp.add(rack);
    const scooter = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.34, 0.55),
      new THREE.MeshLambertMaterial({ color: '#F59E0B' })
    );
    scooter.position.set(1.35, 0.34, -1.35);
    grp.add(scooter);

    // Warm string lights strung between wooden posts
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (const px of [-1.8, 1.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.65, 8), timberMat);
      post.position.set(px, 0.95, 1.55);
      grp.add(post);
    }
    for (let i = 0; i <= 6; i++) {
      const f = i / 6;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bulbMat);
      bulb.position.set(-1.8 + f * 3.4, 1.74 - Math.sin(f * Math.PI) * 0.2, 1.55);
      grp.add(bulb);
    }

    grp.position.set(x, 0.06, z);
    this.scene.add(grp);

    this.activeAnchors.push({
      plot,
      worldPos: new THREE.Vector3(x - 0.35, 3.0, z)
    });
  }

  _buildTrafficAndPedestrians() {
    const carColors = ['#EF4444', '#2563EB', '#F59E0B', '#F8FAFC'];
    const lanes = [
      { axis: 'z', fixed: 0, dir: 1, min: -16, max: 20, speed: 3.4, offset: 0.55 },
      { axis: 'z', fixed: 0, dir: -1, min: -16, max: 20, speed: 3.1, offset: -0.55 },
      { axis: 'x', fixed: 0, dir: 1, min: -22, max: 22, speed: 3.6, offset: 0.55 },
      { axis: 'x', fixed: -7.2, dir: -1, min: -22, max: 22, speed: 2.9, offset: -0.55 }
    ];

    lanes.forEach((lane, idx) => {
      for (let k = 0; k < 2; k++) {
        const car = new THREE.Group();
        const col = carColors[(idx + k) % carColors.length];
        const chassis = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.28, 1.15),
          new THREE.MeshLambertMaterial({ color: col })
        );
        chassis.position.y = 0.2;
        chassis.castShadow = true;
        car.add(chassis);

        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(0.54, 0.24, 0.62),
          new THREE.MeshLambertMaterial({ color: '#E2E8F0' })
        );
        cabin.position.set(0, 0.44, -0.05);
        car.add(cabin);

        if (lane.axis === 'x') car.rotation.y = Math.PI / 2;
        this.scene.add(car);
        this.cars.push({ mesh: car, lane, phase: k * 0.5 });
      }
    });

    // Tiny capsule pedestrians along central sidewalks
    const pedColors = ['#EF4444', '#2563EB', '#10B981', '#F59E0B'];
    for (let i = 0; i < 6; i++) {
      const ped = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.09, 0.22, 4, 8),
        new THREE.MeshLambertMaterial({ color: pedColors[i % pedColors.length] })
      );
      body.position.y = 0.22;
      ped.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshLambertMaterial({ color: '#FDBA74' })
      );
      head.position.y = 0.45;
      ped.add(head);
      this.scene.add(ped);
      this.pedestrians.push({
        mesh: ped,
        x: i % 2 === 0 ? -1.45 : 1.45,
        startZ: -10 + i * 3.5,
        dir: i % 2 === 0 ? 1 : -1
      });
    }
  }

  update(timeSec) {
    // Update cars deterministically for both live web and 60fps video render
    for (const c of this.cars) {
      const span = c.lane.max - c.lane.min;
      const frac = ((timeSec * c.lane.speed) / span + c.phase) % 1;
      const pos = c.lane.dir > 0 ? c.lane.min + frac * span : c.lane.max - frac * span;
      if (c.lane.axis === 'z') {
        c.mesh.position.set(c.lane.fixed + c.lane.offset, 0.04, pos);
        c.mesh.rotation.y = c.lane.dir > 0 ? 0 : Math.PI;
      } else {
        c.mesh.position.set(pos, 0.04, c.lane.fixed + c.lane.offset);
        c.mesh.rotation.y = c.lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
    }

    for (const p of this.pedestrians) {
      const z = ((p.startZ + timeSec * 0.7 * p.dir + 14) % 28) - 14;
      p.mesh.position.set(p.x, 0.12 + Math.abs(Math.sin(timeSec * 6 + p.startZ)) * 0.03, z);
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += Math.sin(timeSec * 0.15 + i) * 0.002;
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
