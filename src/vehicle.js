import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { data } from './imagery.js';

// The 128px HDR probes already contain Three's GGX roughness levels. Never
// capture a cubemap or run PMREMGenerator in the driving loop.
const probes = new Map();
async function probe(name) {
  const source = new Blob([await data('auto-' + name)]);
  const stream = source.stream().pipeThrough(new DecompressionStream('gzip'));
  const pixels = new Uint16Array(await new Response(stream).arrayBuffer());
  if (pixels.length !== 384 * 512 * 4) throw Error('Invalid lighting probe');
  const map = new T.DataTexture(pixels, 384, 512, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.CubeUVReflectionMapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
function materials(photo) {
  function texture(name, repeat) {
    const map = photo(name + '.png');
    map.repeat.setScalar(repeat);
    return map;
  }
  const metal = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
  const led = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const paint = new T.MeshPhysicalMaterial({
    color: 0xd53a18,
    metalness: 0.56,
    roughness: 0.39,
    clearcoat: 1,
    clearcoatRoughness: 0.105,
    normalMap: texture('coat-normal', 9),
    normalScale: new T.Vector2(0.095, 0.095),
    roughnessMap: texture('coat-roughness', 9),
    side: T.DoubleSide,
  });
  const hide = metal(0x222329, 0.02, 0.83);
  hide.normalMap = texture('hide-normal', 4);
  hide.normalScale.setScalar(0.45);
  hide.roughnessMap = texture('hide-roughness', 4);
  return {
    paint,
    hide,
    glass: metal(0x091522, 0.45, 0.115),
    trim: metal(0x13151b, 0.34, 0.35),
    alloy: metal(0x9da2aa, 0.84, 0.29),
    rubber: metal(0x151519, 0.04, 0.89),
    black: led(0x080a0f),
    red: led(0xed0921),
    light: led(0xf0fdff),
    amber: led(0xffc750),
  };
}

// Combine static details by finish. Only the steering and rolling assemblies
// need independent transforms.
function parts() {
  const batch = new Map();
  function add(m, g, x = 0, y = 0, z = 0) {
    if (!batch.has(m)) batch.set(m, []);
    batch.get(m).push(g.translate(x, y, z));
  }
  function box(m, x, y, z, w, h, d, r = 0, angle = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d);
    add(m, g.rotateZ(angle), x, y, z);
  }
  function line(m, r, points, n = 24) {
    const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
    add(m, new T.TubeGeometry(path, n, r, 6, false));
  }
  function surface(m, cols, rows, point, tilesX = 1, tilesY = 1) {
    const g = new T.PlaneGeometry(1, 1, cols, rows),
      p = g.attributes.position;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) p.setXYZ(j * (cols + 1) + i, ...point(i / cols, j / rows));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tilesX, uv.getY(i) * tilesY);
    g.computeVertexNormals();
    add(m, g);
  }
  function finish() {
    const group = new T.Group();
    for (const [mat, geos] of batch) {
      const g = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)));
      group.add(new T.Mesh(g, mat));
    }
    return group;
  }
  return { add, box, line, surface, finish };
}
const pi = Math.PI;
function wheel(m) {
  const { add, box, finish } = parts();
  add(m.rubber, new T.CylinderGeometry(0.344, 0.344, 0.205, 36).rotateZ(pi / 2));
  for (const s of [-1, 1]) {
    add(m.rubber, new T.TorusGeometry(0.292, 0.054, 10, 40).rotateY(pi / 2), s * 0.092);
    add(m.alloy, new T.TorusGeometry(0.244, 0.012, 6, 40).rotateY(pi / 2), s * 0.134);
    add(m.trim, new T.CylinderGeometry(0.237, 0.237, 0.02, 36).rotateZ(pi / 2), s * 0.109);
    for (let i = 0; i < 10; i++) {
      const a = (i * pi) / 5;
      add(m.alloy, new T.BoxGeometry(0.022, 0.205, 0.025).translate(s * 0.135, 0.135, 0).rotateX(a));
    }
    add(m.trim, new T.CylinderGeometry(0.062, 0.062, 0.025, 16).rotateZ(pi / 2), s * 0.15);
    box(m.paint, s * 0.164, 0, 0, 0.003, 0.026, 0.026);
  }
  return finish();
}
function coupe(m) {
  const { box, add, line, surface, finish } = parts();
  // Longitudinal cross sections from the nose to the rear lip.
  const stations = [
    [-2.25, 0.7, 0.558],
    [-2.2, 0.83, 0.64],
    [-2.04, 0.92, 0.73],
    [-1.6, 0.97, 0.821],
    [-1.29, 0.96, 0.85],
    [-0.9, 0.92, 0.86],
    [-0.4, 0.912, 0.86],
    [0.48, 0.939, 0.89],
    [1.18, 0.995, 0.954],
    [1.5, 0.998, 0.972],
    [1.96, 0.951, 0.924],
    [2.16, 0.887, 0.927],
    [2.22, 0.81, 0.913],
  ];
  const path = new T.CatmullRomCurve3(stations.map((v) => new T.Vector3(...v)));
  const body = Array.from({ length: 101 }, (_, i) => path.getPoint(i / 100));
  const arch = (z) => {
    const d = Math.abs(Math.abs(z) - 1.34);
    return d < 0.39 ? 0.336 + Math.sqrt(0.39 ** 2 - d * d) : 0.16;
  };
  for (const s of [-1, 1]) {
    surface(m.paint, 100, 11, (u, v) => {
      const { x: z, y: w, z: h } = body[Math.round(u * 100)],
        low = arch(z),
        a = Math.exp(-((Math.abs(z) - 1.34) ** 2) / 0.18);
      const strip = [
        [0, h + 0.022],
        [0.51, h + 0.003],
        [0.67, h - 0.018],
        [0.74, h - 0.013],
        [0.83, h + 0.025 * a],
        [0.93, h - 0.022],
        [0.988, h - 0.082],
        [1, h - 0.12],
        [0.985, h - 0.158],
        [0.976, (h - 0.16 + low) * 0.5],
        [0.962, low + 0.028],
        [0.936, low],
      ];
      const [x, y] = strip[Math.round(v * 11)];
      return [x * w * s, y, z];
    });
    box(m.trim, 0.88 * s, 0.144, 0, 0.125, 0.078, 1.93, 0.03);
    box(m.paint, 0.887 * s, 0.198, 0, 0.094, 0.086, 1.9, 0.035);
    for (const axle of [-1.34, 1.34]) {
      const lip = [];
      for (let i = 0; i <= 26; i++) {
        const a = (pi * i) / 26,
          z = axle + 0.383 * Math.cos(a);
        lip.push([s * (axle < 0 ? 0.932 : 0.969), 0.33 + 0.383 * Math.sin(a), z]);
      }
      line(m.trim, 0.023, lip, 32);
    }
    line(m.trim, 0.027, [
      [s * 0.8, 0.86, -0.77],
      [s * 0.961, 0.97, -0.74],
      [s * 1.015, 0.982, -0.738],
    ]);
    add(m.paint, new T.SphereGeometry(1, 20, 12).scale(0.146, 0.063, 0.095), s * 1.024, 1, -0.754);
    add(m.trim, new T.SphereGeometry(1, 20, 12).scale(0.125, 0.049, 0.018), s * 1.024, 0.99, -0.684);
    box(m.trim, s * 0.935, 0.726, 0.53, 0.03, 0.03, 0.17, 0.01);
  }
  box(m.trim, 0, 0.365, 0, 1.52, 0.467, 4.4, 0.146);
  // Continuous windscreen, roof and rear glass with painted pillars.
  const roof = new T.CatmullRomCurve3(
    [
      [-1.11, 0.84, 0.768],
      [-0.87, 0.98, 0.741],
      [-0.27, 1.301, 0.668],
      [0.0, 1.366, 0.651],
      [0.57, 1.303, 0.64],
      [0.815, 1.254, 0.645],
      [1.22, 1.079, 0.704],
      [1.52, 0.928, 0.762],
    ].map((v) => new T.Vector3(...v)),
  );
  function top(t, x) {
    const { x: z, y, z: w } = roof.getPoint(t);
    return [w * x, y + 0.048 - 0.075 * x * x, z];
  }
  for (const [a, b, finish] of [
    [0, 0.382, m.glass],
    [0.382, 0.671, m.trim],
    [0.671, 1, m.glass],
  ])
    surface(finish, 22, 14, (u, v) => top(T.MathUtils.lerp(a, b, v), u * 2 - 1));
  for (const s of [-1, 1]) {
    const sill = (u) => [s * (0.82 + 0.06 * u), 0.849 + 0.109 * u, top(u, s)[2]];
    surface(m.glass, 36, 5, (u, v) => top(u, s).map((x, i) => T.MathUtils.lerp(x, sill(u)[i], v)));
    const edge = Array.from({ length: 18 }, (_, i) => top(i / 17, s));
    line(m.paint, 0.043, edge, 44);
    line(m.trim, 0.016, [sill(0), sill(0.5), sill(1)]);
    line(m.trim, 0.038, [top(0.571, s), sill(0.55)], 3);
    surface(m.paint, 12, 6, (u, v) =>
      top(0.646 + u * 0.354, s).map((x, i) => T.MathUtils.lerp(x, sill(0.78 + u * 0.22)[i], v)),
    );
  }
  box(m.paint, 0, 0.489, -2.15, 1.694, 0.557, 0.245, 0.12);
  box(m.trim, 0, 0.365, -2.267, 1.59, 0.288, 0.048, 0.024);
  box(m.black, 0, 0.35, -2.292, 0.806, 0.239, 0.03, 0.015);
  for (let j = -3; j <= 3; j++) box(m.trim, 0, 0.35 + j * 0.028, -2.31, 0.804, 0.009, 0.012);
  for (const s of [-1, 1]) {
    box(m.black, s * 0.62, 0.362, -2.291, 0.268, 0.222, 0.035, 0.017);
    box(m.paint, s * 0.471, 0.36, -2.301, 0.065, 0.29, 0.052, 0.02, -s * 0.31);
    for (let j = -1; j <= 1; j++)
      box(m.trim, s * 0.62, 0.353 + j * 0.044, -2.31, 0.213, 0.019, 0.025, 0.009, s * 0.08);
    box(m.alloy, s * 0.034, 0.549, -2.277, 0.091, 0.013, 0.008, 0, s * 0.55);
    line(m.trim, 0.006, [
      [s * 0.901, 0.806, -0.771],
      [s * 0.919, 0.693, -0.805],
      [s * 0.919, 0.417, -0.786],
      [s * 0.896, 0.244, -0.7],
      [s * 0.897, 0.229, 0.05],
      [s * 0.921, 0.24, 0.59],
      [s * 0.945, 0.335, 0.7],
      [s * 0.95, 0.71, 0.718],
      [s * 0.928, 0.875, 0.682],
    ]);
  }
  box(m.trim, 0, 0.166, -2.136, 1.762, 0.074, 0.339, 0.032);
  box(m.paint, 0, 0.538, 2.078, 1.798, 0.744, 0.31, 0.15);
  box(m.trim, 0, 0.729, 2.191, 1.772, 0.225, 0.139, 0.069);
  box(m.black, 0, 0.718, 2.24, 1.622, 0.142, 0.055, 0.027);
  box(m.red, 0, 0.763, 2.274, .73, 0.017, 0.014);
  // Twin gold hood stripes, raised aerofoil and rear deck vents.
  for(const s of [-1,1]){
    surface(m.amber,3,42,(u,v)=>{
      const {x:z,z:h}=body[Math.round(v*42)];
      const x=.038+.097*u;
      return [s*x,h+.026-.04*x,z];
    });
    box(m.trim,s*.561,1.052,2.036,.061,.289,.148,.011);
    box(m.paint,s*.943,1.207,2.025,.046,.151,.375,.018);
    for(let j=0;j<4;j++)box(m.trim,s*.44,.996-j*.005,1.631+j*.069,.38,.021,.033,.007);
    box(m.amber,s*.936,.208,0,.017,.035,1.86);
  }
  box(m.trim,0,1.189,2.047,1.918,.067,.286,.028);
  box(m.amber,0,1.224,2.17,1.878,.012,.026);

  for (const s of [-1, 1]) {
    box(m.trim, s * 0.532, 0.926, 2.136, 0.126, 0.074, 0.094, 0.014);
    box(m.black, s * 0.729, 0.497, 2.228, 0.135, 0.136, 0.032, 0.016);
    for (let j = -1; j <= 1; j++) box(m.trim, s * 0.729, 0.497 + j * 0.033, 2.245, 0.124, 0.012, 0.01);
    box(m.trim, s * 0.462, 0.351, 2.231, 0.272, 0.026, 0.026, 0.011, -s * 0.053);
  }
  box(m.trim, 0, 0.252, 2.124, 1.736, 0.246, 0.21, 0.08);
  for (let i = -2; i <= 2; i++) box(m.black, i * 0.176, 0.199, 2.204, 0.016, 0.14, 0.132);
  for (const s of [-1, 1]) {
    box(m.black, s * 0.594, 0.6, -2.252, 0.496, 0.104, 0.055, 0.027, s * 0.14);
    box(m.light, s * 0.593, 0.61, -2.281, 0.434, 0.022, 0.01, 0, s * 0.14);
    for(const x of [.48,.66]){
      add(m.red,new T.TorusGeometry(.062,.014,7,28),s*x,.711,2.286);
      add(m.black,new T.CircleGeometry(.047,20),s*x,.711,2.288);
    }
    box(m.alloy, s * 0.047, 0.699, 2.278, 0.126, 0.017, 0.01, 0, s * 0.6);
    box(m.red, s * 0.676, 0.4, 2.23, 0.209, 0.021, 0.023);
    for (const x of [0.59, 0.739]) {
      add(m.alloy, new T.CylinderGeometry(0.071, 0.071, 0.148, 24).rotateX(pi / 2), s * x, 0.245, 2.23);
      add(m.black, new T.CircleGeometry(0.059, 24), s * x, 0.245, 2.306);
    }
  }
  const label = document.createElement('canvas');
  label.width = 384;
  label.height = 90;
  const ctx = label.getContext('2d');
  ctx.fillStyle = '#ffcc55';
  ctx.fillRect(0, 0, 384, 90);
  ctx.fillStyle = '#131723';
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DRIVE', 192, 72);
  const plate = new T.CanvasTexture(label);
  plate.colorSpace = T.SRGBColorSpace;
  box(m.trim, 0, 0.508, 2.23, 0.544, 0.15, 0.052, 0.024);
  add(new T.MeshBasicMaterial({ map: plate }), new T.PlaneGeometry(0.503, 0.118), 0, 0.508, 2.258);
  const shell = finish(),
    tyre = wheel(m),
    axles = [];
  for (const s of [-1, 1])
    for (const z of [-1.34, 1.34]) {
      const joint = new T.Group();
      joint.position.set(s * (z < 0 ? 0.802 : 0.833), 0.347, z);
      joint.add(tyre.clone());
      shell.add(joint);
      axles.push(joint);
    }
  return { shell, axles };
}

