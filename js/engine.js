// 규칙 엔진. 화면을 전혀 모르며, 상태(S)는 그대로 저장할 수 있는 순수한 JSON이다.
(function (root) {
const D = root.DATA, W = 8;
const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const clone = o => JSON.parse(JSON.stringify(o));
function rnd(S) { S.rng = (S.rng + 0x6D2B79F5) | 0; let t = S.rng; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
function shuffle(S, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const tile = (S, x, y) => x < 0 || y < 0 || x >= W || y >= S.H ? '#' : S.map[y][x];
function setTile(S, x, y, c) { S.map[y] = S.map[y].slice(0, x) + c + S.map[y].slice(x + 1); }
const get = (S, id) => S.units.find(u => u.id === id);
const at = (S, x, y) => S.units.find(u => u.x === x && u.y === y && !u.caged);
const isHero = u => !!D.HEROES[u.kind];
const heroes = S => S.units.filter(isHero);
const active = S => heroes(S).filter(u => !u.down && !u.caged);
const def = u => D.HEROES[u.kind] || D.MOBS[u.kind];
const bonded = u => isHero(u) && !!def(u).bond;
const foe = (a, b) => a.side !== b.side && !b.caged && !b.down;
const has = (S, r) => S.relics.includes(r);
const zones = S => D.STAGES[S.stage].zones, zone = S => zones(S)[S.zone];
const solid = c => '#GLCSBNKmRIUJZE'.includes(c);
const opaque = c => c === '#' || c === 'G' || c === 'R';
const walk = c => c === '.' || c === 'X' || c === 'v' || c === 'f' || c === 'Y';
const dug = (S, u, x, y) => !!def(u).dig && y > 0 && y < S.H - 1 && x >= 0 && x < W && '#R'.includes(tile(S, x, y)); // 광부는 벽과 돌무더기를 파고 지나간다
const rocks = S => S.fall || []; // 이번 라운드가 끝날 때 무너질 자리
const risky = (S, x, y) => (hot(S) && tile(S, x, y) === 'v') || rocks(S).some(p => p.x === x && p.y === y);
// 초록 수정: 짝수 라운드가 끝날 때 3칸 안에서 가장 가까운 하나에게 번개를 친다(같은 거리면 체력이 적은 쪽)
function zaps(S) {
  const Z = []; if (!hot(S)) return Z;
  for (let y = 0; y < S.H; y++) for (let x = 0; x < W; x++) if (tile(S, x, y) === 'Z') { const u = S.units.filter(o => !o.caged && !o.down && (isHero(o) || o.awake || o.side === 'hero') && inReach(S, { x, y }, o, 3)).sort((a, b) => cheb(a, { x, y }) - cheb(b, { x, y }) || a.hp - b.hp)[0]; if (u) Z.push({ x, y, id: u.id }); }
  return Z;
}
const gangs = ['g0', 'g1', 'g2'], isGang = u => gangs.includes(u.side); // 대두목, 주술사, 선동꾼의 패거리
function split(S) { S.feud = 1; for (const u of S.units) if (u.side === 'rebel') u.side = gangs[u.gang || 0]; }
const hot = S => S.round % 2 === 0; // 이번 라운드가 끝날 때 불길이 솟는가

function los(S, a, b) {
  let x = a.x, y = a.y; const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y), sx = Math.sign(b.x - x), sy = Math.sign(b.y - y); let e = dx - dy;
  while (x !== b.x || y !== b.y) { const e2 = 2 * e; if (e2 > -dy) { e -= dy; x += sx; } if (e2 < dx) { e += dx; y += sy; } if ((x !== b.x || y !== b.y) && opaque(tile(S, x, y))) return false; }
  return true;
}
const sees = (S, a, b) => los(S, a, b) || los(S, b, a);
// 공격이 지나갈 수 있는가: 두 칸의 가운데를 이은 곧은 선이 벽, 문, 돌무더기를 지나면 막힌다.
// 한쪽이 트인 모퉁이를 스치는 것은 되고, 막힌 두 칸이 맞닿은 모서리 사이로는 안 된다. 시야(sees)는 이보다 너그럽다
function clear(S, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, E = 1e-9, graze = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y) || !opaque(tile(S, x, y))) continue;
    let t0 = 0, t1 = 1; for (const [d, c] of [[dx, x - a.x], [dy, y - a.y]]) if (d) { const p = (c - .5) / d, q = (c + .5) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (t1 - t0 > E) return false;
    if (t1 - t0 > -E) { if (graze.some(t => Math.abs(t - t0) < E)) return false; graze.push(t0); }
  }
  return true;
}
const inReach = (S, a, b, r) => cheb(a, b) <= r && clear(S, a, b);
const stat = (S, u, k) => {
  const d = def(u); let v = d[k] || 0;
  if (isHero(u)) {
    if (k === 'dmg' && has(S, 'whet')) v++;
    if (k === 'sight' && has(S, 'moss')) v++;
    if (k === 'move' && has(S, 'boots') && d.move === 3) v++;
  } else if (k === 'dmg') { if (u.side === 'hero') { if (has(S, 'horn')) v++; } else v = Math.max(1, v + D.DIFF[S.diff].dmg); }
  return v;
};
const maxHp = (S, kind) => D.HEROES[kind].hp + D.DIFF[S.diff].hero + (has(S, 'hide') ? 2 : 0);

// 걸어서 갈 수 있는 칸: 'x,y' -> {x,y,d,prev}
function reach(S, u, max, through) {
  const seen = { [u.x + ',' + u.y]: { x: u.x, y: u.y, d: 0 } }, q = [seen[u.x + ',' + u.y]];
  while (q.length) {
    const c = q.shift(); if (c.d >= max) continue;
    for (const [dx, dy] of N4) {
      const x = c.x + dx, y = c.y + dy, k = x + ',' + y; if (seen[k] || !(walk(tile(S, x, y)) || dug(S, u, x, y))) continue;
      const o = at(S, x, y); if (o && !through && foe(u, o)) continue;
      if (isHero(u) && !S.seen[y * W + x]) continue;
      seen[k] = { x, y, d: c.d + 1, prev: c, occ: !!o }; q.push(seen[k]);
    }
  }
  return seen;
}
const pathTo = n => { const p = []; while (n) { p.unshift([n.x, n.y]); n = n.prev; } return p; };
function moves(S, u) {
  if (u.moved || u.done || u.down || u.caged || u.root) return [];
  return Object.values(reach(S, u, stat(S, u, 'move'))).filter(n => n.d && !n.occ);
}

function spawn(S, kind, x, y, extra) {
  const d = D.MOBS[kind], df = D.DIFF[S.diff]; let hp = (D.STAGES[S.stage].hp || {})[kind] || d.hp;
  if (d.side !== 'hero') hp = Math.round(hp * (d.boss ? df.boss : df.mob)); else if (has(S, 'horn')) hp += 3;
  const u = Object.assign({ id: 'u' + (++S.nid), kind, side: d.side, x, y, hp, max: hp, img: pick(S, d.img), beat: 1 + S.nid % 3, awake: false }, extra);
  if (d.side === 'rebel' && D.STAGES[S.stage].gangs) { if (u.gang == null) u.gang = d.gang ?? S.nid % 3; if (S.feud) u.side = gangs[u.gang]; }
  if (d.life) u.life = d.life; if (d.pet || d.decoy) { u.beat = 1; u.awake = true; }
  S.units.push(u); return u;
}

// ---------- 지도 ----------
function buildZone(S) {
  const Z = zone(S), used = {};
  for (let tries = 0; tries < 60; tries++) {
    let rows = [];
    for (const name of Z.plan) {
      let c = D.CH[name];
      if (Array.isArray(c[0])) { if (!used[name] || !used[name].length) used[name] = shuffle(S, c); c = used[name].pop(); }
      if (name !== 'start' && rnd(S) < .5) c = c.map(r => [...r].reverse().join(''));
      rows = c.concat(rows);
    }
    if (check(rows)) { S.map = rows; break; }
  }
  S.H = S.map.length; S.seen = Array(W * S.H).fill(false); S.units = S.units.filter(isHero); S.feud = Z.feud || 0;
  const M = { e: 'gob', k: 'knife', a: 'bow', s: 'spear', w: 'spider', d: 'drake', O: 'orc', A: 'orcbow', T: 'boss', H: 'bighorn', i: 'dshield', h: 'dheavy', n: 'miner', r: 'ranger', Q: 'runelord', 1: 'brute', 2: 'shaman', 3: 'herald', 4: 'eng', 5: 'king', 6: 'twin', 7: 'mark' }, P = [];
  for (let y = 0; y < S.H; y++) for (let x = 0; x < W; x++) { const c = S.map[y][x]; if (c === 'P') P.push({ x, y }); if (M[c]) spawn(S, M[c], x, y); if (c === 'P' || M[c]) setTile(S, x, y, '.'); }
  const free = []; for (let y = 5; y < S.H - 8; y++) for (let x = 0; x < W; x += W - 1) if (S.map[y][x] === '.' && !at(S, x, y)) free.push([x, y]);
  const cs = S.map.join('').split('C').length - 1;
  const F = shuffle(S, free).filter(([x, y]) => sideOpen(S, x, y));
  if (!cs && F.length) { const [x, y] = F.pop(); setTile(S, x, y, 'C'); }
  const cage = F.sort((a, b) => a[1] - b[1])[Math.floor(F.length / 3)]; S.cage = cage ? { x: cage[0], y: cage[1] } : null;
  heroes(S).forEach((h, i) => { if (h.caged) { placeCage(S, h); } else { h.x = P[i].x; h.y = P[i].y; } Object.assign(h, { moved: false, acted: false, done: false, cds: {}, root: 0, hidden: 0 }); });
  S.round = 1; S.beat = 0; S.noise = 0; S.quiet = true; S.found = 0; S.dwarfs = 0; S.fall = []; S.mark = []; S.exitOpen = false; S.phase = 'play';
  vision(S, []);
}
const sideOpen = (S, x, y) => walk(tile(S, x ? x - 1 : 1, y));
function placeCage(S, h) {
  let c = S.cage;
  if (!c || at(S, c.x, c.y) || S.units.some(u => u.caged && u !== h && u.x === c.x && u.y === c.y)) { const a = []; for (let y = 6; y < S.H - 4; y++) for (let x = 0; x < W; x++) if (S.map[y][x] === '.' && !at(S, x, y) && !(x === 3 || x === 4)) a.push({ x, y }); c = pick(S, a); }
  h.x = c.x; h.y = c.y; h.caged = true; h.down = 0; h.hp = 0; setTile(S, c.x, c.y, 'K');
}
function check(rows) { // 모든 중요한 칸에 걸어서 닿는가
  const H = rows.length, seen = {}, q = []; const g = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rows[y][x] === 'P') { q.push([x, y]); seen[x + ',' + y] = 1; }
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of N4) { const a = x + dx, b = y + dy, c = g(a, b), k = a + ',' + b; if (seen[k] || '#o^mLCSBNIURJZE'.includes(c)) continue; seen[k] = 1; q.push([a, b]); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = rows[y][x]; if ('LCSBNIUJZE'.includes(c) && !N4.some(([a, b]) => seen[(x + a) + ',' + (y + b)])) return false; if ('XTHOAQh1234567Y'.includes(c) && !seen[x + ',' + y]) return false; }
  return true;
}
function vision(S, ev) {
  let fresh = false;
  for (const h of active(S)) { const r = stat(S, h, 'sight');
    for (let y = h.y - r; y <= h.y + r; y++) for (let x = h.x - r; x <= h.x + r; x++) { if (x < 0 || y < 0 || x >= W || y >= S.H) continue; const i = y * W + x; if (S.seen[i]) continue; if (Math.hypot(x - h.x, y - h.y) <= r + .5 && sees(S, h, { x, y })) { S.seen[i] = true; fresh = true; } }
  }
  for (const u of S.units) if (!isHero(u) && !u.awake) { const t = active(S).find(h => !h.hidden && cheb(h, u) <= 4 && sees(S, h, u)); if (t) { u.awake = true; ev.push({ t: 'wake', id: u.id }); } }
  if (fresh) ev.push({ t: 'reveal' });
  return fresh;
}

