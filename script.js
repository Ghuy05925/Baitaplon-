const DEFAULT_IMAGE = 'mona-lisa.jpg';

const FACTS = [
  'The Mona Lisa has no clearly visible eyebrows or eyelashes.',
  'The first jigsaw puzzle was created around 1760.',
  'The 15-puzzle became popular in the late 1800s.',
  'Leonardo da Vinci often wrote in mirror script.',
  'Honey can stay edible for thousands of years.',
  'Octopuses have three hearts.',
  'Butterflies taste with their feet.',
  'Venus spins in the opposite direction of most planets.',
  'A cloud can weigh more than a million pounds.',
  'The Eiffel Tower becomes taller in hot weather.',
  'The shortest war in recorded history lasted under an hour.',
  'Bananas curve upward because they grow toward sunlight.'
];

const MODES = {
  standard: {
    name: 'Standard',
    theme: 'standard',
    hint: false,
    text: 'Pure puzzle. Clean board, no extra effects.'
  },
  assist: {
    name: 'Assist',
    theme: 'assist',
    hint: true,
    text: 'Use Hint for a short guided auto-solve.'
  },
  chaos: {
    name: 'Chaos',
    theme: 'chaos',
    hint: false,
    text: 'Stay sharp. Hidden tiles may appear.'
  }
};

let quitAction = 'app';
let hasInteracted = false;

const state = {
  image: DEFAULT_IMAGE,
  processedImage: DEFAULT_IMAGE,
  chosenMode: 'standard',
  mode: 'standard',
  size: 4,
  tiles: [],
  moves: 0,
  seconds: 0,
  playing: false,
  paused: false,
  wasPausedBeforeExit: false,
  empty: 15,
  hidden: new Set(),
  sound: null,
  isMusicOn: true,
  isSoundOn: true,
  objectUrl: null,
  timer: {}
};

const $ = id => document.getElementById(id);

const el = {
  screen: {
    home: $('screen-home'),
    mode: $('screen-mode'),
    settings: $('screen-settings'),
    leaderboard: $('screen-leaderboard'),
    exit: $('screen-exit'),
    win: $('screen-win')
  },
  game: $('game-shell'),
  boardFrame: $('board-frame'),
  board: $('board'),
  pauseOverlay: $('pause-overlay'),
  pauseButton: $('pause-button'),
  hintButton: $('hint-button'),
  gridSize: $('grid-size'),
  imageUpload: $('image-upload'),
  uploadPreview: $('upload-preview'),
  previewImage: $('preview-image'),
  startButton: $('start-button'),
  moveValue: $('move-value'),
  timeValue: $('time-value'),
  modeLabel: $('mode-label'),
  modeStatus: $('mode-status'),
  factText: $('fact-text'),
  progressBar: $('progress-bar'),
  progressValue: $('progress-value'),
  statusText: $('status-text'),
  leaderboardBody: $('leaderboard-body'),
  resultMoves: $('result-moves'),
  resultTime: $('result-time'),
  resultMode: $('result-mode'),
  tab3: $('tab-3x3'),
  tab4: $('tab-4x4'),
  bestScore: $('best-score'),
  solvedIndicator: $('solved-indicator'),
  bgMusic: $('bg-music'),
  musicIcon: $('music-icon'),
  soundIcon: $('sound-icon'),
  exitTitle: $('exit-title')
};

const formatTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const getCell = (i, size) => ({ row: Math.floor(i / size), col: i % size });
const isNextTo = (a, b, size) => Math.abs(getCell(a, size).row - getCell(b, size).row) + Math.abs(getCell(a, size).col - getCell(b, size).col) === 1;
const getNeighbors = (i, size) => [i - 1, i + 1, i - size, i + size].filter(n => n >= 0 && n < size * size && isNextTo(n, i, size));
const swap = (arr, a, b) => [arr[a], arr[b]] = [arr[b], arr[a]];

const showOnly = name => {
  Object.values(el.screen).forEach(s => s.classList.add('hidden'));
  el.game.classList.add('hidden');
  el.pauseOverlay.classList.add('hidden');
  if (el.screen[name]) {
    el.screen[name].classList.remove('hidden');
  }
};

const stopAllTimers = () => Object.values(state.timer).forEach(t => clearTimeout(t));
const getScores = () => JSON.parse(localStorage.getItem('slidingPuzzleScores')) || [];

document.addEventListener('click', () => {
  if (!state.sound) {
    state.sound = new (window.AudioContext || window.webkitAudioContext)();
  }
}, { once: true });

