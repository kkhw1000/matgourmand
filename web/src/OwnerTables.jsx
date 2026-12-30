import { useState } from "react";
import { defaultMinimum, fixedTables, tableCapacity, validMinimum } from "./tableCapacity.js";
import { customTableNames, defaultTableName } from "./tableNames.js";

const durations = [60, 90, 120, 150];
const step = "size-11 rounded-xl bg-[#fff2eb] text-xl font-semibold text-[#993d3d] hover:bg-[#fce2d5] disabled:opacity-40";
const card = "rounded-3xl border border-[#eee2d8] bg-white p-5 sm:p-7";
const isQuantity = n => Number.isSafeInteger(n) && n >= 0;

function TableNameInputs({ seats, quantity, names, onChange }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details className="w-full rounded-xl bg-[#fffaf6] px-3 sm:px-4" onToggle={e => setExpanded(e.currentTarget.open)}>
      <summary className="cursor-pointer py-3 text-sm font-semibold text-stone-700">
        {seats}인용 테이블 이름 수정 <span className="font-normal text-stone-500">({quantity}개)</span>
      </summary>
      {expanded && <div className="grid grid-cols-1 gap-2 pb-3 sm:grid-cols-2">
        {Array.from({ length: quantity }, (_, index) => {
          const number = index + 1;
          const key = seats + ":" + number;
          const defaultName = defaultTableName(seats, number);
          return <label key={key} className="min-w-0 text-xs font-medium text-stone-600">
            {seats}인용 {number}번
            <input type="text" id={`table-name-${seats}-${number}`} value={names[key] ?? defaultName} placeholder={defaultName}
              aria-label={seats + "인용 " + number + "번 테이블 이름"}
              onChange={e => onChange(key, e.target.value)}
              className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:outline-2 focus:outline-[#a94444]"/>
          </label>;
        })}
      </div>}
    </details>
  );
}

