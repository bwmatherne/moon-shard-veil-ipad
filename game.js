'use strict';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const control = byId('control');
const sound = byId('sound');
const listen = byId('listen');
const audioStatus = byId('audio-status');
const menu = byId('menu');
const start = byId('start');
const touch = byId('touch');
const pad = byId('pad');
const stick = byId('stick');
const joystick = { pointerId: null, x: 0, y: 0 };
const settings = (() => {
  try { return JSON.parse(localStorage.getItem('moon-shard-settings')) || {}; }
  catch { return {}; }
})();
control.value = settings.control === 'Computer' ? 'Computer' : 'Touchscreen';
sound.checked = settings.sound !== false;

const rooms = [
  {
    name: 'Lantern Crossing', objective: 'Find three crests to open the vault.',
    walls: [[94, 64, 43, 40], [343, 64, 43, 40], [94, 184, 43, 40], [343, 184, 43, 40]],
    exits: { up: 1, right: 2, down: 3, left: 4 },
  },
  {
    name: 'Star Terrace', objective: 'The Moon Vault lies north.',
    walls: [[95, 75, 60, 49], [325, 164, 60, 49]],
    enemies: [[152, 181], [332, 101]],
    exits: { up: 8, down: 0 },
  },
  {
    name: 'Moss Gate', objective: 'Follow the trail north toward the orchard.',
    walls: [[118, 52, 28, 64], [118, 172, 28, 64], [284, 96, 34, 96]],
    enemies: [[206, 75], [360, 210]],
    exits: { up: 5, left: 0 },
  },
  {
    name: 'Flooded Cistern', objective: 'Cross the cistern and head east.',
    walls: [[105, 109, 225, 35], [172, 202, 95, 28]],
    enemies: [[92, 180], [360, 160]],
    exits: { up: 0, right: 6 },
  },
  {
    name: 'Slate Quarry', objective: 'The forge lies south of the quarry.',
    walls: [[144, 54, 44, 134], [300, 104, 29, 113]],
    enemies: [[240, 76], [233, 205]],
    exits: { right: 0, down: 7 },
  },
  {
    name: 'Moonroot Orchard', objective: 'Step on all three moon seals.',
    walls: [[110, 83, 55, 44], [310, 83, 55, 44], [222, 153, 36, 45]],
    seals: [[72, 215], [240, 68], [407, 215]],
    enemies: [[184, 187], [303, 178]],
    crest: 'Root', exits: { down: 2 },
  },
  {
    name: 'Echo Gallery', objective: 'Wake both seals to uncover the Tide Crest.',
    walls: [[94, 103, 128, 30], [198, 133, 24, 88], [304, 65, 28, 126]],
    seals: [[72, 220], [382, 66]],
    enemies: [[269, 222], [383, 205]],
    crest: 'Tide', exits: { left: 3 },
  },
  {
    name: 'Ember Forge', objective: 'Defeat the forge wardens for the Ember Crest.',
    walls: [[134, 92, 37, 109], [310, 92, 37, 109]],
    enemies: [[237, 94, 3], [237, 196, 3]],
    crest: 'Ember', exits: { up: 4 },
  },
  {
    name: 'Moon Vault', objective: 'Defeat the vault keeper and take the shard.',
    walls: [[120, 68, 28, 55], [120, 165, 28, 55], [330, 68, 28, 55], [330, 165, 28, 55]],
    enemies: [[240, 129, 7]],
    exits: { down: 1 }, vault: true,
  },
];

const doors = {
  up: { x: 240, y: 30, dx: 0, dy: 1, opposite: 'down', arrow: '▲' },
  right: { x: 450, y: 144, dx: -1, dy: 0, opposite: 'left', arrow: '▶' },
  down: { x: 240, y: 258, dx: 0, dy: -1, opposite: 'up', arrow: '▼' },
  left: { x: 30, y: 144, dx: 1, dy: 0, opposite: 'right', arrow: '◀' },
};
const progress = new Map();
const crests = new Set();
const keys = new Set();
const pointers = new Map();
const keyboard = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'attack',
};
let state = 'title';
let roomIndex = 0;
let room, enemies, seals, player;
let audio, music;
let audioRequest = 0;
let noteIndex = 0;

