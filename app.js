/* ============================================================
   KAFILE - P2P tour tracker PWA (v5 - final)
   ============================================================ */
'use strict';

// ---------- i18n ----------
const I18N = {
  en: {
    appName: 'Kafile', subtitle: 'Peer-to-peer tour tracker',
    imGuide: "I'm a Guide", imTourist: "I'm a Tourist",
    yourRoomCode: 'Your Room Code', showQrToTourists: 'Show this QR or code to your tourists',
    startTour: 'Start Tour', back: 'Back',
    enterRoomCode: 'Enter Room Code', join: 'Join', scanQr: 'Scan QR Code',
    chat: 'Chat', send: 'Send', messagePlaceholder: 'Message...',
    myProfile: 'My Profile', firstName: 'First Name', lastName: 'Last Name', phone: 'Phone',
    save: 'Save', cancel: 'Cancel', close: 'Close',
    alertDistanceTitle: 'Alert Distance', alertDistanceLabel: 'Distance in meters',
    tourists: 'Tourists', distanceToGuide: 'Distance to guide',
    connected: 'Connected', connecting: 'Connecting...',
    connectionLost: 'Connection lost, waiting...',
    invalidCode: 'Invalid room code', cannotConnect: 'Could not connect to guide',
    cameraError: 'Camera unavailable', noTourists: 'No tourists yet',
    youAreFar: 'You are too far from the guide!',
    touristFar: 'A tourist is too far!',
    enterValidDistance: 'Please enter a valid distance',
    scanStop: 'Stop Scanning', waitingTourists: 'Waiting for tourists...',
    touristSingular: 'tourist connected', touristPlural: 'tourists connected',
    disconnected: 'disconnected', active: 'connected',
    tourStarted: 'Tour started', nickname: 'Nickname',
    sentYouMessage: 'sent you a message', profileSaved: 'Profile saved',
    me: 'Me', guide: 'Guide', roomCodeChanged: 'Room code changed (old ID still reserved)',
    geolocationUnsupported: 'Geolocation not supported'
  },
  tr: {
    appName: 'Kafile', subtitle: 'Eşten eşe tur takip sistemi',
    imGuide: 'Rehberim', imTourist: 'Turistim',
    yourRoomCode: 'Oda Kodunuz', showQrToTourists: 'Bu QR kodu veya kodu turistlerinize gösterin',
    startTour: 'Turu Başlat', back: 'Geri',
    enterRoomCode: 'Oda Kodu Girin', join: 'Katıl', scanQr: 'QR Kod Tara',
    chat: 'Sohbet', send: 'Gönder', messagePlaceholder: 'Mesaj...',
    myProfile: 'Profilim', firstName: 'Ad', lastName: 'Soyad', phone: 'Telefon',
    save: 'Kaydet', cancel: 'İptal', close: 'Kapat',
    alertDistanceTitle: 'Uyarı Mesafesi', alertDistanceLabel: 'Metre cinsinden mesafe',
    tourists: 'Turistler', distanceToGuide: 'Rehbere uzaklık',
    connected: 'Bağlı', connecting: 'Bağlanıyor...',
    connectionLost: 'Bağlantı koptu, bekleniyor...',
    invalidCode: 'Geçersiz oda kodu', cannotConnect: 'Rehbere bağlanılamadı',
    cameraError: 'Kamera kullanılamıyor', noTourists: 'Henüz turist yok',
    youAreFar: 'Rehberden çok uzaktasınız!',
    touristFar: 'Bir turist çok uzakta!',
    enterValidDistance: 'Lütfen geçerli bir mesafe girin',
    scanStop: 'Taramayı Durdur', waitingTourists: 'Turistler bekleniyor...',
    touristSingular: 'turist bağlı', touristPlural: 'turist bağlı',
    disconnected: 'bağlantı kesildi', active: 'bağlı',
    tourStarted: 'Tur başladı', nickname: 'Rumuz',
    sentYouMessage: 'size mesaj gönderdi', profileSaved: 'Profil kaydedildi',
    me: 'Ben', guide: 'Rehber', roomCodeChanged: 'Oda kodu değişti (eski ID hâlâ rezerve)',
    geolocationUnsupported: 'Konum desteklenmiyor'
  }
};

