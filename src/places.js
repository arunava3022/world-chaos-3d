import { rivers } from './river-view.js';
import { tours } from './imagery.js';
import { parseLocation } from './coordinates.js';
import { $, modal, icon } from './ui.js';
import { vents, reserves, anchored } from './terrain-features.js';
import { landmarks } from './geography.js';

import towns from './cities.json' with { type: 'json' };
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const index = towns.map(([city, country]) => [normalize(city), normalize(country)]);
export function findCities(query) {
  const q = normalize(query);
  if (q.length < 2) return [];
  const start = [],
    other = [];
  for (let i = 0; i < index.length; i++) {
    const [city, country] = index[i];
    if (city.startsWith(q)) start.push(towns[i]);
    else if (other.length < 8 && (country.startsWith(q) || city.includes(q))) other.push(towns[i]);
    if (start.length === 8) break;
  }
  return start.concat(other).slice(0, 8);
}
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
  const flights = tours.map((t) =>
    entry({ ...anchored(geo, t), original: [t[2], t[3]], tour: t }, 'aerial', t[7]),
  );
  const waterways=rivers.map(t=>entry({...anchored(geo,t),ids:[t[1]],original:[t[2],t[3]],tour:t},'aerial',t[7]));
  const tracks = geo.sites.map((s) => entry(s, 'aerial', s.ids.map((i) => geo.originName(s, i)).join(' × ')));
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
  const cities = landmarks.map((d) => entry(anchored(geo, d), 'aerial', 'Aerial view'));
  const section = (title, rows) =>
    rows.length ? '<h3>' + title + '</h3><div class="destinations">' + rows.join('') + '</div>' : '';
  modal(
    'Places',
    '<form class="coordinateSearch"><input id="placeSearch" type="search" placeholder="Place, coordinates or map link" aria-label="Search places and coordinates"><button class="secondary">Go</button></form><div id="places">' +
      section('Your plate boundaries', tracks) +
      section('Rivers', waterways) +
      section('Aerial views', flights) +
      section('Landmarks', cities) +
      section('Simulation · Wildlife and drives', scenes) +
      section('Simulation · Volcanoes', cones) +
      '<h3 hidden>City search</h3><div id="towns" class="destinations" hidden></div><p id="noPlaces" hidden>No places found. Try a region or animal name.</p><p class="mapLabel">Generated scenery follows your continents. Eruptions and animal encounters are fictional.</p></div>',
  );
  $('#modal').scrollTop = 0;
  const townList = $('#towns');
  const count = entries.length;
  $('#placeSearch').oninput = (e) => {
    const query = normalize(e.target.value);
    const pos = parseLocation(e.target.value);
    $('#noPlaces').textContent = pos
      ? 'Select Go to fly to these coordinates.'
      : 'No match. Try coordinates or a Maps, Earth or Worldview link.';
    for (const list of document.querySelectorAll('#places .destinations')) {
      if (list === townList) continue;
      let found = false;
      for (const row of list.children) {
        row.hidden = !normalize(row.textContent).includes(query);
        if (!row.hidden) found = true;
      }
      list.hidden = list.previousElementSibling.hidden = !found;
    }
    entries.length = count;
    townList.replaceChildren();
    for (const [city, country, lon, lat] of findCities(query)) {
      const site = {
        ...geo.fromOriginal({ lat, lon }),
        type: city,
        original: [lon, lat],
        tour: [city, null, lon, lat, 8, 0, 23, country],
      };
      const b = document.createElement('button');
      b.className = 'destination';
      b.dataset.place = entries.push([site, 'aerial']) - 1;
      b.innerHTML = '<span></span>' + icon('next');
      const subtitle = document.createElement('small');
      subtitle.textContent = country;
      b.firstChild.append(city, subtitle);
      townList.append(b);
    }
    townList.hidden = townList.previousElementSibling.hidden = !townList.children.length;
    $('#noPlaces').hidden = !!document.querySelector('#places .destination:not([hidden])');
  };
  $('.coordinateSearch').onsubmit = (e) => {
    e.preventDefault();
    const pos = parseLocation($('#placeSearch').value);
    if (!pos) {
      document.querySelector('#places .destination:not([hidden])')?.click();
      return;
    }
    $('#modal').close();
    visit({ ...geo.fromOriginal(pos), original: [pos.lon, pos.lat] }, 'aerial');
  };
  $('#places').onclick = (e) => {
    const b = e.target.closest('[data-place]');
    if (!b) return;
    $('#modal').close();
    visit(...entries[+b.dataset.place]);
  };
}
