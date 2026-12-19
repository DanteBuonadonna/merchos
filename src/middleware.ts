import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/api/campaigns", "/api/prospects", "/api/messages", "/api/printify", "/api/templates", "/api/stripe/connect"];
// On a studio's own domain only its public pages are served.
const PUBLIC_ON_CUSTOM = ["/p/", "/api/proposals/", "/site/", "/_next/", "/favicon"];

export async function middleware(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  const appHost = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost").hostname;
  const path = req.nextUrl.pathname;

  // A studio's custom domain: its home page is its studio page; proposals work as usual; the app stays on the app's domain.
  const custom = host && host !== appHost && !host.endsWith(".vercel.app") && host !== "localhost" && host !== "127.0.0.1";
  if (custom) {
    if (path === "/") return NextResponse.rewrite(new URL(`/site/${encodeURIComponent(host)}`, req.url));
    if (PUBLIC_ON_CUSTOM.some((p) => path.startsWith(p))) return NextResponse.next();
    return NextResponse.redirect(new URL(path + req.nextUrl.search, process.env.NEXT_PUBLIC_APP_URL));
  }

  if (!PROTECTED.some((p) => path.startsWith(p))) return NextResponse.next();

  // Refreshes the Supabase session and keeps the dashboard behind sign-in.
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!user && path.startsWith("/dashboard")) return NextResponse.redirect(new URL("/login", req.url));
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
