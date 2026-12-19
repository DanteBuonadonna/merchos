import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "MerchOS", description: "Find businesses, design their merch, send the proposal." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
