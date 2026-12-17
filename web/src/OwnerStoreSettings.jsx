import { initialHours } from "./storeHours.js";
import MenuThumbnail from "./MenuThumbnail";
import { reservationMode, reservationModes } from "./reservationMode";
import { motion, useReducedMotion } from "motion/react";
import { menuCategories, menuStatus, publicMenu } from "./menuData.js";
import { useEffect, useRef, useState } from "react";
import "./OwnerStoreSettings.css";
import { createPortal } from "react-dom";
import OwnerReservationDialog from "./OwnerReservationDialog";
import useOwnerReservationActions from "./useOwnerReservationActions";
import { isValidMenuPrice } from "./menuPrice.js";

const days = ["월","화","수","목","금","토","일"];
const blankMenu = {category:"기타",soldOut:false,visible:true,name:"",price:"",description:"",image:""};
const paths = {
  store:"M3 10v11h18V10M2 8l2-6h16l2 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 8M9 21v-6h6v6",
  pin:"M12 22S3 14 3 10a9 9 0 1 1 18 0c0 4-9 12-9 12M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  clock:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 3",
  menu:"M3 2v6q0 3 4 3t4-3V2M7 2v20M20 22V2q-5 2-5 12h5",
  edit:"M3 21l1-5L18 2l4 4L8 20zM15 5l4 4",
  eye:"M1 12Q12 -4 23 12Q12 28 1 12M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  camera:"M2 6h5l2-3h6l2 3h5v15H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"
};
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function normalize(store) {
  return {...store, thumbnail:store.thumbnail?.startsWith("bg-") ? "" : store.thumbnail || "",
    reservationMode:reservationMode(store).value,
    capacityPerSlot:String(store.capacityPerSlot ?? ""),
    description:store.description || "", address:store.address || "", addressDetail:store.addressDetail || "",
    hours:store.hours?.length === 7 ? store.hours : initialHours, menu:(store.menu || []).map(item => ({...item,...menuStatus(item)}))};
}

