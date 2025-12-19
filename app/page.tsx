"use client";

import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { AnimatePresence, LayoutGroup } from "motion/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useVisualModeOptional } from "@/lib/visual-mode";
// Dynamic import for IntroScreen - SSR disabled since it's animation-heavy
const IntroScreen = dynamic(
  () => import("@/components/intro/IntroScreen").then((mod) => mod.IntroScreen),
  { ssr: false },
);
import { HeroSection } from "@/components/hero";
import { useSoundPreloader } from "@/hooks/useSoundPreloader";

// Dynamic imports for below-the-fold components - reduces initial bundle
const Features = dynamic(() =>
  import("@/components/sections/Features").then((mod) => mod.Features),
);

const DemoVideoSection = dynamic(() =>
  import("@/components/sections/DemoVideoSection").then((mod) => mod.DemoVideoSection),
);

const FAQ = dynamic(() =>
  import("@/components/sections/FAQ").then((mod) => mod.FAQ),
);

const Footer = dynamic(() =>
  import("@/components/sections/Footer").then((mod) => mod.Footer),
);

const SteveOakBadge = dynamic(() =>
  import("@/components/ui/SteveOakBadge").then((mod) => mod.SteveOakBadge),
);

export default function Home() {
  const visualMode = useVisualModeOptional();
  const [showIntro, setShowIntro] = useState(() => !visualMode?.isBasicMode);
  const [showWelcome, setShowWelcome] = useState(false);
  const { unlockAudio } = useSoundPreloader();

  const handleIntroComplete = useCallback(() => {
    console.log("[Page] handleIntroComplete called, setting showIntro=false");
    unlockAudio(); // Unlock Web Audio on button click
    setShowIntro(false);
    // Trigger welcome message after logo arrives at header
    setTimeout(() => {
      console.log("[Page] Setting showWelcome=true");
      setShowWelcome(true);
    }, 100);
  }, [unlockAudio]);

  // Debug logging
  console.log(
    "[Page] Render - showIntro:",
    showIntro,
    "showWelcome:",
    showWelcome,
  );

  return (
    <TooltipProvider>
      <LayoutGroup>
        <main className="relative min-h-screen bg-[#141425]">
          {/* Top Background Image - Optimized with WebP + blur placeholder */}
          <div className="absolute top-0 left-0 w-full z-0">
            <Image
              src="/assets/hero-bg.webp"
              alt=""
              width={1280}
              height={1204}
              className="w-full h-auto opacity-80 md:opacity-100"
              priority
              sizes="100vw"
              quality={80}
              placeholder="blur"
              blurDataURL="data:image/webp;base64,UklGRlYAAABXRUJQVlA4IEoAAADQAQCdASoIAAYAAUAmJYgCdAEO/hfMAAAudY8P/g+//5+rh/8Hx/8fyfa//5/3k9b/87q//z/PL/u/2L9qP93/dT1I/2H7gfsh/WIAAAA="
            />
          </div>

          {/* Bottom Background Image - Optimized with WebP + blur placeholder */}
          <div className="absolute bottom-0 left-0 w-full z-0">
            <Image
              src="/assets/footer-bg.webp"
              alt=""
              width={1280}
              height={788}
              className="w-full h-auto opacity-80 md:opacity-100"
              sizes="100vw"
              quality={80}
              placeholder="blur"
              blurDataURL="data:image/webp;base64,UklGRlYAAABXRUJQVlA4IEoAAADQAQCdASoIAAUAAUAmJYgCdAEO/hPsAAAu0X8P/hGH/5+tR/8H2f8f2//5/3m9cv86qn/z/PM/u/2T9q/93/aP1e/2H7gfsh/VIAAAA=="
            />
          </div>

          {/* Main App - ALWAYS RENDERED (visible behind overlay) */}
          <div className="relative z-10">
            <HeroSection
              showWelcome={showWelcome}
              hideLogoForIntro={showIntro}
            />
            <DemoVideoSection />
            <Features />
            <FAQ />
            <Footer />
          </div>

          {/* Intro Overlay - ON TOP with backdrop blur - Skip entirely in basic mode */}
          <AnimatePresence mode="wait">
            {showIntro && !visualMode?.isBasicMode && (
              <IntroScreen key="intro" onComplete={handleIntroComplete} />
            )}
          </AnimatePresence>
        </main>
      </LayoutGroup>

      {/* Bottom Right Badge */}
      <SteveOakBadge />
    </TooltipProvider>
  );
}
