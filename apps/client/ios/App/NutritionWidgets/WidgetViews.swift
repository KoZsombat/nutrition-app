import SwiftUI
import WidgetKit

private func formatInt(_ value: Int) -> String {
    let formatter = NumberFormatter()
    formatter.numberStyle = .decimal
    formatter.groupingSeparator = ","
    return formatter.string(from: NSNumber(value: value)) ?? "\(value)"
}

private func ratio(_ value: Double, _ goal: Double) -> CGFloat {
    guard goal > 0 else { return 0 }
    return CGFloat(max(0, min(1, value / goal)))
}

// MARK: - Shared scene + widgets

private func leafPaths(
    _ scene: GraphicsContext,
    x: CGFloat,
    y: CGFloat,
    rotation: Double,
    scale: CGFloat,
    fill: Color,
    vein: Color,
    veinOpacity: Double,
    strokeWidth: CGFloat
) {
    var leaf = scene
    leaf.translateBy(x: x, y: y)
    leaf.rotate(by: .degrees(rotation))
    leaf.scaleBy(x: scale, y: scale)

    var body = Path()
    body.move(to: .zero)
    body.addCurve(
        to: CGPoint(x: 158, y: -30),
        control1: CGPoint(x: 42, y: -55),
        control2: CGPoint(x: 108, y: -64)
    )
    body.addCurve(
        to: .zero,
        control1: CGPoint(x: 118, y: 30),
        control2: CGPoint(x: 58, y: 44)
    )
    body.closeSubpath()
    leaf.fill(body, with: .color(fill))

    var veinPath = Path()
    veinPath.move(to: CGPoint(x: 8, y: -2))
    veinPath.addCurve(
        to: CGPoint(x: 150, y: -30),
        control1: CGPoint(x: 50, y: -16),
        control2: CGPoint(x: 98, y: -25)
    )
    leaf.stroke(
        veinPath,
        with: .color(vein.opacity(veinOpacity)),
        style: StrokeStyle(lineWidth: strokeWidth, lineCap: .round)
    )
}

struct SceneView: View {
    let palette: WidgetPalette
    let wide: Bool

    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(palette.ground))

            let sceneScale = max(w / 600, h / 272)
            let k = sceneScale * (wide ? 1 : 1.25)
            let ox = w / 2 - k * 600 / 2
            let oy = h / 2 - k * 272 / 2
            var scene = context
            scene.translateBy(x: ox, y: oy)
            scene.scaleBy(x: k, y: k)

            // Sun
            scene.fill(
                Path(ellipseIn: CGRect(x: 40, y: 34, width: 96, height: 96)),
                with: .color(palette.sceneSun.opacity(palette.isMeadow ? 0.82 : 1))
            )

            // Light leaf (top right)
            leafPaths(
                scene,
                x: 505, y: 60, rotation: 22, scale: 0.46,
                fill: palette.leafLight,
                vein: palette.vein,
                veinOpacity: palette.isMeadow ? 0.55 : 0.75,
                strokeWidth: 6
            )

            // Hills
            var hill2 = Path()
            hill2.move(to: CGPoint(x: 0, y: 184))
            hill2.addCurve(
                to: CGPoint(x: 360, y: 194),
                control1: CGPoint(x: 120, y: 148),
                control2: CGPoint(x: 240, y: 164)
            )
            hill2.addCurve(
                to: CGPoint(x: 600, y: 184),
                control1: CGPoint(x: 452, y: 216),
                control2: CGPoint(x: 536, y: 208)
            )
            hill2.addLine(to: CGPoint(x: 600, y: 272))
            hill2.addLine(to: CGPoint(x: 0, y: 272))
            hill2.closeSubpath()
            scene.fill(hill2, with: .color(palette.hill2))

            var hill3 = Path()
            hill3.move(to: CGPoint(x: 0, y: 228))
            hill3.addCurve(
                to: CGPoint(x: 402, y: 242),
                control1: CGPoint(x: 140, y: 200),
                control2: CGPoint(x: 270, y: 218)
            )
            hill3.addCurve(
                to: CGPoint(x: 600, y: 240),
                control1: CGPoint(x: 490, y: 256),
                control2: CGPoint(x: 552, y: 250)
            )
            hill3.addLine(to: CGPoint(x: 600, y: 272))
            hill3.addLine(to: CGPoint(x: 0, y: 272))
            hill3.closeSubpath()
            scene.fill(hill3, with: .color(palette.hill3))

            // Accent stroke
            var arc = Path()
            arc.move(to: CGPoint(x: 32, y: 246))
            arc.addCurve(
                to: CGPoint(x: 170, y: 230),
                control1: CGPoint(x: 78, y: 220),
                control2: CGPoint(x: 124, y: 216)
            )
            scene.stroke(
                arc,
                with: .color(palette.sceneStroke),
                style: StrokeStyle(lineWidth: 6, lineCap: .round)
            )

            // Deep leaf (bottom right)
            leafPaths(
                scene,
                x: 512, y: 250, rotation: -16, scale: 0.44,
                fill: palette.leafDeep,
                vein: palette.deepVein,
                veinOpacity: palette.isMeadow ? 0.85 : 0.35,
                strokeWidth: 6
            )

            context.stroke(
                Path(roundedRect: CGRect(x: 0.5, y: 0.5, width: max(0, w - 1), height: max(0, h - 1)), cornerRadius: min(20, min(w, h) / 2)),
                with: .color(palette.border),
                lineWidth: 1
            )
        }
    }
}

