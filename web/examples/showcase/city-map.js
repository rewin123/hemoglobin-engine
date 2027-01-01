// A fixed axonometric camera. Ground coordinates are metres along the two street axes.
export const pitch = 144,
    rise = 0.49
export const strike = { x: 72, y: -216 }
export const project = (x, y, z = 0) => [x - y, (x + y) * rise - z]
export function seed(initial) {
    let n = initial
    return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function surface(w, h, ratio = 1) {
    const canvas = document.createElement("canvas")
    canvas.width = Math.ceil(w * ratio)
    canvas.height = Math.ceil(h * ratio)
    const c = canvas.getContext("2d")
    c.scale(ratio, ratio)
    return c
}

export function mapArt() {
    const width = 2440,
        height = 1510,
        ox = width / 2,
        oy = 930
    function layer() {
        const c = surface(width, height, 1.35)
        c.translate(ox, oy)
        return c
    }
    const base = layer(),
        city = layer(),
        waterline = layer()
    const skyline = surface(560, 460, 1.55)
    const [hitX, hitY] = project(strike.x, strike.y)
    skyline.translate(280 - hitX, 350 - hitY)
    const rnd = seed(5822),
        choice = (list) => list[Math.floor(rnd() * list.length)]
    let c = base
    function ground() {
        c.save()
        c.transform(1, rise, -1, rise, 0, 0)
    }
    function rect(color, x, y, w, h) {
        c.fillStyle = color
        c.fillRect(x, y, w, h)
    }
    function poly(color, ...points) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y)
        c.closePath()
        c.fillStyle = color
        c.fill()
    }
    function line(color, w, ...points) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y)
        c.strokeStyle = color
        c.lineWidth = w
        c.stroke()
    }
    function dot(color, x, y, r) {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
    }
    function fade(y, h, a, b) {
        const g = c.createLinearGradient(0, y, 0, y + h)
        g.addColorStop(0, a)
        g.addColorStop(1, b)
        return g
    }
    function box(x, y, w, d, z, h, colors) {
        const a = project(x, y + d, z),
            b = project(x + w, y + d, z),
            f = project(x + w, y, z)
        const A = project(x, y + d, z + h),
            B = project(x + w, y + d, z + h),
            F = project(x + w, y, z + h)
        poly(colors[1], a, b, B, A)
        poly(colors[2], b, f, F, B)
        poly(colors[0], A, B, F, project(x, y, z + h))
    }
    const stone = ["#fff6df", "#e6d7c7", "#8e99a5"]
    const white = ["#fffef1", "#e6edf1", "#7799ac"]
    const slate = ["#7e9ca8", "#526e82", "#314662"]
    const red = ["#ffa076", "#ff513b", "#9d2d37"]
    const foliage = ["#e1f479", "#95cb4c", "#38846d"]
    const water = "#1eabc2"
    // Fill the full sea bed, including oblique corners under camera travel.
    ground()
    rect("#c9d5cb", -1700, -1700, 3400, 3400)
    rect(water, -1700, -117, 3400, 234)
    rect("#5fd4c8", -1700, -117, 3400, 14)
    rect("#4dc9c6", -1700, 97, 3400, 20)
    rect("#3ec1bf", -1700, -103, 3400, 12)
    for (let i = 0; i < 6700; i++) {
        rect(
            choice(["#84f2db69", "#e0ffff66", "#05799b45", "#0a71932d"]),
            rnd() * 2200 - 1100,
            rnd() * 225 - 111,
            2 + 19 * rnd(),
            0.45 + 1.1 * rnd(),
        )
    }
    for (const side of [-1, 1]) {
        rect("#ffe9b6", -1500, side * 118 - 3, 3000, 6)
        rect("#538c8d", -1500, side * 114 - 1, 3000, 2)
        rect("#7a7772", -1500, side * 123 - 1, 3000, 2)
    }
    for (let j = -10; j <= 10; j++) {
        const at = pitch * j
        if (j !== 0) {
            rect("#f5e7ce", -1600, at - 18, 3200, 36)
            rect("#6c8590", -1600, at - 13, 3200, 26)
            rect("#445569", -1600, at - 11, 3200, 22)
            for (let x = -1500; x < 1500; x += 12) rect("#f4e9b8", x, at - 0.46, 6, 0.92)
            for (const side of [-1, 1]) rect("#9bafba", -1600, at + side * 9, 3200, 0.6)
        }
        for (const side of [-1, 1]) {
            rect("#f5e7ce", at - 18, side * 154, 36, side * 1400)
            rect("#6c8590", at - 13, side * 150, 26, side * 1400)
            rect("#445569", at - 11, side * 144, 22, side * 1400)
            for (let y = 144; y < 1500; y += 12) rect("#f4e9b8", at - 0.46, side * y, 0.92, side * 6)
            for (const edge of [-1, 1]) rect("#9bafba", at + edge * 9, side * 144, 0.6, side * 1400)
        }
    }
    for (let j = -9; j <= 9; j++)
        for (let i = -9; i <= 9; i++) {
            if (!j) continue
            const x = i * pitch,
                y = j * pitch
            rect("#45556a", x - 11, y - 11, 22, 22)
            for (const side of [-1, 1])
                for (let k = -9; k < 10; k += 3) {
                    rect("#e4e6dd", x + side * 12, y + k, side * 4, 1.7)
                    if (Math.abs(j) > 1 || j * side > 0 || i % 4 === 0)
                        rect("#e4e6dd", x + k, y + side * 12, 1.7, side * 4)
                }
        }
    // Oblique bridge shadows. Boats are inserted between the sea bed and bridge decks.
    for (const i of [-4, 0, 4]) rect("#11435d69", pitch * i + 4, -116, 33, 232)
    for (let i = 0; i < 56; i++) {
        const x = (rnd() - 0.5) * 1900
        rect("#17527828", x, -112, 30, 24 + rnd() * 56)
    }
    c.restore()
    for (let i = -7; i <= 7; i++) {
        const x = i * pitch
        if (i % 4 === 0) continue
        for (const d of [-1, 1]) {
            const y = d * 112
            box(x - 36, y > 0 ? y - 13 : y, 9, 14, 0, 3, stone)
            box(x - 36, y > 0 ? y - 17 : y + 12, 41, 6, 0, 3, stone)
            for (let b = 0; b < 3; b++) {
                const a = x - 29 + b * 12,
                    v = y > 0 ? y - 28 : y + 19
                box(a, v, 5, 8, 0, 2, white)
                box(a + 1, v + 2, 3, 4, 2, 2, slate)
            }
        }
    }
    c = waterline
    for (const i of [-4, 0, 4]) {
        const x = i * pitch
        for (const v of [-82, 82]) box(x - 16, v - 5, 32, 10, 0, 9, stone)
        box(x - 15, -133, 30, 266, 0, 5, slate)
        ground()
        rect("#526475", x - 14, -137, 28, 274)
        for (const edge of [-1, 1]) rect("#f7f8e6", x + edge * 12, -137, 2, 274)
        for (let j = -135; j < 135; j += 12) rect("#ffe1a0", x - 0.45, j, 0.9, 7)
        c.restore()
    }
    c = city
    function tree(x, y, h = 12) {
        const [a, b] = project(x, y)
        poly("#1d605e39", [a - 3, b], [a + 10, b + 3], [a + 14, b], [a, b - 3])
        rect("#74695a", a - 0.65, b - h * 0.65, 1.3, h * 0.65)
        const r = h * 0.4,
            yy = b - h * 0.72
        dot("#277364", a, yy, r)
        dot(choice(["#70ae45", "#52ac72", "#8dc645", "#53ae60"]), a - r * 0.18, yy - r * 0.2, r * 0.86)
        dot(choice(["#b8db50", "#a5d868", "#ccdf59"]), a - r * 0.3, yy - r * 0.65, r * 0.54)
    }
    const glass = [
        ["#b7f7ff", "#42b8d3", "#166aa2", "#ace4e8", "#226eaf"],
        ["#d4fbff", "#81c6e0", "#276f9d", "#a2daf3", "#204977"],
        ["#bfffa8", "#42c3bc", "#087891", "#b7f3ec", "#136389"],
        ["#d5cdfc", "#7c96bb", "#40548c", "#d6c4f0", "#263565"],
    ]
    function block(x, y, w, d, h, style, baseZ = 0) {
        const palette = choice(glass),
            [bright, left, right, reflect, dark] = palette
        const pale = style === 0,
            step = style === 2
        const top = baseZ + h
        const a = project(x, y + d, top),
            b = project(x + w, y + d, top),
            f = project(x + w, y, top)
        const face = fade(a[1], h + 12, bright, left)
        const shade = fade(f[1], h + 12, right, dark)
        box(x, y, w, d, baseZ, h, [bright, face, shade])
        // Slashes of sky reflected in the curtain wall.
        for (let side = 0; side < 2; side++) {
            const length = side ? d : w
            c.save()
            c.transform(1, side ? -rise : rise, 0, 1, ...(side ? b : a))
            c.beginPath()
            c.rect(0, 0, length, h)
            c.clip()
            const floors = Math.max(1, Math.floor(h / (pale ? 8 : 6)))
            const fh = h / floors
            for (let i = 0; i < floors; i++) {
                const yy = i * fh
                rect(
                    pale ? (side ? "#9bb1be" : "#fff8e9") : side ? "#0c38566e" : "#14588065",
                    0,
                    yy,
                    length,
                    pale ? 3 : 1.2,
                )
                if (!pale) rect(side ? "#9adbea55" : "#f5fff957", 0, yy + 1.25, length, 0.55)
                for (let j = 1; j < length - 3; j += 6) {
                    if (rnd() < 0.34)
                        rect(
                            choice(["#12344a44", "#16406b75", "#ffedb74d", "#fffdf64d"]),
                            j,
                            yy + (pale ? 3 : 1.3),
                            4,
                            fh - (pale ? 3 : 2),
                        )
                }
            }
            for (let i = 0; i < length; i += pale ? 10 : 6) {
                rect(
                    pale ? (side ? "#7a94a9" : "#fffae8") : side ? "#15366073" : "#f6ffff4a",
                    i,
                    0,
                    pale ? 2.3 : 0.66,
                    h,
                )
            }
            if (!pale) {
                poly(side ? "#96f4ff29" : "#ffffff33", [0, h * 0.12], [length, 0], [length, h * 0.25], [0, h * 0.62])
                poly("#ffffff1c", [0, h * 0.68], [length, h * 0.32], [length, h * 0.39], [0, h * 0.76])
            }
            if (step) for (let i = 2; i < length; i += 13) rect(side ? "#92b3c6" : "#e0f9fb", i, 0, 2, h)
            rect("#10284740", 0, h - 8, length, 8)
            rect("#e6faff99", 0, 0, 1.5, h)
            c.restore()
        }
        const trim = pale ? stone : white
        box(x - 1, y - 1, w + 2, d + 2, top, 3, trim)
        box(x + 2, y + 2, w - 4, d - 4, top + 3, 0.4, pale ? ["#d6d4cc", left, right] : [reflect, left, right])
        if (step && h > 118) {
            box(x + 5, y + 5, w - 10, d - 10, top + 3, 13, [bright, left, right])
            box(x + 10, y + 10, w - 20, d - 20, top + 16, 5, white)
            const center = [x + w / 2, y + d / 2]
            line("#ecf8fc", 2, project(...center, top + 21), project(...center, top + 47))
            dot("#ff573b", ...project(...center, top + 47), 1.8)
        } else if (w > 40 && rnd() < 0.23) {
            const [xx, yy] = project(x + w / 2, y + d / 2, top + 4)
            c.save()
            c.translate(xx, yy)
            c.scale(1, 0.54)
            dot("#426886", 0, 0, 15)
            c.lineWidth = 2
            c.strokeStyle = "#fff7b3"
            c.stroke()
            c.fillStyle = "#fff"
            c.font = "bold 20px sans-serif"
            c.textAlign = "center"
            c.fillText("H", 0, 7)
            c.restore()
        } else {
            const off = rnd() * 3
            box(x + 5 + off, y + 4, Math.min(13, w * 0.3), d * 0.4, top + 3, 5, white)
            box(x + w * 0.61, y + d * 0.55, w * 0.23, d * 0.21, top + 3, 3, slate)
            for (let k = 0; k < 3; k++) box(x + w * 0.55, y + 5 + k * 3, w * 0.25, 1.8, top + 3, 1, slate)
        }
    }
    const plots = []
    function plot(x, y, z, paint, vulnerable = false) {
        plots.push({ depth: x + y + z, paint, vulnerable })
    }
    function shrub(x, y, h) {
        plot(x, y, 0, () => tree(x, y, h))
    }
    // Deterministic city blocks. Each building casts a separate ground shadow.
    for (let i = -8; i < 9; i++)
        for (let j = -7; j <= 7; j++) {
            if (j === 0 || j === -1) continue
            const x = i * pitch + 20,
                y = j * pitch + 20
            const [sx, sy] = project(x + 52, y + 52)
            if (Math.abs(sx) > width / 2 + 100 || sy < -oy - 100 || sy > height - oy + 350) continue
            const district = Math.exp(-((x - 20) ** 2 / 108000 + (y + 240) ** 2 / 52000))
            const tower = x > -210 && x < 207 && j === -2
            const park = !tower && (rnd() < 0.17 || (i === -1 && j === 1))
            c = base
            ground()
            rect(park ? "#97c459" : "#d8d7c4", x, y, 104, 104)
            if (park) {
                rect("#e7dfab", x + 48, y, 7, 104)
                rect("#e7dfab", x, y + 48, 104, 7)
                rect("#5ca88c", x + 8, y + 8, 28, 35)
                rect("#f6f4ca", x + 10, y + 10, 24, 31)
                rect("#3da083", x + 11, y + 11, 22, 29)
                rect("#f6f4ca", x + 10, y + 24, 24, 1)
                rect("#57c4c9", x + 60, y + 62, 37, 28)
                for (let k = 0; k < 31; k++) {
                    const xx = rnd() * 100,
                        yy = rnd() * 100
                    if ((xx < 40 && yy < 45) || (xx > 55 && yy > 57)) continue
                    shrub(x + xx, y + yy, 12 + rnd() * 12)
                }
            } else {
                const plotsHere = tower
                    ? [
                          [2, 4, 52, 57],
                          [61, 8, 37, 69],
                          [4, 67, 42, 30],
                      ]
                    : rnd() < 0.32
                      ? [
                            [3, 3, 57, 88],
                            [65, 7, 34, 36],
                            [66, 54, 32, 41],
                        ]
                      : [
                            [4, 6, 42, 40],
                            [55, 5, 43, 42],
                            [6, 56, 42, 38],
                            [56, 55, 39, 38],
                        ]
                let number = 0
                for (const [u, v, w, d] of plotsHere) {
                    const h =
                        tower && number === 0
                            ? i === 0
                                ? 217
                                : 152
                            : Math.min(
                                  j > 0 ? 92 : 182,
                                  14 + rnd() ** 1.65 * (j > 0 ? 64 : 85) + (18 + 86 * rnd()) * district,
                              )
                    const style = tower && number === 0 ? 2 : rnd() < 0.47 ? 0 : 1
                    const bx = x + u,
                        by = y + v
                    rect("#2d475741", bx + h * 0.19, by - h * 0.1, w + h * 0.14, d + h * 0.08)
                    const vulnerable = Math.hypot(bx+w/2-strike.x, by+d/2-strike.y) < 110
                    plot(bx + w, by + d, 0, () => block(bx, by, w, d, h, style), vulnerable)
                    number++
                }
                for (let k = 0; k < 5; k++) {
                    shrub(x + 3 + k * 23, y + 102, 10 + 7 * rnd())
                    shrub(x + 103, y + 3 + k * 21, 11 + 5 * rnd())
                }
            }
            c.restore()
        }
    for (const side of [-1, 1])
        for (let k = -73; k < 74; k++) {
            const x = k * 17
            if (Math.abs(x - Math.round(x / 576) * 576) < 23) continue
            shrub(x, side * 122, 11 + rnd() * 7)
        }
    // Pylons, deck lamps and the suspension catenaries are in front of traffic.
    function bridge(i) {
        const x = i * pitch,
            big = i === 0
        for (const edge of [-14, 14]) {
            let previous
            const span = 74
            for (let j = -128; j <= 128; j += 2) {
                const a = Math.abs(j)
                const z = big ? (a < span ? 17 + 70 * (a / span) ** 2 : 87 - (a - span) * 1.4) : 6
                const p = project(x + edge, j, z)
                if (big && j % 6 === 0) line("#a93c38", 1.05, p, project(x + edge, j, 3))
                if (previous) line(edge < 0 ? "#c83934" : "#ff5138", big ? 3.2 : 2, previous, p)
                previous = p
            }
            line("#f15b3c", 2.5, project(x + edge, -132, 4), project(x + edge, 132, 4))
            for (const j of [-span, span]) {
                if (big) {
                    box(x + edge - 3, j - 3, 6, 6, 1, 94, red)
                    box(x + edge - 3.5, j - 3.5, 7, 7, 83, 2, stone)
                    dot("#fffada", ...project(x + edge, j, 95), 1.6)
                }
            }
        }
        if (big) for (const j of [-74, 74]) for (const z of [43, 64, 82]) box(x - 14, j - 2, 28, 4, z, 4, red)
    }
    for (const i of [-4, 0, 4]) plot(i * pitch, 94, 4, () => bridge(i))
    c = city
    plots.sort((a, b) => a.depth - b.depth)
    for (const p of plots) {
        c = p.vulnerable ? skyline : city
        p.paint()
    }
    return {
        paint(ctx, name, destroyed = false) {
            ctx.drawImage({ base, waterline, city }[name].canvas, -ox, -oy, width, height)
            if (name === "city" && !destroyed) ctx.drawImage(skyline.canvas, hitX-280, hitY-350, 560, 460)
        },
        dispose() {
            for (const ctx of [base, waterline, city, skyline]) ctx.canvas.width = 1
        },
    }
}
