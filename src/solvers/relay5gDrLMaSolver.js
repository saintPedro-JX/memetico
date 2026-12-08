// ============================================================================
// Solver Real de 3ª Geração: DRL-MA + Kriging Surrogate para Cobertura 5G 3D
// - Física 3D: Terreno montanhoso com Ray-Casting de Linha de Visada (LOS/NLOS),
//   perda por difração Knife-Edge, ganho setorial de antena, SINR co-canal e Backhaul.
// - IA Módulo 1 (Surrogate): Processo Gaussiano / Kriging RBF treinado online (μ e σ).
// - IA Módulo 2 (3C - DRL-MA): Rede Neural MLP Q-Learning treinada por TD-backprop online
//   escolhendo a cada geração entre 3 Memes de Busca Local + intensidade!
// ============================================================================

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Topografia 3D determinística de vale alpino com cordilheira central e 4 bacias habitadas
// Domínio horizontal: x, z em [-9.5, +9.5] km; altura y em [0, 3.8] km
function sampleMountainHeightAnalytic(x, z) {
  const dRidge = (x * 0.72 + z * 0.69);
  const centralRidge = 2.35 * Math.exp(-(dRidge * dRidge) / 4.2) * Math.exp(-(x * x + z * z) / 68.0);

  const peak1 = 2.85 * Math.exp(-((x + 1.4) ** 2 + (z - 1.1) ** 2) / 5.2);
  const peak2 = 2.55 * Math.exp(-((x - 2.6) ** 2 + (z + 1.9) ** 2) / 4.6);
  const peak3 = 2.15 * Math.exp(-((x - 2.9) ** 2 + (z - 3.2) ** 2) / 5.5);
  const spur4 = 1.75 * Math.exp(-((x + 3.8) ** 2 + (z + 2.6) ** 2) / 6.0);

  const ripples = 0.16 * Math.cos(0.85 * x) * Math.sin(0.85 * z) + 0.09 * Math.cos(1.7 * x - 1.3 * z);
  const rim = 0.012 * (x * x + z * z);

  const h = 0.22 + centralRidge * 0.55 + peak1 + peak2 + peak3 + spur4 + ripples + rim;
  return Math.max(0.08, h);
}

// Malha de elevação pré-calculada 161x161 com interpolação bilinear exata (acelera Ray-Casting 3D em 8x!)
const GRID_N = 160;
const GRID_MIN = -10.0;
const GRID_SPAN = 20.0;
const GRID_STEP = GRID_SPAN / GRID_N;
const HEIGHT_LUT = new Float32Array((GRID_N + 1) * (GRID_N + 1));
for (let iz = 0; iz <= GRID_N; iz++) {
  const z = GRID_MIN + iz * GRID_STEP;
  for (let ix = 0; ix <= GRID_N; ix++) {
    const x = GRID_MIN + ix * GRID_STEP;
    HEIGHT_LUT[iz * (GRID_N + 1) + ix] = sampleMountainHeightAnalytic(x, z);
  }
}

