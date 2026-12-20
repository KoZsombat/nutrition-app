package dev.kozsombat.nutrition.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

public abstract class BaseWidgetProvider extends AppWidgetProvider {
    protected abstract String widgetType();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        WidgetUpdater.updateProvider(context, getClass(), widgetType(), WidgetStore.read(context));
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        WidgetUpdater.updateProvider(context, getClass(), widgetType(), WidgetStore.read(context));
    }
}
