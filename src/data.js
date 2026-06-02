import { C } from './theme';

// ─── Constants ───────────────────────────────────────────────────────────────
export const MAX_SLOTS = 15;
export const MAX_ACTIVE = 8;

export const BLE_SERVICE_UUID = "A1B2C3D4-E5F6-7890-ABCD-EF1234567890";
export const BLE_CHAR_UUID = "A1B2C3D5-E5F6-7890-ABCD-EF1234567891";
export const RAILWAY_BASE = "https://musei.one";

// ─── Pi access-point credentials (match your hostapd config) ─────────────────
export const PI_AP_SSID = "SurveyKiosk";
export const PI_AP_PASS = "survey123";
export const PI_AP_IP   = "http://192.168.4.1"; // Pi AP gateway IP

export const SURVEY_COLORS = ["Red","Blue","Green","Yellow","Purple","Orange"];
export const COLOR_MAP = {Red:"#ef4444",Blue:"#3b82f6",Green:"#22c55e",Yellow:"#eab308",Purple:"#a855f7",Orange:"#f97316"};



export const BOOT_STEPS = [
  {id:"hotspot",label:"Detect Cellular Hotspot",detail:"Scans usb0/wlan1 for phone tether",cmd:"nmcli dev status | grep -E 'usb|wifi'"},
  {id:"iface",label:"Assign Network Interfaces",detail:"wlan0=AP, usb0=uplink",cmd:"ip link set usb0 up && ip link set wlan0 up"},
  {id:"dnsmasq",label:"Start DHCP / DNS",detail:"192.168.42.2\u2013200, .local.pi DNS",cmd:"systemctl start dnsmasq"},
  {id:"hostapd",label:"Launch Access Point",detail:"SSID: MuseOn-42, WPA2-PSK",cmd:"systemctl start hostapd"},
  {id:"nat",label:"Enable NAT / IP Forwarding",detail:"Routes AP traffic through cellular",cmd:"iptables -t nat -A POSTROUTING -o usb0 -j MASQUERADE"},
  {id:"sqlite",label:"Init SQLite Registry",detail:"Users, queue, survey sessions",cmd:"python3 -c 'from db import init; init()'"},
  {id:"survey",label:"Start Survey HTTP Server",detail:"Port 8080 \u00b7 3-step SPA \u00b7 /submit \u00b7 /spotify/search",cmd:"python3 survey_server.py --port 8080"},
  {id:"mesh",label:"Start MuseOn WebSocket Server",detail:"Port 8765 \u00b7 local messaging relay",cmd:"python3 museon_server.py --port 8765"},
  {id:"connmgr",label:"Start Connection Manager",detail:"Tier scheduler \u00b7 slot enforcer \u00b7 LRU eviction",cmd:"python3 conn_manager.py --max-slots 15"},
];

// ─── Utility functions ──────────────────────────────────────────────────────
export function calcSlots(u) {
  const a = u.filter(x => x.tier === "active").length;
  const w = u.filter(x => x.tier === "warm").length;
  return { active: a, warm: w, cold: u.filter(x => x.tier === "cold").length, total: a + w };
}

export function genCode() {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({length:4}, () => c[Math.floor(Math.random()*c.length)]).join("");
}

const NAME_COLORS = [C.accent, C.green, C.amber, C.purple, C.pink, "#f97316", "#3b82f6", "#ec4899"];
export function nameColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return NAME_COLORS[Math.abs(h) % NAME_COLORS.length];
}

export function aggregateSongs(entries) {
  const freq = {};
  for (const r of entries) {
    for (let i = 0; i < r.topSongs.length; i++) {
      const label = r.topSongs[i];
      if (!label) continue;
      const id = i < r.topSongIds.length ? r.topSongIds[i] : "";
      const ex = freq[label];
      freq[label] = { count: (ex?.count || 0) + 1, trackId: ex?.trackId ? ex.trackId : id };
    }
  }
  return Object.entries(freq).map(([label, v]) => ({ label, count: v.count, trackId: v.trackId })).sort((a, b) => b.count - a.count);
}

// ─── Pi API discovery ────────────────────────────────────────────────────────
// When served from the Pi (nginx), same-origin ("") always works.
// When running in dev on localhost, try candidate IPs in priority order.
export const PI_CANDIDATES = [
  "http://192.168.4.1",        // Pi as Wi-Fi AP (primary — connect to Pi's network)
  "http://192.168.1.36",       // Pi on home LAN
  "http://RaspberryPi2.local", // mDNS fallback
];

// True when the browser is loading the app directly from the Pi (same-origin API works).
// Covers Pi AP mode (192.168.4.x), home LAN (192.168.x/10.x/172.x) and mDNS .local names.
export function piHosted() {
  const h = window.location.hostname;
  return (
    /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(h) ||
    h.endsWith('.local')
  );
}

// Mutable live binding — all importers see the update immediately (ESM live binding).
// • Pi-direct (local IP / .local): same-origin ""
// • Dev localhost OR external host (musei.one): probe PI_CANDIDATES
export let apiBase = piHosted() ? "" : PI_CANDIDATES[0];

export function setApiBase(url) { apiBase = url; }
