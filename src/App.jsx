import { useState, useEffect, useRef, useCallback } from 'react';
import { C, css } from './theme';
import { BOOT_STEPS, MAX_SLOTS, MAX_ACTIVE, calcSlots, apiBase, setApiBase, PI_CANDIDATES, piHosted, RAILWAY_BASE } from './data';

const PUSH_SECRET = 'pimesh-push-2025';
import SetupTab from './components/SetupTab';
import MusicVoteTab from './components/MusicVoteTab';
import ConnManagerTab from './components/ConnManagerTab';
import DevicesTab from './components/DevicesTab';
import NetworkTab from './components/NetworkTab';
import MessagingTab from './components/MessagingTab';
import ArchTab from './components/ArchTab';

// ─── App Shell ────────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab] = useState("setup");
  const [users, setUsers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);

  // Boot state (lifted so it persists across tab switches)
  const [bootSteps, setBootSteps] = useState(BOOT_STEPS.map(s => ({ ...s, state: "idle" })));
  const [bootRunning, setBootRunning] = useState(false);
  const [bootLogs, setBootLogs] = useState([]);
  const [bootPhase, setBootPhase] = useState(0);
  const msgSinceRef = useRef(0);

  // ── Pi connectivity ───────────────────────────────────────────────────────
  const [piStatus, setPiStatus] = useState("searching");
  const [piUrl, setPiUrl] = useState("");

  useEffect(() => {
    if (piHosted()) {
      // Served directly from Pi — same-origin always works
      setPiStatus("connected");
      setPiUrl(window.location.origin);
      return;
    }

    // Online (musei.one): check Railway relay for Pi state every 8s
    const checkRailway = async () => {
      try {
        const r = await fetch(`${RAILWAY_BASE}/api/wifi/status`);
        const d = await r.json();
        if (d && !d.error) {
          setPiStatus("connected");
          setPiUrl("musei.one → Pi");
        } else {
          setPiStatus("offline");
          setPiUrl("");
        }
      } catch {
        setPiStatus("offline");
        setPiUrl("");
      }
    };

    // Also try local Pi candidates in parallel (user may be on same LAN as Pi)
    const discoverLocal = async () => {
      const results = await Promise.allSettled(
        PI_CANDIDATES.map(async (base) => {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 2500);
          try {
            const r = await fetch(`${base}/api/chat/users`, { signal: ctrl.signal, cache: "no-store" });
            clearTimeout(t);
            if (r.ok) return base;
            throw new Error("not ok");
          } catch (e) { clearTimeout(t); throw e; }
        })
      );
      const found = results.find(r => r.status === "fulfilled");
      if (found) { setApiBase(found.value); setPiUrl(found.value); setPiStatus("connected"); }
    };

    checkRailway();
    discoverLocal();
    const id = setInterval(checkRailway, 8000);
    return () => clearInterval(id);
  }, []);

  // Poll chat_api.py for users, messages, and survey entries
  useEffect(() => {
    let active = true;
    const chatBase = piHosted() ? apiBase : RAILWAY_BASE;
    const poll = async () => {
      try {
        const [usersRes, msgsRes] = await Promise.all([
          fetch(`${chatBase}/api/chat/users`),
          fetch(`${chatBase}/api/chat/messages?since=${msgSinceRef.current}`),
        ]);
        if (!active) return;
        const ud = await usersRes.json();
        const md = await msgsRes.json();

        // Sync users from server
        if (ud.users) {
          setUsers(prev => {
            const now = Date.now();
            const COLD_MS = 60_000; // no activity for 60s → cold
            const serverMap = Object.fromEntries(ud.users.map(u => [u.name, u]));
            const slots = calcSlots(prev);

            // Update lastSeen + tier for users already in local state
            const updated = prev.map(u => {
              const s = serverMap[u.name];
              if (!s) return u;
              const lastSeen = s.lastSeen || u.lastSeen;
              const inactive = now - lastSeen > COLD_MS;
              let tier = u.tier;
              if (inactive && tier !== "cold") tier = "cold";
              else if (!inactive && tier === "cold") tier = slots.active < MAX_ACTIVE ? "active" : "warm";
              return { ...u, lastSeen, ip: s.ip || u.ip, device: s.device || u.device, tier };
            });

            // Add brand-new users (default dataAllowed:true so WiFi is shared on connect)
            const existing = new Set(updated.map(u => u.name));
            const added = ud.users
              .filter(u => !existing.has(u.name))
              .map(u => ({
                id: `u${u.checkedIn}`, name: u.name, device: u.device || "Unknown",
                ip: u.ip || "\u2014", mac: "\u2014",
                tier: slots.active < MAX_ACTIVE ? "active" : "warm",
                checkedIn: u.checkedIn, lastSeen: u.lastSeen || now, queuedMsgs: 0,
                dataAllowed: true, rxMb: 0, txMb: 0,
                token: Math.random().toString(36).slice(2, 10).toUpperCase(),
                bleVisible: false, rssi: -65, reconnectMs: 200,
              }));

            return added.length > 0 ? [...updated, ...added] : updated;
          });
        }

        // Sync messages
        if (md.messages && md.messages.length > 0) {
          const newMsgs = md.messages;
          msgSinceRef.current = Math.max(...newMsgs.map(m => m.ts));
          for (const m of newMsgs) {
            if (m.sender !== "Host" && m.sender !== "__survey__") {
              setChatMessages(prev => {
                if (prev.find(p => p.id === m.id)) return prev;
                return [...prev, m];
              });
            }
          }
        }
      } catch {}
    };
    poll();
    const id = setInterval(poll, 2000);
    return () => { active = false; clearInterval(id); };
  }, []);

  // Send message as Host via HTTP
  const sendHostMessage = useCallback(async (text) => {
    try {
      const isOnline = !piHosted();
      const url = isOnline ? `${RAILWAY_BASE}/api/chat/send` : `${apiBase}/api/chat/send`;
      const headers = isOnline
        ? { "Content-Type": "application/json" }
        : { "Content-Type": "application/json" };
      const r = await fetch(url, {
        method: "POST", headers,
        body: JSON.stringify({ sender: "Host", text })
      });
      const d = await r.json();
      if (d.ok && d.msg) setChatMessages(prev => [...prev, d.msg]);
    } catch {}
  }, []);

  const slots = calcSlots(users);
  const online = users.filter(u => u.tier !== "cold");
  const tabs = [
    { id: "setup",    label: "\u26a1 Boot" },
    { id: "connmgr",  label: "\ud83d\udd00 Conn Mgr" },
    { id: "messages",  label: "\ud83d\udcac Messages", highlight: true },
    { id: "devices",   label: "\ud83d\udce1 Devices" },
    { id: "network",   label: "\ud83c\udf10 Network" },
    { id: "music",     label: "\ud83c\udfb5 Music Vote" },
    { id: "arch",      label: "\ud83d\uddfa Architecture" },
  ];

  return (
    <>
      <style>{css}</style>
      <div style={{maxWidth:980,margin:"0 auto",padding:"16px 13px"}}>
        <div style={{marginBottom:18}}>
          {/* Header */}
          <div style={{display:"flex",alignItems:"flex-start",gap:14,flexWrap:"wrap",marginBottom:10}}>
            <div>
              <div style={{fontSize:22,fontWeight:800,letterSpacing:"-.02em",lineHeight:1}}>
                <span style={{color:C.accent}}>Muse</span>On
                <span style={{color:C.textMuted,fontWeight:400,fontSize:14,marginLeft:8}}>Network Hub</span>
              </div>
              <div className="mono" style={{fontSize:9,color:C.textMuted,marginTop:3}}>
                90-user roster {"\u00b7"} 15-slot manager {"\u00b7"} survey SPA {"\u00b7"} Railway OAuth {"\u00b7"} music voting
              </div>
            </div>
            <div style={{marginLeft:"auto",display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              <div style={{display:"flex",gap:5,alignItems:"center",fontSize:10,background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"5px 10px"}}>
                <span style={{color:C.textMuted}}>Slots</span>
                <span className="mono" style={{color:slots.total>=13?C.red:slots.total>=10?C.amber:C.green,fontWeight:700}}>{slots.total}/{MAX_SLOTS}</span>
              </div>
              <div style={{display:"flex",gap:5,alignItems:"center",fontSize:10,background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"5px 10px"}}>
                <span style={{color:C.textMuted}}>Roster</span>
                <span className="mono" style={{color:C.accent,fontWeight:700}}>{users.length}</span>
              </div>
              <div style={{display:"flex",gap:5,alignItems:"center",fontSize:10,
                background:C.card,border:`1px solid ${piStatus==="connected"?C.green+"44":piStatus==="searching"?C.amber+"44":C.red+"44"}`,
                borderRadius:8,padding:"5px 10px"}}>
                <span style={{width:6,height:6,borderRadius:"50%",flexShrink:0,
                  background:piStatus==="connected"?C.green:piStatus==="searching"?C.amber:C.red,
                  animation:piStatus==="searching"?"pulse 1s ease-in-out infinite":"none"}}/>
                <span className="mono" style={{color:piStatus==="connected"?C.green:piStatus==="searching"?C.amber:C.red,fontWeight:700}}>
                  {piStatus==="connected"
                    ? (piUrl ? piUrl.replace("http://","") : "pi · connected")
                    : piStatus==="searching" ? "searching…" : "pi · offline"}
                </span>
              </div>
            </div>
          </div>

          {/* Ticker */}
          <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"4px 10px",marginBottom:10,overflow:"hidden"}}>
            <div className="ticker-wrap">
              <div className="ticker-inner">
                {[...online.splice(0, 24), ...online.slice(0, 24)].map((u, i) => (
                  <span key={i} style={{marginRight:20,fontSize:9,fontFamily:"JetBrains Mono,monospace",color:u.tier==="active"?C.green:u.tier==="warm"?C.amber:C.textMuted}}>
                    {"\u25cf"} {u.name} [{u.tier.toUpperCase()}]
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Tab bar */}
          <div style={{display:"flex",gap:2,borderBottom:`1px solid ${C.border}`,paddingBottom:2,flexWrap:"wrap"}}>
            {tabs.map(t => (
              <button key={t.id} className={`tab-btn ${tab===t.id?"active":""}`}
                style={t.highlight && tab !== t.id ? { color: C.pink } : {}}
                onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </div>
        </div>

        {/* Tab content — all tabs stay mounted; inactive ones are hidden so state persists */}
        <div style={{animation:"slideIn .2s ease"}}>
          <div style={{display:tab==="setup"    ?"":"none"}}><SetupTab steps={bootSteps} setSteps={setBootSteps} running={bootRunning} setRunning={setBootRunning} logs={bootLogs} setLogs={setBootLogs} phase={bootPhase} setPhase={setBootPhase}/></div>
          <div style={{display:tab==="music"    ?"":"none"}}><MusicVoteTab/></div>
          <div style={{display:tab==="connmgr"  ?"":"none"}}><ConnManagerTab users={users} setUsers={setUsers}/></div>
          <div style={{display:tab==="devices"  ?"":"none"}}><DevicesTab users={users} setUsers={setUsers}/></div>
          <div style={{display:tab==="network"  ?"":"none"}}><NetworkTab/></div>
          <div style={{display:tab==="messages" ?"":"none"}}><MessagingTab users={users} messages={chatMessages} sendHostMessage={sendHostMessage}/></div>
          <div style={{display:tab==="arch"     ?"":"none"}}><ArchTab/></div>
        </div>
      </div>
    </>
  );
}
