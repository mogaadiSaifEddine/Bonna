import { ImageResponse } from "next/og";

export const alt = "Bonna — impression & menus digitaux";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#1d3fa8", color: "white" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: 48, background: "#fde047", display: "flex" }} />
          <div style={{ fontSize: 120, fontWeight: 800, letterSpacing: -4 }}>Bonna</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 48, maxWidth: 900, lineHeight: 1.25 }}>Print, QR & NFC, digital menus for cafés and restaurants in Tunisia</div>
      </div>
    ),
    size,
  );
}