document.addEventListener('click', handleClick);
document.addEventListener('keydown', handleKeyboard);
window.addEventListener('resize', () => state.playing && updateResponsiveMetrics());
el.imageUpload.addEventListener('change', handleUpload);

loadDefaultImage().then(() => {
  updateSurfaces();
  drawLeaderboard(4);
  refreshBestScore();
});

function handleClick(e) {
  if (!hasInteracted) {
    hasInteracted = true;
    if (state.isMusicOn && el.bgMusic) {
      el.bgMusic.volume = 0.3;
      el.bgMusic.play().catch(() => {});
    }
  }
  
  const btn = e.target.closest('[data-action], [data-mode], [data-board-tab]');
  if (!btn) return;
  
  playSound('click');

  if (btn.dataset.mode) {
    state.chosenMode = btn.dataset.mode;
    el.startButton.classList.add('hidden');
    el.uploadPreview.classList.add('hidden');
    el.imageUpload.value = '';
    return showOnly('settings');
  }
  
  if (btn.dataset.boardTab) {
    return drawLeaderboard(Number(btn.dataset.boardTab));
  }

  switch (btn.dataset.action) {
    case 'open-mode':
      showOnly('mode');
      break;
    case 'open-leaderboard':
      showOnly('leaderboard');
      drawLeaderboard(4);
      break;
    case 'open-exit-menu':
      quitAction = 'app';
      el.exitTitle.textContent = 'Wanna quit for real?';
      showOnly('exit');
      break;
    case 'open-exit-game':
      quitAction = 'menu';
      el.exitTitle.textContent = 'Wanna quit dude?';
      state.wasPausedBeforeExit = state.paused;
      if (state.playing && !state.paused) {
        togglePause();
      }
      showOnly('exit');
      break;
    case 'cancel-quit':
      if (quitAction === 'app') {
        showOnly('home');
      } else {
        Object.values(el.screen).forEach(s => s.classList.add('hidden'));
        el.game.classList.remove('hidden');
        if (state.playing && state.paused && !state.wasPausedBeforeExit) {
          togglePause();
        }
      }
      break;
    case 'quit-real':
      if (quitAction === 'app') {
        if (el.bgMusic) {
          el.bgMusic.pause();
        }
        window.close();
        document.body.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#030812;color:#fff;font-family:sans-serif;"><h1>Game Closed</h1><p style="color:#64748b;margin-top:12px;">You can safely close this tab.</p></div>';
      } else {
        goHome();
      }
      break;
    case 'go-home':
      goHome();
      break;
    case 'back-to-mode':
      showOnly('mode');
      break;
    case 'upload-image':
      el.imageUpload.click();
      break;
    case 'use-default-image':
      loadDefaultImage().then(() => {
        updateSurfaces();
        el.uploadPreview.classList.remove('hidden');
        el.startButton.classList.remove('hidden');
        startGame();
      });
      break;
    case 'start-game':
      startGame();
      break;
    case 'toggle-pause':
      togglePause();
      break;
    case 'restart-game':
      startGame();
      break;
    case 'show-hint':
      playHint();
      break;
    case 'toggle-music':
      state.isMusicOn = !state.isMusicOn;
      if (el.bgMusic) {
        state.isMusicOn ? el.bgMusic.play() : el.bgMusic.pause();
        el.musicIcon.querySelector('use').setAttribute('href', state.isMusicOn ? '#i-music' : '#i-music-off');
      }
      break;
    case 'toggle-sound':
      state.isSoundOn = !state.isSoundOn;
      el.soundIcon.querySelector('use').setAttribute('href', state.isSoundOn ? '#i-volume' : '#i-volume-off');
      break;
  }
}

function handleKeyboard(e) {
  const key = e.key.toLowerCase();
  
  if (key === 'p' && state.playing) {
    return togglePause();
  }
  if (key === 'h' && state.playing && !state.paused && MODES[state.mode].hint) {
    return playHint();
  }
  if (!state.playing || state.paused) return;

  const empty = state.tiles.indexOf(state.empty);
  const moves = {
    arrowleft: 1,
    arrowright: -1,
    arrowup: state.size,
    arrowdown: -state.size
  };
  const target = empty + moves[key];

  if (moves[key] && target >= 0 && target < state.size * state.size && isNextTo(empty, target, state.size)) {
    e.preventDefault();
    moveTile(target);
  }
}

async function loadDefaultImage() {
  state.image = DEFAULT_IMAGE;
  try {
    state.processedImage = await prepareSquareImage(DEFAULT_IMAGE);
  } catch {
    state.processedImage = DEFAULT_IMAGE;
  }
}

