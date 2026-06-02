import { useState, useEffect, useRef, useCallback } from 'react'
import { apiBase, setApiBase, PI_CANDIDATES, piHosted, RAILWAY_BASE } from './data'

// ─── Theme (matches admin panel) ──────────────────────────────────────────────
const C = {
  bg:"#07090f", card:"#121a28", border:"#1a2640",
  accent:"#00d4ff", green:"#00ff9d", amber:"#ffb300", red:"#ff4757",
  purple:"#b06aff", pink:"#ff6ab0",
  text:"#e2e8f0", textMuted:"#4a6080", textDim:"#7a9ab8",
};


function detectDevice() {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  return 'Browser';
}

// ─── Portal CSS (mobile-first, safe-area aware) ───────────────────────────────
// TESTFLIGHT NOTE: These styles translate 1:1 to React Native StyleSheet.
// Touch targets are min 44px (Apple HIG). Font-size 16px on inputs prevents iOS zoom.
const portalCss = `
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Syne:wght@400;600;800&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  html,body,#root{height:100%;background:${C.bg};color:${C.text};
    font-family:'Syne',sans-serif;-webkit-font-smoothing:antialiased}
  ::-webkit-scrollbar{display:none}
  .p-input{background:${C.card};border:1.5px solid ${C.border};color:${C.text};
    border-radius:12px;padding:14px 16px;font-family:'Syne',sans-serif;
    font-size:16px;outline:none;transition:border-color .2s;width:100%}
  .p-input:focus{border-color:${C.accent}}
  .p-input::placeholder{color:${C.textMuted}}
  .p-btn{border:none;cursor:pointer;border-radius:14px;font-family:'Syne',sans-serif;
    font-weight:700;font-size:15px;padding:16px;width:100%;
    min-height:52px;transition:all .15s;display:flex;align-items:center;justify-content:center;gap:8px}
  .p-btn-primary{background:${C.accent};color:#000}
  .p-btn-primary:active{background:#00c4ef;transform:scale(.98)}
  .p-btn-primary:disabled{background:${C.border};color:${C.textMuted};cursor:not-allowed;transform:none}
  .p-btn-ghost{background:${C.card};color:${C.text};border:1.5px solid ${C.border}}
  .p-btn-ghost:active{background:${C.border}}
  .p-bubble-out{background:${C.accent};color:#000;border-radius:18px 18px 4px 18px;
    padding:10px 14px;font-size:14px;max-width:75%;word-break:break-word;line-height:1.4}
  .p-bubble-in{background:${C.card};border:1px solid ${C.border};color:${C.text};
    border-radius:18px 18px 18px 4px;padding:10px 14px;font-size:14px;max-width:75%;word-break:break-word;line-height:1.4}
  .p-bubble-sys{text-align:center;font-size:11px;color:${C.textMuted};
    background:${C.border}44;border-radius:8px;padding:4px 10px;align-self:center}
  .p-song{display:flex;align-items:center;gap:10px;padding:13px 14px;
    border:1.5px solid ${C.border};border-radius:12px;cursor:pointer;
    transition:all .15s;background:transparent;width:100%;text-align:left}
  .p-song:active{background:${C.accent}15;border-color:${C.accent}55}
  .p-song.selected{background:${C.accent}18;border-color:${C.accent}}
  .p-color-btn{width:48px;height:48px;border-radius:14px;border:3px solid transparent;
    cursor:pointer;transition:all .15s;flex-shrink:0;outline:none}
  .p-color-btn.selected{border-color:white;transform:scale(1.12);box-shadow:0 0 12px rgba(255,255,255,.3)}
  .p-tab{flex:1;padding:12px 8px;border:none;cursor:pointer;border-radius:12px;
    font-family:'Syne',sans-serif;font-weight:700;font-size:13px;
    transition:all .15s;background:transparent;color:${C.textMuted};
    min-height:44px}
  .p-tab.active{background:${C.accent};color:#000}
`;

// ─── Shared queue + now-playing hook ─────────────────────────────────────────
// Always fetches BOTH vote pool AND Spotify queue, merges them:
//   - Vote pool songs first (sorted by votes, inPool: true)
//   - Spotify-only songs after (inPool: false, votes: 0)
// nowPlaying comes from the atomic Spotify queue call (no desync).
//
// Returns { nowPlaying, nowPlayingId, songs, source }
// songs: [{id, title, artist, label, votes, inPool}]
function useQueueFeed(intervalMs = 3000) {
  const [nowPlaying,   setNowPlaying]   = useState(null);
  const [nowPlayingId, setNowPlayingId] = useState(null);
  const [songs,        setSongs]        = useState([]);
  const [source,       setSource]       = useState('votes');

  useEffect(() => {
    let active = true;
    const local = piHosted();

    const poll = async () => {
      try {
        if (!local) {
          // Fetch Spotify queue + vote pool in parallel
          const [spRes, vRes] = await Promise.all([
            fetch(`${RAILWAY_BASE}/api/spotify/queue`).catch(() => null),
            fetch(`${RAILWAY_BASE}/api/chat/queue`).catch(() => null),
          ]);
          if (!active) return;

          // Now playing from Spotify queue response (atomic — no desync)
          let npLabel = null, npId = null;
          let spotifyItems = [];
          if (spRes?.ok) {
            const d = await spRes.json();
            if (d.source === 'spotify') {
              if (d.nowPlaying) { npLabel = d.nowPlaying.label || null; npId = d.nowPlaying.id || null; }
              spotifyItems = d.queue || [];
            }
          }
          setNowPlaying(npLabel);
          setNowPlayingId(npId);

          // Vote pool
          let poolSongs = [];
          if (vRes?.ok) {
            const d = await vRes.json();
            poolSongs = d.songs || [];
          }

          // Merge: pool songs first (with votes), then Spotify-only after
          const poolIds = new Set(poolSongs.map(s => s.id));
          const spotifyOnly = spotifyItems
            .filter(s => s.id !== npId && !poolIds.has(s.id))
            .map(s => ({ id: s.id, title: s.title, artist: s.artist,
              label: `${s.title} \u2014 ${s.artist}`, votes: 0, inPool: false }));
          const merged = [
            ...poolSongs.map(s => ({ ...s, inPool: true })),
            ...spotifyOnly,
          ];
          setSongs(merged);
          setSource(poolSongs.length > 0 ? 'votes' : spotifyItems.length > 0 ? 'spotify' : 'votes');

        } else {
          // Local: fetch vote pool from Pi + Spotify queue from Railway in parallel
          const [npRes, vRes, spRes] = await Promise.all([
            fetch(`${apiBase}/api/spotify/nowplaying`).catch(() => null),
            fetch(`${apiBase}/api/chat/queue`).catch(() => null),
            fetch(`${RAILWAY_BASE}/api/spotify/queue`).catch(() => null),
          ]);
          if (!active) return;

          let npId = null;
          if (npRes?.ok) {
            const d = await npRes.json();
            const label = d.playing ? (d.label || (d.title ? `${d.title} \u2014 ${d.artist}` : null)) : null;
            setNowPlaying(label);
            npId = d.playing ? (d.id || null) : null;
            setNowPlayingId(npId);
          }

          let poolSongs = [];
          if (vRes?.ok) {
            const d = await vRes.json();
            poolSongs = d.songs || [];
          }

          let spotifyItems = [];
          if (spRes?.ok) {
            const d = await spRes.json();
            if (d.source === 'spotify') {
              // Use Railway now-playing as fallback if local didn't get it
              if (!npId && d.nowPlaying) {
                setNowPlaying(d.nowPlaying.label || null);
                npId = d.nowPlaying.id || null;
                setNowPlayingId(npId);
              }
              spotifyItems = d.queue || [];
            }
          }

          const poolIds = new Set(poolSongs.map(s => s.id));
          const spotifyOnly = spotifyItems
            .filter(s => s.id !== npId && !poolIds.has(s.id))
            .map(s => ({ id: s.id, title: s.title, artist: s.artist,
              label: `${s.title} \u2014 ${s.artist}`, votes: 0, inPool: false }));
          setSongs([
            ...poolSongs.map(s => ({ ...s, inPool: true })),
            ...spotifyOnly,
          ]);
          setSource(poolSongs.length > 0 ? 'votes' : spotifyItems.length > 0 ? 'spotify' : 'votes');
        }
      } catch {}
    };
    poll();
    const id = setInterval(poll, intervalMs);
    return () => { active = false; clearInterval(id); };
  }, [intervalMs]);

  return { nowPlaying, nowPlayingId, songs, source };
}

