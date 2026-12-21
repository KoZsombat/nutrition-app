package dev.kozsombat.nutrition.widgets;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.widget.RemoteViews;
import dev.kozsombat.nutrition.MainActivity;
import dev.kozsombat.nutrition.R;
import java.util.Locale;

/** Draws the four home-screen widgets using the same Night/Meadow tokens as the app. */
public final class WidgetRenderer {
    private WidgetRenderer() {}

    public static RemoteViews render(
            Context context, String type, WidgetSnapshot s, boolean wide, int widthPx, int heightPx) {
        int layout;
        if (WidgetCatalog.TYPE_TODAY.equals(type)) {
            layout = wide ? R.layout.widget_today_wide : R.layout.widget_today_small;
        } else if (WidgetCatalog.TYPE_WATER.equals(type)) {
            layout = wide ? R.layout.widget_water_wide : R.layout.widget_water_small;
        } else if (WidgetCatalog.TYPE_STREAK.equals(type)) {
            layout = wide ? R.layout.widget_streak_wide : R.layout.widget_streak_small;
        } else if (WidgetCatalog.TYPE_WEEK.equals(type)) {
            layout = wide ? R.layout.widget_week_wide : R.layout.widget_week_small;
        } else {
            throw new IllegalArgumentException("unknown widget type: " + type);
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        int w = widthPx > 0 ? widthPx : (wide ? 400 : 256);
        int h = heightPx > 0 ? heightPx : (wide ? 200 : 256);
        views.setImageViewBitmap(R.id.widget_scene, drawScene(s, w, h));
        views.setTextColor(R.id.widget_label, s.colorMuted());
        views.setTextColor(R.id.widget_big, s.colorText());
        views.setTextColor(R.id.widget_sub, s.colorMuted());

        if (WidgetCatalog.TYPE_TODAY.equals(type)) {
            views.setTextViewText(R.id.widget_label, "Today");
            views.setTextViewText(R.id.widget_big, formatInt(s.kcal) + " kcal");
            views.setTextViewText(
                    R.id.widget_sub,
                    s.kcalGoal > 0 ? "of " + formatInt(s.kcalGoal) + " kcal goal" : "No daily goal set");
            views.setTextColor(R.id.widget_p_label, s.colorMuted());
            views.setTextColor(R.id.widget_c_label, s.colorMuted());
            views.setTextColor(R.id.widget_f_label, s.colorMuted());
            views.setImageViewBitmap(
                    R.id.widget_p_bar, drawBar(s.colorProtein(), s.colorText(), ratio(s.protein, s.proteinGoal)));
            views.setImageViewBitmap(
                    R.id.widget_c_bar, drawBar(s.colorCarbs(), s.colorText(), ratio(s.carbs, s.carbsGoal)));
            views.setImageViewBitmap(
                    R.id.widget_f_bar, drawBar(s.colorFat(), s.colorText(), ratio(s.fat, s.fatGoal)));
        } else if (WidgetCatalog.TYPE_WATER.equals(type)) {
            views.setTextViewText(R.id.widget_label, "Water");
            views.setTextViewText(R.id.widget_big, String.format(Locale.US, "%.2f L", s.water));
            views.setTextViewText(
                    R.id.widget_sub, String.format(Locale.US, "of %.2f L goal", s.waterGoal));
            views.setImageViewBitmap(R.id.widget_pips, drawPips(s));
        } else if (WidgetCatalog.TYPE_STREAK.equals(type)) {
            views.setTextViewText(R.id.widget_label, "Streak");
            views.setTextViewText(
                    R.id.widget_big, s.streak + (s.streak == 1 ? " day" : " days"));
            String week = s.weekLogged + " of " + s.weekGoal + " days this week";
            views.setTextViewText(R.id.widget_sub, s.resting ? week + " · rest day" : week);
            views.setImageViewBitmap(R.id.widget_pip, drawPip(s));
        } else if (WidgetCatalog.TYPE_WEEK.equals(type)) {
            views.setTextViewText(R.id.widget_label, "This week");
            views.setTextViewText(R.id.widget_big, s.weekLogged + " of " + s.weekGoal);
            views.setTextViewText(R.id.widget_sub, "days logged this week");
            views.setImageViewBitmap(R.id.widget_week, drawWeek(s));
        } else {
            throw new IllegalArgumentException("unknown widget type: " + type);
        }

        // Tapping any widget opens the app on Today
        android.content.Intent launch = new android.content.Intent(context, MainActivity.class);
        launch.setFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP);
        android.app.PendingIntent pending = android.app.PendingIntent.getActivity(
                context,
                type.hashCode(),
                launch,
                android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        return views;
    }

    private static int withAlpha(int color, int alpha) {
        return (color & 0x00FFFFFF) | (alpha << 24);
    }

    private static float ratio(float value, float goal) {
        if (goal <= 0f) return 0f;
        return Math.max(0f, Math.min(1f, value / goal));
    }

    private static String formatInt(int value) {
        return String.format(Locale.US, "%,d", value);
    }

    private static Bitmap drawScene(WidgetSnapshot s, int width, int height) {
        int w = Math.max(64, width);
        int h = Math.max(64, height);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float radius = Math.min(w, h) * 0.15f;

        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), radius, radius, Path.Direction.CW);
        c.clipPath(clip);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(s.colorGround());
        c.drawRect(0, 0, w, h, p);

