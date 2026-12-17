"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface OnboardingSpotlightProps {
  /**
   * CSS selector of the element to highlight.
   */
  targetSelector?: string;
  /**
   * When true, the spotlight is active and the overlay is shown.
   */
  isActive: boolean;
  /**
   * Padding around the highlighted element in pixels.
   * @default 8
   */
  padding?: number;
  /**
   * Border radius of the highlight ring in pixels.
   * @default 8
   */
  borderRadius?: number;
}

export function OnboardingSpotlight({
  targetSelector,
  isActive,
  padding = 8,
  borderRadius = 8,
}: OnboardingSpotlightProps) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);

  const updateRect = useCallback(() => {
    if (!targetSelector) {
      setRect(null);
      return;
    }
    const el =
      typeof document !== "undefined"
        ? document.querySelector<HTMLElement>(targetSelector)
        : null;
    targetRef.current = el ?? null;
    setRect(el ? el.getBoundingClientRect() : null);
  }, [targetSelector]);

  useEffect(() => {
    if (!isActive) {
      const timer = setTimeout(() => setRect(null), 0);
      return () => clearTimeout(timer);
    }
    const measureTimer = setTimeout(updateRect, 0);

    // Re-measure on scroll/resize to keep the highlight aligned
    window.addEventListener("scroll", updateRect, { passive: true });
    window.addEventListener("resize", updateRect, { passive: true });

    // Re-measure periodically for async-loaded content
    const intervalTimer = setInterval(updateRect, 500);

    return () => {
      window.removeEventListener("scroll", updateRect);
      window.removeEventListener("resize", updateRect);
      clearInterval(intervalTimer);
      clearTimeout(measureTimer);
    };
  }, [isActive, updateRect]);

  if (!isActive || !rect) return null;

  const { x, y, width, height } = rect;
  const p = padding;
  const br = borderRadius;

  // The "safe zone" rect (the hole in the overlay)
  const safeLeft = Math.max(0, x - p);
  const safeTop = Math.max(0, y - p);
  const safeWidth = width + p * 2;
  const safeHeight = height + p * 2;

  return (
    <>
      {/* Fixed overlay covering the entire viewport */}
      <div
        className={cn(
          "fixed inset-0 z-[1000] bg-black/50 pointer-events-none",
          "selection:bg-transparent selection:text-transparent"
        )}
        style={{
          "--spotlight-x": `${x}px` as string,
          "--spotlight-y": `${y}px` as string,
          "--spotlight-w": `${width}px` as string,
          "--spotlight-h": `${height}px` as string,
        } as React.CSSProperties}
      >
        {/* The cutout hole using CSS mask — shows the page through */}
        <div
          className="absolute inset-0 -m-[calc(100vh)] -ml-[calc(100vw)]"
          style={{
            maskImage:
              `radial-gradient(circle at var(--spotlight-x) var(--spotlight-y), transparent calc(var(--spotlight-w) / 2 + ${p}px), black calc(var(--spotlight-w) / 2 + ${p}px + 1px))`,
            WebkitMaskImage:
              `radial-gradient(circle at var(--spotlight-x) var(--spotlight-y), transparent calc(var(--spotlight-w) / 2 + ${p}px), black calc(var(--spotlight-w) / 2 + ${p}px + 1px))`,
            maskSize: "100% 100%",
            WebkitMaskSize: "100% 100%",
            pointerEvents: "none",
          }}
        />

        {/* Highlight ring around the element */}
        <div
          className="absolute z-[1001] pointer-events-none border-2 border-primary rounded-lg shadow-[0_0_0_2000px_rgba(0,0,0,0.4)]"
          style={{
            left: `${safeLeft}px`,
            top: `${safeTop}px`,
            width: `${safeWidth}px`,
            height: `${safeHeight}px`,
            borderRadius: `${br}px`,
            boxShadow: `0 0 0 2000px rgba(0, 0, 0, 0.45), 0 0 0 2px #22C55E`,
          }}
        />

        {/* Restore pointer events inside the safe zone so the user can interact */}
        <div
          className="absolute z-[1002]"
          style={{
            left: `${safeLeft}px`,
            top: `${safeTop}px`,
            width: `${safeWidth}px`,
            height: `${safeHeight}px`,
            borderRadius: `${br}px`,
            pointerEvents: "auto",
          }}
          aria-hidden="true"
        />
      </div>
    </>
  );
}
