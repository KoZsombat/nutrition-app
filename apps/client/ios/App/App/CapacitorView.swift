import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> NutritionBridgeViewController {
        NutritionBridgeViewController()
    }

    public func updateUIViewController(_ vc: NutritionBridgeViewController, context: Context) {}
}
