const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let width = 0;
let height = 0;

// En az bu kadar balon yan yana olur (iPhone'da 8 yerine 10).
// Ekran darsa balonlar küçülür; geniş ekranda daha fazla sütun olur.
const MIN_COLUMNS = 10;

// En büyük balon boyutu
const BASE_RADIUS = 20;

// Bunlar ekran genişliğine göre hesaplanır (bkz. updateBubbleSize)
let RADIUS = BASE_RADIUS;
let DIAMETER = BASE_RADIUS * 2;
let ROW_HEIGHT = BASE_RADIUS * 1.8;
// Skor kutusunun altından başlasın (eskiden 42 idi, kutu ilk balonları örtüyordu)
const TOP_OFFSET = 74;

// Oyun alanı kenarı (top buradan seker)
const WALL = 8;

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

// Her yeni oyunda artar; eski oyundan kalan zamanlayıcılar yeni oyunu bozmasın
let gameId = 0;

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

// Tahtada hâlâ duran renkler (patlamakta olanlar sayılmaz)
function getBoardColors() {
    const present = new Set();

    for (const bubble of bubbles) {
        if (!bubble.removing) {
            present.add(bubble.color);
        }
    }

    return COLORS.filter(color => present.has(color));
}

// Sadece tahtada kalan renklerden seç.
// Tahta tamamen boşsa tüm renklerden seç.
function randomBoardColor() {
    const available = getBoardColors();

    if (available.length === 0) {
        return randomColor();
    }

    return available[Math.floor(Math.random() * available.length)];
}

// Atıcıdaki / sıradaki top artık tahtada olmayan bir renkse değiştir
function refreshShooterColors() {
    const available = getBoardColors();

    if (available.length === 0) return;

    if (!available.includes(shooter.color)) {
        shooter.color = randomBoardColor();
    }

    if (!available.includes(nextBubble)) {
        nextBubble = randomBoardColor();
    }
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

    // Eski Safari'de (iOS 15 ve öncesi) roundRect yok — oyun hiç çizilmiyordu
    if (typeof ctx.roundRect !== "function") {
        ctx.roundRect = function (x, y, w, h, r) {
            r = Math.min(r, w / 2, h / 2);
            this.moveTo(x + r, y);
            this.arcTo(x + w, y, x + w, y + h, r);
            this.arcTo(x + w, y + h, x, y + h, r);
            this.arcTo(x, y + h, x, y, r);
            this.arcTo(x, y, x + w, y, r);
            this.closePath();
        };
    }

    shooter.x = width / 2;

// iPhone'da alttaki Safari / Home barına girmesin
shooter.y = height - 82;

    if (!aimX) {
        aimX = shooter.x;
        aimY = shooter.y - 150;
    }

    updateBubbleSize();
    repositionBubbles();
}

window.addEventListener("resize", resize);


// =====================================================
// GRID
// =====================================================

const BOARD_PADDING = 10;

// Sütun sayısı oyun başında sabitlenir.
// Eskiden pencere boyutu değişince yeniden hesaplanıyordu ve
// balonlar ızgaranın dışında kalıp eşleşemiyordu.
let lockedColumns = 0;

// Yeni sıra eklenince tüm balonlar 1 sıra aşağı iner. Eskiden bu,
// her sıranın girintisini tersine çeviriyordu: tahta yarım balon yana
// kayıyor, birbirine değen balonlar komşuluğunu kaybedip havada kalıyordu.
// rowParity her yeni sırada değişir, böylece balonlar yerinde kalır.
let rowParity = 0;

function isShiftedRow(row) {
    return (row + rowParity) % 2 === 1;
}

function getColumnCount() {
    return lockedColumns || computeColumnCount();
}

function computeColumnCount() {

    // Normal boyutta kaç balon sığar? En az MIN_COLUMNS olsun.
    const fitAtFullSize = Math.floor(
        (
            width -
            BOARD_PADDING * 2 -
            BASE_RADIUS
        ) / (BASE_RADIUS * 2)
    );

    return Math.max(
        MIN_COLUMNS,
        fitAtFullSize
    );
}

