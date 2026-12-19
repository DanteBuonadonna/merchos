/** Every way to reach a business, best first. Any channel can carry the proposal link, which shows the images. */
export type Channel = { key: "email" | "form" | "instagram" | "facebook" | "phone"; label: string; href?: string; value: string; dm?: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function channelsFor(b: any): Channel[] {
  const out: Channel[] = [];
  if (b.email) out.push({ key: "email", label: "Email", value: b.email, href: `mailto:${b.email}` });
  if (b.contact_url) out.push({ key: "form", label: "Contact form", value: new URL(b.contact_url).hostname.replace(/^www\./, ""), href: b.contact_url });
  if (b.instagram) {
    const h = handle(b.instagram).slice(1);
    // ig.me/m/<handle> opens the DM thread itself (app on a phone, web on a computer).
    out.push({ key: "instagram", label: "Instagram DM", value: `@${h}`, href: b.instagram, dm: /^[\w.]+$/.test(h) ? `https://ig.me/m/${h}` : undefined });
  }
  if (b.facebook) {
    const h = handle(b.facebook).slice(1);
    // m.me/<page> opens Messenger with the page; profile.php links have no page name to use.
    out.push({ key: "facebook", label: "Facebook message", value: `@${h}`, href: b.facebook, dm: /^[\w.-]+$/.test(h) && h !== "profile.php" ? `https://m.me/${h}` : undefined });
  }
  if (b.phone) out.push({ key: "phone", label: "Call or visit", value: b.phone, href: `tel:${b.phone.replace(/[^\d+]/g, "")}` });
  return out;
}

function handle(url: string) {
  try { return "@" + new URL(url).pathname.split("/").filter(Boolean)[0]; } catch { return url; }
}

/**
 * The short version for contact forms and DMs: these can't take attachments, so the
 * proposal link carries the mockups. Written to read like a person, not a mail merge.
 */
export function shortMessage(o: { business: string; hook?: string; link: string; sender?: string | null; studio: string; channel: Channel["key"] }) {
  const hi = o.channel === "instagram" || o.channel === "facebook" ? "Hey" : "Hi";
  const opener = o.hook ? ` ${o.hook.trim().replace(/[.!]?$/, ".")}` : "";
  return `${hi} ${o.business} team.${opener} We put together a few merch concepts with your branding: tees, hoodies and hats you could sell or give to staff and regulars.

You can see them here, no sign-up: ${o.link}

We handle printing and shipping, and we're happy to change anything. Worth a look?

${o.sender ? `${o.sender}, ` : ""}${o.studio}`;
}

export function phoneScript(o: { business: string; sender?: string | null; studio: string }) {
  return `Hi, is the owner or manager around? … I'm ${o.sender ?? "calling"} from ${o.studio}. We make custom merch for local spots, and we already mocked up some shirts and hats with the ${o.business} logo. Could I text or email you the link to see them? Takes 30 seconds.`;
}
