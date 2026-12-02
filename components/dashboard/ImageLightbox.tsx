"use client";

import { useEffect, useRef } from "react";
import { fonts } from "@/lib/theme/tokens";

export interface LightboxImage {
  src: string;
  alt: string;
  /** Légende affichée sous l'image (ex. « BANDEAU — Couleur : Camel »). */
  caption?: string;
}

/**
 * Visionneuse plein écran d'une image (photo produit d'une commande, photo du
 * modèle d'une commande personnalisée). Image entière, jamais recadrée.
 * Fermeture : croix, clic sur le fond, Échap — Échap est intercepté en phase
 * de capture pour ne pas fermer aussi le tiroir de détail situé dessous.
 */
export function ImageLightbox({ image, onClose }: { image: LightboxImage; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 75,
        background: "rgba(18,16,14,.88)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: "56px 16px 24px",
        animation: "ft-fade .16s ease",
      }}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Fermer l'image"
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          width: 44,
          height: 44,
          borderRadius: 999,
          border: "none",
          background: "rgba(255,255,255,.14)",
          color: "#fff",
          fontSize: 22,
          cursor: "pointer",
        }}
      >
        ×
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        alt={image.alt}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "min(100%, 900px)",
          maxHeight: "calc(100% - 48px)",
          objectFit: "contain",
          borderRadius: 10,
          background: "#fff",
          boxShadow: "0 12px 40px rgba(0,0,0,.35)",
        }}
      />
      {image.caption && (
        <p
          onClick={(e) => e.stopPropagation()}
          style={{ margin: 0, color: "#fff", font: `500 14px/1.4 ${fonts.ui}`, textAlign: "center", maxWidth: 600 }}
        >
          {image.caption}
        </p>
      )}
    </div>
  );
}
