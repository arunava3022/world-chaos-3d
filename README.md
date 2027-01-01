# World Drive

Drive Highway 7 between two mountain cities, take the 5.17 km summit loop, explore a fictional beachfront city, or choose mapped streets around the world. The game starts directly in the car.

## Play

Download [World-Drive.html](World-Drive.html) with GitHub’s **Download raw file** button. Open the file in a modern browser with WebGL 2 and hardware acceleration. To run the web build locally, start `npm start` and open `http://localhost:3000/`.

### Pick a drive

- **Highway 7** starts south of the pass, heading toward Northgate. Hold W or Gas to follow the gold line. The 8.2 km road between Northgate and Sunvale stays on land and connects to both street grids. Choose either city to start on its main avenue facing the other city. These two cities and the pass share one fictional map. Select ••• and **GT · Factory red** to restore the coupe's red paint.
- **Silverpine Pass** starts on Cascade Road. Steer at the overhead signs to join the summit loop. Use A or D to take over steering. The pass has three waterfalls, a river, forested hillsides and a crowd that responds to your horn.
- **Solara Bay** has a beachfront, a pier, two parks, traffic and eight activities. Four local challenges unlock car paint. Use the ••• menu to switch between wet and dry asphalt.
- **World Drive** opens destination search and the graphics settings. Choose any of 33 bundled mapped areas from the place selector, or type a city, decimal latitude and longitude, or a full map URL. Search runs locally against Natural Earth city names and bundled stops. Place names can have multiple matches. Coordinates are limited to 85° north or south.

Roads outside starter areas stream from OpenStreetMap via VersaTiles as you drive. The provider receives tile coordinates. A connection and road coverage are necessary for these areas. City search takes you to a nearby available road. Separate landmasses and disconnected road systems require changing destinations. Street geometry, river locations and building footprints use mapped data where available. Widths, facades, vegetation and vehicles are illustrative. Driveable surfaces are locally level. The two fictional environments have their own scenery. The game is unsuitable for navigation.

Use `?place=north`, `?place=south`, `?place=pass`, `?place=bay`, `?place=London` or `?camera=cockpit` for alternative starts.

### Northgate city life

Choose **Northgate** or launch with `?place=north`. Use **N** to open the directory and bag, select a numbered destination, then choose **Set route** or **Visit on foot**. You can also follow the street signs and walk into the shops. Stop near a counter or a pedestrian and press **F** to interact.

The city has 16 staffed destinations, 280 sidewalk pedestrians and 72 shoppers. Nearby residents are rendered in batches. Conversations use written stories, branching responses and local keyword matching. Try asking about someone's day, food, directions or work. Typed text stays in the browser. Wallet, inventory, deliveries and relationships are saved in local storage when available. In-game credits have no cash value.

Start at Saffron Bazaar to help sort fruit, then get groceries at Green Basket and ginger at the bazaar to cook at Juniper Kitchen. Collect a parcel at Parcel House for another way to earn credits. Only the marked ground-floor venues offer services. The other buildings are scenery.

### Controls

| Action | Key |
| --- | --- |
| Accelerate, brake and reverse | W / S or ↑ / ↓ |
| Steer | A / D or ← / → |
| Change camera or look around | C or drag |
| Toggle bend assist on Silverpine | B |
| Honk | J |
| Realign on the nearest road | R |
| Pause | Space |
| Destinations and graphics | Escape |
| Car, walk, boat, plane | 1, 2, 3, 4 |
| Change aircraft altitude | E / Q |
| Talk or browse activities | F / M |
| Hide driving controls | H |

Click, tap or press a key to enable sound. Mobile controls support multi-touch. Best times and the latest paint finish are stored locally. Aircraft and boats operate within loaded areas. Water launches require enough open water. People and street props are decorative. Traffic on Highway 7 and in Solara Bay uses simplified collisions.

### Rendering

Silverpine combines displaced terrain, a cutout conifer atlas, baked soft shadows, height fog and localized volumetric mist. The river, mapped waterways and wet surfaces in Solara Bay use a reduced-resolution planar reflection where supported. Low graphics skips this extra pass. Auto resolution adapts to slow frames. A fixed 1080p, 1440p or 4K buffer may cost more frames on a slower GPU. Changing graphics quality reloads the current area.

## Build and test

Run `npm ci`, `npm test` and `npm run build`. The entry point is `src/drive.js`. The build writes `game.js` and a standalone `../World-Drive.html`. Use `COMPACT=1 npm run build` to make the smaller download with fewer background terrain packs. Both versions include all 33 street packs, Silverpine and Solara Bay. Credits are in [NOTICE.txt](NOTICE.txt).