        // Sun
        p.setColor(s.colorSceneSun());
        c.drawCircle(w * 0.86f, h * 0.24f, Math.min(w, h) * 0.15f, p);

        // Leaf top-right
        c.save();
        c.translate(w * 0.72f, h * 0.3f);
        c.rotate(-24f);
        p.setColor(s.colorLeafLight());
        c.drawOval(new RectF(-w * 0.11f, -h * 0.045f, w * 0.11f, h * 0.045f), p);
        c.restore();

        // Hills
        Path hill2 = new Path();
        hill2.moveTo(0, h * 0.7f);
        hill2.quadTo(w * 0.34f, h * 0.5f, w * 0.62f, h * 0.76f);
        hill2.quadTo(w * 0.84f, h * 0.92f, w, h * 0.72f);
        hill2.lineTo(w, h);
        hill2.lineTo(0, h);
        hill2.close();
        p.setColor(s.colorHill2());
        c.drawPath(hill2, p);

        Path hill3 = new Path();
        hill3.moveTo(0, h * 0.84f);
        hill3.quadTo(w * 0.4f, h * 0.74f, w * 0.72f, h * 0.9f);
        hill3.quadTo(w * 0.9f, h * 0.96f, w, h * 0.88f);
        hill3.lineTo(w, h);
        hill3.lineTo(0, h);
        hill3.close();
        p.setColor(s.colorHill3());
        c.drawPath(hill3, p);

        // Accent arc
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(Math.max(2f, w * 0.014f));
        p.setColor(s.colorAccent());
        Path arc = new Path();
        arc.moveTo(w * 0.05f, h * 0.9f);
        arc.quadTo(w * 0.18f, h * 0.8f, w * 0.31f, h * 0.86f);
        c.drawPath(arc, p);

        // Border
        float bw = Math.max(1f, w * 0.004f);
        p.setStrokeWidth(bw);
        p.setColor(s.colorBorder());
        c.drawRoundRect(new RectF(bw / 2f, bw / 2f, w - bw / 2f, h - bw / 2f), radius, radius, p);

