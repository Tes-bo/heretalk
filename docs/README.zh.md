# HereTalk

对着 **Cursor** 或 **Kiro** 里当前打开的项目连续语音聊天，使用**你自己的账号**。界面里不用粘贴 API Key。

[English](../README.md) · [Français](README.fr.md) · [Español](README.es.md) · [العربية](README.ar.md) · [中文](README.zh.md)

## 为什么做

很多编程语音工具只是把字贴进 IDE 对话框，或要求你填云厂商 Key。HereTalk 直接挂上 Cursor / Kiro 已打开的文件夹，做成 ChatGPT 式连续对话：听 → 围绕**这个仓库**思考 → 说 → 随时打断。

## 功能

- 从 Cursor / Kiro 窗口状态识别本机已开项目
- 连续对话，支持 barge-in（它在想或在说时你也能开口打断）
- 单一状态球：空闲 / 聆听 / 思考 / 播报
- 默认只读；需要改文件时再开 **Write**
- Cursor 走 `@cursor/sdk` 登录；Kiro 走 `kiro-cli` 登录
- 本机语音识别（Apple Speech）；可选 `edge-tts` 神经 TTS
- 远程 SSH 文件夹可映射到本机 checkout
- macOS `.app` + `install.sh` 一键安装

## 要求

- macOS 13+
- Node.js 22.13+
- Google Chrome
- ffmpeg
- Cursor：Cursor 账号
- Kiro：[kiro-cli](https://kiro.dev/docs/cli/)（`brew install --cask kiro-cli`）并执行 `kiro-cli login`

## 安装

```bash
git clone https://github.com/Tes-bo/heretalk.git
cd heretalk
./install.sh
open ~/Applications/HereTalk.app
```

或从源码运行：

```bash
npm install
npm run build:stt
npm run open
```

可选更自然的中文 TTS：

```bash
pipx install edge-tts
```

## 使用

1. 在 Cursor 或 Kiro 打开本机文件夹。
2. 启动 HereTalk。
3. 选择 **Cursor** 或 **Kiro**，按需登录一次。
4. 点状态球开始说；再点结束。Esc 也可挂断。
5. 它在思考或播报时继续说，即可打断并补充。
6. 只有要改文件时再开 **Write**。

## 隐私

- 语音识别在 macOS 本机完成。
- 模型请求走你的 Cursor / Kiro 账号，与 IDE 相同。
- HereTalk 自身不上传音频或转写结果。

## 开发

```bash
npm start
npm run open
npm run build:stt
npm run build:app
```

配置目录：`~/.heretalk/`。

## 现状

优先 macOS。远程文件夹需要映射本机路径。暂不支持 Windows / Linux。

## 许可

MIT
