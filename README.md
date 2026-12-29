# WORLD CHAOS 3D

Explore Earth from the air, move seven continents on a WebGL globe and see what happens when two coastlines meet.

![The Matterhorn in the aerial explorer](docs/alps.jpg)

## Play

Download [WORLD-CHAOS-3D.html](WORLD-CHAOS-3D.html) with GitHub’s **Download raw file** button and open it in a WebGL 2 browser. The single-file edition includes medium-resolution starter maps and fetches finer tiles when online. The Matterhorn and Midtown starter views, their AI panoramas, the globe and the simulation are included. Other aerial destinations, **NASA Worldview** and the **Roads** layer stream tiles over the internet. Tile providers receive requests for the area you view.

To run from the project folder, start a static server with `python3 -m http.server 3000` and open `http://localhost:3000/`. A browser with hardware acceleration gives the best experience. Choose Low graphics in the main menu on slower devices.

The game opens at the globe menu. **Explore Earth** opens the aerial explorer, **Create world** opens the continent editor and **Enter world** visits your current planet. **Simulation** opens the terrain with local drives, animals and volcanoes where available. **Open world** starts on Ocean Drive in the fictional district of Solara Bay. Direct links are `?view=enter` for the descent, `?view=earth` for the aerial map, `?view=open` for the new chase view, `?view=drive` for manual driving and `?view=highway` for the guided highway.

## Resolution and scenery

Select **1080p**, **1440p** or **4K** in **Settings** or below the weather menu. The picker shows the drawing buffer dimensions. At 16∶9, 4K uses 3840 × 2160 pixels. Other aspect ratios keep their proportions within the pixel budget. **Auto** adjusts the 3D drawing buffer to sustained changes in frame rate. Text and controls stay at screen resolution. New installations use Medium graphics. The game keeps existing graphics preferences. A smaller physical screen will downsample the image. The source imagery has varying ground resolution.

**Hide controls** clears the driving view. Try **Golden hour** at the Matterhorn, **Rainfall** near Zermatt and **Scenic** over the Ganges. Snow and rain move in a 3D volume with the camera and wind. Skies, lighting and road conditions are illustrative.

The web build loads the nearest regional pack as needed. The full portable build includes local imagery, elevation and OpenStreetMap data for the areas around all 38 stops, plus the Songhua basin in China. The smaller GitHub HTML includes starter layers for the Matterhorn and Zermatt, plus all eight river packs. Both downloadable builds include all 33 street windows. Between stops, high detail can require a connection. Forests are generated inside mapped woodland areas at medium and high quality. Individual tree locations and heights are approximate.

## Use an older HTML copy

In the downloadable edition, **Import maps** accepts a previous World Chaos 3D HTML file. Choose **Save game with upgraded maps** to download a new copy if the older file includes larger compatible Alpine or Midtown terrain packs. The game reads the two data archives locally. It ignores scripts, markup and unrelated assets from the previous file. Keep the previous version until you have opened the new one. Browser saves can be tied to a particular file.

## Open world

Choose **Open world** at the main menu to start on Ocean Drive at sunset in Solara Bay. This original, bounded coastal district has 15 connected streets, two parks, a pier, moving traffic and animated pedestrians. The orange player arrow on the minimap shows your heading. Mint dots indicate contacts. Use the ••• menu for wet or dry roads and daylight or sunset. H toggles the driving interface. Low graphics reduces the crowds and traffic and skips the extra reflection pass.

Four local routes award a new paint finish for the coupe. Meet Isla on the west sidewalk for a walk to the pier, deliver film reels for Ravi via Pier Street, take Kai’s boat course or fly a survey for Zoe. Completing another route changes the finish. Your most recent finish is saved locally. Decorative street props and crowds can be passed through. Vehicle collisions use simplified stopping distances. The city, its traffic and special activities are exclusive to this fictional area.

Use `?view=drive` to start on Westminster Bridge in London. Choose **Drive here** from the aerial view or **Drive** after landing to find a road near that location on the original Earth. Use the place selector for 33 starter areas. New streets load from OpenStreetMap via VersaTiles as you drive beyond the bundled data. This sends tile coordinates to the provider and requires internet access. Coverage varies. A location without nearby roads may require choosing another starting point.

