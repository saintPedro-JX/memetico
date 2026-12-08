// ============================================================================
// Gráficos Científicos High-DPI Modernos:
// - Curva Evolutiva Passo a Passo: Eficiência L/D (Asa, mostrando ganhos e perdas!) | Δv (Espacial)
// - Corte Seccional 2D Ao Vivo do Aerofólio (Laser PIV) + Linhas de Fluxo & Bolha de Stall!
// - Perfil de Velocidade da Sonda V(s) em km/s nos Estilingues (Modo Espacial)
// ============================================================================

import { sampleWingSurfacePoint } from '../scenes/wingScene.js';

function setupHiDPICanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(220, Math.floor(rect.width));
  const h = Math.max(120, Math.floor(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function drawConvergenceChart(canvas, simData, currentGenFloat, mode = 'wing') {
  if (!canvas || !simData) return;
  const { ctx, w, h } = setupHiDPICanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  const history = simData.history;
  const totalGen = history.length - 1;
  const padL = 40;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  // No Modo Asa plotamos L/D (MAIOR = MELHOR, mostrando intuitivamente subidas = ganhos e quedas = perdas!)
  // No Modo Espacial plotamos Δv (MENOR = MELHOR, menos combustível gasto!)
  const memValues = history.map((f) =>
    mode === '5g' ? f.bestMem.coveragePct : mode === 'wing' ? f.bestMem.liftToDrag : f.bestMem.deltaV
  );
  const gaValues = history.map((f) =>
    mode === '5g' ? f.bestGA.coveragePct : mode === 'wing' ? f.bestGA.liftToDrag : f.bestGA.deltaV
  );

  const minVal = mode === '5g' ? 12.0 : mode === 'wing' ? 5.0 : Math.min(...memValues, ...gaValues) - 1.2;
  const maxVal = mode === '5g' ? 100.0 : mode === 'wing' ? 32.0 : Math.max(...memValues, ...gaValues) + 1.5;

  const xOf = (g) => padL + (g / totalGen) * pw;
  const yOf = (val) => padT + ((maxVal - val) / (maxVal - minVal || 1)) * ph;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
  ctx.fillRect(padL, padT, pw, ph);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const yy = padT + (k / 4) * ph;
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(padL + pw, yy);
    ctx.stroke();

    const vLabel = maxVal - (k / 4) * (maxVal - minVal);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9.5px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      mode === '5g' ? `${vLabel.toFixed(0)}%` : vLabel.toFixed(mode === 'wing' ? 0 : 1),
      padL - 5,
      yy + 3
    );
  }

  // Linha tracejada do Platô de Mínimo Local
  const trapVal = mode === '5g' ? 68.0 : mode === 'wing' ? 13.2 : simData.localMinimumBarrier;
  const yTrap = yOf(trapVal);
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(padL, yTrap);
  ctx.lineTo(padL + pw, yTrap);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    mode === '5g' ? 'Teto Sombra/AG (~68%)' : mode === 'wing' ? 'Teto Asa Reta (Local)' : 'Mínimo Local (Sem Vênus)',
    padL + pw - 4,
    yTrap - 4
  );
  ctx.restore();

  // Marcadores das quedas didáticas (Stall) no Modo Asa!
  if (mode === 'wing') {
    const dipMarkers = [
      { gen: 32, lbl: '⚠️ Stall Ponta', col: '#fb7185' },
    ];
    for (const dm of dipMarkers) {
      const xd = xOf(dm.gen);
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.beginPath();
      ctx.moveTo(xd, padT);
      ctx.lineTo(xd, padT + ph);
      ctx.stroke();
      ctx.fillStyle = dm.col;
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(dm.lbl, xd, padT + 10);
      ctx.restore();
    }
  } else if (simData.escapeGeneration !== undefined) {
    const xEsc = xOf(simData.escapeGeneration);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.65)';
    ctx.beginPath();
    ctx.moveTo(xEsc, padT);
    ctx.lineTo(xEsc, padT + ph);
    ctx.stroke();
    ctx.fillStyle = '#f0abfc';
    ctx.font = '600 9.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(mode === '5g' ? '⚡ Salto Crista + RL' : '⚡ Início Mergulho', xEsc + 3, padT + 10);
    ctx.restore();
  }

  const maxDrawGen = Math.min(totalGen, Math.max(0, Math.floor(currentGenFloat)));
  const frac = currentGenFloat - maxDrawGen;

  const drawGhost = (vals, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    vals.forEach((v, g) => {
      const xx = xOf(g);
      const yy = yOf(v);
      if (g === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
  };
  drawGhost(gaValues, 'rgba(249, 115, 22, 0.16)');
  drawGhost(memValues, 'rgba(16, 185, 129, 0.18)');

  // AG Puro
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let g = 0; g <= maxDrawGen; g++) {
    const xx = xOf(g);
    const yy = yOf(gaValues[g]);
    if (g === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  }
  ctx.stroke();

  // Memético com interpolação contínua
  const grad = ctx.createLinearGradient(padL, 0, padL + pw, 0);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(0.38, '#f43f5e');
  grad.addColorStop(0.55, '#06b6d4');
  grad.addColorStop(1, '#10b981');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let g = 0; g <= maxDrawGen; g++) {
    const xx = xOf(g);
    const yy = yOf(memValues[g]);
    if (g === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  }
  const nextIdx = Math.min(totalGen, maxDrawGen + 1);
  const interpX = xOf(Math.min(totalGen, currentGenFloat));
  const interpMemVal = memValues[maxDrawGen] + (memValues[nextIdx] - memValues[maxDrawGen]) * frac;
  const interpGAVal = gaValues[maxDrawGen] + (gaValues[nextIdx] - gaValues[maxDrawGen]) * frac;
  ctx.lineTo(interpX, yOf(interpMemVal));
  ctx.stroke();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(interpX, yOf(interpGAVal), 3.5, 0, Math.PI * 2);
  ctx.fill();

  const isLosingAero = mode === 'wing' && memValues[nextIdx] < memValues[maxDrawGen] - 0.05;
  ctx.fillStyle = isLosingAero ? '#f43f5e' : '#10b981';
  ctx.beginPath();
  ctx.arc(interpX, yOf(interpMemVal), 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '9.5px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Gen 0', padL, h - 5);
  ctx.textAlign = 'center';
  ctx.fillText(`Gen ${maxDrawGen}/${totalGen}`, padL + pw * 0.45, h - 5);
  ctx.textAlign = 'right';
  ctx.fillText(
    mode === '5g' ? 'SINR ≥ 8,5dB (↑)' : mode === 'wing' ? 'L/D (↑ melhor)' : 'Δv (km/s)',
    padL + pw,
    h - 5
  );
}

// NOVO: Corte Seccional 2D Ao Vivo do Aerofólio (Laser PIV) + Linhas de Corrente e Bolha de Separação!
export function drawAirfoilSectionChart(canvas, memGenome, memAero, gaGenome, elapsed = 0) {
  if (!canvas || !memGenome) return;
  const { ctx, w, h } = setupHiDPICanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#070e1d';
  ctx.fillRect(0, 0, w, h);

  // Amostra a estação externa da asa (eta = 0.68) para mostrar claramente torção + espessura + stall!
  const eta = 0.68;
  const N = 64;
  const ptsMem = [];
  const ptsGA = [];

  for (let k = 0; k <= N; k++) {
    ptsMem.push(sampleWingSurfacePoint(memGenome, eta, k / N));
    if (gaGenome) ptsGA.push(sampleWingSurfacePoint(gaGenome, eta, k / N));
  }

  // Centraliza pelo ponto médio do aerofólio memético
  const minX = Math.min(...ptsMem.map((p) => p.x));
  const maxX = Math.max(...ptsMem.map((p) => p.x));
  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (ptsMem[0].y + ptsMem[Math.floor(N / 2)].y);
  const scale = (w * 0.68) / Math.max(1.2, maxX - minX);

  const toScreen = (px, py) => [
    w * 0.50 + (px - midX) * scale,
    h * 0.54 - (py - midY) * scale * 1.65, // exagero vertical leve 1.65x para evidenciar arqueamento e calombos!
  ];

  const badFlow = Math.min(1, (memAero?.tipStallLevel ?? 0) * 1.1 + (memAero?.shockLevel ?? 0) * 0.65);

  // Desenha 5 linhas de corrente 2D passando sobre e sob o perfil!
  const offsetsY = [-0.28, -0.14, 0.14, 0.27, 0.40];
  offsetsY.forEach((oy, idx) => {
    const isUpper = oy > 0;
    ctx.beginPath();
    for (let s = 0; s <= 40; s++) {
      const u = s / 40;
      const wx = midX - 1.45 + u * 2.95;
      let wy = midY + oy;
      // Deflexão sobre o extradorso/intradorso
      const chordFrac = (wx - minX) / Math.max(0.5, maxX - minX);
      if (chordFrac > -0.1 && chordFrac < 1.15) {
        const arch = Math.sin(Math.max(0, Math.min(1, chordFrac)) * Math.PI);
        wy += (isUpper ? 0.16 : -0.07) * arch;
        if (isUpper && chordFrac > 0.45 && badFlow > 0.25) {
          // Descolamento turbulento visível atrás do meio da corda!
          wy += (chordFrac - 0.45) * badFlow * 0.36 + Math.sin(u * 26 - elapsed * 12 + idx) * badFlow * 0.06;
        }
      }
      const [sx, sy] = toScreen(wx, wy);
      if (s === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle =
      isUpper && badFlow > 0.35
        ? 'rgba(244, 63, 94, 0.72)'
        : isUpper
        ? 'rgba(52, 211, 153, 0.62)'
        : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });

  // Perfil fantasma do AG Puro (Laranja tracejado)
  if (ptsGA.length > 0) {
    const gaMinX = Math.min(...ptsGA.map((p) => p.x));
    const gaMaxX = Math.max(...ptsGA.map((p) => p.x));
    const gaMidX = 0.5 * (gaMinX + gaMaxX);
    const gaMidY = 0.5 * (ptsGA[0].y + ptsGA[Math.floor(N / 2)].y);

    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ptsGA.forEach((p, i) => {
      const sx = w * 0.50 + (p.x - gaMidX) * scale;
      const sy = h * 0.54 - (p.y - gaMidY) * scale * 1.65;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Perfil Principal Memético (Preenchido com gradiente metálico/laser PIV!)
  const fillGrad = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.75);
  if (badFlow > 0.38) {
    fillGrad.addColorStop(0, 'rgba(244, 63, 94, 0.45)');
    fillGrad.addColorStop(1, 'rgba(30, 41, 59, 0.85)');
  } else {
    fillGrad.addColorStop(0, 'rgba(16, 185, 129, 0.45)');
    fillGrad.addColorStop(1, 'rgba(14, 116, 144, 0.75)');
  }

  ctx.beginPath();
  ptsMem.forEach((p, i) => {
    const [sx, sy] = toScreen(p.x, p.y);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fillStyle = fillGrad;
  ctx.fill();
  ctx.strokeStyle = badFlow > 0.38 ? '#fb7185' : '#6ee7b7';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rótulos informativos no rodapé do corte 2D
  ctx.font = '600 9.5px ui-monospace, monospace';
  ctx.fillStyle = badFlow > 0.38 ? '#fda4af' : '#6ee7b7';
  ctx.textAlign = 'left';
  ctx.fillText(
    badFlow > 0.38 ? '⚠️ Camada-Limite Descolada (Turbulento)' : '✓ Camada-Limite Colada (Laminar)',
    10,
    h - 7
  );
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  ctx.fillText(`Washout: ${memGenome[2].toFixed(1)}°`, w - 10, h - 7);
}

export function drawSpaceVelocityProfileChart(canvas, liveEval, gaEval, probeProgress = 0) {
  if (!canvas || !liveEval) return;
  const { ctx, w, h } = setupHiDPICanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  const padL = 38;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  ctx.fillStyle = '#070e1d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.fillRect(padL, padT, pw, ph);

  const minV = 10.0;
  const maxV = 48.0;
  const xOf = (u) => padL + u * pw;
  const yOf = (v) => padT + ((maxV - v) / (maxV - minV)) * ph;

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (const vTick of [15, 25, 35, 45]) {
    const yy = yOf(vTick);
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(padL + pw, yy);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9.5px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${vTick}`, padL - 4, yy + 3);
  }

  const encounters = [
    { u: 0.23, name: 'Vênus', col: '#fde047', active: liveEval.effVenus > 0.25 },
    { u: 0.46, name: 'Terra', col: '#38bdf8', active: liveEval.effEarth > 0.25 },
    { u: 0.72, name: 'Júpiter', col: '#f59e0b', active: liveEval.effJupiter > 0.30 },
  ];
  for (const enc of encounters) {
    const xx = xOf(enc.u);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = enc.active ? enc.col : 'rgba(148, 163, 184, 0.22)';
    ctx.globalAlpha = enc.active ? 0.65 : 0.35;
    ctx.beginPath();
    ctx.moveTo(xx, padT);
    ctx.lineTo(xx, padT + ph);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = enc.active ? enc.col : '#64748b';
    ctx.font = '600 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(enc.name, xx, padT - 4);
  }

  if (gaEval?.velocityProfile) {
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    gaEval.velocityProfile.forEach((v, idx) => {
      const u = idx / (gaEval.velocityProfile.length - 1);
      const xx = xOf(u);
      const yy = yOf(v);
      if (idx === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
    ctx.restore();
  }

  const vProf = liveEval.velocityProfile || [];
  if (vProf.length > 1) {
    const areaGrad = ctx.createLinearGradient(0, padT, 0, padT + ph);
    areaGrad.addColorStop(0, 'rgba(16, 185, 129, 0.34)');
    areaGrad.addColorStop(1, 'rgba(56, 189, 248, 0.03)');

    ctx.beginPath();
    vProf.forEach((v, idx) => {
      const u = idx / (vProf.length - 1);
      const xx = xOf(u);
      const yy = yOf(v);
      if (idx === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.lineTo(xOf(1), padT + ph);
    ctx.lineTo(xOf(0), padT + ph);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    const lineGrad = ctx.createLinearGradient(padL, 0, padL + pw, 0);
    lineGrad.addColorStop(0, '#3b82f6');
    lineGrad.addColorStop(0.35, '#06b6d4');
    lineGrad.addColorStop(0.70, '#facc15');
    lineGrad.addColorStop(1, '#10b981');

    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    vProf.forEach((v, idx) => {
      const u = idx / (vProf.length - 1);
      const xx = xOf(u);
      const yy = yOf(v);
      if (idx === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();

    const pIdx = Math.min(vProf.length - 1, Math.floor(probeProgress * (vProf.length - 1)));
    const px = xOf(probeProgress);
    const py = yOf(vProf[pIdx]);

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '9.5px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Partida Terra', padL, h - 5);
  ctx.textAlign = 'right';
  ctx.fillText('Chegada Saturno (km/s)', padL + pw, h - 5);
}

// ============================================================================
// Telemetria IA de 3ª Geração: Política da Rede Neural RL π(a|s_t) + Erro Kriging
// ============================================================================
export function drawDrlKrigingTelemetryChart(canvas, simData, currentGenFloat) {
  if (!canvas || !simData) return;
  const { ctx, w, h } = setupHiDPICanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  const history = simData.history;
  const totalGen = history.length - 1;
  const curIdx = Math.min(totalGen, Math.max(0, Math.floor(currentGenFloat)));

  const padL = 34;
  const padR = 32;
  const padT = 20;
  const padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  ctx.fillStyle = 'rgba(11, 19, 36, 0.75)';
  ctx.fillRect(padL, padT, pw, ph);

  const xOf = (g) => padL + (g / Math.max(1, totalGen)) * pw;
  const yProb = (p) => padT + (1.0 - Math.max(0, Math.min(1, p))) * ph;
  const yRmse = (r) => padT + (1.0 - Math.max(0, Math.min(1, r / 16.0))) * ph;

  // Grade horizontal (0%..100% probabilidade RL à esquerda; 0..16% RMSE Kriging à direita)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const yy = padT + (k / 4) * ph;
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(padL + pw, yy);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '8.8px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round((1 - k / 4) * 100)}%`, padL - 4, yy + 3);

    ctx.fillStyle = '#f59e0b';
    ctx.textAlign = 'left';
    ctx.fillText(`${((1 - k / 4) * 16).toFixed(0)}`, padL + pw + 4, yy + 3);
  }

  // Curvas das probabilidades π_θ(Meme_k | s_t) aprendidas pela Rede Neural Q-Learning
  const memeCols = ['#38bdf8', '#c084fc', '#10b981'];
  const memeShort = ['π(M1: LOS)', 'π(M2: SINR)', 'π(M3: Kriging)'];

  for (let m = 0; m < 3; m++) {
    ctx.strokeStyle = memeCols[m];
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let g = 0; g <= curIdx; g++) {
      const xx = xOf(g);
      const yy = yProb(history[g].memeProbs[m]);
      if (g === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
  }

  // Curva tracejada âmbar: Erro RMSE do Surrogate Processo Gaussiano (Kriging) caindo c/ aprendizado!
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  for (let g = 0; g <= curIdx; g++) {
    const xx = xOf(g);
    const yy = yRmse(history[g].surrogateRmse);
    if (g === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  }
  ctx.stroke();
  ctx.restore();

  // Legenda compacta no topo
  const legItems = [
    { txt: memeShort[0], col: memeCols[0] },
    { txt: memeShort[1], col: memeCols[1] },
    { txt: memeShort[2], col: memeCols[2] },
    { txt: 'RMSE Kriging', col: '#fbbf24' },
  ];
  ctx.font = '600 8.6px system-ui, sans-serif';
  let lx = padL + 2;
  for (const it of legItems) {
    ctx.fillStyle = it.col;
    ctx.fillRect(lx, 6, 8, 6);
    ctx.fillText(it.txt, lx + 11, 12);
    lx += ctx.measureText(it.txt).width + 20;
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '8.8px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Política Neural RL (%)', padL, h - 4);
  ctx.textAlign = 'right';
  ctx.fillText('Erro Surrogate GP (dir.)', padL + pw, h - 4);
}
