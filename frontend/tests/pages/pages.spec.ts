/**
 * pages.spec.ts: what a visitor does, in a real browser: read the city's state, star
 * and find junctions, read a forecast, plan a trip, and see an honest message when the
 * server is down.
 */

import { expect, test, type Page } from "@playwright/test"
import { fakeApi, NOTE, NOW } from "./fake-api"

const PAGES = ["/", "/plan", "/model", "/hotspots/paldi-cross-roads", "/privacy", "/terms"]
const PHONE = { width: 375, height: 740 }

/** Collects what must never happen on a page: errors, including what the security headers block. */
function watchForProblems(page: Page): string[] {
  const problems: string[] = []
  page.on("pageerror", (error) => problems.push(`error: ${error.message}`))
  page.on("console", (message) => {
    // the map pictures are refused on purpose (no internet in tests)
    if (message.type() === "error" && !message.text().includes("net::ERR_FAILED")) problems.push(`console: ${message.text()}`)
  })
  return problems
}

const starred = (page: Page) => page.getByRole("region", { name: "Your junctions right now" })

for (const path of PAGES) {
  test(`${path} has a heading, no errors, and fits a phone`, async ({ page }) => {
    await fakeApi(page)
    const problems = watchForProblems(page)
    await page.setViewportSize(PHONE)
    await page.goto(path)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0)
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(width).toBeLessThanOrEqual(PHONE.width)
    expect(problems).toEqual([])
  })
}

test("home says how the city is moving, and when that was read", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ahmedabad is")
  await expect(page.getByRole("banner")).toContainText("2:38 pm reading")
  await expect(starred(page)).toHaveCount(0) // nothing starred yet
})

test("the home picture follows the time of day in Ahmedabad", async ({ page }) => {
  await fakeApi(page)
  const hours = { "06:30": "dawn", "07:30": "morning", "12:00": "afternoon", "17:15": "evening", "19:00": "night", "02:00": "night" }
  for (const [time, picture] of Object.entries(hours)) {
    await page.clock.setFixedTime(new Date(`2026-12-23T${time}:00+05:30`))
    await page.goto("/")
    await expect(page.locator(".scene").first()).toHaveAttribute("data-phase", picture)
  }
})

test("a screen reader hears each map dot's junction, level and figure", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/")
  await expect(page.getByRole("button", { name: "Paldi Cross Roads: Slow, 52%" })).toBeAttached()
})

test("a starred junction comes first on the home page, and stays after a reload", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/")
  await page.getByRole("button", { name: "Star Paldi Cross Roads" }).first().click()
  await page.reload()
  await expect(starred(page)).toContainText("Paldi Cross Roads")
  await expect(starred(page)).toContainText("52%")
  const cards = await starred(page).boundingBox()
  const headline = await page.getByRole("heading", { level: 1 }).boundingBox()
  expect(cards!.y).toBeLessThan(headline!.y)

  await starred(page).getByRole("button", { name: "Star Paldi Cross Roads" }).click()
  await expect(starred(page)).toHaveCount(0)
})

test("a long list of starred junctions starts short", async ({ page }) => {
  await fakeApi(page)
  await page.addInitScript(() => {
    const ids = ["iskcon", "paldi", "shivranjani", "thaltej", "narol"].map((name) => `${name}-cross-roads`)
    localStorage.setItem("trafficflow.starred", JSON.stringify([...ids, "income-tax-circle", "airport-circle"]))
  })
  await page.goto("/")
  await expect(starred(page).getByRole("listitem")).toHaveCount(6)
  await starred(page).getByRole("button", { name: "Show all 7" }).click()
  await expect(starred(page).getByRole("listitem")).toHaveCount(7)
})

test("a junction page shows the forecast, its note and another day", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/hotspots/paldi-cross-roads")
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Paldi")
  await expect(page.getByText(NOTE)).toBeVisible()
  await expect(page.getByText(/Busiest 6–8/).first()).toBeVisible()
  const tomorrow = page.waitForRequest((request) => request.url().includes("date=2026-12-24"))
  await page.getByRole("radio", { name: /Tomorrow|Thu/ }).first().click()
  await tomorrow
  await expect(page.getByText(NOTE)).toBeVisible()
})

