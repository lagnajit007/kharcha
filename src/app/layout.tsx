import type { Metadata, Viewport } from "next";
import { Geist, Inter } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";
import { AppHeader } from "@/components/app-header";
import { ThemeSync } from "@/components/theme-toggle";
import { themeInitScript } from "@/lib/theme";
import { themeColors } from "@/lib/theme-colors";

// UI Arc's foundation reads --font-geist (display) and --font-inter (body).
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Kharcha",
  description: "Track what your UPI payments actually bought.",
  applicationName: "Kharcha",
  appleWebApp: { capable: true, title: "Kharcha", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themeColors.light },
    { media: "(prefers-color-scheme: dark)", color: themeColors.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-IN"
      data-theme="light"
      data-accent="blue"
      className={`${geist.variable} ${inter.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">
        <ThemeSync />
        <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
          <AppHeader />
          <main className="flex flex-1 flex-col px-4 pb-[112px]">{children}</main>
        </div>
      </body>
    </html>
  );
}
