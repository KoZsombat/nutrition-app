import SwiftUI
import WidgetKit

@main
struct NutritionWidgetsBundle: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        WaterWidget()
        StreakWidget()
        WeekWidget()
    }
}
