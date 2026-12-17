import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowDownUp, Barcode, CircleCheckBig, Search, Sun, Cloud, CloudRain, CloudSnow, CloudFog, LogIn, LogOut, X, type LucideIcon } from "lucide-react";
import { getInverter, getHistoryEntries, getInverters, getRecentInventory, inventoryOperation, updateInverter, type RecentEvent } from "./api";
import { firmwareComponents, firmwareInputPattern, firmwareOnlyPatch, matchesStatusFilter, operationLabels, operationNotice, operationStates, formatSeoulClock, weatherKind, statusLabels, statusOptions, type Operation } from "./inventory";
import type { HistoryListEntry, Inverter, InverterType, RegisteredLocation } from "./types";

export function AnimatedIcon({ icon: Icon, size = 26, autoPlay = false }: { icon: LucideIcon; size?: number; autoPlay?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const host = svg.closest("button, a, label") ?? svg.parentElement;
    const play = () => {
      if (!svg.animate) return;
      svg.getAnimations().forEach(a => a.cancel());
      svg.animate([{ transform: "scale(1) rotate(0deg)" }, { transform: "scale(1.14) rotate(-7deg)" }, { transform: "scale(1) rotate(0deg)" }], { duration: 550, easing: "ease-out" });
      svg.querySelectorAll<SVGGeometryElement>("path,polyline,line,circle,rect").forEach((part) => {
        part.getAnimations().forEach(a => a.cancel());
        let length = 60;
        try { length = part.getTotalLength(); } catch { /* An SVG primitive may not expose its length. */ }
        part.animate([{ strokeDasharray: `${length}`, strokeDashoffset: length }, { strokeDasharray: `${length}`, strokeDashoffset: 0 }], { duration: 650, easing: "ease-out" });
      });
    };
    host?.addEventListener("pointerenter", play);
    host?.addEventListener("click", play);
    host?.addEventListener("focus", play);
    const timer = autoPlay ? window.setTimeout(play, 100) : undefined;
    return () => { host?.removeEventListener("pointerenter", play); host?.removeEventListener("click", play); host?.removeEventListener("focus", play); window.clearTimeout(timer); };
  }, [autoPlay]);
  return <Icon ref={ref} size={size} strokeWidth={1.7} fill="none" aria-hidden="true" className="animated-icon" />;
}

export function BootScreen() {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const start = performance.now();
    let frame: number;
    let timer: number;
    const tick = (now: number) => {
      const next = Math.min(100, Math.floor((now - start) / 14));
      setProgress(next);
      if (next < 100) frame = requestAnimationFrame(tick);
      else timer = window.setTimeout(() => setVisible(false), 180);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, []);
  if (!visible) return null;
  return <div className="boot-screen" role="status" aria-label="Inventory Manager 시작"><strong className="demo-wordmark">INVENTORY</strong><p className="app-title">Inventory Manager</p><progress max={100} value={progress} /><span>{progress}%</span></div>;
}

export function Toast({ message }: { message: string }) {
  return <div className="inventory-toast" role="status"><AnimatedIcon icon={CircleCheckBig} autoPlay /><span>{message}</span></div>;
}

