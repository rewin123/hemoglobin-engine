# Cloud Quarry

You arrive at a mountain lake surrounded by flowering trees. Grass and soil
cover the ground. Turquoise crystals glint in the gray rock by the water.
Mine sea quartz and place a copper block on the shore to complete the short
challenge. The camera sits at eye level, with your glove and the pickaxe
or block in your hand visible as you walk.

## Controls

- Use **WASD** to move relative to the direction you face. Press **Space**
  to jump. Drag with the mouse or use the arrow keys to look around.
- A white outline marks the closest block within reach under the crosshair.
  Click with the pickaxe to break it and collect the material. With a building
  material selected, click to place a block against the targeted face.
  Right-click with the pickaxe to place copper without switching tools.
- Press **1–5**, scroll the mouse wheel, or select a slot on the toolbar.
  The first four slots hold the pickaxe, copper, slate, and turf. The fifth
  starts with quartz and also stores wood, sand, and other finds. Select
  that slot repeatedly to cycle through them.
- On touchscreens, move with the left stick, drag on the right to look around,
  tap to interact, and press **Jump** to jump.

## World layout

The terrain uses a deterministic 88 × 38 × 88 grid. The game generates the
blocks, trees, flowers, clouds, and texture atlas locally. WebGL 2 draws only
exposed block faces. Neighboring blocks shade the vertices, and haze softens
the distant scenery. The game composites the scene from a separate canvas
onto the main 2D canvas alongside the crosshair and inventory. WebGL 2 is
required.

To pick a face, a ray from the center of the screen traverses grid cells until
it hits a solid surface within 6.7 blocks. Building fills the previous cell
along the ray. Blocks cannot overlap the player or extend beyond the grid.
The bottom layer of rock is protected. The ray passes through water and
flowers. The player floats in water.

## Hemoglobin hierarchy

The wrist is an entity with a `Transform`. The fingers, sleeve, and handle
attach to it through `ChildOf`. The blade pieces and grip wrap attach to the
handle, so a swing travels through two levels of the hierarchy. The selected
block also attaches to the hand.

Each frame updates the wrist's local position and rotation.
`propagateTransforms` computes the `GlobalTransform` of each part, giving
the renderer its position and basis vectors. Terrain and collisions use a
separate integer grid.

## Recording and verification

The camera approaches the quartz. About two seconds in, the pickaxe breaks
the block, fragments scatter, and the quartz count increases by one. The
hand switches to copper. A copper block fills the gap, reducing the copper
count by one. By the sixth second, the lake and mountains are back in view.
The rest of the pan leaves room for charts.

To check the interaction manually, mine the quartz, lower the crosshair
slightly toward the exposed surface, select copper, and place a block.
Check jumping, collisions with the new block, and tool switching.
