{
const E = ENGINE, D = DATA, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KEY = 'sanseong-v2', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let S = null, zoneStart = null, sel = null, mode = null, busy = false, undo = [], T = 48, cur = null, look = null, tips = store.get(KEY + '-tips') || {}, sound = store.get(KEY + '-snd') !== false;
const wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));

// ---------- 소리 ----------
let ac; function beep(f, d = .08, type = 'square', to = f, v = .05) { if (!sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(to, n + d); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + d); o.connect(g).connect(ac.destination); o.start(); o.stop(n + d); } catch {} }

// ---------- 첫 화면 ----------
// ready: 지금 할 수 있는 맵. last: 나머지 맵을 모두 한 번씩 깨기 전에는 이름도 설명도 숨긴다
const MAPS = [
  { id: 'cave', name: '버섯굴', desc: '덫과 어둠의 첫 전장', ready: 1 },
  { id: 'nest', name: '드래곤 둥지', desc: '굶주린 드래곤이 떠도는 곳', ready: 1 },
  { id: 'orcs', name: '오크 소굴', desc: '서로 미워하는 반란 두목들', ready: 1 },
  { id: 'mine', name: '무너지는 갱도', desc: '드워프가 파고 내려온다', ready: 1 },
  { id: 'hall', name: '드워프 왕의 홀', desc: '드워프 왕과의 마지막 결전', ready: 1, last: 1 }];
