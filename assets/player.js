/* Centillion Play player v0.2 — blocky avatar, demo bots, HUD hooks,
   tools (placeable blocks, speed coil), emotes, health, zoom/shift-lock. */
(function (root) {
  'use strict';
  function wedgeGeometry() {
    var v = [-0.5,-0.5,-0.5, 0.5,-0.5,-0.5, 0.5,0.5,-0.5, -0.5,0.5,-0.5, -0.5,-0.5,0.5, 0.5,-0.5,0.5];
    var idx = [0,1,2, 0,2,3, 3,2,5, 3,5,4, 0,4,5, 0,5,1, 0,3,4, 1,5,2];
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function partBasis(p) {
    var r = p.rotation, s = p.size;
    return {
      bx: new THREE.Vector3(r[0], r[3], -r[6]).multiplyScalar(s[0]),
      by: new THREE.Vector3(r[1], r[4], -r[7]).multiplyScalar(s[1]),
      bz: new THREE.Vector3(-r[2], -r[5], r[8]).multiplyScalar(s[2]),
      pos: new THREE.Vector3(p.position[0], p.position[1], -p.position[2])
    };
  }
  function shade(hex, f) {
    var c = new THREE.Color(hex || '#a3a2a5'); c.multiplyScalar(f); return c;
  }
  // Floating name tag / speech bubble sprite drawn on a canvas.
  function makeTag() {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    var tex = new THREE.CanvasTexture(cv);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(7.5, 2.34, 1); sp.renderOrder = 20;
    return { sprite: sp, canvas: cv, tex: tex, name: '', health: 100, bubble: '', bubbleUntil: 0 };
  }
  function drawTag(t) {
    var ctx = t.canvas.getContext('2d'); ctx.clearRect(0, 0, 512, 160);
    ctx.textAlign = 'center';
    if (t.bubble) {
      ctx.font = '700 34px Nunito, sans-serif';
      var words = t.bubble.split(' '), lines = [], line = '';
      words.forEach(function (w) {
        if ((line + ' ' + w).trim().length > 22 && line) { lines.push(line); line = w; }
        else line = (line + ' ' + w).trim();
      });
      if (line) lines.push(line); lines = lines.slice(0, 2);
      var bw = 430, bh = 26 + lines.length * 40, bx = (512 - bw) / 2, by = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 20); ctx.fill();
      ctx.beginPath(); ctx.moveTo(246, by + bh - 2); ctx.lineTo(266, by + bh - 2); ctx.lineTo(256, by + bh + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#17203a';
      lines.forEach(function (l, i) { ctx.fillText(l, 256, by + 42 + i * 40); });
    }
    ctx.font = '800 40px Nunito, sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,14,30,0.85)';
    ctx.strokeText(t.name, 256, 128); ctx.fillStyle = '#fff'; ctx.fillText(t.name, 256, 128);
    // health bar
    ctx.fillStyle = 'rgba(10,14,30,0.75)'; ctx.beginPath(); ctx.roundRect(156, 138, 200, 14, 7); ctx.fill();
    ctx.fillStyle = t.health > 35 ? '#51cf66' : '#ff6b6b';
    if (t.health > 0) { ctx.beginPath(); ctx.roundRect(158, 140, 196 * Math.max(0, t.health) / 100, 10, 5); ctx.fill(); }
    t.tex.needsUpdate = true;
  }

  function buildAvatar(cfg) {
    var g = new THREE.Group();
    var mats = {
      head: new THREE.MeshLambertMaterial({ color: cfg.head }),
      torso: new THREE.MeshLambertMaterial({ color: cfg.torso }),
      arms: new THREE.MeshLambertMaterial({ color: cfg.arms }),
      legs: new THREE.MeshLambertMaterial({ color: cfg.legs })
    };
    function box(w, h, d, mat, x, y, z, parent) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); (parent || g).add(m); return m;
    }
    var body = new THREE.Group(); g.add(body);
    box(1.6, 2.0, 0.8, mats.torso, 0, 2.6, 0, body);
    var head = box(1.1, 1.1, 1.1, mats.head, 0, 4.15, 0, body);
    var faceMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    box(0.13, 0.22, 0.04, faceMat, -0.24, 4.28, -0.56, body);
    box(0.13, 0.22, 0.04, faceMat, 0.24, 4.28, -0.56, body);
    box(0.42, 0.09, 0.04, faceMat, 0, 3.95, -0.56, body);
    function limb(w, h, mat, x, y) {
      var pivot = new THREE.Group(); pivot.position.set(x, y, 0); body.add(pivot);
      box(w, h, 0.8, mat, 0, -h / 2 + 0.05, 0, pivot); return pivot;
    }
    var armL = limb(0.7, 2.0, mats.arms, -1.15, 3.55);
    var armR = limb(0.7, 2.0, mats.arms, 1.15, 3.55);
    var legL = limb(0.75, 1.6, mats.legs, -0.42, 1.6);
    var legR = limb(0.75, 1.6, mats.legs, 0.42, 1.6);
    // Hats
    var hats = {};
    var cap = new THREE.Group();
    box(1.24, 0.34, 1.24, new THREE.MeshLambertMaterial({ color: 0xff4757 }), 0, 4.82, 0, cap);
    box(1.24, 0.12, 0.75, new THREE.MeshLambertMaterial({ color: 0xd63040 }), 0, 4.68, -0.95, cap);
    hats.cap = cap; body.add(cap);
    var crown = new THREE.Group();
    var gold = new THREE.MeshLambertMaterial({ color: 0xf5cd30 });
    box(1.05, 0.42, 1.05, gold, 0, 4.9, 0, crown);
    [[-0.4,-0.4],[0.4,-0.4],[-0.4,0.4],[0.4,0.4],[0,0]].forEach(function (p) {
      box(0.24, 0.45, 0.24, gold, p[0], 5.3, p[1], crown);
    });
    hats.crown = crown; body.add(crown);
    var ant = new THREE.Group();
    var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8),
      new THREE.MeshLambertMaterial({ color: 0x8a93b8 }));
    stem.position.set(0.3, 5.1, 0); stem.rotation.z = -0.25; ant.add(stem);
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    bulb.position.set(0.42, 5.58, 0); ant.add(bulb);
    hats.antenna = ant; body.add(ant);
    // Held items
    var heldBlock = box(0.9, 0.9, 0.9, new THREE.MeshLambertMaterial({ color: 0x51cf66 }), 0, -2.0, -0.35, armR);
    var coil = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 18),
        new THREE.MeshLambertMaterial({ color: 0xffd43b }));
      ring.rotation.x = Math.PI / 2; ring.position.y = -1.75 - i * 0.24; coil.add(ring);
    }
    armR.add(coil);
    heldBlock.visible = false; coil.visible = false;
    var tag = makeTag(); tag.sprite.position.set(0, 6.6, 0); g.add(tag.sprite);
    return { group: g, body: body, head: head, armL: armL, armR: armR, legL: legL, legR: legR,
             mats: mats, hats: hats, tag: tag, heldBlock: heldBlock, coil: coil };
  }
  function applyCfg(av, cfg) {
    av.mats.head.color.set(cfg.head); av.mats.torso.color.set(cfg.torso);
    av.mats.arms.color.set(cfg.arms); av.mats.legs.color.set(cfg.legs);
    Object.keys(av.hats).forEach(function (k) { av.hats[k].visible = cfg.hat === k; });
    av.tag.name = cfg.name || 'Player'; drawTag(av.tag);
  }

  var BOT_DEFS = [
    { name: '🤖 Ziggy', cfg: { head: '#c0c8e8', torso: '#7c5cff', arms: '#c0c8e8', legs: '#2b2f4a', hat: 'antenna', name: '🤖 Ziggy' }, off: [7, -6] },
    { name: 'Noob_07', cfg: { head: '#f5cd30', torso: '#0d69ac', arms: '#f5cd30', legs: '#a4bd47', hat: 'none', name: 'Noob_07' }, off: [-8, 4] },
    { name: 'BuilderBee', cfg: { head: '#ffd8a8', torso: '#fab005', arms: '#ffd8a8', legs: '#343a40', hat: 'cap', name: 'BuilderBee' }, off: [4, 9] }
  ];

  function createPlayer(canvas, hud, hooks) {
    hooks = hooks || {};
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b5d9);
    scene.fog = new THREE.Fog(0x87b5d9, 240, 950);
    var camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
    scene.add(new THREE.HemisphereLight(0xdff2ff, 0x8a7a5a, 0.95));
    var sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(120, 220, 80); scene.add(sun);

    var worldGroup = null, colliders = [], grid = new Map(), CELL = 16;
    var spawn = new THREE.Vector3(0, 12, 0);
    var player = { pos: spawn.clone(), vel: new THREE.Vector3(), yaw: Math.PI, pitch: -0.15,
                   grounded: false, fly: false, faceYaw: Math.PI, health: 100 };
    var HALF = 0.85, HEIGHT = 4.7, keys = {}, enabled = true;
    var camDist = 13, camDistCur = 13, shiftLock = false, tool = 0;
    var dragLook = false; // user chose drag-to-look because Pointer Lock is blocked here
    var lockPending = false;
    var walkPhase = 0, walkBlend = 0, emote = null, emoteUntil = 0, squashUntil = 0, wasGrounded = false;
    var fallStart = null, lastHurt = 0, placed = [], placedGroup = new THREE.Group();
    scene.add(placedGroup);
    var myCfg = { head: '#f5cd30', torso: '#0d69ac', arms: '#f5cd30', legs: '#a4bd47', hat: 'none', name: 'Akira' };
    var avatar = buildAvatar(myCfg); applyCfg(avatar, myCfg); scene.add(avatar.group);
    var bots = BOT_DEFS.map(function (d) {
      var av = buildAvatar(d.cfg); applyCfg(av, d.cfg); scene.add(av.group);
      return { def: d, av: av, blend: 0, pos: new THREE.Vector3(), target: new THREE.Vector3(),
               waitUntil: 0, phase: Math.random() * 6, faceYaw: 0, emote: null, emoteUntil: 0, health: 100 };
    });

    function gridKey(x, z) { return x + ',' + z; }
    function addCollider(c) {
      var idx = colliders.length; colliders.push(c);
      var x0 = Math.floor(c.minX / CELL), x1 = Math.floor(c.maxX / CELL);
      var z0 = Math.floor(c.minZ / CELL), z1 = Math.floor(c.maxZ / CELL);
      if ((x1 - x0) * (z1 - z0) > 4000) { var k = 'big'; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(idx); return c; }
      for (var x = x0; x <= x1; x++) for (var z = z0; z <= z1; z++) {
        var kk = gridKey(x, z); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(idx);
      }
      return c;
    }
    function nearby(pos) {
      var out = [], seen = new Set(), lists = [grid.get('big') || []];
      var x0 = Math.floor((pos.x - HALF - 1) / CELL), x1 = Math.floor((pos.x + HALF + 1) / CELL);
      var z0 = Math.floor((pos.z - HALF - 1) / CELL), z1 = Math.floor((pos.z + HALF + 1) / CELL);
      for (var x = x0; x <= x1; x++) for (var z = z0; z <= z1; z++) lists.push(grid.get(gridKey(x, z)) || []);
      lists.forEach(function (list) { list.forEach(function (i) {
        if (seen.has(i)) return; seen.add(i);
        var c = colliders[i];
        if (c.disabled || pos.y > c.maxY + 6 || pos.y + HEIGHT < c.minY - 6) return;
        out.push(c);
      }); });
      return out;
    }
    function overlaps(c, pos) {
      return pos.x + HALF > c.minX && pos.x - HALF < c.maxX &&
             pos.y + HEIGHT > c.minY && pos.y < c.maxY &&
             pos.z + HALF > c.minZ && pos.z - HALF < c.maxZ;
    }
    function moveAxis(axis, amount) {
      if (!amount) return;
      player.pos[axis] += amount;
      var list = nearby(player.pos);
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!overlaps(c, player.pos)) continue;
        if (axis === 'y') {
          if (amount < 0) { player.pos.y = c.maxY; player.grounded = true; }
          else player.pos.y = c.minY - HEIGHT;
          player.vel.y = 0;
        } else {
          var stepTop = c.maxY - player.pos.y;
          if (player.grounded && stepTop > 0 && stepTop <= 1.3) {
            var saved = player.pos.y; player.pos.y = c.maxY;
            var blocked = nearby(player.pos).some(function (c2) { return overlaps(c2, player.pos); });
            if (!blocked) continue;
            player.pos.y = saved;
          }
          if (axis === 'x') player.pos.x = amount > 0 ? c.minX - HALF - 0.001 : c.maxX + HALF + 0.001;
          else player.pos.z = amount > 0 ? c.minZ - HALF - 0.001 : c.maxZ + HALF + 0.001;
        }
      }
    }
    function groundY(x, z, refY) {
      var best = null;
      for (var i = 0; i < colliders.length; i++) {
        var c = colliders[i];
        if (c.disabled || x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
        if (c.maxY <= refY + 4 && (best === null || c.maxY > best)) best = c.maxY;
      }
      return best;
    }
    function setHealth(v, why) {
      player.health = Math.max(0, Math.min(100, v));
      avatar.tag.health = player.health; drawTag(avatar.tag);
      if (hooks.onHealth) hooks.onHealth(Math.round(player.health), why || '');
      if (player.health <= 0) {
        if (hud) hud('Oof! You respawned at spawn.');
        respawn(); player.health = 100; avatar.tag.health = 100; drawTag(avatar.tag);
        if (hooks.onHealth) hooks.onHealth(100, 'respawn');
      }
    }
    function loadWorld(world) {
      if (worldGroup) scene.remove(worldGroup);
      worldGroup = new THREE.Group(); scene.add(worldGroup);
      colliders = []; grid = new Map();
      placed = []; while (placedGroup.children.length) placedGroup.remove(placedGroup.children[0]);
      var groups = {};
      (world.parts || []).forEach(function (p) {
        if (p.transparency >= 0.99) return;
        var kind = p.shape === 'Wedge' || p.shape === 'CornerWedge' ? 'wedge'
          : p.shape === 'Cylinder' ? 'cyl' : p.shape === 'Ball' ? 'ball' : 'box';
        if (p.transparency > 0.02) kind += 'T';
        (groups[kind] = groups[kind] || []).push(p);
        if (p.canCollide) {
          var b = partBasis(p);
          var hx = (Math.abs(b.bx.x) + Math.abs(b.by.x) + Math.abs(b.bz.x)) / 2;
          var hy = (Math.abs(b.bx.y) + Math.abs(b.by.y) + Math.abs(b.bz.y)) / 2;
          var hz = (Math.abs(b.bx.z) + Math.abs(b.by.z) + Math.abs(b.bz.z)) / 2;
          addCollider({ minX: b.pos.x - hx, maxX: b.pos.x + hx, minY: b.pos.y - hy,
                        maxY: b.pos.y + hy, minZ: b.pos.z - hz, maxZ: b.pos.z + hz });
        }
      });
      var cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 18); cyl.rotateZ(Math.PI / 2);
      var geos = { box: new THREE.BoxGeometry(1,1,1), cyl: cyl,
                   ball: new THREE.SphereGeometry(0.5, 18, 12), wedge: wedgeGeometry() };
      Object.keys(groups).forEach(function (kind) {
        var list = groups[kind], transparent = kind.endsWith('T');
        var base = transparent ? kind.slice(0, -1) : kind;
        var mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: transparent,
          opacity: transparent ? 0.45 : 1, depthWrite: !transparent,
          side: base === 'wedge' ? THREE.DoubleSide : THREE.FrontSide });
        var mesh = new THREE.InstancedMesh(geos[base], mat, list.length);
        var color = new THREE.Color(), m = new THREE.Matrix4();
        list.forEach(function (p, i) {
          var b = partBasis(p);
          m.makeBasis(b.bx, b.by, b.bz); m.setPosition(b.pos);
          mesh.setMatrixAt(i, m); color.set(p.color || '#a3a2a5'); mesh.setColorAt(i, color);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.frustumCulled = false; worldGroup.add(mesh);
      });
      (world.lights || []).slice(0, 24).forEach(function (l) {
        if (!l.position || l.enabled === false) return;
        var pt = new THREE.PointLight(new THREE.Color(l.color || '#ffffff'),
          Math.min(2, (l.brightness || 1)), l.range || 30);
        pt.position.set(l.position[0], l.position[1], -l.position[2]);
        worldGroup.add(pt);
      });
      var s = world.spawn || [0, 12, 0];
      spawn.set(s[0], s[1] + 1.2, -s[2]);
      bots.forEach(function (b, i) {
        b.pos.set(spawn.x + b.def.off[0], spawn.y, spawn.z + b.def.off[1]);
        var gy = groundY(b.pos.x, b.pos.z, spawn.y + 6);
        if (gy !== null) b.pos.y = gy;
        b.target.copy(b.pos); b.waitUntil = performance.now() + 800 + i * 700;
      });
      respawn(); setHealth(100);
      if (hooks.onBots) hooks.onBots(bots.map(function (b) { return { name: b.def.name, health: b.health }; }));
    }
    function respawn() {
      player.pos.copy(spawn); player.vel.set(0, 0, 0);
      player.yaw = Math.PI; player.pitch = -0.15; player.faceYaw = Math.PI; fallStart = null;
    }
    function forward() { return { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) }; }
    function placeBlock() {
      if (placed.length >= 80) { if (hud) hud('Block limit reached — right-click to remove some.'); return false; }
      var f = forward();
      var cx = Math.round((player.pos.x + f.x * 4.5) / 1.5) * 1.5;
      var cz = Math.round((player.pos.z + f.z * 4.5) / 1.5) * 1.5;
      var gy = groundY(cx, cz, player.pos.y + 3);
      var base = gy !== null && gy > player.pos.y - 6 ? gy : player.pos.y;
      // Stack on an existing placed block if one is right there.
      placed.forEach(function (p) {
        if (Math.abs(p.mesh.position.x - cx) < 1.6 && Math.abs(p.mesh.position.z - cz) < 1.6)
          base = Math.max(base, p.mesh.position.y + 1.5);
      });
      var size = 3;
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size),
        new THREE.MeshLambertMaterial({ color: shade(myCfg.torso, 1.05) }));
      mesh.position.set(cx, base + size / 2, cz);
      var edge = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),
        new THREE.LineBasicMaterial({ color: 0x10203a }));
      mesh.add(edge); placedGroup.add(mesh);
      var col = addCollider({ minX: cx - size/2, maxX: cx + size/2, minY: base,
                              maxY: base + size, minZ: cz - size/2, maxZ: cz + size/2, placed: true });
      placed.push({ mesh: mesh, col: col });
      if (hud) hud('Block placed (' + placed.length + ') — jump on it! Right-click removes.');
      if (hooks.onPlaced) hooks.onPlaced(placed.length);
      return true;
    }
    function removeBlock() {
      if (!placed.length) { if (hud) hud('No placed blocks to remove.'); return false; }
      var f = forward(), best = null, bestScore = -1e9;
      placed.forEach(function (p, i) {
        var dx = p.mesh.position.x - player.pos.x, dz = p.mesh.position.z - player.pos.z;
        var dist = Math.hypot(dx, dz);
        var score = (dx * f.x + dz * f.z) - dist * 0.4;
        if (dist < 18 && score > bestScore) { bestScore = score; best = i; }
      });
      if (best === null) best = placed.length - 1;
      var p = placed.splice(best, 1)[0];
      p.col.disabled = true; placedGroup.remove(p.mesh);
      if (hud) hud('Block removed (' + placed.length + ' left).');
      if (hooks.onPlaced) hooks.onPlaced(placed.length);
      return true;
    }
    function setTool(n) {
      tool = n;
      avatar.heldBlock.visible = n === 1; avatar.coil.visible = n === 2;
      if (hooks.onTool) hooks.onTool(n);
    }
    function playEmote(name) {
      emote = name; emoteUntil = performance.now() + (name === 'dance' ? 3200 : 2200);
      // Nearby bots wave back — the world feels alive.
      bots.forEach(function (b) {
        if (b.pos.distanceTo(player.pos) < 30) { b.emote = 'wave'; b.emoteUntil = performance.now() + 1800; }
      });
      if (hooks.onEmote) hooks.onEmote(name);
    }
    function say(text) {
      avatar.tag.bubble = text; avatar.tag.bubbleUntil = performance.now() + 4200; drawTag(avatar.tag);
    }
    function botSay(name, text) {
      bots.forEach(function (b) {
        if (b.def.name.indexOf(name) >= 0 || name.indexOf(b.def.name) >= 0) {
          b.av.tag.bubble = text; b.av.tag.bubbleUntil = performance.now() + 4200; drawTag(b.av.tag);
          b.emote = 'wave'; b.emoteUntil = performance.now() + 1600;
        }
      });
    }
    function typing(e) {
      var t = e.target;
      return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    }
    window.addEventListener('keydown', function (e) {
      if (!enabled || typing(e)) return;
      keys[e.code] = true;
      if (e.code === 'KeyR') respawn();
      if (e.code === 'KeyF') { player.fly = !player.fly; player.vel.y = 0;
        if (hud) hud(player.fly ? 'Fly on — Space up, Shift down' : 'Walk mode'); }
      if (e.code === 'Digit1') setTool(0);
      if (e.code === 'Digit2') setTool(1);
      if (e.code === 'Digit3') setTool(2);
      if (e.code === 'Digit4') playEmote('wave');
      if (e.code === 'Digit5') playEmote('dance');
      if (e.code === 'Digit6') playEmote('sit');
      if (e.code === 'KeyE' && tool === 1) placeBlock();
      if (e.code === 'KeyQ') removeBlock();
      if (e.code === 'KeyV') setShiftLock(!shiftLock);
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; });
    function setShiftLock(v, keepCursor) {
      shiftLock = !!v;
      if (hooks.onShiftLock) hooks.onShiftLock(shiftLock);
      if (hud) hud(shiftLock ? 'Shift Lock ON — cursor hidden in the middle (V to toggle)' : 'Shift Lock off');
      // Shift Lock centres + hides the cursor itself; no need to park it
      // in the middle first. keepCursor is for toggling from the pause
      // menu, where the cursor is still needed to click Resume.
      if (shiftLock && !keepCursor) lockCursor();
    }
    /* Bloxd-style cursor: REAL Pointer Lock or nothing. The old
       "fallback" (hide the cursor over the canvas, look with plain
       mouse-move) is what let the cursor wander off the game — the
       physical cursor kept travelling and left the canvas. Now the
       cursor is either locked in the middle (it cannot leave), or
       the page shows its click-to-play overlay / pause menu. If the
       browser or webview blocks Pointer Lock outright, the user can
       pick drag-to-look instead (setDragLook). */
    function lockCursor() {
      if (!enabled || lockPending || document.pointerLockElement === canvas) return;
      // Touch-only devices have no cursor to hide; leave drag-look alone.
      if (window.matchMedia && !window.matchMedia('(pointer: fine)').matches) return;
      if (!canvas.requestPointerLock) {
        if (hooks.onLockError) hooks.onLockError();
        return;
      }
      lockPending = true;
      function done() { lockPending = false; }
      function failed() {
        done();
        if (enabled && document.pointerLockElement !== canvas && hooks.onLockError) {
          hooks.onLockError();
        }
      }
      function plain() {
        try {
          var p2 = canvas.requestPointerLock();
          if (p2 && p2.then) p2.then(done, failed); else done();
        } catch (e) { failed(); }
      }
      try {
        // Raw mouse input where supported (no OS acceleration), like bloxd.
        var p = canvas.requestPointerLock({ unadjustedMovement: true });
        if (p && p.then) {
          p.then(done, function () {
            // Some browsers reject the option itself; retry plain once.
            // A genuine refusal (cooldown / iframe policy) fails again
            // and lands in failed(), which surfaces the overlay.
            if (document.pointerLockElement === canvas) { done(); return; }
            plain();
          });
        } else done();
      } catch (e) { plain(); }
    }
    function unlockCursor() {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    function isCursorHidden() {
      return document.pointerLockElement === canvas;
    }
    function setDragLook(v) { dragLook = !!v; }
    document.addEventListener('pointerlockchange', function () {
      lockPending = false;
      if (hooks.onLockChange) {
        hooks.onLockChange(document.pointerLockElement === canvas);
      }
    });
    document.addEventListener('pointerlockerror', function () {
      lockPending = false;
      if (enabled && hooks.onLockError) hooks.onLockError();
    });
    var dragging = false, lastX = 0, lastY = 0, downAt = 0, downX = 0, downY = 0;
    canvas.addEventListener('pointerdown', function (e) {
      if (!enabled) return;
      if (e.button === 2) { removeBlock(); return; }
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      downAt = performance.now(); downX = e.clientX; downY = e.clientY;
      if (isCursorHidden() && tool === 1) placeBlock();
      else if (e.pointerType === 'mouse' && !dragLook) lockCursor();
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('wheel', function (e) {
      if (!enabled) return;
      e.preventDefault();
      camDist = Math.max(0, Math.min(30, camDist + (e.deltaY > 0 ? 2.2 : -2.2)));
      if (hooks.onZoom) hooks.onZoom(camDist);
    }, { passive: false });
    window.addEventListener('pointerup', function () { dragging = false; });
    window.addEventListener('pointermove', function (e) {
      if (!enabled) return;
      var dx = 0, dy = 0;
      if (document.pointerLockElement === canvas) { dx = e.movementX; dy = e.movementY; }
      else if (dragging) { dx = e.clientX - lastX; dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; }
      else return;
      player.yaw -= dx * 0.0032;
      player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - dy * 0.0032));
    });
    function resize() {
      var w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth);
      var h = canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight);
      if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);

    function animateAvatar(av, phase, moving, airborne, em, now, sit, blend, amp) {
      blend = blend == null ? (moving ? 1 : 0) : blend;
      amp = amp || 1;
      var swing = Math.sin(phase) * 0.85 * amp * blend;
      var idle = Math.sin(now / 900) * 0.05 * (1 - blend);
      var aL = swing + idle, aR = -swing - idle;
      var lL = -swing, lR = swing;
      var bob = Math.abs(Math.sin(phase)) * 0.16 * blend + Math.sin(now / 900) * 0.035 * (1 - blend);
      var twist = Math.sin(phase) * 0.14 * blend;
      if (airborne) { aL = -2.7; aR = -2.7; lL = 0.55; lR = -0.45; bob = 0; twist = 0; }
      if (em === 'wave') { aR = Math.PI; av.armR.rotation.z = Math.sin(now / 130) * 0.55; }
      else av.armR.rotation.z = 0;
      if (em === 'dance') {
        bob = Math.abs(Math.sin(now / 160)) * 0.55;
        twist = Math.sin(now / 320) * 0.7;
        aL = Math.PI + Math.sin(now / 160) * 0.6;
        aR = Math.PI - Math.sin(now / 160) * 0.6;
        lL = Math.sin(now / 160) * 0.7; lR = -Math.sin(now / 160) * 0.7;
      }
      var sitY = 0;
      if (em === 'sit' || sit) { sitY = -1.25; lL = -Math.PI / 2; lR = -Math.PI / 2; aL = 0.25; aR = 0.25; bob = 0; }
      // Smooth toward target pose — no snapping between walk/idle/emote/air.
      var k = 0.35;
      av.armL.rotation.x += (aL - av.armL.rotation.x) * k;
      av.armR.rotation.x += (aR - av.armR.rotation.x) * k;
      av.legL.rotation.x += (lL - av.legL.rotation.x) * k;
      av.legR.rotation.x += (lR - av.legR.rotation.x) * k;
      av.body.position.y += ((bob + sitY) - av.body.position.y) * 0.4;
      av.body.rotation.y += (twist - av.body.rotation.y) * 0.35;
      av.body.rotation.z = Math.sin(phase) * 0.045 * blend;
      // Head stabilised against bob/twist.
      av.head.rotation.y = -av.body.rotation.y * 0.75;
      av.head.position.y = 4.15 - bob * 0.45;
    }
    function lerpAngle(a, b, t) {
      var d = (b - a) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      return a + d * t;
    }
    var last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!enabled) return;
      var running = (keys.ShiftLeft || keys.ShiftRight) && !player.fly;
      var speed = (running ? 30 : 16) * (tool === 2 ? 1.75 : 1);
      var fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      var strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      var sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      var vx = (-sin * fwd + cos * strafe) * speed;
      var vz = (-cos * fwd - sin * strafe) * speed;
      var moving = Math.hypot(vx, vz) > 0.1;
      if (moving && emote) { emote = null; }
      if (player.fly) {
        player.pos.x += vx * dt; player.pos.z += vz * dt;
        player.pos.y += ((keys.Space ? 1 : 0) - ((keys.ShiftLeft || keys.ShiftRight) ? 1 : 0)) * speed * dt;
        player.grounded = false; fallStart = null;
      } else {
        var prevVelY = player.vel.y;
        player.vel.y -= 90 * dt;
        if (keys.Space && player.grounded) { player.vel.y = 34; player.grounded = false; fallStart = null; }
        if (!player.grounded && player.vel.y < 0 && fallStart === null) fallStart = player.pos.y;
        player.grounded = false;
        moveAxis('x', vx * dt); moveAxis('z', vz * dt); moveAxis('y', player.vel.y * dt);
        if (player.grounded && !wasGrounded) {
          squashUntil = now + 160;
          if (fallStart !== null) {
            var fell = fallStart - player.pos.y;
            if (fell > 20) {
              var dmg = Math.min(85, Math.round((fell - 20) * 2.2));
              lastHurt = now; setHealth(player.health - dmg, 'fall');
              if (hud && player.health > 0) hud('Ouch! Fall damage −' + dmg + ' HP');
            }
          }
          fallStart = null;
        }
        if (player.grounded) fallStart = null;
        if (player.pos.y < spawn.y - 250) { respawn(); setHealth(100); }
      }
      wasGrounded = player.grounded;
      if (player.health < 100 && now - lastHurt > 3500) setHealth(player.health + dt * 6, 'regen');
      // Facing
      if (shiftLock) player.faceYaw = player.yaw;
      else if (moving) player.faceYaw = lerpAngle(player.faceYaw, Math.atan2(-vx, -vz), Math.min(1, dt * 12));
      walkBlend += ((moving && player.grounded ? 1 : 0) - walkBlend) * Math.min(1, dt * 9);
      if (walkBlend < 0.01 && !moving) walkBlend = 0;
      walkPhase += dt * speed * 0.62 * Math.max(walkBlend, moving ? 0.35 : 0);
      var swingAmp = tool === 2 ? 1.25 : running ? 1.15 : 1;
      if (typeof window !== 'undefined') {
        window.__centillionAnim = {
          walking: walkBlend > 0.25, blend: +walkBlend.toFixed(3),
          phase: +walkPhase.toFixed(3), speed: moving ? speed : 0,
          grounded: player.grounded, emote: (now < emoteUntil ? emote : null),
          armSwing: +avatar.armL.rotation.x.toFixed(3),
          legSwing: +avatar.legL.rotation.x.toFixed(3)
        };
      }
      avatar.group.position.copy(player.pos);
      avatar.group.rotation.y = player.faceYaw;
      var em = now < emoteUntil ? emote : null;
      animateAvatar(avatar, walkPhase, moving && player.grounded, !player.grounded && !player.fly, em, now, false, walkBlend, swingAmp);
      var squash = now < squashUntil ? 0.82 : 1;
      avatar.body.scale.set(2 - squash > 1.18 ? 1.18 : 1 + (1 - squash) * 0.7, squash, 1);
      if (avatar.tag.bubble && now > avatar.tag.bubbleUntil) { avatar.tag.bubble = ''; drawTag(avatar.tag); }
      // Bots wander near spawn
      bots.forEach(function (b) {
        var bMoving = false;
        if (now > b.waitUntil) {
          var dx = b.target.x - b.pos.x, dz = b.target.z - b.pos.z;
          var dist = Math.hypot(dx, dz);
          if (dist < 1.2) {
            b.waitUntil = now + 1200 + Math.random() * 2600;
            var ang = Math.random() * Math.PI * 2, rad = 6 + Math.random() * 20;
            b.target.set(spawn.x + Math.cos(ang) * rad, b.pos.y, spawn.z + Math.sin(ang) * rad);
          } else {
            bMoving = true;
            b.pos.x += dx / dist * 6.5 * dt; b.pos.z += dz / dist * 6.5 * dt;
            b.faceYaw = lerpAngle(b.faceYaw, Math.atan2(-dx, -dz), Math.min(1, dt * 6));
            b.phase += dt * 7;
          }
        }
        var gy = groundY(b.pos.x, b.pos.z, b.pos.y + 3);
        if (gy !== null) b.pos.y += (gy - b.pos.y) * Math.min(1, dt * 10);
        b.av.group.position.copy(b.pos); b.av.group.rotation.y = b.faceYaw;
        var bem = now < b.emoteUntil ? b.emote : null;
        b.blend += ((bMoving ? 1 : 0) - b.blend) * Math.min(1, dt * 8);
        animateAvatar(b.av, b.phase, bMoving, false, bem, now, false, b.blend, 1);
        if (b.av.tag.bubble && now > b.av.tag.bubbleUntil) { b.av.tag.bubble = ''; drawTag(b.av.tag); }
      });
      // Camera: smooth zoom, first person at min, shift-lock shoulder offset
      camDistCur += (camDist - camDistCur) * Math.min(1, dt * 10);
      var firstPerson = camDistCur < 1.6;
      avatar.group.visible = !firstPerson;
      var headY = player.pos.y + 4.3;
      if (firstPerson) {
        camera.position.set(player.pos.x, headY, player.pos.z);
        var look = new THREE.Vector3(
          player.pos.x - Math.sin(player.yaw) * Math.cos(player.pitch) * 10,
          headY + Math.sin(player.pitch) * 10,
          player.pos.z - Math.cos(player.yaw) * Math.cos(player.pitch) * 10);
        camera.lookAt(look);
      } else {
        var off = shiftLock ? 2.4 : 0;
        var rx = Math.cos(player.yaw) * off, rz = -Math.sin(player.yaw) * off;
        var cx = player.pos.x + rx + Math.sin(player.yaw) * Math.cos(player.pitch) * camDistCur;
        var cy = player.pos.y + 5.2 - Math.sin(player.pitch) * camDistCur;
        var cz = player.pos.z + rz + Math.cos(player.yaw) * Math.cos(player.pitch) * camDistCur;
        camera.position.set(cx, Math.max(cy, player.pos.y + 1.2), cz);
        camera.lookAt(player.pos.x + rx * 0.6, player.pos.y + 4.2, player.pos.z + rz * 0.6);
      }
      if (hooks.onFrame) hooks.onFrame({ firstPerson: firstPerson, shiftLock: shiftLock, camDist: camDistCur, cursorHidden: isCursorHidden() });
      renderer.render(scene, camera);
    }
    resize(); requestAnimationFrame(frame);
    return {
      loadWorld: loadWorld, respawn: respawn, resize: resize,
      setFly: function (v) { player.fly = v; },
      isFly: function () { return player.fly; },
      setEnabled: function (v) { enabled = !!v; if (!enabled) { keys = {}; dragging = false; unlockCursor(); } else resize(); },
      lockCursor: lockCursor, unlockCursor: unlockCursor, isCursorHidden: isCursorHidden,
      setDragLook: setDragLook, isDragLook: function () { return dragLook; },
      isEnabled: function () { return enabled; },
      setAvatar: function (cfg) { myCfg = Object.assign({}, myCfg, cfg); applyCfg(avatar, myCfg); },
      getAvatar: function () { return Object.assign({}, myCfg); },
      setTool: setTool, getTool: function () { return tool; },
      placeBlock: placeBlock, removeBlock: removeBlock,
      placedCount: function () { return placed.length; },
      playEmote: playEmote, say: say, botSay: botSay,
      setShiftLock: setShiftLock, isShiftLock: function () { return shiftLock; },
      setZoom: function (d) { camDist = Math.max(0, Math.min(30, d)); },
      getHealth: function () { return Math.round(player.health); },
      hurt: function (n) { lastHurt = performance.now(); setHealth(player.health - n, 'test'); },
      getBots: function () { return bots.map(function (b) { return { name: b.def.name, health: b.health, x: b.pos.x, y: b.pos.y, z: b.pos.z }; }); },
      getPos: function () { return { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, camDist: camDistCur }; },
      snapshot: function () {
        try { renderer.render(scene, camera); return canvas.toDataURL('image/jpeg', 0.72); }
        catch (e) { return null; }
      }
    };
  }
  root.CentillionPlayer = { createPlayer: createPlayer };
})(typeof window !== 'undefined' ? window : globalThis);
