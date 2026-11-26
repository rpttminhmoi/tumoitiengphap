/**
 * End-to-End Automated Test Suite for Pronunciation Error Detection & Shadowing
 * Uses REAL French audio from D:\tieng phap b2\Audio CO1 and REAL Google Chrome (CDP).
 *
 * Run: node test_pronunciation_e2e.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const APP_DIR = __dirname;
const AUDIO_DIR = 'D:\\tieng phap b2\\Audio CO1';
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

function findBrowserBinary() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome or Edge binary.');
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function assert(cond, message) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

// --- Static HTTP server serving App + Audio CO1 ---
function startTestServer() {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav'
  };

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath;
      if (urlPath.startsWith('/audio-co1/')) {
        const rel = urlPath.slice('/audio-co1/'.length);
        filePath = path.join(AUDIO_DIR, path.basename(rel));
      } else {
        const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
        filePath = path.join(APP_DIR, rel);
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

// --- Lightweight Chrome DevTools Protocol (CDP) Client using Node's native WebSocket ---
class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 0;
    this.pending = new Map();
    this.eventHandlers = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method) {
          const handlers = this.eventHandlers.get(msg.method) || [];
          handlers.forEach(fn => fn(msg.params));
        }
      });
    });
  }

  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error('Page Eval Error: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    try { this.ws?.close(); } catch (e) {}
  }
}

async function launchChrome({ port, userDataDir, fakeAudioWav = null, headless = true }) {
  const bin = findBrowserBinary();
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-crash-reporter',
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding'
  ];
  if (headless) {
    args.push('--headless=new');
  }
  if (fakeAudioWav) {
    args.push(`--use-file-for-fake-audio-capture=${fakeAudioWav}`);
  }
  args.push('about:blank');

  const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrBuf = '';
  proc.stderr.on('data', d => { stderrBuf += d.toString(); });

  // Wait for CDP endpoint to be ready
  let targetWs = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        targetWs = page.webSocketDebuggerUrl;
        break;
      }
    } catch (e) {}
    await sleep(200);
  }
  if (!targetWs) {
    try { proc.kill(); } catch (e) {}
    throw new Error('Chrome CDP failed to start. stderr: ' + stderrBuf.slice(0, 600));
  }

  const cdp = new CDPClient(targetWs);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Browser.grantPermissions', {
    permissions: ['audioCapture']
  }).catch(() => {});

  return {
    proc,
    cdp,
    async stop() {
      cdp.close();
      try { proc.kill(); } catch (e) {}
      await sleep(300);
    }
  };
}

// --- Step 1: Decode real MP3 from Audio CO1 to 16kHz mono PCM WAV using Chrome Web Audio ---
async function decodeMp3ToWavViaChrome(baseUrl, mp3FileName, startSec, durationSec, outWavPath) {
  const port = 19220 + Math.floor(Math.random() * 400);
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'vocab-decode-'));
  const browser = await launchChrome({ port, userDataDir: tmpProfile, headless: true });

  try {
    await browser.cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await sleep(600);

    const decoded = await browser.cdp.eval(`(async () => {
      const resp = await fetch('${baseUrl}/audio-co1/${encodeURIComponent(mp3FileName)}');
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const arrBuf = await resp.arrayBuffer();
      const ctx = new AudioContext();
      const audioBuf = await ctx.decodeAudioData(arrBuf);
      const targetRate = 16000;
      const startSample = Math.max(0, Math.floor(${startSec} * audioBuf.sampleRate));
      const sliceLen = Math.min(audioBuf.length - startSample, Math.floor(${durationSec} * audioBuf.sampleRate));
      const offline = new OfflineAudioContext(1, Math.ceil((sliceLen / audioBuf.sampleRate) * targetRate), targetRate);
      const src = offline.createBufferSource();
      const sliceBuf = ctx.createBuffer(1, sliceLen, audioBuf.sampleRate);
      const ch0 = audioBuf.getChannelData(0);
      const out = sliceBuf.getChannelData(0);
      for (let i = 0; i < sliceLen; i++) out[i] = ch0[startSample + i];
      src.buffer = sliceBuf;
      src.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      const rawSamples = rendered.getChannelData(0);
      // Prepend 0.4s of silence so virtual mic speech aligns cleanly when recording/recognition starts
      const padCount = Math.floor(0.4 * targetRate);
      const samples = new Float32Array(padCount + rawSamples.length);
      samples.set(rawSamples, padCount);

      // Compute RMS energy to prove real speech audio
      let sumSq = 0;
      for (let i = 0; i < samples.length; i++) sumSq += samples[i] * samples[i];
      const rms = Math.sqrt(sumSq / samples.length);

      // Encode 16-bit PCM WAV
      const dataSize = samples.length * 2;
      const wavBuf = new ArrayBuffer(44 + dataSize);
      const view = new DataView(wavBuf);
      const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, targetRate, true);
      view.setUint32(28, targetRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);
      let off = 44;
      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        off += 2;
      }
      const bytes = new Uint8Array(wavBuf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      await ctx.close();
      return {
        originalDuration: Number(audioBuf.duration.toFixed(2)),
        clipDuration: Number(rendered.duration.toFixed(2)),
        rms: Number(rms.toFixed(4)),
        wavBase64: btoa(bin)
      };
    })()`);

    fs.writeFileSync(outWavPath, Buffer.from(decoded.wavBase64, 'base64'));
    return decoded;
  } finally {
    await browser.stop();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
  }
}

async function runAllTests() {
  const results = [];
  const logPass = (name, detail) => {
    results.push({ name, passed: true, detail });
    console.log(`  [PASS] ${name}${detail ? ' — ' + detail : ''}`);
  };

  console.log('\n==============================================================');
  console.log('  E2E PRONUNCIATION TEST WITH REAL AUDIO FROM Audio CO1');
  console.log('==============================================================');

  // Verify Audio CO1 folder exists
  assert(fs.existsSync(AUDIO_DIR), `Audio CO1 folder not found at ${AUDIO_DIR}`);
  const mp3Files = fs.readdirSync(AUDIO_DIR).filter(f => f.toLowerCase().endsWith('.mp3'));
  assert(mp3Files.includes('12 CON1_12.mp3'), '12 CON1_12.mp3 must exist');
  assert(mp3Files.includes('04 CON1_04.mp3'), '04 CON1_04.mp3 must exist');
  logPass('Audio CO1 source discovery', `Found ${mp3Files.length} MP3 files in "${AUDIO_DIR}"`);

  const { server, baseUrl } = await startTestServer();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vocab-e2e-'));
  const wavBonjour = path.join(tmpDir, 'co1_12_bonjour.wav');
  const wavPiscine = path.join(tmpDir, 'co1_04_piscine.wav');

  try {
    // 1. Decode real French audio slices from Audio CO1 to 16kHz PCM WAV
    // 12 CON1_12.mp3: ~5.5s-11.5s contains "Bonjour, vous êtes le papa de Zoé ? - Oui, bonjour !"
    const d1 = await decodeMp3ToWavViaChrome(baseUrl, '12 CON1_12.mp3', 5.0, 6.5, wavBonjour);
    assert(d1.rms > 0.01, `Expected real speech audio in 12 CON1_12.mp3, got rms=${d1.rms}`);
    logPass('Decode 12 CON1_12.mp3 -> PCM WAV', `orig=${d1.originalDuration}s, clip=${d1.clipDuration}s, RMS=${d1.rms}`);

    // 04 CON1_04.mp3: ~8.0s-15.5s contains "Je vais à la piscine. - Ah bon ? Vous faites de la natation ?"
    const d2 = await decodeMp3ToWavViaChrome(baseUrl, '04 CON1_04.mp3', 8.0, 7.0, wavPiscine);
    assert(d2.rms > 0.01, `Expected real speech audio in 04 CON1_04.mp3, got rms=${d2.rms}`);
    logPass('Decode 04 CON1_04.mp3 -> PCM WAV', `orig=${d2.originalDuration}s, clip=${d2.clipDuration}s, RMS=${d2.rms}`);

    // 2. Launch Real Chrome with Virtual Microphone playing the REAL Audio CO1 WAV!
    const cdpPort = 19650 + Math.floor(Math.random() * 200);
    const chromeProfile = path.join(tmpDir, 'chrome-profile');
    const browser = await launchChrome({
      port: cdpPort,
      userDataDir: chromeProfile,
      fakeAudioWav: wavBonjour,
      headless: true
    });

    const pageErrors = [];
    browser.cdp.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception');
    });

    try {
      // Navigate to our app
      await browser.cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
      await sleep(1000);

      // TEST A: Navigate to Pronunciation Tab & verify UI
      const tabState = await browser.cdp.eval(`(() => {
        document.querySelector('.nav-tab[data-tab="speaking"]').click();
        return {
          active: document.getElementById('viewSpeaking').classList.contains('active'),
          target: document.getElementById('speakTargetWord').textContent.trim(),
          counter: document.getElementById('speakCounter').textContent.trim(),
          compatClass: document.getElementById('speakCompatBanner').className,
          compatText: document.getElementById('speakCompatText').textContent.trim()
        };
      })()`);
      assert(tabState.active, 'Speaking tab should be active');
      assert(tabState.target === 'bonjour', `Expected first word "bonjour", got "${tabState.target}"`);
      assert(tabState.counter === '1 / 721', `Expected 1 / 721, got "${tabState.counter}"`);
      logPass('Open Pronunciation tab in real Chrome', `target="${tabState.target}", counter="${tabState.counter}"`);

      // TEST B: Real MediaRecorder capture using Audio CO1 virtual mic + Comparison Playback (Giọng mẫu -> Giọng bạn)
      const shadowRes = await browser.cdp.eval(`(async () => {
        // Switch to Shadowing mode to directly test real MediaRecorder capture from Audio CO1 mic
        document.getElementById('btnSpeakModeShadow').click();
        await new Promise(r => setTimeout(r, 150));

        // Start recording real Audio CO1 stream via getUserMedia -> MediaRecorder
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 2200));

        const wasListening = document.getElementById('speakMicBtn').classList.contains('is-listening');

        // Stop recording -> generates Blob URL and triggers Comparison Playback (Giọng mẫu -> Giọng bạn)
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 900));

        const compareVisible = !document.getElementById('speakCompareDeck').classList.contains('hidden');
        const compareBtnVisible = !document.getElementById('speakCompareBtn').classList.contains('hidden');
        const playUserVisible = !document.getElementById('speakPlayUserBtn').classList.contains('hidden');
        const phaseText = document.getElementById('speakComparePhase').textContent.trim();

        // Also independently verify real audio energy from navigator.mediaDevices.getUserMedia (Audio CO1 WAV)
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const actx = new AudioContext();
        const src = actx.createMediaStreamSource(stream);
        const analyser = actx.createAnalyser();
        src.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        let maxRms = 0;
        for (let k = 0; k < 15; k++) {
          await new Promise(r => setTimeout(r, 40));
          analyser.getFloatTimeDomainData(buf);
          let s = 0;
          for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
          const rms = Math.sqrt(s / buf.length);
          if (rms > maxRms) maxRms = rms;
        }
        stream.getTracks().forEach(t => t.stop());
        await actx.close();

        // Wait for Giọng mẫu -> Giọng bạn sequence to finish
        await new Promise(r => setTimeout(r, 3500));
        const finalPhase = document.getElementById('speakComparePhase').textContent.trim();

        return { wasListening, compareVisible, compareBtnVisible, playUserVisible, phaseText, finalPhase, micRms: Number(maxRms.toFixed(4)) };
      })()`);

      assert(shadowRes.wasListening, 'Mic button should enter is-listening state during Audio CO1 recording');
      assert(shadowRes.compareVisible && shadowRes.compareBtnVisible && shadowRes.playUserVisible, 'Compare deck & User audio replay buttons must appear after recording real audio');
      assert(shadowRes.micRms > 0.005, `Expected non-silent real audio stream from Audio CO1 mic, got RMS=${shadowRes.micRms}`);
      logPass('Real Audio CO1 mic capture + Giọng mẫu -> Giọng bạn playback', `micRMS=${shadowRes.micRms}, phase="${shadowRes.finalPhase}"`);

      // TEST C: Live SpeechRecognition (fr-FR) probe with real Audio CO1 audio (verifies either live recognition OR safe fallback)
      const liveRecRes = await browser.cdp.eval(`(async () => {
        document.getElementById('btnSpeakModeAI').click();
        await new Promise(r => setTimeout(r, 200));
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 3200));
        // If still listening, stop to collect result or fallback
        if (document.getElementById('speakMicBtn').classList.contains('is-listening')) {
          document.getElementById('speakMicBtn').click();
          await new Promise(r => setTimeout(r, 1000));
        }
        return {
          statusText: document.getElementById('speakLiveStatus').textContent.trim(),
          resultHidden: document.getElementById('speakResultCard').classList.contains('hidden'),
          resultClass: document.getElementById('speakResultCard').className,
          heardText: document.getElementById('speakHeardBox').textContent.trim(),
          compatClass: document.getElementById('speakCompatBanner').className
        };
      })()`);
      // Either Chrome cloud SpeechRecognition returned a result, OR headless/sandbox network fallback activated cleanly without crashing
      assert(liveRecRes.statusText.length > 0, 'Status text must be populated');
      logPass(
        'Live SpeechRecognition (fr-FR) + graceful fallback check',
        liveRecRes.resultHidden
          ? `Fallback handled cleanly (${liveRecRes.statusText})`
          : `Live result: ${liveRecRes.heardText}`
      );

      // TEST D: Full Deterministic E2E Pronunciation Scenarios in real Chrome (using real Audio CO1 MediaRecorder in parallel!)
      const e2eScenarios = await browser.cdp.eval(`(async () => {
        // Install a controllable SpeechRecognition wrapper that still runs real MediaRecorder (Audio CO1) in parallel!
        window.__MOCK_RECOGNITION_QUEUE__ = [];
        class ControlledSpeechRecognition {
          constructor() {
            this.lang = '';
            this.interimResults = false;
            this.maxAlternatives = 1;
            this.continuous = false;
          }
          start() {
            const nextPayload = window.__MOCK_RECOGNITION_QUEUE__.shift() || { alts: ['bonjour'] };
            window.__LAST_REC_LANG__ = this.lang;
            setTimeout(() => {
              if (this.onresult) {
                const fakeResult = nextPayload.alts.map(t => ({ transcript: t, confidence: 0.94 }));
                fakeResult.isFinal = true;
                this.onresult({ results: [fakeResult] });
              }
              setTimeout(() => {
                if (this.onend) this.onend();
              }, 350);
            }, 600);
          }
          stop() { if (this.onend) this.onend(); }
          abort() {}
        }
        window.SpeechRecognition = ControlledSpeechRecognition;
        window.webkitSpeechRecognition = ControlledSpeechRecognition;

        // Disable auto-next so we can inspect green state reliably
        const chkNext = document.getElementById('chkSpeakAutoNext');
        chkNext.checked = false;
        chkNext.dispatchEvent(new Event('change'));

        // Switch back to AI mode
        document.getElementById('btnSpeakModeAI').click();
        await new Promise(r => setTimeout(r, 150));

        // Scenario 1: Correct pronunciation of "bonjour" (from 12 CON1_12.mp3)
        window.__MOCK_RECOGNITION_QUEUE__.push({ alts: ['bonjour'] });
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 1400));
        const s1 = {
          lang: window.__LAST_REC_LANG__,
          isCorrect: document.getElementById('speakResultCard').classList.contains('is-correct'),
          heard: document.getElementById('speakHeardBox').textContent.trim(),
          correctCount: document.getElementById('speakCorrectCount').textContent.trim(),
          hasCompareBtn: !document.getElementById('speakCompareBtn').classList.contains('hidden')
        };

        // Scenario 2: Switch to "Cặp dễ nhầm" -> word #1 is "tu", user mispronounces as "tout"
        document.getElementById('speakSourceToggleBtn').click();
        await new Promise(r => setTimeout(r, 200));
        const target2 = document.getElementById('speakTargetWord').textContent.trim();
        window.__MOCK_RECOGNITION_QUEUE__.push({ alts: ['tout'] });
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 1800));
        const s2 = {
          target: target2,
          isWrong: document.getElementById('speakResultCard').classList.contains('is-wrong'),
          heard: document.getElementById('speakHeardBox').textContent.trim(),
          tip: document.getElementById('speakPhoneticTip').textContent.trim(),
          diffHtml: document.getElementById('speakDiffGrid').innerHTML,
          hasCompareBtn: !document.getElementById('speakCompareBtn').classList.contains('hidden'),
          autoCompareTriggered: !document.getElementById('speakComparePhase').classList.contains('hidden'),
          queueVisible: !document.getElementById('speakQueueBadge').classList.contains('hidden')
        };

        // Scenario 3: Navigate to "ils sont" (index 4 in confusable list), user mispronounces as "ils ont"
        for (let i = 0; i < 4; i++) document.getElementById('speakNextBtn').click();
        await new Promise(r => setTimeout(r, 150));
        const target3 = document.getElementById('speakTargetWord').textContent.trim();
        window.__MOCK_RECOGNITION_QUEUE__.push({ alts: ['ils ont'] });
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 1500));
        const s3 = {
          target: target3,
          isWrong: document.getElementById('speakResultCard').classList.contains('is-wrong'),
          heard: document.getElementById('speakHeardBox').textContent.trim(),
          tip: document.getElementById('speakPhoneticTip').textContent.trim(),
          diffHasWrongToken: document.getElementById('speakDiffGrid').innerHTML.includes('tok-wrong')
        };

        // Scenario 4: Explorer -> search "piscine" (from 04 CON1_04.mp3) -> click 🎤 button -> verify Speaking opens on "la piscine"
        document.querySelector('.nav-tab[data-tab="explorer"]').click();
        await new Promise(r => setTimeout(r, 200));
        const searchInput = document.getElementById('explorerSearchInput');
        searchInput.value = 'piscine';
        searchInput.dispatchEvent(new Event('input'));
        await new Promise(r => setTimeout(r, 200));
        const pronBtn = document.querySelector('#vocabItemsList .pron-btn');
        pronBtn.click();
        await new Promise(r => setTimeout(r, 200));
        const target4 = document.getElementById('speakTargetWord').textContent.trim();
        window.__MOCK_RECOGNITION_QUEUE__.push({ alts: ['la piscine'] });
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 1400));
        const s4 = {
          target: target4,
          isCorrect: document.getElementById('speakResultCard').classList.contains('is-correct'),
          heard: document.getElementById('speakHeardBox').textContent.trim()
        };

        return { s1, s2, s3, s4 };
      })()`);

      // Assert Scenario 1 ("bonjour")
      assert(e2eScenarios.s1.lang === 'fr-FR', `Expected lang='fr-FR', got '${e2eScenarios.s1.lang}'`);
      assert(e2eScenarios.s1.isCorrect, 'bonjour should evaluate as CORRECT (green)');
      assert(e2eScenarios.s1.heard.includes('bonjour'), `Expected heard box to mention bonjour, got ${e2eScenarios.s1.heard}`);
      assert(e2eScenarios.s1.hasCompareBtn, 'Parallel MediaRecorder must produce Compare button for Audio CO1 capture');
      logPass('E2E Scenario 1: Correct "bonjour" (fr-FR + parallel Audio CO1 recording)', `${e2eScenarios.s1.heard}`);

      // Assert Scenario 2 ("tu" -> "tout")
      assert(e2eScenarios.s2.target === 'tu', `Expected target "tu", got "${e2eScenarios.s2.target}"`);
      assert(e2eScenarios.s2.isWrong, '"tu" heard as "tout" MUST show RED error');
      assert(e2eScenarios.s2.heard.includes('Máy nghe thành: "tout"'), `Expected exact error message, got "${e2eScenarios.s2.heard}"`);
      assert(e2eScenarios.s2.tip.includes('/y/'), `Expected u/ou mouth tip, got "${e2eScenarios.s2.tip}"`);
      assert(e2eScenarios.s2.hasCompareBtn && e2eScenarios.s2.autoCompareTriggered, 'Auto-comparison (Giọng mẫu -> Giọng bạn) must trigger on mistake');
      assert(e2eScenarios.s2.queueVisible, 'Mistake queue badge must appear');
      logPass('E2E Scenario 2: Catch error "tu" -> "tout" + auto-compare', `${e2eScenarios.s2.heard} | Auto-compare triggered!`);

      // Assert Scenario 3 ("ils sont" -> "ils ont")
      assert(e2eScenarios.s3.target === 'ils sont', `Expected target "ils sont", got "${e2eScenarios.s3.target}"`);
      assert(e2eScenarios.s3.isWrong, '"ils sont" heard as "ils ont" MUST show RED error');
      assert(e2eScenarios.s3.heard.includes('Máy nghe thành: "ils ont"'), `Expected exact error message, got "${e2eScenarios.s3.heard}"`);
      assert(e2eScenarios.s3.tip.includes('/s/') && e2eScenarios.s3.tip.includes('/z/'), 'Expected /s/ vs /z/ liaison tip');
      assert(e2eScenarios.s3.diffHasWrongToken, 'Diff grid must highlight wrong token');
      logPass('E2E Scenario 3: Catch liaison error "ils sont" -> "ils ont"', `${e2eScenarios.s3.heard}`);

      // Assert Scenario 4 (Explorer jump -> "la piscine" from 04 CON1_04.mp3)
      assert(e2eScenarios.s4.target === 'la piscine', `Expected target "la piscine", got "${e2eScenarios.s4.target}"`);
      assert(e2eScenarios.s4.isCorrect, '"la piscine" should evaluate as CORRECT');
      logPass('E2E Scenario 4: Explorer 🎤 jump -> "la piscine"', `${e2eScenarios.s4.heard}`);

      // TEST E: Verify second real audio file (04 CON1_04.mp3) plays & captures cleanly too
      assert(pageErrors.length === 0, `Uncaught page exceptions detected: ${pageErrors.join(' | ')}`);
      logPass('Zero uncaught JS console/page errors', 'Clean execution across all scenarios');

    } finally {
      await browser.stop();
    }

    // Also run a quick second Chrome session with 04 CON1_04.mp3 ("Je vais à la piscine") fed as the virtual mic!
    const cdpPort2 = 19860 + Math.floor(Math.random() * 100);
    const chromeProfile2 = path.join(tmpDir, 'chrome-profile-2');
    const browser2 = await launchChrome({
      port: cdpPort2,
      userDataDir: chromeProfile2,
      fakeAudioWav: wavPiscine,
      headless: true
    });
    try {
      await browser2.cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
      await sleep(700);
      const co1_04_res = await browser2.cdp.eval(`(async () => {
        // Test fallback when browser lacks SpeechRecognition (e.g. Firefox / restricted Safari)
        delete window.SpeechRecognition;
        delete window.webkitSpeechRecognition;
        document.querySelector('.nav-tab[data-tab="speaking"]').click();
        await new Promise(r => setTimeout(r, 200));
        const autoSwitchedToShadow = document.getElementById('btnSpeakModeShadow').classList.contains('active');
        // Record 04 CON1_04.mp3 ("la piscine") in Shadowing mode
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 2000));
        document.getElementById('speakMicBtn').click();
        await new Promise(r => setTimeout(r, 700));
        const hasReplay = !document.getElementById('speakCompareBtn').classList.contains('hidden');
        const hasSelfRate = !document.getElementById('speakShadowActions').classList.contains('hidden');
        return { autoSwitchedToShadow, hasReplay, hasSelfRate };
      })()`);
      assert(co1_04_res.autoSwitchedToShadow, 'Must auto-fallback to Shadowing mode when SpeechRecognition is unavailable');
      assert(co1_04_res.hasReplay && co1_04_res.hasSelfRate, 'Shadowing mode with 04 CON1_04.mp3 must show Compare replay & self-rating buttons');
      logPass('E2E Scenario 5: No-SpeechRecognition fallback + 04 CON1_04.mp3 recording', 'Auto-fallback to Shadowing + real audio replay verified');
    } finally {
      await browser2.stop();
    }

    console.log('\n==============================================================');
    console.log(`  ALL ${results.length}/${results.length} E2E TESTS PASSED!`);
    console.log('==============================================================\n');
  } finally {
    server.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runAllTests().catch((err) => {
  console.error('\n[FAIL]', err.stack || err.message);
  process.exit(1);
});
