/**
 * privacy/page.tsx: what TrafficFlow and the companies behind it get to know about a
 * visitor. Every sentence must stay true: change this page together with the code when
 * the site starts to store, count or send something new. (Vercel's visit counter in
 * layout.tsx does nothing until Web Analytics is switched on at Vercel. Whoever switches
 * it on must change "What isn't collected" too.)
 */

import type { Metadata } from "next"
import { EmailLink } from "@/components/layout/email-link"
import { PageContainer, PageHeader, TextSection } from "@/components/layout/page-container"

export const metadata: Metadata = {
  title: "Privacy",
  description: "What TrafficFlow stores on your device, what its servers see, and what it doesn't collect.",
}

const COMPANIES = [
  { name: "Vercel", href: "https://vercel.com/legal/privacy-notice", role: "runs the website." },
  { name: "Heroku, by Salesforce", href: "https://www.salesforce.com/company/privacy/", role: "runs the server that answers with the traffic data, in Europe." },
  { name: "OpenStreetMap", href: "https://osmfoundation.org/wiki/Privacy_Policy", role: "sends the background map to your browser when you look at a map." },
  { name: "TomTom", href: "https://www.tomtom.com/privacy/", role: "sends the coloured roads to your browser when you look at a map." },
]

export default function PrivacyPage() {
  return (
    <PageContainer className="space-y-12">
      <PageHeader
        title="Privacy"
        lead="TrafficFlow is a free student project. It has no accounts, no ads and no cookies, and it doesn't follow what you do. Last changed on 24 December 2026."
      />

      <TextSection title="What isn't collected" id="not-collected">
        <p>
          TrafficFlow never asks for your name or your location, and it keeps no visitor statistics. Its database holds traffic, weather
          and forecasts, and nothing about visitors.
        </p>
      </TextSection>

      <TextSection title="What stays on your device" id="device">
        <p>
          The junctions you star, and the last route and time window you planned, are saved in your browser so they are there next time.
          Clearing this site&apos;s data in your browser deletes them.
        </p>
      </TextSection>

      <TextSection title="What the servers see" id="servers">
        <p>
          Opening any website tells its server your internet (IP) address. TrafficFlow&apos;s data server writes a log with that address, the
          time and what was asked for, such as the junctions and the day of a trip you plan. The log is deleted after one week at most. It is
          used only to find faults and to stop a single visitor from overloading the server.
        </p>
      </TextSection>

      <TextSection title="Who else is involved" id="companies">
        <p>These companies receive your internet address when they do their part, and handle it under their own privacy rules:</p>
        <ul className="list-disc space-y-2 pl-5">
          {COMPANIES.map((company) => (
            <li key={company.name}>
              <a href={company.href} target="_blank" rel="noreferrer" className="link">
                {company.name}
              </a>{" "}
              {company.role}
            </li>
          ))}
        </ul>
      </TextSection>

      <TextSection title="If you write an email" id="email">
        <p>
          Your message and your address are used only to answer you. Mail to <EmailLink /> is forwarded by Namecheap to a Gmail mailbox. Ask at
          any time to have your messages deleted.
        </p>
      </TextSection>

      <TextSection title="Questions and changes" id="changes">
        <p>
          If something is unclear, or you want to know what is stored about you, write to <EmailLink />. When the site starts to handle data
          differently, this page and the date at the top change with it.
        </p>
      </TextSection>
    </PageContainer>
  )
}
