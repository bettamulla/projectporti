import type { Metadata } from "next";
import { Chivo_Mono } from "next/font/google";
import "./globals.css";

const mono = Chivo_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = { title: "Portfolio", description: "Your work, read and remembered." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={mono.variable}>
      <body>{children}</body>
    </html>
  );
}
