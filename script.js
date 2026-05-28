const gameViewport = document.getElementById('game-viewport');
const sky = document.getElementById('sky');
const ground = document.getElementById('ground-surface');
const canvas = document.getElementById('trail-canvas');
const ctx = canvas.getContext('2d');

const colors = ['#0055ff', '#ff5500', '#00ff55', '#ff0055', '#5500ff', '#aaaa00', '#55aaaa'];

function updateThemeColor() {
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    document.body.style.setProperty('--main-theme-color', randomColor);
}

updateThemeColor();
setInterval(updateThemeColor, 10000);

const TEXTURES = {
    cubes: ['cube1.png', 'cube2.png', 'cube3.png', 'cube4.png', 'cube5.png', 'cube6.png', 'cube7.png', 'cube8.png', 'cube9.png', 'cube10.png'],
    ships: ['ship1.png', 'ship2.png', 'ship3.png', 'ship4.png', 'ship5.png', 'ship6.png', 'ship7.png', 'ship8.png', 'ship9.png', 'ship10.png'],
    ufo: ['ufo1.png', 'ufo2.png', 'ufo3.png', 'ufo4.png', 'ufo5.png', 'ufo6.png', 'ufo7.png', 'ufo8.png', 'ufo9.png', 'ufo10.png'],
    waves: ['wave1.png', 'wave2.png', 'wave3.png', 'wave4.png', 'wave5.png', 'wave6.png', 'wave7.png', 'wave8.png', 'wave9.png', 'wave10.png'],
    swings: ['swing1.png', 'swing2.png', 'swing3.png', 'swing4.png', 'swing5.png', 'swing6.png', 'swing7.png', 'swing8.png', 'swing9.png', 'swing10.png']
};

function getLinkedTexture(index, type, folder) {
    const list = TEXTURES[type];
    const safeIndex = index % list.length;
    return `${folder}/${list[safeIndex]}`;
}

let groundY = window.innerHeight * 0.75;

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    if (ground) {
        const groundRect = ground.getBoundingClientRect();
        groundY = groundRect.top;
    }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

let bgSkyX = 0;
let bgFloorX = 0;
const baseCubeSpeed = 10.5;
const skySpeed = 2.2;
let globalLastTime = performance.now();
let nextSpawnTime = performance.now();
let waveTrails = [];

const crystalShapes = [
    'polygon(50% 0%, 100% 38%, 81% 100%, 19% 100%, 0% 38%)',
    'polygon(50% 0%, 100% 100%, 0% 100%)',
    'polygon(0% 15%, 50% 0%, 100% 15%, 50% 100%)',
    'polygon(25% 0%, 75% 0%, 100% 100%, 0% 100%)',
    'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
];

function globalLoop(time) {
    let dt = (time - globalLastTime) / 16.666;
    if (dt > 3) dt = 3;
    globalLastTime = time;

    bgSkyX -= skySpeed * dt;
    bgFloorX -= baseCubeSpeed * dt;
    if (sky) sky.style.backgroundPositionX = bgSkyX + 'px';
    if (ground) ground.style.backgroundPositionX = bgFloorX + 'px';

    if (time > nextSpawnTime) {
        spawnRandomVehicle();
        nextSpawnTime = time + 400 + Math.random() * 1400;
    }
    updateAndRenderTrails(dt);
    requestAnimationFrame(globalLoop);
}

function spawnRandomVehicle() {
    const rand = Math.random();
    const linkedIndex = Math.floor(Math.random() * 10); 
    if (rand < 0.55) createCube(linkedIndex);
    else if (rand < 0.70) createShip(linkedIndex);
    else if (rand < 0.80) createUFO(linkedIndex);
    else if (rand < 0.90) createWave(linkedIndex);
    else createSwing(linkedIndex);
}

function updateAndRenderTrails(dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = waveTrails.length - 1; i >= 0; i--) {
        const trail = waveTrails[i];
        if (trail.active) {
            if (trail.points.length > 300) trail.points.shift();
        } else {
            let segmentsToRemove = Math.max(1, Math.round(2.5 * dt));
            for (let s = 0; s < segmentsToRemove; s++) if (trail.points.length > 0) trail.points.shift();
        }
        if (trail.points.length > 1) {
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.moveTo(trail.points[0].x, trail.points[0].y);
            for (let j = 1; j < trail.points.length; j++) ctx.lineTo(trail.points[j].x, trail.points[j].y);
            ctx.stroke();
        } else if (!trail.active && trail.points.length <= 1) waveTrails.splice(i, 1);
    }
}

