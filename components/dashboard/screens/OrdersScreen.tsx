"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { colors, fonts } from "@/lib/theme/tokens";
import { Icon, ICONS } from "@/components/ui/Icon";
import { statusMeta } from "@/lib/data/orderStatus";
import { initials, money, whatsappLink } from "@/lib/format";
import { useBackoffice } from "@/lib/store/useBackoffice";
import { storefrontOrigin } from "@/lib/storefront/origin";
import {
  confirmOrder, rejectOrder, updateOrder, markPreparing, markDelivered, getOrderStatusHistoryAction,
  archiveOrder, restoreOrder, deleteOrderPermanently,
} from "@/lib/orders/actions";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";
import { CustomOrderModal } from "@/components/orders/CustomOrderModal";
import { ImageLightbox, type LightboxImage } from "@/components/dashboard/ImageLightbox";
import { PAYMENT_LABELS } from "@/lib/payments/labels";
import type { OrderStatusEventView } from "@/lib/data/orders.server";
import type { Order, OrderStatus } from "@/lib/data/types";
import { ORDER_FILTERS, filterOrders, initialFilterKey, pickSelectedOrder } from "@/lib/data/orderSelection";


export function OrdersScreen({ orders, initialSel }: { orders: Order[]; initialSel?: string }) {
  const [filter, setFilter] = useState<string>(() => initialFilterKey(orders, initialSel));
  const [selId, setSelId] = useState<string | null>(initialSel ?? null);
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  // Tiroir de détail en largeur mobile (le panneau latéral n'existe qu'en bureau).
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  const showToast = useBackoffice((s) => s.showToast);

  const list = filterOrders(orders, filter);
  // Jamais une commande hors du filtre actif (filtre vide → pas de panneau de détail).
  const selected: Order | undefined = pickSelectedOrder(list, selId);

  function openOrder(id: string) {
    setSelId(id);
    setDrawerOpen(true);
  }

  // Tiroir ouvert : focus sur « Fermer », Échap pour fermer — sauf si une
  // fenêtre (modifier / archiver / supprimer) est ouverte par-dessus.
  const modalOpen = editing || archiving || deleting;
  useEffect(() => {
    if (!drawerOpen) return;
    drawerCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !modalOpen) setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen, modalOpen]);

  const detail = selected ? (
    <OrderDetail
      order={selected}
      status={selected.status}
      historyVersion={historyVersion}
      onValidate={async () => {
        const result = await confirmOrder(selected.id);
        if (!result.ok) { showToast(result.error, "error"); return; }
        showToast("Commande validée — stock déduit", "success");
        setHistoryVersion((v) => v + 1);
      }}
      onRefuse={async () => {
        const result = await rejectOrder(selected.id);
        if (!result.ok) { showToast(result.error, "error"); return; }
        showToast("Commande refusée", "error");
        setHistoryVersion((v) => v + 1);
      }}
      onMarkPreparing={async () => {
        const result = await markPreparing(selected.id);
        if (!result.ok) { showToast(result.error, "error"); return; }
        showToast("Commande en préparation", "success");
        setHistoryVersion((v) => v + 1);
      }}
      onMarkDelivered={async () => {
        const result = await markDelivered(selected.id);
        if (!result.ok) { showToast(result.error, "error"); return; }
        showToast("Commande marquée livrée", "success");
        setHistoryVersion((v) => v + 1);
      }}
      onEdit={() => setEditing(true)}
      onArchive={() => setArchiving(true)}
      onRestore={async () => {
        const result = await restoreOrder(selected.id);
        if (!result.ok) { showToast(result.error, "error"); return; }
        showToast("Commande restaurée", "success");
        setHistoryVersion((v) => v + 1);
      }}
      onDelete={() => setDeleting(true)}
    />
  ) : null;

  const count = (st: OrderStatus | null) =>
    st === null ? orders.filter((o) => o.status !== "archivee").length : orders.filter((o) => o.status === st).length;

  return (
    <div className="ft-pad">
      {/* rappel de règle + action principale */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <p
          style={{
            flex: 1,
            minWidth: 0,
            margin: 0,
            display: "flex",
            alignItems: "flex-start",
            gap: 7,
            font: `500 12.5px/1.4 ${fonts.ui}`,
            color: colors.muted,
          }}
        >
          <Icon path={ICONS.info} size={15} stroke={colors.muted} strokeWidth={1.8} style={{ flex: "none", marginTop: 1 }} />
          <span>
            Le stock n&apos;est déduit qu&apos;à la{" "}
            <strong style={{ color: colors.ink, fontWeight: 600 }}>validation</strong>.
          </span>
        </p>
        <button
          type="button"
          onClick={() => setCreatingCustom(true)}
          className="ft-primary-btn"
          style={{
            flex: "none",
            height: 40,
            padding: "0 14px",
            borderRadius: 999,
            border: "none",
            background: colors.primary,
            color: "#fff",
            font: `600 13px ${fonts.ui}`,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            whiteSpace: "nowrap",
          }}
        >
          <Icon path={ICONS.plus} size={15} stroke="#fff" strokeWidth={2.2} />
          <span className="ft-desktop-only">Commande personnalisée</span>
          <span className="ft-mobile-only">Personnalisée</span>
        </button>
      </div>

      {/* filtres par statut : une ligne, défilante sur mobile */}
      <div className="ft-status-tabs" role="group" aria-label="Filtrer les commandes par statut">
        {ORDER_FILTERS.map((f) => {
          const on = filter === f[0];
          const c = count(f[2]);
          const secondary = f[0] === "refusee" || f[0] === "archivees";
          // « À valider » = file d'actions : son compteur ressort tant qu'il reste des commandes.
          const urgent = f[0] === "toValidate" && c > 0 && !on;
          return (
            <button
              key={f[0]}
              type="button"
              aria-pressed={on}
              data-secondary={secondary || undefined}
              onClick={() => {
                setFilter(f[0]);
                setSelId(null);
              }}
              style={{
                flex: "none",
                height: 40,
                padding: c > 0 ? "0 8px 0 14px" : "0 14px",
                borderRadius: 999,
                font: `600 13px ${fonts.ui}`,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: `1px solid ${on ? colors.primary : colors.borderSoft}`,
                background: on ? colors.primary : colors.surface,
                color: on ? "#fff" : secondary ? colors.muted : colors.ink,
                display: "flex",
                alignItems: "center",
                gap: 7,
                transition: "background-color .15s ease, border-color .15s ease, color .15s ease",
              }}
            >
              {f[1]}
              {c > 0 && (
                <span
                  aria-label={`${c} commande${c > 1 ? "s" : ""}`}
                  style={{
                    minWidth: 22,
                    height: 22,
                    padding: "0 7px",
                    borderRadius: 999,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    font: `600 11.5px ${fonts.ui}`,
                    background: on ? "rgba(255,255,255,.2)" : urgent ? colors.bgWarning : colors.faintLine,
                    color: on ? "#fff" : urgent ? colors.fgWarning : colors.muted,
                  }}
                >
                  {c}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="ft-orders-cols">
        {/* list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {list.length === 0 ? (
            <div
              style={{
                background: "#fff",
                border: "1px solid rgba(30,27,24,.08)",
                borderRadius: 14,
                textAlign: "center",
                padding: "50px 24px",
                color: colors.muted,
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 13,
                  background: "#F1ECE2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 12px",
                }}
              >
                <Icon path={ICONS.check} size={24} stroke="#B6AEA1" strokeWidth={1.6} />
              </div>
              <div style={{ fontWeight: 600, color: colors.ink, marginBottom: 4 }}>Rien par ici</div>
              <div style={{ fontSize: 13 }}>Aucune commande dans ce statut.</div>
            </div>
          ) : (
            list.map((o) => {
              const st = statusMeta[o.status];
              return (
                <div
                  key={o.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openOrder(o.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openOrder(o.id);
                    }
                  }}
                  style={{
                    background: "#fff",
                    border: `1.5px solid ${selected?.id === o.id ? colors.primary : "rgba(30,27,24,.08)"}`,
                    borderRadius: 14,
                    padding: "14px 16px",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 9 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                      <span style={avatar}>{initials(o.client)}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{o.id}</div>
                        <div style={{ fontSize: 12.5, color: colors.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {o.client} · {o.place}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
                      {o.isCustom && <CustomBadge />}
                      <Badge meta={st} />
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12.5, color: colors.muted }}>
                      {o.isCustom ? "Commande personnalisée" : `${o.items} article${o.items > 1 ? "s" : ""}`} · {o.channel} · {o.ago}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 15, color: colors.primary }}>{o.total}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* detail (desktop) */}
        {detail && (
          <div
            className="ft-desktop-only"
            style={{
              background: "#fff",
              border: "1px solid rgba(30,27,24,.08)",
              borderRadius: 14,
              overflow: "hidden",
              position: "sticky",
              top: 80,
            }}
          >
            {detail}
          </div>
        )}
      </div>

      {/* detail (mobile) : tiroir latéral droit, ouvert au tap sur une commande */}
      {detail && drawerOpen && (
        <div className="ft-mobile-only">
          <div
            onClick={() => setDrawerOpen(false)}
            style={{ position: "fixed", inset: 0, background: "rgba(30,27,24,.4)", zIndex: 50 }}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Détail de la commande ${selected?.id ?? ""}`}
            className="ft-drawer"
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              zIndex: 51,
              maxWidth: "100vw",
              background: "#fff",
              boxShadow: "-8px 0 32px rgba(60,40,20,.18)",
              display: "flex",
              flexDirection: "column",
              animation: "ft-drawer-in .2s ease",
            }}
          >
            <div style={{ padding: "12px 16px", borderBottom: `1px solid ${colors.borderSoft}`, display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ flex: 1, font: `600 14px ${fonts.ui}`, color: colors.muted }}>Détail de la commande</div>
              <button
                ref={drawerCloseRef}
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer le détail"
                style={{ border: "none", background: "#F1ECE2", width: 34, height: 34, borderRadius: 999, fontSize: 18, cursor: "pointer", color: colors.muted }}
              >
                ×
              </button>
            </div>
            <div style={{ flex: 1, overflowY: "auto" }}>{detail}</div>
          </div>
        </div>
      )}

      {editing && selected && (
        <EditOrderModal
          order={selected}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            router.refresh();
          }}
        />
      )}
      {archiving && selected && (
        <ArchiveOrderModal
          order={selected}
          onClose={() => setArchiving(false)}
          onArchived={() => {
            setArchiving(false);
            setDrawerOpen(false);
            router.refresh();
          }}
        />
      )}
      {deleting && selected && (
        <DeleteOrderModal
          order={selected}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false);
            setDrawerOpen(false);
            router.refresh();
          }}
        />
      )}
      {creatingCustom && (
        <CustomOrderModal
          onClose={() => setCreatingCustom(false)}
          onCreated={() => {
            setCreatingCustom(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function Badge({ meta }: { meta: (typeof statusMeta)[OrderStatus] }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        font: `600 11.5px ${fonts.ui}`,
        padding: "4px 9px",
        borderRadius: 999,
        flex: "none",
        background: meta.bg,
        color: meta.color,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: 999, background: meta.dot }} />
      {meta.label}
    </span>
  );
}

function CustomBadge() {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        font: `600 11.5px ${fonts.ui}`,
        padding: "4px 9px",
        borderRadius: 999,
        flex: "none",
        background: colors.bgInfo,
        color: colors.fgInfo,
      }}
    >
      Personnalisée
    </span>
  );
}

function OrderDetail({
  order: o,
  status,
  historyVersion,
  onValidate,
  onRefuse,
  onMarkPreparing,
  onMarkDelivered,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  order: Order;
  status: OrderStatus;
  historyVersion: number;
  onValidate: () => void;
  onRefuse: () => void;
  onMarkPreparing: () => void;
  onMarkDelivered: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const meta = statusMeta[status];
  // Photo affichée en grand (article du panier ou modèle d'une commande personnalisée).
  const [zoomed, setZoomed] = useState<LightboxImage | null>(null);
  const closeZoom = useCallback(() => setZoomed(null), []);
  const actionable = status === "nouvelle";
  const canPrepare = status === "confirmee";
  const canDeliver = status === "preparation";
  const done = status === "livree" || status === "refusee";

  const [events, setEvents] = useState<OrderStatusEventView[]>([]);
  useEffect(() => {
    let cancelled = false;
    getOrderStatusHistoryAction(o.id).then((res) => {
      if (!cancelled && res.ok) setEvents(res.events);
    });
    return () => {
      cancelled = true;
    };
  }, [o.id, historyVersion]);

  // Calculé après montage : évite un mismatch d'hydratation (window absent au SSR).
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(storefrontOrigin()), []);

  return (
    <>
      <div style={{ padding: "16px 18px", borderBottom: `1px solid ${colors.borderSoft}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 19 }}>{o.id}</div>
          <div style={{ fontSize: 12.5, color: colors.muted }}>
            {o.date} · {o.channel}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {o.isCustom && <CustomBadge />}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              font: `600 12px ${fonts.ui}`,
              padding: "5px 11px",
              borderRadius: 999,
              background: meta.bg,
              color: meta.color,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 999, background: meta.dot }} />
            {meta.label}
          </span>
          {status !== "archivee" && (
            <button
              type="button"
              onClick={onArchive}
              title="Archiver"
              style={{ width: 32, height: 32, border: `1.5px solid ${colors.borderField}`, borderRadius: 8, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <Icon path={ICONS.archive} size={15} stroke={colors.muted} strokeWidth={1.8} />
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: "16px 18px" }}>
        {/* suivi de statut */}
        <div style={kycLabel}>Suivi de la commande</div>
        <div style={{ border: `1px solid ${colors.borderSoft}`, borderRadius: 12, padding: "13px 15px", marginBottom: 14 }}>
          <OrderStatusTimeline status={status} events={events} showAuthor />
        </div>

        {/* KYC */}
        <div style={{ background: colors.ivory, border: `1px solid ${colors.borderSoft}`, borderRadius: 12, padding: "13px 15px", marginBottom: 14 }}>
          <div style={kycLabel}>Mini-fiche cliente</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 13 }}>
            <div style={{ display: "flex", gap: 9, alignItems: "center" }}>
              <Icon path={ICONS.user} size={15} stroke={colors.muted} strokeWidth={1.8} />
              <span style={{ fontWeight: 600 }}>{o.client}</span>
              {o.vip && (
                <span style={{ font: `600 10.5px ${fonts.ui}`, background: colors.ink, color: colors.gold, padding: "2px 7px", borderRadius: 999, border: `1px solid ${colors.gold}` }}>
                  ★ VIP
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 9, alignItems: "center", color: colors.muted }}>
              <Icon path={ICONS.phone} size={15} stroke={colors.muted} strokeWidth={1.8} />
              {o.phone}
            </div>
            <div style={{ display: "flex", gap: 9, alignItems: "flex-start", color: colors.muted }}>
              <Icon path={ICONS.mapPin} size={15} stroke={colors.muted} strokeWidth={1.8} style={{ flex: "none", marginTop: 1 }} />
              {o.place}
            </div>
          </div>
        </div>

        {/* détails de la confection (commande personnalisée uniquement) */}
        {o.isCustom && (
          <div style={{ background: colors.ivory, border: `1px solid ${colors.borderSoft}`, borderRadius: 12, padding: "13px 15px", marginBottom: 14 }}>
            <div style={kycLabel}>Détails de la confection</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 13 }}>
              {o.customColorName && (
                <div style={{ display: "flex", gap: 9, alignItems: "center" }}>
                  <span style={{ width: 16, height: 16, borderRadius: 5, background: o.customColorHex ?? "#ccc", border: "1px solid rgba(0,0,0,.15)", flex: "none" }} />
                  <span>{o.customColorName}</span>
                </div>
              )}
              {o.customFabricNote && (
                <div style={{ color: colors.muted }}>
                  <strong style={{ color: colors.ink }}>Motif / matière : </strong>
                  {o.customFabricNote}
                </div>
              )}
              {o.customModel && (
                <div style={{ color: colors.muted }}>
                  <strong style={{ color: colors.ink }}>Modèle : </strong>
                  {o.customModel}
                </div>
              )}
              {o.customModelImageUrl && (
                <button
                  type="button"
                  className="ft-zoomable"
                  onClick={() =>
                    setZoomed({
                      src: o.customModelImageUrl!,
                      alt: "Photo du modèle de la commande personnalisée",
                      caption: o.customModel ? `Modèle : ${o.customModel}` : undefined,
                    })
                  }
                  aria-label="Agrandir la photo du modèle"
                  style={{ display: "block", width: "100%", padding: 0, border: "none", borderRadius: 9, background: "none", cursor: "zoom-in", position: "relative" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.customModelImageUrl} alt="" style={{ display: "block", width: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 9 }} />
                  <span
                    aria-hidden
                    style={{ position: "absolute", right: 8, bottom: 8, padding: "4px 9px", borderRadius: 999, background: "rgba(18,16,14,.66)", color: "#fff", font: `600 11.5px ${fonts.ui}` }}
                  >
                    Agrandir
                  </span>
                </button>
              )}
              {o.customDueDate && (
                <div style={{ color: colors.muted }}>
                  <strong style={{ color: colors.ink }}>Livraison souhaitée : </strong>
                  {o.customDueDate}
                </div>
              )}
              {o.customDeposit && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: colors.muted }}>Acompte versé</span>
                  <span style={{ fontWeight: 600, color: colors.fgSuccess }}>{o.customDeposit}</span>
                </div>
              )}
              {o.customBalanceDue && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: colors.muted }}>Reste à payer</span>
                  <span style={{ fontWeight: 600 }}>{o.customBalanceDue}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* items */}
        <div style={kycLabel}>{o.isCustom ? "Récapitulatif" : "Panier"}</div>
        <div style={{ border: `1px solid ${colors.borderSoft}`, borderRadius: 12, overflow: "hidden", marginBottom: 14 }}>
          {o.lines.map((li, i) => (
            <div key={i} style={{ display: "flex", gap: 11, alignItems: "center", padding: "10px 13px", borderBottom: `1px solid ${colors.faintLine}` }}>
              {li.image ? (
                <button
                  type="button"
                  className="ft-zoomable"
                  onClick={() =>
                    setZoomed({
                      src: li.image!,
                      alt: li.variantName ? `${li.name} — ${li.variantName}` : li.name,
                      caption: li.variantName ? `${li.name} — Couleur : ${li.variantName}` : li.name,
                    })
                  }
                  aria-label={`Agrandir la photo de ${li.name}${li.variantName ? ` (${li.variantName})` : ""}`}
                  style={{ width: 64, height: 64, padding: 0, border: "none", borderRadius: 10, flex: "none", background: "none", cursor: "zoom-in" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={li.image}
                    alt=""
                    style={{ display: "block", width: 64, height: 64, borderRadius: 10, objectFit: "cover", background: colors.rowAlt }}
                  />
                </button>
              ) : (
                <div
                  aria-hidden
                  style={{ width: 64, height: 64, borderRadius: 10, flex: "none", background: li.colorHex ?? colors.rowAlt, border: `1px solid ${colors.borderSoft}` }}
                />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{li.name}</div>
                {li.variantName && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 2 }}>
                    {li.colorHex && (
                      <span
                        aria-hidden
                        style={{ width: 11, height: 11, borderRadius: "50%", flex: "none", background: li.colorHex, border: `1px solid ${colors.borderSoft}` }}
                      />
                    )}
                    <span>Couleur : <strong>{li.variantName}</strong></span>
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: colors.muted }}>
                  {li.qty} × {li.price}
                </div>
              </div>
              <span style={{ fontWeight: 600, fontSize: 13, flex: "none" }}>{li.total}</span>
            </div>
          ))}
          <div style={{ padding: "12px 13px", background: colors.rowAlt }}>
            {(o.promoDiscount > 0 || o.pointsUsed > 0) && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: colors.muted }}>Sous-total</span>
                  <span style={{ fontWeight: 600 }}>{o.subtotal}</span>
                </div>
                {o.promoDiscount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                    <span style={{ color: colors.muted }}>Code {o.promoCode}</span>
                    <span style={{ fontWeight: 600, color: colors.fgSuccess }}>−{money(o.promoDiscount)}</span>
                  </div>
                )}
                {o.pointsUsed > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                    <span style={{ color: colors.muted }}>Points ({o.pointsUsed})</span>
                    <span style={{ fontWeight: 600, color: colors.fgSuccess }}>−{money(o.pointsDiscount)}</span>
                  </div>
                )}
              </>
            )}
            {!o.promoStillValid && o.status === "nouvelle" && (
              <div style={{ background: colors.bgWarning, color: colors.fgWarning, borderRadius: 8, padding: "8px 10px", font: `500 12.5px ${fonts.ui}`, marginBottom: 8 }}>
                Le code {o.promoCode} n&apos;est plus valide — valider appliquera le total sans cette remise.
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>Total</span>
              <span style={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 19, color: colors.primary }}>{o.total}</span>
            </div>

            {o.paymentMethod && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${colors.faintLine}`, fontSize: 12.5 }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: colors.muted }}>
                  <span>Mode de règlement</span>
                  <span style={{ fontWeight: 600, color: colors.ink }}>
                    {PAYMENT_LABELS[o.paymentMethod as keyof typeof PAYMENT_LABELS] || o.paymentMethod}
                  </span>
                </div>
                {o.amountReceived != null && o.changeGiven != null && o.changeGiven > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, color: colors.fgSuccess, fontWeight: 600 }}>
                    <span>Monnaie rendue (Reçu : {money(o.amountReceived)})</span>
                    <span>{money(o.changeGiven)}</span>
                  </div>
                )}
                {o.paymentDetails && o.paymentDetails.length > 0 && (
                  <div style={{ marginTop: 6, padding: "6px 10px", background: "#fff", borderRadius: 8, border: `1px solid ${colors.borderSoft}` }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: colors.muted, marginBottom: 4 }}>DÉTAIL DES RÈGLEMENTS</div>
                    {o.paymentDetails.map((pd, i) => (
                      <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "2px 0" }}>
                        <span>{PAYMENT_LABELS[pd.method as keyof typeof PAYMENT_LABELS] || pd.method}</span>
                        <span style={{ fontWeight: 600 }}>{money(pd.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {o.phone && (
          <a
            href={whatsappLink(
              o.phone,
              `Bonjour ${o.client}, à propos de votre commande ${o.id}… Suivez-la ici : ${origin}/confirmation?token=${o.trackingToken}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="ft-hover-surface"
            style={{
              width: "100%",
              height: 44,
              border: `1.5px solid ${colors.success}`,
              borderRadius: 10,
              background: colors.bgSuccess,
              color: colors.fgSuccess,
              font: `600 13.5px ${fonts.ui}`,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 9,
              marginBottom: 14,
              textDecoration: "none",
            }}
          >
            <Icon path={ICONS.whatsapp} size={17} stroke={colors.success} strokeWidth={1.9} />
            Contacter la cliente (WhatsApp / appel)
          </a>
        )}

        {status === "archivee" ? (
          <>
            <div style={{ fontSize: 11.5, color: colors.muted, background: colors.rowAlt, border: `1px solid ${colors.borderSoft}`, borderRadius: 8, padding: "8px 11px", marginBottom: 10 }}>
              Commande archivée{o.archivedAt ? ` le ${o.archivedAt}` : ""}.
            </div>
            <div style={{ display: "flex", gap: 9 }}>
              <button
                onClick={onRestore}
                style={{ flex: 1, height: 48, border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", color: colors.primary, font: `600 14px ${fonts.ui}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                <Icon path={ICONS.refresh} size={16} stroke={colors.primary} strokeWidth={1.9} />
                Restaurer
              </button>
              <button
                onClick={onDelete}
                style={{ flex: 1, height: 48, border: `1.5px solid ${colors.danger}`, borderRadius: 10, background: "#fff", color: colors.danger, font: `600 14px ${fonts.ui}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                <Icon path={ICONS.trash} size={16} stroke={colors.danger} strokeWidth={1.9} />
                Supprimer
              </button>
            </div>
          </>
        ) : actionable ? (
          <>
            <div style={{ display: "flex", gap: 9 }}>
              <button
                onClick={onRefuse}
                style={{ flex: 1, height: 48, border: `1.5px solid ${colors.danger}`, borderRadius: 10, background: "#fff", color: colors.danger, font: `600 14px ${fonts.ui}`, cursor: "pointer" }}
              >
                Refuser
              </button>
              <button
                onClick={onEdit}
                style={{ flex: 1, height: 48, border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", color: colors.primary, font: `600 14px ${fonts.ui}`, cursor: "pointer" }}
              >
                Modifier
              </button>
              <button
                onClick={onValidate}
                className="ft-primary-btn"
                style={{ flex: 2, height: 48, border: "none", borderRadius: 10, background: colors.primary, color: "#fff", font: `700 14px ${fonts.ui}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                <Icon path={ICONS.check} size={18} stroke="#fff" strokeWidth={2} />
                Valider
              </button>
            </div>
            <div style={{ fontSize: 11.5, color: colors.fgWarning, background: colors.bgWarning, borderRadius: 8, padding: "8px 11px", marginTop: 10, display: "flex", gap: 7, alignItems: "center" }}>
              <Icon path={ICONS.infoAlt} size={14} stroke={colors.warning} strokeWidth={2} />
              Valider déduira le stock des articles.
            </div>
          </>
        ) : canPrepare ? (
          <button
            onClick={onMarkPreparing}
            className="ft-primary-btn"
            style={{ width: "100%", height: 48, border: "none", borderRadius: 10, background: colors.primary, color: "#fff", font: `700 14px ${fonts.ui}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            Passer en préparation
          </button>
        ) : canDeliver ? (
          <button
            onClick={onMarkDelivered}
            className="ft-primary-btn"
            style={{ width: "100%", height: 48, border: "none", borderRadius: 10, background: colors.primary, color: "#fff", font: `700 14px ${fonts.ui}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            Marquer comme livrée
          </button>
        ) : (
          done && (
            <div style={{ textAlign: "center", fontSize: 13, color: colors.muted, padding: 8 }}>
              Commande {status === "refusee" ? "refusée" : "livrée"}. Stock à jour.
            </div>
          )
        )}
      </div>
      {zoomed && <ImageLightbox image={zoomed} onClose={closeZoom} />}
    </>
  );
}

function EditOrderModal({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: () => void }) {
  const [clientName, setClientName] = useState(order.client);
  const [place, setPlace] = useState(order.place);
  const [phone, setPhone] = useState(order.phone);
  const [saving, setSaving] = useState(false);
  const showToast = useBackoffice((s) => s.showToast);

  async function submit() {
    setSaving(true);
    const result = await updateOrder(order.id, { clientName, place, phone });
    setSaving(false);
    if (!result.ok) {
      showToast(result.error, "error");
      return;
    }
    showToast("Commande mise à jour", "success");
    onSaved();
  }

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(30,27,24,.4)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ background: "#fff", borderRadius: 16, width: 420, maxWidth: "92vw", padding: "22px 24px", boxShadow: "0 20px 50px rgba(30,27,24,.24)" }}
        >
          <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 18, marginBottom: 4 }}>Modifier la commande</div>
          <div style={{ fontSize: 12.5, color: colors.muted, marginBottom: 18 }}>{order.id}</div>

          <label style={modalLabel}>Nom de la cliente</label>
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} style={modalField} />

          <label style={modalLabel}>Lieu de livraison</label>
          <input value={place} onChange={(e) => setPlace(e.target.value)} style={modalField} />

          <label style={modalLabel}>Téléphone</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} style={modalField} />

          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            <button
              onClick={onClose}
              disabled={saving}
              style={{ flex: 1, height: 46, border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", color: colors.primary, font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer" }}
            >
              Annuler
            </button>
            <button
              onClick={submit}
              disabled={saving || !clientName || !place || !phone}
              style={{ flex: 2, height: 46, border: "none", borderRadius: 10, background: colors.primary, color: "#fff", font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1 }}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function ArchiveOrderModal({ order, onClose, onArchived }: { order: Order; onClose: () => void; onArchived: () => void }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const showToast = useBackoffice((s) => s.showToast);

  async function submit() {
    setSaving(true);
    const result = await archiveOrder(order.id, reason.trim() || undefined);
    setSaving(false);
    if (!result.ok) {
      showToast(result.error, "error");
      return;
    }
    showToast("Commande archivée", "success");
    onArchived();
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(30,27,24,.4)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 16, width: 420, maxWidth: "92vw", padding: "22px 24px", boxShadow: "0 20px 50px rgba(30,27,24,.24)" }}
      >
        <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 18, marginBottom: 4 }}>Archiver la commande</div>
        <div style={{ fontSize: 12.5, color: colors.muted, marginBottom: 14 }}>{order.id}</div>

        <div style={{ background: colors.bgInfo, color: colors.fgInfo, borderRadius: 10, padding: "10px 13px", fontSize: 12.5, marginBottom: 14 }}>
          La commande quitte la liste active. Si du stock avait déjà été déduit, il sera restauré automatiquement. Vous pourrez la restaurer depuis l&apos;onglet « Archivées ».
        </div>

        <label style={modalLabel}>Motif (optionnel)</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Raison de l'archivage…"
          maxLength={200}
          style={{ ...modalField, height: 72, padding: "10px 13px", resize: "none" }}
        />

        <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{ flex: 1, height: 46, border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", color: colors.primary, font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer" }}
          >
            Annuler
          </button>
          <button
            onClick={submit}
            disabled={saving}
            style={{ flex: 2, height: 46, border: "none", borderRadius: 10, background: colors.primary, color: "#fff", font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1 }}
          >
            {saving ? "Archivage…" : "Archiver"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteOrderModal({ order, onClose, onDeleted }: { order: Order; onClose: () => void; onDeleted: () => void }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const showToast = useBackoffice((s) => s.showToast);

  async function submit() {
    setSaving(true);
    const result = await deleteOrderPermanently(order.id, reason);
    setSaving(false);
    if (!result.ok) {
      showToast(result.error, "error");
      return;
    }
    showToast("Commande supprimée définitivement", "success");
    onDeleted();
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(30,27,24,.4)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 16, width: 420, maxWidth: "92vw", padding: "22px 24px", boxShadow: "0 20px 50px rgba(30,27,24,.24)" }}
      >
        <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 18, marginBottom: 4 }}>Supprimer définitivement</div>
        <div style={{ fontSize: 12.5, color: colors.muted, marginBottom: 14 }}>{order.id}</div>

        <div style={{ background: colors.bgDanger, color: colors.fgDanger, borderRadius: 10, padding: "10px 13px", fontSize: 12.5, marginBottom: 14 }}>
          Cette action est irréversible : la commande sera définitivement supprimée.
        </div>

        <label style={modalLabel}>Motif de la suppression</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Pourquoi supprimer cette commande ?"
          maxLength={500}
          style={{ ...modalField, height: 72, padding: "10px 13px", resize: "none" }}
        />
        <div style={{ fontSize: 12.5, color: colors.muted, marginTop: 4 }}>Minimum 3 caractères.</div>

        <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{ flex: 1, height: 46, border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", color: colors.primary, font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer" }}
          >
            Annuler
          </button>
          <button
            onClick={submit}
            disabled={saving || reason.trim().length < 3}
            style={{ flex: 2, height: 46, border: "none", borderRadius: 10, background: colors.danger, color: "#fff", font: `600 14px ${fonts.ui}`, cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1 }}
          >
            {saving ? "Suppression…" : "Supprimer définitivement"}
          </button>
        </div>
      </div>
    </div>
  );
}

const modalLabel: React.CSSProperties = {
  display: "block",
  font: `600 12px ${fonts.ui}`,
  color: colors.muted,
  marginTop: 12,
  marginBottom: 6,
};
const modalField: React.CSSProperties = {
  width: "100%",
  height: 42,
  padding: "0 13px",
  border: `1.5px solid ${colors.borderField}`,
  borderRadius: 10,
  font: `400 14px ${fonts.ui}`,
};

const kycLabel: React.CSSProperties = {
  font: `600 11px ${fonts.ui}`,
  textTransform: "uppercase",
  letterSpacing: ".06em",
  color: colors.muted,
  marginBottom: 10,
};
const avatar: React.CSSProperties = {
  width: 38,
  height: 38,
  borderRadius: 999,
  background: "#EEF0F7",
  color: colors.primary,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: 600,
  fontSize: 13,
  flex: "none",
};
