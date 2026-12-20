# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Primary: daily commuters in Ahmedabad (office on SG Highway, college in Navrangpura and similar), usually on a phone, glancing to answer "is my junction jammed right now, and how bad is it?". Secondary: weekend or occasional travellers checking one junction's usual pattern, and project evaluators who want to see that the data and ML are real (served mainly by /about and /model).

## Product Purpose
TrafficFlow shows live congestion at 40 key Ahmedabad junctions from real TomTom traffic-tile readings saved every 30 minutes, each junction's history and typical week, and (from Phase 6) forecasts and a best-time-to-travel planner. Success: a commuter understands the state of their junctions within seconds, and every number on screen is real and honestly labelled.

## Positioning
Honest, explainable junction-level traffic: its own collected readings, visible freshness ("updated 7 min ago", "data delayed"), and no invented numbers. Navigation apps answer "now"; TrafficFlow shows the pattern and, later, a tracked forecast.

## Operating Context
Readings arrive every 30 minutes (GitHub Actions collector); the site refreshes every minute. Free hosting can sleep, so loading, stale, error and empty states are first-class. Times are always IST.

## Capabilities and Constraints
- Pages: Live (/), Junction (/hotspots/[id]), Plan and How it works (later phases), About.
- Congestion levels: low (≥80% of free-flow), normal (≥60%), high (≥40%), heavy (<40%); always shown with words, never colour alone. Single source: frontend/lib/levels.ts.
- Required attributions: TomTom, Open-Meteo (CC BY 4.0), OpenStreetMap (ODbL). Disclaimer: forecasts are estimates; don't use while driving.
- Stack: Next.js 16, Tailwind 4, SWR, Leaflet, Recharts.

## Brand Commitments
- Name: TrafficFlow. Identity: "signal lights": the three signal colours are the congestion levels; traffic-light logo mark.
- Light theme is the default; dark theme is its twin. Layout: headline beside a live city card, road-sign blue for actions, signal colours only for congestion.
- Nothing from v1 may appear (look, logo, Bebas Neue, team names or credits), even where older specs say so.

## Evidence on Hand
Live API data from MongoDB Atlas (40 junctions measured with traffic tiles since 13 Dec 2026). No testimonials, usage numbers or accuracy figures exist yet; do not invent them.

## Product Principles
1. Every number is real and its age is visible.
2. Level is always said in words as well as colour.
3. A phone glance answers "how bad is it now" first; depth (history, pattern) follows.
4. Be honest about what isn't known yet (forecasts, stale data).

## Accessibility & Inclusion
Level colours must meet WCAG AA as text on their own theme; respect prefers-reduced-motion; keyboard focus visible.
