import AppKit
import Foundation
import Speech

final class Recognizer {
    let localeId: String
    var busy = false

    init(localeId: String) {
        self.localeId = localeId
    }

    func authorize(_ done: @escaping (Bool) -> Void) {
        let status = SFSpeechRecognizer.authorizationStatus()
        if status == .authorized {
            done(true)
            return
        }
        SFSpeechRecognizer.requestAuthorization { next in
            DispatchQueue.main.async { done(next == .authorized) }
        }
    }

    func transcribe(wav: String, output: String, completion: @escaping () -> Void) {
        guard !busy else { return }
        busy = true
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)),
              recognizer.isAvailable
        else {
            try? "ERROR:recognizer-unavailable".write(toFile: output, atomically: true, encoding: .utf8)
            busy = false
            completion()
            return
        }
        let request = SFSpeechURLRecognitionRequest(url: URL(fileURLWithPath: wav))
        request.shouldReportPartialResults = false
        request.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition
        var finished = false
        let finish: (String) -> Void = { text in
            guard !finished else { return }
            finished = true
            try? text.write(toFile: output, atomically: true, encoding: .utf8)
            self.busy = false
            completion()
        }
        recognizer.recognitionTask(with: request) { result, error in
            if let error {
                finish("ERROR:" + error.localizedDescription)
                return
            }
            guard let result, result.isFinal else { return }
            finish(result.bestTranscription.formattedString)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
            if !finished { finish("ERROR:speech-timeout") }
        }
    }
}

final class WatchApp: NSObject, NSApplicationDelegate {
    let dir: String
    let rec: Recognizer
    var timer: Timer?

    init(dir: String) {
        self.dir = dir
        self.rec = Recognizer(localeId: "zh-CN")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        rec.authorize { ok in
            if !ok {
                fputs("speech-unauthorized\n", stderr)
            }
            let ready = (self.dir as NSString).appendingPathComponent(".ready")
            try? "ok".write(toFile: ready, atomically: true, encoding: .utf8)
            self.timer = Timer.scheduledTimer(withTimeInterval: 0.08, repeats: true) { _ in
                self.tick()
            }
        }
    }

    func tick() {
        let readyIn = (dir as NSString).appendingPathComponent("in.ready")
        let wav = (dir as NSString).appendingPathComponent("in.wav")
        let out = (dir as NSString).appendingPathComponent("out.txt")
        let readyOut = (dir as NSString).appendingPathComponent("out.ready")
        guard FileManager.default.fileExists(atPath: readyIn),
              FileManager.default.fileExists(atPath: wav),
              !rec.busy
        else { return }
        try? FileManager.default.removeItem(atPath: readyIn)
        rec.transcribe(wav: wav, output: out) {
            try? "ok".write(toFile: readyOut, atomically: true, encoding: .utf8)
        }
    }
}

final class OnceApp: NSObject, NSApplicationDelegate {
    let path: String
    let outputPath: String?
    let rec: Recognizer

    init(path: String, localeId: String, outputPath: String?) {
        self.path = path
        self.outputPath = outputPath
        self.rec = Recognizer(localeId: localeId)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        rec.authorize { ok in
            if !ok {
                try? "ERROR:speech-unauthorized".write(
                    toFile: self.outputPath ?? "/dev/null",
                    atomically: true,
                    encoding: .utf8
                )
                exit(3)
            }
            self.rec.transcribe(wav: self.path, output: self.outputPath ?? "/dev/stdout") {
                exit(0)
            }
        }
    }
}

let arguments = CommandLine.arguments
let app = NSApplication.shared
let delegate: NSApplicationDelegate

if arguments.count >= 3, arguments[1] == "--watch" {
    delegate = WatchApp(dir: arguments[2])
    app.setActivationPolicy(.accessory)
} else if arguments.count >= 2 {
    delegate = OnceApp(
        path: arguments[1],
        localeId: arguments.count > 2 && arguments[2] != "--watch" ? arguments[2] : "zh-CN",
        outputPath: arguments.count > 3 ? arguments[3] : nil
    )
    app.setActivationPolicy(.accessory)
} else {
    fputs("usage: HereTalkSTT --watch <dir> | HereTalkSTT <wav> [locale] [out]\n", stderr)
    exit(2)
}

app.delegate = delegate
app.run()
