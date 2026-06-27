// ═══════════════════════════════════════════════════════════════
//  MASTER OF THE WHEEL — Protótipo Completo
//  Mecânicas: movimento, mira, roda, vida, inimigos, chefão,
//             moedas, vitória, derrota, loja (upgrades + skins)
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const TILE = 40, WALL = 12, WR = 8;
const COLS = Math.ceil(W / TILE), ROWS = Math.ceil(H / TILE);

// ── Velocidades canônicas ─────────────────────────────────────
const SPD_NORMAL = 4;
const SPD_BIG    = 2.5;
const SPD_SMALL  = 5.5;
const SPD_LASER  = 7;

// ── Input ─────────────────────────────────────────────────────
const keys = {};
document.addEventListener('keydown', e => { keys[e.key] = true; e.preventDefault(); });
document.addEventListener('keyup',   e => { keys[e.key] = false; });

const mouse = { x: W / 2, y: H / 2 };
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top)  * (H / r.height);
});

let signal = null, signalAnim = 0;
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  signal = { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  signalAnim = 1;
});

// ── Estado global ─────────────────────────────────────────────
let t = 0;
let phase = 1, level = 1;
let totalCoins = 0;
let gameState = 'playing'; // playing | victory | defeat | boss

// ── Upgrades ──────────────────────────────────────────────────
const upgrades = [
  { id: 'bounce_time', label: 'Tempo de Ricochete', icon: '⏱', desc: 'Roda ricocheteia por mais tempo', level: 0, maxLevel: 5, baseCost: 40, baseVal: 220, perLevel: 60 },
  { id: 'wheel_speed', label: 'Velocidade da Roda', icon: '⚡', desc: 'Roda voa mais rápido',           level: 0, maxLevel: 5, baseCost: 50, baseVal: 4,   perLevel: 0.5 },
  { id: 'aim_lines',   label: 'Linhas de Mira',     icon: '🎯', desc: 'Linhas de previsão de ricochete', level: 0, maxLevel: 3, baseCost: 80, baseVal: 1,   perLevel: 1 },
];
const upgCost = u => Math.floor(u.baseCost * Math.pow(1.6, u.level));
const upgVal  = u => u.baseVal + u.level * u.perLevel;
const getBounceFrames = () => upgVal(upgrades[0]);
const getWheelSpeed   = () => upgVal(upgrades[1]);
const getAimLines     = () => Math.floor(upgVal(upgrades[2]));

// ── Skins ─────────────────────────────────────────────────────
const SKINS = [
  { id: 'cosmic',    label: 'Cósmica',       cost: 0,   owned: true  },
  { id: 'soccer',    label: 'Bola Futebol',  cost: 60,  owned: false },
  { id: 'cd',        label: 'CD',            cost: 60,  owned: false },
  { id: 'carwheel',  label: 'Roda de Carro', cost: 80,  owned: false },
  { id: 'flower',    label: 'Flor',          cost: 70,  owned: false },
  { id: 'yinyang',   label: 'Yin Yang',      cost: 90,  owned: false },
  { id: 'shuriken',  label: 'Shuriken',      cost: 100, owned: false },
  { id: 'star',      label: 'Estrela',       cost: 80,  owned: false },
  { id: 'moon',      label: 'Lua',           cost: 90,  owned: false },
  { id: 'sun',       label: 'Sol',           cost: 100, owned: false },
  { id: 'saturn',    label: 'Saturno',       cost: 120, owned: false },
  { id: 'rainbow',   label: 'Arco-íris',     cost: 130, owned: false },
  { id: 'bamboo',    label: 'Bambolê',       cost: 70,  owned: false },
  { id: 'globe',     label: 'Globo',         cost: 110, owned: false },
  { id: 'yoyo',      label: 'Ioiô',          cost: 80,  owned: false },
  { id: 'boomerang', label: 'Boomerang',     cost: 110, owned: false },
];
let equippedSkin = 'cosmic';

// ── Loja ──────────────────────────────────────────────────────
let shopOpen = false, shopTab = 'upgrades', shopScroll = 0;
const SHOP_X = W / 2, SHOP_Y = 24, SHOP_W = 340, SHOP_H = 380;
const shopBtn = { x: W - 56, y: 8, w: 48, h: 30 };

// ── Saúde ─────────────────────────────────────────────────────
const health = { current: 3, max: 3, immune: false, immuneTimer: 0, flashTimer: 0, IMMUNE_FRAMES: 120 };
function takeDamage(amt) {
  if (health.immune) return;
  health.current = Math.max(0, health.current - amt);
  health.immune = true; health.immuneTimer = health.IMMUNE_FRAMES; health.flashTimer = 18;
  if (health.current <= 0) gameState = 'defeat';
}
function healFull() { health.current = health.max; health.immune = false; health.immuneTimer = 0; health.flashTimer = 0; }
function updateHealth() {
  if (health.immune) { health.immuneTimer--; if (health.immuneTimer <= 0) health.immune = false; }
  if (health.flashTimer > 0) health.flashTimer--;
}

// ── Paredes ───────────────────────────────────────────────────
const walls = [
  { x: 0,      y: 0,      w: W,    h: WALL },
  { x: 0,      y: H-WALL, w: W,    h: WALL },
  { x: 0,      y: 0,      w: WALL, h: H    },
  { x: W-WALL, y: 0,      w: WALL, h: H    },
  // paredes internas fase 1
  { x: 100,    y: 100,    w: 14,   h: 130  },
  { x: 100,    y: 100,    w: 140,  h: 14   },
  { x: 240,    y: 100,    w: 14,   h: 90   },
  { x: W-220,  y: 120,    w: 160,  h: 14   },
  { x: W-220,  y: 120,    w: 14,   h: 110  },
  { x: W-80,   y: 120,    w: 14,   h: 110  },
  { x: 160,    y: H-160,  w: 14,   h: 130  },
  { x: 160,    y: H-160,  w: 120,  h: 14   },
  { x: 420,    y: 200,    w: 140,  h: 14   },
  { x: 420,    y: 200,    w: 14,   h: 100  },
];

// ── Jogador ───────────────────────────────────────────────────
const player = { x: W / 2, y: H - 100, speed: 3 };

// ── Roda do jogador ───────────────────────────────────────────
const wheel = { state: 'hand', x: 0, y: 0, vx: 0, vy: 0, timer: 0, spin: 0, trail: [] };
const RETURN_SPEED = 7;

function launch() {
  const a = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const spd = getWheelSpeed();
  wheel.state = 'flying'; wheel.x = player.x; wheel.y = player.y;
  wheel.vx = Math.cos(a) * spd; wheel.vy = Math.sin(a) * spd;
  wheel.timer = getBounceFrames(); wheel.trail = [];
}

function resolvePlayerWheel() {
  for (const w of walls) {
    const nx = Math.max(w.x, Math.min(wheel.x, w.x + w.w));
    const ny = Math.max(w.y, Math.min(wheel.y, w.y + w.h));
    const dx = wheel.x - nx, dy = wheel.y - ny, d = Math.sqrt(dx*dx + dy*dy) || .001;
    if (d < WR) {
      const p = WR - d, ex = dx/d, ey = dy/d;
      wheel.x += ex*p; wheel.y += ey*p;
      const dt = wheel.vx*ex + wheel.vy*ey;
      wheel.vx -= 2*dt*ex; wheel.vy -= 2*dt*ey;
    }
  }
}

function updateWheel() {
  if (wheel.state === 'flying') {
    wheel.trail.push({ x: wheel.x, y: wheel.y, spin: wheel.spin, life: 1 });
    if (wheel.trail.length > 22) wheel.trail.shift();
    wheel.x += wheel.vx; wheel.y += wheel.vy;
    resolvePlayerWheel(); wheel.spin += .15; wheel.timer--;
    checkBossHit();
    if (wheel.timer <= 0) wheel.state = 'stopped';
  }
  if (wheel.state === 'stopped') {
    wheel.trail = wheel.trail.map(p => ({ ...p, life: p.life - .05 })).filter(p => p.life > 0);
    wheel.spin += .015;
  }
  if (wheel.state === 'returning') {
    wheel.trail.push({ x: wheel.x, y: wheel.y, spin: wheel.spin, life: .8 });
    if (wheel.trail.length > 16) wheel.trail.shift();
    wheel.trail = wheel.trail.map(p => ({ ...p, life: p.life - .07 })).filter(p => p.life > 0);
    const dx = player.x - wheel.x, dy = player.y - wheel.y, d = Math.sqrt(dx*dx + dy*dy) || .001;
    if (d < RETURN_SPEED + 4) { wheel.state = 'hand'; wheel.trail = []; }
    else { wheel.x += dx/d * RETURN_SPEED; wheel.y += dy/d * RETURN_SPEED; wheel.spin += .2; }
  }
}

