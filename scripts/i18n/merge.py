"""Merge a {locale: {namespace: {...}}} JSON patch into src/messages/*.json (deep merge)."""
import json, sys, pathlib
root = pathlib.Path(__file__).resolve().parents[2] / "src" / "messages"
patch = json.load(open(sys.argv[1], encoding="utf-8"))
def merge(a, b):
    for k, v in b.items():
        if isinstance(v, dict) and isinstance(a.get(k), dict): merge(a[k], v)
        else: a[k] = v
for loc, data in patch.items():
    p = root / f"{loc}.json"
    cur = json.load(open(p, encoding="utf-8"))
    merge(cur, data)
    json.dump(cur, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    open(p, "a").write("\n")
# key parity check
keys = {}
def flat(d, pre=""):
    out = set()
    for k, v in d.items():
        out |= flat(v, f"{pre}{k}.") if isinstance(v, dict) else {pre + k}
    return out
for p in root.glob("*.json"): keys[p.stem] = flat(json.load(open(p, encoding="utf-8")))
base = keys["fr"]
for loc, k in keys.items():
    missing, extra = base - k, k - base
    if missing or extra: print(f"{loc}: missing={sorted(missing)[:10]} extra={sorted(extra)[:10]}")
print("merged; locales:", ", ".join(sorted(keys)))
