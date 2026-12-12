'use strict';

if (location.protocol !== 'file:') prepareOffline();

async function prepareOffline() {
  const panel = document.getElementById('pwa-panel');
  const status = document.getElementById('offline-status');
  const update = document.getElementById('apply-update');
  panel.hidden = false;
  const workers = navigator.serviceWorker;
  if (!workers) {
    status.textContent = 'Offline setup requires HTTPS or localhost.';
    return;
  }

  let registration;
  let controlled = Boolean(workers.controller);
  let applying = false;
  let reloadNeeded = false;
  function refreshStatus() {
    update.hidden = !reloadNeeded && !(controlled && registration?.waiting);
    status.textContent = reloadNeeded || !update.hidden ? 'Update available' :
      controlled ? 'Offline ready' : 'Preparing offline play…';
  }

  workers.addEventListener('controllerchange', () => {
    if (applying) {
      location.reload();
      return;
    }
    reloadNeeded = controlled;
    controlled = Boolean(workers.controller);
    refreshStatus();
  });

  try {
    registration = await workers.register('./sw.js', { updateViaCache: 'none' });
    refreshStatus();
    const watchInstall = () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !controlled) {
          status.textContent = 'Offline setup failed. Reopen the game while online.';
        } else {
          refreshStatus();
        }
      });
    };
    registration.addEventListener('updatefound', watchInstall);
    watchInstall();
    window.addEventListener('online', () => registration.update().catch(() => {}));
    update.addEventListener('click', () => {
      if (['play', 'pause'].includes(document.body.dataset.gameState)) return;
      if (reloadNeeded) {
        location.reload();
      } else if (registration.waiting) {
        applying = true;
        // Reload on controllerchange. Keep the user on a safe screen until then.
        document.getElementById('start').disabled = true;
        update.disabled = true;
        status.textContent = 'Applying update…';
        registration.waiting.postMessage('APPLY_UPDATE');
      }
    });
  } catch {
    status.textContent = 'Offline setup failed. Reopen the game while online.';
  }
}
