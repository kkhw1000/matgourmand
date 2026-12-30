import { useEffect, useState } from "react";
import { apiRequest, authHeaders } from "./api";
import { applicationStatuses, demoDocument, emptyApplication, publicationRequirements, requiredDocuments, serviceOptions, storeThemes } from "./storeOnboarding.js";

const card = "rounded-3xl border border-[#eadfd4] bg-white p-5 sm:p-7";
const input = "mt-2 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal focus:outline-[#a94444]";
const primary = "min-h-11 rounded-xl bg-[#a94444] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#903939] disabled:opacity-50";
const secondary = "min-h-11 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50";
const danger = "min-h-11 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-800 disabled:opacity-50";
const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" });
const storeStatuses = { OPEN: "예약 접수 중", CLOSED: "예약 접수 중지", HIDDEN: "비공개" };

function useRefreshOnFocus(refresh) {
  useEffect(() => {
    function update() { if (document.visibilityState === "visible") refresh(); }
    function storage(event) { if (event.key === "matgourmand-demo-v1") refresh(); }
    window.addEventListener("focus", update);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("storage", storage);
    };
  }, [refresh]);
}

function Status({ application }) {
  const tint = application.status === "APPROVED" ? "bg-emerald-100 text-emerald-900" : application.status === "REJECTED" ? "bg-red-100 text-red-900" : application.needsRevision ? "bg-amber-100 text-amber-950" : "bg-[#f6e9de] text-[#86402b]";
  return <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${tint}`}>{application.needsRevision ? "보완 요청" : applicationStatuses[application.status]}</span>;
}

function Page({ header, title, subtitle, children }) {
  return <div className="min-h-screen bg-[#fffaf6] text-stone-900">
    <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:px-8">
      {header}
      <main className="mt-7">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-stone-600">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </main>
    </div>
  </div>;
}

function Feedback({ error }) {
  return error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>;
}

function ApplicationFields({ application }) {
  const fields = [["매장명", application.name], ["업종", application.theme], ["연락처", application.phone], ["주소", [application.address, application.addressDetail].filter(Boolean).join(" ")], ["지역", application.region], ["희망 서비스", application.services.join(" · ")], ["상담 요청사항", application.note || "없음"]];
  return <dl className="grid gap-4 text-sm sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-semibold text-stone-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words font-medium">{value}</dd></div>)}</dl>;
}

function ApplicationForm({ application, submit, busy, error }) {
  const [draft, setDraft] = useState(() => ({ ...emptyApplication, ...application }));
  const change = (name, value) => setDraft(previous => ({ ...previous, [name]: value }));
  const field = (name, label, placeholder, maxLength, required = true, type = "text") => <label className="block text-sm font-semibold text-stone-700">{label}<input className={input} type={type} placeholder={placeholder} value={draft[name]} required={required} maxLength={maxLength} onChange={event => change(name, event.target.value)} /></label>;
  return <form className={card} onSubmit={event => { event.preventDefault(); submit(draft); }}>
    <h2 className="text-xl font-bold">{application ? "신청 정보 수정 및 재제출" : "매장 입점 신청"}</h2>
    <p className="mt-2 text-sm text-stone-600">시연 전용 서비스입니다. 실제 개인정보나 사업자 정보를 입력하지 말고 가상의 정보를 사용해 주세요.</p>
    <fieldset disabled={busy} className="mt-6 min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {field("name", "매장명", "예: 맛구르망 시연점", 60)}
        <label className="block text-sm font-semibold text-stone-700">업종<select className={input} value={draft.theme} onChange={event => change("theme", event.target.value)}>{storeThemes.map(theme => <option key={theme}>{theme}</option>)}</select></label>
        {field("phone", "매장 연락처", "예: 010-0000-1234", 30, true, "tel")}
        {field("region", "지역", "예: 성수", 30)}
      </div>
      {field("address", "매장 주소", "예: 서울 성동구 시연로 12", 180)}
      {field("addressDetail", "상세 주소 (선택)", "예: 2층", 100, false)}
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-stone-700">희망 서비스</legend>
        <div className="mt-2 flex flex-wrap gap-2">{serviceOptions.map(service => <label key={service} className="flex items-center gap-2 rounded-xl border border-stone-200 px-4 py-3 text-sm"><input type="checkbox" className="accent-[#a94444]" checked={draft.services.includes(service)} onChange={event => change("services", event.target.checked ? [...draft.services, service] : draft.services.filter(value => value !== service))}/>{service}</label>)}</div>
      </fieldset>
      <label className="block text-sm font-semibold text-stone-700">상담 요청사항 (선택)<textarea className={input} rows={3} maxLength={1000} value={draft.note} onChange={event => change("note", event.target.value)} /></label>
      <Feedback error={error}/>
      <button className={`${primary} w-full sm:w-auto`} disabled={busy || draft.services.length === 0}>{busy ? "제출 중…" : application ? "수정 신청서 제출" : "입점 신청하기"}</button>
    </fieldset>
  </form>;
}

function DocumentForm({ application, submit, busy, error }) {
  const [documents, setDocuments] = useState(application.documents ?? {});
  const [contractAgreed, setContractAgreed] = useState(application.contractAgreed ?? false);
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  async function attach(key, file) {
    if (!file) return;
    if (file.size > 500_000 || !["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"].includes(file.type)) {
      setFileError("500KB 이하의 PDF, JPG, PNG, WebP, TXT 예시 파일을 선택해 주세요.");
      return;
    }
    setFileError(""); setReading(true);
    const reader = new FileReader();
    reader.onload = () => { setDocuments(current => ({ ...current, [key]: { name: file.name, data: reader.result } })); setReading(false); };
    reader.onerror = () => { setFileError("파일을 읽지 못했어요. 다시 선택해 주세요."); setReading(false); };
    reader.readAsDataURL(file);
  }
  return <form className={card} onSubmit={event => { event.preventDefault(); submit({ documents, contractAgreed }); }}>
    <h2 className="text-xl font-bold">계약 및 증빙서류 제출</h2>
    <p className="mt-2 text-sm leading-6 text-stone-600">실제 증빙서류 대신 각 항목의 예시 파일을 첨부할 수 있습니다.</p>
    <fieldset disabled={busy || reading} className="mt-5 min-w-0 space-y-4">
      {requiredDocuments.map(({ key, label }) => <div key={key} className="rounded-2xl border border-stone-200 p-4">
        <p className="font-semibold">{label}</p>
        <p className="mt-1 text-sm text-stone-600 break-all">{documents[key]?.name || "첨부된 파일 없음"}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={secondary} onClick={() => { setFileError(""); setDocuments(current => ({ ...current, [key]: demoDocument(key) })); }}>예시 파일 첨부</button>
          <label className={`${secondary} cursor-pointer`}>파일 선택<input className="sr-only" type="file" accept="application/pdf,image/png,image/jpeg,image/webp,text/plain" aria-label={`${label} 파일 선택`} onChange={event => attach(key, event.target.files[0])}/></label>
          {documents[key] && <a className="text-sm font-semibold text-[#a94444] underline" href={documents[key].data} download={documents[key].name}>파일 확인</a>}
        </div>
      </div>)}
      <label className="flex items-start gap-3 rounded-xl bg-stone-50 p-4 text-sm leading-6"><input type="checkbox" required className="mt-1 accent-[#a94444]" checked={contractAgreed} onChange={event => setContractAgreed(event.target.checked)}/><span>시연용 입점 계약의 내용을 확인했습니다. 승인 후 매장 정보를 직접 설정하고 공개하며 예약 서비스를 운영합니다.</span></label>
      <Feedback error={fileError || error}/>
      <button className={primary} disabled={busy || reading || !contractAgreed || !requiredDocuments.every(({ key }) => documents[key])}>{busy ? "제출 중…" : application.contractAgreed ? "서류 다시 제출" : "계약·서류 제출"}</button>
    </fieldset>
  </form>;
}

const steps = ["PENDING", "REVIEWING", "DOCUMENTS", "APPROVED"];

function Progress({ application }) {
  const active = steps.indexOf(application.status);
  return <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{steps.map((step, index) => <li key={step} className={`rounded-2xl border p-3 text-sm font-semibold ${active >= index ? "border-[#c98c78] bg-[#fff1e8] text-[#a94444]" : "border-stone-200 bg-stone-50 text-stone-500"}`} aria-current={active === index ? "step" : undefined}><span className="mb-1 block text-xs">{active > index ? "완료" : `${index + 1}단계`}</span>{applicationStatuses[step]}</li>)}</ol>;
}

export function OwnerOnboardingPage({ session, store, header, navigate, onStoreChange }) {
  const [application, setApplication] = useState(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingError, setLoadingError] = useState("");
  async function refresh() {
    try { setApplication(await apiRequest("/api/store-applications/me", { headers: authHeaders(session) })); setLoadingError(""); }
    catch (error) { setLoadingError(error.message); }
  }
  useEffect(() => { refresh(); }, [session]);
  useRefreshOnFocus(refresh);

  async function submit(body, documents = false) {
    setBusy(true); setError("");
    try {
      const result = await apiRequest(`/api/store-applications/me${documents ? "/documents" : ""}`, { method: documents ? "PUT" : "POST", headers: authHeaders(session), body: JSON.stringify(body) });
      setApplication(result);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function publish() {
    setBusy(true); setError("");
    try {
      const saved = await apiRequest(`/api/stores/${store.id}/publish`, { method: "PUT", headers: authHeaders(session) });
      onStoreChange(saved);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  const approved = application?.status === "APPROVED";
  const requirements = store ? publicationRequirements(store) : [];
  return <Page title="매장 입점 관리" subtitle="입점 신청부터 검토, 계약 및 승인 결과까지 확인할 수 있습니다." header={header}>
    {loadingError ? <div className={card}><Feedback error={loadingError}/><button className={`${secondary} mt-3`} onClick={refresh}>다시 시도</button></div> : application === undefined ? <p role="status" className={card}>불러오는 중입니다…</p> : <div className="space-y-5">
      {application && <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{application.name}</h2><p className="mt-1 text-xs text-stone-500">최근 처리 {dateFormat.format(new Date(application.updatedAt))}</p></div><div className="flex flex-wrap gap-2 items-center"><Status application={application}/><button type="button" className={secondary} onClick={refresh}>새로고침</button></div></div>
        <Progress application={application}/>
        {application.feedback && <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><strong>{application.needsRevision ? "보완 요청 내용" : "반려 사유"}</strong><p className="mt-1 whitespace-pre-wrap break-words">{application.feedback}</p></div>}
        {!application.needsRevision && application.status === "PENDING" && <p className="mt-4 text-sm text-stone-600">담당자의 검토를 기다리고 있습니다.</p>}
        {!application.needsRevision && application.status === "REVIEWING" && <p className="mt-4 text-sm text-stone-600">담당자가 기본 정보를 검토하고 있습니다.</p>}
        {!application.needsRevision && application.status === "DOCUMENTS" && <p className="mt-4 text-sm text-stone-600">{application.verified ? "계약·서류 확인 완료. 최종 승인을 기다리고 있습니다." : application.contractAgreed ? "서류가 제출되었습니다. 담당자의 확인을 기다리고 있습니다." : "계약 내용을 확인하고 필요한 서류를 제출해 주세요."}</p>}
      </section>}
      {!store && (!application || application.needsRevision || application.status === "REJECTED") && <ApplicationForm key={application?.updatedAt ?? "new"} application={application} submit={submit} busy={busy} error={error}/>}
      {application?.status === "DOCUMENTS" && !application.needsRevision && !application.verified && <DocumentForm key={application.updatedAt} application={application} submit={body => submit(body, true)} busy={busy} error={error}/>}
      {application && !approved && !application.needsRevision && application.status !== "REJECTED" && <section className={card}><h2 className="mb-5 text-lg font-bold">제출한 신청 정보</h2><ApplicationFields application={application}/></section>}
      {(approved || store) && <section className={card}>
        <h2 className="text-xl font-bold">{approved ? "입점 승인이 완료되었습니다" : "등록된 매장이 있습니다"}</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">매장 정보, 사진, 운영시간, 메뉴, 예약 방식과 테이블을 설정하고 매장을 운영할 수 있습니다.</p>
        <div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={() => navigate("/owner/settings")}>매장 설정</button><button className={secondary} onClick={() => navigate("/owner/tables")}>테이블 설정</button><button className={secondary} onClick={() => navigate("/owner")}>예약 관리</button></div>
        {store?.publicationPending ? <div className="mt-5 rounded-2xl bg-[#fff1e8] p-4"><h3 className="font-bold">공개 준비 중</h3><p className="mt-1 text-sm leading-6 text-stone-600">현재 고객에게 매장이 보이지 않습니다. 위 설정을 확인한 뒤 고객에게 매장을 공개해 주세요.</p><ul className="mt-3 space-y-1 text-sm">{requirements.map(({ label, ready }) => <li key={label} className={ready ? "text-emerald-800" : "text-amber-950"}><span aria-hidden="true">{ready ? "✓" : "○"}</span> {label} · {ready ? "설정됨" : "설정 필요"}</li>)}</ul><button type="button" className={`${primary} mt-3`} onClick={publish} disabled={busy || requirements.some(requirement => !requirement.ready)}>{busy ? "공개 중…" : "매장 공개 및 예약 접수 시작"}</button><Feedback error={error}/></div> : store && <p className="mt-4 text-sm font-semibold text-stone-700">매장 운영 상태 · {storeStatuses[store.status]}</p>}
      </section>}
    </div>}
  </Page>;
}

function AdminApplicationDetail({ application, update, busy, error }) {
  const [feedback, setFeedback] = useState("");
  const [check, setCheck] = useState({});
  const reviewable = !application.needsRevision && !["APPROVED", "REJECTED"].includes(application.status);
  const submitted = application.contractAgreed && requiredDocuments.every(({ key }) => application.documents?.[key]);
  return <section className={card} aria-label="신청 상세 및 검토">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs text-stone-500">신청 상세</p><h2 className="mt-1 text-xl font-bold">{application.name}</h2><p className="mt-1 break-all text-sm text-stone-600">{application.ownerName} · {application.ownerEmail}</p></div><Status application={application}/></div>
    <div className="mt-5 border-t border-stone-100 pt-5"><ApplicationFields application={application}/></div>
    {application.feedback && <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><strong>{application.needsRevision ? "보완 요청" : "반려 사유"}</strong><p className="mt-1 whitespace-pre-wrap break-words">{application.feedback}</p></div>}
    {application.status === "DOCUMENTS" || application.verified || application.status === "APPROVED" ? <div className="mt-5 rounded-2xl bg-stone-50 p-4"><h3 className="font-bold">계약·증빙서류 확인</h3><p className="mt-2 text-sm text-stone-600">{application.verified ? "확인 완료" : submitted ? "제출받은 서류와 계약을 확인해 주세요." : "점주가 서류를 제출하기 전입니다."}</p>
      {requiredDocuments.map(({ key, label }) => <div key={key} className="mt-3 flex flex-wrap justify-between gap-2 rounded-xl border border-stone-200 bg-white p-3 text-sm"><label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="accent-[#a94444]" disabled={!submitted || application.verified || !reviewable || busy} checked={application.verified || !!check[key]} onChange={event => setCheck(current => ({ ...current, [key]: event.target.checked }))}/>{label}</label>{application.documents?.[key] ? <a href={application.documents[key].data} download={application.documents[key].name} className="max-w-full break-all text-[#a94444] underline">{application.documents[key].name}</a> : <span className="text-stone-500">미제출</span>}</div>)}
      <label className="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="accent-[#a94444]" checked={application.verified || !!check.contractVerified} disabled={!submitted || application.verified || !reviewable || busy} onChange={event => setCheck(current => ({ ...current, contractVerified: event.target.checked }))}/>계약 내용 확인</label>
      {reviewable && submitted && !application.verified && <button type="button" className={`${secondary} mt-3`} disabled={busy || !check.contractVerified || !requiredDocuments.every(({ key }) => check[key])} onClick={() => update("verify", check)}>계약·서류 확인 완료</button>}
    </div> : null}
    <Feedback error={error}/>
    {reviewable && <div className="mt-5 space-y-4 border-t border-stone-100 pt-5">
      <div className="flex flex-wrap gap-2">
        {application.status === "PENDING" && <button className={primary} disabled={busy} onClick={() => update("review")}>검토 시작</button>}
        {application.status === "REVIEWING" && <button className={primary} disabled={busy} onClick={() => update("documents")}>계약·서류 제출 요청</button>}
        {application.status === "DOCUMENTS" && application.verified && <button className={primary} disabled={busy} onClick={() => update("approve")}>최종 승인</button>}
      </div>
      <label className="block text-sm font-semibold">보완 및 반려 사유<textarea className={input} maxLength={1000} rows={3} value={feedback} onChange={event => setFeedback(event.target.value)} placeholder="점주가 확인할 처리 사유를 입력해 주세요."/></label>
      <div className="flex flex-wrap gap-2"><button className={secondary} disabled={busy || !feedback.trim()} onClick={() => update("supplement", { feedback })}>보완 요청</button><button className={danger} disabled={busy || !feedback.trim()} onClick={() => update("reject", { feedback })}>반려</button></div>
    </div>}
    {application.status === "APPROVED" && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">승인 완료 · 등록된 매장 번호 {application.storeId}</p>}
  </section>;
}

export function AdminOnboardingPage({ session, header, onStoreChange }) {
  const [applications, setApplications] = useState(null);
  const [stores, setStores] = useState([]);
  const [tab, setTab] = useState("applications");
  const [filter, setFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const selected = applications?.find(row => row.id === selectedId);
  async function refresh() {
    try {
      const headers = authHeaders(session);
      const [rows, allStores] = await Promise.all([apiRequest("/api/store-applications", { headers }), apiRequest("/api/stores", { headers })]);
      setApplications(rows.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))); setStores(allStores); setLoadError("");
    } catch (error) { setLoadError(error.message); }
  }
  useEffect(() => { refresh(); }, [session]);
  useRefreshOnFocus(refresh);
  async function update(action, data = {}) {
    setBusy(true); setError("");
    try {
      await apiRequest(`/api/store-applications/${selectedId}/${action}`, { method: "PUT", headers: authHeaders(session), body: JSON.stringify(data) });
      await refresh();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function updateStore(store, status) {
    setBusy(true); setError("");
    try {
      const saved = await apiRequest(`/api/stores/${store.id}/status`, { method: "PUT", headers: authHeaders(session), body: JSON.stringify({ status }) });
      onStoreChange(saved); await refresh();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  const filtered = applications?.filter(row => filter === "ALL" || (filter === "SUPPLEMENT" ? row.needsRevision : row.status === filter));
  return <Page title="입점 운영 관리" subtitle="점주의 신청서를 검토하고 입점 승인 및 등록 매장 상태를 관리합니다." header={header}>
    {loadError ? <div className={card}><Feedback error={loadError}/><button className={`${secondary} mt-3`} onClick={refresh}>다시 시도</button></div> : applications === null ? <p role="status" className={card}>불러오는 중입니다…</p> : <>
      <div className="mb-5 flex flex-wrap justify-between gap-3"><div className="flex gap-2" role="group" aria-label="관리 메뉴"><button className={tab === "applications" ? primary : secondary} aria-pressed={tab === "applications"} onClick={() => { setTab("applications"); setError(""); }}>입점 신청 {applications.length}건</button><button className={tab === "stores" ? primary : secondary} aria-pressed={tab === "stores"} onClick={() => { setTab("stores"); setError(""); }}>등록 매장 {stores.length}개</button></div><button className={secondary} onClick={refresh} disabled={busy}>새로고침</button></div>
      {tab === "applications" ? <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className={card}><h2 className="text-xl font-bold">입점 신청 목록</h2><label className="mt-3 block text-sm font-semibold text-stone-600">상태 필터<select value={filter} className={input} onChange={event => setFilter(event.target.value)}><option value="ALL">전체 상태</option>{Object.entries(applicationStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}<option value="SUPPLEMENT">보완 요청</option></select></label>
          <ul className="mt-4 divide-y divide-stone-100">{filtered.map(row => <li key={row.id}><button type="button" aria-pressed={row.id === selectedId} className={`w-full rounded-xl p-3 text-left hover:bg-stone-50 ${row.id === selectedId ? "bg-[#fff1e8]" : ""}`} onClick={() => { setSelectedId(row.id); setError(""); }}><div className="flex flex-wrap items-center justify-between gap-2"><strong className="break-words">{row.name}</strong><Status application={row}/></div><p className="mt-1 text-xs text-stone-600">{row.ownerName} · {row.theme} · {row.region}</p><p className="mt-1 text-xs text-stone-500">{dateFormat.format(new Date(row.updatedAt))}</p></button></li>)}</ul>
          {!filtered.length && <p className="mt-4 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">해당하는 신청이 없습니다.</p>}
        </section>
        {selected ? <AdminApplicationDetail key={selected.id + selected.updatedAt} application={selected} update={update} busy={busy} error={error}/> : <section className={`${card} text-sm text-stone-600`}>목록에서 신청서를 선택하면 상세 내용을 검토할 수 있습니다.</section>}
      </div> : <section className={card}><h2 className="text-xl font-bold">등록 매장 목록</h2><p className="mt-2 text-sm text-stone-600">입점 승인이 완료된 매장의 운영 상태를 변경할 수 있습니다.</p><Feedback error={error}/><ul className="mt-4 divide-y divide-stone-100">{stores.map(store => <li key={store.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-bold break-words">{store.name}</h3><p className="mt-1 break-words text-sm text-stone-600">{store.address} · {store.theme}</p><p className="mt-1 text-xs font-semibold text-[#a94444]">{store.publicationPending ? "초기 공개 준비 중" : storeStatuses[store.status]}</p></div><label className="text-sm font-semibold text-stone-600">운영 상태<select className={input} disabled={busy} value={store.publicationPending ? "PREPARING" : store.status} onChange={event => updateStore(store, event.target.value)}>{store.publicationPending && <option disabled value="PREPARING">초기 공개 준비 중</option>}{Object.entries(storeStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></li>)}</ul></section>}
    </>}
  </Page>;
}