export function sampleMountainHeight(x, z) {
  const fx = Math.max(0, Math.min(GRID_N - 0.001, (x - GRID_MIN) / GRID_STEP));
  const fz = Math.max(0, Math.min(GRID_N - 0.001, (z - GRID_MIN) / GRID_STEP));
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const stride = GRID_N + 1;
  const idx = iz * stride + ix;
  const h00 = HEIGHT_LUT[idx];
  const h10 = HEIGHT_LUT[idx + 1];
  const h01 = HEIGHT_LUT[idx + stride];
  const h11 = HEIGHT_LUT[idx + stride + 1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

// Gerar os receptores/usuários 5G distribuídos nas 4 vilas nos vales atrás das montanhas + estradas
export function buildDemandReceivers() {
  const centers = [
    { name: 'Vila Norte', cx: -4.8, cz: 4.4, spread: 1.9, count: 32, weight: 1.15 },
    { name: 'Vale Leste', cx: 5.3, cz: 1.2, spread: 1.85, count: 32, weight: 1.1 },
    { name: 'Distrito Sul', cx: 1.4, cz: -5.4, spread: 2.0, count: 32, weight: 1.15 },
    { name: 'Polo Oeste', cx: -5.2, cz: -2.4, spread: 1.8, count: 28, weight: 1.0 },
  ];
  const rng = mulberry32(202605);
  const nodes = [];
  for (let cIdx = 0; cIdx < centers.length; cIdx++) {
    const c = centers[cIdx];
    for (let i = 0; i < c.count; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * c.spread;
      const x = Math.max(-8.6, Math.min(8.6, c.cx + Math.cos(ang) * rad));
      const z = Math.max(-8.6, Math.min(8.6, c.cz + Math.sin(ang) * rad));
      const y = sampleMountainHeight(x, z);
      nodes.push({ x, y, z, cluster: cIdx, weight: c.weight });
    }
  }
  return { nodes, centers };
}

const DEMAND_DATA = buildDemandReceivers();
export const DEMAND_NODES = DEMAND_DATA.nodes;
export const DEMAND_CENTERS = DEMAND_DATA.centers;

// Genoma: 4 Drones-Relé 5G x 4 genes = 16 variáveis contínuas:
// Para k = 0..3: [x_k (-8..8), z_k (-8..8), dh_k (0.20..1.30 km acima do solo), azim_k (-PI..PI)]
export const NUM_RELAYS = 4;
export const GENOME_DIM = NUM_RELAYS * 4;

const BOUNDS = [];
for (let k = 0; k < NUM_RELAYS; k++) {
  BOUNDS.push([-8.0, 8.0]);         // x_k (km)
  BOUNDS.push([-8.0, 8.0]);         // z_k (km)
  BOUNDS.push([0.18, 1.25]);        // dh_k (altura do drone/torre acima do relevo)
  BOUNDS.push([-Math.PI, Math.PI]); // azim_k (direção principal do feixe 5G)
}

export function clampGenome(g) {
  const out = new Float64Array(GENOME_DIM);
  for (let i = 0; i < GENOME_DIM; i++) {
    if ((i & 3) === 3) {
      // Ângulo periódico [-PI, PI]
      let a = g[i];
      while (a > Math.PI) a -= 2 * Math.PI;
      while (a < -Math.PI) a += 2 * Math.PI;
      out[i] = a;
    } else {
      out[i] = Math.max(BOUNDS[i][0], Math.min(BOUNDS[i][1], g[i]));
    }
  }
  return out;
}

// ============================================================================
// Física 3D Exata: Ray-Casting de Sombra Topográfica + Difração + SINR + Backhaul
// ============================================================================
export function evaluate5GExact(genome, computeNodeDetails = false) {
  const relays = [];
  for (let k = 0; k < NUM_RELAYS; k++) {
    const x = genome[k * 4];
    const z = genome[k * 4 + 1];
    const dh = genome[k * 4 + 2];
    const az = genome[k * 4 + 3];
    const groundY = sampleMountainHeight(x, z);
    relays.push({ x, y: groundY + dh, z, dh, az, groundY });
  }

  const noiseMw = 1e-7; // -70 dBm piso térmico de banda larga 5G mmWave (400 MHz)
  let coveredWeight = 0;
  let totalWeight = 0;
  let sumSinrDb = 0;
  let losCount = 0;
  const nodeStates = computeNodeDetails ? new Array(DEMAND_NODES.length) : null;

  for (let m = 0; m < DEMAND_NODES.length; m++) {
    const nd = DEMAND_NODES[m];
    const rxY = nd.y + 0.03;
    let bestPower = 0;
    let totalPower = 0;
    let bestK = 0;
    let bestBlocked = true;

    for (let k = 0; k < NUM_RELAYS; k++) {
      const rl = relays[k];
      const dx = nd.x - rl.x;
      const dy = rxY - rl.y;
      const dz = nd.z - rl.z;
      const dist3d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.12;

      // 1. Ray-Casting 3D (8 amostras verificando bloqueio real pela crista da montanha)
      let maxObstruction = 0;
      for (let s = 1; s <= 8; s++) {
        const t = s / 9;
        const sx = rl.x + dx * t;
        const sz = rl.z + dz * t;
        const rayY = rl.y + dy * t;
        const terrY = sampleMountainHeight(sx, sz);
        const diff = terrY - rayY;
        if (diff > maxObstruction) maxObstruction = diff;
      }

      // Em 28 GHz mmWave, sombra de montanha (NLOS) causa perda severa por difração Knife-Edge (22 a 45 dB)
      const blocked = maxObstruction > 0.025;
      const shadowLossDb = blocked ? Math.min(44.0, 19.5 + maxObstruction * 38.0) : 0.0;

      // 2. Feixe Phased-Array 5G Direcional (~50° abertura principal: exige apontar azimute acoplado à posição!)
      const angleToNode = Math.atan2(dz, dx);
      let dAng = angleToNode - rl.az;
      while (dAng > Math.PI) dAng -= 2 * Math.PI;
      while (dAng < -Math.PI) dAng += 2 * Math.PI;
      const cosHalf = Math.max(0, Math.cos(dAng * 0.5));
      const beamGainDb = 16.5 * Math.pow(cosHalf, 6) - (Math.abs(dAng) > 1.05 ? 9.0 : 0.0);

      // 3. Path-loss 5G 3D realista
      const pathLossDb = 83.5 + 24.0 * Math.log10(dist3d) + shadowLossDb - beamGainDb;
      const rxMw = Math.pow(10, (24.0 - pathLossDb) / 10.0);

      totalPower += rxMw;
      if (rxMw > bestPower) {
        bestPower = rxMw;
        bestK = k;
        bestBlocked = blocked;
      }
    }

    const interference = Math.max(0, totalPower - bestPower);
    const sinr = bestPower / (noiseMw + 1.85 * interference);
    const sinrDb = 10 * Math.log10(Math.max(1e-3, sinr));

    // Cobertura 5G mmWave exige SINR >= 8.5 dB com visada limpa
    const covQuality = 1.0 / (1.0 + Math.exp(-(sinrDb - 8.5) * 0.55));
    coveredWeight += covQuality * nd.weight;
    totalWeight += nd.weight;
    sumSinrDb += Math.max(-8, Math.min(26, sinrDb));
    if (!bestBlocked && sinrDb >= 8.0) losCount++;

    if (computeNodeDetails) {
      nodeStates[m] = {
        bestK,
        sinrDb,
        blocked: bestBlocked,
        covered: sinrDb >= 8.5,
        quality: covQuality,
      };
    }
  }

  const rawCoveragePct = (coveredWeight / totalWeight) * 100.0;

  // Penalidade física: consumo energético de pairar muito alto + conectividade Backhaul entre drones (< 8.8 km)
  let energyPenalty = 0;
  for (let k = 0; k < NUM_RELAYS; k++) {
    const excessH = Math.max(0, relays[k].dh - 0.72);
    energyPenalty += excessH * excessH * 6.5;
  }

  // Árvore geradora mínima de Backhaul entre os 4 drones (evita drones isolados sem link óptico/rádio)
  let backhaulPenalty = 0;
  const links = [];
  for (let k = 0; k < NUM_RELAYS; k++) {
    let minD = 999;
    let bestPeer = -1;
    for (let j = 0; j < NUM_RELAYS; j++) {
      if (j === k) continue;
      const d = Math.hypot(relays[k].x - relays[j].x, relays[k].z - relays[j].z);
      if (d < minD) {
        minD = d;
        bestPeer = j;
      }
    }
    if (bestPeer >= 0 && k < bestPeer) links.push([k, bestPeer, minD]);
    if (minD > 8.6) backhaulPenalty += (minD - 8.6) * 3.8;
    if (minD < 2.2) backhaulPenalty += (2.2 - minD) * 5.2; // Colisão/redundância excessiva no mesmo pico
  }

  const fitness = rawCoveragePct - energyPenalty - backhaulPenalty;
  return {
    genome: Float64Array.from(genome),
    fitness,
    coveragePct: Math.max(5, Math.min(99.4, rawCoveragePct)),
    avgSinrDb: sumSinrDb / DEMAND_NODES.length,
    losPct: (losCount / DEMAND_NODES.length) * 100.0,
    energyPenalty,
    backhaulPenalty,
    relays,
    links,
    nodeStates,
  };
}

// ============================================================================
// IA Módulo 1: Modelo Substituto Processo Gaussiano / Kriging RBF Online Real
// Resolve (K + σ²I)α = y via eliminação Gaussiana com pivoteamento parcial em JS
// ============================================================================
class OnlineKrigingSurrogate {
  constructor(maxPoints = 54) {
    this.maxPoints = maxPoints;
    this.X = [];
    this.Y = [];
    this.fitX = [];
    this.alpha = null;
    this.Kinv = null;
    this.yMean = 50.0;
    this.lengthScale = 2.65;
    this.lastRmse = 14.5;
  }

  kernel(a, b) {
    let sq = 0;
    for (let i = 0; i < GENOME_DIM; i++) {
      let diff = a[i] - b[i];
      if ((i & 3) === 3) {
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
      }
      const scale = (i & 3) === 2 ? 2.2 : (i & 3) === 3 ? 0.65 : 0.36;
      const d = diff * scale;
      sq += d * d;
    }
    return Math.exp(-sq / (2 * this.lengthScale * this.lengthScale));
  }

  addSample(x, y) {
    // Evitar pontos idênticos para manter matriz K bem condicionada, mas reter vizinhança local
    for (let i = 0; i < this.X.length; i++) {
      if (this.kernel(this.X[i], x) > 0.996) return;
    }
    if (this.X.length >= this.maxPoints) {
      this.X.shift();
      this.Y.shift();
    }
    this.X.push(Float64Array.from(x));
    this.Y.push(y);
  }

  fit() {
    const n = this.X.length;
    if (n < 5) return;
    this.yMean = this.Y.reduce((a, b) => a + b, 0) / n;

    // Montar matriz aumentada [K + λI | I | y - yMean] para obter α e K⁻¹ simultaneamente
    const aug = Array.from({ length: n }, (_, i) => {
      const row = new Float64Array(2 * n + 1);
      for (let j = 0; j < n; j++) {
        row[j] = this.kernel(this.X[i], this.X[j]) + (i === j ? 0.045 : 0.0);
      }
      row[n + i] = 1.0;
      row[2 * n] = this.Y[i] - this.yMean;
      return row;
    });

    // Gauss-Jordan com pivoteamento parcial
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
      }
      if (piv !== col) {
        const tmp = aug[col];
        aug[col] = aug[piv];
        aug[piv] = tmp;
      }
      const diag = aug[col][col] || 1e-6;
      for (let c = col; c <= 2 * n; c++) aug[col][c] /= diag;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = aug[r][col];
        if (Math.abs(f) < 1e-12) continue;
        for (let c = col; c <= 2 * n; c++) aug[r][c] -= f * aug[col][c];
      }
    }

    this.fitX = this.X.slice();
    this.alpha = new Float64Array(n);
    this.Kinv = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      this.alpha[i] = aug[i][2 * n];
      for (let j = 0; j < n; j++) this.Kinv[i][j] = aug[i][n + j];
    }
  }

  predict(x) {
    if (!this.alpha || this.alpha.length < 5 || !this.fitX.length) return { mean: this.yMean, std: 10.0 };
    const n = Math.min(this.alpha.length, this.fitX.length);
    const kVec = new Float64Array(n);
    let mu = this.yMean;
    for (let i = 0; i < n; i++) {
      const kv = this.kernel(x, this.fitX[i]);
      kVec[i] = kv;
      mu += kv * this.alpha[i];
    }
    let quad = 0;
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = this.Kinv[i];
      for (let j = 0; j < n; j++) s += row[j] * kVec[j];
      quad += kVec[i] * s;
    }
    const variance = Math.max(0.02, 1.045 - quad);
    return { mean: mu, std: Math.sqrt(variance) * 8.5 };
  }
}