// ---------- 새 게임 ----------
// carry: 앞 맵에서 이어 갈 때 가져오는 훔친 물건과 배운 능력
function newGame(diff, seed, squad, stage = 'cave', carry) {
  squad = D.ORDER.filter(k => (squad || D.FIRST).includes(k));
  const S = { v: 3, stage, squad, leader: D.RANK.find(k => squad.includes(k)), seed, rng: seed | 0, diff, zone: 0, nid: 0, units: [], relics: carry ? carry.relics.slice() : [], unlocked: carry ? carry.unlocked.slice() : [], stats: { rounds: 0, kills: 0, downs: 0, infight: 0 }, phase: 'play' };
  for (const k of squad) { const hp = maxHp(S, k); S.units.push({ id: k, kind: k, side: 'hero', x: 0, y: 0, hp, max: hp, img: k, cds: {} }); }
  buildZone(S); return S;
}

// ---------- 피해와 밀치기 ----------
const banners = S => S.map.join('').split(zone(S).boss ? zone(S).need : 'B').length - 1; // 두목을 지켜 주는 것이 몇 개 남았나
// 왕의 문양(Y)을 밟고 선 이는 편을 가리지 않고 받는 피해가 2 줄어든다
const armor = (S, u) => (def(u).armor || 0) + (tile(S, u.x, u.y) === 'Y' ? 2 : 0) + (def(u).boss ? banners(S) * 2 : 0);
const dealt = (S, u, n, raw) => raw ? n : Math.max(1, n - armor(S, u));
const iga = n => n + ((n.charCodeAt(n.length - 1) - 44032) % 28 ? '이' : '가');
// 이름 있는 드워프는 왕좌 앞(fin)에 이르기 전까지 죽지 않고 물러난다
const flees = (S, u) => !!def(u).named && !zone(S).fin;
function hurt(S, u, n, src, ev, raw) {
  if (!get(S, u.id) || u.down) return; n = dealt(S, u, n, raw); u.hp -= n; if (src && src.side === 'hero') u.mad = 1; if (src && isGang(u) && def(u).boss && isGang(src) && src !== u) u.taunt = src.id; // 두목은 맞으면 때린 패거리부터 노린다
  u.awake = true; ev.push({ t: 'hit', id: u.id, n, src: src && src.id });
  if (u.hp > 0) return; u.hp = 0;
  if (isHero(u)) { u.down = 3; u.root = u.hidden = 0; S.stats.downs++; ev.push({ t: 'down', id: u.id }); return; }
  const back = flees(S, u), pit = tile(S, u.x, u.y) === 'o';
  S.units = S.units.filter(x => x !== u); ev.push({ t: back ? 'retreat' : 'die', id: u.id });
  if (u.side !== 'hero') { if (src && src.side === 'hero') { S.stats.kills++; if (has(S, 'jerky') && isHero(src)) heal(S, src, 2, ev); } else if (src) S.stats.infight++; }
  if (def(u).boss) { const n = S.units.filter(x => def(x).boss).length; if (n && !def(u).last) ev.push({ t: 'say', s: `${iga(def(u).name)} ${back ? '위층으로 퇴각했다' : '쓰러졌다'}. 남은 ${S.stage === 'hall' ? '상대' : '두목'} ${n}명` }); else win(S, ev); }
  else if (back) ev.push({ t: 'say', s: `${iga(def(u).name)} ${pit ? '구덩이에서 기어올라 ' : ''}위층으로 퇴각했다` });
}
function heal(S, u, n, ev) { const b = u.hp; u.hp = Math.min(u.max, u.hp + n); if (u.hp > b) ev.push({ t: 'heal', id: u.id, n: u.hp - b }); }
function burst(S, x, y, src, ev) {
  setTile(S, x, y, '.'); ev.push({ t: 'burst', x, y }); noise(S, 1, ev);
  for (const u of S.units.filter(u => inReach(S, { x, y }, u, 1) && !u.caged)) hurt(S, u, 3, src, ev);
  for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (tile(S, a, b) === 'm' && clear(S, { x, y }, { x: a, y: b })) burst(S, a, b, src, ev);
}
function shove(S, u, dx, dy, n, src, ev, stopAt) {
  if (def(u).firm) n = Math.min(n, 1); // 버티는 적은 한 칸만 밀리거나 끌린다
  const bonus = has(S, 'hook') ? 2 : 0, path = [[u.x, u.y]]; const flush = () => { if (path.length > 1) ev.push({ t: 'move', id: u.id, path: path.splice(0, path.length - 1).concat([path[0]]), fast: 1 }); };
  for (let i = 0; i < n; i++) {
    if (!get(S, u.id) || u.down) return; const x = u.x + dx, y = u.y + dy; if (stopAt && x === stopAt.x && y === stopAt.y) break;
    const c = tile(S, x, y), o = at(S, x, y);
    if (c === 'm') { flush(); burst(S, x, y, src, ev); return; }
    if (solid(c) || !clear(S, u, { x, y })) { flush(); hurt(S, u, 2 + bonus, src, ev, true); return; }
    if (o) { flush(); hurt(S, u, 1 + bonus, src, ev, true); if (foe(src, o)) hurt(S, o, 1 + bonus, src, ev, true); return; }
    if (c === 'o') {
      if (def(u).boss || isHero(u)) { flush(); hurt(S, u, def(u).boss ? 6 : 4, src, ev, true); return; }
      u.x = x; u.y = y; path.push([x, y]); flush(); ev.push({ t: 'fall', id: u.id }); hurt(S, u, 99, src, ev, true); return;
    }
    u.x = x; u.y = y; path.push([x, y]); if (c === '^') { flush(); path.length = 0; path.push([x, y]); hurt(S, u, 3 + bonus, src, ev, true); }
  }
  // 가시 위에서 멈춘 채 갇히지 않도록 가장 가까운 바닥으로 옮긴다
  flush();
}
function noise(S, n, ev) { if (n <= 0) return; S.noise = Math.min(10, S.noise + n); S.quiet = false; ev.push({ t: 'noise', n: S.noise }); }