// Local display units. Keep the hands-free wheel in the same screen position
// as the original speedometer, independent of the road camera's pitch.
function cabin(m) {
  const { box, line, surface, finish } = parts();
  const arc = (x, y, z) => [x, y - (39 * x * x) / 810000, z];
  const seam = (mat, r, y, z) =>
    line(
      mat,
      r,
      [-1800, -900, 0, 900, 1800].map((x) => arc(x, y, z)),
    );
  const leather = [
    [285, -73],
    [281, -32],
    [268, 11],
    [257, 30],
    [236, 38],
    [197, 41],
    [171, 38],
    [162, 32],
    [133, 27],
    [125, 37],
    [-180, 42],
  ];
  surface(m.hide, 50, 10, (u, v) => arc((u - 0.5) * 3600, ...leather[Math.round(v * 10)]), 7, 2);
  surface(m.paint, 60, 6, (u, v) => {
    const x = (u - 0.5) * 3600;
    const ridge = Math.exp(-(((Math.abs(x) - 461) / 69) ** 2));
    return arc(x, 311 - v * 34 + 6 * ridge, -265 + v * 173 + 13 * ridge);
  });
  seam(m.trim, 6, 281, -35);
  seam(m.alloy, 4, 163, 38);
  seam(m.amber, 1.5, 147, 37);
  for (let i = -158; i <= 158; i++) {
    const [x, y, z] = arc(i * 11, 230, 42);
    box(m.alloy, x, y, z, 6.5, 1.3, 1, 0, -x * 0.000096);
  }
  box(m.trim, 591, 65, 48, 502, 93, 42, 20);
  box(m.black, 591, 64, 66, 496, 82, 20, 10);
  for (let i = -3; i <= 3; i++) box(m.trim, 591, 65 + i * 10, 78, 476, 4, 6, 2);
  for (let i = -1; i <= 1; i++) box(m.alloy, 591 + i * 149, 65, 84, 36, 10, 7, 3);
  const dash = finish(),
    rim = parts();
  rim.add(m.hide, new T.TorusGeometry(207, 21, 18, 100));
  rim.add(m.amber, new T.TorusGeometry(207, 21.6, 18, 5, 0.066).rotateZ(pi / 2 - 0.033));
  rim.add(m.trim, new T.TorusGeometry(191, 4, 7, 90), 0, 0, 13);
  for (let i = 0; i < 130; i++) {
    const a = (i * pi) / 65;
    rim.add(m.amber, new T.BoxGeometry(1.2, 5, 1.3).rotateZ(0.38).translate(191, 0, 17).rotateZ(a));
  }
  for (const s of [-1, 1]) {
    rim.box(m.trim, 134 * s, 3, 0, 128, 57, 29, 11, s * 0.19);
    rim.box(m.alloy, 135 * s, -21, 14, 114, 6, 5, 2, s * 0.19);
    rim.box(m.black, 132 * s, 8, 16, 65, 32, 9, 4, s * 0.19);
    for (let i = 0; i < 3; i++) rim.box(m.alloy, (114 + i * 18) * s, 6 + i * 3, 21, 8, 2, 1);
    rim.box(m.alloy, 26 * s, -126, 1, 10, 143, 12, 4, -s * 0.207);
    rim.box(m.alloy, 12 * s, 5, 49, 32, 4, 3, 1, s * 0.68);
  }
  rim.box(m.trim, 0, 0, 10, 186, 155, 54, 27);
  rim.box(m.hide, 0, 0, 24, 176, 146, 46, 23);
  const steering = rim.finish();
  const cluster = parts();
  cluster.box(m.trim, 0, 0, 71, 346, 161, 58, 29);
  cluster.box(m.black, 0, 0, 92, 325, 142, 39, 19);
  const gauge = document.createElement('canvas');
  gauge.width = 600;
  gauge.height = 240;
  const c = gauge.getContext('2d'),
    texture = new T.CanvasTexture(gauge);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  cluster.add(new T.MeshBasicMaterial({ map: texture }), new T.PlaneGeometry(296, 118), 0, 0, 113);
  const instruments = cluster.finish();
  const group = new T.Group();
  group.add(dash, steering, instruments);
  let lastSpeed, lastGear;
  function update(aspect, car, speed, gear) {
    const ratio = Math.min(1, aspect * 1.49);
    const dx = aspect < 1 ? 0 : -72 * aspect;
    steering.position.set(dx, 235 - 207 * ratio, 200);
    steering.scale.setScalar(ratio);
    steering.rotation.z = -car.steer * 1.95;
    instruments.position.set(dx, 235 - 90 * ratio, 0);
    instruments.scale.setScalar(ratio);
    if (speed === lastSpeed && gear === lastGear) return;
    lastSpeed = speed;
    lastGear = gear;
    const g = c.createRadialGradient(300, 200, 5, 300, 200, 255);
    g.addColorStop(0, '#193548');
    g.addColorStop(1, '#050910');
    c.fillStyle = g;
    c.fillRect(0, 0, 600, 240);
    c.save();
    c.translate(300, 228);
    for (let i = 0; i <= 48; i++) {
      c.save();
      c.rotate((i - 24) * 0.041);
      c.fillStyle = i > 40 ? '#ed4835' : i <= speed * 0.48 ? '#85ffdd' : '#517282';
      c.fillRect(-2, -200, 4, i % 4 ? 8 : 16);
      c.restore();
    }
    c.restore();
    c.textAlign = 'center';
    c.font = 'bold 93px sans-serif';
    c.fillStyle = '#f4faff';
    c.fillText(speed, 300, 148);
    c.font = 'bold 30px sans-serif';
    c.fillStyle = '#ff994b';
    c.fillText(gear, 186, 144);
    c.fillStyle = '#bbe6ff';
    c.font = '22px sans-serif';
    c.fillText('km/h', 408, 144);
    texture.needsUpdate = true;
  }
  return { group, update };
}

