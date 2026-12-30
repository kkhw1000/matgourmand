import { initialHours } from "./storeHours.js";

export const applicationStatuses = {
  PENDING: "승인 대기",
  REVIEWING: "검토 중",
  DOCUMENTS: "계약·서류 확인 중",
  APPROVED: "승인 완료",
  REJECTED: "반려"
};

export const storeThemes = ["한식", "일식", "중식", "이탈리안", "프렌치", "양식", "기타"];
export const serviceOptions = ["좌석 예약", "메뉴 사전 주문"];
export const requiredDocuments = [
  { key: "businessRegistration", label: "사업자등록증" },
  { key: "businessPermit", label: "영업허가증" }
];

export const emptyApplication = { name: "", address: "", addressDetail: "", phone: "", region: "", theme: "한식", services: ["좌석 예약"], note: "" };

export function applicationInformation(input) {
  const fields = Object.keys(emptyApplication).filter(key => key !== "services");
  const info = Object.fromEntries(fields.map(key => [key, typeof input[key] === "string" ? input[key].trim() : ""]));
  if (!info.name || !info.address || !info.region || !info.phone || !storeThemes.includes(info.theme) || !Array.isArray(input.services) || !input.services.length || input.services.some(service => !serviceOptions.includes(service))) {
    throw new Error("매장명, 주소, 지역, 연락처, 업종, 희망 서비스를 확인해 주세요.");
  }
  if (info.name.length > 60 || info.address.length > 180 || info.addressDetail.length > 100 || info.region.length > 30 || info.phone.length > 30 || info.note.length > 1000) {
    throw new Error("입력하신 정보가 너무 깁니다.");
  }
  return { ...info, services: [...new Set(input.services)] };
}

export function demoDocument(key) {
  const label = requiredDocuments.find(document => document.key === key)?.label;
  return { name: `${label}_시연예시.txt`, data: `data:text/plain;charset=utf-8,${encodeURIComponent(`${label}\n맛구르망 시연 전용 예시 서류입니다.\n실제 발급 서류가 아니며 개인 및 사업자 정보가 포함되어 있지 않습니다.`)}` };
}

function submittedDocuments(input) {
  if (!input.contractAgreed) throw new Error("시연 계약 내용을 확인해 주세요.");
  const documents = {};
  for (const { key, label } of requiredDocuments) {
    const document = input.documents?.[key];
    if (!document || typeof document.name !== "string" || !document.name.trim() || document.name.length > 150 || typeof document.data !== "string" || document.data.length > 720_000 || !/^data:(?:text\/plain;|application\/pdf;base64,|image\/(?:png|jpeg|webp);base64,)/.test(document.data)) {
      throw new Error(`${label} 예시 파일을 첨부해 주세요.`);
    }
    documents[key] = { name: document.name, data: document.data };
  }
  return documents;
}

const now = () => new Date().toISOString();

export function submitApplication(user, previous, input) {
  if (previous && previous.status !== "REJECTED" && !previous.needsRevision) throw new Error("현재 상태에서는 신청서를 다시 제출할 수 없습니다.");
  return {
    id: previous?.id ?? globalThis.crypto.randomUUID(), ownerId: user.id, ownerName: user.name, ownerEmail: user.email,
    ...applicationInformation(input), status: "PENDING", needsRevision: false,
    createdAt: previous?.createdAt ?? now(), updatedAt: now(), feedback: "", documents: {}, contractAgreed: false, verified: false
  };
}

export function submitDocuments(application, input) {
  if (application.status !== "DOCUMENTS" || application.needsRevision) throw new Error("현재 상태에서는 계약 서류를 제출할 수 없습니다.");
  return { ...application, documents: submittedDocuments(input), contractAgreed: true, verified: false, feedback: "", updatedAt: now() };
}

export function publicationRequirements(store) {
  return [
    { label: "매장 소개", ready: Boolean(store.description?.trim()) },
    { label: "운영시간", ready: store.hours?.length === 7 },
    { label: "테이블 구성", ready: (store.tableTypes ?? []).some(table => table.quantity > 0) },
    { label: "예약 방식에 맞는 메뉴", ready: store.reservationMode !== "MENU_REQUIRED" || (store.menu ?? []).some(item => item.visible !== false && !item.soldOut) }
  ];
}

export function reviewApplication(application, action, input) {
  const { status } = application;
  const change = { updatedAt: now() };
  if (application.needsRevision || ["APPROVED", "REJECTED"].includes(status)) throw new Error("현재 상태에서는 처리할 수 없습니다.");
  if (action === "review" && status === "PENDING") return { ...application, ...change, status: "REVIEWING" };
  if (action === "documents" && status === "REVIEWING") return { ...application, ...change, status: "DOCUMENTS" };
  if (["supplement", "reject"].includes(action)) {
    const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
    if (!feedback || feedback.length > 1000) throw new Error("사유를 1~1000자로 입력해 주세요.");
    return { ...application, ...change, status: action === "reject" ? "REJECTED" : status, feedback, needsRevision: action === "supplement", verified: false };
  }
  if (action === "verify" && status === "DOCUMENTS" && application.contractAgreed && requiredDocuments.every(({ key }) => application.documents[key]) && input.contractVerified === true && requiredDocuments.every(({ key }) => input[key] === true)) {
    return { ...application, ...change, verified: true };
  }
  if (action === "approve" && status === "DOCUMENTS" && application.verified) {
    return { ...application, ...change, status: "APPROVED", feedback: "", approvedAt: now() };
  }
  throw new Error("현재 상태에서는 처리할 수 없습니다. 제출된 서류와 계약 확인 여부를 확인해 주세요.");
}

export function createApprovedStore(application, existingStores) {
  return {
    id: Math.max(0, ...existingStores.map(store => Number(store.id))) + 1,
    ownerId: application.ownerId, name: application.name, address: application.address,
    addressDetail: application.addressDetail, phone: application.phone, region: application.region,
    theme: application.theme, averagePrice: null, description: "", status: "HIDDEN", publicationPending: true,
    capacityPerSlot: 6, durationMinutes: 120, hours: initialHours, menu: [], reservationMode: "SEAT_ONLY"
  };
}
