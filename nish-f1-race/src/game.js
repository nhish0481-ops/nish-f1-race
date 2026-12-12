
const canvas = document.getElementById('c');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');
const scoreLabel = document.getElementById('scoreLabel');
const bestLabel = document.getElementById('bestLabel');
const gearBtn = document.getElementById('gearBtn');
const raceExitBtn = document.getElementById('raceExitBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettings = document.getElementById('closeSettings');
const wheelZone = document.getElementById('wheelZone');
const btnZone = document.getElementById('btnZone');
const wheelOuter = document.getElementById('wheelOuter');
const wheelInner = document.getElementById('wheelInner');
const leftBtn = document.getElementById('leftBtn');
const rightBtn = document.getElementById('rightBtn');
const hintText = document.getElementById('hintText');
const brakeBtn = document.getElementById('brakeBtn');
const wingBtn = document.getElementById('wingBtn');
const gearVal = document.getElementById('gearVal');
const rpmFill = document.getElementById('rpmFill');
const wsGear = document.getElementById('wsGear'), wsKmh = document.getElementById('wsKmh');
const wsLeds = Array.from(document.querySelectorAll('#wsLeds circle'));
const speedFx = document.getElementById('speedFx');
const dmgStat = document.getElementById('dmgStat'), dmgFill = document.getElementById('dmgFill');
let lastLed = -1;
const needle = document.getElementById('needle');
const speedoFill = document.getElementById('speedoFill');
const speedVal = document.getElementById('speedVal');
const MAX_KMH = 350;                                                  // the speedometer only goes to 350, the car itself is much faster
function setSpeedo(kmh){
  const pct = Math.max(0, Math.min(1, kmh/MAX_KMH));
  const angle = -90 + 180*pct;
  needle.setAttribute('transform', 'rotate(' + angle + ' 60 65)');
  speedoFill.setAttribute('stroke-dashoffset', String(157*(1-pct)));
  speedVal.innerHTML = Math.round(kmh) + '<span>km/h</span>';
}

let controlMode = 'wheel', tiltPhi = 0, tiltZero = 0, tiltSeen = false;
try{
  const saved = localStorage.getItem('racer-control-mode');
  if(saved) controlMode = saved;
  if(!localStorage.getItem('racer-ctrl-v3')){ controlMode = 'wheel'; localStorage.setItem('racer-ctrl-v3','1'); localStorage.setItem('racer-control-mode','wheel'); }      // the on-screen steering wheel works on every phone
}catch(e){}

function applyControlUI(){
  wheelZone.style.display = controlMode==='wheel' ? 'flex' : 'none';
  btnZone.style.display = controlMode==='buttons' ? 'flex' : 'none';
  document.querySelectorAll('.opt').forEach(o=>{
    o.classList.toggle('active', o.dataset.mode===controlMode);
    o.querySelector('input').checked = o.dataset.mode===controlMode;
  });
  brakeBtn.classList.toggle('center', controlMode==='buttons');
  document.getElementById('gasBtn').style.right = controlMode==='buttons' ? 'calc(14px + var(--sar))' : 'calc(14px + var(--sar))';
  wingBtn.classList.toggle('top', controlMode==='buttons');
  hintText.textContent = controlMode==='tilt'
    ? 'Flick / shake the phone to the right = turn right, to the left = turn left. Hold ACC to speed up.'
    : controlMode==='keyboard'
    ? 'Use ← → or A / D to steer, Space = brake.'
    : controlMode==='buttons'
      ? 'Hold the left/right buttons to steer, BRAKE in the middle.'
      : 'Drag the wheel to steer, hold BRAKE to slow down.';
}
function setSettingsPage(page){
  document.querySelectorAll('.settingsTab').forEach(tab=>{
    const selected = tab.dataset.settingsPage === page;
    tab.classList.toggle('active', selected); tab.setAttribute('aria-selected', String(selected));
  });
  document.querySelectorAll('.settingsPage').forEach(panel=>{
    const selected = panel.dataset.settingsPage === page;
    panel.classList.toggle('active', selected); panel.hidden = !selected;
  });
}
document.querySelectorAll('.settingsTab').forEach(tab=>tab.addEventListener('click', ()=>setSettingsPage(tab.dataset.settingsPage)));
gearBtn.addEventListener('click', ()=>{
  document.getElementById('exitBtn').textContent = curRoom ? '🚪 Exit Room Match' : '🚪 Quit to main menu';
  setSettingsPage('controls'); paintWx(); settingsModal.style.display = 'flex';
  if(mode === 'single' && (state === 'racing' || state === 'countdown' || state === 'celebrate')){   // the race waits while you are in the settings
    paused = true; document.getElementById('pauseNote').style.display = 'block';
    try{ if(audioCtx) audioCtx.suspend(); }catch(e){}
  }
});
document.getElementById('exitBtn').addEventListener('click', ()=>{
  const onIndex = state==='idle' && getComputedStyle(menuEl).display==='flex';
  if(onIndex){ if(!window.confirm('Exit Nish F1 Race?')) return; window.location.replace('about:blank'); return; }
  if(!window.confirm('Exit this race and return to the main menu?')) return;
  settingsModal.style.display = 'none';
  setBrake(false);
  showMenu();                       // leaves the room (if any), stops the race, back to the menu
});
raceExitBtn.addEventListener('click', ()=>document.getElementById('exitBtn').click());
closeSettings.addEventListener('click', ()=>{
  settingsModal.style.display = 'none'; document.getElementById('pauseNote').style.display = 'none';
  if(paused){ paused = false; try{ if(audioCtx) audioCtx.resume(); }catch(e){} }
});
document.querySelectorAll('.opt').forEach(opt=>{
  opt.addEventListener('click', ()=>{
    controlMode = opt.dataset.mode;
    try{ localStorage.setItem('racer-control-mode', controlMode); }catch(e){}
    applyControlUI(); if(controlMode === 'tilt') enableTilt();
  });
});

let W = 420, H = 560;
function resize(){
  W = canvas.parentElement.clientWidth; H = canvas.parentElement.clientHeight;
  renderer.setSize(W,H,false);
  camera.aspect = W/H;
  camera.updateProjectionMatrix();
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd9ee);
scene.fog = new THREE.Fog(0xbcd9ee, 40, 190);

const camera = new THREE.PerspectiveCamera(65, W/H, 0.1, 4000);
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
const sideMirrorTargets = [0,1].map(()=>new THREE.WebGLRenderTarget(128,72,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBFormat,depthBuffer:true}));
const sideMirrorCameras = [0,1].map(()=>new THREE.PerspectiveCamera(58,128/72,0.08,220));
const sideMirrorYaw = [-1,1].map(side=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI-side*0.42));
let sideMirrorLast = 0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;                   // filmic look instead of flat colours
canvas.style.filter = 'contrast(1.06) saturate(0.88) brightness(1.02)';                                       // colour grade
{ const vg = document.createElement('div'); vg.id = 'vig'; vg.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.38) 100%)'; document.body.appendChild(vg); }   // soft vignette

const hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 0.85);
sun.position.set(10,20,10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 1.8;
const sc = sun.shadow.camera;
sc.left=-30; sc.right=30; sc.top=30; sc.bottom=-30; sc.near=1; sc.far=90;
scene.add(sun); scene.add(sun.target);
let envTex = null; const carMats = [];                                                   // sky reflections for the car paint
try{
  const es = new THREE.Scene(), g = new THREE.SphereGeometry(50,32,16), pos = g.attributes.position, col = [], c = new THREE.Color(), hz = new THREE.Color(0xe9f1fa);
  for(let i=0;i<pos.count;i++){ const y = pos.getY(i)/50; c.set(y > 0 ? 0x5f9be0 : 0x4a4f4a); if(y > 0) c.lerp(hz, 1 - Math.min(1, y*2.2)); else c.lerp(hz, Math.max(0, 1 + y*6)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
  es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.BackSide})));
  const sb = new THREE.Mesh(new THREE.SphereGeometry(5,12,8), new THREE.MeshBasicMaterial({color:0xffffff})); sb.position.set(30,32,20); es.add(sb);
  const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(es).texture; pm.dispose();
}catch(e){ envTex = null; }

/* ================= random circuits =================
   A new closed circuit is generated for every race (Room Match: from the host's seed, so everybody gets the same one).
   It is a smooth loop with several corners and curves of different sizes; stands with fans, trees, kerbs and barriers follow it. */
const halfW = 12;                       // half track width
let LAP_LEN = 1;
const LINE_S = 48, NUM_CARS = 10;
let LAPS = 3, soloRace = false, mission = null, seasonRace = false, seasonGrid = null;          // missions can change the number of laps and remove the rivals
let TR = null, trackGroup = null, trackSeed = 0;
const standRanges = [];
let trackMode = 'classic';                                       // 'classic' = the original stadium circuit, 'random' = a new circuit every race
try{ const m = localStorage.getItem('racer-track'); if(m === 'random' || m === 'classic') trackMode = m; }catch(e){}
trackMode = 'random';                                                // the Track option is gone: every race gets a new circuit
let gantryLights = [];
let pitOn = false;                                              // pit lane + garages: switched off for good
let damageOn = true, dent = 0;                                           // damage, explosions, disqualification and the emergency car: switched off for good
const PIT = {on:false, s0:0, len:180, gate:30, bay:24, bayS:[], crew:[]};      // pit lane beside the start/finish straight: one garage per team
const PIT_V = 80/580;                                              // pit-lane speed limit, 80 km/h
function pitXY(s, off){ const p = trackPoint(s); return {x:p.x + (-p.tz)*off, z:p.z + p.tx*off}; }
function setGantry(n){ gantryLights.forEach((m,i)=>m.color.setHex(i < n ? 0xff2a1a : 0x2a0a0a)); }

/* the original track: two long straights joined by two big corners */
function genClassic(){
  const halfLen = 150, tr = 96, straight = 2*halfLen, turn = Math.PI*tr, total = 2*straight + 2*turn;
  const pt = u=>{
    u = ((u % total) + total) % total;
    if(u < straight) return {x:-halfLen+u, z:-tr, tx:1, tz:0};
    u -= straight;
    if(u < turn){ const a = -Math.PI/2 + Math.PI*(u/turn); return {x:halfLen+tr*Math.cos(a), z:tr*Math.sin(a), tx:-Math.sin(a), tz:Math.cos(a)}; }
    u -= turn;
    if(u < straight) return {x:halfLen-u, z:tr, tx:-1, tz:0};
    u -= straight;
    const a = Math.PI/2 + Math.PI*(u/turn); return {x:-halfLen+tr*Math.cos(a), z:tr*Math.sin(a), tx:-Math.sin(a), tz:Math.cos(a)};
  };
  const n = Math.round(total/2.2), ds = total/n, pts = [];
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for(let i=0;i<n;i++){
    const p = pt(i*ds); pts.push(p);
    minX = Math.min(minX,p.x); maxX = Math.max(maxX,p.x); minZ = Math.min(minZ,p.z); maxZ = Math.max(maxZ,p.z);
  }
  return {pts, n, ds, minX, maxX, minZ, maxZ};
}


function mulberry32(a){
  return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function trackPoint(s){
  const n = TR.n, ds = TR.ds;
  const u = (((s % LAP_LEN) + LAP_LEN) % LAP_LEN) / ds, fl = Math.floor(u), f = u - fl;
  const a = TR.pts[fl % n], b = TR.pts[(fl+1) % n];
  const tx = a.tx + (b.tx-a.tx)*f, tz = a.tz + (b.tz-a.tz)*f, l = Math.hypot(tx,tz) || 1;
  return {x: a.x + (b.x-a.x)*f, z: a.z + (b.z-a.z)*f, tx: tx/l, tz: tz/l};
}

/* nearest point on the circuit centreline: arc position, lateral offset (right = +) and distance */
function project(x,z){
  const P = TR.pts, n = TR.n;
  let bi = 0, bd = 1e18;
  for(let i=0;i<n;i++){ const dx = P[i].x-x, dz = P[i].z-z, d = dx*dx+dz*dz; if(d < bd){ bd = d; bi = i; } }
  let best = null;
  for(const k of [bi-1, bi]){
    const i = (k+n)%n, a = P[i], b = P[(i+1)%n];
    const sx = b.x-a.x, sz = b.z-a.z, L2 = sx*sx + sz*sz || 1;
    const t = Math.max(0, Math.min(1, ((x-a.x)*sx + (z-a.z)*sz)/L2));
    const dx = x-(a.x+sx*t), dz = z-(a.z+sz*t), d = dx*dx + dz*dz;
    if(!best || d < best.d){
      const tx = a.tx + (b.tx-a.tx)*t, tz = a.tz + (b.tz-a.tz)*t, l = Math.hypot(tx,tz) || 1;
      best = {d, s:(i+t)*TR.ds, off: dx*(-tz/l) + dz*(tx/l)};
    }
  }
  return {s:best.s, off:best.off, dist:Math.sqrt(best.d)};
}

function rawCurve(R0, sx, sz, harm, amp, M){
  const xs = new Float64Array(M), zs = new Float64Array(M);
  for(let j=0;j<M;j++){
    const th = j/M*Math.PI*2;
    let k = 1; for(const h of harm) k += amp*h.a*Math.cos(h.k*th + h.ph);
    const r = R0*Math.max(0.45, k);
    xs[j] = r*Math.cos(th)*sx; zs[j] = r*Math.sin(th)*sz;
  }
  return {xs, zs, M};
}
function resampleCurve(raw, ds0){
  const {xs, zs, M} = raw, cum = new Float64Array(M+1);
  for(let j=0;j<M;j++){ const j2 = (j+1)%M; cum[j+1] = cum[j] + Math.hypot(xs[j2]-xs[j], zs[j2]-zs[j]); }
  const total = cum[M], n = Math.max(60, Math.round(total/ds0)), ds = total/n, P = [];
  let j = 0;
  for(let i=0;i<n;i++){
    const target = i*ds; while(cum[j+1] < target) j++;
    const f = (target-cum[j])/((cum[j+1]-cum[j]) || 1), j2 = (j+1)%M;
    P.push({x: xs[j]+(xs[j2]-xs[j])*f, z: zs[j]+(zs[j2]-zs[j])*f});
  }
  return {P, n, ds};
}
const MIN_RADIUS = 76, MIN_SEP = 78;     // the car can steer round 72, and distant parts of the track stay well apart
function checkTrack(rs){
  const {P, n, ds} = rs, k = 4, curv = new Float64Array(n);
  let minR = 1e9;
  for(let i=0;i<n;i++){
    const a = P[(i-k+n)%n], b = P[i], c = P[(i+k)%n];
    const v1x = b.x-a.x, v1z = b.z-a.z, v2x = c.x-b.x, v2z = c.z-b.z;
    const ang = Math.abs(Math.atan2(v1x*v2z - v1z*v2x, v1x*v2x + v1z*v2z));
    curv[i] = ang;
    if(ang > 1e-6) minR = Math.min(minR, (k*ds)/ang);
  }
  if(minR < MIN_RADIUS) return null;
  const sepIdx = Math.ceil(130/ds), step = 3;
  for(let i=0;i<n;i+=step){
    for(let j=i+sepIdx; j<=Math.min(n-1, i+n-sepIdx); j+=step){
      const dx = P[i].x-P[j].x, dz = P[i].z-P[j].z;
      if(dx*dx + dz*dz < MIN_SEP*MIN_SEP) return null;
    }
  }
  return {curv};
}
function finishTrack(rs, chk, rnd){
  let P = rs.P, curv = chk.curv; const n = rs.n;
  if(rnd() < 0.5){ P = P.slice().reverse(); curv = Float64Array.from(curv).reverse(); }      // random driving direction
  const W = Math.round(130/rs.ds);                                                          // start on the straightest stretch
  let bestI = 0, bestSum = 1e18, sum = 0;
  for(let i=0;i<W;i++) sum += curv[i];
  for(let i=0;i<n;i++){
    if(sum < bestSum){ bestSum = sum; bestI = i; }
    sum += curv[(i+W)%n] - curv[i];
  }
  const R = []; for(let i=0;i<n;i++) R.push(P[(bestI+i)%n]);
  const pts = R.map((p,i)=>{
    const a = R[(i-1+n)%n], b = R[(i+1)%n], tx = b.x-a.x, tz = b.z-a.z, l = Math.hypot(tx,tz) || 1;
    return {x:p.x, z:p.z, tx:tx/l, tz:tz/l};
  });
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for(const p of pts){ minX = Math.min(minX,p.x); maxX = Math.max(maxX,p.x); minZ = Math.min(minZ,p.z); maxZ = Math.max(maxZ,p.z); }
  return {pts, n, ds: rs.ds, minX, maxX, minZ, maxZ};
}
function countBends(curv){                                   // distinct corners (turn angle over ~9 units above 0.10 rad)
  let b = 0, inb = false;
  for(let i=0;i<curv.length;i++){ const hi = curv[i] > 0.10; if(hi && !inb) b++; inb = hi; }
  return b;
}
function genCenterline(seed){
  const rnd = mulberry32(seed || 1);
  let best = null;
  for(let attempt=0; attempt<90; attempt++){
    const R0 = 185 + rnd()*65, sx = 0.92 + rnd()*0.26, sz = 0.92 + rnd()*0.26, harm = [], nh = 4 + Math.floor(rnd()*4);
    for(let q=0;q<nh;q++) harm.push({k:2 + Math.floor(rnd()*6), a:0.07 + rnd()*0.16, ph:rnd()*6.2832});
    let amp = 1.4;
    for(let it=0; it<16; it++, amp *= 0.9){                                                // keep the curviest version that is still drivable
      const rs = resampleCurve(rawCurve(R0, sx, sz, harm, amp, 2400), 2.2), chk = checkTrack(rs);
      if(chk){
        const bends = countBends(chk.curv);
        if(bends >= 4) return finishTrack(rs, chk, rnd);                                   // several real corners: take it
        if(!best || bends > best.bends) best = {bends, rs, chk};
        break;
      }
    }
  }
  if(best) return finishTrack(best.rs, best.chk, rnd);
  const rs = resampleCurve(rawCurve(200, 1.3, 0.9, [], 1, 2400), 2.2);
  return finishTrack(rs, checkTrack(rs) || {curv:new Float64Array(rs.n)}, rnd);
}

/* a ribbon that follows the centreline: edge A at (offA, yA) and edge B at (offB, yB), offsets measured to the right */
function stripGeo(i0, count, offA, yA, offB, yB, uRep, colorFn){
  const n = TR.n, P = TR.pts, V = count+1;
  const pos = new Float32Array(V*6), nor = new Float32Array(V*6), uv = new Float32Array(V*4), col = colorFn ? new Float32Array(V*6) : null, idx = [];
  for(let k=0;k<=count;k++){
    const p = P[((i0+k)%n+n)%n], nx = -p.tz, nz = p.tx, o = k*6;
    pos[o] = p.x+nx*offA; pos[o+1] = yA; pos[o+2] = p.z+nz*offA;
    pos[o+3] = p.x+nx*offB; pos[o+4] = yB; pos[o+5] = p.z+nz*offB;
    nor[o+1] = 1; nor[o+4] = 1;
    const u = k*TR.ds/uRep; uv[k*4] = u; uv[k*4+1] = 0; uv[k*4+2] = u; uv[k*4+3] = 1;
    if(col){ const c = colorFn(k); col[o] = c[0]; col[o+1] = c[1]; col[o+2] = c[2]; col[o+3] = c[0]; col[o+4] = c[1]; col[o+5] = c[2]; }
    if(k < count){ const v = k*2; idx.push(v, v+1, v+2, v+1, v+3, v+2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor,3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv,2));
  if(col) g.setAttribute('color', new THREE.BufferAttribute(col,3));
  g.setIndex(idx);
  return g;
}

function noiseTex(base, specks, size, count){                       // fine speckled surface texture
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0,0,size,size);
  for(let i=0;i<count;i++){ x.fillStyle = specks[(Math.random()*specks.length)|0]; const r = Math.random()*1.4 + 0.4; x.fillRect(Math.random()*size, Math.random()*size, r, r); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const grassTex = (()=>{                                              // richer lawn: soft light/dark patches, mown stripes, blades, tiny flowers
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#4a9a52'; x.fillRect(0,0,S,S);
  for(let i=0;i<16;i++){ const r = 30 + Math.random()*60, px = r + Math.random()*(S - 2*r), py = r + Math.random()*(S - 2*r), g = x.createRadialGradient(px,py,0,px,py,r);
    g.addColorStop(0, Math.random() < 0.5 ? 'rgba(120,200,100,.35)' : 'rgba(25,85,40,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px-r, py-r, r*2, r*2); }
  for(let i=0;i<S;i+=64){ x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(0, i, S, 32); }
  const cols = ['#56a85d','#3f8a47','#5db064','#438f4b','#2f7a3a','#6dbd6a'];
  for(let i=0;i<9000;i++){ x.fillStyle = cols[(Math.random()*6)|0]; x.fillRect(Math.random()*S, Math.random()*S, 1 + Math.random()*1.6, 1 + Math.random()*2.4); }
  for(let i=0;i<80;i++){ x.fillStyle = ['#fff6a8','#ffffff','#ffb3d1'][i%3]; x.fillRect(Math.random()*S, Math.random()*S, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
})();
grassTex.repeat.set(140,140);
const bgGrass = new THREE.Mesh(new THREE.PlaneGeometry(2800,2800), new THREE.MeshLambertMaterial({map:grassTex}));
bgGrass.rotation.x = -Math.PI/2; bgGrass.position.y = -0.05;
scene.add(bgGrass);

/* shared look-and-feel assets (built once) */
const asphaltTex = noiseTex('#5d5f64', ['#6a6c71','#54565b','#74767b','#4d4f54'], 256, 5000); asphaltTex.repeat.set(1,3);
const asphaltMat = new THREE.MeshPhongMaterial({map:asphaltTex, side:THREE.DoubleSide, shininess:18, specular:0x2a2a30}); asphaltMat.bumpMap = asphaltTex; asphaltMat.bumpScale = 0.9;           // asphalt catches the sun and the headlights
const runoffTex = noiseTex('#2f6fb8', ['#3a7cc8','#2a64a8','#4688d4','#255a9a'], 256, 3500); runoffTex.repeat.set(1,5);
const lineMat = new THREE.MeshBasicMaterial({color:0xf4f4f4, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, side:THREE.DoubleSide});
const rubberMat = new THREE.MeshBasicMaterial({color:0x000000, transparent:true, opacity:0.2, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1, side:THREE.DoubleSide});
const paintTex = (()=>{ const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 78px sans-serif'; x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillText('NISH F1 RACE', 256, 66);
  return new THREE.CanvasTexture(c); })();
const paintMat = new THREE.MeshBasicMaterial({map:paintTex, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
const runoffMat = new THREE.MeshLambertMaterial({map:runoffTex, side:THREE.DoubleSide});
const vcMat = new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide});
const concreteMat = new THREE.MeshLambertMaterial({color:0x9a9aa0, side:THREE.DoubleSide});
const roofMat = new THREE.MeshLambertMaterial({color:0xcc2222, side:THREE.DoubleSide});
const postMat = new THREE.MeshLambertMaterial({color:0x55555a}), postGeo = new THREE.BoxGeometry(0.35, 8.4, 0.35);
const crowdTex = (()=>{
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g2 = cv.getContext('2d'); g2.fillStyle = '#2a2a30'; g2.fillRect(0,0,256,64);
  const heads = ['#e53935','#1e88e5','#fdd835','#43a047','#fb8c00','#ffffff','#ab47bc','#00acc1'];
  for(let i=0;i<420;i++){ g2.fillStyle = heads[(Math.random()*heads.length)|0]; g2.beginPath(); g2.arc(Math.random()*256, Math.random()*64, 2.6, 0, 6.3); g2.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const boardTex = (()=>{
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 32;
  const b2 = bc.getContext('2d'); b2.fillStyle = '#ffcc33'; b2.fillRect(0,0,256,32);
  b2.fillStyle = '#111'; b2.font = 'bold 22px sans-serif'; b2.textAlign = 'center'; b2.fillText('NISH F1 RACE', 128, 24);
  const t = new THREE.CanvasTexture(bc); t.wrapS = THREE.RepeatWrapping; return t;
})();
const riserMat = new THREE.MeshLambertMaterial({map:crowdTex, side:THREE.DoubleSide});
const boardMat = new THREE.MeshLambertMaterial({map:boardTex, side:THREE.DoubleSide});
const treeTrunkMat = new THREE.MeshLambertMaterial({color:0x6b4a2b}), treeLeafMat = new THREE.MeshLambertMaterial({color:0x2f7d3a});
const treeTrunkGeo = new THREE.CylinderGeometry(0.15,0.2,1.2,6), treeLeafGeo = new THREE.ConeGeometry(1.1,2.6,7);
const swayTrees = [], flagList = [];
function mergeGeos(list){                                              // glue parts into ONE coloured mesh = one draw call per tree
  const pos = [], nor = [], col = [], idx = []; let off = 0; const c = new THREE.Color();
  for(const [g, m, hex] of list){
    const geo = g.clone().applyMatrix4(m), p = geo.attributes.position, n = geo.attributes.normal; c.set(hex);
    for(let i=0;i<p.count;i++){ pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    if(geo.index){ for(let i=0;i<geo.index.count;i++) idx.push(geo.index.getX(i) + off); } else for(let i=0;i<p.count;i++) idx.push(i + off);
    off += p.count;
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor,3)); r.setAttribute('color', new THREE.Float32BufferAttribute(col,3)); r.setIndex(idx); return r;
}
const TM = (x,y,z,s) => new THREE.Matrix4().makeScale(s,s,s).setPosition(x,y,z), blobG = new THREE.IcosahedronGeometry(1,1);
const treeGeos = [
  mergeGeos([[treeTrunkGeo,TM(0,0.6,0,1),0x6b4a2b],[new THREE.ConeGeometry(1.25,1.9,8),TM(0,1.7,0,1),0x2a7a38],[new THREE.ConeGeometry(0.95,1.7,8),TM(0,2.55,0,1),0x2f8a40],[new THREE.ConeGeometry(0.65,1.5,8),TM(0,3.3,0,1),0x37984a]]),   // pine
  mergeGeos([[treeTrunkGeo,TM(0,0.6,0,1),0x6b4a2b],[blobG,TM(0,2.1,0,1.15),0x3f9a45],[blobG,TM(0.7,1.8,0.3,0.8),0x4aa84f],[blobG,TM(-0.6,2.0,-0.4,0.85),0x368c3e],[blobG,TM(0.1,2.9,0,0.75),0x58b45a]])    // leafy tree
];
const treeMats = [0xffffff,0xd8f5d0,0xf0ffd8].map(c=>new THREE.MeshLambertMaterial({color:c, vertexColors:true}));
const _stTex = {};
function standTex(kind){                                                // painted designs for the grandstands: 0 = roof banner, 1 = big logo for the end walls
  if(_stTex[kind]) return _stTex[kind];
  const w = kind ? 512 : 1024, h = kind ? 512 : 128, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#0c1426'; x.fillRect(0,0,w,h); x.textAlign = 'center'; x.fillStyle = '#ffcc33';
  if(kind){
    for(let i=0;i<16;i++) for(let j=0;j<2;j++){ x.fillStyle = (i + j)%2 ? '#fff' : '#111'; x.fillRect(i*32, j*32, 32, 32); x.fillRect(i*32, 448 + j*32 - 32 + 32, 32, 0); }
    x.fillStyle = '#fff'; x.font = '900 150px system-ui,Arial,sans-serif'; x.fillText('NISH', 256, 250);
    x.fillStyle = '#ffcc33'; x.font = '900 92px system-ui,Arial,sans-serif'; x.fillText('F1 RACE', 256, 350);
    for(let i=0;i<5;i++){ x.fillStyle = '#' + teamColors[i].toString(16).padStart(6,'0'); x.fillRect(i*102.4, 410, 102.4, 40); }
  } else {
    x.fillRect(0,0,w,10); x.fillRect(0,h-10,w,10); x.fillStyle = '#fff'; x.font = '900 70px system-ui,Arial,sans-serif'; x.fillText('NISH F1 RACE  \u2605  WORLD CUP  \u2605', 512, 86);
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return (_stTex[kind] = t);
}

/* ---- fans in the stands: low-poly spectators (legs, torso, head, hair or team cap, two arms, some with flags),
        drawn as instanced meshes in world space. They bob and cheer, and go wild when the race ends ---- */
const fanStands = [];
const fanDummy = new THREE.Object3D();
let fanExcite = 0;
const fanLegGeo = new THREE.BoxGeometry(0.16,0.34,0.24), fanTorsoGeo = new THREE.CylinderGeometry(0.15,0.17,0.40,8);
const fanHeadGeo = new THREE.SphereGeometry(0.12,8,6), fanHairGeo = new THREE.SphereGeometry(0.135,8,5,0,Math.PI*2,0,Math.PI*0.55);
const fanArmGeo = new THREE.BoxGeometry(0.07,0.34,0.07); fanArmGeo.translate(0,-0.17,0);           // hinge at the shoulder
const fanPoleGeo = new THREE.CylinderGeometry(0.012,0.012,0.7,4);
const fanClothGeo = new THREE.PlaneGeometry(0.46,0.28); fanClothGeo.translate(0.23,0,0);            // hinge at the pole
const fanMat = new THREE.MeshLambertMaterial({color:0xffffff});
const fanClothMat = new THREE.MeshLambertMaterial({color:0xffffff, side:THREE.DoubleSide});
const fanCol = new THREE.Color();
const tentBoxGeo = new THREE.BoxGeometry(3.4,1.5,3.4), tentConeGeo = new THREE.ConeGeometry(3.3,1.4,4);
const pitTyreGeo = new THREE.CylinderGeometry(0.5,0.5,0.35,12), pitFigBody = new THREE.BoxGeometry(0.4,0.95,0.28), pitFigHead = new THREE.SphereGeometry(0.15,8,6);
const shirts = [0xe53935,0x1e88e5,0xfdd835,0x43a047,0xfb8c00,0xffffff,0xab47bc,0x00acc1,0xe10600,0x1e41ff];
const skins = [0xf1c27d,0xe0ac69,0xc68642,0x8d5524,0xffdbac];
const jeans = [0x2b3a55,0x1f2430,0x3b4b6b,0x4a4a4a,0x6b5b45];
const hairs = [0x1b1b1b,0x3b2a1a,0x6b4a2a,0xcaa56a,0x8a8a8a];
function animateFans(t, excited){
  fanExcite += ((excited ? 1 : 0) - fanExcite)*0.05;
  const amp = 0.045 + fanExcite*0.34, spd = 1 + fanExcite*2.1, D = fanDummy;
  D.rotation.order = 'YZX';                                                                    // yaw first, then the arm swing
  for(const st of fanStands){
    const fans = st.fans;
    for(let i=0;i<fans.length;i++){
      const f = fans[i], w = t*f.sp*spd + f.ph, wv = quality === 'low' ? 0 : Math.pow(Math.max(0, Math.sin((f.x + f.z)*0.06 - t*2.2)), 3), hop = Math.abs(Math.sin(w)), y0 = f.y + hop*amp + wv*0.28;
      const sway = Math.sin(w*0.55)*0.035*(0.45 + fanExcite), lean = Math.sin(w)*0.07*(0.35 + fanExcite);
      D.rotation.set(lean, f.yaw, 0);
      D.position.set(f.x + f.cs*sway, y0 + 0.17, f.z - f.sn*sway); D.updateMatrix(); st.legI.setMatrixAt(i, D.matrix);
      D.rotation.set(lean*1.4, f.yaw, lean*0.6); D.position.set(f.x + f.cs*sway, y0 + 0.54 + hop*0.02, f.z - f.sn*sway); D.updateMatrix(); st.torsoI.setMatrixAt(i, D.matrix);
      D.rotation.set(-lean*0.8, f.yaw + Math.sin(w*0.4)*0.18, 0); D.position.set(f.x + f.cs*sway, y0 + 0.88, f.z - f.sn*sway); D.updateMatrix(); st.headI.setMatrixAt(i, D.matrix);
      D.rotation.set(0, f.yaw, 0); D.position.set(f.x + f.cs*sway, y0 + 0.9, f.z - f.sn*sway); D.updateMatrix(); st.hairI.setMatrixAt(i, D.matrix);
      const raise = (f.cheer ? 2.45 + Math.sin(w*1.7)*0.55 : 0.28 + Math.sin(w*0.7)*0.22) + wv*2.2;
      const up = raise*(0.3 + 0.7*Math.min(1, 0.4 + fanExcite*0.7 + (f.cheer ? 0.45 : 0)));
      D.rotation.set(0.15, f.yaw, up*0.95); D.position.set(f.x - f.sn*0.21, y0 + 0.7, f.z - f.cs*0.21); D.updateMatrix(); st.armLI.setMatrixAt(i, D.matrix);
      D.rotation.set(0.12, f.yaw, -up);    D.position.set(f.x + f.sn*0.21, y0 + 0.7, f.z + f.cs*0.21); D.updateMatrix(); st.armRI.setMatrixAt(i, D.matrix);
    }
    for(let k=0;k<st.flags.length;k++){
      const f = fans[st.flags[k].i], w = t*f.sp*spd + f.ph, y0 = f.y + Math.abs(Math.sin(w))*amp;
      const fx = f.x + f.cs*0.1 + f.sn*0.26, fz = f.z - f.sn*0.1 + f.cs*0.26;
      D.rotation.set(0, 0, Math.sin(w)*0.08); D.position.set(fx, y0 + 0.95, fz); D.updateMatrix(); st.poleI.setMatrixAt(k, D.matrix);
      D.rotation.set(0, f.yaw + Math.sin(w*1.6)*0.85, Math.sin(w*2.1)*0.25); D.position.set(fx, y0 + 1.14, fz); D.updateMatrix(); st.clothI.setMatrixAt(k, D.matrix);
    }
    [st.legI, st.torsoI, st.headI, st.hairI, st.armLI, st.armRI, st.poleI, st.clothI].forEach(m=>{ m.instanceMatrix.needsUpdate = true; });
  }
}

/* ---- sky: gradient dome, sun, drifting clouds, circling birds and a blimp ---- */
const skyCenter = {x:0, z:0}, skyItems = {clouds:[], birds:[], blimp:null};
let skyT = 0;
const skyDome = (()=>{
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const x = c.getContext('2d');
  const g = x.createLinearGradient(0,0,0,512);
  g.addColorStop(0,'#16367a'); g.addColorStop(0.16,'#3c78c4'); g.addColorStop(0.34,'#8ec0ea'); g.addColorStop(0.46,'#f3d2ae'); g.addColorStop(0.54,'#c5d8ea'); g.addColorStop(1,'#8eabc4');
  x.fillStyle = g; x.fillRect(0,0,4,512);
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500,24,16), new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), side:THREE.BackSide, fog:false, depthWrite:false}));
  m.renderOrder = -10; scene.add(m); return m;
})();
(function buildSky(){
  const mkTex = (w,h,draw)=>{ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
  const sunTex = mkTex(256,256,(x,w,h)=>{
    const g = x.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'rgba(255,255,235,1)'); g.addColorStop(0.12,'rgba(255,244,200,0.95)'); g.addColorStop(0.4,'rgba(255,220,150,0.28)'); g.addColorStop(1,'rgba(255,220,150,0)');
    x.fillStyle = g; x.fillRect(0,0,w,h);
  });
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({map:sunTex, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, fog:false}));
  sun.scale.set(420,420,1); sun.position.set(0.41*1300, 0.76*1300, 0.41*1300); sun.renderOrder = -9; scene.add(sun);
  const puffTex = mkTex(128,128,(x,w,h)=>{
    const g = x.createRadialGradient(64,60,4,64,64,60); g.addColorStop(0,'rgba(255,255,255,0.95)'); g.addColorStop(0.55,'rgba(255,255,255,0.6)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0,0,w,h);
    x.globalCompositeOperation = 'source-atop'; const sh = x.createLinearGradient(0,30,0,128); sh.addColorStop(0,'rgba(120,135,160,0)'); sh.addColorStop(1,'rgba(105,120,148,0.75)'); x.fillStyle = sh; x.fillRect(0,0,w,h);       // lit top, shaded blue-grey belly
  });
  const streakTex = mkTex(256,32,(x,w,h)=>{ for(let i=0;i<40;i++){ const cx = Math.random()*w, cy = 8 + Math.random()*16, r = 14 + Math.random()*40, g = x.createRadialGradient(cx,cy,0,cx,cy,r); g.addColorStop(0,'rgba(255,255,255,0.22)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - r, 0, r*2, h); } });
  for(let c=0;c<14;c++){                                                // cumulus clusters: several puffs with a flat base and a lumpy top
    const bx = (Math.random()*2 - 1)*1300, bz = (Math.random()*2 - 1)*1300, by = 140 + Math.random()*150, s = 110 + Math.random()*130, n = 5 + Math.floor(Math.random()*4), v = 0.04 + Math.random()*0.07, op = 0.7 + Math.random()*0.25;
    for(let k=0;k<n;k++){
      const m = new THREE.Sprite(new THREE.SpriteMaterial({map:puffTex, transparent:true, opacity:op, depthWrite:false, fog:false})), t = k/(n - 1), size = s*(0.75 + Math.random()*0.55)*(0.7 + Math.sin(t*Math.PI)*0.5);
      m.scale.set(size, size*0.85, 1); m.position.set(bx + (t - 0.5)*s*2.4 + (Math.random() - 0.5)*s*0.4, by + Math.sin(t*Math.PI)*s*0.28 + (Math.random() - 0.5)*s*0.12, bz + (Math.random() - 0.5)*s*0.5);
      m.renderOrder = -8; scene.add(m); skyItems.clouds.push({m, v, ph:Math.random()*6.28, base:[size, size*0.85]});
    }
  }
  for(let i=0;i<8;i++){                                                 // thin high cirrus streaks
    const m = new THREE.Sprite(new THREE.SpriteMaterial({map:streakTex, transparent:true, opacity:0.5, depthWrite:false, fog:false})); m.scale.set(900 + Math.random()*600, 70, 1);
    m.position.set((Math.random()*2 - 1)*1300, 420 + Math.random()*80, (Math.random()*2 - 1)*1300); m.renderOrder = -8; scene.add(m); skyItems.clouds.push({m, v:0.15 + Math.random()*0.1, ph:0});
  }
  const birdMat = new THREE.MeshBasicMaterial({color:0x1b1b20, side:THREE.DoubleSide}), wingGeo = new THREE.PlaneGeometry(1.1,0.34); wingGeo.translate(0.55,0,0);
  for(let i=0;i<14;i++){
    const g = new THREE.Group(), wl = new THREE.Mesh(wingGeo, birdMat), wr = new THREE.Mesh(wingGeo, birdMat);
    wr.rotation.y = Math.PI; g.add(wl, wr); g.scale.setScalar(3.2); scene.add(g);
    skyItems.birds.push({g, wl, wr, R:90 + Math.random()*190, a:Math.random()*6.28, w:(0.004 + Math.random()*0.004)*(Math.random() < 0.5 ? -1 : 1), y:26 + Math.random()*34, ph:Math.random()*6.3});
  }
  const bTex = mkTex(512,128,(x,w,h)=>{
    x.fillStyle = '#f2f2f2'; x.fillRect(0,0,w,h); x.fillStyle = '#cc2222'; x.fillRect(0,h*0.36,w,h*0.28);
    x.fillStyle = '#fff'; x.font = 'bold 58px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NISH F1 RACE', w/2, h/2 + 3);
  });
  const blimp = new THREE.Group(), body = new THREE.Mesh(new THREE.SphereGeometry(1,24,14), new THREE.MeshBasicMaterial({map:bTex, fog:false}));
  body.scale.set(16,5.2,5.2); blimp.add(body);
  const finMat = new THREE.MeshBasicMaterial({color:0xcc2222, fog:false});
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(3.5,7,0.3), finMat), f2 = new THREE.Mesh(new THREE.BoxGeometry(3.5,0.3,7), finMat);
  f1.position.x = f2.position.x = -13.8; blimp.add(f1, f2); blimp.scale.setScalar(2.2); scene.add(blimp);
  skyItems.blimp = {g:blimp, a:Math.random()*6.28};
})();
function animateSky(){
  skyT++; weatherStep(); updateDebris();
  if(dent > 0.01 && player){ dent *= 0.88; player.scale.y = CAR_SCALE*(1 - 0.07*dent); player.scale.x = CAR_SCALE*(1 + 0.03*dent); } else if(dent > 0 && player){ dent = 0; player.scale.set(CAR_SCALE, CAR_SCALE, CAR_SCALE); }          // the body squashes on impact and springs back
  if(skyT % 3 === 0 && quality !== 'low') for(const t of swayTrees){ t.rotation.z = Math.sin(skyT*0.03 + t.userData.ph)*0.035; t.rotation.x = Math.cos(skyT*0.025 + t.userData.ph)*0.025; }       // trees sway in the wind
  if(skyT % 2 === 0 && quality !== 'low') for(const f of flagList){ const a = f.geo.attributes.position, b = f.base; for(let k=0;k<a.count;k++){ const x = b[k*3]; a.array[k*3+2] = Math.sin(x*2.4 - skyT*0.18 + f.ph)*0.28*(x/2.6); a.array[k*3+1] = b[k*3+1] + Math.sin(x*1.7 - skyT*0.14 + f.ph)*0.06*x; } a.needsUpdate = true; }
  for(const c of skyItems.clouds){ c.m.position.x += c.v; if(c.m.position.x > 1500) c.m.position.x -= 3000; if(c.base && skyT % 2 === 0){ const k = 1 + Math.sin(skyT*0.004 + c.ph)*0.05; c.m.scale.set(c.base[0]*k, c.base[1]*(1 + Math.sin(skyT*0.003 + c.ph*1.7)*0.06), 1); } }      // clouds drift and slowly billow       // clouds drift with the wind
  for(const b of skyItems.birds){
    b.a += b.w; const dir = b.w > 0 ? 1 : -1;
    b.g.position.set(skyCenter.x + Math.cos(b.a)*b.R, b.y + Math.sin(skyT*0.02 + b.ph)*2, skyCenter.z + Math.sin(b.a)*b.R);
    b.g.rotation.y = Math.atan2(-Math.sin(b.a)*dir, Math.cos(b.a)*dir);
    const fl = Math.sin(skyT*0.35 + b.ph)*0.7; b.wl.rotation.z = fl; b.wr.rotation.z = fl;                           // flapping wings
  }
  const bl = skyItems.blimp; bl.a += 0.0006;
  bl.g.position.set(skyCenter.x + Math.cos(bl.a)*380, 95 + Math.sin(skyT*0.01)*3, skyCenter.z + Math.sin(bl.a)*380);
  bl.g.rotation.y = Math.atan2(-Math.cos(bl.a), -Math.sin(bl.a));
}

/* ---- build everything that belongs to one circuit ---- */
/* ---- random weather: each race can be day or night, dry or rainy (same seed = same sky, so a room sees the same weather) ---- */
let wx = {night:false, rain:false}, headL = null, starsObj = null, rainObj = null, bolt = 0, storyWxOverride = null;
function applyWeather(seed){
  let h = (seed ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
  const a = h/4294967296, b = ((Math.imul(h, 1664525) + 1013904223) >>> 0)/4294967296;
  const weatherChoice = storyWxOverride || wxForce;
  const night = weatherChoice === 'auto' ? a < 0.35 : weatherChoice === 'night', rain = weatherChoice === 'auto' ? b < 0.35 : weatherChoice === 'rain';
  const evening = weatherChoice === 'auto' ? (!night && !rain && ((Math.imul(h, 22695477) + 1) >>> 0)/4294967296 < 0.3) : weatherChoice === 'evening';                       // golden hour: low orange sun
  if(carMats.length > 400) carMats.splice(0, carMats.length - 200); carMats.forEach(m=>m.envMapIntensity = night ? 0.35 : (rain ? 0.85 : 1.25));
  asphaltMat.shininess = rain ? 140 : 28; asphaltMat.specular.setHex(rain ? 0xb7c6d8 : 0x3a3a44);                            // wet road shines                      // only sometimes
  const bg = night ? (rain ? 0x101624 : 0x070b18) : (rain ? 0x738292 : (evening ? 0xf0a56a : 0x8eb6dc));
  const skyC = night ? (rain ? 0x0c121c : 0x12183c) : (rain ? 0x6d7886 : (evening ? 0xffb07a : 0xc5dff5));
  scene.background.set(bg); scene.fog.color.set(bg); scene.fog.near = rain ? 18 : (night ? 28 : 42); scene.fog.far = rain ? 150 : (night ? 190 : 340);
  hemi.color.set(night ? 0x9aabd8 : (evening ? 0xffc090 : (rain ? 0xc5ced8 : 0xfff6ea))); hemi.groundColor.set(night ? 0x1a1f33 : (evening ? 0x6a4030 : 0x4e5a48)); hemi.intensity = night ? 0.62 : (rain ? 0.78 : 1.35);
  sun.intensity = night ? 0.16 : (rain ? 0.22 : (evening ? 0.95 : 0.72)); sun.color.setHex(evening ? 0xff8a3d : (rain ? 0xd5dde8 : 0xfff3df));
  skyDome.material.color.set(skyC);
  skyItems.clouds.forEach(c=>{ c.m.material.color.set(night ? 0x2a3350 : (rain ? 0x5c6570 : (evening ? 0xffa07a : 0xf4f7fb))); c.m.material.opacity = rain ? 0.92 : (c.m.material.opacity || 0.85); });
  wx = {night, rain, evening, bg, sky:skyC, hemi:hemi.intensity, sunI:sun.intensity};
  scene.children.forEach(o=>{ if(o.isSprite && o.material.blending === THREE.AdditiveBlending) o.visible = false; });          // the sun
  if(!starsObj){
    const p = new Float32Array(900); for(let i=0;i<300;i++){ const u = Math.random()*6.283, v = 0.15 + Math.random()*0.85, q = Math.sqrt(1 - v*v)*1400; p[i*3] = Math.cos(u)*q; p[i*3+1] = v*1400; p[i*3+2] = Math.sin(u)*q; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p,3));
    starsObj = new THREE.Points(g, new THREE.PointsMaterial({color:0xffffff, size:3, sizeAttenuation:false, fog:false, depthWrite:false})); starsObj.renderOrder = -9; scene.add(starsObj);
  }
  starsObj.visible = night && !rain;
  if(!headL){ headL = new THREE.SpotLight(0xfff2cc, 2.4, 110, 0.55, 0.6, 1); scene.add(headL, headL.target); }
  headL.visible = night;
  if(!rainObj){
    const n = 1500, p = new Float32Array(n*6); for(let i=0;i<n;i++){ const x = (Math.random() - 0.5)*80, y = Math.random()*32, z = (Math.random() - 0.5)*80; p.set([x,y,z, x + 0.22,y - 1.35,z + 0.08], i*6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p,3));
    rainObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color:0xe7eef8, transparent:true, opacity:0.62, fog:false, depthWrite:false})); rainObj.frustumCulled = false; scene.add(rainObj);
  }
  rainObj.visible = rain;
}
function poolMat(){                                                      // warm pool of light on the road
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,205,130,0.85)'); g.addColorStop(0.45,'rgba(255,190,110,0.4)'); g.addColorStop(1,'rgba(255,180,100,0)'); x.fillStyle = g; x.fillRect(0,0,128,128);
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), transparent:true, opacity:0.5, blending:THREE.AdditiveBlending, depthWrite:false});
}
let toys = null, seaMesh = null;
function placeToys(cx, cz, R){                                          // a helicopter and hot-air balloons to look at
  if(!toys){
    const m = c=>new THREE.MeshLambertMaterial({color:c}), heli = new THREE.Group(), rotor = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.2,10,8), m(0xe8e8e8)); body.scale.set(1.5,1,1); heli.add(body);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(6,0.5,0.5), m(0xe8e8e8)); tail.position.set(-5,0.5,0); heli.add(tail);
    rotor.position.y = 2.4; [0,1].forEach(k=>{ const b = new THREE.Mesh(new THREE.BoxGeometry(10,0.08,0.4), m(0x222222)); b.rotation.y = k*Math.PI/2; rotor.add(b); }); heli.add(rotor);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.35,6,6), new THREE.MeshBasicMaterial({color:0xff2020})); light.position.set(-8,0.5,0); heli.add(light); scene.add(heli);
    const bal = [0xe03a3a, 0xffc93a, 0x2f7fe0].map(c=>{ const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(7,14,10), m(c)); s.scale.y = 1.25; s.position.y = 9; g.add(s); g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2,1.6,2.2), m(0x7a5a38))); scene.add(g); return g; });
    toys = {heli, rotor, light, bal, cx, cz, R};
  }
  toys.cx = cx; toys.cz = cz; toys.R = Math.max(60, R*0.4);
}
let finGirls = [], finTrophy = null;
function makeGirl(dress, hair){                                         // a cheering girl with pom-poms
  const g = new THREE.Group(), L = c=>new THREE.MeshLambertMaterial({color:c}), skin = L(0xf1c9a5);
  const add = (geo, mat, x, y, z, p)=>{ const o = new THREE.Mesh(geo, mat); o.position.set(x,y,z); (p || g).add(o); return o; };
  add(new THREE.CylinderGeometry(0.28,0.55,0.9,10), L(dress), 0,1.0,0); add(new THREE.CylinderGeometry(0.26,0.3,0.55,10), L(dress), 0,1.7,0);
  [-0.14,0.14].forEach(x=>add(new THREE.CylinderGeometry(0.08,0.07,0.8,6), skin, x,0.4,0));
  add(new THREE.SphereGeometry(0.26,12,10), skin, 0,2.2,0); add(new THREE.SphereGeometry(0.29,12,10,0,Math.PI*2,0,Math.PI*0.6), L(hair), 0,2.24,0);
  add(new THREE.CylinderGeometry(0.06,0.03,0.6,6), L(hair), 0,2.1,-0.3).rotation.x = 0.5;
  g.userData.arms = [-1,1].map(s=>{ const p = new THREE.Group(); p.position.set(s*0.34,1.9,0); add(new THREE.CylinderGeometry(0.06,0.05,0.7,6), skin, 0,0.35,0, p); add(new THREE.SphereGeometry(0.2,8,6), L(0xffffff), 0,0.8,0, p); g.add(p); return p; });
  return g;
}
const _faceT = {};
function faceTex(skinC){                                                 // painted face: eyes, brows, nose, lips, blush
  if(_faceT[skinC]) return _faceT[skinC];
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), col = '#' + skinC.toString(16).padStart(6,'0');
  x.fillStyle = col; x.fillRect(0,0,512,256);
  const eye = ex=>{
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex,118,13,8,0,0,6.283); x.fill(); x.fillStyle = '#4a3020'; x.beginPath(); x.arc(ex,118,6.5,0,6.283); x.fill();
    x.fillStyle = '#000'; x.beginPath(); x.arc(ex,118,3,0,6.283); x.fill(); x.fillStyle = '#fff'; x.fillRect(ex+2,114,2.5,2.5);
    x.strokeStyle = '#1a1010'; x.lineWidth = 2.5; x.beginPath(); x.ellipse(ex,118,13,8,0,Math.PI*1.05,Math.PI*1.95); x.stroke();
    x.lineWidth = 3.5; x.beginPath(); x.moveTo(ex-14,103); x.quadraticCurveTo(ex,95,ex+14,103); x.stroke();
  };
  eye(102); eye(154);
  x.strokeStyle = 'rgba(120,70,50,.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(128,126); x.lineTo(124,148); x.lineTo(132,150); x.stroke();
  x.fillStyle = '#c4455f'; x.beginPath(); x.ellipse(128,168,13,5.5,0,0,6.283); x.fill(); x.fillStyle = '#e8708a'; x.beginPath(); x.ellipse(128,165.5,10,2.8,0,0,6.283); x.fill();
  [90,166].forEach(bx=>{ const g2 = x.createRadialGradient(bx,150,0,bx,150,16); g2.addColorStop(0,'rgba(255,110,120,.35)'); g2.addColorStop(1,'rgba(255,110,120,0)'); x.fillStyle = g2; x.fillRect(bx-16,134,32,32); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return (_faceT[skinC] = t);
}
function makeGirl2(dress, hair, skinC){                                  // a lifelike cheerleader: real proportions, face, hair, ponytail, bent arms
  const g = new THREE.Group(), L = (c, o)=>new THREE.MeshLambertMaterial(Object.assign({color:c}, o || {})), skin = L(skinC), hm = L(hair);
  const add = (geo, mat, x, y, z, p)=>{ const o = new THREE.Mesh(geo, mat); o.position.set(x,y,z); (p || g).add(o); return o; };
  const lathe = (pts, mat)=>{ const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])), 18), mat); g.add(m); return m; };
  [-1,1].forEach(s=>{
    add(new THREE.CylinderGeometry(0.064,0.045,0.82,10), skin, s*0.085,0.47,0); add(new THREE.CylinderGeometry(0.052,0.052,0.1,10), L(0xffffff), s*0.085,0.17,0);
    add(new THREE.SphereGeometry(1,10,8), L(0xf4f4f4), s*0.085,0.04,0.035).scale.set(0.05,0.04,0.095);                         // sneakers
  });
  lathe([[0.13,0.98],[0.2,0.9],[0.3,0.64],[0.31,0.61]], L(dress, {side:THREE.DoubleSide}));                                    // flared skirt
  lathe([[0.12,0.98],[0.15,1.08],[0.17,1.2],[0.15,1.3],[0.08,1.38],[0.05,1.41]], L(dress, {side:THREE.DoubleSide})).scale.z = 0.72;   // top
  add(new THREE.CylinderGeometry(0.17,0.17,0.04,16), L(0xffffff), 0,0.985,0); add(new THREE.CylinderGeometry(0.038,0.045,0.12,8), skin, 0,1.43,0);
  add(new THREE.SphereGeometry(1,24,18), new THREE.MeshLambertMaterial({map:faceTex(skinC)}), 0,1.56,0).scale.set(0.097,0.122,0.105);   // head with a face
  add(new THREE.SphereGeometry(1,20,12,0,Math.PI*2,0,Math.PI*0.4), hm, 0,1.575,-0.004).scale.set(0.108,0.13,0.115);                // hair on top
  add(new THREE.SphereGeometry(1,20,14,Math.PI*0.9,Math.PI*1.2,0,Math.PI*0.72), hm, 0,1.56,-0.012).scale.set(0.108,0.128,0.118);   // hair at the back
  add(new THREE.SphereGeometry(1,12,8,0,Math.PI*2,0,Math.PI*0.5), hm, 0,1.625,0.045).scale.set(0.085,0.04,0.07);                  // fringe
  const pony = new THREE.Group(); pony.position.set(0,1.63,-0.11); g.add(pony); let pp = pony;
  for(let k=0;k<3;k++){ const seg = new THREE.Group(); seg.position.y = k ? -0.13 : 0; seg.rotation.x = 0.25; pp.add(seg); add(new THREE.CylinderGeometry(0.04 - k*0.01, 0.03 - k*0.008, 0.14, 8), hm, 0,-0.07,0, seg); pp = seg; }
  add(new THREE.SphereGeometry(0.03,8,6), L(0xff4f8a), 0,0,0, pony);
  const arms = [], elbows = [];
  [-1,1].forEach(s=>{
    const sp = new THREE.Group(); sp.position.set(s*0.2,1.36,0); g.add(sp); add(new THREE.SphereGeometry(0.05,10,8), L(dress), 0,0,0, sp);
    add(new THREE.CylinderGeometry(0.036,0.03,0.27,8), skin, 0,0.135,0, sp);
    const ep = new THREE.Group(); ep.position.y = 0.27; sp.add(ep);
    add(new THREE.CylinderGeometry(0.03,0.024,0.25,8), skin, 0,0.125,0, ep); add(new THREE.SphereGeometry(0.032,8,6), skin, 0,0.26,0, ep);
    add(new THREE.IcosahedronGeometry(0.1,1), L(0xffffff), 0,0.34,0, ep).scale.set(1,1.2,1); add(new THREE.IcosahedronGeometry(0.075,0), L(dress), 0,0.4,0, ep);   // pom-pom
    arms.push(sp); elbows.push(ep);
  });
  g.userData = {arms, elbows, pony};
  return g;
}
function buildFinishStage(G){                                           // finish stage: 3 cheering girls + a podium with the winner's trophy
  finGirls = []; finTrophy = null;
  const at = (s, off)=>{ const p = trackPoint(s); return {x:p.x - p.tz*off, z:p.z + p.tx*off, ry:Math.atan2(p.tz, -p.tx)}; };
  [[0xff5fa2,0x3a2418],[0xffd23a,0xb5651d],[0x3aa8ff,0x111111]].forEach((c,i)=>{ const q = at(LINE_S + 16 + i*3.2, halfW + 4.5), g = makeGirl2(c[0], c[1], [0xf1c9a5,0xd9a07a,0x8d5a3b][i]); g.position.set(q.x,0,q.z); g.rotation.y = q.ry; g.scale.setScalar(1.15); G.add(g); finGirls.push(g); });
  const q = at(LINE_S + 34, halfW + 9), pg = new THREE.Group(); pg.position.set(q.x,0,q.z); pg.rotation.y = q.ry;
  [[0,1.6,0xffd23a],[-2.6,1.1,0xc9ced6],[2.6,0.8,0xcd7f32]].forEach(b=>{ const m = new THREE.Mesh(new THREE.BoxGeometry(2.4,b[1],2.2), new THREE.MeshPhongMaterial({color:b[2], shininess:60})); m.position.set(b[0], b[1]/2, 0); pg.add(m); });
  const gold = new THREE.MeshPhongMaterial({color:0xffd23a, shininess:90, emissive:0x553300}), tr = new THREE.Group();
  [[new THREE.CylinderGeometry(0.45,0.5,0.15,12),0.08],[new THREE.CylinderGeometry(0.08,0.08,0.5,8),0.4],[new THREE.CylinderGeometry(0.5,0.22,0.7,12),0.98]].forEach(a=>{ const m = new THREE.Mesh(a[0], gold); m.position.y = a[1]; tr.add(m); });
  [-1,1].forEach(s=>{ const h = new THREE.Mesh(new THREE.TorusGeometry(0.2,0.04,6,12), gold); h.position.set(s*0.5,1.0,0); tr.add(h); });
  tr.position.y = 1.6; tr.scale.setScalar(1.3); tr.visible = false; pg.add(tr); G.add(pg); finTrophy = tr;
}
function buildFinishStage2(G){                                          // a raised stage beside the finish line: girls + podium are seen over the barrier and the stands
  finGirls = []; finTrophy = null;
  const p = trackPoint(LINE_S + 26), off = halfW + 5.5, st = new THREE.Group();
  st.position.set(p.x - p.tz*off, 0, p.z + p.tx*off); st.rotation.y = Math.atan2(-p.tz, p.tx);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(30,1.4,4.6), new THREE.MeshPhongMaterial({color:0x1a2a4a, shininess:30})); deck.position.y = 0.7; st.add(deck);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(30,0.18,0.1), new THREE.MeshBasicMaterial({color:0xffcc33})); strip.position.set(0,1.2,-2.33); st.add(strip);
  [[0xff5fa2,0x3a2418],[0xffd23a,0xb5651d],[0x3aa8ff,0x111111]].forEach((c,i)=>{ const g = makeGirl2(c[0], c[1], [0xf1c9a5,0xd9a07a,0x8d5a3b][i]); g.position.set(-10 + i*3.6, 1.4, -0.6); g.rotation.y = Math.PI; g.scale.setScalar(1.15); g.userData.by = 1.4; st.add(g); finGirls.push(g); });
  const pg = new THREE.Group(); pg.position.set(8, 1.4, -0.4); pg.rotation.y = Math.PI;
  [[0,1.6,0xffd23a],[-2.6,1.1,0xc9ced6],[2.6,0.8,0xcd7f32]].forEach(b=>{ const m = new THREE.Mesh(new THREE.BoxGeometry(2.4,b[1],2.2), new THREE.MeshPhongMaterial({color:b[2], shininess:60})); m.position.set(b[0], b[1]/2, 0); pg.add(m); });
  const gold = new THREE.MeshPhongMaterial({color:0xffd23a, shininess:90, emissive:0x553300}), tr = new THREE.Group();
  [[new THREE.CylinderGeometry(0.45,0.5,0.15,12),0.08],[new THREE.CylinderGeometry(0.08,0.08,0.5,8),0.4],[new THREE.CylinderGeometry(0.5,0.22,0.7,12),0.98]].forEach(a=>{ const m = new THREE.Mesh(a[0], gold); m.position.y = a[1]; tr.add(m); });
  [-1,1].forEach(s=>{ const h = new THREE.Mesh(new THREE.TorusGeometry(0.2,0.04,6,12), gold); h.position.set(s*0.5,1.0,0); tr.add(h); });
  tr.position.y = 1.6; tr.scale.setScalar(1.3); tr.visible = false; pg.add(tr); st.add(pg); G.add(st); finTrophy = tr;
}
const towerEl = document.createElement('div'); towerEl.id = 'tower'; document.body.appendChild(towerEl);
function flagCss(n){                                                    // made-up flags (original), one per driver
  let h = 7; for(let i=0;i<n.length;i++) h = (h*31 + n.charCodeAt(i)) >>> 0; const c = ['#d33','#fff','#2468d8','#fc3','#2a9a4a','#222','#f80'], a = c[h%7], b = c[(h>>3)%7], d = c[(h>>6)%7];
  return 'linear-gradient(90deg,' + a + ' 0 33%,' + b + ' 33% 66%,' + d + ' 66%)';
}
function updateTower(){                                                 // TV-style timing tower: position, team, driver, gap to the leader
  if(state !== 'racing'){ towerEl.style.display = 'none'; return; }
  const list = [{n:(username || 'YOU').slice(0,3).toUpperCase(), t:PLAYER_TEAM, s:distance, me:true}];
  (mode === 'room' ? Array.from(remotes.values()) : cars).forEach(c=>list.push({n:String(c.name || '???').slice(0,3).toUpperCase(), t:c.team, s:c.s || 0, me:false}));
  list.sort((a,b)=>b.s - a.s);
  towerEl.innerHTML = list.slice(0,10).map((e,i)=>'<div class="tr' + (e.me ? ' me' : '') + '"><b>' + (i+1) + '</b><i style="background:#' + teamColors[e.t % teamColors.length].toString(16).padStart(6,'0') + '"></i><u style="background:' + flagCss(e.n) + '"></u><span>' + e.n + '</span><em>' + (i ? '+' + ((list[0].s - e.s)/33).toFixed(3) : 'LEADER') + '</em></div>').join('');
  towerEl.style.display = 'block';
}
function showPrize(t){ const b = document.getElementById('prizeBanner'); b.textContent = t; b.classList.add('show'); setTimeout(()=>b.classList.remove('show'), 6000); }
function weatherStep(){
  if(wx.night && headL){ const c = Math.cos(heading), s = Math.sin(heading); headL.position.set(px + c*2, 1.3, pz + s*2); headL.target.position.set(px + c*40, 0, pz + s*40); }   // headlights
  if(finGirls.length){                                                                         // the girls cheer (and go wild when the race ends)
    const ex = state === 'celebrate' ? 1.8 : 1, t = skyT*0.05*ex;
    finGirls.forEach((g,i)=>{ g.position.y = (g.userData.by || 0) + Math.abs(Math.sin(t*1.6 + i*1.3))*0.14*ex; g.rotation.z = Math.sin(t*0.8 + i)*0.04; const sw = Math.sin(t*2 + i)*0.3, u = g.userData; u.arms[0].rotation.z = 0.75 + sw; u.arms[1].rotation.z = -(0.75 - sw); u.elbows[0].rotation.z = 0.35 + Math.sin(t*4 + i)*0.25; u.elbows[1].rotation.z = -(0.35 + Math.sin(t*4 + i + 1)*0.25); u.pony.rotation.x = Math.sin(t*3 + i)*0.2; });
    if(finTrophy) finTrophy.rotation.y += 0.04;
  }
  if(toys){
    toys.rotor.rotation.y += 0.7; const a = skyT*0.004;
    toys.heli.position.set(px + Math.cos(a)*120, 60 + Math.sin(skyT*0.01)*4, pz + Math.sin(a)*120); toys.heli.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); toys.heli.rotation.z = -0.08;
    toys.light.visible = (skyT % 60) < 8;
    toys.bal.forEach((b,i)=>{ const q = skyT*0.0006*(1 + i*0.3) + i*2.1; b.position.set(toys.cx + Math.cos(q)*toys.R, 80 + Math.sin(skyT*0.01 + i)*6 + i*12, toys.cz + Math.sin(q)*toys.R); b.rotation.y = skyT*0.002; });
  }
  if(marshals.length && quality !== 'low' && skyT % 2 === 0) for(const m of marshals){ m.userData.fl.rotation.y = Math.sin(skyT*0.2 + m.userData.ph)*0.6; m.userData.fl.rotation.z = Math.sin(skyT*0.27 + m.userData.ph)*0.35; m.position.y = Math.abs(Math.sin(skyT*0.1 + m.userData.ph))*0.05; }
  if(waveStrips.length && quality !== 'low' && skyT % 2 === 0) for(const w of waveStrips){                // each wave travels toward the beach, grows, foams and fades
    const u = (skyT*0.0035 + w.userData.ph) % 1; w.position.z = w.userData.z0 + 24*(1 - u) - 4*u; w.scale.y = 1 + u*0.8; w.material.opacity = Math.sin(Math.PI*Math.min(1, u*1.05))*0.8;
  }
  if(boatsAnim.length && quality !== 'low' && skyT % 2 === 0) for(const b of boatsAnim){ b.position.y = 0.2 + Math.sin(skyT*0.04 + b.userData.ph)*0.18; b.rotation.z = Math.sin(skyT*0.03 + b.userData.ph)*0.05; }      // boats rock on the waves
  if(seaMesh && quality !== 'low' && skyT % 4 === 0){                                                                   // beach: rolling waves
    const a = seaMesh.geometry.attributes.position, p = a.array, t = skyT*0.03;
    for(let i=0;i<a.count;i++){ const x = p[i*3], y = p[i*3+1]; p[i*3+2] = Math.sin(x*0.02 + t)*0.7 + Math.sin(y*0.06 + t*1.3)*0.5; }
    a.needsUpdate = true; if(skyT % 16 === 0) seaMesh.geometry.computeVertexNormals();
  }
  if(wx.rain && rainObj){
    const a = rainObj.geometry.attributes.position, p = a.array, wind = 0.11 + Math.sin(skyT*0.01)*0.04;
    if(skyT % 2 === 0) for(let i=0;i<p.length;i+=6){ p[i] += wind; p[i+3] += wind; p[i+1] -= 3.1; p[i+4] -= 3.1; if(p[i+4] < 0){ const x = (Math.random()-0.5)*80, z = (Math.random()-0.5)*80, y = 26 + Math.random()*6; p[i]=x; p[i+1]=y; p[i+2]=z; p[i+3]=x+0.22; p[i+4]=y-1.35; p[i+5]=z+0.08; } }
    a.needsUpdate = true; rainObj.position.set(camera.position.x, 0, camera.position.z);
  }
  if(wx.rain && skyT % 210 === 40 && Math.random() < 0.7) bolt = 7;
  if(bolt > 0){
    bolt--; const k = bolt > 4 ? 1 : bolt/4;
    hemi.intensity = wx.hemi + k*2.1; sun.intensity = wx.sunI + k*1.4;
    scene.background.set(k > 0.45 ? 0xe7eef8 : wx.bg); skyDome.material.color.set(k > 0.45 ? 0xf2f6ff : wx.sky);
  } else if(wx.bg != null){ hemi.intensity = wx.hemi; sun.intensity = wx.sunI; scene.background.set(wx.bg); skyDome.material.color.set(wx.sky); }
}
const boatsAnim = [], waveStrips = []; let _BA = null;
function makeBoat(hullHex){                                              // a small motor boat: curved hull, cabin, windscreen, mast
  const g = new THREE.Group(), hm = new THREE.MeshPhongMaterial({color:hullHex, shininess:80, side:THREE.DoubleSide}), wm = new THREE.MeshPhongMaterial({color:0xf4f6f8, shininess:60});
  g.add(loft([{z:-2.6,w:0.15,h:0.5,y:0.35,n:2.5},{z:-1.4,w:1.1,h:0.8,y:0.4,n:3},{z:0.9,w:1.5,h:0.85,y:0.4,n:3},{z:2.3,w:1.3,h:0.75,y:0.4,n:3.2}], hm));
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95,0.55,1.2), wm); cab.position.set(0,1.05,0.5); g.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.97,0.2,1.0), new THREE.MeshPhongMaterial({color:0x223344, shininess:120})); win.position.set(0,1.12,0.5); g.add(win);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.04,1.6,6), wm); mast.position.set(0,1.9,0.5); g.add(mast);
  g.scale.setScalar(1.6); return g;
}
function beachAssets(){                                                  // people on the sand: standing and lying on towels
  if(_BA) return _BA;
  const skins = [0xf1c9a5,0xd9a07a,0x8d5a3b], shirts = [0xff5a5a,0x3a8dde,0xffd23a,0x2fcf7a,0xffffff,0xff8ad0], shorts = [0x2b3a67,0xffffff,0x333333], stand = [], lie = [];
  for(let i=0;i<6;i++){
    const sk = skins[i%3], sh = shirts[i], bt = shorts[i%3];
    stand.push(mergeGeos([[new THREE.CylinderGeometry(0.2,0.22,0.62,8), TM(0,1.1,0,1), sh],[new THREE.SphereGeometry(0.16,8,6), TM(0,1.55,0,1), sk],
      [new THREE.CylinderGeometry(0.09,0.08,0.7,6), TM(-0.1,0.35,0,1), bt],[new THREE.CylinderGeometry(0.09,0.08,0.7,6), TM(0.1,0.35,0,1), bt],
      [new THREE.CylinderGeometry(0.06,0.05,0.6,6), TM(-0.28,1.05,0,1), sk],[new THREE.CylinderGeometry(0.06,0.05,0.6,6), TM(0.28,1.05,0,1), sk]]));
    lie.push(mergeGeos([[new THREE.BoxGeometry(1.0,0.02,2.0), TM(0,0.01,0,1), shirts[(i + 2)%6]],[new THREE.BoxGeometry(0.42,0.16,0.62), TM(0,0.12,-0.2,1), sh],
      [new THREE.BoxGeometry(0.32,0.12,0.62), TM(0,0.1,0.42,1), bt],[new THREE.SphereGeometry(0.15,8,6), TM(0,0.16,-0.68,1), sk]]));
  }
  return (_BA = {stand, lie});
}
const marshals = []; let _MG = null;
function marshalAssets(){                                               // track marshals in orange overalls with a yellow flag
  if(_MG) return _MG;
  const o = 0xff7a1a;
  return (_MG = {body: mergeGeos([[new THREE.CylinderGeometry(0.2,0.22,0.62,8), TM(0,1.1,0,1), o],[new THREE.SphereGeometry(0.16,8,6), TM(0,1.55,0,1), 0xf1c9a5],[new THREE.SphereGeometry(0.17,8,6), TM(0,1.62,0,1), 0xffffff],
    [new THREE.CylinderGeometry(0.09,0.08,0.7,6), TM(-0.1,0.35,0,1), o],[new THREE.CylinderGeometry(0.09,0.08,0.7,6), TM(0.1,0.35,0,1), o],[new THREE.CylinderGeometry(0.06,0.05,0.6,6), TM(-0.28,1.05,0,1), o],[new THREE.CylinderGeometry(0.06,0.05,0.6,6), TM(0.28,1.3,0.1,1), o]]),
    vm: new THREE.MeshLambertMaterial({vertexColors:true}), fm: new THREE.MeshBasicMaterial({color:0xffd400, side:THREE.DoubleSide}), pm: new THREE.MeshLambertMaterial({color:0x888888})});
}
let _TA = null;
function bldGeo(w,h,d){                                                   // building box with window texture scaled to its size
  const g = new THREE.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for(let i=0;i<uv.count;i++){ const f = (i/4)|0, sw = f < 2 ? d : (f > 3 ? w : 6); uv.setXY(i, uv.getX(i)*sw/6, uv.getY(i)*h/6); }
  return g;
}
function themeAssets(){                                                  // scenery for the random tracks: city, village, beach
  if(_TA) return _TA;
  const wt = lit=>{ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = lit ? '#000' : '#5b6574'; x.fillRect(0,0,128,128);
    let s = 7; const rnd = ()=>{ s = (s*16807) % 2147483647; return s/2147483647; };
    for(let i=0;i<4;i++) for(let j=0;j<4;j++){ const on = rnd() < 0.55; x.fillStyle = lit ? (on ? '#ffe9a8' : '#000') : (on ? '#d8e6f5' : '#2c3442'); x.fillRect(i*32 + 6, j*32 + 7, 20, 16); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const wallT = wt(false), litT = wt(true);
  const cityMats = [0xffffff, 0xcfd8e8, 0xe8dcc8, 0xb8d4f0, 0xd9b8a8, 0xa8b8c8, 0x9fc4e8].map(c=>new THREE.MeshLambertMaterial({color:c, map:wallT, emissiveMap:litT, emissive:0x000000}));
  const RY = a => new THREE.Matrix4().makeRotationY(a), TT = (x,y,z) => new THREE.Matrix4().makeTranslation(x,y,z);
  const houses = [0xf4e6c8, 0xf2b8a0, 0xcfe3f2].map(w=>mergeGeos([[new THREE.BoxGeometry(8,4.5,6), TT(0,2.25,0), w], [new THREE.ConeGeometry(6,3,4), TT(0,6,0).multiply(RY(Math.PI/4)), 0xb8442f]]));
  const leafs = []; for(let k=0;k<7;k++) leafs.push([new THREE.ConeGeometry(0.55,3.4,4), TT(0,5.6,0).multiply(RY(k*0.9)).multiply(TT(1.5,0,0)).multiply(new THREE.Matrix4().makeRotationZ(-1.25)), k%2 ? 0x2f8f3a : 0x3da04a]);
  const palm = mergeGeos([[new THREE.CylinderGeometry(0.18,0.3,5.6,6), TT(0,2.8,0), 0x8a6a45]].concat(leafs));
  const umb = [0xe03a3a, 0x2f7fe0].map(c=>mergeGeos([[new THREE.CylinderGeometry(0.06,0.06,2.6,5), TT(0,1.3,0), 0xdddddd], [new THREE.ConeGeometry(2.2,0.9,8), TT(0,2.7,0), c]]));
  const ground = {city: noiseTex('#6a6e76', ['#757981','#5d6168','#80848c','#53575e'], 256, 6000), beach: noiseTex('#e8d49a', ['#f1e0ad','#dcc88c','#efdca3','#d4c080'], 256, 6000)};
  ground.city.repeat.set(260,260); ground.beach.repeat.set(260,260);
  const ad = (t, bg, fg)=>{ const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0,0,512,160); x.fillStyle = fg; x.fillRect(0,0,512,10); x.fillRect(0,150,512,10);
    x.font = '900 78px system-ui,Arial,sans-serif'; x.textAlign = 'center'; x.fillText(t, 256, 104); return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c)}); };
  const bills = [ad('NISH F1','#0c1426','#ffcc33'), ad('WORLD CUP','#b3202a','#ffffff'), ad('RACE DAY','#0f5fa8','#ffffff'), ad('TURBO','#14202e','#35e0a0')];
  const ant = {g:new THREE.CylinderGeometry(0.15,0.25,12,5), m:new THREE.MeshLambertMaterial({color:0x888888}), lg:new THREE.SphereGeometry(0.5,6,6), lm:new THREE.MeshBasicMaterial({color:0xff2a2a})};
  return (_TA = {bills, ant, cityMats, houses, palm, umb, ground, vm:new THREE.MeshLambertMaterial({vertexColors:true})});
}
function buildTrack(seed, mode, pit){
  seed = (seed == null) ? ((Math.random()*4294967296) >>> 0) : (seed >>> 0);
  trackSeed = seed; applyWeather(seed);
  if(trackGroup){
    trackGroup.traverse(o=>{ if(o.userData.own && o.geometry) o.geometry.dispose(); if(o.isInstancedMesh) o.dispose(); });
    scene.remove(trackGroup);
  }
  fanStands.length = 0; standRanges.length = 0;
  TR = ((mode || trackMode) === 'classic') ? genClassic() : genCenterline(seed); LAP_LEN = TR.n*TR.ds;
  skyCenter.x = (TR.minX+TR.maxX)/2; skyCenter.z = (TR.minZ+TR.maxZ)/2;
  PIT.on = (pit === undefined) ? pitOn : !!pit;
  PIT.s0 = LINE_S - 45; PIT.bayS = [0,1,2,3,4].map(t=>PIT.s0 + PIT.gate + (t+0.5)*PIT.bay); PIT.crew = [];
  const G = trackGroup = new THREE.Group(); scene.add(G);
  const n = TR.n, ds = TR.ds;
  const addMesh = (geo, mat)=>{ const m = new THREE.Mesh(geo, mat); m.userData.own = true; G.add(m); return m; };
  const red = [0.8,0.13,0.13], white = [0.95,0.95,0.95];

  addMesh(stripGeo(0, n, -(halfW+3), -0.02, halfW+3, -0.02, 6), runoffMat); // run-off area
  addMesh(stripGeo(0, n, -halfW, 0, halfW, 0, 9), asphaltMat);             // asphalt road
  const curbCol = k => ((k/3|0)%2) ? red : white;
  addMesh(stripGeo(0, n, halfW, 0.012, halfW+0.55, 0.012, 50, curbCol), vcMat); // kerbs
  addMesh(stripGeo(0, n, -halfW-0.55, 0.012, -halfW, 0.012, 50, curbCol), vcMat);
  const wallCol = k => ((k/5|0)%2) ? [0.66,0.67,0.69] : [0.58,0.59,0.61];                      // concrete wall
  const ix = sv => Math.round((((sv % LAP_LEN) + LAP_LEN) % LAP_LEN)/ds);
  const gA = ix(PIT.s0 + PIT.gate), gB = ix(PIT.s0 + PIT.len - PIT.gate), r0 = ix(PIT.s0 + PIT.len), r1 = ix(PIT.s0);
  const rightPieces = PIT.on ? [[gA, gB - gA], [r0, (n - r0) + r1]] : [[0, n]];                                        // right barrier is open at the pit entry and exit
  rightPieces.forEach(([i0,c])=> addMesh(stripGeo(i0, c, halfW+3, 0, halfW+3, 0.85, 50, wallCol), vcMat));   // barriers
  addMesh(stripGeo(0, n, -(halfW+3), 0, -(halfW+3), 0.85, 50, wallCol), vcMat);
  [-1,1].forEach(sd=>{
    addMesh(stripGeo(0, n, sd*(halfW-0.55), 0.008, sd*(halfW-0.25), 0.008, 50), lineMat); // white edge lines
  });
  const fenceMat = (()=>{ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(205,210,218,.95)'; x.lineWidth = 2;
    for(let i=-64;i<=64;i+=16){ x.beginPath(); x.moveTo(i,0); x.lineTo(i+64,64); x.stroke(); x.beginPath(); x.moveTo(i+64,0); x.lineTo(i,64); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return new THREE.MeshBasicMaterial({map:t, transparent:true, alphaTest:0.3, side:THREE.DoubleSide, depthWrite:false}); })();
  addMesh(stripGeo(0, n, -(halfW+3.1), 1.9, -(halfW+3.1), 5.2, 260), fenceMat);                    // tall metal fence
  rightPieces.forEach(([i0,c])=> addMesh(stripGeo(i0, c, halfW+3.1, 1.9, halfW+3.1, 5.2, 260), fenceMat));
  addMesh(stripGeo(0, n, -(halfW+3.1), 0.86, -(halfW+3.1), 1.9, 8.8), boardMat);                   // advertising boards on the barriers
  rightPieces.forEach(([i0,c])=> addMesh(stripGeo(i0, c, halfW+3.1, 0.86, halfW+3.1, 1.9, 8.8), boardMat));
  addMesh(stripGeo(0, n, -3.2, 0.006, -1.5, 0.006, 50), rubberMat);         // dark rubbered-in racing line
  addMesh(stripGeo(0, n, 1.5, 0.006, 3.2, 0.006, 50), rubberMat);
  if(PIT.on){ // pit lane on the right of the start straight, with a garage + crew for every team
    const pit0 = ix(PIT.s0), pitN = Math.round(PIT.len/ds), gN = Math.round(PIT.gate/ds);
    const laneA = halfW + 3.7, laneB = halfW + 9.2, bayB = halfW + 12.2;
    addMesh(stripGeo(pit0, gN, halfW, 0.002, laneA, 0.002, 9), asphaltMat); // entry road
    addMesh(stripGeo(pit0 + pitN - gN, gN, halfW, 0.002, laneA, 0.002, 9), asphaltMat); // exit road
    addMesh(stripGeo(pit0, pitN, laneA, 0.002, bayB, 0.002, 9), asphaltMat); // pit lane
    addMesh(stripGeo(pit0, pitN, laneB-0.2, 0.01, laneB, 0.01, 50), lineMat); // pit line
    const nb = Math.round(20/ds);
    PIT.bayS.forEach((sc,t)=>{                                                                    // team-coloured bay boxes
      const bm = new THREE.MeshBasicMaterial({color:teamColors[t], transparent:true, opacity:0.6, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, side:THREE.DoubleSide});
      addMesh(stripGeo(ix(sc - 10), nb, laneB+0.3, 0.012, bayB-0.3, 0.012, 50), bm);
    });
    const sign = (sv, off, txt, bg, fg, w)=>{
      const p = trackPoint(sv), m = addMesh(new THREE.PlaneGeometry(w, w/4), stickerMat(txt, bg, fg));
      m.rotation.set(-Math.PI/2, Math.atan2(-p.tx, -p.tz), 0, 'YXZ'); const q = pitXY(sv, off); m.position.set(q.x, 0.02, q.z);
    };
    sign(PIT.s0 + 14, halfW + 6.4, 'PIT ENTRY', '#1e41ff', '#ffffff', 6);
    sign(PIT.s0 + 26, halfW + 6.4, 'LIMIT 80', '#ffd400', '#111111', 5);
    sign(PIT.s0 + PIT.len - 14, halfW + 6.4, 'PIT EXIT', '#1e41ff', '#ffffff', 6);
    const redM = new THREE.MeshLambertMaterial({color:0xc62828}), tyreM = new THREE.MeshLambertMaterial({color:0x151518});
    PIT.bayS.forEach((sc,t)=>{
      const p = trackPoint(sc), col = teamColors[t], gg = new THREE.Group();
      gg.position.set(p.x + (-p.tz)*(halfW + 16.4), 0, p.z + p.tx*(halfW + 16.4));
      gg.lookAt(gg.position.x + p.tx, 0, gg.position.z + p.tz);                                   // local +X faces the track
      const wallM = new THREE.MeshLambertMaterial({color:0xdadde2}), roofM = new THREE.MeshLambertMaterial({color:col}), inM = new THREE.MeshLambertMaterial({color:0x2a2c31});
      const bx = (w,h,d,m,x,y,z)=>{ const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); o.userData.own = true; o.position.set(x,y,z); gg.add(o); return o; };
      bx(0.5,6.4,24,wallM,-3.9,3.2,0); bx(8,6.4,0.5,wallM,0,3.2,-12); bx(8,6.4,0.5,wallM,0,3.2,12);   // back + side walls
      bx(8.6,0.5,24.6,roofM,0,6.65,0);                                                            // roof in the team colour
      bx(0.5,2.6,24,inM,3.9,5.1,0);                                                               // beam above the open front
      bx(8,0.05,24,inM,0,0.03,0);                                                                 // garage floor
      bx(1.6,1.3,3,redM,-2.8,0.65,-7); bx(1.6,1.3,3,redM,-2.8,0.65,6.5);                          // tool chests
      for(let h=0;h<3;h++){ const ty = new THREE.Mesh(pitTyreGeo, tyreM); ty.position.set(-2.9, 0.18 + h*0.36, 0); gg.add(ty); }   // spare tyres
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(10,2.5), stickerMat(teamNames[t].toUpperCase(), hexCol(col), '#ffffff'));
      sg.rotation.y = Math.PI/2; sg.position.set(4.2,5.1,0); gg.add(sg);                          // team name above the garage
      G.add(gg);
    });
    PIT.crew = PIT.bayS.map((sc,t)=>{                                                             // four mechanics per garage
      const bodyM = new THREE.MeshLambertMaterial({color:teamColors[t]}), headM = new THREE.MeshLambertMaterial({color:0xe0ac69});
      const homes = [[-7,13.6],[-3,13.6],[3,13.6],[7,13.6]], works = [[-3,-1.9],[-3,1.9],[3,-1.9],[3,1.9]];
      return homes.map((h,k)=>{
        const m = new THREE.Group(), b = new THREE.Mesh(pitFigBody, bodyM), hd = new THREE.Mesh(pitFigHead, headM);
        b.position.y = 0.5; hd.position.y = 1.2; m.add(b, hd); G.add(m);
        const home = pitXY(sc + h[0], halfW + h[1]), work = pitXY(sc + works[k][0], halfW + 10.6 + works[k][1]);
        m.position.set(home.x, 0, home.z);
        return {m, home, work, k};
      });
    });
  }
  { // big painted logo on the start straight, readable as you drive towards the line
    const p = trackPoint(LINE_S + 34), logo = addMesh(new THREE.PlaneGeometry(13, 3.4), paintMat);
    logo.rotation.x = -Math.PI/2; logo.rotation.order = 'YXZ'; logo.rotation.set(-Math.PI/2, Math.atan2(-p.tx, -p.tz), 0);
    logo.position.set(p.x, 0.016, p.z);
  }

  { // start-lights gantry above the start line
    const p = trackPoint(LINE_S), nx = -p.tz, nz = p.tx, wd = halfW + 1.4;
    const beam = addMesh(new THREE.BoxGeometry(wd*2, 0.6, 0.7), new THREE.MeshLambertMaterial({color:0x222226}));
    beam.position.set(p.x, 7.4, p.z); beam.lookAt(p.x + p.tx, 7.4, p.z + p.tz);
    const board = addMesh(new THREE.PlaneGeometry(9,0.82), stickerMat('NISH F1 · START','#11151e','#ffcc33'));
    board.position.set(p.x-p.tx*0.42,8.24,p.z-p.tz*0.42); board.rotation.y = Math.atan2(-p.tx,-p.tz);
    [-1,1].forEach(sd=>{ const po = addMesh(new THREE.BoxGeometry(0.5,7.4,0.5), new THREE.MeshLambertMaterial({color:0x2c2c30})); po.position.set(p.x + nx*sd*wd, 3.7, p.z + nz*sd*wd); });
    gantryLights = [];
    for(let i=-2;i<=2;i++){
      const mat = new THREE.MeshBasicMaterial({color:0x2a0a0a}), lm = addMesh(new THREE.SphereGeometry(0.42,10,8), mat);
      lm.position.set(p.x + nx*i*1.9 - p.tx*0.45, 7.4, p.z + nz*i*1.9 - p.tz*0.45);
      gantryLights.push(mat);
    }
  }
  { // start / finish line + grid slots
    const p = trackPoint(LINE_S), nx = -p.tz, nz = p.tx, bm = ci => new THREE.MeshBasicMaterial({color:ci});
    for(let i=-4;i<=4;i++){
      const off = i*(halfW*2/9), sq = addMesh(new THREE.BoxGeometry(halfW*2/9*0.9, 0.04, 1.4), bm((i+4)%2===0 ? 0x111111 : 0xffffff));
      sq.position.set(p.x+nx*off, 0.02, p.z+nz*off); sq.lookAt(sq.position.x + p.tx, 0.02, sq.position.z + p.tz);
    }
    const wm = bm(0xffffff);
    for(let i=0;i<NUM_CARS;i++){
      const gp = gridSlot(i), tp = trackPoint(gp.s), tx = -tp.tz, tz = tp.tx;
      const mk = addMesh(new THREE.BoxGeometry(1.9, 0.02, 0.15), wm);
      mk.position.set(tp.x + tx*gp.off + tp.tx*2.3, 0.012, tp.z + tz*gp.off + tp.tz*2.3);
      mk.lookAt(mk.position.x + tp.tx, 0.012, mk.position.z + tp.tz);
    }
  }

  const addStand = (sStart, len, side)=>{
    const i0 = Math.round(sStart/ds), cnt = Math.round(len/ds), base = halfW + 4.5, sg = side;
    for(let t=0;t<5;t++){
      const h = 1.2 + t*1.1, hp = t ? 1.2 + (t-1)*1.1 : 0, d0 = sg*(base + t*1.6), d1 = sg*(base + (t+1)*1.6);
      addMesh(stripGeo(i0, cnt, d0, hp, d0, h, 4.4), riserMat);                                    // front of the step: crowd colours
      addMesh(stripGeo(i0, cnt, d0, h, d1, h, 12), concreteMat);                                   // top of the step
    }
    addMesh(stripGeo(i0, cnt, sg*(base+0.5), 8.4, sg*(base+9), 8.4, 12), roofMat);               // roof
    addMesh(stripGeo(i0, cnt, sg*(base-0.1), 0, sg*(base-0.1), 1.1, 8.8), boardMat);
    const wallM = new THREE.MeshLambertMaterial({color:0x7d8087, side:THREE.DoubleSide});
    const endM = new THREE.MeshLambertMaterial({map:standTex(1)});
    addMesh(stripGeo(i0, cnt, sg*(base+0.45), 7.3, sg*(base+0.45), 8.4, 14), new THREE.MeshBasicMaterial({map:standTex(0), side:THREE.DoubleSide}));
    if(wx.night){                                                                                   // night: lit stand + floodlights on the roof
      addMesh(stripGeo(i0, cnt, sg*(base+0.1), 0.15, sg*(base+8), 6.6, 1), new THREE.MeshBasicMaterial({color:0xffe2a8, transparent:true, opacity:0.28, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide}));
      const m = Math.max(2, Math.floor(len/7)), fl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4,0.5,0.5), new THREE.MeshBasicMaterial({color:0xffffff}), m), o = new THREE.Object3D();
      for(let k=0;k<m;k++){ const p = trackPoint(sStart + (k + 0.5)*len/m), dd = sg*(base + 0.3); o.position.set(p.x + (-p.tz)*dd, 8.8, p.z + p.tx*dd); o.rotation.y = Math.atan2(-p.tz, p.tx); o.updateMatrix(); fl.setMatrixAt(k, o.matrix); }
      fl.frustumCulled = false; G.add(fl);
    }       // painted roof banner
    addMesh(stripGeo(i0, cnt, sg*(base+8.1), 0, sg*(base+8.1), 8.4, 10), wallM);                    // back wall closes the rear
    [0, len].forEach(q=>{                                                                          // end walls close both sides
      const p = trackPoint(sStart + q), d = sg*(base + 4.5), e = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.4, 9), endM);
      e.position.set(p.x + (-p.tz)*d, 4.2, p.z + p.tx*d); e.rotation.y = Math.atan2(-p.tz, p.tx); G.add(e);
    });             // advert board
    for(let q=0; q<=len; q += 26){
      const p = trackPoint(sStart + q), po = new THREE.Mesh(postGeo, postMat);
      po.position.set(p.x + (-p.tz)*sg*(base+8.6), 4.2, p.z + p.tx*sg*(base+8.6)); G.add(po);
    }
    const nPer = Math.floor(len/1.15), total = nPer*5, mk = (geo, mat, c)=>{ const m = new THREE.InstancedMesh(geo, mat, c); m.frustumCulled = false; G.add(m); return m; };
    const legI = mk(fanLegGeo, fanMat, total), torsoI = mk(fanTorsoGeo, fanMat, total), headI = mk(fanHeadGeo, fanMat, total),
          hairI = mk(fanHairGeo, fanMat, total), armLI = mk(fanArmGeo, fanMat, total), armRI = mk(fanArmGeo, fanMat, total);
    const fans = [], flagIdx = []; let k = 0;
    for(let t=0;t<5;t++){
      const h = 1.2 + t*1.1;
      for(let j=0;j<nPer;j++, k++){
        const p = trackPoint(sStart + (j+0.5)*(len/nPer) + (Math.random()-0.5)*0.25);
        const d = sg*(base + t*1.6 + 0.8 + (Math.random()-0.5)*0.4);
        const yaw = Math.atan2(sg*p.tx, sg*p.tz);                                                 // face the track
        fans.push({x:p.x + (-p.tz)*d, y:h, z:p.z + p.tx*d, yaw, sn:Math.sin(yaw), cs:Math.cos(yaw),
                   ph:Math.random()*6.3, sp:2.5 + Math.random()*3, cheer:Math.random() < 0.45});
        const shirt = shirts[(Math.random()*shirts.length)|0], skin = skins[(Math.random()*skins.length)|0];
        torsoI.setColorAt(k, fanCol.setHex(shirt));
        legI.setColorAt(k, fanCol.setHex(jeans[(Math.random()*jeans.length)|0]));
        headI.setColorAt(k, fanCol.setHex(skin));
        armLI.setColorAt(k, fanCol.setHex(skin)); armRI.setColorAt(k, fanCol.setHex(skin));
        hairI.setColorAt(k, fanCol.setHex(Math.random() < 0.3 ? shirt : hairs[(Math.random()*hairs.length)|0]));
        if(Math.random() < 0.12) flagIdx.push(k);
      }
    }
    [legI,torsoI,headI,hairI,armLI,armRI].forEach(m=>{ m.instanceColor.needsUpdate = true; });
    const nF = Math.max(1, flagIdx.length), poleI = mk(fanPoleGeo, fanMat, nF), clothI = mk(fanClothGeo, fanClothMat, nF);
    flagIdx.forEach((fi,q)=>{ poleI.setColorAt(q, fanCol.setHex(0xdddddd)); clothI.setColorAt(q, fanCol.setHex(shirts[(Math.random()*shirts.length)|0])); });
    poleI.instanceColor.needsUpdate = true; clothI.instanceColor.needsUpdate = true;
    poleI.count = clothI.count = flagIdx.length;
    fanStands.push({legI, torsoI, headI, hairI, armLI, armRI, poleI, clothI, fans, flags: flagIdx.map(i=>({i}))});
  };
  const curvA = new Float64Array(n);
  for(let i=0;i<n;i++){
    const a = TR.pts[(i-4+n)%n], b = TR.pts[i], c = TR.pts[(i+4)%n];
    curvA[i] = Math.abs(Math.atan2((b.x-a.x)*(c.z-b.z) - (b.z-a.z)*(c.x-b.x), (b.x-a.x)*(c.x-b.x) + (b.z-a.z)*(c.z-b.z)));
  }
  let s2 = LAP_LEN*0.5-44, bestSum = 1e18; const W2 = Math.round(88/ds);
  for(let i=Math.floor(0.3*n); i<Math.floor(0.85*n); i+=3){
    let sum = 0; for(let j=0;j<W2;j+=2) sum += curvA[(i+j)%n];
    if(sum < bestSum){ bestSum = sum; s2 = i*ds; }
  }
  { // tyre walls on the outside of the sharper corners
    const tI0 = [];
    for(let i=0;i<n;i+=3){
      if(curvA[i] < 0.085) continue;
      const a = TR.pts[i], b = TR.pts[(i+4)%n];
      const turnRight = (b.tx-a.tx)*(-a.tz) + (b.tz-a.tz)*a.tx > 0;
      tI0.push({i, side: turnRight ? -1 : 1});                                       // outside = the side the corner bends away from
    }
    if(tI0.length){
      const tI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.46,0.46,0.34,10), new THREE.MeshLambertMaterial({color:0xffffff}), tI0.length*3);
      tI.frustumCulled = false; G.add(tI);
      const D = new THREE.Object3D(), pal = [0x161618, 0x161618, 0xcc2222, 0xf2f2f2]; let k = 0;
      for(const c of tI0){
        const p = TR.pts[c.i], off = c.side*(halfW + 3.9);
        for(let h=0; h<3; h++, k++){
          D.position.set(p.x + (-p.tz)*off, 0.17 + h*0.34, p.z + p.tx*off); D.updateMatrix(); tI.setMatrixAt(k, D.matrix);
          tI.setColorAt(k, fanCol.setHex(pal[((c.i/3|0) + h) % 4]));
        }
      }
      tI.instanceColor.needsUpdate = true;
    }
  }
  [[LINE_S-6, 88, PIT.on ? [-1] : [1,-1]], [s2, 88, [1,-1]]].forEach(([sS,len,sides])=>{
    standRanges.push({s0:((sS%LAP_LEN)+LAP_LEN)%LAP_LEN, len});
    sides.forEach(sd=>addStand(sS, len, sd));
  });
  if(PIT.on) standRanges.push({s0:PIT.s0 - 10, len:PIT.len + 20});                 // keep trees and open-air crowds out of the pit area
  animateFans(0, false);

  const crowdFromFans = fans=>{                                       // instanced spectators from a list of positions
    const total = fans.length, mk = (geo, mat, c)=>{ const m = new THREE.InstancedMesh(geo, mat, c); m.frustumCulled = false; G.add(m); return m; };
    const legI = mk(fanLegGeo, fanMat, total), torsoI = mk(fanTorsoGeo, fanMat, total), headI = mk(fanHeadGeo, fanMat, total),
          hairI = mk(fanHairGeo, fanMat, total), armLI = mk(fanArmGeo, fanMat, total), armRI = mk(fanArmGeo, fanMat, total), flagIdx = [];
    fans.forEach((f,k)=>{
      const shirt = shirts[(Math.random()*shirts.length)|0], skin = skins[(Math.random()*skins.length)|0];
      torsoI.setColorAt(k, fanCol.setHex(shirt));
      legI.setColorAt(k, fanCol.setHex(jeans[(Math.random()*jeans.length)|0]));
      headI.setColorAt(k, fanCol.setHex(skin)); armLI.setColorAt(k, fanCol.setHex(skin)); armRI.setColorAt(k, fanCol.setHex(skin));
      hairI.setColorAt(k, fanCol.setHex(Math.random() < 0.3 ? shirt : hairs[(Math.random()*hairs.length)|0]));
      if(Math.random() < 0.14) flagIdx.push(k);
    });
    [legI,torsoI,headI,hairI,armLI,armRI].forEach(m=>{ m.instanceColor.needsUpdate = true; });
    const nF = Math.max(1, flagIdx.length), poleI = mk(fanPoleGeo, fanMat, nF), clothI = mk(fanClothGeo, fanClothMat, nF);
    flagIdx.forEach((fi,q)=>{ poleI.setColorAt(q, fanCol.setHex(0xdddddd)); clothI.setColorAt(q, fanCol.setHex(shirts[(Math.random()*shirts.length)|0])); });
    poleI.instanceColor.needsUpdate = true; clothI.instanceColor.needsUpdate = true;
    poleI.count = clothI.count = flagIdx.length;
    fanStands.push({legI, torsoI, headI, hairI, armLI, armRI, poleI, clothI, fans, flags: flagIdx.map(i=>({i}))});
  };
  { // spectators standing in the open on the grass behind the barriers, with a few tents
    const open = [];
    for(let q=0;q<28;q++){
      const sc = Math.random()*LAP_LEN, sg = Math.random() < 0.5 ? -1 : 1;
      if(standRanges.some(r=>{ const dd = (((sc - r.s0) % LAP_LEN) + LAP_LEN) % LAP_LEN; return dd < r.len + 14 || dd > LAP_LEN - 14; })) continue;
      const cnt = 8 + (Math.random()*9|0);
      for(let k=0;k<cnt;k++){
        const p = trackPoint(sc + (Math.random()-0.5)*12), d = sg*(halfW + 5.8 + Math.random()*4.5);
        const x = p.x + (-p.tz)*d, z = p.z + p.tx*d;
        if(project(x, z).dist < halfW + 4.5) continue;
        const yaw = Math.atan2(sg*p.tx, sg*p.tz);
        open.push({x, y:0, z, yaw, sn:Math.sin(yaw), cs:Math.cos(yaw), ph:Math.random()*6.3, sp:2.5 + Math.random()*3, cheer:Math.random() < 0.5});
      }
      if(q%3 === 0){                                                    // a tent behind the group
        const p = trackPoint(sc), dT = sg*(halfW + 13), x = p.x + (-p.tz)*dT, z = p.z + p.tx*dT;
        if(project(x, z).dist > halfW + 9){
          const col = shirts[(Math.random()*shirts.length)|0], tent = new THREE.Group();
          const walls = new THREE.Mesh(tentBoxGeo, new THREE.MeshLambertMaterial({color:0xf0f0f0})); walls.position.y = 0.75;
          const roof = new THREE.Mesh(tentConeGeo, new THREE.MeshLambertMaterial({color:col})); roof.position.y = 2.1; roof.rotation.y = Math.PI/4;
          tent.add(walls, roof); tent.position.set(x, 0, z); G.add(tent);
        }
      }
    }
    if(open.length) crowdFromFans(open);
  }

  swayTrees.length = 0; flagList.length = 0; seaMesh = null;
  const TH = (mode || trackMode) === 'classic' ? null : ((seed >>> 5) % 2 ? 'beach' : 'city'), TA = TH ? themeAssets() : null;      // random tracks get a setting
  bgGrass.material.map = (TA && TA.ground[TH]) || grassTex; bgGrass.material.needsUpdate = true;
  if(TH === 'city'){ TA.cityMats.forEach(m=>m.emissive.setHex(wx.night ? 0xffffff : 0x000000)); if(!wx.rain) scene.fog.far = 300; }
  if(TH === 'beach'){
    const cx = (TR.maxX + TR.minX)/2, sea = new THREE.Mesh(new THREE.PlaneGeometry(2400,900,60,20), new THREE.MeshLambertMaterial({color:0x1f8fd0})), foam = new THREE.Mesh(new THREE.PlaneGeometry(2400,6), new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.6}));
    sea.rotation.x = foam.rotation.x = -Math.PI/2; sea.position.set(cx, 0.05, TR.maxZ + 500); foam.position.set(cx, 0.07, TR.maxZ + 50); G.add(sea, foam); seaMesh = sea;
    const BA = beachAssets(), hulls = [0xffffff,0xe03a3a,0x2f7fe0,0xffd23a], spanX = TR.maxX - TR.minX; boatsAnim.length = 0;
    for(let k=0;k<7;k++){ const bt = makeBoat(hulls[k%4]); bt.position.set(cx + (Math.random() - 0.5)*spanX, 0.2, TR.maxZ + 70 + Math.random()*110); bt.rotation.y = Math.random()*6.28; bt.userData.ph = Math.random()*6.28; G.add(bt); boatsAnim.push(bt); }   // boats bobbing on the sea
    for(let k=0;k<3;k++){ const bt = makeBoat(hulls[(k + 1)%4]); bt.position.set(cx + (Math.random() - 0.5)*spanX*0.8, 0.1, TR.maxZ + 36 + Math.random()*8); bt.rotation.y = Math.PI/2 + (Math.random() - 0.5)*0.4; G.add(bt); }    // boats pulled up on the sand
    for(let k=0;k<50;k++){ const lying = k%3 === 0, pm = new THREE.Mesh(lying ? BA.lie[(Math.random()*6)|0] : BA.stand[(Math.random()*6)|0], TA.vm); pm.scale.setScalar(1.15); pm.position.set(cx + (Math.random() - 0.5)*spanX, 0, TR.maxZ + 20 + Math.random()*26); pm.rotation.y = Math.random()*6.28; G.add(pm); }   // people along the shore
    waveStrips.length = 0;                                                                       // waves that roll in and wash up onto the sand
    const ft = (()=>{ const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0,0,0,64);
      g.addColorStop(0,'rgba(255,255,255,0)'); g.addColorStop(0.55,'rgba(255,255,255,.75)'); g.addColorStop(0.8,'rgba(255,255,255,.95)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0,0,256,64);
      for(let i=0;i<260;i++){ x.fillStyle = 'rgba(255,255,255,' + (0.3 + Math.random()*0.6) + ')'; x.fillRect(Math.random()*256, 24 + Math.random()*36, 2 + Math.random()*5, 1 + Math.random()*2); }
      return new THREE.CanvasTexture(c); })();
    for(let k=0;k<4;k++){ const w = new THREE.Mesh(new THREE.PlaneGeometry(spanX + 500, 7), new THREE.MeshBasicMaterial({map:ft, transparent:true, opacity:0, depthWrite:false})); w.rotation.x = -Math.PI/2; w.position.set(cx, 0.1, TR.maxZ + 50); w.userData = {ph:k/4, z0:TR.maxZ + 50}; G.add(w); waveStrips.push(w); }
  }
  let wZone = null;
  if(TH === 'beach'){                                                                              // the circuit crosses the sea on a bridge
    const i0 = Math.round((LINE_S + LAP_LEN*0.2)/TR.ds), cnt = Math.round(LAP_LEN*0.28/TR.ds);
    wZone = {a: LINE_S + LAP_LEN*0.2, b: LINE_S + LAP_LEN*0.48};
    const wm = new THREE.MeshLambertMaterial({color:0x1f8fd0, transparent:true, opacity:0.93, side:THREE.DoubleSide});
    addMesh(stripGeo(i0 - 14, cnt + 28, halfW + 3.2, 0.06, halfW + 70, 0.06, 30), wm);             // sea on both sides of the bridge
    addMesh(stripGeo(i0 - 14, cnt + 28, -(halfW + 3.2), 0.06, -(halfW + 70), 0.06, 30), wm);
    const am = new THREE.MeshPhongMaterial({color:0xe8eef5, shininess:70}), R = halfW + 3.6, gap = Math.max(1, Math.round(38/TR.ds));
    for(let k=0;k<=cnt;k+=gap){                                                                    // steel arches over the road
      const p = TR.pts[(i0 + k) % TR.n], arch = new THREE.Mesh(new THREE.TorusGeometry(R, 0.38, 8, 28, Math.PI), am);
      arch.position.set(p.x, 0.1, p.z); arch.rotation.y = Math.atan2(-p.tx, -p.tz); G.add(arch);
    }
  }
  for(let tries=0, made=0; tries<900 && made<Math.round((TH === 'city' ? 210 : TH === 'beach' ? 150 : 240)*qs()); tries++){                                       // trees, kept clear of the track and stands
    const x = (Math.random()*2-1)*(TR.maxX-TR.minX)/2 + (TR.maxX+TR.minX)/2 + (Math.random()*2-1)*30;
    const z = (Math.random()*2-1)*(TR.maxZ-TR.minZ)/2 + (TR.maxZ+TR.minZ)/2 + (Math.random()*2-1)*30;
    const pr = project(x, z);
    if(pr.dist < halfW + (TH === 'city' ? 16 : 9)) continue;
    if(wZone && pr.s >= wZone.a - 45 && pr.s <= wZone.b + 45 && pr.dist < halfW + 76) continue;      // no palms standing in the water
    if(standRanges.some(r=>{ const dd = (((pr.s - r.s0) % LAP_LEN) + LAP_LEN) % LAP_LEN; return (dd < r.len + 16 || dd > LAP_LEN - 16) && Math.abs(pr.off) < 36; })) continue;
    let ob;
    if(TH === 'city' && Math.random() < 0.85){ const w = 9 + Math.random()*9, h = 18 + Math.random()*Math.random()*110, d = 9 + Math.random()*9; ob = new THREE.Mesh(bldGeo(w,h,d), TA.cityMats[(Math.random()*TA.cityMats.length)|0]); ob.position.set(x, h/2, z); ob.rotation.y = Math.floor(Math.random()*4)*Math.PI/2;
      if(h > 60){ const an = new THREE.Mesh(TA.ant.g, TA.ant.m); an.position.y = h/2 + 6; ob.add(an); const lt = new THREE.Mesh(TA.ant.lg, TA.ant.lm); lt.position.y = h/2 + 12; ob.add(lt); }        // rooftop mast with a red light
      if(Math.random() < 0.35){ const bd = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w,d)*0.85, Math.min(w,d)*0.85*0.31), TA.bills[(Math.random()*4)|0]); bd.position.set(0, -h/2 + h*(0.25 + Math.random()*0.4), d/2 + 0.06); ob.add(bd); }      // lit advert
      G.add(ob); made++; continue; }
    if(TH === 'village' && Math.random() < 0.4){ ob = new THREE.Mesh(TA.houses[(Math.random()*3)|0], TA.vm); ob.position.set(x, 0, z); ob.rotation.y = Math.random()*6.28; G.add(ob); made++; continue; }
    if(TH === 'beach'){
      const rr = Math.random(), BA = beachAssets();
      if(rr < 0.10){ ob = new THREE.Mesh(TA.houses[(Math.random()*3)|0], TA.vm); ob.scale.setScalar(0.85); }                                  // beach cottage
      else if(rr < 0.30){ ob = new THREE.Mesh(TA.umb[(Math.random()*2)|0], TA.vm); ob.scale.setScalar(1.2); }                                  // umbrella
      else if(rr < 0.45){ ob = new THREE.Mesh(BA.stand[(Math.random()*6)|0], TA.vm); ob.scale.setScalar(1.15); }                               // people standing
      else if(rr < 0.52){ ob = new THREE.Mesh(BA.lie[(Math.random()*6)|0], TA.vm); ob.scale.setScalar(1.15); }                                 // people sunbathing
      else { ob = new THREE.Mesh(TA.palm, TA.vm); ob.scale.setScalar(0.9 + Math.random()*0.5); ob.userData.ph = Math.random()*6.28; swayTrees.push(ob); }
      ob.position.set(x, 0, z); ob.rotation.y = Math.random()*6.28; G.add(ob); made++; continue;
    }
    const tree = new THREE.Mesh(treeGeos[Math.random() < 0.4 ? 1 : 0], treeMats[(Math.random()*3)|0]);
    tree.position.set(x, 0, z); tree.rotation.y = Math.random()*6.28; tree.scale.setScalar(0.8 + Math.random()*0.9); tree.userData.ph = Math.random()*6.28;
    G.add(tree); swayTrees.push(tree); made++;
  }
  const poleG = new THREE.CylinderGeometry(0.05,0.07,6,5); poleG.translate(0,3,0); const poleM = new THREE.MeshLambertMaterial({color:0xdddddd});
  for(let i=0;i<16;i++){                                                                           // waving flags around the circuit
    const p = trackPoint(LINE_S + (i + 0.5)*LAP_LEN/16), d = (i%2 ? 1 : -1)*(halfW + 7.5), g = new THREE.Group();
    g.position.set(p.x + p.tz*d, 0, p.z - p.tx*d); g.rotation.y = 0.6; g.add(new THREE.Mesh(poleG, poleM));
    const cg = new THREE.PlaneGeometry(2.6,1.5,10,1); cg.translate(1.3,0,0);
    const cl = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({color:teamColors[i%5], side:THREE.DoubleSide})); cl.position.set(0.05,5.2,0); g.add(cl);
    G.add(g); flagList.push({geo:cg, base:cg.attributes.position.array.slice(), ph:Math.random()*6});
  }
  if(TH === 'city'){                                                                                // distant skyline
    const cx = (TR.minX + TR.maxX)/2, cz = (TR.minZ + TR.maxZ)/2, rr = Math.max(TR.maxX - TR.minX, TR.maxZ - TR.minZ)/2;
    for(let k=0, m2=0; k<400 && m2<(quality === 'high' ? 110 : quality === 'medium' ? 25 : 0); k++){
      const a = Math.random()*6.283, r = rr*0.8 + 130 + Math.random()*320, x = cx + Math.cos(a)*r, z = cz + Math.sin(a)*r;
      if(project(x, z).dist < halfW + 45) continue;
      const w = 14 + Math.random()*24, h = 50 + Math.random()*Math.random()*170, d = 14 + Math.random()*24, b = new THREE.Mesh(bldGeo(w,h,d), TA.cityMats[(Math.random()*TA.cityMats.length)|0]);
      b.position.set(x, h/2, z); G.add(b); m2++;
    }
  }
  marshals.length = 0;                                                                                  // marshals at the barrier, waving flags
  { const MA = marshalAssets();
    for(let i=0;i<10;i++){
      const p = trackPoint(LINE_S + (i + 0.3)*LAP_LEN/10), sg = i%2 ? 1 : -1, d = sg*(halfW + 4.2), g = new THREE.Group();
      g.position.set(p.x + p.tz*d, 0, p.z - p.tx*d); g.rotation.y = Math.atan2(-p.tz*sg, p.tx*sg); g.scale.setScalar(1.15);
      g.add(new THREE.Mesh(MA.body, MA.vm));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,1.3,5), MA.pm); pole.position.set(0.28,1.95,0.1); g.add(pole);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7,0.45), MA.fm); cloth.position.set(0.63,2.4,0.1); g.add(cloth);
      g.userData = {fl:cloth, ph:Math.random()*6}; G.add(g); marshals.push(g);
    }
  }
  placeToys((TR.minX + TR.maxX)/2, (TR.minZ + TR.maxZ)/2, Math.max(TR.maxX - TR.minX, TR.maxZ - TR.minZ)/2);
  buildFinishStage2(G);
  if(wx.night){                                                                                     // night: floodlit road
    const n = Math.ceil(LAP_LEN/22), o = new THREE.Object3D(), hp = [];
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12,0.16,9,6), new THREE.MeshLambertMaterial({color:0x555a63}), n);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35,8,6), new THREE.MeshBasicMaterial({color:0xfff1c0}), n);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(40,40), poolMat(), n);
    for(let i=0;i<n;i++){
      const p = trackPoint(LINE_S + i*LAP_LEN/n), ld = (i%2 ? 1 : -1)*(halfW + 6);
      o.rotation.set(0,0,0); o.position.set(p.x + p.tz*ld, 4.5, p.z - p.tx*ld); o.updateMatrix(); poles.setMatrixAt(i, o.matrix);
      o.position.y = 9.1; o.updateMatrix(); heads.setMatrixAt(i, o.matrix); hp.push(o.position.x, 9.1, o.position.z);
      o.position.set(p.x, 0.07, p.z); o.rotation.x = -Math.PI/2; o.updateMatrix(); pools.setMatrixAt(i, o.matrix);
    }
    [poles, heads, pools].forEach(m=>{ m.frustumCulled = false; G.add(m); });
    const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hp,3)), new THREE.PointsMaterial({map:poolMat().map, size:7, transparent:true, opacity:0.9, blending:THREE.AdditiveBlending, depthWrite:false}));
    halo.frustumCulled = false; G.add(halo);                                                       // soft glow around every lamp
  }
  buildMapBase();
}

/* ---- realistic tyres: textured sidewall (compound ring + rim with holes) so the spin is visible ---- */
const tyreTexCache = {};
function tyreTexture(ring){
  if(tyreTexCache[ring]) return tyreTexCache[ring];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), m = 64, dot = (r, col)=>{ x.fillStyle = col; x.beginPath(); x.arc(m, m, r, 0, 6.3); x.fill(); };
  x.fillStyle = '#121214'; x.fillRect(0,0,128,128);
  dot(60,'#1c1c1f');
  x.strokeStyle = ring; x.lineWidth = 4; x.beginPath(); x.arc(m, m, 52, 0, 6.3); x.stroke();   // compound colour ring
  dot(38,'#d7dadf'); dot(33,'#7d8087');                                                        // rim
  x.fillStyle = '#26272b';
  for(let i=0;i<6;i++){ const a = i*Math.PI/3; x.beginPath(); x.arc(m+Math.cos(a)*21, m+Math.sin(a)*21, 7, 0, 6.3); x.fill(); }
  dot(10,'#9aa0a8'); dot(4,'#111');
  x.fillStyle = '#d8d8dc'; x.font = 'bold 10px sans-serif'; x.textAlign = 'center'; x.fillText('NISH', m, 21);   // sidewall lettering
  const t = new THREE.CanvasTexture(c); tyreTexCache[ring] = t; return t;
}
function tyreBlurTexture(ring){                                  // the wheel at speed: spokes smear into a smooth disc
  const k = 'b' + ring; if(tyreTexCache[k]) return tyreTexCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), m = 64, dot = (r, col)=>{ x.fillStyle = col; x.beginPath(); x.arc(m, m, r, 0, 6.3); x.fill(); };
  x.fillStyle = '#121214'; x.fillRect(0,0,128,128); dot(60,'#1c1c1f');
  x.strokeStyle = ring; x.lineWidth = 4; x.beginPath(); x.arc(m, m, 52, 0, 6.3); x.stroke();
  const g = x.createRadialGradient(m,m,6,m,m,38); g.addColorStop(0,'#aeb2b8'); g.addColorStop(0.6,'#8a8e95'); g.addColorStop(1,'#5d6066');
  x.fillStyle = g; x.beginPath(); x.arc(m, m, 38, 0, 6.3); x.fill(); dot(5,'#2a2b2f');
  const t = new THREE.CanvasTexture(c); tyreTexCache[k] = t; return t;
}
const carbonTex = (()=>{                                          // carbon-fibre weave for wings and floor
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#17171a'; x.fillRect(0,0,64,64);
  for(let i=0;i<8;i++) for(let j=0;j<8;j++){
    x.fillStyle = (i+j)%2 ? '#222228' : '#0e0e11'; x.fillRect(i*8, j*8, 8, 4);
    x.fillStyle = (i+j)%2 ? '#0e0e11' : '#26262d'; x.fillRect(i*8, j*8+4, 8, 4);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3,3); return t;
})();
const carbonMat = new THREE.MeshPhongMaterial({color:0xffffff, map:carbonTex, shininess:55, specular:0x333333});
let treadMatCache = null;
function treadMat(){
  if(!treadMatCache){
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#151518'; x.fillRect(0,0,64,64);
    x.fillStyle = '#0a0a0c'; for(let i=1;i<4;i++) x.fillRect(0, i*16-1, 64, 2);                 // grooves around the tyre
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4,1);
    treadMatCache = new THREE.MeshLambertMaterial({map:t});
  }
  return treadMatCache;
}
function loft(secs, mat, steps){                                         // a smooth, rounded body: sections [{z,w,h,y,n}] blended along the length (n = how square the section is)
  steps = steps || 18; const R = 22, P = [], I = [], rings = [];
  const cr = (a,b,c,d,t)=>0.5*((2*b) + (-a + c)*t + (2*a - 5*b + 4*c - d)*t*t + (-a + 3*b - 3*c + d)*t*t*t);
  for(let k=0;k<=steps;k++){
    const u = k/steps*(secs.length - 1), i = Math.min(secs.length - 2, Math.floor(u)), t = u - i;
    const A = secs[Math.max(0,i-1)], B = secs[i], C = secs[i+1], D = secs[Math.min(secs.length-1,i+2)], f = key => cr(A[key], B[key], C[key], D[key], t);
    rings.push({z:f('z'), w:Math.max(0.01,f('w')), h:Math.max(0.01,f('h')), y:f('y'), n:Math.max(2, f('n'))});
  }
  rings.forEach(r=>{ for(let j=0;j<R;j++){ const a = j/R*Math.PI*2, c = Math.cos(a), s = Math.sin(a), e = 2/r.n; P.push(Math.sign(c)*Math.pow(Math.abs(c), e)*r.w/2, r.y + Math.sign(s)*Math.pow(Math.abs(s), e)*r.h/2, r.z); } });
  for(let k=0;k<steps;k++) for(let j=0;j<R;j++){ const a = k*R + j, b = k*R + (j + 1)%R, c = (k + 1)*R + j, d = (k + 1)*R + (j + 1)%R; I.push(a,b,c, b,d,c); }
  const f0 = P.length/3; P.push(0, rings[0].y, rings[0].z, 0, rings[steps].y, rings[steps].z);
  for(let j=0;j<R;j++){ I.push(f0, (j + 1)%R, j); I.push(f0 + 1, steps*R + j, steps*R + (j + 1)%R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P,3)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function hull(w0, w1, h0, h1, len, mat){            // box that tapers from the front (-Z) to the rear (+Z)
  const geo = new THREE.BoxGeometry(1,1,1), pos = geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const z = pos.getZ(i), t = z + 0.5;
    pos.setX(i, pos.getX(i)*(w0 + (w1-w0)*t));
    pos.setY(i, pos.getY(i)*(h0 + (h1-h0)*t));
    pos.setZ(i, z*len);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

const numTexCache = {};
function roundelTex(n){                                      // white roundel with the race number
  const k = 'r' + n; if(numTexCache[k]) return numTexCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#f4f4f4'; x.beginPath(); x.arc(64,64,60,0,6.3); x.fill();
  x.lineWidth = 6; x.strokeStyle = '#111'; x.beginPath(); x.arc(64,64,56,0,6.3); x.stroke();
  x.fillStyle = '#111'; x.font = 'bold 66px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); numTexCache[k] = t; return t;
}
const stickerMatCache = {};
function stickerMat(text, bg, fg){                           // sponsor sticker: rounded label with bold italic text
  const key = text + bg + fg; if(stickerMatCache[key]) return stickerMatCache[key];
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'), r = 12;
  x.fillStyle = bg; x.beginPath(); x.moveTo(r,0); x.lineTo(256-r,0); x.quadraticCurveTo(256,0,256,r); x.lineTo(256,64-r);
  x.quadraticCurveTo(256,64,256-r,64); x.lineTo(r,64); x.quadraticCurveTo(0,64,0,64-r); x.lineTo(0,r); x.quadraticCurveTo(0,0,r,0); x.fill();
  x.fillStyle = fg; x.font = 'italic 900 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 35);
  const m = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, side:THREE.DoubleSide});
  stickerMatCache[key] = m; return m;
}
const CAR_SCALE = 1.6;                                       // every car is drawn 60% bigger than the original
function numberTexture(n){                                  // race number decal (white digits, dark outline, transparent background)
  if(numTexCache[n]) return numTexCache[n];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 84px sans-serif';
  x.lineWidth = 9; x.strokeStyle = '#101012'; x.strokeText(String(n), 64, 68);
  x.fillStyle = '#ffffff'; x.fillText(String(n), 64, 68);
  const t = new THREE.CanvasTexture(c); numTexCache[n] = t; return t;
}

function animateCarFx(g, fx){                                      // suspension, driver, antenna, wing flex, hot brakes, wheel blur
  const u = g.userData, t = fx.t, sp = clamp(Math.abs(fx.speed)/0.5, 0, 1);
  if(u.wheelPivots){
    for(const w of u.wheelPivots){                                   // braking loads the front, acceleration the rear, cornering the outside
      const load = (w.front ? fx.dive : -fx.dive*0.7) + fx.roll*w.side*1.2;
      const bump = fx.kerb ? (Math.random()-0.5)*0.05 : Math.sin(t*0.9 + w.ph)*0.007*sp;
      w.p.position.y = w.base - clamp(load*0.045, -0.03, 0.06) + bump;
    }
  }
  if(u.head){ u.head.rotation.y = -fx.steer*0.4; u.head.rotation.z = -fx.roll*0.3; u.head.rotation.x = fx.dive*0.12; u.head.position.y = 0.58 + Math.sin(t*0.6)*0.004*sp; }
  if(u.arms){ u.arms[0].rotation.y = u.arms[1].rotation.y = -fx.steer*0.5; u.arms[0].rotation.x = u.arms[1].rotation.x = Math.sin(t*0.5)*0.02*sp; }
  if(u.antenna) u.antenna.rotation.x = -0.3 - fx.dive*0.2 + Math.sin(t*1.7)*0.06*sp;
  if(u.rwMain) u.rwMain.rotation.x = Math.sin(t*1.1)*0.012*sp;
  if(u.fwBits) u.fwBits.main.rotation.x = Math.sin(t*1.3)*0.012*sp;
  if(u.capMat){
    const hot = clamp(fx.heat, 0, 1);
    u.capMat.emissive.setRGB(hot*0.55, hot*0.2, 0);                  // glowing hot brakes
    const blur = sp > 0.65;
    if(u.blurOn !== blur){ u.blurOn = blur; u.capMat.map = blur ? u.capBlur : u.capSharp; }
  }
}

const _av1 = new THREE.Vector3(), _av2 = new THREE.Vector3(), _avUp = new THREE.Vector3(0,1,0);
function armsRig(grp, spin){                                             // detailed gloved hands on the grips + forearms that stay on the driver's elbows while the wheel turns
  const suit = new THREE.MeshStandardMaterial({color:0x8e1219, roughness:0.78}), gl = new THREE.MeshStandardMaterial({color:0xb71c24, roughness:0.48}), dk = new THREE.MeshStandardMaterial({color:0x1b1b1f, metalness:0.18, roughness:0.42}), wh = new THREE.MeshStandardMaterial({color:0xf0f0f0, roughness:0.68});
  const hands = [], fore = [];
  [-1,1].forEach(sd=>{
    const hand = new THREE.Group(); hand.position.set(sd*0.17,-0.03,0.065); spin.add(hand);
    const add = (geo, mat, x, y, z)=>{ const m = new THREE.Mesh(geo, mat); m.position.set(x,y,z); hand.add(m); return m; };
    for(let k=0;k<4;k++){ add(new THREE.SphereGeometry(0.0125,8,6), gl, sd*0.0, 0.048 - k*0.026, 0.0).scale.set(1.5,1,1); }              // knuckles
    add(new THREE.BoxGeometry(0.05,0.03,0.008), dk, 0, -0.03, 0.036);                                                                  // palm pad
    add(new THREE.CylinderGeometry(0.043,0.046,0.04,12), wh, sd*0.02,-0.075,0.075).rotation.x = Math.PI/2 - 0.35;                      // white glove cuff
    add(new THREE.SphereGeometry(0.014,8,6), gl, sd*-0.052, 0.012, 0.008);                                                              // thumb tip
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05,10,8), suit), m = new THREE.Mesh(new THREE.CylinderGeometry(0.034,0.044,1,10), suit); elbow.position.set(sd*0.31,-0.15,0.46); grp.add(elbow, m);
    hands.push({hand, sd}); fore.push({m, elbow, sd});
  });
  grp.userData.hands = hands; grp.userData.fore = fore; grp.userData.lastGear = 0; grp.userData.tap = 0;
}
function armsUpdate(grp){                                                // forearms follow the hands; the grip tightens when you steer hard; the right hand taps the paddle on a gear change
  const u = grp.userData; if(!u.fore) return;
  if(u.lastGear !== gear){ if(u.lastGear) u.tap = 1; u.lastGear = gear; } u.tap *= 0.85;
  const th = u.spin.rotation.z, c = Math.cos(th), sn = Math.sin(th), lean = Math.min(1, Math.abs(steerVis));
  for(let i=0;i<2;i++){
    const h = u.hands[i], f = u.fore[i], hx = h.sd*0.17, hy = -0.03 + (h.sd > 0 ? u.tap*0.018 : 0);
    h.hand.scale.setScalar(1 + lean*0.05); h.hand.rotation.z = Math.sin(performance.now()*0.011 + i*2)*0.015;                    // tiny finger fidget
    _av1.set(hx*c - hy*sn, hx*sn + hy*c, 0.085); _av2.copy(_av1).sub(f.elbow.position); const len = _av2.length();
    f.m.position.copy(f.elbow.position).addScaledVector(_av2, 0.5); f.m.scale.set(1, len, 1); f.m.quaternion.setFromUnitVectors(_avUp, _av2.normalize());
  }
}
function dressWheel(spin){                                               // realistic F1 wheel: moulded glossy carbon body, buttons, rotary dials
  const carbon = new THREE.MeshPhongMaterial({color:0x14141a, shininess:90, specular:0x7a7f8c});
  const sh = new THREE.Shape(), w = 0.215, h = 0.085, r = 0.03;
  sh.moveTo(-w + r, h); sh.lineTo(w - r, h); sh.quadraticCurveTo(w, h, w, h - r); sh.lineTo(w + 0.012, -0.05); sh.quadraticCurveTo(w + 0.012, -0.115, w - 0.04, -0.12);
  sh.lineTo(0.09, -0.1); sh.lineTo(-0.09, -0.1); sh.lineTo(-w + 0.04, -0.12); sh.quadraticCurveTo(-w - 0.012, -0.115, -w - 0.012, -0.05); sh.lineTo(-w, h - r); sh.quadraticCurveTo(-w, h, -w + r, h);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, {depth:0.03, bevelEnabled:true, bevelThickness:0.008, bevelSize:0.008, bevelSegments:2, curveSegments:10}), carbon); body.position.z = -0.026; spin.add(body);
  const knob = (c, rad, x, y, z)=>{ const o = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad*1.08, 0.014, 18), new THREE.MeshPhongMaterial({color:c, shininess:70})); o.rotation.x = Math.PI/2; o.position.set(x,y,z); spin.add(o); return o; };
  [[0xd24a5a,-0.075,-0.058],[0x2fb39a,0,-0.074],[0xe8963a,0.075,-0.058]].forEach(d=>{ knob(0x202026, 0.024, d[1], d[2], 0.024); knob(d[0], 0.018, d[1], d[2], 0.03); });   // rotary dials
  const cols = [0xffd23a,0x2f7fe0,0xe03a3a,0x35c46a,0xffffff];
  [-1,1].forEach((s,j)=>{ for(let k=0;k<4;k++) knob(cols[(k + j*2)%5], 0.0105, s*0.125, 0.052 - k*0.03, 0.02); for(let k=0;k<2;k++) knob(cols[(k*2 + j)%5], 0.009, s*(0.065 + k*0.03), 0.07, 0.02); });   // buttons
}
function makeWheel3D(){
  const grp = new THREE.Group(); grp.position.set(0,0.5,-0.8); grp.rotation.x = -0.45; grp.scale.setScalar(1.35);      // original steering-wheel position and size
  const spin = new THREE.Group(); grp.add(spin);
  const carbon = new THREE.MeshStandardMaterial({color:0x17171b, metalness:0.25, roughness:0.4}), rubber = new THREE.MeshStandardMaterial({color:0x0c0c0e, roughness:0.84}), red = new THREE.MeshStandardMaterial({color:0xc62828, metalness:0.12, roughness:0.45});

  const box = (w,h,d,m,x,y,z)=>{ const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); o.position.set(x,y,z); spin.add(o); return o; };
  box(0.30,0.15,0.03,carbon, 0,0,0);                                                         // original carbon wheel body
  [-1,1].forEach(sd=>{
    box(0.07,0.20,0.05,rubber, sd*0.17,-0.01,0);                                             // grips
    box(0.012,0.14,0.052,red, sd*0.205,0,0);                                                 // red grip accents
    const gl = new THREE.MeshLambertMaterial({color:0xb71c24}), suit = new THREE.MeshLambertMaterial({color:0x8e1219});
    { const o = new THREE.Mesh(new THREE.SphereGeometry(1,12,10), gl); o.scale.set(0.05,0.04,0.045); o.position.set(sd*0.17,-0.03,0.065); spin.add(o); }                                            // red gloves: back of the hand
    for(let k=0;k<4;k++){ const o = new THREE.Mesh(new THREE.CylinderGeometry(0.0115,0.0115,0.085,8), gl); o.rotation.z = Math.PI/2; o.position.set(sd*0.17, 0.045 - k*0.026, 0.03); spin.add(o); }                 // fingers wrapped over the grip
    { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.013,0.011,0.055,8), gl); o.rotation.z = Math.PI/2 + sd*0.4; o.position.set(sd*0.118,0.012,0.045); spin.add(o); }                                                // thumb
  });
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const tex = new THREE.CanvasTexture(cv), scr = new THREE.Mesh(new THREE.PlaneGeometry(0.23,0.115), new THREE.MeshBasicMaterial({map:tex, toneMapped:false}));
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;            // keep the numbers sharp
  scr.position.set(0,0.0,0.021); spin.add(scr);                                              // live speed + gear display
  const leds = [];
  for(let i=0;i<12;i++){                                                                     // rev lights
    const m = new THREE.MeshBasicMaterial({color:0x25262b}), l = new THREE.Mesh(new THREE.BoxGeometry(0.0095,0.009,0.006), m);
    l.position.set(-0.0605 + i*0.011, 0.055, 0.017); spin.add(l); leds.push(m);
  }
  [[-0.10,0.045,0xd32f2f],[0.10,0.045,0x1976d2],[-0.11,-0.005,0xfbc02d],[0.11,-0.005,0x388e3c],[-0.085,-0.05,0x9e9e9e],[0.085,-0.05,0x9e9e9e]].forEach(([x,y,c])=>{
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.014,10), new THREE.MeshLambertMaterial({color:c}));
    b.rotation.x = Math.PI/2; b.position.set(x,y,0.02); spin.add(b);                         // buttons and rotary dials
  });
  grp.userData = {spin, ctx: cv.getContext('2d'), tex, leds, screen:scr}; dressWheel(spin); armsRig(grp, spin);
  grp.visible = false;
  return grp;
}

function makeF1Car(color, ringOverride){
  const g = new THREE.Group();
  const paint = new THREE.MeshPhongMaterial({color, shininess:70, specular:0x555555});
  g.userData.paintMat = paint; g.userData.paintColor = color;          // so a wreck can be blackened and repaired
  const carbon = carbonMat;
  const white = new THREE.MeshLambertMaterial({color:0xf2f2f2});
  const box = (w,h,d,mat)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  const add = (m,x,y,z,shadow)=>{ m.position.set(x,y,z); if(shadow) m.userData.cs = true; g.add(m); return m; };

  add(box(1.18,0.05,2.9,carbon), 0,0.1,-0.05);                                      // floor
  add(loft([{z:-0.95,w:0.3,h:0.2,y:0,n:3.2},{z:-0.5,w:0.44,h:0.29,y:0.02,n:3.4},{z:0,w:0.52,h:0.37,y:0.03,n:3.4},{z:0.5,w:0.5,h:0.38,y:0.03,n:3.4},{z:0.95,w:0.4,h:0.34,y:0,n:3.2}], paint), 0,0.34,-0.05, true);                        // monocoque
  add(loft([{z:-0.5,w:0.05,h:0.05,y:0,n:2.4},{z:-0.25,w:0.12,h:0.1,y:0.01,n:2.6},{z:0.1,w:0.2,h:0.17,y:0.02,n:3},{z:0.5,w:0.31,h:0.22,y:0.03,n:3.2}], paint), 0,0.27,-1.45, true);                     // nose cone
  [-1,1].forEach(s=>{
    add(loft([{z:-0.45,w:0.22,h:0.18,y:0,n:3},{z:-0.05,w:0.28,h:0.24,y:0,n:3.2},{z:0.4,w:0.22,h:0.2,y:0,n:3},{z:0.8,w:0.1,h:0.12,y:0,n:2.6}], paint), s*0.43,0.31,0.15, true);                // sidepods
    add(box(0.03,0.18,0.5,paint), s*0.5,0.2,-0.55);                                  // bargeboards
  });
  add(loft([{z:-0.62,w:0.2,h:0.32,y:0,n:3},{z:-0.1,w:0.19,h:0.28,y:0,n:3},{z:0.3,w:0.13,h:0.18,y:0,n:2.8},{z:0.62,w:0.06,h:0.09,y:0,n:2.5}], paint), 0,0.62,0.35, true);                       // engine cover
  const airbox = add(box(0.2,0.2,0.16,carbon), 0,0.74,-0.22);                         // airbox (hidden in cockpit view: the camera sits right behind it)
  add(box(0.3,0.1,0.5,carbon), 0,0.5,-0.28);                                         // cockpit
  const head = new THREE.Group(); head.position.set(0,0.58,-0.2); g.add(head); g.userData.head = head;      // the driver's head turns into corners
  const helmetM = new THREE.Mesh(new THREE.SphereGeometry(0.1,12,10), white); head.add(helmetM); g.userData.helmetParts = [helmetM];      // helmet (hidden in cockpit view)
  const suit = new THREE.MeshPhongMaterial({color, shininess:40}), driverBits = [];                     // overalls in the team colour
  driverBits.push(add(box(0.36,0.16,0.22,suit), 0,0.5,-0.02));                                         // shoulders
  g.userData.arms = [-1,1].map(sd=>{
    const a = new THREE.Group(); a.position.set(sd*0.17,0.52,-0.1);
    const fore = box(0.06,0.06,0.34,suit); fore.position.z = -0.17; a.add(fore);
    const glove = box(0.075,0.075,0.075,carbon); glove.position.z = -0.35; a.add(glove);                 // arms follow the steering wheel
    g.add(a); driverBits.push(fore, glove); return a;
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.22,0.03,6,12,Math.PI), carbon);
  halo.rotation.x = Math.PI/2; add(halo, 0,0.68,-0.1);
  const pillar = box(0.04,0.27,0.04,carbon); pillar.rotation.x = 0.73; add(pillar, 0,0.6,-0.41);        // halo front pillar
  // glass: curved aeroscreen, helmet visor and mirror glass
  const glass = new THREE.MeshPhongMaterial({color:0x9fd2ff, transparent:true, opacity:0.32, shininess:140, specular:0xffffff, side:THREE.DoubleSide, depthWrite:false});
  const screen = new THREE.Mesh(new THREE.SphereGeometry(0.19,14,8,0,Math.PI*2,0,Math.PI/2), glass);
  screen.scale.set(0.95,0.7,1.7); add(screen, 0,0.52,-0.4);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.075,10,6), new THREE.MeshPhongMaterial({color:0x0a0f18, shininess:160, specular:0xaaccff}));
  visor.scale.set(1.25,0.55,0.6); visor.position.set(0,0.02,-0.09); head.add(visor); g.userData.helmetParts.push(visor);
  const mirrorGlass = new THREE.MeshBasicMaterial({color:0xffffff, toneMapped:false, side:THREE.DoubleSide});
  const sideMirrors = [];
  [-1,1].forEach((s,i)=>{
    add(box(0.02,0.02,0.16,carbon), s*0.3,0.6,-0.46);                                // mirror stalk
    add(box(0.12,0.075,0.03,paint), s*0.38,0.64,-0.52);                              // mirror housing
    const mat = mirrorGlass.clone(); mat.map = sideMirrorTargets[i].texture;
    const mirror = add(new THREE.Mesh(new THREE.PlaneGeometry(0.098,0.054), mat), s*0.38,0.64,-0.498);
    sideMirrors.push(mirror); // live rear-view camera surface
    add(box(0.2,0.14,0.03,carbon), s*0.43,0.31,-0.36);                               // sidepod inlet
  });
  add(box(0.02,0.26,0.7,paint), 0,0.84,0.62);                                         // shark fin
  const camPod = add(box(0.05,0.06,0.05,carbon), 0,0.86,-0.22);                       // onboard camera pod
  const ventM = new THREE.MeshBasicMaterial({color:0x050506});
  [-1,1].forEach(sd=>{
    for(let i=0;i<4;i++) add(box(0.012,0.05,0.07,ventM), sd*0.51,0.4,-0.02 + i*0.12);                // cooling louvres on the sidepods
    add(box(0.04,0.1,0.15,carbon), sd*0.52,0.28,-1.15);                                               // front brake duct fins
  });
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.01,0.01,0.3,6), carbon); pitot.rotation.x = Math.PI/2; add(pitot, 0,0.29,-1.98);   // pitot tube
  const ant = new THREE.Group(); ant.position.set(0,0.36,-1.15); ant.rotation.x = -0.3; g.add(ant); g.userData.antenna = ant;                    // whip antenna
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.011,0.36,6), carbon); rod.position.y = 0.18; ant.add(rod);
  // race number decals: engine cover (seen from behind) and wing endplates (seen from the side)
  const num = 1 + Math.floor(Math.random()*98), numMat = new THREE.MeshBasicMaterial({map:numberTexture(num), transparent:true, depthWrite:false, side:THREE.DoubleSide});
  const topNum = new THREE.Mesh(new THREE.PlaneGeometry(0.22,0.22), numMat); topNum.rotation.x = -Math.PI/2; add(topNum, 0,0.72,0.5);
  [-1,1].forEach(s=>{ const sn = new THREE.Mesh(new THREE.PlaneGeometry(0.34,0.34), numMat); sn.rotation.y = Math.PI/2; add(sn, s*0.77,0.95,1.12); });
  const noseStripe = add(box(0.08,0.008,0.55,white), 0,0.356,-1.5);                  // white stripe on the nose
  // big race-number roundels and sponsor stickers
  const rMat = new THREE.MeshBasicMaterial({map:roundelTex(num), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
  const noseNum = new THREE.Mesh(new THREE.PlaneGeometry(0.3,0.3), rMat); noseNum.rotation.x = -Math.PI/2; add(noseNum, 0,0.362,-1.28);
  const coverNum = new THREE.Mesh(new THREE.PlaneGeometry(0.34,0.34), rMat); coverNum.rotation.x = -Math.PI/2; add(coverNum, 0,0.722,0.6);
  const sk = (w,h,txt,bg,fg)=>new THREE.Mesh(new THREE.PlaneGeometry(w,h), stickerMat(txt,bg,fg));
  const rwS = sk(1.3,0.32,'NISH F1','#101010','#ffcc33'); rwS.rotation.x = -Math.PI/2; add(rwS, 0,0.949,1.1);      // rear wing
  const fwS = sk(1.0,0.2,'VOLT','#f4f4f4','#d32f2f'); fwS.rotation.x = -Math.PI/2; add(fwS, 0,0.142,-1.72);        // front wing
  const spL = sk(0.62,0.16,'TURBO','#ffcc33','#101010'); spL.rotation.y = -Math.PI/2; add(spL, -0.535,0.31,0.15);   // sidepods
  const spR = sk(0.62,0.16,'APEX','#f4f4f4','#1b1b1b'); spR.rotation.y = Math.PI/2; add(spR, 0.535,0.31,0.15);
  const spL2 = sk(0.4,0.12,'ZEN','#1e41ff','#ffffff'); spL2.rotation.y = -Math.PI/2; add(spL2, -0.52,0.25,-0.22);
  const spR2 = sk(0.4,0.12,'ZEN','#1e41ff','#ffffff'); spR2.rotation.y = Math.PI/2; add(spR2, 0.52,0.25,-0.22);
  g.userData.sideMirrors = sideMirrors;
  g.userData.cockpitHide = [screen, noseNum, noseStripe, fwS, airbox, camPod, halo, pillar].concat(driverBits);   // things that would block or clutter the driver's view                         // white / glassy things that are hidden in the cockpit view

  const fwMain = add(box(1.3,0.035,0.36,carbon), 0,0.12,-1.72, true);               // front wing
  const fwFlap = add(box(1.22,0.03,0.2,paint), 0,0.2,-1.64);
  const fwEp = {};
  [-1,1].forEach(s=>{
    fwEp[s] = add(box(0.035,0.2,0.42,paint), s*0.66,0.17,-1.7);
    add(box(0.03,0.07,0.4,carbon), s*0.6,0.1,-1.7);                                  // footplate
  });
  const fwX1 = add(box(1.1,0.025,0.14,paint), 0,0.25,-1.58);                         // extra front-wing elements
  const fwX2 = add(box(0.9,0.02,0.1,carbon), 0,0.3,-1.53);
  g.userData.fwBits = {main:fwMain, flap:fwFlap, epL:fwEp[-1], epR:fwEp[1], x:[fwX1, fwX2], sticker:fwS};   // these break off as damage grows

  g.userData.rwMain = add(box(1.45,0.09,0.42,carbon), 0,0.9,1.1, true);              // rear wing
  add(box(0.1,0.34,0.1,carbon), 0,0.68,1.15);                                         // central pylon and DRS actuator
  const flapPivot = new THREE.Group(); flapPivot.position.set(0,1.04,1.30);            // hinged at its trailing edge, like a real DRS flap
  const flapMesh = box(1.45,0.06,0.28,paint); flapMesh.position.set(0,0,-0.14); flapMesh.userData.cs = true;
  flapPivot.add(flapMesh); g.add(flapPivot); g.userData.flap = flapPivot;               // lifts open when the wings are activated
  [-1,1].forEach(s=>{
    add(box(0.05,0.42,0.56,paint), s*0.74,0.95,1.12);
    add(box(0.06,0.6,0.06,carbon), s*0.42,0.62,1.1);
  });
  const drsMat = new THREE.MeshBasicMaterial({color:0x1b3a1f}); g.userData.drs = drsMat;   // DRS lights on the endplates
  [-1,1].forEach(s=> add(box(0.04,0.07,0.05,drsMat), s*0.77,1.1,1.2));
  add(box(0.3,0.2,0.3,carbon), 0,0.4,1.05);                                          // rear crash structure
  add(box(0.9,0.04,0.2,carbon), 0,0.3,1.32);                                         // beam wing
  add(box(0.5,0.02,0.12,carbon), 0,0.64,0.98);                                       // T-wing
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07,0.5,8), new THREE.MeshBasicMaterial({color:0xffa31a, transparent:true, opacity:0.85}));
  flame.rotation.x = Math.PI/2; flame.position.set(0,0.5,1.6); flame.visible = false; g.add(flame); g.userData.flame = flame;   // exhaust flame
  const diff = box(0.9,0.05,0.5,carbon); diff.rotation.x = -0.25; add(diff, 0,0.17,1.2);
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.05,0.3,10), new THREE.MeshLambertMaterial({color:0x4a4a50}));
  ex.rotation.x = Math.PI/2; add(ex, 0,0.5,1.2);                                     // exhaust
  const bl = box(0.34,0.1,0.05, new THREE.MeshBasicMaterial({color:0x550000}));
  add(bl, 0,0.62,1.27); g.userData.brake = bl.material;

  const ring = ringOverride || ['#e53935','#fdd835','#f2f2f2'][(Math.random()*3)|0];                // soft / medium / hard compound
  const cap = new THREE.MeshLambertMaterial({map:tyreTexture(ring)}), tread = treadMat();
  g.userData.capMat = cap; g.userData.capSharp = tyreTexture(ring); g.userData.capBlur = tyreBlurTexture(ring);
  g.userData.spins = []; g.userData.fronts = []; g.userData.wheelPivots = [];
  const hubMat = new THREE.MeshPhongMaterial({color:0xc9ccd4, shininess:120}), nutMat = new THREE.MeshPhongMaterial({color:0x2a2c31, shininess:60}), discMat = new THREE.MeshPhongMaterial({color:0x55575e, shininess:80, emissive:0x2a0c00});
  [[-1,0.75],[1,0.75],[-1,-0.95],[1,-0.95]].forEach(([s,z])=>{
    const rear = z > 0, r = rear ? 0.35 : 0.33, w = rear ? 0.40 : 0.30;               // rear tyres are bigger and wider
    const pivot = new THREE.Group(); pivot.position.set(s*(0.62 + (w-0.28)/2), r, z);
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,28), [tread, cap, cap]);
    tyre.rotation.z = Math.PI/2; tyre.userData.cs = true;
    spin.add(tyre); pivot.add(spin); g.add(pivot);
    g.userData.spins.push(spin); if(z < 0) g.userData.fronts.push(pivot);
    g.userData.wheelPivots.push({p:pivot, base:r, front:z < 0, side:s, ph:Math.random()*6});
    const up = box(0.34,0.025,0.035,carbon); up.rotation.z = s*0.2; add(up, s*0.42,0.36,z);      // upper wishbone
    const lo = box(0.34,0.025,0.035,carbon); lo.rotation.z = -s*0.18; add(lo, s*0.42,0.2,z);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.115,0.115,0.014,22), hubMat); hub.rotation.z = Math.PI/2; hub.position.x = s*(w/2 + 0.004); pivot.add(hub);              // silver rim face
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.02,8), nutMat); nut.rotation.z = Math.PI/2; nut.position.x = s*(w/2 + 0.012); pivot.add(nut);                // wheel nut
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.018,24), discMat); disc.rotation.z = Math.PI/2; disc.position.x = -s*(w/2 - 0.05); pivot.add(disc);       // brake disc
    const push = new THREE.Mesh(new THREE.BoxGeometry(0.46,0.014,0.014), carbon); push.position.set(-s*0.23, 0.1, 0); push.rotation.z = s*0.3; pivot.add(push);                        // push-rod to the chassis     // lower wishbone
  });
  g.traverse(o=>{ if(o.isMesh && o.userData.cs) o.castShadow = true; });
  glossify(g);
  g.scale.setScalar(CAR_SCALE);
  return g;
}

function liteCar(g){                                                      // rivals: hide the tiniest parts - nobody sees them at speed, and it saves hundreds of draw calls
  g.traverse(o=>{ if(o.isMesh && o.geometry){ if(!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const sc = o.scale; if(o.geometry.boundingSphere.radius*Math.max(sc.x, sc.y, sc.z) < 0.035) o.visible = false; } });
}
function glossify(g){                                                    // metallic car paint that reflects the sky (falls back to a shiny finish)
  g.traverse(o=>{ const m = o.isMesh && o.material; if(m && m.isMeshLambertMaterial && !m.map && !m.vertexColors){
    o.material = (envTex && quality === 'high') ? new THREE.MeshStandardMaterial({color:m.color, metalness:0.55, roughness:0.3, envMap:envTex, envMapIntensity:1, side:m.side, transparent:m.transparent, opacity:m.opacity})
                        : new THREE.MeshPhongMaterial({color:m.color, shininess:85, specular:0x6a6f7a, side:m.side, transparent:m.transparent, opacity:m.opacity});
    if(envTex && quality === 'high') carMats.push(o.material);
  } });
}
function makeCockLegs(){                                                 // the driver's legs: thighs, knee pads, shins, boots, and the two pedals the feet work
  const mat = (color,roughness=0.72)=>new THREE.MeshStandardMaterial({color,roughness}), g = new THREE.Group();
  const suit = mat(0x941b27), dk = mat(0x17191f,0.82), wh = mat(0xe6e9ee,0.45), boot = mat(0x17191e,0.52), sole = mat(0x70747a,0.75), red = mat(0xc72b38,0.55), alu = new THREE.MeshStandardMaterial({color:0x9a9ca3,metalness:0.48,roughness:0.42});
  const legs = [];
  [-1,1].forEach(s=>{
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.105,1,18,2), suit), shin = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.075,1,18,2), suit);
    [thigh, shin].forEach(m=>{ const st = new THREE.Mesh(new THREE.BoxGeometry(0.014,1,0.028), wh); st.position.x = s*0.075; m.add(st); });             // tailored white suit stripe
    const kneeM = new THREE.Mesh(new THREE.SphereGeometry(0.095,18,14), suit), pad = new THREE.Mesh(new THREE.SphereGeometry(0.07,14,10), dk); pad.scale.set(1,1,0.5); pad.position.set(0,0.015,-0.075); kneeM.add(pad);
    const padMark = new THREE.Mesh(new THREE.BoxGeometry(0.045,0.012,0.009), red); padMark.position.set(0,0.035,-0.108); kneeM.add(padMark);       // stitched knee armor
    const bg = new THREE.Group(), shoe = new THREE.Mesh(new THREE.SphereGeometry(1,18,12), boot), sl = new THREE.Mesh(new THREE.BoxGeometry(0.13,0.022,0.30), sole), cuff = new THREE.Mesh(new THREE.TorusGeometry(0.05,0.012,8,18), red);
    shoe.scale.set(0.067,0.052,0.16); shoe.position.set(0,0,-0.05); sl.position.set(0,-0.052,-0.05);
    cuff.rotation.x = Math.PI/2; cuff.position.set(0,0.045,0.018);
    const sideMark = new THREE.Mesh(new THREE.BoxGeometry(0.012,0.035,0.085), red); sideMark.position.set(s*0.064,0,-0.045);                  // boot side detail
    for(let k=0;k<4;k++){ const lace = new THREE.Mesh(new THREE.BoxGeometry(0.062,0.008,0.01), wh); lace.position.set((k%2 ? 0.012 : -0.012),0.045,-0.105 + k*0.035); lace.rotation.z = k%2 ? -0.22 : 0.22; bg.add(lace); }
    bg.add(shoe, sl, cuff, sideMark); g.add(thigh, shin, kneeM, bg);
    legs.push({s, hip:[s*0.17,0.22,0.1], knee:[s*0.22,0.2,-0.85], foot:[s*0.17,0.12,-1.35], thigh, shin, kneeM, bg});
  });
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.15,0.16,0.022), alu), gas = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.15,0.022), alu);
  brake.position.set(-0.12,0.2,-1.42); gas.position.set(0.11,0.18,-1.42); g.add(brake, gas);                                                           // pedals
  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.14,0.08,0.28), suit); lap.position.set(0,0.16,-0.55); g.add(lap); // narrow lap panel leaves a clear gap between the legs
  g.userData = {legs, pr:[0,0], pedals:[brake, gas]};
  g.visible = false; return g;
}
function legsUpdate(g){                                                  // left foot works the brake, right foot the throttle; the knees follow
  const u = g && g.userData; if(!u || !u.legs) return;
  u.pr[0] += ((braking ? 1 : 0) - u.pr[0])*0.17; u.pr[1] += ((gasHeld ? 1 : 0) - u.pr[1])*0.17;
  const t = performance.now()*0.005, load = clamp(speed/VMAX_PLAYER,0,1), place = (m, A, B)=>{ _av2.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const len = _av2.length(); m.position.set((A[0] + B[0])/2, (A[1] + B[1])/2, (A[2] + B[2])/2); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(_avUp, _av2.normalize()); };
  u.legs.forEach((L, i)=>{
    const p = u.pr[i], bounce = Math.sin(t*0.72 + i*0.8)*(0.0015 + load*0.003), corner = steerVis*load;
    const knee = [L.knee[0] - corner*L.s*0.012, L.knee[1] - p*0.022 + bounce, L.knee[2] - p*0.045], foot = [L.foot[0] - corner*L.s*0.008, L.foot[1] - p*0.045 + bounce*0.6, L.foot[2] - p*0.12];
    place(L.thigh, L.hip, knee); place(L.shin, knee, foot); L.kneeM.position.set(knee[0], knee[1], knee[2]);
    L.bg.position.set(foot[0], foot[1] - 0.01, foot[2] + 0.04); L.bg.rotation.x = -p*0.38; L.bg.rotation.y = corner*L.s*0.035; // toes press and legs brace in turns
  });
  u.pedals[0].rotation.x = 0.3 + u.pr[0]*0.35; u.pedals[1].rotation.x = 0.3 + u.pr[1]*0.3;                          // pedals move
}
function makeCockTub(col){                                               // driver view: an open cockpit tub with real leg room, instead of the solid body
  const g = new THREE.Group(), dk = new THREE.MeshStandardMaterial({color:new THREE.Color(col).multiplyScalar(0.55), metalness:0.22, roughness:0.54}), tr = new THREE.MeshStandardMaterial({color:col, metalness:0.58, roughness:0.3});
  const sideGold = new THREE.MeshStandardMaterial({color:0xb58a2c, metalness:0.32, roughness:0.48}), edgeGold = new THREE.MeshStandardMaterial({color:0xf0c84b, metalness:0.42, roughness:0.32});
  const box = (w,h,d,x,y,z,m)=>{ const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); o.position.set(x,y,z); g.add(o); return o; };
  box(0.5,0.03,2.3, 0,0.11,-0.5, dk);                                                                         // floor
  [-1,1].forEach(s=>{ box(0.075,0.34,2.2, s*0.28,0.28,-0.5, sideGold); box(0.078,0.03,2.2, s*0.28,0.455,-0.5, edgeGold); });   // gold cockpit sides + lighter yellow edge
  box(0.58,0.34,0.05, 0,0.28,-1.62, dk); box(0.58,0.03,0.056, 0,0.455,-1.62, tr);                            // front bulkhead
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.1,0.46,12), tr); tip.rotation.x = -Math.PI/2; tip.position.set(0,0.3,-1.88); g.add(tip);   // nose tip beyond it
  g.visible = false; return g;
}
function makeCockHalo(){ const g = new THREE.Group(); g.visible = false; return g; } // keep Driver View clear of the black halo bars
const kmh = v => Math.min(350, v*320/VMAX_PLAYER);                    // what the meters show: full speed = 320, wings = 350
const VMAX_PLAYER = 0.95, WING_DUR = 300;   // wings boost lasts 5 s
let PLAYER_SLOT = 7, PLAYER_TEAM = 3, RACE_N = NUM_CARS, mode = 'single';
const remotes = new Map();
let codeJoining = false, pendingInv = null, roomChecked = false, lastGoId = null, roomCap = null, curRoom = null, myNick = '', myPeer = null, myFinT = null, unsubs = [], lastRes = 0;
let lobbyRefreshTimer = null;
let player, cars = [], speed = 0, distance = 0, state = 'idle', bestPos = null;
let raceFrames = 0, cdFrames = 0;
let px = 0, pz = 0, heading = 0, playerOff = 0, lastS = 0, lapOff = 0, steerVis = 0, fc = 0;
const camLook = new THREE.Vector3();
let camH = 0;   // camera's smoothed heading
let gasHeld = false, throttleLevel = 0, brakeLevel = 0;
let steerInput = 0, braking = false, gear = 0, rpm = 0, lapMarks = [], lastLapIdx = -1, wingsAvail = false, wingsActive = false, wingsFrames = 0, wingFov = 0;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
let camMode = 'cockpit', camPref = 'cockpit';
let paused = false;
let driftMode = false;                                   // settings: drift mode (brake never stops you, turns stay in a slide)
try{ driftMode = localStorage.getItem('racer-drift') === 'on'; }catch(e){}
let moveDir = 0, driftAmt = 0, wasDriftBrake = false, damage = 0, pullSign = 1, lastHealth = -1, wreckT = 0, blastT = 0, parkSide = 1, inLane = false, wasLane = false, repairT = 0, repairStart = 0, dsqPlayer = false, dsqT = 0;          // moveDir = direction the car is actually travelling (differs from the nose while drifting)
const camQ = new THREE.Quaternion(), camEye = new THREE.Vector3();
let brakeHeat = 0;
let shakeT = 0, wallSnd = 0, flameT = 0, pitchV = 0, prevSpeed = 0, lastGearF = 0;
const pFx = {hitT:0, hitDir:1};
let wheelImpact = 0, wheelImpactDir = 1, wallImpactHold = 0;
const countdownEl = document.getElementById('countdown');

// 5 teams x 2 cars: grid slots (0,1)=team 0, (2,3)=team 1, ... so each row is one team
const teamColors = [0x00d2be, 0x1e41ff, 0xff8700, 0xe10600, 0x2a9d4a];  // teal, blue, orange, red, green
const teamNames = ['Teal Arrows','Blue Thunder','Orange Rockets','Red Flames','Green Vipers'];
const driverCodes = ['AKR','BLN','CRV','DLT','EMR','FNX','GLD','HRN','IKO','JET'];
function gridSlot(i){
  const row = Math.floor(i/2), col = i%2;
  return {s: LINE_S - 4 - row*7 - (col?3:0), off: col ? 3.0 : -3.0};
}

function placeAt(obj, arcPos, lateralOffset){
  const p = trackPoint(arcPos);
  // right-hand side of travel direction (positive offset = right)
  const nx = -p.tz, nz = p.tx;
  const x = p.x + nx*lateralOffset, z = p.z + nz*lateralOffset;
  obj.position.set(x,0,z);
  // normal meshes: lookAt points +Z at the target, nose is -Z -> look behind
  obj.lookAt(x - p.tx, 0, z - p.tz);
  return {x,z,tg:{x:p.tx,z:p.tz}};
}

function resetGame(){
  if(player) scene.remove(player);
  cars.forEach(c=>scene.remove(c.mesh));
  cars = [];
  remotes.forEach(r=>scene.remove(r.mesh)); remotes.clear(); myFinT = null;
  lapMarks = []; lastLapIdx = -1;
  wingsAvail = false; wingsActive = false; wingsFrames = 0;      // locked during the first lap
  applyCamVisuals(); clearSkids(); tState = new WeakMap();
  damage = 0; lastHealth = -1; pullSign = Math.random() < 0.5 ? -1 : 1;
  inLane = false; wasLane = false; repairT = 0; dsqPlayer = false; dsqT = 0;
  wreckT = 0; blastT = 0; blastMesh.visible = false; blastFire.visible = false; blastSmoke.visible = false; blastRing.visible = false; if(safety.amb){ scene.remove(safety.amb); safety.amb = null; } safety.on = false;
  document.getElementById('flagBanner').className = '';
  pFx.hitT = 0; wheelImpact = 0; wheelImpactDir = 1; wallImpactHold = 0; shakeT = 0; wallSnd = 0; flameT = 0; pitchV = 0; prevSpeed = 0; lastGearF = 0; spLife.fill(0);
  const ps = gridSlot(PLAYER_SLOT);
  player = makeF1Car(playerPaint(), mode === 'single' ? tyreDef().ring : undefined); if(mode !== 'room') applyLivery(player, CARS[carIdx]);   // your paint and tyres (Room Match: the team colour)
  player.userData.wheel3D = makeWheel3D(); player.add(player.userData.wheel3D); player.userData.cockHalo = makeCockHalo(); player.add(player.userData.cockHalo); player.userData.cockLegs = makeCockLegs(); player.add(player.userData.cockLegs);
  player.userData.cockTub = makeCockTub(player.userData.paintMat.color.getHex()); player.add(player.userData.cockTub);
  player.userData.cockLegs.traverse(o=>{ if(o.isMesh){ o.renderOrder = 10; o.material = o.material.clone(); o.material.depthTest = false; o.material.depthWrite = false; } });   // legs are drawn over the car body
  player.userData.wheel3D.traverse(o=>{ o.renderOrder = 14; if(o.isMesh && o.material){ o.material.depthTest = false; o.material.depthWrite = false; } }); // keep the steering wheel visible above cockpit geometry
  const wheelScreen = player.userData.wheel3D.userData.screen;
  wheelScreen.renderOrder = 16; wheelScreen.material.depthTest = false; wheelScreen.material.depthWrite = false; // keep live speed and gear above the wheel face
  player.userData.cockHalo.traverse(o=>{ o.renderOrder = 12; });
  scene.add(player);
  if(player.userData.wheel3D) player.userData.wheel3D.visible = camMode === 'cockpit';
  {
    const p0 = trackPoint(ps.s);
    px = p0.x + (-p0.tz)*ps.off; pz = p0.z + p0.tx*ps.off;
    heading = Math.atan2(p0.tz, p0.tx); moveDir = heading; driftAmt = 0; wasDriftBrake = false;
    playerOff = ps.off; distance = ps.s; lastS = ps.s; lapOff = 0; steerVis = 0; speed = 0;
  }
  for(let i=0;i<(mode==='single' && !soloRace ? NUM_CARS : 0);i++){
    if(i===PLAYER_SLOT) continue;
    const gs = gridSlot(i), sg = seasonGrid ? seasonGrid[i] : null, tm = sg ? sg.team : Math.floor(i/2);   // World Cup: real drivers + teams
    const mesh = makeF1Car(teamColors[tm]); if(quality === 'low') liteCar(mesh);
    scene.add(mesh);
    cars.push({mesh, id: sg ? sg.id : 'd' + i, team:tm, name: sg ? sg.name : driverCodes[i], fin:null, s:gs.s, off:gs.off, tgt:gs.off, v:0,
               vmax: sg ? 0.74*(1 + Math.max(0, SESSION_TEAMS[tm].bonus) + SESSION_CUPS[curCup - 1].hard) + Math.random()*0.006 : 0.40 + Math.random()*0.10,
               acc: (0.0008 + Math.random()*0.0003) * (sg ? 1.3 : 0.9), delay: Math.floor(Math.random()*(sg ? 12 : 45)),
               wing: !!sg, wLap:0, wAvail:false, wAt:0, wAct:0});
  }
  placePlayer();
  cars.forEach(c=>placeAt(c.mesh, c.s, c.off));
  setSpeedo(0);
}

function applyCamVisuals(){
  if(!player) return;
  const cock = camMode === 'cockpit';
  (player.userData.helmetParts || []).forEach(o=>{ o.visible = !cock; });                   // you are inside the helmet
  (player.userData.cockpitHide || []).forEach(o=>{ o.visible = !cock; });
  if(player.userData.wheel3D) player.userData.wheel3D.visible = cock;
  if(player.userData.cockHalo) player.userData.cockHalo.visible = cock;
  if(player.userData.cockLegs) player.userData.cockLegs.visible = cock;                  // show the driver's legs in Driver View
  if(!player.userData.footHide){                                                                              // the solid monocoque + nose cover the legs: swap them for the open tub in driver view
    player.userData.footHide = [];
    player.children.forEach(o=>{ if(o.isMesh && o.geometry && o.geometry.type === 'BufferGeometry' && !o.geometry.attributes.uv && ((Math.abs(o.position.z + 0.05) < 0.02 && Math.abs(o.position.y - 0.34) < 0.02) || (Math.abs(o.position.z + 1.45) < 0.02 && Math.abs(o.position.y - 0.27) < 0.02))) player.userData.footHide.push(o); });
  }
  player.userData.footHide.forEach(o=>{ o.visible = !cock; });
  if(player.userData.cockTub) player.userData.cockTub.visible = cock;
}
function updateSideMirrors(now){
  if(!player || camMode !== 'cockpit' || now - sideMirrorLast < 33) return;
  const mirrors = player.userData.sideMirrors; if(!mirrors || mirrors.length < 2) return;
  sideMirrorLast = now;
  const wasVisible=player.visible; player.visible=false; scene.updateMatrixWorld(true);
  const shadowAuto=renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate=false;
  try{
    const bodyQ=player.getWorldQuaternion(new THREE.Quaternion());
    for(let i=0;i<2;i++){
      const mirror=mirrors[i], view=sideMirrorCameras[i];
      mirror.getWorldPosition(view.position);
      view.quaternion.copy(bodyQ).multiply(sideMirrorYaw[i]);
      view.updateMatrixWorld(true);
      renderer.setRenderTarget(sideMirrorTargets[i]);
      renderer.render(scene,view);
    }
  }finally{ renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate=shadowAuto; player.visible=wasVisible; }
}
function setCamMode(m, silent){
  camMode = m;
  camera.near = m === 'cockpit' ? 0.08 : 0.1; camera.updateProjectionMatrix();
  applyCamVisuals();
  if(m !== 'cockpit' && player) snapCamera();
  document.getElementById('camBtn').textContent = m === 'cockpit' ? '🏎️' : m === 'long' ? '🔭' : m === 'nose' ? '📷' : '🎥';
  if(!silent){
    const t = document.getElementById('camToast');
    t.textContent = m === 'cockpit' ? 'Driver view' : m === 'long' ? 'Long view' : m === 'nose' ? 'Front camera' : 'Mid view';
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  }
}
function toggleCam(){
  if(state === 'celebrate' || state === 'finished') return;
  camPref = camPref === 'chase' ? 'long' : camPref === 'long' ? 'cockpit' : camPref === 'cockpit' ? 'nose' : 'chase';      // Mid -> Long -> Driver -> Mid
  setCamMode(camPref);
}

function snapCamera(){
  camH = heading;
  const fx = Math.cos(heading), fz = Math.sin(heading);
  tState.delete(camera);
  camera.position.set(px - fx*9.4, 4.1, pz - fz*9.4);
  camLook.set(px + fx*5, 0.8, pz + fz*5);
  camera.lookAt(camLook);
}

function playerRank(){
  let r = 1;
  for(const c of others()) if(c.s > distance && c.state !== 'gone') r++;
  return r;
}

function aiFinishCheck(c){
  if(c.fin == null && !c.dnf && c.state !== 'wreck'){
    const over = c.s - LINE_S - LAPS*LAP_LEN;
    if(over >= 0){ c.fin = raceFrames - over/Math.max(c.v,0.01); c.parkSide = c.off >= 0 ? 1 : -1; c.parkK = Math.random()*2; }
  }
}
function aiStep(c, all){
  if(c.state === 'gone') return;
  if(c.state === 'wreck'){                                   // burning wreck for 5 s, then it is cleared away
    c.v = 0; c.wt--;
    if(c.wt % 3 === 0){ const m = c.mesh.position; emitSmoke(new THREE.Vector3(m.x, 1.0, m.z), true); if(c.wt % 9 === 0) spark(m.x, 0.8, m.z, 4); }
    if(c.wt <= 0){ c.state = 'gone'; c.dnf = true; c.mesh.visible = false; }
    return;
  }
  if(c.delay>0){ c.delay--; return; }
  if(c.fin != null){                                         // finished: slow down and park at the side of the road
    c.v = Math.max(0, c.v - 0.0035); if(c.wing && c.mesh.userData.flap) c.mesh.userData.flap.rotation.x *= 0.9;
    c.tgt = (c.parkSide || (c.off >= 0 ? 1 : -1))*(halfW - 3.6 - (c.parkK || 0));
    c.s += c.v; c.off += (c.tgt - c.off)*0.04;
    return;
  }
  let target = c.vmax;
  if(c.wing){                                                // World Cup rivals use their wings too: once per lap, from lap 2 on
    const lapNo = Math.floor((c.s - LINE_S)/LAP_LEN);
    if(lapNo > c.wLap){ c.wLap = lapNo; if(lapNo >= 1){ c.wAvail = true; c.wAt = LINE_S + lapNo*LAP_LEN + LAP_LEN*(0.08 + Math.random()*0.75); } }
    if(c.wAvail && !safety.on && c.s >= c.wAt){ c.wAvail = false; c.wAct = WING_DUR; }
    if(c.wAct > 0){ c.wAct--; target *= 1.2; }
  }
  if(safety.on) target = Math.min(target, SAFE_V);
  if(wx.rain) target = Math.min(target, 300/580);                                       // wet road: nobody goes above 300 km/h           // yellow flag: everybody 100 km/h
  if(raceFrames < 180) target = Math.min(target, 200/580);                              // rivals build speed carefully for the first three seconds
  for(const o of all){
    if(o===c || o.state === 'gone') continue;
    const ds = o.s - c.s;
    if(ds>0 && ds<15){
      const dl = o.off - c.off;
      if(Math.abs(dl)<2.8){
        c.tgt = clamp(c.off + (dl>0 ? -3.4 : 3.4), -(halfW-2.5), halfW-2.5);
        if(ds<8) target = Math.min(target, o.v*0.99);
      }
    }
  }
  if(Math.random()<0.006) c.tgt = (Math.random()*2-1)*(halfW-3.2);
  if(c.wing){ const fl = c.mesh.userData.flap; if(fl) fl.rotation.x += ((c.wAct > 0 ? 0.95 : 0) - fl.rotation.x)*0.2; }   // rear flap opens
  c.v += clamp(target - c.v, -0.01, c.acc);
  c.s += c.v;
  c.off += (c.tgt - c.off)*0.05;
}

const angDiff = (a,b)=>((a-b+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;

function placePlayer(){
  player.position.set(px, 0, pz);
  player.lookAt(px - Math.cos(heading), 0, pz - Math.sin(heading));
}

function update(){
  fc++;
  if(wallImpactHold > 0) wallImpactHold--;
  const racing = state==='racing';
  const steerFollow = 0.055 + 0.095*(1 - Math.min(1, speed/0.65));         // steering loads up slightly at speed
  steerVis += (steerInput - steerVis)*steerFollow;
  if(!racing) driftAmt = 0;
  if(mode==='room') syncRemotes();

  /* ---- full manual driving: YOU steer the heading ---- */
  if(racing && wreckT <= 0 && !dsqPlayer){
    const dk = damage/100;
    const cap = Math.min(safety.on ? SAFE_V : 9, inLane ? PIT_V : 9, wx.rain ? 300/580 : 9, (wingsActive ? vmaxP()*wingMul() : vmaxP())*(1 - 0.38*dk)) * (wallImpactHold > 0 ? 0 : (gasHeld ? throttleLevel : (wingsActive ? 1 : 0)));   // selected throttle level sets the speed ceiling
    const slip0 = angDiff(heading, moveDir), sliding = Math.abs(slip0) > 0.17 && speed > 0.15;     // sliding = drifting
    const driftBrake = braking && Math.abs(steerVis) > (driftMode ? 0.1 : 0.25) && speed > (driftMode ? 0.12 : 0.2);   // brake + steer = throw it into a drift
    const driftHold = driftMode && Math.abs(steerVis) > 0.12 && speed > 0.15;                      // drift mode: every turn is held in a slide
    if(braking) speed = Math.max(0.05, speed - setupBrake()*(tyreDef().id === 'drift' ? 0.0004 : driftMode ? 0.009 : ((sliding || driftBrake) ? 0.009 : 0.013))*brakeLevel);      // brake strength follows the selected pedal zone
    else if(!gasHeld && !wingsActive) speed = Math.max(0.03, speed - 0.0018 - 0.004*Math.pow(speed/VMAX_PLAYER, 2));                    // lift off the gas: the car coasts down
    else if(speed < cap) speed = Math.min(cap, speed + (wingsActive ? 0.004 : 0.0018*accelMul())*(1 - 0.55*dk));            // builds speed gradually
    else speed = Math.max(cap, speed - ((safety.on || inLane) ? 0.006 : 0.002));                                                     // settles back after the boost
    if(wingsActive && ++wingsFrames >= wingDur()) wingsActive = false;
    raceFrames++;
    const dNow = driftBrake;
    if(dNow && !wasDriftBrake){ heading += Math.sign(steerVis)*0.08; shakeT = Math.max(shakeT, 6); }   // flick: the tail steps out instantly
    wasDriftBrake = dNow;
    if(dk > 0.35) heading += pullSign*(dk-0.35)*0.002*Math.min(1, speed/0.3);          // a damaged car pulls to one side
    const st = steerVis*(0.55 + 0.45*Math.abs(steerVis));                                          // fine control near centre
    heading += st*0.02*hiSpeedSteer()*(1 + 0.07*lvl('handling') + tyreDef().steer + setupSteer())/(1+speed*0.72)*Math.min(1, speed/0.1)*(dNow ? (driftMode ? 1.35 : 1.15) : 1);              // weighted wheel: still turns at speed, slides instead of freezing
    const load = Math.abs(steerVis)*speed;
    const hg = 0.03*lvl('handling') + tyreDef().grip + setupGrip();
    let grip = 0.33 + hg;                                                                               // how fast the direction of travel follows the nose
    if(dNow) grip = tyreDef().id === 'drift' ? 0.09 : 0.035;                                       // drift tyres: the tail swings round and the car follows into the turn
    grip *= 1 - 0.5*clamp((speed/VMAX_PLAYER - 0.6)/0.4, 0, 1);                                   // flat out: the car slides wide
                                 // very fast hard corner: slides a little
    moveDir += slip0*grip;
    heading += angDiff(moveDir, heading)*0.022*(1 - Math.min(1, Math.abs(steerVis)*1.6));          // the car straightens itself when you stop steering
    const sl = Math.abs(angDiff(heading, moveDir));
    if(sl > 1.1) moveDir += angDiff(heading, moveDir)*0.2;
    if(sliding) speed = Math.max(0.05, speed - Math.sin(Math.min(sl, 1.2))*0.0028*(driftMode ? 0.25 : 1));                // sliding sideways costs speed
    speed *= 1 - Math.abs(steerVis)*0.0012;                                                        // tyre scrub when turning hard
    driftAmt = speed > 0.15 ? clamp((sl-0.12)/0.5, 0, 1) : 0;
    if(repairT > 0) speed = 0;                                                                     // held perfectly still by the pit crew
    px += Math.cos(moveDir)*speed;
    pz += Math.sin(moveDir)*speed;
  } else if(racing){                                          // wrecked: no control, just rolling to a halt
    raceFrames++;
    speed = Math.max(0, speed - 0.012);
    px += Math.cos(moveDir)*speed; pz += Math.sin(moveDir)*speed;
  }

  /* where am I on the circuit? */
  const pr = project(px, pz);
  const dS = pr.s - lastS;
  if(dS > LAP_LEN/2) lapOff -= 1; else if(dS < -LAP_LEN/2) lapOff += 1;
  lastS = pr.s;
  distance = pr.s + lapOff*LAP_LEN;
  playerOff = pr.off;
  const tp = trackPoint(pr.s);
  const nx = -tp.tz, nz = tp.tx;

  // walls: the right-hand wall opens at the pit entry/exit; inside the lane a pit wall separates it from the track
  const pitS = ((pr.s - PIT.s0) % LAP_LEN + LAP_LEN) % LAP_LEN, inPz = PIT.on && pitS <= PIT.len;
  const inGate = inPz && (pitS < PIT.gate || pitS > PIT.len - PIT.gate);
  if(!inPz) inLane = false;
  else if(pitS < PIT.gate && playerOff > halfW + 3.4) inLane = true;
  else if(pitS > PIT.len - PIT.gate && playerOff < halfW + 3.4) inLane = false;
  let wLo = -(halfW + 2.4), wHi = halfW + 2.4;
  if(inPz){
    if(inLane){ wHi = halfW + 12.0; if(!inGate) wLo = halfW + 3.9; }       // pit wall keeps you in the lane
    else if(inGate) wHi = halfW + 12.0;                                    // open entry / exit
  }
  let hitDir = 0;
  if(playerOff > wHi){ const push = playerOff - wHi; px -= nx*push; pz -= nz*push; playerOff = wHi; hitDir = 1; }
  else if(playerOff < wLo){ const push = wLo - playerOff; px += nx*push; pz += nz*push; playerOff = wLo; hitDir = -1; }
  if(hitDir){                                                              // hit a barrier
    const impact = clamp(Math.abs(speed)*1.4, 0, 1);
    speed = 0;                                                                          // a wall contact stops the car without hiding it
    wheelImpact = Math.max(wheelImpact, impact*0.52); wheelImpactDir = hitDir; wallImpactHold = Math.max(wallImpactHold, 60);
    heading += angDiff(Math.atan2(tp.tz, tp.tx), heading)*(0.1 + 0.14*impact);           // glance off the wall
    moveDir += angDiff(Math.atan2(tp.tz, tp.tx), moveDir)*(0.16 + 0.12*impact);
    if(impact > 0.15 && fc%3 === 0) spark(px + nx*hitDir*1.0, 0.35, pz + nz*hitDir*1.0, 10);     // scraping sparks
    if(!(wallSnd > 0) && impact > 0.1){ thud(0.4 + impact*0.75); wallSnd = 24; shakeT = 8 + impact*18; addDamage(1.4 + impact*11); mContacts++; debris(px, 0.45, pz, 12 + ((impact*28)|0), Math.cos(heading)*speed*40, Math.sin(heading)*speed*40, player.userData.paintColor); spark(px, 0.5, pz, 20 + ((impact*24)|0)); dent = 0.6 + impact*0.5; }
  } else if(Math.abs(playerOff) > halfW + 0.3 && !inLane){                 // kerb / run-off area is slow
    if(speed > 0.12) speed = Math.max(0.12, speed - 0.003);
  }
  if(inLane && !wasLane) showToast('🅿 Pit lane · 80 km/h limit');
  wasLane = inLane;
  // pit stop: stop in YOUR team's bay (hold BRAKE) and the crew repairs the car in 4 seconds
  const inBay = inLane && Math.abs(pitS - (PIT.bayS[PLAYER_TEAM] - PIT.s0)) < 8 && playerOff > halfW + 8.4;
  if(racing && wreckT <= 0 && !dsqPlayer){
    if(inBay && Math.abs(speed) < 0.075 && damage > 0.5){                 // (braking never goes below 0.05, so allow a little more)
      if(repairT === 0){ repairStart = damage; showToast('🔧 Pit crew working…'); }
      repairT++; speed = 0; damage = Math.max(0, repairStart*(1 - repairT/240));
      if(repairT >= 240){ damage = 0; repairT = 0; lastHealth = -1; showToast('✅ Car repaired. Go!'); thud(0.5); }
    } else if(repairT > 0 && (!inBay || speed > 0.12)) repairT = 0;
  }
  updatePitCrew();

  if(racing){
    if(mode==='single'){
      const me = {s:dsqPlayer ? -1e9 : distance, off:playerOff, v:speed};
      const all = cars.concat([me]);
      for(const c of cars) aiStep(c, all);
      for(const c of cars) aiFinishCheck(c);
    }
    for(const c of others()){
      if(c.state === 'gone' || dsqPlayer) continue;
      const ds = c.s - distance, dl = c.off - playerOff;
      if(Math.abs(ds)<6.4 && Math.abs(dl)<2.6){                   // about the real size of a car (length x width), so cars cannot overlap
        if(ds>0){ speed = Math.min(speed, c.v*0.97); const ov = 6.4 - ds; px -= Math.cos(heading)*ov*0.35; pz -= Math.sin(heading)*ov*0.35; }   // stuck behind: you are pushed back, never through it
        const sg = dl>0 ? -1 : 1;                      // bump sideways
        px += nx*sg*0.16; pz += nz*sg*0.16;
        if(!(c.hitT > 0)){                             // the moment of contact: BOTH cars react
          const m = c.mesh.position;
          spark((px + m.x)/2, 0.45, (pz + m.z)/2, 36); thud(0.65 + Math.min(0.7, Math.abs(speed)*1.1)); mContacts++; addDamage(1.5); debris((px + m.x)/2, 0.5, (pz + m.z)/2, 16, (Math.random()-0.5)*6, (Math.random()-0.5)*6, player.userData.paintColor); dent = 0.85;
          pFx.hitT = 32; pFx.hitDir = -sg; wheelImpact = Math.max(wheelImpact, 0.22); wheelImpactDir = -sg; shakeT = 18; speed *= 0.9; heading += -sg*0.055; moveDir += -sg*0.03; addDamage(4 + Math.abs(speed)*14);
          c.hitT = 26; c.hitDir = sg;
          if(mode==='single' && c.state !== 'wreck'){
            c.v *= 0.94; c.off = clamp(c.off - sg*0.45, -(halfW-2), halfW-2); c.tgt = c.off;
            if(damageOn){
              c.vmax = Math.max(0.3, c.vmax*0.97); c.acc *= 0.95;
              c.dmg = (c.dmg || 0) + 4 + Math.abs(speed)*14;                  // rivals wear out too; at 100% they blow up
              if(c.dmg >= 100) blastCar(c);
            }
          }
        }
      }
    }
  }

  const fx = Math.cos(heading), fz = Math.sin(heading);
  placePlayer();
  if(braking && speed > 0.5 && fc % 3 === 0){ for(const sd of [-0.9, 0.9]) emitSmoke(new THREE.Vector3(px + fx*1.6 - fz*sd, 0.25, pz + fz*1.6 + fx*sd), true); }       // hard braking: the front tyres smoke
  if(wx.rain && speed > 0.3 && fc % 3 === 0){ for(const sd of [-0.7, 0.7]) emitSmoke(new THREE.Vector3(px - fx*2.4 - fz*sd, 0.35, pz - fz*2.4 + fx*sd), false); }       // rain: thicker spray thrown up behind the rear tyres
  const info = {x:px, z:pz, tg:{x:fx, z:fz}};
  for(const c of cars){
    placeAt(c.mesh, c.s, c.off);
    applyHit(c.mesh, c);
    c.mesh.visible = c.state !== 'gone';     // finished rivals stay (parked at the roadside); only a cleared wreck disappears
    if(c.state === 'wreck') wreckLean(c.mesh, 480 - c.wt);
    c.mesh.userData.spins.forEach(w=>{ w.rotation.x -= c.v*1.6; });
    const stA = clamp(((c.tgt||0) - c.off)*0.25, -0.6, 0.6);
    c.dv = (c.dv || 0)*0.9 + ((c.pv != null && c.v < c.pv - 0.0006) ? 0.1 : 0); c.pv = c.v;      // is it slowing down?
    const brk = c.dv > 0.3; c.heat = clamp((c.heat || 0) + (brk ? 0.03 : -0.008), 0, 1);
    c.mesh.userData.fronts.forEach(f=>{ f.rotation.y = -stA*0.5; });
    c.mesh.userData.brake.color.setHex(brk ? 0xff2020 : 0x550000);
    animateCarFx(c.mesh, {t:fc, speed:c.v, steer:stA, dive:brk ? 0.8 : 0, roll:stA*c.v*2, kerb:false, heat:c.heat});
    if(wx.rain && c.v > 0.3 && c.state !== 'gone' && c.state !== 'wreck' && c.fin == null && fc%4===0){ const tp=trackPoint(c.s), m=c.mesh.position; for(const sd of [-0.65,0.65]) emitSmoke(new THREE.Vector3(m.x-tp.tx*2.2-tp.tz*sd,0.32,m.z-tp.tz*2.2+tp.tx*sd),false); }
  }

  const lean = steerVis*Math.min(1, speed/0.3);
  player.rotateZ(lean*0.2 + angDiff(heading, moveDir)*0.1);     // body rolls outward (more when drifting)
  const gainNow = speed - prevSpeed; prevSpeed = speed;
  pitchV += (((braking && speed > 0.1) ? -0.06 : (gainNow > 0.0004 ? 0.022 : 0)) - pitchV)*0.15;
  player.rotateX(pitchV);                             // nose dives under braking, squats when accelerating
  const onKerb = Math.abs(playerOff) > halfW;
  player.position.y = (state === 'countdown' ? (Math.random()-0.5)*0.012 : 0) + Math.sin(fc*0.9)*0.004*Math.min(1, speed/0.4) + (onKerb ? (Math.random()-0.5)*0.06*Math.min(1, speed/0.3) : 0);
  if(onKerb) player.rotateZ((Math.random()-0.5)*0.04);       // rattling over the kerbs
  applyHit(player, pFx);
  player.userData.fronts.forEach(f=>{ f.rotation.y = -steerVis*0.78; });
  player.userData.spins.forEach(w=>{ w.rotation.x -= speed*1.6 + (racing && raceFrames < 110 ? 0.5 : 0); });     // wheelspin off the line
  brakeHeat = clamp(brakeHeat + ((braking && speed > 0.1) ? 0.035 : -0.008), 0, 1);
  animateCarFx(player, {t:fc, speed, steer:steerVis, dive:clamp(-pitchV*16, -0.4, 1), roll:lean, kerb:onKerb, heat:brakeHeat});
  const fl = player.userData.flap; fl.rotation.x += ((wingsActive ? 0.95 : 0) - fl.rotation.x)*0.2;   // rear wing flap swings open
  player.userData.drs.color.setHex(wingsActive ? 0x39ff5a : 0x1b3a1f);
  if(gear > lastGearF && lastGearF > 0 && racing){ flameT = 7; pitchV -= 0.014; }                  // upshift blip: flame + the nose dips
  lastGearF = gear;
  if(braking && racing && speed > 0.15 && Math.random() < 0.10) flameT = 5;                      // lift-off pop
  if(wingsActive && wingsFrames === 1) flameT = 20;                                              // wings: big flame
  const fm = player.userData.flame; fm.visible = flameT > 0;
  if(flameT > 0){ flameT--; fm.scale.set(1, 0.6 + Math.random()*1.0, 1); }
  const dkv = damage/100;
  if(dkv > 0.3 && racing && fc%3 === 0){                                                          // damaged engine: black smoke, then fire
    emitSmoke(player.localToWorld(new THREE.Vector3(0,0.75,1.1)), true);
    if(dkv > 0.6) emitSmoke(player.localToWorld(new THREE.Vector3(0.2,0.7,0.9)), true);
  }
  if(dkv > 0.9 && racing){ flameT = Math.max(flameT, 3); if(fc%4 === 0) spark(px, 0.7, pz, 3); }
  const fw = player.userData.fwBits;                                                              // front wing breaks up piece by piece
  fw.epR.visible = dkv < 0.45; fw.x.forEach(o=>{ o.visible = dkv < 0.6; });
  fw.epL.visible = dkv < 0.75; fw.flap.visible = dkv < 0.75; fw.main.visible = dkv < 0.9;
  fw.sticker.visible = dkv < 0.9 && camMode !== 'cockpit';
  fw.main.rotation.z = dkv > 0.45 ? 0.1 : 0;
  if(wreckT > 0){                                                      // burning wreck until the crew clears it
    wreckT--;
    wreckLean(player, 480 - wreckT);
    if(wreckT % 2 === 0) emitSmoke(player.localToWorld(new THREE.Vector3((Math.random()-0.5)*0.6,0.9,0.2)), true);
    if(wreckT % 6 === 0) spark(px, 0.9, pz, 8);
    flameT = Math.max(flameT, 2);
    if(wreckT === 0){ dsqT = 120; }                                       // leave the burned car visible after the crash
  }
  if(dsqT > 0){ dsqT--; if(dsqT === 0) dsqEnd(); }
  const health = Math.round(100 - damage);
  if(health !== lastHealth){
    lastHealth = health;
    const col = health > 60 ? '#5dff7a' : (health > 30 ? '#ffb020' : '#ff4040');
    dmgStat.textContent = 'CAR ' + health + '%'; dmgStat.style.color = col; dmgFill.style.width = health + '%'; dmgFill.style.background = col;
  }
  updateWingBtn();
  player.updateMatrixWorld(true);
  if(braking && racing && speed > 0.1 && fc%2===0){   // smoke only when braking
    [[-0.62,0.75],[0.62,0.75],[-0.62,-0.95],[0.62,-0.95]].forEach(w=>{
      emitSmoke(player.localToWorld(new THREE.Vector3(w[0],0.15,w[1])));
    });
  }
  if(racing && raceFrames < 110 && speed < 0.3 && fc%2 === 0){                                  // burnout smoke off the line
    [[-0.65,0.75],[0.65,0.75]].forEach(w=>{ emitSmoke(player.localToWorld(new THREE.Vector3(w[0],0.1,w[1]))); });
  }
  if(driftAmt > 0.15 && racing && fc%2 === 0){                    // drifting: rear tyres smoke and leave black skid marks
    [[-0.65,0.75],[0.65,0.75]].forEach(w=>{
      const wp = player.localToWorld(new THREE.Vector3(w[0],0.1,w[1]));
      emitSmoke(wp); skid(wp.x, wp.z, moveDir);
    });
  }
  player.userData.brake.color.setHex(braking ? 0xff2020 : 0x550000);
  updateSmoke();
  updateSparks();
  if(fwPts.visible) updateFireworks();
  animateBlast();
  updateSafety();

  const prog = distance - LINE_S;
  const kLap = Math.floor(prog/LAP_LEN);
  if(racing && kLap > lastLapIdx && kLap >= 0){        // crossed the start/finish line
    lapMarks.push(raceFrames - (prog - kLap*LAP_LEN)/Math.max(speed,0.01));
    lastLapIdx = kLap;
    if(kLap >= 1) wingsAvail = true;          // new lap: wings can be used again
  }
  const lap = clamp(kLap+1, 1, LAPS);
  const curRank = playerRank();
  scoreLabel.textContent = 'LAP ' + lap + '/' + LAPS;
  posBadge.textContent = 'POS ' + curRank + '/' + RACE_N;
  if(fc % 3 === 0) updateRivalSound();
  if(fc % 12 === 0) updateTower();
  if(mission) trackMission(racing, curRank);
  if(mode==='room' && curRoom && fc%2===0) pushPresence();
  setSpeedo(kmh(speed));

  const GEARS = 8, ratio = clamp(speed/vmaxP(), 0, 1);
  const g = Math.min(GEARS, Math.floor(ratio*GEARS)+1);
  rpm = clamp((ratio - (g-1)/GEARS) / (1/GEARS), 0, 1);
  gear = (racing || speed > 0.02) ? g : 0;
  gearVal.textContent = 'GEAR ' + (gear || 'N');
  rpmFill.style.width = (rpm*100) + '%';
  rpmFill.style.background = rpm > 0.85 ? '#ff4040' : '#5dff7a';
  wsGear.textContent = gear || 'N';                                       // F1 wheel: gear screen + shift lights
  wsKmh.textContent = Math.round(kmh(speed)) + ' km/h';
  const nLed = gear ? Math.round(rpm*12) : 0;
  if(nLed !== lastLed){
    lastLed = nLed;
    wsLeds.forEach((c,i)=>c.setAttribute('fill', i < nLed ? (i < 4 ? '#2ee65a' : (i < 8 ? '#ff3b30' : '#2f7bff')) : '#25262b'));
  }

  // rigid chase camera: fixed distance behind the car at ANY speed,
  // only the viewing direction is smoothed (no positional lag that pulls it away)
  const camDist = camMode === 'long' ? 16.5 : 10.8, camHeight = camMode === 'long' ? 8.2 : 5.0;
  const slipV = angDiff(heading, moveDir);
  camH += angDiff(moveDir + slipV*0.4, camH)*0.15;          // the camera follows where you are going, so a drift shows the car sideways
  const cfx = Math.cos(camH), cfz = Math.sin(camH);
  const shk = (shakeT > 0 ? shakeT/14*0.22 : 0) + Math.max(0, speed-0.42)*0.05 + (wingsActive ? 0.02 : 0) + (Math.abs(playerOff) > halfW ? 0.03*Math.min(1, speed/0.3) : 0);
  if(camMode !== 'cockpit' && camMode !== 'nose'){
    // rigid chase camera: fixed distance behind the car at ANY speed, only the viewing direction is smoothed
    camera.position.set(px - cfx*camDist, camHeight, pz - cfz*camDist);
    if(shk > 0){ camera.position.x += (Math.random()-0.5)*shk; camera.position.y += (Math.random()-0.5)*shk; camera.position.z += (Math.random()-0.5)*shk; }
    camLook.set(px + cfx*5, 0.8, pz + cfz*5);
    camera.lookAt(camLook);
    camera.rotateZ(-lean*0.05 - slipV*0.10);
  } else {
    // cockpit: the driver's eyes, fixed to the car so it pitches, rolls and bounces exactly like the car
    camEye.set(0, camMode === 'nose' ? 0.40 : 0.80, camMode === 'nose' ? -2.3 : 0.08); player.localToWorld(camEye);
    camera.position.copy(camEye);
    player.getWorldQuaternion(camQ); camera.quaternion.copy(camQ);
    if(camMode === 'cockpit') camera.rotateX(-0.22);                                  // include the road ahead and driver's legs around the wheel
    if(shk > 0){ const k = shk*0.35; camera.position.x += (Math.random()-0.5)*k; camera.position.y += (Math.random()-0.5)*k; camera.position.z += (Math.random()-0.5)*k; }
    camLook.set(px + cfx*5, 0.8, pz + cfz*5);        // keeps the chase target current for the finish celebration
    const w3 = player.userData.wheel3D, u = w3.userData;   // the steering wheel in front of you turns with your steering
    const wheelJolt = wheelImpact > 0.004 ? Math.sin(fc*0.55)*wheelImpact*wheelImpactDir : 0;
    u.spin.rotation.z = -steerVis*1.35 + wheelJolt; armsUpdate(w3); legsUpdate(player.userData.cockLegs);
    u.leds.forEach((m,i)=>m.color.setHex(i < nLed ? (i < 4 ? 0x2ee65a : (i < 8 ? 0xff3b30 : 0x2f7bff)) : 0x25262b));
    if(fc%3 === 0){
      const c = u.ctx, kv = Math.round(kmh(speed)); c.fillStyle = '#04110a'; c.fillRect(0,0,256,128); c.textAlign = 'center';
      c.fillStyle = '#8fffb2'; c.font = 'bold 15px sans-serif'; c.fillText('SPEED', 70, 17);
      c.fillStyle = '#ffffff'; c.font = 'bold 46px monospace'; c.fillText(String(kv), 70, 70);                                                  // copy of top live speed
      c.fillStyle = '#8fffb2'; c.font = 'bold 16px monospace'; c.fillText('KM/H', 70, 94);
      c.strokeStyle = '#1c3a26'; c.lineWidth = 2; c.beginPath(); c.moveTo(137,12); c.lineTo(137,101); c.stroke();
      c.fillStyle = '#5dff7a'; c.font = 'bold 56px monospace'; c.fillText(String(gear || 'N'), 196, 74);                                       // copy of top gear
      c.fillStyle = '#8fffb2'; c.font = 'bold 15px sans-serif'; c.fillText('GEAR', 196, 96);
      c.fillStyle = '#16251c'; c.fillRect(14,110,228,8); c.fillStyle = '#42f58a'; c.fillRect(14,110,228*clamp(kv/350,0,1),8);                 // speed meter bar
      u.tex.needsUpdate = true;
    }
  }
  if(wheelImpact > 0.004) wheelImpact *= 0.93; else wheelImpact = 0;
  if(shakeT > 0) shakeT--;
  if(wallSnd > 0) wallSnd--;
  wingFov += ((wingsActive ? 9 : 0) - wingFov)*0.1;
  const baseFov = camMode === 'nose' ? (camera.aspect < 1 ? 90 : 78) : camMode === 'cockpit' ? (camera.aspect < 1 ? 98 : 84) : (camera.aspect < 1 ? 78 : 65);   // wider inside the cockpit
  camera.fov = baseFov + Math.min(3, speed*5) + wingFov;   // wings boost adds a speed kick
  camera.updateProjectionMatrix();
  speedFx.style.opacity = String(clamp((speed-0.38)/0.3, 0, 1)*0.75 + (wingsActive ? 0.2 : 0));   // speed lines at the screen edges
  speedFx.style.transform = 'rotate(' + ((fc%4)*0.5) + 'deg) scale(1.15)';
  sun.position.set(info.x+12, 22, info.z+12);
  sun.target.position.set(info.x, 0, info.z);
  setEngine();
  if(fc % (quality === 'low' ? 4 : 2) === 0) animateFans(performance.now()/1000, speed > 0.4 || driftAmt > 0.35);
  animateSky();

  drawMap();
  if(racing && prog >= LAPS*LAP_LEN) finishRace();
}

const smoke = [];
const smokeGeo = new THREE.SphereGeometry(0.25,6,5);
for(let i=0;i<90;i++){
  const m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({color:0xdddddd,transparent:true,opacity:0,depthWrite:false}));
  m.visible = false; m.userData.life = 0; scene.add(m); smoke.push(m);
}
let smokeIdx = 0;
function emitSmoke(pos, dark){
  const m = smoke[smokeIdx++ % smoke.length];
  m.position.copy(pos); m.userData.life = 1; m.visible = true;
  m.material.color.setHex(dark ? 0x2a2a2a : 0xdddddd);          // damaged engine = black smoke
}
function updateSmoke(){
  for(const m of smoke){
    if(m.userData.life > 0){
      m.userData.life -= 0.04;
      m.scale.setScalar(1 + (1-m.userData.life)*2.5);
      m.material.opacity = Math.max(0, m.userData.life*0.45);
      m.position.y += 0.012;
      if(m.userData.life <= 0) m.visible = false;
    }
  }
}

/* ---- engine sound: V6-hybrid style. Layered harmonics, saw-tooth rev sweep per gear, shift flutter,
        lift-off pops, turbo whine and wind that all grow with speed ---- */
let audioCtx = null, eng = null, soundOn = true, lastGearSnd = 0;
function ensureAudio(){
  try{
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state === 'suspended') audioCtx.resume();
  }catch(e){}
  return audioCtx;
}
function startEngine(){
  const ctx = ensureAudio();
  if(!ctx || eng) return;
  const master = ctx.createGain(); master.gain.value = soundOn ? 1 : 0; master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.connect(master);          // keeps loud revs clean on phone speakers
  const layers = [['sawtooth',1,0.50],['sawtooth',2.0,0.32],['sawtooth',3.01,0.20],['square',0.5,0.30],['triangle',4.02,0.10]];
  const mix = ctx.createGain();
  const oscs = layers.map(([type,mult,amp])=>{
    const o = ctx.createOscillator(); o.type = type;
    const g = ctx.createGain(); g.gain.value = amp; o.connect(g); g.connect(mix);
    return {o, mult};
  });
  const lfo = ctx.createOscillator(); lfo.frequency.value = 31;                // firing irregularity -> rough, alive tone
  const lfoG = ctx.createGain(); lfoG.gain.value = 14;
  lfo.connect(lfoG); oscs.forEach(x=>lfoG.connect(x.o.detune));
  const f1 = ctx.createBiquadFilter(); f1.type = 'peaking'; f1.frequency.value = 900;  f1.gain.value = 7; f1.Q.value = 1.1;
  const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 2100; f2.gain.value = 5; f2.Q.value = 1.4;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
  const sh = ctx.createWaveShaper(), curve = new Float32Array(256);
  for(let i=0;i<256;i++) curve[i] = Math.tanh(2.2*(i/128-1));
  sh.curve = curve;
  const eg = ctx.createGain(); eg.gain.value = 0;
  mix.connect(f1); f1.connect(f2); f2.connect(lp); lp.connect(sh); sh.connect(eg); eg.connect(comp);
  const wo = ctx.createOscillator(); wo.type = 'sine';                          // turbo / MGU whine
  const wg = ctx.createGain(); wg.gain.value = 0; wo.connect(wg); wg.connect(comp);
  const nb = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate), nd = nb.getChannelData(0);
  for(let i=0;i<nd.length;i++) nd[i] = Math.random()*2-1;
  const mkNoise = (freq, q)=>{
    const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random()*1.5;
    const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = freq; b.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(comp); s.start();
    return {s, b, g};
  };
  const wind = mkNoise(800, 0.6), pop = mkNoise(700, 0.9), skidN = mkNoise(2200, 5), crowd = mkNoise(520, 0.55);
  const sq = ctx.createOscillator(); sq.type = 'sawtooth'; sq.frequency.value = 1500;                 // brake squeal
  const sqf = ctx.createBiquadFilter(); sqf.type = 'bandpass'; sqf.frequency.value = 2200; sqf.Q.value = 4;
  const sqg = ctx.createGain(); sqg.gain.value = 0; sq.connect(sqf); sqf.connect(sqg); sqg.connect(comp); sq.start();
  oscs.forEach(x=>x.o.start()); lfo.start(); wo.start();
  eng = {oscs, lfo, wo, wg, lp, eg, wind, pop, skidN, crowd, sq, sqf, sqg, master, cut:0};
}
function setEngine(){
  if(!eng || !audioCtx) return;
  const t = audioCtx.currentTime;
  const sp = clamp(speed/(vmaxP()*wingMul()), 0, 1);
  const lift = braking && speed > 0.15;
  let eRpm = gear ? 4500 + sp*3000 + (0.4 + 0.6*rpm)*6500 + (wingsActive ? 600 : 0) : 4300;   // engine rpm: climbs per gear, drops at each shift
  if(state === 'countdown') eRpm = 4300 + 3500*(0.5 + 0.5*Math.sin(fc*0.12));                 // revving on the grid
  const f = eRpm/60*3;                                                                         // V6 firing frequency (Hz)
  if(gear !== lastGearSnd){ if(gear > lastGearSnd && lastGearSnd > 0) eng.cut = 7; lastGearSnd = gear; }
  if(damage > 55 && Math.random() < 0.12) eng.cut = Math.max(eng.cut, 2);                      // a damaged engine stutters
  const cutK = eng.cut > 0 ? (eng.cut--, 0.35) : 1;                                            // brief power cut between gears
  eng.oscs.forEach(x=>x.o.frequency.setTargetAtTime(f*x.mult*(1 - damage*0.0008), t, 0.03));
  eng.lp.frequency.setTargetAtTime(1500 + sp*3200 + rpm*900, t, 0.04);
  eng.eg.gain.setTargetAtTime((0.07 + sp*0.10)*(lift ? 0.5 : 1)*cutK, t, 0.025);
  eng.wo.frequency.setTargetAtTime(1500 + sp*3200 + rpm*500, t, 0.08);
  eng.wg.gain.setTargetAtTime(sp*0.010*(lift ? 0.3 : 1), t, 0.1);
  eng.wind.b.frequency.setTargetAtTime(500 + sp*1700, t, 0.1);
  const brk = (braking && speed > 0.08) ? clamp(speed/0.45, 0.25, 1) : 0;                       // braking: louder the faster you are going
  eng.skidN.g.gain.setTargetAtTime(driftAmt*0.13 + brk*0.10, t, 0.04);                          // tyre scrub / screech (drifting and braking)
  eng.skidN.b.frequency.setTargetAtTime(1800 + driftAmt*1600 + brk*700, t, 0.08);
  eng.sqg.gain.setTargetAtTime(brk*0.055, t, 0.04);                                              // high squeal of the brakes
  eng.sq.frequency.setTargetAtTime(1300 + speed*1500 + Math.sin(fc*0.7)*60, t, 0.05);
  eng.wind.g.gain.setTargetAtTime(sp*sp*0.11 + (braking && speed > 0.12 ? 0.05 : 0), t, 0.08);
  const cheer = state === 'celebrate' ? 0.07 : (state === 'racing' ? 0.012 + sp*0.045 + driftAmt*0.02 : 0.008);
  eng.crowd.b.frequency.setTargetAtTime(420 + sp*380, t, 0.2);
  eng.crowd.g.gain.setTargetAtTime(cheer, t, 0.15);
  if(lift && Math.random() < 0.10){                                                            // crackle / pop on lift-off
    eng.pop.g.gain.cancelScheduledValues(t);
    eng.pop.g.gain.setValueAtTime(0.18, t);
    eng.pop.g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    eng.pop.b.frequency.setValueAtTime(400 + Math.random()*900, t);
  }
}
function stopEngine(){
  if(!eng) return;
  try{ eng.oscs.forEach(x=>x.o.stop()); eng.lfo.stop(); eng.wo.stop(); eng.wind.s.stop(); eng.pop.s.stop(); eng.skidN.s.stop(); eng.crowd.s.stop(); eng.sq.stop(); }catch(e){}
  eng = null; lastGearSnd = 0;
}

/* ---- impact sparks, thud sound and the wobble of a car that has been hit ---- */
const SP_N = 240;
const spGeo = new THREE.BufferGeometry();
const spPos = new Float32Array(SP_N*3), spCol = new Float32Array(SP_N*3), spVel = new Float32Array(SP_N*3), spBase = new Float32Array(SP_N*3), spLife = new Float32Array(SP_N);
spGeo.setAttribute('position', new THREE.BufferAttribute(spPos,3)); spGeo.setAttribute('color', new THREE.BufferAttribute(spCol,3));
const spPts = new THREE.Points(spGeo, new THREE.PointsMaterial({size:0.2, vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false}));
spPts.frustumCulled = false; scene.add(spPts);
let spIdx = 0;
function spark(x,y,z,n){
  for(let k=0;k<n;k++){
    const i = spIdx++ % SP_N, a = Math.random()*6.283, sp = 0.05 + Math.random()*0.16;
    spPos[i*3] = x; spPos[i*3+1] = y; spPos[i*3+2] = z;
    spVel[i*3] = Math.cos(a)*sp; spVel[i*3+1] = 0.04 + Math.random()*0.14; spVel[i*3+2] = Math.sin(a)*sp;
    spBase[i*3] = 1; spBase[i*3+1] = 0.6 + Math.random()*0.35; spBase[i*3+2] = 0.15;
    spLife[i] = 1;
  }
}
function updateSparks(){
  for(let i=0;i<SP_N;i++){
    if(spLife[i] <= 0){ spCol[i*3] = spCol[i*3+1] = spCol[i*3+2] = 0; continue; }
    spVel[i*3+1] -= 0.012;
    spPos[i*3] += spVel[i*3]; spPos[i*3+1] = Math.max(0.02, spPos[i*3+1] + spVel[i*3+1]); spPos[i*3+2] += spVel[i*3+2];
    spLife[i] -= 0.045;
    const f = Math.max(0, spLife[i]);
    spCol[i*3] = spBase[i*3]*f; spCol[i*3+1] = spBase[i*3+1]*f; spCol[i*3+2] = spBase[i*3+2]*f;
  }
  spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
}
function thud(vol){
  if(!soundOn) return;
  const ctx = ensureAudio(); if(!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(96, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.22);
  g.gain.setValueAtTime(0.42*vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.3);
  const clang = ctx.createOscillator(), cg = ctx.createGain();
  clang.type = 'triangle'; clang.frequency.setValueAtTime(420 + Math.random()*180, t); clang.frequency.exponentialRampToValueAtTime(90, t + 0.12);
  cg.gain.setValueAtTime(0.16*vol, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  clang.connect(cg); cg.connect(ctx.destination); clang.start(t); clang.stop(t + 0.16);
  const len = Math.floor(ctx.sampleRate*0.18), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for(let i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1 - i/len, 1.6);
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g2 = ctx.createGain();
  src.buffer = b; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7; g2.gain.value = 0.32*vol;
  src.connect(f); f.connect(g2); g2.connect(ctx.destination); src.start(t);
}
/* ---- explosions, the emergency car and the safety-car speed limit ---- */
const SAFE_V = 100/580;                                      // 100 km/h in game units
const safety = {on:false, phase:'', t:0, wreckS:0, amb:null, ambS:0, ambOff:0, leaveT:0, flashT:0};
const blastMesh = new THREE.Mesh(new THREE.SphereGeometry(1,16,12), new THREE.MeshBasicMaterial({color:0xfff1c4, transparent:true, opacity:0, depthWrite:false, fog:false}));
blastMesh.visible = false; scene.add(blastMesh);
const blastFire = new THREE.Mesh(new THREE.SphereGeometry(1,14,10), new THREE.MeshBasicMaterial({color:0xff6a1a, transparent:true, opacity:0, depthWrite:false, fog:false}));
blastFire.visible = false; scene.add(blastFire);
const blastSmoke = new THREE.Mesh(new THREE.SphereGeometry(1,12,8), new THREE.MeshBasicMaterial({color:0x2a2a2e, transparent:true, opacity:0, depthWrite:false, fog:false}));
blastSmoke.visible = false; scene.add(blastSmoke);
const blastRing = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.62, 32), new THREE.MeshBasicMaterial({color:0xffe2a0, transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, fog:false}));
blastRing.rotation.x = -Math.PI/2; blastRing.visible = false; scene.add(blastRing);
function wreckLean(mesh, age){                               // rolls onto its side, bounces once, then settles in the fire
  if(!mesh.userData.wreckSign) mesh.userData.wreckSign = Math.random() < 0.5 ? -1 : 1;
  const settle = 1 - Math.exp(-Math.max(0, age)/16);
  const bounce = Math.sin(age*0.5)*Math.exp(-age/34)*0.4;
  mesh.rotateZ((1.28*settle + bounce)*mesh.userData.wreckSign);
  mesh.rotateX(bounce*0.28);
  mesh.position.y += Math.max(0, Math.sin(Math.min(age, 22)*0.48)*0.62*Math.exp(-age/26));
}
function fireball(x, z){                                     // flash, fireball, smoke column, shock ring and debris
  for(let k=0;k<260;k++){
    const i = fwIdx++ % FW_N, a = Math.random()*6.283, b = Math.acos(2*Math.random()-1), sp = 0.08 + Math.random()*0.62;
    fwPos[i*3] = x; fwPos[i*3+1] = 0.7 + Math.random()*0.4; fwPos[i*3+2] = z;
    fwVel[i*3] = Math.sin(b)*Math.cos(a)*sp; fwVel[i*3+1] = Math.abs(Math.cos(b))*sp*1.35 + 0.06; fwVel[i*3+2] = Math.sin(b)*Math.sin(a)*sp;
    const r = Math.random();
    if(r < 0.18){ fwBase[i*3] = 1; fwBase[i*3+1] = 0.95; fwBase[i*3+2] = 0.75; }
    else if(r < 0.62){ fwBase[i*3] = 1; fwBase[i*3+1] = 0.38; fwBase[i*3+2] = 0.05; }
    else { fwBase[i*3] = 0.25; fwBase[i*3+1] = 0.22; fwBase[i*3+2] = 0.2; }
    fwLife[i] = 0.7 + Math.random()*0.7;
  }
  fwPts.visible = true;
  blastMesh.position.set(x, 1.15, z); blastFire.position.set(x, 1.05, z); blastSmoke.position.set(x, 1.4, z); blastRing.position.set(x, 0.08, z);
  blastMesh.visible = blastFire.visible = blastSmoke.visible = blastRing.visible = true;
  blastT = 42;
  for(let s=0;s<8;s++) emitSmoke(new THREE.Vector3(x + (Math.random()-0.5)*1.4, 0.8, z + (Math.random()-0.5)*1.4), true);
  debris(x, 0.8, z, 28, 0, 0, 0x1a1a1a); spark(x, 1.0, z, 40);
  boom(); thud(1.2);
}
function animateBlast(){
  if(blastT > 0){
    blastT--; const k = 1 - blastT/42;
    blastMesh.scale.setScalar(0.6 + k*3.2); blastMesh.material.opacity = 0.85*Math.pow(1-k, 1.4);
    blastFire.scale.setScalar(1 + k*7.5); blastFire.material.opacity = 0.72*(1-k);
    blastSmoke.position.y += 0.06; blastSmoke.scale.setScalar(1.2 + k*9); blastSmoke.material.opacity = 0.38*(1 - Math.max(0, k-0.25));
    blastRing.scale.set(1 + k*16, 1 + k*16, 1); blastRing.material.opacity = 0.55*(1-k);
    if(blastT === 0){ blastMesh.visible = blastFire.visible = blastSmoke.visible = blastRing.visible = false; }
  }
}
function makeAmbulance(){
  const g = new THREE.Group();
  const white = new THREE.MeshPhongMaterial({color:0xf4f4f4, shininess:60}), red = new THREE.MeshLambertMaterial({color:0xd32f2f});
  const dark = new THREE.MeshPhongMaterial({color:0x18222c, shininess:120, specular:0xaaccff}), tyre = new THREE.MeshLambertMaterial({color:0x111111});
  const b = (w,h,d,m,x,y,z)=>{ const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); o.position.set(x,y,z); g.add(o); return o; };
  b(1.7,1.25,3.4,white, 0,0.98,0.3);                         // box body
  b(1.6,0.95,1.3,white, 0,0.82,-1.85);                       // cab (front is -Z, like the race cars)
  b(1.5,0.5,0.05,dark, 0,1.05,-2.5);                         // windscreen
  b(1.72,0.16,3.0,red, 0,0.85,0.3);                          // red stripe
  b(0.55,0.14,0.04,red, 0,1.25,2.02); b(0.14,0.55,0.04,red, 0,1.25,2.02);   // cross on the back
  const lr = new THREE.MeshBasicMaterial({color:0xff2020}), lb = new THREE.MeshBasicMaterial({color:0x2a6bff});
  const l1 = b(0.45,0.16,0.32,lr, -0.4,1.68,-1.7), l2 = b(0.45,0.16,0.32,lb, 0.4,1.68,-1.7);      // flashing light bar
  g.userData.lights = [l1, l2]; g.userData.spins = [];
  [[-1,-1.5],[1,-1.5],[-1,1.4],[1,1.4]].forEach(([sd,z])=>{
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.4,0.3,16), tyre);
    w.rotation.z = Math.PI/2; w.position.set(sd*0.86, 0.4, z); g.add(w); g.userData.spins.push(w);
  });
  g.scale.setScalar(CAR_SCALE);
  return g;
}
function showFlag(txt, cls, ms){
  const el = document.getElementById('flagBanner');
  el.textContent = txt; el.className = 'show ' + cls;
  clearTimeout(showFlag.t); if(ms) showFlag.t = setTimeout(()=>{ el.className = ''; }, ms);
}
function startSafety(sWreck){                                // a car blew up: yellow flag, everyone 100 km/h, emergency car rushes in
  safety.on = true; safety.t = 0; safety.wreckS = sWreck; wingsActive = false;
  if(safety.amb){ scene.remove(safety.amb); safety.amb = null; }
  safety.amb = makeAmbulance(); scene.add(safety.amb);
  safety.ambS = sWreck - 120; safety.ambOff = halfW - 3.2; safety.phase = 'drive'; safety.leaveT = 0;
  placeAt(safety.amb, safety.ambS, safety.ambOff);
  showFlag('🟨 YELLOW FLAG · SAFETY · 100 km/h', 'yellow', 0);
}
function updatePitCrew(){
  for(let t=0;t<PIT.crew.length;t++){
    const working = repairT > 0 && t === PLAYER_TEAM;
    for(const c of PIT.crew[t]){
      const tgt = working ? c.work : c.home;
      c.m.position.x += (tgt.x - c.m.position.x)*0.07; c.m.position.z += (tgt.z - c.m.position.z)*0.07;
      c.m.position.y = Math.abs(Math.sin(fc*0.25 + c.k*1.7))*(working ? 0.2 : 0.02);
    }
  }
}
function updateSafety(){
  const sf = safety;
  if(!sf.on) return;
  sf.flashT++;
  if(sf.amb){
    if(sf.phase === 'drive'){ sf.ambS += 0.42; if(sf.ambS >= sf.wreckS - 7){ sf.ambS = sf.wreckS - 7; sf.phase = 'work'; } }
    placeAt(sf.amb, sf.ambS, sf.ambOff);
    const on = (sf.flashT >> 3) & 1;
    sf.amb.userData.lights[0].visible = !!on; sf.amb.userData.lights[1].visible = !on;
    if(sf.phase !== 'work') sf.amb.userData.spins.forEach(w=>{ w.rotation.x -= 0.42*1.6; });
  }
  sf.t++;
  if(sf.t >= 600){                                           // after 10 s the emergency car becomes invisible and racing is back to normal
    sf.on = false;
    if(sf.amb){ scene.remove(sf.amb); sf.amb = null; }
    showFlag('🟩 GREEN FLAG · RACE ON', 'green', 2800);
  }
}
function blastCar(c){                                        // a rival is destroyed: fireball, then a burning wreck for 5 s, then gone
  const m = c.mesh.position;
  fireball(m.x, m.z); shakeT = Math.max(shakeT, 16);
  c.state = 'wreck'; c.wt = 480; c.v = 0; c.dsq = true;                // wreck is cleared after 8 s; the car is disqualified
  c.mesh.userData.paintMat.color.setHex(0x1a1a1a);
  if(mode === 'single') startSafety(c.s);
  showToast('💥 A car blew up: disqualified');
}
function blastPlayer(){
  fireball(px, pz); shakeT = 30; stopEngine();
  wreckT = 480; dsqPlayer = true; speed = Math.min(speed, 0.12); repairT = 0;
  player.userData.paintMat.color.setHex(0x1a1a1a);
  if(mode === 'single') startSafety(distance);
  showToast('💥 Your car blew up: DISQUALIFIED');
}
function dsqEnd(){                                           // your wreck has been cleared: you are out of the race
  dsqPlayer = true; speedFx.style.opacity = '0'; mapCv.style.visibility = 'hidden'; fwPts.visible = false;
  if(mode === 'room'){
    state = 'finished'; stopEngine(); cancelAnimationFrame(rafId); countdownEl.classList.remove('pop');
    myFinT = 1e7; pushPresence(myFinT*60); renderRoomResults();
  } else showResults();
}
function showToast(txt){
  const t = document.getElementById('camToast');
  t.textContent = txt; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
/* ---- crash debris: carbon bits and paint chips that fly, bounce and fade ---- */
const DEB_N = 90, debM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16,0.05,0.1), new THREE.MeshLambertMaterial({color:0xffffff}), DEB_N), debD = new THREE.Object3D(), deb = [];
for(let i=0;i<DEB_N;i++){ deb.push({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,rx:0,ry:0}); debD.position.set(0,-50,0); debD.scale.setScalar(0.0001); debD.updateMatrix(); debM.setMatrixAt(i, debD.matrix); debM.setColorAt(i, new THREE.Color(0x111111)); }
debM.frustumCulled = false; scene.add(debM); let debC = 0;
function debris(x, y, z, n, vx, vz, col){
  for(let k=0;k<n;k++){ const d = deb[debC++ % DEB_N]; d.life = 50 + Math.random()*40; d.x = x + (Math.random() - 0.5)*0.8; d.y = y; d.z = z + (Math.random() - 0.5)*0.8;
    d.vx = vx*0.02 + (Math.random() - 0.5)*0.35; d.vz = vz*0.02 + (Math.random() - 0.5)*0.35; d.vy = 0.12 + Math.random()*0.22; d.rx = Math.random()*6; d.ry = Math.random()*6;
    debM.setColorAt(debC % DEB_N, new THREE.Color(Math.random() < 0.6 ? 0x111114 : (col || 0xd01f2e))); }
  debM.instanceColor.needsUpdate = true;
}
function updateDebris(){
  let any = false;
  for(let i=0;i<DEB_N;i++){ const d = deb[i]; if(d.life <= 0) continue; any = true; d.life--;
    d.vy -= 0.012; d.x += d.vx; d.y += d.vy; d.z += d.vz; if(d.y < 0.04){ d.y = 0.04; d.vy *= -0.4; d.vx *= 0.7; d.vz *= 0.7; }
    d.rx += 0.3; d.ry += 0.2; debD.position.set(d.x, d.y, d.z); debD.rotation.set(d.rx, d.ry, 0); debD.scale.setScalar(d.life > 12 ? 1 : Math.max(0.0001, d.life/12)); debD.updateMatrix(); debM.setMatrixAt(i, debD.matrix); }
  if(any) debM.instanceMatrix.needsUpdate = true;
}
function addDamage(n){                                       // crashes wear the car out: slower, weaker pick-up, parts fall off
  if(!damageOn || wreckT > 0) return;
  const before = damage; damage = Math.min(100, damage + n);
  for(const m of [30, 55, 75, 90]){
    if(before < m && damage >= m){
      showToast(m < 55 ? '⚠ Engine damaged' : (m < 75 ? '⚠ Front wing damaged · visit the pits' : (m < 90 ? '⚠ Heavy damage!' : '🔥 Car on fire!')));
      if(player) spark(px, 0.6, pz, 22);
      thud(0.9);
    }
  }
  if(damage >= 100 && wreckT <= 0 && state === 'racing') blastPlayer();
}
function applyHit(mesh, c){                                  // a knocked car yaws back and forth and hops
  if(c.hitT > 0){
    const k = c.hitT/26; c.hitT--;
    mesh.rotateY(Math.sin(c.hitT*0.9)*0.2*k*(c.hitDir||1));
    mesh.position.y += Math.abs(Math.sin(c.hitT*0.7))*0.14*k;
  }
}

/* ---- skid marks (instanced black strips on the road) ---- */
const SK_N = 900;
const skidGeo = new THREE.PlaneGeometry(0.2, 0.9); skidGeo.rotateX(-Math.PI/2);
const skidI = new THREE.InstancedMesh(skidGeo, new THREE.MeshBasicMaterial({color:0x050505, transparent:true, opacity:0.55, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-3}), SK_N);
skidI.frustumCulled = false; skidI.count = 0; scene.add(skidI);
let skN = 0;
const skD = new THREE.Object3D();
function skid(x, z, dir){
  skD.position.set(x, 0.02, z); skD.rotation.set(0, Math.PI/2 - dir, 0); skD.updateMatrix();
  skidI.setMatrixAt(skN % SK_N, skD.matrix); skN++;
  skidI.count = Math.min(skN, SK_N); skidI.instanceMatrix.needsUpdate = true;
}
function clearSkids(){ skN = 0; skidI.count = 0; }

/* ---- mini map of the circuit (rebuilt for every new track) ---- */
const mapCv = document.getElementById('miniMap'), mctx = mapCv.getContext('2d');
const MW = mapCv.width, MH = mapCv.height, MPAD = 14;
let mScale = 1, mOx = 0, mOz = 0;
const mX = x => mOx + x*mScale, mZ = z => mOz + z*mScale;
const mapBase = document.createElement('canvas');
mapBase.width = MW; mapBase.height = MH;
function buildMapBase(){
  const P = TR.pts;
  mScale = Math.min((MW-2*MPAD)/(TR.maxX-TR.minX), (MH-2*MPAD)/(TR.maxZ-TR.minZ));
  mOx = MW/2 - (TR.minX+TR.maxX)/2*mScale; mOz = MH/2 - (TR.minZ+TR.maxZ)/2*mScale;
  const b = mapBase.getContext('2d');
  b.clearRect(0,0,MW,MH); b.lineJoin = 'round'; b.lineCap = 'round';
  const trace = ()=>{
    b.beginPath();
    for(let i=0;i<=P.length;i+=2){ const p = P[i % P.length]; if(i) b.lineTo(mX(p.x), mZ(p.z)); else b.moveTo(mX(p.x), mZ(p.z)); }
    b.closePath();
  };
  trace(); b.strokeStyle = '#ffffff'; b.lineWidth = 11; b.stroke();
  trace(); b.strokeStyle = '#3a3a40'; b.lineWidth = 8;  b.stroke();
  const sp = trackPoint(LINE_S), nx = -sp.tz, nz = sp.tx;                                       // start / finish
  b.beginPath();
  b.moveTo(mX(sp.x)+nx*6, mZ(sp.z)+nz*6); b.lineTo(mX(sp.x)-nx*6, mZ(sp.z)-nz*6);
  b.strokeStyle = '#ffcc33'; b.lineWidth = 3; b.stroke();
}
function drawMap(){ return;                                              // the mini-map is hidden: do not waste time drawing it
  mctx.clearRect(0,0,MW,MH);
  mctx.drawImage(mapBase, 0, 0);
  for(const c of others()){
    if(c.state === 'gone') continue;
    mctx.beginPath();
    mctx.arc(mX(c.mesh.position.x), mZ(c.mesh.position.z), 4.5, 0, Math.PI*2);
    mctx.fillStyle = hexCol(teamColors[c.team]); mctx.fill();
    mctx.lineWidth = 1.5; mctx.strokeStyle = '#000'; mctx.stroke();
  }
  mctx.beginPath();                                                        // you: bigger, white ring
  mctx.arc(mX(px), mZ(pz), 6.5, 0, Math.PI*2);
  mctx.fillStyle = hexCol(playerPaint()); mctx.fill();
  mctx.lineWidth = 2.5; mctx.strokeStyle = '#fff'; mctx.stroke();
}

let rafId;
function showCount(text, color){
  countdownEl.textContent = text;
  countdownEl.style.color = color || '#fff';
  countdownEl.classList.remove('pop');
  void countdownEl.offsetWidth;
  countdownEl.classList.add('pop');
}
function tickCountdown(){
  cdFrames++;
  if(cdFrames===1){ showCount('3'); setGantry(2); }
  else if(cdFrames===61){ showCount('2'); setGantry(4); }
  else if(cdFrames===121){ showCount('1'); setGantry(5); }
  else if(cdFrames===181){ showCount('GO!', '#5dff7a'); state = 'racing'; setGantry(0); speed = Math.max(speed, 0.02*lvl('accel')); }
}

/* ---- finish celebration: the car vanishes and fireworks burst ---- */
const FW_N = 1500;
const fwGeo = new THREE.BufferGeometry();
const fwPos = new Float32Array(FW_N*3), fwCol = new Float32Array(FW_N*3), fwVel = new Float32Array(FW_N*3), fwBase = new Float32Array(FW_N*3), fwLife = new Float32Array(FW_N);
fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
const fwPts = new THREE.Points(fwGeo, new THREE.PointsMaterial({size:1.0, vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false}));
fwPts.frustumCulled = false; fwPts.visible = false; scene.add(fwPts);
let fwIdx = 0, celebFrames = 0;
function resetFireworks(){ fwLife.fill(0); fwCol.fill(0); fwPts.visible = false; }
function boom(){
  if(!soundOn) return;
  const ctx = ensureAudio(); if(!ctx) return;
  const t = ctx.currentTime;
  const sub = ctx.createOscillator(), sg = ctx.createGain();
  sub.type = 'sine'; sub.frequency.setValueAtTime(78, t); sub.frequency.exponentialRampToValueAtTime(24, t + 0.55);
  sg.gain.setValueAtTime(0.55, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  sub.connect(sg); sg.connect(ctx.destination); sub.start(t); sub.stop(t + 0.72);
  const len = Math.floor(ctx.sampleRate*0.7), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/len, 1.8);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.5);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
  src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(t);
  const crackLen = Math.floor(ctx.sampleRate*0.09), cb = ctx.createBuffer(1, crackLen, ctx.sampleRate), cd = cb.getChannelData(0);
  for(let i=0;i<crackLen;i++) cd[i] = (Math.random()*2-1)*Math.pow(1-i/crackLen, 0.6);
  const cs = ctx.createBufferSource(), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
  cs.buffer = cb; cf.type = 'highpass'; cf.frequency.value = 1800; cg.gain.setValueAtTime(0.22, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  cs.connect(cf); cf.connect(cg); cg.connect(ctx.destination); cs.start(t);
}
function burst(cx, cy, cz){
  const col = new THREE.Color().setHSL(Math.random(), 1, 0.6);
  for(let k=0;k<110;k++){
    const i = fwIdx++ % FW_N, a = Math.random()*Math.PI*2, b = Math.acos(2*Math.random()-1), sp = 0.25 + Math.random()*0.35;
    fwPos[i*3] = cx; fwPos[i*3+1] = cy; fwPos[i*3+2] = cz;
    fwVel[i*3] = Math.sin(b)*Math.cos(a)*sp; fwVel[i*3+1] = Math.cos(b)*sp; fwVel[i*3+2] = Math.sin(b)*Math.sin(a)*sp;
    fwBase[i*3] = col.r; fwBase[i*3+1] = col.g; fwBase[i*3+2] = col.b;
    fwLife[i] = 1;
  }
  boom();
}
function updateFireworks(){
  for(let i=0;i<FW_N;i++){
    if(fwLife[i] <= 0){ fwCol[i*3] = fwCol[i*3+1] = fwCol[i*3+2] = 0; continue; }
    fwVel[i*3+1] -= 0.006; fwVel[i*3] *= 0.985; fwVel[i*3+2] *= 0.985;
    fwPos[i*3] += fwVel[i*3]; fwPos[i*3+1] += fwVel[i*3+1]; fwPos[i*3+2] += fwVel[i*3+2];
    fwLife[i] -= 0.014;
    const f = Math.max(0, fwLife[i]);
    fwCol[i*3] = fwBase[i*3]*f; fwCol[i*3+1] = fwBase[i*3+1]*f; fwCol[i*3+2] = fwBase[i*3+2]*f;
  }
  fwGeo.attributes.position.needsUpdate = true; fwGeo.attributes.color.needsUpdate = true;
}
function celebrateStep(){
  celebFrames++; raceFrames++;                                         // the race clock keeps running for cars still on track
  { // your car brakes gently and pulls over to the side of the road
    const pr = project(px, pz), tp = trackPoint(pr.s);
    const dS = pr.s - lastS; if(dS > LAP_LEN/2) lapOff -= 1; else if(dS < -LAP_LEN/2) lapOff += 1;
    lastS = pr.s; distance = pr.s + lapOff*LAP_LEN; playerOff = pr.off;
    const want = Math.atan2(tp.tz, tp.tx) + clamp((parkSide*(halfW - 3.6) - pr.off)*0.03, -0.3, 0.3);
    heading += angDiff(want, heading)*0.07; moveDir += angDiff(heading, moveDir)*0.2;
    speed = Math.max(0, speed - 0.0032);
    px += Math.cos(moveDir)*speed; pz += Math.sin(moveDir)*speed;
    placePlayer();
    player.userData.spins.forEach(w=>{ w.rotation.x -= speed*1.6; });
    player.userData.fronts.forEach(f=>{ f.rotation.y *= 0.9; });
    if(speed > 0.15 && celebFrames%3 === 0) emitSmoke(player.localToWorld(new THREE.Vector3(0.65,0.1,0.75)));
  }
  if(mode === 'single'){                                               // rivals still racing keep going, finished ones park
    const me = {s:distance, off:playerOff, v:speed}, all = cars.concat([me]);
    for(const c of cars){ aiStep(c, all); aiFinishCheck(c); }
    for(const c of cars){
      placeAt(c.mesh, c.s, c.off); applyHit(c.mesh, c);
      c.mesh.visible = c.state !== 'gone'; if(c.state === 'wreck') wreckLean(c.mesh, 480 - c.wt);
      c.mesh.userData.spins.forEach(w=>{ w.rotation.x -= c.v*1.6; });
    }
  } else if(mode === 'room' && curRoom && celebFrames%2 === 0) pushPresence();
  if(celebFrames % 14 === 1 && celebFrames < 260){
    const fx = Math.cos(heading), fz = Math.sin(heading), sx = -fz, sz = fx;
    const d = 18 + Math.random()*40, side = (Math.random()*2-1)*28;
    burst(px + fx*d + sx*side, 12 + Math.random()*22, pz + fz*d + sz*side);
  }
  updateFireworks();
  updateSmoke(); updateSparks(); animateBlast();
  animateSky();
  if(celebFrames%2 === 0) animateFans(performance.now()/1000, true);   // the crowd goes wild
  const cfx = Math.cos(heading), cfz = Math.sin(heading);              // camera follows your car as it pulls over, then looks up at the show
  camera.position.x += ((px - cfx*10) - camera.position.x)*0.04;
  camera.position.z += ((pz - cfz*10) - camera.position.z)*0.04;
  camera.position.y += (4 - camera.position.y)*0.04;
  camLook.x += ((px + cfx*10) - camLook.x)*0.08; camLook.z += ((pz + cfz*10) - camLook.z)*0.08;
  camLook.y += (9 - camLook.y)*0.02;
  camera.lookAt(camLook);
}
function finishRace(){
  state = 'celebrate'; celebFrames = 0;
  stopEngine();
  countdownEl.classList.remove('pop');
  if(camMode === 'cockpit' || camMode === 'nose') setCamMode('chase', true);      // celebrate from outside the car
  parkSide = playerOff >= 0 ? 1 : -1;     // your car coasts to a stop at the side of the road
  speedFx.style.opacity = '0';
  mapCv.style.visibility = 'hidden';      // and the map points go away too
  fwPts.visible = true;
  if(mode !== 'room') winReplayReady = true;                                                       // the replay is for every finish, not only wins
  if(finTrophy && (mode === 'room' || cars.length) && (mode === 'room' ? Array.from(remotes.values()) : cars).every(c=>c.fin == null)){      // nobody finished before you: you won
    finTrophy.visible = true; let t = '🏆 WINNER!';
    
    showPrize(t); if(mode !== 'room') winReplayReady = true;
  }
  if(mode==='room'){ myFinT = (lapMarks.length > LAPS ? lapMarks[LAPS] : raceFrames) / 60; pushPresence(myFinT*60); }
}

/* physics runs at a fixed 60 Hz; for drawing, every moving object (and the camera) is blended between its last two physics states,
   so the motion stays perfectly smooth on 60/90/120/144 Hz screens instead of stuttering */
let tState = new WeakMap();
function trackedObjects(){
  const a = [camera];
  if(player) a.push(player);
  if(safety.amb) a.push(safety.amb);
  for(const c of cars) a.push(c.mesh);
  remotes.forEach(r=>a.push(r.mesh));
  return a;
}
function recordStep(){
  for(const o of trackedObjects()){
    let t = tState.get(o);
    if(!t){ t = {pp:o.position.clone(), pq:o.quaternion.clone(), cp:o.position.clone(), cq:o.quaternion.clone()}; tState.set(o, t); }
    t.pp.copy(t.cp); t.pq.copy(t.cq); t.cp.copy(o.position); t.cq.copy(o.quaternion);
  }
}
function applyInterp(alpha){
  for(const o of trackedObjects()){
    const t = tState.get(o); if(!t) continue;
    o.position.lerpVectors(t.pp, t.cp, alpha); o.quaternion.slerpQuaternions(t.pq, t.cq, alpha);
  }
}

let lastT = 0, acc = 0;
function syncRaceExit(){
  const onIndex = state==='idle' && getComputedStyle(menuEl).display==='flex' && !selActive;
  const active = onIndex || ((state==='racing' || state==='countdown') && menuEl.style.display==='none' && !selActive && !replayOn && settingsModal.style.display!=='flex');
  raceExitBtn.style.display = active ? 'flex' : 'none';
}
function loop(){
  syncRaceExit();
  if(state==='idle' || state==='finished') return;
  const now = performance.now();
  if(paused){ lastT = now; rafId = requestAnimationFrame(loop); return; }                     // paused: nothing moves, the screen stays as it is
  acc += Math.min(100, lastT ? now - lastT : 16.667); lastT = now;
  let steps = 0;
  while(acc >= 16.667 && steps < 4){                       // always 60 physics steps per second, whatever the screen refresh rate
    acc -= 16.667; steps++;
    if(state==='celebrate'){
      celebrateStep();
      if(celebFrames >= 300){ fwPts.visible = false; renderer.render(scene, camera); showResults(); return; }
    } else {
      if(state==='countdown') tickCountdown();
      update();
    }
    recordStep(); if(state === 'racing' && mode !== 'room' && ++recN % 3 === 0) recStep();
  }
  applyInterp(acc/16.667);
  if((state === 'racing' || state === 'countdown') && camMode === 'cockpit') updateSideMirrors(now);
  if(!selActive && !replayOn && menuEl.style.display === 'none') renderer.render(scene, camera);
  rafId = requestAnimationFrame(loop);
}

function startGame(){ if(gateSetup(startGame, [])) return;            // single player
  mode = 'single'; PLAYER_SLOT = 7; PLAYER_TEAM = 3; RACE_N = NUM_CARS; mission = null; LAPS = 3; soloRace = false; seasonRace = false; seasonGrid = null;
  buildTrack();                   // a brand-new random circuit every race
  beginRace();
}
function beginRace(order, teams){
  rec.length = 0; recEv.length = 0; recRank = null; recContacts = mContacts; recWings = mWings; replayOn = false; winReplayReady = false; hideReplayBtn();
  cancelAnimationFrame(rafId);
  lastT = 0; acc = 0;
  mapCv.style.visibility = 'visible';
  resetFireworks(); setGantry(0);
  resetGame();
  setCamMode(camPref, true);
  if(mode==='room') spawnRemotes(order, teams);
  snapCamera();
  state = 'countdown'; cdFrames = 0; raceFrames = 0;
  overlay.className = '';
  overlay.style.display = 'none';
  document.getElementById('menu').style.display = 'none';
  document.getElementById('lobby').style.display = 'none';
  startEngine();
  loop();
}

/* let the rival cars finish off-screen so every car gets a real finish time */
function simulateRest(){
  let f = raceFrames, guard = 0;
  while(cars.some(c=>c.fin==null && !c.dnf) && guard++ < 40000){
    f++;
    for(const c of cars){
      aiStep(c, cars);
      const over = c.s - LINE_S - LAPS*LAP_LEN;
      if(c.fin==null && !c.dnf && c.state !== 'wreck' && over>=0) c.fin = f - over/Math.max(c.v,0.01);
    }
  }
}

const fmtT = t => Math.floor(t/60) + ':' + (t%60).toFixed(3).padStart(6,'0');
const hexCol = c => '#' + c.toString(16).padStart(6,'0');
const dot = t => '<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + hexCol(teamColors[t]) + ';margin-right:6px"></i>';
const POINTS = [25,18,15,12,10,8,6,4,2,1];

function showResults(){
  if(winReplayReady){ winReplayReady = false; showReplayBtn(); }
  state = 'finished';
  stopEngine();
  cancelAnimationFrame(rafId);
  countdownEl.classList.remove('pop');
  if(mode==='room'){ finishRoom(); return; }
  simulateRest();

  const pFin = lapMarks.length > LAPS ? lapMarks[LAPS] : raceFrames;
  const rows = cars.map(c=>({id:c.id, name:c.name, team:c.team, t:(c.fin == null || c.dnf) ? Infinity : c.fin/60, me:false}));
  rows.push({id:'player', name:username || 'YOU', team:PLAYER_TEAM, t:dsqPlayer ? Infinity : pFin/60, me:true});
  rows.sort((x,y)=>(x.t === y.t) ? 0 : (x.t < y.t ? -1 : 1));
  const pos = rows.findIndex(r=>r.me) + 1;
  if(mission){ missionResult(pos); return; }                          // a mission shows its own result screen
  if(seasonRace){ seasonResult(rows, pos); return; }                  // so does a World Cup round
  if(!dsqPlayer && (bestPos===null || pos<bestPos)) bestPos = pos;
  if(bestPos !== null) bestLabel.textContent = 'Best: P' + bestPos;

  const teamPts = teamNames.map(()=>0);
  rows.forEach((r,i)=>{ if(r.t !== Infinity) teamPts[r.team] += POINTS[i]; });
  const teamOrder = teamNames.map((n,i)=>i).sort((x,y)=>(teamPts[y]-teamPts[x]) || (rows.findIndex(r=>r.team===x)-rows.findIndex(r=>r.team===y)));
  const winTeam = teamOrder[0];
  const myTeam = PLAYER_TEAM;

  let h = '<div class="res">';
  h += '<h2>🏆 ' + teamNames[winTeam] + ' ' + (winTeam===myTeam ? '— your team wins!' : 'win') + '</h2>';
  h += '<p class="sub2">' + (dsqPlayer ? '⛔ You were disqualified: your car blew up' : 'You finished P' + pos + ' of ' + NUM_CARS + ' &middot; ' + fmtT(rows[pos-1].t)) + '</p>';

  h += '<h3>Race result</h3><table>';
  rows.forEach((r,i)=>{
    const gap = r.t === Infinity ? 'DSQ' : (i===0 ? fmtT(r.t) : '+' + (r.t - rows[0].t).toFixed(3));
    h += '<tr class="' + (r.me ? 'me' : (i===0 ? 'top' : '')) + '"><td>' + (i+1) + '</td><td>' + dot(r.team) + esc(r.name) + '</td><td>' + teamNames[r.team] + '</td><td class="r">' + gap + '</td></tr>';
  });
  h += '</table>';

  h += '<h3>Team standings</h3><table>';
  teamOrder.forEach((t,i)=>{
    h += '<tr class="' + (i===0 ? 'top' : (t===myTeam ? 'me' : '')) + '"><td>' + (i+1) + '</td><td>' + dot(t) + teamNames[t] + '</td><td class="r">' + teamPts[t] + ' pts</td></tr>';
  });
  h += '</table>';

  if(lapMarks.length > LAPS){
    const laps = [];
    for(let i=1;i<=LAPS;i++) laps.push((lapMarks[i]-lapMarks[i-1])/60);
    const best = Math.min.apply(null, laps);
    h += '<h3>Your lap times</h3><table>';
    laps.forEach((t,i)=>{ h += '<tr' + (t===best ? ' class="top"' : '') + '><td>Lap ' + (i+1) + '</td><td class="r">' + fmtT(t) + (t===best ? ' ⚡' : '') + '</td></tr>'; });
    h += '</table>';
  }
  h += '<button class="primary" id="startBtn2">Race again</button><button class="primary" id="menuBtn" style="background:#fff">Main menu</button></div>';

  overlay.className = 'board';
  overlay.innerHTML = h;
  overlay.style.display = 'flex';
  document.getElementById('startBtn2').addEventListener('click', startGame);
  document.getElementById('menuBtn').addEventListener('click', showMenu);
}

/* ---- username (top-right of the main menu) ---- */
let username = '';
try{ username = (localStorage.getItem('racer-user') || '').slice(0,10); }catch(e){}
const userChip = document.getElementById('userChip'), userName = document.getElementById('userName'), userIn = document.getElementById('userIn');
function paintUser(){
  userName.textContent = (username ? '👤 ' + username : '👤 Set name') + cupSymbols();
  userChip.classList.toggle('empty', !username);
  document.getElementById('nickIn').value = username;
}
function saveUser(){
  username = userIn.value.trim().slice(0,10);
  try{ localStorage.setItem('racer-user', username); }catch(e){}
  userIn.style.display = 'none'; userName.style.display = 'inline';
  paintUser();
}
userChip.addEventListener('click', ()=>{
  if(userIn.style.display !== 'none') return;
  userIn.value = username; userName.style.display = 'none'; userIn.style.display = 'inline-block'; userIn.focus(); userIn.select();
});
userIn.addEventListener('keydown', e=>{ if(e.key === 'Enter') userIn.blur(); });
userIn.addEventListener('blur', saveUser);
paintUser();

/* ================= main menu + Room Match (multiplayer) ================= */
const menuEl = document.getElementById('menu'), lobbyEl = document.getElementById('lobby');
const esc = t => String(t).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const others = () => mode==='room' ? Array.from(remotes.values()) : cars;
const lbMsg = t => { document.getElementById('lbMsg').textContent = t || ''; };

function showMenu(){
  replayOn = false; document.getElementById('replayClose').style.display = 'none'; hideReplayBtn();
  storyCareerActive = false;
  if(paused){ paused = false; try{ if(audioCtx) audioCtx.resume(); }catch(e){} }
  document.getElementById('pauseNote').style.display = 'none';
  speedFx.style.opacity = '0';
  mapCv.style.visibility = 'visible';
  state = 'idle'; stopEngine(); cancelAnimationFrame(rafId); resetFireworks();
  overlay.style.display = 'none'; lobbyEl.style.display = 'none';
  leaveRoom();
  mode = 'single'; PLAYER_SLOT = 7; PLAYER_TEAM = 3; RACE_N = NUM_CARS; mission = null; LAPS = 3; soloRace = false; seasonRace = false; seasonGrid = null;
  missionHud.style.display = 'none'; missionsEl.style.display = 'none'; garageEl.style.display = 'none';
  resetGame(); setCamMode('chase', true); snapCamera(); drawMap(); renderer.render(scene, camera);
  menuEl.style.display = 'flex';
}

function leaveRoom(){
  unsubs.forEach(u=>{ try{ u(); }catch(e){} }); unsubs = []; lastGoId = null; codeJoining = false; pendingInv = null;
  if(lobbyRefreshTimer){ clearTimeout(lobbyRefreshTimer); lobbyRefreshTimer = null; }
  ['inviteArea','replyArea'].forEach(i=>{ const el = document.getElementById(i); if(el) el.style.display = 'none'; });
  if(curRoom){ curRoom.leave().catch(()=>{}); curRoom = null; }
  remotes.forEach(r=>scene.remove(r.mesh)); remotes.clear();
}

function openLobby(){
  menuEl.style.display = 'none'; overlay.style.display = 'none'; lobbyEl.style.display = 'flex';
  const inRoom = !!curRoom, $ = id => document.getElementById(id);
  $('lbJoin').style.display = (!inRoom && !codeJoining) ? 'block' : 'none';
  $('lbRoom').style.display = inRoom ? 'block' : 'none';
  $('codeHostBox').style.display = (inRoom && curRoom.isHost) ? 'block' : 'none';
  $('codeJoinBox').style.display = (!inRoom && codeJoining) ? 'block' : 'none';
  $('lbClaude').style.display = (roomChecked && !roomCap) ? 'none' : 'block';
  lbMsg((roomCap || inRoom) ? '' : (roomChecked ? 'Tip: the 4-digit Quick room needs internet and works best in the exported copy. Claude rooms need people signed in and invited.' : ''));
  if(inRoom) renderLobby();
}

const sortedPeers = () => curRoom.peers().slice().sort((a,b)=>a.peer<b.peer ? -1 : 1);

const teamMembers = t => sortedPeers().filter(p=>p.presence && p.presence.tm===t);
function setTeam(t){
  if(!curRoom) return;
  if(teamMembers(t).filter(p=>!p.sameTab).length >= 2){ lbMsg('That team is full.'); return; }
  lbMsg('');
  curRoom.presence({tm:t}).catch(()=>{});
}

function renderLobby(){
  if(!curRoom) return;
  const ps = sortedPeers().slice(0,10);
  const me = ps.find(p=>p.isMe && p.sameTab);
  if(me && typeof (me.presence||{}).tm !== 'number'){        // auto-pick a team with a free seat
    let pick = 0;
    for(let t=0;t<5;t++){ if(teamMembers(t).length < 2){ pick = t; break; } }
    curRoom.presence({tm:pick}).catch(()=>{});
  }
  const host = ps.length && ps[0].sameTab;
  let over = false, html = '';
  for(let t=0;t<5;t++){
    const mem = teamMembers(t);
    if(mem.length > 2) over = true;
    const mine = mem.some(p=>p.sameTab);
    const names = mem.map(p=>esc(p.presence.n || 'Racer') + (p.sameTab ? ' (you)' : '')).join(', ') || '—';
    const btn = mine ? '<span class="tok">✓</span>' : (mem.length < 2 ? '<button class="tj" data-t="' + t + '">Join</button>' : '<span class="tfull">Full</span>');
    html += '<div class="trow"><span class="tn">' + dot(t) + teamNames[t] + '</span><span class="tmem">' + names + '</span>' + btn + '</div>';
  }
  document.getElementById('lbPlayers').innerHTML = html;
  const ready = ps.filter(p=>p.presence && typeof p.presence.tm==='number').length;
  const btn = document.getElementById('btnHostStart');
  btn.style.display = host ? 'block' : 'none';
  btn.disabled = ready < 2 || over;
  document.getElementById('lbHint').textContent = host
    ? (over ? 'A team has more than 2 racers, please re-pick.' : (ready < 2 ? 'Waiting for at least one more racer… share the code.' : 'You are the host. Pick your team, then start.'))
    : 'Pick your team (2 seats each). Waiting for the host to start…';
}

async function joinRoom(code){
  if(!roomCap){ openLobby(); return; }
  code = (code || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if(code.length < 3){ lbMsg('Enter the 4-letter room code.'); return; }
  myNick = (document.getElementById('nickIn').value || '').trim().slice(0,10) || username || ('Racer' + (10 + Math.floor(Math.random()*90)));
  lbMsg('Joining…');
  try{ curRoom = await roomCap.join('f1-' + code); }
  catch(e){ curRoom = null; lbMsg('Could not join the room (' + ((e && e.code) || 'error') + ').'); return; }
  unsubs.push(curRoom.onPeers(onRoomPeers));
  curRoom.presence({n: myNick}).catch(()=>{});
  document.getElementById('roomCodeTxt').textContent = code.toUpperCase();
  openLobby();
}

/* the host's start order travels in PRESENCE (anyone may set presence), so any invited
   person can host - no Contributor-only event topic is needed */
function checkGo(){
  if(!curRoom || state==='racing' || state==='countdown') return;
  for(const pe of curRoom.peers()){
    const g = pe.presence && pe.presence.go;
    if(g && g.id && g.id !== lastGoId){
      lastGoId = g.id;
      onStartMsg({data:g});
      if(state==='countdown') return;
    }
  }
}

function onRoomPeers(ch){
  checkGo();
  if(lobbyEl.style.display === 'flex' && !lobbyRefreshTimer) lobbyRefreshTimer = setTimeout(()=>{ lobbyRefreshTimer = null; if(lobbyEl.style.display === 'flex') renderLobby(); }, 120);
  for(const pe of ch.left){
    const r = remotes.get(pe.peer);
    if(r){ scene.remove(r.mesh); remotes.delete(pe.peer); }
  }
  if(state==='finished' && mode==='room' && Date.now()-lastRes > 800) renderRoomResults();
}

async function hostStart(){
  const ps = sortedPeers().filter(p=>p.presence && typeof p.presence.tm==='number' && !(p.isMe && !p.sameTab)).slice(0,10);
  if(ps.length < 2) return;
  for(let t=0;t<5;t++){ if(ps.filter(p=>p.presence.tm===t).length > 2){ lbMsg('A team has more than 2 racers.'); return; } }
  ps.sort((a,b)=> (a.presence.tm - b.presence.tm) || (a.peer < b.peer ? -1 : 1));
  const go = {id: Math.random().toString(36).slice(2,10), order: ps.map(p=>p.peer), teams: ps.map(p=>p.presence.tm), seed: Math.floor(Math.random()*4294967296), tk: trackMode, pt: pitOn};
  try{ await curRoom.presence({go}); }
  catch(e){ lbMsg('Could not start the race. Try again.'); }
}

function onStartMsg(msg){
  if(state==='racing' || state==='countdown') return;
  const d = msg.data || {}, order = d.order, teams = d.teams;
  if(!Array.isArray(order) || !Array.isArray(teams) || order.length !== teams.length || order.length < 2 || order.length > 10) return;
  if(!teams.every(t=>Number.isInteger(t) && t>=0 && t<5)) return;
  const me = curRoom.peers().find(p=>p.isMe && p.sameTab);
  if(!me) return;
  const idx = order.indexOf(me.peer);
  if(idx < 0) return;                                   // joined too late for this race
  myPeer = me.peer; mode = 'room'; PLAYER_SLOT = idx; PLAYER_TEAM = teams[idx]; RACE_N = order.length;
  curRoom.presence({x:null, z:null, h:null, s:null, v:null, f:null}).catch(()=>{});
  mission = null; LAPS = 3; soloRace = false; seasonRace = false; seasonGrid = null; missionHud.style.display = 'none';
  buildTrack(typeof d.seed === 'number' ? d.seed : undefined, d.tk === 'classic' ? 'classic' : 'random', d.pt === true);   // the host's seed -> everybody races on the same circuit
  beginRace(order, teams);
}

function spawnRemotes(order, teams){
  order.forEach((pid,i)=>{
    if(pid === myPeer) return;
    if(!curRoom.peers().some(p=>p.peer === pid)) return;                                           // someone who already left gets no car
    const gs = gridSlot(i), tp = trackPoint(gs.s);
    const x = tp.x + (-tp.tz)*gs.off, z = tp.z + tp.tx*gs.off;
    const mesh = makeF1Car(teamColors[teams[i]]);
    mesh.position.set(x, 0, z); scene.add(mesh);
    const pe = curRoom.peers().find(p=>p.peer===pid);
    remotes.set(pid, {mesh, team:teams[i], name:(pe && pe.presence && pe.presence.n) || ('P' + (i+1)),
                      x, z, h:0, tx:x, tz:z, th:0, s:gs.s, off:gs.off, v:0, fin:null});
  });
}

function pushPresence(fin){
  if(!curRoom) return;
  curRoom.presence({n:myNick, x:+px.toFixed(2), z:+pz.toFixed(2), h:+heading.toFixed(3), d:+moveDir.toFixed(3), s:+distance.toFixed(1),
                    v:+speed.toFixed(3), k:fc, f: fin!=null ? fin : (lapMarks.length>LAPS ? lapMarks[LAPS] : null)}).catch(()=>{});
}

function pullRemotes(){
  if(!curRoom) return;
  for(const pe of curRoom.peers()){
    if(pe.sameTab) continue;      // only skip THIS tab (your other tab is another racer)
    const r = remotes.get(pe.peer); if(!r) continue;
    const p = pe.presence || {};
    if(typeof p.x==='number' && typeof p.z==='number'){
      if(typeof p.k === 'number' ? p.k !== r.tk : (p.x !== r.tx || p.z !== r.tz)){
        const nw = performance.now(), st = typeof p.k === 'number' ? p.k*16.667 : nw, cand = nw - st; r.t0 = nw; r.tk = p.k;      // stamp each update with the sender's own clock
        if(r.off === undefined || cand < r.off) r.off = cand; else r.off += (cand - r.off)*0.01;
        r.jit = r.jit === undefined ? 0 : r.jit*0.9 + Math.abs(cand - r.off)*0.1;
        (r.buf = r.buf || []).push({t:st, x:p.x, z:p.z, h:typeof p.h==='number' ? p.h : r.th, d:typeof p.d==='number' ? p.d : (typeof p.h==='number' ? p.h : r.th), v:typeof p.v==='number' ? p.v : 0});
        if(r.buf.length > 40) r.buf.shift(); if(r.buf.length > 1){ const iv = st - r.buf[r.buf.length - 2].t; if(iv > 0) r.iv = r.iv ? r.iv*0.85 + iv*0.15 : iv; } }      // a fresh position just arrived
      r.tx = p.x; r.tz = p.z;
      if(typeof p.h==='number') r.th = p.h;
      if(typeof p.d==='number') r.td = p.d;
      if(typeof p.s==='number') r.s = p.s;
      r.v = typeof p.v==='number' ? p.v : 0;
      r.fin = typeof p.f==='number' ? p.f : null;
    }
    if(typeof p.n==='string') r.name = p.n.slice(0,10);
  }
}
function snapPos(r){                                       // where the car was a moment ago, blended between two received updates = smooth motion
  const b = r.buf; if(!b || b.length < 2) return null;
  const rt = performance.now() - (r.off || 0) - clamp((r.iv || 33) + (r.jit || 0)*2 + 40, 75, 250);
  let j = b.length - 2; while(j > 0 && b[j].t > rt) j--;
  const a = b[j], c = b[j + 1];
  if(rt >= c.t){ const e = Math.min(rt - c.t, 200)/16.667; return {x:c.x + Math.cos(c.d)*c.v*e, z:c.z + Math.sin(c.d)*c.v*e, h:c.h}; }
  if(rt <= a.t) return {x:a.x, z:a.z, h:a.h};
  const k = (rt - a.t)/(c.t - a.t);
  return {x:a.x + (c.x - a.x)*k, z:a.z + (c.z - a.z)*k, h:a.h + angDiff(c.h, a.h)*k};
}
function syncRemotes(){
  if(!curRoom) return;
  pullRemotes();
  for(const r of remotes.values()){
    const age = Math.min(400, performance.now() - (r.t0 || 0));                                  // ms since the last update
    const dd = typeof r.td === 'number' ? r.td : r.th;                                          // direction of travel (differs from the nose while drifting)
    const gx = r.tx + Math.cos(dd)*r.v*age/16.667, gz = r.tz + Math.sin(dd)*r.v*age/16.667;     // dead-reckon along it
    const now = performance.now(), dt = Math.min(3, (now - (r.lt || now))/16.667); r.lt = now;          // frames since last call, so it is smooth at any refresh rate
    if(Math.hypot(gx - r.x, gz - r.z) > 25){ r.x = gx; r.z = gz; }                                    // only a real teleport snaps
    const sn = snapPos(r), ek = 1 - Math.pow(0.55, dt);
    if(sn){ r.x += (sn.x - r.x)*ek; r.z += (sn.z - r.z)*ek; r.h += angDiff(sn.h, r.h)*ek; } else { r.x += Math.cos(dd)*r.v*dt; r.z += Math.sin(dd)*r.v*dt; }                                           // keep rolling at the reported speed between updates
    if(!sn){ const k = 1 - Math.pow(0.9, dt); r.x += (gx - r.x)*k; r.z += (gz - r.z)*k; }                         // ease toward the predicted spot
    if(!sn) r.h += angDiff(r.th, r.h)*(1 - Math.pow(0.8, dt));
    r.mesh.position.set(r.x, 0, r.z);
    r.mesh.visible = true;                   // finished racers stay, parked at the side of the road
    r.mesh.lookAt(r.x - Math.cos(r.h), 0, r.z - Math.sin(r.h));
    applyHit(r.mesh, r);
    r.mesh.userData.spins.forEach(w=>{ w.rotation.x -= r.v*1.6; });
    { const stR = clamp(angDiff(r.th, r.h)*4, -0.6, 0.6); r.mesh.userData.fronts.forEach(f=>{ f.rotation.y = -stR*0.5; }); animateCarFx(r.mesh, {t:fc, speed:r.v, steer:stR, dive:0, roll:stR*r.v*2, kerb:false, heat:0}); }
    r.off = project(r.x, r.z).off;
  }
}

function finishRoom(){
  myFinT = (lapMarks.length > LAPS ? lapMarks[LAPS] : raceFrames) / 60;
  pushPresence(myFinT*60);
  renderRoomResults();
}

function renderRoomResults(){
  lastRes = Date.now();
  pullRemotes();                            // fresh finish times, even though the race loop has stopped
  let body = document.getElementById('resBody');
  if(!body || overlay.style.display === 'none'){
    overlay.className = 'board';
    overlay.innerHTML = '<div class="res"><div id="resBody"></div><button class="primary" id="lobbyBtn">Back to lobby</button><button class="primary" id="menuBtn2" style="background:#fff">Main menu</button></div>';
    overlay.style.display = 'flex';
    document.getElementById('lobbyBtn').addEventListener('click', ()=>{
      state = 'idle'; overlay.style.display = 'none';
      if(curRoom) curRoom.presence({x:null, z:null, h:null, s:null, v:null, f:null, go:null}).catch(()=>{});
      openLobby();
    });
    document.getElementById('menuBtn2').addEventListener('click', showMenu);
    body = document.getElementById('resBody');
  }
  const rows = [{name:myNick || 'YOU', team:PLAYER_TEAM, t:myFinT, s:distance, me:true}];
  remotes.forEach(r=>rows.push({name:r.name, team:r.team, t:r.fin!=null ? r.fin/60 : null, s:r.s, me:false}));
  rows.sort((a,b)=> (a.t!=null && b.t!=null) ? a.t-b.t : (a.t!=null ? -1 : (b.t!=null ? 1 : b.s-a.s)));
  const done = rows.every(r=>r.t!=null);
  const teamPts = teamNames.map(()=>0);
  rows.forEach((r,i)=>{ if(r.t!=null && r.t < 1e5) teamPts[r.team] += POINTS[i]; });
  const teamOrder = teamNames.map((n,i)=>i).filter(t=>rows.some(r=>r.team===t && r.t!=null)).sort((x,y)=>teamPts[y]-teamPts[x]);
  const myTeam = PLAYER_TEAM;
  const firstT = rows[0].t;
  let h = '<h2>' + (done && teamOrder.length ? '🏆 ' + teamNames[teamOrder[0]] + (teamOrder[0]===myTeam ? ' — your team wins!' : ' win') : '⏳ Waiting for other racers…') + '</h2>';
  h += '<p class="sub2">Room race &middot; ' + rows.length + ' racers</p><h3>Race result</h3><table>';
  rows.forEach((r,i)=>{
    const tm = r.t==null ? 'racing…' : (r.t > 1e5 ? 'DSQ' : (i===0 ? fmtT(r.t) : '+' + (r.t - firstT).toFixed(3)));
    h += '<tr class="' + (r.me ? 'me' : (i===0 && r.t!=null ? 'top' : '')) + '"><td>' + (i+1) + '</td><td>' + dot(r.team) + esc(r.name) + (r.me ? ' (you)' : '') + '</td><td>' + teamNames[r.team] + '</td><td class="r">' + tm + '</td></tr>';
  });
  h += '</table>';
  if(teamOrder.length){
    h += '<h3>Team standings' + (done ? '' : ' (so far)') + '</h3><table>';
    teamOrder.forEach((t,i)=>{
      h += '<tr class="' + (i===0 ? 'top' : (t===myTeam ? 'me' : '')) + '"><td>' + (i+1) + '</td><td>' + dot(t) + teamNames[t] + '</td><td class="r">' + teamPts[t] + ' pts</td></tr>';
    });
    h += '</table>';
  }
  if(lapMarks.length > LAPS){
    const laps = [];
    for(let i=1;i<=LAPS;i++) laps.push((lapMarks[i]-lapMarks[i-1])/60);
    const best = Math.min.apply(null, laps);
    h += '<h3>Your lap times</h3><table>';
    laps.forEach((t,i)=>{ h += '<tr' + (t===best ? ' class="top"' : '') + '><td>Lap ' + (i+1) + '</td><td class="r">' + fmtT(t) + (t===best ? ' ⚡' : '') + '</td></tr>'; });
    h += '</table>';
  }
  body.innerHTML = h;
}

/* ================= Code Match: peer-to-peer over WebRTC, no server, no account =================
   Host makes an invite code per friend, friend returns a reply code. After that the host relays
   everyone's state, and this object looks just like a Claude room to the rest of the game. */
const ICE_CFG = {iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
const b64 = bytes => { let t = ''; for(let i=0;i<bytes.length;i+=0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i,i+0x8000));
  return btoa(t).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
const unb64 = t => { t = t.replace(/-/g,'+').replace(/_/g,'/'); while(t.length%4) t += '=';
  const r = atob(t), u = new Uint8Array(r.length); for(let i=0;i<r.length;i++) u[i] = r.charCodeAt(i); return u; };
async function encodeCode(obj){
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  try{
    if(window.CompressionStream){
      const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter();
      w.write(raw); w.close();
      return 'Z' + b64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
    }
  }catch(e){}
  return 'R' + b64(raw);
}
async function decodeCode(txt){
  txt = String(txt||'').replace(/\s+/g,'');
  const kind = txt[0], bytes = unb64(txt.slice(1));
  if(kind === 'Z'){
    const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
    w.write(bytes); w.close();
    return JSON.parse(new TextDecoder().decode(await new Response(ds.readable).arrayBuffer()));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function iceDone(pc){
  return new Promise(res=>{
    if(pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 4500);
    pc.addEventListener('icegatheringstatechange', ()=>{ if(pc.iceGatheringState==='complete'){ clearTimeout(t); res(); } });
  });
}
const mergeP = (cur, patch) => { const o = Object.assign({}, cur); for(const k of Object.keys(patch||{})){ if(patch[k]===null) delete o[k]; else o[k] = patch[k]; } return o; };

class P2PRoom{
  constructor(isHost){
    this.isHost = isHost; this.id = isHost ? '0host' : null;     // '0host' sorts first, so the host is also the lobby host
    this.state = new Map(); if(isHost) this.state.set('0host', {});
    this.conns = new Map(); this.listeners = new Set(); this.nextId = 1;
    this.closed = false; this._t = null; this.hostDc = null; this.hostPc = null; this.onClose = null;
  }
  peers(){ return Array.from(this.state.entries()).map(([id,pr])=>({peer:id, presence:pr, isMe:id===this.id, sameTab:id===this.id, kind:'viewer', guest:false})); }
  onPeers(fn){ this.listeners.add(fn); return ()=>this.listeners.delete(fn); }
  _fire(joined, left){ const ch = {joined:joined||[], left:left||[]}; this.listeners.forEach(fn=>{ try{ fn(ch); }catch(e){} }); }
  presence(patch){
    if(!this.id) return Promise.resolve();
    this.state.set(this.id, mergeP(this.state.get(this.id), patch));
    if(this.isHost) this._schedule();
    else if(this.hostDc && this.hostDc.readyState === 'open') this.hostDc.send(JSON.stringify({t:'p', patch}));
    this._fire();
    return Promise.resolve();
  }
  _schedule(){ if(this._t) return; this._t = setTimeout(()=>{ this._t = null; this._broadcast(); }, 33); }
  _broadcast(){
    const msg = JSON.stringify({t:'all', peers:Object.fromEntries(this.state)});
    this.conns.forEach(c=>{ if(c.dc.readyState === 'open') c.dc.send(msg); });
  }
  async createInvite(){
    const room = this, id = 'g' + (this.nextId++);
    const pc = new RTCPeerConnection(ICE_CFG), dc = pc.createDataChannel('race');
    dc.onopen = ()=>{
      room.conns.set(id, {pc, dc}); room.state.set(id, {});
      dc.send(JSON.stringify({t:'hello', you:id}));
      room._schedule(); room._fire([{peer:id}], []);
    };
    dc.onmessage = e=>{
      let m; try{ m = JSON.parse(e.data); }catch(x){ return; }
      if(m.t === 'p' && m.patch && room.state.has(id)){
        room.state.set(id, mergeP(room.state.get(id), m.patch)); room._schedule(); room._fire();
      }
    };
    dc.onclose = ()=>{ if(room.conns.delete(id)){ room.state.delete(id); room._schedule(); room._fire([], [{peer:id}]); } };
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc);
    const code = await encodeCode({t:'o', sdp: pc.localDescription.sdp});
    return {code, accept: async txt=>{
      const a = await decodeCode(txt);
      if(a.t !== 'a') throw new Error('bad code');
      await pc.setRemoteDescription({type:'answer', sdp:a.sdp});
    }};
  }
  static async guestAnswer(txt){
    const o = await decodeCode(txt);
    if(o.t !== 'o') throw new Error('bad code');
    const room = new P2PRoom(false), pc = new RTCPeerConnection(ICE_CFG);
    room.hostPc = pc;
    let ok, bad; const ready = new Promise((res,rej)=>{ ok = res; bad = rej; });
    pc.ondatachannel = e=>{
      const dc = e.channel; room.hostDc = dc;
      dc.onmessage = ev=>{
        let m; try{ m = JSON.parse(ev.data); }catch(x){ return; }
        if(m.t === 'hello'){ room.id = m.you; room.state.set(m.you, {}); ok(room); }
        else if(m.t === 'all' && m.peers){
          const joined = [], left = [];
          for(const id of Array.from(room.state.keys())){ if(id !== room.id && !(id in m.peers)){ room.state.delete(id); left.push({peer:id}); } }
          for(const id of Object.keys(m.peers)){
            if(id === room.id) continue;                       // my own entry stays local
            if(!room.state.has(id)) joined.push({peer:id});
            room.state.set(id, m.peers[id] || {});
          }
          room._fire(joined, left);
        }
      };
      dc.onclose = ()=>{ if(!room.closed && room.onClose) room.onClose(); };
    };
    pc.onconnectionstatechange = ()=>{ if(pc.connectionState === 'failed') bad(new Error('connection failed')); };
    await pc.setRemoteDescription({type:'offer', sdp:o.sdp});
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc);
    return {code: await encodeCode({t:'a', sdp: pc.localDescription.sdp}), ready};
  }
  leave(){
    this.closed = true; clearTimeout(this._t);
    this.conns.forEach(c=>{ try{ c.dc.close(); c.pc.close(); }catch(e){} }); this.conns.clear();
    if(this.hostPc){ try{ this.hostPc.close(); }catch(e){} }
    return Promise.resolve();
  }
}

/* ---- Quick room: 4-digit code through the free public PeerJS matchmaking server (needs internet; blocked inside the Claude preview) ---- */
const QUICK_PREFIX = 'nishf1-';
/* when the host page's content-security policy blocks the matchmaking server (Claude preview), fail fast instead of waiting */
let quickBlockedCb = null;
document.addEventListener('securitypolicyviolation', e=>{ if(/peerjs/i.test(e.blockedURI || '') && quickBlockedCb) quickBlockedCb(); });
class QuickRoom extends P2PRoom{
  _hostRegister(id, sendFn, closeFn){
    this.conns.set(id, {dc:{readyState:'open', send:sendFn, close:closeFn}, pc:{close(){}}});
    this.state.set(id, {});
    sendFn(JSON.stringify({t:'hello', you:id}));
    this._schedule(); this._fire([{peer:id}], []);
  }
  _hostMsg(id, data){
    let m; try{ m = JSON.parse(data); }catch(x){ return; }
    if(m.t === 'p' && m.patch && this.state.has(id)){ this.state.set(id, mergeP(this.state.get(id), m.patch)); this._schedule(); this._fire(); }
  }
  _hostDrop(id){
    if(this.conns.delete(id)){ this.state.delete(id); this._schedule(); this._fire([], [{peer:id}]); }
  }
  _guestMsg(data, onHello){
    let m; try{ m = JSON.parse(data); }catch(x){ return; }
    if(m.t === 'hello'){ this.id = m.you; this.state.set(m.you, {}); onHello(); }
    else if(m.t === 'all' && m.peers){
      const joined = [], left = [];
      for(const id of Array.from(this.state.keys())){ if(id !== this.id && !(id in m.peers)){ this.state.delete(id); left.push({peer:id}); } }
      for(const id of Object.keys(m.peers)){
        if(id === this.id) continue;
        if(!this.state.has(id)) joined.push({peer:id});
        this.state.set(id, m.peers[id] || {});
      }
      this._fire(joined, left);
    }
  }
  leave(){ try{ if(this.peer) this.peer.destroy(); }catch(e){} return super.leave(); }

  static hostRoom(){
    return new Promise((resolve, reject)=>{
      if(!window.Peer){ reject(new Error('nolib')); return; }
      let tries = 0;
      const attempt = ()=>{
        const code = String(1000 + Math.floor(Math.random()*9000));
        const peer = new Peer(QUICK_PREFIX + code), room = new QuickRoom(true);
        room.code = code; room.peer = peer;
        let opened = false;
        const timer = setTimeout(()=>{ if(!opened){ try{ peer.destroy(); }catch(e){} reject(new Error('timeout')); } }, 9000);
        peer.on('open', ()=>{ opened = true; quickBlockedCb = null; clearTimeout(timer); resolve(room); });
        quickBlockedCb = ()=>{ if(opened) return; clearTimeout(timer); quickBlockedCb = null; try{ peer.destroy(); }catch(e){} reject(new Error('blocked')); };
        peer.on('error', err=>{
          if(opened) return;
          clearTimeout(timer); try{ peer.destroy(); }catch(e){}
          if(err && err.type === 'unavailable-id' && ++tries < 6) attempt(); else reject(err);
        });
        peer.on('connection', conn=>{
          const id = 'g' + (room.nextId++);
          conn.on('open', ()=>room._hostRegister(id, s=>conn.send(s), ()=>conn.close()));
          conn.on('data', d=>room._hostMsg(id, d));
          conn.on('close', ()=>room._hostDrop(id));
          conn.on('error', ()=>room._hostDrop(id));
        });
      };
      attempt();
    });
  }
  static joinRoom(code){
    return new Promise((resolve, reject)=>{
      if(!window.Peer){ reject(new Error('nolib')); return; }
      const peer = new Peer(), room = new QuickRoom(false);
      room.peer = peer; room.code = code;
      let done = false;
      const fail = e=>{ if(done) return; done = true; clearTimeout(timer); try{ peer.destroy(); }catch(x){} reject(e); };
      const timer = setTimeout(()=>fail(new Error('timeout')), 12000);
      peer.on('error', fail);
      quickBlockedCb = ()=>{ quickBlockedCb = null; fail(new Error('blocked')); };
      peer.on('open', ()=>{
        const conn = peer.connect(QUICK_PREFIX + code, {reliable:true, serialization:'json'});
        room.hostDc = {get readyState(){ return conn.open ? 'open' : 'closed'; }, send: s=>conn.send(s), close: ()=>conn.close()};
        conn.on('data', d=>room._guestMsg(d, ()=>{ if(!done){ done = true; clearTimeout(timer); resolve(room); } }));
        conn.on('close', ()=>{ if(!room.closed && room.onClose) room.onClose(); });
        conn.on('error', fail);
      });
    });
  }
}
function quickErr(e){
  if(e && e.message === 'nolib') return 'Quick room could not load (no internet?). Try More options, or reload.';
  if(e && e.type === 'peer-unavailable') return 'No room with that code. Check the 4 digits.';
  return 'Could not reach the matchmaking server. This is blocked inside the Claude preview; open the exported copy, or use More options.';
}
async function quickHost(){
  myNick = nickVal();
  if(roomCap){ await joinRoom(String(1000 + Math.floor(Math.random()*9000))); return; }      // inside Claude: invited people use a Claude room
  lbMsg('Creating room…');
  try{ const room = await QuickRoom.hostRoom(); enterRoom(room, room.code); }
  catch(e){
    codeHost();                                                                              // no server reachable: fall back to a copy-paste room
    lbMsg('4-digit rooms are not available in this view, so this is a copy-paste room. Tap Invite a friend below and send them the code.');
  }
}
async function quickJoin(){
  const code = document.getElementById('quickIn').value.replace(/\D/g,'').slice(0,4);
  if(code.length < 4){ lbMsg('Enter the 4-digit code.'); return; }
  myNick = nickVal();
  if(roomCap){ await joinRoom(code); return; }
  lbMsg('Joining…');
  try{
    const room = await QuickRoom.joinRoom(code);
    room.onClose = ()=>{ if(curRoom === room) showMenu(); };
    enterRoom(room, code);
  }catch(e){
    if(e && e.type === 'peer-unavailable'){ lbMsg(quickErr(e)); return; }
    codeJoining = true; openLobby();                                                         // no server reachable: use the copy-paste join
    lbMsg('4-digit rooms are not available in this view. Ask the host for their copy-paste invite code and paste it here.');
  }
}

const nickVal = () => (document.getElementById('nickIn').value || '').trim().slice(0,10) || username || ('Racer' + (10 + Math.floor(Math.random()*90)));
function enterRoom(room, label){
  curRoom = room; codeJoining = false;
  unsubs.push(room.onPeers(onRoomPeers));
  room.presence({n: myNick}).catch(()=>{});
  document.getElementById('roomCodeTxt').textContent = label;
  openLobby();
}
function copyText(el){
  el.focus(); el.select();
  try{ if(navigator.clipboard) navigator.clipboard.writeText(el.value).catch(()=>document.execCommand('copy')); else document.execCommand('copy'); }catch(e){}
  lbMsg('Code copied. (If not, long-press the box and copy.)');
}
function shareText(t){
  if(navigator.share) navigator.share({text: t}).catch(()=>{});
  else lbMsg('Sharing is not available here. Use Copy instead.');
}
function codeHost(){
  if(!window.RTCPeerConnection){ lbMsg('This browser does not support code matches.'); return; }
  myNick = nickVal();
  enterRoom(new P2PRoom(true), 'CODE MATCH');
}
async function makeInvite(){
  const btn = document.getElementById('btnInvite');
  btn.disabled = true; lbMsg('Creating code…');
  try{
    pendingInv = await curRoom.createInvite();
    document.getElementById('inviteOut').value = pendingInv.code;
    document.getElementById('replyIn').value = '';
    document.getElementById('inviteArea').style.display = 'block';
    lbMsg('');
  }catch(e){ lbMsg('Could not create a code. Try again.'); }
  btn.disabled = false;
}
async function acceptReply(){
  if(!pendingInv) return;
  try{
    await pendingInv.accept(document.getElementById('replyIn').value);
    lbMsg('Connecting friend…');
    setTimeout(()=>{ document.getElementById('inviteArea').style.display = 'none'; lbMsg(''); }, 2500);
  }catch(e){ lbMsg('That reply code is not valid. Check you pasted all of it.'); }
}
async function makeReply(){
  if(!window.RTCPeerConnection){ lbMsg('This browser does not support code matches.'); return; }
  myNick = nickVal();
  lbMsg('Creating your reply code…');
  try{
    const g = await P2PRoom.guestAnswer(document.getElementById('offerIn').value);
    document.getElementById('replyOut').value = g.code;
    document.getElementById('replyArea').style.display = 'block';
    lbMsg('');
    g.ready.then(room=>{
      room.onClose = ()=>{ if(curRoom === room){ showMenu(); } };
      enterRoom(room, 'CODE MATCH');
    }).catch(()=>lbMsg('Could not connect. Ask the host for a fresh code.'));
  }catch(e){ lbMsg('That invite code is not valid. Check you pasted all of it.'); }
}

/* ================= Missions ================= */
const MISSIONS = [
  // ---- Race ----
  {group:'Race', id:'podium',   icon:'🏆', title:'Podium Hunter',   desc:'Start 8th. Finish on the podium.',                                          slot:7, laps:3, solo:false, metric:'pos',   low:true,  t:[5,3,1]},
  {group:'Race', id:'pole',     icon:'🥇', title:'Pole to Flag',    desc:'Start from pole position and win the race.',                                slot:0, laps:3, solo:false, metric:'pos',   low:true,  t:[3,2,1]},
  {group:'Race', id:'mid',      icon:'🚦', title:'Midfield Fighter',desc:'Start 5th and climb onto the podium.',                                      slot:4, laps:3, solo:false, metric:'pos',   low:true,  t:[4,2,1]},
  {group:'Race', id:'comeback', icon:'🔥', title:'Comeback',        desc:'Start dead last (10th) and fight your way forward.',                        slot:9, laps:3, solo:false, metric:'pos',   low:true,  t:[6,4,2]},
  {group:'Race', id:'sprint',   icon:'💨', title:'Sprint',          desc:'A one-lap dash from last place. No time to waste!',                         slot:9, laps:1, solo:false, metric:'pos',   low:true,  t:[6,4,2]},
  {group:'Race', id:'over',     icon:'🏁', title:'Overtaker',       desc:'Start last and make as many overtakes as you can (3 laps).',                slot:9, laps:3, solo:false, metric:'over',  low:false, t:[4,6,8]},
  {group:'Race', id:'frenzy',   icon:'🏎️', title:'Overtake Frenzy', desc:'One lap from the back of the grid: how many cars can you pass?',           slot:9, laps:1, solo:false, metric:'over',  low:false, t:[3,5,7]},
  {group:'Race', id:'marathon', icon:'🛣️', title:'Marathon',        desc:'Five long laps. Start 8th and stay sharp to the end.',                      slot:7, laps:5, solo:false, metric:'pos',   low:true,  t:[5,3,1]},
  {group:'Race', id:'unknown',  icon:'🗺️', title:'Unknown Circuit', desc:'A brand-new random circuit every time you try it.',                         slot:7, laps:3, solo:false, metric:'pos',   low:true,  t:[5,3,1], track:'random'},
  // ---- Skill ----
  {group:'Skill', id:'drift',   icon:'🌀', title:'Drift King',      desc:'Slide through the corners and collect drift time in a 3-lap race.',         slot:7, laps:3, solo:false, metric:'drift', low:false, t:[8,16,30]},
  {group:'Skill', id:'long',    icon:'🌪️', title:'Long Slide',      desc:'Hold ONE single drift as long as you can (2 solo laps).',                   slot:0, laps:2, solo:true,  metric:'longdrift', low:false, t:[2,3.5,5]},
  {group:'Skill', id:'clean',   icon:'✨', title:'Clean Racer',     desc:'Finish with as few contacts (cars or walls) as possible.',                  slot:7, laps:3, solo:false, metric:'clean', low:true,  t:[4,2,0]},
  {group:'Skill', id:'hard',    icon:'🥊', title:'Hard Racing',     desc:'Start last in a packed field. Keep the contacts down!',                     slot:9, laps:3, solo:false, metric:'clean', low:true,  t:[8,5,3]},
  {group:'Skill', id:'spotless',icon:'🧼', title:'Spotless Laps',   desc:'Three solo laps without touching a wall.',                                  slot:0, laps:3, solo:true,  metric:'clean', low:true,  t:[3,1,0]},
  {group:'Skill', id:'wings',   icon:'🦅', title:'Wing Wizard',     desc:'Four laps: use your wings as often as the rules allow (once per lap from lap 2).', slot:7, laps:4, solo:false, metric:'wings', low:false, t:[1,2,3]},
  // ---- Solo ----
  {group:'Solo', id:'attack',   icon:'⏱️', title:'Time Attack',     desc:'Alone on the track. Set your fastest lap (2 laps).',                        slot:0, laps:2, solo:true,  metric:'lap',   low:true,  t:[52,44,38]},
  {group:'Solo', id:'record',   icon:'🏅', title:'Lap Record',      desc:'Three solo laps. Only your very best lap counts.',                          slot:0, laps:3, solo:true,  metric:'lap',   low:true,  t:[48,41,36]},
  {group:'Solo', id:'trial',    icon:'⏲️', title:'Time Trial',      desc:'Three solo laps against the clock: total race time.',                       slot:0, laps:3, solo:true,  metric:'time',  low:true,  t:[140,124,112]},
  {group:'Solo', id:'flat',     icon:'🚀', title:'Flat Out',        desc:'Spend as much time as possible at full speed (3 solo laps).',               slot:0, laps:3, solo:true,  metric:'flat',  low:false, t:[50,70,90]},
  {group:'Solo', id:'speed',    icon:'⚡', title:'Speed Demon',     desc:'Reach the highest top speed in 2 solo laps. Use your wings!',               slot:0, laps:2, solo:true,  metric:'top',   low:false, t:[320,380,410]},
  {group:'Solo', id:'speed2',   icon:'🚄', title:'Terminal Velocity',desc:'3 solo laps, 3 chances to use the wings. Get the top speed.',              slot:0, laps:3, solo:true,  metric:'top',   low:false, t:[335,395,415]},
  {group:'Solo', id:'driftsolo',icon:'💫', title:'Drift Practice',  desc:'Two solo laps to rack up drift time with no traffic to worry about.',       slot:0, laps:2, solo:true,  metric:'drift', low:false, t:[6,12,20]},
];
const SESSIONS = [];                                          // the Session tab: its missions will be added here
let missionTab = null;                                          // null = just the two choices (Missions / Session); the list opens when you tap one
let mDrift = 0, mOver = 0, mContacts = 0, mTop = 0, mRank = 0, mHudTxt = '', mWings = 0, mCur = 0, mLong = 0, mFlat = 0;
const missionsEl = document.getElementById('missions'), missionHud = document.getElementById('missionHud');
let missionSave = {};
try{ missionSave = JSON.parse(localStorage.getItem('racer-missions') || '{}') || {}; }catch(e){ missionSave = {}; }
const STORY_CHAPTERS = [
  {group:'Story', id:'story_1', storyIndex:0, icon:'🏁', title:'A Place on the Grid', story:'You join the underfunded NISH GP team as its new driver. The first race starts from the back half of the grid. Show the team you belong here.', desc:'Make your first impression by climbing out of the midfield.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2]},
  {group:'Story', id:'story_2', storyIndex:1, icon:'🌧️', title:'Rain Line', story:'A sudden storm changes the weekend. Your crew sends you onto a new circuit in the wet. Bring the car home in the points.', desc:'Race a changing circuit in wet conditions.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2], track:'random', storyWx:'rain'},
  {group:'Story', id:'story_3', storyIndex:2, icon:'🌙', title:'Under the Floodlights', story:'The next round is a one-lap night sprint. Starting last, you have no time to wait for a perfect gap.', desc:'Fight through the field in a night sprint.', slot:9, laps:1, solo:false, metric:'pos', low:true, t:[7,5,3], storyWx:'night'},
  {group:'Story', id:'story_4', storyIndex:3, icon:'🛠️', title:'Earn Their Trust', story:'The team is impressed, but the mechanics need a clean finish to repair the car for the finale.', desc:'Finish the race with three or fewer contacts.', slot:4, laps:2, solo:false, metric:'clean', low:true, t:[6,3,1]},
  {group:'Story', id:'story_5', storyIndex:4, icon:'🏆', title:'The Title Decider', story:'One final race decides the title. Your teammate has brought NISH GP within reach of the trophy. Take the win.', desc:'Win the three-lap title decider.', slot:7, laps:3, solo:false, metric:'pos', low:true, t:[3,2,1]},
  {group:'Story', id:'story_6', storyIndex:5, icon:'🔧', title:'A New Era', story:'The title celebrations end at the factory. Team principal Maya Rao reveals a rebuilt car and asks you to lead NISH GP into a tougher championship.', desc:'Begin the next challenge with a strong finish.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2]},
  {group:'Story', id:'story_7', storyIndex:6, icon:'🌍', title:'Across the Coast', story:'The first flyaway round brings a fast new circuit and a packed grandstand. Rival team Vortex arrives with a quicker car. Stay calm and score points.', desc:'Race the new circuit and finish in the points.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2], track:'random'},
  {group:'Story', id:'story_8', storyIndex:7, icon:'🤝', title:'The Teammate Deal', story:'Your teammate asks for help after a difficult qualifying session. The team agrees: race hard, but bring both NISH cars home safely.', desc:'Keep the race clean while moving forward.', slot:7, laps:2, solo:false, metric:'clean', low:true, t:[6,3,1]},
  {group:'Story', id:'story_9', storyIndex:8, icon:'🌧️', title:'Storm Warning', story:'Rain arrives just before the lights. Maya trusts your call on the wet line. Pass the Vortex cars and keep the team in the championship fight.', desc:'Take on a wet race and climb the field.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2], storyWx:'rain'},
  {group:'Story', id:'story_10', storyIndex:9, icon:'🏆', title:'The Comeback Cup', story:'NISH GP is only a few points behind Vortex. Your teammate has done their part. Win the final race and bring the cup back to the factory.', desc:'Win the championship decider.', slot:7, laps:3, solo:false, metric:'pos', low:true, t:[3,2,1]},
  {group:'Story', id:'story_11', storyIndex:10, icon:'⭐', title:'Champions on the Grid', story:'A championship win changes everything. New sponsors arrive, the garage grows, and the paddock now expects NISH GP to defend its title.', desc:'Open the defense with a points finish.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2]},
  {group:'Story', id:'story_12', storyIndex:11, icon:'🌙', title:'Night Shift', story:'The title defense reaches a floodlit street circuit. Vortex has a new lead driver, and the narrow corners leave no room for a rushed move.', desc:'Fight through the field in a night sprint.', slot:9, laps:1, solo:false, metric:'pos', low:true, t:[7,5,3], storyWx:'night'},
  {group:'Story', id:'story_13', storyIndex:12, icon:'🛠️', title:'The Long Repair', story:'A tough weekend leaves the crew rebuilding the car between sessions. They ask you to protect the equipment and bring home a clean result.', desc:'Finish with three or fewer contacts.', slot:4, laps:2, solo:false, metric:'clean', low:true, t:[6,3,1]},
  {group:'Story', id:'story_14', storyIndex:13, icon:'⚡', title:'One Point Apart', story:'The points table is tight with one race remaining. Your teammate is right beside you in the standings. The team gives both drivers the same message: earn it on track.', desc:'Make up ground in the penultimate round.', slot:7, laps:2, solo:false, metric:'pos', low:true, t:[6,4,2], storyWx:'rain'},
  {group:'Story', id:'story_15', storyIndex:14, icon:'👑', title:'Legacy at NISH GP', story:'The final lights come on for the biggest race of your career. You began as a rookie fighting for a seat; now the whole team is looking to you. Win the title and decide what comes next.', desc:'Win the career finale.', slot:7, laps:3, solo:false, metric:'pos', low:true, t:[3,2,1]}
];
let storySave = {stars:{}, career:null};
try{ storySave = JSON.parse(localStorage.getItem('racer-story') || 'null') || storySave; storySave.stars = storySave.stars || {}; storySave.career = storySave.career || null; }catch(e){}
let activeStoryChapter = -1;
let storyCareerActive = false, storyView = 'home';
function storyUnlocked(i){ return i === 0 || (storySave.stars[STORY_CHAPTERS[i-1].id] || 0) > 0; }
function saveStory(){ try{ localStorage.setItem('racer-story', JSON.stringify(storySave)); }catch(e){} }
const STORY_OWNERS = ['Kavya Menon','Arjun Sen','Meera Nair','Dev Shah','Leena Das'];
function renderStoryMode(){
  const ml=document.getElementById('mList'), mt=document.getElementById('mTotal');
  if(storyView==='teams'){
    mt.textContent='Choose your team · Driver: '+(username || 'YOU');
    ml.innerHTML='<div class="mcard"><div class="mt">Choose your World Cup team</div><div class="md">Your username is your driver. Each team has a different average car rating.</div></div>'+SESSION_TEAMS.map((t,i)=>'<div class="mcard"><div class="mt"><span>'+dot(i)+teamNames[i]+'</span><span class="stars">'+t.rating+'.0 / 5</span></div><div class="md">Average team rating · '+t.rating+' / 5<br>Car pace bonus · '+(t.bonus>=0?'+':'')+Math.round(t.bonus*100)+'%</div><button data-story-team="'+i+'">Choose '+esc(teamNames[i])+'</button></div>').join('')+'<button class="mBack" style="position:static;margin-top:8px" data-story-action="back">← Story Mode</button>';
    return;
  }
  if(storyView==='owner'){
    const c=storySave.career, hero=esc(c.pname), team=teamNames[c.team], owner=esc(c.owner), avg=SESSION_TEAMS[c.team].rating;
    mt.textContent='Your driver · '+hero+' · '+team+' · average rating '+avg+'/5';
    ml.innerHTML='<div class="mcard"><div class="mt">🏁 Welcome to '+esc(team)+'</div><div class="md" style="color:#ffcc66;font-weight:800">Team owner '+owner+' says:</div><div class="md">“'+hero+', I’m trusting you with our World Cup campaign. Our team rating is '+avg+'/5. Score points in every race and we can fight for the trophy together.”</div><div class="md" style="color:#b8e8ff">'+hero+': “I’m ready. I’ll give this team everything and race for the World Cup.”</div></div><button class="big" data-story-action="start-race">🏎️ Start the World Cup</button><button class="mBack" style="position:static;margin-top:8px" data-story-action="back">← Change team</button>';
    return;
  }
  const c=storySave.career, complete=!!(c && c.done);
  mt.textContent=c ? (complete ? 'World Cup complete · '+teamNames[c.team] : teamNames[c.team]+' · Race '+(c.round+1)+' of '+SESSION_ROUNDS+' · '+(c.pts.player||0)+' points') : 'Your username becomes the driver in a connected World Cup story.';
  ml.innerHTML='<button class="big" data-story-action="continue">▶ Continue Story<small>'+(c ? (complete ? 'Return to your World Cup result' : 'Resume with '+teamNames[c.team]) : 'Start or resume your career')+'</small></button><button class="big alt" data-story-action="new">✦ New Story<small>Choose a team and start a new World Cup</small></button>';
}
const fmtM = (m, v)=>{
  switch(m.metric){
    case 'pos': return 'P' + v;
    case 'lap': case 'drift': case 'longdrift': case 'flat': return Number(v).toFixed(1) + ' s';
    case 'time': return v >= 60 ? Math.floor(v/60) + ':' + String(Math.round(v%60)).padStart(2,'0') : Math.round(v) + ' s';
    case 'top': return Math.round(v) + ' km/h';
    case 'clean': return v + (v === 1 ? ' contact' : ' contacts');
    case 'wings': return v + (v === 1 ? ' use' : ' uses');
    default: return String(v);
  }
};
const goalTxt = m => m.t.map((th,i)=>'★'.repeat(i+1) + ' ' + (m.low ? (m.metric==='pos' ? 'P' + th + ' or better' : '≤ ' + fmtM(m, th)) : '≥ ' + fmtM(m, th))).join('  ·  ');
const starsFor = (m, v)=> m.t.filter(th=>m.low ? v <= th : v >= th).length;
function bestLapNow(){
  let b = Infinity;
  for(let i=1;i<lapMarks.length;i++) b = Math.min(b, (lapMarks[i] - lapMarks[i-1])/60);
  return b;
}
function missionValue(m, pos){
  switch(m.metric){
    case 'pos': return pos;
    case 'lap': return bestLapNow();
    case 'drift': return mDrift/60;
    case 'longdrift': return mLong/60;
    case 'flat': return mFlat/60;
    case 'time': return lapMarks.length > LAPS ? lapMarks[LAPS]/60 : raceFrames/60;
    case 'wings': return mWings;
    case 'over': return mOver;
    case 'clean': return mContacts;
    default: return mTop;
  }
}
function updateMissionHud(rank){
  if(!mission){ missionHud.style.display = 'none'; return; }
  const m = mission;
  let v = m.metric==='pos' ? rank : missionValue(m, rank);
  if(m.metric==='lap' && !isFinite(v)) v = null;
  const have = v === null ? 0 : starsFor(m, v), next = have >= 3 ? null : m.t[have];
  const nowTxt = v === null ? '–' : fmtM(m, v);
  const running = (m.metric === 'time' || m.metric === 'clean');                       // these count up while you race, so show the gold target
  const goal = running ? '★★★: ≤ ' + fmtM(m, m.t[2]) : (next === null ? '★★★ done!' : 'next ★: ' + (m.low ? (m.metric==='pos' ? 'P' + next : '≤ ' + fmtM(m, next)) : '≥ ' + fmtM(m, next)));
  const txt = m.icon + ' ' + m.title + '<br>' + nowTxt + ' · ' + goal;
  if(txt !== mHudTxt){ mHudTxt = txt; missionHud.innerHTML = txt; }
  missionHud.style.display = 'block';
}
function trackMission(racing, rank){
  if(!racing) return;
  if(driftAmt > 0.25){ mDrift++; mCur++; if(mCur > mLong) mLong = mCur; } else mCur = 0;      // total drift time, and the longest single drift
  if(speed >= 0.56) mFlat++;                                                                    // time at (almost) full speed
  mTop = Math.max(mTop, kmh(speed));
  if(mRank === 0) mRank = rank; else { if(rank < mRank) mOver += mRank - rank; mRank = rank; }
  updateMissionHud(rank);
}
function renderMissions(){
  document.querySelector('#missions .mWrap h2').textContent = missionTab === 'story' ? '🎬 Story Mode' : '🎮 Other Modes';
  document.querySelector('.mTabs').style.display = missionTab === null || missionTab === 'story' ? 'none' : 'flex';
  let total = 0, prev = '';
  if(missionTab === null){                                         // first screen: only the two choices
    const done = MISSIONS.reduce((a,m)=>a + ((missionSave[m.id] || {stars:0}).stars), 0);
    document.getElementById('mTotal').textContent = done + ' / ' + (MISSIONS.length*3) + ' mission stars';
    document.getElementById('mList').innerHTML = '<button class="big" data-go="missions">🎯 Missions<small>22 missions · collect stars</small></button>' +
      '<button class="big alt" data-go="story">🎬 Story Mode<small>Choose a team · race for the World Cup</small></button>' +
      '<button class="big alt" data-go="online">🌐 Online 1v1<small>Create a room or join with a code</small></button>';
    return;
  }
  if(missionTab === 'story'){
    renderStoryMode();
    return;
  }
  if(missionTab === 'session'){ renderSession(); return; }
  const list = missionTab === 'session' ? SESSIONS : MISSIONS;
  if(!list.length){
    document.getElementById('mTotal').textContent = '🗓️ Session';
    document.getElementById('mList').innerHTML = '<div class="mcard"><div class="md" style="text-align:center;margin:10px 0">🗓️ No session missions yet.<br>New ones are coming soon!</div></div>';
    return;
  }
  const html = list.map(m=>{
    const sv = missionSave[m.id] || {stars:0, best:null}; total += sv.stars;
    const head = m.group !== prev ? '<div class="mgroup">' + (m.group === 'Race' ? '🏁 Races' : m.group === 'Skill' ? '🎯 Skill challenges' : '⏱️ Solo runs') + '</div>' : '';
    prev = m.group;
    return head + '<div class="mcard"><div class="mt"><span>' + m.icon + ' ' + esc(m.title) + '</span><span class="stars">' + '★'.repeat(sv.stars) + '<span style="opacity:.3">' + '★'.repeat(3 - sv.stars) + '</span></span></div>' +
      '<div class="md">' + esc(m.desc) + '</div><div class="mg">' + m.laps + (m.laps === 1 ? ' lap' : ' laps') + (m.solo ? ' · solo' : ' · vs 9 rivals') + '<br>' + goalTxt(m) + (sv.best !== null ? '<br>Your best: ' + fmtM(m, sv.best) : '') + '</div>' +
      '<button data-mid="' + m.id + '">' + (sv.stars ? 'Play again' : 'Start mission') + '</button></div>';
  }).join('');
  document.getElementById('mList').innerHTML = html;
  document.getElementById('mTotal').textContent = total + ' / ' + (list.length*3) + ' stars';
}
function showStoryIntro(i){
  const m=STORY_CHAPTERS[i]; if(!m) return;
  missionsEl.style.display='none'; overlay.className='board';
  overlay.innerHTML='<div class="storyFilm"><div class="storyKicker">NISH GP · THE STORY CONTINUES</div><div class="storyHero"><div class="storyHeroPortrait" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M7 60c2-12 12-18 25-18s23 6 25 18" fill="#d72b32"/><path d="M13 32c0-16 8-26 19-26s19 10 19 26l-5 12H18z" fill="#f0eee8"/><path d="M14 29h36l-3 12H17z" fill="#101820"/><path d="M22 12l7-5-5 15h-6zM41 8l5 8-3 4h-8z" fill="#d72b32"/><path d="M27 46h10l4 14H23z" fill="#20242b"/></svg></div><div><span class="storyHeroLabel">YOUR DRIVER</span><span class="storyHeroName">NISH GP ROOKIE</span></div></div><div class="storyEmblem">'+m.icon+'</div><h2>'+esc(m.title)+'</h2><p class="storyNarration">'+esc(m.story)+'</p><div class="storyMeta">'+m.laps+(m.laps===1?' lap':' laps')+' · '+(m.storyWx==='rain'?'Wet circuit':m.storyWx==='night'?'Night race':'Grand Prix')+'</div><button id="storyLaunch">CONTINUE TO THE GRID ▶</button><button id="storyBack" class="storyBack">Back to Story Mode</button></div>';
  overlay.style.display='flex';
  document.getElementById('storyLaunch').addEventListener('click', ()=>{ overlay.style.display='none'; missionsEl.style.display='flex'; startMission(m); });
  document.getElementById('storyBack').addEventListener('click', ()=>{ overlay.style.display='none'; missionsEl.style.display='flex'; missionTab='story'; renderMissions(); });
}
function continueStory(){
  const career=storySave.career;
  if(!career){ storyView='teams'; renderMissions(); return; }
  session=JSON.parse(JSON.stringify(career)); curCup=1; storyCareerActive=true;
  if(session.done){ showStoryEnding(); return; }
  startSeasonRace();
}
function newStory(){
  if(storySave.career && !window.confirm('Start a new story? This resets your current World Cup progress.')) return;
  storyView='teams'; renderMissions();
}
function chooseStoryTeam(team){
  const t=SESSION_TEAMS[team]; if(!t) return;
  session={v:3,cup:1,team,fresh:false,pname:username||'YOU',round:0,pts:{},last:{},hist:[],done:false,champ:null,coinsEarned:0,owner:STORY_OWNERS[team],seeds:Array.from({length:SESSION_ROUNDS},()=>Math.floor(Math.random()*4294967296))};
  storySave.career=session; storyCareerActive=true; storyView='owner'; saveStory(); renderMissions();
}
function restartStoryCup(){
  const old=storySave.career; if(!old) return;
  session={v:3,cup:1,team:old.team,fresh:false,pname:old.pname,round:0,pts:{},last:{},hist:[],done:false,champ:null,coinsEarned:0,owner:old.owner,seeds:Array.from({length:SESSION_ROUNDS},()=>Math.floor(Math.random()*4294967296))};
  storySave.career=session; storyCareerActive=true; storyView='owner'; saveStory(); overlay.style.display='none'; renderMissions(); missionsEl.style.display='flex';
}
function showStoryEnding(){
  const c=storySave.career; if(!c || !c.done) return;
  const won=c.champ && c.champ.driverId==='player';
  overlay.className='board'; overlay.innerHTML='<div class="storyFilm"><div class="storyKicker">NISH GP WORLD CUP</div><div class="storyEmblem">'+(won?'🏆':'🏁')+'</div><h2>'+(won?'WORLD CUP CHAMPION':'WORLD CUP FINISH')+'</h2><p class="storyNarration">'+(won ? esc(c.pname)+' and '+esc(teamNames[c.team])+' have won the World Cup. Team owner '+esc(c.owner)+' lifts the trophy with you after ten races of hard work.' : esc(c.champ.driver)+' won the World Cup this time. Team owner '+esc(c.owner)+' thanks '+esc(c.pname)+' and promises the team will return stronger.')+'</p><div class="storyMeta">'+esc(teamNames[c.team])+' · average team rating '+SESSION_TEAMS[c.team].rating+'/5</div><button id="storyEndBack">STORY MODE</button></div>';
  overlay.style.display='flex';
  document.getElementById('storyEndBack').addEventListener('click',()=>{ overlay.style.display='none'; openStoryMode(); });
}
function openMissions(){
  menuEl.style.display = 'none'; lobbyEl.style.display = 'none'; overlay.style.display = 'none';
  missionTab = null; document.getElementById('tabMissions').classList.remove('on'); document.getElementById('tabSession').classList.remove('on');
  renderMissions(); missionsEl.style.display = 'flex';
}
function openStoryMode(){
  menuEl.style.display = 'none'; lobbyEl.style.display = 'none'; overlay.style.display = 'none';
  storyView='home'; storyCareerActive=false; missionTab = 'story'; renderMissions(); missionsEl.style.display = 'flex';
}
function startMission(m){ if(gateSetup(startMission, [m])) return;
  activeStoryChapter = Number.isInteger(m.storyIndex) ? m.storyIndex : -1;
  storyWxOverride = m.storyWx || null;
  mission = m; mode = 'single'; soloRace = !!m.solo; seasonRace = false; seasonGrid = null;                                         // (missions always use the classic track)
  PLAYER_SLOT = m.slot; PLAYER_TEAM = Math.floor(m.slot/2); RACE_N = m.solo ? 1 : NUM_CARS; LAPS = m.laps;
  mDrift = 0; mOver = 0; mContacts = 0; mTop = 0; mRank = 0; mHudTxt = ''; mWings = 0; mCur = 0; mLong = 0; mFlat = 0;
  missionsEl.style.display = 'none';
  buildTrack(undefined, m.track === 'random' ? 'random' : 'classic', false);
  beginRace();
  updateMissionHud(0);
}
function missionResult(pos){
  const m = mission, v = missionValue(m, pos), st = isFinite(v) ? starsFor(m, v) : 0;
  const prev = missionSave[m.id] || {stars:0, best:null};
  const better = prev.best === null || (m.low ? v < prev.best : v > prev.best);
  missionSave[m.id] = {stars:Math.max(prev.stars, st), best: (isFinite(v) && better) ? v : prev.best};
  try{ localStorage.setItem('racer-missions', JSON.stringify(missionSave)); }catch(e){}
  const earn = st*15 + Math.max(0, st - prev.stars)*50;                       // coins: 15 per star every time, +50 for each NEW star
  garage.coins += earn; saveGarage();
  if(activeStoryChapter >= 0){
    const i = activeStoryChapter, oldStars = storySave.stars[m.id] || 0;
    storySave.stars[m.id] = Math.max(oldStars, st); saveStory();
    activeStoryChapter = -1; storyWxOverride = null;
    const next = STORY_CHAPTERS[i+1];
    let storyResult = '<div class="res"><h2>' + m.icon + ' ' + esc(m.title) + '</h2>' +
      '<p class="sub2">' + (st ? (next ? 'Race complete — the story continues.' : st === 3 ? 'You brought NISH GP to the top!' : 'Career finale reached. Replay it and take P1 for the title.') : 'Race not complete yet — give it another try.') + '</p>' +
      '<p style="text-align:center;font-size:2rem;margin:4px 0;color:#ffcc33;letter-spacing:.1em">' + '★'.repeat(st) + '<span style="opacity:.25">' + '★'.repeat(3-st) + '</span></p>' +
      '<p class="sub2">Your result: <b>' + (isFinite(v) ? fmtM(m,v) : '–') + '</b></p>';
    if(st && next) storyResult += '<button class="primary" id="storyNext">Continue Story ▶</button>';
    if(!st || (!next && st < 3)) storyResult += '<button class="primary" id="storyRetry">Retry race</button>';
    storyResult += '<button class="primary" id="storyList" style="background:#fff">Story Mode</button><button class="primary" id="storyMenu" style="background:#fff">Main menu</button></div>';
    overlay.className = 'board'; overlay.innerHTML = storyResult; overlay.style.display = 'flex';
    const nextBtn = document.getElementById('storyNext'); if(nextBtn) nextBtn.addEventListener('click', ()=>showStoryIntro(i+1));
    const retryBtn = document.getElementById('storyRetry'); if(retryBtn) retryBtn.addEventListener('click', ()=>startMission(m));
    document.getElementById('storyList').addEventListener('click', ()=>{ showMenu(); openStoryMode(); });
    document.getElementById('storyMenu').addEventListener('click', showMenu);
    return;
  }
  let h = '<div class="res"><h2>' + m.icon + ' ' + esc(m.title) + '</h2>';
  h += '<p class="sub2">' + (st === 3 ? '🌟 Perfect! All three stars' : st > 0 ? 'Mission complete' : 'Not enough this time') + '</p>';
  h += '<p style="text-align:center;font-size:2rem;margin:4px 0;color:#ffcc33;letter-spacing:.1em">' + '★'.repeat(st) + '<span style="opacity:.25">' + '★'.repeat(3 - st) + '</span></p>';
  h += '<p class="sub2">Your result: <b>' + (isFinite(v) ? fmtM(m, v) : '–') + '</b></p>';
  h += '<table>' + m.t.map((th,i)=>'<tr class="' + (i < st ? 'top' : '') + '"><td>' + '★'.repeat(i+1) + '</td><td>' + (m.low ? (m.metric==='pos' ? 'P' + th + ' or better' : '≤ ' + fmtM(m, th)) : '≥ ' + fmtM(m, th)) + '</td></tr>').join('') + '</table>';
  h += '<button class="primary" id="mRetry">Retry</button><button class="primary" id="mGarage" style="background:#ffcc33">🔧 Garage</button><button class="primary" id="mList2" style="background:#fff">All missions</button><button class="primary" id="mMenu" style="background:#fff">Main menu</button></div>';
  overlay.className = 'board'; overlay.innerHTML = h; overlay.style.display = 'flex';
  document.getElementById('mRetry').addEventListener('click', ()=>startMission(m));
  document.getElementById('mGarage').addEventListener('click', ()=>{ showMenu(); openGarage(); });
  document.getElementById('mList2').addEventListener('click', ()=>{ const t = missionTab; showMenu(); openMissions(); setMissionTab(t); });
  document.getElementById('mMenu').addEventListener('click', showMenu);
}

/* ================= Garage: spend mission coins on the car (Play Single + Missions only) ================= */
let garage = {coins:0, up:{speed:0, accel:0, wings:0, handling:0}, color:null, tyres:{owned:['std'], eq:'std'}};
try{ const g = JSON.parse(localStorage.getItem('racer-garage') || 'null'); if(g) garage = {coins: g.coins || 0, up: Object.assign({speed:0, accel:0, wings:0, handling:0}, g.up || {}), color: (typeof g.color === 'number') ? g.color : null, tyres: Object.assign({owned:['std'], eq:'std'}, g.tyres || {})}; }catch(e){}
const coinChip = document.getElementById('coinChip'), garageEl = document.getElementById('garage');
function paintCoins(){}
function saveGarage(){ try{ localStorage.setItem('racer-garage', JSON.stringify(garage)); }catch(e){} paintCoins(); }
const lvl = k => 0;                    // Room Match: everybody drives the standard car
const TYRES = [
  {id:'std',   name:'Standard tyres', ring:'#fdd835', cost:0, top:0,     acc:0,     grip:0,     steer:0,    desc:'Balanced: medium pick-up, medium top speed.'},
  {id:'soft',  name:'Soft tyres',     ring:'#e53935', cost:0, top:-0.05, acc:0.40,  grip:0.04,  steer:0.02, desc:'Very fast pick-up, but a lower top speed.'},
  {id:'hard',  name:'Hard tyres',     ring:'#f2f2f2', cost:0, top:0.08,  acc:-0.15, grip:-0.02, steer:0,    desc:'Highest top speed, slower pick-up.'},
  {id:'drift', name:'Drift tyres',    ring:'#00d2be', cost:0, top:0,     acc:0.05,  grip:-0.10, steer:0.10, desc:'Braking does not slow you down - the car slides instead. Medium pick-up and top speed.'},
  {id:'pro',   name:'Pro slicks',     ring:'#8b3df0', cost:0, top:0.02,  acc:0.10,  grip:0.03,  steer:0.03, desc:'Balanced all-round: good pick-up, good top speed, good grip.'},
];
const tyreDef = () => mode === 'single' ? (TYRES.find(t=>t.id === garage.tyres.eq) || TYRES[0]) : TYRES[0];     // no tyre bonus in Room Match
const PAINTS = ['#e10600','#ff8700','#ffd400','#2a9d4a','#00d2be','#1e41ff','#8b3df0','#ff4fa3','#f2f2f2','#c0c4cc','#2b2b30'];
const playerPaint = () => (mode === 'single' && garage.color !== null) ? garage.color : teamColors[PLAYER_TEAM];
const seasonBonus = () => seasonRace ? SESSION_TEAMS[PLAYER_TEAM].bonus : 0;               // a better team means a better car
const vmaxP = () => VMAX_PLAYER*(1 + 0.04*lvl('speed') + tyreDef().top + seasonBonus() + setupTop());                         // top speed: +4% per level
const accelMul = () => 1 + 0.18*lvl('accel') + tyreDef().acc + seasonBonus()*2;                                    // acceleration: +18% per level
const wingMul = () => 1.24 + 0.03*lvl('wings');                                  // wings: stronger boost...
const wingDur = () => WING_DUR + 60*lvl('wings');                                // ...and 1 s longer per level
const UP_COST = [0, 0, 0, 0, 0];
const UPGRADES = [
  {k:'speed',    icon:'🚀', name:'Top Speed',             now:l=>'Top speed ' + Math.round(336*(1 + 0.04*l)) + ' km/h (+' + 4*l + '%)'},
  {k:'accel',    icon:'⚡', name:'Acceleration & Launch', now:l=>'Pick-up +' + 18*l + '% · you leave the grid at ' + Math.round(0.02*l*580) + ' km/h'},
  {k:'wings',    icon:'🦅', name:'Wings',                 now:l=>'Wings last ' + (5 + l) + ' s · boost +' + Math.round((1.24 + 0.03*l - 1)*100) + '% top speed'},
  {k:'handling', icon:'🎯', name:'Handling',              now:l=>'Steering +' + 7*l + '% · tyres grip more (+' + l*9 + '%)'},
];
function refreshPreview(){ if(state === 'idle'){ resetGame(); snapCamera(); drawMap(); renderer.render(scene, camera); } }
function setPaint(col){
  garage.color = col === 'team' ? null : parseInt(col.slice(1), 16);
  saveGarage(); renderGarage(); refreshPreview();
}
function tyreAction(id){                                            // buy (and fit) a tyre, or fit one you own
  const t = TYRES.find(x=>x.id === id); if(!t) return;
  if(garage.tyres.owned.includes(id)) garage.tyres.eq = id;
  else if(garage.coins >= t.cost){ garage.coins -= t.cost; garage.tyres.owned.push(id); garage.tyres.eq = id; }
  else return;
  saveGarage(); renderGarage(); refreshPreview();
}
function renderGarage(){
  document.getElementById('gCoins').textContent = '';
  let h = UPGRADES.map(u=>{
    const l = garage.up[u.k] || 0, max = l >= 5, cost = UP_COST[l], can = !max && garage.coins >= cost;
    return '<div class="mcard"><div class="mt"><span>' + u.icon + ' ' + u.name + '</span><span class="stars">' + '■'.repeat(l) + '<span style="opacity:.3">' + '■'.repeat(5 - l) + '</span></span></div>' +
      '<div class="md">' + u.now(l) + (max ? '' : '<br><span style="color:#9aa">Next level: ' + u.now(l + 1) + '</span>') + '</div>' +
      '<button data-up="' + u.k + '"' + (can ? '' : ' disabled') + '>' + (max ? 'MAX LEVEL' : 'Upgrade') + '</button></div>';
  }).join('');
  h += '<div class="mgroup">🎨 Car paint (free)</div><div class="swbox">';
  h += '<button class="sw' + (garage.color === null ? ' sel' : '') + '" data-col="team" style="background:' + hexCol(teamColors[PLAYER_TEAM]) + '">TEAM</button>';
  h += PAINTS.map(c=>'<button class="sw' + (garage.color !== null && garage.color === parseInt(c.slice(1),16) ? ' sel' : '') + '" data-col="' + c + '" style="background:' + c + '"></button>').join('');
  h += '</div><p class="mSub2">Used in Play Single and Missions. Room Match keeps your team colour.</p>';
  h += '<div class="mgroup">🛞 Tyres</div>' + TYRES.map(t=>{
    const own = garage.tyres.owned.includes(t.id), eq = garage.tyres.eq === t.id, can = own || garage.coins >= t.cost;
    return '<div class="mcard"><div class="mt"><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;border:3px solid ' + t.ring + ';margin-right:6px"></span>' + t.name + '</span><span class="stars">' + (eq ? 'FITTED' : own ? 'OWNED' : '') + '</span></div>' +
      '<div class="md">' + t.desc + '</div>' +
      '<div class="mg">Top speed ' + (t.top >= 0 ? '+' : '') + Math.round(t.top*100) + '% · Pick-up ' + (t.acc >= 0 ? '+' : '') + Math.round(t.acc*100) + '% · Grip ' + (t.grip >= 0 ? '+' : '') + Math.round(t.grip*300) + '% · Steering ' + (t.steer >= 0 ? '+' : '') + Math.round(t.steer*100) + '%</div>' +
      '<button data-tyre="' + t.id + '"' + ((can && !eq) ? '' : ' disabled') + '>' + (eq ? 'Fitted' : 'Fit these tyres') + '</button></div>';
  }).join('');
  document.getElementById('gList').innerHTML = h;
}
function buyUpgrade(k){
  const l = garage.up[k] || 0;
  if(l >= 5 || garage.coins < UP_COST[l]) return false;
  garage.coins -= UP_COST[l]; garage.up[k] = l + 1; saveGarage(); renderGarage(); return true;
}
/* ---- car setup: wing balance, aero balance, brake balance, tyres ---- */
const SETUP_DEF = {wing:50, aero:50, brake:56};
let setup = Object.assign({}, SETUP_DEF); try{ Object.assign(setup, JSON.parse(localStorage.getItem('racer-setup') || '{}')); }catch(e){}
const saveSetup = ()=>{ try{ localStorage.setItem('racer-setup', JSON.stringify(setup)); }catch(e){} };
const setupOn = () => mode === 'single';                                               // Room Match stays equal for everyone
const hiSpeedSteer = () => (braking && tyreDef().id === 'drift') ? 1.25 : 1 - 0.48*clamp((speed/VMAX_PLAYER - 0.5)/0.5, 0, 1);       // high speed still steers, with less lock so the car slides wide
const setupTop = () => setupOn() ? (50 - setup.aero)*0.0008 + (50 - setup.wing)*0.0012 : 0;                       // less downforce = faster in a straight line (up to 4%)
const setupGrip = () => setupOn() ? (setup.aero - 50)*0.0012 + (setup.wing - 50)*0.0012 : 0;   // more downforce / handling side = more grip
const setupSteer = () => setupOn() ? (setup.wing - 50)*0.003 : 0;                      // more front wing = sharper turn-in
const setupBrake = () => setupOn() ? Math.max(0.8, 1 - Math.abs(setup.brake - 56)*0.012) : 1;   // 56% front is the sweet spot
let pendingStart = null, setupPassed = false, setupFrom = 'menu', carFlow = false;
function gateSetup(fn, args){                                           // every race starts from the Car Setup page
  if(setupPassed){ setupPassed = false; return false; }
  pendingStart = ()=>{ setupPassed = true; pendingStart = null; tiltZero = tiltPhi; tiltAlpha0 = tiltAlpha; fn.apply(null, args); };      // the way you hold the phone at the start = straight ahead
  setupFrom = missionsEl.style.display === 'flex' ? 'missions' : 'menu'; carFlow = true; openSel(); return true;      // 1) pick the car  2) setup  3) race
}
function renderSetup(){                                                  // everything on ONE screen: sliders on the left, tyres + buttons on the right
  const sl = (k, title, l, r, min, max, unit)=>'<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;font-weight:800;font-size:.82rem"><span>' + title + '</span><span id="sv-' + k + '" style="color:#ffcc33">' + setup[k] + unit + '</span></div>' +
    '<input type="range" data-set="' + k + '" min="' + min + '" max="' + max + '" value="' + setup[k] + '" style="width:100%;margin:2px 0"><div style="display:flex;justify-content:space-between;font-size:.62rem;opacity:.7"><span>' + l + '</span><span>' + r + '</span></div></div>';
  const bt = 'padding:8px 12px;border-radius:12px;font-weight:800;font-size:.74rem;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;';
  const left = sl('wing', '🪶 Wing balance', 'Speed', 'Handling', 0, 100, '%') + sl('aero', '🌬️ Aero balance', 'Top speed', 'Downforce', 0, 100, '%') + sl('brake', '🛑 Brake balance', 'Rear', 'Front', 40, 70, '% front');
  const cur = TYRES.find(t=>t.id === garage.tyres.eq) || TYRES[0];
  const right = '<div style="font-weight:800;font-size:.82rem;margin:6px 0 4px">🛞 Tyres</div><div style="display:flex;flex-wrap:wrap;gap:6px">' + TYRES.map(t=>{ const eq = t.id === cur.id;
      return '<button data-tyre="' + t.id + '" style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:14px;font-weight:800;font-size:.76rem;color:#fff;border:2px solid ' + (eq ? '#ffcc33' : 'rgba(255,255,255,.25)') + ';background:' + (eq ? 'rgba(255,204,51,.22)' : 'rgba(255,255,255,.06)') + '"><span style="width:12px;height:12px;border-radius:50%;border:4px solid ' + t.ring + ';background:#111"></span>' + t.name + '</button>'; }).join('') +
    '</div><div style="font-size:.66rem;opacity:.75;margin:6px 0 8px">' + cur.desc + '</div><div style="display:flex;gap:6px;margin-top:8px"><button id="setupReset" style="' + bt + '">Reset</button></div>';
  document.getElementById('sList').innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start;text-align:left"><div>' + left + '</div><div>' + right + '</div></div>' +
    (pendingStart ? '<button id="setupGo" style="width:100%;margin-top:10px;padding:12px;border-radius:16px;border:0;background:#ffcc33;color:#111;font-weight:900;font-size:1.05rem">🏁 Start race</button>' : '');
}
function openSetup(keep){ if(!keep) setupFrom = missionsEl.style.display === 'flex' ? 'missions' : 'menu'; menuEl.style.display = 'none'; lobbyEl.style.display = 'none'; overlay.style.display = 'none'; missionsEl.style.display = 'none'; garageEl.style.display = 'none'; renderSetup(); document.getElementById('setupEl').style.display = 'flex'; }
document.getElementById('btnSetupBack').addEventListener('click', ()=>{ document.getElementById('setupEl').style.display = 'none'; pendingStart = null; if(setupFrom === 'missions') missionsEl.style.display = 'flex'; else menuEl.style.display = 'flex'; });
document.getElementById('sList').addEventListener('input', e=>{ const k = e.target.dataset && e.target.dataset.set; if(!k) return; setup[k] = +e.target.value; document.getElementById('sv-' + k).textContent = setup[k] + (k === 'brake' ? '% front' : '%'); saveSetup(); });
document.getElementById('sList').addEventListener('click', e=>{
  const t = e.target.closest && e.target.closest('[data-tyre]'); if(t){ if(!garage.tyres.owned.includes(t.dataset.tyre)) garage.tyres.owned.push(t.dataset.tyre); tyreAction(t.dataset.tyre); renderSetup(); return; }
  const qb = e.target.closest && e.target.closest('[data-q]'); if(qb){ setQuality(qb.dataset.q); renderSetup(); return; }
  if(e.target.id === 'setupGo'){ if(pendingStart){ document.getElementById('setupEl').style.display = 'none'; pendingStart(); } return; }
  if(e.target.id === 'setupGarage'){ document.getElementById('setupEl').style.display = 'none'; openGarage(); return; }
  if(e.target.id === 'setupReset'){ Object.assign(setup, SETUP_DEF); saveSetup(); renderSetup(); }
});
function openGarage(){
  menuEl.style.display = 'none'; lobbyEl.style.display = 'none'; overlay.style.display = 'none'; missionsEl.style.display = 'none';
  renderGarage(); garageEl.style.display = 'flex';
}
paintCoins();

/* ================= Session: World Cups (10-race seasons) ================= */
const SESSION_ROUNDS = 10, SESSION_LAPS = 2;
const SESSION_TEAMS = [                                       // strongest first; the rating changes how fast the cars are
  {rating:5, bonus: 0.030, drivers:['AKR','BLN']},
  {rating:4, bonus: 0.020, drivers:['CRV','DLT']},
  {rating:3, bonus: 0.010, drivers:['EMR','FNX']},
  {rating:2, bonus: 0.000, drivers:['GLD','HRN']},
  {rating:1, bonus:-0.010, drivers:['IKO','JET']},
];
const SESSION_CUPS = [                                        // hard = extra speed for every rival, coinMul = bigger rewards
  {name:'World Cup 1', tag:'Rookie cup', hard:0.000, coinMul:1, desc:'10 races. Rivals are fast and use their wings every lap.'},
  {name:'World Cup 2', tag:'Legend cup', hard:0.08, coinMul:2, desc:'The same 10-race fight, but the rivals are much faster.'},
];
const SESSION_COINS = [60,45,35,28,22,18,14,10,8,6];          // coins for finishing 1st..10th in a round
let sessData = {cups:{}, trophies:{}}, curCup = 1, session = null, sessView = 'cups', sessConfirm = false;
try{
  const w = JSON.parse(localStorage.getItem('racer-world') || 'null');
  if(w && w.cups) sessData = {cups: w.cups || {}, trophies: w.trophies || {}};
  else { const old = JSON.parse(localStorage.getItem('racer-session') || 'null'); if(old) sessData.cups[1] = old; }   // a season started before there were two cups
}catch(e){}
function saveSession(){
  if(storyCareerActive && session){ storySave.career=session; saveStory(); return; }
  try{ if(session) sessData.cups[curCup] = session; localStorage.setItem('racer-world', JSON.stringify(sessData)); }catch(e){}
}
function cupSymbols(){                                        // the cups you have won, shown next to your name on the main menu
  try{ const w = JSON.parse(localStorage.getItem('racer-world') || 'null'); const n = w && w.trophies ? Object.keys(w.trophies).filter(k=>w.trophies[k]).length : 0; return n ? ' ' + '🏆'.repeat(n) : ''; }catch(e){ return ''; }
}
const cupUnlocked = n => n === 1 || !!sessData.trophies[n - 1];
function sessionDrivers(){
  const out = [];
  for(let t=0;t<5;t++) for(let k=0;k<2;k++){
    const me = (t === session.team && k === 0);
    out.push({id: me ? 'player' : 't' + t + '-' + k, team:t, name: me ? (session.pname || 'YOU') : SESSION_TEAMS[t].drivers[k], isPlayer: me});
  }
  return out;
}
function sessionOrder(){                                       // grid: team strength in round 1, then the championship order
  const dr = sessionDrivers();
  if(session.round === 0) return dr;
  return dr.slice().sort((a,b)=>((session.pts[b.id]||0) - (session.pts[a.id]||0)) || ((session.last[a.id]||99) - (session.last[b.id]||99)));
}
function driverStandings(){
  return sessionDrivers().map(d=>Object.assign({}, d, {pts: session.pts[d.id] || 0}))
    .sort((a,b)=>(b.pts - a.pts) || ((session.last[a.id]||99) - (session.last[b.id]||99)));
}
function teamStandings(){
  const t = [0,0,0,0,0]; sessionDrivers().forEach(d=>{ t[d.team] += session.pts[d.id] || 0; });
  return t.map((p,i)=>({team:i, pts:p})).sort((a,b)=>(b.pts - a.pts) || (a.team - b.team));
}
function newSeason(){                                          // your team is drawn at random
  storyCareerActive = false;
  const team = Math.floor(Math.random()*5);
  session = {v:2, cup:curCup, team, fresh:true, pname: username || 'YOU', round:0, pts:{}, last:{}, hist:[], done:false, champ:null, coinsEarned:0,
             seeds: Array.from({length:SESSION_ROUNDS}, ()=>Math.floor(Math.random()*4294967296))};
  saveSession(); sessView = 'home'; sessConfirm = false; renderSession();
}
function openCup(n){
  if(!cupUnlocked(n)) return;
  storyCareerActive = false;
  curCup = n; session = sessData.cups[n] || null;
  if(!session) newSeason(); else { sessView = 'home'; sessConfirm = false; renderSession(); }
}
const stars5 = n => '★'.repeat(n) + '<span style="opacity:.3">' + '★'.repeat(5 - n) + '</span>';
function trophyBlock(n, size){
  const t = sessData.trophies[n]; if(!t) return '';
  return '<div style="text-align:center;margin:8px 0 4px"><div style="font-size:' + (size || 2.6) + 'rem;line-height:1.1">🏆</div><div style="color:#ffcc33;font-weight:900;font-size:1.1rem">' + esc(t.name) + '</div>' +
         '<div class="md" style="margin:0">' + SESSION_CUPS[n-1].name + ' winner · ' + teamNames[t.team] + (t.wins > 1 ? ' · ' + t.wins + ' titles' : '') + '</div></div>';
}
function standingsHtml(){
  const ds = driverStandings(), ts = teamStandings();
  return '<div class="mgroup">🏆 Drivers\' championship</div><table class="stbl">' + ds.map((d,i)=>'<tr class="' + (d.isPlayer ? 'me' : '') + '"><td>' + (i+1) + '</td><td>' + dot(d.team) + esc(d.name) + (d.isPlayer ? ' (you)' : '') + '</td><td>' + teamNames[d.team] + '</td><td class="r">' + d.pts + ' pts</td></tr>').join('') + '</table>' +
    '<div class="mgroup">🏭 Constructors\' championship</div><table class="stbl">' + ts.map((t,i)=>'<tr class="' + (t.team === session.team ? 'me' : '') + '"><td>' + (i+1) + '</td><td>' + dot(t.team) + teamNames[t.team] + '</td><td class="r">' + t.pts + ' pts</td></tr>').join('') + '</table>';
}
function renderSession(){
  const ml = document.getElementById('mList'), mt = document.getElementById('mTotal');
  if(sessView !== 'cups' && !session) sessView = 'cups';
  if(sessView === 'cups'){                                     // the two cups + your trophies
    const won = SESSION_CUPS.filter((c,i)=>sessData.trophies[i + 1]).length;
    mt.textContent = '🏆 Trophy room · ' + won + ' / ' + SESSION_CUPS.length + ' cups won';
    ml.innerHTML = SESSION_CUPS.map((c,i)=>{
      const n = i + 1, open = cupUnlocked(n), sn = sessData.cups[n], tr = sessData.trophies[n];
      let h = '<div class="mcard" style="' + (open ? '' : 'opacity:.55') + '"><div class="mt"><span>' + (open ? '🏆' : '🔒') + ' ' + c.name + '</span><span class="stars">' + c.tag + '</span></div>';
      h += '<div class="md">' + (open ? c.desc : '🔒 Win ' + SESSION_CUPS[n-2].name + ' to unlock this cup. The rivals are much faster.') + '</div>';
      if(tr) h += trophyBlock(n);
      else if(open) h += '<div class="md" style="text-align:center"><span style="font-size:1.8rem;opacity:.3;filter:grayscale(1)">🏆</span><br>Not won yet</div>';
      if(open){
        if(sn) h += '<div class="md">' + dot(sn.team) + teamNames[sn.team] + ' · ' + (sn.done ? 'season finished' : 'Round ' + (sn.round + 1) + ' / ' + SESSION_ROUNDS) + '</div>';
        h += '<button data-sess="cup:' + n + '">' + (sn ? (sn.done ? 'Open' : '▶ Open season') : '🎲 Start season (random team)') + '</button>';
      }
      return h + '</div>';
    }).join('');
    return;
  }
  const cup = SESSION_CUPS[curCup - 1];
  mt.textContent = '🌍 ' + cup.name;
  if(sessView === 'standings'){
    ml.innerHTML = standingsHtml() + '<button class="mBack" style="position:static;margin-top:8px" data-sess="home">← ' + cup.name + '</button>';
    return;
  }
  const ds = driverStandings(), ts = teamStandings(), my = ds.findIndex(d=>d.isPlayer) + 1, tp = ts.findIndex(x=>x.team === session.team) + 1;
  let h = '<div class="mcard"><div class="mt"><span>' + dot(session.team) + teamNames[session.team] + '</span><span class="stars">' + (session.done ? 'COMPLETE' : 'Round ' + (session.round + 1) + ' / ' + SESSION_ROUNDS) + '</span></div>';
  if(session.fresh && session.round === 0) h += '<div class="md" style="color:#7dff9a;font-weight:800">🎲 Your team was drawn at random: ' + teamNames[session.team] + '!</div>';
  h += '<div class="md">Driver ' + esc(session.pname) + ' · P' + my + ' in the drivers\' table (' + (session.pts.player || 0) + ' pts)<br>Team P' + tp + ' in the constructors\' table (' + ts[tp-1].pts + ' pts)<br>Rounds finished: ' + session.round + ' / ' + SESSION_ROUNDS + '</div>';
  if(session.done){
    const c = session.champ;
    h += '<div class="md" style="color:#ffcc33;font-weight:800">🏆 World Champion: ' + esc(c.driver) + '<br>🏭 Constructors\' champion: ' + teamNames[c.team] + '</div>';
    if(c.driverId === 'player') h += trophyBlock(curCup, 3);
  } else {
    h += '<button data-sess="go">▶ Continue · Round ' + (session.round + 1) + '</button>';
  }
  h += '<div style="height:6px"></div><button data-sess="standings" style="background:#fff">📊 Standings</button><div style="height:6px"></div>' +
       '<button data-sess="new" style="background:' + (sessConfirm ? '#ff5a4d' : '#fff') + '">' + (sessConfirm ? '⚠️ Tap again to erase this season' : '🎲 New season (new random team)') + '</button>' +
       '<div style="height:6px"></div><button data-sess="cups" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4)">← Cups</button></div>';
  ml.innerHTML = h;
}
function startSeasonRace(){
  if(!session || session.done) return;
  if(gateSetup(startSeasonRace, [])) return;
  const order = sessionOrder(), r = session.round;
  seasonGrid = order; seasonRace = true; mission = null; mode = 'single'; soloRace = false; LAPS = SESSION_LAPS; RACE_N = NUM_CARS;
  PLAYER_SLOT = order.findIndex(d=>d.isPlayer); PLAYER_TEAM = session.team;
  session.fresh = false; saveSession();
  missionsEl.style.display = 'none';
  buildTrack(session.seeds[r], r === 0 ? 'classic' : 'random', false);
  beginRace();
  missionHud.style.display = 'block'; missionHud.innerHTML = storyCareerActive ? '🏆 WORLD CUP · Race ' + (r+1) + ' of ' + SESSION_ROUNDS + '<br>' + SESSION_LAPS + ' laps · ' + teamNames[session.team] : '🌍 ' + SESSION_CUPS[curCup - 1].name + '<br>Round ' + (r + 1) + ' / ' + SESSION_ROUNDS + ' · ' + SESSION_LAPS + ' laps';
}
function seasonResult(rows, pos){
  const r = session.round, cup = SESSION_CUPS[curCup - 1];
  const gain = {};
  rows.forEach((row,i)=>{                                       // F1 points for the finishing order
    const pts = (row.t !== Infinity && i < POINTS.length) ? POINTS[i] : 0;
    gain[row.id] = pts; session.pts[row.id] = (session.pts[row.id] || 0) + pts; session.last[row.id] = i + 1;
  });
  session.round = r + 1; session.hist.push({round:r + 1, pos, pts: gain.player || 0});
  let coins = (SESSION_COINS[Math.min(pos - 1, 9)] || 0) * cup.coinMul, final = null;
  if(session.round >= SESSION_ROUNDS){                          // the season is over: who won the World Cup?
    session.done = true;
    const ds = driverStandings(), ts = teamStandings(), myPos = ds.findIndex(d=>d.isPlayer) + 1;
    session.champ = {driver: ds[0].name, driverId: ds[0].id, team: ts[0].team};
    let bonus = (myPos === 1 ? 500 : myPos === 2 ? 300 : myPos === 3 ? 200 : 0) + (ts[0].team === session.team ? 300 : 0);
    bonus *= cup.coinMul;
    final = {myPos, bonus, teamWon: ts[0].team === session.team, cup: myPos === 1, unlock: false}; coins += bonus;
    if(myPos === 1 && !storyCareerActive){                      // public World Cup mode records its winners separately
      const old = sessData.trophies[curCup];
      sessData.trophies[curCup] = {name: session.pname, team: session.team, wins: (old ? old.wins : 0) + 1};
      final.unlock = (curCup < SESSION_CUPS.length && !sessData.trophies[curCup + 1] && !old);
    }
  }
  garage.coins += coins; session.coinsEarned += coins; saveGarage(); saveSession(); paintUser();
  let h = '<div class="res"><h2>' + (storyCareerActive ? (final ? '🏆 WORLD CUP COMPLETE' : '🏁 WORLD CUP · RACE ' + (r+1) + ' / ' + SESSION_ROUNDS) : (final ? '🏆 ' + cup.name + ' complete' : '🌍 ' + cup.name + ' · Round ' + (r + 1) + ' / ' + SESSION_ROUNDS)) + '</h2>';
  h += '<p class="sub2">You finished <b>P' + pos + '</b> · +' + (gain.player || 0) + ' pts</p>';
  if(final){
    if(final.cup){
      h += '<div style="text-align:center;margin:6px 0"><div style="font-size:4.4rem;line-height:1.1">🏆</div><div style="font-size:1.5rem;font-weight:900;color:#ffcc33">' + esc(session.pname) + '</div><div class="sub2">' + (storyCareerActive ? 'WORLD CUP CHAMPION · ' : cup.name + ' CHAMPION · ') + teamNames[session.team] + '</div></div>';
      if(final.unlock) h += '<p class="sub2" style="color:#7dff9a;font-weight:800">🔓 ' + SESSION_CUPS[curCup].name + ' unlocked!</p>';
    } else {
      h += '<p style="text-align:center;font-weight:800;color:#ffcc33;margin:4px 0">🏆 World Champion: ' + esc(session.champ.driver) + '<br>🏭 Constructors\' champion: ' + teamNames[session.champ.team] + '</p>';
    }
    h += '<p class="sub2">' + (final.cup ? 'YOU ARE THE WORLD CHAMPION! 🎉' : (storyCareerActive ? 'You finished P' + final.myPos + '. Try again and take the World Cup title!' : 'You finished the season P' + final.myPos + '. Only the champion gets the cup — try again!')) + (final.teamWon ? ' Your team won the constructors\' title!' : '') + '' + '</p>';
  }
  if(storyCareerActive){
    const ownerLine=final ? (final.cup ? 'You did it, '+session.pname+'! The World Cup belongs to '+teamNames[session.team]+'.' : 'We fell short today, '+session.pname+'. We know what this team can do; let’s race for the cup again.') : (pos<=3 ? 'Brilliant drive, '+session.pname+'. Your points have moved '+teamNames[session.team]+' closer to the trophy.' : 'Keep your focus, '+session.pname+'. Every point matters, and the team is behind you.');
    h += '<div class="mcard" style="border-color:#d9a640"><div class="mt">🗣️ '+esc(session.owner)+' · Team owner</div><div class="md">“'+esc(ownerLine)+'”</div><div class="md" style="color:#b8e8ff">'+esc(session.pname)+': “I’ll keep pushing for this team.”</div></div>';
    if(final && !final.cup) h += '<button class="primary" id="storyCupRetry">Retry the World Cup</button>';
  }
  h += '<h3>Race result</h3><table>' + rows.map((row,i)=>{
    const tm = row.t === Infinity ? 'DSQ' : (i === 0 ? fmtT(row.t) : '+' + (row.t - rows[0].t).toFixed(3));
    return '<tr class="' + (row.me ? 'me' : (i === 0 ? 'top' : '')) + '"><td>' + (i+1) + '</td><td>' + dot(row.team) + esc(row.name) + '</td><td class="r">' + tm + '</td><td class="r">+' + (gain[row.id] || 0) + '</td></tr>';
  }).join('') + '</table>';
  const ds = driverStandings(), ts = teamStandings();
  h += '<h3>Drivers\' championship</h3><table>' + ds.map((d,i)=>'<tr class="' + (d.isPlayer ? 'me' : '') + '"><td>' + (i+1) + '</td><td>' + dot(d.team) + esc(d.name) + '</td><td class="r">' + d.pts + ' pts</td></tr>').join('') + '</table>';
  h += '<h3>Constructors\' championship</h3><table>' + ts.map((t,i)=>'<tr class="' + (t.team === session.team ? 'me' : '') + '"><td>' + (i+1) + '</td><td>' + dot(t.team) + teamNames[t.team] + '</td><td class="r">' + t.pts + ' pts</td></tr>').join('') + '</table>';
  if(!session.done) h += '<button class="primary" id="sNext">' + (storyCareerActive ? 'Continue Story · Race ' : 'Next round ▶ Round ') + (session.round + 1) + (storyCareerActive ? ' ▶' : '') + '</button>';
  h += '<button class="primary" id="sHome" style="background:#fff">'+(storyCareerActive?'Story Mode':'Session menu')+'</button><button class="primary" id="sMenu" style="background:#fff">Main menu</button></div>';
  overlay.className = 'board'; overlay.innerHTML = h; overlay.style.display = 'flex';
  if(!session.done) document.getElementById('sNext').addEventListener('click', startSeasonRace);
  document.getElementById('sHome').addEventListener('click', ()=>{ if(storyCareerActive){ storyCareerActive=false; showMenu(); openStoryMode(); } else { showMenu(); openMissions(); setMissionTab('session'); sessView = 'home'; renderSession(); } });
  const storyRetry=document.getElementById('storyCupRetry'); if(storyRetry) storyRetry.addEventListener('click',restartStoryCup);
  document.getElementById('sMenu').addEventListener('click', showMenu);
}
document.getElementById('mList').addEventListener('click', e=>{
  const teamPick=e.target.closest('[data-story-team]');
  if(teamPick){ chooseStoryTeam(parseInt(teamPick.dataset.storyTeam,10)); return; }
  const action = e.target.closest('[data-story-action]');
  if(action){
    if(action.dataset.storyAction === 'continue') continueStory();
    else if(action.dataset.storyAction === 'new') newStory();
    else if(action.dataset.storyAction === 'start-race') startSeasonRace();
    else if(action.dataset.storyAction === 'back'){ storyView = storyView === 'owner' ? 'teams' : 'home'; renderMissions(); }
    return;
  }
  const story = e.target.closest('[data-story]');
  if(story){ const i = parseInt(story.dataset.story, 10); if(storyUnlocked(i)) showStoryIntro(i); return; }
  const b = e.target.closest('[data-sess]'); if(!b) return;
  const a = b.dataset.sess;
  if(a.indexOf('cup:') === 0) openCup(parseInt(a.slice(4), 10));
  else if(a === 'go') startSeasonRace();
  else if(a === 'standings'){ sessView = 'standings'; renderSession(); }
  else if(a === 'home'){ sessView = 'home'; renderSession(); }
  else if(a === 'cups'){ sessView = 'cups'; sessConfirm = false; renderSession(); }
  else if(a === 'new'){ if(session && !session.done && !sessConfirm){ sessConfirm = true; renderSession(); } else { sessConfirm = false; newSeason(); } }
});

let wheelDragging = false;
function wheelPointerMove(e){
  if(!wheelDragging) return;
  const rect = wheelOuter.getBoundingClientRect();
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  const px = (e.touches ? e.touches[0].clientX : e.clientX) - cx;
  const py = (e.touches ? e.touches[0].clientY : e.clientY) - cy;
  let ang = Math.atan2(px, -py) * (180/Math.PI);
  ang = Math.max(-80, Math.min(80, ang));
  wheelInner.style.transform = 'rotate(' + ang + 'deg)';
  steerInput = ang/80;
}
function wheelRelease(){
  wheelDragging = false;
  wheelInner.style.transition = 'transform .25s ease';
  wheelInner.style.transform = 'rotate(0deg)';
  steerInput = 0;
  setTimeout(()=>{ wheelInner.style.transition=''; }, 260);
}
wheelOuter.addEventListener('pointerdown', e=>{ wheelDragging=true; wheelPointerMove(e); });
window.addEventListener('pointermove', e=>{ if(wheelDragging) wheelPointerMove(e); });
window.addEventListener('pointerup', ()=>{ if(wheelDragging) wheelRelease(); });

function bindHold(el, onDown, onUp){
  el.addEventListener('pointerdown', e=>{ e.preventDefault(); onDown(); });
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointerleave', onUp);
  el.addEventListener('pointercancel', onUp);
}
bindHold(leftBtn, ()=>{ if(controlMode==='buttons') steerInput=-1; }, ()=>{ if(controlMode==='buttons') steerInput=0; });
bindHold(rightBtn, ()=>{ if(controlMode==='buttons') steerInput=1; }, ()=>{ if(controlMode==='buttons') steerInput=0; });

const keysDown = {};
document.addEventListener('keydown', e=>{
  if(['ArrowLeft','ArrowRight','a','d','A','D'].includes(e.key)) keysDown[e.key.toLowerCase()] = true;
  updateKeyboardSteer();
});
document.addEventListener('keyup', e=>{
  if(['ArrowLeft','ArrowRight','a','d','A','D'].includes(e.key)) keysDown[e.key.toLowerCase()] = false;
  updateKeyboardSteer();
});
function updateKeyboardSteer(){
  if(controlMode!=='keyboard') return;
  let s = 0;
  if(keysDown['arrowleft']||keysDown['a']) s -= 1;
  if(keysDown['arrowright']||keysDown['d']) s += 1;
  steerInput = s;
}

function selectPedalLevel(btn, level){ btn.querySelectorAll('.pedalLevels span').forEach((el,i)=>el.classList.toggle('selected', [1,0.5,0.25][i] === level)); }
function pedalLevelAt(btn, e){ const r=btn.getBoundingClientRect(), y=(e.clientY-r.top)/r.height; return y < 1/3 ? 1 : y < 2/3 ? 0.5 : 0.25; }
function setBrake(v, level=1){ braking = v; brakeLevel = v ? level : 0; brakeBtn.classList.toggle('on', v); if(v) selectPedalLevel(brakeBtn, level); }
document.addEventListener('contextmenu', e=>e.preventDefault());                      // no long-press menu while driving
/* ---- tilt steering: rotate the phone like a steering wheel (uses gravity; when the phone lies flat it uses the compass turn instead) ---- */
let tiltBound = false, tiltAsking = false, tiltAlpha = 0, tiltAlpha0 = 0, tiltOri = false;
const tiltDbg = document.getElementById('tiltDbg');
const tiltSign = /iP(hone|ad|od)/.test(navigator.userAgent) ? -1 : 1;                   // iOS reports gravity with the opposite sign
const wrapA = x => Math.atan2(Math.sin(x), Math.cos(x));
function applyTilt(ux, uy){                                                              // ux, uy: "up" direction in the device's own axes
  const a = ((screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : 0) % 360;
  const m = a === 90 ? [0,1,-1,0] : a === 270 ? [0,-1,1,0] : a === 180 ? [-1,0,0,-1] : [1,0,0,1];          // where the device's x and y point on the screen
  const uX = ux*m[0] + uy*m[2], uY = ux*m[1] + uy*m[3], flat = Math.hypot(uX, uY) < 0.3;
  tiltPhi = Math.atan2(-uX, uY);                                                                            // + = phone turned clockwise (right)
  if(controlMode !== 'tilt') return;
}
function tiltOrientation(e){                                                             // deviceorientation: same on every phone
  if(e.beta == null || e.gamma == null) return; tiltSeen = tiltOri = true;
  const b = e.beta*Math.PI/180, g = e.gamma*Math.PI/180; tiltAlpha = (e.alpha || 0)*Math.PI/180;
  applyTilt(-Math.cos(b)*Math.sin(g), Math.sin(b));
}
let shakeDir = 0, shakeUntil = 0, shakeLock = 0, hpX = 0, hpY = 0, lastGx = 0, lastGy = 0, motionSeen = false, sensorTestUntil = 0;
function tiltMotion(e){                                                                  // SHAKE steering: flick the phone right = turn right, flick it left = turn left
  const now = performance.now(), a = e.acceleration; let ax, ay;
  if(a && a.x != null && a.y != null){ ax = a.x; ay = a.y; }
  else { const g = e.accelerationIncludingGravity; if(!g || g.x == null || g.y == null) return; hpX = 0.8*(hpX + g.x - lastGx); hpY = 0.8*(hpY + g.y - lastGy); lastGx = g.x; lastGy = g.y; ax = hpX*tiltSign; ay = hpY*tiltSign; }
  tiltSeen = motionSeen = true;
  const ang = ((screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : 0) % 360;
  const m = ang === 90 ? [0,1,-1,0] : ang === 270 ? [0,-1,1,0] : ang === 180 ? [-1,0,0,-1] : [1,0,0,1];
  const side = ax*m[0] + ay*m[2];                                                         // acceleration along the screen's left-right direction
  if(now < sensorTestUntil) document.getElementById('sensorOut').textContent = 'Sensor OK ✓   side movement: ' + side.toFixed(1) + '   (a flick turns at ±1.8)';
  if(now > shakeLock && Math.abs(side) > 1.8){ shakeDir = side > 0 ? 1 : -1; shakeUntil = now + 500; shakeLock = now + 400; }      // the swing back is ignored
  if(controlMode !== 'tilt') return;
  steerInput += ((now < shakeUntil ? shakeDir : 0) - steerInput)*0.25;
  tiltDbg.textContent = 'SHAKE ' + (now < shakeUntil ? (shakeDir > 0 ? '→' : '←') : '·');
}
document.addEventListener('DOMContentLoaded', ()=>{});
function startSensorTest(){                                                              // Settings -> Test flick sensor: shows whether the phone sends motion data at all
  const out = document.getElementById('sensorOut'); sensorTestUntil = performance.now() + 8000; out.textContent = 'Listening… move / flick the phone now.';
  enableTilt(); setTimeout(()=>{ if(!motionSeen) out.textContent = '⚠ No motion data. This app / browser blocks the sensor. Open the offline file in Chrome (or use the Steering wheel / Buttons).'; }, 2500);
}
function enableTilt(){
  if(tiltBound || tiltAsking) return;
  const bind = ()=>{
    tiltBound = true; tiltAsking = false; window.addEventListener('deviceorientation', tiltOrientation); window.addEventListener('devicemotion', tiltMotion);
    setTimeout(()=>{ if(!tiltSeen && controlMode === 'tilt'){ controlMode = 'wheel'; applyControlUI(); tiltDbg.textContent = '⚠ No motion sensor here (blocked by the app/browser) – switched to the steering wheel'; setTimeout(()=>{ tiltDbg.textContent = ''; }, 10000); } }, 3500);
  };
  tiltAsking = true;
  try{
    const reqs = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(E=>E && typeof E.requestPermission === 'function');
    if(reqs.length) Promise.all(reqs.map(E=>E.requestPermission())).then(r=>{ if(r.every(x=>x === 'granted')) bind(); else { tiltAsking = false; tiltDbg.textContent = '⚠ Motion permission denied'; } }).catch(()=>{ tiltAsking = false; });
    else bind();
  }catch(e){ tiltAsking = false; }
}
['click','touchend','pointerup'].forEach(ev=>document.addEventListener(ev, ()=>{ if(controlMode === 'tilt') enableTilt(); }));
const gasBtn = document.getElementById('gasBtn'), posBadge = document.getElementById('posBadge');                                   // manual throttle: hold GAS (or the Up arrow / E) to speed up
function setGas(v, level=1){ gasHeld = v; throttleLevel = v ? level : 0; gasBtn.classList.toggle('on', v); if(v) selectPedalLevel(gasBtn, level); }
gasBtn.addEventListener('pointerdown', e=>{ e.preventDefault(); if(gasBtn.setPointerCapture) gasBtn.setPointerCapture(e.pointerId); setGas(true, pedalLevelAt(gasBtn,e)); });
gasBtn.addEventListener('pointermove', e=>{ if(e.buttons & 1) setGas(true, pedalLevelAt(gasBtn,e)); });
['pointerup','pointercancel'].forEach(ev=>gasBtn.addEventListener(ev, ()=>setGas(false)));
const isGasKey = e => !isTyping(e) && (e.key==='ArrowUp' || e.key==='e' || e.key==='E');
document.addEventListener('keydown', e=>{ if(isGasKey(e)){ e.preventDefault(); setGas(true); } });
document.addEventListener('keyup', e=>{ if(isGasKey(e)) setGas(false); });
brakeBtn.addEventListener('pointerdown', e=>{ e.preventDefault(); if(brakeBtn.setPointerCapture) brakeBtn.setPointerCapture(e.pointerId); setBrake(true, pedalLevelAt(brakeBtn,e)); });
brakeBtn.addEventListener('pointermove', e=>{ if(e.buttons & 1) setBrake(true, pedalLevelAt(brakeBtn,e)); });
['pointerup','pointercancel'].forEach(ev=>brakeBtn.addEventListener(ev, ()=>setBrake(false)));
const isTyping = e => /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');   // never steal keys while typing a name
const isBrakeKey = e => !isTyping(e) && (e.key===' ' || e.key==='ArrowDown' || e.key==='s' || e.key==='S');
document.addEventListener('keydown', e=>{ if(isBrakeKey(e)){ e.preventDefault(); setBrake(true); } });
document.addEventListener('keyup', e=>{ if(isBrakeKey(e)) setBrake(false); });

/* sound: unlock on first touch, mute button, silence when the tab is hidden */
const driftBtn = document.getElementById('driftBtn');
function paintDrift(){ driftBtn.textContent = driftMode ? '🌀 Drift mode: ON' : '🌀 Drift mode: OFF'; driftBtn.style.background = driftMode ? '#7a3df0' : ''; }
paintDrift();
driftBtn.addEventListener('click', ()=>{
  driftMode = !driftMode;
  try{ localStorage.setItem('racer-drift', driftMode ? 'on' : 'off'); }catch(e){}
  paintDrift();
  showToast(driftMode ? '🌀 Drift mode ON' : 'Drift mode OFF');
});
const soundBtn = document.getElementById('soundBtn');
const soundQuickBtn = document.getElementById('soundQuickBtn');
function paintSound(){
  const waves = soundOn ? '<path d="M16 9a5 5 0 0 1 0 6M18.5 6a9 9 0 0 1 0 12"/>' : '<path d="m16 9 5 6m0-6-5 6"/>';
  soundBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z"/>' + waves + '</svg><span>Sound</span><small>' + (soundOn ? 'ON' : 'OFF') + '</small>';
  soundBtn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
  soundQuickBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z"/>' + waves + '</svg>';
  soundQuickBtn.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
  soundQuickBtn.title = soundOn ? 'Turn sound off' : 'Turn sound on';
}
try{ if(localStorage.getItem('racer-sound') === '0') soundOn = false; }catch(e){}
paintSound();
function toggleSound(){
  soundOn = !soundOn;
  try{ localStorage.setItem('racer-sound', soundOn ? '1' : '0'); }catch(e){}
  if(eng) eng.master.gain.value = soundOn ? 1 : 0;
  paintSound();
}
soundBtn.addEventListener('click', toggleSound);
soundQuickBtn.addEventListener('click', toggleSound);
['pointerdown','touchstart','keydown'].forEach(ev=>document.addEventListener(ev, ensureAudio, {passive:true}));
document.addEventListener('visibilitychange', ()=>{
  if(!audioCtx) return;
  if(document.hidden) audioCtx.suspend(); else if(!paused) audioCtx.resume();
});

function activateWings(){
  if(state==='racing' && wingsAvail && !wingsActive && !safety.on){ wingsAvail = false; wingsActive = true; wingsFrames = 0; mWings++; }
}
let lastWingKey = '';
function updateWingBtn(){
  const st = wingsActive ? 'active' : (wingsAvail ? 'ready' : 'used');
  const sub = wingsActive ? 'ACTIVE ' + Math.ceil((wingDur()-wingsFrames)/60) + 's' : (wingsAvail ? 'READY' : (lastLapIdx < 1 ? 'AFTER LAP 1' : 'INACTIVE'));
  const key = st + sub + controlMode;
  if(key === lastWingKey) return;
  lastWingKey = key;
  wingBtn.className = st + (controlMode==='buttons' ? ' top' : '');
  wingBtn.innerHTML = '⚡<br>WINGS<small>' + sub + '</small>';
  const ws = document.getElementById('wingStat');
  ws.textContent = wingsActive ? 'WINGS ACTIVE' : (wingsAvail ? 'WINGS READY' : (lastLapIdx < 1 ? 'WINGS LOCKED' : 'WINGS INACTIVE'));
  ws.style.color = wingsActive ? '#ff9a1a' : (wingsAvail ? '#5dff7a' : '#9a9aa2');
}
wingBtn.addEventListener('pointerdown', e=>{ e.preventDefault(); activateWings(); });
document.addEventListener('keydown', e=>{ if(e.key==='w' || e.key==='W' || e.key==='Shift') activateWings(); });

document.getElementById('btnMissions').addEventListener('click', openMissions);
document.getElementById('btnMissionsBack').addEventListener('click', ()=>{
  if(missionTab === 'story'){ setMissionTab(null); return; }
  if(missionTab === 'session' && sessView !== 'cups'){ sessView = (sessView === 'standings' ? 'home' : 'cups'); sessConfirm = false; renderSession(); return; }   // standings -> cup -> cups
  if(missionTab !== null){ setMissionTab(null); return; }          // from a list: back to the two choices first
  missionsEl.style.display = 'none'; menuEl.style.display = 'flex';
});
document.getElementById('mList').addEventListener('click', e=>{
  const b = e.target.closest('[data-mid]');
  if(b){ const m = MISSIONS.concat(SESSIONS).find(x=>x.id === b.dataset.mid); if(m) startMission(m); }
});
document.getElementById('btnGarage').addEventListener('click', openGarage);
document.getElementById('btnGarageBack').addEventListener('click', ()=>{ garageEl.style.display = 'none'; if(pendingStart) openSetup(true); else menuEl.style.display = 'flex'; });
document.getElementById('gList').addEventListener('click', e=>{
  const b = e.target.closest('[data-up],[data-col],[data-tyre]');
  if(!b || b.disabled) return;
  if(b.dataset.up) buyUpgrade(b.dataset.up);
  else if(b.dataset.col) setPaint(b.dataset.col);
  else if(b.dataset.tyre) tyreAction(b.dataset.tyre);
});
function setMissionTab(t){
  missionTab = t; if(t === 'session'){ sessView = 'cups'; sessConfirm = false; }
  document.getElementById('tabMissions').classList.toggle('on', t === 'missions');
  document.getElementById('tabSession').classList.toggle('on', t === 'session');
  renderMissions();
}
/* ---- race replay: every race is recorded; when you win you can watch it again from the air ---- */
let rec = [], replayOn = false, winReplayReady = false, replayIdx = 0;
let recN = 0, replayLast = 0, rcPos = null, rcTgt = null, rcClose = 0, recEv = [], recRank = null, recContacts = 0, recWings = 0;
const replayFw = new THREE.Vector3();
function recStep(){                                                      // one row = position + rotation of the player and every rival, taken right after a physics step
  const row = [];
  for(const o of [player].concat(cars.map(c=>c.mesh))){ const t = tState.get(o), p = t ? t.cp : o.position, q = t ? t.cq : o.quaternion; row.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w); }
  rec.push(row);
  const rk = playerRank(), ev = (!recEv.length || recEv[recEv.length - 1] < rec.length - 15);                   // highlights: you overtake someone, you touch a car or wall, you use the wings
  if((recRank !== null && rk < recRank) || mContacts > recContacts || mWings > recWings){ if(ev) recEv.push(rec.length); }
  recRank = rk; recContacts = mContacts; recWings = mWings;
}
function showReplayBtn(){ if(rec.length > 30) document.getElementById('replayBtn').style.display = 'block'; }
function hideReplayBtn(){ document.getElementById('replayBtn').style.display = 'none'; }
function stopReplay(){
  if(!replayOn) return; replayOn = false; document.body.classList.remove('selOpen','replayMode'); document.getElementById('replayClose').style.display = 'none';
  camera.fov = camMode === 'nose' ? (camera.aspect < 1 ? 90 : 78) : camMode === 'cockpit' ? (camera.aspect < 1 ? 98 : 84) : (camera.aspect < 1 ? 78 : 65); camera.updateProjectionMatrix(); snapCamera();
  overlay.style.display = 'flex'; showReplayBtn();
}
function startReplay(){
  if(rec.length < 30) return; replayOn = true; replayIdx = 0; replayLast = performance.now(); rcTgt = rcPos = null; rcClose = 0; hideReplayBtn(); overlay.style.display = 'none';
  document.body.classList.add('selOpen','replayMode'); document.getElementById('replayClose').style.display = 'block'; replayLoop();
}
function replayLoop(){
  if(!replayOn) return;
  const now = performance.now(), dt = Math.min(50, now - replayLast); replayLast = now;
  const n = rec.length, i0 = Math.min(n - 2, Math.floor(replayIdx)), f = Math.min(1, replayIdx - i0), a = rec[i0], b = rec[i0 + 1];
  const objs = [player].concat(cars.map(c=>c.mesh)), q1 = replayLoop.q1 || (replayLoop.q1 = new THREE.Quaternion()), q2 = replayLoop.q2 || (replayLoop.q2 = new THREE.Quaternion());
  objs.forEach((o, k)=>{ const j = k*7; if(a[j] === undefined) return;
    o.position.set(a[j] + (b[j] - a[j])*f, a[j+1] + (b[j+1] - a[j+1])*f, a[j+2] + (b[j+2] - a[j+2])*f);
    q1.set(a[j+3], a[j+4], a[j+5], a[j+6]); q2.set(b[j+3], b[j+4], b[j+5], b[j+6]); o.quaternion.slerpQuaternions(q1, q2, f); });
  const t = now*0.00012, P = player.position;
  sun.position.set(P.x+10,20,P.z+10); sun.target.position.set(P.x,0,P.z);
  if(!rcTgt){ rcTgt = P.clone(); rcPos = P.clone(); }
  rcTgt.lerp(P, 0.1);
  const hl = replayIdx > n - 36 || recEv.some(e=>replayIdx >= e - 4 && replayIdx <= e + 28); rcClose += ((hl ? 1 : 0) - rcClose)*0.07;      // highlight = close view, in slow motion
  document.getElementById('replayClose').textContent = rcClose > 0.5 ? '⭐ HIGHLIGHT · ✖ Close' : '✖ Close replay';                                                                                     // the camera glides after the winner instead of jumping
  const wantX = rcTgt.x + Math.cos(t)*25, wantZ = rcTgt.z + Math.sin(t)*25;
  rcPos.x += (wantX - rcPos.x)*0.08; rcPos.z += (wantZ - rcPos.z)*0.08; rcPos.y = 24;
  const fw = replayFw.set(0,0,-1).applyQuaternion(player.quaternion), k = rcClose;
  const cx = rcPos.x + (P.x - fw.x*8.5 - fw.z*5 - rcPos.x)*k, cy = 24 + (3.2 - 24)*k, cz = rcPos.z + (P.z - fw.z*8.5 + fw.x*5 - rcPos.z)*k;
  camera.fov = 48 - 8*k; camera.aspect = W/H; camera.updateProjectionMatrix(); camera.position.set(cx, cy, cz);
  camera.lookAt(rcTgt.x + (P.x + fw.x*3 - rcTgt.x)*k, 0.6*k, rcTgt.z + (P.z + fw.z*3 - rcTgt.z)*k);
  renderer.render(scene, camera);
  replayIdx += dt*0.03*(1 - 0.45*rcClose);                                                                                   // recorded at 20 rows a second, played back at 1.5x
  if(replayIdx >= n - 1){ stopReplay(); return; }
  requestAnimationFrame(replayLoop);
}
document.getElementById('replayBtn').addEventListener('click', startReplay);
document.getElementById('replayClose').addEventListener('click', stopReplay);
/* ---- 3D sound: the 3 nearest rival cars each have an engine voice placed left or right of you, with volume by distance and a Doppler pitch as they pass ---- */
let rv = null;
function updateRivalSound(){
  if(!eng || !audioCtx || !audioCtx.createStereoPanner) return;
  const ctx = audioCtx;
  if(!rv){
    rv = [];
    for(let i=0;i<3;i++){
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createStereoPanner();
      o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.value = 0;
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(pn); pn.connect(eng.master); o1.start(); o2.start(); rv.push({o1, o2, lp, g, pn, d:0});
    }
  }
  const live = state === 'racing' || state === 'countdown', t = ctx.currentTime, fx = Math.cos(heading), fz = Math.sin(heading);
  const list = others().filter(c=>c.mesh && c.state !== 'gone' && !c.dnf).map(c=>{ const dx = c.mesh.position.x - px, dz = c.mesh.position.z - pz; return {c, dx, dz, d:Math.hypot(dx, dz)}; }).sort((a,b)=>a.d - b.d).slice(0,3);
  rv.forEach((v, i)=>{
    const e = list[i];
    if(!e || !live || e.d > 80){ v.g.gain.setTargetAtTime(0, t, 0.1); return; }
    const pan = clamp((-e.dx*fz + e.dz*fx)/Math.max(e.d, 4), -1, 1);                                  // + = the car is on your right, - = on your left
    const vol = Math.pow(clamp(1 - e.d/70, 0, 1), 1.6)*0.32, r = clamp((e.c.v || 0)/0.7, 0, 1.4), vr = v.d ? v.d - e.d : 0; v.d = e.d;
    const f = (62 + r*190)*(1 + clamp(vr*0.12, -0.12, 0.12));                                         // Doppler: higher while it comes closer, lower as it leaves
    v.o1.frequency.setTargetAtTime(f, t, 0.08); v.o2.frequency.setTargetAtTime(f*1.5, t, 0.08); v.lp.frequency.setTargetAtTime(500 + vol*2400, t, 0.1);
    v.g.gain.setTargetAtTime(vol, t, 0.08); v.pn.pan.setTargetAtTime(pan*0.95, t, 0.05);
  });
}
function comingSoon(t, sub){                                              // small pop-up above every screen
  const old = document.getElementById('soonBox'); if(old) old.remove();
  const d = document.createElement('div'); d.id = 'soonBox';
  d.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;background:rgba(20,22,30,.96);border:2px solid #ffcc33;color:#fff;padding:18px 26px;border-radius:18px;text-align:center;font:800 1.1rem system-ui,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6);max-width:80vw;';
  d.innerHTML = t + (sub ? '<div style="font:600 .78rem system-ui,Arial,sans-serif;opacity:.8;margin-top:6px">' + sub + '</div>' : '');
  document.body.appendChild(d); setTimeout(()=>{ if(d.parentNode) d.remove(); }, 2600); d.addEventListener('click', ()=>d.remove());
}
document.getElementById('mList').addEventListener('click', e=>{                          // the Other Modes menu: Missions / Story Mode / Online Race
  const b = e.target.closest && e.target.closest('[data-go]'); if(!b) return;
  if(b.dataset.go === 'missions') setMissionTab('missions');
  else if(b.dataset.go === 'story'){ missionTab = 'story'; renderMissions(); }
  else if(b.dataset.go === 'online'){ openLobby(); lbMsg('Create a room or enter your friend’s 4-digit room code to race online.'); }
});
document.getElementById('tabMissions').addEventListener('click', ()=>setMissionTab('missions'));
document.getElementById('tabSession').addEventListener('click', ()=>setMissionTab('session'));
setTimeout(()=>{ const sp = document.getElementById('splash'); if(!sp) return; sp.style.opacity = '0'; setTimeout(()=>sp.remove(), 750); }, 3300);   // black NISH screen, then the menu
let wxForce = 'auto'; try{ wxForce = localStorage.getItem('racer-wx') || 'auto'; }catch(e){}            // Settings can force day / evening / night / rain
function paintWx(){
  document.querySelectorAll('.gopt[data-wx]').forEach(b=>b.classList.toggle('on', b.dataset.wx === wxForce));
  document.querySelectorAll('.gopt[data-cam]').forEach(b=>b.classList.toggle('on', b.dataset.cam === camMode));
}
document.querySelectorAll('.gopt[data-wx]').forEach(b=>b.addEventListener('click', ()=>{ wxForce = b.dataset.wx; try{ localStorage.setItem('racer-wx', wxForce); }catch(e){} paintWx(); }));
document.querySelectorAll('.gopt[data-cam]').forEach(b=>b.addEventListener('click', ()=>{ camPref = b.dataset.cam; setCamMode(camPref); paintWx(); }));
let quality = 'high'; try{ quality = localStorage.getItem('racer-quality') || 'high'; }catch(e){}
const qs = () => quality === 'low' ? 0.3 : quality === 'medium' ? 0.55 : 1;                  // how many buildings / trees a new track gets
function applyQuality(){
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(quality === 'low' ? 1 : quality === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2)); resize();
  sun.castShadow = quality !== 'low';
  canvas.style.filter = quality === 'low' ? 'none' : 'contrast(1.08) saturate(1.08) brightness(1.03)';
  const vgEl = document.getElementById('vig'); if(vgEl) vgEl.style.display = quality === 'low' ? 'none' : 'block';
  const tm = quality === 'low' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = quality === 'high' ? 1.22 : 1.08;
  if(renderer.toneMapping !== tm){ renderer.toneMapping = tm; scene.traverse(o=>{ if(o.material) [].concat(o.material).forEach(m=>{ m.needsUpdate = true; }); }); }
  const sz = quality === 'high' ? 2048 : 1024; if(sun.shadow.mapSize.x !== sz){ sun.shadow.mapSize.set(sz, sz); if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; } }
}
function paintGopt(){ document.querySelectorAll('.gopt[data-q]').forEach(b=>b.classList.toggle('on', b.dataset.q === quality)); }
function setQuality(q){ quality = q; try{ localStorage.setItem('racer-quality', q); }catch(e){} applyQuality(); paintGopt(); }
document.querySelectorAll('.gopt[data-q]').forEach(b=>b.addEventListener('click', ()=>setQuality(b.dataset.q)));
document.getElementById('sensorBtn').addEventListener('click', startSensorTest);
applyQuality(); paintGopt();
/* ================= Car selection: 6 original cars, one livery system for the menu and the race ================= */
const CARS = [
  {id:'vx1', name:'VORTEX VX-1',    team:'Violet Arrow Racing', nose:0x7b2fd6, accent:0x3de6b0, body:0x101013, letter:'V'},
  {id:'s7',  name:'SOLARIS S7',     team:'Solar Drift',         nose:0xff8a00, accent:0xffffff, body:0x131318, letter:'S'},
  {id:'cr9', name:'CRIMSON CR-9',   team:'Crimson Dynamics',    nose:0xd01f2e, accent:0xffd23a, body:0x111114, letter:'C'},
  {id:'g3',  name:'GLACIER G3',     team:'Glacier Motorsport',  nose:0x2f9bff, accent:0xe8f4ff, body:0x101216, letter:'G'},
  {id:'v8',  name:'VENOM V8',       team:'Venom Racing',        nose:0x2fd65a, accent:0xe8ff3a, body:0x0f1411, letter:'V'},
  {id:'x0',  name:'ONYX X0',        team:'Onyx Works',          nose:0xdadde4, accent:0xff3a3a, body:0x0e0e11, letter:'O'},
];
const ACC_PALETTE = [0x3de6b0, 0xffd23a, 0xffffff, 0xff4fa0, 0x35a8ff, 0xff7a1a];
let carIdx = 0; try{ carIdx = Math.min(CARS.length - 1, Math.max(0, parseInt(localStorage.getItem('racer-car') || '0', 10) || 0)); const ac = JSON.parse(localStorage.getItem('racer-caracc') || '{}'); CARS.forEach(c=>{ if(ac[c.id] != null) c.accent = ac[c.id]; });
  const pc0 = JSON.parse(localStorage.getItem('racer-carcol') || '{}'); CARS.forEach(c=>{ c.custom = pc0[c.id] == null ? null : pc0[c.id]; }); }catch(e){}
let _fadeTex = null;
function applyLivery(g, L){                                             // purple/own-colour glossy nose, black carbon body, accent endplates + stripes, white-silver sidepod fade
  const pm = g.userData.paintMat; if(!pm) return; const origHex = pm.color.getHex();
  const std = (o, fb)=> (envTex && quality === 'high') ? new THREE.MeshStandardMaterial(Object.assign({envMap:envTex}, o)) : fb;
  const noseM = std({color:(L.custom != null ? L.custom : L.nose), metalness:0.35, roughness:0.16, envMapIntensity:1.1}, new THREE.MeshPhongMaterial({color:(L.custom != null ? L.custom : L.nose), shininess:130, specular:0xffffff}));
  const bodyM = L.custom != null ? noseM : std({color:L.body, map:carbonTex, metalness:0.15, roughness:0.55, envMapIntensity:0.5}, new THREE.MeshPhongMaterial({color:L.body, map:carbonTex, shininess:35}));      // a chosen colour paints the whole car
  const accM = new THREE.MeshPhongMaterial({color:L.accent, shininess:90});
  g.traverse(o=>{ if(!o.isMesh) return;
    if(o.material === pm || (o.material.color && o.material.color.getHex() === origHex && !o.material.map && !o.material.transparent)) o.material = (o.position.z < -1.0 || o.position.z > 0.3) ? noseM : bodyM;      // every panel with the original paint colour, even if it has its own material copy
    else if(o.material === carbonMat && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.width > 0.3 && (o.position.z < -1.4 || o.position.z > 0.85)) o.material = accM;      // front + rear wing planes take the livery's accent colour
    else if(o.geometry && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.width <= 0.06 && Math.abs(o.position.x) > 0.3 && (o.position.z < -1.9 || o.position.z > 1.2)) o.material = accM;       // wing endplates
  });
  g.userData.paintMat = noseM;
  if(L.custom != null){                                                  // a chosen colour paints the WHOLE car: wings, endplates, airbox, cockpit rim too
    accM.color.setHex(L.custom);
    g.traverse(o=>{ if(!o.isMesh || o.material !== carbonMat) return; const gp = o.geometry.parameters || {}, t = o.geometry.type;
      if(t === 'TorusGeometry') return;                                                                         // halo stays carbon
      if(t === 'BoxGeometry' && gp.width < 0.1 && gp.height < 0.1 && gp.depth < 0.1) return;                    // gloves, camera pod
      if(t === 'BoxGeometry' && gp.width > 1.1 && gp.height < 0.06 && gp.depth > 2) return;                     // the floor stays dark
      o.material = noseM; });
  }
  const bar = (w,h,d,x,y,z)=>{ const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), accM); m.position.set(x,y,z); g.add(m); };
  if(L.custom == null) bar(0.05,0.012,0.8, 0,0.36,-1.4);                                                                     // nose stripe
  if(!_fadeTex){ const c = document.createElement('canvas'); c.width = 128; c.height = 16; const x = c.getContext('2d'), gr = x.createLinearGradient(0,0,128,0); gr.addColorStop(0,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(236,240,247,.95)'); x.fillStyle = gr; x.fillRect(0,0,128,16); _fadeTex = new THREE.CanvasTexture(c); }
  if(L.custom == null) [-1,1].forEach(s=>{
    bar(0.012,0.025,0.95, s*0.565,0.2,0.15);                                                            // sidepod edge stripe
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.95,0.16), new THREE.MeshBasicMaterial({map:_fadeTex, transparent:true, depthWrite:false, side:THREE.DoubleSide}));
    fp.position.set(s*0.568,0.31,0.15); fp.rotation.y = s*Math.PI/2; fp.scale.x = s; g.add(fp);          // white-silver fade
  });
}
let selActive = false, selScene = null, selCam = null, selCar = null, selRot = 0.6, selLast = 0, selDrag = false, selZoom = false, selDist = 11.5;
function buildSel(){
  if(!selScene){
    selScene = new THREE.Scene(); selScene.background = new THREE.Color(0xcdd1d7);
    selCam = new THREE.PerspectiveCamera(38, W/H, 0.1, 100);
    selScene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.15)); const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(6,10,8); selScene.add(dl);
    const grad = (stops)=>{ const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128,128,0,128,128,128); stops.forEach(s=>g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0,0,256,256); return new THREE.CanvasTexture(c); };
    const spot = new THREE.Mesh(new THREE.CircleGeometry(11,48), new THREE.MeshBasicMaterial({map:grad([[0,'rgba(255,255,255,1)'],[0.55,'rgba(255,255,255,.55)'],[1,'rgba(255,255,255,0)']]), transparent:true, depthWrite:false}));
    spot.rotation.x = -Math.PI/2; selScene.add(spot);                                                     // spotlight on the floor
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(10,4.6), new THREE.MeshBasicMaterial({map:grad([[0,'rgba(0,0,0,.5)'],[1,'rgba(0,0,0,0)']]), transparent:true, depthWrite:false}));
    sh.rotation.x = -Math.PI/2; sh.position.y = 0.02; selScene.add(sh);                                   // soft shadow under the car
  }
  if(selCar) selScene.remove(selCar);
  selCar = makeF1Car(0x2b2c2d, '#e53935'); applyLivery(selCar, CARS[carIdx]); selScene.add(selCar);
  const L = CARS[carIdx], nm = document.getElementById('csName'), lg = document.getElementById('csLogo');
  nm.innerHTML = L.name + '<small>' + L.team + '</small>'; lg.textContent = L.letter; lg.style.background = '#' + L.accent.toString(16).padStart(6,'0'); lg.style.color = '#' + L.nose.toString(16).padStart(6,'0');
}
function selLoop(){
  if(!selActive) return;
  if(!selDrag && performance.now() - selLast > 1800) selRot += 0.008;                                      // auto-rotate
  selCar.rotation.y = selRot;
  const want = selZoom ? 6.8 : 11.5; selDist += (want - selDist)*0.1;
  selCam.aspect = camera.aspect; selCam.position.set(0, selDist*0.28, selDist); selCam.lookAt(0, 0.9, 0); selCam.updateProjectionMatrix();
  renderer.render(selScene, selCam); requestAnimationFrame(selLoop);
}
function openSel(){ document.body.classList.add('selOpen'); menuEl.style.display = 'none'; missionsEl.style.display = 'none'; overlay.style.display = 'none'; lobbyEl.style.display = 'none'; selActive = true; selZoom = false; selLast = performance.now(); buildSel(); document.getElementById('carSel').style.display = 'block'; canvas.style.touchAction = 'none'; selLoop(); }
function closeSel(save){
  selActive = false; document.body.classList.remove('selOpen'); document.getElementById('carSel').style.display = 'none';
  if(save){ try{ localStorage.setItem('racer-car', String(carIdx)); }catch(e){} }
  if(carFlow){ carFlow = false; if(save){ openSetup(true); return; } pendingStart = null; if(setupFrom === 'missions') missionsEl.style.display = 'flex'; else menuEl.style.display = 'flex'; return; }
  menuEl.style.display = 'flex'; if(state === 'idle') refreshPreview();
}
const goCar = d => { carIdx = (carIdx + d + CARS.length) % CARS.length; selRot = 0.6; buildSel(); };
document.getElementById('btnCars').addEventListener('click', openSel);
document.getElementById('csBack').addEventListener('click', ()=>closeSel(false));
document.getElementById('csGo').addEventListener('click', ()=>closeSel(true));
document.getElementById('csPrev').addEventListener('click', ()=>goCar(-1));
document.getElementById('csNext').addEventListener('click', ()=>goCar(1));
document.getElementById('csZoom').addEventListener('click', ()=>{ selZoom = !selZoom; });
const CAR_PAINTS = [null, 0xd01f2e, 0x2f9bff, 0x2fd65a, 0xff8a00, 0xffd23a, 0xff4fa0, 0x7b2fd6, 0xf2f2f2, 0x1a1a1f];
document.getElementById('csEdit').addEventListener('click', ()=>{                                         // customise: the WHOLE car changes colour (first option = the original livery)
  const L = CARS[carIdx], i = CAR_PAINTS.indexOf(L.custom == null ? null : L.custom); L.custom = CAR_PAINTS[(i + 1) % CAR_PAINTS.length];
  try{ const pc = JSON.parse(localStorage.getItem('racer-carcol') || '{}'); pc[L.id] = L.custom; localStorage.setItem('racer-carcol', JSON.stringify(pc)); }catch(e){}
  menuCarIdx = -1; buildSel();
});
canvas.addEventListener('pointerdown', e=>{ if(selActive){ selDrag = true; selLast = performance.now(); canvas.dataset.lx = e.clientX; } });
window.addEventListener('pointermove', e=>{ if(selActive && selDrag){ selRot += (e.clientX - parseFloat(canvas.dataset.lx))*0.012; canvas.dataset.lx = e.clientX; selLast = performance.now(); } });
window.addEventListener('pointerup', ()=>{ selDrag = false; selLast = performance.now(); });

/* ---- main menu background: a moody studio shot of your car with neon rim lights, slowly turning ---- */
let menuVis = null, menuScene = null, menuCam = null, menuCar = null, menuCarIdx = -1, menuAng = 0.7;
function buildMenuBg(){
  menuScene = new THREE.Scene(); menuCam = new THREE.PerspectiveCamera(34, W/H, 0.1, 100);
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0,0,0,256);
  g.addColorStop(0,'#04060d'); g.addColorStop(0.55,'#10162a'); g.addColorStop(1,'#1d2340'); x.fillStyle = g; x.fillRect(0,0,4,256); menuScene.background = new THREE.CanvasTexture(c);
  menuScene.add(new THREE.HemisphereLight(0x8aa0ff, 0x101428, 0.6));
  const key = new THREE.DirectionalLight(0xfff0dd, 1.1); key.position.set(-6,7,6); menuScene.add(key);
  const rA = new THREE.PointLight(0xff3da8, 2.4, 24); rA.position.set(-5,2,-6); menuScene.add(rA);
  const rB = new THREE.PointLight(0x2fe0ff, 2.4, 24); rB.position.set(6,2,-5); menuScene.add(rB);
  [[-2.6,0.5],[2.6,-0.5]].forEach(a=>{                                                                         // overhead showroom lights: a spot + a visible beam + a light bar
    const sp = new THREE.SpotLight(0xffffff, 2.8, 34, 0.42, 0.55, 1); sp.position.set(a[0],12,a[1]); sp.target.position.set(0,0,0); menuScene.add(sp, sp.target);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(3.6,12,28,1,true), new THREE.MeshBasicMaterial({color:0xcfe0ff, transparent:true, opacity:0.07, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false})); beam.position.set(a[0]*0.5,6,a[1]*0.5); menuScene.add(beam);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2,0.16,0.5), new THREE.MeshBasicMaterial({color:0xffffff})); bar.position.set(a[0],12,a[1]); menuScene.add(bar);
  });
  const rad = st=>{ const k = document.createElement('canvas'); k.width = k.height = 256; const q = k.getContext('2d'), r = q.createRadialGradient(128,128,0,128,128,128); st.forEach(a=>r.addColorStop(a[0], a[1])); q.fillStyle = r; q.fillRect(0,0,256,256); return new THREE.CanvasTexture(k); };
  const glow = new THREE.Mesh(new THREE.CircleGeometry(13,48), new THREE.MeshBasicMaterial({map:rad([[0,'rgba(90,120,255,.55)'],[0.5,'rgba(60,80,200,.18)'],[1,'rgba(0,0,0,0)']]), transparent:true, depthWrite:false}));
  glow.rotation.x = -Math.PI/2; glow.position.y = 0.01; menuScene.add(glow);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(10,4.4), new THREE.MeshBasicMaterial({map:rad([[0,'rgba(0,0,0,.75)'],[1,'rgba(0,0,0,0)']]), transparent:true, depthWrite:false}));
  sh.rotation.x = -Math.PI/2; sh.position.y = 0.02; menuScene.add(sh);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2,0.03,8,96), new THREE.MeshBasicMaterial({color:0x45e0ff, transparent:true, opacity:0.55}));
  ring.rotation.x = Math.PI/2; ring.position.y = 0.05; menuScene.add(ring);
}
function menuLoop(){
  requestAnimationFrame(menuLoop);
  const mv = menuEl.style.display !== 'none'; if(mv !== menuVis){ menuVis = mv; document.body.classList.toggle('menuOpen', mv); }        // no steering / ACC / BRAKE behind the menu
  if(menuEl.style.display === 'none' || selActive) return;
  if(!menuScene) buildMenuBg();
  if(menuCarIdx !== carIdx){ if(menuCar) menuScene.remove(menuCar); menuCar = makeF1Car(0x2b2c2d, '#e53935'); applyLivery(menuCar, CARS[carIdx]); menuScene.add(menuCar); menuCarIdx = carIdx; }
  menuAng += 0.0022; menuCam.aspect = camera.aspect; menuCam.position.set(Math.sin(menuAng)*12.5, 1.7, Math.cos(menuAng)*12.5); menuCam.lookAt(-2.2, 0.8, 0); menuCam.updateProjectionMatrix();
  renderer.render(menuScene, menuCam);
}
menuLoop();
let _lt = performance.now(), _acc = 0, _n = 0, _q = 0;                                  // keeps phones smooth: if frames get slow, drop resolution, then shadows
(function perfWatch(){
  const t = performance.now(); _acc += Math.min(t - _lt, 60); _lt = t;
  if(++_n >= 60){ const avg = _acc/_n; _acc = 0; _n = 0; if(avg > 40 && _q < 1){ _q++; renderer.setPixelRatio(0.85); resize(); /* only a small resolution step, and only when it is really slow: your Graphics choice and shadows stay */ } }
  requestAnimationFrame(perfWatch);
})();
const btnTrack = document.getElementById('btnTrack');
function paintTrack(){ btnTrack.textContent = trackMode === 'classic' ? '🗺️ Track: Classic (the original)' : '🗺️ Track: Random every race'; }
paintTrack();
btnTrack.addEventListener('click', ()=>{
  trackMode = trackMode === 'classic' ? 'random' : 'classic';
  try{ localStorage.setItem('racer-track', trackMode); }catch(e){}
  paintTrack();
  buildTrack(); resetGame(); snapCamera(); drawMap(); renderer.render(scene, camera);          // show the chosen track behind the menu
});

document.getElementById('camBtn').addEventListener('click', toggleCam);
document.addEventListener('keydown', e=>{
  if(/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
  if(e.key === 'c' || e.key === 'C') toggleCam();
});

startBtn.addEventListener('click', startGame);
document.getElementById('btnSingle').addEventListener('click', startGame);
document.getElementById('btnRoom').addEventListener('click', openLobby);
document.getElementById('btnCreate').addEventListener('click', ()=>{
  const c='abcdefghjkmnpqrstuvwxyz23456789'; let code='';
  for(let i=0;i<4;i++) code += c[Math.floor(Math.random()*c.length)];
  joinRoom(code);
});
document.getElementById('btnJoin').addEventListener('click', ()=>joinRoom(document.getElementById('codeIn').value));
document.getElementById('btnHostStart').addEventListener('click', hostStart);
document.getElementById('btnCodeHost').addEventListener('click', codeHost);
document.getElementById('btnQuickHost').addEventListener('click', quickHost);
document.getElementById('btnQuickJoin').addEventListener('click', quickJoin);
document.getElementById('quickIn').addEventListener('keydown', e=>{ if(e.key==='Enter') quickJoin(); });
document.getElementById('btnCodeJoin').addEventListener('click', ()=>{ codeJoining = true; openLobby(); });
document.getElementById('btnInvite').addEventListener('click', makeInvite);
document.getElementById('btnAccept').addEventListener('click', acceptReply);
document.getElementById('btnMakeReply').addEventListener('click', makeReply);
document.getElementById('btnCopyInvite').addEventListener('click', ()=>copyText(document.getElementById('inviteOut')));
document.getElementById('btnShareInvite').addEventListener('click', ()=>shareText(document.getElementById('inviteOut').value));
document.getElementById('btnCopyReply').addEventListener('click', ()=>copyText(document.getElementById('replyOut')));
document.getElementById('btnShareReply').addEventListener('click', ()=>shareText(document.getElementById('replyOut').value));
document.getElementById('lbPlayers').addEventListener('click', e=>{
  const b = e.target.closest('[data-t]');
  if(b) setTeam(+b.dataset.t);
});
document.getElementById('btnLobbyBack').addEventListener('click', ()=>{
  if(curRoom){ leaveRoom(); openLobby(); }
  else if(codeJoining){ codeJoining = false; openLobby(); }
  else { lobbyEl.style.display = 'none'; menuEl.style.display = 'flex'; }
});
if(window.claude && window.claude.use){
  window.claude.use('room').then(r=>{ roomCap = r; }).catch(()=>{}).then(()=>{
    roomChecked = true;
    if(lobbyEl.style.display === 'flex' && !curRoom) openLobby();
  });
} else { roomChecked = true; }
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', ()=>setTimeout(resize, 250));

/* full-screen button (where the browser allows it) */
{
  const fsBtn = document.getElementById('fsBtn');
  const root = document.documentElement;
  const canFs = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  if(canFs) fsBtn.style.display = 'flex';
  fsBtn.addEventListener('click', ()=>{
    try{
      const on = document.fullscreenElement || document.webkitFullscreenElement;
      if(on){ (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
      else {
        const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
        if(p && p.catch) p.catch(()=>{});
        try{ if(screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(()=>{}); }catch(e){}
      }
    }catch(e){}
  });
}
applyControlUI();
resize();
buildTrack();
resetGame();
snapCamera();
drawMap();
renderer.render(scene, camera);
syncRaceExit();
