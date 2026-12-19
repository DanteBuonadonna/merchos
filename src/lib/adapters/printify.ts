// Printify REST API v1. Docs: https://developers.printify.com/
const BASE = "https://api.printify.com/v1";

export type PfVariant = { id: number; title: string; options: Record<string, string>; placeholders?: { position: string; width: number; height: number }[] };
export type PfProduct = {
  id: string;
  images: { src: string; variant_ids: number[]; position: string; is_default: boolean }[];
  variants: { id: number; title: string; cost: number; price: number; is_enabled: boolean; options: number[] }[];
};

export class Printify {
  constructor(private token: string) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(BASE + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
        "User-Agent": "MerchOS",
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(`Printify ${path} failed: ${res.status} ${await res.text()}`);
    return res.json() as Promise<T>;
  }

  shops() {
    return this.call<{ id: number; title: string; sales_channel: string }[]>("/shops.json");
  }
  blueprints() {
    return this.call<{ id: number; title: string; brand: string; model: string; images: string[] }[]>("/catalog/blueprints.json");
  }
  blueprint(blueprintId: number) {
    return this.call<{ id: number; title: string; description: string }>(`/catalog/blueprints/${blueprintId}.json`);
  }
  providers(blueprintId: number) {
    return this.call<{ id: number; title: string }[]>(`/catalog/blueprints/${blueprintId}/print_providers.json`);
  }
  async variants(blueprintId: number, providerId: number) {
    const r = await this.call<{ variants: PfVariant[] }>(`/catalog/blueprints/${blueprintId}/print_providers/${providerId}/variants.json`);
    return r.variants;
  }
  /** Upload a PNG (base64) to the media library. */
  uploadImage(fileName: string, base64: string) {
    return this.call<{ id: string; width: number; height: number; preview_url: string }>("/uploads/images.json", {
      method: "POST",
      body: JSON.stringify({ file_name: fileName, contents: base64 }),
    });
  }
  /** Creates an unpublished product; Printify renders mockups for it. Each print area covers a set of variants. */
  createProduct(shopId: string, p: {
    title: string; description: string; blueprintId: number; providerId: number;
    variantIds: number[]; priceCents: number;
    printAreas: { variant_ids: number[]; placeholders: { position: string; images: { id: string; x: number; y: number; scale: number; angle: number }[] }[] }[];
  }) {
    return this.call<PfProduct>(`/shops/${shopId}/products.json`, {
      method: "POST",
      body: JSON.stringify({
        title: p.title,
        description: p.description,
        blueprint_id: p.blueprintId,
        print_provider_id: p.providerId,
        variants: p.variantIds.slice(0, 100).map((id) => ({ id, price: p.priceCents, is_enabled: true })),
        print_areas: p.printAreas,
      }),
    });
  }
  product(shopId: string, productId: string) {
    return this.call<PfProduct>(`/shops/${shopId}/products/${productId}.json`);
  }
  /** Creates an order (on hold until sent to production). external_id makes it idempotent on our side. */
  createOrder(shopId: string, o: {
    externalId: string; label: string;
    lineItems: { product_id: string; variant_id: number; quantity: number }[];
    address: { first_name: string; last_name: string; email: string; phone?: string; country: string; region: string; address1: string; address2?: string; city: string; zip: string };
  }) {
    return this.call<{ id: string }>(`/shops/${shopId}/orders.json`, {
      method: "POST",
      body: JSON.stringify({
        external_id: o.externalId,
        label: o.label,
        line_items: o.lineItems,
        shipping_method: 1,
        send_shipping_notification: true,
        address_to: o.address,
      }),
    });
  }
  order(shopId: string, orderId: string) {
    return this.call<{ id: string; status: string; shipments?: { carrier: string; number: string; url: string; delivered_at?: string | null }[] }>(`/shops/${shopId}/orders/${orderId}.json`);
  }
  sendToProduction(shopId: string, orderId: string) {
    return this.call<unknown>(`/shops/${shopId}/orders/${orderId}/send_to_production.json`, { method: "POST" });
  }
}
