import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { NativeFeedback } from "../components/NativeFeedback";
import { Splash } from "../components/Splash";

export const metadata: Metadata = {
  title: "SplitLah",
  description: "Split a receipt with your friends. — SplitLah",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SplitLah", statusBarStyle: "black-translucent" },
  icons: { apple: "/app-icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFCF5",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={{ colorScheme: "light" }}>
      <body><Splash /><NativeFeedback />{children}</body>
    </html>
  );
}
