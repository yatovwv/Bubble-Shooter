const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let width = 0;
let height = 0;

const RADIUS = 20;
const DIAMETER = 40;
const ROW_HEIGHT = 36;
const TOP_OFFSET = 42;

const COLORS = [
    "#ff3030",
    "#3030e8",
    "#20c94f",
    "#ffe62e",
    "#d52bdc",
    "#25c9df"
];

const GREY_BUBBLE = "#b9b9c7";

let bubbles = [];
let shot = null;
let particles = [];

let score = 0;
let gameOver = false;
let isResolving = false;

// 5 → 4 → 3 → 2 → 1 → 5
let cycleSize = 5;
let missesLeft = 5;

let shooter = {
    x: 0,
    y: 0,
    color: randomColor()
};

let nextBubble = randomColor();

let aimX = 0;
let aimY = 0;


// =====================================================
// RENK
// =====================================================

function randomColor() {
    return COLORS[Math.floor(Math.random() * COLORS.length)];
}


// =====================================================
// EKRAN
// =====================================================

function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;

    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;

    ctx.setTransform(
        window.devicePixelRatio,
        0,
        0,
        window.devicePixelRatio,
        0,
        0
    );

    shooter.x = width / 2;

// iPhone'da alttaki Safari / Home barına girmesin
shooter.y = height - 82;

    if (!aimX) {
        aimX = shooter.x;
        aimY = shooter.y - 150;
    }

    repositionBubbles();
}

window.addEventListener("resize", resize);


// =====================================================
// GRID
// =====================================================

const BOARD_PADDING = 10;

function getColumnCount() {

    return Math.max(
        1,
        Math.floor(
            (
                width -
                BOARD_PADDING * 2 -
                RADIUS
            ) / DIAMETER
        )
    );
}


function gridToPixel(row, col) {

    const columns =
        getColumnCount();

    const maximumRowWidth =
        columns * DIAMETER +
        RADIUS;

    const startX =
        (width - maximumRowWidth) / 2 +
        RADIUS;

    const offset =
        row % 2 === 1
            ? RADIUS
            : 0;

    return {

        x:
            startX +
            offset +
            col * DIAMETER,

        y:
            TOP_OFFSET +
            row * ROW_HEIGHT
    };
}


function pixelToGrid(x, y) {

    let row =
        Math.round(
            (y - TOP_OFFSET) /
            ROW_HEIGHT
        );

    row =
        Math.max(
            0,
            row
        );


    const columns =
        getColumnCount();

    let closestCol = 0;

    let closestDistance =
        Infinity;


    for (
        let col = 0;
        col < columns;
        col++
    ) {

        const pos =
            gridToPixel(
                row,
                col
            );

        const distance =
            Math.abs(
                x - pos.x
            );


        if (
            distance <
            closestDistance
        ) {

            closestDistance =
                distance;

            closestCol =
                col;
        }
    }


    return {

        row,
        col: closestCol
    };
}

function repositionBubbles() {
    for (const bubble of bubbles) {
        const pos = gridToPixel(bubble.row, bubble.col);
        bubble.x = pos.x;
        bubble.y = pos.y;
    }
}


// =====================================================
// BALON BUL
// =====================================================

function getBubble(row, col) {
    return bubbles.find(
        b =>
            b.row === row &&
            b.col === col &&
            !b.removing
    );
}

function hasBubble(row, col) {
    return !!getBubble(row, col);
}


// =====================================================
// BAŞLANGIÇ TAHTASI
// =====================================================

function createBoard() {

    bubbles = [];

    const columns =
        getColumnCount();


    for (
        let row = 0;
        row < 5;
        row++
    ) {

        for (
            let col = 0;
            col < columns;
            col++
        ) {

            const pos =
                gridToPixel(
                    row,
                    col
                );


            bubbles.push({

                row,
                col,

                x: pos.x,
                y: pos.y,

                color:
                    randomColor(),

                scale: 1,

                appear: false,

                pop: false,

                popTime: 0,

                removing: false
            });
        }
    }
}