struct TodaySceneView: View {
    let palette: WidgetPalette
    let wide: Bool

    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(palette.ground))

            let k = max(w / 390, h / 240)
            let ox = wide ? w - 390 * k : 0
            let oy = h - 240 * k
            var scene = context
            scene.translateBy(x: ox, y: oy)
            scene.scaleBy(x: k, y: k)

            // Sun
            scene.fill(
                Path(ellipseIn: CGRect(x: 324, y: -8, width: 80, height: 80)),
                with: .color(palette.sun)
            )

            // Rays
            var rays = Path()
            rays.move(to: CGPoint(x: 318, y: 32))
            rays.addLine(to: CGPoint(x: 306, y: 32))
            rays.move(to: CGPoint(x: 324, y: 55))
            rays.addLine(to: CGPoint(x: 314, y: 61))
            rays.move(to: CGPoint(x: 341, y: 72))
            rays.addLine(to: CGPoint(x: 335, y: 82))
            rays.move(to: CGPoint(x: 364, y: 78))
            rays.addLine(to: CGPoint(x: 364, y: 86))
            scene.stroke(
                rays,
                with: .color(palette.sun),
                style: StrokeStyle(lineWidth: 2, lineCap: .round)
            )

            leafPaths(
                scene,
                x: 315, y: 98, rotation: 18, scale: 0.4,
                fill: palette.leafLight,
                vein: palette.vein,
                veinOpacity: 0.75,
                strokeWidth: 3
            )

            // Berry
            var berry = Path()
            berry.move(to: CGPoint(x: 354, y: 168))
            berry.addCurve(
                to: CGPoint(x: 374, y: 232),
                control1: CGPoint(x: 374, y: 190),
                control2: CGPoint(x: 380, y: 212)
            )
            scene.stroke(
                berry,
                with: .color(palette.accent),
                style: StrokeStyle(lineWidth: 6, lineCap: .round)
            )

            // Hills
            var l1 = Path()
            l1.move(to: CGPoint(x: 0, y: 176))
            l1.addCurve(
                to: CGPoint(x: 248, y: 196),
                control1: CGPoint(x: 86, y: 150),
                control2: CGPoint(x: 168, y: 166)
            )
            l1.addCurve(
                to: CGPoint(x: 390, y: 214),
                control1: CGPoint(x: 310, y: 220),
                control2: CGPoint(x: 356, y: 224)
            )
            l1.addLine(to: CGPoint(x: 390, y: 240))
            l1.addLine(to: CGPoint(x: 0, y: 240))
            l1.closeSubpath()
            scene.fill(l1, with: .color(palette.canvasL1))

            var l2 = Path()
            l2.move(to: CGPoint(x: 0, y: 202))
            l2.addCurve(
                to: CGPoint(x: 268, y: 218),
                control1: CGPoint(x: 96, y: 178),
                control2: CGPoint(x: 184, y: 194)
            )
            l2.addCurve(
                to: CGPoint(x: 390, y: 228),
                control1: CGPoint(x: 322, y: 232),
                control2: CGPoint(x: 362, y: 234)
            )
            l2.addLine(to: CGPoint(x: 390, y: 240))
            l2.addLine(to: CGPoint(x: 0, y: 240))
            l2.closeSubpath()
            scene.fill(l2, with: .color(palette.hill2))

            var l3 = Path()
            l3.move(to: CGPoint(x: 0, y: 224))
            l3.addCurve(
                to: CGPoint(x: 290, y: 232),
                control1: CGPoint(x: 110, y: 206),
                control2: CGPoint(x: 210, y: 216)
            )
            l3.addCurve(
                to: CGPoint(x: 390, y: 236),
                control1: CGPoint(x: 330, y: 238),
                control2: CGPoint(x: 366, y: 238)
            )
            l3.addLine(to: CGPoint(x: 390, y: 240))
            l3.addLine(to: CGPoint(x: 0, y: 240))
            l3.closeSubpath()
            scene.fill(l3, with: .color(palette.hill3))

            context.stroke(
                Path(roundedRect: CGRect(x: 0.5, y: 0.5, width: max(0, w - 1), height: max(0, h - 1)), cornerRadius: min(20, min(w, h) / 2)),
                with: .color(palette.border),
                lineWidth: 1
            )
        }
    }
}

