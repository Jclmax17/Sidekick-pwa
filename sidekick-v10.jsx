import React, { useState, useEffect, useRef, useCallback } from "react";

// ---------- date helpers ----------
const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const todayKey = () => toKey(new Date());
const addDays = (key, n) => { const d = fromKey(key); d.setDate(d.getDate() + n); return toKey(d); };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fmtLong = (k) => { const d = fromKey(k); return `${DOW[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0,3)} ${d.getDate()}`; };
const weekStart = (k) => { const d = fromKey(k); d.setDate(d.getDate() - d.getDay()); return toKey(d); };

const STORE_KEY = "sidekick-v2";
const OLD_KEY = "sidekick-v1";
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

const SITES = {
  "Orange District": ["Town Storage","Anastasia Storage Center","PMS Broadview","PMS BVL","PMS Lake Fairview","Michigan Mini Storage","PMS N. Woodland","PMS Satellite Beach","PMS Titusville","PMS St. Cloud","Ample Storage"],
  "Commercial": ["Fairview Mini Storage","Forsyth Storage"],
  "Green District": ["PMS Apopka","PMS Clermont 27","PMS Clermont 50","PMS Dunnellon","PMS Dunn 40","PMS Frtlnd Park-2281","PMS Frtlnd Park-2394","PMS GNV 34","PMS S. DVNPRT"],
  "Other": ["Main Office","Other"],
};

const TASK_TYPES = ["Site Visit","Physical Inspection","Coaching","Paperwork","Lock Inspection","Lien Sale Preparation","Maintenance","Meeting","Other"];

// ---------- styles ----------
const C = {
  bg: "#F4F5F7", surface: "#FFFFFF", ink: "#21252C", muted: "#7A8089",
  accent: "#F26522", accentSoft: "#FDEDE3", success: "#1F9D55", line: "#E6E8EB",
};
const fontHead = "'Barlow Condensed', 'Arial Narrow', sans-serif";
const fontBody = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const inputStyle = { padding: "12px 13px", borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 15, background: C.surface, outline: "none", fontFamily: fontBody, color: C.ink, width: "100%", boxSizing: "border-box" };

const recMatches = (r, key) => {
  const d = fromKey(key);
  if (r.freq === "daily") return true;
  if (r.freq === "weekly") return d.getDay() === r.dow;
  if (r.freq === "monthly") return d.getDate() === r.dom;
  return false;
};

