(() => {
  if (!('serviceWorker' in navigator)) return;

  const basePath = document.querySelector('meta[name="pace-base-path"]')?.content || '';
  const hadControllerAtLoad = Boolean(navigator.serviceWorker.controller);
  let hadController = hadControllerAtLoad;
  let noticeShown = false;

  function showUpdateNotice() {
    if (noticeShown || !document.body) return;
    noticeShown = true;

    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'left:16px',
      'right:16px',
      'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
      'max-width:560px',
      'margin-inline:auto',
      'padding:12px 14px',
      'display:flex',
      'align-items:center',
      'gap:12px',
      'border:1px solid #d5ddd3',
      'border-radius:14px',
      'background:#fcfbf8',
      'color:#17231d',
      'box-shadow:0 8px 32px rgba(0,0,0,.22)',
      'font:600 14px/1.4 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    ].join(';');

    const message = document.createElement('span');
    message.textContent = 'A Pace update is ready.';
    message.style.flex = '1';

    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = 'Reload';
    reload.style.cssText = 'border:0;border-radius:9px;padding:9px 13px;background:#233128;color:#fff;font:700 13px system-ui;cursor:pointer';
    reload.addEventListener('click', () => window.location.reload());

    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = '×';
    dismiss.setAttribute('aria-label', 'Dismiss update notice');
    dismiss.style.cssText = 'border:0;padding:6px;background:transparent;color:#4e5d52;font:400 22px/1 system-ui;cursor:pointer';
    dismiss.addEventListener('click', () => notice.remove());

    notice.append(message, reload, dismiss);
    document.body.append(notice);
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showUpdateNotice();
    hadController = true;
  });

  navigator.serviceWorker.register(`${basePath}/sw.js`, {
    scope: `${basePath}/`,
    updateViaCache: 'none',
  }).then((registration) => {
    const checkForUpdate = () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    };
    checkForUpdate();
    window.setInterval(checkForUpdate, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', checkForUpdate);
  }).catch(() => {
    // The web build remains usable in browsers that don't allow service workers.
  });
})();
