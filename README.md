# HereTalk

Continuous voice chat about the project you currently have open in **Cursor** or **Kiro**, using **your own account**. No API-key paste in the UI.

[English](README.md) · [Français](docs/README.fr.md) · [Español](docs/README.es.md) · [العربية](docs/README.ar.md) · [中文](docs/README.zh.md)

## Why

Most coding voice tools either paste text into an IDE chat box, or ask you for a provider key. HereTalk attaches to the folder already open in Cursor / Kiro and runs a ChatGPT-style talk loop: listen → think about *this* repo → speak → interrupt anytime.

## Features

- Detects open local projects from Cursor and Kiro window state
- Continuous conversation with barge-in (speak while it thinks or talks)
- Single orb control that changes with idle / listening / thinking / speaking
- Read-only by default; explicit **Write** mode when you want edits
- Uses Cursor login via `@cursor/sdk`, or Kiro login via `kiro-cli`
- On-device speech recognition (Apple Speech); optional neural TTS via `edge-tts`
- Remote SSH folders can be mapped to a local checkout
- macOS app bundle + one-shot `install.sh`

## Requirements

- macOS 13+
- Node.js 22.13+
- Google Chrome (UI window)
- ffmpeg (for audio conversion)
- For Cursor: a Cursor account
- For Kiro: [kiro-cli](https://kiro.dev/docs/cli/) (`brew install --cask kiro-cli`) and `kiro-cli login`

## Install

```bash
git clone https://github.com/Tes-bo/heretalk.git
cd heretalk
./install.sh
open ~/Applications/HereTalk.app
```

Or run from source:

```bash
npm install
npm run build:stt
npm run open
```

Optional clearer Chinese TTS:

```bash
pipx install edge-tts
```

## Usage

1. Open a local folder in Cursor or Kiro.
2. Launch HereTalk.
3. Choose **Cursor** or **Kiro**, sign in once if needed.
4. Tap the orb and talk. Tap again to hang up. Esc also ends the call.
5. Keep talking while it thinks or speaks to interrupt and add context.
6. Use **Write** only when you want the agent allowed to edit files.

## Privacy

- Speech recognition runs on-device through macOS Speech.
- Model calls go through your Cursor or Kiro account, same as the IDE.
- Audio and transcripts are not uploaded by HereTalk itself.

## Development

```bash
npm start          # server only on http://127.0.0.1:4780
npm run open       # server + Chrome app window
npm run build:stt  # rebuild the speech helper app
npm run build:app  # rebuild HereTalk.app launcher
```

Settings live in `~/.heretalk/`.

## Status

Mac-first prototype. Remote folders need a local path mapping. Windows / Linux are not supported yet.

## License

MIT
