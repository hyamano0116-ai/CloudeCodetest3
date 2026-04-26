'use strict';

// ── State ──────────────────────────────────────────────────────────────────
let alarms = JSON.parse(localStorage.getItem('alarms') || '[]');
let ringingAlarmId = null;
let audioCtx = null;
let ringingNodes = [];

// ── DOM refs ───────────────────────────────────────────────────────────────
const clockEl      = document.getElementById('clock');
const alarmTimeEl  = document.getElementById('alarm-time');
const alarmLabelEl = document.getElementById('alarm-label');
const addBtn       = document.getElementById('add-btn');
const alarmListEl  = document.getElementById('alarm-list');
const modal        = document.getElementById('alarm-modal');
const modalTime    = document.getElementById('modal-time');
const modalLabel   = document.getElementById('modal-label');
const snoozeBtn    = document.getElementById('snooze-btn');
const stopBtn      = document.getElementById('stop-btn');

// ── Clock ──────────────────────────────────────────────────────────────────
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  clockEl.textContent = `${h}:${m}:${s}`;
  checkAlarms(now);
}

setInterval(updateClock, 1000);
updateClock();

// ── Alarm check ────────────────────────────────────────────────────────────
function checkAlarms(now) {
  const hm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  if (now.getSeconds() !== 0) return;
  if (ringingAlarmId !== null) return;

  for (const alarm of alarms) {
    if (alarm.enabled && alarm.time === hm) {
      triggerAlarm(alarm);
      break;
    }
  }
}

// ── Sound ──────────────────────────────────────────────────────────────────
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playAlarmSound() {
  const ctx = getAudioCtx();
  const freqs = [880, 1100, 880, 1100];

  function beep(freq, startTime) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.4, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
    osc.start(startTime);
    osc.stop(startTime + 0.4);
    ringingNodes.push(osc);
  }

  function scheduleLoop(offset) {
    freqs.forEach((f, i) => beep(f, ctx.currentTime + offset + i * 0.45));
    const id = setTimeout(() => scheduleLoop(0), (offset + freqs.length * 0.45) * 1000);
    ringingNodes.push({ stop: () => clearTimeout(id) });
  }

  scheduleLoop(0);
}

function stopAlarmSound() {
  ringingNodes.forEach(n => { try { n.stop(); } catch (_) {} });
  ringingNodes = [];
}

// ── Trigger / stop ─────────────────────────────────────────────────────────
function triggerAlarm(alarm) {
  ringingAlarmId = alarm.id;
  modalTime.textContent = alarm.time;
  modalLabel.textContent = alarm.label || 'アラーム';
  modal.classList.remove('hidden');
  playAlarmSound();
}

function stopRinging() {
  stopAlarmSound();
  modal.classList.add('hidden');
  ringingAlarmId = null;
}

stopBtn.addEventListener('click', () => {
  if (ringingAlarmId !== null) {
    const alarm = alarms.find(a => a.id === ringingAlarmId);
    if (alarm) {
      alarm.enabled = false;
      saveAndRender();
    }
  }
  stopRinging();
});

snoozeBtn.addEventListener('click', () => {
  if (ringingAlarmId !== null) {
    const alarm = alarms.find(a => a.id === ringingAlarmId);
    if (alarm) {
      const [h, m] = alarm.time.split(':').map(Number);
      const snoozeDate = new Date();
      snoozeDate.setHours(h, m + 5, 0, 0);
      if (snoozeDate <= new Date()) snoozeDate.setDate(snoozeDate.getDate() + 1);
      const nh = String(snoozeDate.getHours()).padStart(2, '0');
      const nm = String(snoozeDate.getMinutes()).padStart(2, '0');

      alarms.push({
        id: Date.now(),
        time: `${nh}:${nm}`,
        label: `${alarm.label || 'アラーム'} (スヌーズ)`,
        enabled: true,
      });
      saveAndRender();
    }
  }
  stopRinging();
});

// ── Add alarm ──────────────────────────────────────────────────────────────
addBtn.addEventListener('click', addAlarm);
alarmTimeEl.addEventListener('keydown', e => { if (e.key === 'Enter') addAlarm(); });

function addAlarm() {
  const time = alarmTimeEl.value;
  if (!time) {
    alarmTimeEl.focus();
    return;
  }
  alarms.push({
    id: Date.now(),
    time,
    label: alarmLabelEl.value.trim(),
    enabled: true,
  });
  alarmTimeEl.value = '';
  alarmLabelEl.value = '';
  saveAndRender();
}

// ── Render ─────────────────────────────────────────────────────────────────
function renderAlarms() {
  alarmListEl.innerHTML = '';

  if (alarms.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-msg';
    li.textContent = 'アラームがありません';
    alarmListEl.appendChild(li);
    return;
  }

  const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));

  sorted.forEach(alarm => {
    const li = document.createElement('li');
    li.className = `alarm-item${alarm.enabled ? '' : ' disabled'}`;
    li.dataset.id = alarm.id;

    li.innerHTML = `
      <span class="alarm-time">${alarm.time}</span>
      <div class="alarm-info">
        <div class="alarm-label">${escapeHtml(alarm.label) || '&nbsp;'}</div>
      </div>
      <label class="toggle" title="${alarm.enabled ? 'オフにする' : 'オンにする'}">
        <input type="checkbox" ${alarm.enabled ? 'checked' : ''} data-id="${alarm.id}" />
        <span class="toggle-slider"></span>
      </label>
      <button class="delete-btn" data-id="${alarm.id}" title="削除">✕</button>
    `;
    alarmListEl.appendChild(li);
  });

  // Toggle listeners
  alarmListEl.querySelectorAll('.toggle input').forEach(input => {
    input.addEventListener('change', () => {
      const id = Number(input.dataset.id);
      const alarm = alarms.find(a => a.id === id);
      if (alarm) {
        alarm.enabled = input.checked;
        saveAndRender();
      }
    });
  });

  // Delete listeners
  alarmListEl.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      alarms = alarms.filter(a => a.id !== id);
      if (ringingAlarmId === id) stopRinging();
      saveAndRender();
    });
  });
}

// ── Helpers ────────────────────────────────────────────────────────────────
function saveAndRender() {
  localStorage.setItem('alarms', JSON.stringify(alarms));
  renderAlarms();
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Init ───────────────────────────────────────────────────────────────────
renderAlarms();
