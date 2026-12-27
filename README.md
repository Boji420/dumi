# Dumi

Free voice typing for Windows. Hold a key, talk, let go: your words appear in the app you are using.

Speech recognition runs on your own computer. No account, no payments, no ads, and no recordings are uploaded.

![Dumi window](docs/dumi.png)

## Install

You need Windows 10 or 11 (64-bit), about 1 GB of disk space and 1.5 GB of free memory. A graphics card is optional.

1. Open the [latest release](../../releases/latest) and download `Dumi-Setup-0.3.0.exe` (290 MB).
2. Open the file. Windows will probably show a blue "Windows protected your PC" window, see below.
3. Follow the installer and start Dumi. The first start takes up to a minute, because Dumi checks what your computer is good at.
4. Click into any text box, hold **Right Ctrl**, talk, and let go.

### "Windows protected your PC", unknown publisher

Windows shows this for apps without a paid signing certificate. Dumi is free and has none, so Windows cannot tell who made it. It does not mean a virus was found.

Only continue if you downloaded the file from this page. To check that it was not changed, open PowerShell in the download folder and run:

```powershell
Get-FileHash .\Dumi-Setup-0.3.0.exe
```

The result must match the SHA-256 on the release page. Then choose **More info** and **Run anyway**. If your antivirus names a specific virus, or anything looks wrong, stop and do not run it. On a shared or school computer, ask the owner first.

## Use it

- Hold **Right Ctrl**, talk, let go. The text goes where your cursor is.
- **Ctrl + Alt + D** starts and stops without holding. **Esc** cancels.
- **Ctrl + Alt + V** inserts the last dictation again.
- Closing the window leaves Dumi in the tray next to the clock. Quit from there.

Everything can be changed under Settings. Dumi corrects many well-known artists, apps and games by itself. Add your own names under Vocabulary. For short phrases, choosing your language in Settings works better than automatic detection.

## Which speech model?

| Model | Good for | Speed for 11 seconds of speech |
| --- | --- | --- |
| Small (included) | Good English, weaker in other languages | about 5 s on a desktop processor, longer on a weak laptop |
| Turbo (574 MB download) | Most accurate, also in other languages | about 1 s on a good graphics card, 12 s or more without one |

Dumi starts with Small and offers Turbo by itself if your graphics card is quick enough. You can change this under Speech model.

## Optional AI clean-up

Dictation works without this. Under Refine, a second AI on your computer can remove false starts and tidy sentences.

1. Install the free [Ollama](https://ollama.com/download/windows) app.
2. In Dumi, open Refine and press **Check again**.
3. Download `qwen2.5:3b` there (1.9 GB) and turn the clean-up on. It needs about 3 GB of free memory.

If your Windows user folder has non-English letters (such as `C:\Users\Мария`), Ollama may fail to open its models. Run this in PowerShell, then quit Ollama from the tray, start it again and download the model in Dumi:

```powershell
setx OLLAMA_MODELS C:\ollama_models
```

## Privacy

Dumi goes online only when you press a download button: speech models come from huggingface.co, AI models from ollama.com through Ollama. There is no tracking and no update check. Settings and text history stay in `%APPDATA%\Dumi`, and history can be switched off or cleared in Settings.

## Remove it

Quit Dumi from the tray, then uninstall it in Windows Settings, Apps. Delete the folder `%APPDATA%\Dumi` as well to remove settings, history and downloaded models.

## Limits

- Apps running as administrator refuse input from normal apps. Dumi copies the text there instead, so you can press Ctrl + V.
- If the clipboard holds copied files, Dumi types the text so the files stay on the clipboard.
- If there is too little free memory for a model, Dumi says so instead of slowing down your other apps.
- Tested on an AMD graphics card and without one. NVIDIA and Intel cards should work the same way but have not been tested.

## Develop

```
npm install
npx install-electron
npm run dev        # run with live reload
npm test           # unit tests
npm run typecheck
npm run dist       # installer in dist/
node scripts/e2e.mjs <path to Dumi.exe> fresh   # check a built app
```

`vendor/models` needs `ggml-small-q5_1.bin` from [whisper.cpp models](https://huggingface.co/ggerganov/whisper.cpp/tree/main) and `ggml-silero-v6.2.0.bin` from [whisper-vad](https://huggingface.co/ggml-org/whisper-vad/tree/main). They are too large for git. How it fits together is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Licence

Dumi is under the [MIT licence](LICENSE). The components it includes are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
