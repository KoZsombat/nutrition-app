import Foundation
import Capacitor

@objc(NativeAppInfoPlugin)
public class NativeAppInfoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeAppInfoPlugin"
    public let jsName = "NativeAppInfo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getInfo", returnType: CAPPluginReturnPromise)
    ]

    @objc func getInfo(_ call: CAPPluginCall) {
        let info = Bundle.main.infoDictionary ?? [:]
        call.resolve([
            "version": info["CFBundleShortVersionString"] as? String ?? "",
            "build": info["CFBundleVersion"] as? String ?? "",
            "platform": "ios",
        ])
    }
}
