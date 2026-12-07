/* Carteira de Primeira — app (trilha, lições, modo Placas, revisão). Sem dependências. */
(function () {
  'use strict';
  const DATA = window.DETRAN_DATA || { modulos: {}, questoes: [] };
  const Q = DATA.questoes;
  const POR_ID = Object.fromEntries(Q.map(q => [q.id, q]));
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const embaralhar = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const TAM_LICAO = 10;
  const NOTA_ATALHO = 80, TAM_ATALHO = 15; // mini-prova "já sei isso": 12 de 15 libera a prova do módulo
  let animarLiberacao = null; // módulo cujo caminho deve acender na volta para a trilha
  const NOTA_PROVA = 70; // % mínima de acertos para passar (igual à prova do DETRAN: 21 de 30)
  // Combo: acertos seguidos multiplicam o XP de cada acerto
  // Cada acerto seguido soma +1 no multiplicador (x2, x3, x4…), até x10. A cor muda por faixa.
  const MULT_MAX = 10;
  const NOMES_COMBO = { 3: 'Embalou', 5: 'Pé na estrada', 7: 'Acelerando', 10: 'Turbo máximo' };
  const nivelCombo = c => { const mult = Math.max(1, Math.min(c, MULT_MAX)); return { mult, tier: mult >= 7 ? 4 : mult >= 4 ? 3 : mult >= 2 ? 2 : 1, nome: NOMES_COMBO[mult] || '' }; };
  const reduzMov = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // confete de pixels saindo de um elemento
  function confete(el, cores = ['#FFC20E', '#2EA35E', '#2E6FE0', '#E0362D', '#F4F4EE']) {
    if (!el || reduzMov()) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 18; i++) {
      const p = document.createElement('i'); p.className = 'confete';
      const a = Math.random() * Math.PI * 2, v = 50 + Math.random() * 90;
      p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${cores[i % cores.length]};--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v - 40}px;--rot:${(Math.random() - .5) * 540}deg`;
      document.body.appendChild(p); setTimeout(() => p.remove(), 750);
    }
  }
  function pulsar(el, cls) { if (!el || reduzMov()) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  const VIDAS = 5;

  /* ---------------- progresso ---------------- */
  const CHAVE = 'detran-awaits-v1';
  const P = Object.assign({ xp: 0, seq: 0, ultimoDia: null, feitas: {}, erros: [], placasVistas: {}, som: true, pixel: true }, (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } })());
  const salvar = () => {
    P.salvoEm = new Date().toISOString();
    try { localStorage.setItem(CHAVE, JSON.stringify(P)); } catch (e) { /* modo privado */ }
    atualizarTopo(); agendarNuvem();
  };
  const hoje = () => new Date().toISOString().slice(0, 10);
  function registrarDia() {
    const h = hoje(); if (P.ultimoDia === h) return;
    const ontem = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    P.seq = P.ultimoDia === ontem ? P.seq + 1 : 1; P.ultimoDia = h;
  }
  function atualizarTopo() {
    if ($('#chip-xp b').textContent !== String(P.xp)) pulsar($('#chip-xp'), 'bump');
    $('#chip-xp b').textContent = P.xp;
    $('#chip-seq b').textContent = P.seq;
    const b = $('#btn-som'); b.setAttribute('aria-pressed', P.som); b.textContent = P.som ? '🔊' : '🔈';
  }
  $('#btn-som').onclick = () => { P.som = !P.som; salvar(); if (P.som) SFX.somLigado(); };

  /* ---------------- sons (síntese 8-bit, sem arquivos) ---------------- */
  let AC, MASTER;
  function audio() {
    if (!P.som) return null;
    try {
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        MASTER = AC.createGain(); MASTER.gain.value = 0.5; MASTER.connect(comp).connect(AC.destination);
      }
      if (AC.state === 'suspended') AC.resume();
      return AC;
    } catch (e) { return null; }
  }
  // tom com envelope: f (Hz), d (s), o = {type, vol, to (slide), delay, attack}
  function tom(f, d, o = {}) {
    const ac = audio(); if (!ac) return;
    const t = ac.currentTime + (o.delay || 0), osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'square'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    const v = (o.vol ?? 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let out = g;
    if (o.lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; g.connect(fl); out = fl; }
    osc.connect(g); out.connect(MASTER); osc.start(t); osc.stop(t + d + 0.02);
  }
  function ruido(d, o = {}) {
    const ac = audio(); if (!ac) return;
    const t = ac.currentTime + (o.delay || 0), n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource(), g = ac.createGain(), fl = ac.createBiquadFilter();
    src.buffer = buf; fl.type = o.tipo || 'highpass'; fl.frequency.value = o.f || 3000;
    g.gain.value = o.vol ?? 0.08; src.connect(fl).connect(g).connect(MASTER); src.start(t);
  }
  const nota = n => 440 * Math.pow(2, (n - 69) / 12); // MIDI -> Hz
  const SFX = {
    hover: () => tom(1400, 0.025, { type: 'triangle', vol: 0.025 }),
    toque: () => { tom(880, 0.05, { type: 'triangle', vol: 0.12, to: 1320 }); ruido(0.02, { f: 5000, vol: 0.05 }); },
    nav: () => { tom(660, 0.05, { type: 'triangle', vol: 0.09 }); tom(990, 0.07, { type: 'triangle', vol: 0.09, delay: 0.045 }); },
    abrir: () => { tom(420, 0.12, { type: 'triangle', vol: 0.1, to: 900 }); ruido(0.08, { f: 2500, vol: 0.03, tipo: 'bandpass' }); },
    fechar: () => tom(800, 0.1, { type: 'triangle', vol: 0.08, to: 380 }),
    partida: () => { // motor dando partida + buzina curta
      tom(70, 0.45, { type: 'sawtooth', vol: 0.12, to: 180, lp: 900 });
      tom(140, 0.35, { type: 'square', vol: 0.04, to: 260, lp: 1200, delay: 0.05 });
      [72, 76, 79, 84].forEach((m, i) => tom(nota(m), 0.09, { vol: 0.07, delay: 0.32 + i * 0.06 }));
    },
    certo: (combo = 1) => { // arpejo que sobe meio tom a cada acerto seguido
      const b = 72 + Math.min(combo - 1, 9);
      [0, 4, 7, 12].forEach((iv, i) => tom(nota(b + iv), 0.14, { vol: 0.11, delay: i * 0.055 }));
      tom(nota(b + 24), 0.25, { type: 'triangle', vol: 0.06, delay: 0.22 });
      ruido(0.12, { f: 7000, vol: 0.025, delay: 0.2 });
      if (combo === 3 || combo === 5 || combo === 7 || combo === 10) [0, 0.09].forEach(dl => tom(nota(b + 19), 0.12, { type: 'triangle', vol: 0.1, delay: 0.36 + dl }));
    },
    errado: () => { tom(311, 0.14, { vol: 0.11, to: 233 }); tom(233, 0.26, { vol: 0.11, to: 140, delay: 0.12 }); tom(70, 0.18, { type: 'sine', vol: 0.25, delay: 0.02 }); },
    vida: () => { tom(520, 0.08, { type: 'triangle', vol: 0.08, to: 260, delay: 0.42 }); ruido(0.06, { f: 900, vol: 0.06, tipo: 'lowpass', delay: 0.42 }); },
    continuar: () => { tom(1046, 0.04, { type: 'triangle', vol: 0.07 }); tom(1568, 0.06, { type: 'triangle', vol: 0.06, delay: 0.035 }); },
    fim: (perfeita) => {
      const mel = [[72, 0], [76, .11], [79, .22], [84, .33], [79, .5], [84, .62]];
      mel.forEach(([m, dl]) => tom(nota(m), 0.16, { vol: 0.1, delay: dl }));
      [60, 64, 67, 72].forEach(m => tom(nota(m), 0.9, { type: 'triangle', vol: 0.06, delay: 0.62, attack: 0.03 }));
      if (perfeita) [88, 91, 96, 100].forEach((m, i) => tom(nota(m), 0.12, { type: 'triangle', vol: 0.06, delay: 0.95 + i * 0.07 }));
      ruido(0.4, { f: 6000, vol: 0.03, delay: 0.62 });
    },
    derrota: () => [67, 66, 65, 64].forEach((m, i) => tom(nota(m), i === 3 ? 0.6 : 0.22, { type: 'sawtooth', vol: 0.07, lp: 1400, delay: i * 0.24, to: i === 3 ? nota(62) : undefined })),
    somLigado: () => { tom(nota(76), 0.08, { vol: 0.1 }); tom(nota(83), 0.14, { vol: 0.1, delay: 0.07 }); },
  };
  const bip = () => {};

  /* ---------------- trilha ---------------- */
  const MODULOS = Object.keys(DATA.modulos).map(Number).sort();
  const LICOES = {}; // id -> {titulo, ids[]}
  const TRILHA = MODULOS.map(m => {
    const base = Q.filter(q => q.parte === 1 && q.modulo === m).sort((a, b) => a.numero - b.numero);
    const licoes = [];
    for (let i = 0; i < base.length; i += TAM_LICAO) {
      const id = `m${m}-l${licoes.length + 1}`;
      LICOES[id] = { titulo: `Módulo ${m} · lição ${licoes.length + 1}`, ids: base.slice(i, i + TAM_LICAO).map(q => q.id) };
      licoes.push(id);
    }
    const teste = Q.filter(q => q.parte === 2 && q.modulo === m).map(q => q.id);
    const prova = `m${m}-prova`;
    LICOES[prova] = { titulo: `Módulo ${m} · prova`, ids: teste, prova: true };
    const atalho = `m${m}-atalho`;
    LICOES[atalho] = { titulo: `Módulo ${m} · mini-prova`, ids: base.map(q => q.id), atalho: true, m };
    return { m, titulo: DATA.modulos[m], licoes, prova, atalho };
  });

  const metadeLicoes = mod => Math.ceil(mod.licoes.length / 2);
  // Tile "Já sei isso" no meio do caminho: trava até a metade, desbloqueia com animação e não bloqueia a lição seguinte
  let desbloqueiosPendentes = [];
  function tileAtalho(mod, feitas, pulou) {
    const half = metadeLicoes(mod), livre = feitas >= half, provaFeita = !!P.feitas[mod.prova];
    P.atalhoVisto = P.atalhoVisto || {};
    const animar = livre && !pulou && !provaFeita && !P.atalhoVisto[mod.m];
    if (animar) desbloqueiosPendentes.push(mod.m);
    const est = pulou ? 'feito' : provaFeita ? 'dispensado' : livre ? 'livre' : 'travado';
    const rot = { feito: 'Atalho usado', dispensado: 'Prova já feita', livre: 'Já sei isso', travado: `${feitas}/${half} lições` }[est];
    return `<div class="tile-atalho-wrap"><button class="tile-atalho ${est} ${animar ? 'desbloqueando' : ''}" data-acao="${est === 'livre' ? 'atalho' : est === 'travado' ? 'atalho-travado' : ''}" data-mod="${mod.m}" ${est === 'livre' ? '' : 'aria-disabled="true"'}
        aria-label="Mini-prova Já sei isso: ${est === 'livre' ? 'liberada, faça e vá direto para a prova' : est === 'travado' ? 'libera na metade do módulo' : rot}">
        <span class="tile-placa"><span class="tile-seta">${est === 'feito' ? '✓' : '»'}</span><span class="tile-cadeado" aria-hidden="true"><i></i></span></span>
        <span class="tile-rot">${rot}</span>${est === 'livre' ? '<span class="tile-sub">mini-prova</span>' : ''}</button></div>`;
  }
  function telaTrilha() {
    const offs = [0, 56, 92, 56, 0, -56, -92, -56];
    let atualMarcado = false;
    const html = TRILHA.map(mod => {
      const feitas = mod.licoes.filter(id => P.feitas[id]).length;
      const pulou = !!(P.atalhos || {})[mod.m];
      const nos = mod.licoes.map((id, i) => {
        const liberada = i === 0 || P.feitas[mod.licoes[i - 1]] || pulou;
        const feito = !!P.feitas[id];
        const atual = liberada && !feito && !atualMarcado; if (atual) atualMarcado = true;
        const cls = (feito ? 'feito' : liberada ? (atual ? 'atual' : '') : 'bloq') + (pulou && !feito ? ' pulada' : '');
        const rot = feito ? '✓' : (i + 1);
        return `<button class="no ${cls}" style="--dx:${offs[i % offs.length]}px;--i:${i}" data-licao="${id}" ${liberada ? '' : 'aria-disabled="true"'} aria-label="Lição ${i + 1}${feito ? ', concluída' : liberada ? '' : ', bloqueada'}">
          <span class="losango"></span><span class="rot">${rot}</span>${atual ? '<span class="balao">Começar</span>' : ''}</button>`
          + (i === metadeLicoes(mod) - 1 ? tileAtalho(mod, feitas, pulou) : '');
      }).join('');
      const provaFeita = P.feitas[mod.prova];
      const provaLiberada = feitas >= mod.licoes.length || pulou;
      const tentativa = (P.provas || {})[mod.prova];
      return `<section class="modulo">
        <div class="modulo-cab"><div><h2>Módulo ${mod.m}</h2><p>${esc(mod.titulo)}</p></div><span class="pct">${feitas}/${mod.licoes.length}</span></div>
        <div class="estrada ${animarLiberacao === mod.m ? 'liberando' : ''}" style="--n:${mod.licoes.length}">${nos}
          <button class="no prova ${provaFeita ? 'feito' : provaLiberada ? '' : 'bloq'}" data-licao="${mod.prova}" ${provaLiberada ? '' : 'aria-disabled="true"'} aria-label="Prova do módulo ${mod.m}, ${LICOES[mod.prova].ids.length} questões${provaLiberada ? '' : ', bloqueada até concluir as lições'}" style="--i:${mod.licoes.length}">
            <span class="losango"></span><span class="rot">${provaFeita ? '✓' : provaLiberada ? 'PROVA' : '🔒'}</span>${tentativa && !provaFeita ? `<span class="nota-prova">${tentativa.melhor}%</span>` : ''}${animarLiberacao === mod.m ? '<span class="balao balao-prova">Prova liberada!</span>' : ''}</button>
        </div></section>`;
    }).join('');
    return `<h1 class="titulo-sec">Trilha</h1><p class="sub">Lições de ${TAM_LICAO} questões do Banco Nacional. Cada módulo termina com uma prova.</p>
      <div class="cartoes"><button class="cartao destaque infinito" data-acao="infinito"><h3>Modo infinito</h3><p>Perguntas sem fim até perder as 3 vidas. Recorde: <b>${P.recordeInfinito || 0}</b> acertos.</p></button></div>${html}`;
  }

  /* ---------------- placas ---------------- */
  const GRUPOS = PlacasCTB.GRUPOS;
  let filtroPlacas = 'regulamentacao';
  const qsPorPlaca = {};
  for (const q of Q) for (const pc of new Set((q.placas && q.placas.length ? q.placas : [q.placa_id]).filter(Boolean))) { const c = PlacasCTB.normalizar(pc); (qsPorPlaca[c] = qsPorPlaca[c] || []).push(q.id); }

  function telaPlacas() {
    const filtros = Object.entries(GRUPOS).map(([k, v]) => `<button class="filtro" data-filtro="${k}" aria-pressed="${k === filtroPlacas}">${v} (${PlacasCTB.lista(k).length})</button>`).join('');
    const grade = PlacasCTB.lista(filtroPlacas).map(c => `<button class="placa-btn ${(P.placasVistas || {})[c] ? 'vista' : ''}" data-placa="${c}"><canvas data-desenha="${c}"></canvas><span class="cod">${c}</span><span class="nome">${esc(PlacasCTB.CATALOGO[c].nome)}</span></button>`).join('');
    return `<h1 class="titulo-sec">Placas</h1><p class="sub">Você já acertou ${PlacasCTB.lista().filter(c => (P.placasVistas || {})[c]).length} de ${PlacasCTB.lista().length} placas do CTB. O quiz sempre puxa primeiro as que faltam.</p>
      <div class="cartoes">
        <button class="cartao destaque" data-acao="quiz-placas"><canvas data-desenha="R-1"></canvas><h3>Quiz de placas</h3><p>10 rodadas: veja a placa e diga o que ela indica, ou ache a placa pelo nome.</p></button>
        <button class="cartao" data-acao="quiz-grupo"><canvas data-desenha="${PlacasCTB.lista(filtroPlacas)[0]}"></canvas><h3>Só ${GRUPOS[filtroPlacas].toLowerCase()}</h3><p>Quiz com as placas do filtro atual.</p></button>
        <button class="cartao" data-acao="questoes-placas"><canvas data-desenha="A-18"></canvas><h3>Questões com placa</h3><p>${Object.values(qsPorPlaca).flat().length} questões do banco que mostram uma placa.</p></button>
      </div>
      <div class="alterna" role="group" aria-label="Estilo das placas"><button data-estilo="pixel" aria-pressed="${P.pixel}">Pixel</button><button data-estilo="hd" aria-pressed="${!P.pixel}">Nítida</button></div>
      <div class="filtros" role="group" aria-label="Grupo de placas">${filtros}</div>
      <div class="grade">${grade}</div>`;
  }

  function abrirPlaca(c) {
    const info = PlacasCTB.CATALOGO[c], n = (qsPorPlaca[c] || []).length;
    const f = $('#folha');
    f.innerHTML = `<div class="folha" role="dialog" aria-modal="true" aria-labelledby="folha-tit">
      <canvas data-desenha="${c}" data-res="64"></canvas>
      <h2 id="folha-tit">${esc(info.nome)}</h2>
      <p class="meta">${c} · ${GRUPOS[info.grupo]}<br>${n ? `${n} ${n === 1 ? 'questão do banco usa' : 'questões do banco usam'} esta placa` : 'Prática com perguntas de reconhecimento'}${(P.placasVistas || {})[c] ? ' · já acertou ✓' : ''}</p>
      <div class="acoes"><button class="btn largo" data-acao="praticar-placa" data-placa="${c}">Praticar esta placa</button><button class="btn fantasma largo" data-acao="fechar">Fechar</button></div></div>`;
    f.hidden = false; SFX.abrir(); desenharPlacas(f); $('.folha .btn', f).focus();
  }
  function tocarLiberacao(m, depois) {
    const est = $('#app .estrada.liberando'); if (!est) { if (depois) depois(); return; }
    est.scrollIntoView({ block: 'start', behavior: reduzMov() ? 'auto' : 'smooth' });
    const nos = est.querySelectorAll('.no'), n = nos.length, passo = Math.max(45, Math.min(110, 2200 / n));
    est.style.setProperty('--passo', passo + 'ms');
    if (reduzMov()) { if (depois) depois(); return; }
    nos.forEach((no, i) => setTimeout(() => {
      tom(nota(72 + Math.min(i, 24) * 0.5), 0.07, { type: 'triangle', vol: 0.07 });
      if (i % 4 === 0 || i === n - 1) no.scrollIntoView({ block: 'center', behavior: 'smooth' }); // a câmera acompanha o caminho acendendo
      if (i === n - 1) { TON_FINAL(); confete(no); if (depois) setTimeout(depois, 700); }
    }, 500 + i * passo));
  }
  function abrirAtalho(m) {
    const f = $('#folha'), min = Math.ceil(TAM_ATALHO * NOTA_ATALHO / 100);
    f.innerHTML = `<div class="folha" role="dialog" aria-modal="true" aria-labelledby="atalho-tit">
      <canvas data-desenha="A-26a" data-res="48"></canvas>
      <h2 id="atalho-tit">Já sabe o módulo ${m}?</h2>
      <p class="meta">Mini-prova com ${TAM_ATALHO} questões sorteadas do módulo. Acerte ${min} (${NOTA_ATALHO}%) e a prova do módulo é liberada na hora, sem precisar fazer todas as lições.<br>Como na prova, o resultado só aparece no fim.</p>
      <div class="acoes"><button class="btn largo" data-acao="atalho-comecar" data-mod="${m}">Começar a mini-prova</button>
      <button class="btn fantasma largo" data-acao="fechar">Agora não</button></div></div>`;
    f.hidden = false; SFX.abrir(); desenharPlacas(f); $('.folha .btn', f).focus();
  }
  function iniciarAtalho(m) {
    const L = LICOES[`m${m}-atalho`], mod = TRILHA.find(x => x.m === m);
    const vistas = new Set(mod.licoes.filter(id => P.feitas[id]).flatMap(id => LICOES[id].ids)); // já respondidas nas lições
    P.atalhoUsadas = P.atalhoUsadas || {};
    let usadas = new Set(P.atalhoUsadas[m] || []);
    const chave = q => q.pergunta + '|' + (q.placa_id || '');
    const montar = () => {
      const ja = new Set(), lista = [];
      for (const id of embaralhar(L.ids)) {
        const q = POR_ID[id], k = chave(q);
        if (vistas.has(id) || usadas.has(id) || ja.has(k)) continue;
        ja.add(k); lista.push(id); if (lista.length === TAM_ATALHO) break;
      }
      return lista;
    };
    let ids = montar();
    if (ids.length < TAM_ATALHO) { usadas = new Set(); P.atalhoUsadas[m] = []; ids = montar(); } // acabaram as inéditas: recomeça o rodízio
    P.atalhoUsadas[m] = [...usadas, ...ids]; salvar();
    iniciar(ids.map(id => ({ tipo: 'q', q: POR_ID[id] })), { id: `m${m}-atalho`, titulo: L.titulo, prova: true, atalho: true, m });
  }

  function abrirProva(pid) {
    const L = LICOES[pid], t = (P.provas || {})[pid], n = L.ids.length, min = Math.ceil(n * NOTA_PROVA / 100);
    const f = $('#folha');
    f.innerHTML = `<div class="folha" role="dialog" aria-modal="true" aria-labelledby="prova-tit">
      <canvas data-desenha="R-1" data-res="48"></canvas>
      <h2 id="prova-tit">${esc(L.titulo.replace('·', '–'))}</h2>
      <p class="meta">${n} questões. Para passar, acerte pelo menos ${min} (${NOTA_PROVA}%).<br>Durante a prova não aparece se você acertou: o resultado sai no fim.<br>"Treinar antes" usa questões das lições do módulo, nunca as da prova.${t ? `<br>Sua melhor nota: <b>${t.melhor}%</b>${t.aprovado ? ' (aprovado)' : ''}` : ''}</p>
      <div class="acoes"><button class="btn largo" data-acao="prova-comecar" data-prova="${pid}">Começar a prova</button>
      <button class="btn azul largo" data-acao="prova-treinar" data-prova="${pid}">Treinar antes</button>
      <button class="btn fantasma largo" data-acao="fechar">Agora não</button></div></div>`;
    f.hidden = false; SFX.abrir(); desenharPlacas(f); $('.folha .btn', f).focus();
  }
  function iniciarProva(pid) {
    const L = LICOES[pid];
    iniciar(embaralhar(L.ids).map(id => ({ tipo: 'q', q: POR_ID[id] })), { id: pid, titulo: L.titulo, prova: true });
  }

  function fecharFolha() { if (!$('#folha').hidden) SFX.fechar(); $('#folha').hidden = true; }

  /* ---------------- revisar ---------------- */
  function telaRevisar() {
    const n = P.erros.length;
    return `<h1 class="titulo-sec">Revisar</h1><p class="sub">Questões que você errou voltam aqui até você acertar.</p>
      <div class="cartoes">
        <button class="cartao destaque" data-acao="rev-erros" ${n ? '' : 'disabled'}><h3>${n ? `Revisar ${Math.min(n, TAM_LICAO)} de ${n} erros` : 'Nenhum erro para revisar'}</h3><p>${n ? 'Acerte para tirar a questão da fila.' : 'Faça uma lição da trilha. O que você errar aparece aqui.'}</p></button>
        <button class="cartao destaque infinito" data-acao="infinito"><h3>Modo infinito</h3><p>Perguntas sem fim, misturando banco e placas, até você perder as 3 vidas. Seu recorde: <b>${P.recordeInfinito || 0}</b> acertos.</p></button>
        <button class="cartao" data-acao="rev-aleatorio"><h3>Treino relâmpago</h3><p>10 questões sorteadas de todos os módulos.</p></button>
        <button class="cartao" data-acao="rev-dificil"><h3>Só difíceis</h3><p>10 questões de nível difícil.</p></button>
      </div>`;
  }

  /* ---------------- roteamento ---------------- */
  function rota() {
    const aba = (location.hash.match(/#\/?(\w+)/) || [])[1] || 'trilha';
    document.querySelectorAll('.abas a').forEach(a => a.classList.toggle('ativa', a.dataset.aba === aba));
    $('#app').innerHTML = aba === 'placas' ? telaPlacas() : aba === 'revisar' ? telaRevisar() : telaTrilha();
    pulsar($('#app'), 'troca');
    desenharPlacas($('#app'));
    if (aba === 'trilha' && desbloqueiosPendentes.length) {
      const ms = desbloqueiosPendentes.slice(); desbloqueiosPendentes = [];
      ms.forEach(m => { P.atalhoVisto[m] = true; });
      try { localStorage.setItem(CHAVE, JSON.stringify(P)); } catch (e) { }
      const t = $('.tile-atalho.desbloqueando');
      if (t && !animarLiberacao) { t.scrollIntoView({ block: 'center', behavior: reduzMov() ? 'auto' : 'smooth' }); rota.rolou = true; }
      if (!reduzMov()) setTimeout(() => { tom(1100, 0.05, { type: 'square', vol: 0.06 }); tom(700, 0.06, { type: 'square', vol: 0.06, delay: 0.08 }); }, 600); // clique da trava
      setTimeout(() => { [72, 76, 79, 84, 88].forEach((m, i) => tom(nota(m), 0.12, { vol: 0.08, delay: i * 0.06 })); if (t) confete(t); }, reduzMov() ? 0 : 1150);
    } else desbloqueiosPendentes = [];
    if (aba === 'trilha' && animarLiberacao) { tocarLiberacao(animarLiberacao); animarLiberacao = null; }
    else if (aba === 'trilha') { const at = $('.no.atual'); if (at && !rota.rolou) { rota.rolou = true; at.scrollIntoView({ block: 'center' }); } }
  }
  window.addEventListener('hashchange', rota);

  function desenharPlacas(root) {
    root.querySelectorAll('canvas[data-desenha]').forEach(c => PlacasCTB.render(c, c.dataset.desenha, { pixel: P.pixel, res: P.pixel ? +(c.dataset.res || 48) : 256 }));
  }

  /* ---------------- cliques gerais ---------------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-licao],[data-acao],[data-placa],[data-filtro],[data-estilo]');
    if (!t) { if (e.target.id === 'folha') fecharFolha(); return; }
    if (t.closest('#licao')) return;
    if (t.dataset.licao) {
      const L = LICOES[t.dataset.licao];
      if (t.getAttribute('aria-disabled')) {
        if (L.prova) { const mod = TRILHA.find(m => m.prova === t.dataset.licao), falta = mod.licoes.filter(id => !P.feitas[id]).length; avisar(`Conclua as lições do módulo ${mod.m} para liberar a prova. Faltam ${falta}, ou faça a mini-prova "Já sei isso".`); }
        return;
      }
      if (L.prova) return abrirProva(t.dataset.licao);
      iniciar(L.ids.map(id => ({ tipo: 'q', q: POR_ID[id] })), { id: t.dataset.licao, titulo: L.titulo }); return;
    }
    if (t.dataset.filtro) { SFX.nav(); filtroPlacas = t.dataset.filtro; rota(); return; }
    if (t.dataset.estilo) { SFX.nav(); P.pixel = t.dataset.estilo === 'pixel'; salvar(); rota(); return; }
    const a = t.dataset.acao;
    if (a === 'fechar') return fecharFolha();
    if (a === 'atalho-travado') { const mod = TRILHA.find(x => x.m === +t.dataset.mod), f = mod.licoes.filter(id => P.feitas[id]).length; SFX.fechar(); return avisar(`O atalho libera quando você fizer metade das lições do módulo. Faltam ${metadeLicoes(mod) - f}.`); }
    if (a === 'atalho') return abrirAtalho(+t.dataset.mod);
    if (a === 'atalho-comecar') { fecharFolha(); return iniciarAtalho(+t.dataset.mod); }
    if (a === 'prova-comecar') { fecharFolha(); return iniciarProva(t.dataset.prova); }
    if (a === 'prova-treinar') { fecharFolha(); return treinarModulo(t.dataset.prova); }
    if (a === 'quiz-placas') return iniciar(quizPlacas(PlacasCTB.lista()), { titulo: 'Quiz de placas' });
    if (a === 'quiz-grupo') return iniciar(quizPlacas(PlacasCTB.lista(filtroPlacas)), { titulo: 'Quiz de ' + GRUPOS[filtroPlacas] });
    if (a === 'questoes-placas') return iniciar(embaralhar(Object.values(qsPorPlaca).flat()).slice(0, TAM_LICAO).map(id => ({ tipo: 'q', q: POR_ID[id] })), { titulo: 'Questões com placa' });
    if (a === 'praticar-placa') { fecharFolha(); const c = t.dataset.placa; const banco = embaralhar(qsPorPlaca[c] || []).slice(0, 8).map(id => ({ tipo: 'q', q: POR_ID[id] })); return iniciar([itemPlaca(c, 'placa-nome'), ...banco, itemPlaca(c, 'nome-placa')], { titulo: c }); }
    if (a === 'rev-erros') return iniciar(P.erros.slice(0, TAM_LICAO).map(id => ({ tipo: 'q', q: POR_ID[id] })).filter(x => x.q), { titulo: 'Revisão', revisao: true });
    if (a === 'infinito') return iniciar(loteInfinito(), { titulo: 'Modo infinito', infinito: true });
    if (a === 'rev-aleatorio') return iniciar(embaralhar(Q).slice(0, TAM_LICAO).map(q => ({ tipo: 'q', q })), { titulo: 'Treino relâmpago' });
    if (a === 'rev-dificil') return iniciar(embaralhar(Q.filter(q => q.dificuldade === 'Difícil')).slice(0, TAM_LICAO).map(q => ({ tipo: 'q', q })), { titulo: 'Só difíceis' });
    if (t.dataset.placa) return abrirPlaca(t.dataset.placa);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#folha').hidden) fecharFolha(); });

  /* ---------------- quiz de placas ---------------- */
  // Prioriza placas ainda não acertadas: repetindo o quiz, todas as placas aparecem.
  function quizPlacas(pool, qtd = TAM_LICAO) {
    const vistas = P.placasVistas || {};
    const alvo = embaralhar(pool).sort((a, b) => (vistas[a] || 0) - (vistas[b] || 0)).slice(0, qtd);
    return embaralhar(alvo).map((c, i) => itemPlaca(c, i % 2 ? 'nome-placa' : 'placa-nome'));
  }
  // Modo infinito: lotes que misturam questões do banco (sem repetir até esgotar) e placas
  let filaInfinita = [];
  function loteInfinito() {
    if (filaInfinita.length < 8) filaInfinita = filaInfinita.concat(embaralhar(Q.map(q => q.id)));
    const ids = filaInfinita.splice(0, 8);
    const placas = quizPlacas(PlacasCTB.lista(), 2);
    return embaralhar([...ids.map(id => ({ tipo: 'q', q: POR_ID[id] })), ...placas]);
  }
  function itemPlaca(c, tipo) {
    const g = PlacasCTB.CATALOGO[c].grupo, nome = PlacasCTB.CATALOGO[c].nome;
    let mesmos = PlacasCTB.lista(g).filter(x => x !== c);
    if (mesmos.length < 3) mesmos = PlacasCTB.lista().filter(x => x !== c);
    const nomes = new Set([nome]), dist = [];
    for (const x of embaralhar(mesmos)) { const nm = PlacasCTB.CATALOGO[x].nome; if (!nomes.has(nm)) { nomes.add(nm); dist.push(x); } if (dist.length === 3) break; }
    return { tipo, codigo: c, opcoes: embaralhar([c, ...dist]) };
  }

  /* ---------------- motor da lição ---------------- */
  let S = null; // estado da sessão
  const renderer = { inst: null };

  function iniciar(itens, meta) {
    itens = itens.filter(Boolean);
    if (!itens.length) return;
    S = { res: [], ultimoSinal: -1, base: itens.slice(), itens, meta, i: 0, total: itens.length, feitos: 0, vidas: meta.infinito ? 3 : VIDAS, acertos: 0, xp: 0, escolha: null, verificado: false, inicio: Date.now(), errosSessao: new Set(), primeiraTentativa: new Set() };
    document.body.classList.add('em-licao');
    $('#licao').hidden = false;
    pulsar($('#licao'), 'abre');
    SFX.partida();
    if (document.activeElement) document.activeElement.blur();
    montarItem();
    $('#licao').focus();
  }

  function sairLicao() {
    SFX.fechar();
    if (renderer.inst) renderer.inst.stop();
    S = null; $('#licao').hidden = true; document.body.classList.remove('em-licao'); rota();
  }

  const coracao = '<svg viewBox="0 0 8 7" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M1 0h2v1h2V0h2v1h1v3H7v1H6v1H5v1H3V6H2V5H1V4H0V1h1z"/><path fill="#fff" opacity=".6" d="M1 1h1v1H1z"/></svg>';

  function comboHud() {
    const c = S.combo || 0, nv = nivelCombo(c);
    if (c < 2) return `<div class="combo vazio" aria-hidden="true"></div>`;
    const pct = Math.round(nv.mult / MULT_MAX * 100);
    return `<div class="combo nivel-${nv.tier}" role="status" aria-label="Combo de ${c} acertos, multiplicador ${nv.mult} vezes">
      <span class="combo-chama" aria-hidden="true"></span><b>x${nv.mult}</b><span class="combo-n">${c}</span>
      <span class="combo-barra" aria-hidden="true"><i style="width:${pct}%"></i></span></div>`;
  }
  function mostrarCombo(nv) {
    const m = $('#licao .midia') || $('#licao .placa-grande') || $('#licao .palco-in'); if (!m) return;
    const b = document.createElement('div'); b.className = `combo-banner nivel-${nv.tier}`;
    b.innerHTML = `<b>COMBO x${nv.mult}</b><span></span>`; $('span', b).textContent = nv.nome;
    m.style.position = 'relative'; m.appendChild(b);
    confete(b, nv.tier >= 4 ? ['#ff3a2a', '#ffc20e', '#ffffff', '#ff8a20'] : undefined);
    [0, 0.1, 0.2].forEach((d, i) => tom(nota(84 + i * 4 + nv.mult), 0.14, { type: 'triangle', vol: 0.09, delay: 0.42 + d }));
    setTimeout(() => b.remove(), 1600);
  }

  function hud() {
    let pct, sinais = '';
    if (S.meta.infinito) pct = (S.acertos % 10) * 10;
    else {
      const n = S.base.length, feitos = S.res.filter(x => x !== undefined).length;
      pct = feitos >= n ? 100 : (feitos / (n + 1)) * 100 + (feitos ? 2.5 : 0);
      sinais = S.base.map((_, i) => {
        const r = S.res[i], est = r === undefined ? '' : S.meta.prova ? 'resp' : r ? 'ok' : 'erro';
        return `<span class="sinal ${est} ${i === S.ultimoSinal ? 'novo' : ''}" style="left:${((i + 1) / (n + 1)) * 100}%"></span>`;
      }).join('');
    }
    const atravessou = !S.meta.prova && S.ultimoSinal >= 0 && S.res[S.ultimoSinal] === false;
    return `<div class="hud">
      <button class="sair" data-l="sair" aria-label="Sair da lição">✕</button>
      <div class="prog ${S.base.length > 24 ? 'muitos' : ''}" role="progressbar" aria-label="Progresso da lição: ${S.res.filter(x => x).length} certas e ${S.res.filter(x => x === false).length} erradas" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}">
        <div class="prog-feito" style="width:${pct}%"></div>${sinais}<img class="carrinho ${atravessou ? 'furou' : ''}" alt="" src="${CARRO}" style="left:${Math.max(4, Math.min(97, pct))}%"></div>
      ${S.meta.prova ? '' : comboHud()}
      ${S.meta.infinito ? `<div class="contador" aria-label="${S.acertos} acertos">⚡${S.acertos}</div>` : ''}
      ${S.meta.prova || S.meta.semVidas ? '' : `<div class="vidas" aria-label="${S.vidas} vidas">${coracao}<span>${S.vidas}</span></div>`}
    </div>`;
  }

  function montarItem() {
    const atual = $('#licao .palco-in');
    if (atual && !montarItem.saindo && !reduzMov()) {
      montarItem.saindo = true; atual.classList.add('sai'); $('#licao .rodape')?.classList.add('sai');
      return setTimeout(() => { montarItem.saindo = false; montarItemAgora(); }, 140);
    }
    montarItemAgora();
  }
  function montarItemAgora() {
    if (!S) return;
    const it = S.itens[S.i];
    S.escolha = null; S.verificado = false; S.ultimoSinal = -1;
    let midia = '', pergunta = '', opcoes = '', tag = '';
    if (it.tipo === 'q') {
      const q = it.q;
      S.opcoes = embaralhar([q.correta, ...q.incorretas]);
      S.correta = S.opcoes.indexOf(q.correta);
      const placas = (q.placas && q.placas.length ? q.placas : [q.placa_id]).filter(c => c && PlacasCTB.info(c)).map(c => PlacasCTB.normalizar(c));
      const placa = placas[0] || null;
      const foco = placa && (q.placa_em_destaque || placas.length > 1);
      midia = `<figure class="midia ${foco ? 'foco-placa' : ''}" style="margin:0">
          <canvas class="cena" role="img" aria-label="${esc(q.legenda_visual)}${placas.length > 1 ? '. Há ' + placas.length + ' placas na cena.' : placa ? '. Há uma placa na cena.' : ''}"></canvas>
          ${placa ? `<div class="placa-tag ${placas.length > 1 ? 'multi n' + placas.length : ''}">${placas.map(c => `<canvas data-desenha="${c}" data-res="48"></canvas>`).join('')}</div>` : ''}
        </figure><p class="legenda">${esc(q.legenda_visual)}</p>`;
      tag = `<span class="tag-dif">${esc(q.dificuldade)} · Módulo ${q.modulo}</span>`;
      pergunta = esc(q.pergunta);
      opcoes = `<div class="opcoes" role="radiogroup" aria-label="Alternativas">${S.opcoes.map((o, k) => `<button class="opcao" role="radio" aria-checked="false" data-op="${k}"><span class="tecla">${k + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
    } else {
      S.opcoes = it.opcoes; S.correta = it.opcoes.indexOf(it.codigo);
      const info = PlacasCTB.CATALOGO[it.codigo];
      if (it.tipo === 'placa-nome') {
        midia = `<div class="placa-grande"><canvas data-desenha="${it.codigo}" data-res="64" role="img" aria-label="Placa para identificar"></canvas></div>`;
        pergunta = 'O que esta placa indica?';
        opcoes = `<div class="opcoes" role="radiogroup">${it.opcoes.map((c, k) => `<button class="opcao" role="radio" aria-checked="false" data-op="${k}"><span class="tecla">${k + 1}</span><span>${esc(PlacasCTB.CATALOGO[c].nome)}</span></button>`).join('')}</div>`;
      } else {
        pergunta = `Qual destas é a placa “${esc(info.nome)}”?`;
        opcoes = `<div class="opcoes imagens" role="radiogroup">${it.opcoes.map((c, k) => `<button class="opcao" role="radio" aria-checked="false" data-op="${k}" aria-label="Opção ${k + 1}"><canvas data-desenha="${c}" data-res="48"></canvas><span class="tecla">${k + 1}</span></button>`).join('')}</div>`;
      }
      tag = `<span class="tag-dif">${GRUPOS[info.grupo]}</span>`;
    }
    $('#licao').innerHTML = `${hud()}
      <div class="palco"><div class="palco-in entra">${midia}${tag}<h1 class="pergunta" id="perg">${pergunta}</h1>${opcoes}</div></div>
      <footer class="rodape entra" data-estado="neutro"><div class="rodape-in" aria-live="polite">
        <button class="btn largo" data-l="verificar" disabled>${S.meta.prova ? 'Confirmar resposta' : 'Verificar'}</button></div></footer>`;
    desenharPlacas($('#licao'));
    const cv = $('#licao canvas.cena');
    if (cv) {
      if (renderer.inst) renderer.inst.stop();
      renderer.inst = new PixelSceneRenderer(cv, { scale: 4 });
      const q = it.q, temTag = !!$('#licao .placa-tag');
      const cena = Object.assign({}, q.cena_pixel, temTag ? { placa_id: null } : {});
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) renderer.inst.render(cena, 0); else renderer.inst.play(cena);
    }
    $('#licao .palco').scrollTop = 0;
  }

  function escolher(k) {
    if (!S || S.verificado) return;
    if (S.escolha !== k) SFX.toque();
    S.escolha = k;
    document.querySelectorAll('#licao .opcao').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.op === k)));
    $('#licao [data-l="verificar"]').disabled = false;
  }

  function verificar() {
    if (S.escolha === null || S.verificado) return;
    S.verificado = true;
    const it = S.itens[S.i], certo = S.escolha === S.correta;
    if (S.meta.prova) { // modo prova: guarda a resposta e segue, sem mostrar se acertou
      S.res[S.i] = certo; S.ultimoSinal = S.i; S.feitos++;
      if (certo) { S.acertos++; P.erros = P.erros.filter(id => id !== it.q.id); }
      else { S.errosSessao.add(it.q.id); if (!P.erros.includes(it.q.id)) P.erros.unshift(it.q.id); }
      SFX.continuar();
      S.i++;
      if (S.i >= S.itens.length) return telaFimProva();
      return montarItem();
    }
    const chave = it.tipo === 'q' ? it.q.id : it.tipo + it.codigo;
    document.querySelectorAll('#licao .opcao').forEach(b => {
      b.disabled = true; const k = +b.dataset.op;
      if (k === S.correta) b.classList.add('certa'); else if (k === S.escolha) b.classList.add('errada');
    });
    let txt = '';
    if (it.tipo === 'q') {
      txt = (certo ? '' : `<b>Resposta correta:</b> ${esc(it.q.correta)}<br>`) + esc(it.q.comentario);
      if (certo && it.q.placa_id) { const c = PlacasCTB.normalizar(it.q.placa_id); P.placasVistas[c] = (P.placasVistas[c] || 0) + 1; }
      if (certo) P.erros = P.erros.filter(id => id !== it.q.id);
      else if (!P.erros.includes(it.q.id)) P.erros.unshift(it.q.id);
    } else {
      const inf = PlacasCTB.CATALOGO[it.codigo];
      if (certo) { P.placasVistas = P.placasVistas || {}; P.placasVistas[it.codigo] = (P.placasVistas[it.codigo] || 0) + 1; }
      txt = `<b>${it.codigo}: ${esc(inf.nome)}.</b> ${{ regulamentacao: 'Placa de regulamentação: obriga, proíbe ou limita. Desrespeitar é infração.', advertencia: 'Placa de advertência: alerta para um perigo ou situação à frente.', indicacao: 'Placa de indicação: informa serviços e orienta o condutor.', turistica: 'Placa turística: indica atrativos e pontos de interesse.' }[inf.grupo]}`;
    }
    const idxSinal = S.base.indexOf(it);
    if (idxSinal >= 0 && S.res[idxSinal] === undefined) { S.res[idxSinal] = certo; S.ultimoSinal = idxSinal; }
    if (certo) {
      S.acertos++; S.feitos++;
      const antes = nivelCombo(S.combo || 0);
      S.combo = (S.combo || 0) + 1;
      S.maiorCombo = Math.max(S.maiorCombo || 0, S.combo);
      const nv = nivelCombo(S.combo);
      S.ganho = S.errosSessao.has(chave) ? 0 : 10 * nv.mult;
      S.xp += S.ganho;
      S.subiuCombo = nv.mult > antes.mult && nv.nome ? nv : null; // banner só nos marcos (x3, x5, x7, x10)
      SFX.certo(S.combo);
    } else {
      S.errosSessao.add(chave);
      if (!S.meta.prova && !S.meta.semVidas) S.vidas--;
      if (S.meta.infinito) S.itens.splice(Math.min(S.i + 5, S.itens.length), 0, it);
      else if (!S.meta.semRepetir) { S.itens.push(it); S.total++; } // volta no fim
      S.feitos++;
      S.comboPerdido = (S.combo || 0) >= 2 ? S.combo : 0;
      S.combo = 0; S.ganho = 0; S.subiuCombo = null; SFX.errado(); if (!S.meta.prova && !S.meta.semVidas) SFX.vida();
    }
    const rod = $('#licao .rodape');
    rod.dataset.estado = certo ? 'certo' : 'errado';
    $('.rodape-in', rod).innerHTML = `<div class="fb-tit"><span class="fb-ic"><span>${certo ? '✓' : '✕'}</span></span>${certo ? ['Mandou bem!', 'Isso aí!', 'Correto!', 'Direção certa!'][Math.floor(Math.random() * 4)] : 'Não foi dessa vez'}</div>
      ${certo ? `<div class="fb-xp"><span class="xp-ganho">+${S.ganho} XP</span></div>${nivelCombo(S.combo).mult > 1 ? `<div class="mult-grande nivel-${nivelCombo(S.combo).tier}" aria-label="Multiplicador ${nivelCombo(S.combo).mult} vezes">x${nivelCombo(S.combo).mult}</div>` : ''}`
        : (S.comboPerdido ? `<div class="mult-grande perdido nivel-${nivelCombo(S.comboPerdido).tier}" aria-label="Combo perdido">x${nivelCombo(S.comboPerdido).mult}</div>` : '')}
      <p class="fb-txt">${txt}</p>
      <button class="btn largo ${certo ? 'verde' : 'vermelho'}" data-l="continuar">Continuar</button>`;
    if (S.subiuCombo) mostrarCombo(S.subiuCombo);
    if (S.combo >= 3 && S.combo > (P.melhorCombo || 0)) { P.melhorCombo = S.combo; S.recordeCombo = true; }
    $('#licao .hud').outerHTML = hud();
    if (certo) { confete($('#licao .opcao.certa')); pulsar($('#licao .prog'), 'pula'); }
    else if (!S.meta.prova && !S.meta.semVidas) pulsar($('#licao .vidas'), 'perde');
    $('#licao [data-l="continuar"]').focus();
  }

  function continuar() {
    if (S && (S.vidas > 0 || S.meta.prova || S.meta.semVidas) && S.i + 1 < S.itens.length) SFX.continuar();
    if (!S.meta.prova && !S.meta.semVidas && S.vidas <= 0) return telaFim(false);
    S.i++;
    if (S.meta.infinito && S.itens.length - S.i < 4) S.itens.push(...loteInfinito());
    if (S.i >= S.itens.length) return telaFim(true);
    if (!S.meta.infinito && S.i >= S.base.length && !S.avisouRevisao) { S.avisouRevisao = true; return telaAvisoRevisao(); }
    montarItem();
  }

  // aviso antes de abandonar a lição no meio
  function pedirSaida() {
    if (!S || $('#licao .fim') && !$('#licao [data-l="seguir-revisao"]')) return sairLicao(); // telas finais saem direto
    if ($('#licao .sair-modal')) return;
    const respondidas = Math.min(S.feitos, S.total), m = document.createElement('div');
    m.className = 'sair-modal'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'sair-tit');
    const infinito = S.meta.infinito;
    m.innerHTML = `<div class="sair-caixa">
        <canvas data-desenha="R-1" data-res="48"></canvas>
        <h2 id="sair-tit">${infinito ? 'Encerrar o modo infinito?' : 'Sair da lição?'}</h2>
        <p></p>
        <button class="btn largo" data-l="sair-nao">Continuar ${infinito ? 'jogando' : 'estudando'}</button>
        <button class="btn vermelho largo" data-l="sair-sim">Sair mesmo assim</button>
      </div>`;
    $('p', m).textContent = infinito
      ? `Você está com ${S.acertos} ${S.acertos === 1 ? 'acerto' : 'acertos'} nesta partida. Saindo agora, ela não conta para o recorde.`
      : `Você respondeu ${respondidas} de ${S.total} questões. Saindo agora, o progresso desta lição não é salvo (o que você errou continua em Revisar).`;
    $('#licao').appendChild(m); desenharPlacas(m); SFX.abrir();
    $('[data-l="sair-nao"]', m).focus();
  }
  function fecharSaida() { const m = $('#licao .sair-modal'); if (!m) return; SFX.fechar(); m.remove(); $('#licao').focus(); }

  function telaFimInfinito() {
    const recorde = S.acertos > (P.recordeInfinito || 0);
    if (recorde) P.recordeInfinito = S.acertos;
    P.xp += S.xp; if (S.acertos) registrarDia(); salvar();
    recorde && S.acertos ? SFX.fim(true) : SFX.derrota();
    $('#licao').innerHTML = `<div></div><div class="palco"><div class="fim" role="status">
        <canvas data-desenha="${recorde && S.acertos ? 'R-26' : 'R-1'}" data-res="48"></canvas>
        <h1>${recorde && S.acertos ? 'Novo recorde!' : 'Fim da estrada'}</h1>
        <p class="sub" style="margin:0">Você acertou ${S.acertos} ${S.acertos === 1 ? 'pergunta' : 'perguntas'} antes de perder as 3 vidas. Recorde: ${P.recordeInfinito || 0}.</p>
        <div class="placar"><div><b>${S.acertos}</b><span>acertos</span></div><div><b>+${S.xp}</b><span>XP</span></div><div class="${S.recordeCombo ? 'recorde' : ''}"><b>${S.maiorCombo || 0}</b><span>${S.recordeCombo ? 'combo recorde!' : 'maior combo'}</span></div><div><b>${P.recordeInfinito || 0}</b><span>recorde</span></div></div>
        <div style="display:grid;gap:14px;width:100%"><button class="btn largo" data-l="infinito-de-novo">Jogar de novo</button><button class="btn fantasma largo" data-l="sair">Sair</button></div>
      </div></div><div></div>`;
    desenharPlacas($('#licao')); $('#licao .btn').focus();
  }

  function telaFimAtalho() {
    const n = S.base.length, pct = Math.round(S.acertos / n * 100), passou = pct >= NOTA_ATALHO, m = S.meta.m;
    if (passou) { P.atalhos = P.atalhos || {}; P.atalhos[m] = true; S.xp = S.acertos * 10; P.xp += S.xp; registrarDia(); }
    salvar();
    const min = Math.ceil(n * NOTA_ATALHO / 100);
    S.fimProva = { pid: S.meta.id, erradas: S.base.filter((it, i) => S.res[i] === false).map(it => it.q.id), ids: S.base.map(it => it.q.id), m };
    $('#licao').innerHTML = `<div></div><div class="palco"><div class="fim" role="status">
        <div class="recap"><div class="recap-pista"><span hidden></span>${S.base.map((_, i) => `<span class="sinal" style="left:${((i + 1) / (n + 1)) * 100}%"></span>`).join('')}<img class="recap-carro" alt="" src="${CARRO}"><span class="recap-combo" hidden></span></div></div>
        <canvas data-desenha="${passou ? 'A-26a' : 'R-1'}" data-res="48"></canvas>
        <h1>${passou ? 'Você já sabe!' : 'Quase lá'}</h1>
        <p class="sub" style="margin:0">Você acertou ${S.acertos} de ${n} (${pct}%).
          ${passou ? `<br><b class="destaque-amarelo">Agora você pode ir direto para a prova, se quiser.</b> As lições continuam abertas para praticar.` : `Para liberar a prova são ${min} acertos. Você errou ${n - S.acertos}: responda essas de novo e, se chegar a ${min}, a prova é liberada.`}</p>
        ${erradasHtml(S.fimProva.erradas)}
        <div style="display:grid;gap:14px;width:100%">
          ${passou ? `<button class="btn largo" data-l="ir-prova">Ir direto para a prova</button><button class="btn fantasma largo" data-l="ver-caminho">Voltar para a trilha</button>`
            : `<button class="btn largo" data-l="atalho-segunda">Responder de novo as ${S.fimProva.erradas.length} que errei</button><button class="btn fantasma largo" data-l="sair">Voltar às lições</button>`}
        </div></div></div><div></div>`;
    desenharPlacas($('#licao')); $('#licao .btn').focus();
    tocarRecap(S.res.slice(), n, passou, pct === 100);
  }

  function erradasHtml(ids) {
    if (!ids || !ids.length) return '';
    return `<div class="lista-erradas"><h3>Você errou ${ids.length === 1 ? 'esta' : 'estas'}:</h3><ol>${ids.map(id => `<li><span class="x" aria-hidden="true">✕</span>${esc(POR_ID[id].pergunta)}</li>`).join('')}</ol></div>`;
  }
  // 2ª chance da mini-prova: só as que errou, com explicação, sem vidas e sem repetir
  function iniciarSegunda() {
    const f = S.fimProva, primeiro = S.acertos, total = S.base.length;
    iniciar(f.erradas.map(id => ({ tipo: 'q', q: POR_ID[id] })), { id: f.pid, titulo: 'Segunda chance', segunda: true, semVidas: true, semRepetir: true, m: f.m, primeiro, total });
  }
  function telaFimSegunda() {
    const M = S.meta, recuperadas = S.res.filter(x => x).length, final = M.primeiro + recuperadas;
    const pct = Math.round(final / M.total * 100), passou = pct >= NOTA_ATALHO, min = Math.ceil(M.total * NOTA_ATALHO / 100), n = S.base.length;
    if (passou) { P.atalhos = P.atalhos || {}; P.atalhos[M.m] = true; }
    P.xp += S.xp; registrarDia(); salvar();
    const ainda = S.base.filter((it, i) => !S.res[i]).map(it => it.q.id);
    S.fimProva = { pid: M.id, erradas: ainda, ids: S.base.map(it => it.q.id), m: M.m };
    $('#licao').innerHTML = `<div></div><div class="palco"><div class="fim" role="status">
        <div class="recap"><div class="recap-pista">${S.base.map((_, i) => `<span class="sinal" style="left:${((i + 1) / (n + 1)) * 100}%"></span>`).join('')}<img class="recap-carro" alt="" src="${CARRO}"><span class="recap-combo" hidden></span></div></div>
        <canvas data-desenha="${passou ? 'A-26a' : 'R-1'}" data-res="48"></canvas>
        <h1>${passou ? 'Recuperou!' : 'Ainda não deu'}</h1>
        <p class="sub" style="margin:0">Você corrigiu ${recuperadas} de ${n}. Nota final: ${final} de ${M.total} (${pct}%).
          ${passou ? `<br><b class="destaque-amarelo">Agora você pode ir direto para a prova, se quiser.</b>` : `Faltaram ${min - final} para liberar. Continue pelas lições ou faça uma mini-prova nova, com outras questões.`}</p>
        ${passou ? '' : erradasHtml(ainda)}
        <div style="display:grid;gap:14px;width:100%">
          ${passou ? `<button class="btn largo" data-l="ir-prova">Ir direto para a prova</button><button class="btn fantasma largo" data-l="ver-caminho">Voltar para a trilha</button>`
            : `<button class="btn largo" data-l="atalho-refazer">Mini-prova nova</button><button class="btn fantasma largo" data-l="sair">Voltar às lições</button>`}
        </div></div></div><div></div>`;
    desenharPlacas($('#licao')); $('#licao .btn').focus();
    tocarRecap(S.res.slice(), n, passou, recuperadas === n);
  }

  function telaFimProva() {
    if (renderer.inst) renderer.inst.stop();
    if (S.meta.atalho) return telaFimAtalho();
    const n = S.base.length, pct = Math.round(S.acertos / n * 100), aprovado = pct >= NOTA_PROVA, pid = S.meta.id;
    P.provas = P.provas || {};
    const ant = P.provas[pid] || { melhor: 0, aprovado: false, tentativas: 0 };
    P.provas[pid] = { melhor: Math.max(ant.melhor, pct), aprovado: ant.aprovado || aprovado, tentativas: ant.tentativas + 1, ultimaErradas: S.base.filter((it, i) => S.res[i] === false).map(it => it.q.id) };
    if (aprovado) { S.xp = S.acertos * 10 + 50; P.xp += S.xp; P.feitas[pid] = pct; registrarDia(); }
    salvar();
    const min = Math.ceil(n * NOTA_PROVA / 100);
    $('#licao').innerHTML = `<div></div><div class="palco"><div class="fim" role="status">
        <div class="recap"><div class="recap-pista ${n > 24 ? 'muitos' : ''}">${S.base.map((_, i) => `<span class="sinal" style="left:${((i + 1) / (n + 1)) * 100}%"></span>`).join('')}<img class="recap-carro" alt="" src="${CARRO}"><span class="recap-combo" hidden></span></div></div>
        <canvas data-desenha="${aprovado ? 'R-26' : 'R-1'}" data-res="48"></canvas>
        <h1>${aprovado ? 'Aprovado!' : 'Ainda não foi'}</h1>
        <p class="sub" style="margin:0">Você acertou ${S.acertos} de ${n} (${pct}%). ${aprovado ? `Prova do módulo concluída.` : `Para passar são ${min} acertos (${NOTA_PROVA}%). Estude as explicações e faça a prova de novo.`}</p>
        <div class="placar"><div class="${aprovado ? 'recorde' : ''}"><b>${pct}%</b><span>nota</span></div><div><b>${NOTA_PROVA}%</b><span>mínimo</span></div><div><b>${aprovado ? '+' + S.xp : 0}</b><span>XP</span></div><div><b>${P.provas[pid].tentativas}</b><span>tentativa${P.provas[pid].tentativas > 1 ? 's' : ''}</span></div></div>
        <div style="display:grid;gap:14px;width:100%">
          ${aprovado ? `<button class="btn largo" data-l="sair">Continuar</button>`
            : `<button class="btn azul largo" data-l="prova-temas">Estudar os temas que errei</button><button class="btn largo" data-l="prova-refazer">Refazer a prova</button><button class="btn fantasma largo" data-l="sair">Sair</button>`}
        </div></div></div><div></div>`;
    desenharPlacas($('#licao'));
    $('#licao .btn').focus();
    S.fimProva = { pid, erradas: P.provas[pid].ultimaErradas };
    tocarRecap(S.res.slice(), n, aprovado, pct === 100);
  }

  // Estudo: todas as questões da prova com a resposta certa e a explicação (as que você errou primeiro)
  // Questões das LIÇÕES do mesmo módulo parecidas com as que a pessoa errou na prova (mesma placa, mesma cena ou mesmas palavras).
  // As questões da prova nunca aparecem com resposta.
  const PARADAS = new Set('a o os as de da do das dos e em no na nos nas um uma para por com que se ao qual quais deve o condutor motorista via ser como sua seu mais'.split(' '));
  const palavras = t => new Set(t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !PARADAS.has(w)));
  const chaveCena = q => q.cena_pixel ? (q.cena_pixel.tema || q.cena_pixel.acao_veiculos) : '';
  function parecidas(pid, erradas) {
    const m = +pid.match(/m(\d+)/)[1];
    const banco = Q.filter(q => q.parte === 1 && q.modulo === m);
    const escolhidas = [];
    for (const id of erradas) {
      const e = POR_ID[id], pe = palavras(e.pergunta + ' ' + e.correta), pp = palavras(e.pergunta), rc = palavras(e.correta);
      const jac = (a, b) => { let i = 0; for (const w of a) if (b.has(w)) i++; return i / Math.max(1, a.size + b.size - i); };
      // não entrega a resposta: descarta questões das lições que são praticamente a mesma pergunta ou têm a mesma resposta
      const quaseIgual = q => q.correta.trim().toLowerCase() === e.correta.trim().toLowerCase() || jac(palavras(q.correta), rc) >= 0.6 || jac(palavras(q.pergunta), pp) >= 0.6;
      const ranking = banco.filter(q => !escolhidas.includes(q.id) && !quaseIgual(q)).map(q => {
        let sc = 0; for (const w of palavras(q.pergunta + ' ' + q.correta)) if (pe.has(w)) sc++;
        if (e.placa_id && q.placa_id && PlacasCTB.normalizar(e.placa_id) === PlacasCTB.normalizar(q.placa_id)) sc += 6;
        if (chaveCena(e) && chaveCena(e) === chaveCena(q)) sc += 2;
        return [sc, q.id];
      }).filter(x => x[0] >= 3).sort((a, b) => b[0] - a[0]);
      ranking.slice(0, 2).forEach(x => escolhidas.push(x[1]));
    }
    if (escolhidas.length < 6) for (const q of embaralhar(banco)) { if (!escolhidas.includes(q.id)) escolhidas.push(q.id); if (escolhidas.length >= 6) break; }
    return escolhidas;
  }
  function treinarModulo(pid) {
    const m = +pid.match(/m(\d+)/)[1];
    const banco = Q.filter(q => q.parte === 1 && q.modulo === m);
    const errosDoModulo = banco.filter(q => P.erros.includes(q.id));
    const ids = [...embaralhar(errosDoModulo), ...embaralhar(banco.filter(q => !P.erros.includes(q.id)))].slice(0, TAM_LICAO).map(q => q.id);
    iniciar(ids.map(id => ({ tipo: 'q', q: POR_ID[id] })), { titulo: `Treino do módulo ${m}` });
  }

  function telaEstudo(pid, erradas, idsProprios, temas) {
    if (renderer.inst) renderer.inst.stop();
    const L = LICOES[pid], err = new Set(erradas || []);
    const ids = (idsProprios || L.ids).slice().sort((a, b) => (err.has(b) ? 1 : 0) - (err.has(a) ? 1 : 0));
    S = null;
    document.body.classList.add('em-licao'); $('#licao').hidden = false;
    $('#licao').innerHTML = `<div class="hud"><button class="sair" data-l="estudo-sair" aria-label="Fechar estudo">✕</button>
        <div class="estudo-tit"><b>${temas ? 'Estudar os temas que você errou' : 'Estudar: ' + esc(L.titulo)}</b><span>${temas ? `${ids.length} questões parecidas, das lições do módulo (as da prova não aparecem)` : `${ids.length} questões${err.size ? ` · ${err.size} que você errou primeiro` : ''}`}</span></div></div>
      <div class="palco"><div class="palco-in estudo">${ids.map((id, k) => {
        const q = POR_ID[id], pls = (q.placas && q.placas.length ? q.placas : [q.placa_id]).filter(c => c && PlacasCTB.info(c)).map(c => PlacasCTB.normalizar(c));
        return `<article class="cartao-estudo ${err.has(id) ? 'errou' : ''}">
          <div class="estudo-top"><span class="estudo-n">${k + 1}</span>${err.has(id) ? '<span class="tag-errou">Você errou</span>' : ''}${pls.map((c, j) => `<canvas data-desenha="${c}" data-res="48" ${j ? 'class="mais"' : ''}></canvas>`).join('')}</div>
          <h3>${esc(q.pergunta)}</h3>
          <div class="estudo-resp"><span class="fb-ic"><span>✓</span></span><p>${esc(q.correta)}</p></div>
          <p class="estudo-coment">${esc(q.comentario)}</p></article>`;
      }).join('')}</div></div>
      <footer class="rodape"><div class="rodape-in"><button class="btn largo" data-l="estudo-prova" data-prova="${pid}">${L.atalho ? 'Tentar a mini-prova de novo' : 'Fazer a prova'}</button></div></footer>`;
    desenharPlacas($('#licao'));
    $('#licao').focus();
    SFX.abrir();
  }

  function telaAvisoRevisao() {
    if (renderer.inst) renderer.inst.stop();
    const n = S.itens.length - S.i;
    SFX.abrir();
    $('#licao').innerHTML = `${hud()}<div class="palco"><div class="fim" role="status">
        <canvas data-desenha="A-26a" data-res="48"></canvas>
        <h1>Hora de corrigir</h1>
        <p class="sub" style="margin:0">${n === 1 ? 'A questão que você errou volta agora.' : `As ${n} questões que você errou voltam agora.`} Acerte para concluir a lição.</p>
        <button class="btn largo" data-l="seguir-revisao">Corrigir ${n === 1 ? 'a questão' : 'as questões'}</button>
      </div></div><div></div>`;
    desenharPlacas($('#licao'));
    $('#licao .btn').focus();
  }

  function telaFim(ok) {
    if (renderer.inst) renderer.inst.stop();
    if (S.meta.segunda) return telaFimSegunda();
    if (S.meta.infinito) return telaFimInfinito();
    const seg = Math.round((Date.now() - S.inicio) / 1000);
    const tentativas = S.acertos + S.errosSessao.size;
    const prec = tentativas ? Math.round(S.acertos / tentativas * 100) : 0;
    if (ok) {
      if (S.errosSessao.size === 0) S.xp += 5;
      P.xp += S.xp; registrarDia();
      if (S.meta.id) P.feitas[S.meta.id] = Math.max(P.feitas[S.meta.id] || 0, prec);
    }
    salvar();
    const n = S.base.length;
    const recap = `<div class="recap" aria-label="Resumo: ${S.res.filter(x => x).length} sinais verdes e ${S.res.filter(x => x === false).length} vermelhos">
        <div class="recap-pista ${n > 24 ? 'muitos' : ''}">${S.base.map((_, i) => `<span class="sinal" style="left:${((i + 1) / (n + 1)) * 100}%"></span>`).join('')}
        <img class="recap-carro" alt="" src="${CARRO}"><span class="recap-combo" hidden></span></div></div>`;
    $('#licao').innerHTML = `<div></div><div class="palco"><div class="fim" role="status">
        ${recap}
        <canvas data-desenha="${ok ? (S.errosSessao.size ? 'A-26a' : 'R-26') : 'R-1'}" data-res="48"></canvas>
        <h1>${ok ? (S.errosSessao.size ? 'Lição concluída' : 'Lição perfeita!') : 'Fim da linha'}</h1>
        <p class="sub" style="margin:0">${ok ? esc(S.meta.titulo) : 'Suas vidas acabaram. As questões que você errou foram para Revisar.'}</p>
        <div class="placar"><div><b>+${ok ? S.xp : 0}</b><span>XP</span></div><div><b>${prec}%</b><span>precisão</span></div><div class="${S.recordeCombo ? 'recorde' : ''}"><b>${S.maiorCombo || 0}</b><span>${S.recordeCombo ? 'combo recorde!' : 'maior combo'}</span></div><div><b>${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}</b><span>tempo</span></div></div>
        <div style="display:grid;gap:14px;width:100%">${ok ? '' : '<button class="btn largo" data-l="repetir">Tentar de novo</button>'}<button class="btn ${ok ? '' : 'fantasma'} largo" data-l="sair">Continuar</button></div>
      </div></div><div></div>`;
    desenharPlacas($('#licao'));
    $('#licao .btn').focus();
    tocarRecap(S.res.slice(), n, ok, S.errosSessao.size === 0);
  }

  // Replay do caminho: cada semáforo faz "ton"; vermelho faz "PEEE" e zera o combo; no fim, "TON!"
  const TON = (k) => { tom(nota(76 + Math.min(k, 12)), 0.09, { vol: 0.13 }); tom(nota(88 + Math.min(k, 12)), 0.05, { type: 'triangle', vol: 0.05 }); };
  const PEEE = () => { tom(330, 0.42, { type: 'sawtooth', vol: 0.12, lp: 1800 }); tom(336, 0.42, { type: 'square', vol: 0.05, lp: 1400 }); };
  const TON_FINAL = () => { [84, 88, 91, 96].forEach((m, i) => tom(nota(m), 0.5, { vol: 0.09, delay: i * 0.015 })); tom(nota(108), 0.35, { type: 'triangle', vol: 0.07 }); ruido(0.4, { f: 6000, vol: 0.04 }); };
  function tocarRecap(res, n, ok, perfeita) {
    const pista = $('#licao .recap-pista'); if (!pista) return;
    const sinais = pista.querySelectorAll('.sinal'), carro = $('.recap-carro', pista), lab = $('.recap-combo', pista);
    const passo = Math.max(90, Math.min(260, 3200 / Math.max(n, 1)));
    const finalizar = () => {
      if (ok) { setTimeout(() => { if (perfeita) TON_FINAL(); SFX.fim(perfeita); confete($('#licao .fim h1')); }, perfeita ? 60 : 160); }
      else SFX.derrota();
    };
    if (reduzMov()) { res.forEach((r, i) => sinais[i].classList.add(r === undefined ? 'nada' : r ? 'ok' : 'erro')); carro.style.left = '97%'; return finalizar(); }
    let combo = 0, i = 0;
    const id = (S && S.inicio) || 0;
    const prox = () => {
      if (!$('#licao .recap-pista') || ((S && S.inicio) || 0) !== id) return; // saiu da tela
      if (i >= n || res[i] === undefined) { carro.style.left = '97%'; lab.hidden = true; return finalizar(); }
      const r = res[i], el = sinais[i];
      carro.style.left = ((i + 1) / (n + 1)) * 100 + 1.5 + '%';
      if (r) { combo++; el.classList.add('ok', 'novo'); (perfeita && i === n - 1) ? null : TON(combo); }
      else { combo = 0; el.classList.add('erro', 'novo'); PEEE(); carro.classList.remove('furou'); void carro.offsetWidth; carro.classList.add('furou'); }
      lab.hidden = combo < 2; lab.textContent = 'x' + combo; lab.style.left = carro.style.left;
      i++; setTimeout(prox, r ? passo : passo + 260);
    };
    setTimeout(prox, 350);
  }

  $('#licao').addEventListener('click', e => {
    const b = e.target.closest('[data-l],[data-op]'); if (!b) return;
    if (b.dataset.l === 'estudo-sair') { SFX.fechar(); S = null; $('#licao').hidden = true; document.body.classList.remove('em-licao'); return rota(); }
    if (b.dataset.l === 'estudo-prova') { const pid = b.dataset.prova; return LICOES[pid].atalho ? iniciarAtalho(LICOES[pid].m) : iniciarProva(pid); }
    if (!S) return;
    if (b.dataset.l === 'prova-temas') { const f = S.fimProva; return telaEstudo(f.pid, [], parecidas(f.pid, f.erradas), true); }
    if (b.dataset.l === 'atalho-refazer') { const m = S.fimProva.m; return iniciarAtalho(m); }
    if (b.dataset.l === 'atalho-segunda') return iniciarSegunda();
    if (b.dataset.l === 'ver-caminho' || b.dataset.l === 'ir-prova') {
      const m = S.fimProva.m, irProva = b.dataset.l === 'ir-prova';
      animarLiberacao = m; S = null; $('#licao').hidden = true; document.body.classList.remove('em-licao');
      if (location.hash !== '#trilha') location.hash = '#trilha'; else rota();
      if (irProva) setTimeout(() => abrirProva(`m${m}-prova`), reduzMov() ? 50 : 3200);
      return;
    }
    if (b.dataset.l === 'prova-refazer') { const pid = S.fimProva.pid; return iniciarProva(pid); }
    if (b.dataset.op !== undefined) return escolher(+b.dataset.op);
    const a = b.dataset.l;
    if (a === 'sair') return pedirSaida();
    if (a === 'sair-sim') return sairLicao();
    if (a === 'sair-nao') return fecharSaida();
    if (a === 'verificar') return verificar();
    if (a === 'continuar') return continuar();
    if (a === 'infinito-de-novo') return iniciar(loteInfinito(), { titulo: 'Modo infinito', infinito: true });
    if (a === 'seguir-revisao') { SFX.continuar(); return montarItem(); }
    if (a === 'repetir') return iniciar(S.base, S.meta);
  });
  document.addEventListener('keydown', e => {
    if (!S && !$('#licao').hidden && e.key === 'Escape' && $('#licao .estudo')) { $('#licao [data-l="estudo-sair"]').click(); return; }
    if (!S || $('#licao').hidden) return;
    if (e.key === 'Escape') return $('#licao .sair-modal') ? fecharSaida() : pedirSaida();
    if ($('#licao .sair-modal')) return;
    if (/^[1-4]$/.test(e.key) && !S.verificado) { const k = +e.key - 1; if (k < S.opcoes.length) escolher(k); }
    if (e.key === 'Enter' && !(e.target.closest('button') && e.target.closest('#licao'))) { e.preventDefault(); if ($('#licao [data-l="seguir-revisao"]')) { SFX.continuar(); montarItem(); } else S.verificado ? continuar() : verificar(); }
  });

  document.querySelector('.abas').addEventListener('click', () => SFX.nav());
  // hover sutil em tudo que é clicável (só com mouse)
  if (matchMedia('(hover: hover)').matches) {
    let ultimo = null;
    document.addEventListener('pointerover', e => {
      const b = e.target.closest('button:not(:disabled), .abas a');
      if (b && b !== ultimo && !b.contains(e.relatedTarget)) { ultimo = b; SFX.hover(); }
      if (!b) ultimo = null;
    });
  }
  // clique genérico em botões que não têm som próprio
  document.addEventListener('click', e => {
    const b = e.target.closest('.no.bloq');
    if (!b) return;
    if (b.matches('.no.bloq')) tom(180, 0.1, { vol: 0.08, to: 120 }); else if (!b.disabled) SFX.nav();
  }, true);

  /* ---------------- salvar jogo ---------------- */
  // 1) navegador (automático) · 2) conta Claude (db, privado por pessoa, sincroniza) · 3) arquivo .json · 4) código de texto
  const PREFIXO = 'CDP1:';
  let NUVEM = null, timerNuvem = null;
  const pacote = () => ({ app: 'carteira-de-primeira', v: 1, salvoEm: P.salvoEm || new Date().toISOString(), progresso: P });
  const codificar = () => PREFIXO + btoa(unescape(encodeURIComponent(JSON.stringify(pacote()))));
  function decodificar(txt) {
    txt = String(txt || '').trim();
    let obj;
    if (txt.startsWith(PREFIXO)) obj = JSON.parse(decodeURIComponent(escape(atob(txt.slice(PREFIXO.length)))));
    else obj = JSON.parse(txt);
    if (!obj || obj.app !== 'carteira-de-primeira' || typeof obj.progresso !== 'object') throw new Error('formato');
    return obj;
  }
  const resumo = pr => `${pr.xp || 0} XP · ${Object.keys(pr.feitas || {}).length} lições · ${Object.keys(pr.placasVistas || {}).length} placas · recorde ${pr.recordeInfinito || 0} · combo ${pr.melhorCombo || 0}`;
  const dataBR = iso => { try { return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return ''; } };
  function aplicarSave(obj) {
    for (const k of Object.keys(P)) delete P[k];
    Object.assign(P, { xp: 0, seq: 0, ultimoDia: null, feitas: {}, erros: [], placasVistas: {}, som: true, pixel: true }, obj.progresso);
    try { localStorage.setItem(CHAVE, JSON.stringify(P)); } catch (e) { }
    atualizarTopo(); rota();
  }
  function avisar(msg) {
    const a = $('#aviso'); a.textContent = msg; a.hidden = false; pulsar(a, 'mostra');
    clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.hidden = true; }, 3200);
  }

  async function lerDoc(doc) {
    const r = await doc.get();
    if (!r || r.exists === false) return null;
    const d = typeof r.data === 'function' ? r.data() : (r.data ?? r);
    return d && d.app ? d : null;
  }
  function agendarNuvem() {
    if (!NUVEM) return;
    clearTimeout(timerNuvem);
    timerNuvem = setTimeout(async () => { try { await NUVEM.set(pacote()); NUVEM.ultimo = P.salvoEm; } catch (e) { /* tenta na próxima */ } }, 1500);
  }
  (async () => {
    if (!window.claude || typeof window.claude.use !== 'function') return; // arquivo local: sem conta
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id();
      NUVEM = db.collection('data/users/' + id).doc('save');
      const remoto = await lerDoc(NUVEM);
      const localVazio = !P.xp && !Object.keys(P.feitas || {}).length;
      if (remoto && localVazio && remoto.progresso && (remoto.progresso.xp || Object.keys(remoto.progresso.feitas || {}).length)) {
        aplicarSave(remoto); avisar('Save da sua conta carregado (' + dataBR(remoto.salvoEm) + ').');
      } else if (!remoto && !localVazio) agendarNuvem();
      if (!$('#folha').hidden && $('#folha [data-salvar]')) abrirSalvar();
    } catch (e) { NUVEM = null; }
  })();

  function abrirSalvar() {
    const f = $('#folha');
    f.innerHTML = `<div class="folha folha-salvar" role="dialog" aria-modal="true" aria-labelledby="salvar-tit" data-salvar>
      <h2 id="salvar-tit">Salvar jogo</h2>
      <p class="meta">Seu progresso já é salvo sozinho neste navegador.<br>Agora: <b></b></p>
      <div class="bloco">
        <h3>Sua conta</h3>
        ${NUVEM ? `<p class="meta">Salva automaticamente e continua de onde parou em qualquer aparelho.</p>
        <div class="dupla"><button class="btn verde" data-salvar="nuvem-salvar">Salvar agora</button><button class="btn fantasma" data-salvar="nuvem-carregar">Carregar da conta</button></div>`
        : `<p class="meta">Disponível ao jogar pela página publicada no Claude, com sua conta conectada.</p>`}
      </div>
      <div class="bloco">
        <h3>Arquivo</h3>
        <div class="dupla"><button class="btn azul" data-salvar="baixar">Baixar arquivo</button>
        <label class="btn fantasma">Abrir arquivo<input type="file" accept=".json,application/json,text/plain" data-salvar-arquivo hidden></label></div>
      </div>
      <div class="bloco">
        <h3>Código de save</h3>
        <p class="meta">Copie e guarde onde quiser. Para continuar, cole o código e carregue.</p>
        <textarea class="codigo" rows="3" spellcheck="false" aria-label="Código de save"></textarea>
        <div class="dupla"><button class="btn fantasma" data-salvar="copiar">Copiar código</button><button class="btn fantasma" data-salvar="colar">Carregar código</button></div>
      </div>
      <div class="confirma" hidden></div>
      <button class="btn fantasma largo" data-acao="fechar">Fechar</button>
    </div>`;
    $('.folha .meta b', f).textContent = resumo(P);
    $('.codigo', f).value = codificar();
    if (f.hidden) { f.hidden = false; SFX.abrir(); }
    $('.folha .btn', f).focus();
  }
  function pedirConfirmacao(obj, origem) {
    const c = $('#folha .confirma'); if (!c) return;
    c.hidden = false;
    c.innerHTML = `<p class="meta"></p><div class="dupla"><button class="btn" data-salvar="usar">Usar este save</button><button class="btn fantasma" data-salvar="cancelar">Cancelar</button></div>`;
    $('p', c).textContent = `Save ${origem} de ${dataBR(obj.salvoEm)}: ${resumo(obj.progresso)}. Ele substitui o progresso atual.`;
    pedirConfirmacao.obj = obj; pulsar(c, 'mostra'); SFX.abrir(); c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    $('[data-salvar="usar"]', c).focus();
  }
  async function acaoSalvar(a) {
    try {
      if (a === 'nuvem-salvar') { await NUVEM.set(pacote()); SFX.certo(1); avisar('Jogo salvo na sua conta.'); }
      if (a === 'nuvem-carregar') { const r = await lerDoc(NUVEM); if (!r) { SFX.errado(); return avisar('Ainda não há save na sua conta. Use "Salvar agora".'); } pedirConfirmacao(r, 'da conta'); }
      if (a === 'baixar') {
        const dados = JSON.stringify(pacote(), null, 1), nome = `carteira-de-primeira-save-${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.json`;
        const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
        if (dl) await dl.save({ filename: nome, data: dados });
        else { const u = URL.createObjectURL(new Blob([dados], { type: 'application/json' })); const l = document.createElement('a'); l.href = u; l.download = nome; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
        SFX.certo(1); avisar('Arquivo de save gerado.');
      }
      if (a === 'copiar') {
        const ta = $('#folha .codigo'); ta.value = codificar();
        try { await navigator.clipboard.writeText(ta.value); avisar('Código copiado.'); } catch (e) { ta.select(); avisar('Selecionei o código: copie com Ctrl+C.'); }
        SFX.toque();
      }
      if (a === 'colar') {
        let obj; try { obj = decodificar($('#folha .codigo').value); } catch (e) { SFX.errado(); return avisar('Esse código não é um save válido. Cole o código inteiro, começando por CDP1:.'); }
        pedirConfirmacao(obj, 'do código');
      }
      if (a === 'usar') { aplicarSave(pedirConfirmacao.obj); agendarNuvem(); SFX.fim(false); avisar('Save carregado.'); fecharFolha(); }
      if (a === 'cancelar') { $('#folha .confirma').hidden = true; SFX.fechar(); }
    } catch (e) {
      SFX.errado();
      avisar(a === 'baixar' ? 'O download foi cancelado. Use o código de save como alternativa.' : 'Não deu para acessar sua conta agora. Tente de novo em instantes.');
    }
  }
  $('#btn-salvar').onclick = () => abrirSalvar();
  $('#folha').addEventListener('click', e => { const b = e.target.closest('[data-salvar]'); if (b && b.tagName === 'BUTTON') acaoSalvar(b.dataset.salvar); });
  $('#folha').addEventListener('change', async e => {
    const inp = e.target.closest('[data-salvar-arquivo]'); if (!inp || !inp.files[0]) return;
    try { pedirConfirmacao(decodificar(await inp.files[0].text()), 'do arquivo'); }
    catch (err) { SFX.errado(); avisar('Esse arquivo não é um save do Carteira de Primeira.'); }
    inp.value = '';
  });

  /* ---------------- início ---------------- */
  const CARRO = PixelSceneRenderer.carSprite('#2a6ad8');
  atualizarTopo();
  rota();
})();
