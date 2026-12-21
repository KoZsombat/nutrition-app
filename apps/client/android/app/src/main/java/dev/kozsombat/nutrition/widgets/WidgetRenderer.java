package dev.kozsombat.nutrition.widgets;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.View;
import android.widget.RemoteViews;
import dev.kozsombat.nutrition.MainActivity;
import dev.kozsombat.nutrition.R;
import java.util.Locale;

/** Draws the four home-screen widgets using the same Night/Meadow tokens as the app. */
public final class WidgetRenderer {
    private static final float SCENE_W = 600f;
    private static final float SCENE_H = 272f;

    private WidgetRenderer() {}

    public static int layoutFor(String type, boolean wide) {
        if (WidgetCatalog.TYPE_TODAY.equals(type)) {
            return wide ? R.layout.widget_today_wide : R.layout.widget_today_small;
        }
        if (WidgetCatalog.TYPE_WATER.equals(type)) {
            return wide ? R.layout.widget_water_wide : R.layout.widget_water_small;
        }
        if (WidgetCatalog.TYPE_STREAK.equals(type)) {
            return wide ? R.layout.widget_streak_wide : R.layout.widget_streak_small;
        }
        if (WidgetCatalog.TYPE_WEEK.equals(type)) {
            return wide ? R.layout.widget_week_wide : R.layout.widget_week_small;
        }
        throw new IllegalArgumentException("unknown widget type: " + type);
    }

    public static int previewLayoutFor(String type) {
        if (WidgetCatalog.TYPE_TODAY.equals(type)) return R.layout.widget_today_preview;
        if (WidgetCatalog.TYPE_WATER.equals(type)) return R.layout.widget_water_preview;
        if (WidgetCatalog.TYPE_STREAK.equals(type)) return R.layout.widget_streak_preview;
        if (WidgetCatalog.TYPE_WEEK.equals(type)) return R.layout.widget_week_preview;
        throw new IllegalArgumentException("unknown widget type: " + type);
    }