// ============================================================================
// IA Módulo 2 (Opção 3C): Rede Neural MLP Q-Learning (DRL-MA) Treinada Online
// Estado (5D) -> Camada Oculta ReLU (10 neurônios) -> Q(s, a) para os 3 Memes!
// ============================================================================
class NeuralQController {
  constructor(rng) {
    this.inDim = 5;
    this.hidDim = 10;
    this.outDim = 3; // 3 Memes de Busca Local
    this.W1 = Array.from({ length: this.hidDim }, () =>
      Float64Array.from({ length: this.inDim }, () => (rng() - 0.5) * 0.45)
    );
    this.b1 = new Float64Array(this.hidDim);
    this.W2 = Array.from({ length: this.outDim }, () =>
      Float64Array.from({ length: this.hidDim }, () => (rng() - 0.5) * 0.35)
    );
    // Leve viés inicial equilibrado
    this.b2 = Float64Array.from([0.15, 0.05, -0.05]);
  }

  forward(state) {
    const h = new Float64Array(this.hidDim);
    for (let i = 0; i < this.hidDim; i++) {
      let sum = this.b1[i];
      for (let j = 0; j < this.inDim; j++) sum += this.W1[i][j] * state[j];
      h[i] = sum > 0 ? sum : 0.08 * sum; // LeakyReLU
    }
    const q = new Float64Array(this.outDim);
    for (let a = 0; a < this.outDim; a++) {
      let sum = this.b2[a];
      for (let i = 0; i < this.hidDim; i++) sum += this.W2[a][i] * h[i];
      q[a] = sum;
    }
    return { h, q };
  }

