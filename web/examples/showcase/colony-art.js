// The static cutaway and the navigation grid share the same construction pass.
const cols = 42,
    rows = 22,
    tile = 24
const left = 136,
    top = 91
const cell = (x, y) => Math.floor(y) * cols + Math.floor(x)
const index = (x, y) => y * cols + x

function randomSource(seed) {
    return () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 4294967296
    }
}

function paint(c) {
    function rect(x, y, w, h, color, r = 0) {
        c.fillStyle = color
        if (!r) {
            c.fillRect(x, y, w, h)
            return
        }
        c.beginPath()
        c.roundRect(x, y, w, h, r)
        c.fill()
    }
    function oval(x, y, r, h, color, angle = 0) {
        c.beginPath()
        c.ellipse(x, y, r, h, angle, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
    }
    function line(color, width, ...points) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y)
        c.lineWidth = width
        c.strokeStyle = color
        c.stroke()
    }
    function poly(color, ...points) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y)
        c.closePath()
        c.fillStyle = color
        c.fill()
    }
    function glow(x, y, r, color, alpha = 1) {
        const g = c.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, color)
        g.addColorStop(1, color.slice(0, 7) + "00")
        c.save()
        c.globalAlpha *= alpha
        rect(x - r, y - r, r * 2, r * 2, g)
        c.restore()
    }
    function rim(x, y, r, color, width = 1, from = 0, to = Math.PI * 2) {
        c.beginPath()
        c.arc(x, y, r, from, to)
        c.strokeStyle = color
        c.lineWidth = width
        c.stroke()
    }
    function part(x, y, w, h, fill, r = 2) {
        rect(x + 1, y + 2, w + 1, h + 2, "#050b17a8", r + 1)
        rect(x - 1, y - 1, w + 2, h + 2, "#0a111e", r + 1)
        rect(x, y, w, h, fill, r)
        rect(x + 1, y, w - 2, 2, "#fffde945", r)
        rect(x + 1, y + h - 3, w - 2, 3, "#00061953", 1)
        rect(x + w - 2, y + 2, 2, h - 4, "#00041645")
    }
    return { rect, oval, line, poly, glow, rim, part }
}

function space(c, rand) {
    const { rect, oval, line, glow, rim } = paint(c)
    const deep = c.createLinearGradient(0, 0, 1180, 760)
    deep.addColorStop(0, "#203159")
    deep.addColorStop(0.42, "#0e152c")
    deep.addColorStop(1, "#080d23")
    rect(0, 0, 1280, 720, deep)
    // The sweep of the nebula runs behind the station.
    for (let i = 0; i < 340; i++) {
        const x = rand() * 1480 - 100
        const y = x * 0.32 + rand() * 270 - 98 + 65 * Math.cos(x * 0.012)
        glow(x, y, rand() * 86 + 20, i % 2 ? "#3f50cd" : "#8b46ab", rand() * 0.16)
    }
    for (let i = 0; i < 3200; i++) {
        const x = rand() * 1280,
            y = rand() * 720
        if (x > 145 && x < 1130 && y > 89 && y < 634) continue
        const d = rand() ** 5
        c.globalAlpha = 0.32 + rand() * 0.66
        rect(x, y, d * 1.3 + 0.45, d * 1.3 + 0.45, ["#ceddfb", "#eed9a9", "#89c7fb"][i % 3])
        if (d > 0.9) {
            glow(x, y, 9, "#8fc8ff", 0.55)
            line("#d0ffff", 0.65, [x + 1, y - 3], [x + 1, y + 4])
            line("#d0ffff", 0.65, [x - 3, y + 1], [x + 5, y + 1])
        }
    }
    c.globalAlpha = 1
    // A cold sea planet, with broken cloud bands on the day side.
    const x = 42,
        y = 1004,
        r = 661
    for (let i = 16; i > 0; i--) {
        c.globalAlpha = 0.025 + (16 - i) * 0.009
        rim(x, y, r, "#4acaff", i * 5)
    }
    c.globalAlpha = 1
    const planet = c.createRadialGradient(x, y, 180, x, y, r)
    planet.addColorStop(0, "#0c1026")
    planet.addColorStop(0.74, "#173462")
    planet.addColorStop(0.93, "#1c80a2")
    planet.addColorStop(0.99, "#40cbda")
    planet.addColorStop(1, "#b6f5ff")
    c.save()
    oval(x, y, r, r, planet)
    c.clip()
    for (let i = 0; i < 580; i++) {
        const a = rand() * 1.72 - 0.16,
            d = r - rand() * 312
        const px = x + d * Math.sin(a),
            py = y - d * Math.cos(a)
        c.globalAlpha = rand() * 0.25
        oval(px, py, rand() * 44 + 8, rand() * 4 + 1, i % 2 ? "#94efe2" : "#30458b", a + 0.24)
        for (let j = 0; j < 8; j++)
            oval(px + rand() * 79 - 40, py + rand() * 32 - 16, rand() * 18, rand() * 3, "#c6f1f4", a + 0.2)
    }
    c.restore()
    rim(x, y, r, "#e0ffff", 2)
}

