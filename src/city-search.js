import towns from './cities.json' with { type: 'json' };
export const normalize = (s) =>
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
