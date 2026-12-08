import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { runRelay5GSimulation, MEME_NAMES } from './solvers/relay5gDrLMaSolver.js';
import { runAeroWingSimulation } from './solvers/aeroWingSolver.js';
import { runSpaceMissionSimulation } from './solvers/spaceMissionSolver.js';
import { createRelay5GScene } from './scenes/relay5gScene.js';
import { createWingScene } from './scenes/wingScene.js';
import { createSpaceScene } from './scenes/spaceScene.js';
import {
  drawConvergenceChart,
  drawAirfoilSectionChart,
  drawSpaceVelocityProfileChart,
  drawDrlKrigingTelemetryChart,
} from './ui/telemetryCharts.js';

const viewportEl = document.getElementById('viewport-container');
const canvasEl = document.getElementById('webgl-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas: canvasEl,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(viewportEl.clientWidth, viewportEl.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const relayBg = new THREE.Color(0x040915);
const wingBg = new THREE.Color(0x050b17);
const spaceBg = new THREE.Color(0x02040a);

const camera = new THREE.PerspectiveCamera(
  44,
  viewportEl.clientWidth / viewportEl.clientHeight,
  0.1,
  180
);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxDistance = 46;
controls.minDistance = 4;

let seedCounter = 42;
let relay5gData = runRelay5GSimulation(seedCounter, 65);
let wingData = null;
let spaceData = null;

const relay5gScene = createRelay5GScene();
const wingScene = createWingScene();
const spaceScene = createSpaceScene();

scene.add(relay5gScene.root);
scene.add(wingScene.root);
scene.add(spaceScene.root);

const urlProto = new URLSearchParams(window.location.search).get('proto');
const initialProto = ['5g', 'wing', 'space'].includes(urlProto) ? urlProto : '5g';

const state = {
  activeProto: initialProto,
  viewMode: 'both',
  playing: true,
  speed: 0.75,
  genFloat: 0.0,
};

function ensureSimData(proto) {
  if (proto === 'wing' && !wingData) wingData = runAeroWingSimulation(seedCounter, 80);
  if (proto === 'space' && !spaceData) spaceData = runSpaceMissionSimulation(seedCounter + 46, 80);
}

function getCurrentSim() {
  ensureSimData(state.activeProto);
  if (state.activeProto === '5g') return relay5gData;
  return state.activeProto === 'wing' ? wingData : spaceData;
}

function resetCameraForActiveProto() {
  const targetScene =
    state.activeProto === '5g' ? relay5gScene : state.activeProto === 'wing' ? wingScene : spaceScene;
  const aspect = viewportEl.clientWidth / Math.max(1, viewportEl.clientHeight);
  const zoomFactor = aspect < 1.25 ? Math.min(1.5, 1.25 / Math.max(0.62, aspect)) : 1.0;

  const offset = targetScene.defaultCameraPos.clone().sub(targetScene.defaultTarget).multiplyScalar(zoomFactor);
  camera.position.copy(targetScene.defaultTarget).add(offset);
  controls.target.copy(targetScene.defaultTarget).add(new THREE.Vector3(0, 0.25, 0));
  controls.update();
}

const firstCardHeading = document.querySelectorAll('.panel-card .card-header h3')[0];
const secondCardHeading = document.querySelectorAll('.panel-card .card-header h3')[1];

function switchPrototype(proto) {
  ensureSimData(proto);
  state.activeProto = proto;
  state.genFloat = 0;

  relay5gScene.root.visible = proto === '5g';
  wingScene.root.visible = proto === 'wing';
  spaceScene.root.visible = proto === 'space';
  scene.background = proto === '5g' ? relayBg : proto === 'wing' ? wingBg : spaceBg;

  document.getElementById('tab-5g').classList.toggle('active', proto === '5g');
  document.getElementById('tab-wing').classList.toggle('active', proto === 'wing');
  document.getElementById('tab-space').classList.toggle('active', proto === 'space');

  const sim = getCurrentSim();
  const slider = document.getElementById('gen-slider');
  slider.max = String(sim.history.length - 1);
  slider.value = '0';

  if (firstCardHeading) {
    firstCardHeading.textContent =
      proto === '5g'
        ? 'Cobertura 5G SINR (%)'
        : proto === 'wing'
        ? 'Evolução da Aerodinâmica (L/D)'
        : 'Curva de Convergência (Δv)';
  }
  if (secondCardHeading) {
    secondCardHeading.textContent =
      proto === '5g'
        ? 'Política Neural RL π(a|s) & Erro Kriging'
        : proto === 'wing'
        ? 'Corte 2D do Aerofólio (Laser PIV)'
        : 'Velocidade da Sonda V(s) nos Estilingues';
  }
  document.getElementById('landscape-tag').textContent =
    proto === '5g' ? 'Q-Learning + GP' : proto === 'wing' ? 'Perfil Seccional' : 'km/s ao vivo';
  document.getElementById('metrics-title').textContent =
    proto === '5g'
      ? 'Telemetria 3ª Geração (DRL-MA + Kriging)'
      : proto === 'wing'
      ? 'Forças & Geometria da Asa'
      : 'Evolução dos Parâmetros & Velocidade';

  renderLegendStrip();
  resetCameraForActiveProto();
  syncUI(null, 0);
}

function renderLegendStrip() {
  const el = document.getElementById('scene-legend');
  if (state.activeProto === '5g') {
    el.innerHTML = `
      <span class="leg-item"><i class="leg-swatch" style="background:#10b981"></i>Visada 5G Limpa (LOS)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f43f5e"></i>Sombra Montanha (NLOS)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#facc15"></i>Malha Backhaul</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#38bdf8"></i>Feixe Phased-Array</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f97316"></i>AG Puro</span>
    `;
  } else if (state.activeProto === 'wing') {
    el.innerHTML = `
      <span class="leg-item"><i class="leg-swatch" style="background:#10b981"></i>↑ Sustentação (L)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f43f5e"></i>→ Arrasto / Stall</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#38bdf8"></i>Fluxo CFD</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#6ee7b7"></i>Laser PIV</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f97316"></i>AG Puro</span>
    `;
  } else {
    el.innerHTML = `
      <span class="leg-item"><i class="leg-swatch" style="background:#3b82f6"></i>14 km/s (Lento)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#facc15"></i>34 km/s (Vênus+Terra)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#10b981"></i>45 km/s (Júpiter!)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#6366f1"></i>Rastro Evolutivo</span>
    `;
  }
}

const convCanvas = document.getElementById('convergence-canvas');
const landCanvas = document.getElementById('landscape-canvas');
const bannerEl = document.getElementById('phase-banner');
const pillEl = document.getElementById('phase-pill');
const genBadgeEl = document.getElementById('gen-badge');
const phaseTitleEl = document.getElementById('phase-title');
const phaseDetailEl = document.getElementById('phase-detail');
const metricsGridEl = document.getElementById('metrics-grid');
const subbarsEl = document.getElementById('subbars-container');
const gainBadgeEl = document.getElementById('gain-badge');
const sliderEl = document.getElementById('gen-slider');

const RELAY_PHASE_LABELS = {
  exploration: 'FASE 1 • CALIBRANDO KRIGING GP',
  local_trap: '⚠️ SOMBRA TOPOGRÁFICA (NLOS)',
  escape_jump: '⚡ SUBIDA DE CRISTA (VISADA LOS!)',
  local_search: '🧠 REFINAMENTO RL + KRIGING UCB',
  converged: '🏆 COBERTURA 5G 3D CERTIFICADA!',
};

const WING_PHASE_LABELS = {
  exploration: 'ETAPA 1 • PERFIL GROSSO',
  local_trap: '⚠️ ESTAGNAÇÃO / PERDA POR STALL',
  escape_jump: '⚡ TENTATIVA OUSADA (TRANSIÇÃO)',
  local_search: '📈 REPARO PELA BUSCA LOCAL!',
  converged: '🏆 ASA SUPERCRÍTICA LAMINAR!',
};

const SPACE_PHASE_LABELS = {
  exploration: 'ETAPA 1 • PARTIDA BRUTA',
  local_trap: 'ETAPA 2 • MÍNIMO LOCAL',
  escape_jump: 'ETAPA 3 • MERGULHO EM VÊNUS',
  local_search: 'ETAPA 4 • CONSTRUINDO ESTILINGUES',
  converged: '🏆 VELOCIDADE MÁXIMA!',
};

function syncUI(liveInfo = null, elapsed = 0) {
  const sim = getCurrentSim();
  const maxGen = sim.history.length - 1;
  const genIdx = Math.min(maxGen, Math.max(0, Math.floor(state.genFloat)));
  const frame = sim.history[genIdx];
  if (!frame) return;

  sliderEl.value = String(genIdx);
  genBadgeEl.textContent = `Geração ${genIdx} / ${maxGen}`;

  const labelsMap =
    state.activeProto === '5g'
      ? RELAY_PHASE_LABELS
      : state.activeProto === 'wing'
      ? WING_PHASE_LABELS
      : SPACE_PHASE_LABELS;
  bannerEl.className = `phase-banner phase-${frame.phase}`;
  pillEl.textContent = labelsMap[frame.phase] || 'EVOLUÇÃO';
  phaseTitleEl.textContent = frame.phaseTitle;
  phaseDetailEl.textContent = frame.phaseDetail;

  drawConvergenceChart(convCanvas, sim, state.genFloat, state.activeProto);

  if (state.activeProto === '5g') {
    const m = liveInfo?.liveEval || frame.bestMem;
    const ga = frame.bestGA;
    drawDrlKrigingTelemetryChart(landCanvas, sim, state.genFloat);

    const diffPts = m.coveragePct - ga.coveragePct;
    gainBadgeEl.textContent = `+${diffPts.toFixed(1)} pts vs AG`;

    const shortMeme = ['M1: Crista LOS', 'M2: SINR & Feixe', 'M3: Kriging UCB'][frame.chosenMeme] || 'Kriging';
    metricsGridEl.innerHTML = `
      <div class="metric-box">
        <div class="metric-label">Cobertura 5G (SINR ≥ 8,5 dB)</div>
        <div class="metric-val" style="color:#34d399">${m.coveragePct.toFixed(1)}%</div>
        <div class="metric-sub">AG Puro: <span style="color:#fb923c">${ga.coveragePct.toFixed(1)}%</span></div>
      </div>
      <div class="metric-box">
        <div class="metric-label">SINR Médio &amp; Linha Visada</div>
        <div class="metric-val" style="color:#38bdf8">${m.avgSinrDb.toFixed(1)} <small>dB</small></div>
        <div class="metric-sub">Visada Limpa LOS: ${m.losPct.toFixed(0)}%</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Erro Surrogate Kriging (GP)</div>
        <div class="metric-val" style="color:#fbbf24">±${frame.surrogateRmse.toFixed(1)}%</div>
        <div class="metric-sub">Amostras GP: ${frame.surrogateSize} avaliações</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Decisão Rede Neural RL</div>
        <div class="metric-val" style="color:#e9d5ff; font-size:13.5px">${shortMeme}</div>
        <div class="metric-sub">Entropia Pop: ${Math.round(frame.diversity * 100)}%</div>
      </div>
    `;

    const p0 = Math.round((frame.memeProbs[0] || 0.33) * 100);
    const p1 = Math.round((frame.memeProbs[1] || 0.33) * 100);
    const p2 = Math.round((frame.memeProbs[2] || 0.34) * 100);
    const gpConf = Math.max(8, Math.min(100, Math.round((1 - frame.surrogateRmse / 16.0) * 100)));

    subbarsEl.innerHTML = `
      <div class="bar-row">
        <div class="bar-head"><span>π_RL(Meme 1: Subida Crista LOS)</span><span>${p0}% (${frame.memeCounts[0]}x)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${p0}%; background:#38bdf8"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>π_RL(Meme 2: Alinhar Feixe &amp; SINR)</span><span>${p1}% (${frame.memeCounts[1]}x)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${p1}%; background:#c084fc"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>π_RL(Meme 3: Busca Local Kriging IA)</span><span>${p2}% (${frame.memeCounts[2]}x)</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${p2}%; background:#10b981"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>Precisão do Modelo Substituto Kriging</span><span>${gpConf}%</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${gpConf}%; background:linear-gradient(90deg,#f59e0b,#10b981)"></div></div>
      </div>
    `;
  } else if (state.activeProto === 'wing') {
    const m = liveInfo?.liveAero || frame.bestMem;
    const gVec = liveInfo?.interpGenome || frame.bestMem.genome;
    const deltaLD = liveInfo?.liveDeltaLD ?? frame.deltaLD ?? 0;
    const ga = frame.bestGA;

    drawAirfoilSectionChart(landCanvas, gVec, m, ga.genome, elapsed);

    const losing = deltaLD < -0.06;
    gainBadgeEl.textContent = losing
      ? `📉 Perda Local (${deltaLD.toFixed(1)} L/D)`
      : `L/D: ${m.liftToDrag.toFixed(1)} (AG: ${ga.liftToDrag.toFixed(1)})`;

    metricsGridEl.innerHTML = `
      <div class="metric-box">
        <div class="metric-label">Eficiência Aerodinâmica (L/D)</div>
        <div class="metric-val" style="color:${losing ? '#fb7185' : '#34d399'}">${m.liftToDrag.toFixed(1)} ${losing ? '↓' : '↑'}</div>
        <div class="metric-sub">AG Puro: <span style="color:#fb923c">${ga.liftToDrag.toFixed(1)}</span></div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Arrasto Aerodinâmico (→ D)</div>
        <div class="metric-val" style="color:${m.dragCounts > 35 ? '#fb7185' : '#38bdf8'}">${m.dragCounts.toFixed(1)} <small>cts</small></div>
        <div class="metric-sub">AG Puro: ${ga.dragCounts.toFixed(1)} cts</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Enflecamento / Washout</div>
        <div class="metric-val" style="color:#a7f3d0">${gVec[0].toFixed(1)}°</div>
        <div class="metric-sub">Torção Ponta: ${gVec[2].toFixed(1)}°</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Vórtice Induzido de Ponta</div>
        <div class="metric-val" style="color:${m.vortexStrength < 0.22 ? '#34d399' : '#fbbf24'}">${Math.round(m.vortexStrength * 100)}%</div>
        <div class="metric-sub">Sharklet: ${gVec[1].toFixed(2)} m</div>
      </div>
    `;

    const sweepPct = Math.round((gVec[0] / 32) * 100);
    const twistGoodPct = Math.max(5, Math.min(100, Math.round(((2.5 - gVec[2]) / 6.8) * 100)));
    const wingletPct = Math.round((gVec[1] / 1.35) * 100);
    const laminarPct = Math.max(5, Math.min(100, Math.round((1 - m.separationLevel) * 100)));

    subbarsEl.innerHTML = `
      <div class="bar-row">
        <div class="bar-head"><span>1. Enflecamento (Corta Choque)</span><span>${gVec[0].toFixed(1)}°</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${sweepPct}%; background:#38bdf8"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>2. Torção Washout (Evita Stall Ponta)</span><span>${gVec[2].toFixed(1)}°</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${twistGoodPct}%; background:${m.tipStallLevel > 0.3 ? '#f43f5e' : '#22d3ee'}"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>3. Sharklet / Winglet (Corta Vórtice)</span><span>${gVec[1].toFixed(2)} m</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${wingletPct}%; background:#10b981"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>4. Qualidade do Escoamento Laminar</span><span>${laminarPct}%</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${laminarPct}%; background:linear-gradient(90deg,#f43f5e,#facc15,#10b981)"></div></div>
      </div>
    `;
  } else {
    const m = liveInfo?.liveEval || frame.bestMem;
    const gVec = liveInfo?.interpGenome || frame.bestMem.genome;
    const ga = frame.bestGA;
    const probeProg = liveInfo?.probeProgress ?? 0;

    drawSpaceVelocityProfileChart(landCanvas, m, ga, probeProg);

    gainBadgeEl.textContent = `V_pico: ${m.peakVelocityKmS.toFixed(1)} km/s`;

    metricsGridEl.innerHTML = `
      <div class="metric-box">
        <div class="metric-label">Velocidade Pico da Sonda</div>
        <div class="metric-val" style="color:#34d399">${m.peakVelocityKmS.toFixed(1)} <small>km/s</small></div>
        <div class="metric-sub">AG Puro: <span style="color:#fb923c">${ga.peakVelocityKmS.toFixed(1)} km/s</span></div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Velocidade Final (Saturno)</div>
        <div class="metric-val" style="color:#facc15">${m.arrivalVelocityKmS.toFixed(1)} <small>km/s</small></div>
        <div class="metric-sub">Ganho Grátis: +${m.gravityGainKmS.toFixed(1)} km/s</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Combustível Gasto (Δv)</div>
        <div class="metric-val" style="color:#38bdf8">${m.deltaV.toFixed(2)} <small>km/s</small></div>
        <div class="metric-sub">AG Puro: ${ga.deltaV.toFixed(2)} km/s</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Estilingues Construídos</div>
        <div class="metric-val" style="color:#a7f3d0">${m.activeSlingshots} / 3</div>
        <div class="metric-sub">Vênus • Terra • Júpiter</div>
      </div>
    `;

    const thetaPct = Math.round(((gVec[0] + 55) / 100) * 100);
    const divePct = Math.round(((1.06 - gVec[1]) / (1.06 - 0.68)) * 100);
    const vPct = Math.round(m.effVenus * 100);
    const ePct = Math.round(m.effEarth * 100);
    const jPct = Math.round(m.effJupiter * 100);

    subbarsEl.innerHTML = `
      <div class="bar-row">
        <div class="bar-head"><span>1. Janela de Partida (θ₀)</span><span>${gVec[0].toFixed(1)}°</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${thetaPct}%; background:#38bdf8"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>2. Mergulho Solar (Periélio → Vênus)</span><span>${gVec[1].toFixed(2)} UA</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${divePct}%; background:#fde047"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>3. Estilingue Vênus + Terra</span><span>${vPct}% / ${ePct}%</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((vPct + ePct) / 2)}%; background:linear-gradient(90deg,#fde047,#38bdf8)"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-head"><span>4. Catapulta Júpiter (Deflexão ${m.jupiterDeflectDeg}°)</span><span>${jPct}%</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${jPct}%; background:linear-gradient(90deg,#f59e0b,#10b981)"></div></div>
      </div>
    `;
  }
}

document.getElementById('tab-5g').addEventListener('click', () => switchPrototype('5g'));
document.getElementById('tab-wing').addEventListener('click', () => switchPrototype('wing'));
document.getElementById('tab-space').addEventListener('click', () => switchPrototype('space'));

document.querySelectorAll('#view-mode-group .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#view-mode-group .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.viewMode = btn.dataset.view;
  });
});