const cleared = () => store.get(KEY + '-clear') || [];
function clearMap(id) { const c = cleared(); if (!c.includes(id)) store.set(KEY + '-clear', c.concat(id)); }
const opened = () => { const c = cleared(); return MAPS.every(m => m.last || c.includes(m.id)); }; // 마지막 맵이 드러났는가
const foes = () => D.FOES.concat(D.LAST_FOES.filter(k => opened() || dex.includes(k)));
function showMaps() {
  const c = cleared(), open = opened(), was = $('#pick input:checked');
  $$('#pick label').forEach(n => n.remove()); $('#pick').insertAdjacentHTML('beforeend', MAPS.filter(m => m.ready && (open || !m.last)).map((m, i) => `<label><input type="radio" name="m" id="m-${m.id}" value="${m.id}" ${(was ? was.value === m.id : !i) ? 'checked' : ''}><b>${m.name}</b>${m.desc}</label>`).join(''));
  $('#maps').innerHTML = MAPS.map(m => m.last && !open ? '<li><b>???</b>??????</li>' : `<li class="${m.ready ? 'on' : ''}"><b>${m.name}</b>${m.desc}<br>${!m.ready ? '아직 만들지 않았다' : c.includes(m.id) ? '한 번 이상 깼다' : '지금 할 수 있다'}</li>`).join('');
}
$('#diff').insertAdjacentHTML('beforeend', Object.entries(D.DIFF).map(([k, d]) => `<label><input type="radio" name="d" id="d-${k}" value="${k}" ${k === 'normal' ? 'checked' : ''}><b>${d.name}</b>${d.desc}</label>`).join(''));
const picked = () => party ? party.next : isCamp() ? 'cave' : $('#pick input:checked').value;
const toward = n => n + ((n.charCodeAt(n.length - 1) - 44032) % 28 % 8 ? '으로' : '로');
// ---------- 캠페인 ----------
// 캠페인은 한 판과 따로 저장한다. S.camp.log에 깬 맵의 기록이 차례로 쌓인다
const CKEY = KEY + '-camp', ROUTE = MAPS.map(m => m.id), slot = () => S.camp ? CKEY : KEY;
const campSave = () => { const c = store.get(CKEY); return c && c.S && c.S.camp ? c : null; };
let party = null; // 막간에서 다음 맵으로 떠날 다섯을 고르는 중이면 {next}
const isCamp = () => $('#mode-camp').checked;
function modeShow() { $('#pick').hidden = isCamp(); store.set(KEY + '-mode', isCamp() ? 'camp' : 'one'); }
$(store.get(KEY + '-mode') === 'one' ? '#mode-one' : '#mode-camp').checked = true; $$('#mode input').forEach(e => e.onchange = modeShow);
const ends = () => store.get(KEY + '-end') || [], sawEnd = k => { if (!ends().includes(k)) store.set(KEY + '-end', ends().concat(k)); };
const ENDS = { good: ['굿 엔딩', '아흐트베르크의 전쟁군주', 3], bad: ['배드 엔딩', '불 꺼진 산성', 4] };
$('#ends').onclick = () => dlg(`<h2>엔딩 다시 보기</h2><div class="pick">${Object.keys(ENDS).map(k => ends().includes(k) ? `<button data-a="${k}"><b>${ENDS[k][0]}</b>${ENDS[k][1]}</button>` : '<button disabled><b>???</b>아직 보지 못했다</button>').join('')}</div><div class="row"><button data-a="x">닫는다</button></div>`, a => { shut(); if (ENDS[a]) playTalk(squad.length === 5 ? D.ORDER.filter(k => squad.includes(k)) : D.FIRST, 'hall', ENDS[a][2], () => { $('#talk').hidden = true; title(); }); });
const routeList = (log, now) => `<ol class="route">${ROUTE.map((id, i) => { const g = log[i], m = MAPS[i], n = m.last && !opened() ? '???' : m.name; return `<li class="${g ? 'ok' : i === now ? 'now' : ''}"><b>${i + 1}. ${n}</b><span>${g ? `${g.rounds}라운드, 쓰러뜨린 적 ${g.kills}, 동료가 쓰러진 횟수 ${g.downs}` : i === now ? '다음 싸움터' : ''}</span></li>`; }).join('')}</ol>`;
const sum = (log, k) => log.reduce((a, g) => a + g[k], 0);
function restDlg() { // 맵과 맵 사이의 막간
  const log = S.camp.log, nx = D.STAGES[S.stage].next, [a, , c] = WON[S.stage](), k = S.relics.length;
  dlg(`<p class="tag">캠페인 막간 ${log.length}/5</p><h2>${a}</h2><p>${c}</p>${routeList(log, log.length)}<p>훔친 물건 ${k}개와 배운 능력 ${S.unlocked.length}개를 그대로 가져간다. 떠나기 전에 다섯을 다시 고를 수 있다.</p><div class="row"><button data-a="n" class="big">다섯을 정하고 ${toward(D.STAGES[nx].name)} 떠난다</button><button data-a="t">첫 화면으로</button></div>`, b => { shut(); if (b === 't') { title(); return; } party = { next: nx }; squad = S.squad.slice(); $('#game').hidden = true; muster(); }, true);
}
function goodDlg() {
  sawEnd('good'); const c = S.camp, log = c ? c.log : null;
  dlg(`<div class="look"><img alt="" src="img/lord.webp"><div><p class="tag">굿 엔딩</p><h2>${ENDS.good[1]}</h2><p>${WON.hall()[2]}</p>${c ? `<p><b>캠페인을 끝까지 마쳤다.</b> 모두 ${sum(log, 'rounds')}라운드, 쓰러뜨린 적 ${sum(log, 'kills')}, 동료가 쓰러진 횟수 ${sum(log, 'downs')}.</p>${routeList(log, -1)}` : tally()}<div class="row"><button data-a="t" class="big">첫 화면으로</button></div></div></div>`, () => { shut(); store.set(slot(), null); title(); }, true);
}
function badDlg() {
  sawEnd('bad'); dlg(`<p class="tag">배드 엔딩</p><h2>${ENDS.bad[1]}</h2><p>산성의 등불이 모두 꺼졌다. 위층에서는 밤새 장부를 넘기는 소리가 들렸다. 버섯굴에는 다시 물방울 소리만 남았고, 메아리는 세 번씩 돌아왔다.</p>${tally()}<div class="row"><button data-a="r" class="big">왕좌 앞에서 다시 싸운다</button><button data-a="t">첫 화면으로</button></div>`, a => { shut(); retry(); if (a === 't') title(); }, true);
}
$('#campgo').onclick = () => { const s = campSave(); S = E.upgrade(s.S); zoneStart = E.upgrade(s.Z); open(); };
function title() { party = null; modeShow(); { const c = campSave(); $('#campgo').hidden = !c; if (c) $('#campgo').textContent = `캠페인 이어서 하기 (${Math.min(5, c.S.camp.log.length + 1)}/5)`; $('#ends').hidden = !ends().length; } $('#game').hidden = true; $('#muster').hidden = true; $('#dex').hidden = true; $('#title').hidden = false; showMaps(); const s = store.get(KEY); $('#resume').hidden = !(s && s.S && [2, 3].includes(s.S.v) && s.S.phase !== 'won'); }
// ---------- 적 도감 ----------
// 한 번이라도 눈으로 본 적의 종류를 적어 둔다. 판을 새로 시작해도 남는다
let dex = (store.get(KEY + '-dex') || []).filter(k => D.FOES.concat(D.LAST_FOES, Object.values(D.UP)).includes(k)), foe = null, dexFrom = null;
const SIDE = { rebel: '불복종 무리', wild: '산성 아래의 야생', dwarf: '드워프 왕의 군세' };
const upFrom = k => Object.keys(D.UP).find(a => D.UP[a] === k), book = k => D.MOBS[dex.includes(D.UP[k]) ? D.UP[k] : k]; // 두 추격자는 홀에서 만나면 병종 설명이 그들의 이야기로 바뀐다
function meet() { const n = [...new Set(S.units.filter(u => (D.FOES.concat(D.LAST_FOES).includes(u.kind) || upFrom(u.kind)) && u.side !== 'hero' && E.known(S, u)).flatMap(u => upFrom(u.kind) ? [u.kind, upFrom(u.kind)] : [u.kind]))].filter(k => !dex.includes(k)); if (n.length) { dex.push(...n); store.set(KEY + '-dex', dex); } }
function openDex(from) { dexFrom = from; if (!dex.includes(foe)) foe = foes().find(k => dex.includes(k)) || D.FOES[0]; $(from).hidden = true; $('#dex').hidden = false; $('#dex').scrollTo(0, 0); showDex(); $('#dback').focus({ preventScroll: true }); }
function closeDex() { $('#dex').hidden = true; $(dexFrom).hidden = false; if (dexFrom === '#game') { resize(); focusOn(E.get(S, sel) || E.get(S, S.leader), true); } }
function showDex(look = 0) {
  const d = book(foe), on = dex.includes(foe), all = foes();
  $('#met').textContent = `${all.filter(k => dex.includes(k)).length}/${all.length}`;
  $('#kinds').innerHTML = all.map(k => { const m = book(k), ok = dex.includes(k), n = ok ? m.name : '아직 만나지 못한 적'; return `<button data-k="${k}" style="--c:${COL[m.side]}" class="${ok ? 'in' : 'dark'}" aria-pressed="${k === foe}" aria-label="${n}"><img alt="" src="img/${m.img[0]}_t.webp"><span>${ok ? n : '?'}</span></button>`; }).join('');
  $('#foe').innerHTML = on ? `<img alt="${d.name}" src="img/${d.img[look]}.webp"><div><h2>${d.name}</h2><p class="role">${SIDE[d.side]}</p><p class="nums"><span>체력 <b>${d.hp}</b></span><span>이동 <b>${d.move}</b></span><span>피해 <b>${d.dmg}</b></span><span>사거리 <b>${d.reach}</b></span>${d.armor ? `<span>갑옷 <b>${d.armor}</b></span>` : ''}</p>${d.img.length > 1 ? `<div class="row">${d.img.map((n, i) => `<button class="skin" data-i="${i}" aria-pressed="${i === look}" aria-label="${i + 1}번째 모습"><img alt="" src="img/${n}_t.webp"></button>`).join('')}</div>` : ''}<h3>${d.boss ? '이야기' : '특징'}</h3>${d.lore.map(p => `<p>${p}</p>`).join('')}<h3>싸우는 법</h3><p>${d.note}</p></div>`
    : `<img class="dark" alt="" src="img/${d.img[0]}.webp"><div><h2>아직 만나지 못했다</h2><p>어둠 속에 무언가 있다. 산성 어딘가에서 마주치면 그 이야기가 이곳에 적힌다.</p></div>`;
  $$('#kinds button').forEach(b => b.onclick = () => { foe = b.dataset.k; showDex(); $('#dex').scrollTo(0, 0); $(`#kinds [data-k=${foe}]`).focus({ preventScroll: true }); });
  $$('#foe .skin').forEach(b => b.onclick = () => { showDex(+b.dataset.i); $(`#foe [data-i="${b.dataset.i}"]`).focus({ preventScroll: true }); });
}
$('#dex1').onclick = () => openDex('#title'); $('#dback').onclick = closeDex;
addEventListener('keydown', e => { if (!$('#dex').hidden && e.key === 'Escape') closeDex(); });
// ---------- 출전 준비 ----------
let squad = (store.get(KEY + '-squad') || D.FIRST).filter(k => D.HEROES[k]), eye = 'lord'; if (squad.length > 5) squad = D.FIRST.slice();
const skillLine = k => { const h = D.HEROES[k]; return h.skills.map(a => `<li><b>${D.SKILLS[a].name}</b> ${D.SKILLS[a].desc}</li>`).join('') + `<li><b>${D.SKILLS[h.extra].name}</b> (배우는 능력) ${D.SKILLS[h.extra].desc}</li>`; };
function muster() {
  $('#title').hidden = true; $('#muster').hidden = false; const h = D.HEROES[eye], on = squad.includes(eye), lead = D.RANK.find(k => squad.includes(k));
  $('#faces').innerHTML = D.ORDER.map(k => `<button id="f-${k}" data-k="${k}" style="--c:${D.HEROES[k].color}" class="${squad.includes(k) ? 'in' : ''}" aria-pressed="${k === eye}"><img alt="" src="img/${k}_t.webp"><span>${D.HEROES[k].name}</span><small>${squad.includes(k) ? (k === lead ? '대장' : '출전') : '대기'}</small></button>`).join('');
  $('#who').innerHTML = `<img alt="${h.name}" src="img/${eye}.webp"><div><h2>${h.name}</h2><p class="role">${h.role}</p><p class="nums"><span>체력 <b>${h.hp}</b></span><span>이동 <b>${h.move}</b></span><span>피해 <b>${h.dmg}</b></span><span>사거리 <b>${h.reach}</b></span></p><button id="toggle" aria-pressed="${on}" ${!on && squad.length >= 5 ? 'disabled' : ''}>${on ? '남겨 둔다' : squad.length >= 5 ? '다섯이 모두 찼다. 먼저 한 명을 남겨 둔다' : '데려간다'}</button><h3>이야기</h3>${h.lore.map(p => `<p>${p}</p>`).join('')}<h3>싸우는 법</h3><p>${h.note}</p><ul class="help">${skillLine(eye)}</ul></div>`;
  $('#ready').innerHTML = squad.length === 5 ? `<b>다섯이 모였다.</b> 대장은 ${D.HEROES[lead].name}. 대장이 갇히면 진다.` : `<b>${squad.length}/5</b> ${5 - squad.length}명을 더 고른다.`; $('#depart').disabled = squad.length !== 5; $('#depart').textContent = `${toward(D.STAGES[picked()].name)} 들어간다`;
  $$('#faces button').forEach(b => b.onclick = () => { eye = b.dataset.k; muster(); $('#muster').scrollTo(0, 0); $('#f-' + eye).focus({ preventScroll: true }); });
  $('#toggle').onclick = () => { squad = on ? squad.filter(k => k !== eye) : squad.concat(eye); store.set(KEY + '-squad', squad); muster(); $('#toggle').focus({ preventScroll: true }); };
}
$('#start').onclick = () => { if (!isCamp() || !campSave()) return muster(); dlg('<h2>하던 캠페인이 있다</h2><p>새 캠페인을 시작하면 하던 캠페인의 기록은 지워진다. 한 판의 저장은 그대로 남는다.</p><div class="row"><button data-a="n" class="big">새로 시작한다</button><button data-a="x">그만둔다</button></div>', a => { shut(); if (a === 'n') muster(); }); };
$('#back').onclick = () => { if (!party) return title(); party = null; $('#muster').hidden = true; $('#game').hidden = false; restDlg(); };
$('#depart').onclick = () => { if (squad.length !== 5) return; if (party) { const n = party.next, c = S; party = null; begin(squad, n, c, c.diff, c.camp); } else begin(squad, picked(), null, null, isCamp() ? { log: [] } : null); };
function begin(q, stage, carry, diff, camp) { S = E.newGame(diff || $('#diff input:checked').value, (Math.random() * 2 ** 31) | 0, q, stage, carry); if (camp) S.camp = { log: camp.log.slice() }; zoneStart = E.clone(S); save(); playTalk(S.squad, S.stage, 0, () => open(true)); }
$('#resume').onclick = () => { const s = store.get(KEY); S = E.upgrade(s.S); zoneStart = E.upgrade(s.Z); open(); };
$('#help1').onclick = () => help();
function open(fresh) { $('#title').hidden = $('#muster').hidden = true; $('#game').hidden = false; $('#game').className = S.stage; sel = S.leader; mode = null; undo = []; look = null; cur = null; $('#units').innerHTML = ''; resize(); sync(); focusOn(E.get(S, S.leader), true); if (fresh) story(); after(); }
const save = () => store.set(slot(), { S, Z: zoneStart });

