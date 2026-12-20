import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PublicFooter } from "@/components/layout/footer";
import { PublicNavbar } from "@/components/layout/navbar";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "NUVYRA | Smart Waste Management",
    template: "%s | NUVYRA",
  },
  description:
    "A smarter way to request waste collection, track pickups, and support recycling in your community.",
  applicationName: "NUVYRA",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PublicNavbar />
        {children}
        <PublicFooter />
        <Toaster />
      </body>
    </html>
  );
}
