import Foundation
import SwiftUI
import UIKit
import ColourMixerCore

public struct SavedRecipe: Codable, Identifiable, Hashable, Sendable {
    public let id: UUID
    public var name: String
    public var mode: PaintMedium
    public var groundId: String
    public var slots: [MixSlot]
    public var water: Double
    public var white: Double
    public var black: Double
    public var opacity: Double
    public var previewHex: String
    public var savedAt: Date

    public init(name: String, state: MixState, previewHex: String) {
        self.id = UUID()
        self.name = name
        self.mode = state.mode
        self.groundId = state.groundId
        self.slots = state.slots
        self.water = state.water
        self.white = state.white
        self.black = state.black
        self.opacity = state.opacity
        self.previewHex = previewHex
        self.savedAt = Date()
    }
}

@MainActor
final class MixerStore: ObservableObject {
    @Published var state: MixState
    @Published var selectedTab: Int = 0
    @Published var toastMessage: String?
    @Published var savedRecipes: [SavedRecipe] = []

    let catalog: PaintCatalog = .shared
    private let savedKey = "colour_mixer_saved_recipes_v1"

    init() {
        var initial = MixState()
        // Seed with a classic Ultramarine + Burnt Sienna neutral mix on first launch
        if catalog.limited.count >= 7 {
            initial.slots = [
                MixSlot(paint: catalog.limited[4], parts: 1),
                MixSlot(paint: catalog.limited[6], parts: 1),
            ]
        }
        self.state = initial
        loadSaved()
    }

    var result: MixResult {
        MixerEngine.computeResult(state: state, catalog: catalog)
    }

    var ladders: [LadderRow] {
        MixerEngine.ladders(state: state, catalog: catalog)
    }

    func setMode(_ mode: PaintMedium) {
        state.mode = mode
        state.groundId = mode.defaultGroundId
        if mode.isWashMedium {
            state.white = 0
            state.black = 0
            if state.water == 0 { state.water = 25 }
        } else if mode == .gouache {
            state.opacity = 100
        } else {
            state.water = 0
            state.opacity = 100
        }
        haptic(.light)
    }

    func addPaint(_ paint: Paint, parts: Double = 1.0) {
        if let idx = state.slots.firstIndex(where: { $0.paint.id == paint.id || ($0.paint.name == paint.name && $0.paint.hex == paint.hex) }) {
            state.slots[idx].parts = min(10, state.slots[idx].parts + parts)
            showToast("Increased \(paint.name)")
            haptic(.light)
            return
        }
        guard state.slots.count < 4 else {
            showToast("Max 4 paints in a mix")
            haptic(.warning)
            return
        }
        state.slots.append(MixSlot(paint: paint, parts: parts))
        showToast("Added \(paint.name)")
        haptic(.light)
    }

    func removeSlot(_ slot: MixSlot) {
        state.slots.removeAll { $0.id == slot.id }
        haptic(.light)
    }

    func clearMix() {
        state.slots.removeAll()
        state.white = 0
        state.black = 0
        haptic(.medium)
    }

    func applyLadderStep(_ step: LadderStep) {
        if let w = step.waterOverride { state.water = w }
        if let wh = step.whiteOverride { state.white = wh }
        if let bl = step.blackOverride { state.black = bl }
        if let op = step.opacityOverride { state.opacity = op }
        if let extra = step.extraPaint, let frac = step.extraFraction {
            let total = max(1.0, state.slots.reduce(0.0) { $0 + $1.parts })
            let addedParts = max(0.5, (total * frac * 2.0).rounded() / 2.0)
            addPaint(extra, parts: addedParts)
            return
        }
        haptic(.light)
    }

    func loadRecipeMatch(_ match: RecipeMatch) {
        state.slots = match.slots.map { MixSlot(paint: $0.paint, parts: $0.parts) }
        state.water = match.water
        state.white = match.white
        state.black = 0
        selectedTab = 0
        showToast("Loaded matched recipe")
        haptic(.medium)
    }

    func saveCurrentRecipe(name: String) {
        guard !state.slots.isEmpty else { return }
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let title = clean.isEmpty ? result.recipe : clean
        let item = SavedRecipe(name: title, state: state, previewHex: result.displayHex)
        savedRecipes.insert(item, at: 0)
        persistSaved()
        showToast("Saved recipe")
        haptic(.medium)
    }

    func loadSavedRecipe(_ recipe: SavedRecipe) {
        state.mode = recipe.mode
        state.groundId = recipe.groundId
        state.slots = recipe.slots
        state.water = recipe.water
        state.white = recipe.white
        state.black = recipe.black
        state.opacity = recipe.opacity
        selectedTab = 0
        showToast("Loaded \(recipe.name)")
        haptic(.light)
    }

    func deleteSavedRecipes(at offsets: IndexSet) {
        savedRecipes.remove(atOffsets: offsets)
        persistSaved()
    }

    func showToast(_ message: String) {
        toastMessage = message
        Task {
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            if self.toastMessage == message {
                self.toastMessage = nil
            }
        }
    }

    private func loadSaved() {
        guard let data = UserDefaults.standard.data(forKey: savedKey),
              let decoded = try? JSONDecoder().decode([SavedRecipe].self, from: data) else {
            return
        }
        savedRecipes = decoded
    }

    private func persistSaved() {
        if let data = try? JSONEncoder().encode(savedRecipes) {
            UserDefaults.standard.set(data, forKey: savedKey)
        }
    }

    private enum HapticStyle { case light, medium, warning }
    private func haptic(_ style: HapticStyle) {
        switch style {
        case .light:
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case .medium:
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case .warning:
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        }
    }
}