// ---------- 대화 상자 ----------
function dlg(html, on, lock) { const d = $('#dlg'); d.innerHTML = html; d.oncancel = e => { if (lock) e.preventDefault(); }; if (!d.open) d.showModal(); d.scrollTop = 0; d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => on(b.dataset.a, b)); }
const shut = () => $('#dlg').close();
const STORY = { cave: [
  ['잊힌 균사길', '버섯굴은 워로드가 어릴 때 숨어 살던 곳이다. 이곳의 덫도, 구덩이도, 터지는 버섯도 모두 워로드가 외우고 있다. 붉은 천을 두른 자들은 그걸 모른다.', '문을 여는 지렛대 두 개가 길 양쪽에 숨겨져 있다.'],
  ['도둑맞은 곳간', '문 너머는 겨울을 나려고 모아 둔 곳간이었다. 이제는 반란군이 제 것처럼 퍼먹고, 냄새를 맡은 새끼 드래곤과 거미까지 모여들었다.', '식량 세 더미를 되찾으면 배고픈 문지기들이 문을 열어 준다.'],
  ['반란의 모닥불', '붉은 깃발 아래 오크 하나가 앉아 있다. 워로드가 없는 사이 가장 먼저 등을 돌린 앞잡이다. 깃발이 서 있는 한 그의 졸개들은 겁을 모른다.', '깃발 두 개를 먼저 꺾으면 앞잡이의 갑옷이 벗겨진다.']], nest: [
  ['재투성이 비탈', '산성 아래의 뜨거운 바위 틈은 드래곤이 알을 품던 둥지다. 흩어진 새끼들은 본능대로 이곳까지 달려왔고, 붉은 천을 두른 자들이 뒤따라와 하나씩 우리에 가두었다.', '우리에 갇힌 새끼 셋을 구한다. 구한 새끼는 그 자리에서 함께 싸운다. 바닥의 붉은 틈은 두 라운드마다 불길을 뿜는다.'],
  ['빼앗긴 먹이터', '새끼들이 나눠 먹던 먹이터는 텅 비었다. 반란군이 자루째 빼돌려 쌓아 두었고, 굶주린 새끼들은 움직이는 것이면 무엇이든 물려고 한다.', '먹이 세 자루를 되찾는다. 배고픈 새끼들은 반란군도 가리지 않고 문다.'],
  ['큰뿔의 잠자리', '둥지 가장 깊은 곳에 뿔이 다 자란 드래곤이 버티고 서 있다. 새끼들에게 먹이를 모두 양보하고 혼자 굶은 탓에, 이제는 누가 친구인지도 알아보지 못한다.', '먹이 세 자루를 되찾을 때마다 큰뿔이 누그러진다. 지치면 죽지 않고 잠든다.']], orcs: [
  ['세 갈래 천막', '', '세 두목의 보물을 하나씩 훔친다. 셋이 모두 사라지면 세 패거리가 서로를 도둑으로 몰며 싸우기 시작하고, 그 틈에 문이 열린다.'],
  ['초록 수정의 굴', '', '초록 수정 셋을 깬다. 수정은 짝수 라운드가 끝날 때 3칸 안에서 가장 가까운 하나에게 번개를 친다. 적을 앞에 세우면 적이 맞는다. 테두리 색이 다른 적끼리는 서로 싸운다.'],
  ['세 두목의 모닥불', '', '초록 수정 셋을 깨면 세 두목의 갑옷이 모두 벗겨진다. 두목은 다른 두목에게 맞으면 그쪽부터 노린다. 끌고 밀어서 붙여 놓으면 저희끼리 싸운다.']], mine: [
  ['등불 갱도', '위층의 드워프들이 산성 아래로 갱도를 뚫고 있다. 들보마다 룬이 새겨졌고, 룬이 빛날 때마다 천장이 조금씩 무너진다. 드워프들은 등불을 따라 움직인다.', '등불 셋을 끄면 문지기가 살피러 나온다. 등불이 꺼지는 순간 둘레 3칸의 드워프는 얼이 빠져 다음 행동을 못 한다.'],
  ['끌려온 일꾼들', '갱도 깊은 곳에 노란 천 조각이 떨어져 있다. 산성에서 붙잡힌 부하들이 여기로 끌려와 돌을 나르고 있었다. 우리에 갇힌 채로도 노란 천은 벗지 않았다.', '붙잡힌 부하 셋을 구한다. 풀려난 부하는 그 자리에서 함께 싸운다.'],
  ['룬의 모루방', '망치 소리가 바로 앞에서 울린다. 늙은 룬로드가 모루 앞에 서서 마지막 룬을 새기고 있다. 저것이 끝나면 산성 아래로 통하는 길은 하나도 남지 않는다.', '룬 돌 세 개를 깨뜨릴 때마다 룬로드의 갑옷이 약해진다. 망치를 내리치면 우리가 서 있던 자리가 다음 라운드에 무너지니 반드시 비킨다.']], hall: [
  ['깃발의 회랑', '', '왕의 푸른 깃발 두 개를 내리면 두 추격자의 갑옷이 벗겨진다. 쌍도끼는 잇달아 두 번 움직이고, 석궁은 한 줄로 선 모두를 꿰뚫는다. 둥근 문양을 밟고 서면 받는 피해가 2 줄어든다.'],
  ['불꽃과 룬의 계단', '', '룬 돌 세 개를 깨면 둘의 갑옷에서 빛이 꺼진다. 드릴은 한 방향 다섯 칸을 기둥째로 뚫고, 룬 망치가 울리면 서 있던 자리가 다음 라운드에 무너진다. 줄지어 서지 말고 계속 움직인다.'],
  ['왕좌 앞', '', '황금 문장 세 개를 떼어 내면 왕의 갑옷이 벗겨진다. 대검은 앞쪽 두 칸을 넓게 휩쓴다. 왕의 체력이 절반이 되면 앞서 물러난 넷이 왕의 곁으로 돌아온다. 왕이 쓰러지면 싸움이 끝난다.']] };
