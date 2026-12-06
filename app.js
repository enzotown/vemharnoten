/* Vem har nöten? — minneslek för barn 4–7 år.
 *
 * Tre (eller fyra) stockar står i gläntan. Kotten lägger en nöt under en av dem,
 * lyfter så att barnet ser var den ligger, och byter sedan plats på stockarna.
 * Barnet pekar på den stock där nöten är.
 *
 * Spelet har inget förlusttillstånd: pekar barnet fel lyfter Kotten på båda
 * stockarna och visar var nöten låg, och rundan görs om med ett byte färre.
 */
(function () {
  'use strict';

  var c = document.getElementById('c');
  var ctx = c.getContext('2d');
  var W = 1024, H = 768, DPR = 1;
  window.__errs = [];
  window.onerror = function (m) { window.__errs.push(String(m)); };

  var K = {
    himmel: '#cfeaf6', himmel2: '#eef7e2',
    gras: '#8fd06e', grasD: '#5fa84a', grasL: '#a9dd88', grasM: '#77c25c',
    jord: '#c89b63', jordD: '#9a7143',
    bark: '#a9713d', barkD: '#7a4a22', barkL: '#c98f57', barkM: '#8d5a2c',
    ved: '#e9c894', vedL: '#f6ddb6', vedK: '#c79a5e',
    not: '#8a5a2b', notL: '#b8804a', notK: '#5f3a17',
    guld: '#ffd24a', guldK: '#dda52a',
    vit: '#fffdf6', ink: '#3d3529', tradK: '#6a4a26'
  };

  /* ---------------- ljud ---------------- */
  var aktx = null;
  function ac() {
    if (!aktx) {
      var T = window.AudioContext || window.webkitAudioContext;
      if (!T) return null;
      try { aktx = new T(); } catch (e) { return null; }
    }
    if (aktx.state === 'suspended') aktx.resume().catch(function () {});
    return aktx;
  }
  function ton(f, dur, vol, typ, till) {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = typ || 'sine';
    o.frequency.setValueAtTime(f, a.currentTime);
    if (till) o.frequency.exponentialRampToValueAtTime(Math.max(30, till), a.currentTime + dur);
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, a.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur + 0.02);
  }
  function brus(dur, vol, frekvens) {
    var a = ac(); if (!a) return;
    var n = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, n, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = a.createBufferSource(); src.buffer = buf;
    var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = frekvens || 1400; f.Q.value = 0.9;
    var g = a.createGain(); g.gain.value = vol || 0.12;
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
  }
  function ljudLyft() { ton(430, 0.07, 0.16, 'triangle', 300); brus(0.05, 0.05, 1800); }
  function ljudLagg() { ton(250, 0.09, 0.18, 'triangle', 170); brus(0.05, 0.05, 900); }
  function ljudByt() { brus(0.20, 0.07, 1100); ton(300, 0.16, 0.05, 'sine', 420); }
  function ljudRatt() { ton(660, 0.13, 0.20, 'triangle'); setTimeout(function () { ton(990, 0.20, 0.18, 'triangle'); }, 110); }
  function ljudNastan() { ton(330, 0.16, 0.14, 'sine', 250); }
  function ljudStjarna(n) {
    var skala = [523, 587, 659, 784, 880];
    ton(skala[Math.min(4, n)] || 660, 0.24, 0.16, 'triangle');
    setTimeout(function () { ton((skala[Math.min(4, n)] || 660) * 1.5, 0.20, 0.10, 'sine'); }, 90);
  }
  function ljudFest() {
    var skala = [523, 659, 784, 1047, 1319];
    skala.forEach(function (f, i) { setTimeout(function () { ton(f, 0.30, 0.16, 'triangle'); }, i * 130); });
  }

  /* ---------------- röst ---------------- */
  var texten = '', textTid = 9;
  function say(t) {
    texten = t; textTid = 0;
    if (window.__rost && window.__rost(t)) return true;
    return false;
  }

  /* ---------------- rundor ---------------- */
  var RUNDOR = [
    { n: 3, byten: 2, dur: 1.05 },
    { n: 3, byten: 3, dur: 0.90 },
    { n: 3, byten: 4, dur: 0.78 },
    { n: 4, byten: 4, dur: 0.68 }
  ];

  var G = {
    fas: 'intro', tid: 0, fasT: 0, lvl: 0, stj: 0, forsok: 0,
    n: 3, stumpar: [], byten: [], bi: 0, swapA: null, swapB: null, swapU: 0,
    gissT: 0, hintT: 99, ratt: false, felStump: null, festT: 0,
    startRuta: null, igenRuta: null, hogRuta: null, partiklar: [],
    kottenGlad: 0, kottenPek: 0
  };
  var L = {};

  function layout() {
    var land = W > H * 1.02;
    L.land = land;
    L.gy = H * (land ? 0.845 : 0.775);
    L.ks = Math.min(W, H) * (land ? 0.165 : 0.145);
    L.kx = Math.max(L.ks * 0.62, W * (land ? 0.115 : 0.135));
    /* stockarna får plats mellan Kotten och högerkanten, med hela stocken innanför */
    var vanster = L.kx + L.ks * 0.60 + Math.max(8, W * 0.012);
    var hoger = W - Math.max(8, W * 0.012);
    L.sw = Math.min((hoger - vanster) / Math.max(1, G.n - 1) * 0.62,
                    H * (land ? 0.235 : 0.205), W * (land ? 0.20 : 0.19));
    L.sw = Math.max(34, L.sw);
    L.xL = vanster + L.sw * 0.5;
    L.xR = hoger - L.sw * 0.5;
    L.sh = L.sw * 1.02;
    L.lyft = L.sh * 0.92;
    L.nutR = L.sw * 0.20;
    L.fs = Math.max(15, Math.min(W * 0.040, H * 0.040, 26));
    L.stjR = Math.max(10, Math.min(W, H) * 0.020);
    L.stjY = Math.max(28, H * 0.055);
    L.hogR = Math.max(22, Math.min(W, H) * 0.047);
    L.hogX = W - L.hogR - 14;
    L.hogY = L.stjY + L.hogR * 1.15;
    if (!land) L.hogY = Math.max(L.hogY, 74);
    L.pekR = Math.max(46, L.sw * 0.42);
    L.pek = L.pek || { x: W / 2, y: H / 2 };
  }

  function slotX(i) {
    if (G.n <= 1) return (L.xL + L.xR) / 2;
    return L.xL + (L.xR - L.xL) * i / (G.n - 1);
  }

  function stallIn() {
    for (var i = 0; i < G.stumpar.length; i++) {
      var st = G.stumpar[i];
      st.px = slotX(st.slot);
      st.py = 0;
    }
  }

  function byggByten(antal, n) {
    var par = [], forra = null;
    for (var k = 0; k < antal; k++) {
      var a, b, försok = 0;
      do {
        a = Math.floor(Math.random() * n);
        b = Math.floor(Math.random() * n);
        försok++;
      } while ((a === b || (forra && a === forra[0] && b === forra[1])) && försok < 40);
      if (a === b) b = (a + 1) % n;
      forra = [a, b];
      par.push([a, b]);
    }
    return par;
  }

  function nyRunda() {
    var R = RUNDOR[Math.min(RUNDOR.length - 1, G.lvl)];
    var byten = Math.max(1, R.byten - Math.min(2, G.forsok));
    G.n = R.n;
    G.stumpar = [];
    for (var i = 0; i < G.n; i++) {
      G.stumpar.push({ slot: i, nut: false, lift: 0, liftMal: 0, px: 0, py: 0, skak: 0, glod: 0 });
    }
    G.stumpar[Math.floor(Math.random() * G.n)].nut = true;
    G.byten = byggByten(byten, G.n);
    G.bi = 0; G.swapA = null; G.swapB = null; G.swapU = 0;
    G.fas = 'visa'; G.fasT = 0; G.ratt = false; G.felStump = null;
    G.hintT = 99; G.hjalpt = false;
    layout(); stallIn();
    say(G.lvl === 0 && G.forsok === 0 ? 'Titta på nöten!' : 'Titta noga!');
  }

  function borja() {
    G.lvl = 0; G.stj = 0; G.forsok = 0; G.partiklar = [];
    nyRunda();
  }

  function omstart() {
    G.lvl = 0; G.stj = 0; G.forsok = 0; G.partiklar = []; G.festT = 0;
    say('En gång till?');
    nyRunda();
  }

  function nasta() {
    if (G.lvl + 1 >= RUNDOR.length) { fest(); return; }
    G.lvl++; G.forsok = 0;
    say('Nu blir det svårare!');
    nyRunda();
  }

  function fest() {
    G.fas = 'fest'; G.festT = 0; G.stj = RUNDOR.length;
    ljudFest();
    say('Fest! Du hittade alla!');
    for (var i = 0; i < 26; i++) konfetti();
  }

  function gnistor(x, y, n) {
    for (var i = 0; i < n; i++) {
      G.partiklar.push({
        x: x, y: y, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 250 - 50,
        liv: 1, r: 3 + Math.random() * 5, rot: Math.random() * 6.28,
        f: [K.guld, K.vit, K.grasL, '#ffb3a0'][i % 4]
      });
    }
  }
  function konfetti() {
    G.partiklar.push({
      x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 130,
      liv: 1, r: 4 + Math.random() * 6, rot: Math.random() * 6.28, konf: 1,
      f: [K.guld, '#ff9fb2', '#8fd8ff', '#b6f0a0', K.vit][Math.floor(Math.random() * 5)]
    });
  }

  function peka() {
    /* vilken stock pekar fingret på? hela stocken är tryckyta, plus pekradie */
    var bäst = null, bästD = 1e9;
    for (var i = 0; i < G.stumpar.length; i++) {
      var st = G.stumpar[i];
      var d = Math.abs(L.pek.x - st.px);
      var yOk = L.pek.y > L.gy - L.sh - L.lyft - L.pekR && L.pek.y < L.gy + L.pekR;
      if (yOk && d < bästD) { bästD = d; bäst = st; }
    }
    if (bäst && bästD < Math.max(L.sw * 0.72, 62)) return bäst;
    return null;
  }

  function gissa(st) {
    G.gissT = 0;
    if (st.nut) {
      G.ratt = true; G.fas = 'ratt'; G.fasT = 0;
      st.liftMal = 1;
      ljudRatt(); ljudStjarna(G.lvl);
      gnistor(st.px, L.gy - L.sh * 0.5, 18);
      G.kottenGlad = 1;
      say('Rätt! Du hittade den!');
    } else {
      G.fas = 'fel'; G.fasT = 0; G.felStump = st;
      st.liftMal = 1;
      st.skak = 1;
      ljudNastan();
      say('Här var den inte.');
    }
  }

  function rattStump() {
    for (var i = 0; i < G.stumpar.length; i++) if (G.stumpar[i].nut) return G.stumpar[i];
    return null;
  }

  /* ---------------- uppdatering ---------------- */
  function uppdatera(dt) {
    G.tid += dt; G.fasT += dt; textTid += dt;
    if (G.hintT < 90) G.hintT += dt;
    if (G.kottenGlad > 0) G.kottenGlad = Math.max(0, G.kottenGlad - dt * 0.8);
    if (G.kottenPek > 0) G.kottenPek = Math.max(0, G.kottenPek - dt * 1.1);

    for (var i = G.partiklar.length - 1; i >= 0; i--) {
      var p = G.partiklar[i];
      p.vy += (p.konf ? 60 : 900) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * (p.konf ? 3 : 6);
      p.liv -= dt * (p.konf ? 0.22 : 1.5);
      if (p.liv <= 0 || p.y > H + 40) G.partiklar.splice(i, 1);
    }

    /* lyft och sänk mjukt */
    for (i = 0; i < G.stumpar.length; i++) {
      var st = G.stumpar[i];
      st.lift += (st.liftMal - st.lift) * Math.min(1, dt * 12);
      if (st.skak > 0) st.skak = Math.max(0, st.skak - dt * 2.2);
    }

    if (G.fas === 'visa') {
      var r = rattStump();
      if (G.fasT > 0.30 && r && r.liftMal < 0.5) { r.liftMal = 1; ljudLyft(); }
      if (G.fasT > 1.65 && r && r.liftMal > 0.5) { r.liftMal = 0; ljudLagg(); }
      if (G.fasT > 2.15) {
        G.fas = 'byt'; G.fasT = 0;
        say('Nu byter stockarna plats!');
      }
      return;
    }

    if (G.fas === 'byt') {
      var R = RUNDOR[Math.min(RUNDOR.length - 1, G.lvl)];
      var dur = R.dur * (1 + 0.14 * Math.min(2, G.forsok));
      if (G.swapA === null) {
        if (G.bi >= G.byten.length) {
          if (G.fasT > 0.35) { G.fas = 'gissa'; G.fasT = 0; G.gissT = 0; say('Var är nöten?'); }
          return;
        }
        G.swapA = G.stumpar[G.byten[G.bi][0]];
        G.swapB = G.stumpar[G.byten[G.bi][1]];
        G.swapU = 0;
        ljudByt();
      }
      G.swapU += dt / dur;
      var u = Math.min(1, G.swapU);
      var e = u * u * (3 - 2 * u);
      var ax = slotX(G.swapA.slot), bx = slotX(G.swapB.slot);
      G.swapA.px = ax + (bx - ax) * e;
      G.swapB.px = bx + (ax - bx) * e;
      G.swapA.py = -Math.sin(Math.PI * u) * L.sh * 0.30;
      G.swapB.py = -Math.sin(Math.PI * u) * L.sh * 0.30;
      if (G.swapU >= 1) {
        var sa = G.swapA.slot;
        G.swapA.slot = G.swapB.slot; G.swapB.slot = sa;
        G.swapA.px = slotX(G.swapA.slot); G.swapB.px = slotX(G.swapB.slot);
        G.swapA.py = 0; G.swapB.py = 0;
        G.swapA = null; G.swapB = null;
        G.bi++;
        G.fasT = 0;
        if (G.bi >= G.byten.length) {
          G.fas = 'gissa'; G.fasT = 0; G.gissT = 0;
          say('Var är nöten?');
        }
      }
      return;
    }

    if (G.fas === 'gissa') {
      G.gissT += dt;
      if (G.hintT > 6 && G.gissT > 6.5) {
        G.hintT = 0;
        say('Var är nöten?');
      }
      if (G.gissT > 13 && !G.hjalpt) {
        var rr = rattStump();
        G.hjalpt = true;
        if (rr) { rr.glod = 1; G.kottenPek = 1; say('Titta här!'); }
      }
      for (i = 0; i < G.stumpar.length; i++) if (G.stumpar[i].glod > 0 && !G.hjalpt) G.stumpar[i].glod = Math.max(0, G.stumpar[i].glod - dt * 0.6);
      return;
    }

    if (G.fas === 'fel') {
      if (G.fasT > 1.15 && G.felStump && G.felStump.liftMal > 0.5 && !G.felVisad) {
        G.felVisad = true;
        var rn = rattStump();
        if (rn) { rn.liftMal = 1; ljudLyft(); }
        say('Här var den!');
      }
      if (G.fasT > 2.9) {
        G.felVisad = false;
        G.forsok++;
        G.stumpar.forEach(function (s) { s.liftMal = 0; });
        G.fas = 'paus'; G.fasT = 0;
      }
      return;
    }

    if (G.fas === 'paus') {
      if (G.fasT > 0.6) nyRunda();
      return;
    }

    if (G.fas === 'ratt') {
      if (G.fasT > 2.1) {
        G.stj = Math.min(RUNDOR.length, G.lvl + 1);
        nasta();
      }
      return;
    }

    if (G.fas === 'fest') {
      G.festT += dt;
      if (Math.random() < dt * 2.2) konfetti();
    }
  }

  /* ---------------- ritning ---------------- */
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function stjarna(x, y, r, fylld) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rad = i % 2 ? r * 0.45 : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fylld) { ctx.fillStyle = K.guld; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = K.guldK; ctx.stroke(); }
    else { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(120,100,70,0.45)'; ctx.stroke(); }
  }
  function text(t, x, y, fs, farg, align) {
    ctx.font = 'bold ' + fs + 'px "Trebuchet MS", ui-rounded, sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = farg || K.ink;
    ctx.fillText(t, x, y);
  }
  function pill(t, x, y, fs, maxW) {
    ctx.font = 'bold ' + fs + 'px "Trebuchet MS", sans-serif';
    var w = Math.min(maxW || W * 0.9, ctx.measureText(t).width + fs * 1.5), h = fs * 1.9;
    rr(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(255,253,246,0.90)'; ctx.fill();
    text(t, x, y, fs, K.tradK);
  }

  function ritaBak() {
    var g = ctx.createLinearGradient(0, 0, 0, L.gy);
    g.addColorStop(0, K.himmel); g.addColorStop(1, K.himmel2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    /* sol */
    ctx.beginPath(); ctx.arc(W * 0.87, H * 0.13, Math.min(W, H) * 0.068, 0, 6.29);
    ctx.fillStyle = 'rgba(255,214,110,0.50)'; ctx.fill();
    /* träd i bakgrunden */
    for (var i = 0; i < 5; i++) {
      var tx = W * (0.05 + i * 0.235), ty = L.gy - Math.min(W, H) * 0.012;
      var ts = Math.min(W, H) * (0.040 + (i % 2) * 0.012);
      ctx.fillStyle = K.barkD; ctx.fillRect(tx - ts * 0.11, ty - ts * 1.15, ts * 0.22, ts * 1.15);
      ctx.beginPath(); ctx.arc(tx, ty - ts * 1.35, ts, 0, 6.29);
      ctx.fillStyle = i % 2 ? K.grasD : K.grasM; ctx.fill();
    }
    /* mark */
    ctx.fillStyle = K.gras; ctx.fillRect(0, L.gy, W, H - L.gy);
    ctx.fillStyle = K.grasL;
    for (i = 0; i < 11; i++) {
      var gx = (i * 0.096 + 0.02) * W, gw = W * 0.055;
      ctx.beginPath(); ctx.ellipse(gx, L.gy + 10, gw, 10, 0, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(80,150,60,0.20)';
    ctx.fillRect(0, L.gy - 2, W, 4);
    /* grässtrån och små blommor */
    for (i = 0; i < 26; i++) {
      var bx = (i * 0.0385 + 0.012) * W, by = L.gy + 16 + (i % 4) * 9;
      ctx.strokeStyle = i % 3 ? 'rgba(80,150,60,0.55)' : 'rgba(120,190,90,0.65)';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + 4, by - 9, bx + 8, by - 13); ctx.stroke();
      if (i % 7 === 0) {
        ctx.beginPath(); ctx.arc(bx + 9, by - 15, 3.4, 0, 6.29);
        ctx.fillStyle = i % 14 ? '#fff6d8' : '#ffb3a0'; ctx.fill();
      }
    }
  }

  function ritaKotten() {
    var bob = Math.sin(G.tid * 1.7) * L.ks * 0.008;
    var glad = G.kottenGlad;
    var y = L.gy + bob - (G.fas === 'fest' ? Math.abs(Math.sin(G.festT * 4.2)) * L.ks * 0.06 : 0);
    ctx.save();
    ctx.translate(0, y);
    if (window.KOTTEN && KOTTEN.drawAtFeet) {
      KOTTEN.drawAtFeet(ctx, L.kx, 0, L.ks, { wave: Math.min(1, glad * 0.9 + 0.10) });
    }
    ctx.restore();
  }

  function ritaNot(x, y, r, glod) {
    if (glod > 0) {
      ctx.beginPath(); ctx.arc(x, y, r * (2.1 + 0.25 * Math.sin(G.tid * 6)), 0, 6.29);
      ctx.fillStyle = 'rgba(255,210,74,' + (0.20 * glod).toFixed(3) + ')'; ctx.fill();
    }
    /* skugga */
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.85, r * 0.30, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(60,70,30,0.16)'; ctx.fill();
    /* nöten */
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 1.2);
    g.addColorStop(0, K.notL); g.addColorStop(1, K.not);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.02, 0, 0, 6.29);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.10); ctx.strokeStyle = K.notK; ctx.stroke();
    /* mössa */
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.52, r * 0.94, r * 0.48, 0, Math.PI, 0);
    ctx.fillStyle = '#a26a33'; ctx.fill();
    ctx.strokeStyle = K.notK; ctx.stroke();
    /* liten spets */
    ctx.beginPath(); ctx.arc(x, y - r * 1.00, r * 0.13, 0, 6.29); ctx.fillStyle = K.notK; ctx.fill();
    /* glans */
    ctx.beginPath(); ctx.ellipse(x - r * 0.30, y + r * 0.15, r * 0.16, r * 0.26, -0.4, 0, 6.29);
    ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.fill();
  }

  function ritaStump(st) {
    var sw = L.sw, sh = L.sh;
    var x = st.px + Math.sin(st.skak * 22) * st.skak * sw * 0.05;
    var lift = st.lift * L.lyft;
    var y = L.gy - st.py;

    /* skugga på marken */
    var k = 1 - st.lift * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, L.gy + 4, sw * 0.56 * k, sw * 0.15 * k, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(50,70,30,' + (0.20 * k).toFixed(3) + ')'; ctx.fill();

    /* nöten ligger under stocken, på marken */
    if (st.nut) {
      var visa = Math.min(1, st.lift * 1.6);
      if (visa > 0.03) {
        ctx.save(); ctx.globalAlpha = visa;
        ritaNot(x, L.gy - L.nutR * 0.92, L.nutR, st.glod + (st.lift > 0.9 ? 0.5 : 0));
        ctx.restore();
      }
    }

    var bas = y - lift;
    var topp = bas - sh;
    /* stockens kropp */
    var g = ctx.createLinearGradient(x - sw / 2, 0, x + sw / 2, 0);
    g.addColorStop(0, K.barkD); g.addColorStop(0.22, K.barkM);
    g.addColorStop(0.48, K.bark); g.addColorStop(0.75, K.barkL); g.addColorStop(1, K.barkD);
    ctx.beginPath();
    ctx.moveTo(x - sw / 2, bas);
    ctx.lineTo(x - sw / 2, topp + sw * 0.14);
    ctx.quadraticCurveTo(x - sw / 2, topp, x, topp);
    ctx.quadraticCurveTo(x + sw / 2, topp, x + sw / 2, topp + sw * 0.14);
    ctx.lineTo(x + sw / 2, bas);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();

    /* barkränder */
    ctx.strokeStyle = 'rgba(90,55,22,0.30)'; ctx.lineWidth = Math.max(1.5, sw * 0.014);
    for (var i = 0; i < 4; i++) {
      var bx = x - sw * 0.34 + i * sw * 0.22;
      ctx.beginPath();
      ctx.moveTo(bx, topp + sw * 0.24);
      ctx.quadraticCurveTo(bx + sw * 0.03, (topp + bas) / 2, bx - sw * 0.01, bas - sh * 0.10);
      ctx.stroke();
    }

    /* botens kant (mörk) */
    ctx.beginPath();
    ctx.ellipse(x, bas, sw / 2, sw * 0.13, 0, 0, Math.PI);
    ctx.fillStyle = 'rgba(60,40,18,0.35)'; ctx.fill();

    /* sågytan ovanpå */
    var g2 = ctx.createRadialGradient(x - sw * 0.15, topp - sw * 0.04, sw * 0.04, x, topp, sw * 0.55);
    g2.addColorStop(0, K.vedL); g2.addColorStop(1, K.ved);
    ctx.beginPath(); ctx.ellipse(x, topp, sw / 2, sw * 0.155, 0, 0, 6.29);
    ctx.fillStyle = g2; ctx.fill();
    ctx.lineWidth = Math.max(2, sw * 0.018); ctx.strokeStyle = K.vedK; ctx.stroke();
    /* årsringar */
    ctx.strokeStyle = 'rgba(160,120,70,0.45)';
    ctx.lineWidth = Math.max(1, sw * 0.008);
    for (i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x, topp, sw * 0.5 * i / 4.2, sw * 0.155 * i / 4.2, 0, 0, 6.29);
      ctx.stroke();
    }

    /* mossa vid foten, bara när stocken står still */
    if (st.lift < 0.15) {
      ctx.beginPath();
      ctx.ellipse(x - sw * 0.30, y - sw * 0.02, sw * 0.16, sw * 0.055, 0, 0, 6.29);
      ctx.fillStyle = 'rgba(110,180,80,0.55)'; ctx.fill();
    }
  }

  function ritaStumpar() {
    /* nöten ritas i ritaStump; sortera så att stockar som byter plats läggs framför */
    var ord = G.stumpar.slice().sort(function (a, b) { return (a.py - b.py) || (a.px - b.px); });
    for (var i = 0; i < ord.length; i++) ritaStump(ord[i]);
  }

  function ritaStjarnor() {
    var n = RUNDOR.length, gap = L.stjR * 2.6;
    var x0 = W / 2 - (n - 1) * gap / 2;
    for (var i = 0; i < n; i++) stjarna(x0 + i * gap, L.stjY, L.stjR, i < G.stj);
  }

  function ritaHogtalare() {
    var x = L.hogX, y = L.hogY, r = L.hogR;
    var puls = (G.fas === 'gissa' && G.gissT > 5.5) ? 1 : 0;
    if (puls > 0) {
      ctx.beginPath(); ctx.arc(x, y, r * (1.12 + 0.12 * Math.sin(G.tid * 6)), 0, 6.29);
      ctx.strokeStyle = 'rgba(255,210,74,0.75)'; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
    ctx.fillStyle = 'rgba(255,253,246,0.94)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(150,120,80,0.45)'; ctx.stroke();
    var s = r / 26;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = K.tradK;
    ctx.beginPath();
    ctx.moveTo(-11, -5); ctx.lineTo(-5, -5); ctx.lineTo(2, -12); ctx.lineTo(2, 12);
    ctx.lineTo(-5, 5); ctx.lineTo(-11, 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = K.tradK; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(3, 0, 7, -0.8, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(3, 0, 12, -0.8, 0.8); ctx.stroke();
    ctx.restore();
  }

  function ritaHjul(r, text2) {
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2, rad = Math.min(r.w, r.h) * 0.42;
    var p = 1 + 0.04 * Math.sin(G.tid * 6.0);
    ctx.beginPath(); ctx.arc(cx, cy, rad * p * 1.18, 0, 6.29);
    ctx.fillStyle = 'rgba(255,210,74,0.28)'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, rad * p, 0, 6.29);
    ctx.fillStyle = K.vit; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(150,120,80,0.35)'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - rad * 0.22, cy - rad * 0.38);
    ctx.lineTo(cx + rad * 0.42, cy);
    ctx.lineTo(cx - rad * 0.22, cy + rad * 0.38);
    ctx.closePath();
    ctx.fillStyle = K.tradK; ctx.fill();
    if (text2) pill(text2, cx, r.y + r.h + Math.max(18, L.fs * 1.1), Math.max(14, L.fs * 0.86));
  }

  function ritaIntro() {
    var fs = Math.max(22, Math.min(W * 0.072, H * 0.082, 52));
    text('Vem har nöten?', W / 2, H * 0.15, fs, K.tradK);
    text('Titta var nöten göms — håll koll när stockarna byter plats',
         W / 2, H * 0.15 + fs * 0.95, Math.max(13, Math.min(fs * 0.34, 22)), 'rgba(90,70,45,0.85)');
    ritaHjul(G.startRuta, 'Börja');
  }

  function ritaFest() {
    var fs = Math.max(22, Math.min(W * 0.068, H * 0.078, 48));
    text('Fest! Du hittade alla!', W / 2, H * 0.15, fs, K.tradK);
    ritaHjul(G.igenRuta, 'En gång till?');
  }

  function rita() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ritaBak();
    ritaKotten();
    if (G.fas !== 'fest') ritaStumpar();

    /* pekhjälp: en mjuk ring över stockarna när det är barnets tur */
    if (G.fas === 'gissa' && G.gissT > 1.2) {
      var a = 0.18 + 0.12 * Math.sin(G.tid * 3.2);
      for (var i = 0; i < G.stumpar.length; i++) {
        var st = G.stumpar[i];
        ctx.beginPath();
        ctx.ellipse(st.px, L.gy - L.sh * 0.5, L.sw * 0.72, L.sh * 0.78, 0, 0, 6.29);
        ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        ctx.lineWidth = 4; ctx.stroke();
      }
    }

    for (i = 0; i < G.partiklar.length; i++) {
      var p = G.partiklar[i];
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.liv));
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.f;
      ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * (p.konf ? 1.6 : 1));
      ctx.restore();
    }

    ritaStjarnor();
    if (G.fas !== 'intro' && G.fas !== 'fest') ritaHogtalare();

    if (G.fas === 'intro') ritaIntro();
    else if (G.fas === 'fest') ritaFest();

    if (textTid < 3.2 && texten && G.fas !== 'intro' && G.fas !== 'fest') {
      var al = textTid < 2.3 ? 1 : Math.max(0, (3.2 - textTid) / 0.9);
      ctx.save(); ctx.globalAlpha = al;
      pill(texten, W / 2, H - Math.max(30, H * 0.045), Math.max(14, L.fs * 0.86));
      ctx.restore();
    }
  }

  /* ---------------- inmatning ---------------- */
  function pos(e) {
    var r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function iRuta(p, r) { return r && p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h; }

  function ner(e) {
    var p = pos(e);
    ac();
    e.preventDefault();
    L.pek = p;
    if (G.fas === 'intro') { borja(); return; }
    if (G.fas === 'fest') {
      if (iRuta(p, G.igenRuta)) { omstart(); return; }
      for (var i = 0; i < 4; i++) gnistor(p.x, p.y, 4);
      return;
    }
    if (Math.hypot(p.x - L.hogX, p.y - L.hogY) < L.hogR * 1.5) {
      if (G.fas === 'gissa') say('Var är nöten?');
      else if (G.fas === 'visa' || G.fas === 'byt') say('Titta på nöten!');
      return;
    }
    if (G.fas === 'gissa') {
      var st = peka();
      if (st) { gissa(st); return; }
      ljudNastan();
      return;
    }
    if (G.fas === 'visa' || G.fas === 'byt') {
      if (G.hintT > 2.5) { say('Titta först.'); G.hintT = 0; }
      return;
    }
    if (G.fas === 'fel' && G.felStump && G.fasT < 1.0) {
      G.felStump.liftMal = 1;
    }
  }

  c.addEventListener('pointerdown', ner, { passive: false });
  c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------------- testkrok ---------------- */
  window.__vn = {
    state: function () {
      return {
        fas: G.fas, lvl: G.lvl, stj: G.stj, forsok: G.forsok, n: G.n,
        byten: G.byten.length, bi: G.bi,
        nutSlot: (function () { for (var i = 0; i < G.stumpar.length; i++) if (G.stumpar[i].nut) return G.stumpar[i].slot; return -1; })(),
        lifts: G.stumpar.map(function (s) { return Math.round(s.lift * 100) / 100; }),
        slots: G.stumpar.map(function (s) { return s.slot; }),
        px: G.stumpar.map(function (s) { return Math.round(s.px); }),
        py: G.stumpar.map(function (s) { return Math.round(s.py); }),
        tid: Math.round(G.tid * 1000) / 1000,
        x: Math.round(W), y: Math.round(H), land: !!L.land,
        fel: window.__errs.slice(0, 4)
      };
    },
    ruta: function (slot) {
      return { x: slotX(slot), y: L.gy - L.sh * 0.5 };
    },
    pekaSlot: function (slot) {
      if (G.fas !== 'gissa') return false;
      L.pek = { x: slotX(slot), y: L.gy - L.sh * 0.5 };
      var st = peka();
      if (st) gissa(st);
      return !!st;
    },
    ratt: function () {
      if (G.fas !== 'gissa') return false;
      var st = rattStump();
      L.pek = { x: st.px, y: L.gy - L.sh * 0.5 };
      gissa(st);
      return true;
    },
    fel: function () {
      if (G.fas !== 'gissa') return false;
      var st = null;
      for (var i = 0; i < G.stumpar.length; i++) if (!G.stumpar[i].nut) { st = G.stumpar[i]; break; }
      if (!st) return false;
      L.pek = { x: st.px, y: L.gy - L.sh * 0.5 };
      gissa(st);
      return true;
    },
    steg: function (dt) {
      uppdatera(Math.max(0.001, Math.min(0.05, dt || 0.016)));
      return this.state();
    },
    hoppa: function (sek) {
      var n = Math.round((sek || 1) / 0.02);
      for (var i = 0; i < n; i++) uppdatera(0.02);
      rita();
      return this.state();
    },
    lay: function () {
      return { W: W, H: H, land: !!L.land, gy: L.gy, sw: L.sw, sh: L.sh, ks: L.ks, kx: L.kx,
               xL: L.xL, xR: L.xR, stjY: L.stjY, stjR: L.stjR, hogX: L.hogX, hogY: L.hogY,
               hogR: L.hogR, lyft: L.lyft, nutR: L.nutR, start: G.startRuta, igen: G.igenRuta };
    },
    auto: function () {
      if (G.fas === 'intro') { borja(); return 'start'; }
      if (G.fas === 'visa') { G.fasT = 2.2; uppdatera(0.001); return 'byt'; }
      if (G.fas === 'byt') { this.hoppa(4); return 'gissa'; }
      if (G.fas === 'gissa') { this.ratt(); return 'ratt'; }
      if (G.fas === 'ratt') { G.fasT = 2.2; uppdatera(0.001); return 'nästa'; }
      if (G.fas === 'paus') { G.fasT = 1; uppdatera(0.001); return 'visa'; }
      if (G.fas === 'fel') { G.fasT = 3; uppdatera(0.001); return 'paus'; }
      if (G.fas === 'fest') return 'fest';
      return G.fas;
    },
    spelar: function (max) {
      var n = 0;
      while (n++ < (max || 60)) {
        var f = this.auto();
        if (f === 'fest') return 'fest';
      }
      return G.fas;
    }
  };

  /* ---------------- start ---------------- */
  function storlek() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(300, window.innerWidth); H = Math.max(300, window.innerHeight);
    c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    c.style.width = W + 'px'; c.style.height = H + 'px';
    layout();
    var rw = Math.min(W * 0.20, H * 0.20, 120);
    G.startRuta = { x: W / 2 - rw / 2, y: (L.land ? H * 0.70 : H * 0.72), w: rw, h: rw };
    G.igenRuta = { x: W / 2 - rw / 2, y: H * 0.70, w: rw, h: rw };
    if (G.stumpar.length) stallIn();
  }
  window.addEventListener('resize', storlek);
  window.addEventListener('orientationchange', function () { setTimeout(storlek, 120); });
  storlek();

  var sist = performance.now();
  function varv(now) {
    var dt = Math.min(0.05, (now - sist) / 1000);
    sist = now;
    try { uppdatera(dt); rita(); }
    catch (err) { window.__errs.push(String(err && err.message || err)); }
    requestAnimationFrame(varv);
  }
  requestAnimationFrame(varv);
})();
