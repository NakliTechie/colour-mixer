import SwiftUI
import UIKit
import ColourMixerCore

struct MixerView: View {
    @EnvironmentObject private var store: MixerStore
    @State private var paletteSegment: Int = 0
    @State private var showSavePrompt = false
    @State private var recipeName = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    mediumPicker
                    resultCard
                    activeSlotsSection
                    controlsSection
                    laddersSection
                    quickPaletteSection
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Colour Mixer")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if !store.state.slots.isEmpty {
                        Button("Clear", role: .destructive) {
                            store.clearMix()
                        }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        recipeName = ""
                        showSavePrompt = true
                    } label: {
                        Image(systemName: "bookmark.fill")
                    }
                    .disabled(store.state.slots.isEmpty)
                    .accessibilityLabel("Save recipe")
                }
            }
            .alert("Save Recipe", isPresented: $showSavePrompt) {
                TextField("Recipe name", text: $recipeName)
                Button("Save") { store.saveCurrentRecipe(name: recipeName) }
                Button("Cancel", role: .cancel) {}
            }
        }
    }

    private var mediumPicker: some View {
        Picker("Medium", selection: Binding(
            get: { store.state.mode },
            set: { store.setMode($0) }
        )) {
            ForEach(PaintMedium.allCases) { medium in
                Text(medium.shortLabel).tag(medium)
            }
        }
        .pickerStyle(.segmented)
    }

    private var resultCard: some View {
        let res = store.result
        let shownHex = store.state.illuminant == .d65 ? res.displayHex : res.illuminantHex
        let swatchColor = Color(hex: shownHex)
        let fg: Color = swatchColor.isLight ? .black : .white

        return VStack(spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(swatchColor)
                    .frame(height: 156)
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .strokeBorder(Color.primary.opacity(0.12), lineWidth: 1)
                    )

                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(shownHex)
                            .font(.system(.title2, design: .monospaced, weight: .bold))
                            .foregroundStyle(fg)

                        Spacer()

                        Button {
                            UIPasteboard.general.string = shownHex
                            store.showToast("Copied \(shownHex)")
                        } label: {
                            Label("Copy", systemImage: "doc.on.doc")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(.ultraThinMaterial, in: Capsule())
                        }
                        .tint(.primary)
                    }

                    Text(res.recipe)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(fg.opacity(0.88))
                        .lineLimit(2)
                }
                .padding(14)
            }

            HStack(spacing: 10) {
                Menu {
                    ForEach(Illuminants.Kind.allCases) { kind in
                        Button {
                            store.state.illuminant = kind
                        } label: {
                            if store.state.illuminant == kind {
                                Label("\(kind.label) · \(kind.cct)", systemImage: "checkmark")
                            } else {
                                Text("\(kind.label) · \(kind.cct)")
                            }
                        }
                    }
                } label: {
                    Label(store.state.illuminant.label, systemImage: "sun.max")
                        .font(.caption.weight(.medium))
                        .lineLimit(1)
                }

                Spacer()

                Menu {
                    ForEach(store.catalog.grounds) { g in
                        Button {
                            store.state.groundId = g.id
                        } label: {
                            if store.state.groundId == g.id {
                                Label(g.name, systemImage: "checkmark")
                            } else {
                                Text(g.name)
                            }
                        }
                    }
                } label: {
                    Label(store.catalog.ground(id: store.state.groundId).name, systemImage: "square.fill")
                        .font(.caption.weight(.medium))
                        .lineLimit(1)
                }
            }
            .padding(.top, 10)
            .padding(.horizontal, 4)
        }
    }

    private var activeSlotsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Mix (\(store.state.slots.count)/4)")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)
                Spacer()
                Text(store.state.mode.label)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
            }

            if store.state.slots.isEmpty {
                Text("Tap a paint below or from the Library to start mixing.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
            } else {
                VStack(spacing: 8) {
                    ForEach($store.state.slots) { $slot in
                        VStack(spacing: 6) {
                            HStack(spacing: 10) {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(Color(hex: slot.paint.hex))
                                    .frame(width: 34, height: 34)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                                            .strokeBorder(Color.primary.opacity(0.15), lineWidth: 1)
                                    )

                                VStack(alignment: .leading, spacing: 2) {
                                    Text(slot.paint.name)
                                        .font(.subheadline.weight(.semibold))
                                        .lineLimit(1)
                                    let subtitle = [slot.paint.pigment, slot.paint.brand]
                                        .compactMap { $0 }
                                        .filter { !$0.isEmpty }
                                        .joined(separator: " · ")
                                    if !subtitle.isEmpty {
                                        Text(subtitle)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                    }
                                }

                                Spacer()

                                if let url = MixerEngine.amazonSearchURL(for: slot.paint) {
                                    Link(destination: url) {
                                        Image(systemName: "cart")
                                            .font(.subheadline)
                                    }
                                    .accessibilityLabel("Shop \(slot.paint.name) on Amazon")
                                }

                                Button(role: .destructive) {
                                    store.removeSlot(slot)
                                } label: {
                                    Image(systemName: "xmark.circle.fill")
                                        .foregroundStyle(.secondary)
                                }
                                .buttonStyle(.plain)
                            }

                            HStack(spacing: 10) {
                                Slider(value: $slot.parts, in: 0.5...10, step: 0.5)
                                Text(slot.parts == floor(slot.parts) ? "\(Int(slot.parts)) pt" : String(format: "%.1f pt", slot.parts))
                                    .font(.caption.monospacedDigit().weight(.medium))
                                    .foregroundStyle(.secondary)
                                    .frame(width: 44, alignment: .trailing)
                            }
                        }
                        .padding(12)
                        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
                    }
                }
            }
        }
    }

    private var controlsSection: some View {
        VStack(spacing: 10) {
            if store.state.mode.isWashMedium || store.state.mode == .gouache {
                sliderRow(
                    title: store.state.mode == .ink ? "Dilution" : "Water",
                    value: $store.state.water,
                    range: 0...95,
                    suffix: "%"
                )
            }
            if store.state.mode.usesWhiteBlack {
                sliderRow(
                    title: store.state.mode.whiteName,
                    value: $store.state.white,
                    range: 0...100,
                    suffix: "%"
                )
                sliderRow(
                    title: store.state.mode.blackName,
                    value: $store.state.black,
                    range: 0...60,
                    suffix: "%"
                )
                sliderRow(
                    title: "Body / Opacity",
                    value: $store.state.opacity,
                    range: 20...100,
                    suffix: "%"
                )
            }
        }
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private func sliderRow(title: String, value: Binding<Double>, range: ClosedRange<Double>, suffix: String) -> some View {
        VStack(spacing: 2) {
            HStack {
                Text(title)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                Spacer()
                Text("\(Int(value.wrappedValue))\(suffix)")
                    .font(.caption.monospacedDigit().weight(.semibold))
            }
            Slider(value: value, in: range, step: 5)
        }
    }

    @ViewBuilder
    private var laddersSection: some View {
        let rows = store.ladders
        if !rows.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Tints, Tones & Shades")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)

                ForEach(rows) { row in
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(row.name)
                                .font(.caption.weight(.semibold))
                            Text("· \(row.via)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(row.steps) { step in
                                    Button {
                                        store.applyLadderStep(step)
                                    } label: {
                                        VStack(spacing: 4) {
                                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                                .fill(Color(hex: step.hex))
                                                .frame(width: 44, height: 34)
                                                .overlay(
                                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                                        .strokeBorder(
                                                            step.isCurrent ? Color.accentColor : Color.primary.opacity(0.15),
                                                            lineWidth: step.isCurrent ? 2.5 : 1
                                                        )
                                                )
                                            Text(step.label)
                                                .font(.caption2.monospacedDigit())
                                                .foregroundStyle(.secondary)
                                        }
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                    .padding(12)
                    .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12))
                }
            }
        }
    }

    private var quickPaletteSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Quick Palette")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)
                Spacer()
                Picker("Palette", selection: $paletteSegment) {
                    Text("Limited (9)").tag(0)
                    Text("Common (27)").tag(1)
                }
                .pickerStyle(.segmented)
                .frame(width: 210)
            }

            let paints = paletteSegment == 0 ? store.catalog.limited : store.catalog.named
            let columns = [GridItem(.adaptive(minimum: 100), spacing: 8)]

            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(paints) { paint in
                    Button {
                        store.addPaint(paint)
                    } label: {
                        VStack(alignment: .leading, spacing: 6) {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .fill(Color(hex: paint.hex))
                                .frame(height: 36)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .strokeBorder(Color.primary.opacity(0.14), lineWidth: 1)
                                )
                            Text(paint.name)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.primary)
                                .lineLimit(2)
                                .multilineTextAlignment(.leading)
                        }
                        .padding(8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