struct MacroBarsView: View {
    let snapshot: WidgetSnapshot
    let palette: WidgetPalette
    let compact: Bool

    private var rows: [(label: String, value: Double, goal: Double, color: Color)] {
        [
            ("Protein", snapshot.protein, snapshot.proteinGoal, palette.protein),
            ("Carbs", snapshot.carbs, snapshot.carbsGoal, palette.carbs),
            ("Fat", snapshot.fat, snapshot.fatGoal, palette.fat),
        ]
    }

    var body: some View {
        HStack(alignment: .top, spacing: compact ? 6 : 12) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                let valueText = "\(Int(row.value.rounded()))"
                let goalText = row.goal > 0 ? "\(Int(row.goal.rounded()))" : "—"
                VStack(alignment: .leading, spacing: compact ? 2 : 3) {
                    Text(row.label)
                        .font(.system(size: compact ? 9 : 12))
                        .foregroundStyle(palette.onCanvasMuted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.55)
                    (Text(valueText).fontWeight(.semibold) + Text("/\(goalText) g").fontWeight(.medium))
                        .font(.system(size: compact ? 8 : 12, design: .monospaced))
                        .foregroundStyle(palette.onCanvas)
                        .lineLimit(1)
                        .minimumScaleFactor(0.55)
                    GeometryReader { geometry in
                        ZStack(alignment: .leading) {
                            Capsule().fill(palette.onCanvas.opacity(0.18))
                            Capsule()
                                .fill(row.color)
                                .frame(width: geometry.size.width * ratio(row.value, row.goal))
                        }
                    }
                    .frame(height: compact ? 3 : 4)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

struct CalorieRingView: View {
    let percent: Int
    let palette: WidgetPalette
    let compact: Bool

    var body: some View {
        let size: CGFloat = compact ? 44 : 84
        let lineWidth: CGFloat = compact ? 4 : 7
        let clamped = CGFloat(max(0, min(100, percent))) / 100
        ZStack {
            Circle()
                .stroke(palette.onCanvas.opacity(0.18), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
            if percent > 0 {
                Circle()
                    .trim(from: 0, to: clamped)
                    .stroke(
                        percent > 100 ? palette.sun : palette.main,
                        style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
                    )
                    .rotationEffect(.degrees(-90))
            }
            Text("\(percent)%")
                .font(.system(size: compact ? 10 : 16, weight: .semibold, design: .monospaced))
                .foregroundStyle(palette.onCanvas)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(width: size, height: size)
    }
}

struct TodayChipView: View {
    let over: Bool
    let palette: WidgetPalette
    let compact: Bool

    var body: some View {
        let color = over ? palette.sun : palette.main
        HStack(spacing: compact ? 3 : 4) {
            Image(systemName: over ? "exclamationmark" : "checkmark")
                .font(.system(size: compact ? 8 : 11, weight: .semibold))
            Text(over ? "Over goal" : "On track")
                .font(.system(size: compact ? 9 : 12, weight: .semibold))
                .lineLimit(1)
        }
        .foregroundStyle(color)
        .padding(.horizontal, compact ? 6 : 8)
        .padding(.vertical, compact ? 2 : 3)
        .background(color.opacity(0.16), in: Capsule())
    }
}

struct WaterPipsView: View {
    let snapshot: WidgetSnapshot
    let palette: WidgetPalette
    let compact: Bool

    var body: some View {
        let goalBottles = max(1, min(12, Int((snapshot.waterGoal / 0.25).rounded())))
        let filled = max(0, Int((snapshot.water / 0.25).rounded()))
        HStack(alignment: .bottom, spacing: compact ? 3 : 4) {
            ForEach(0..<goalBottles, id: \.self) { index in
                        Capsule()
                            .fill(index < filled ? palette.water : palette.onCanvas.opacity(0.22))
                    .frame(width: compact ? 5 : 7, height: compact ? 12 : 16)
            }
        }
    }
}

struct WeekDotsView: View {
    let snapshot: WidgetSnapshot
    let palette: WidgetPalette
    let compact: Bool

    var body: some View {
        let days = snapshot.sevenDays
        HStack(spacing: compact ? 2 : 3) {
            ForEach(Array(days.enumerated()), id: \.offset) { _, day in
                let done = day.status == "done"
                let draft = day.status == "draft"
                let rest = day.status == "rest"
                let missed = day.status == "missed"
                ZStack {
                    if done {
                        Circle().fill(palette.main)
                    } else if rest || day.status == "future" {
                        Circle().stroke(palette.onCanvas.opacity(0.2), lineWidth: 1.5)
                    } else if draft {
                        Circle().stroke(
                            palette.onCanvas,
                            style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [3, 2])
                        )
                    } else {
                        Circle().stroke(
                            palette.onCanvas.opacity(missed ? 0.34 : 0.2),
                            lineWidth: 1.5
                        )
                    }
                    Text(day.letter)
                        .font(.system(size: compact ? 8 : 10, weight: .bold, design: .monospaced))
                        .foregroundStyle(done ? palette.onMain : palette.onCanvas)
                }
                .frame(width: compact ? 14 : 18, height: compact ? 14 : 18)
            }
        }
    }
}

struct PipView: View {
    let streak: Int
    let resting: Bool
    let palette: WidgetPalette

    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            let leaves = max(0, min(7, streak))

            var stem = Path()
            let topY = leaves > 0 ? h * (0.58 - 0.055 * Double(leaves - 1)) : h * 0.44
            stem.move(to: CGPoint(x: w * 0.5, y: h * 0.68))
            stem.addQuadCurve(to: CGPoint(x: w * 0.5, y: topY), control: CGPoint(x: w * 0.46, y: h * 0.48))
            context.stroke(stem, with: .color(palette.toneDark), style: StrokeStyle(lineWidth: 3, lineCap: .round))

            if leaves > 0 {
                for index in 0..<leaves {
                    let y = h * 0.58 - h * 0.055 * Double(index)
                    let direction: CGFloat = index % 2 == 0 ? 1 : -1
                    var leafContext = context
                    leafContext.translateBy(x: w * 0.5, y: y)
                    leafContext.scaleBy(x: direction, y: 1)
                    leafContext.rotate(by: .degrees(-32))
                    leafContext.fill(
                        Path(ellipseIn: CGRect(x: 0, y: -h * 0.035, width: w * 0.3, height: h * 0.07)),
                        with: .color(palette.toneDark)
                    )
                }
            } else {
                var leafContext = context
                leafContext.translateBy(x: w * 0.5, y: h * 0.42)
                leafContext.rotate(by: .degrees(-30))
                leafContext.fill(
                    Path(ellipseIn: CGRect(x: -w * 0.02, y: -h * 0.03, width: w * 0.22, height: h * 0.06)),
                    with: .color(palette.toneDark)
                )
            }

            context.fill(
                Path(roundedRect: CGRect(x: w * 0.2, y: h * 0.66, width: w * 0.6, height: h * 0.06), cornerRadius: 4),
                with: .color(palette.paper)
            )
            var pot = Path()
            pot.move(to: CGPoint(x: w * 0.25, y: h * 0.72))
            pot.addLine(to: CGPoint(x: w * 0.75, y: h * 0.72))
            pot.addLine(to: CGPoint(x: w * 0.68, y: h * 0.93))
            pot.addQuadCurve(to: CGPoint(x: w * 0.32, y: h * 0.93), control: CGPoint(x: w * 0.5, y: h * 0.96))
            pot.closeSubpath()
            context.fill(pot, with: .color(palette.paper))

            if resting {
                let stroke = StrokeStyle(lineWidth: 2, lineCap: .round)
                var leftEye = Path()
                leftEye.addArc(center: CGPoint(x: w * 0.38, y: h * 0.81), radius: w * 0.045, startAngle: .degrees(30), endAngle: .degrees(150), clockwise: false)
                context.stroke(leftEye, with: .color(palette.pipInk), style: stroke)
                var rightEye = Path()
                rightEye.addArc(center: CGPoint(x: w * 0.62, y: h * 0.81), radius: w * 0.045, startAngle: .degrees(30), endAngle: .degrees(150), clockwise: false)
                context.stroke(rightEye, with: .color(palette.pipInk), style: stroke)
                var mouth = Path()
                mouth.move(to: CGPoint(x: w * 0.46, y: h * 0.865))
                mouth.addLine(to: CGPoint(x: w * 0.54, y: h * 0.865))
                context.stroke(mouth, with: .color(palette.pipInk), style: stroke)
            } else {
                let eye = max(1.6, w * 0.024)
                context.fill(
                    Path(ellipseIn: CGRect(x: w * 0.38 - eye, y: h * 0.82 - eye, width: eye * 2, height: eye * 2)),
                    with: .color(palette.pipInk)
                )
                context.fill(
                    Path(ellipseIn: CGRect(x: w * 0.62 - eye, y: h * 0.82 - eye, width: eye * 2, height: eye * 2)),
                    with: .color(palette.pipInk)
                )
                var smile = Path()
                smile.move(to: CGPoint(x: w * 0.42, y: h * 0.84))
                smile.addQuadCurve(to: CGPoint(x: w * 0.58, y: h * 0.84), control: CGPoint(x: w * 0.5, y: h * 0.9))
                context.stroke(smile, with: .color(palette.pipInk), style: StrokeStyle(lineWidth: 2, lineCap: .round))
            }
        }
    }
}

private struct TextBlock: View {
    let label: String
    let value: String
    let subtitle: String
    let palette: WidgetPalette
    let compact: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: compact ? 11 : 12, weight: .semibold))
                .foregroundStyle(palette.onCanvasMuted)
            Text(value)
                .font(.system(size: compact ? 22 : 26, weight: .bold, design: .monospaced))
                .foregroundStyle(palette.onCanvas)
                .lineLimit(1)
                .minimumScaleFactor(0.55)
            Text(subtitle)
                .font(.system(size: compact ? 11 : 12))
                .foregroundStyle(palette.onCanvasMuted)
                .lineLimit(compact ? 1 : 2)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Today

struct TodayWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let compact = family == .systemSmall
        Group {
            if snapshot.placeholder {
                VStack(alignment: .leading, spacing: 2) {
                    Text("—")
                        .font(.system(size: compact ? 20 : 32, weight: .semibold, design: .monospaced))
                        .foregroundStyle(palette.onCanvas)
                    Text("Open Nutrition App to sync")
                        .font(.system(size: compact ? 10 : 12))
                        .foregroundStyle(palette.onCanvasMuted)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                }
                .padding(compact ? 12 : 16)
            } else {
                let percent = snapshot.kcalGoal > 0
                    ? Int((Double(snapshot.kcal) * 100.0 / Double(snapshot.kcalGoal)).rounded())
                    : 0
                let over = percent > 100
                let goalText = snapshot.kcalGoal > 0
                    ? "of " + formatInt(snapshot.kcalGoal) + " kcal goal"
                    : "No daily goal set"
                VStack(alignment: .leading, spacing: compact ? 8 : 10) {
                    HStack(alignment: .center, spacing: compact ? 8 : 12) {
                        CalorieRingView(percent: percent, palette: palette, compact: compact)
                        VStack(alignment: .leading, spacing: compact ? 1 : 3) {
                            HStack(alignment: .firstTextBaseline, spacing: 2) {
                                Text(formatInt(snapshot.kcal))
                                    .font(.system(size: compact ? 20 : 32, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(palette.onCanvas)
                                Text(" kcal")
                                    .font(.system(size: compact ? 10 : 12, weight: .medium))
                                    .foregroundStyle(palette.onCanvasMuted)
                            }
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                            Text(goalText)
                                .font(.system(size: compact ? 10 : 12))
                                .foregroundStyle(palette.onCanvasMuted)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                            if snapshot.kcalGoal > 0 {
                                TodayChipView(over: over, palette: palette, compact: compact)
                            }
                        }
                        Spacer(minLength: 0)
                    }
                    if !compact {
                        Spacer(minLength: 10)
                    }
                    MacroBarsView(snapshot: snapshot, palette: palette, compact: compact)
                }
                .padding(compact ? 12 : 16)
            }
        }
        .frame(
            maxWidth: .infinity,
            maxHeight: .infinity,
            alignment: compact ? .leading : .topLeading
        )
        .containerBackground(for: .widget) { TodaySceneView(palette: palette, wide: !compact) }
    }
}

// MARK: - Water

struct WaterWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = snapshot.placeholder ? "—" : String(format: "%.2f L", snapshot.water)
        let subtitle = snapshot.placeholder ? "Open Nutrition App to sync" : String(format: "of %.2f L goal", snapshot.waterGoal)
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 0) {
                    TextBlock(label: "Water", value: value, subtitle: subtitle, palette: palette, compact: true)
                    Spacer(minLength: 4)
                    WaterPipsView(snapshot: snapshot, palette: palette, compact: true)
                }
                .padding(12)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    TextBlock(label: "Water", value: value, subtitle: subtitle, palette: palette, compact: false)
                    WaterPipsView(snapshot: snapshot, palette: palette, compact: false)
                }
                .padding(16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .systemSmall ? .topLeading : .center)
        .containerBackground(for: .widget) { SceneView(palette: palette, wide: family != .systemSmall) }
    }
}