function tone(hz, duration = .13, level = .06, type = 'triangle') {
  if (!sound.checked || audio?.state !== 'running') return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(level, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}

async function startMusic() {
  if (!sound.checked || music !== undefined) return;
  const request = ++audioRequest;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error('Web Audio unavailable');
    audio ||= new AudioContext();
    await audio.resume();
    if (request !== audioRequest) return;
    if (audio.state !== 'running') throw new Error('Audio is paused');
  } catch {
    if (request !== audioRequest) return;
    audioStatus.textContent = 'Audio could not start. Try Play theme again.';
    audioStatus.hidden = false;
    return;
  }
  const melody = [
    440, 0, 523.25, 659.25, 587.33, 0, 523.25, 440,
    392, 0, 493.88, 587.33, 523.25, 493.88, 392, 0,
    349.23, 440, 523.25, 0, 659.25, 523.25, 440, 0,
    392, 493.88, 587.33, 698.46, 659.25, 0, 440, 0,
  ];
  const bass = [110, 98, 87.31, 98];
  audioStatus.hidden = true;
  listen.textContent = 'Stop theme';
  const playBeat = () => {
    const note = melody[noteIndex % melody.length];
    if (note) tone(note, .17, .045, 'square');
    const root = bass[Math.floor(noteIndex / 8) % bass.length];
    if (noteIndex % 2 === 0) tone(root * (noteIndex % 4 === 0 ? 1 : 1.5), .23, .052);
    noteIndex++;
  };
  playBeat();
  music = setInterval(playBeat, 175);
}

function stopMusic() {
  audioRequest++;
  clearInterval(music);
  music = undefined;
  listen.textContent = 'Play theme';
  audioStatus.hidden = true;
  audio?.suspend().catch(() => {});
}

function centerJoystick() {
  Object.assign(joystick, { pointerId: null, x: 0, y: 0 });
  stick.style.transform = '';
  pad.classList.remove('held');
}

function clearInput() {
  centerJoystick();
  keys.clear();
  for (const { button } of pointers.values()) button.classList.remove('held');
  pointers.clear();
}

function setState(next) {
  clearInput();
  state = next;
  document.body.dataset.gameState = state;
  const playing = state === 'play';
  document.body.classList.toggle('playing', playing);
  menu.hidden = playing;
  byId('hud').hidden = !playing;
  touch.hidden = !playing || control.value !== 'Touchscreen';
  byId('exit').hidden = state !== 'pause';
  if (playing) {
    startMusic();
    return;
  }
  stopMusic();
  const screens = {
    title: ['The Moonlit Ruins', 'Explore the ruins, recover three crests, and open the Moon Vault.', 'Enter the ruins'],
    pause: ['Paused', 'Your progress through the vault is on hold.', 'Resume'],
    lost: ['The lantern went dark', 'The shard is still waiting in the vault.', 'Try again'],
    won: ['Moon shard recovered', 'Moonlight returns to the ruins.', 'Play again'],
  };
  const [title, copy, action] = screens[state];
  byId('menu-title').textContent = title;
  byId('menu-copy').textContent = copy;
  start.textContent = action;
}

function loadRoom(index, entrance) {
  roomIndex = index;
  room = rooms[index];
  if (!progress.has(index)) {
    progress.set(index, {
      enemies: (room.enemies || []).map(([x, y, hp = 2]) => ({ x, y, hp, boss: hp > 4, stun: 0 })),
      seals: (room.seals || []).map(([x, y]) => ({ x, y, lit: false })),
    });
  }
  ({ enemies, seals } = progress.get(index));
  const door = doors[entrance];
  const x = door ? door.x + door.dx * 24 : 240;
  const y = door ? door.y + door.dy * 24 : 144;
  Object.assign(player, { x, y, dx: door?.dx ?? 0, dy: door?.dy ?? -1, swing: 0 });
  updateHud();
}

