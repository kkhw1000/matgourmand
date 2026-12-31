import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import { createOwnerReservationRefresh } from "./ownerReservationRefresh.js";

const initialSnapshot = { scope: null, reservations: [], notificationReservations: [], refreshing: true, reservationsError: "", lastSuccessfulAt: null };

export default function useOwnerReservations(stores, session, loading, error) {
  const scope = JSON.stringify([session?.accessToken, stores.map(store => store.id)]);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const refreshRef = useRef(null);

  useEffect(() => {
    setSnapshot(current => current.scope === scope ? current : { ...initialSnapshot, scope });
    if (loading || error || stores.length === 0 || !session) return;

    const update = changes => setSnapshot(current => current.scope === scope ? { ...current, ...changes } : current);
    const refresh = createOwnerReservationRefresh({
      load: async signal => {
        const results = await Promise.allSettled(stores.map(store => apiRequest(`/api/stores/${encodeURIComponent(store.id)}/reservations?includeNotificationRevision=1`, {
          headers: authHeaders(session), signal
        })));
        const failure = results.find(result => result.status === "rejected");
        if (failure) throw failure.reason;
        return results.flatMap(result => result.value).sort((a, b) => new Date(a.reservationTime) - new Date(b.reservationTime));
      },
      onRefreshing: refreshing => update({ refreshing }),
      onSuccess: reservations => update({ reservations, notificationReservations: reservations, reservationsError: "", lastSuccessfulAt: Date.now() }),
      onError: () => update({ reservationsError: "예약을 불러오지 못했어요." })
    });
    refreshRef.current = refresh;

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh.refresh();
    };
    const syncStorage = event => {
      if (event.key === "matgourmand-demo-v1") refresh.invalidate();
    };
    refresh.refresh();
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("storage", syncStorage);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("storage", syncStorage);
      refresh.dispose();
      refreshRef.current = null;
    };
  }, [scope, stores, session, loading, error]);

  const setReservations = useCallback(change => {
    setSnapshot(current => current.scope === scope ? { ...current, reservations: change(current.reservations) } : current);
  }, [scope]);
  const refreshReservations = useCallback(() => refreshRef.current?.refresh(), []);
  const beginMutation = useCallback(() => refreshRef.current?.beginMutation() ?? (() => {}), []);

  const { reservations, notificationReservations, refreshing, reservationsError, lastSuccessfulAt } = snapshot.scope === scope ? snapshot : initialSnapshot;
  return { reservations, notificationReservations, setReservations, refreshing, reservationsError, lastSuccessfulAt, refreshReservations, beginMutation };
}
