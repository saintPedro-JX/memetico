import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { runRelay5GSimulation } from './solvers/relay5gDrLMaSolver.js';
import { createRelay5GScene } from './scenes/relay5gScene.js';
import { drawConvergenceChart, drawDrlKrigingTelemetryChart } from './ui/telemetryCharts.js';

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
scene.background = new THREE.Color(0x040915);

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
const relay5gScene = createRelay5GScene();
scene.add(relay5gScene.root);

const state = { viewMode: 'both', playing: true, speed: 0.75, genFloat: 0.0 };

function getCurrentSim() { return relay5gData; }

function resetCameraForActiveProto() {
  const aspect = viewportEl.clientWidth / Math.max(1, viewportEl.clientHeight);
  const zoomFactor = aspect < 1.25 ? Math.min(1.5, 1.25 / Math.max(0.62, aspect)) : 1.0;
  const offset = relay5gScene.defaultCameraPos.clone().sub(relay5gScene.defaultTarget).multiplyScalar(zoomFactor);
  camera.position.copy(relay5gScene.defaultTarget).add(offset);
  controls.target.copy(relay5gScene.defaultTarget).add(new THREE.Vector3(0, 0.25, 0));
  controls.update();
}

function renderLegendStrip() {
  const el = document.getElementById('scene-legend');
  if (el) {
    el.innerHTML = `
      <span class="leg-item"><i class="leg-swatch" style="background:#10b981"></i>Visada 5G Limpa (LOS)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f43f5e"></i>Sombra Montanha (NLOS)</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#facc15"></i>Malha Backhaul</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#38bdf8"></i>Feixe Phased-Array</span>
      <span class="leg-item"><i class="leg-swatch" style="background:#f97316"></i>AG Puro</span>
    `;
  } else { el.innerHTML = ''; }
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

function syncUI(liveInfo = null, elapsed = 0) {
  const sim = getCurrentSim();
  const maxGen = sim.history.length - 1;
  const genIdx = Math.min(maxGen, Math.max(0, Math.floor(state.genFloat)));
  const frame = sim.history[genIdx];
  if (!frame) return;

  sliderEl.value = String(genIdx);
  genBadgeEl.textContent = `Geração ${genIdx} / ${maxGen}`;


  const labelsMap = RELAY_PHASE_LABELS;
  bannerEl.className = `phase-banner phase-${frame.phase}`;
  pillEl.textContent = labelsMap[frame.phase] || 'EVOLUÇÃO';
  phaseTitleEl.textContent = frame.phaseTitle;
  phaseDetailEl.textContent = frame.phaseDetail;

  drawConvergenceChart(convCanvas, sim, state.genFloat, '5g');


  {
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
  }
}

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
  relay5gData = runRelay5GSimulation(seedCounter, 65);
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
    else if (t === 'trap') state.genFloat = Math.max(6, esc - 5);
    else if (t === 'escape') state.genFloat = Math.min(maxG - 5, esc + 1);
    else if (t === 'refine') state.genFloat = Math.min(maxG - 10, esc + 14);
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

renderLegendStrip();
resetCameraForActiveProto();
syncUI(null, 0);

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

  const liveInfo = relay5gScene.update(sim.history, state.genFloat, state.viewMode, elapsed);

  uiFrameSkip = (uiFrameSkip + 1) % 3;
  if (uiFrameSkip === 0) syncUI(liveInfo, elapsed);

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
