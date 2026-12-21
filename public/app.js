'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const CHECK = '<svg width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges"><rect x="0" y="3" width="1" height="1" fill="#fff"/><rect x="1" y="4" width="1" height="1" fill="#fff"/><rect x="2" y="5" width="1" height="1" fill="#fff"/><rect x="3" y="4" width="1" height="1" fill="#fff"/><rect x="4" y="3" width="1" height="1" fill="#fff"/><rect x="5" y="2" width="1" height="1" fill="#fff"/><rect x="6" y="1" width="1" height="1" fill="#fff"/></svg>';
const DEL = '<svg width="12" height="12" viewBox="0 0 4 4" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="1" height="1" fill="#fff"/><rect x="3" y="0" width="1" height="1" fill="#fff"/><rect x="1" y="1" width="2" height="2" fill="#fff"/><rect x="0" y="3" width="1" height="1" fill="#fff"/><rect x="3" y="3" width="1" height="1" fill="#fff"/></svg>';
const HEART = '<svg width="15" height="12" viewBox="0 0 5 4" shape-rendering="crispEdges"><rect x="0" y="0" width="2" height="1" fill="#FF4F7A"/><rect x="3" y="0" width="2" height="1" fill="#FF4F7A"/><rect x="0" y="1" width="5" height="1" fill="#FF4F7A"/><rect x="1" y="2" width="3" height="1" fill="#E8305A"/><rect x="2" y="3" width="1" height="1" fill="#E8305A"/></svg>';
const ANGER = '<svg width="18" height="18" viewBox="0 0 6 6" shape-rendering="crispEdges"><rect x="0" y="1" width="2" height="1" fill="#E81E1E"/><rect x="1" y="0" width="1" height="2" fill="#E81E1E"/><rect x="4" y="0" width="1" height="2" fill="#E81E1E"/><rect x="4" y="1" width="2" height="1" fill="#E81E1E"/><rect x="0" y="4" width="2" height="1" fill="#E81E1E"/><rect x="1" y="4" width="1" height="2" fill="#E81E1E"/><rect x="4" y="4" width="1" height="2" fill="#E81E1E"/><rect x="4" y="4" width="2" height="1" fill="#E81E1E"/></svg>';
const BELL = (on) => '<svg width="24" height="24" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="2" height="1" fill="' + (on ? '#FFDD55' : '#BBBBBB') + '"/><rect x="2" y="1" width="4" height="4" fill="' + (on ? '#FFDD55' : '#BBBBBB') + '"/><rect x="1" y="5" width="6" height="1" fill="' + (on ? '#FFDD55' : '#BBBBBB') + '"/><rect x="3" y="6" width="2" height="1" fill="' + (on ? '#C89A20' : '#888') + '"/>' + (on ? '' : '<rect x="0" y="7" width="8" height="1" fill="#E83B3B" transform="rotate(-45 4 4)"/>') + '</svg>';

let S = null;
let pass = store.get('pass');
let tab = 'todo';
let who = store.get('who');
const MOODS = [['auto','自動'],['happy','開心'],['love','好愛你'],['normal','一般般'],['sad','唔開心'],['angry','嬲'],['furious','超嬲'],['hell','地獄']];
const MOOD_SAY = { happy: '乖仔', love: '好愛你！', normal: '', sad: '唔開心…', angry: '哼！', furious: '你死定喇！', hell: '地獄模式開始！' };
const TEAR = '<svg width="6" height="9" viewBox="0 0 2 3" shape-rendering="crispEdges"><rect x="0" y="1" width="2" height="2" fill="#5EB8FF"/><rect x="0" y="0" width="1" height="1" fill="#5EB8FF"/></svg>';

async function api(path, body) {
  const res = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-pass': pass || '' }, body: JSON.stringify(body) } : { headers: { 'x-pass': pass || '' } });
  if (res.status === 401) { showGate('通行碼唔啱'); throw new Error('passcode'); }
  const d = await res.json().catch(() => ({}));
  if (d.error) toast(d.error);
  if (d.state) { S = d.state; render(); }
  return d;
}
async function load() { try { const d = await api('state'); if (d.tasks) { S = d; render(); } } catch (e) {} }

