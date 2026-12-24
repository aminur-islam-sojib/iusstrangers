import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IUSstrangers — University of Scholars",
  description:
    "Anonymous one-on-one chats for the University of Scholars community. No login or profile required.",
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
