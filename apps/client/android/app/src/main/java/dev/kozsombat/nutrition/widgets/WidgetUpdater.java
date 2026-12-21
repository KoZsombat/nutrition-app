package dev.kozsombat.nutrition.widgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Re-renders every pinned home-screen widget from the stored snapshot. */
public final class WidgetUpdater {
    private WidgetUpdater() {}

    public static void updateAll(Context context) {
        WidgetSnapshot snapshot = WidgetStore.read(context);
        updateProvider(context, TodayWidgetProvider.class, WidgetRenderer.TYPE_TODAY, snapshot);
        updateProvider(context, WaterWidgetProvider.class, WidgetRenderer.TYPE_WATER, snapshot);
        updateProvider(context, StreakWidgetProvider.class, WidgetRenderer.TYPE_STREAK, snapshot);
        updateProvider(context, WeekWidgetProvider.class, WidgetRenderer.TYPE_WEEK, snapshot);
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
