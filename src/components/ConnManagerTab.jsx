import { useState, useRef, useEffect, useCallback } from 'react';
import { C } from '../theme';
import { MAX_SLOTS, MAX_ACTIVE, calcSlots } from '../data';
import { TierBadge, SlotMeter } from './SharedUI';

export default function ConnManagerTab({ users, setUsers }) {
  const [logs, setLogs] = useState([]);
  const [running, setRunning] = useState(true);
  const [filterTier, setFilterTier] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const logRef = useRef(null);
  const slots = calcSlots(users);

  const addLog = useCallback((msg, type = "info") => {
    const ts = new Date().toLocaleTimeString("en", { hour12: false });
    setLogs(l => [...l.slice(-120), { msg: `[${ts}] ${msg}`, type }]);
    setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 40);
  }, []);

  const runCycle = useCallback(() => {
    setUsers(prev => {
      const next = [...prev];
      const s = calcSlots(next);
      if (s.total >= MAX_SLOTS) {
        const ws = next.filter(u => u.tier === "warm").sort((a, b) => a.lastSeen - b.lastSeen);
        if (ws.length > 0) { const ev = ws[0]; const idx = next.findIndex(u => u.id === ev.id); next[idx] = { ...next[idx], tier: "cold" }; addLog(`\u2b07 Evicted ${ev.name} \u2192 COLD (LRU, ${Math.floor((Date.now()-ev.lastSeen)/1000)}s idle)`, "warn"); }
      }
      next.forEach((u, i) => { if (u.tier === "warm" && Date.now() - u.lastSeen > 120000) { next[i] = { ...u, tier: "cold" }; addLog(`\u2744 ${u.name} WARM\u2192COLD`, "warn"); } });
      const cold = next.filter(u => u.tier === "cold");
      if (cold.length > 0 && Math.random() < 0.38) {
        const s2 = calcSlots(next);
        if (s2.total < MAX_SLOTS) { const pick = cold[Math.floor(Math.random()*cold.length)]; const idx = next.findIndex(u => u.id === pick.id); const nt = s2.active < MAX_ACTIVE ? "active" : "warm"; next[idx] = { ...next[idx], tier: nt, lastSeen: Date.now(), queuedMsgs: 0 }; addLog(`\u26a1 ${pick.name} \u2192 ${nt.toUpperCase()} (~${pick.reconnectMs}ms)`, "ok"); if (pick.queuedMsgs > 0) addLog(`  \u21b3 Flushed ${pick.queuedMsgs} msgs`, "ok"); }
      }
      const active = next.filter(u => u.tier === "active");
      if (active.length > 0 && Math.random() < 0.22) { const pick = active[Math.floor(Math.random()*active.length)]; const idx = next.findIndex(u => u.id === pick.id); next[idx] = { ...next[idx], tier: "warm", lastSeen: Date.now() - 96000 }; addLog(`\u301c ${pick.name} ACTIVE\u2192WARM`, "info"); }
      const coldQ = next.filter(u => u.tier === "cold");
      if (coldQ.length > 0 && Math.random() < 0.18) { const pick = coldQ[Math.floor(Math.random()*coldQ.length)]; const idx = next.findIndex(u => u.id === pick.id); next[idx] = { ...next[idx], queuedMsgs: next[idx].queuedMsgs + 1 }; addLog(`\ud83d\udcec Queued for ${pick.name} (${next[idx].queuedMsgs})`, "sys"); }
      return next;
    });
  }, [addLog, setUsers]);

  useEffect(() => { if (!running) return; const id = setInterval(runCycle, 2800); return () => clearInterval(id); }, [running, runCycle]);
  useEffect(() => { if (running) addLog("Manager running \u00b7 3s cycle", "sys"); }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const forceConnect = (u) => { const s = calcSlots(users); if (s.total >= MAX_SLOTS) { addLog("\u2717 Slots full", "err"); return; } setUsers(p => p.map(x => x.id === u.id ? { ...x, tier: s.active < MAX_ACTIVE ? "active" : "warm", lastSeen: Date.now(), queuedMsgs: 0 } : x)); addLog(`\u26a1 Force-connected: ${u.name}`, "ok"); };
  const forceEvict = (u) => { setUsers(p => p.map(x => x.id === u.id ? { ...x, tier: "cold", lastSeen: Date.now() - 140000 } : x)); addLog(`\u2b07 Force-evicted: ${u.name}`, "warn"); };
  const flushQueue = (u) => { setUsers(p => p.map(x => x.id === u.id ? { ...x, queuedMsgs: 0 } : x)); addLog(`\ud83d\udced Flushed: ${u.name}`, "info"); };

  const filtered = users.filter(u => (filterTier === "all" || u.tier === filterTier) && (!search || u.name.toLowerCase().includes(search.toLowerCase()) || u.ip.includes(search)));
  const selUser = selected ? users.find(u => u.id === selected) : null;
  const queued = users.filter(u => u.queuedMsgs > 0);

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 340px",display:"flex",flexDirection:"column",gap:10}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
          {[{l:"Roster",v:users.length,c:C.accent},{l:"Active",v:slots.active,c:C.green},{l:"Warm",v:slots.warm,c:C.amber},{l:"Cold",v:slots.cold,c:C.textMuted}].map(s => (
            <div key={s.l} className="card-sm" style={{textAlign:"center"}}>
              <div style={{fontSize:22,fontWeight:800,color:s.c}}>{s.v}</div>
              <div style={{fontSize:9,color:C.textMuted,marginTop:1,letterSpacing:".1em"}}>{s.l.toUpperCase()}</div>
            </div>
          ))}
        </div>
        <div className="card-sm"><SlotMeter slots={slots}/></div>
        <div className="card-sm">
          <div className="section-label">Slot Visualization ({slots.total}/{MAX_SLOTS})</div>
          <div style={{display:"flex",gap:2,height:22,borderRadius:6,overflow:"hidden"}}>
            {Array.from({length:MAX_SLOTS}).map((_, i) => {
              const isA = i < slots.active, isW = i >= slots.active && i < slots.active + slots.warm;
              const col = isA ? C.green : isW ? C.amber : C.border;
              return <div key={i} style={{flex:1,background:col+"28",borderLeft:`2px solid ${col}55`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,fontFamily:"JetBrains Mono,monospace",color:col,fontWeight:700}}>{isA?"A":isW?"W":""}</div>;
            })}
          </div>
        </div>
        <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center"}}>
          <input className="input-field" style={{flex:1,minWidth:110,padding:"6px 10px",fontSize:11}} placeholder="Search name / IP\u2026" value={search} onChange={e => setSearch(e.target.value)}/>
          {["all","active","warm","cold"].map(t => <button key={t} className={`tab-btn ${filterTier===t?"active":""}`} onClick={() => setFilterTier(t)} style={{padding:"5px 10px",fontSize:9}}>{t}</button>)}
          <button className={`btn ${running?"btn-danger":"btn-success"}`} onClick={() => setRunning(r => !r)}>{running?"\u23f8 Pause":"\u25b6 Resume"}</button>
        </div>
        <div style={{maxHeight:340,overflowY:"auto",display:"flex",flexDirection:"column",gap:5}}>
          {filtered.map(u => (
            <div key={u.id} className="user-row"
              style={{background:selected===u.id?C.accent+"0a":C.bg,borderColor:selected===u.id?C.accent+"66":u.tier==="active"?C.green+"44":u.tier==="warm"?C.amber+"33":C.border}}
              onClick={() => setSelected(s => s === u.id ? null : u.id)}>
              <div style={{width:30,height:30,borderRadius:"50%",flexShrink:0,background:u.tier==="active"?C.green+"18":u.tier==="warm"?C.amber+"18":C.border+"33",border:`2px solid ${u.tier==="active"?C.green:u.tier==="warm"?C.amber:C.border}`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:12,color:u.tier==="active"?C.green:u.tier==="warm"?C.amber:C.textMuted}}>{u.name[0]}</div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:"flex",alignItems:"center",gap:5}}>
                  <span style={{fontWeight:600,fontSize:12}}>{u.name}</span>
                  <TierBadge tier={u.tier}/>
                  {u.queuedMsgs > 0 && <span className="badge badge-purple">{u.queuedMsgs}Q</span>}
                </div>
                <div className="mono" style={{fontSize:9,color:C.textMuted}}>{u.ip} \u00b7 {u.device}</div>
              </div>
              {u.tier !== "cold" && <div className="mono" style={{fontSize:9,color:C.textMuted}}>{Math.floor((now-u.lastSeen)/1000)}s</div>}
            </div>
          ))}
          {selUser && (
            <div className="card-sm" style={{animation:"fadeIn .2s",borderColor:C.accent+"44"}}>
              <div style={{fontWeight:700,fontSize:13,marginBottom:8,color:C.accent}}>{selUser.name} \u2014 Detail</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5,marginBottom:10}}>
                {[["Token",selUser.token],["MAC",selUser.mac],["RSSI",`${selUser.rssi} dBm`],["Reconnect",`~${selUser.reconnectMs}ms`],["Queued",`${selUser.queuedMsgs} msgs`],["Data",selUser.dataAllowed?"Allowed":"Blocked"]].map(([k, v]) => (
                  <div key={k} style={{fontSize:10}}><span style={{color:C.textMuted}}>{k}: </span><span className="mono" style={{color:C.textDim}}>{v}</span></div>
                ))}
              </div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {selUser.tier === "cold" && <button className="btn btn-success btn-sm" onClick={() => forceConnect(selUser)}>{"\u26a1"} Connect</button>}
                {selUser.tier !== "cold" && <button className="btn btn-danger btn-sm" onClick={() => forceEvict(selUser)}>{"\u2b07"} Evict</button>}
                {selUser.queuedMsgs > 0 && <button className="btn btn-purple btn-sm" onClick={() => flushQueue(selUser)}>{"\ud83d\udced"} Flush</button>}
                <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>{"\u2715"}</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <div style={{flex:"0 0 250px",display:"flex",flexDirection:"column",gap:10}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div className="section-label" style={{margin:0}}>Manager Log</div>
          <div style={{display:"flex",alignItems:"center",gap:5,fontSize:9,color:C.textMuted}}>
            <span className={`status-dot ${running?"dot-green":"dot-amber"}`}/>{running?"RUNNING":"PAUSED"}
          </div>
        </div>
        <div ref={logRef} style={{background:"#030508",border:`1px solid ${C.border}`,borderRadius:10,padding:10,height:280,overflowY:"auto"}}>
          {logs.length === 0 ? <div style={{color:C.textMuted,fontSize:10,fontFamily:"monospace"}}>Idle\u2026</div>
            : logs.map((l, i) => <div key={i} className={`log-line ${l.type}`}>{l.msg}</div>)}
        </div>
        <div className="card-sm">
          <div className="section-label">Message Queue ({queued.length})</div>
          {queued.length === 0 ? <div style={{fontSize:11,color:C.textMuted}}>None pending</div>
            : queued.slice(0, 5).map(u => (
              <div key={u.id} style={{display:"flex",alignItems:"center",gap:7,marginBottom:5}}>
                <span style={{flex:1,fontWeight:600,fontSize:11}}>{u.name}</span>
                <span className="badge badge-purple">{u.queuedMsgs}</span>
                <button className="btn btn-ghost btn-sm" style={{padding:"2px 6px",fontSize:9}} onClick={() => flushQueue(u)}>flush</button>
              </div>
            ))}
        </div>
        <div className="card-sm">
          <div className="section-label">Scheduler Rules</div>
          {[["Active\u2192Warm","No input 90s"],["Warm\u2192Cold","No input 120s"],["Evict","Slots\u226515: drop LRU warm"],["Cold Wake","Input \u2192 ~300ms reconnect"],["Queue","Auto-flush on reconnect"]].map(([r, d]) => (
            <div key={r} style={{marginBottom:5,fontSize:10}}><span className="mono" style={{color:C.accent}}>{r}</span><span style={{color:C.textMuted}}> \u2014 {d}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