- W or ↑ accelerates. S or ↓ brakes, then reverses. A and D or the left and right arrows turn the wheel. Touch controls work together. Slow down for bends. The car stops at the edge of the drivable road network.
- R realigns with the nearest street. C cycles through cockpit, chase and overhead views. Space pauses and Escape exits. Drag the windshield to look around or drag in chase view to orbit the car. Open `?view=drive&camera=chase` to start behind the car.
- The coupe uses metallic clearcoat, separate normal and roughness textures for leather and paint, and prefiltered day and sunset HDR lighting. The soft contact shadow is projected onto the road. Reflections use two representative environments, so nearby street geometry does not appear in the paint.
- **Blur · Auto** adds depth-based motion blur to the scenery above 18 km/h. The cockpit, car, overhead map and controls stay sharp. Low graphics, sustained slow frames and drawing buffers over three megapixels bypass the effect. Reduced motion starts with blur off. Use the blur button to disable it at any time.
- The minimap rotates with the car. Street centerlines, waterways and available footprints use OpenStreetMap data. Street width, grade, building heights, architecture, vegetation, tunnel interiors and the clock tower are approximations. Local streets are level, with measured distant relief where available. Traffic rules, one-way travel and exact grade separation are not modeled. This game is unsuitable for navigation.

### Exploring and activities

Use the on-screen travel buttons or the number keys to change modes within an area. The four controls also work on touch screens.

| Key | Mode | Controls and boundaries |
| --- | --- | --- |
| 1 | Car | Return to the parked car or move to a nearby mapped road. |
| 2 | Walk | Move in first person with W/S and turn with A/D. Look around by dragging. |
| 3 | Boat | Launch at a stretch of nearby mapped water. W accelerates, S reverses and A/D steer. Bridges and shores stop the boat. If the area is inland, use the London shortcut. |
| 4 | Fly | Start airborne. Use W/S for speed, A/D to bank, and E/Q to climb and descend. The plane can hover. Flight stays within loaded street tiles. Switch back to a ground mode to return to a street. |

Use **F** to talk to a nearby host or **M** for all activities. Jo and Max offer four routes in every area, with four additional routes in Solara Bay. Isla sends a written message. The other five hosts send voice notes. Selecting one starts the route and plays the briefing. Follow the arrow and reach all three markers in order. Best times are stored in this browser for each area. Changing mode or resetting ends the current activity. Voice notes are prerecorded, with captions. Click or press a key once to enable audio. Sound on/off uses the game-wide preference.

### Highway tour

Choose **•••** and then **Highway tour** inside Open world. The fictional highway follows a continuous loop of approximately 90,489 km between 38 stops on the original geography. The drive starts in the Alps. Use the stop selector to jump to the Nile, Ganges, Amazon, Himalayas or Antarctic coast. The route crosses oceans on simulated viaducts. Keep **Roads** in the explorer for the separate OpenStreetMap street overlay.

- Use A and D or the steering buttons to change lanes. W accelerates, S brakes, Space pauses. The vehicle follows the road automatically.
- Drag to look around. C or the camera button cycles through Driver, Chase and Scenic. The speed menu includes accelerated travel.
- Drag the distance slider to move along the loop. **Explore here** opens the aerial map at the current coordinates. **Exit** returns to the previous location.
- The map loads measured elevation and satellite imagery where available and falls back to coarser global relief when local tiles are missing. The road and its supports are generated. The ocean crossings do not exist in real life.

## Rivers and graphics recovery

Use **Rivers** to choose an aerial view. The web edition can open directly at `?river=ganges`, `?river=nile` or `?river=hooghly`. Add `&map=1` to open the lightweight satellite map without WebGL. Drag to pan and use + or − to zoom. A graphics interruption switches to this map until the browser restores 3D. **3D main menu** reloads the game at the globe with a reduced initial render scale. Reloading discards unsaved changes.

On the original Earth, riverbanks and islands use mapped geometry. Current direction is estimated from nearby mapped lines and is a visual effect. In a collision, the game instead routes water downhill across the newly raised terrain. Closed basins trap water and tributaries grow wider as their catchment grows.

## Water, mountains and weather

OpenStreetMap water areas and lines load from the regional packs or online tiles independently of the Roads switch. The water animation uses line directions where available. Surface movement and reflections are simulated. Terrain detail varies with the underlying satellite and elevation coverage. Terrain shadows follow the displayed relief. The snow shader blends the imagery with elevation, slope and aspect.