function framework(c) {
    const { part, rect, line, glow, oval } = paint(c)
    // Trusses and photovoltaic wings sit below the habitable deck.
    for (const side of [-1, 1]) {
        c.save()
        if (side < 0) {
            c.translate(1008, 0)
            c.scale(-1, 1)
        }
        for (const y of [85, 358]) {
            part(-97, y + 38, 119, 25, "#485878")
            for (let i = 0; i < 5; i++)
                line("#a7c2cd", 2, [-94 + i * 18, y + 42], [-85 + i * 18, y + 55], [-76 + i * 18, y + 42])
            for (const row of [-1, 1]) {
                const yy = y + (row < 0 ? -15 : 59)
                part(-104, yy, 82, 56, "#263d66")
                for (let i = 0; i < 6; i++)
                    for (let j = 0; j < 4; j++) {
                        rect(-100 + i * 12.6, yy + 3 + j * 12.4, 11.8, 11.4, j % 2 ? "#4a598c" : "#465186")
                        rect(-100 + i * 12.6, yy + 3 + j * 12.4, 11.8, 1, "#acb6da9e")
                        rect(-95 + i * 12.6, yy + 4 + j * 12.4, 0.8, 10, "#829cd1")
                    }
            }
            part(-112, y + 33, 105, 16, "#7488a9")
            part(-73, y + 30, 23, 22, "#c5c8d1")
            rect(-68, y + 34, 12, 11, "#313e54")
            for (let j = 0; j < 3; j++) rect(-66, y + 35 + j * 3, 8, 1, "#9dcbdd")
        }
        for (const up of [0, 1]) {
            c.save()
            if (up) {
                c.translate(0, 528)
                c.scale(1, -1)
            }
            for (const x of [19, 194, 387]) {
                part(x, -25, 93, 30, "#425069")
                part(x + 5, -34, 64, 21, "#728798")
                for (let j = 0; j < 5; j++) part(x + 8 + j * 12, -31, 9, 15, "#475367")
                for (let j = 0; j < 2; j++) {
                    part(x + 73 + j * 9, -21, 5, 16, "#bf744e")
                    rect(x + 73 + j * 9, -18, 5, 4, "#e5d7ad")
                }
            }
            c.restore()
        }
        c.restore()
    }
    part(-9, -9, 1026, 546, "#344055", 15)
    part(-4, -4, 1016, 536, "#1c2539", 9)
    for (const side of [0, 1008])
        for (const y of [35, 177, 330, 450]) {
            part(side - 12, y, 24, 43, "#728596")
            for (let j = 0; j < 4; j++) rect(side - 7, y + 6 + j * 7, 13, 4, "#19253b")
            oval(side, y + 37, 2, 2, "#fb9d54")
            glow(side, y + 37, 12, "#eb5d25", 0.55)
        }
}

const roomColors = ["#425561", "#516879", "#374e6c", "#4a4150", "#71564e", "#634945", "#4c5260", "#4c5058"]
const lightColors = ["#71ff96", "#62fffb", "#5492ff", "#ff5e34", "#ffbc5a", "#ffb65b", "#ffc339", "#71b8ff"]
const dividers = [0, 10, 20, 31, 41]
const entrances = [5, 15, 25, 36]

function roomOf(x, y) {
    if (y >= 9 && y <= 12) return -1
    return (y >= 13 ? 4 : 0) + (x < 10 ? 0 : x < 20 ? 1 : x < 31 ? 2 : 3)
}

function floor(c, blocked, rand) {
    const { rect, part, line, glow } = paint(c)
    rect(0, 0, 1008, 528, "#151e30")
    for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
            const room = roomOf(x, y)
            const wall =
                y === 0 ||
                y === 21 ||
                x === 0 ||
                x === 41 ||
                ((y === 8 || y === 13) && !entrances.includes(x)) ||
                (room !== -1 && dividers.includes(x))
            if (wall) {
                blocked[index(x, y)] = 1
                continue
            }
            const X = x * tile,
                Y = y * tile
            const wood = room === 4 || room === 5
            const hall = room === -1
            rect(X, Y, 24, 24, hall ? "#47586b" : roomColors[room])
            rect(X, Y, 24, 1, "#ebf5ff2b")
            rect(X, Y, 1, 24, "#ecfcff11")
            rect(X + 23, Y, 1, 24, "#0c193351")
            rect(X, Y + 23, 24, 1, "#0c19336e")
            if (wood)
                for (let i = 0; i < 3; i++) {
                    rect(X, Y + i * 8, 24, 1, "#301e224f")
                    rect(X + 1, Y + i * 8 + 1, 22, 7, i % 2 ? "#ffca920e" : "#35171f11")
                    line("#3d1e233d", 0.75, [X + rand() * 12, Y + i * 8 + 5], [X + 16 + rand() * 8, Y + i * 8 + 4])
                }
            if (!wood)
                for (const [a, b] of [
                    [2, 2],
                    [20, 20],
                ])
                    rect(X + a, Y + b, 1.5, 1.5, "#172038ac")
            rect(X, Y, 24, 24, rand() < 0.45 ? "#00081910" : "#eefeff07")
            if (hall && (y === 9 || y === 12)) {
                rect(X, Y + (y === 9 ? 12 : 9), 24, 3, "#29394d")
                rect(X, Y + (y === 9 ? 13 : 10), 18, 1.7, "#9bc7c9")
            }
            if (hall && x % 6 === 2 && y === 10) {
                for (let n = 0; n < 2; n++)
                    line("#baccca80", 3, [X + n * 10, Y + 16], [X + 7 + n * 10, Y + 24], [X + n * 10, Y + 32])
            }
            if (!hall && y % 4 === 0 && x % 5 === 4) {
                part(X + 4, Y + 3, 16, 15, "#424e5f")
                for (let i = 0; i < 4; i++) rect(X + 6, Y + 6 + i * 2.5, 12, 1.5, "#172537")
            }
        }
    for (let i = 0; i < 8; i++) {
        const x = entrances[i % 4] * 24 + 12,
            y = i < 4 ? 106 : 424
        glow(x, y, 158, lightColors[i], 0.23)
    }
    for (let x = 2; x <= 39; x += 7) {
        glow(x * 24, 262, 97, "#89d4ff", 0.22)
        for (const y of [216, 297]) {
            rect(x * 24 - 15, y, 30, 14, "#233044", 3)
            rect(x * 24 - 13, y + 1, 26, 12, "#40536a", 2)
            for (let j = 0; j < 6; j++) rect(x * 24 - 10 + j * 3.5, y + 3, 2, 7, "#182639")
        }
    }
}

