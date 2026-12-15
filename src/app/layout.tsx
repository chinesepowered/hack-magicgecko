import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Candle Rush: call the next minute on any coin",
  description:
    "60-second up-or-down rounds on live CoinGecko prices for any coin, including the long tail. Played with free chips on MagicBlock Ephemeral Rollups on Solana devnet.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
