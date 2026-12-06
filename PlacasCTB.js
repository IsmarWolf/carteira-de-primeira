/*!
 * PlacasCTB.js — Carteira de Primeira
 * Placas de trânsito do Brasil (Manual Brasileiro de Sinalização / CONTRAN) desenhadas
 * por código, em vetor (espaço 100x100) e convertidas para pixel art quando desejado.
 *
 *   PlacasCTB.render(canvas, 'R-19', { res: 48, pixel: true, valor: 60 })
 *   PlacasCTB.draw(ctx, 'A-18', x, y, size)          // vetor direto
 *   PlacasCTB.toDataURL('R-1', { res: 48 })
 *   PlacasCTB.CATALOGO['R-7'] -> { nome, grupo }
 *   PlacasCTB.lista('advertencia') -> ['A-1a', ...]
 *
 * Os pictogramas são simplificações fiéis à forma, cor e símbolo de cada placa oficial.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlacasCTB = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const K = '#141414', R = '#D7261E', Y = '#FFC20E', B = '#1D5FD1', W = '#FFFFFF', G = '#1F8A4C', BR = '#7A4A26', GR = '#8C8C8C';
  const PALETA = [K, R, Y, B, W, G, BR, GR];

  /* ------------------------------------------------------------ catálogo */
  const CATALOGO = {};
  const add = (grupo, obj) => { for (const k in obj) CATALOGO[k] = { nome: obj[k], grupo }; };

  add('regulamentacao', {
    'R-1': 'Parada obrigatória', 'R-2': 'Dê a preferência', 'R-3': 'Sentido proibido',
    'R-4a': 'Proibido virar à esquerda', 'R-4b': 'Proibido virar à direita',
    'R-5a': 'Proibido retornar à esquerda', 'R-5b': 'Proibido retornar à direita',
    'R-6a': 'Proibido estacionar', 'R-6b': 'Estacionamento regulamentado', 'R-6c': 'Proibido parar e estacionar',
    'R-7': 'Proibido ultrapassar', 'R-8a': 'Proibido mudar de faixa da esquerda para a direita',
    'R-8b': 'Proibido mudar de faixa da direita para a esquerda', 'R-9': 'Proibido trânsito de caminhões',
    'R-10': 'Proibido trânsito de veículos automotores', 'R-11': 'Proibido trânsito de veículos de tração animal',
    'R-12': 'Proibido trânsito de bicicletas', 'R-13': 'Proibido trânsito de tratores e máquinas de obras',
    'R-14': 'Peso bruto total máximo permitido', 'R-15': 'Altura máxima permitida', 'R-16': 'Largura máxima permitida',
    'R-17': 'Peso máximo permitido por eixo', 'R-18': 'Comprimento máximo permitido', 'R-19': 'Velocidade máxima permitida',
    'R-20': 'Proibido acionar buzina ou sinal sonoro', 'R-21': 'Alfândega', 'R-22': 'Uso obrigatório de corrente',
    'R-23': 'Conserve-se à direita', 'R-24a': 'Sentido de circulação da via/pista', 'R-24b': 'Passagem obrigatória',
    'R-25a': 'Vire à esquerda', 'R-25b': 'Vire à direita', 'R-25c': 'Siga em frente ou à esquerda',
    'R-25d': 'Siga em frente ou à direita', 'R-26': 'Siga em frente',
    'R-27': 'Ônibus, caminhões e veículos de grande porte mantenham-se à direita', 'R-28': 'Duplo sentido de circulação',
    'R-29': 'Proibido trânsito de pedestres', 'R-30': 'Pedestre, ande pela esquerda', 'R-31': 'Pedestre, ande pela direita',
    'R-32': 'Circulação exclusiva de ônibus', 'R-33': 'Sentido circular obrigatório', 'R-34': 'Circulação exclusiva de bicicletas',
    'R-35': 'Pedestres à esquerda, ciclistas à direita', 'R-35a': 'Ciclista, transite à esquerda', 'R-35b': 'Ciclista, transite à direita',
    'R-36a': 'Ciclistas à esquerda, pedestres à direita',
    'R-37': 'Proibido trânsito de motocicletas, motonetas e ciclomotores', 'R-38': 'Proibido trânsito de ônibus',
    'R-39': 'Circulação exclusiva de caminhão', 'R-40': 'Trânsito proibido a carros de mão',
    'R-44': 'Circulação compartilhada de pedestres e ciclistas'
  });
  add('advertencia', {
    'A-1a': 'Curva acentuada à esquerda', 'A-1b': 'Curva acentuada à direita', 'A-2a': 'Curva à esquerda', 'A-2b': 'Curva à direita',
    'A-3a': 'Pista sinuosa à esquerda', 'A-3b': 'Pista sinuosa à direita', 'A-4a': 'Curva acentuada em "S" à esquerda',
    'A-4b': 'Curva acentuada em "S" à direita', 'A-5a': 'Curva em "S" à esquerda', 'A-5b': 'Curva em "S" à direita',
    'A-6': 'Cruzamento de vias', 'A-7a': 'Via lateral à esquerda', 'A-7b': 'Via lateral à direita', 'A-8': 'Interseção em "T"',
    'A-9': 'Bifurcação em "Y"', 'A-10a': 'Entroncamento oblíquo à esquerda', 'A-10b': 'Entroncamento oblíquo à direita',
    'A-11a': 'Junções sucessivas contrárias, primeira à esquerda', 'A-11b': 'Junções sucessivas contrárias, primeira à direita',
    'A-12': 'Interseção em círculo', 'A-13a': 'Confluência à esquerda', 'A-13b': 'Confluência à direita', 'A-14': 'Semáforo à frente',
    'A-15': 'Parada obrigatória à frente', 'A-16': 'Bonde', 'A-17': 'Pista irregular', 'A-18': 'Saliência ou lombada', 'A-19': 'Depressão',
    'A-20a': 'Declive acentuado', 'A-20b': 'Aclive acentuado', 'A-21a': 'Estreitamento de pista ao centro',
    'A-21b': 'Estreitamento de pista à esquerda', 'A-21c': 'Estreitamento de pista à direita', 'A-21d': 'Alargamento de pista à esquerda',
    'A-21e': 'Alargamento de pista à direita', 'A-22': 'Ponte estreita', 'A-23': 'Ponte móvel', 'A-24': 'Obras', 'A-25': 'Mão dupla adiante',
    'A-26a': 'Sentido único', 'A-26b': 'Sentido duplo', 'A-27': 'Área com desmoronamento', 'A-28': 'Pista escorregadia',
    'A-29': 'Projeção de cascalho', 'A-30a': 'Trânsito de ciclistas', 'A-30b': 'Passagem sinalizada de ciclistas',
    'A-30c': 'Trânsito compartilhado por ciclistas e pedestres', 'A-31': 'Trânsito de tratores ou maquinaria agrícola',
    'A-32a': 'Trânsito de pedestres', 'A-32b': 'Passagem sinalizada de pedestres', 'A-33a': 'Área escolar',
    'A-33b': 'Passagem sinalizada de escolares', 'A-34': 'Crianças', 'A-35': 'Animais', 'A-36': 'Animais selvagens',
    'A-37': 'Altura limitada', 'A-38': 'Largura limitada', 'A-39': 'Passagem de nível sem barreira', 'A-40': 'Passagem de nível com barreira',
    'A-41': 'Cruz de Santo André', 'A-42a': 'Início de pista dupla', 'A-42b': 'Fim de pista dupla', 'A-42c': 'Pista dividida',
    'A-43': 'Aeroporto', 'A-44': 'Vento lateral', 'A-45': 'Rua sem saída', 'A-46': 'Peso bruto total limitado',
    'A-47': 'Peso limitado por eixo', 'A-48': 'Comprimento limitado'
  });
  add('indicacao', {
    'SAU-06': 'Telefone', 'SAU-08': 'Borracharia', 'SAU-09': 'Abastecimento', 'SAU-10': 'Pronto-socorro / serviço de saúde',
    'SAU-12': 'Restaurante', 'SAU-13': 'Hotel', 'SAU-18': 'Pedágio', 'SAU-21': 'Aeroporto', 'SAU-26': 'Terminal rodoviário',
    'DEF-01': 'Pessoa com deficiência (acessibilidade)'
  });
  add('turistica', {
    'TNA-05': 'Cachoeira', 'TNA-06': 'Patrimônio natural', 'THC-05': 'Museu', 'THC-11': 'Biblioteca', 'TAR-03': 'Parque'
  });

  /* ------------------------------------------------------------ desenho */
  function painter(ctx) {
    const P = (d, c = K) => { ctx.fillStyle = c; ctx.fill(new Path2D(d)); };
    const S = (d, w = 8, c = K, cap = 'butt') => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'miter'; ctx.stroke(new Path2D(d)); };
    const O = (cx, cy, r, c = K) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); };
    const ring = (cx, cy, r, w, c = K, a0 = 0, a1 = Math.PI * 2) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke(); };
    const Rc = (x, y, w, h, c = K, r = 0) => { ctx.fillStyle = c; ctx.beginPath(); if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); };
    const T = (s, x, y, size, c = K) => { ctx.fillStyle = c; ctx.font = `900 ${size}px Arial, Helvetica, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); };
    const head = (x, y, deg, s = 13, c = K) => {
      const a = deg * Math.PI / 180, b = s * 0.62;
      ctx.fillStyle = c; ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55);
      ctx.lineTo(x + Math.cos(a + 2.2) * b, y + Math.sin(a + 2.2) * b);
      ctx.lineTo(x + Math.cos(a - 2.2) * b, y + Math.sin(a - 2.2) * b);
      ctx.closePath(); ctx.fill();
    };
    const A = (d, x, y, deg, w = 8, c = K, s = 17) => { S(d, w, c); head(x, y, deg, s, c); };
    const at = (cx, cy, s, fn) => { ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); fn(); ctx.restore(); };
    const mirror = fn => { ctx.save(); ctx.translate(100, 0); ctx.scale(-1, 1); fn(); ctx.restore(); };

    /* bases */
    const reg = (fill = W) => { O(50, 50, 49, R); O(50, 50, 39.5, fill); };
    const strike = () => S('M22 22 L78 78', 9, R);
    const warn = () => { P('M50 1 L99 50 L50 99 L1 50 Z', K); P('M50 6 L94 50 L50 94 L6 50 Z', Y); };
    const svc = (bg = B) => { Rc(4, 4, 92, 92, bg, 10); ctx.strokeStyle = W; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(9, 9, 82, 82, 7) : ctx.rect(9, 9, 82, 82); ctx.stroke(); };
    const svcBox = () => { svc(); Rc(20, 20, 60, 60, W, 2); };
    const zebra = (y = 70, x0 = 30, x1 = 70) => { for (let x = x0; x < x1; x += 8) Rc(x, y, 5, 8, K); };

    /* pictogramas (origem no centro, ~±20) */
    const I = {
      car: (c = K) => { P('M-21 3 L-21 -4 L-13 -6 L-8 -14 L8 -14 L13 -6 L21 -4 L21 3 Z', c); P('M-6 -12 L-1 -12 L-1 -7 L-10 -7 Z M2 -12 L7 -12 L10 -7 L2 -7 Z', W); O(-12, 4, 5, c); O(12, 4, 5, c); O(-12, 4, 2, W); O(12, 4, 2, W); },
      carRear: (c = K) => { Rc(-10, -6, 20, 13, c, 2); P('M-7 -6 L-5 -13 L5 -13 L7 -6 Z', c); Rc(-5, -11, 10, 4, W); Rc(-10, 7, 4, 4, c); Rc(6, 7, 4, 4, c); Rc(-8, -2, 3, 2, W); Rc(5, -2, 3, 2, W); },
      truck: (c = K) => { Rc(-22, -14, 27, 17, c); P('M7 -9 L15 -9 L21 -2 L21 3 L7 3 Z', c); P('M10 -7 L14 -7 L18 -2 L10 -2 Z', W); O(-14, 5, 5, c); O(-3, 5, 5, c); O(14, 5, 5, c); O(-14, 5, 2, W); O(-3, 5, 2, W); O(14, 5, 2, W); },
      bus: (c = K) => { Rc(-22, -13, 44, 18, c, 3); for (let x = -18; x < 14; x += 8) Rc(x, -9, 6, 6, W); Rc(15, -9, 4, 9, W); O(-13, 6, 5, c); O(13, 6, 5, c); O(-13, 6, 2, W); O(13, 6, 2, W); },
      bike: (c = K) => { ring(-11, 6, 7, 3, c); ring(11, 6, 7, 3, c); S('M-11 6 L-2 6 L6 -5 L-5 -5 Z M6 -5 L11 6 M-7 -9 L-2 -9 M-5 -9 L-2 6 M6 -5 L5 -11 L10 -11', 3, c); },
      moto: (c = K) => { ring(-12, 6, 6.5, 4, c); ring(13, 6, 6.5, 4, c); P('M-12 6 L-6 -4 L6 -4 L10 -9 L13 -9 L13 -6 L9 -3 L13 6 L6 6 L2 0 L-4 0 Z', c); P('M-8 -6 L2 -6 L2 -9 L-6 -9 Z', c); },
      person: (c = K) => { O(1, -16, 4.2, c); S('M1 -10 L0 3 M0 3 L-6 17 M0 3 L6 16 M1 -8 L-7 -1 M1 -8 L8 -2', 5.5, c, 'round'); },
      kid: (c = K, dx = 0) => at(dx, 3, 0.75, () => I.person(c)),
      cow: (c = K) => { Rc(-17, -9, 28, 13, c, 4); P('M9 -10 L19 -13 L22 -6 L13 -2 Z', c); S('M14 -12 L13 -17 M18 -13 L20 -17', 2.5, c); Rc(-15, 2, 4, 12, c); Rc(-8, 2, 4, 12, c); Rc(1, 2, 4, 12, c); Rc(7, 2, 4, 12, c); S('M-17 -6 L-21 6', 2.5, c); },
      deer: (c = K) => { Rc(-16, -6, 24, 11, c, 4); P('M6 -6 L12 -16 L18 -14 L12 -2 Z', c); S('M13 -16 L10 -23 M10 -23 L6 -25 M10 -21 L14 -25 M16 -15 L19 -22 M19 -22 L23 -23', 2.2, c); Rc(-14, 3, 3.5, 12, c); Rc(-8, 3, 3.5, 12, c); Rc(0, 3, 3.5, 12, c); Rc(5, 3, 3.5, 12, c); },
      tractor: (c = K) => { O(-8, 4, 10, c); O(-8, 4, 4, Y); O(13, 8, 6, c); O(13, 8, 2, Y); P('M-4 -6 L18 -6 L18 3 L-4 3 Z', c); S('M-14 -6 L-14 -20 L0 -20 L0 -6 M10 -6 L10 -14', 3, c); },
      cart: (c = K) => { I.cow(c); },
      handcart: (c = K) => { Rc(-4, -6, 22, 12, c); O(7, 9, 5, c); S('M-4 -4 L-12 -10', 3, c); at(-17, 0, 0.8, () => I.person(c)); },
      train: (c = K) => { P('M-22 6 L-22 -8 L-8 -8 L-8 -16 L6 -16 L6 -8 L18 -8 L22 -2 L22 6 Z', c); Rc(-18, -15, 5, 8, c); Rc(-4, -13, 6, 5, Y); for (const x of [-15, -3, 10]) { O(x, 8, 5, c); O(x, 8, 1.8, Y); } },
      plane: (c = K) => { P('M-3 -24 L3 -24 L4 -6 L22 4 L22 9 L4 3 L3 15 L9 20 L9 23 L0 21 L-9 23 L-9 20 L-3 15 L-4 3 L-22 9 L-22 4 L-4 -6 Z', c); },
      horn: (c = K) => { P('M-18 -5 L-6 -5 L14 -16 L14 16 L-6 5 L-18 5 Z', c); },
      wheelchair: (c = K) => { O(-2, -18, 4, c); S('M-3 -12 L-3 2 L10 2 L14 14 M-3 -5 L8 -5', 5, c, 'round'); ring(-4, 8, 11, 3.5, c, 0.3, 5.2); },
      tram: (c = K) => { Rc(-14, -12, 28, 26, c, 4); Rc(-10, -8, 20, 9, Y); S('M0 -12 L0 -18 M-8 -24 L8 -24 M-6 -18 L6 -18', 3, c); O(-8, 8, 2.5, Y); O(8, 8, 2.5, Y); },
      worker: (c = K) => { O(-6, -16, 4, c); S('M-6 -10 L-2 2 L-8 16 M-2 2 L6 14 M-5 -7 L8 -2', 5, c, 'round'); S('M8 -2 L16 14', 3, c); P('M10 18 L22 18 L18 10 Z', c); },
    };

    const regArrowTurn = (left = true) => { (left ? (f) => f() : mirror)(() => A('M58 76 L58 44 L34 44', 30, 44, 180)); };
    const sharpCurve = () => A('M58 76 L58 40 L38 40', 34, 40, 180, 9);
    const curve = () => A('M58 78 L58 58 Q58 36 38 36', 34, 36, 180, 9);

    const D = {
      'R-1': () => { const o = (x, y, s, c) => { const k = s * 0.293; P(`M${x + k} ${y} L${x + s - k} ${y} L${x + s} ${y + k} L${x + s} ${y + s - k} L${x + s - k} ${y + s} L${x + k} ${y + s} L${x} ${y + s - k} L${x} ${y + k} Z`, c); }; o(1, 1, 98, W); o(5, 5, 90, R); T('PARE', 50, 52, 30, W); },
      'R-2': () => { P('M2 8 L98 8 L50 93 Z', R); P('M19 18 L81 18 L50 72 Z', W); },
      'R-3': () => { O(50, 50, 49, R); Rc(16, 41, 68, 18, W); },
      'R-4a': () => { reg(); regArrowTurn(true); strike(); },
      'R-4b': () => { reg(); regArrowTurn(false); strike(); },
      'R-5a': () => { reg(); A('M60 76 L60 42 Q60 28 48 28 Q36 28 36 42 L36 58', 36, 64, 90); strike(); },
      'R-5b': () => { reg(); mirror(() => A('M60 76 L60 42 Q60 28 48 28 Q36 28 36 42 L36 58', 36, 64, 90)); strike(); },
      'R-6a': () => { reg(B); strike(); },
      'R-6b': () => { reg(); T('E', 50, 53, 48); },
      'R-6c': () => { reg(B); strike(); S('M78 22 L22 78', 9, R); },
      'R-7': () => { reg(); at(36, 52, 1.05, () => I.carRear(R)); at(64, 52, 1.05, () => I.carRear(K)); },
      'R-8a': () => { reg(); S('M50 18 L50 82', 3, K); for (let y = 22; y < 80; y += 10) Rc(48.5, y, 3, 5, W); A('M36 76 L36 62 Q36 48 52 42 Q64 37 64 26', 64, 22, -90, 7); strike(); },
      'R-8b': () => { reg(); S('M50 18 L50 82', 3, K); for (let y = 22; y < 80; y += 10) Rc(48.5, y, 3, 5, W); mirror(() => A('M36 76 L36 62 Q36 48 52 42 Q64 37 64 26', 64, 22, -90, 7)); strike(); },
      'R-9': () => { reg(); at(50, 50, 1.25, () => I.truck()); strike(); },
      'R-10': () => { reg(); at(50, 52, 1.3, () => I.car()); strike(); },
      'R-11': () => { reg(); at(50, 50, 1.2, () => I.cart()); strike(); },
      'R-12': () => { reg(); at(50, 50, 1.4, () => I.bike()); strike(); },
      'R-13': () => { reg(); at(50, 50, 1.3, () => I.tractor()); strike(); },
      'R-14': (v) => { reg(); T((v || 10) + 't', 50, 52, 30); },
      'R-15': (v) => { reg(); head(50, 20, 90, 18); head(50, 80, -90, 18); T((v || '3,0') + 'm', 50, 51, 22); },
      'R-16': (v) => { reg(); head(20, 50, 0, 18); head(80, 50, 180, 18); T((v || '2,5') + 'm', 50, 51, 20); },
      'R-17': (v) => { reg(); T((v || 6) + 't', 50, 42, 26); O(38, 66, 6); O(62, 66, 6); Rc(38, 63, 24, 6, K); },
      'R-18': (v) => { reg(); T((v || 10) + 'm', 50, 44, 26); A('M30 66 L70 66', 74, 66, 0, 4, K, 12); head(26, 66, 180, 12); },
      'R-19': (v) => { reg(); const t = String(v || 80); T(t, 50, 46, t.length > 2 ? 30 : 38); T('km/h', 50, 70, 13); },
      'R-20': () => { reg(); at(50, 50, 1.3, () => I.horn()); strike(); },
      'R-21': () => { reg(); T('ALFÂNDEGA', 50, 51, 11); },
      'R-22': () => { reg(); ring(50, 50, 20, 9); for (let a = 0; a < 6.28; a += 0.785) S(`M${50 + Math.cos(a) * 12} ${50 + Math.sin(a) * 12} L${50 + Math.cos(a) * 30} ${50 + Math.sin(a) * 30}`, 3); },
      'R-23': () => { reg(); A('M42 78 L42 50 Q42 34 62 30', 68, 29, -10, 8); },
      'R-24a': () => { reg(); A('M18 50 L70 50', 80, 50, 0, 10, K, 22); },
      'R-24b': () => { reg(); A('M30 30 L64 64', 71, 71, 45, 10, K, 22); },
      'R-25a': () => { reg(); A('M58 78 L58 46 L32 46', 24, 46, 180, 9, K, 20); },
      'R-25b': () => { reg(); mirror(() => A('M58 78 L58 46 L32 46', 24, 46, 180, 9, K, 20)); },
      'R-25c': () => { reg(); A('M54 80 L54 28', 54, 20, -90, 8, K, 18); A('M54 58 L32 46', 25, 42, 210, 8, K, 18); },
      'R-25d': () => { reg(); mirror(() => { A('M54 80 L54 28', 54, 20, -90, 8, K, 18); A('M54 58 L32 46', 25, 42, 210, 8, K, 18); }); },
      'R-26': () => { reg(); A('M50 82 L50 30', 50, 20, -90, 10, K, 22); },
      'R-27': () => { reg(); at(44, 38, 0.95, () => I.truck()); at(44, 62, 0.95, () => I.bus()); A('M70 30 L70 66', 70, 74, 90, 5, K, 14); },
      'R-28': () => { reg(); A('M38 78 L38 30', 38, 22, -90, 8, K, 18); A('M62 22 L62 70', 62, 78, 90, 8, K, 18); },
      'R-29': () => { reg(); at(50, 50, 1.4, () => I.person()); strike(); },
      'R-30': () => { reg(); at(56, 44, 1.1, () => I.person()); A('M70 74 L36 74', 28, 74, 180, 5, K, 14); },
      'R-31': () => { reg(); at(44, 44, 1.1, () => I.person()); A('M30 74 L64 74', 72, 74, 0, 5, K, 14); },
      'R-32': () => { reg(); at(50, 50, 1.3, () => I.bus()); },
      'R-33': () => { reg(); for (let i = 0; i < 3; i++) { const a0 = i * 2.094 - 1.2; ring(50, 50, 20, 7, K, a0, a0 + 1.5); const a = a0 + 1.6; head(50 + Math.cos(a) * 20, 50 + Math.sin(a) * 20, a * 180 / Math.PI + 90, 15); } },
      'R-34': () => { reg(); at(50, 52, 1.45, () => I.bike()); },
      'R-35': () => { reg(); S('M50 14 L50 86', 3); at(32, 50, 0.95, () => I.person()); at(68, 52, 0.75, () => I.bike()); },
      'R-35a': () => { reg(); at(56, 44, 1.1, () => I.bike()); A('M70 72 L36 72', 28, 72, 180, 5, K, 14); },
      'R-35b': () => { reg(); at(44, 44, 1.1, () => I.bike()); A('M30 72 L64 72', 72, 72, 0, 5, K, 14); },
      'R-36a': () => { reg(); S('M50 14 L50 86', 3); at(32, 52, 0.75, () => I.bike()); at(68, 50, 0.95, () => I.person()); },
      'R-37': () => { reg(); at(50, 50, 1.3, () => I.moto()); strike(); },
      'R-38': () => { reg(); at(50, 50, 1.25, () => I.bus()); strike(); },
      'R-39': () => { reg(); at(50, 50, 1.25, () => I.truck()); },
      'R-40': () => { reg(); at(54, 50, 1.2, () => I.handcart()); strike(); },
      'R-44': () => { reg(); at(36, 50, 0.95, () => I.person()); at(64, 54, 0.8, () => I.bike()); },

      'A-1a': () => { warn(); sharpCurve(); }, 'A-1b': () => { warn(); mirror(sharpCurve); },
      'A-2a': () => { warn(); curve(); }, 'A-2b': () => { warn(); mirror(curve); },
      'A-3a': () => { warn(); A('M58 80 C44 72 44 64 54 56 C64 48 62 40 46 32', 40, 29, 200, 7); },
      'A-3b': () => { warn(); mirror(() => A('M58 80 C44 72 44 64 54 56 C64 48 62 40 46 32', 40, 29, 200, 7)); },
      'A-4a': () => { warn(); A('M60 80 L60 62 L40 62 L40 34', 40, 26, -90, 8); },
      'A-4b': () => { warn(); mirror(() => A('M60 80 L60 62 L40 62 L40 34', 40, 26, -90, 8)); },
      'A-5a': () => { warn(); A('M60 80 L60 70 C60 56 40 58 40 44 L40 34', 40, 26, -90, 8); },
      'A-5b': () => { warn(); mirror(() => A('M60 80 L60 70 C60 56 40 58 40 44 L40 34', 40, 26, -90, 8)); },
      'A-6': () => { warn(); S('M50 22 L50 78 M22 50 L78 50', 10); },
      'A-7a': () => { warn(); S('M56 78 L56 22 M56 50 L28 50', 10); }, 'A-7b': () => { warn(); mirror(() => S('M56 78 L56 22 M56 50 L28 50', 10)); },
      'A-8': () => { warn(); S('M24 36 L76 36 M50 36 L50 78', 10); },
      'A-9': () => { warn(); S('M50 78 L50 54 L32 30 M50 54 L68 30', 10); },
      'A-10a': () => { warn(); S('M56 78 L56 22 M56 62 L32 40', 10); }, 'A-10b': () => { warn(); mirror(() => S('M56 78 L56 22 M56 62 L32 40', 10)); },
      'A-11a': () => { warn(); S('M50 80 L50 20 M50 64 L28 64 M50 38 L72 38', 9); }, 'A-11b': () => { warn(); mirror(() => S('M50 80 L50 20 M50 64 L28 64 M50 38 L72 38', 9)); },
      'A-12': () => { warn(); ring(50, 50, 15, 7); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.6; head(50 + Math.cos(a) * 15, 50 + Math.sin(a) * 15, a * 180 / Math.PI - 90, 13); } },
      'A-13a': () => { warn(); S('M58 80 L58 22 M30 72 L56 46', 9); }, 'A-13b': () => { warn(); mirror(() => S('M58 80 L58 22 M30 72 L56 46', 9)); },
      'A-14': () => { warn(); Rc(40, 22, 20, 56, K, 5); O(50, 32, 6, R); O(50, 50, 6, Y); O(50, 68, 6, G); },
      'A-15': () => { warn(); const s = 40, x = 30, y = 30, k = s * 0.293; P(`M${x + k} ${y} L${x + s - k} ${y} L${x + s} ${y + k} L${x + s} ${y + s - k} L${x + s - k} ${y + s} L${x + k} ${y + s} L${x} ${y + s - k} L${x} ${y + k} Z`, R); T('PARE', 50, 51, 12, W); },
      'A-16': () => { warn(); at(50, 52, 1.1, () => I.tram()); },
      'A-17': () => { warn(); S('M22 60 L30 52 L38 60 L46 52 L54 60 L62 52 L70 60 L78 52', 6); Rc(24, 64, 52, 5); },
      'A-18': () => { warn(); P('M20 64 L36 64 Q50 36 64 64 L80 64 L80 70 L20 70 Z'); },
      'A-19': () => { warn(); P('M20 44 L36 44 Q50 72 64 44 L80 44 L80 52 L66 52 Q50 80 34 52 L20 52 Z'); },
      'A-20a': () => { warn(); P('M22 42 L78 66 L22 66 Z'); T('10%', 60, 40, 15); },
      'A-20b': () => { warn(); mirror(() => P('M22 42 L78 66 L22 66 Z')); T('10%', 40, 40, 15); },
      'A-21a': () => { warn(); S('M36 78 L36 60 L44 46 L44 22 M64 78 L64 60 L56 46 L56 22', 7); },
      'A-21b': () => { warn(); S('M36 78 L36 60 L48 46 L48 22 M64 78 L64 22', 7); },
      'A-21c': () => { warn(); mirror(() => S('M36 78 L36 60 L48 46 L48 22 M64 78 L64 22', 7)); },
      'A-21d': () => { warn(); S('M48 78 L48 60 L36 46 L36 22 M64 78 L64 22', 7); },
      'A-21e': () => { warn(); mirror(() => S('M48 78 L48 60 L36 46 L36 22 M64 78 L64 22', 7)); },
      'A-22': () => { warn(); S('M30 24 L40 32 L40 68 L30 76 M70 24 L60 32 L60 68 L70 76', 6); },
      'A-23': () => { warn(); S('M20 62 L44 62 L54 38 M80 62 L62 62', 7); S('M28 72 Q34 68 40 72 Q46 76 52 72 Q58 68 64 72 Q70 76 74 72', 3); },
      'A-24': () => { warn(); at(50, 52, 1.15, () => I.worker()); },
      'A-25': () => { warn(); A('M40 78 L40 32', 40, 24, -90, 7, K, 16); A('M60 22 L60 68', 60, 76, 90, 7, K, 16); },
      'A-26a': () => { warn(); A('M50 80 L50 32', 50, 22, -90, 9, K, 20); },
      'A-26b': () => { warn(); A('M40 78 L40 32', 40, 24, -90, 7, K, 16); A('M60 22 L60 68', 60, 76, 90, 7, K, 16); S('M50 20 L50 80', 2); },
      'A-27': () => { warn(); P('M24 24 L38 24 L52 66 L24 66 Z'); O(58, 44, 5); O(66, 56, 6); O(56, 62, 4); },
      'A-28': () => { warn(); at(50, 38, 0.9, () => I.carRear()); S('M40 54 Q34 62 42 68 Q50 74 42 80 M60 54 Q54 62 62 68 Q70 74 62 80', 3.5); },
      'A-29': () => { warn(); at(44, 50, 0.95, () => I.car()); for (const [x, y] of [[68, 46], [72, 54], [66, 56], [74, 46], [70, 40]]) O(x, y, 2.5); },
      'A-30a': () => { warn(); at(50, 52, 1.2, () => I.bike()); },
      'A-30b': () => { warn(); at(50, 44, 1.05, () => I.bike()); zebra(62, 30, 70); },
      'A-30c': () => { warn(); at(38, 50, 0.9, () => I.person()); at(62, 54, 0.75, () => I.bike()); },
      'A-31': () => { warn(); at(50, 52, 1.15, () => I.tractor()); },
      'A-32a': () => { warn(); at(50, 50, 1.25, () => I.person()); },
      'A-32b': () => { warn(); at(50, 42, 1.0, () => I.person()); zebra(64, 30, 70); },
      'A-33a': () => { warn(); at(40, 52, 1.05, () => I.kid()); at(60, 50, 1.2, () => I.kid()); },
      'A-33b': () => { warn(); at(40, 44, 0.9, () => I.kid()); at(58, 42, 1.05, () => I.kid()); zebra(64, 30, 70); },
      'A-34': () => { warn(); at(46, 50, 1.2, () => I.kid()); O(64, 62, 5); },
      'A-35': () => { warn(); at(50, 52, 1.15, () => I.cow()); },
      'A-36': () => { warn(); at(48, 54, 1.15, () => I.deer()); },
      'A-37': (v) => { warn(); head(50, 26, 90, 14); head(50, 74, -90, 14); T((v || '3,0') + 'm', 50, 51, 15); },
      'A-38': (v) => { warn(); head(26, 50, 0, 14); head(74, 50, 180, 14); T((v || '2,5') + 'm', 50, 51, 14); },
      'A-39': () => { warn(); at(50, 52, 1.1, () => I.train()); },
      'A-40': () => { warn(); Rc(26, 36, 6, 34); Rc(68, 36, 6, 34); Rc(26, 44, 48, 9); for (let x = 34; x < 68; x += 12) Rc(x, 44, 6, 9, W); },
      'A-41': () => { const arm = (a) => { ctx.save(); ctx.translate(50, 50); ctx.rotate(a); Rc(-49, -10, 98, 20, R); Rc(-45, -6, 90, 12, W); ctx.restore(); }; arm(Math.PI / 4); arm(-Math.PI / 4); ctx.save(); ctx.translate(50, 50); ctx.rotate(Math.PI / 4); Rc(-45, -6, 90, 12, W); ctx.restore(); },
      'A-42a': () => { warn(); P('M47 22 L53 22 L56 48 L44 48 Z'); A('M38 78 L38 36', 38, 28, -90, 6, K, 14); A('M62 28 L62 70', 62, 78, 90, 6, K, 14); },
      'A-42b': () => { warn(); P('M44 52 L56 52 L53 78 L47 78 Z'); A('M38 78 L38 36', 38, 28, -90, 6, K, 14); A('M62 28 L62 70', 62, 78, 90, 6, K, 14); },
      'A-42c': () => { warn(); P('M46 30 L54 30 L56 70 L44 70 Z'); A('M34 78 L34 36', 34, 28, -90, 6, K, 14); A('M66 78 L66 36', 66, 28, -90, 6, K, 14); },
      'A-43': () => { warn(); at(50, 50, 1.2, () => I.plane()); },
      'A-44': () => { warn(); S('M30 24 L30 78', 4); P('M30 26 L74 32 L74 44 L30 48 Z'); for (const x of [44, 58]) Rc(x, 28, 6, 18, Y); },
      'A-45': () => { warn(); S('M50 80 L50 36', 10); Rc(32, 28, 36, 10, R); },
      'A-46': (v) => { warn(); T((v || 10) + 't', 50, 52, 24); },
      'A-47': (v) => { warn(); T((v || 6) + 't', 50, 42, 20); O(40, 64, 5); O(60, 64, 5); Rc(40, 61, 20, 5); },
      'A-48': (v) => { warn(); T((v || 10) + 'm', 50, 44, 20); A('M32 64 L68 64', 72, 64, 0, 4, K, 10); head(28, 64, 180, 10); },

      'SAU-06': () => { svcBox(); P('M32 44 Q32 34 50 34 Q68 34 68 44 L60 46 L58 40 L42 40 L40 46 Z'); Rc(38, 48, 24, 20, K, 3); for (let i = 0; i < 9; i++) Rc(42 + (i % 3) * 6, 51 + Math.floor(i / 3) * 5, 3, 3, W); },
      'SAU-08': () => { svcBox(); ring(50, 50, 18, 10); for (let a = 0; a < 6.28; a += 0.52) Rc(50 + Math.cos(a) * 23 - 2, 50 + Math.sin(a) * 23 - 2, 4, 4); },
      'SAU-09': () => { svcBox(); Rc(34, 30, 22, 42, K, 2); Rc(38, 34, 14, 10, W); S('M56 40 L64 40 L64 60 L68 60 L68 36 L62 30', 3); Rc(30, 70, 30, 6); },
      'SAU-10': () => { svcBox(); Rc(42, 26, 16, 48, R); Rc(26, 42, 48, 16, R); },
      'SAU-12': () => { svcBox(); S('M38 28 L38 72 M32 28 L32 40 Q32 46 38 46 Q44 46 44 40 L44 28', 4); P('M62 28 Q70 32 70 44 Q70 50 64 52 L64 72 L60 72 L60 28 Z'); },
      'SAU-13': () => { svcBox(); Rc(26, 50, 50, 10); Rc(26, 40, 5, 30); Rc(71, 50, 5, 20); O(38, 45, 6); Rc(46, 42, 28, 8, K, 3); },
      'SAU-18': () => { svcBox(); Rc(30, 40, 26, 30); P('M26 40 L60 40 L54 30 L32 30 Z'); Rc(34, 44, 10, 10, W); Rc(58, 52, 18, 5, R); Rc(58, 52, 5, 5, W); Rc(68, 52, 5, 5, W); },
      'SAU-21': () => { svcBox(); at(50, 50, 1.1, () => I.plane()); },
      'SAU-26': () => { svcBox(); at(50, 50, 1.15, () => I.bus()); },
      'DEF-01': () => { svc(B); at(50, 52, 1.45, () => I.wheelchair(W)); },
      'TNA-05': () => { svc(BR); P('M22 30 L46 30 L46 34 L22 34 Z', W); for (let x = 30; x < 46; x += 5) Rc(x, 34, 3, 32, W); S('M24 72 Q36 66 48 72 Q60 78 76 70', 4, W); P('M56 30 L78 30 L78 66 L60 66 Z', W); },
      'TNA-06': () => { svc(BR); P('M20 74 L42 36 L54 54 L62 44 L80 74 Z', W); O(66, 28, 6, W); },
      'THC-05': () => { svc(BR); P('M24 36 L50 22 L76 36 Z', W); for (let x = 28; x < 74; x += 11) Rc(x, 40, 6, 26, W); Rc(22, 68, 56, 6, W); },
      'THC-11': () => { svc(BR); P('M22 34 Q36 28 49 34 L49 70 Q36 64 22 70 Z M51 34 Q64 28 78 34 L78 70 Q64 64 51 70 Z', W); },
      'TAR-03': () => { svc(BR); for (const [x, s] of [[34, 1], [62, 1.2]]) { O(x, 46 - s * 4, 12 * s, W); Rc(x - 2, 52, 4, 20, W); } Rc(20, 72, 60, 4, W); },
    };

    return { D, T, Rc };
  }

  /* ------------------------------------------------------------ API */
  function draw(ctx, code, x = 0, y = 0, size = 100, valor) {
    const p = painter(ctx);
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, size / 100);
    const fn = p.D[code] || p.D[normalizar(code)];
    if (fn) fn(valor);
    else { p.Rc(4, 20, 92, 60, '#fff', 6); ctx.strokeStyle = '#141414'; ctx.lineWidth = 4; ctx.strokeRect(6, 22, 88, 56); p.T(code || '?', 50, 51, 20); }
    ctx.restore();
  }
  function normalizar(code) {
    if (!code) return code;
    const m = String(code).trim().match(/^([A-Za-z]+)-?(\d+)([a-zA-Z]?)$/);
    if (!m) return code;
    const c = m[1].toUpperCase() + '-' + m[2] + m[3].toLowerCase();
    return c === 'R-36b' ? 'R-35' : c;
  }
  function quantize(ctx, n) {
    const img = ctx.getImageData(0, 0, n, n), d = img.data;
    const pal = PALETA.map(h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)));
    const idx = new Int8Array(n * n).fill(-1);   // -1 transparente, -2 borda (decidir depois)
    for (let p = 0; p < n * n; p++) {
      const i = p * 4;
      if (d[i + 3] < 110) continue;
      const a = d[i + 3] / 255, r = d[i] / a, g = d[i + 1] / a, b = d[i + 2] / a;
      let best = 0, bd = 1e9;
      for (let k = 0; k < pal.length; k++) { const q = pal[k], dd = (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2; if (dd < bd) { bd = dd; best = k; } }
      idx[p] = (d[i + 3] > 245 && bd < 1600) ? best : -2;
    }
    // pixels de borda/mistura: copia a cor pura vizinha mais parecida (nunca inventa amarelo/marrom)
    for (let pass = 0; pass < 3; pass++) {
      for (let p = 0; p < n * n; p++) {
        if (idx[p] !== -2) continue;
        const i = p * 4, a = Math.max(d[i + 3], 1) / 255, r = d[i] / a, g = d[i + 1] / a, b = d[i + 2] / a;
        const x = p % n, y = (p / n) | 0; let best = -1, bd = 1e9;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const k = idx[yy * n + xx]; if (k < 0) continue;
          const q = pal[k], dd = (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2; if (dd < bd) { bd = dd; best = k; }
        }
        if (best >= 0) idx[p] = best;
      }
    }
    for (let p = 0; p < n * n; p++) {
      const i = p * 4, k = idx[p];
      if (k === -1 || (k === -2 && d[i + 3] < 200)) { d[i + 3] = 0; continue; }
      const c = pal[k < 0 ? 0 : k]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function render(canvas, code, opts = {}) {
    const pixel = opts.pixel !== false;
    const res = opts.res || (pixel ? 48 : 256);
    canvas.width = res; canvas.height = res;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, res, res);
    draw(ctx, normalizar(code), 0, 0, res, opts.valor);
    if (pixel) quantize(ctx, res);
    canvas.style.imageRendering = pixel ? 'pixelated' : 'auto';
    return canvas;
  }
  function toDataURL(code, opts) { const c = document.createElement('canvas'); render(c, code, opts); return c.toDataURL('image/png'); }
  function lista(grupo) { return Object.keys(CATALOGO).filter(k => !grupo || CATALOGO[k].grupo === grupo); }
  function info(code) { return CATALOGO[normalizar(code)] || null; }

  return { CATALOGO, GRUPOS: { regulamentacao: 'Regulamentação', advertencia: 'Advertência', indicacao: 'Serviços e indicação', turistica: 'Turísticas' }, draw, render, toDataURL, lista, info, normalizar };
});
