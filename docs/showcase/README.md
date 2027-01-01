# Hemoglobin in one minute

[Browser demo](https://hemoglobin-engine.aloftlens128.chatgpt.site/)

The video compares four implementations of the same movement update for 100,000 birds in one browser.
It then compares native builds and shows three games. A static HTTP server is enough to repeat the browser experiments.
The build test requires native Blood and Rust toolchains.

| Time (s) | Scene and action | What to look for |
|---|---|---|
| 0–4.5 | 100,000 birds in the first frame, four topics | Performance, build time and cache, in-browser compilation, mod loading |
| 4.5–6.5 | [100,000 birds](birds.md) at normal speed | How quickly the swallows move relative to the shore |
| 6.5–11 | CDN import, @derive(System), close-up of the edit from 1.0 to 20.0 | The browser compiles a new WASM system and keeps the world |
| 11–14.25 | Full-screen flock | Horizontal speed increases twentyfold with the camera unchanged |
| 14.25–20.5 | [Step times](../../benchmarks/showcase/README.md) for Blood, JS, bitECS and Bevy ECS | Time the 1× update without rendering, then compare coordinates and pixels |
| 20.5–26.5 | First-person mining and copper placement in [Cloud Quarry](voxel.md) | Hand and tool [hierarchy](hierarchy.md) |
| 26.5–33 | Clean build, rebuild and cache size | Identical movement task without rendering, default dev profiles and a separate Rust control with debug info off |
| 33–41 | [Metro Tide](city.md), close-up of cars, zoom out, meteor strike | How a city of 10,000 agents responds |
| 41–56 | [Low Orbit](colony.md), hull breach, airlock and Rapid Patch | Real HTTP status and WASM size from the mod load. Pressure rises from 11 to 101 kPa |
| 56–60 | Return to the flock and show the demo URL | Try the experiment in a browser |

## Development sequence

1. Use the hand and pickaxe to define parent relationships, update order and removal behavior.
   Test cycles, reparenting and composition of scale and rotation.
2. Supply column schemas for the flock and traffic. Generate a typed loop over rows.
   Pass the row count, addresses and scalars once per call. Preserve world data between ticks.
3. For mods, swap code only after checking the interface and successfully instantiating the module.
   Keep the previous simulation running on a source error.
4. Serve the HTML and executable modules from different HTTP origins. Check CORS and module-relative WASM URLs.
   Verify that editing the source makes no request to a build server.
5. Record the running games separately from the measurements. Exclude installed compilers, dependency sources
   and final executables from the cache comparison. Distinguish browser compilation of a system from a native project build.

The demos use the experimental numeric Blood profile. The Bevy comparison uses only `bevy_ecs`.
The chart makes no claims about renderers, world sizes or Bevy's web deployment capabilities.

## Editing and playback

The 60-second video runs at 1280 × 720 and 24 frames per second. Each game receives a frame timestamp through `render(t)`.
Scripted actions invoke game logic at specified times. Recording adds captions and a cursor.
Two game scenes include jokes about the meteor and opening a window on the station.
The tables use separate benchmark runs. The video frame rate is an editing choice.

In Murmuration, open **Edit Blood**, select **20× flight** or **SIMD example** and click **Compile & run**.
**Benchmark** creates separate flocks and always runs the original equations.
In Cloud Quarry, drag to look around and use 1–5 to select tools. WebGL 2 is required.
In Metro Tide, zoom in on a street and press **Meteor**.
In Low Orbit, select **Breach**, **Seal airlock**, **Mods**, **Rapid Patch** and **Open airlock** in order.

## Recording the video again

After building the web package, install Playwright and Chromium.
With `DEMO_HOST` set, the recording server uses curl to fetch Rapid Patch over HTTPS from that host when you select the mod.
The overlay shows the HTTP status and size of the compiled WASM.
Without `DEMO_HOST`, recording uses local HTTP and omits the URL from the final shot.

Run the commands below from the repository root. Omit `CHROMIUM` if using Playwright's browser.
The `--preview` flag skips intermediate steps and is only useful for checking composition.
A full recording creates a `frames-…` directory with 1,440 frames. Set `FRAMES` to that directory before running FFmpeg.
Captions use saved [browser and native benchmark results](../../benchmarks/showcase/README.md).

```sh
DEMO_HOST=hemoglobin-engine.aloftlens128.chatgpt.site CHROMIUM=/usr/bin/chromium node web/tools/reel/render.cjs
ffmpeg -framerate 24 -i "$FRAMES/%04d.jpg" -frames:v 1440 -c:v libx264 \
  -preset fast -crf 17 -maxrate 13M -bufsize 23M -profile:v high -level:v 4.0 \
  -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -vf "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv" \
  -movflags +faststart Hemoglobin-60s.mp4
```