function updateHud() {
  byId('health').textContent = '♥'.repeat(player.hp) + '♡'.repeat(5 - player.hp);
  const directions = Object.entries(room.exits).map(([direction, index]) =>
    doors[direction].arrow + ' ' + rooms[index].name).join('  ·  ');
  const goal = crests.has(room.crest) ? room.crest + ' Crest recovered.' : room.objective;
  byId('objective').textContent = room.name + ' · ' + goal;
  byId('route').textContent = directions;
  byId('crests').textContent = crests.size + '/3 crests';
}

function saveSettings() {
  clearInput();
  try { localStorage.setItem('moon-shard-settings', JSON.stringify({ control: control.value, sound: sound.checked })); }
  catch {}
  touch.hidden = state !== 'play' || control.value !== 'Touchscreen';
}

start.addEventListener('click', () => {
  if (state !== 'pause') {
    player = { hp: 5, hurt: 0 };
    progress.clear();
    crests.clear();
    noteIndex = 0;
    loadRoom(0);
  }
  setState('play');
});
byId('exit').onclick = () => {
  player = undefined;
  loadBackdrop();
  setState('title');
};
byId('pause').onclick = () => setState('pause');
control.onchange = saveSettings;
sound.onchange = () => {
  saveSettings();
  if (!sound.checked) stopMusic();
};
listen.onclick = () => {
  if (music !== undefined) {
    stopMusic();
    return;
  }
  sound.checked = true;
  saveSettings();
  noteIndex = 0;
  startMusic();
};

function interrupt() {
  if (state === 'play') setState('pause');
  else {
    clearInput();
    stopMusic();
  }
}
window.addEventListener('blur', interrupt);
window.addEventListener('pagehide', interrupt);
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
matchMedia('(orientation: portrait)').addEventListener('change', interrupt);
window.addEventListener('keydown', event => {
  if ((event.code === 'KeyE' || event.code === 'Escape') && !event.repeat && (state === 'play' || state === 'pause')) {
    event.preventDefault();
    setState(state === 'play' ? 'pause' : 'play');
  }
  if (state !== 'play' || !keyboard[event.code]) return;
  event.preventDefault();
  keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));

