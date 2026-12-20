package dev.kozsombat.nutrition.widgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.util.Map;

/** Re-renders every pinned home-screen widget from the stored snapshot. */
public final class WidgetUpdater {
    private WidgetUpdater() {}

    public static void updateAll(Context context) {
        WidgetSnapshot snapshot = WidgetStore.read(context);
        for (Map.Entry<String, Class<?>> entry : WidgetCatalog.providers().entrySet()) {
            updateProvider(context, entry.getValue(), entry.getKey(), snapshot);
        }
    }

    public static void updateProvider(
            Context context,
            Class<?> providerClass,
            String type,
            WidgetSnapshot snapshot) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, providerClass);
        int[] ids = manager.getAppWidgetIds(component);
        for (int id : ids) {
            Bundle options = manager.getAppWidgetOptions(id);
            int minWidthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            boolean wide = minWidthDp >= 230;
            RemoteViews views = WidgetRenderer.render(context, type, snapshot, wide);
            manager.updateAppWidget(id, views);
        }
    }
}
