import { useState, useEffect, useRef } from "react";

/* ---------- 定数 ---------- */
const LS_REC = "bp-records-v1";
const LS_PROF = "bp-profile-v1";
const LS_BK = "bp-lastbackup-v1";
const DAY = 86400000;

const C = {
  ink: "#1b2733",
  sub: "#6a7683",
  line: "#e3e8ee",
  bg: "#f3f5f7",
  card: "#ffffff",
  main: "#2d5be3",
  sys: "#d64550",
  dia: "#2d5be3",
  pulse: "#17896b",
  warn: "#c2410c",
};

const TABS = [
  { id: "input", label: "入力" },
  { id: "graph", label: "グラフ" },
  { id: "compare", label: "比較" },
  { id: "backup", label: "バックアップ" },
];

const RANGES = [
  { id: 7, label: "7日" },
  { id: 30, label: "30日" },
  { id: 90, label: "90日" },
  { id: 0, label: "全期間" },
];

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

const METRICS = [
  { key: "sys", label: "最高血圧", unit: "mmHg", color: C.sys },
  { key: "dia", label: "最低血圧", unit: "mmHg", color: C.dia },
  { key: "pulse", label: "脈拍", unit: "回/分", color: C.pulse },
];

/* 年代別の平均値(目安)。国民健康・栄養調査などをもとにした概算。必要に応じて書き換えてください */
const AGE_GROUPS = [
  { k: 20, label: "20代" },
  { k: 30, label: "30代" },
  { k: 40, label: "40代" },
  { k: 50, label: "50代" },
  { k: 60, label: "60代" },
  { k: 70, label: "70歳以上" },
];

const AVG = {
  male: {
    20: { sys: 118, dia: 71, pulse: 70 },
    30: { sys: 121, dia: 77, pulse: 71 },
    40: { sys: 126, dia: 81, pulse: 71 },
    50: { sys: 131, dia: 83, pulse: 70 },
    60: { sys: 136, dia: 81, pulse: 69 },
    70: { sys: 139, dia: 78, pulse: 69 },
  },
  female: {
    20: { sys: 108, dia: 66, pulse: 72 },
    30: { sys: 110, dia: 69, pulse: 72 },
    40: { sys: 116, dia: 73, pulse: 72 },
    50: { sys: 124, dia: 76, pulse: 71 },
    60: { sys: 130, dia: 76, pulse: 70 },
    70: { sys: 135, dia: 74, pulse: 70 },
  },
};

function ageKey(age) {
  if (age >= 70) return 70;
  if (age < 30) return 20;
  return Math.floor(age / 10) * 10;
}

/* ---------- ユーティリティ ---------- */
function load(key, fallback) {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 保存できない環境では何もしない */
  }
}