for (const button of touch.querySelectorAll('button')) {
  button.addEventListener('pointerdown', event => {
    if (state !== 'play' || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { button });
    button.classList.add('held');
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(end, event => {
      pointers.delete(event.pointerId);
      button.classList.toggle('held', [...pointers.values()].some(pointer => pointer.button === button));
    });
  }
}

function steer(event) {
  const bounds = pad.getBoundingClientRect();
  const radius = (bounds.width - stick.offsetWidth) / 2;
  if (radius <= 0) return;
  const x = (event.clientX - bounds.left - bounds.width / 2) / radius;
  const y = (event.clientY - bounds.top - bounds.height / 2) / radius;
  const distance = Math.hypot(x, y);
  const limit = Math.max(1, distance);
  stick.style.transform = `translate(${x / limit * radius}px, ${y / limit * radius}px)`;
  const deadZone = .16;
  const strength = distance > deadZone ? (Math.min(distance, 1) - deadZone) / (1 - deadZone) / distance : 0;
  joystick.x = x * strength;
  joystick.y = y * strength;
}

pad.addEventListener('pointerdown', event => {
  if (state !== 'play' || control.value !== 'Touchscreen' || event.button !== 0 || joystick.pointerId !== null) return;
  event.preventDefault();
  pad.setPointerCapture(event.pointerId);
  joystick.pointerId = event.pointerId;
  pad.classList.add('held');
  steer(event);
});
pad.addEventListener('pointermove', event => {
  if (joystick.pointerId === event.pointerId) steer(event);
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  pad.addEventListener(end, event => {
    if (joystick.pointerId === event.pointerId) centerJoystick();
  });
}

function keyHeld(action) {
  return [...keys].some(code => keyboard[code] === action);
}

function move(actor, dx, dy, radius) {
  function valid(x, y) {
    return x >= 21 + radius && x <= 459 - radius && y >= 21 + radius && y <= 267 - radius &&
      !room.walls.some(([wx, wy, w, h]) => x + radius > wx && x - radius < wx + w &&
        y + radius > wy && y - radius < wy + h);
  }
  if (valid(actor.x + dx, actor.y)) actor.x += dx;
  if (valid(actor.x, actor.y + dy)) actor.y += dy;
}

function update(dt) {
  const dx = joystick.x + Number(keyHeld('right')) - Number(keyHeld('left'));
  const dy = joystick.y + Number(keyHeld('down')) - Number(keyHeld('up'));
  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    player.dx = dx / length;
    player.dy = dy / length;
    const speed = Math.min(length, 1) * 120;
    move(player, player.dx * speed * dt, player.dy * speed * dt, 8);
  }

  player.swing = Math.max(0, player.swing - dt);
  player.hurt = Math.max(0, player.hurt - dt);
  if ((keyHeld('attack') || pointers.size > 0) && !player.swing) {
    player.swing = .27;
    tone(240, .12, .06, 'square');
    for (const enemy of enemies) {
      const x = enemy.x - player.x;
      const y = enemy.y - player.y;
      const distance = Math.hypot(x, y);
      if (distance < 34 && (distance < 15 || x * player.dx + y * player.dy > distance * .25)) {
        enemy.hp--;
        enemy.stun = .35;
        move(enemy, x / (distance || 1) * 16, y / (distance || 1) * 16, enemy.boss ? 13 : 9);
        tone(520, .17);
      }
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].hp <= 0) enemies.splice(i, 1);
    }
  }

  for (const enemy of enemies) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    enemy.stun = Math.max(0, enemy.stun - dt);
    if (enemy.stun || distance > 146) continue;
    const step = (enemy.boss ? 69 : 48) * dt / (distance || 1);
    move(enemy, dx * step, dy * step, enemy.boss ? 13 : 9);
    if (distance < (enemy.boss ? 23 : 17) && !player.hurt) {
      player.hp--;
      player.hurt = 1;
      tone(110, .22);
      updateHud();
      if (!player.hp) {
        setState('lost');
        return;
      }
    }
  }

  for (const seal of seals) {
    if (!seal.lit && Math.hypot(player.x - seal.x, player.y - seal.y) < 14) {
      seal.lit = true;
      tone(660, .3);
    }
  }
  const ready = seals.length ? seals.every(seal => seal.lit) : enemies.length === 0;
  if (room.crest && ready && !crests.has(room.crest)) {
    crests.add(room.crest);
    player.hp = Math.min(player.hp + 2, 5);
    updateHud();
    tone(880, .42);
  }
  if (room.vault && ready && Math.hypot(player.x - 240, player.y - 64) < 19) {
    setState('won');
    return;
  }

  for (const [direction, index] of Object.entries(room.exits)) {
    const door = doors[direction];
    const outward = -(dx * door.dx + dy * door.dy);
    if (outward <= 0 || Math.hypot(player.x - door.x, player.y - door.y) >= 15) continue;
    if (rooms[index].vault && crests.size < 3) {
      byId('objective').textContent = 'The Moon Vault opens when you recover all three crests.';
      continue;
    }
    loadRoom(index, door.opposite);
    break;
  }
}

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function diamond(x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * .65, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * .65, y);
  ctx.fill();
}