function story() { const [a, , c] = STORY[S.stage][S.zone]; dlg(`<h2>${a}</h2><p><b>${c}</b></p><div class="row"><button data-a="go" class="big">움직인다</button></div>`, () => { shut(); tip('start'); }); }
function help() {
  dlg(`<h2>하는 법</h2><ul class="help">
  <li><b>한 라운드에 다섯 모두</b>가 이동 한 번, 행동 한 번을 한다. 순서는 마음대로다.</li>
  <li><b>적의 반응은 라운드마다 세 번</b>이다. 다섯이 모두 있으면 두 명, 네 명, 다섯 명이 마쳤을 때 온다. 적의 숫자표가 몇 번째 반응에 움직이는지 알려 준다.</li>
  <li><b>주사위는 없다.</b> 붉은 선과 숫자는 지금 멈추면 다음 반응에서 받을 피해다.</li>
  <li><b>정면으로 맞서지 않는다.</b> 가시로 끌고, 구덩이로 밀고, 포자버섯을 터뜨린다. 두목이 아닌 적은 구덩이에 빠지면 끝이다.</li>
  <li><b>공격은 벽을 뚫지 못한다.</b> 때리는 이와 맞는 이 사이를 곧게 이었을 때 벽, 닫힌 문, 돌무더기가 가리면 닿지 않는다. 둘레를 치는 기술과 수정의 번개, 터지는 버섯도 같다. 벽을 파는 광부와 엔지니어의 드릴만 예외다.</li>
  <li><b>불길 틈</b>은 드래곤 둥지의 바닥에 있다. 짝수 라운드가 끝날 때마다 솟아 그 위에 선 모두에게 피해 3을 준다. 환하게 달아오르면 이번 라운드다.</li>
  <li><b>패거리</b>는 오크 소굴에 있다. 테두리가 붉은색, 초록색, 보라색으로 갈린 적은 서로도 공격한다. 두목은 때린 두목을 먼저 노린다.</li>
  <li><b>초록 수정</b>은 짝수 라운드가 끝날 때 3칸 안에서 가장 가까운 하나에게 피해 2를 준다. 맞을 이에게는 "번개"라고 뜬다.</li>
  <li><b>낙석</b>은 무너지는 갱도에서 일어난다. 라운드가 시작될 때 붉은 테두리로 자리를 알려 주고, 그 라운드가 끝나면 떨어져 피해 4를 준다. 소란이 클수록 많이 무너진다. 빈자리에 남은 돌무더기는 길과 시야를 막으며, 손쓰기로 치울 수 있다.</li>
  ${opened() || (S && S.stage === 'hall') ? '<li><b>왕의 문양</b>은 드워프 왕의 홀 바닥에 있다. 밟고 선 이는 적이든 아군이든 받는 피해가 2 줄어든다. 적을 밀어내고 차지한다.</li>' : ''}
  <li><b>소란</b>이 10이 되면 드워프 추격자가 내려온다. 추격자는 반란군도 공격하니 일부러 부르는 것도 방법이다. 무너지는 갱도에서는 추격자 대신 천장이 한꺼번에 무너진다. 조용히 지낸 라운드에는 1씩 줄어든다.</li>
  <li><b>쓰러진 동료</b>는 곁에서 일으킨다. 세 라운드가 지나면 우리에 갇히고, 찾아가면 구할 수 있다. 대장이 갇히면 진다. 대장은 워로드, 워보스, 빅 보스 차례로 맡는다.</li>
  <li><b>교감</b>하는 이에게는 야생 새끼 드래곤이 먼저 덤비지 않는다. 우리가 때리면 그 드래곤은 교감을 잊는다.</li>
  <li><b>숨은 적</b>은 눈이 마주치기 전까지 가만히 있다. 야수는 편을 가리지 않는다.</li>
  <li><b>캠페인</b>은 다섯 맵을 차례로 이어 간다. 훔친 물건과 배운 능력이 끝까지 남고(물건은 난이도에 따라 모두, 세 개, 한 개까지), 맵 사이의 막간에서 다섯을 다시 고를 수 있다. 한 판과 따로 저장된다.</li>
  <li><b>저장</b>은 저절로 되고, 지면 그 구역의 처음부터 다시 한다.</li>
  <li>키보드에서는 1~5로 동료, Q W E R T로 행동, 방향키와 엔터로 칸, Z로 되돌리기, 스페이스로 마치기를 고른다.</li></ul>
  <div class="row"><button data-a="x">닫는다</button></div>`, shut);
}
$('#menu').onclick = () => dlg(`<h2>메뉴</h2><div class="row"><button data-a="x">계속한다</button><button data-a="h">하는 법</button><button data-a="b">적 도감</button><button data-a="d">대화 다시 보기</button><button data-a="s">소리 ${sound ? '끄기' : '켜기'}</button><button data-a="r">이 구역 처음부터</button><button data-a="t">첫 화면으로</button></div>${S.relics.length ? '<p><b>훔친 물건</b></p>' + S.relics.map(r => `<p>${D.RELICS[r].name}: ${D.RELICS[r].desc}</p>`).join('') : ''}`, a => { shut(); if (a === 'h') help(); if (a === 'b' && !busy) openDex('#game'); if (a === 'd' && !busy) playTalk(S.squad, S.stage, S.zone, () => open()); if (a === 's') { sound = !sound; store.set(KEY + '-snd', sound); } if (a === 'r' && !busy) retry(); if (a === 't' && !busy) title(); });
function retry() { S = E.clone(zoneStart); open(); save(); }
const TIPS = {
  start: '노란 칸을 누르면 고른 동료가 움직인다. 싸움이 없을 때는 "함께 이동"으로 모두 따라오게 할 수 있다.',
  wake: '적이 깨어났다. 붉은 선은 다음 반응에서 누가 누구를 치는지 보여 준다. 적을 누르면 자세히 볼 수 있다.',
  shroom: '빛나는 포자버섯은 치거나 적을 부딪히면 터진다. 둘레 한 칸 모두가 피해 3을 받으니 아군도 조심해야 한다.',
  noise: '소란이 커지고 있다. 10이 되면 드워프 추격자가 내려온다. 한 라운드를 조용히 보내면 줄어든다.',
  down: '동료가 쓰러졌다. 세 라운드 안에 곁으로 가서 "손쓰기"로 일으킨다.',
  vent: '바닥의 붉은 틈은 짝수 라운드가 끝날 때마다 불길을 뿜는다. 환하게 달아오르면 이번 라운드다. 그 위에 선 모두가 피해 3을 받으니 적을 밀어 넣기 좋다.',
  zap: '빛나는 초록 수정은 이번 라운드가 끝날 때 3칸 안에서 가장 가까운 하나에게 번개를 친다. "번개"라고 뜬 이가 맞는다. 적이 더 가까우면 적이 맞는다.',
  rocks: '붉은 테두리가 쳐진 자리는 이번 라운드가 끝나면 무너진다. 거기 서 있으면 피해 4를 받는다. 적도 똑같이 맞으니 밀어 넣기 좋다.',
  seal: '바닥의 둥근 문양을 밟고 서면 받는 피해가 2 줄어든다. 적도 똑같으니, 문양 위의 적은 밀거나 끌어내고 우리가 올라선다.',
  dex: '눈으로 본 적은 적 도감에 적힌다. 메뉴의 "적 도감"에서 그 적의 이야기를 읽을 수 있다.',
  web: '거미줄에 묶인 동료는 다음 이동을 할 수 없다. 라이더의 "태워 오기"를 배우면 끌어낼 수 있다.' };
function tip(k) { if (tips[k] || !$('#tip').hidden || $('#dlg').open) return; tips[k] = 1; store.set(KEY + '-tips', tips); $('#tip p').textContent = TIPS[k]; $('#tip').hidden = false; }
$('#tip button').onclick = () => $('#tip').hidden = true;