// ---------- time helpers ----------
const WD = ['日', '一', '二', '三', '四', '五', '六'];
function fmtDue(t) {
  const d = new Date(t);
  const p = new Intl.DateTimeFormat('zh-HK', { timeZone: 'Asia/Hong_Kong', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d);
  const g = (k) => (p.find((x) => x.type === k) || {}).value || '';
  return g('month') + '月' + g('day') + '日（' + g('weekday').replace('週', '').replace('星期', '') + '）' + g('hour') + ':' + g('minute');
}
function span(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + ' 分鐘';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' 個鐘' + (m % 60 ? ' ' + (m % 60) + ' 分' : '');
  const d = Math.floor(h / 24);
  return d + ' 日' + (h % 24 ? ' ' + (h % 24) + ' 個鐘' : '');
}
const RANKS = [[90, '模範乖仔'], [70, '合格乖仔'], [50, '要努力喇'], [30, '危險邊緣'], [-Infinity, '今晚瞓梳化']];

// ---------- render ----------
function render() {
  if (!S) return;
  const now = Date.now();
  const score = S.score;
  const sc = $('score');
  sc.textContent = score;
  sc.style.color = score >= 80 ? '#80FF20' : score >= 50 ? '#FFDD55' : '#FF6060';
  $('rank').textContent = RANKS.find((r) => score >= r[0])[1];
  $('hearts').innerHTML = Array.from({ length: 10 }, (_, i) => {
    const v = score - i * 10;
    return '<div class="' + (v >= 10 ? 'on' : v >= 5 ? 'half' : '') + '"></div>';
  }).join('');
  const open = S.tasks.filter((t) => !t.done);
  const late = open.filter((t) => t.due && t.due < now);
  const soon = open.filter((t) => t.due && t.due >= now && t.due - now < 24 * 3600000);
  $('summary').textContent = '未做 ' + open.length + ' 樣' + (late.length ? '・遲咗 ' + late.length + ' 樣' : '') + (soon.length ? '・24 個鐘內到期 ' + soon.length + ' 樣' : '');

  // Kaman mood
  const gfChar = $('j-gf').closest('.char');
  const mood = S.mood && S.mood !== 'auto' ? S.mood : (score < 30 ? 'hell' : score < 50 || late.length > 0 ? 'angry' : score >= 90 ? 'happy' : 'normal');
  const angry = mood === 'angry' || mood === 'furious' || mood === 'hell';
  $('scene').classList.toggle('hell', mood === 'hell');
  gfChar.classList.toggle('furious', mood === 'furious' || mood === 'hell');
  gfChar.classList.toggle('angry', mood === 'angry');
  $('scene').classList.toggle('furious', mood === 'furious');
  $('mood').className = 'mood' + (angry ? ' anger' : '');
  $('mood').innerHTML = angry ? ANGER : '';
  curMood = mood;
  applyBg();
  let say;
  if (S.mood && S.mood !== 'auto') say = S.moodMsg || MOOD_SAY[S.mood];
  else say = late.length ? '「' + late[0].title + '」遲咗喇！' : soon.length ? '記得「' + soon[0].title + '」呀，仲有 ' + span(soon[0].due - now) : score >= 90 ? '乖仔' : score < 50 ? '哼！' : '';
  $('speech').textContent = say;
  $('scoreLabel').textContent = who === 'gf' ? '柏熙嘅乖仔分數' : '乖仔分數';

  // list
  const L = $('list');
  if (tab === 'rate') {
    const hist = S.adjust.length ? S.adjust.map((a) => '<div class="card"><div class="item"><span class="delta ' + (a.delta > 0 ? 'plus' : 'minus') + '">' + (a.delta > 0 ? '+' : '') + a.delta + '</span><div class="body"><div class="ttl">' + esc(a.reason || (a.delta > 0 ? 'Kaman 加分' : 'Kaman 扣分')) + '</div><div class="sub">' + fmtDue(a.created) + '</div></div>' + (who === 'gf' ? '<button class="del" data-del-adj="' + a.id + '" aria-label="刪除呢次評分">' + DEL + '</button>' : '') + '</div></div>').join('') : '<div class="empty">Kaman 未評過分</div>';
    const ctrl = who === 'gf' ? '<div class="ctrl"><h3>而家心情</h3><div class="moods">' + MOODS.map((m) => '<button class="moodBtn' + ((S.mood || 'auto') === m[0] ? ' on' : '') + '" data-mood="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>' +
      '<label for="moodMsg" style="font-size:12px;color:#D0D0D0">想同佢講咩？（會喺你頭上個對話框出）</label><div class="row" style="gap:6px"><input id="moodMsg" class="textIn" style="flex:1;min-width:0" placeholder="例如：快啲覆我訊息" value="' + esc(S.moodMsg || '') + '"><button class="mcBtn green" id="moodSend" style="width:56px">講</button></div>' +
      '<h3>評分</h3><label for="adjReason" style="font-size:12px;color:#D0D0D0">原因（可以唔打）</label><input id="adjReason" class="textIn" placeholder="例如：主動洗碗">' +
      '<div class="adjs">' + [-20, -10, -5, 5, 10, 20].map((d) => '<button class="adjBtn ' + (d < 0 ? 'minus' : 'plus') + '" data-adj="' + d + '">' + (d > 0 ? '+' : '') + d + '</button>').join('') + '</div></div>' : '';
    L.innerHTML = ctrl + '<div class="pix" style="color:#FFFF55;font-size:14px;margin-top:4px">評分紀錄</div>' + hist;
    return;
  }
  if (tab === 'note') {
    L.innerHTML = S.notes.length ? S.notes.map((n) => '<div class="card"><div class="item"><div class="body" style="padding-left:12px"><div class="ttl">' + esc(n.text) + '</div></div><button class="del" data-del-note="' + n.id + '" aria-label="刪除 ' + esc(n.text) + '">' + DEL + '</button></div></div>').join('')
      : '<div class="empty">未有要記嘅嘢。Kaman 講過嘅、佢鍾意乜唔鍾意乜，都可以記喺度。</div>';
    return;
  }
  const list = tab === 'todo' ? open : S.tasks.filter((t) => t.done).sort((a, b) => b.doneAt - a.doneAt);
  L.innerHTML = list.length ? list.map((t) => {
    let cls = '', sub = '';
    if (t.done) {
      sub = fmtDue(t.doneAt) + ' 做完' + (t.lost ? '・遲咗交' : t.due ? '・準時' : '');
    } else if (t.due) {
      const left = t.due - now;
      if (left < 0) { cls = 'late'; sub = '遲咗 ' + span(-left) + '・' + fmtDue(t.due); }
      else { cls = left < 2 * 3600000 ? 'soon' : ''; sub = '仲有 ' + span(left) + '・' + fmtDue(t.due); }
    } else sub = '冇時限';
    return '<div class="card ' + cls + (t.done ? ' done' : '') + '"><div class="item">' +
      '<button class="chk" data-done="' + t.id + '" aria-pressed="' + t.done + '" aria-label="' + (t.done ? '改返未做 ' : '做完 ') + esc(t.title) + '"><span class="box">' + (t.done ? CHECK : '') + '</span></button>' +
      '<div class="body"><div class="ttl">' + esc(t.title) + '</div><div class="sub ' + cls + '">' + sub + (t.due && !t.done && !t.lost ? '・遲咗扣 ' + t.penalty : '') + '</div></div>' +
      (t.lost ? '<span class="lost">-' + t.lost + '</span>' : '') +
      '<button class="del" data-del="' + t.id + '" aria-label="刪除 ' + esc(t.title) + '">' + DEL + '</button></div></div>';
  }).join('') : '<div class="empty">' + (tab === 'todo' ? '而家冇嘢要做，Kaman 好滿意 ♥' : '未有做完嘅嘢') + '</div>';
}

// ---------- actions ----------
$('list').addEventListener('click', async (e) => {
  const d = e.target.closest('[data-done]');
  if (d) {
    const id = +d.dataset.done;
    const t = S.tasks.find((x) => x.id === id);
    const r = await api('done', { id });
    if (r.ok && !t.done) {
      jump('me');
      const nt = S.tasks.find((x) => x.id === id);
      if (nt && nt.lost) toast('遲咗交，扣咗 ' + nt.lost + ' 分');
      else { toast('準時做完！Kaman 好開心'); jump('gf'); for (let i = 0; i < 3; i++) setTimeout(() => heart('gf'), i * 250); }
    }
    return;
  }
  const x = e.target.closest('[data-del]');
  if (x) {
    const t = S.tasks.find((y) => y.id === +x.dataset.del);
    if (t && confirm('刪除「' + t.title + '」？')) api('remove', { id: t.id });
    return;
  }
  const md = e.target.closest('[data-mood]');
  if (md) { const r = await api('mood', { mood: md.dataset.mood, msg: md.dataset.mood === 'auto' ? '' : (($('moodMsg') || {}).value || '') }); if (r.ok) { toast('已經轉咗表情'); jump('gf'); } return; }
  if (e.target.closest('#moodSend')) { const r = await api('mood', { mood: S.mood === 'auto' ? 'normal' : S.mood, msg: $('moodMsg').value }); if (r.ok) toast('講咗俾佢聽'); return; }
  const ad = e.target.closest('[data-adj]');
  if (ad) {
    const d = +ad.dataset.adj;
    const r = await api('adjust', { delta: d, reason: $('adjReason').value });
    if (r.ok) { toast((d > 0 ? '加咗 ' + d : '扣咗 ' + -d) + ' 分'); if (d > 0) { jump('me'); heart('gf'); } }
    return;
  }
  const da = e.target.closest('[data-del-adj]');
  if (da) { if (confirm('刪除呢次評分？')) api('adjustRemove', { id: +da.dataset.delAdj }); return; }
  const n = e.target.closest('[data-del-note]');
  if (n && confirm('刪除呢條？')) api('noteRemove', { id: +n.dataset.delNote });
});

function toLocalInput(ms) {
  const d = new Date(ms);
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
}
const QUICK = [
  ['1 個鐘', () => Date.now() + 3600000],
  ['今晚', () => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime(); }],
  ['聽日', () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(20, 0, 0, 0); return d.getTime(); }],
  ['3 日', () => { const d = new Date(); d.setDate(d.getDate() + 3); d.setHours(20, 0, 0, 0); return d.getTime(); }],
  ['1 星期', () => { const d = new Date(); d.setDate(d.getDate() + 7); d.setHours(20, 0, 0, 0); return d.getTime(); }],
  ['冇時限', () => null],
];
$('quickDue').innerHTML = QUICK.map((q, i) => '<button class="chipBtn" data-q="' + i + '">' + q[0] + '</button>').join('');
$('quickDue').addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]');
  if (!b) return;
  const v = QUICK[+b.dataset.q][1]();
  $('tDue').value = v ? toLocalInput(v) : '';
});
$('tDue').value = toLocalInput((() => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime(); })());