const actionIcons = { receive: LogIn, ship: LogOut, move: ArrowDownUp };
export function Home({ onOperation, onScan, revision, readOnly = false, onNavigate }: { onOperation: (op: Operation) => void; onScan: () => void; revision: number; readOnly?: boolean; onNavigate?: (view: "history" | "locations" | "data") => void }) {
  const [now, setNow] = useState(new Date());
  const weather = { place: "샘플 날씨", temperature: 7.6, code: 61 };
  const [recent, setRecent] = useState<RecentEvent[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { let active = true; getRecentInventory().then(rows => { if (active) { setRecent(rows); setError(""); } }).catch(() => { if (active) setError("최근 이력을 불러오지 못했습니다."); }); return () => { active = false; }; }, [revision]);
  const clock = formatSeoulClock(now);
  const weatherIcons = { sun: Sun, cloud: Cloud, rain: CloudRain, snow: CloudSnow, fog: CloudFog };
  const WeatherIcon = weatherIcons[weatherKind(weather.code)];
  return <>
    <section className="home-banner glass">
      <div className="clock"><div className="clock-time"><time>{clock.time}</time><span className="clock-seconds">{clock.seconds}</span></div><p className="clock-date">{clock.date}</p></div>
      <div className="weather"><WeatherIcon size={36} strokeWidth={1.7} aria-label={weatherKind(weather.code)} /><div><span>{weather.place}</span><strong>{weather.temperature}°</strong></div></div>
    </section>
    <div className="page-heading"><p className="eyebrow">INVENTORY · DEMO</p><h1>홈</h1><p>장비의 흐름을 한곳에서 관리하세요.</p></div>
    <section className="home-shortcuts">{(["receive", "ship", "move"] as Operation[]).map(op => <button key={op} disabled={readOnly} className="glass shortcut" onClick={() => onOperation(op)}><AnimatedIcon icon={actionIcons[op]} size={34} /><strong>{operationLabels[op]}</strong><span>시리얼 선택 · 일괄 처리</span></button>)}<button className="glass shortcut" onClick={onScan}><AnimatedIcon icon={Barcode} size={34} /><strong>조회</strong><span>시리얼 번호로 장비 확인</span></button></section>
    <RecentHistory rows={recent} error={error} />
    <nav className="compact-utilities" aria-label="보조 메뉴">{(["history","locations","data"] as const).map(view=><button className="secondary-button" key={view} onClick={()=>onNavigate?.(view)}>{view==="history"?"이력":view==="locations"?"위치":"데이터"}</button>)}</nav>
  </>;
}
export function RecentHistory({ rows, error }: { rows: RecentEvent[]; error?: string }) {
  return <section className="glass recent-history"><h2>최근 이력</h2>{error && <p role="alert">{error}</p>}{rows.length ? <div className="table-wrap"><table><thead><tr><th>시리얼</th><th>작업</th><th>위치</th><th>날짜</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.serial_number}</td><td>{operationLabels[row.event_type as Operation] || row.event_type}</td><td>{row.location || "—"}</td><td>{row.event_date}</td></tr>)}</tbody></table></div> : <p>아직 기록된 작업이 없습니다.</p>}</section>;
}