async function handleUpload(e) {
  if (!e.target.files[0]) return;
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
  }
  state.image = state.objectUrl = URL.createObjectURL(e.target.files[0]);
  try {
    state.processedImage = await prepareSquareImage(state.objectUrl);
  } catch {
    state.processedImage = state.objectUrl;
  }
  updateSurfaces();
  el.uploadPreview.classList.remove('hidden');
  el.startButton.classList.remove('hidden');
}

function updateSurfaces() {
  el.previewImage.src = el.uploadPreview.src = state.processedImage;
  document.documentElement.style.setProperty('--logo-image', `url("${state.processedImage}")`);
}

async function prepareSquareImage(src) {
  const img = new Image();
  img.src = src;
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
  });
  
  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d');
  cvs.width = cvs.height = 1200;
  
  ctx.fillStyle = '#eef3f9';
  ctx.fillRect(0, 0, 1200, 1200);
  
  const bgScl = Math.max(1200 / img.naturalWidth, 1200 / img.naturalHeight);
  ctx.save();
  ctx.filter = 'blur(26px) saturate(1.04)';
  ctx.globalAlpha = 0.42;
  ctx.drawImage(
    img,
    (1200 - img.naturalWidth * bgScl) / 2,
    (1200 - img.naturalHeight * bgScl) / 2,
    img.naturalWidth * bgScl,
    img.naturalHeight * bgScl
  );
  ctx.restore();
  
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.fillRect(0, 0, 1200, 1200);
  
  const scl = Math.min(1200 / img.naturalWidth, 1200 / img.naturalHeight);
  ctx.drawImage(
    img,
    (1200 - img.naturalWidth * scl) / 2,
    (1200 - img.naturalHeight * scl) / 2,
    img.naturalWidth * scl,
    img.naturalHeight * scl
  );
  
  return cvs.toDataURL('image/jpeg', 0.92);
}

function goHome() {
  stopAllTimers();
  state.playing = state.paused = false;
  state.hidden.clear();
  
  if (el.bgMusic) {
    el.bgMusic.pause();
  }
  
  document.body.dataset.theme = 'standard';
  el.pauseButton.textContent = 'Pause';
  showOnly('home');
}

function startGame() {
  state.size = Number(el.gridSize.value);
  state.empty = state.size * state.size - 1;
  state.mode = state.chosenMode;
  state.tiles = Array.from({ length: state.size * state.size }, (_, i) => i);
  state.moves = state.seconds = 0;
  state.playing = true;
  state.paused = false;
  state.wasPausedBeforeExit = false;
  state.hidden.clear();
  
  document.documentElement.style.setProperty('--board-size', state.size);
  document.body.dataset.theme = MODES[state.mode].theme;

  showOnly();
  el.game.classList.remove('hidden');
  updateResponsiveMetrics();
  
  let empty = state.tiles.indexOf(state.empty);
  let last = -1;
  
  for (let i = 0; i < (state.size === 3 ? 12 : 20); i++) {
    const valid = getNeighbors(empty, state.size).filter(n => n !== last);
    const next = valid.length ? valid[Math.floor(Math.random() * valid.length)] : getNeighbors(empty, state.size)[0];
    swap(state.tiles, empty, next);
    last = empty;
    empty = next;
  }
  
  stopAllTimers();
  state.timer.clock = setInterval(() => {
    if (!state.paused) {
      state.seconds++;
      el.timeValue.textContent = formatTime(state.seconds);
      el.timeValue.classList.remove('pulse');
      void el.timeValue.offsetWidth;
      el.timeValue.classList.add('pulse');
    }
  }, 1000);
  
  state.timer.facts = setInterval(() => {
    el.factText.textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
  }, 10000);
  el.factText.textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
  
  if (state.mode === 'chaos') {
    el.modeStatus.textContent = 'Chaos mode started. Hidden tiles may appear soon.';
    const loop = () => {
      if (!state.playing) return;
      if (!state.paused) {
        if (state.hidden.size > 0) {
          state.hidden.clear();
          el.modeStatus.textContent = 'Clear again. Use the preview if needed.';
        } else {
          const vis = state.tiles.filter(t => t !== state.empty);
          for (let i = vis.length - 1; i > 0; i--) {
            swap(vis, i, Math.floor(Math.random() * (i + 1)));
          }
          state.hidden = new Set(vis.slice(0, 2));
          el.modeStatus.textContent = 'Chaos active. Two tiles are hidden.';
        }
        drawBoard();
      }
      state.timer.chaos = setTimeout(loop, 10000);
    };
    state.timer.chaos = setTimeout(loop, 10000);
  }

  if (el.bgMusic && state.isMusicOn) {
    el.bgMusic.volume = 0.3;
    el.bgMusic.play().catch(() => {});
  }
  
  el.pauseButton.textContent = 'Pause';
  el.previewImage.src = state.processedImage;
  el.moveValue.textContent = '0';
  el.timeValue.textContent = '00:00';
  el.modeLabel.textContent = `Mode: ${MODES[state.mode].name}`;
  el.modeStatus.textContent = MODES[state.mode].text;
  el.hintButton.classList.toggle('hidden', !MODES[state.mode].hint);
  
  refreshBestScore();
  drawBoard();
}

