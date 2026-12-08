import * as THREE from 'three';
import { PLANETS, getPlanetPosition3D, evaluateSpaceMission } from '../solvers/spaceMissionSolver.js';

// ============================================================================
// Cena 3D: Construção Gradual Passo a Passo da Missão Espacial (ESA GTOP)
// - Tubo 3D colorido por Mapa de Calor da Velocidade da Sonda (14 -> 45 km/s!)
// - Rastro Evolutivo das Gerações Anteriores ("Memória da Construção")
// - Velocímetro Digital 3D acompanhando a Sonda Cassini ao vivo!
// ============================================================================

function makeLabelSprite(title, sub, accent = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(6, 10, 22, 0.86)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 100, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 52);

  if (sub) {
    ctx.fillStyle = accent;
    ctx.font = '600 19px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(sub, 256, 86);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(2.55, 0.60, 1);
  sp.renderOrder = 22;
  return sp;
}

// Velocímetro flutuante dinâmico 3D sobre a sonda espacial!
function createProbeSpeedometerSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.15, 0.54, 1);
  sprite.renderOrder = 30;

  let lastText = '';
  function updateSpeed(vKmS, legName) {
    const txt = `${vKmS.toFixed(1)}|${legName}`;
    if (txt === lastText) return;
    lastText = txt;

    const borderCol = vKmS >= 38 ? '#10b981' : vKmS >= 26 ? '#facc15' : '#38bdf8';
    ctx.clearRect(0, 0, 384, 96);
    ctx.fillStyle = 'rgba(5, 12, 26, 0.90)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(6, 6, 372, 84, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = borderCol;
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`🚀 V = ${vKmS.toFixed(1)} km/s`, 192, 44);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(legName, 192, 74);
    tex.needsUpdate = true;
  }

  return { sprite, updateSpeed };
}

// Converte velocidade em km/s (13..46 km/s) em cor RGB de Mapa de Calor (Azul -> Ciano -> Ouro -> Verde-Esmeralda!)
function velocityToColorRGB(vKmS) {
  const t = Math.max(0, Math.min(1, (vKmS - 13.5) / (45.0 - 13.5)));
  if (t < 0.35) {
    const u = t / 0.35;
    return [0.22 * (1 - u) + 0.05 * u, 0.45 * (1 - u) + 0.78 * u, 0.96];
  } else if (t < 0.70) {
    const u = (t - 0.35) / 0.35;
    return [0.05 * (1 - u) + 0.98 * u, 0.78 * (1 - u) + 0.80 * u, 0.96 * (1 - u) + 0.12 * u];
  } else {
    const u = (t - 0.70) / 0.30;
    return [0.98 * (1 - u) + 0.08 * u, 0.80 * (1 - u) + 0.94 * u, 0.12 * (1 - u) + 0.56 * u];
  }
}

function createJupiterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const bands = ['#fde68a', '#d97706', '#fef3c7', '#b45309', '#f59e0b', '#92400e', '#fde68a'];
  bands.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, (idx / bands.length) * 128, 256, 128 / bands.length + 2);
  });
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.ellipse(150, 78, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCassiniProbeMesh() {
  const probe = new THREE.Group();

  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.09, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, roughness: 0.3 })
  );
  dish.rotation.x = -Math.PI / 2;
  probe.add(dish);

  const bus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.12, 0.26, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.38,
      metalness: 0.75,
      roughness: 0.25,
    })
  );
  bus.rotation.x = Math.PI / 2;
  bus.position.z = -0.15;
  probe.add(bus);

  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.48, 6),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
  );
  boom.rotation.z = Math.PI / 2;
  boom.position.set(0.22, 0, -0.14);
  probe.add(boom);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  glow.position.z = -0.3;
  probe.add(glow);

  return probe;
}

