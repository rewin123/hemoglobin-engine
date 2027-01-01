# Low Orbit

Eight crew members live on an orbital station with only a thin hull between them and space.
The game starts under normal conditions. The player monitors the crew, inspects compartments,
triggers a breach, closes doors and restores breathable air in the eastern half of the station.

## Visual design

[Screenshots from the RimWorld developers](https://rimworldgame.com/) illustrate three useful techniques.
An overhead camera reveals adjoining rooms, furnishings distinguish room functions and map labels match crew portraits.
The station has original compartments, equipment, astronauts and controls.

Objects occupy a 42 × 22 grid. Hydroponics, the medbay, the bridge and the reactor are on the north side.
Quarters, the galley, the workshop and the cargo hold are on the south side.
A corridor with a four-panel airlock separates them.

## Atmosphere

Every open tile represents the same volume at a fixed temperature. It stores partial pressures for oxygen,
inert gas and CO₂. Their sum gives total pressure. Gas flows between adjacent tiles in proportion
to each gas's partial pressure difference. Each edge is evaluated once from a snapshot of the previous step.
The amount leaving one tile equals the amount entering the other.
A closed door blocks flow. Crew members consume O₂ and release CO₂.
A breach exposes the eastern corridor to vacuum.

This simplified diffusion model neither solves fluid dynamics equations nor predicts the safety of a real spacecraft.
The pressure map colors each tile according to its current state.
The sensor panel shows numerical pressure and oxygen readings.

## Gameplay and mods

1. Select the eastern corridor. Open a breach and watch pressure drop across the deck as gas jets into space.
2. Seal the airlock. The western half retains its air. Opening doors to the eastern rooms reduces their pressure.
3. Patch the hull manually or open **Mods** and load the emergency Blood mod.
   It seals the hull and speeds up air replenishment. The system code changes in place,
   preserving crew members and the remaining gases.
4. Restore pressure, open the airlock and switch back to the standard system. Test pause and accelerated time.

## Seeing the mod in action

The eastern compartment keeps losing air after you close the airlock.
Select **Rapid Patch**. On activation, the game saves the sensor reading from the tile beside the hole.
After the new module's first step the gas jet disappears and a patch marked SEALED covers the breach.
The gauge compares the initial and current pressure at that tile.
The panel reports recovery at 100.5 kPa. During the recording the simulated reading rises from about 11 to 101 kPa.

**Closed Loop** converts carbon dioxide into oxygen while preserving the total amount of gas without external supply.
It leaves any breach open. **Standard** restores normal slow replenishment after a manual repair.

## Checks

A closed system without sources conserves the amount of each gas.
Doors isolate both directions. Pressure drops near the breach before it drops in distant rooms.
The emergency mod restores pressure without recreating the map. A failed load leaves the previous mod running.
