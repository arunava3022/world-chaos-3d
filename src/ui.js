const paths = {
  search: 'M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0M16.5 16.5 22 22',
  create:
    'M13 2.4a9.6 9.6 0 1 0 0 19.2 M11.7 2.5c-5 5.4-5 13.6 0 19 M12 2.5c2.4 2.7 3.7 6 3.7 9.3 M2.5 12h19 M13 2.4a9.6 9.6 0 0 1 8.6 10 M18.5 15v7 M15 18.5h7',
  play: 'M6 3.8a1 1 0 0 1 1.56-.86L21 11.14a1 1 0 0 1 0 1.72l-13.44 8.2A1 1 0 0 1 6 20.2Z',
  reset: 'M3 10a9 9 0 1 1 .4 6M3 4v6h6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1-1.5 2.4 M12 17v.1',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0Z M12 2v7H5',
  wheel: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0Z M12 6v4',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  full: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  restore: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  settings:
    'M10 2h4l.8 2.6 2.1 1.2 2.6-.6 2 3.5-1.8 2v2.6l1.8 2-2 3.5-2.6-.6-2.1 1.2L14 22h-4l-.8-2.6-2.1-1.2-2.6.6-2-3.5 1.8-2v-2.6l-1.8-2 2-3.5 2.6.6 2.1-1.2z M15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
  save: 'M4 3h13l4 4v14H3V3Z M8 3v6h8V3M7 21v-7h10v7',
  back: 'M20 12H4m7-7-7 7 7 7',
  undo: 'M3 11h12a6 6 0 0 1 0 12H9 M9 5l-6 6 6 6',
  redo: 'M21 11H9a6 6 0 0 0 0 12h6 M15 5l6 6-6 6',
  close: 'M5 5l14 14M19 5 5 19',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  left: 'M3 10a9 9 0 1 1 .4 6M3 4v6h6',
  right: 'M21 10a9 9 0 1 0-.4 6M21 4v6h-6',
  focus: 'M1 12h6m10 0h6M12 1v6m0 10v6M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  pin: 'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13 M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  next: 'M4 12h16m-7-7 7 7-7 7',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3z M9 2v17 M15 5v17',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
  move: 'M2 12h20M5 9l-3 3 3 3M19 9l3 3-3 3M12 2v20M9 5l3-3 3 3M9 19l3 3 3-3',
};
export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];
export const btn = (id) => $('button[data-action="' + id + '"]');
export const icon = (key) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';
export function label(el, text) {
  el.title = text;
  el.setAttribute('aria-label', text);
}
export function initIcons() {
  $$('[data-icon]').forEach((el) => {
    if (el.title) label(el, el.title);
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  });
}

let timer;
export function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 2600);
}
export function modal(title, body) {
  $('#dialog-title').textContent = title;
  $('#content').innerHTML = body;
  if (!$('#modal').open) $('#modal').showModal();
}
export function settingsPanel(settings) {
  const options = (name, list) =>
    '<div>' +
    list
      .map(
        ([key, title]) =>
          '<button data-option="' +
          name +
          '" data-value="' +
          key +
          '" aria-pressed="' +
          (String(settings[name]) === key) +
          '">' +
          title +
          '</button>',
      )
      .join('') +
    '</div>';
  const toggle = [
    ['false', 'Off'],
    ['true', 'On'],
  ];
  modal(
    'Settings',
    `
  <div class="setting">Graphics ${options('quality', [
    ['low', 'Low'],
    ['medium', 'Medium'],
    ['high', 'High'],
  ])}</div>
  <div class="setting resolution">Resolution ${options('resolution', [
    ['auto', 'Auto'],
    ['1080', '1080p'],
    ['1440', '1440p'],
    ['2160', '4K'],
  ])}</div>
  <div class="setting">Cloud layer ${options('clouds', toggle)}</div>
  <div class="setting">Auto-rotate menu ${options('spin', toggle)}</div>
  <div class="setting">Sound effects ${options('sound', toggle)}</div>
  <div class="row"><button class="primary" data-action="close">Done</button></div>`,
  );
}
export function instructions() {
  modal(
    'How to play',
    `
    <p><strong>Create world</strong> opens the editor. Drag land to move it. Drag the ocean or use the right mouse button to turn Earth. Use the wheel or pinch to zoom.</p>
    <p>Choose a continent from the list to bring it into view. Rotate it with the arrows or Q and E. Moved land can overlap. Undo and redo changes with Ctrl + Z and Ctrl + Y.</p>
    <p><strong>Save world</strong> keeps one planet in this browser. It loads when you return. Reset restores the original Earth and leaves your save intact.</p>
    <p><strong>Enter world</strong> flies down to your landing pin, a collision, or a coast. You can also use Pin and tap anywhere on Earth. Try collision aligns South America and Africa in one undoable edit.</p>
    <p>Fly with WASD or the touch stick. Hold F for speed. Drag to look, or capture the mouse with the mouse icon. Esc releases it. Scroll, pinch or use Space and Shift for altitude.</p>
    <p><strong>Places</strong> takes you to wildlife reserves, volcanoes and monuments. On the ground, Drive opens mapped streets. Use W and S for gas and reverse, A and D to steer, and R to realign. Choose Scenic ride for a guided trip. Drag to look, use W and S to change speed or reverse, and choose Fly to leave the road. Wildlife brings you close to the local animals.</p>
    <p>Deep collisions can close a strait, raise a volcanic ridge and let wildlife cross between continents. Try collision, then Enter world and choose Wildlife or Volcano.</p>
    <p>Use Map to jump across the landscape, follow coordinates from Google Maps, or compare original locations. Orbit lets you fly around Earth and dive again.</p>
    <details id="credits"><summary>Terrain credits</summary><p>Earth imagery from NASA, Tom Patterson and Natural Earth. Alpine relief adapted from Mapzen Terrain Tiles. Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data from NOAA.</p></details>
    <div class="row"><button class="primary" data-action="close">Got it</button></div>`,
  );
}
// A brief, filtered noise transient gives buttons tactile feedback. No audio assets or music.
let audio;
export function clickSound() {
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const data = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.056), audio.sampleRate);
    const samples = data.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() - 0.5) * Math.exp((-7 * i) / samples.length) * 0.29;
    const voice = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    voice.buffer = data;
    filter.type = 'bandpass';
    filter.frequency.value = 2350;
    voice.connect(filter).connect(audio.destination);
    voice.start();
  } catch {}
}
