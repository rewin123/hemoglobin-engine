# Metro Tide

## Scene

The player manages traffic on the waterfront. The foreground shows two opposing streams of cars,
pedestrians at crossings and a suspension bridge. Zooming out reveals trains, boats on the canal,
parks and glass towers on both banks. Coordinate the traffic lights to speed up travel
or trigger a meteor strike in the business district and watch residents react.

## Simulation

- Each of the 10,000 agents has its own route position and speed. There are 1,720 cars and 8,280 pedestrians.
  The Blood `travel` system updates every row in WASM, including off-screen agents.
  Game code defines the route geometry and traffic signals. Trips counts completed route cycles.
- Wheels, reflections, headlights, taillights, shadows and roofs use the same isometric projection as the streets.
  The game prepares sprites for every direction and color at a resolution that supports close-ups.
- The impact removes a group of towers, leaves a crater and stops cars within 186 units of the impact.
  Pedestrians within that radius run away along their streets. Debris obscures agents inside the crater.
  The system continues updating all 10,000 rows.
- Routes loop. The simulation omits collisions and detours. Smoke, debris and fire use elapsed time and a fixed seed.
  These effects do not count toward the population.

## Controls

Drag to pan. The mouse wheel zooms around the pointer. **−** and **+** zoom around the center.
**Green wave** coordinates traffic lights. The upper-right buttons control pause and speed.
**Meteor** resumes normal speed and pulls the camera back to frame the impact.
You can trigger another meteor three seconds after impact. **Restart** resets the shift.

## Eight-second shot

| Scene time | Action |
|---|---|
| 0–1.5 s | Track cars at the crossing with the population visible. |
| 1.5–3.75 s | Pull back to reveal the bridge, canal and towers. Fade out the interface. |
| 3.6–5.2 s | The sky darkens. A glowing meteor crosses the frame diagonally, trailing fire. |
| 5.2–6.4 s | A flash and shock wave shake the camera. Dust and debris spread outward. |
| 6.4–8 s | Smoke drifts aside, revealing a smoldering crater. Traffic continues on nearby streets. |

## Verification

Check the starting view, zoom, traffic in both directions and the Meteor button in the interactive version.
For recording, call `createScene(canvas, { capture: true })` and pass increasing times from 0 to 8 seconds to `render(t)`.
Repeating the same time steps should reproduce the sequence.
