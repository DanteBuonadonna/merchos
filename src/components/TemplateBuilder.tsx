"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type BP = { id: number; title: string; brand: string; model: string };
type Prov = { id: number; title: string };
type Var = { id: number; title: string; options: Record<string, string> };

const PLACEMENTS = {
  "Left chest": { x: 0.7, y: 0.28, scale: 0.22 },
  "Center chest": { x: 0.5, y: 0.3, scale: 0.35 },
  "Full front": { x: 0.5, y: 0.45, scale: 0.75 },
  "Hat front": { x: 0.5, y: 0.5, scale: 0.8 },
};

export default function TemplateBuilder() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [bps, setBps] = useState<BP[]>([]);
  const [bp, setBp] = useState<BP | null>(null);
  const [provs, setProvs] = useState<Prov[]>([]);
  const [prov, setProv] = useState<number | null>(null);
  const [vars, setVars] = useState<Var[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [label, setLabel] = useState("");
  const [placement, setPlacement] = useState<keyof typeof PLACEMENTS>("Left chest");
  const [position, setPosition] = useState("front");
  const [dark, setDark] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/printify/catalog?q=${encodeURIComponent(q)}`);
      if (r.ok) setBps(await r.json());
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pickBp = async (b: BP) => {
    setBp(b); setProv(null); setVars([]); setColors([]); setLabel(b.title);
    const r = await fetch(`/api/printify/catalog?blueprint=${b.id}`);
    if (r.ok) setProvs(await r.json());
  };
  const pickProv = async (id: number) => {
    setProv(id); setColors([]);
    const r = await fetch(`/api/printify/catalog?blueprint=${bp!.id}&provider=${id}`);
    if (r.ok) setVars(await r.json());
  };
  const allColors = useMemo(() => [...new Set(vars.map((v) => v.options.color ?? v.title.split(" / ")[0]))], [vars]);
  const positions = useMemo(() => [...new Set(vars.flatMap((v) => (v as Var & { placeholders?: { position: string }[] }).placeholders?.map((p) => p.position) ?? []))], [vars]);

  const save = async () => {
    const variantIds = vars.filter((v) => colors.includes(v.options.color ?? v.title.split(" / ")[0])).map((v) => v.id);
    if (!bp || !prov || !variantIds.length) return setMsg("Pick a product, a provider and at least one color.");
    const r = await fetch("/api/templates", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, blueprint_id: bp.id, print_provider_id: prov, variant_ids: variantIds.slice(0, 100), position, dark_garment: dark, ...PLACEMENTS[placement] }),
    });
    setMsg(r.ok ? "Added." : (await r.json()).error);
    if (r.ok) { setBp(null); setQ(""); setBps([]); router.refresh(); }
  };

  return (
    <div className="grid gap-3 rounded-xl bg-neutral-50 p-4">
      <b>Add a product</b>
      {!bp ? (
        <>
          <input className="input" placeholder="Search Printify, e.g. embroidered hoodie, dad hat, heavyweight tee" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="grid max-h-64 gap-1 overflow-y-auto">
            {bps.map((b) => <li key={b.id}><button className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white" onClick={() => pickBp(b)}><b>{b.title}</b> <span className="text-neutral-500">{b.brand} {b.model}</span></button></li>)}
          </ul>
        </>
      ) : (
        <div className="grid gap-3">
          <div className="text-sm">Product: <b>{bp.title}</b> <button className="ml-2 text-[var(--brand)]" onClick={() => setBp(null)}>change</button></div>
          <label className="label">Name shown to customers<input className="input" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
          <label className="label">Print provider
            <select className="input" value={prov ?? ""} onChange={(e) => pickProv(Number(e.target.value))}>
              <option value="">Choose</option>
              {provs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          {!!allColors.length && (
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1 text-sm font-medium">Colors to offer</legend>
              {allColors.map((c) => (
                <label key={c} className={`pill cursor-pointer ${colors.includes(c) ? "bg-[var(--brand)] text-white" : ""}`}>
                  <input type="checkbox" className="sr-only" checked={colors.includes(c)} onChange={() => setColors((cs) => cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c])} />{c}
                </label>
              ))}
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="label">Logo placement
              <select className="input" value={placement} onChange={(e) => setPlacement(e.target.value as keyof typeof PLACEMENTS)}>
                {Object.keys(PLACEMENTS).map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label className="label">Print area
              <select className="input" value={position} onChange={(e) => setPosition(e.target.value)}>
                {(positions.length ? positions : ["front"]).map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label className="label">Garment colors are
              <select className="input" value={dark ? "dark" : "light"} onChange={(e) => setDark(e.target.value === "dark")}>
                <option value="dark">Dark (use light logo)</option><option value="light">Light (use dark logo)</option>
              </select>
            </label>
          </div>
          <button className="btn-primary justify-self-start" onClick={save}>Add product</button>
        </div>
      )}
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