// =====================================================
// KOMŞULAR
// =====================================================

function getNeighbors(row, col) {

    let neighbors;


    if (
        row % 2 === 0
    ) {

        neighbors = [

            [row, col - 1],
            [row, col + 1],

            [row - 1, col - 1],
            [row - 1, col],

            [row + 1, col - 1],
            [row + 1, col]
        ];

    } else {

        neighbors = [

            [row, col - 1],
            [row, col + 1],

            [row - 1, col],
            [row - 1, col + 1],

            [row + 1, col],
            [row + 1, col + 1]
        ];
    }


    const columns =
        getColumnCount();


    return neighbors.filter(

        ([r, c]) =>

            r >= 0 &&
            c >= 0 &&
            c < columns
    );
}


// =====================================================
// AYNI RENK GRUBU
// =====================================================

function findConnectedSameColor(start) {
    const result = [];
    const queue = [start];
    const visited = new Set();

    visited.add(`${start.row},${start.col}`);

    while (queue.length) {
        const current = queue.shift();
        result.push(current);

        for (const [row, col] of getNeighbors(current.row, current.col)) {
            const key = `${row},${col}`;
            if (visited.has(key)) continue;

            const bubble = getBubble(row, col);

            if (bubble && bubble.color === start.color) {
                visited.add(key);
                queue.push(bubble);
            }
        }
    }

    return result;
}


// =====================================================
// TAVANA BAĞLI BALONLAR
// =====================================================

function findAttachedBubbles() {
    const result = [];
    const queue = [];
    const visited = new Set();

    for (const bubble of bubbles) {
        if (bubble.row === 0 && !bubble.removing) {
            queue.push(bubble);
            visited.add(`${bubble.row},${bubble.col}`);
        }
    }

    while (queue.length) {
        const current = queue.shift();
        result.push(current);

        for (const [row, col] of getNeighbors(current.row, current.col)) {
            const key = `${row},${col}`;
            if (visited.has(key)) continue;

            const bubble = getBubble(row, col);

            if (bubble) {
                visited.add(key);
                queue.push(bubble);
            }
        }
    }

    return result;
}


// =====================================================
// PATLAMA EFEKTİ
// =====================================================

function createExplosion(x, y, color) {
    for (let i = 0; i < 14; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 4;

        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2 + Math.random() * 4,
            life: 1,
            color
        });
    }
}

function animatePop(bubble) {
    if (bubble.pop) return;

    bubble.pop = true;
    bubble.popTime = 0;
    bubble.removing = true;

    createExplosion(bubble.x, bubble.y, bubble.color);
}


// =====================================================
// YENİ SIRA SAYISI
// =====================================================

function getNextCycleSize() {

    if (
        cycleSize <= 1
    ) {

        return 6;
    }

    return cycleSize - 1;
}


// =====================================================
// YENİ SIRA EKLE
// =====================================================

function addNewRow() {

    // ---------------------------------
    // ESKİ BALONLARI 1 SIRA AŞAĞI İNDİR
    // ---------------------------------

    for (
        const bubble of bubbles
    ) {

        bubble.row++;

        const pos =
            gridToPixel(
                bubble.row,
                bubble.col
            );

        bubble.x =
            pos.x;

        bubble.y =
            pos.y;
    }


    // ---------------------------------
    // YUKARIYA TAM YENİ SIRA EKLE
    // ---------------------------------

    const columns =
        getColumnCount();


    for (
        let col = 0;
        col < columns;
        col++
    ) {

        const pos =
            gridToPixel(
                0,
                col
            );


        bubbles.push({

            row: 0,

            col,

            x: pos.x,

            y: pos.y,

            color:
                randomColor(),

            scale: 0,

            appear: true,

            pop: false,

            popTime: 0,

            removing: false
        });
    }


    // ---------------------------------
    // HAK SİSTEMİ
    // 6 → 5 → 4 → 3 → 2 → 1 → 6
    // ---------------------------------

    cycleSize =
        getNextCycleSize();

    missesLeft =
        cycleSize;


    checkGameOver();
}