async function addTask() {
  const title = $('tTitle').value.trim();
  if (!title) { $('tTitle').focus(); return; }
  const due = $('tDue').value ? new Date($('tDue').value).getTime() : null;
  if (due && due < Date.now()) { toast('時限已經過咗喇，揀遲啲'); return; }
  const r = await api('add', { title, due, penalty: $('tPen').value });
  if (r.ok) { $('tTitle').value = ''; $('addBar').classList.add('closed'); toast('記低咗！' + (due ? '記住 ' + fmtDue(due) + ' 前做' : '')); }
}
$('tAdd').addEventListener('click', addTask);
$('addToggle').addEventListener('click', () => {
  $('addBar').classList.remove('closed');
  setTimeout(() => (tab === 'note' ? $('nText') : $('tTitle')).focus(), 50);
});
document.addEventListener('click', (e) => {
  if (!$('addBar').contains(e.target) && !$('addBar').classList.contains('closed') && !$('tTitle').value && !$('nText').value) $('addBar').classList.add('closed');
});
$('tTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTask(); });
async function addNote() {
  const text = $('nText').value.trim();
  if (!text) return;
  const r = await api('note', { text });
  if (r.ok) { $('nText').value = ''; $('addBar').classList.add('closed'); }
}
$('nAdd').addEventListener('click', addNote);
$('nText').addEventListener('keydown', (e) => { if (e.key === 'Enter') addNote(); });

document.querySelectorAll('.tabBtn').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('.tabBtn').forEach((x) => x.classList.toggle('on', x === b));
  $('addBar').style.display = tab === 'rate' ? 'none' : 'flex';
  $('addToggle').textContent = tab === 'note' ? '＋ 記一樣' : '＋ 加一樣';
  $('addTodo').style.display = tab === 'note' ? 'none' : 'flex';
  $('addNote').style.display = tab === 'note' ? 'flex' : 'none';
  window.scrollTo(0, 0);
  render();
}));
$('resetBtn').addEventListener('click', () => {
  if (confirm('由今日開始重新計分？之前遲咗嘅分唔再計。')) api('reset', {}).then((r) => { if (r.ok) toast('重新開始！分數返到 ' + S.score); });
});

