import type { Metadata } from "next";
import "./globals.css";
import "./prs-design.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: "PRS Slide — AI Presentation Maker",
  description:
    "สร้างสไลด์การสอนระดับมืออาชีพด้วย AI เพียงพิมพ์หัวข้อแล้วดาวน์โหลด PowerPoint",
  keywords: ["สไลด์การสอน", "AI", "PowerPoint", "Presentation", "ครู", "การศึกษา"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai+Looped:wght@300;400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body className="antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}

