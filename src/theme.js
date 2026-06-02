// ─── Theme ────────────────────────────────────────────────────────────────────
export const C = {
  bg:"#07090f", card:"#121a28", border:"#1a2640",
  accent:"#00d4ff", green:"#00ff9d", amber:"#ffb300", red:"#ff4757",
  purple:"#b06aff", pink:"#ff6ab0", spotify:"#1DB954",
  text:"#e2e8f0", textMuted:"#4a6080", textDim:"#7a9ab8",
};

export const css = `
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Syne:wght@400;600;800&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  body{background:${C.bg};color:${C.text};font-family:'Syne',sans-serif;min-height:100vh}
  .mono{font-family:'JetBrains Mono',monospace}
  ::-webkit-scrollbar{width:4px;height:4px}
  ::-webkit-scrollbar-track{background:${C.bg}}
  ::-webkit-scrollbar-thumb{background:${C.border};border-radius:2px}
  @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.85)}}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
  @keyframes slideIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  @keyframes ticker{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
  @keyframes voteIn{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:translateX(0)}}
  @keyframes spin{to{transform:rotate(360deg)}}
  .tab-btn{background:none;border:none;cursor:pointer;padding:8px 14px;border-radius:8px;
    font-family:'Syne',sans-serif;font-size:11px;font-weight:600;letter-spacing:.07em;
    text-transform:uppercase;transition:all .2s;color:${C.textMuted}}
  .tab-btn:hover{color:${C.text};background:${C.border}22}
  .tab-btn.active{background:${C.accent}15;color:${C.accent};border:1px solid ${C.accent}44}
  .btn{border:none;cursor:pointer;border-radius:8px;font-family:'Syne',sans-serif;
    font-weight:600;letter-spacing:.05em;transition:all .2s;display:inline-flex;align-items:center;gap:6px}
  .btn-primary{background:${C.accent};color:#000;padding:9px 18px;font-size:12px}
  .btn-primary:hover{background:#00eeff;transform:translateY(-1px)}
  .btn-primary:disabled{background:${C.border};color:${C.textMuted};cursor:not-allowed;transform:none}
  .btn-sm{padding:5px 11px!important;font-size:10px!important}
  .btn-danger{background:${C.red}18;color:${C.red};border:1px solid ${C.red}33;padding:6px 12px;font-size:11px}
  .btn-danger:hover{background:${C.red}30}
  .btn-success{background:${C.green}18;color:${C.green};border:1px solid ${C.green}33;padding:6px 12px;font-size:11px}
  .btn-ghost{background:${C.border}44;color:${C.textDim};border:1px solid ${C.border};padding:6px 12px;font-size:11px}
  .btn-ghost:hover{background:${C.border};color:${C.text}}
  .btn-purple{background:${C.purple}18;color:${C.purple};border:1px solid ${C.purple}33;padding:6px 12px;font-size:11px}
  .btn-spotify{background:#1DB95422;color:#1DB954;border:1px solid #1DB95444;padding:6px 12px;font-size:11px}
  .btn-spotify:hover{background:#1DB95440}
  .btn-spotify.active{background:#1DB954;color:#000}
  .card{background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:18px}
  .card-sm{background:${C.card};border:1px solid ${C.border};border-radius:10px;padding:11px 13px}
  .status-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0}
  .dot-green{background:${C.green};animation:pulse 2s infinite}
  .dot-amber{background:${C.amber};animation:pulse 1.4s infinite}
  .dot-red{background:${C.red}}
  .dot-gray{background:${C.textMuted}}
  .dot-spotify{background:#1DB954;animation:pulse 2s infinite}
  .input-field{background:${C.bg};border:1px solid ${C.border};color:${C.text};
    border-radius:8px;padding:8px 12px;font-family:'JetBrains Mono',monospace;
    font-size:12px;outline:none;transition:border-color .2s;width:100%}
  .input-field:focus{border-color:${C.accent}}
  .input-field::placeholder{color:${C.textMuted}}
  .badge{font-family:'JetBrains Mono',monospace;font-size:9px;padding:2px 6px;
    border-radius:4px;font-weight:600;letter-spacing:.05em}
  .badge-green{background:${C.green}18;color:${C.green};border:1px solid ${C.green}33}
  .badge-amber{background:${C.amber}18;color:${C.amber};border:1px solid ${C.amber}33}
  .badge-blue{background:${C.accent}18;color:${C.accent};border:1px solid ${C.accent}33}
  .badge-red{background:${C.red}18;color:${C.red};border:1px solid ${C.red}33}
  .badge-purple{background:${C.purple}18;color:${C.purple};border:1px solid ${C.purple}33}
  .badge-pink{background:${C.pink}18;color:${C.pink};border:1px solid ${C.pink}33}
  .badge-gray{background:${C.border}44;color:${C.textMuted};border:1px solid ${C.border}}
  .badge-spotify{background:#1DB95418;color:#1DB954;border:1px solid #1DB95433}
  .msg-bubble{max-width:74%;padding:9px 13px;border-radius:12px;font-size:13px;line-height:1.55;animation:slideIn .18s ease}
  .msg-out{background:${C.accent}1a;border:1px solid ${C.accent}33;color:${C.text};align-self:flex-end;border-bottom-right-radius:3px}
  .msg-in{background:${C.card};border:1px solid ${C.border};color:${C.text};align-self:flex-start;border-bottom-left-radius:3px}
  .msg-system{background:transparent;color:${C.textMuted};font-size:10px;font-family:'JetBrains Mono',monospace;
    align-self:center;border:1px solid ${C.border}44;padding:3px 10px;border-radius:20px}
  .toggle{width:38px;height:20px;border-radius:10px;border:none;cursor:pointer;position:relative;transition:background .2s;flex-shrink:0}
  .toggle::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:white;transition:transform .2s}
  .toggle.on{background:${C.green}}
  .toggle.on::after{transform:translateX(18px)}
  .toggle.off{background:${C.border}}
  .progress-bar{height:4px;border-radius:2px;background:${C.border};overflow:hidden}
  .progress-fill{height:100%;border-radius:2px;background:linear-gradient(90deg,${C.accent},${C.green});transition:width .5s ease}
  .log-line{font-family:'JetBrains Mono',monospace;font-size:10px;padding:1px 0;line-height:1.7;color:#7a9ab8}
  .log-line.ok{color:${C.green}}
  .log-line.err{color:${C.red}}
  .log-line.info{color:${C.accent}}
  .log-line.warn{color:${C.amber}}
  .log-line.sys{color:${C.purple}}
  .section-label{font-size:10px;font-weight:700;color:${C.textMuted};letter-spacing:.12em;text-transform:uppercase;margin-bottom:8px}
  .ticker-wrap{overflow:hidden;white-space:nowrap}
  .ticker-inner{display:inline-block;animation:ticker 40s linear infinite}
  .user-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid ${C.border};
    border-radius:10px;background:${C.bg};transition:all .2s;cursor:pointer}
  .user-row:hover{border-color:${C.accent}33}
  .song-bar-wrap{position:relative;height:38px;border-radius:8px;overflow:hidden;background:${C.border}22;margin-bottom:5px}
  .song-bar-fill{position:absolute;top:0;left:0;height:100%;border-radius:8px;transition:width .7s cubic-bezier(.4,0,.2,1)}
  .song-bar-text{position:relative;z-index:1;display:flex;align-items:center;height:38px;padding:0 10px;gap:8px;font-size:12px}
  .vote-entry{animation:voteIn .25s ease;padding:9px 12px;border:1px solid ${C.border};border-radius:8px;background:${C.bg};margin-bottom:5px}
  .song-result{padding:8px 11px;border-radius:7px;cursor:pointer;transition:background .12s;display:flex;align-items:center;gap:9px}
  .song-result:hover{background:${C.border}44}
  .chip{display:inline-flex;align-items:center;gap:5px;background:${C.accent}15;border:1px solid ${C.accent}44;border-radius:20px;padding:3px 10px 3px 5px;font-size:11px;color:${C.accent};font-weight:600;animation:voteIn .2s ease}
  .access-code{font-family:'JetBrains Mono',monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:${C.amber};text-align:center;padding:8px 0}
  .spinner{width:16px;height:16px;border:2px solid ${C.border};border-top-color:${C.accent};border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0}
  .step-dot{width:8px;height:8px;border-radius:50%;transition:all .2s}
  .spa-form{background:#fff;border-radius:14px;padding:20px;color:#111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:420px}
  .spa-label{font-size:12px;font-weight:600;color:#374151;margin-bottom:5px;margin-top:14px;display:block}
  .spa-input{width:100%;padding:10px 13px;border:1.5px solid #d1d5db;border-radius:9px;font-size:14px;outline:none;transition:border-color .2s;font-family:inherit}
  .spa-input:focus{border-color:#3b82f6}
  .spa-color-opt{display:flex;align-items:center;gap:6px;padding:7px 12px;border:1.5px solid #d1d5db;border-radius:20px;cursor:pointer;font-size:13px;font-weight:500;transition:all .15s;color:#374151}
  .spa-color-opt.selected{border-color:#3b82f6;background:#eff6ff;color:#1d4ed8}
  .spa-btn{flex:1;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer;transition:background .2s;font-family:inherit}
  .spa-btn:hover{background:#2563eb}
  .spa-btn:disabled{opacity:.5;cursor:default}
  .spa-btn-sec{background:#f3f4f6;color:#374151}
  .spa-btn-sec:hover{background:#e5e7eb}
  .spa-result{padding:8px 12px;cursor:pointer;border-bottom:1px solid #f3f4f6;display:flex;align-items:center;gap:9px;transition:background .1s;font-size:13px}
  .spa-result:last-child{border-bottom:none}
  .spa-result:hover{background:#eff6ff}
  .spa-chip{display:inline-flex;align-items:center;gap:5px;background:#eff6ff;border:1.5px solid #3b82f6;border-radius:20px;padding:3px 10px;font-size:12px;color:#1d4ed8;font-weight:500;margin:3px}
`;