function updateResponsiveMetrics() {
  const rect = el.boardFrame.getBoundingClientRect();
  const gap = window.innerWidth <= 720 ? 6 : 8;
  const usable = Math.max(180, Math.min(rect.width, rect.height) - 44);
  
  document.documentElement.style.setProperty('--gap', `${gap}px`);
  document.documentElement.style.setProperty('--tile-size', `${Math.max(56, Math.floor((usable - gap * (state.size - 1) - 20) / state.size))}px`);
}

function drawBoard() {
  const emptyIndex = state.tiles.indexOf(state.empty);
  el.board.innerHTML = '';
  
  state.tiles.forEach((t, i) => {
    const d = document.createElement('div');
    const isEmp = t === state.empty ? 'tile-empty' : '';
    const isHid = state.hidden.has(t) ? 'tile-hidden' : '';
    const isMovable = isNextTo(i, emptyIndex, state.size) ? 'movable' : '';
    
    d.className = `tile ${isEmp} ${isHid} ${isMovable}`;
    
    if (t !== state.empty) {
      const spot = getCell(t, state.size);
      Object.assign(d.style, {
        backgroundImage: `url("${state.processedImage}")`,
        backgroundSize: `${state.size * 100}% ${state.size * 100}%`,
        backgroundPosition: `${(spot.col * 100) / (state.size - 1)}% ${(spot.row * 100) / (state.size - 1)}%`
      });
      d.innerHTML = `<span class="tile-number">${t + 1}</span>`;
    }
    
    d.onclick = () => (!state.playing || state.paused) ? null : moveTile(i);
    el.board.appendChild(d);
  });
  
  const correct = state.tiles.filter((t, i) => t === i && t !== state.empty).length;
  const pct = Math.round((correct / state.empty) * 100);
  
  el.progressBar.style.width = el.progressValue.textContent = `${pct}%`;
  el.statusText.textContent = pct === 100 ? 'Image restored.' : pct > 75 ? 'Almost done.' : pct > 40 ? 'Nice progress.' : state.moves > 0 ? 'Keep going.' : 'Make your first move.';
}

function moveTile(i) {
  const empty = state.tiles.indexOf(state.empty);
  if (!isNextTo(i, empty, state.size)) return false;
  
  swap(state.tiles, i, empty);
  el.moveValue.textContent = ++state.moves;
  el.moveValue.classList.remove('pulse');
  void el.moveValue.offsetWidth;
  el.moveValue.classList.add('pulse');
  playSound('slide');
  drawBoard();
  
  if (state.tiles.every((t, idx) => t === idx)) {
    state.playing = false;
    stopAllTimers();
    if (el.bgMusic) {
      el.bgMusic.pause();
    }
    const time = formatTime(state.seconds);
    const scores = getScores();
    scores.push({
      mode: MODES[state.mode].name,
      moves: state.moves,
      time,
      size: `${state.size}x${state.size}`
    });
    localStorage.setItem('slidingPuzzleScores', JSON.stringify(scores));
    
    el.solvedIndicator.textContent = 'Solved';
    el.resultMoves.textContent = state.moves;
    el.resultTime.textContent = time;
    el.resultMode.textContent = MODES[state.mode].name;
    
    setTimeout(() => {
      showOnly('win');
      refreshBestScore();
    }, 300);
  }
}

function togglePause() {
  if (!state.playing) return;
  
  state.paused = !state.paused;
  el.pauseOverlay.classList.toggle('hidden', !state.paused);
  el.pauseButton.textContent = state.paused ? 'Resume' : 'Pause';
  
  if (el.bgMusic && state.isMusicOn) {
    state.paused ? el.bgMusic.pause() : el.bgMusic.play();
  }
}

