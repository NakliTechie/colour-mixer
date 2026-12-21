import SwiftUI
import ColourMixerCore

extension Color {
    init(hex: String) {
        let rgb = Spectral.parseHex(hex)
        self.init(
            .sRGB,
            red: Double(rgb[0]) / 255.0,
            green: Double(rgb[1]) / 255.0,
            blue: Double(rgb[2]) / 255.0,
            opacity: 1.0
        )
    }

    var isLight: Bool {
        let ui = UIColor(self)
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        ui.getRed(&r, green: &g, blue: &b, alpha: &a)
        let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        return lum > 0.62
    }
}

enum AppTheme {
    static let paperBg = Color(hex: "#F3EFE8")
    static let cardBg = Color(hex: "#FFFCF7")
    static let ink = Color(hex: "#1C1A17")
    static let inkMuted = Color(hex: "#5C564E")

    static func accent(for mode: PaintMedium) -> Color {
        switch mode {
        case .watercolour: return Color(hex: "#2B4C9B")
        case .gouache: return Color(hex: "#6B3A5C")
        case .acrylic: return Color(hex: "#8A3B1E")
        case .oil: return Color(hex: "#5C3D1E")
        case .ink: return Color(hex: "#1A2E4A")
        }
    }
}
