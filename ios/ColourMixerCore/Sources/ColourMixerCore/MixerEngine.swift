import Foundation

public enum MixerEngine {
    public struct Overrides: Sendable {
        public var water: Double?
        public var white: Double?
        public var black: Double?
        public var opacity: Double?
        public var extra: [(hex: String, factor: Double, name: String)] = []

        public init(
            water: Double? = nil,
            white: Double? = nil,
            black: Double? = nil,
            opacity: Double? = nil,
            extra: [(hex: String, factor: Double, name: String)] = []
        ) {
            self.water = water
            self.white = white
            self.black = black
            self.opacity = opacity
            self.extra = extra
        }
    }

    public static func compositeOver(dstHex: String, srcHex: String, alpha: Double) -> String {
        let a = min(1.0, max(0.0, alpha))
        let d = Spectral.parseHex(dstHex)
        let s = Spectral.parseHex(srcHex)
        let r = Int(floor(Double(s[0]) * a + Double(d[0]) * (1.0 - a) + 0.5))
        let g = Int(floor(Double(s[1]) * a + Double(d[1]) * (1.0 - a) + 0.5))
        let b = Int(floor(Double(s[2]) * a + Double(d[2]) * (1.0 - a) + 0.5))
        return Spectral.formatHex([r, g, b])
    }

    public static func computeMassTone(state: MixState, overrides: Overrides = Overrides()) -> String? {
        guard !state.slots.isEmpty else { return nil }
        let white = overrides.white ?? state.white
        let black = overrides.black ?? state.black

        var entries: [(hex: String, factor: Double)] = state.slots.map {
            ($0.paint.hex, max(0.01, $0.parts))
        }
        let pigmentTotal = entries.reduce(0.0) { $0 + $1.factor }

        if state.mode.usesWhiteBlack {
            if white > 0 {
                entries.append(("#F7F5F0", (white / 100.0) * pigmentTotal * 1.4))
            }
            if black > 0 {
                entries.append(("#1A1A1A", (black / 100.0) * pigmentTotal * 1.1))
            }
        }
        for e in overrides.extra where e.factor > 0 {
            entries.append((e.hex, e.factor * pigmentTotal))
        }
        return Spectral.mixHex(entries)
    }

    public static func computeResult(
        state: MixState,
        catalog: PaintCatalog = .shared,
        overrides: Overrides = Overrides()
    ) -> MixResult {
        let ground = catalog.ground(id: state.groundId).hex
        guard let massHex = computeMassTone(state: state, overrides: overrides) else {
            return MixResult(
                displayHex: ground,
                illuminantHex: Illuminants.underIlluminant(hex: ground, kind: state.illuminant),
                massHex: nil,
                alpha: 0,
                recipe: "Add paints to build a recipe."
            )
        }

        let water = overrides.water ?? state.water
        let opacity = overrides.opacity ?? state.opacity
        let display: String
        let alpha: Double

        switch state.mode {
        case .watercolour, .ink:
            alpha = 1.0 - water / 100.0
            let wash: String
            if water > 5 {
                wash = Spectral.mixHex([
                    (massHex, max(0.05, alpha)),
                    (ground, water / 100.0),
                ])
            } else {
                wash = massHex
            }
            let cover = state.mode == .ink
                ? min(1.0, max(0.06, alpha * 1.12))
                : min(1.0, max(0.05, alpha * 1.05))
            display = compositeOver(dstHex: ground, srcHex: wash, alpha: cover)

        case .gouache:
            let body = opacity / 100.0
            let wet = 1.0 - water / 100.0
            alpha = min(1.0, max(0.12, body * (0.45 + 0.55 * wet)))
            let film: String
            if water > 10 {
                film = Spectral.mixHex([
                    (massHex, max(0.1, wet)),
                    (ground, water / 200.0),
                ])
            } else {
                film = massHex
            }
            display = compositeOver(dstHex: ground, srcHex: film, alpha: alpha)

        case .acrylic, .oil:
            alpha = min(1.0, max(0.15, opacity / 100.0))
            display = alpha >= 0.995 ? massHex : compositeOver(dstHex: ground, srcHex: massHex, alpha: alpha)
        }

        let illHex = Illuminants.underIlluminant(
            hex: display,
            kind: state.illuminant,
            groundHex: alpha < 0.995 ? ground : nil,
            alpha: alpha < 0.995 ? alpha : nil
        )

        let recipe = formatRecipe(state: state)
        return MixResult(
            displayHex: display,
            illuminantHex: illHex,
            massHex: massHex,
            alpha: alpha,
            recipe: recipe
        )
    }

