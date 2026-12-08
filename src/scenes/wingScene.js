import * as THREE from 'three';
import { evaluateWingAerodynamics } from '../solvers/aeroWingSolver.js';

// ============================================================================
// Estúdio CFD Moderno 3D (Digital Twin Aeroespacial — estilo Airbus / F1):
// - Fuselagem de Jato Moderno + Nacela Turbofan com Fan Giratório
// - Asa Paramétrica CST de Alta Resolução c/ Isobaras de Pressão + Zonas de Stall/Choque
// - Folha de Laser PIV (Scanner Óptico de Perfil 2D em Tempo Real)
// - Vetores 3D Dinâmicos de Força: ↑ Sustentação (L) vs → Arrasto (D)
// - 36 Fitas Volumétricas de Escoamento Coloridas por Velocidade/Turbulência!
// ============================================================================

function makeModernBadge(title, sub, accent = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 116;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(5, 11, 24, 0.88)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 100, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 49);

  if (sub) {
    ctx.fillStyle = accent;
    ctx.font = '600 18.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(sub, 256, 83);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(2.55, 0.58, 1);
  sp.renderOrder = 25;
  return sp;
}

// Indicador dinâmico 3D sobre a asa mostrando ganho/perda instantânea de L/D!
function createDynamicAeroStatusSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.45, 0.55, 1);
  sprite.renderOrder = 30;

  let lastKey = '';
  function updateBadge(ld, deltaLD, tipStall, shock) {
    let statusTxt = 'FLUXO EM REFINAMENTO';
    let color = '#38bdf8';
    if (tipStall > 0.35) {
      statusTxt = '⚠️ STALL DE PONTA (-Sustentação!)';
      color = '#f43f5e';
    } else if (shock > 0.72 && deltaLD < -0.05) {
      statusTxt = '📉 ONDA DE CHOQUE (+Arrasto!)';
      color = '#fb923c';
    } else if (deltaLD < -0.08) {
      statusTxt = '📉 ONDULAÇÃO CST (Perda Local)';
      color = '#f59e0b';
    } else if (ld >= 27.5) {
      statusTxt = '✨ FLUXO SUPERCRÍTICO LAMINAR';
      color = '#10b981';
    } else if (deltaLD > 0.12) {
      statusTxt = '📈 GANHO AERODINÂMICO (Busca Local)';
      color = '#34d399';
    }

    const key = `${ld.toFixed(1)}|${statusTxt}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, 460, 104);
    ctx.fillStyle = 'rgba(5, 11, 24, 0.90)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(6, 6, 448, 92, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(statusTxt, 230, 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillText(`Eficiência L/D = ${ld.toFixed(1)}`, 230, 76);
    tex.needsUpdate = true;
  }

  return { sprite, updateBadge };
}

function bernstein3(i, x) {
  const omx = 1 - x;
  if (i === 0) return omx * omx * omx;
  if (i === 1) return 3 * x * omx * omx;
  if (i === 2) return 3 * x * x * omx;
  return x * x * x;
}

export function sampleWingSurfacePoint(genome, eta, sAround) {
  const sweepRad = (genome[0] * Math.PI) / 180;
  const wingletH = genome[1];
  const washoutRad = (genome[2] * Math.PI) / 180;
  const taper = genome[3];

  const spanLength = 6.75;
  const rootChord = 3.35;

  let zSpan = -2.95 + eta * spanLength;
  let yBase = -0.32 + eta * 0.34;

  // Curvatura orgânica blended Sharklet (estilo Airbus A350 XWB!)
  let cantAngle = 0;
  if (eta > 0.82 && wingletH > 0.02) {
    const uTip = (eta - 0.82) / 0.18;
    yBase += wingletH * Math.pow(uTip, 1.9) * 1.18;
    zSpan -= wingletH * Math.pow(uTip, 2.2) * 0.22;
    cantAngle = Math.min(1.18, wingletH * uTip * 0.84);
  }

  // Yehudi break suave na raiz + afilamento na ponta
  const rootBreak = eta < 0.28 ? (0.28 - eta) * 0.38 : 0;
  const chord =
    (rootChord * (1 - eta * (1 - taper)) + rootBreak) *
    (eta > 0.88 ? 1 - (eta - 0.88) * 2.1 : 1.0);

  const xLeadingEdge = -1.85 + eta * spanLength * Math.tan(sweepRad) * 0.58;

  const isUpper = sAround <= 0.5;
  const u = isUpper ? 1 - sAround * 2 : (sAround - 0.5) * 2;
  const xc = 0.5 * (1 - Math.cos(u * Math.PI));

  const classFn = Math.sqrt(Math.max(0, xc)) * (1 - xc);
  let shapeThick = 0;
  let shapeCamb = 0;
  for (let k = 0; k < 4; k++) {
    const b = bernstein3(k, xc);
    shapeCamb += genome[4 + k] * b;
    shapeThick += genome[8 + k] * b;
  }

  const yc = classFn * shapeCamb * 2.25;
  const yt = classFn * shapeThick * 2.15 + 0.0035 * (1 - xc);

  const localX = (xc - 0.32) * chord;
  const localY = (isUpper ? yc + yt : yc - yt) * chord;

  const twist = washoutRad * eta;
  const ct = Math.cos(twist);
  const st = Math.sin(twist);
  const rx = localX * ct - localY * st;
  const ry = localX * st + localY * ct;

  const cc = Math.cos(cantAngle);
  const sc = Math.sin(cantAngle);
  const finalY = yBase + ry * cc;
  const finalZ = zSpan - ry * sc;
  const finalX = xLeadingEdge + rx + chord * 0.32;

  return { x: finalX, y: finalY, z: finalZ, xc, isUpper, yt, yc };
}

function buildModernJetFuselage() {
  const group = new THREE.Group();

  // Perfil aerodinâmico da fuselagem (nariz ogival moderno + seção cilíndrica + cone de cauda)
  const lathePts = [];
  for (let i = 0; i <= 32; i++) {
    const u = i / 32; // 0 (nariz em x = -6.5) -> 1 (cauda em x = +6.5)
    const x = -6.6 + u * 13.4;
    let r = 1.18;
    if (u < 0.26) {
      const t = u / 0.26;
      r = 1.18 * Math.pow(Math.sin((t * Math.PI) / 2), 0.72);
    } else if (u > 0.76) {
      const t = (1 - u) / 0.24;
      r = 0.45 + 0.73 * Math.sin((t * Math.PI) / 2);
    }
    lathePts.push(new THREE.Vector2(Math.max(0.02, r), x));
  }

  const fuseGeo = new THREE.LatheGeometry(lathePts, 32);
  fuseGeo.rotateZ(-Math.PI / 2);

  const fuseMat = new THREE.MeshStandardMaterial({
    color: 0x131e32,
    roughness: 0.28,
    metalness: 0.65,
  });
  const fuseMesh = new THREE.Mesh(fuseGeo, fuseMat);
  fuseMesh.position.set(0.2, -0.32, -3.85);
  group.add(fuseMesh);

  // Carenagem aerodinâmica da raiz da asa (Wing-to-Body Fairing)
  const fairing = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0x1a2842, roughness: 0.32, metalness: 0.55 })
  );
  fairing.scale.set(2.55, 0.58, 0.85);
  fairing.position.set(-0.15, -0.46, -2.95);
  group.add(fairing);

  // Linha luminosa tecnológica azul-ciano ao longo das janelas da cabine!
  const windowLinePts = [];
  for (let i = 0; i <= 20; i++) {
    const x = -4.2 + (i / 20) * 8.6;
    windowLinePts.push(new THREE.Vector3(x, 0.12, -2.72));
  }
  const winLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(windowLinePts),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
  );
  group.add(winLine);

  // Para-brisa iluminado do Cockpit
  const cockpitGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.45 })
  );
  cockpitGlow.scale.set(1.5, 0.55, 0.95);
  cockpitGlow.position.set(-4.85, 0.18, -3.55);
  group.add(cockpitGlow);

  return group;
}

function buildTurbofanPod() {
  const pod = new THREE.Group();

  // Carenagem externa da Nacela Turbofan High-Bypass
  const cowlPts = [
    new THREE.Vector2(0.42, -0.65),
    new THREE.Vector2(0.50, -0.35),
    new THREE.Vector2(0.52, 0.15),
    new THREE.Vector2(0.44, 0.68),
    new THREE.Vector2(0.38, 0.68),
    new THREE.Vector2(0.40, -0.62),
    new THREE.Vector2(0.42, -0.65),
  ];
  const cowlGeo = new THREE.LatheGeometry(cowlPts, 28);
  cowlGeo.rotateZ(-Math.PI / 2);

  const cowl = new THREE.Mesh(
    cowlGeo,
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.24 })
  );
  pod.add(cowl);

  // Anel prateado/ciano do lábio de admissão (Inlet Lip)
  const lipRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.43, 0.035, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.35, metalness: 0.8 })
  );
  lipRing.rotation.y = Math.PI / 2;
  lipRing.position.x = -0.64;
  pod.add(lipRing);

  // Rotor Fan Frontal Giratório!
  const fanGroup = new THREE.Group();
  fanGroup.position.x = -0.45;
  const spinner = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.32, 16),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })
  );
  spinner.rotation.z = Math.PI / 2;
  spinner.position.x = -0.08;
  fanGroup.add(spinner);

  for (let b = 0; b < 12; b++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.38, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 })
    );
    blade.rotation.x = (b / 12) * Math.PI * 2;
    blade.rotation.y = 0.35;
    fanGroup.add(blade);
  }
  pod.add(fanGroup);

  // Pilone aerodinâmico ligando o motor à asa
  const pylon = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.42, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
  );
  pylon.position.set(0.08, 0.48, 0);
  pylon.rotation.z = -0.18;
  pod.add(pylon);

  pod.userData = { fanGroup };
  return pod;
}

// Vetor 3D Dinâmico (Haste + Ponta Cônica) para mostrar ↑ Sustentação e → Arrasto!
function createForceVector3D(colorHex) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 12), mat);
  shaft.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.30, 14), mat);
  head.position.y = 1.12;
  grp.add(shaft, head);
  grp.userData = { shaft, head, mat };
  return grp;
}

function setForceVectorLength(vecGrp, length) {
  const L = Math.max(0.18, length);
  vecGrp.userData.shaft.scale.y = L;
  vecGrp.userData.shaft.position.y = L * 0.5;
  vecGrp.userData.head.position.y = L + 0.14;
}

function buildParametricWingMesh({ wireframe = false, ghostColor = 0xf97316 } = {}) {
  const N_SPAN = 54;
  const N_CHORD = 50;
  const vertsCount = (N_SPAN + 1) * (N_CHORD + 1);

  const positions = new Float32Array(vertsCount * 3);
  const colors = new Float32Array(vertsCount * 3);
  const indices = [];

  for (let i = 0; i < N_SPAN; i++) {
    for (let j = 0; j < N_CHORD; j++) {
      const a = i * (N_CHORD + 1) + j;
      const b = (i + 1) * (N_CHORD + 1) + j;
      const c = (i + 1) * (N_CHORD + 1) + (j + 1);
      const d = i * (N_CHORD + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = wireframe
    ? new THREE.MeshBasicMaterial({
        color: ghostColor,
        wireframe: true,
        transparent: true,
        opacity: 0.30,
      })
    : new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.30,
        clearcoat: 0.65,
        clearcoatRoughness: 0.18,
        side: THREE.DoubleSide,
      });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = { N_SPAN, N_CHORD };
  return mesh;
}

function updateWingMeshGeometry(mesh, genome, aeroStats, isGhost = false) {
  const { N_SPAN, N_CHORD } = mesh.userData;
  const posArr = mesh.geometry.attributes.position.array;
  const colArr = mesh.geometry.attributes.color.array;

  const shockLvl = aeroStats?.shockLevel ?? 0.5;
  const tipStallLvl = aeroStats?.tipStallLevel ?? 0.0;
  const roughLvl = Math.min(1, (aeroStats?.roughness ?? 0) * 1.4);

  let ptr = 0;
  for (let i = 0; i <= N_SPAN; i++) {
    const eta = i / N_SPAN;
    for (let j = 0; j <= N_CHORD; j++) {
      const s = j / N_CHORD;
      const pt = sampleWingSurfacePoint(genome, eta, s);
      posArr[ptr * 3] = pt.x;
      posArr[ptr * 3 + 1] = pt.y;
      posArr[ptr * 3 + 2] = pt.z;

      if (!isGhost) {
        // Mapa CFD Moderno com Isobaras Sutilmente Estilizadas:
        let r = 0.12, g = 0.25, b = 0.42;
        if (pt.isUpper) {
          // Banda de Onda de Choque no meio da corda (xc ~ 0.42..0.68) quando asa é reta/grossa!
          const inShockBand = Math.exp(-Math.pow((pt.xc - 0.52) / 0.18, 2));
          // Zona de Stall de Ponta nos 35% externos da asa quando falta washout negativo!
          const inTipStall = eta > 0.58 ? Math.pow((eta - 0.58) / 0.42, 1.3) * (0.4 + 0.6 * pt.xc) : 0;

          const dangerHeat = Math.min(
            1.0,
            shockLvl * inShockBand * 0.95 + tipStallLvl * inTipStall * 1.35 + roughLvl * inShockBand * 0.45
          );

          // Linhas de isobaras sutis estilo software CFD Ansys/Fluent!
          const isobar = 0.94 + 0.06 * Math.sin(pt.xc * 28.0 + eta * 6.0);

          if (dangerHeat > 0.35) {
            const t = Math.min(1, (dangerHeat - 0.35) / 0.65);
            // Laranja quente -> Vermelho Carmesim nas zonas de separação/stall!
            r = (0.95 * t + 0.18 * (1 - t)) * isobar;
            g = (0.16 * t + 0.68 * (1 - t)) * isobar;
            b = (0.28 * t + 0.88 * (1 - t)) * isobar;
          } else {
            // Fluxo Laminar Saudável: Bordo de ataque Safira -> Ciano Elétrico -> Bordo de fuga Esmeralda!
            const suctionArch = Math.sin(pt.xc * Math.PI);
            r = (0.04 + dangerHeat * 0.45) * isobar;
            g = (0.48 + suctionArch * 0.42) * isobar;
            b = (0.94 - pt.xc * 0.32 * (1 - shockLvl)) * isobar;
          }
        } else {
          // Intradorso titânio escuro aeroespacial
          r = 0.10;
          g = 0.18;
          b = 0.30;
        }

        colArr[ptr * 3] = r;
        colArr[ptr * 3 + 1] = g;
        colArr[ptr * 3 + 2] = b;
      }
      ptr++;
    }
  }

  mesh.geometry.attributes.position.needsUpdate = true;
  if (!isGhost) {
    mesh.geometry.attributes.color.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}

export function createWingScene() {
  const root = new THREE.Group();

  // Iluminação de Estúdio Aeroespacial Moderno
  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x091122, 1.15);
  root.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
  keyLight.position.set(-4, 11, 8);
  root.add(keyLight);

  const rimCyan = new THREE.PointLight(0x38bdf8, 2.2, 24);
  rimCyan.position.set(3, 5, -4);
  root.add(rimCyan);

  const underLight = new THREE.PointLight(0x10b981, 0.9, 16);
  underLight.position.set(0, -3, 3);
  root.add(underLight);

  // Piso de Medição do Túnel de Vento + Anel de Bocal de Entrada (Inlet Nozzle)
  const floorGrid = new THREE.GridHelper(22, 22, 0x0ea5e9, 0x111e36);
  floorGrid.position.set(0.4, -2.35, 0.4);
  floorGrid.material.transparent = true;
  floorGrid.material.opacity = 0.35;
  root.add(floorGrid);

  for (const tx of [-6.2, 0.5, 7.2]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5.25, 5.36, 8),
      new THREE.MeshBasicMaterial({
        color: tx < -5 ? 0x0ea5e9 : 0x1e3a8a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: tx < -5 ? 0.50 : 0.26,
      })
    );
    ring.rotation.y = Math.PI / 2;
    ring.rotation.z = Math.PI / 8;
    ring.position.set(tx, 0.85, 0.3);
    root.add(ring);
  }

  // Fuselagem Moderna + Motor Turbofan sob a asa!
  const fuselage = buildModernJetFuselage();
  root.add(fuselage);

  const enginePod = buildTurbofanPod();
  root.add(enginePod);

  // Asa Principal Memética (Glossy Composite + CFD Pressure Heatmap)
  const memeticWing = buildParametricWingMesh({ wireframe: false });
  root.add(memeticWing);

  // Asa Fantasma do AG Puro (Arame laranja sutil)
  const pureGAWing = buildParametricWingMesh({ wireframe: true, ghostColor: 0xf97316 });
  root.add(pureGAWing);

  // Folha de Laser PIV (Scanner Óptico Vertical iluminando o corte 2D do aerofólio!)
  const pivPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 3.2),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    })
  );
  pivPlane.rotation.y = Math.PI / 2; // plano XY! Wait: PlaneGeometry está em XY (corta Z constante!), logo rotation.y = 0!
  pivPlane.rotation.set(0, 0, 0);
  root.add(pivPlane);

  const pivBorder = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-2.6, -1.6, 0),
      new THREE.Vector3(2.6, -1.6, 0),
      new THREE.Vector3(2.6, 1.6, 0),
      new THREE.Vector3(-2.6, 1.6, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.35 })
  );
  pivPlane.add(pivBorder);

  // Contorno brilhante do Aerofólio iluminado pelo Laser PIV!
  const PIV_PTS = 56;
  const laserSectionLine = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(Array.from({ length: PIV_PTS }, () => new THREE.Vector3())),
    new THREE.LineBasicMaterial({ color: 0x6ee7b7 })
  );
  root.add(laserSectionLine);

  // Vetores 3D Dinâmicos: ↑ Sustentação (Verde) e → Arrasto (Vermelho)
  const liftVector = createForceVector3D(0x10b981);
  root.add(liftVector);

  const dragVector = createForceVector3D(0xf43f5e);
  dragVector.rotation.z = -Math.PI / 2; // aponta para +X (sentido do arrasto a jusante!)
  root.add(dragVector);

  const aeroStatus = createDynamicAeroStatusSprite();
  root.add(aeroStatus.sprite);

  // 34 Fitas de Escoamento CFD com Cores por Vértice (mostram aceleração e turbulência ponto a ponto!)
  const NUM_STREAMLINES = 34;
  const STREAM_PTS = 56;
  const streamlines = [];

  for (let s = 0; s < NUM_STREAMLINES; s++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAM_PTS * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(STREAM_PTS * 3), 3));

    const isTipVortexLine = s >= NUM_STREAMLINES - 8;
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isTipVortexLine ? 0.90 : 0.72,
    });
    const ln = new THREE.Line(geo, mat);
    ln.userData = {
      eta: isTipVortexLine
        ? 0.94 + (s - (NUM_STREAMLINES - 8)) * 0.011
        : 0.06 + (s / (NUM_STREAMLINES - 8)) * 0.86,
      upper: s % 3 !== 2,
      layerOffset: (s % 2) * 0.11,
      isTipVortexLine,
      phase: s * 0.53,
    };
    root.add(ln);
    streamlines.push(ln);
  }

  // Partículas luminosas de alta velocidade (tracers PIV no túnel!)
  const NUM_PARTICLES = 220;
  const partPos = new Float32Array(NUM_PARTICLES * 3);
  const partSpeeds = new Float32Array(NUM_PARTICLES);
  for (let p = 0; p < NUM_PARTICLES; p++) {
    partPos[p * 3] = -6.8 + Math.random() * 14.5;
    partPos[p * 3 + 1] = -1.7 + Math.random() * 4.2;
    partPos[p * 3 + 2] = -2.6 + Math.random() * 7.2;
    partSpeeds[p] = 10.5 + Math.random() * 5.5;
  }
  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  const windParticles = new THREE.Points(
    partGeo,
    new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.06, transparent: true, opacity: 0.55 })
  );
  root.add(windParticles);

  const gaBadge = makeModernBadge('AG Puro: Asa Reta sem Winglet', 'Preso no Mínimo Local', '#f97316');
  gaBadge.scale.set(2.15, 0.50, 1);
  gaBadge.position.set(-0.9, -0.88, 2.35);
  root.add(gaBadge);

  function update(simHistory, genFloat = 0, viewMode = 'both', elapsed = 0) {
    if (!simHistory || simHistory.length === 0) return null;

    const maxIdx = simHistory.length - 1;
    const idx0 = Math.min(maxIdx, Math.max(0, Math.floor(genFloat)));
    const idx1 = Math.min(maxIdx, idx0 + 1);
    const frac = genFloat - idx0;

    const f0 = simHistory[idx0];
    const f1 = simHistory[idx1];

    // Interpola CONTINUAMENTE os 12 parâmetros geométricos a 60 FPS!
    const interpGenome = f0.bestMem.genome.map((v, k) => v + (f1.bestMem.genome[k] - v) * frac);
    const liveAero = evaluateWingAerodynamics(interpGenome);
    const prevGenIdx = Math.max(0, idx0 - 1);
    const liveDeltaLD = liveAero.liftToDrag - simHistory[prevGenIdx].bestMem.liftToDrag;

    const showMem = viewMode !== 'ga_only';
    const showGA = viewMode === 'both' || viewMode === 'ga_only';

    memeticWing.visible = showMem;
    pivPlane.visible = showMem;
    laserSectionLine.visible = showMem;
    liftVector.visible = showMem;
    dragVector.visible = showMem;
    aeroStatus.sprite.visible = showMem;
    pureGAWing.visible = showGA;
    gaBadge.visible = showGA;

    // Atualiza Asa Memética + Motor Turbofan acompanhando o enflecamento!
    const activeWingGenome = showMem ? interpGenome : f0.bestGA.genome;
    const activeAero = showMem ? liveAero : f0.bestGA;

    if (showMem) {
      updateWingMeshGeometry(memeticWing, interpGenome, liveAero, false);
    }
    if (showGA) {
      updateWingMeshGeometry(pureGAWing, f0.bestGA.genome, f0.bestGA, true);
    }

    // Posiciona Nacela Turbofan sob eta = 0.28 da asa ativa e gira o Fan!
    const mountPt = sampleWingSurfacePoint(activeWingGenome, 0.28, 0.62);
    enginePod.position.set(mountPt.x - 0.55, mountPt.y - 0.58, mountPt.z);
    enginePod.userData.fanGroup.rotation.x = elapsed * 22.0;

    // Atualiza Scanner Laser PIV deslizando suavemente entre eta = 0.45 e 0.68!
    const laserEta = 0.56 + Math.sin(elapsed * 0.75) * 0.10;
    const midChordLaser = sampleWingSurfacePoint(interpGenome, laserEta, 0.25);
    pivPlane.position.set(midChordLaser.x + 0.2, 0.15, midChordLaser.z);

    const laserArr = laserSectionLine.geometry.attributes.position.array;
    for (let k = 0; k < PIV_PTS; k++) {
      const sp = sampleWingSurfacePoint(interpGenome, laserEta, k / PIV_PTS);
      laserArr[k * 3] = sp.x;
      laserArr[k * 3 + 1] = sp.y;
      laserArr[k * 3 + 2] = sp.z;
    }
    laserSectionLine.geometry.attributes.position.needsUpdate = true;

    // Atualiza Vetores 3D de Sustentação (↑ L) e Arrasto (→ D) + Placa de Status!
    const acPt = sampleWingSurfacePoint(interpGenome, 0.48, 0.30);
    liftVector.position.set(acPt.x, acPt.y + 0.08, acPt.z);
    dragVector.position.set(acPt.x + 0.15, acPt.y + 0.08, acPt.z);

    setForceVectorLength(liftVector, 0.65 + liveAero.liftNorm * 0.95);
    setForceVectorLength(dragVector, 0.30 + (liveAero.dragCounts / 55.0) * 1.95);

    // Posiciona a placa de status aerodinâmico no quadrante direito aberto (longe do card superior esquerdo!)
    aeroStatus.sprite.position.set(acPt.x + 2.35, acPt.y + 1.75, acPt.z + 1.45);
    aeroStatus.updateBadge(
      liveAero.liftToDrag,
      liveDeltaLD,
      liveAero.tipStallLevel,
      liveAero.shockLevel
    );

    // Atualiza Fitas CFD Coloridas por Vértice (Azul -> Ciano -> Vermelho no Choque/Vórtice -> Esmeralda!)
    for (let s = 0; s < streamlines.length; s++) {
      const ln = streamlines[s];
      const { eta, upper, layerOffset, isTipVortexLine, phase } = ln.userData;
      const posArr = ln.geometry.attributes.position.array;
      const colArr = ln.geometry.attributes.color.array;

      const clampedEta = Math.min(0.99, eta);
      const lePt = sampleWingSurfacePoint(activeWingGenome, clampedEta, 0.5);
      const tePt = sampleWingSurfacePoint(activeWingGenome, clampedEta, 0.0);
      const crestPt = sampleWingSurfacePoint(activeWingGenome, clampedEta, upper ? 0.24 : 0.76);

      const localTipTrouble = clampedEta > 0.62 ? activeAero.tipStallLevel : 0;
      const localTurb = Math.min(1, activeAero.separationLevel * 0.8 + localTipTrouble * 0.9);

      for (let p = 0; p < STREAM_PTS; p++) {
        const u = p / (STREAM_PTS - 1);
        const x = -6.2 + u * 14.0;
        const baseOff = (upper ? 0.16 + layerOffset : -0.16 - layerOffset);
        let y = lePt.y + baseOff;
        let z = lePt.z;

        let speedGlow = 0;
        let turbHeat = 0;

        if (x >= lePt.x - 0.55 && x <= tePt.x + 0.25) {
          const f = Math.max(0, Math.min(1, (x - (lePt.x - 0.55)) / Math.max(0.4, tePt.x - lePt.x + 0.8)));
          const arch = Math.sin(f * Math.PI);
          y = lePt.y * (1 - arch) + (crestPt.y + baseOff * 0.85) * arch;
          speedGlow = upper ? arch : arch * 0.3;
          if (upper && f > 0.42) {
            turbHeat = localTurb * (f - 0.42) * 1.7;
            y += Math.sin(x * 8.0 - elapsed * 16.0 + phase) * turbHeat * 0.12;
          }
        } else if (x > tePt.x + 0.25) {
          const dxWake = x - (tePt.x + 0.25);
          const downwash = -0.055 * dxWake * activeAero.liftNorm;
          y = tePt.y + baseOff * 0.5 + downwash;

          if (isTipVortexLine) {
            // Tornado espiral na ponta da asa (forte quando sem Sharklet, extinto com Sharklet!)
            const spiralR = activeAero.vortexStrength * Math.min(1.10, dxWake * 0.26);
            const ang = dxWake * 2.8 - elapsed * 10.5 + phase;
            y += Math.sin(ang) * spiralR;
            z += Math.cos(ang) * spiralR;
            turbHeat = Math.min(1, activeAero.vortexStrength * 1.35);
          } else {
            const wakeAmp = localTurb * Math.min(0.42, dxWake * 0.085);
            y += Math.sin(dxWake * 3.8 - elapsed * 13.0 + phase) * wakeAmp;
            turbHeat = localTurb;
          }
        }

        posArr[p * 3] = x;
        posArr[p * 3 + 1] = y;
        posArr[p * 3 + 2] = z;

        // Cor CFD ao longo da linha:
        let cr, cg, cb;
        if (turbHeat > 0.32) {
          const ht = Math.min(1, (turbHeat - 0.32) / 0.68);
          cr = 0.98 * ht + 0.12 * (1 - ht);
          cg = 0.22 * ht + 0.78 * (1 - ht);
          cb = 0.28 * ht + 0.95 * (1 - ht);
        } else {
          // Azul de entrada -> Ciano Brilhante sobre a asa -> Verde Esmeralda laminar na esteira!
          const isWake = x > tePt.x ? 1 : 0;
          cr = 0.06 + speedGlow * 0.22;
          cg = 0.52 + speedGlow * 0.42 + isWake * 0.32 * (1 - localTurb);
          cb = 0.96 - isWake * 0.30 * (1 - localTurb);
        }
        colArr[p * 3] = cr;
        colArr[p * 3 + 1] = cg;
        colArr[p * 3 + 2] = cb;
      }

      ln.geometry.attributes.position.needsUpdate = true;
      ln.geometry.attributes.color.needsUpdate = true;
    }

    // Partículas tracer no túnel
    const pArr = windParticles.geometry.attributes.position.array;
    for (let p = 0; p < NUM_PARTICLES; p++) {
      let nx = pArr[p * 3] + partSpeeds[p] * 0.018;
      if (nx > 7.8) nx = -6.8;
      pArr[p * 3] = nx;
    }
    windParticles.geometry.attributes.position.needsUpdate = true;

    return { interpGenome, liveAero, liveDeltaLD };
  }

  return {
    root,
    defaultCameraPos: new THREE.Vector3(-4.8, 3.85, 9.6),
    defaultTarget: new THREE.Vector3(0.25, 0.15, 0.35),
    update,
  };
}