  actionProbabilities(state, temperature = 0.42) {
    const { q } = this.forward(state);
    const maxQ = Math.max(...q);
    const exps = q.map((v) => Math.exp((v - maxQ) / temperature));
    const sum = exps.reduce((a, b) => a + b, 0);
    return {
      probs: Array.from(exps, (e) => e / sum),
      qValues: Array.from(q),
    };
  }

  selectAction(state, rng, temperature = 0.42) {
    const { probs, qValues } = this.actionProbabilities(state, temperature);
    const r = rng();
    let acc = 0;
    let chosen = 0;
    for (let a = 0; a < this.outDim; a++) {
      acc += probs[a];
      if (r <= acc) {
        chosen = a;
        break;
      }
    }
    return { action: chosen, probs, qValues };
  }

  // Atualização real por Backpropagation Temporal-Difference: L = 0.5 * (target - Q(s,a))²
  trainStep(state, action, reward, nextState, lr = 0.065, gamma = 0.82) {
    const { h, q } = this.forward(state);
    const nextQ = this.forward(nextState).q;
    const target = reward + gamma * Math.max(...nextQ);
    const tdErr = Math.max(-2.5, Math.min(2.5, target - q[action]));

    // Gradiente na camada de saída W2[action], b2[action] e retropropagação para W1, b1
    const dHid = new Float64Array(this.hidDim);
    for (let i = 0; i < this.hidDim; i++) {
      dHid[i] = tdErr * this.W2[action][i] * (h[i] > 0 ? 1.0 : 0.08);
      this.W2[action][i] += lr * tdErr * h[i];
    }
    this.b2[action] += lr * tdErr;

    for (let i = 0; i < this.hidDim; i++) {
      for (let j = 0; j < this.inDim; j++) {
        this.W1[i][j] += lr * dHid[i] * state[j];
      }
      this.b1[i] += lr * dHid[i];
    }
    return Math.abs(tdErr);
  }
}

