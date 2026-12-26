"use client";

import * as React from "react";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";
import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

type SemanticToastStyle = React.CSSProperties & {
  "--normal-bg": string;
  "--normal-text": string;
  "--normal-border": string;
  "--border-radius": string;
  "--success-bg": string;
  "--success-border": string;
  "--success-text": string;
  "--info-bg": string;
  "--info-border": string;
  "--info-text": string;
  "--warning-bg": string;
  "--warning-border": string;
  "--warning-text": string;
  "--error-bg": string;
  "--error-border": string;
  "--error-text": string;
};

const semanticToastStyle: SemanticToastStyle = {
  fontFamily: "var(--font-geist-sans)",
  "--normal-bg": "var(--card)",
  "--normal-text": "var(--card-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius)",
  "--success-bg": "var(--secondary)",
  "--success-border": "var(--primary)",
  "--success-text": "var(--secondary-foreground)",
  "--info-bg": "var(--card)",
  "--info-border": "var(--ring)",
  "--info-text": "var(--card-foreground)",
  "--warning-bg": "var(--accent)",
  "--warning-border": "var(--accent)",
  "--warning-text": "var(--accent-foreground)",
  "--error-bg": "var(--destructive)",
  "--error-border": "var(--destructive)",
  "--error-text": "var(--destructive-foreground)",
};

export function Toaster({
  className,
  position = "bottom-center",
  theme,
  offset = 24,
  mobileOffset = { bottom: 16, left: 16, right: 16 },
  richColors = true,
  style,
  toastOptions,
  ...props
}: ToasterProps) {
  const { resolvedTheme } = useTheme();

  return (
    <SonnerToaster
      {...props}
      className={cn("font-sans", className)}
      position={position}
      theme={theme ?? resolvedTheme}
      offset={offset}
      mobileOffset={mobileOffset}
      richColors={richColors}
      icons={{
        success: null,
        info: null,
        warning: null,
        error: null,
        loading: null,
        close: null,
      }}
      style={{ ...semanticToastStyle, ...style }}
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast: "font-sans",
          ...toastOptions?.classNames,
        },
      }}
    />
  );
}

export { toast } from "sonner";
