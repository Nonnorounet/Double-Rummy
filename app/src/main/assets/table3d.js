/* The 3D card table: a square (2 to 4 players), pentagon (5) or hexagon (6) table, one player per side,
   each player's put-downs laid in front of them, the pack and discard in the middle.
   Needs three.min.js (bundled, r159) and art.js. Draws only: the rules stay in engine.js and the page drives it.
   API: Table3D(host, opts) -> { update(view, me), pick(x, y), rectOf(kind, key), focus(seat|null), zoomBy(f), reset(), setTheme(dark), resize(), destroy() } */
(function (root) {
  'use strict';
  const CW = 0.63, CH = 0.88, CT = 0.012;      // card size in table units (5:7)
  const STEP = 0.24;                           // overlap step inside a put-down
  const GAP = 0.22;                            // gap between put-downs
  const SUITC = { H: '#A3392A', D: '#B4562E', S: '#2B3550', C: '#33463F', J: '#8a6a2c' };
  const RK = ['★', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const THEMES = {
    light: { bg: 0xd9dadc, felt: 0xc8c9cc, rim: 0x0c0c0d, line: 0x47484a, shadow: 0x0c0c0d, shadowOp: 0.28, hi: 0x8f1707, zone: 0xbcbdc0 },
    dark: { bg: 0x0c0c0d, felt: 0x1e1f21, rim: 0x3a3b3e, line: 0x5b5c60, shadow: 0x000000, shadowOp: 0.6, hi: 0xa34134, zone: 0x2a2b2e }
  };

  /* seats around a polygon of m sides; which sides are used for n players */
  function sidesFor(n) { return n <= 4 ? 4 : n; }
  function seatSides(n) {
    if (n === 2) return [0, 2];
    if (n === 3) return [0, 1, 3];
    return Array.from({ length: n }, (_, i) => i);
  }

  function Table3D(host, opts) {
    opts = opts || {};
    const THREE = root.THREE;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!opts.preserve });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0); sun.position.set(-3, 10, 6); scene.add(sun);

    let theme = THEMES[opts.dark ? 'dark' : 'light'];
    const world = new THREE.Group(); scene.add(world);           // rotates so that "me" sits nearest the camera
    let tableGrp = null, cardsGrp = new THREE.Group(); world.add(cardsGrp);
    let geo = null;                                              // current table geometry
    const texCache = new Map(); let backTex = null;
    const pickables = [];
    const seatInfo = [];                                         // per seat: {side, normal, centre, along, apothem}
    let last = null, me = 0, n = 0;
    const meshes = new Map();                                    // card id -> mesh (to animate new arrivals)
    const groupBoxes = new Map();                                // put-down id -> its footprint, for highlights
    let hiGrp = null;

    /* ---------- card textures: the watercolour faces from art.js, with the index drawn on ---------- */
    function cardCanvas() { const c = document.createElement('canvas'); c.width = 256; c.height = 358; return c; }
    function drawIndex(ctx, r, s) {
      const col = SUITC[s] || SUITC.J;
      ctx.fillStyle = 'rgba(244,240,232,.85)'; ctx.fillRect(6, 6, 52, 86);
      ctx.fillStyle = col; ctx.font = '700 44px "Space Grotesk", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(RK[r], 32, 12);
      if (r && root.SUIT_PATHS) { ctx.save(); ctx.translate(14, 58); ctx.scale(0.36, 0.3); ctx.fill(new Path2D(root.SUIT_PATHS[s])); ctx.restore(); }
    }
    function edge(ctx) { ctx.lineWidth = 6; ctx.strokeStyle = '#0c0c0d'; ctx.strokeRect(3, 3, 250, 352); }
    function faceTex(c) {
      const key = c.r + c.s;
      if (texCache.has(key)) return texCache.get(key);
      const cv = cardCanvas(), ctx = cv.getContext('2d');
      ctx.fillStyle = '#F4F0E8'; ctx.fillRect(0, 0, 256, 358);
      drawIndex(ctx, c.r, c.s); edge(ctx);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      texCache.set(key, tex);
      if (root.CardArt) {
        const img = new Image();
        img.onload = () => { ctx.drawImage(img, 0, 0, 256, 358); drawIndex(ctx, c.r, c.s); edge(ctx); tex.needsUpdate = true; draw(); };
        img.src = root.CardArt.face(c.r, c.s, false);
      }
      return tex;
    }
    function backTexture() {
      if (backTex) return backTex;
      const cv = cardCanvas(), ctx = cv.getContext('2d');
      ctx.fillStyle = '#3B4558'; ctx.fillRect(0, 0, 256, 358); edge(ctx);
      backTex = new THREE.CanvasTexture(cv); backTex.colorSpace = THREE.SRGBColorSpace; backTex.anisotropy = 8;
      if (root.CardArt) {
        const img = new Image();
        img.onload = () => { ctx.drawImage(img, 0, 0, 256, 358); edge(ctx); backTex.needsUpdate = true; draw(); };
        img.src = root.CardArt.back();
      }
      return backTex;
    }
    const cardGeo = new THREE.BoxGeometry(CW, CT, CH);
    const edgeMat = new THREE.MeshLambertMaterial({ color: 0xe9e4da });
    const matCache = new Map();
    function cardMesh(c, faceUp) {
      const key = faceUp ? c.r + c.s : 'back';
      let top = matCache.get(key);
      if (!top) { top = new THREE.MeshLambertMaterial({ map: faceUp ? faceTex(c) : backTexture() }); matCache.set(key, top); }
      // box faces: +x -x +y -y +z -z ; +y is the face we see
      const m = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, top, edgeMat, edgeMat, edgeMat]);
      return m;
    }
    function hardShadow(w, h) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: theme.shadow, transparent: true, opacity: theme.shadowOp, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.userData.shadow = true; return m;
    }

    /* ---------- the table ---------- */
    function buildTable(nPlayers) {
      if (tableGrp) { world.remove(tableGrp); tableGrp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
      tableGrp = new THREE.Group(); world.add(tableGrp);
      const m = sidesFor(nPlayers);
      const side = nPlayers <= 4 ? 6.6 : 6.2;                     // length of one side
      const ap = side / (2 * Math.tan(Math.PI / m));              // apothem
      const R = ap / Math.cos(Math.PI / m);
      const nrm = k => new THREE.Vector2(-Math.sin(k * 2 * Math.PI / m), Math.cos(k * 2 * Math.PI / m));
      const pts = [];
      for (let k = 0; k < m; k++) { const a = (k + 0.5) * 2 * Math.PI / m; pts.push(new THREE.Vector2(-Math.sin(a) * R, Math.cos(a) * R)); }
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)));
      // rim: a thick near-black slab, the felt sits inset on top
      const rimG = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
      rimG.rotateX(-Math.PI / 2); rimG.translate(0, -0.5, 0);
      const rim = new THREE.Mesh(rimG, new THREE.MeshLambertMaterial({ color: theme.rim })); rim.userData.part = 'rim';
      tableGrp.add(rim);
      const inset = (ap - 0.28) / ap;
      const feltShape = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x * inset, -p.y * inset)));
      const feltG = new THREE.ShapeGeometry(feltShape); feltG.rotateX(-Math.PI / 2);
      const felt = new THREE.Mesh(feltG, new THREE.MeshLambertMaterial({ color: theme.felt })); felt.position.y = 0.002; felt.userData.part = 'felt';
      tableGrp.add(felt);
      // under-shadow: hard offset block, the mono-ui shadow
      const sh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: theme.shadow, transparent: true, opacity: theme.shadowOp * 0.8, depthWrite: false }));
      sh.geometry.rotateX(-Math.PI / 2); sh.position.set(0.35, -1.4, 0.35); sh.userData.part = 'floorShadow';
      tableGrp.add(sh);
      // seats
      seatInfo.length = 0;
      const sides = seatSides(nPlayers);
      sides.forEach((k, i) => {
        const nv = nrm(k), along = new THREE.Vector2(nv.y, -nv.x);   // "right" from that player's point of view
        const zoneDepth = ap - 1.75;                                 // leave the middle for the piles
        seatInfo[i] = { side: k, normal: nv, along, apothem: ap, side_len: side, zoneDepth };
        // each player's zone: a trapezoid that narrows toward the middle, so neighbours never overlap
        const zd = zoneDepth - 0.35, outer = ap - 0.28 - 0.2, half = Math.PI / 2 - Math.PI / m;   // half the corner angle
        const wAt = d => side - 0.4 - 2 * (0.48 + d) / Math.tan(half);                             // usable width d in from the outer edge
        const zw = wAt(0);
        const P = (u, v) => { const q = nv.clone().multiplyScalar(outer - v).add(along.clone().multiplyScalar(u)); return new THREE.Vector3(q.x, 0.004, q.y); };
        const quad = [P(-wAt(0) / 2, 0), P(wAt(0) / 2, 0), P(wAt(zd) / 2, zd), P(-wAt(zd) / 2, zd)];
        const lineG = new THREE.BufferGeometry().setFromPoints([...quad, quad[0]]);
        const zone = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: theme.line, transparent: true, opacity: 0.6 }));
        zone.userData.part = 'zone'; zone.userData.seat = i; tableGrp.add(zone);
        const zsh = new THREE.Shape([0, 1, 2, 3].map(j => new THREE.Vector2(quad[j].x, -quad[j].z)));
        const zp = new THREE.Mesh(new THREE.ShapeGeometry(zsh), new THREE.MeshBasicMaterial({ color: theme.zone, transparent: true, opacity: 0.0, depthWrite: false }));
        zp.geometry.rotateX(-Math.PI / 2); zp.position.y = 0.003;
        zp.userData.pick = { kind: 'zone', seat: i }; zp.userData.zone = i; tableGrp.add(zp);
        const c = nv.clone().multiplyScalar(outer - zd / 2);
        seatInfo[i].wAt = wAt;
        seatInfo[i].zoneCentre = c; seatInfo[i].zoneW = zw; seatInfo[i].zoneD = zd;
      });
      felt.userData.pick = { kind: 'felt' };
      geo = { m, side, ap, R, n: nPlayers };
    }

    /* ---------- placing cards ---------- */
    function seatToWorld(i, u, v) {           // u along the side (player's right), v inward from the zone's outer edge
      const s = seatInfo[i];
      const outer = s.apothem - 0.28 - 0.2;
      const p = s.normal.clone().multiplyScalar(outer - v).add(s.along.clone().multiplyScalar(u));
      return p;
    }
    function layoutGroups(i, groups) {
      // flow put-downs in rows across the zone, starting nearest the player
      const s = seatInfo[i];
      const rowH0 = CH + 0.16, maxWFor = ri => s.wAt(0.18 + ri * rowH0 + CH) - 0.2;
      const rows = []; let row = [], w = 0;
      groups.forEach(g => {
        const gw = CW + (g.cards.length - 1) * STEP;
        if (row.length && w + GAP + gw > maxWFor(rows.length)) { rows.push({ row, w }); row = []; w = 0; }
        w += (row.length ? GAP : 0) + gw; row.push({ g, gw });
      });
      if (row.length) rows.push({ row, w });
      // if rows overflow the zone depth, squeeze the rows together
      const rowH = Math.min(CH + 0.16, (s.zoneD - 0.2) / Math.max(1, rows.length));
      const out = [];
      rows.forEach((r, ri) => {
        let u = -r.w / 2;
        r.row.forEach(({ g, gw }) => { out.push({ g, u0: u, v: 0.18 + CH / 2 + ri * rowH }); u += gw + GAP; });
      });
      return out;
    }

    function addCard(c, faceUp, x, z, rotY, y, tag) {
      const m = cardMesh(c, faceUp);
      m.position.set(x, y, z); m.rotation.y = rotY;
      if (tag) m.userData.pick = tag;
      cardsGrp.add(m); return m;
    }
    function rotFor(i) { const nv = seatInfo[i].normal; return Math.atan2(-nv.x, nv.y); }

    function update(view, meIdx) {
      last = view; me = meIdx == null ? 0 : meIdx;
      if (!geo || geo.n !== view.players.length) { buildTable(view.players.length); placeCamera(true); }
      n = view.players.length;
      // spin the world so that "me" is the side nearest the camera
      world.rotation.y = -rotFor(me);
      // clear cards
      while (cardsGrp.children.length) { const o = cardsGrp.children.pop(); if (o.userData.shadow) o.geometry.dispose(); }
      pickables.length = 0;
      const seen = new Map(); groupBoxes.clear();
      // put-downs
      for (let i = 0; i < n; i++) {
        const mine = view.table.filter(g => g.owner === i);
        const rot = rotFor(i);
        layoutGroups(i, mine).forEach(({ g, u0, v }) => {
          const gw = CW + (g.cards.length - 1) * STEP;
          const mid = seatToWorld(i, u0 + gw / 2, v);
          const sh = hardShadow(gw, CH); sh.position.set(mid.x, 0.004, mid.y); sh.rotation.z = rot;
          // shadow offset: down-right on screen for the owner
          const off = seatInfo[i].along.clone().multiplyScalar(0.05).add(seatInfo[i].normal.clone().multiplyScalar(-0.05));
          sh.position.x += off.x; sh.position.z += off.y; cardsGrp.add(sh);
          groupBoxes.set(g.id, { x: mid.x, z: mid.y, w: gw, h: CH, rot });
          g.cards.forEach((c, k) => {
            const p = seatToWorld(i, u0 + CW / 2 + k * STEP, v);
            const m = addCard(c, true, p.x, p.y, rot, 0.01 + k * 0.004, { kind: 'group', g: g.id, seat: i });
            pickables.push(m); seen.set(c.id, m);
          });
        });
      }
      // other players' hands: a small fan of backs standing at their edge
      for (let i = 0; i < n; i++) {
        if (i === me) continue;
        const cnt = Array.isArray(view.hands[i]) ? view.hands[i].length : view.hands[i];
        const k = Math.min(cnt, 11), rot = rotFor(i), s = seatInfo[i];
        // a fan of backs held just over that player's edge of the table, tipped toward the middle
        const pivot = s.normal.clone().multiplyScalar(s.apothem + 1.25);
        for (let j = 0; j < k; j++) {
          const a = (j - (k - 1) / 2) * 0.16;
          const m = cardMesh({}, false);
          const holder = new THREE.Group();
          holder.position.set(pivot.x, 0.35 + j * 0.006, pivot.y); holder.rotation.order = 'YXZ'; holder.rotation.y = rot + Math.PI; holder.rotation.x = 0.35;
          m.position.set(-Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95 - 0.95 + CH * 0.1); m.rotation.y = -a;
          m.scale.setScalar(0.8); m.userData.pick = { kind: 'seat', seat: i };
          holder.add(m); cardsGrp.add(holder); pickables.push(m);
        }
      }
      // pack and discard in the middle
      const packN = view.packN || 0, dirAlong = seatInfo[me].along, dirIn = seatInfo[me].normal;
      const packPos = dirAlong.clone().multiplyScalar(-0.55), discPos = dirAlong.clone().multiplyScalar(0.55);
      const rotMe = rotFor(me);
      const layers = Math.max(1, Math.min(24, Math.ceil(packN / 4)));
      const psh = hardShadow(CW, CH); psh.position.set(packPos.x + 0.07, 0.004, packPos.y + 0.07); psh.rotation.z = rotMe; cardsGrp.add(psh);
      for (let l = 0; l < layers; l++) {
        const m = addCard({}, false, packPos.x, packPos.y, rotMe + (l % 3 - 1) * 0.01, 0.01 + l * CT, { kind: 'pack' });
        pickables.push(m);
      }
      const top = view.discard && view.discard[view.discard.length - 1];
      if (top) {
        const dsh = hardShadow(CW, CH); dsh.position.set(discPos.x + 0.07, 0.004, discPos.y + 0.07); dsh.rotation.z = rotMe; cardsGrp.add(dsh);
        const under = Math.min(4, (view.discardN || 1) - 1);
        for (let l = 0; l < under; l++) addCard({}, false, discPos.x, discPos.y, rotMe + 0.08 * (l - 1.5), 0.01 + l * CT, { kind: 'disc' });
        const m = addCard(top, true, discPos.x, discPos.y, rotMe - 0.04, 0.01 + under * CT + CT, { kind: 'disc' });
        pickables.push(m);
      }
      // drop the new cards in
      if (!reducedMotion()) seen.forEach((m, id) => { if (!meshes.has(id)) { m.position.y += 0.9; m.userData.fall = 1; } });
      meshes.clear(); seen.forEach((m, id) => meshes.set(id, m));
      draw();
    }

    /* ---------- camera: orbit around the table, zoom, and close-ups on a seat ---------- */
    const cam = { yaw: 0, pitch: 0.95, dist: 16, tx: 0, tz: 0.4 };
    const goal = { ...cam };
    let focusSeat = null;
    function fitDist() {
      // fit the table's width in narrow portrait screens
      const w = host.clientWidth || 390, h = host.clientHeight || 600, aspect = w / h;
      const span = (geo ? (geo.m % 2 ? geo.R + geo.ap : geo.m === 4 ? geo.ap * 2 : geo.R * 2) : 7) + 0.9;
      const vfov = camera.fov * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
      const dW = span / 2 / Math.tan(hfov / 2), dH = span * Math.sin(cam.pitch || 1) / 2 / Math.tan(vfov / 2);
      return Math.max(dW, dH) * 0.96;
    }
    function placeCamera(jump) {
      const base = { yaw: 0, pitch: opts.pitch || 0.95, dist: fitDist(), tx: 0, tz: opts.tz == null ? 0.5 : opts.tz };
      if (focusSeat != null && seatInfo[focusSeat]) {
        const s = seatInfo[focusSeat];
        world.updateMatrixWorld(true);
        const c = new THREE.Vector3(s.zoneCentre.x, 0, s.zoneCentre.y).applyMatrix4(world.matrixWorld);
        const nw = new THREE.Vector3(s.normal.x, 0, s.normal.y).applyMatrix4(new THREE.Matrix4().extractRotation(world.matrixWorld));
        const hfov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
        const d = Math.max(5, (s.zoneW + 0.6) / 2 / Math.tan(hfov / 2));
        Object.assign(goal, { yaw: Math.atan2(nw.x, nw.z), pitch: 1.2, dist: d, tx: c.x - nw.x * 0.15, tz: c.z - nw.z * 0.15 });
      } else Object.assign(goal, base);
      if (jump || reducedMotion()) Object.assign(cam, goal);
      draw();
    }
    function applyCamera() {
      const cx = cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
      const cz = cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
      const cy = Math.sin(cam.pitch) * cam.dist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(cam.tx, 0, cam.tz);
      // shift the picture up so the table clears the hand at the bottom of the screen
      const h = host.clientHeight || 600;
      const lift = opts.bottomInset ? opts.bottomInset() : 0, topIn = opts.topInset ? opts.topInset() : 0;
      camera.setViewOffset(host.clientWidth || 390, h, 0, (lift - topIn) / 2, host.clientWidth || 390, h);
    }
    function reducedMotion() { return root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }

    let raf = 0;
    function draw() { if (!raf) raf = requestAnimationFrame(frame); }
    function frame() {
      raf = 0;
      let moving = false;
      for (const k of ['yaw', 'pitch', 'dist', 'tx', 'tz']) {
        const d = goal[k] - cam[k];
        if (Math.abs(d) > 1e-4) { cam[k] += d * 0.16; moving = true; } else cam[k] = goal[k];
      }
      cardsGrp.children.forEach(m => {
        if (m.userData.fall) { const t = Math.max(0, m.userData.fall - 0.08); m.position.y -= 0.9 * (m.userData.fall - t); m.userData.fall = t; if (t > 0) moving = true; }
      });
      applyCamera();
      renderer.render(scene, camera);
      if (moving) draw();
      if (opts.onFrame) opts.onFrame();
    }

    function resize() {
      const w = host.clientWidth || 390, h = host.clientHeight || 600;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      placeCamera(true);
    }

    /* pointer: one finger orbits, two fingers pinch-zoom, wheel zooms; a tap reports what was hit */
    const ptrs = new Map(); let pinch0 = 0, dist0 = 0, moved = 0, start = null;
    canvas.addEventListener('pointerdown', e => {
      if (!ptrs.size && opts.onPress && opts.onPress(pick(e.clientX, e.clientY), e)) return;
      canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0; start = { x: e.clientX, y: e.clientY, yaw: goal.yaw, pitch: goal.pitch };
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = goal.dist; }
    });
    canvas.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0) { goal.dist = clampDist(dist0 * pinch0 / d); cam.dist = goal.dist; moved = 99; draw(); }
      } else if (start) {
        const dx = e.clientX - start.x, dy = e.clientY - start.y; moved = Math.max(moved, Math.hypot(dx, dy));
        if (moved > 6) {
          const k = 0.006 * Math.min(1.4, goal.dist / 14);
          goal.yaw = start.yaw - dx * k; goal.pitch = Math.max(0.45, Math.min(1.45, start.pitch + dy * k));
          cam.yaw = goal.yaw; cam.pitch = goal.pitch; draw();
        }
      }
    });
    const up = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0;
      if (!ptrs.size && moved <= 6 && opts.onTap) { const hit = pick(e.clientX, e.clientY); opts.onTap(hit, e); }
      if (!ptrs.size) start = null;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); goal.dist = clampDist(goal.dist * (e.deltaY > 0 ? 1.1 : 0.9)); draw(); }, { passive: false });
    function clampDist(d) { const f = fitDist(); return Math.max(f * 0.3, Math.min(f * 1.4, d)); }

    const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
    function pick(x, y) {
      const r = canvas.getBoundingClientRect();
      v2.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, camera);
      const hits = ray.intersectObjects([...pickables, ...tableGrp.children.filter(o => o.userData.pick)], false);
      for (const h of hits) if (h.object.userData.pick) return h.object.userData.pick;
      return null;
    }
    /* screen rectangle of a thing on the table, for the page's flying-card animations */
    function rectOf(kind, key) {
      const r = canvas.getBoundingClientRect();
      let p = null;
      if (kind === 'pack' || kind === 'disc') {
        const d = seatInfo[me].along.clone().multiplyScalar(kind === 'pack' ? -0.55 : 0.55); p = new THREE.Vector3(d.x, 0.1, d.y);
      } else if (kind === 'seat' && seatInfo[key]) {
        const c = seatInfo[key].normal.clone().multiplyScalar(seatInfo[key].apothem + 0.5); p = new THREE.Vector3(c.x, 0.5, c.y);
      } else if (kind === 'card' && meshes.has(key)) p = meshes.get(key).getWorldPosition(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(world.matrixWorld).invert());
      if (!p) return null;
      p.applyMatrix4(world.matrixWorld).project(camera);
      // size of a card at that spot
      const q = p.clone(); const sz = projectedCardW(p);
      const x = r.left + (q.x + 1) / 2 * r.width, y = r.top + (1 - q.y) / 2 * r.height;
      return { left: x - sz / 2, top: y - sz * 0.7, width: sz, height: sz * 1.4 };
    }
    function projectedCardW(ndc) {
      const r = canvas.getBoundingClientRect();
      const a = ndc.clone().unproject(camera), b = a.clone().add(new THREE.Vector3(CW, 0, 0));
      const pa = a.project(camera), pb = b.project(camera);
      return Math.abs(pb.x - pa.x) / 2 * r.width;
    }
    /* where each seat's name plate goes on screen */
    function seatLabels() {
      const r = canvas.getBoundingClientRect(), out = [];
      for (let i = 0; i < n; i++) {
        const s = seatInfo[i]; if (!s) continue;
        const c = s.normal.clone().multiplyScalar(s.apothem + (i === me ? 0.2 : 0.9));
        const p = new THREE.Vector3(c.x, i === me ? 0 : 1.0, c.y).applyMatrix4(world.matrixWorld).project(camera);
        out.push({ seat: i, x: (p.x + 1) / 2 * r.width, y: (1 - p.y) / 2 * r.height, behind: p.z > 1 });
      }
      return out;
    }

    /* outline a drop target: a put-down ({g}), the discard ('disc') or your own zone ('felt') */
    function frame4(w, h, t, col) {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: col, depthWrite: false });
      [[0, h / 2 + t / 2, w + 2 * t, t], [0, -h / 2 - t / 2, w + 2 * t, t], [w / 2 + t / 2, 0, t, h], [-w / 2 - t / 2, 0, t, h]].forEach(([x, z, a, b]) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0, z); g.add(m);
      });
      return g;
    }
    function highlight(tg) {
      const key = tg == null ? '' : typeof tg === 'object' ? 'g' + tg.g : tg;
      if (hiGrp && hiGrp.userData.key === key) return;
      if (hiGrp) { world.remove(hiGrp); hiGrp.traverse(o => o.geometry && o.geometry.dispose()); hiGrp = null; }
      if (!key) { draw(); return; }
      let box = null;
      if (typeof tg === 'object' && groupBoxes.has(tg.g)) box = groupBoxes.get(tg.g);
      else if (tg === 'disc') { const d = seatInfo[me].along.clone().multiplyScalar(0.55); box = { x: d.x, z: d.y, w: CW, h: CH, rot: rotFor(me) }; }
      else if (tg === 'felt') { const s = seatInfo[me]; const c = s.zoneCentre; box = { x: c.x, z: c.y, w: s.wAt(s.zoneD / 2) - 0.2, h: s.zoneD - 0.1, rot: rotFor(me) }; }
      if (!box) { draw(); return; }
      hiGrp = new THREE.Group(); hiGrp.userData.key = key;
      const f = frame4(box.w + 0.12, box.h + 0.12, 0.07, theme.hi); hiGrp.add(f);
      hiGrp.position.set(box.x, 0.09, box.z); hiGrp.rotation.y = box.rot;
      world.add(hiGrp); draw();
    }

    function setTheme(dark) {
      theme = THEMES[dark ? 'dark' : 'light'];
      scene.background = new THREE.Color(theme.bg);
      if (geo) { const nP = geo.n; geo = null; buildTable(nP); }
      if (last) update(last, me); else draw();
    }
    scene.background = new THREE.Color(theme.bg);

    const ro = root.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(host); else root.addEventListener('resize', resize);
    resize();

    return {
      update, pick, rectOf, seatLabels, resize, setTheme, draw, highlight,
      focus(seat) { focusSeat = seat; placeCamera(false); },
      get focused() { return focusSeat; },
      zoomBy(f) { goal.dist = clampDist(goal.dist * f); draw(); },
      reset() { focusSeat = null; placeCamera(false); },
      setPitch(p) { opts.pitch = p; if (focusSeat == null) placeCamera(false); },
      jump() { Object.assign(cam, goal); draw(); },
      destroy() { if (ro) ro.disconnect(); renderer.dispose(); canvas.remove(); }
    };
  }
  root.Table3D = Table3D;
})(typeof window !== 'undefined' ? window : globalThis);