function walls(c, blocked) {
    const { part, rect, line, glow, oval } = paint(c)
    // Room shadows lie behind the panels. The same geometry stops crew movement.
    for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
            if (!blocked[index(x, y)]) continue
            const X = x * tile,
                Y = y * tile
            rect(X - 2, Y - 2, 28, 35, "#05091861", 3)
            rect(X - 6, Y - 3, 36, 38, "#00051022", 5)
        }
    for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
            if (!blocked[index(x, y)]) continue
            const X = x * tile,
                Y = y * tile
            const outside = x === 0 || y === 0 || y === 21 || x === 41
            const fromTop = y === 8 || y === 13 || y === 0 || y === 21
            const junction = fromTop && dividers.includes(x)
            const pane = outside && !junction && (fromTop ? x % 5 === 2 || x % 5 === 3 : y % 6 === 2 || y % 6 === 3)
            part(X + 0.4, Y - 0.6, 23.2, 23.5, outside ? "#7c8ea1" : "#596978", 1)
            if (junction) {
                rect(X + 3, Y + 3, 18, 14, "#3b4a5e", 1)
                rect(X + 5, Y + 4, 14, 12, "#8c9caa", 1)
                for (const a of [7, 15]) for (const b of [6, 12]) oval(X + a, Y + b, 1, 1, "#29364c")
            } else {
                c.save()
                c.translate(X + 12, Y + 10)
                if (!fromTop) c.rotate(Math.PI / 2)
                if (pane) {
                    rect(-12, -6, 24, 12, "#182538", 1)
                    rect(-10, -5, 20, 9, "#27638d", 2)
                    rect(-10, -5, 20, 3, "#aacccc", 1)
                    rect(-9, 2, 18, 1, "#84f5ff")
                    line("#bbffff60", 3, [-5, 3], [3, -4])
                    line("#b3fcff50", 1, [1, 3], [9, -4])
                } else {
                    rect(-12, -6, 24, 1, "#182c429d")
                    rect(-12, 5, 24, 1, "#182236cd")
                    rect(-9, -4, 18, 8, outside ? "#718191" : "#4b586d", 1)
                    rect(-8, -4, 16, 1, "#bac4c673")
                    if ((x + y) % 3 === 0) {
                        for (let k = 0; k < 5; k++) rect(-7 + k * 3, -2, 1.4, 5, "#202d42")
                    } else {
                        for (const k of [-8, 6]) {
                            rect(k, -2, 2, 3, "#253145cd")
                            rect(k, -2, 2, 1, "#d9dee9aa")
                        }
                    }
                }
                c.restore()
            }
        }
    for (let room = 0; room < 8; room++) {
        const y = room < 4 ? 20 : 504
        const x = entrances[room % 4] * 24 + 12
        for (const dx of [-57, 57]) {
            part(x + dx - 12, y - 3, 24, 7, "#304454", 1)
            rect(x + dx - 8, y - 2, 16, 3, "#ecfff9", 1)
            glow(x + dx, y, 38, lightColors[room], 0.64)
        }
    }
    for (const x of [3, 8, 12, 18, 22, 28, 33, 38]) {
        for (const y of [210, 315]) {
            part(x * 24 - 1, y, 22, 6, "#3a475d", 1)
            rect(x * 24 + 1, y, 18, 3, "#bdf4fb", 1)
            glow(x * 24 + 10, y, 36, "#5699ee", 0.5)
        }
    }
}