// ---------- 플레이어 행동 ----------
const skillsOf = (S, u) => D.HEROES[u.kind].skills.concat(S.unlocked.includes(D.HEROES[u.kind].extra) ? [D.HEROES[u.kind].extra] : []);
const usable = (S, u) => S.phase === 'play' && !u.done && !u.acted && !u.down && !u.caged;
const known = (S, u) => S.seen[u.y * W + u.x];
const freeAt = (S, x, y) => walk(tile(S, x, y)) && !at(S, x, y);
function spotNear(S, c, from) { const a = []; for (let y = c.y - 1; y <= c.y + 1; y++) for (let x = c.x - 1; x <= c.x + 1; x++) if (freeAt(S, x, y) && clear(S, c, { x, y })) a.push({ x, y, d: Math.hypot(x - from.x, y - from.y) }); return a.sort((p, q) => p.d - q.d)[0]; }
// 부름을 받은 이들이 설 자리. 곁이 막혀 있으면 걸어서 닿는 가까운 칸으로 넓혀, 빠지는 이가 없게 한다
function musterSpot(S, B) { const d = field(S, B), t = { x: 4, y: B.y + 4 }; return Object.keys(d).map(k => { const [x, y] = k.split(',').map(Number); return { x, y, c: cheb(B, { x, y }) > 1 ? d[k] : 1, h: Math.hypot(x - t.x, y - t.y) }; }).filter(p => freeAt(S, p.x, p.y) && tile(S, p.x, p.y) !== 'X').sort((p, q) => p.c - q.c || p.h - q.h)[0]; }
function lane(S, u, dx, dy, r) { const a = []; for (let i = 1; i <= r; i++) { const x = u.x + dx * i, y = u.y + dy * i; if (solid(tile(S, x, y))) break; a.push({ x, y }); } return a; }
function line(S, u, dx, dy, r) { // 직선으로 처음 만나는 유닛
  for (let i = 1; i <= r; i++) { const x = u.x + dx * i, y = u.y + dy * i; if (solid(tile(S, x, y))) return null; const o = at(S, x, y); if (o) return { o, i }; } return null;
}
function targets(S, u, act) {
  if (!usable(S, u)) return []; const vis = S.units.filter(o => foe(u, o) && known(S, o)), T = [];
  if (act === 'attack') {
    const r = stat(S, u, 'reach'); vis.forEach(o => { if (inReach(S, u, o, r)) T.push({ x: o.x, y: o.y, id: o.id, n: dealt(S, o, atkDmg(S, u, o)) }); });
    for (let y = u.y - r; y <= u.y + r; y++) for (let x = u.x - r; x <= u.x + r; x++) if (tile(S, x, y) === 'm' && S.seen[y * W + x] && clear(S, u, { x, y })) T.push({ x, y, shroom: 1 });
    return T;
  }
  if (act === 'use') {
    for (const [dx, dy] of N4) { const x = u.x + dx, y = u.y + dy, c = tile(S, x, y); if ('LCSBNIURJZE'.includes(c) && S.seen[y * W + x]) T.push({ x, y, use: c }); }
    S.units.forEach(o => { if (isHero(o) && o !== u && cheb(o, u) <= 1 && (o.down || o.caged) && known(S, o)) T.push({ x: o.x, y: o.y, id: o.id, use: o.caged ? 'free' : 'raise' }); });
    return T;
  }
  if (!skillsOf(S, u).includes(act) || (u.cds[act] || 0) > 0) return []; const r = D.SKILLS[act].range;
  const area = f => { for (let y = u.y - r; y <= u.y + r; y++) for (let x = u.x - r; x <= u.x + r; x++) if (S.seen[y * W + x] && x >= 0 && x < W && y >= 0 && y < S.H && f(x, y)) T.push({ x, y }); };
  if (act === 'chain' || act === 'charge') for (const [dx, dy] of N4) {
    const h = line(S, u, dx, dy, r); if (!h || !foe(u, h.o) || !known(S, h.o)) continue;
    if (act === 'charge') { let ok = true; for (let i = 1; i < h.i; i++) if (!walk(tile(S, u.x + dx * i, u.y + dy * i))) ok = false; if (!ok) continue; }
    T.push({ x: h.o.x, y: h.o.y, id: h.o.id, n: dealt(S, h.o, act === 'chain' ? 2 : 1 + h.i) });
  }
  if (act === 'mob') area((x, y) => freeAt(S, x, y) && sees(S, u, { x, y }));
  if (act === 'whelp' && S.units.filter(o => o.kind === 'whelp' && !o.free).length < 2) area((x, y) => freeAt(S, x, y) && sees(S, u, { x, y }));
  if (act === 'dragon') area((x, y) => !opaque(tile(S, x, y)) && clear(S, u, { x, y }));
  if (act === 'shadow') vis.forEach(o => { if (inReach(S, u, o, r) && spotNear(S, o, u)) T.push({ x: o.x, y: o.y, id: o.id, n: dealt(S, o, 5) }); });
  if (act === 'crescent' && vis.some(o => inReach(S, u, o, 1))) T.push({ x: u.x, y: u.y, self: 1 });
  if (act === 'fear' && vis.some(o => inReach(S, u, o, 2))) T.push({ x: u.x, y: u.y, self: 1 });
  if (act === 'bash') vis.forEach(o => { if (inReach(S, u, o, 1)) T.push({ x: o.x, y: o.y, id: o.id, n: dealt(S, o, 2) }); });
  if (act === 'order') active(S).forEach(o => { if (o !== u && o.done && cheb(o, u) <= r) T.push({ x: o.x, y: o.y, id: o.id }); });
  if (act === 'wave') for (const [dx, dy] of N4) { const l = lane(S, u, dx, dy, r); if (l.some(p => { const o = at(S, p.x, p.y); return o && !o.down && known(S, o) && (foe(u, o) || (o.side === 'hero' && o.hp < o.max)); })) l.forEach(p => { const o = at(S, p.x, p.y); if (S.seen[p.y * W + p.x]) T.push({ x: p.x, y: p.y, n: o && foe(u, o) && known(S, o) ? dealt(S, o, 2) : 0 }); }); }
  if (act === 'spring' && S.units.some(o => o.side === 'hero' && !o.down && !o.caged && cheb(o, u) <= 2 && (o.hp < o.max || o.root))) T.push({ x: u.x, y: u.y, self: 1 });
  if (act === 'smoke') T.push({ x: u.x, y: u.y, self: 1 });
  if (act === 'rescue') heroes(S).forEach(o => { if (o !== u && !o.caged && cheb(o, u) <= r && (cheb(o, u) > 1 || o.hp < o.max) && (cheb(o, u) <= 1 || spotNear(S, u, o))) T.push({ x: o.x, y: o.y, id: o.id }); });
  if (act === 'feed') S.units.forEach(o => { if (cheb(o, u) <= r && known(S, o) && !o.down && !o.caged && ((o.side === 'hero' && o.hp < o.max) || o.kind === 'drake')) T.push({ x: o.x, y: o.y, id: o.id }); });
  return T;
}
const flank = (S, u, o) => u.kind === 'blade' && S.units.some(a => a !== u && a.side === 'hero' && !a.down && !a.caged && inReach(S, a, o, 1));
const brave = (S, u) => u.kind === 'witch' && active(S).some(a => a !== u && cheb(a, u) <= 1);
const atkDmg = (S, u, o) => stat(S, u, 'dmg') + (flank(S, u, o) ? 2 : 0) + (brave(S, u) ? 1 : 0);

