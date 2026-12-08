// Maya 錄音機 v1
'use strict';
const SR = 16000;
const $ = (id) => document.getElementById(id);

// ---------- 小工具 ----------
function toast(t, ms = 2600) {
  const el = $('toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), ms);
}
function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
function fmtSrt(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}
function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function stamp(ts) {
  const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function extOf(type, name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || ''); if (m) return m[1].toLowerCase();
  if (/mp4|m4a|aac/.test(type)) return 'm4a';
  if (/webm/.test(type)) return 'webm';
  if (/ogg/.test(type)) return 'ogg';
  if (/wav/.test(type)) return 'wav';
  if (/mpeg|mp3/.test(type)) return 'mp3';
  return 'bin';
}
function baseName(name) { return String(name || '').replace(/\.[a-z0-9]{1,5}$/i, ''); }

// 簡轉繁
let conv = null;
try { conv = window.OpenCC ? OpenCC.Converter({ from: 'cn', to: 'twp' }) : null; } catch (e) { conv = null; }
function toTrad(t) { return ($('tradChk').checked && conv) ? conv(t) : t; }

// Whisper 在沒聲音時常會冒出的假句子
const JUNK = [/字幕(由|提供|製作|志願者)/, /請不吝點贊/, /訂閱.*(頻道|點贊)/, /明鏡與點點/, /Amara\.org/i, /^[\s.。,，!！?？…]*$/, /感謝(您的)?(觀看|收看)/, /謝謝(大家)?(觀看|收看)/];
function cleanText(t) {
  t = (t || '').trim();
  if (JUNK.some((r) => r.test(t))) return '';
  return t;
}

// ---------- 儲存（IndexedDB） ----------
const DB_NAME = 'maya-recorder', STORE = 'items';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode); fn(t.objectStore(STORE));
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const putItem = (it) => tx('readwrite', (s) => { s.put(it); });
const delItem = (id) => tx('readwrite', (s) => { s.delete(id); });
async function readReq(fn) {
  const d = await db();
  return new Promise((res, rej) => { const q = fn(d.transaction(STORE, 'readonly').objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
const getItem = (id) => readReq((s) => s.get(id));
const allItems = async () => (await readReq((s) => s.getAll())) || [];
// 轉換進度只放記憶體，不重寫整個檔案
const statusMap = new Map();
function setStatus(id, t) { if (t) statusMap.set(id, t); else statusMap.delete(id); refresh(id); }
const stOf = (it) => statusMap.has(it.id) ? statusMap.get(it.id) : (it.status || '');
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

// ---------- 語音辨識 worker ----------
let worker = null, modelReady = '', jobSeq = 0;
const jobs = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'download') {
      const pct = m.total ? Math.min(100, Math.round(m.loaded / m.total * 100)) : 0;
      $('dlBar').hidden = false; $('dlBar').firstElementChild.style.width = pct + '%';
      $('modelStatus').textContent = `下載模型中… ${pct}%（${(m.loaded / 1048576).toFixed(0)} MB）`;
    } else if (m.type === 'status') {
      $('modelStatus').textContent = m.text;
    } else if (m.type === 'ready') {
      modelReady = m.model; $('dlBar').hidden = true;
      $('modelStatus').textContent = `模型已就緒（${m.device === 'webgpu' ? '快速模式' : '一般模式，會比較慢'}）`;
      $('loadBtn').disabled = false;
    } else if (m.type === 'error') {
      $('modelStatus').textContent = m.text; $('loadBtn').disabled = false; $('dlBar').hidden = true;
      for (const [, j] of jobs) j.reject(new Error(m.text)); jobs.clear();
    } else if (m.type === 'result') {
      const j = jobs.get(m.id); if (!j) return; jobs.delete(m.id);
      if (m.error) j.reject(new Error(m.error)); else j.resolve(m.text);
    }
  };
  worker.onerror = (e) => {
    const t = '轉文字程式載入失敗，請確認有連上網路後重新整理（' + (e.message || '未知原因') + '）';
    $('modelStatus').textContent = t; $('loadBtn').disabled = false; $('dlBar').hidden = true;
    for (const [, j] of jobs) j.reject(new Error(t)); jobs.clear();
    try { worker.terminate(); } catch (x) {}
    worker = null; modelReady = '';
  };
  return worker;
}
function currentModel() { return $('modelSel').value; }
function transcribeChunk(audio) {
  const id = ++jobSeq;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'transcribe', id, audio, model: currentModel(), language: $('langSel').value }, [audio.buffer]);
  });
}
$('loadBtn').onclick = () => { $('loadBtn').disabled = true; getWorker().postMessage({ type: 'load', model: currentModel() }); };
$('modelSel').onchange = () => {
  localStorage.setItem('maya-model', currentModel());
  if (modelReady !== currentModel()) $('modelStatus').textContent = '換了模型，下次轉文字時會載入（第一次要下載）。';
};
$('langSel').onchange = () => localStorage.setItem('maya-lang', $('langSel').value);
$('tradChk').onchange = () => localStorage.setItem('maya-trad', $('tradChk').checked ? '1' : '0');

