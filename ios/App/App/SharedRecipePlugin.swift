import Capacitor
import UIKit

/// Hands the web app what she shared from the iPhone Share menu.
/// The JavaScript side is src/lib/nativeApp.js.
@objc(SharedRecipePlugin)
class SharedRecipePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SharedRecipePlugin"
    let jsName = "SharedRecipe"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "take", returnType: CAPPluginReturnPromise)
    ]

    override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(checkMailbox),
            name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    /// She came back to the app: if something is waiting, tell the web app to collect it.
    @objc private func checkMailbox() {
        if SharedMailbox.hasMail { notifyListeners("shared", data: [:]) }
    }

    /// Resolves to { text, url, images: [base64 JPEG] }; all empty when nothing is waiting.
    @objc func take(_ call: CAPPluginCall) {
        let mail = SharedMailbox.take()
        call.resolve([
            "text": mail?.item.text ?? "",
            "url": mail?.item.url ?? "",
            "images": mail?.jpegs.map { $0.base64EncodedString() } ?? []
        ])
    }
}

/// The Capacitor screen, plus our own plugin. SceneDelegate opens this one.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SharedRecipePlugin())
    }
}
