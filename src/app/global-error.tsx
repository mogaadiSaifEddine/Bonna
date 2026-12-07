"use client";

/** Last-resort boundary (root layout failure). Must render its own <html>; kept dependency-free. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "5rem 1rem" }}>
        <h1>Une erreur est survenue / حدث خطأ / Something went wrong</h1>
        <button onClick={reset} style={{ marginTop: "1.5rem", padding: "0.6rem 1.2rem" }}>Réessayer / Retry</button>
      </body>
    </html>
  );
}