// ---------- scene ----------
const jn = { me: 0, gf: 0 };
function jump(w) { const el = $('j-' + w); jn[w]++; el.classList.remove('jA', 'jB'); el.classList.add(jn[w] % 2 ? 'jA' : 'jB'); }
function heart(w) {
  const h = document.createElement('div');
  h.className = 'heart';
  h.style.left = (Math.round(Math.random() * 18) - 2) + 'px';
  h.innerHTML = HEART;
  $('h-' + w).appendChild(h);
  setTimeout(() => h.remove(), 1150);
}
$('tapGf').addEventListener('click', () => {
  if (curMood === 'angry' || curMood === 'furious') toast('Kaman：唔好掂我！做好啲嘢先講！'); else if (curMood === 'sad') toast('Kaman：氹下我先…'); else { heart('gf'); jump('gf'); }
});
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2800); }
let timeBg = '/assets/bg.png';
function applyBg() { const want = curMood === 'hell' ? '/assets/bg_hell.png' : timeBg; if (!$('bgImg').src.endsWith(want)) $('bgImg').src = want; }
function updateTime() {
  let h;
  try { h = parseInt(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Hong_Kong' }).format(new Date()), 10); } catch (e) { h = new Date().getHours(); }
  timeBg = '/assets/' + (h >= 6 && h < 17 ? 'bg' : h >= 17 && h < 19 ? 'bg_dusk' : 'bg_night') + '.png';
  applyBg();
}
function fit() {
  const s = Math.min(window.innerWidth, 480) / 390;
  $('scene').style.transform = 'scale(' + s + ')';
  $('sceneWrap').style.height = 'calc(' + Math.round(216 * s) + 'px + env(safe-area-inset-top))';
}
window.addEventListener('resize', fit);

let curMood = 'normal';
function tear() {
  const t = document.createElement('div');
  t.className = 'tear';
  t.style.left = (Math.random() < 0.5 ? 6 : 16) + 'px';
  t.style.top = '22px';
  t.innerHTML = TEAR;
  $('h-gf').appendChild(t);
  setTimeout(() => t.remove(), 1250);
}
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  if (curMood === 'love') { heart('gf'); setTimeout(() => heart('gf'), 300); }
  else if (curMood === 'happy') heart('gf');
  else if (curMood === 'sad') tear();
}, 1400);
setInterval(() => {
  if (curMood !== 'hell' || document.visibilityState !== 'visible') return;
  const d = document.createElement('div');
  d.className = 'dmgNum';
  d.style.left = (150 + Math.round(Math.random() * 16)) + 'px';
  d.style.top = '118px';
  d.textContent = '-' + (1 + Math.floor(Math.random() * 3));
  $('dmg').appendChild(d);
  setTimeout(() => d.remove(), 1000);
}, 1200);