function draw(time) {
  rect(0, 0, 480, 288, '#263730');
  for (let row = 0; row < 18; row++) {
    for (let col = 0; col < 30; col++) {
      const x = col * 16, y = row * 16;
      const edge = row === 0 || row === 17 || col === 0 || col === 29;
      if (edge) {
        rect(x, y, 16, 16, '#152037');
        rect(x + 1, y + 1, 14, 6, '#54678c');
        rect(x + 1, y + 1, 14, 2, '#8196ae');
        rect(x, y + 9, 7, 6, '#3a4e72');
        rect(x + 9, y + 9, 7, 6, '#3a4e72');
      } else {
        const palettes = [
          ['#23372d', '#294338', '#557548'],
          ['#282b49', '#303456', '#55547c'],
          ['#3a2738', '#492e42', '#705065'],
        ];
        const [shade, floor, texture] = palettes[roomIndex % palettes.length];
        rect(x, y, 16, 16, shade);
        rect(x + 1, y + 1, 15, 15, floor);
        if ((row * 19 + col * 13) % 7 === 0) {
          rect(x + 4, y + 7, 2, 2, texture);
          rect(x + 6, y + 9, 4, 2, texture);
        }
      }
    }
  }
  for (const [x, y, w, h] of room.walls) {
    rect(x + 3, y + 5, w, h, '#1a2725');
    rect(x, y, w, h, '#41567c');
    rect(x, y, w, 4, '#9aacc3');
    for (let offset = 12; offset < h; offset += 12) {
      rect(x, y + offset, w, 2, '#283854');
      if (offset + 5 < h) rect(x + (offset % 24 ? 9 : 20), y + offset + 2, 2, Math.min(10, h - offset - 2), '#283854');
    }
  }
  for (const [x, y] of [[35, 32], [445, 32], [35, 248], [445, 248]]) {
    rect(x - 2, y, 4, 8, '#968369');
    diamond(x, y - 2, 6 + Math.sin(time / 110 + x), '#ffc76a');
    diamond(x, y - 2, 3, '#fff2b3');
  }
  for (const seal of seals) {
    rect(seal.x - 11, seal.y - 9, 22, 18, seal.lit ? '#6a8e80' : '#263731');
    diamond(seal.x, seal.y, 7, seal.lit ? '#c0f9dd' : '#718a83');
  }
  for (const [direction, index] of Object.entries(room.exits)) {
    const { x, y } = doors[direction];
    const locked = rooms[index].vault && crests.size < 3;
    const vertical = direction === 'up' || direction === 'down';
    const w = vertical ? 32 : 20;
    const h = vertical ? 20 : 32;
    rect(x - w / 2, y - h / 2, w, h, '#17282e');
    rect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, locked ? '#7b5e35' : '#527c68');
    diamond(x, y, 6, locked ? '#ffca78' : '#c3ffe5');
  }
  if (room.vault && enemies.length === 0) diamond(240, 64, 14, '#d1fff1');
  for (const enemy of enemies) {
    const { x, y, boss, stun } = enemy;
    const size = boss ? 14 : 9;
    rect(x - size, y + size - 2, size * 2, 5, '#233230');
    rect(x - size, y - size + 4, size * 2, size * 2 - 4, stun ? '#f5b096' : '#72568b');
    rect(x - size + 3, y - size, size * 2 - 6, size, '#9374aa');
    rect(x - 5, y - 3, 3, 3, '#ffe8aa');
    rect(x + 3, y - 3, 3, 3, '#ffe8aa');
  }

  if (!player) return;
  const { x, y, dx, dy, hurt, swing } = player;
  if (!hurt || Math.floor(time / 80) % 2) {
    rect(x - 8, y + 6, 16, 5, '#233230');
    rect(x - 6, y - 2, 12, 11, '#43859a');
    rect(x - 5, y - 9, 10, 8, '#eaba8d');
    rect(x - 6, y - 11, 12, 4, '#284d65');
    rect(x - 7, y + 3, 14, 2, '#efb964');
    rect(x + dx * 3 - 1, y - 5 + dy, 2, 2, '#403630');
  }
  if (swing > .11) {
    const angle = Math.atan2(dy, dx);
    ctx.strokeStyle = '#fff1ae';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 25, angle - .82, angle + .82);
    ctx.stroke();
  }
}

function loadBackdrop() {
  roomIndex = 0;
  room = rooms[0];
  enemies = [];
  seals = [];
}

loadBackdrop();
setState('title');
let previous = 0;
function frame(now) {
  const dt = Math.min(.035, (now - previous) / 1000);
  previous = now;
  if (state === 'play') update(dt);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
