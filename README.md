# WORLD CHAOS 3D

Move seven continents on a WebGL globe and fly through the wilderness you create.

![A flooded valley between two colliding continents](docs/collision.png)

## Play

Download [WORLD-CHAOS-3D.html](WORLD-CHAOS-3D.html) with GitHub’s **Download raw file** button and open it in a WebGL 2 browser. All assets and game code are embedded. Alternatively, start a static server in this extracted folder with `python3 -m http.server 3000` and open `http://localhost:3000/`. A GPU with hardware acceleration gives the best experience. Choose Low graphics on slower devices.

For a first flight, choose **Create world → Try collision → Enter world**. This aligns South America with Africa in one undoable edit. Follow the channel between the new mountain ranges. Return to the editor, rotate South America and fly back in to see the changed terrain.

## Controls

| Where | Action | Controls |
| --- | --- | --- |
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
| Terrain | Visit another collision or coast | Arrow by the landing name |
| Terrain | Jump to a point or return to your arrival view | Map, then tap the relief map or choose Back to landing |
| Terrain | See the global impact | Orbit, then aim the center crosshair at Earth and choose Dive |
| Flight or editor | Go back | Editor, back arrow or Esc |

Select a buried continent by name to reveal it. Moving or rotating brings it to the top of the editor. Enter world prioritizes a pin, then a detected collision or narrow strait, then a scenic coast. Changing a continent clears the pin. A fresh unmodified Earth without a selection starts at a New Zealand coast.

The game keeps the last 100 edits for undo during a session. Save world stores one arrangement in the current browser and loads it on startup. Reset Earth restores the original layout and keeps the previous save. Sites, files, browser profiles and private sessions can have separate storage. Flight position and pins are temporary.

## Using Google Maps

In flight over terrain, choose **Map → Find a Google Maps location**. Paste decimal latitude and longitude such as `46.577, 8.005`, or a full Maps URL containing coordinates. The game finds the original continent and follows its rotation to the new location. An original ocean point stays at its original coordinates. The parser works offline. Short links and place names alone do not supply coordinates.

The source links on the map open the original locations in Google Maps satellite view in a separate tab. These optional links require a connection. The terrain map inside the game shows your modified world. No Google imagery, API key or network service is needed to run the simulation.

## How the landscape works

Each continent is a separate curved mesh. The seven groups use approximate boundaries, with nearby islands and Oceania grouped under Australia. Country names identify original terrain at a landing site. Countries move with their parent continent. Very small islands and narrow channels can fall below the resolution of the global atlas.

The engine samples the inverse rotations of all seven pieces, including layers underneath other land. If two moved shorelines nearly touch, it looks for open water between them. Where land overlaps, the local terrain blends the two deepest source layers, raises ridges and cuts a winding flooded valley near their equal-depth boundary. Tiny or uneven contacts may have dry sections. A pin can take you inland away from the channel.

A small neural network trained on real global relief predicts fine-scale roughness from elevation, slope, a vegetation proxy and latitude. Procedural terrain generation uses that estimate, Alpine height samples and the local overlap to build a rolling 420 km terrain patch. Detail is anchored to the planet. The map, camera clearance and coastlines use the rendered height field. Terrain and trees are exaggerated for visibility. The results are fictional and do not predict real geology or reproduce exact satellite scenery. Use orbit for large distances.

## Development

The compiled game and preprocessed assets are included. For development, install Node.js 22.12+ and run `npm ci`, `npm test` and `npm run build`. Building updates game.js and writes the portable HTML to the parent directory. Copy that file back here to update the standalone snapshot in this repository. The tests exercise the included data, contact detection, position lookup, region streaming and coordinate parsing.

- `src/main.js`, `view.js`, `ui.js` and `history.js` handle modes, input, camera transitions and saves.
- `src/planet.js` and `shaders.js` implement the globe, overlap shading, day and night lighting, atmosphere and cloud layers.
- `src/geography.js` finds contact areas, maps locations to source countries and runs the local relief model.
- `src/region.js` computes elevations, terrain shadows, ambient occlusion and approach framing.
- `src/wilderness.js` and `nature-shaders.js` render terrain meshes, instanced forests, sky and moving water. Low quality uses sky reflection in place of a separate landscape reflection pass.
- `src/atlas.js` and `coordinates.js` implement the interactive relief map and location lookup.

The optional training script uses Python with Pillow, NumPy, SciPy and scikit-learn. To retrain, place the original elev_bump_4k.jpg from the WebGL Earth example in the working directory and run `python3 tools/train.py`. This replaces assets/geology.png and src/weights.json. Rebuild after retraining. See NOTICE.txt for sources and licenses.
