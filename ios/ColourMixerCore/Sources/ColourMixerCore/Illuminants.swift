import Foundation

/// CIE 1931 2-degree illuminant rendering with Bradford chromatic adaptation.
/// Direct port of js/illuminants.js.
public enum Illuminants {
    public enum Kind: String, CaseIterable, Sendable, Identifiable {
        case d65 = "d65"
        case a = "a"
        case d75 = "d75"

        public var id: String { rawValue }

        public var label: String {
            switch self {
            case .d65: return "Daylight (D65)"
            case .a: return "Warm Lamp (A)"
            case .d75: return "North Sky (D75)"
            }
        }

        public var cct: String {
            switch self {
            case .d65: return "6504 K"
            case .a: return "2856 K"
            case .d75: return "7504 K"
            }
        }
    }

    private static let n = 38
    private static let dl = 10.0

    private static let xbar: [Double] = [
        0.001368, 0.004243, 0.01431, 0.04351, 0.13438, 0.2839,
        0.34828, 0.3362, 0.2908, 0.19536, 0.09564, 0.03201,
        0.0049, 0.0093, 0.06327, 0.1655, 0.2904, 0.43345,
        0.5945, 0.7621, 0.9163, 1.0263, 1.0622, 1.0026,
        0.85445, 0.6424, 0.4479, 0.2835, 0.1649, 0.0874,
        0.04677, 0.0227, 0.011359, 0.00579, 0.002899, 0.00144,
        0.00069, 0.000332,
    ]
    private static let ybar: [Double] = [
        3.9e-05, 0.00012, 0.000396, 0.00121, 0.004, 0.0116,
        0.023, 0.038, 0.06, 0.09098, 0.13902, 0.20802,
        0.323, 0.503, 0.71, 0.862, 0.954, 0.99495,
        0.995, 0.952, 0.87, 0.757, 0.631, 0.503,
        0.381, 0.265, 0.175, 0.107, 0.061, 0.032,
        0.017, 0.00821, 0.004102, 0.002091, 0.001047, 0.00052,
        0.000249, 0.00012,
    ]
    private static let zbar: [Double] = [
        0.00645, 0.02005, 0.06785, 0.2074, 0.6456, 1.3856,
        1.74706, 1.77211, 1.6692, 1.28764, 0.81295, 0.46518,
        0.272, 0.1582, 0.07825, 0.04216, 0.0203, 0.00875,
        0.0039, 0.0021, 0.00165, 0.0011, 0.0008, 0.00034,
        0.00019, 5e-05, 2e-05, 0, 0, 0,
        0, 0, 0, 0, 0, 0,
        0, 0,
    ]

    private static let spdD65: [Double] = [
        49.9755, 54.6482, 82.7549, 91.486, 93.4318, 86.6823,
        104.865, 117.008, 117.812, 114.861, 115.923, 108.811,
        109.354, 107.802, 104.79, 107.689, 104.405, 104.046,
        100, 96.3342, 95.788, 88.6856, 90.0062, 89.5991,
        87.6987, 83.2886, 83.6992, 80.0268, 80.2146, 82.2778,
        78.2842, 69.7213, 71.6091, 74.349, 61.604, 69.8856,
        75.087, 63.5927,
    ]
    private static let spdA: [Double] = [
        9.7951, 12.0853, 14.708, 17.6753, 20.995, 24.6709,
        28.7027, 33.0859, 37.8121, 42.8693, 48.2423, 53.9132,
        59.8611, 66.0635, 72.4959, 79.1326, 85.947, 92.912,
        100, 107.184, 114.436, 121.731, 129.043, 136.346,
        143.618, 150.836, 157.979, 165.028, 171.963, 178.769,
        185.429, 191.931, 198.261, 204.409, 210.365, 216.12,
        221.667, 227,
    ]
    private static let spdD75: [Double] = [
        50.151, 63.592, 99.927, 112.77, 114.86, 110.94,
        131.56, 148.99, 151.38, 150.22, 149.59, 136.54,
        136.34, 131.95, 125.24, 125.86, 118.31, 115.51,
        108.58, 101.32, 97.734, 87.991, 87.141, 84.43,
        80.605, 73.077, 71.521, 65.807, 64.546, 64.373,
        58.91, 50.402, 50.669, 51.634, 41.58, 47.432,
        50.093, 40.937,
    ]

