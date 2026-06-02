import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { C } from '../theme';
import { BOOT_STEPS, PI_AP_SSID, PI_AP_PASS, PI_AP_IP } from '../data';

export default function SetupTab({ steps, setSteps, running, setRunning, logs, setLogs, phase, setPhase }) {
  const logRef = useRef(null);

  const addLog = (msg, type = "info") => {
    const ts = new Date().toLocaleTimeString("en", { hour12: false });
    setLogs(l => [...l, { msg: `[${ts}] ${msg}`, type }]);
    setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 40);
  };

  const runSetup = async () => {
    setRunning(true); setPhase(1); setLogs([]);
    addLog("MuseOn Network Hub v3 init\u2026", "info");
    addLog("Survey :8080 \u00b7 WS :8765 \u00b7 Railway OAuth", "sys");
    await new Promise(r => setTimeout(r, 300));
    for (let i = 0; i < steps.length; i++) {
      setSteps(s => s.map((x, j) => j === i ? { ...x, state: "running" } : x));
      addLog(`\u25b6  ${steps[i].label}`, "info");
      addLog(`   $ ${steps[i].cmd}`, "");
      await new Promise(r => setTimeout(r, 600 + Math.random() * 800));
      setSteps(s => s.map((x, j) => j === i ? { ...x, state: "done" } : x));
      addLog(`\u2713  ${steps[i].label}`, "ok");
    }
    addLog("\u2501\u2501\u2501 All systems nominal \u2501\u2501\u2501", "ok");
    addLog(`Survey :8080 \u00b7 WS :8765`, "sys");
    setPhase(2); setRunning(false);
  };

  const reset = () => {
    setSteps(BOOT_STEPS.map(s => ({ ...s, state: "idle" })));
    setLogs([]);
    setPhase(0);
  };

  const done = steps.filter(s => s.state === "done").length;

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 300px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <div>
            <div style={{fontSize:16,fontWeight:800}}>Network Boot Sequence</div>
            <div style={{fontSize:11,color:C.textMuted}}>{done}/{steps.length} steps</div>
          </div>
          <div style={{display:"flex",gap:8}}>
            {phase > 0 && <button className="btn btn-ghost" onClick={reset}>Reset</button>}
            <button className="btn btn-primary" onClick={runSetup} disabled={running || phase === 2}>
              {running ? "\u23f3 Booting\u2026" : phase === 2 ? "\u2713 Live" : "\u25b6 Boot MuseOn"}
            </button>
          </div>
        </div>
        {phase > 0 && <div style={{marginBottom:10}}><div className="progress-bar"><div className="progress-fill" style={{width:`${(done/steps.length)*100}%`}}/></div></div>}
        <div style={{display:"flex",flexDirection:"column",gap:7}}>
          {steps.map((s, i) => {
            const sc = {idle:C.textMuted,running:C.amber,done:C.green,error:C.red}[s.state];
            const ic = {idle:"\u25cb",running:"\u25ce",done:"\u25cf",error:"\u2717"}[s.state];
            return (
              <div key={s.id} className="card" style={{padding:"10px 13px",borderColor:s.state==="running"?C.amber+"66":s.state==="done"?C.green+"28":C.border,transition:"border-color .3s"}}>
                <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
                  <span style={{color:sc,fontSize:13,marginTop:1,fontFamily:"monospace",animation:s.state==="running"?"pulse 1s infinite":"none"}}>{ic}</span>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:600,fontSize:13,color:sc}}>{s.label}</div>
                    <div style={{fontSize:10,color:C.textMuted,marginTop:1}}>{s.detail}</div>
                    <div className="mono" style={{fontSize:9,color:C.textMuted,marginTop:3,background:C.bg,padding:"1px 5px",borderRadius:4,display:"inline-block"}}>$ {s.cmd.split(" ").slice(0,5).join(" ")}\u2026</div>
                  </div>
                  <span style={{fontSize:9,color:C.textMuted,fontFamily:"monospace"}}>#{i+1}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div style={{flex:"1 1 240px",display:"flex",flexDirection:"column",gap:12}}>
        <div>
          <div className="section-label">System Log</div>
          <div ref={logRef} style={{background:"#030508",border:`1px solid ${C.border}`,borderRadius:10,padding:11,height:380,overflowY:"auto"}}>
            {logs.length === 0
              ? <div style={{color:C.textMuted,fontSize:10,fontFamily:"monospace"}}><span style={{animation:"blink 1s infinite",display:"inline-block"}}>{"\u2588"}</span> Awaiting boot\u2026</div>
              : logs.map((l, i) => <div key={i} className={`log-line ${l.type}`}>{l.msg}</div>)}
          </div>
        </div>
        <div className="card-sm">
          <div className="section-label">Network Config</div>
          {[["Pi AP IP",PI_AP_IP],["SSID",PI_AP_SSID],["DHCP Range",".4.2\u2013.200"],
            ["Max Slots","15 concurrent"],["Roster","90 users"],
            ["Survey HTTP",":8080"],["WS Relay",":8765"],
            ["Railway OAuth","musei.one"]
          ].map(([k, v]) => (
            <div key={k} style={{display:"flex",justifyContent:"space-between",marginBottom:4,fontSize:11}}>
              <span style={{color:C.textMuted}}>{k}</span>
              <span className="mono" style={{color:C.accent,fontSize:10}}>{v}</span>
            </div>
          ))}
        </div>
        <WifiQRCard />
      </div>
    </div>
  );
}

// ─── WiFi QR card ─────────────────────────────────────────────────────────────
// Two-step join flow: scan WiFi QR → connect to hotspot, then scan URL QR →
// opens http://192.168.4.1 as a regular Safari tab (no captive portal).
function WifiQRCard() {
  const QRBox = ({ value, fgColor, label, sub }) => (
    <div style={{textAlign:'center',flex:1}}>
      <div style={{fontSize:9,fontWeight:700,color:C.textMuted,letterSpacing:'.12em',marginBottom:8}}>{label}</div>
      <div style={{display:'inline-block',borderRadius:10,overflow:'hidden',
        border:`1px solid ${C.border}`,background:'#0a0f1a',padding:6}}>
        <QRCodeSVG value={value} size={130} fgColor={fgColor} bgColor="#0a0f1a" level="M"/>
      </div>
      <div style={{fontSize:10,color:C.textMuted,marginTop:6,lineHeight:1.4}}>{sub}</div>
    </div>
  );

  return (
    <div className="card-sm" style={{padding:'14px 12px'}}>
      <div className="section-label" style={{marginBottom:12}}>GUEST JOIN</div>
      <div style={{display:'flex',gap:14}}>
        <QRBox
          value={`WIFI:T:WPA;S:${PI_AP_SSID};P:${PI_AP_PASS};;`}
          fgColor="#e2e8f0"
          label="① JOIN WIFI"
          sub={<><b style={{color:C.text}}>{PI_AP_SSID}</b><br/>Scan to connect</>}
        />
        <QRBox
          value={PI_AP_IP}
          fgColor="#00d4ff"
          label="② OPEN IN SAFARI"
          sub={<><span style={{color:C.accent,fontFamily:'monospace',fontSize:9}}>{PI_AP_IP}</span><br/>Scan after joining</>}
        />
      </div>
    </div>
  );
}
