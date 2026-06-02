// ============================================================
// MAIN.JS — Screen transitions & music playlist
// ============================================================

const MUSIC_TRACKS = [
  'music/01.mp3', 'music/02.mp3', 'music/03.mp3',
  'music/04.mp3', 'music/05.mp3', 'music/06.mp3',
  'music/07.mp3', 'music/08.mp3', 'music/09.mp3', 'music/10.mp3',
];

let currentTrack = 0;
let musicStarted = false;
const audio = document.getElementById('bg-music');
audio.volume = 0.45;

function tryNextTrack() {
  let tries = 0;
  function attempt() {
    if (tries >= MUSIC_TRACKS.length) return;
    const idx = (currentTrack + tries) % MUSIC_TRACKS.length;
    audio.src = MUSIC_TRACKS[idx];
    audio.play().then(() => {
      currentTrack = idx;
    }).catch(() => {
      tries++;
      attempt();
    });
  }
  attempt();
}

audio.addEventListener('ended', () => {
  currentTrack = (currentTrack + 1) % MUSIC_TRACKS.length;
  tryNextTrack();
});

audio.addEventListener('error', () => {
  currentTrack = (currentTrack + 1) % MUSIC_TRACKS.length;
  tryNextTrack();
});

function startMusic() {
  if (musicStarted) return;
  musicStarted = true;
  tryNextTrack();
}

// ────────────────────────────────────────────────────────────
// Screen management
// ────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ────────────────────────────────────────────────────────────
// START button
// ────────────────────────────────────────────────────────────
document.getElementById('start-btn').addEventListener('click', () => {
  startMusic();
  showScreen('screen-instructions');
});

// ────────────────────────────────────────────────────────────
// PLAY button (instructions → game)
// ────────────────────────────────────────────────────────────
document.getElementById('play-btn').addEventListener('click', () => {
  showScreen('screen-game');
  // Small delay so the screen renders first
  setTimeout(() => {
    if (window.GameModule) window.GameModule.init();
  }, 50);
});

// ────────────────────────────────────────────────────────────
// CONTINUE button (game over → birthday)
// ────────────────────────────────────────────────────────────
document.getElementById('continue-btn').addEventListener('click', () => {
  showScreen('screen-birthday');
  setTimeout(() => {
    if (window.BirthdayModule) window.BirthdayModule.init();
  }, 50);
});