// ── Inimigos ──────────────────────────────────────────────────
const VISION_RANGE = 140, ATTACK_PAUSE = 90;
const ENEMY_WHEEL_FRAMES = 30; // fase 1: 0.5s

function makeStatic(x, y, f) {
  return { type: 'static', x, y, facing: f, state: 'idle', pauseTimer: 0, alertTimer: 0, dead: false };
}
function makeMoving(x, y, wps) {
  return { type: 'moving', x, y, facing: 0, state: 'patrol', pauseTimer: 0, alertTimer: 0,
           waypoints: wps, wpIndex: 0, returnX: x, returnY: y, dead: false };
}

let enemies = [];
let enemyWheels = [];

function initEnemies() {
  if (level < 10) {
    enemies = [
      makeStatic(180, 160, Math.PI / 2),
      makeStatic(W - 180, 160, Math.PI / 2),
      makeMoving(120, 300, [{ x:120,y:300 },{ x:120,y:420 },{ x:300,y:420 },{ x:300,y:300 }]),
    ];
  }
  enemyWheels = [];
}

function spawnEnemyWheel(e, bouncing) {
  const a = Math.atan2(player.y - e.y, player.x - e.x);
  enemyWheels.push({ x: e.x, y: e.y, vx: Math.cos(a)*SPD_NORMAL, vy: Math.sin(a)*SPD_NORMAL,
                     spin: 0, timer: ENEMY_WHEEL_FRAMES, bouncing });
}

function canSee(ex, ey, f, range, half) {
  const dx = player.x - ex, dy = player.y - ey;
  if (Math.sqrt(dx*dx + dy*dy) > range) return false;
  let diff = Math.atan2(dy, dx) - f;
  while (diff >  Math.PI) diff -= 2*Math.PI;
  while (diff < -Math.PI) diff += 2*Math.PI;
  return Math.abs(diff) < half;
}

function updateEnemies() {
  for (const e of enemies) {
    if (e.dead) continue;
    // acerto pela roda do jogador
    if (wheel.state === 'flying') {
      const dx = wheel.x - e.x, dy = wheel.y - e.y;
      if (Math.sqrt(dx*dx + dy*dy) < WR + 16) {
        e.dead = true;
        totalCoins += 5 + phase * 2;
        continue;
      }
    }
    const sees = canSee(e.x, e.y, e.facing, VISION_RANGE, Math.PI / 2.2);
    if (e.type === 'static') {
      if (e.state === 'idle') { if (sees) e.state = 'alert'; }
      else if (e.state === 'alert') { e.facing = Math.atan2(player.y-e.y, player.x-e.x); e.state = 'pausing'; e.pauseTimer = ATTACK_PAUSE; }
      else if (e.state === 'pausing') { e.pauseTimer--; e.facing = Math.atan2(player.y-e.y, player.x-e.x); if (e.pauseTimer <= 0) { spawnEnemyWheel(e, true); e.state = 'cooldown'; e.alertTimer = 90; } }
      else if (e.state === 'cooldown') { e.alertTimer--; if (e.alertTimer <= 0) e.state = sees ? 'alert' : 'idle'; }
    } else {
      const seesM = canSee(e.x, e.y, e.facing, 160, Math.PI / 1.8);
      if (e.state === 'patrol') {
        const wp = e.waypoints[e.wpIndex], dx = wp.x-e.x, dy = wp.y-e.y, dist = Math.sqrt(dx*dx+dy*dy)||.001;
        if (dist < 4) e.wpIndex = (e.wpIndex+1) % e.waypoints.length;
        else { e.x += dx/dist*1.2; e.y += dy/dist*1.2; e.facing = Math.atan2(dy,dx); }
        if (seesM) { e.returnX = e.x; e.returnY = e.y; e.state = 'chase'; }
      } else if (e.state === 'chase') {
        const dx = player.x-e.x, dy = player.y-e.y, dist = Math.sqrt(dx*dx+dy*dy)||.001;
        e.facing = Math.atan2(dy, dx);
        if (dist > 8) { e.x += dx/dist*1.7; e.y += dy/dist*1.7; }
        if (!canSee(e.x,e.y,e.facing,210,Math.PI/1.4)) e.state = 'returning';
        if (dist < 90 && e.alertTimer <= 0) { e.state = 'pausing'; e.pauseTimer = ATTACK_PAUSE; e.alertTimer = 120; }
      } else if (e.state === 'pausing') {
        e.pauseTimer--; e.facing = Math.atan2(player.y-e.y, player.x-e.x);
        if (e.pauseTimer <= 0) { spawnEnemyWheel(e, false); e.state = seesM ? 'chase' : 'returning'; }
      } else if (e.state === 'returning') {
        const dx = e.returnX-e.x, dy = e.returnY-e.y, dist = Math.sqrt(dx*dx+dy*dy)||.001;
        e.facing = Math.atan2(dy, dx);
        if (dist < 4) e.state = 'patrol'; else { e.x += dx/dist*1.2; e.y += dy/dist*1.2; }
        if (seesM) e.state = 'chase';
      }
      if (e.alertTimer > 0) e.alertTimer--;
    }
  }
  // todos mortos → vitória (só em níveis normais)
  if (level < 10 && enemies.length > 0 && enemies.every(e => e.dead) && gameState === 'playing') {
    healFull();
    totalCoins += 10 + phase * 5;
    startVictory();
  }
}

function updateEnemyWheels() {
  for (let i = enemyWheels.length - 1; i >= 0; i--) {
    const ew = enemyWheels[i];
    ew.x += ew.vx; ew.y += ew.vy; ew.spin += .15; ew.timer--;
    if (ew.bouncing) {
      for (const w of walls) {
        const nx = Math.max(w.x,Math.min(ew.x,w.x+w.w)), ny = Math.max(w.y,Math.min(ew.y,w.y+w.h));
        const dx = ew.x-nx, dy = ew.y-ny, d = Math.sqrt(dx*dx+dy*dy)||.001;
        if (d < WR) { const p=WR-d,ex=dx/d,ey=dy/d; ew.x+=ex*p; ew.y+=ey*p; const dt=ew.vx*ex+ew.vy*ey; ew.vx-=2*dt*ex; ew.vy-=2*dt*ey; }
      }
    } else {
      let hit = false;
      for (const w of walls) { const nx=Math.max(w.x,Math.min(ew.x,w.x+w.w)),ny=Math.max(w.y,Math.min(ew.y,w.y+w.h)); if(Math.sqrt((ew.x-nx)**2+(ew.y-ny)**2)<WR){hit=true;break;} }
      if (hit) { enemyWheels.splice(i,1); continue; }
    }
    if (Math.sqrt((player.x-ew.x)**2+(player.y-ew.y)**2) < WR+14) { takeDamage(1); enemyWheels.splice(i,1); continue; }
    // roda do jogador destrói rodas inimigas normais (não as do chefão)
    if (wheel.state === 'flying' && Math.sqrt((wheel.x-ew.x)**2+(wheel.y-ew.y)**2) < WR*2.2) { enemyWheels.splice(i,1); continue; }
    if (ew.timer <= 0) enemyWheels.splice(i,1);
  }
}

// ── CHEFÃO (Nível 10) ─────────────────────────────────────────
const BOSS_X = W/2, BOSS_Y = 110;
const EXHAUST_FRAMES = 180, INTERVAL_FRAMES = 180;
const BOTTOM_TARGETS = [
  { x: WALL+20,                y: H-WALL },
  { x: WALL+(W-WALL*2)*0.25,   y: H-WALL },
  { x: W/2,                    y: H-WALL },
  { x: WALL+(W-WALL*2)*0.75,   y: H-WALL },
  { x: W-WALL-20,              y: H-WALL },
];

const boss = {
  hp: 3, state: 'interval', attackIndex: 0,
  intervalTimer: INTERVAL_FRAMES, exhaustTimer: 0,
  shield: true, hitThisExhaust: false, deathAnim: 0,
  multiTimer: 0, multiCount: 0,
};
let bossProjs = [];

function resetBoss() {
  Object.assign(boss, { hp:3, state:'interval', attackIndex:0,
    intervalTimer:INTERVAL_FRAMES, exhaustTimer:0, shield:true,
    hitThisExhaust:false, deathAnim:0, multiTimer:0, multiCount:0 });
  bossProjs = [];
}

function finishBossSequence() {
  if (boss.attackIndex % 3 === 0) {
    boss.state = 'exhausted'; boss.exhaustTimer = EXHAUST_FRAMES;
    boss.shield = false; boss.hitThisExhaust = false;
  } else { boss.state = 'interval'; boss.intervalTimer = INTERVAL_FRAMES; }
}

