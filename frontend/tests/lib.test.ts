import assert from "node:assert/strict"
import test from "node:test"
import { addDays, dayChipLabel, nextSlotTime } from "../lib/dates.ts"
import { clock, clockRange, escapeHtml, formatPercent } from "../lib/format.ts"
import { levelMaxRatio, levelOf, routeNow } from "../lib/levels.ts"
import { areaCentres, junctionsOnTheWay } from "../lib/route-guess.ts"
import { matchesSearch } from "../lib/search.ts"
import { describeWeather } from "../lib/weather.ts"

test("levels match backend thresholds exactly", () => {
  assert.equal(levelOf(1.0), "low")
  assert.equal(levelOf(0.8), "low")
  assert.equal(levelOf(0.7999), "normal")
  assert.equal(levelOf(0.6), "normal")
  assert.equal(levelOf(0.5999), "high")
  assert.equal(levelOf(0.4), "high")
  assert.equal(levelOf(0.3999), "heavy")
  assert.equal(levelOf(0), "heavy")
  assert.equal(levelMaxRatio("low"), 1)
  assert.equal(levelMaxRatio("heavy"), 0.4)
})

test("a route's time matches the backend: a leg is as slow as its two ends", () => {
  assert.deepEqual(routeNow([1, 0.5], [0, 10]), { minutes: [0, 15], ratio: 10 / 15 })
  assert.deepEqual(routeNow([1, 1, 1], [0, 10, 15]), { minutes: [0, 10, 15], ratio: 1 })
  assert.deepEqual(routeNow([0.7], [0]), { minutes: [0], ratio: 0.7 }) // one junction: no trip
  assert.ok(routeNow([0.95, 0.2, 0.95], [0, 10, 20]).ratio < 0.4) // a jam can't hide
  assert.ok(Number.isFinite(routeNow([0, 0], [0, 10]).minutes[1]))
})

test("format helpers keep 12-hour clock and floor percentages", () => {
  assert.equal(clock("00:00"), "12\u00a0am")
  assert.equal(clock("18:00"), "6\u00a0pm")
  assert.equal(clock("18:30"), "6:30\u00a0pm")
  assert.equal(clock("24:00"), "midnight")
  assert.equal(clockRange("07:00", "11:00"), "7–11\u00a0am")
  assert.equal(clockRange("22:00", "24:00"), "10\u00a0pm–midnight")
  // Floors so 59.8% never renders as "60%" beside Moderate/Slow boundary
  assert.equal(formatPercent(0.598), "59%")
  assert.equal(formatPercent(0.57), "57%")
})

test("text put into a map marker's HTML can't add its own tags", () => {
  assert.equal(escapeHtml('<img src="x"> & co'), "&lt;img src=&quot;x&quot;&gt; &amp; co")
  assert.equal(escapeHtml("Paldi Cross Roads"), "Paldi Cross Roads")
})

test("IST date helpers round up to half-hour slots and add days safely", () => {
  assert.equal(nextSlotTime("18:00"), "18:00")
  assert.equal(nextSlotTime("18:01"), "18:30")
  assert.equal(nextSlotTime("23:45"), "24:00")
  assert.equal(addDays("2026-12-31", 1), "2027-01-01")
  assert.equal(dayChipLabel("2026-12-21", "2026-12-21"), "Today")
  assert.equal(dayChipLabel("2026-12-22", "2026-12-21"), "Tomorrow")
})

test("search matches Ahmedabad phrasing and ignores junction filler words", () => {
  const j = { name: "Prahlad Nagar Cross Roads", name_gu: "પ્રહલાદનગર ચાર રસ્તા", area: "Prahlad Nagar" }
  assert.equal(matchesSearch(j, "prahladnagar"), true)
  assert.equal(matchesSearch(j, "prahlad char rasta"), true)
  assert.equal(matchesSearch(j, "paldi"), false)
  // only junction words: "char rasta" means every cross roads, but no circle
  assert.equal(matchesSearch(j, "char rasta"), true)
  assert.equal(matchesSearch(j, "circle"), false)
  assert.equal(matchesSearch(j, ""), true)
})

test("search finds the usual other spellings", () => {
  const akhbarnagar = { name: "Akhbarnagar Circle", name_gu: "અખબારનગર સર્કલ", area: "132 Ft Ring Rd" }
  assert.equal(matchesSearch(akhbarnagar, "ring road"), true)
  assert.equal(matchesSearch(akhbarnagar, "ring rd"), true)
  const iskcon = { name: "ISKCON Cross Roads", name_gu: "ઇસ્કોન ચાર રસ્તા", area: "SG Highway" }
  assert.equal(matchesSearch(iskcon, "iscon"), true)
  assert.equal(matchesSearch(iskcon, "iskcon"), true)
  assert.equal(matchesSearch(iskcon, "ring road"), false)
})

test("search finds junctions typed in Gujarati letters", () => {
  const j = { name: "Maninagar Cross Roads", name_gu: "મણીનગર ચાર રસ્તા", area: "Maninagar" }
  assert.equal(matchesSearch(j, "મણિનગર"), true)
  assert.equal(matchesSearch(j, "મણીનગર"), true) // the other common spelling
  assert.equal(matchesSearch(j, "મણિનગર ચોકડી"), true)
  assert.equal(matchesSearch(j, "ચાર રસ્તા"), true) // only the junction word: every junction with it
  assert.equal(matchesSearch(j, "પાલડી"), false)
  const station = { name: "Kalupur Railway Station", name_gu: "કાલુપુર રેલ્વે સ્ટેશન", area: "Old city" }
  assert.equal(matchesSearch(station, "કાલુપુર રેલવે"), true)
  assert.equal(matchesSearch(station, "ચોકડી"), false)
  const iskcon = { name: "ISKCON Cross Roads", name_gu: "ઇસ્કોન ચાર રસ્તા", area: "SG Highway" }
  assert.equal(matchesSearch(iskcon, "ઈસ્કોન"), true)
  // the vowel signs count: without them this would be the same letters
  assert.equal(matchesSearch(j, "મણનગર"), false)
})

test("route-guess picks up to max junctions in travel order", () => {
  const junctions = [
    { id: "start", area: "West", lat: 23.02, lon: 72.5 },
    { id: "mid1", area: "Mid", lat: 23.02, lon: 72.52 },
    { id: "mid2", area: "Mid", lat: 23.02, lon: 72.54 },
    { id: "end", area: "East", lat: 23.02, lon: 72.56 },
    { id: "far-north", area: "North", lat: 23.1, lon: 72.53 },
  ]
  const centres = areaCentres(junctions)
  const picked = junctionsOnTheWay(junctions, centres.get("West")!, centres.get("East")!, 3)
  assert.deepEqual(picked, ["start", "mid2", "end"])
})

test("weather descriptions handle WMO codes and invalid/negative values", () => {
  assert.equal(describeWeather(0), "Clear sky")
  assert.equal(describeWeather(2), "Partly cloudy")
  assert.equal(describeWeather(3), "Overcast")
  assert.equal(describeWeather(61), "Rain")
  assert.equal(describeWeather(95), "Thunderstorm")
  assert.equal(describeWeather(-1), "Unknown weather")
  assert.equal(describeWeather(999), "Unknown weather")
})