function move(S, id, x, y) {
  const u = get(S, id), n = moves(S, u).find(n => n.x === x && n.y === y); if (!n || S.phase !== 'play') return null; const ev = [{ t: 'move', id, path: pathTo(n) }];
  u.x = x; u.y = y; u.moved = true; u.hidden = 0; vision(S, ev); if (exitCheck(S, ev)) return ev; if (u.acted) finish(S, u, ev); return ev;
}
function act(S, id, a, x, y) {
  const u = get(S, id), T = targets(S, u, a).find(t => t.x === x && t.y === y); if (!T) return null;
  const ev = [], o = T.id && get(S, T.id); u.acted = true; if (a !== 'smoke') u.hidden = 0;
  if (a === 'attack') {
    ev.push({ t: 'swing', id, x, y }); if (T.shroom) burst(S, x, y, u, ev); else hurt(S, o, atkDmg(S, u, o), u, ev);
  } else if (a === 'use') {
    ev.push({ t: 'swing', id, x, y });
    if (T.use === 'free' || T.use === 'raise') { if (o.caged) setTile(S, o.x, o.y, '.'); o.caged = false; o.down = 0; o.moved = o.acted = o.done = true; o.hidden = 1; heal(S, o, T.use === 'free' ? 7 : 5, ev); ev.push({ t: 'say', s: T.use === 'free' ? def(o).name + '를 우리에서 꺼냈다' : def(o).name + '가 다시 일어섰다' }); }
    else { setTile(S, x, y, '.'); ev.push({ t: 'use', c: T.use, x, y }); if (T.use === 'C') { const left = shuffle(S, Object.keys(D.RELICS).filter(r => !has(S, r))).slice(0, 3); if (left.length) S.offer = left; else active(S).forEach(h => heal(S, h, 4, ev)); } else if (T.use !== 'R') {
      if (T.use === 'N') { const m = spawn(S, S.stage === 'mine' ? 'pal' : 'whelp', x, y, { free: 1 }); ev.push({ t: 'spawn', id: m.id }); }
      if (T.use === 'I') S.units.filter(o => foe(u, o) && o.awake && !def(o).boss && cheb(o, { x, y }) <= 3).forEach(o => { o.stun = 1; ev.push({ t: 'stun', id: o.id }); }); // 어두워진 틈
      objective(S, ev); } }
  } else {
    const k = D.SKILLS[a]; u.cds[a] = k.cd + 1; ev.push({ t: 'skill', id, a, x, y }); noise(S, k.noise - (has(S, 'felt') ? 1 : 0), ev);
    const dx = Math.sign(x - u.x), dy = Math.sign(y - u.y);
    if (a === 'chain') { hurt(S, o, 2, u, ev); if (get(S, o.id)) shove(S, o, -dx, -dy, 4, u, ev, { x: u.x, y: u.y }); }
    if (a === 'mob') { const m = spawn(S, 'horde', x, y); ev.push({ t: 'spawn', id: m.id }); }
    if (a === 'whelp') { const m = spawn(S, 'whelp', x, y); ev.push({ t: 'spawn', id: m.id }); }
    if (a === 'dragon') { S.units.filter(o => inReach(S, { x, y }, o, 1) && foe(u, o)).forEach(o => hurt(S, o, 6, u, ev)); for (let b = y - 1; b <= y + 1; b++) for (let c = x - 1; c <= x + 1; c++) if (tile(S, c, b) === 'm' && clear(S, { x, y }, { x: c, y: b })) burst(S, c, b, u, ev); }
    if (a === 'shadow') { const s = spotNear(S, o, u); u.x = s.x; u.y = s.y; ev.push({ t: 'blink', id, x: s.x, y: s.y }); hurt(S, o, 5, u, ev); }
    if (a === 'bash') { hurt(S, o, 2, u, ev); if (get(S, o.id)) { o.taunt = u.id; shove(S, o, dx, dy, 2, u, ev); } }
    if (a === 'order') { o.done = o.acted = false; o.moved = true; ev.push({ t: 'order', id: o.id }); }
    if (a === 'wave') { const l = lane(S, u, dx, dy, 4); ev.push({ t: 'wave', tiles: l }); for (const p of l.slice().reverse()) { const w = at(S, p.x, p.y); if (!w) continue; if (foe(u, w)) { hurt(S, w, 2, u, ev); if (get(S, w.id)) shove(S, w, dx, dy, 2, u, ev); } else if (w.side === 'hero' && !w.down) heal(S, w, 2, ev); } }
    if (a === 'spring') S.units.filter(o => o.side === 'hero' && !o.down && !o.caged && cheb(o, u) <= 2).forEach(o => { o.root = 0; heal(S, o, 3, ev); });
    if (a === 'smoke') S.units.filter(o => o.side === 'hero' && cheb(o, u) <= 1 && !o.down && !o.caged).forEach(o => { o.hidden = 1; ev.push({ t: 'hide', id: o.id }); });
    if (a === 'crescent') S.units.filter(o => inReach(S, u, o, 1) && foe(u, o)).forEach(o => hurt(S, o, 4, u, ev));
    if (a === 'fear') S.units.filter(o => inReach(S, u, o, 2) && foe(u, o) && known(S, o)).sort((p, q) => cheb(q, u) - cheb(p, u)).forEach(o => { let ax = Math.sign(o.x - u.x), ay = Math.sign(o.y - u.y); if (Math.abs(o.x - u.x) >= Math.abs(o.y - u.y)) ay = 0; else ax = 0; if (!def(o).boss) { o.stun = 1; ev.push({ t: 'stun', id: o.id }); } shove(S, o, ax, ay, 1, u, ev); });
    if (a === 'charge') { const n = cheb(u, o) - 1, p = [[u.x, u.y]]; for (let i = 0; i < n; i++) { u.x += dx; u.y += dy; p.push([u.x, u.y]); } if (n) ev.push({ t: 'move', id, path: p, fast: 1 }); hurt(S, o, 2 + n, u, ev); if (get(S, o.id)) shove(S, o, dx, dy, 2, u, ev); }
    if (a === 'rescue') { if (cheb(o, u) > 1) { const s = spotNear(S, u, o); o.x = s.x; o.y = s.y; ev.push({ t: 'blink', id: o.id, x: s.x, y: s.y }); } if (o.down) { o.down = 0; o.moved = o.acted = o.done = true; o.hidden = 1; } heal(S, o, 4, ev); }
    if (a === 'feed') { if (o.side === 'hero') heal(S, o, 5, ev); else { o.side = 'hero'; o.kind = 'whelp'; o.beat = 1; ev.push({ t: 'tame', id: o.id }); } }
  }
  vision(S, ev); if (S.phase === 'play' && exitCheck(S, ev)) return ev;
  if (S.phase === 'play' && (u.moved || u.root || u.down)) finish(S, u, ev); return ev; // 제가 터뜨린 버섯에 쓰러져도 차례는 넘어간다
}
function objective(S, ev) {
  const Z = zone(S); S.found++; ev.push({ t: 'say', s: Z.got + ` (${S.found}/${Z.count})` });
  if (S.found >= Z.count && Z.split) { split(S); ev.push({ t: 'feud' }, { t: 'say', s: '세 패거리가 서로를 도둑으로 몰며 싸우기 시작한다' }); }
  if (S.found >= Z.count && !Z.boss) { S.exitOpen = true; for (let y = 0; y < S.H; y++) S.map[y] = S.map[y].replace(/G/g, '.'); ev.push({ t: 'gate' }, { t: 'say', s: '무거운 문이 열렸다. 한 명이 출구에 서고 모두 네 칸 안에 모이면 나간다' }); }
}
function exitCheck(S, ev) {
  if (!S.exitOpen) return false; const A = active(S), L = A.find(h => tile(S, h.x, h.y) === 'X'); if (!L) return false;
  if (heroes(S).some(h => h.down) || !A.every(h => cheb(h, L) <= 4)) return false;
  S.phase = S.zone + 1 < zones(S).length ? 'camp' : 'won'; ev.push({ t: 'clear' }); return true;
}
function win(S, ev) { S.phase = S.zone + 1 < zones(S).length ? 'camp' : 'won'; ev.push({ t: 'clear' }); }
function end(S, id) { const u = get(S, id), ev = []; if (S.phase !== 'play' || u.done || u.down || u.caged) return null; finish(S, u, ev); return ev; }
function endAll(S) { const ev = []; for (const u of active(S)) if (!u.done && !u.down && S.phase === 'play') { const r = S.round; finish(S, u, ev); if (S.round !== r) break; } return ev; }
function finish(S, u, ev) { u.done = true; step(S, ev); }
function step(S, ev) { // 두 명이 움직일 때마다 적이 한 번 반응한다
  while (S.phase === 'play') {
    const A = active(S), n = A.length, d = A.filter(h => h.done).length, left = n - d;
    const due = left === 0 ? 3 : d >= Math.ceil(n * 2 / 3) ? 2 : d >= Math.ceil(n / 3) ? 1 : 0;
    if (S.beat < due) { S.beat++; runBeat(S, S.beat, ev); continue; }
    if (S.beat >= 3) { nextRound(S, ev); if (active(S).some(h => !h.done)) return; continue; }
    return;
  }
}
function together(S, id) { // 싸움이 없을 때 다 같이 따라간다
  const L = get(S, id), ev = []; if (threat(S)) return null;
  for (const u of active(S).filter(h => h !== L && !h.done)) {
    if (!u.moved) { const d = field(S, L), o = moves(S, u).concat([{ x: u.x, y: u.y, d: 0 }]).filter((n, _, a) => !risky(S, n.x, n.y) || a.length === 1).sort((a, b) => (d[a.x + ',' + a.y] ?? 99) - (d[b.x + ',' + b.y] ?? 99) || a.d - b.d)[0]; if (o && o.d) { ev.push({ t: 'move', id: u.id, path: pathTo(o), quick: 1 }); u.x = o.x; u.y = o.y; } }
    u.moved = u.done = true; vision(S, ev);
  }
  if (exitCheck(S, ev)) return ev; L.moved = true; if (!L.done) finish(S, L, ev); else step(S, ev); return ev;
}
const threat = S => S.units.some(u => u.side !== 'hero' && u.awake && known(S, u) && active(S).some(h => cheb(h, u) <= 8));
function field(S, c, by) { const d = { [c.x + ',' + c.y]: 0 }, q = [[c.x, c.y]]; while (q.length) { const [x, y] = q.shift(); for (const [a, b] of N4) { const k = (x + a) + ',' + (y + b); if (d[k] != null || !(walk(tile(S, x + a, y + b)) || (by && dug(S, by, x + a, y + b)))) continue; d[k] = d[x + ',' + y] + 1; q.push([x + a, y + b]); } } return d; }