function fireBossAttack() {
  const atk = boss.attackIndex % 3;
  if (atk === 0) {
    const base = Math.atan2(player.y-BOSS_Y, player.x-BOSS_X), sp = 25*Math.PI/180;
    [-sp,0,sp].forEach(o => { const a=base+o; bossProjs.push({x:BOSS_X,y:BOSS_Y+30,vx:Math.cos(a)*SPD_NORMAL,vy:Math.sin(a)*SPD_NORMAL,spin:0,timer:220,big:false,bouncing:false}); });
    boss.attackIndex++; finishBossSequence();
  } else if (atk === 1) {
    const a = Math.atan2(player.y-BOSS_Y, player.x-BOSS_X);
    bossProjs.push({ x:BOSS_X,y:BOSS_Y+30,vx:Math.cos(a)*SPD_BIG,vy:Math.sin(a)*SPD_BIG,spin:0,timer:600,big:true,bouncing:true });
    boss.attackIndex++; finishBossSequence();
  } else {
    boss.state = 'attacking'; boss.multiTimer = 0; boss.multiCount = 0;
  }
}

function checkBossHit() {
  if (level !== 10) return;
  if (wheel.state !== 'flying') return;
  if (boss.state !== 'exhausted' || boss.hitThisExhaust || boss.shield) return;
  if (Math.sqrt((wheel.x-BOSS_X)**2+(wheel.y-BOSS_Y)**2) < 32) {
    boss.hitThisExhaust = true; boss.hp--;
    if (boss.hp <= 0) {
      boss.state = 'dead'; boss.deathAnim = 0;
      totalCoins += 100;
      setTimeout(() => startVictory(), 2000);
    } else { boss.state = 'interval'; boss.shield = true; boss.intervalTimer = INTERVAL_FRAMES; boss.exhaustTimer = 0; }
  }
}

function updateBoss() {
  if (level !== 10) return;
  if (boss.state === 'dead') return;
  if (boss.state === 'interval') { boss.intervalTimer--; if (boss.intervalTimer <= 0) fireBossAttack(); return; }
  if (boss.state === 'attacking') {
    boss.multiTimer++;
    if (boss.multiCount < 5 && boss.multiTimer % 55 === 1) {
      const tgt = BOTTOM_TARGETS[boss.multiCount];
      const a = Math.atan2(tgt.y-BOSS_Y, tgt.x-BOSS_X);
      bossProjs.push({ x:BOSS_X,y:BOSS_Y+30,vx:Math.cos(a)*SPD_NORMAL,vy:Math.sin(a)*SPD_NORMAL,spin:0,timer:280,big:false,bouncing:false });
      boss.multiCount++;
    }
    if (boss.multiCount >= 5 && boss.multiTimer > 5*55+20) { boss.attackIndex++; finishBossSequence(); }
    return;
  }
  if (boss.state === 'exhausted') {
    boss.exhaustTimer--;
    if (boss.exhaustTimer <= 0 && !boss.hitThisExhaust) { boss.state = 'interval'; boss.shield = true; boss.intervalTimer = INTERVAL_FRAMES; }
  }
}

function updateBossProjs() {
  for (let i = bossProjs.length-1; i >= 0; i--) {
    const p = bossProjs[i];
    p.x += p.vx; p.y += p.vy; p.spin += .12; p.timer--;
    const R = p.big ? WR*2.2 : WR;
    if (p.bouncing) {
      for (const w of walls) { const nx=Math.max(w.x,Math.min(p.x,w.x+w.w)),ny=Math.max(w.y,Math.min(p.y,w.y+w.h)); const dx=p.x-nx,dy=p.y-ny,d=Math.sqrt(dx*dx+dy*dy)||.001; if(d<R){const pen=R-d,ex=dx/d,ey=dy/d;p.x+=ex*pen;p.y+=ey*pen;const dt=p.vx*ex+p.vy*ey;p.vx-=2*dt*ex;p.vy-=2*dt*ey;} }
    } else {
      let hit=false; for(const w of walls){const nx=Math.max(w.x,Math.min(p.x,w.x+w.w)),ny=Math.max(w.y,Math.min(p.y,w.y+w.h));if(Math.sqrt((p.x-nx)**2+(p.y-ny)**2)<R){hit=true;break;}} if(hit){bossProjs.splice(i,1);continue;}
    }
    if (Math.sqrt((player.x-p.x)**2+(player.y-p.y)**2) < R+14) { takeDamage(p.big?1.5:1); bossProjs.splice(i,1); continue; }
    // rodas do chefão são imunes à roda do jogador
    if (p.timer <= 0) bossProjs.splice(i,1);
  }
}

// ── Vitória ───────────────────────────────────────────────────
const victory = { active:false, meter:0, meterDir:1, meterSpeed:.008, stopped:false, reward:0, animTimer:0, coinPop:[] };
function coinsRange() { const base=20+phase*15, bonus=level*5; return { min:base, max:base+bonus+60 }; }

function startVictory() {
  gameState = 'victory';
  victory.active = true; victory.meter = Math.random(); victory.meterDir = Math.random()<.5?1:-1;
  victory.meterSpeed = .007 + Math.random()*.005; victory.stopped = false; victory.reward = 0;
  victory.animTimer = 0; victory.coinPop = [];
}

function stopMeter() {
  if (victory.stopped) return;
  victory.stopped = true;
  const dist = Math.abs(victory.meter-.5)*2;
  const { min, max } = coinsRange();
  victory.reward = Math.round(max-(max-min)*dist);
  totalCoins += victory.reward;
  for (let i=0; i<18; i++) {
    const a=Math.random()*Math.PI*2, sp=2+Math.random()*4;
    victory.coinPop.push({ x:W/2,y:H/2+40,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-3,life:1,r:4+Math.random()*4 });
  }
}

function updateVictory() {
  if (!victory.stopped) {
    victory.meter += victory.meterDir * victory.meterSpeed;
    if (victory.meter >= 1) { victory.meter=1; victory.meterDir=-1; }
    if (victory.meter <= 0) { victory.meter=0; victory.meterDir=1; }
  } else {
    victory.animTimer++;
    victory.coinPop = victory.coinPop.map(p=>({...p,x:p.x+p.vx,y:p.y+p.vy,vy:p.vy+.18,life:p.life-.025})).filter(p=>p.life>0);
  }
}

function nextLevel() {
  victory.active = false; gameState = 'playing';
  level++; if (level > 10) { level=1; phase=Math.min(10,phase+1); }
  initEnemies();
  if (level === 10) { resetBoss(); gameState = 'boss'; }
  wheel.state='hand'; wheel.trail=[];
  player.x=W/2; player.y=H-100;
}

// ── Raycast / mira ────────────────────────────────────────────
function raycastWall(ox, oy, dx, dy) {
  let tMin=Infinity, hx=0, hy=0; const E=.001;
  for (const w of walls) {
    const sides=[
      {px:w.x,    py:w.y,    ex:0,ey:1,len:w.h,nx:-1,ny:0},
      {px:w.x+w.w,py:w.y,    ex:0,ey:1,len:w.h,nx:1, ny:0},
      {px:w.x,    py:w.y,    ex:1,ey:0,len:w.w,nx:0, ny:-1},
      {px:w.x,    py:w.y+w.h,ex:1,ey:0,len:w.w,nx:0, ny:1},
    ];
    for (const s of sides) {
      const den=dx*s.ey-dy*s.ex; if(Math.abs(den)<E)continue;
      const t1=((s.px-ox)*s.ey-(s.py-oy)*s.ex)/den;
      const t2=((s.px-ox)*dy-(s.py-oy)*dx)/den;
      if(t1>E&&t2>=-E&&t2<=s.len+E&&t1<tMin){tMin=t1;hx=s.nx;hy=s.ny;}
    }
  }
  if(tMin===Infinity)tMin=Math.max(W,H)*2;
  return { x:ox+dx*tMin, y:oy+dy*tMin, nx:hx, ny:hy };
}

function computeAimPath(fx, fy, tx, ty, bounces) {
  const ang=Math.atan2(ty-fy,tx-fx); let dx=Math.cos(ang),dy=Math.sin(ang),cx=fx,cy=fy;
  const pts=[{x:cx,y:cy}];
  for(let b=0;b<=bounces;b++){
    const h=raycastWall(cx,cy,dx,dy); pts.push({x:h.x,y:h.y});
    if(b===bounces)break;
    const dot=dx*h.nx+dy*h.ny; dx-=2*dot*h.nx; dy-=2*dot*h.ny;
    cx=h.x+dx*.5; cy=h.y+dy*.5;
  }
  return pts;
}