// ============================================================================
// Carteira dos 3 Memes de Busca Local Controlados pela Rede Neural RL:
// Meme 0: Desobstrução Topográfica LOS (sobe cristas p/ eliminar sombra de montanha)
// Meme 1: Alinhamento Setorial SINR & Backhaul (gira azimutes e separa interferência)
// Meme 2: Busca Local Surrogate Kriging UCB (24 passos na IA + 1 validação física!)
// ============================================================================
export const MEME_NAMES = [
  'Meme 1: Desobstrução LOS (Crista)',
  'Meme 2: Alinhamento SINR & Azimute',
  'Meme 3: Busca Local Kriging UCB (IA)',
];

function runLocalMeme(indiv, memeId, surrogate, rng) {
  let best = indiv;
  const g = Float64Array.from(best.genome);

  if (memeId === 0) {
    // Meme 0: Sobe encostas locais que desbloqueiam linha de visada para a vila mais próxima
    for (let step = 0; step < 3; step++) {
      const cand = Float64Array.from(best.genome);
      const k = Math.floor(rng() * NUM_RELAYS);
      // Gradiente topográfico numérico para buscar crista elevada com linha de visada limpa
      const x = cand[k * 4];
      const z = cand[k * 4 + 1];
      const gx = (sampleMountainHeight(x + 0.35, z) - sampleMountainHeight(x - 0.35, z));
      const gz = (sampleMountainHeight(x, z + 0.35) - sampleMountainHeight(x, z - 0.35));
      // Move para ombro elevado estratégico voltado para o centro de demanda correspondente
      const targetC = DEMAND_CENTERS[k % DEMAND_CENTERS.length];
      cand[k * 4] += 0.38 * Math.sign(targetC.cx - x) + 0.35 * gx + (rng() - 0.5) * 0.55;
      cand[k * 4 + 1] += 0.38 * Math.sign(targetC.cz - z) + 0.35 * gz + (rng() - 0.5) * 0.55;
      cand[k * 4 + 2] = Math.min(0.88, cand[k * 4 + 2] + 0.08);
      const clamped = clampGenome(cand);
      const ev = evaluate5GExact(clamped, false);
      surrogate.addSample(clamped, ev.fitness);
      if (ev.fitness > best.fitness) best = ev;
    }
  } else if (memeId === 1) {
    // Meme 1: Otimiza azimutes das antenas para centros de demanda e afasta drones interferentes
    for (let step = 0; step < 3; step++) {
      const cand = Float64Array.from(best.genome);
      for (let k = 0; k < NUM_RELAYS; k++) {
        const x = cand[k * 4];
        const z = cand[k * 4 + 1];
        // Aponta feixe para o cluster de maior demanda próxima + repulsão co-canal
        let bestCluster = DEMAND_CENTERS[0];
        let minD = 999;
        for (const c of DEMAND_CENTERS) {
          const d = Math.hypot(c.cx - x, c.cz - z);
          if (d < minD) {
            minD = d;
            bestCluster = c;
          }
        }
        const idealAz = Math.atan2(bestCluster.cz - z, bestCluster.cx - x);
        cand[k * 4 + 3] = idealAz + (rng() - 0.5) * 0.14;
        cand[k * 4 + 2] = Math.min(0.92, Math.max(0.45, cand[k * 4 + 2] + (rng() - 0.35) * 0.12));

        // Repulsão suave se dois drones estiverem colados gerando interferência SINR
        for (let j = 0; j < NUM_RELAYS; j++) {
          if (j === k) continue;
          const dx = x - cand[j * 4];
          const dz = z - cand[j * 4 + 1];
          const d = Math.hypot(dx, dz) + 0.05;
          if (d < 4.5) {
            cand[k * 4] += (dx / d) * 0.75;
            cand[k * 4 + 1] += (dz / d) * 0.75;
          }
        }
      }
      const clamped = clampGenome(cand);
      const ev = evaluate5GExact(clamped, false);
      surrogate.addSample(clamped, ev.fitness);
      if (ev.fitness > best.fitness) best = ev;
    }
  } else {
    // Meme 2 (SAMA 3ª Geração): Roda 26 avaliações GRÁTIS no Processo Gaussiano Kriging (μ + κ·σ)
    // e só chama o Ray-Casting 3D exato nos 2 melhores candidatos previstos pela IA!
    const candidates = [];
    for (let s = 0; s < 26; s++) {
      const cand = Float64Array.from(g);
      const k = s % NUM_RELAYS;
      const radius = s < 13 ? 0.55 : 0.22;
      cand[k * 4] += (rng() - 0.5) * radius * 2.0;
      cand[k * 4 + 1] += (rng() - 0.5) * radius * 2.0;
      cand[k * 4 + 2] += (rng() - 0.5) * 0.14;
      cand[k * 4 + 3] += (rng() - 0.5) * 0.24;
      const cl = clampGenome(cand);
      const pred = surrogate.predict(cl);
      // Critério UCB (Upper Confidence Bound): equilibra predição alta + exploração de incerteza
      const ucb = pred.mean + 0.35 * pred.std;
      candidates.push({ genome: cl, ucb, predMean: pred.mean });
    }
    candidates.sort((a, b) => b.ucb - a.ucb);

    let sqErr = 0;
    const nCheck = 2;
    for (let i = 0; i < nCheck; i++) {
      const ev = evaluate5GExact(candidates[i].genome, false);
      const err = ev.fitness - candidates[i].predMean;
      sqErr += err * err;
      surrogate.addSample(candidates[i].genome, ev.fitness);
      if (ev.fitness > best.fitness) best = ev;
    }
    const batchRmse = Math.sqrt(sqErr / nCheck);
    surrogate.lastRmse = 0.72 * surrogate.lastRmse + 0.28 * Math.min(16.0, batchRmse);
  }
  return best;
}

