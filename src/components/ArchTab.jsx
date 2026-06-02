import { C } from '../theme';

export default function ArchTab() {
  const stack = [
    {name:"hostapd",desc:"Wi-Fi AP daemon",role:"Broadcasts MuseOn-42, WPA2-PSK",color:C.accent},
    {name:"dnsmasq",desc:"DHCP + DNS",role:"IPs .42.2\u2013.200, .local.pi resolution",color:C.accent},
    {name:"iptables",desc:"Firewall / NAT",role:"Per-device cellular FORWARD rules",color:C.accent},
    {name:"conn_manager.py",desc:"Tier scheduler",role:"Active/Warm/Cold \u00b7 LRU eviction \u00b7 15-slot cap",color:C.accent},
    {name:"museon_server.py",desc:"WebSocket relay :8765",role:"Local messaging \u00b7 queue flush on reconnect",color:C.accent},
    {name:"survey_server.dart",desc:"HTTP server :8080 (Shelf)",role:"Serves 3-step SPA \u00b7 /submit \u00b7 /spotify/search \u00b7 /status \u00b7 access code auth",color:C.pink},
    {name:"spotify_service.dart",desc:"Spotify API (client credentials)",role:"GET /v1/search \u00b7 returns {title,artist,imageUrl,id} \u00b7 token refresh",color:C.pink},
    {name:"spotify_auth_service.dart",desc:"Spotify OAuth (PKCE-style)",role:"Opens browser \u2192 polls musei.one/token/{state} every 2s \u2192 refresh token \u2192 PUT /v1/me/player/play",color:C.pink},
    {name:"railway_server (musei.one)",desc:"Dart/Shelf OAuth relay server",role:"GET /callback \u2192 exchange code \u2192 store in memory \u00b7 GET /token/{state} \u2192 return tokens",color:C.spotify},
    {name:"db.py (SQLite)",desc:"Registry + queue + sessions",role:"90-user roster \u00b7 survey sessions \u00b7 4h message TTL",color:C.accent},
    {name:"nmcli",desc:"Uplink manager",role:"usb0 cellular \u00b7 auto-reconnect on drop",color:C.accent},
  ];

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 260px"}} className="card">
        <div style={{fontWeight:800,fontSize:14,marginBottom:12}}>Full System Topology</div>
        <svg viewBox="0 0 120 165" style={{width:"100%",height:340}}>
          <text x="60" y="7" textAnchor="middle" fontSize="3" fill={C.textMuted}>{"\u2601"} INTERNET</text>
          <line x1="60" y1="9" x2="60" y2="17" stroke={C.amber} strokeWidth=".7" strokeDasharray="2,1.5" opacity=".7"/>
          <circle cx="60" cy="23" r="7" fill={C.amber+"18"} stroke={C.amber} strokeWidth=".8"/>
          <text x="60" y="24.5" textAnchor="middle" fontSize="5" fill={C.amber}>{"\ud83d\udcf1"}</text>
          <text x="60" y="33" textAnchor="middle" fontSize="2.5" fill={C.text} fontWeight="bold">Host Phone</text>
          <text x="60" y="36.5" textAnchor="middle" fontSize="2" fill={C.textMuted}>Spotify App + OAuth browser</text>
          <line x1="60" y1="39" x2="60" y2="48" stroke={C.accent} strokeWidth=".8" opacity=".8"/>
          <text x="70" y="46" fontSize="2" fill={C.amber} fontFamily="monospace">usb0</text>
          <circle cx="60" cy="54" r="9" fill={C.accent+"18"} stroke={C.accent} strokeWidth=".8"/>
          <text x="60" y="55.8" textAnchor="middle" fontSize="5" fill={C.accent}>{"\ud83d\udcf5"}</text>
          <text x="60" y="66" textAnchor="middle" fontSize="2.5" fill={C.text} fontWeight="bold">Raspberry Pi</text>
          <text x="60" y="69.5" textAnchor="middle" fontSize="2" fill={C.textMuted}>:8080 Survey \u00b7 :8765 WS \u00b7 :5002 WiFi API</text>
          {[{cx:10,tier:"active"},{cx:30,tier:"warm"},{cx:50,tier:"active"},{cx:70,tier:"cold"},{cx:90,tier:"warm"},{cx:110,tier:"cold"}].map((d, i) => {
            const col = d.tier==="active"?C.green:d.tier==="warm"?C.amber:C.textMuted;
            return (
              <g key={i}>
                <line x1="60" y1="63" x2={d.cx} y2="93" stroke={col} strokeWidth=".5" opacity=".5"/>
                <circle cx={d.cx} cy="99" r="6.5" fill={col+"18"} stroke={col} strokeWidth=".8"/>
                <text x={d.cx} y="100.5" textAnchor="middle" fontSize="4.5">{"\ud83d\udcf2"}</text>
                <text x={d.cx} y="109" textAnchor="middle" fontSize="2.2" fill={col}>{d.tier.toUpperCase()}</text>
              </g>
            );
          })}
          <text x="3" y="85" fontSize="2" fill={C.accent} fontFamily="monospace">wlan0 AP</text>
          <rect x="2" y="116" width="116" height="12" rx="3" fill={C.pink+"18"} stroke={C.pink+"44"} strokeWidth=".5"/>
          <text x="60" y="122" textAnchor="middle" fontSize="2.5" fill={C.pink} fontWeight="bold">3-Step SPA (survey_server.dart :8080)</text>
          <text x="60" y="126.5" textAnchor="middle" fontSize="2" fill={C.pink+"99"}>192.168.42.1:8080?code=XXXX</text>
          <rect x="2" y="132" width="116" height="12" rx="3" fill={C.spotify+"18"} stroke={C.spotify+"44"} strokeWidth=".5"/>
          <text x="60" y="138" textAnchor="middle" fontSize="2.5" fill={C.spotify} fontWeight="bold">Railway OAuth Server (musei.one)</text>
          <text x="60" y="142.5" textAnchor="middle" fontSize="2" fill={C.spotify+"99"}>/callback {"\u2192"} exchange code {"\u00b7"} /token/{"{state}"} {"\u2192"} poll</text>
        </svg>
        <div style={{fontSize:9,color:C.textMuted,lineHeight:2,marginTop:4}}>
          <span style={{color:C.green}}>{"\u25cf"} Active</span> {"\u00b7"} <span style={{color:C.amber}}>{"\u25cf"} Warm</span> {"\u00b7"} <span style={{color:C.textMuted}}>{"\u25cf"} Cold</span> {"\u00b7"} <span style={{color:C.pink}}>{"\u25cf"} Survey SPA</span> {"\u00b7"} <span style={{color:C.spotify}}>{"\u25cf"} OAuth</span>
        </div>
      </div>
      <div style={{flex:"1 1 280px"}}>
        <div style={{fontWeight:800,fontSize:14,marginBottom:10}}>Software Stack</div>
        <div style={{display:"flex",flexDirection:"column",gap:7}}>
          {stack.map(c => (
            <div key={c.name} className="card-sm">
              <div style={{display:"flex",gap:9,alignItems:"flex-start"}}>
                <div style={{width:5,height:5,borderRadius:"50%",background:c.color,marginTop:5,flexShrink:0,boxShadow:`0 0 4px ${c.color}`}}/>
                <div>
                  <div className="mono" style={{fontSize:11,color:c.color,fontWeight:600}}>{c.name}</div>
                  <div style={{fontSize:11,color:C.textDim,marginTop:1}}>{c.desc}</div>
                  <div style={{fontSize:10,color:C.textMuted,marginTop:2}}>{c.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
