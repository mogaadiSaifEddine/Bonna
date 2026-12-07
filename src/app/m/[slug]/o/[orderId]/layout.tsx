import "../../../../globals.css";
import "../../[[...lang]]/menu.css";

export const viewport = { width: "device-width", initialScale: 1 };

/** Root layout for the diner's order tracking page (sibling of the public menu). */
export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
