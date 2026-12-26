import { $, modal, icon } from './ui.js';
import { vents, reserves, anchored } from './terrain-features.js';
import { landmarks } from './geography.js';

export function places(geo, visit) {
  const entries = [];
  const entry = (site, focus, caption) => {
    const id = entries.push([site, focus]) - 1;
    return (
      '<button class="destination" data-place="' +
      id +
      '"><span>' +
      site.type +
      '<small>' +
      caption +
      '</small></span>' +
      icon('next') +
      '</button>'
    );
  };
  const tracks = geo.sites.map((s) => entry(s, null, s.ids.map((i) => geo.originName(s, i)).join(' × ')));
  const scenes = reserves.map((d, i) =>
    entry(
      anchored(geo, d),
      i === 3 ? 'road' : 'wild',
      [
        'Giraffes · acacia',
        'Macaws · kapok',
        'Kangaroos · eucalyptus',
        'Mountain drive',
        'Bison · pine',
        'Elephants · banyan',
        'Penguin colony',
      ][i],
    ),
  );
  const ocean = geo.fromOriginal({ lat: 54, lon: -151 });
  if (!ocean.ids.length) scenes.push(entry({ ...ocean, type: 'Gulf of Alaska' }, 'wild', 'Orca pod'));
  const cones = vents.map((d) => entry(anchored(geo, d), 'lava', 'Volcanic crater'));
  const cities = landmarks.map((d) => entry(anchored(geo, d), null, 'Landmark'));
  const section = (title, rows) =>
    rows.length ? '<h3>' + title + '</h3><div class="destinations">' + rows.join('') + '</div>' : '';
  modal(
    'Places',
    '<input id="placeSearch" type="search" placeholder="Search places and wildlife" aria-label="Search places and wildlife"><div id="places">' +
      section('Your plate boundaries', tracks) +
      section('Field trips', scenes) +
      section('Volcanoes', cones) +
      section('Landmarks', cities) +
      '<p id="noPlaces" hidden>No places found. Try a region or animal name.</p><p class="mapLabel">Generated scenery follows your continents. Eruptions and animal encounters are fictional.</p></div>',
  );
  $('#modal').scrollTop = 0;
  $('#placeSearch').oninput = (e) => {
    const query = e.target.value.toLowerCase().trim();
    for (const list of document.querySelectorAll('#places .destinations')) {
      let found = false;
      for (const row of list.children) {
        row.hidden = !row.textContent.toLowerCase().includes(query);
        if (!row.hidden) found = true;
      }
      list.hidden = list.previousElementSibling.hidden = !found;
    }
    $('#noPlaces').hidden = !!document.querySelector('#places .destination:not([hidden])');
  };
  $('#places').onclick = (e) => {
    const b = e.target.closest('[data-place]');
    if (!b) return;
    $('#modal').close();
    visit(...entries[+b.dataset.place]);
  };
}
