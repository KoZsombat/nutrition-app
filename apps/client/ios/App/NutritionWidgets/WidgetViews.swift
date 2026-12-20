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

struct SceneView: View {
    let palette: WidgetPalette

    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(palette.ground))

            let sun = min(w, h) * 0.15
            let sunCentre = CGPoint(x: w * 0.86, y: h * 0.24)
            context.fill(
                Path(ellipseIn: CGRect(x: sunCentre.x - sun, y: sunCentre.y - sun, width: sun * 2, height: sun * 2)),
                with: .color(palette.sceneSun)
            )

            var leaf = context
            leaf.translateBy(x: w * 0.72, y: h * 0.3)
            leaf.rotate(by: .degrees(-24))
            leaf.fill(
                Path(ellipseIn: CGRect(x: -w * 0.11, y: -h * 0.045, width: w * 0.22, height: h * 0.09)),
                with: .color(palette.leafLight)
            )

            var hill2 = Path()
            hill2.move(to: CGPoint(x: 0, y: h * 0.7))
            hill2.addQuadCurve(to: CGPoint(x: w * 0.62, y: h * 0.76), control: CGPoint(x: w * 0.34, y: h * 0.5))
            hill2.addQuadCurve(to: CGPoint(x: w, y: h * 0.72), control: CGPoint(x: w * 0.84, y: h * 0.92))
            hill2.addLine(to: CGPoint(x: w, y: h))
            hill2.addLine(to: CGPoint(x: 0, y: h))
            hill2.closeSubpath()
            context.fill(hill2, with: .color(palette.hill2))

            var hill3 = Path()
            hill3.move(to: CGPoint(x: 0, y: h * 0.84))
            hill3.addQuadCurve(to: CGPoint(x: w * 0.72, y: h * 0.9), control: CGPoint(x: w * 0.4, y: h * 0.74))
            hill3.addQuadCurve(to: CGPoint(x: w, y: h * 0.88), control: CGPoint(x: w * 0.9, y: h * 0.96))
            hill3.addLine(to: CGPoint(x: w, y: h))
            hill3.addLine(to: CGPoint(x: 0, y: h))
            hill3.closeSubpath()
            context.fill(hill3, with: .color(palette.hill3))

            var arc = Path()
            arc.move(to: CGPoint(x: w * 0.05, y: h * 0.9))
            arc.addQuadCurve(to: CGPoint(x: w * 0.31, y: h * 0.86), control: CGPoint(x: w * 0.18, y: h * 0.8))
            context.stroke(
                arc,
                with: .color(palette.accent),
                style: StrokeStyle(lineWidth: max(2, w * 0.014), lineCap: .round)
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
            ("P", snapshot.protein, snapshot.proteinGoal, palette.protein),
            ("C", snapshot.carbs, snapshot.carbsGoal, palette.carbs),
            ("F", snapshot.fat, snapshot.fatGoal, palette.fat),
        ]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: compact ? 4 : 6) {
            ForEach(Array(rows.enumerated()), id: \.offset) { index, _ in
                let row = rows[index]
                HStack(spacing: 4) {
                    Text(row.label)
                        .font(.system(size: compact ? 9 : 10, weight: .medium, design: .monospaced))
                        .foregroundStyle(palette.muted)
                        .frame(width: compact ? 10 : 12, alignment: .leading)
                    GeometryReader { geometry in
                        ZStack(alignment: .leading) {
                            Capsule().fill(palette.text.opacity(0.18))
                            Capsule()
                                .fill(row.color)
                                .frame(width: geometry.size.width * ratio(row.value, row.goal))
                        }
                    }
                    .frame(height: 4)
                }
                .frame(height: compact ? 11 : 13)
            }
        }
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
                    .fill(index < filled ? palette.water : palette.text.opacity(0.22))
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
                    } else if rest {
                        Circle().fill(palette.muted.opacity(0.55))
                    } else {
                        Circle().stroke(
                            draft ? palette.main : palette.text.opacity(missed ? 0.4 : 0.18),
                            lineWidth: draft ? 2 : 1.5
                        )
                    }
                    Text(day.letter)
                        .font(.system(size: compact ? 8 : 10, weight: .bold, design: .monospaced))
                        .foregroundStyle(
                            done ? palette.onMain :
                                (draft ? palette.main :
                                    (missed ? palette.text.opacity(0.7) :
                                        (rest ? palette.text : palette.text.opacity(0.5))))
                        )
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
                .foregroundStyle(palette.muted)
            Text(value)
                .font(.system(size: compact ? 22 : 26, weight: .bold, design: .monospaced))
                .foregroundStyle(palette.text)
                .lineLimit(1)
                .minimumScaleFactor(0.55)
            Text(subtitle)
                .font(.system(size: compact ? 11 : 12))
                .foregroundStyle(palette.muted)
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
        let value = formatInt(snapshot.kcal) + " kcal"
        let subtitle = snapshot.kcalGoal > 0 ? "of " + formatInt(snapshot.kcalGoal) + " kcal goal" : "No daily goal set"
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 0) {
                    TextBlock(label: "Today", value: value, subtitle: subtitle, palette: palette, compact: true)
                    MacroBarsView(snapshot: snapshot, palette: palette, compact: true)
                        .padding(.top, 8)
                    Spacer(minLength: 0)
                }
                .padding(12)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    TextBlock(label: "Today", value: value, subtitle: subtitle, palette: palette, compact: false)
                    MacroBarsView(snapshot: snapshot, palette: palette, compact: false)
                        .frame(maxWidth: .infinity)
                }
                .padding(16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .systemSmall ? .topLeading : .center)
        .containerBackground(for: .widget) { SceneView(palette: palette) }
    }
}

// MARK: - Water

struct WaterWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = String(format: "%.2f L", snapshot.water)
        let subtitle = String(format: "of %.2f L goal", snapshot.waterGoal)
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
        .containerBackground(for: .widget) { SceneView(palette: palette) }
    }
}

// MARK: - Streak

struct StreakWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = "\(snapshot.streak) \(snapshot.streak == 1 ? "day" : "days")"
        let week = "\(snapshot.weekLogged) of \(snapshot.weekGoal) days this week"
        let subtitle = snapshot.resting ? week + " · rest day" : week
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
        .containerBackground(for: .widget) { SceneView(palette: palette) }
    }
}

// MARK: - This week

struct WeekWidgetView: View {
    let snapshot: WidgetSnapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let palette = WidgetPalette(theme: snapshot.theme)
        let value = "\(snapshot.weekLogged) of \(snapshot.weekGoal)"
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 0) {
                    TextBlock(label: "This week", value: value, subtitle: "days logged this week", palette: palette, compact: true)
                    Spacer(minLength: 4)
                    WeekDotsView(snapshot: snapshot, palette: palette, compact: true)
                }
                .padding(12)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    TextBlock(label: "This week", value: value, subtitle: "days logged this week", palette: palette, compact: false)
                    WeekDotsView(snapshot: snapshot, palette: palette, compact: false)
                }
                .padding(16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .systemSmall ? .topLeading : .center)
        .containerBackground(for: .widget) { SceneView(palette: palette) }
    }
}