// ---------- push notifications ----------
function urlB64ToUint8(s) { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
async function savePassForSW() { try { const c = await caches.open('kt-pass'); await c.put('/__pass', new Response(pass || '')); } catch (e) {} }
async function bellState() {
  let on = false;
  try { const reg = await navigator.serviceWorker.ready; on = !!(await reg.pushManager.getSubscription()) && Notification.permission === 'granted'; } catch (e) {}
  $('bellIcon').innerHTML = BELL(on);
  $('bellBtn').setAttribute('aria-label', on ? '手機通知已開' : '開手機通知');
  return on;
}
$('bellBtn').addEventListener('click', async () => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    toast(/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone 要先「加至主畫面」，再由主畫面打開先開到通知' : '呢個瀏覽器唔支援通知');
    return;
  }
  if (await bellState()) { await api('test', {}); toast('通知已經開咗，啱啱send咗個測試俾你'); return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('要喺設定度俾通知權限先得'); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(S.vapid) });
    await savePassForSW();
    await api('subscribe', { endpoint: sub.endpoint, who });
    toast(who === 'gf' ? '通知開咗！佢遲咗會話你知' : '通知開咗！到期前 2 個鐘、遲咗、Kaman 評分都會提你');
  } catch (e) { toast('開唔到通知：' + e.message); }
  bellState();
});

// ---------- gate & boot ----------
function showGate(msg) { $('gate').hidden = false; $('passErr').textContent = msg || ''; }
document.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => { who = b.dataset.who; store.set('who', who); $('whoGate').hidden = true; boot(); }));
$('passOk').addEventListener('click', () => { pass = $('passIn').value.trim(); store.set('pass', pass); $('gate').hidden = true; boot(); });
$('passIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('passOk').click(); });
async function boot() {
  if (!pass) { showGate(); return; }
  if (who !== 'me' && who !== 'gf') { $('whoGate').hidden = false; return; }
  await load();
  savePassForSW();
  bellState();
}
fit();
updateTime();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
setInterval(updateTime, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { load(); updateTime(); } });