// ---------- 聲音切段 ----------
function rms(a, s, e) { let x = 0; for (let i = s; i < e; i++) x += a[i] * a[i]; return Math.sqrt(x / Math.max(1, e - s)); }
// 在 [start+minS, start+maxS] 之間找最安靜的地方切
function findCut(pcm, start, minS, maxS) {
  if (pcm.length - start <= maxS * SR) return pcm.length;
  const lo = start + minS * SR, hi = start + maxS * SR, win = SR / 10 | 0;
  let best = hi, bestE = Infinity;
  for (let i = lo; i + win <= hi; i += win) { const e = rms(pcm, i, i + win); if (e < bestE) { bestE = e; best = i + (win >> 1); } }
  return best;
}
function splitPcm(pcm) {
  const segs = []; let s = 0;
  while (s < pcm.length) { const e = findCut(pcm, s, 20, 29); segs.push([s, e]); s = e; }
  return segs;
}
async function decodeToPcm(blob) {
  const buf = await blob.arrayBuffer();
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(1, SR, SR);
  const audio = await new Promise((res, rej) => {
    const p = ctx.decodeAudioData(buf, res, rej);
    if (p && p.then) p.then(res, rej);
  });
  if (audio.numberOfChannels === 1) return audio.getChannelData(0).slice();
  const out = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) { const d = audio.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i]; }
  for (let i = 0; i < out.length; i++) out[i] /= audio.numberOfChannels;
  return out;
}

// ---------- 整個檔案轉逐字稿 ----------
const busy = new Set();
async function transcribeItem(id) {
  if (busy.has(id)) return; busy.add(id);
  try {
    let it = await getItem(id); if (!it) return;
    setStatus(id, '讀取聲音中…');
    let pcm;
    try { pcm = await decodeToPcm(it.blob); }
    catch (e) { it.status = '讀不到這個檔案的聲音，可能是格式不支援'; statusMap.delete(id); await putItem(it); refresh(id); toast(it.status); return; }
    if (!it.duration) { it.duration = pcm.length / SR; await putItem(it); }
    const segs = splitPcm(pcm), out = [];
    for (let k = 0; k < segs.length; k++) {
      const [s, e] = segs[k];
      setStatus(id, `轉文字中 ${k + 1}/${segs.length} 段`);
      if (rms(pcm, s, e) < 0.003) continue; // 幾乎沒聲音就跳過
      const text = cleanText(toTrad(await transcribeChunk(pcm.slice(s, e))));
      if (text) out.push({ start: s / SR, end: e / SR, text });
    }
    it = await getItem(id); if (!it) return;
    it.segments = out; it.transcript = out.map((x) => x.text).join('\n'); it.status = ''; it.done = true;
    statusMap.delete(id); await putItem(it); refresh(id);
    toast(out.length ? `「${it.name}」逐字稿好了` : `「${it.name}」沒有聽到說話的聲音`);
  } catch (e) {
    statusMap.delete(id);
    const it = await getItem(id);
    if (it) { it.status = '轉文字失敗：' + e.message; await putItem(it); refresh(id); }
  } finally { busy.delete(id); }
}

// ---------- 錄音 ----------
let mode = localStorage.getItem('maya-mode') || 'after';
let rec = null; // 錄音中的狀態
function setMode(m) {
  mode = m; localStorage.setItem('maya-mode', m);
  document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('sel', b.dataset.mode === m));
}
document.querySelectorAll('#modeSeg button').forEach((b) => b.onclick = () => { if (!rec) setMode(b.dataset.mode); else toast('錄音中不能換模式'); });
setMode(mode);

function pickMime() {
  const c = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  for (const t of c) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
  return '';
}

const WORKLET = `class P extends AudioWorkletProcessor{process(i){const c=i[0];if(c&&c[0])this.port.postMessage(c[0].slice(0));return true}}registerProcessor('maya-pcm',P);`;