// ── Input clicks ──────────────────────────────────────────────
canvas.addEventListener('click', e => {
  const r=canvas.getBoundingClientRect();
  const mx=(e.clientX-r.left)*(W/r.width), my=(e.clientY-r.top)*(H/r.height);

  // botão loja
  if (mx>=shopBtn.x&&mx<=shopBtn.x+shopBtn.w&&my>=shopBtn.y&&my<=shopBtn.y+shopBtn.h) { shopOpen=!shopOpen; shopScroll=0; return; }

  if (shopOpen) {
    const tabY=SHOP_Y+36;
    if (my>=tabY&&my<=tabY+26) {
      if (mx>=SHOP_X&&mx<=SHOP_X+SHOP_W/2) { shopTab='upgrades'; shopScroll=0; return; }
      if (mx>=SHOP_X+SHOP_W/2&&mx<=SHOP_X+SHOP_W) { shopTab='skins'; shopScroll=0; return; }
    }
    if (mx<SHOP_X||mx>SHOP_X+SHOP_W||my<SHOP_Y||my>SHOP_Y+SHOP_H) { shopOpen=false; return; }
    const contentY=tabY+28;
    if (shopTab==='upgrades') {
      upgrades.forEach((u,i)=>{
        const iy=contentY+i*92-shopScroll+4;
        const bx=SHOP_X+SHOP_W-96,by=iy+50,bw=84,bh=26;
        if(mx>=bx&&mx<=bx+bw&&my>=by&&my<=by+bh) { if(u.level<u.maxLevel&&totalCoins>=upgCost(u)){totalCoins-=upgCost(u);u.level++;} }
      });
    } else {
      const cols=3,cellW=SHOP_W/cols,cellH=88;
      SKINS.forEach((s,i)=>{
        const col=i%cols,row=Math.floor(i/cols);
        const sx=SHOP_X+col*cellW,sy=contentY+row*cellH-shopScroll+4;
        if(mx>=sx&&mx<=sx+cellW&&my>=sy&&my<=sy+cellH){
          if(!s.owned&&totalCoins>=s.cost){totalCoins-=s.cost;s.owned=true;}
          if(s.owned) equippedSkin=s.id;
        }
      });
    }
    return;
  }

  if (gameState==='defeat') { resetGame(); return; }

  if (gameState==='victory') {
    if (!victory.stopped) stopMeter();
    else nextLevel();
    return;
  }

  if (wheel.state==='hand') launch();
  else if (wheel.state==='flying') wheel.state='stopped';
  else if (wheel.state==='stopped') wheel.state='returning';
});

canvas.addEventListener('wheel', e => {
  if (!shopOpen) return; e.preventDefault();
  shopScroll = Math.max(0, shopScroll + e.deltaY*.4);
}, { passive: false });

// ── Reset ─────────────────────────────────────────────────────
function resetGame() {
  gameState='playing'; phase=1; level=1; totalCoins=0;
  healFull(); wheel.state='hand'; wheel.trail=[];
  player.x=W/2; player.y=H-100;
  initEnemies(); resetBoss(); bossProjs=[];
}

// ════════════════════════════════════════════════════════════════
//  RENDERS
// ════════════════════════════════════════════════════════════════

