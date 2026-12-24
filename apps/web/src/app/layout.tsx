import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stranger Chat — Talk to one random stranger",
  description:
    "Anonymous 1-on-1 random text chat. No login, no profiles, temporary chats deleted when you leave.",
  manifest: "/manifest.json",
  icons: {
    icon: "/iusstraner.svg",
    apple: "/iusstraner.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: "resizes-content",
  themeColor: "#FFFAF8",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-brand-background text-brand-text antialiased">
        {children}
      </body>
    </html>
  );
}
