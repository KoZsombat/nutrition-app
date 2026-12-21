import SwiftUI
import WidgetKit

struct NutritionEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}

struct NutritionProvider: TimelineProvider {
    private let refreshInterval: TimeInterval = 30 * 60

    func placeholder(in context: Context) -> NutritionEntry {
        NutritionEntry(date: Date(), snapshot: WidgetSnapshot())
    }

    func getSnapshot(in context: Context, completion: @escaping (NutritionEntry) -> Void) {
        completion(NutritionEntry(date: Date(), snapshot: WidgetSnapshot.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NutritionEntry>) -> Void) {
        let entry = NutritionEntry(date: Date(), snapshot: WidgetSnapshot.load())
        let next = Date().addingTimeInterval(refreshInterval)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TodayWidget", provider: NutritionProvider()) { entry in
            TodayWidgetView(snapshot: entry.snapshot)
        }
        .configurationDisplayName("Today")
        .description("Today's calories and macros.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct WaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WaterWidget", provider: NutritionProvider()) { entry in
            WaterWidgetView(snapshot: entry.snapshot)
        }
        .configurationDisplayName("Water")
        .description("Today's water intake and goal.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct StreakWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StreakWidget", provider: NutritionProvider()) { entry in
            StreakWidgetView(snapshot: entry.snapshot)
        }
        .configurationDisplayName("Streak")
        .description("Your Pip streak and weekly goal.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct WeekWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WeekWidget", provider: NutritionProvider()) { entry in
            WeekWidgetView(snapshot: entry.snapshot)
        }
        .configurationDisplayName("This week")
        .description("Days logged this week.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}