// All equipment footprints are measured in whole tiles. Their art can
// overlap the next tile slightly for shadows, monitor stands and pipes.
function furnish(c, blocked, rand) {
    const { rect, part, poly, oval, rim, line, glow } = paint(c)
    function place(x, y, w, h, draw) {
        for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) blocked[index(i, j)] = 1
        c.save()
        c.translate(x * tile, y * tile)
        draw(w * tile, h * tile)
        c.restore()
    }
    function panel(x, y, w, h, color = "#73f5ef") {
        part(x, y, w, h, "#425066", 3)
        rect(x + 2, y + 2, w - 4, h - 6, "#102231", 1.5)
        rect(x + 4, y + 3, w - 9, 1.6, color)
        for (let j = 0; j < 3; j++) rect(x + 5, y + 6 + 2.3 * j, (w - 10) * (0.2 + rand() * 0.76), 1, color)
        rect(x + w - 7, y + 6, 2, h - 12, "#445f77")
        glow(x + w / 2, y + h / 2, w * 0.8, color, 0.22)
    }
    function stripe(x, y, w) {
        rect(x, y, w, 6, "#2e3038")
        for (let i = 1; i < w - 6; i += 8)
            poly("#eab64b", [x + i, y], [x + i + 4, y], [x + i + 7, y + 6], [x + i + 3, y + 6])
    }
    function crate(x, y, w, h, fill, tag = "#eab344") {
        part(x, y, w, h, fill)
        rect(x + 3, y + 3, w - 6, h - 8, "#151e2a64")
        for (const dx of [3, w - 6]) rect(x + dx, y + 2, 3, h - 6, fill)
        for (const dy of [4, h - 9]) rect(x + 2, y + dy, w - 4, 2, "#ddedf64d")
        rect(x + w / 2 - 3, y + 1, 6, 5, "#0d1a2c")
        rect(x + w / 2 - 2, y + 2, 4, 2, tag)
        rect(x + 7, y + h - 12, 6, 4, "#ebe4c3")
        rect(x + 8, y + h - 11, 4, 1, "#57474b")
    }
    function chair(x, y, color) {
        oval(x + 1, y + 2, 10, 10, "#050c1991")
        part(x - 8, y - 8, 16, 14, "#303e4d")
        rect(x - 6, y - 7, 12, 10, color, 3)
        rect(x - 8, y, 16, 6, "#152235", 2)
        rect(x - 7, y + 1, 14, 3, color, 1)
    }
    function plant(x, y, r, fruit = false) {
        oval(x + 1, y + 3, r, r * 0.78, "#0b1b22ac")
        for (let k = 0; k < 8; k++) {
            const a = k * 0.785 + rand() * 0.48
            const px = x + Math.cos(a) * r * 0.52,
                py = y + Math.sin(a) * r * 0.49
            oval(px, py, r * 0.64, r * 0.29, "#192d26", a)
            oval(px, py - r * 0.09, r * 0.57, r * 0.23, ["#4c933f", "#6eb94b", "#56af59", "#9ddb5d"][k % 4], a)
            oval(px, py - r * 0.15, r * 0.4, r * 0.055, "#ecfc9b91", a)
        }
        oval(x, y - 1, r * 0.35, r * 0.34, "#91cb41")
        if (fruit) {
            oval(x, y + 2, 3.6, 3.3, "#c74827")
            oval(x + 2, y - 2, 3, 3, "#ff8842")
            oval(x - 2, y, 1, 1, "#ffe384")
        }
    }
    function tank(x, y, color) {
        part(x, y, 17, 34, "#323e52", 6)
        rect(x + 1, y + 4, 15, 23, color, 4)
        rect(x + 3, y + 6, 3, 19, "#edfcf567")
        for (const d of [6, 23]) rect(x, y + d, 17, 3, "#263a48")
        rect(x + 5, y - 3, 7, 5, "#5e7784", 1)
        oval(x + 9, y - 2, 2, 1.5, "#95f4f1")
    }

    // Hydroponics. Four troughs, irrigation valves and seed storage.
    for (const x of [1, 7])
        for (const y of [1, 4]) {
            place(x, y, 3, 2, (w, h) => {
                part(3, 3, w - 6, h - 5, "#48646c", 3)
                rect(6, 5, w - 12, h - 11, "#2b382d", 2)
                for (let j = 0; j < 2; j++) {
                    rect(6, 16 + j * 17, 58, 3, "#467483")
                    for (let i = 0; i < 4; i++)
                        plant(13 + i * 15 + rand() * 2, 14 + j * 18, 8 + rand() * 2, (j + i + x + y) % 3 === 0)
                }
                rect(0, 8, 4, h - 16, "#9ca5a6")
                rect(0, 9, 4, 7, "#8be5cc")
                glow(w / 2, h / 2, w * 0.84, "#6dd941", 0.16)
            })
        }
    place(1, 6, 2, 1, () => {
        crate(3, 3, 21, 18, "#98734f")
        crate(26, 3, 19, 18, "#99754b")
    })
    place(8, 6, 2, 1, () => {
        panel(3, 2, 40, 19, "#adf98e")
    })
    place(4, 1, 3, 1, () => {
        part(3, 2, 65, 16, "#627e8c")
        for (let i = 0; i < 5; i++) {
            oval(12 + 12 * i, 9, 5, 5, "#273740")
            oval(12 + 12 * i, 8.6, 3.5, 3.5, "#86ccd0")
        }
    })

    function bed(x, y, toward, medical, color) {
        place(x, y, 3, 2, () => {
            if (toward < 0) {
                c.translate(72, 0)
                c.scale(-1, 1)
            }
            if (medical) {
                line("#243845", 3, [9, 8], [36, 8], [36, 19])
                panel(6, 1, 25, 16)
                part(32, 2, 14, 12, "#acbfc1")
                rect(34, 6, 10, 3, "#f25758")
                rect(38, 3, 3, 9, "#f25758")
            } else {
                part(4, 0, 20, 16, "#a57853")
                oval(13, 6, 6, 6, "#593b3e")
                oval(13, 5, 5, 5, "#ffcf79")
                glow(12, 5, 25, "#ffbe64", 0.5)
            }
            part(3, 16, 64, 28, medical ? "#9cbbcb" : "#825a43", 3)
            rect(6, 17, 57, 23, "#e4ddce", 4)
            rect(7, 19, 14, 19, "#b2b6ad", 3)
            rect(8, 18, 13, 17, "#ffefcf", 3)
            rect(23, 17, 39, 23, color, 2)
            rect(26, 18, 31, 2, "#f6ffff5e")
            rect(24, 35, 36, 4, "#16193340")
            rect(28, 17, 4, 22, "#fff9cf60")
            if (medical) {
                rect(40, 26, 13, 4, "#e3ffff")
                rect(44.5, 21, 4, 14, "#e3ffff")
                rect(10, 42, 45, 2, "#75eff5")
            }
        })
    }
    // Medbay. Beds face the nurse's aisle.
    for (const y of [2, 5]) {
        bed(11, y, 1, true, "#359eae")
        bed(17, y, -1, true, "#4498b5")
    }
    place(11, 1, 9, 1, () => {
        for (let i = 0; i < 9; i++) {
            part(i * 24 + 1, 1, 22, 17, "#8bafb6")
            rect(i * 24 + 4, 4, 16, 7, "#455e72")
            for (let j = 0; j < 3; j++) rect(i * 24 + 6 + j * 4, 5, 3, 5, ["#f3c2b7", "#b7f8e1", "#f4e09a"][j])
        }
    })
    // Command. A projector table and banks of individually lit consoles.
    function consoleBank(x, y, w, color) {
        place(x, y, w, 1, (n) => {
            part(2, 2, n - 4, 21, "#495e70")
            for (let k = 0; k < w; k++) {
                panel(k * 24 + 2, 0, 22, 17, color)
                rect(k * 24 + 7, 17, 11, 4, "#9daaba")
                for (let i = 0; i < 3; i++) rect(k * 24 + 8 + i * 3, 17, 1, 3, "#637589")
            }
        })
    }
    consoleBank(21, 1, 10, "#8fe5ff")
    for (const x of [21, 29]) {
        consoleBank(x, 5, 2, "#78edff")
        place(x, 6, 2, 1, () => chair(24, 9, "#6688a1"))
    }
    place(24, 3, 4, 2, () => {
        oval(49, 27, 50, 27, "#10162d")
        oval(48, 23, 49, 25, "#8ea6be")
        oval(48, 23, 47, 22, "#334668")
        oval(48, 22, 42, 20, "#142b44")
        for (let i = 0; i < 8; i++) rect(19 + i * 8, 43, 6, 2, i % 2 ? "#65e0ff" : "#26455e")
        for (const k of [10, 18, 27, 36]) {
            c.beginPath()
            c.ellipse(48, 22, k, k * 0.47, 0, 0, Math.PI * 2)
            c.strokeStyle = "#55d7ffab"
            c.lineWidth = 1
            c.stroke()
        }
        glow(48, 14, 72, "#228fff", 0.45)
    })
    // Reactor. A protected core with independent cooling loops and breathing tanks.
    const rx = 36.5 * 24,
        ry = 4 * 24
    for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
            const pipe = [
                [rx + side * 32, ry - 12 + j * 11],
                [rx + side * (71 + j * 7), ry - 12 + j * 11],
                [rx + side * (71 + j * 7), 36],
            ]
            line("#191c28", 8, ...pipe)
            line(j % 2 ? "#e08a49" : "#778598", 5, ...pipe)
            line("#fffde057", 1, ...pipe)
        }
    }
    for (const x of [32, 39]) {
        place(x, 1, 2, 2, () => {
            tank(6, 7, "#c06339")
            tank(26, 7, "#7a879b")
        })
        place(x, 5, 2, 2, () => {
            tank(6, 7, "#bd7244")
            tank(26, 7, "#698095")
        })
    }
    place(34, 2, 5, 4, () => {
        stripe(11, 1, 98)
        stripe(11, 91, 98)
        oval(60, 52, 48, 48, "#090e19")
        oval(60, 48, 47, 47, "#596278")
        for (let k = 0; k < 12; k++) {
            const a = (k * Math.PI) / 6
            rim(60, 48, 42, k % 2 ? "#b1997e" : "#79879a", 8, a, a + 0.43)
            rim(60, 48, 42, "#d8e3dd", 1, a, a + 0.43)
            oval(60 + 42 * Math.cos(a), 48 + 42 * Math.sin(a), 2, 2, "#242b3a")
        }
        oval(60, 48, 37, 37, "#191928")
        rim(60, 48, 34, "#f69844", 3)
        oval(60, 48, 30, 30, "#762b28")
        rim(60, 48, 26, "#f66b31", 4)
        rim(60, 48, 21, "#ffe18b", 1)
        glow(60, 48, 77, "#ff6935", 0.58)
    })

    // Living quarters. Soft lights, timber floorboards and a woven runner.
    rect(99, 373, 65, 108, "#3f3030", 4)
    rect(101, 374, 61, 105, "#a55140", 3)
    for (const x of [104, 157]) {
        rect(x, 376, 2, 100, "#e2a76e")
        for (let i = 0; i < 10; i++) rect(x - 1, 379 + i * 10, 4, 4, "#61323c")
    }
    for (const y of [390, 426, 460]) {
        poly("#d28b54", [131, y - 11], [144, y], [131, y + 11], [118, y])
        poly("#814338", [131, y - 7], [140, y], [131, y + 7], [122, y])
    }
    for (const y of [14, 17]) {
        bed(1, y, 1, false, y === 14 ? "#8eaab4" : "#9b5a56")
        bed(7, y, -1, false, y === 14 ? "#7388a3" : "#708d72")
    }
    for (const x of [1, 7]) {
        place(x, 20, 3, 1, () => {
            for (let j = 0; j < 3; j++) crate(2 + j * 23, 0, 21, 20, "#704a3b")
        })
    }
    for (const x of [1, 9]) {
        place(x, 16, 1, 1, () => {
            oval(12, 12, 11, 10, "#4a342d")
            plant(12, 11, 11)
        })
    }
    // Galley. Small canteen tables with different meals and service counters.
    for (const x of [11, 17]) {
        place(x, 15, 3, 4, () => {
            for (const side of [-1, 1]) for (const y of [25, 65]) chair(36 + side * 25, y, "#ad6c4c")
            part(16, 7, 40, 77, "#a46c4c", 4)
            rect(18, 9, 36, 71, "#c58b56", 3)
            for (let j = 0; j < 5; j++) {
                rect(18, 11 + j * 14, 36, 1, "#73442e99")
                rect(19, 12 + j * 14, 34, 1, "#eed3a84d")
            }
            for (const side of [-1, 1])
                for (const y of [27, 63]) {
                    const px = 36 + side * 9
                    oval(px, y + 1, 7, 7, "#4f3735")
                    oval(px, y, 7, 7, "#eadcb5")
                    oval(px, y, 5, 5, rand() > 0.6 ? "#eba556" : "#77974e")
                    for (let j = 0; j < 6; j++)
                        oval(px + rand() * 6 - 3, y + rand() * 6 - 3, 1.6, 1.4, j % 2 ? "#cf6334" : "#edbb5d")
                }
            oval(36, 45, 7, 7, "#7d332e")
            plant(36, 44, 6)
        })
    }
    place(11, 20, 9, 1, () => {
        for (let i = 0; i < 9; i++) {
            const x = 24 * i + 1
            part(x, 0, 22, 22, "#8b8380")
            if (i % 3 === 0) {
                for (const dx of [6, 16])
                    for (const dy of [5, 14]) {
                        oval(x + dx, dy, 4, 4, "#212332")
                        rim(x + dx, dy, 2.6, "#c96d43")
                    }
            } else if (i % 3 === 1) {
                rect(x + 3, 3, 16, 14, "#3d4f62", 3)
                rect(x + 5, 5, 12, 10, "#56829a", 3)
                line("#c9e1eb", 2, [x + 9, 2], [x + 11, 7])
            } else {
                rect(x + 3, 4, 16, 13, "#c18755", 2)
                for (let j = 0; j < 4; j++) oval(x + 6 + j * 3, 10, 2, 4, "#99bc51", -0.3)
            }
        }
    })

    // Workshop and spare parts. Paired robot arms, yellow safety paint, tool racks.
    function assembler(x, flip) {
        place(x, 15, 3, 4, (w, h) => {
            if (flip) {
                c.translate(w, 0)
                c.scale(-1, 1)
            }
            stripe(1, 0, w - 2)
            stripe(1, h - 7, w - 2)
            part(3, 9, w - 6, h - 21, "#545b67", 4)
            part(37, 10, 31, 72, "#303947")
            for (let i = 0; i < 13; i++) rect(40, 13 + i * 5, 25, 3, "#596678", 1)
            crate(43, 38, 20, 22, "#846346")
            oval(18, 51, 15, 15, "#142332")
            oval(18, 49, 13, 13, "#b97c33")
            for (const [color, size] of [
                ["#202637", 13],
                ["#de9231", 10],
                ["#ffcd65", 4],
            ]) {
                line(color, size, [18, 49], [27, 22], [51, 28], [51, 36])
            }
            for (const [x, y] of [
                [18, 49],
                [27, 22],
                [51, 28],
            ]) {
                oval(x, y, 6.4, 6.4, "#34323a")
                oval(x, y, 4, 4, "#a49a8b")
                oval(x, y, 2, 2, "#242c37")
            }
            panel(5, 62, 27, 17, "#ffc474")
            for (const g of [-1, 1]) line("#131f31", 3, [51, 35], [51 + g * 7, 39], [51 + g * 7, 44])
        })
    }
    assembler(21, false)
    assembler(28, true)
    consoleBank(21, 20, 3, "#ffcf76")
    consoleBank(28, 20, 3, "#ffcf76")
    place(25, 19, 2, 2, () => {
        part(2, 2, 43, 40, "#7b6657")
        for (let j = 0; j < 3; j++) {
            const x = 9 + j * 13
            line("#bbc3c5", 4, [x, 11], [x, 29])
            oval(x, 11, 5, 5, "#bbc3c5")
            oval(x, 11, 2, 2, "#374154")
            rect(x - 3, 23, 6, 13, "#db744b", 2)
        }
    })

    // Cargo. Open centre for carrying goods through the room.
    for (const x of [32, 38]) {
        place(x, 14, 3, 3, () => {
            stripe(0, 64, 71)
            crate(2, 4, 42, 31, x === 32 ? "#886143" : "#786956")
            crate(46, 4, 23, 29, "#53677e", "#9fdfe4")
            for (let j = 0; j < 3; j++) crate(2 + j * 23, 36, 21, 23, j === 1 ? "#ac643b" : "#8e714b")
        })
    }
    for (let j = 0; j < 3; j++) {
        const x = 32 + j * 3
        place(x, 19, 3, 2, () => {
            const color = ["#647993", "#b36a39", "#7f6244"][j]
            part(2, 5, 67, 38, color)
            for (let i = 0; i < 7; i++) {
                rect(7 + 8 * i, 8, 6, 27, "#111c2e5c")
                rect(7 + 8 * i, 8, 1, 27, "#e6c89f61")
            }
            for (let k = 0; k < 2; k++) {
                rect(14 + 39 * k, 4, 4, 37, "#333742")
                rect(13 + 39 * k, 17, 6, 8, "#929b97")
            }
            rect(27, 13, 17, 11, "#efddb6", 1)
            for (let d = 0; d < 6; d++) rect(29 + d * 2, 15, 1, 6, "#514648")
        })
    }
    for (const x of [32, 40]) place(x, 17, 1, 2, () => tank(3, 7, "#6e8497"))

    // Directional work lights pool over equipment and colour the surrounding deck.
    for (let i = 0; i < 8; i++) {
        const y = i < 4 ? 103 : 422
        const x = entrances[i % 4] * 24 + 12
        c.save()
        c.globalCompositeOperation = "screen"
        for (const dx of [-62, 57]) glow(x + dx, y, 95, lightColors[i], 0.19)
        c.restore()
    }
}

