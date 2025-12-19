import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Figtree } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SoundProvider } from "@/components/providers/SoundProvider";
import { VisualModeProvider } from "@/lib/visual-mode";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { UpdateNotification } from "@/components/pwa/UpdateNotification";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

// Main font - Figtree from Google Fonts
const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-sans",
});

// Handwritten font - Figma Hand (local)
const figmaHand = localFont({
  src: "../public/fonts/FigmaHand-Regular.ttf",
  variable: "--font-handwritten",
  display: "swap",
});

// Use Vercel's auto-populated system env var for OG images (works in preview too)
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.NEXT_PUBLIC_SITE_URL || "https://craftie.tech";
const APP_NAME = "Craftie";
const APP_DEFAULT_TITLE =
  "Craftie - Transform YouTube Videos into Beautiful Notes";
const APP_DESCRIPTION =
  "Turn any YouTube video into beautifully formatted Craft notes with AI-powered summaries, action items, and translations.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: APP_NAME,
  title: {
    default: APP_DEFAULT_TITLE,
    template: "%s | Craftie",
  },
  description: APP_DESCRIPTION,
  alternates: { canonical: "/" },
  authors: [{ name: "Steve Oak", url: "https://linkedin.com/in/whoisoak" }],
  creator: "Steve Oak",
  publisher: "Steve Oak",
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: APP_NAME,
    title: APP_DEFAULT_TITLE,
    description: APP_DESCRIPTION,
    locale: "en_US",
    images: [
      {
        url: "/assets/OpenGraph.png",
        width: 1200,
        height: 630,
        alt: "Craftie - Transform YouTube Videos into Beautiful Notes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@ForbiddenSteve",
    creator: "@ForbiddenSteve",
    title: APP_DEFAULT_TITLE,
    description: APP_DESCRIPTION,
    images: ["/assets/OpenGraph.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Craftie",
  url: SITE_URL,
  description: APP_DESCRIPTION,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: {
    "@type": "Person",
    name: "Steve Oak",
    alternateName: "Okkar Kyaw",
    sameAs: [
      "https://linkedin.com/in/whoisoak",
      "https://github.com/Absorber97",
      "https://x.com/ForbiddenSteve",
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${figtree.variable} ${figmaHand.variable}`}
    >
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <VisualModeProvider>
          <SoundProvider>{children}</SoundProvider>
        </VisualModeProvider>
        <InstallBanner />
        <UpdateNotification />
        <Toaster />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
