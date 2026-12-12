import { QRCodeSVG } from "qrcode.react";

export type BadgeRole = "employee" | "member" | "staff";
export type BadgeStatus = "active" | "suspended" | "revoked";

export type Badge = {
  badgeId: string;
  fullName: string;
  role: BadgeRole;
  jobTitle: string | null;
  photoUrl: string;
  status: BadgeStatus;
  expiresAt: string | null;
  expired: boolean;
  /** The exact text the QR must hold. */
  code: string;
  createdAt: string;
};

const ROLE_COLOR: Record<BadgeRole, string> = {
  employee: "#FF5C00",
  member: "#1F2A44",
  staff: "#0F7B5F",
};

/**
 * The printed badge: 54 × 86 mm portrait (CR80), sized in millimetres so the
 * print preview is the real thing. Orange header, photo, name, role band and
 * the QR every door scans. Used by the print page; the list shows its own
 * compact card.
 */
export default function BadgeCard({ badge, label }: { badge: Badge; label: string }) {
  const color = ROLE_COLOR[badge.role];
  return (
    <div
      className="badge-card"
      style={{
        width: "54mm",
        height: "86mm",
        boxSizing: "border-box",
        border: "0.3mm solid #d9dce1",
        borderRadius: "3mm",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        background: "#fff",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        breakInside: "avoid",
        pageBreakInside: "avoid",
      }}
    >
      <div
        style={{
          width: "100%",
          background: "#FF5C00",
          color: "#fff",
          textAlign: "center",
          fontWeight: 800,
          fontSize: "3.4mm",
          letterSpacing: "0.5mm",
          padding: "2.2mm 0",
        }}
      >
        TICKETWAZE
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={badge.photoUrl}
        alt=""
        crossOrigin="anonymous"
        style={{
          width: "24mm",
          height: "24mm",
          objectFit: "cover",
          borderRadius: "50%",
          marginTop: "3.5mm",
          border: `0.8mm solid ${color}`,
        }}
      />
      <div
        style={{
          marginTop: "2.2mm",
          padding: "0 3mm",
          textAlign: "center",
          fontWeight: 700,
          fontSize: "4.2mm",
          lineHeight: 1.15,
          color: "#101319",
          maxHeight: "10mm",
          overflow: "hidden",
        }}
      >
        {badge.fullName}
      </div>
      {badge.jobTitle ? (
        <div style={{ fontSize: "2.6mm", color: "#5b6270", marginTop: "0.8mm", padding: "0 3mm", textAlign: "center" }}>
          {badge.jobTitle}
        </div>
      ) : null}
      <div
        style={{
          marginTop: "1.8mm",
          background: color,
          color: "#fff",
          fontWeight: 800,
          fontSize: "2.8mm",
          letterSpacing: "0.4mm",
          textTransform: "uppercase",
          padding: "0.9mm 4mm",
          borderRadius: "10mm",
        }}
      >
        {label}
      </div>
      <div style={{ marginTop: "auto", padding: "0 0 3.5mm" }}>
        <QRCodeSVG value={badge.code} size={96} level="M" style={{ width: "26mm", height: "26mm" }} />
      </div>
    </div>
  );
}