document.getElementById('btn-reset-cam').addEventListener('click', resetCameraForActiveProto);

const playBtn = document.getElementById('btn-play');
function setPlaying(p) {
  state.playing = p;
  playBtn.textContent = p ? '⏸ Pausar' : '▶ Reproduzir';
}

playBtn.addEventListener('click', () => {
  const sim = getCurrentSim();
  if (!state.playing && state.genFloat >= sim.history.length - 1) state.genFloat = 0;
  setPlaying(!state.playing);
});

document.getElementById('btn-prev').addEventListener('click', () => {
  setPlaying(false);
  state.genFloat = Math.max(0, Math.floor(state.genFloat) - 1);
  syncUI(null, performance.now() / 1000);
});

document.getElementById('btn-next').addEventListener('click', () => {
  setPlaying(false);
  const maxG = getCurrentSim().history.length - 1;
  state.genFloat = Math.min(maxG, Math.floor(state.genFloat) + 1);
  syncUI(null, performance.now() / 1000);
});

document.getElementById('btn-reseed').addEventListener('click', () => {
  seedCounter += 19;
  if (state.activeProto === '5g') {
    relay5gData = runRelay5GSimulation(seedCounter, 65);
  } else if (state.activeProto === 'wing') {
    wingData = runAeroWingSimulation(seedCounter, 80);
  } else {
    spaceData = runSpaceMissionSimulation(seedCounter + 46, 80);
  }
  state.genFloat = 0;
  setPlaying(true);
  syncUI();
});

