import * as cheerio from "cheerio";

const UA = "Mozilla/5.0 (compatible; MerchOSBot/0.1; +https://regularssupply.co)";
const EMAIL_RE = /(?<![A-Z0-9._%+-])[A-Z][A-Z0-9._%+-]*@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.(?:com|net|org|co|us|biz|info|io|bar|pub|beer|cafe|coffee|restaurant|fitness|golf|club|nyc|nj|pa|uk|ca)(?![A-Z0-9-])/gi;
const JUNK_EMAIL = /(example|sentry|wixpress|domain|email|yourname|\.png|\.jpg|\.webp|godaddy|squarespace)/i;

async function get(url: string, ms = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) return null;
    return { html: await res.text(), finalUrl: res.url };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export type SiteInfo = {
  emails: string[];
  instagram?: string;
  facebook?: string;
  contactUrl?: string;
  logoCandidates: string[];
  text: string;
  themeColor?: string;
};

function parse(html: string, base: string): SiteInfo {
  const $ = cheerio.load(html);
  const abs = (u?: string) => {
    if (!u) return undefined;
    try { return new URL(u, base).toString(); } catch { return undefined; }
  };
  const emails = new Set<string>();
  $('a[href^="mailto:"]').each((_, a) => {
    const e = ($(a).attr("href") ?? "").replace(/^mailto:/i, "").split("?")[0].trim();
    if (e) emails.add(e.toLowerCase());
  });
  // Put spaces between elements so words from neighbouring tags don't run together.
  $("script, style, noscript").remove();
  $("br, p, div, li, span, a, td, h1, h2, h3, h4, h5, h6, footer, header, section").each((_, el) => { $(el).append(" "); });
  const bodyText = $("body").text().replace(/\s+/g, " ");
  for (const m of bodyText.match(EMAIL_RE) ?? []) emails.add(m.toLowerCase());

  let instagram: string | undefined;
  $('a[href*="instagram.com/"]').each((_, a) => {
    const h = $(a).attr("href");
    if (h && !instagram && !/\/p\/|\/reel\//.test(h)) instagram = h;
  });

  let facebook: string | undefined;
  $('a[href*="facebook.com/"]').each((_, a) => {
    const h = $(a).attr("href");
    if (h && !facebook && !/sharer|share\.php|\/plugins\//.test(h)) facebook = h;
  });
  // A contact page or a form on this page counts as a way to reach them.
  let contactUrl: string | undefined;
  $("a").each((_, a) => {
    const h = $(a).attr("href") ?? "";
    const txt = $(a).text().toLowerCase();
    if (!contactUrl && (/contact/i.test(h) || /contact us|get in touch/.test(txt))) contactUrl = abs(h);
  });
  if (!contactUrl && $("form textarea").length) contactUrl = base;

  // Logo candidates, best first: <img> that says "logo", header images, then icons and og:image.
  const logos: string[] = [];
  const push = (u?: string) => { const a = abs(u); if (a && !logos.includes(a)) logos.push(a); };
  $("img").each((_, img) => {
    const el = $(img);
    const hay = [el.attr("src"), el.attr("alt"), el.attr("class"), el.attr("id")].join(" ").toLowerCase();
    if (hay.includes("logo")) push(el.attr("src") ?? el.attr("data-src"));
  });
  $("header img, nav img").slice(0, 2).each((_, img) => push($(img).attr("src")));
  push($('link[rel="apple-touch-icon"]').attr("href"));
  push($('meta[property="og:image"]').attr("content"));
  push($('link[rel="icon"][type="image/svg+xml"]').attr("href"));

  const title = $("title").text().trim();
  const desc = $('meta[name="description"]').attr("content") ?? "";
  return {
    emails: [...emails].filter((e) => !JUNK_EMAIL.test(e)),
    instagram,
    facebook,
    contactUrl,
    logoCandidates: logos.filter((u) => !/\.(ico)(\?|$)/i.test(u)),
    text: `${title}. ${desc}. ${bodyText}`.slice(0, 3000),
    themeColor: $('meta[name="theme-color"]').attr("content"),
  };
}

/** Reads a business's homepage (and contact page if needed) for email, Instagram, logo and copy. */
export async function crawlSite(website: string): Promise<SiteInfo | null> {
  const home = await get(website);
  if (!home) return null;
  const info = parse(home.html, home.finalUrl);
  if (!info.emails.length) {
    for (const path of ["/contact", "/contact-us", "/about"]) {
      const page = await get(new URL(path, home.finalUrl).toString(), 7000);
      if (!page) continue;
      const more = parse(page.html, page.finalUrl);
      info.emails.push(...more.emails);
      info.instagram ??= more.instagram;
      info.facebook ??= more.facebook;
      if (more.contactUrl || page.html.includes("<textarea")) info.contactUrl ??= page.finalUrl;
      if (info.emails.length) break;
    }
  }
  // Prefer an address on the business's own domain.
  const host = new URL(home.finalUrl).hostname.replace(/^www\./, "");
  info.emails = [...new Set(info.emails)].sort((a, b) => Number(b.endsWith(host)) - Number(a.endsWith(host)));
  return info;
}
