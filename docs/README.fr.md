# HereTalk

Discussion vocale continue sur le projet actuellement ouvert dans **Cursor** ou **Kiro**, avec **votre propre compte**. Aucune clé API à coller dans l’interface.

[English](../README.md) · [Français](README.fr.md) · [Español](README.es.md) · [العربية](README.ar.md) · [中文](README.zh.md)

## Pourquoi

La plupart des outils vocaux pour le code collent du texte dans le chat de l’IDE, ou demandent une clé fournisseur. HereTalk s’attache au dossier déjà ouvert dans Cursor / Kiro et enchaîne : écouter → raisonner sur *ce* dépôt → parler → interrompre à tout moment.

## Fonctionnalités

- Détecte les projets locaux ouverts dans Cursor et Kiro
- Conversation continue avec barge-in
- Une seule orbite d’état : idle / écoute / réflexion / parole
- Lecture seule par défaut ; mode **Write** explicite pour éditer
- Connexion Cursor via `@cursor/sdk`, Kiro via `kiro-cli`
- Reconnaissance vocale sur l’appareil ; TTS neuronal optionnel (`edge-tts`)
- Les dossiers SSH distants peuvent être liés à un checkout local
- Bundle macOS + `install.sh`

## Prérequis

- macOS 13+
- Node.js 22.13+
- Google Chrome
- ffmpeg
- Cursor : compte Cursor
- Kiro : [kiro-cli](https://kiro.dev/docs/cli/) et `kiro-cli login`

## Installation

```bash
git clone https://github.com/Tes-bo/heretalk.git
cd heretalk
./install.sh
open ~/Applications/HereTalk.app
```

## Utilisation

1. Ouvrez un dossier local dans Cursor ou Kiro.
2. Lancez HereTalk.
3. Choisissez **Cursor** ou **Kiro**, connectez-vous une fois si besoin.
4. Touchez l’orbe pour parler ; retouchez pour raccrocher. Esc aussi.
5. Continuez de parler pendant qu’il réfléchit ou parle pour interrompre.
6. Activez **Write** seulement pour autoriser les modifications de fichiers.

## Licence

MIT