let lang = localStorage.getItem('kafile.lang') || 'en';
function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  document.querySelectorAll('.lang-switch button').forEach(b => { b.classList.toggle('active', b.dataset.lang === lang); });
  document.documentElement.lang = lang;
}
function setLang(newLang) { lang = newLang; localStorage.setItem('kafile.lang', lang); applyTranslations(); }

// ---------- State ----------
const PEER_PREFIX = 'kafile-';

const state = {
  role: null, roomCode: null, peer: null,
  myLocation: null, guideLocation: null, alertDistance: 50,
  tourists: new Map(), alertingTourists: new Set(), nicknameCounter: 0, tourStarted: false,
  myNickname: null, guideConn: null, connected: false,
  chatOpen: false, reconnectTimer: null
};
let reconnecting = false;
let touristInAlert = false;

// ---------- Audio ----------
let audioCtx = null, alertBeepTimer = null;
function ensureAudio() {
  try {
    if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  } catch (e) { console.warn('audio', e); }
}
function playBeep() {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.4);
  } catch (e) { console.warn('beep', e); }
}

// ---------- UI helpers ----------
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return Array.from(document.querySelectorAll(sel)); }
function showScreen(id) { $$('.screen').forEach(s => s.classList.remove('active')); if (id) $('#' + id).classList.add('active'); }
function showToast(msg, type) {
  const c = $('#toast-container'), el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' error' : ''); el.textContent = msg;
  c.appendChild(el); setTimeout(() => el.remove(), 3200);
}
function showLoading(on) { $('#loading').classList.toggle('active', on); }

// ---------- Haversine ----------
function haversine(a, b) {
  const R = 6371000, toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat), lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function formatDistance(m) { if (m == null || isNaN(m)) return '--'; if (m < 1000) return Math.round(m) + ' m'; return (m / 1000).toFixed(2) + ' km'; }

