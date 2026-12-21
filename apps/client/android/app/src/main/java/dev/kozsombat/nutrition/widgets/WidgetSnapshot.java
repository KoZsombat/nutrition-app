package dev.kozsombat.nutrition.widgets;

import android.graphics.Color;
import org.json.JSONArray;
import org.json.JSONObject;

/** Snapshot pushed from the web app; rendered by the home-screen widgets. */
public final class WidgetSnapshot {
    public static final String THEME_NIGHT = "night";
    public static final String THEME_MEADOW = "meadow";

    public final String theme;
    public final int kcal;
    public final int kcalGoal;
    public final float protein;
    public final float proteinGoal;
    public final float carbs;
    public final float carbsGoal;
    public final float fat;
    public final float fatGoal;
    public final float water;
    public final float waterGoal;
    public final int streak;
    public final boolean resting;
    public final int weekLogged;
    public final int weekGoal;
    public final String[] weekLetters;
    public final String[] weekStatus;

    private WidgetSnapshot(
            String theme,
            int kcal,
            int kcalGoal,
            float protein,
            float proteinGoal,
            float carbs,
            float carbsGoal,
            float fat,
            float fatGoal,
            float water,
            float waterGoal,
            int streak,
            boolean resting,
            int weekLogged,
            int weekGoal,
            String[] weekLetters,
            String[] weekStatus) {
        this.theme = theme;
        this.kcal = kcal;
        this.kcalGoal = kcalGoal;
        this.protein = protein;
        this.proteinGoal = proteinGoal;
        this.carbs = carbs;
        this.carbsGoal = carbsGoal;
        this.fat = fat;
        this.fatGoal = fatGoal;
        this.water = water;
        this.waterGoal = waterGoal;
        this.streak = streak;
        this.resting = resting;
        this.weekLogged = weekLogged;
        this.weekGoal = weekGoal;
        this.weekLetters = weekLetters;
        this.weekStatus = weekStatus;
    }

    public static WidgetSnapshot empty(String theme) {
        return new WidgetSnapshot(
                theme,
                0,
                2000,
                0,
                100,
                0,
                300,
                0,
                70,
                0,
                2,
                0,
                false,
                0,
                6,
                new String[] {"M", "T", "W", "T", "F", "S", "S"},
                new String[] {"future", "future", "future", "future", "future", "future", "future"});
    }

    public static WidgetSnapshot fromJson(String raw) {
        try {
            JSONObject json = new JSONObject(raw);
            String theme = THEME_MEADOW.equals(json.optString("theme")) ? THEME_MEADOW : THEME_NIGHT;
            JSONArray days = json.optJSONArray("weekDays");
            String[] letters = new String[] {"M", "T", "W", "T", "F", "S", "S"};
            String[] status = new String[] {"future", "future", "future", "future", "future", "future", "future"};
            if (days != null) {
                for (int i = 0; i < 7 && i < days.length(); i++) {
                    JSONObject day = days.optJSONObject(i);
                    if (day == null) continue;
                    letters[i] = day.optString("letter", letters[i]);
                    status[i] = day.optString("status", status[i]);
                }
            }
            return new WidgetSnapshot(
                    theme,
                    json.optInt("kcal", 0),
                    json.optInt("kcalGoal", 2000),
                    (float) json.optDouble("protein", 0),
                    (float) json.optDouble("proteinGoal", 100),
                    (float) json.optDouble("carbs", 0),
                    (float) json.optDouble("carbsGoal", 300),
                    (float) json.optDouble("fat", 0),
                    (float) json.optDouble("fatGoal", 70),
                    (float) json.optDouble("water", 0),
                    (float) json.optDouble("waterGoal", 2),
                    json.optInt("streak", 0),
                    json.optBoolean("resting", false),
                    json.optInt("weekLogged", 0),
                    json.optInt("weekGoal", 6),
                    letters,
                    status);
        } catch (Exception e) {
            return empty(THEME_NIGHT);
        }
    }

    public boolean isMeadow() {
        return THEME_MEADOW.equals(theme);
    }

    // Palette matches the web tokens in index.css (Night / Meadow)
    public int colorText() {
        return Color.parseColor(isMeadow() ? "#14251B" : "#F2F7F3");
    }

    public int colorMuted() {
        return Color.parseColor(isMeadow() ? "#35503F" : "#B5D0BE");
    }

    public int colorMain() {
        return Color.parseColor(isMeadow() ? "#0E6939" : "#46D386");
    }

    public int colorOnMain() {
        return Color.parseColor(isMeadow() ? "#FBFAF5" : "#0D0F0E");
    }

    public int colorAccent() {
        return Color.parseColor(isMeadow() ? "#C1452F" : "#D35D46");
    }

    public int colorProtein() {
        return Color.parseColor(isMeadow() ? "#C1452F" : "#FF9C78");
    }

    public int colorCarbs() {
        return Color.parseColor(isMeadow() ? "#A96A12" : "#FFCF5C");
    }

    public int colorFat() {
        return Color.parseColor(isMeadow() ? "#1F6D9E" : "#B9E3FF");
    }

    public int colorWater() {
        return Color.parseColor(isMeadow() ? "#1F6D9E" : "#B9E3FF");
    }

    public int colorGround() {
        return Color.parseColor(isMeadow() ? "#F6F4EC" : "#0A2115");
    }

    public int colorBorder() {
        return Color.parseColor(isMeadow() ? "#D6D2C4" : "#282C2A");
    }

    public int colorSceneSun() {
        return Color.parseColor(isMeadow() ? "#FFCF5C" : "#184A5B");
    }

    public int colorLeafLight() {
        return Color.parseColor(isMeadow() ? "#AAE6C1" : "#2E8452");
    }

    public int colorHill2() {
        return Color.parseColor(isMeadow() ? "#AAE6C1" : "#153F2A");
    }

    public int colorHill3() {
        return Color.parseColor(isMeadow() ? "#76D39D" : "#1A4D32");
    }

    public int colorToneDark() {
        return Color.parseColor(isMeadow() ? "#0C4F2D" : "#0C3F23");
    }

    public int colorPaper() {
        return Color.parseColor(isMeadow() ? "#FBFAF5" : "#F6F4EC");
    }

    public int colorPipInk() {
        return Color.parseColor(isMeadow() ? "#14251B" : "#10251A");
    }
}
