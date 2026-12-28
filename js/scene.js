// 대화 장면. TALK(대사)와 DATA(이름, 색)를 화면에 올린다.
(function () {
const $ = s => document.querySelector(s), SIDE = { rebel: '#ff6a5e', wild: '#f0a63a', dwarf: '#4fd0ea', hero: '#f2d24a' };
let at = 0, lines = [], done = null, timer = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const who = k => DATA.MOBS[k] || DATA.CAST[k];
const pic = l => l.foe ? who(l.who).img[0] : l.who;
function show() {
  // 말하는 이가 바뀔 때마다 좌우를 번갈아 선다. 새 화면(cut)이 열리면 무대를 비운다
  let side = [null, null], now = 1, last = null;
  for (const l of lines.slice(0, at + 1)) { if (l.cut) { side = [null, null]; now = 1; last = null; } if (!l.who || l.who === last) { if (l.who) side[now] = l; continue; } const k = side.findIndex(s => s && s.who === l.who); now = k >= 0 ? k : 1 - now; side[now] = l; last = l.who; }
  const l = lines[at], h = l.who && (l.foe ? who(l.who) : DATA.HEROES[l.who]);
  ['#sl', '#sr'].forEach((q, i) => { const e = $(q), s = side[i]; e.hidden = !s; e.className = (l.who && i === now ? 'on' : '') + (s && (s.hid || (s.foe && who(s.who).dark)) ? ' hid' : ''); const u = s && `img/${pic(s)}.webp`; if (s && e.getAttribute('src') !== u) e.src = u; });
  const box = $('#line'); box.className = l.who ? '' : 'tell'; box.style.setProperty('--c', h ? h.color || SIDE[h.side] : '#fff');
  $('#line h2').textContent = h ? (l.hid ? '???' : h.name) : ''; $('#line p').textContent = l.text; $('#line span').textContent = `${at + 1}/${lines.length}`;
  $('#tprev').disabled = !at; $('#tnext').textContent = at === lines.length - 1 ? (lines.end || '계속한다') : '다음';
  document.querySelectorAll('#cast img').forEach(e => e.classList.toggle('on', e.dataset.k === l.who));
  clearTimeout(timer); $('#talk').classList.remove('shake'); if (l.shake && !calm) { void $('#talk').offsetWidth; $('#talk').classList.add('shake'); timer = setTimeout(() => $('#talk').classList.remove('shake'), 420); }
}
function finish() { $('#talk').hidden = true; const f = done; done = null; if (f) f(); }
function next() { if (at < lines.length - 1) { at++; show(); } else finish(); }
function prev() { if (at) { at--; show(); } }
// part: 0~2는 그 구역에 들어가기 전, 3은 맵을 깬 뒤
window.playTalk = function (squad, stage, part, after) {
  $('#cave').src = `img/${stage}.webp`; lines = TALK.scene(squad, stage, part); lines.end = part < 3 ? '들어간다' : '계속한다'; at = 0; done = after;
  for (const l of lines) if (l.who) new Image().src = `img/${pic(l)}.webp`; // 다음 얼굴이 늦지 않게 미리 받아 둔다
  for (const id of ['#title', '#muster', '#game']) $(id).hidden = true; $('#talk').hidden = false;
  $('#cast').innerHTML = squad.map(k => `<img data-k="${k}" alt="" src="img/${k}_t.webp" style="--c:${DATA.HEROES[k].color}">`).join('');
  show(); $('#tnext').focus({ preventScroll: true });
};
$('#tnext').onclick = next; $('#stage').onclick = next; $('#tprev').onclick = prev; $('#tskip').onclick = finish;
addEventListener('keydown', e => { if ($('#talk').hidden) return; if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); if (e.key === 'Escape') finish(); });
})();
