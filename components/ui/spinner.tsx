import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons-pro/core-solid-rounded";

interface SpinnerProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

function Spinner({ className, size = "md" }: SpinnerProps) {
  const sizeClasses = {
    sm: "h-3 w-3",
    md: "h-4 w-4",
    lg: "h-6 w-6",
  };

  return (
    <HugeiconsIcon
      icon={Loading03Icon}
      className={cn(
        "animate-spin text-muted-foreground",
        sizeClasses[size],
        className,
      )}
      strokeWidth={2}
    />
  );
}

export { Spinner };