    public static RemoteViews render(
            Context context, String type, WidgetSnapshot s, boolean wide, int widthPx, int heightPx) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutFor(type, wide));
        float density = context.getResources().getDisplayMetrics().density;
        int w = widthPx > 0 ? widthPx : Math.round((wide ? 280f : 150f) * density);
        int h = heightPx > 0 ? heightPx : Math.round((wide ? 140f : 150f) * density);
        if (WidgetCatalog.TYPE_TODAY.equals(type)) {
            views.setImageViewBitmap(R.id.widget_scene, drawTodayScene(s, w, h, density, wide));
            renderToday(context, views, s, wide, w, density);
        } else {
            views.setImageViewBitmap(R.id.widget_scene, drawScene(s, w, h, density, wide));

            // In-app widget text tokens: --on-canvas for the big value, --on-canvas-muted for labels.
            views.setTextColor(R.id.widget_label, s.colorOnCanvasMuted());
            views.setTextColor(R.id.widget_big, s.colorOnCanvas());
            views.setTextColor(R.id.widget_sub, s.colorOnCanvasMuted());
            int bottomId;
            if (WidgetCatalog.TYPE_WATER.equals(type)) bottomId = R.id.widget_pips;
            else if (WidgetCatalog.TYPE_STREAK.equals(type)) bottomId = R.id.widget_pip;
            else bottomId = R.id.widget_week;
            views.setViewVisibility(bottomId, View.VISIBLE);

            if (s.isPlaceholder()) {
                views.setTextViewText(R.id.widget_label, labelFor(type));
                views.setTextViewText(R.id.widget_big, "—");
                if (!WidgetCatalog.TYPE_STREAK.equals(type)) {
                    views.setTextViewText(R.id.widget_unit, "");
                }
                views.setTextViewText(R.id.widget_sub, "Open Nutrition App to sync");
                views.setViewVisibility(bottomId, View.GONE);
            } else if (WidgetCatalog.TYPE_WATER.equals(type)) {
                views.setTextViewText(R.id.widget_label, "Water");
                views.setTextViewText(R.id.widget_big, String.format(Locale.US, "%.2f", s.water));
                views.setTextViewText(R.id.widget_unit, "L");
                views.setTextColor(R.id.widget_unit, s.colorOnCanvasMuted());
                views.setTextViewText(
                        R.id.widget_sub, String.format(Locale.US, "of %.2f L goal", s.waterGoal));
                views.setImageViewBitmap(R.id.widget_pips, drawPips(s, density));
            } else if (WidgetCatalog.TYPE_STREAK.equals(type)) {
                views.setTextViewText(R.id.widget_label, "Streak");
                views.setTextViewText(
                        R.id.widget_big,
                        s.streak + (s.streak == 1 ? " day" : " days") + (s.resting ? " · rest" : ""));
                String week = s.weekLogged + " of " + s.weekGoal + " days this week";
                views.setTextViewText(R.id.widget_sub, week);
                views.setImageViewBitmap(R.id.widget_pip, drawPip(s, density));
            } else {
                views.setTextViewText(R.id.widget_label, "This week");
                views.setTextViewText(R.id.widget_big, s.weekLogged + " of " + s.weekGoal);
                views.setTextViewText(R.id.widget_sub, "days logged this week");
                views.setImageViewBitmap(
                        R.id.widget_week, drawWeek(s, w, density, wide, context));
            }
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

    private static void renderToday(
            Context context,
            RemoteViews views,
            WidgetSnapshot s,
            boolean wide,
            int widthPx,
            float density) {
        views.setTextColor(R.id.widget_big, s.colorOnCanvas());
        views.setTextColor(R.id.widget_unit, s.colorOnCanvasMuted());
        views.setTextColor(R.id.widget_sub, s.colorOnCanvasMuted());
        views.setTextColor(R.id.widget_p_label, s.colorOnCanvasMuted());
        views.setTextColor(R.id.widget_c_label, s.colorOnCanvasMuted());
        views.setTextColor(R.id.widget_f_label, s.colorOnCanvasMuted());
        views.setTextColor(R.id.widget_p_value, s.colorOnCanvas());
        views.setTextColor(R.id.widget_c_value, s.colorOnCanvas());
        views.setTextColor(R.id.widget_f_value, s.colorOnCanvas());

        if (s.isPlaceholder()) {
            views.setTextViewText(R.id.widget_big, "—");
            views.setTextViewText(R.id.widget_unit, "");
            views.setTextViewText(R.id.widget_sub, "Open Nutrition App to sync");
            views.setViewVisibility(R.id.widget_ring, View.GONE);
            views.setViewVisibility(R.id.widget_chip, View.GONE);
            views.setViewVisibility(R.id.widget_bottom, View.GONE);
            return;
        }

        views.setViewVisibility(R.id.widget_ring, View.VISIBLE);
        views.setViewVisibility(R.id.widget_bottom, View.VISIBLE);
        int pct = s.kcalGoal > 0 ? Math.round(s.kcal * 100f / s.kcalGoal) : 0;
        Typeface mono = context.getResources().getFont(R.font.jetbrains_mono_semibold);
        Typeface bodySemi = context.getResources().getFont(R.font.inter_semibold);
        views.setImageViewBitmap(
                R.id.widget_ring, drawRing(s, pct, density, Math.round((wide ? 76f : 44f) * density), mono));
        views.setTextViewText(R.id.widget_big, formatInt(s.kcal));
        views.setTextViewText(R.id.widget_unit, "kcal");
        views.setTextViewText(
                R.id.widget_sub,
                s.kcalGoal > 0 ? "of " + formatInt(s.kcalGoal) + " kcal goal" : "No daily goal set");

        if (s.kcalGoal > 0) {
            views.setViewVisibility(R.id.widget_chip, View.VISIBLE);
            views.setImageViewBitmap(
                    R.id.widget_chip, drawChip(s, pct > 100, density, bodySemi, wide));
        } else {
            views.setViewVisibility(R.id.widget_chip, View.GONE);
        }

        views.setTextViewText(R.id.widget_p_label, "Protein");
        views.setTextViewText(R.id.widget_c_label, "Carbs");
        views.setTextViewText(R.id.widget_f_label, "Fat");
        views.setTextViewText(R.id.widget_p_value, macroValue(s.protein, s.proteinGoal));
        views.setTextViewText(R.id.widget_c_value, macroValue(s.carbs, s.carbsGoal));
        views.setTextViewText(R.id.widget_f_value, macroValue(s.fat, s.fatGoal));
        float contentWdp = widthPx / density - (wide ? 32f : 24f);
        float gapDp = wide ? 12f : 6f;
        float colWdp = Math.max(8f, (contentWdp - gapDp * 2f) / 3f);
        int barWidth = Math.max(8, Math.round(colWdp * density));
        int barHeight = Math.max(2, Math.round((wide ? 4f : 3f) * density));
        views.setImageViewBitmap(
                R.id.widget_p_bar,
                drawBar(s.colorProtein(), s.colorOnCanvas(), ratio(s.protein, s.proteinGoal), barWidth, barHeight));
        views.setImageViewBitmap(
                R.id.widget_c_bar,
                drawBar(s.colorCarbs(), s.colorOnCanvas(), ratio(s.carbs, s.carbsGoal), barWidth, barHeight));
        views.setImageViewBitmap(
                R.id.widget_f_bar,
                drawBar(s.colorFat(), s.colorOnCanvas(), ratio(s.fat, s.fatGoal), barWidth, barHeight));
    }

    private static String macroValue(float current, float goal) {
        return Math.round(current) + "/" + (goal > 0 ? Math.round(goal) : "—") + " g";
    }

    private static Bitmap drawRing(
            WidgetSnapshot s, int pct, float density, int sizePx, Typeface mono) {
        int size = Math.max(8, sizePx);
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float sc = size / 120f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(10f * sc);
        p.setColor(withAlpha(s.colorOnCanvas(), 0x2E));
        c.drawCircle(60f * sc, 60f * sc, 48f * sc, p);
        float sweep = Math.max(0f, Math.min(100f, pct)) * 3.6f;
        if (sweep > 0f) {
            p.setColor(pct > 100 ? s.colorSun() : s.colorMain());
            c.drawArc(
                    new RectF(12f * sc, 12f * sc, 108f * sc, 108f * sc), -90f, sweep, false, p);
        }
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(s.colorOnCanvas());
        t.setTypeface(mono);
        t.setTextAlign(Paint.Align.CENTER);
        t.setTextSize(size * (size <= 170f ? 0.24f : 0.20f));
        Paint.FontMetrics fm = t.getFontMetrics();
        float baseline = 60f * sc - (fm.ascent + fm.descent) / 2f;
        c.drawText(pct + "%", 60f * sc, baseline, t);
        return bmp;
    }

    private static Bitmap drawChip(
            WidgetSnapshot s, boolean over, float density, Typeface bodySemi, boolean wide) {
        String label = over ? "Over goal" : "On track";
        int color = over ? s.colorSun() : s.colorMain();
        float u = (wide ? 1f : 0.72f) * density;
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTypeface(bodySemi);
        t.setTextSize(11f * u);
        float padX = 8f * u;
        float iconW = 8f * u;
        float gap = 4f * u;
        int h = Math.max(4, Math.round(20f * u));
        int w =
                Math.max(
                        h,
                        Math.round(
                                padX * 2f + iconW + gap + t.measureText(label)));
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(withAlpha(color, 0x29));
        c.drawRoundRect(new RectF(0f, 0f, w, h), h / 2f, h / 2f, bg);
        Paint icon = new Paint(Paint.ANTI_ALIAS_FLAG);
        icon.setColor(color);
        icon.setStyle(Paint.Style.STROKE);
        icon.setStrokeWidth(1.6f * u);
        icon.setStrokeCap(Paint.Cap.ROUND);
        float cx = padX + iconW / 2f;
        float cy = h / 2f;
        Path mark = new Path();
        if (over) {
            mark.moveTo(cx - 2.2f * u, cy - 3f * u);
            mark.lineTo(cx - 2.2f * u, cy + 0.8f * u);
            c.drawPath(mark, icon);
            icon.setStyle(Paint.Style.FILL);
            c.drawCircle(cx - 2.2f * u, cy + 3.2f * u, 0.9f * u, icon);
        } else {
            mark.moveTo(cx - 3f * u, cy + 0.2f * u);
            mark.lineTo(cx - 1f * u, cy + 2.2f * u);
            mark.lineTo(cx + 3.2f * u, cy - 2.2f * u);
            c.drawPath(mark, icon);
        }
        t.setColor(color);
        t.setTextAlign(Paint.Align.LEFT);
        Paint.FontMetrics fm = t.getFontMetrics();
        float baseline = cy - (fm.ascent + fm.descent) / 2f;
        c.drawText(label, padX + iconW + gap, baseline, t);
        return bmp;
    }

    private static String labelFor(String type) {
        if (WidgetCatalog.TYPE_WATER.equals(type)) return "Water";
        if (WidgetCatalog.TYPE_STREAK.equals(type)) return "Streak";
        if (WidgetCatalog.TYPE_WEEK.equals(type)) return "This week";
        return "Today";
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

    private static void drawLeaf(
            Canvas c,
            Paint p,
            float tx,
            float ty,
            float rotation,
            float scale,
            int fill,
            int vein,
            int veinAlpha,
            Matrix sceneMatrix,
            float sceneScale,
            float strokeUnits) {
        float k = scale * sceneScale;
        double rad = Math.toRadians(rotation);
        float cos = (float) Math.cos(rad);
        float sin = (float) Math.sin(rad);
        float[] origin = new float[] {tx, ty};
        sceneMatrix.mapPoints(origin);
        Matrix leafMatrix = new Matrix();
        leafMatrix.setValues(
                new float[] {
                    k * cos, -k * sin, origin[0],
                    k * sin, k * cos, origin[1],
                    0f, 0f, 1f
                });
        Path leaf = new Path();
        leaf.moveTo(0f, 0f);
        leaf.cubicTo(42f, -55f, 108f, -64f, 158f, -30f);
        leaf.cubicTo(118f, 30f, 58f, 44f, 0f, 0f);
        leaf.close();
        leaf.transform(leafMatrix);
        p.setStyle(Paint.Style.FILL);
        p.setColor(fill);
        c.drawPath(leaf, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(strokeUnits * k);
        p.setColor(withAlpha(vein, veinAlpha));
        Path veinPath = new Path();
        veinPath.moveTo(8f, -2f);
        veinPath.cubicTo(50f, -16f, 98f, -25f, 150f, -30f);
        veinPath.transform(leafMatrix);
        c.drawPath(veinPath, p);
    }

    /** Same landscape scene as components/widgets/WidgetScene.tsx, per widget crop. */
    private static Bitmap drawScene(
            WidgetSnapshot s, int width, int height, float density, boolean wide) {
        int w = Math.max(64, width);
        int h = Math.max(64, height);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float radius = Math.min(20f * density, Math.min(w, h) / 2f);

        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), radius, radius, Path.Direction.CW);
        c.save();
        c.clipPath(clip);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(s.colorGround());
        c.drawRect(0f, 0f, w, h, p);

        // CSS: preserveAspectRatio="xMidYMid slice"; small tiles add scale(1.25).
        // Map viewBox points explicitly (Canvas translate/scale order differs from CSS).
        float scale = Math.max(w / SCENE_W, h / SCENE_H);
        float zoom = wide ? 1f : 1.25f;
        float k = scale * zoom;
        float ox = w / 2f - k * SCENE_W / 2f;
        float oy = h / 2f - k * SCENE_H / 2f;
        Matrix sceneMatrix = new Matrix();
        sceneMatrix.setValues(new float[] {k, 0f, ox, 0f, k, oy, 0f, 0f, 1f});

        // Sun
        float[] sun = new float[] {88f, 82f};
        sceneMatrix.mapPoints(sun);
        p.setColor(withAlpha(s.colorSceneSun(), s.isMeadow() ? 0xD1 : 0xFF));
        c.drawCircle(sun[0], sun[1], 48f * k, p);

        // Light leaf (top right)
        drawLeaf(
                c,
                p,
                505f,
                60f,
                22f,
                0.46f,
                s.colorLeafLight(),
                s.colorVein(),
                s.isMeadow() ? 0x8C : 0xBF,
                sceneMatrix,
                k,
                6f);

        // Hills
        Path hill2 = new Path();
        hill2.moveTo(0f, 184f);
        hill2.cubicTo(120f, 148f, 240f, 164f, 360f, 194f);
        hill2.cubicTo(452f, 216f, 536f, 208f, 600f, 184f);
        hill2.lineTo(600f, 272f);
        hill2.lineTo(0f, 272f);
        hill2.close();
        hill2.transform(sceneMatrix);
        p.setStyle(Paint.Style.FILL);
        p.setColor(s.colorHill2());
        c.drawPath(hill2, p);

        Path hill3 = new Path();
        hill3.moveTo(0f, 228f);
        hill3.cubicTo(140f, 200f, 270f, 218f, 402f, 242f);
        hill3.cubicTo(490f, 256f, 552f, 250f, 600f, 240f);
        hill3.lineTo(600f, 272f);
        hill3.lineTo(0f, 272f);
        hill3.close();
        hill3.transform(sceneMatrix);
        p.setColor(s.colorHill3());
        c.drawPath(hill3, p);

        // Accent stroke
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(6f * k);
        p.setColor(s.colorSceneStroke());
        Path arc = new Path();
        arc.moveTo(32f, 246f);
        arc.cubicTo(78f, 220f, 124f, 216f, 170f, 230f);
        arc.transform(sceneMatrix);
        c.drawPath(arc, p);

        // Deep leaf (bottom right)
        drawLeaf(
                c,
                p,
                512f,
                250f,
                -16f,
                0.44f,
                s.colorLeafDeep(),
                s.colorDeepVein(),
                s.isMeadow() ? 0xD9 : 0x59,
                sceneMatrix,
                k,
                6f);

        c.restore();

        // 1px border like the in-app .widget border
        float borderWidth = Math.max(1f, density);
        Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(borderWidth);
        border.setColor(s.colorBorder());
        c.drawRoundRect(
                new RectF(borderWidth / 2f, borderWidth / 2f, w - borderWidth / 2f, h - borderWidth / 2f),
                radius,
                radius,
                border);
        return bmp;
    }

    /** Today's hero-card scene: viewBox 390x240 anchored xMax/yMax, matching CSS slice. */
    private static Bitmap drawTodayScene(
            WidgetSnapshot s, int width, int height, float density, boolean wide) {
        int w = Math.max(64, width);
        int h = Math.max(64, height);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float radius = Math.min(20f * density, Math.min(w, h) / 2f);
        Path clip = new Path();
        clip.addRoundRect(new RectF(0f, 0f, w, h), radius, radius, Path.Direction.CW);
        c.save();
        c.clipPath(clip);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(s.colorGround());
        c.drawRect(0f, 0f, w, h, p);

        float k = Math.max(w / 390f, h / 240f);
        // Wide shows the sun/leaf/berry on the right; small reuses the calm hills crop like other tiles.
        float ox = wide ? w - 390f * k : 0f;
        float oy = h - 240f * k;
        Matrix m = new Matrix();
        m.setValues(new float[] {k, 0f, ox, 0f, k, oy, 0f, 0f, 1f});

        float[] sun = new float[] {364f, 32f};
        m.mapPoints(sun);
        p.setColor(s.colorSun());
        c.drawCircle(sun[0], sun[1], 40f * k, p);

        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(2f * k);
        p.setColor(s.colorSun());
        Path rays = new Path();
        rays.moveTo(318f, 32f);
        rays.lineTo(306f, 32f);
        rays.moveTo(324f, 55f);
        rays.lineTo(314f, 61f);
        rays.moveTo(341f, 72f);
        rays.lineTo(335f, 82f);
        rays.moveTo(364f, 78f);
        rays.lineTo(364f, 86f);
        rays.transform(m);
        c.drawPath(rays, p);

        drawLeaf(
                c,
                p,
                315f,
                98f,
                18f,
                0.4f,
                s.colorLeafLight(),
                s.colorVein(),
                0xBF,
                m,
                k,
                3f);

        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(6f * k);
        p.setColor(s.colorAccent());
        Path berry = new Path();
        berry.moveTo(354f, 168f);
        berry.cubicTo(374f, 190f, 380f, 212f, 374f, 232f);
        berry.transform(m);
        c.drawPath(berry, p);

        Path l1 = new Path();
        l1.moveTo(0f, 176f);
        l1.cubicTo(86f, 150f, 168f, 166f, 248f, 196f);
        l1.cubicTo(310f, 220f, 356f, 224f, 390f, 214f);
        l1.lineTo(390f, 240f);
        l1.lineTo(0f, 240f);
        l1.close();
        l1.transform(m);
        p.setStyle(Paint.Style.FILL);
        p.setColor(s.colorCanvasL1());
        c.drawPath(l1, p);

        Path l2 = new Path();
        l2.moveTo(0f, 202f);
        l2.cubicTo(96f, 178f, 184f, 194f, 268f, 218f);
        l2.cubicTo(322f, 232f, 362f, 234f, 390f, 228f);
        l2.lineTo(390f, 240f);
        l2.lineTo(0f, 240f);
        l2.close();
        l2.transform(m);
        p.setColor(s.colorHill2());
        c.drawPath(l2, p);

        Path l3 = new Path();
        l3.moveTo(0f, 224f);
        l3.cubicTo(110f, 206f, 210f, 216f, 290f, 232f);
        l3.cubicTo(330f, 238f, 366f, 238f, 390f, 236f);
        l3.lineTo(390f, 240f);
        l3.lineTo(0f, 240f);
        l3.close();
        l3.transform(m);
        p.setColor(s.colorHill3());
        c.drawPath(l3, p);

        c.restore();

        float borderWidth = Math.max(1f, density);
        Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(borderWidth);
        border.setColor(s.colorBorder());
        c.drawRoundRect(
                new RectF(borderWidth / 2f, borderWidth / 2f, w - borderWidth / 2f, h - borderWidth / 2f),
                radius,
                radius,
                border);
        return bmp;
    }

    private static Bitmap drawBar(
            int fill, int onCanvas, float ratio, int width, int height) {
        int w = Math.max(4, width);
        int h = Math.max(2, height);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float r = h / 2f;
        p.setColor(withAlpha(onCanvas, 0x33));
        c.drawRoundRect(new RectF(0f, 0f, w, h), r, r, p);
        if (ratio > 0f) {
            p.setColor(fill);
            c.drawRoundRect(new RectF(0f, 0f, Math.max(h, w * ratio), h), r, r, p);
        }
        return bmp;
    }

    private static Bitmap drawPips(WidgetSnapshot s, float density) {
        int bottles = Math.max(0, Math.round(s.water / 0.25f));
        int goalBottles = Math.max(1, Math.min(12, Math.round(s.waterGoal / 0.25f)));
        int gap = Math.max(1, Math.round(4f * density));
        int pw = Math.max(2, Math.round(8f * density));
        int h = Math.max(4, Math.round(16f * density));
        int w = pw * goalBottles + gap * (goalBottles - 1);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int track = withAlpha(s.colorOnCanvas(), 0x38);
        float radius = pw / 2f;
        for (int i = 0; i < goalBottles; i++) {
            float left = i * (pw + gap);
            p.setColor(i < bottles ? s.colorWater() : track);
            c.drawRoundRect(new RectF(left, 0f, left + pw, h), radius, radius, p);
        }
        return bmp;
    }

    private static Bitmap drawWeek(
            WidgetSnapshot s, int widgetWidthPx, float density, boolean wide, Context context) {
        int gap = Math.max(1, Math.round(4f * density));
        int width =
                wide
                        ? Math.round(144f * density)
                        : Math.max(84, widgetWidthPx - Math.round(24f * density));
        int h = Math.max(4, Math.round(18f * density));
        int cell = Math.max(1, (width - gap * 6) / 7);
        int diameter = Math.min(cell, Math.round(18f * density));
        float radius = diameter / 2f - Math.max(1f, density * 1.5f) / 2f;

        Bitmap bmp = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float stroke = Math.max(1f, density * 1.5f);
        p.setStrokeWidth(stroke);
        p.setTypeface(context.getResources().getFont(R.font.jetbrains_mono_semibold));
        p.setTextAlign(Paint.Align.CENTER);
        p.setTextSize(11f * density);
        Paint.FontMetrics fm = p.getFontMetrics();
        int onCanvas = s.colorOnCanvas();

        for (int i = 0; i < 7; i++) {
            float cx = i * (cell + gap) + cell / 2f;
            float cy = h / 2f;
            String status = i < s.weekStatus.length ? s.weekStatus[i] : "future";
            int labelColor = onCanvas;
            p.setPathEffect(null);
            if ("done".equals(status)) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(s.colorMain());
                c.drawCircle(cx, cy, diameter / 2f, p);
                labelColor = s.colorOnMain();
            } else if ("draft".equals(status)) {
                p.setStyle(Paint.Style.STROKE);
                p.setColor(onCanvas);
                p.setPathEffect(new DashPathEffect(new float[] {3f * density, 2f * density}, 0f));
                c.drawCircle(cx, cy, radius, p);
            } else if ("rest".equals(status) || "future".equals(status)) {
                p.setStyle(Paint.Style.STROKE);
                p.setColor(withAlpha(onCanvas, 0x33));
                c.drawCircle(cx, cy, radius, p);
            } else {
                p.setStyle(Paint.Style.STROKE);
                p.setColor(withAlpha(onCanvas, 0x57));
                c.drawCircle(cx, cy, radius, p);
            }
            p.setPathEffect(null);
            p.setStyle(Paint.Style.FILL);
            p.setColor(labelColor);
            float baseline = cy - (fm.ascent + fm.descent) / 2f;
            String letter = i < s.weekLetters.length ? s.weekLetters[i] : "";
            c.drawText(letter, cx, baseline, p);
        }
        return bmp;
    }

    /** Pip the sprout, same 120×174 paths as StreakBand.tsx. */
    private static Bitmap drawPip(WidgetSnapshot s, float density) {
        int w = Math.max(8, Math.round(44f * density));
        int h = Math.max(8, Math.round(66f * density));
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float scale = Math.min(w / 120f, h / 174f);
        c.translate((w - 120f * scale) / 2f, (h - 174f * scale) / 2f);
        c.scale(scale, scale);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(s.colorToneDark());
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(4f);

        int leaves = Math.max(0, Math.min(7, s.streak));
        float topY = leaves > 0 ? 102f - (leaves - 1) * 11f : 92f;
        Path stem = new Path();
        stem.moveTo(60f, 118f);
        if (leaves > 0) {
            stem.cubicTo(57f, 90f, 63f, 62f, 60f, topY - 4f);
            c.drawPath(stem, p);
            for (int i = 0; i < leaves; i++) {
                float y = 102f - i * 11f;
                c.save();
                c.translate(60f, y);
                if (i % 2 != 0) c.scale(-1f, 1f);
                c.rotate(-30f);
                Path leaf = new Path();
                leaf.moveTo(0f, 0f);
                leaf.cubicTo(9f, -15f, 27f, -19f, 40f, -9f);
                leaf.cubicTo(29f, 9f, 13f, 13f, 0f, 0f);
                leaf.close();
                p.setStyle(Paint.Style.FILL);
                p.setColor(s.colorToneDark());
                c.drawPath(leaf, p);
                Path vein = new Path();
                vein.moveTo(6f, -1f);
                vein.cubicTo(16f, -5f, 27f, -7f, 36f, -9f);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(1.6f);
                p.setColor(withAlpha(s.colorPaper(), 0xD9));
                c.drawPath(vein, p);
                c.restore();
            }
        } else {
            stem.cubicTo(60f, 108f, 60f, 100f, 60f, 92f);
            c.drawPath(stem, p);
            Path leaflet = new Path();
            leaflet.moveTo(60f, 96f);
            leaflet.cubicTo(50f, 86f, 42f, 84f, 34f, 88f);
            leaflet.cubicTo(42f, 98f, 52f, 102f, 60f, 96f);
            leaflet.close();
            p.setStyle(Paint.Style.FILL);
            p.setColor(s.colorToneDark());
            c.drawPath(leaflet, p);
        }

        p.setStyle(Paint.Style.FILL);
        p.setColor(s.colorPaper());
        c.drawRoundRect(new RectF(24f, 116f, 96f, 126f), 5f, 5f, p);
        Path pot = new Path();
        pot.moveTo(30f, 126f);
        pot.lineTo(90f, 126f);
        pot.lineTo(82f, 162f);
        pot.quadTo(60f, 168f, 38f, 162f);
        pot.close();
        c.drawPath(pot, p);

        p.setColor(s.colorPipInk());
        if (s.resting) {
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(2.4f);
            p.setStrokeCap(Paint.Cap.ROUND);
            Path eyes = new Path();
            eyes.moveTo(45f, 142f);
            eyes.quadTo(50f, 147f, 55f, 142f);
            eyes.moveTo(65f, 142f);
            eyes.quadTo(70f, 147f, 75f, 142f);
            eyes.moveTo(56f, 152f);
            eyes.quadTo(60f, 154f, 64f, 152f);
            c.drawPath(eyes, p);
        } else {
            p.setStyle(Paint.Style.FILL);
            c.drawCircle(46f, 142f, 3f, p);
            c.drawCircle(74f, 142f, 3f, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(2.4f);
            p.setStrokeCap(Paint.Cap.ROUND);
            Path smile = new Path();
            smile.moveTo(52f, 150f);
            smile.quadTo(60f, 158f, 68f, 150f);
            c.drawPath(smile, p);
        }
        return bmp;
    }
}