function createCube(index) {
    const cube = document.createElement('div');
    cube.classList.add('gd-cube');
    const renderDiv = document.createElement('div');
    renderDiv.classList.add('cube-render');
    const textureUrl = getLinkedTexture(index, 'cubes', 'Cubes');
    renderDiv.style.backgroundImage = `url('${textureUrl}')`;
    cube.appendChild(renderDiv);
    
    let posX = -100; let posY = 0; let velY = 0; let isJumping = false; let rotation = 0; let trailTimer = 0;
    cube.style.left = posX + 'px';
    gameViewport.appendChild(cube);

    let lastTime = performance.now();
    function update(time) {
        if (!gameViewport.contains(cube)) return;
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        posX += baseCubeSpeed * dt; trailTimer += dt;
        if (!isJumping && Math.random() < 0.015 * dt) { isJumping = true; velY = 14; }
        if (isJumping) {
            velY -= 0.75 * dt; posY += velY * dt; rotation += 7.5 * dt;
            if (posY <= 0) { posY = 0; isJumping = false; rotation = Math.round(rotation / 90) * 90; }
        } else if (trailTimer >= 3) { createTrailParticle(posX + 10, groundY - 15); trailTimer = 0; }
        cube.style.left = posX + 'px';
        cube.style.transform = `translateY(${-posY}px) rotate(${rotation}deg)`;
        if (posX > window.innerWidth + 300) cube.remove(); else requestAnimationFrame(update);
    }
    cube.addEventListener('mousedown', () => { 
        const rect = cube.getBoundingClientRect();
        explode(rect.left + rect.width / 2, rect.top + rect.height / 2, textureUrl, false); 
        cube.remove(); 
    });
    requestAnimationFrame(update);
}

function createSwing(index) {
    const swing = document.createElement('div');
    swing.classList.add('gd-swing');
    const renderDiv = document.createElement('div');
    renderDiv.classList.add('swing-render');
    const textureUrl = getLinkedTexture(index, 'swings', 'SwingCopters');
    renderDiv.style.backgroundImage = `url('${textureUrl}')`;
    swing.appendChild(renderDiv);
    
    let posX = -100; let pY = 40 + Math.random() * (groundY - 150); let velY = 0; let swingGravity = 1; let gravityTimer = 0; let trailTimer = 0; const changeInterval = 10 + Math.random() * 10;
    swing.style.left = posX + 'px'; swing.style.top = pY + 'px'; gameViewport.appendChild(swing);

    let lastTime = performance.now();
    function update(time) {
        if (!gameViewport.contains(swing)) return;
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        posX += baseCubeSpeed * dt; gravityTimer += dt; trailTimer += dt;
        if (gravityTimer >= changeInterval) { swingGravity *= -1; gravityTimer = 0; }
        velY += swingGravity * 0.75 * dt; if (velY > 8.5) velY = 8.5; if (velY < -8.5) velY = -8.5;
        pY += velY * dt;
        if (pY < 40) { pY = 40; swingGravity = 1; velY = 0; }
        if (pY > groundY - 65) { pY = groundY - 65; swingGravity = -1; velY = 0; }
        if (trailTimer >= 3) { createTrailParticle(posX + 10, pY + 20); trailTimer = 0; }
        swing.style.left = posX + 'px'; swing.style.top = pY + 'px'; swing.style.transform = `rotate(${velY * 4}deg)`;
        if (posX > window.innerWidth + 300) swing.remove(); else requestAnimationFrame(update);
    }
    swing.addEventListener('mousedown', () => { 
        const rect = swing.getBoundingClientRect();
        explode(rect.left + rect.width / 2, rect.top + rect.height / 2, textureUrl, false); 
        swing.remove(); 
    });
    requestAnimationFrame(update);
}

function createShip(index) {
    const ship = document.createElement('div');
    ship.classList.add('gd-ship');
    const shipSkin = document.createElement('div');
    shipSkin.classList.add('ship-skin');
    const shipTextureUrl = getLinkedTexture(index, 'ships', 'Ships');
    shipSkin.style.backgroundImage = `url('${shipTextureUrl}')`;
    const shipCube = document.createElement('div');
    shipCube.classList.add('ship-cube');
    shipCube.style.backgroundImage = `url('${getLinkedTexture(index, 'cubes', 'Cubes')}')`;
    ship.appendChild(shipCube); ship.appendChild(shipSkin);
    
    let posX = -100; let pY = 40 + Math.random() * (groundY - 150); let velY = 0; let isHolding = false; let actionTimer = 0; let trailTimer = 0; let holdDuration = 15 + Math.random() * 20;
    ship.style.left = posX + 'px'; ship.style.top = pY + 'px'; gameViewport.appendChild(ship);

    let lastTime = performance.now();
    function update(time) {
        if (!gameViewport.contains(ship)) return;
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        posX += baseCubeSpeed * dt; actionTimer += dt; trailTimer += dt;
        if (actionTimer > holdDuration) { isHolding = !isHolding; actionTimer = 0; holdDuration = 15 + Math.random() * 20; }
        velY += (isHolding ? -0.55 : 0.55) * dt; if (velY > 7) velY = 7; if (velY < -7) velY = -7;
        pY += velY * dt;
        if (pY < 40) { pY = 40; velY = 0; isHolding = false; }
        if (pY > groundY - 50) { pY = groundY - 50; velY = 0; isHolding = true; }
        if (trailTimer >= 3) { createTrailParticle(posX + 15, pY + 30); trailTimer = 0; }
        ship.style.left = posX + 'px'; ship.style.top = pY + 'px'; ship.style.transform = `rotate(${velY * 5}deg)`;
        if (posX > window.innerWidth + 300) ship.remove(); else requestAnimationFrame(update);
    }
    ship.addEventListener('mousedown', () => { 
        const rect = ship.getBoundingClientRect();
        explode(rect.left + rect.width / 2, rect.top + rect.height / 2, shipTextureUrl, false); 
        ship.remove(); 
    });
    requestAnimationFrame(update);
}

