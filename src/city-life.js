// All coordinates match the 112 m Northgate grid. Direction points from
// the street into the premises. The owner stands just behind the counter.
const places = [
  [
    'bazaar',
    'Saffron Bazaar',
    'Produce market',
    'Mira',
    0,
    -1,
    257,
    '#cb5926',
    'I’ve been here since five. The peaches came in bruised, and I promised Dev a whole tray.',
    'Make a batch of jam?',
    'That’s what my mum did. I still have her copper pot!',
    'Mangoes',
    6,
    'Ginger',
    3,
  ],
  [
    'kitchen',
    'Juniper Kitchen',
    'Restaurant',
    'Dev',
    0,
    1,
    257,
    '#137768',
    'I put my dad’s lentil soup on the menu. First customer asked for ketchup.',
    'What did your dad put in it?',
    'Toasted cumin. And a ridiculous amount of patience.',
    'Lentil soup',
    9,
    'Rice bowl',
    12,
  ],
  [
    'mall',
    'Arcade Mall',
    'Fashion & tech',
    'Nia',
    0,
    -1,
    303,
    '#5742ad',
    'I designed that jacket myself. I keep walking past the window to check it’s still there.',
    'Which detail is yours?',
    'The lining has a tiny map of Northgate stitched inside.',
    'Jacket',
    28,
    'Headphones',
    20,
  ],
  [
    'bread',
    'Dawn & Crumb',
    'Bakery',
    'Ari',
    0,
    1,
    303,
    '#b74d3e',
    'The first loaf barely rose. I’m having one of those mornings.',
    'Can you use it for croutons?',
    'You know what? Dev needs some for lunch. Good call.',
    'Sourdough',
    5,
    'Cinnamon roll',
    4,
  ],
  [
    'coffee',
    'Copper Cup',
    'Café',
    'Lea',
    0,
    1,
    191,
    '#78492c',
    'I’m learning to pour a leaf in the foam. Today it looks like a potato.',
    'I’ll take the potato.',
    'Ha! One very limited edition potato coming up.',
    'Cocoa',
    4,
    'Iced tea',
    3,
  ],
  [
    'flowers',
    'Wild Iris',
    'Florist',
    'Noor',
    0,
    -1,
    191,
    '#b03b69',
    'My sister got her first job today. I can’t decide what to send her.',
    'Sunflowers feel right.',
    'She used to grow them taller than our fence. Perfect.',
    'Sunflowers',
    7,
    'Iris bouquet',
    9,
  ],
  [
    'grocer',
    'Green Basket',
    'Grocery store',
    'Omar',
    0,
    -1,
    145,
    '#347743',
    'I finally found a farm that grows those little yellow tomatoes. Now I need people to try them.',
    'Put a tasting bowl by the door.',
    'With a pinch of salt! Stay for a sample.',
    'Groceries',
    8,
    'Apple',
    2,
  ],
  [
    'books',
    'Paper Moon',
    'Bookshop',
    'Tess',
    0,
    1,
    145,
    '#365087',
    'There’s a pressed flower inside this secondhand atlas. I wonder who left it.',
    'Leave it for the next reader.',
    'A bookmark with a story. I think I will.',
    'Atlas',
    12,
    'Notebook',
    4,
  ],
  [
    'clinic',
    'Northgate Care',
    'Community clinic',
    'Sam',
    0,
    -1,
    369,
    '#087f95',
    'The waiting room used to feel so cold. I brought in plants but I’m terrible at keeping them alive.',
    'Try a sunny window.',
    'I’ll put them beside the east seats. That gets the morning light.',
  ],
  [
    'bank',
    'Summit Bank',
    'Savings desk',
    'Isha',
    0,
    1,
    369,
    '#234684',
    'I’ve been saving up for a piano since last spring. I’m finally three lessons in.',
    'What can you play so far?',
    'Mostly scales. My cat still leaves the room.',
  ],
  [
    'post',
    'Parcel House',
    'Post office',
    'Ben',
    0,
    -1,
    415,
    '#2057ae',
    'Every postcard on this wall is from someone who moved away. Some days I miss the old crowd.',
    'Which one makes you smile?',
    'The lighthouse. My first delivery partner lives beside it now.',
  ],
  [
    'gym',
    'Peak Club',
    'Gym',
    'Zara',
    0,
    1,
    415,
    '#b34828',
    'The whole running group wants to race. One new runner keeps getting left behind.',
    'What about a buddy system?',
    'I’ll run with them tonight. No stopwatch.',
  ],
  [
    'garage',
    'Apex Motors',
    'Paint workshop',
    'Jin',
    -112,
    1,
    257,
    '#285369',
    'That red paint took six tries. I nearly gave up on it.',
    'What made the difference?',
    'A drop of amber. Wait until you see it in the evening light.',
  ],
  [
    'park',
    'Birch Gardens',
    'Public gardens',
    'Flo',
    112,
    -1,
    257,
    '#2f7849',
    'I planted a meadow here. Then a flock of birds ate half the seed.',
    'Sounds like they needed it.',
    'I hadn’t thought of it that way. A garden for everyone, right?',
  ],
  [
    'cinema',
    'Rialto',
    'Film club',
    'Ravi',
    112,
    -1,
    303,
    '#933642',
    'Our short film screens tonight. My hands are shaking just thinking about it.',
    'What’s the opening shot?',
    'The pass at sunrise, reflected in a delivery van’s mirror.',
  ],
  [
    'studio',
    'Clay Street',
    'Craft studio',
    'Ana',
    -112,
    1,
    303,
    '#8c4931',
    'I chipped the rim of my best cup. I’d spent all week on it.',
    'Could you make it a planter?',
    'A tiny cactus would fit perfectly. I’ll keep it on my desk.',
  ],
];
export const venues = places.map(
  ([id, name, type, owner, road, dir, d, color, story, reply, answer, a, price, b, cost], index) => ({
    id,
    name,
    type,
    owner,
    road,
    dir,
    x: road + dir * 14,
    z: -4000 - d,
    building: road + dir * 33,
    color,
    story,
    reply,
    answer,
    index,
    items: a
      ? [
          [a, price],
          [b, cost],
        ]
      : [],
  }),
);
export const byId = Object.fromEntries(venues.map((v) => [v.id, v]));
export const palette = ['#ee9b31', '#0bb4ab', '#397acc', '#df655c', '#9484d4', '#d4d9d4'];
export const tones = ['#cb8861', '#834528', '#ffbb94', '#995635'];
export const inTown = (p) => p.z < -3975 && p.z > -4595 && Math.abs(p.x) < 365;
export const storageKey = 'world-drive/northgate-1';
export function newLife() {
  return {
    cash: 80,
    bank: 0,
    energy: 66,
    joy: 64,
    bag: {},
    friends: {},
    parcel: null,
    finished: 0,
    paint: null,
    fitness: 0,
    film: 0,
  };
}
export function loadLife() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !saved.bag || !saved.friends) return newLife();
    const state = newLife();
    for (const key of ['cash', 'bank', 'energy', 'joy', 'finished', 'fitness', 'film']) {
      if (Number.isSafeInteger(saved[key]) && saved[key] >= 0) state[key] = saved[key];
    }
    if (Number.isInteger(saved.paint)) state.paint = saved.paint;
    if (Object.hasOwn(byId, saved.parcel)) state.parcel = saved.parcel;
    const inventory = ['Clay cup', ...venues.flatMap((v) => v.items.map(([name]) => name))];
    for (const name of inventory) {
      if (Number.isSafeInteger(saved.bag[name]) && saved.bag[name] > 0) state.bag[name] = saved.bag[name];
    }
    for (const [key, m] of Object.entries(saved.friends)) {
      if (
        !/^[a-z]+[0-9-]*$/.test(key) ||
        !m ||
        !Number.isSafeInteger(m.visits) ||
        !Number.isSafeInteger(m.bond)
      )
        continue;
      if (
        typeof m.mood === 'string' &&
        /^[A-Za-z]+$/.test(m.mood) &&
        typeof m.last === 'string' &&
        !/[<>&]/.test(m.last)
      )
        state.friends[key] = m;
    }
    return state;
  } catch {}
  return newLife();
}
export function saveLife(s) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(s));
  } catch {}
}
export function memory(s, p) {
  return (s.friends[p.id] ??= {
    visits: 0,
    bond: 0,
    heard: false,
    mood: ['Curious', 'Busy', 'Cheerful', 'Thoughtful'][p.index % 4],
    last: '',
  });
}
const kind = [
  'Thanks for listening. I needed that.',
  'It’s nice to be heard for a change.',
  'You always find a way to make me smile.',
];
const food = {
  Mangoes: 12,
  'Lentil soup': 28,
  'Rice bowl': 36,
  Sourdough: 17,
  'Cinnamon roll': 14,
  Cocoa: 12,
  'Iced tea': 10,
  Apple: 7,
  Groceries: 24,
};
export function greet(s, p) {
  const m = memory(s, p);
  m.visits++;
  if (m.mood === 'Hurt') return 'I remember what you said last time. Can we start over?';
  if (m.last) return 'Good to see you again. ' + m.last;
  if (m.heard)
    return m.bond >= 2 ? 'Hey, my friend! I was hoping you’d stop by.' : 'Hey again. How’s your day going?';
  return p.story;
}
export function actions(s, p) {
  const m = memory(s, p),
    a = [];
  function add(id, label, cost = 0, info = '') {
    a.push({ id, label, cost, info });
  }
  if (s.parcel === p.id) add('deliver', 'Hand over the parcel', 0, '+25 cr');
  if (p.items)
    for (const [item, price] of p.items)
      add('buy:' + item, item, Math.max(1, price - (m.bond >= 2 ? 1 : 0)), m.bond >= 2 ? 'Friend price' : '');
  switch (p.id) {
    case 'bazaar':
      add('sort', 'Help sort fruit', 0, '+9 cr · −8 energy');
      break;
    case 'kitchen':
      add('cook', 'Cook together', 0, 'Groceries + Ginger');
      break;
    case 'mall':
      add('style', 'Style a display', 0, 'Jacket + Headphones · +18 cr');
      break;
    case 'bread':
      add('bake', 'Pack bread orders', 0, '+7 cr · −6 energy');
      break;
    case 'clinic':
      add('care', 'Get a checkup', 5, 'Full energy');
      break;
    case 'bank':
      add('deposit', 'Deposit 10 cr', 10);
      add('withdraw', 'Withdraw 10 cr');
      break;
    case 'post':
      if (!s.parcel) add('post', 'Collect a delivery', 0, 'Earn 25 cr');
      else add('track', 'Find ' + byId[s.parcel].name);
      break;
    case 'gym':
      add('train', 'Join the running club', 0, '−12 energy · +1 fitness');
      break;
    case 'garage':
      for (const [i, c] of ['Alpine blue', 'Forest green', 'Factory red'].entries())
        add('paint:' + i, c, i === 2 ? 0 : 15);
      break;
    case 'park':
      add('rest', 'Rest in the gardens', 0, '+30 energy');
      add('plant', 'Plant sunflowers', 0, 'Uses Sunflowers · +12 cr');
      break;
    case 'cinema':
      add('film', 'Watch a short film', 6, '+22 joy');
      break;
    case 'studio':
      add('craft', 'Shape a clay cup', 4, 'A handmade gift');
      break;
  }
  if (!m.heard) add('listen', p.reply);
  else if (m.mood === 'Hurt') add('sorry', 'I’m sorry. I was rude.');
  else add('catch', 'How did things turn out?');
  if (p.owner) add('tip', 'Any local tips?');
  else add('tip', 'Where are you headed?');
  if (['Sunflowers', 'Iris bouquet', 'Clay cup'].some((k) => s.bag[k])) add('gift', 'Give a small gift');
  if (m.mood !== 'Hurt') add('rude', 'I don’t have time for this.');
  return a;
}
const gain = (s, k, q) => (s[k] = Math.min(100, Math.max(0, s[k] + q)));
function take(s, name) {
  if (--s.bag[name] <= 0) delete s.bag[name];
}
export function consume(s, name) {
  if (!s.bag[name]) return '';
  if (food[name]) {
    take(s, name);
    gain(s, 'energy', food[name]);
    gain(s, 'joy', 4);
    return 'Enjoyed ' + name + '.';
  }
  return (
    {
      Atlas: 'Check the city map for places to visit.',
      Notebook: 'Take this along to Clay Street.',
      Headphones: 'Pair these with a jacket at Arcade Mall.',
      Jacket: 'Bring headphones to style a display at Arcade Mall.',
      Ginger: 'Dev can use this with groceries at Juniper Kitchen.',
    }[name] || 'Offer this as a gift during a conversation.'
  );
}
export function act(s, p, id) {
  const m = memory(s, p),
    option = actions(s, p).find((a) => a.id === id);
  if (!option) return 'That’s already taken care of.';
  if (option.cost > s.cash) return 'You’re short on credits. Parcel House has paid deliveries.';
  const effects = { sort: [8, 9], bake: [6, 7], train: [12, 0] };
  if (effects[id] && s.energy < effects[id][0]) return 'You need a break. Rest for free at Birch Gardens.';
  const recipes = { cook: ['Groceries', 'Ginger'], style: ['Jacket', 'Headphones'], plant: ['Sunflowers'] };
  if (recipes[id]?.some((i) => !s.bag[i]))
    return 'Bring ' + recipes[id].join(' and ') + ' from the shops first.';
  s.cash -= option.cost;
  if (id.startsWith('buy:')) {
    const item = id.slice(4);
    s.bag[item] = (s.bag[item] || 0) + 1;
    m.last = 'How did you like the ' + item.toLowerCase() + '?';
    return 'Here you go! I’ve put the ' + item.toLowerCase() + ' in your bag.';
  }
  if (id.startsWith('paint:')) {
    s.paint = [0x2266db, 0x0c926c, 0xd53a18][+id.slice(6)];
    return 'Fresh paint! Your GT is ready.';
  }
  if (effects[id]) {
    const [effort, pay] = effects[id];
    s.energy -= effort;
    s.cash += pay;
    if (id === 'train') {
      s.fitness++;
      gain(s, 'joy', 10);
      return 'You finished session ' + s.fitness + '! Come back for another run.';
    }
    m.last = 'Thanks for pitching in on my last shift.';
    return 'That’s the last box! Here’s your ' + pay + ' credits.';
  }
  if (recipes[id]) for (const k of recipes[id]) take(s, k);
  switch (id) {
    case 'cook':
      gain(s, 'energy', 48);
      gain(s, 'joy', 15);
      return 'We made ginger stew together. The first bowl is yours.';
    case 'style':
      s.cash += 18;
      gain(s, 'joy', 20);
      return 'That outfit’s going in the front window! Here’s 18 credits.';
    case 'care':
      s.energy = 100;
      return 'All done. You’re ready for the rest of your day.';
    case 'deposit':
      s.bank += 10;
      return 'I’ve moved 10 credits into savings.';
    case 'withdraw':
      if (s.bank < 10) return 'You have less than 10 credits in savings.';
      s.bank -= 10;
      s.cash += 10;
      return 'Here are your 10 credits.';
    case 'post':
      s.parcel = ['flowers', 'bread', 'garage', 'clinic', 'mall', 'studio', 'books', 'coffee'][
        s.finished % 8
      ];
      return (
        'Please take this to ' + byId[s.parcel].owner + ' at ' + byId[s.parcel].name + '. I marked the way.'
      );
    case 'track':
      return 'Your delivery is for ' + byId[s.parcel].owner + '. Follow the mint route.';
    case 'deliver':
      s.parcel = null;
      s.cash += 25;
      s.finished++;
      m.last = 'That package arrived just in time.';
      m.mood = 'Grateful';
      m.bond++;
      return 'That’s the parcel! Thanks for bringing it over. You earned 25 credits.';
    case 'rest':
      gain(s, 'energy', 30);
      gain(s, 'joy', 10);
      return 'You take a seat under the trees. The city sounds a little quieter here.';
    case 'plant':
      s.cash += 12;
      gain(s, 'joy', 15);
      return 'Look out for our new sunflowers! Here’s 12 credits for the seeds.';
    case 'film':
      gain(s, 'joy', 22);
      return [
        'A tiny fox steals the last tram home. The credits roll over sleeping rooftops.',
        'An empty delivery van climbs Silverpine Pass at dawn. A reflection in the mirror reveals a stowaway kitten.',
      ][s.film++ % 2];
    case 'craft':
      s.bag['Clay cup'] = (s.bag['Clay cup'] || 0) + 1;
      return 'Your little blue cup is ready. Someone might like it as a gift.';
    case 'listen':
      m.heard = true;
      m.bond++;
      m.mood = 'Relieved';
      m.last = kind[p.index % 3];
      gain(s, 'joy', 5);
      return p.answer;
    case 'catch':
      return m.bond >= 2 ? 'Much better, thanks to you. ' + p.answer : p.answer;
    case 'gift': {
      const gift = ['Sunflowers', 'Iris bouquet', 'Clay cup'].find((k) => s.bag[k]);
      take(s, gift);
      m.bond += 2;
      m.mood = 'Delighted';
      m.last = 'I still have the ' + gift.toLowerCase() + ' you gave me.';
      return 'For me? You made my day. Thank you!';
    }
    case 'rude':
      m.heard = true;
      m.bond = Math.max(-2, m.bond - 1);
      m.mood = 'Hurt';
      m.last = '';
      return 'Oh. I thought we were talking. I’ll give you some space.';
    case 'sorry':
      m.mood = 'Hopeful';
      m.bond++;
      m.last = 'I’m glad we could talk things through.';
      return 'Thanks for saying that. Let’s start fresh.';
    case 'tip':
      return (
        p.tip ||
        [
          'Ben at Parcel House pays for deliveries.',
          'Bring groceries and ginger to Dev and you can cook together.',
          'Flowers and handmade cups make lovely gifts.',
          'Friends get a discount here. Try talking to the people you meet.',
        ][p.index % 4]
      );
  }
}

