/**
 * terms/page.tsx: the few rules for using TrafficFlow, in plain words: not while
 * driving, estimates without a guarantee, fair use, and who owns the data.
 */

import type { Metadata } from "next"
import Link from "next/link"
import { EmailLink } from "@/components/layout/email-link"
import { PageContainer, PageHeader, TextSection } from "@/components/layout/page-container"

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using TrafficFlow: not while driving, forecasts are estimates, fair use, and who owns the data.",
}

export default function TermsPage() {
  return (
    <PageContainer className="space-y-12">
      <PageHeader
        title="Terms"
        lead="TrafficFlow is a free student project. By using it, you agree to the points below. Last changed on 24 December 2026."
      />

      <TextSection title="Not while driving" id="driving">
        <p>
          Look before you set off, or let a passenger do it. On the road, the signs, the signals and the traffic police always come first.
        </p>
      </TextSection>

      <TextSection title="Estimates only" id="estimates">
        <p>
          Readings are taken every 30&nbsp;minutes, so the traffic may have changed since. Forecasts and trip times are estimates, and accidents,
          road work or closures may be missing. Don&apos;t rely on them in an emergency, and leave extra time when being late would matter, such
          as for a flight.
        </p>
      </TextSection>

      <TextSection title="No guarantee" id="guarantee">
        <p>
          The site is offered as it is. It can be wrong, slow or offline, and it can change or end without notice. As far as the law allows,
          TrafficFlow isn&apos;t liable for losses that come from using it.
        </p>
      </TextSection>

      <TextSection title="Fair use" id="fair-use">
        <p>
          Looking, planning and sharing links is free for everyone. Please don&apos;t copy the readings in bulk, overload the server or try to
          break into it. Very frequent requests from one visitor are refused for a minute.
        </p>
      </TextSection>

      <TextSection title="Who owns what" id="ownership">
        <p>
          The traffic data belongs to TomTom, and you may not reuse it without TomTom&apos;s permission. Weather data comes from Open-Meteo.com
          under CC BY 4.0, and the map is © OpenStreetMap contributors under the ODbL. None of them runs or endorses TrafficFlow.{" "}
          <Link href="/model#sources" className="link">
            Where the data comes from
          </Link>
        </p>
        <p>
          TrafficFlow&apos;s own{" "}
          <a href="https://github.com/narayann08/TrafficFlow" target="_blank" rel="noreferrer" className="link">
            source code
          </a>{" "}
          is public under the MIT License.
        </p>
      </TextSection>

      <TextSection title="Questions and changes" id="changes">
        <p>
          Questions are welcome at <EmailLink />. When these terms change, the date at the top changes too. What happens to your data is on the{" "}
          <Link href="/privacy" className="link">
            privacy page
          </Link>
          .
        </p>
      </TextSection>
    </PageContainer>
  )
}