async function startRec() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('這個瀏覽器不能錄音，請用 Safari 或 Chrome 打開'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { toast('沒有拿到麥克風權限，請到設定允許麥克風'); return; }
  const mime = pickMime();
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec = { stream, mr, chunks, t0: Date.now(), live: mode === 'live', segments: [], pending: Promise.resolve(), buf: [], bufLen: 0, offset: 0, ctx: null };
  mr.start(1000);

  if (rec.live) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      rec.ctx = ctx; rec.ratio = ctx.sampleRate / SR;
      const src = ctx.createMediaStreamSource(stream);
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(ctx, 'maya-pcm');
      node.port.onmessage = (e) => onPcm(e.data);
      const mute = ctx.createGain(); mute.gain.value = 0;
      src.connect(node); node.connect(mute); mute.connect(ctx.destination);
      rec.node = node;
      $('liveText').hidden = false; $('liveText').textContent = '（開始說話，大約 10 秒後會出現文字）';
      if (modelReady !== currentModel()) getWorker().postMessage({ type: 'load', model: currentModel() });
    } catch (e) {
      rec.live = false; toast('這台裝置不支援邊錄邊出字，改成錄完再轉');
    }
  } else { $('liveText').hidden = true; }

  try { rec.wake = navigator.wakeLock ? await navigator.wakeLock.request('screen') : null; } catch (e) { rec.wake = null; }
  $('recBtn').classList.add('on'); $('recBtn').textContent = '⏹ 停止錄音';
  $('timer').hidden = false; $('timer').textContent = '00:00';
  rec.tick = setInterval(() => { $('timer').textContent = fmtTime((Date.now() - rec.t0) / 1000); }, 500);
}

// 把麥克風的聲音降到 16k 存起來，滿 12 秒就送去辨識
function onPcm(f32) {
  if (!rec || !rec.live) return;
  const r = rec.ratio, n = Math.floor(f32.length / r), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.floor(i * r), b = Math.min(f32.length, Math.floor((i + 1) * r)); let s = 0; for (let j = a; j < b; j++) s += f32[j]; out[i] = s / Math.max(1, b - a); }
  rec.buf.push(out); rec.bufLen += n;
  if (rec.bufLen >= 12 * SR) flushLive(false);
}
function flushLive(final) {
  if (!rec || !rec.bufLen) return;
  const all = new Float32Array(rec.bufLen); let p = 0; for (const b of rec.buf) { all.set(b, p); p += b.length; }
  const cut = final ? all.length : findCut(all, 0, 6, 12);
  const seg = all.slice(0, cut), rest = all.slice(cut);
  rec.buf = rest.length ? [rest] : []; rec.bufLen = rest.length;
  const start = rec.offset / SR; rec.offset += seg.length; const end = rec.offset / SR;
  const r = rec;
  if (seg.length < SR * 0.5 || rms(seg, 0, seg.length) < 0.003) return;
  r.pending = r.pending.then(async () => {
    try {
      const text = cleanText(toTrad(await transcribeChunk(seg)));
      if (text) { r.segments.push({ start, end, text }); if (rec === r || r.showing) showLive(r); }
    } catch (e) { r.error = e.message; }
  });
}
function showLive(r) { $('liveText').textContent = r.segments.map((s) => s.text).join('\n') || '…'; }

async function stopRec() {
  const r = rec; if (!r) return;
  clearInterval(r.tick);
  const stopped = new Promise((res) => { r.mr.onstop = res; });
  r.mr.stop(); await stopped;
  r.stream.getTracks().forEach((t) => t.stop());
  if (r.wake) try { r.wake.release(); } catch (e) {}
  const dur = (Date.now() - r.t0) / 1000;
  const blob = new Blob(r.chunks, { type: r.mr.mimeType || r.chunks[0]?.type || 'audio/mp4' });
  const id = newId(), now = Date.now();
  const item = { id, name: `錄音_${stamp(now)}`, kind: 'rec', type: blob.type, ext: extOf(blob.type), blob, size: blob.size, duration: dur, created: now, transcript: '', segments: [], status: '' };
  $('recBtn').classList.remove('on'); $('recBtn').textContent = '🎙️ 開始錄音'; $('timer').hidden = true;

  if (r.live) {
    flushLive(true);
    if (r.node) r.node.port.onmessage = null;
    if (r.ctx) r.ctx.close();
    r.showing = true; rec = null;
    await putItem(item); setStatus(id, '整理最後幾句中…'); openDetail(id);
    await r.pending;
    const it = await getItem(id); if (!it) return;
    it.segments = r.segments; it.transcript = r.segments.map((s) => s.text).join('\n');
    it.done = r.segments.length > 0;
    it.status = (!it.done && r.error) ? '轉文字失敗：' + r.error : '';
    statusMap.delete(id); await putItem(it); refresh(id);
    toast(it.done ? '錄音和逐字稿都存好了' : (r.error ? '錄音存好了，但轉文字失敗，可以再按「轉逐字稿」' : '錄音存好了，沒有聽到說話的聲音'));
  } else {
    rec = null;
    await putItem(item); refresh(id); openDetail(id);
    transcribeItem(id);
  }
}
$('recBtn').onclick = () => { if (rec) stopRec(); else startRec(); };

