package dev.kozsombat.nutrition;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import dev.kozsombat.nutrition.widgets.WidgetCatalog;
import dev.kozsombat.nutrition.widgets.WidgetStore;
import dev.kozsombat.nutrition.widgets.WidgetUpdater;

/** Receives Today snapshots from the web app, refreshes widgets and pins them. */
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

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        WidgetStore.clear(getContext());
        WidgetUpdater.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        String type = call.getString("type", "today");
        Class<?> providerClass;
        try {
            providerClass = WidgetCatalog.providerClass(type);
        } catch (IllegalArgumentException e) {
            call.reject(e.getMessage());
            return;
        }

        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        boolean supported =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        && manager.isRequestPinAppWidgetSupported();
        boolean requested = false;
        if (supported) {
            requested =
                    manager.requestPinAppWidget(
                            new ComponentName(context, providerClass), null, null);
        }

        JSObject result = new JSObject();
        result.put("supported", supported);
        result.put("requested", requested);
        call.resolve(result);
    }
}