// A feathered, projected footprint and tighter tyre contacts. Only the sun
// lobe is offset as the heading changes. No per-frame shadow map renders.
function shadow() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.filter = 'blur(9px)';
  ctx.fillStyle = 'black';
  ctx.beginPath();
  ctx.roundRect(42, 37, 108, 246, 26);
  ctx.fill();
  const map = new T.CanvasTexture(c);
  const plane = new T.PlaneGeometry(3.2, 5.76).rotateX(-pi / 2);
  function layer(opacity) {
    return new T.Mesh(plane, new T.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }));
  }
  const contact = layer(0.81),
    cast = layer(0.4);
  contact.scale.set(1.16, 1, 1.04);
  return { contact, cast };
}
export function vehicle(photo) {
  const m = materials(photo),
    scene = new T.Scene(),
    { shell, axles } = coupe(m),
    inside = cabin(m);
  const { contact, cast } = shadow();
  const sun = new T.DirectionalLight(),
    fill = new T.HemisphereLight(0xddefff, 0x968677);
  const lens = new T.OrthographicCamera(-800, 800, 900, 0, 0.1, 1800);
  lens.position.z = 900;
  scene.add(shell, inside.group, contact, cast, sun, fill);
  let night,
    spin = 0;
  function lighting(dusk) {
    night = dusk;
    const name = dusk ? 'sunset' : 'city';
    if (!probes.has(name)) probes.set(name, probe(name));
    probes
      .get(name)
      .then((map) => {
        if (night === dusk) scene.environment = map;
      })
      .catch(() => probes.delete(name)); // Direct and hemisphere lights still work.
  }
  function render(renderer, cam, car, driver, braking, gear, dt) {
    const { x, z, yaw, speed, steer } = car;
    const angle = driver ? yaw : 0;
    scene.environmentRotation.y = angle;
    scene.environmentIntensity = driver ? 0.52 : night ? 0.74 : 0.84;
    sun.color.setHex(night ? 0xffa469 : 0xfff3e1);
    sun.intensity = driver ? 1.18 : night ? 2 : 2.65;
    fill.intensity = driver ? 0.57 : night ? 0.43 : 0.72;
    sun.position.set(-0.82, night ? 0.29 : 1, 0.43).applyAxisAngle(T.Object3D.DEFAULT_UP, angle);
    shell.visible = cast.visible = contact.visible = !driver;
    inside.group.visible = driver;
    spin = (spin - (speed * dt) / 0.347) % (2 * pi);
    if (driver) {
      lens.right = cam.aspect * 450;
      lens.left = -lens.right;
      lens.updateProjectionMatrix();
      inside.update(cam.aspect, car, Math.round(Math.abs(speed) * 3.6), gear);
    } else {
      shell.position.set(x, 0, z);
      shell.rotation.y = -yaw;
      cast.rotation.y = contact.rotation.y = -yaw;
      contact.position.set(x, 0.012, z);
      cast.position.set(x + (night ? 1.24 : 0.51), 0.01, z - (night ? 0.65 : 0.27));
      m.red.color.setHex(braking ? 0xff5442 : 0xda0520);
      for (const axle of axles) {
        if (axle.position.z < 0) axle.rotation.y = (-0.59 * steer) / (1 + 0.009 * speed ** 2);
        axle.children[0].rotation.x = spin;
      }
    }
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.clearDepth();
      renderer.render(scene, driver ? lens : cam);
    } finally {
      renderer.autoClear = auto;
    }
  }
  function park(scene,p){
    if(!p){
      // Return the car to its own pass before rendering from the driver camera.
      if(shell.parent!==scene)scene.add(shell,contact,cast);
      return;
    }
    scene.add(shell,contact,cast);
    shell.visible=contact.visible=cast.visible=true;
    shell.position.set(p.x,0,p.z);shell.rotation.y=-p.yaw;
    contact.position.set(p.x,.02,p.z);cast.position.set(p.x+.5,.012,p.z-.27);
    contact.rotation.y=cast.rotation.y=-p.yaw;
  }
  return { render, lighting, repaint:hex=>m.paint.color.setHex(hex), park:(world,p)=>park(p?world:scene,p) };
}
