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

/** "Freddy's Lake House Bar And Grill" -> "Freddy's Lake House"; "EARLY AMERICAN TAVERN" -> "Early American Tavern". */
export function shortName(name: string) {
  let n = name.trim();
  if (n === n.toUpperCase()) n = n.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/'S\b/g, "'s");
  n = n.replace(/\s+(bar\s*(and|&)\s*grill|bar\s*(and|&)\s*restaurant|tavern\s*(and|&)\s*grill|restaurant\s*(and|&)\s*bar|irish pub|sports bar|outdoor bar|bar|grill|restaurant|llc|inc\.?)$/i, "");
  return n.trim() || name;
}

/**
 * The short message for contact forms and DMs. It is written per business by the AI when the
 * products are made (brand.dm); this plain version is only for businesses made before that.
 * Forms and DMs can't take attachments, so the proposal link carries the mockups.
 */
export function shortMessage(o: { business: string; dm?: string; shortName?: string; link: string; sender?: string | null; studio: string; channel: Channel["key"] }) {
  const sign = `${o.sender ? `${o.sender.split(" ")[0]}, ` : ""}${o.studio}`;
  if (o.dm) return `${o.dm.replace("{{PROPOSAL_LINK}}", o.link).trim()}\n\n${sign}`;
  const name = o.shortName || shortName(o.business);
  return `Hey ${name}, I run a small merch studio and mocked up some shirts, hoodies and hats for you guys.

${o.link}

Happy to change anything. Want to see them printed?

${sign}`;
}

export function phoneScript(o: { business: string; shortName?: string; sender?: string | null; studio: string }) {
  return `Hi, is the owner or manager around? … I'm ${o.sender?.split(" ")[0] ?? "calling"} from ${o.studio}. We make merch for local spots, and I already mocked up some shirts and hats with the ${o.shortName || shortName(o.business)} logo. Could I text or email you the link to see them? Takes 30 seconds.`;
}
