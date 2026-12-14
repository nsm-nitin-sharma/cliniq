import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cliniq — The Operating System for Modern Clinics",
  description:
    "Enterprise clinic management, zero-double-booking Razorpay appointments, live waiting room TV queue, patient EHR, and voice-activated Agentic AI.",
  keywords: [
    "clinic management software",
    "doctor appointment booking",
    "medical voice AI",
    "waiting room queue display",
    "patient EHR",
    "Cliniq",
  ],
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f8f9fa] text-[#0f172a] selection:bg-[#0f766e]/15 selection:text-[#0f766e]">
        {children}
      </body>
    </html>
  );
}
