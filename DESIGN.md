# Carteira de Primeira — Plano de UI

## Para quem e para quê
Quem estuda para a prova teórica da CNH, quase sempre no celular, em sessões curtas (ônibus, intervalo).
A tela tem um só trabalho: **uma pergunta de cada vez, com a situação desenhada, e feedback imediato que ensina**.

## Direção visual: "a estrada é a interface"
Em vez do verde-e-branco genérico de app de idiomas, o vocabulário visual vem do próprio assunto:
asfalto, tinta de faixa e as cores oficiais das placas. Cada cor tem o mesmo significado que tem na rua.

| Token | Hex | Papel (igual ao da sinalização) |
|---|---|---|
| asfalto | `#1B1D22` | fundo |
| pista | `#2C2F37` | superfícies, trilha, botões |
| tinta | `#F4F4EE` | texto |
| faixa (amarelo de advertência) | `#FFC20E` | ação principal, progresso, foco |
| pare (vermelho de regulamentação) | `#D7261E` | erro, vidas |
| indicação (verde) | `#1F8A4C` | acerto |
| azul de serviço | `#1D5FD1` | modo Placas |

**Tipografia** — `Pixelify Sans` (pixel, mas legível) só para títulos, números e XP;
`Nunito` 700/800 (arredondada, alta legibilidade) para perguntas e respostas. Texto sempre em caixa normal.

**Elemento memorável (só um):** a trilha de lições é uma estrada com faixa amarela tracejada; as lições são
placas de advertência (losangos) mudando de faixa, e a prova de cada módulo é uma placa PARE.
Na lição, a barra de progresso é a mesma estrada, com um carrinho pixelado andando até o fim.

## Layout
```
Trilha (home)                     Lição                              Placas
┌──────────────────────┐          ┌──────────────────────────┐       ┌──────────────────────┐
│ Carteira de Primeira  ⚡XP 🔥│          │ ✕  [==🚗======]   ♥ 5     │       │ [Quiz de placas]     │
│ Módulo 1 · título    │          │ ┌──────────────────────┐ │       │ [Nome → placa]       │
│   ◆                  │          │ │ cena pixel 16:9  [▣] │ │       │ chips: Reg Adv Ind   │
│      ◆               │          │ └──────────────────────┘ │       │ ▣ ▣ ▣ ▣ ▣            │
│         ◆            │          │ Pergunta em 20–22px      │       │ ▣ ▣ ▣ ▣ ▣  (grade)   │
│      ◆               │          │ [1 alternativa      ]    │       └──────────────────────┘
│   ⬣ PROVA            │          │ [2 alternativa      ]    │
├──────────────────────┤          │ [3 ...] [4 ...]          │
│ Trilha Placas Revisar│          ├──────────────────────────┤
└──────────────────────┘          │ feedback  [ Verificar ]  │
                                  └──────────────────────────┘
```
Coluna única de até 640px, alinhada à esquerda (texto) e centralizada (mídia). Barra de ação fixa embaixo,
ao alcance do polegar.

## Boas práticas aplicadas
**Loop de aprendizagem (estilo Duolingo)**
- Uma decisão por tela; o botão só fica ativo depois de escolher; "Verificar" → feedback → "Continuar".
- Feedback ensina: no erro mostra a resposta certa **e** o comentário/artigo do CTB; no acerto, o comentário também.
- Questão errada volta no fim da lição (repetição espaçada simples) e entra na fila "Revisar".
- Vidas (5), XP, sequência de dias e lições curtas (10 questões) para sessões de 3–5 minutos.
- Recompensa proporcional: tela final com XP, precisão e tempo; sem pop-ups extras.

**Clareza e escrita**
- Rótulos dizem o que acontece: "Verificar", "Continuar", "Tentar de novo", "Praticar esta placa".
- A legenda da cena descreve a situação, mas nunca revela a resposta (o nome da placa não aparece na legenda nem no texto alternativo).
- Erros e estados vazios orientam a próxima ação ("Nenhum erro para revisar. Faça uma lição da trilha.").

**Acessibilidade e ergonomia**
- Alvos de toque ≥ 48px; teclas 1–4 escolhem, Enter verifica/continua, Esc sai.
- Foco visível (anel amarelo 3px); `aria-live` anuncia acerto/erro; barra de progresso com `role="progressbar"`.
- Contraste AA em todos os pares de cor de texto; cor nunca é o único sinal (ícone ✓/✕ + texto).
- `prefers-reduced-motion` desliga animações de cena, carrinho e tremida do erro.
- Som 8-bit opcional, desligável, lembrado entre sessões.

**Pixel art consistente**
- Cenas a 160×90 e placas a 48×48, ambas com paleta fechada e `image-rendering: pixelated`.
- No modo Placas existe alternância Pixel ↔ Nítida, porque na prova a placa aparece em alta definição.

## Arquitetura
- `data/questions.js` — gerado por `tools/build_questions.py` a partir do arquivo `Perguntas` (1500 questões, com `cena_pixel` e `legenda_visual` automáticos).
- `PixelSceneRenderer.js` — cenas procedurais; usa `PlacasCTB` para desenhar a placa real dentro da cena.
- `PlacasCTB.js` — ~130 placas do CTB em vetor → pixel art.
- `index.html` + `app.css` + `app.js` — o jogo. `cenas.html` — visualizador de cenas para ajustes.
- Progresso salvo no `localStorage` do navegador.
