"use client";

import { motion } from "motion/react";
import { useVisualModeOptional } from "@/lib/visual-mode";

interface DemoVideoSectionProps {
  videoId?: string;
  title?: string;
}

export function DemoVideoSection({
  videoId = "SBC5D6eqx1k",
  title = "See It In Action",
}: DemoVideoSectionProps) {
  const visualMode = useVisualModeOptional();
  const skipAnimations = visualMode?.isBasicMode ?? false;

  return (
    <section className="relative z-10 py-16 md:py-24 px-4">
      <div className="max-w-[800px] mx-auto">
        {title && (
          <h2 className="text-white text-2xl md:text-3xl font-semibold text-center mb-8">
            {title}
          </h2>
        )}
        <motion.div
          className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl"
          initial={skipAnimations ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}`}
            title="Demo Video"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute inset-0 w-full h-full border-0"
          />
        </motion.div>
      </div>
    </section>
  );
}
