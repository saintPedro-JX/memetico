import os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d import Axes3D  # noqa: F401

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT_DIR, exist_ok=True)

# Tema escuro acadêmico moderno de alto contraste para slides widescreen
plt.rcParams.update({
    'figure.facecolor': '#091224',
    'axes.facecolor': '#0d1930',
    'axes.edgecolor': '#334155',
    'axes.labelcolor': '#e2e8f0',
    'text.color': '#f1f5f9',
    'xtick.color': '#94a3b8',
    'ytick.color': '#94a3b8',
    'grid.color': '#1e293b',
    'font.family': 'sans-serif',
    'font.size': 10.5,
    'axes.titlesize': 12,
    'axes.titleweight': 'bold',
})

def multimodal_2d(X, Y):
    """Paisagem 2D multimodal clássica: Bacia larga de Mínimo Local + Funil estreito de Ótimo Global + Ondulações."""
    # Mínimo local largo na esquerda (-2.0, -1.2)
    local_well = -2.6 * np.exp(-((X + 2.0)**2 + (Y + 1.2)**2) / 2.8)
    # Ótimo global estreito e profundo na direita (1.8, 1.4)
    global_well = -5.2 * np.exp(-((X - 1.8)**2 + (Y - 1.4)**2) / 0.52)
    # Barreira central + rugosidade de Rastrigin suave
    ridge = 1.8 * np.exp(-((X + 0.1)**2 * 1.6 + (Y - 0.1)**2 * 0.5))
    ripples = 0.45 * np.cos(2.4 * X) * np.sin(2.4 * Y)
    bowl = 0.08 * (X**2 + Y**2)
    return 5.5 + bowl + local_well + global_well + ridge + ripples

# ============================================================================
# FIG 01: Espaço de Busca Multimodal 3D
# ============================================================================
def make_fig01():
    fig = plt.figure(figsize=(8.2, 5.2), dpi=200)
    ax = fig.add_subplot(111, projection='3d')
    ax.set_facecolor('#091224')

    x = np.linspace(-3.8, 3.8, 120)
    y = np.linspace(-3.8, 3.8, 120)
    X, Y = np.meshgrid(x, y)
    Z = multimodal_2d(X, Y)

    surf = ax.plot_surface(X, Y, Z, cmap='turbo', alpha=0.90, edgecolor='none', antialiased=True)
    ax.contour(X, Y, Z, zdir='z', offset=0.0, cmap='turbo', levels=14, alpha=0.55)

    # Marcadores 3D
    z_loc = multimodal_2d(-2.0, -1.2)
    z_glob = multimodal_2d(1.8, 1.4)
    z_bar = multimodal_2d(-0.1, 0.1)

    ax.scatter([-2.0], [-1.2], [z_loc + 0.15], color='#f97316', s=85, zorder=10, edgecolors='white', linewidth=1.5)
    ax.text(-2.6, -1.6, z_loc + 2.1, "Mínimo Local Enganoso\n(Bacia Larga)", color='#fdba74', fontweight='bold', fontsize=9.0,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.86, edgecolor='#f97316'))

    ax.scatter([-0.1], [0.1], [z_bar + 0.15], color='#fb7185', s=70, zorder=10)
    ax.text(-0.6, 0.2, z_bar + 1.15, "Barreira Energética", color='#fda4af', fontweight='bold', fontsize=9.0,
            bbox=dict(boxstyle='round,pad=0.22', facecolor='#091224', alpha=0.86, edgecolor='#fb7185'))

    ax.scatter([1.8], [1.4], [z_glob + 0.1], color='#10b981', s=110, zorder=10, edgecolors='white', linewidth=1.8)
    ax.text(0.5, 1.5, z_glob + 2.2, "Ótimo Global ★\n(Funil Estreito)", color='#6ee7b7', fontweight='bold', fontsize=9.5,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.88, edgecolor='#10b981'))

    ax.set_zlim(0, 8.8)
    ax.view_init(elev=27, azim=-58)
    ax.set_xlabel('Variável $x_1$', labelpad=6)
    ax.set_ylabel('Variável $x_2$', labelpad=6)
    ax.set_zlabel('Custo $f(x_1, x_2)$', labelpad=4)
    ax.set_title('Topografia 3D de um Espaço de Busca Multimodal Rugoso', pad=10, color='#f8fafc')
    ax.xaxis.pane.fill = False
    ax.yaxis.pane.fill = False
    ax.zaxis.pane.fill = False
    fig.colorbar(surf, ax=ax, shrink=0.58, pad=0.08, label='Valor Objetivo $f(x)$')
    fig.savefig(os.path.join(OUT_DIR, 'fig01_espaco_busca_3d.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 02: Dilema Exploração vs. Explotação
# ============================================================================
def make_fig02():
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 4.2), dpi=200)
    x = np.linspace(-3.8, 3.8, 400)
    fx = 4.5 + 0.12 * x**2 - 2.1 * np.exp(-(x + 2.1)**2 / 0.9) - 4.1 * np.exp(-(x - 1.9)**2 / 0.16) + 0.45 * np.sin(5.0 * x)

    # Painel A: Só Exploração Cega
    ax = axes[0]
    ax.plot(x, fx, color='#94a3b8', lw=2.2, label='Paisagem $f(x)$')
    rng = np.random.default_rng(12)
    pts_x = rng.uniform(-3.6, 3.6, 26)
    pts_y = np.interp(pts_x, x, fx)
    ax.scatter(pts_x, pts_y, color='#a855f7', s=52, zorder=5, edgecolors='white', lw=0.8, label='Amostras Globais')
    ax.axvline(1.9, color='#10b981', ls='--', alpha=0.5)
    ax.set_title('Excesso de Exploração (Sem Refinamento)', color='#e9d5ff')
    ax.set_xlabel('Espaço de Decisão $x$')
    ax.set_ylabel('Custo $f(x)$')
    ax.annotate('Passa perto do funil,\nmas erra o fundo estreito!', xy=(1.72, 3.8), xytext=(-0.8, 5.8),
                arrowprops=dict(arrowstyle='->', color='#e879f9', lw=1.6), color='#f5d0fe', fontsize=9.2, fontweight='bold')
    ax.grid(True, alpha=0.35)
    ax.legend(loc='lower left', framealpha=0.25, fontsize=8.8)

    # Painel B: Só Explotação Gulosa
    ax = axes[1]
    ax.plot(x, fx, color='#94a3b8', lw=2.2)
    path_x = np.linspace(-3.3, -2.12, 10)
    path_y = np.interp(path_x, x, fx)
    ax.plot(path_x, path_y, '-o', color='#f97316', lw=2.4, markersize=5, label='Descida Local Gulosa')
    ax.scatter([-2.12], [path_y[-1]], color='#ef4444', s=95, zorder=6, edgecolors='white', lw=1.5)
    ax.scatter([1.9], [np.min(fx)], color='#10b981', s=110, marker='*', zorder=6, label='Ótimo Global Inalcançado')
    ax.set_title('Excesso de Explotação (Miopia Local)', color='#fed7aa')
    ax.set_xlabel('Espaço de Decisão $x$')
    ax.annotate('Preso para sempre no\n1º Mínimo Local!', xy=(-2.12, path_y[-1]), xytext=(-1.5, 1.4),
                arrowprops=dict(arrowstyle='->', color='#fb923c', lw=1.6), color='#fdba74', fontsize=9.2, fontweight='bold')
    ax.grid(True, alpha=0.35)
    ax.legend(loc='upper right', framealpha=0.25, fontsize=8.8)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig02_exploracao_vs_explotacao.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 03: Comparação 2D das 4 Técnicas Percorrendo o Espaço de Busca!
