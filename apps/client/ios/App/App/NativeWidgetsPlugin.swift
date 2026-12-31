import Foundation
import Capacitor
import WidgetKit

@objc(NativeWidgetsPlugin)
public class NativeWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeWidgetsPlugin"
    public let jsName = "NativeWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTheme", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSnapshot", returnType: CAPPluginReturnPromise)
    ]

    @objc func setSnapshot(_ call: CAPPluginCall) {
        guard let snapshot = call.getString("snapshot") else {
            call.reject("snapshot is required")
            return
        }
        let defaults = UserDefaults(suiteName: WidgetSnapshot.suiteName)
        defaults?.set(snapshot, forKey: WidgetSnapshot.storageKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func setTheme(_ call: CAPPluginCall) {
        let theme = call.getString("theme", WidgetSnapshot.THEME_NIGHT) == WidgetSnapshot.THEME_MEADOW
            ? WidgetSnapshot.THEME_MEADOW
            : WidgetSnapshot.THEME_NIGHT
        UserDefaults(suiteName: WidgetSnapshot.suiteName)?.set(theme, forKey: WidgetSnapshot.themeKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func clearSnapshot(_ call: CAPPluginCall) {
        UserDefaults(suiteName: WidgetSnapshot.suiteName)?.removeObject(forKey: WidgetSnapshot.storageKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
