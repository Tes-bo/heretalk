# HereTalk

Chat de voz continuo sobre el proyecto que tienes abierto en **Cursor** o **Kiro**, con **tu propia cuenta**. Sin pegar una API key en la interfaz.

[English](../README.md) · [Français](README.fr.md) · [Español](README.es.md) · [العربية](README.ar.md) · [中文](README.zh.md)

## Por qué

Muchas herramientas de voz para programar solo pegan texto en el chat del IDE, o piden una clave de proveedor. HereTalk se engancha a la carpeta ya abierta en Cursor / Kiro y hace un bucle tipo ChatGPT: escuchar → pensar sobre *este* repo → hablar → interrumpir cuando quieras.

## Funciones

- Detecta proyectos locales abiertos en Cursor y Kiro
- Conversación continua con barge-in
- Un solo orbe de estado: idle / escuchando / pensando / hablando
- Solo lectura por defecto; modo **Write** explícito para editar
- Login de Cursor con `@cursor/sdk`, Kiro con `kiro-cli`
- Reconocimiento de voz en el dispositivo; TTS neuronal opcional (`edge-tts`)
- Carpetas SSH remotas se pueden mapear a un checkout local
- App de macOS + `install.sh`

## Requisitos

- macOS 13+
- Node.js 22.13+
- Google Chrome
- ffmpeg
- Cursor: cuenta de Cursor
- Kiro: [kiro-cli](https://kiro.dev/docs/cli/) y `kiro-cli login`

## Instalación

```bash
git clone https://github.com/Tes-bo/heretalk.git
cd heretalk
./install.sh
open ~/Applications/HereTalk.app
```

## Uso

1. Abre una carpeta local en Cursor o Kiro.
2. Lanza HereTalk.
3. Elige **Cursor** o **Kiro** e inicia sesión una vez si hace falta.
4. Toca el orbe para hablar; otra vez para colgar. Esc también cuelga.
5. Sigue hablando mientras piensa o habla para interrumpir y añadir contexto.
6. Usa **Write** solo cuando quieras permitir ediciones.

## Licencia

MIT
