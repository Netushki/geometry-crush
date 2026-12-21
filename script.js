(() => {
    'use strict';
    const viewport = document.getElementById('game-viewport');
    const effects = document.getElementById('trail-canvas');
    const ctx = effects.getContext('2d');
    const status = document.getElementById('game-status');
    const sky = document.getElementById('sky');
    const ground = document.getElementById('ground-surface');
    const interactionToggle = document.getElementById('interaction-toggle');
    const musicToggle = document.getElementById('music-toggle');
    const totalCount = document.getElementById('total-count');
    const comboCount = document.getElementById('combo-count');
    const manifest = window.GD_ASSETS;
    const TOTAL_KEY = 'geometry-crush.total-destroyed';
    const MAX_PARTICLES = 320;
    const COMBO_POPUP_DURATION = 1.1;
    const MENU_VIEW_HEIGHT = 320;
    const MINI_CHANCE = 0.1;
    const INPUT_INTERVAL = 0.25;
    const SIMULATION_HZ = 240;
    const SIMULATION_STEP = 1 / SIMULATION_HZ;
    const INPUT_TICKS = Math.round(INPUT_INTERVAL * SIMULATION_HZ);
    const THEME_TICKS = 5 * SIMULATION_HZ;
    const SPEED_PROFILES = [
        { until: 0.2, speed: 1.3, stride: 6.000002, jump: 11.230032, gravity: 0.961199, animation: 1.3 },
        { until: 0.4, speed: 1.1, stride: 5.870002, jump: 11.420032, gravity: 0.957199, animation: 1.15 },
        { until: 0.6, speed: 0.7, stride: 5.980002, jump: 10.620032, gravity: 0.940199, animation: 0.9 },
        { until: 0.65, speed: 1.6, stride: 6.000002, jump: 11.230032, gravity: 0.961199, animation: 1.5 },
        { until: 1, speed: 0.9, stride: 5.770001888275146, jump: 11.18003177642822, gravity: 0.9581990242004395, animation: 1 },
    ];
    const NORMAL_PROFILE = SPEED_PROFILES[4];
    const GROUND_SPEED = NORMAL_PROFILE.speed * NORMAL_PROFILE.stride * 60;
    const ICON_SCALE = 0.75;
    const random = (min, max) => min + Math.random() * (max - min);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
    const themeColors = ['#0055ff', '#ff5500', '#00bb55', '#dd0055', '#5500ff', '#aaaa00', '#229999'];
    const playerColors = ['#00aaff', '#55ff00', '#ffdd00', '#ff5500', '#ff3399', '#aa66ff', '#00ffcc', '#ffffff'];
    const sizes = { cube: 60, ship: 78, ball: 60, ufo: 80, wave: 47, robot: 68, spider: 72, swing: 62 };
    const groundForms = new Set(['cube', 'ball', 'robot', 'spider']);
    const animationGround = new WeakMap();
    const actors = [], fragments = [], particles = [], trails = [], blade = [], comboPopups = [];
    let renderer, width = 0, height = 0, scale = 1, groundY = 0;
    let cssWidth = 0, cssHeight = 0, dpr = 1;
    let menuUnitPx = 1.5;
    let lastTime = performance.now(), gameTime = 0, accumulator = 0, simulationTick = 0;
    let nextInputTick = INPUT_TICKS, nextThemeTick = THEME_TICKS;
    let previousMenuType = 'wave';
    let pointer = null, ready = false, recoveringContext = false;
    let interactionMode = 'tap', bladePoint = null;
    let totalDestroyed = readTotal(), combo = 0;
    let musicEnabled = false, musicRequest = 0;
    let lastSound = -Infinity, audioIndex = 0;
    const menuMusic = new Audio('assets/audio/menuLoop.mp3');
    menuMusic.loop = true;
    menuMusic.preload = 'none';
    menuMusic.volume = 0.4;
    const audioPool = Array.from({ length: 6 }, () => {
        const audio = new Audio('destroy.mp3');
        audio.preload = 'auto';
        audio.volume = 0.3;
        return audio;
    });

    function readTotal() {
        try {
            const value = Number(localStorage.getItem(TOTAL_KEY));
            return Number.isSafeInteger(value) && value >= 0 ? value : 0;
        } catch { return 0; }
    }

    function updateScore() {
        totalCount.textContent = totalDestroyed.toLocaleString('en-US');
        comboCount.textContent = combo.toLocaleString('en-US');
    }

    function recordKill(actor) {
        totalDestroyed = Math.min(Number.MAX_SAFE_INTEGER, Math.max(totalDestroyed, readTotal()) + 1);
        combo = Math.min(Number.MAX_SAFE_INTEGER, combo + 1);
        try { localStorage.setItem(TOTAL_KEY, String(totalDestroyed)); } catch {}
        updateScore();
        if (combo % 10 === 0) {
            const top = actor.icon.parts ? actor.hitBounds?.[1] ?? -actor.halfHeight
                : -Math.abs(Math.sin(actor.rotation)) * actor.halfWidth - Math.abs(Math.cos(actor.rotation)) * actor.halfHeight;
            comboPopups.push({ x: actor.x, y: Math.max(40 / scale, actor.y + top - 12 / scale),
                text: `${combo} combo`, life: COMBO_POPUP_DURATION });
            if (comboPopups.length > 16) comboPopups.shift();
        }
    }

    function updateMusicButton() {
        musicToggle.setAttribute('aria-pressed', String(musicEnabled));
        musicToggle.setAttribute('aria-label', musicEnabled ? 'Turn music off' : 'Turn music on');
        musicToggle.querySelector('.music-off').style.display = musicEnabled ? 'none' : '';
    }

    function syncMusic() {
        const request = ++musicRequest;
        if (!musicEnabled || document.hidden) { menuMusic.pause(); return; }
        menuMusic.play().catch(() => {
            if (request !== musicRequest) return;
            musicEnabled = false;
            updateMusicButton();
        });
    }

    interactionToggle.addEventListener('click', () => {
        cancelPointer();
        interactionMode = interactionMode === 'tap' ? 'slice' : 'tap';
        const slicing = interactionMode === 'slice';
        interactionToggle.setAttribute('aria-pressed', String(slicing));
        interactionToggle.setAttribute('aria-label', slicing ? 'Switch to tap mode' : 'Switch to slice mode');
        interactionToggle.querySelector('.tap-icon').toggleAttribute('hidden', slicing);
        interactionToggle.querySelector('.slice-icon').toggleAttribute('hidden', !slicing);
        viewport.classList.toggle('is-slicing', slicing);
    });
    musicToggle.addEventListener('click', () => {
        cancelPointer();
        musicEnabled = !musicEnabled;
        updateMusicButton();
        syncMusic();
    });
    window.addEventListener('storage', event => {
        if (event.key !== TOTAL_KEY) return;
        totalDestroyed = Math.max(totalDestroyed, readTotal());
        updateScore();
    });

    function randomPalette() {
        const primary = pick(playerColors);
        return { primary, secondary: pick(playerColors.filter(color => color !== primary)) };
    }

    function randomForm() {
        const chance = Math.random();
        for (const [type, cutoff] of [['ship', 0.12], ['ball', 0.24], ['ufo', 0.36], ['wave', 0.48],
            ['robot', 0.6], ['spider', 0.7], ['swing', 0.8]]) {
            if (chance < cutoff && type !== previousMenuType) return type;
        }
        return 'cube';
    }

    function randomSpeed() {
        const chance = Math.random();
        return SPEED_PROFILES.find(profile => chance < profile.until) || NORMAL_PROFILE;
    }

    function playDestroy() {
        const now = performance.now();
        if (now - lastSound < 45) return;
        lastSound = now;
        const audio = audioPool[audioIndex++ % audioPool.length];
        audio.currentTime = 0;
        audio.play().catch(() => {});
    }

    function cancelPointer() {
        const id = pointer?.id;
        pointer = null;
        bladePoint = null;
        blade.length = 0;
        if (id !== undefined && viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id);
    }

    function resize() {
        const rect = viewport.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const oldWidth = width, oldGround = groundY, oldUnit = menuUnitPx / scale;
        cssWidth = rect.width;
        cssHeight = rect.height;
        scale = Math.min(cssHeight / 720, cssWidth / 520);
        menuUnitPx = cssHeight / MENU_VIEW_HEIGHT;
        width = cssWidth / scale;
        height = cssHeight / scale;
        groundY = height * 0.75;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (oldWidth) {
            const sx = width / oldWidth, sy = groundY / oldGround;
            for (const actor of [...actors, ...fragments]) {
                actor.x *= sx;
                actor.y *= sy;
                if (!actor.fragment) {
                    actor.vy *= menuUnitPx / scale / oldUnit;
                    actor.lift *= menuUnitPx / scale / oldUnit;
                }
                if (!actor.fragment && groundForms.has(actor.type)) actor.y = groundY - actor.halfHeight - actor.lift;
                if (!actor.fragment) actor.y = clamp(actor.y, actor.halfHeight + 12, groundY - actor.halfHeight);
            }
            for (const particle of particles) { particle.x *= sx; particle.y *= sy; }
            for (const popup of comboPopups) { popup.x *= sx; popup.y *= sy; }
            for (const trail of trails) for (const point of trail.points) { point.x *= sx; point.y *= sy; }
        }
        blade.length = 0;
        cancelPointer();
        effects.width = Math.round(cssWidth * dpr);
        effects.height = Math.round(cssHeight * dpr);
        ctx.setTransform(effects.width / width, 0, 0, effects.height / height, 0, 0);
        renderer?.resize(cssWidth, cssHeight, dpr, width, height);
    }

    function spawn(type, x) {
        if (!Object.hasOwn(sizes, type) || !manifest?.forms[type]?.length) return null;
        const icon = pick(manifest.forms[type]);
        const mini = Math.random() < MINI_CHANCE;
        const profile = randomSpeed();
        const size = sizes[type] * ICON_SCALE * (mini ? 0.6 : 1);
        const actor = {
            type, icon, size, mini,
            palette: randomPalette(),
            cube: pick(manifest.forms.cube),
            halfWidth: size * icon.size[0] / 200,
            halfHeight: size * icon.size[1] / 200,
            x, y: 0,
            rotation: 0, vy: 0, lift: 0,
            direction: 1,
            holding: false, speed: profile.speed, profile,
            boostTime: 0, robotBoost: false, boostLocked: false,
            dust: 0,
            animationTime: random(0, 0.5),
            animationClip: type === 'robot' || type === 'spider' ? 'run' : null,
        };
        actor.y = groundY - actor.halfHeight;
        if (type === 'wave') {
            actor.trail = { points: [], active: true, color: actor.palette.secondary, mini };
            trails.push(actor.trail);
        }
        actors.push(actor);
        return actor;
    }

    function spawnMenuActor() {
        if (actors.length) return;
        const type = randomForm();
        spawn(type, -random(100, 600) * menuUnitPx / scale);
        previousMenuType = type;
    }

    function updateMenuInput(actor) {
        const altitude = (groundY - actor.y - actor.halfHeight) * scale / menuUnitPx;
        let probability = 0.2;
        if (actor.type === 'ball' || actor.type === 'spider') probability = -1;
        else if (actor.type === 'ship') probability = altitude < 100 ? 0.3 : 0;
        else if (actor.type === 'ufo') probability = altitude < 200 ? 0.4 : 0;
        else if (actor.type === 'wave') probability = altitude < 75 ? 1 : actor.y * scale / menuUnitPx < 75 ? 0 : 0.5;
        else if (actor.type === 'swing') probability = actor.direction === -1 ? (altitude > 120 ? 0.9 : 0) : (altitude < 60 ? 0.9 : 0);
        const wasHolding = actor.holding;
        const grounded = actor.lift <= 0;
        actor.holding = Math.random() < probability && (grounded || !groundForms.has(actor.type));
        if (actor.type === 'ufo' && actor.holding && !wasHolding) actor.vy = 7 * 54 * menuUnitPx / scale * (actor.mini ? 0.85 * 8 / 7 : 1);
        if (actor.type === 'swing' && actor.holding && !wasHolding) actor.direction *= -1;
        if (actor.type === 'wave') actor.direction = actor.holding ? -1 : 1;
    }

    function addParticle(x, y, vx, vy, life, size, color, gravity = 500) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        particles.push({ x, y, vx, vy, life, maxLife: life, size, color, gravity, rotation: random(0, Math.PI) });
    }

    function updateActor(actor, dt) {
        advanceActor(actor, dt);
        if (actor.icon.parts) {
            const clip = actor.type === 'robot' && actor.lift > 0 ? (actor.vy > 0 ? 'jump_loop' : 'fall_loop') : 'run';
            if (clip !== actor.animationClip) {
                actor.animationClip = clip;
                actor.animationTime = 0;
            } else actor.animationTime += dt;
        }
    }

    function advanceActor(actor, dt) {
        const unit = menuUnitPx / scale;
        const speed = actor.profile.stride * actor.speed * 60 * unit;
        actor.x += speed * dt;
        const top = actor.halfHeight + 16, bottom = groundY - actor.halfHeight;
        if (groundForms.has(actor.type)) {
            if (actor.type === 'ball' || actor.type === 'spider') {
                actor.lift = 0;
                actor.vy = 0;
                if (actor.type === 'ball') actor.rotation += speed / Math.max(1, actor.halfHeight) * dt;
                else actor.rotation = 0;
            } else {
                const robot = actor.type === 'robot';
                if (actor.holding && actor.lift === 0) {
                    actor.vy = actor.profile.jump * 54 * unit * (actor.mini ? 0.8 : 1) * (robot ? 0.5 : 1);
                    actor.boostTime = 0;
                    actor.boostLocked = false;
                }
                if (robot && actor.lift > 0 && !actor.holding) actor.boostLocked = true;
                actor.robotBoost = robot && actor.holding && !actor.boostLocked && actor.vy > 0 && actor.boostTime < 1.5 / 5.4;
                if (actor.robotBoost) actor.boostTime += dt;
                else actor.vy = Math.max(-15 * 54 * unit, actor.vy - actor.profile.gravity * 54 * 54 * unit * (robot ? 0.9 : 1) * dt);
                actor.lift = clamp(actor.lift + actor.vy * dt, 0, Math.max(0, bottom - top));
                if (actor.lift === 0) {
                    actor.vy = 0;
                    actor.robotBoost = false;
                    if (!robot) actor.rotation = Math.round(actor.rotation / (Math.PI / 2)) * (Math.PI / 2);
                } else if (!robot) actor.rotation += 7 * dt;
            }
            actor.y = bottom - actor.lift;
        } else if (actor.type === 'wave') {
            const slope = actor.mini ? 2 : 1;
            const angle = Math.atan(slope);
            const waveHalfHeight = Math.sin(angle) * actor.halfWidth + Math.cos(angle) * actor.halfHeight;
            const waveTop = waveHalfHeight + 16, waveBottom = groundY - waveHalfHeight;
            actor.y += actor.direction * speed * slope * dt;
            actor.y = clamp(actor.y, waveTop, waveBottom);
            actor.rotation = actor.direction * angle;
            actor.trail.points.push({ x: actor.x - actor.size * 0.2, y: actor.y, life: 0.85 });
        } else {
            const miniFactor = actor.mini ? 0.85 : 1;
            if (actor.type === 'ufo') actor.vy += 0.95819902 * 54 * 54 * unit * 0.58 / miniFactor * dt;
            else if (actor.type === 'swing') actor.vy += actor.direction * 0.95819902 * 54 * 54 * unit * (actor.mini ? 0.6 : 0.4) * dt;
            else actor.vy += (actor.holding ? -1 : 0.8) * 0.95819902 * 54 * 54 * unit * 0.4 / miniFactor * dt;
            actor.vy = clamp(actor.vy, -8 * 54 * unit / miniFactor, 8 * 54 * unit / miniFactor);
            actor.y += actor.vy * dt;
            if (actor.y <= top) { actor.y = top; actor.vy = 0; actor.holding = false; }
            if (actor.y >= bottom) { actor.y = bottom; actor.vy = 0; }
            actor.rotation = actor.vy * (actor.type === 'ufo' ? 0.0007 : 0.0014);
        }
        actor.dust += dt;
        if (actor.dust > 0.055 && actor.type !== 'wave') {
            actor.dust = 0;
            addParticle(actor.x - actor.halfWidth, groundForms.has(actor.type) ? actor.y + actor.halfHeight - 4 : actor.y,
                -45, random(-15, 15), 0.28, random(4, 8) * (actor.mini ? 0.6 : 1), actor.palette.secondary, 0);
            if (actor.robotBoost) addParticle(actor.x, actor.y + actor.halfHeight, random(-30, 30), random(120, 240), 0.18,
                actor.mini ? 3 : 5, '#ffb733', 0);
        }
    }

    function localPoint(actor, point) {
        const dx = point.x - actor.x, dy = point.y - actor.y;
        const c = Math.cos(actor.rotation), s = Math.sin(actor.rotation);
        return { x: dx * c + dy * s, y: -dx * s + dy * c };
    }

    function intersects(actor, from, to) {
        if (actor.missed) return false;
        if (actor.icon.parts) drawAnimatedActor(actor, false);
        const a = localPoint(actor, from), b = localPoint(actor, to);
        let low = 0, high = 1;
        const bounds = actor.hitBounds || [-actor.halfWidth, -actor.halfHeight, actor.halfWidth, actor.halfHeight];
        const centerX = (bounds[0] + bounds[2]) / 2, centerY = (bounds[1] + bounds[3]) / 2;
        a.x -= centerX; b.x -= centerX;
        a.y -= centerY; b.y -= centerY;
        const hw = (bounds[2] - bounds[0]) / 2 + 5, hh = (bounds[3] - bounds[1]) / 2 + 5;
        for (const [origin, delta, extent] of [[a.x, b.x - a.x, hw], [a.y, b.y - a.y, hh]]) {
            if (Math.abs(delta) < 0.00001) { if (Math.abs(origin) > extent) return false; }
            else {
                let enter = (-extent - origin) / delta, exit = (extent - origin) / delta;
                if (enter > exit) [enter, exit] = [exit, enter];
                low = Math.max(low, enter);
                high = Math.min(high, exit);
                if (low > high) return false;
            }
        }
        return true;
    }

    function destroy(actor, from, to, sliced) {
        const index = actors.indexOf(actor);
        if (index === -1 || actor.missed) return;
        actors.splice(index, 1);
        recordKill(actor);
        if (actor.trail) {
            actor.trail.active = false;
            if (!sliced) actor.trail.points.length = 0;
        }
        playDestroy();
        if (sliced) {
            const a = localPoint(actor, from), b = localPoint(actor, to);
            let dx = b.x - a.x, dy = b.y - a.y;
            if (Math.hypot(dx, dy) < 1) { dx = actor.size; dy = -actor.size * 0.5; }
            const length = Math.hypot(dx, dy), nx = -dy / length, ny = dx / length;
            const distance = clamp(nx * a.x + ny * a.y, -actor.size * 0.28, actor.size * 0.28);
            const c = Math.cos(actor.rotation), s = Math.sin(actor.rotation);
            const worldNX = nx * c - ny * s, worldNY = nx * s + ny * c;
            for (const side of [-1, 1]) {
                fragments.push({ ...actor, fragment: true, cut: [nx, ny, distance], side,
                    x: actor.x + worldNX * side * 2, y: actor.y + worldNY * side * 2,
                    vx: worldNX * side * 140 + 60, vy: worldNY * side * 140 - 210,
                    spin: side * random(1.5, 4), life: 0.8, opacity: 1 });
            }
        } else {
            const bounds = actor.hitBounds || [-actor.halfWidth, -actor.halfHeight, actor.halfWidth, actor.halfHeight];
            const cellW = (bounds[2] - bounds[0]) / 3, cellH = (bounds[3] - bounds[1]) / 3;
            for (let r = 0; r < 3; r++) {
                for (let c = 0; c < 3; c++) {
                    fragments.push({ ...actor, fragment: true,
                        shard: { rect: [bounds[0] + c * cellW, bounds[1] + r * cellH, cellW, cellH], shape: Math.floor(random(0, 5)) },
                        vx: (c - 1) * random(240, 540) + random(-120, 120),
                        vy: (r - 1) * random(240, 540) - random(360, 720),
                        spin: random(-12, 12), life: 1.65, opacity: 1 });
                }
            }
        }
        if (fragments.length > 180) fragments.splice(0, fragments.length - 180);
        for (let i = 0; i < (sliced ? 12 : 22); i++) {
            const angle = random(0, Math.PI * 2), speed = random(80, 330);
            addParticle(actor.x, actor.y, Math.cos(angle) * speed, Math.sin(angle) * speed - 100,
                random(0.25, 0.65), random(3, 8) * (actor.mini ? 0.6 : 1),
                !sliced || i % 3 === 0 ? '#ffffff' : i % 2 ? actor.palette.primary : actor.palette.secondary);
        }
    }

    function sliceSegment(from, to) {
        for (const actor of [...actors]) if (intersects(actor, from, to)) destroy(actor, from, to, true);
    }

    function toWorld(event) {
        const rect = viewport.getBoundingClientRect();
        return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    }

    function moveBlade(point, time) {
        if (!bladePoint) blade.length = 0;
        sliceSegment(bladePoint || point, point);
        bladePoint = point;
        blade.push({ ...point, time });
        if (blade.length > 100) blade.shift();
    }

    function overControls(event) {
        return Boolean(document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-game-ui]'));
    }

    viewport.addEventListener('pointerdown', event => {
        if (overControls(event) || !ready || event.button !== 0 || !event.isPrimary || pointer) return;
        event.preventDefault();
        const point = toWorld(event);
        pointer = { id: event.pointerId };
        viewport.setPointerCapture(event.pointerId);
        if (interactionMode === 'slice') {
            bladePoint = null;
            moveBlade(point, performance.now());
        } else {
            const actor = [...actors].reverse().find(actor => intersects(actor, point, point));
            if (actor) destroy(actor, point, point, false);
        }
    });

    function movePointer(event) {
        if (!ready || interactionMode !== 'slice' || !event.isPrimary || (pointer && pointer.id !== event.pointerId)) return;
        if (event.pointerType === 'touch' && !pointer) return;
        if (overControls(event)) { bladePoint = null; return; }
        const samples = event.getCoalescedEvents?.() || [];
        for (const sample of samples.length ? samples : [event]) {
            const point = toWorld(sample);
            if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) { bladePoint = null; continue; }
            moveBlade(point, performance.now());
        }
    }
    viewport.addEventListener('pointermove', movePointer);
    viewport.addEventListener('pointerup', event => {
        if (!pointer || pointer.id !== event.pointerId) return;
        movePointer(event);
        cancelPointer();
    });
    viewport.addEventListener('pointercancel', cancelPointer);
    viewport.addEventListener('lostpointercapture', cancelPointer);
    viewport.addEventListener('pointerleave', () => { if (!pointer) bladePoint = null; });
    viewport.addEventListener('contextmenu', event => event.preventDefault());
    window.addEventListener('blur', cancelPointer);
    document.addEventListener('visibilitychange', () => {
        cancelPointer();
        lastTime = document.hidden ? null : performance.now();
        accumulator = 0;
        blade.length = 0;
        syncMusic();
    });
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    new ResizeObserver(resize).observe(viewport);

    function getAnimationGround(icon, frames) {
        if (animationGround.has(icon)) return animationGround.get(icon);
        let bottom = -Infinity;
        for (let frameIndex = 0; frameIndex < frames.length; frameIndex++) {
            const frame = frames[frameIndex], next = frames[(frameIndex + 1) % frames.length];
            for (let sample = 0; sample < 8; sample++) {
                const mix = sample / 8;
                const lerp = (a, b) => a + (b - a) * mix;
                for (let i = 0; i < frame.length; i++) {
                    const pose = frame[i], nextPose = next[i], part = icon.parts[pose.part];
                    if (!part) continue;
                    const delta = ((nextPose.rotation - pose.rotation + 540) % 360) - 180;
                    const rotation = (pose.rotation + delta * mix) * Math.PI / 180;
                    const sx = lerp(pose.scale[0], nextPose.scale[0]) * (pose.flipped[0] ? -1 : 1);
                    const sy = lerp(pose.scale[1], nextPose.scale[1]) * (pose.flipped[1] ? -1 : 1);
                    const y = -lerp(pose.pos[1], nextPose.pos[1]) * 2;
                    const [left, top, right, base] = part.bounds;
                    for (const [px, py] of part.hull || [[left, top], [right, top], [left, base], [right, base]]) {
                        bottom = Math.max(bottom, y + px * sx * Math.sin(rotation) + py * sy * Math.cos(rotation));
                    }
                }
            }
        }
        animationGround.set(icon, bottom);
        return bottom;
    }

    function drawAnimatedActor(actor, draw = true) {
        const animation = manifest.animations[actor.type];
        const name = actor.animationClip || 'run';
        const clip = animation.clips[name];
        const miniRate = actor.mini ? 0.85 : 1;
        const spiderRate = actor.type === 'spider' && actor.speed >= 1.1 ? 1.1 : 1;
        const clock = actor.animationTime * actor.profile.animation * 1000 / (clip.info.duration * miniRate * spiderRate);
        const frameIndex = Math.floor(clock) % clip.frames.length;
        const frame = clip.frames[frameIndex], next = clip.frames[(frameIndex + 1) % clip.frames.length];
        const mix = clock % 1;
        actor.animationClip = name;
        const bounds = actor.icon.bounds;
        const unit = actor.size / Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
        const centerX = (bounds[0] + bounds[2]) / 2 * unit;
        const centerY = (bounds[1] + bounds[3]) / 2 * unit;
        const lerp = (a, b) => a + (b - a) * mix;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const parts = frame.map((pose, i) => {
            const nextPose = next[i];
            const icon = actor.icon.parts[pose.part];
            if (!icon) return null;
            const b = icon.bounds;
            const delta = ((nextPose.rotation - pose.rotation + 540) % 360) - 180;
            const rotation = (pose.rotation + delta * mix) * Math.PI / 180;
            const part = {
                icon, x: lerp(pose.pos[0], nextPose.pos[0]) * 2 * unit - centerX,
                y: -lerp(pose.pos[1], nextPose.pos[1]) * 2 * unit - centerY,
                sx: lerp(pose.scale[0], nextPose.scale[0]) * (pose.flipped[0] ? -1 : 1),
                sy: lerp(pose.scale[1], nextPose.scale[1]) * (pose.flipped[1] ? -1 : 1),
                cos: Math.cos(rotation), sin: Math.sin(rotation), rotation, z: pose.z,
                brightness: (animation.tints[i] ?? 255) / 255,
                posePart: pose.part, points: [],
                offsetX: (b[0] + b[2]) / 2 * unit, offsetY: (b[1] + b[3]) / 2 * unit,
                size: Math.max(b[2] - b[0], b[3] - b[1]) * unit,
            };
            for (const [px, py] of icon.hull || [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
                const x = px * unit * part.sx, y = py * unit * part.sy;
                const rx = part.x + x * part.cos - y * part.sin;
                const ry = part.y + x * part.sin + y * part.cos;
                part.points.push([rx, ry]);
                minX = Math.min(minX, rx); maxX = Math.max(maxX, rx);
                minY = Math.min(minY, ry); maxY = Math.max(maxY, ry);
            }
            return part;
        }).filter(Boolean);
        const shiftY = actor.halfHeight - (getAnimationGround(actor.icon, animation.clips.run.frames) * unit - centerY);
        for (const part of parts) {
            part.y += shiftY;
            for (const point of part.points) point[1] += shiftY;
        }
        if (actor.lift <= 0) {
            const body = parts.find(part => part.posePart === 1);
            const legs = parts.filter(part => part.posePart !== 1);
            if (body && legs.length) {
                const footBottom = Math.max(...legs.flatMap(part => part.points.map(point => point[1])));
                const stretch = (actor.halfHeight - body.y) / Math.max(0.001, footBottom - body.y);
                for (const part of legs) {
                    part.y = body.y + (part.y - body.y) * stretch;
                    part.verticalScale = stretch;
                    for (const point of part.points) point[1] = body.y + (point[1] - body.y) * stretch;
                }
            }
        }
        minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
        for (const part of parts) {
            for (const [x, y] of part.points) {
                minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                minY = Math.min(minY, y); maxY = Math.max(maxY, y);
            }
        }
        actor.hitBounds = [minX, minY, maxX, maxY];
        for (const part of parts.sort((a, b) => a.z - b.z)) {
            if (draw) renderer.draw(part.icon, actor, part.offsetX, part.offsetY, part.size, part);
        }
    }

    function drawActor(actor) {
        const ratio = actor.size / sizes[actor.type];
        if (actor.type === 'ship') renderer.draw(actor.cube, actor, -3 * ratio, -17 * ratio, 27 * ratio);
        if (actor.type === 'ufo') renderer.draw(actor.cube, actor, 0, -8 * ratio, 26 * ratio);
        if (actor.icon.parts) drawAnimatedActor(actor);
        else renderer.draw(actor.icon, actor);
    }

    function updateEffects(dt) {
        for (let i = comboPopups.length - 1; i >= 0; i--) {
            const popup = comboPopups[i];
            popup.life -= dt;
            if (popup.life <= 0) { comboPopups.splice(i, 1); continue; }
            popup.y -= 72 / scale * dt;
        }
        for (let i = trails.length - 1; i >= 0; i--) {
            const trail = trails[i];
            for (const point of trail.points) point.life -= dt;
            while (trail.points.length && trail.points[0].life <= 0) trail.points.shift();
            if (!trail.active && !trail.points.length) trails.splice(i, 1);
        }
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) { particles.splice(i, 1); continue; }
            p.vy += p.gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    function drawEffects(now) {
        ctx.clearRect(0, 0, width, height);
        for (const trail of trails) {
            if (trail.points.length > 1) {
                ctx.beginPath();
                trail.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
                ctx.lineWidth = trail.mini ? 2.4 : 4;
                ctx.lineJoin = 'round';
                ctx.strokeStyle = trail.color;
                ctx.globalAlpha = trail.active ? 0.7 : Math.min(0.7, trail.points.at(-1).life);
                ctx.stroke();
            }
        }
        for (const p of particles) {
            ctx.globalAlpha = Math.min(1, p.life / p.maxLife) * 0.85;
            ctx.fillStyle = p.color;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            ctx.restore();
        }
        while (blade.length && now - blade[0].time > 170) blade.shift();
        ctx.globalAlpha = 1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < blade.length; i++) {
            const a = blade[i - 1], b = blade[i];
            const alpha = clamp(1 - (now - b.time) / 170, 0, 1);
            const taper = Math.min(1, i / Math.max(1, blade.length - 1));
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(70, 215, 255, ${alpha * 0.28})`;
            ctx.lineWidth = (4 + taper * 10) / Math.max(0.6, scale);
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = (0.5 + taper * 3) / Math.max(0.6, scale);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    function drawComboPopups() {
        if (!comboPopups.length) return;
        ctx.save();
        const fontSize = clamp(cssHeight * 0.04, 18, 30) / scale;
        const padding = 8 / scale;
        const maxWidth = Math.max(1, width - padding * 2);
        ctx.font = `${fontSize}px Pusab, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3 / scale;
        ctx.strokeStyle = '#000c';
        ctx.fillStyle = '#ffdf71';
        for (const popup of comboPopups) {
            const halfWidth = Math.min(ctx.measureText(popup.text).width, maxWidth) / 2;
            const x = clamp(popup.x, halfWidth + padding, width - halfWidth - padding);
            ctx.globalAlpha = clamp(popup.life / COMBO_POPUP_DURATION, 0, 1);
            ctx.strokeText(popup.text, x, popup.y, maxWidth);
            ctx.fillText(popup.text, x, popup.y, maxWidth);
        }
        ctx.restore();
    }

    function simulateTick() {
        const dt = SIMULATION_STEP;
        simulationTick++;
        gameTime = simulationTick * dt;
        if (simulationTick >= nextThemeTick) {
            document.documentElement.style.setProperty('--main-theme-color', pick(themeColors));
            nextThemeTick += THEME_TICKS;
        }
        if (!ready) return;
        spawnMenuActor();
        if (simulationTick >= nextInputTick) {
            for (const actor of actors) updateMenuInput(actor);
            nextInputTick += INPUT_TICKS;
        }
        updateEffects(dt);
        for (let i = actors.length - 1; i >= 0; i--) {
            const actor = actors[i];
            updateActor(actor, dt);
            if (!actor.missed && actor.x > width) {
                if (actor.icon.parts) drawAnimatedActor(actor, false);
                const left = actor.icon.parts ? actor.hitBounds[0]
                    : -Math.abs(Math.cos(actor.rotation)) * actor.halfWidth - Math.abs(Math.sin(actor.rotation)) * actor.halfHeight;
                if (actor.x + left > width) {
                    actor.missed = true;
                    if (combo) { combo = 0; updateScore(); }
                }
            }
            if (actor.x > width + 100 * menuUnitPx / scale) {
                if (actor.trail) actor.trail.active = false;
                actors.splice(i, 1);
            }
        }
        for (let i = fragments.length - 1; i >= 0; i--) {
            const fragment = fragments[i];
            fragment.life -= dt;
            if (fragment.life <= 0) { fragments.splice(i, 1); continue; }
            fragment.vy += (fragment.shard ? 2340 : 1000) * dt;
            fragment.x += fragment.vx * dt;
            fragment.y += fragment.vy * dt;
            fragment.rotation += fragment.spin * dt;
            if (fragment.shard && fragment.vy > 0) {
                const [x, y, w, h] = fragment.shard.rect;
                const c = Math.cos(fragment.rotation), s = Math.sin(fragment.rotation);
                const bottom = Math.max(...[[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => px * s + py * c));
                if (fragment.y + bottom > groundY) {
                    fragment.y = groundY - bottom;
                    fragment.vy *= -0.55;
                    fragment.vx *= 0.75;
                    fragment.spin *= -0.7;
                }
            }
            fragment.opacity = fragment.shard ? fragment.life / 1.65 : Math.min(1, fragment.life * 3);
        }
        if (interactionMode === 'slice' && bladePoint) sliceSegment(bladePoint, bladePoint);
    }

    function loop(now) {
        requestAnimationFrame(loop);
        if (document.hidden || recoveringContext) { lastTime = null; accumulator = 0; return; }
        if (Math.min(window.devicePixelRatio || 1, 2) !== dpr) resize();
        if (lastTime !== null) accumulator += Math.max(0, now - lastTime) / 1000;
        lastTime = now;
        while (accumulator + 1e-10 >= SIMULATION_STEP) {
            accumulator = Math.max(0, accumulator - SIMULATION_STEP);
            simulateTick();
        }
        sky.style.backgroundPositionX = `${-gameTime * GROUND_SPEED * menuUnitPx * 0.1}px`;
        ground.style.backgroundPositionX = `${-gameTime * GROUND_SPEED * menuUnitPx}px`;
        if (!ready) return;
        renderer.clear();
        for (const actor of actors) drawActor(actor);
        for (const fragment of fragments) drawActor(fragment);
        drawEffects(now);
        drawComboPopups();
    }

    document.getElementById('icons-canvas').addEventListener('webglcontextlost', event => {
        event.preventDefault();
        recoveringContext = true;
        lastTime = null;
        accumulator = 0;
        cancelPointer();
        status.hidden = false;
        status.textContent = 'Restoring graphics...';
    });
    document.getElementById('icons-canvas').addEventListener('webglcontextrestored', () => {
        renderer.setupGL();
        resize();
        recoveringContext = false;
        lastTime = performance.now();
        status.hidden = true;
    });

    async function init() {
        try {
            if (!manifest) throw new Error('Icon catalog not found');
            const images = await window.GDRenderer.loadMaterials(manifest);
            renderer = new window.GDRenderer.IconRenderer(document.getElementById('icons-canvas'), images, manifest);
            resize();
            ready = true;
            nextInputTick = simulationTick + INPUT_TICKS;
            status.hidden = true;
        } catch (error) {
            status.hidden = false;
            status.textContent = 'Unable to load the game. Reload the page and check the assets/icons files.';
            console.error(error);
        }
    }
    updateScore();
    resize();
    requestAnimationFrame(loop);
    init();
})();
