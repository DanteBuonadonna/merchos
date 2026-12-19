/** Fictional brands used only to demo the product on the marketing site. */
export type DemoBrand = { name: string; short: string; town: string; ink: string; accent: string; icon: "lighthouse" | "pine" | "wave" | "cup" | "dumbbell" };

export const DEMO_BRANDS: DemoBrand[] = [
  { name: "Harbor Light Tavern", short: "HARBOR LIGHT", town: "Cape May, NJ", ink: "#1d3557", accent: "#c8102e", icon: "lighthouse" },
  { name: "Pine & Barrel", short: "PINE & BARREL", town: "Asheville, NC", ink: "#1f4d2b", accent: "#b5832a", icon: "pine" },
  { name: "Salt Line Surf Co.", short: "SALT LINE SURF", town: "Montauk, NY", ink: "#0e5a6e", accent: "#e0a030", icon: "wave" },
  { name: "Gus's Diner", short: "GUS'S DINER", town: "Lowell, MA", ink: "#8a1c1c", accent: "#e8b800", icon: "cup" },
  { name: "Ironside Gym", short: "IRONSIDE GYM", town: "Pittsburgh, PA", ink: "#1b1f24", accent: "#e2561c", icon: "dumbbell" },
];

function Icon({ kind, ink, accent }: { kind: DemoBrand["icon"]; ink: string; accent: string }) {
  switch (kind) {
    case "lighthouse":
      return <g><path d="M92 62h16l6 62H86z" fill={ink} /><path d="M88 86h24M87 104h26" stroke={accent} strokeWidth="6" /><rect x="90" y="50" width="20" height="12" fill={accent} /><path d="M80 56l-22-8M120 56l22-8" stroke={accent} strokeWidth="3" strokeLinecap="round" /></g>;
    case "pine":
      return <g><path d="M100 46l-24 34h12l-18 24h20l-12 18h44l-12-18h20l-18-24h12z" fill={ink} /><rect x="95" y="122" width="10" height="10" fill={accent} /></g>;
    case "wave":
      return <g><path d="M62 108c14-30 40-46 66-34-16 2-26 14-22 28 6 18 30 14 38 6-6 22-34 32-58 22-10-4-18-12-24-22z" fill={ink} /><circle cx="126" cy="64" r="10" fill={accent} /></g>;
    case "cup":
      return <g><path d="M72 76h48v26c0 14-10 24-24 24s-24-10-24-24z" fill={ink} /><path d="M120 84c14 0 14 22 0 22" fill="none" stroke={ink} strokeWidth="7" /><path d="M86 52c-6 8 6 12 0 20M100 50c-6 8 6 12 0 20" stroke={accent} strokeWidth="5" fill="none" strokeLinecap="round" /></g>;
    case "dumbbell":
      return <g><rect x="62" y="74" width="14" height="40" rx="3" fill={ink} /><rect x="124" y="74" width="14" height="40" rx="3" fill={ink} /><rect x="52" y="82" width="10" height="24" rx="2" fill={accent} /><rect x="138" y="82" width="10" height="24" rx="2" fill={accent} /><rect x="76" y="89" width="48" height="10" fill={ink} /></g>;
  }
}

/** A round vintage badge: name around the top, town around the bottom, an icon in the middle. */
export function Emblem({ b, id, className = "" }: { b: DemoBrand; id: string; className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label={`${b.name} merch design`}>
      <defs>
        <path id={`${id}-top`} d="M30 100a70 70 0 0 1 140 0" />
        <path id={`${id}-bot`} d="M38 100a62 62 0 0 0 124 0" />
      </defs>
      <circle cx="100" cy="100" r="92" fill="none" stroke={b.ink} strokeWidth="5" />
      <circle cx="100" cy="100" r="80" fill="none" stroke={b.ink} strokeWidth="1.5" />
      <text fill={b.ink} fontFamily="var(--font-display)" fontWeight="800" fontSize="24" letterSpacing="2">
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">{b.short}</textPath>
      </text>
      <text fill={b.accent} fontFamily="var(--font-sans)" fontWeight="700" fontSize="11" letterSpacing="3">
        <textPath href={`#${id}-bot`} startOffset="50%" textAnchor="middle" dominantBaseline="hanging">{b.town.toUpperCase()}</textPath>
      </text>
      <Icon kind={b.icon} ink={b.ink} accent={b.accent} />
    </svg>
  );
}

/** A plain tee silhouette with the design printed on the chest. */
export function Tee({ children, color = "#ffffff" }: { children: React.ReactNode; color?: string }) {
  return (
    <div className="relative aspect-square w-full">
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M128 52l44-16c8 16 20 24 28 24s20-8 28-24l44 16 70 54-34 50-34-20v218H126V136l-34 20-34-50z" fill={color} stroke="#d3d8de" strokeWidth="2" strokeLinejoin="round" />
        <path d="M172 36c8 18 18 26 28 26s20-8 28-26" fill="none" stroke="#c4cad1" strokeWidth="3" />
        <path d="M126 136v218h148V136" fill="none" stroke="#000" strokeOpacity="0.03" strokeWidth="30" />
      </svg>
      <div className="absolute top-[30%] left-1/2 w-[34%] -translate-x-1/2">{children}</div>
    </div>
  );
}
