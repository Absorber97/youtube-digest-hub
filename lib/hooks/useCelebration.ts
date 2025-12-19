import confetti from "canvas-confetti";

export function useCelebration() {
  const celebrate = () => {
    // Play magic sparkle sound
    const audio = new Audio("/sounds/celebration.mp3");
    audio.volume = 0.3;
    audio.play().catch(() => {});

    // Initial burst from center
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#FF6B6B", "#4ECDC4", "#FFE66D", "#95E1D3", "#F38181"],
    });

    // Second burst after 200ms from sides
    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ["#FF6B6B", "#4ECDC4", "#FFE66D"],
      });
      confetti({
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ["#95E1D3", "#F38181", "#FFE66D"],
      });
    }, 200);
  };

  return { celebrate };
}