// ---------- 그리기 ----------
function resize() { if ($('#game').hidden) return; const w = $('#view').clientWidth; T = Math.max(40, Math.min(76, Math.floor(w / 8))); document.documentElement.style.setProperty('--t', T + 'px'); $('#board').style.height = T * S.H + 'px'; paint($('#floor'), S, T); $$('.u').forEach(e => place(e, +e.dataset.x, +e.dataset.y)); }
new ResizeObserver(() => { if (S) resize(); }).observe($('#view'));
const place = (e, x, y) => { e.dataset.x = x; e.dataset.y = y; e.style.transform = `translate(${x * T}px,${y * T}px)`; };
const el = id => document.getElementById('u-' + id);
const visible = u => E.isHero(u) || u.side === 'hero' || E.known(S, u);
const COL = { rebel: '#d1242f', wild: '#d98a1f', dwarf: '#1bb6d6', hero: '#f4f0e6', g0: '#e0342f', g1: '#35b545', g2: '#a652d8' };
const GANG = { g0: '대두목 패거리', g1: '주술사 패거리', g2: '선동꾼 패거리' };
function unitEl(u) {
  let e = el(u.id); if (!e) { e = document.createElement('div'); e.id = 'u-' + u.id; e.innerHTML = `<div class="f"><img alt="" src="img/${u.img}_t.webp"></div><div class="h"><i></i></div>`; $('#units').append(e); place(e, u.x, u.y); }
  return e;
}
function sync() {
  meet(); const ids = new Set(S.units.map(u => 'u-' + u.id)); $$('.u').forEach(e => { if (!ids.has(e.id)) e.remove(); });
  const pv = E.preview(S), dmg = {}, lines = [], C = {}; let foes = E.threat(S);
  S.units.forEach(u => C[u.id] = { x: u.x, y: u.y });
  for (const v of pv) if (v.t === 'hit' && v.src && C[v.id]) { const s = E.get(S, v.src); if (s && s.side !== 'hero' && E.known(S, s) && visible(E.get(S, v.id))) { dmg[v.id] = (dmg[v.id] || 0) + v.n; lines.push([C[v.src], C[v.id]]); } }
  $('#lines').innerHTML = '<defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" fill="#ff2b2b"/></marker></defs>' + lines.map(([a, b]) => { const f = [a.x + .5, a.y + .5, b.x + .5, b.y + .5].map(v => v * T), L = Math.hypot(f[2] - f[0], f[3] - f[1]) || 1, k = T * .42 / L; return `<line x1="${f[0] + (f[2] - f[0]) * k}" y1="${f[1] + (f[3] - f[1]) * k}" x2="${f[2] - (f[2] - f[0]) * k}" y2="${f[3] - (f[3] - f[1]) * k}" stroke="#ff2b2b" stroke-width="3" stroke-dasharray="7 4" marker-end="url(#ar)"/>`; }).join('');
  const zap = new Set(E.zaps(S).filter(z => S.seen[z.y * 8 + z.x]).map(z => z.id));
  for (const u of S.units) {
    const e = unitEl(u), d = E.def(u), H = E.isHero(u); place(e, u.x, u.y);
    e.className = 'u ' + (H ? 'hero' : 'mob') + (u.side === 'hero' ? ' ally' : '') + (d.boss ? ' boss' : '') + (u.done ? ' done' : '') + (u.down ? ' down' : '') + (u.caged ? ' caged' : '') + (u.id === sel ? ' sel' : '') + (u.hidden ? ' hid' : '') + (!H && !u.awake ? ' sleep' : '') + (visible(u) && (!u.caged || E.known(S, u)) ? '' : ' off') + (!H && u.awake && u.beat === S.beat + 1 ? ' next' : '');
    e.style.setProperty('--c', d.color || COL[u.side]); e.style.zIndex = u.id === sel ? 5 : d.boss ? 4 : 3; e.querySelector('.h i').style.width = 100 * u.hp / u.max + '%';
    e.querySelectorAll('.b,.p,.w').forEach(n => n.remove()); let x = '';
    if (!H && u.side !== 'hero' && u.awake) x += `<span class="b">${u.beat}</span>`; if (dmg[u.id]) x += `<span class="p">-${dmg[u.id]}</span>`;
    const w = u.down ? `${u.down}라운드` : u.caged ? '' : u.root ? '거미줄' : u.stun ? '얼빠짐' : u.hidden ? '숨음' : u.stay ? `${u.stay}라운드` : H && E.hot(S) && E.tile(S, u.x, u.y) === 'v' ? '뜨겁다' : E.risky(S, u.x, u.y) && !u.caged && visible(u) ? '낙석' : zap.has(u.id) && visible(u) ? '번개' : ''; if (w) x += `<span class="w">${w}</span>`; e.insertAdjacentHTML('beforeend', x);
  }
  // 위쪽 정보
  const Z = E.zone(S); $('#where b').textContent = Z.name; $('#where span').textContent = `${S.camp ? '캠페인 · ' : ''}${D.STAGES[S.stage].name} ${S.zone + 1}/3 · ${S.round}라운드`;
  $('#noise i').innerHTML = Array.from({ length: 10 }, (_, i) => `<s class="${i < S.noise ? 'on' : ''} ${i > 6 ? 'hot' : ''}"></s>`).join(''); $('#noise').setAttribute('aria-label', `소란 10 가운데 ${S.noise}`);
  $('#goal').textContent = (S.exitOpen ? '문이 열렸다. 한 명이 출구에 서고 모두 네 칸 안에 모인다' : Z.boss && !E.banners(S) ? Z.bare : `${Z.goal} (${S.found}/${Z.count})`);
  // 동료
  let L = sel && E.get(S, sel); if (!L || L.done || L.down || L.caged) { L = E.active(S).find(h => !h.done); sel = L ? L.id : null; mode = null; if (L) el(sel).classList.add('sel'); }
  $('#party').innerHTML = E.heroes(S).map(h => { const d = E.def(h), st = h.caged ? '갇힘' : h.down ? '쓰러짐' : `${h.hp}/${h.max}`; return `<button data-h="${h.id}" style="--c:${d.color}" class="${h.done ? 'done' : ''} ${h.down ? 'down' : ''} ${h.caged ? 'caged' : ''}" aria-pressed="${h.id === sel}" aria-label="${d.name}, 체력 ${st}"><img alt="" src="img/${h.img}_t.webp"><span data-n="${d.name}"><small>${st}</small><u><i class="${h.moved || h.root || h.done ? '' : 'on'}"></i><i class="${h.acted || h.done ? '' : 'on'}"></i></u></span></button>`; }).join('');
  $$('#party button').forEach(b => b.onclick = () => choose(b.dataset.h));
  acts(); marks(); card();
  const n = E.untilBeat(S); $('#count').innerHTML = foes ? `<b>${n}명</b> 더 마치면 적의 ${S.beat + 1}번째 반응` : '주변이 조용하다'; $('#undo').disabled = !undo.length || busy; $('#group').hidden = foes; $('#group').disabled = !L || busy; $('#pass').disabled = !L || busy;
}
const LABEL = { attack: '공격', use: '손쓰기' };
function acts() {
  const u = sel && E.get(S, sel); if (!u) { $('#acts').innerHTML = ''; return; }
  const list = ['attack', ...E.skillsOf(S, u), 'use'];
  $('#acts').innerHTML = list.map((a, i) => { const cd = u.cds[a] || 0, n = E.targets(S, u, a).length, k = D.SKILLS[a], sub = u.acted ? '행동을 썼다' : cd ? `${cd}라운드 뒤` : !n ? '대상 없음' : a === 'attack' ? `피해 ${E.stat(S, u, 'dmg')}` : k && k.noise ? `소란 +${Math.max(0, k.noise - (S.relics.includes('felt') ? 1 : 0))}` : '소란 없음'; return `<button data-a="${a}" aria-pressed="${mode === a}" ${n ? '' : 'data-off'} style="${n ? '' : 'opacity:.5'}">${LABEL[a] || k.name}<small>${sub}</small></button>`; }).join('');
  $$('#acts button').forEach(b => b.onclick = () => aim(b.dataset.a));
  const d = E.def(u); $('#info').innerHTML = mode ? `<b>${LABEL[mode] || D.SKILLS[mode].name}</b> ${mode === 'attack' ? `${E.stat(S, u, 'reach')}칸 안의 적이나 ${['mine', 'hall'].includes(S.stage) ? '화약통' : '포자버섯'}을 친다.` : mode === 'use' ? '곁의 지렛대, 상자, 식량, 깃발, 우리, 등불, 룬 돌, 돌무더기, 보물, 수정, 문장을 다루거나 동료를 구한다.' : D.SKILLS[mode].desc}` : `<b>${d.name}</b> ${u.root ? '거미줄에 묶여 이번에는 움직일 수 없다.' : d.note}`;
}
function marks() {
  const u = sel && E.get(S, sel); let h = ''; const box = (x, y, c, t = '') => `<div class="mk ${c}" style="left:${x * T}px;top:${y * T}px">${t}</div>`;
  if (u && !busy) { if (mode) h = E.targets(S, u, mode).map(t => box(t.x, t.y, ['use', 'mob', 'whelp', 'smoke', 'rescue', 'feed', 'order', 'spring'].includes(mode) ? 'ok' : 'at', t.n ? `<em>${t.n}</em>` : '')).join(''); else { h = E.moves(S, u).map(n => box(n.x, n.y, 'mv')).join(''); if (u.moved || !h) h += E.targets(S, u, 'attack').map(t => box(t.x, t.y, 'at', t.n ? `<em>${t.n}</em>` : '')).join('') + E.targets(S, u, 'use').map(t => box(t.x, t.y, 'ok')).join(''); } }
  if (cur) h += box(cur.x, cur.y, 'cur'); $('#marks').innerHTML = h;
}
function describe(u) { const d = E.def(u), h = E.isHero(u), a = E.armor(S, u); return `<h3>${d.name}</h3><p>체력 ${u.hp}/${u.max} · 피해 ${E.stat(S, u, 'dmg')} · 이동 ${E.stat(S, u, 'move')} · 사거리 ${E.stat(S, u, 'reach')}${a ? ` · 갑옷 ${a}` : ''}</p>${GANG[u.side] ? `<p><b>${GANG[u.side]}</b> 다른 패거리와도 싸운다.</p>` : ''}<p>${d.note}</p>${!h && u.side !== 'hero' ? `<p>${u.awake ? `${u.beat}번째 반응에 움직인다.` : '아직 우리를 보지 못했다.'}</p>` : ''}${h ? E.skillsOf(S, u).map(k => `<p><b>${D.SKILLS[k].name}</b> ${D.SKILLS[k].desc}</p>`).join('') : ''}`; }
function card() { const u = E.get(S, look) || E.get(S, sel) || E.get(S, S.leader); $('#card').innerHTML = `<img alt="" src="img/${u.img}.webp">${describe(u)}`; }
function focusOn(p, now) { const v = $('#view'), y = (p.y + .5) * T - v.clientHeight / 2; if (now || Math.abs(y - v.scrollTop) > v.clientHeight * .24) v.scrollTo({ top: y, behavior: now || calm ? 'auto' : 'smooth' }); }