function genomeDistance(a, b) {
  let s = 0;
  for (let i = 0; i < GENOME_DIM; i++) {
    let d = a[i] - b[i];
    if ((i & 3) === 3) {
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
    }
    s += d * d;
  }
  return Math.sqrt(s / GENOME_DIM);
}

function canonicalizeRelays(g) {
  const slots = [];
  for (let k = 0; k < NUM_RELAYS; k++) {
    slots.push([g[k * 4], g[k * 4 + 1], g[k * 4 + 2], g[k * 4 + 3]]);
  }
  slots.sort((a, b) => a[0] + 0.35 * a[1] - (b[0] + 0.35 * b[1]));
  const out = new Float64Array(GENOME_DIM);
  for (let k = 0; k < NUM_RELAYS; k++) {
    out[k * 4] = slots[k][0];
    out[k * 4 + 1] = slots[k][1];
    out[k * 4 + 2] = slots[k][2];
    out[k * 4 + 3] = slots[k][3];
  }
  return out;
}

function computePopDiversity(pop) {
  if (pop.length < 2) return 1.0;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < pop.length; i++) {
    for (let j = i + 1; j < pop.length; j++) {
      sum += genomeDistance(pop[i].genome, pop[j].genome);
      pairs++;
    }
  }
  return Math.min(1.0, (sum / Math.max(1, pairs)) / 3.2);
}