function Photo({src, onChange, busy, setBusy, menu=false}) {
  const input = useRef(null);
  const [error,setError] = useState("");
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 10*1024*1024) throw new Error();
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1,(menu ? 640 : 1440)/Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "white";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      onChange(canvas.toDataURL("image/jpeg",0.82));
    } catch {
      setError("10MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <div className="os-photo">
      {src && <img src={src} alt={menu ? "메뉴 사진" : "매장 대표 사진"}/>}
      <input hidden type="file" aria-label={menu ? "메뉴 사진" : "매장 대표 사진"} ref={input} accept="image/png,image/jpeg,image/webp" onChange={upload}/>
      <button type="button" disabled={busy} onClick={() => input.current.click()}><Icon name="camera"/>{src ? "사진 변경" : "사진 등록"}</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}

function MenuList({items,edit,update,filter="전체"}) {
  const reduced = useReducedMotion();
  const gesture = useRef(null);
  const [drag,setDrag] = useState(null);
  const [landed,setLanded] = useState(null);
  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(() => setLanded(null),900);
    return () => clearTimeout(timer);
  },[landed]);
  useEffect(() => () => cancelAnimationFrame(gesture.current?.frame),[]);
  function startDrag(event,from) {
    if (event.button !== 0 || !event.isPrimary || gesture.current) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const card = handle.parentElement;
    const state = {from,to:from,id:event.pointerId,y:event.clientY,card,
      offset:event.clientY-card.getBoundingClientRect().top};
    gesture.current = state;
    setDrag({from,to:from});
    state.track = function track() {
      const {y} = state;
      const speed = y < 58 ? -12 : y > window.innerHeight-58 ? 12 : 0;
      if (speed) window.scrollBy({top:speed,behavior:"instant"});
      const cards = Array.from(card.parentElement.children);
      const to = cards.reduce((result,row,index) => {
        if (row === card) return result;
        const box = row.getBoundingClientRect();
        return result + Number(y >= box.top+box.height/2);
      },0);
      if (to !== state.to) {
        state.to = to;
        setDrag({from,to});
      }
      const delta = y-state.offset-card.getBoundingClientRect().top;
      state.distance = (state.distance ?? 0)+delta;
      card.style.translate = "0 "+state.distance+"px";
      state.frame = requestAnimationFrame(track);
    }
    state.track();
  }
  function finishDrag(commit) {
    const state = gesture.current;
    if (!state) return;
    cancelAnimationFrame(state.frame);
    state.card.style.removeProperty("translate");
    gesture.current = null;
    setDrag(null);
    if (commit) move(state.from,state.to);
  }
  const [announcement,setAnnouncement] = useState("");
  const matches = item => filter === "전체" || item.category === filter;
  const shown = items.filter(matches);
  function move(from,to) {
    if (from == null || from === to || to < 0 || to >= shown.length) return;
    const ordered = [...shown];
    ordered.splice(to,0,...ordered.splice(from,1));
    let index = 0;
    update(items.map(item => matches(item) ? ordered[index++] : item));
    setLanded({id:shown[from].id});
    setAnnouncement(shown[from].name+" 메뉴를 "+(to+1)+"번째로 이동했습니다.");
  }
  function toggle(item,key) {
    update(items.map(m => item === m ? {...m,[key]:!m[key]} : m));
  }
  return <>
    <span className="sr-only" role="status">{announcement}</span>
    <div className={edit ? "os-menu os-manage" : "os-menu"}>
      {!shown.length && <p>등록된 메뉴가 없습니다.</p>}
      {shown.map((item,index) => <motion.div key={item.id} layout={!!edit && !reduced ? "position" : false}
        transition={{layout:{duration:0.26,ease:"easeOut"}}}
        className={[
          !item.visible && "os-stopped",
          drag?.from === index && "os-dragging",
          drag?.to === index && drag.from !== index && (drag.from < index ? "os-after" : "os-before"),
          landed?.id === item.id && "os-landed"
        ].filter(Boolean).join(" ")}>
        {edit && <button type="button" className="os-grip" aria-label={item.name+" 순서 변경"}
          aria-description="위아래 방향키로 순서를 바꿀 수 있습니다." aria-keyshortcuts="ArrowUp ArrowDown"
          onPointerDown={event => startDrag(event,index)}
          onPointerMove={event => {if (gesture.current?.id === event.pointerId) gesture.current.y = event.clientY;}}
          onPointerUp={event => {
            const state = gesture.current;
            if (state?.id !== event.pointerId) return;
            state.y = event.clientY;
            cancelAnimationFrame(state.frame);
            state.track();
            finishDrag(true);
          }}
          onLostPointerCapture={() => finishDrag(false)}
          onPointerCancel={() => finishDrag(false)}
          onKeyDown={event => {
            if (event.key === "Escape") finishDrag(false);
            if (gesture.current || !["ArrowUp","ArrowDown"].includes(event.key)) return;
            event.preventDefault();
            move(index,index + (event.key === "ArrowUp" ? -1 : 1));
          }}>⠿</button>}
        <MenuThumbnail item={item}/>
        <div className="os-copy">
          <small>{item.category}</small>
          <div><b>{item.name}</b>{item.soldOut && <span className="sr-only"> 품절</span>}</div>
          <p>{Number(item.price).toLocaleString("ko-KR")}원</p>
          {item.description && <small>{item.description}</small>}
        </div>
        {edit && <div className="os-tools">
          <button type="button" className="os-sold" aria-label={item.name+" 품절"} aria-pressed={item.soldOut}
            disabled={!item.visible} onClick={() => toggle(item,"soldOut")}>품절</button>
          <button type="button" role="switch" aria-label={item.name+" 판매"} aria-checked={item.visible} onClick={() => toggle(item,"visible")}>
            <span aria-hidden="true" className="os-track"/>
            {item.visible ? "판매중" : "판매중지"}
          </button>
          <button type="button" aria-label={item.name+" 수정"} onClick={() => edit(item)}><Icon name="edit"/></button>
        </div>}
      </motion.div>)}
    </div>
  </>;
}

function Modal({title,close,children}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  },[]);
  return <dialog ref={ref} aria-labelledby="os-title" onCancel={e => {e.preventDefault(); close();}}>
    <div className="os-row"><h2 id="os-title">{title}</h2><button type="button" aria-label="닫기" onClick={close}>×</button></div>
    {children}
  </dialog>;
}