// ---------- 匯入 ----------
$('fileInput').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  for (const f of files) {
    const video = /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name) && !/^audio\//.test(f.type);
    const id = newId();
    const item = { id, name: baseName(f.name) || '未命名', kind: video ? 'video' : 'audio', type: f.type, ext: extOf(f.type, f.name), blob: f, size: f.size, duration: 0, created: Date.now(), transcript: '', segments: [], status: '' };
    statusMap.set(id, '排隊中');
    try { await putItem(item); } catch (err) { toast('存不下來，可能是裝置空間不夠'); continue; }
    refresh(id);
  }
  toast(`匯入 ${files.length} 個檔案，開始轉逐字稿`);
  for (const [qid, st] of [...statusMap]) if (st === '排隊中') await transcribeItem(qid);
};

// ---------- 清單 ----------
let openId = null;
async function refresh(changedId) {
  await renderList();
  if (changedId && changedId === openId) renderDetail();
}
const KIND = { rec: ['🎙️', '錄音'], audio: ['🎵', '音訊'], video: ['🎬', '影片'] };
async function renderList() {
  let items = await allItems();
  const q = $('searchBox').value.trim().toLowerCase(), type = $('typeSel').value, sort = $('sortSel').value;
  $('countInfo').textContent = `共 ${items.length} 個`;
  if (type !== 'all') items = items.filter((x) => x.kind === type);
  if (q) items = items.filter((x) => x.name.toLowerCase().includes(q) || (x.transcript || '').toLowerCase().includes(q));
  items.sort((a, b) => sort === 'old' ? a.created - b.created : sort === 'name' ? a.name.localeCompare(b.name, 'zh-Hant') : b.created - a.created);
  const ul = $('list');
  if (!items.length) { ul.innerHTML = `<li class="empty">${q ? '找不到符合的檔案' : '還沒有檔案，錄一段或匯入看看'}</li>`; return; }
  ul.innerHTML = items.map((x) => {
    const [ic] = KIND[x.kind] || KIND.audio;
    const st = stOf(x);
    const tag = st ? `<span class="tag">${escapeHtml(st.length > 12 ? st.slice(0, 12) + '…' : st)}</span>` : (x.done ? '<span class="tag done">有逐字稿</span>' : '<span class="tag">未轉</span>');
    return `<li data-id="${x.id}"><div class="ico ${x.kind}">${ic}</div><div class="meta"><div class="name">${escapeHtml(x.name)}</div><div class="sub">${fmtDate(x.created)} · ${x.duration ? fmtTime(x.duration) : '—'} · ${(x.size / 1048576).toFixed(1)} MB</div></div>${tag}</li>`;
  }).join('');
  ul.querySelectorAll('li[data-id]').forEach((li) => li.onclick = () => openDetail(li.dataset.id));
}
$('searchBox').oninput = renderList; $('sortSel').onchange = renderList; $('typeSel').onchange = renderList;

