import Foundation
import SwiftUI

struct WidgetDay: Decodable {
    let letter: String
    let status: String
}

/// Same JSON contract the Android widgets consume (lib/widgetSnapshot.ts).
struct WidgetSnapshot: Decodable {
    var version: Int = 1
    var theme: String = "night"
    var updatedAt: Double = 0
    var kcal: Int = 0
    var kcalGoal: Int = 2100
    var protein: Double = 0
    var proteinGoal: Double = 160
    var carbs: Double = 0
    var carbsGoal: Double = 230
    var fat: Double = 0
    var fatGoal: Double = 70
    var water: Double = 0
    var waterGoal: Double = 2
    var streak: Int = 0
    var resting: Bool = false
    var weekLogged: Int = 0
    var weekGoal: Int = 6
    var weekDays: [WidgetDay] = WidgetSnapshot.defaultDays
    var mealsCount: Int = 0

    static let suiteName = "group.dev.kozsombat.nutrition"
    static let storageKey = "snapshot"
    static let defaultLetters = ["M", "T", "W", "T", "F", "S", "S"]
    static let defaultDays: [WidgetDay] = defaultLetters.map { WidgetDay(letter: $0, status: "future") }

    init() {}

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        version = try container.decodeIfPresent(Int.self, forKey: .version) ?? 1
        theme = try container.decodeIfPresent(String.self, forKey: .theme) ?? "night"
        updatedAt = try container.decodeIfPresent(Double.self, forKey: .updatedAt) ?? 0
        kcal = try container.decodeIfPresent(Int.self, forKey: .kcal) ?? 0
        kcalGoal = try container.decodeIfPresent(Int.self, forKey: .kcalGoal) ?? 2100
        protein = try container.decodeIfPresent(Double.self, forKey: .protein) ?? 0
        proteinGoal = try container.decodeIfPresent(Double.self, forKey: .proteinGoal) ?? 160
        carbs = try container.decodeIfPresent(Double.self, forKey: .carbs) ?? 0
        carbsGoal = try container.decodeIfPresent(Double.self, forKey: .carbsGoal) ?? 230
        fat = try container.decodeIfPresent(Double.self, forKey: .fat) ?? 0
        fatGoal = try container.decodeIfPresent(Double.self, forKey: .fatGoal) ?? 70
        water = try container.decodeIfPresent(Double.self, forKey: .water) ?? 0
        waterGoal = try container.decodeIfPresent(Double.self, forKey: .waterGoal) ?? 2
        streak = try container.decodeIfPresent(Int.self, forKey: .streak) ?? 0
        resting = try container.decodeIfPresent(Bool.self, forKey: .resting) ?? false
        weekLogged = try container.decodeIfPresent(Int.self, forKey: .weekLogged) ?? 0
        weekGoal = try container.decodeIfPresent(Int.self, forKey: .weekGoal) ?? 6
        weekDays = try container.decodeIfPresent([WidgetDay].self, forKey: .weekDays) ?? WidgetSnapshot.defaultDays
        mealsCount = try container.decodeIfPresent(Int.self, forKey: .mealsCount) ?? 0
    }

    private enum CodingKeys: String, CodingKey {
        case version, theme, updatedAt, kcal, kcalGoal, protein, proteinGoal, carbs, carbsGoal
        case fat, fatGoal, water, waterGoal, streak, resting, weekLogged, weekGoal, weekDays, mealsCount
    }

    var sevenDays: [WidgetDay] {
        (0..<7).map { index in
            if index < weekDays.count { return weekDays[index] }
            return WidgetDay(letter: WidgetSnapshot.defaultLetters[index], status: "future")
        }
    }

    static func load() -> WidgetSnapshot {
        guard let defaults = UserDefaults(suiteName: suiteName),
              let raw = defaults.string(forKey: storageKey),
              let data = raw.data(using: .utf8),
              let decoded = try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
        else {
            return WidgetSnapshot()
        }
        return decoded
    }
}

struct WidgetPalette {
    let isMeadow: Bool

    init(theme: String) {
        isMeadow = theme == "meadow"
    }

    var text: Color { Color(hex: isMeadow ? "#14251B" : "#F2F7F3") }
    var muted: Color { Color(hex: isMeadow ? "#35503F" : "#B5D0BE") }
    var main: Color { Color(hex: isMeadow ? "#0E6939" : "#46D386") }
    var onMain: Color { Color(hex: isMeadow ? "#FBFAF5" : "#0D0F0E") }
    var accent: Color { Color(hex: isMeadow ? "#C1452F" : "#D35D46") }
    var protein: Color { Color(hex: isMeadow ? "#C1452F" : "#FF9C78") }
    var carbs: Color { Color(hex: isMeadow ? "#A96A12" : "#FFCF5C") }
    var fat: Color { Color(hex: isMeadow ? "#1F6D9E" : "#B9E3FF") }
    var water: Color { Color(hex: isMeadow ? "#1F6D9E" : "#B9E3FF") }
    var ground: Color { Color(hex: isMeadow ? "#F6F4EC" : "#0A2115") }
    var sceneSun: Color { Color(hex: isMeadow ? "#FFCF5C" : "#184A5B") }
    var leafLight: Color { Color(hex: isMeadow ? "#AAE6C1" : "#2E8452") }
    var hill2: Color { Color(hex: isMeadow ? "#AAE6C1" : "#153F2A") }
    var hill3: Color { Color(hex: isMeadow ? "#76D39D" : "#1A4D32") }
    var toneDark: Color { Color(hex: isMeadow ? "#0C4F2D" : "#0C3F23") }
    var paper: Color { Color(hex: isMeadow ? "#FBFAF5" : "#F6F4EC") }
    var pipInk: Color { Color(hex: isMeadow ? "#14251B" : "#10251A") }
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        self.init(
            .sRGB,
            red: Double((value >> 16) & 0xFF) / 255.0,
            green: Double((value >> 8) & 0xFF) / 255.0,
            blue: Double(value & 0xFF) / 255.0,
            opacity: 1.0
        )
    }
}
