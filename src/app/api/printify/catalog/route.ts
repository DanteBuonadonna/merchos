import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { readSecret } from "@/lib/crypto";
import { Printify } from "@/lib/adapters/printify";

let cached: { at: number; list: Awaited<ReturnType<Printify["blueprints"]>> } | null = null;

export async function GET(req: Request) {
  const { agency } = await requireAgency();
  const token = await readSecret(agency.id, "printify_token");
  if (!token) return NextResponse.json({ error: "Connect Printify first" }, { status: 400 });
  const pf = new Printify(token);
  const u = new URL(req.url);
  const blueprint = Number(u.searchParams.get("blueprint"));
  const provider = Number(u.searchParams.get("provider"));
  try {
    if (blueprint && provider) return NextResponse.json(await pf.variants(blueprint, provider));
    if (blueprint) return NextResponse.json(await pf.providers(blueprint));
    const q = (u.searchParams.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!cached || Date.now() - cached.at > 6 * 3600_000) cached = { at: Date.now(), list: await pf.blueprints() };
    const all = cached.list;
    const hits = all.filter((b) => q.every((w) => `${b.title} ${b.brand} ${b.model}`.toLowerCase().includes(w))).slice(0, 40);
    return NextResponse.json(hits.map(({ id, title, brand, model }) => ({ id, title, brand, model })));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