export default function OwnerTables({ store, onSave }) {
  const initialDuration = store.durationMinutes ?? 120;
  const [duration, setDuration] = useState(initialDuration);
  const [custom, setCustom] = useState(!durations.includes(initialDuration));
  const durationMinutes = Number(duration);
  const validDuration = Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 1440;
  function chooseDuration(value, customInput) {
    setDuration(value);
    setCustom(customInput);
    setSaved(false);
    setError("");
  }
  const [rows, setRows] = useState(() => fixedTables(store.tableTypes));
  const [names, setNames] = useState(() => store.tableNames ?? {});
  const [newSize, setNewSize] = useState(null);
  const [sizeError, setSizeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const tableTypes = rows.map(({ seats, quantity, minGuests }) => ({ seats, minGuests: Number(minGuests), quantity: quantity === "" ? NaN : Number(quantity) }));
  const count = tableTypes.reduce((sum, row) => sum + row.quantity, 0);
  const total = tableCapacity(tableTypes);
  const valid = tableTypes.every(row => isQuantity(row.quantity) && row.quantity <= 10000) && isQuantity(total);
  const validMinimums = tableTypes.every(validMinimum);
  const original = fixedTables(store.tableTypes);
  const typesDirty = tableTypes.length !== original.length || tableTypes.some((row, index) => row.seats !== original[index].seats || row.quantity !== original[index].quantity || row.minGuests !== original[index].minGuests)
    || (total > 0 && total !== store.capacityPerSlot);
  const normalizedNames = customTableNames(names, tableTypes);
  const originalNames = customTableNames(store.tableNames, original);
  const namesDirty = Object.keys(normalizedNames).length !== Object.keys(originalNames).length ||
    Object.entries(normalizedNames).some(([key, name]) => originalNames[key] !== name);
  const dirty = typesDirty || namesDirty || durationMinutes !== initialDuration;
  const legacy = !store.tableTypes?.length && !dirty;

  function cancelSize() {
    setNewSize(null);
    setSizeError("");
  }

  function addSize() {
    const seats = Number(newSize);
    if (!Number.isSafeInteger(seats) || seats < 1) return setSizeError("좌석 수는 1 이상의 정수로 입력해 주세요.");
    if (rows.some(row => row.seats === seats)) return setSizeError(seats + "인용 테이블이 이미 있습니다. 목록에서 수량을 조절해 주세요.");
    setRows([...rows, { seats, quantity: 1, minGuests: defaultMinimum(seats) }].sort((a, b) => a.seats - b.seats));
    setSaved(false);
    setError("");
    cancelSize();
  }

  function update(seats, changes) {
    setError("");
    setSaved(false);
    setRows(rows.map(row => row.seats === seats ? { ...row, ...changes } : row));
  }

  function updateName(key, name) {
    setError("");
    setSaved(false);
    setNames(current => ({ ...current, [key]: name }));
  }

  async function save(event) {
    event.preventDefault();
    if (busy || newSize !== null || !dirty || !valid || !validMinimums || !validDuration || !total) return;
    setBusy(true);
    setError("");
    try {
      const changes = {
        ...(typesDirty ? { tableTypes } : {}),
        ...(namesDirty ? { tableNames: normalizedNames } : {}),
        ...(durationMinutes !== initialDuration ? { durationMinutes } : {})
      };
      const updated = await onSave(changes, "tables");
      setNames(updated.tableNames ?? {});
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mt-7">
      <p className="text-sm font-semibold text-[#974340]">{store.name}</p>
      <h1 className="mt-1 text-3xl font-bold">테이블 관리</h1>
      <form onSubmit={save}>
        <fieldset disabled={busy} className="mt-6 grid min-w-0 items-start gap-4 lg:grid-cols-[1fr_22rem]">
          <section className={card}>
            <h2 className="text-xl font-bold">테이블 구성</h2>
            <p className="mt-2 mb-3 text-sm text-stone-600">종류별로 테이블 수를 입력하세요. 사용하지 않는 종류는 0개로 두세요.</p>
            <p className="mb-3 text-sm text-stone-600">각 종류의 이름 수정 메뉴에서 원하는 테이블명을 입력하세요. 비워 두면 기본 이름을 사용합니다.</p>
            {rows.map(({ seats, quantity, minGuests }, index) => {
              const invalidMinimum = !validMinimum(tableTypes[index]);
              const n = tableTypes[index].quantity;
              return (
                <div key={seats} className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 py-3">
                  <div>
                    <label htmlFor={`quantity-${seats}`} className="font-semibold">{seats}인용<span className="hidden sm:inline"> 테이블</span></label>
                    <p className="text-sm text-stone-500">{isQuantity(n * seats) ? n * seats : "–"}석</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label={`${seats}인용 수량 줄이기`} className={step} disabled={!isQuantity(n) || !n} onClick={() => update(seats, { quantity: n - 1 })}>−</button>
                    <input id={`quantity-${seats}`} aria-label={`${seats}인용 테이블 수량`} className="h-11 w-16 rounded-xl border border-stone-300 text-center font-semibold tabular-nums focus:outline-2 focus:outline-[#a94444] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" type="number" inputMode="numeric" required min="0" max="10000" value={quantity} onChange={e => update(seats, { quantity: e.target.value })}/>
                    <button type="button" aria-label={`${seats}인용 수량 늘리기`} className={step} onClick={() => update(seats, { quantity: isQuantity(n) ? n + 1 : 1 })}>＋</button>
                  </div>
                  <label className="flex w-full items-center justify-between gap-2 text-sm text-stone-700 sm:w-auto">
                    최소 이용 인원
                    <span className="flex items-center gap-2">
                      <input type="number" inputMode="numeric" required min="1" max={seats} value={minGuests}
                        aria-label={`${seats}인용 테이블 최소 이용 인원`} aria-invalid={invalidMinimum}
                        className="h-11 w-16 rounded-xl border border-stone-300 text-center font-semibold tabular-nums focus:outline-2 focus:outline-[#a94444] aria-invalid:border-red-700"
                        onChange={e => update(seats, { minGuests: e.target.value })}/>
                      명
                    </span>
                  </label>
                  {invalidMinimum && <p role="alert" className="w-full text-sm text-red-800">최소 이용 인원은 1명부터 {seats}명까지 정수로 입력해 주세요.</p>}
                  {isQuantity(n) && n > 0 && n <= 10000 && <TableNameInputs seats={seats} quantity={n} names={names} onChange={updateName} />}
                </div>
              );
            })}
            {newSize === null ? (
              <button type="button" className="mt-2 min-h-11 w-full rounded-xl border border-dashed border-[#c58b80] text-sm font-semibold text-[#993d3d] hover:bg-[#fff5ec]"
                onClick={() => setNewSize("")}>＋ 테이블 종류 추가</button>
            ) : (
              <div className="mt-2 rounded-2xl bg-[#fff5ec] p-4">
                <label htmlFor="new-table-size" className="text-sm font-semibold">테이블당 좌석 수</label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input id="new-table-size" autoFocus type="number" min="1" inputMode="numeric" placeholder="예: 8"
                    className="h-11 w-20 flex-auto rounded-xl border border-stone-300 bg-white px-2 text-center focus:outline-2 focus:outline-[#a94444]"
                    value={newSize} aria-invalid={!!sizeError} aria-describedby={sizeError ? "size-error" : undefined}
                    onChange={e => { setNewSize(e.target.value); setSizeError(""); }}
                    onKeyDown={e => {
                      if (e.key === "Enter") { e.preventDefault(); addSize(); }
                      if (e.key === "Escape") cancelSize();
                    }}/>
                  <span className="mr-auto text-sm">인용</span>
                  <button type="button" onClick={cancelSize} className="min-h-11 px-2 text-sm">취소</button>
                  <button type="button" onClick={addSize} className="min-h-11 rounded-xl bg-[#a94444] px-4 text-sm font-semibold text-white">추가</button>
                </div>
                {sizeError && <p role="alert" id="size-error" className="mt-2 text-sm text-red-800">{sizeError}</p>}
              </div>
            )}
          </section>
          <section className={card}>
            <h2 className="text-xl font-bold">최대 수용 인원</h2>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#fff5ec] p-4" aria-live="polite">
              <span>{legacy ? "기존 설정" : `테이블 ${valid ? count : "–"}개`}</span>
              <strong className="text-3xl text-[#963d3d]">{legacy ? store.capacityPerSlot : valid ? total : "–"}명</strong>
            </div>
            <p className="mt-4 text-sm leading-6 text-stone-600">{legacy
              ? "처음 테이블 수량을 저장할 때까지 기존 수용 인원이 유지됩니다."
              : "테이블별 좌석 수와 수량으로 계산됩니다."}</p>
            <div className="mt-5 border-t border-stone-100 pt-5">
              <h2 className="text-xl font-bold">테이블 이용 시간</h2>
              <p className="mt-2 text-sm leading-6 text-stone-600">새 예약부터 적용됩니다. 이용 시간이 지나도 퇴점은 직접 처리해 주세요.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {durations.map(minutes => (
                  <button key={minutes} type="button" aria-pressed={!custom && durationMinutes === minutes}
                    className="min-h-11 rounded-xl border border-stone-200 text-sm font-semibold aria-pressed:border-[#a94444] aria-pressed:bg-[#fff2eb] aria-pressed:text-[#993d3d]"
                    onClick={() => chooseDuration(minutes, false)}>{minutes}분</button>
                ))}
                <button type="button" aria-pressed={custom} onClick={() => chooseDuration(duration, true)}
                  className="col-span-2 min-h-11 rounded-xl border border-stone-200 text-sm font-semibold aria-pressed:border-[#a94444] aria-pressed:bg-[#fff2eb] aria-pressed:text-[#993d3d]">직접 입력</button>
              </div>
              {custom && <label className="mt-3 flex items-center gap-2 text-sm">
                이용 시간
                <input type="number" required min="1" max="1440" inputMode="numeric" aria-invalid={!validDuration}
                  value={duration} onChange={e => chooseDuration(e.target.value, true)}
                  className="ml-auto h-11 w-24 rounded-xl border border-stone-300 text-center font-semibold tabular-nums focus:outline-2 focus:outline-[#a94444]"/>
                분
              </label>}
              {!validDuration && <p role="alert" className="mt-2 text-sm text-red-800">1~1,440분 사이의 정수를 입력해 주세요.</p>}
            </div>
            {!valid && <p role="alert" className="mt-3 text-sm text-red-800">수량은 0~10,000 사이의 정수로 입력해 주세요.</p>}
            {valid && !total && !legacy && <p role="alert" className="mt-3 text-sm text-red-800">테이블을 1개 이상 설정해 주세요.</p>}
            {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
            {saved && !dirty && <p role="status" className="mt-3 text-sm text-emerald-800">변경 사항을 저장했습니다.</p>}
            <button type="submit" disabled={busy || newSize !== null || !dirty || !valid || !validMinimums || !validDuration || !total} className="mt-5 min-h-11 w-full rounded-xl bg-[#a94444] px-6 font-semibold text-white hover:bg-[#903939] disabled:opacity-50">{busy ? "저장 중…" : "변경 사항 저장"}</button>
          </section>
        </fieldset>
      </form>
    </main>
  );
}