test("a junction has its Gujarati name, and typing it finds the junction", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/hotspots/paldi-cross-roads")
  await expect(page.getByText("પાલડી ચાર રસ્તા")).toBeVisible()

  await page.goto("/plan")
  await page.getByPlaceholder("Search a junction or area").fill("નારોલ ચોકડી")
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("list", { name: "Your route, in order" })).toContainText("Narol Cross Roads")
})

test("the junction map dims everything outside the 250 m circle", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/hotspots/paldi-cross-roads")
  const map = page.getByRole("region", { name: /250 metre area/ })
  await expect(map.locator("path.tf-mask")).toHaveCSS("fill", "rgb(247, 247, 248)")
  await expect(map.locator("path.tf-radius")).toHaveCSS("stroke", "rgb(31, 74, 201)")
})

test("an unknown junction says so instead of showing an empty page", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/hotspots/no-such-junction")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Junction not found")
  await expect(page.getByRole("main")).toContainText(/not found|unknown|doesn't exist|couldn't find/i)
})

test("a shared plan opens with its answer, without junctions that don't exist", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/plan?junctions=paldi-cross-roads,no-such-place,airport-circle&date=2026-12-24&from=17:00&to=20:00")
  const route = page.getByRole("list", { name: "Your route, in order" })
  await expect(route.getByRole("listitem")).toHaveCount(2)
  await expect(page.getByRole("heading", { name: "Leave at 5 pm" })).toBeVisible()
  await expect(page.getByRole("main")).toContainText("Avoid 7:30 pm")
  // two junctions make a trip, with its time and distance; one doesn't
  await expect(page.getByRole("main")).toContainText(/your route should take about \d+\s?min|quickest: about \d+\s?min/)
  await expect(page.getByRole("table")).toContainText("From Paldi Cross Roads to Airport Circle, 5.1")

  await route.getByRole("button", { name: "Remove Paldi Cross Roads" }).click()
  await expect(route.getByRole("listitem")).toHaveCount(1)
  await expect(page.getByRole("table")).toContainText("Speed at this junction")
})

test("a shared plan keeps its day after a reload, and says so when that day is over", async ({ page }) => {
  await fakeApi(page)
  const link = (date: string) => `/plan?junctions=paldi-cross-roads&date=${date}&from=17:00&to=20:00`
  await page.goto(link("2026-12-24"))
  await expect(page.getByRole("heading", { name: "Leave at 5 pm" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("radio", { name: "Tomorrow" })).toBeChecked()
  await expect(page.getByRole("heading", { name: "Leave at 5 pm" })).toBeVisible()
  // the visitor's own change makes it their plan, so the link leaves the address
  await page.getByRole("radio", { name: "Today" }).click()
  await expect(page).toHaveURL(/\/plan$/)

  await page.goto(link("2026-12-20"))
  await expect(page.getByRole("main")).toContainText("The plan you were sent is for Sunday, 20 December, which can't be forecast now")
  await expect(page.getByRole("radio", { name: "Today" })).toBeChecked()
})

test("on a phone, the planner's one-click start brings the answer into view", async ({ page }) => {
  await fakeApi(page)
  await page.setViewportSize(PHONE)
  await page.goto("/plan")
  await page.getByRole("button", { name: /^Try / }).click()
  await expect(page.getByRole("heading", { name: /^Leave at/ })).toBeInViewport()
})

test("a link to a part of a page lands there, also when the data comes later", async ({ page }) => {
  const server = await fakeApi(page)
  server.delayMs = 500
  for (const link of ["/#live-map", "/#questions", "/model#check", "/model#sources"]) {
    await page.goto("about:blank") // else the next link of the same page would not load it again
    await page.goto(link)
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0)
    const part = page.locator(link.slice(link.indexOf("#")))
    await expect.poll(async () => Math.round((await part.boundingBox())?.y ?? -1), { message: link }).toBeGreaterThanOrEqual(56) // under the top bar
    expect((await part.boundingBox())?.y, link).toBeLessThan(110)
  }
})

test("how it works shows the rush hours' accuracy, not only the flattering one", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/model")
  const panel = page.locator("section", { has: page.getByRole("heading", { name: /Were we right/ }) }).last()
  await expect(panel).toContainText("Level right, rush hours")
  await expect(panel).toContainText("72%")
  await expect(panel).toContainText("85%")
})