// ---------- 적의 차례 ----------
function runBeat(S, b, ev) {
  ev.push({ t: 'beat', n: b });
  for (const id of S.units.filter(u => !isHero(u) && u.awake && u.beat === b).map(u => u.id)) { const u = get(S, id); if (u && S.phase === 'play') mob(S, u, ev); }
  if (S.phase === 'play') lost(S, ev);
}
function mob(S, u, ev, again) {
  if (u.stun) { u.stun = 0; ev.push({ t: 'say', s: def(u).name + ': 얼이 빠져 움직이지 못한다' }); return; }
  const d = def(u), calm = u.kind === 'drake' && !u.mad;
  let F = S.units.filter(o => foe(u, o) && !o.hidden && (isHero(o) || o.awake || u.side === 'hero') && !(calm && bonded(o))); if (!F.length) return;
  if (u.side === 'hero' && !F.some(o => known(S, o))) return;
  if (d.boss && !again) u.turn = (u.turn || 0) + 1;
  if (d.twice && !again && u.turn % 2 === 0) { ev.push({ t: 'twice', id: u.id }); mob(S, u, ev, 1); if (get(S, u.id) && S.phase === 'play') mob(S, u, ev, 1); return; } // 쌍도끼: 잇달아 두 번 움직인다
  if (d.quake) { if (u.turn % 2 === 0 && F.some(o => inReach(S, u, o, 2))) { ev.push({ t: 'quake', id: u.id }); F.filter(o => inReach(S, u, o, 2)).forEach(o => { hurt(S, o, 3 + D.DIFF[S.diff].dmg, u, ev); }); return; } }
  if (d.cleave && u.turn % 2 === 0) { // 크게 휘두르기: 곁에 있는 모두를 가리지 않고 친다
    if (F.some(o => inReach(S, u, o, 1))) { ev.push({ t: 'cleave', id: u.id }); S.units.filter(o => o !== u && !o.caged && !o.down && inReach(S, u, o, 1)).forEach(o => hurt(S, o, 4 + D.DIFF[S.diff].dmg, u, ev)); return; }
  }
  if (d.bolt && u.turn % 2 === 0) { // 초록 번개: 표적과 그 둘레 한 칸을 모두 태운다
    const o = F.filter(o => inReach(S, u, o, 4)).sort((a, b) => (b.id === u.taunt) - (a.id === u.taunt) || a.hp - b.hp)[0];
    if (o) { const c = { x: o.x, y: o.y }; u.taunt = 0; ev.push({ t: 'bolt', id: u.id, x: c.x, y: c.y }); S.units.filter(q => q !== u && !q.caged && !q.down && inReach(S, c, q, 1)).forEach(q => hurt(S, q, 3 + D.DIFF[S.diff].dmg, u, ev)); return; }
  }
  if (d.rally && u.turn % 2 === 0) { // 연설: 제 패거리를 한 번 더 움직인다. 곁에 아무도 없으면 하나를 부른다
    const mine = S.units.filter(o => o !== u && o.side === u.side && !def(o).boss && o.awake && cheb(o, u) <= 5).map(o => o.id); ev.push({ t: 'rally', id: u.id });
    if (mine.length) { for (const id of mine.slice(0, 3)) { const o = get(S, id); if (o && S.phase === 'play') mob(S, o, ev); } }
    else { const s = spotNear(S, u, { x: 4, y: u.y + 4 }); if (s) { const m = spawn(S, 'gob', s.x, s.y, { awake: true, gang: u.gang }); ev.push({ t: 'spawn', id: m.id }); } }
    return;
  }
  if (d.rune && u.turn % 2 === 0) { // 룬 망치: 곁을 치고, 보이는 이들의 머리 위 천장에 금을 낸다
    const near = F.filter(o => inReach(S, u, o, 5));
    if (near.length) { ev.push({ t: 'rune', id: u.id }); near.forEach(o => { if (!S.mark.some(p => p.x === o.x && p.y === o.y)) S.mark.push({ x: o.x, y: o.y }); }); near.filter(o => cheb(o, u) <= 2).forEach(o => hurt(S, o, 2 + D.DIFF[S.diff].dmg, u, ev)); return; }
  }
  if (d.drill && u.turn % 2 === 0) { // 드릴 돌파: 한 방향 다섯 칸을 기둥째로 뚫는다
    const R = N4.map(([dx, dy]) => { const l = []; for (let i = 1; i <= 5; i++) { const x = u.x + dx * i, y = u.y + dy * i, c = tile(S, x, y); if (x < 0 || x >= W || y < 1 || y > S.H - 2 || (solid(c) && !'#R'.includes(c))) break; l.push({ x, y }); } return { l, h: F.filter(o => l.some(p => p.x === o.x && p.y === o.y)) }; }).filter(r => r.h.length).sort((a, b) => b.h.length - a.h.length || a.h[0].hp - b.h[0].hp)[0];
    if (R) { for (const p of R.l) if ('#R'.includes(tile(S, p.x, p.y))) setTile(S, p.x, p.y, '.'); ev.push({ t: 'drill', id: u.id, tiles: R.l }); R.h.forEach(o => hurt(S, o, 3 + D.DIFF[S.diff].dmg, u, ev)); return; }
  }
  if (d.pierce && u.turn % 2 === 0) { // 꿰뚫는 화살: 표적과 그 사이에 선 모두를 맞힌다
    const R = F.filter(o => inReach(S, u, o, d.reach)).map(o => { const n = cheb(o, u), on = [...Array(n)].map((_, i) => [Math.round(u.x + (o.x - u.x) * (i + 1) / n), Math.round(u.y + (o.y - u.y) * (i + 1) / n)]); return { o, h: F.filter(q => on.some(([x, y]) => q.x === x && q.y === y)) }; }).sort((a, b) => (b.o.id === u.taunt) - (a.o.id === u.taunt) || b.h.length - a.h.length || a.o.hp - b.o.hp)[0];
    if (R) { u.taunt = 0; ev.push({ t: 'pierce', id: u.id, x: R.o.x, y: R.o.y }); R.h.forEach(o => hurt(S, o, 3 + D.DIFF[S.diff].dmg, u, ev)); return; }
  }
  if (d.sweep && u.turn % 2 === 0) { // 왕의 대검: 앞쪽 두 칸 깊이, 세 칸 너비를 휩쓸고 한 칸 밀어낸다
    const R = N4.map(([dx, dy]) => { const l = []; for (let i = 1; i <= 2; i++) for (let k = -1; k <= 1; k++) l.push({ x: u.x + dx * i + dy * k, y: u.y + dy * i + dx * k }); return { dx, dy, l, h: F.filter(o => l.some(p => p.x === o.x && p.y === o.y) && clear(S, u, o)) }; }).filter(r => r.h.length).sort((a, b) => b.h.some(o => o.id === u.taunt) - a.h.some(o => o.id === u.taunt) || b.h.length - a.h.length)[0];
    if (R) { u.taunt = 0; ev.push({ t: 'sweep', id: u.id, tiles: R.l.filter(p => tile(S, p.x, p.y) !== '#') }); for (const o of R.h.sort((a, b) => cheb(b, u) - cheb(a, u))) { hurt(S, o, 4 + D.DIFF[S.diff].dmg, u, ev); if (get(S, o.id) && !o.down) shove(S, o, R.dx, R.dy, 1, u, ev); } return; }
  }
  if (d.ram && u.turn % 2 === 0 && !u.root) { // 돌진: 직선 끝의 상대를 들이받아 민다
    const R = N4.map(([dx, dy]) => ({ dx, dy, h: line(S, u, dx, dy, 5) })).filter(r => r.h && r.h.i > 1 && F.includes(r.h.o) && [...Array(r.h.i - 1)].every((_, i) => walk(tile(S, u.x + r.dx * (i + 1), u.y + r.dy * (i + 1))))).sort((a, b) => (b.h.o.id === u.taunt) - (a.h.o.id === u.taunt) || a.h.o.hp - b.h.o.hp)[0];
    if (R) { const p = [[u.x, u.y]], o = R.h.o; for (let i = 1; i < R.h.i; i++) { u.x += R.dx; u.y += R.dy; p.push([u.x, u.y]); } u.taunt = 0; ev.push({ t: 'ram', id: u.id }, { t: 'move', id: u.id, path: p, fast: 1 }); hurt(S, o, 4 + D.DIFF[S.diff].dmg, u, ev); if (get(S, o.id) && !o.down) shove(S, o, R.dx, R.dy, 2, u, ev); return; }
  }
  const tg = u.taunt && F.find(o => o.id === u.taunt); u.taunt = 0; if (tg) F = [tg];
  const R = u.root ? { a: { x: u.x, y: u.y, d: 0 } } : reach(S, u, d.move), spots = Object.values(R).filter(n => !n.occ || !n.d), dm = stat(S, u, 'dmg'); u.root = 0;
  let best = null;
  for (const o of F) for (const n of spots) {
    if (!inReach(S, n, o, d.reach)) continue; const dist = cheb(n, o); const v = (o.kind === 'horde' ? 100 : 0) + (o.hp <= dealt(S, o, dm) ? 30 : 0) - o.hp - (cheb(u, o)) * 2 + (d.reach > 2 ? dist * 1.5 : 0) - n.d * .3 + (d.boss && tile(S, n.x, n.y) === 'Y' ? 3 : 0);
    if (!best || v > best.v) best = { o, n, v };
  }
  const go = n => { if (n.d) { const p = pathTo(n), D2 = p.filter(([x, y]) => !walk(tile(S, x, y))); D2.forEach(([x, y]) => setTile(S, x, y, '.')); if (D2.length) ev.push({ t: 'dig', id: u.id, tiles: D2 }); ev.push({ t: 'move', id: u.id, path: p }); u.x = n.x; u.y = n.y; } };
  if (best) { go(best.n); ev.push({ t: 'swing', id: u.id, x: best.o.x, y: best.o.y, shot: d.reach > 2 ? 1 : 0 }); hurt(S, best.o, dm, u, ev); if (d.web && get(S, best.o.id) && !best.o.down) { best.o.root = isHero(best.o) ? 2 : 1; ev.push({ t: 'web', id: best.o.id }); }
    if (d.knock && get(S, best.o.id) && !best.o.down) { let ax = best.o.x - u.x, ay = best.o.y - u.y; if (Math.abs(ax) >= Math.abs(ay)) ay = 0; else ax = 0; shove(S, best.o, Math.sign(ax), Math.sign(ay), 1, u, ev); } return; }
  if (d.move && spots.length > 1) { let c = null; for (const o of F) { const f = field(S, o, u); for (const n of spots) { let q = 99; for (const [a, b] of N4.concat([[0, 0]])) q = Math.min(q, f[(n.x + a) + ',' + (n.y + b)] ?? 99); if (!c || q < c.q || (q === c.q && n.d < c.n.d)) c = { q, n }; } } if (c && c.q < 40) go(c.n); }
}
const BACK = 6; // 왕의 부름에 돌아온 넷의 체력
function lost(S, ev) { const L = get(S, S.leader); if (L.caged || !active(S).length) { S.phase = 'lost'; ev.push({ t: 'lost' }); } }
function nextRound(S, ev) {
  for (const h of heroes(S)) if (h.down) { h.down--; if (!h.down) { placeCage(S, h); ev.push({ t: 'caged', id: h.id }, { t: 'say', s: def(h).name + '가 포로로 끌려갔다. 우리를 찾아 구해야 한다' }); } }
  if (hot(S)) { const V = S.units.filter(u => tile(S, u.x, u.y) === 'v' && (isHero(u) ? !u.down : u.awake || u.side === 'hero')); if (S.map.some(r => r.includes('v'))) ev.push({ t: 'vent' }); V.forEach(u => hurt(S, u, 3, null, ev, true)); }
  const ZP = zaps(S); if (ZP.length) { ev.push({ t: 'zap', list: ZP.map(z => { const u = get(S, z.id); return { x: z.x, y: z.y, a: u.x, b: u.y }; }) }); ZP.forEach(z => { const u = get(S, z.id); if (u) hurt(S, u, 2, null, ev, true); }); }
  if (rocks(S).length) collapse(S, ev);
  if (S.phase !== 'play') return; lost(S, ev); if (S.phase !== 'play') return;
  for (const u of S.units.slice()) { if (u.life) { u.life--; if (!u.life) { S.units = S.units.filter(x => x !== u); ev.push({ t: 'leave', id: u.id }); continue; } }
    if (u.stay) { u.stay--; if (!u.stay) { S.units = S.units.filter(x => x !== u); ev.push({ t: 'leave', id: u.id }, { t: 'say', s: '드워프 추격자가 위층으로 물러갔다' }); } } }
  for (const h of heroes(S)) { h.moved = h.acted = h.done = false; h.hidden = 0; if (h.root) h.root--; for (const k in h.cds) if (h.cds[k]) h.cds[k]--; }
  if (S.quiet && S.noise) { S.noise--; } S.quiet = true;
  S.round++; S.stats.rounds++; S.beat = 0; ev.push({ t: 'round', n: S.round });
  if (D.STAGES[S.stage].cave) crack(S, ev); else { S.fall = S.mark || []; S.mark = []; }
  let rose = false;
  for (const B of S.units.filter(u => def(u).boss)) if (!B.called && B.hp <= B.max / 2) { B.called = 1; rose = true; for (const k of def(B).call) { const s = musterSpot(S, B); if (s) { S.seen[s.y * W + s.x] = true; const m = spawn(S, k, s.x, s.y, { awake: true, ...(B.gang != null && { gang: B.gang }), ...(def(B).last && { hp: BACK, max: BACK, called: 1 }) }); ev.push({ t: 'spawn', id: m.id }); } } ev.push({ t: 'say', s: def(B).cry }); }
  if (!D.STAGES[S.stage].cave && !rose && S.noise >= 10) dwarf(S, ev); // 부름과 추격자가 한꺼번에 겹치지 않게 한 라운드 미룬다
  vision(S, ev);
}
// 갱도: 예고된 자리에 바위가 떨어진다. 빈칸에는 돌무더기가 남아 길과 시야를 막는다
function collapse(S, ev) {
  const F = rocks(S).filter(p => walk(tile(S, p.x, p.y)) && tile(S, p.x, p.y) !== 'X'); S.fall = []; if (!F.length) return; ev.push({ t: 'rocks', tiles: F });
  for (const p of F) { const u = at(S, p.x, p.y); setTile(S, p.x, p.y, u ? '.' : 'R'); if (u && !u.down) hurt(S, u, 4, null, ev, true); }
}
// 새 라운드에 무너질 자리를 정한다. 소란이 클수록 많고, 10이 되면 한꺼번에 무너진다
function crack(S, ev) {
  const big = S.noise >= 10, A = active(S), c = []; S.fall = (S.mark || []).slice(); S.mark = [];
  for (let y = 0; y < S.H; y++) for (let x = 0; x < W; x++) if (S.seen[y * W + x] && (tile(S, x, y) === 'f' || (big && tile(S, x, y) === '.')) && A.some(h => cheb(h, { x, y }) <= (big ? 2 : 4)) && !S.fall.some(p => p.x === x && p.y === y)) c.push({ x, y });
  S.fall.push(...shuffle(S, c).slice(0, big ? 9 : 1 + Math.ceil(S.noise / 3))); if (big) { S.noise = 4; ev.push({ t: 'big' }); }
}
function dwarf(S, ev) {
  S.noise = 4; const guard = D.STAGES[S.stage].guard; if (guard && S.dwarfs >= 1) return; if (S.units.filter(u => u.stay).length >= 2) return;
  const A = active(S), c = []; for (let y = 0; y < S.H; y++) for (let x = 0; x < W; x++) if (freeAt(S, x, y) && tile(S, x, y) !== 'X') { const m = Math.min(...A.map(h => cheb(h, { x, y }))); if (m >= 5 && m <= 7) c.push({ x, y }); }
  const E = S.units.filter(u => (u.side === 'rebel' || isGang(u)) && u.awake), f = c.sort((p, q) => Math.min(9, ...E.map(e => cheb(e, p))) - Math.min(9, ...E.map(e => cheb(e, q)))); if (!f.length) return;
  if (guard) { const p = pick(S, f), u = spawn(S, guard[S.dwarfs++ % guard.length], p.x, p.y, { awake: true }); S.seen[u.y * W + u.x] = true; ev.push({ t: 'spawn', id: u.id }, { t: 'dwarf', id: u.id }); return; }
  const u = spawn(S, S.dwarfs++ % 2 ? 'xbow' : 'axes', f[0].x, f[0].y, { awake: true, stay: 5 }); S.seen[u.y * W + u.x] = true; ev.push({ t: 'spawn', id: u.id }, { t: 'dwarf', id: u.id });
}
// 지금 이대로 두면 다음 반응에서 무슨 일이 생기는지 미리 본다
function preview(S) { if (S.phase !== 'play' || S.beat >= 3) return []; const C = clone(S), ev = []; runBeat(C, C.beat + 1, ev); return ev; }
const untilBeat = S => { const A = active(S), n = A.length, d = A.filter(h => h.done).length, q = [Math.ceil(n / 3), Math.ceil(n * 2 / 3), n][S.beat]; return Math.max(0, (q || 0) - d); };

