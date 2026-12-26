const KEY = 'world-chaos/planet-v1';
export class WorldHistory {
  constructor(planet) {
    this.planet = planet;
    this.original = planet.snapshot();
    this.past = [];
    this.future = [];
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      if (
        data &&
        data.order?.slice().sort().join() === '0,1,2,3,4,5,6' &&
        data.q?.length === 7 &&
        data.q.every(
          (q) => q.length === 4 && q.every(Number.isFinite) && Math.abs(Math.hypot(...q) - 1) < 0.001,
        )
      ) {
        this.saved = data;
        planet.apply(data);
      }
    } catch {}
  }
  record(before) {
    this.past.push(before);
    if (this.past.length > 100) this.past.shift();
    this.future = [];
  }
  set(snapshot) {
    this.record(this.planet.snapshot());
    this.planet.apply(snapshot);
  }
  step(backward) {
    const from = backward ? this.past : this.future,
      to = backward ? this.future : this.past;
    if (from.length) {
      to.push(this.planet.snapshot());
      this.planet.apply(from.pop());
    }
  }
  save() {
    const data = this.planet.snapshot();
    localStorage.setItem(KEY, JSON.stringify(data));
    this.saved = data;
  }
}