function createUFO(index) {
    const ufo = document.createElement('div');
    ufo.classList.add('gd-ufo');
    const ufoSkin = document.createElement('div');
    ufoSkin.classList.add('ufo-skin');
    const ufoTextureUrl = getLinkedTexture(index, 'ufo', 'Ufo');
    ufoSkin.style.backgroundImage = `url('${ufoTextureUrl}')`;
    const ufoCube = document.createElement('div');
    ufoCube.classList.add('ufo-cube');
    ufoCube.style.backgroundImage = `url('${getLinkedTexture(index, 'cubes', 'Cubes')}')`;
    ufo.appendChild(ufoCube); ufo.appendChild(ufoSkin);
    
    let posX = -100; let pY = 40 + Math.random() * (groundY - 150); let velY = 0; let flapTimer = 0; let trailTimer = 0; let nextFlapInterval = 15 + Math.random() * 20;
    ufo.style.left = posX + 'px'; ufo.style.top = pY + 'px'; gameViewport.appendChild(ufo);

    let lastTime = performance.now();
    function update(time) {
        if (!gameViewport.contains(ufo)) return;
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        posX += baseCubeSpeed * dt; flapTimer += dt; trailTimer += dt;
        velY += 0.65 * dt; if (velY > 11) velY = 11;
        if (flapTimer > nextFlapInterval) { velY = -12.5; flapTimer = 0; nextFlapInterval = 12 + Math.random() * 22; }
        pY += velY * dt;
        if (pY < 40) { pY = 40; velY = 2; }
        if (pY > groundY - 70) { pY = groundY - 70; velY = -12.5; flapTimer = 0; }
        if (trailTimer >= 3) { createTrailParticle(posX + 15, pY + 30); trailTimer = 0; }
        ufo.style.left = posX + 'px'; ufo.style.top = pY + 'px'; ufo.style.transform = `rotate(${velY * 2.5}deg)`;
        if (posX > window.innerWidth + 300) ufo.remove(); else requestAnimationFrame(update);
    }
    ufo.addEventListener('mousedown', () => { 
        const rect = ufo.getBoundingClientRect();
        explode(rect.left + rect.width / 2, rect.top + rect.height / 2, ufoTextureUrl, false); 
        ufo.remove(); 
    });
    requestAnimationFrame(update);
}

function createWave(index) {
    const wave = document.createElement('div');
    wave.classList.add('gd-wave');
    const renderDiv = document.createElement('div');
    renderDiv.classList.add('wave-render');
    const waveTextureUrl = getLinkedTexture(index, 'waves', 'Waves');
    renderDiv.style.backgroundImage = `url('${waveTextureUrl}')`;
    wave.appendChild(renderDiv);
    
    let posX = -100; let pY = 40 + Math.random() * (groundY - 150); let waveDirection = 1; let actionTimer = 0; let nextActionInterval = 12 + Math.random() * 15;
    const trailData = { active: true, points: [] }; waveTrails.push(trailData);
    wave.style.left = posX + 'px'; wave.style.top = pY + 'px'; gameViewport.appendChild(wave);

    let lastTime = performance.now();
    function update(time) {
        if (!gameViewport.contains(wave)) { trailData.active = false; return; }
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        posX += baseCubeSpeed * dt; actionTimer += dt;
        if (actionTimer > nextActionInterval) { waveDirection *= -1; actionTimer = 0; nextActionInterval = 10 + Math.random() * 20; }
        pY += waveDirection * baseCubeSpeed * dt;
        if (pY < 40) { pY = 40; waveDirection = 1; actionTimer = 0; }
        if (pY > groundY - 45) { pY = groundY - 45; waveDirection = -1; actionTimer = 0; }
        trailData.points.push({ x: posX + 22, y: pY + 22 });
        wave.style.left = posX + 'px'; wave.style.top = pY + 'px'; wave.style.transform = `rotate(${waveDirection === 1 ? 45 : -45}deg)`;
        if (posX > window.innerWidth + 300) { trailData.active = false; wave.remove(); } else requestAnimationFrame(update);
    }
    wave.addEventListener('mousedown', () => {
        trailData.active = false;
        const index = waveTrails.indexOf(trailData);
        if (index > -1) waveTrails.splice(index, 1);
        const rect = wave.getBoundingClientRect();
        explode(rect.left + rect.width / 2, rect.top + rect.height / 2, waveTextureUrl, false);
        wave.remove();
    });
    requestAnimationFrame(update);
}