function MenuEditor({item,close,apply}) {
  const [draft,setDraft] = useState({...blankMenu,...item});
  const [busy,setBusy] = useState(false);
  const [remove,setRemove] = useState(false);
  const change = fields => setDraft(current => ({...current,...fields}));
  return <Modal title={item.id != null ? "메뉴 수정" : "메뉴 등록"} close={close}>
    <form onSubmit={e => {
      e.preventDefault();
      if (!busy && isValidMenuPrice(draft.price)) apply({...draft,id:draft.id ?? crypto.randomUUID(),price:Number(draft.price),name:draft.name.trim(),description:draft.description?.trim() || ""});
    }}>
      <Photo menu src={draft.image} busy={busy} setBusy={setBusy} onChange={image => change({image})}/>
      <label>카테고리<select value={draft.category} onChange={e => change({category:e.target.value})}>
        {menuCategories.map(category => <option key={category}>{category}</option>)}
      </select></label>
      <label>메뉴명<input required pattern=".*\S.*" maxLength={60} value={draft.name} onChange={e => change({name:e.target.value})}/></label>
      <label>가격 (원)<input type="number" inputMode="numeric" min="100" step="10" max="999999999" required
        aria-describedby="os-price-hint" aria-invalid={draft.price !== "" && !isValidMenuPrice(draft.price)}
        value={draft.price} onChange={e => change({price:e.target.value})}/></label>
      <small id="os-price-hint">100원 이상, 10원 단위로 입력해 주세요.</small>
      <label>한 줄 소개 (선택)<input maxLength={100} placeholder="예) 제철 나물과 표고버섯을 올린 솥밥" value={draft.description || ""} onChange={e => change({description:e.target.value})}/></label>
      {remove ? <><p>이 메뉴를 삭제할까요?</p><div className="os-actions">
        <button type="button" onClick={() => setRemove(false)}>취소</button>
        <button type="button" className="os-primary" onClick={() => apply(null)}>삭제 확인</button>
      </div></> : <div className="os-actions">
        {item.id != null && <button type="button" onClick={() => setRemove(true)}>삭제</button>}
        <button type="submit" className="os-primary" disabled={busy}>적용</button>
      </div>}
    </form>
  </Modal>;
}

function DayHours({day,value,update}) {
  const pause = value.breakStart !== "" || value.breakEnd !== "";
  const [breaking,setBreaking] = useState(pause);
  const field = (name,label) => <input aria-label={day+"요일 "+label} type="time" required value={value[name]} onChange={e => update({[name]:e.target.value})}/>;
  return <div className="os-day">
    <div className="os-row"><b>{day}요일</b>
      <label><input type="checkbox" checked={value.closed} onChange={e => update({closed:e.target.checked})}/>정기 휴무</label>
    </div>
    {!value.closed && <>
      <div className="os-time"><span>영업시간</span>{field("open","영업 시작")} ~ {field("close","영업 종료")}</div>
      <div className="os-time"><label><input type="checkbox" checked={breaking} onChange={e => {
        setBreaking(e.target.checked);
        update(e.target.checked ? {breakStart:"13:00",breakEnd:"17:30"} : {breakStart:"",breakEnd:""});
      }}/>브레이크 타임</label>
        {breaking && <>{field("breakStart","휴식 시작")} ~ {field("breakEnd","휴식 종료")}</>}
      </div>
    </>}
  </div>;
}

function HoursSummary({hours}) {
  return <div className="os-hours">{hours.map((h,i) => <div key={i}>
    <b>{days[i]}요일</b>{h.closed ? "정기 휴무" : <>{h.open} ~ {h.close}
      {h.breakStart && <small>휴식 {h.breakStart} ~ {h.breakEnd}</small>}</>}
  </div>)}</div>;
}

