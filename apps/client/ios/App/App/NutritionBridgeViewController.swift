import Capacitor

public class NutritionBridgeViewController: CAPBridgeViewController {
    public override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(NativeWidgetsPlugin())
    }
}
