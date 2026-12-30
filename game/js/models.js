// Every model in the game, built from simple shapes in code. No imported art.
const Models = (() => {
  const T = THREE, { ROOF, RAMP, CAR, CHUNK } = Rules;
  const bend = { value: new T.Vector2(0, -0.0008) };

  // All world materials share one bend, so the track curves over the horizon.
  function curved(m) {
    m.onBeforeCompile = s => {
      s.uniforms.uBend = bend;
      s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nfloat bz = mvPosition.z; mvPosition.xy += uBend * bz * bz; gl_Position = projectionMatrix * mvPosition;');
    };
    return m;
  }
  const lit = curved(new T.MeshLambertMaterial({ vertexColors: true }));
  const glow = curved(new T.MeshBasicMaterial({ vertexColors: true }));
  const flat = new T.MeshBasicMaterial({ vertexColors: true, fog: false });

  const C = {
    violet: 0x6b4fc8, violetDk: 0x46318f, cream: 0xfff0d2, coral: 0xff5d47, gum: 0x1f7a68, ink: 0x1d1b33,
    glass: 0x263a5c, sand: 0xe0b377, sandDk: 0xbf8c52, brick: 0xb4553c, steel: 0x6d7a8c, steelDk: 0x4a5568,
    leaf: 0x5f8f4a, leafDk: 0x44703a, jac: 0x9a72e0, jacLt: 0xb797f2, wood: 0x7a5638, white: 0xffffff,
    lamp: 0xfff2b8, orange: 0xff8a1f, red: 0xe23b35, gold: 0xffc928, concrete: 0xcfc8bd,
  };

  // Collects coloured shapes and merges them into one mesh.
  class Build {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...scale)));
      const c = new T.Color(color), P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) this.c.push(c.r, c.g, c.b);
      return this;
    }
    // long boxes are cut into 5 m lengths so they follow the bend
    box(w, h, d, x, y, z, color, rot) { return this.add(d > 12 ? longBox(Math.ceil(d / 5)) : BOX, color, [x, y, z], rot, [w, h, d]); }
    ball(r, x, y, z, color, s = [1, 1, 1]) { return this.add(BALL, color, [x, y, z], [0, 0, 0], s.map(q => q * r)); }
    blob(r, x, y, z, color, s = [1, 1, 1]) { return this.add(BLOB, color, [x, y, z], [x, y, z], s.map(q => q * r)); }
    cyl(r1, r2, h, x, y, z, color, rot, seg = 10) { return this.add(new T.CylinderGeometry(r1, r2, h, seg), color, [x, y, z], rot); }
    beam(a, b, th, color) {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), B.clone().sub(A).normalize());
      const e = new T.Euler().setFromQuaternion(q), m = A.clone().add(B).multiplyScalar(.5);
      return this.add(BOX, color, [m.x, m.y, m.z], [e.x, e.y, e.z], [th, th, A.distanceTo(B)]);
    }
    geo() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      return g;
    }
    mesh(mat = lit) { const m = new T.Mesh(this.geo(), mat); m.frustumCulled = false; return m; }
  }
  const BOX = new T.BoxGeometry(1, 1, 1), BALL = new T.SphereGeometry(1, 16, 12), BLOB = new T.IcosahedronGeometry(1, 1);
  const longs = {}, longBox = n => longs[n] || (longs[n] = new T.BoxGeometry(1, 1, 1, 1, 1, n));
  const shape = pts => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); return s; };
  const extrude = (pts, d) => new T.ExtrudeGeometry(shape(pts), { depth: d, bevelEnabled: false });
  const pair = (b, l) => { const g = new T.Group(); g.add(b.mesh()); if (l && l.p.length) g.add(l.mesh(glow)); return g; };
  const rnd = seed => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

  // ---------- Trains: an invented double-decker, "Wattle Rail" ----------
  const PAINT = [[C.violet, C.cream, C.violetDk], [C.gum, C.cream, 0x12564a], [C.coral, C.cream, 0xb8382c]];
  // Cross-section: skirt, bulged lower deck, waist, upper deck, domed roof.
  const HULL = [[-1.12, .45], [1.12, .45], [1.3, .8], [1.3, 1.85], [1.24, 2.0], [1.3, 2.15], [1.26, 3.05], [1.0, 3.5], [.55, ROOF], [-.55, ROOF], [-1.0, 3.5], [-1.26, 3.05], [-1.3, 2.15], [-1.24, 2.0], [-1.3, 1.85], [-1.3, .8]];
  function car(paint, front) {
    const [main, trim, dark] = PAINT[paint], b = new Build(), l = new Build(), L = CAR - .3;
    b.add(extrude(HULL, L), main, [0, 0, -L]);
    b.box(1.5, .07, L - .4, 0, ROOF - .02, -L / 2, 0xe9e2f4);
    for (let i = 0; i < 3; i++) b.box(1.05, .1, 2.2, 0, ROOF + .02, -3.5 - i * 5.2, 0xc9c2d8);
    for (const s of [-1, 1]) {
      b.box(.05, .8, L - 5.6, s * 1.295, 2.62, -L / 2, C.glass);
      b.box(.05, .72, L - 5.6, s * 1.31, 1.35, -L / 2, C.glass);
      b.box(.06, .16, L, s * 1.27, 2.02, -L / 2, trim);
      b.box(.06, .2, L, s * 1.3, .74, -L / 2, dark);
      for (let i = 1; i < 6; i++) { b.box(.07, .82, .14, s * 1.3, 2.62, -2.8 - i * 2.05, main); b.box(.07, .74, .14, s * 1.31, 1.35, -2.8 - i * 2.05, main); }
      for (const z of [-1.6, -L + 1.6]) {            // doors
        b.box(.07, 2.0, 1.3, s * 1.31, 1.75, z, trim); b.box(.09, .8, .45, s * 1.31, 2.15, z - .3, C.glass); b.box(.09, .8, .45, s * 1.31, 2.15, z + .3, C.glass);
      }
      for (const z of [-3, -4.8, -13, -14.8]) b.cyl(.42, .42, .16, s * .85, .44, z, 0x2a2a36, [0, 0, Math.PI / 2], 12);
    }
    b.box(1.9, .35, L - 1, 0, .4, -L / 2, 0x33324a); b.box(2.9, .02, L, 0, .12, -L / 2, 0x4b4452);
    if (front) {
      b.box(2.3, 1.15, .5, 0, 1.15, .1, trim);
      b.box(2.36, .5, .34, 0, .62, .12, dark);
      b.box(2.2, 1.45, .3, 0, 2.52, .03, C.ink, [-.12, 0, 0]);
      b.box(1.9, 1.02, .1, 0, 2.5, .19, 0x4d7196, [-.12, 0, 0]);
      b.box(.6, 1.1, .06, -.45, 2.55, .245, 0x7fa6c9, [-.12, 0, .25]);
      b.box(2.0, .5, .4, 0, 3.32, -.05, main, [-.35, 0, 0]);
      b.cyl(.09, .09, .5, 0, .62, .45, 0x2a2a36, [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) {
        b.cyl(.2, .2, .1, s * .82, 1.2, .36, C.ink, [Math.PI / 2, 0, 0], 14);
        l.cyl(.15, .15, .1, s * .82, 1.2, .38, C.lamp, [Math.PI / 2, 0, 0], 14);
        l.box(.3, .1, .06, s * .45, .95, .36, C.red);
      }
      l.box(1.1, .26, .06, 0, 3.28, .2, C.orange, [-.12, 0, 0]);
    } else b.box(1.0, 2.6, .3, 0, 1.9, .1, 0x33324a);
    return pair(b, l);
  }
  function rampModel() {                          // a maintenance wagon with a loading ramp
    const b = new Build(), side = [[0, .1], [RAMP, .1], [RAMP, ROOF], [0, .3]];
    b.add(extrude(side, 2.4), 0xd96f12, [-1.2, 0, 0], [0, Math.PI / 2, 0]);
    const g = new Build(), ang = Math.atan2(ROOF - .3, RAMP), len = Math.hypot(ROOF - .3, RAMP);
    g.box(2.5, .12, len, 0, 0, 0, 0xffa53f);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box(1.15, .05, .32, s * .5, .08, len / 2 - .8 - i * 1.5, C.ink, [0, s * .5, 0]);
    for (const s of [-1, 1]) g.box(.14, .28, len, s * 1.22, .1, 0, C.cream);
    const grp = new T.Group(), top = g.mesh();
    top.position.set(0, ROOF / 2 + .08, -RAMP / 2); top.rotation.x = ang;
    grp.add(b.mesh(), top);
    return grp;                                  // foot of the ramp at z=0, top at z=-RAMP
  }

  // ---------- Obstacles ----------
  function low() {
    const b = new Build(), l = new Build();
    for (const s of [-1, 1]) { b.box(.14, 1.05, .14, s * 1.05, .52, 0, C.steelDk); b.box(.2, .1, .9, s * 1.05, .05, 0, C.steelDk); l.ball(.13, s * 1.05, 1.13, 0, C.orange); }
    b.box(2.3, .36, .1, 0, .82, .06, C.white); b.box(2.3, .26, .1, 0, .38, .06, C.white);
    for (let i = 0; i < 5; i++) { b.box(.26, .36, .12, -.92 + i * .46, .82, .065, C.red, [0, 0, 0]); b.box(.26, .26, .12, -.92 + i * .46, .38, .065, C.red); }
    return pair(b, l);
  }
  function high() {
    const b = new Build(), l = new Build();
    for (const s of [-1, 1]) { b.box(.16, 2.9, .16, s * 1.25, 1.45, 0, C.steelDk); b.box(.4, .14, .7, s * 1.25, .07, 0, C.steelDk); }
    b.box(2.7, 1.3, .16, 0, 1.95, 0, C.gold);
    for (let i = 0; i < 4; i++) b.box(.3, 1.3, .18, -.95 + i * .63, 1.95, .01, C.ink, [0, 0, -.45]);
    b.box(2.7, .12, .22, 0, 2.62, 0, C.ink); b.box(2.7, .12, .22, 0, 1.28, 0, C.ink);
    l.ball(.13, -1.25, 3, 0, C.orange); l.ball(.13, 1.25, 3, 0, C.orange);
    return pair(b, l);
  }
  function blockModel() {                         // sandstone blocks on a pallet with a track-work board
    const b = new Build(), l = new Build();
    b.box(2.3, .2, 1.4, 0, .1, 0, C.wood);
    for (const [x, y, z, w] of [[-.58, .6, 0, 1.1], [.58, .6, 0, 1.1], [-.7, 1.38, 0, .85], [.4, 1.38, 0, 1.25], [0, 2.12, -.05, 1.4]])
      b.box(w, .72, 1.2, x, y, z, y > 1.2 && y < 2 ? C.sandDk : C.sand);
    b.box(1.5, .9, .1, 0, 1.45, .68, C.orange); b.box(1.26, .66, .12, 0, 1.45, .69, C.ink);
    for (const s of [-1, 1]) b.box(.6, .16, .14, s * .18, 1.45, .7, C.orange, [0, 0, s * -.7]);
    l.ball(.15, -.6, 2.6, 0, C.orange); l.ball(.15, .6, 2.6, 0, C.orange);
    return pair(b, l);
  }

  // ---------- Pickups ----------
  function coinGeo() {
    const b = new Build(), r = [Math.PI / 2, 0, 0];
    b.cyl(.4, .4, .1, 0, 0, 0, 0xf0a800, r, 18); b.cyl(.32, .32, .13, 0, 0, 0, C.gold, r, 18);
    b.box(.1, .36, .15, 0, 0, 0, 0xfff0a0, [0, 0, .5]);
    return b.geo();
  }
  function power(type) {
    const b = new Build();
    if (type === 'coffee') {
      b.cyl(.42, .3, .95, 0, 0, 0, C.cream, undefined, 18); b.cyl(.44, .36, .42, 0, -.02, 0, C.violet, undefined, 18);
      b.cyl(.47, .47, .12, 0, .5, 0, C.ink, undefined, 18); b.cyl(.36, .42, .14, 0, .6, 0, C.ink, undefined, 18);
    } else if (type === 'magnet') {
      b.add(new T.TorusGeometry(.42, .16, 10, 18, Math.PI), C.coral, [0, .05, 0]);
      for (const s of [-1, 1]) { b.cyl(.16, .16, .35, s * .42, -.12, 0, C.coral); b.cyl(.165, .165, .22, s * .42, -.4, 0, C.white); }
    } else {                                      // shield: a beach umbrella
      for (let i = 0; i < 8; i++) b.add(new T.SphereGeometry(.72, 4, 6, i * Math.PI / 4, Math.PI / 4, 0, Math.PI / 2.3), i % 2 ? C.cream : 0x18a5a0, [0, -.1, 0]);
      b.cyl(.04, .04, 1.15, 0, -.2, 0, C.wood); b.ball(.08, 0, .64, 0, C.coral);
    }
    return b.mesh();
  }

  // ---------- Characters ----------
  const part = (parent, b, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); if (b) g.add(b.mesh()); parent.add(g); return g; };
  function runner() {                             // late for work: tie, shorts, long socks, bucket hat
    const root = new T.Group(), skin = 0xc98a5e, shirt = 0xfdfdff, shorts = 0x27507f, cap = r => new T.CapsuleGeometry(r[0], r[1], 4, 10);
    const hips = part(root, new Build().add(cap([.2, .12]), shorts, [0, 0, 0], [0, 0, Math.PI / 2]), 0, .82, 0);
    const torso = part(hips, new Build().add(cap([.235, .3]), shirt, [0, .32, 0], [0, 0, 0], [1.08, 1, .82])
      .box(.44, .06, .36, 0, .05, 0, 0x6b4427)
      .add(cap([.2, .2]), 0x13a89e, [0, .34, .25], [0, 0, 0], [1.05, 1, .75]).box(.3, .2, .1, 0, .22, .4, 0x0d7f78).box(.24, .04, .12, 0, .33, .4, C.gold)
      .box(.07, .5, .06, -.17, .38, -.19, 0x0d7f78).box(.07, .5, .06, .17, .38, -.19, 0x0d7f78), 0, .1, 0);
    const tie = part(torso, new Build().box(.1, .05, .42, 0, 0, .21, C.coral).box(.15, .05, .16, 0, 0, .46, C.coral), .1, .62, -.02);
    const head = part(torso, new Build().cyl(.08, .09, .14, 0, .04, 0, skin).ball(.21, 0, .27, 0, skin, [1, 1.08, 1])
      .ball(.05, -.21, .26, 0, skin).ball(.05, .21, .26, 0, skin).ball(.215, 0, .27, .03, 0x4a2b1a, [1, .95, 1])
      .cyl(.2, .245, .2, 0, .44, 0, 0xf4d58a, undefined, 16).cyl(.25, .37, .09, 0, .33, 0, 0xf4d58a, undefined, 16).cyl(.248, .252, .05, 0, .385, 0, C.violet, undefined, 16), 0, .66, 0);
    const limb = (parent, x, y, up, lo) => { const a = part(parent, up, x, y, 0); const b = part(a, lo[0], 0, lo[1], 0); return [a, b]; };
    const arm = s => limb(torso, s * .3, .54, new Build().add(cap([.085, .16]), shirt, [0, -.1, 0]), [new Build().add(cap([.065, .2]), skin, [0, -.13, 0]).ball(.08, 0, -.3, 0, skin), -.26]);
    const leg = s => limb(hips, s * .12, -.04, new Build().add(cap([.125, .16]), shorts, [0, -.12, 0]).add(cap([.08, .2]), skin, [0, -.25, 0]),
      [new Build().add(cap([.085, .2]), C.cream, [0, -.17, 0]).cyl(.092, .092, .05, 0, -.04, 0, C.violet).box(.17, .13, .34, 0, -.36, -.06, C.coral).box(.18, .05, .36, 0, -.42, -.06, C.white), -.38]);
    const L = [arm(-1), arm(1), leg(-1), leg(1)];
    return { root, hips, torso, head, tie, arms: [L[0], L[1]], legs: [L[2], L[3]] };
  }
  function wing(span, c1, c2, s) {
    const b = new Build();
    b.add(extrude([[0, -.28], [span * .6, -.24], [span * .62, .2], [0, .3]], .05), c1, [0, 0, 0], [Math.PI / 2, 0, 0], [s, 1, 1]);
    b.add(extrude([[span * .58, -.24], [span, .05], [span * .95, .26], [span * .58, .24]], .05), c2, [0, 0, 0], [Math.PI / 2, 0, 0], [s, 1, 1]);
    const m = b.mesh(); m.material = wingMat; return m;
  }
  const wingMat = curved(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  function ibis() {
    const root = new T.Group(), black = 0x24222e, white = 0xfaf6ee, b = new Build();
    b.ball(.42, 0, 0, 0, white, [.8, .78, 1.3]).ball(.2, 0, .02, .62, black, [1, .5, 1.3]);
    const neck = new T.CatmullRomCurve3([[0, .12, -.4], [0, .42, -.62], [0, .62, -.82]].map(p => new T.Vector3(...p)));
    b.add(new T.TubeGeometry(neck, 8, .1, 8), black).ball(.17, 0, .68, -.9, black, [1, 1, 1.2]);
    const beak = new T.CatmullRomCurve3([[0, .68, -1.02], [0, .64, -1.35], [0, .48, -1.62], [0, .26, -1.74]].map(p => new T.Vector3(...p)));
    b.add(new T.TubeGeometry(beak, 10, .05, 7), black);
    for (const s of [-1, 1]) { b.ball(.045, s * .15, .74, -.98, C.white); b.beam([s * .14, -.2, .3], [s * .16, -.32, 1.1], .06, 0x8a5a4a); }
    root.add(b.mesh());
    const wl = part(root, null, -.24, .14, -.1), wr = part(root, null, .24, .14, -.1);
    wl.add(wing(1.5, white, black, -1)); wr.add(wing(1.5, white, black, 1));
    const bag = part(root, new Build().box(.62, .72, .4, 0, -.42, 0, 0xc99a63).box(.64, .12, .42, 0, -.08, 0, 0xb5844d)
      .ball(.13, 0, -.42, .21, C.coral, [1, 1, .3]), 0, .3, -1.72);
    return { root, wl, wr, bag };
  }
  function magpie() {
    const root = new T.Group(), k = 0x1c1c28, b = new Build();
    b.ball(.3, 0, 0, 0, k, [.8, .78, 1.4]).ball(.2, 0, .14, .42, k).ball(.17, 0, .2, .24, C.white, [1.05, .7, 1.3]).ball(.18, 0, .08, -.4, C.white, [1, .5, 1.3]);
    b.cyl(.0, .07, .34, 0, .1, .72, 0xc9d3dc, [Math.PI / 2, 0, 0]); b.box(.24, .04, .5, 0, 0, -.65, k);
    for (const s of [-1, 1]) b.ball(.045, s * .15, .22, .54, 0xff4020);
    root.add(b.mesh());
    const wl = part(root, null, -.18, .1, 0), wr = part(root, null, .18, .1, 0);
    wl.add(wing(1.15, C.white, k, -1)); wr.add(wing(1.15, C.white, k, 1));
    return { root, wl, wr };
  }

  // ---------- Scenery: 40 m chunks running from z=0 to z=-40 ----------
  function track(b, ground, ballast = 0x9a8d86) {
    if (ground) b.box(170, .1, CHUNK, 0, -.12, -CHUNK / 2, ground);
    b.box(ground ? 10.6 : 12.8, .12, CHUNK, 0, -.05, -CHUNK / 2, ballast);
    for (const x of [-3, 0, 3]) {
      for (let z = .6; z < CHUNK; z += 1.25) b.box(2.1, .1, .34, x, .04, -z, 0x6e5a50);
      for (const s of [-1, 1]) { b.box(.1, .16, CHUNK, x + s * .72, .13, -CHUNK / 2, 0xd3d9e2); }
    }
  }
  function gantry(b, z) {
    for (const s of [-1, 1]) { b.box(.22, 11.6, .22, s * 5.9, 5.8, z, C.steel); b.beam([s * 5.9, 10.2, z], [s * 4.4, 11.5, z], .12, C.steel); }
    b.box(12, .24, .24, 0, 11.5, z, C.steel);
    for (const x of [-3, 0, 3]) b.box(.08, .7, .08, x, 11.1, z, C.steelDk);
  }
  const wires = b => { for (const x of [-3, 0, 3]) b.box(.04, .04, CHUNK, x, 10.8, -CHUNK / 2, 0x3b3b4c); };
  function tree(b, r, x, z, kind) {
    const jac = kind === 'jac', h = jac ? 3 : 4.6, c = jac ? [C.jac, C.jacLt, 0x8459cf] : [C.leaf, C.leafDk, 0x7ba65c];
    b.cyl(.16, .28, h, x, h / 2, z, jac ? C.wood : 0xd9cdbd, [0, 0, r() * .16 - .08], 7);
    b.beam([x, h - .8, z], [x + 1.1, h + .9, z + .3], .16, jac ? C.wood : 0xd9cdbd);
    for (let i = 0; i < 6; i++) b.blob(1.15 + r() * .75, x + (r() - .5) * 3, h + .5 + r() * 1.7, z + (r() - .5) * 3, c[i % 3], [1.15, .78, 1.15]);
    if (jac) b.cyl(2.2, 2.2, .03, x, .0, z, C.jacLt, undefined, 9);
  }
  const WALLS = [0xf2a48f, 0x9fd0c8, 0xf6d488, 0xb9a6e6, 0xf4efe2, 0xe8866f, 0x8fb7dd];
  function terrace(b, r, s, z, w, col) {          // s: which side, z: near edge
    const f = 8.6, X = d => s * (f + d), zc = -(z + w / 2), trim = C.cream, h = 6.4 + r() * .6;
    b.box(7, h, w - .06, X(4.6), h / 2, zc, col);
    b.box(.4, .9, w, X(1.1), h + .2, zc, trim); b.box(.5, .16, w + .1, X(1.0), h + .68, zc, trim);
    b.add(extrude([[-1.1, 0], [1.1, 0], [.7, .6], [0, .95], [-.7, .6]], .3), trim, [X(1.0) - .15, h + .7, zc], [0, Math.PI / 2, 0]);
    b.box(.9, 1.7, .8, X(5), h + 1, zc + w * .3, C.brick); b.box(.3, .5, .3, X(5), h + 2.05, zc + w * .3, C.sandDk);
    // veranda and balcony with iron lace
    b.box(1.6, .16, w, X(.4), 3.15, zc, trim);
    const n = 6; for (let i = 0; i < n; i++) b.box(1.9, .1, w / n, X(.35), 5.55, -(z + (i + .5) * w / n), i % 2 ? trim : C.violetDk, [0, 0, s * .22]);
    for (const e of [.1, w - .1]) b.box(.12, 5.4, .12, X(-.3), 2.7, -(z + e), trim);
    for (const y of [4.1, 3.3]) b.box(.08, .08, w, X(-.32), y, zc, trim);
    for (let q = .35; q < w; q += .38) { b.box(.05, .8, .07, X(-.32), 3.7, -(z + q), trim); b.box(.05, .3, .2, X(-.32), 5.05, -(z + q), trim); b.box(.05, .26, .2, X(-.32), 2.92, -(z + q), trim); }
    for (const [y, hh] of [[1.45, 2.3], [4.3, 1.9]]) {
      b.box(.12, hh, .95, X(1.05), y, -(z + w * .3), y < 2 ? C.gum : C.glass); b.box(.12, hh * .8, 1.0, X(1.05), y + .1, -(z + w * .72), C.glass);
      b.box(.16, .12, 1.3, X(1.02), y + hh / 2 + .08, -(z + w * .3), trim); b.box(.16, .12, 1.3, X(1.02), y + hh / 2 - .05, -(z + w * .72), trim);
    }
  }
  function terraces(seed) {
    const b = new Build(), r = rnd(seed); track(b, 0x86a86a);
    for (const s of [-1, 1]) {
      b.box(.4, 1.5, CHUNK, s * 6.6, .7, -CHUNK / 2, C.brick); b.box(.56, .16, CHUNK, s * 6.6, 1.5, -CHUNK / 2, C.sand);
      let z = 0, i = Math.floor(r() * 7);
      while (z < CHUNK - 4) {
        if (r() < .2) { tree(b, r, s * 9.4, -(z + 2.4), 'jac'); z += 5; continue; }
        const w = Math.min(4.6 + r() * 1, CHUNK - z); terrace(b, r, s, z, w, WALLS[i++ % 7]); z += w;
      }
      tree(b, r, s * 20, -12, 'gum'); tree(b, r, s * 21, -30, 'jac');
    }
    gantry(b, -20); wires(b);
    return pair(b);
  }
  function yards(seed) {
    const b = new Build(), l = new Build(), r = rnd(seed); track(b, 0xb3a58e);
    for (const s of [-1, 1]) {
      const X = s * 17;
      if ((seed + s) % 3) {                       // sawtooth workshop
        b.box(12, 6.2, 34, X, 3.1, -20, C.brick);
        for (let i = 0; i < 5; i++) b.add(extrude([[0, 0], [6.6, 0], [0, 3]], 12), i % 2 ? 0x8c97a8 : 0x9ba6b6, [X - 6, 6.2, -3 - i * 6.8], [0, Math.PI / 2, 0]);
        for (let i = 0; i < 7; i++) { b.box(.3, 3.2, 2.6, X - s * 6, 3.2, -6 - i * 4.6, C.glass); b.box(.36, .24, 3, X - s * 6, 4.95, -6 - i * 4.6, C.sand); b.add(new T.CylinderGeometry(1.3, 1.3, .3, 14, 1, false, 0, Math.PI), C.glass, [X - s * 6, 4.8, -6 - i * 4.6], [0, 0, Math.PI / 2]); }
        b.cyl(.7, 1.1, 15, X + s * 2, 7.5, -30, 0xa04a34, undefined, 12); b.cyl(.95, .85, .8, X + s * 2, 15, -30, C.sand, undefined, 12);
      } else {                                    // sandstone clock tower and gums
        b.box(6, 15, 6, X, 7.5, -20, C.sand); b.box(6.8, .6, 6.8, X, 12, -20, C.sandDk); b.box(6.8, .6, 6.8, X, 15.2, -20, C.sandDk); b.box(4.6, 3, 4.6, X, 17, -20, C.sand);
        b.add(new T.ConeGeometry(3.4, 4, 4), C.gum, [X, 20.4, -20], [0, Math.PI / 4, 0]);
        for (const q of [[-s * 3.05, 0, 0], [0, 3.05, 1]]) { const rot = q[2] ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]; b.cyl(1.7, 1.7, .2, X + q[0], 9.6, -20 + q[1], C.sandDk, rot, 24); l.cyl(1.4, 1.4, .3, X + q[0], 9.6, -20 + q[1], 0xfff6dc, rot, 24); }
        b.box(.1, 1.1, .16, X - s * 3.26, 10, -20, C.ink); b.box(.1, .16, .8, X - s * 3.26, 9.6, -19.7, C.ink);
        tree(b, r, X - s * 4, -7, 'gum'); tree(b, r, X - s * 3, -34, 'gum'); tree(b, r, X + s * 4, -33, 'jac');
      }
      const cols = [C.coral, 0x18a5a0, C.gold, C.violet];
      for (let i = 0; i < 3; i++) { const c = cols[Math.floor(r() * 4)], z = -6 - i * 12 - r() * 3; b.box(2.2, 2.3, 6, s * 8.2, 1.2, z, c); for (let q = 0; q < 7; q++) b.box(2.26, 2, .16, s * 8.2, 1.2, z - 2.6 + q * .86, 0x000000 + new T.Color(c).multiplyScalar(.8).getHex()); }
    }
    b.cyl(.09, .09, 5, 5.5, 2.5, -33, C.steelDk); b.box(.5, 1.3, .3, 5.5, 5, -33, C.ink); l.ball(.15, 5.5, 5.35, -32.8, 0x39e58c);
    gantry(b, -20); wires(b);
    return pair(b, l);
  }
  function tunnel(tiled) {
    const b = new Build(), l = new Build(); track(b, 0, 0x6c6478);
    const wall = tiled ? 0xd9cfe8 : 0xa98a6a;
    for (const s of [-1, 1]) {
      b.box(.6, 11, CHUNK, s * 6.3, 5.5, -CHUNK / 2, wall); b.box(.3, .7, CHUNK, s * 5.9, .35, -CHUNK / 2, 0x544c66);
      if (tiled) { b.box(.1, .9, CHUNK, s * 5.96, 3.2, -CHUNK / 2, C.violet); b.box(.1, .2, CHUNK, s * 5.95, 3.9, -CHUNK / 2, C.coral); }
      else for (let i = 0; i < 4; i++) b.box(.1, .1, CHUNK, s * 5.95, 1.8 + i * 1.7, -CHUNK / 2, 0x8d7054);
      l.box(.14, .2, CHUNK * .5, s * 5.8, 7.4, -CHUNK / 2, tiled ? 0xffffff : 0xffd58a);
      for (const z of [5, 15, 25, 35]) l.box(.12, .3, .8, s * 5.85, 1.1, -z, tiled ? 0x7ff0e0 : 0xffb04a);
    }
    b.box(13, .6, CHUNK, 0, 11, -CHUNK / 2, 0x4a4160);
    for (let z = 5; z < CHUNK; z += 10) { b.box(12.4, .5, .6, 0, 10.5, -z, tiled ? 0xb8abd4 : 0x86694c); for (const s of [-1, 1]) b.box(.5, 11, .6, s * 5.95, 5.5, -z, tiled ? 0xb8abd4 : 0x86694c); }
    return pair(b, l);
  }
  function portal() {                             // sandstone tunnel mouth, faces the player at z=0
    const b = new Build(), y = 11;
    for (const s of [-1, 1]) { b.box(26, 17, 2, s * 19, 8.5, -1, C.sand); for (let i = 1; i < 9; i++) b.box(26, .1, 2.1, s * 19, i * 1.9, -1, C.sandDk); b.box(1.6, 18, 2.6, s * 6.8, 9, -1, C.sandDk); }
    b.box(15, 6.2, 2, 0, y + 3, -1, C.sand); b.box(64, .9, 3, 0, 17.3, -1, C.sandDk); b.box(2, 2.6, 2.6, 0, y + 1, -1, C.sandDk);
    for (let i = 0; i < 12; i++) b.blob(1.9, -30 + i * 5.4, 18.6, -2.5, i % 3 ? C.leaf : C.leafDk, [1.4, .8, 1]);
    return pair(b);
  }
  const DECK = 6 * CHUNK, WATER = -10;
  function bridge() {                             // a generic steel arch, 240 m long
    const b = new Build(), l = new Build(), grey = 0x8593a8, dk = 0x68768c, N = 24;
    for (let i = 0; i < 6; i++) { const t = new Build(); track(t, 0, 0x8b8594); for (let q = 0; q < t.p.length; q += 3) t.p[q + 2] -= i * CHUNK; b.p = b.p.concat(t.p); b.n = b.n.concat(t.n); b.c = b.c.concat(t.c); }
    b.box(13.2, .8, DECK, 0, -.55, -DECK / 2, dk);
    for (let q = 5; q < DECK; q += 10) b.box(18, .5, .6, 0, -.9, -q, dk);
    const lowY = t => -9 + 38 * (1 - (2 * t - 1) ** 2), topY = t => 6 + 34 * (1 - (2 * t - 1) ** 2), z = t => -t * DECK;
    for (const s of [-1, 1]) {
      const x = s * 8.8;
      for (let i = 0; i < N; i++) {
        const a = i / N, c = (i + 1) / N;
        b.beam([x, lowY(a), z(a)], [x, lowY(c), z(c)], .9, grey); b.beam([x, topY(a), z(a)], [x, topY(c), z(c)], .8, grey);
        b.beam([x, lowY(a), z(a)], [x, topY(a), z(a)], .4, dk); b.beam([x, topY(a), z(a)], [x, lowY(c), z(c)], .32, dk);
        if (lowY(a) > 0) b.beam([x, 0, z(a)], [x, lowY(a), z(a)], .22, grey);
      }
      b.box(.12, .12, DECK, s * 6.2, 1.5, -DECK / 2, C.cream); b.box(.12, .12, DECK, s * 6.2, .8, -DECK / 2, C.cream);
      for (let q = 0; q < DECK; q += 3) b.box(.12, 1.6, .12, s * 6.2, .8, -q, C.cream);
      for (let q = 10; q < DECK; q += 20) { b.cyl(.08, .1, 4.4, s * 6.9, 2.2, -q, C.steelDk, undefined, 6); l.ball(.26, s * 6.9, 4.5, -q, C.lamp); }
      for (const q of [-2, -DECK + 2]) { b.box(6, 44, 7, s * 14, 2, q, C.sand); b.box(6.8, 1.2, 7.8, s * 14, 20, q, C.sandDk); b.box(4.6, 4, 5.4, s * 14, 26, q, C.sand); b.box(2, 7, .4, s * 14, 12, q + 3.5, C.sandDk); }
      // harbour life
      for (let i = 0; i < 9; i++) {
        const bx = s * (17 + (i * 23) % 44), bz = -12 - i * 27, col = [C.white, C.cream, 0xffd1c2][i % 3];
        if (i % 4 === 1) { b.box(4.4, 1.6, 15, bx, WATER + 1, bz, C.coral); b.box(3.8, 1.7, 11, bx, WATER + 2.6, bz, C.cream); b.box(3.84, .6, 10, bx, WATER + 2.8, bz, C.glass); b.box(2.6, 1.3, 5, bx, WATER + 4.1, bz, C.cream); b.box(1, 1.6, 1.4, bx, WATER + 5.4, bz + 1, C.violet); }
        else { b.add(new T.ConeGeometry(2.4, 7, 3), col, [bx, WATER + 5.2, bz], [0, i, 0], [1, 1, .22]); b.box(1.2, .7, 4, bx, WATER + .8, bz, 0x334a6e, [0, i, 0]); }
        b.box(9, .05, .4, bx + s * 4, WATER + .07, bz + 6, 0xbff3ee); b.box(5, .05, .3, bx - s * 6, WATER + .07, bz - 5, 0xbff3ee);
      }
      const r = rnd(77 + s);
      for (let i = 0; i < 16; i++) { const hz = -i * 16, hx = s * (86 + r() * 14); b.blob(13, hx, WATER + 2, hz, i % 2 ? C.leaf : C.leafDk, [1, .62, 1]); b.box(6, 5, 6, hx - s * 11, WATER + 4.5, hz, WALLS[i % 7]); b.add(new T.ConeGeometry(5, 2.6, 4), 0xc65d43, [hx - s * 11, WATER + 8.3, hz], [0, Math.PI / 4, 0]); }
    }
    for (let i = 0; i <= N; i++) { const t = i / N; if (topY(t) > 13) b.box(17.6, .5, .5, 0, topY(t), z(t), dk); if (lowY(t) > 12) { b.box(17.6, .5, .5, 0, lowY(t), z(t), dk); if (i < N) b.beam([-8.8, lowY(t), z(t)], [8.8, lowY(t + 1 / N), z(t + 1 / N)], .24, dk); } }
    return pair(b, l);
  }

  // ---------- Scenery for the bay, surf and mountain lines ----------
  function palm(b, r, x, z, h = 6) {
    b.cyl(.16, .26, h, x, h / 2, z, 0xa98560, [0, 0, .06], 7);
    for (let i = 0; i < 9; i++) { const a = i * .7, q = [x + Math.cos(a) * 1.5, h + .5, z + Math.sin(a) * 1.5], e = [x + Math.cos(a) * 2.7, h - .7, z + Math.sin(a) * 2.7]; b.beam([x, h, z], q, .26, i % 2 ? C.leaf : C.leafDk); b.beam(q, e, .2, i % 2 ? C.leaf : C.leafDk); }
  }
  function pine(b, x, z, h = 11) {                 // Norfolk pine
    b.cyl(.14, .3, h, x, h / 2, z, C.wood, undefined, 7);
    for (let i = 0; i < 7; i++) b.add(new T.ConeGeometry(2.7 - i * .34, .9, 8), i % 2 ? 0x2f6b52 : 0x3b7d5e, [x, 2.4 + i * (h - 2.2) / 7, z]);
  }
  const rock = (b, r, x, y, z, k) => b.blob(k, x, y, z, r() < .5 ? C.sand : C.sandDk, [1.2, .7, 1]);
  function viaduct(seed, green) {                  // over a city bay, or over a bush river
    const b = new Build(), l = new Build(), r = rnd(seed); track(b, 0, 0x8b8594);
    b.box(13.4, 1, CHUNK, 0, -.65, -CHUNK / 2, green ? C.steelDk : C.sandDk);
    for (const z of [5, 25]) for (const s of [-1, 1]) b.box(2, 14, 2.4, s * 4.6, -8, -z, C.sand);
    for (const s of [-1, 1]) {
      if (green) { for (let z = 0; z < CHUNK; z += 8) { b.box(.3, 4.2, .3, s * 6.3, 2.1, -z, C.steel); b.beam([s * 6.3, .2, -z], [s * 6.3, 4, -z - 4], .2, C.steel); b.beam([s * 6.3, 4, -z - 4], [s * 6.3, .2, -z - 8], .2, C.steel); } b.box(.34, .34, CHUNK, s * 6.3, 4.2, -CHUNK / 2, C.steel); }
      else { b.box(.4, 1, CHUNK, s * 6.3, .4, -CHUNK / 2, C.sand); b.box(.6, .16, CHUNK, s * 6.3, .95, -CHUNK / 2, C.cream); for (const z of [10, 30]) { b.cyl(.08, .1, 3.6, s * 6.3, 2.6, -z, C.steelDk, undefined, 6); l.ball(.24, s * 6.3, 4.5, -z, C.lamp); } }
      for (let i = 0; i < 4; i++) {                // moored boats
        const x = s * (13 + r() * 18), z = -5 - i * 10, c = [C.white, C.cream, 0xffd1c2, 0x9fd8cf][i];
        if (green && i % 2) { b.box(1.2, .5, 4.4, x, WATER + .4, z, C.coral, [0, r(), 0]); continue; }
        b.box(1.9, 1, 6, x, WATER + .6, z, c); b.box(1.4, .7, 2.2, x, WATER + 1.4, z, C.cream); b.box(.12, 9, .12, x, WATER + 5.5, z, C.steel); b.box(.14, .2, 3, x, WATER + 2.6, z + 1.4, C.violet);
        b.box(6, .05, .3, x - s * 2, WATER + .07, z + 4, 0xbff3ee);
      }
      b.box(60, 5, CHUNK, s * 68, WATER, -CHUNK / 2, green ? 0x7c9a5c : 0x86a86a);
      for (let i = 0; i < 5; i++) {
        const z = -4 - i * 8, x = s * (42 + r() * 5);
        if (green) { for (let q = 0; q < 3; q++) b.blob(3 + r() * 2.4, x + s * q * 4, WATER + 5 + q * 2, z + r() * 5, [C.leaf, C.leafDk, 0x7ba65c][(i + q) % 3], [1.1, .9, 1.1]); rock(b, r, x - s * 3, WATER + 2.6, z, 2); }
        else { const h = 7 + r() * 11, c = WALLS[Math.floor(r() * 7)]; b.box(7, h, 6.6, x + s * 3, WATER + 2 + h / 2, z, c); for (let q = 1.6; q < h - 1; q += 2.6) b.box(.3, 1.1, 5, x - s * .5, WATER + 2.4 + q, z, C.glass); }
      }
    }
    if (!green) { gantry(b, -20); wires(b); }
    return pair(b, l);
  }
  function bush(seed) {
    const b = new Build(), r = rnd(seed); track(b, 0xa8a26a, 0xa5917c);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) tree(b, r, s * (9.5 + r() * 9), -3 - i * 6.6, 'gum');
      for (let i = 0; i < 7; i++) {
        const x = s * (7.2 + r() * 3), z = -r() * 38;
        if (i % 3 === 0) rock(b, r, x + s * 1.5, .3, z, 1 + r() * .8);
        else if (i % 3 === 1) { b.cyl(.2, .24, .8, x, .4, z, 0x4b3a2c, undefined, 7); for (let q = 0; q < 9; q++) b.beam([x, .8, z], [x + Math.cos(q * .7) * 1.1, 1.3 + (q % 3) * .25, z + Math.sin(q * .7) * 1.1], .07, C.leafDk); b.cyl(.05, .05, 1.7, x, 1.9, z, 0x8a6b48, undefined, 5); }
        else { b.blob(.55, x, .35, z, C.leafDk); for (let q = 0; q < 3; q++) b.ball(.16, x + q * .3 - .3, .85, z + .2, q % 2 ? C.gold : C.red); }
      }
      for (let i = 0; i < 6; i++) b.blob(5, s * (28 + r() * 8), 3.5, -i * 7, i % 2 ? C.leafDk : C.leaf, [1.2, 1, 1.2]);
      for (let z = 2; z < CHUNK; z += 4) b.box(.12, 1, .12, s * 6.4, .5, -z, C.wood); b.box(.05, .05, CHUNK, s * 6.4, .85, -CHUNK / 2, C.steel); b.box(.05, .05, CHUNK, s * 6.4, .5, -CHUNK / 2, C.steel);
    }
    gantry(b, -20); wires(b);
    return pair(b);
  }
  function beach(seed) {                           // surf on the left, pines and kiosks on the right
    const b = new Build(), r = rnd(seed); track(b, 0xf4dca4);
    b.box(120, .2, CHUNK, -75.5, .04, -CHUNK / 2, 0x19a9b8); b.box(7, .22, CHUNK, -15.5, .05, -CHUNK / 2, 0x6fdad6);
    for (let i = 0; i < 4; i++) { b.box(1.1 - i * .15, .3, CHUNK, -12.2 - i * 5.5, .1 + i * .08, -CHUNK / 2, C.white); }
    b.box(.4, .7, CHUNK, -6.4, .3, -CHUNK / 2, C.sand); b.box(3, .12, CHUNK, 8, 0, -CHUNK / 2, C.concrete);
    const cols = [C.coral, C.violet, 0x18a5a0, C.gold];
    for (let i = 0; i < 6; i++) {
      const x = -7.6 - r() * 2.6, z = -3 - i * 6.4, c = cols[Math.floor(r() * 4)];
      b.box(1.1, .08, 2.1, x + 1.5, .02, z, cols[(i + 1) % 4], [0, r() - .5, 0]);
      if (i % 3 === 2) { b.add(new T.CapsuleGeometry(.3, 1.9, 4, 8), c, [x, 1.2, z], [0, 0, .1], [1, 1, .25]); continue; }
      b.cyl(.05, .05, 2.4, x, 1.2, z, C.white, undefined, 6);
      for (let q = 0; q < 8; q++) b.add(new T.ConeGeometry(1.5, .7, 3, 1, false, q * Math.PI / 4, Math.PI / 4), q % 2 ? C.white : c, [x, 2.5, z]);
    }
    for (const z of [9, 23]) { b.cyl(.05, .05, 2.6, -11.4, 1.3, -z, C.white, undefined, 6); b.box(1, .35, .05, -10.9, 2.4, -z, C.red); b.box(1, .35, .05, -10.9, 2.05, -z, C.gold); }
    for (let i = 0; i < 4; i++) pine(b, 11, -4 - i * 10, 10 + r() * 3);
    for (let i = 0; i < 4; i++) { const z = -5 - i * 10, h = 4.5 + r() * 4; b.box(8, h, 9.4, 20, h / 2, z, WALLS[(i + seed) % 7]); b.box(1.8, .16, 9.4, 15.4, 3, z, i % 2 ? C.coral : C.violet, [0, 0, .2]); b.box(.2, 1.9, 7, 15.95, 1.3, z, C.glass); if (h > 6) b.box(.2, 1.3, 7, 15.95, 5, z, C.glass); b.box(8.6, .3, 9.6, 20, h, z, C.cream); }
    gantry(b, -20); wires(b);
    return pair(b);
  }
  function cliffs(seed) {                          // a sandstone cutting, open to the valley on one side
    const b = new Build(), r = rnd(seed), open = seed % 2 ? 1 : -1; track(b, 0, 0xa5917c);
    for (const s of [-1, 1]) {
      const low = s === open;
      b.box(low ? 5 : 30, 1, CHUNK, s * (low ? 8.6 : 21), -.55, -CHUNK / 2, 0x9a9a62);
      if (low) {
        b.box(4, 30, CHUNK, s * 9, -16, -CHUNK / 2, C.sandDk);
        for (let z = 1; z < CHUNK; z += 3) b.box(.14, 1.1, .14, s * 7.2, .5, -z, C.wood); b.box(.1, .12, CHUNK, s * 7.2, 1, -CHUNK / 2, C.wood);
        for (let i = 0; i < 3; i++) tree(b, r, s * 9.6, -6 - i * 13, 'gum');
        b.box(70, 1, CHUNK, s * 60, -26, -CHUNK / 2, 0x58804f); for (let i = 0; i < 12; i++) b.blob(5, s * (22 + r() * 46), -24, -r() * 40, i % 2 ? 0x4b7550 : 0x628c5a, [1.2, .8, 1.2]);
      } else for (let i = 0; i < 8; i++) {         // stacked rock layers
        const z = -2.5 - i * 5; let h = 0;
        for (let q = 0; q < 6; q++) { const t = 1.5 + r() * 1.1, out = 8.2 + q * .55 + r() * .9; b.box(16, t, 5.1, s * (out + 8), h + t / 2, z, [C.sand, C.sandDk, 0xeac48c, 0xcf9a60][Math.floor(r() * 4)]); h += t; }
        b.blob(1.6 + r(), s * (13 + r() * 2), h + .6, z, i % 2 ? C.leaf : C.leafDk); if (i % 2) for (let q = 0; q < 6; q++) b.beam([s * 8.1, 1.2, z], [s * (7.3 - (q % 2) * .3), 1.7 - (q % 3) * .4, z + (q - 2.5) * .4], .1, C.leaf);
      }
      if (!low && seed % 3 === 0) { b.box(.3, 12, 1.6, s * 8, 6, -21, 0xdff6fb); b.box(2.2, .3, 3, s * 7.6, .1, -21, 0xbfeaf2); }
    }
    gantry(b, -20); wires(b);
    return pair(b);
  }
  function ridge() {                               // blue ranges for the bush lines
    const b = new Build(), r = rnd(5);
    [[0x6f8fd0, 0, 26], [0x91aade, -40, 44], [0xb3c4ea, -80, 62]].forEach(([c, z, h]) => { for (let i = 0; i < 16; i++) { const k = h + r() * 14; b.box(30, k, 10, (i - 8) * 24 + r() * 8, k / 2, z, c); b.add(new T.CylinderGeometry(9, 19, 9, 6), c, [(i - 8) * 24 + r() * 8, k + 3, z]); } });
    return b.mesh(flat);
  }

  // Station signs and posters are drawn here too, so nothing is borrowed.
  function sign(text, w, h, bg, fg, sub) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, c.height);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let px = c.height * (sub ? .4 : .62); const font = p => `800 ${p}px "Sofia Sans Condensed", "Arial Narrow", sans-serif`;
    x.font = font(px); px = Math.min(px, px * 460 / x.measureText(text).width); x.font = font(px); x.fillText(text, 256, c.height * (sub ? .36 : .54));
    if (sub) { let p2 = c.height * .2; x.font = font(p2); p2 = Math.min(p2, p2 * 450 / x.measureText(sub).width); x.font = font(p2); x.fillText(sub, 256, c.height * .74); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return new T.Mesh(new T.PlaneGeometry(w, h), curved(new T.MeshBasicMaterial({ map: t })));
  }
  let ads;
  function station(name, under, look) {        // one 40 m half; two make a platform
    const b = new Build(), l = new Build(), g = new T.Group(), r = rnd(name.length * 97 + 5);
    track(b, under ? 0 : { harbour: 0x7fae72, coast: 0xe6d29c, bush: 0xa8a26a }[look] || 0xa9b083, under ? 0x6c6478 : undefined);
    const shirts = [C.coral, 0x18a5a0, C.gold, C.violet, C.white, 0x27507f], skins = [0xf0c39a, 0xc98a5e, 0x8a5a3c, 0x5c3a28];
    for (const s of [-1, 1]) {
      b.box(5.4, 1.1, CHUNK, s * 7.6, .55, -CHUNK / 2, C.concrete); b.box(.5, .06, CHUNK, s * 5.35, 1.13, -CHUNK / 2, C.gold); b.box(.1, .5, CHUNK, s * 4.88, .8, -CHUNK / 2, C.violet);
      if (!under) {
        b.box(.5, 3.4, CHUNK, s * 10.4, 2.6, -CHUNK / 2, C.sand); b.box(4.6, .2, CHUNK, s * 8.4, 5.4, -CHUNK / 2, C.violet, [0, 0, s * .1]); b.box(4.7, .34, CHUNK, s * 8.4, 5.2, -CHUNK / 2, C.cream, [0, 0, s * .1]);
        for (let z = 4; z < CHUNK; z += 8) { b.cyl(.12, .14, 4.2, s * 9.5, 3.2, -z, C.cream, undefined, 8); b.beam([s * 9.5, 4, -z], [s * 7.6, 5.0, -z], .1, C.cream); }
        for (const z of [8, 30]) { if (look === 'coast') pine(b, s * 14, -z, 10); else tree(b, r, s * 15, -z, look === 'town' ? 'jac' : 'gum'); };
      }
      for (let i = 0; i < 6; i++) {               // people waiting
        const x = s * (7.3 + r() * 1.8), z = -3 - i * 6.2 - r() * 2, c = shirts[Math.floor(r() * 6)], k = skins[Math.floor(r() * 4)], h = .9 + r() * .2;
        b.add(new T.CapsuleGeometry(.25, .5, 3, 8), c, [x, 1.1 + 1.05 * h, z]); b.cyl(.2, .17, .7, x, 1.45, z, 0x34405e, undefined, 8); b.ball(.2, x, 1.1 + 1.72 * h, z, k); b.ball(.205, x + s * .03, 1.1 + 1.78 * h, z, 0x2c1c18, [1, .85, 1]);
        if (i % 2) b.box(.3, .38, .16, x - s * .3, 1.8, z, shirts[(i * 2) % 6]);
      }
      for (const z of [11, 28]) { b.box(.6, .1, 2.4, s * 9.6, 1.62, -z, C.wood); b.box(.1, .6, 2.4, s * 9.9, 2, -z, C.wood); }
      for (const z of [9, 29]) { const m = sign(name, 3.6, .95, '#fff0d2', '#46318f'); m.position.set(s * 7.2, 4.2, -z); b.box(3.8, 1.15, .1, s * 7.2, 4.2, -z - .08, C.violet); g.add(m); }
    }
    ads = ads || [['HOLD YOUR CHIPS', 'Ibis about'], ['FLAT WHITE', 'Worth running for'], ['MIND THE MAGPIE', 'It remembers you']];
    [[-1, 19, 0], [1, 19, 1], [-1, 36, 2]].forEach(([s, z, i]) => { const m = sign(ads[i][0], 3.6, 2, ['#ff5d47', '#6b4fc8', '#18a5a0'][i], '#fff0d2', ads[i][1]); m.position.set(s * (under ? 5.96 : 10.1), under ? 4.4 : 3.1, -z); m.position.x = s * 10.1; m.position.y = 3.1; m.rotation.y = -s * Math.PI / 2; g.add(m); });
    if (under) {
      for (const s of [-1, 1]) { b.box(.5, 11, CHUNK, s * 10.5, 5.5, -CHUNK / 2, [0x9fd8cf, 0xf0c0a8, 0xf3dc94, 0xc3b1ea][name.length % 4]); b.box(.1, .5, CHUNK, s * 10.2, 6.2, -CHUNK / 2, C.violet); for (let z = 5; z < CHUNK; z += 10) { b.cyl(.35, .35, 10, s * 9.5, 6, -z, C.cream, undefined, 12); l.box(3, .12, .5, s * 7.8, 9.6, -z - 5, 0xffffff); } }
      b.box(21.5, .6, CHUNK, 0, 11, -CHUNK / 2, 0x5a4f74); for (let z = 0; z < CHUNK; z += 10) b.box(21, .4, .8, 0, 10.6, -z, 0x8576a8);
      l.box(.5, .1, CHUNK, -4.6, 10.4, -CHUNK / 2, 0xffffff); l.box(.5, .1, CHUNK, 4.6, 10.4, -CHUNK / 2, 0xffffff);
    } else { gantry(b, -20); wires(b); }
    g.add(pair(b, l));
    return g;
  }
  function skyline() {                            // invented towers, none based on a real building
    const b = new Build(), r = rnd(31);
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 26; i++) {
      const w = 7 + r() * 9, h = (layer ? 34 : 52) + r() * (layer ? 26 : 48) * (1 - Math.abs(i - 13) / 16), x = (i - 13) * 11 + r() * 5, z = layer ? 0 : -30, c = layer ? [0x9c8fd0, 0xa99cda, 0x8f84c6][i % 3] : 0xc3b6e4;
      b.box(w, h, 8, x, h / 2, z, c);
      if (i % 3 === 0) b.box(w * .6, 7, 6, x, h + 3, z, c); if (i % 5 === 0) b.box(.7, 16, .7, x, h + 8, z, c);
      if (layer) for (let q = 0; q < 5; q++) b.box(w * .7, 1, .4, x, h * .3 + q * h * .13, z + 4.1, 0xffe3b8);
    }
    return b.mesh(flat);
  }

  return { C, bend, lit, glow, curved, car, rampModel, low, high, blockModel, coinGeo, power, runner, ibis, magpie, terraces, yards, tunnel, portal, bridge, station, viaduct, bush, beach, cliffs, ridge, skyline, DECK, WATER };
})();
