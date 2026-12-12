import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Inter is an open (OFL) font used as a stand-in for Airbnb's proprietary typeface.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "clonebnb",
  description: "clonebnb — demo project, not affiliated with Airbnb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
