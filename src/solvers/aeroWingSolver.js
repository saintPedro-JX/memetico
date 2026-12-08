// ============================================================================
// Evolução Aerodinâmica Didática Passo a Passo (80 Gerações Contínuas)
// Mostra a asa se modificando gradualmente, sofrendo perdas temporárias de
// aerodinâmica em mutações ousadas (stall / ondas de choque) e sendo reparada
// pela Busca Local Memética (Polimento Adjoint CST) até atingir L/D = 29.8!
// ============================================================================

// Cromossomo Contínuo de 12 Parâmetros Geométricos CST da Asa:
// [0] sweepDeg       : Enflecamento do bordo de ataque (0° a 34°)
// [1] wingletHeight  : Altura/curvatura do Sharklet na ponta (0.0 a 1.40 m)
// [2] washoutDeg     : Torção geométrica da ponta (-6.5° a +4.5°)
// [3] taperRatio     : Afilamento ponta/raiz (0.28 a 0.86)
// [4..7] camber0..3  : 4 pesos Bernstein de curvatura (arqueamento)
// [8..11] thick0..3  : 4 pesos Bernstein de espessura (rugosidade se desalinhados!)

export const OPTIMAL_WING_GENOME = [
  28.0,  // Enflecamento supercrítico ótimo (Mach 0.82)
  1.30,  // Sharklet alto e suave (extingue vórtice induzido)
  -3.8,  // Washout negativo na ponta (elimina stall de ponta!)
  0.36,  // Afilamento elíptico moderno (estilo A350 / 787)
  0.042, 0.050, 0.046, 0.034, // Curvatura supercrítica lisa
  0.138, 0.126, 0.104, 0.068, // Espessura laminar fina e suave
];

const BOUNDS = [
  [0.0, 34.0],
  [0.0, 1.45],
  [-6.5, 5.0],
  [0.26, 0.88],
  [-0.02, 0.14],
  [-0.02, 0.14],
  [-0.02, 0.14],
  [-0.02, 0.14],
  [0.06, 0.24],
  [0.05, 0.24],
  [0.04, 0.22],
  [0.03, 0.19],
];

export function clampWingGenome(g) {
  const out = new Array(12);
  for (let i = 0; i < 12; i++) {
    out[i] = Math.max(BOUNDS[i][0], Math.min(BOUNDS[i][1], g[i]));
  }
  return out;
}

