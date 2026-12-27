# Dumi architecture

Hold a key, talk, release: the words appear in whatever app has focus. Nothing leaves the computer.

```
hold key / shortcut ──> Dictation (main) ──start/stop──> overlay window (mic, live waveform)
                             │  <────────── 16 kHz mono WAV + voiceprint ──────────┘
                             ├─> whisper-server.exe (127.0.0.1, model stays loaded, GPU then CPU)
                             ├─> vocabulary replacements
                             ├─> Ollama clean-up (optional, any failure falls back to the raw text)
                             └─> insert: clipboard + Ctrl+V, or typed as Unicode ──> active app
```

| File | Job |
| --- | --- |
| `src/main/dictation.ts` | State machine: idle, recording, transcribing, refining, inserting |
| `src/main/whisper.ts` | Owns the whisper-server process: start, health, retry on CPU, inference |
| `src/main/models.ts` | Finds installed speech models, downloads others with SHA-256 checks |
| `src/main/refine.ts` | Ollama client: status, start, model list, pull, clean-up with safety checks |
| `src/main/win32.ts` | Win32 calls through koffi: key state, SendInput, foreground app, job object |
| `src/main/hotkeys.ts` | Hold-to-talk by key-state polling; other shortcuts through Electron |
| `src/main/insert.ts` | Puts text into the active app and restores the clipboard |
| `src/main/names.ts` | Well-known names and the user's own words, corrected by sound and topic |
| `src/main/text.ts` | Pure text functions (unit tested) |
| `src/main/store.ts` | Settings and history as JSON, written atomically |
| `src/renderer/` | `index.html` is the main window, `overlay.html` the floating indicator and recorder |

Decisions
- **whisper-server, not whisper-cli**: the model stays loaded, so there is no load time per dictation.
- **Key polling, not a keyboard hook**: only the state of the chosen key is read, and a slow moment in the app can never make the whole keyboard lag.
- **Relative model paths**: the engine runs inside the model folder, so user names in Cyrillic are safe.
- **Job object**: Windows ends the engine if the app crashes, so nothing stays behind in memory.
- **GPU**: the official Windows build has CPU and CUDA only. `ggml-vulkan.dll` comes from the llama.cpp release b12468, whose ggml matches whisper.cpp b5907, and adds AMD and Intel graphics cards. If it fails, Dumi falls back to the CPU.
- **First start**: the engine transcribes `resources/check.wav` once. That shows whether the graphics card works, beats the processor, and is quick enough to offer Turbo. Measuring is safer than a list of known cards.
- **Runtime DLLs**: `msvcp140`, `vcruntime140`, `vcruntime140_1` and `vcomp140` sit beside the engine, because a new Windows does not have them. The engine cannot start without them.
- **Murmur**: the app had this name until 0.1.1. `importMurmur` in `store.ts` copies settings and history from `%APPDATA%\Murmur` once.
