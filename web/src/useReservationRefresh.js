import { useEffect, useState } from "react";

export default function useReservationRefresh() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    function refresh(event) {
      if (event.key === "matgourmand-demo-v1") setVersion(current => current + 1);
    }
    function refreshVisible() { if (document.visibilityState === "visible") setVersion(current => current + 1); }
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("focus", refreshVisible); document.removeEventListener("visibilitychange", refreshVisible); };
  }, []);
  return [version, setVersion];
}
