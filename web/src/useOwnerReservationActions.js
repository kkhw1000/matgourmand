import { useRef, useState } from "react";
import { apiRequest, authHeaders } from "./api";

export default function useOwnerReservationActions(session, setReservations) {
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [messages, setMessages] = useState([]);
  const busyRef = useRef(false);

  const openDialog = (kind, reservation) => {
    setActionError("");
    setDialog({ kind, reservation });
  };

  const closeDialog = () => {
    setActionError("");
    setDialog(null);
  };

  const runAction = async (id, action) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(id);
    setActionError("");
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof TypeError ? "서버에 연결할 수 없습니다." : error.message);
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  };

  const updateReservation = (reservation, action, message) => runAction(reservation.id, async () => {
    const updated = await apiRequest(`/api/reservations/${reservation.id}/${action}`, {
      method: "PUT",
      headers: authHeaders(session),
      body: message ? JSON.stringify({ message }) : undefined
    });
    setReservations((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
    openDialog(action === "confirm" ? "confirmed" : "rejected", { ...reservation, ...updated });
  });

  const loadMessageDialog = (kind, reservation) => runAction(reservation?.id ?? "templates", async () => {
    setMessages(await apiRequest("/api/owner/rejection-messages", { headers: authHeaders(session) }));
    openDialog(kind, reservation);
  });

  const saveMessages = (drafts, onSaved) => runAction("templates", async () => {
    const saved = await apiRequest("/api/owner/rejection-messages", {
      method: "PUT",
      headers: authHeaders(session),
      body: JSON.stringify(drafts)
    });
    setMessages(saved);
    closeDialog();
    onSaved();
  });

  return { busyId, actionError, dialog, messages, openDialog, closeDialog, updateReservation, loadMessageDialog, saveMessages };
}
