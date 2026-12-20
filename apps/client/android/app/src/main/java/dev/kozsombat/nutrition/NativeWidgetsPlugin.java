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
import dev.kozsombat.nutrition.widgets.StreakWidgetProvider;
import dev.kozsombat.nutrition.widgets.TodayWidgetProvider;
import dev.kozsombat.nutrition.widgets.WaterWidgetProvider;
import dev.kozsombat.nutrition.widgets.WeekWidgetProvider;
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
    public void pinWidget(PluginCall call) {
        String type = call.getString("type", "today");
        if (type == null) {
            call.reject("type is required");
            return;
        }

        Class<?> providerClass;
        switch (type) {
            case "today":
                providerClass = TodayWidgetProvider.class;
                break;
            case "water":
                providerClass = WaterWidgetProvider.class;
                break;
            case "streak":
                providerClass = StreakWidgetProvider.class;
                break;
            case "week":
                providerClass = WeekWidgetProvider.class;
                break;
            default:
                call.reject("unknown widget type: " + type);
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
