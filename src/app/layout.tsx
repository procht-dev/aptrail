import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aptrail — Spatial Skill Trails & Goal Tracker",
  description:
    "Map multi-stage goals as interactive Directed Acyclic Graphs. Complete prerequisites to illuminate downstream paths and focus on unlocked daily quests.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#F7F7F7",
  width: "device-width",
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("aptrail-theme");var d=t==="dark";var r=document.documentElement;if(d){r.classList.add("dark");r.setAttribute("data-theme","dark");}else{r.classList.remove("dark");r.setAttribute("data-theme","light");}}catch(_){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script>{THEME_INIT_SCRIPT}</script>
      </head>
      <body className={`${inter.variable} antialiased`}>{children}</body>
    </html>
  );
}
