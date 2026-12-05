import Foundation
import NaturalLanguage
struct Result: Codable { let language: String; let confidence: Double }
let input = FileHandle.standardInput.readDataToEndOfFile()
guard input.count <= 65536,
      let texts = try? JSONDecoder().decode([String].self, from: input),
      texts.count <= 128 else { exit(2) }
let results: [Result] = texts.map { text in
    let recognizer = NLLanguageRecognizer()
    recognizer.processString(text)
    let hypotheses = recognizer.languageHypotheses(withMaximum: 3)
    guard let best = hypotheses.max(by: { $0.value < $1.value }) else {
        return Result(language: "unknown", confidence: 0)
    }
    return Result(language: best.key.rawValue, confidence: best.value)
}
let encoded = try JSONEncoder().encode(results)
FileHandle.standardOutput.write(encoded)
