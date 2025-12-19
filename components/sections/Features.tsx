"use client";

import { useRef, useState, useEffect } from "react";
import Image from "next/image";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Tick01Icon,
  FlashIcon,
  LockIcon,
  ViewIcon,
  GiftIcon,
} from "@hugeicons-pro/core-solid-rounded";
import {
  motion,
  useMotionValue,
  useAnimationFrame,
  useMotionValueEvent,
  animate,
  MotionValue,
} from "motion/react";
import { cn } from "@/lib/utils";
import { useVisualModeOptional } from "@/lib/visual-mode";

interface FeatureCardProps {
  title: string;
  tagline: string;
  badge: string;
  keyPoints: string[];
  videoSrc: string;
  fallbackSrc: string;
}

function FeatureCard({
  title,
  tagline,
  badge,
  keyPoints,
  videoSrc,
  fallbackSrc,
}: FeatureCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [videoError, setVideoError] = useState(false);
  const visualMode = useVisualModeOptional();
  // Default to true (show image) when context not ready - safer for SSR
  const isBasicMode = visualMode?.isBasicMode ?? true;

  // Play/pause video based on visibility (battery-friendly) - skip in basic mode
  useEffect(() => {
    if (isBasicMode) return;
    
    const video = videoRef.current;
    if (!video) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: 0.3 },
    );

    observer.observe(video);
    return () => observer.disconnect();
  }, [isBasicMode]);

  const calculateTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current) return { rotateX: 0, rotateY: 0 };

    const rect = cardRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const xPercent = x / rect.width;
    const yPercent = y / rect.height;

    const maxTilt = 15;

    return {
      rotateX: maxTilt * (0.5 - yPercent),
      rotateY: maxTilt * (xPercent - 0.5),
    };
  };

  return (
    <motion.div
      ref={cardRef}
      style={{
        transformPerspective: isBasicMode ? undefined : 500,
        willChange: isBasicMode ? undefined : "transform",
        rotateX: isBasicMode ? 0 : tilt.rotateX,
        rotateY: isBasicMode ? 0 : tilt.rotateY,
      }}
      onPointerMove={(e) => {
        if (isBasicMode) return;
        const tilt = calculateTilt(e);
        setTilt(tilt);
      }}
      onPointerLeave={() => {
        if (isBasicMode) return;
        setTilt({ rotateX: 0, rotateY: 0 });
      }}
      className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-[32px] overflow-hidden flex flex-col hover:bg-white/[0.08] transition-all duration-300 hover:border-white/20 h-full"
    >
      {/* Video with fallback - static image in basic mode or on error */}
      <div className="w-full overflow-hidden bg-white/5 transform-gpu flex-shrink-0 relative aspect-[4/3]">
        {!isBasicMode && !videoError && (
          <video
            ref={videoRef}
            src={videoSrc}
            poster={fallbackSrc}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
            className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
          />
        )}
        {(isBasicMode || videoError) && (
          <Image
            src={fallbackSrc}
            alt={title}
            fill
            priority
            unoptimized
            draggable={false}
            className="object-cover select-none pointer-events-none"
            sizes="(max-width: 768px) 100vw, 400px"
          />
        )}
      </div>

      {/* Content */}
      <div className="p-6 sm:p-8 flex flex-col gap-5 flex-grow">
        {/* Badge */}
        <div className="inline-flex">
          <span className="flex items-center gap-2 px-3 py-1.5 bg-[#ffca7f]/20 border border-[#ffca7f]/30 rounded-full text-[#ffca7f] text-sm uppercase tracking-wider">
            {badge === "Speed" && (
              <HugeiconsIcon icon={FlashIcon} className="w-4 h-4" />
            )}
            {badge === "Privacy" && (
              <HugeiconsIcon icon={LockIcon} className="w-4 h-4" />
            )}
            {badge === "Transparency" && (
              <HugeiconsIcon icon={ViewIcon} className="w-4 h-4" />
            )}
            {badge === "Free" && (
              <HugeiconsIcon icon={GiftIcon} className="w-4 h-4" />
            )}
            {badge}
          </span>
        </div>

        {/* Title and Tagline */}
        <div className="space-y-2">
          <h3 className="text-white text-xl font-semibold">{title}</h3>
          <p className="text-[#ffca7f]/90 italic text-sm sm:text-base">
            {tagline}
          </p>
        </div>

        {/* Key Points */}
        <ul className="space-y-3">
          {keyPoints.map((point, index) => (
            <li key={index} className="flex gap-3 items-start group">
              <div className="mt-0.5 shrink-0 w-5 h-5 rounded-full bg-[#ffca7f]/20 flex items-center justify-center group-hover:bg-[#ffca7f]/30 transition-colors">
                <HugeiconsIcon
                  icon={Tick01Icon}
                  className="w-3 h-3 text-[#ffca7f]"
                  strokeWidth={3}
                />
              </div>
              <span className="text-white/80 text-sm sm:text-base leading-relaxed">
                {point}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

function CarouselPagination({
  x,
  cardWidth,
  maxScroll,
  isBasicMode,
  onPageChange,
}: {
  x: MotionValue<number>;
  cardWidth: number;
  maxScroll: number;
  isBasicMode: boolean;
  onPageChange: (index: number) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  useMotionValueEvent(x, "change", (latest) => {
    if (cardWidth <= 0) return;
    
    if (isBasicMode) {
      // Basic mode: calculate based on scroll progress
      const progress = Math.abs(latest) / maxScroll;
      const newIndex = Math.min(3, Math.floor(progress * 4));
      if (newIndex !== activeIndex) setActiveIndex(newIndex);
    } else {
      // Pro mode: modulo-based for infinite scroll
      const totalWidth = cardWidth * 4;
      const normalizedX = Math.abs(latest) % totalWidth;
      const newIndex = Math.floor(normalizedX / cardWidth) % 4;
      if (newIndex !== activeIndex) setActiveIndex(newIndex);
    }
  });

  return (
    <div className="flex justify-center mt-8">
      <div className="flex gap-2 px-4 py-3 bg-white/5 backdrop-blur-sm border border-white/10 rounded-full">
        {[0, 1, 2, 3].map((i) => (
          <motion.button
            key={i}
            onClick={() => onPageChange(i)}
            aria-label={`Go to feature ${i + 1}`}
            className={cn(
              "rounded-full transition-colors",
              activeIndex === i
                ? "bg-[#ffca7f] w-8 h-3"
                : "bg-white/30 hover:bg-white/50 w-3 h-3",
            )}
            layout
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        ))}
      </div>
    </div>
  );
}

const features = [
  {
    title: "Keep Up With Everything",
    tagline: "There's always another video. Now there's a better way.",
    badge: "Speed",
    keyPoints: [
      "YouTube Shorts to 4-hour deep dives. All of them.",
      "TLDR, timestamps, action items - structured, searchable, yours.",
      "Watch what matters. Read the rest. Simple as that.",
    ],
    videoSrc: "/videos/feature-speed.mp4",
    fallbackSrc: "/fallbacks/feature-speed.webp",
  },
  {
    title: "Completely Free",
    tagline: "No catch. No tricks. Just beautiful notes.",
    badge: "Free",
    keyPoints: [
      "110+ languages. Structured sections. Beautiful Craft formatting.",
      "Some limits during busy times (proxy servers, you know). Plenty for most.",
      "Every video deserves great notes. Your wallet stays happy.",
    ],
    videoSrc: "/videos/feature-free.mp4",
    fallbackSrc: "/fallbacks/feature-free.webp",
  },
  {
    title: "Built for This. Only This.",
    tagline: "Not another chatbot. A purpose-built companion.",
    badge: "Transparency",
    keyPoints: [
      "Generic AI oversummarizes. Craftie preserves what actually matters.",
      "Watch every step unfold - from transcript to summary to Craft. No black boxes.",
      "Cost breakdown after each run. Know what you used, plan what's next.",
    ],
    videoSrc: "/videos/feature-transparency.mp4",
    fallbackSrc: "/fallbacks/feature-transparency.webp",
  },
  {
    title: "What Happens Here, Stays... Nowhere",
    tagline: "No accounts. No tracking. Pinky promise.",
    badge: "Privacy",
    keyPoints: [
      "Nothing is stored. Like, literally nothing. Zero. Zilch.",
      "Paste a link, get your notes, done. Craftie forgets you existed (in a good way!).",
      "Your videos stay between you, YouTube, and your AI. BFFs only.",
    ],
    videoSrc: "/videos/feature-privacy.mp4",
    fallbackSrc: "/fallbacks/feature-privacy.webp",
  },
];

export function Features() {
  const [maxHeight, setMaxHeight] = useState<number>(0);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [isDragging, setIsDragging] = useState(false);
  const [cardWidth, setCardWidth] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const isInitialized = useRef(false);
  
  // Visual mode - bounded scroll in basic mode
  const visualMode = useVisualModeOptional();
  const isBasicMode = visualMode?.isBasicMode ?? false;
  
  // Calculate max scroll for basic mode (total content - visible width)
  const totalContentWidth = cardWidth * features.length;
  const maxScroll = Math.max(0, totalContentWidth - containerWidth);
  
  // Reset initialization when mode changes
  useEffect(() => {
    isInitialized.current = false;
  }, [isBasicMode]);

  useEffect(() => {
    const calculateMaxHeight = () => {
      const heights = cardRefs.current.map((ref) => ref?.offsetHeight || 0);
      const max = Math.max(...heights);
      setMaxHeight(max);
    };

    const timer = setTimeout(calculateMaxHeight, 100);
    window.addEventListener("resize", calculateMaxHeight);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", calculateMaxHeight);
    };
  }, []);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        const card = containerRef.current.querySelector(
          "div[data-card]",
        ) as HTMLElement;
        if (card) {
          setCardWidth(card.offsetWidth);
        }
      }
      if (wrapperRef.current) {
        setContainerWidth(wrapperRef.current.offsetWidth);
      }
    };

    const timer = setTimeout(updateWidth, 100);
    window.addEventListener("resize", updateWidth);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", updateWidth);
    };
  }, []);

  // Initialize position - start at 0 for basic mode, middle set for pro mode
  useEffect(() => {
    if (cardWidth > 0 && !isInitialized.current) {
      if (isBasicMode) {
        x.set(0); // Basic mode: start at first card
      } else {
        const totalWidth = cardWidth * 4;
        x.set(-totalWidth); // Pro mode: start at middle set for infinite scroll
      }
      isInitialized.current = true;
    }
  }, [cardWidth, x, isBasicMode]);

  // Track loop-back animation state for basic mode
  const isLoopingBack = useRef(false);

  // Unified auto-scroll with useAnimationFrame
  useAnimationFrame((t, delta) => {
    if (!isDragging && cardWidth > 0 && isInitialized.current) {
      if (isBasicMode) {
        // Basic mode: smooth continuous scroll with loop-back
        if (isLoopingBack.current || maxScroll <= 0) return;
        
        const speed = 30; // slower for basic mode
        const currentX = x.get();
        const newX = currentX - (delta / 1000) * speed;
        
        // If reached end, smoothly animate back to start
        if (Math.abs(newX) >= maxScroll) {
          isLoopingBack.current = true;
          animate(x, 0, {
            type: "tween",
            duration: 0.8,
            ease: "easeInOut",
            onComplete: () => {
              // Pause before restarting scroll
              setTimeout(() => {
                isLoopingBack.current = false;
              }, 1500);
            },
          });
        } else {
          x.set(newX);
        }
      } else {
        // Pro mode: continuous auto-scroll with infinite loop
        const speed = 50; // pixels per second
        const newX = x.get() - (delta / 1000) * speed;

        // Bidirectional wrap for seamless infinite scroll
        const totalWidth = cardWidth * 4; // 4 original cards
        if (newX <= -totalWidth * 2) {
          x.set(newX + totalWidth);
        } else if (newX >= 0) {
          x.set(newX - totalWidth);
        } else {
          x.set(newX);
        }
      }
    }
  });

  const gotoPage = (index: number) => {
    if (cardWidth <= 0) return;
    
    if (isBasicMode) {
      // Basic mode: scroll to proportional position
      const targetX = -((index / 3) * maxScroll);
      animate(x, targetX, { type: "spring", stiffness: 300, damping: 30 });
    } else {
      // Pro mode: target middle set position for the given index
      const totalWidth = cardWidth * 4;
      const targetX = -(totalWidth + index * cardWidth);
      animate(x, targetX, { type: "spring", stiffness: 300, damping: 30 });
    }
  };

  // Triple the features for seamless infinite scroll (pro mode only)
  const infiniteFeatures = [...features, ...features, ...features];
  const displayFeatures = isBasicMode ? features : infiniteFeatures;

  return (
    <section className="w-full py-16 sm:py-24 px-4 sm:px-6 lg:px-12 overflow-hidden below-fold">
      <div className="mx-auto max-w-7xl">
        <div ref={wrapperRef} className="relative">
          <motion.div
            ref={containerRef}
            className="flex cursor-grab active:cursor-grabbing"
            style={{ x }}
            drag="x"
            dragConstraints={isBasicMode 
              ? { left: -maxScroll, right: 0 }
              : { left: -Infinity, right: Infinity }
            }
            dragElastic={isBasicMode ? 0.1 : 0}
            dragTransition={{ power: 0.2, timeConstant: 200 }}
            onDragStart={() => setIsDragging(true)}
            onDragEnd={() => {
              setIsDragging(false);
              if (cardWidth > 0 && isInitialized.current) {
                const currentX = x.get();
                
                if (isBasicMode) {
                  // Basic mode: snap to position, clamped to maxScroll
                  const clampedX = Math.max(-maxScroll, Math.min(0, currentX));
                  animate(x, clampedX, { type: "spring", stiffness: 300, damping: 30 });
                } else {
                  // Pro mode: bidirectional wrap after drag
                  const totalWidth = cardWidth * 4;
                  if (currentX <= -totalWidth * 2) {
                    x.set(currentX + totalWidth);
                  } else if (currentX >= 0) {
                    x.set(currentX - totalWidth);
                  }
                }
              }
            }}
            onWheel={(e) => {
              e.preventDefault();
              if (cardWidth > 0 && isInitialized.current) {
                const newX = x.get() - e.deltaX - e.deltaY;
                
                if (isBasicMode) {
                  // Basic mode: bounded scroll clamped to maxScroll
                  const clampedX = Math.max(-maxScroll, Math.min(0, newX));
                  x.set(clampedX);
                } else {
                  // Pro mode: bidirectional wrap for wheel scroll
                  const totalWidth = cardWidth * 4;
                  if (newX <= -totalWidth * 2) {
                    x.set(newX + totalWidth);
                  } else if (newX >= 0) {
                    x.set(newX - totalWidth);
                  } else {
                    x.set(newX);
                  }
                }
              }
            }}
          >
            {displayFeatures.map((feature, index) => (
              <div
                key={index}
                data-card
                className="w-[90vw] sm:w-[70vw] md:w-[450px] lg:w-[500px] xl:w-[540px] flex-shrink-0 px-4 sm:px-6"
              >
                <div
                  ref={(el) => {
                    if (index < features.length) {
                      cardRefs.current[index] = el;
                    }
                  }}
                  style={{
                    minHeight: maxHeight > 0 ? `${maxHeight}px` : "auto",
                  }}
                  className="h-full"
                >
                  <FeatureCard
                    title={feature.title}
                    tagline={feature.tagline}
                    badge={feature.badge}
                    keyPoints={feature.keyPoints}
                    videoSrc={feature.videoSrc}
                    fallbackSrc={feature.fallbackSrc}
                  />
                </div>
              </div>
            ))}
          </motion.div>

          {/* Pagination dots */}
          {cardWidth > 0 && (
            <CarouselPagination
              x={x}
              cardWidth={cardWidth}
              maxScroll={maxScroll}
              isBasicMode={isBasicMode}
              onPageChange={gotoPage}
            />
          )}
        </div>
      </div>
    </section>
  );
}

export default Features;
