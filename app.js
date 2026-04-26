const clockEl = document.getElementById('clock');
const alarmTimeInput = document.getElementById('alarm-time');
const alarmLabelInput = document.getElementById('alarm-label');
const addBtn = document.getElementById('add-btn');
const alarmsEl = document.getElementById('alarms');
const modal = document.getElementById('modal');
const modalMessage = document.getElementById('modal-message');
const stopBtn = document.getElementById('stop-btn');
const alarmSound = document.getElementById('alarm-sound');
const pokemonDisplay = document.getElementById('pokemon-display');
const pokemonSprite = document.getElementById('pokemon-sprite');
const pokemonName = document.getElementById('pokemon-name');

let alarms = JSON.parse(localStorage.getItem('alarms') || '[]');
let audioCtx = null;
let oscillator = null;
let gainNode = null;

function pad(n) {
  return String(n).padStart(2, '0');
}

function updateClock() {
  const now = new Date();
  clockEl.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  checkAlarms(now);
}

function checkAlarms(now) {
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const sec = now.getSeconds();
  if (sec !== 0) return;

  alarms.forEach(alarm => {
    if (alarm.active && alarm.time === hhmm) {
      triggerAlarm(alarm);
    }
  });
}

async function fetchRandomPokemon() {
  const id = Math.floor(Math.random() * 898) + 1;
  try {
    const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
    if (!res.ok) throw new Error('fetch failed');
    const data = await res.json();
    pokemonSprite.src = data.sprites.front_default || '';
    pokemonSprite.alt = data.name;
    pokemonName.textContent = data.name.charAt(0).toUpperCase() + data.name.slice(1);
    pokemonDisplay.classList.remove('hidden');
  } catch {
    pokemonDisplay.classList.add('hidden');
  }
}

function triggerAlarm(alarm) {
  const label = alarm.label ? alarm.label : alarm.time;
  modalMessage.textContent = `アラーム: ${label}`;
  pokemonDisplay.classList.add('hidden');
  pokemonSprite.src = '';
  pokemonName.textContent = '';
  modal.classList.remove('hidden');
  playBeep();
  fetchRandomPokemon();
}

function playBeep() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  oscillator = audioCtx.createOscillator();
  gainNode = audioCtx.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
  gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  oscillator.start();

  // 音程を周期的に変化させてアラームらしい音にする
  let toggle = false;
  const interval = setInterval(() => {
    if (!oscillator) { clearInterval(interval); return; }
    oscillator.frequency.setValueAtTime(toggle ? 880 : 660, audioCtx.currentTime);
    toggle = !toggle;
  }, 500);
  audioCtx._beepInterval = interval;
}

function stopBeep() {
  if (!audioCtx) return;
  clearInterval(audioCtx._beepInterval);
  oscillator.stop();
  oscillator.disconnect();
  gainNode.disconnect();
  audioCtx.close();
  oscillator = null;
  gainNode = null;
  audioCtx = null;
}

stopBtn.addEventListener('click', () => {
  stopBeep();
  modal.classList.add('hidden');
});

function saveAlarms() {
  localStorage.setItem('alarms', JSON.stringify(alarms));
}

function renderAlarms() {
  alarmsEl.innerHTML = '';
  if (alarms.length === 0) {
    alarmsEl.innerHTML = '<li style="color:#666;font-size:0.9rem;">アラームが未設定です</li>';
    return;
  }
  alarms.forEach((alarm, idx) => {
    const li = document.createElement('li');
    li.className = `alarm-item${alarm.active ? '' : ' inactive'}`;
    li.innerHTML = `
      <div class="alarm-info">
        <span class="alarm-time">${alarm.time}</span>
        ${alarm.label ? `<span class="alarm-label">${escapeHtml(alarm.label)}</span>` : ''}
      </div>
      <div class="alarm-actions">
        <button class="toggle-btn${alarm.active ? ' active' : ''}" data-idx="${idx}">
          ${alarm.active ? 'ON' : 'OFF'}
        </button>
        <button class="delete-btn" data-idx="${idx}">削除</button>
      </div>
    `;
    alarmsEl.appendChild(li);
  });

  alarmsEl.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.idx);
      alarms[i].active = !alarms[i].active;
      saveAlarms();
      renderAlarms();
    });
  });

  alarmsEl.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.idx);
      alarms.splice(i, 1);
      saveAlarms();
      renderAlarms();
    });
  });
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

addBtn.addEventListener('click', () => {
  const time = alarmTimeInput.value;
  if (!time) { alert('時刻を入力してください'); return; }
  const label = alarmLabelInput.value.trim();
  alarms.push({ time, label, active: true });
  alarms.sort((a, b) => a.time.localeCompare(b.time));
  saveAlarms();
  renderAlarms();
  alarmTimeInput.value = '';
  alarmLabelInput.value = '';
});

setInterval(updateClock, 1000);
updateClock();
renderAlarms();
