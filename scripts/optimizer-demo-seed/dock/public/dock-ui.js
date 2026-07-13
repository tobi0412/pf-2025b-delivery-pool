/** Botonera GPS compartida (index strip + layout). */
export function mountDock(rootEl, { statusEl, posEl } = {}) {
  let busy = false;

  function btn(cls, label, id, title) {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.title = title || label;
    b.dataset.id = id;
    b.addEventListener('click', () => goto(id));
    return b;
  }

  function group(children) {
    const g = document.createElement('div');
    g.className = 'group';
    children.forEach((c) => g.appendChild(c));
    return g;
  }

  async function goto(waypointId) {
    if (busy) return;
    busy = true;
    document.querySelectorAll('.dock-inner button').forEach((b) => {
      b.disabled = true;
    });
    try {
      const res = await fetch('/api/goto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waypointId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || res.status);
      }
    } catch (e) {
      if (statusEl) statusEl.textContent = e.message;
    }
    busy = false;
    poll();
  }

  async function initHome() {
    if (busy) return;
    busy = true;
    document.querySelectorAll('.dock-inner button').forEach((b) => {
      b.disabled = true;
    });
    try {
      const res = await fetch('/api/init', { method: 'POST' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || res.status);
      }
    } catch (e) {
      if (statusEl) statusEl.textContent = e.message;
    }
    busy = false;
    poll();
  }

  function render(data) {
    if (!rootEl.childElementCount) {
      const title = document.createElement('div');
      title.className = 'dock-title';
      title.textContent = 'Teletransportador';
      rootEl.appendChild(title);

      const dot = document.createElement('div');
      dot.className = 'status-dot';
      dot.id = 'dot';
      rootEl.appendChild(dot);

      const homeBtn = document.createElement('button');
      homeBtn.className = 'rider';
      homeBtn.textContent = '⌂ Nuñez';
      homeBtn.title = 'Ubicación inicial del rider en Nuñez';
      homeBtn.addEventListener('click', () => initHome());

      rootEl.appendChild(group([homeBtn]));

      data.routes.forEach((route) => {
        rootEl.appendChild(
          group([
            btn('pickup', `P${route.label}`, route.pickupId, `Retiro en ${route.business}`),
            btn('deliver', `E${route.label}`, route.deliverId, `Entrega en ${route.destination}`),
          ]),
        );
      });
    }
    const dot = document.getElementById('dot');
    if (dot) dot.classList.toggle('busy', !!data.moving);
    document.querySelectorAll('.dock-inner button').forEach((b) => {
      b.disabled = !!data.moving;
    });
    if (posEl) {
      posEl.textContent = data.moving ? '…' : `${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`;
    }
    if (statusEl) {
      if (!data.homeApplied && !data.moving && !data.error) {
        statusEl.textContent = 'Simulador sin ubicación — tocá ⌂ Nuñez';
      } else {
        statusEl.textContent = data.error || (data.moving ? `→ ${data.label}` : data.label);
      }
    }
  }

  async function poll() {
    try {
      const res = await fetch('/api/status');
      render(await res.json());
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Sin servidor dock';
    }
  }

  poll();
  setInterval(poll, 600);
}