function details(c, t) {
    const { rect, rim, oval, glow, line } = paint(c)
    c.save()
    c.translate(36.5 * tile, 4 * tile)
    glow(0, 0, 110, "#ff4b0a", 0.28 + 0.09 * Math.cos(4 * t))
    for (let j = 0; j < 3; j++) {
        const angle = t * 1.55 + (j * 2 * Math.PI) / 3
        rim(0, 0, 27, "#fff195", 3, angle, angle + 1.26)
        rim(0, 0, 18, "#ffd58d", 2, -angle, -angle + 1.68)
    }
    oval(0, 0, 12, 12, "#ffae48")
    oval(0, 0, 8, 8, "#ffedac")
    glow(0, 0, 27, "#ffe96f", 0.85)
    oval(0, 0, 5, 5, "#ffffe9")
    c.restore()

    // Survey hologram. The orbits keep moving as long as the world clock runs.
    c.save()
    c.translate(26 * tile, 3.5 * tile - 5 + Math.sin(t * 2) * 2)
    glow(0, 5, 41, "#229ffc", 0.66)
    oval(0, 0, 15, 15, "#70eaff65")
    rim(0, 0, 15, "#93ffff", 1.8)
    for (let j = 0; j < 3; j++) {
        c.beginPath()
        c.ellipse(0, 0, Math.abs(Math.sin(t + j)) * 14, 15, 0, 0, Math.PI * 2)
        c.strokeStyle = "#a2ffffbf"
        c.lineWidth = 1
        c.stroke()
        line("#cef9ff8a", 1, [-12, -8 + j * 8], [12, -8 + j * 8])
    }
    oval(Math.cos(t) * 24, Math.sin(t) * 7, 2.5, 2.5, "#eaffff")
    c.restore()
    for (let j = 0; j < 12; j++) {
        const x = 511 + j * 19
        rect(x, 24 + Math.floor(3 + 3 * Math.cos(t * 2 + j)), 4, 2, "#a4f8ff")
    }
    for (const x of [3 * 24, 8 * 24, 16 * 24, 25 * 24, 37 * 24]) {
        const strength = 0.5 + 0.5 * Math.cos(t * 3 + x)
        glow(x, -9, 11, "#fe6d3a", strength)
        oval(x, -9, 1.7, 1.7, strength > 0.6 ? "#fff9ba" : "#ba4722")
    }
    for (let k = 0; k < 4; k++) {
        const x = k % 2 ? 30.5 * tile : 21.5 * tile,
            y = k < 2 ? 15.6 * tile : 17.2 * tile
        glow(x, y, 17, "#7bd4ff", Math.max(0, Math.sin(t * (11 + k) + k * 3)) ** 8 * 0.8)
    }
}

