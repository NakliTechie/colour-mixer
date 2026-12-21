import Foundation
import Testing
@testable import ColourMixerCore

private struct ParityFixture: Decodable {
    struct MixEntry: Decodable {
        let hex: String
        let factor: Double
    }
    struct MixVector: Decodable {
        let name: String
        let entries: [MixEntry]
        let expectedHex: String
        let expectedSRGB: [Int]
        let expectedOKLab: [Double]
    }
    struct IlluminantVector: Decodable {
        let hex: String
        let ill: String
        let ground: String?
        let alpha: Double?
        let expectedHex: String
    }
    let mixVectors: [MixVector]
    let illuminantVectors: [IlluminantVector]
}

@Test func spectralMixParityWithJS() throws {
    let url = try #require(Bundle.module.url(forResource: "parity-vectors", withExtension: "json"))
    let fixture = try JSONDecoder().decode(ParityFixture.self, from: Data(contentsOf: url))

    for tc in fixture.mixVectors {
        let mixed = Spectral.mix(tc.entries.map { (Spectral.Color(hex: $0.hex), $0.factor) })
        let gotHex = mixed.toHex()
        #expect(gotHex == tc.expectedHex, "Mismatch on \(tc.name): got \(gotHex), expected \(tc.expectedHex)")
        for i in 0..<3 {
            #expect(abs(mixed.okLab[i] - tc.expectedOKLab[i]) < 1e-6)
        }
    }
}

@Test func illuminantParityWithJS() throws {
    let url = try #require(Bundle.module.url(forResource: "parity-vectors", withExtension: "json"))
    let fixture = try JSONDecoder().decode(ParityFixture.self, from: Data(contentsOf: url))

    for tc in fixture.illuminantVectors {
        let kind = try #require(Illuminants.Kind(rawValue: tc.ill))
        let got = Illuminants.underIlluminant(hex: tc.hex, kind: kind, groundHex: tc.ground, alpha: tc.alpha)
        #expect(got == tc.expectedHex, "Illuminant mismatch for \(tc.hex) under \(tc.ill): got \(got), expected \(tc.expectedHex)")
    }
}

@Test func catalogLoadsAllPaintsAndFindsDupes() {
    let catalog = PaintCatalog.shared
    #expect(catalog.limited.count == 9)
    #expect(catalog.named.count == 27)
    #expect(catalog.brands.count == 62)
    #expect(catalog.allBrandPaints.count == 3746)
    #expect(catalog.grounds.count == 9)

    let target = catalog.allBrandPaints.first { $0.medium == "watercolour" && $0.name.localizedCaseInsensitiveContains("Ultramarine") }
    #expect(target != nil)
    if let target {
        let dupes = MixerEngine.findDupes(for: target, in: catalog)
        #expect(!dupes.isEmpty)
        #expect(dupes.allSatisfy { $0.paint.brand != target.brand && $0.paint.medium == target.medium })
    }
}

@Test func mixerAndRecipeMatcherWorkEndToEnd() {
    let catalog = PaintCatalog.shared
    var state = MixState()
    state.mode = .watercolour
    state.slots = [
        MixSlot(paint: catalog.limited[4], parts: 1), // Ultramarine Blue
        MixSlot(paint: catalog.limited[0], parts: 2), // Hansa Yellow
    ]
    let result = MixerEngine.computeResult(state: state, catalog: catalog)
    #expect(result.massHex != nil)
    #expect(result.displayHex.hasPrefix("#"))

    let ladders = MixerEngine.ladders(state: state, catalog: catalog)
    #expect(ladders.count >= 2)

    let recipes = MixerEngine.suggestRecipes(targetHex: "#4F7A2E", palette: catalog.limited, mode: .watercolour)
    #expect(!recipes.isEmpty)
    #expect(recipes[0].deltaE < 15)
}