// Balon boyutunu, sütunların ekrana tam sığacağı şekilde ayarla.
// Bir sıranın genişliği: sütun * çap + yarıçap (girintili sıra için)
function updateBubbleSize() {
    const columns = getColumnCount();

    const fitRadius =
        (width - BOARD_PADDING * 2) /
        (columns * 2 + 1);

    RADIUS = Math.max(4, Math.min(BASE_RADIUS, fitRadius));
    DIAMETER = RADIUS * 2;
    ROW_HEIGHT = RADIUS * 1.8;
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
        isShiftedRow(row)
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

    rowParity = 0;

    lockedColumns =
        computeColumnCount();

    updateBubbleSize();

    const columns =
        lockedColumns;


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
        !isShiftedRow(row)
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

    rowParity =
        1 - rowParity;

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

    // Sadece tahtada hâlâ var olan renkler gelsin.
    // Tamamen biten bir renk yeni sırada geri gelmez.
    let rowColors =
        getBoardColors();

    if (rowColors.length === 0) {
        rowColors = COLORS;
    }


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
                rowColors[
                    Math.floor(
                        Math.random() *
                        rowColors.length
                    )
                ],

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

// Topun oturacağı hücreyi bul.
// Eskiden sadece pozisyon yuvarlanıyordu: top hiçbir şeye değmeyen
// bir hücreye (havada asılı) ya da dolu bir hücrenin üstüne oturabiliyordu.
// Artık sadece çarptığı balonun boş komşularından (veya tavana
// çarptıysa en üst sıradaki boş hücrelerden) en yakını seçilir.
function findSnapCell(hitBubble) {
    const columns = getColumnCount();
    const candidates = [];
    const seen = new Set();

    const addCandidate = (row, col) => {
        if (row < 0 || col < 0 || col >= columns) return;

        const key = `${row},${col}`;
        if (seen.has(key)) return;
        seen.add(key);

        if (hasBubble(row, col)) return;

        candidates.push({ row, col });
    };

    if (hitBubble) {
        for (const [row, col] of getNeighbors(hitBubble.row, hitBubble.col)) {
            addCandidate(row, col);
        }
    } else {
        for (let col = 0; col < columns; col++) {
            addCandidate(0, col);
        }
    }

    // Yedek: tavana veya herhangi bir balona komşu her boş hücre
    if (candidates.length === 0) {
        for (let col = 0; col < columns; col++) {
            addCandidate(0, col);
        }

        for (const bubble of bubbles) {
            if (bubble.removing) continue;

            for (const [row, col] of getNeighbors(bubble.row, bubble.col)) {
                addCandidate(row, col);
            }
        }
    }

    let best = null;
    let bestDistance = Infinity;

    for (const cell of candidates) {
        const pos = gridToPixel(cell.row, cell.col);
        const dx = shot.x - pos.x;
        const dy = shot.y - pos.y;
        const distance = dx * dx + dy * dy;

        if (distance < bestDistance) {
            bestDistance = distance;
            best = cell;
        }
    }

    return best;
}

function attachShot(hitBubble = null) {
    if (!shot) return;

    const grid = findSnapCell(hitBubble);

    if (!grid) {
        shot = null;
        return;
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
    const popped = group.length >= 3;

    if (popped) {
        isResolving = true;

        for (const bubble of group) {
            animatePop(bubble);
        }

        score += group.length * 10;

        const thisGame = gameId;

        setTimeout(() => {
            // Bu arada oyun yeniden başladıysa hiçbir şey yapma
            if (thisGame !== gameId) return;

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

            // Bir renk tamamen bittiyse atıcıdaki toplardan da kaldır
            refreshShooterColors();

            isResolving = false;

            // Oyun bitti kontrolü düşen balonlar silindikten SONRA yapılır.
            // Eskiden önce yapılıyordu ve kurtaran bir atışta bile oyun bitiyordu.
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
    nextBubble = randomBoardColor();
    refreshShooterColors();

    if (!popped) {
        checkGameOver();
    }
}


// =====================================================
// NİŞAN AÇISI
// =====================================================

// Çok yatay nişan alınınca ok görünüyor ama atış yapılmıyordu.
// Artık açı sınırlanır: ok neyi gösteriyorsa top oraya gider.
const MIN_AIM_ANGLE = 0.15; // yataydan ~8.5°

function getAimAngle() {
    let angle = Math.atan2(aimY - shooter.y, aimX - shooter.x);

    // Aşağıyı gösteriyorsa en yakın yana çevir
    if (angle > 0) {
        angle = aimX < shooter.x ? -Math.PI + MIN_AIM_ANGLE : -MIN_AIM_ANGLE;
    }

    return Math.max(
        -Math.PI + MIN_AIM_ANGLE,
        Math.min(-MIN_AIM_ANGLE, angle)
    );
}


// =====================================================
// ATEŞ
// =====================================================

const SHOT_SPEED = 18; // topun hızı — artırırsan daha hızlı gider

function shoot() {
    if (shot || gameOver || isResolving) return;

    const angle = getAimAngle();

    shot = {
        x: shooter.x,
        y: shooter.y,
        vx: Math.cos(angle) * SHOT_SPEED,
        vy: Math.sin(angle) * SHOT_SPEED,
        color: shooter.color
    };
}


// =====================================================
// YENİDEN BAŞLAT
// =====================================================

// Eskiden "yenile" yazıyordu ama iPhone'da ana ekrana eklenmiş
// uygulamada yenile düğmesi yok. Artık dokununca yeniden başlar.
function restartGame() {
    gameId++;

    score = 0;
    gameOver = false;
    isResolving = false;
    shot = null;
    particles = [];

    cycleSize = 5;
    missesLeft = 5;

    createBoard();

    shooter.color = randomBoardColor();
    nextBubble = randomBoardColor();
}


// =====================================================
// ÇARPIŞMA
// =====================================================

// true döndürürse top yerleşti
function checkShotCollision() {
    if (!shot) return true;

    // Tavan: en üst sıranın hizası (eskiden ekranın en üstüydü)
    if (shot.y <= TOP_OFFSET) {
        attachShot(null);
        return true;
    }

    let hit = null;
    let hitDistance = Infinity;

    for (const bubble of bubbles) {
        if (bubble.removing) continue;

        const dx = shot.x - bubble.x;
        const dy = shot.y - bubble.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < DIAMETER - 3 && distance < hitDistance) {
            hit = bubble;
            hitDistance = distance;
        }
    }

    if (hit) {
        attachShot(hit);
        return true;
    }

    return false;
}


// =====================================================
// GÜNCELLE
// =====================================================

// step: 60 FPS'e göre geçen kare sayısı.
// Eskiden her şey kare başına hareket ediyordu; 120 Hz ekranlarda
// top ve animasyonlar iki kat hızlı oynuyordu.
function update(step = 1) {
    if (shot && !gameOver) {
        // Topu küçük adımlarla ilerlet ki hızlı karede balonların içinden geçmesin
        const distance = SHOT_SPEED * step;
        const subSteps = Math.max(1, Math.ceil(distance / 6));
        const k = step / subSteps;

        const left = WALL + RADIUS;
        const right = width - WALL - RADIUS;

        for (let i = 0; i < subSteps && shot; i++) {
            shot.x += shot.vx * k;
            shot.y += shot.vy * k;

            // Oyun alanı kenarından seker (eskiden ekran kenarıydı)
            if (shot.x <= left) {
                shot.x = left;
                shot.vx = Math.abs(shot.vx);
            }

            if (shot.x >= right) {
                shot.x = right;
                shot.vx = -Math.abs(shot.vx);
            }

            if (checkShotCollision()) break;
        }
    }

    for (const bubble of bubbles) {
        if (bubble.appear) {
            bubble.scale += 0.12 * step;

            if (bubble.scale >= 1) {
                bubble.scale = 1;
                bubble.appear = false;
            }
        }

        if (bubble.pop) {
            bubble.popTime += 0.12 * step;
            bubble.scale = 1 + bubble.popTime * 1.5;
        }
    }

    const drag = Math.pow(0.97, step);

    for (const particle of particles) {
        particle.x += particle.vx * step;
        particle.y += particle.vy * step;
        particle.vx *= drag;
        particle.vy *= drag;
        particle.vy += 0.08 * step;
        particle.life -= 0.035 * step;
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

    // Ok, topun gerçekten gideceği (sınırlanmış) açıyı gösterir
    const angle = getAimAngle();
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
            "Tekrar oynamak için dokun",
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

// Oyun bittiyse dokunuş/tık yeniden başlatır, değilse atış yapar
function handleTap() {
    if (gameOver) {
        restartGame();
        return;
    }

    shoot();
}

canvas.addEventListener("click", handleTap);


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

        handleTap();
    },
    { passive: false }
);


// =====================================================
// BAŞLAT
// =====================================================

resize();
createBoard();
repositionBubbles();
refreshShooterColors();


// =====================================================
// GAME LOOP
// =====================================================

// Geçen süreye göre güncelle: 60 Hz, 120 Hz fark etmez
let lastFrameTime = 0;

function gameLoop(now) {
    if (!lastFrameTime) lastFrameTime = now;

    // Sekme arka plandayken büyük sıçrama olmasın diye sınırla
    const elapsed = Math.min(now - lastFrameTime, 50);
    lastFrameTime = now;

    update(elapsed / (1000 / 60));
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);