// ---------- 詳細頁 ----------
let mediaUrl = null;
function openDetail(id) { openId = id; renderDetail(true); $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
async function renderDetail(fresh) {
  const box = $('detail'); const it = openId && await getItem(openId);
  if (!it) { box.hidden = true; return; }
  box.hidden = false;
  const ta = $('tx');
  // 正在編輯逐字稿時不要整頁重畫，避免打字被蓋掉
  if (!fresh && ta && document.activeElement === ta) { const st = $('dStatus'); if (st) st.textContent = stOf(it); return; }
  if (mediaUrl) URL.revokeObjectURL(mediaUrl);
  mediaUrl = URL.createObjectURL(it.blob);
  const player = it.kind === 'video' ? `<video controls playsinline src="${mediaUrl}"></video>` : `<audio controls src="${mediaUrl}"></audio>`;
  const working = busy.has(it.id) || statusMap.has(it.id);
  box.innerHTML = `
    <div class="row" style="justify-content:space-between"><h2>${KIND[it.kind]?.[0] || ''} 詳細</h2><button id="dClose">關閉</button></div>
    <div class="row"><input type="text" id="dName" value="${escapeHtml(it.name)}" style="flex:1;min-width:0"><button id="dRename">改名</button></div>
    ${player}
    <div class="hint" id="dStatus">${escapeHtml(stOf(it))}</div>
    <div class="row" style="margin:8px 0">
      <button class="primary" id="dTrans" ${working ? 'disabled' : ''}>${it.done ? '重新轉逐字稿' : '轉逐字稿'}</button>
      <button id="dSaveAudio">存音檔</button>
      <button id="dSaveTxt" ${it.transcript ? '' : 'disabled'}>存逐字稿</button>
      <button id="dSaveSrt" ${it.segments && it.segments.length ? '' : 'disabled'}>存字幕檔</button>
      <button id="dCopy" ${it.transcript ? '' : 'disabled'}>複製文字</button>
      <button class="danger" id="dDel">刪除</button>
    </div>
    <textarea id="tx" placeholder="逐字稿會出現在這裡。可以直接修改錯字，改完按「儲存修改」。">${escapeHtml(it.transcript || '')}</textarea>
    <div class="row" style="margin-top:8px"><button id="dSaveEdit">儲存修改</button><span class="hint">一行是一段；不改行數的話，字幕檔的時間也會跟著保留。</span></div>`;
  $('dClose').onclick = () => { openId = null; box.hidden = true; if (mediaUrl) { URL.revokeObjectURL(mediaUrl); mediaUrl = null; } };
  $('dRename').onclick = async () => { const x = await getItem(it.id); x.name = $('dName').value.trim() || x.name; await putItem(x); renderList(); toast('改好了'); };
  $('dTrans').onclick = () => { $('dTrans').disabled = true; transcribeItem(it.id); };
  $('dSaveAudio').onclick = () => saveFile(it.blob, `${it.name}.${it.ext || extOf(it.type)}`, it.type);
  $('dSaveTxt').onclick = () => saveFile(new Blob([withTimes(it)], { type: 'text/plain;charset=utf-8' }), `${it.name}_逐字稿.txt`, 'text/plain');
  $('dSaveSrt').onclick = () => saveFile(new Blob([toSrt(it)], { type: 'application/x-subrip;charset=utf-8' }), `${it.name}.srt`, 'text/plain');
  $('dCopy').onclick = async () => { try { await navigator.clipboard.writeText($('tx').value); toast('已複製'); } catch (e) { $('tx').select(); document.execCommand('copy'); toast('已複製'); } };
  $('dDel').onclick = async () => { if (!confirm(`確定刪除「${it.name}」？刪掉就救不回來了。`)) return; await delItem(it.id); openId = null; box.hidden = true; renderList(); toast('已刪除'); };
  $('dSaveEdit').onclick = async () => {
    const x = await getItem(it.id); const text = $('tx').value; const lines = text.split('\n');
    if (x.segments && x.segments.length === lines.length) x.segments = x.segments.map((s, i) => ({ ...s, text: lines[i] }));
    else x.segments = [];
    x.transcript = text; x.done = !!text.trim(); x.status = ''; await putItem(x); renderList(); renderDetail(true); toast('修改存好了');
  };
}
function withTimes(it) {
  const head = `${it.name}\n${fmtDate(it.created)}　長度 ${fmtTime(it.duration)}\n\n`;
  if (it.segments && it.segments.length) return head + it.segments.map((s) => `[${fmtTime(s.start)}] ${s.text}`).join('\n') + '\n';
  return head + (it.transcript || '') + '\n';
}
function toSrt(it) { return it.segments.map((s, i) => `${i + 1}\n${fmtSrt(s.start)} --> ${fmtSrt(s.end)}\n${s.text}\n`).join('\n'); }
async function saveFile(blob, name, type) {
  const file = new File([blob], name, { type: blob.type || type });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

// ---------- 開始 ----------
(async function init() {
  const m = localStorage.getItem('maya-model');
  if (m && [...$('modelSel').options].some((o) => o.value === m)) $('modelSel').value = m;
  else if (!/iPhone|iPad|Android/.test(navigator.userAgent) && !('ontouchend' in document)) $('modelSel').value = 'onnx-community/whisper-small';
  const l = localStorage.getItem('maya-lang'); if (l) $('langSel').value = l;
  $('tradChk').checked = localStorage.getItem('maya-trad') !== '0';
  if (!conv) $('tradChk').parentElement.title = '繁體轉換沒有載入';
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const s = await navigator.storage.estimate();
      $('storageInfo').textContent = `目前用了 ${(s.usage / 1048576).toFixed(0)} MB，大約還能用 ${((s.quota - s.usage) / 1073741824).toFixed(1)} GB。`;
    }
  } catch (e) {}
  renderList();
})();