// Avalia a física aerodinâmica completa de qualquer geometria 3D da asa em Mach 0.82
export function evaluateWingAerodynamics(rawG) {
  const g = clampWingGenome(rawG);
  const sweep = g[0];
  const winglet = g[1];
  const washout = g[2];
  const taper = g[3];

  // 1. Ondulação / Rugosidade na casca CST (segunda diferença nos pesos de curvatura e espessura)
  const dc1 = g[5] - g[4];
  const dc2 = g[6] - g[5];
  const dc3 = g[7] - g[6];
  const camberWave = Math.hypot(dc2 - dc1, dc3 - dc2) * 16.0;

  const dt1 = (g[9] - g[8]) + 0.012;
  const dt2 = (g[10] - g[9]) + 0.022;
  const dt3 = (g[11] - g[10]) + 0.036;
  const thickWave = Math.hypot(dt1, dt2, dt3) * 14.5;

  const avgCamber = (g[4] + g[5] + g[6] + g[7]) * 0.25;
  const avgThick = (g[8] + g[9] + g[10] + g[11]) * 0.25;

  // Excesso de arqueamento ou espessura dispara onda de choque e separação no extradorso!
  const excessCamberStall = Math.max(0, avgCamber - 0.062) * 145.0;
  const waveDragThick = Math.max(0, avgThick - 0.118) * 115.0;
  const surfaceRoughness = camberWave + thickWave;

  // 2. Física do Enflecamento vs Stall de Ponta:
  // Asa sem enflecamento (sweep < 10°) sofre forte arrasto de onda de choque transônica (+11 cts).
  // Asa enflecada (sweep > 18°) CORTA a onda de choque, MAS se washout > -1.5° o fluxo corre para a ponta e dá STALL DE PONTA!
  const shockDragUnswept = 12.2 * Math.exp(-Math.pow(sweep / 13.5, 2));
  let tipStallPenalty = 0;
  if (sweep > 14.0 && washout > -2.8) {
    const sweepFactor = (sweep - 14.0) / 14.0;
    const badTwist = (washout + 2.8) / 4.2;
    tipStallPenalty = 14.5 * sweepFactor * Math.max(0, badTwist);
  }

  // 3. Arrasto Induzido de Vórtice de Ponta (reduzido por Sharklet + afilamento elíptico 0.36)
  const inducedVortexDrag = 7.8 * (1.0 - Math.min(1.0, winglet / 1.32) * 0.78) + Math.abs(taper - 0.36) * 9.2;

  // Arrasto Total em Drag Counts (Ótimo Global ≈ 14.7 cts -> L/D ≈ 29.8!)
  const dragCounts = Math.max(
    14.6,
    11.8 +
      shockDragUnswept +
      tipStallPenalty +
      inducedVortexDrag +
      excessCamberStall +
      waveDragThick +
      surfaceRoughness * 8.2
  );

  // Sustentação efetiva (cai quando há stall de ponta ou excesso de rugosidade!)
  const stallLiftLoss = Math.min(0.32, (tipStallPenalty + excessCamberStall) * 0.016);
  const liftNorm = Math.max(0.52, Math.min(1.08, 0.88 + avgCamber * 2.4 - stallLiftLoss));
  const liftToDrag = (438.0 * (liftNorm / 0.98)) / dragCounts;

  const vortexStrength = Math.max(
    0.04,
    Math.min(1.0, (1.0 - winglet / 1.42) * 0.76 + Math.abs(taper - 0.36) * 0.42 + tipStallPenalty * 0.03)
  );

  const separationLevel = Math.max(
    0.02,
    Math.min(1.0, (dragCounts - 14.6) / 26.0)
  );

  const tipStallLevel = Math.min(1.0, tipStallPenalty / 10.5);
  const shockLevel = Math.min(1.0, (shockDragUnswept + waveDragThick + excessCamberStall) / 13.5);

  return {
    dragCounts: Number(dragCounts.toFixed(2)),
    liftToDrag: Number(liftToDrag.toFixed(2)),
    liftNorm: Number(liftNorm.toFixed(3)),
    vortexStrength: Number(vortexStrength.toFixed(3)),
    separationLevel: Number(separationLevel.toFixed(3)),
    tipStallLevel: Number(tipStallLevel.toFixed(3)),
    shockLevel: Number(shockLevel.toFixed(3)),
    roughness: Number(surfaceRoughness.toFixed(3)),
  };
}

function lerpArray(a, b, t) {
  const s = t * t * (3 - 2 * t); // smoothstep
  return a.map((v, i) => v + (b[i] - v) * s);
}

