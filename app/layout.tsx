import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-tamil/standard.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ippo",
  icons: { icon: "/icon.svg" },
  description: "Say what you have to do. Ippo sorts it and shows you what to do now.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffc61a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
