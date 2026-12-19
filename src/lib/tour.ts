/** The guided tour: each stop opens a real page with a card explaining it. */
export type TourStop = { href: string; title: string; body: string };

export function tourStops(ex: { campaignId?: string; prospectId?: string }): TourStop[] {
  const stops: (TourStop | null)[] = [
    { href: "/dashboard", title: "Home", body: "Your day at a glance: what's in the pipeline, what to do next, who opened their proposal, and money in." },
    { href: "/dashboard/campaigns", title: "Campaigns", body: "A campaign is one kind of business in one area, like bars in Ocean City. The bar at the top shows where every business is: queued, in production, ready to contact, contacted, won." },
    { href: "/dashboard/campaigns/new", title: "Starting a campaign", body: "Pick the type of business and the area, how many to find (up to 50 at a time), the rating filters and which products to make. Chains and businesses you can't reach are skipped for free." },
    ex.campaignId ? { href: `/dashboard/campaigns/${ex.campaignId}`, title: "Running it", body: "Find businesses, then Design now, or Design overnight at half price. Every business gets two original artworks, real product mockups, a proposal page and a message. Each designed business uses 1 credit." } : null,
    ex.prospectId ? { href: `/dashboard/prospects/${ex.prospectId}`, title: "One business", body: "Its artwork, products and prices, and every way to reach them. If they want changes, they send them from their proposal page and they show up here: describe the change, attach their logo, compare, then rebuild. Download the lookbook PDF to bring in person." } : null,
    { href: "/dashboard/outreach", title: "Outreach", body: "Your to-do list. Every business that's ready, with a message written for it. Copy and open the DM, email or contact form, send it, mark it done. Each message links to their proposal page, where they see the mockups and can order." },
    { href: "/dashboard/orders", title: "Orders", body: "When a business signs, you get the order with sizes and shipping. After they pay, it goes to Printify for printing and shipping." },
    { href: "/dashboard/billing", title: "Credits", body: "One credit covers one business from start to finish. Your plan and history live here." },
    { href: "/dashboard/settings#pricing", title: "Settings", body: "Your studio details, getting paid through Stripe, your logo and studio page, your own domain, Printify, your products and your prices. You can change everything later." },
  ];
  return stops.filter(Boolean) as TourStop[];
}
