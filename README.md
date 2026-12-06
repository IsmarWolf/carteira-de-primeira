# Carteira de Primeira

Quiz em pixel art para estudar para a prova teórica da CNH, com as 1.500 questões do **Banco Nacional de Questões** (CNH do Brasil – Ministério dos Transportes / Senatran). Cada questão vem com uma cena animada em pixel art (estilo top‑down 16‑bit) ou uma ilustração do tema, e 136 placas do CTB desenhadas por código.

## Como jogar
Clique aqui para jogar no browser
https://ismarwolf.github.io/carteira-de-primeira/

ou

Baixe o código e abra o `index.html` no navegador. Não precisa de servidor nem de instalação.

- **Trilha:** 4 módulos com lições de 10 questões. Cada módulo termina com uma prova, que é liberada depois de concluir todas as lições e exige 70% de acertos.
- **Placas:** biblioteca com as placas de regulamentação, advertência, serviços e turísticas, além de um quiz que prioriza as placas que você ainda não acertou.
- **Revisar:** questões erradas, treino relâmpago, só difíceis e **modo infinito**.
- **Mecânicas:** vidas, XP, combo (+1 no multiplicador a cada acerto seguido, até x10), semáforos na barra de progresso e replay com som no fim de cada lição.
- **Salvar:** o progresso fica no navegador, e o botão 💾 exporta um arquivo ou um código de save.

Atalhos: teclas `1`–`4` escolhem a alternativa, `Enter` verifica ou continua e `Esc` sai.

## Estrutura

| Arquivo | O que é |
|---|---|
| `index.html`, `app.js`, `app.css` | O jogo |
| `PixelSceneRenderer.js` | Cenas procedurais em Canvas, 160×90 escalonado sem suavização |
| `PlacasCTB.js` | Placas do CTB desenhadas em vetor e convertidas para pixel art |
| `cenas.html` | Visualizador para testar combinações de cena |
| `Perguntas` | Texto original do Banco Nacional de Questões |
| `tools/build_questions.py` | Converte `Perguntas` em `data/questions.js` e `data/questions.json` e escolhe a cena de cada questão |
| `DESIGN.md` | Plano de UI e boas práticas aplicadas |

Para regenerar os dados depois de editar `Perguntas`:

```bash
python3 tools/build_questions.py
```

## Observações

- As ilustrações são escolhidas automaticamente por regras de palavras‑chave. Algumas podem não combinar perfeitamente com a pergunta.
- Os desenhos das placas são simplificações fiéis à forma, cor e símbolo das placas oficiais.
