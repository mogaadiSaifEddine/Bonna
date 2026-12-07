"use client";
import { useEffect, useState } from "react";

/**
 * Progressive enhancement for the static menu: search + tag chips hide DOM nodes
 * (items carry data-search / data-tags). Without JS the full menu is still shown.
 */
export function MenuFilter({ tags, labels, accent }: { tags: { key: string; label: string }[]; labels: { search: string; noResults: string }; accent: string }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState<string[]>([]);
  const [none, setNone] = useState(false);

  useEffect(() => {
    const needle = q.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll<HTMLElement>("[data-cat]").forEach((sec) => {
      let n = 0;
      sec.querySelectorAll<HTMLElement>("[data-search]").forEach((li) => {
        const itemTags = (li.dataset.tags ?? "").split(" ");
        const ok = (!needle || (li.dataset.search ?? "").includes(needle)) && active.every((t) => itemTags.includes(t));
        li.hidden = !ok;
        if (ok) n++;
      });
      sec.hidden = n === 0;
      shown += n;
    });
    document.querySelectorAll<HTMLElement>("[data-catnav]").forEach((a) => {
      const sec = document.getElementById(a.dataset.catnav ?? "");
      a.hidden = !!sec?.hidden;
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from DOM state we just updated
    setNone(shown === 0);
  }, [q, active]);

  return (
    <div className="mx-auto max-w-2xl space-y-2 px-4 pt-4">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={labels.search}
        aria-label={labels.search}
        className="m-card w-full px-3 py-2 text-sm"
      />
      {tags.length ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => {
            const on = active.includes(t.key);
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setActive(on ? active.filter((x) => x !== t.key) : [...active, t.key])}
                className="rounded-full border px-3 py-1 text-xs font-medium"
                style={on ? { backgroundColor: "var(--m-accent)", borderColor: "var(--m-accent)", color: "var(--m-on-accent)" } : undefined}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      ) : null}
      {none ? <p className="m-muted py-6 text-center text-sm">{labels.noResults}</p> : null}
    </div>
  );
}