Choose **Local weather** to request model estimates for the viewed area from [Open-Meteo](https://open-meteo.com/). This sends the rounded map center over the network and checks for updated conditions while traveling. **Snowstorm** simulates snowfall in any climate. Weather effects are visual estimates. The imagery and weather data can represent different dates.

## Where to start

- The first **Explore Earth** view looks over the Matterhorn. Choose **AI ground view** to look around an imagined alpine lake. The arrow beside the mountain name takes you to Midtown Manhattan. Try the ground view again for a street panorama.
- **Search Earth** accepts place names from a local index of 7,342 Natural Earth locations, decimal coordinates and Google Maps, Google Earth and NASA Worldview links that include coordinates. Try Kolkata, Mount Fuji or Venice. The search also includes wildlife and volcano trips.
- **NASA Worldview** opens a satellite map centered on your location. Choose a date for daily NOAA-20 VIIRS or Aqua MODIS imagery. The date starts three days back to allow for processing. Blue Marble and the 2012 city lights are fixed composites. Drag or zoom the map and choose **Explore in 3D** to fly to the center. Daily imagery can show clouds or gaps in orbital coverage.
- **Google Earth ↗** opens Google Earth in a new tab at the same coordinates on the original planet. **Worldview ↗** opens NASA’s full viewer. Both require an internet connection.
- Choose **Roads** to show real roads, bridges, dashed tunnels, waterways and place names. Choose **2D** for an overhead view. Map details depend on OpenStreetMap coverage. The overlay follows the first source region at a collision.
- Choose **World editor → Try collision → Enter world** to bring South America and Africa together. The descent lands directly in the new terrain. **Wildlife** shows giraffes and macaws meeting, **Volcano** visits the crater and **Scenic ride** follows a generated mountain pass. Use **Aerial** to return to the map.
- The Main menu button leaves the aerial view. **Orbit** returns to the globe, where you can aim the crosshair and select **Dive**.

## Map coverage

Aerial mode drapes Swiss and US aerial photographs or global Sentinel-2 imagery over measured terrain. Midtown adds 10,595 building footprints with roof heights from NYC Open Data and generated facades. Other areas show buildings in the imagery. Zooming past the resolution of a source will blur details. Aerial coverage stops near 85° latitude. Imagery dates and resolution vary. The two fixed ground panoramas are AI-generated scenes, so buildings and road layouts can differ from the real places. No Google imagery is bundled or streamed.

The **Simulation** button opens the generated, playable landscape. The simulation uses its own local routes and exaggerated landmarks. It can run offline. Edited collisions are fictional in both views. The coordinates on the aerial map refer to the original source geography.

![Macaws and giraffes at the new land bridge](docs/land-bridge.jpg)

## Controls

| Where | Action | Controls |
| --- | --- | --- |
| Aerial | Orbit or tilt | Drag. Use right-drag, WASD or the four-arrow button to pan. In 2D, drag to pan. |
| Aerial | Zoom | Scroll, pinch, + or − |
| AI ground view | Look around or leave | Drag to turn, scroll to zoom, then choose Back to 3D or Esc |
| Main menu | Turn or zoom Earth | Drag, scroll or pinch |
| Editor | Select land | Click land or choose a continent by name |
| Editor | Move land | Drag it across the globe |
| Editor | Turn the globe | Drag ocean or right-drag anywhere |
| Editor | Rotate selected land by 15 degrees | Q and E or the rotation buttons |
| Editor | Change viewpoint | Focus, scroll, pinch or use + and − |
| Editor | Choose where to land | Pin, then tap any point on Earth |
| Editor | Undo and redo | Ctrl/Cmd + Z, Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z |
| Editor | Save or recover the last save | Save world or Ctrl/Cmd + S |
| Flight | Move | WASD or the touch stick. Hold F for faster terrain flight. |
| Flight | Look around | Drag or click the mouse icon to capture the cursor. Esc releases it. |
| Flight | Change altitude | Scroll, pinch, Space to climb, Shift to descend, + to descend or − to climb |
| Terrain | Search for an animal, region, landmark or volcano | Places |
| Terrain | Travel a local road | Scenic ride, then drag to look or use Pause, Resume and Replay. W speeds up and S reverses. Choose Fly to leave the road. |
| Terrain | View local ecology or eruptions | Wildlife or Volcano where available. Choose Fly to return to free movement. |
| Map | Pan or change scale | Drag, use + and − or choose Recenter. Tap labels to start a trip. Side streets and buildings appear as you zoom in. |
| Terrain | Visit another collision or coast | Arrow by the landing name |
| Terrain | Jump to a point or return to your arrival view | Map, then tap the relief map or choose Back to landing |
| Terrain | See the global impact | Orbit, then aim the center crosshair at Earth and choose Dive |
| Flight or editor | Go back | Editor, back arrow or Esc |

Select a buried continent by name to reveal it. Moving or rotating brings it to the top of the editor. Enter world prioritizes a pin, then a detected collision or narrow strait, then a scenic coast. Changing a continent clears the pin. A fresh unmodified Earth without a selection starts at a New Zealand coast.

The game keeps the last 100 edits for undo during a session. Save world stores one arrangement in the current browser and loads it on startup. Reset Earth restores the original layout and keeps the previous save. Sites, files, browser profiles and private sessions can have separate storage. Flight position and pins are temporary.

## Using Google Maps

In flight over terrain, choose **Map → Find a Google Maps location**. Paste decimal latitude and longitude such as `46.577, 8.005`, or a full Maps URL containing coordinates. The game finds the original continent and follows its rotation to the new location. An original ocean point stays at its original coordinates. The parser works offline. Short links and place names alone do not supply coordinates.

The source links on the map open the original locations in Google Maps satellite view in a separate tab. These optional links require a connection. The terrain map inside the game shows your modified world. No Google imagery, API key or network service is needed to run the simulation.

## How the simulation works

Each continent is a separate curved mesh. The seven groups use approximate boundaries, with nearby islands and Oceania grouped under Australia. Country names identify original terrain at a landing site. Countries move with their parent continent. Very small islands and narrow channels can fall below the resolution of the global atlas.

The engine samples the inverse rotations of all seven pieces, including layers underneath other land. If two moved shorelines nearly touch, it looks for open water between them. Shallow overlaps can flood along the contact line. Higher compression closes the channel and lifts the ground. The strongest collisions can add a vent along the boundary. An eruption here is a gameplay event. The volcano list includes dormant and extinct peaks, and says nothing about actual hazards.

A dry connection can bring two populations and their trees together. Local vegetation and animal choices follow the original latitude and continent, while cold conditions respond to current latitude and elevation. Open ocean can support an orca pod. These are representative, stylized encounters. The game does not model population sizes or actual animal ranges.

Roads are local scenic routes generated for the landing area. Their profiles limit the slope, with bridge supports over depressions and illuminated tunnels through ridges. Routes and settlements can differ between landings and graphics settings. Drainage follows the steepest downhill neighbor and stops at a basin or coastline. Ground-level details, villages, landmarks and animals are exaggerated in scale for visibility.

A small neural network trained on real global relief predicts fine-scale roughness from elevation, slope, a vegetation proxy and latitude. Procedural terrain generation uses that estimate, Alpine height samples and the local overlap to build a rolling 420 km terrain patch. Detail is anchored to the planet. The map, camera clearance and coastlines use the rendered height field. Terrain and trees are exaggerated for visibility. The results are fictional and do not predict real geology or reproduce exact satellite scenery. Use orbit for large distances.

## Development

The compiled game and preprocessed assets are included. For development, install Node.js 22.12+ and run `npm ci`, `npm test` and `npm run build`. With ImageMagick installed, use `COMPACT=1 npm run build` to recreate the smaller downloadable edition. Building updates game.js and writes the portable HTML to the parent directory. Copy that file back here to update the standalone snapshot in this repository. The tests exercise the included data, collision behavior, streaming terrain, location lookup, tunnel clearance, volcanic terrain and animal habitats.

- `src/survey.js` and `imagery.js` handle terrain, tile packs and camera movement. `streets.js` draws street data and place labels, `metropolis.js` builds Midtown `panorama.js` renders spherical views and `worldview.js` displays NASA GIBS imagery.
- `tools/survey.py` rebuilds starter tiles with Pillow and NumPy. Run `python tools/regions.py` to rebuild the destination packs from the sources in NOTICE.txt. `tools/city.py` converts the NYC building data. `tools/places.py` builds the city index with pyshp. Run from the project root. The scripts cache source data in `../scratch`.
- `src/main.js`, `view.js`, `ui.js` and `history.js` handle modes, input, camera transitions and saves.
- `src/planet.js` and `shaders.js` implement the globe, overlap shading, day and night lighting, atmosphere and cloud layers.
- `src/geography.js` finds contact areas, maps locations to source countries and runs the local relief model.
- `src/region.js` computes elevations, terrain shadows, ambient occlusion and approach framing.
- `src/wilderness.js` and `nature-shaders.js` render terrain meshes, instanced forests, sky and moving water. Low quality uses sky reflection in place of a separate landscape reflection pass.
- `src/atlas.js` and `coordinates.js` implement the interactive relief map and location lookup.

- `src/route.js` computes the global path and road grade. `src/viaduct.js` creates the deck and piers. `src/expedition.js` runs the drive and weather effects. `src/landscape.js` renders water and terrain detail.

The optional training script uses Python with Pillow, NumPy, SciPy and scikit-learn. To retrain, place the original elev_bump_4k.jpg from the WebGL Earth example in the working directory and run `python3 tools/train.py`. This replaces assets/geology.png and src/weights.json. Rebuild after retraining. See NOTICE.txt for sources and licenses.

The driving street windows can be rebuilt using `python tools/streetpacks.py`. The script skips existing packs. See NOTICE.txt for the data license and archive format.
