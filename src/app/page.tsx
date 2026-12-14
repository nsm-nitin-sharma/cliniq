"use client";

import { useState } from "react";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { VoiceAIShowcase } from "@/components/landing/VoiceAIShowcase";
import { FeaturesBento } from "@/components/landing/FeaturesBento";
import { PricingSection } from "@/components/landing/PricingSection";
import { FooterCTA } from "@/components/landing/FooterCTA";
import { AuthAndSearchModal } from "@/components/landing/AuthAndSearchModal";
import { QuincyFloatingCompanion } from "@/components/mascot/QuincyFloatingCompanion";

export default function HomePage() {
  const [modalMode, setModalMode] = useState<"google" | "demo" | null>(null);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onOpenAuthModal={setModalMode} />

      <main className="flex-1">
        <HeroSection onOpenAuthModal={setModalMode} />
        <VoiceAIShowcase />
        <FeaturesBento />
        <PricingSection onOpenAuthModal={setModalMode} />
      </main>

      <FooterCTA onOpenAuthModal={setModalMode} />

      <QuincyFloatingCompanion />
      <AuthAndSearchModal mode={modalMode} onClose={() => setModalMode(null)} />
    </div>
  );
}
