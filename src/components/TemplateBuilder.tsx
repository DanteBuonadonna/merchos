"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RECOMMENDED, looksFor, isDarkColor } from "@/lib/catalog";

type BP = { id: number; title: string; brand: string; model: string };
type Prov = { id: number; title: string };
type Var = { id: number; title: string; options: Record<string, string>; placeholders?: { position: string }[] };

const colorName = (v: Var) => v.options.color ?? v.title.split(" / ")[0];
const recommendedFor = (b: BP) => RECOMMENDED.find((r) => r.match.test(`${b.brand} ${b.model} ${b.title}`));

export default function TemplateBuilder() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [bps, setBps] = useState<BP[]>([]);
  const [bp, setBp] = useState<BP | null>(null);
  const [provs, setProvs] = useState<Prov[]>([]);
  const [prov, setProv] = useState<number | null>(null);
  const [vars, setVars] = useState<Var[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [looks, setLooks] = useState<string[]>([]);
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(async () => {
      setLoading(true);
      const r = await fetch(`/api/printify/catalog?q=${encodeURIComponent(q)}`);
      if (r.ok) {
        const list: BP[] = await r.json();
        setBps([...list].sort((a, b) => Number(!!recommendedFor(b)) - Number(!!recommendedFor(a))));
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pickBp = async (b: BP) => {
    setBp(b); setProv(null); setVars([]); setColors([]); setLooks([]);
    setLabel(recommendedFor(b)?.label ?? b.title);
    const r = await fetch(`/api/printify/catalog?blueprint=${b.id}`);
    if (r.ok) setProvs(await r.json());
  };
  const pickProv = async (id: number) => {
    setProv(id); setColors([]);
    const r = await fetch(`/api/printify/catalog?blueprint=${bp!.id}&provider=${id}`);
    if (r.ok) {
      const vs: Var[] = await r.json();
      setVars(vs);
      const positions = [...new Set(vs.flatMap((v) => v.placeholders?.map((p) => p.position) ?? ["front"]))];
      const avail = looksFor(positions);
      const isHat = /hat|cap|beanie/i.test(bp!.title);
      setLooks(avail.filter((l) => (isHat ? l.hats : l.key === "left_chest")).map((l) => l.key).slice(0, 1));
    }
  };

  const allColors = useMemo(() => [...new Set(vars.map(colorName))], [vars]);
  const positions = useMemo(() => [...new Set(vars.flatMap((v) => v.placeholders?.map((p) => p.position) ?? ["front"]))], [vars]);
  const isHat = !!bp && /hat|cap|beanie/i.test(bp.title);
  const availLooks = useMemo(() => looksFor(positions).filter((l) => (isHat ? l.hats : !l.hats)), [positions, isHat]);
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    const variantIds = vars.filter((v) => colors.includes(colorName(v))).map((v) => v.id);
    if (!bp || !prov || !variantIds.length || !looks.length) return setMsg("Pick a provider, at least one color and at least one look.");
    if (variantIds.length > 100) return setMsg("Printify allows up to 100 color and size combinations per product. Pick fewer colors.");
    const r = await fetch("/api/templates", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, blueprint_id: bp.id, print_provider_id: prov, variant_ids: variantIds, looks }),
    });
    setMsg(r.ok ? `Added ${label}.` : (await r.json()).error);
    if (r.ok) { setBp(null); setQ(""); setBps([]); router.refresh(); }
  };

  return (
    <div className="grid gap-4 rounded-xl bg-neutral-50 p-4">
      <b>Add a product</b>
      {!bp ? (
        <>
          <div className="grid gap-2">
            <span className="text-sm font-medium">Recommended</span>
            <div className="flex flex-wrap gap-2">
              {RECOMMENDED.map((r) => (
                <button key={r.search} onClick={() => setQ(r.search)} className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left text-sm hover:border-[var(--brand)]">
                  <b>{r.label}</b><div className="text-xs text-neutral-500">{r.why}</div>
                </button>
              ))}
            </div>
          </div>
          <input className="input" placeholder="Or search Printify, e.g. embroidered polo, beanie, tote" value={q} onChange={(e) => setQ(e.target.value)} />
          {loading && <p className="text-sm text-neutral-500">Searching…</p>}
          <ul className="grid max-h-72 gap-1 overflow-y-auto">
            {bps.map((b) => {
              const rec = recommendedFor(b);
              return (
                <li key={b.id}>
                  <button className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white" onClick={() => pickBp(b)}>
                    {rec && <span className="mr-2 rounded-full bg-[var(--brand)] px-2 py-0.5 text-xs font-semibold text-white">Recommended</span>}
                    <b>{b.title}</b> <span className="text-neutral-500">{b.brand} {b.model}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className="grid gap-4">
          <div className="text-sm">Product: <b>{bp.title}</b> <span className="text-neutral-500">{bp.brand} {bp.model}</span> <button className="ml-2 text-[var(--brand)]" onClick={() => setBp(null)}>change</button></div>
          <label className="label">Name shown to customers<input className="input" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
          <label className="label">Print provider <span className="font-normal text-neutral-500">(pick one in the US; for hoodies and hats, one that offers embroidery)</span>
            <select className="input" value={prov ?? ""} onChange={(e) => pickProv(Number(e.target.value))}>
              <option value="">Choose</option>
              {provs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          {!!allColors.length && (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Colors to offer <span className="font-normal text-neutral-500">(mix light and dark freely; the logo color switches automatically)</span></legend>
              <div className="flex flex-wrap gap-2">
                {allColors.map((c) => (
                  <label key={c} className={`pill cursor-pointer ${colors.includes(c) ? "bg-[var(--brand)] text-white" : ""}`}>
                    <input type="checkbox" className="sr-only" checked={colors.includes(c)} onChange={() => toggle(colors, setColors, c)} />
                    <span className={`mr-1 inline-block size-2.5 rounded-full border ${isDarkColor(c) ? "bg-neutral-800" : "bg-white"}`} />{c}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {!!vars.length && (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Looks <span className="font-normal text-neutral-500">(the app picks the 1 or 2 that suit each logo)</span></legend>
              <div className="flex flex-wrap gap-2">
                {availLooks.map((l) => (
                  <label key={l.key} className={`pill cursor-pointer ${looks.includes(l.key) ? "bg-[var(--brand)] text-white" : ""}`}>
                    <input type="checkbox" className="sr-only" checked={looks.includes(l.key)} onChange={() => toggle(looks, setLooks, l.key)} />{l.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <button className="btn-primary justify-self-start" onClick={save}>Add product</button>
        </div>
      )}
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
