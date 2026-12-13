const statusEl = document.getElementById('bridgeStatus');
const onlineEl = document.getElementById('onlineCount');
const storageEl = document.getElementById('storageKind');
const playerList = document.getElementById('playerList');
const stateList = document.getElementById('stateList');
const baseUrlHint = document.getElementById('baseUrlHint');

baseUrlHint.textContent = window.location.origin;

function renderList(el, items, emptyText) {
  el.innerHTML = '';
  if (!items || !items.length) {
    const li = document.createElement('li');
    li.textContent = emptyText;
    li.style.color = 'var(--muted)';
    el.appendChild(li);
    return;
  }
  items.forEach((t) => {
    const li = document.createElement('li');
    li.textContent = t;
    el.appendChild(li);
  });
}

async function tick() {
  try {
    const root = await fetch('/health').then((r) => r.json());
    statusEl.textContent = 'çevrimiçi';
    statusEl.className = 'ok';
    onlineEl.textContent = String(root.online ?? 0);
    storageEl.textContent = root.storage || '—';

    const live = await fetch('/live').then((r) => r.json());
    renderList(
      playerList,
      (live.players || []).map((p) => p.name || p),
      'Henüz oyuncu yok'
    );
    renderList(
      stateList,
      (live.states || []).map((s) => {
        const n = s.name || '?';
        return `${n}  (${Math.round(s.x || 0)}, ${Math.round(s.y || 0)}, ${Math.round(s.z || 0)})  hp:${Math.round(s.health || 0)}`;
      }),
      'Maç verisi yok'
    );
  } catch (e) {
    statusEl.textContent = 'kopuk';
    statusEl.className = 'bad';
    onlineEl.textContent = '—';
  }
}

tick();
setInterval(tick, 1500);
