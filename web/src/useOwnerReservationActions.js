import { useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";

export default function useOwnerReservationActions(session, setReservations) {
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [dialog, setDialog] = useState(null);

  const busyRef = useRef(false);
  function openDialog(reservation) {
    setActionError("");
    setDialog(reservation);
  }
  async function updateReservation(action, table) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(dialog.id);
    setActionError("");
    try {
      const updated = await apiRequest("/api/reservations/" + dialog.id + "/" + action, {
        method: "PUT", headers: authHeaders(session), body: JSON.stringify(table)
      });
      setReservations(rows => rows.map(row => row.id === updated.id ? updated : row));
      setDialog(updated);
    } catch (error) {
      setActionError(error.message);
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  }
  return { busyId, actionError, dialog, openDialog, closeDialog: () => openDialog(null), updateReservation };
}