function createTrailParticle(x, y) {
    const p = document.createElement('div');
    p.classList.add('trail-particle');
    p.style.left = x + 'px'; p.style.top = (y + (Math.random() * 16 - 8)) + 'px';
    gameViewport.appendChild(p);
    let opacity = 0.5; let scale = 1; let lastTime = performance.now();
    function updateTrail(time) {
        let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
        opacity -= 0.03 * dt; scale -= 0.05 * dt; p.style.opacity = opacity; p.style.transform = `rotate(45deg) scale(${scale})`;
        if (opacity <= 0 || scale <= 0) p.remove(); else requestAnimationFrame(updateTrail);
    }
    requestAnimationFrame(updateTrail);
}

function explode(x, y, textureUrl, isPlainWhite) {
    const audio = new Audio('destroy.mp3'); audio.play();
    const pCount = 20;
    for (let i = 0; i < pCount; i++) {
        const p = document.createElement('div');
        p.classList.add('explode-particle');
        p.style.left = x + 'px'; p.style.top = y + 'px'; gameViewport.appendChild(p);
        const angle = Math.random() * Math.PI * 2;
        const velocity = 4 + Math.random() * 7;
        let velX = Math.cos(angle) * velocity; let velY = Math.sin(angle) * velocity - 3;
        let pX = x; let pY = y; let opacity = 0.7; let lastTime = performance.now();
        function updateParticle(time) {
            let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
            velY += 0.25 * dt; pX += velX * dt; pY += velY * dt; opacity -= 0.025 * dt;
            p.style.left = pX + 'px'; p.style.top = pY + 'px'; p.style.opacity = opacity;
            if (opacity <= 0 || pY > window.innerHeight) p.remove(); else requestAnimationFrame(updateParticle);
        }
        requestAnimationFrame(updateParticle);
    }
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            const shrapnel = document.createElement('div');
            shrapnel.classList.add('explode-shrapnel');
            if (isPlainWhite) shrapnel.style.backgroundColor = '#ffffff';
            else {
                shrapnel.style.backgroundImage = `url('${textureUrl}')`;
                shrapnel.style.backgroundSize = '60px 60px';
                shrapnel.style.backgroundPosition = `-${c * 20}px -${r * 20}px`;
            }
            shrapnel.style.clipPath = crystalShapes[Math.floor(Math.random() * crystalShapes.length)];
            let pX = x + (c * 20) - 30; let pY = y + (r * 20) - 30;
            shrapnel.style.left = pX + 'px'; shrapnel.style.top = pY + 'px'; 
            shrapnel.style.opacity = '1'; 
            gameViewport.appendChild(shrapnel);
            let velX = (c - 1) * (4 + Math.random() * 5) + (Math.random() * 8 - 4);
            let velY = (r - 1) * (4 + Math.random() * 5) - (6 + Math.random() * 6);
            if (c === 1 && r === 1) { velX = Math.random() * 8 - 4; velY = -(7 + Math.random() * 5); }
            let rotation = Math.random() * 360; let rotSpeed = (Math.random() * 24 - 12); 
            let opacity = 1; 
            let lastTime = performance.now();
            function updateShrapnel(time) {
                let dt = (time - lastTime) / 16.666; if (dt > 3) dt = 3; lastTime = time;
                velY += 0.65 * dt; pX += velX * dt; pY += velY * dt; rotation += rotSpeed * dt; opacity -= 0.01 * dt;
                if (pY >= groundY - 18) { pY = groundY - 18; velY = -velY * 0.55; velX *= 0.75; rotSpeed *= -0.7; }
                shrapnel.style.left = pX + 'px'; shrapnel.style.top = pY + 'px'; shrapnel.style.opacity = opacity; shrapnel.style.transform = `rotate(${rotation}deg)`;
                if (opacity <= 0 || pY > window.innerHeight + 50) shrapnel.remove(); else requestAnimationFrame(updateShrapnel);
            }
            requestAnimationFrame(updateShrapnel);
        }
    }
}

requestAnimationFrame(globalLoop);
