import * as THREE from 'three';
import {
  sampleMountainHeight,
  DEMAND_NODES,
  DEMAND_CENTERS,
  NUM_RELAYS,
  MEME_NAMES,
  evaluate5GExact,
} from '../solvers/relay5gDrLMaSolver.js';

// ============================================================================
// Cena WebGL 3D — Cobertura 5G mmWave em Terreno Montanhoso (3ª Geração: DRL-MA + Kriging)
// - Malha Topográfica 3D iluminada em tempo real pelo sinal 5G vs. Sombra de Montanha (NLOS)
// - 124 Receptores em 4 Vilas (InstancedMesh de 1 draw-call colorido por SINR real)
// - 4 Drones-Relé 5G com Rotores Giratórios, Cones Direcionais Phased-Array 3D,
//   Feixes de Ray-Casting LOS/NLOS e Malha Aérea de Backhaul Óptico
// - Fantasmas Laranjas do AG Puro presos nas zonas de sombra
// ============================================================================

const WORLD_SCALE = 1.15; // 1 km = 1.15 unidades 3D
const HEIGHT_SCALE = 1.55;

function toWorld(xKm, yKm, zKm) {
  return new THREE.Vector3(xKm * WORLD_SCALE, yKm * HEIGHT_SCALE - 1.35, zKm * WORLD_SCALE);
}

function makeLabelSprite(title, sub = '', borderCol = '#38bdf8', scaleW = 2.35) {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = sub ? 104 : 68;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(6, 12, 26, 0.88)';
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, canvas.width / 2, sub ? 42 : 43);

  if (sub) {
    ctx.fillStyle = borderCol;
    ctx.font = '600 17px ui-monospace, Consolas, monospace';
    ctx.fillText(sub, canvas.width / 2, 76);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const aspect = canvas.height / canvas.width;
  sp.scale.set(scaleW, scaleW * aspect, 1);
  sp.renderOrder = 22;
  return sp;
}

function createStatusHudSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 108;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(3.4, 0.68, 1);
  sp.renderOrder = 30;

  let lastKey = '';
  function update(covPct, memeId, rmse) {
    const key = `${covPct.toFixed(1)}|${memeId}|${rmse.toFixed(1)}`;
    if (key === lastKey) return;
    lastKey = key;

    const col = covPct >= 85 ? '#10b981' : covPct >= 68 ? '#38bdf8' : '#f59e0b';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(5, 11, 24, 0.90)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`IA Ativa: ${MEME_NAMES[memeId] || 'Kriging + RL'}`, canvas.width / 2, 42);

    ctx.fillStyle = col;
    ctx.font = '700 18px ui-monospace, Consolas, monospace';
    ctx.fillText(`Cobertura 5G: ${covPct.toFixed(1)}%  |  Erro Kriging: ±${rmse.toFixed(1)}%`, canvas.width / 2, 78);
    tex.needsUpdate = true;
  }

  return { sprite: sp, update };
}

function buildDroneMesh(accentHex = 0x10b981, isGhost = false) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0xf97316 : 0x0f172a,
    emissive: isGhost ? 0x7c2d12 : 0x064e3b,
    emissiveIntensity: 0.45,
    metalness: 0.6,
    roughness: 0.35,
    transparent: isGhost,
    opacity: isGhost ? 0.55 : 1.0,
  });

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 12), bodyMat);
  group.add(core);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: isGhost ? 0.45 : 0.95,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), ringMat);
  beacon.position.y = 0.11;
  group.add(beacon);

  const rotors = [];
  if (!isGhost) {
    const armMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
    const rotorMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI / 4) + (i * Math.PI) / 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.035, 0.045), armMat);
      arm.rotation.y = ang;
      group.add(arm);

      const rx = Math.cos(ang) * 0.28;
      const rz = -Math.sin(ang) * 0.28;
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.15, 16), rotorMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(rx, 0.045, rz);
      group.add(disc);
      rotors.push(disc);
    }
  }

  // Cone volumétrico translúcido representando o Feixe Direcional 5G Phased-Array!
  let beamCone = null;
  if (!isGhost) {
    const coneLen = 4.8;
    const coneRad = 2.05;
    const coneGeo = new THREE.ConeGeometry(coneRad, coneLen, 22, 1, true);
    // Orientar vértice do cone na origem (0,0,0) apontando ao longo de +X inclinadamente p/ baixo
    coneGeo.translate(0, -coneLen / 2, 0);
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.rotateZ(-0.26); // tilt de ~15° para baixo iluminando o vale!

    const coneMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    beamCone = new THREE.Mesh(coneGeo, coneMat);
    group.add(beamCone);
  }

  return { group, rotors, beamCone };
}

