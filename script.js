/* ==========================================================
   HOGWARTS 3D IMMERSIVE PARALLAX ENGINE
   Three.js powered fly-through experience
   ========================================================== */

(function () {
    'use strict';

    /* ---- CONFIGURATION ---- */
    const CFG = {
        totalScroll: 1000,        // virtual scroll length
        scrollSpeed: 1.0,         // wheel delta multiplier
        lerpSpeed: 0.055,         // camera smoothing
        cameraStart: 8,           // camera Z start
        cameraEnd: -320,          // camera Z end
        fov: 72,
        fogColor: 0x060612,
        fogDensity: 0.0045,
        starCount: 5000,
        dustCount: 2000,
        mouseSensitivity: 0.3,
    };

    /* ---- SECTION DEFINITIONS ---- */
    // Each section defines when its HTML panel is visible
    // and where its 3D objects live in Z-space
    const SECTIONS = [
        { id: 'panel-intro',     scrollStart: 0,   scrollEnd: 90,  z: 0    },
        { id: 'panel-owl',       scrollStart: 70,  scrollEnd: 190, z: -25  },
        { id: 'panel-letter',    scrollStart: 170, scrollEnd: 340, z: -55  },
        { id: 'panel-supplies',  scrollStart: 310, scrollEnd: 420, z: -100 },
        { id: 'panel-uniform',   scrollStart: 390, scrollEnd: 510, z: -130 },
        { id: 'panel-books',     scrollStart: 480, scrollEnd: 620, z: -170 },
        { id: 'panel-equipment', scrollStart: 590, scrollEnd: 710, z: -215 },
        { id: 'panel-pets',      scrollStart: 680, scrollEnd: 790, z: -250 },
        { id: 'panel-platform',  scrollStart: 760, scrollEnd: 880, z: -280 },
        { id: 'panel-finale',    scrollStart: 860, scrollEnd: 1000,z: -310 },
    ];

    /* ---- STATE ---- */
    let virtualScroll = 0;
    let smoothScroll = 0;
    let prevSmooth = 0;
    let scrollVelocity = 0;
    let mouseX = 0, mouseY = 0;
    let targetMouseX = 0, targetMouseY = 0;
    let time = 0;
    let accepted = false;
    let fireworksActive = false;

    /* ---- THREE.JS SETUP ---- */
    const canvas = document.getElementById('scene-canvas');
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(CFG.fogColor);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(CFG.fogColor, CFG.fogDensity);

    const camera = new THREE.PerspectiveCamera(
        CFG.fov,
        window.innerWidth / window.innerHeight,
        0.1,
        2000
    );
    camera.position.set(0, 0, CFG.cameraStart);

    /* ---- LIGHTING ---- */
    const ambientLight = new THREE.AmbientLight(0x223355, 0.4);
    scene.add(ambientLight);

    // Key light (warm gold from above-front)
    const keyLight = new THREE.DirectionalLight(0xffd08a, 0.6);
    keyLight.position.set(5, 10, 10);
    scene.add(keyLight);

    // Moving accent lights at various scene points
    const accentLights = [];
    const accentPositions = [
        { pos: [0, 2, -25], color: 0xffd700, intensity: 1.5, distance: 30 },
        { pos: [-3, 0, -55], color: 0xffaa44, intensity: 1.2, distance: 25 },
        { pos: [0, 1, -100], color: 0xc9a84c, intensity: 1.0, distance: 20 },
        { pos: [2, -1, -170], color: 0x44aa88, intensity: 0.8, distance: 25 },
        { pos: [-2, 2, -215], color: 0xffd700, intensity: 1.0, distance: 25 },
        { pos: [0, 0, -280], color: 0xff4444, intensity: 1.2, distance: 30 },
        { pos: [0, 3, -310], color: 0xffd700, intensity: 2.0, distance: 50 },
    ];
    accentPositions.forEach(a => {
        const light = new THREE.PointLight(a.color, a.intensity, a.distance);
        light.position.set(...a.pos);
        scene.add(light);
        accentLights.push(light);
    });

    /* ===========================
       PARTICLE SYSTEMS
       =========================== */

    // --- Star Field ---
    function createStars() {
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(CFG.starCount * 3);
        const sizes = new Float32Array(CFG.starCount);
        const colors = new Float32Array(CFG.starCount * 3);

        for (let i = 0; i < CFG.starCount; i++) {
            const i3 = i * 3;
            // Spread stars in a huge cylinder around the path
            const angle = Math.random() * Math.PI * 2;
            const radius = 15 + Math.random() * 80;
            positions[i3]     = Math.cos(angle) * radius;
            positions[i3 + 1] = Math.sin(angle) * radius;
            positions[i3 + 2] = 20 - Math.random() * 400;

            sizes[i] = Math.random() * 2.5 + 0.5;

            // Slight color variation (white to warm gold)
            const warmth = Math.random();
            colors[i3]     = 0.9 + warmth * 0.1;
            colors[i3 + 1] = 0.85 + warmth * 0.1;
            colors[i3 + 2] = 0.7 + warmth * 0.3;
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const mat = new THREE.PointsMaterial({
            size: 1.5,
            sizeAttenuation: true,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        });

        const stars = new THREE.Points(geo, mat);
        scene.add(stars);
        return stars;
    }

    // --- Golden Dust Particles ---
    function createDust() {
        const geo = new THREE.BufferGeometry();
        const count = CFG.dustCount;
        const positions = new Float32Array(count * 3);
        const velocities = [];

        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 20;
            positions[i3]     = Math.cos(angle) * radius;
            positions[i3 + 1] = (Math.random() - 0.5) * 15;
            positions[i3 + 2] = 10 - Math.random() * 380;

            velocities.push({
                x: (Math.random() - 0.5) * 0.01,
                y: (Math.random() - 0.5) * 0.008,
                z: (Math.random() - 0.5) * 0.005,
                phase: Math.random() * Math.PI * 2,
            });
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const mat = new THREE.PointsMaterial({
            color: 0xffd700,
            size: 0.8,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });

        const dust = new THREE.Points(geo, mat);
        scene.add(dust);
        return { mesh: dust, velocities };
    }

    /* ===========================
       3D OBJECTS
       =========================== */

    const sceneObjects = [];

    // Helper: create a glowing ring (Torus)
    function makeRing(radius, tube, color, pos, rotSpeed) {
        const geo = new THREE.TorusGeometry(radius, tube, 16, 40);
        const mat = new THREE.MeshPhongMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.3,
            transparent: true,
            opacity: 0.7,
            wireframe: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pos.x, pos.y, pos.z);
        scene.add(mesh);
        sceneObjects.push({
            mesh,
            rotSpeed: { x: rotSpeed.x, y: rotSpeed.y, z: rotSpeed.z },
            bob: { amp: 0.3 + Math.random() * 0.4, speed: 0.5 + Math.random() * 0.5, phase: Math.random() * 6.28 },
        });
        return mesh;
    }

    // Helper: create a floating book
    function makeBook(color, pos, rotY) {
        const group = new THREE.Group();

        // Cover
        const coverGeo = new THREE.BoxGeometry(1.8, 2.4, 0.35);
        const coverMat = new THREE.MeshPhongMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.15,
            shininess: 60,
        });
        group.add(new THREE.Mesh(coverGeo, coverMat));

        // Pages
        const pagesGeo = new THREE.BoxGeometry(1.6, 2.2, 0.3);
        const pagesMat = new THREE.MeshPhongMaterial({ color: 0xf4e4c1 });
        const pages = new THREE.Mesh(pagesGeo, pagesMat);
        pages.position.x = 0.04;
        group.add(pages);

        // Spine highlight
        const spineGeo = new THREE.BoxGeometry(0.08, 2.4, 0.35);
        const spineMat = new THREE.MeshPhongMaterial({
            color: 0xffd700,
            emissive: 0xffd700,
            emissiveIntensity: 0.3,
        });
        const spine = new THREE.Mesh(spineGeo, spineMat);
        spine.position.x = -0.92;
        group.add(spine);

        group.position.set(pos.x, pos.y, pos.z);
        group.rotation.y = rotY;
        scene.add(group);

        sceneObjects.push({
            mesh: group,
            rotSpeed: { x: 0, y: 0.003 + Math.random() * 0.004, z: 0 },
            bob: { amp: 0.2 + Math.random() * 0.3, speed: 0.3 + Math.random() * 0.4, phase: Math.random() * 6.28 },
        });
        return group;
    }

    // Helper: create a cauldron
    function makeCauldron(pos) {
        const group = new THREE.Group();

        // Body (lathe)
        const points = [];
        for (let i = 0; i < 12; i++) {
            const t = i / 11;
            const r = 1.0 + Math.sin(t * Math.PI) * 0.5 - t * 0.2;
            points.push(new THREE.Vector2(r, t * 2.5 - 1.25));
        }
        const bodyGeo = new THREE.LatheGeometry(points, 24);
        const bodyMat = new THREE.MeshPhongMaterial({
            color: 0x444450,
            emissive: 0x222230,
            emissiveIntensity: 0.1,
            shininess: 80,
        });
        group.add(new THREE.Mesh(bodyGeo, bodyMat));

        // Rim
        const rimGeo = new THREE.TorusGeometry(1.05, 0.08, 8, 24);
        const rimMat = new THREE.MeshPhongMaterial({ color: 0x666680, shininess: 100 });
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.y = 1.25;
        rim.rotation.x = Math.PI / 2;
        group.add(rim);

        // Bubbling glow inside
        const glowGeo = new THREE.SphereGeometry(0.7, 16, 16);
        const glowMat = new THREE.MeshBasicMaterial({
            color: 0x44ff88,
            transparent: true,
            opacity: 0.25,
        });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.y = 0.5;
        group.add(glow);

        group.position.set(pos.x, pos.y, pos.z);
        group.scale.set(0.7, 0.7, 0.7);
        scene.add(group);

        sceneObjects.push({
            mesh: group,
            rotSpeed: { x: 0, y: 0.005, z: 0 },
            bob: { amp: 0.15, speed: 0.4, phase: 0 },
            glowMesh: glow,
        });
        return group;
    }

    // Helper: create a wand
    function makeWand(pos) {
        const group = new THREE.Group();

        // Wand body
        const wandGeo = new THREE.CylinderGeometry(0.05, 0.08, 3.5, 8);
        const wandMat = new THREE.MeshPhongMaterial({
            color: 0x8B6914,
            emissive: 0x3a2a08,
            emissiveIntensity: 0.2,
            shininess: 60,
        });
        const wand = new THREE.Mesh(wandGeo, wandMat);
        group.add(wand);

        // Glowing tip
        const tipGeo = new THREE.SphereGeometry(0.12, 12, 12);
        const tipMat = new THREE.MeshBasicMaterial({
            color: 0xffd700,
            transparent: true,
            opacity: 0.9,
        });
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.y = 1.8;
        group.add(tip);

        // Tip light
        const tipLight = new THREE.PointLight(0xffd700, 1.5, 8);
        tipLight.position.y = 1.8;
        group.add(tipLight);

        group.position.set(pos.x, pos.y, pos.z);
        group.rotation.z = 0.4;
        scene.add(group);

        sceneObjects.push({
            mesh: group,
            rotSpeed: { x: 0, y: 0.008, z: 0.002 },
            bob: { amp: 0.25, speed: 0.6, phase: 1.5 },
            tipMesh: tip,
            tipLight,
        });
        return group;
    }

    // Helper: create a pointed hat (cone)
    function makeHat(pos) {
        const group = new THREE.Group();

        // Cone
        const coneGeo = new THREE.ConeGeometry(0.9, 2.2, 16);
        const coneMat = new THREE.MeshPhongMaterial({
            color: 0x111118,
            emissive: 0x0a0a12,
            emissiveIntensity: 0.1,
            shininess: 40,
        });
        group.add(new THREE.Mesh(coneGeo, coneMat));

        // Brim
        const brimGeo = new THREE.TorusGeometry(1.0, 0.1, 8, 24);
        const brimMat = new THREE.MeshPhongMaterial({ color: 0x111118, shininess: 40 });
        const brim = new THREE.Mesh(brimGeo, brimMat);
        brim.position.y = -1.0;
        brim.rotation.x = Math.PI / 2;
        group.add(brim);

        // Gold band
        const bandGeo = new THREE.TorusGeometry(0.92, 0.05, 8, 24);
        const bandMat = new THREE.MeshPhongMaterial({
            color: 0xffd700,
            emissive: 0xffd700,
            emissiveIntensity: 0.4,
        });
        const band = new THREE.Mesh(bandGeo, bandMat);
        band.position.y = -0.5;
        band.rotation.x = Math.PI / 2;
        group.add(band);

        group.position.set(pos.x, pos.y, pos.z);
        group.rotation.z = 0.15;
        scene.add(group);

        sceneObjects.push({
            mesh: group,
            rotSpeed: { x: 0, y: 0.006, z: 0.001 },
            bob: { amp: 0.2, speed: 0.45, phase: 2.0 },
        });
        return group;
    }

    // Helper: create an icosahedron (magical gem)
    function makeGem(radius, color, pos) {
        const geo = new THREE.IcosahedronGeometry(radius, 0);
        const mat = new THREE.MeshPhongMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.3,
            transparent: true,
            opacity: 0.65,
            wireframe: false,
            flatShading: true,
        });
        const mesh = new THREE.Mesh(geo, mat);

        // Wireframe overlay
        const wireGeo = new THREE.IcosahedronGeometry(radius * 1.02, 0);
        const wireMat = new THREE.MeshBasicMaterial({
            color,
            wireframe: true,
            transparent: true,
            opacity: 0.3,
        });
        const wire = new THREE.Mesh(wireGeo, wireMat);
        mesh.add(wire);

        mesh.position.set(pos.x, pos.y, pos.z);
        scene.add(mesh);
        sceneObjects.push({
            mesh,
            rotSpeed: { x: 0.005, y: 0.008, z: 0.003 },
            bob: { amp: 0.4, speed: 0.5, phase: Math.random() * 6.28 },
        });
        return mesh;
    }

    // Helper: create telescope
    function makeTelescope(pos) {
        const group = new THREE.Group();
        const tubeMat = new THREE.MeshPhongMaterial({
            color: 0x886622,
            emissive: 0x332200,
            emissiveIntensity: 0.1,
            shininess: 90,
        });

        // Main tube
        const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 2.5, 12), tubeMat);
        group.add(tube1);

        // Eyepiece
        const tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.6, 12), tubeMat);
        tube2.position.y = -1.3;
        group.add(tube2);

        // Lens glow
        const lensGeo = new THREE.CircleGeometry(0.14, 16);
        const lensMat = new THREE.MeshBasicMaterial({
            color: 0x88ccff,
            transparent: true,
            opacity: 0.5,
        });
        const lens = new THREE.Mesh(lensGeo, lensMat);
        lens.position.y = 1.26;
        group.add(lens);

        group.position.set(pos.x, pos.y, pos.z);
        group.rotation.z = -0.5;
        scene.add(group);

        sceneObjects.push({
            mesh: group,
            rotSpeed: { x: 0, y: 0.004, z: 0.002 },
            bob: { amp: 0.2, speed: 0.35, phase: 3.0 },
        });
        return group;
    }

    // Helper: brick wall (for Platform 9¾)
    function makeBrickWall(pos) {
        const group = new THREE.Group();
        const bricks = [];
        const rows = 8, cols = 10;
        const bw = 0.9, bh = 0.45, bd = 0.4;

        for (let r = 0; r < rows; r++) {
            const offset = r % 2 === 0 ? 0 : bw / 2;
            for (let c = 0; c < cols; c++) {
                const geo = new THREE.BoxGeometry(bw, bh, bd);
                const shade = 0.4 + Math.random() * 0.2;
                const mat = new THREE.MeshPhongMaterial({
                    color: new THREE.Color(shade, shade * 0.4, shade * 0.25),
                    shininess: 10,
                });
                const brick = new THREE.Mesh(geo, mat);
                brick.position.set(
                    (c - cols / 2) * (bw + 0.05) + offset,
                    (r - rows / 2) * (bh + 0.05),
                    0
                );
                brick.userData = {
                    origPos: brick.position.clone(),
                    scattered: false,
                    scatterVel: new THREE.Vector3(
                        (Math.random() - 0.5) * 0.15,
                        (Math.random() - 0.5) * 0.15,
                        Math.random() * 0.2 + 0.05
                    ),
                    scatterRot: new THREE.Vector3(
                        (Math.random() - 0.5) * 0.05,
                        (Math.random() - 0.5) * 0.05,
                        (Math.random() - 0.5) * 0.05
                    ),
                };
                group.add(brick);
                bricks.push(brick);
            }
        }

        group.position.set(pos.x, pos.y, pos.z);
        scene.add(group);
        return { group, bricks };
    }

    /* ===========================
       BUILD THE SCENE
       =========================== */

    const stars = createStars();
    const dust = createDust();

    // Decorative rings along the path
    makeRing(3, 0.05, 0xffd700, { x: 4, y: 2, z: -15 }, { x: 0.003, y: 0.005, z: 0 });
    makeRing(2, 0.04, 0xc9a84c, { x: -5, y: -1, z: -40 }, { x: 0.004, y: 0, z: 0.003 });
    makeRing(4, 0.06, 0x740001, { x: 3, y: 1, z: -90 }, { x: 0, y: 0.003, z: 0.004 });
    makeRing(2.5, 0.04, 0xffd700, { x: -4, y: 3, z: -150 }, { x: 0.005, y: 0.003, z: 0 });
    makeRing(3, 0.05, 0x44aa88, { x: 5, y: -2, z: -200 }, { x: 0.003, y: 0.004, z: 0.002 });
    makeRing(5, 0.07, 0xffd700, { x: 0, y: 0, z: -305 }, { x: 0.002, y: 0.002, z: 0.002 });

    // Floating magical gems
    makeGem(0.6, 0xffd700, { x: -3, y: 2, z: -10 });
    makeGem(0.8, 0x740001, { x: 5, y: -1, z: -50 });
    makeGem(0.5, 0x1a472a, { x: -4, y: 3, z: -105 });
    makeGem(0.7, 0x4a2c6e, { x: 4, y: -2, z: -160 });
    makeGem(0.4, 0xffd700, { x: -3, y: 1, z: -240 });
    makeGem(0.9, 0xffd700, { x: 2, y: 2, z: -300 });

    // Hat and uniform area
    makeHat({ x: -3, y: 2, z: -130 });

    // Books
    const bookColors = [0x8B0000, 0x1a472a, 0x4a2c6e, 0x2c3e6e, 0x2d5a1e, 0x4a1a6e, 0x6e4a1a, 0x1a1a3e];
    bookColors.forEach((color, i) => {
        const angle = (i / bookColors.length) * Math.PI * 2;
        const r = 3.5 + Math.random() * 2;
        makeBook(color, {
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * 2 + (Math.random() - 0.5) * 2,
            z: -170 - i * 2,
        }, angle);
    });

    // Equipment
    makeCauldron({ x: -3, y: -1, z: -215 });
    makeWand({ x: 3, y: 1, z: -220 });
    makeTelescope({ x: -2, y: 2, z: -225 });

    // Another gem and ring near pets
    makeGem(0.5, 0xffd700, { x: 3, y: -1, z: -250 });
    makeRing(2, 0.04, 0xffd700, { x: -3, y: 2, z: -255 }, { x: 0.004, y: 0.006, z: 0 });

    // Platform brick wall
    const brickWall = makeBrickWall({ x: 0, y: 0, z: -282 });

    /* ===========================
       FIREWORKS SYSTEM
       =========================== */
    const fireworkParticles = [];

    function launchFirework(origin) {
        const colors = [0xffd700, 0xff4444, 0x44ff44, 0x4444ff, 0xff44ff, 0xffaa00, 0x740001, 0x1a472a];
        const color = colors[Math.floor(Math.random() * colors.length)];
        const count = 30 + Math.floor(Math.random() * 30);

        for (let i = 0; i < count; i++) {
            const geo = new THREE.SphereGeometry(0.06, 4, 4);
            const mat = new THREE.MeshBasicMaterial({
                color,
                transparent: true,
                opacity: 1,
            });
            const p = new THREE.Mesh(geo, mat);
            p.position.copy(origin);

            const angle1 = Math.random() * Math.PI * 2;
            const angle2 = Math.random() * Math.PI * 2;
            const speed = 0.05 + Math.random() * 0.15;

            p.userData = {
                vel: new THREE.Vector3(
                    Math.sin(angle1) * Math.cos(angle2) * speed,
                    Math.sin(angle2) * speed,
                    Math.cos(angle1) * Math.cos(angle2) * speed
                ),
                life: 1.0,
                decay: 0.005 + Math.random() * 0.01,
            };

            scene.add(p);
            fireworkParticles.push(p);
        }
    }

    function updateFireworks() {
        for (let i = fireworkParticles.length - 1; i >= 0; i--) {
            const p = fireworkParticles[i];
            p.position.add(p.userData.vel);
            p.userData.vel.y -= 0.001; // gravity
            p.userData.life -= p.userData.decay;
            p.material.opacity = p.userData.life;

            if (p.userData.life <= 0) {
                scene.remove(p);
                p.geometry.dispose();
                p.material.dispose();
                fireworkParticles.splice(i, 1);
            }
        }
    }

    /* ===========================
       SCROLL CONTROLLER
       =========================== */

    // Wheel scroll
    window.addEventListener('wheel', (e) => {
        e.preventDefault();
        virtualScroll += e.deltaY * CFG.scrollSpeed * 0.15;
        virtualScroll = Math.max(0, Math.min(CFG.totalScroll, virtualScroll));
    }, { passive: false });

    // Touch scroll
    let touchStartY = 0;
    window.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const delta = touchStartY - e.touches[0].clientY;
        touchStartY = e.touches[0].clientY;
        virtualScroll += delta * CFG.scrollSpeed * 0.4;
        virtualScroll = Math.max(0, Math.min(CFG.totalScroll, virtualScroll));
    }, { passive: false });

    // Keyboard
    window.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === ' ') {
            e.preventDefault();
            virtualScroll += 30;
            virtualScroll = Math.min(CFG.totalScroll, virtualScroll);
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            virtualScroll -= 30;
            virtualScroll = Math.max(0, virtualScroll);
        }
    });

    // Nav dot clicks
    document.querySelectorAll('.dot').forEach(dot => {
        dot.addEventListener('click', () => {
            const idx = parseInt(dot.dataset.index);
            const section = SECTIONS[idx];
            if (section) {
                virtualScroll = (section.scrollStart + section.scrollEnd) / 2;
            }
        });
    });

    // Mouse parallax
    window.addEventListener('mousemove', (e) => {
        targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
        targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    });

    /* ===========================
       HTML OVERLAY CONTROLLER
       =========================== */

    function updateOverlay() {
        const progress = smoothScroll / CFG.totalScroll;

        // Progress bar
        const fill = document.getElementById('progress-fill');
        if (fill) fill.style.width = (progress * 100) + '%';

        // Scroll hint
        const hint = document.getElementById('scroll-hint');
        if (hint) hint.classList.toggle('hidden', smoothScroll > 30);

        // Sections + nav dots
        const dots = document.querySelectorAll('.dot');

        let activeIdx = 0;
        SECTIONS.forEach((sec, i) => {
            const panel = document.getElementById(sec.id);
            if (!panel) return;

            const mid = (sec.scrollStart + sec.scrollEnd) / 2;
            const halfRange = (sec.scrollEnd - sec.scrollStart) / 2;
            const dist = Math.abs(smoothScroll - mid);
            const isActive = dist < halfRange;

            panel.classList.toggle('active', isActive);

            if (isActive && smoothScroll >= sec.scrollStart) {
                activeIdx = i;
            }
        });

        dots.forEach((dot, i) => dot.classList.toggle('active', i === activeIdx));
    }

    /* ===========================
       ANIMATION LOOP
       =========================== */

    function lerp(a, b, t) { return a + (b - a) * t; }

    // Firework launch interval
    let fireworkTimer = 0;

    function animate() {
        requestAnimationFrame(animate);
        time += 0.016;

        // Smooth scroll
        prevSmooth = smoothScroll;
        smoothScroll = lerp(smoothScroll, virtualScroll, CFG.lerpSpeed);
        scrollVelocity = smoothScroll - prevSmooth;

        // Camera position (fly forward along Z)
        const progress = smoothScroll / CFG.totalScroll;
        camera.position.z = lerp(CFG.cameraStart, CFG.cameraEnd, progress);

        // Mouse parallax on camera
        mouseX = lerp(mouseX, targetMouseX, 0.03);
        mouseY = lerp(mouseY, targetMouseY, 0.03);
        camera.position.x = mouseX * CFG.mouseSensitivity;
        camera.position.y = -mouseY * CFG.mouseSensitivity * 0.5;
        camera.lookAt(
            camera.position.x * 0.5,
            camera.position.y * 0.5,
            camera.position.z - 20
        );

        // --- Update dust particles ---
        if (dust.mesh) {
            const pos = dust.mesh.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const vel = dust.velocities[i];
                const x = pos.getX(i) + vel.x + Math.sin(time * vel.speed + vel.phase) * 0.003;
                const y = pos.getY(i) + vel.y + Math.cos(time * vel.speed + vel.phase) * 0.002;
                pos.setX(i, x);
                pos.setY(i, y);
            }
            pos.needsUpdate = true;
        }

        // --- Update 3D objects (rotation + bobbing) ---
        sceneObjects.forEach(obj => {
            const m = obj.mesh;
            m.rotation.x += obj.rotSpeed.x;
            m.rotation.y += obj.rotSpeed.y;
            m.rotation.z += obj.rotSpeed.z;

            // Bobbing
            if (obj.bob) {
                const bobOffset = Math.sin(time * obj.bob.speed + obj.bob.phase) * obj.bob.amp;
                if (m.userData && m.userData.baseY !== undefined) {
                    m.position.y = m.userData.baseY + bobOffset;
                } else {
                    m.userData = m.userData || {};
                    m.userData.baseY = m.position.y;
                    m.position.y += bobOffset;
                }
            }

            // Wand tip pulsing
            if (obj.tipMesh) {
                const pulse = 0.7 + Math.sin(time * 4) * 0.3;
                obj.tipMesh.material.opacity = pulse;
                if (obj.tipLight) obj.tipLight.intensity = 1.0 + pulse;
            }

            // Cauldron glow pulsing
            if (obj.glowMesh) {
                obj.glowMesh.material.opacity = 0.15 + Math.sin(time * 2) * 0.1;
                obj.glowMesh.scale.setScalar(0.9 + Math.sin(time * 3) * 0.15);
            }

            // Scale objects up as camera approaches for dramatic reveal
            const camZ = camera.position.z;
            const objZ = m.position.z;
            const dist = Math.abs(camZ - objZ);
            if (dist < 40) {
                const approachScale = 1 + (1 - dist / 40) * 0.15;
                // Don't override group scales that are set manually
                if (!m.userData.fixedScale) {
                    // gentle pulse when close
                }
            }
        });

        // --- Brick wall scatter ---
        if (brickWall) {
            const wallZ = brickWall.group.position.z;
            const camZ = camera.position.z;
            const distToWall = camZ - wallZ;

            // Start scattering when camera is within 12 units
            if (distToWall < 12 && distToWall > -5) {
                const scatterProgress = Math.max(0, 1 - (distToWall / 12));
                brickWall.bricks.forEach(brick => {
                    const orig = brick.userData.origPos;
                    const vel = brick.userData.scatterVel;
                    const rot = brick.userData.scatterRot;

                    brick.position.x = orig.x + vel.x * scatterProgress * 80;
                    brick.position.y = orig.y + vel.y * scatterProgress * 80;
                    brick.position.z = orig.z + vel.z * scatterProgress * 40;
                    brick.rotation.x = rot.x * scatterProgress * 30;
                    brick.rotation.y = rot.y * scatterProgress * 30;
                    brick.rotation.z = rot.z * scatterProgress * 30;
                    brick.material.opacity = 1 - scatterProgress * 0.8;
                    brick.material.transparent = true;
                });
            }
        }

        // --- Accent light pulsing ---
        accentLights.forEach((light, i) => {
            light.intensity = accentPositions[i].intensity *
                (0.7 + Math.sin(time * (0.5 + i * 0.2)) * 0.3);
        });

        // --- Fireworks ---
        if (fireworksActive) {
            fireworkTimer += 0.016;
            if (fireworkTimer > 0.3 && fireworkParticles.length < 500) {
                fireworkTimer = 0;
                launchFirework(new THREE.Vector3(
                    (Math.random() - 0.5) * 10,
                    Math.random() * 5 + 2,
                    -315 + Math.random() * 5
                ));
            }
        }
        updateFireworks();

        // --- Dynamic fog density based on progress ---
        scene.fog.density = 0.004 + Math.sin(progress * Math.PI) * 0.001;

        // --- Update HTML overlay ---
        updateOverlay();

        // --- Render ---
        renderer.render(scene, camera);
    }

    /* ===========================
       ACCEPT BUTTON
       =========================== */
    const acceptBtn = document.getElementById('accept-btn');
    if (acceptBtn) {
        acceptBtn.addEventListener('click', () => {
            if (accepted) return;
            accepted = true;
            acceptBtn.classList.add('accepted');
            acceptBtn.textContent = '✨ Accepted! ✨';
            fireworksActive = true;

            // Stop fireworks after 6 seconds
            setTimeout(() => {
                fireworksActive = false;
            }, 6000);
        });
    }

    /* ===========================
       RESIZE
       =========================== */
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    /* ===========================
       LOADER
       =========================== */
    window.addEventListener('load', () => {
        setTimeout(() => {
            const loader = document.getElementById('loader');
            if (loader) loader.classList.add('done');
        }, 2800);
    });

    /* ===========================
       START
       =========================== */
    animate();

})();
