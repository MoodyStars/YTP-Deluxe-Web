/* YTP Deluxe — Prototype application logic
   - Canvas-based preview with many simulated effects
   - Web Audio for audio processing
   - MediaRecorder to capture canvas + audio to WebM
   - Optional ffmpeg.wasm conversion to MP4 (requires loading FFmpeg lib)
*/

(async () => {
  // UI elements
  const videoFileInput = document.getElementById('video-file');
  const audioFileInput = document.getElementById('audio-file');
  const sourceVideo = document.getElementById('source-video');
  const canvas = document.getElementById('preview-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const effectListEl = document.getElementById('effect-list');
  const applyPreviewBtn = document.getElementById('apply-preview');
  const playPreviewBtn = document.getElementById('play-preview');
  const stopPreviewBtn = document.getElementById('stop-preview');
  const exportBtn = document.getElementById('export-video');
  const exportMp4Btn = document.getElementById('export-mp4');
  const probSlider = document.getElementById('probability');
  const probValue = document.getElementById('probability-value');
  const maxLevel = document.getElementById('max-level');
  const levelValue = document.getElementById('level-value');
  const volumeSlider = document.getElementById('volume');
  const exportStatus = document.getElementById('export-status');
  const saveProjectBtn = document.getElementById('save-project');
  const loadProjectInput = document.getElementById('load-project');

  // Effect definitions. Each effect has:
  // - id, name
  // - applyFrame(ctx, frameData, frameIndex, opts) => modifies canvas per-frame
  // - may also have audio processor name to be used in WebAudio chain
  const EFFECTS = [
    { id: 'add-random-sound', name: 'Add Random Sound' },
    { id: 'reverse-clip', name: 'Reverse Clip' },
    { id: 'speedwarp', name: 'Speed Up / Slow Down' },
    { id: 'chorus', name: 'Chorus Effect' },
    { id: 'vibrato', name: 'Vibrato / Pitch Bend' },
    { id: 'stutter', name: 'Stutter Loop' },
    { id: 'earrape', name: 'Earrape Mode' },
    { id: 'autotune', name: 'Auto-Tune Chaos' },
    { id: 'dance-squid', name: 'Add Dance & Squidward Mode' },
    { id: 'invert', name: 'Invert Colors' },
    { id: 'rainbow', name: 'Rainbow Overlay' },
    { id: 'mirror', name: 'Mirror Mode' },
    { id: 'sus', name: 'Sus Effect' },
    { id: 'explosion-spam', name: 'Explosion Spam' },
    { id: 'frame-shuffle', name: 'Frame Shuffle' },
    { id: 'complete', name: 'YTP Deluxe Complete' },
    { id: 'meme-inject', name: 'Meme Injection' },
    { id: 'sentence-mix', name: 'Sentence Mixing' },
    { id: 'auto-src', name: 'Auto Source Switcher' },
    { id: 'classic-nostalgia', name: 'Classic Nostalgia Mode' },
    { id: 'random-shuffle', name: 'Random Clip Shuffle' },
    { id: 'green-portal', name: 'Green Screen Portal' },
    { id: 'random-sound-inject', name: 'Random Sound Injection' },
    { id: 'random-cuts', name: 'Random Cuts Effect' },
    { id: 'trailing-rev', name: 'Trailing Reversed Effects' },
    { id: 'low-harmony', name: 'Low Harmony' },
    { id: 'recall', name: 'Recall Effect' },
    { id: 'pitch-shift', name: 'Pitch Shift Effect' },
    { id: 'dankify', name: 'Dankify Effect' },
    { id: 'confusion', name: 'Confusion Effect' },
    { id: 'low-voice', name: 'Low Voice Effect' },
    { id: 'low-quality', name: 'Low Quality' },
    { id: 'might-confuse', name: 'Might Confuse You Effect' },
    { id: 'random-chords', name: 'Random Chords Effect' },
    { id: 'fearful', name: 'Fearful Effect' },
    { id: 'spin', name: 'Spin Effect' },
    { id: 'spadinner', name: 'Spadinner Effect' },
    { id: 'toggles', name: 'Effect Toggles (Enable/Disable)' },
    { id: 'probability-mode', name: 'Effect Probability Mode' },
    { id: 'max-level-mode', name: 'Max Effect Level Mode' },
    { id: 'deluxe-recall', name: 'Deluxe Effect Recall' }
  ];

  // Build UI
  const effectCheckboxes = {};
  EFFECTS.forEach(e => {
    const div = document.createElement('div');
    div.className = 'effect-item';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `ef-${e.id}`;
    checkbox.dataset.effectId = e.id;
    effectCheckboxes[e.id] = checkbox;

    const label = document.createElement('label');
    label.htmlFor = checkbox.id;
    label.textContent = e.name;

    div.appendChild(checkbox);
    div.appendChild(label);
    effectListEl.appendChild(div);
  });

  // State
  let projectState = {
    effects: {}, // id -> enabled
    probability: parseFloat(probSlider.value),
    maxLevel: parseInt(maxLevel.value, 10),
  };

  function updateStateFromUI(){
    projectState.probability = parseFloat(probSlider.value);
    projectState.maxLevel = parseInt(maxLevel.value, 10);
    EFFECTS.forEach(e => projectState.effects[e.id] = !!effectCheckboxes[e.id].checked);
    probValue.textContent = projectState.probability;
    levelValue.textContent = projectState.maxLevel;
  }

  probSlider.addEventListener('input', () => { probValue.textContent = probSlider.value; updateStateFromUI(); });
  maxLevel.addEventListener('input', () => { levelValue.textContent = maxLevel.value; updateStateFromUI(); });

  // Load source video/image
  let loadedMediaURL = null;
  let loadedAudioURL = null;
  let audioContext = null;
  let audioBufferSource = null;
  let audioGain = null;
  let audioDestination = null;
  let audioBuffer = null;
  let mediaStreamAudioTrack = null;

  videoFileInput.addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    if (loadedMediaURL) URL.revokeObjectURL(loadedMediaURL);
    loadedMediaURL = URL.createObjectURL(f);
    // If file is an image/gif, load into video element by creating a short video or use <img> draw.
    sourceVideo.src = loadedMediaURL;
    sourceVideo.load();
    sourceVideo.style.display = 'block';
    await sourceVideo.play().catch(()=>{ sourceVideo.pause(); });
    // resize canvas
    sourceVideo.addEventListener('loadedmetadata', () => {
      canvas.width = sourceVideo.videoWidth || 640;
      canvas.height = sourceVideo.videoHeight || 360;
    }, { once: true });
  });

  audioFileInput.addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    if (loadedAudioURL) URL.revokeObjectURL(loadedAudioURL);
    loadedAudioURL = URL.createObjectURL(f);
    // prepare WebAudio
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioBufferSource) audioBufferSource.stop();
    const array = await f.arrayBuffer();
    audioBuffer = await audioContext.decodeAudioData(array.slice(0));
    // create nodes
    audioBufferSource = audioContext.createBufferSource();
    audioBufferSource.buffer = audioBuffer;
    audioGain = audioContext.createGain();
    audioGain.gain.value = parseFloat(volumeSlider.value);
    // default chain: source -> gain -> destination
    audioDestination = audioContext.createMediaStreamDestination();
    audioBufferSource.connect(audioGain);
    audioGain.connect(audioDestination);
    audioBufferSource.loop = false;
    // keep track of audio output track for MediaRecorder muxing
    mediaStreamAudioTrack = audioDestination.stream.getAudioTracks()[0];
    playPreviewBtn.disabled = false;
    stopPreviewBtn.disabled = false;
  });

  volumeSlider.addEventListener('input', () => {
    if (audioGain) audioGain.gain.value = parseFloat(volumeSlider.value);
  });

  // Frame buffer helpers
  async function captureAllFramesFromVideo(maxFrames=600){
    // Capture frames into an array of ImageBitmap for reverse and shuffle effects.
    if (!sourceVideo || sourceVideo.readyState < 2) return [];
    const fps = 25;
    const frames = [];
    const duration = Math.min(sourceVideo.duration || 10, 60);
    const captureCount = Math.min(Math.floor(duration * fps), maxFrames);
    // Use an offscreen canvas to draw frames
    const off = document.createElement('canvas');
    off.width = sourceVideo.videoWidth || 640;
    off.height = sourceVideo.videoHeight || 360;
    const offCtx = off.getContext('2d');
    // Pause video and step through using currentTime
    const origPlayback = !sourceVideo.paused;
    sourceVideo.pause();
    for (let i = 0; i < captureCount; i++){
      const t = (i / (captureCount - 1)) * (sourceVideo.duration || duration);
      sourceVideo.currentTime = t;
      // wait for frame
      await new Promise(res => {
        const onseek = () => { res(); sourceVideo.removeEventListener('seeked', onseek); };
        sourceVideo.addEventListener('seeked', onseek);
      });
      offCtx.drawImage(sourceVideo, 0, 0, off.width, off.height);
      const bitmap = await createImageBitmap(off);
      frames.push(bitmap);
    }
    if (origPlayback) sourceVideo.play().catch(()=>{});
    return frames;
  }

  // Basic effect implementations. Effects are applied during per-frame draw on canvas.
  // Many of these are approximations / visual tricks for prototype purposes.
  function applyEffectsToCanvas(frameBitmap, frameIndex, frames, state) {
    // draw base frame
    ctx.save();
    ctx.clearRect(0,0,canvas.width,canvas.height);

    // Randomness helper
    const rand = (seed) => {
      let x = (frameIndex + (seed||0)) * 9301 % 49297;
      return (x % 1000) / 1000;
    };

    // Start with some transformations
    if (state.effects['mirror'] && Math.random() < state.probability) {
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(frameBitmap, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.drawImage(frameBitmap, 0, 0, canvas.width, canvas.height);
    }

    // Invert
    if (state.effects['invert'] && Math.random() < state.probability) {
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Rainbow overlay
    if (state.effects['rainbow'] && Math.random() < 0.35 * state.probability) {
      const g = ctx.createLinearGradient(0,0,canvas.width,canvas.height);
      const t = (frameIndex % 360) / 360;
      g.addColorStop(0, `hsla(${(t*360)%360}deg,100%,60%,0.18)`);
      g.addColorStop(0.5, `hsla(${((t*360)+120)%360}deg,100%,60%,0.18)`);
      g.addColorStop(1, `hsla(${((t*360)+240)%360}deg,100%,60%,0.18)`);
      ctx.fillStyle = g;
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }

    // Spin / rotate
    if (state.effects['spin'] && Math.random() < 0.5 * state.probability) {
      const angle = ((frameIndex%360)/360) * Math.PI*2 * (Math.random()*2-1) * 0.02 * state.maxLevel;
      // draw rotated copy on top
      const temp = document.createElement('canvas');
      temp.width = canvas.width;
      temp.height = canvas.height;
      const tctx = temp.getContext('2d');
      tctx.drawImage(canvas, 0, 0);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.save();
      ctx.translate(canvas.width/2, canvas.height/2);
      ctx.rotate(angle);
      ctx.drawImage(temp, -canvas.width/2, -canvas.height/2);
      ctx.restore();
    }

    // Frame Shuffle / Stutter by overlaying random frames
    if ((state.effects['frame-shuffle'] || state.effects['stutter']) && frames.length>0 && Math.random() < 0.4*state.probability) {
      const pick = Math.floor(Math.random()*frames.length);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(frames[pick], 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1.0;
    }

    // Low quality / pixelate
    if (state.effects['low-quality'] && Math.random() < 0.3*state.probability) {
      const scale = Math.max(4, Math.floor(8 * state.maxLevel));
      const w = Math.max(16, Math.floor(canvas.width/scale));
      const h = Math.max(16, Math.floor(canvas.height/scale));
      const small = document.createElement('canvas');
      small.width = w;
      small.height = h;
      const sctx = small.getContext('2d');
      sctx.drawImage(canvas, 0, 0, w, h);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
    }

    // Meme injection - flash an emoji / text
    if (state.effects['meme-inject'] && Math.random() < 0.08*state.probability) {
      ctx.save();
      ctx.font = `${40 + 10*state.maxLevel}px Impact, Arial`;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = 'black';
      ctx.lineWidth = 6;
      const txt = Math.random()<0.4? 'WOW' : (Math.random()<0.5? 'SUS' : 'POG');
      ctx.textAlign = 'center';
      ctx.fillText(txt, canvas.width/2, 80);
      ctx.strokeText(txt, canvas.width/2, 80);
      ctx.restore();
    }

    // Explosion spam - quick flashes
    if (state.effects['explosion-spam'] && Math.random() < 0.06*state.probability) {
      const s = 40 + Math.random()*200*state.maxLevel;
      ctx.fillStyle = `rgba(255,${Math.floor(Math.random()*255)},0,${0.15 + Math.random()*0.35})`;
      ctx.beginPath();
      ctx.arc(Math.random()*canvas.width, Math.random()*canvas.height, s, 0, Math.PI*2);
      ctx.fill();
    }

    // Sus effect - jitter scale
    if (state.effects['sus'] && Math.random() < 0.35*state.probability) {
      const jx = 1 + (Math.random()*2-1)*0.02*state.maxLevel;
      const jy = 1 + (Math.random()*2-1)*0.02*state.maxLevel;
      const temp = document.createElement('canvas');
      temp.width = canvas.width;
      temp.height = canvas.height;
      const tctx = temp.getContext('2d');
      tctx.drawImage(canvas,0,0);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.save();
      ctx.translate(canvas.width/2, canvas.height/2);
      ctx.scale(jx,jy);
      ctx.drawImage(temp, -canvas.width/2, -canvas.height/2);
      ctx.restore();
    }

    // Deliberate low harmony / pitch related visuals (blur)
    if (state.effects['low-harmony'] && Math.random() < 0.25*state.probability) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }

    ctx.restore();
  }

  // Preview loop & recorder
  let animationId = null;
  let framesCache = []; // array of ImageBitmap for some effects
  let recordingChunks = [];

  async function generatePreviewFramesCache() {
    // Pre-capture frames to enable reverse / shuffle effects
    try {
      exportStatus.textContent = 'Caching video frames for effects (may take a few seconds)...';
      framesCache = await captureAllFramesFromVideo(180); // up to ~180 frames
      exportStatus.textContent = `Cached ${framesCache.length} frames.`;
    } catch (err) {
      console.warn('Frame cache failed:', err);
      framesCache = [];
      exportStatus.textContent = '';
    }
  }

  async function startPreviewRecordingAndDraw() {
    updateStateFromUI();
    if (!sourceVideo.src) {
      alert('Please load a video/image/GIF first.');
      return;
    }
    // prepare frame cache if needed
    await generatePreviewFramesCache();

    // ensure audio context & buffer source prepared
    if (!audioContext && audioFileInput.files.length > 0) {
      audioFileInput.dispatchEvent(new Event('change'));
    }

    // create a video playback capture as source for drawing
    // We'll draw frames from video element (or first frame if image)
    const fps = 24;
    let frameIndex = 0;
    let playing = true;

    // Play audio if exists
    if (audioBuffer && audioBufferSource) {
      if (audioContext.state === 'suspended') await audioContext.resume();
      // recreate buffer source (can't start same source twice)
      audioBufferSource = audioContext.createBufferSource();
      audioBufferSource.buffer = audioBuffer;
      audioBufferSource.connect(audioGain);
      audioGain.connect(audioDestination);
      audioBufferSource.start(0);
    }

    // prepare MediaRecorder to record canvas + audio track (if available)
    const stream = canvas.captureStream(fps);
    if (mediaStreamAudioTrack) {
      // add audio track into stream
      if (!stream.getAudioTracks().length) {
        stream.addTrack(mediaStreamAudioTrack);
      }
    }
    recordingChunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus' });
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) recordingChunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(recordingChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ytpdeluxe_preview.webm';
      a.click();
      exportStatus.textContent = 'Export ready: downloaded webm.';
      // keep blob available for ffmpeg conversion
      lastRecordedBlob = blob;
    };
    recorder.start();

    exportStatus.textContent = 'Recording preview...';

    // draw loop
    const drawFrame = () => {
      // if source is a still image, we simply draw it once
      const isImage = sourceVideo.tagName.toLowerCase() === 'video' && (sourceVideo.videoWidth === 0 || sourceVideo.readyState < 2);
      // Use currentTime mapping - if reverse effect is enabled, we may replay frames from cache
      let bitmapToDraw = null;
      if (framesCache.length > 0 && (projectState.effects['reverse-clip'] || projectState.effects['frame-shuffle'])) {
        // pick based on mode
        if (projectState.effects['reverse-clip'] && Math.random() < projectState.probability) {
          const ri = Math.max(0, framesCache.length - 1 - (frameIndex % framesCache.length));
          bitmapToDraw = framesCache[ri];
        } else if (projectState.effects['frame-shuffle'] && Math.random() < projectState.probability) {
          bitmapToDraw = framesCache[Math.floor(Math.random()*framesCache.length)];
        } else {
          // fallback: get current frame by drawImage from video
        }
      }

      if (!bitmapToDraw) {
        try {
          // draw using current video element frame
          ctx.drawImage(sourceVideo, 0, 0, canvas.width, canvas.height);
          // create an ImageBitmap snapshot for more advanced effects
          // but to keep perf, use the canvas content as frameBitmap
          bitmapToDraw = document.createElement('canvas');
          bitmapToDraw.width = canvas.width;
          bitmapToDraw.height = canvas.height;
          bitmapToDraw.getContext('2d').drawImage(canvas, 0, 0);
        } catch (err) {
          // if video not ready, fill black
          ctx.fillStyle = 'black'; ctx.fillRect(0,0,canvas.width,canvas.height);
          bitmapToDraw = document.createElement('canvas');
          bitmapToDraw.width = canvas.width;
          bitmapToDraw.height = canvas.height;
        }
      }

      // Apply effects on top of bitmap
      applyEffectsToCanvas(bitmapToDraw, frameIndex, framesCache, projectState);
      frameIndex++;

      if (playing) animationId = requestAnimationFrame(drawFrame);
    };

    // start playing video element (muted; audio comes from WebAudio)
    try { sourceVideo.muted = true; await sourceVideo.play(); } catch(e){ /* ignore */ }

    drawFrame();

    // expose controls to stop
    stopPreviewBtn.onclick = () => {
      playing = false;
      if (animationId) cancelAnimationFrame(animationId);
      animationId = null;
      if (recorder.state !== 'inactive') recorder.stop();
      if (audioBufferSource) {
        try { audioBufferSource.stop(); } catch(e){}
        audioBufferSource.disconnect();
      }
      sourceVideo.pause();
      exportStatus.textContent = 'Preview stopped.';
    };
  }

  // user actions
  applyPreviewBtn.addEventListener('click', async () => {
    updateStateFromUI();
    await startPreviewRecordingAndDraw();
  });

  playPreviewBtn.addEventListener('click', async () => {
    // just enable playing without recording (draw loop but don't record)
    updateStateFromUI();
    await generatePreviewFramesCache();
    // Play audio if exists
    if (audioBuffer && audioBufferSource) {
      if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioBufferSource = audioContext.createBufferSource();
      audioBufferSource.buffer = audioBuffer;
      audioBufferSource.connect(audioGain || audioContext.createGain());
      audioBufferSource.start(0);
    }
    // start drawing (no recorder)
    if (animationId) cancelAnimationFrame(animationId);
    let frameIndex = 0;
    let playing = true;
    const drawLoop = () => {
      ctx.drawImage(sourceVideo, 0, 0, canvas.width, canvas.height);
      applyEffectsToCanvas(document.createElement('canvas'), frameIndex, framesCache, projectState); // apply draws on top
      frameIndex++;
      if (playing) animationId = requestAnimationFrame(drawLoop);
    };
    try { sourceVideo.muted = true; await sourceVideo.play(); } catch(e){}
    drawLoop();
    stopPreviewBtn.onclick = () => {
      playing = false;
      if (animationId) cancelAnimationFrame(animationId);
      animationId = null;
      try { audioBufferSource.stop(); } catch(e) {}
      sourceVideo.pause();
    };
  });

  // Export WebM-only path (use MediaRecorder)
  let lastRecordedBlob = null;
  exportBtn.addEventListener('click', async () => {
    // If we have a lastRecordedBlob from preview recording, offer download; otherwise start a quick recording of 10 seconds
    if (lastRecordedBlob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(lastRecordedBlob);
      a.download = 'ytpdeluxe_export.webm';
      a.click();
      exportStatus.textContent = 'Downloaded previous recording.';
      return;
    }
    // For simplicity, start a short 8-second recording preview+render
    exportStatus.textContent = 'Starting quick 8-second render and recording...';
    // reuse preview-recording routine but stop after 8s
    await startPreviewRecordingAndDraw();
    setTimeout(() => {
      if (stopPreviewBtn.onclick) stopPreviewBtn.click();
    }, 8000);
  });

  // Optional MP4 conversion using ffmpeg.wasm
  exportMp4Btn.addEventListener('click', async () => {
    if (!lastRecordedBlob) {
      alert('No recorded webm to convert. Export a WebM first or record a preview (Generate Preview).');
      return;
    }
    exportStatus.textContent = 'Loading ffmpeg.wasm (heavy, may take time)...';
    const { createFFmpeg, fetchFile } = FFmpeg;
    const ffmpeg = createFFmpeg({ log: true });
    await ffmpeg.load();
    exportStatus.textContent = 'Converting to MP4...';
    const data = await lastRecordedBlob.arrayBuffer();
    ffmpeg.FS('writeFile', 'in.webm', new Uint8Array(data));
    // convert to mp4 using libvpx->h264 may be slow; use built-in transcode
    try {
      await ffmpeg.run('-i', 'in.webm', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-c:a', 'aac', 'out.mp4');
      const out = ffmpeg.FS('readFile', 'out.mp4');
      const blob = new Blob([out.buffer], { type: 'video/mp4' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ytpdeluxe_export.mp4';
      a.click();
      exportStatus.textContent = 'MP4 conversion completed and downloaded.';
    } catch (err) {
      console.error(err);
      exportStatus.textContent = 'ffmpeg conversion failed: ' + err.message;
    }
  });

  // Project save/load
  saveProjectBtn.addEventListener('click', () => {
    updateStateFromUI();
    const data = {
      state: projectState,
      // We cannot include actual media files for privacy in this simple save; just settings
      createdAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'project.ytpdjson';
    a.click();
  });

  loadProjectInput.addEventListener('change', (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const obj = JSON.parse(e.target.result);
        if (obj && obj.state) {
          projectState = obj.state;
          // apply UI
          probSlider.value = projectState.probability || 0.5;
          maxLevel.value = projectState.maxLevel || 3;
          probValue.textContent = probSlider.value;
          levelValue.textContent = maxLevel.value;
          EFFECTS.forEach(e => {
            effectCheckboxes[e.id].checked = !!projectState.effects[e.id];
          });
          exportStatus.textContent = 'Project loaded.';
        } else {
          exportStatus.textContent = 'Invalid project file.';
        }
      } catch (err) {
        exportStatus.textContent = 'Could not parse project file.';
      }
    };
    reader.readAsText(f);
  });

  // initialize UI state
  updateStateFromUI();
  exportStatus.textContent = 'Ready.';
})();