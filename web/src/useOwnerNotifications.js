import { useEffect, useRef, useState } from "react";
import { collectNotifications, emptyNotificationState, notificationPrefix, readNotification } from "./ownerNotifications.js";

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? emptyNotificationState; }
  catch { return emptyNotificationState; }
}

export default function useOwnerNotifications(ownerId, reservations, lastSuccessfulAt) {
  const key = ownerId == null ? null : notificationPrefix + ownerId;
  const [snapshot, setSnapshot] = useState({ key: null, state: emptyNotificationState });
  const [toast, setToast] = useState(null);
  const [clock, setClock] = useState(Date.now);
  const audio = useRef(null);
  const lastState = useRef({ key: null, state: emptyNotificationState });
  const toastTimeout = useRef(null);
  const state = snapshot.key === key ? snapshot.state : emptyNotificationState;

  function play(type) {
    const context = audio.current;
    if (!context || context.state !== "running") return;
    const frequencies = type === "CANCELED" ? [660, 470] : type === "NEW" ? [590, 840] : [680];
    frequencies.forEach((frequency, index) => {
      const time = context.currentTime + index * 0.15;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.055, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(time); oscillator.stop(time + 0.14);
    });
  }

  function update(next, announce = false) {
    const old = lastState.current;
    if (announce && old.key === key && document.visibilityState === "visible") {
      const known = new Set(old.state.notifications.map(item => item.id));
      const latest = next.notifications.find(item => !known.has(item.id) && !item.read);
      if (latest) {
        setToast(latest);
        clearTimeout(toastTimeout.current);
        toastTimeout.current = setTimeout(() => setToast(null), 5500);
        if (next.soundEnabled) play(latest.type);
      }
    }
    lastState.current = { key, state: next };
    setSnapshot({ key, state: next });
  }

  function persist(next, announce) {
    try { if (JSON.stringify(load(key)) !== JSON.stringify(next)) localStorage.setItem(key, JSON.stringify(next)); } catch { /* Continue in memory when storage is full. */ }
    update(next, announce);
  }

  useEffect(() => {
    setToast(null);
    if (!key) return;
    update(load(key));
    function sync(event) { if (event.key === key) update(load(key), true); }
    function refreshClock() { if (document.visibilityState === "visible") setClock(Date.now()); }
    function unlock() {
      try {
        const Context = window.AudioContext ?? window.webkitAudioContext;
        if (!Context) return;
        audio.current ??= new Context();
        if (audio.current.state === "suspended") audio.current.resume().catch(() => {});
      } catch { /* Audio may be unavailable in the current browser. */ }
    }
    const interval = setInterval(refreshClock, 15_000);
    window.addEventListener("storage", sync);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    document.addEventListener("visibilitychange", refreshClock);
    return () => {
      clearInterval(interval); clearTimeout(toastTimeout.current);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", refreshClock);
      audio.current?.close().catch(() => {}); audio.current = null;
    };
  }, [key]);

  useEffect(() => {
    if (!key || lastSuccessfulAt === null) return;
    const prior = lastState.current.key === key ? lastState.current.state : load(key);
    const saved = load(key);
    const current = saved.baseline === null && prior.baseline !== null ? prior : saved;
    const next = collectNotifications(current, reservations, Math.max(clock, Date.now()));
    if (JSON.stringify(prior) !== JSON.stringify(next)) persist(next, true);
  }, [key, reservations, lastSuccessfulAt, clock]);

  function change(transform) {
    if (!key) return;
    const saved = load(key);
    persist(transform(saved.baseline === null && state.baseline !== null ? state : saved), false);
  }

  return {
    notifications: state.notifications, soundEnabled: state.soundEnabled, toast,
    dismissToast: () => setToast(null), markRead: id => change(current => readNotification(current, id)),
    markAllRead: () => change(current => readNotification(current)),
    toggleSound: () => change(current => ({ ...current, soundEnabled: !current.soundEnabled }))
  };
}
