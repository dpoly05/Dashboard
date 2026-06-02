import { useState, useRef, useEffect, useCallback } from 'react';
import { C } from '../theme';
import { apiBase, piHosted, RAILWAY_BASE } from '../data';

const PUSH_SECRET = 'pimesh-push-2025';

export default function NetworkTab() {
  const online = !piHosted();
  const [networks, setNetworks] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [selectedSsid, setSelectedSsid] = useState(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [logs, setLogs] = useState([]);
  const logRef = useRef(null);

  const addLog = (msg, type = "info") => {
    const ts = new Date().toLocaleTimeString("en", { hour12: false });
    setLogs(l => [...l.slice(-60), { msg: `[${ts}] ${msg}`, type }]);
    setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 40);
  };

  // Route GET requests: online → Railway (Pi-pushed cache), local → Pi direct
  const wifiGet = useCallback(async (path) => {
    const url = online ? `${RAILWAY_BASE}/${path}` : `${apiBase}/${path}`;
    return fetch(url);
  }, [online]);

  // Route POST/write commands: online → Railway relay (Pi polls every 8s), local → Pi direct
  const wifiPost = useCallback(async (path, body) => {
    if (online) {
      return fetch(`${RAILWAY_BASE}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Push-Secret": PUSH_SECRET },
        body: JSON.stringify(body),
      });
    }
    return fetch(`${apiBase}/${path}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }, [online]);

  const fetchStatus = useCallback(async () => {
    try {
      const r = await wifiGet("api/wifi/status");
      const d = await r.json();
      setStatus(d);
    } catch (e) { setStatus(null); addLog(`Status fetch failed: ${e.message}`, "err"); }
  }, [wifiGet]);

  useEffect(() => { fetchStatus(); const id = setInterval(fetchStatus, 8000); return () => clearInterval(id); }, [fetchStatus]);

  const scan = async () => {
    setScanning(true); setError("");
    addLog(online ? "Fetching Pi scan cache from Railway…" : "Scanning for networks…", "sys");
    try {
      const r = await wifiGet("api/wifi/scan");
      const d = await r.json();
      const nets = d.networks || [];
      if (nets.length > 0) setNetworks(nets);
      if (!d.scanning || online) {
        addLog(`Found ${nets.length} network${nets.length !== 1 ? "s" : ""}${online ? " (Pi cache)" : ""}`, "ok");
        setScanning(false);
        return;
      }
      addLog(`Scanning… ${nets.length} cached so far`, "sys");
    } catch (e) {
      setError(`Scan failed: ${e.message}`);
      addLog(`Scan failed: ${e.message}`, "err");
      setScanning(false);
      return;
    }

    // Local only: keep polling until scan finishes
    let attempts = 0;
    const poll = async () => {
      attempts++;
      try {
        const r = await wifiGet("api/wifi/scan");
        const d = await r.json();
        const nets = d.networks || [];
        if (nets.length > 0) setNetworks(nets);
        if (d.scanning && attempts < 10) {
          addLog(`Still scanning… ${nets.length} found so far`, "sys");
          setTimeout(poll, 4000);
          return;
        }
        addLog(`Scan complete — ${nets.length} network${nets.length !== 1 ? "s" : ""} found`, "ok");
      } catch (e) { addLog(`Poll error: ${e.message}`, "err"); }
      setScanning(false);
    };
    setTimeout(poll, 4000);
  };

  const connect = async () => {
    if (!selectedSsid) return;
    setConnecting(true); setError(""); setSuccess("");
    addLog(`${online ? "Queuing connect to" : "Connecting to"} ${selectedSsid}…`, "sys");
    try {
      const r = await wifiPost("api/wifi/connect", { ssid: selectedSsid, password });
      const d = await r.json();
      if (d.ok || d.queued) {
        const msg = d.queued
          ? `Command queued — Pi will connect to ${selectedSsid} within ~10s`
          : `Connected to ${selectedSsid} · autoconnect saved`;
        setSuccess(msg);
        addLog(msg, "ok");
        setSelectedSsid(null); setPassword("");
        if (!online) setTimeout(fetchStatus, 3000);
      } else {
        setError(d.error || "Connection failed");
        addLog(`Failed: ${d.error || "unknown"}`, "err");
      }
    } catch (e) { setError(`Connection failed: ${e.message}`); addLog(`Error: ${e.message}`, "err"); }
    setConnecting(false);
  };

  const disconnect = async () => {
    addLog(online ? "Queuing disconnect…" : "Disconnecting…", "sys");
    try {
      const r = await wifiPost("api/wifi/disconnect", {});
      const d = await r.json();
      if (d.ok || d.queued) {
        const msg = d.queued ? "Disconnect queued — Pi will disconnect within ~10s" : "Disconnected";
        addLog(msg, "ok"); setSuccess(msg);
        if (!online) setTimeout(fetchStatus, 2000);
      } else addLog(`Failed: ${d.error}`, "err");
    } catch (e) { addLog(`Error: ${e.message}`, "err"); }
  };

  const forget = async (ssid) => {
    addLog(`${online ? "Queuing forget" : "Forgetting"} ${ssid}…`, "sys");
    try {
      const r = await wifiPost("api/wifi/forget", { ssid });
      const d = await r.json();
      if (d.ok || d.queued) addLog(d.queued ? `Forget queued for ${ssid}` : `Forgot ${ssid}`, "ok");
      else addLog(`Failed: ${d.error}`, "err");
    } catch (e) { addLog(`Error: ${e.message}`, "err"); }
  };

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 340px",display:"flex",flexDirection:"column",gap:10}}>
        {/* Online relay banner */}
        {online && (
          <div style={{padding:"8px 12px",borderRadius:8,fontSize:11,
            background:C.amber+"12",border:`1px solid ${C.amber}33`,color:C.amber}}>
            Online mode — status reflects Pi-pushed cache. Connect/disconnect commands relay to Pi within ~10s.
          </div>
        )}
        {/* Current connection status */}
        <div className="card">
          <div className="section-label" style={{marginBottom:10}}>Current Connection</div>
          {status ? (
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <span className={`status-dot ${status.connected?"dot-green":"dot-red"}`}/>
                <div>
                  <div style={{fontWeight:700,fontSize:14}}>{status.connected ? status.ssid : "Disconnected"}</div>
                  {status.connected && <div className="mono" style={{fontSize:10,color:C.textMuted}}>
                    {status.ip} \u00b7 Signal: {status.signal}%
                  </div>}
                </div>
                {status.connected && (
                  <button className="btn btn-danger btn-sm" style={{marginLeft:"auto"}} onClick={disconnect}>
                    Disconnect
                  </button>
                )}
              </div>
              {status.connected && (
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginTop:4}}>
                  {[{l:"Interface",v:status.device||"wlan0"},{l:"Security",v:status.security||"WPA2"},{l:"Frequency",v:status.freq||"\u2014"}].map(s => (
                    <div key={s.l} className="card-sm" style={{textAlign:"center"}}>
                      <div className="mono" style={{fontSize:12,fontWeight:700,color:C.accent}}>{s.v}</div>
                      <div style={{fontSize:8,color:C.textMuted,marginTop:2}}>{s.l.toUpperCase()}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{fontSize:12,color:C.textMuted}}>Fetching status\u2026</div>
          )}
        </div>

        {/* Scan + network list */}
        <div className="card">
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
            <div className="section-label" style={{margin:0,flex:1}}>Available Networks</div>
            <button className="btn btn-primary btn-sm" onClick={scan} disabled={scanning}>
              {scanning ? "Scanning\u2026" : "Scan"}
            </button>
          </div>

          {error && <div style={{fontSize:11,color:C.red,marginBottom:8,padding:"6px 10px",background:C.red+"12",border:`1px solid ${C.red}33`,borderRadius:8}}>{error}</div>}
          {success && <div style={{fontSize:11,color:C.green,marginBottom:8,padding:"6px 10px",background:C.green+"12",border:`1px solid ${C.green}33`,borderRadius:8}}>{success}</div>}

          <div style={{display:"flex",flexDirection:"column",gap:5,maxHeight:320,overflowY:"auto"}}>
            {networks.length === 0 && !scanning && (
              <div style={{textAlign:"center",color:C.textMuted,fontSize:12,padding:20}}>
                Press Scan to find Wi-Fi networks
              </div>
            )}
            {networks.map((n, i) => {
              const isCurrent = status?.connected && status?.ssid === n.ssid;
              const isSelected = selectedSsid === n.ssid;
              const sigCol = n.signal > 65 ? C.green : n.signal > 35 ? C.amber : C.red;
              return (
                <div key={`${n.ssid}-${i}`}>
                  <div onClick={() => { if (!isCurrent) { setSelectedSsid(isSelected ? null : n.ssid); setPassword(""); setError(""); } }}
                    style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",
                      border:`1px solid ${isCurrent?C.green+"44":isSelected?C.accent+"66":C.border}`,
                      borderRadius:isSelected?`10px 10px ${password||n.security==="Open"?"0 0":"10px 10px"}`:"10px",
                      background:isCurrent?C.green+"08":isSelected?C.accent+"08":C.bg,
                      cursor:isCurrent?"default":"pointer",transition:"all .15s"}}>
                    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2,minWidth:28}}>
                      <div className="mono" style={{fontSize:11,fontWeight:700,color:sigCol}}>{n.signal}%</div>
                      <div style={{display:"flex",gap:1}}>
                        {[25,50,75,100].map(t => <div key={t} style={{width:3,height:t<=n.signal?8:4,background:t<=n.signal?sigCol:C.border,borderRadius:1}}/>)}
                      </div>
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontWeight:600,fontSize:12,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{n.ssid}</div>
                      <div className="mono" style={{fontSize:9,color:C.textMuted}}>{n.security}</div>
                    </div>
                    {isCurrent && <span className="badge badge-green">CONNECTED</span>}
                  </div>
                  {isSelected && !isCurrent && (
                    <div style={{padding:"10px 12px",borderLeft:`1px solid ${C.accent}66`,borderRight:`1px solid ${C.accent}66`,
                      borderBottom:`1px solid ${C.accent}66`,borderRadius:"0 0 10px 10px",
                      background:C.card,display:"flex",gap:8,alignItems:"center"}}>
                      {n.security !== "Open" && (
                        <input className="input-field" type="password" placeholder="Password" value={password}
                          onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === "Enter" && connect()}
                          style={{flex:1,padding:"7px 10px",fontSize:12}} autoFocus/>
                      )}
                      <button className="btn btn-primary btn-sm" onClick={connect} disabled={connecting || (!password && n.security !== "Open")}>
                        {connecting ? "Connecting\u2026" : "Connect"}
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => forget(n.ssid)} title="Forget saved network">
                        Forget
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Log panel */}
      <div style={{flex:"0 0 260px",display:"flex",flexDirection:"column",gap:10}}>
        <div className="section-label">Network Log</div>
        <div ref={logRef} style={{background:"#030508",border:`1px solid ${C.border}`,borderRadius:10,padding:10,height:380,overflowY:"auto"}}>
          {logs.length === 0 ? <div style={{color:C.textMuted,fontSize:10,fontFamily:"monospace"}}>Ready</div>
            : logs.map((l, i) => <div key={i} className={`log-line ${l.type}`}>{l.msg}</div>)}
        </div>
        <div className="card-sm">
          <div className="section-label">Quick Info</div>
          {[["API","network_api.py :5002"],["Control","nmcli via NetworkManager"],["Auto-reconnect","Saved connections persist"],["Captive portal","Updates on network switch"]].map(([k, v]) => (
            <div key={k} style={{marginBottom:5,fontSize:10}}>
              <span className="mono" style={{color:C.accent}}>{k}</span>
              <span style={{color:C.textMuted}}> \u2014 {v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
