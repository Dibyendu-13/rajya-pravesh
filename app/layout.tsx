import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./live.css";
const title = "Rajya Pravesh: kya yeh state tumhe andar aane degi?", description = "Kisi bhi state mein ghusne ki wajah likho. 10 log approve karein toh andar, 10 reject karein toh deport.";
// Netlify provides the live address as URL during the build.
const site = (process.env.NETLIFY && process.env.URL) || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const metadata: Metadata = { metadataBase: new URL(site), title, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary_large_image" } };
export const viewport: Viewport = { themeColor: "#ffc91f" };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="hi-Latn"><body>{children}</body></html>; }
