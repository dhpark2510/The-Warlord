// 던전 판을 캔버스에 그린다. 그림은 img/tiles.webp, props.webp, deco.webp에서 가져온다.
(function () {
const C = 160, P = 192, W = 8, art = {};
const PROP = { o: 0, '^': 1, m: 2, X: 3, G: 4, L: 5, C: 6, S: 7, B: 8 };
const SIZE = { o: 1, '^': .98, m: 1.12, X: 1.04, L: 1, C: .96, S: 1, B: 1.18 };
window.artReady = Promise.all(['tiles', 'props', 'deco', 'tiles-nest', 'tiles-mine', 'props-brown', 'props-mine', 'tiles-orcs', 'props-orcs', 'tiles-hall', 'props-hall', 'dr_tail_t', 'gob_ally_t'].map(n => new Promise(ok => { const i = new Image(); i.onload = () => { art[n] = i; ok(); }; i.onerror = ok; i.src = `img/${n}.webp`; })));
// 불길 틈: 식어 있을 때는 어두운 금, 이번 라운드 끝에 솟을 때는 환하게 달아오른다
function vent(c, X, Y, T, hot, r) {
  if (hot) { const g = c.createRadialGradient(X + T / 2, Y + T / 2, 0, X + T / 2, Y + T / 2, T * .6); g.addColorStop(0, '#ff9a2ecc'); g.addColorStop(1, '#ff4a1a22'); c.fillStyle = g; c.fillRect(X, Y, T, T); }
  // 비스듬히 갈라진 긴 틈. 가운데가 벌어지고 양 끝은 가늘다. 그을음, 달군 돌, 불빛 순서로 겹쳐 그린다
  c.save(); c.translate(X + T / 2, Y + T / 2); c.rotate((r(20) - .5) * 1.1 + (r(21) > .5 ? .35 : -.35)); c.lineJoin = c.lineCap = 'round';
  const n = 7, P0 = [...Array(n)].map((_, i) => { const u = i / (n - 1); return { x: (u - .5) * .88, y: (i % 2 ? .07 : -.07) * (.6 + r(30 + i) * .8), w: Math.sin(u * 3.1416) * (.075 + r(40 + i) * .04) }; });
  const side = [[2, -.3, -.12], [4, .32, .1]].map(([i, dy, dx]) => ({ x: P0[i].x, y: P0[i].y, tx: P0[i].x + dx, ty: P0[i].y + dy * (.7 + r(60 + i) * .4) }));
  for (const [k, pad, col, lw] of [[1, .035, '#24090d', .075], [.92, 0, hot ? '#ff5a18' : '#8a2820', .035], [.7, -.035, hot ? '#ffe98a' : '#c8502c', .012]]) {
    c.fillStyle = c.strokeStyle = col; c.lineWidth = T * lw; c.beginPath(); side.forEach(b => { c.moveTo(b.x * T, b.y * T); c.lineTo((b.x + (b.tx - b.x) * .45 * k + .03) * T, (b.y + (b.ty - b.y) * .5 * k) * T); c.lineTo((b.x + (b.tx - b.x) * k) * T, (b.y + (b.ty - b.y) * k) * T); }); c.stroke();
    c.beginPath(); const wd = q => Math.max(0, q.w + pad) * T; P0.forEach(q => c.lineTo(q.x * k * T, q.y * T - wd(q))); P0.slice().reverse().forEach(q => c.lineTo(q.x * k * T, q.y * T + wd(q))); c.closePath(); c.fill();
  }
  c.restore();
}
// 이번 라운드 끝에 무너질 자리: 붉은 테두리와 그림자, 쏟아지는 돌조각
function rockfall(c, X, Y, T, r) {
  const g = c.createRadialGradient(X + T / 2, Y + T / 2, T * .1, X + T / 2, Y + T / 2, T * .55); g.addColorStop(0, '#1a0b08cc'); g.addColorStop(1, '#1a0b0833'); c.fillStyle = g; c.fillRect(X, Y, T, T);
  c.strokeStyle = '#ff5a2a'; c.lineWidth = Math.max(2, T * .06); c.setLineDash([T * .16, T * .09]); c.strokeRect(X + T * .07, Y + T * .07, T * .86, T * .86); c.setLineDash([]);
  for (let i = 0; i < 5; i++) { const s = T * (.07 + r(70 + i) * .07), x = X + T * (.2 + .15 * i), y = Y + T * (.22 + r(80 + i) * .56); c.strokeStyle = '#e8d8c488'; c.lineWidth = T * .025; c.beginPath(); c.moveTo(x, y - s * 2.6); c.lineTo(x, y - s); c.stroke(); c.fillStyle = '#a08a7a'; c.strokeStyle = '#1c1416'; c.lineWidth = T * .025; c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s * .3, y - s); c.lineTo(x + s, y - s * .4); c.lineTo(x + s * .6, y + s * .8); c.lineTo(x - s * .5, y + s * .7); c.closePath(); c.fill(); c.stroke(); }
}
// 갇힌 이가 들여다보이는 우리
function cage(c, X, Y, T, who) {
  c.fillStyle = '#16080caa'; c.fillRect(X + T * .06, Y + T * .06, T * .9, T * .9); if (who) c.drawImage(who, X + T * .1, Y + T * .12, T * .8, T * .8);
  c.lineWidth = Math.max(2, T * .06); for (const [col, o] of [['#17131b', T * .02], ['#a9a3ad', 0]]) { c.strokeStyle = col; for (let i = 0; i < 5; i++) { const x = X + T * (.12 + .19 * i) + o; c.beginPath(); c.moveTo(x, Y + T * .06); c.lineTo(x, Y + T * .95); c.stroke(); } }
  c.fillStyle = '#6f6873'; c.strokeStyle = '#17131b'; c.lineWidth = 1.5; for (const y of [.03, .87]) { c.fillRect(X + T * .04, Y + T * y, T * .92, T * .11); c.strokeRect(X + T * .04, Y + T * y, T * .92, T * .11); }
}
const h = (x, y, k) => { let n = Math.imul(x * 73 + y * 1931 + k * 971 + 17, 2654435761) >>> 0; n ^= n >>> 15; return (Math.imul(n, 2246822519) >>> 0) / 4294967296; };

// 맵마다 다른 색: 안 보이는 곳, 벽 바탕, 바닥 바탕, 바닥 선, 그늘
const SKIN = { cave: { tiles: 'tiles', deco: 1, fog: '#0a121b', wall: '#2b2d45', floor: '#838fb0', line: '#26345a55', dark: '#101a30', foot: '#0a121b66' }, nest: { tiles: 'tiles-nest', fog: '#160c10', wall: '#3a262b', floor: '#977f7d', line: '#3a1f2455', dark: '#240e14', foot: '#160c1066' }, mine: { tiles: 'tiles-mine', props: 'props-brown', fog: '#120e0d', wall: '#372e2b', floor: '#907c6a', line: '#3a281c55', dark: '#1c120c', foot: '#120e0d77' }, orcs: { tiles: 'tiles-orcs', props: 'props-brown', fog: '#160d0b', wall: '#3a2a25', floor: '#977559', line: '#3f231655', dark: '#200f0a', foot: '#160d0b77' }, hall: { tiles: 'tiles-hall', fog: '#070d1a', wall: '#122437', floor: '#40708e', line: '#0e2a4466', dark: '#061226', foot: '#070d1a77' } };
const HALL = { B: 0, E: 1 }; // 홀에만 있는 물건(props-hall.webp)
const ORCS = { Z: 0, J: 1 }; // 소굴에만 있는 물건(props-orcs.webp)
const MINE = { R: 0, I: 1, U: 2, m: 3 }; // 갱도에만 있는 물건(props-mine.webp)
window.paint = function (cv, S, T) {
  const K = SKIN[S.stage], tiles = art[K.tiles], props = art[K.props || 'props'], fall = ENGINE.rocks(S), lit = new Set(ENGINE.zaps(S).map(z => z.x + ',' + z.y)), H = S.H, r = Math.min(2, window.devicePixelRatio || 1); cv.width = W * T * r; cv.height = H * T * r;
  const c = cv.getContext('2d'); c.scale(r, r); c.imageSmoothingQuality = 'high'; const t = (x, y) => ENGINE.tile(S, x, y);
  // 좌우나 위아래를 뒤집어 그린다. 가장자리가 비치지 않게 조금 안쪽을 쓴다
  const put = (im, sx, sy, sw, sh, x, y, w, k, fx, fy) => { if (!im) return; c.save(); c.translate(x + (fx ? w : 0), y + (fy ? k : 0)); c.scale(fx ? -1 : 1, fy ? -1 : 1); c.drawImage(im, sx + .6, sy + .6, sw - 1.2, sh - 1.2, 0, 0, w, k); c.restore(); };
  const shade = (col, x, y, w, k) => { c.fillStyle = col; c.fillRect(x, y, w, k); };
  // 벽 윗면은 두 칸짜리 바위 무늬를 거울처럼 이어 붙여 이음매를 없앤다
  const rock = (x, y, part) => { const a = x & 3, b = y & 3, fx = a > 1, fy = b > 1, u = (fx ? 3 - a : a) * C, v = (fy ? 3 - b : b) * C; put(tiles, u, C + v + (fy ? C * (1 - part) : 0), C, C * part, x * T, y * T, T + .5, T * part + .5, fx, fy); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x * T, Y = y * T, k = t(x, y);
    if (!S.seen[y * W + x]) { shade(K.fog, X, Y, T + 1, T + 1); continue; }
    if (k === '#') {
      const face = t(x, y + 1) !== '#'; shade(K.wall, X, Y, T + 1, T + 1); rock(x, y, face ? .5 : 1);
      if (face) { put(tiles, C * 2, C, C, C, X, Y + T * .42, T + .5, T * .58, x & 1); shade(K.foot, X, Y + T * .93, T + 1, T * .07); }
      if (K.deco && h(x, y, 6) > .8) { const d = h(x, y, 7) > .5 ? 1 : 0, s = T * .56, a = X + T * (.08 + h(x, y, 8) * .3), b = Y + T * (face ? .02 : .24), g = c.createRadialGradient(a + s / 2, b + s / 2, 0, a + s / 2, b + s / 2, s); g.addColorStop(0, '#2fe6ff55'); g.addColorStop(1, '#2fe6ff00'); c.fillStyle = g; c.fillRect(X, Y, T, T); if (art.deco) c.drawImage(art.deco, d * 160, 0, 160, 160, a, b, s, s); }
      continue;
    }
    const v = h(x, y, 9), kind = S.stage === 'mine' ? (k === 'f' ? 1 : v > .8 ? 3 : 0) : v > .9 ? 1 : v > .78 ? 2 : v > .62 ? 3 : 0;
    shade(K.floor, X, Y, T + 1, T + 1); put(tiles, (S.stage === 'hall' && kind === 2 ? 0 : PROP[k] == null && k !== 'Y' ? kind : 0) * C, 0, C, C, X, Y, T + .5, T + .5, h(x, y, 10) > .5, h(x, y, 11) > .5 && kind !== 3);
    shade(v * 7 % 1 > .5 ? '#0c1a3014' : '#ffffff0a', X, Y, T, T);
    c.strokeStyle = K.line; c.lineWidth = 1; c.strokeRect(X + .5, Y + .5, T, T);
    if (t(x, y - 1) === '#') { shade(K.dark + '59', X, Y, T, T * .16); } if (t(x - 1, y) === '#') shade(K.dark + '40', X, Y, T * .1, T);
    if (fall.some(p => p.x === x && p.y === y)) rockfall(c, X, Y, T, a => h(x, y, a));
    if (k === 'Y') { // 왕의 문양: 비어 있으면 옅고, 누가 밟고 서면 또렷하게 빛난다
      const on = S.units.some(u => u.x === x && u.y === y && !u.caged); if (on) { shade('#7fe0ff55', X, Y, T, T); put(tiles, C * 3, C, C, C, X, Y, T + .5, T + .5); c.strokeStyle = '#a8ecff'; c.lineWidth = Math.max(2, T * .05); c.strokeRect(X + 2, Y + 2, T - 4, T - 4); } else { shade('#9fe8ff30', X, Y, T, T); put(tiles, C * 2, 0, C, C, X, Y, T + .5, T + .5); c.globalCompositeOperation = 'overlay'; put(tiles, C * 2, 0, C, C, X, Y, T + .5, T + .5); c.globalCompositeOperation = 'screen'; c.globalAlpha = .45; put(tiles, C * 2, 0, C, C, X, Y, T + .5, T + .5); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; } continue;
    }
    if (S.stage === 'hall' && HALL[k] != null) {
      const g = c.createRadialGradient(X + T / 2, Y + T / 2, 0, X + T / 2, Y + T / 2, T * .55); g.addColorStop(0, '#ffe08aaa'); g.addColorStop(1, '#ffe08a00'); c.fillStyle = g; c.fillRect(X, Y, T, T); const s = T * (k === 'B' ? 1.12 : .98);
      put(art['props-hall'], P * HALL[k], 0, P, P, X + (T - s) / 2, Y + T - s, s, s); continue;
    }
    if (k === 'v') { vent(c, X, Y, T, ENGINE.hot(S), (a) => h(x, y, a)); continue; }
    if (k === 'N') { cage(c, X, Y, T, S.stage === 'mine' ? art.gob_ally_t : art.dr_tail_t); continue; }
    if (S.stage === 'orcs' && ORCS[k] != null) {
      const on = lit.has(x + ',' + y), g = c.createRadialGradient(X + T / 2, Y + T / 2, 0, X + T / 2, Y + T / 2, T * (on ? .72 : .5)), col = k === 'Z' ? '#3cff6a' : '#ffcf4a'; g.addColorStop(0, col + (on ? 'ff' : '88')); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(X, Y, T, T);
      put(art['props-orcs'], P * ORCS[k], 0, P, P, X + T * .02, Y + T * .02, T * .96, T * .96); continue;
    }
    if ((S.stage === 'mine' || S.stage === 'hall') && MINE[k] != null) {
      const halo = { I: '#ffd24a', U: '#3cd2ff', m: '#ff8a3a' }[k]; if (halo) { const g = c.createRadialGradient(X + T / 2, Y + T / 2, 0, X + T / 2, Y + T / 2, T * .55); g.addColorStop(0, halo + 'aa'); g.addColorStop(1, halo + '00'); c.fillStyle = g; c.fillRect(X, Y, T, T); }
      const s = T * (k === 'R' ? 1.04 : .94); put(art['props-mine'], P * MINE[k], 0, P, P, X + (T - s) / 2, Y + T - s, s, s, k === 'R' && h(x, y, 12) > .5); continue;
    }
    if (PROP[k] == null) continue;
    if (k === 'm') { const g = c.createRadialGradient(X + T / 2, Y + T / 2, 0, X + T / 2, Y + T / 2, T * .52); g.addColorStop(0, '#e4ff5aaa'); g.addColorStop(1, '#e4ff5a00'); c.fillStyle = g; c.fillRect(X, Y, T, T); }
    if ('LCSBm'.includes(k)) { c.fillStyle = '#16203a55'; c.beginPath(); c.ellipse(X + T * .54, Y + T * .88, T * .42, T * .1, 0, 0, 7); c.fill(); }
    if (k === 'G') { if (t(x + 1, y) !== 'G' || !S.seen[y * W + x + 1]) { const w = t(x - 1, y) === 'G' ? 2 : 1; put(props, P * PROP.G, 0, P, P, X - (w - 1) * T, Y - T * .3, T * w, T * 1.3); } continue; }
    const s = T * SIZE[k]; put(props, P * PROP[k], 0, P, P, X + (T - s) / 2, Y + T - s, s, s, k === 'X' && t(x - 1, y) === 'X');
  }
};
})();
