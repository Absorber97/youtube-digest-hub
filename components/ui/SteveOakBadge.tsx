"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";

function Avatar() {
  return (
    <div className="bg-white overflow-clip relative rounded-full shrink-0 size-[25px]">
      <Image
        alt="Steve Oak"
        src="/assets/Steve Oak.jpeg"
        fill
        className="object-cover"
        sizes="25px"
      />
    </div>
  );
}

export function SteveOakBadge() {
  const { playClick, playHover } = useSoundFeedback();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <motion.a
            href="http://forbiddentrust.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="fixed bottom-6 right-6 z-50 cursor-pointer"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.95 }}
            onHoverStart={() => playHover()}
            onClick={() => playClick()}
          />
        }
      >
        <div className="bg-black relative rounded-[30px]">
          <div
            aria-hidden="true"
            className="absolute border border-solid border-white inset-0 pointer-events-none rounded-[30px] shadow-[0px_3px_6px_0px_rgba(0,0,0,0.16),0px_8px_16px_0px_rgba(0,0,0,0.24)]"
          />
          <div className="flex items-center pl-4 pr-1.5 py-1.5 gap-1">
            <p className="font-sans font-normal leading-tight text-xs sm:text-sm text-white whitespace-nowrap">
              Steve Oak
            </p>
            <Avatar />
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" sideOffset={8}>
        Hey, I&apos;m the creator! Let&apos;s connect? 👋
      </TooltipContent>
    </Tooltip>
  );
}
