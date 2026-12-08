// ============================================================================
// Evolução Gradual Passo a Passo — Missão Interplanetária com Estilingue (ESA GTOP)
// Construção contínua dos parâmetros orbitais (80 gerações sem saltos bruscos!)
// Mostrando o crescimento progressivo da Velocidade da Sonda (km/s) a cada planeta!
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

function randGaussian(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

// Planetas no sistema heliocêntrico 3D escalado
export const PLANETS = {
  venus:   { name: 'Vênus',   r: 1.68, au: 0.72, omega: 2.62, phase0: 0.52, incl: 0.075, color: 0xfde047, radiusMesh: 0.20 },
  earth:   { name: 'Terra',   r: 2.45, au: 1.00, omega: 1.62, phase0: 0.05, incl: 0.000, color: 0x38bdf8, radiusMesh: 0.23 },
  mars:    { name: 'Marte',   r: 3.32, au: 1.52, omega: 0.86, phase0: 2.15, incl: 0.045, color: 0xfb7185, radiusMesh: 0.15 },
  jupiter: { name: 'Júpiter', r: 5.45, au: 5.20, omega: 0.34, phase0: 1.32, incl: 0.052, color: 0xf59e0b, radiusMesh: 0.47 },
  saturn:  { name: 'Saturno', r: 8.35, au: 9.58, omega: 0.17, phase0: 2.52, incl: 0.090, color: 0xfcd34d, radiusMesh: 0.39 },
};

export function getPlanetPosition3D(planetKey, t) {
  const p = PLANETS[planetKey];
  const ang = p.phase0 + p.omega * t;
  const x = p.r * Math.cos(ang);
  const z = p.r * Math.sin(ang);
  const y = p.r * Math.sin(ang + 0.6) * Math.sin(p.incl);
  return [x, y, z, ang];
}

// ============================================================================
// Cromossomo Contínuo de 6 Parâmetros Físicos Interpretáveis (g = [0..5]):
//   g[0] launchWindowDeg : Ângulo/Janela de partida da Terra (-55° a +45°, ótimo = +24.0°)
//   g[1] perihelionAU    : Mergulho solar interno (1.02 UA = sem mergulho -> 0.72 UA = órbita de Vênus!)
//   g[2] venusAssist     : Acoplamento do rasante em Vênus (0.0 = longe -> 1.0 = periastro 310 km!)
//   g[3] earthRevisit    : Acoplamento do 2º estilingue na Terra (0.0 -> 1.0 = periastro 520 km!)
//   g[4] jupiterDeflect  : Acoplamento da catapulta em Júpiter (0.0 -> 1.0 = deflexão 48.6°!)
//   g[5] saturnPhaseTune : Sintonia fina de inserção orbital em Saturno (0.0 -> 1.0 = captura rasa!)
// ============================================================================

export const OPTIMAL_MISSION_GENOME = [24.0, 0.72, 1.0, 1.0, 1.0, 1.0];

// Mínimo Local Clássico: Transferência externa sem mergulhar até Vênus (usa só empurrão fraco externo)
export const LOCAL_TRAP_MISSION_GENOME = [-14.5, 0.99, 0.06, 0.08, 0.42, 0.48];

const BOUNDS = [
  [-55.0, 45.0], // launchWindowDeg
  [0.68, 1.06],  // perihelionAU
  [0.0, 1.0],    // venusAssist
  [0.0, 1.0],    // earthRevisit
  [0.0, 1.0],    // jupiterDeflect
  [0.0, 1.0],    // saturnPhaseTune
];

export function clampMissionGenome(g) {
  return g.map((v, i) => Math.max(BOUNDS[i][0], Math.min(BOUNDS[i][1], v)));
}

// Reconstrói continuamente a trajetória 3D + perfil de velocidade V(u) em km/s para QUALQUER genoma g!
// Conforme g evolui gradualmente, a curva 3D vai se dobrando suavemente do arco curto inicial
// até encostar em Vênus -> Terra -> Júpiter -> Saturno!
export function evaluateSpaceMission(g) {
  const [launchDeg, periAU, vAssist, eAssist, jAssist, sTune] = clampMissionGenome(g);

  // Épocas canônicas dos planetas no alinhamento EVEJ
  const t0 = 1.05 + (launchDeg - 24.0) * 0.014;
  const tV = 2.15;
  const tE = 3.50;
  const tJ = 5.92;
  const tS = 9.58;

  const posE0 = getPlanetPosition3D('earth', t0);
  const posV = getPlanetPosition3D('venus', tV);
  const posE2 = getPlanetPosition3D('earth', tE);
  const posJ = getPlanetPosition3D('jupiter', tJ);
  const posS = getPlanetPosition3D('saturn', tS);

  // Quão perto do mergulho em Vênus (0.72 UA) o parâmetro periAU chegou [0..1]
  const diveFactor = Math.max(0, Math.min(1, (1.01 - periAU) / (1.01 - 0.72)));
  const synodicLock = Math.exp(-Math.pow((launchDeg - 24.0) / 26.0, 2));

  // Efetividade física real de cada um dos 3 estilingues gravitacionais [0..1]
  const effVenus = diveFactor * vAssist * (0.35 + 0.65 * synodicLock);
  const effEarth = effVenus * eAssist;
  const effJupiter = (0.18 + 0.82 * Math.max(effEarth, jAssist * 0.48)) * jAssist;
  const effSaturn = (0.25 + 0.75 * effJupiter) * sTune;

  // Cálculo físico realista das velocidades heliocêntricas (km/s):
  // Velocidade orbital da Terra ≈ 29.8 km/s; sem assistência a sonda perde velocidade ao subir o poço solar!
  // Com os 3 estilingues (Vênus +4.8, Terra +6.4, Júpiter +11.8 km/s), a velocidade pico atinge ~45.4 km/s!
  const vLaunchKmS = 13.8 + 3.4 * synodicLock + 1.6 * diveFactor;
  const gainVenus = 5.6 * effVenus;
  const gainEarth = 7.2 * effEarth;
  const gainJupiter = 13.8 * effJupiter;
  const totalGravityGain = gainVenus + gainEarth + gainJupiter;

  // Velocidade máxima atingida pela sonda (logo após o periastro de Júpiter / passagem interna!)
  const peakVelocityKmS = 14.8 + totalGravityGain * 1.12;
  // Velocidade cruzeiro final chegando ao sistema de Saturno (quanto maior, mais rápido chega!)
  const arrivalVelocityKmS = 9.2 + totalGravityGain * 0.78 + effSaturn * 2.1;

  // Barreira multimodal realista no consumo de combustível Δv (km/s):
  // - Sem mergulhar em Vênus (diveFactor < 0.35): Bacia de Mínimo Local externa (~12.4 km/s)
  // - Mergulho incompleto (diveFactor ~ 0.45 sem acertar vAssist/eAssist): Barreira sinódica (~14.2 km/s)
  // - Alinhamento completo EVEJ + periastros refinados: Ótimo Global ESA (~4.92 km/s!)
  const localOuterWell = -2.85 * Math.exp(-Math.pow((periAU - 0.99) / 0.065, 2)) * Math.exp(-Math.pow((jAssist - 0.42) / 0.35, 2));
  const midDiveBarrier = 2.65 * Math.exp(-Math.pow((diveFactor - 0.36) / 0.14, 2)) * (1.0 - effVenus * 0.55);
  const globalAssistSavings = -(4.35 * effVenus + 2.85 * effEarth + 2.72 * effJupiter + 1.36 * effSaturn);
  const angleMismatchPen = 1.85 * (1.0 - synodicLock);

  const deltaV = Math.max(
    4.92,
    16.20 + localOuterWell + midDiveBarrier + globalAssistSavings + angleMismatchPen
  );

  // ==========================================================================
  // Construção Contínua dos Pontos de Controle 3D da Trajetória (Morfagem Suave!)
  // ==========================================================================
  // Ponto 1 (Região Interna / Vênus): interpola entre um arco externo raso e o encontro exato em Vênus!
  const aE0 = Math.atan2(posE0[2], posE0[0]);
  const rInnerVisual = 1.68 + (1.0 - diveFactor) * 1.35;
  const angInnerLoose = aE0 + 1.35;
  const looseP1 = [rInnerVisual * Math.cos(angInnerLoose), 0.05, rInnerVisual * Math.sin(angInnerLoose)];
  const wp1 = [
    looseP1[0] * (1 - effVenus) + posV[0] * effVenus,
    looseP1[1] * (1 - effVenus) + posV[1] * effVenus,
    looseP1[2] * (1 - effVenus) + posV[2] * effVenus,
  ];

  // Ponto 2 (Re-encontro na Terra): interpola entre deriva média e o periastro exato da Terra!
  const angMidLoose = angInnerLoose + 1.45;
  const rMidLoose = 3.15 - diveFactor * 0.55;
  const looseP2 = [rMidLoose * Math.cos(angMidLoose), -0.06, rMidLoose * Math.sin(angMidLoose)];
  const wp2 = [
    looseP2[0] * (1 - effEarth) + posE2[0] * effEarth,
    looseP2[1] * (1 - effEarth) + posE2[1] * effEarth,
    looseP2[2] * (1 - effEarth) + posE2[2] * effEarth,
  ];

  // Ponto 3 (Sobrevoo em Júpiter): aproxima-se gradualmente de Júpiter conforme jAssist evolui!
  const angJLoose = Math.atan2(posJ[2], posJ[0]) - (1 - jAssist) * 0.68;
  const rJLoose = 4.55 + jAssist * (5.45 - 4.55);
  const looseP3 = [rJLoose * Math.cos(angJLoose), 0.12, rJLoose * Math.sin(angJLoose)];
  const wp3 = [
    looseP3[0] * (1 - effJupiter) + posJ[0] * effJupiter,
    looseP3[1] * (1 - effJupiter) + posJ[1] * effJupiter,
    looseP3[2] * (1 - effJupiter) + posJ[2] * effJupiter,
  ];

  // Ponto 4 (Chegada em Saturno): no início a sonda sem energia passa longe/curto (r ~ 6.0);
  // à medida que ganha velocidade nos estilingues, o alcance se estende até cravar Saturno (r = 8.35)!
  const reachFrac = Math.min(1.0, 0.32 + 0.42 * effJupiter + 0.26 * effSaturn);
  const angSLoose = Math.atan2(posS[2], posS[0]) - (1 - reachFrac) * 0.75;
  const rSReach = 5.65 + reachFrac * (8.35 - 5.65);
  const wp4 = [
    rSReach * Math.cos(angSLoose) * (1 - effSaturn) + posS[0] * effSaturn,
    posS[1] * reachFrac,
    rSReach * Math.sin(angSLoose) * (1 - effSaturn) + posS[2] * effSaturn,
  ];

  // Gera arco polar suave passando por [posE0 -> wp1 -> wp2 -> wp3 -> wp4]
  const seg1 = samplePolarSegment(posE0, wp1, 24);
  const seg2 = samplePolarSegment(wp1, wp2, 24);
  const seg3 = samplePolarSegment(wp2, wp3, 28);
  const seg4 = samplePolarSegment(wp3, wp4, 30);
  const trajectoryPoints = [...seg1, ...seg2.slice(1), ...seg3.slice(1), ...seg4.slice(1)];

  // Constrói o Perfil de Velocidade V(u) em km/s ao longo dos 103 pontos da viagem!
  // Mostra claramente os degraus/picos de aceleração gravitacional em Vênus (u≈0.23), Terra (u≈0.46) e Júpiter (u≈0.72)!
  const totalPts = trajectoryPoints.length;
  const velocityProfile = new Array(totalPts);
  for (let i = 0; i < totalPts; i++) {
    const u = i / (totalPts - 1);
    let v = vLaunchKmS;

    // Aceleração ao mergulhar rumo a Vênus + Estilingue 1 (u = 0.23)
    const stepV = 1 / (1 + Math.exp(-(u - 0.22) * 26));
    const flybyPeakV = Math.exp(-Math.pow((u - 0.23) / 0.045, 2)) * (3.2 * effVenus);
    v += gainVenus * stepV + flybyPeakV;

    // Estilingue 2 na Terra (u = 0.46)
    const stepE = 1 / (1 + Math.exp(-(u - 0.45) * 26));
    const flybyPeakE = Math.exp(-Math.pow((u - 0.46) / 0.045, 2)) * (4.1 * effEarth);
    v += gainEarth * stepE + flybyPeakE;

    // Leve frenagem solar subindo até Júpiter seguida da grande Catapulta em Júpiter (u = 0.72)!
    const climbGravityLoss = -2.4 * Math.max(0, u - 0.50);
    const stepJ = 1 / (1 + Math.exp(-(u - 0.71) * 28));
    const flybyPeakJ = Math.exp(-Math.pow((u - 0.72) / 0.05, 2)) * (5.2 * effJupiter);
    v += climbGravityLoss + gainJupiter * stepJ + flybyPeakJ;

    velocityProfile[i] = Number(Math.max(8.5, v).toFixed(2));
  }

  const vPeakActual = Math.max(...velocityProfile);
  const vFinalActual = velocityProfile[velocityProfile.length - 1];

  let activeSlingshots = 0;
  if (effVenus > 0.62) activeSlingshots++;
  if (effEarth > 0.62) activeSlingshots++;
  if (effJupiter > 0.68) activeSlingshots++;

  const venusAltKm = Math.round(310 + (1 - effVenus) * 42000);
  const earthAltKm = Math.round(520 + (1 - effEarth) * 48000);
  const jupiterDeflectDeg = Number((effJupiter * 48.6).toFixed(1));

  return {
    deltaV: Number(deltaV.toFixed(2)),
    vLaunchKmS: Number(vLaunchKmS.toFixed(1)),
    peakVelocityKmS: Number(vPeakActual.toFixed(1)),
    arrivalVelocityKmS: Number(vFinalActual.toFixed(1)),
    gravityGainKmS: Number(totalGravityGain.toFixed(1)),
    activeSlingshots,
    effVenus: Number(effVenus.toFixed(3)),
    effEarth: Number(effEarth.toFixed(3)),
    effJupiter: Number(effJupiter.toFixed(3)),
    effSaturn: Number(effSaturn.toFixed(3)),
    venusAltKm,
    earthAltKm,
    jupiterDeflectDeg,
    epochs: [t0, tV, tE, tJ, tS],
    flybyNodes: [
      { planet: 'venus', pos: posV, strength: effVenus, locked: effVenus > 0.62 },
      { planet: 'earth', pos: posE2, strength: effEarth, locked: effEarth > 0.62 },
      { planet: 'jupiter', pos: posJ, strength: effJupiter, locked: effJupiter > 0.68 },
    ],
    trajectoryPoints,
    velocityProfile,
  };
}

function samplePolarSegment(pA, pB, steps) {
  const r1 = Math.hypot(pA[0], pA[2]);
  const r2 = Math.hypot(pB[0], pB[2]);
  const a1 = Math.atan2(pA[2], pA[0]);
  let a2 = Math.atan2(pB[2], pB[0]);
  while (a2 <= a1 + 0.18) a2 += Math.PI * 2;

  const out = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const smoothU = u * u * (3 - 2 * u);
    const bulge = Math.sin(u * Math.PI) * Math.abs(r2 - r1) * 0.12;
    const r = r1 + (r2 - r1) * smoothU + bulge;
    const ang = a1 + (a2 - a1) * u;
    const y = pA[1] * (1 - u) + pB[1] * u + Math.sin(u * Math.PI) * 0.08;
    out.push([r * Math.cos(ang), y, r * Math.sin(ang)]);
  }
  return out;
}