// ---------- 조작 ----------
function choose(id) { if (busy) return; const h = E.get(S, id); look = null; if (h.caged && !E.known(S, h)) { $('#info').innerHTML = `<b>${E.def(h).name}</b> 어딘가의 우리에 갇혀 있다. 아직 찾지 못했다.`; return; } focusOn(h); if (h.done || h.down || h.caged) { look = id; card(); $('#info').innerHTML = `<b>${E.def(h).name}</b> ${h.down ? '쓰러져 있다. 곁에서 손쓰기로 일으킨다.' : h.caged ? '우리에 갇혀 있다. 곁에서 손쓰기로 꺼낸다.' : '이번 라운드를 마쳤다.'}`; return; } sel = id; mode = null; sync(); }
function aim(a) {
  if (busy) return; const u = E.get(S, sel); if (mode === a) { mode = null; sync(); return; } look = null; mode = a; const t = E.targets(S, u, a);
  if (t.length === 1 && t[0].self) { run(() => E.act(S, sel, a, t[0].x, t[0].y)); return; } sync(); if (!t.length) $('#info').innerHTML += ' <b>지금은 쓸 대상이 없다.</b>';
}
function tap(x, y) {
  if (busy || !S || S.phase !== 'play') return; const u = sel && E.get(S, sel), o = E.at(S, x, y) || S.units.find(v => v.caged && v.x === x && v.y === y);
  if (u) {
    if (mode) { if (E.targets(S, u, mode).some(t => t.x === x && t.y === y)) { const m = mode; mode = null; run(() => E.act(S, u.id, m, x, y)); return; } mode = null; if (!o) { sync(); return; } }
    if (o && E.isHero(o) && !o.down && !o.caged && !o.done) { choose(o.id); return; }
    for (const a of ['use', 'attack']) if (E.targets(S, u, a).some(t => t.x === x && t.y === y) && (a === 'use' || !o || u.moved || look === o.id)) { run(() => E.act(S, u.id, a, x, y)); return; }
    if (!o && E.moves(S, u).some(n => n.x === x && n.y === y)) { run(() => E.move(S, u.id, x, y)); return; }
  }
  if (o && visible(o)) { look = o.id; sync(); const d = E.def(o), can = u && E.targets(S, u, 'attack').some(t => t.id === o.id); $('#info').innerHTML = `<b>${d.name}</b> ${GANG[o.side] ? `(${GANG[o.side]}) ` : ''}체력 ${o.hp}/${o.max}, 피해 ${E.stat(S, o, 'dmg')}, 이동 ${E.stat(S, o, 'move')}, 사거리 ${E.stat(S, o, 'reach')}. ${d.note}${can ? ' <b>한 번 더 누르면 공격한다.</b>' : ''}`; return; }
  const c = E.tile(S, x, y), mine = ['mine', 'hall'].includes(S.stage); if (S.seen[y * 8 + x]) { const m = E.rocks(S).some(p => p.x === x && p.y === y) ? '무너질 자리. 이번 라운드가 끝나면 바위가 떨어져 피해 4를 준다.' : { f: '금 간 천장 아래. 언제든 무너질 자리로 뽑힐 수 있다.', R: '돌무더기. 길과 시야를 막는다. 곁에 서서 손쓰기로 치운다.', I: '갱도 등불. 곁에 서서 손쓰기로 끄면 둘레 3칸의 적이 다음 행동을 못 한다.', J: '두목의 보물. 곁에 서서 손쓰기로 훔친다.', Z: '초록 수정. 짝수 라운드가 끝날 때 3칸 안에서 가장 가까운 하나에게 번개를 쳐 피해 2를 준다. 곁에 서서 손쓰기로 깬다.', U: '룬 돌. 곁에 서서 손쓰기로 깨뜨린다.',  o: '구덩이. 두목이 아닌 적은 밀어 넣으면 끝이다.', '^': '가시. 끌려오거나 밀려난 자가 피해 3을 받는다.', m: mine ? '화약통. 치거나 부딪히면 터져 둘레에 피해 3을 준다.' : '포자버섯. 치거나 부딪히면 둘레에 피해 3을 준다.', L: '지렛대. 곁에 서서 손쓰기로 당긴다.', C: '상자. 곁에 서서 손쓰기로 연다.', S: '빼앗긴 식량. 곁에 서서 손쓰기로 되찾는다.', N: mine ? '부하가 갇힌 우리. 곁에 서서 손쓰기로 열면 함께 싸운다.' : '새끼가 갇힌 우리. 곁에 서서 손쓰기로 열면 함께 싸운다.', v: E.hot(S) ? '달아오른 틈. 이번 라운드가 끝나면 불길이 솟아 피해 3을 준다.' : '식은 틈. 다음 라운드가 끝날 때 불길이 솟는다.', Y: '왕의 문양. 밟고 선 이는 편을 가리지 않고 받는 피해가 2 줄어든다.', E: '황금 문장. 곁에 서서 손쓰기로 떼어 낸다.', B: S.stage === 'hall' ? '왕의 푸른 깃발. 곁에 서서 손쓰기로 내린다.' : '반란군의 깃발. 곁에 서서 손쓰기로 꺾는다.', G: '잠긴 문.', X: '다음 구역으로 가는 계단.' }[c]; if (m) $('#info').innerHTML = m; }
}
$('#board').onclick = e => { const r = $('#board').getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / T), y = Math.floor((e.clientY - r.top) / T); cur = null; if (x >= 0 && x < 8 && y >= 0 && y < S.H) tap(x, y); };
$('#undo').onclick = () => { if (busy || !undo.length) return; S = undo.pop(); mode = null; look = null; resize(); sync(); save(); };
$('#pass').onclick = () => { if (sel) run(() => E.end(S, sel)); };
$('#group').onclick = () => { if (sel) run(() => E.together(S, sel)); };
addEventListener('keydown', e => {
  if ($('#game').hidden || $('#dlg').open || busy || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key, on = e.target.tagName === 'BUTTON';
  if ('12345'.includes(k)) choose(S.squad[k - 1]); else if (k === 'Escape') { mode = null; look = null; sync(); } else if (e.code === 'KeyZ') $('#undo').click();
  else if (/^Key[QWERT]$/.test(e.code)) { const b = $$('#acts button')['QWERT'.indexOf(e.code[3])]; if (b) b.click(); }
  else if (k.startsWith('Arrow')) { const b = cur || E.get(S, sel) || E.get(S, S.leader); cur = { x: Math.max(0, Math.min(7, b.x + (k === 'ArrowRight') - (k === 'ArrowLeft'))), y: Math.max(0, Math.min(S.H - 1, b.y + (k === 'ArrowDown') - (k === 'ArrowUp'))) }; marks(); focusOn(cur); e.preventDefault(); }
  else if (k === 'Enter' && !on && cur) { tap(cur.x, cur.y); e.preventDefault(); } else if (k === ' ' && !on) { $('#pass').click(); e.preventDefault(); }
});

// ---------- 실행과 연출 ----------
async function run(f) {
  if (busy) return; const before = E.clone(S), ev = f(); if (!ev) { sync(); return; } busy = true; $('#marks').innerHTML = ''; $('#lines').innerHTML = ''; look = null;
  if (ev.some(v => ['beat', 'reveal', 'wake'].includes(v.t)) || S.offer || S.phase !== 'play') undo = []; else undo.push(before);
  try { await play(ev); } catch (x) { console.error(x); } busy = false; if (S.phase === 'play' && (undo.length === 0 || S.stage === 'hall')) paint($('#floor'), S, T); sync(); save(); after(ev);
}
const fx = (c, x, y, s, t) => { const n = document.createElement('div'); n.className = c; n.style.cssText = `left:${x * T}px;top:${y * T}px;${s || ''}`; n.textContent = t || ''; $('#fx').append(n); setTimeout(() => n.remove(), 850); };
const boom = (x, y, r, col) => fx('boom', x - r, y - r, `width:${(2 * r + 1) * T}px;height:${(2 * r + 1) * T}px;background:${col}`);
async function play(ev) {
  const pos = id => { const e = el(id); return e ? { x: +e.dataset.x, y: +e.dataset.y } : { x: 0, y: 0 }; }, shown = id => { const e = el(id); return e && !e.classList.contains('off'); };
  for (const v of ev) {
    let u = v.id && E.get(S, v.id); if (u && !el(u.id)) unitEl(u); const e = v.id && el(v.id), p = v.id && pos(v.id);
    if (v.t === 'move' && e) { const s = u && !E.isHero(u) && u.side !== 'hero' && !v.fast, seen = v.path.some(([x, y]) => S.seen[y * 8 + x]); if (!seen) { const q = v.path[v.path.length - 1]; place(e, q[0], q[1]); continue; } e.classList.toggle('fast', !!v.fast); e.classList.remove('off'); if (s) focusOn({ x: 0, y: v.path[0][1] }); for (const [x, y] of v.path.slice(1)) { place(e, x, y); if (!v.quick) beep(150, .03, 'triangle', 110, .03); await wait(v.fast ? 65 : v.quick ? 45 : 125); } e.classList.remove('fast'); }
    else if (v.t === 'blink' && e) { boom(p.x, p.y, .4, '#17131b'); place(e, v.x, v.y); beep(500, .12, 'sine', 900); await wait(200); }
    else if (v.t === 'swing' && e && shown(v.id)) { focusOn(p); const f = e.querySelector('.f'); if (!calm && f.animate) f.animate([{ transform: 'none' }, { transform: `translate(${Math.sign(v.x - p.x) * T * .38}px,${Math.sign(v.y - p.y) * T * .38}px)` }, { transform: 'none' }], 230); if (v.shot) $('#lines').innerHTML = `<line x1="${(p.x + .5) * T}" y1="${(p.y + .5) * T}" x2="${(v.x + .5) * T}" y2="${(v.y + .5) * T}" stroke="#fff" stroke-width="4"/>`; await wait(140); $('#lines').innerHTML = ''; }
    else if (v.t === 'hit' && e) { const b = e.querySelector('.h i'); if (u) b.style.width = Math.max(0, 100 * u.hp / u.max) + '%'; else b.style.width = '0'; e.classList.add('hitme'); setTimeout(() => e.classList.remove('hitme'), 240); if (v.n < 90 && shown(v.id)) fx('num', p.x, p.y, '', '-' + v.n); beep(190, .12, 'sawtooth', 60, .07); await wait(shown(v.id) ? 190 : 0); }
    else if (v.t === 'heal' && e) { fx('num g', p.x, p.y, '', '+' + v.n); beep(420, .16, 'sine', 760); await wait(180); }
    else if ((v.t === 'die' || v.t === 'leave') && e) { e.classList.add('off'); await wait(130); }
    else if (v.t === 'retreat' && e) { if (shown(v.id)) { fx('num y', p.x, p.y, '', '퇴각'); beep(260, .3, 'triangle', 130, .06); } e.classList.add('off'); await wait(260); }
    else if (v.t === 'fall' && e) { fx('num y', p.x, p.y, '', '추락'); beep(500, .4, 'sine', 70); await wait(170); }
    else if (v.t === 'down') { say(E.def(u).name + '가 쓰러졌다', p); beep(240, .4, 'sawtooth', 60); await wait(250); }
    else if (v.t === 'burst') { boom(v.x, v.y, 1, ['mine', 'hall'].includes(S.stage) ? '#ff8a2add' : '#d8f23cdd'); beep(110, .3, 'sawtooth', 40, .09); paint($('#floor'), S, T); await wait(210); }
    else if (v.t === 'skill') { const c = E.def(u).color; say(D.SKILLS[v.a].name, p); if (v.a === 'dragon') { boom(v.x, v.y, 1.2, '#e8301fdd'); beep(80, .7, 'sawtooth', 35, .12); await wait(260); } else if (v.a === 'crescent') boom(p.x, p.y, 1, c + 'cc'); else if (v.a === 'fear' || v.a === 'smoke') boom(p.x, p.y, 1.6, '#17131bcc'); else if (v.a === 'chain') $('#lines').innerHTML = `<line x1="${(p.x + .5) * T}" y1="${(p.y + .5) * T}" x2="${(v.x + .5) * T}" y2="${(v.y + .5) * T}" stroke="#d8d2dd" stroke-width="6" stroke-dasharray="6 3"/>`; beep(330, .15, 'square', 520, .04); await wait(230); }
    else if (v.t === 'quake') { boom(p.x, p.y, 2, '#e8301f99'); say('땅 울리기', p); beep(70, .5, 'sawtooth', 35, .12); await wait(300); }
    else if (v.t === 'use' || v.t === 'gate') { paint($('#floor'), S, T); beep(300, .2, 'triangle', 600, .07); await wait(160); }
    else if (v.t === 'ram') { focusOn(p); say('돌진', p); beep(90, .35, 'sawtooth', 200, .1); await wait(260); }
    else if (v.t === 'vent') { let n = 0; S.map.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'v' && S.seen[y * 8 + x]) { boom(x, y, .1, '#ff7a1fdd'); n++; } })); if (n) { beep(90, .4, 'sawtooth', 45, .08); await wait(260); } }
    else if (v.t === 'zap') { for (const z of v.list) if (S.seen[z.y * 8 + z.x]) { $('#lines').innerHTML = `<path d="M${(z.x + .5) * T} ${(z.y + .5) * T}L${((z.x + z.a) / 2 + .75) * T} ${((z.y + z.b) / 2 + .3) * T}L${((z.x + z.a) / 2 + .3) * T} ${((z.y + z.b) / 2 + .7) * T}L${(z.a + .5) * T} ${(z.b + .5) * T}" fill="none" stroke="#5dff86" stroke-width="6" stroke-linejoin="round"/>`; beep(900, .18, 'sawtooth', 200, .06); await wait(170); } $('#lines').innerHTML = ''; }
    else if (v.t === 'feud') { banner('세 패거리가 서로를 도둑으로 몰며 싸우기 시작한다'); beep(140, .7, 'square', 60, .1); await wait(500); }
    else if (v.t === 'cleave') { focusOn(p); boom(p.x, p.y, 1, '#e8301fbb'); say('크게 휘두르기', p); beep(100, .4, 'sawtooth', 45, .11); await wait(280); }
    else if (v.t === 'bolt') { focusOn(p); say('초록 번개', p); boom(v.x, v.y, 1, '#35ff6acc'); beep(1000, .35, 'sawtooth', 90, .08); await wait(300); }
    else if (v.t === 'rally') { focusOn(p); boom(p.x, p.y, 1.5, '#a652d877'); say('연설', p); beep(260, .4, 'square', 520, .06); await wait(280); }
    else if (v.t === 'twice') { focusOn(p); say('두 번 벤다', p); beep(420, .2, 'square', 180, .07); await wait(240); }
    else if (v.t === 'drill') { focusOn(p); say('드릴 돌파', p); beep(80, .6, 'sawtooth', 400, .1); for (const q of v.tiles) { boom(q.x, q.y, .15, '#ffb03add'); await wait(45); } paint($('#floor'), S, T); await wait(160); }
    else if (v.t === 'pierce') { focusOn(p); say('꿰뚫는 화살', p); $('#lines').innerHTML = `<line x1="${(p.x + .5) * T}" y1="${(p.y + .5) * T}" x2="${(v.x + .5) * T}" y2="${(v.y + .5) * T}" stroke="#ffe08a" stroke-width="7"/>`; beep(800, .2, 'square', 200, .06); await wait(280); $('#lines').innerHTML = ''; }
    else if (v.t === 'sweep') { focusOn(p); say('왕의 대검', p); for (const q of v.tiles) boom(q.x, q.y, .1, '#5fd8ffcc'); beep(70, .6, 'sawtooth', 35, .13); await wait(360); }
    else if (v.t === 'rune') { focusOn(p); boom(p.x, p.y, 2, '#3cd2ffaa'); say('룬 망치', p); beep(1200, .5, 'triangle', 90, .1); banner('서 있던 자리의 천장에 금이 갔다. 다음 라운드에 무너진다'); await wait(340); }
    else if (v.t === 'rocks') { let n = 0; for (const q of v.tiles) if (S.seen[q.y * 8 + q.x]) { boom(q.x, q.y, .15, '#8d7768ee'); n++; } if (n) { beep(100, .5, 'sawtooth', 35, .11); paint($('#floor'), S, T); await wait(280); } }
    else if (v.t === 'dig') { if (v.tiles.some(([x, y]) => S.seen[y * 8 + x])) { v.tiles.forEach(([x, y]) => boom(x, y, .1, '#8d7768dd')); beep(160, .25, 'sawtooth', 70, .07); paint($('#floor'), S, T); await wait(200); } }
    else if (v.t === 'big') { banner('소란에 천장이 한꺼번에 무너지려 한다'); beep(60, .8, 'sawtooth', 30, .12); await wait(500); }
    else if (v.t === 'stun' && e) { if (shown(v.id)) { say('얼빠짐', p); await wait(80); } }
    else if (v.t === 'wave') { for (const q of v.tiles) { boom(q.x, q.y, .15, '#25dccbdd'); beep(260 + 40 * v.tiles.indexOf(q), .12, 'sine', 120, .06); await wait(70); } }
    else if (v.t === 'order') { say('한 번 더', p); beep(300, .2, 'square', 600, .05); await wait(200); }
    else if (v.t === 'web') { say('거미줄', p); await wait(120); }
    else if (v.t === 'tame') { say('길들었다', p); beep(400, .3, 'sine', 900); await wait(250); }
    else if (v.t === 'spawn' && u) { const n = unitEl(u); n.classList.add('u', 'mob'); n.style.setProperty('--c', COL[u.side]); boom(u.x, u.y, .5, '#f4f0e6cc'); await wait(160); }
    else if (v.t === 'dwarf') { focusOn(u); banner(S.stage === 'hall' ? '소란을 듣고 왕의 근위병이 달려왔다' : '드워프 추격자가 내려왔다'); beep(130, .6, 'square', 90, .08); await wait(900); }
    else if (v.t === 'say') banner(v.s);
    else if (v.t === 'beat') { if (E.threat(S)) await wait(160); }
    else if (v.t === 'reveal') paint($('#floor'), S, T);
    else if (v.t === 'round') { paint($('#floor'), S, T); await wait(60); }
  }
}
const say = (t, p) => fx('num y', p.x, p.y, '', t);
let bt; function banner(t) { if (!$('#tip').hidden && !bt) return; $('#tip p').textContent = t; $('#tip').hidden = false; clearTimeout(bt); bt = setTimeout(() => { $('#tip').hidden = true; bt = 0; }, 2600); }