// =====================================================
// OYUN BİTTİ
// =====================================================

function checkGameOver() {
    const dangerY = shooter.y - 2 * RADIUS;

    for (const bubble of bubbles) {
        if (!bubble.removing && bubble.y + RADIUS >= dangerY) {
            gameOver = true;
            shot = null;
            return;
        }
    }
}


// =====================================================
// ATIŞI YERLEŞTİR
// =====================================================

function attachShot() {
    if (!shot) return;

    let grid = pixelToGrid(shot.x, shot.y);

    if (hasBubble(grid.row, grid.col)) {
        let best = null;
        let bestDistance = Infinity;

        for (const [row, col] of getNeighbors(grid.row, grid.col)) {
            if (hasBubble(row, col)) continue;

            const pos = gridToPixel(row, col);
            const dx = shot.x - pos.x;
            const dy = shot.y - pos.y;
            const distance = dx * dx + dy * dy;

            if (distance < bestDistance) {
                bestDistance = distance;
                best = { row, col };
            }
        }

        if (best) {
            grid = best;
        }
    }

    const pos = gridToPixel(grid.row, grid.col);

    const newBubble = {
        row: grid.row,
        col: grid.col,
        x: pos.x,
        y: pos.y,
        color: shot.color,
        scale: 0,
        appear: true,
        pop: false,
        popTime: 0,
        removing: false
    };

    bubbles.push(newBubble);
    shot = null;

    const group = findConnectedSameColor(newBubble);

    if (group.length >= 3) {
        isResolving = true;

        for (const bubble of group) {
            animatePop(bubble);
        }

        score += group.length * 10;

        setTimeout(() => {
            bubbles = bubbles.filter(b => !group.includes(b));

            const attached = findAttachedBubbles();
            const attachedSet = new Set(attached);

            const falling = bubbles.filter(
                bubble => !attachedSet.has(bubble)
            );

            for (const bubble of falling) {
                createExplosion(bubble.x, bubble.y, bubble.color);
            }

            bubbles = bubbles.filter(
                bubble => attachedSet.has(bubble)
            );

            score += falling.length * 20;

            isResolving = false;
            checkGameOver();
        }, 180);

        // Başarılı atış hak eksiltmez
    } else {
        missesLeft--;

        if (missesLeft <= 0) {
            addNewRow();
        }
    }

    shooter.color = nextBubble;
    nextBubble = randomColor();

    checkGameOver();
}


// =====================================================
// ATEŞ
// =====================================================

function shoot() {
    if (shot || gameOver || isResolving) return;

    const dx = aimX - shooter.x;
    const dy = aimY - shooter.y;

    if (dy >= -10) return;

    const length = Math.sqrt(dx * dx + dy * dy);

    shot = {
        x: shooter.x,
        y: shooter.y,
        vx: (dx / length) * 10,
        vy: (dy / length) * 10,
        color: shooter.color
    };
}


// =====================================================
// ÇARPIŞMA
// =====================================================

function checkShotCollision() {
    if (!shot) return;

    if (shot.y - RADIUS <= 0) {
        shot.y = RADIUS;
        attachShot();
        return;
    }

    for (const bubble of bubbles) {
        if (bubble.removing) continue;

        const dx = shot.x - bubble.x;
        const dy = shot.y - bubble.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < DIAMETER - 3) {
            attachShot();
            return;
        }
    }
}


// =====================================================
// GÜNCELLE
// =====================================================

function update() {
    if (shot && !gameOver) {
        shot.x += shot.vx;
        shot.y += shot.vy;

        if (shot.x - RADIUS <= 0) {
            shot.x = RADIUS;
            shot.vx = Math.abs(shot.vx);
        }

        if (shot.x + RADIUS >= width) {
            shot.x = width - RADIUS;
            shot.vx = -Math.abs(shot.vx);
        }

        checkShotCollision();
    }

    for (const bubble of bubbles) {
        if (bubble.appear) {
            bubble.scale += 0.12;

            if (bubble.scale >= 1) {
                bubble.scale = 1;
                bubble.appear = false;
            }
        }

        if (bubble.pop) {
            bubble.popTime += 0.12;
            bubble.scale = 1 + bubble.popTime * 1.5;
        }
    }

    for (const particle of particles) {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vx *= 0.97;
        particle.vy *= 0.97;
        particle.vy += 0.08;
        particle.life -= 0.035;
    }

    particles = particles.filter(p => p.life > 0);
}