function RejectionMessages({session}) {
  const {busyId,actionError,dialog,messages,closeDialog,loadMessageDialog,saveMessages} = useOwnerReservationActions(session);
  const [notice,setNotice] = useState("");
  const opener = useRef(null);
  const restoreFocus = () => requestAnimationFrame(() => opener.current?.focus());
  return <section className="mt-5">
    <div className="os-row">
      <div>
        <h2>예약 거절 안내</h2>
        <small>자주 사용하는 안내 문구는 매장 정보와 별도로 저장됩니다.</small>
      </div>
      <button type="button" ref={opener} aria-haspopup="dialog" disabled={busyId !== null}
        onClick={() => { setNotice(""); loadMessageDialog("templates"); }}>
        {busyId !== null && !dialog ? "문구 불러오는 중…" : "거절 안내 문구 관리"}
      </button>
    </div>
    {!dialog && actionError && <p role="alert">{actionError}</p>}
    {notice && <p role="status">{notice}</p>}
    {dialog && createPortal(<OwnerReservationDialog dialog={dialog} messages={messages}
      busy={busyId !== null} error={actionError}
      onClose={() => { closeDialog(); restoreFocus(); }}
      onSave={drafts => saveMessages(drafts, () => {
        setNotice("거절 안내 문구를 저장했어요.");
        restoreFocus();
      })}/>,document.body)}
  </section>;
}

const tabNames = ["매장 기본정보","메뉴 관리"];

