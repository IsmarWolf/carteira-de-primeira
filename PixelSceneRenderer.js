/*!
 * PixelSceneRenderer.js — Carteira de Primeira
 * Cenas procedurais em pixel art (top-down 16-bit) para questões do CTB.
 * Resolução interna 160x90, escalonada sem suavização (pixel-perfect).
 *
 * Uso:
 *   const r = new PixelSceneRenderer(canvas, { scale: 6 });
 *   r.render({ tipo_via:"cruzamento", clima:"chuva", placa_id:"R-2", acao_veiculos:"preferencia_direita" });
 *   r.play(scene)  // anima chuva, pisca-alerta, fumaça etc.
 *   r.stop()
 *   PixelSceneRenderer.validate(scene) -> [] | ["erro", ...]
 *   PixelSceneRenderer.toDataURL(scene, scale) -> PNG (para cache/thumbnail)
 *
 * Campos opcionais da cena: placa_valor (ex: 80 para R-19), infracao (bool, p/ sinal_vermelho),
 * faixa ("continua" | "tracejada"), seed (número, varia grama/árvores).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PixelSceneRenderer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 160, H = 90;

  const CATALOG = {
    tipo_via: ['cruzamento', 'rodovia_simples', 'rodovia_dupla', 'rotatoria', 'area_escolar', 'calcada_garagem', 'curva'],
    clima: ['sol', 'chuva', 'neblina', 'noite'],
    acao_veiculos: ['ultrapassagem_proibida', 'preferencia_direita', 'estacionado_irregular', 'pedestre_faixa',
      'sinal_vermelho', 'velocidade_alta', 'mecanica_motor', 'primeiros_socorros'],
    placa_id: {
      'R-1': 'Parada obrigatória', 'R-2': 'Dê a preferência', 'R-3': 'Sentido proibido',
      'R-4a': 'Proibido virar à esquerda', 'R-6a': 'Proibido estacionar', 'R-6b': 'Estacionamento regulamentado',
      'R-6c': 'Proibido parar e estacionar', 'R-7': 'Proibido ultrapassar', 'R-19': 'Velocidade máxima permitida',
      'R-33': 'Sentido circular obrigatório', 'A-14': 'Semáforo à frente', 'A-18': 'Saliência ou lombada',
      'A-28': 'Pista escorregadia', 'A-32b': 'Passagem sinalizada de pedestres', 'A-33b': 'Passagem sinalizada de escolares'
    }
  };

  const C = {
    grass: '#3e8a3a', grass2: '#4b9c44', grass3: '#357a32', tree: '#2a6a2c', tree2: '#3f8f3a',
    asphalt: '#4a4a54', asphalt2: '#53535e', asphalt3: '#43434c', shoulder: '#5d5d66',
    white: '#ecece2', yellow: '#f2c230', curb: '#b4b0a6', side: '#b9b09e', side2: '#c9c1af',
    red: '#c81e1e', blue: '#1e5bc8', black: '#16161a', skin: '#e8b48a', hair: '#3a2416'
  };

  // Fonte 3x5 (bitmaps por linha)
  const FONT = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
    '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
    '8': '111101111101111', '9': '111101111001111', 'A': '010101111101101', 'B': '110101110101110',
    'C': '011100100100011', 'D': '110101101101110', 'E': '111100110100111', 'F': '111100110100100',
    'G': '011100101101011', 'H': '101101111101101', 'I': '111010010010111', 'K': '101101110101101',
    'L': '100100100100111', 'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010',
    'P': '110101110100100', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
    'U': '101101101101111', 'V': '101101101101010', 'X': '101101010101101', '-': '000000111000000',
    '?': '111001011000010', 'W': '101101111111101', 'Z': '111001010100111', 'Q': '010101101011001', '!': '010010010000010', ' ': '000000000000000'
  };

  // Carro top-down virado para a direita (14x8)
  const CAR = [
    '..kk......kk..',
    '.oooooooooooo.',
    'tbblwwlllwwbbh',
    'obblwllllwlbbo',
    'obblwllllwlbbo',
    'tbblwwlllwwbbh',
    '.oooooooooooo.',
    '..kk......kk..'
  ];
  const PED = ['.rr.', '.ss.', 'cccc', 'cccc', '.pp.', '.p.p'];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex2rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
  function shade(hex, f) {
    const [r, g, b] = hex2rgb(hex), t = f < 0 ? 0 : 255, p = Math.abs(f);
    const m = v => Math.round((t - v) * p + v);
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }
  function orient(rows, dir) {
    if (dir === 'l') return rows.map(s => s.split('').reverse().join(''));
    if (dir === 'd' || dir === 'u') {
      const t = [];
      for (let i = 0; i < rows[0].length; i++) t.push(rows.map(r => r[i]).join(''));
      return dir === 'u' ? t.reverse() : t;
    }
    return rows;
  }
  const DIRV = { r: [1, 0], l: [-1, 0], d: [0, 1], u: [0, -1] };

  class PixelSceneRenderer {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.scale = opts.scale || 6;
      canvas.width = W * this.scale;
      canvas.height = H * this.scale;
      this.out = canvas.getContext('2d');
      this.buf = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      this.ctx = this.buf.getContext('2d', { willReadFrequently: true });
      this.frame = 0;
      this._timer = null;
    }

    /* ---------- primitivas ---------- */
    r(x, y, w, h, c) { this.ctx.fillStyle = c; this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
    px(x, y, c) { this.r(x, y, 1, 1, c); }
    emit(x, y, c) { this.emissive.push([Math.round(x), Math.round(y), c]); }
    line(x0, y0, x1, y1, c, dash = 0) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy, i = 0;
      for (;;) {
        if (!dash || Math.floor(i / dash) % 2 === 0) this.px(x0, y0, c);
        i++;
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    arrow(x0, y0, x1, y1, c, dash = 2) {
      this.line(x0, y0, x1, y1, c, dash);
      const a = Math.atan2(y1 - y0, x1 - x0);
      for (const s of [-1, 1]) {
        const b = a + Math.PI + s * 0.7;
        this.line(x1, y1, x1 + Math.cos(b) * 3, y1 + Math.sin(b) * 3, c);
      }
    }
    disc(cx, cy, rad, c) {
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
        for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
          if (dx * dx + dy * dy <= rad * rad) this.px(x, y, c);
        }
    }
    diamond(cx, cy, rad, c) { for (let j = -rad; j <= rad; j++) { const w = rad - Math.abs(j); this.r(cx - w, cy + j, 2 * w + 1, 1, c); } }
    octagon(x, y, s, c) {
      const k = Math.floor(s * 0.29);
      for (let j = 0; j < s; j++) { const ins = Math.max(0, k - Math.min(j, s - 1 - j)); this.r(x + ins, y + j, s - 2 * ins, 1, c); }
    }
    invTri(x, y, w, h, c) {
      for (let j = 0; j < h; j++) { const ww = w * (1 - j / h); this.r(x + (w - ww) / 2, y + j, Math.max(1, ww), 1, c); }
    }
    text(s, x, y, c) {
      s = String(s).toUpperCase();
      for (const ch of s) {
        const g = FONT[ch] || FONT[' '];
        for (let i = 0; i < 15; i++) if (g[i] === '1') this.px(x + (i % 3), y + Math.floor(i / 3), c);
        x += 4;
      }
    }
    sprite(rows, x, y, map, emitKeys = '') {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          const k = row[i]; if (k === '.' || !map[k]) continue;
          this.px(x + i, y + j, map[k]);
          if (emitKeys.includes(k)) this.emit(x + i, y + j, map[k]);
        }
      });
    }
    noise(x, y, w, h, colors, n) {
      for (let i = 0; i < n; i++) this.px(x + Math.floor(this.rng() * w), y + Math.floor(this.rng() * h), colors[i % colors.length]);
    }

    /* ---------- elementos ---------- */
    car(x, y, color, dir = 'r', o = {}) {
      const rows = orient(CAR, dir);
      const w = rows[0].length, h = rows.length;
      const f = this.frame || 0, x0 = x, y0 = y;
      // motor ligado: leve balanço para frente/trás + fumacinha do escapamento (parados/estacionados ficam imóveis)
      if (o.anim !== false && o.lights !== false && !o.hazard) {
        const [ddx, ddy] = DIRV[dir], k = o.parado ? 0 : Math.round(Math.sin(f * 0.35 + ((x * 7 + y * 13) % 10)) * 1.1);
        x += ddx * k; y += ddy * k;
        const p = (f + x) % 8;
        if (p < 6) {
          const a = (0.55 - p * 0.09).toFixed(2), q = Math.floor(p / 2);
          const ex = dir === 'r' ? x - 1 - q : dir === 'l' ? x + w + q : x + 5;
          const ey = dir === 'd' ? y - 1 - q : dir === 'u' ? y + h + q : y + 5;
          this.px(ex, ey, `rgba(210,210,210,${a})`);
        }
      }
      this.r(x + 1, y + 1, w, h, 'rgba(0,0,0,0.28)'); // sombra
      const blink = o.hazard && Math.floor(this.frame / 3) % 2 === 0;
      this.sprite(rows, x, y, {
        o: shade(color, -0.4), b: color, l: shade(color, 0.28), w: '#9fd3e8', k: '#141414',
        h: blink ? '#ffa020' : '#fff6a0', t: blink ? '#ffa020' : o.parado ? '#ff5050' : '#e03030'
      }, 'ht');
      if (o.hood) { // capô aberto
        const hx = dir === 'r' ? x + 10 : x; this.r(hx, y - 2, 4, h + 4, shade(color, 0.45)); this.r(hx + 1, y - 1, 2, h + 2, '#2a2a2a');
      }
      if (o.lights !== false) {
        const [dx, dy] = DIRV[dir];
        const fx = dir === 'r' ? x + w : dir === 'l' ? x - 1 : x + w / 2;
        const fy = dir === 'd' ? y + h : dir === 'u' ? y - 1 : y + h / 2;
        this.cones.push({ x: fx, y: fy, dx, dy });
      }
      (this.carros || (this.carros = [])).push({ x0, y0, w, h, dx: x - x0, dy: y - y0 });
      return { x, y, w, h };
    }
    truck(x, y, color, dir = 'r') {
      const R = (ax, ay, w, h, c) => this.r(dir === 'r' ? x + ax : x + 22 - ax - w, y + ay, w, h, c);
      this.r(x + 1, y + 1, 23, 10, 'rgba(0,0,0,0.28)');
      R(0, 0, 15, 10, '#2c2c30'); R(1, 1, 13, 8, '#d8d4c8'); R(2, 2, 11, 6, '#c4c0b4');
      R(15, 3, 1, 4, '#222');
      R(16, 1, 6, 8, shade(color, -0.35)); R(17, 1, 5, 8, color); R(20, 2, 1, 6, '#9fd3e8');
      R(21, 1, 1, 1, '#fff6a0'); R(21, 8, 1, 1, '#fff6a0');
      this.emit(dir === 'r' ? x + 21 : x + 1, y + 1, '#fff6a0'); this.emit(dir === 'r' ? x + 21 : x + 1, y + 8, '#fff6a0');
      this.cones.push({ x: dir === 'r' ? x + 23 : x - 1, y: y + 5, dx: dir === 'r' ? 1 : -1, dy: 0 });
    }
    person(x, y, shirt = '#d04848', o = {}) {
      let rows = o.kid ? ['.rr.', '.ss.', 'cccc', '.pp.', '.p.p'] : PED.slice();
      if (!o.lying && !o.parado && Math.floor((this.frame || 0) / 3) % 2) rows[rows.length - 1] = 'p..p'; // passo
      if (o.lying) rows = orient(rows, 'd');
      this.r(x + 1, y + rows.length, rows[0].length, 1, 'rgba(0,0,0,0.3)');
      this.sprite(rows, x, y, { r: C.hair, s: C.skin, c: shirt, p: '#2a3a6a' });
    }
    tree(x, y) { this.disc(x + 1, y + 1, 4.5, 'rgba(0,0,0,0.3)'); this.disc(x, y, 4.5, C.tree); this.disc(x - 1, y - 1, 2.5, C.tree2); this.px(x - 2, y - 2, '#5aaa50'); }
    warnTri(x, y) { this.sprite(['..r..', '.r.r.', 'rrrrr'], x, y, { r: '#ff3a2a' }, 'r'); }
    mark(x, y, kind) { // marcadores que pulam e acompanham o carro mais próximo
      const f = this.animated ? this.frame : 0;
      let best = null, bd = 1e9;
      for (const c of this.carros || []) {
        const cx = c.x0 + c.w / 2, cy = c.y0 + c.h / 2, d = Math.hypot(cx - (x + 3), cy - (y + 3));
        if (d < 18 && d < bd) { bd = d; best = c; }
      }
      if (best) { x += best.dx; y += best.dy; }
      const fase = (f % 12) / 12;
      y += -Math.round(Math.abs(Math.sin(fase * Math.PI)) * 3); // quique
      const G = '#3cff6a', GE = '#0e5a24', GL = '#c8ffd6';
      if (kind === 'ok') {
        const pulso = f % 12 < 3; // "pop" no topo do quique
        const pts = [[0, 2], [1, 3], [2, 4], [3, 3], [4, 2], [5, 1], [6, 0]];
        for (const [a, b] of pts) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 2], [-1, 1], [1, 1]]) this.px(x + a + ox, y + b + oy, GE); // contorno
        for (const [a, b] of pts) { this.px(x + a, y + b, G); this.px(x + a, y + b + 1, G); }
        this.px(x + 5, y + 1, GL); this.px(x + 6, y, GL);
        if (pulso) for (const [a, b] of [[-3, -2], [9, -2], [-3, 6], [9, 6], [3, -4]]) this.px(x + a, y + b, GL); // brilho
        for (const [a, b] of pts) this.emit(x + a, y + b, G);
        return;
      }
      if (kind === 'x') {
        const R = (f % 12) < 6 ? '#ff2a2a' : '#ff6a5a';
        for (let i = 0; i <= 4; i++) { this.r(x + i - 1, y + i - 1, 3, 3, '#4a0a0a'); this.r(x + 4 - i - 1, y + i - 1, 3, 3, '#4a0a0a'); }
        for (let i = 0; i <= 4; i++) { this.r(x + i, y + i, 2, 1, R); this.r(x + 4 - i, y + i, 2, 1, R); }
        return;
      }
      if (kind === '!' || kind === '?') {
        const c = kind === '!' ? '#ff3030' : '#f2c230';
        this.r(x - 2, y - 2, 7, 9, '#16161a'); this.r(x - 1, y - 1, 5, 7, (f % 12) < 3 ? '#3a3a40' : '#26262c');
        this.text(kind, x, y, c); this.emit(x + 1, y, c);
      }
    }
    trafficLight(x, y, state = 'red') {
      this.r(x + 1, y + 9, 1, 8, '#6a6a6a'); this.r(x - 1, y - 1, 5, 11, '#101012');
      const L = { red: [y + 1, '#ff2a20', '#4a1010'], yellow: [y + 4, '#ffc020', '#4a3a10'], green: [y + 7, '#30ff60', '#103a18'] };
      if (state === 'none' || state === 'off') state = '';
      for (const k in L) { const [ly, on, off] = L[k]; this.r(x, ly, 3, 2, k === state ? on : off); if (k === state) { this.emit(x, ly, on); this.emit(x + 1, ly, on); this.emit(x + 2, ly, on); this.emit(x, ly + 1, on); this.emit(x + 1, ly + 1, on); this.emit(x + 2, ly + 1, on); this.points.push({ x: x + 1, y: ly, r: 7, k: 0.5 }); } }
    }
    radar(x, y) { this.r(x + 1, y + 6, 1, 8, '#6a6a6a'); this.r(x, y, 4, 6, '#d8d8d0'); this.r(x + 1, y + 1, 2, 2, '#101010'); this.px(x + 1, y + 4, '#ff3030'); this.emit(x + 1, y + 4, '#ff3030'); }
    lamp(x, y) { this.r(x, y, 1, 6, '#5a5a62'); this.r(x - 1, y, 3, 1, '#d8d8c0'); this.points.push({ x, y: y + 4, r: 16, k: 0.9 }); this.emit(x, y, '#fff2b0'); }
    zebraH(x, y0, y1, w) { for (let y = y0 + 1; y < y1 - 1; y += 4) this.r(x, y, w, 2, C.white); }
    zebraV(x0, x1, y, h) { for (let x = x0 + 1; x < x1 - 1; x += 4) this.r(x, y, 2, h, C.white); }
    dashH(y, x0, x1, c, on = 4, off = 4) { for (let x = x0; x < x1; x += on + off) this.r(x, y, Math.min(on, x1 - x), 1, c); }
    dashV(x, y0, y1, c, on = 4, off = 4) { for (let y = y0; y < y1; y += on + off) this.r(x, y, 1, Math.min(on, y1 - y), c); }
    roadH(y0, y1) { this.r(0, y0, W, y1 - y0 + 1, C.asphalt); this.noise(0, y0, W, y1 - y0, [C.asphalt2, C.asphalt3], 180); }
    grassBg() { this.r(0, 0, W, H, C.grass); this.noise(0, 0, W, H, [C.grass2, C.grass3], 420); }
    roof(x, y, w, h, c) {
      this.r(x, y, w, h, shade(c, -0.3)); this.r(x + 1, y + 1, w - 2, h - 2, c);
      this.r(x + 3, y + 3, 5, 4, '#8a8a90'); this.r(x + 4, y + 4, 3, 2, '#5a5a60');
      this.noise(x + 1, y + 1, w - 2, h - 2, [shade(c, 0.1), shade(c, -0.1)], Math.floor(w * h / 12));
    }

    /* ---------- vias ---------- */
    via_cruzamento() {
      this.r(0, 0, W, H, C.side); this.noise(0, 0, W, H, [C.side2], 200);
      this.roof(0, 0, 61, 27, '#8a5a44'); this.roof(99, 0, 61, 27, '#5b7a8c');
      this.roof(0, 63, 61, 27, '#6b6f7a'); this.roof(99, 63, 61, 27, '#9a8a5a');
      this.r(0, 31, W, 28, C.curb); this.r(65, 0, 30, H, C.curb);
      this.roadH(32, 57); this.r(66, 0, 28, H, C.asphalt); this.noise(66, 0, 28, H, [C.asphalt2, C.asphalt3], 120);
      this.dashH(44, 0, 54, C.yellow); this.dashH(44, 106, W, C.yellow);
      this.dashV(79, 0, 21, C.yellow); this.dashV(79, 69, H, C.yellow);
      this.zebraH(56, 32, 58, 8); this.zebraH(96, 32, 58, 8); this.zebraV(66, 94, 23, 8); this.zebraV(66, 94, 59, 8);
      this.r(54, 45, 1, 12, C.white); this.r(105, 32, 1, 12, C.white); this.r(67, 21, 12, 1, C.white); this.r(81, 68, 12, 1, C.white);
      this.L = { type: 'x', yW: 35, yE: 47, xD: 69, xU: 83, roadTop: 32, roadBot: 57, zebraX: 56, zebraW: 8 };
    }
    via_rodovia_simples(scene) {
      this.grassBg();
      this.roadH(24, 66); this.r(0, 24, W, 6, C.shoulder); this.r(0, 61, W, 6, C.shoulder);
      this.r(0, 30, W, 1, C.white); this.r(0, 60, W, 1, C.white);
      const cont = scene.faixa === 'continua' || (scene.faixa !== 'tracejada' && scene.acao_veiculos === 'ultrapassagem_proibida');
      if (cont) { this.r(0, 44, W, 1, C.yellow); this.r(0, 46, W, 1, C.yellow); } else this.dashH(45, 0, W, C.yellow, 6, 5);
      for (let x = 6; x < W; x += 22) { this.tree(x + Math.floor(this.rng() * 8), 12 + Math.floor(this.rng() * 6)); this.tree(x + 4 + Math.floor(this.rng() * 8), 76 + Math.floor(this.rng() * 6)); }
      this.L = { type: 'h', yW: 34, yE: 50, shoulderY: 59, roadTop: 24, roadBot: 66 };
    }
    via_rodovia_dupla() {
      this.grassBg();
      this.roadH(12, 40); this.roadH(49, 77);
      this.r(0, 41, W, 8, C.grass3); this.r(0, 44, W, 2, '#c8c4b8'); this.r(0, 46, W, 1, '#8a8678');
      for (const y of [14, 38, 51, 75]) this.r(0, y, W, 1, C.white);
      this.dashH(26, 0, W, C.white, 6, 6); this.dashH(63, 0, W, C.white, 6, 6);
      for (let x = 10; x < W; x += 30) this.tree(x + Math.floor(this.rng() * 10), 84);
      this.L = { type: 'h', yW: 29, yW2: 17, yE: 54, yE2: 66, shoulderY: 68, roadTop: 49, roadBot: 77 };
    }
    via_rotatoria() {
      this.grassBg();
      this.roadH(36, 54); this.r(70, 0, 21, H, C.asphalt); this.noise(70, 0, 21, H, [C.asphalt2], 60);
      const cx = 80, cy = 45;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= 27) this.px(x, y, d <= 11 ? (this.rng() < 0.15 ? C.grass2 : C.grass) : d <= 13 ? C.curb : C.asphalt);
        else if (d <= 28.2 && !(y >= 36 && y <= 54) && !(x >= 70 && x <= 90)) this.px(x, y, C.curb);
        if (Math.abs(d - 20) < 0.6 && Math.floor((Math.atan2(y - cy, x - cx) + 4) * 6) % 2 === 0) this.px(x, y, C.white);
      }
      this.tree(80, 45);
      this.dashH(45, 0, 52, C.yellow); this.dashH(45, 110, W, C.yellow); this.dashV(80, 0, 17, C.yellow); this.dashV(80, 74, H, C.yellow);
      this.L = { type: 'r', yW: 38, yE: 47, xD: 72, xU: 82, roadTop: 36, roadBot: 54, cx, cy };
    }
    via_area_escolar() {
      this.grassBg();
      this.r(10, 0, 120, 17, '#9a4a3a'); this.r(10, 15, 120, 2, '#6a3024');
      for (let x = 16; x < 126; x += 12) this.r(x, 4, 6, 6, '#8fc8e0');
      this.r(52, 2, 31, 9, C.black); this.r(53, 3, 29, 7, C.yellow); this.text('ESCOLA', 55, 4, C.black);
      this.r(0, 18, W, 10, C.side); this.noise(0, 18, W, 10, [C.side2], 60);
      for (let x = 0; x < W; x += 3) this.px(x, 18, '#3a3a3a');
      this.r(0, 28, W, 1, C.curb); this.roadH(29, 60); this.r(0, 61, W, 1, C.curb);
      this.r(0, 62, W, 7, C.side); this.noise(0, 62, W, 7, [C.side2], 40);
      this.dashH(44, 0, 66, C.yellow); this.dashH(44, 90, W, C.yellow);
      this.zebraH(70, 29, 61, 16);
      this.r(60, 46, 1, 14, C.white); this.r(95, 30, 1, 14, C.white);
      this.roof(0, 72, 40, 18, '#7a6a5a'); this.roof(120, 72, 40, 18, '#5a6a7a');
      this.L = { type: 'h', yW: 33, yE: 49, roadTop: 29, roadBot: 60, zebraX: 70, zebraW: 16 };
    }
    via_calcada_garagem() {
      this.r(0, 0, W, 25, '#c8bca0');
      this.roof(4, 0, 50, 14, '#a04a3a'); this.roof(92, 0, 64, 14, '#6a5a8a');
      this.r(58, 0, 30, 25, '#b0a890'); this.r(60, 10, 26, 15, '#6a6a70');
      for (let y = 11; y < 25; y += 2) this.r(60, y, 26, 1, '#7c7c84');
      this.r(0, 25, W, 12, C.side); this.noise(0, 25, W, 12, [C.side2], 80);
      this.r(60, 25, 26, 12, '#a8a294');
      for (let x = 61; x < 86; x += 3) this.line(x, 34, x + 2, 36, '#8c8678');
      this.r(0, 37, W, 1, C.curb); this.r(58, 37, 30, 1, C.yellow); // guia rebaixada
      this.roadH(38, 76); this.dashH(58, 0, W, C.yellow);
      this.r(0, 77, W, 1, C.curb); this.r(0, 78, W, 12, C.side); this.noise(0, 78, W, 12, [C.side2], 60);
      this.L = { type: 'h', yW: 49, yE: 62, parkY: 40, roadTop: 38, roadBot: 76, garageX: 60 };
    }

    via_curva() {
      this.grassBg();
      const cx = 20, cy = 160;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), a = Math.atan2(y - cy, x - cx);
        if (d >= 92 && d <= 134) {
          let c = (x * 7 + y * 13) % 11 === 0 ? C.asphalt2 : C.asphalt;
          if (Math.abs(d - 96) < 0.7 || Math.abs(d - 130) < 0.7) c = C.white;
          if (Math.abs(d - 113) < 0.8) c = C.yellow; // linha contínua na curva
          this.px(x, y, c);
        }
      }
      for (const [x, y] of [[12, 12], [30, 30], [140, 14], [150, 60], [118, 78], [8, 50]]) this.tree(x, y);
      this.L = { type: 'c', cx, cy, rIn: 104, rOut: 122, yW: 40, yE: 55, roadTop: 30, roadBot: 70 };
    }
    carroNoArco(rad, ang, color, o = {}) {
      const L = this.L, x = L.cx + Math.cos(ang) * rad, y = L.cy + Math.sin(ang) * rad;
      const tx = -Math.sin(ang), ty = Math.cos(ang); // tangente (sentido horário)
      const dir = Math.abs(tx) > Math.abs(ty) ? (tx > 0 ? 'r' : 'l') : (ty > 0 ? 'd' : 'u');
      const w = dir === 'r' || dir === 'l' ? 14 : 8, h = dir === 'r' || dir === 'l' ? 8 : 14;
      return this.car(Math.round(x - w / 2), Math.round(y - h / 2), color, dir, Object.assign({ anim: false }, o));
    }
    act_curva() {
      const L = this.L, f = this.frame || 0;
      if (L.type !== 'c') return this.act_velocidade_alta({});
      const a = -1.45 + ((f * 0.012) % 0.95); // carro devagar entrando na curva
      this.carroNoArco(L.rOut, a, '#2a6ad8', { parado: true });
      const p = this.carros[0]; this.mark(p.x0 + 4, p.y0 - 9, 'ok');
    }
    act_distancia() {
      const L = this.L, f = this.frame || 0, base = ((f * 1.5 + 70) % 240) - 60;
      this.car(Math.round(base), L.yE, '#2a6ad8', 'r', { anim: false });
      this.car(Math.round(base + 46), L.yE, '#c03030', 'r', { anim: false });
      const x1 = Math.round(base + 15), x2 = Math.round(base + 45), y = L.yE - 5;
      this.line(x1, y, x2, y, '#ffffff'); this.line(x1, y - 2, x1, y + 2, '#ffffff'); this.line(x2, y - 2, x2, y + 2, '#ffffff');
      this.r(x1 + 7, y - 9, 17, 7, '#16161a'); this.text('2 S', x1 + 8, y - 8, '#3cff6a');
      this.car(150 - ((f * 1.8) % 220), L.yW, '#e0e0e0', 'l', { anim: false });
    }

    /* ---------- ações ---------- */
    act_ultrapassagem_proibida(s) {
      const L = this.L;
      if (s.tipo_via === 'rodovia_dupla') {
        this.car(62, L.yE, '#c03030'); this.car(84, L.yE2, '#2a6ad8'); this.arrow(56, L.yE + 4, 78, L.yE2 + 4, '#ffe040'); this.arrow(78, L.yE2 + 4, 100, L.yE + 4, '#ffe040'); this.mark(90, L.yE2 - 1, '!'); return;
      }
      const proibida = s.faixa !== 'tracejada';
      this.car(58, L.yE, '#c03030');
      this.car(84, L.yW, '#2a6ad8');
      if (proibida) this.truck(128, L.yW - 1, '#e0a020', 'l');
      this.arrow(50, L.yE + 4, 74, L.yW + 4, '#ffe040'); this.arrow(98, L.yW + 4, 110, L.yW + 4, '#ffe040');
      this.mark(90, L.yW - 8, proibida ? '!' : 'ok');
    }
    act_preferencia_direita() {
      const L = this.L;
      if (L.type === 'x') {
        this.car(L.xU, 62, '#2a6ad8', 'u', { parado: true }); this.car(100, L.yW, '#c03030', 'l');
        this.arrow(87, 60, 87, 48, '#ffe040'); this.arrow(98, L.yW + 4, 84, L.yW + 4, '#3cff6a');
        this.mark(96, L.yW - 8, 'ok'); this.mark(L.xU + 10, 64, '?');
      } else if (L.type === 'r') {
        this.car(73, 17, '#c03030', 'l'); this.car(L.xU, 66, '#2a6ad8', 'u', { parado: true });
        this.arrow(72, 21, 62, 26, '#3cff6a'); this.mark(76, 9, 'ok'); this.mark(L.xU + 10, 66, '?');
      } else {
        this.car(40, L.yE, '#2a6ad8', 'r', { parado: true }); this.car(100, L.yW, '#c03030', 'l'); this.mark(104, L.yW - 8, 'ok'); this.mark(44, L.yE - 8, '?');
      }
    }
    act_estacionado_irregular(s) {
      const L = this.L;
      if (s.tipo_via === 'calcada_garagem') {
        this.car(L.garageX + 4, 15, '#3a9a4a', 'd', { parado: true });
        this.car(L.garageX + 6, L.parkY, '#a8a8b0', 'r', { lights: false });
        this.mark(L.garageX + 10, L.parkY - 7, 'x');
        this.car(110, L.yE, '#2a6ad8');
      } else if (L.zebraX !== undefined) {
        this.car(L.zebraX - 2, L.yE, '#a8a8b0', 'r', { lights: false }); this.mark(L.zebraX + 4, L.yE - 7, 'x');
      } else {
        const y = L.shoulderY || L.yE; this.car(70, y, '#a8a8b0', 'r', { lights: false }); this.mark(75, y - 7, 'x');
      }
    }
    act_pedestre_faixa(s) {
      const L = this.L;
      let zx = L.zebraX, zw = L.zebraW;
      if (zx === undefined) { zx = 72; zw = 14; this.zebraH(zx, L.roadTop, L.roadBot + 1, zw); }
      const kid = s.tipo_via === 'area_escolar';
      const py = L.roadTop + Math.floor((L.roadBot - L.roadTop) / 2) - 3 + (Math.floor(this.frame / 6) % 2);
      this.person(zx + Math.floor(zw / 2) - 2, py, '#e04a4a', { kid });
      if (kid) this.person(zx + Math.floor(zw / 2) + 2, py + 6, '#3a7ae0', { kid: true });
      this.arrow(zx + zw + 1, py, zx + zw + 1, py + 8, '#ffe040', 0);
      this.car(zx - 20, L.yE, '#2a6ad8', 'r', { parado: true });
      this.car(zx + zw + 6, L.yW, '#c03030', 'l', { parado: true });
      this.mark(zx - 14, L.yE - 8, 'ok');
    }
    act_sinal_vermelho(s) {
      const L = this.L, st = s.semaforo || 'red', inf = !!s.infracao && st === 'red';
      const cruz = { red: 'green', green: 'red', yellow: 'red', off: 'off' }[st];
      const piscaOff = st === 'off' ? (Math.floor(this.frame / 4) % 2 ? 'yellow' : 'none') : null;
      if (L.type === 'x') {
        this.trafficLight(96, 60, piscaOff || st); this.trafficLight(61, 21, piscaOff || cruz);
        this.car(L.xU, st === 'green' ? 52 : 70, '#2a6ad8', 'u', st === 'green' ? {} : { parado: true });
        if (st === 'red') { this.car(28, L.yE, '#3a9a4a'); this.arrow(44, L.yE + 4, 60, L.yE + 4, '#3cff6a'); }
        else this.car(36, L.yE, '#3a9a4a', 'r', { parado: true });
        if (inf) { this.car(L.xU, 40, '#c03030', 'u'); this.mark(L.xU + 10, 40, '!'); }
      } else {
        const sx = L.zebraX !== undefined ? L.zebraX - 3 : 96;
        this.trafficLight(sx + 2, L.roadBot + 2 > H - 14 ? L.roadTop - 14 : L.roadBot + 2, piscaOff || st);
        this.r(sx, L.yE - 2, 1, 12, C.white);
        this.car(st === 'green' ? sx + 6 : sx - 16, L.yE, '#2a6ad8', 'r', st === 'green' ? {} : { parado: true });
        if (inf) { this.car(sx + 22, L.yE, '#c03030'); this.mark(sx + 27, L.yE - 8, '!'); }
      }
    }
    act_velocidade_alta(s) {
      const L = this.L, y = L.yE, x = 92;
      const wet = s.clima === 'chuva';
      for (let i = 0; i < 4; i++) {
        const len = 14 + ((i * 7 + this.frame * 3) % 12);
        this.r(x - len - 3, y + 1 + i * 2, len, 1, wet ? 'rgba(190,220,255,0.75)' : 'rgba(255,255,255,0.65)');
      }
      if (wet) { for (let i = 0; i < 14; i++) this.px(x - 2 - Math.floor(this.rng() * 8), y - 1 + Math.floor(this.rng() * 10), '#d8ecff'); this.mark(x + 4, y - 8, '!'); }
      this.car(x, y, '#c03030');
      this.radar(126, L.roadBot + 3 > H - 14 ? L.roadTop - 15 : L.roadBot + 3);
      this.car(30, L.yW, '#e0e0e0', 'l');
    }
    act_mecanica_motor() {
      const L = this.L, y = L.shoulderY || L.yE, x = 100;
      this.car(x, y, '#2a6ad8', 'r', { hazard: true, hood: true });
      for (let i = 0; i < 4; i++) {
        const t = (this.frame + i * 5) % 20;
        this.disc(x + 13 + Math.sin(t * 0.5 + i) * 1.5, y - 2 - t * 0.9, 1.5 + t * 0.12, `rgba(${200 - i * 15},${200 - i * 15},${200 - i * 15},${0.8 - t * 0.035})`);
      }
      this.person(x + 16, y + 1, '#f0a020', { parado: true });
      this.warnTri(x - 32, y + 3);
      this.arrow(x - 26, y + 9, x - 2, y + 9, '#ffffff', 1);
      this.car(30, L.yW, '#c03030', 'l');
    }
    act_primeiros_socorros() {
      const L = this.L, y = L.yE;
      this.car(60, y, '#c03030', 'r', { hazard: true });
      this.car(75, y - 3, '#2a6ad8', 'u', { lights: false });
      for (let i = 0; i < 16; i++) this.px(64 + Math.floor(this.rng() * 26), y - 6 + Math.floor(this.rng() * 18), i % 2 ? '#d8ecff' : '#888');
      const t = this.frame % 16; this.disc(78, y - 6 - t * 0.6, 1.5 + t * 0.1, `rgba(120,120,120,${0.7 - t * 0.04})`);
      this.person(92, y + 1, '#d04848', { lying: true });
      this.person(92, y - 6, '#30c060', { parado: true });
      this.r(104, y + 1, 6, 5, '#fff'); this.r(106, y + 2, 2, 3, '#e02020'); this.r(105, y + 3, 4, 1, '#e02020');
      this.warnTri(32, y + 3);
      this.r(112, y - 12, 15, 7, '#16161a'); this.text('192', 113, y - 11, '#ff4040'); this.emit(113, y - 11, '#ff4040');
    }

    act_transito_livre() { // trânsito andando de verdade (dá a volta na tela)
      const L = this.L, f = this.frame || 0, loop = (v, n = 200) => ((v % n) + n) % n - 20;
      const m = { anim: false };
      if (L.type === 'x') {
        this.car(loop(f * 2 + 30), L.yE, '#2a6ad8', 'r', m); this.car(L.xD, loop(f * 1.5, 130), '#e0a020', 'd', m);
        this.car(160 - loop(f * 1.8 + 60), L.yW, '#c03030', 'l', m); this.person(100 + Math.floor(f / 4) % 20, 64, '#3a9a4a'); return;
      }
      if (L.type === 'r') {
        const a = f * 0.05; this.car(Math.round(80 + Math.cos(a) * 19) - 7, Math.round(45 - Math.sin(a) * 19) - 4, '#c03030', Math.sin(a) > 0 ? 'l' : 'r', m);
        this.car(loop(f * 2), L.yE, '#2a6ad8', 'r', m); return;
      }
      this.car(loop(f * 2 + 40), L.yE, '#2a6ad8', 'r', m); this.car(160 - loop(f * 1.6 + 110), L.yW, '#c03030', 'l', m);
      if (L.yE2) this.truck(loop(f * 1.2 + 90, 220), L.yE2 - 1, '#3a9a4a');
    }

    /* ---------- placas ---------- */
    sign(id, val) {
      if (!id) return;
      if (typeof PlacasCTB !== 'undefined' && PlacasCTB.info(id)) { // placa real (biblioteca PlacasCTB)
        const x = 138, y = 1, S = 20;
        this.r(x + 10, y + S, 2, 9, 'rgba(0,0,0,0.3)'); this.r(x + 9, y + S - 1, 2, 9, '#7a7a7a');
        if (!this._signCache) this._signCache = {};
        const key = id + '|' + (val || '');
        if (!this._signCache[key]) { const c = document.createElement('canvas'); PlacasCTB.render(c, id, { res: S, pixel: true, valor: val }); this._signCache[key] = c; }
        this.ctx.drawImage(this._signCache[key], x, y);
        return;
      }
      const S = 18, x = 139, y = 2, cx = x + 9, cy = y + 9;
      this.r(x + 9, y + S, 2, 10, 'rgba(0,0,0,0.3)'); this.r(x + 8, y + S - 1, 2, 10, '#7a7a7a');
      const reg = (fill = '#fff') => { this.disc(cx, cy, 9, C.red); this.disc(cx, cy, 7, fill); };
      const slash = () => { this.line(x + 4, y + 4, x + 13, y + 13, C.red); this.line(x + 5, y + 4, x + 14, y + 13, C.red); };
      const up = String(id).toUpperCase();
      switch (up) {
        case 'R-1': this.octagon(x, y, S, '#fff'); this.octagon(x + 1, y + 1, S - 2, C.red); this.text('PARE', x + 2, y + 7, '#fff'); break;
        case 'R-2': this.invTri(x, y, S, 16, C.red); this.invTri(x + 4, y + 2, 10, 9, '#fff'); break;
        case 'R-3': this.disc(cx, cy, 9, C.red); this.r(x + 3, y + 8, 12, 3, '#fff'); break;
        case 'R-4A': reg(); this.line(cx + 1, y + 14, cx + 1, y + 7, C.black); this.line(cx + 1, y + 7, x + 5, y + 7, C.black); this.line(x + 5, y + 7, x + 7, y + 5, C.black); this.line(x + 5, y + 7, x + 7, y + 9, C.black); slash(); break;
        case 'R-6A': reg(C.blue); slash(); break;
        case 'R-6B': reg(); this.text('E', cx - 1, y + 7, C.black); break;
        case 'R-6C': reg(C.blue); slash(); this.line(x + 13, y + 4, x + 4, y + 13, C.red); this.line(x + 14, y + 4, x + 5, y + 13, C.red); break;
        case 'R-7': reg(); this.r(x + 5, y + 6, 3, 6, C.red); this.r(x + 10, y + 6, 3, 6, C.black); this.px(x + 6, y + 7, '#fff'); this.px(x + 11, y + 7, '#fff'); break;
        case 'R-19': { reg(); const t = String(val || 80); this.text(t, Math.round(cx - (t.length * 4 - 1) / 2), y + 7, C.black); break; }
        case 'R-33': this.disc(cx, cy, 9, C.blue);
          for (let yy = y; yy < y + S; yy++) for (let xx = x; xx < x + S; xx++) { const d = Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy); const a = Math.atan2(yy - cy, xx - cx); if (Math.abs(d - 5) < 0.8 && ((a + 4) * 3 / Math.PI) % 2 > 0.45) this.px(xx, yy, '#fff'); }
          break;
        default:
          if (up.startsWith('A-')) {
            this.diamond(cx, cy, 9, C.black); this.diamond(cx, cy, 8, C.yellow);
            if (up === 'A-14') { this.r(cx - 1, cy - 4, 3, 9, C.black); this.px(cx, cy - 3, '#ff3020'); this.px(cx, cy, '#ffc020'); this.px(cx, cy + 3, '#30d050'); }
            else if (up === 'A-18') { this.r(cx - 5, cy + 2, 11, 1, C.black); this.r(cx - 2, cy, 5, 2, C.black); this.r(cx - 1, cy - 1, 3, 1, C.black); }
            else if (up === 'A-28') { this.r(cx - 3, cy - 5, 6, 4, C.black); this.line(cx - 3, cy + 4, cx - 1, cy, C.black); this.line(cx + 3, cy + 4, cx + 1, cy, C.black); }
            else if (up === 'A-32B') { this.sprite(['.k.', 'kkk', '.k.', 'k.k'], cx - 1, cy - 4, { k: C.black }); this.r(cx - 4, cy + 2, 2, 1, C.black); this.r(cx - 1, cy + 2, 2, 1, C.black); this.r(cx + 2, cy + 2, 2, 1, C.black); }
            else if (up === 'A-33B') { this.sprite(['.k...k.', 'kkk.kkk', '.k...k.', 'k.k.k.k'], cx - 3, cy - 3, { k: C.black }); }
            else this.text(up.slice(2), cx - 3, cy - 2, C.black);
          } else {
            const w = Math.max(S, up.length * 4 + 3); this.r(x + S - w, y + 4, w, 9, C.black); this.r(x + S - w + 1, y + 5, w - 2, 7, '#fff'); this.text(up, x + S - w + 2, y + 6, C.black);
          }
      }
    }

    /* ---------- clima ---------- */
    weather(clima) {
      if (clima === 'sol' || !clima) return;
      const ctx = this.ctx, img = ctx.getImageData(0, 0, W, H), d = img.data;
      if (clima === 'noite') {
        const Lm = new Float32Array(W * H);
        const add = (x, y, v) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) Lm[y * W + x] = Math.min(1.4, Lm[y * W + x] + v); };
        for (const c of this.cones) {
          const px = -c.dy, py = c.dx;
          for (let t = 1; t < 30; t++) { const half = t * 0.4 + 1; for (let s = -half; s <= half; s++) add(c.x + c.dx * t + px * s, c.y + c.dy * t + py * s, 0.55 * (1 - t / 30) * (1 - Math.abs(s) / (half + 1) * 0.6)); }
        }
        for (const p of this.points) for (let y = -p.r; y <= p.r; y++) for (let x = -p.r; x <= p.r; x++) { const q = Math.hypot(x, y) / p.r; if (q < 1) add(p.x + x, p.y + y, p.k * (1 - q) * (1 - q)); }
        for (let i = 0; i < W * H; i++) {
          const l = Lm[i], o = i * 4;
          d[o] = Math.min(255, d[o] * (0.22 + l * 1.05) + l * 30);
          d[o + 1] = Math.min(255, d[o + 1] * (0.26 + l * 0.95) + l * 22);
          d[o + 2] = Math.min(255, d[o + 2] * (0.42 + l * 0.7) + 12);
        }
        ctx.putImageData(img, 0, 0);
      } else if (clima === 'neblina') {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const o = (y * W + x) * 4;
          const f = 0.48 + 0.12 * Math.sin((x + this.frame * 0.6) * 0.09 + y * 0.25) + (((x + y) & 1) ? 0.05 : 0) + (x / W) * 0.12;
          d[o] += (198 - d[o]) * f; d[o + 1] += (204 - d[o + 1]) * f; d[o + 2] += (210 - d[o + 2]) * f;
        }
        ctx.putImageData(img, 0, 0);
      } else if (clima === 'chuva') {
        for (let i = 0; i < W * H * 4; i += 4) { d[i] *= 0.7; d[i + 1] *= 0.75; d[i + 2] = Math.min(255, d[i + 2] * 0.85 + 14); }
        ctx.putImageData(img, 0, 0);
        const rr = mulberry32(99);
        for (let i = 0; i < 110; i++) {
          const x = Math.floor((rr() * W + this.frame * 2) % W), y = Math.floor((rr() * H + this.frame * 6) % H);
          this.line(x, y, x - 1, y + 3, 'rgba(170,200,235,0.8)');
        }
        for (let i = 0; i < 18; i++) { const x = Math.floor(rr() * W), y = Math.floor(rr() * H); if ((this.frame + i) % 4 === 0) { this.px(x - 1, y, '#cfe3f5'); this.px(x + 1, y, '#cfe3f5'); } }
      }
      for (const [x, y, c] of this.emissive) this.px(x, y, c);
    }

    /* ---------- painéis de tema (perguntas sem situação de rua) ---------- */
    spriteX(rows, x, y, map, sc) { rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = map[row[i]]; if (c) this.r(x + i * sc, y + j * sc, sc, sc, c); } }); }
    noSign(cx, cy, rad) { // círculo vermelho com barra (proibição)
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = Math.hypot(x, y); if (d <= rad && d > rad - 3) this.px(cx + x, cy + y, '#e02a20'); }
      for (let t = -rad + 2; t <= rad - 2; t++) { const k = Math.round(t * 0.707); this.r(cx + k - 1, cy + k - 1, 3, 3, '#e02a20'); }
    }
    renderTema(tema, cena = {}) {
      if (this['tema_' + tema]) return this['tema_' + tema](cena);
      const BG = { documento: '#2a5c9a', multa: '#7a2a2a', socorro: '#2a6a4a', ambiente: '#3a7a3a', alcool: '#5a3a6a', celular: '#3a3a6a', sono: '#1a1f3a', veiculo: '#4a4a5a', geral: '#3a5a7a' };
      const bg = BG[tema] || BG.geral;
      this.r(0, 0, W, H, bg); this.noise(0, 0, W, 66, [shade(bg, 0.08), shade(bg, -0.08)], 160);
      this.r(0, 66, W, 24, C.asphalt); this.noise(0, 66, W, 24, [C.asphalt2, C.asphalt3], 80); this.dashH(77, 0, W, C.yellow, 6, 6); this.r(0, 65, W, 1, C.curb);
      const cx = 80, f = this.frame || 0;
      if (!['ambiente', 'sono', 'moto', 'ciclista', 'trem', 'geral'].includes(tema)) { // trânsito passando ao fundo
        this.car(((f * 3) % 200) - 20, 68, ['#2a6ad8', '#c03030', '#e0a020', '#3a9a4a'][Math.floor(f / 67) % 4], 'r', { lights: false });
        this.car(160 - ((f * 2 + 90) % 200), 79, '#a8a8b0', 'l', { lights: false });
      }
      const bob = Math.round(Math.sin(f * 0.3) * 1.6);
      this.ctx.save(); this.ctx.translate(0, bob);
      if (tema === 'documento') {
        this.r(cx - 34 + 2, 14 + 2, 68, 42, 'rgba(0,0,0,.35)'); this.r(cx - 34, 14, 68, 42, '#2e7d4f'); this.r(cx - 32, 16, 64, 38, '#e8efe4');
        this.r(cx - 32, 16, 64, 7, '#2e7d4f'); this.text('CNH', cx - 6, 17, '#fff');
        this.r(cx - 28, 27, 16, 20, '#c9d4e0'); this.disc(cx - 20, 34, 4.5, C.skin); this.r(cx - 25, 29, 10, 3, C.hair); this.r(cx - 27, 40, 14, 7, '#2a5ac8');
        for (const [y, w] of [[29, 34], [34, 26], [39, 30], [44, 20]]) this.r(cx - 8, y, w, 2, '#5a6a70');
        this.r(cx - 32, 50, 64, 2, C.yellow);
      } else if (tema === 'multa') {
        this.r(cx - 20 + 2, 8 + 2, 40, 52, 'rgba(0,0,0,.35)'); this.r(cx - 20, 8, 40, 52, '#f4f1e6');
        for (let x = cx - 20; x < cx + 20; x += 4) this.r(x, 8, 2, 2, bg);
        this.text('MULTA', cx - 10, 13, '#c01e1e');
        for (const [y, w] of [[21, 30], [26, 22], [31, 28], [36, 18]]) this.r(cx - 15, y, w, 2, '#7a7a80');
        this.r(cx - 4, 41, 18, 14, '#c01e1e'); this.r(cx - 2, 43, 14, 10, '#f4f1e6'); this.text('-7', cx, 46, '#c01e1e');
        this.r(cx + 22, 30, 4, 22, '#7a4a26'); this.r(cx + 19, 24, 10, 8, '#5a3418'); // carimbo
      } else if (tema === 'socorro') {
        this.r(cx - 26 + 2, 20 + 2, 52, 38, 'rgba(0,0,0,.35)'); this.r(cx - 10, 14, 20, 8, '#16161a'); this.r(cx - 7, 17, 14, 5, bg);
        this.r(cx - 26, 20, 52, 38, '#f4f4ee'); this.r(cx - 26, 54, 52, 4, '#c8c8c0');
        this.r(cx - 5, 26, 10, 26, '#e0241e'); this.r(cx - 13, 34, 26, 10, '#e0241e');
        this.text('192', cx + 30, 10, '#fff'); this.text('193', cx + 30, 18, '#ffd040');
      } else if (tema === 'ambiente') {
        this.r(cx - 3, 38, 6, 28, '#6a4020'); this.disc(cx, 28, 18, '#2a7a2c'); this.disc(cx - 8, 22, 10, '#3a9a3c'); this.disc(cx + 9, 30, 9, '#349034'); this.px(cx - 10, 18, '#7ad070'); this.px(cx - 9, 19, '#7ad070');
        this.disc(cx + 40, 16, 7, '#ffd040'); // sol
        for (let i = 0; i < 3; i++) { const t = (f * 0.6 + i * 8) % 24; this.disc(cx - 44 + i * 6 + t * 0.3, 44 - i * 7 - t * 0.4, 3 + i + t * 0.08, `rgba(180,180,180,${Math.max(0, 0.5 - i * 0.12 - t * 0.012)})`); }
        this.ctx.restore(); this.car(((f * 2) % 200) - 20, 68, '#c03030', 'r', { lights: false }); this.ctx.save(); this.ctx.translate(0, bob);
      } else if (tema === 'alcool') {
        this.spriteX(['..gg..', '..gg..', '..gg..', '.gggg.', 'gggggg', 'gwwwwg', 'gwrrwg', 'gwwwwg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'], cx - 33, 12, { g: '#2a8a4a', w: '#f4f4ee', r: '#c01e1e' }, 4);
        this.spriteX(['..yyyy..', '.y....y.', '.y....y.', '..yyyy..', '...yy...', '...yyy..', '...yy...', '...yyy..'], cx + 12, 18, { y: '#d8d8e0' }, 4); // chave do carro
        this.noSign(cx - 21, 36, 26); this.noSign(cx + 28, 34, 22);
      } else if (tema === 'celular') {
        this.r(cx - 12 + 2, 6 + 2, 24, 44, 'rgba(0,0,0,.35)'); this.r(cx - 12, 6, 24, 44, '#16161a'); this.r(cx - 10, 10, 20, 32, '#7ac8f0');
        this.r(cx - 7, 14, 14, 5, '#fff'); this.r(cx - 7, 22, 10, 5, '#fff'); this.r(cx - 7, 30, 13, 5, '#5ae07a'); this.r(cx - 3, 44, 6, 3, '#5a5a60');
        this.noSign(cx, 28, 27);
      } else if (tema === 'sono') {
        this.disc(cx - 18, 30, 16, '#f4e08a'); this.disc(cx - 10, 25, 14, bg);
        const zf = (f % 24) / 24; this.text('Z', cx + 6 + zf * 4, 34 - zf * 6, '#fff'); this.text('Z', cx + 14 + zf * 4, 24 - zf * 6, '#cfd8ff'); this.text('Z', cx + 22 + zf * 4, 14 - zf * 6, '#9aa8e0');
        for (let i = 0; i < 18; i++) { const x = Math.floor(this.rng() * W), y = Math.floor(this.rng() * 60); if ((i + Math.floor(f / 4)) % 5) this.px(x, y, '#e8e8ff'); }
        this.ctx.restore(); this.car(((f * 1.5) % 200) - 20, 68, '#2a6ad8', 'r'); this.ctx.save(); this.ctx.translate(0, bob);
      } else if (tema === 'veiculo') {
        this.r(cx - 35 + 3, 14 + 3, 70, 40, 'rgba(0,0,0,.35)');
        this.spriteX(CAR, cx - 35, 14, { o: '#7a1818', b: '#c03030', l: '#e06060', w: '#9fd3e8', k: '#141414', h: '#fff6a0', t: '#ff4040' }, 5);
        this.r(cx + 30, 46, 4, 18, '#9a9aa8'); this.r(cx + 27, 42, 10, 6, '#9a9aa8'); this.r(cx + 30, 42, 4, 3, bg); // chave inglesa
      } else if (tema === 'moto') {
        this.ctx.restore(); // a moto anda na estrada
        const mx = ((f * 2.2) % 210) - 30, my = 72;
        for (const wx of [mx + 4, mx + 30]) { this.disc(wx, my + 6, 7, '#16161a'); this.disc(wx, my + 6, 3, '#9a9aa8'); }
        this.r(mx + 6, my - 4, 22, 6, '#c03030'); this.r(mx + 10, my - 8, 10, 4, '#16161a'); this.r(mx + 26, my - 10, 2, 8, '#9a9aa8'); this.r(mx + 24, my - 11, 6, 2, '#16161a');
        this.r(mx + 12, my - 20, 7, 12, '#2a5ac8'); this.disc(mx + 16, my - 24, 4.5, '#f2c230'); this.r(mx + 16, my - 26, 5, 3, '#7ac8f0'); // piloto de capacete
        this.r(mx + 18, my - 16, 8, 3, '#2a5ac8'); this.r(mx + 10, my - 9, 4, 6, '#2a3a6a');
        this.r(mx - 2, my - 2, 3, 2, '#fff6a0');
        this.ctx.save();
      } else if (tema === 'ciclista') {
        this.ctx.restore();
        const bx = ((f * 1.2) % 200) - 30, by = 74, pedal = Math.floor(f / 3) % 2;
        this.r(0, 66, W, 14, '#a83a30'); this.noise(0, 66, W, 14, ['#b8463a', '#983228'], 40); this.r(0, 80, W, 1, C.white); // ciclofaixa vermelha
        
        for (const wx of [bx + 4, bx + 26]) { this.disc(wx, by + 4, 7, '#16161a'); this.disc(wx, by + 4, 5.5, bg); }
        this.line(bx + 4, by + 4, bx + 14, by + 4, '#e02a20'); this.line(bx + 14, by + 4, bx + 22, by - 4, '#e02a20'); this.line(bx + 10, by - 4, bx + 22, by - 4, '#e02a20'); this.line(bx + 10, by - 4, bx + 4, by + 4, '#e02a20'); this.line(bx + 22, by - 4, bx + 26, by + 4, '#e02a20');
        this.r(bx + 9, by - 22, 6, 14, '#3a9a4a'); this.disc(bx + 12, by - 26, 4, C.skin); this.r(bx + 10, by - 31, 6, 3, '#f2c230');
        this.line(bx + 14, by - 18, bx + 21, by - 8, C.skin); this.line(bx + 11, by - 8, bx + 14 + (pedal ? 2 : -2), by + 3, '#2a3a6a');
        this.car(150 - ((f * 1.6) % 220), 82, '#2a6ad8', 'l', { lights: false });
        this.ctx.save();
      } else if (tema === 'trem') {
        this.ctx.restore();
        this.r(0, 0, W, 66, '#4a8a3a'); this.noise(0, 0, W, 66, ['#3e7a32', '#56983f'], 140);
        for (let x = 0; x < W; x += 6) this.r(x, 24, 3, 18, '#6a4a2a');
        this.r(0, 27, W, 2, '#9a9aa8'); this.r(0, 38, W, 2, '#9a9aa8');
        const tx = W - ((f * 3) % 320); // trem passando
        this.r(tx, 18, 46, 20, '#c8302a'); this.r(tx + 4, 21, 8, 7, '#9fd3e8'); this.r(tx + 48, 20, 60, 18, '#2a5ac8'); this.r(tx + 110, 20, 60, 18, '#2a5ac8');
        for (let k = 0; k < 7; k++) this.r(tx + 54 + k * 16, 24, 8, 5, '#9fd3e8');
        const fechada = tx < W + 10 && tx > -170;
        this.r(cx + 30, 42, 3, 22, '#ecece2');
        if (fechada) { for (let x = 0; x < 34; x += 6) this.r(cx + 30 - x - 4, 44, 4, 3, x % 12 ? '#ecece2' : '#e02a20'); this.trafficLight(cx + 40, 44, Math.floor(f / 3) % 2 ? 'red' : ''); }
        else this.r(cx + 31, 14, 3, 30, '#ecece2');
        this.car(cx - 50, 68, '#2a6ad8', 'r', { parado: true });
        this.ctx.save();
      } else { // geral: cidade tranquila (convivência no trânsito)
        this.ctx.restore();
        this.r(0, 0, W, 56, '#7ab0d8');
        const predios = [[0, 22, 26, '#6a7080'], [24, 12, 22, '#8a7a6a'], [44, 26, 18, '#5a6a7a'], [60, 8, 26, '#7a6a80'], [84, 20, 24, '#6a8070'], [106, 14, 20, '#8a7060'], [124, 24, 18, '#5a6a80'], [140, 10, 20, '#7a7a70']];
        for (const [x, y, w, cor] of predios) { this.r(x, y, w, 56 - y, cor); for (let yy = y + 4; yy < 50; yy += 6) for (let xx = x + 3; xx < x + w - 3; xx += 5) this.r(xx, yy, 2, 3, (xx + yy + Math.floor(f / 20)) % 7 ? '#cfe6f5' : '#ffe9a0'); }
        this.r(0, 56, W, 8, C.side); this.noise(0, 56, W, 8, [C.side2], 30); this.r(0, 64, W, 1, C.curb);
        this.person(((f * 0.7) % 190) - 10, 53, '#3a9a4a'); this.person(150 - ((f * 0.5 + 60) % 190), 53, '#d04848');
        const hb = Math.round(Math.sin(f * 0.3) * 1.5); this.sprite(['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'], 76, 30 + hb, { r: '#ff5a6a' });
        this.car(((f * 1.8) % 200) - 20, 67, '#2a6ad8', 'r', { anim: false }); this.car(160 - ((f * 1.5 + 70) % 200), 79, '#e0a020', 'l', { anim: false });
        this.ctx.save();
      }
      this.ctx.restore();
    }


    /* ---------- temas com cena própria ---------- */
    placaImg(code, x, y, size) {
      if (typeof PlacasCTB === 'undefined') return;
      this._pc = this._pc || {}; const k = code + size;
      if (!this._pc[k]) { const c = document.createElement('canvas'); PlacasCTB.render(c, code, { res: size, pixel: true }); this._pc[k] = c; }
      this.ctx.drawImage(this._pc[k], x, y);
    }
    fundoRua(bg = '#3a5a7a') {
      this.r(0, 0, W, H, bg); this.noise(0, 0, W, 60, [shade(bg, 0.07), shade(bg, -0.07)], 140);
      this.r(0, 60, W, 30, C.asphalt); this.noise(0, 60, W, 30, [C.asphalt2, C.asphalt3], 90); this.r(0, 59, W, 1, C.curb); this.dashH(74, 0, W, C.yellow, 6, 6);
    }
    tema_placas(c) {
      this.fundoRua('#2f4f6f');
      const ex = (c.exemplos && c.exemplos.length ? c.exemplos : ['R-1', 'R-2', 'R-19']).slice(0, 3), n = ex.length, sz = n === 1 ? 44 : 32, gap = n === 1 ? 0 : 14;
      const total = n * sz + (n - 1) * gap; let x = Math.round((W - total) / 2);
      const f = this.frame || 0;
      ex.forEach((code, i) => {
        const bob = Math.round(Math.sin(f * 0.3 + i * 1.3) * 1.2);
        this.r(x + sz / 2 - 1, 8 + sz + bob, 2, 58 - (8 + sz), '#7a7a80');
        this.placaImg(code, x, 6 + bob, sz); x += sz + gap;
      });
      this.car(((f * 2) % 200) - 20, 63, '#2a6ad8', 'r', { anim: false }); this.car(160 - ((f * 1.6 + 80) % 200), 77, '#c03030', 'l', { anim: false });
    }
    tema_indicacao(c) {
      const cor = c.cor || 'verde', f = this.frame || 0;
      const BG = { verde: '#1f7a3a', azul: '#1d5fd1', marrom: '#7a4a26', branca: '#f4f4ee' }[cor] || '#1f7a3a', TX = cor === 'branca' ? '#16161a' : '#ffffff';
      this.fundoRua('#4a7aa8');
      this.r(24, 34, 2, 26, '#7a7a80'); this.r(134, 34, 2, 26, '#7a7a80');
      this.r(16 + 2, 4 + 2, 128, 40, 'rgba(0,0,0,.35)'); this.r(16, 4, 128, 40, BG); this.r(18, 6, 124, 36, TX); this.r(19, 7, 122, 34, BG);
      if (cor === 'verde') {
        this.text('CENTRO', 26, 11, TX); this.text('12', 122, 11, TX); this.text('AEROPORTO', 26, 21, TX); this.text('30', 122, 21, TX); this.text('SAIDA 500M', 26, 31, TX);
        this.arrow(108, 34, 116, 26, TX, 0); this.line(108, 35, 112, 31, TX);
      } else if (cor === 'azul') {
        ['SAU-10', 'SAU-12', 'SAU-09', 'SAU-13'].forEach((k, i) => this.placaImg(k, 26 + i * 28, 10, 24));
      } else if (cor === 'marrom') {
        this.placaImg('TNA-05', 24, 9, 30); this.text('CACHOEIRA', 60, 14, TX); this.text('2 KM', 60, 24, TX); this.arrow(118, 26, 132, 26, TX, 0);
      } else {
        this.text('RUA DAS FLORES', 32, 16, TX); this.text('USE O CINTO', 38, 27, '#c01e1e');
      }
      this.car(((f * 2) % 200) - 20, 63, '#2a6ad8', 'r', { anim: false });
    }
    tema_sinalizacao(c) {
      const tipo = c.tipo || 'geral', f = this.frame || 0;
      this.grassBg(); this.r(0, 10, W, 70, C.asphalt); this.noise(0, 10, W, 70, [C.asphalt2, C.asphalt3], 200);
      const bordo = tipo === 'bordo' ? C.yellow : C.white;
      this.r(0, 12, W, 2, bordo); this.r(0, 76, W, 2, bordo);
      if (tipo === 'dupla') { this.r(0, 42, W, 2, C.yellow); this.r(0, 46, W, 2, C.yellow); }
      else if (tipo === 'mista') { this.r(0, 42, W, 2, C.yellow); this.dashH(46, 0, W, C.yellow, 8, 6); this.dashH(47, 0, W, C.yellow, 8, 6); }
      else if (tipo === 'tracejada') { this.dashH(44, 0, W, C.yellow, 8, 6); this.dashH(45, 0, W, C.yellow, 8, 6); this.dashH(28, 0, W, C.white, 8, 6); this.dashH(61, 0, W, C.white, 8, 6); }
      else if (tipo === 'zebrada') {
        this.r(0, 44, 40, 2, C.yellow); this.r(120, 44, 40, 2, C.yellow);
        this.r(40, 36, 80, 1, C.yellow); this.r(40, 53, 80, 1, C.yellow); this.line(40, 36, 30, 44, C.yellow); this.line(40, 53, 30, 46, C.yellow); this.line(120, 36, 130, 44, C.yellow); this.line(120, 53, 130, 46, C.yellow);
        for (let x = 44; x < 118; x += 7) this.line(x, 52, x + 8, 37, C.yellow);
      } else if (tipo === 'canalizacao') {
        this.dashH(44, 0, 60, C.white, 8, 6); this.line(60, 44, 150, 26, C.white); this.line(60, 45, 150, 62, C.white);
        for (let k = 0; k < 7; k++) { const x = 72 + k * 11; this.line(x, 44, x + 6, 40 - k * 1.6, C.white); this.line(x, 45, x + 6, 49 + k * 1.6, C.white); }
      } else if (tipo === 'setas') {
        this.dashH(44, 0, W, C.white, 8, 6);
        const seta = (x, y, esq) => { this.r(x, y, 14, 3, C.white); this.r(x + 14, y - 2, 2, 7, C.white); this.r(x + 16, y - 1, 2, 5, C.white); this.r(x + 18, y, 2, 3, C.white); if (esq) { this.r(x + 6, y - 8, 3, 8, C.white); this.r(x + 5, y - 10, 5, 2, C.white); } };
        seta(30, 28, false); seta(90, 28, true); seta(30, 60, false); seta(90, 60, false);
      } else { // geral: faixas + bordo + zebra de pedestres
        this.dashH(44, 0, W, C.yellow, 8, 6); this.dashH(28, 0, W, C.white, 8, 6); this.dashH(61, 0, W, C.white, 8, 6);
        for (let y = 15; y < 76; y += 5) this.r(100, y, 14, 3, C.white);
      }
      this.car(((f * 2) % 200) - 20, 63, '#2a6ad8', 'r', { anim: false });
      if (tipo !== 'zebrada' && tipo !== 'canalizacao') this.car(160 - ((f * 1.6 + 60) % 200), 18, '#c03030', 'l', { anim: false });
    }
    cone(x, y) { this.r(x - 1, y, 3, 2, '#f07a10'); this.r(x - 2, y + 2, 5, 2, '#f4f4ee'); this.r(x - 3, y + 4, 7, 2, '#f07a10'); this.r(x - 4, y + 6, 9, 1, '#c05a08'); }
    tema_obras() {
      const f = this.frame || 0; this.fundoRua('#8a6a3a');
      this.r(0, 66, 70, 24, '#5a4a3a'); this.noise(0, 66, 70, 24, ['#6a5a48', '#4a3a2a'], 60); // trecho interditado
      for (let x = 6; x < 76; x += 12) this.cone(x, 60);
      for (let x = 0; x < 64; x += 8) this.r(x, 52, 8, 3, (x / 8) % 2 ? '#f4f4ee' : '#f07a10'); this.r(4, 55, 2, 6, '#ccc'); this.r(56, 55, 2, 6, '#ccc');
      this.placaImg('A-24', 96, 4, 34); this.r(112, 38, 2, 22, '#7a7a80');
      const pa = Math.floor(f / 4) % 2; this.person(30, 40 + pa, '#f07a10'); this.line(34, 44, 40 + pa * 2, 52, '#9a9aa8');
      this.car(((f * 1.2) % 200) - 20, 77, '#2a6ad8', 'r', { anim: false });
    }
    onibusTop(x, y, cor = '#f2c230') {
      this.r(x + 1, y + 1, 34, 12, 'rgba(0,0,0,.3)'); this.r(x, y, 34, 12, shade(cor, -0.35)); this.r(x + 1, y + 1, 32, 10, cor);
      for (let k = 4; k < 28; k += 6) this.r(x + k, y + 2, 4, 8, '#9fd3e8'); this.r(x + 30, y + 2, 2, 8, '#9fd3e8'); this.px(x + 33, y + 2, '#fff6a0'); this.px(x + 33, y + 9, '#fff6a0');
    }
    tema_onibus() {
      const f = this.frame || 0; this.grassBg();
      this.r(0, 8, W, 2, C.curb); this.r(0, 10, W, 70, C.asphalt); this.noise(0, 10, W, 70, [C.asphalt2, C.asphalt3], 160); this.r(0, 80, W, 10, C.side);
      this.r(0, 60, W, 18, '#8a2a24'); this.text('ONIBUS', 60, 67, '#f4f4ee'); this.r(0, 59, W, 1, C.white);
      this.dashH(36, 0, W, C.white, 8, 6);
      this.r(120, 80, 22, 8, '#5a6a7a'); this.r(121, 80, 20, 2, '#9fd3e8'); this.person(126, 78, '#3a9a4a', { parado: true }); this.person(134, 78, '#d04848', { parado: true });
      this.onibusTop(((f * 1.5) % 220) - 40, 63);
      this.car(160 - ((f * 1.8) % 200), 16, '#c03030', 'l', { anim: false }); this.car(((f * 1.3 + 90) % 200) - 20, 42, '#2a6ad8', 'r', { anim: false });
    }
    tema_emergencia() {
      const f = this.frame || 0; this.grassBg(); this.r(0, 20, W, 50, C.asphalt); this.noise(0, 20, W, 50, [C.asphalt2], 100);
      this.r(0, 20, W, 1, C.white); this.r(0, 69, W, 1, C.white); this.dashH(44, 0, W, C.white, 8, 6);
      this.car(50, 58, '#3a9a4a', 'r', { parado: true }); this.car(100, 58, '#a8a8b0', 'r', { parado: true }); // cederam passagem à direita
      const x = ((f * 2.5) % 220) - 40, y = 34;
      this.r(x + 1, y + 1, 26, 11, 'rgba(0,0,0,.3)'); this.r(x, y, 26, 11, '#e8e8e8'); this.r(x, y + 4, 26, 3, '#e02a20'); this.r(x + 20, y + 1, 4, 9, '#9fd3e8');
      const on = Math.floor(f / 2) % 2; this.r(x + 12, y + 1, 3, 3, on ? '#ff2020' : '#3060ff'); this.r(x + 12, y + 7, 3, 3, on ? '#3060ff' : '#ff2020');
      this.emit(x + 13, y + 2, on ? '#ff2020' : '#3060ff');
      for (let i = 1; i <= 2; i++) { const r = ((f % 8) + i * 4); this.r(x + 13 - r, y - 2 - i * 2, 1, 1, '#ff8080'); this.r(x + 13 + r, y - 2 - i * 2, 1, 1, '#8080ff'); }
    }
    tema_agente() {
      const f = this.frame || 0; this.via_cruzamento();
      const ax = 78, ay = 38, braco = Math.floor(f / 6) % 2;
      this.disc(ax + 2, ay + 10, 5, 'rgba(0,0,0,.25)');
      this.sprite(['.kk.', '.ss.', 'yyyy', 'yyyy', '.pp.', '.p.p'], ax, ay, { k: '#e8e8e8', s: C.skin, y: '#d8f020', p: '#2a3a6a' });
      if (braco) { this.r(ax - 3, ay - 2, 1, 5, C.skin); this.r(ax + 4, ay + 2, 3, 1, C.skin); } else { this.r(ax - 3, ay + 2, 3, 1, C.skin); this.r(ax + 4, ay + 2, 3, 1, C.skin); }
      this.car(this.L.xU, 62, '#2a6ad8', 'u', { parado: true }); this.car(100, this.L.yW, '#c03030', 'l', { parado: true });
      this.car(((f * 1.5) % 120) - 20, this.L.yE, '#3a9a4a', 'r', { anim: false });
    }
    tema_motorista() {
      const f = this.frame || 0;
      this.r(0, 0, W, 50, '#6aa8d8'); this.r(0, 30, W, 20, '#4a8a3a'); // vista pelo para-brisa
      this.r(50, 30, 60, 20, C.asphalt); for (let k = 0; k < 4; k++) { const y = 30 + ((f * 0.8 + k * 6) % 20); this.r(79, y, 2, 3, C.yellow); }
      this.car(70, 32, '#c03030', 'u', { parado: true });
      this.r(0, 0, W, 6, '#2a2a30'); this.r(0, 0, 10, 60, '#2a2a30'); this.r(150, 0, 10, 60, '#2a2a30');
      this.r(64, 6, 32, 9, '#16161a'); this.r(66, 8, 28, 5, '#8ab8d8'); this.r(79, 3, 2, 4, '#16161a'); // retrovisor interno
      this.r(0, 26, 16, 12, '#16161a'); this.r(2, 28, 12, 8, '#8ab8d8'); this.r(144, 26, 16, 12, '#16161a'); this.r(146, 28, 12, 8, '#8ab8d8'); // espelhos
      this.r(0, 50, W, 40, '#3a3a42'); this.r(0, 50, W, 3, '#4a4a54');
      for (let a = 0; a < 6.283; a += 0.05) { const x = Math.round(80 + Math.cos(a) * 22), y = Math.round(76 + Math.sin(a) * 16); this.r(x - 1, y - 1, 3, 3, '#16161a'); }
      this.r(78, 76, 4, 14, '#16161a'); this.r(64, 74, 32, 4, '#16161a'); this.disc(80, 76, 4, '#2a2a30');
      this.disc(52, 60, 4, '#16161a'); this.disc(108, 60, 4, '#16161a'); this.px(52, 58, '#ff4040'); this.px(108, 58, '#3cff6a');
    }
    tema_buzina() {
      const f = this.frame || 0; this.fundoRua('#5a3a6a');
      this.placaImg('R-20', 112, 6, 34); this.r(128, 40, 2, 20, '#7a7a80');
      this.car(40, 63, '#2a6ad8', 'r', { parado: true });
      const t = f % 12; for (let i = 0; i < 3; i++) { const r = 4 + i * 5 + t * 0.6; for (let a = -0.8; a <= 0.8; a += 0.12) this.px(Math.round(56 + Math.cos(a) * r), Math.round(67 + Math.sin(a) * r * 0.8), `rgba(255,240,150,${0.9 - i * 0.25})`); }
    }
    tema_animais() {
      const f = this.frame || 0; this.r(0, 0, W, H, C.grass); this.noise(0, 0, W, H, [C.grass2, C.grass3], 300);
      this.r(0, 34, W, 32, C.asphalt); this.noise(0, 34, W, 32, [C.asphalt2], 80); this.r(0, 34, W, 1, C.white); this.r(0, 65, W, 1, C.white); this.dashH(50, 0, W, C.yellow, 6, 6);
      const cx = 70 + Math.round(Math.sin(f * 0.08) * 6), cy = 40 + ((f * 0.3) % 20);
      this.r(cx + 1, cy + 3, 20, 10, 'rgba(0,0,0,.25)');
      this.r(cx, cy + 2, 15, 7, '#8a5a3a'); this.r(cx + 3, cy + 3, 4, 3, '#f4f4ee'); this.r(cx + 9, cy + 5, 3, 2, '#f4f4ee'); // corpo
      this.r(cx + 15, cy, 5, 5, '#8a5a3a'); this.r(cx + 18, cy + 3, 3, 2, '#e8b0a0'); this.px(cx + 17, cy + 1, '#16161a'); this.px(cx + 15, cy - 1, '#ecece2'); this.px(cx + 19, cy - 1, '#ecece2'); // cabeça e chifres
      const pata = Math.floor(f / 4) % 2; this.r(cx + 1, cy + 9, 2, 3 + pata, '#5a3a22'); this.r(cx + 5, cy + 9, 2, 4 - pata, '#5a3a22'); this.r(cx + 10, cy + 9, 2, 3 + pata, '#5a3a22'); this.r(cx + 13, cy + 9, 2, 4 - pata, '#5a3a22');
      this.line(cx, cy + 3, cx - 3, cy + 7, '#5a3a22');
      this.car(30, 52, '#2a6ad8', 'r', { parado: true }); this.placaImg('A-35', 128, 2, 28); this.r(141, 30, 2, 6, '#7a7a80');
      this.tree(12, 14); this.tree(140, 78); this.tree(40, 80);
    }
    tema_placa_veiculo() {
      const f = this.frame || 0; this.fundoRua('#3a4a5a');
      this.r(30, 6, 100, 30, '#16161a'); this.r(31, 7, 98, 28, '#f4f4ee'); this.r(31, 7, 98, 7, '#1d4fb0'); this.text('BRASIL', 68, 8, '#fff');
      this.r(34, 8, 6, 4, '#2e8a4a'); this.r(120, 8, 6, 4, '#e8c020');
      const t = 'BRA2E19'; for (let i = 0; i < t.length; i++) { const g = FONT[t[i]]; for (let k = 0; k < 15; k++) if (g[k] === '1') this.r(40 + i * 12 + (k % 3) * 3, 17 + Math.floor(k / 3) * 3, 3, 3, '#16161a'); }
      // moto (só placa traseira) e carro
      const mx = 34 + Math.round(Math.sin(f * 0.2)); this.disc(mx, 54, 4, '#16161a'); this.r(mx - 3, 44, 6, 8, '#c03030'); this.r(mx - 3, 52, 6, 3, '#f4f4ee'); this.r(mx - 2, 52, 4, 1, '#1d4fb0');
      this.car(100, 63, '#2a6ad8', 'r', { anim: false });
    }

    /* ---------- API ---------- */
    render(scene, frame = this.frame) {
      this.frame = frame;
      this.rng = mulberry32(scene.seed || 1337);
      this.emissive = []; this.cones = []; this.points = []; this.L = {}; this.carros = [];
      if (scene.tema) {
        this.renderTema(scene.tema, scene);
        this.out.imageSmoothingEnabled = false;
        this.out.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.out.drawImage(this.buf, 0, 0, W * this.scale, H * this.scale);
        return this;
      }
      const via = this['via_' + scene.tipo_via] || this.via_rodovia_simples;
      via.call(this, scene);
      if (scene.clima === 'noite' && (this.L.type === 'h' || this.L.type === 'r')) { this.lamp(20, (this.L.roadTop || 30) - 7); this.lamp(100, (this.L.roadTop || 30) - 7); }
      const act = this['act_' + scene.acao_veiculos];
      if (act) act.call(this, scene);
      this.sign(scene.placa_id, scene.placa_valor);
      this.weather(scene.clima);
      this.out.imageSmoothingEnabled = false;
      this.out.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.out.drawImage(this.buf, 0, 0, W * this.scale, H * this.scale);
      return this;
    }
    play(scene, fps = 8) {
      this.stop(); this.animated = true; this.frame = 0;
      const tick = () => { const f = this.frame; this.render(scene, f); this.frame = f + 1; };
      tick(); this._timer = setInterval(tick, 1000 / fps);
      return this;
    }
    stop() { if (this._timer) clearInterval(this._timer); this._timer = null; this.animated = false; }

    static validate(scene) {
      const e = [];
      if (!scene || typeof scene !== 'object') return ['cena ausente'];
      if (!CATALOG.tipo_via.includes(scene.tipo_via)) e.push('tipo_via inválido: ' + scene.tipo_via);
      if (!CATALOG.clima.includes(scene.clima)) e.push('clima inválido: ' + scene.clima);
      if (!CATALOG.acao_veiculos.includes(scene.acao_veiculos)) e.push('acao_veiculos inválida: ' + scene.acao_veiculos);
      if (scene.placa_id && !CATALOG.placa_id[scene.placa_id] && !(typeof PlacasCTB !== 'undefined' && PlacasCTB.info(scene.placa_id))) e.push('placa_id sem desenho dedicado (renderiza genérica): ' + scene.placa_id);
      return e;
    }
    static toDataURL(scene, scale = 4) {
      const c = document.createElement('canvas');
      return new PixelSceneRenderer(c, { scale }).render(scene, 0), c.toDataURL('image/png');
    }
  }
  CATALOG.acao_veiculos.push('transito_livre', 'curva', 'distancia');
  /** Sprite do carro (14x8) em dataURL — usado na barra de progresso da UI. */
  PixelSceneRenderer.carSprite = function (color = '#2a6ad8', dir = 'r') {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const r = Object.create(PixelSceneRenderer.prototype);
    r.ctx = c.getContext('2d'); r.emissive = []; r.cones = []; r.frame = 0;
    r.car(1, 4, color, dir, { lights: false });
    return c.toDataURL();
  };
  PixelSceneRenderer.CATALOG = CATALOG;
  PixelSceneRenderer.WIDTH = W;
  PixelSceneRenderer.HEIGHT = H;
  return PixelSceneRenderer;
});
