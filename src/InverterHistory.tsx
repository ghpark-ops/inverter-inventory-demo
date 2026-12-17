import { useEffect, useState } from "react";
import { getInverterHistory } from "./api";
import type { InverterChange } from "./types";

const fieldLabels: Record<string, string> = {
  serial_number: "SN", inverter_type_id: "모델", location: "설치장소",
  location_address: "설치 주소", status: "상태", production_date: "생산일자", received_date: "입고일",
  shipped_date: "출고일", installed_date: "설치일", removed_date: "탈거일", memo: "메모"
};
const sourceLabels: Record<string, string> = {
  edit: "", bulk: "", serial_batch: "",
  receive: "입고", ship: "출고", move: "이동", location: "설치장소 수정"
};

function timestampLabel(value: string) {
  return new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false });
}

export function InverterHistory({ inverterId, statusLabels }: {
  inverterId: number; statusLabels: Record<string, string>; readOnly?: boolean;
}) {
  const [history, setHistory] = useState<InverterChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);


  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setHistory([]);
    getInverterHistory(inverterId)
      .then((rows) => { if (active) setHistory(rows); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [inverterId, attempt]);

  function valueLabel(field: string, value: string | null) {
    if (value === null || value === "") return "미입력";
    return field === "status" ? statusLabels[value] ?? value : value;
  }

  return (
    <section className="detail-section inverter-history" aria-label="수정 이력">
      <h3>수정 이력</h3>
      <p className="history-note">수정 시각은 한국 시간 기준입니다.</p>

      {loading ? <p role="status">수정 이력을 불러오는 중입니다.</p> : error ? (
        <div role="alert">
          <p>수정 이력을 불러오지 못했습니다.</p>
          <button type="button" className="secondary-button" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
        </div>
      ) : history.length === 0 ? <p className="history-note">아직 기록된 수정 이력이 없습니다.</p> : (
        <ol className="history-list">
          {history.map((entry) => (
            <li key={entry.id} className="history-entry">
              <div className="history-entry-heading">
                <time dateTime={entry.created_at}>{timestampLabel(entry.created_at)}</time>
                {(sourceLabels[entry.source] ?? entry.source) && <span>{sourceLabels[entry.source] ?? entry.source}</span>}
              </div>
              <p className="history-note">SN {entry.serial_number}</p>
              <table className="history-table">
                <caption className="history-table-caption">항목별 변경 전·후 값</caption>
                <thead><tr><th scope="col">항목</th><th scope="col">변경 전</th><th scope="col">변경 후</th></tr></thead>
                <tbody>{entry.changes.map((change) => (
                  <tr key={change.field}>
                    <th scope="row">{fieldLabels[change.field] ?? change.field.replace("firmware.", "펌웨어 ")}</th>
                    <td>{valueLabel(change.field, change.before)}</td>
                    <td>{valueLabel(change.field, change.after)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
