import SwiftUI
import Capacitor

// The app's own print plugin is registered by name, not here: see
// register-ios-plugins.mjs. The bridge's registerPluginType() cannot do it,
// because that method returns without doing anything while the bridge is
// registering plugins from capacitor.config.json, which it always is.
public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        CAPBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