const chats = [
  [
    'I promised my neighbours I’d cook tonight. I can barely boil rice.',
    'Ask Dev for a recipe.',
    'You know, I will. His lentil soup smells amazing.',
    'I’m heading to Juniper Kitchen.',
  ],
  [
    'My bus was early for once. I’ve got an hour to spare.',
    'Have you seen the garden?',
    'I’ve walked past a hundred times. Maybe today I’ll go inside.',
    'Birch Gardens, if the sun stays out.',
  ],
  [
    'I’m looking for a birthday present for someone who says they want nothing.',
    'Make something yourself.',
    'A little cup! We used to drink cocoa after school.',
    'I’m on my way to Clay Street.',
  ],
  [
    'I’ve got a job interview and I’m a little shaky.',
    'You’ve got this. Take a breath.',
    'Thanks. I needed to slow down for a minute.',
    'The interview is at Arcade Mall.',
  ],
  [
    'I thought I saw an old friend. It’s been nine years.',
    'Go say hello.',
    'You’re right. Worst I can do is say hi to a stranger.',
    'We used to meet at Copper Cup.',
  ],
  [
    'I’ve written three postcards and forgotten all the stamps.',
    'Ben can help you.',
    'He still works there? That’s good news.',
    'I’m looking for Parcel House.',
  ],
  [
    'My sister just finished her first race!',
    'That calls for flowers.',
    'She does love irises. Thanks for the idea.',
    'I’ll stop at Wild Iris before I see her.',
  ],
  [
    'I moved here last week. I still get turned around on these blocks.',
    'The hills are north of the market.',
    'Oh! Now the street signs make sense. Thank you.',
    'I’m trying to get to Paper Moon.',
  ],
];
export function pedestrians() {
  const result = [],
    names =
      'Ash Lina Kit Maya Raviya Nico Tom Eri Ira Remy Jess Liam Zoe Jay Ava Pia Rani Kian Suki Mari Dan Leo Ella Jun Bea Gus Rae Daya Kitana Grace Eli Inez'.split(
        ' ',
      );
  for (let road = -2; road <= 2; road++)
    for (let j = 0; j < 5; j++)
      for (const dir of [-1, 1])
        for (let k = 0; k < (road === 0 ? 12 : 4); k++) {
          const i = result.length,
            index = i + 16;
          const [story, reply, answer, tip] = chats[(i * 7 + Math.floor(i / 8)) % chats.length];
          result.push({
            id: 'person' + i,
            index,
            name: names[i % names.length] + ' ' + 'LKSPDTANF'[Math.floor(i / names.length)] + '.',
            story,
            reply,
            answer,
            tip,
            lane: road * 112 + dir * (7.2 + (k % 3) * 0.68),
            base: -4056 - j * 112,
            phase: (i * 37.7) % 190,
            speed: 0.92 + (i % 6) * 0.135,
            dir,
          });
        }
  return result;
}
// Visitors browse the stalls on the inside of each arcade.
export function shoppers() {
  const names = 'Viv Luz Anil Pema Lena Kim Sol Rae Omar Noor Jack Ron Ali Mabel Sky Rio'.split(' ');
  return venues.flatMap((v) =>
    Array.from({ length: v.id === 'bazaar' || v.id === 'mall' ? 8 : 4 }, (_, i) => {
      const [story, reply, answer, tip] = chats[(v.index * 3 + i) % chats.length];
      return {
        id: 'shopper' + v.index + '-' + i,
        index: 300 + v.index * 8 + i,
        name: names[v.index] + ' ' + 'BYWQHECX'[i] + '.',
        story,
        reply,
        answer,
        tip,
        lane: v.road + v.dir * (16.5 + (i % 2) * 8),
        base: v.z,
        dir: v.dir,
        phase: 4.6 * i + v.index,
        speed: 0.64 + 0.08 * i,
      };
    }),
  );
}
export function browse(p, t) {
  const phase = (t * p.speed + p.phase) % 48;
  const d = phase < 24 ? phase : 48 - phase;
  const stopped = d > 20;
  return {
    x: p.lane,
    z: p.base + Math.min(20, d) - 10,
    yaw: stopped ? (p.dir * Math.PI) / 2 : phase < 24 ? Math.PI : 0,
    stopped,
  };
}
export function walk(p, time) {
  // Stop to browse at the two windows in the block before returning.
  const phase = (time * p.speed + p.phase) % 200;
  const forward = phase < 100;
  const a = forward ? phase : 200 - phase;
  const d = a < 21 ? a : a < 27 ? 21 : a < 73 ? a - 6 : a < 79 ? 67 : a - 12;
  const stopped = (a >= 21 && a < 27) || (a >= 73 && a < 79);
  return {
    x: p.lane,
    z: p.base + d - 44,
    yaw: stopped ? (p.dir * Math.PI) / 2 : forward ? Math.PI : 0,
    stopped,
  };
}
export function cityRoute(p, v) {
  const nearX = Math.round(p.x / 112) * 112;
  const approach = { x: v.road, z: v.z };
  const end = { x: v.road + v.dir * 10, z: v.z };
  if (Math.hypot(p.x - end.x, p.z - end.z) < 13) return [p, end];
  if (nearX === v.road) return [p, approach, end];
  const cross = -4000 + Math.round((p.z + 4000) / 112) * 112;
  return [p, { x: nearX, z: cross }, { x: v.road, z: cross }, approach, end];
}

