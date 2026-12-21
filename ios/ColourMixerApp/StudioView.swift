import SwiftUI
import UIKit
import CoreImage.CIFilterBuiltins
import ColourMixerCore

struct StudioView: View {
    @EnvironmentObject private var store: MixerStore
    @State private var exportedImage: UIImage?

    var body: some View {
        NavigationStack {
            List {
                Section("Export & Print Current Mix") {
                    if store.state.slots.isEmpty {
                        Text("Build a mix in the Mix tab to export or print a recipe card.")
                            .foregroundStyle(.secondary)
                    } else {
                        recipeCardPreview
                            .listRowInsets(EdgeInsets(top: 12, leading: 16, bottom: 12, trailing: 16))

                        if let img = renderRecipeCardImage() {
                            ShareLink(
                                item: Image(uiImage: img),
                                preview: SharePreview("Colour Mixer Recipe", image: Image(uiImage: img))
                            ) {
                                Label("Share / Save Recipe Card PNG", systemImage: "square.and.arrow.up")
                            }
                        }

                        Button {
                            printCurrentRecipeCard()
                        } label: {
                            Label("AirPrint Recipe Card", systemImage: "printer")
                        }
                    }
                }

                Section("Saved Recipes (\(store.savedRecipes.count))") {
                    if store.savedRecipes.isEmpty {
                        Text("Tap the bookmark icon in Mix to save a recipe.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(store.savedRecipes) { recipe in
                            Button {
                                store.loadSavedRecipe(recipe)
                            } label: {
                                HStack(spacing: 12) {
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(Color(hex: recipe.previewHex))
                                        .frame(width: 36, height: 36)
                                        .overlay(
                                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                                .strokeBorder(Color.primary.opacity(0.15), lineWidth: 1)
                                        )
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(recipe.name)
                                            .font(.subheadline.weight(.semibold))
                                            .foregroundStyle(.primary)
                                            .lineLimit(1)
                                        Text("\(recipe.mode.label) · \(recipe.previewHex)")
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                        .onDelete(perform: store.deleteSavedRecipes)
                    }
                }

                Section("\(store.state.mode.label) Studio Tips") {
                    let tips = store.catalog.tips[store.state.mode.rawValue] ?? []
                    ForEach(tips, id: \.self) { tip in
                        Text(tip)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Studio")
        }
    }

    private var recipeCardPreview: some View {
        let res = store.result
        return RecipeCardView(
            hex: res.displayHex,
            recipe: res.recipe,
            mode: store.state.mode.label,
            slots: store.state.slots,
            qrImage: makeQRCode(from: "https://mixer.naklitechie.com")
        )
    }

    @MainActor
    private func renderRecipeCardImage() -> UIImage? {
        let renderer = ImageRenderer(content: recipeCardPreview.frame(width: 360).padding(16).background(Color.white))
        renderer.scale = 3.0
        return renderer.uiImage
    }

    @MainActor
    private func printCurrentRecipeCard() {
        guard let img = renderRecipeCardImage() else { return }
        let controller = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .photo
        info.jobName = "Colour Mixer Recipe"
        controller.printInfo = info
        controller.printingItem = img
        controller.present(animated: true)
    }

    private func makeQRCode(from string: String) -> UIImage? {
        let context = CIContext()
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(string.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        let scaled = output.transformed(by: CGAffineTransform(scaleX: 6, y: 6))
        guard let cgImage = context.createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cgImage)
    }
}

private struct RecipeCardView: View {
    let hex: String
    let recipe: String
    let mode: String
    let slots: [MixSlot]
    let qrImage: UIImage?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Color(hex: hex))
                    .frame(width: 72, height: 72)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(Color.black.opacity(0.15), lineWidth: 1)
                    )

                VStack(alignment: .leading, spacing: 4) {
                    Text("Colour Mixer · \(mode)")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(hex)
                        .font(.system(.title3, design: .monospaced, weight: .bold))
                    Text(recipe)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(3)
                }

                Spacer(minLength: 4)

                if let qr = qrImage {
                    Image(uiImage: qr)
                        .interpolation(.none)
                        .resizable()
                        .frame(width: 54, height: 54)
                }
            }

            if !slots.isEmpty {
                HStack(spacing: 6) {
                    ForEach(slots) { slot in
                        HStack(spacing: 4) {
                            Circle()
                                .fill(Color(hex: slot.paint.hex))
                                .frame(width: 10, height: 10)
                            Text(slot.paint.name)
                                .font(.caption2)
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color(.tertiarySystemFill), in: Capsule())
                    }
                }
            }
        }
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
    }
}
