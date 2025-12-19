"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { useVisualModeOptional } from "@/lib/visual-mode";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";

interface HeroTaglineProps {
  hideIconsForIntro?: boolean;
}

export function HeroTagline({ hideIconsForIntro = false }: HeroTaglineProps) {
  const { playClick, playHover } = useSoundFeedback();
  const visualMode = useVisualModeOptional();
  const skipLayoutAnimations = visualMode?.isBasicMode ?? false;

  return (
    <div className="relative max-w-5xl w-full">
      <div
        className="w-full text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl leading-tight tracking-tight text-[#ffca7f]"
        style={{
          textShadow:
            "0px 7.982px 15.964px rgba(0,0,0,0.2), 0px 3.193px 6.386px rgba(0,0,0,0.16)",
        }}
      >
        <span className="font-handwritten">Turn </span>
        <span className="font-handwritten font-bold">YouTube</span>
        <span className="font-handwritten"> videos into SUPERPOWER </span>
        <span className="text-white flex justify-center md:inline-flex items-center gap-2 md:gap-3 font-handwritten">
          Craft Notes
          {!hideIconsForIntro && (
            <span>
              <span className="rotate-[7deg] inline-block">
                <Tooltip>
                  <TooltipTrigger render={<span />}>
                    {/* layoutId wrapper - NO animations here */}
                    <motion.div
                      layoutId={skipLayoutAnimations ? undefined : "craft-icon"}
                      className="inline-block"
                      transition={{
                        layout: {
                          type: "spring",
                          stiffness: 100,
                          damping: 20,
                          duration: 0.8,
                        },
                      }}
                      onLayoutAnimationStart={() =>
                        console.log(
                          "[HeroTagline] Craft icon layout animation START",
                        )
                      }
                      onLayoutAnimationComplete={() =>
                        console.log(
                          "[HeroTagline] Craft icon layout animation COMPLETE",
                        )
                      }
                    >
                      {/* Animated child - all animations go here */}
                      <motion.span
                        className="inline-block cursor-pointer"
                        animate={{
                          rotate: [-8, 8, -8],
                        }}
                        whileHover={{ scale: 1.15, rotate: 15 }}
                        whileTap={{ scale: 0.9 }}
                        onHoverStart={() => playHover()}
                        onClick={() => {
                          playClick();
                          window.location.href = "craftdocs://";
                        }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      >
                        <Image
                          src="/assets/craft-icon.png"
                          alt="Craft"
                          width={80}
                          height={80}
                          className="w-10 h-10 sm:w-12 sm:h-12 md:w-16 md:h-16 lg:w-20 lg:h-20 object-contain"
                        />
                      </motion.span>
                    </motion.div>
                  </TooltipTrigger>
                  <TooltipContent>Go to your Craft</TooltipContent>
                </Tooltip>
              </span>
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

export default HeroTagline;
