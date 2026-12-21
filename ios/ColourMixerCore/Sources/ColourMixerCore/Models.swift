import Foundation

public enum PaintMedium: String, CaseIterable, Codable, Sendable, Identifiable {
    case watercolour
    case gouache
    case acrylic
    case oil
    case ink

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .watercolour: return "Watercolour"
        case .gouache: return "Gouache"
        case .acrylic: return "Acrylic"
        case .oil: return "Oil"
        case .ink: return "Ink"
        }
    }

    public var shortLabel: String {
        switch self {
        case .watercolour: return "WC"
        case .gouache: return "Gou"
        case .acrylic: return "Ac"
        case .oil: return "Oil"
        case .ink: return "Ink"
        }
    }

    public var isWashMedium: Bool {
        self == .watercolour || self == .ink
    }

    public var usesWhiteBlack: Bool {
        self == .gouache || self == .acrylic || self == .oil
    }

    public var blackName: String {
        (self == .oil || self == .gouache) ? "Ivory Black" : "Carbon Black"
    }

    public var whiteName: String {
        self == .gouache ? "Zinc / Titanium White" : "Titanium White"
    }

    public var defaultGroundId: String {
        switch self {
        case .watercolour, .ink: return "paper-white"
        case .gouache: return "bristol"
        case .acrylic: return "canvas"
        case .oil: return "linen"
        }
    }
}

public struct LabColor: Sendable, Hashable {
    public let L: Double
    public let a: Double
    public let b: Double

    public init(L: Double, a: Double, b: Double) {
        self.L = L
        self.a = a
        self.b = b
    }

    public static func fromHex(_ hex: String) -> LabColor {
        let rgb = Spectral.parseHex(hex)
        func lin(_ c: Int) -> Double {
            let v = Double(c) / 255.0
            return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
        }
        let R = lin(rgb[0]), G = lin(rgb[1]), B = lin(rgb[2])
        var x = R * 0.4124 + G * 0.3576 + B * 0.1805
        var y = R * 0.2126 + G * 0.7152 + B * 0.0722
        var z = R * 0.0193 + G * 0.1192 + B * 0.9505
        x /= 0.95047
        y /= 1.0
        z /= 1.08883
        func f(_ t: Double) -> Double {
            t > 0.008856 ? cbrt(t) : 7.787 * t + 16.0 / 116.0
        }
        let fx = f(x), fy = f(y), fz = f(z)
        return LabColor(L: 116.0 * fy - 16.0, a: 500.0 * (fx - fy), b: 200.0 * (fy - fz))
    }

    public func deltaE(to other: LabColor) -> Double {
        let dL = L - other.L
        let da = a - other.a
        let db = b - other.b
        return sqrt(dL * dL + da * da + db * db)
    }
}

public struct Paint: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let name: String
    public let hex: String
    public let brand: String
    public let line: String
    public let medium: String
    public let family: String?
    public let note: String?
    public let pigment: String?
    public let opacity: String?
    public let staining: String?
    public let granulating: Bool
    public let acrylicOnly: Bool

    public init(
        id: String = UUID().uuidString,
        name: String,
        hex: String,
        brand: String = "",
        line: String = "",
        medium: String = "",
        family: String? = nil,
        note: String? = nil,
        pigment: String? = nil,
        opacity: String? = nil,
        staining: String? = nil,
        granulating: Bool = false,
        acrylicOnly: Bool = false
    ) {
        self.id = id
        self.name = name
        self.hex = hex
        self.brand = brand
        self.line = line
        self.medium = medium
        self.family = family
        self.note = note
        self.pigment = pigment
        self.opacity = opacity
        self.staining = staining
        self.granulating = granulating
        self.acrylicOnly = acrylicOnly
    }

    public var isSinglePigment: Bool {
        guard let p = pigment?.trimmingCharacters(in: .whitespacesAndNewlines), !p.isEmpty else {
            return false
        }
        if p.range(of: "mixed", options: .caseInsensitive) != nil { return false }
        if p.rangeOfCharacter(from: CharacterSet(charactersIn: "/,+ ")) != nil { return false }
        let pattern = #"^P(?:Y|O|R|V|B|G|Bk|Br|W)\d+(?::\d+)?$"#
        return p.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }

    public var lab: LabColor {
        LabColor.fromHex(hex)
    }
}

public struct BrandPalette: Sendable, Hashable, Identifiable {
    public let id: String
    public let brand: String
    public let line: String
    public let medium: String
    public let note: String?
    public let paints: [Paint]
}

public struct Ground: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let name: String
    public let hex: String
}

public struct MixSlot: Codable, Sendable, Hashable, Identifiable {
    public let id: UUID
    public var paint: Paint
    public var parts: Double

    public init(id: UUID = UUID(), paint: Paint, parts: Double = 1.0) {
        self.id = id
        self.paint = paint
        self.parts = parts
    }
}

public struct MixState: Sendable, Hashable {
    public var mode: PaintMedium = .watercolour
    public var groundId: String = "paper-white"
    public var slots: [MixSlot] = []
    public var water: Double = 25
    public var white: Double = 0
    public var black: Double = 0
    public var opacity: Double = 100
    public var illuminant: Illuminants.Kind = .d65

    public init() {}
}

public struct MixResult: Sendable, Hashable {
    public let displayHex: String
    public let illuminantHex: String
    public let massHex: String?
    public let alpha: Double
    public let recipe: String
}

public struct LadderStep: Sendable, Hashable, Identifiable {
    public let id: String
    public let hex: String
    public let label: String
    public let isCurrent: Bool
    public let waterOverride: Double?
    public let whiteOverride: Double?
    public let blackOverride: Double?
    public let opacityOverride: Double?
    public let extraPaint: Paint?
    public let extraFraction: Double?
}

public struct LadderRow: Sendable, Hashable, Identifiable {
    public let id: String
    public let name: String
    public let via: String
    public let steps: [LadderStep]
}

public struct DupeMatch: Sendable, Hashable, Identifiable {
    public var id: String { paint.id }
    public let paint: Paint
    public let deltaE: Double
    public let bandLabel: String
}

public struct RecipeMatch: Sendable, Hashable, Identifiable {
    public let id: UUID
    public let slots: [(paint: Paint, parts: Double)]
    public let water: Double
    public let white: Double
    public let resultHex: String
    public let deltaE: Double
    public let bandLabel: String

    public static func == (lhs: RecipeMatch, rhs: RecipeMatch) -> Bool {
        lhs.id == rhs.id
    }

    public func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }
}