export default function Sidekick() {
  const [data, setData] = useState({ tasks: [], closed: {}, recs: [], miles: [], qb: [] });
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState("today");
  const [weekAnchor, setWeekAnchor] = useState(todayKey());
  const [monthAnchor, setMonthAnchor] = useState(todayKey());
  const [selectedDay, setSelectedDay] = useState(null);
  const [input, setInput] = useState("");
  const saveTimer = useRef(null);

  // load + migrate + materialize today's recurring tasks
  useEffect(() => {
    (async () => {
      let d = { tasks: [], closed: {}, recs: [], miles: [], qb: [] };
      try {
        const r = await window.storage.get(STORE_KEY);
        if (r && r.value) d = { ...d, ...JSON.parse(r.value) };
      } catch (e) {
        try {
          const old = await window.storage.get(OLD_KEY);
          if (old && old.value) d = { ...d, ...JSON.parse(old.value) };
        } catch (e2) { /* first run */ }
      }
      d = materialize(d, todayKey());
      setData(d);
      setLoaded(true);
    })();
  }, []);

  // save (debounced)
  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try { await window.storage.set(STORE_KEY, JSON.stringify(data)); }
      catch (e) { console.error("save failed", e); }
    }, 400);
    return () => clearTimeout(saveTimer.current);
  }, [data, loaded]);

  const materialize = (d, key) => {
    const adds = [];
    for (const r of d.recs || []) {
      if (recMatches(r, key) && !d.tasks.some((t) => t.recId === r.id && t.date === key) && !d.closed[key]) {
        adds.push({ id: uid(), text: r.text, date: key, done: false, carried: false, recId: r.id, note: "" });
      }
    }
    return adds.length ? { ...d, tasks: [...d.tasks, ...adds] } : d;
  };

  const tasksFor = useCallback((key) => data.tasks.filter((t) => t.date === key), [data.tasks]);
  const milesFor = useCallback((key) => data.miles.filter((m) => m.date === key), [data.miles]);

  const addTask = (text, date) => {
    const v = text.trim();
    if (!v) return;
    setData((d) => ({ ...d, tasks: [...d.tasks, { id: uid(), text: v, date, done: false, carried: false, note: "" }] }));
    setInput("");
  };
  const toggleTask = (id) => setData((d) => ({ ...d, tasks: d.tasks.map((t) => t.id === id ? { ...t, done: !t.done } : t) }));
  const deleteTask = (id) => setData((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));
  const setNote = (id, note) => setData((d) => ({ ...d, tasks: d.tasks.map((t) => t.id === id ? { ...t, note } : t) }));

  const addRec = (text, freq, dow, dom) => {
    const v = text.trim();
    if (!v) return;
    const rec = { id: uid(), text: v, freq, dow, dom };
    setData((d) => materialize({ ...d, recs: [...d.recs, rec] }, todayKey()));
  };
  const deleteRec = (id) => setData((d) => ({ ...d, recs: d.recs.filter((r) => r.id !== id) }));

  const addMiles = (entry) => setData((d) => ({ ...d, miles: [...d.miles, { ...entry, id: uid() }] }));
  const deleteMiles = (id) => setData((d) => ({ ...d, miles: d.miles.filter((m) => m.id !== id) }));

  const addQB = (entry) => setData((d) => ({ ...d, qb: [...(d.qb || []), { ...entry, id: uid() }] }));
  const deleteQB = (id) => setData((d) => ({ ...d, qb: (d.qb || []).filter((q) => q.id !== id) }));
  const toggleQB = (id) => setData((d) => ({ ...d, qb: (d.qb || []).map((q) => q.id === id ? { ...q, status: q.status === "awaiting" ? "approved" : "awaiting" } : q) }));

  const closeDay = () => {
    const tk = todayKey();
    const todays = tasksFor(tk);
    const doneCount = todays.filter((t) => t.done).length;
    const open = todays.filter((t) => !t.done);
    const tomorrow = addDays(tk, 1);
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.date === tk && !t.done) ? { ...t, date: tomorrow, carried: true } : t),
      closed: { ...d.closed, [tk]: { completed: doneCount, carried: open.length, at: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) } },
    }));
  };
  const reopenDay = () => {
    const tk = todayKey();
    setData((d) => { const c = { ...d.closed }; delete c[tk]; return { ...d, closed: c }; });
  };

  // ---------- recap builders ----------
  const dailyRecapText = (key) => {
    const list = data.tasks.filter((t) => t.date === key || (t.carried && t.date === addDays(key, 1)));
    const completed = data.tasks.filter((t) => t.date === key && t.done);
    const carried = data.tasks.filter((t) => t.date === addDays(key, 1) && t.carried);
    const visits = milesFor(key);
    const total = visits.reduce((s, m) => s + Number(m.miles || 0), 0);
    let out = "";
    out += `COMPLETED (${completed.length}):\n` + (completed.map((t) => `  [x] ${t.text}${t.note ? ` — ${t.note}` : ""}`).join("\n") || "  none") + "\n\n";
    if (carried.length) out += `CARRIED TO TOMORROW (${carried.length}):\n` + carried.map((t) => `  [ ] ${t.text}`).join("\n") + "\n\n";
    out += `SITE VISITS (${visits.length}):\n` + (visits.map((m) => `  • ${m.site} — ${m.reason || "visit"} — ${m.miles} mi`).join("\n") || "  none") + "\n\n";
    out += `TOTAL MILES: ${total.toFixed(1)}\n`;
    return out;
  };

  const weekRecapText = (anchorKey) => {
    const start = weekStart(anchorKey);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    let out = "";
    let totMiles = 0, totDone = 0, totVisits = 0;
    for (const k of days) {
      const done = data.tasks.filter((t) => t.date === k && t.done);
      const visits = milesFor(k);
      const mi = visits.reduce((s, m) => s + Number(m.miles || 0), 0);
      totMiles += mi; totDone += done.length; totVisits += visits.length;
      if (done.length || visits.length) {
        out += `${fmtLong(k)}${data.closed[k] ? " (closed)" : ""}\n`;
        done.forEach((t) => { out += `  [x] ${t.text}\n`; });
        visits.forEach((m) => { out += `  → ${m.site} — ${m.reason || "visit"} — ${m.miles} mi\n`; });
        out += "\n";
      }
    }
    out += `WEEK TOTALS: ${totDone} tasks completed · ${totVisits} site visits · ${totMiles.toFixed(1)} miles\n`;
    return out;
  };

  const [preview, setPreview] = useState(null); // {subject, body}
  const [printDoc, setPrintDoc] = useState(null);
  const [copied, setCopied] = useState(false);
  const emailRecap = (subject, body) => { setCopied(false); setPreview({ subject, body }); };
  const copyRecap = async () => {
    if (!preview) return;
    const text = `${preview.subject}\n\n${preview.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch (e) {
      // fallback for restricted clipboards
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); setCopied(true); } catch (e2) { console.error(e2); }
      document.body.removeChild(ta);
    }
  };
  const sendNow = () => {
    if (!preview) return;
    const doc = preview;
    setPrintDoc(doc);
    setPreview(null);
    window.location.href = `mailto:?subject=${encodeURIComponent(doc.subject)}&body=${encodeURIComponent(doc.body)}`;
    setTimeout(() => { try { window.print(); } catch (e) { console.error(e); } }, 700);
  };
  const printOnly = () => {
    if (!preview) return;
    setPrintDoc(preview);
    setPreview(null);
    setTimeout(() => { try { window.print(); } catch (e) { console.error(e); } }, 300);
  };

  if (!loaded) return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: fontBody, color: C.muted }}>
      Loading your day…
    </div>
  );

  const tk = todayKey();
  const isClosed = !!data.closed[tk];

  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: fontBody, color: C.ink, paddingBottom: 95 }}>
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        #print-recap { display: none; }
        @media print {
          body * { visibility: hidden; }
          #print-recap, #print-recap * { visibility: visible; }
          #print-recap { display: block; position: absolute; left: 0; top: 0; width: 100%; padding: 24px; }
        }
      `}</style>

      {printDoc && (
        <div id="print-recap" style={{ fontFamily: fontBody, color: "#000" }}>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 22, textTransform: "uppercase", letterSpacing: 1, borderBottom: "3px solid #F26522", paddingBottom: 8, marginBottom: 14 }}>
            {printDoc.subject}
          </div>
          <pre style={{ fontFamily: fontBody, fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{printDoc.body}</pre>
        </div>
      )}

      {preview && (
        <div onClick={() => setPreview(null)} style={{ position: "fixed", inset: 0, background: "rgba(20,23,28,0.55)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: C.surface, borderRadius: 14, width: "100%", maxWidth: 520, maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 18px 50px rgba(0,0,0,0.3)" }}>
            <div style={{ padding: "14px 16px", borderBottom: `1px solid ${C.line}` }}>
              <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 19, letterSpacing: 0.5, textTransform: "uppercase" }}>Send this recap?</div>
              <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>{preview.subject}</div>
            </div>
            <pre style={{ flex: 1, overflow: "auto", margin: 0, padding: 16, fontFamily: fontBody, fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.5, background: "#FAFBFC" }}>
              {preview.body}
            </pre>
            <div style={{ padding: "10px 14px 0" }}>
              <button onClick={copyRecap}
                style={{ width: "100%", background: copied ? C.success : C.surface, border: `1px solid ${copied ? C.success : C.line}`, borderRadius: 10, padding: "11px 0", fontSize: 13.5, fontWeight: 700, color: copied ? "#fff" : C.ink, cursor: "pointer" }}>
                {copied ? "✓ COPIED — PASTE INTO ANY EMAIL" : "📋 COPY RECAP TEXT"}
              </button>
            </div>
            <div style={{ display: "flex", gap: 8, padding: 14, borderTop: "none" }}>
              <button onClick={() => setPreview(null)}
                style={{ flex: 1, background: "#D7372F", color: "#fff", border: "none", borderRadius: 10, padding: "14px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 16, letterSpacing: 1, cursor: "pointer" }}>
                NO
              </button>
              <button onClick={printOnly}
                style={{ flex: 1.3, background: "#1D6FD1", color: "#fff", border: "none", borderRadius: 10, padding: "14px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 16, letterSpacing: 1, cursor: "pointer" }}>
                🖨 PRINT ONLY
              </button>
              <button onClick={sendNow}
                style={{ flex: 1.3, background: C.success, color: "#fff", border: "none", borderRadius: 10, padding: "14px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 16, letterSpacing: 1, cursor: "pointer" }}>
                ✓ YES — SEND
              </button>
            </div>
          </div>
        </div>
      )}

      <header style={{ background: C.ink, color: "#fff", padding: "18px 18px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 26, letterSpacing: 1, textTransform: "uppercase" }}>Sidekick</div>
          <div style={{ fontSize: 13, color: "#B9BEC6" }}>{fmtLong(tk)}</div>
        </div>
        <div style={{ height: 3, background: C.accent, width: 56, marginTop: 8, borderRadius: 2 }} />
      </header>

      <main style={{ padding: 16, maxWidth: 560, margin: "0 auto" }}>
        {view === "today" && (
          <TodayView
            tk={tk} tasks={tasksFor(tk)} isClosed={isClosed} closedInfo={data.closed[tk]}
            input={input} setInput={setInput} addTask={addTask}
            toggleTask={toggleTask} deleteTask={deleteTask} setNote={setNote}
            closeDay={closeDay} reopenDay={reopenDay}
            recs={data.recs} addRec={addRec} deleteRec={deleteRec}
            onEmail={() => emailRecap(`Sidekick Daily Recap — ${fmtLong(tk)}`, dailyRecapText(tk))}
            todayMiles={milesFor(tk)}
          />
        )}
        {view === "week" && (
          <WeekView
            anchor={weekAnchor} setAnchor={setWeekAnchor} tasksFor={tasksFor} milesFor={milesFor}
            selectedDay={selectedDay} setSelectedDay={setSelectedDay}
            input={input} setInput={setInput} addTask={addTask}
            toggleTask={toggleTask} deleteTask={deleteTask} setNote={setNote} closed={data.closed}
            onEmail={() => emailRecap(`Sidekick Week Recap — ${fmtLong(weekStart(weekAnchor))} to ${fmtLong(addDays(weekStart(weekAnchor), 6))}`, weekRecapText(weekAnchor))}
          />
        )}
        {view === "month" && (
          <MonthView
            anchor={monthAnchor} setAnchor={setMonthAnchor} tasksFor={tasksFor}
            selectedDay={selectedDay} setSelectedDay={setSelectedDay}
            input={input} setInput={setInput} addTask={addTask}
            toggleTask={toggleTask} deleteTask={deleteTask} setNote={setNote}
          />
        )}
        {view === "miles" && (
          <MilesView miles={data.miles} addMiles={addMiles} deleteMiles={deleteMiles} emailRecap={emailRecap} />
        )}
        {view === "qb" && (
          <QBView qb={data.qb || []} addQB={addQB} deleteQB={deleteQB} toggleQB={toggleQB} emailRecap={emailRecap} />
        )}
      </main>

      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: C.surface, borderTop: `1px solid ${C.line}`, display: "flex", justifyContent: "space-around", padding: "10px 0 18px", zIndex: 10 }}>
        {[["today", "Today"], ["week", "Week"], ["month", "Month"], ["miles", "Miles"], ["qb", "Q.B"]].map(([k, label]) => (
          <button key={k} onClick={() => { setView(k); setSelectedDay(null); setInput(""); }}
            style={{
              background: "none", border: "none", cursor: "pointer", padding: "6px 8px",
              fontFamily: fontHead, fontSize: 17, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase",
              color: view === k ? C.accent : C.muted,
              borderTop: view === k ? `3px solid ${C.accent}` : "3px solid transparent", marginTop: -13,
            }}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

// ---------- shared pieces ----------
function TaskRow({ t, toggle, del, setNote }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ background: C.surface, borderBottom: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px" }}>
        <button onClick={() => toggle(t.id)} aria-label={t.done ? "Mark not done" : "Mark done"}
          style={{
            width: 26, height: 26, minWidth: 26, borderRadius: 7, cursor: "pointer",
            border: t.done ? `2px solid ${C.success}` : `2px solid #C7CCD2`,
            background: t.done ? C.success : "#fff", color: "#fff", fontSize: 15, lineHeight: "22px",
          }}>
          {t.done ? "✓" : ""}
        </button>
        <div onClick={() => setOpen(!open)} style={{ flex: 1, fontSize: 15.5, cursor: "pointer", color: t.done ? C.muted : C.ink, textDecoration: t.done ? "line-through" : "none" }}>
          {t.text}
          {t.carried && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: C.accent, background: C.accentSoft, padding: "2px 7px", borderRadius: 4 }}>CARRIED</span>}
          {t.recId && <span style={{ marginLeft: 8, fontSize: 12, color: C.muted }}>⟳</span>}
          {t.note && !open && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>📝 {t.note}</div>}
        </div>
        <button onClick={() => del(t.id)} aria-label="Delete task"
          style={{ background: "none", border: "none", color: "#C2C7CD", fontSize: 18, cursor: "pointer", padding: 4 }}>×</button>
      </div>
      {open && (
        <div style={{ padding: "0 14px 12px 52px" }}>
          <textarea value={t.note || ""} onChange={(e) => setNote(t.id, e.target.value)}
            placeholder="Add a note…" rows={2}
            style={{ ...inputStyle, fontSize: 13.5, resize: "vertical", background: "#FAFBFC" }} />
        </div>
      )}
    </div>
  );
}

function AddBar({ input, setInput, onAdd, placeholder }) {
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
      <input value={input} onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onAdd()}
        placeholder={placeholder}
        style={{ ...inputStyle, flex: 1, width: "auto" }} />
      <button onClick={onAdd}
        style={{ background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "0 20px", fontFamily: fontHead, fontWeight: 700, fontSize: 18, letterSpacing: 0.5, cursor: "pointer" }}>
        ADD
      </button>
    </div>
  );
}

function SectionTitle({ children, right }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "4px 2px 10px" }}>
      <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 22, letterSpacing: 0.8, textTransform: "uppercase" }}>{children}</div>
      {right}
    </div>
  );
}

