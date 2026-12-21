package dev.kozsombat.nutrition.widgets;

import android.content.Context;
import android.content.SharedPreferences;

/** Persists the last snapshot from the web app so widgets work while it is closed. */
public final class WidgetStore {
    private static final String PREFS = "nutrition_widgets";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_THEME = "theme";

    private WidgetStore() {}

    public static void save(Context context, String json) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_SNAPSHOT, json).apply();
    }

    public static void clear(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_SNAPSHOT).apply();
    }

    public static void saveTheme(Context context, String theme) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_THEME, theme).apply();
    }

    public static WidgetSnapshot read(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String storedTheme = prefs.getString(KEY_THEME, null);
        String raw = prefs.getString(KEY_SNAPSHOT, null);
        if (raw == null) {
            String theme = storedTheme;
            if (theme == null) {
                int nightMode = context.getResources().getConfiguration().uiMode
                        & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
                theme =
                        nightMode == android.content.res.Configuration.UI_MODE_NIGHT_YES
                                ? WidgetSnapshot.THEME_NIGHT
                                : WidgetSnapshot.THEME_MEADOW;
            }
            return WidgetSnapshot.empty(theme);
        }
        WidgetSnapshot snapshot = WidgetSnapshot.fromJson(raw).forToday();
        if (storedTheme != null
                && (WidgetSnapshot.THEME_MEADOW.equals(storedTheme)
                        || WidgetSnapshot.THEME_NIGHT.equals(storedTheme))) {
            snapshot.theme = storedTheme;
        }
        return snapshot;
    }
}
