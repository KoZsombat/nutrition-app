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
        float density = context.getResources().getDisplayMetrics().density;
        for (int id : ids) {
            Bundle options = manager.getAppWidgetOptions(id);
            // Options hold min/max bounds across orientations: MIN_WIDTH/MAX_HEIGHT
            // describe the current portrait box, MAX_WIDTH/MIN_HEIGHT landscape.
            boolean landscape =
                    context.getResources().getConfiguration().orientation
                            == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            int widthDp =
                    options.getInt(
                            landscape
                                    ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
                                    : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
                            0);
            int heightDp =
                    options.getInt(
                            landscape
                                    ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                                    : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
                            0);
            boolean wide = widthDp >= 230;
            int widthPx = widthDp > 0 ? Math.round(widthDp * density) : 0;
            int heightPx = heightDp > 0 ? Math.round(heightDp * density) : 0;
            RemoteViews views =
                    WidgetRenderer.render(context, type, snapshot, wide, widthPx, heightPx);
            manager.updateAppWidget(id, views);
        }
    }
}