// MARK: - Streak

struct StreakWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = snapshot.placeholder
            ? "—"
            : "\(snapshot.streak) \(snapshot.streak == 1 ? "day" : "days")"
        let week = "\(snapshot.weekLogged) of \(snapshot.weekGoal) days this week"
        let subtitle = snapshot.placeholder
            ? "Open Nutrition App to sync"
            : (snapshot.resting ? week + " · rest day" : week)
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 0) {
                    TextBlock(label: "Streak", value: value, subtitle: subtitle, palette: palette, compact: true)
                    Spacer(minLength: 2)
                    PipView(streak: snapshot.streak, resting: snapshot.resting, palette: palette)
                        .frame(width: 38, height: 52)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
                .padding(12)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    TextBlock(label: "Streak", value: value, subtitle: subtitle, palette: palette, compact: false)
                    PipView(streak: snapshot.streak, resting: snapshot.resting, palette: palette)
                        .frame(width: 48, height: 66)
                }
                .padding(16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .systemSmall ? .topLeading : .center)
        .containerBackground(for: .widget) { SceneView(palette: palette, wide: family != .systemSmall) }
    }
}

// MARK: - This week

struct WeekWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = snapshot.placeholder ? "—" : "\(snapshot.weekLogged) of \(snapshot.weekGoal)"
        let subtitle = snapshot.placeholder ? "Open Nutrition App to sync" : "days logged this week"
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 0) {
                    TextBlock(label: "This week", value: value, subtitle: subtitle, palette: palette, compact: true)
                    Spacer(minLength: 4)
                    WeekDotsView(snapshot: snapshot, palette: palette, compact: true)
                }
                .padding(12)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    TextBlock(label: "This week", value: value, subtitle: subtitle, palette: palette, compact: false)
                    WeekDotsView(snapshot: snapshot, palette: palette, compact: false)
                }
                .padding(16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .systemSmall ? .topLeading : .center)
        .containerBackground(for: .widget) { SceneView(palette: palette, wide: family != .systemSmall) }
    }
}