export function OperationForm({ operation, types, locations, mode = "page", readOnly = false, interactionBlocked = false, onClose, onSaved, onExpected }: {
  operation: Operation; types: InverterType[]; locations: RegisteredLocation[]; typeId?: number; mode?: "modal" | "page";
  readOnly?: boolean; interactionBlocked?: boolean; onClose: () => void; onSaved: (notice: string) => Promise<void>; onExpected?: () => void;
}) {
  const [rows, setRows] = useState<Inverter[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [model, setModel] = useState("");
  const [status, setStatus] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [moveStatus, setMoveStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [panelHeight, setPanelHeight] = useState(0);
  const formId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const submitting = useRef(false);
  const canChange = !readOnly && !interactionBlocked;
  const hasSelection = selected.length > 0 && !readOnly;
  const showActions = hasSelection && !interactionBlocked;
  useEffect(() => {
    if (!hasSelection) { setPanelHeight(0); return; }
    const panel = panelRef.current;
    if (!showActions || !panel) return;
    const measure = () => setPanelHeight(panel.getBoundingClientRect().height);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(panel);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [hasSelection, showActions, operation]);
  useEffect(() => { let active = true; getInverters({}).then(items => { if (active) setRows(items); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const eligible = rows.filter(item => operationStates[operation].includes(item.status) && (operation !== "receive" || !item.received_date));
  const visible = eligible.filter(item => (operation !== "ship" || ((!model || item.inverter_type_id === Number(model)) && matchesStatusFilter(item.status, status))) && item.serial_number.toLowerCase().includes(search.toLowerCase()));
  function toggle(id: number, checked: boolean) {
    if (!canChange) return;
    setSelected(current => checked ? [...new Set([...current,id])] : current.filter(value=>value!==id));
  }
  async function submit(event:FormEvent) {
    event.preventDefault();if(!canChange||!selected.length||(operation==="move"&&submitting.current))return;
    submitting.current=true;setSaving(true);setError("");
    const ids=[...selected];
    try {
      const result=await inventoryOperation({operation,ids,location:destination||null,event_date:date||null,status:operation==="move"?moveStatus||null:null});
      if(operation==="move") {
        if(result.affected!==ids.length)throw Error("이동 결과를 확인할 수 없습니다. 목록을 새로고침해 주세요.");
        const moved=new Set(ids);
        setRows(current=>current.filter(item=>!moved.has(item.id)));
        setSelected(current=>current.filter(id=>!moved.has(id)));
      }
      await onSaved(operationNotice(operation,result.affected));
    } catch(e) {setError(e instanceof Error?e.message:"저장하지 못했습니다.");}
    finally {submitting.current=false;setSaving(false);}
  }
  const allSelected=visible.length>0&&visible.every(item=>selected.includes(item.id));
  const form=<form id={formId} inert={interactionBlocked} className={`workflow-page workflow-${operation} ${mode==="modal"?"modal-panel operation-panel":"operation-page"}`} onSubmit={submit}>
    <header className="workflow-heading"><div><h1>{operationLabels[operation]}</h1>{operation==="receive"?<p>도착 전인 시리얼만 보입니다. 없으면 입고 예정으로 먼저 등록하세요.</p>:operation==="ship"?<p>재고·실험용·시료·탈거 시리얼을 선택해 출고를 기록합니다.</p>:<p>시리얼을 선택해 장소와 상태를 변경합니다. 위치만 바꾸면 기존 날짜는 유지됩니다.</p>}</div>
      <div className="workflow-heading-actions">{operation==="receive"&&!readOnly&&<><button className="secondary-button" type="button" disabled={interactionBlocked||saving} onClick={onExpected}>입고 예정</button></>}{mode==="modal"&&<button className="icon-button" type="button" onClick={onClose} aria-label="닫기"><X/></button>}</div>
    </header>
    {error&&!hasSelection&&<p className="notice" role="alert">{error}</p>}
    {operation==="ship"&&<div className="workflow-ship-filters"><label>모델 선택<select aria-label="모델 필터" value={model} onChange={e=>setModel(e.target.value)}><option value="">전체 모델</option>{types.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select></label><div className="workflow-status-chips" aria-label="출고 상태 필터">{["","inventory","experiment","sample","removed"].map(value=><button type="button" key={value} className={status===value?"active":""} aria-pressed={status===value} onClick={()=>setStatus(value)}>{statusLabels[value]||"전체"}</button>)}</div></div>}
    <div className="operation-search"><input aria-label="시리얼 검색" placeholder="시리얼 검색" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    {!readOnly&&<div className="operation-selection"><label><input type="checkbox" aria-label="대상 전체 선택" disabled={!canChange||!visible.length} checked={allSelected} onChange={e=>{if(!canChange)return;setSelected(current=>e.target.checked?[...new Set([...current,...visible.map(item=>item.id)])]:current.filter(id=>!visible.some(item=>item.id===id)));}}/>전체 선택</label><span>{selected.length}대 선택</span></div>}
    <ul className="workflow-cards" aria-label="대상 시리얼 목록">{visible.map(item=><li key={item.id}><label className={`workflow-card ${selected.includes(item.id)?"selected":""}`}><input type="checkbox" disabled={!canChange} name="workflow-serial" aria-label={`${item.serial_number} 선택`} checked={selected.includes(item.id)} onChange={e=>toggle(item.id,e.target.checked)}/><span className="workflow-card-body"><strong>{item.serial_number}</strong><span>{item.inverter_type.name} · {item.location||"장소 미지정"}</span></span><span className="status-pill">{statusLabels[item.status]??item.status}</span></label></li>)}{loading?<li className="operation-empty">대상 조회 중…</li>:!visible.length&&<li className="operation-empty">처리 가능한 시리얼이 없습니다.</li>}</ul>
    {hasSelection&&<div aria-hidden="true" style={{height:panelHeight}}/>}
  </form>;
  const actions=showActions?createPortal(<div className="workflow-action-dock" data-mode={mode}>
    <section ref={panelRef} className={`workflow-submitbar workflow-submitbar-fixed workflow-${operation}`} aria-label="처리 정보">{error&&<p className="notice workflow-action-error" role="alert">{error}</p>}<div className="operation-fields"><label>{operation==="ship"?"나간 위치":"도착 위치"}<select form={formId} aria-label={operation==="ship"?"나간 위치":"도착 위치"} required={operation!=="receive"} value={destination} onChange={e=>setDestination(e.target.value)}><option value="">위치 선택</option>{locations.map(location=><option key={location.name} value={location.name}>{location.name}</option>)}</select></label><label>날짜<input form={formId} aria-label="날짜" type="text" inputMode="numeric" pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" title="YYYY-MM-DD" value={date} onChange={e=>setDate(e.target.value)}/></label>{operation==="move"&&<label>이동 후 상태<select form={formId} value={moveStatus} onChange={e=>setMoveStatus(e.target.value)}><option value="">현재 상태 유지</option>{["inventory","experiment","sample"].map(value=><option key={value} value={value}>{statusLabels[value]}</option>)}</select></label>}</div><button form={formId} className="primary-button" disabled={!selected.length||saving||loading} type="submit">{saving?"처리 중…":operation==="receive"?"입고 기록":operation==="ship"?"선택 출고":"이동 기록"}</button></section>
  </div>,document.body):null;
  return mode==="modal"?<div className="modal-backdrop operation-backdrop">{form}{actions}</div>:<>{form}{actions}</>;
}

export function FirmwareManager({ types, readOnly, onSaved, selection, onSelectionChange }: { types: InverterType[]; readOnly: boolean; onSaved: (message: string) => void; selection?: { typeId: string; serialId: string }; onSelectionChange?: (next: { typeId: string; serialId: string }) => void }) {
  const [ownSelection, setOwnSelection] = useState({ typeId: "", serialId: "" });
  const { typeId, serialId } = selection ?? ownSelection;
  const choose = (next: { typeId: string; serialId: string }) => onSelectionChange ? onSelectionChange(next) : setOwnSelection(next);
  const [rows, setRows] = useState<Inverter[]>([]);
  const [versions, setVersions] = useState<Record<string, string>>({});
  const [memo, setMemo] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const type = types.find(t => t.id === Number(typeId));
  const item = rows.find(r => r.id === Number(serialId) && r.inverter_type_id === Number(typeId));
  useEffect(() => { let active = true; setRows([]); setLoading(Boolean(typeId)); if (typeId) getInverters({ inverterTypeId: Number(typeId) }).then(items => { if (active) setRows(items); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [typeId]);
  useEffect(() => { setVersions(Object.fromEntries(item?.firmware_versions.map(f => [f.component, f.version || ""]) || [])); setMemo(item?.memo || ""); }, [item]);
  async function save(e: FormEvent) {
    e.preventDefault(); if (!item || !type) return; setSaving(true); setError("");
    try {
      const patch = firmwareOnlyPatch(item, firmwareComponents(type.name), versions, memo);
      const updated = await updateInverter(item.id, patch);
      setRows(current => current.map(r => r.id === updated.id ? updated : r));
      onSaved("펌웨어가 저장되었습니다.");
    } catch(e) { setError(e instanceof Error ? e.message : "저장하지 못했습니다."); }
    finally { setSaving(false); }
  }
  return <section className="glass firmware-manager"><h2>펌웨어 등록</h2>{error && <p role="alert">{error}</p>}<form onSubmit={save}><label>모델<select value={typeId} onChange={e => choose({typeId:e.target.value,serialId:""})}><option value="">모델 선택</option>{types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>시리얼<select value={serialId} disabled={loading} onChange={e => choose({typeId,serialId:e.target.value})}><option value="">{loading ? "조회 중…" : "시리얼 선택"}</option>{rows.map(r => <option key={r.id} value={r.id}>{r.serial_number}</option>)}</select></label>{item && type && <><div className="firmware-grid">{firmwareComponents(type.name).map(c => <label key={c}>{c}<input disabled={readOnly} pattern={firmwareInputPattern(type.name, versions[c] ?? "", item.firmware_versions.find(fw => fw.component === c)?.version)} title={/RTU|ZEE/.test(type.name) ? "V1.X.X" : "6자리 숫자"} value={versions[c] || ""} onChange={e => setVersions(current => ({ ...current, [c]: e.target.value }))} /></label>)}</div><label>메모<textarea disabled={readOnly} value={memo} onChange={e => setMemo(e.target.value)} placeholder="같은 버전 번호의 내용 차이" /></label>{!readOnly && <button className="primary-button" disabled={saving}>저장</button>}</>}</form></section>;
}

export function SerialFinder({ onClose, onOpen }: { onClose: () => void; onOpen: (item: Inverter) => void }) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Inverter[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function find(value: string) {
    setBusy(true); setError("");
    try { setRows(await getInverters({ search: value })); } catch(e) { setError(e instanceof Error ? e.message : "조회하지 못했습니다."); } finally { setBusy(false); }
  }
  return <div className="modal-backdrop"><section className="modal-panel"><div className="modal-header"><h2>시리얼 조회</h2><button className="icon-button" onClick={onClose} aria-label="닫기"><X /></button></div><form onSubmit={e => { e.preventDefault(); void find(search); }}><label>시리얼 검색<input value={search} onChange={e => setSearch(e.target.value)} /></label><button className="secondary-button" disabled={busy}>검색</button></form>{error && <p role="alert">{error}</p>}{busy ? <p>조회 중…</p> : <div className="finder-results">{rows.map(item => <button className="secondary-button" key={item.id} onClick={() => onOpen(item)}>{item.serial_number} · {statusLabels[item.status]}</button>)}{!rows.length && <p>예를 들어 DEMO-0501을 검색해 보세요.</p>}</div>}</section></div>;
}

export function HistoryPage({ onOpen, revision }: { onOpen: (item: Inverter) => void; revision: number }) {
  const [rows, setRows] = useState<HistoryListEntry[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      getHistoryEntries(search).then(items => { if (active) setRows(items); })
        .catch(e => { if (active) { setRows([]); setError(e instanceof Error ? e.message : "이력을 불러오지 못했습니다."); } })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [revision, search]);
  async function open(entry: HistoryListEntry) {
    try { onOpen(await getInverter(entry.inverter_id)); }
    catch { setError("시리얼 상세를 불러오지 못했습니다."); }
  }
  return <div className="history-page">
    <div className="page-heading"><h1>이력</h1></div>
    <div className="glass search-box history-search"><Search size={20} aria-hidden="true"/><input aria-label="시리얼 또는 내용" placeholder="시리얼 또는 내용" maxLength={200} value={search} onChange={e => setSearch(e.target.value)}/></div>
    {error && <p role="alert">{error}</p>}
    <div className="history-columns" aria-hidden="true"><span>시리얼</span><span>내용</span><span>시각</span></div>
    <ul className="history-results" aria-label="변경 이력" aria-busy={loading}>
      {!loading && rows.map(entry => <li key={entry.id}><button type="button" className="glass history-result" onClick={() => void open(entry)}><strong>{entry.serial_number}</strong><span className="history-content">{entry.content}</span><time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false })}</time></button></li>)}
    </ul>
    {loading ? <p role="status">이력 조회 중…</p> : !rows.length && !error && <p className="history-empty">검색된 이력이 없습니다.</p>}
  </div>;
}