function backdrop(blocked) {
    const plate = document.createElement("canvas")
    plate.width = 1280
    plate.height = 720
    const c = plate.getContext("2d")
    const rand = randomSource(76048)
    space(c, rand)
    c.save()
    c.translate(left, top)
    framework(c)
    floor(c, blocked, rand)
    walls(c, blocked)
    furnish(c, blocked, rand)
    c.restore()
    // A grain pass breaks up the large uninterrupted panels without per-frame work.
    const pixels = c.getImageData(0, 0, 1280, 720)
    const data = pixels.data
    for (let i = 0; i < data.length; i += 4) {
        const offset = (rand() + rand() - 1) * 14
        data[i] += offset
        data[i + 1] += offset
        data[i + 2] += offset
    }
    c.putImageData(pixels, 0, 0)
    return plate
}

export function createStation() {
    const blocked = new Uint8Array(cols * rows)
    const plate = backdrop(blocked)
    const people = roster()
    const navigate = movement(blocked, people)
    function draw(c, t) {
        c.drawImage(plate, 0, 0)
        c.save()
        c.translate(left, top)
        details(c, t)
        c.restore()
    }
    function crew(c, t, closed, pressure) {
        navigate(t, closed, pressure)
        c.save()
        c.translate(left, top)
        for (let i = 0; i < people.length; i++) drawPerson(c, people[i], t, i)
        c.restore()
    }
    return { draw, crew, portrait, people }
}

