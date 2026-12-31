import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "هحاول تاني | متابعة المهام اليومية",
  description: "منصة عربية لمتابعة المهام اليومية للطلاب",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className="h-full antialiased">
      <body className="min-h-full bg-white text-zinc-900 flex flex-col">
        {children}
      </body>
    </html>
  );
}
