package dev.kozsombat.nutrition.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Success callback for requestPinAppWidget: refresh widgets after the launcher adds one. */
public class WidgetPinReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        WidgetUpdater.updateAll(context);
    }
}
