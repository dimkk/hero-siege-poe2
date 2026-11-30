import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ashen Front · The Warfront",
  description: "Command your warband, fight through sieges, and claim the Ashen March for your faction.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