// ---------- 구역이 끝났을 때 ----------
// 훔칠 물건 고르기. 가득 찼으면 새 물건을 고른 뒤 버릴 것을 하나 고른다
function offerDlg(want) {
  const n = E.bag(S), full = E.full(S), pick = l => `<div class="pick">${l.map(r => `<button data-a="${r}"><b>${D.RELICS[r].name}</b>${D.RELICS[r].desc}</button>`).join('')}</div>`;
  const done = (r, drop) => { E.takeRelic(S, r, drop); shut(); sync(); save(); };
  if (want) return dlg(`<h2>버릴 것을 고른다</h2><p>새로 들고 갈 것: <b>${D.RELICS[want].name}</b>. 지금 지닌 것 가운데 하나를 버려야 한다. 버린 물건의 효과는 바로 사라진다.</p>${pick(S.relics)}<div class="row"><button data-a="x">다시 고른다</button></div>`, d => d === 'x' ? offerDlg() : done(want, d), true);
  dlg(`<h2>훔칠 것을 고른다</h2><p>상자 안에는 드워프나 반란군이 숨겨 둔 물건이 있다. 하나만 들고 갈 수 있다. ${full ? `이미 ${n}개를 지니고 있어서, 새로 들고 가려면 하나를 버려야 한다.` : S.camp ? '캠페인이 끝날 때까지 이어진다.' : '이 맵이 끝날 때까지 이어진다.'}</p>${pick(S.offer)}${S.relics.length ? `<p>지금 지닌 것: ${S.relics.map(r => D.RELICS[r].name).join(', ')}${n < 8 ? ` (${S.relics.length}/${n})` : ''}</p>` : ''}${full ? '<div class="row"><button data-a="x">그대로 두고 간다</button></div>' : ''}`, r => r === 'x' ? done() : full ? offerDlg(r) : done(r), true);
}
function after(ev = []) {
  if (S.offer) return offerDlg();
  if (S.phase === 'camp') return campDlg(); if (S.phase === 'won') {
    clearMap(S.stage); if (S.camp && !S.told) S.camp.log.push({ rounds: S.stats.rounds + 1, kills: S.stats.kills, downs: S.stats.downs });
    const Q = S, fin = () => { S = Q; $('#game').hidden = false; if (S.stage === 'hall') goodDlg(); else if (S.camp) restDlg(); else wonDlg(); }; if (S.told) return fin(); if (S.camp) { S.told = 1; save(); } return playTalk(S.squad, S.stage, 3, fin);
  }
  // 배드 엔딩은 왕과 싸우는 마지막 구역에서 졌을 때만 나온다
  if (S.phase === 'lost') { if (S.stage !== 'hall' || S.zone !== 2) return lostDlg(); const Q = S; return playTalk(S.squad, 'hall', 4, () => { S = Q; $('#game').hidden = false; badDlg(); }); }
  if (ev.some(v => v.t === 'down')) tip('down'); else if (ev.some(v => v.t === 'web')) tip('web'); else if (ev.some(v => v.t === 'wake') && E.threat(S) && !tips.wake) tip('wake'); else if (dex.length && tips.wake && !tips.dex) tip('dex'); else if (!tips.vent && S.seen.some((v, i) => v && S.map[Math.floor(i / 8)][i % 8] === 'v')) tip('vent'); else if (!tips.zap && E.zaps(S).some(z => S.seen[z.y * 8 + z.x])) tip('zap'); else if (!tips.rocks && E.rocks(S).some(p => S.seen[p.y * 8 + p.x])) tip('rocks'); else if (!tips.seal && S.seen.some((v, i) => v && S.map[Math.floor(i / 8)][i % 8] === 'Y')) tip('seal'); else if (!['mine', 'hall'].includes(S.stage) && S.noise >= 6) tip('noise'); else if (!['mine', 'hall'].includes(S.stage) && S.units.some(u => u.side !== 'hero' && u.awake) && S.seen.some((v, i) => v && S.map[Math.floor(i / 8)][i % 8] === 'm')) tip('shroom');
  const L = sel && E.get(S, sel); if (L && ev.some(v => v.t === 'round')) focusOn(L);
}
function campDlg() {
  const c = S.squad.filter(k => !S.unlocked.includes(D.HEROES[k].extra)), got = [], need = E.toLearn(S);
  dlg(`<h2>숨을 고른다</h2><p>다친 이들이 체력을 8 되찾는다. ${need ? `다음 구역에 앞서 <b>${need === 2 ? '두' : '한'} 명</b>이 새 능력을 떠올린다.` : '모두가 가진 능력을 다 떠올렸다.'}</p><div class="pick two">${c.map(k => { const h = D.HEROES[k], s = D.SKILLS[h.extra]; return `<button data-a="${h.extra}" aria-pressed="false"><img alt="" src="img/${k}.webp"><span><b>${s.name}</b>${h.name}<br>${s.desc}</span></button>`; }).join('')}</div><div class="row"><button data-a="go" class="big" ${need ? 'disabled' : ''}>더 깊이 들어간다</button></div>`, (a, b) => {
    if (a === 'go') { E.camp(S, got); zoneStart = E.clone(S); shut(); save(); playTalk(S.squad, S.stage, S.zone, () => open(true)); return; }
    const i = got.indexOf(a); if (i >= 0) got.splice(i, 1); else { if (got.length === need) $('#dlg [data-a="' + got.shift() + '"]').setAttribute('aria-pressed', 'false'); got.push(a); } b.setAttribute('aria-pressed', String(i < 0)); $('#dlg [data-a=go]').disabled = got.length !== need;
  }, true);
}
const tally = () => `<p>${S.stats.rounds + 1}라운드 · 쓰러뜨린 적 ${S.stats.kills} · 저희끼리 싸우다 쓰러진 적 ${S.stats.infight} · 동료가 쓰러진 횟수 ${S.stats.downs}</p>`;
const WON = {
  cave: () => ['버섯굴을 되찾았다', `붉은 깃발이 모닥불 속에서 탄다. 앞잡이를 따르던 자들은 천을 풀어 내려놓고 눈치를 본다. ${S.squad.includes('lord') ? '워로드는 아무 말 없이 네 동료의 얼굴을 하나씩 확인한다. 모두 있다.' : '소식을 들은 워로드가 어둠 속에서 걸어 나와, 다섯의 얼굴을 하나씩 확인한다. 모두 있다.'}`, '굴 안쪽에서 뜨거운 바람이 불어온다. 바람 속에 새끼 드래곤의 울음소리가 섞여 있다.'],
  nest: () => ['큰뿔이 잠들었다', `큰뿔이 천천히 무릎을 꿇더니 그대로 잠든다. 흩어졌던 새끼들이 하나둘 다가와 그 옆구리에 몸을 붙인다. ${S.squad.includes('tamer') ? '허더는 새끼들의 수를 센다. 두 번 세고, 한 번 더 세고, 그제야 크게 숨을 내쉰다.' : '뒤늦게 달려온 허더가 새끼들의 수를 센다. 두 번 세고, 한 번 더 세고, 그제야 크게 숨을 내쉰다.'}`, '되찾은 먹이 자루를 큰뿔의 머리맡에 놓아둔다. 깨어나면 이번에는 가장 먼저 먹을 수 있도록.'],
  orcs: () => ['소굴이 한목소리로 노래한다', '', '세 색깔의 끈이 모닥불 옆에 한데 쌓인다. 의자는 돌멩이를 받친 채 산성으로 돌아갈 준비를 마쳤다.'],
  mine: () => ['망치 소리가 그쳤다', `룬로드가 망치를 내려놓는다. 새기다 만 룬의 빛이 천천히 꺼지고, 흔들리던 천장도 조용해진다. 그는 상처보다 끝내지 못한 글자를 더 오래 바라본다. 살아남은 드워프들이 그를 부축해 위로 물러난다. ${S.squad.includes('lord') ? '워로드는 뒤쫓지 않는다.' : '다섯은 뒤쫓지 않는다.'}`, '노란 천을 두른 부하들이 하나씩 갱도를 빠져나온다. 산성 아래로 통하는 길은 막히지 않았다.'],
  hall: () => ['아흐트베르크의 전쟁군주', '', '높은 왕좌는 푸른 천으로 덮여 있고, 그 옆의 작은 의자는 비어 있다. 주인이 집들이를 떠났기 때문이다.'] };
