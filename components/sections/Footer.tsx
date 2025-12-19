"use client";

import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  NewTwitterIcon,
  GithubIcon,
  Linkedin01Icon,
  YoutubeIcon,
} from "@hugeicons-pro/core-solid-rounded";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";

const socialLinks = [
  {
    icon: NewTwitterIcon,
    href: "https://x.com/ForbiddenSteve",
    label: "X/Twitter",
  },
  { icon: GithubIcon, href: "https://github.com/Absorber97", label: "GitHub" },
  {
    icon: Linkedin01Icon,
    href: "https://www.linkedin.com/in/whoisoak/",
    label: "LinkedIn",
  },
  {
    icon: YoutubeIcon,
    href: "https://www.youtube.com/@notforbiddensteve",
    label: "YouTube",
  },
];

export function Footer() {
  const { playClick, playHover } = useSoundFeedback();

  return (
    <footer className="relative w-full below-fold">
      <div className="max-w-5xl 2xl:max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 py-16 md:py-24">
        <div className="text-center space-y-4 sm:space-y-6">
          {/* Social Links */}
          <div className="flex justify-center items-center gap-3 sm:gap-4 md:gap-5">
            {socialLinks.map((social) => (
              <motion.a
                key={social.label}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                className="text-white/50 hover:text-white transition-colors p-2"
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.95 }}
                onHoverStart={() => playHover()}
                onClick={() => playClick()}
              >
                <HugeiconsIcon
                  icon={social.icon}
                  className="size-5 sm:size-6"
                />
              </motion.a>
            ))}
          </div>

          <p className="text-white/60">Made with Passion 🔥 from SF Bay Area</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
