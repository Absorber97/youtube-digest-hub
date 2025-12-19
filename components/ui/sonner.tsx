"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  AlertCircleIcon,
  Alert02Icon,
  InformationCircleIcon,
} from "@hugeicons-pro/core-solid-rounded";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      position="bottom-right"
      closeButton
      icons={{
        success: (
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            className="size-5 text-emerald-500"
          />
        ),
        error: (
          <HugeiconsIcon
            icon={AlertCircleIcon}
            className="size-5 text-red-500"
          />
        ),
        warning: (
          <HugeiconsIcon icon={Alert02Icon} className="size-5 text-amber-500" />
        ),
        info: (
          <HugeiconsIcon
            icon={InformationCircleIcon}
            className="size-5 text-blue-500"
          />
        ),
      }}
      toastOptions={{
        classNames: {
          toast:
            "group toast bg-background/80 backdrop-blur-xl text-foreground border-white/10 shadow-2xl rounded-full",
          description: "text-muted-foreground",
          actionButton: "bg-primary text-primary-foreground rounded-full",
          cancelButton: "bg-muted text-muted-foreground rounded-full",
          success: "border-emerald-500/20 bg-emerald-950/80",
          error: "border-red-500/20 bg-red-950/80",
          warning: "border-amber-500/20 bg-amber-950/80",
          info: "border-blue-500/20 bg-blue-950/80",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
