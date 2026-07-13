/** Botonera GPS compartida (index strip + layout). */
export function mountDock(rootEl, { statusEl, posEl } = {}) {
  let busy = false;

  function btn(cls, main, sub, id, title) {
    const b = document.createElement('button');
    b.className = cls;
    b.title = title || main;
    b.dataset.id = id;
    if (sub) {
      b.innerHTML = `<span class="btn-main">${main}</span><span class="btn-sub">${sub}</span>`;
    } else {
      b.textContent = main;
    }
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
      homeBtn.innerHTML =
        '<span class="btn-main">⌂ Nuñez</span><span class="btn-sub">Check-in · asigna Sushi</span>';
      homeBtn.title = 'Ubicación inicial del rider en Nuñez — check-in y el optimizer asigna Sushi Club';
      homeBtn.addEventListener('click', () => initHome());
      rootEl.appendChild(group([homeBtn]));

      for (const t of data.transits || []) {
        rootEl.appendChild(
          group([
            btn(
              'transit',
              `→ ${t.short}`,
              'En ruta al pickup',
              t.id,
              t.hint || t.label,
            ),
          ]),
        );
      }

      data.routes.forEach((route) => {
        rootEl.appendChild(
          group([
            btn(
              'pickup',
              `📦 P${route.label}`,
              route.businessShort,
              route.pickupId,
              route.pickupHint,
            ),
            btn(
              'deliver',
              `✅ E${route.label}`,
              route.deliverArea,
              route.deliverId,
              route.deliverHint,
            ),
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
