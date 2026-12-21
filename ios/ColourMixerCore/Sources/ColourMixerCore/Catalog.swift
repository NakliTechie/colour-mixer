import Foundation

public struct PaintCatalog: Sendable {
    public let limited: [Paint]
    public let named: [Paint]
    public let brands: [BrandPalette]
    public let allBrandPaints: [Paint]
    public let grounds: [Ground]
    public let tips: [String: [String]]

    public static let shared: PaintCatalog = {
        do {
            return try loadBundled()
        } catch {
            assertionFailure("Failed to load bundled catalog.json: \(error)")
            return PaintCatalog(limited: [], named: [], brands: [], allBrandPaints: [], grounds: [], tips: [:])
        }
    }()

    public static func loadBundled() throws -> PaintCatalog {
        guard let url = Bundle.module.url(forResource: "catalog", withExtension: "json") else {
            throw NSError(domain: "ColourMixerCore", code: 1, userInfo: [NSLocalizedDescriptionKey: "catalog.json missing from bundle"])
        }
        let data = try Data(contentsOf: url)
        let raw = try JSONDecoder().decode(RawCatalog.self, from: data)

        let limited = raw.limited.map { p in
            Paint(
                id: p.id ?? p.name,
                name: p.name,
                hex: p.hex,
                brand: "Limited",
                line: "Split-Primary",
                medium: "",
                family: p.family,
                note: p.note,
                pigment: p.pigment,
                opacity: p.opacity,
                staining: p.staining,
                granulating: p.granulating,
                acrylicOnly: p.acrylicOnly
            )
        }

        let named = raw.named.map { p in
            Paint(
                id: p.id ?? p.name,
                name: p.name,
                hex: p.hex,
                brand: "Common",
                line: "Standard",
                medium: "",
                family: p.family,
                note: p.note,
                pigment: p.pigment,
                opacity: p.opacity,
                staining: p.staining,
                granulating: p.granulating,
                acrylicOnly: p.acrylicOnly
            )
        }

        var seen = Set<String>()
        var flat: [Paint] = []
        let brands: [BrandPalette] = raw.brands.map { b in
            let paints = b.paints.enumerated().map { idx, p -> Paint in
                let key = "\(b.brand)|\(b.line)|\(p.name)|\(p.hex)"
                let paint = Paint(
                    id: "\(b.id)-\(idx)",
                    name: p.name,
                    hex: p.hex,
                    brand: b.brand,
                    line: b.line,
                    medium: b.medium,
                    family: nil,
                    note: b.note,
                    pigment: p.pigment,
                    opacity: p.opacity,
                    staining: p.staining,
                    granulating: p.granulating,
                    acrylicOnly: p.acrylicOnly
                )
                if seen.insert(key).inserted {
                    flat.append(paint)
                }
                return paint
            }
            return BrandPalette(
                id: b.id,
                brand: b.brand,
                line: b.line,
                medium: b.medium,
                note: b.note,
                paints: paints
            )
        }

        return PaintCatalog(
            limited: limited,
            named: named,
            brands: brands,
            allBrandPaints: flat,
            grounds: raw.grounds,
            tips: raw.tips
        )
    }

    public func ground(id: String) -> Ground {
        grounds.first(where: { $0.id == id }) ?? Ground(id: "paper-white", name: "Paper white", hex: "#FFFEFA")
    }
}

private struct RawCatalog: Decodable {
    let limited: [RawPaint]
    let named: [RawPaint]
    let brands: [RawBrand]
    let grounds: [Ground]
    let tips: [String: [String]]
}

private struct RawPaint: Decodable {
    let id: String?
    let name: String
    let hex: String
    let family: String?
    let note: String?
    let pigment: String?
    let opacity: String?
    let staining: String?
    let granulating: Bool
    let acrylicOnly: Bool
}

private struct RawBrand: Decodable {
    let id: String
    let brand: String
    let line: String
    let medium: String
    let note: String?
    let paints: [RawPaint]
}
