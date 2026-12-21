"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { AdMediaType } from "@/lib/publicite-config";

interface AdVisualProps {
  src: string;
  mediaType: AdMediaType;
  alt: string;
  className?: string;
  /** true pour le premier visuel visible (chargement prioritaire). */
  priority?: boolean;
  /** Désactive les contrôles vidéo si la carte est entièrement cliquable. */
  clickable?: boolean;
  /** Affiche les contrôles natifs (utile si aucune redirection). */
  controls?: boolean;
}

/**
 * Visuel publicitaire : image ou vidéo.
 * - Aucune déformation : object-contain dans un conteneur dimensionné par le parent.
 * - Image : lazy-loading sauf prioritaire, décodage asynchrone.
 * - Vidéo : préchargement différé (source injectée uniquement à proximité du
 *   viewport), lecture en sourdine/boucle uniquement lorsqu'elle est visible et
 *   si l'utilisateur n'a pas demandé moins de mouvement.
 */
export function AdVisual({
  src,
  mediaType,
  alt,
  className,
  priority = false,
  clickable = false,
  controls = false,
}: AdVisualProps) {
  if (mediaType === "video") {
    return (
      <VideoVisual
        src={src}
        alt={alt}
        className={className}
        clickable={clickable}
        controls={controls}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      draggable={false}
      className={cn(
        "h-full w-full object-contain select-none",
        className
      )}
    />
  );
}

function VideoVisual({
  src,
  alt,
  className,
  clickable,
  controls,
}: {
  src: string;
  alt: string;
  className?: string;
  clickable?: boolean;
  controls?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      setIsVisible(true);
      return;
    }
    const loadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoad(true);
          loadObserver.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        setIsVisible(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.35 }
    );
    loadObserver.observe(el);
    visibilityObserver.observe(el);
    return () => {
      loadObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (reducedMotion || !isVisible) {
      video.pause();
      return;
    }
    if (shouldLoad) {
      video.muted = true;
      void video.play().catch(() => {
        // Lecture bloquée par le navigateur : le visuel reste affiché.
      });
    }
  }, [isVisible, reducedMotion, shouldLoad]);

  const showNativeControls = controls && !clickable;

  return (
    <div ref={containerRef} className="h-full w-full">
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload={shouldLoad ? "metadata" : "none"}
        aria-label={alt}
        controls={showNativeControls || reducedMotion}
        className={cn("h-full w-full object-contain", className)}
      >
        {shouldLoad ? <source src={src} /> : null}
      </video>
    </div>
  );
}
