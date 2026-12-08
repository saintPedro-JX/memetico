# Manual de Estudos Completo — HGS (Vidal), Estudo de Caso 5G 3D e Guia Total do Simulador

Este manual foi estruturado para que você domine **100% da teoria, das equações, do código real e de cada número/gráfico exibido na tela** durante o seminário de **18 slides** sobre **Algoritmos Meméticos** ([apresentacao_20_slides.html](file:///C:/Users/Pedro/.gemini/antigravity/scratch/memetic-aero-space/docs/apresentacao_20_slides.html) e simulador ao vivo em http://127.0.0.1:5174/?proto=5g).

> [!TIP]
> **Ponte Direta entre os Dois Casos da Apresentação (Slides 13 a 17):**
> - **Slide 13 (Panorama das 3 Gerações):** Explica conceitualmente a evolução desde operadores locais fixos (1ª Ger.) e portfólios multimeme auto-adaptativos (2ª Ger.) até o acoplamento com Aprendizado de Máquina (3ª Ger.).
> - **Slide 14 (`HGS` — Thibaut Vidal):** Nosso **exemplo combinatório clássico consolidado** (1ª geração levada ao estado da arte em rotas com vizinhanças determinísticas fixas + *Biased Fitness*).
> - **Slides 15 a 17 (Estudo de Caso 3D — Rede 5G mmWave em Montanhas):** Nossa **simulação contínua 3D de 3ª geração**, onde duas IAs online (**Processo Gaussiano Kriging** + **Rede Neural Q-Learning**) controlam e aceleram a busca local em tempo real no navegador.

---

## Parte I — O Marco Combinatório Consolidado: *Hybrid Genetic Search* (`HGS` — Vidal, 2012–2022) — Slide 14

![HGS — Ponte Inviável e Biased Fitness](slides_assets/fig09_hgs_inviavel_diversidade.png)

#### Qual problema ele resolve?
O **Problema de Roteamento de Veículos Capacitado e com Janelas de Tempo (`CVRP / VRPTW`)**: atender centenas ou milhares de clientes com uma frota de caminhões/drones minimizando a distância total, sem violar a carga máxima de cada veículo nem o horário permitido de entrega. É o motor oficial da biblioteca industrial `PyVRP` e vencedor do desafio mundial *12th DIMACS Implementation Challenge*.

#### Por que ela representa o ápice da abordagem determinística de 1ª Geração?
Porque o conjunto de operadores de busca local (`2-opt`, `Relocate`, `Exchange` e `SWAP*`) é **determinístico e fixo** ao longo de toda a execução: não há rede neural nem modelo substituto — toda a eficiência vem da geometria combinatória desenhada pelo especialista humano somada à gestão rigorosa de diversidade.

#### Os 3 Mecanismos Técnicos do Slide 14 (como explicar em sala)

1. **Relaxação Adaptativa de Inviabilidade ($\omega_{\text{pen}}$ — "Ponte Inviável"):**
   - **O problema:** Quando os veículos operam perto de 98% da capacidade, qualquer troca entre duas rotas estoura o peso máximo. O espaço de soluções válidas vira um arquipélago de **ilhas viáveis isoladas**; uma busca que proíba soluções inviáveis fica presa na primeira ilha.
   - **A solução do HGS:** Ele mantém **duas subpopulações separadas** (uma viável e outra inviável) e avalia soluções com custo penalizado:
     $$f_{\text{pen}}(x) = \text{Distância}(x) + \omega_{\text{pen}} \cdot \text{ExcessoCarga}(x)$$
   - A cada poucas dezenas de iterações, o algoritmo mede a fração de filhos viáveis gerados: se quase todos nascem inviáveis, ele **aumenta** $\omega_{\text{pen}}$ (força retorno à viabilidade); se todos nascem viáveis, ele **reduz** $\omega_{\text{pen}}$ (permite atravessar regiões inviáveis controladas rumo a uma bacia melhor).

2. **Busca Local Granular e Operador `SWAP*` em $\mathcal{O}(n^2)$ amortizado:**
   - Testar trocas entre todos os clientes num mapa com $1.000$ entregas custaria milhões de operações por filho.
   - O HGS restringe os movimentos locais apenas aos **$k$ vizinhos geográficos mais próximos** (*Granular Search*, tipicamente $k = 20$).
   - O operador **`SWAP*`** troca dois clientes entre duas rotas diferentes **inserindo cada um na melhor posição possível da outra rota** (e não apenas trocando os assentos originais), resolvendo cruzamentos entre rotas.

3. **Sobrevivência por *Biased Fitness* (Eliminação Determinística de Clones):**
   - Como a busca local leva soluções diferentes para o **mesmo mínimo local**, sem proteção a população encheria de clones rapidamente.
   - O HGS ranqueia cada indivíduo combinando **qualidade** e **originalidade**:
     $$\text{BF}(i) = \text{Rank}_{\text{Custo}}(i) + \left(1 - \frac{n_{\text{elite}}}{N}\right) \cdot \text{Rank}_{\text{Distância}}(i)$$
   - Onde a distância entre duas rotas é medida pela **fração de arestas diferentes** (*Broken Pairs Distance*). Um clone exato tem distância **zero** ao vizinho mais próximo (pior $\text{Rank}_{\text{Distância}}$) e é **descartado imediatamente** — enquanto duas rotas distintas em vales diferentes que empatem com o mesmo custo `500` têm distância alta e **ambas sobrevivem**!

---

## Parte II — Estudo de Caso 3D Principal (3ª Geração): Cobertura 5G mmWave em Terreno Montanhoso (`Slides 15–17`)

> [!IMPORTANT]
> **Autenticidade Algorítmica 100% Real:**
> No arquivo [relay5gDrLMaSolver.js](file:///C:/Users/Pedro/.gemini/antigravity/scratch/memetic-aero-space/src/solvers/relay5gDrLMaSolver.js), **não existe nenhuma animação pré-gravada**. Toda vez que a página abre ou que você clica em **`🎲 Nova Semente`**, o navegador resolve em `~650 ms`:
> - `124` receptores 3D com *Ray-Casting* de obstrução na cordilheira;
> - Eliminação de Gauss-Jordan matricial $(K + \lambda I)\boldsymbol{\alpha} = \mathbf{y} - \bar{y}$ do **Processo Gaussiano Kriging** a cada geração;
> - *Forward* e *Backpropagation* real dos pesos $W_1, b_1, W_2, b_2$ da **Rede Neural Q-Learning (`5 → 10 → 3`)** durante 65 gerações.

![Resultados Reais do Estudo de Caso 5G 3D](slides_assets/fig15_5g_mountain_results.png)

### 1. A Física do Problema no Espaço 3D (Slide 15)

Imagine uma região alpina de **$16 \times 16\text{ km}$** ($x, z \in [-8, +8]\text{ km}$) com um grande maciço montanhoso central cercado por picos secundários e **4 vales habitados** que ficaram sem comunicação (totalizando **$124$ estações receptoras no solo**, ponderadas pela demanda $w_m$):
- **Vila Norte** ($34$ receptores, vale profundo ao norte);
- **Vale Leste** ($30$ receptores, protegido por duas cristas laterais);
- **Distrito Sul** ($32$ receptores, atrás da encosta sul);
- **Polo Oeste** ($28$ receptores, encaixado no cânion oeste).

Queremos posicionar **4 Drones-Relé 5G mmWave (`28 GHz`)** no espaço 3D.

#### O Cromossomo / Genoma Contínuo de 16 Dimensões ($\mathbf{x} \in \mathbb{R}^{16}$)
Cada indivíduo da população codifica $4\text{ drones} \times 4\text{ variáveis contínuas} = 16\text{ genes}$:
$$\mathbf{x} = \big[\underbrace{x_1, z_1, \Delta h_1, \phi_1}_{\text{Relé \#1}},\; \underbrace{x_2, z_2, \Delta h_2, \phi_2}_{\text{Relé \#2}},\; \underbrace{x_3, z_3, \Delta h_3, \phi_3}_{\text{Relé \#3}},\; \underbrace{x_4, z_4, \Delta h_4, \phi_4}_{\text{Relé \#4}}\big]$$
Onde para cada drone $k \in \{1, 2, 3, 4\}$:
- $x_k \in [-7{,}6;\, +7{,}6]\text{ km}$: posição Leste–Oeste;
- $z_k \in [-7{,}6;\, +7{,}6]\text{ km}$: posição Norte–Sul;
- $\Delta h_k \in [0{,}18;\, 1{,}35]\text{ km}$: altitude de voo **acima do relevo local** ($y_k = H(x_k, z_k) + \Delta h_k$);
- $\phi_k \in [-\pi, +\pi]\text{ rad}$: **ângulo de azimute horizontal** para onde a antena direcional *Phased-Array* do drone está apontada.

#### Os 4 Fenômenos Físicos que Tornam o Espaço Altamente Multimodal e Epistático

1. **Sombra Topográfica (*Ray-Casting* 3D) e Difração *Knife-Edge*:**
   - Sinais 5G de ondas milimétricas (`28 GHz`) comportam-se quase como feixes ópticos: **não atravessam rocha**.
   - Para cada receptor $m$ e cada drone $k$, o solver traça a reta 3D entre o drone e o receptor e amostra $8$ pontos intermediários comparando a altura do raio $y_{\text{raio}}(s)$ com a altura da montanha $H(x(s), z(s))$.
   - Se a montanha intercepta o raio ($\delta_{\text{obs}} > 0{,}025\text{ km}$, regime **NLOS — *Non-Line-of-Sight***), aplica-se a perda física por difração em gume de faca (*Knife-Edge*):
     $$L_{\text{sombra}} = \min\big(44{,}0\text{ dB},\; 19{,}5 + 38{,}0 \cdot \delta_{\text{obs}}\big)$$
   - Perder $20\text{ a }44\text{ dB}$ derruba a potência recebida em **$100\times$ a $25.000\times$**! Por isso um drone escondido atrás de uma encosta deixa a vila inteira às escuras.

2. **Feixe Direcional *Phased-Array* (Forte Epistasia entre Posição e Azimute):**
   - Para vencer a atenuação em `28 GHz`, o drone usa uma antena direcional com abertura principal de $\sim 50^\circ$:
     $$G(\Delta\phi) = 16{,}5 \cdot \cos^6\left(\frac{\Delta\phi}{2}\right) - \mathbb{I}(|\Delta\phi| > 1{,}05\text{ rad})\cdot 9{,}0\text{ dB}$$
   - **Por que isso destrói o AG Tradicional Puro (Epistasia do Slide 10)?** Se o crossover mover um drone da esquerda para a direita da vila ($x_k, z_k$), mas não girar simultaneamente o ângulo $\phi_k$ da antena na proporção trigonométrica exata, o cone de sinal passa a apontar para o vazio e o indivíduo ótimo vira lixo!

3. **Relação Sinal-Ruído-mais-Interferência (`SINR`) Co-Canal:**
   - Dois drones apontando para a mesma vila na mesma frequência geram **interferência mútua**:
     $$\text{SINR}_m = \frac{P_{\text{rx}, k^*}}{N_0 + 1{,}85 \sum_{j \neq k^*} P_{\text{rx}, j}}, \qquad \text{SINR}_m\text{ (dB)} = 10\log_{10}(\text{SINR}_m)$$
   - O receptor $m$ só atinge cobertura 5G banda larga plena se **$\text{SINR}_m \ge 8{,}5\text{ dB}$** (modelado suavemente pela sigmoide logística $\sigma((\text{SINR}_m - 8{,}5)\cdot 0{,}55)$).

4. **Penalidade Energética de Altitude + Árvore Geradora Mínima (*Backhaul* Aéreo):**
   - *"Por que o algoritmo simplesmente não sobe todos os drones a $5\text{ km}$ de altura para ver tudo de cima?"*
   - Porque: (a) pairar acima da altitude econômica ($\Delta h_k > 0{,}72\text{ km}$) sofre penalidade quadrática de bateria/vento $\lambda_E (\Delta h_k - 0{,}72)^2$, além de aumentar a perda por distância 3D ($24\log_{10} d_{\text{3D}}$); e (b) os 4 drones precisam formar uma **Árvore Geradora Mínima (`MST` de Prim)** com enlaces inter-drones $d_e \le 8{,}6\text{ km}$ para retransmitir os dados uns aos outros (linhas amarelas aéreas!).
   - Logo, a **solução física ótima** é pousar virtualmente os 4 drones **nas 4 cristas/ombros estratégicos ao redor do maciço central**, em altitude moderada, cada um apontando seu cone *Phased-Array* para um dos 4 vales e interligados pelo anel *Backhaul*!

---

### 2. Como as 2 IAs de 3ª Geração Funcionam Juntas no Caso 5G (Slide 16)

#### Módulo IA 1 — Modelo Substituto Processo Gaussiano / Kriging Online (`OnlineKrigingSurrogate`)
Cada avaliação física exata `evaluate5GExact` executa $124 \times 4 \times 8 = 3.968$ consultas topográficas + trigonometria. Para acelerar a busca local sem explodir o custo computacional:
1. O Kriging guarda até **$46$ amostras físicas reais** $(\mathbf{x}_i, J_i)$ visitadas recentemente.
2. Usa um **Kernel RBF Anisotrópico com Distância Angular Circular em $S^1$** (detalhe matemático crucial: nos genes de azimute $\phi_k$, a diferença entre $+3{,}10\text{ rad}$ e $-3{,}12\text{ rad}$ é embrulhada módulo $2\pi$ para $0{,}06\text{ rad}$, respeitando a periodicidade do círculo!).
3. Ao fim de cada geração, resolve o sistema linear simétrico regularizado $(K + 0{,}045\,I)\boldsymbol{\alpha} = \mathbf{y} - \bar{y}$ e calcula simultaneamente $(K + 0{,}045\,I)^{-1}$ por **eliminação de Gauss-Jordan com pivoteamento parcial**.
4. Para qualquer novo ponto candidato $\mathbf{x}$, o Kriging prevê instantaneamente **duas grandezas**:
   - **Média prevista $\hat{\mu}(\mathbf{x})$:** quanto de cobertura 5G a IA acha que aquela configuração terá;
   - **Desvio-padrão $\hat{\sigma}(\mathbf{x})$:** quanta **incerteza** a IA tem naquela região (perto de pontos já testados $\hat{\sigma} \to 0$; em montanhas inexploradas $\hat{\sigma}$ é alto).
5. **Onde o Kriging entra no Ciclo Memético?** Em **dois pontos**:
   - **Filtro Seletivo (Losango `"Refinar Filho?"` do Organograma do Slide 12):** Só rodamos busca local nos filhos cujo potencial otimista $\text{UCB}(\mathbf{x}) = \hat{\mu}(\mathbf{x}) + 0{,}35\,\hat{\sigma}(\mathbf{x})$ supera o top-5 da população!
   - **Meme 3 (Triagem Virtual `13:1`):** Testa **$26$ vizinhos virtuais grátis** no Kriging, ordena pelo $\text{UCB}$ e só chama o *Ray-Casting* 3D físico nos **$2$ melhores** ($26 / 2 = 13\times$ de aceleração local!).

#### Módulo IA 2 — Controlador Neural Q-Learning (`NeuralQController`, MLP `5 → 10 → 3`)
Em vez de usar um único operador local fixo, o algoritmo modela a escolha do meme como um **Processo de Decisão de Markov ($\text{MDP}$)** controlado por uma rede neural MLP *LeakyReLU* (`5` entradas $\to$ `10` neurônios ocultos $\to$ `3` valores $Q_\theta$):
- **As 5 entradas do Estado $\mathbf{s}_t \in [0, 1]^5$:** `[Entropia/Diversidade da População, Ganho Recente do Líder, Contador de Estagnação, Erro Atual do Kriging RMSE/15, Progresso da Geração t/65]`.
- **Política Estocástica de Boltzmann:** Converte as 3 saídas $Q_\theta(\mathbf{s}_t, a)$ nas probabilidades $\pi_{\text{RL}}(a \mid \mathbf{s}_t) \propto \exp(Q_\theta(\mathbf{s}_t, a)/\tau)$ exibidas ao vivo no Gráfico 2.
- **Recompensa e Treinamento Online (*TD-Backprop*):** Ao fim de cada geração, a rede recebe recompensa $r_t = 0{,}85\,\Delta f_{\text{best}} + \text{BônusDiversidade} + \text{BônusSurrogate}$ e ajusta seus pesos $W_1, b_1, W_2, b_2$ via *Backpropagation* do erro de Bellman $\delta_{\text{TD}} = r_t + \gamma \max_{a'} Q_\theta(\mathbf{s}_{t+1}, a') - Q_\theta(\mathbf{s}_t, a_t)$:

| Meme | Nome no Simulador | O que faz geometricamente nos Drones | Quando é mais útil |
| :--- | :--- | :--- | :--- |
| **Meme 1** | `M1: Subida Crista LOS` | Calcula a diferença finita de altura da montanha $(\nabla_x H, \nabla_z H)$ ao redor de um drone e empurra-o encosta acima na direção da vila, subindo $+80\text{ m}$ de altitude. | **Início da busca / Fuga de sombra:** tira os drones presos no fundo escuro dos vales e leva-os para o topo iluminado das cristas. |
| **Meme 2** | `M2: Alinhar Feixe & SINR` | Calcula o ângulo exato $\text{atan2}(\Delta z, \Delta x)$ entre cada drone e o centro da vila mais próxima (girando o cone $\phi_k$) e aplica **repulsão vetorial** se dois drones estiverem a menos de $4{,}5\text{ km}$ causando interferência co-canal. | **Meio da busca:** acopla posição + azimute (resolve a epistasia!) e separa os 4 drones para que cada um cuide de uma vila diferente. |
| **Meme 3** | `M3: Busca Local Kriging IA` | Gera $26$ perturbações finas multivariáveis $(x, z, \Delta h, \phi)$ nos 4 drones, avalia todas de graça via $\hat{\mu}(\mathbf{x}) + 0{,}35\,\hat{\sigma}(\mathbf{x})$ no Processo Gaussiano e valida as $2$ campeãs na física 3D. | **Meio-fim da busca (após o GP aprender):** quando o erro do Kriging cai abaixo de $\sim 6\%$, ele refina os 16 parâmetros contínuos com altíssima eficiência! |

> [!NOTE]
> **Fenômeno Emergente Sensacional para Destacar na Apresentação:**
> Ninguém programou uma regra `if (geracao > 35) use Meme 3`! No início (Gerações `0–20`), o erro do Kriging ainda é alto (`±14%`), então quando a Rede Neural tenta o Meme 3 ela ganha pouca recompensa e prefere **Meme 1 e Meme 2**. Porém, conforme o banco de amostras do Kriging amadurece e o **`RMSE Kriging` cai para `±5%`** (linha tracejada amarela descendo), o Meme 3 passa a acertar em cheio — a Rede Neural percebe isso via *Backpropagation* e **sobe sozinha a probabilidade $\pi_{\text{RL}}(\text{Meme 3})$ para mais de `50%`** (curva verde subindo no Gráfico 2)!

---

## Parte III — Dicionário Visual Completo do Simulador 3D (Cada Informação na Tela)

![Interface Completa do Simulador 3D 5G na Geração 65](slides_assets/fig16_simulador_5g_hud.png)

### 1. O que significa cada objeto e cor na Cena 3D Central?

| Elemento Visual 3D | Cor / Formato | Significado Físico e Algorítmico Exato |
| :--- | :--- | :--- |
| **Malha da Cordilheira** | Azul-ardósia escuro c/ manchas **verde-ciano iluminadas** | Topografia real $16 \times 16\text{ km}$. As manchas brilhantes no chão são calculadas em tempo real mostrando onde os cones 5G batem **sem bloqueio de montanha**. |
| **Bolinhas nas 4 Vilas** | **Verde-esmeralda** (`#10b981`) | Estações receptoras com **cobertura 5G plena** ($\text{SINR}_m \ge 8{,}5\text{ dB}$ e visada limpa). |
| **Bolinhas nas 4 Vilas** | **Amarelo-âmbar** (`#f59e0b`) | Estações com **sinal marginal/fraco** ($3{,}5 \le \text{SINR}_m < 8{,}5\text{ dB}$, borda de lóbulo ou interferência). |
| **Bolinhas nas 4 Vilas** | **Vermelho-rosa** (`#f43f5e`) | Estações **sem serviço / bloqueadas** ($\text{SINR}_m < 3{,}5\text{ dB}$, escondidas na sombra da montanha). |
| **4 Drones c/ Rotores Girando (`📡 Relé #1..#4`)** | Corpo escuro + anel LED colorido + haste vertical verde | Posição 3D atual dos **4 drones do Algoritmo Memético (`DRL-MA + Kriging`)**. A linha vertical verde até o chão mostra a altitude $\Delta h_k$ acima da crista. |
| **Cones Translúcidos 3D** | Azul-ciano luminoso saindo da frente de cada drone | Representam o lóbulo direcional da antena **Phased-Array ($\sim 50^\circ$)** apontado exatamente no ângulo $\phi_k$ otimizado para cada vila. |
| **Raios Verdes (`Visada 5G Limpa LOS`)** | Linhas retas verdes drone $\to$ vila | Enlaces verificados pelo *Ray-Casting* 3D que chegam ao solo **sem tocar nenhuma encosta** e com $\text{SINR} \ge 7{,}5\text{ dB}$. |
| **Raios Vermelhos (`Sombra Montanha NLOS`)** | Linhas vermelhas drone $\to$ vila | Raios **interceptados pela rocha da montanha** (difração *Knife-Edge* severa). Abundantes na Geração 0; quase somem na Geração 65 (`98% LOS`)! |
| **Linhas Aéreas Amarelas (`Malha Backhaul`)** | Segmentos amarelos ligando drone a drone | **Árvore Geradora Mínima (`MST`)** conectando os 4 drones no ar ($d_e \le 8{,}6\text{ km}$) para tráfego de dados entre eles. |
| **4 Drones Laranjas Translúcidos (`AG Puro`)** | Fantasmas laranjas sem rotores | Posição da melhor solução encontrada pelo **Algoritmo Genético Tradicional Puro** na mesma geração — note como vários ficam mal posicionados em encostas sombreadas ou amontoados! |

---

### 2. Painel Lateral Direito — Gráfico por Gráfico, Número por Número

#### Card Superior Direito: `Cobertura 5G SINR (%)`
- **Eixo Y (`12%` a `100%`):** Percentual ponderado da demanda das 4 vilas atendida com qualidade 5G ($\text{SINR} \ge 8{,}5\text{ dB}$). **Quanto mais alto, melhor.**
- **Eixo X (`Gen 0` a `Gen 65/65`):** Evolução ao longo das 65 gerações.
- **Curva sólida ciano $\to$ verde (`Memético`) com bolinha branca na ponta:** Trajetória do melhor indivíduo do **`DRL-MA + Kriging`**. Note o salto rápido logo nas primeiras gerações (quando o Meme 1 tira os drones da sombra do vale central) e os degraus sucessivos até **`89,7%`** (na semente padrão `42`).
- **Curva sólida laranja (`AG Puro`):** Trajetória do melhor indivíduo do AG Tradicional sem busca local — sobe devagar e estagna em **`66,7%`** porque não consegue alinhar posição + azimute simultaneamente.
- **Linha horizontal tracejada amarela (`Teto Sombra/AG (~68%)`):** Marca a barreira típica onde algoritmos evolutivos cegos travam (cobrem 2 ou 3 vilas parcialmente, mas falham na 4ª vila ou sofrem interferência co-canal).
- **Linha vertical tracejada roxa (`⚡ Salto Crista + RL`):** Marca a geração exata em que o Memético rompeu definitivamente a barreira de mínimo local e iniciou o refinamento coordenado das 4 cristas.

#### Card Central Direito: `Política Neural RL π(a|s) & Erro Kriging` (`Q-Learning + GP`)
Este gráfico tem **dois eixos Y independentes** para mostrar as duas IAs aprendendo ao vivo:
- **Eixo Y Esquerdo (`0%` a `100%`) — As 3 Curvas Sólidas da Rede Neural RL:**
  - **Azul (`π(M1: LOS)`):** Probabilidade instantânea atribuída pela rede neural ao *Meme 1 (Subida de Crista)*. Começa em ~`35–40%` e cai para `~11%` no final, quando todos os drones já estão no alto das cristas e subir mais só gastaria bateria!
  - **Roxa (`π(M2: SINR)`):** Probabilidade do *Meme 2 (Alinhamento Phased-Array & Repulsão SINR)*. Domina o meio da evolução (`~45–52%` entre as gerações 25 e 40) para apontar os 4 cones precisamente para as 4 vilas.
  - **Verde (`π(M3: Kriging)`):** Probabilidade do *Meme 3 (Busca Local Virtual via Kriging UCB)*. Começa baixa (`~25%`) enquanto o GP ainda está errando muito, e **sobe para `51%` após a Geração 38**, assumindo o comando do ajuste fino! *(Em qualquer geração, Azul + Roxa + Verde = `100%`.)*
- **Eixo Y Direito (`0` a `16`, em amarelo) — A Curva Tracejada Amarela (`RMSE Kriging`):**
  - Mostra o **erro médio quadrático *out-of-sample* (fora da amostra)** do Processo Gaussiano em pontos percentuais de cobertura.
  - Veja como ele começa alto em **`14,5`** na Geração 0 (com poucas amostras no fundo do vale) e despenca para **`5,0`** na Geração 65 conforme acumula `46` amostras estratégicas nas cristas!

#### Card Inferior Direito: `Telemetria 3ª Geração (DRL-MA + Kriging)`
- ** Selo Verde no Topo (`+23.1 pts vs AG`):** Diferença direta de cobertura a favor do Memético (`89,7% - 66,7% = +23,1` pontos percentuais de população atendida a mais com a mesma frota de 4 drones!).
- **Caixa 1 — `Cobertura 5G (SINR ≥ 8,5 dB)`:** Valor exato atual do Memético (`89,7%` em verde) comparado ao `AG Puro` (`66,7%` em laranja).
- **Caixa 2 — `SINR Médio & Linha Visada`:**
  - `14.5 dB`: Média da qualidade do sinal em todos os `124` receptores (na Geração 0 começa em apenas `0,8 dB`, puro ruído/sombra!).
  - `Visada Limpa LOS: 98%`: Fração das estações que enxergam seu drone-relé **sem nenhuma obstrução de montanha** (começa em `20%` na Geração 0 e chega a `98%`!).
- **Caixa 3 — `Erro Surrogate Kriging (GP)`:**
  - `±5.0%`: Margem atual de erro de predição *out-of-sample* do Processo Gaussiano.
  - `Amostras GP: 46 avaliações`: Tamanho atual da matriz de covariância $K_{46 \times 46}$ ativa na memória do Kriging.
- **Caixa 4 — `Decisão Rede Neural RL`:**
  - Mostra qual operador (`M1: Crista LOS`, `M2: SINR & Feixe` ou `M3: Kriging UCB`) foi sorteado pela política neural naquela geração específica.
  - `Entropia Pop: 48%`: Medida normalizada da distância média par-a-par entre os 12 genomas da população. Repare que graças ao **filtro anti-clones (`d_min = 0,14`)** e à seleção sensível à diversidade, a entropia **não colapsa a `0%`** mesmo na Geração 65!
- **As 4 Barras Horizontais Inferiores:**
  - `π_RL(Meme 1..3): XX% (YYx)`: `XX%` é a probabilidade atual da política da rede neural; `(YYx)` entre parênteses é o **contador acumulado** de quantas gerações aquele meme foi executado até ali (ex.: `13x + 27x + 25x = 65` gerações, provando que os 3 memes trabalharam em equipe!).
  - `Precisão do Modelo Substituto Kriging: 68%`: Índice visual normalizado de confiança do GP, calculado por $\text{Precisão} = \text{clamp}\big((1 - \text{RMSE}/16)\times 100\%,\; 8\%,\; 100\%\big)$. Em sementes onde o `RMSE` cai a `±2,2%`, essa barra passa de `86%`!

---

### 3. Controles Interativos e Roteiro de Demonstração Ao Vivo (2 Minutos em Sala)

Quando você clicar no botão **`📡 Abrir Simulação 3D 5G (DRL-MA + Kriging)`** no **Slide 17**, siga esta sequência de 4 cliques para impressionar a turma e o professor:

1. **Clique em `1. Caos Inicial` (e pause se quiser explicar com calma):**
   - *"Aqui na Geração 0, tanto o Algoritmo Memético quanto o AG Puro partem exatamente da mesma população inicial no vale central sombreado: apenas `20,9%` de cobertura, vários raios vermelhos bloqueados pela montanha (`NLOS`) e o Processo Gaussiano Kriging ainda tem erro alto (`±14,5%`)."*
2. **Deixe rodar em `0.8x (Didático)` ou clique nos marcos `2` $\to$ `3` $\to$ `5. 🏆 Ótimo Global`:**
   - Aponte o **Gráfico 2**: *"Observem a Rede Neural Q-Learning trabalhando ao vivo: enquanto o erro amarelo do Kriging é alto, ela usa os Memes 1 e 2 para subir as cristas e alinhar os cones Phased-Array. Assim que o erro do Kriging cai para perto de `5%`, a rede neural aprende sozinha a elevar a curva verde do Meme 3 acima de `50%`, fazendo busca local virtual 13 vezes mais barata!"*
3. **No `5. 🏆 Ótimo Global`, alterne no topo entre `Só AG Puro` e `Só Memético`:**
   - Ao clicar em **`Só AG Puro`**, a cena pinta o terreno com a cobertura do AG Puro: a turma vê imediatamente vilas inteiras cheias de bolinhas vermelhas/amarelas e feixes tortos (`66,7%`).
   - Ao clicar de volta em **`Só Memético`** (ou **`Ambos`**), as 4 vilas acendem em verde-esmeralda (`89,7%`, `98% LOS`) com o anel amarelo *Backhaul* perfeitamente fechado!
4. **O Golpe de Mestre — Clique em `🎲 Nova Semente`:**
   - *"Para mostrar que não há trajetória gravada: vou sortear uma semente aleatória nova agora."* Em menos de 1 segundo o navegador roda toda a física 3D, re-treina o Kriging e a Rede Neural do zero e entrega uma nova vitória consistente (`+20` a `+26` pontos acima do AG Puro)!

---

## Parte IV — Guia Rápido das Abas Extras 2 e 3 do Simulador (Caso Perguntem)

Na barra superior do simulador há outras duas abas de engenharia contínua que mantivemos disponíveis como bônus:

### Aba 2: `✈️ 2. Asa 3D — Túnel CFD` (Otimização Aerodinâmica Transônica `Mach 0,82`)
- **Problema:** Maximizar a eficiência aerodinâmica **$L/D$ (Sustentação / Arrasto)** de uma asa transônica parametrizada por polinômios *CST (Class-Shape Transformation)*: enflecamento (*sweep*), alongamento (*aspect ratio*), *winglet*, espessura e torção da ponta (*washout*).
- **O Meme Local:** Polimento adjunto laminar de superfície + correção acoplada de torção da ponta.
- **O que mostram os gráficos:**
  - **Gráfico 1:** Eficiência $L/D$ subindo de `~9` até `~28,5` no Memético contra `~13,2` no AG Puro (inclui um marcador didático `⚠️ Stall Ponta` na geração 32 mostrando como explorar enflecamento agressivo sem torcer a ponta causa descolamento temporário antes da busca local corrigir!).
  - **Gráfico 2 (`Corte Seccional 2D Laser PIV`):** Mostra ao vivo o corte 2D do perfil da asa dentro do túnel de vento — na asa ruim aparece uma **bolha vermelha pulsante de separação turbulenta (*stall*)**; conforme o Memético afina o perfil e ajusta o ângulo local, as linhas de corrente colam suavemente na casca (fluxo laminar verde/ciano)!

### Aba 3: `🪐 3. Missão Espacial 3D` (Trajetória Interplanetária `Terra → Vênus → Terra → Júpiter`, padrão *ESA GTOP*)
- **Problema:** Minimizar o gasto total de combustível **$\Delta v$ (em `km/s` — aqui MENOR é MELHOR!)** para levar uma sonda da Terra até Júpiter usando assistências gravitacionais (*estilingues / gravity assists*).
- **Armadilha de Mínimo Local:** Ir direto `Terra → Júpiter` (transferência de Hohmann simples) é um mínimo local fácil, porém caríssimo em propelente ($\Delta v \approx 14{,}2\text{ km/s}$). O ótimo global exige mergulhar **primeiro para dentro rumo a Vênus**, pegar impulso gravitacional em Vênus e de volta na Terra, e só então disparar para Júpiter ($\Delta v < 9{,}2\text{ km/s}$), o que exige acertar uma janela estreitíssima de datas planetárias acopladas!
- **O Meme Local:** Programação Quadrática Sequencial (`SQP`) ajustando datas de encontro e altitudes de *flyby* sobre os arcos orbitais de Lambert.
- **Gráfico 2 (`Perfil de Velocidade Heliocentrica V(s)`):** Mostra os **picos agudos de ganho de velocidade "grátis"** exatamente nos instantes dos estilingues gravitacionais em Vênus e na Terra!

---

## Parte V — Perguntas Clássicas de Professor / Banca e Respostas Técnicas Prontas

1. **"Não é injusto comparar 65 gerações do Memético com 65 gerações do AG Puro, já que o Memético faz busca local dentro da geração?"**
   - **Resposta pronta:** *"Excelente ponto — destacamos exatamente isso no **Slide 11**! Em 1 geração memética gastam-se mais avaliações físicas (`FEs`) do que em 1 geração de AG puro. É justamente por isso que usamos duas técnicas no estudo de caso 5G: primeiro, **busca local seletiva** (só refinamos o subconjunto filtrando pelo UCB, e não 100% da população); segundo, o **Meme 3 via Kriging Surrogate** faz 26 avaliações virtuais na matriz Gaussiana para apenas 2 avaliações físicas de Ray-Casting (economia de 13 para 1). E como mostrado no gráfico por orçamento fixo de FEs do Slide 11, mesmo igualando estritamente o total de avaliações de função, o AG Puro estagna na barreira de epistasia enquanto o Memético Seletivo converge."*

2. **"Por que vocês usaram Processo Gaussiano (Kriging) em vez de uma Rede Neural comum como Surrogate no problema 5G?"**
   - **Resposta pronta:** *"Porque em otimização online com poucas dezenas de amostras (`46` pontos em $\mathbb{R}^{16}$), uma rede neural comum só entrega um número pontual $\hat{y}$ e sofre sobreajuste, sem saber onde ela está 'chutando'. O Processo Gaussiano entrega analiticamente a **variância epistêmica $\hat{\sigma}^2(\mathbf{x})$** — ou seja, ele sabe onde tem incerteza alta — permitindo usar o critério **Upper Confidence Bound ($\hat{\mu} + \kappa\hat{\sigma}$)** para equilibrar explotação onde o modelo já é preciso e exploração onde há incerteza."*

3. **"No DRL-MA, a Rede Neural Q-Learning foi pré-treinada antes em milhares de montanhas ou aprende na hora?"**
   - **Resposta pronta:** *"Na literatura existem as duas variantes: treinamento offline em família de instâncias e aprendizado online *tabula rasa*. No nosso simulador implementamos o **Q-Learning Neural Online puro**: a rede `5 → 10 → 3` nasce com pesos aleatórios pequenos na Geração 0 e aprende em tempo real durante a própria execução via *Temporal-Difference Backpropagation*, adaptando-se a qualquer topografia nova sem precisar de dataset prévio."*

4. **"Qual regime de herança o estudo de caso 5G utiliza: Lamarckiano ou Baldwiniano?"**
   - **Resposta pronta:** *"Utilizamos **Herança Lamarckiana com Proteção Explícita de Entropia** (como sintetizado nos Slides 08 e 12): quando um dos 3 memes melhora as posições e os azimutes $\phi_k$ dos drones, o genoma refinado $\mathbf{c}^*$ substitui diretamente o filho, acelerando a convergência no vale epistático; e para evitar o efeito colateral lamarckiano de clonagem prematura, aplicamos imediatamente o filtro métrico anti-clones $\text{dist}(\mathbf{c}^*, P_t) \ge d_{\min}$."*

5. **"O que acontece se dois indivíduos encontrarem soluções com a mesma cobertura 5G (ex.: 88%), mas posicionando os drones em cristas diferentes? O filtro anti-clones apaga o segundo?"**
   - **Resposta pronta:** *"Não! O filtro anti-clones mede a distância euclidiana/angular **no espaço de decisão $\mathbb{R}^{16}$** ($\text{dist}(\mathbf{c}^*, P_t) < d_{\min}$, com tratamento circular em $[-\pi, \pi]$ nos azimutes), e **não** a diferença de fitness. Duas configurações distintas com mesmo valor de cobertura têm distância alta no espaço de variáveis, portanto **ambas são preservadas**, enriquecendo o crossover nas gerações seguintes."*