// ---------- Map ----------
let map = null, selfMarker = null, guideMarker = null;
const touristMarkers = {};
function markerIcon(color, label) {
  return L.divIcon({ className: '', html: `<div class="marker-pin" style="background:${color};">${label}</div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
}
function initMap() {
  if (map) return;
  map = L.map('map', { zoomControl: false }).setView([41.0, 29.0], 4);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
}
function updateSelfMarker() {
  if (!map || !state.myLocation) return;
  const ll = [state.myLocation.lat, state.myLocation.lng];
  const label = state.role === 'guide' ? 'G' : 'Me';
  const color = state.role === 'guide' ? '#dc2626' : '#2563eb';
  if (!selfMarker) { selfMarker = L.marker(ll, { icon: markerIcon(color, label) }).addTo(map); map.setView(ll, 16); }
  else selfMarker.setLatLng(ll);
}
function updateGuideMarker() {
  if (!map || !state.guideLocation) return;
  const ll = [state.guideLocation.lat, state.guideLocation.lng];
  if (!guideMarker) { guideMarker = L.marker(ll, { icon: markerIcon('#dc2626', 'G') }).addTo(map); map.setView(ll, 16); }
  else guideMarker.setLatLng(ll);
}
function updateTouristMarker(nickname, loc) {
  if (!map || !loc) return;
  const ll = [loc.lat, loc.lng];
  const shortLabel = nickname.split('-').pop() || 'T';
  if (!touristMarkers[nickname]) {
    touristMarkers[nickname] = L.marker(ll, { icon: markerIcon('#10b981', shortLabel) })
      .bindTooltip(nickname, { permanent: false, direction: 'top' }).addTo(map);
  } else touristMarkers[nickname].setLatLng(ll);
}

// ---------- Geolocation ----------
let geoWatchId = null, geoInterval = null;
function startGeolocation() {
  if (!navigator.geolocation) { showToast(t('geolocationUnsupported'), 'error'); return; }
  if (geoWatchId != null) return;
  geoWatchId = navigator.geolocation.watchPosition(
    (pos) => { state.myLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude }; updateSelfMarker(); recalcDistances(); },
    (err) => { console.warn('geo error', err); },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
  );
  geoInterval = setInterval(() => { if (state.myLocation) sendMyLocation(); }, 30000);
  setTimeout(() => { if (state.myLocation) sendMyLocation(); }, 1500);
}
function sendMyLocation() {
  if (!state.myLocation) return;
  const msg = { type: 'location', lat: state.myLocation.lat, lng: state.myLocation.lng, ts: Date.now() };
  if (state.role === 'tourist') { if (state.guideConn && state.guideConn.open) safeSend(state.guideConn, msg); }
  else state.tourists.forEach(tn => { if (tn.connected && tn.conn && tn.conn.open) safeSend(tn.conn, msg); });
}
function safeSend(conn, msg) { try { conn.send(msg); } catch (e) { console.warn('send err', e); } }

// ---------- Distance / Alerts ----------
function recalcDistances() {
  if (!state.myLocation) return;
  if (state.role === 'tourist') {
    if (state.guideLocation) {
      const d = haversine(state.myLocation, state.guideLocation);
      const el = $('#dist-val'); if (el) el.textContent = formatDistance(d);
      checkTouristAlert(d);
    }
  } else {
    state.tourists.forEach((tn, nick) => { if (tn.location) checkGuideAlertFor(nick, haversine(state.myLocation, tn.location)); });
  }
}
function checkTouristAlert(dist) {
  const over = dist > state.alertDistance;
  if (over && !touristInAlert) { touristInAlert = true; enterAlertBanner(t('youAreFar')); startAlertBeep(); }
  else if (!over && touristInAlert) { touristInAlert = false; exitAlertBanner(); stopAlertBeep(); }
}
function checkGuideAlertFor(nickname, dist) {
  const over = dist > state.alertDistance;
  const tn = state.tourists.get(nickname);
  if (!tn) return;
  if (over && !tn.inAlert) {
    tn.inAlert = true; state.alertingTourists.add(nickname);
    updateAlertBannerGuide(); startAlertBeep(); refreshTouristsListIfOpen();
  } else if (!over && tn.inAlert) {
    tn.inAlert = false; state.alertingTourists.delete(nickname);
    if (state.alertingTourists.size === 0) { exitAlertBanner(); stopAlertBeep(); }
    else updateAlertBannerGuide();
    refreshTouristsListIfOpen();
  }
}
function updateAlertBannerGuide() {
  if (state.alertingTourists.size === 0) { exitAlertBanner(); return; }
  enterAlertBanner(`${t('touristFar')} (${Array.from(state.alertingTourists).join(', ')})`);
}
function enterAlertBanner(text) { const b = $('#alert-banner'); b.textContent = text; b.style.display = 'block'; }
function exitAlertBanner() { $('#alert-banner').style.display = 'none'; }
function startAlertBeep() { playBeep(); if (alertBeepTimer) clearInterval(alertBeepTimer); alertBeepTimer = setInterval(playBeep, 10000); }
function stopAlertBeep() { if (alertBeepTimer) { clearInterval(alertBeepTimer); alertBeepTimer = null; } }

// ---------- Guide: Peer & Connections ----------
function generateCode() { return String(Math.floor(1000 + Math.random() * 9000)); }

async function createGuidePeer() {
  if (state.peer && !state.peer.destroyed) { try { state.peer.destroy(); } catch (e) {} state.peer = null; }
  await new Promise(r => setTimeout(r, 300));

  let code = localStorage.getItem('kafile.guideRoom');
  let isReuse = !!code;
  if (!code) code = generateCode();

  const attemptCreate = (code, retries) => new Promise((resolve, reject) => {
    let peer;
    try {
      peer = new Peer(PEER_PREFIX + code, {
        debug: 1,
        config: { iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' }
        ] }
      });
    } catch (e) { return reject(e); }

    let settled = false;
    peer.on('open', () => { if (settled) return; settled = true; resolve({ peer, code }); });
    peer.on('error', (err) => {
      console.warn('guide peer err', err);
      if (settled) { if (err.type === 'network' || err.type === 'server-error') schedulePeerReconnect(peer); return; }
      if (err.type === 'unavailable-id' && retries > 0) {
        try { peer.destroy(); } catch (e) {}
        setTimeout(() => { attemptCreate(code, retries - 1).then(resolve, reject); }, 2000);
      } else if (err.type === 'unavailable-id' && isReuse) {
        try { peer.destroy(); } catch (e) {}
        localStorage.removeItem('kafile.guideRoom');
        isReuse = false; code = generateCode();
        showToast(t('roomCodeChanged'), 'error');
        setTimeout(() => { attemptCreate(code, 8).then(resolve, reject); }, 2000);
      } else { settled = true; reject(err); }
    });
    peer.on('disconnected', () => schedulePeerReconnect(peer));
  });

  const result = await attemptCreate(code, 8);
  state.peer = result.peer;
  state.roomCode = result.code;
  localStorage.setItem('kafile.guideRoom', result.code);

  state.peer.on('connection', (conn) => handleGuideIncomingConnection(conn));
  state.peer.on('error', (err) => {
    console.warn('guide runtime peer err', err);
    if (err.type === 'network' || err.type === 'server-error') schedulePeerReconnect(state.peer);
  });
  state.peer.on('disconnected', () => schedulePeerReconnect(state.peer));
  return result;
}

function schedulePeerReconnect(peer) {
  setTimeout(() => {
    if (peer && !peer.destroyed && peer.disconnected) {
      try { peer.reconnect(); } catch (e) { console.warn('reconnect fail', e); }
    }
  }, 3000);
}

function handleGuideIncomingConnection(conn) {
  conn.on('data', (data) => handleGuideData(conn, data));
  conn.on('close', () => handleGuideConnClosed(conn));
  conn.on('error', (err) => console.warn('conn err', err));
}

function handleGuideConnClosed(conn) {
  const nick = conn.metadata && conn.metadata.nickname;
  if (!nick) return;
  const tn = state.tourists.get(nick);
  if (tn && tn.conn === conn) { tn.connected = false; refreshTouristsListIfOpen(); updateWaitingList(); }
}

function handleGuideData(conn, data) {
  if (!data || typeof data !== 'object') return;

  if (data.type === 'hello') {
    let nick = data.nickname;
    if (!nick) nick = generateUniqueNickname();
    else if (state.tourists.has(nick)) {
      const existing = state.tourists.get(nick);
      if (existing.conn && existing.conn !== conn) {
        try { existing.conn.close(); } catch (e) {}
        existing.connected = false;
      }
    }
    conn.metadata = { nickname: nick };

    let entry = state.tourists.get(nick);
    if (!entry) {
      entry = { conn, location: null, profile: null, connected: true, inAlert: false };
      state.tourists.set(nick, entry);
    } else { entry.conn = conn; entry.connected = true; }

    safeSend(conn, { type: 'welcome', nickname: nick, alertDistance: state.alertDistance });
    if (state.myLocation) safeSend(conn, { type: 'location', lat: state.myLocation.lat, lng: state.myLocation.lng, ts: Date.now() });
    safeSend(conn, { type: 'requestProfile' });

    updateWaitingList(); refreshTouristsListIfOpen();
    return;
  }

  const nick = conn.metadata && conn.metadata.nickname;
  if (!nick) return;
  const tn = state.tourists.get(nick);
  if (!tn) return;

  if (data.type === 'location') {
    tn.location = { lat: data.lat, lng: data.lng };
    if (state.tourStarted) {
      updateTouristMarker(nick, tn.location);
      if (state.myLocation) checkGuideAlertFor(nick, haversine(state.myLocation, tn.location));
    }
  } else if (data.type === 'chat') { handleIncomingChat(nick, data.text); }
  else if (data.type === 'profile') {
    tn.profile = { firstName: data.firstName || '', lastName: data.lastName || '', phone: data.phone || '' };
    if ($('#modal-tourist-detail').classList.contains('open') && $('#td-nickname').textContent === nick) fillTouristDetail(nick);
  }
}

function generateUniqueNickname() {
  let nick;
  do { state.nicknameCounter++; nick = 'Tourist-' + String(state.nicknameCounter).padStart(3, '0'); }
  while (state.tourists.has(nick));
  return nick;
}

// ---------- Guide Wait ----------
function renderGuideWait() {
  $('#code-display').textContent = state.roomCode;
  const qr = $('#qr-container'); qr.innerHTML = '';
  try { new QRCode(qr, { text: state.roomCode, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M }); }
  catch (e) { console.warn('qr err', e); }
  updateWaitingList();
}
function updateWaitingList() {
  const list = $('#waiting-list'); if (!list) return;
  const connected = Array.from(state.tourists.values()).filter(t => t.connected);
  list.innerHTML = '';
  if (connected.length === 0) {
    const d = document.createElement('div'); d.textContent = t('waitingTourists'); list.appendChild(d);
  } else {
    state.tourists.forEach((tn, nick) => {
      if (!tn.connected) return;
      const d = document.createElement('div'); d.textContent = '👤 ' + nick; list.appendChild(d);
    });
  }
}

// ---------- Tourist: Peer & Connections ----------
function setupTouristPeer() {
  if (state.peer && !state.peer.destroyed) return state.peer;
  state.peer = new Peer({
    debug: 1,
    config: { iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' }
    ] }
  });
  state.peer.on('disconnected', () => schedulePeerReconnect(state.peer));
  state.peer.on('error', (err) => {
    console.warn('tourist peer err', err);
    if (err.type === 'network' || err.type === 'server-error') schedulePeerReconnect(state.peer);
  });
  return state.peer;
}

function joinRoom(code) {
  return new Promise((resolve, reject) => {
    const peer = setupTouristPeer();
    if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} }

    const tryConnect = () => {
      const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
      let opened = false;
      const timeout = setTimeout(() => { if (!opened) { try { conn.close(); } catch (e) {} reject(new Error('timeout')); } }, 9000);
      conn.on('open', () => { opened = true; clearTimeout(timeout); resolve(conn); });
      conn.on('error', (err) => { if (!opened) { clearTimeout(timeout); reject(err); } });
    };

    if (peer.open) tryConnect();
    else {
      let done = false;
      peer.once('open', () => { if (done) return; done = true; tryConnect(); });
      setTimeout(() => { if (!done && !peer.open) { done = true; reject(new Error('peer timeout')); } }, 10000);
      peer.once('error', (err) => { if (done) return; done = true; reject(err); });
    }
  });
}

// FIX #3: hello already-open conn'de de gönderilir
function setupTouristConnection(conn) {
  if (state.guideConn && state.guideConn !== conn) {
    const old = state.guideConn;
    try { old.close(); } catch (e) {}
  }
  state.guideConn = conn;

  const sendHello = () => {
    const savedNick = localStorage.getItem('kafile.nickname.' + state.roomCode);
    safeSend(conn, { type: 'hello', nickname: savedNick || null });
  };
  if (conn.open) sendHello(); else conn.on('open', sendHello);

  conn.on('data', (data) => handleTouristData(data));
  conn.on('close', () => handleTouristDisconnect(conn));
  conn.on('error', (err) => { console.warn('tourist conn err', err); handleTouristDisconnect(conn); });
}

function handleTouristData(data) {
  if (!data || typeof data !== 'object') return;

  if (data.type === 'welcome') {
    state.myNickname = data.nickname;
    localStorage.setItem('kafile.nickname.' + state.roomCode, data.nickname);
    state.alertDistance = data.alertDistance || 50;
    const badge = $('#room-badge');
    if (badge && state.roomCode) badge.textContent = data.nickname;
    if (!state.connected) {
      state.connected = true; updateConnStatus();
      if (state.reconnectTimer) { clearInterval(state.reconnectTimer); state.reconnectTimer = null; }
      if (!$('#screen-map').classList.contains('active')) enterMapScreenForTourist();
    }
    return;
  }
  if (data.type === 'location') { state.guideLocation = { lat: data.lat, lng: data.lng }; updateGuideMarker(); recalcDistances(); return; }
  if (data.type === 'alertDistance') { state.alertDistance = data.value; recalcDistances(); return; }
  if (data.type === 'chat') { handleIncomingChat(t('guide'), data.text); return; }
  if (data.type === 'requestProfile') {
    const p = getMyProfile();
    if (p.firstName || p.lastName || p.phone) safeSend(state.guideConn, { type: 'profile', ...p });
    return;
  }
}

// FIX #3: yalnızca güncel bağlantı kapanınca state sıfırla
function handleTouristDisconnect(closingConn) {
  if (closingConn && state.guideConn && state.guideConn !== closingConn) return;
  state.connected = false;
  state.guideConn = null;
  updateConnStatus();
  if (!state.reconnectTimer && state.role === 'tourist' && state.roomCode) {
    state.reconnectTimer = setInterval(attemptTouristReconnect, 5000);
  }
}

// FIX #2: eşzamanlı reconnect'i engelle
async function attemptTouristReconnect() {
  if (reconnecting) return;
  if (state.role !== 'tourist' || !state.roomCode) {
    if (state.reconnectTimer) { clearInterval(state.reconnectTimer); state.reconnectTimer = null; }
    return;
  }
  if (state.connected) { if (state.reconnectTimer) { clearInterval(state.reconnectTimer); state.reconnectTimer = null; } return; }
  reconnecting = true;
  try {
    const peer = setupTouristPeer();
    if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} }
    const conn = await joinRoom(state.roomCode);
    setupTouristConnection(conn);
  } catch (e) { /* sonraki tickte tekrar */ }
  finally { reconnecting = false; }
}

// ---------- Enter Map ----------
function enterMapScreenForGuide() {
  state.tourStarted = true;
  document.body.dataset.role = 'guide';
  showScreen('screen-map');
  $('#room-badge').textContent = state.roomCode;
  updateConnStatus(); initMap();
  setTimeout(() => map.invalidateSize(), 100);
  startGeolocation();
  if (state.myLocation) {
    state.tourists.forEach(tn => { if (tn.connected && tn.conn && tn.conn.open) safeSend(tn.conn, { type: 'location', lat: state.myLocation.lat, lng: state.myLocation.lng, ts: Date.now() }); });
  }
  state.tourists.forEach((tn, nick) => { if (tn.location) updateTouristMarker(nick, tn.location); });
}

function enterMapScreenForTourist() {
  document.body.dataset.role = 'tourist';
  showScreen('screen-map');
  $('#room-badge').textContent = state.myNickname || state.roomCode;
  updateConnStatus(); initMap();
  setTimeout(() => map.invalidateSize(), 100);
  startGeolocation();
  setTimeout(() => sendMyLocation(), 800);
}

function updateConnStatus() {
  const el = $('#conn-status'); if (!el) return;
  if (state.role === 'guide') {
    const count = Array.from(state.tourists.values()).filter(t => t.connected).length;
    el.textContent = count + ' ' + t(count === 1 ? 'touristSingular' : 'touristPlural');
    el.className = 'conn-status connected';
  } else {
    if (state.connected) { el.textContent = t('connected'); el.className = 'conn-status connected'; }
    else { el.textContent = t('connectionLost'); el.className = 'conn-status disconnected'; }
  }
}

// ---------- Chat ----------
function openChat() { state.chatOpen = true; $('#chat-sheet').classList.add('open'); }
function closeChat() { state.chatOpen = false; $('#chat-sheet').classList.remove('open'); }
function appendChat(nick, text, mine) {
  const box = $('#chat-messages'), div = document.createElement('div');
  div.className = 'chat-msg ' + (mine ? 'me' : 'other');
  const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = nick;
  const body = document.createElement('span'); body.textContent = text;
  div.appendChild(meta); div.appendChild(body); box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}
function sendChat() {
  const input = $('#chat-input'), text = input.value.trim(); if (!text) return;
  input.value = '';
  if (state.role === 'tourist') {
    if (!state.guideConn || !state.guideConn.open) { showToast(t('connectionLost'), 'error'); return; }
    safeSend(state.guideConn, { type: 'chat', text });
    appendChat(t('me'), text, true);
  } else {
    state.tourists.forEach(tn => { if (tn.connected && tn.conn && tn.conn.open) safeSend(tn.conn, { type: 'chat', text }); });
    appendChat(t('guide'), text, true);
  }
}
function handleIncomingChat(from, text) {
  appendChat(from, text, false);
  if (!state.chatOpen) showToast(`${from} ${t('sentYouMessage')}`);
}

// ---------- Profile ----------
function getMyProfile() { try { return JSON.parse(localStorage.getItem('kafile.profile') || '{}'); } catch (e) { return {}; } }
function saveMyProfile(p) { localStorage.setItem('kafile.profile', JSON.stringify(p)); }
function openProfileModal() {
  const p = getMyProfile();
  $('#p-first').value = p.firstName || ''; $('#p-last').value = p.lastName || ''; $('#p-phone').value = p.phone || '';
  $('#modal-profile').classList.add('open');
}
function submitProfile() {
  const p = { firstName: $('#p-first').value.trim(), lastName: $('#p-last').value.trim(), phone: $('#p-phone').value.trim() };
  saveMyProfile(p);
  if (state.guideConn && state.guideConn.open) safeSend(state.guideConn, { type: 'profile', ...p });
  $('#modal-profile').classList.remove('open');
  showToast(t('profileSaved'));
}

// ---------- Alert Distance ----------
function openAlertModal() { $('#alert-dist-input').value = state.alertDistance; $('#modal-alert').classList.add('open'); }
function submitAlertDistance() {
  const v = parseFloat($('#alert-dist-input').value);
  if (!isFinite(v) || v <= 0) { showToast(t('enterValidDistance'), 'error'); return; }
  state.alertDistance = v;
  state.tourists.forEach(tn => { if (tn.connected && tn.conn && tn.conn.open) safeSend(tn.conn, { type: 'alertDistance', value: v }); });
  $('#modal-alert').classList.remove('open');
}

// ---------- Tourists List ----------
function openTouristsModal() { refreshTouristsList(); $('#modal-tourists').classList.add('open'); }
function refreshTouristsListIfOpen() { if ($('#modal-tourists').classList.contains('open')) refreshTouristsList(); }
function refreshTouristsList() {
  const box = $('#tourists-list'); box.innerHTML = '';
  if (state.tourists.size === 0) {
    const d = document.createElement('div'); d.textContent = t('noTourists');
    d.style.color = '#64748b'; d.style.padding = '10px 0'; box.appendChild(d); return;
  }
  state.tourists.forEach((tn, nick) => {
    const div = document.createElement('div');
    div.className = 'tourist-list-item';
    if (!tn.connected) div.classList.add('disconnected');
    if (tn.inAlert) div.classList.add('alerting');
    const nickEl = document.createElement('div'); nickEl.className = 'nick'; nickEl.textContent = nick;
    const stateEl = document.createElement('div'); stateEl.className = 'state';
    stateEl.textContent = tn.connected ? t('active') : t('disconnected');
    div.appendChild(nickEl); div.appendChild(stateEl);
    div.addEventListener('click', () => openTouristDetail(nick));
    box.appendChild(div);
  });
}
function openTouristDetail(nick) {
  const tn = state.tourists.get(nick); if (!tn) return;
  $('#td-nickname').textContent = nick;
  fillTouristDetail(nick);
  $('#modal-tourist-detail').classList.add('open');
  if (tn.conn && tn.conn.open) safeSend(tn.conn, { type: 'requestProfile' });
}
function fillTouristDetail(nick) {
  const tn = state.tourists.get(nick);
  if (!tn || !tn.profile) { $('#td-first').textContent = '-'; $('#td-last').textContent = '-'; $('#td-phone').textContent = '-'; return; }
  $('#td-first').textContent = tn.profile.firstName || '-';
  $('#td-last').textContent = tn.profile.lastName || '-';
  $('#td-phone').textContent = tn.profile.phone || '-';
}

// ---------- QR Scanner ----------
let scanStream = null, scanInterval = null, scanActive = false;
async function startScan() {
  if (scanActive) { stopScan(); return; }
  const video = $('#scan-video'), btn = $('#btn-scan');
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = scanStream;
    video.style.display = 'block';
    await video.play();
    scanActive = true;
    btn.textContent = t('scanStop');

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    scanInterval = setInterval(() => {
      if (video.readyState !== video.HAVE_ENOUGH_DATA) return;
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      try {
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data) {
          const m = String(code.data).match(/\d{4}/);
          if (m) { stopScan(); $('#code-input').value = m[0]; attemptJoin(); }
        }
      } catch (e) { /* ignore */ }
    }, 250);
  } catch (e) { console.warn('camera err', e); showToast(t('cameraError'), 'error'); }
}
function stopScan() {
  scanActive = false;
  if (scanInterval) { clearInterval(scanInterval); scanInterval = null; }
  if (scanStream) { scanStream.getTracks().forEach(tr => tr.stop()); scanStream = null; }
  const video = $('#scan-video'); video.style.display = 'none'; video.srcObject = null;
  $('#btn-scan').textContent = t('scanQr');
}

// ---------- Join Flow ----------
async function attemptJoin() {
  const raw = $('#code-input').value.trim();
  const code = (raw.match(/\d{4}/) || [])[0];
  if (!code) { showToast(t('invalidCode'), 'error'); return; }

  ensureAudio();
  state.role = 'tourist';
  state.roomCode = code;
  localStorage.setItem('kafile.touristRoom', code);

  showLoading(true);
  try {
    const conn = await joinRoom(code);
    setupTouristConnection(conn);
    // FIX #8: welcome 8sn içinde gelmezse bağlantıyı iptal et ve reconnect başlat
    setTimeout(() => {
      if (!state.connected && state.guideConn === conn) {
        try { conn.close(); } catch (e) {}
        handleTouristDisconnect(conn);
      }
    }, 8000);
    showLoading(false);
  } catch (e) {
    showLoading(false);
    showToast(t('cannotConnect'), 'error');
    state.role = null; state.roomCode = null;
  }
}

// ---------- Wire Events ----------
function wireEvents() {
  $('#btn-guide').addEventListener('click', async () => {
    ensureAudio();
    state.role = 'guide';
    document.body.dataset.role = 'guide';
    showLoading(true);
    try {
      await createGuidePeer();
      renderGuideWait();
      showScreen('screen-guide-wait');
    } catch (e) {
      console.warn(e); showToast('Could not create room', 'error');
      state.role = null; document.body.dataset.role = '';
    } finally { showLoading(false); }
  });

  $('#btn-tourist').addEventListener('click', () => {
    ensureAudio();
    state.role = 'tourist';
    showScreen('screen-join');
    const last = localStorage.getItem('kafile.touristRoom');
    if (last) $('#code-input').value = last;
  });

  $('#btn-guide-back').addEventListener('click', () => {
    if (state.peer && !state.peer.destroyed) { try { state.peer.destroy(); } catch (e) {} }
    state.peer = null; state.role = null; state.tourists.clear(); state.roomCode = null;
    document.body.dataset.role = '';
    showScreen('screen-role');
  });

  $('#btn-join-back').addEventListener('click', () => {
    stopScan();
    if (state.reconnectTimer) { clearInterval(state.reconnectTimer); state.reconnectTimer = null; }
    state.role = null; state.roomCode = null;
    showScreen('screen-role');
  });

  $('#btn-start-tour').addEventListener('click', () => { ensureAudio(); enterMapScreenForGuide(); });

  $('#btn-join').addEventListener('click', () => { stopScan(); attemptJoin(); });
  $('#code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); attemptJoin(); } });
  $('#code-input').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
  $('#btn-scan').addEventListener('click', startScan);

  $('#btn-open-chat').addEventListener('click', openChat);
  $('#chat-close').addEventListener('click', closeChat);
  $('#chat-send').addEventListener('click', sendChat);
  $('#chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });

  $('#btn-open-profile').addEventListener('click', () => { ensureAudio(); openProfileModal(); });
  $('#p-save').addEventListener('click', submitProfile);
  $('#btn-open-alert').addEventListener('click', () => { ensureAudio(); openAlertModal(); });
  $('#alert-dist-save').addEventListener('click', submitAlertDistance);
  $('#btn-open-tourists').addEventListener('click', () => { ensureAudio(); openTouristsModal(); });

  document.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close-modal')) {
      const m = e.target.closest('.modal'); if (m) m.classList.remove('open');
    }
  });

  $$('.lang-switch button').forEach(b => { b.addEventListener('click', () => setLang(b.dataset.lang)); });

  // FIX #7: guide uygulama kapanırken PeerJS ID'sini serbest bırak
  const releaseGuidePeer = () => {
    if (state.role === 'guide' && state.peer && !state.peer.destroyed) {
      try { state.peer.destroy(); } catch (e) {}
    }
  };
  window.addEventListener('pagehide', (e) => { if (!e.persisted) releaseGuidePeer(); });
  window.addEventListener('beforeunload', releaseGuidePeer);
}

// ---------- Init ----------
async function init() {
  applyTranslations();
  wireEvents();
  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('./sw.js'); } catch (e) { console.warn('SW reg failed', e); }
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();