test("how it works says it plainly when no trained model beat the average", async ({ page }) => {
  const server = await fakeApi(page)
  server.isTrained = true
  await page.goto("/model")
  const forecasts = page.locator("#forecasts")
  await expect(forecasts).toContainText("In use: Baseline (historical average)")
  await expect(forecasts).toContainText("No machine learning model beat the plain average by enough")
  await expect(forecasts).toContainText("Compared on the readings of 13 Dec 2026 to 22 Dec 2026, 9 of them full days")
  await expect(forecasts.getByRole("listitem")).toHaveText([/^Time of day/]) // no bar for rain, which it doesn't use
  await expect(forecasts.getByRole("row", { name: /Gradient Boosting/ })).toContainText("3 of 5")
  await expect(forecasts.getByRole("row", { name: /Jammed/ })).toContainText("0%")
})

test("when the server is down the page says so, and recovers on retry", async ({ page }) => {
  const server = await fakeApi(page)
  server.isDown = true
  await page.goto("/")
  await expect(page.getByRole("alert").getByText("The TrafficFlow server isn't responding")).toBeVisible()
  await expect(page.getByRole("banner")).toContainText("Offline")
  server.isDown = false
  await page.getByRole("button", { name: /retry|try again/i }).click()
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ahmedabad is")
})

test("after a long outage the page comes back by itself within a minute", async ({ page }) => {
  await page.clock.install({ time: NOW })
  const server = await fakeApi(page)
  server.isDown = true
  await page.goto("/")
  await expect(page.getByRole("main").getByRole("alert")).toContainText("retries on its own every minute")
  for (let minute = 0; minute < 10; minute++) await page.clock.runFor(60_000)
  server.isDown = false
  await page.clock.runFor(61_000)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ahmedabad is")
  await expect(page.getByRole("banner")).toContainText("2:38 pm reading")
})

test("the phone menu opens and leads to the planner", async ({ page }) => {
  await fakeApi(page)
  await page.setViewportSize(PHONE)
  await page.goto("/")
  await page.getByRole("button", { name: "Open menu" }).click()
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Plan" }).click()
  await expect(page).toHaveURL(/\/plan$/)
})

test("the line under the top bar shows only once the page is scrolled", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/model")
  const bar = page.getByRole("banner")
  await expect(bar).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await page.mouse.wheel(0, 400)
  await expect(bar).toHaveCSS("border-bottom-color", "rgba(23, 23, 26, 0.08)")
  await page.mouse.wheel(0, -4000)
  await expect(bar).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
})

test("the footer credits the data and its links reach their parts", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/model")
  const footer = page.getByRole("contentinfo")
  for (const credit of ["© TomTom", "Open-Meteo.com", "CC BY 4.0", "© OpenStreetMap contributors"]) await expect(footer).toContainText(credit)
  await footer.getByRole("link", { name: "What the levels mean" }).click()
  await expect(page.locator("#levels")).toBeInViewport()
  await footer.getByRole("link", { name: "Were we right?" }).click()
  await expect(page.locator("#check")).toBeInViewport()
})

test("the footer leads to privacy and terms, and all three show the email address", async ({ page }) => {
  await fakeApi(page)
  await page.goto("/plan")
  const footer = page.getByRole("contentinfo")
  await expect(footer.getByRole("link", { name: "trafficflow@darbar.me" })).toHaveAttribute("href", "mailto:trafficflow@darbar.me")
  for (const name of ["Privacy", "Terms"]) {
    await footer.getByRole("link", { name, exact: true }).click()
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
    await expect(page.locator("main").getByRole("link", { name: "trafficflow@darbar.me" }).first()).toHaveAttribute("href", "mailto:trafficflow@darbar.me")
  }
})

test("every page carries the security headers, and old links still work", async ({ page, request }) => {
  await fakeApi(page)
  const headers = (await request.get("/")).headers()
  expect(headers["content-security-policy"]).toContain("default-src 'self'")
  expect(headers["x-content-type-options"]).toBe("nosniff")
  await page.goto("/about")
  await expect(page).toHaveURL(/\/model$/)
})