function GhostBtn({ onClick, children }) {
  return (
    <button onClick={onClick} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10, padding: "11px 14px", fontSize: 13.5, fontWeight: 600, color: C.ink, cursor: "pointer", width: "100%" }}>
      {children}
    </button>
  );
}

function EmailBtn({ onClick, children }) {
  return (
    <button onClick={onClick} style={{ background: C.success, border: "none", borderRadius: 9, padding: "9px 12px", fontSize: 12.5, fontWeight: 700, color: "#fff", cursor: "pointer", width: "50%", display: "block", margin: "0 auto" }}>
      {children}
    </button>
  );
}

// ---------- Today ----------
function TodayView({ tk, tasks, isClosed, closedInfo, input, setInput, addTask, toggleTask, deleteTask, setNote, closeDay, reopenDay, recs, addRec, deleteRec, onEmail, todayMiles }) {
  const done = tasks.filter((t) => t.done).length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const [showRecs, setShowRecs] = useState(false);
  const [taskType, setTaskType] = useState("Site Visit");
  const [siteSel, setSiteSel] = useState("");
  const [customSite, setCustomSite] = useState("");
  const [customType, setCustomType] = useState("");
  const addBuilt = () => {
    const type = taskType === "Other" ? customType.trim() : taskType;
    const site = siteSel === "__custom" ? customSite.trim() : siteSel;
    if (!type) return;
    addTask(site ? `${type} — ${site}` : type, tk);
    setSiteSel(""); setCustomSite(""); setCustomType("");
  };
  const [recText, setRecText] = useState("");
  const [recFreq, setRecFreq] = useState("daily");
  const [recDow, setRecDow] = useState(1);
  const [recDom, setRecDom] = useState(1);
  const totalMi = todayMiles.reduce((s, m) => s + Number(m.miles || 0), 0);

  return (
    <div>
      <SectionTitle right={<span style={{ fontSize: 13, color: C.muted }}>{done}/{tasks.length} done{totalMi > 0 ? ` · ${totalMi.toFixed(1)} mi` : ""}</span>}>
        Today
      </SectionTitle>

      <div style={{ height: 8, background: "#E3E5E8", borderRadius: 4, overflow: "hidden", marginBottom: 14 }}>
        <div style={{ height: "100%", width: `${pct}%`, background: pct === 100 && tasks.length ? C.success : C.accent, transition: "width .3s" }} />
      </div>

      {isClosed ? (
        <div style={{ background: C.surface, border: `2px dashed ${C.success}`, borderRadius: 12, padding: 22, textAlign: "center" }}>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 28, color: C.success, letterSpacing: 3 }}>🔒 DAY CLOSED</div>
          <div style={{ color: C.muted, fontSize: 14, marginTop: 6 }}>
            {closedInfo?.completed ?? 0} completed · {closedInfo?.carried ?? 0} carried to tomorrow
            {closedInfo?.at ? ` · closed ${closedInfo.at}` : ""}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <EmailBtn onClick={onEmail}>📧 Email today&apos;s recap</EmailBtn>
            <GhostBtn onClick={reopenDay}>🔑 Reopen day</GhostBtn>
          </div>
        </div>
      ) : (
        <>
          <div style={{ borderRadius: 12, overflow: "hidden", border: `1px solid ${C.line}` }}>
            {tasks.length === 0 && (
              <div style={{ padding: 26, textAlign: "center", color: C.muted, background: C.surface, fontSize: 14.5 }}>
                Nothing on the board yet. Add your first task below.
              </div>
            )}
            {tasks.map((t) => <TaskRow key={t.id} t={t} toggle={toggleTask} del={deleteTask} setNote={setNote} />)}
          </div>

          {/* structured task builder */}
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <select value={taskType} onChange={(e) => setTaskType(e.target.value)} style={{ ...inputStyle, flex: 1, width: "auto" }}>
                {TASK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={siteSel} onChange={(e) => setSiteSel(e.target.value)} style={{ ...inputStyle, flex: 1, width: "auto", color: siteSel ? C.ink : C.muted }}>
                <option value="">Site…</option>
                {Object.entries(SITES).map(([group, list]) => (
                  <optgroup key={group} label={group}>
                    {list.map((s) => <option key={s} value={s}>{s}</option>)}
                  </optgroup>
                ))}
                <option value="__custom">✏️ Custom…</option>
              </select>
            </div>
            {siteSel === "__custom" && (
              <input value={customSite} onChange={(e) => setCustomSite(e.target.value)} placeholder="Type a custom location or visit…" style={{ ...inputStyle, marginTop: 8 }} />
            )}
            {taskType === "Other" && (
              <input value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="Describe the task…" style={{ ...inputStyle, marginTop: 8 }} />
            )}
            <button onClick={addBuilt}
              style={{ marginTop: 8, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "12px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 17, letterSpacing: 0.5, cursor: "pointer" }}>
              ADD TASK
            </button>
          </div>

          <AddBar input={input} setInput={setInput} onAdd={() => addTask(input, tk)} placeholder="Or quick-type any task…" />
          <div style={{ fontSize: 12, color: C.muted, margin: "6px 2px 0" }}>Tap a task's text to add a note.</div>
        </>
      )}

      {/* recurring manager */}
      <div style={{ marginTop: 26 }}>
        <button onClick={() => setShowRecs(!showRecs)}
          style={{ background: "none", border: "none", cursor: "pointer", fontFamily: fontHead, fontWeight: 700, fontSize: 18, letterSpacing: 0.8, textTransform: "uppercase", color: C.muted, padding: 0 }}>
          ⟳ Repeating tasks ({recs.length}) {showRecs ? "▾" : "▸"}
        </button>
        {showRecs && (
          <div style={{ marginTop: 10 }}>
            <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${C.line}` }}>
              {recs.length === 0 && <div style={{ padding: 14, color: C.muted, background: C.surface, fontSize: 13.5 }}>No repeating tasks yet. They'll drop onto the right day automatically.</div>}
              {recs.map((r) => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", background: C.surface, borderBottom: `1px solid ${C.line}` }}>
                  <div style={{ flex: 1, fontSize: 14.5 }}>
                    {r.text}
                    <div style={{ fontSize: 12, color: C.muted }}>
                      {r.freq === "daily" ? "Every day" : r.freq === "weekly" ? `Every ${DOW[r.dow]}` : `Monthly on the ${r.dom}${["th","st","nd","rd"][r.dom % 10 > 3 || (r.dom % 100 >= 11 && r.dom % 100 <= 13) ? 0 : r.dom % 10]}`}
                    </div>
                  </div>
                  <button onClick={() => deleteRec(r.id)} style={{ background: "none", border: "none", color: "#C2C7CD", fontSize: 18, cursor: "pointer" }}>×</button>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 10, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12 }}>
              <input value={recText} onChange={(e) => setRecText(e.target.value)} placeholder="e.g. Insurance penetration report" style={inputStyle} />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <select value={recFreq} onChange={(e) => setRecFreq(e.target.value)} style={{ ...inputStyle, flex: 1, width: "auto" }}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                {recFreq === "weekly" && (
                  <select value={recDow} onChange={(e) => setRecDow(Number(e.target.value))} style={{ ...inputStyle, flex: 1, width: "auto" }}>
                    {DOW.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                )}
                {recFreq === "monthly" && (
                  <select value={recDom} onChange={(e) => setRecDom(Number(e.target.value))} style={{ ...inputStyle, flex: 1, width: "auto" }}>
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Day {n}</option>)}
                  </select>
                )}
              </div>
              <button onClick={() => { addRec(recText, recFreq, recDow, recDom); setRecText(""); }}
                style={{ marginTop: 8, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "12px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 17, letterSpacing: 0.5, cursor: "pointer" }}>
                ADD REPEATING TASK
              </button>
            </div>
          </div>
        )}
      </div>

      {!isClosed && (
        <div style={{ marginTop: 28 }}>
          <button onClick={closeDay}
            style={{ width: "100%", background: C.ink, color: "#fff", border: "none", borderRadius: 12, padding: "16px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 20, letterSpacing: 2, cursor: "pointer" }}>
            🔒 CLOSE THE DAY
          </button>
          <div style={{ textAlign: "center", color: C.muted, fontSize: 12.5, margin: "8px 0 10px" }}>
            Unfinished tasks roll to tomorrow, marked as carried.
          </div>
          <EmailBtn onClick={onEmail}>📧 Email today&apos;s recap</EmailBtn>
        </div>
      )}
    </div>
  );
}

// ---------- Week ----------
function WeekView({ anchor, setAnchor, tasksFor, milesFor, selectedDay, setSelectedDay, input, setInput, addTask, toggleTask, deleteTask, setNote, closed, onEmail }) {
  const start = weekStart(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const tk = todayKey();
  const endD = fromKey(days[6]);
  const startD = fromKey(days[0]);
  const label = `${MONTHS[startD.getMonth()].slice(0,3)} ${startD.getDate()} – ${MONTHS[endD.getMonth()].slice(0,3)} ${endD.getDate()}`;
  const weekDone = days.reduce((s, k) => s + tasksFor(k).filter((t) => t.done).length, 0);
  const weekMiles = days.reduce((s, k) => s + milesFor(k).reduce((a, m) => a + Number(m.miles || 0), 0), 0);

  return (
    <div>
      <SectionTitle right={
        <Nav onPrev={() => setAnchor(addDays(start, -7))} onNext={() => setAnchor(addDays(start, 7))} onToday={() => setAnchor(tk)} />
      }>Week</SectionTitle>
      <div style={{ display: "flex", justifyContent: "space-between", color: C.muted, fontSize: 13, margin: "0 2px 12px" }}>
        <span>{label}</span>
        <span>{weekDone} done · {weekMiles.toFixed(1)} mi</span>
      </div>

      <div style={{ marginBottom: 12 }}>
        <EmailBtn onClick={onEmail}>📧 Email week recap</EmailBtn>
      </div>

      {days.map((k) => {
        const list = tasksFor(k);
        const done = list.filter((t) => t.done).length;
        const isToday = k === tk;
        const isSel = selectedDay === k;
        const isPast = k < tk;
        const isFuture = k > tk;
        const d = fromKey(k);
        return (
          <div key={k} style={{ marginBottom: 10 }}>
            <button onClick={() => { setSelectedDay(isSel ? null : k); setInput(""); }}
              style={{
                width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12,
                background: isPast ? "#E4E6E9" : isFuture ? "#E3F3EA" : C.surface,
                border: isToday ? `2px solid ${C.accent}` : isFuture ? "1px solid #C8E4D3" : `1px solid ${C.line}`,
                borderRadius: 12, padding: "12px 14px", cursor: "pointer",
              }}>
              <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 20, width: 52, color: isToday ? C.accent : isPast ? "#A6ABB2" : isFuture ? "#1F6B43" : C.ink, lineHeight: 1 }}>
                {DOW[d.getDay()].toUpperCase()}<br />
                <span style={{ fontSize: 15, color: C.muted, fontWeight: 600 }}>{d.getDate()}</span>
              </div>
              <div style={{ flex: 1, fontSize: 14, color: list.length ? C.ink : "#B6BBC2" }}>
                {list.length ? `${done}/${list.length} done` : "—"}
                {closed[k]
                  ? <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: C.success }}>🔒 CLOSED</span>
                  : <span style={{ marginLeft: 8, fontSize: 12 }}>🔑</span>}
              </div>
              <div style={{ color: C.muted, fontSize: 18 }}>{isSel ? "▾" : "▸"}</div>
            </button>

            {isSel && (
              <div style={{ marginTop: 8, marginLeft: 6, paddingLeft: 12, borderLeft: `3px solid ${C.accentSoft}` }}>
                <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${C.line}` }}>
                  {list.length === 0 && <div style={{ padding: 14, color: C.muted, background: C.surface, fontSize: 13.5 }}>No tasks planned.</div>}
                  {list.map((t) => <TaskRow key={t.id} t={t} toggle={toggleTask} del={deleteTask} setNote={setNote} />)}
                </div>
                <AddBar input={input} setInput={setInput} onAdd={() => addTask(input, k)} placeholder={`Plan something for ${DOW[d.getDay()]}…`} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Month ----------
function MonthView({ anchor, setAnchor, tasksFor, selectedDay, setSelectedDay, input, setInput, addTask, toggleTask, deleteTask, setNote }) {
  const a = fromKey(anchor);
  const y = a.getFullYear(), m = a.getMonth();
  const first = new Date(y, m, 1);
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const lead = first.getDay();
  const tk = todayKey();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toKey(new Date(y, m, d)));

  const selList = selectedDay ? tasksFor(selectedDay) : [];

  return (
    <div>
      <SectionTitle right={<Nav onPrev={() => setAnchor(toKey(new Date(y, m - 1, 1)))} onNext={() => setAnchor(toKey(new Date(y, m + 1, 1)))} onToday={() => { setAnchor(tk); setSelectedDay(tk); }} />}>
        {MONTHS[m]} {y}
      </SectionTitle>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 4 }}>
        {DOW.map((d) => <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: C.muted, padding: "4px 0" }}>{d.toUpperCase()}</div>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {cells.map((k, i) => {
          if (!k) return <div key={`e${i}`} />;
          const list = tasksFor(k);
          const open = list.filter((t) => !t.done).length;
          const isToday = k === tk;
          const isSel = selectedDay === k;
          const isPast = k < tk;
          const isFuture = k > tk;
          return (
            <button key={k} onClick={() => { setSelectedDay(isSel ? null : k); setInput(""); }}
              style={{
                aspectRatio: "1", borderRadius: 9, cursor: "pointer",
                background: isSel ? C.ink : isPast ? "#E4E6E9" : isFuture ? "#E3F3EA" : C.surface,
                border: isToday ? `2px solid ${C.accent}` : isFuture ? "1px solid #C8E4D3" : `1px solid ${C.line}`,
                color: isSel ? "#fff" : isPast ? "#A6ABB2" : isFuture ? "#1F6B43" : C.ink,
                fontSize: 14, fontWeight: isToday ? 700 : 500,
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
              }}>
              {fromKey(k).getDate()}
              {list.length > 0 && (
                <div style={{ display: "flex", gap: 2 }}>
                  {open > 0 && <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.accent }} />}
                  {list.length - open > 0 && <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.success }} />}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 19, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 8 }}>
            {fmtLong(selectedDay)}
          </div>
          <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${C.line}` }}>
            {selList.length === 0 && <div style={{ padding: 14, color: C.muted, background: C.surface, fontSize: 13.5 }}>Nothing planned for this day yet.</div>}
            {selList.map((t) => <TaskRow key={t.id} t={t} toggle={toggleTask} del={deleteTask} setNote={setNote} />)}
          </div>
          <AddBar input={input} setInput={setInput} onAdd={() => addTask(input, selectedDay)} placeholder="Plan ahead — add a task…" />
        </div>
      )}
      {!selectedDay && (
        <div style={{ textAlign: "center", color: C.muted, fontSize: 13, marginTop: 14 }}>
          Tap any date to plan ahead. Gray = past · Green = ahead · <span style={{ color: C.accent }}>●</span> open · <span style={{ color: C.success }}>●</span> done
        </div>
      )}
    </div>
  );
}

// ---------- Miles ----------
function MilesView({ miles, addMiles, deleteMiles, emailRecap }) {
  const tk = todayKey();
  const [date, setDate] = useState(tk);
  const [site, setSite] = useState("");
  const [reason, setReason] = useState("");
  const [mi, setMi] = useState("");

  const thisMonth = tk.slice(0, 7);
  const monthEntries = miles.filter((m) => m.date.slice(0, 7) === thisMonth);
  const monthTotal = monthEntries.reduce((s, m) => s + Number(m.miles || 0), 0);
  const ws = weekStart(tk);
  const weekKeys = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const weekTotal = miles.filter((m) => weekKeys.includes(m.date)).reduce((s, m) => s + Number(m.miles || 0), 0);

  const sorted = [...miles].sort((a, b) => b.date.localeCompare(a.date));
  const recent = sorted.slice(0, 40);

  const submit = () => {
    if (!site || !mi) return;
    addMiles({ date, site, reason: reason.trim(), miles: Number(mi) });
    setReason(""); setMi("");
  };

  const emailLog = () => {
    let out = "";
    out += "Date | Site | Reason | Miles\n";
    monthEntries.sort((a, b) => a.date.localeCompare(b.date)).forEach((m) => {
      out += `${m.date} | ${m.site} | ${m.reason || "visit"} | ${m.miles}\n`;
    });
    out += `\nMONTH TOTAL: ${monthTotal.toFixed(1)} miles · ${monthEntries.length} visits\n`;
    emailRecap(`Sidekick Mileage Log — ${MONTHS[Number(thisMonth.slice(5)) - 1]} ${thisMonth.slice(0, 4)}`, out);
  };

  return (
    <div>
      <SectionTitle right={<span style={{ fontSize: 13, color: C.muted }}>{weekTotal.toFixed(1)} mi this week</span>}>Miles</SectionTitle>

      {/* month total card */}
      <div style={{ background: C.ink, color: "#fff", borderRadius: 12, padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 12, color: "#B9BEC6", textTransform: "uppercase", letterSpacing: 1 }}>This month</div>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 34, lineHeight: 1.1 }}>{monthTotal.toFixed(1)} <span style={{ fontSize: 18, color: "#B9BEC6" }}>mi</span></div>
        </div>
        <div style={{ textAlign: "right", fontSize: 13, color: "#B9BEC6" }}>{monthEntries.length} visits</div>
      </div>

      {/* add form */}
      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...inputStyle, flex: 1, width: "auto" }} />
          <input type="number" inputMode="decimal" value={mi} onChange={(e) => setMi(e.target.value)} placeholder="Miles" style={{ ...inputStyle, width: 90 }} />
        </div>
        <select value={site} onChange={(e) => setSite(e.target.value)} style={{ ...inputStyle, marginTop: 8, color: site ? C.ink : C.muted }}>
          <option value="">Select site…</option>
          {Object.entries(SITES).map(([group, list]) => (
            <optgroup key={group} label={group}>
              {list.map((s) => <option key={s} value={s}>{s}</option>)}
            </optgroup>
          ))}
        </select>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for visit (audit, coaching, overlock…)" style={{ ...inputStyle, marginTop: 8 }} />
        <button onClick={submit}
          style={{ marginTop: 10, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "13px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 18, letterSpacing: 0.5, cursor: "pointer", opacity: site && mi ? 1 : 0.5 }}>
          LOG VISIT
        </button>
      </div>

      <div style={{ margin: "12px 0" }}>
        <EmailBtn onClick={emailLog}>📧 Email this month&apos;s mileage log</EmailBtn>
      </div>

      {/* entries */}
      <div style={{ borderRadius: 12, overflow: "hidden", border: `1px solid ${C.line}` }}>
        {recent.length === 0 && <div style={{ padding: 22, textAlign: "center", color: C.muted, background: C.surface, fontSize: 14 }}>No visits logged yet.</div>}
        {recent.map((m) => (
          <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: C.surface, borderBottom: `1px solid ${C.line}` }}>
            <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 16, color: C.muted, width: 56, lineHeight: 1.15 }}>
              {fromKey(m.date).getDate()} {MONTHS[fromKey(m.date).getMonth()].slice(0, 3).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14.5, fontWeight: 600 }}>{m.site}</div>
              {m.reason && <div style={{ fontSize: 12.5, color: C.muted }}>{m.reason}</div>}
            </div>
            <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 18, color: C.accent }}>{Number(m.miles).toFixed(1)}<span style={{ fontSize: 12, color: C.muted }}> mi</span></div>
            <button onClick={() => deleteMiles(m.id)} style={{ background: "none", border: "none", color: "#C2C7CD", fontSize: 18, cursor: "pointer", padding: 4 }}>×</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Q.B Approvals ----------
function QBView({ qb, addQB, deleteQB, toggleQB, emailRecap }) {
  const tk = todayKey();
  const [type, setType] = useState("Refund");
  const [site, setSite] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("all"); // all | awaiting | approved

  const awaiting = qb.filter((q) => q.status === "awaiting");
  const shown = [...qb]
    .filter((q) => filter === "all" || q.status === filter)
    .sort((a, b) => (a.status === b.status ? (b.date || "").localeCompare(a.date || "") : a.status === "awaiting" ? -1 : 1));

  const submit = () => {
    if (!site) return;
    addQB({ date: tk, type, site, note: note.trim(), status: "awaiting" });
    setNote("");
  };

  const emailLog = () => {
    let out = `AWAITING MY APPROVAL (${awaiting.length}):\n`;
    awaiting.forEach((q) => { out += `  [ ] ${q.site} — ${q.type} Submitted${q.note ? ` — ${q.note}` : ""} (${q.date})\n`; });
    const appr = qb.filter((q) => q.status === "approved");
    out += `\nAPPROVED / COMPLETE (${appr.length}):\n`;
    appr.forEach((q) => { out += `  [x] ${q.site} — ${q.type}${q.note ? ` — ${q.note}` : ""} (${q.date})\n`; });
    emailRecap(`Sidekick Q.B Approvals — as of ${fmtLong(tk)}`, out);
  };

  const chip = (key, label) => (
    <button key={key} onClick={() => setFilter(key)}
      style={{ flex: 1, padding: "8px 0", borderRadius: 9, border: filter === key ? `2px solid ${C.accent}` : `1px solid ${C.line}`, background: filter === key ? C.accentSoft : C.surface, fontSize: 13, fontWeight: 700, color: filter === key ? C.accent : C.muted, cursor: "pointer" }}>
      {label}
    </button>
  );

  return (
    <div>
      <SectionTitle right={<span style={{ fontSize: 13, color: C.muted }}>{awaiting.length} awaiting</span>}>Q.B Approvals</SectionTitle>

      {/* awaiting summary card */}
      <div style={{ background: C.ink, color: "#fff", borderRadius: 12, padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 12, color: "#B9BEC6", textTransform: "uppercase", letterSpacing: 1 }}>Awaiting my approval</div>
          <div style={{ fontFamily: fontHead, fontWeight: 700, fontSize: 34, lineHeight: 1.1 }}>{awaiting.length}</div>
        </div>
        <div style={{ textAlign: "right", fontSize: 13, color: "#B9BEC6" }}>
          {awaiting.filter((q) => q.type === "Refund").length} refunds · {awaiting.filter((q) => q.type === "Retail Order").length} retail · {awaiting.filter((q) => q.type === "Maintenance Request").length} maint.
        </div>
      </div>

      {/* add form */}
      <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={site} onChange={(e) => setSite(e.target.value)} style={{ ...inputStyle, flex: 1.2, width: "auto", color: site ? C.ink : C.muted }}>
            <option value="">Site…</option>
            {Object.entries(SITES).map(([group, list]) => (
              <optgroup key={group} label={group}>
                {list.map((s) => <option key={s} value={s}>{s}</option>)}
              </optgroup>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} style={{ ...inputStyle, flex: 1, width: "auto" }}>
            <option value="Refund">Refund</option>
            <option value="Retail Order">Retail Order</option>
            <option value="Maintenance Request">Maintenance Request</option>
          </select>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note (tenant, unit, item…)" style={{ ...inputStyle, marginTop: 8 }} />
        <button onClick={submit}
          style={{ marginTop: 10, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "13px 0", fontFamily: fontHead, fontWeight: 700, fontSize: 18, letterSpacing: 0.5, cursor: "pointer", opacity: site ? 1 : 0.5 }}>
          ADD — AWAITING APPROVAL
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        {chip("all", "ALL")}{chip("awaiting", "AWAITING")}{chip("approved", "APPROVED")}
      </div>

      <div style={{ marginBottom: 12 }}>
        <EmailBtn onClick={emailLog}>📧 Email Q.B log</EmailBtn>
      </div>

      {/* checklist */}
      <div style={{ borderRadius: 12, overflow: "hidden", border: `1px solid ${C.line}` }}>
        {shown.length === 0 && <div style={{ padding: 22, textAlign: "center", color: C.muted, background: C.surface, fontSize: 14 }}>Nothing waiting on you. 👍</div>}
        {shown.map((q) => {
          const approved = q.status === "approved";
          return (
            <div key={q.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: approved ? "#F2F8F4" : C.surface, borderBottom: `1px solid ${C.line}` }}>
              <button onClick={() => toggleQB(q.id)} aria-label={approved ? "Mark not approved" : "Mark approved"}
                style={{
                  width: 28, height: 28, minWidth: 28, borderRadius: 8, cursor: "pointer",
                  border: approved ? `2px solid ${C.success}` : `2px solid ${C.accent}`,
                  background: approved ? C.success : "#fff", color: "#fff", fontSize: 16, lineHeight: "24px",
                }}>
                {approved ? "✓" : ""}
              </button>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14.5, fontWeight: 600, color: approved ? C.muted : C.ink }}>
                  {q.site} — {q.type} Submitted
                </div>
                <div style={{ fontSize: 12, color: approved ? C.success : C.accent, fontWeight: 700 }}>
                  {approved ? "✓ APPROVED / COMPLETE" : "APPROVAL PENDING"}
                  <span style={{ color: C.muted, fontWeight: 400 }}> · {q.date}{q.note ? ` · ${q.note}` : ""}</span>
                </div>
              </div>
              <button onClick={() => deleteQB(q.id)} style={{ background: "none", border: "none", color: "#C2C7CD", fontSize: 18, cursor: "pointer", padding: 4 }}>×</button>
            </div>
          );
        })}
      </div>
      <div style={{ textAlign: "center", color: C.muted, fontSize: 12.5, marginTop: 10 }}>
        Tap the box when you have approved it — Yes ✓ green, No stays orange and pending.
      </div>
    </div>
  );
}

function Nav({ onPrev, onNext, onToday }) {
  const btn = { background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: "5px 11px", cursor: "pointer", fontSize: 14, color: C.ink };
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <button style={btn} onClick={onPrev} aria-label="Previous">‹</button>
      <button style={{ ...btn, fontSize: 12, fontWeight: 600 }} onClick={onToday}>Today</button>
      <button style={btn} onClick={onNext} aria-label="Next">›</button>
    </div>
  );
}
