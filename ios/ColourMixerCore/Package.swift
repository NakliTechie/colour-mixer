// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ColourMixerCore",
    platforms: [
        .iOS(.v16),
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "ColourMixerCore",
            targets: ["ColourMixerCore"]
        ),
    ],
    targets: [
        .target(
            name: "ColourMixerCore",
            resources: [
                .process("Resources"),
            ]
        ),
        .testTarget(
            name: "ColourMixerCoreTests",
            dependencies: ["ColourMixerCore"],
            resources: [
                .process("Fixtures"),
            ]
        ),
    ]
)
