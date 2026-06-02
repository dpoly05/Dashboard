import { C } from '../theme';
import { MAX_SLOTS } from '../data';

export const StatusPill = ({ connected }) => (
  <span style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:10,
    background:connected?`${C.green}15`:`${C.red}15`,border:`1px solid ${connected?C.green:C.red}44`,
    borderRadius:20,padding:"2px 9px",fontFamily:"JetBrains Mono,monospace"}}>
    <span className={`status-dot ${connected?"dot-green":"dot-red"}`}/>
    {connected?"ONLINE":"OFFLINE"}
  </span>
);

export const TierBadge = ({ tier }) => {
  const m = {active:["badge-green","ACTIVE"],warm:["badge-amber","WARM"],cold:["badge-gray","COLD"]};
  const [c, l] = m[tier] || ["badge-gray","?"];
  return <span className={`badge ${c}`}>{l}</span>;
};

export const SlotMeter = ({ slots }) => {
  const pct = (slots.total / MAX_SLOTS) * 100;
  const col = pct > 86 ? C.red : pct > 65 ? C.amber : C.green;
  return (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
        <span style={{fontSize:11,color:C.textMuted}}>Wi-Fi Slots</span>
        <span className="mono" style={{fontSize:11,color:col,fontWeight:700}}>{slots.total}/{MAX_SLOTS}</span>
      </div>
      <div className="progress-bar">
        <div className="progress-fill" style={{width:`${pct}%`,background:`linear-gradient(90deg,${C.accent},${col})`}}/>
      </div>
      <div style={{display:"flex",gap:12,marginTop:5,fontSize:9,fontFamily:"JetBrains Mono,monospace"}}>
        <span style={{color:C.green}}>● {slots.active} active</span>
        <span style={{color:C.amber}}>● {slots.warm} warm</span>
        <span style={{color:C.textMuted}}>● {slots.cold} cold</span>
      </div>
    </div>
  );
};
