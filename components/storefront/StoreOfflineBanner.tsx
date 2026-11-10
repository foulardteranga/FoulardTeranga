"use client";

import { useEffect } from "react";
import { colors } from "@/lib/theme/tokens";
import { Icon, ICONS } from "@/components/ui/Icon";
import { useStorefront } from "@/lib/store/useStorefront";

export function StoreOfflineBanner() {
  const offline = useStorefront((s) => s.offline);
  const setOffline = useStorefront((s) => s.setOffline);

  // État réseau réel : remplace l'ancien bouton de simulation de l'en-tête.
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    if (!navigator.onLine) sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [setOffline]);

  if (!offline) return null;

  return (
    <div
      role="status"
      style={{
        display: "flex", alignItems: "center", gap: 10, padding: "9px 16px",
        background: colors.ink, color: "#fff", fontSize: 13, fontWeight: 500,
        position: "sticky", top: 0, zIndex: 60,
      }}
    >
      <Icon path={ICONS.wifiOff} size={18} stroke={colors.gold} strokeWidth={1.8} />
      <span style={{ flex: 1 }}>
        Hors-ligne — catalogue &amp; panier consultables. Votre demande partira au retour du réseau.
      </span>
    </div>
  );
}
