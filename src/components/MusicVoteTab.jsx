import { useState, useRef, useEffect } from 'react';
import { C } from '../theme';
import { RAILWAY_BASE, apiBase } from '../data';

// ─── Music Vote Tab ─────────────────────────────────────────────────────────
export default function MusicVoteTab() {
  // ── Server queue (polled from Pi every 3 s) ────────────────────────────────
  const [serverQueue, setServerQueue] = useState([]); // [{id, title, artist, label, votes}]
  const [viewMode, setViewMode] = useState("queue");
  const [nowPlaying, setNowPlaying] = useState(null);
  const [nowPlayingTrackId, setNowPlayingTrackId] = useState(null);
  const [playedSongs, setPlayedSongs] = useState([]);      // labels — local session display
  const [playedArchive, setPlayedArchive] = useState([]);  // {id,title,artist,label} — from Pi
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState(null);
  const [spotifyLoggedIn, setSpotifyLoggedIn] = useState(false);
  const [spotifyPolling, setSpotifyPolling] = useState(false);
  const [spotifyError, setSpotifyError] = useState(null);
  const [spotifyQueue, setSpotifyQueue] = useState([]);
  const [playbackState, setPlaybackState] = useState(null);
  const [pushing, setPushing] = useState(false);

  // Poll /api/chat/queue every 3 s
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const r = await fetch(`${apiBase}/api/chat/queue`);
        if (!r.ok || !active) return;
        const d = await r.json();
        if (d.songs) setServerQueue(d.songs);
      } catch {}
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => { active = false; clearInterval(id); };
  }, []);

  // Poll Spotify playback every 5 s when linked
  useEffect(() => {
    if (!spotifyLoggedIn) { setPlaybackState(null); return; }
    let active = true;
    const fetchPlayback = async () => {
      if (isFetchingPlayback.current) return;
      isFetchingPlayback.current = true;
      try {
        const token = await getToken();
        if (!token || !active) return;
        const r = await fetch('https://api.spotify.com/v1/me/player', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (r.status === 200 && active) {
          const d = await r.json();
          if (d.item) {
            const newId    = d.item.id;
            const newLabel = `${d.item.name} \u2014 ${d.item.artists.map(a => a.name).join(', ')}`;
            const prev     = prevTrackRef.current;
            // Track changed → mark previous song as played, then queue next top-voted
            if (prev && prev.id !== newId) {
              const entry = { id: prev.id, title: prev.title, artist: prev.artist, label: prev.label };
              // Await so Pi removes it from the pool before we fetch the updated leaderboard
              await fetch(`${apiBase}/api/spotify/played`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(entry),
              }).catch(() => {});
              if (!active) return;
              setPlayedSongs(ps => ps.includes(prev.label) ? ps : [...ps, prev.label]);
              setPlayedArchive(pa => pa.some(s => s.id === prev.id) ? pa : [...pa, entry]);
              if (!playedArchiveRef.current.some(s => s.id === prev.id)) {
                playedArchiveRef.current = [...playedArchiveRef.current, entry];
              }

              // Fetch updated leaderboard and push the top-voted song to Spotify queue
              try {
                const qr = await fetch(`${apiBase}/api/chat/queue`);
                if (qr.ok && active) {
                  const qd = await qr.json();
                  const next = (qd.songs || []).find(
                    s => s.id !== newId && !playedArchiveRef.current.some(pa => pa.id === s.id)
                  );
                  if (next?.id && next.id !== lastQueuedRef.current) {
                    lastQueuedRef.current = next.id;
                    await fetch(
                      `https://api.spotify.com/v1/me/player/queue?uri=${encodeURIComponent(`spotify:track:${next.id}`)}`,
                      { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
                    ).catch(() => {});
                  }
                }
              } catch {}
            }
            // If the song we last queued is now playing, reset so the next pick is fresh
            if (lastQueuedRef.current === newId) {
              lastQueuedRef.current = null;
            }
            prevTrackRef.current = {
              id: newId, label: newLabel,
              title: d.item.name,
              artist: d.item.artists.map(a => a.name).join(', '),
            };
            setPlaybackState({ positionMs: d.progress_ms, durationMs: d.item.duration_ms, isPlaying: d.is_playing });
            setNowPlaying(newLabel);
            setNowPlayingTrackId(newId);
          }
        } else if (r.status === 204) {
          setPlaybackState(null);
          setNowPlaying(null);
          setNowPlayingTrackId(null);
        }
      } catch {}
      finally { isFetchingPlayback.current = false; }
    };
    fetchPlayback();
    const id = setInterval(fetchPlayback, 5000);
    return () => { active = false; clearInterval(id); };
  }, [spotifyLoggedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tick countdown 1 s between API polls
  useEffect(() => {
    if (!playbackState?.isPlaying) return;
    const id = setInterval(() => {
      setPlaybackState(prev => {
        if (!prev) return prev;
        return { ...prev, positionMs: Math.min(prev.positionMs + 1000, prev.durationMs) };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [playbackState?.isPlaying]);

  // Derived agg — maps server queue to the shape the queue/leaderboard views expect
  const agg = serverQueue.map(s => ({ label: s.label, count: s.votes, trackId: s.id }));
  const combined = agg;
  const maxVotes = agg[0]?.count || 1;


  // Load played songs archive from Pi on mount (persists across reboots)
  useEffect(() => {
    fetch(`${apiBase}/api/spotify/played`)
      .then(r => r.json())
      .then(d => { if (d.songs?.length) { setPlayedArchive(d.songs); playedArchiveRef.current = d.songs; } })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Create a Spotify playlist from all played songs, then clear the Pi archive
  const createEventPlaylist = async () => {
    if (!spotifyLoggedIn || playedArchive.length === 0) return;
    setCreatingPlaylist(true);
    setSpotifyError(null);
    try {
      const token = await getToken();
      if (!token) { setSpotifyError('Not linked to Spotify'); setCreatingPlaylist(false); return; }
      const meRes = await fetch('https://api.spotify.com/v1/me', { headers: { Authorization: `Bearer ${token}` } });
      const me = await meRes.json();
      const date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const plRes = await fetch(`https://api.spotify.com/v1/users/${me.id}/playlists`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `MuseOn \u2014 ${date}`,
          description: `${playedArchive.length} crowd-voted tracks from a MuseOn event`,
          public: false,
        }),
      });
      const pl = await plRes.json();
      const uris = playedArchive.map(s => `spotify:track:${s.id}`);
      for (let i = 0; i < uris.length; i += 100) {
        await fetch(`https://api.spotify.com/v1/playlists/${pl.id}/tracks`, {
          method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ uris: uris.slice(i, i + 100) }),
        });
      }
      await fetch(`${apiBase}/api/spotify/played/clear`, { method: 'POST' }).catch(() => {});
      setPlayedArchive([]);
      setPlaylistUrl(pl.external_urls?.spotify || null);
    } catch (err) {
      setSpotifyError(`Playlist creation failed: ${err.message}`);
    }
    setCreatingPlaylist(false);
  };

  // Push now-playing state to Pi so phone portals can display it.
  // Also push the Spotify access token to musei.one so the Dart server can
  // serve the live Spotify queue to domain users.
  useEffect(() => {
    const payload = nowPlayingTrackId
      ? { playing: true, id: nowPlayingTrackId, label: nowPlaying || '' }
      : { playing: false };
    fetch(`${apiBase}/api/spotify/playing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});

    if (spotifyLoggedIn) {
      getToken().then(token => {
        if (!token) return;
        fetch(`${RAILWAY_BASE}/push/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Push-Secret': 'pimesh-push-2025' },
          body: JSON.stringify({ access_token: token }),
        }).catch(() => {});
      });
    }
  }, [nowPlaying, nowPlayingTrackId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClearQueue = () => {
    setNowPlaying(null); setNowPlayingTrackId(null);
    setPlayedSongs([]); setSpotifyQueue([]);
  };

  // Push all pool songs to Spotify queue in vote-rank order
  const pushAllToSpotify = async () => {
    if (!spotifyLoggedIn || agg.length === 0) return;
    setPushing(true);
    const queued = [];
    for (const song of agg) {
      if (!song.trackId || song.label === nowPlaying) continue;
      try {
        const token = await getToken();
        if (!token) break;
        await fetch(
          `https://api.spotify.com/v1/me/player/queue?uri=${encodeURIComponent(`spotify:track:${song.trackId}`)}`,
          { method: "POST", headers: { Authorization: `Bearer ${token}` } }
        );
        queued.push({ label: song.label, trackId: song.trackId });
      } catch {}
    }
    if (queued.length > 0) setSpotifyQueue(queued);
    setPushing(false);
  };

  // ── Spotify OAuth + playback helpers ────────────────────────────────────────
  const SPOTIFY_CLIENT_ID   = "ec614a018c3f413f8fe59b093ffbd44a";
  const SPOTIFY_REDIRECT    = `${RAILWAY_BASE}/callback`;
  const SPOTIFY_SCOPE       = "user-modify-playback-state user-read-playback-state playlist-modify-private user-read-private";
  const LS_REFRESH          = "museon_spotify_refresh";
  const LS_TOKEN            = "museon_spotify_token";
  const LS_EXPIRY           = "museon_spotify_expiry";

  const spotifyTokenRef      = useRef(null);
  const spotifyRefreshRef    = useRef(null);
  const prevTrackRef         = useRef(null); // {id, title, artist, label}
  const isFetchingPlayback   = useRef(false);
  const lastQueuedRef        = useRef(null);  // last track id pushed to Spotify queue
  const playedArchiveRef     = useRef([]);    // mirror of playedArchive for stale-closure-free reads

  // Restore session from localStorage on mount
  useEffect(() => {
    const refresh = localStorage.getItem(LS_REFRESH);
    if (!refresh) return;
    spotifyRefreshRef.current = refresh;
    // Restore cached access token if still valid (> 60 s left)
    const saved  = localStorage.getItem(LS_TOKEN);
    const expiry = parseInt(localStorage.getItem(LS_EXPIRY) || "0", 10);
    if (saved && Date.now() < expiry - 60_000) {
      spotifyTokenRef.current = saved;
    }
    setSpotifyLoggedIn(true);
    // Fetch current playback state silently
    const tok = spotifyTokenRef.current;
    if (tok) fetchSpotifyState(tok);
    else getToken().then(t => { if (t) fetchSpotifyState(t); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const _saveToken = (accessToken, expiresIn = 3600) => {
    spotifyTokenRef.current = accessToken;
    localStorage.setItem(LS_TOKEN,  accessToken);
    localStorage.setItem(LS_EXPIRY, String(Date.now() + expiresIn * 1000));
  };

  const getToken = async () => {
    // Return cached token if still valid
    const expiry = parseInt(localStorage.getItem(LS_EXPIRY) || "0", 10);
    if (spotifyTokenRef.current && Date.now() < expiry - 60_000) return spotifyTokenRef.current;
    spotifyTokenRef.current = null; // force refresh
    const refresh = spotifyRefreshRef.current || localStorage.getItem(LS_REFRESH);
    if (!refresh) return null;
    try {
      const r = await fetch(`${RAILWAY_BASE}/refresh`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!r.ok) return null;
      const d = await r.json();
      if (d.access_token) {
        _saveToken(d.access_token, d.expires_in || 3600);
        if (d.refresh_token) {
          spotifyRefreshRef.current = d.refresh_token;
          localStorage.setItem(LS_REFRESH, d.refresh_token);
        }
        return d.access_token;
      }
    } catch {}
    return null;
  };

  const fetchSpotifyState = async (token) => {
    try {
      const r = await fetch("https://api.spotify.com/v1/me/player/queue", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) return;
      const data = await r.json();
      const cp = data.currently_playing;
      if (cp && cp.type === "track") {
        const label = `${cp.name} \u2014 ${cp.artists.map(a => a.name).join(", ")}`;
        setNowPlaying(label);
        setNowPlayingTrackId(cp.id);
      }
      const next = (data.queue || []).filter(t => t.type === "track").slice(0, 5)
        .map(t => ({ label: `${t.name} \u2014 ${t.artists.map(a => a.name).join(", ")}`, trackId: t.id }));
      setSpotifyQueue(next);
    } catch {}
  };

  const handleSpotifyLogin = () => {
    if (spotifyLoggedIn) {
      spotifyTokenRef.current   = null;
      spotifyRefreshRef.current = null;
      localStorage.removeItem(LS_REFRESH);
      localStorage.removeItem(LS_TOKEN);
      localStorage.removeItem(LS_EXPIRY);
      setSpotifyLoggedIn(false);
      setNowPlaying(null); setNowPlayingTrackId(null); setSpotifyQueue([]); setSpotifyError(null);
      return;
    }
    const state = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const authUrl = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID, response_type: "code",
      redirect_uri: SPOTIFY_REDIRECT, scope: SPOTIFY_SCOPE, state,
    });
    const popup = window.open(authUrl, "spotify_auth", "width=500,height=700");
    setSpotifyPolling(true);
    setSpotifyError(null);
    let ticks = 0;
    const iv = setInterval(async () => {
      ticks++;
      try {
        const r = await fetch(`${RAILWAY_BASE}/token/${state}`, { cache: "no-store" });
        if (r.ok) {
          const d = await r.json();
          if (d.__error__) { clearInterval(iv); popup?.close(); setSpotifyPolling(false); setSpotifyError(d.__error__); return; }
          if (d.access_token) {
            clearInterval(iv); popup?.close();
            _saveToken(d.access_token, d.expires_in || 3600);
            spotifyRefreshRef.current = d.refresh_token || null;
            if (d.refresh_token) localStorage.setItem(LS_REFRESH, d.refresh_token);
            setSpotifyLoggedIn(true); setSpotifyPolling(false);
            fetchSpotifyState(d.access_token);
            return;
          }
        }
      } catch {}
      if (ticks >= 60) { clearInterval(iv); popup?.close(); setSpotifyPolling(false); setSpotifyError("OAuth timed out — try again"); }
    }, 3000);
  };

  const playTrack = async (label, trackId) => {
    setPlayedSongs(prev => nowPlaying && nowPlaying !== label && !prev.includes(nowPlaying) ? [...prev, nowPlaying] : prev);
    setNowPlaying(label);
    setNowPlayingTrackId(trackId || null);
    setSpotifyQueue(prev => prev.filter(s => s.label !== label));
    setSpotifyError(null);
    if (!trackId) return;
    const token = await getToken();
    if (!token) { setSpotifyError("Not linked to Spotify"); return; }
    let deviceId = null;
    try {
      const dr = await fetch("https://api.spotify.com/v1/me/player/devices", { headers: { Authorization: `Bearer ${token}` } });
      if (dr.ok) {
        const { devices = [] } = await dr.json();
        const active = devices.find(d => d.is_active) || devices[0] || null;
        deviceId = active?.id || null;
      }
    } catch {}
    const playUrl = "https://api.spotify.com/v1/me/player/play" + (deviceId ? `?device_id=${deviceId}` : "");
    try {
      const pr = await fetch(playUrl, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ uris: [`spotify:track:${trackId}`] }),
      });
      if (pr.status === 404) setSpotifyError("No active Spotify device — open Spotify on any device first");
      else if (pr.status === 401) { spotifyTokenRef.current = null; setSpotifyError("Spotify token expired — re-link"); }
      else if (!pr.ok) setSpotifyError(`Spotify error ${pr.status}`);
    } catch { setSpotifyError("Could not reach Spotify"); }
  };

  const skipTrack = () => {
    const voteQueue = agg.filter(s => s.label !== nowPlaying && !playedSongs.includes(s.label));
    const next = voteQueue.length > 0 ? voteQueue[0]
      : spotifyQueue.filter(s => s.label !== nowPlaying && !playedSongs.includes(s.label))[0] || null;
    if (next) playTrack(next.label, next.trackId);
    else {
      setPlayedSongs(prev => nowPlaying && !prev.includes(nowPlaying) ? [...prev, nowPlaying] : prev);
      setNowPlaying(null); setNowPlayingTrackId(null);
    }
  };

  return (
    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>

      {/* ── LEFT PANEL ────────────────────────────────────────────────────── */}
      <div style={{flex:"1 1 300px",display:"flex",flexDirection:"column",gap:12}}>

        {/* Status card */}
        <div className="card">
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14}}>
            <span className="status-dot dot-green"/>
            <div style={{flex:1}}>
              <div style={{fontWeight:800,fontSize:15}}>🎵 Music Vote</div>
              <div className="mono" style={{fontSize:10,color:C.textMuted}}>
                Always live · nominations open · updates every 3 s
              </div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
            {[
              {l:"In Pool",   v:agg.length,          c:C.green},
              {l:"Top Votes", v:agg[0]?.count || 0,  c:C.pink},
              {l:"Played",    v:playedArchive.length, c:C.textMuted},
            ].map(s => (
              <div key={s.l} style={{textAlign:"center",padding:"7px",background:C.bg,borderRadius:8,border:`1px solid ${C.border}`}}>
                <div style={{fontSize:20,fontWeight:800,color:s.c}}>{s.v}</div>
                <div style={{fontSize:9,color:C.textMuted}}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Spotify card */}
        <div className="card-sm">
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:30,height:30,borderRadius:"50%",background:"#1DB954",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,flexShrink:0}}>{"\u266b"}</div>
            <div style={{flex:1}}>
              <div style={{fontWeight:700,fontSize:13}}>Spotify</div>
              <div style={{fontSize:10,color:C.textMuted}}>
                {spotifyLoggedIn ? "Logged in · playback enabled"
                  : spotifyPolling ? "Opening browser → polling musei.one…"
                  : "OAuth via musei.one/callback"}
              </div>
            </div>
            <button className={`btn btn-spotify btn-sm ${spotifyLoggedIn?"active":""}`}
              onClick={handleSpotifyLogin} disabled={spotifyPolling}>
              {spotifyPolling && <span className="spinner"/>}
              {spotifyLoggedIn ? "Unlink" : spotifyPolling ? "Waiting…" : "Link Spotify"}
            </button>
          </div>

          {spotifyLoggedIn && nowPlaying && (
            <div style={{marginTop:10,padding:"7px 10px",background:C.bg,borderRadius:8,
              border:`1px solid ${C.spotify}33`,display:"flex",alignItems:"center",gap:8}}>
              <span className="status-dot dot-spotify"/>
              <div>
                <div style={{fontSize:9,color:C.textMuted}}>NOW PLAYING</div>
                <div style={{fontSize:12,fontWeight:600,color:C.spotify}}>{nowPlaying}</div>
              </div>
            </div>
          )}

          {spotifyError && (
            <div style={{marginTop:8,padding:"6px 10px",background:C.red+"12",borderRadius:7,
              border:`1px solid ${C.red}33`,fontSize:11,color:C.red}}>{spotifyError}</div>
          )}

          {spotifyLoggedIn && agg.length > 0 && (
            <button className="btn btn-spotify btn-sm" style={{marginTop:10,width:"100%",opacity:pushing?0.6:1}}
              onClick={pushAllToSpotify} disabled={pushing}>
              {pushing ? "Pushing…" : `\u25b6 Push All ${agg.length} Songs to Spotify Queue`}
            </button>
          )}

          {/* Event playlist — shown when played songs exist from this or a previous session */}
          {playedArchive.length > 0 && (
            <div style={{marginTop:10,padding:"10px 12px",background:C.bg,borderRadius:8,
              border:`1px solid ${C.accent}33`}}>
              <div style={{fontSize:10,color:C.textMuted,marginBottom:6}}>
                EVENT PLAYLIST · {playedArchive.length} played song{playedArchive.length !== 1 ? 's' : ''}
              </div>
              {playlistUrl ? (
                <a href={playlistUrl} target="_blank" rel="noreferrer"
                  style={{display:"block",fontSize:12,fontWeight:700,color:"#1DB954",textDecoration:"none",
                    padding:"6px 0"}}>
                  ✓ Open playlist in Spotify →
                </a>
              ) : (
                <button className="btn btn-sm" style={{width:"100%",
                  background:"#1DB95418",color:"#1DB954",border:"1px solid #1DB95444",
                  opacity:creatingPlaylist?0.6:1}}
                  onClick={createEventPlaylist} disabled={creatingPlaylist || !spotifyLoggedIn}>
                  {creatingPlaylist ? "Creating playlist…" : `Save as Spotify Playlist`}
                </button>
              )}
            </div>
          )}

          <div style={{fontSize:9,color:C.textMuted,marginTop:8,fontFamily:"JetBrains Mono,monospace"}}>
            Client ID: ec614a018c3f413f8fe59b093ffbd44a {"\u00b7"} Railway: {RAILWAY_BASE}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL ───────────────────────────────────────────────────── */}
      <div style={{flex:"1 1 320px",display:"flex",flexDirection:"column",gap:10}}>

        {/* View tabs */}
        <div style={{display:"flex",gap:3,alignItems:"center"}}>
          {[["queue","\ud83c\udfb6 Live Queue"],["leaderboard","\ud83c\udfb5 Leaderboard"]].map(([v, l]) => (
            <button key={v} className={`tab-btn ${viewMode===v?"active":""}`}
              onClick={() => setViewMode(v)} style={{padding:"5px 12px",fontSize:10}}>{l}</button>
          ))}
          <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.textMuted}}>
            <span style={{width:6,height:6,borderRadius:"50%",background:C.green,display:"inline-block"}}/>
            live
          </div>
        </div>

        {/* ── Queue view ── */}
        {viewMode === "queue" && (() => {
          const upNext     = combined.filter(s => s.label !== nowPlaying && !playedSongs.includes(s.label));
          const voteQueue  = upNext.filter(s => !s.fromSpotify);
          const nowEntry   = combined.find(s => s.label === nowPlaying);

          return (
            <div style={{display:"flex",flexDirection:"column",gap:10}}>

              {/* Now Playing */}
              <div style={{padding:"14px 16px",borderRadius:12,
                border:`1px solid ${C.green}44`,background:C.green+"08",
                position:"relative",overflow:"hidden"}}>
                <div style={{position:"absolute",inset:0,
                  background:`radial-gradient(ellipse at 20% 50%,${C.green}08,transparent 70%)`,
                  pointerEvents:"none"}}/>
                <div style={{fontSize:9,fontWeight:700,letterSpacing:".15em",color:C.green,
                  marginBottom:6,display:"flex",alignItems:"center",gap:6}}>
                  <span className="status-dot dot-green"/>NOW PLAYING
                </div>
                {nowPlaying ? (
                  <>
                    <div style={{fontSize:15,fontWeight:800,color:C.text,marginBottom:2,lineHeight:1.3}}>{nowPlaying}</div>
                    {nowEntry && <div style={{fontSize:10,color:C.textMuted,marginBottom:10}}>{nowEntry.count} vote{nowEntry.count!==1?"s":""}</div>}
                    <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
                      {spotifyLoggedIn && (
                        <button className="btn btn-sm"
                          style={{background:"#1DB95418",color:"#1DB954",border:"1px solid #1DB95433",fontSize:9,padding:"3px 9px",display:"flex",alignItems:"center",gap:4}}
                          onClick={() => nowPlayingTrackId && playTrack(nowPlaying, nowPlayingTrackId)}>
                          <span className="status-dot dot-spotify"/>{"\u25b6"} Replay
                        </button>
                      )}
                      {!spotifyLoggedIn && <span style={{fontSize:10,color:C.textMuted}}>Link Spotify to play</span>}
                      <button className="btn btn-sm btn-ghost" style={{fontSize:9}}
                        onClick={skipTrack} disabled={upNext.length===0 && !nowPlaying}>
                        {"\u23ed"} {upNext.length > 0 ? "Skip" : "End"}
                      </button>
                    </div>

                    {/* Progress bar */}
                    {playbackState && playbackState.durationMs > 0 && (() => {
                      const remaining = Math.max(0, playbackState.durationMs - playbackState.positionMs);
                      const pct  = Math.min(100, (playbackState.positionMs / playbackState.durationMs) * 100);
                      const mins = Math.floor(remaining / 60000);
                      const secs = Math.floor((remaining % 60000) / 1000);
                      return (
                        <div style={{marginTop:8}}>
                          <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:C.textMuted,marginBottom:3}}>
                            <span>{playbackState.isPlaying ? "\u23f1 ends in" : "\u23f8 paused"}</span>
                            <span className="mono">{mins}:{String(secs).padStart(2,"0")}</span>
                          </div>
                          <div style={{height:3,borderRadius:3,background:C.border,overflow:"hidden"}}>
                            <div style={{height:"100%",width:`${pct}%`,background:C.green,borderRadius:3,transition:"width 1s linear"}}/>
                          </div>
                        </div>
                      );
                    })()}

                    {spotifyError && <div style={{fontSize:10,color:C.red,marginTop:5}}>{spotifyError}</div>}
                  </>
                ) : (
                  <div style={{fontSize:13,color:C.textMuted,fontStyle:"italic"}}>
                    {agg.length === 0
                      ? "No songs in pool yet — waiting for nominations"
                      : "Pick a song below to start playing"}
                  </div>
                )}
              </div>

              {/* Up Next */}
              <div>
                <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}>
                  <div className="section-label" style={{margin:0}}>Up Next ({upNext.length})</div>
                  {voteQueue.length > 0 && <span style={{fontSize:9,color:C.accent,background:C.accent+"18",border:`1px solid ${C.accent}33`,borderRadius:10,padding:"1px 7px",fontFamily:"JetBrains Mono,monospace"}}>{voteQueue.length} voted</span>}
                </div>
                {upNext.length === 0
                  ? <div style={{fontSize:11,color:C.textMuted,padding:"10px 0"}}>Queue is empty</div>
                  : (
                    <div style={{display:"flex",flexDirection:"column",gap:5}}>
                      {upNext.slice(0, 10).map((s, i) => {
                        const isNominated = !s.fromSpotify;
                        const col = i===0 ? C.accent : i===1 ? C.textDim : C.textMuted;
                        return (
                          <div key={s.trackId || s.label} style={{display:"flex",alignItems:"center",gap:10,
                            padding:"9px 12px",borderRadius:9,
                            border:`1px solid ${i===0?C.accent+"33":isNominated?C.border:C.border+"88"}`,
                            background:i===0?C.accent+"06":C.bg,transition:"all .2s",
                            opacity:isNominated?1:0.75}}>
                            <span className="mono" style={{fontSize:11,color:col,fontWeight:700,minWidth:20}}>#{i+1}</span>
                            <span style={{flex:1,fontSize:12,fontWeight:i===0?700:500,color:i===0?C.text:C.textDim,
                              overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.label}</span>
                            <span className="mono" style={{fontSize:10,color:col,fontWeight:600,flexShrink:0}}>{s.count || 0}v</span>
                            <button className="btn btn-sm"
                              style={{background:C.green+"18",color:C.green,border:`1px solid ${C.green}33`,fontSize:9,flexShrink:0,padding:"3px 9px"}}
                              onClick={() => playTrack(s.label, s.trackId)}>{"\u25b6"}</button>
                          </div>
                        );
                      })}
                      {upNext.length > 10 && (
                        <div style={{fontSize:10,color:C.textMuted,textAlign:"center",padding:"4px 0"}}>
                          +{upNext.length - 10} more in queue
                        </div>
                      )}
                    </div>
                  )
                }
              </div>

              {/* Played history */}
              {playedSongs.length > 0 && (
                <div>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                    <div className="section-label">Played ({playedSongs.length})</div>
                    <button className="btn btn-sm btn-ghost" style={{fontSize:9,opacity:.6}} onClick={handleClearQueue}>Clear</button>
                  </div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                    {[...playedSongs].reverse().map((label, i) => (
                      <span key={i} style={{fontSize:10,color:C.textMuted,background:C.border+"33",
                        border:`1px solid ${C.border}`,borderRadius:20,padding:"3px 10px",
                        textDecoration:"line-through",opacity:.6,fontFamily:"JetBrains Mono,monospace"}}>
                        {label.length > 28 ? label.slice(0, 28) + "\u2026" : label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Leaderboard view ── */}
        {viewMode === "leaderboard" && (
          <div style={{flex:1}}>
            {combined.length === 0
              ? (
                <div style={{padding:"50px 0",textAlign:"center",color:C.textMuted,fontSize:13}}>
                  No songs in pool or Spotify queue yet {"\u2014"} waiting for nominations
                </div>
              )
              : (
                <div style={{display:"flex",flexDirection:"column",gap:4}}>
                  {combined.slice(0, 15).map((s, i) => {
                    const pct      = Math.round((s.count / maxVotes) * 100);
                    const col      = s.fromSpotify ? C.textMuted
                                   : i===0 ? C.pink : i===1 ? C.accent : i===2 ? C.amber : C.green;
                    const isPlaying = nowPlaying === s.label;
                    return (
                      <div key={s.label} className="song-bar-wrap">
                        <div className="song-bar-fill" style={{width:`${pct}%`,background:col+"44",borderRight:`2px solid ${col}`}}/>
                        <div className="song-bar-text">
                          <span className="mono" style={{fontSize:10,color:col,fontWeight:700,minWidth:16}}>#{i+1}</span>
                          <span style={{flex:1,fontSize:12,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.label}</span>
                          <span className="mono" style={{fontSize:10,color:col,fontWeight:700,flexShrink:0}}>{s.count}v</span>
                          {spotifyLoggedIn && s.trackId && (
                            <button className="btn btn-sm"
                              style={{background:isPlaying?"#1DB954":"#1DB95422",color:isPlaying?"#000":"#1DB954",
                                border:"1px solid #1DB95444",padding:"2px 8px",fontSize:9,flexShrink:0}}
                              onClick={() => playTrack(s.label, s.trackId)}>
                              {isPlaying ? "\u25b6 Playing" : "\u25b6"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </div>
        )}
      </div>
    </div>
  );
}
