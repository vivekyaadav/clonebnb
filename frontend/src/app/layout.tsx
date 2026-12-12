import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { Suspense } from "react";

import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { Providers } from "@/components/providers";

import "./globals.css";

// Inter is an open (OFL) font used as a stand-in for Airbnb's proprietary typeface.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "clonebnb — vacation rentals, cabins, beach houses & more",
  description: "clonebnb — demo project, not affiliated with Airbnb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: next-themes sets the theme class before React hydrates.
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      {/* bottom padding on mobile so the fixed tab bar never covers content */}
      <body className="flex min-h-full flex-col bg-background pb-[calc(4rem+env(safe-area-inset-bottom))] text-foreground md:pb-0">
        <Providers>
          {children}
          <Suspense fallback={null}>
            <MobileTabBar />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
