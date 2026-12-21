import SwiftUI

@main
struct ColourMixerApp: App {
    @StateObject private var store = MixerStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .tint(AppTheme.accent(for: store.state.mode))
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var store: MixerStore

    var body: some View {
        ZStack(alignment: .bottom) {
            TabView(selection: $store.selectedTab) {
                MixerView()
                    .tabItem {
                        Label("Mix", systemImage: "paintpalette.fill")
                    }
                    .tag(0)

                LibraryView()
                    .tabItem {
                        Label("Library", systemImage: "books.vertical.fill")
                    }
                    .tag(1)

                MatchView()
                    .tabItem {
                        Label("Match", systemImage: "eyedropper.halffull")
                    }
                    .tag(2)

                StudioView()
                    .tabItem {
                        Label("Studio", systemImage: "square.grid.2x2.fill")
                    }
                    .tag(3)
            }

            if let toast = store.toastMessage {
                Text(toast)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(Capsule().fill(Color.black.opacity(0.84)))
                    .padding(.bottom, 64)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .animation(.easeInOut(duration: 0.2), value: store.toastMessage)
            }
        }
    }
}
