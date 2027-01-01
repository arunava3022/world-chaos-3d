const fields = new Map([
  ['world-drive/northgate-1', 'city'],
  ['world-drive/options', 'options'],
  ['world-chaos/activities', 'activities'],
  ['world-chaos/paint', 'paint'],
]);
const account = document.getElementById('driveAccount'),
  notice = document.getElementById('driveNotice');
account.onclick = () => location.assign('/');
const guest = new URLSearchParams(location.search).get('guest') === '1';
document.getElementById('backFlight').onclick = () => location.assign(guest ? '/play?guest=1' : '/play');
const read = async (path, init = {}) =>
  fetch('/api/' + path, { cache: 'no-store', signal: AbortSignal.timeout(11000), ...init });
async function connect() {
  let player = 'guest';
  if (!guest) {
    const r = await read('me');
    if (r.status === 401) {
      location.replace('/');
      return;
    }
    if (!r.ok || !(player = (await r.json()).id)) throw Error('Profile unavailable');
  }
  const key = 'world-drive:profile:' + player;
  let cache;
  try {
    cache = JSON.parse(localStorage.getItem(key));
  } catch {}
  if (!Number.isSafeInteger(cache?.rev) || !cache?.data) cache = { data: {}, rev: 0, dirty: false };
  const headers = { 'X-Player': player };
  const status = (s, warn = false) => {
    account.textContent = 'Account · ' + s;
    notice.hidden = !warn;
    notice.textContent = s;
  };
  let timer,
    sending = false,
    blocked = false;
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(cache));
      return true;
    } catch {
      return false;
    }
  }
  function schedule(delay = 420) {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  }
  async function flush() {
    if (guest || blocked || sending || !cache.dirty) return;
    sending = true;
    const data = cache.data;
    try {
      const r = await read('drive', {
        method: 'POST',
        keepalive: true,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'drive', rev: cache.rev, data }),
      });
      if (r.status === 409 || r.status === 401 || r.status === 403) {
        blocked = true;
        status(
          r.status === 409
            ? 'Save changed elsewhere. Reload to choose a copy.'
            : 'Sign in again to sync Drive.',
          true,
        );
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      if (result.driveRev !== cache.rev + 1) throw Error();
      cache.rev = result.driveRev;
      cache.dirty = cache.data !== data;
      persist();
      status(cache.dirty ? 'Saving…' : 'Cloud saved');
      if (cache.dirty) schedule(0);
    } catch {
      status('Cloud sync pending', true);
      schedule(10000);
    } finally {
      sending = false;
    }
  }
  if (!guest) {
    const r = await read('drive', { headers });
    if (!r.ok) throw Error('Drive unavailable');
    const { drive, driveRev } = await r.json();
    if (!Number.isSafeInteger(driveRev) || driveRev < 0) throw Error('Missing save');
    if (cache.dirty && cache.rev !== driveRev) {
      if (
        confirm(
          'Your cloud save changed. Replace it with the pending Drive save from this browser? Cancel loads the cloud copy.',
        )
      ) {
        cache.rev = driveRev;
      } else {
        localStorage.setItem(key + ':backup', JSON.stringify(cache));
        cache.dirty = false;
      }
    }
    if (!cache.dirty) cache = { data: drive || {}, rev: driveRev, dirty: false };
    persist();
    status(cache.dirty ? 'Saving…' : 'Cloud connected');
    if (cache.dirty) schedule();
    addEventListener('online', flush);
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
  } else status('Guest');
  function change(k, v) {
    const field = fields.get(k);
    if (!field || cache.data[field] === v) return;
    cache.data = { ...cache.data };
    if (v === undefined) delete cache.data[field];
    else cache.data[field] = v;
    cache.dirty = !guest;
    if (!persist()) status('Device storage unavailable', true);
    if (!guest && !blocked) {
      status('Saving…');
      schedule();
    }
  }
  window.driveStore = {
    getItem: (k) => cache.data[fields.get(k)] ?? null,
    setItem: (k, v) => change(k, String(v)),
    removeItem: (k) => change(k),
  };
  document.getElementById('progress').textContent = 'Preparing your car…';
  await import('/game.js');
}
connect().catch(() => {
  document.getElementById('progress').textContent =
    'Could not load World Drive. Reload to retry your profile.';
  document.getElementById('guestFallback').hidden = false;
});
