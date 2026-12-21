package dev.kozsombat.nutrition.widgets;

import android.graphics.Color;
import android.util.Log;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Snapshot pushed from the web app; rendered by the home-screen widgets. */
public final class WidgetSnapshot {
    private static final String TAG = "WidgetSnapshot";
    public static final String THEME_NIGHT = "night";
    public static final String THEME_MEADOW = "meadow";
    private static final String[] DAY_LETTERS = {"M", "T", "W", "T", "F", "S", "S"};

    // Shared fallback defaults; must match Snapshot.swift and the web snapshot.
    private static final int DEFAULT_KCAL_GOAL = 2000;
    private static final float DEFAULT_PROTEIN_GOAL = 100f;
    private static final float DEFAULT_CARBS_GOAL = 300f;
    private static final float DEFAULT_FAT_GOAL = 70f;
    private static final float DEFAULT_WATER_GOAL = 2f;
    private static final int DEFAULT_WEEK_GOAL = 6;

    public String theme;
    public final boolean placeholder;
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
    public final String dayKey;
    public final String[] restDays;
    public final String[] savedDays;
    public final String[] weekKeys;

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
            String[] weekStatus,
            String dayKey,
            String[] restDays,
            String[] savedDays,
            String[] weekKeys) {
        this(theme, false, kcal, kcalGoal, protein, proteinGoal, carbs, carbsGoal, fat, fatGoal,
                water, waterGoal, streak, resting, weekLogged, weekGoal, weekLetters, weekStatus,
                dayKey, restDays, savedDays, weekKeys);
    }

    private WidgetSnapshot(
            String theme,
            boolean placeholder,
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
            String[] weekStatus,
            String dayKey,
            String[] restDays,
            String[] savedDays,
            String[] weekKeys) {
        this.theme = theme;
        this.placeholder = placeholder;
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
        this.dayKey = dayKey;
        this.restDays = restDays;
        this.savedDays = savedDays;
        this.weekKeys = weekKeys;
    }

    public static WidgetSnapshot empty(String theme) {
        return new WidgetSnapshot(
                theme,
                true,
                0,
                DEFAULT_KCAL_GOAL,
                0,
                DEFAULT_PROTEIN_GOAL,
                0,
                DEFAULT_CARBS_GOAL,
                0,
                DEFAULT_FAT_GOAL,
                0,
                DEFAULT_WATER_GOAL,
                0,
                false,
                0,
                DEFAULT_WEEK_GOAL,
                new String[] {"M", "T", "W", "T", "F", "S", "S"},
                new String[] {"future", "future", "future", "future", "future", "future", "future"},
                "",
                new String[0],
                new String[0],
                new String[] {"", "", "", "", "", "", ""});
    }

    public boolean isPlaceholder() {
        return placeholder;
    }

    public static WidgetSnapshot fromJson(String raw) {
        try {
            JSONObject json = new JSONObject(raw);
            String theme = THEME_MEADOW.equals(json.optString("theme")) ? THEME_MEADOW : THEME_NIGHT;
            JSONArray days = json.optJSONArray("weekDays");
            String[] letters = new String[] {"M", "T", "W", "T", "F", "S", "S"};
            String[] status = new String[] {"future", "future", "future", "future", "future", "future", "future"};
            String[] keys = new String[] {"", "", "", "", "", "", ""};
            if (days != null) {
                for (int i = 0; i < 7 && i < days.length(); i++) {
                    JSONObject day = days.optJSONObject(i);
                    if (day == null) continue;
                    letters[i] = day.optString("letter", letters[i]);
                    status[i] = day.optString("status", status[i]);
                    keys[i] = day.optString("key", keys[i]);
                }
            }
            return new WidgetSnapshot(
                    theme,
                    false,
                    json.optInt("kcal", 0),
                    json.optInt("kcalGoal", DEFAULT_KCAL_GOAL),
                    (float) json.optDouble("protein", 0),
                    (float) json.optDouble("proteinGoal", DEFAULT_PROTEIN_GOAL),
                    (float) json.optDouble("carbs", 0),
                    (float) json.optDouble("carbsGoal", DEFAULT_CARBS_GOAL),
                    (float) json.optDouble("fat", 0),
                    (float) json.optDouble("fatGoal", DEFAULT_FAT_GOAL),
                    (float) json.optDouble("water", 0),
                    (float) json.optDouble("waterGoal", DEFAULT_WATER_GOAL),
                    json.optInt("streak", 0),
                    json.optBoolean("resting", false),
                    json.optInt("weekLogged", 0),
                    json.optInt("weekGoal", DEFAULT_WEEK_GOAL),
                    letters,
                    status,
                    json.optString("dayKey", ""),
                    readStringArray(json.optJSONArray("restDays")),
                    readStringArray(json.optJSONArray("savedDays")),
                    keys);
        } catch (Exception e) {
            Log.w(TAG, "Malformed widget snapshot; showing the empty widget", e);
            return empty(THEME_NIGHT);
        }
    }

    private static String[] readStringArray(JSONArray array) {
        if (array == null) return new String[0];
        String[] values = new String[array.length()];
        for (int i = 0; i < array.length(); i++) {
            values[i] = array.optString(i, "");
        }
        return values;
    }

    /** Re-renders date-derived fields for the current local day. */
    public WidgetSnapshot forToday() {
        return resolveForDay(new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()));
    }

    /**
     * Keeps the stored snapshot when it was pushed today (or is a legacy snapshot
     * without dayKey); otherwise resets Today/Water and recomputes week, rest and
     * streak from the stored day keys, matching the web streakWithRest/weekProgress.
     */
    public WidgetSnapshot resolveForDay(String today) {
        if (today == null || today.isEmpty() || dayKey.isEmpty() || dayKey.equals(today)) {
            return this;
        }
        Calendar todayCal = parseDay(today);
        if (todayCal == null) return this;

        Set<String> saved = new HashSet<>(Arrays.asList(savedDays));
        Set<String> rest = new HashSet<>(Arrays.asList(restDays));

        Calendar monday = (Calendar) todayCal.clone();
        int offset = todayCal.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY
                ? 6
                : todayCal.get(Calendar.DAY_OF_WEEK) - 1;
        monday.add(Calendar.DAY_OF_MONTH, -offset);

        String[] letters = new String[7];
        String[] statuses = new String[7];
        String[] keys = new String[7];
        int logged = 0;
        for (int i = 0; i < 7; i++) {
            String key = formatDay(monday);
            keys[i] = key;
            letters[i] = dayLetter(monday);
            String status;
            if (saved.contains(key)) {
                status = "done";
            } else if (rest.contains(key)) {
                status = "rest";
            } else if (key.equals(today)) {
                status = "draft";
            } else if (key.compareTo(today) > 0) {
                status = "future";
            } else {
                status = "missed";
            }
            statuses[i] = status;
            if ("done".equals(status)) logged++;
            monday.add(Calendar.DAY_OF_MONTH, 1);
        }

        return new WidgetSnapshot(
                theme,
                0,
                kcalGoal,
                0f,
                proteinGoal,
                0f,
                carbsGoal,
                0f,
                fatGoal,
                0f,
                waterGoal,
                streakWithRest(saved, rest, today),
                rest.contains(today),
                logged,
                weekGoal,
                letters,
                statuses,
                today,
                restDays,
                savedDays,
                keys);
    }

    private static int streakWithRest(Set<String> saved, Set<String> rest, String today) {
        String yesterday = addDays(today, -1);
        String cursor;
        if (saved.contains(today) || rest.contains(today)) {
            cursor = today;
        } else if (saved.contains(yesterday) || rest.contains(yesterday)) {
            cursor = yesterday;
        } else {
            return 0;
        }
        int count = 0;
        while (saved.contains(cursor) || rest.contains(cursor)) {
            if (saved.contains(cursor)) count++;
            cursor = addDays(cursor, -1);
        }
        return count;
    }

    private static String dayLetter(Calendar day) {
        int index = (day.get(Calendar.DAY_OF_WEEK) + 5) % 7;
        return DAY_LETTERS[index];
    }

    private static Calendar parseDay(String key) {
        String[] parts = key.split("-");
        if (parts.length != 3) return null;
        try {
            Calendar calendar = Calendar.getInstance();
            calendar.clear();
            calendar.set(
                    Integer.parseInt(parts[0]),
                    Integer.parseInt(parts[1]) - 1,
                    Integer.parseInt(parts[2]));
            return calendar;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String formatDay(Calendar calendar) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(calendar.getTime());
    }

    private static String addDays(String key, int days) {
        Calendar calendar = parseDay(key);
        if (calendar == null) return key;
        calendar.add(Calendar.DAY_OF_MONTH, days);
        return formatDay(calendar);
    }

    public boolean isMeadow() {
        return THEME_MEADOW.equals(theme);
    }

    // Palette matches the web tokens in index.css (Night / Meadow)
    public int colorText() {
        return Color.parseColor(isMeadow() ? "#14251B" : "#EFF0F0");
    }

    public int colorMuted() {
        return Color.parseColor(isMeadow() ? "#466251" : "#A4ADA8");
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

    public int colorOnCanvas() {
        return Color.parseColor(isMeadow() ? "#14251B" : "#F2F7F3");
    }

    public int colorOnCanvasMuted() {
        return Color.parseColor(isMeadow() ? "#35503F" : "#B5D0BE");
    }

    public int colorLeafDeep() {
        return Color.parseColor(isMeadow() ? "#43BD78" : "#0D2E1B");
    }

    public int colorVein() {
        return Color.parseColor(isMeadow() ? "#0C4F2D" : "#F6F4EC");
    }

    public int colorSceneStroke() {
        return Color.parseColor(isMeadow() ? "#FFCF5C" : "#D35D46");
    }

    public int colorDeepVein() {
        return Color.parseColor(isMeadow() ? "#FBFAF5" : "#F6F4EC");
    }

    public int colorSun() {
        return Color.parseColor(isMeadow() ? "#A96A12" : "#F0B44C");
    }

    public int colorCanvasL1() {
        return Color.parseColor(isMeadow() ? "#D4F3DF" : "#113524");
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