function drawFloor() {
  for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++) {
    const x=c*TILE,y=r*TILE;
    ctx.fillStyle=((r+c)%2===0)?'#c8a96e':'#b8975e'; ctx.fillRect(x,y,TILE,TILE);
    ctx.strokeStyle='rgba(0,0,0,.07)'; ctx.lineWidth=.5; ctx.strokeRect(x,y,TILE,TILE);
    if((r+c)%3===0){ ctx.strokeStyle='rgba(80,40,0,.1)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x+4,y); ctx.lineTo(x+4,y+TILE); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x+TILE-4,y); ctx.lineTo(x+TILE-4,y+TILE); ctx.stroke(); }
  }
  for (const w of walls) {
    ctx.fillStyle='#5d8a3c'; ctx.fillRect(w.x,w.y,w.w,w.h);
    ctx.strokeStyle='#3d6020'; ctx.lineWidth=1.5; ctx.strokeRect(w.x,w.y,w.w,w.h);
    for(let sy=w.y;sy<w.y+w.h;sy+=24){ ctx.strokeStyle='rgba(0,0,0,.2)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(w.x,sy); ctx.lineTo(w.x+w.w,sy); ctx.stroke(); }
  }
}

function drawSkin(x, y, spin, alpha, skin, R) {
  R = R || WR;
  ctx.save(); ctx.globalAlpha=alpha; ctx.translate(x,y); ctx.rotate(spin);
  switch(skin) {
    case 'cosmic':
      ctx.strokeStyle='#44ddff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      ctx.strokeStyle='rgba(100,200,255,.4)'; ctx.lineWidth=.7; ctx.beginPath(); ctx.arc(0,0,R*.65,0,Math.PI*2); ctx.stroke();
      for(let i=0;i<8;i++){const a=(i/8)*Math.PI*2,a2=((i+.5)/8)*Math.PI*2; ctx.strokeStyle='#88eeff'; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(Math.cos(a)*R,Math.sin(a)*R); ctx.lineTo(Math.cos(a2)*(R+2.5),Math.sin(a2)*(R+2.5)); ctx.lineTo(Math.cos(a+Math.PI/4)*R,Math.sin(a+Math.PI/4)*R); ctx.stroke();}
      ctx.strokeStyle='rgba(100,200,255,.6)'; ctx.lineWidth=.8; ctx.beginPath(); ctx.arc(0,0,2,0,Math.PI*2); ctx.stroke();
      break;
    case 'soccer':
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#222'; ctx.lineWidth=1.5; ctx.stroke();
      ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(0,0,R*.38,0,Math.PI*2); ctx.fill();
      for(let i=0;i<5;i++){const a=i*Math.PI*2/5-Math.PI/2; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.cos(a)*R*.85,Math.sin(a)*R*.85); ctx.strokeStyle='#222'; ctx.lineWidth=.8; ctx.stroke();}
      break;
    case 'star':
      ctx.fillStyle='#f5c842';
      ctx.beginPath(); for(let i=0;i<5;i++){const a=i*Math.PI*2/5-Math.PI/2,ai=a+Math.PI/5; ctx.lineTo(Math.cos(a)*R,Math.sin(a)*R); ctx.lineTo(Math.cos(ai)*R*.42,Math.sin(ai)*R*.42);}
      ctx.closePath(); ctx.fill(); ctx.strokeStyle='#c8960a'; ctx.lineWidth=.8; ctx.stroke();
      break;
    case 'shuriken':
      ctx.fillStyle='#999';
      for(let i=0;i<4;i++){ctx.save();ctx.rotate(i*Math.PI/2);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-R*.38,-R);ctx.lineTo(R*.38,0);ctx.closePath();ctx.fill();ctx.restore();}
      ctx.fillStyle='#bbb'; ctx.beginPath(); ctx.arc(0,0,R*.25,0,Math.PI*2); ctx.fill();
      break;
    case 'yinyang':
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(0,0,R,-Math.PI/2,Math.PI/2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,-R/2,R/2,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(0,R/2,R/2,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(0,-R/2,R*.22,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,R/2,R*.22,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#333'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      break;
    case 'moon':
      ctx.fillStyle='#f5e060'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#b8975e'; ctx.beginPath(); ctx.arc(R*.32,-.5,R*.72,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#c8a020'; ctx.lineWidth=.8; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      break;
    case 'sun':
      ctx.fillStyle='#f5c230'; ctx.beginPath(); ctx.arc(0,0,R*.62,0,Math.PI*2); ctx.fill();
      for(let i=0;i<8;i++){const a=(i/8)*Math.PI*2; ctx.strokeStyle='#f5a010'; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(Math.cos(a)*R*.68,Math.sin(a)*R*.68); ctx.lineTo(Math.cos(a)*R,Math.sin(a)*R); ctx.stroke();}
      break;
    case 'rainbow':
      ['#f00','#f80','#ff0','#0f0','#00f','#80f'].forEach((c,i)=>{ctx.strokeStyle=c;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,R-i*1.1,0,Math.PI*2);ctx.stroke();});
      break;
    case 'flower':
      for(let i=0;i<6;i++){const a=(i/6)*Math.PI*2; ctx.fillStyle=i%2===0?'#ff88cc':'#ffcc44'; ctx.beginPath(); ctx.ellipse(Math.cos(a)*R*.55,Math.sin(a)*R*.55,R*.52,R*.28,a,0,Math.PI*2); ctx.fill();}
      ctx.fillStyle='#ffee00'; ctx.beginPath(); ctx.arc(0,0,R*.32,0,Math.PI*2); ctx.fill();
      break;
    case 'saturn':
      ctx.strokeStyle='rgba(200,160,90,.8)'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.ellipse(0,0,R*1.55,R*.45,Math.PI/7,Math.PI*.55,Math.PI*1.45); ctx.stroke();
      ctx.fillStyle='#e8c870'; ctx.beginPath(); ctx.arc(0,0,R*.7,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='rgba(200,160,90,.8)'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.ellipse(0,0,R*1.55,R*.45,Math.PI/7,Math.PI*1.55,Math.PI*2.45); ctx.stroke();
      break;
    case 'cd':
      const cdg=ctx.createConicGradient(0,0,0); cdg.addColorStop(0,'#f88'); cdg.addColorStop(.33,'#8f8'); cdg.addColorStop(.66,'#88f'); cdg.addColorStop(1,'#f88');
      ctx.fillStyle=cdg; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#ddd'; ctx.beginPath(); ctx.arc(0,0,R*.28,0,Math.PI*2); ctx.fill();
      break;
    case 'carwheel':
      ctx.strokeStyle='#333'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      for(let i=0;i<5;i++){const a=(i/5)*Math.PI*2; ctx.strokeStyle='#444'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(Math.cos(a)*R*.58,Math.sin(a)*R*.58); ctx.lineTo(Math.cos(a)*R,Math.sin(a)*R); ctx.stroke();}
      ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(0,0,R*.22,0,Math.PI*2); ctx.fill();
      break;
    case 'bamboo':
      ctx.strokeStyle='#5aaa2a'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      ctx.fillStyle='rgba(90,170,40,.15)'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      break;
    case 'globe':
      ctx.fillStyle='#2266cc'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#44aa44'; ctx.beginPath(); ctx.ellipse(-R*.15,-R*.3,R*.4,R*.28,-.3,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.ellipse(R*.25,R*.2,R*.3,R*.35,.2,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#1144aa'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      break;
    case 'yoyo':
      ctx.fillStyle='#dd2222'; ctx.beginPath(); ctx.arc(0,0,R,Math.PI/2,3*Math.PI/2); ctx.fill();
      ctx.fillStyle='#ee4444'; ctx.beginPath(); ctx.arc(0,0,R,-Math.PI/2,Math.PI/2); ctx.fill();
      ctx.fillStyle='#ccc'; ctx.beginPath(); ctx.rect(-R*.18,-R*.18,R*.36,R*.36); ctx.fill();
      ctx.strokeStyle='#991111'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
      break;
    case 'boomerang':
      ctx.fillStyle='#b07838';
      ctx.beginPath(); ctx.moveTo(0,-R*.1); ctx.quadraticCurveTo(R*1.1,R*.15,R*.85,R*.95); ctx.quadraticCurveTo(R*.65,R,-R*.1,R*.42); ctx.quadraticCurveTo(-R*.85,R,-R*.85,R*.95); ctx.quadraticCurveTo(-R*1.1,R*.15,0,-R*.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='#7a5020'; ctx.lineWidth=.8; ctx.stroke();
      break;
    default:
      ctx.strokeStyle='#44ddff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
  }
  ctx.restore();
}

function drawAimLine() {
  if (wheel.state !== 'hand') return;
  const path = computeAimPath(player.x, player.y, mouse.x, mouse.y, getAimLines()-1);
  ctx.save();
  for (let i=0;i<path.length-1;i++) {
    ctx.globalAlpha=i===0?.75:.65; ctx.strokeStyle='rgba(100,210,255,1)'; ctx.lineWidth=i===0?2:1.4;
    ctx.setLineDash(i===0?[7,5]:[5,6]); ctx.lineDashOffset=-(t*1.5%12);
    ctx.beginPath(); ctx.moveTo(path[i].x,path[i].y); ctx.lineTo(path[i+1].x,path[i+1].y); ctx.stroke();
    if(i<path.length-2){ ctx.globalAlpha=.8; ctx.setLineDash([]); ctx.fillStyle='#44ddff'; ctx.beginPath(); ctx.arc(path[i+1].x,path[i+1].y,3.5,0,Math.PI*2); ctx.fill(); }
  }
  ctx.setLineDash([]); ctx.globalAlpha=1;
  const ang=Math.atan2(mouse.y-player.y,mouse.x-player.x);
  ctx.save(); ctx.translate(mouse.x,mouse.y); ctx.rotate(ang); ctx.fillStyle='rgba(68,221,255,.7)'; ctx.beginPath(); ctx.moveTo(9,0); ctx.lineTo(-5,-4); ctx.lineTo(-5,4); ctx.closePath(); ctx.fill(); ctx.restore();
  const pulse=.5+.5*Math.sin(t*.08); ctx.globalAlpha=.35+.25*pulse; ctx.strokeStyle='#44ddff'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(player.x,player.y,10+pulse*3,0,Math.PI*2); ctx.stroke();
  ctx.globalAlpha=.5; ctx.strokeStyle='rgba(100,220,255,.6)'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(mouse.x,mouse.y,6,0,Math.PI*2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(mouse.x-9,mouse.y); ctx.lineTo(mouse.x+9,mouse.y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(mouse.x,mouse.y-9); ctx.lineTo(mouse.x,mouse.y+9); ctx.stroke();
  ctx.restore();
}

function drawSignal() {
  if (!signal) return;
  signalAnim = Math.max(0, signalAnim-.025);
  const r=12+(1-signalAnim)*8;
  ctx.save(); ctx.globalAlpha=signalAnim; ctx.strokeStyle='#ff6644'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(signal.x,signal.y,r,0,Math.PI*2); ctx.stroke(); ctx.beginPath(); ctx.arc(signal.x,signal.y,4,0,Math.PI*2); ctx.fillStyle='#ff6644'; ctx.fill(); ctx.restore();
  if (signalAnim<=0) signal=null;
}

function drawEnemy(e) {
  if (e.dead) return;
  // cone de visão
  const range=e.type==='moving'?160:VISION_RANGE, half=e.type==='moving'?Math.PI/1.8:Math.PI/2.2;
  const col=e.state==='pausing'?'rgba(255,80,0,.18)':e.state==='chase'?'rgba(255,160,0,.14)':'rgba(255,255,100,.07)';
  ctx.save(); ctx.beginPath(); ctx.moveTo(e.x,e.y); ctx.arc(e.x,e.y,range,e.facing-half,e.facing+half); ctx.closePath(); ctx.fillStyle=col; ctx.fill(); ctx.restore();
  // sprite
  const S=.52; ctx.save(); ctx.translate(e.x,e.y); if(e.state==='pausing'&&Math.floor(t/6)%2===0)ctx.globalAlpha=.5; ctx.scale(S,S);
  ctx.fillStyle='rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(0,22,14,5,0,0,Math.PI*2); ctx.fill();
  const mv=e.type==='moving'&&(e.state==='patrol'||e.state==='chase'||e.state==='returning');
  const lp=mv?Math.sin(t*.22)*8:0;
  // pernas
  ctx.fillStyle=e.type==='static'?'#1a3a6a':'#5a3010';
  ctx.beginPath(); ctx.moveTo(-6,14); ctx.lineTo(-8,28+lp); ctx.lineTo(-3,32+lp); ctx.lineTo(0,28-lp); ctx.lineTo(0,14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0,14); ctx.lineTo(0,28-lp); ctx.lineTo(4,32-lp); ctx.lineTo(8,28+lp); ctx.lineTo(6,14); ctx.closePath(); ctx.fill();
  // corpo
  ctx.fillStyle=e.type==='static'?'#e8e8e8':'#8B5e3c';
  ctx.beginPath(); ctx.moveTo(-10,-16); ctx.quadraticCurveTo(-11,14,-7,17); ctx.quadraticCurveTo(0,19,7,17); ctx.quadraticCurveTo(11,14,10,-16); ctx.quadraticCurveTo(6,-20,0,-20); ctx.quadraticCurveTo(-6,-20,-10,-16); ctx.fill();
  if(e.type==='static'){ctx.fillStyle='#3a6ab5';ctx.fillRect(-9,-8,18,4);ctx.fillRect(-9,2,18,4);}
  // cabeça
  ctx.fillStyle=e.type==='static'?'#f0c070':'#8B5e3c'; ctx.beginPath(); ctx.arc(0,-28,12,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(-4,-28,2.5,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(4,-28,2.5,0,Math.PI*2); ctx.fill();
  if(e.state!=='idle'&&e.state!=='patrol'){ ctx.fillStyle='#ff4400'; ctx.font='bold 14px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText('!',0,-42); }
  ctx.restore();
}

function drawEnemyWheel(ew) {
  ctx.save(); ctx.translate(ew.x,ew.y); ctx.rotate(ew.spin);
  ctx.strokeStyle='#8B6020'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(0,0,WR,0,Math.PI*2); ctx.stroke();
  for(let i=0;i<8;i++){const a=(i/8)*Math.PI*2,a2=((i+.5)/8)*Math.PI*2; ctx.strokeStyle='#a07030'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(Math.cos(a)*WR,Math.sin(a)*WR); ctx.lineTo(Math.cos(a2)*(WR+3),Math.sin(a2)*(WR+3)); ctx.lineTo(Math.cos(a+Math.PI/4)*WR,Math.sin(a+Math.PI/4)*WR); ctx.stroke();}
  ctx.restore();
}

function drawBossProj(p) {
  const R=p.big?WR*2.2:WR;
  ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.spin);
  ctx.strokeStyle=p.big?'#6a3000':'#8B6020'; ctx.lineWidth=p.big?3.5:2; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();
  const teeth=p.big?10:8, ext=p.big?5:3;
  for(let i=0;i<teeth;i++){const a=(i/teeth)*Math.PI*2,a2=((i+.5)/teeth)*Math.PI*2; ctx.strokeStyle='#a07030'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(Math.cos(a)*R,Math.sin(a)*R); ctx.lineTo(Math.cos(a2)*(R+ext),Math.sin(a2)*(R+ext)); ctx.lineTo(Math.cos(a+Math.PI*2/teeth)*R,Math.sin(a+Math.PI*2/teeth)*R); ctx.stroke();}
  ctx.restore();
}

function drawBoss() {
  if (level !== 10) return;
  if (boss.state === 'dead') {
    boss.deathAnim++;
    const prog=Math.min(1,boss.deathAnim/120);
    for(let i=0;i<10;i++){const a=(i/10)*Math.PI*2+boss.deathAnim*.04,r=prog*70; ctx.globalAlpha=Math.max(0,1-prog); ctx.fillStyle=`hsl(${20+i*18},90%,60%)`; ctx.beginPath(); ctx.arc(BOSS_X+Math.cos(a)*r,BOSS_Y+Math.sin(a)*r,7*(1-prog),0,Math.PI*2); ctx.fill();}
    ctx.globalAlpha=1;
    if(boss.deathAnim>90){ctx.fillStyle='#f5c842';ctx.font='bold 28px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#f5a010';ctx.shadowBlur=14;ctx.fillText('✨ PROFESSOR DERROTADO! ✨',W/2,H/2);ctx.shadowBlur=0;}
    return;
  }
  ctx.save(); ctx.translate(BOSS_X,BOSS_Y);
  if(boss.shield){ const sp=.5+.5*Math.sin(t*.07); ctx.save(); ctx.globalAlpha=.12+.06*sp; ctx.fillStyle='#2255cc'; ctx.beginPath(); ctx.arc(0,0,46,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=.4+.15*sp; ctx.strokeStyle='#4488ff'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(0,0,46,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=.2; ctx.strokeStyle='#88aaff'; ctx.lineWidth=1; for(let i=0;i<6;i++){const a=(i/6)*Math.PI*2; ctx.beginPath(); ctx.moveTo(Math.cos(a)*46,Math.sin(a)*46); ctx.lineTo(Math.cos(a+Math.PI/3)*46,Math.sin(a+Math.PI/3)*46); ctx.stroke();} ctx.restore(); }
  if(boss.state==='exhausted'){ const fl=Math.sin(t*.25)>.0?1:0; ctx.save(); ctx.globalAlpha=.2*fl; ctx.fillStyle='#ffdd00'; ctx.beginPath(); ctx.arc(0,0,42,0,Math.PI*2); ctx.fill(); ctx.restore(); }
  const S=1; ctx.scale(S,S);
  // corpo
  ctx.fillStyle='#2a2a6a'; ctx.beginPath(); ctx.moveTo(-18,-10); ctx.quadraticCurveTo(-20,20,-14,28); ctx.quadraticCurveTo(0,34,14,28); ctx.quadraticCurveTo(20,20,18,-10); ctx.quadraticCurveTo(10,-16,0,-16); ctx.quadraticCurveTo(-10,-16,-18,-10); ctx.fill(); ctx.strokeStyle='#1a1a5a'; ctx.lineWidth=1; ctx.stroke();
  ctx.strokeStyle='#4444aa'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(0,-16); ctx.lineTo(0,28); ctx.stroke();
  ctx.fillStyle='#f5c842'; ctx.fillRect(-8,-8,16,4);
  ctx.fillStyle='#2a2a6a'; ctx.beginPath(); ctx.moveTo(-18,-8); ctx.quadraticCurveTo(-28,0,-26,14); ctx.lineTo(-20,12); ctx.quadraticCurveTo(-22,2,-14,-4); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(18,-8); ctx.quadraticCurveTo(28,0,26,14); ctx.lineTo(20,12); ctx.quadraticCurveTo(22,2,14,-4); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#f0c878'; ctx.beginPath(); ctx.arc(-26,14,5,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(26,14,5,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#1a1a5a'; ctx.fillRect(-12,26,10,18); ctx.fillRect(2,26,10,18); ctx.fillStyle='#222'; ctx.fillRect(-14,42,12,6); ctx.fillRect(1,42,12,6);
  ctx.fillStyle='#f0c878'; ctx.beginPath(); ctx.arc(0,-28,18,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#eee'; ctx.beginPath(); ctx.arc(-16,-24,6,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(16,-24,6,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#f0c878'; ctx.beginPath(); ctx.arc(0,-32,10,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#333'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(-7,-28,5,0,Math.PI*2); ctx.stroke(); ctx.beginPath(); ctx.arc(7,-28,5,0,Math.PI*2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-2,-28); ctx.lineTo(2,-28); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-12,-28); ctx.lineTo(-14,-26); ctx.stroke(); ctx.beginPath(); ctx.moveTo(12,-28); ctx.lineTo(14,-26); ctx.stroke();
  ctx.fillStyle='#333'; ctx.beginPath(); ctx.arc(-7,-28,2,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(7,-28,2,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#aaa'; ctx.beginPath(); ctx.ellipse(0,-20,8,3,0,0,Math.PI*2); ctx.fill();
  if(boss.state==='exhausted'){ ctx.strokeStyle='#888'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(-5,-14); ctx.lineTo(5,-14); ctx.stroke(); ctx.fillStyle='#88ccff'; ctx.beginPath(); ctx.arc(14,-18,3,0,Math.PI*2); ctx.fill(); ctx.fillStyle='rgba(255,220,80,.9)'; ctx.font='bold 14px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText('💫',0,-48); }
  ctx.restore();
}

function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-r);ctx.arcTo(x+w,y+h,x+w-r,y+h,r);ctx.lineTo(x+r,y+h);ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();}

function drawHeart(cx,cy,r,color,fill,frac){
  ctx.save();ctx.translate(cx,cy);const s=r/10;ctx.scale(s,s);
  ctx.beginPath();ctx.moveTo(0,3);ctx.bezierCurveTo(-10,-5,-10,-13,0,-11);ctx.bezierCurveTo(10,-13,10,-5,0,3);ctx.closePath();
  if(fill){if(frac&&frac<1){ctx.save();ctx.clip();ctx.fillStyle=color;ctx.fillRect(-12,(-13-3)*frac+3,24,16);ctx.restore();}else{ctx.fillStyle=color;ctx.fill();}}
  else{ctx.strokeStyle=color;ctx.lineWidth=1.5/s;ctx.stroke();}ctx.restore();
}

function drawHearts(){
  for(let i=0;i<3;i++){
    const f=Math.min(1,Math.max(0,health.current-i));
    drawHeart(16+i*26+10,16+10,10,'#44222255',false);
    if(f>=1)drawHeart(16+i*26+10,16+10,10,'#e8401a',true);
    else if(f>=.75)drawHeart(16+i*26+10,16+10,10,'#e8401a',true,.75);
    else if(f>=.5)drawHeart(16+i*26+10,16+10,10,'#e8401a',true,.5);
    else if(f>=.25)drawHeart(16+i*26+10,16+10,10,'#e8401a',true,.25);
    drawHeart(16+i*26+10,16+10,10,'#ffffff55',false);
  }
}

function drawCoinHUD(){
  ctx.save();ctx.fillStyle='rgba(0,0,0,.4)';rr(8,48,90,22,6);ctx.fill();
  ctx.fillStyle='#f5c842';ctx.beginPath();ctx.arc(22,59,8,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d0a010';ctx.lineWidth=1.5;ctx.stroke();
  ctx.fillStyle='#d0a010';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('$',22,59);
  ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(totalCoins,36,59);ctx.restore();
}

function drawLevelHUD(){
  ctx.save();ctx.fillStyle='rgba(0,0,0,.4)';rr(W/2-80,6,160,22,6);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`Fase ${phase} · Nível ${level}/10`,W/2,17);ctx.restore();
}

function drawEnemyCountHUD(){
  if (level === 10) return;
  const alive=enemies.filter(e=>!e.dead).length;
  ctx.save();ctx.fillStyle='rgba(0,0,0,.4)';rr(W/2-55,H-32,110,22,6);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`inimigos: ${alive}`,W/2,H-21);ctx.restore();
}

function drawBossHP(){
  if(level!==10||boss.state==='dead')return;
  const bw=130,bh=15,gap=8,startX=W/2-(3*(bw+gap)-gap)/2,y=H-36;
  for(let i=0;i<3;i++){
    const filled=i<boss.hp,cur=i===boss.hp-1,x=startX+i*(bw+gap);
    ctx.fillStyle='#1a0a0a';ctx.beginPath();ctx.roundRect(x,y,bw,bh,4);ctx.fill();
    if(filled){const pulse=cur?.5+.5*Math.sin(t*.1):1;ctx.fillStyle=cur?`rgba(220,40,40,${.7+.3*pulse})`:'#cc2222';ctx.beginPath();ctx.roundRect(x+1,y+1,bw-2,bh-2,3);ctx.fill();ctx.fillStyle='rgba(255,150,150,.3)';ctx.beginPath();ctx.roundRect(x+2,y+2,bw-4,4,2);ctx.fill();}
    ctx.strokeStyle=cur?'#ff4444':'#882222';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(x,y,bw,bh,4);ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`HP ${i+1}`,x+bw/2,y+bh/2);
  }
  let lbl='',col='#88aaff';
  if(boss.state==='exhausted'){lbl=`⚡ EXAUSTO! ATAQUE AGORA! (${(boss.exhaustTimer/60).toFixed(1)}s)`;col='#ffdd44';}
  else if(boss.state==='interval'){lbl=`🛡 IMUNE — ataque ${boss.attackIndex%3+1}/3 em ${(boss.intervalTimer/60).toFixed(1)}s`;}
  else if(boss.state==='attacking'){lbl=`🛡 ATAQUE 3 — roda ${boss.multiCount}/5`;col='#ff8844';}
  ctx.fillStyle=col;ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText(lbl,W/2,y-4);
}

function drawShopBtn(){
  ctx.save();ctx.fillStyle=shopOpen?'#2255cc':'rgba(0,0,0,.5)';ctx.beginPath();ctx.roundRect(shopBtn.x,shopBtn.y,shopBtn.w,shopBtn.h,6);ctx.fill();ctx.strokeStyle=shopOpen?'#88aaff':'#666';ctx.lineWidth=1;ctx.stroke();ctx.font='16px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🛒',shopBtn.x+shopBtn.w/2,shopBtn.y+shopBtn.h/2);ctx.restore();
}

function drawShop(){
  if(!shopOpen)return;
  const sx=SHOP_X,sy=SHOP_Y,sw=SHOP_W,sh=SHOP_H;
  ctx.save();ctx.fillStyle='#0d1f4a';ctx.beginPath();ctx.roundRect(sx,sy,sw,sh,10);ctx.fill();ctx.strokeStyle='#2255aa';ctx.lineWidth=1.5;ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('LOJA',sx+sw/2,sy+18);
  const tabY=sy+32;
  ['upgrades','skins'].forEach((tab,i)=>{
    const tx=sx+i*(sw/2),tw=sw/2;
    ctx.fillStyle=shopTab===tab?'#2255cc':'#0a1530';ctx.beginPath();ctx.roundRect(tx+2,tabY,tw-4,26,4);ctx.fill();ctx.strokeStyle=shopTab===tab?'#88aaff':'#334';ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle=shopTab===tab?'#fff':'#88aacc';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tab==='upgrades'?'⬆ UPGRADES':'🎨 SKINS',tx+tw/2,tabY+13);
  });
  const contentY=tabY+30,contentH=sh-(contentY-sy)-8;
  ctx.save();ctx.beginPath();ctx.rect(sx,contentY,sw,contentH);ctx.clip();
  if(shopTab==='upgrades'){
    upgrades.forEach((u,i)=>{
      const iy=contentY+i*92-shopScroll+4; if(iy+86<contentY||iy>contentY+contentH)return;
      ctx.fillStyle='rgba(255,255,255,.05)';ctx.beginPath();ctx.roundRect(sx+6,iy,sw-12,84,6);ctx.fill();ctx.strokeStyle='rgba(100,150,255,.2)';ctx.lineWidth=1;ctx.stroke();
      ctx.font='18px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(u.icon,sx+14,iy+16);
      ctx.fillStyle='#ddeeff';ctx.font='bold 12px sans-serif';ctx.fillText(u.label,sx+36,iy+13);
      ctx.fillStyle='#8899bb';ctx.font='10px sans-serif';ctx.fillText(u.desc,sx+36,iy+27);
      const bx=sx+14,by=iy+38,bw=sw-28,bh=8;
      ctx.fillStyle='#1a2a4a';ctx.beginPath();ctx.roundRect(bx,by,bw,bh,4);ctx.fill();
      if(u.level>0){const g=ctx.createLinearGradient(bx,0,bx+bw,0);g.addColorStop(0,'#2255cc');g.addColorStop(1,'#44ddff');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(bx,by,bw*(u.level/u.maxLevel),bh,4);ctx.fill();}
      ctx.fillStyle='#fff';ctx.font='9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`${u.level}/${u.maxLevel}`,bx+bw/2,by+4);
      const val=upgVal(u),vl=u.id==='bounce_time'?`${(val/60).toFixed(1)}s`:u.id==='wheel_speed'?`vel: ${val.toFixed(1)}`:`${val} linha(s)`;
      ctx.fillStyle='#88ddff';ctx.font='10px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(vl,sx+14,iy+55);
      const maxed=u.level>=u.maxLevel,cost=upgCost(u),afford=totalCoins>=cost;
      const bbx=sx+sw-96,bby=iy+50,bbw=84,bbh=26;
      ctx.fillStyle=maxed?'#334':afford?'#1a6a1a':'#4a1a1a';ctx.beginPath();ctx.roundRect(bbx,bby,bbw,bbh,5);ctx.fill();ctx.strokeStyle=maxed?'#445':afford?'#44aa44':'#aa4444';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=maxed?'#667':afford?'#aaffaa':'#ff8888';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(maxed?'MAX':`💰 ${cost}`,bbx+bbw/2,bby+bbh/2);
    });
  } else {
    const cols=3,cellW=sw/cols,cellH=90;
    SKINS.forEach((s,i)=>{
      const col=i%cols,row=Math.floor(i/cols),sx2=sx+col*cellW,sy2=contentY+row*cellH-shopScroll+4;
      if(sy2+cellH<contentY||sy2>contentY+contentH)return;
      const isEq=equippedSkin===s.id;
      ctx.fillStyle=isEq?'rgba(34,85,200,.35)':'rgba(255,255,255,.04)';ctx.beginPath();ctx.roundRect(sx2+3,sy2+2,cellW-6,cellH-4,6);ctx.fill();ctx.strokeStyle=isEq?'#4488ff':'rgba(100,150,255,.15)';ctx.lineWidth=isEq?1.5:1;ctx.stroke();
      drawSkin(sx2+cellW/2,sy2+30,t*.04,1,s.id,WR);
      ctx.fillStyle=s.owned?'#ddeeff':'#88aacc';ctx.font=(isEq?'bold ':'')+' 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.label,sx2+cellW/2,sy2+48);
      if(isEq){ctx.fillStyle='#44ddff';ctx.font='bold 8px sans-serif';ctx.fillText('EQUIPADA',sx2+cellW/2,sy2+61);}
      else if(s.owned){ctx.fillStyle='#aaffaa';ctx.font='8px sans-serif';ctx.fillText('TOCAR P/EQUIPAR',sx2+cellW/2,sy2+61);}
      else{ctx.fillStyle=totalCoins>=s.cost?'#f5c842':'#ff8888';ctx.font='bold 9px sans-serif';ctx.fillText(`💰 ${s.cost}`,sx2+cellW/2,sy2+61);}
    });
  }
  ctx.restore();ctx.restore();
}

function drawKoko(x, y) {
  if (health.immune && Math.floor(t/5)%2===0) return;
  const S=.55; ctx.save(); ctx.translate(x,y); ctx.scale(S,S);
  ctx.fillStyle='rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0,22,14,5,0,0,Math.PI*2); ctx.fill();
  if(wheel.state==='hand'){ ctx.save(); ctx.translate(12,-4); drawSkin(0,0,t*.04,1,equippedSkin,11); ctx.restore(); }
  const mv=keys['w']||keys['ArrowUp']||keys['s']||keys['ArrowDown']||keys['a']||keys['ArrowLeft']||keys['d']||keys['ArrowRight'];
  const lp=mv?Math.sin(t*.18)*7:0;
  ctx.fillStyle='#3a7bd5';
  ctx.beginPath();ctx.moveTo(-5,14);ctx.lineTo(-5,26+lp);ctx.lineTo(-1,30+lp);ctx.lineTo(3,30-lp);ctx.lineTo(3,14-lp);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(2,14);ctx.lineTo(2,26-lp);ctx.lineTo(6,30-lp);ctx.lineTo(10,30+lp);ctx.lineTo(10,14+lp);ctx.closePath();ctx.fill();
  ctx.fillStyle='#1a1a8a';ctx.fillRect(-7,26+lp,8,4);ctx.fillRect(2,26-lp,8,4);
  ctx.fillStyle='#3a7bd5';ctx.beginPath();ctx.moveTo(-10,-16);ctx.quadraticCurveTo(-11,14,-7,17);ctx.quadraticCurveTo(0,19,7,17);ctx.quadraticCurveTo(11,14,10,-16);ctx.quadraticCurveTo(6,-20,0,-20);ctx.quadraticCurveTo(-6,-20,-10,-16);ctx.fill();
  ctx.strokeStyle='#1a4a9a';ctx.lineWidth=.8;ctx.stroke();
  ctx.fillStyle='#f5a428';ctx.fillRect(-7,-17,14,5);ctx.strokeStyle='#d08010';ctx.lineWidth=.5;ctx.strokeRect(-7,-17,14,5);
  ctx.fillStyle='#f5c842';ctx.beginPath();ctx.arc(0,-28,13,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#1a1a2e';ctx.beginPath();ctx.arc(-4,-29,3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(4,-29,3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-3.5,-29.5,1.2,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(4.5,-29.5,1.2,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#1a1a2e';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,-24,5,.15,Math.PI-.15);ctx.stroke();
  ctx.fillStyle='#e8401a';ctx.beginPath();ctx.moveTo(-9,-38);ctx.lineTo(0,-48);ctx.lineTo(9,-38);ctx.bezierCurveTo(5,-35,-5,-35,-9,-38);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#b02a08';ctx.lineWidth=.7;ctx.stroke();
  ctx.restore();
}

function drawDamageFlash(){if(health.flashTimer>0){ctx.save();ctx.globalAlpha=(health.flashTimer/18)*.35;ctx.fillStyle='#ff2200';ctx.fillRect(0,0,W,H);ctx.restore();}}

function drawVictoryScreen(){
  if(gameState!=='victory')return;
  ctx.save();ctx.fillStyle='rgba(0,0,0,.88)';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#f5c842';ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('NÍVEL CONCLUÍDO!',W/2,H/2-120);
  const mx=W/2-170,my=H/2-70,mw=340,mh=44;
  ctx.fillStyle='#222';rr(mx,my,mw,mh,8);ctx.fill();ctx.strokeStyle='#555';ctx.lineWidth=1.5;ctx.stroke();
  const grad=ctx.createLinearGradient(mx,0,mx+mw,0);
  grad.addColorStop(0,'#e84040');grad.addColorStop(.25,'#f5c842');grad.addColorStop(.5,'#44dd44');grad.addColorStop(.75,'#f5c842');grad.addColorStop(1,'#e84040');
  ctx.fillStyle=grad;rr(mx+2,my+2,mw-4,mh-4,6);ctx.fill();
  ['POUCOS','BOM','ÓTIMO!','BOM','POUCOS'].forEach((lbl,i)=>{ctx.fillStyle='rgba(0,0,0,.5)';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lbl,mx+mw*[.1,.28,.5,.72,.9][i],my+mh/2);});
  const px=mx+victory.meter*mw;
  ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(px,my-3);ctx.lineTo(px-7,-15+my);ctx.lineTo(px+7,-15+my);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(px,my);ctx.lineTo(px,my+mh);ctx.stroke();
  if(!victory.stopped){
    const pulse=.7+.3*Math.sin(t*.12);ctx.globalAlpha=pulse;ctx.fillStyle='#fff';ctx.font='bold 18px sans-serif';ctx.fillText('CLIQUE PARA PARAR!',W/2,H/2+10);ctx.globalAlpha=1;
  } else {
    const{min,max}=coinsRange();
    ctx.fillStyle='#f5c842';ctx.font='bold 24px sans-serif';ctx.fillText(`+${victory.reward} moedas!`,W/2,H/2+10);
    ctx.fillStyle='#aaa';ctx.font='12px sans-serif';ctx.fillText(`(máx: ${max} · mín: ${min})`,W/2,H/2+36);
    victory.coinPop.forEach(p=>{ctx.save();ctx.globalAlpha=p.life;ctx.fillStyle='#f5c842';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d0a010';ctx.lineWidth=1;ctx.stroke();ctx.restore();});
    const pulse2=.8+.2*Math.sin(t*.1);ctx.globalAlpha=pulse2;
    ctx.fillStyle='#2a8a2a';rr(W/2-80,H/2+60,160,36,8);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 14px sans-serif';ctx.fillText('CONTINUAR',W/2,H/2+78);ctx.globalAlpha=1;
  }
  ctx.restore();
}

function drawDefeatScreen(){
  if(gameState!=='defeat')return;
  ctx.save();ctx.fillStyle='rgba(180,0,0,.92)';ctx.fillRect(0,0,W,H);
  const cx=W/2,cy=H/2-50;
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(cx,cy,44,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#900';ctx.beginPath();ctx.ellipse(cx-15,cy-5,10,13,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(cx+15,cy-5,10,13,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(cx-6,cy+12);ctx.lineTo(cx,cy+5);ctx.lineTo(cx+6,cy+12);ctx.closePath();ctx.fill();
  ctx.fillStyle='#fff';ctx.strokeStyle='#900';ctx.lineWidth=1.5;
  for(let i=0;i<5;i++){ctx.fillRect(cx-22+i*10,cy+22,8,14);ctx.strokeRect(cx-22+i*10,cy+22,8,14);}
  ctx.fillStyle='#900';ctx.fillRect(cx-24,cy+20,48,4);
  ctx.fillStyle='#fff';ctx.font='bold 32px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('VOCÊ PERDEU',W/2,H/2+30);
  ctx.fillStyle='#111';rr(W/2-70,H/2+62,140,36,8);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='bold 14px sans-serif';ctx.fillText('REINICIAR',W/2,H/2+80);
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════════
//  LOOP PRINCIPAL
// ═══════════════════════════════════════════════════════════════
function update(){
  if (gameState === 'victory') { updateVictory(); t++; return; }
  if (gameState === 'defeat')  { t++; return; }

  // mover jogador
  let dx=0,dy=0;
  if(keys['w']||keys['ArrowUp'])dy=-1;if(keys['s']||keys['ArrowDown'])dy=1;
  if(keys['a']||keys['ArrowLeft'])dx=-1;if(keys['d']||keys['ArrowRight'])dx=1;
  if(dx&&dy){dx*=.707;dy*=.707;}
  player.x=Math.max(20,Math.min(W-20,player.x+dx*player.speed));
  player.y=Math.max(20,Math.min(H-20,player.y+dy*player.speed));

  updateWheel();
  updateEnemies(); updateEnemyWheels();
  updateBoss(); updateBossProjs();
  updateHealth();

  if(signal){signalAnim=Math.max(0,signalAnim-.025);if(signalAnim<=0)signal=null;}
  t++;
}

function render(){
  ctx.clearRect(0,0,W,H);
  drawFloor();

  // cones de visão
  enemies.forEach(e=>{ if(!e.dead){ const range=e.type==='moving'?160:VISION_RANGE,half=e.type==='moving'?Math.PI/1.8:Math.PI/2.2; const col=e.state==='pausing'?'rgba(255,80,0,.18)':e.state==='chase'?'rgba(255,160,0,.14)':'rgba(255,255,100,.07)'; ctx.save();ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.arc(e.x,e.y,range,e.facing-half,e.facing+half);ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.restore(); }});

  drawSignal();
  drawAimLine();

  // rastro
  wheel.trail.forEach((p,i)=>drawSkin(p.x,p.y,p.spin,p.life*(i/wheel.trail.length)*.18,equippedSkin,WR));
  if(wheel.state!=='hand') drawSkin(wheel.x,wheel.y,wheel.spin,1,equippedSkin,WR);

  enemyWheels.forEach(ew=>drawEnemyWheel(ew));
  bossProjs.forEach(p=>drawBossProj(p));
  enemies.forEach(e=>drawEnemy(e));
  drawBoss();
  drawKoko(player.x,player.y);

  drawDamageFlash();
  drawHearts();
  drawCoinHUD();
  drawLevelHUD();
  drawEnemyCountHUD();
  drawBossHP();
  drawShopBtn();
  drawShop();

  drawVictoryScreen();
  drawDefeatScreen();
}

function loop(){ update(); render(); requestAnimationFrame(loop); }

// ── Inicializar ───────────────────────────────────────────────
initEnemies();
canvas.setAttribute('tabindex','0');
canvas.focus();
loop();