export default function OwnerStoreSettings({store,onSave,session}) {
  const [draft,setDraft] = useState(() => normalize(store));
  const [busy,setBusy] = useState(false);
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState(draft);
  const [errors,setErrors] = useState({});
  const [toast,setToast] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null),3200);
    return () => clearTimeout(timer);
  },[toast]);
  const [preview,setPreview] = useState(false);
  const [editor,setEditor] = useState(null);
  const [tab,setTab] = useState(0);
  const [filter,setFilter] = useState("전체");
  const [hoursEdit,setHoursEdit] = useState(null);
  const [hoursError,setHoursError] = useState("");
  const hoursPanel = useRef(null);
  const hours = hoursEdit ?? draft.hours;
  const capacity = Number(draft.capacityPerSlot);
  const validCapacity = Number.isSafeInteger(capacity) && capacity > 0;
  const dirty = [
    ["thumbnail","address","addressDetail","description","reservationMode","capacityPerSlot"].some(key => draft[key] !== saved[key]) ||
      JSON.stringify(hours) !== JSON.stringify(saved.hours),
    draft.menu.length !== saved.menu.length || draft.menu.some((item,index) =>
      ["id","name","price","description","category","image","soldOut","visible"].some(key => item[key] !== saved.menu[index][key]))
  ];
  function setError(index,message) {
    setErrors(previous => ({...previous,[index]:message}));
  }
  const saveError = errors[tab] || (tab === 0 && hoursError);
  function discard() {
    setError(tab,"");
    if (tab === 0) {
      setDraft(current => ({...saved,menu:current.menu}));
      setHoursEdit(null);
      setHoursError("");
    } else {
      setDraft(current => ({...current,menu:saved.menu}));
    }
    document.getElementById("os-tab-"+tab)?.focus({preventScroll:true});
  }
  function change(fields) {
    setDraft(prev => ({...prev,...fields}));
    setError(fields.menu ? 1 : 0,"");
  }
  function validHours() {
    const missing = hoursPanel.current?.querySelector("input:invalid");
    if (missing) {
      setHoursError("영업시간과 휴식 시간의 빈칸을 채워 주세요.");
      return missing.reportValidity();
    }
    const invalid = hours.findIndex(h => !h.closed && (!h.open || !h.close || h.open >= h.close ||
      ((h.breakStart || h.breakEnd) && !(h.open < h.breakStart && h.breakStart < h.breakEnd && h.breakEnd < h.close))));
    if (invalid >= 0) {
      setHoursEdit(hours);
      setHoursError(days[invalid]+"요일 영업 시작과 종료 시각, 영업시간 내 휴식 시간을 확인해 주세요.");
      hoursPanel.current?.scrollIntoView({block:"nearest"});
      return false;
    }
    setHoursError("");
    return true;
  }
  async function save(e) {
    e.preventDefault();
    if (!dirty[tab] || busy || saving) return;
    setError(tab,"");
    setToast(null);
    if (tab === 0) {
      if (!draft.address.trim()) return setError(0,"매장 주소를 입력해 주세요.");
      if (!validCapacity) {
        setError(0,"최대 수용 인원은 1명 이상의 정수로 입력해 주세요.");
        e.currentTarget.elements.capacityPerSlot.focus();
        return;
      }
      if (!validHours()) return;
    } else if (draft.menu.some(item => !isValidMenuPrice(item.price))) {
      return setError(1,"메뉴 가격은 100원 이상, 10원 단위로 입력해 주세요.");
    }
    setSaving(true);
    try {
      const profile = tab === 0;
      const payload = profile ? {...draft,hours,capacityPerSlot:capacity,address:draft.address.trim(),addressDetail:draft.addressDetail.trim()} : draft;
      const result = normalize(await onSave(payload,profile ? "profile" : "menu"));
      const merge = previous => profile ? {...result,menu:previous.menu} : {...previous,menu:result.menu};
      setDraft(merge);
      setSaved(merge);
      if (profile) setHoursEdit(null);
      setToast({text:tabNames[tab]+" 탭의 변경사항이 저장되었습니다."});
    } catch (error) {
      setError(tab,error.message || "저장에 실패했습니다. 다시 시도해 주세요.");
    } finally { setSaving(false); }
  }
  return <div className={"owner-settings" + (dirty[tab] ? " os-has-changes" : "")}>
    <form noValidate onSubmit={save}>
      <div className="os-row os-title">
        <h1>매장 설정</h1>
        <div className="os-actions">
          <button type="button" disabled={busy} onClick={() => setPreview(true)}><Icon name="eye"/>미리보기</button>
        </div>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {toast && <div className="os-toast"><span aria-hidden="true">✓</span>{toast.text}</div>}
      </div>
      <div role="tablist" aria-label="매장 설정" className="os-tabs">
        {tabNames.map((title,index) =>
          <button type="button" role="tab" id={"os-tab-"+index} key={title} aria-controls={"os-panel-"+index}
            tabIndex={tab === index ? 0 : -1} aria-selected={tab === index} onClick={() => setTab(index)}
            onKeyDown={event => {
              if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1-index;
              setTab(next);
              document.getElementById("os-tab-"+next).focus();
            }}>{title}{dirty[index] && <span className="os-dirty"><span aria-hidden="true">●</span> 미저장</span>}</button>)}
      </div>
      <div role="tabpanel" id="os-panel-0" aria-labelledby="os-tab-0" hidden={tab !== 0}>
      <fieldset disabled={saving}>
        <section className="os-wide">
          <div className="os-row">
            <h2 id="mode-title">예약 방식</h2>
            <span className="os-current-mode">현재 적용 중 · {reservationMode(saved).label}</span>
          </div>
          {draft.reservationMode !== saved.reservationMode &&
            <p className="os-pending-mode" aria-live="polite">저장 전 선택 · {reservationMode(draft).label} — 매장 기본정보를 저장하면 적용됩니다.</p>}
          <div className="os-modes" role="radiogroup" aria-labelledby="mode-title">
            {reservationModes.map(({value,label,description}) => (
              <label key={value}>
                <input type="radio" name="reservationMode" value={value} checked={draft.reservationMode === value}
                  onChange={() => change({reservationMode:value})} />
                <span>{label}<small>{description}</small></span>
              </label>
            ))}
          </div>
          {draft.reservationMode === "MENU_REQUIRED" && !publicMenu(saved.menu).some(item => !item.soldOut) &&
            <p role="status">현재 주문 가능한 메뉴가 없어 예약할 수 없습니다. 메뉴 관리에서 판매할 메뉴를 저장해 주세요.</p>}
        </section>
      </fieldset>
      <RejectionMessages session={session}/>
      <fieldset className="mt-5" disabled={saving}>
        <section>
          <h2><Icon name="store"/>매장 프로필</h2>
          <Photo src={draft.thumbnail} busy={busy} setBusy={setBusy} onChange={thumbnail => change({thumbnail})}/>
          <label className="os-name">매장명<input value={draft.name} readOnly/></label>
          <small>매장명 변경은 1:1 문의를 통해 요청해 주세요.</small>
          <label>매장 소개<textarea className="owner-textarea" rows={4} placeholder="매장의 분위기와 대표 메뉴를 소개해 주세요." value={draft.description} onChange={e => change({description:e.target.value})}/></label>
        </section>
        <section>
          <h2><Icon name="pin"/>매장 정보</h2>
          <label>매장 주소<input required value={draft.address} onChange={e => change({address:e.target.value})}/></label>
          <input aria-label="상세 주소" placeholder="상세 주소 (층, 호수 등)" value={draft.addressDetail} onChange={e => change({addressDetail:e.target.value})}/>
          <label htmlFor="os-capacity">최대 수용 인원</label>
          <div className="os-capacity">
            <input id="os-capacity" name="capacityPerSlot" type="number" required min="1" step="1" inputMode="numeric"
              aria-describedby="os-capacity-note" aria-invalid={!validCapacity} value={draft.capacityPerSlot}
              onChange={e => change({capacityPerSlot:e.target.value})}/>
            <span>명</span>
          </div>
          <small id="os-capacity-note">같은 시각에 시작하는 예약을 합산해 받을 수 있는 최대 인원입니다.</small>
          <div className="os-row os-rule">
            <h2><Icon name="clock"/>운영시간</h2>
            {hoursEdit ? <div className="os-actions">
              <button type="button" onClick={() => {setHoursEdit(null); setHoursError("");}}>취소</button>
              <button type="button" className="os-primary" onClick={() => {
                if (!validHours()) return;
                change({hours});
                setHoursEdit(null);
              }}>수정완료</button>
            </div> : <button type="button" onClick={() => setHoursEdit(draft.hours)}>요일별 설정 ›</button>}
          </div>
          <div ref={hoursPanel}>
            {hoursError && <p role="alert">{hoursError}</p>}
            {hoursEdit ? hours.map((h,i) => <DayHours key={i} day={days[i]} value={h}
              update={patch => {
                setHoursError("");
                setHoursEdit(hours.map((day,j) => i === j ? {...day,...patch} : day));
              }}/>) : <HoursSummary hours={hours}/>}
          </div>
        </section>
      </fieldset>
      </div>
      <div role="tabpanel" id="os-panel-1" aria-labelledby="os-tab-1" hidden={tab !== 1}>
      <fieldset disabled={saving}>
        <section className="os-wide">
          <div className="os-row">
            <h2><Icon name="menu"/>메뉴 관리 <small>{draft.menu.length}개</small></h2>
            <button type="button" className="os-primary" onClick={() => setEditor({...blankMenu,category:filter === "전체" ? "기타" : filter})}>＋ 메뉴 등록</button>
          </div>
          <div className="os-filters" role="group" aria-label="메뉴 카테고리">
            {["전체",...menuCategories].map(name => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
          </div>
          <small>왼쪽 손잡이를 드래그해 순서를 변경하세요. 품절 메뉴는 고객에게 표시되고, 판매를 중지하면 숨겨집니다.</small>
          <MenuList items={draft.menu} edit={setEditor} filter={filter} update={menu => change({menu})}/>
        </section>
      </fieldset>
      </div>
      {dirty[tab] && <div key={tab} className="os-savebar" role="group" aria-label={tabNames[tab]+" 변경사항"}>
        <div>
          <strong><span aria-hidden="true" className="os-change-dot">●</span>변경사항이 저장되지 않았습니다.</strong>
          {saveError && <p role="alert">{saveError}</p>}
        </div>
        <div className="os-actions">
          <button type="button" disabled={busy || saving} onClick={discard}>변경 취소</button>
          <button type="submit" className="os-primary" disabled={busy || saving}>{saving ? "저장 중…" : "저장하기"}</button>
        </div>
      </div>}
    </form>
    {editor && <MenuEditor item={editor} close={() => setEditor(null)} apply={item => {
      change({menu:!item ? draft.menu.filter(m => m.id !== editor.id) :
        editor.id == null ? [...draft.menu,item] : draft.menu.map(m => m.id === editor.id ? item : m)});
      if (item && filter !== "전체") setFilter(item.category);
      setEditor(null);
    }}/>}
    {preview && <Modal title="매장 미리보기" close={() => setPreview(false)}>
      {draft.thumbnail && <div className="os-photo"><img src={draft.thumbnail} alt="매장 대표 사진"/></div>}
      <h2>{draft.name}</h2>
      <p>{reservationMode(draft).label} · {reservationMode(draft).description}</p>
      <p className="os-description">{draft.description}</p>
      <p>{draft.address} {draft.addressDetail}</p>
      <p>예약 시작 시각별 최대 수용 인원 · {validCapacity ? capacity+"명" : "입력 확인 필요"}</p>
      <h2 className="os-rule">운영시간</h2><HoursSummary hours={hours}/>
      <h2 className="os-rule">메뉴</h2><MenuList items={publicMenu(draft.menu)}/>
    </Modal>}
  </div>;
}