export function createSpaceScene() {
  const root = new THREE.Group();

  // Campo de estrelas 3D
  const starCount = 700;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.acos(2 * Math.random() - 1);
    const rad = 28 + Math.random() * 18;
    starPos[i * 3] = rad * Math.sin(v) * Math.cos(u);
    starPos[i * 3 + 1] = rad * Math.cos(v);
    starPos[i * 3 + 2] = rad * Math.sin(v) * Math.sin(u);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.11, transparent: true, opacity: 0.75 })
    )
  );

  const amb = new THREE.AmbientLight(0x475569, 0.9);
  root.add(amb);

  const sunLight = new THREE.PointLight(0xfef08a, 3.2, 40, 0.6);
  root.add(sunLight);

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.60, 28, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  root.add(sunMesh);

  const sunCorona = new THREE.Mesh(
    new THREE.SphereGeometry(0.88, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.28 })
  );
  root.add(sunCorona);

  const polarGrid = new THREE.PolarGridHelper(9.2, 12, 8, 64, 0x1e293b, 0x0f172a);
  polarGrid.position.y = -0.15;
  root.add(polarGrid);

  // Planetas + Órbitas 3D
  const planetMeshes = {};
  const planetBadges = {};

  for (const [key, p] of Object.entries(PLANETS)) {
    const orbitPts = [];
    for (let k = 0; k <= 96; k++) {
      const t = (k / 96) * ((Math.PI * 2) / p.omega);
      const pos = getPlanetPosition3D(key, t);
      orbitPts.push(new THREE.Vector3(pos[0], pos[1], pos[2]));
    }
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(orbitPts),
        new THREE.LineBasicMaterial({
          color: p.color,
          transparent: true,
          opacity: key === 'mars' ? 0.15 : 0.34,
        })
      )
    );

    const holder = new THREE.Group();
    const mat =
      key === 'jupiter'
        ? new THREE.MeshStandardMaterial({ map: createJupiterTexture(), roughness: 0.55 })
        : new THREE.MeshStandardMaterial({
            color: p.color,
            emissive: p.color,
            emissiveIntensity: 0.22,
            roughness: 0.45,
          });
    holder.add(new THREE.Mesh(new THREE.SphereGeometry(p.radiusMesh, 24, 24), mat));

    if (key === 'saturn') {
      const satRing = new THREE.Mesh(
        new THREE.RingGeometry(p.radiusMesh * 1.38, p.radiusMesh * 2.25, 48),
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        })
      );
      satRing.rotation.x = Math.PI / 2.3;
      satRing.rotation.y = 0.25;
      holder.add(satRing);
    }

    root.add(holder);
    planetMeshes[key] = holder;

    if (key !== 'mars') {
      const subtitle =
        key === 'earth'
          ? 'Estilingue 2 (+7.2 km/s)'
          : key === 'venus'
          ? 'Estilingue 1 (+5.6 km/s)'
          : key === 'jupiter'
          ? 'Catapulta 3 (+13.8 km/s)'
          : 'Alvo Final (9.6 UA)';
      const badge = makeLabelSprite(p.name.toUpperCase(), subtitle, `#${p.color.toString(16).padStart(6, '0')}`);
      badge.scale.set(2.15, 0.50, 1);
      root.add(badge);
      planetBadges[key] = badge;
    }
  }

  // Rastro Histórico de 5 Gerações Anteriores ("Pegadas da Construção Passo a Passo"!)
  const historyGhostLines = [0.10, 0.15, 0.21, 0.28, 0.36].map((op) => {
    const ln = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x6366f1, transparent: true, opacity: op })
    );
    root.add(ln);
    return ln;
  });

  // Trajetória do AG Puro (Laranja tracejada — presa na bacia externa de baixa velocidade!)
  const gaTrajectoryLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: 0xf97316,
      dashSize: 0.30,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.72,
    })
  );
  root.add(gaTrajectoryLine);

  const gaLabel = makeLabelSprite('AG Puro (Sem Mergulho Solar)', 'Baixa Velocidade (~19 km/s)', '#f97316');
  gaLabel.scale.set(2.3, 0.54, 1);
  root.add(gaLabel);

  // Tubo 3D Principal com Vertex Colors (Mapa de Calor de Velocidade km/s!)
  const dummyCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 1)]);
  const memeticTube = new THREE.Mesh(
    new THREE.TubeGeometry(dummyCurve, 100, 0.056, 8, false),
    new THREE.MeshBasicMaterial({ vertexColors: true })
  );
  root.add(memeticTube);

  // 3 Anéis de Estilingue Gravitacional (crescem proporcionalmente à força do sobrevoo!)
  const slingshotHalos = Array.from({ length: 3 }, () => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.54, 32),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    root.add(ring);
    return ring;
  });

  // Sonda Cassini + Velocímetro Digital 3D
  const probeMesh = buildCassiniProbeMesh();
  root.add(probeMesh);

  const probeSpeedo = createProbeSpeedometerSprite();
  root.add(probeSpeedo.sprite);

  // Estado da fração atual uProbe [0..1] exportado para sincronizar bolinha no gráfico 2D!
  let currentProbeProgress = 0;

  function update(simHistory, genFloat = 0, viewMode = 'both', elapsed = 0) {
    if (!simHistory || simHistory.length === 0) return null;

    const maxIdx = simHistory.length - 1;
    const idx0 = Math.min(maxIdx, Math.max(0, Math.floor(genFloat)));
    const idx1 = Math.min(maxIdx, idx0 + 1);
    const frac = genFloat - idx0;

    const frame0 = simHistory[idx0];
    const frame1 = simHistory[idx1];

    // Interpola CONTINUAMENTE os 6 parâmetros do genoma entre idx0 e idx1 (60 FPS sem saltos!)
    const g0 = frame0.bestMem.genome;
    const g1 = frame1.bestMem.genome;
    const interpGenome = g0.map((v, k) => v + (g1[k] - v) * frac);
    const liveEval = evaluateSpaceMission(interpGenome);

    const showMem = viewMode !== 'ga_only';
    const showGA = viewMode === 'both' || viewMode === 'ga_only';

    memeticTube.visible = showMem;
    probeMesh.visible = showMem;
    probeSpeedo.sprite.visible = showMem;
    gaTrajectoryLine.visible = showGA;
    gaLabel.visible = showGA;

    sunCorona.scale.setScalar(1 + Math.sin(elapsed * 2.8) * 0.05);

    // Atualiza posição dos planetas conforme época interpolada
    const ep = liveEval.epochs;
    const pTimes = {
      venus: ep[1],
      earth: ep[2],
      mars: ep[2] + 0.6,
      jupiter: ep[3],
      saturn: ep[4],
    };

    for (const [key, mesh] of Object.entries(planetMeshes)) {
      const pos = getPlanetPosition3D(key, pTimes[key]);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.y = elapsed * 0.45;
      if (planetBadges[key]) {
        const yOff = key === 'venus' ? -0.62 : PLANETS[key].radiusMesh + 0.58;
        planetBadges[key].position.set(pos[0], pos[1] + yOff, pos[2]);
      }
    }

    // Desenha o Rastro Evolutivo das Gerações Anteriores (mostra as etapas da construção!)
    const ghostOffsets = [24, 17, 11, 6, 3];
    for (let h = 0; h < historyGhostLines.length; h++) {
      const gl = historyGhostLines[h];
      const pastIdx = idx0 - ghostOffsets[h];
      if (showMem && pastIdx >= 0) {
        const pastPts = simHistory[pastIdx].bestMem.trajectoryPoints;
        const vecs = pastPts.map((p) => new THREE.Vector3(p[0], p[1] - 0.02, p[2]));
        gl.geometry.dispose();
        gl.geometry = new THREE.BufferGeometry().setFromPoints(vecs);
        gl.visible = true;
      } else {
        gl.visible = false;
      }
    }

    // Reconstrói Tubo Principal colorido por Mapa de Calor de Velocidade V(u) em km/s!
    let liveProbeSpeed = liveEval.vLaunchKmS;
    if (showMem && liveEval.trajectoryPoints.length > 2) {
      const vecs = liveEval.trajectoryPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const tubularSegs = 102;
      const radialSegs = 8;
      const newGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.055, radialSegs, false);

      const vProf = liveEval.velocityProfile;
      const vertCount = newGeo.attributes.position.count;
      const colArr = new Float32Array(vertCount * 3);

      for (let t = 0; t <= tubularSegs; t++) {
        const u = t / tubularSegs;
        const profIdx = Math.min(vProf.length - 1, Math.round(u * (vProf.length - 1)));
        const rgb = velocityToColorRGB(vProf[profIdx]);
        for (let r = 0; r <= radialSegs; r++) {
          const vIdx = t * (radialSegs + 1) + r;
          if (vIdx < vertCount) {
            colArr[vIdx * 3] = rgb[0];
            colArr[vIdx * 3 + 1] = rgb[1];
            colArr[vIdx * 3 + 2] = rgb[2];
          }
        }
      }
      newGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      memeticTube.geometry.dispose();
      memeticTube.geometry = newGeo;

      // Sonda Cassini acelera visualmente nos trechos mais rápidos!
      currentProbeProgress = (elapsed * 0.13) % 1;
      const pPos = curve.getPointAt(currentProbeProgress);
      const pNext = curve.getPointAt(Math.min(1, currentProbeProgress + 0.015));
      probeMesh.position.copy(pPos);
      probeMesh.lookAt(pNext);

      const vIdxNow = Math.min(vProf.length - 1, Math.floor(currentProbeProgress * (vProf.length - 1)));
      liveProbeSpeed = vProf[vIdxNow];

      let legDesc = 'Cruzeiro Inicial';
      if (currentProbeProgress > 0.18 && currentProbeProgress < 0.34) legDesc = 'Impulso Vênus!';
      else if (currentProbeProgress >= 0.34 && currentProbeProgress < 0.58) legDesc = 'Impulso Terra!';
      else if (currentProbeProgress >= 0.58 && currentProbeProgress < 0.82) legDesc = 'Catapulta Júpiter!';
      else if (currentProbeProgress >= 0.82) legDesc = 'Rumo a Saturno';

      probeSpeedo.sprite.position.set(pPos.x, pPos.y + 0.62, pPos.z);
      probeSpeedo.updateSpeed(liveProbeSpeed, legDesc);
    }

    // Anéis de Estilingue Gravitacional crescem gradualmente conforme strength (0 -> 1)!
    const nodes = liveEval.flybyNodes || [];
    for (let h = 0; h < 3; h++) {
      const halo = slingshotHalos[h];
      const nd = nodes[h];
      if (showMem && nd && nd.strength > 0.12) {
        halo.position.set(nd.pos[0], nd.pos[1] + 0.02, nd.pos[2]);
        const pulse = (0.65 + nd.strength * 0.55) * (1 + Math.sin(elapsed * 5.5 + h) * 0.10);
        halo.scale.setScalar(pulse);
        halo.material.color.setHex(nd.locked ? 0x10b981 : 0xfacc15);
        halo.material.opacity = Math.min(0.92, nd.strength * 0.95);
      } else {
        halo.material.opacity = 0;
      }
    }

    // Atualiza AG Puro (Laranja tracejado)
    if (showGA && frame0.bestGA.trajectoryPoints?.length > 1) {
      const gaVecs = frame0.bestGA.trajectoryPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      gaTrajectoryLine.geometry.dispose();
      gaTrajectoryLine.geometry = new THREE.BufferGeometry().setFromPoints(gaVecs);
      gaTrajectoryLine.computeLineDistances();

      const midPt = gaVecs[Math.floor(gaVecs.length * 0.52)];
      gaLabel.position.set(midPt.x, midPt.y + 0.65, midPt.z);
    }

    return {
      interpGenome,
      liveEval,
      probeProgress: currentProbeProgress,
      liveProbeSpeed,
    };
  }

  return {
    root,
    defaultCameraPos: new THREE.Vector3(0.4, 11.4, 13.8),
    defaultTarget: new THREE.Vector3(-0.3, 0.0, 0.4),
    update,
  };
}
