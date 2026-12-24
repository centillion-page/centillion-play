/*
 * Centillion Play converter v0.1
 * Converts Roblox place/model files (.rbxl, .rbxlx, .rbxm, .rbxmx)
 * into .cworld.json — the world format for play.centillion.page.
 *
 * Works in the browser (window.CentillionConverter) and in Node:
 *   node converter.js MyPlace.rbxl MyPlace.cworld.json [--no-scripts]
 *
 * What converts: parts (box/ball/cylinder/wedge/corner-wedge), MeshParts
 * (mesh/texture IDs kept for the asset step), spawns, decals/textures,
 * lights, script source (stored, NOT run), hierarchy paths, stats.
 * What doesn't yet: Terrain voxels, GUI, animations, joints/physics
 * constraints, and running Luau. Those are counted in stats.unsupported
 * so nothing silently disappears.
 *
 * Only convert places you made or have the rights to use.
 */
(function (root) {
  'use strict';

  var PART_CLASSES = {
    Part: 1, MeshPart: 1, WedgePart: 1, CornerWedgePart: 1, TrussPart: 1,
    SpawnLocation: 1, Seat: 1, VehicleSeat: 1, UnionOperation: 1,
    NegateOperation: 1, IntersectOperation: 1, Terrain: 0
  };
  var SCRIPT_CLASSES = { Script: 1, LocalScript: 1, ModuleScript: 1 };
  var SHAPE_NAMES = ['Ball', 'Block', 'Cylinder', 'Wedge', 'CornerWedge'];
  var MATERIAL_NAMES = {
    256: 'Plastic', 272: 'SmoothPlastic', 288: 'Neon', 512: 'Wood',
    528: 'WoodPlanks', 784: 'Marble', 800: 'Slate', 816: 'Concrete',
    832: 'Granite', 848: 'Brick', 864: 'Pebble', 880: 'Cobblestone',
    896: 'Rock', 912: 'Sandstone', 1056: 'DiamondPlate', 1088: 'Metal',
    1280: 'Grass', 1536: 'Ice', 1568: 'Glass', 1792: 'Snow', 2048: 'Sand',
    2304: 'Fabric'
  };
  // BrickColor number -> RGB (standard palette, common entries)
  var BRICK_COLORS = {
    1:[242,243,243],2:[161,165,162],3:[249,233,153],5:[215,197,154],
    6:[194,218,184],9:[232,186,200],11:[128,187,219],12:[203,132,66],
    18:[204,142,105],21:[196,40,28],22:[193,202,222],23:[13,105,172],
    24:[245,205,48],25:[98,71,50],26:[27,42,53],27:[109,110,108],
    28:[40,127,71],29:[161,196,140],36:[215,197,154],37:[75,151,75],
    38:[160,95,53],39:[193,202,222],40:[236,236,236],41:[205,205,205],
    42:[164,189,71],44:[245,205,48],45:[173,195,208],47:[217,133,65],
    48:[72,91,67],49:[248,248,248],50:[236,236,236],100:[238,233,233],
    101:[218,134,122],102:[110,153,202],103:[199,210,216],104:[107,50,124],
    105:[226,155,64],106:[218,133,65],107:[0,143,156],108:[104,92,104],
    110:[67,84,98],111:[203,132,66],112:[104,92,104],113:[255,102,204],
    115:[199,210,216],116:[0,255,255],118:[164,189,71],119:[164,189,71],
    120:[209,224,196],121:[234,184,146],122:[211,111,76],123:[151,0,0],
    124:[114,94,201],125:[238,175,195],126:[206,175,150],127:[222,197,154],
    128:[139,126,102],131:[156,163,168],133:[214,121,57],134:[255,255,0],
    135:[116,134,157],136:[135,121,112],137:[212,155,75],138:[161,132,94],
    140:[0,32,96],141:[39,70,45],142:[13,105,172],143:[98,71,50],
    144:[151,0,0],145:[80,109,133],146:[98,134,193],147:[215,197,154],
    148:[102,82,62],149:[40,40,40],150:[255,175,175],151:[120,144,130],
    152:[161,165,162],153:[149,121,119],154:[123,47,47],155:[85,85,85],
    156:[255,0,0],157:[255,175,0],158:[255,255,0],159:[0,255,0],
    160:[0,255,255],161:[0,0,255],162:[255,0,255],163:[170,85,0],
    164:[85,170,0],165:[0,170,85],166:[0,85,170],167:[85,0,170],
    168:[170,0,85],176:[128,187,219],177:[245,205,48],178:[215,197,154],
    179:[161,165,162],180:[27,42,53],181:[196,40,28],182:[13,105,172],
    183:[40,127,71],184:[245,205,48],185:[173,195,208],186:[160,95,53],
    187:[109,110,108],188:[255,102,204],189:[193,202,222],190:[226,155,64],
    191:[107,50,124],192:[123,46,47],193:[193,202,222],194:[163,162,165],
    195:[40,127,71],196:[98,71,50],197:[196,40,28],198:[13,105,172],
    199:[89,90,86],200:[27,42,53],201:[161,165,162],202:[128,187,219],
    203:[245,205,48],204:[215,197,154],205:[173,195,208],206:[40,127,71],
    207:[196,40,28],208:[229,228,223],209:[255,175,175],210:[127,142,100],
    211:[165,148,115],212:[199,210,216],213:[205,205,205],214:[40,40,40],
    215:[255,255,255],216:[151,0,0],217:[98,71,50],218:[255,102,204],
    219:[0,143,156],220:[164,189,71],221:[255,175,0],222:[255,255,0],
    223:[0,255,255],224:[0,0,255],225:[255,0,255],226:[253,234,141],
    1001:[248,248,248],1002:[205,205,205],1003:[17,17,17],1004:[255,0,0],
    1005:[213,115,61],1006:[255,175,0],1007:[255,255,0],1008:[0,255,0],
    1009:[0,255,255],1010:[0,0,255],1011:[0,32,96],1012:[33,84,185],
    1013:[4,175,236],1014:[124,50,35],1015:[255,102,204],1016:[255,0,255],
    1017:[151,0,0],1018:[40,127,71],1019:[89,215,193],1020:[164,189,71],
    1021:[111,113,71],1022:[255,175,175],1023:[193,202,222],1024:[255,255,255],
    1025:[0,0,0],1026:[128,128,128],1027:[159,243,233],1028:[255,175,0],
    1029:[255,102,204],1030:[0,255,0],1031:[255,0,0],1032:[0,0,255]
  };

  function r5(n) { return Math.round(n * 100000) / 100000; }
  function vec(a) { return a ? a.map(r5) : a; }
  function hex(rgb) {
    return '#' + rgb.map(function (c) {
      c = Math.max(0, Math.min(255, Math.round(c)));
      return (c < 16 ? '0' : '') + c.toString(16);
    }).join('');
  }
  function colorOf(props) {
    var c = props.Color3uint8 || props.Color;
    if (Array.isArray(c) && c.length === 3) {
      // Color3 floats are 0..1, Color3uint8 ints are 0..255
      if (c.every(function (v) { return v <= 1.001; }) && props.Color3uint8 === undefined)
        return hex(c.map(function (v) { return v * 255; }));
      return hex(c);
    }
    var bc = props.BrickColor;
    if (typeof bc === 'number' && BRICK_COLORS[bc]) return hex(BRICK_COLORS[bc]);
    return '#a3a2a5';
  }

  /* ---------------- XML (.rbxlx / .rbxmx) ---------------- */

  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, function (m, e) {
      if (e === 'lt') return '<'; if (e === 'gt') return '>';
      if (e === 'amp') return '&'; if (e === 'quot') return '"';
      if (e === 'apos') return "'";
      var code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    });
  }

  // Tiny XML tree parser (enough for Roblox XML; no DOM needed, runs in Node too)
  function parseXml(text) {
    var rootNode = { tag: '#root', attrs: {}, children: [], text: '' };
    var stack = [rootNode], i = 0, n = text.length;
    while (i < n) {
      var lt = text.indexOf('<', i);
      if (lt === -1) { stack[stack.length - 1].text += decodeEntities(text.slice(i)); break; }
      if (lt > i) stack[stack.length - 1].text += decodeEntities(text.slice(i, lt));
      if (text.startsWith('<![CDATA[', lt)) {
        var end = text.indexOf(']]>', lt);
        if (end === -1) throw new Error('Unterminated CDATA section');
        stack[stack.length - 1].text += text.slice(lt + 9, end);
        i = end + 3; continue;
      }
      if (text.startsWith('<!--', lt)) {
        var e2 = text.indexOf('-->', lt); i = e2 === -1 ? n : e2 + 3; continue;
      }
      if (text.startsWith('<?', lt) || text.startsWith('<!', lt)) {
        var e3 = text.indexOf('>', lt); i = e3 === -1 ? n : e3 + 1; continue;
      }
      var gt = text.indexOf('>', lt);
      if (gt === -1) throw new Error('Unterminated XML tag');
      var inside = text.slice(lt + 1, gt);
      i = gt + 1;
      if (inside[0] === '/') { if (stack.length > 1) stack.pop(); continue; }
      var selfClose = inside.endsWith('/');
      if (selfClose) inside = inside.slice(0, -1);
      var m = inside.match(/^([A-Za-z0-9_:-]+)([\s\S]*)$/);
      if (!m) continue;
      var node = { tag: m[1], attrs: {}, children: [], text: '' };
      var attrRe = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"|([A-Za-z0-9_:-]+)\s*=\s*'([^']*)'/g, am;
      while ((am = attrRe.exec(m[2]))) node.attrs[am[1] || am[3]] = decodeEntities(am[2] || am[4] || '');
      stack[stack.length - 1].children.push(node);
      if (!selfClose) stack.push(node);
    }
    return rootNode;
  }

  function xmlPropValue(el) {
    var t = el.text.trim(), kids = {};
    el.children.forEach(function (c) { kids[c.tag] = c.text.trim(); });
    switch (el.tag) {
      case 'bool': return t === 'true';
      case 'int': case 'token': case 'int64': return parseInt(t, 10);
      case 'float': case 'double': return parseFloat(t);
      case 'Vector3': case 'Vector3int16':
        return [parseFloat(kids.X || 0), parseFloat(kids.Y || 0), parseFloat(kids.Z || 0)];
      case 'Vector2':
        return [parseFloat(kids.X || 0), parseFloat(kids.Y || 0)];
      case 'Color3':
        return [parseFloat(kids.R || 0), parseFloat(kids.G || 0), parseFloat(kids.B || 0)];
      case 'Color3uint8': {
        var v = parseInt(t, 10) >>> 0;
        return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
      }
      case 'CoordinateFrame': case 'OptionalCoordinateFrame':
        return {
          position: [parseFloat(kids.X || 0), parseFloat(kids.Y || 0), parseFloat(kids.Z || 0)],
          rotation: ['R00','R01','R02','R10','R11','R12','R20','R21','R22']
            .map(function (k) { return parseFloat(kids[k] || (k[1] === k[2] ? 1 : 0)); })
        };
      case 'ContentId': case 'Content':
        return kids.url || t || '';
      case 'UDim': return [parseFloat(kids.S || 0), parseInt(kids.O || 0, 10)];
      case 'UDim2': return {
        x: [parseFloat(kids.XS || 0), parseInt(kids.XO || 0, 10)],
        y: [parseFloat(kids.YS || 0), parseInt(kids.YO || 0, 10)]
      };
      case 'NumberRange': return [parseFloat(kids.Min || 0), parseFloat(kids.Max || 0)];
      case 'Ref': return t === 'null' ? -1 : parseInt(t.replace(/^RBX/, ''), 10);
      default: return el.text; // string, ProtectedString, BinaryString, etc.
    }
  }

  function instancesFromXml(text) {
    var tree = parseXml(text);
    var roblox = tree.children.find(function (c) { return c.tag === 'roblox'; });
    if (!roblox) throw new Error('Not a Roblox XML file (no <roblox> root)');
    var instances = [], nextId = 0;
    function walk(item, parentId) {
      var inst = {
        id: nextId++, className: item.attrs.class || 'Instance',
        referent: item.attrs.referent || null, parentId: parentId, props: {}
      };
      instances.push(inst);
      item.children.forEach(function (child) {
        if (child.tag === 'Properties') {
          child.children.forEach(function (p) {
            if (p.attrs.name) inst.props[p.attrs.name] = xmlPropValue(p);
          });
        } else if (child.tag === 'Item') walk(child, inst.id);
      });
      return inst;
    }
    roblox.children.forEach(function (c) { if (c.tag === 'Item') walk(c, -1); });
    return instances;
  }

  /* ---------------- Binary (.rbxl / .rbxm) ---------------- */

  function lz4Decompress(src, expectedLen) {
    var out = new Uint8Array(expectedLen), ip = 0, op = 0;
    while (ip < src.length) {
      var token = src[ip++];
      var litLen = token >> 4;
      if (litLen === 15) { var b; do { b = src[ip++]; litLen += b; } while (b === 255); }
      out.set(src.subarray(ip, ip + litLen), op); ip += litLen; op += litLen;
      if (ip >= src.length) break;
      var offset = src[ip] | (src[ip + 1] << 8); ip += 2;
      var matchLen = token & 15;
      if (matchLen === 15) { var b2; do { b2 = src[ip++]; matchLen += b2; } while (b2 === 255); }
      matchLen += 4;
      var start = op - offset;
      for (var k = 0; k < matchLen; k++) out[op++] = out[start + k];
    }
    return out.subarray(0, op);
  }

  function zstdDecompress(src, expectedLen) {
    if (root.fzstd && root.fzstd.decompress)
      return root.fzstd.decompress(src, new Uint8Array(expectedLen));
    if (typeof require === 'function') {
      try {
        var zlib = require('zlib');
        if (zlib.zstdDecompressSync) return new Uint8Array(zlib.zstdDecompressSync(src));
      } catch (e) { /* fall through */ }
    }
    throw new Error('This file uses ZSTD-compressed chunks and no ZSTD decoder is loaded. ' +
      'Load vendor/fzstd.min.js before converter.js, or save the place as .rbxlx in Studio.');
  }

  // Interleaved big-endian u32 array -> array of u32
  function interleavedU32(bytes, offset, count) {
    var out = new Array(count);
    for (var i = 0; i < count; i++) {
      out[i] = ((bytes[offset + i] << 24) | (bytes[offset + count + i] << 16) |
                (bytes[offset + 2 * count + i] << 8) | bytes[offset + 3 * count + i]) >>> 0;
    }
    return out;
  }
  function unzigzag(u) { return (u >>> 1) ^ -(u & 1); }
  var f32buf = new DataView(new ArrayBuffer(4));
  function robloxFloat(u) { // sign bit lives in bit 0
    f32buf.setUint32(0, ((u >>> 1) | ((u & 1) << 31)) >>> 0);
    return f32buf.getFloat32(0);
  }
  function interleavedFloats(bytes, offset, count) {
    return interleavedU32(bytes, offset, count).map(robloxFloat);
  }
  function referents(bytes, offset, count) {
    var raw = interleavedU32(bytes, offset, count), out = [], acc = 0;
    for (var i = 0; i < count; i++) { acc += unzigzag(raw[i]); out.push(acc); }
    return out;
  }

  var CFRAME_IDS = { // id -> [xDeg, yDeg, zDeg], applied Y -> X -> Z
    0x02:[0,0,0],0x03:[90,0,0],0x05:[0,180,180],0x06:[-90,0,0],0x07:[0,180,90],
    0x09:[0,90,90],0x0a:[0,0,90],0x0c:[0,-90,90],0x0d:[-90,-90,0],0x0e:[0,-90,0],
    0x10:[90,-90,0],0x11:[0,90,180],0x14:[0,180,0],0x15:[-90,-180,0],0x17:[0,0,180],
    0x18:[90,180,0],0x19:[0,0,-90],0x1b:[0,-90,-90],0x1c:[0,-180,-90],0x1e:[0,90,-90],
    0x1f:[90,90,0],0x20:[0,90,0],0x22:[-90,90,0],0x23:[0,-90,180]
  };
  function matMul(a, b) {
    var o = new Array(9);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++)
      o[r * 3 + c] = a[r*3]*b[c] + a[r*3+1]*b[3+c] + a[r*3+2]*b[6+c];
    return o;
  }
  function rotationFromId(id) {
    var a = CFRAME_IDS[id]; if (!a) return [1,0,0,0,1,0,0,0,1];
    var d = Math.PI / 180, x = a[0]*d, y = a[1]*d, z = a[2]*d;
    var Rx = [1,0,0, 0,Math.cos(x),-Math.sin(x), 0,Math.sin(x),Math.cos(x)];
    var Ry = [Math.cos(y),0,Math.sin(y), 0,1,0, -Math.sin(y),0,Math.cos(y)];
    var Rz = [Math.cos(z),-Math.sin(z),0, Math.sin(z),Math.cos(z),0, 0,0,1];
    return matMul(Rz, matMul(Rx, Ry)).map(function (v) { return Math.round(v); });
  }

  var WANTED_PROPS = {
    Name:1, Source:1, size:1, Size:1, CFrame:1, BrickColor:1, Color:1,
    Color3uint8:1, Transparency:1, Reflectance:1, CanCollide:1, Anchored:1,
    shape:1, Shape:1, Material:1, MeshId:1, TextureID:1, TextureId:1,
    Texture:1, Face:1, Disabled:1, Text:1, Brightness:1, Range:1, Angle:1,
    Enabled:1, Offset:1, Scale:1, MeshType:1, VertexColor:1, TeamColor:1,
    Neutral:1, AllowTeamChangeOnTouch:1, Duration:1, Value:1, Archivable:1,
    CastShadow:1, Locked:1, Massless:1, CanQuery:1, CanTouch:1
  };

  function decodePropValues(bytes, offset, typeId, count, sharedStrings) {
    var i, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    switch (typeId) {
      case 0x01: { // String
        var out = [], p = offset, dec = new TextDecoder();
        for (i = 0; i < count; i++) {
          var len = dv.getUint32(p, true); p += 4;
          out.push(dec.decode(bytes.subarray(p, p + len))); p += len;
        }
        return out;
      }
      case 0x02: return Array.from(bytes.subarray(offset, offset + count), function (b) { return b !== 0; });
      case 0x03: return interleavedU32(bytes, offset, count).map(unzigzag);
      case 0x04: return interleavedFloats(bytes, offset, count);
      case 0x05: {
        var o5 = []; for (i = 0; i < count; i++) o5.push(dv.getFloat64(offset + i * 8, true));
        return o5;
      }
      case 0x0b: return interleavedU32(bytes, offset, count); // BrickColor
      case 0x0c: { // Color3
        var r = interleavedFloats(bytes, offset, count),
            g = interleavedFloats(bytes, offset + 4 * count, count),
            b = interleavedFloats(bytes, offset + 8 * count, count);
        return r.map(function (_, i2) { return [r[i2], g[i2], b[i2]]; });
      }
      case 0x0e: { // Vector3
        var x = interleavedFloats(bytes, offset, count),
            y = interleavedFloats(bytes, offset + 4 * count, count),
            z = interleavedFloats(bytes, offset + 8 * count, count);
        return x.map(function (_, i2) { return [x[i2], y[i2], z[i2]]; });
      }
      case 0x10: case 0x1e: { // CFrame / OptionalCFrame
        var p2 = offset;
        if (typeId === 0x1e) p2 += 1; // inner type id byte (0x10)
        var rots = [];
        for (i = 0; i < count; i++) {
          var id = bytes[p2++];
          if (id === 0) {
            var rot = [];
            for (var k = 0; k < 9; k++) { rot.push(dv.getFloat32(p2, true)); p2 += 4; }
            rots.push(rot);
          } else rots.push(rotationFromId(id));
        }
        var px = interleavedFloats(bytes, p2, count),
            py = interleavedFloats(bytes, p2 + 4 * count, count),
            pz = interleavedFloats(bytes, p2 + 8 * count, count);
        return rots.map(function (rot, i2) {
          return { position: [px[i2], py[i2], pz[i2]], rotation: rot };
        });
      }
      case 0x12: return interleavedU32(bytes, offset, count); // Enum
      case 0x13: return referents(bytes, offset, count);     // Referent
      case 0x1a: { // Color3uint8: R array, G array, B array
        var o1a = [];
        for (i = 0; i < count; i++)
          o1a.push([bytes[offset + i], bytes[offset + count + i], bytes[offset + 2 * count + i]]);
        return o1a;
      }
      case 0x1c: // SharedString index
        return interleavedU32(bytes, offset, count).map(function (idx) {
          return sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        });
      case 0x1d: return new Array(count).fill('[Luau bytecode — not converted]');
      default: return null; // unknown/unneeded type: whole PROP chunk skipped
    }
  }

  function instancesFromBinary(bytes) {
    var magic = '<roblox!';
    for (var i = 0; i < 8; i++)
      if (bytes[i] !== magic.charCodeAt(i)) throw new Error('Not a Roblox binary file (bad magic)');
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var pos = 32, classes = {}, byReferent = {}, instances = [], sharedStrings = [];
    var dec = new TextDecoder();
    function readString(b, p) {
      var len = new DataView(b.buffer, b.byteOffset + p, 4).getUint32(0, true);
      return { value: dec.decode(b.subarray(p + 4, p + 4 + len)), next: p + 4 + len };
    }
    while (pos + 16 <= bytes.length) {
      var name = dec.decode(bytes.subarray(pos, pos + 4)).replace(/\0+$/, '');
      var compLen = dv.getUint32(pos + 4, true);
      var rawLen = dv.getUint32(pos + 8, true);
      pos += 16;
      var body;
      if (compLen === 0) { body = bytes.subarray(pos, pos + rawLen); pos += rawLen; }
      else {
        var comp = bytes.subarray(pos, pos + compLen); pos += compLen;
        if (comp[0] === 0x28 && comp[1] === 0xb5 && comp[2] === 0x2f && comp[3] === 0xfd)
          body = zstdDecompress(comp, rawLen);
        else body = lz4Decompress(comp, rawLen);
      }
      if (name === 'END') break;
      var bdv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      if (name === 'SSTR') {
        var count = bdv.getUint32(4, true), p = 8;
        for (i = 0; i < count; i++) {
          p += 16; var s = readString(body, p); sharedStrings.push(s.value); p = s.next;
        }
      } else if (name === 'INST') {
        var classId = bdv.getUint32(0, true);
        var cn = readString(body, 4); p = cn.next;
        var isService = body[p++], nInst = bdv.getUint32(p, true); p += 4;
        var refs = referents(body, p, nInst);
        classes[classId] = { className: cn.value, refs: refs };
        refs.forEach(function (ref) {
          var inst = { id: instances.length, className: cn.value, referent: ref, parentId: -1, props: {} };
          instances.push(inst); byReferent[ref] = inst;
        });
        void isService;
      } else if (name === 'PROP') {
        var cid = bdv.getUint32(0, true);
        var pn = readString(body, 4); p = pn.next;
        var typeId = body[p++];
        var cls = classes[cid];
        if (cls && WANTED_PROPS[pn.value]) {
          var values = decodePropValues(body, p, typeId, cls.refs.length, sharedStrings);
          if (values) cls.refs.forEach(function (ref, idx) {
            if (byReferent[ref]) byReferent[ref].props[pn.value] = values[idx];
          });
        }
      } else if (name === 'PRNT') {
        var nPairs = bdv.getUint32(1, true);
        var children = referents(body, 5, nPairs);
        var parents = referents(body, 5 + 4 * nPairs, nPairs);
        children.forEach(function (childRef, idx) {
          var child = byReferent[childRef], parent = byReferent[parents[idx]];
          if (child) child.parentId = parent ? parent.id : -1;
        });
      }
    }
    return instances;
  }

  /* ---------------- Instances -> .cworld.json ---------------- */

  function buildWorld(instances, meta, options) {
    options = options || {};
    var byId = {};
    instances.forEach(function (inst) { byId[inst.id] = inst; });
    function nameOf(inst) { return (inst.props && inst.props.Name) || inst.className; }
    function pathOf(inst) {
      var parts = [], cur = inst, guard = 0;
      while (cur && guard++ < 64) { parts.unshift(nameOf(cur)); cur = byId[cur.parentId]; }
      return parts.join('/');
    }

    var parts = [], partById = {}, spawns = [], scripts = [], lights = [];
    var classCounts = {}, unsupported = {};
    instances.forEach(function (inst) {
      classCounts[inst.className] = (classCounts[inst.className] || 0) + 1;
    });

    instances.forEach(function (inst) {
      var p = inst.props || {};
      if (PART_CLASSES[inst.className]) {
        var cf = p.CFrame || { position: [0, 0, 0], rotation: [1,0,0,0,1,0,0,0,1] };
        var size = p.size || p.Size || [4, 1, 2];
        var shapeId = (p.shape !== undefined ? p.shape : p.Shape);
        var shape = inst.className === 'WedgePart' ? 'Wedge'
          : inst.className === 'CornerWedgePart' ? 'CornerWedge'
          : (SHAPE_NAMES[shapeId] || 'Block');
        var part = {
          id: inst.id, name: nameOf(inst), class: inst.className, shape: shape,
          size: vec(size), position: vec(cf.position), rotation: vec(cf.rotation),
          color: colorOf(p),
          transparency: r5(p.Transparency || 0),
          reflectance: r5(p.Reflectance || 0),
          canCollide: p.CanCollide !== false,
          anchored: !!p.Anchored,
          material: MATERIAL_NAMES[p.Material] || (p.Material !== undefined ? 'Material' + p.Material : 'Plastic'),
          path: pathOf(inst)
        };
        if (p.MeshId) part.meshId = p.MeshId;
        if (p.TextureID || p.TextureId) part.textureId = p.TextureID || p.TextureId;
        parts.push(part); partById[inst.id] = part;
        if (inst.className === 'SpawnLocation')
          spawns.push({ name: part.name, position: part.position, path: part.path });
      } else if (SCRIPT_CLASSES[inst.className]) {
        var entry = {
          name: nameOf(inst), class: inst.className, path: pathOf(inst),
          disabled: !!p.Disabled, lines: 0
        };
        if (options.includeScripts !== false && typeof p.Source === 'string') {
          entry.source = p.Source;
          entry.lines = p.Source ? p.Source.split('\n').length : 0;
        }
        scripts.push(entry);
      }
    });

    // Second pass: things that attach to parts
    instances.forEach(function (inst) {
      var p = inst.props || {}, parentPart = partById[inst.parentId];
      if (inst.className === 'Decal' || inst.className === 'Texture') {
        if (parentPart) {
          (parentPart.decals = parentPart.decals || []).push({
            class: inst.className, face: p.Face, texture: p.Texture || p.TextureID || ''
          });
        } else unsupported[inst.className] = (unsupported[inst.className] || 0) + 1;
      } else if (/Mesh$/.test(inst.className) && inst.className !== 'MeshPart') {
        if (parentPart) {
          parentPart.mesh = {
            class: inst.className, meshType: p.MeshType,
            meshId: p.MeshId || '', textureId: p.TextureId || p.TextureID || '',
            scale: p.Scale ? vec(p.Scale) : undefined,
            offset: p.Offset ? vec(p.Offset) : undefined,
            vertexColor: p.VertexColor ? vec(p.VertexColor) : undefined
          };
        } else unsupported[inst.className] = (unsupported[inst.className] || 0) + 1;
      } else if (inst.className === 'PointLight' || inst.className === 'SpotLight' ||
                 inst.className === 'SurfaceLight') {
        lights.push({
          class: inst.className, path: pathOf(inst),
          position: parentPart ? parentPart.position : null,
          color: colorOf(p), brightness: p.Brightness, range: p.Range,
          angle: p.Angle, enabled: p.Enabled !== false
        });
      } else if (!PART_CLASSES[inst.className] && !SCRIPT_CLASSES[inst.className] &&
                 ['Workspace','Model','Folder','Tool','Accessory','Hat','Character',
                  'StarterPack','StarterGui','StarterPlayer','Lighting','Players',
                  'ReplicatedStorage','ServerStorage','ServerScriptService',
                  'SoundService','Teams','Team','DataModel'].indexOf(inst.className) === -1 &&
                 !/Service$/.test(inst.className)) {
        unsupported[inst.className] = (unsupported[inst.className] || 0) + 1;
      }
    });

    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    parts.forEach(function (part) {
      for (var a = 0; a < 3; a++) {
        var half = Math.abs(part.size[a]) / 2;
        min[a] = Math.min(min[a], part.position[a] - half);
        max[a] = Math.max(max[a], part.position[a] + half);
      }
    });
    if (!parts.length) { min = [0,0,0]; max = [0,0,0]; }

    return {
      format: 'centillion-world',
      version: 1,
      name: meta.name,
      source: meta.source,
      convertedAt: new Date().toISOString(),
      spawn: spawns.length ? spawns[0].position : [0, Math.max(10, max[1] + 5), 0],
      spawns: spawns,
      bounds: { min: vec(min), max: vec(max) },
      stats: {
        instances: instances.length, parts: parts.length,
        scripts: scripts.length, lights: lights.length,
        classCounts: classCounts, unsupported: unsupported
      },
      parts: parts,
      lights: lights,
      scripts: scripts,
      notes: [
        'Script source is stored for the Luau compatibility step; it is not run by the player yet.',
        'Mesh/texture asset IDs are kept as-is; resolving them to files is a separate import step.',
        'Terrain voxels, GUI and animations are counted in stats.unsupported, not converted yet.'
      ]
    };
  }

  function convert(buffer, fileName, options) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var base = (fileName || 'world').replace(/\.[^.]+$/, '');
    var isBinary = bytes.length > 8 &&
      new TextDecoder().decode(bytes.subarray(0, 8)) === '<roblox!';
    var instances, sourceFormat;
    if (isBinary) {
      instances = instancesFromBinary(bytes);
      sourceFormat = /\.rbxm$/i.test(fileName || '') ? 'rbxm-binary' : 'rbxl-binary';
    } else {
      var text = new TextDecoder().decode(bytes);
      if (text.indexOf('<roblox') === -1)
        throw new Error('Unrecognised file. Expected a Roblox place/model: .rbxl, .rbxlx, .rbxm or .rbxmx ' +
          '(note the spelling — it is .rbxl, not .rblx).');
      instances = instancesFromXml(text);
      sourceFormat = /\.rbxmx$/i.test(fileName || '') ? 'rbxmx-xml' : 'rbxlx-xml';
    }
    return buildWorld(instances, {
      name: base,
      source: { file: fileName || null, format: sourceFormat, bytes: bytes.length }
    }, options);
  }

  var api = { convert: convert, version: '0.1.0' };
  root.CentillionConverter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---------------- CLI ---------------- */
  if (typeof require === 'function' && typeof module !== 'undefined' && require.main === module) {
    var fs = require('fs'), path = require('path');
    var args = process.argv.slice(2).filter(function (a) { return a !== '--no-scripts'; });
    var includeScripts = process.argv.indexOf('--no-scripts') === -1;
    if (!args[0]) {
      console.error('Usage: node converter.js <place.rbxl|.rbxlx|.rbxm|.rbxmx> [out.cworld.json] [--no-scripts]');
      process.exit(1);
    }
    var data = fs.readFileSync(args[0]);
    var world = convert(new Uint8Array(data), path.basename(args[0]),
                        { includeScripts: includeScripts });
    var out = args[1] || args[0].replace(/\.[^.]+$/, '') + '.cworld.json';
    fs.writeFileSync(out, JSON.stringify(world));
    console.log(world.name + ': ' + world.stats.instances + ' instances, ' +
      world.stats.parts + ' parts, ' + world.stats.scripts + ' scripts, ' +
      world.spawns.length + ' spawns -> ' + out +
      ' (' + Math.round(fs.statSync(out).size / 1024) + ' KB)');
    var un = Object.keys(world.stats.unsupported);
    if (un.length) console.log('Not converted yet: ' +
      un.map(function (k) { return k + ' x' + world.stats.unsupported[k]; }).join(', '));
  }
})(typeof window !== 'undefined' ? window : globalThis);