const suits = [
    // Callsign, uniform, skin, hair, accessory.
    ["Iris", "#6cdb84", "#ffcf99", "#773943", "#f6bb34"],
    ["Sol", "#77dcea", "#ab6044", "#221e29", "#e8eff4"],
    ["Vega", "#719eef", "#d69467", "#dad4bb", "#5fd7f6"],
    ["Knox", "#ef8840", "#edb07b", "#55341f", "#ebb24f"],
    ["Lio", "#db84bb", "#f4b587", "#5d435d", "#faaaad"],
    ["Rae", "#f4b149", "#ac6040", "#282339", "#ffce54"],
    ["Kit", "#5ec3ae", "#ffcaa2", "#b14b38", "#ede6c1"],
    ["Yuna", "#b290f0", "#f3c899", "#233456", "#ef7e9c"],
]

function avatar(c, index, x, y, size, turn, step, sealed) {
    const { rect, poly, line, oval, rim, glow } = paint(c)
    const [, suit, skin, hair, accent] = suits[index]
    const ink = "#121620"
    c.save()
    c.translate(x, y)
    c.scale(size / 40, size / 40)
    if (turn < 0) c.scale(-1, 1)
    // Magnetic boots, utility belt and an EVA pack.
    for (const side of [-1, 1]) {
        const py = 10 + step * side * 1.8
        rect(side * 5 - 4, py, 8, 9, ink, 3)
        rect(side * 5 - 2.6, py, 5, 6, "#596681", 1.6)
    }
    rect(-14, -5, 26, 18, ink, 5)
    rect(-12, -3, 22, 14, "#7187a3", 4)
    rect(-10, -3, 20, 19, ink, 5)
    rect(-8.6, -4, 17, 18, suit, 4)
    rect(-8, 9, 16, 4, "#354255", 1)
    rect(-3, 9, 6, 4, "#c7d4dd", 1)
    rect(-2, 10, 4, 2, "#435064")
    for (const side of [-1, 1]) {
        const px = side * 10,
            py = side * step * 1.6
        oval(px, 5 - py, 5, 7.5, ink, -side * 0.32)
        oval(px, 4 - py, 3.5, 5.5, suit, -side * 0.32)
        oval(px + side, 9 - py, 3.7, 3.9, ink)
        oval(px + side, 8 - py, 2.4, 2.4, "#b9c7d3")
    }
    rect(-6, 5, 5, 2, "#f6f6d9")
    rect(4, 5, 2, 3, "#213848")
    // Different silhouettes remain legible in the small roster icons.
    if (index === 0 || index === 4) {
        oval(-8, -14, 6, 6, ink)
        oval(-8, -14, 4.7, 4.7, hair)
        oval(-5, -13, 3, 2, accent)
    }
    if (index === 7) {
        oval(-10, -10, 4.1, 8, ink, 0.1)
        oval(-10, -10, 3.5, 7, hair, 0.1)
        oval(10, -10, 4.1, 8, ink, -0.1)
        oval(10, -10, 3.5, 7, hair, -0.1)
    }
    oval(0, -6, 13, 11.8, ink)
    oval(0, -6.3, 11.7, 10.7, hair)
    oval(1, -4.5, 10.4, 9.6, ink)
    oval(1, -4.8, 9.3, 8.6, skin)
    oval(-7.4, -3, 2.3, 2.1, skin)
    rect(-6, 1, 14, 2, "#a238241b", 1)
    if (index === 1 || index === 5) {
        for (let k = 0; k < 7; k++) {
            const a = (k * Math.PI) / 6
            oval(Math.cos(a) * 9, -9 - Math.sin(a) * 5, 4.5, 4.7, ink)
            oval(Math.cos(a) * 9, -9 - Math.sin(a) * 5, 3.9, 4, hair)
        }
        oval(-9, -8, 4, 4, hair)
        rect(-10, -11, 21, 3, accent, 1.5)
    } else if (index === 3 || index === 6) {
        // Hard hats with a head lamp.
        rect(-11, -18, 22, 11, ink, 5)
        rect(-10, -17, 20, 10, accent, 4)
        rect(-12, -11, 25, 4, ink, 1.8)
        rect(-11, -10.5, 23, 2.5, accent, 1.4)
        rect(-2, -16, 7, 7, "#455168", 2)
        rect(-1, -15, 5, 4, "#e7fcfe", 1)
    } else {
        poly(hair, [-11, -3], [-10, -12], [-2, -16], [6, -14], [10, -10], [11, -5], [4, -9], [-4, -6], [-2, -9])
        line("#fffff048", 1.4, [-7, -13], [-2, -15], [5, -14])
        if (index === 2) {
            poly(hair, [-10, -10], [-14, -17], [-5, -15], [-1, -20], [4, -16], [8, -17], [9, -10])
        }
        if (index === 0 || index === 7) rect(-9, -10, 6, 2, accent, 1)
        if (index === 4) {
            rect(-10, -6, 22, 4, "#1e324c", 1)
            rect(-8, -6, 18, 2, "#8cdde7", 1)
        }
    }
    for (const px of [-3.3, 5.3]) {
        oval(px, -3.5, 1.55, 1.9, ink)
        oval(px + 0.3, -4.2, 0.43, 0.45, "#fbffff")
    }
    if (index === 3 || index === 5) {
        line(hair, 2.7, [-6, -1], [-3, 2], [2, 3], [6, 2], [9, -1])
        rect(-2, -0.5, 7, 2, hair, 1)
    }
    line("#602e33", 1, [0, 0.4], [2, 1], [4, 0.4])
    for (const px of [-11, 10]) {
        rect(px - 1.5, -6, 4, 7, ink, 1.5)
        rect(px - 0.5, -5, 2, 4, "#98a6bb", 1)
    }
    if (sealed) {
        oval(0, -6, 14, 14, "#73e1ff42")
        rim(0, -6, 14, ink, 3)
        rim(0, -6, 14, "#c7ebf4", 1.8)
        rim(0, -6, 11.7, "#e8ffff", 1.9, 3.4, 4.42)
        rect(-6, 3, 12, 5, "#425b72", 2)
        rect(-3, 4, 6, 1.6, "#82fff4")
        glow(0, 4, 5, "#41f5ff", 0.34)
    }
    c.restore()
}

