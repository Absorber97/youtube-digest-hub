"use client";

import Image from "next/image";
import { motion } from "motion/react";

interface CraftieHeaderProps {
  size?: "sm" | "md" | "lg" | "xl";
  showTitle?: boolean;
  className?: string;
}

export function CraftieHeader({
  size = "lg",
  showTitle = true,
  className,
}: CraftieHeaderProps) {
  const sizeConfig = {
    sm: { image: 56, title: "text-3xl", margin: "-ml-1" },
    md: { image: 72, title: "text-4xl", margin: "-ml-1.5" },
    lg: { image: 88, title: "text-5xl", margin: "-ml-2" },
    xl: { image: 104, title: "text-6xl", margin: "-ml-2.5" },
  };

  const config = sizeConfig[size];

  return (
    <motion.div
      layout
      className={`flex items-center justify-center ${className || ""}`}
      transition={{ layout: { type: "spring", stiffness: 200, damping: 25 } }}
    >
      <motion.div
        layout
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
      >
        <Image
          src="/assets/craftie.webp"
          alt="Craftie mascot"
          width={config.image}
          height={config.image}
          className="drop-shadow-lg"
          priority
        />
      </motion.div>
      {showTitle && (
        <motion.h2
          layout
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
          className={`${config.title} font-bold text-white ${config.margin}`}
        >
          Craftie
        </motion.h2>
      )}
    </motion.div>
  );
}