# ============================================================================
def make_fig03():
    fig, axes = plt.subplots(2, 2, figsize=(9.8, 6.8), dpi=200)
    x = np.linspace(-3.6, 3.6, 160)
    y = np.linspace(-3.4, 3.4, 160)
    X, Y = np.meshgrid(x, y)
    Z = multimodal_2d(X, Y)

    titles = [
        'A) Hill Climbing / Gradiente (Trajetória Única)',
        'B) Simulated Annealing / Tabu (Perturbação Térmica)',
        'C) Algoritmo Genético Puro (Nuvem s/ Busca Local)',
        'D) Algoritmo Memético (Crossover + Busca Local ★)',
    ]

    for idx, ax in enumerate(axes.flat):
        ax.contourf(X, Y, Z, levels=22, cmap='YlGnBu_r', alpha=0.82)
        ax.contour(X, Y, Z, levels=12, colors='#334155', linewidths=0.6, alpha=0.55)
        # Marca Mínimo Local e Ótimo Global
        ax.scatter([-2.0], [-1.2], color='#f59e0b', s=75, marker='D', edgecolors='black', zorder=8)
        ax.scatter([1.8], [1.4], color='#10b981', s=155, marker='*', edgecolors='white', lw=1.0, zorder=9)
        ax.set_title(titles[idx], fontsize=10.5, pad=6)
        ax.set_xlim(-3.5, 3.5)
        ax.set_ylim(-3.3, 3.3)

    # A) Hill Climbing: cai reto no poço raso local (-2.0, -1.2)
    hc_x = [-3.1, -2.85, -2.6, -2.35, -2.15, -2.02]
    hc_y = [-2.6, -2.2, -1.85, -1.55, -1.32, -1.21]
    axes[0, 0].plot(hc_x, hc_y, '-o', color='#f97316', lw=2.4, markersize=5)
    axes[0, 0].text(-3.2, 2.5, 'Estagna rápido no 1º vale\nZero visão global', color='#fed7aa', fontsize=9, fontweight='bold',
                    bbox=dict(boxstyle='round,pad=0.3', facecolor='#091224', alpha=0.82, edgecolor='#f97316'))

    # B) Simulated Annealing: escapa de 1 poço pequeno, vaga em zigue-zague, termina subótimo
    sa_x = [-3.1, -2.4, -2.0, -1.2, -1.8, -0.6, 0.3, -0.4, -1.5, -1.95]
    sa_y = [-2.6, -1.9, -1.2, -0.2, 1.1, 1.9, 2.4, 1.2, -0.5, -1.15]
    axes[0, 1].plot(sa_x, sa_y, '--o', color='#facc15', lw=1.8, markersize=4.5)
    axes[0, 1].text(-3.2, 2.5, 'Escapa de poços rasos, mas\nsem população p/ recombinar', color='#fef08a', fontsize=9, fontweight='bold',
                    bbox=dict(boxstyle='round,pad=0.3', facecolor='#091224', alpha=0.82, edgecolor='#facc15'))

    # C) AG Puro: população aglomera na bacia larga (-2.0, -1.2); 2 pontos caem perto da borda de (1.8,1.4) mas são descartados!
    rng = np.random.default_rng(42)
    ga_px = rng.normal(-2.0, 0.42, 22)
    ga_py = rng.normal(-1.2, 0.38, 22)
    axes[1, 0].scatter(ga_px, ga_py, color='#fb923c', s=36, edgecolors='white', lw=0.6, zorder=7)
    axes[1, 0].scatter([1.15, 2.45], [0.85, 2.05], color='#ef4444', marker='x', s=65, lw=2, zorder=7)
    axes[1, 0].text(-3.2, 2.5, 'Converge na bacia mais LARGA!\nFilhos na borda do funil morrem (x)', color='#fecaca', fontsize=9, fontweight='bold',
                    bbox=dict(boxstyle='round,pad=0.3', facecolor='#091224', alpha=0.82, edgecolor='#ef4444'))

    # D) Algoritmo Memético: salto global + setas ciano de busca local cravando a estrela verde!
    axm = axes[1, 1]
    # Salto de Cauchy da bacia local para a borda da bacia global
    axm.annotate('', xy=(1.12, 0.72), xytext=(-1.95, -1.15),
                 arrowprops=dict(arrowstyle='->', color='#e879f9', lw=2.5, ls='--', connectionstyle='arc3,rad=-0.28'))
    # Trilhas locais deslizando até (1.8, 1.4)
    starts = [(1.12, 0.72), (2.45, 2.15), (1.25, 2.05), (2.35, 0.78)]
    for sx, sy in starts:
        lx = np.linspace(sx, 1.80, 6)
        ly = np.linspace(sy, 1.40, 6)
        axm.plot(lx, ly, '-o', color='#22d3ee', lw=2.0, markersize=4, zorder=8)
    axm.text(-3.2, 2.5, '1. Salto Global transpõe barreira\n2. Busca Local desliza ao Ótimo ★', color='#6ee7b7', fontsize=9, fontweight='bold',
             bbox=dict(boxstyle='round,pad=0.3', facecolor='#091224', alpha=0.85, edgecolor='#10b981'))

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig03_comparacao_4_tecnicas_2d.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 04: Mutação de Cauchy / Lévy (Cauda Pesada) vs. Mutação Gaussiana (3 Painéis)
# ============================================================================
def make_fig04():
    fig, axes = plt.subplots(1, 3, figsize=(12.2, 3.65), dpi=210)
    dx = np.linspace(-7.5, 7.5, 500)
    gauss = (1 / np.sqrt(2 * np.pi)) * np.exp(-0.5 * dx**2)
    cauchy = 1 / (np.pi * (1 + dx**2))

    # Painel A: Densidade e Probabilidade de Cauda
    ax = axes[0]
    ax.plot(dx, gauss, color='#f97316', lw=2.4, label='Gaussiana $\\mathcal{N}(0,1)$')
    ax.plot(dx, cauchy, color='#e879f9', lw=2.6, label='Cauchy $\\mathcal{C}(0,1)$')
    ax.fill_between(dx, cauchy, where=(np.abs(dx) >= 3.5), color='#e879f9', alpha=0.36, label='Cauda Longa ($|\\Delta x| \\geq 3,5$)')
    ax.axvline(3.5, color='#cbd5e1', ls=':', lw=1.0, alpha=0.7)
    ax.axvline(-3.5, color='#cbd5e1', ls=':', lw=1.0, alpha=0.7)
    ax.text(-4.85, 0.175, 'P(|Δx| > 4):\n• Gauss: 0,006%\n• Cauchy: 15,6%\n(2.600× maior!)',
            ha='center', fontsize=8.2, fontweight='bold', color='#f5d0fe',
            bbox=dict(boxstyle='round,pad=0.28', facecolor='#091224', alpha=0.92, edgecolor='#e879f9'))
    ax.set_xlim(-7.6, 7.6)
    ax.set_ylim(-0.01, 0.44)
    ax.set_title('A) Densidade e Peso das Caudas', fontsize=10.8)
    ax.set_xlabel(r'Tamanho do Salto ($\Delta x$)')
    ax.set_ylabel(r'Densidade $p(\Delta x)$')
    ax.legend(loc='upper right', fontsize=7.8, framealpha=0.25)
    ax.grid(True, alpha=0.35)

    # Painel B: Série de 55 Sorteios (Padrão Voo de Lévy: muitos curtos + picos raros)
    ax = axes[1]
    rng = np.random.default_rng(19)
    t_steps = np.arange(1, 56)
    g_draws = rng.normal(0, 1.0, size=55)
    u_draws = rng.uniform(0.035, 0.965, size=55)
    c_draws = np.tan(np.pi * (u_draws - 0.5))
    ax.axhspan(-3.2, 3.2, color='#fb7185', alpha=0.10, label='Zona Retida na Bacia ($|\\Delta x| < 3,2$)')
    ax.axhline(3.2, color='#fb7185', ls='--', lw=1.2)
    ax.axhline(-3.2, color='#fb7185', ls='--', lw=1.2)
    ax.plot(t_steps, g_draws, '-o', color='#f97316', markersize=3.2, lw=1.3, alpha=0.9, label='Sorteios Gaussianos')
    ax.plot(t_steps, c_draws, '-s', color='#e879f9', markersize=3.6, lw=1.5, label='Sorteios de Cauchy')
    ax.set_ylim(-9.2, 9.2)
    ax.set_title('B) Assinatura Temporal (Curto + Salto Raro)', fontsize=10.8)
    ax.set_xlabel('Geração / Tentativa de Mutação')
    ax.set_ylabel(r'Amplitude Sorteada ($\Delta x$)')
    ax.legend(loc='lower left', fontsize=7.6, framealpha=0.28)
    ax.grid(True, alpha=0.35)

    # Painel C: Fuga da Barreira + Descida da Busca Local no Novo Vale
    ax = axes[2]
    theta = np.linspace(0, 2 * np.pi, 200)
    ax.plot(1.75 * np.cos(theta), 1.75 * np.sin(theta), ls='--', color='#fb7185', lw=1.9, label='Crista da Barreira ($R=1,75$)')
    gx = np.cumsum(rng.normal(0, 0.24, 24)) * 0.45
    gy = np.cumsum(rng.normal(0, 0.24, 24)) * 0.45
    ax.plot(gx, gy, '-o', color='#f97316', markersize=3.5, lw=1.5, label='Gaussiana (Presa)')
    # Salto longo de Cauchy cai na encosta (2.15, 2.55) e Busca Local desce até (2.95, 1.85)
    ax.annotate('', xy=(2.15, 2.55), xytext=(0.15, -0.10),
                arrowprops=dict(arrowstyle='->', color='#e879f9', lw=2.4, ls='--', connectionstyle='arc3,rad=-0.22'))
    ax.scatter([2.15], [2.55], color='#e879f9', s=55, zorder=7, edgecolors='white', label='Pouso Salto Cauchy')
    ls_x = np.linspace(2.15, 2.95, 6)
    ls_y = np.linspace(2.55, 1.85, 6)
    ax.plot(ls_x, ls_y, '-o', color='#22d3ee', markersize=4.5, lw=2.2, zorder=8, label='Busca Local → Ótimo ★')
    ax.scatter([2.95], [1.85], color='#10b981', s=135, marker='*', zorder=9, edgecolors='white', lw=0.9)
    ax.set_xlim(-2.8, 3.65)
    ax.set_ylim(-2.5, 3.15)
    ax.set_title('C) Salto Transpõe Barreira + Busca Local Crava ★', fontsize=10.8)
    ax.set_xlabel(r'$\Delta x_1$')
    ax.set_ylabel(r'$\Delta x_2$')
    ax.legend(loc='lower right', fontsize=7.5, framealpha=0.28)
    ax.grid(True, alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig04_cauchy_vs_gauss.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 05: Basin Hopping Intuitivo — Vários Pontos na Bacia -> Mesmo Mínimo & Platôs
# ============================================================================
def make_fig05():
    fig, axes = plt.subplots(1, 2, figsize=(12.2, 3.85), dpi=210)

    # Paisagem limpa com exatamente 3 bacias bem definidas (sem falsos micro-poços nas bordas)
    x = np.linspace(-3.8, 3.8, 800)
    fx = (4.35
          + 0.11 * x**2
          - 2.15 * np.exp(-(x + 2.45)**2 / 0.62)
          - 3.05 * np.exp(-(x + 0.15)**2 / 0.58)
          - 4.45 * np.exp(-(x - 2.15)**2 / 0.52))

    # Descida local exata até o fundo da bacia de cada ponto x
    dest_idx = np.zeros(len(x), dtype=int)
    step_fx = np.zeros_like(x)
    for i in range(len(x)):
        cur = i
        while True:
            left = max(0, cur - 1)
            right = min(len(x) - 1, cur + 1)
            best_n = cur
            if fx[left] < fx[best_n]:
                best_n = left
            if fx[right] < fx[best_n]:
                best_n = right
            if best_n == cur:
                break
            cur = best_n
        dest_idx[i] = cur
        step_fx[i] = fx[cur]

    # Encontrar automaticamente as 2 cristas divisoras de águas (onde muda o mínimo de destino)
    jumps = np.where(np.abs(np.diff(step_fx)) > 0.25)[0]
    c1, c2 = x[jumps[0]], x[jumps[-1]]

    # Mínimos exatos das 3 bacias
    m1_i = np.argmin(fx[x < c1])
    m2_i = np.argmin(np.where((x >= c1) & (x < c2), fx, 999.0))
    m3_i = np.argmin(np.where(x >= c2, fx, 999.0))
    x_m1, y_m1 = x[m1_i], fx[m1_i]
    x_m2, y_m2 = x[m2_i], fx[m2_i]
    x_m3, y_m3 = x[m3_i], fx[m3_i]

    # ------------------------------------------------------------------------
    # PAINEL A: Diferentes pontos de pouso na mesma bacia convergem ao MESMO mínimo!
    # ------------------------------------------------------------------------
    ax = axes[0]
    ax.axvspan(-3.8, c1, color='#f59e0b', alpha=0.06)
    ax.axvspan(c1, c2, color='#38bdf8', alpha=0.06)
    ax.axvspan(c2, 3.8, color='#10b981', alpha=0.09)
    ax.axvline(c1, color='#64748b', ls='--', lw=1.3)
    ax.axvline(c2, color='#fb7185', ls='--', lw=1.5, label='Cristas Divisoras de Bacia')

    ax.plot(x, fx, color='#cbd5e1', lw=2.3, label='Terreno Real $f(x)$')

    # Mínimos das Bacias 1 e 2
    ax.scatter([x_m1], [y_m1], color='#f59e0b', s=65, zorder=7, edgecolors='white')
    ax.scatter([x_m2], [y_m2], color='#38bdf8', s=80, zorder=7, edgecolors='white', label='Indivíduo P (Bacia 2, $f=1,3$)')
    ax.text(x_m2, y_m2 - 0.64, 'Mínimo Bacia 2\n(P: f = 1,3)', ha='center', fontsize=8.0, color='#7dd3fc', fontweight='bold')

    # 3 indivíduos A, B, C pousando em alturas muito diferentes da Bacia 3!
    pousos = [
        ('A', c2 + 0.18, '#e879f9', (c2 + 0.22, 4.88)),
        ('C', 1.62,      '#22d3ee', (2.12, 2.38)),
        ('B', 3.32,      '#fb923c', (2.68, 5.45)),
    ]
    for nome, xp, cor, txt_pos in pousos:
        yp = float(np.interp(xp, x, fx))
        ax.scatter([xp], [yp], color=cor, s=72, zorder=9, edgecolors='white', lw=1.1)
        ax.annotate(f'Pouso {nome}\n(f={yp:.1f})', xy=(xp, yp), xytext=txt_pos,
                    ha='center', fontsize=7.9, fontweight='bold', color=cor,
                    arrowprops=dict(arrowstyle='->', color=cor, lw=1.1, shrinkA=2, shrinkB=5),
                    bbox=dict(boxstyle='round,pad=0.22', facecolor='#091224', alpha=0.92, edgecolor=cor))
        # Trilha de descida sobre a curva até (x_m3, y_m3)
        tr_x = np.linspace(xp, x_m3, 18)
        tr_y = np.interp(tr_x, x, fx)
        ax.plot(tr_x, tr_y, color='#22d3ee', lw=2.2, ls='-', alpha=0.9, zorder=6)
        mid = 9
        ax.annotate('', xy=(tr_x[mid + 2], tr_y[mid + 2]), xytext=(tr_x[mid], tr_y[mid]),
                    arrowprops=dict(arrowstyle='->', color='#34d399', lw=2.2))

    ax.scatter([x_m3], [y_m3], color='#10b981', s=175, marker='*', zorder=10, edgecolors='white', lw=1.0,
               label='Mesmo Mínimo Final $x^*$ ★')
    ax.text(x_m3, y_m3 - 0.68, 'A, B e C convergem TODOS\nao mesmo mínimo x* (f=0,4 ★)!',
            ha='center', fontsize=8.1, fontweight='bold', color='#6ee7b7')

    ax.text(-2.55, 5.45, 'Bacia 1\n(Rasa)', ha='center', fontsize=8.3, color='#fcd34d', fontweight='bold')
    ax.set_xlim(-3.8, 3.8)
    ax.set_ylim(-0.65, 6.35)
    ax.set_title('A) Funil da Bacia: Pousos Diferentes → Mesmo Mínimo!', fontsize=10.8)
    ax.set_xlabel('Posição do Indivíduo no Espaço $x$')
    ax.set_ylabel('Custo / Energia $f(x)$')
    ax.legend(loc='lower left', fontsize=7.5, framealpha=0.32)
    ax.grid(True, alpha=0.32)

    # ------------------------------------------------------------------------
    # PAINEL B: Visão em Degraus (Platôs) — De "Agulha" para "Pista de Pouso"
    # ------------------------------------------------------------------------
    ax = axes[1]
    ax.axvspan(-3.8, c1, color='#f59e0b', alpha=0.05)
    ax.axvspan(c1, c2, color='#38bdf8', alpha=0.05)
    ax.axvspan(c2, 3.8, color='#10b981', alpha=0.09)
    ax.axvline(c1, color='#64748b', ls='--', lw=1.2)
    ax.axvline(c2, color='#fb7185', ls='--', lw=1.4)

    ax.plot(x, fx, color='#94a3b8', lw=1.8, ls=':', alpha=0.75, label='Paisagem Bruta $f(x)$ (AG Puro)')
    for mask_b, y_plat, lbl_b, lw_b in [
        (x <= c1, y_m1, None, 2.8),
        ((x > c1) & (x <= c2), y_m2, None, 2.8),
        (x > c2, y_m3, 'Platôs Pós-Busca Local $f(L(x))$ (Memético)', 3.6),
    ]:
        xb = x[mask_b]
        yb = np.full_like(xb, y_plat)
        ax.plot(xb, yb, color='#10b981' if lw_b > 3 else '#34d399', lw=lw_b, label=lbl_b)
        ax.fill_between(xb, yb, fx[mask_b], color='#06b6d4', alpha=0.13)

    for nome, xp, cor, _ in pousos:
        yp = float(np.interp(xp, x, fx))
        ax.plot([xp, xp], [yp, y_m3], ls='--', color=cor, lw=1.5, alpha=0.85)
        ax.scatter([xp], [y_m3], color=cor, s=62, zorder=9, edgecolors='white')

    ax.annotate('', xy=(3.72, 1.72), xytext=(c2 + 0.05, 1.72),
                arrowprops=dict(arrowstyle='<->', color='#34d399', lw=2.4))
    ax.text((c2 + 3.65) / 2, 2.15, 'Alvo do Memético:\nQualquer pouso nesta faixa\nchega ao Ótimo Global ★!',
            ha='center', fontsize=8.0, fontweight='bold', color='#6ee7b7',
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.92, edgecolor='#10b981'))

    ax.annotate('Alvo do AG Puro:\nsó o fundo estreito!', xy=(x_m3, y_m3 + 0.06), xytext=(-0.15, 4.35),
                arrowprops=dict(arrowstyle='->', color='#f97316', lw=1.8),
                ha='center', fontsize=8.0, fontweight='bold', color='#fdba74',
                bbox=dict(boxstyle='round,pad=0.24', facecolor='#091224', alpha=0.90, edgecolor='#f97316'))

    ax.text(-2.55, y_m1 + 0.24, 'Degrau Bacia 1', ha='center', fontsize=8.1, color='#a7f3d0', fontweight='bold')
    ax.text((c1 + c2) / 2, y_m2 + 0.24, 'Degrau Bacia 2', ha='center', fontsize=8.1, color='#a7f3d0', fontweight='bold')

    ax.set_xlim(-3.8, 3.8)
    ax.set_ylim(-0.65, 6.35)
    ax.set_title('B) Visão do Memético: Cada Bacia Inteira Vira um Degrau Plano', fontsize=10.8)
    ax.set_xlabel('Posição Inicial Sorteada / Cruzada $x$')
    ax.set_ylabel('Nota Final Após Refinamento $f(L(x))$')
    ax.legend(loc='upper left', fontsize=7.7, framealpha=0.30)
    ax.grid(True, alpha=0.32)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig05_basin_hopping_3d.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 06: Herança Lamarckiana vs. Efeito Baldwiniano