sliderEl.addEventListener('input', (e) => {
  setPlaying(false);
  state.genFloat = Number(e.target.value);
  syncUI(null, performance.now() / 1000);
});

document.getElementById('speed-select').addEventListener('change', (e) => {
  state.speed = Number(e.target.value);
});

document.querySelectorAll('.milestone-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sim = getCurrentSim();
    const maxG = sim.history.length - 1;
    const esc = sim.escapeGeneration || 18;
    const t = btn.dataset.jump;

    if (t === 'start') state.genFloat = 0;
    else if (t === 'trap') state.genFloat = state.activeProto === 'wing' ? 19 : Math.max(6, esc - 5);
    else if (t === 'escape') state.genFloat = state.activeProto === 'wing' ? 31 : Math.min(maxG - 5, esc + 1);
    else if (t === 'refine') state.genFloat = state.activeProto === 'wing' ? 40 : Math.min(maxG - 10, esc + 14);
    else if (t === 'optimum') state.genFloat = maxG;

    setPlaying(true);
    syncUI(null, performance.now() / 1000);
  });
});

window.addEventListener('resize', () => {
  const w = viewportEl.clientWidth;
  const h = viewportEl.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  syncUI(null, performance.now() / 1000);
});

let lastTime = performance.now();
let uiFrameSkip = 0;

switchPrototype(initialProto);

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const elapsed = now / 1000;

  const sim = getCurrentSim();
  const maxGen = sim.history.length - 1;

  if (state.playing) {
    state.genFloat += dt * state.speed * 2.0;
    if (state.genFloat >= maxGen) {
      state.genFloat = maxGen;
      setPlaying(false);
    }
  }

  let liveInfo = null;
  if (state.activeProto === '5g') {
    liveInfo = relay5gScene.update(sim.history, state.genFloat, state.viewMode, elapsed);
  } else if (state.activeProto === 'wing') {
    liveInfo = wingScene.update(sim.history, state.genFloat, state.viewMode, elapsed);
  } else {
    liveInfo = spaceScene.update(sim.history, state.genFloat, state.viewMode, elapsed);
  }

  uiFrameSkip = (uiFrameSkip + 1) % 3;
  if (uiFrameSkip === 0) {
    syncUI(liveInfo, elapsed);
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
