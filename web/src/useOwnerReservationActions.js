import { useEffect, useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";

export default function useOwnerReservationActions(session, reservations, setReservations, beginMutation) {
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [dialogId, setDialogId] = useState(null);
  const dialog = reservations.find(row => row.id === dialogId) ?? null;
  useEffect(() => {
    if (dialogId !== null && !dialog) setDialogId(null);
  }, [dialogId, dialog]);

  const busyRef = useRef(false);
  function openDialog(reservation) {
    setActionError("");
    setActionMessage("");
    setDialogId(reservation?.id ?? null);
  }
  async function updateReservation(action, table) {
    if (busyRef.current || !dialog) return;
    busyRef.current = true;
    const endMutation = beginMutation();
    setBusyId(dialog.id);
    setActionError("");
    setActionMessage("");
    try {
      const updated = await apiRequest("/api/reservations/" + dialog.id + "/" + action, {
        method: "PUT", headers: authHeaders(session), body: JSON.stringify(table)
      });
      setReservations(rows => rows.map(row => row.id === updated.id ? updated : row).sort((a, b) => Date.parse(a.reservationTime) - Date.parse(b.reservationTime)));
      if (action === "edit") setActionMessage("예약 정보가 변경되었습니다.");
      return true;
    } catch (error) {
      setActionError(error.message);
      return false;
    } finally {
      endMutation();
      busyRef.current = false;
      setBusyId(null);
    }
  }
  const clearActionFeedback = () => { setActionError(""); setActionMessage(""); };
  return { busyId, actionError, actionMessage, clearActionFeedback, dialog, openDialog, closeDialog: () => openDialog(null), updateReservation };
}