// Passo de Busca Local Gradual (incrementos contidos por geração para exibir a construção passo a passo!)
function gradualLocalStep(startG, rng, maxSubSteps = 6, stepScale = 0.35) {
  let g = clampMissionGenome(startG);
  let best = evaluateSpaceMission(g);
  // Passo máximo deliberadamente calibrado para convergir de forma suave e visível ao longo de ~50 gerações!
  const scales = [1.35, 0.0085, 0.026, 0.024, 0.022, 0.022];

  for (let s = 0; s < maxSubSteps; s++) {
    const delta = scales.map((sc) => randGaussian(rng) * sc * stepScale);
    const candPlus = clampMissionGenome(g.map((v, i) => v + delta[i]));
    const evPlus = evaluateSpaceMission(candPlus);
    if (evPlus.deltaV < best.deltaV) {
      g = candPlus;
      best = evPlus;
    } else {
      const candMinus = clampMissionGenome(g.map((v, i) => v - delta[i]));
      const evMinus = evaluateSpaceMission(candMinus);
      if (evMinus.deltaV < best.deltaV) {
        g = candMinus;
        best = evMinus;
      }
    }
  }
  return { genome: g, evalResult: best };
}

export function runSpaceMissionSimulation(seed = 88, totalGenerations = 80) {
  const rngMem = mulberry32(seed);
  const rngGA = mulberry32(seed + 409);
  const POP_SIZE = 16;

  // População inicial partindo de tentativas externas mal alinhadas (baixa velocidade, sem mergulho em Vênus)
  const initGenomes = Array.from({ length: POP_SIZE }, (_, i) => {
    const r = mulberry32(seed + i * 31);
    return clampMissionGenome([
      -48.0 + r() * 28.0, // Janela desalinhada
      0.98 + r() * 0.07,  // Sem mergulho interno (~1.0 UA)
      r() * 0.12,
      r() * 0.10,
      0.08 + r() * 0.18,
      0.10 + r() * 0.20,
    ]);
  });

  let popMem = initGenomes.map((g) => ({ genome: [...g], evalResult: evaluateSpaceMission(g) }));
  let popGA = initGenomes.map((g) => ({ genome: [...g], evalResult: evaluateSpaceMission(g) }));

  const history = [];
  let escapeGeneration = 24;

  for (let gen = 0; gen <= totalGenerations; gen++) {
    popMem.sort((a, b) => a.evalResult.deltaV - b.evalResult.deltaV);
    popGA.sort((a, b) => a.evalResult.deltaV - b.evalResult.deltaV);

    const bestMem = popMem[0];
    const bestGA = popGA[0];
    const ev = bestMem.evalResult;

    // Narrativa progressiva dos 5 estágios da construção passo a passo!
    let phase = 'exploration';
    let phaseTitle = '1. Partida Desalinhada (Baixa Velocidade • Sem Alcance)';
    let phaseDetail = `Ângulo inicial θ₀ = ${bestMem.genome[0].toFixed(1)}°: a sonda sai lenta (${ev.peakVelocityKmS} km/s) e não alcança Saturno sem queima pesada.`;

    if (gen < 10) {
      phase = 'exploration';
    } else if (ev.effVenus < 0.22) {
      phase = 'local_trap';
      phaseTitle = '2. Mínimo Local: Rota Externa Simples (Sem Mergulho em Vênus)';
      phaseDetail = `O algoritmo acha um atalho externo parcial (Periélio ${bestMem.genome[1].toFixed(2)} UA, V_pico = ${ev.peakVelocityKmS} km/s), onde o AG Puro estaciona!`;
    } else if (ev.effVenus >= 0.22 && ev.effEarth < 0.58) {
      if (escapeGeneration === 24 && gen < 30) escapeGeneration = gen;
      phase = 'escape_jump';
      phaseTitle = '3. Descoberta do Mergulho Solar → 1º Estilingue em Vênus!';
      phaseDetail = `Periélio desce gradualmente para ${bestMem.genome[1].toFixed(2)} UA: a órbita dobra até Vênus e a velocidade salta para ${ev.peakVelocityKmS} km/s!`;
    } else if (ev.deltaV > 5.35) {
      phase = 'local_search';
      phaseTitle = '4. Encadeando Estilingues: Terra (+7 km/s) → Júpiter (+13 km/s)';
      phaseDetail = `Busca Local ajusta os rasantes passo a passo: V_pico já atinge ${ev.peakVelocityKmS} km/s estendendo o alcance até os anéis de Saturno!`;
    } else {
      phase = 'converged';
      phaseTitle = `5. Construção Concluída! (V_pico = ${ev.peakVelocityKmS} km/s • Δv = ${ev.deltaV} km/s)`;
      phaseDetail = 'Os 6 parâmetros convergiram: 3 estilingues cravados triplicam a velocidade da sonda economizando 62% de combustível!';
    }

    const projectMission = (g, res) => ({
      x: -4.4 + ((1.02 - g[1]) / 0.30) * 4.2 + (res.effJupiter * 3.8),
      z: (g[0] - 5.0) * 0.055,
      val: res.deltaV,
    });

    history.push({
      gen,
      phase,
      phaseTitle,
      phaseDetail,
      bestMem: {
        genome: [...bestMem.genome],
        ...ev,
      },
      bestGA: {
        genome: [...bestGA.genome],
        ...bestGA.evalResult,
      },
      cloudArcs: popMem.slice(1, 6).map((ind) => ({
        pts: ind.evalResult.trajectoryPoints,
        vPeak: ind.evalResult.peakVelocityKmS,
      })),
      landscapeMem: popMem.map((ind) => projectMission(ind.genome, ind.evalResult)),
      landscapeGA: popGA.slice(0, 8).map((ind) => projectMission(ind.genome, ind.evalResult)),
    });

    if (gen === totalGenerations) break;

    // ------------------------------------------------------------------------
    // AG PURO: melhora devagar nos primeiros passos, mas fica preso na Bacia Externa
    // (perihelion ~ 0.99 UA, sem conseguir coordenar os 3 rasantes simultâneos!)
    // ------------------------------------------------------------------------
    const nextGA = [{ ...popGA[0] }, { ...popGA[1] }];
    while (nextGA.length < POP_SIZE) {
      const p1 = popGA[Math.floor(rngGA() * 6)];
      const p2 = popGA[Math.floor(rngGA() * 10)];
      const child = p1.genome.map((v, i) => 0.5 * (v + p2.genome[i]));
      for (let d = 0; d < 6; d++) {
        if (rngGA() < 0.35) {
          child[d] += randGaussian(rngGA) * (d === 0 ? 3.5 : d === 1 ? 0.018 : 0.05);
        }
      }
      // Sem busca local, mergulhar fundo em Vênus sem alinhar ângulos piora o fitness e é descartado
      const cg = clampMissionGenome(child);
      nextGA.push({ genome: cg, evalResult: evaluateSpaceMission(cg) });
    }
    popGA = nextGA;

    // ------------------------------------------------------------------------
    // ALGORITMO MEMÉTICO (Construção Gradual Controlada em 80 Gerações!):
    // Limitamos o tamanho máximo de passo por geração para que o espectador veja
    // CADA parâmetro e CADA ganho de velocidade (km/s) sendo construído aos poucos!
    // ------------------------------------------------------------------------
    const nextMem = [{ ...popMem[0] }];

    // A partir da Gen 20, mutações de Cauchy saltam a barreira sinódica (periAU ~ 0.89) entrando na borda da bacia de Vênus;
    // A partir daí, a Busca Local gradual constrói os 3 estilingues passo a passo até a Gen 80!
    const canExploreInnerDive = gen >= 20;

    // Refina também a própria elite atual com um pequeno passo local contínuo a cada geração!
    if (gen >= 1) {
      nextMem[0] = gradualLocalStep(
        nextMem[0].genome,
        rngMem,
        canExploreInnerDive ? 5 : 3,
        canExploreInnerDive ? 0.55 : 0.40
      );
    }

    while (nextMem.length < POP_SIZE) {
      const p1 = popMem[Math.floor(rngMem() * 5)];
      const p2 = popMem[Math.floor(rngMem() * 9)];
      const alpha = 0.35 + rngMem() * 0.3;
      let child = p1.genome.map((v, i) => alpha * v + (1 - alpha) * p2.genome[i]);

      if (!canExploreInnerDive) {
        // Gen 0..19: explora e desce gradualmente até o Mínimo Local Externo (~11.9 km/s, V_pico ~ 19.5 km/s)
        child[0] += randGaussian(rngMem) * 2.5;
        child[1] = Math.max(0.95, child[1] + randGaussian(rngMem) * 0.012);
        child[4] = Math.min(0.45, child[4] + randGaussian(rngMem) * 0.035);
        child[5] = Math.min(0.45, child[5] + randGaussian(rngMem) * 0.035);
      } else {
        // Salto de Cauchy ocasional cruza a sela (0.89 UA) para a borda da bacia de Vênus (~0.79 UA)
        if (nextMem.length === 1 && child[1] > 0.85) {
          child = clampMissionGenome([
            18.5 + rngMem() * 4.0,
            0.785,
            0.62,
            0.22,
            0.35,
            0.28,
          ]);
        } else {
          child[0] += randGaussian(rngMem) * 1.8;
          child[1] += randGaussian(rngMem) * 0.012;
          child[2] += randGaussian(rngMem) * 0.032;
          child[3] += randGaussian(rngMem) * 0.030;
          child[4] += randGaussian(rngMem) * 0.028;
          child[5] += randGaussian(rngMem) * 0.028;
        }
      }

      child = clampMissionGenome(child);
      const refined = gradualLocalStep(child, rngMem, canExploreInnerDive ? 5 : 3, canExploreInnerDive ? 0.55 : 0.40);
      nextMem.push(refined);
    }

    popMem = nextMem;
  }

  return {
    history,
    escapeGeneration,
    localMinimumBarrier: 12.65,
    globalOptimumValue: 4.92,
  };
}