        return bmp;
    }

    private static Bitmap drawBar(int fill, int textColor, float ratio) {
        int w = 240;
        int h = 12;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int track = (textColor & 0x00FFFFFF) | (0x2E << 24);
        p.setColor(track);
        c.drawRoundRect(new RectF(0, 0, w, h), h / 2f, h / 2f, p);
        if (ratio > 0f) {
            p.setColor(fill);
            c.drawRoundRect(new RectF(0, 0, Math.max(h, w * ratio), h), h / 2f, h / 2f, p);
        }
        return bmp;
    }

    private static Bitmap drawPips(WidgetSnapshot s) {
        int bottles = Math.max(0, Math.round(s.water / 0.25f));
        int goalBottles = Math.max(1, Math.min(12, Math.round(s.waterGoal / 0.25f)));
        int w = 240;
        int h = 18;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float gap = 4f;
        float pw = Math.min(10f, (w - gap * (goalBottles - 1)) / goalBottles);
        float total = pw * goalBottles + gap * (goalBottles - 1);
        float startX = w - total;
        int track = (s.colorText() & 0x00FFFFFF) | (0x38 << 24);
        for (int i = 0; i < goalBottles; i++) {
            float left = startX + i * (pw + gap);
            p.setColor(i < bottles ? s.colorWater() : track);
            c.drawRoundRect(new RectF(left, 0, left + pw, h), pw / 2f, pw / 2f, p);
        }
        return bmp;
    }

    private static Bitmap drawWeek(WidgetSnapshot s) {
        int w = 280;
        int h = 40;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float step = w / 7f;
        float radius = Math.min(h / 2f, step / 2f) - 2f;
        int track = (s.colorText() & 0x00FFFFFF) | (0x38 << 24);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        p.setTextSize(radius * 1.25f);
        Paint.FontMetrics fm = p.getFontMetrics();
        for (int i = 0; i < 7; i++) {
            float cx = step * i + step / 2f;
            float cy = h / 2f;
            String status = s.weekStatus[i];
            int labelColor;
            if ("done".equals(status)) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(s.colorMain());
                c.drawCircle(cx, cy, radius, p);
                labelColor = s.colorOnMain();
            } else if ("rest".equals(status)) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(withAlpha(s.colorMuted(), 0x8C));
                c.drawCircle(cx, cy, radius, p);
                labelColor = s.colorText();
            } else if ("draft".equals(status)) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(2.5f);
                p.setColor(s.colorMain());
                c.drawCircle(cx, cy, radius, p);
                labelColor = s.colorMain();
            } else if ("missed".equals(status)) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(1.8f);
                p.setColor(withAlpha(s.colorText(), 0x66));
                c.drawCircle(cx, cy, radius, p);
                labelColor = withAlpha(s.colorText(), 0x99);
            } else {
                // future or unknown statuses stay faint
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(1.6f);
                p.setColor(track);
                c.drawCircle(cx, cy, radius, p);
                labelColor = withAlpha(s.colorText(), 0x59);
            }
            p.setStyle(Paint.Style.FILL);
            p.setColor(labelColor);
            float baseline = cy - (fm.ascent + fm.descent) / 2f;
            c.drawText(s.weekLetters[i], cx, baseline, p);
        }
        return bmp;
    }

    private static Bitmap drawPip(WidgetSnapshot s) {
        int w = 96;
        int h = 132;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int leaves = Math.max(0, Math.min(7, s.streak));

        // Stem
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(3f);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(s.colorToneDark());
        Path stem = new Path();
        stem.moveTo(w * 0.5f, h * 0.68f);
        float topY = leaves > 0 ? h * (0.58f - 0.055f * (leaves - 1)) : h * 0.44f;
        stem.quadTo(w * 0.46f, h * 0.48f, w * 0.5f, topY);
        c.drawPath(stem, p);

        // Leaves
        if (leaves > 0) {
            p.setStyle(Paint.Style.FILL);
            p.setColor(s.colorToneDark());
            for (int i = 0; i < leaves; i++) {
                float y = h * 0.58f - h * 0.055f * i;
                float dir = i % 2 == 0 ? 1f : -1f;
                c.save();
                c.translate(w * 0.5f, y);
                c.scale(dir, 1f);
                c.rotate(-32f);
                c.drawOval(new RectF(0, -h * 0.035f, w * 0.3f, h * 0.035f), p);
                c.restore();
            }
        } else {
            p.setColor(s.colorToneDark());
            c.save();
            c.translate(w * 0.5f, h * 0.42f);
            c.rotate(-30f);
            c.drawOval(new RectF(-w * 0.02f, -h * 0.03f, w * 0.2f, h * 0.03f), p);
            c.restore();
        }

        // Pot
        p.setColor(s.colorPaper());
        c.drawRoundRect(new RectF(w * 0.2f, h * 0.66f, w * 0.8f, h * 0.72f), 4f, 4f, p);
        Path pot = new Path();
        pot.moveTo(w * 0.25f, h * 0.72f);
        pot.lineTo(w * 0.75f, h * 0.72f);
        pot.lineTo(w * 0.68f, h * 0.93f);
        pot.quadTo(w * 0.5f, h * 0.96f, w * 0.32f, h * 0.93f);
        pot.close();
        p.setColor(s.colorPaper());
        c.drawPath(pot, p);

        // Face
        p.setColor(s.colorPipInk());
        if (s.resting) {
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(2f);
            c.drawArc(new RectF(w * 0.34f, h * 0.79f, w * 0.42f, h * 0.83f), 200, 140, false, p);
            c.drawArc(new RectF(w * 0.58f, h * 0.79f, w * 0.66f, h * 0.83f), 200, 140, false, p);
            c.drawLine(w * 0.46f, h * 0.865f, w * 0.54f, h * 0.865f, p);
        } else {
            c.drawCircle(w * 0.38f, h * 0.82f, 2.2f, p);
            c.drawCircle(w * 0.62f, h * 0.82f, 2.2f, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(2f);
            c.drawArc(new RectF(w * 0.42f, h * 0.82f, w * 0.58f, h * 0.9f), 20, 140, false, p);
        }
        return bmp;
    }
}
