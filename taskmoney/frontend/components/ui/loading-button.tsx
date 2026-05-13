"use client";

import * as React from "react";
import { Check, Loader2 } from "lucide-react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LoadingButtonProps = ButtonProps & {
  loading?: boolean;
  success?: boolean;
  loadingText?: React.ReactNode;
};

export const LoadingButton = React.forwardRef<HTMLButtonElement, LoadingButtonProps>(
  ({ children, className, disabled, loading, success, loadingText, ...props }, ref) => {
    return (
      <Button
        ref={ref}
        className={cn(
          "transition-all active:scale-[0.98]",
          success && "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
          className
        )}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : success ? <Check className="h-4 w-4" /> : null}
        {loading ? loadingText ?? children : children}
      </Button>
    );
  }
);
LoadingButton.displayName = "LoadingButton";