// =====================================================
// BALON ÇİZ
// =====================================================

function drawBubble(x, y, color, size = RADIUS, scale = 1) {
    size *= scale;

    ctx.beginPath();
    ctx.arc(x + 2, y + 3, size, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(50,40,100,0.25)";
    ctx.fill();

    const gradient = ctx.createRadialGradient(
        x - size * 0.35,
        y - size * 0.4,
        size * 0.05,
        x,
        y,
        size
    );

    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.12, color);
    gradient.addColorStop(0.7, color);
    gradient.addColorStop(1, "rgba(0,0,0,0.55)");

    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = "rgba(50,40,100,0.5)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(
        x - size * 0.3,
        y - size * 0.34,
        size * 0.25,
        size * 0.14,
        -0.6,
        0,
        Math.PI * 2
    );
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(
        x - size * 0.12,
        y - size * 0.55,
        size * 0.07,
        0,
        Math.PI * 2
    );
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fill();
}


// =====================================================
// ATIŞ OKU
// =====================================================

function drawShooterArrow() {
    if (shot || gameOver || isResolving) return;

    const dx = aimX - shooter.x;
    const dy = aimY - shooter.y;

    if (dy >= 0) return;

    const angle = Math.atan2(dy, dx);
    const distance = 39;

    const x = shooter.x + Math.cos(angle) * distance;
    const y = shooter.y + Math.sin(angle) * distance;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = "rgba(70,65,150,0.8)";
    ctx.fill();

    ctx.restore();
}


// =====================================================
// ATIŞ YUVASI
// =====================================================

function drawShooterBase() {
    ctx.beginPath();
    ctx.ellipse(
        shooter.x,
        shooter.y + 15,
        35,
        10,
        0,
        0,
        Math.PI * 2
    );
    ctx.fillStyle = "rgba(70,65,150,0.22)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(shooter.x, shooter.y, 25, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(70,65,150,0.22)";
    ctx.lineWidth = 3;
    ctx.stroke();
}


// =====================================================
// ALT SOL HAK BALONLARI
// sadece 1 tanesi renkli, kalanı gri
// =====================================================

function drawMissQueue() {

    const size = 14;
    const spacing = 34;

    const startX = 27;

    const y = height - 32;


    // =================================
    // SONRAKİ TOP
    // =================================

    drawBubble(
        startX,
        y,
        nextBubble,
        size
    );


    // =================================
    // HAKLAR - HEPSİ GRİ
    // =================================

    for (
        let i = 0;
        i < missesLeft;
        i++
    ) {

        drawBubble(

            startX +
            42 +
            i * spacing,

            y,

            GREY_BUBBLE,

            size
        );
    }
}


// =====================================================
// PARÇACIKLAR
// =====================================================

function drawParticles() {
    for (const particle of particles) {
        ctx.globalAlpha = particle.life;

        ctx.beginPath();
        ctx.arc(
            particle.x,
            particle.y,
            particle.size,
            0,
            Math.PI * 2
        );
        ctx.fillStyle = particle.color;
        ctx.fill();
    }

    ctx.globalAlpha = 1;
}


// =====================================================
// ÇİZ
// =====================================================

