import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scout | Competitor Intelligence",
  description: "Research competitors, explore Meta ads, and ask Gemini about your findings.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en"><body>{children}</body></html>;
}
