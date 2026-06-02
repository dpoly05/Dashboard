import { useState } from 'react';
import { C } from '../theme';
import { calcSlots } from '../data';
import { TierBadge, SlotMeter } from './SharedUI';

export default function DevicesTab({ users, setUsers }) {
  const [filter, setFilter] = useState("all");
  const slots = calcSlots(users);
  const toggle = (id) => setUsers(p => p.map(u => u.id === id ? { ...u, dataAllowed: !u.dataAllowed } : u));
  const online = users.filter(u => u.tier !== "cold");
  const shown = filter === "all" ? online : filter === "data" ? online.filter(u => u.dataAllowed) : online.filter(u => !u.dataAllowed);

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 360px"}}>
        <div style={{display:"flex",gap:8,marginBottom:12,alignItems:"center",flexWrap:"wrap"}}>
          <div style={{fontWeight:800,fontSize:15,flex:1}}>Online Devices ({online.length})</div>
          {["all","data","blocked"].map(f => <button key={f} className={`tab-btn ${filter===f?"active":""}`} onClick={() => setFilter(f)} style={{padding:"5px 10px",fontSize:9}}>{f}</button>)}
        </div>
        <div style={{marginBottom:10}}><SlotMeter slots={slots}/></div>
        <div style={{display:"flex",flexDirection:"column",gap:7,maxHeight:450,overflowY:"auto"}}>
          {shown.map(u => (
            <div key={u.id} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",border:`1px solid ${u.tier==="active"?C.green+"33":u.tier==="warm"?C.amber+"22":C.border}`,borderRadius:10,background:C.bg}}>
              <span className={`status-dot ${u.tier==="active"?"dot-green":u.tier==="warm"?"dot-amber":"dot-gray"}`}/>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:2}}>
                  <span style={{fontWeight:600,fontSize:12}}>{u.name}</span>
                  <TierBadge tier={u.tier}/>
                  {u.dataAllowed && <span className="badge badge-blue">DATA</span>}
                </div>
                <div className="mono" style={{fontSize:9,color:C.textMuted}}>{u.ip} · ↓{u.rxMb}MB ↑{u.txMb}MB</div>
              </div>
              <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:3}}>
                <div style={{fontSize:9,color:C.textMuted}}>CELL DATA</div>
                <button className={`toggle ${u.dataAllowed?"on":"off"}`} onClick={() => toggle(u.id)}/>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{flex:"0 0 190px",display:"flex",flexDirection:"column",gap:9}}>
        {[{l:"Checked In",v:users.length,c:C.accent},{l:"Online",v:online.length,c:C.green},{l:"Data Enabled",v:online.filter(u=>u.dataAllowed).length,c:C.accent},{l:"Total RX",v:`${users.reduce((a,u)=>a+u.rxMb,0)} MB`,c:C.textDim},{l:"Total TX",v:`${users.reduce((a,u)=>a+u.txMb,0)} MB`,c:C.textDim}].map(s => (
          <div key={s.l} className="card-sm" style={{textAlign:"center"}}>
            <div style={{fontSize:19,fontWeight:800,color:s.c}}>{s.v}</div>
            <div style={{fontSize:9,color:C.textMuted,marginTop:2,letterSpacing:".1em"}}>{s.l.toUpperCase()}</div>
          </div>
        ))}
        <div className="card-sm">
          <div className="section-label">Uplink</div>
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}><span className="status-dot dot-green"/><span style={{fontSize:12,fontWeight:600}}>Cellular Active</span></div>
          <div className="mono" style={{fontSize:9,color:C.textMuted}}>usb0 · LTE ▂▄▆█</div>
        </div>
      </div>
    </div>
  );
}