function wonDlg() {
  const [a, , c] = WON[S.stage](), nx = S.stage === 'cave' && !campSave(); // 첫 맵을 한 판으로 깼다면 그대로 캠페인으로 이어 갈 수 있다
  dlg(`<div class="look"><img alt="" src="img/${{ nest: 'dr_big', mine: 'dw_hammer', orcs: 'orc_brute' }[S.stage] || S.leader}.webp"><div><h2>${a}</h2><p>${c}</p>${tally()}<div class="row">${nx ? `<button data-a="n" class="big">여기서부터 캠페인으로 이어 간다</button>` : ''}<button data-a="t" ${nx ? '' : 'class="big"'}>첫 화면으로</button></div>${nx ? '<p>캠페인으로 가면 훔친 물건과 배운 능력을 그대로 가져간다.</p>' : ''}</div></div>`, k => {
    shut(); if (k === 'n') { store.set(KEY, null); S.camp = { log: [{ rounds: S.stats.rounds + 1, kills: S.stats.kills, downs: S.stats.downs }] }; S.told = 1; save(); restDlg(); return; } store.set(KEY, null); title(); }, true);
}
function lostDlg() { const L = E.get(S, S.leader); dlg(`<h2>${L.caged ? E.def(L).name + '가 붙잡혔다' : '모두 쓰러졌다'}</h2><p>${{ mine: '드워프들이 도끼로 방패를 두드린다. 하지만 이 굴에서', hall: '드워프들은 환호하지 않는다. 말없이 무기를 내릴 뿐이다. 하지만 이 산성에서' }[S.stage] || '붉은 천을 두른 무리가 환호한다. 하지만 이 굴에서'} ${E.def(L).name}를 오래 가둬 둔 우리는 지금까지 하나도 없었다.</p>${tally()}<div class="row"><button data-a="r" class="big">이 구역을 다시 한다</button><button data-a="t">첫 화면으로</button></div>`, a => { shut(); retry(); if (a === 't') title(); }, true); }
title();
artReady.then(() => { if (S && !$('#game').hidden) paint($('#floor'), S, T); });
window.GAME = { get S() { return S; }, get busy() { return busy; }, tap, E };
}
