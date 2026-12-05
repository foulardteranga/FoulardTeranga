"use client";

import Link from "next/link";
import { fonts, colors } from "@/lib/theme/tokens";
import { storeColors } from "@/lib/theme/storefrontTheme";
import { Icon, ICONS } from "@/components/ui/Icon";
import { whatsappLink } from "@/lib/format";
import { orderWhatsappMessage } from "@/lib/storefront/whatsappOrder";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";
import type { Order } from "@/lib/data/types";
import type { OrderStatusEventView } from "@/lib/data/orders.server";

export function ConfirmView({
  order,
  events,
  whatsappPhone,
  shopName,
  origin,
}: {
  order: Order | null;
  events: OrderStatusEventView[];
  whatsappPhone?: string | null;
  shopName: string;
  origin: string;
}) {
  if (!order) {
    return (
      <div className="ft-store-page" style={{ maxWidth: 720, margin: "0 auto", textAlign: "center" }}>
        <p style={{ color: colors.muted, marginBottom: 12 }}>Commande introuvable.</p>
        <Link href="/catalogue" style={{ color: storeColors.primaryText, fontWeight: 600 }}>Découvrir la boutique →</Link>
      </div>
    );
  }

  return (
    <div className="ft-store-page" style={{ maxWidth: 720, margin: "0 auto" }}>
      <div className="ft-store-conf-pad" style={{ background: "#fff", border: "1px solid rgba(30,27,24,.08)", borderRadius: 16, textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: 999, background: "#E6F4EE", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
          <Icon path={ICONS.check} size={32} stroke={colors.success} strokeWidth={2} />
        </div>
        <h1 className="ft-store-h1" style={{ fontFamily: fonts.display, fontWeight: 600, margin: "0 0 8px", letterSpacing: "-.01em" }}>
          Demande envoyée !
        </h1>
        <p style={{ fontSize: 15, color: colors.muted, margin: "0 auto 6px", maxWidth: 420, lineHeight: 1.55 }}>
          Merci {order.client}. La gérante vous contactera très vite pour confirmer votre commande.
        </p>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, font: `600 13px ${fonts.ui}`, color: storeColors.primaryText, background: storeColors.primarySoft, padding: "6px 14px", borderRadius: 999, marginTop: 8 }}>
          Commande {order.id}
        </div>

        {/* Envoi WhatsApp : un tap, message prérempli avec la commande déjà enregistrée.
            Lien direct (geste de la cliente) — une ouverture automatique serait bloquée. */}
        {whatsappPhone && (
          <div style={{ marginTop: 24, paddingTop: 22, borderTop: "1px solid #EAE4D9" }}>
            <a
              href={whatsappLink(whatsappPhone, orderWhatsappMessage(order, { shopName, origin }))}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", maxWidth: 420, margin: "0 auto", minHeight: 52, padding: "0 20px", borderRadius: 10, background: colors.success, color: "#fff", font: `700 16px ${fonts.ui}` }}
            >
              <Icon path={ICONS.whatsapp} size={21} stroke="#fff" strokeWidth={1.75} />
              Envoyer ma commande sur WhatsApp
            </a>
            <p style={{ fontSize: 13, color: colors.muted, margin: "10px auto 0", maxWidth: 380, lineHeight: 1.5 }}>
              Facultatif — vos articles et le total sont déjà dans le message. La gérante vous répond plus vite.
            </p>
          </div>
        )}
      </div>

      <div style={{ background: "#fff", border: "1px solid rgba(30,27,24,.08)", borderRadius: 16, padding: "26px 28px", marginTop: 16 }}>
        <div style={{ font: `600 15px ${fonts.ui}`, marginBottom: 22 }}>Suivi de la demande</div>
        <OrderStatusTimeline status={order.status} events={events} />
      </div>

      <div style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
        <Link href="/compte" style={{ flex: 1, minWidth: 180, height: 50, border: `1.5px solid ${storeColors.primary}`, borderRadius: 10, background: "#fff", color: storeColors.primaryText, font: `600 15px ${fonts.ui}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          Voir mes commandes
        </Link>
      </div>
      <div style={{ textAlign: "center", marginTop: 16 }}>
        <Link href="/catalogue" style={{ font: `600 14px ${fonts.ui}`, color: storeColors.primaryText }}>
          Continuer mes achats →
        </Link>
      </div>
    </div>
  );
}
