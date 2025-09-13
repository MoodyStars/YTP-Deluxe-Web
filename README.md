```markdown
# YTP Deluxe — Web Prototype

This repository contains a client-side prototype for a "YTP Deluxe" web app that provides many YouTube Poop (YTP) style effects, previews, and export features.

Features in this prototype:
- Upload video / image / GIF sources and optional audio.
- Large list of effect toggles (many implemented as canvas or Web Audio approximations).
- Global controls: Effect probability and Max Effect Level.
- Real-time preview via canvas and Web Audio.
- Export recorded preview to WebM. Optional MP4 conversion using ffmpeg.wasm (slow, heavy).
- Save / Load project (.ytpdjson) with chosen settings.

Notes:
- This is a prototype. Some effects are simulated and simplified for browser performance.
- ffmpeg.wasm conversion is optional and CPU / memory intensive. Use it for smaller videos on desktop.
- For production-level exports, consider server-side rendering or GPU-accelerated pipelines.

How to use:
1. Open index.html in a modern browser (Chrome, Firefox recommended).
2. Upload a video or GIF under "Sources", and an optional audio file.
3. Toggle desired effects, tweak probability and max level.
4. Click "Generate Preview" then "Play Preview" to view.
5. Click "Export Video (WebM)" to record the preview. Use "Export MP4" to convert via ffmpeg.wasm.

License: MIT (see LICENSE file if included)
```