// Typed replies are matched locally. Never persist the player's raw text.
export function respond(s, p, text, dusk = false) {
  const m = memory(s, p);
  const q = text.toLowerCase().replaceAll('’', "'").trim();
  const match = (re) => re.test(q);
  if (match(/\b(sorry|apologize|apologise|my bad)\b/))
    return m.mood === 'Hurt' ? act(s, p, 'sorry') : 'It’s okay. We’re good.';
  if (match(/\b(stupid|hate you|shut up|idiot|go away)\b/))
    return m.mood === 'Hurt' ? 'I need some space.' : act(s, p, 'rude');
  if (match(/\b(where|find|directions?|looking for|nearest)\b/)) {
    const place = venues.find((v) =>
      [v.id, v.owner, v.name, v.type, ...v.items.map((i) => i[0])].some((k) =>
        (' ' + q.replace(/[^a-z0-9é]+/g, ' ') + ' ').includes(' ' + k.toLowerCase() + ' '),
      ),
    );
    if (place)
      return place.id === p.id
        ? 'You’re in the right place. What can I do for you?'
        : place.name +
            ' is on the city map at ' +
            (place.index + 1) +
            '. Ask for ' +
            place.owner +
            ' when you get there.';
    return 'Try the city map. All sixteen places are numbered. What name are you looking for?';
  }
  if (match(/\b(hungry|food|eat|lunch|dinner|breakfast)\b/))
    return p.id === 'kitchen'
      ? 'Try the lentil soup. My dad would have insisted.'
      : 'Dev at Juniper Kitchen makes a good rice bowl. It’s number 2 on the map.';
  if (match(/\b(money|work|job|earn|credits)\b/))
    return 'Ben pays 25 credits per parcel. Find him at number 11. Mira also needs a hand sorting fruit.';
  if (match(/\b(stressed|tired|anxious|sad|lonely|rough|bad day|upset)\b/)) {
    m.mood = 'Concerned';
    m.last = 'How are you feeling today? You sounded worn out last time.';
    return 'That sounds hard. Want to take a quiet minute here? I’m happy to listen.';
  }
  if (match(/\b(thanks|thank you|appreciate|kind|nice|great job|well done)\b/)) {
    if (m.mood === 'Hurt') return 'Can we talk about what happened earlier?';
    if (!m.thanked) {
      m.thanked = true;
      m.bond++;
    }
    m.mood = 'Cheerful';
    return 'That was kind of you to say. You’ve brightened my day.';
  }
  if (match(/\b(how are you|what.s wrong|how.s it going|tell me more|your day|how do you feel)\b/))
    return m.mood === 'Hurt' ? 'Still a bit hurt, honestly.' : m.heard ? p.answer : p.story;
  if (match(/\b(remember|met before|friends)\b/))
    return (
      m.last ||
      (m.visits > 1
        ? 'Of course. This is visit ' + m.visits + '!'
        : 'We just met. I’m ' + (p.owner || p.name) + '.')
    );
  if (match(/\b(hello|hi|hey|morning|afternoon|evening|namaste)\b/))
    return (dusk ? 'Good evening! ' : 'Hey! ') + (m.visits > 1 ? 'It’s good to see you back.' : p.story);
  if (match(/\b(yes|sure|okay|help|listen)\b/)) return m.heard ? p.answer : act(s, p, 'listen');
  return 'I’m not sure I followed. Ask me about my day, a shop, food or work.';
}
