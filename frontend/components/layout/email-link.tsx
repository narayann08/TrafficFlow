/**
 * email-link.tsx: the site's contact address as a link, for the footer and the privacy
 * and terms pages. The address only forwards mail; change it here for the whole site.
 */

const EMAIL = "trafficflow@darbar.me"

export function EmailLink() {
  return (
    <a href={`mailto:${EMAIL}`} className="link whitespace-nowrap pointer-coarse:py-2.5">
      {EMAIL}
    </a>
  )
}
