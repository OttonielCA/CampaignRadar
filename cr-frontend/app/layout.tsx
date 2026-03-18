import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { AppProvider } from "@/context/AppContext";
import { ToastProvider } from "@/components/ui/Toast";
import Sidebar from "@/components/sidebar/Sidebar";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Campaign Radar",
  description: "Campaign Intelligence Dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} bg-terminal-bg text-white font-sans text-sm antialiased flex h-screen overflow-hidden`}
      >
        <AppProvider>
          <ToastProvider>
            <Sidebar />
            <main className="flex-1 overflow-auto">{children}</main>
          </ToastProvider>
        </AppProvider>
        <div className="scan-lines" aria-hidden="true" />
      </body>
    </html>
  );
}
