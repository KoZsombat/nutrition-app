import Foundation
import UIKit
import Capacitor

/** Opens the system browser for OAuth and relays deep-link callbacks. */
@objc(NativeAuthPlugin)
public class NativeAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeAuthPlugin"
    public let jsName = "NativeAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openExternal", returnType: CAPPluginReturnPromise)
    ]

    private let authScheme = "dev.kozsombat.nutrition"
    private let authHost = "auth"
    private var openURLObserver: NSObjectProtocol?

    @objc override public func load() {
        openURLObserver = NotificationCenter.default.addObserver(
            forName: .capacitorOpenURL,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            self?.handleOpenURL(notification.object)
        }
        // Deliver a cold-start callback after the web app has loaded.
        if let url = ApplicationDelegateProxy.shared.lastURL {
            deliverAuthCallback(url)
        }
    }

    deinit {
        if let observer = openURLObserver {
            NotificationCenter.default.removeObserver(observer)
        }
    }

    @objc func openExternal(_ call: CAPPluginCall) {
        guard let value = call.getString("url"),
              value.hasPrefix("https://"),
              let url = URL(string: value)
        else {
            call.reject("https url is required")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { success in
                if success {
                    call.resolve()
                } else {
                    call.reject("Could not open browser")
                }
            }
        }
    }

    private func handleOpenURL(_ payload: Any?) {
        guard let payload = payload as? [String: Any],
              let url = payload["url"] as? URL
        else { return }
        deliverAuthCallback(url)
    }

    private func deliverAuthCallback(_ url: URL) {
        guard url.scheme == authScheme, url.host == authHost else { return }
        notifyListeners(
            "authCallback",
            data: ["url": url.absoluteString],
            retainUntilConsumed: true
        )
    }
}
