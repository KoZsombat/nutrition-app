package dev.kozsombat.nutrition.widgets;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** The single registry of widget types and their AppWidgetProvider classes. */
public final class WidgetCatalog {
    public static final String TYPE_TODAY = "today";
    public static final String TYPE_WATER = "water";
    public static final String TYPE_STREAK = "streak";
    public static final String TYPE_WEEK = "week";

    private static final Map<String, Class<?>> PROVIDERS;

    static {
        Map<String, Class<?>> providers = new LinkedHashMap<>();
        providers.put(TYPE_TODAY, TodayWidgetProvider.class);
        providers.put(TYPE_WATER, WaterWidgetProvider.class);
        providers.put(TYPE_STREAK, StreakWidgetProvider.class);
        providers.put(TYPE_WEEK, WeekWidgetProvider.class);
        PROVIDERS = Collections.unmodifiableMap(providers);
    }

    private WidgetCatalog() {}

    public static Class<?> providerClass(String type) {
        Class<?> provider = PROVIDERS.get(type);
        if (provider == null) {
            throw new IllegalArgumentException("unknown widget type: " + type);
        }
        return provider;
    }

    public static Map<String, Class<?>> providers() {
        return PROVIDERS;
    }
}
