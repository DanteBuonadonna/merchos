/** Fictional businesses and their merch, used only to demo MerchOS on the marketing site. */
export type Demo = { name: string; kind: string; town: string; product: string; img: string; price: string };

export const DEMO: Demo[] = [
  { name: "Rise Bakery", kind: "Bakery", town: "Cape May, NJ", product: "Heavyweight tee, full front", img: "/site/bakery-tee.webp", price: "$17.99" },
  { name: "Ironside Strength Club", kind: "Gym", town: "Pittsburgh, PA", product: "Hoodie, full front", img: "/site/gym-hoodie.webp", price: "$28.99" },
  { name: "North End Coffee", kind: "Coffee shop", town: "Boston, MA", product: "Dad hat, leather patch", img: "/site/coffee-hat.webp", price: "$20.99" },
  { name: "Sharp & Co.", kind: "Barbershop", town: "Brooklyn, NY", product: "Heavyweight tee, left chest", img: "/site/barber-tee.webp", price: "$17.99" },
  { name: "Pine & Barrel Brewing", kind: "Brewery", town: "Asheville, NC", product: "Crewneck, full front", img: "/site/brewery-crew.webp", price: "$26.99" },
  { name: "Salt Line Surf Co.", kind: "Surf shop", town: "Montauk, NY", product: "Heavyweight tee, full front", img: "/site/surf-tee.webp", price: "$17.99" },
];