function draw() {

    ctx.clearRect(
        0,
        0,
        width,
        height
    );


    // =================================================
    // ARKA PLAN
    // =================================================

    const bg =
        ctx.createLinearGradient(
            0,
            0,
            0,
            height
        );

    bg.addColorStop(
        0,
        "#cbc9ff"
    );

    bg.addColorStop(
        1,
        "#aaa8e8"
    );

    ctx.fillStyle = bg;

    ctx.fillRect(
        0,
        0,
        width,
        height
    );


    // =================================================
    // OYUN ALANI
    // =================================================

    ctx.beginPath();

    ctx.roundRect(
    8,
    8,
    width - 16,
    height - 105,
    18
);

    ctx.fillStyle =
        "rgba(235,234,255,0.28)";

    ctx.fill();

    ctx.strokeStyle =
        "rgba(80,75,150,0.35)";

    ctx.lineWidth = 2;

    ctx.stroke();


    // =================================================
    // BALONLAR
    // =================================================

    for (
        const bubble of bubbles
    ) {

        if (
            bubble.pop &&
            bubble.popTime > 0.9
        ) {
            continue;
        }

        drawBubble(
            bubble.x,
            bubble.y,
            bubble.color,
            RADIUS,
            bubble.scale ?? 1
        );
    }


    // =================================================
    // SKOR KUTUSU
    // Balonlardan SONRA çizildiği için üstte kalır
    // =================================================

    ctx.beginPath();

    ctx.roundRect(
        12,
        12,
        110,
        32,
        12
    );

    ctx.fillStyle =
        "rgba(255,255,255,0.72)";

    ctx.fill();

    ctx.strokeStyle =
        "rgba(70,65,150,0.28)";

    ctx.lineWidth = 1.5;

    ctx.stroke();


    // =================================================
    // SKOR YAZISI
    // =================================================

    ctx.fillStyle =
        "#46447d";

    ctx.font =
        "bold 18px Arial";

    ctx.textAlign =
        "left";

    ctx.fillText(
        `SKOR  ${score}`,
        22,
        34
    );


    // =================================================
    // ATICI
    // =================================================

    drawShooterBase();

    drawShooterArrow();


    // Atacağımız top
    drawBubble(
        shooter.x,
        shooter.y,
        shooter.color
    );


    // =================================================
    // HAVADAKİ TOP
    // =================================================

    if (shot) {

        drawBubble(
            shot.x,
            shot.y,
            shot.color
        );
    }


    // =================================================
    // ALTTAKİ HAKLAR + SONRAKİ TOP
    // =================================================

    drawMissQueue();


    // =================================================
    // PATLAMA PARÇACIKLARI
    // =================================================

    drawParticles();


    // =================================================
    // GAME OVER
    // =================================================

    if (gameOver) {

        ctx.fillStyle =
            "rgba(45,42,100,0.68)";

        ctx.fillRect(
            0,
            0,
            width,
            height
        );


        ctx.textAlign =
            "center";

        ctx.fillStyle =
            "white";


        ctx.font =
            "bold 38px Arial";

        ctx.fillText(
            "OYUN BİTTİ",
            width / 2,
            height / 2 - 20
        );


        ctx.font =
            "bold 20px Arial";

        ctx.fillText(
            `SKOR  ${score}`,
            width / 2,
            height / 2 + 20
        );


        ctx.font =
            "15px Arial";

        ctx.fillText(
            "Tekrar oynamak için yenile",
            width / 2,
            height / 2 + 52
        );


        ctx.textAlign =
            "left";
    }
}


// =====================================================
// MOUSE
// =====================================================

canvas.addEventListener("mousemove", event => {
    const rect = canvas.getBoundingClientRect();

    aimX = event.clientX - rect.left;
    aimY = event.clientY - rect.top;
});

canvas.addEventListener("click", shoot);


// =====================================================
// TOUCH
// =====================================================

canvas.addEventListener(
    "touchstart",
    event => {
        event.preventDefault();

        const rect = canvas.getBoundingClientRect();
        const touch = event.touches[0];

        aimX = touch.clientX - rect.left;
        aimY = touch.clientY - rect.top;

        shoot();
    },
    { passive: false }
);


// =====================================================
// BAŞLAT
// =====================================================

resize();
createBoard();
repositionBubbles();


// =====================================================
// GAME LOOP
// =====================================================

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

gameLoop();