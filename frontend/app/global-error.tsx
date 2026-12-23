"use client"

/**
 * global-error.tsx: last-resort error boundary if the root layout itself fails.
 */

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f7f8", color: "#17171a", margin: 0, padding: "48px 24px" }}>
        <main style={{ maxWidth: 560, margin: "0 auto" }}>
          <h1 style={{ fontSize: 32, fontWeight: 600, margin: "0 0 12px" }}>TrafficFlow couldn&apos;t load</h1>
          <p style={{ fontSize: 16, lineHeight: 1.6, color: "#4f5157", margin: "0 0 24px" }}>
            An unexpected error prevented the site from rendering. Try reloading the page.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              height: 40,
              padding: "0 16px",
              borderRadius: 8,
              border: "none",
              background: "#1f4ac9",
              color: "#ffffff",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Reload page
          </button>
        </main>
      </body>
    </html>
  )
}
