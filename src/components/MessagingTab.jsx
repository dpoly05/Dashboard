import { useState, useRef, useEffect } from 'react';
import { C } from '../theme';
import { nameColor } from '../data';

export default function MessagingTab({ users, messages, sendHostMessage }) {
  const [input, setInput] = useState("");
  const endRef = useRef(null);
  const connected = users.filter(u => u.tier !== "cold");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = () => {
    if (!input.trim()) return;
    sendHostMessage(input.trim());
    setInput("");
  };

  return (
    <div style={{display:"flex",gap:14,height:500}}>
      {/* Sidebar: connected users */}
      <div style={{width:170,display:"flex",flexDirection:"column",gap:6,flexShrink:0,overflowY:"auto"}}>
        <div className="section-label">Online ({connected.length})</div>
        {connected.length === 0 && (
          <div style={{fontSize:11,color:C.textMuted,padding:"10px 0"}}>No devices connected</div>
        )}
        {connected.map(u => {
          const col = nameColor(u.name);
          return (
            <div key={u.id} style={{display:"flex",alignItems:"center",gap:8,padding:"7px 10px",
              border:`1px solid ${C.border}`,borderRadius:10,background:C.bg}}>
              <div style={{width:26,height:26,borderRadius:"50%",background:col+"18",border:`2px solid ${col}`,
                display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:11,color:col,flexShrink:0}}>
                {u.name[0]}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:600,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{u.name}</div>
                <div className="mono" style={{fontSize:8,color:C.textMuted}}>{u.device}</div>
              </div>
            </div>
          );
        })}
        <div style={{marginTop:"auto",padding:"8px 10px",background:C.bg,borderRadius:10,border:`1px solid ${C.border}`,flexShrink:0}}>
          <div style={{fontSize:8,color:C.textMuted,marginBottom:2}}>TRANSPORT</div>
          <div style={{display:"flex",alignItems:"center",gap:5,fontSize:10,color:C.green}}><span className="status-dot dot-green"/>WS :8765</div>
          <div className="mono" style={{fontSize:8,color:C.textMuted,marginTop:1}}>No internet required</div>
        </div>
      </div>

      {/* Chat area */}
      <div style={{flex:1,display:"flex",flexDirection:"column",background:C.card,border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden"}}>
        <div style={{padding:"9px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",gap:9}}>
          <div style={{fontWeight:700,fontSize:14}}>MuseOn Chat</div>
          <span className="badge badge-green" style={{marginLeft:"auto"}}>{connected.length} online</span>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"12px 14px",display:"flex",flexDirection:"column",gap:8}}>
          <div className="msg-bubble msg-system">All devices on this network share this chat</div>
          {messages.map(m => {
            if (m.sender === "__system__") return <div key={m.id} className="msg-bubble msg-system">{m.text}</div>;
            const isHost = m.sender === "Host";
            const col = nameColor(m.sender);
            return (
              <div key={m.id} style={{display:"flex",flexDirection:"column",alignItems:isHost?"flex-end":"flex-start",gap:2}}>
                {!isHost && (
                  <div style={{fontSize:10,fontWeight:700,color:col,marginLeft:4}}>{m.sender}</div>
                )}
                <div className={`msg-bubble ${isHost?"msg-out":"msg-in"}`}>{m.text}</div>
                <div className="mono" style={{fontSize:9,color:C.textMuted,marginLeft:isHost?0:4}}>{m.time}</div>
              </div>
            );
          })}
          {messages.length === 0 && (
            <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,color:C.textMuted}}>
              <div style={{fontSize:28}}>{"\ud83d\udcac"}</div>
              <div style={{fontSize:13,fontWeight:600}}>No messages yet</div>
              <div style={{fontSize:11}}>Messages from all connected devices appear here</div>
            </div>
          )}
          <div ref={endRef}/>
        </div>
        <div style={{padding:"9px 12px",borderTop:`1px solid ${C.border}`,display:"flex",gap:7}}>
          <input className="input-field" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder="Message as Host\u2026" style={{flex:1}} autoFocus/>
          <button className="btn btn-primary" onClick={send} disabled={!input.trim()}>Send</button>
        </div>
      </div>
    </div>
  );
}