function portrait(c, index, x, y, size) {
    avatar(c, index, x, y, size, 1, 0, false)
}

function drawPerson(c, person, t, index) {
    const { x, y, name, dir, stride, sealed, moving } = person
    const X = x * tile,
        Y = y * tile
    const gait = moving ? Math.sin(stride * 6.2) : 0
    const bounce = moving ? Math.abs(gait) * 1.8 : 0.38 * Math.cos(t * 2 + index)
    const { oval, rect } = paint(c)
    oval(X + 1, Y + 4, 13, 5.4, "#0b0f209e")
    avatar(c, index, X, Y - 8 - bounce, 31, dir, gait, sealed)
    if (sealed) {
        const lampX = X + 11 * dir,
            lampY = Y - 19 - bounce
        oval(lampX, lampY, 3.5, 3.5, "#222b3c")
        oval(lampX, lampY, 2.5, 2.5, Math.sin(t * 7) > 0 ? "#fff2ac" : "#ff714d")
    }
    c.font = "bold 12px Arial, sans-serif"
    c.textAlign = "center"
    const width = c.measureText(name).width + 10
    rect(X - width / 2, Y + 7, width, 15, "#08111de0", 3)
    c.fillStyle = sealed ? "#ffd090" : "#fcf8ed"
    c.fillText(name, X, Y + 18.5)
}

const paths = [
    [
        [5, 3],
        [6, 6],
        [4, 2],
        [15, 9],
        [4, 5],
    ],
    [
        [14, 5],
        [16, 2],
        [15, 7],
        [18, 11],
        [15, 4],
    ],
    [
        [25, 6],
        [28, 3],
        [22, 3],
        [25, 9],
        [26, 5],
    ],
    [
        [34, 10],
        [36, 6],
        [34, 7],
        [34, 10],
        [25, 11],
        [36, 6],
    ],
    [
        [4, 16],
        [6, 19],
        [5, 11],
        [9, 11],
        [6, 15],
    ],
    [
        [14, 18],
        [15, 15],
        [16, 19],
        [15, 11],
        [15, 17],
    ],
    [
        [26, 17],
        [25, 14],
        [29, 11],
        [24, 18],
        [27, 17],
    ],
    [
        [37, 17],
        [36, 14],
        [38, 10],
        [35, 18],
        [36, 17],
    ],
]

function roster() {
    return suits.map(([name, color], i) => {
        const [x, y] = paths[i][0]
        return { name, color, x: x + 0.5, y: y + 0.5, dir: 1, moving: false, stride: 0, sealed: false }
    })
}

function movement(blocked, people) {
    const queue = new Int16Array(blocked.length)
    const previous = new Int16Array(blocked.length)
    const plans = people.map((_, i) => ({
        route: 1,
        next: -1,
        from: -1,
        fleeing: false,
        hold: i * 0.06,
        speed: 1.85 + ((i * 7) % 4) * 0.23,
    }))
    let last = 0

    // A breadth-first search on passable tiles. If pressure is low, the
    // first target is a reachable compartment with breathable air.
    function step(start, goal, closed, pressure, escape) {
        let head = 0,
            tail = 0
        previous.fill(-1)
        previous[start] = start
        queue[tail++] = start
        let best = start
        while (head < tail) {
            const cur = queue[head++]
            if (escape ? pressure[cur] >= 92 : cur === goal) {
                best = cur
                break
            }
            if (escape && pressure[cur] > pressure[best] + 0.6) best = cur
            for (const nb of [cur - cols, cur + 1, cur + cols, cur - 1]) {
                if (blocked[nb] || closed.has(nb) || previous[nb] !== -1) continue
                if (!escape && pressure[nb] < 83) continue
                previous[nb] = cur
                queue[tail++] = nb
            }
        }
        if (best === start) return -1
        while (previous[best] !== start) best = previous[best]
        return best
    }

    return (t, closed, pressure) => {
        const dt = Math.max(0, t - last)
        last = t
        for (const [i, p] of people.entries()) {
            const plan = plans[i]
            if (dt === 0) continue
            p.moving = false
            let remaining = dt
            while (remaining > 1e-6) {
                const here = cell(p.x, p.y)
                // Separate thresholds prevent repeated U-turns at a pressure boundary.
                const danger = pressure[here] < (plan.fleeing ? 90 : 83)
                p.sealed = pressure[here] < (p.sealed ? 96 : 91)
                if (danger !== plan.fleeing) {
                    plan.fleeing = danger
                    plan.hold = 0
                }
                if (plan.hold > 0) {
                    const rest = Math.min(plan.hold, remaining)
                    remaining -= rest
                    plan.hold -= rest
                    continue
                }
                // If a door closes during a step, retreat instead of completing
                // the crossing. Never cut a corner through an adjacent bulkhead.
                if (plan.next >= 0 && closed.has(plan.next)) {
                    plan.next = plan.from >= 0 && !closed.has(plan.from) ? plan.from : -1
                }
                if (plan.next < 0) {
                    const itinerary = paths[i]
                    const [x, y] = itinerary[plan.route]
                    const goal = index(x, y)
                    plan.from = here
                    plan.next = step(here, goal, closed, pressure, danger)
                    if (plan.next < 0) {
                        if (!danger) plan.route = (plan.route + 1) % itinerary.length
                        plan.hold = danger ? 0.14 : 0.66
                        p.moving = false
                        continue
                    }
                }
                const dx = (plan.next % cols) + 0.5 - p.x,
                    dy = Math.floor(plan.next / cols) + 0.5 - p.y
                const length = Math.hypot(dx, dy)
                const speed = danger ? 4 : plan.speed
                const moved = Math.min(remaining * speed, length)
                if (moved > 0) {
                    p.x += (dx / length) * moved
                    p.y += (dy / length) * moved
                    p.stride += moved
                    p.moving = true
                    if (Math.abs(dx) > 0.01) p.dir = Math.sign(dx)
                    remaining -= moved / speed
                }
                if (length - moved < 0.00001) plan.next = -1
            }
        }
    }
}
