package dev.kozsombat.nutrition;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.Bundle;
import android.widget.RemoteViews;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import dev.kozsombat.nutrition.widgets.WidgetCatalog;
import dev.kozsombat.nutrition.widgets.WidgetPinReceiver;
import dev.kozsombat.nutrition.widgets.WidgetRenderer;
import dev.kozsombat.nutrition.widgets.WidgetSnapshot;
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
    public void setTheme(PluginCall call) {
        String theme = call.getString("theme", WidgetSnapshot.THEME_NIGHT);
        theme =
                WidgetSnapshot.THEME_MEADOW.equals(theme)
                        ? WidgetSnapshot.THEME_MEADOW
                        : WidgetSnapshot.THEME_NIGHT;
        WidgetStore.saveTheme(getContext(), theme);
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

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("App activity is not ready");
            return;
        }

        Context context = getContext();
        activity.runOnUiThread(
                () -> {
                    AppWidgetManager manager = AppWidgetManager.getInstance(context);
                    ComponentName provider = new ComponentName(context, providerClass);
                    int[] existing = manager.getAppWidgetIds(provider);
                    boolean alreadyAdded = existing != null && existing.length > 0;
                    boolean oneUiLauncher = isOneUiLauncher(context);
                    boolean supported =
                            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                                    && manager.isRequestPinAppWidgetSupported();
                    boolean requested = false;

                    if (supported && !alreadyAdded) {
                        try {
                            // Same preview the launcher's pin dialog uses for the widget itself.
                            RemoteViews preview =
                                    new RemoteViews(
                                            context.getPackageName(),
                                            WidgetRenderer.previewLayoutFor(type));
                            Bundle extras = new Bundle();
                            extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, preview);

                            Intent callbackIntent =
                                    new Intent(context, WidgetPinReceiver.class)
                                            .setAction(
                                                    "dev.kozsombat.nutrition.action.WIDGET_PINNED");
                            PendingIntent success =
                                    PendingIntent.getBroadcast(
                                            context,
                                            type.hashCode(),
                                            callbackIntent,
                                            PendingIntent.FLAG_UPDATE_CURRENT
                                                    | PendingIntent.FLAG_IMMUTABLE);
                            requested =
                                    manager.requestPinAppWidget(provider, extras, success);
                        } catch (RuntimeException e) {
                            call.reject(
                                    e.getMessage() != null
                                            ? e.getMessage()
                                            : "Could not open the widget prompt",
                                    e);
                            return;
                        }
                    }

                    JSObject result = new JSObject();
                    result.put("supported", supported);
                    result.put("requested", requested);
                    result.put("alreadyAdded", alreadyAdded);
                    result.put("showGuide", oneUiLauncher);
                    call.resolve(result);
                });
    }

    private static boolean isOneUiLauncher(Context context) {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        ResolveInfo info =
                context.getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
        String pkg =
                info != null && info.activityInfo != null ? info.activityInfo.packageName : "";
        return pkg.startsWith("com.sec.android.app.launcher");
    }
}
