(function () {
  const wrap = document.getElementById('canvas-wrap');
  const cv2d = document.getElementById('scene');

  // Создаём 3D-канвас под 2D-слоем
  const cv3d = document.createElement('canvas');
  cv3d.id = 'scene3d';
  cv3d.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1;display:block;';
  cv2d.style.position = 'absolute';
  cv2d.style.inset = '0';
  cv2d.style.zIndex = '2';
  cv2d.style.pointerEvents = 'none';
  wrap.appendChild(cv3d);

  const renderer = new THREE.WebGLRenderer({ canvas: cv3d, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c1116, 0.025);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  let camYaw = 0.55, camPitch = 0.22, camDist = 6.4;
  let dragging = false, lastX = 0, lastY = 0, velYaw = 0.003;

  // Свет
  scene.add(new THREE.AmbientLight(0x9fb8cc, 0.45));
  const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const warmLight = new THREE.PointLight(0xf59e0b, 0.6, 10);
  warmLight.position.set(0, 1.4, 2.2);
  scene.add(warmLight);

  const engine = new THREE.Group();
  scene.add(engine);

  const matMetal = new THREE.MeshStandardMaterial({ color: 0x9aa7b2, metalness: 0.82, roughness: 0.28 });
  const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x3b4752, metalness: 0.75, roughness: 0.35 });
  const matPiston = new THREE.MeshStandardMaterial({ color: 0xd8e1e8, metalness: 0.85, roughness: 0.22 });
  const matRod = new THREE.MeshStandardMaterial({ color: 0x8c99a6, metalness: 0.8, roughness: 0.3 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 });

  // Блок цилиндров (каркас + полупрозрачная оболочка)
  const blockGeo = new THREE.BoxGeometry(4.7, 1.85, 1.45);
  const blockGlass = new THREE.Mesh(
    blockGeo,
    new THREE.MeshPhysicalMaterial({ color: 0x263746, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0.2 })
  );
  blockGlass.position.set(0, 0.98, 0);
  engine.add(blockGlass);

  const blockEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(blockGeo),
    new THREE.LineBasicMaterial({ color: 0x4d6b82 })
  );
  blockEdges.position.set(0, 0.98, 0);
  engine.add(blockEdges);

  // Масляный поддон внизу + уровень масла
  const pan = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 0.42, 1.25),
    new THREE.MeshStandardMaterial({ color: 0x1e262e, metalness: 0.6, roughness: 0.5 })
  );
  pan.position.set(0, -0.22, 0);
  engine.add(pan);

  const oilMat = new THREE.MeshPhysicalMaterial({
    color: 0xb45309, transparent: true, opacity: 0.68, roughness: 0.15, metalness: 0.1
  });
  const oilPool = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.16, 1.02), oilMat);
  oilPool.position.set(0, -0.16, 0);
  engine.add(oilPool);

  // Коленвал
  const crankGroup = new THREE.Group();
  crankGroup.position.set(0, 0, 0);
  engine.add(crankGroup);

  const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.35, 16), matMetal);
  mainShaft.rotation.z = Math.PI / 2;
  crankGroup.add(mainShaft);

  const cylX = [-1.65, -0.55, 0.55, 1.65];
  const R = 0.38, rodL = 1.16;
  const firingOffsets = [0, Math.PI * 3, Math.PI, Math.PI * 2];

  const crankWebs = [], crankPins = [];
  const pistons = [], rods = [];
  const combLights = [], combSpheres = [];

  cylX.forEach((x, i) => {
    // Щёки коленвала
    const web = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.5), matDarkMetal);
    web.position.set(x - 0.2, 0, 0);
    crankGroup.add(web);
    const web2 = web.clone();
    web2.position.x = x + 0.2;
    crankGroup.add(web2);

    // Шейка кривошипа
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 12), matBrass);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(x, 0, 0);
    crankGroup.add(pin);
    crankPins.push(pin);

    // Гильза цилиндра
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.15, 24, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x6ea8cf, transparent: true, opacity: 0.24, side: THREE.DoubleSide, roughness: 0.15
      })
    );
    sleeve.position.set(x, 1.16, 0);
    engine.add(sleeve);

    const sleeveWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.43, 0.43, 1.15, 12, 3)),
      new THREE.LineBasicMaterial({ color: 0x476275, transparent: true, opacity: 0.55 })
    );
    sleeveWire.position.set(x, 1.16, 0);
    engine.add(sleeveWire);

    // Поршень
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.36, 20), matPiston);
    piston.position.set(x, 1.1, 0);
    engine.add(piston);
    pistons.push(piston);

    // Шатун
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, rodL, 10), matRod);
    rod.position.set(x, 0.7, 0);
    engine.add(rod);
    rods.push(rod);

    // Вспышка сгорания в камере
    const cLight = new THREE.PointLight(0xffaa33, 0, 2.2);
    cLight.position.set(x, 1.52, 0);
    engine.add(cLight);
    combLights.push(cLight);

    const cSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffc04d, transparent: true, opacity: 0 })
    );
    cSphere.position.set(x, 1.55, 0);
    engine.add(cSphere);
    combSpheres.push(cSphere);

    // Клапаны (2 на цилиндр)
    for (let s = -1; s <= 1; s += 2) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), matMetal);
      stem.position.set(x + s * 0.17, 1.78, 0);
      engine.add(stem);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12), matBrass);
      disc.position.set(x + s * 0.17, 1.57, 0);
      engine.add(disc);
      stem.userData.disc = disc;
      stem.userData.side = s;
      (i === 0 && !window._valves ? (window._valves = []) : window._valves).push(stem);
    }
  });

  // Распредвалы сверху
  const cam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.3, 12), matMetal);
  cam1.rotation.z = Math.PI / 2;
  cam1.position.set(0, 1.96, -0.16);
  engine.add(cam1);
  const cam2 = cam1.clone();
  cam2.position.z = 0.16;
  engine.add(cam2);  // Турбина (появляется, если куплен Турбокит)
  const turboGroup = new THREE.Group();
  turboGroup.position.set(2.55, 0.42, 0.55);
  engine.add(turboGroup);

  const turboHousing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.09, 12, 24),
    new THREE.MeshStandardMaterial({ color: 0x7c8792, metalness: 0.85, roughness: 0.3 })
  );
  turboGroup.add(turboHousing);

  const turboWheel = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.06, 0.06),
    matBrass
  );
  turboWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), matBrass));
  turboGroup.add(turboWheel);

  // Частицы масла в поддоне
  const oilDrops = [];
  const oilDropGeo = new THREE.SphereGeometry(0.035, 6, 6);
  const oilDropMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(oilDropGeo, oilDropMat);
    d.userData.seed = Math.random() * 6.28;
    d.position.set((Math.random() - 0.5) * 3.6, -0.12, (Math.random() - 0.5) * 0.8);
    engine.add(d);
    oilDrops.push(d);
  }

  // Управление вращением пальцем
  function onDown(e) {
    dragging = true;
    const p = e.touches ? e.touches[0] : e;
    lastX = p.clientX; lastY = p.clientY;
    velYaw = 0;
  }
  function onMove(e) {
    if (!dragging) return;
    const p = e.touches ? e.touches[0] : e;
    const dx = p.clientX - lastX, dy = p.clientY - lastY;
    camYaw += dx * 0.01;
    camPitch = Math.max(-0.35, Math.min(0.85, camPitch + dy * 0.007));
    velYaw = dx * 0.003;
    lastX = p.clientX; lastY = p.clientY;
  }
  function onUp() { dragging = false; }

  cv3d.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cv3d.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('touchend', onUp, { passive: true });

  function resize3d() {
    const r = wrap.getBoundingClientRect();
    const w = Math.max(100, r.width), h = Math.max(100, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize3d);
  resize3d();

  // Обновление 3D-механики
  function update3D(sp, time) {
    if (!dragging) {
      camYaw += velYaw;
      velYaw *= 0.94;
      if (Math.abs(velYaw) < 0.0005) camYaw += 0.004;
    }

    // Центр камеры чуть левее, чтобы справа осталось место для приборов
    const focusX = -0.75;
    const focusY = 0.95;
    const cp = Math.cos(camPitch), spitch = Math.sin(camPitch);
    camera.position.set(
      focusX + Math.sin(camYaw) * cp * camDist,
      focusY + spitch * camDist,
      Math.cos(camYaw) * cp * camDist
    );
    camera.lookAt(focusX, focusY, 0);

    // Поршни, шатуны, коленвал
    cylX.forEach((x, i) => {
      const ph = sim.angle + firingOffsets[i];
      const cpY = R * Math.cos(ph);
      const cpZ = R * Math.sin(ph);
      const pistonY = cpY + Math.sqrt(Math.max(0.01, rodL * rodL - cpZ * cpZ));

      crankPins[i].position.set(x, cpY, cpZ);
      crankWebs[i] && 0;

      pistons[i].position.y = pistonY;

      const pinPos = new THREE.Vector3(x, cpY, cpZ);
      const pisPos = new THREE.Vector3(x, pistonY, 0);
      const mid = pinPos.clone().add(pisPos).multiplyScalar(0.5);
      rods[i].position.copy(mid);
      const dir = pisPos.clone().sub(pinPos).normalize();
      rods[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      // Такты 4-тактного цикла (4π)
      const phase4 = ((ph % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
      const stroke = Math.floor(phase4 / Math.PI);
      const frac = (phase4 % Math.PI) / Math.PI;

      // Вспышка при рабочем ходе
      const firing = sim.run && sim.thr > 0.05 && stroke === 2 && frac < 0.32;
      const intensity = firing ? (1 - frac / 0.32) * (1.2 + sim.thr * 1.4) : 0;
      combLights[i].intensity = intensity;
      combSpheres[i].material.opacity = intensity * 0.75;
      combSpheres[i].scale.setScalar(0.6 + intensity * 0.9);

      // Нагрев цилиндров
      const hot = Math.max(0, (sim.temp - 105) / 35);
      pistons[i].material.emissive.setRGB(hot * 0.45, hot * 0.08, 0);
    });

    // Клапаны открываются на впуске (0) и выпуске (3)
    if (window._valves) {
      window._valves.forEach((stem, idx) => {
        const cylIdx = Math.floor(idx / 2);
        const side = stem.userData.side;
        const ph = sim.angle + firingOffsets[cylIdx];
        const phase4 = ((ph % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
        const stroke = Math.floor(phase4 / Math.PI);
        const frac = (phase4 % Math.PI) / Math.PI;
        let lift = 0;
        if (side < 0 && stroke === 0 && sim.run) lift = Math.sin(frac * Math.PI) * 0.12;
        if (side > 0 && stroke === 3 && sim.run) lift = Math.sin(frac * Math.PI) * 0.12;
        stem.position.y = 1.78 - lift;
        if (stem.userData.disc) stem.userData.disc.position.y = 1.57 - lift;
      });
    }

    // Распредвалы вращаются в 2 раза медленнее коленвала
    cam1.rotation.x = sim.angle * 0.5;
    cam2.rotation.x = sim.angle * 0.5;

    // Турбина
    const hasTurbo = st.upg.turbo > 0;
    turboGroup.visible = hasTurbo;
    if (hasTurbo) {
      turboWheel.rotation.z += 0.25 + (sim.run ? sim.rpm / 400 : 0) + sim.boost * 1.4;
      const boostGlow = sim.boost > 0.08 ? 0.5 : 0;
      turboHousing.material.emissive.setRGB(boostGlow, boostGlow * 0.35, 0);
    }

    // Масло в поддоне (плещется при работе)
    oilDrops.forEach((d, i) => {
      if (sim.run) {
        const t = time * 4 + d.userData.seed + i;
        d.position.y = -0.12 + Math.abs(Math.sin(t)) * 0.14 * (0.4 + sim.thr);
        d.position.x = Math.sin(t * 0.7 + i) * 1.8;
      } else {
        d.position.y = -0.14;
      }
    });

    // Тряска двигателя от оборотов
    const shake = sim.run ? (sim.rpm / sp.maxRpm) * 0.02 * Math.sin(time * 60) : 0;
    engine.position.y = shake;
    engine.rotation.z = sim.run ? Math.sin(time * 25) * 0.005 * (sim.rpm / sp.maxRpm) : 0;

    renderer.render(scene, camera);
  }

  // Переопределяем 2D-отрисовку: теперь рисуем только полупрозрачный прибор справа
  window.draw = function (sp) {
    const time = performance.now() / 1000;
    update3D(sp, time);

    ctx.clearRect(0, 0, W, H);

    // Панель прибора справа
    const gw = Math.min(142, W * 0.4);
    const gh = Math.min(210, H - 16);
    const gx = W - gw - 8;
    const gy = 8;

    ctx.save();
    ctx.fillStyle = 'rgba(13, 18, 24, 0.82)';
    ctx.strokeStyle = '#334552';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 12);
    ctx.fill();
    ctx.stroke();

    const cx = gx + gw / 2;
    const r = Math.min(gw * 0.34, 38);
    const cy = gy + r + 18;
    const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
    const norm = Math.min(1, sim.rpm / sp.maxRpm);

    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1);
    ctx.strokeStyle = '#27323c'; ctx.lineWidth = 5; ctx.stroke();

    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * norm);
    ctx.strokeStyle = norm > 0.88 ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = 5; ctx.stroke();

    const na = a0 + (a1 - a0) * norm;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 7), cy + Math.sin(na) * (r - 7));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();

    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText(Math.round(sim.rpm), cx, cy + 2);
    ctx.font = '7.5px monospace'; ctx.fillStyle = '#94a3b8';
    ctx.fillText('RPM', cx, cy + 12);

    const ty = cy + r + 14;
    ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 11px monospace';
    ctx.fillText(Math.round(sim.hp) + ' л.с.', cx, ty);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '10px monospace';
    ctx.fillText(Math.round(sim.torque) + ' Нм', cx, ty + 14);

    ctx.fillStyle = sim.temp > 114 ? '#ef4444' : '#22c55e';
    ctx.font = '10px monospace';
    ctx.fillText(Math.round(sim.temp) + '°C', cx, ty + 30);

    if (sim.boost > 0.02) {
      ctx.fillStyle = '#fb923c';
      ctx.fillText(sim.boost.toFixed(2) + ' бар', cx, ty + 44);
    }

    // Подсказка про вращение
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(148,163,184,0.75)';
    ctx.font = '9.5px monospace';
    ctx.fillText('👆 Крути 3D пальцем', 10, H - 10);

    ctx.restore();
  };
})();
