/**
 * not-found.tsx: any address the site doesn't have. Rendered inside the shared
 * layout (header and footer), in the site's own style, with ways back.
 */

import Link from "next/link"
import { PageContainer, PageHeader } from "@/components/layout/page-container"

const WAYS_BACK = [
  { href: "/", label: "Live map", text: "How every junction is moving right now" },
  { href: "/plan", label: "Plan a trip", text: "When to leave for the quietest roads" },
  { href: "/model", label: "How it works", text: "Where the readings come from" },
]

export default function NotFound() {
  return (
    <PageContainer className="space-y-10 pb-16">
      <PageHeader title="This page doesn't exist" lead="The link may be old or mistyped. Here is where you can go instead." />
      <ul className="grid max-w-3xl gap-3 sm:grid-cols-3">
        {WAYS_BACK.map((way) => (
          <li key={way.href}>
            <Link href={way.href} className="panel block h-full p-5 transition-colors duration-150 hover:bg-muted">
              <span className="font-semibold">{way.label}</span>
              <span className="mt-1 block text-[13px] leading-5 text-soft">{way.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageContainer>
  )
}