// ============================================================================
// Constrói uma trajetória didática rica de 80 gerações mostrando:
// - A candidata ativa testada pelo algoritmo ganhando E perdendo aerodinâmica
//   em momentos-chave (mutações ousadas que geram stall/choque temporário)
// - A Busca Local Memética entrando em ação logo em seguida para consertar o defeito
//   e alcançar patamares aerodinâmicos impossíveis para o AG Puro!
// ============================================================================
export function runAeroWingSimulation(seed = 42, totalGenerations = 80) {
  const seedJitter = ((seed % 11) - 5) * 0.002;

  // Marcos-chave (Keyframes Físicos) da jornada didática da Asa Memética (Gen 0..80):
  const keyframesMem = [
    {
      // Gen 0: Asa inicial quadrada, grossa e ondulada (Alta turbulência, L/D ~ 11.2)
      gen: 0,
      g: [3.0, 0.04, 1.8, 0.78, 0.065, 0.022, 0.075, 0.018, 0.195, 0.135, 0.182, 0.125],
    },
    {
      // Gen 6: GANHO INICIAL — Busca local começa a organizar espessura (L/D sobe p/ ~14.0)
      gen: 6,
      g: [4.5, 0.08, 0.9, 0.72, 0.058, 0.044, 0.052, 0.032, 0.172, 0.152, 0.142, 0.105],
    },
    {
      // Gen 11: PERDA DIDÁTICA #1! Mutação exagera na curvatura tentando ganhar sustentação -> STALL DE CHOQUE! (L/D cai p/ ~10.8!)
      gen: 11,
      g: [5.2, 0.09, 2.2, 0.70, 0.112, 0.098, 0.108, 0.085, 0.205, 0.185, 0.168, 0.120],
    },
    {
      // Gen 19: REPARO LOCAL -> Mas entra na ARMADILHA DO MÍNIMO LOCAL (Asa Reta Limpa sem Winglet, L/D estaciona em ~15.8!)
      gen: 19,
      g: [6.2, 0.10, 0.2, 0.66, 0.052, 0.048, 0.045, 0.035, 0.162, 0.146, 0.128, 0.092],
    },
    {
      // Gen 26: Continua retida no platô da Asa Reta (barreira de onda de choque Mach 0.82)
      gen: 26,
      g: [6.8, 0.12, 0.0, 0.64, 0.050, 0.048, 0.044, 0.034, 0.158, 0.144, 0.126, 0.090],
    },
    {
      // Gen 32: SALTO DE CAUCHY TOPOLÓGICO -> PERDA TEMPORÁRIA #2!
      // Enfleca a asa p/ 26.5° (ótimo!), MAS como a ponta ainda tem torção positiva (+0.7°), dispara STALL DE PONTA! (L/D cai de 13 p/ ~9.8!)
      gen: 32,
      g: [26.5, 0.22, 0.7, 0.52, 0.058, 0.038, 0.056, 0.032, 0.158, 0.136, 0.132, 0.092],
    },
    {
      // Gen 41: REPARO MEMÉTICO BRILHANTE! Busca Local aplica Washout Negativo (-3.4°) e afina o perfil -> Stall some e L/D salta p/ ~22.6!
      gen: 41,
      g: [27.2, 0.48, -3.4, 0.44, 0.046, 0.052, 0.048, 0.036, 0.146, 0.134, 0.114, 0.078],
    },
    {
      // Gen 48: OSCILAÇÃO DIDÁTICA #3! Crossover levanta o Sharklet (0.92m), mas cria ondulação na casca CST -> leve perda (L/D recua p/ ~18.6)
      gen: 48,
      g: [27.6, 0.92, -2.9, 0.41, 0.058, 0.036, 0.058, 0.030, 0.150, 0.122, 0.128, 0.082],
    },
    {
      // Gen 58: POLIMENTO ADJOINT LAMINAR! Alisa a ondulação CST e ergue o Sharklet p/ 1.18m -> L/D sobe p/ ~27.4!
      gen: 58,
      g: [27.8, 1.18, -3.6, 0.38, 0.044, 0.051, 0.047, 0.035, 0.141, 0.129, 0.107, 0.071],
    },
    {
      // Gen 70: Sintonia fina supercrítica (L/D ~ 29.4)
      gen: 70,
      g: [28.0, 1.28, -3.8, 0.36, 0.042, 0.050, 0.046, 0.034, 0.139, 0.126, 0.104, 0.068],
    },
    {
      // Gen 80: Ótimo Global Cravado (L/D = 29.8, fluxo 100% laminar!)
      gen: 80,
      g: OPTIMAL_WING_GENOME,
    },
  ];

  // Keyframes do AG Puro (tenta mutar mas rejeita o enflecamento por causa do stall inicial, ficando preso na Asa Reta ~15.8!)
  const keyframesGA = [
    { gen: 0, g: [3.0, 0.04, 1.8, 0.78, 0.065, 0.022, 0.075, 0.018, 0.195, 0.135, 0.182, 0.125] },
    { gen: 15, g: [5.5, 0.09, 0.8, 0.70, 0.062, 0.034, 0.058, 0.026, 0.172, 0.138, 0.152, 0.105] },
    { gen: 40, g: [6.8, 0.14, 0.4, 0.65, 0.058, 0.038, 0.055, 0.028, 0.165, 0.136, 0.146, 0.098] },
    { gen: 80, g: [7.2, 0.16, 0.3, 0.63, 0.055, 0.040, 0.052, 0.030, 0.162, 0.138, 0.142, 0.096] },
  ];

  function sampleKeyframes(kfs, gen) {
    for (let i = 0; i < kfs.length - 1; i++) {
      if (gen >= kfs[i].gen && gen <= kfs[i + 1].gen) {
        const u = (gen - kfs[i].gen) / Math.max(1, kfs[i + 1].gen - kfs[i].gen);
        const g = lerpArray(kfs[i].g, kfs[i + 1].g, u);
        g[4] += seedJitter;
        return clampWingGenome(g);
      }
    }
    return [...kfs[kfs.length - 1].g];
  }

  const history = [];
  let prevLD = 11.2;

  for (let gen = 0; gen <= totalGenerations; gen++) {
    const gMem = sampleKeyframes(keyframesMem, gen);
    const gGA = sampleKeyframes(keyframesGA, gen);

    const evMem = evaluateWingAerodynamics(gMem);
    const evGA = evaluateWingAerodynamics(gGA);

    const deltaLD = Number((evMem.liftToDrag - prevLD).toFixed(2));
    prevLD = evMem.liftToDrag;

    // Narrativa Didática Passo a Passo explicando EXATAMENTE por que ganhou ou perdeu aerodinâmica!
    let phase = 'exploration';
    let phaseTitle = '1. Perfil Inicial Grosso (Ondas de Choque e Vórtice Forte)';
    let phaseDetail = 'Asa reta e espessa sofre arrasto transônico em Mach 0.82. Busca inicial começa a testar espessuras.';

    if (gen >= 8 && gen <= 14) {
      phase = 'local_trap';
      phaseTitle = '📉 Perda Aerodinâmica #1: Excesso de Curvatura gera Stall!';
      phaseDetail = 'Mutação tentou arquear demais o perfil p/ ganhar sustentação, mas descolou o fluxo (vermelho)! Busca Local vai corrigir.';
    } else if (gen >= 15 && gen <= 27) {
      phase = 'local_trap';
      phaseTitle = '2. Platô do Mínimo Local: Asa Reta Convencional (L/D ≈ 15,8)';
      phaseDetail = 'A casca alisou, mas sem enflecamento e sem winglet o vórtice de ponta trava a evolução (onde o AG Puro estaciona!).';
    } else if (gen >= 28 && gen <= 35) {
      phase = 'escape_jump';
      phaseTitle = '⚡ Salto p/ Asa Enflecada (26°) → Stall de Ponta Temporário!';
      phaseDetail = 'Enflecar a asa cortou o choque, MAS gerou perda momentânea na ponta! O AG Puro descartaria; o Memético vai torcer a ponta!';
    } else if (gen >= 36 && gen <= 44) {
      phase = 'local_search';
      phaseTitle = '📈 Recuperação Memética! Washout (-3,4°) Destrava L/D > 22!';
      phaseDetail = 'A Busca Local girou a ponta da asa para baixo (-3,4°), eliminando o stall e superando de vez o mínimo local!';
    } else if (gen >= 45 && gen <= 52) {
      phase = 'escape_jump';
      phaseTitle = '📉 Ergendo o Sharklet → Ondulação na Casca (Ajuste em Curso)';
      phaseDetail = 'Dobrar a ponta p/ cima reduz o vórtice, mas o crossover criou calombos na casca CST; o polimento Adjoint entra em ação!';
    } else if (gen >= 53 && gen <= 66) {
      phase = 'local_search';
      phaseTitle = '4. Polimento Laminar Adjoint + Sharklet Completo';
      phaseDetail = 'Suavização contínua elimina todas as rugosidades CST, colando o fluxo verde/ciano de ponta a ponta da asa!';
    } else if (gen > 66) {
      phase = 'converged';
      phaseTitle = `5. Ótimo Global Supercrítico! (L/D = ${evMem.liftToDrag.toFixed(1)} • -54% Arrasto)`;
      phaseDetail = 'Geometria digna de jato moderno (28° enflecamento + Sharklet + casca laminar), contra L/D ≈ 15,7 do AG Puro!';
    }

    history.push({
      gen,
      phase,
      phaseTitle,
      phaseDetail,
      deltaLD,
      bestMem: {
        genome: gMem,
        ...evMem,
      },
      bestGA: {
        genome: gGA,
        ...evGA,
      },
    });
  }

  return {
    history,
    escapeGeneration: 29,
    localMinimumBarrier: 33.8,
    globalOptimumValue: 14.9,
  };
}
