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
        if (!WidgetCatalog.TYPE_TODAY.equals(type)
                && !WidgetCatalog.TYPE_WATER.equals(type)
                && !WidgetCatalog.TYPE_STREAK.equals(type)
                && !WidgetCatalog.TYPE_WEEK.equals(type)) {
            throw new IllegalArgumentException("unknown widget type: " + type);
        }
        return R.layout.widget_base;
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

        // RemoteViews layouts are inflated with the launcher's density while Canvas bitmaps use
        // the app's. Render the whole widget to one bitmap in the app's CSS pixel space so the
        // home widget keeps the same typography and proportions as the in-app preview.
        int screenWidthPx = context.getResources().getDisplayMetrics().widthPixels;
        float pageCssWidth = Math.min(screenWidthPx / density, 720f) - 32f;
        float cssWidth = wide ? pageCssWidth : (pageCssWidth - 12f) / 2f;
        float aspect =
                widthPx > 0 && heightPx > 0
                        ? heightPx / (float) widthPx
                        : (wide ? 3f / 5f : 1f);
        aspect = Math.max(0.5f, Math.min(2.5f, aspect));
        float cssHeight = cssWidth * aspect;
        int bitmapWidth = Math.max(64, Math.round(cssWidth * density));
        int bitmapHeight = Math.max(64, Math.round(cssHeight * density));
        float scale = bitmapWidth / cssWidth;

        Bitmap bitmap;
        Canvas canvas;
        if (WidgetCatalog.TYPE_TODAY.equals(type)) {
            bitmap = drawTodayScene(s, bitmapWidth, bitmapHeight, scale, wide);
            canvas = new Canvas(bitmap);
            canvas.save();
            canvas.scale(scale, scale);
            drawTodayContent(canvas, context, s, cssWidth, cssHeight, wide);
            canvas.restore();
        } else {
            bitmap = drawScene(s, bitmapWidth, bitmapHeight, scale, wide);
            canvas = new Canvas(bitmap);
            canvas.save();
            canvas.scale(scale, scale);
            drawTileContent(canvas, context, type, s, cssWidth, cssHeight, wide, scale);
            canvas.restore();
        }
        views.setImageViewBitmap(R.id.widget_root, bitmap);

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

    private static Paint textPaint(Typeface typeface, float size, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(typeface);
        p.setTextSize(size);
        p.setColor(color);
        return p;
    }

    private static float baselineForTop(Paint p, float top, float lineHeight) {
        Paint.FontMetrics fm = p.getFontMetrics();
        return top + (lineHeight - (fm.descent - fm.ascent)) / 2f - fm.ascent;
    }

    private static float centeredBaseline(Paint p, float centerY) {
        Paint.FontMetrics fm = p.getFontMetrics();
        return centerY - (fm.ascent + fm.descent) / 2f;
    }

    private static String ellipsize(Paint p, String text, float maxWidth) {
        if (maxWidth <= 0f) return "";
        if (p.measureText(text) <= maxWidth) return text;
        String ellipsis = "…";
        if (p.measureText(ellipsis) > maxWidth) return "";
        int lo = 0;
        int hi = text.length();
        while (lo < hi) {
            int mid = (lo + hi + 1) / 2;
            if (p.measureText(text.substring(0, mid) + ellipsis) <= maxWidth) lo = mid;
            else hi = mid - 1;
        }
        return text.substring(0, lo).trim() + ellipsis;
    }

    private static void drawEllipsized(
            Canvas c, Paint p, String text, float x, float baseline, float maxWidth) {
        c.drawText(ellipsize(p, text, maxWidth), x, baseline, p);
    }

    private static int wrappedLineCount(Paint p, String text, float maxWidth) {
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        int lines = 1;
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && p.measureText(candidate) > maxWidth) {
                lines++;
                line.setLength(0);
                line.append(word);
            } else {
                line.setLength(0);
                line.append(candidate);
            }
        }
        return lines;
    }

    private static void drawWrapped(
            Canvas c,
            Paint p,
            String text,
            float x,
            float top,
            float lineHeight,
            float maxWidth) {
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        float y = top;
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && p.measureText(candidate) > maxWidth) {
                c.drawText(ellipsize(p, line.toString(), maxWidth), x, baselineForTop(p, y, lineHeight), p);
                y += lineHeight;
                line.setLength(0);
                line.append(word);
            } else {
                line.setLength(0);
                line.append(candidate);
            }
        }
        if (line.length() > 0) {
            c.drawText(
                    ellipsize(p, line.toString(), maxWidth),
                    x,
                    baselineForTop(p, y, lineHeight),
                    p);
        }
    }

    private static void drawTodayContent(
            Canvas c,
            Context context,
            WidgetSnapshot s,
            float width,
            float height,
            boolean wide) {
        Typeface inter400 = context.getResources().getFont(R.font.inter_regular);
        Typeface inter500 = context.getResources().getFont(R.font.inter_medium);
        Typeface inter600 = context.getResources().getFont(R.font.inter_semibold);
        Typeface mono500 = context.getResources().getFont(R.font.jetbrains_mono_medium);
        Typeface mono600 = context.getResources().getFont(R.font.jetbrains_mono_semibold);

        float pad = wide ? 16f : 12f;
        float ringSize = wide ? 84f : 44f;
        float topGap = wide ? 12f : 8f;
        float numX = pad + ringSize + topGap;
        float numWidth = Math.max(8f, width - pad - numX);
        float kcalSize = wide ? 32f : 20f;
        float kcalLine = kcalSize * 1.05f;
        float goalSize = wide ? 12f : 10f;
        float goalLine = goalSize * 1.35f;
        float unitSize = wide ? 12f : 10f;
        float chipFont = wide ? 12f : 9f;
        float chipHeight = chipFont * 1.2f + (wide ? 3f : 2f) * 2f;
        float numGap = wide ? 3f : 1f;
        float chipGap = wide ? 3f : 1f;
        float chipMargin = wide ? 2f : 1f;

        Paint kcalPaint = textPaint(mono600, kcalSize, s.colorOnCanvas());
        kcalPaint.setLetterSpacing(-0.02f);
        Paint unitPaint = textPaint(inter500, unitSize, s.colorOnCanvasMuted());
        Paint goalPaint = textPaint(inter400, goalSize, s.colorOnCanvasMuted());

        if (s.isPlaceholder()) {
            float subSize = wide ? 12f : 10f;
            Paint subPaint = textPaint(inter400, subSize, s.colorOnCanvasMuted());
            float subLine = subSize * 1.35f;
            float blockH = kcalLine + (wide ? 4f : 1f) + subLine;
            float centerY = height / 2f;
            float kcalTop = centerY - blockH / 2f;
            c.drawText("—", numX, baselineForTop(kcalPaint, kcalTop, kcalLine), kcalPaint);
            float subTop = kcalTop + kcalLine + (wide ? 4f : 1f);
            drawEllipsized(
                    c,
                    subPaint,
                    "Open Nutrition App to sync",
                    numX,
                    baselineForTop(subPaint, subTop, subLine),
                    numWidth);
            return;
        }

        int pct = s.kcalGoal > 0 ? Math.round(s.kcal * 100f / s.kcalGoal) : 0;
        float macroGapV = wide ? 3f : 2f;
        float labelSize = wide ? 12f : 9f;
        float labelLine = labelSize * 1.25f;
        float valSize = wide ? 12f : 8f;
        float valLine = valSize * 1.25f;
        float barHeight = wide ? 4f : 3f;
        float columnGap = wide ? 12f : 6f;
        float macrosHeight = labelLine + macroGapV + valLine + macroGapV + barHeight;

        float textHeight =
                kcalLine
                        + numGap
                        + goalLine
                        + (s.kcalGoal > 0 ? chipGap + chipMargin + chipHeight : 0f);
        float topHeight = Math.max(ringSize, textHeight);
        float ringTop;
        float textTop;
        float macrosTop;
        if (wide) {
            float boardTop = pad;
            float boardBottom = height - pad - macrosHeight;
            float centerY = (boardTop + boardBottom) / 2f;
            ringTop = centerY - ringSize / 2f;
            textTop = centerY - textHeight / 2f;
            macrosTop = height - pad - macrosHeight;
        } else {
            float innerHeight = height - pad * 2f;
            float totalHeight = topHeight + 12f + macrosHeight;
            float startY = pad + Math.max(0f, (innerHeight - totalHeight) / 2f);
            float centerY = startY + topHeight / 2f;
            ringTop = centerY - ringSize / 2f;
            textTop = centerY - textHeight / 2f;
            macrosTop = startY + topHeight + 12f;
        }
        drawKcalRing(c, s, pct, pad, ringTop, ringSize, wide, mono600);

        float kcalBaseline = baselineForTop(kcalPaint, textTop, kcalLine);
        c.save();
        c.clipRect(numX, textTop - kcalSize, numX + numWidth, textTop + kcalLine + kcalSize);
        String kcalText = formatInt(s.kcal);
        c.drawText(kcalText, numX, kcalBaseline, kcalPaint);
        float numberWidth = kcalPaint.measureText(kcalText);
        kcalPaint.setLetterSpacing(0f);
        c.drawText(" kcal", numX + numberWidth + 2f, kcalBaseline, unitPaint);
        c.restore();

        float goalTop = textTop + kcalLine + numGap;
        String goalText =
                s.kcalGoal > 0
                        ? "of " + formatInt(s.kcalGoal) + " kcal goal"
                        : "No daily goal set";
        drawEllipsized(
                c,
                goalPaint,
                goalText,
                numX,
                baselineForTop(goalPaint, goalTop, goalLine),
                numWidth);

        if (s.kcalGoal > 0) {
            float chipTop = goalTop + goalLine + chipGap + chipMargin;
            drawTodayChip(c, s, pct > 100, numX, chipTop, wide, inter600);
        }

        float macroGap = macroGapV;
        float boardWidth = width - pad * 2f;
        float columnWidth = Math.max(4f, (boardWidth - columnGap * 2f) / 3f);
        String[] labels = {"Protein", "Carbs", "Fat"};
        float[] currents = {s.protein, s.carbs, s.fat};
        float[] goals = {s.proteinGoal, s.carbsGoal, s.fatGoal};
        int[] colors = {s.colorProtein(), s.colorCarbs(), s.colorFat()};
        Paint labelPaint = textPaint(inter400, labelSize, s.colorOnCanvasMuted());

        for (int i = 0; i < 3; i++) {
            float x = pad + i * (columnWidth + columnGap);
            c.drawText(
                    ellipsize(labelPaint, labels[i], columnWidth),
                    x,
                    baselineForTop(labelPaint, macrosTop, labelLine),
                    labelPaint);
            float valueTop = macrosTop + labelLine + macroGap;
            drawMacroValue(
                    c,
                    x,
                    valueTop,
                    valSize,
                    valLine,
                    columnWidth,
                    currents[i],
                    goals[i],
                    s.colorOnCanvas(),
                    mono600,
                    mono500);
            float barTop = valueTop + valLine + macroGap;
            Paint barPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            barPaint.setColor(withAlpha(s.colorOnCanvas(), 0x2E));
            float radius = barHeight / 2f;
            c.drawRoundRect(
                    new RectF(x, barTop, x + columnWidth, barTop + barHeight),
                    radius,
                    radius,
                    barPaint);
            float fillRatio = ratio(currents[i], goals[i]);
            if (fillRatio > 0f) {
                barPaint.setColor(colors[i]);
                c.drawRoundRect(
                        new RectF(x, barTop, x + columnWidth * fillRatio, barTop + barHeight),
                        radius,
                        radius,
                        barPaint);
            }
        }
    }

    private static void drawKcalRing(
            Canvas c,
            WidgetSnapshot s,
            int pct,
            float x,
            float y,
            float size,
            boolean wide,
            Typeface mono) {
        float centerX = x + size / 2f;
        float centerY = y + size / 2f;
        float unit = size / 120f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(10f * unit);
        p.setColor(withAlpha(s.colorOnCanvas(), 0x2E));
        c.drawCircle(centerX, centerY, 48f * unit, p);
        float sweep = Math.max(0f, Math.min(100f, pct)) * 3.6f;
        if (sweep > 0f) {
            p.setColor(pct > 100 ? s.colorSun() : s.colorMain());
            c.drawArc(
                    new RectF(
                            centerX - 48f * unit,
                            centerY - 48f * unit,
                            centerX + 48f * unit,
                            centerY + 48f * unit),
                    -90f,
                    sweep,
                    false,
                    p);
        }
        Paint t = textPaint(mono, wide ? 16f : 10f, s.colorOnCanvas());
        t.setTextAlign(Paint.Align.CENTER);
        c.drawText(Math.round(pct) + "%", centerX, centeredBaseline(t, centerY), t);
    }

    private static void drawMacroValue(
            Canvas c,
            float x,
            float top,
            float size,
            float lineHeight,
            float maxWidth,
            float current,
            float goal,
            int color,
            Typeface monoBold,
            Typeface monoMedium) {
        Paint bold = textPaint(monoBold, size, color);
        Paint medium = textPaint(monoMedium, size, color);
        String currentText = String.valueOf(Math.round(current));
        String restText = "/" + (goal > 0 ? Math.round(goal) : "—") + " g";
        float baseline = baselineForTop(bold, top, lineHeight);
        c.save();
        c.clipRect(x, top - size, x + maxWidth, top + lineHeight + size);
        c.drawText(currentText, x, baseline, bold);
        c.drawText(restText, x + bold.measureText(currentText), baseline, medium);
        c.restore();
    }

    private static void drawTodayChip(
            Canvas c,
            WidgetSnapshot s,
            boolean over,
            float x,
            float y,
            boolean wide,
            Typeface interSemi) {
        String label = over ? "Over goal" : "On track";
        int color = over ? s.colorSun() : s.colorMain();
        float fontSize = wide ? 12f : 9f;
        float lineHeight = fontSize * 1.2f;
        float padY = wide ? 3f : 2f;
        float padX = wide ? 8f : 6f;
        float iconSize = wide ? 12f : 9f;
        float gap = wide ? 4f : 3f;
        Paint t = textPaint(interSemi, fontSize, color);
        float textWidth = t.measureText(label);
        float height = lineHeight + padY * 2f;
        float width = padX * 2f + iconSize + gap + textWidth;

        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(withAlpha(color, 0x29));
        c.drawRoundRect(new RectF(x, y, x + width, y + height), height / 2f, height / 2f, bg);

        float iconX = x + padX;
        float iconY = y + (height - iconSize) / 2f;
        float k = iconSize / 24f;
        Paint icon = new Paint(Paint.ANTI_ALIAS_FLAG);
        icon.setColor(color);
        icon.setStyle(Paint.Style.STROKE);
        icon.setStrokeWidth(2f * k);
        icon.setStrokeCap(Paint.Cap.ROUND);
        icon.setStrokeJoin(Paint.Join.ROUND);
        if (over) {
            Path mark = new Path();
            mark.moveTo(iconX + 12f * k, iconY + 5f * k);
            mark.lineTo(iconX + 12f * k, iconY + 13f * k);
            c.drawPath(mark, icon);
            icon.setStyle(Paint.Style.FILL);
            c.drawCircle(iconX + 12f * k, iconY + 18f * k, 1.3f * k, icon);
        } else {
            Path mark = new Path();
            mark.moveTo(iconX + 20f * k, iconY + 6f * k);
            mark.lineTo(iconX + 9f * k, iconY + 17f * k);
            mark.lineTo(iconX + 4f * k, iconY + 12f * k);
            c.drawPath(mark, icon);
        }
        c.drawText(label, iconX + iconSize + gap, centeredBaseline(t, y + height / 2f), t);
    }

    private static void drawTileContent(
            Canvas c,
            Context context,
            String type,
            WidgetSnapshot s,
            float width,
            float height,
            boolean wide,
            float scale) {
        Typeface inter400 = context.getResources().getFont(R.font.inter_regular);
        Typeface inter500 = context.getResources().getFont(R.font.inter_medium);
        Typeface inter600 = context.getResources().getFont(R.font.inter_semibold);
        Typeface mono600 = context.getResources().getFont(R.font.jetbrains_mono_semibold);

        float pad = wide ? 16f : 12f;
        float gap = wide ? 12f : 8f;
        float labelSize = 12f;
        float labelLine = labelSize * 1.3f;
        float bigSize = wide ? 28f : 24f;
        float bigLine = bigSize * 1.05f;
        float subSize = 12f;
        float subLine = subSize * 1.4f;

        String label;
        String value;
        String unit = null;
        String sub;
        float bottomWidth;
        float pipWidthCss = wide ? 64f : 44f;
        float pipHeightCss = wide ? 96f : 66f;
        if (WidgetCatalog.TYPE_WATER.equals(type)) {
            label = "Water";
            value = s.isPlaceholder() ? "—" : String.format(Locale.US, "%.2f", s.water);
            unit = s.isPlaceholder() ? null : "L";
            sub =
                    s.isPlaceholder()
                            ? "Open Nutrition App to sync"
                            : String.format(Locale.US, "of %.2f L goal", s.waterGoal);
            bottomWidth = wide ? Math.min(180f, pipsWidth(s, true)) : 0f;
        } else if (WidgetCatalog.TYPE_STREAK.equals(type)) {
            label = "Streak";
            value =
                    s.isPlaceholder()
                            ? "—"
                            : s.streak
                                    + (s.streak == 1 ? " day" : " days")
                                    + (s.resting ? " · rest" : "");
            sub =
                    s.isPlaceholder()
                            ? "Open Nutrition App to sync"
                            : s.weekLogged + " of " + s.weekGoal + " days this week";
            bottomWidth = wide ? pipWidthCss : 0f;
        } else {
            label = "This week";
            value = s.isPlaceholder() ? "—" : s.weekLogged + " of " + s.weekGoal;
            sub = s.isPlaceholder() ? "Open Nutrition App to sync" : "days logged this week";
            bottomWidth = wide ? 144f : 0f;
        }

        float mainWidth = wide ? width - pad * 2f - bottomWidth - gap : width - pad * 2f;
        float mainGap = wide ? 4f : 2f;
        Paint labelPaint = textPaint(inter600, labelSize, s.colorOnCanvasMuted());
        Paint bigPaint = textPaint(mono600, bigSize, s.colorOnCanvas());
        Paint subPaint = textPaint(inter400, subSize, s.colorOnCanvasMuted());

        int subLines = wrappedLineCount(subPaint, sub, mainWidth);
        float mainHeight = labelLine + mainGap + bigLine + mainGap + subLines * subLine;

        float waterPipHeight =
                waterPipsHeight(s, wide ? Math.min(180f, width - pad * 2f) : width - pad * 2f, wide);
        float weekDiameter = weekDiameter(width, pad);
        float graphicHeight =
                WidgetCatalog.TYPE_WATER.equals(type)
                        ? waterPipHeight
                        : WidgetCatalog.TYPE_STREAK.equals(type) ? pipHeightCss : weekDiameter;
        float smallGap = 4f;

        float top;
        float graphicTop;
        if (wide) {
            top = (height - mainHeight) / 2f;
            graphicTop =
                    WidgetCatalog.TYPE_WATER.equals(type)
                            ? (height - waterPipHeight) / 2f
                            : WidgetCatalog.TYPE_STREAK.equals(type)
                                    ? (height - pipHeightCss) / 2f
                                    : height / 2f - weekDiameter / 2f;
        } else if (s.isPlaceholder()) {
            top = pad + Math.max(0f, (height - pad * 2f - mainHeight) / 2f);
            graphicTop = top + mainHeight;
        } else {
            float inner = height - pad * 2f;
            float total = mainHeight + smallGap + graphicHeight;
            top = pad + Math.max(0f, (inner - total) / 2f);
            graphicTop = top + mainHeight + smallGap;
        }

        c.drawText(
                ellipsize(labelPaint, label, mainWidth),
                pad,
                baselineForTop(labelPaint, top, labelLine),
                labelPaint);
        float bigTop = top + labelLine + mainGap;
        float bigBaseline = baselineForTop(bigPaint, bigTop, bigLine);
        if (unit != null) {
            float valueWidth = bigPaint.measureText(value);
            c.save();
            c.clipRect(pad, bigTop - bigSize, pad + mainWidth, bigTop + bigLine + bigSize);
            c.drawText(value, pad, bigBaseline, bigPaint);
            Paint unitPaint = textPaint(inter500, 12f, s.colorOnCanvasMuted());
            c.drawText(unit, pad + valueWidth + 2f, bigBaseline, unitPaint);
            c.restore();
        } else {
            drawEllipsized(c, bigPaint, value, pad, bigBaseline, mainWidth);
        }
        float subTop = bigTop + bigLine + mainGap;
        drawWrapped(c, subPaint, sub, pad, subTop, subLine, mainWidth);

        if (s.isPlaceholder()) return;

        if (WidgetCatalog.TYPE_WATER.equals(type)) {
            drawWaterPips(
                    c,
                    s,
                    pad,
                    graphicTop,
                    wide ? width - pad : pad,
                    wide ? Math.min(180f, width - pad * 2f) : width - pad * 2f,
                    wide);
        } else if (WidgetCatalog.TYPE_STREAK.equals(type)) {
            Bitmap pip = drawPip(s, scale, pipWidthCss, pipHeightCss);
            float pipX = wide ? width - pad - pipWidthCss : pad;
            c.drawBitmap(
                    pip,
                    null,
                    new RectF(
                            pipX,
                            graphicTop,
                            pipX + pipWidthCss,
                            graphicTop + pipHeightCss),
                    null);
        } else {
            drawWeekDots(
                    c,
                    s,
                    pad,
                    width,
                    wide ? height / 2f : graphicTop + weekDiameter / 2f,
                    wide,
                    mono600);
        }
    }

    private static float pipsWidth(WidgetSnapshot s, boolean wide) {
        int goalBottles = Math.max(1, Math.min(12, Math.round(s.waterGoal / 0.25f)));
        float width = wide ? 14f : 10f;
        float gap = wide ? 8f : 4f;
        return goalBottles * width + (goalBottles - 1) * gap;
    }

    private static float waterPipsHeight(WidgetSnapshot s, float maxWidth, boolean wide) {
        int goalBottles = Math.max(1, Math.min(12, Math.round(s.waterGoal / 0.25f)));
        float width = wide ? 14f : 10f;
        float gap = wide ? 8f : 4f;
        float height = wide ? 28f : 20f;
        float totalWidth = pipsWidth(s, wide);
        int perRow =
                totalWidth <= maxWidth
                        ? goalBottles
                        : Math.max(1, (int) Math.floor((maxWidth + gap) / (width + gap)));
        int rows = (goalBottles + perRow - 1) / perRow;
        return rows * height + (rows - 1) * gap;
    }

    private static float weekDiameter(float width, float pad) {
        float totalWidth = width - pad * 2f;
        float cell = (totalWidth - 4f * 6f) / 7f;
        return Math.min(cell, 18f);
    }

    private static void drawWaterPips(
            Canvas c,
            WidgetSnapshot s,
            float x,
            float y,
            float rightEdge,
            float maxWidth,
            boolean wide) {
        int bottles = Math.max(0, Math.round(s.water / 0.25f));
        int goalBottles = Math.max(1, Math.min(12, Math.round(s.waterGoal / 0.25f)));
        float pipWidth = wide ? 14f : 10f;
        float pipHeight = wide ? 28f : 20f;
        float gap = wide ? 8f : 4f;
        float totalWidth = goalBottles * pipWidth + (goalBottles - 1) * gap;
        int perRow = totalWidth <= maxWidth
                ? goalBottles
                : Math.max(1, (int) Math.floor((maxWidth + gap) / (pipWidth + gap)));
        float startY = y;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < goalBottles; i++) {
            int row = i / perRow;
            int col = i % perRow;
            int rowCount = Math.min(perRow, goalBottles - row * perRow);
            float rowWidth = rowCount * pipWidth + (rowCount - 1) * gap;
            float rowX = wide ? rightEdge - rowWidth : x;
            float px = rowX + col * (pipWidth + gap);
            float py = startY + row * (pipHeight + gap);
            p.setColor(i < bottles ? s.colorWater() : withAlpha(s.colorOnCanvas(), 0x38));
            c.drawRoundRect(
                    new RectF(px, py, px + pipWidth, py + pipHeight),
                    pipWidth / 2f,
                    pipWidth / 2f,
                    p);
        }
    }

    private static void drawWeekDots(
            Canvas c,
            WidgetSnapshot s,
            float pad,
            float width,
            float centerY,
            boolean wide,
            Typeface mono) {
        float gap = 4f;
        float startX;
        float totalWidth;
        if (wide) {
            totalWidth = 144f;
            startX = width - pad - totalWidth;
        } else {
            totalWidth = width - pad * 2f;
            startX = pad;
        }
        float cell = (totalWidth - gap * 6f) / 7f;
        float diameter = Math.min(cell, 18f);
        float cy = centerY;
        float stroke = 1.5f;
        float radius = diameter / 2f - stroke / 2f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Paint t = textPaint(mono, 12f, s.colorOnCanvas());
        t.setTextAlign(Paint.Align.CENTER);
        int onCanvas = s.colorOnCanvas();

        for (int i = 0; i < 7; i++) {
            float cx = startX + i * (cell + gap) + cell / 2f;
            String status = i < s.weekStatus.length ? s.weekStatus[i] : "future";
            int labelColor = onCanvas;
            p.setPathEffect(null);
            p.setStrokeWidth(stroke);
            if ("done".equals(status)) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(s.colorMain());
                c.drawCircle(cx, cy, diameter / 2f, p);
                labelColor = s.colorOnMain();
            } else if ("draft".equals(status)) {
                p.setStyle(Paint.Style.STROKE);
                p.setColor(onCanvas);
                p.setPathEffect(new DashPathEffect(new float[] {3f, 2f}, 0f));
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
            t.setColor(labelColor);
            String letter = i < s.weekLetters.length ? s.weekLetters[i] : "";
            c.drawText(letter, cx, centeredBaseline(t, cy), t);
        }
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


    /** Pip the sprout, same 120×174 paths as StreakBand.tsx. */
    private static Bitmap drawPip(
            WidgetSnapshot s, float density, float cssWidth, float cssHeight) {
        int w = Math.max(8, Math.round(cssWidth * density));
        int h = Math.max(8, Math.round(cssHeight * density));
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
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(2.4f);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setColor(withAlpha(s.colorToneDark(), 0x73));
        c.drawRoundRect(new RectF(24f, 116f, 96f, 126f), 5f, 5f, p);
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
