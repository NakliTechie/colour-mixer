import SwiftUI
import ColourMixerCore

struct LibraryView: View {
    @EnvironmentObject private var store: MixerStore
    @State private var query = ""
    @State private var mediumFilter: String = "all"
    @State private var singlePigmentOnly = false
    @State private var granulatingOnly = false
    @State private var dupeTarget: Paint?

    private var filteredPaints: [Paint] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return store.catalog.allBrandPaints.filter { p in
            if mediumFilter != "all" && p.medium != mediumFilter { return false }
            if singlePigmentOnly && !p.isSinglePigment { return false }
            if granulatingOnly && !p.granulating { return false }
            if !q.isEmpty {
                let hay = "\(p.name) \(p.pigment ?? "") \(p.brand) \(p.line)".lowercased()
                if !hay.contains(q) { return false }
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            filterPill(title: "All", isSelected: mediumFilter == "all") { mediumFilter = "all" }
                            ForEach(PaintMedium.allCases) { m in
                                filterPill(title: m.label, isSelected: mediumFilter == m.rawValue) {
                                    mediumFilter = m.rawValue
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))

                    HStack(spacing: 12) {
                        Toggle("1-Pigment", isOn: $singlePigmentOnly)
                            .toggleStyle(.button)
                            .font(.caption.weight(.medium))
                        Toggle("Granulating", isOn: $granulatingOnly)
                            .toggleStyle(.button)
                            .font(.caption.weight(.medium))
                        Spacer()
                        Text("\(filteredPaints.count) paints")
                            .font(.caption.monospacedDigit())
                            .foregroundStyle(.secondary)
                    }
                }

                Section {
                    ForEach(filteredPaints) { paint in
                        PaintLibraryRow(
                            paint: paint,
                            onAdd: { store.addPaint(paint) },
                            onDupes: { dupeTarget = paint }
                        )
                    }
                }
            }
            .listStyle(.insetGrouped)
            .searchable(text: $query, prompt: "Search 3,746 paints, pigments (PB29), brands")
            .navigationTitle("Paint Library")
            .sheet(item: $dupeTarget) { target in
                DupeSheetView(target: target)
                    .environmentObject(store)
            }
        }
    }

    private func filterPill(title: String, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(isSelected ? Color.accentColor : Color(.tertiarySystemFill), in: Capsule())
                .foregroundStyle(isSelected ? .white : .primary)
        }
        .buttonStyle(.plain)
    }
}

private struct PaintLibraryRow: View {
    let paint: Paint
    let onAdd: () -> Void
    let onDupes: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .fill(Color(hex: paint.hex))
                .frame(width: 40, height: 40)
                .overlay(
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .strokeBorder(Color.primary.opacity(0.15), lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(paint.name)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    if let pig = paint.pigment, !pig.isEmpty {
                        Text(pig)
                            .font(.caption2.monospaced().weight(.medium))
                            .padding(.horizontal, 5)
                            .padding(.vertical, 1)
                            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 4))
                    }
                }

                Text("\(paint.brand) · \(paint.line)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)

                HStack(spacing: 4) {
                    if let op = paint.opacity { tagBadge(op == "transparent" ? "transp." : op) }
                    if let st = paint.staining { tagBadge("stain:\(st)") }
                    if paint.granulating { tagBadge("gran.") }
                    if paint.isSinglePigment { tagBadge("1-pig") }
                }
            }

            Spacer(minLength: 4)

            VStack(spacing: 6) {
                Button("Mix", action: onAdd)
                    .buttonStyle(.borderedProminent)
                    .controlSize(.mini)

                HStack(spacing: 8) {
                    Button("Dupes", action: onDupes)
                        .font(.caption2.weight(.medium))
                        .buttonStyle(.borderless)

                    if let url = MixerEngine.amazonSearchURL(for: paint) {
                        Link(destination: url) {
                            Image(systemName: "cart")
                                .font(.caption)
                        }
                        .accessibilityLabel("Shop \(paint.name) on Amazon")
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }

    private func tagBadge(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 10, weight: .medium))
            .foregroundStyle(.secondary)
            .padding(.horizontal, 5)
            .padding(.vertical, 1)
            .background(Color(.quaternarySystemFill), in: Capsule())
    }
}

private struct DupeSheetView: View {
    @EnvironmentObject private var store: MixerStore
    @Environment(\.dismiss) private var dismiss
    let target: Paint

    private var dupes: [DupeMatch] {
        MixerEngine.findDupes(for: target, in: store.catalog, limit: 8)
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Target Paint") {
                    HStack(spacing: 12) {
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(Color(hex: target.hex))
                            .frame(width: 48, height: 48)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(target.name).font(.headline)
                            Text("\(target.brand) · \(target.line)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            if let pig = target.pigment {
                                Text(pig)
                                    .font(.caption.monospaced())
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }

                Section("Closest Cross-Brand Matches") {
                    if dupes.isEmpty {
                        Text("No other brands found in this medium.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(dupes) { dupe in
                            HStack(spacing: 12) {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(Color(hex: dupe.paint.hex))
                                    .frame(width: 36, height: 36)

                                VStack(alignment: .leading, spacing: 2) {
                                    Text(dupe.paint.name)
                                        .font(.subheadline.weight(.semibold))
                                    Text("\(dupe.paint.brand) · \(dupe.paint.line)")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Text("ΔE \(String(format: "%.1f", dupe.deltaE)) · \(dupe.bandLabel)")
                                        .font(.caption2.monospacedDigit())
                                        .foregroundStyle(.secondary)
                                }

                                Spacer()

                                if let url = MixerEngine.amazonSearchURL(for: dupe.paint) {
                                    Link(destination: url) {
                                        Image(systemName: "cart")
                                    }
                                    .buttonStyle(.borderless)
                                }

                                Button("Mix") {
                                    store.addPaint(dupe.paint)
                                    dismiss()
                                }
                                .buttonStyle(.borderedProminent)
                                .controlSize(.small)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Cross-Brand Dupes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
