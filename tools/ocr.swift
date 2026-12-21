import Foundation
import Vision
import AppKit

let args = CommandLine.arguments.dropFirst()
for path in args {
    guard let img = NSImage(contentsOfFile: path),
          let tiff = img.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let cg = bitmap.cgImage else {
        FileHandle.standardError.write("FAIL \(path)\n".data(using: .utf8)!)
        continue
    }
    let request = VNRecognizeTextRequest()
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.minimumTextHeight = 0.005
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    do {
        try handler.perform([request])
        let obs = (request.results ?? []).sorted {
            let ay = 1 - $0.boundingBox.maxY
            let by = 1 - $1.boundingBox.maxY
            if abs(ay - by) > 0.01 { return ay < by }
            return $0.boundingBox.minX < $1.boundingBox.minX
        }
        var lines: [[String: Any]] = []
        for o in obs {
            guard let c = o.topCandidates(1).first else { continue }
            let b = o.boundingBox
            lines.append([
                "text": c.string,
                "conf": Double(c.confidence),
                "x": Double(b.minX),
                "y": Double(1 - b.maxY),
                "w": Double(b.width),
                "h": Double(b.height)
            ])
        }
        let data = try JSONSerialization.data(withJSONObject: ["file": path, "lines": lines], options: [.prettyPrinted, .sortedKeys])
        FileHandle.standardOutput.write(data)
        FileHandle.standardOutput.write("\n".data(using: .utf8)!)
    } catch {
        FileHandle.standardError.write("ERR \(path): \(error)\n".data(using: .utf8)!)
    }
}
