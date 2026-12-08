// Maya 錄音機：在裝置上跑 Whisper 語音辨識（聲音不會上傳）
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

env.allowLocalModels = false;
env.useBrowserCache = true;

let asr = null;
let loadedKey = '';
let device = 'wasm';

async function pickDevice() {
  try {
    if (!self.navigator || !navigator.gpu) return { device: 'wasm', f16: false };
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { device: 'wasm', f16: false };
    return { device: 'webgpu', f16: adapter.features.has('shader-f16') };
  } catch (e) {
    return { device: 'wasm', f16: false };
  }
}

async function load(model) {
  if (asr && loadedKey === model) {
    self.postMessage({ type: 'ready', model, device });
    return;
  }
  const files = {};
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.file) {
      files[p.file] = { loaded: p.loaded || 0, total: p.total || 0 };
      let loaded = 0, total = 0;
      for (const f of Object.values(files)) { loaded += f.loaded; total += f.total; }
      self.postMessage({ type: 'download', loaded, total });
    }
  };
  const pick = await pickDevice();
  const tries = [];
  if (pick.device === 'webgpu') {
    let dtype;
    if (/large-v3-turbo/.test(model)) dtype = pick.f16 ? { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' } : { encoder_model: 'q4', decoder_model_merged: 'q4' };
    else if (/small/.test(model)) dtype = { encoder_model: pick.f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' };
    else dtype = { encoder_model: 'fp32', decoder_model_merged: 'q4' };
    tries.push({ device: 'webgpu', dtype });
  }
  tries.push({ device: 'wasm', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' } });

  let lastErr = null;
  for (const opt of tries) {
    try {
      self.postMessage({ type: 'status', text: opt.device === 'webgpu' ? '用顯示晶片（快速模式）載入中…' : '用一般模式載入中…' });
      asr = await pipeline('automatic-speech-recognition', model, { ...opt, progress_callback });
      loadedKey = model;
      device = opt.device;
      self.postMessage({ type: 'ready', model, device });
      return;
    } catch (e) {
      lastErr = e;
      asr = null;
    }
  }
  self.postMessage({ type: 'error', text: '模型載入失敗：' + (lastErr && lastErr.message ? lastErr.message : lastErr) });
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'load') {
    await load(msg.model);
  } else if (msg.type === 'transcribe') {
    try {
      if (!asr || loadedKey !== msg.model) await load(msg.model);
      if (!asr) throw new Error('模型還沒載入');
      const opts = { task: 'transcribe' };
      if (msg.language && msg.language !== 'auto') opts.language = msg.language;
      if (msg.audio.length > 30 * 16000) { opts.chunk_length_s = 30; opts.stride_length_s = 5; }
      const out = await asr(msg.audio, opts);
      self.postMessage({ type: 'result', id: msg.id, text: (out && out.text) || '' });
    } catch (err) {
      self.postMessage({ type: 'result', id: msg.id, text: '', error: String(err && err.message ? err.message : err) });
    }
  }
};
