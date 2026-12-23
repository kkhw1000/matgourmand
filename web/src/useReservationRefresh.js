import { useEffect, useState } from "react";

export default function useReservationRefresh() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    function refresh(event) {
      if (event.key === "matgourmand-demo-v1") setVersion(current => current + 1);
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  return [version, setVersion];
}