# ============================================================================
def make_fig06():
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 4.0), dpi=200)

    # Painel A: Agulha no Palheiro de Hinton & Nowlan (1987)
    x = np.linspace(-3, 3, 400)
    needle = np.where(np.abs(x) < 0.12, 10.0, 1.0)
    baldwin_smooth = 1.0 + 9.0 * np.exp(-x**2 / 0.65)

    ax = axes[0]
    ax.plot(x, needle, color='#f97316', lw=2.4, label='Sem Aprendizado (Agulha Cega)')
    ax.plot(x, baldwin_smooth, color='#38bdf8', lw=2.6, ls='--', label='Com Plasticidade Local (Funil Guia!)')
    ax.fill_between(x, 1.0, baldwin_smooth, color='#38bdf8', alpha=0.15)
    ax.set_title('Suavização de Hinton & Nowlan (1987)')
    ax.set_xlabel('Genótipo $g$')
    ax.set_ylabel('Aptidão Efetiva (Fitness)')
    ax.legend(loc='upper right', fontsize=8.5, framealpha=0.25)
    ax.grid(True, alpha=0.35)

    # Painel B: Velocidade de Convergência vs Diversidade
    gens = np.linspace(0, 80, 81)
    err_ga = 12.0 * np.exp(-gens / 55.0) + 4.2
    err_bald = 14.0 * np.exp(-gens / 22.0) + 1.4
    err_lam_naive = 14.0 * np.exp(-gens / 7.5) + 2.3  # converge rápido demais num subótimo sem diversidade!
    err_lam_sota = 15.2 * np.exp(-gens / 12.5) + 0.15 # Lamarckiano + Gestão de Diversidade!

    ax = axes[1]
    ax.plot(gens, err_ga, color='#f97316', lw=2.0, ls=':', label='AG Puro (Lento)')
    ax.plot(gens, err_bald, color='#38bdf8', lw=2.2, label='Baldwiniano ($f \\leftarrow f^*$, Alta Diversidade)')
    ax.plot(gens, err_lam_naive, color='#e879f9', lw=2.0, ls='--', label='Lamarckiano s/ Controle (Risco Clones)')
    ax.plot(gens, err_lam_sota, color='#10b981', lw=2.8, label='Lamarckiano + Diversidade SOTA ★')
    ax.set_title('Dinâmica: Lamarckiano vs. Baldwiniano')
    ax.set_xlabel('Gerações')
    ax.set_ylabel('Erro em Relação ao Ótimo Global')
    ax.legend(loc='upper right', fontsize=8.1, framealpha=0.28)
    ax.grid(True, alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig06_lamarck_vs_baldwin.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 07: Epistasia (Vale Curvo de Rosenbrock — Acoplamento Forte entre Genes)
# ============================================================================
def make_fig07():
    fig, ax = plt.subplots(figsize=(8.6, 4.2), dpi=200)
    x = np.linspace(-1.6, 1.8, 220)
    y = np.linspace(-0.6, 2.6, 220)
    X, Y = np.meshgrid(x, y)
    Z = np.log1p((1 - X)**2 + 65.0 * (Y - X**2)**2)

    cs = ax.contourf(X, Y, Z, levels=24, cmap='viridis_r', alpha=0.88)
    ax.contour(X, Y, Z, levels=12, colors='#1e293b', linewidths=0.6)
    fig.colorbar(cs, ax=ax, label='$\\log(1 + f(x_1, x_2))$')

    # Curva do fundo do vale y = x^2
    vx = np.linspace(-1.4, 1.5, 100)
    ax.plot(vx, vx**2, '--', color='#fde047', lw=1.6, alpha=0.8, label='Fundo do Vale Acoplado ($x_2 = x_1^2$)')

    # Dois pais excelentes no vale: P1=(-1.1, 1.21) e P2=(0.9, 0.81)
    p1 = (-1.1, 1.21)
    p2 = (0.7, 0.49)
    c_raw = (-0.2, 0.85)   # Filho por crossover aritmético cai FORA da parábola (parede cara!)
    c_mem = (0.25, 0.0625) # Reparo local desliza para o fundo do vale rumo a (1,1)!

    ax.scatter([p1[0], p2[0]], [p1[1], p2[1]], color='#38bdf8', s=95, edgecolors='white', lw=1.5, zorder=8, label='Pais Viáveis no Vale ($P_1, P_2$)')
    ax.plot([p1[0], p2[0]], [p1[1], p2[1]], ':', color='#f8fafc', lw=1.5)
    ax.scatter([c_raw[0]], [c_raw[1]], color='#ef4444', s=105, marker='X', edgecolors='white', zorder=9, label='Filho Bruto do Crossover (Cai na Barreira!)')

    ax.annotate('', xy=(0.15, 0.03), xytext=c_raw,
                arrowprops=dict(arrowstyle='->', color='#10b981', lw=2.8))
    ax.scatter([0.15], [0.03], color='#10b981', s=95, zorder=9, edgecolors='white', label='Filho Educado pela Busca Local')
    ax.scatter([1.0], [1.0], color='#fde047', s=160, marker='*', edgecolors='black', zorder=10, label='Ótimo Global (1, 1)')

    ax.text(-1.5, 2.25, 'Epistasia: $x_1$ e $x_2$ não podem mudar separados!\nO AG Puro mata o filho X; a Busca Local o salva!',
            color='#f8fafc', fontsize=9.2, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.35', facecolor='#091224', alpha=0.88, edgecolor='#38bdf8'))

    ax.set_title('Por que o AG Puro Sofre em Variáveis Acopladas (Vale Curvo de Rosenbrock)')
    ax.set_xlabel('Gene $x_1$ (ex.: Enflecamento da Asa)')
    ax.set_ylabel('Gene $x_2$ (ex.: Torção Washout da Ponta)')
    ax.legend(loc='lower right', fontsize=8.2, framealpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig07_epistasia_vale_curvo.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 08: Comparação Justa por Orçamento de Fitness (FEs) + Boxplot Estatístico
# ============================================================================
def make_fig08():
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 4.0), dpi=200)
    fes = np.linspace(100, 50000, 200)

    c_ga = 18.0 * np.exp(-fes / 22000) + 5.8
    c_pso = 17.0 * np.exp(-fes / 11000) + 4.4
    c_ils = 16.5 * np.exp(-fes / 8500) + 2.1
    c_ma100 = 17.5 * np.exp(-fes / 14000) + 0.85
    c_masota = 17.5 * np.exp(-fes / 5800) + 0.12

    ax = axes[0]
    ax.plot(fes / 1000, c_ga, color='#f97316', lw=2.0, label='AG Puro')
    ax.plot(fes / 1000, c_pso, color='#facc15', lw=2.0, label='PSO Padrão')
    ax.plot(fes / 1000, c_ils, color='#a855f7', lw=2.0, ls='--', label='ILS (1 Indivíduo)')
    ax.plot(fes / 1000, c_ma100, color='#38bdf8', lw=2.1, label='Memético Ingênuo (100% Pop)')
    ax.plot(fes / 1000, c_masota, color='#10b981', lw=2.8, label='Memético Seletivo SOTA (p=15%) ★')
    ax.set_title('Convergência pelo Mesmo Orçamento de CPU')
    ax.set_xlabel('Milhares de Avaliações de Fitness ($10^3$ FEs)')
    ax.set_ylabel('Gap p/ Ótimo Global (%)')
    ax.legend(fontsize=8.1, framealpha=0.28)
    ax.grid(True, alpha=0.35)

    # Boxplot de 30 sementes independentes
    rng = np.random.default_rng(99)
    data = [
        rng.normal(6.2, 1.6, 30),
        rng.normal(4.6, 1.3, 30),
        rng.normal(2.2, 0.9, 30),
        np.clip(rng.normal(0.18, 0.12, 30), 0.01, 1.0),
    ]
    ax = axes[1]
    bp = ax.boxplot(data, patch_artist=True, tick_labels=['AG Puro', 'PSO', 'ILS', 'Memético\nSOTA'])
    cols = ['#f97316', '#eab308', '#a855f7', '#10b981']
    for patch, col in zip(bp['boxes'], cols):
        patch.set_facecolor(col)
        patch.set_alpha(0.65)
    for med in bp['medians']:
        med.set_color('#ffffff')
        med.set_linewidth(2)
    ax.set_title('Robustez em 30 Execuções Independentes')
    ax.set_ylabel('Erro Final após 50k FEs (%)')
    ax.grid(True, axis='y', alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig08_orcamento_fe_boxplot.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 09: Inovações do HGS (Thibaut Vidal): Ponte Inviável + Biased Fitness
# ============================================================================
def make_fig09():
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 4.0), dpi=200)

    # Painel A: Duas ilhas viáveis separadas por zona inviável
    ax = axes[0]
    th = np.linspace(0, 2*np.pi, 150)
    ax.fill(-2.1 + 1.25*np.cos(th), 0.0 + 1.45*np.sin(th), color='#0ea5e9', alpha=0.22, edgecolor='#38bdf8', lw=2, label='Ilha Viável 1 (Mínimo Local)')
    ax.fill(2.1 + 1.35*np.cos(th), 0.0 + 1.55*np.sin(th), color='#10b981', alpha=0.25, edgecolor='#34d399', lw=2, label='Ilha Viável 2 (Ótimo Global ★)')
    ax.axvspan(-0.82, 0.72, color='#f43f5e', alpha=0.14, label='Região Inviável (Excede Bateria/Cap.)')

    # Ponte HGS
    px = [-1.8, -1.0, -0.1, 0.85, 2.05]
    py = [-0.2, 0.35, 0.55, 0.25, -0.1]
    ax.plot(px, py, '-o', color='#e879f9', lw=2.6, markersize=6, label='Subpopulação Inviável HGS ($\\omega_{pen}$)')
    ax.scatter([2.05], [-0.1], color='#10b981', s=140, marker='*', zorder=9, edgecolors='white')
    ax.set_xlim(-3.8, 3.8)
    ax.set_ylim(-2.2, 2.4)
    ax.set_title('Travessia Controlada de Região Inviável (HGS)')
    ax.set_xlabel('Dimensão Estrutural das Rotas')
    ax.legend(loc='lower center', fontsize=7.9, framealpha=0.3)
    ax.grid(True, alpha=0.3)

    # Painel B: Biased Fitness (Qualidade vs Diversidade)
    ax = axes[1]
    rng = np.random.default_rng(21)
    qual = rng.uniform(1, 25, 24)
    div = rng.uniform(1, 25, 24)
    survive = (qual + 0.85 * div) < 24.0
    ax.scatter(qual[survive], div[survive], color='#10b981', s=65, edgecolors='white', label='Sobreviventes (Bons + Diversos)')
    ax.scatter(qual[~survive], div[~survive], color='#ef4444', marker='x', s=65, lw=2, label='Eliminados (Ruins ou Clones)')
    # Destaca um clone de ótima qualidade sendo eliminado!
    ax.scatter([2.5], [23.5], color='#f97316', s=95, edgecolors='white', zorder=8)
    ax.annotate('Clone da Elite!\nEliminado p/ manter diversidade', xy=(2.5, 23.5), xytext=(6.2, 18.2),
                arrowprops=dict(arrowstyle='->', color='#fb923c', lw=1.6), color='#fdba74', fontsize=8.4, fontweight='bold')
    ax.set_title('Biased Fitness: Ranking de Custo + Distância')
    ax.set_xlabel('Ranking de Custo (1 = Melhor Qualidade) →')
    ax.set_ylabel('Ranking de Diversidade (1 = Mais Único) →')
    ax.invert_yaxis()
    ax.legend(loc='upper right', fontsize=8.0, framealpha=0.35)
    ax.grid(True, alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig09_hgs_inviavel_diversidade.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 10: Surrogate-Assisted Memetic Algorithms (SAMA — IA + Busca Local)
# ============================================================================
def make_fig10():
    fig, ax = plt.subplots(figsize=(8.8, 3.9), dpi=200)
    x = np.linspace(0, 10, 300)
    true_cfd = 3.5 + np.sin(x * 1.15) * 1.4 - 2.3 * np.exp(-(x - 7.4)**2 / 0.85) + 0.12 * (x - 5)**2

    sample_x = np.array([0.8, 2.4, 4.1, 5.8, 7.1, 8.9])
    sample_y = np.interp(sample_x, x, true_cfd)

    # Aproximação suave tipo Kriging / Processo Gaussiano
    dist_min = np.min(np.abs(x[:, None] - sample_x[None, :]), axis=1)
    surrogate = true_cfd + 0.32 * np.sin(x * 2.1) * np.tanh(dist_min)
    sigma = 0.75 * np.tanh(dist_min * 1.1)

    ax.plot(x, true_cfd, color='#94a3b8', lw=2.0, ls='--', label='Simulador Físico Caro Real (Ex.: CFD Navier-Stokes)')
    ax.plot(x, surrogate, color='#38bdf8', lw=2.5, label='Modelo Substituto Neural / Kriging $\\hat{f}(x)$ (Milissegundos!)')
    ax.fill_between(x, surrogate - 1.96 * sigma, surrogate + 1.96 * sigma, color='#38bdf8', alpha=0.18, label='Incerteza do Modelo ($\\pm 2\\sigma$)')
    ax.scatter(sample_x, sample_y, color='#facc15', s=75, zorder=8, edgecolors='black', label='Poucas Avaliações Reais no CFD')

    # Busca local descendo na curva substituta até x=7.4
    lx = np.linspace(6.3, 7.42, 7)
    ly = np.interp(lx, x, surrogate)
    ax.plot(lx, ly, '-o', color='#10b981', lw=2.4, markersize=5, zorder=9, label='1.000 Passos Grátis de Busca Local na IA!')
    ax.scatter([7.42], [np.interp(7.42, x, true_cfd)], color='#10b981', s=150, marker='*', zorder=10, edgecolors='white')

    ax.set_title('SAMA (2020–2026): Busca Local Acelerada por Modelo Substituto (Surrogate)')
    ax.set_xlabel('Parâmetro de Forma Geométrica $x$')
    ax.set_ylabel('Arrasto Estimado $\\hat{C}_D(x)$')
    ax.legend(loc='upper left', fontsize=8.2, framealpha=0.32, ncol=2)
    ax.grid(True, alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig10_surrogate_sama.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 11: Estudo de Caso 1 — Superfície 3D Enflecamento × Washout -> L/D da Asa!
# ============================================================================
def make_fig11():
    fig = plt.figure(figsize=(8.6, 4.8), dpi=200)
    ax = fig.add_subplot(111, projection='3d')
    ax.set_facecolor('#091224')

    sw = np.linspace(0, 32, 90)
    wo = np.linspace(-6.0, 3.5, 90)
    SW, WO = np.meshgrid(sw, wo)

    # Superfície física idêntica ao nosso aeroWingSolver.js!
    shock_drag = 12.2 * np.exp(-(SW / 13.5)**2)
    tip_stall = np.where((SW > 14.0) & (WO > -2.8), 14.5 * ((SW - 14.0) / 14.0) * np.maximum(0, (WO + 2.8) / 4.2), 0.0)
    vortex_drag = 7.8 * (1.0 - np.clip(SW / 30.0, 0, 1) * 0.72) + 1.5 * ((WO + 3.8) / 5.0)**2
    drag = 13.5 + shock_drag + tip_stall + vortex_drag
    LD = 438.0 / drag

    surf = ax.plot_surface(SW, WO, LD, cmap='viridis', alpha=0.88, edgecolor='none')

    # Trajetória Memética: Asa Reta (6°, 0.2°) -> Salto c/ Stall (26.5°, +0.7°) -> Washout Local Search (28°, -3.8°)
    path_sw = np.array([4.0, 6.5, 16.0, 26.5, 27.2, 28.0])
    path_wo = np.array([1.5, 0.2, 0.5, 0.7, -3.4, -3.8])
    path_ld = []
    for s_i, w_i in zip(path_sw, path_wo):
        sd = 12.2 * np.exp(-(s_i / 13.5)**2)
        ts = 14.5 * ((s_i - 14.0) / 14.0) * max(0, (w_i + 2.8) / 4.2) if (s_i > 14 and w_i > -2.8) else 0
        vd = 7.8 * (1.0 - min(1, s_i / 30.0) * 0.72) + 1.5 * ((w_i + 3.8) / 5.0)**2
        path_ld.append(438.0 / (13.5 + sd + ts + vd) + 0.6)

    ax.plot(path_sw, path_wo, path_ld, '-o', color='#f43f5e', lw=3.0, markersize=6, zorder=10)
    ax.scatter([28.0], [-3.8], [path_ld[-1]], color='#10b981', s=130, marker='*', edgecolors='white', zorder=12)

    ax.text(3.0, 1.2, 18.0, 'Asa Reta\n(AG Puro Trava)', color='#fdba74', fontweight='bold', fontsize=8.8,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.86, edgecolor='#f97316'))
    ax.text(22.0, 1.8, 13.5, 'Vale do Stall de Ponta!\n(Queda Temporária)', color='#fda4af', fontweight='bold', fontsize=8.8,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.86, edgecolor='#f43f5e'))
    ax.text(18.5, -5.4, 29.8, 'Pico Supercrítico ★\n(L/D = 29.5)', color='#6ee7b7', fontweight='bold', fontsize=9.2,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#091224', alpha=0.88, edgecolor='#10b981'))

    ax.view_init(elev=26, azim=-128)
    ax.set_xlabel('Enflecamento $\\Lambda$ (°)', labelpad=6)
    ax.set_ylabel('Washout Ponta $\\theta_w$ (°)', labelpad=6)
    ax.set_zlabel('Eficiência $L/D$', labelpad=4)
    ax.set_title('Paisagem 3D da Asa: Do Vale de Stall ao Pico Laminar', pad=8)
    ax.xaxis.pane.fill = False
    ax.yaxis.pane.fill = False
    ax.zaxis.pane.fill = False
    fig.colorbar(surf, ax=ax, shrink=0.58, pad=0.08, label='Eficiência $L/D$')

    fig.savefig(os.path.join(OUT_DIR, 'fig11_asa_superficie_3d.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

# ============================================================================
# FIG 12: Estudo de Caso 2 — Paisagem Sinódica 3D + Escada de Velocidade EVEJ!
# ============================================================================
def make_fig12():
    fig = plt.figure(figsize=(9.6, 4.2), dpi=200)

    # Subplot 1: Superfície 3D Periélio × Janela -> Combustível dV
    ax1 = fig.add_subplot(121, projection='3d')
    ax1.set_facecolor('#091224')
    peri = np.linspace(0.68, 1.05, 80)
    ang = np.linspace(-45, 45, 80)
    P, A = np.meshgrid(peri, ang)

    dive = np.clip((1.01 - P) / (1.01 - 0.72), 0, 1)
    syn = np.exp(-((A - 24.0) / 22.0)**2)
    local_w = -2.85 * np.exp(-((P - 0.99) / 0.065)**2)
    barrier = 2.65 * np.exp(-((dive - 0.36) / 0.14)**2)
    glob_w = -11.2 * (dive**1.4) * syn
    DV = np.clip(16.2 + local_w + barrier + glob_w + 1.8 * (1 - syn), 4.92, 18.0)

    ax1.plot_surface(P, A, DV, cmap='plasma_r', alpha=0.88, edgecolor='none')
    ax1.scatter([0.99], [12.0], [12.8], color='#f97316', s=75, edgecolors='white', zorder=10)
    ax1.scatter([0.72], [24.0], [5.0], color='#10b981', s=120, marker='*', edgecolors='white', zorder=10)
    ax1.view_init(elev=28, azim=-48)
    ax1.set_xlabel('Periélio (UA)', labelpad=5)
    ax1.set_ylabel('Janela $\\theta_0$ (°)', labelpad=5)
    ax1.set_zlabel('$\\Delta v$ (km/s)', labelpad=3)
    ax1.set_title('Funil 3D "Agulha no Palheiro" (ESA)', fontsize=10.5)
    ax1.xaxis.pane.fill = False
    ax1.yaxis.pane.fill = False
    ax1.zaxis.pane.fill = False

    # Subplot 2: Construção Gradual da Velocidade Heliocêntrica nos Estilingues
    ax2 = fig.add_subplot(122)
    u = np.linspace(0, 1, 200)
    v_ga = 15.2 + 3.8 / (1 + np.exp(-(u - 0.65) * 18))
    v_gen30 = 17.5 + 8.5 / (1 + np.exp(-(u - 0.23) * 26))
    v_gen45 = v_gen30 + 9.2 / (1 + np.exp(-(u - 0.46) * 26))
    v_gen80 = v_gen45 + 10.0 / (1 + np.exp(-(u - 0.72) * 28))

    ax2.plot(u * 100, v_ga, '--', color='#f97316', lw=2.0, label='AG Puro (~19 km/s)')
    ax2.plot(u * 100, v_gen30, color='#38bdf8', lw=1.8, alpha=0.8, label='Gen 30 (+1º Estilingue Vênus)')
    ax2.plot(u * 100, v_gen45, color='#facc15', lw=2.0, alpha=0.9, label='Gen 45 (+2º Estilingue Terra)')
    ax2.plot(u * 100, v_gen80, color='#10b981', lw=2.8, label='Gen 80 (+Catapulta Júpiter: 45 km/s!)')
    for pos, nm in [(23, 'Vênus'), (46, 'Terra'), (72, 'Júpiter')]:
        ax2.axvline(pos, color='#64748b', ls=':', lw=1.2)
        ax2.text(pos, 46.2, nm, ha='center', fontsize=8.5, color='#cbd5e1', fontweight='bold')
    ax2.set_ylim(12, 48.5)
    ax2.set_title('Construção Passo a Passo da Velocidade', fontsize=10.5)
    ax2.set_xlabel('Progresso da Viagem Terra → Saturno (%)')
    ax2.set_ylabel('Velocidade da Sonda (km/s)')
    ax2.legend(loc='lower right', fontsize=7.8, framealpha=0.32)
    ax2.grid(True, alpha=0.35)

    fig.tight_layout()
    fig.savefig(os.path.join(OUT_DIR, 'fig12_espacial_superficie_3d.png'), bbox_inches='tight', facecolor=fig.get_facecolor())
    plt.close(fig)

if __name__ == '__main__':
    for fn in [make_fig01, make_fig02, make_fig03, make_fig04, make_fig05, make_fig06,
               make_fig07, make_fig08, make_fig09, make_fig10, make_fig11, make_fig12]:
        fn()
        print('Generated:', fn.__name__)