function playHint() {
  clearInterval(state.timer.hint);
  if (!state.playing || state.paused) return;
  
  el.modeStatus.textContent = 'Calculating hint...';
  
  setTimeout(() => {
    const score = bd => boardScore(bd);
    const boardScore = bd => bd.reduce((sum, t, i) => t === state.empty ? sum : sum + Math.abs(getCell(t, state.size).row - getCell(i, state.size).row) + Math.abs(getCell(t, state.size).col - getCell(i, state.size).col), 0);
    const startH = score(state.tiles);
    
    if (startH === 0) {
      return el.modeStatus.textContent = 'You are already at the solution!';
    }
    
    const q = [{ bd: [...state.tiles], emp: state.tiles.indexOf(state.empty), path: [], g: 0, h: startH }];
    const vis = new Set([state.tiles.join(',')]);
    let best = q[0];

    for (let i = 0; q.length > 0 && i < 8000; i++) {
      q.sort((a, b) => (a.g + a.h) - (b.g + b.h));
      const curr = q.shift();
      if (curr.h === 0) {
        best = curr;
        break;
      }
      if (curr.h < best.h) {
        best = curr;
      }
      if (curr.path.length >= 5) continue;
      
      getNeighbors(curr.emp, state.size).forEach(nxt => {
        if (nxt === curr.path.at(-1)) return;
        const nextBd = [...curr.bd];
        swap(nextBd, curr.emp, nxt);
        const str = nextBd.join(',');
        if (!vis.has(str)) {
          vis.add(str);
          q.push({ bd: nextBd, emp: nxt, path: [...curr.path, nxt], g: curr.g + 1, h: score(nextBd) });
        }
      });
    }
    
    const path = best.path.slice(0, 5);
    el.modeStatus.textContent = 'Hint is moving tiles...';
    let step = 0;
    
    state.timer.hint = setInterval(() => {
      if (!state.playing || state.paused || step >= path.length || !isNextTo(path[step], state.tiles.indexOf(state.empty), state.size)) {
        clearInterval(state.timer.hint);
        if (state.playing && !state.paused) {
          el.modeStatus.textContent = MODES[state.mode].text;
        }
        return;
      }
      
      swap(state.tiles, path[step], state.tiles.indexOf(state.empty));
      el.moveValue.textContent = ++state.moves;
      playSound('slide');
      drawBoard();
      
      if (state.tiles.every((t, idx) => t === idx)) {
        clearInterval(state.timer.hint);
        checkWin();
      }
      step++;
    }, 260);
  }, 50);
}

function refreshBestScore() {
  const scores = getScores()
    .filter(s => s.size === `${state.size}x${state.size}`)
    .sort((a, b) => a.moves !== b.moves 
      ? a.moves - b.moves 
      : (a.time.split(':')[0] * 60 + Number(a.time.split(':')[1])) - (b.time.split(':')[0] * 60 + Number(b.time.split(':')[1])));
  
  el.bestScore.textContent = scores.length 
    ? `${scores[0].mode} · ${scores[0].moves} moves · ${scores[0].time}` 
    : 'No record yet';
}

function drawLeaderboard(sz) {
  el.tab3.classList.toggle('active', sz === 3);
  el.tab4.classList.toggle('active', sz === 4);
  
  const scores = getScores()
    .filter(s => s.size === `${sz}x${sz}`)
    .sort((a, b) => a.moves !== b.moves 
      ? a.moves - b.moves 
      : (a.time.split(':')[0] * 60 + Number(a.time.split(':')[1])) - (b.time.split(':')[0] * 60 + Number(b.time.split(':')[1])))
    .slice(0, 10);
    
  el.leaderboardBody.innerHTML = scores.length 
    ? scores.map(s => `<tr><td><strong>${s.mode}</strong></td><td>${s.moves}</td><td>${s.time}</td></tr>`).join('') 
    : `<tr><td colspan="3" class="empty-row">No scores for ${sz}x${sz} yet.</td></tr>`;
}

function playSound(type) {
  if (!state.sound || !state.isSoundOn) return;
  if (state.sound.state === 'suspended') {
    state.sound.resume();
  }
  
  const osc = state.sound.createOscillator();
  const gain = state.sound.createGain();
  const now = state.sound.currentTime;
  const isClk = type === 'click';
  
  osc.connect(gain);
  gain.connect(state.sound.destination);
  
  osc.type = isClk ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(isClk ? 620 : 155, now);
  osc.frequency.exponentialRampToValueAtTime(isClk ? 340 : 92, now + (isClk ? 0.05 : 0.1));
  
  gain.gain.setValueAtTime(isClk ? 0.14 : 0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + (isClk ? 0.05 : 0.1));
  
  osc.start();
  osc.stop(now + (isClk ? 0.05 : 0.1));
}