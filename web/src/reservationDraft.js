export function getReservationDraft() {
  try {
    return JSON.parse(window.sessionStorage.getItem("matgourmand-reservation-draft"));
  } catch {
    return null;
  }
}
