import { greenRelief, trailZ } from './woodland-map.js';
import { venues } from './city-life.js';
import { shopFront } from './city-scene.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityName, cityEdge, grid, highwayX } from './highway-map.js';
import { air, roadFrag } from './pass-shaders.js';

const smooth = T.MathUtils.smoothstep;
const half = 6.325;
// The buildings use window bays in metres. A single batch handles both
// lit and unlit windows without creating hundreds of point lights.
function facades(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: `
    varying vec3 p,n,tint;
    varying vec2 coord;
    void main(){
      p=(instanceMatrix*vec4(position,1.)).xyz;
      n=normal; tint=instanceColor;
      coord=vec2(dot(p.xz,abs(n.zx)),p.y)/vec2(2.48,3.6);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:
      air +
      `
    varying vec3 tint;
    void main(){
      vec3 base=sqrt(tint);
      vec2 tile=fract(coord);
      float pane=step(.08,tile.x)*step(.17,tile.y)*step(tile.y,.93);
      float id=fract(sin(dot(floor(coord),vec2(11.2,15.7)))*4215.38);
      float sky=smoothstep(-.45,.8,normalize(p-cameraPosition).y);
      vec3 glassColor=mix(vec3(.045,.096,.14),vec3(.43,.61,.75),sky+.14*id);
      glassColor+=.071*sin(p.y*1.745);
      float lit=step(.69,id)*dusk;
      vec3 c=mix(base,mix(glassColor,vec3(1.,.76,.4),lit),pane*(1.-abs(n.y)));
      c=mix(c,base,smoothstep(.14,.57,fwidth(coord.y))*.55);
      c*=.68+.38*max(0.,dot(n,normalize(vec3(-.81,.65,.33))));
      c*=.61+.39*smoothstep(0.,12.,p.y);
      gl_FragColor=vec4(fog(light(c)+pane*lit*vec3(.52,.23,.06)),1.);
    }`,
  });
}

export function highwayScene({
  group,
  u,
  block,
  ctx,
  meshGrid,
  ground,
  stone,
  mat,
  place,
  instances,
  tree,
  hash,
  noise,
  ridges,
  low,
}) {
  const maps = [],
    signs = [],
    districts = [];
  function sign(x, z, yaw, title, caption, arrow = '↑', overhead = false) {
    const can = Object.assign(document.createElement('canvas'), { width: 768, height: 288 });
    const c = can.getContext('2d');
    c.fillStyle = '#064c42';
    c.fillRect(0, 0, 768, 288);
    c.strokeStyle = '#eef8dd';
    c.lineWidth = 9;
    c.beginPath();
    c.roundRect(12, 12, 744, 264, 17);
    c.stroke();
    c.fillStyle = '#f4fff8';
    c.font = 'bold 102px sans-serif';
    c.fillText(title, 43, 129, 572);
    c.font = 'bold 57px sans-serif';
    c.fillStyle = '#ffe286';
    c.fillText(caption, 45, 222, 570);
    // Draw the arrow explicitly so a missing diagonal glyph can't turn it into a box.
    c.translate(673, 144);
    c.rotate(arrow === '↑' ? 0 : arrow === '↗' ? Math.PI / 4 : -Math.PI / 4);
    c.fillStyle = '#f4fff8';
    c.fill(new Path2D('M -11 59 L -11 -15 L -42 -15 L 0 -66 L 42 -15 L 11 -15 L 11 59 Z'));
    const map = new T.CanvasTexture(can);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    maps.push(map);
    const plate = new T.Mesh(new T.PlaneGeometry(5.6, 2.1), new T.MeshBasicMaterial({ map }));
    plate.rotation.y = yaw;
    plate.position.set(x, overhead ? 6.6 : 2.67, z);
    group.add(plate);
    signs.push(plate);
    const right = Math.cos(yaw),
      back = Math.sin(yaw);
    if (overhead) {
      place(metal, x, 6.6, z - right * 0.12, 5.66, 2.16, 0.12, 0, 0x667575);
      return;
    }
    for (const a of [-1.95, 1.95])
      place(
        metal,
        x + right * a - back * 0.11,
        1.47,
        z - back * a - right * 0.11,
        0.12,
        3.23,
        0.12,
        yaw,
        0x889399,
      );
    place(metal, x - back * 0.09, 2.67, z - right * 0.09, 5.64, 2.14, 0.1, yaw, 0x687477);
  }
  const metal = [],
    bulbs = [];
  const surface = mat(roadFrag);
  for (const { side, highway, streets, length } of block.routes) {
    const signAt = (d, dir, title, caption, arrow) => {
      const r = highway[Math.round((d - 1000) / 5)];
      const x = r.a.x - dir * r.dz * 9.55,
        z = r.a.z + dir * r.dx * 9.55;
      sign(x, z, Math.atan2(-dir * r.dx, -dir * r.dz), title, caption, arrow);
    };
    for (const d of [1190, 2050, 3090, 3780])
      signAt(
        d,
        1,
        cityName(side),
        'HWY 7    /    ' + ((length - highway[(d - 1000) / 5].along) / 1000).toFixed(1) + ' km',
      );
    for (const d of [1535, 2650, 3670]) signAt(d, -1, cityName(-side), '7    /    Silverpine Pass');
    const yaw = side < 0 ? 0 : Math.PI;
    sign(-2.9, side * 996, yaw, cityName(side), 'HIGHWAY 7', '↑', true);
    sign(2.9, side * 996, yaw, 'Summit loop', 'SCENIC ROUTE', side < 0 ? '↗' : '↖', true);
    for (const x of [-6.48, 6.48]) place(metal, x, 3.44, side * 996, 0.22, 7.25, 0.24, 0, 0x7a858c);
    for (const h of [6.13, 6.92]) place(metal, 0, h, side * 996.31, 13.2, 0.16, 0.22, 0, 0x82898f);
    sign(
      9.65 * side,
      side * (cityEdge + grid * 0.58),
      side < 0 ? Math.PI : 0,
      cityName(-side),
      '7    /    Silverpine Pass',
    );
    // A nearly flat shoulder gives way to foothills on both sides of the
    // road. Leave room for the original loop and the avenues at each end.
    const height = (x, d) => {
      const edge = Math.abs(x - highwayX(d));
      const fade = smooth(d, x > 0 ? 1200 : 1010, x > 0 ? 1420 : 1160) * (1 - smooth(d, 3520, 3940));
      if (side > 0) {
        const townFade = 1 - smooth(d, 3510, 3940) * (1 - smooth(Math.abs(x), 375, 610));
        return -0.09 + smooth(d, 1220, 1740) * townFade * greenRelief(x, d, noise);
      }
      return (
        -0.09 +
        fade * smooth(edge, 9, 126) * (8 + 48 * noise(x * 0.008, d * 0.007)) +
        smooth(Math.abs(x), 425, 1240) * (150 + 240 * ridges(0.003 * x, d * 0.003)) * smooth(d, 1000, 1700)
      );
    };
    for (let k = 0; k < 8; k++) {
      const relief = meshGrid(
        low ? 54 : 92,
        low ? 34 : 66,
        (s, t) => {
          const d = 1000 + 500 * (k + t);
          const a = 2 * s - 1;
          // Central sampling at <= 4m to keep the driving surface clear.
          const x = highwayX(d) + Math.sign(a) * (100 * Math.abs(a) + 1550 * Math.abs(a) ** 2.7);
          return [x, height(x, d), side * d];
        },
        stone,
      );
      if (k < 6) ground.add(relief.geometry);
      group.add(relief);
    }
    const ribbon = meshGrid(
      1,
      highway.length - 1,
      (s, t, i, j) => {
        const r = highway[Math.min(j, highway.length - 1)],
          last = highway[j - 1] || r;
        const offset = (s - 0.5) * half * 2;
        if (!j) return [-side * offset, 0, side * 1000, offset, 0];
        if (j === highway.length - 1)
          return [-side * offset, 0, side * (cityEdge - half), offset, r.along + r.len - half];

        return [
          r.a.x - (r.dz + last.dz) * 0.5 * offset,
          0,
          r.a.z + (r.dx + last.dx) * 0.5 * offset,
          offset,
          r.along,
        ];
      },
      surface,
    );
    group.add(ribbon);
    for (let i = 12; i < highway.length - 3; i += 3) {
      const r = highway[i];
      for (const q of [-5.95, 5.95]) {
        if (i < 24 && q * side < 0) continue;
        const x = r.a.x - r.dz * q,
          z = r.a.z + r.dx * q;
        place(metal, x, 0.39, z, 0.14, 0.96, 0.14, 0, 0xd3d5da);
        place(bulbs, x, 0.71, z, 0.16, 0.14, 0.16, 0, 0xff8120);
      }
    }
    for (let i = 0; i < 2050; i++) {
      const d = 1030 + 2890 * hash(i, side * 37),
        q = hash(i, 52),
        dir = hash(71, i) < 0.5 ? -1 : 1;
      const x = highwayX(d) + dir * (12 + q * q * 154);
      if (side > 0 && Math.abs(trailZ(x) - d) < 16) continue;
      if ((x > 0 && d < 1205) || signs.some((s) => Math.hypot(s.position.x - x, s.position.z - side * d) < 7))
        continue;
      tree(x, height(x, d) - 0.55, side * d, 5 + 14 * hash(i, 17), i);
    }
    // The city grid is cut at the intersection boundaries. A single patch
    // of plain asphalt fills each junction so the lane lines don't overlap.
    const fruit = [],
      pieces = [],
      crossings = [],
      curbs = [],
      towers = [],
      trim = [],
      lights = [];
    for (const r of streets)
      pieces.push(
        meshGrid(1, 1, (s, t) => {
          const d = half + t * (grid - 2 * half),
            q = (s - 0.5) * 2 * half;
          return [r.a.x + r.dx * d - r.dz * q, 0, r.a.z + r.dz * d + r.dx * q, q, d];
        }).geometry,
      );
    const cold = side < 0;
    const colors = cold
      ? [0x738795, 0xcad0d5, 0x516678, 0x9ea399, 0x899aaf]
      : [0xe3b58d, 0xb86544, 0xffe0bd, 0x9f6553, 0xe6ceaa];
    for (let i = -3; i <= 3; i++)
      for (let j = 0; j <= 5; j++) {
        const x = i * grid,
          z = side * (cityEdge + j * grid);
        crossings.push(
          meshGrid(1, 1, (s, t) => [
            x + (2 * s - 1) * half,
            0,
            z + (2 * t - 1) * half,
            20 + s * half * 2,
            t * half * 2,
          ]).geometry,
        );
        if (i === 3 || j === 5) continue;
        const cx = x + grid / 2,
          cz = z + (side * grid) / 2;
        place(curbs, cx, -0.044, cz, grid - 12.7, 0.18, grid - 12.7, 0, 0xacacaa);
        for (const dx of [-1, 1])
          for (const dz of [-1, 1]) {
            const bx = cx + dx * 23,
              bz = cz + dz * 23;
            const seed = hash(bx, bz);
            const venue = cold && venues.find((v) => v.building === bx && v.z === bz);
            if (venue) {
              const shop = new T.Group();
              shopFront(venue, { place, trim, lights, towers, block, tree, group: shop, maps, fruit, ctx });
              group.add(shop);
              signs.push(shop);
              shop.position.z = bz;
              for (const child of shop.children) child.position.z -= bz;
            } else {
              const w = 28 + seed * 12,
                d = 30 + hash(bz, bx) * 10;
              const floors = 2 + Math.floor((cold ? 22 : 10) * hash(bx, 3 * bz) * (1 - Math.abs(cx) / 430));
              const h = floors * 3.6;
              place(towers, bx, h * 0.5, bz, w, h, d, 0, colors[Math.floor(seed * colors.length)]);
              place(trim, bx, h, bz, w + 0.65, 0.66, d + 0.65, 0, 0x767c81);
              place(trim, bx, h + 1.35, bz, w * 0.43, 2.7, d * 0.53, 0, 0x898986);
              place(trim, bx, 3.61, bz, w + 1, 0.42, d + 1, 0, cold ? 0x355e6e : 0x9d5036);
              // Project the block's silhouette onto the shared road shadow mask.
              const reach = h * 0.86;
              ctx.fillStyle = '#121a38a8';
              ctx.beginPath();
              ctx.moveTo(bx - w / 2, bz - d / 2);
              ctx.lineTo(bx - w / 2 + reach, bz - d / 2 - reach * 0.43);
              ctx.lineTo(bx + w / 2 + reach, bz - d / 2 - reach * 0.43);
              ctx.lineTo(bx + w / 2 + reach, bz + d / 2 - reach * 0.43);
              ctx.lineTo(bx + w / 2, bz + d / 2);
              ctx.lineTo(bx - w / 2, bz + d / 2);
              ctx.fill();
              // Recessed shopfronts and fabric awnings at pavement level.
              const front = bx + dx * (w * 0.5 + 0.14);
              place(trim, front, 1.51, bz, 0.32, 2.96, 6.6, 0, 0x192e3b);
              for (const a of [-2.75, 0, 2.75])
                place(trim, front + dx * 0.18, 1.52, bz + a, 0.1, 2.94, 0.095, 0, 0xb8b5a4);
              place(
                trim,
                front + dx * 0.65,
                3.12,
                bz,
                2.45,
                0.28,
                10,
                0,
                seed > 0.52 ? 0xcc6238 : 0x246956,
                -dx * 0.18,
              );
              const ring = [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
              ].map(([a, b]) => ({ x: bx + (a * w) / 2, z: bz + (b * d) / 2 }));
              block.buildings.push({ ring, height: h + 3 });
            }
            const px = cx + dx * 48,
              pz = cz + dz * 43;
            place(trim, px, 3.7, pz, 0.15, 7.4, 0.15, 0, 0x364052);
            place(trim, px + dx, 7.34, pz, 2.1, 0.14, 0.14, 0, 0x394252);
            place(lights, px + dx * 2, 7.22, pz, 1, 0.16, 0.38, 0, 0xffe6aa);
            if (!venue) tree(cx + dx * 46, 0, cz + dz * 17, 7 + seed * 5, i * 4 + j + 16);
            if (dx === 1 || i === -3) {
              for (let a = -5; a <= 5; a++)
                place(lights, cx + dx * 56 + a * 0.9, 0.022, cz + dz * 47, 0.46, 0.026, 2.6, 0, 0xf2eedf);
            }
          }
      }
    const district = new T.Group();
    group.add(district);
    districts.push({ district, side });
    district.add(
      new T.Mesh(mergeGeometries(pieces), surface),
      new T.Mesh(mergeGeometries(crossings), surface),
    );
    const sidewalk = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 p,n; varying vec2 coord;
       void main(){p=(instanceMatrix*vec4(position,1.)).xyz;n=normal;coord=p.xz/2.5;
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        air +
        `
       void main(){
         vec2 edge=abs(fract(coord)-.5);
         float seam=smoothstep(.475,.495,max(edge.x,edge.y));
         float grit=texture2D(stone,p.xz*.31).r;
         vec3 c=vec3(.67,.65,.62)*(.78+.54*grit-.22*seam)*shade();
         gl_FragColor=vec4(fog(light(c)),1.);
       }`,
    });
    const solid = new T.MeshLambertMaterial(),
      cube = new T.BoxGeometry();
    if (fruit.length) district.add(instances(fruit, new T.IcosahedronGeometry(1, 0), solid));
    for (const [items, material] of [
      [curbs, sidewalk],
      [towers, facades(u)],
      [trim, solid],
      [lights, new T.MeshBasicMaterial()],
    ]) {
      district.add(instances(items, cube, material));
    }
  }
  instances(metal, new T.BoxGeometry(), new T.MeshLambertMaterial());
  instances(bulbs, new T.BoxGeometry(), new T.MeshBasicMaterial());
  return {
    cull(cam) {
      for (const { district, side } of districts)
        district.visible = cam.position.z * side > 1700 || cam.position.y > 300;
      for (const s of signs) s.visible = Math.abs(s.position.z - cam.position.z) < 460;
    },
    dispose() {
      maps.forEach((m) => m.dispose());
    },
  };
}
