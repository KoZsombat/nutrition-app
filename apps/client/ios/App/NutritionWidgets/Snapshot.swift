import Foundation
import SwiftUI
import UIKit
import os

struct WidgetDay: Decodable {
    let key: String?
    let letter: String
    let status: String

    init(key: String? = nil, letter: String, status: String) {
        self.key = key
        self.letter = letter
        self.status = status
    }
}

/// Same JSON contract the Android widgets consume (lib/widgetSnapshot.ts).
struct WidgetSnapshot: Decodable {
    var version: Int = 1
    var theme: String = "night"
    var updatedAt: Double = 0
    var kcal: Int = 0
    var kcalGoal: Int = 2000
    var protein: Double = 0
    var proteinGoal: Double = 100
    var carbs: Double = 0
    var carbsGoal: Double = 300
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
    var dayKey: String = ""
    var restDays: [String] = []
    var savedDays: [String] = []
    var placeholder: Bool = false

    private static let logger = Logger(subsystem: "dev.kozsombat.nutrition", category: "widgets")
    static let suiteName = "group.dev.kozsombat.nutrition"
    static let storageKey = "snapshot"
    static let themeKey = "theme"
    static let THEME_NIGHT = "night"
    static let THEME_MEADOW = "meadow"
    static let defaultLetters = ["M", "T", "W", "T", "F", "S", "S"]
    static let defaultDays: [WidgetDay] = defaultLetters.map { WidgetDay(letter: $0, status: "future") }

    private static var calendar: Calendar {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = .current
        return cal
    }

    init() {
        placeholder = true
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        version = try container.decodeIfPresent(Int.self, forKey: .version) ?? 1
        theme = try container.decodeIfPresent(String.self, forKey: .theme) ?? "night"
        updatedAt = try container.decodeIfPresent(Double.self, forKey: .updatedAt) ?? 0
        kcal = try container.decodeIfPresent(Int.self, forKey: .kcal) ?? 0
        kcalGoal = try container.decodeIfPresent(Int.self, forKey: .kcalGoal) ?? 2000
        protein = try container.decodeIfPresent(Double.self, forKey: .protein) ?? 0
        proteinGoal = try container.decodeIfPresent(Double.self, forKey: .proteinGoal) ?? 100
        carbs = try container.decodeIfPresent(Double.self, forKey: .carbs) ?? 0
        carbsGoal = try container.decodeIfPresent(Double.self, forKey: .carbsGoal) ?? 300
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
        dayKey = try container.decodeIfPresent(String.self, forKey: .dayKey) ?? ""
        restDays = try container.decodeIfPresent([String].self, forKey: .restDays) ?? []
        savedDays = try container.decodeIfPresent([String].self, forKey: .savedDays) ?? []
    }

    private enum CodingKeys: String, CodingKey {
        case version, theme, updatedAt, kcal, kcalGoal, protein, proteinGoal, carbs, carbsGoal
        case fat, fatGoal, water, waterGoal, streak, resting, weekLogged, weekGoal, weekDays, mealsCount
        case dayKey, restDays, savedDays
    }

    var sevenDays: [WidgetDay] {
        (0..<7).map { index in
            if index < weekDays.count { return weekDays[index] }
            return WidgetDay(letter: WidgetSnapshot.defaultLetters[index], status: "future")
        }
    }

    /// Keeps the stored snapshot when pushed today (or legacy without dayKey);
    /// otherwise resets Today/Water and recomputes week, rest and streak from
    /// the stored day keys, matching the web streakWithRest/weekProgress rules.
    func resolved(for now: Date = Date()) -> WidgetSnapshot {
        let today = WidgetSnapshot.formatDay(now)
        if dayKey.isEmpty || dayKey == today { return self }

        let saved = Set(savedDays)
        let rest = Set(restDays)
        let keys = WidgetSnapshot.weekKeys(for: now)
        let statuses: [String] = keys.map { key in
            if saved.contains(key) { return "done" }
            if rest.contains(key) { return "rest" }
            if key == today { return "draft" }
            if key > today { return "future" }
            return "missed"
        }

        var copy = self
        copy.dayKey = today
        copy.kcal = 0
        copy.protein = 0
        copy.carbs = 0
        copy.fat = 0
        copy.water = 0
        copy.mealsCount = 0
        copy.resting = rest.contains(today)
        copy.weekDays = keys.enumerated().map { index, key in
            WidgetDay(
                key: key,
                letter: String(WidgetSnapshot.defaultLetters[index]),
                status: statuses[index]
            )
        }
        copy.weekLogged = statuses.filter { $0 == "done" }.count
        copy.streak = WidgetSnapshot.streakWithRest(savedDays: savedDays, restDays: restDays, today: today)
        return copy
    }