// ---------- 구역 사이 ----------
// 지닐 수 있는 수는 난이도마다 다르다(DIFF의 bag). 가득 찼으면 drop을 버려야 r을 얻는다. r이 없으면 상자의 물건을 두고 간다
const bag = S => D.DIFF[S.diff].bag, full = S => S.relics.length >= bag(S);
function takeRelic(S, r, drop) {
  if (!S.offer) return false; if (!r) { S.offer = null; return true; }
  if (!S.offer.includes(r) || (full(S) && !has(S, drop))) return false;
  const hide = n => heroes(S).forEach(h => { h.max += n; if (h.hp) h.hp = n > 0 ? h.hp + n : Math.min(h.hp, h.max); });
  if (full(S)) { S.relics.splice(S.relics.indexOf(drop), 1); if (drop === 'hide') hide(-2); }
  S.relics.push(r); S.offer = null; if (r === 'hide') hide(2); return true;
}
const toLearn = S => Math.min(2, S.squad.filter(k => !S.unlocked.includes(D.HEROES[k].extra)).length);
function camp(S, skills) { // 두 명의 새 능력을 고르고 다음 구역으로
  if (S.phase !== 'camp' || skills.length !== toLearn(S)) return false; S.unlocked.push(...skills); S.zone++;
  for (const h of heroes(S)) if (!h.caged) h.hp = Math.min(h.max, h.hp + 8); buildZone(S); return true;
}
// 예전 저장을 지금 형식으로 옮긴다
function upgrade(S) { if (S && S.v === 2) { S.v = 3; S.squad = D.FIRST.slice(); S.leader = 'lord'; }
  if (S && !S.stage) S.stage = 'cave'; if (S && !S.fall) { S.fall = []; S.mark = []; }
  for (const u of (S && S.units) || []) { if (u.kind === 'fire') u.kind = 'drake'; if (u.img === 'dr_fire') u.img = 'dr_horn'; if (u.kind === 'bighorn') u.img = 'dr_big'; if (u.img === 'gob_dagger') u.img = u.kind === 'horde' ? 'gob_ally' : 'gob_sword'; }
  return S && S.v === 3 ? S : null; }
root.ENGINE = { zaps, isGang, rocks, risky, zone, zones, hot, toLearn, upgrade, bonded, W, newGame, moves, targets, move, act, end, endAll, together, threat, preview, untilBeat, takeRelic, bag, full, camp, clone, get, at, tile, isHero, heroes, active, def, stat, clear, skillsOf, usable, known, armor, banners, cheb };
})(typeof window === 'undefined' ? globalThis : window);
