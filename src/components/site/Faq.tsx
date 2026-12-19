const QA = [
  ["Do I need to buy inventory?", "No. Every product is printed when it's ordered and shipped straight to your customer by Printify. You never hold stock."],
  ["Do I need to know how to design?", "No. MerchOS reads each business's website and logo and draws two original pieces for them: a small chest mark and a bigger feature graphic. You can change anything with plain words."],
  ["What does the business see?", "A page with their merch on real products, prices for each quantity, a way to ask for changes, and a checkout where they pick sizes, sign and pay. There's also a lookbook PDF to download."],
  ["How do I reach businesses without an email?", "Every message links to their proposal page, so it works in a contact form, an Instagram or Facebook DM, or a text. One tap copies the message and opens the DM; you can send the mockup image from your phone."],
  ["How do I get paid?", "Connect your own Stripe account. Businesses pay your invoice by card or bank and the money lands in your account. MerchOS keeps 2% of each order; Printify charges your Printify account for production."],
  ["What's a credit?", "One business, start to finish: found, researched, two artworks, every product mockup, the proposal page and the message. Businesses that get skipped (chains, closed, no way to reach them) don't use one."],
  ["Can I set my own prices?", "Yes. Set a margin for each order size, or type the exact price for any product at any quantity. Prices drop automatically as the order grows."],
  ["Is it okay to design with their logo?", "Designs are pitches, not products, until the business orders. At checkout they confirm they own the branding and authorize printing it."],
];

export default function Faq() {
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-white">
      {QA.map(([q, a]) => (
        <details key={q} className="group px-6 py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold">
            {q}
            <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-ink-2 transition-transform group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <p className="mt-3 max-w-3xl leading-relaxed text-ink-2">{a}</p>
        </details>
      ))}
    </div>
  );
}
