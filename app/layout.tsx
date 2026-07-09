import type { Metadata } from "next";
import Script from "next/script";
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
    <html lang="th" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700;800&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
        <Script id="prs-theme" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('prs-theme');if(t!=='light'&&t!=='dusk'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dusk':'light'}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t==='dusk'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}`}
        </Script>
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