    public static func formatRecipe(state: MixState) -> String {
        guard !state.slots.isEmpty else { return "Add paints to build a recipe." }
        let partsText = state.slots.map { slot -> String in
            let p = slot.parts
            let formatted = p == floor(p) ? String(Int(p)) : String(format: "%.1f", p)
            return "\(formatted) \(slot.paint.name)"
        }.joined(separator: " + ")

        var extras: [String] = []
        if state.mode.isWashMedium && state.water > 0 {
            extras.append("\(Int(state.water))% water")
        }
        if state.mode == .gouache && state.water > 0 {
            extras.append("\(Int(state.water))% water")
        }
        if state.mode.usesWhiteBlack {
            if state.white > 0 { extras.append("+\(Int(state.white))% white") }
            if state.black > 0 { extras.append("+\(Int(state.black))% black") }
            if state.opacity < 100 { extras.append("\(Int(state.opacity))% body") }
        }
        return extras.isEmpty ? partsText : "\(partsText) · \(extras.joined(separator: ", "))"
    }

    // MARK: - Tints, Tones, Shades Ladders

    public static func ladders(state: MixState, catalog: PaintCatalog = .shared) -> [LadderRow] {
        guard !state.slots.isEmpty, let massHex = computeMassTone(state: state) else { return [] }
        let isWash = state.mode.isWashMedium
        let tintRow: LadderRow
        if isWash {
            let steps: [Double] = [0, 15, 30, 50, 70, 85, 95]
            tintRow = LadderRow(
                id: "tints",
                name: "Tints",
                via: state.mode == .ink ? "dilution" : "water — paper is the white",
                steps: steps.map { v in
                    let hex = computeResult(state: state, catalog: catalog, overrides: Overrides(water: v)).displayHex
                    return LadderStep(
                        id: "tint-\(Int(v))",
                        hex: hex,
                        label: v == 0 ? "mix" : "w\(Int(v))",
                        isCurrent: abs(state.water - v) < 0.5,
                        waterOverride: v,
                        whiteOverride: nil,
                        blackOverride: nil,
                        opacityOverride: nil,
                        extraPaint: nil,
                        extraFraction: nil
                    )
                }
            )
        } else {
            let steps: [Double] = [0, 15, 30, 50, 70, 85, 100]
            tintRow = LadderRow(
                id: "tints",
                name: "Tints",
                via: state.mode.whiteName.lowercased(),
                steps: steps.map { v in
                    let hex = computeResult(state: state, catalog: catalog, overrides: Overrides(white: v)).displayHex
                    return LadderStep(
                        id: "tint-\(Int(v))",
                        hex: hex,
                        label: v == 0 ? "0" : "+\(Int(v))",
                        isCurrent: abs(state.white - v) < 0.5,
                        waterOverride: nil,
                        whiteOverride: v,
                        blackOverride: nil,
                        opacityOverride: nil,
                        extraPaint: nil,
                        extraFraction: nil
                    )
                }
            )
        }

        let shadeRow: LadderRow
        if isWash {
            let black = Paint(id: "ivory-black", name: "Ivory Black", hex: "#1A1A1A")
            let fractions: [Double] = [0, 0.1, 0.25, 0.45, 0.7, 1.0]
            shadeRow = LadderRow(
                id: "shades",
                name: "Shades",
                via: "+ Ivory Black at full strength",
                steps: fractions.map { f in
                    let hex = computeResult(
                        state: state,
                        catalog: catalog,
                        overrides: Overrides(water: 0, extra: f > 0 ? [(black.hex, f, black.name)] : [])
                    ).displayHex
                    let lbl = f == 0 ? "mix" : (f == 1.0 ? "1:1" : "+\(Int(round(f * 100)))%")
                    return LadderStep(
                        id: "shade-\(lbl)",
                        hex: hex,
                        label: lbl,
                        isCurrent: false,
                        waterOverride: nil,
                        whiteOverride: nil,
                        blackOverride: nil,
                        opacityOverride: nil,
                        extraPaint: f > 0 ? black : nil,
                        extraFraction: f > 0 ? f : nil
                    )
                }
            )
        } else {
            let steps: [Double] = [0, 10, 20, 30, 45, 60]
            shadeRow = LadderRow(
                id: "shades",
                name: "Shades",
                via: state.mode.blackName.lowercased(),
                steps: steps.map { v in
                    let hex = computeResult(state: state, catalog: catalog, overrides: Overrides(black: v)).displayHex
                    return LadderStep(
                        id: "shade-\(Int(v))",
                        hex: hex,
                        label: v == 0 ? "0" : "+\(Int(v))",
                        isCurrent: abs(state.black - v) < 0.5,
                        waterOverride: nil,
                        whiteOverride: nil,
                        blackOverride: v,
                        opacityOverride: nil,
                        extraPaint: nil,
                        extraFraction: nil
                    )
                }
            )
        }

        var rows = [tintRow]
        if let comp = complementPaint(massHex: massHex, state: state, catalog: catalog) {
            let fractions: [Double] = [0, 0.1, 0.25, 0.45, 0.7, 1.0]
            let toneRow = LadderRow(
                id: "tones",
                name: "Tones",
                via: "+ \(comp.name) (complement)",
                steps: fractions.map { f in
                    let hex = computeResult(
                        state: state,
                        catalog: catalog,
                        overrides: Overrides(
                            water: isWash ? 0 : nil,
                            extra: f > 0 ? [(comp.hex, f, comp.name)] : []
                        )
                    ).displayHex
                    let lbl = f == 0 ? "mix" : (f == 1.0 ? "1:1" : "+\(Int(round(f * 100)))%")
                    return LadderStep(
                        id: "tone-\(lbl)",
                        hex: hex,
                        label: lbl,
                        isCurrent: false,
                        waterOverride: nil,
                        whiteOverride: nil,
                        blackOverride: nil,
                        opacityOverride: nil,
                        extraPaint: f > 0 ? comp : nil,
                        extraFraction: f > 0 ? f : nil
                    )
                }
            )
            rows.append(toneRow)
        }
        rows.append(shadeRow)
        return rows
    }

