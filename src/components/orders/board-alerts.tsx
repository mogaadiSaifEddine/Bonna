"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { urlBase64ToUint8Array } from "@/lib/push";
import { deletePushSubscription, getPushStatus, savePushSubscription } from "@/server/actions/push";

const SW_URL = "/board-sw.js";
const WAKE_KEY = "bonna-board-wake-lock";

type PushState = "loading" | "hidden" | "unsupported" | "ios-install" | "denied" | "off" | "on";
type InstallPromptEvent = Event & { prompt: () => Promise<void> };

/**
 * "Never miss an order" controls for the staff board: web push opt-in for this device, install button,
 * keep-screen-on (Wake Lock) and a "connection restored" banner after polling failures.
 * `offline` comes from the board's polling state.
 */
export function BoardAlerts({ restaurantId, offline }: { restaurantId: string; offline: boolean }) {
  const t = useTranslations("orderAlerts");
  const [push, setPush] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const publicKey = useRef<string | null>(null);

  // Service worker + current opt-in state.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // Only worth a hint when push is configured on the server.
        const status = await getPushStatus({ restaurantId }).catch(() => null);
        if (cancelled) return;
        if (!status?.ok || !status.publicKey) return setPush("hidden");
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        const standalone = window.matchMedia("(display-mode: standalone)").matches;
        if (!cancelled) setPush(ios && !standalone ? "ios-install" : "unsupported");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
        const sub = await reg.pushManager.getSubscription();
        const status = await getPushStatus({ restaurantId, endpoint: sub?.endpoint ?? null });
        if (cancelled) return;
        if (!status.ok || !status.publicKey) return setPush("hidden");
        publicKey.current = status.publicKey;
        if (Notification.permission === "denied") return setPush("denied");
        setPush(status.subscribed && Notification.permission === "granted" ? "on" : "off");
      } catch {
        if (!cancelled) setPush("unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  async function enablePush() {
    if (!publicKey.current) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPush(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      // A subscription made with another VAPID key can't be reused.
      const key = urlBase64ToUint8Array(publicKey.current);
      if (sub && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, key)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const json = sub.toJSON();
      const res = await savePushSubscription({
        restaurantId,
        endpoint: sub.endpoint,
        keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
        path: window.location.pathname,
      });
      if (!res.ok) {
        toast.error(t("pushError"));
        return;
      }
      setPush("on");
      await reg.showNotification(t("pushEnabledTitle"), { body: t("pushEnabledBody"), icon: "/pwa/icon-192.png", tag: "bonna-push-test" });
    } catch {
      toast.error(t("pushError"));
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      // The browser subscription stays: other restaurants on this device may still use it.
      if (sub) await deletePushSubscription({ restaurantId, endpoint: sub.endpoint });
      setPush("off");
    } catch {
      toast.error(t("pushError"));
    } finally {
      setBusy(false);
    }
  }

  const wake = useWakeLock();
  const install = useInstallPrompt();
  const restored = useRestoredFlag(offline);

  return (
    <div className="space-y-2">
      {restored ? (
        <div role="status" className="rounded-lg bg-green-600 px-4 py-3 text-sm font-semibold text-white">
          {t("connectionRestored")}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {push === "off" ? (
          <Button size="lg" onClick={enablePush} disabled={busy}>
            🔔 {t("enablePush")}
          </Button>
        ) : null}
        {push === "on" ? (
          <Button size="lg" variant="outline" onClick={disablePush} disabled={busy} aria-pressed>
            ✓ {t("pushOn")}
          </Button>
        ) : null}
        {wake.supported ? (
          <Button size="lg" variant={wake.on ? "outline" : "secondary"} aria-pressed={wake.on} onClick={wake.toggle}>
            {wake.on ? `☀ ${t("screenOn")}` : t("keepScreenOn")}
          </Button>
        ) : null}
        {install.available ? (
          <Button size="lg" variant="secondary" onClick={install.prompt}>
            {t("installApp")}
          </Button>
        ) : null}
      </div>

      {push === "denied" ? <p className="text-sm text-amber-800">{t("pushDenied")}</p> : null}
      {push === "ios-install" ? <p className="text-sm text-muted-foreground">{t("pushIosHint")}</p> : null}
    </div>
  );
}

function sameKey(a: ArrayBuffer, b: Uint8Array) {
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

const noSubscribe = () => () => {};
const readWakePref = () => {
  try {
    return localStorage.getItem(WAKE_KEY) === "1";
  } catch {
    return false;
  }
};

/** Screen Wake Lock toggle, remembered per device; re-acquired when the tab becomes visible again. */
function useWakeLock() {
  const supported = useSyncExternalStore(noSubscribe, () => "wakeLock" in navigator, () => false);
  const stored = useSyncExternalStore(noSubscribe, readWakePref, () => false);
  const [override, setOverride] = useState<boolean | null>(null);
  const wanted = override ?? stored;
  const [held, setHeld] = useState(false);
  const sentinel = useRef<WakeLockSentinel | null>(null);

  const acquire = useCallback(async () => {
    if (!("wakeLock" in navigator) || document.hidden || sentinel.current) return;
    try {
      const s = await navigator.wakeLock.request("screen");
      sentinel.current = s;
      setHeld(true);
      s.addEventListener("release", () => {
        sentinel.current = null;
        setHeld(false);
      });
    } catch {
      /* denied (battery saver, not visible…): the next visibility change retries */
    }
  }, []);

  useEffect(() => {
    if (!supported || !wanted) return;
    const first = setTimeout(acquire, 0);
    const onVisible = () => {
      if (!document.hidden) void acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel.current?.release();
      sentinel.current = null;
    };
  }, [supported, wanted, acquire]);

  const toggle = () => {
    const next = !wanted;
    setOverride(next);
    try {
      localStorage.setItem(WAKE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable: works for this session */
    }
  };

  return { supported, on: wanted && held, toggle };
}

/** Chromium "install app" prompt, when the browser offers one. */
function useInstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return {
    available: !!event,
    prompt: async () => {
      if (!event) return;
      await event.prompt();
      setEvent(null);
    },
  };
}

/** True for a few seconds after the board goes from offline back to online. */
function useRestoredFlag(offline: boolean) {
  const [restored, setRestored] = useState(false);
  const was = useRef(offline);
  useEffect(() => {
    const back = was.current && !offline;
    was.current = offline;
    if (!back) return;
    const show = setTimeout(() => setRestored(true), 0);
    const hide = setTimeout(() => setRestored(false), 8000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
      setRestored(false);
    };
  }, [offline]);
  return restored;
}
