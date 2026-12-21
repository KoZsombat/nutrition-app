package dev.kozsombat.nutrition;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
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
        getActivity()
                .runOnUiThread(
                        () -> {
                            AppWidgetManager manager = AppWidgetManager.getInstance(context);
                            boolean supported =
                                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                                            && manager.isRequestPinAppWidgetSupported();
                            boolean requested = false;
                            if (supported) {
                                try {
                                    PendingIntent success =
                                            PendingIntent.getActivity(
                                                    context,
                                                    type.hashCode(),
                                                    new Intent(context, MainActivity.class),
                                                    PendingIntent.FLAG_UPDATE_CURRENT
                                                            | PendingIntent.FLAG_IMMUTABLE);
                                    requested =
                                            manager.requestPinAppWidget(
                                                    new ComponentName(context, providerClass),
                                                    null,
                                                    success);
                                } catch (RuntimeException e) {
                                    call.reject("Could not open the widget prompt", e);
                                    return;
                                }
                            }

                            JSObject result = new JSObject();
                            result.put("supported", supported);
                            result.put("requested", requested);
                            call.resolve(result);
                        });
    }
}