    private static func formatDay(_ date: Date) -> String {
        let comps = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", comps.year ?? 0, comps.month ?? 0, comps.day ?? 0)
    }

    private static func weekKeys(for now: Date) -> [String] {
        let cal = calendar
        let start = cal.startOfDay(for: now)
        let weekday = cal.component(.weekday, from: start)
        let offset = weekday == 1 ? 6 : weekday - 1
        let monday = cal.date(byAdding: .day, value: -offset, to: start) ?? start
        return (0..<7).map { index in
            formatDay(cal.date(byAdding: .day, value: index, to: monday) ?? monday)
        }
    }

    private static func parseDay(_ key: String) -> Date? {
        let parts = key.split(separator: "-")
        guard parts.count == 3,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2])
        else { return nil }
        var comps = DateComponents()
        comps.year = year
        comps.month = month
        comps.day = day
        comps.hour = 12
        return calendar.date(from: comps)
    }

    private static func addDays(_ key: String, _ delta: Int) -> String? {
        guard let date = parseDay(key),
              let next = calendar.date(byAdding: .day, value: delta, to: date)
        else { return nil }
        return formatDay(next)
    }

    private static func streakWithRest(savedDays: [String], restDays: [String], today: String) -> Int {
        let saved = Set(savedDays)
        let rest = Set(restDays)
        func member(_ key: String) -> Bool { saved.contains(key) || rest.contains(key) }

        let yesterday = addDays(today, -1) ?? ""
        var cursor: String
        if member(today) {
            cursor = today
        } else if member(yesterday) {
            cursor = yesterday
        } else {
            return 0
        }

        var count = 0
        var guardCount = 0
        while member(cursor) && guardCount < 100000 {
            if saved.contains(cursor) { count += 1 }
            guard let previous = addDays(cursor, -1) else { break }
            cursor = previous
            guardCount += 1
        }
        return count
    }

    private static func normalizedTheme(_ theme: String?) -> String? {
        guard let theme = theme, theme == THEME_NIGHT || theme == THEME_MEADOW else { return nil }
        return theme
    }

    private static func systemTheme() -> String {
        UITraitCollection.current.userInterfaceStyle == .dark ? THEME_NIGHT : THEME_MEADOW
    }

    static func load() -> WidgetSnapshot {
        guard let defaults = UserDefaults(suiteName: suiteName) else {
            return WidgetSnapshot()
        }
        let storedTheme = normalizedTheme(defaults.string(forKey: themeKey))
        guard let raw = defaults.string(forKey: storageKey) else {
            var empty = WidgetSnapshot()
            empty.theme = storedTheme ?? systemTheme()
            return empty
        }
        guard let data = raw.data(using: .utf8) else {
            logger.error("Widget snapshot is not valid UTF-8; using defaults")
            var fallback = WidgetSnapshot()
            fallback.theme = storedTheme ?? systemTheme()
            return fallback
        }
        do {
            var snapshot = try JSONDecoder().decode(WidgetSnapshot.self, from: data).resolved()
            if let storedTheme = storedTheme {
                snapshot.theme = storedTheme
            }
            return snapshot
        } catch {
            logger.error("Widget snapshot failed to decode: \(String(describing: error), privacy: .public)")
            var fallback = WidgetSnapshot()
            fallback.theme = storedTheme ?? systemTheme()
            return fallback
        }
    }
}

struct WidgetPalette {
    let isMeadow: Bool

    init(theme: String) {
        isMeadow = theme == "meadow"
    }

    var text: Color { Color(hex: isMeadow ? "#14251B" : "#EFF0F0") }
    var muted: Color { Color(hex: isMeadow ? "#466251" : "#A4ADA8") }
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
    var onCanvas: Color { Color(hex: isMeadow ? "#14251B" : "#F2F7F3") }
    var onCanvasMuted: Color { Color(hex: isMeadow ? "#35503F" : "#B5D0BE") }
    var sun: Color { Color(hex: isMeadow ? "#A96A12" : "#F0B44C") }
    var border: Color { Color(hex: isMeadow ? "#D6D2C4" : "#282C2A") }
    var canvasL1: Color { Color(hex: isMeadow ? "#D4F3DF" : "#113524") }
    var leafDeep: Color { Color(hex: isMeadow ? "#43BD78" : "#0D2E1B") }
    var vein: Color { Color(hex: isMeadow ? "#0C4F2D" : "#F6F4EC") }
    var sceneStroke: Color { Color(hex: isMeadow ? "#FFCF5C" : "#D35D46") }
    var deepVein: Color { Color(hex: isMeadow ? "#FBFAF5" : "#F6F4EC") }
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