    private static func complementPaint(massHex: String, state: MixState, catalog: PaintCatalog) -> Paint? {
        let rgb = Spectral.parseHex(massHex)
        let chroma = Double(max(rgb[0], max(rgb[1], rgb[2])) - min(rgb[0], min(rgb[1], rgb[2]))) / 255.0
        guard chroma >= 0.12 else { return nil }
        let targetHue = (hueDegrees(rgb) + 180.0).truncatingRemainder(dividingBy: 360.0)
        let inMixIds = Set(state.slots.map(\.paint.id))
        return catalog.limited
            .filter { $0.family != "neutral" && !inMixIds.contains($0.id) }
            .min { a, b in
                hueDistance(targetHue, hueDegrees(Spectral.parseHex(a.hex)))
                    < hueDistance(targetHue, hueDegrees(Spectral.parseHex(b.hex)))
            }
    }

    private static func hueDegrees(_ rgb: [Int]) -> Double {
        let r = Double(rgb[0]) / 255.0
        let g = Double(rgb[1]) / 255.0
        let b = Double(rgb[2]) / 255.0
        let mx = max(r, max(g, b))
        let mn = min(r, min(g, b))
        let d = mx - mn
        guard d > 0 else { return 0 }
        var h: Double
        if mx == r { h = ((g - b) / d).truncatingRemainder(dividingBy: 6.0) }
        else if mx == g { h = (b - r) / d + 2.0 }
        else { h = (r - g) / d + 4.0 }
        h *= 60.0
        return h < 0 ? h + 360.0 : h
    }

    private static func hueDistance(_ a: Double, _ b: Double) -> Double {
        let diff = abs(a - b).truncatingRemainder(dividingBy: 360.0)
        return diff > 180.0 ? 360.0 - diff : diff
    }

    // MARK: - Cross-Brand Dupe Finder

    public static func bandLabel(for deltaE: Double) -> String {
        if deltaE <= 2 { return "near-identical" }
        if deltaE <= 5 { return "very close" }
        if deltaE <= 10 { return "close" }
        if deltaE <= 18 { return "loose" }
        return "distant"
    }

    public static func findDupes(
        for target: Paint,
        in catalog: PaintCatalog = .shared,
        limit: Int = 6
    ) -> [DupeMatch] {
        let targetLab = target.lab
        return catalog.allBrandPaints
            .filter {
                $0.medium == target.medium
                    && $0.brand != target.brand
                    && !($0.name == target.name && $0.hex == target.hex)
            }
            .map { p -> DupeMatch in
                let dE = p.lab.deltaE(to: targetLab)
                return DupeMatch(paint: p, deltaE: dE, bandLabel: bandLabel(for: dE))
            }
            .sorted { $0.deltaE < $1.deltaE }
            .prefix(limit)
            .map { $0 }
    }

    // MARK: - Target Colour Recipe Matcher