export function createRelay5GScene() {
  const root = new THREE.Group();
  root.visible = false;

  // Iluminação atmosférica alpina
  const amb = new THREE.AmbientLight(0x94a3b8, 0.85);
  root.add(amb);
  const sun = new THREE.DirectionalLight(0xf8fafc, 1.45);
  sun.position.set(9, 16, 8);
  root.add(sun);
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
  rimLight.position.set(-10, 8, -9);
  root.add(rimLight);

  // 1. Malha Topográfica 3D das Montanhas (96 x 96 p/ 60 FPS liso na Intel UHD)
  const segs = 96;
  const spanKm = 18.8;
  const terrGeo = new THREE.PlaneGeometry(spanKm * WORLD_SCALE, spanKm * WORLD_SCALE, segs, segs);
  terrGeo.rotateX(-Math.PI / 2);

  const posAttr = terrGeo.attributes.position;
  const vCount = posAttr.count;
  const baseColors = new Float32Array(vCount * 3);
  const liveColors = new Float32Array(vCount * 3);
  const vertKm = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);
    const xKm = wx / WORLD_SCALE;
    const zKm = wz / WORLD_SCALE;
    const yKm = sampleMountainHeight(xKm, zKm);
    const wy = yKm * HEIGHT_SCALE - 1.35;
    posAttr.setY(i, wy);

    vertKm[i * 3] = xKm;
    vertKm[i * 3 + 1] = yKm;
    vertKm[i * 3 + 2] = zKm;

    // Paleta altimétrica escura científica: vale azul-marinho -> encosta ardósia -> pico rochoso/neve
    let r = 0.06, g = 0.11, b = 0.20;
    if (yKm > 2.2) {
      const t = Math.min(1, (yKm - 2.2) / 1.1);
      r = 0.24 + 0.42 * t;
      g = 0.29 + 0.44 * t;
      b = 0.38 + 0.44 * t;
    } else if (yKm > 0.95) {
      const t = (yKm - 0.95) / 1.25;
      r = 0.09 + 0.15 * t;
      g = 0.15 + 0.14 * t;
      b = 0.24 + 0.14 * t;
    }
    baseColors[i * 3] = r;
    baseColors[i * 3 + 1] = g;
    baseColors[i * 3 + 2] = b;
    liveColors[i * 3] = r;
    liveColors[i * 3 + 1] = g;
    liveColors[i * 3 + 2] = b;
  }
  terrGeo.computeVertexNormals();
  terrGeo.setAttribute('color', new THREE.BufferAttribute(liveColors, 3));

  const terrMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.12,
    flatShading: false,
  });
  const terrainMesh = new THREE.Mesh(terrGeo, terrMat);
  root.add(terrainMesh);

  // Grade topográfica sutil sobre o relevo
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.055,
  });
  const wireMesh = new THREE.Mesh(terrGeo, wireMat);
  wireMesh.position.y = 0.012;
  root.add(wireMesh);

  // 2. Placas das 4 Vilas nos Vales Sombreados
  for (const c of DEMAND_CENTERS) {
    const cy = sampleMountainHeight(c.cx, c.cz);
    const pos = toWorld(c.cx, cy, c.cz);
    const sp = makeLabelSprite(`🏘️ ${c.name}`, 'Demanda 5G', '#38bdf8', 2.05);
    sp.position.set(pos.x, pos.y + 0.72, pos.z);
    root.add(sp);
  }

  // 3. 124 Receptores de Demanda 5G via InstancedMesh (1 draw call!)
  const nodeGeo = new THREE.SphereGeometry(0.105, 10, 10);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const nodesInst = new THREE.InstancedMesh(nodeGeo, nodeMat, DEMAND_NODES.length);
  const dummy = new THREE.Object3D();
  for (let m = 0; m < DEMAND_NODES.length; m++) {
    const nd = DEMAND_NODES[m];
    const wp = toWorld(nd.x, nd.y + 0.035, nd.z);
    dummy.position.copy(wp);
    dummy.updateMatrix();
    nodesInst.setMatrixAt(m, dummy.matrix);
    nodesInst.setColorAt(m, new THREE.Color(0xf43f5e));
  }
  nodesInst.instanceMatrix.needsUpdate = true;
  if (nodesInst.instanceColor) nodesInst.instanceColor.needsUpdate = true;
  root.add(nodesInst);

  // 4. Drones-Relé 5G do Algoritmo Memético 3ª Geração (DRL-MA + Kriging)
  const relayColors = [0x10b981, 0x22d3ee, 0x34d399, 0x38bdf8];
  const memDrones = [];
  const tetherLines = [];
  for (let k = 0; k < NUM_RELAYS; k++) {
    const d = buildDroneMesh(relayColors[k], false);
    const tag = makeLabelSprite(`📡 Relé #${k + 1}`, '', '#34d399', 1.45);
    tag.position.set(0, 0.55, 0);
    d.group.add(tag);
    root.add(d.group);
    memDrones.push(d);

    const tGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const tLine = new THREE.Line(
      tGeo,
      new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.42 })
    );
    root.add(tLine);
    tetherLines.push(tLine);
  }

  // 5. Drones Fantasmas Laranjas do AG Tradicional Puro
  const gaDrones = [];
  for (let k = 0; k < NUM_RELAYS; k++) {
    const gd = buildDroneMesh(0xf97316, true);
    if (k === 0) {
      const gtag = makeLabelSprite('AG Puro (Preso em Sombra)', '', '#f97316', 2.2);
      gtag.position.set(0, 0.52, 0);
      gd.group.add(gtag);
    }
    root.add(gd.group);
    gaDrones.push(gd);
  }

  // 6. Malha Aérea de Backhaul entre os 4 Drones + Feixes Ray-Casting LOS/NLOS para o Solo
  const backhaulMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.78 });
  const backhaulGeo = new THREE.BufferGeometry();
  const backhaulLines = new THREE.LineSegments(backhaulGeo, backhaulMat);
  root.add(backhaulLines);

  const losRayMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.34 });
  const losRayGeo = new THREE.BufferGeometry();
  const losRays = new THREE.LineSegments(losRayGeo, losRayMat);
  root.add(losRays);

  const blockedRayMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.36 });
  const blockedRayGeo = new THREE.BufferGeometry();
  const blockedRays = new THREE.LineSegments(blockedRayGeo, blockedRayMat);
  root.add(blockedRays);

  // Badge HUD 3D suspenso no corredor central-direito (entre o card superior esquerdo e a barra lateral direita)
  const hudStatus = createStatusHudSprite();
  hudStatus.sprite.position.set(3.2, 4.95, -4.8);
  root.add(hudStatus.sprite);

  const colGood = new THREE.Color(0x10b981);
  const colMid = new THREE.Color(0xf59e0b);
  const colBad = new THREE.Color(0xf43f5e);
  const tmpCol = new THREE.Color();
  let lastTerrainPaintGen = -1;

  function interpolateGenome(gA, gB, t) {
    const out = new Float64Array(gA.length);
    for (let i = 0; i < gA.length; i++) {
      if ((i & 3) === 3) {
        let diff = gB[i] - gA[i];
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        out[i] = gA[i] + diff * t;
      } else {
        out[i] = gA[i] + (gB[i] - gA[i]) * t;
      }
    }
    return out;
  }

  function update(history, genFloat, viewMode, elapsed) {
    if (!history || !history.length) return null;
    const maxIdx = history.length - 1;
    const i0 = Math.min(maxIdx, Math.max(0, Math.floor(genFloat)));
    const i1 = Math.min(maxIdx, i0 + 1);
    const frac = genFloat - i0;

    const f0 = history[i0];
    const f1 = history[i1];

    const interpMemG = frac > 0.001 ? interpolateGenome(f0.bestMem.genome, f1.bestMem.genome, frac) : f0.bestMem.genome;
    const interpGaG = frac > 0.001 ? interpolateGenome(f0.bestGA.genome, f1.bestGA.genome, frac) : f0.bestGA.genome;

    const showMem = viewMode !== 'ga_only';
    const showGA = viewMode !== 'memetic_only';

    const activeEval = showMem ? evaluate5GExact(interpMemG, true) : evaluate5GExact(interpGaG, true);

    // Atualizar posição, rotação de feixe e rotores dos 4 Drones Meméticos
    for (let k = 0; k < NUM_RELAYS; k++) {
      const d = memDrones[k];
      d.group.visible = showMem;
      tetherLines[k].visible = showMem;
      if (showMem) {
        const xKm = interpMemG[k * 4];
        const zKm = interpMemG[k * 4 + 1];
        const dhKm = interpMemG[k * 4 + 2];
        const az = interpMemG[k * 4 + 3];
        const gY = sampleMountainHeight(xKm, zKm);
        const hoverBob = Math.sin(elapsed * 3.2 + k * 1.4) * 0.04;
        const wp = toWorld(xKm, gY + dhKm, zKm);
        wp.y += hoverBob;
        d.group.position.copy(wp);
        // Em Three.js, rotação Y aponta +X para (cos(-ry), 0, -sin(-ry)) => ry = -az
        d.group.rotation.y = -az;
        if (d.beamCone) {
          d.beamCone.material.opacity = 0.11 + 0.04 * Math.sin(elapsed * 4.0 + k);
        }
        for (const r of d.rotors) r.rotation.z = elapsed * 18.0;

        const groundWp = toWorld(xKm, gY, zKm);
        const arr = tetherLines[k].geometry.attributes.position.array;
        arr[0] = wp.x; arr[1] = wp.y; arr[2] = wp.z;
        arr[3] = groundWp.x; arr[4] = groundWp.y; arr[5] = groundWp.z;
        tetherLines[k].geometry.attributes.position.needsUpdate = true;
      }

      // Drones Fantasmas do AG Puro
      const gd = gaDrones[k];
      gd.group.visible = showGA;
      if (showGA) {
        const gx = interpGaG[k * 4];
        const gz = interpGaG[k * 4 + 1];
        const gdh = interpGaG[k * 4 + 2];
        const gy = sampleMountainHeight(gx, gz);
        gd.group.position.copy(toWorld(gx, gy + gdh, gz));
      }
    }

    // Atualizar cores dos 124 nós receptores + raios de visada LOS / NLOS
    const losPts = [];
    const blkPts = [];
    for (let m = 0; m < DEMAND_NODES.length; m++) {
      const nd = DEMAND_NODES[m];
      const st = activeEval.nodeStates[m];
      if (st.sinrDb >= 8.5) tmpCol.copy(colGood);
      else if (st.sinrDb >= 3.5) tmpCol.copy(colMid);
      else tmpCol.copy(colBad);
      nodesInst.setColorAt(m, tmpCol);

      // Desenhar raios amostrados (1 a cada 3 receptores para visual limpo e 60 FPS)
      if (m % 3 === 0) {
        const rl = activeEval.relays[st.bestK];
        const pDrone = toWorld(rl.x, rl.y, rl.z);
        const pNode = toWorld(nd.x, nd.y + 0.04, nd.z);
        if (!st.blocked && st.sinrDb >= 7.5) {
          losPts.push(pDrone.x, pDrone.y, pDrone.z, pNode.x, pNode.y, pNode.z);
        } else if (st.blocked) {
          blkPts.push(pDrone.x, pDrone.y, pDrone.z, pNode.x, pNode.y, pNode.z);
        }
      }
    }
    if (nodesInst.instanceColor) nodesInst.instanceColor.needsUpdate = true;

    losRayGeo.setAttribute('position', new THREE.Float32BufferAttribute(losPts, 3));
    blockedRayGeo.setAttribute('position', new THREE.Float32BufferAttribute(blkPts, 3));

    // Malha aérea de Backhaul entre os drones
    const bhPts = [];
    if (showMem) {
      for (const [k1, k2] of activeEval.links) {
        const p1 = memDrones[k1].group.position;
        const p2 = memDrones[k2].group.position;
        bhPts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
    }
    backhaulGeo.setAttribute('position', new THREE.Float32BufferAttribute(bhPts, 3));

    // Pintar sutilmente o mapa de calor de cobertura sobre o relevo a cada mudança de geração
    const paintSnap = Math.round(genFloat * 2) + (viewMode === 'ga_only' ? 1000 : 0);
    if (paintSnap !== lastTerrainPaintGen) {
      lastTerrainPaintGen = paintSnap;
      const colAttr = terrGeo.attributes.color;
      const cArr = colAttr.array;
      for (let i = 0; i < vCount; i++) {
        const vx = vertKm[i * 3];
        const vy = vertKm[i * 3 + 1];
        const vz = vertKm[i * 3 + 2];
        let bestIllum = 0;
        for (let k = 0; k < NUM_RELAYS; k++) {
          const rl = activeEval.relays[k];
          const dx = vx - rl.x;
          const dz = vz - rl.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 46) continue;
          const ang = Math.atan2(dz, dx);
          let da = ang - rl.az;
          while (da > Math.PI) da -= 2 * Math.PI;
          while (da < -Math.PI) da += 2 * Math.PI;
          if (Math.abs(da) > 0.85) continue;
          // Checagem rápida de meia-distância p/ sombra no terreno
          const midH = sampleMountainHeight(rl.x + dx * 0.5, rl.z + dz * 0.5);
          const rayMidY = (rl.y + vy) * 0.5;
          if (midH > rayMidY + 0.05) continue;
          const strength = Math.max(0, (1 - d2 / 46) * Math.cos(da));
          if (strength > bestIllum) bestIllum = strength;
        }
        cArr[i * 3] = baseColors[i * 3] * (1 - 0.35 * bestIllum) + 0.04 * bestIllum;
        cArr[i * 3 + 1] = Math.min(0.95, baseColors[i * 3 + 1] + 0.36 * bestIllum);
        cArr[i * 3 + 2] = Math.min(0.95, baseColors[i * 3 + 2] + 0.28 * bestIllum);
      }
      colAttr.needsUpdate = true;
    }

    hudStatus.sprite.visible = false;
    hudStatus.update(activeEval.coveragePct, f0.chosenMeme, f0.surrogateRmse);

    return {
      liveEval: activeEval,
      frame: f0,
    };
  }

  return {
    root,
    defaultCameraPos: new THREE.Vector3(15.2, 13.4, 16.8),
    defaultTarget: new THREE.Vector3(2.1, -0.35, 0.3),
    update,
  };
}
