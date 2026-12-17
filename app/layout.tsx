import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "JOGLO Virtual", description: "Token AI, Generate Gambar & Video" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1416" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