    /// Finds the closest 1- or 2-paint recipes from the given palette (default: 9-paint limited palette)
    /// to match `targetHex` in the active medium.
    public static func suggestRecipes(
        targetHex: String,
        palette: [Paint],
        mode: PaintMedium,
        groundHex: String = "#FFFEFA",
        limit: Int = 4
    ) -> [RecipeMatch] {
        let targetLab = LabColor.fromHex(targetHex)
        let pool = Array(palette.prefix(16))
        var candidates: [RecipeMatch] = []

        let lightenSteps: [Double] = mode.isWashMedium ? [0, 25, 50, 75] : [0, 20, 45, 75]

        func eval(slots: [(Paint, Double)], lighten: Double) -> (hex: String, dE: Double) {
            var state = MixState()
            state.mode = mode
            state.slots = slots.map { MixSlot(paint: $0.0, parts: $0.1) }
            if mode.isWashMedium {
                state.water = lighten
            } else {
                state.white = lighten
                state.water = 0
            }
            let mass = computeMassTone(state: state) ?? groundHex
            let display: String
            if mode.isWashMedium && lighten > 5 {
                let alpha = 1.0 - lighten / 100.0
                let wash = Spectral.mixHex([(mass, max(0.05, alpha)), (groundHex, lighten / 100.0)])
                let cover = min(1.0, max(0.05, alpha * 1.05))
                display = compositeOver(dstHex: groundHex, srcHex: wash, alpha: cover)
            } else {
                display = mass
            }
            let dE = LabColor.fromHex(display).deltaE(to: targetLab)
            return (display, dE)
        }

        // 1-paint candidates
        for p in pool {
            var best: (hex: String, dE: Double, l: Double) = (p.hex, .infinity, 0)
            for l in lightenSteps {
                let r = eval(slots: [(p, 1)], lighten: l)
                if r.dE < best.dE { best = (r.hex, r.dE, l) }
            }
            candidates.append(RecipeMatch(
                id: UUID(),
                slots: [(p, 1)],
                water: mode.isWashMedium ? best.l : 0,
                white: mode.usesWhiteBlack ? best.l : 0,
                resultHex: best.hex,
                deltaE: best.dE,
                bandLabel: bandLabel(for: best.dE)
            ))
        }

        // 2-paint candidates across ratios
        let ratios: [(Double, Double)] = [(1, 1), (2, 1), (1, 2), (3, 1), (1, 3)]
        for i in 0..<pool.count {
            for j in (i + 1)..<pool.count {
                let a = pool[i], b = pool[j]
                var best: (hex: String, dE: Double, r: (Double, Double), l: Double) = (a.hex, .infinity, (1, 1), 0)
                for r in ratios {
                    for l in lightenSteps {
                        let res = eval(slots: [(a, r.0), (b, r.1)], lighten: l)
                        if res.dE < best.dE { best = (res.hex, res.dE, r, l) }
                    }
                }
                candidates.append(RecipeMatch(
                    id: UUID(),
                    slots: [(a, best.r.0), (b, best.r.1)],
                    water: mode.isWashMedium ? best.l : 0,
                    white: mode.usesWhiteBlack ? best.l : 0,
                    resultHex: best.hex,
                    deltaE: best.dE,
                    bandLabel: bandLabel(for: best.dE)
                ))
            }
        }

        return Array(candidates.sorted { $0.deltaE < $1.deltaE }.prefix(limit))
    }

    // MARK: - Amazon Shopping URL

    public static func amazonSearchURL(for paint: Paint, regionCode: String? = Locale.current.region?.identifier) -> URL? {
        let domain: String
        switch regionCode?.uppercased() {
        case "IN": domain = "www.amazon.in"
        case "GB", "UK": domain = "www.amazon.co.uk"
        case "CA": domain = "www.amazon.ca"
        case "DE": domain = "www.amazon.de"
        case "FR": domain = "www.amazon.fr"
        case "JP": domain = "www.amazon.co.jp"
        case "AU": domain = "www.amazon.com.au"
        default: domain = "www.amazon.com"
        }

        var parts: [String] = []
        if !paint.brand.isEmpty && paint.brand != "Limited" && paint.brand != "Common" {
            parts.append(paint.brand)
        }
        parts.append(paint.name)
        if !paint.medium.isEmpty {
            parts.append(paint.medium)
        }
        parts.append("paint")
        let query = parts.joined(separator: " ")

        var comps = URLComponents()
        comps.scheme = "https"
        comps.host = domain
        comps.path = "/s"
        comps.queryItems = [URLQueryItem(name: "k", value: query)]
        return comps.url
    }
}
