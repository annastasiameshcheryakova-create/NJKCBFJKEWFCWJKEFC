async function initARMode() {
    if (!navigator.xr) {
        alert("Ваш пристрій або браузер не підтримує WebXR (AR/VR). Переконайтеся, що ви відкриваєте сайт через HTTPS або localhost.");
        return;
    }

    const mainApp = document.querySelector('.app');
    if (mainApp) mainApp.style.display = 'none';

    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;

    const xrContainer = document.createElement('div');
    xrContainer.id = 'xr-space-container';
    xrContainer.style.position = 'fixed';
    xrContainer.style.top = '0';
    xrContainer.style.left = '0';
    xrContainer.style.width = '100vw';
    xrContainer.style.height = '100vh';
    xrContainer.style.zIndex = '99999';
    xrContainer.style.background = '#0a0812';
    document.body.appendChild(xrContainer);

    // Окремий прозорий контейнер для DOM Overlay, щоб фон body не перекривав AR-камеру і 3D-модель
    const overlayRoot = document.createElement('div');
    overlayRoot.id = 'xr-dom-overlay';
    overlayRoot.style.position = 'fixed';
    overlayRoot.style.top = '0';
    overlayRoot.style.left = '0';
    overlayRoot.style.width = '100vw';
    overlayRoot.style.height = '100vh';
    overlayRoot.style.pointerEvents = 'none';
    overlayRoot.style.zIndex = '100000';
    overlayRoot.style.background = 'transparent';
    document.body.appendChild(overlayRoot);

    const statusBanner = document.createElement('div');
    statusBanner.style.position = 'fixed';
    statusBanner.style.top = '20px';
    statusBanner.style.left = '20px';
    statusBanner.style.right = '115px';
    statusBanner.style.zIndex = '100001';
    statusBanner.style.padding = '10px 14px';
    statusBanner.style.background = 'rgba(20, 15, 32, 0.85)';
    statusBanner.style.border = '1px solid rgba(255, 126, 179, 0.4)';
    statusBanner.style.borderRadius = '8px';
    statusBanner.style.color = '#f0e6f5';
    statusBanner.style.fontSize = '13px';
    statusBanner.style.fontFamily = "'Inter', sans-serif";
    statusBanner.style.pointerEvents = 'auto';
    statusBanner.textContent = "Натисніть AR або VR знизу";
    overlayRoot.appendChild(statusBanner);

    const uiContainer = document.createElement('div');
    uiContainer.style.position = 'fixed';
    uiContainer.style.bottom = '30px';
    uiContainer.style.left = '50%';
    uiContainer.style.transform = 'translateX(-50%)';
    uiContainer.style.display = 'flex';
    uiContainer.style.gap = '15px';
    uiContainer.style.zIndex = '100001';
    uiContainer.style.pointerEvents = 'auto';
    overlayRoot.appendChild(uiContainer);

    const style = document.createElement('style');
    style.innerHTML = `
        .xr-control-btn {
            padding: 12px 24px;
            border-radius: 10px;
            font-family: 'Inter', sans-serif;
            font-weight: 700;
            font-size: 16px;
            cursor: pointer;
            transition: all 0.2s ease;
            min-width: 90px;
            text-align: center;
            box-shadow: 0 4px 15px rgba(0,0,0,0.3);
        }
        .xr-control-btn.ar-mode {
            background: rgba(20, 15, 32, 0.7);
            border: 2px solid #ffffff;
            color: #ffffff;
        }
        .xr-control-btn.vr-mode {
            background: #ffffff;
            border: 2px solid #ffffff;
            color: #1a1025;
        }
        .xr-control-btn.active-session {
            background: #ff4b4b !important;
            border-color: #ff4b4b !important;
            color: #ffffff !important;
        }
        .xr-close-btn {
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 100001;
            padding: 10px 16px;
            background: #ff4b4b;
            color: white;
            border: none;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            pointer-events: auto;
        }
    `;
    document.head.appendChild(style);

    const closeBtn = document.createElement("button");
    closeBtn.className = "xr-close-btn";
    closeBtn.innerHTML = '<i class="fas fa-times"></i> Вийти';
    overlayRoot.appendChild(closeBtn);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
    camera.position.set(0, 0, 1.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    xrContainer.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xff7eb3, 1.5);
    dirLight.position.set(1, 2, 1);
    scene.add(dirLight);

    const graphGroup = new THREE.Group();
    scene.add(graphGroup);

    const edgesGroup = new THREE.Group();
    graphGroup.add(edgesGroup);

    const nodeMeshes = [];
    const nodePositions = {};
    let selectedNodeMesh = null;
    let isRoomScaleAR = false;

    function rebuildEdges() {
        while (edgesGroup.children.length > 0) {
            edgesGroup.remove(edgesGroup.children[0]);
        }
        if (typeof edges === 'undefined') return;

        edges.forEach(([sourceId, targetId]) => {
            const startPos = nodePositions[sourceId];
            const endPos = nodePositions[targetId];
            if (startPos && endPos) {
                const shared = typeof getSharedInterests === 'function' ? getSharedInterests(sourceId, targetId).length : 0;
                const lineMat = new THREE.LineBasicMaterial({
                    color: shared > 0 ? 0xff7eb3 : 0x8e2de2,
                    transparent: true,
                    opacity: 0.9
                });
                const points = [
                    new THREE.Vector3(startPos.x, startPos.y, startPos.z),
                    new THREE.Vector3(endPos.x, endPos.y, endPos.z)
                ];
                const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(lineGeo, lineMat);
                edgesGroup.add(line);
            }
        });
    }

    function buildGraphScene(spreadX, spreadY, spreadZ, nodeRadius) {
        for (let i = graphGroup.children.length - 1; i >= 0; i--) {
            if (graphGroup.children[i] !== edgesGroup) {
                graphGroup.remove(graphGroup.children[i]);
            }
        }
        nodeMeshes.length = 0;
        for (const key in nodePositions) delete nodePositions[key];
        selectedNodeMesh = null;

        if (typeof people === 'undefined' || people.length === 0) return;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        people.forEach(p => {
            const px = Number.isFinite(p.x) ? p.x : 0;
            const py = Number.isFinite(p.y) ? p.y : 0;
            const pz = Number.isFinite(p.z) ? p.z : 0;
            if (px < minX) minX = px; if (px > maxX) maxX = px;
            if (py < minY) minY = py; if (py > maxY) maxY = py;
            if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
        });

        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const centerZ = (minZ + maxZ) / 2;
        const spanX = (maxX - minX) || 1;
        const spanY = (maxY - minY) || 1;
        const spanZ = (maxZ - minZ) || 1;

        people.forEach((person, idx) => {
            const px = Number.isFinite(person.x) ? person.x : 0;
            const py = Number.isFinite(person.y) ? person.y : 0;
            const pz = Number.isFinite(person.z) ? person.z : 0;

            const sphereGeo = new THREE.SphereGeometry(nodeRadius, 24, 24);
            const sphereMat = new THREE.MeshPhongMaterial({
                color: 0xff7eb3,
                shininess: 80,
                emissive: 0x4a102a
            });
            const mesh = new THREE.Mesh(sphereGeo, sphereMat);

            const localX = ((px - centerX) / spanX) * spreadX;
            const localY = -((py - centerY) / spanY) * spreadY;
            let localZ = ((pz - centerZ) / spanZ) * spreadZ;
            if (spanZ <= 1) {
                localZ = (((idx % 5) - 2) / 4) * spreadZ;
            }

            mesh.position.set(localX, localY, localZ);
            mesh.userData = { id: person.id, name: person.name };
            graphGroup.add(mesh);
            nodeMeshes.push(mesh);
            nodePositions[person.id] = mesh.position;

            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 64;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.font = 'Bold 26px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(person.name.split(' ')[0], 128, 42);

            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: new THREE.CanvasTexture(canvas),
                transparent: true
            }));
            sprite.position.set(localX, localY + nodeRadius * 2.0, localZ);
            sprite.scale.set(nodeRadius * 5.5, nodeRadius * 1.4, 1);
            graphGroup.add(sprite);
        });

        rebuildEdges();
    }

    graphGroup.position.set(0, 0, -1.4);
    buildGraphScene(1.2, 0.9, 1.0, 0.045);

    function handleNodeSelection(hitMesh) {
        if (!hitMesh) return;
        const pId = hitMesh.userData.id;
        const pName = hitMesh.userData.name;

        if (!selectedNodeMesh) {
            selectedNodeMesh = hitMesh;
            hitMesh.material.color.setHex(0xffffff);
            hitMesh.material.emissive.setHex(0x8e2de2);
            statusBanner.textContent = `Обрано: ${pName}. Оберіть інший кружечок для зв'язку.`;
        } else if (selectedNodeMesh.userData.id === pId) {
            selectedNodeMesh.material.color.setHex(0xff7eb3);
            selectedNodeMesh.material.emissive.setHex(0x4a102a);
            selectedNodeMesh = null;
            statusBanner.textContent = "Вибір скасовано.";
        } else {
            const firstId = selectedNodeMesh.userData.id;
            const firstName = selectedNodeMesh.userData.name;
            const created = addEdge(firstId, pId);
            if (!created) {
                removeEdge(firstId, pId);
                statusBanner.textContent = `Розірвано: ${firstName} — ${pName}`;
            } else {
                statusBanner.textContent = `З'єднано: ${firstName} — ${pName}`;
            }
            selectedNodeMesh.material.color.setHex(0xff7eb3);
            selectedNodeMesh.material.emissive.setHex(0x4a102a);
            selectedNodeMesh = null;
            rebuildEdges();
            if (typeof updateGraphElements === 'function') updateGraphElements();
        }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    function pickByClientCoords(clientX, clientY) {
        pointer.x = (clientX / window.innerWidth) * 2 - 1;
        pointer.y = -(clientY / window.innerHeight) * 2 + 1;
        const activeCam = renderer.xr.isPresenting ? renderer.xr.getCamera(camera) : camera;
        raycaster.setFromCamera(pointer, activeCam);
        const hits = raycaster.intersectObjects(nodeMeshes, false);
        if (hits.length > 0) {
            handleNodeSelection(hits[0].object);
        }
    }

    renderer.domElement.addEventListener('pointerdown', (e) => {
        pickByClientCoords(e.clientX, e.clientY);
    });

    const controller = renderer.xr.getController(0);
    const tempMatrix = new THREE.Matrix4();
    controller.addEventListener('select', () => {
        tempMatrix.identity().extractRotation(controller.matrixWorld);
        raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
        const hits = raycaster.intersectObjects(nodeMeshes, false);
        if (hits.length > 0) {
            handleNodeSelection(hits[0].object);
        }
    });
    scene.add(controller);

    let currentSession = null;

    function onSessionStarted(session) {
        currentSession = session;
        if (session.mode === 'immersive-ar') {
            isRoomScaleAR = true;
            document.documentElement.style.background = 'transparent';
            document.body.style.background = 'transparent';
            xrContainer.style.background = 'transparent';
            renderer.setClearColor(0x000000, 0);
            renderer.setClearAlpha(0);

            // Розтягуємо 3D-граф на кімнату (4м ширина, 3.5м глибина) перед користувачем
            graphGroup.rotation.set(0, 0, 0);
            graphGroup.position.set(0, 0, -2.0);
            buildGraphScene(4.0, 1.5, 3.5, 0.10);
            statusBanner.textContent = "AR-кімната активна: ходіть по кімнаті та торкайтесь кружечків";
        } else {
            isRoomScaleAR = false;
            xrContainer.style.background = '#0a0812';
            renderer.setClearColor(0x0a0812, 1);
            renderer.setClearAlpha(1);
            graphGroup.rotation.set(0, 0, 0);
            graphGroup.position.set(0, 0, -1.6);
            buildGraphScene(1.6, 1.1, 1.4, 0.055);
            statusBanner.textContent = "VR-режим: натискайте на кружечки для з'єднання";
        }
    }

    function onSessionEnded() {
        currentSession = null;
        isRoomScaleAR = false;
        document.documentElement.style.background = prevHtmlBg;
        document.body.style.background = prevBodyBg;
        xrContainer.style.background = '#0a0812';
        renderer.setClearColor(0x0a0812, 1);
        renderer.setClearAlpha(1);
        graphGroup.position.set(0, 0, -1.4);
        buildGraphScene(1.2, 0.9, 1.0, 0.045);
        document.querySelectorAll('.xr-control-btn').forEach(b => {
            b.classList.remove('active-session');
            b.textContent = b.dataset.modeName;
        });
    }

    async function toggleXRSession(mode, button) {
        if (currentSession) {
            await currentSession.end();
            return;
        }

        try {
            const sessionInit = {
                optionalFeatures: ['dom-overlay', 'hit-test'],
                domOverlay: { root: overlayRoot }
            };
            const session = await navigator.xr.requestSession(mode, sessionInit);
            
            button.classList.add('active-session');
            button.textContent = 'Стоп';
            
            await renderer.xr.setSession(session);
            onSessionStarted(session);
            session.addEventListener('end', onSessionEnded);
        } catch (err) {
            alert(`Не вдалося запустити ${mode.toUpperCase()} режим. Перевірте дозвіл на камеру або підтримку пристрою.`);
            console.error(err);
        }
    }

    const modesToCheck = [
        { mode: 'immersive-ar', label: 'AR', className: 'ar-mode' },
        { mode: 'immersive-vr', label: 'VR', className: 'vr-mode' }
    ];

    for (const item of modesToCheck) {
        const supported = await navigator.xr.isSessionSupported(item.mode);
        if (supported) {
            const btn = document.createElement('button');
            btn.className = `xr-control-btn ${item.className}`;
            btn.textContent = item.label;
            btn.dataset.modeName = item.label;
            uiContainer.appendChild(btn);

            btn.onclick = () => toggleXRSession(item.mode, btn);
        }
    }

    if (uiContainer.children.length === 0) {
        uiContainer.innerHTML = '<span style="color:#ff4b4b; background:rgba(30,25,45,0.8); padding:10px 20px; border-radius:8px; font-weight:600;">Пристрій не підтримує AR чи VR</span>';
    }

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    closeBtn.onclick = async () => {
        if (currentSession) {
            await currentSession.end();
        }
        renderer.setAnimationLoop(null);
        document.documentElement.style.background = prevHtmlBg;
        document.body.style.background = prevBodyBg;
        xrContainer.remove();
        overlayRoot.remove();
        style.remove();
        if (mainApp) mainApp.style.display = 'flex';
    };

    renderer.setAnimationLoop(() => {
        if (!isRoomScaleAR) {
            graphGroup.rotation.y += 0.003;
        }
        renderer.render(scene, camera);
    });
}
