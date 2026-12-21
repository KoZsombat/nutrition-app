package dev.kozsombat.nutrition;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import dev.kozsombat.nutrition.widgets.WidgetStore;
import dev.kozsombat.nutrition.widgets.WidgetUpdater;

/** Receives Today snapshots from the web app and refreshes the home-screen widgets. */
@CapacitorPlugin(name = "NativeWidgets")
public class NativeWidgetsPlugin extends Plugin {
    @PluginMethod
    public void setSnapshot(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("snapshot is required");
            return;
        }
        WidgetStore.save(getContext(), snapshot);
        WidgetUpdater.updateAll(getContext());
        call.resolve();
    }
}