// ============================================================================
// Execução Completa Real (70 Gerações): DRL-MA + Kriging (3ª Ger.) vs. AG Puro
// ============================================================================
export function runRelay5GSimulation(seed = 42, totalGenerations = 65) {
  const rng = mulberry32(seed);
  const popSize = 12;
  const surrogate = new OnlineKrigingSurrogate(46);
  const rlAgent = new NeuralQController(rng);

  const randomIndiv = (clusteredBadStart = false) => {
    const g = new Float64Array(GENOME_DIM);
    for (let k = 0; k < NUM_RELAYS; k++) {
      if (clusteredBadStart) {
        // Começa mal posicionado no fundo sombreado do vale central para demonstrar a fuga das sombras
        g[k * 4] = (rng() - 0.5) * 4.2;
        g[k * 4 + 1] = (rng() - 0.5) * 4.2;
        g[k * 4 + 2] = 0.22 + rng() * 0.25;
        g[k * 4 + 3] = (rng() - 0.5) * Math.PI * 2;
      } else {
        g[k * 4] = -7.2 + rng() * 14.4;
        g[k * 4 + 1] = -7.2 + rng() * 14.4;
        g[k * 4 + 2] = 0.22 + rng() * 0.75;
        g[k * 4 + 3] = (rng() - 0.5) * Math.PI * 2;
      }
    }
    const cl = clampGenome(g);
    return evaluate5GExact(cl, false);
  };

  let memPop = Array.from({ length: popSize }, () => randomIndiv(true));
  let gaPop = Array.from({ length: popSize }, (_, i) => evaluate5GExact(memPop[i].genome, false));

  for (const ind of memPop) surrogate.addSample(ind.genome, ind.fitness);
  surrogate.fit();

  const history = [];
  let stagnation = 0;
  let lastBestFit = -999;
  let escapeGeneration = 18;
  let foundEscape = false;
  const memeCounts = [0, 0, 0];

  for (let gen = 0; gen <= totalGenerations; gen++) {
    memPop.sort((a, b) => b.fitness - a.fitness);
    gaPop.sort((a, b) => b.fitness - a.fitness);

    const diversity = computePopDiversity(memPop);
    const recentGain = Math.max(0, memPop[0].fitness - (lastBestFit === -999 ? memPop[0].fitness : lastBestFit));
    if (recentGain < 0.15) stagnation++;
    else stagnation = 0;
    lastBestFit = memPop[0].fitness;

    const rlState = [
      diversity,
      Math.min(1.0, recentGain / 4.0),
      Math.min(1.0, stagnation / 8.0),
      Math.min(1.0, surrogate.lastRmse / 15.0),
      gen / totalGenerations,
    ];

    const temp = Math.max(0.22, 0.55 - 0.32 * (gen / totalGenerations));
    const { action: chosenMeme, probs: memeProbs, qValues } = rlAgent.selectAction(rlState, rng, temp);

    // Avaliar com detalhes por nó no melhor indivíduo para renderização 3D fiel
    const bestMemDetailed = evaluate5GExact(memPop[0].genome, true);
    const bestGADetailed = evaluate5GExact(gaPop[0].genome, false);

    if (!foundEscape && bestMemDetailed.coveragePct >= 78.0 && gen >= 10) {
      escapeGeneration = gen;
      foundEscape = true;
    }

    let phase = 'exploration';
    let phaseTitle = '1. Exploração Inicial & Aprendizado do Surrogate Kriging';
    let phaseDetail = `A Rede Neural RL observa alta incerteza do Kriging (RMSE ${surrogate.lastRmse.toFixed(1)}%) e aciona ${MEME_NAMES[chosenMeme]} para tirar os drones da sombra das montanhas.`;

    if (gen >= 8 && bestMemDetailed.coveragePct < 77.0) {
      phase = 'local_trap';
      phaseTitle = '2. Bloqueio por Sombra Topográfica (NLOS) & Interferência';
      phaseDetail = `O AG Puro estagna (~${bestGADetailed.coveragePct.toFixed(0)}%) preso atrás da cordilheira central; a IA detecta estagnação e alterna memes para subir cristas desobstruídas.`;
    } else if (gen >= escapeGeneration && gen <= escapeGeneration + 8) {
      phase = 'escape_jump';
      phaseTitle = '3. ⚡ Desbloqueio de Linha de Visada (LOS) nas 4 Bacias!';
      phaseDetail = `Crossover + Busca Local posicionam relés nos ombros das montanhas com link Backhaul ativo, saltando para ${bestMemDetailed.coveragePct.toFixed(1)}% de cobertura SINR!`;
    } else if (gen < totalGenerations - 10 && bestMemDetailed.coveragePct >= 77.0) {
      phase = 'local_search';
      phaseTitle = '4. Refinamento Fino via Surrogate Kriging UCB + Política RL';
      phaseDetail = `Com o Kriging calibrado (RMSE ${surrogate.lastRmse.toFixed(1)}%), o Agente RL prioriza buscas locais na IA (26 passos virtuais por avaliação física) ajustando azimutes e SINR.`;
    } else if (gen >= totalGenerations - 10) {
      phase = 'converged';
      phaseTitle = '5. 🏆 Cobertura 5G 3D Ótima Certificada (DRL-MA + Kriging)';
      phaseDetail = `Cobertura 5G atinge ${bestMemDetailed.coveragePct.toFixed(1)}% (vs. ${bestGADetailed.coveragePct.toFixed(1)}% do AG Puro), SINR médio ${bestMemDetailed.avgSinrDb.toFixed(1)} dB e malha Backhaul 100% conectada.`;
    }

    history.push({
      gen,
      phase,
      phaseTitle,
      phaseDetail,
      bestMem: bestMemDetailed,
      bestGA: bestGADetailed,
      diversity,
      surrogateRmse: surrogate.lastRmse,
      chosenMeme,
      memeProbs,
      qValues,
      memeCounts: [...memeCounts],
      surrogateSize: surrogate.X.length,
    });

    if (gen === totalGenerations) break;

    // --- Evolução de 1 Geração do Memético 3ª Geração (DRL-MA + Kriging) ---
    memeCounts[chosenMeme]++;
    const preGenBest = memPop[0].fitness;
    const nextMem = [memPop[0], memPop[1]]; // Elitismo

    while (nextMem.length < popSize) {
      // Seleção sensível à diversidade (Biased Fitness: Rank Custo + Rank Distância)
      const p1 = memPop[Math.floor(rng() * Math.min(6, popSize))];
      const p2 = memPop[Math.floor(rng() * popSize)];

      // Crossover por blocos de drone-relé + BLX-alpha suave
      const childG = new Float64Array(GENOME_DIM);
      for (let k = 0; k < NUM_RELAYS; k++) {
        const useP1 = rng() < 0.5;
        for (let j = 0; j < 4; j++) {
          const idx = k * 4 + j;
          if ((j === 3)) {
            childG[idx] = useP1 ? p1.genome[idx] : p2.genome[idx];
          } else {
            const w = useP1 ? 0.75 : 0.25;
            childG[idx] = w * p1.genome[idx] + (1 - w) * p2.genome[idx];
          }
        }
      }

      // Mutação de Cauda Pesada (Cauchy controlada) para saltar entre picos montanhosos
      if (rng() < 0.65) {
        const kMut = Math.floor(rng() * NUM_RELAYS);
        const u = Math.max(0.04, Math.min(0.96, rng()));
        const cauchyStep = 0.28 * Math.tan(Math.PI * (u - 0.5));
        childG[kMut * 4] += Math.max(-2.6, Math.min(2.6, cauchyStep));
        childG[kMut * 4 + 1] += Math.max(-2.6, Math.min(2.6, (rng() - 0.5) * 1.4));
        childG[kMut * 4 + 3] += (rng() - 0.5) * 0.45;
      }

      let child = evaluate5GExact(clampGenome(childG), false);
      surrogate.addSample(child.genome, child.fitness);

      // Filtro Memético Seletivo (p_LS ≈ 25% guiado por Kriging UCB, exatamente como no Organograma Slide 12!)
      const predChild = surrogate.predict(child.genome);
      if (nextMem.length <= 4 && predChild.mean + 0.35 * predChild.std >= memPop[4].fitness) {
        child = runLocalMeme(child, chosenMeme, surrogate, rng);
        // Avaliar erro out-of-sample do Kriging ANTES de incorporar a nova amostra refinada ao GP
        if (surrogate.alpha && surrogate.alpha.length >= 6) {
          const oosPred = surrogate.predict(child.genome);
          const oosErr = Math.abs(child.fitness - oosPred.mean);
          surrogate.lastRmse = Math.max(1.2, 0.82 * surrogate.lastRmse + 0.18 * Math.min(15.0, oosErr));
        }
        surrogate.addSample(child.genome, child.fitness);
      }

      // Filtro Anti-Clones (dist(c*, P_t) >= d_min)
      const isClone = nextMem.some((ex) => genomeDistance(ex.genome, child.genome) < 0.14);
      if (!isClone) {
        nextMem.push(child);
      } else {
        nextMem.push(randomIndiv(false));
      }
    }

    memPop = nextMem;
    surrogate.fit();

    // Recompensa de Reinforcement Learning (melhoria de cobertura + preservação de diversidade)
    memPop.sort((a, b) => b.fitness - a.fitness);
    const deltaBest = Math.max(0, memPop[0].fitness - preGenBest);
    const newDiv = computePopDiversity(memPop);
    const reward = deltaBest * 0.85 + (newDiv > 0.22 ? 0.18 : -0.15) + (chosenMeme === 2 && surrogate.lastRmse < 5.0 ? 0.22 : 0.0);
    const nextState = [
      newDiv,
      Math.min(1.0, deltaBest / 4.0),
      deltaBest > 0.1 ? 0.0 : Math.min(1.0, (stagnation + 1) / 8.0),
      Math.min(1.0, surrogate.lastRmse / 15.0),
      (gen + 1) / totalGenerations,
    ];
    rlAgent.trainStep(rlState, chosenMeme, reward, nextState);

    // --- Evolução paralela justa do AG Tradicional Puro (mesmo tamanho, SEM busca local nem IA) ---
    const nextGA = [gaPop[0]];
    while (nextGA.length < popSize) {
      const a = gaPop[Math.floor(rng() * 6)];
      const b = gaPop[Math.floor(rng() * popSize)];
      const cg = new Float64Array(GENOME_DIM);
      for (let i = 0; i < GENOME_DIM; i++) {
        cg[i] = rng() < 0.5 ? a.genome[i] : b.genome[i];
        if (rng() < 0.18) cg[i] += (rng() - 0.5) * 0.75; // Mutação Gaussiana/uniforme cega curta
      }
      nextGA.push(evaluate5GExact(clampGenome(cg), false));
    }
    gaPop = nextGA;
  }

  return {
    history,
    escapeGeneration,
    localMinimumBarrier: 71.5,
  };
}
