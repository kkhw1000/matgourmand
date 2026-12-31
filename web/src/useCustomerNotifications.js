import { useEffect, useState } from "react";
import { apiRequest, authHeaders } from "./api";

const empty = { scope: null, notifications: [], error: "", loading: false };

export default function useCustomerNotifications(session) {
  const scope = session?.user?.role === "CUSTOMER" ? session.accessToken : null;
  const [snapshot, setSnapshot] = useState(empty);
  const data = snapshot.scope === scope ? snapshot : empty;
  async function refresh(signal) {
    if (!scope) return;
    try {
      const notifications = await apiRequest("/api/customer-notifications", { headers: authHeaders(session), signal });
      if (!signal?.aborted) setSnapshot(current => current.scope === scope ? { scope, notifications, loading: false, error: "" } : current);
    } catch (error) {
      if (!signal?.aborted) setSnapshot(current => current.scope === scope ? { ...current, error: error.message, loading: false } : current);
    }
  }
  useEffect(() => {
    if (!scope) { setSnapshot(empty); return; }
    setSnapshot({ ...empty, scope, loading: true });
    const controller = new AbortController();
    const storage = event => { if (event.key === "matgourmand-demo-v1") refresh(controller.signal); };
    const visible = () => { if (document.visibilityState === "visible") refresh(controller.signal); };
    refresh(controller.signal);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    const interval = setInterval(visible, 30_000);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener("storage", storage); document.removeEventListener("visibilitychange", visible); };
  }, [scope]);
  async function read(id) {
    if (!scope) return false;
    try {
      const notifications = await apiRequest(`/api/customer-notifications/${id ? `${encodeURIComponent(id)}/read` : "read-all"}`, { method: "PUT", headers: authHeaders(session) });
      setSnapshot(current => current.scope === scope ? { scope, notifications, loading: false, error: "" } : current);
      return true;
    } catch (error) {
      setSnapshot(current => current.scope === scope ? { ...current, error: error.message } : current);
      return false;
    }
  }
  return { ...data, markRead: read, markAllRead: () => read(), refresh: () => refresh(), customer: true };
}