const p2 = (n) => String(n).padStart(2, "0");
const fmtD = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};
const fmtMD = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const fmtT = (t) => {
  const d = new Date(t);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const fmtTS = (t) => {
  const d = new Date(t);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const weekdayOf = (t) => WEEK[new Date(t).getDay()];
const avg = (arr) =>
  arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/* 家庭血圧の分類(日本高血圧学会の目安)。診断ではありません */
function classify(sys, dia) {
  if (sys >= 160 || dia >= 100) return { label: "III度高血圧域", color: "#9f1239" };
  if (sys >= 145 || dia >= 90) return { label: "II度高血圧域", color: "#be123c" };
  if (sys >= 135 || dia >= 85) return { label: "I度高血圧域", color: C.warn };
  if (sys >= 125 || dia >= 75) return { label: "高値血圧", color: "#a16207" };
  if (sys >= 115) return { label: "正常高値", color: "#4d7c0f" };
  return { label: "正常", color: "#15803d" };
}

/* ---------- 共通スタイル ---------- */
const S = {
  card: {
    background: C.card,
    borderRadius: 12,
    padding: 16,
    margin: "12px 12px 0",
    border: `1px solid ${C.line}`,
  },
  h2: { fontSize: 15, fontWeight: 700, margin: "0 0 10px", color: C.ink },
  label: { fontSize: 12, color: C.sub, marginBottom: 4, display: "block" },
  input: {
    width: "100%",
    boxSizing: "border-box",
    fontSize: 22,
    fontWeight: 700,
    padding: "10px 8px",
    border: `1.5px solid ${C.line}`,
    borderRadius: 8,
    textAlign: "center",
    color: C.ink,
    background: "#fff",
    fontVariantNumeric: "tabular-nums",
  },
  textInput: {
    width: "100%",
    boxSizing: "border-box",
    fontSize: 15,
    padding: "10px 10px",
    border: `1.5px solid ${C.line}`,
    borderRadius: 8,
    color: C.ink,
    background: "#fff",
  },
  primary: {
    width: "100%",
    padding: "14px 0",
    fontSize: 16,
    fontWeight: 700,
    color: "#fff",
    background: C.main,
    border: "none",
    borderRadius: 10,
    cursor: "pointer",
  },
  ghost: {
    padding: "10px 12px",
    fontSize: 14,
    fontWeight: 600,
    color: C.main,
    background: "#fff",
    border: `1.5px solid ${C.main}`,
    borderRadius: 8,
    cursor: "pointer",
  },
  small: { fontSize: 12, color: C.sub, lineHeight: 1.6 },
};

/* ---------- 部品 ---------- */
function Seg({ options, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={String(o.id)}
            onClick={() => onChange(o.id)}
            style={{
              padding: "7px 14px",
              fontSize: 13,
              fontWeight: 600,
              borderRadius: 999,
              border: `1.5px solid ${on ? C.main : C.line}`,
              background: on ? C.main : "#fff",
              color: on ? "#fff" : C.ink,
              cursor: "pointer",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Badge({ sys, dia }) {
  const c = classify(sys, dia);
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        color: c.color,
        border: `1px solid ${c.color}`,
        borderRadius: 4,
        padding: "1px 5px",
        whiteSpace: "nowrap",
      }}
    >
      {c.label}
    </span>
  );
}

function LineChart({ series, refs, tmin, tmax, daily }) {
  const [sel, setSel] = useState(null);
  const W = 360;
  const H = 230;
  const L = 34;
  const R = 10;
  const T = 12;
  const B = 26;
  let lo = tmin;
  let hi = tmax;
  if (hi <= lo) {
    lo -= DAY / 2;
    hi += DAY / 2;
  }
  const vals = [...series.flatMap((s) => s.pts.map((p) => p.v)), ...refs.map((r) => r.v)];
  if (!vals.length) return null;
  const ymin = Math.floor((Math.min(...vals) - 10) / 10) * 10;
  const ymax = Math.ceil((Math.max(...vals) + 10) / 10) * 10;
  const step = ymax - ymin > 100 ? 20 : 10;
  const X = (t) => L + ((t - lo) / (hi - lo)) * (W - L - R);
  const Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const yt = [];
  for (let v = ymin; v <= ymax; v += step) yt.push(v);
  const xt = [0, 1, 2, 3, 4].map((i) => lo + ((hi - lo) * i) / 4);

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
      >
        {yt.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={C.line} strokeWidth="1" />
            <text x={L - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill={C.sub}>
              {v}
            </text>
          </g>
        ))}
        {xt.map((t, i) => (
          <text
            key={i}
            x={X(t)}
            y={H - 8}
            fontSize="9"
            textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}
            fill={C.sub}
          >
            {fmtMD(t)}
          </text>
        ))}
        {refs.map((r) => (
          <g key={r.label}>
            <line
              x1={L}
              x2={W - R}
              y1={Y(r.v)}
              y2={Y(r.v)}
              stroke={r.color}
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            <text x={W - R} y={Y(r.v) - 3} fontSize="8" textAnchor="end" fill={r.color}>
              {r.label}
            </text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth="1.8"
              strokeLinejoin="round"
              points={s.pts.map((p) => `${X(p.t)},${Y(p.v)}`).join(" ")}
            />
            {s.pts.map((p, i) => {
              const on = sel && sel.t === p.t && sel.name === s.name;
              return (
                <g key={i} onClick={() => setSel({ name: s.name, t: p.t, v: p.v, color: s.color })}>
                  <circle cx={X(p.t)} cy={Y(p.v)} r={on ? 5 : 3} fill={s.color} />
                  <circle cx={X(p.t)} cy={Y(p.v)} r={9} fill="transparent" />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div style={{ display: "flex", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
        {series.map((s) => (
          <span key={s.name} style={{ fontSize: 12, color: C.ink }}>
            <span
              style={{
                display: "inline-block",
                width: 10,
                height: 10,
                borderRadius: 2,
                background: s.color,
                marginRight: 4,
              }}
            />
            {s.name}
          </span>
        ))}
      </div>
      <div style={{ ...S.small, minHeight: 20, marginTop: 6 }}>
        {sel
          ? `${fmtD(sel.t)}${daily ? "(日平均)" : " " + fmtT(sel.t)}  ${sel.name} ${sel.v}`
          : "点をタップすると値を表示します"}
      </div>
    </div>
  );
}

/* ---------- 入力タブ ---------- */
function validateBP(s, d, p) {
  if (!(s >= 60 && s <= 260)) return "最高血圧は60〜260で入力してください";
  if (!(d >= 30 && d <= 160)) return "最低血圧は30〜160で入力してください";
  if (s <= d) return "最高血圧は最低血圧より大きい値にしてください";
  if (!(p >= 30 && p <= 220)) return "脈拍は30〜220で入力してください";
  return "";
}

function InputTab({ records, onAdd, onDelete, onEdit }) {
  const [now, setNow] = useState(Date.now());
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [memo, setMemo] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [delId, setDelId] = useState(null);
  const [useCustom, setUseCustom] = useState(false);
  const [cDate, setCDate] = useState("");
  const [cTime, setCTime] = useState("");
  const [editId, setEditId] = useState(null);
  const [editText, setEditText] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editSys, setEditSys] = useState("");
  const [editDia, setEditDia] = useState("");
  const [editPulse, setEditPulse] = useState("");
  const [editErr, setEditErr] = useState("");
  const sysRef = useRef(null);
  const diaRef = useRef(null);
  const pulseRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const todayCount = records.filter((r) => dayKey(r.t) === dayKey(now)).length;

  const submit = () => {
    const s = parseInt(sys, 10);
    const d = parseInt(dia, 10);
    const p = parseInt(pulse, 10);
    setOk("");
    if (!(s >= 60 && s <= 260)) return setErr("最高血圧は60〜260で入力してください");
    if (!(d >= 30 && d <= 160)) return setErr("最低血圧は30〜160で入力してください");
    if (s <= d) return setErr("最高血圧は最低血圧より大きい値にしてください");
    if (!(p >= 30 && p <= 220)) return setErr("脈拍は30〜220で入力してください");
    let t = Date.now();
    if (useCustom) {
      if (!cDate || !cTime) return setErr("日付と時間を選んでください");
      const [yy, mm, dd] = cDate.split("-").map(Number);
      const [hh, mi] = cTime.split(":").map(Number);
      t = new Date(yy, mm - 1, dd, hh, mi, 0, 0).getTime();
      if (Number.isNaN(t)) return setErr("日付と時間を選んでください");
      if (t > Date.now()) return setErr("未来の日時は指定できません");
      while (records.some((x) => x.t === t)) t += 1000;
    }
    onAdd({ id: newId(), t, sys: s, dia: d, pulse: p, memo: memo.trim() });
    setSys("");
    setDia("");
    setPulse("");
    setMemo("");
    setErr("");
    setOk(useCustom ? `保存しました(${fmtD(t)} ${fmtT(t)})` : `保存しました(本日${todayCount + 1}回目)`);
  };

  const startEdit = (r) => {
    setEditId(r.id);
    setEditDate(dayKey(r.t));
    setEditTime(fmtT(r.t));
    setEditSys(String(r.sys));
    setEditDia(String(r.dia));
    setEditPulse(String(r.pulse));
    setEditText(r.memo || "");
    setEditErr("");
    setDelId(null);
  };

  const saveEdit = (id) => {
    const s = parseInt(editSys, 10);
    const d = parseInt(editDia, 10);
    const p = parseInt(editPulse, 10);
    const msg = validateBP(s, d, p);
    if (msg) return setEditErr(msg);
    const orig = records.find((x) => x.id === id);
    let t = orig.t;
    if (!(dayKey(orig.t) === editDate && fmtT(orig.t) === editTime)) {
      if (!editDate || !editTime) return setEditErr("日付と時間を選んでください");
      const [yy, mm, dd] = editDate.split("-").map(Number);
      const [hh, mi] = editTime.split(":").map(Number);
      t = new Date(yy, mm - 1, dd, hh, mi, 0, 0).getTime();
      if (Number.isNaN(t)) return setEditErr("日付と時間を選んでください");
      if (t > Date.now()) return setEditErr("未来の日時は指定できません");
      while (records.some((x) => x.id !== id && x.t === t)) t += 1000;
    }
    onEdit(id, { t, sys: s, dia: d, pulse: p, memo: editText.trim() });
    setEditId(null);
    setEditErr("");
  };

  const recent = [...records].reverse().slice(0, 60);
  const groups = [];
  recent.forEach((r) => {
    const k = dayKey(r.t);
    const last = groups[groups.length - 1];
    if (last && last.k === k) last.items.push(r);
    else groups.push({ k, t: r.t, items: [r] });
  });

  /* 桁数が確定したら次の欄へ移動 (最大値の桁数に達する、または上位桁が最大値を超える場合) */
  const isDone = (v, max) => {
    const len = String(max).length;
    return v.length >= len || (v.length === len - 1 && Number(v) > Math.floor(max / 10));
  };

  const numField = (label, unit, value, setter, color, ref, nextRef, max) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <span style={{ ...S.label, color }}>{label}</span>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={3}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = e.target.value.replace(/[^0-9]/g, "");
          setter(v);
          if (nextRef && nextRef.current && isDone(v, max)) nextRef.current.focus();
        }}
        style={S.input}
        placeholder="0"
      />
      <span style={{ ...S.small, display: "block", textAlign: "center", marginTop: 2 }}>{unit}</span>
    </div>
  );

  return (
    <div>
      <div style={S.card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={S.small}>{useCustom ? "測定日時(指定)" : "測定日時(自動)"}</span>
          <span style={S.small}>本日 {todayCount} 回</span>
        </div>
        <div
          style={{
            fontSize: 34,
            fontWeight: 700,
            color: C.ink,
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "0.02em",
            margin: "2px 0 14px",
          }}
        >
          {fmtTS(now)}
          <span style={{ fontSize: 13, fontWeight: 500, color: C.sub, marginLeft: 10 }}>
            {fmtD(now)}({weekdayOf(now)})
          </span>
        </div>
        <div style={{ marginBottom: 14 }}>
          <Seg
            options={[
              { id: "now", label: "今の時刻" },
              { id: "custom", label: "過去の日時を指定" },
            ]}
            value={useCustom ? "custom" : "now"}
            onChange={(v) => {
              setUseCustom(v === "custom");
              if (v === "custom" && !cDate) {
                setCDate(dayKey(Date.now()));
                setCTime(fmtT(Date.now()));
              }
            }}
          />
          {useCustom && (
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <input
                type="date"
                value={cDate}
                max={dayKey(now)}
                onChange={(e) => setCDate(e.target.value)}
                style={{ ...S.textInput, flex: 3 }}
              />
              <input
                type="time"
                value={cTime}
                onChange={(e) => setCTime(e.target.value)}
                style={{ ...S.textInput, flex: 2 }}
              />
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {numField("最高血圧", "mmHg", sys, setSys, C.sys, sysRef, diaRef, 260)}
          {numField("最低血圧", "mmHg", dia, setDia, C.dia, diaRef, pulseRef, 160)}
          {numField("脈拍", "回/分", pulse, setPulse, C.pulse, pulseRef, null, 220)}
        </div>
        <div style={{ marginTop: 12 }}>
          <span style={S.label}>メモ(任意)</span>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            style={S.textInput}
            placeholder="例: 起床後、入浴前"
          />
        </div>
        {err && <div style={{ color: "#be123c", fontSize: 13, marginTop: 10 }}>{err}</div>}
        {ok && <div style={{ color: "#15803d", fontSize: 13, marginTop: 10 }}>{ok}</div>}
        <button style={{ ...S.primary, marginTop: 14 }} onClick={submit}>
          記録する
        </button>
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>履歴</h2>
        {groups.length === 0 && <div style={S.small}>まだ記録がありません。測定したら上から入力してください。</div>}
        {groups.map((g) => (
          <div key={g.k} style={{ marginBottom: 12 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: C.sub,
                borderBottom: `1px solid ${C.line}`,
                paddingBottom: 4,
                marginBottom: 4,
              }}
            >
              {fmtD(g.t)}({weekdayOf(g.t)}) ・ {records.filter((r) => dayKey(r.t) === g.k).length}回
            </div>
            {g.items.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 8,
                  padding: "7px 0",
                  borderBottom: `1px solid ${C.bg}`,
                }}
              >
                <span style={{ fontSize: 13, color: C.sub, width: 44, fontVariantNumeric: "tabular-nums" }}>
                  {fmtT(r.t)}
                </span>
                <span style={{ fontSize: 17, fontWeight: 700, color: C.ink, fontVariantNumeric: "tabular-nums" }}>
                  {r.sys}/{r.dia}
                </span>
                <span style={{ fontSize: 13, color: C.pulse, fontVariantNumeric: "tabular-nums" }}>
                  脈{r.pulse}
                </span>
                <Badge sys={r.sys} dia={r.dia} />
                <span style={{ flex: 1 }} />
                <button
                  onClick={() => startEdit(r)}
                  style={{
                    background: "none",
                    border: "none",
                    color: C.main,
                    fontSize: 12,
                    cursor: "pointer",
                    padding: 4,
                  }}
                >
                  編集
                </button>
                {delId === r.id ? (
                  <span style={{ display: "flex", gap: 6 }}>
                    <button
                      onClick={() => {
                        onDelete(r.id);
                        setDelId(null);
                      }}
                      style={{ ...S.ghost, padding: "4px 8px", fontSize: 12, color: "#be123c", borderColor: "#be123c" }}
                    >
                      削除する
                    </button>
                    <button onClick={() => setDelId(null)} style={{ ...S.ghost, padding: "4px 8px", fontSize: 12 }}>
                      やめる
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setDelId(r.id)}
                    style={{
                      background: "none",
                      border: "none",
                      color: C.sub,
                      fontSize: 12,
                      cursor: "pointer",
                      padding: 4,
                    }}
                  >
                    削除
                  </button>
                )}
                {editId === r.id ? (
                  <div style={{ flexBasis: "100%", paddingLeft: 52 }}>
                    <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                      <input
                        type="date"
                        value={editDate}
                        max={dayKey(now)}
                        onChange={(e) => setEditDate(e.target.value)}
                        style={{ ...S.textInput, fontSize: 13, padding: "6px 8px", flex: 3, minWidth: 0 }}
                      />
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        style={{ ...S.textInput, fontSize: 13, padding: "6px 8px", flex: 2, minWidth: 0 }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {[
                        ["最高", editSys, setEditSys],
                        ["最低", editDia, setEditDia],
                        ["脈", editPulse, setEditPulse],
                      ].map(([lb, val, set]) => (
                        <input
                          key={lb}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={3}
                          value={val}
                          placeholder={lb}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => set(e.target.value.replace(/[^0-9]/g, ""))}
                          style={{ ...S.input, fontSize: 16, padding: "6px 4px", flex: 1, minWidth: 0 }}
                        />
                      ))}
                    </div>
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      style={{ ...S.textInput, fontSize: 13, padding: "6px 8px", marginTop: 6 }}
                      placeholder="メモ"
                    />
                    {editErr && <div style={{ color: "#be123c", fontSize: 12, marginTop: 6 }}>{editErr}</div>}
                    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                      <button onClick={() => saveEdit(r.id)} style={{ ...S.ghost, padding: "4px 12px", fontSize: 12 }}>
                        保存
                      </button>
                      <button
                        onClick={() => setEditId(null)}
                        style={{ ...S.ghost, padding: "4px 12px", fontSize: 12 }}
                      >
                        やめる
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => startEdit(r)}
                    style={{
                      flexBasis: "100%",
                      fontSize: 12,
                      color: r.memo ? C.sub : C.main,
                      paddingLeft: 52,
                      cursor: "pointer",
                    }}
                  >
                    {r.memo ? `${r.memo}(タップで編集)` : "+ メモを追加"}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
        {records.length > 60 && <div style={S.small}>直近60件を表示中(全件はバックアップのCSVで確認できます)</div>}
      </div>
    </div>
  );
}

/* ---------- グラフタブ ---------- */
function GraphTab({ records, range, setRange }) {
  const [mode, setMode] = useState("each");
  const now = Date.now();
  const list = records.filter((r) => range === 0 || r.t >= now - range * DAY);

  if (list.length === 0) {
    return (
      <div style={S.card}>
        <Seg options={RANGES} value={range} onChange={setRange} />
        <div style={{ ...S.small, marginTop: 14 }}>この期間の記録がありません。入力タブから記録してください。</div>
      </div>
    );
  }

  let pts = list.map((r) => ({ t: r.t, sys: r.sys, dia: r.dia, pulse: r.pulse }));
  if (mode === "day") {
    const g = {};
    list.forEach((r) => {
      const k = dayKey(r.t);
      if (!g[k]) g[k] = { t: Math.min(startOfDay(r.t) + 12 * 3600000, now), a: [] };
      g[k].a.push(r);
    });
    pts = Object.values(g)
      .sort((x, y) => x.t - y.t)
      .map((o) => ({
        t: o.t,
        sys: avg(o.a.map((r) => r.sys)),
        dia: avg(o.a.map((r) => r.dia)),
        pulse: avg(o.a.map((r) => r.pulse)),
      }));
  }

  const tmin = range === 0 ? pts[0].t : now - range * DAY;
  const tmax = range === 0 ? pts[pts.length - 1].t : now;

  const bpSeries = [
    { name: "最高血圧", color: C.sys, pts: pts.map((p) => ({ t: p.t, v: p.sys })) },
    { name: "最低血圧", color: C.dia, pts: pts.map((p) => ({ t: p.t, v: p.dia })) },
  ];
  const pulseSeries = [{ name: "脈拍", color: C.pulse, pts: pts.map((p) => ({ t: p.t, v: p.pulse })) }];

  const stat = (key) => {
    const v = list.map((r) => r[key]);
    return { avg: avg(v), max: Math.max(...v), min: Math.min(...v) };
  };

  return (
    <div>
      <div style={S.card}>
        <Seg options={RANGES} value={range} onChange={setRange} />
        <div style={{ height: 10 }} />
        <Seg
          options={[
            { id: "each", label: "測定ごと" },
            { id: "day", label: "日平均" },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>血圧</h2>
        <LineChart
          key={`bp-${range}-${mode}`}
          series={bpSeries}
          refs={[
            { v: 135, color: C.sys, label: "135(家庭の基準)" },
            { v: 85, color: C.dia, label: "85" },
          ]}
          tmin={tmin}
          tmax={tmax}
          daily={mode === "day"}
        />
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>脈拍</h2>
        <LineChart
          key={`pl-${range}-${mode}`}
          series={pulseSeries}
          refs={[]}
          tmin={tmin}
          tmax={tmax}
          daily={mode === "day"}
        />
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>この期間のまとめ({list.length}回)</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ color: C.sub, fontSize: 12 }}>
              <th style={{ textAlign: "left", padding: "4px 0" }}></th>
              <th>平均</th>
              <th>最大</th>
              <th>最小</th>
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => {
              const s = stat(m.key);
              return (
                <tr key={m.key} style={{ borderTop: `1px solid ${C.line}`, textAlign: "center" }}>
                  <td style={{ textAlign: "left", padding: "8px 0", color: m.color, fontWeight: 700 }}>{m.label}</td>
                  <td style={{ fontWeight: 700 }}>{s.avg}</td>
                  <td>{s.max}</td>
                  <td>{s.min}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- 比較タブ ---------- */
function CompareTab({ records, profile, setProfile, range, setRange }) {
  const now = Date.now();
  const list = records.filter((r) => range === 0 || r.t >= now - range * DAY);
  const ageNum = parseInt(profile.age, 10);
  const ready = (profile.sex === "male" || profile.sex === "female") && ageNum >= 1 && ageNum <= 120;
  const ref = ready ? AVG[profile.sex][ageKey(ageNum)] : null;
  const group = ready ? AGE_GROUPS.find((g) => g.k === ageKey(ageNum)) : null;

  const mine = {
    sys: avg(list.map((r) => r.sys)),
    dia: avg(list.map((r) => r.dia)),
    pulse: avg(list.map((r) => r.pulse)),
  };

  return (
    <div>
      <div style={S.card}>
        <h2 style={S.h2}>あなたの情報</h2>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <span style={S.label}>性別</span>
            <Seg
              options={[
                { id: "male", label: "男性" },
                { id: "female", label: "女性" },
              ]}
              value={profile.sex}
              onChange={(v) => setProfile({ ...profile, sex: v })}
            />
          </div>
          <div style={{ width: 110 }}>
            <span style={S.label}>年齢</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              value={profile.age}
              onChange={(e) => setProfile({ ...profile, age: e.target.value.replace(/[^0-9]/g, "") })}
              style={{ ...S.input, fontSize: 18, padding: "8px" }}
              placeholder="歳"
            />
          </div>
        </div>
        <div style={{ height: 12 }} />
        <span style={S.label}>比較する期間</span>
        <Seg options={RANGES} value={range} onChange={setRange} />
      </div>

      {!ready && (
        <div style={S.card}>
          <div style={S.small}>性別と年齢を入力すると、同年代の平均値(目安)と比較できます。</div>
        </div>
      )}

      {ready && list.length === 0 && (
        <div style={S.card}>
          <div style={S.small}>この期間の記録がありません。</div>
        </div>
      )}

      {ready && list.length > 0 && (
        <div style={S.card}>
          <h2 style={S.h2}>
            {profile.sex === "male" ? "男性" : "女性"}・{group.label}の平均との比較
          </h2>
          {METRICS.map((m) => {
            const me = mine[m.key];
            const rf = ref[m.key];
            const diff = Math.round((me - rf) * 10) / 10;
            const scale = Math.max(me, rf) * 1.15;
            const word = Math.abs(diff) < 3 ? "ほぼ同じ" : diff > 0 ? "平均より高め" : "平均より低め";
            const wordColor = Math.abs(diff) < 3 ? C.sub : diff > 0 ? C.warn : C.main;
            return (
              <div key={m.key} style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontWeight: 700, color: m.color, fontSize: 14 }}>{m.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: wordColor }}>
                    {word}({diff > 0 ? "+" : ""}
                    {diff})
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  <span style={{ width: 34, fontSize: 11, color: C.sub }}>あなた</span>
                  <div style={{ flex: 1, background: C.bg, borderRadius: 4, height: 14 }}>
                    <div style={{ width: `${(me / scale) * 100}%`, background: m.color, height: 14, borderRadius: 4 }} />
                  </div>
                  <span style={{ width: 44, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {me}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                  <span style={{ width: 34, fontSize: 11, color: C.sub }}>平均</span>
                  <div style={{ flex: 1, background: C.bg, borderRadius: 4, height: 14 }}>
                    <div style={{ width: `${(rf / scale) * 100}%`, background: "#b8c1cc", height: 14, borderRadius: 4 }} />
                  </div>
                  <span
                    style={{
                      width: 44,
                      textAlign: "right",
                      color: C.sub,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {rf}
                  </span>
                </div>
              </div>
            );
          })}
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
            <span style={S.small}>あなたの平均値の分類:</span>
            <Badge sys={mine.sys} dia={mine.dia} />
          </div>
          <div style={{ ...S.small, marginTop: 10 }}>
            {ageNum < 20 ? "20歳未満は20代の値を参考表示しています。" : ""}
            平均値は年代別のおおよその目安で、診断ではありません。家庭血圧の基準は135/85mmHg未満です。気になる場合は医師に相談してください。
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- バックアップタブ ---------- */
function BackupTab({ records, profile, setRecords, setProfile, lastBackup, onBackedUp }) {
  const fileRef = useRef(null);
  const [mode, setMode] = useState("merge");
  const [msg, setMsg] = useState("");

  const stamp = () => {
    const d = new Date();
    return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
  };

  const download = (name, text, type) => {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportJson = () => {
    const data = { app: "bp-tracker", version: 1, exportedAt: Date.now(), profile, records };
    download(`bp-backup-${stamp()}.json`, JSON.stringify(data, null, 2), "application/json");
    onBackedUp();
    setMsg("バックアップを保存しました");
  };

  const exportCsv = () => {
    const esc = (s) => `"${String(s || "").replace(/"/g, '""')}"`;
    const head = "日時,最高血圧,最低血圧,脈拍,メモ";
    const rows = records.map((r) =>
      [`${fmtD(r.t)} ${fmtT(r.t)}`, r.sys, r.dia, r.pulse, esc(r.memo)].join(",")
    );
    download(`bp-${stamp()}.csv`, "\ufeff" + [head, ...rows].join("\r\n"), "text/csv");
    setMsg("CSVを保存しました");
  };

  const pickFile = () => {
    if (mode === "replace" && records.length > 0 && !window.confirm("現在のデータをすべて置き換えます。よろしいですか?")) {
      return;
    }
    if (fileRef.current) fileRef.current.click();
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(String(rd.result));
        if (!d || d.app !== "bp-tracker" || !Array.isArray(d.records)) {
          throw new Error("このアプリのバックアップではありません");
        }
        const good = d.records
          .filter(
            (r) =>
              r &&
              Number.isFinite(Number(r.t)) &&
              Number.isFinite(Number(r.sys)) &&
              Number.isFinite(Number(r.dia)) &&
              Number.isFinite(Number(r.pulse))
          )
          .map((r) => ({
            id: String(r.id || newId()),
            t: Number(r.t),
            sys: Number(r.sys),
            dia: Number(r.dia),
            pulse: Number(r.pulse),
            memo: String(r.memo || ""),
          }));
        let next = good;
        if (mode === "merge") {
          const m = {};
          records.forEach((r) => {
            m[r.id] = r;
          });
          good.forEach((r) => {
            m[r.id] = r;
          });
          next = Object.values(m);
        }
        next.sort((a, b) => a.t - b.t);
        setRecords(next);
        if (d.profile && (mode === "replace" || !profile.sex)) {
          setProfile({ sex: d.profile.sex || "", age: String(d.profile.age || "") });
        }
        setMsg(`復元しました(読み込み ${good.length}件 / 合計 ${next.length}件)`);
      } catch (err) {
        setMsg(`復元できませんでした: ${err.message}`);
      }
    };
    rd.readAsText(f);
  };

  const days = lastBackup ? Math.floor((Date.now() - lastBackup) / DAY) : null;
  const stale = records.length > 0 && (days === null || days >= 7);

  return (
    <div>
      <div style={S.card}>
        <h2 style={S.h2}>状態</h2>
        <div style={{ fontSize: 14, color: C.ink, lineHeight: 1.9 }}>
          記録件数: <b>{records.length}</b> 件
          <br />
          最終バックアップ:{" "}
          <b>{lastBackup ? `${fmtD(lastBackup)} ${fmtT(lastBackup)}(${days}日前)` : "まだありません"}</b>
        </div>
        {stale && (
          <div style={{ color: C.warn, fontSize: 13, marginTop: 8 }}>
            {days === null ? "バックアップがまだありません。" : "7日以上バックアップしていません。"}
            データはこの端末のブラウザ内にのみ保存されています。
          </div>
        )}
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>バックアップを保存</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={{ ...S.primary, flex: 1 }} onClick={exportJson}>
            バックアップ(JSON)
          </button>
          <button style={{ ...S.ghost, flex: 1 }} onClick={exportCsv}>
            CSV出力
          </button>
        </div>
        <div style={{ ...S.small, marginTop: 8 }}>
          JSONは復元用、CSVは表計算ソフトで見る用です。
        </div>
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>バックアップから復元</h2>
        <Seg
          options={[
            { id: "merge", label: "今のデータに追加" },
            { id: "replace", label: "置き換える" },
          ]}
          value={mode}
          onChange={setMode}
        />
        <div style={{ height: 12 }} />
        <button style={{ ...S.ghost, width: "100%" }} onClick={pickFile}>
          ファイルを選んで復元
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={onFile} style={{ display: "none" }} />
        <div style={{ ...S.small, marginTop: 8 }}>
          「追加」は同じ記録を重複させずに取り込みます。
        </div>
      </div>

      {msg && (
        <div style={{ ...S.card, fontSize: 14, color: C.ink }}>{msg}</div>
      )}
    </div>
  );
}

/* ---------- アプリ本体 ---------- */
export default function App() {
  const [tab, setTab] = useState("input");
  const [records, setRecords] = useState(() => load(LS_REC, []));
  const [profile, setProfile] = useState(() => load(LS_PROF, { sex: "", age: "" }));
  const [lastBackup, setLastBackup] = useState(() => load(LS_BK, 0));
  const [range, setRange] = useState(30);

  useEffect(() => {
    save(LS_REC, records);
  }, [records]);
  useEffect(() => {
    save(LS_PROF, profile);
  }, [profile]);

  const addRecord = (r) => setRecords((prev) => [...prev, r].sort((a, b) => a.t - b.t));
  const deleteRecord = (id) => setRecords((prev) => prev.filter((r) => r.id !== id));
  const updateRecord = (id, patch) =>
    setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)).sort((a, b) => a.t - b.t));
  const markBackedUp = () => {
    const t = Date.now();
    setLastBackup(t);
    save(LS_BK, t);
  };

  return (
    <div
      style={{
        maxWidth: 480,
        margin: "0 auto",
        minHeight: "100vh",
        background: C.bg,
        paddingBottom: 90,
        fontFamily: '"Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", "Meiryo", sans-serif',
        color: C.ink,
      }}
    >
      <div style={{ padding: "16px 16px 4px", fontSize: 18, fontWeight: 800 }}>血圧・脈拍ノート</div>

      {tab === "input" && <InputTab records={records} onAdd={addRecord} onDelete={deleteRecord} onEdit={updateRecord} />}
      {tab === "graph" && <GraphTab records={records} range={range} setRange={setRange} />}
      {tab === "compare" && (
        <CompareTab records={records} profile={profile} setProfile={setProfile} range={range} setRange={setRange} />
      )}
      {tab === "backup" && (
        <BackupTab
          records={records}
          profile={profile}
          setRecords={setRecords}
          setProfile={setProfile}
          lastBackup={lastBackup}
          onBackedUp={markBackedUp}
        />
      )}

      <nav
        style={{
          position: "fixed",
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: "100%",
          maxWidth: 480,
          display: "flex",
          background: "#fff",
          borderTop: `1px solid ${C.line}`,
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          zIndex: 10,
        }}
      >
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1,
                padding: "14px 0",
                fontSize: 13,
                fontWeight: on ? 800 : 500,
                color: on ? C.main : C.sub,
                background: "none",
                border: "none",
                borderTop: `3px solid ${on ? C.main : "transparent"}`,
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
