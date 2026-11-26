import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter_Tight, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-inter-tight",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://corsa01.arceun.studio"),
  title: "CORSA 01 — Electric Grand Tourer Atelier & Wind-Tunnel Experience",
  description:
    "1,040 PS tri-motor electric grand tourer with 0.188 Cd active aerodynamics, computational wind-tunnel CFD chamber, and bespoke Modena studio configurator.",
  openGraph: {
    title: "CORSA 01 — Electric Grand Tourer Atelier",
    description:
      "Explore active aerodynamics, studio lacquer finishes, and commission your numbered CORSA 01 chassis.",
    images: ["/art/car-chalk.jpg"],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#090A0D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${interTight.variable} ${ibmPlexMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#090A0D] font-sans text-[#EDE8DF] antialiased">
        {children}
      </body>
    </html>
  );
}