// ─── Onboard Screen ───────────────────────────────────────────────────────────
// Read-only preview matching the admin MusicVoteTab queue view.
// Shows: Now Playing card + Up Next ranked list. No edit controls.
function OnboardScreen({ onJoin, piFound }) {
  const { nowPlaying, nowPlayingId, songs, source } = useQueueFeed(3000);
  const isSpotify = source === 'spotify';

  // Mirror admin queue view: filter out now-playing, build display shape
  const agg     = songs.map(s => ({ label: s.label, count: s.votes, trackId: s.id,
                                     title: s.title, artist: s.artist }));
  const upNext  = agg.filter(s => s.trackId !== nowPlayingId);
  const nowEntry = agg.find(s => s.trackId === nowPlayingId);

  const npTitle  = nowPlaying ? (nowPlaying.split(' \u2014 ')[0] || nowPlaying) : null;
  const npArtist = nowPlaying ? (nowPlaying.split(' \u2014 ').slice(1).join(' \u2014 ') || '') : '';

  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%',
      paddingTop:`env(safe-area-inset-top, 0px)`}}>

      {/* Header */}
      <div style={{flexShrink:0,padding:'16px 20px 10px',display:'flex',
        alignItems:'center',justifyContent:'space-between'}}>
        <div style={{fontSize:26,fontWeight:800,letterSpacing:'-.02em'}}>
          <span style={{color:C.accent}}>Muse</span>On
        </div>
        <div style={{fontSize:10,fontWeight:700,color:C.green,
          background:C.green+'18',border:`1px solid ${C.green}44`,
          borderRadius:20,padding:'4px 12px',letterSpacing:'.1em',
          display:'flex',alignItems:'center',gap:5}}>
          <span className="status-dot dot-green" style={{width:5,height:5}}/>LIVE
        </div>
      </div>

      {/* ── Now Playing — always visible, never scrolls away ── */}
      <div style={{flexShrink:0,margin:'0 16px 10px',borderRadius:18,overflow:'hidden',
        position:'relative',border:`1.5px solid ${C.green}66`,
        background:`linear-gradient(135deg,${C.card} 0%,${C.green}12 100%)`}}>
        <div style={{position:'absolute',inset:0,
          background:`radial-gradient(ellipse at 10% 50%,${C.green}18,transparent 60%)`,
          pointerEvents:'none'}}/>
        <div style={{position:'relative',padding:'20px 20px 18px'}}>
          <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:14}}>
            <span className="status-dot dot-green" style={{width:8,height:8,flexShrink:0}}/>
            <span style={{fontSize:10,fontWeight:700,letterSpacing:'.16em',color:C.green}}>
              NOW PLAYING
            </span>
          </div>
          {npTitle ? (
            <>
              <div style={{fontSize:22,fontWeight:800,color:C.text,lineHeight:1.2,marginBottom:6,
                overflow:'hidden',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>
                {npTitle}
              </div>
              {npArtist && (
                <div style={{fontSize:14,color:C.textDim,fontWeight:500,
                  overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                  {npArtist}
                </div>
              )}
              {nowEntry && nowEntry.count > 0 && (
                <div style={{marginTop:10,display:'inline-flex',alignItems:'center',gap:5,
                  background:C.green+'18',border:`1px solid ${C.green}44`,
                  borderRadius:20,padding:'3px 10px'}}>
                  <span style={{fontSize:10,color:C.green,fontWeight:700}}>
                    {nowEntry.count} vote{nowEntry.count !== 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div style={{fontSize:15,color:C.textMuted,fontStyle:'italic',lineHeight:1.5}}>
              Nothing playing right now
            </div>
          )}
        </div>
      </div>

      {/* ── Up Next — scrollable ── */}
      <div style={{flex:1,overflowY:'auto',padding:'0 16px 8px'}}>
        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:8}}>
          <span style={{fontSize:9,fontWeight:700,letterSpacing:'.12em',color:C.textMuted}}>
            UP NEXT ({upNext.length})
          </span>
          {isSpotify && (
            <span style={{fontSize:9,color:'#1DB954',background:'#1DB95418',
              border:'1px solid #1DB95433',borderRadius:10,padding:'1px 7px',
              fontFamily:'JetBrains Mono,monospace'}}>Spotify</span>
          )}
        </div>
        {upNext.length === 0 ? (
          <div style={{fontSize:12,color:C.textMuted,padding:'12px 0',textAlign:'center'}}>
            Queue is empty
          </div>
        ) : (
          <div style={{display:'flex',flexDirection:'column',gap:5}}>
            {upNext.slice(0, 10).map((s, i) => {
              const col = i === 0 ? C.accent : i === 1 ? C.textDim : C.textMuted;
              return (
                <div key={s.trackId} style={{display:'flex',alignItems:'center',gap:10,
                  padding:'10px 13px',borderRadius:10,
                  border:`1px solid ${i === 0 ? C.accent+'44' : C.border}`,
                  background: i === 0 ? C.accent+'07' : C.card}}>
                  <span style={{fontFamily:'JetBrains Mono,monospace',fontSize:11,color:col,
                    fontWeight:700,minWidth:22}}>#{i+1}</span>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:i===0?700:500,color:i===0?C.text:C.textDim,
                      overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                      {s.title || s.label}
                    </div>
                    {s.artist && (
                      <div style={{fontSize:11,color:C.textMuted,
                        overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                        {s.artist}
                      </div>
                    )}
                  </div>
                  {!isSpotify && s.count > 0 && (
                    <span style={{fontFamily:'JetBrains Mono,monospace',fontSize:10,color:col,
                      fontWeight:600,flexShrink:0}}>{s.count}v</span>
                  )}
                </div>
              );
            })}
            {upNext.length > 10 && (
              <div style={{fontSize:10,color:C.textMuted,textAlign:'center',padding:'4px 0'}}>
                +{upNext.length - 10} more
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer CTA */}
      <div style={{flexShrink:0,padding:'14px 20px',
        paddingBottom:`calc(14px + env(safe-area-inset-bottom, 0px))`,
        borderTop:`1px solid ${C.border}`,background:C.card}}>
        {piFound ? (
          <>
            <button className="p-btn p-btn-primary" onClick={onJoin} style={{marginBottom:10}}>
              Join MuseOn →
            </button>
            <div style={{textAlign:'center',fontSize:11,color:C.textMuted}}>
              Join to chat · nominate songs · vote
            </div>
          </>
        ) : (
          <div style={{textAlign:'center',padding:'6px 0'}}>
            <div style={{fontSize:13,fontWeight:700,color:C.textMuted,marginBottom:4}}>
              Connect to MuseOn WiFi to join
            </div>
            <div style={{fontSize:11,color:C.textMuted}}>
              You can browse the live feed without joining
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Login Screen ─────────────────────────────────────────────────────────────
function LoginScreen({ onConnect }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    if (!name.trim()) { setError('Enter a name to continue'); return; }
    onConnect(name.trim());
  };

  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
      minHeight:'100%',padding:'32px 24px',gap:32,
      paddingTop:`calc(32px + env(safe-area-inset-top, 0px))`}}>

      <div style={{textAlign:'center'}}>
        <div style={{fontSize:38,fontWeight:800,letterSpacing:'-.03em',lineHeight:1}}>
          <span style={{color:C.accent}}>Muse</span>On
        </div>
        <div style={{fontSize:12,color:C.textMuted,marginTop:6,letterSpacing:'.06em'}}>CHOOSE YOUR USERNAME</div>
      </div>

      <div style={{width:'100%',maxWidth:380,display:'flex',flexDirection:'column',gap:14}}>
        <input
          className="p-input"
          placeholder="Your name"
          value={name}
          onChange={e => { setName(e.target.value); setError(''); }}
          onKeyDown={e => e.key === 'Enter' && submit()}
          autoComplete="given-name"
          autoFocus
        />
        {error && <div style={{color:C.red,fontSize:12,marginTop:-6}}>{error}</div>}

        <button className="p-btn p-btn-primary" onClick={submit}>
          Join →
        </button>

        <div style={{textAlign:'center',fontSize:11,color:C.textMuted}}>
          Your name is visible to everyone on the network
        </div>
      </div>
    </div>
  );
}

// ─── Connecting Screen ────────────────────────────────────────────────────────
function ConnectingScreen({ name, onDone }) {
  const [step, setStep] = useState(0);
  const [latency, setLatency] = useState(null);

  const STEPS = [
    'Joining MuseOn network…',
    'Authenticating…',
    'Testing connection…',
    'Ready!',
  ];

  // Real round-trip latency measurement
  useEffect(() => {
    const t0 = performance.now();
    fetch(window.location.origin + '/', { cache: 'no-store' })
      .then(() => setLatency(Math.round(performance.now() - t0)))
      .catch(() => setLatency('err'));
  }, []);

  useEffect(() => {
    const timers = [
      setTimeout(() => setStep(1), 500),
      setTimeout(() => setStep(2), 1100),
      setTimeout(() => setStep(3), 1800),
      setTimeout(() => onDone(), 2400),
    ];
    return () => timers.forEach(clearTimeout);
  }, [onDone]);

  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
      minHeight:'100%',padding:'32px 24px',gap:32}}>
      <div style={{fontSize:36,fontWeight:800}}><span style={{color:C.accent}}>Muse</span>On</div>

      <div style={{width:'100%',maxWidth:340,background:C.card,
        border:`1px solid ${C.border}`,borderRadius:20,padding:24}}>
        <div style={{fontSize:11,fontWeight:700,color:C.textMuted,marginBottom:18,
          letterSpacing:'.08em'}}>CONNECTION TEST</div>

        {STEPS.map((s, i) => (
          <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'12px 0',
            borderBottom: i < STEPS.length - 1 ? `1px solid ${C.border}22` : 'none',
            opacity: i > step ? 0.2 : 1, transition:'opacity .4s'}}>
            <div style={{width:22,height:22,borderRadius:'50%',flexShrink:0,display:'flex',
              alignItems:'center',justifyContent:'center',
              background: i < step ? C.green+'22' : i === step ? C.accent+'22' : C.border+'33',
              border:`2px solid ${i < step ? C.green : i === step ? C.accent : C.border}`}}>
              {i < step && <span style={{fontSize:11,color:C.green,fontWeight:700}}>✓</span>}
              {i === step && <span style={{width:8,height:8,borderRadius:'50%',
                background:C.accent,display:'block'}}/>}
            </div>
            <span style={{fontSize:13,flex:1,
              color: i < step ? C.green : i === step ? C.text : C.textMuted}}>
              {s}
            </span>
            {i === 2 && latency !== null && i <= step && (
              <span style={{fontSize:11,fontFamily:'monospace',color:C.accent}}>
                {latency}ms
              </span>
            )}
          </div>
        ))}

        <div style={{marginTop:20,fontSize:13,color:C.textMuted,textAlign:'center'}}>
          Welcome, <span style={{color:C.accent,fontWeight:700}}>{name}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Messages Panel ───────────────────────────────────────────────────────────
// TESTFLIGHT: Replace BroadcastChannel with WebSocket:
//   const ws = new WebSocket('ws://192.168.42.1:8765')
//   channel = { postMessage: d => ws.send(JSON.stringify(d)),
//               addEventListener: (_, h) => { ws.onmessage = e => h({data:JSON.parse(e.data)}) },
//               removeEventListener: () => {} }
function nameColor(name){
  const cols=[C.accent,C.green,C.amber,C.purple,C.pink,"#f97316","#3b82f6","#ec4899"];
  let h=0;for(let i=0;i<name.length;i++)h=name.charCodeAt(i)+((h<<5)-h);
  return cols[Math.abs(h)%cols.length];
}

// apiBase imported from data.js — '' when Pi-direct, PI_CANDIDATES[0] otherwise.
// Discovery runs inside PhonePortal to keep apiBase up to date.

function MessagesPanel({ userName, tokens }) {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const endRef = useRef(null);
  const sinceRef = useRef(0);
  const prevCountRef = useRef(0);

  // Poll for messages every 1.5 s; filter private messages by recipient
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const r = await fetch(`${apiBase}/api/chat/messages?since=${sinceRef.current}`);
        const d = await r.json();
        if (!active) return;
        if (d.messages && d.messages.length > 0) {
          // Advance sinceRef on ALL messages (even filtered) to avoid re-fetching
          sinceRef.current = Math.max(...d.messages.map(m => m.ts));
          setMsgs(prev => {
            const ids = new Set(prev.map(m => m.id));
            const visible = d.messages.filter(m =>
              !ids.has(m.id) && (!m.recipient || m.recipient === userName)
            );
            return visible.length > 0 ? [...prev, ...visible] : prev;
          });
        }
      } catch {}
    };
    poll();
    const id = setInterval(poll, 1500);
    return () => { active = false; clearInterval(id); };
  }, [userName]);

  useEffect(() => {
    if (msgs.length > prevCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevCountRef.current = msgs.length;
  }, [msgs.length]);

  // Live countdown to token refresh
  useEffect(() => {
    if (!tokens?.refreshAt) { setCountdown(null); return; }
    const tick = () => setCountdown(Math.max(0, tokens.refreshAt - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tokens?.refreshAt]);

  const send = async () => {
    if (!input.trim()) return;
    const text = input.trim();
    setInput('');
    setSendError(false);
    try {
      const r = await fetch(`${apiBase}/api/chat/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: userName, text }),
      });
      if (!r.ok) throw new Error('send failed');
    } catch {
      setInput(text); // restore so user can retry
      setSendError(true);
      setTimeout(() => setSendError(false), 3000);
    }
  };

  const mins = countdown != null ? Math.floor(countdown / 60000) : 0;
  const secs = countdown != null ? Math.floor((countdown % 60000) / 1000) : 0;

  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%'}}>
      <div style={{flex:1,overflowY:'auto',padding:'14px 16px',
        display:'flex',flexDirection:'column',gap:10}}>
        <div className="p-bubble-sys">MuseOn group chat · all devices</div>
        {msgs.map(m => {
          if (m.sender === '__system__') {
            return <div key={m.id} className="p-bubble-sys">{m.text}</div>;
          }
          const isMe = m.sender === userName;
          const col = nameColor(m.sender);
          return (
            <div key={m.id} style={{display:'flex',flexDirection:'column',
              alignItems: isMe ? 'flex-end' : 'flex-start', gap:3}}>
              {!isMe && (
                <div style={{fontSize:11,fontWeight:700,color:col,marginLeft:4}}>{m.sender}</div>
              )}
              <div className={isMe ? 'p-bubble-out' : 'p-bubble-in'}>{m.text}</div>
              <div style={{fontSize:10,color:C.textMuted,marginLeft:isMe?0:4}}>{m.time}</div>
            </div>
          );
        })}
        {msgs.length === 0 && (
          <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',
            justifyContent:'center',gap:10,color:C.textMuted,paddingTop:60}}>
            <div style={{fontSize:36}}>💬</div>
            <div style={{fontSize:14,fontWeight:600}}>No messages yet</div>
            <div style={{fontSize:12}}>Everyone on the network sees this chat</div>
          </div>
        )}
        <div ref={endRef}/>
      </div>

      {/* Token refresh countdown — only visible to this user */}
      {countdown != null && countdown > 0 && (
        <div style={{padding:'10px 14px',background:C.amber+'14',
          borderTop:`1px solid ${C.amber}33`,textAlign:'center'}}>
          <div style={{fontSize:13,fontWeight:700,color:C.amber}}>
            ⏱ {mins}:{String(secs).padStart(2,'0')}
          </div>
          <div style={{fontSize:11,color:C.textMuted,marginTop:2}}>
            Tokens refresh soon · +{5} votes &amp; +{3} nominations
          </div>
        </div>
      )}

      {sendError && (
        <div style={{padding:'6px 14px',background:C.red+'18',borderTop:`1px solid ${C.red}33`,
          fontSize:12,color:C.red,textAlign:'center'}}>
          Failed to send — tap ↑ to retry
        </div>
      )}
      <div style={{padding:'10px 12px',borderTop:`1px solid ${C.border}`,
        display:'flex',gap:8,
        paddingBottom:`calc(10px + env(safe-area-inset-bottom, 0px))`}}>
        <input className="p-input" style={{flex:1,borderColor:sendError?C.red:undefined}}
          value={input} onChange={e => { setInput(e.target.value); if (sendError) setSendError(false); }}
          onKeyDown={e => e.key === 'Enter' && send()}
          placeholder="Send a message…"/>
        <button className="p-btn p-btn-primary"
          style={{width:52,minHeight:52,padding:0,borderRadius:12,fontSize:20,flexShrink:0}}
          onClick={send} disabled={!input.trim()}>↑</button>
      </div>
    </div>
  );
}

// ─── Music Vote Panel — search & nomination only ──────────────────────────────
function MusicVotePanel({ userName, tokens, onUse }) {
  const MAX_NOMINATIONS = 3;
  // Local count for immediate feedback; syncs up when server tokens refresh
  const [localNom, setLocalNom] = useState(MAX_NOMINATIONS - (tokens?.nominations ?? MAX_NOMINATIONS));
  const prevServerNom = useRef(tokens?.nominations ?? MAX_NOMINATIONS);
  useEffect(() => {
    const s = tokens?.nominations ?? MAX_NOMINATIONS;
    if (s > prevServerNom.current) setLocalNom(MAX_NOMINATIONS - s); // refreshed
    prevServerNom.current = s;
  }, [tokens?.nominations]);

  const [nominated, setNominated] = useState([]); // [{id, title, artist}] this user added
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [existingIds, setExistingIds] = useState(new Set());
  const searchDebounce = useRef(null);

  const isOnline = !piHosted();

  // Poll /api/chat/queue so search results exclude already-nominated songs
  useEffect(() => {
    let active = true;
    const queueBase = isOnline ? RAILWAY_BASE : apiBase;
    const poll = async () => {
      try {
        const r = await fetch(`${queueBase}/api/chat/queue`);
        if (!active || !r.ok) return;
        const d = await r.json();
        if (!d.songs?.length) return;
        setExistingIds(new Set(d.songs.map(s => s.id)));
      } catch {}
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { active = false; clearInterval(id); };
  }, [isOnline]);

  const handleQuery = (q) => {
    setQuery(q);
    setSearchError(null);
    clearTimeout(searchDebounce.current);
    if (!q.trim()) { setResults([]); setSearching(false); return; }
    setSearching(true);
    searchDebounce.current = setTimeout(async () => {
      try {
        // Online → Railway /search (client creds); local → Pi /api/search
        const searchUrl = isOnline
          ? `${RAILWAY_BASE}/search?q=${encodeURIComponent(q)}`
          : `${apiBase}/api/search?q=${encodeURIComponent(q)}`;
        const r = await fetch(searchUrl);
        if (r.ok) {
          const d = await r.json();
          const tracks = d.tracks || [];
          setResults(tracks.filter(t => !existingIds.has(t.id)).slice(0, 5));
          setSearchError(tracks.length === 0 ? 'No results found' : null);
        } else {
          setSearchError('Search unavailable — Pi offline?');
          setResults([]);
        }
      } catch {
        setSearchError('Search failed — check connection');
        setResults([]);
      } finally { setSearching(false); }
    }, 350);
  };

  const nominate = async (track) => {
    const serverNom = tokens?.nominations ?? 0;
    if (localNom >= MAX_NOMINATIONS && serverNom <= 0) return;
    setLocalNom(n => n + 1);
    setNominated(prev => [...prev, { id: track.id, title: track.title, artist: track.artist }]);
    setExistingIds(prev => new Set([...prev, track.id]));
    setResults([]);
    setQuery('');
    try {
      const nominateUrl = isOnline
        ? `${RAILWAY_BASE}/api/chat/nominate`
        : `${apiBase}/api/chat/nominate`;
      const r = await fetch(nominateUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: track.id, title: track.title, artist: track.artist, userName }),
      });
      if (r.ok) { onUse(); }
      else if (r.status === 403) { setLocalNom(n => Math.max(0, n - 1)); } // revert
    } catch {}
  };

  const remaining = MAX_NOMINATIONS - localNom;

  return (
    <div style={{overflowY:'auto',padding:'16px',display:'flex',flexDirection:'column',gap:16,
      paddingBottom:`calc(24px + env(safe-area-inset-bottom, 0px))`}}>

      {/* Header */}
      <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:'14px 16px'}}>
        <div style={{fontWeight:800,fontSize:16,marginBottom:4}}>🎵 Nominate Songs</div>
        <div style={{fontSize:13,color:C.textMuted,lineHeight:1.5}}>
          Search for songs to add to the voting pool.<br/>
          Head to <span style={{color:C.accent,fontWeight:600}}>🏆 Results</span> to cast your votes.
        </div>
        <div style={{marginTop:10,display:'flex',alignItems:'center',gap:8}}>
          <div style={{display:'flex',gap:5}}>
            {Array.from({length:MAX_NOMINATIONS}).map((_,i) => (
              <div key={i} style={{width:12,height:12,borderRadius:'50%',
                background: i < localNom ? C.green : C.border, transition:'background .2s'}}/>
            ))}
          </div>
          <span style={{fontSize:12,color:remaining>0?C.textMuted:C.amber,fontWeight:600}}>
            {remaining > 0 ? `${remaining} nomination${remaining!==1?'s':''} remaining` : 'All nominations used'}
          </span>
        </div>
      </div>

      {/* Search */}
      <div style={{display:'flex',flexDirection:'column',gap:8}}>
        <input className="p-input"
          placeholder={remaining === 0 ? 'No nominations left — go vote in Results!' : 'Search Spotify for a song…'}
          value={query} onChange={e => handleQuery(e.target.value)}
          disabled={remaining === 0}/>
        {searching && <div style={{fontSize:12,color:C.textMuted,paddingLeft:2}}>Searching Spotify…</div>}
        {searchError && <div style={{fontSize:12,color:C.red,paddingLeft:2}}>{searchError}</div>}
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div style={{display:'flex',flexDirection:'column',gap:8}}>
          <div style={{fontSize:10,color:C.textMuted,fontWeight:700,letterSpacing:'.08em'}}>SPOTIFY RESULTS — tap to nominate</div>
          {results.map(s => (
            <button key={s.id} className="p-song" onClick={() => nominate(s)}
              disabled={remaining === 0}>
              <div style={{flex:1}}>
                <div style={{fontWeight:600,fontSize:14}}>{s.title}</div>
                <div style={{fontSize:12,color:C.textMuted}}>{s.artist}</div>
              </div>
              <span style={{color:C.accent,fontSize:13,fontWeight:700,flexShrink:0}}>+ Add</span>
            </button>
          ))}
        </div>
      )}

      {/* My nominations */}
      {nominated.length > 0 && (
        <div style={{display:'flex',flexDirection:'column',gap:6}}>
          <div style={{fontSize:10,color:C.textMuted,fontWeight:700,letterSpacing:'.08em'}}>YOUR NOMINATIONS</div>
          {nominated.map(nom => (
            <div key={nom.id} style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',
              background:C.green+'0a',border:`1px solid ${C.green}33`,borderRadius:12}}>
              <span style={{color:C.green,fontSize:16}}>✓</span>
              <div style={{flex:1,overflow:'hidden'}}>
                <div style={{fontSize:13,color:C.text,fontWeight:600,
                  overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{nom.title}</div>
                <div style={{fontSize:11,color:C.textMuted,
                  overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{nom.artist}</div>
              </div>
            </div>
          ))}
          <div style={{fontSize:12,color:C.textMuted,textAlign:'center',marginTop:4}}>
            Go to <span style={{color:C.accent,fontWeight:600}}>🏆 Results</span> to vote!
          </div>
        </div>
      )}

      {nominated.length === 0 && !searching && results.length === 0 && (
        <div style={{fontSize:13,color:C.textMuted,textAlign:'center',marginTop:32,lineHeight:1.8}}>
          Search for songs above to nominate them.<br/>
          You can nominate up to 3 songs.
        </div>
      )}
    </div>
  );
}

// ─── Leaderboard Panel ───────────────────────────────────────────────────────
function LeaderboardPanel({ userName, tokens, onUse }) {
  const VOTEMAP_KEY = `museon_vmap_${userName}`;
  const MAX_TOKENS  = 5;

  // localVotes: immediate UI feedback; syncs from server on refresh
  const [localVotes, setLocalVotes] = useState(tokens?.votes ?? MAX_TOKENS);
  const prevServerVotes = useRef(tokens?.votes ?? MAX_TOKENS);
  // voteMap: {songId: count} — display only, kept in localStorage
  const [voteMap, setVoteMap] = useState(() => {
    try { return JSON.parse(localStorage.getItem(VOTEMAP_KEY) || '{}'); }
    catch { return {}; }
  });

  useEffect(() => {
    const s = tokens?.votes ?? MAX_TOKENS;
    if (s > prevServerVotes.current) {
      // Tokens refreshed — reset local counts and clear vote display
      setLocalVotes(s);
      setVoteMap({});
      localStorage.removeItem(VOTEMAP_KEY);
    }
    prevServerVotes.current = s;
  }, [tokens?.votes, VOTEMAP_KEY]);
  // Vote queue + now-playing — same source as admin panel
  const { nowPlaying, nowPlayingId, songs: aggSongs } = useQueueFeed(3000);
  // Remove the currently-playing song from the vote list (mirrors admin behaviour)
  const filteredAgg = aggSongs.filter(s => s.id !== nowPlayingId);

  const isOnlineVote = !piHosted();

  const vote = async (song) => {
    if (localVotes <= 0) return;
    const songId = song.id;
    const newMap = { ...voteMap, [songId]: (voteMap[songId] || 0) + 1 };
    setLocalVotes(v => v - 1);
    setVoteMap(newMap);
    localStorage.setItem(VOTEMAP_KEY, JSON.stringify(newMap));
    try {
      // Songs not yet in pool get nominated (adds to pool + counts as 1 vote)
      if (!song.inPool) {
        const nominateUrl = isOnlineVote
          ? `${RAILWAY_BASE}/api/chat/nominate`
          : `${apiBase}/api/chat/nominate`;
        await fetch(nominateUrl, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: song.id, title: song.title, artist: song.artist, userName }),
        });
        onUse();
        return;
      }
      const voteUrl = isOnlineVote
        ? `${RAILWAY_BASE}/api/chat/vote`
        : `${apiBase}/api/chat/vote`;
      await fetch(voteUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ songId, userName }),
      });
      onUse();
    } catch {}
  };

  const max = filteredAgg[0]?.votes || 1;
  const medalColors = ['#FFD700','#C0C0C0','#CD7F32'];

  const npParts  = nowPlaying ? nowPlaying.split(' \u2014 ') : [];
  const npTitle  = npParts[0] || nowPlaying;
  const npArtist = npParts.slice(1).join(' \u2014 ');

  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%'}}>

      {/* ── Fixed top: header + Now Playing ── */}
      <div style={{flexShrink:0,padding:'12px 16px 10px',display:'flex',
        flexDirection:'column',gap:10}}>

        {/* Header + token counter */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <div style={{fontWeight:800,fontSize:16}}>Live Results</div>
          <div style={{display:'flex',alignItems:'center',gap:8}}>
            <div style={{display:'flex',gap:4,alignItems:'center'}}>
              {Array.from({length:MAX_TOKENS}).map((_,i) => (
                <div key={i} style={{width:10,height:10,borderRadius:'50%',
                  background: i < localVotes ? C.accent : C.border, transition:'background .2s'}}/>
              ))}
            </div>
            <span style={{fontSize:11,color:localVotes>0?C.textMuted:C.amber,fontWeight:600}}>
              {localVotes} token{localVotes !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* Now Playing — always visible at top */}
        <div style={{borderRadius:14,overflow:'hidden',position:'relative',
          border:`1.5px solid ${C.green}55`,
          background:`linear-gradient(135deg,${C.card},${C.green}0a)`}}>
          <div style={{position:'absolute',inset:0,
            background:`radial-gradient(ellipse at 10% 50%,${C.green}15,transparent 60%)`,
            pointerEvents:'none'}}/>
          <div style={{position:'relative',padding:'14px 16px'}}>
            <div style={{fontSize:9,fontWeight:700,letterSpacing:'.15em',color:C.green,
              marginBottom:8,display:'flex',alignItems:'center',gap:6}}>
              <span className="status-dot dot-green" style={{width:7,height:7}}/>NOW PLAYING
            </div>
            {npTitle ? (
              <>
                <div style={{fontSize:16,fontWeight:800,color:C.text,lineHeight:1.2,marginBottom:3,
                  overflow:'hidden',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>
                  {npTitle}
                </div>
                {npArtist && (
                  <div style={{fontSize:12,color:C.textDim,overflow:'hidden',
                    textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{npArtist}</div>
                )}
              </>
            ) : (
              <div style={{fontSize:13,color:C.textMuted,fontStyle:'italic'}}>Nothing playing right now</div>
            )}
          </div>
        </div>
      </div>

      {/* ── Scrollable vote list ── */}
      <div style={{flex:1,overflowY:'auto',padding:'0 16px',display:'flex',
        flexDirection:'column',gap:8,
        paddingBottom:`calc(24px + env(safe-area-inset-bottom, 0px))`}}>

      {filteredAgg.length === 0 && (
        <div style={{textAlign:'center',color:C.textMuted,fontSize:13,padding:'40px 0'}}>
          Queue is empty
        </div>
      )}

      {/* Vote leaderboard — all songs votable */}
      {filteredAgg.map((s, i) => {
        const pct    = s.votes > 0 ? Math.round((s.votes / Math.max(max, 1)) * 100) : 0;
        const barCol = i === 0 ? C.accent : i === 1 ? C.purple : i === 2 ? C.amber : C.green;
        const myVotes = voteMap[s.id] || 0;
        const canVote = localVotes > 0;
        return (
          <div key={s.id} style={{position:'relative',borderRadius:14,overflow:'hidden',
            border:`1.5px solid ${i === 0 && s.votes > 0 ? barCol+'66' : C.border}`,
            background:C.card,minHeight:64}}>
            {pct > 0 && <div style={{position:'absolute',inset:0,width:`${pct}%`,
              background:`${barCol}14`,transition:'width .4s ease',borderRight:`2px solid ${barCol}44`}}/>}
            <div style={{position:'relative',display:'flex',alignItems:'center',gap:12,padding:'12px 14px'}}>
              <div style={{fontSize:i < 3 ? 22 : 13,minWidth:28,textAlign:'center',flexShrink:0,
                color:i < 3 ? medalColors[i] : C.textMuted, fontWeight:700}}>
                {i < 3 ? ['🥇','🥈','🥉'][i] : `#${i+1}`}
              </div>
              <div style={{flex:1,overflow:'hidden'}}>
                <div style={{fontWeight:700,fontSize:13,overflow:'hidden',textOverflow:'ellipsis',
                  whiteSpace:'nowrap',color: i === 0 ? C.text : C.textDim}}>{s.title}</div>
                {s.artist && <div style={{fontSize:11,color:C.textMuted,overflow:'hidden',
                  textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{s.artist}</div>}
              </div>
              <div style={{flexShrink:0,display:'flex',flexDirection:'column',alignItems:'center',gap:4}}>
                <div style={{fontSize:16,fontWeight:800,color:s.votes>0?barCol:C.textMuted}}>{s.votes}</div>
                <div style={{fontSize:9,color:C.textMuted,marginBottom:2}}>pts</div>
                <button onClick={() => vote(s)} disabled={!canVote}
                  style={{border:`1px solid ${myVotes > 0 ? barCol : canVote ? barCol+'55' : C.border}`,
                    cursor:canVote?'pointer':'not-allowed',borderRadius:8,padding:'5px 10px',
                    fontSize:11,fontWeight:700,
                    background: myVotes > 0 ? barCol+'33' : canVote ? barCol+'22' : C.border+'44',
                    color: myVotes > 0 ? barCol : canVote ? barCol : C.textMuted,
                    transition:'all .15s',minWidth:44}}>
                  {myVotes > 0 ? `▲${myVotes}` : '▲'}
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {localVotes === 0 && filteredAgg.length > 0 && (
        <div style={{fontSize:12,color:C.amber,textAlign:'center',marginTop:4,fontWeight:600}}>
          All tokens used — check 💬 chat for refresh timer
        </div>
      )}
      </div>
    </div>
  );
}

// ─── Home Screen ──────────────────────────────────────────────────────────────
function HomeScreen({ userName, connectError }) {
  const [tab, setTab] = useState('messages');
  const [tokens, setTokens] = useState({ votes: 5, nominations: 3, refreshAt: null });

  const fetchTokens = useCallback(async () => {
    try {
      const r = await fetch(`${apiBase}/api/chat/tokens`);
      if (r.ok) setTokens(await r.json());
    } catch {}
  }, []);

  // Poll every 30 s
  useEffect(() => {
    fetchTokens();
    const id = setInterval(fetchTokens, 30000);
    return () => clearInterval(id);
  }, [fetchTokens]);

  // Fire an extra poll exactly when refreshAt expires so UI updates immediately
  useEffect(() => {
    if (!tokens.refreshAt) return;
    const delay = Math.max(0, tokens.refreshAt - Date.now()) + 200;
    const id = setTimeout(fetchTokens, delay);
    return () => clearTimeout(id);
  }, [tokens.refreshAt, fetchTokens]);

  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%',maxWidth:480,margin:'0 auto'}}>
      {/* Header */}
      <div style={{padding:'14px 18px',borderBottom:`1px solid ${C.border}`,
        display:'flex',alignItems:'center',gap:10,background:C.card,
        paddingTop:`calc(14px + env(safe-area-inset-top, 0px))`}}>
        <div style={{fontWeight:800,fontSize:20}}>
          <span style={{color:C.accent}}>Muse</span>On
        </div>
        <div style={{flex:1}}/>
        <div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:C.green,
          background:C.green+'15',border:`1px solid ${C.green}44`,
          borderRadius:20,padding:'4px 12px',fontWeight:600}}>
          <span style={{width:6,height:6,borderRadius:'50%',background:C.green,display:'inline-block'}}/>
          {userName}
        </div>
      </div>

      {connectError && (
        <div style={{padding:'8px 14px',background:C.red+'15',borderBottom:`1px solid ${C.red}33`,
          fontSize:12,color:C.red,textAlign:'center'}}>{connectError}</div>
      )}
      {/* Tab selector */}
      <div style={{padding:'10px 14px',borderBottom:`1px solid ${C.border}`,
        display:'flex',gap:6,background:C.bg,flexShrink:0}}>
        <button className={`p-tab ${tab === 'messages' ? 'active' : ''}`}
          onClick={() => setTab('messages')}>💬 Messages</button>
        <button className={`p-tab ${tab === 'music' ? 'active' : ''}`}
          onClick={() => setTab('music')}>🎵 Vote</button>
        <button className={`p-tab ${tab === 'results' ? 'active' : ''}`}
          onClick={() => setTab('results')}>🏆 Results</button>
      </div>

      {/* Content — display:none keeps panels mounted so state/polls survive tab switches */}
      <div style={{flex:1,overflow:'hidden',display:'flex',flexDirection:'column',position:'relative'}}>
        <div style={{display:tab==='messages'?'flex':'none',flexDirection:'column',height:'100%'}}><MessagesPanel userName={userName} tokens={tokens}/></div>
        <div style={{display:tab==='music'   ?'flex':'none',flexDirection:'column',height:'100%'}}><MusicVotePanel userName={userName} tokens={tokens} onUse={fetchTokens}/></div>
        <div style={{display:tab==='results' ?'flex':'none',flexDirection:'column',height:'100%'}}><LeaderboardPanel userName={userName} tokens={tokens} onUse={fetchTokens}/></div>
      </div>
    </div>
  );
}

// ─── IP-based identity helpers ────────────────────────────────────────────────
// whoami asks the Pi to look up this device's IP in its registry and return
// the name that was registered on first login. Returns null if unknown.
async function whoami() {
  try {
    const r = await fetch(`${apiBase}/api/chat/whoami`);
    if (!r.ok) return null;
    const d = await r.json();
    return d.name || null;
  } catch {
    return null;
  }
}

async function checkin(name) {
  const payload = JSON.stringify({ name, device: detectDevice() });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${apiBase}/api/chat/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      if (r.ok) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 800));
  }
  return false;
}

// ─── Portal Root ──────────────────────────────────────────────────────────────
// Flow: onboard → login → connecting → home
//   onboard  — read-only live preview (queue + now playing). IP is logged here.
//   login    — username entry
//   connecting — animated handshake + real check-in
//   home     — full app (messages, vote, results)
// Returning users (Pi knows their IP) skip onboard and land directly on home.
export default function PhonePortal() {
  const [screen, setScreen] = useState('onboard'); // start on onboard
  const [userName, setUserName] = useState('');
  const [connectError, setConnectError] = useState('');
  // True once a Pi is confirmed reachable (gates the Join button on OnboardScreen)
  const [piFound, setPiFound] = useState(piHosted()); // immediate if served from Pi

  // ── Continuous local-network detection (Pi AP at 192.168.4.1) ──────────────
  // Polls every 2 s with a no-cors ping. When the Pi's hotspot is reachable,
  // switch apiBase to the Pi directly so all chat/vote/login calls go local.
  // Falls back to PI_CANDIDATES discovery for home-LAN access.
  const usingLocalRef = useRef(false);
  useEffect(() => {
    if (piHosted()) return; // already Pi-origin — nothing to detect
    let active = true;
    const detect = async () => {
      try {
        await fetch('http://192.168.4.1/ping', { method: 'GET', mode: 'no-cors', cache: 'no-store' });
        if (!active) return;
        if (!usingLocalRef.current) {
          usingLocalRef.current = true;
          setApiBase('http://192.168.4.1');
          setPiFound(true);
        }
      } catch {
        if (!active) return;
        if (usingLocalRef.current) {
          usingLocalRef.current = false;
          // Fell off local — re-probe PI_CANDIDATES for home-LAN fallback
          Promise.allSettled(
            PI_CANDIDATES.filter(b => b !== 'http://192.168.4.1').map(async (base) => {
              const ctrl = new AbortController();
              const t = setTimeout(() => ctrl.abort(), 2500);
              try {
                const r = await fetch(`${base}/api/chat/users`, { signal: ctrl.signal, cache: 'no-store' });
                clearTimeout(t);
                if (r.ok) return base;
                throw new Error('not ok');
              } catch (e) { clearTimeout(t); throw e; }
            })
          ).then(results => {
            const found = results.find(r => r.status === 'fulfilled');
            if (found) { setApiBase(found.value); setPiFound(true); }
            else setPiFound(false);
          });
        }
      }
    };
    detect();
    const id = setInterval(detect, 2000);
    return () => { active = false; clearInterval(id); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // One-time broader Pi discovery for home-LAN users (complements the AP ping above).
  useEffect(() => {
    if (piHosted()) return;
    let cancelled = false;
    (async () => {
      const results = await Promise.allSettled(
        PI_CANDIDATES.map(async (base) => {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 2500);
          try {
            const r = await fetch(`${base}/api/chat/users`, { signal: ctrl.signal, cache: 'no-store' });
            clearTimeout(t);
            if (r.ok) return base;
            throw new Error('not ok');
          } catch (e) { clearTimeout(t); throw e; }
        })
      );
      if (cancelled) return;
      const found = results.find(r => r.status === 'fulfilled');
      if (found) { setApiBase(found.value); setPiFound(true); }
    })();
    return () => { cancelled = true; };
  }, []);

  // When Pi is found while still on onboard, jump straight to login
  useEffect(() => {
    if (piFound && screen === 'onboard') setScreen('login');
  }, [piFound]); // eslint-disable-line react-hooks/exhaustive-deps

  // On mount: ask the Pi if it already knows this IP.
  // Returning users (Pi has their IP) skip onboard and go straight to home.
  useEffect(() => {
    whoami().then(name => {
      if (name) {
        // Pi knows this IP — go straight to home without onboard/login
        localStorage.setItem('museon_name', name);
        setUserName(name);
        setScreen('home');
        // Silent re-checkin to refresh lastSeen on the Pi
        checkin(name).then(ok => {
          if (!ok) setConnectError('Re-check-in failed — messages may not appear for others');
        });
      }
      // Unknown IP — stay on onboard so they see the live preview and can join
    });
  }, []);

  const handleConnect = useCallback(async (name) => {
    setUserName(name);
    setScreen('connecting');
    setConnectError('');
    const ok = await checkin(name);
    if (!ok) setConnectError('Check-in failed — messages may not appear for others');
    localStorage.setItem('museon_name', name);
  }, []);

  return (
    <div style={{height:'100%'}}>
      <style>{portalCss}</style>
      {screen === 'onboard'    && <OnboardScreen onJoin={() => setScreen('login')} piFound={piFound}/>}
      {screen === 'login'      && <LoginScreen onConnect={handleConnect}/>}
      {screen === 'connecting' && <ConnectingScreen name={userName} onDone={() => setScreen('home')}/>}
      {screen === 'home'       && <HomeScreen userName={userName} connectError={connectError}/>}
    </div>
  );
}
