import SwiftUI
import PhotosUI
import UIKit
import ColourMixerCore

struct MatchView: View {
    @EnvironmentObject private var store: MixerStore
    @State private var targetHex = "#4F7A2E"
    @State private var pickerColor = Color(hex: "#4F7A2E")
    @State private var selectedPhotoItem: PhotosPickerItem?
    @State private var loadedImage: UIImage?
    @State private var showCamera = false
    @State private var samplePoint: CGPoint?
    @State private var matches: [RecipeMatch] = []

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    photoSection
                    targetColorSection
                    resultsSection
                }
                .padding(16)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Match a Colour")
            .onAppear { runMatch() }
            .onChange(of: targetHex) { _ in runMatch() }
            .onChange(of: store.state.mode) { _ in runMatch() }
            .onChange(of: selectedPhotoItem) { newItem in
                guard let newItem else { return }
                Task {
                    if let data = try? await newItem.loadTransferable(type: Data.self),
                       let uiImg = UIImage(data: data) {
                        loadedImage = uiImg
                        samplePoint = nil
                    }
                }
            }
            .sheet(isPresented: $showCamera) {
                CameraPicker { image in
                    loadedImage = image
                    samplePoint = nil
                }
            }
        }
    }

    private var photoSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                    Label("Choose Photo", systemImage: "photo.on.rectangle")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)

                if UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Button {
                        showCamera = true
                    } label: {
                        Label("Camera", systemImage: "camera")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                }
            }

            if let image = loadedImage {
                VStack(spacing: 6) {
                    Text("Tap or drag anywhere on the photo to sample a colour.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    GeometryReader { geo in
                        Image(uiImage: image)
                            .resizable()
                            .scaledToFit()
                            .frame(width: geo.size.width, height: geo.size.height)
                            .contentShape(Rectangle())
                            .gesture(
                                DragGesture(minimumDistance: 0)
                                    .onChanged { value in
                                        samplePoint = value.location
                                        if let hex = sampleHex(from: image, at: value.location, in: geo.size) {
                                            targetHex = hex
                                            pickerColor = Color(hex: hex)
                                        }
                                    }
                            )
                            .overlay {
                                if let pt = samplePoint {
                                    Circle()
                                        .fill(Color(hex: targetHex))
                                        .frame(width: 28, height: 28)
                                        .overlay(Circle().strokeBorder(.white, lineWidth: 3))
                                        .shadow(radius: 3)
                                        .position(pt)
                                }
                            }
                    }
                    .frame(height: 240)
                    .background(Color.black.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                }
            }
        }
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private var targetColorSection: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(Color(hex: targetHex))
                .frame(width: 52, height: 52)
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(Color.primary.opacity(0.15), lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 2) {
                Text("Target Colour")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                Text(targetHex)
                    .font(.system(.headline, design: .monospaced))
            }

            Spacer()

            ColorPicker("", selection: Binding(
                get: { pickerColor },
                set: { newColor in
                    pickerColor = newColor
                    if let hex = hexString(from: newColor) {
                        targetHex = hex
                    }
                }
            ), supportsOpacity: false)
            .labelsHidden()
        }
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private var resultsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Closest \(store.state.mode.label) Recipes (Limited Palette)")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)

            ForEach(matches) { match in
                HStack(spacing: 12) {
                    HStack(spacing: 0) {
                        Rectangle().fill(Color(hex: targetHex))
                        Rectangle().fill(Color(hex: match.resultHex))
                    }
                    .frame(width: 52, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(Color.primary.opacity(0.15), lineWidth: 1)
                    )

                    VStack(alignment: .leading, spacing: 3) {
                        Text(recipeTitle(match))
                            .font(.subheadline.weight(.semibold))
                            .lineLimit(2)
                        Text("ΔE \(String(format: "%.1f", match.deltaE)) · \(match.bandLabel)")
                            .font(.caption.monospacedDigit())
                            .foregroundStyle(.secondary)
                    }

                    Spacer()

                    Button("Load") {
                        store.loadRecipeMatch(match)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
                }
                .padding(12)
                .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
            }
        }
    }

    private func runMatch() {
        let ground = store.catalog.ground(id: store.state.groundId).hex
        matches = MixerEngine.suggestRecipes(
            targetHex: targetHex,
            palette: store.catalog.limited,
            mode: store.state.mode,
            groundHex: ground,
            limit: 4
        )
    }

    private func recipeTitle(_ match: RecipeMatch) -> String {
        let base = match.slots.map { "\(Int($0.parts)) \($0.paint.name)" }.joined(separator: " + ")
        if match.water > 0 { return "\(base) · \(Int(match.water))% water" }
        if match.white > 0 { return "\(base) · +\(Int(match.white))% white" }
        return base
    }

    private func hexString(from color: Color) -> String? {
        let ui = UIColor(color)
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        guard ui.getRed(&r, green: &g, blue: &b, alpha: &a) else { return nil }
        return Spectral.formatHex([
            Int(round(r * 255)),
            Int(round(g * 255)),
            Int(round(b * 255)),
        ])
    }

    private func sampleHex(from image: UIImage, at point: CGPoint, in containerSize: CGSize) -> String? {
        guard let cgImage = image.cgImage else { return nil }
        let imgW = CGFloat(cgImage.width)
        let imgH = CGFloat(cgImage.height)
        guard imgW > 0, imgH > 0, containerSize.width > 0, containerSize.height > 0 else { return nil }

        let scale = min(containerSize.width / imgW, containerSize.height / imgH)
        let drawW = imgW * scale
        let drawH = imgH * scale
        let offsetX = (containerSize.width - drawW) / 2
        let offsetY = (containerSize.height - drawH) / 2

        let relX = (point.x - offsetX) / drawW
        let relY = (point.y - offsetY) / drawH
        guard relX >= 0, relX <= 1, relY >= 0, relY <= 1 else { return nil }

        let px = min(Int(imgW) - 1, max(0, Int(relX * imgW)))
        let py = min(Int(imgH) - 1, max(0, Int(relY * imgH)))

        var pixel: [UInt8] = [0, 0, 0, 0]
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(
            data: &pixel,
            width: 1,
            height: 1,
            bitsPerComponent: 8,
            bytesPerRow: 4,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else { return nil }

        ctx.draw(cgImage, in: CGRect(x: -px, y: -(Int(imgH) - 1 - py), width: Int(imgW), height: Int(imgH)))
        return Spectral.formatHex([Int(pixel[0]), Int(pixel[1]), Int(pixel[2])])
    }
}

private struct CameraPicker: UIViewControllerRepresentable {
    let onImage: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeCoordinator() -> Coordinator { Coordinator(parent: self) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let parent: CameraPicker
        init(parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let img = info[.originalImage] as? UIImage {
                parent.onImage(img)
            }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            parent.dismiss()
        }
    }
}