    private static let d65White: [Double] = [0.95047, 1.0, 1.08883]
    private static let bradford: [[Double]] = [
        [0.8951, 0.2664, -0.1614],
        [-0.7502, 1.7135, 0.0367],
        [0.0389, -0.0685, 1.0296],
    ]
    private static let bradfordInv: [[Double]] = [
        [0.9869929, -0.1470543, 0.1599627],
        [0.4323053, 0.5183603, 0.0492912],
        [-0.0085287, 0.0400428, 0.9684867],
    ]
    private static let xyzToRGB: [[Double]] = [
        [3.2404542, -1.5371385, -0.4985314],
        [-0.9692660, 1.8760108, 0.0415560],
        [0.0556434, -0.2040259, 1.0572252],
    ]

    private static func spd(for kind: Kind) -> [Double] {
        switch kind {
        case .d65: return spdD65
        case .a: return spdA
        case .d75: return spdD75
        }
    }

    private static func whitePoint(for kind: Kind) -> (xyz: [Double], k: Double) {
        let s = spd(for: kind)
        var X = 0.0, Y = 0.0, Z = 0.0
        for i in 0..<n {
            X += s[i] * xbar[i] * dl
            Y += s[i] * ybar[i] * dl
            Z += s[i] * zbar[i] * dl
        }
        let k = Y > 0 ? 1.0 / Y : 1.0
        return ([k * X, 1.0, k * Z], k)
    }

    private static func xyzUnder(_ r: [Double], kind: Kind) -> [Double] {
        let s = spd(for: kind)
        let k = whitePoint(for: kind).k
        var X = 0.0, Y = 0.0, Z = 0.0
        for i in 0..<n {
            let w = r[i] * s[i] * dl
            X += w * xbar[i]
            Y += w * ybar[i]
            Z += w * zbar[i]
        }
        return [k * X, k * Y, k * Z]
    }

    private static func mulMat3(_ m: [[Double]], _ v: [Double]) -> [Double] {
        [
            m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
            m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
            m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
        ]
    }

    private static func bradfordToD65(_ xyz: [Double], srcWhite: [Double]) -> [Double] {
        let srcLMS = mulMat3(bradford, srcWhite)
        let dstLMS = mulMat3(bradford, d65White)
        let cone = mulMat3(bradford, xyz)
        let adapted = [
            cone[0] * (dstLMS[0] / (srcLMS[0] != 0 ? srcLMS[0] : 1e-10)),
            cone[1] * (dstLMS[1] / (srcLMS[1] != 0 ? srcLMS[1] : 1e-10)),
            cone[2] * (dstLMS[2] / (srcLMS[2] != 0 ? srcLMS[2] : 1e-10)),
        ]
        return mulMat3(bradfordInv, adapted)
    }

    private static func xyzToSRGB(_ xyz: [Double]) -> [Int] {
        let lin = mulMat3(xyzToRGB, xyz)
        func comp(_ c: Double) -> Double {
            let v = min(1.0, max(0.0, c))
            return v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1.0 / 2.4) - 0.055
        }
        return lin.map {
            let v = min(1.0, max(0.0, comp($0)))
            return Int(floor(v * 255.0 + 0.5))
        }
    }

    public static func underIlluminant(
        hex: String,
        kind: Kind,
        groundHex: String? = nil,
        alpha: Double? = nil
    ) -> String {
        let wp = whitePoint(for: kind).xyz
        let r = Spectral.Color(hex: hex).R
        var xyz = xyzUnder(r, kind: kind)

        if let gHex = groundHex, let a = alpha, a < 0.995 {
            let rg = Spectral.Color(hex: gHex).R
            let clamped = min(1.0, max(0.0, a))
            let rm = (0..<n).map { clamped * r[$0] + (1.0 - clamped) * rg[$0] }
            xyz = xyzUnder(rm, kind: kind)
        }

        let adapted = kind == .d65 ? xyz : bradfordToD65(xyz, srcWhite: wp)
        return Spectral.formatHex(xyzToSRGB(adapted))
    }
}
