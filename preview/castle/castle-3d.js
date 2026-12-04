/* Hello Duang · Unified 3D Floating Castle + Island WebGL2/WebGL1 GLB PBR Renderer
 * Zero external CDN dependencies (100% local & LAN reliable).
 * Loads assets/models/castle-island.glb and renders it composited over the static empty-plate
 * time-of-day background with:
 *   - Real 3D rotation of castle + floating island together (drag yaw, subtle pitch, inertia, idle sway, turn-to-back button)
 *   - Time-of-day matched PBR lighting (Day sunlight / Sunset golden horizon / Night moonlight + glowing windows & lanterns)
 *   - Tangent-space normal mapping (via screen-space derivatives), hemisphere sky/ground bounce, ACES filmic tone mapping
 *   - Live animated waterfall UV cascade, gentle splash shimmer, breeze-waving flags, and subtle floating bob
 */
(function () {
  'use strict';

  var MODEL_URL = 'assets/models/castle-island.glb?v=20261204a';
  var HERO_YAW = -0.26;    // Slight 3/4 hero angle matching front render (shows double door + crown banner + waterfall)
  var HERO_PITCH = 0.23;   // Slightly elevated view showing island meadow & waterfall cleanly
  var MIN_PITCH = 0.06;
  var MAX_PITCH = 0.56;
  var MIN_ZOOM = 0.84;
  var MAX_ZOOM = 1.28;

  /* ---------- Time-of-day lighting presets composited into empty plates & official 效果图 ---------- */
  var LIGHTS = {
    day: {
      sunDir: [0.70, 0.62, 0.34],
      sunCol: [1.00, 0.93, 0.82],
      sunInt: 0.94,
      skyCol: [0.46, 0.69, 0.93],
      gndCol: [0.36, 0.42, 0.34],
      ambInt: 0.33,
      shdCol: [0.38, 0.50, 0.67],
      rimDir: [-0.58, 0.48, -0.66],
      rimCol: [0.68, 0.83, 0.97],
      rimInt: 0.13,
      emScale: 1.02,
      lanternInt: 0.34,
      lanternCol: [1.00, 0.76, 0.36],
      fogCol: [0.66, 0.78, 0.90],
      fogAmt: 0.34,
      hazeAmt: 0.11,
      underAmt: 0.94,
      liftCol: [0.15, 0.24, 0.37],
      liftAlpha: 0.53,
      exp: 0.73,
      wrap: 0.06,
      aoStr: 0.86,
      normBoost: 1.36,
      albedoCont: 1.20,
      warmth: [1.01, 0.98, 0.94],
      sat: 0.94,
      cont: 0.10,
      spriteTint: [0.97, 0.97, 0.96]
    },
    sunset: {
      sunDir: [0.84, 0.28, 0.34],
      sunCol: [1.00, 0.54, 0.26],
      sunInt: 1.04,
      skyCol: [0.48, 0.36, 0.54],
      gndCol: [0.34, 0.24, 0.27],
      ambInt: 0.33,
      shdCol: [0.44, 0.31, 0.48],
      rimDir: [-0.64, 0.36, -0.66],
      rimCol: [0.95, 0.62, 0.46],
      rimInt: 0.18,
      emScale: 1.75,
      lanternInt: 0.84,
      lanternCol: [1.00, 0.64, 0.24],
      fogCol: [0.68, 0.49, 0.50],
      fogAmt: 0.40,
      hazeAmt: 0.15,
      underAmt: 0.97,
      liftCol: [0.18, 0.14, 0.22],
      liftAlpha: 0.59,
      exp: 0.70,
      wrap: 0.05,
      aoStr: 0.90,
      normBoost: 1.42,
      albedoCont: 1.22,
      warmth: [1.04, 0.90, 0.84],
      sat: 0.97,
      cont: 0.11,
      spriteTint: [0.98, 0.85, 0.78]
    },
    night: {
      sunDir: [0.58, 0.72, 0.38],
      sunCol: [0.42, 0.65, 1.00],
      sunInt: 0.36,
      skyCol: [0.11, 0.22, 0.42],
      gndCol: [0.06, 0.12, 0.22],
      ambInt: 0.24,
      shdCol: [0.10, 0.20, 0.38],
      rimDir: [-0.52, 0.56, -0.64],
      rimCol: [0.42, 0.64, 0.94],
      rimInt: 0.18,
      emScale: 2.50,
      lanternInt: 1.28,
      lanternCol: [1.00, 0.66, 0.22],
      fogCol: [0.18, 0.30, 0.47],
      fogAmt: 0.44,
      hazeAmt: 0.16,
      underAmt: 0.99,
      liftCol: [0.03, 0.07, 0.16],
      liftAlpha: 0.65,
      exp: 0.62,
      wrap: 0.08,
      aoStr: 0.82,
      normBoost: 1.28,
      albedoCont: 1.16,
      warmth: [0.72, 0.86, 1.12],
      sat: 0.92,
      cont: 0.09,
      spriteTint: [0.72, 0.81, 0.95]
    }
  };

  /* ---------- Minimal 4x4 Matrix & Quaternion Math ---------- */
  function mat4Identity() {
    var m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function mat4Mul(out, a, b) {
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    var a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    for (var i = 0; i < 4; i++) {
      var b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
      out[i * 4]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
      out[i * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
      out[i * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
      out[i * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    }
    return out;
  }

  function mat4FromTRS(t, q, s) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    var x2 = x + x, y2 = y + y, z2 = z + z;
    var xx = x * x2, xy = x * y2, xz = x * z2;
    var yy = y * y2, yz = y * z2, zz = z * z2;
    var wx = w * x2, wy = w * y2, wz = w * z2;
    var sx = s[0], sy = s[1], sz = s[2];
    var m = new Float32Array(16);
    m[0] = (1 - (yy + zz)) * sx;
    m[1] = (xy + wz) * sx;
    m[2] = (xz - wy) * sx;
    m[3] = 0;
    m[4] = (xy - wz) * sy;
    m[5] = (1 - (xx + zz)) * sy;
    m[6] = (yz + wx) * sy;
    m[7] = 0;
    m[8] = (xz + wy) * sz;
    m[9] = (yz - wx) * sz;
    m[10] = (1 - (xx + yy)) * sz;
    m[11] = 0;
    m[12] = t[0];
    m[13] = t[1];
    m[14] = t[2];
    m[15] = 1;
    return m;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovRad * 0.5);
    var nf = 1.0 / (near - far);
    var m = new Float32Array(16);
    m[0] = f / aspect;
    m[5] = f;
    m[10] = (far + near) * nf;
    m[11] = -1;
    m[14] = 2 * far * near * nf;
    return m;
  }

  function mat4LookAt(eye, target, up) {
    var zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy;
    var xy = up[2] * zx - up[0] * zz;
    var xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;
    var m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
    m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
    m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
    m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[15] = 1;
    return m;
  }

  function mat4RotateYTranslate(yaw, ty) {
    var c = Math.cos(yaw), s = Math.sin(yaw);
    var m = mat4Identity();
    m[0] = c; m[2] = -s;
    m[8] = s; m[10] = c;
    m[13] = ty;
    return m;
  }

  function mat4FlightBasis(pos, vel, bankRad) {
    // Build orthonormal glTF Y-up flight matrix (local -Z = forward, +Y = up, +X = right)
    var fl = Math.hypot(vel[0], vel[1], vel[2]) || 1;
    var fx = vel[0] / fl, fy = vel[1] / fl, fz = vel[2] / fl;
    // right0 = norm(cross(fwd, [0, 1, 0])) = norm([-fz, 0, fx])
    var r0x = -fz, r0y = 0, r0z = fx;
    var rl = Math.hypot(r0x, r0z);
    if (rl < 1e-5) { r0x = 1; r0z = 0; rl = 1; }
    r0x /= rl; r0z /= rl;
    // up0 = cross(right0, fwd)
    var u0x = r0y * fz - r0z * fy;
    var u0y = r0z * fx - r0x * fz;
    var u0z = r0x * fy - r0y * fx;
    // Apply aerodynamic bank around forward axis (+bank tilts right wing up -> left/CCW turn)
    var cb = Math.cos(bankRad), sb = Math.sin(bankRad);
    var rx = r0x * cb + u0x * sb, ry = r0y * cb + u0y * sb, rz = r0z * cb + u0z * sb;
    var ux = u0x * cb - r0x * sb, uy = u0y * cb - r0y * sb, uz = u0z * cb - r0z * sb;
    var m = new Float32Array(16);
    m[0] = rx;   m[1] = ry;   m[2] = rz;   m[3] = 0;
    m[4] = ux;   m[5] = uy;   m[6] = uz;   m[7] = 0;
    m[8] = -fx;  m[9] = -fy;  m[10] = -fz; m[11] = 0;
    m[12] = pos[0]; m[13] = pos[1]; m[14] = pos[2]; m[15] = 1;
    return m;
  }

  function mat4Scale(sx, sy, sz) {
    var m = mat4Identity();
    m[0] = sx; m[5] = sy; m[10] = sz;
    return m;
  }

  function mat4Invert(m) {
    var out = new Float32Array(16);
    var a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    var a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    var a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    var a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    var b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
    var b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    var b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    var b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    var b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
    var b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det || Math.abs(det) < 1e-10) return null;
    det = 1.0 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }

  function projectToNdc(vp, p) {
    var x = p[0], y = p[1], z = p[2];
    var cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    var cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    var cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    var cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 1e-4) return null;
    return [cx / cw, cy / cw, cz / cw, cw];
  }

  function mat4TranslateRotateZ(tx, ty, tz, rz) {
    var c = Math.cos(rz), s = Math.sin(rz);
    var m = mat4Identity();
    m[0] = c;  m[1] = s;
    m[4] = -s; m[5] = c;
    m[12] = tx; m[13] = ty; m[14] = tz;
    return m;
  }

  /* ---------- Sky Creature Trajectories ---------- */
  // Local bird flock stays near the floating castle (island-local coordinates).
  var BIRD_SPECS = [
    { dth: 0.00, dr:  0.00, dz:  0.05, ph: 0.00 },
    { dth: 0.13, dr: -0.38, dz:  0.22, ph: 1.15 },
    { dth: 0.16, dr:  0.22, dz: -0.14, ph: 2.30 },
    { dth: 0.27, dr: -0.52, dz:  0.34, ph: 3.45 },
    { dth: 0.31, dr:  0.15, dz:  0.12, ph: 4.60 },
    { dth: 0.43, dr: -0.25, dz: -0.06, ph: 5.75 },
    { dth: 0.48, dr:  0.08, dz:  0.28, ph: 0.65 }
  ];

  // Background pterosaur lives in the far-right waterfall mountain region of the empty plate,
  // rendered on a separate background canvas (#castle-ptero, z-index 1) with a fixed default camera
  // so castle pinch-zoom / drag / pitch never scales or shifts it.
  // Anchors match time-of-day.js VARIANTS (rfall right far-mountain waterfall) and stay dFrac > 1.0
  // (behind the 3D floating island).
  var PTERO_PERCH_LOOK = [-0.88, 0.06, 0.47];
  var PTERO_WATERFALL_PATHS = {
    desktop: {
      iw: 1984, ih: 992, fx: 0.50, fy: 0.50, stretch: true,
      // Flat sunlit blocky stone terrace right beside the rfall waterfall crest (1460,352,122x300)
      perch: [1694, 322, 1.65],
      look: PTERO_PERCH_LOOK,
      waypoints: [
        [1535, 368, 1.50], // Launch left-forward across the upper waterfall crest
        [1395, 305, 1.52], // Wide turn over the waterfall canyon (well right of the 3D keep)
        [1455, 185, 1.64], // Climb smoothly into the bright sky above the mountain
        [1675, 155, 1.76], // High soar above the waterfall summit & clouds
        [1825, 240, 1.74]  // Curve around the right peak into a smooth landing flare
      ]
    },
    ipad: {
      iw: 1200, ih: 1600, fx: 0.50, fy: 0.50, stretch: false,
      // Flat sunlit stone summit directly above rfall (1000,530,150x270), safely inside cover crop
      perch: [1070, 476, 1.58],
      look: PTERO_PERCH_LOOK,
      waypoints: [
        [965,  515, 1.46], // Launch left-forward past the waterfall lip
        [865,  470, 1.48], // Wide sweeping turn clear of the castle & flags
        [875,  355, 1.60], // Climb into the open sky
        [1015, 315, 1.72], // High soar above the waterfall summit
        [1098, 392, 1.68]  // Glide down-left onto the stone crown
      ]
    },
    phone: {
      iw: 1056, ih: 1872, fx: 0.50, fy: 0.49, stretch: false,
      // Vegetated blocky cliff shoulder left-above rfall (895,575,135x310), visible even under tall 9:19.5 cover crop
      perch: [910, 562, 1.40],
      look: PTERO_PERCH_LOOK,
      waypoints: [
        [820, 588, 1.32], // Launch left-forward over the waterfall shoulder
        [735, 535, 1.34], // Sweeping turn cleanly right of the castle spire & flags
        [745, 430, 1.44], // Climb into the upper sky
        [840, 390, 1.54], // High glide above the waterfall cliff
        [904, 468, 1.50]  // Gentle descent back onto the cliff ledge
      ]
    }
  };
  var PTERO_SCALE = 1.05;
  // GLB FX_Pterosaur body minY is -0.132; lift origin by foot offset so belly/feet rest on the stone ledge.
  var PTERO_PERCH_FOOT_Y = 0.12;
  var PTERO_REST_FLAP = 0.18;
  var PTERO_CYCLE = 19.0;

  function evalCatmullRom3(pts, u) {
    var n = pts.length - 3;
    var s = clamp(u, 0, 1) * n;
    var i = Math.min(n - 1, Math.floor(s));
    var t = s - i;
    var p0 = pts[i], p1 = pts[i + 1], p2 = pts[i + 2], p3 = pts[i + 3];
    var t2 = t * t, t3 = t2 * t;
    var pos = [0, 0, 0], vel = [0, 0, 0];
    for (var k = 0; k < 3; k++) {
      var c0 = 2 * p1[k];
      var c1 = -p0[k] + p2[k];
      var c2 = 2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k];
      var c3 = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k];
      pos[k] = 0.5 * (c0 + c1 * t + c2 * t2 + c3 * t3);
      vel[k] = 0.5 * (c1 + 2 * c2 * t + 3 * c3 * t2) * n;
    }
    return { pos: pos, vel: vel };
  }

  function evalPteroState(tSec, reduced, pathData) {
    var perch = pathData.perch;
    var look = pathData.look;

    // Reduced-motion / ?still: quietly landed on the right waterfall mountain ledge.
    if (reduced) {
      return {
        pos: perch.slice(),
        dir: look.slice(),
        bank: 0.0,
        flap: PTERO_REST_FLAP,
        perched: true
      };
    }

    // 19-second background waterfall loop:
    //   0.0..4.2s   landed rest on the right waterfall stone/vegetated ledge
    //   4.2..18.2s  continuous 3D soaring loop around the waterfall & upper mountain sky
    //   18.2..19.0s settle back on the ledge (blends seamlessly into 0.0..4.2s)
    var tc = ((tSec % PTERO_CYCLE) + PTERO_CYCLE) % PTERO_CYCLE;
    var TAKEOFF_T = 4.2;
    var LAND_T = 18.2;

    if (tc < TAKEOFF_T || tc >= LAND_T) {
      var idleT = tc < TAKEOFF_T ? (tc + (PTERO_CYCLE - LAND_T)) : (tc - LAND_T);
      return {
        pos: [perch[0], perch[1] + Math.sin(idleT * 1.55) * 0.018, perch[2]],
        dir: look.slice(),
        bank: 0.0,
        flap: PTERO_REST_FLAP + 0.025 * Math.sin(idleT * 1.65),
        perched: true
      };
    }

    var u = clamp((tc - TAKEOFF_T) / (LAND_T - TAKEOFF_T), 0, 1);
    var su = lerp(u, easeInOutCubic(u), 0.32);

    var ev = evalCatmullRom3(pathData.pts, su);
    var evNext = evalCatmullRom3(pathData.pts, Math.min(1, su + 0.014));
    var pos = ev.pos;
    var vel = norm3(ev.vel);
    var velNext = norm3(evNext.vel);

    // Smoothly align heading with perched look at takeoff and touchdown flare
    var dir = vel;
    if (u < 0.10) {
      dir = norm3(lerp3(look, vel, easeInOutCubic(u / 0.10)));
    } else if (u > 0.86) {
      dir = norm3(lerp3(vel, look, easeInOutCubic((u - 0.86) / 0.14)));
    }

    // Aerodynamic bank derived from horizontal turn curvature (dampened at takeoff/landing)
    var flightEnv = Math.sin(u * Math.PI);
    var turnCrossY = vel[2] * velNext[0] - vel[0] * velNext[2];
    var bank = clamp(-turnCrossY * 4.6, -0.34, 0.34) * Math.min(1, flightEnv * 2.2);

    // Wingbeat: brisk climb on takeoff, relaxed soar over the mountain sky, flare into folded rest on landing
    var flapPhase = Math.PI * 2 * (tc - TAKEOFF_T) * 1.48;
    var soarDip = 1.0 - 0.50 * Math.exp(-Math.pow((u - 0.56) / 0.18, 2));
    var activeFlap = 0.08 + 0.48 * soarDip * Math.sin(flapPhase) - 0.07 * Math.sin(2.0 * flapPhase);
    var takeoffBlend = u < 0.08 ? easeInOutCubic(u / 0.08) : 1.0;
    var landBlend = u > 0.90 ? (1.0 - easeInOutCubic((u - 0.90) / 0.10)) : 1.0;
    var wingBlend = Math.min(takeoffBlend, landBlend);
    var flap = lerp(PTERO_REST_FLAP, activeFlap, wingBlend);
    pos[1] += Math.sin(flapPhase) * 0.08 * flightEnv;

    return {
      pos: pos,
      dir: dir,
      bank: bank,
      flap: flap,
      perched: false
    };
  }

  function evalBirdPosGltf(idx, tSec) {
    var TAU = Math.PI * 2;
    var period = 9.5;
    var sp = BIRD_SPECS[idx % BIRD_SPECS.length];
    var theta = (18.0 * Math.PI / 180.0) + sp.dth - TAU * (tSec / period);
    var wob = 0.14 * Math.sin(TAU * (tSec / period) * 2.0 + sp.ph);
    var rx = 5.20 + sp.dr + wob;
    var ry = 4.90 + sp.dr + wob * 0.85;
    var bx = rx * Math.cos(theta);
    var by = ry * Math.sin(theta);
    var bz = 6.60 + sp.dz + 0.32 * Math.cos(theta - 0.60) + 0.08 * Math.sin(TAU * (tSec / period) * 2.0 + sp.ph * 1.3);
    return [bx, bz, -by];
  }

  function evalBirdFlap(idx, tSec) {
    var sp = BIRD_SPECS[idx % BIRD_SPECS.length];
    return 0.06 + 0.62 * Math.sin(Math.PI * 2 * tSec * 3.0 + sp.ph);
  }

  /* ---------- Official Duang Character Sprite Atlas & Combat Flight Path ---------- */
  // Left-to-right frames in assets/duang-sprites.webp (1024x256): [u0, v0, u1, v1, aspectWoverH]
  var DUANG_ATLAS = {
    exp_run:   [0.001953125,  0.0703125, 0.14453125,   0.9921875, 0.6186],
    exp_wave:  [0.150390625,  0.0703125, 0.2958984375, 0.9921875, 0.6314],
    mec_front: [0.3017578125, 0.0703125, 0.416015625,  0.9921875, 0.4958],
    mec_wave:  [0.421875,     0.0703125, 0.5625,       0.9921875, 0.6102],
    combat:    [0.568359375,  0.0078125, 0.771484375,  0.9921875, 0.8254]
  };
  // World-space character heights in meters (matches island/keep scale; keeps sprites readable at 1080p)
  var DUANG_HEIGHT = {
    exp_run:   1.20,
    exp_wave:  1.22,
    mec_front: 1.24,
    mec_wave:  1.24,
    combat:    1.42
  };
  var COMBAT_PERIOD = 9.5; // 9.5s side-to-side loop behind the keep (matches 2 seamless cycles in 19s review video)

  function evalCombatPosGltf(tSec) {
    // Sweeps between right (+3.30, 3.05, +0.53) and left (-3.30, 3.05, +0.53) via rear waypoint (0.0, 2.65, -2.95)
    // behind the keep so the keep occludes him mid-crossing; stays clear of doors, flags, towers & pterosaur band.
    var w = Math.PI * 2 * (tSec / COMBAT_PERIOD);
    var c = Math.cos(w);
    var s2 = Math.sin(w) * Math.sin(w);
    var theta = Math.PI * 0.5 - (Math.PI * 0.5 + 0.18) * c;
    var bx = 3.35 * Math.cos(theta);
    var by = 2.95 * Math.sin(theta);
    var bz = 3.05 - 0.40 * s2 + 0.12 * Math.sin(2.0 * w + 0.6);
    // glTF (x, y, z) = Blender (x, z_up, -y)
    return [bx, bz, -by];
  }

  function norm3(v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function lerp(a, b, k) { return a + (b - a) * k; }
  function lerp3(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function easeInOutCubic(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function bellCurve(k) { return (k <= 0 || k >= 1) ? 0 : Math.sin(k * Math.PI); }

  function transformPointMat4(m, p) {
    var x = p[0], y = p[1], z = p[2];
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14]
    ];
  }

  function cloneLight(L) {
    return {
      sunDir: L.sunDir.slice(), sunCol: L.sunCol.slice(), sunInt: L.sunInt,
      skyCol: L.skyCol.slice(), gndCol: L.gndCol.slice(), ambInt: L.ambInt,
      shdCol: L.shdCol.slice(),
      rimDir: L.rimDir.slice(), rimCol: L.rimCol.slice(), rimInt: L.rimInt,
      emScale: L.emScale, lanternInt: L.lanternInt, lanternCol: L.lanternCol.slice(),
      fogCol: L.fogCol.slice(), fogAmt: L.fogAmt,
      hazeAmt: L.hazeAmt, underAmt: L.underAmt,
      liftCol: L.liftCol.slice(), liftAlpha: L.liftAlpha,
      exp: L.exp,
      wrap: L.wrap, aoStr: L.aoStr, normBoost: L.normBoost, albedoCont: L.albedoCont,
      warmth: L.warmth.slice(), sat: L.sat, cont: L.cont,
      spriteTint: L.spriteTint.slice()
    };
  }

  /* ---------- GLSL PBR Shaders (WebGL2 & WebGL1 compatible) ---------- */
  function buildShaders(isWebGL2) {
    var vsHeader = isWebGL2
      ? '#version 300 es\n#define ATTR in\n#define VARY out\n'
      : 'precision highp float;\n#define ATTR attribute\n#define VARY varying\n';

    var fsHeader = isWebGL2
      ? '#version 300 es\nprecision highp float;\nprecision highp int;\n#define VARY in\n#define TEX2D texture\nout vec4 fragOut;\n#define OUTCOLOR fragOut\n'
      : '#extension GL_OES_standard_derivatives : enable\nprecision highp float;\nprecision highp int;\n#define VARY varying\n#define TEX2D texture2D\n#define OUTCOLOR gl_FragColor\n';

    var vs = vsHeader + [
      'precision highp float;',
      'precision highp int;',
      'ATTR vec3 aPos;',
      'ATTR vec3 aNorm;',
      'ATTR vec2 aUV;',
      'uniform mat4 uModel;',
      'uniform mat4 uVP;',
      'uniform float uTime;',
      'uniform int uFxMode;', // 0=normal, 1=waterfall, 2=splash, 3=flag
      'uniform vec2 uSplashCenter;',
      'VARY vec3 vWorldPos;',
      'VARY vec3 vWorldNorm;',
      'VARY vec2 vUV;',
      'VARY vec3 vLocalPos;',
      'void main() {',
      '  vec3 p = aPos;',
      '  vec3 n = aNorm;',
      '  if (uFxMode == 3) {',
      '    // Gentle breeze ripple along flag length (UV.x = 0 at pole -> 1 at tip)',
      '    float w = clamp(aUV.x, 0.0, 1.0);',
      '    float wave = sin(uTime * 3.4 - w * 5.2 + p.y * 1.3) * 0.065 * w * w;',
      '    p.z += wave;',
      '    p.y += cos(uTime * 2.6 - w * 4.0) * 0.018 * w;',
      '  } else if (uFxMode == 2) {',
      '    // Gentle radial breathing around dynamic splash center',
      '    float pulse = 1.0 + sin(uTime * 3.0) * 0.035;',
      '    vec2 d = p.xz - uSplashCenter;',
      '    p.xz = uSplashCenter + d * pulse;',
      '  }',
      '  vec4 wp = uModel * vec4(p, 1.0);',
      '  vWorldPos = wp.xyz;',
      '  vWorldNorm = normalize(mat3(uModel) * n);',
      '  vUV = aUV;',
      '  vLocalPos = p;',
      '  gl_Position = uVP * wp;',
      '}'
    ].join('\n');

    var fs = fsHeader + [
      'VARY vec3 vWorldPos;',
      'VARY vec3 vWorldNorm;',
      'VARY vec2 vUV;',
      'VARY vec3 vLocalPos;',
      '',
      'uniform vec3 uEye;',
      'uniform float uTime;',
      'uniform int uFxMode;',
      'uniform int uMatKind;', // 0=other, 1=stone/stair, 2=roof, 3=grass/tuft, 4=leaf/vine, 5=rock, 6=window/lantern
      'uniform int uIsCreature;',
      '',
      '// Material',
      'uniform vec4 uBaseColor;',
      'uniform float uMetallic;',
      'uniform float uRoughness;',
      'uniform vec3 uEmissive;',
      'uniform float uEmissiveStr;',
      'uniform float uNormalScale;',
      'uniform float uAlphaCutoff;',
      'uniform int uHasBaseTex;',
      'uniform int uHasNormTex;',
      'uniform int uHasEmTex;',
      'uniform sampler2D uBaseTex;',
      'uniform sampler2D uNormTex;',
      'uniform sampler2D uEmTex;',
      '',
      '// Lighting & material response (interpolated per time-of-day)',
      'uniform vec3 uSunDir;',
      'uniform vec3 uSunCol;',
      'uniform float uSunInt;',
      'uniform vec3 uSkyCol;',
      'uniform vec3 uGndCol;',
      'uniform float uAmbInt;',
      'uniform vec3 uShdCol;',
      'uniform vec3 uRimDir;',
      'uniform vec3 uRimCol;',
      'uniform float uRimInt;',
      'uniform float uEmScale;',
      'uniform float uLanternInt;',
      'uniform vec3 uLanternCol;',
      'uniform vec3 uFogCol;',
      'uniform float uFogAmt;',
      'uniform float uHazeAmt;',
      'uniform float uUnderAmt;',
      'uniform vec3 uLiftCol;',
      'uniform float uExp;',
      'uniform float uWrap;',
      'uniform float uAoStr;',
      'uniform float uNormBoost;',
      'uniform float uAlbedoCont;',
      'uniform vec3 uWarmth;',
      'uniform float uSat;',
      'uniform float uCont;',
      'uniform mat4 uModel;',
      '',
      'vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }',
      'vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }',
      'vec3 acesFilm(vec3 x) {',
      '  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;',
      '  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);',
      '}',
      'vec3 lumContrast(vec3 c, float p, float pivot) {',
      '  float L = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.004);',
      '  float tL = pivot * pow(L / pivot, p);',
      '  return clamp(c * (tL / L), 0.0, 1.0);',
      '}',
      'vec2 evalTreeShadow(vec2 p, vec2 c, float r, vec2 shOff) {',
      '  float dc = length(p - c) / r;',
      '  float ds = length(p - (c + shOff * 0.55)) / (r * 1.12);',
      '  float ao = 1.0 - (1.0 - smoothstep(0.32, 1.15, dc)) * 0.34;',
      '  float sh = 1.0 - (1.0 - smoothstep(0.28, 1.18, ds)) * 0.52;',
      '  return vec2(ao, sh);',
      '}',
      'float evalWarmLight(vec3 pLight, vec3 wp, vec3 N, float falloff) {',
      '  vec3 d = pLight - wp;',
      '  float att = 1.0 / (1.0 + dot(d, d) * falloff);',
      '  float facing = max(dot(N, normalize(d)) * 0.62 + 0.38, 0.0);',
      '  return facing * att;',
      '}',
      '',
      'vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv, vec3 mapN) {',
      '  vec3 dp1 = dFdx(pos);',
      '  vec3 dp2 = dFdy(pos);',
      '  vec2 duv1 = dFdx(uv);',
      '  vec2 duv2 = dFdy(uv);',
      '  vec3 dp2perp = cross(dp2, N);',
      '  vec3 dp1perp = cross(N, dp1);',
      '  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;',
      '  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;',
      '  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);',
      '  mat3 TBN = mat3(T * invmax, B * invmax, N);',
      '  return normalize(TBN * mapN);',
      '}',
      '',
      'void main() {',
      '  vec2 uv = vUV;',
      '  if (uFxMode == 1) {',
      '    uv.y = fract(uv.y - uTime * 1.15);',
      '    uv.x += sin(vLocalPos.y * 5.0 - uTime * 4.0) * 0.012;',
      '  }',
      '',
      '  vec4 baseSample = (uHasBaseTex == 1) ? TEX2D(uBaseTex, uv) : vec4(1.0);',
      '  vec3 albedo = srgbToLinear(baseSample.rgb) * uBaseColor.rgb;',
      '  float alpha = baseSample.a * uBaseColor.a;',
      '  if (uAlphaCutoff > 0.0 && alpha < uAlphaCutoff) discard;',
      '',
      '  if (uFxMode == 2) {',
      '    float shim = 0.88 + 0.16 * sin(uTime * 4.5 + length(uv - 0.5) * 24.0);',
      '    albedo *= shim;',
      '  }',
      '',
      '  vec3 Ngeom = normalize(vWorldNorm);',
      '  if (!gl_FrontFacing) Ngeom = -Ngeom;',
      '  vec3 N = Ngeom;',
      '  float cavity = 1.0;',
      '  if (uHasNormTex == 1) {',
      '    vec3 rawN = TEX2D(uNormTex, uv).xyz * 2.0 - 1.0;',
      '    float slope = length(rawN.xy);',
      '    cavity = 1.0 - clamp(slope * 0.62, 0.0, 0.38) * uAoStr;',
      '    vec3 mapN = vec3(rawN.xy * uNormalScale * uNormBoost, rawN.z);',
      '    N = perturbNormal(Ngeom, vWorldPos, uv, mapN);',
      '  }',
      '',
      '  // Material-specific albedo micro-contrast & tonal harmony matched to 效果图',
      '  float aL = max(dot(albedo, vec3(0.2126, 0.7152, 0.0722)), 0.004);',
      '  if (uMatKind == 1) {',
      '    // Stone & stairs: crisp mortar contrast, clean sandstone balance & subtle block weathering',
      '    float isStone = 1.0 - smoothstep(0.02, 0.12, albedo.g - albedo.r);',
      '    albedo = lumContrast(albedo, uAlbedoCont, 0.45);',
      '    albedo *= mix(vec3(1.0), vec3(1.00, 0.96, 0.90), isStone);',
      '    float sVar = sin(vLocalPos.x * 3.1 + vLocalPos.y * 2.4) * cos(vLocalPos.z * 2.9 - vLocalPos.y * 1.7);',
      '    albedo *= mix(vec3(0.95, 0.95, 0.97), vec3(1.05, 1.02, 0.96), sVar * 0.5 + 0.5);',
      '  } else if (uMatKind == 2) {',
      '    // Terracotta roofs: warm burnt-clay richness & deeper stepped shingle relief',
      '    albedo = mix(albedo, vec3(aL * 1.20, aL * 0.90, aL * 0.66), 0.18);',
      '    albedo = lumContrast(albedo, uAlbedoCont * 1.05, 0.22) * vec3(1.04, 1.01, 0.90);',
      '    float tierGrad = 0.93 + 0.12 * fract(vLocalPos.y * 4.0);',
      '    albedo *= tierGrad;',
      '  } else if (uMatKind == 3) {',
      '    // Meadow grass: warmer sunlit olive-green with organic multi-scale tonal patches',
      '    float isGreen = smoothstep(0.01, 0.12, albedo.g - albedo.r * 0.78);',
      '    vec3 meadow = mix(albedo, vec3(aL * 1.12, aL * 0.98, aL * 0.66), 0.28);',
      '    meadow = lumContrast(meadow, 1.0 + (uAlbedoCont - 1.0) * 0.55, 0.36) * vec3(1.08, 0.82, 0.92);',
      '    float gPatch = 0.5 + 0.5 * (0.58 * sin(vLocalPos.x * 1.15 + vLocalPos.z * 0.85) * cos(vLocalPos.x * 0.72 - vLocalPos.z * 1.32) + 0.42 * sin(vLocalPos.x * 2.55 - vLocalPos.z * 2.10 + 1.4));',
      '    vec3 patchCol = mix(vec3(0.82, 0.89, 0.84), vec3(1.14, 1.08, 0.92), gPatch);',
      '    albedo = mix(albedo * vec3(0.92, 0.88, 0.84), meadow * patchCol, isGreen);',
      '  } else if (uMatKind == 4) {',
      '    // Tree leaves & vines: lush layered foliage with sunlit crowns & deeper olive undersides',
      '    float isLeaf = smoothstep(0.02, 0.12, albedo.g - albedo.b * 0.95);',
      '    vec3 foliage = mix(albedo, vec3(aL * 1.04, aL * 1.00, aL * 0.68), 0.22);',
      '    foliage = lumContrast(foliage, uAlbedoCont * 0.92, 0.30) * vec3(1.04, 0.80, 0.92);',
      '    float crown = smoothstep(-0.35, 0.65, Ngeom.y) * 0.55 + 0.45 * smoothstep(0.45, 2.25, vLocalPos.y);',
      '    foliage *= mix(vec3(0.76, 0.84, 0.82), vec3(1.12, 1.08, 0.88), crown);',
      '    albedo = mix(albedo, foliage, isLeaf);',
      '  } else if (uMatKind == 5) {',
      '    // Cliff rock underside: cooler weathered stone, sharper terrace stratification & crack contrast',
      '    albedo = lumContrast(albedo, uAlbedoCont * 1.22, 0.34) * vec3(0.71, 0.70, 0.70);',
      '    float strata = 0.88 + 0.20 * fract(vLocalPos.y * 1.85);',
      '    albedo *= strata;',
      '  } else if (uMatKind == 0 && uFxMode == 0) {',
      '    albedo = lumContrast(albedo, mix(1.0, uAlbedoCont, 0.32), 0.42);',
      '  }',
      '',
      '  vec3 V = normalize(uEye - vWorldPos);',
      '  vec3 L = normalize(uSunDir);',
      '  vec3 H = normalize(L + V);',
      '',
      '  float NdotLraw = dot(N, L);',
      '  float NdotL = max(NdotLraw, 0.0);',
      '  float NdotV = max(dot(N, V), 0.001);',
      '  float NdotH = max(dot(N, H), 0.0);',
      '',
      '  // GGX-inspired specular + preset-tuned wrap diffuse for crisp voxel modeling',
      '  float rough = clamp(uRoughness, 0.08, 1.0);',
      '  float a2 = rough * rough * rough * rough;',
      '  float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);',
      '  float D = a2 / (3.14159 * denom * denom + 1e-5);',
      '  vec3 F0 = mix(vec3(0.04), albedo, uMetallic);',
      '  vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);',
      '  vec3 spec = (D * F) * 0.25 / (NdotL + NdotV + 0.25);',
      '  vec3 kD = (1.0 - F) * (1.0 - uMetallic);',
      '',
      '  // Analytical contact AO, directional cast shadows & sculptural island underside 实',
      '  float contactAO = 1.0;',
      '  float castShd = 1.0;',
      '  float underAO = 1.0;',
      '  float underDirect = 1.0;',
      '  float belowRim = 0.0;',
      '  if (uIsCreature == 0) {',
      '    // Model-space sun vector so cast shadows track sun direction as island yaws',
      '    vec3 Lloc = normalize(vec3(dot(uModel[0].xyz, L), dot(uModel[1].xyz, L), dot(uModel[2].xyz, L)));',
      '    vec2 shOff = -Lloc.xz / max(Lloc.y, 0.38);',
      '    float shLen = length(shOff);',
      '    if (shLen > 1.35) shOff *= (1.35 / shLen);',
      '',
      '    // Meadow & stairs ground contact shadows',
      '    float onGround = (1.0 - smoothstep(0.04, 0.28, abs(vLocalPos.y))) * smoothstep(0.20, 0.65, Ngeom.y);',
      '    if (onGround > 0.01) {',
      '      float cAO = 1.0;',
      '      float cSh = 1.0;',
      '      // Castle footprint contact AO + cast shadow on lawn',
      '      vec2 cp = abs(vLocalPos.xz) - vec2(1.92);',
      '      float dCastle = max(cp.x, cp.y);',
      '      if (dCastle > -0.15) {',
      '        cAO *= 1.0 - (1.0 - smoothstep(0.0, 0.78, max(dCastle, 0.0))) * 0.28;',
      '        vec2 sp = abs(vLocalPos.xz - shOff * 0.92) - vec2(1.98);',
      '        float dSh = max(sp.x, sp.y);',
      '        cSh *= 1.0 - (1.0 - smoothstep(-0.15, 0.68, dSh)) * 0.50;',
      '      }',
      '      // 5 voxel tree canopy contact & cast shadows (matching widened build_castle_island.py coords)',
      '      vec2 ts1 = evalTreeShadow(vLocalPos.xz, vec2(-4.75,  0.50), 0.96, shOff);',
      '      vec2 ts2 = evalTreeShadow(vLocalPos.xz, vec2( 4.75,  0.50), 0.96, shOff);',
      '      vec2 ts3 = evalTreeShadow(vLocalPos.xz, vec2( 3.75,  3.50), 0.72, shOff);',
      '      vec2 ts4 = evalTreeShadow(vLocalPos.xz, vec2(-3.75, -3.50), 0.92, shOff);',
      '      vec2 ts5 = evalTreeShadow(vLocalPos.xz, vec2( 3.75, -3.50), 0.92, shOff);',
      '      cAO *= ts1.x * ts2.x * ts3.x * ts4.x * ts5.x;',
      '      cSh *= ts1.y * ts2.y * ts3.y * ts4.y * ts5.y;',
      '      contactAO *= mix(1.0, cAO, onGround * uAoStr);',
      '      castShd *= mix(1.0, cSh, onGround * uAoStr);',
      '    }',
      '',
      '    // Architectural wall-base grounding & under-cornice eave occlusion',
      '    if (vLocalPos.y >= 0.0) {',
      '      float baseBand = 1.0 - smoothstep(0.0, 0.52, vLocalPos.y);',
      '      float keepCornice = smoothstep(3.52, 3.96, vLocalPos.y) * (1.0 - smoothstep(3.98, 4.10, vLocalPos.y)) * (1.0 - smoothstep(0.88, 1.18, max(abs(vLocalPos.x), abs(vLocalPos.z))));',
      '      float towerCornice = smoothstep(1.75, 2.08, vLocalPos.y) * (1.0 - smoothstep(2.12, 2.25, vLocalPos.y));',
      '      float archAO = (1.0 - baseBand * 0.14) * (1.0 - keepCornice * 0.24) * (1.0 - towerCornice * 0.12);',
      '      contactAO *= mix(1.0, archAO, uAoStr);',
      '    }',
      '',
      '    // Sculptural island underside rock 实: overhang self-shadow, dark downward faces & recessed crevices',
      '    belowRim = smoothstep(0.05, -0.45, vLocalPos.y);',
      '    float depthNorm = clamp((-vLocalPos.y - 0.25) / 4.45, 0.0, 1.0);',
      '    float rLocal = length(vLocalPos.xz);',
      '    float rNorm = clamp(rLocal / 6.45, 0.0, 1.0);',
      '    float expectedR = mix(6.35, 1.95, depthNorm);',
      '    float recessAO = mix(0.48, 1.0, smoothstep(-1.55, 0.25, rLocal - expectedR));',
      '    float depthAO = mix(1.0, 0.23 + 0.77 * smoothstep(-4.65, -0.10, vLocalPos.y), uUnderAmt);',
      '    float downAO = mix(1.0, mix(0.26, 1.0, smoothstep(-0.82, 0.28, Ngeom.y)), belowRim * uUnderAmt);',
      '    float rawUnderAO = depthAO * downAO * mix(1.0, recessAO, belowRim * uUnderAmt);',
      '    underAO = max(mix(1.0, rawUnderAO, uAoStr), 0.16);',
      '    float overhangShd = mix(1.0, smoothstep(0.20, 0.94, rNorm) * (1.0 - 0.76 * depthNorm), belowRim);',
      '    float downSunCut = mix(1.0, smoothstep(-0.48, 0.22, Ngeom.y), belowRim);',
      '    underDirect = mix(1.0, overhangShd * downSunCut, uUnderAmt);',
      '  }',
      '',
      '  float wrapL = max((NdotLraw + uWrap) / (1.0 + uWrap), 0.0);',
      '  float dirCavity = mix(1.0, cavity, 0.55);',
      '  vec3 direct = (kD * albedo * wrapL / 3.14159 + spec * NdotL) * uSunCol * uSunInt * 2.4 * dirCavity * castShd * underDirect;',
      '',
      '  // Hemisphere sky/ground ambient + directional shadow-side & underside plate-matched sky fill',
      '  float hemi = N.y * 0.5 + 0.5;',
      '  vec3 hemiCol = mix(uGndCol, uSkyCol, hemi);',
      '  float shdWeight = clamp(-NdotLraw * 0.5 + 0.5, 0.0, 1.0) * 0.36;',
      '  vec3 ambCol = mix(hemiCol, uShdCol, shdWeight);',
      '  ambCol = mix(ambCol, uShdCol * 0.76, belowRim * 0.48);',
      '  vec3 amb = ambCol * albedo * uAmbInt * underAO * contactAO * cavity;',
      '',
      '  // Soft atmospheric horizon light-wrap (modest rim so silhouette integrates into plate air)',
      '  float fres = pow(1.0 - NdotV, 3.0);',
      '  float rimN = max(dot(N, normalize(uRimDir)) * 0.5 + 0.5, 0.0);',
      '  vec3 rim = uRimCol * fres * rimN * uRimInt * (0.35 + 0.65 * albedo) * (1.0 - belowRim * 0.68);',
      '',
      '  // Warm point-light bounce from front archway, garden lantern, curtain wall windows & keep (masked above island underside)',
      '  vec3 pDoor   = (uModel * vec4( 0.00, 0.55,  2.15, 1.0)).xyz;',
      '  vec3 pGarden = (uModel * vec4(-1.40, 1.08,  3.25, 1.0)).xyz;',
      '  vec3 pRightW = (uModel * vec4( 2.18, 0.68,  0.05, 1.0)).xyz;',
      '  vec3 pLeftW  = (uModel * vec4(-2.18, 0.68,  0.05, 1.0)).xyz;',
      '  vec3 pBackW  = (uModel * vec4( 0.00, 0.68, -2.18, 1.0)).xyz;',
      '  vec3 pKeepF  = (uModel * vec4( 0.00, 3.12,  1.18, 1.0)).xyz;',
      '  float wSum = evalWarmLight(pDoor,   vWorldPos, N, 0.78)',
      '             + evalWarmLight(pGarden, vWorldPos, N, 0.86) * 1.10',
      '             + evalWarmLight(pRightW, vWorldPos, N, 0.82) * 0.95',
      '             + evalWarmLight(pLeftW,  vWorldPos, N, 0.82) * 0.72',
      '             + evalWarmLight(pBackW,  vWorldPos, N, 0.82) * 0.85',
      '             + evalWarmLight(pKeepF,  vWorldPos, N, 0.68) * 0.65;',
      '  float aboveIsland = (uIsCreature == 0) ? smoothstep(-0.35, 0.15, vLocalPos.y) : 0.25;',
      '  vec3 warmBounce = albedo * uLanternCol * wSum * uLanternInt * 0.78 * aboveIsland;',
      '',
      '  // Emissive (windows & lanterns stay incandescent warm independent of moonlit cooling)',
      '  vec3 emCol = uEmissive;',
      '  if (uHasEmTex == 1) emCol *= srgbToLinear(TEX2D(uEmTex, uv).rgb);',
      '  float emMult = (uFxMode == 1 || uFxMode == 2) ? (0.7 + 0.3 * uEmScale) : uEmScale;',
      '  vec3 emissive = emCol * uEmissiveStr * emMult;',
      '',
      '  vec3 litCol = (direct + amb + rim) * uWarmth + warmBounce;',
      '',
      '  // Plate atmospheric integration: gentle aerial perspective, soft edge air-blend & lowest-tip mist 虚',
      '  float camDist = length(uEye - vWorldPos);',
      '  float depthF = clamp((camDist - 21.0) / 18.0, 0.0, 1.0);',
      '  float heightF = 1.0 - smoothstep(-1.5, 6.2, vLocalPos.y) * 0.45;',
      '  float edgeWrap = pow(1.0 - NdotV, 3.2) * 0.28;',
      '  float airHaze = uHazeAmt * ((0.52 + 0.48 * depthF) * heightF + edgeWrap);',
      '  if (uFxMode == 3 || uIsCreature == 1) airHaze *= 0.52;',
      '  if (uFxMode == 2) airHaze *= 0.35;',
      '  float tipMask = (uIsCreature == 0) ? pow(1.0 - smoothstep(-4.75, -2.45, vLocalPos.y), 1.35) : 0.0;',
      '  float tipMist = tipMask * uFogAmt;',
      '  if (uFxMode == 1) tipMist *= 0.35;',
      '  if (uFxMode == 2) tipMist = 0.0;',
      '  vec3 fogLin = srgbToLinear(mix(uFogCol, uLiftCol * 1.05, tipMask * 0.56));',
      '  float totalHaze = clamp(airHaze + tipMist * (1.0 - airHaze), 0.0, 0.62);',
      '  vec3 col = mix(litCol, fogLin, totalHaze) + emissive * (1.0 - totalHaze * 0.30);',
      '',
      '  // ACES Filmic Tone Mapping + sRGB + gentle saturation & smoothstep contrast',
      '  col = linearToSrgb(acesFilm(col * uExp));',
      '  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));',
      '  col = clamp(mix(vec3(luma), col, uSat), 0.0, 1.0);',
      '  vec3 sc = col * col * (3.0 - 2.0 * col);',
      '  col = clamp(mix(col, sc, uCont), 0.0, 1.0);',
      '  OUTCOLOR = vec4(col * alpha, alpha);',
      '}'
    ].join('\n');

    return { vs: vs, fs: fs };
  }

  /* ---------- GLSL Billboard Sprite Shaders (WebGL2 & WebGL1 compatible) ---------- */
  function buildSpriteShaders(isWebGL2) {
    var vsHeader = isWebGL2
      ? '#version 300 es\n#define ATTR in\n#define VARY out\n'
      : 'precision highp float;\n#define ATTR attribute\n#define VARY varying\n';

    var fsHeader = isWebGL2
      ? '#version 300 es\nprecision highp float;\nprecision highp int;\n#define VARY in\n#define TEX2D texture\nout vec4 fragOut;\n#define OUTCOLOR fragOut\n'
      : 'precision highp float;\nprecision highp int;\n#define VARY varying\n#define TEX2D texture2D\n#define OUTCOLOR gl_FragColor\n';

    var vs = vsHeader + [
      'precision highp float;',
      'precision highp int;',
      'ATTR vec2 aQ;',
      'uniform mat4 uVP;',
      'uniform vec3 uPos;',
      'uniform vec3 uRight;',
      'uniform vec3 uFwd;',
      'uniform vec3 uEye;',
      'uniform vec2 uSz;',
      'uniform vec4 uUV;',
      'uniform float uRoll;',
      'uniform float uFlip;',
      'uniform float uMode;', // 0 = sprite billboard, 2 = ground contact shadow, 3 = under-island mist lift-shadow
      'VARY vec2 vUV;',
      'VARY vec2 vQ;',
      'void main() {',
      '  vQ = aQ;',
      '  vec3 p;',
      '  if (uMode > 2.5) {',
      '    p = uPos + uRight * (aQ.x * uSz.x) + uFwd * ((aQ.y - 0.5) * uSz.y);',
      '  } else if (uMode > 1.5) {',
      '    p = uPos + uRight * (aQ.x * uSz.x) + vec3(0.0, 0.018, 0.0) + uFwd * ((aQ.y - 0.5) * uSz.y);',
      '  } else {',
      '    vec2 l = vec2(aQ.x * uSz.x, (aQ.y - 0.5) * uSz.y);',
      '    float cs = cos(uRoll), sn = sin(uRoll);',
      '    l = vec2(l.x * cs - l.y * sn, l.x * sn + l.y * cs);',
      '    l.y += 0.5 * uSz.y;',
      '    vec3 toEye = normalize(uEye - uPos);',
      '    p = uPos + uRight * l.x + vec3(0.0, l.y, 0.0) + toEye * 0.04;',
      '  }',
      '  gl_Position = uVP * vec4(p, 1.0);',
      '  float u = uFlip > 0.5 ? (0.5 - aQ.x) : (aQ.x + 0.5);',
      '  vUV = vec2(mix(uUV.x, uUV.z, u), mix(uUV.w, uUV.y, aQ.y));',
      '}'
    ].join('\n');

    var fs = fsHeader + [
      'uniform sampler2D uTex;',
      'uniform float uMode;',
      'uniform float uAlpha;',
      'uniform float uShim;',
      'uniform float uTime;',
      'uniform vec3 uTint;',
      'VARY vec2 vUV;',
      'VARY vec2 vQ;',
      'void main() {',
      '  if (uMode > 2.5) {',
      '    // Soft premultiplied-alpha mist lift-shadow under the floating island (yaws with island)',
      '    vec2 d = vec2(vQ.x, vQ.y - 0.5) * 2.0;',
      '    float r2 = dot(d, d);',
      '    if (r2 >= 1.0) discard;',
      '    float ang = (r2 > 1e-6) ? atan(d.y, d.x) : 0.0;',
      '    float lobe = 1.0 + 0.06 * cos(ang * 4.0 + 0.4) + 0.04 * sin(ang * 3.0 - 0.8);',
      '    float r = sqrt(r2) / lobe;',
      '    float core = exp(-r * r * 3.4);',
      '    float halo = exp(-r * r * 1.38) * 0.50;',
      '    float edgeFade = 1.0 - smoothstep(0.68, 1.0, r);',
      '    float a = clamp((core * 0.78 + halo) * edgeFade, 0.0, 1.0) * uAlpha;',
      '    if (a < 0.003) discard;',
      '    vec3 col = mix(uTint * 1.12, uTint * 0.76, core);',
      '    OUTCOLOR = vec4(col * a, a);',
      '    return;',
      '  }',
      '  if (uMode > 1.5) {',
      '    vec2 d = vec2(vQ.x, vQ.y - 0.5) * 2.0;',
      '    float a = (1.0 - smoothstep(0.15, 1.0, dot(d, d))) * 0.24 * uAlpha;',
      '    if (a < 0.004) discard;',
      '    OUTCOLOR = vec4(vec3(0.10, 0.14, 0.08) * a, a);',
      '    return;',
      '  }',
      '  vec4 c = TEX2D(uTex, vUV);',
      '  if (c.a < 0.03) discard;',
      '  if (uShim > 0.0) {',
      '    vec3 s = c.rgb / max(c.a, 0.001);',
      '    float b = smoothstep(0.08, 0.30, s.b - max(s.r, s.g * 0.92));',
      '    float w = 0.5 + 0.5 * sin(uTime * 3.6 - vUV.y * 70.0 + vUV.x * 30.0);',
      '    c.rgb += vec3(0.55, 0.85, 1.0) * b * (0.10 + 0.32 * w * w) * uShim * c.a;',
      '  }',
      '  c.rgb *= uTint;',
      '  OUTCOLOR = c * uAlpha;',
      '}'
    ].join('\n');

    return { vs: vs, fs: fs };
  }

  /* ---------- Minimal Spec-Compliant GLB (glTF 2.0 Binary) Loader ---------- */
  function parseGLB(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    if (dv.getUint32(0, true) !== 0x46546C67) {
      throw new Error('Not a valid GLB file');
    }
    var version = dv.getUint32(4, true);
    if (version !== 2) throw new Error('Unsupported glTF version: ' + version);

    var json = null, bin = null;
    var offset = 12;
    while (offset < dv.byteLength) {
      var chunkLen = dv.getUint32(offset, true);
      var chunkType = dv.getUint32(offset + 4, true);
      offset += 8;
      if (chunkType === 0x4E4F534A) { // JSON
        var text = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer, offset, chunkLen));
        // Strip trailing NUL bytes in case a GLB rebuilder padded the JSON chunk with 0x00 instead of 0x20
        json = JSON.parse(text.replace(/\0+$/, ''));
      } else if (chunkType === 0x004E4942) { // BIN
        bin = arrayBuffer.slice(offset, offset + chunkLen);
      }
      offset += chunkLen;
    }
    if (!json || !bin) throw new Error('GLB missing JSON or BIN chunk');
    return { json: json, bin: bin };
  }

  function componentBytes(ct) {
    if (ct === 5120 || ct === 5121) return 1;
    if (ct === 5122 || ct === 5123) return 2;
    return 4;
  }

  function typeCount(t) {
    if (t === 'SCALAR') return 1;
    if (t === 'VEC2') return 2;
    if (t === 'VEC3') return 3;
    if (t === 'VEC4') return 4;
    if (t === 'MAT4') return 16;
    return 1;
  }

  function readAccessorFloat(gltf, bin, accIdx) {
    var acc = gltf.accessors[accIdx];
    var bv = gltf.bufferViews[acc.bufferView];
    var nComp = typeCount(acc.type);
    var cBytes = componentBytes(acc.componentType);
    var stride = bv.byteStride || (nComp * cBytes);
    var start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    var dv = new DataView(bin);
    var out = new Float32Array(acc.count * nComp);
    for (var i = 0; i < acc.count; i++) {
      var base = start + i * stride;
      for (var c = 0; c < nComp; c++) {
        var o = base + c * cBytes;
        var val = 0;
        if (acc.componentType === 5126) val = dv.getFloat32(o, true);
        else if (acc.componentType === 5123) val = acc.normalized ? dv.getUint16(o, true) / 65535 : dv.getUint16(o, true);
        else if (acc.componentType === 5122) val = acc.normalized ? Math.max(-1, dv.getInt16(o, true) / 32767) : dv.getInt16(o, true);
        else if (acc.componentType === 5121) val = acc.normalized ? dv.getUint8(o) / 255 : dv.getUint8(o);
        else if (acc.componentType === 5120) val = acc.normalized ? Math.max(-1, dv.getInt8(o) / 127) : dv.getInt8(o);
        out[i * nComp + c] = val;
      }
    }
    return { data: out, count: acc.count, min: acc.min, max: acc.max };
  }

  function readAccessorIndices(gltf, bin, accIdx) {
    var acc = gltf.accessors[accIdx];
    var bv = gltf.bufferViews[acc.bufferView];
    var cBytes = componentBytes(acc.componentType);
    var stride = bv.byteStride || cBytes;
    var start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    var dv = new DataView(bin);
    var use32 = acc.componentType === 5125;
    var out = use32 ? new Uint32Array(acc.count) : new Uint16Array(acc.count);
    for (var i = 0; i < acc.count; i++) {
      var o = start + i * stride;
      if (acc.componentType === 5125) out[i] = dv.getUint32(o, true);
      else if (acc.componentType === 5123) out[i] = dv.getUint16(o, true);
      else out[i] = dv.getUint8(o);
    }
    return { data: out, count: acc.count, glType: use32 ? 5125 : 5123 };
  }

  function decodeImageFromBufferView(gltf, bin, imgIdx) {
    var imgDef = gltf.images[imgIdx];
    var bv = gltf.bufferViews[imgDef.bufferView];
    var bytes = new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength);
    var blob = new Blob([bytes], { type: imgDef.mimeType || 'image/png' });
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = function (err) { URL.revokeObjectURL(url); reject(err); };
      im.src = url;
    });
  }

  function isPow2(v) { return (v & (v - 1)) === 0; }

  /* ---------- Controller & Renderer Bootstrap ---------- */
  function initCastle3D(opts) {
    var stage = document.getElementById('stage');
    var canvas = document.getElementById('castle-3d');
    if (!stage || !canvas) return null;

    var reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
    var stillMode = false;
    var flagHitDebug = false;
    try {
      var qs = new URLSearchParams(location.search);
      stillMode = qs.has('still');
      flagHitDebug = qs.get('flaghit') === '1';
    } catch (err) {}
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    var isGL2 = !!gl;
    if (!gl) {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
      if (gl) {
        gl.getExtension('OES_standard_derivatives');
        gl.getExtension('OES_element_index_uint');
      }
    }
    if (!gl) {
      return {
        status: 'no-webgl',
        setTime: function () {},
        setVariant: function () {},
        resetView: function () {},
        turnBack: function () {},
        getCanvas: function () { return null; }
      };
    }

    var anisoExt = gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    var maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4) : 1;

    // Compile shader program
    var src = buildShaders(isGL2);
    function compile(type, code) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, code);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error('[castle-3d] Shader compile error:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    }
    var vs = compile(gl.VERTEX_SHADER, src.vs);
    var fs = compile(gl.FRAGMENT_SHADER, src.fs);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[castle-3d] Program link error:', gl.getProgramInfoLog(prog));
      return null;
    }

    var att = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      norm: gl.getAttribLocation(prog, 'aNorm'),
      uv: gl.getAttribLocation(prog, 'aUV')
    };
    var uni = {};
    [
      'uModel', 'uVP', 'uTime', 'uFxMode', 'uMatKind', 'uIsCreature', 'uSplashCenter', 'uEye',
      'uBaseColor', 'uMetallic', 'uRoughness', 'uEmissive', 'uEmissiveStr',
      'uNormalScale', 'uAlphaCutoff', 'uHasBaseTex', 'uHasNormTex', 'uHasEmTex',
      'uBaseTex', 'uNormTex', 'uEmTex',
      'uSunDir', 'uSunCol', 'uSunInt', 'uSkyCol', 'uGndCol', 'uAmbInt', 'uShdCol',
      'uRimDir', 'uRimCol', 'uRimInt', 'uEmScale', 'uLanternInt', 'uLanternCol',
      'uFogCol', 'uFogAmt', 'uHazeAmt', 'uUnderAmt', 'uLiftCol', 'uExp', 'uWrap', 'uAoStr', 'uNormBoost', 'uAlbedoCont',
      'uWarmth', 'uSat', 'uCont'
    ].forEach(function (k) { uni[k] = gl.getUniformLocation(prog, k); });

    // 1x1 white fallback texture
    var whiteTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, whiteTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

    var mainRC = { gl: gl, isGL2: isGL2, att: att, uni: uni, whiteTex: whiteTex, anisoExt: anisoExt, maxAniso: maxAniso };

    // Dedicated background WebGL layer (#castle-ptero, z-index 1) for the far-mountain waterfall
    // pterosaur. Renders ONLY the GLB pterosaur mesh with a fixed default camera (zoom=1, HERO_PITCH)
    // so castle zoom/drag/pitch never scales or moves it, and CSS blur applies only to this layer.
    var pteroCanvas = document.getElementById('castle-ptero');
    var pteroPipe = (function initPteroPipeline() {
      if (!pteroCanvas) return null;
      var pgl = pteroCanvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      var pIsGL2 = !!pgl;
      if (!pgl) {
        pgl = pteroCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
        if (pgl) {
          pgl.getExtension('OES_standard_derivatives');
          pgl.getExtension('OES_element_index_uint');
        }
      }
      if (!pgl) return null;

      var pAnisoExt = pgl.getExtension('EXT_texture_filter_anisotropic') ||
        pgl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
        pgl.getExtension('MOZ_EXT_texture_filter_anisotropic');
      var pMaxAniso = pAnisoExt ? Math.min(8, pgl.getParameter(pAnisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4) : 1;

      var pSrc = buildShaders(pIsGL2);
      function pCompile(type, code) {
        var sh = pgl.createShader(type);
        pgl.shaderSource(sh, code);
        pgl.compileShader(sh);
        if (!pgl.getShaderParameter(sh, pgl.COMPILE_STATUS)) {
          console.error('[castle-ptero] Shader compile error:', pgl.getShaderInfoLog(sh));
          return null;
        }
        return sh;
      }
      var pvs = pCompile(pgl.VERTEX_SHADER, pSrc.vs);
      var pfs = pCompile(pgl.FRAGMENT_SHADER, pSrc.fs);
      if (!pvs || !pfs) return null;
      var pProg = pgl.createProgram();
      pgl.attachShader(pProg, pvs);
      pgl.attachShader(pProg, pfs);
      pgl.linkProgram(pProg);
      if (!pgl.getProgramParameter(pProg, pgl.LINK_STATUS)) {
        console.error('[castle-ptero] Program link error:', pgl.getProgramInfoLog(pProg));
        return null;
      }

      var pAtt = {
        pos: pgl.getAttribLocation(pProg, 'aPos'),
        norm: pgl.getAttribLocation(pProg, 'aNorm'),
        uv: pgl.getAttribLocation(pProg, 'aUV')
      };
      var pUni = {};
      [
        'uModel', 'uVP', 'uTime', 'uFxMode', 'uMatKind', 'uIsCreature', 'uSplashCenter', 'uEye',
        'uBaseColor', 'uMetallic', 'uRoughness', 'uEmissive', 'uEmissiveStr',
        'uNormalScale', 'uAlphaCutoff', 'uHasBaseTex', 'uHasNormTex', 'uHasEmTex',
        'uBaseTex', 'uNormTex', 'uEmTex',
        'uSunDir', 'uSunCol', 'uSunInt', 'uSkyCol', 'uGndCol', 'uAmbInt', 'uShdCol',
        'uRimDir', 'uRimCol', 'uRimInt', 'uEmScale', 'uLanternInt', 'uLanternCol',
        'uFogCol', 'uFogAmt', 'uHazeAmt', 'uUnderAmt', 'uLiftCol', 'uExp', 'uWrap', 'uAoStr', 'uNormBoost', 'uAlbedoCont',
        'uWarmth', 'uSat', 'uCont'
      ].forEach(function (k) { pUni[k] = pgl.getUniformLocation(pProg, k); });

      var pWhiteTex = pgl.createTexture();
      pgl.bindTexture(pgl.TEXTURE_2D, pWhiteTex);
      pgl.texImage2D(pgl.TEXTURE_2D, 0, pgl.RGBA, 1, 1, 0, pgl.RGBA, pgl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

      return {
        canvas: pteroCanvas,
        gl: pgl,
        isGL2: pIsGL2,
        prog: pProg,
        att: pAtt,
        uni: pUni,
        whiteTex: pWhiteTex,
        anisoExt: pAnisoExt,
        maxAniso: pMaxAniso,
        drawablesOpaque: [],
        drawablesBlend: [],
        creatureDrawables: [],
        texCache: {},
        matCache: {},
        lastW: 0,
        lastH: 0
      };
    })();

    // Sprite billboard program & quad VBO for the three official Duang characters
    var spriteSrc = buildSpriteShaders(isGL2);
    var spriteProg = null;
    var sAtt = { q: -1 };
    var sUni = {};
    var spriteBuf = null;
    var spriteTex = null;
    (function initSpritePipeline() {
      var svs = compile(gl.VERTEX_SHADER, spriteSrc.vs);
      var sfs = compile(gl.FRAGMENT_SHADER, spriteSrc.fs);
      if (!svs || !sfs) return;
      var sp = gl.createProgram();
      gl.attachShader(sp, svs);
      gl.attachShader(sp, sfs);
      gl.linkProgram(sp);
      if (!gl.getProgramParameter(sp, gl.LINK_STATUS)) {
        console.error('[castle-3d] Sprite program link error:', gl.getProgramInfoLog(sp));
        return;
      }
      spriteProg = sp;
      sAtt.q = gl.getAttribLocation(sp, 'aQ');
      ['uVP', 'uPos', 'uRight', 'uFwd', 'uEye', 'uSz', 'uUV', 'uRoll', 'uFlip', 'uMode', 'uTex', 'uAlpha', 'uShim', 'uTime', 'uTint']
        .forEach(function (k) { sUni[k] = gl.getUniformLocation(sp, k); });

      spriteBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 0, 0.5, 1, -0.5, 1]), gl.STATIC_DRAW);

      // Load official 1024x256 sprite atlas (WebP primary, PNG fallback, premultiplied alpha)
      var img = new Image();
      img.decoding = 'async';
      try { img.fetchPriority = 'high'; } catch (e) {}
      var triedPng = false;
      function fallbackPng() {
        if (triedPng) return;
        triedPng = true;
        img.src = 'assets/duang-sprites.png';
      }
      img.onload = function () {
        var t = gl.createTexture();
        try {
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          var canMip = isGL2 || (isPow2(img.width) && isPow2(img.height));
          if (canMip) {
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          } else {
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          }
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (anisoExt && maxAniso > 1) {
            gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
          }
          spriteTex = t;
          window.__spritesReady = img.currentSrc || img.src;
          if (opts && opts.onReady) opts.onReady(modelBounds);
        } catch (err) {
          console.warn('[castle-3d] Sprite atlas upload failed:', err);
          gl.deleteTexture(t);
          spriteTex = null;
          fallbackPng();
        } finally {
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        }
      };
      img.onerror = fallbackPng;
      img.src = 'assets/duang-sprites.webp';
    })();

    // Optional query-param-only debug overlay (?flaghit=1) showing the four turret hit volumes
    var debugBox = null;
    if (flagHitDebug) {
      (function initFlagHitDebugPipeline() {
        var vsHeader = isGL2
          ? '#version 300 es\n#define ATTR in\n'
          : 'precision highp float;\n#define ATTR attribute\n';
        var fsHeader = isGL2
          ? '#version 300 es\nprecision highp float;\nout vec4 fragOut;\n#define OUTCOLOR fragOut\n'
          : 'precision highp float;\n#define OUTCOLOR gl_FragColor\n';
        var dvs = compile(gl.VERTEX_SHADER, vsHeader + [
          'precision highp float;',
          'ATTR vec3 aCorner;',
          'uniform mat4 uMVP;',
          'uniform vec3 uBoxMin;',
          'uniform vec3 uBoxMax;',
          'void main() {',
          '  vec3 p = mix(uBoxMin, uBoxMax, aCorner);',
          '  gl_Position = uMVP * vec4(p, 1.0);',
          '}'
        ].join('\n'));
        var dfs = compile(gl.FRAGMENT_SHADER, fsHeader + [
          'uniform vec4 uColor;',
          'void main() {',
          '  OUTCOLOR = vec4(uColor.rgb * uColor.a, uColor.a);',
          '}'
        ].join('\n'));
        if (!dvs || !dfs) return;
        var dp = gl.createProgram();
        gl.attachShader(dp, dvs);
        gl.attachShader(dp, dfs);
        gl.linkProgram(dp);
        if (!gl.getProgramParameter(dp, gl.LINK_STATUS)) {
          console.error('[castle-3d] FlagHit debug program link error:', gl.getProgramInfoLog(dp));
          return;
        }
        var fillBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, fillBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
          0,0,0, 1,0,0, 1,1,0,  0,0,0, 1,1,0, 0,1,0,
          0,0,1, 1,0,1, 1,1,1,  0,0,1, 1,1,1, 0,1,1,
          0,0,0, 0,0,1, 0,1,1,  0,0,0, 0,1,1, 0,1,0,
          1,0,0, 1,0,1, 1,1,1,  1,0,0, 1,1,1, 1,1,0,
          0,0,0, 1,0,0, 1,0,1,  0,0,0, 1,0,1, 0,0,1,
          0,1,0, 1,1,0, 1,1,1,  0,1,0, 1,1,1, 0,1,1
        ]), gl.STATIC_DRAW);

        var lineBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
          0,0,0, 1,0,0,  1,0,0, 1,0,1,  1,0,1, 0,0,1,  0,0,1, 0,0,0,
          0,1,0, 1,1,0,  1,1,0, 1,1,1,  1,1,1, 0,1,1,  0,1,1, 0,1,0,
          0,0,0, 0,1,0,  1,0,0, 1,1,0,  1,0,1, 1,1,1,  0,0,1, 0,1,1
        ]), gl.STATIC_DRAW);

        debugBox = {
          prog: dp,
          aCorner: gl.getAttribLocation(dp, 'aCorner'),
          uMVP: gl.getUniformLocation(dp, 'uMVP'),
          uBoxMin: gl.getUniformLocation(dp, 'uBoxMin'),
          uBoxMax: gl.getUniformLocation(dp, 'uBoxMax'),
          uColor: gl.getUniformLocation(dp, 'uColor'),
          fillBuf: fillBuf,
          lineBuf: lineBuf,
          colors: {
            english: [0.18, 0.88, 0.36],
            chinese: [0.95, 0.62, 0.18],
            math:    [0.96, 0.25, 0.28],
            works:   [0.25, 0.76, 1.00]
          }
        };
      })();
    }

    // Three official Duang characters in island/model glTF Y-up space (x, y_up, z = -y_blender)
    // Explorer (探险) and Mecha (机甲) have independent routes, schedules, and action timers (no night reunion).
    var heroes = {
      mecha: {
        name: 'mecha',
        key: 'mec_front',
        basePos: [2.35, 0.0, 3.48], // Calm right-front lawn pose (day still)
        pos: [3.28, 0.0, -0.25],
        curPos: [3.28, 0.0, -0.25],
        routeU: 0.74,
        walkPeriod: 11.8, // + 7.0s pauses = ~18.8s total right-half figure-8 cycle
        pauseRem: 0,
        wavePeriod: 19.3,
        waveDur: 2.1,
        waveRem: 0,
        nextWaveT: 10.9, // Phase offset B (large gap from Explorer's 3.8s)
        lastWaveEndT: -10,
        lookHold: 0,
        waving: false,
        paused: false,
        sx: 1, sy: 1, roll: 0, flip: false, shim: 0, shadow: 1
      },
      explorer: {
        name: 'explorer',
        key: 'exp_run',
        basePos: [-3.25, 0.0, 3.15], // Calm left-front lawn pose (day still)
        pos: [-2.95, 0.0, 3.45],
        curPos: [-2.95, 0.0, 3.45],
        routeU: 0.04,
        walkPeriod: 21.3, // + 5.9s pauses = ~27.2s total left-half CCW meandering cycle
        pauseRem: 0,
        wavePeriod: 13.7,
        waveDur: 1.6,
        waveRem: 0,
        nextWaveT: 3.8, // Phase offset A
        lastWaveEndT: -10,
        lookHold: 0,
        waving: false,
        paused: false,
        sx: 1, sy: 1, roll: 0, flip: false, shim: 0, shadow: 1
      },
      combat: {
        name: 'combat',
        key: 'combat',
        basePos: evalCombatPosGltf(0),
        pos: evalCombatPosGltf(0),
        sx: 1, sy: 1, roll: 0, flip: false, shim: 0.45, shadow: 0
      }
    };

    // Four clickable turret flags mapped to their turret locations in castle-island.glb:
    //   FX_FlagGreen (left-front, -X +Z)  -> English (Word Bank)
    //   FX_FlagBrown (right-front, +X +Z) -> Chinese (汉语拼音)
    //   FX_FlagRed   (left-back, -X -Z)   -> Math (10以内分与合)
    //   FX_FlagArt   (right-back, +X -Z)  -> Works (Duang 的作品)
    // FX_FlagMain (large keep roof flag) is intentionally omitted and has no hit volume.
    var FLAG_ROUTES = {
      fx_flaggreen: { id: 'english', label: '英语 · Word Bank', href: '../../eng/lexicon.html' },
      fx_flagbrown: { id: 'chinese', label: '语文 · 汉语拼音', href: '../../cn/pinyin.html' },
      fx_flagred:   { id: 'math',    label: '数学 · 10以内分与合', href: '../../math/' },
      fx_flagart:   { id: 'works',   label: '作品 · Duang 的作品', href: 'works/' }
    };
    // Corner red turret roof AABBs in model space (hipped roof: eaves y=2.260, peak y=3.250),
    // unioned with each routed flag's mesh AABB so tapping the flag or its turret roof corner hits.
    var TURRET_ROOF_BOUNDS = {
      fx_flaggreen: { min: [-1.995, 2.260,  1.005], max: [-1.005, 3.250,  1.995] },
      fx_flagbrown: { min: [ 1.005, 2.260,  1.005], max: [ 1.995, 3.250,  1.995] },
      fx_flagred:   { min: [-1.995, 2.260, -1.995], max: [-1.005, 3.250, -1.005] },
      fx_flagart:   { min: [ 1.005, 2.260, -1.995], max: [ 1.995, 3.250, -1.005] }
    };
    var FLAG_HIT_PAD = 0.10;
    var flagTargets = [];

    var drawablesOpaque = [];
    var drawablesBlend = [];
    var creatureDrawables = [];
    // Pre-seeded with exact castle-island.glb bounds so sprites align identically before & after GLB load.
    var modelBounds = { minY: -4.76, maxY: 7.51, radius: 6.63, centerY: 1.378, spanY: 12.27 };
    var splashCenter = [1.95, 4.35];
    var modelLoaded = false;
    var modelStatus = 'loading';

    function classifyFx(name) {
      var nm = (name || '').toLowerCase();
      if (nm.indexOf('waterfall') >= 0 || nm.indexOf('water') >= 0) return 1;
      if (nm.indexOf('splash') >= 0) return 2;
      if (nm.indexOf('flag') >= 0) return 3;
      return 0;
    }

    function classifyMatKind(name) {
      var nm = (name || '').toLowerCase();
      if (nm.indexOf('stone') >= 0 || nm.indexOf('stair') >= 0) return 1;
      if (nm.indexOf('roof') >= 0) return 2;
      if (nm.indexOf('grass') >= 0) return 3;
      if (nm.indexOf('leaf') >= 0 || nm.indexOf('vine') >= 0) return 4;
      if (nm.indexOf('rock') >= 0) return 5;
      if (nm.indexOf('window') >= 0 || nm.indexOf('lantern') >= 0) return 6;
      return 0;
    }

    function createTextureOn(rc, img, wrapRepeat) {
      var g = rc.gl;
      var tex = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tex);
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
      var canMip = rc.isGL2 || (isPow2(img.width) && isPow2(img.height));
      if (canMip) {
        g.generateMipmap(g.TEXTURE_2D);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      } else {
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      }
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      var wrap = (wrapRepeat && canMip) ? g.REPEAT : g.CLAMP_TO_EDGE;
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap);
      if (rc.anisoExt && rc.maxAniso > 1) {
        g.texParameterf(g.TEXTURE_2D, rc.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, rc.maxAniso);
      }
      return tex;
    }

    function createTexture(img, wrapRepeat) {
      return createTextureOn(mainRC, img, wrapRepeat);
    }

    function loadModel(url) {
      var fetchOpts;
      try { fetchOpts = { priority: 'high' }; } catch (e) { fetchOpts = undefined; }
      return fetch(url, fetchOpts).then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.arrayBuffer();
      }).then(function (buf) {
        var parsed = parseGLB(buf);
        var gltf = parsed.json;
        var bin = parsed.bin;

        // Decode all embedded images
        var imgPromises = (gltf.images || []).map(function (_, idx) {
          return decodeImageFromBufferView(gltf, bin, idx);
        });
        return Promise.all(imgPromises).then(function (imgs) {
          var glTexs = (gltf.textures || []).map(function (tDef) {
            var im = imgs[tDef.source];
            var imgName = ((gltf.images[tDef.source] && gltf.images[tDef.source].name) || '').toLowerCase();
            var wantRepeat = imgName.indexOf('water') >= 0;
            return createTexture(im, wantRepeat);
          });

          var mats = (gltf.materials || []).map(function (mDef) {
            var pbr = mDef.pbrMetallicRoughness || {};
            var bc = pbr.baseColorFactor || [1, 1, 1, 1];
            var em = mDef.emissiveFactor || [0, 0, 0];
            var emStr = 1.0;
            if (mDef.extensions && mDef.extensions.KHR_materials_emissive_strength) {
              emStr = mDef.extensions.KHR_materials_emissive_strength.emissiveStrength;
            }
            if (em[0] === 0 && em[1] === 0 && em[2] === 0 && !mDef.emissiveTexture) {
              emStr = 0.0;
            }
            return {
              name: mDef.name || '',
              kind: classifyMatKind(mDef.name),
              baseColor: bc,
              metallic: pbr.metallicFactor != null ? pbr.metallicFactor : 0.0,
              roughness: pbr.roughnessFactor != null ? pbr.roughnessFactor : 0.8,
              baseTex: pbr.baseColorTexture ? glTexs[pbr.baseColorTexture.index] : null,
              normTex: mDef.normalTexture ? glTexs[mDef.normalTexture.index] : null,
              normScale: (mDef.normalTexture && mDef.normalTexture.scale != null) ? mDef.normalTexture.scale : 1.0,
              emTex: mDef.emissiveTexture ? glTexs[mDef.emissiveTexture.index] : null,
              emissive: em,
              emissiveStr: emStr,
              alphaMode: mDef.alphaMode || 'OPAQUE',
              alphaCutoff: mDef.alphaMode === 'MASK' ? (mDef.alphaCutoff != null ? mDef.alphaCutoff : 0.5) : 0.0,
              doubleSided: !!mDef.doubleSided
            };
          });

          function getPteroTexture(texIdx) {
            if (!pteroPipe || texIdx == null) return null;
            if (pteroPipe.texCache[texIdx]) return pteroPipe.texCache[texIdx];
            var tDef = gltf.textures && gltf.textures[texIdx];
            if (!tDef) return null;
            var im = imgs[tDef.source];
            if (!im) return null;
            var tex = createTextureOn(pteroPipe, im, false);
            pteroPipe.texCache[texIdx] = tex;
            return tex;
          }

          function getPteroMaterial(matIdx) {
            if (!pteroPipe) return null;
            var key = matIdx != null ? String(matIdx) : 'default';
            if (pteroPipe.matCache[key]) return pteroPipe.matCache[key];
            var mDef = matIdx != null ? gltf.materials[matIdx] : null;
            var baseMat = matIdx != null ? mats[matIdx] : {
              name: '', kind: 0, baseColor: [0.8, 0.8, 0.8, 1], metallic: 0, roughness: 0.8,
              normScale: 1, emissive: [0, 0, 0], emissiveStr: 0, alphaMode: 'OPAQUE', alphaCutoff: 0, doubleSided: false
            };
            var pbr = (mDef && mDef.pbrMetallicRoughness) || {};
            var pMat = {
              name: baseMat.name,
              kind: baseMat.kind,
              baseColor: baseMat.baseColor,
              metallic: baseMat.metallic,
              roughness: baseMat.roughness,
              baseTex: pbr.baseColorTexture ? getPteroTexture(pbr.baseColorTexture.index) : null,
              normTex: (mDef && mDef.normalTexture) ? getPteroTexture(mDef.normalTexture.index) : null,
              normScale: baseMat.normScale,
              emTex: (mDef && mDef.emissiveTexture) ? getPteroTexture(mDef.emissiveTexture.index) : null,
              emissive: baseMat.emissive,
              emissiveStr: baseMat.emissiveStr,
              alphaMode: baseMat.alphaMode,
              alphaCutoff: baseMat.alphaCutoff,
              doubleSided: baseMat.doubleSided
            };
            pteroPipe.matCache[key] = pMat;
            return pMat;
          }

          var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
          var spMinX = 1e9, spMaxX = -1e9, spMinZ = 1e9, spMaxZ = -1e9;

          function nodeLocalMatrix(nd) {
            if (nd.matrix) return new Float32Array(nd.matrix);
            var t = nd.translation || [0, 0, 0];
            var r = nd.rotation || [0, 0, 0, 1];
            var s = nd.scale || [1, 1, 1];
            return mat4FromTRS(t, r, s);
          }

          function parseCreatureInfo(nodeName, parentInfo) {
            var nm = (nodeName || '').toLowerCase();
            if (nm === 'fx_pterosaur') {
              return { kind: 'ptero', idx: 0, part: 'body' };
            }
            if (nm === 'fx_pterosaur_wingl') {
              return { kind: 'ptero', idx: 0, part: 'wingL' };
            }
            if (nm === 'fx_pterosaur_wingr') {
              return { kind: 'ptero', idx: 0, part: 'wingR' };
            }
            if (nm.indexOf('fx_pterosaur') === 0) {
              var pPart = nm.indexOf('wingl') >= 0 ? 'wingL' : (nm.indexOf('wingr') >= 0 ? 'wingR' : 'body');
              return { kind: 'ptero', idx: 0, part: pPart };
            }
            var bm = nm.match(/^fx_bird(?:_(\d+))?(?:_(wing[lr]))?$/);
            if (bm) {
              var bIdx = bm[1] ? Math.max(0, parseInt(bm[1], 10) - 1) : 0;
              var bPart = bm[2] === 'wingl' ? 'wingL' : (bm[2] === 'wingr' ? 'wingR' : 'body');
              return { kind: 'bird', idx: bIdx, part: bPart };
            }
            if (nm === 'fx_birds') {
              return { kind: 'flock', idx: 0, part: 'root' };
            }
            if (parentInfo && parentInfo.kind !== 'flock') {
              return { kind: parentInfo.kind, idx: parentInfo.idx, part: parentInfo.part };
            }
            return null;
          }

          function visitNode(nodeIdx, parentMat, parentCreature) {
            var nd = gltf.nodes[nodeIdx];
            var local = nodeLocalMatrix(nd);
            var world = mat4Mul(new Float32Array(16), parentMat, local);
            var cInfo = parseCreatureInfo(nd.name, parentCreature);
            var isSkyCreature = !!cInfo;

            if (nd.mesh != null) {
              var mesh = gltf.meshes[nd.mesh];
              var fxMode = classifyFx(nd.name || mesh.name);
              var cInfoFinal = cInfo || parseCreatureInfo(mesh.name, parentCreature);
              isSkyCreature = !!cInfoFinal;
              mesh.primitives.forEach(function (prim) {
                var posA = readAccessorFloat(gltf, bin, prim.attributes.POSITION);
                var normA = prim.attributes.NORMAL != null
                  ? readAccessorFloat(gltf, bin, prim.attributes.NORMAL)
                  : { data: new Float32Array(posA.count * 3) };
                var uvA = prim.attributes.TEXCOORD_0 != null
                  ? readAccessorFloat(gltf, bin, prim.attributes.TEXCOORD_0)
                  : { data: new Float32Array(posA.count * 2) };

                // Track castle+island bounding box (exclude flying sky creatures so camera framing never shifts)
                var fRoute = FLAG_ROUTES[(nd.name || mesh.name || '').toLowerCase()] || null;
                var fMinX = 1e9, fMaxX = -1e9, fMinY = 1e9, fMaxY = -1e9, fMinZ = 1e9, fMaxZ = -1e9;
                if (!isSkyCreature) {
                  for (var i = 0; i < posA.count; i++) {
                    var px = posA.data[i * 3], py = posA.data[i * 3 + 1], pz = posA.data[i * 3 + 2];
                    if (fxMode === 2) {
                      if (px < spMinX) spMinX = px; if (px > spMaxX) spMaxX = px;
                      if (pz < spMinZ) spMinZ = pz; if (pz > spMaxZ) spMaxZ = pz;
                    }
                    var wx = world[0] * px + world[4] * py + world[8] * pz + world[12];
                    var wy = world[1] * px + world[5] * py + world[9] * pz + world[13];
                    var wz = world[2] * px + world[6] * py + world[10] * pz + world[14];
                    if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
                    if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
                    if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
                    if (fRoute) {
                      if (wx < fMinX) fMinX = wx; if (wx > fMaxX) fMaxX = wx;
                      if (wy < fMinY) fMinY = wy; if (wy > fMaxY) fMaxY = wy;
                      if (wz < fMinZ) fMinZ = wz; if (wz > fMaxZ) fMaxZ = wz;
                    }
                  }
                  if (fRoute && fMaxX > fMinX) {
                    var flagKey = (nd.name || mesh.name || '').toLowerCase();
                    var roof = TURRET_ROOF_BOUNDS[flagKey];
                    var uMinX = roof ? Math.min(fMinX, roof.min[0]) : fMinX;
                    var uMinY = roof ? Math.min(fMinY, roof.min[1]) : fMinY;
                    var uMinZ = roof ? Math.min(fMinZ, roof.min[2]) : fMinZ;
                    var uMaxX = roof ? Math.max(fMaxX, roof.max[0]) : fMaxX;
                    var uMaxY = roof ? Math.max(fMaxY, roof.max[1]) : fMaxY;
                    var uMaxZ = roof ? Math.max(fMaxZ, roof.max[2]) : fMaxZ;
                    var pad = FLAG_HIT_PAD;
                    var hMin = [uMinX - pad, uMinY - pad, uMinZ - pad];
                    var hMax = [uMaxX + pad, uMaxY + pad, uMaxZ + pad];
                    flagTargets.push({
                      id: fRoute.id,
                      name: nd.name || mesh.name || '',
                      label: fRoute.label,
                      href: fRoute.href,
                      min: hMin,
                      max: hMax,
                      center: [(hMin[0] + hMax[0]) * 0.5, (hMin[1] + hMax[1]) * 0.5, (hMin[2] + hMax[2]) * 0.5],
                      flagCenter: [(fMinX + fMaxX) * 0.5, (fMinY + fMaxY) * 0.5, (fMinZ + fMaxZ) * 0.5]
                    });
                  }
                }

                var creatureMeta = null;
                if (cInfoFinal) {
                  creatureMeta = {
                    kind: cInfoFinal.kind,
                    idx: cInfoFinal.idx,
                    part: cInfoFinal.part,
                    hinge: nd.translation ? nd.translation.slice() : [0, 0, 0],
                    baseWorld: world
                  };
                }

                // Route FX_Pterosaur exclusively to the separate background WebGL layer (#castle-ptero)
                // so it is never drawn in the zoomed/yawed #castle-3d pass.
                var isPtero = !!(creatureMeta && creatureMeta.kind === 'ptero');
                if (isPtero) {
                  if (!pteroPipe) return;
                  var pgl = pteroPipe.gl;
                  var pPosBuf = pgl.createBuffer();
                  pgl.bindBuffer(pgl.ARRAY_BUFFER, pPosBuf);
                  pgl.bufferData(pgl.ARRAY_BUFFER, posA.data, pgl.STATIC_DRAW);

                  var pNormBuf = pgl.createBuffer();
                  pgl.bindBuffer(pgl.ARRAY_BUFFER, pNormBuf);
                  pgl.bufferData(pgl.ARRAY_BUFFER, normA.data, pgl.STATIC_DRAW);

                  var pUvBuf = pgl.createBuffer();
                  pgl.bindBuffer(pgl.ARRAY_BUFFER, pUvBuf);
                  pgl.bufferData(pgl.ARRAY_BUFFER, uvA.data, pgl.STATIC_DRAW);

                  var pIdxBuf = null, pIdxCount = posA.count, pIdxType = 0;
                  if (prim.indices != null) {
                    var pInd = readAccessorIndices(gltf, bin, prim.indices);
                    pIdxBuf = pgl.createBuffer();
                    pgl.bindBuffer(pgl.ELEMENT_ARRAY_BUFFER, pIdxBuf);
                    pgl.bufferData(pgl.ELEMENT_ARRAY_BUFFER, pInd.data, pgl.STATIC_DRAW);
                    pIdxCount = pInd.count;
                    pIdxType = pInd.glType;
                  }

                  var pMat = getPteroMaterial(prim.material);
                  var pItem = {
                    name: nd.name || mesh.name || '',
                    world: world,
                    posBuf: pPosBuf,
                    normBuf: pNormBuf,
                    uvBuf: pUvBuf,
                    idxBuf: pIdxBuf,
                    idxCount: pIdxCount,
                    idxType: pIdxType,
                    mat: pMat,
                    fxMode: fxMode || classifyFx(pMat.name),
                    creature: creatureMeta
                  };
                  pteroPipe.creatureDrawables.push(pItem);
                  if (pMat.alphaMode === 'BLEND') pteroPipe.drawablesBlend.push(pItem);
                  else pteroPipe.drawablesOpaque.push(pItem);
                  return;
                }

                var posBuf = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
                gl.bufferData(gl.ARRAY_BUFFER, posA.data, gl.STATIC_DRAW);

                var normBuf = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
                gl.bufferData(gl.ARRAY_BUFFER, normA.data, gl.STATIC_DRAW);

                var uvBuf = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
                gl.bufferData(gl.ARRAY_BUFFER, uvA.data, gl.STATIC_DRAW);

                var idxBuf = null, idxCount = posA.count, idxType = 0;
                if (prim.indices != null) {
                  var ind = readAccessorIndices(gltf, bin, prim.indices);
                  idxBuf = gl.createBuffer();
                  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
                  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ind.data, gl.STATIC_DRAW);
                  idxCount = ind.count;
                  idxType = ind.glType;
                }

                var mat = prim.material != null ? mats[prim.material] : {
                  baseColor: [0.8, 0.8, 0.8, 1], metallic: 0, roughness: 0.8,
                  baseTex: null, normTex: null, normScale: 1, emTex: null,
                  emissive: [0, 0, 0], emissiveStr: 0, alphaMode: 'OPAQUE', alphaCutoff: 0, doubleSided: false
                };
                var item = {
                  name: nd.name || mesh.name || '',
                  world: world,
                  posBuf: posBuf,
                  normBuf: normBuf,
                  uvBuf: uvBuf,
                  idxBuf: idxBuf,
                  idxCount: idxCount,
                  idxType: idxType,
                  mat: mat,
                  fxMode: fxMode || classifyFx(mat.name),
                  creature: creatureMeta
                };
                if (creatureMeta) creatureDrawables.push(item);
                if (mat.alphaMode === 'BLEND') drawablesBlend.push(item);
                else drawablesOpaque.push(item);
              });
            }
            if (nd.children) {
              nd.children.forEach(function (ci) { visitNode(ci, world, cInfo); });
            }
          }

          var scIdx = gltf.scene != null ? gltf.scene : 0;
          var rootNodes = (gltf.scenes && gltf.scenes[scIdx] && gltf.scenes[scIdx].nodes) || [];
          var ident = mat4Identity();
          rootNodes.forEach(function (ni) { visitNode(ni, ident, null); });

          if (spMaxX > spMinX && spMaxZ > spMinZ) {
            splashCenter = [(spMinX + spMaxX) * 0.5, (spMinZ + spMaxZ) * 0.5];
          }
          if (maxY > minY) {
            var spanX = maxX - minX, spanY = maxY - minY, spanZ = maxZ - minZ;
            modelBounds = {
              minY: minY,
              maxY: maxY,
              centerY: (minY + maxY) * 0.5,
              spanY: spanY,
              radius: Math.max(spanX, spanZ) * 0.5
            };
          }

          modelLoaded = true;
          modelStatus = 'ready';
          stage.classList.add('has-3d');
          stage.classList.remove('missing-3d');
          if (opts && opts.onReady) opts.onReady(modelBounds);
        });
      }).catch(function (err) {
        modelStatus = 'missing-glb';
        stage.classList.add('missing-3d');
        console.warn('[castle-3d] Could not load ' + url + ' yet:', err && err.message ? err.message : err);
        if (opts && opts.onMissing) opts.onMissing(err);
      });
    }

    /* ---------- 3D Interaction State (aligned with castle.js feel) ---------- */
    var state = {
      yaw: HERO_YAW,
      pitch: HERO_PITCH,
      vyaw: 0,
      zoom: 1.0,
      tZoom: 1.0,
      lastUser: -1e9,
      swing: 0,
      swingBase: null,
      variant: 'desktop'
    };

    var curLight = cloneLight(LIGHTS.day);
    var currentTimeOfDay = 'day';
    var lightTween = null;
    var animYaw = null;
    var pointers = new Map();
    var drag = null;
    var pinchDist = 0;
    var lastFrame = { vp: null, rootMat: null, w: 1, h: 1, eye: [0, 8, 30] };
    var hoveredFlag = null;
    var viewerPointer = { x: -1, y: -1, inside: false, tapX: -1, tapY: -1, tapT: -1e9 };

    function isUI(target) {
      return !!(target && target.closest && target.closest('a, button, .top, .icp, #menu, .bar'));
    }

    function pairDist() {
      var it = pointers.values();
      var p1 = it.next().value, p2 = it.next().value;
      return Math.hypot(p2.x - p1.x, p2.y - p1.y);
    }

    function rayBoxHit(ro, rd, bMin, bMax) {
      var tMin = -1e9, tMax = 1e9;
      for (var k = 0; k < 3; k++) {
        var o = ro[k], d = rd[k];
        if (Math.abs(d) < 1e-7) {
          if (o < bMin[k] || o > bMax[k]) return null;
        } else {
          var invD = 1.0 / d;
          var t1 = (bMin[k] - o) * invD;
          var t2 = (bMax[k] - o) * invD;
          if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) return null;
        }
      }
      return tMax >= 0 ? (tMin >= 0 ? tMin : tMax) : null;
    }

    function unprojectPoint(invVP, nx, ny, nz) {
      var x = invVP[0] * nx + invVP[4] * ny + invVP[8] * nz + invVP[12];
      var y = invVP[1] * nx + invVP[5] * ny + invVP[9] * nz + invVP[13];
      var z = invVP[2] * nx + invVP[6] * ny + invVP[10] * nz + invVP[14];
      var w = invVP[3] * nx + invVP[7] * ny + invVP[11] * nz + invVP[15];
      if (Math.abs(w) < 1e-7) return [0, 0, 0];
      return [x / w, y / w, z / w];
    }

    function pickFlagAt(clientX, clientY, isTouch) {
      if (!flagTargets.length || !lastFrame.vp || !lastFrame.rootMat) return null;
      var rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      var sx = clientX - rect.left;
      var sy = clientY - rect.top;
      var nx = (sx / rect.width) * 2 - 1;
      var ny = 1 - (sy / rect.height) * 2;

      var invVP = mat4Invert(lastFrame.vp);
      var invRoot = mat4Invert(lastFrame.rootMat);
      var best = null, bestT = 1e9;
      if (invVP && invRoot) {
        var wNear = unprojectPoint(invVP, nx, ny, -1);
        var wFar = unprojectPoint(invVP, nx, ny, 1);
        var lNear = transformPointMat4(invRoot, wNear);
        var lFar = transformPointMat4(invRoot, wFar);
        var rd = norm3([lFar[0] - lNear[0], lFar[1] - lNear[1], lFar[2] - lNear[2]]);
        for (var i = 0; i < flagTargets.length; i++) {
          var ft = flagTargets[i];
          var hitT = rayBoxHit(lNear, rd, ft.min, ft.max);
          if (hitT != null && hitT < bestT) {
            bestT = hitT;
            best = ft;
          }
        }
      }
      if (best) return best;

      // Fallback screen-space tolerance for narrow viewing angles / touch taps:
      // project each enlarged hit volume (8 AABB corners + centers) into a 2D screen rect
      // and test pointer distance against that rect with modest pixel slop (closest / front-most wins).
      var slopPx = isTouch ? 18 : 10;
      var bestD = 1e9;
      var bestDepth = 1e9;
      for (var j = 0; j < flagTargets.length; j++) {
        var f2 = flagTargets[j];
        var bMin = f2.min, bMax = f2.max;
        var minSx = 1e9, minSy = 1e9, maxSx = -1e9, maxSy = -1e9;
        var validPts = 0;
        var minW = 1e9;
        for (var cx = 0; cx < 2; cx++) {
          for (var cy = 0; cy < 2; cy++) {
            for (var cz = 0; cz < 2; cz++) {
              var wp = transformPointMat4(lastFrame.rootMat, [
                cx ? bMax[0] : bMin[0],
                cy ? bMax[1] : bMin[1],
                cz ? bMax[2] : bMin[2]
              ]);
              var ndc = projectToNdc(lastFrame.vp, wp);
              if (!ndc || ndc[2] < -1 || ndc[2] > 1) continue;
              var px = (ndc[0] * 0.5 + 0.5) * rect.width;
              var py = (0.5 - ndc[1] * 0.5) * rect.height;
              if (px < minSx) minSx = px;
              if (px > maxSx) maxSx = px;
              if (py < minSy) minSy = py;
              if (py > maxSy) maxSy = py;
              if (ndc[3] < minW) minW = ndc[3];
              validPts++;
            }
          }
        }
        var centerW = minW;
        var cWp = transformPointMat4(lastFrame.rootMat, f2.center);
        var cNdc = projectToNdc(lastFrame.vp, cWp);
        if (cNdc && cNdc[2] >= -1 && cNdc[2] <= 1) {
          var cpx = (cNdc[0] * 0.5 + 0.5) * rect.width;
          var cpy = (0.5 - cNdc[1] * 0.5) * rect.height;
          if (cpx < minSx) minSx = cpx;
          if (cpx > maxSx) maxSx = cpx;
          if (cpy < minSy) minSy = cpy;
          if (cpy > maxSy) maxSy = cpy;
          centerW = cNdc[3];
          validPts++;
        }
        if (f2.flagCenter) {
          var fWp = transformPointMat4(lastFrame.rootMat, f2.flagCenter);
          var fNdc = projectToNdc(lastFrame.vp, fWp);
          if (fNdc && fNdc[2] >= -1 && fNdc[2] <= 1) {
            var fpx = (fNdc[0] * 0.5 + 0.5) * rect.width;
            var fpy = (0.5 - fNdc[1] * 0.5) * rect.height;
            if (fpx < minSx) minSx = fpx;
            if (fpx > maxSx) maxSx = fpx;
            if (fpy < minSy) minSy = fpy;
            if (fpy > maxSy) maxSy = fpy;
            validPts++;
          }
        }
        if (!validPts) continue;
        var dx = sx < minSx ? (minSx - sx) : (sx > maxSx ? (sx - maxSx) : 0);
        var dy = sy < minSy ? (minSy - sy) : (sy > maxSy ? (sy - maxSy) : 0);
        var dPx = Math.hypot(dx, dy);
        if (dPx > slopPx) continue;
        if (!best || (Math.abs(dPx - bestD) <= 6 ? centerW < bestDepth : dPx < bestD)) {
          bestD = dPx;
          bestDepth = centerW;
          best = f2;
        }
      }
      return best;
    }

    function navigateFlag(flag) {
      if (!flag || !flag.href) return;
      var resolved = new URL(flag.href, location.href).href;
      if (window.parent !== window) {
        try { window.top.location.href = resolved; return; } catch (err) {}
      }
      location.href = resolved;
    }

    function updateFlagHover(clientX, clientY) {
      if (drag && drag.moved > 5) {
        if (hoveredFlag) {
          hoveredFlag = null;
          stage.classList.remove('over-flag');
          stage.removeAttribute('title');
        }
        return;
      }
      var hit = pickFlagAt(clientX, clientY, false);
      if (hit !== hoveredFlag) {
        hoveredFlag = hit;
        stage.classList.toggle('over-flag', !!hit);
        if (hit) stage.setAttribute('title', hit.label);
        else stage.removeAttribute('title');
      }
    }

    stage.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      if (isUI(e.target)) return;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      state.vyaw = 0;
      animYaw = null;
      state.lastUser = performance.now();
      if (pointers.size === 1) {
        drag = {
          id: e.pointerId,
          x: e.clientX, y: e.clientY,
          lx: e.clientX, t: performance.now(),
          yaw: state.yaw, pitch: state.pitch,
          moved: 0,
          pointerType: e.pointerType || 'mouse'
        };
      } else if (pointers.size === 2) {
        drag = null;
        pinchDist = Math.max(12, pairDist());
      }
    });

    stage.addEventListener('pointermove', function (e) {
      var rect = stage.getBoundingClientRect();
      viewerPointer.x = e.clientX - rect.left;
      viewerPointer.y = e.clientY - rect.top;
      viewerPointer.inside = true;
      if (!pointers.has(e.pointerId)) {
        if (!isUI(e.target)) updateFlagHover(e.clientX, e.clientY);
        else if (hoveredFlag) {
          hoveredFlag = null;
          stage.classList.remove('over-flag');
          stage.removeAttribute('title');
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var now = performance.now();
      if (pointers.size === 1 && drag && e.pointerId === drag.id) {
        var dx = e.clientX - drag.x;
        var dy = e.clientY - drag.y;
        drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
        if (drag.moved > 5) {
          stage.classList.add('dragging');
          if (hoveredFlag) {
            hoveredFlag = null;
            stage.classList.remove('over-flag');
            stage.removeAttribute('title');
          }
        }
        var dt = Math.max(4, now - drag.t);
        state.vyaw = ((e.clientX - drag.lx) * 0.0085) / dt * 16;
        drag.lx = e.clientX;
        drag.t = now;
        state.yaw = drag.yaw + dx * 0.0085;
        state.pitch = clamp(drag.pitch + dy * 0.0038, MIN_PITCH, MAX_PITCH);
        state.lastUser = now;
      } else if (pointers.size >= 2) {
        var d = pairDist();
        if (pinchDist > 0) {
          state.tZoom = clamp(state.tZoom * (d / pinchDist), MIN_ZOOM, MAX_ZOOM);
        }
        pinchDist = Math.max(12, d);
        state.lastUser = now;
      }
    });

    stage.addEventListener('pointerleave', function () {
      viewerPointer.inside = false;
      if (hoveredFlag) {
        hoveredFlag = null;
        stage.classList.remove('over-flag');
        stage.removeAttribute('title');
      }
    });

    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (drag && e.pointerId === drag.id) {
        var finished = drag;
        stage._moved = drag.moved;
        drag = null;
        stage.classList.remove('dragging');
        state.lastUser = performance.now();
        if (e.type === 'pointerup' && finished.moved < 8 && !isUI(e.target)) {
          var rect = stage.getBoundingClientRect();
          viewerPointer.tapX = e.clientX - rect.left;
          viewerPointer.tapY = e.clientY - rect.top;
          viewerPointer.tapT = performance.now();
          var hitFlag = pickFlagAt(e.clientX, e.clientY, finished.pointerType !== 'mouse');
          if (hitFlag) {
            navigateFlag(hitFlag);
          }
        }
      }
      if (pointers.size < 2) pinchDist = 0;
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
    stage.addEventListener('lostpointercapture', endPointer);

    // Subtle zoom via mouse wheel / trackpad pinch on the 3D castle camera (background stays fixed)
    stage.addEventListener('wheel', function (e) {
      if (isUI(e.target)) return;
      e.preventDefault();
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 24;
      else if (e.deltaMode === 2) dy *= 240;
      var sens = e.ctrlKey ? 0.0042 : 0.0010;
      state.tZoom = clamp(state.tZoom * Math.exp(-dy * sens), MIN_ZOOM, MAX_ZOOM);
      state.lastUser = performance.now();
    }, { passive: false });

    function resetView() {
      state.vyaw = 0;
      state.tZoom = 1.0;
      state.pitch = HERO_PITCH;
      var turns = Math.round((state.yaw - HERO_YAW) / (Math.PI * 2));
      animYaw = { from: state.yaw, to: turns * Math.PI * 2 + HERO_YAW, t: performance.now(), dur: 900 };
      state.lastUser = performance.now() + 1800;
    }

    function turnBack() {
      state.vyaw = 0;
      var showingBack = Math.cos(state.yaw) < 0;
      var tgt;
      if (showingBack) {
        tgt = Math.round((state.yaw - HERO_YAW) / (Math.PI * 2)) * Math.PI * 2 + HERO_YAW;
      } else {
        tgt = state.yaw + Math.PI;
      }
      animYaw = { from: state.yaw, to: tgt, t: performance.now(), dur: 1350 };
      state.lastUser = performance.now() + 2600;
    }

    stage.addEventListener('dblclick', function (e) {
      if (isUI(e.target)) return;
      resetView();
    });

    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { state.yaw -= 0.28; state.vyaw = 0; animYaw = null; state.lastUser = performance.now(); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { state.yaw += 0.28; state.vyaw = 0; animYaw = null; state.lastUser = performance.now(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { state.pitch = clamp(state.pitch + 0.06, MIN_PITCH, MAX_PITCH); state.lastUser = performance.now(); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { state.pitch = clamp(state.pitch - 0.06, MIN_PITCH, MAX_PITCH); state.lastUser = performance.now(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { state.tZoom = clamp(state.tZoom + 0.08, MIN_ZOOM, MAX_ZOOM); e.preventDefault(); }
      else if (e.key === '-') { state.tZoom = clamp(state.tZoom - 0.08, MIN_ZOOM, MAX_ZOOM); e.preventDefault(); }
      else if (e.key === '0') { resetView(); e.preventDefault(); }
    });

    var turnBtn = document.getElementById('turn');
    if (turnBtn) {
      turnBtn.addEventListener('click', turnBack);
    }

    function setTime(t, immediate, durMs) {
      currentTimeOfDay = LIGHTS[t] ? t : 'day';
      var target = LIGHTS[currentTimeOfDay];
      if (immediate) {
        curLight = cloneLight(target);
        lightTween = null;
      } else {
        lightTween = { from: cloneLight(curLight), to: target, t0: performance.now(), dur: durMs || 1200 };
      }
    }

    function setVariant(vKey) {
      state.variant = vKey || 'desktop';
    }

    /* ---------- Camera Framing (matches castle silhouette in desktop / iPad / phone empty plates) ---------- */
    var lastW = 0, lastH = 0;
    function resizeCanvas() {
      var w = stage.clientWidth || innerWidth;
      var h = stage.clientHeight || innerHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var pw = Math.max(1, Math.round(w * dpr));
      var ph = Math.max(1, Math.round(h * dpr));
      if (pw !== lastW || ph !== lastH) {
        lastW = pw; lastH = ph;
        canvas.width = pw; canvas.height = ph;
        gl.viewport(0, 0, pw, ph);
      }
      if (pteroPipe && (pw !== pteroPipe.lastW || ph !== pteroPipe.lastH)) {
        pteroPipe.lastW = pw; pteroPipe.lastH = ph;
        pteroPipe.canvas.width = pw; pteroPipe.canvas.height = ph;
        pteroPipe.gl.viewport(0, 0, pw, ph);
      }
      return { w: w, h: h, aspect: w / Math.max(1, h) };
    }

    function computeCameraParams(aspect) {
      var fov = 34 * Math.PI / 180;
      var spanY = modelBounds.spanY || 12.27;
      var radius = modelBounds.radius || 6.63;
      var halfFov = fov * 0.5;
      var vKey = aspect >= 1.15 ? 'desktop' : (aspect >= 0.66 ? 'ipad' : 'phone');

      // Target screen coverage matching reference renders (pulled back gently for the wider floating island):
      // Higher cy moves model DOWN on screen; lower cy moves model UP on screen.
      // Desktop: full castle + wider island + waterfall & splash framed cleanly below top nav bar
      // iPad: wide side margins so rotated island never clips, floating above foreground hill
      // Phone: generous side padding so full island width stays inside portrait viewport
      var distByH, distByW, targetYOffset;
      if (aspect >= 1.15) {
        distByH = (spanY * 0.5) / (Math.tan(halfFov) * 0.59);
        distByW = (radius * 1.16) / (Math.tan(halfFov) * aspect * 0.47);
        targetYOffset = 0.42;
      } else if (aspect >= 0.66) {
        distByH = (spanY * 0.5) / (Math.tan(halfFov) * 0.54);
        distByW = (radius * 1.14) / (Math.tan(halfFov) * aspect * 0.71);
        targetYOffset = -0.55;
      } else {
        distByH = (spanY * 0.5) / (Math.tan(halfFov) * 0.50);
        distByW = (radius * 1.14) / (Math.tan(halfFov) * aspect * 0.77);
        targetYOffset = -1.00;
      }

      return {
        fov: fov,
        halfFov: halfFov,
        dist0: Math.max(distByH, distByW),
        cy: modelBounds.centerY + targetYOffset,
        aspect: aspect,
        vKey: vKey
      };
    }

    // Live interactive camera for #castle-3d (responds to state.zoom and state.pitch)
    function computeCamera(aspect) {
      var p = computeCameraParams(aspect);
      var dist = p.dist0 / state.zoom;
      var eye = [
        0,
        p.cy + Math.sin(state.pitch) * dist,
        Math.cos(state.pitch) * dist
      ];
      var target = [0, p.cy, 0];
      var proj = mat4Perspective(p.fov, aspect, 0.25, 220.0);
      var view = mat4LookAt(eye, target, [0, 1, 0]);
      var vp = mat4Mul(new Float32Array(16), proj, view);
      return { eye: eye, vp: vp };
    }

    // Fixed background camera for #castle-ptero (locked to default zoom=1.0, HERO_PITCH, no user yaw)
    function computeBgCamera(aspect) {
      var p = computeCameraParams(aspect);
      var dist = p.dist0;
      var eye = [
        0,
        p.cy + Math.sin(HERO_PITCH) * dist,
        Math.cos(HERO_PITCH) * dist
      ];
      var target = [0, p.cy, 0];
      var proj = mat4Perspective(p.fov, aspect, 0.25, 360.0);
      var view = mat4LookAt(eye, target, [0, 1, 0]);
      var vp = mat4Mul(new Float32Array(16), proj, view);
      return { eye: eye, vp: vp, dist: dist, cy: p.cy, halfFov: p.halfFov, aspect: aspect, vKey: p.vKey };
    }

    var cachedWaterfallPath = { w: 0, h: 0, vKey: '', data: null };
    function computeWaterfallPath(w, h, bgCam) {
      var vKey = bgCam.vKey;
      if (cachedWaterfallPath.w === w && cachedWaterfallPath.h === h && cachedWaterfallPath.vKey === vKey && cachedWaterfallPath.data) {
        return cachedWaterfallPath.data;
      }
      var cfg = PTERO_WATERFALL_PATHS[vKey] || PTERO_WATERFALL_PATHS.desktop;
      var tanH = Math.tan(bgCam.halfFov);
      var cosP = Math.cos(HERO_PITCH), sinP = Math.sin(HERO_PITCH);
      var eye = bgCam.eye;
      var dist = bgCam.dist;
      var aspect = bgCam.aspect;

      // Project plate pixel into viewport screen coords using time-of-day.js layout math,
      // then unproject along the fixed default background camera ray at depth dist * dFrac (dFrac > 1).
      var sc = cfg.stretch ? 1 : Math.max(w / cfg.iw, h / cfg.ih);
      var bw = cfg.stretch ? w : Math.ceil(cfg.iw * sc);
      var bh = cfg.stretch ? h : Math.ceil(cfg.ih * sc);
      var bx = cfg.stretch ? 0 : Math.round((w - bw) * cfg.fx);
      var by = cfg.stretch ? 0 : Math.round((h - bh) * cfg.fy);

      function unprojectPlate(spec) {
        var px = spec[0], py = spec[1], dFrac = spec[2];
        var sx = cfg.stretch ? px * (w / cfg.iw) : (bx + px * sc);
        var sy = cfg.stretch ? py * (h / cfg.ih) : (by + py * sc);
        var nx = (sx / Math.max(1, w)) * 2.0 - 1.0;
        var ny = 1.0 - (sy / Math.max(1, h)) * 2.0;
        var rx = nx * tanH * aspect;
        var ry = ny * tanH;
        var rz = -1.0;
        var dx = rx;
        var dy = ry * cosP + rz * sinP;
        var dz = -ry * sinP + rz * cosP;
        var dl = Math.hypot(dx, dy, dz) || 1;
        var d = dist * dFrac;
        return [eye[0] + (dx / dl) * d, eye[1] + (dy / dl) * d, eye[2] + (dz / dl) * d];
      }

      var stone = unprojectPlate(cfg.perch);
      var perch = [stone[0], stone[1] + PTERO_PERCH_FOOT_Y * PTERO_SCALE, stone[2]];
      var look = norm3(cfg.look);
      var worldWps = cfg.waypoints.map(unprojectPlate);
      var pPre = [perch[0] - look[0] * 5.5, perch[1] - 0.5, perch[2] - look[2] * 5.5];
      var pPost = [perch[0] + look[0] * 5.5, perch[1] - 1.0, perch[2] + look[2] * 5.5];
      var pts = [pPre, perch].concat(worldWps, [perch, pPost]);

      var data = { vKey: vKey, stone: stone, perch: perch, look: look, pts: pts };
      cachedWaterfallPath.w = w;
      cachedWaterfallPath.h = h;
      cachedWaterfallPath.vKey = vKey;
      cachedWaterfallPath.data = data;
      return data;
    }

    function drawMeshList(rc, list, rootMat, vp, eye, timeSec, L, skipRootMat) {
      var g = rc.gl, u = rc.uni, a = rc.att, wTex = rc.whiteTex;
      var sunDir = norm3(L.sunDir);
      var rimDir = norm3(L.rimDir);
      g.uniformMatrix4fv(u.uVP, false, vp);
      g.uniform3fv(u.uEye, eye);
      g.uniform1f(u.uTime, timeSec);
      g.uniform2fv(u.uSplashCenter, splashCenter);
      g.uniform3fv(u.uSunDir, sunDir);
      g.uniform3fv(u.uSunCol, L.sunCol);
      g.uniform1f(u.uSunInt, L.sunInt);
      g.uniform3fv(u.uSkyCol, L.skyCol);
      g.uniform3fv(u.uGndCol, L.gndCol);
      g.uniform1f(u.uAmbInt, L.ambInt);
      g.uniform3fv(u.uShdCol, L.shdCol);
      g.uniform3fv(u.uRimDir, rimDir);
      g.uniform3fv(u.uRimCol, L.rimCol);
      g.uniform1f(u.uRimInt, L.rimInt);
      g.uniform1f(u.uEmScale, L.emScale);
      g.uniform1f(u.uLanternInt, L.lanternInt);
      g.uniform3fv(u.uLanternCol, L.lanternCol);
      g.uniform3fv(u.uFogCol, L.fogCol);
      g.uniform1f(u.uFogAmt, L.fogAmt);
      g.uniform1f(u.uHazeAmt, L.hazeAmt);
      g.uniform1f(u.uUnderAmt, L.underAmt);
      g.uniform3fv(u.uLiftCol, L.liftCol);
      g.uniform1f(u.uExp, L.exp);
      g.uniform1f(u.uWrap, L.wrap);
      g.uniform1f(u.uAoStr, L.aoStr);
      g.uniform1f(u.uNormBoost, L.normBoost);
      g.uniform1f(u.uAlbedoCont, L.albedoCont);
      g.uniform3fv(u.uWarmth, L.warmth);
      g.uniform1f(u.uSat, L.sat);
      g.uniform1f(u.uCont, L.cont);

      var mTmp = new Float32Array(16);
      for (var i = 0; i < list.length; i++) {
        var d = list[i], m = d.mat;
        if (skipRootMat) {
          g.uniformMatrix4fv(u.uModel, false, d.world);
        } else {
          mat4Mul(mTmp, rootMat, d.world);
          g.uniformMatrix4fv(u.uModel, false, mTmp);
        }
        g.uniform1i(u.uFxMode, d.fxMode);
        g.uniform1i(u.uMatKind, m.kind || 0);
        g.uniform1i(u.uIsCreature, d.creature ? 1 : 0);
        g.uniform4fv(u.uBaseColor, m.baseColor);
        g.uniform1f(u.uMetallic, m.metallic);
        g.uniform1f(u.uRoughness, m.roughness);
        g.uniform3fv(u.uEmissive, m.emissive);
        g.uniform1f(u.uEmissiveStr, m.emissiveStr);
        g.uniform1f(u.uNormalScale, m.normScale);
        g.uniform1f(u.uAlphaCutoff, m.alphaCutoff);

        if (m.doubleSided) g.disable(g.CULL_FACE);
        else { g.enable(g.CULL_FACE); g.cullFace(g.BACK); }

        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, m.baseTex || wTex);
        g.uniform1i(u.uBaseTex, 0);
        g.uniform1i(u.uHasBaseTex, m.baseTex ? 1 : 0);

        g.activeTexture(g.TEXTURE1);
        g.bindTexture(g.TEXTURE_2D, m.normTex || wTex);
        g.uniform1i(u.uNormTex, 1);
        g.uniform1i(u.uHasNormTex, m.normTex ? 1 : 0);

        g.activeTexture(g.TEXTURE2);
        g.bindTexture(g.TEXTURE_2D, m.emTex || wTex);
        g.uniform1i(u.uEmTex, 2);
        g.uniform1i(u.uHasEmTex, m.emTex ? 1 : 0);

        g.bindBuffer(g.ARRAY_BUFFER, d.posBuf);
        g.enableVertexAttribArray(a.pos);
        g.vertexAttribPointer(a.pos, 3, g.FLOAT, false, 0, 0);

        g.bindBuffer(g.ARRAY_BUFFER, d.normBuf);
        g.enableVertexAttribArray(a.norm);
        g.vertexAttribPointer(a.norm, 3, g.FLOAT, false, 0, 0);

        g.bindBuffer(g.ARRAY_BUFFER, d.uvBuf);
        g.enableVertexAttribArray(a.uv);
        g.vertexAttribPointer(a.uv, 2, g.FLOAT, false, 0, 0);

        if (d.idxBuf) {
          g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, d.idxBuf);
          g.drawElements(g.TRIANGLES, d.idxCount, d.idxType, 0);
        } else {
          g.drawArrays(g.TRIANGLES, 0, d.idxCount);
        }
      }
    }

    function drawList(list, rootMat, vp, eye, timeSec, L) {
      drawMeshList(mainRC, list, rootMat, vp, eye, timeSec, L, false);
    }

    var lastPteroState = null;
    function updatePtero(tSec, reduced, pathData) {
      lastPteroState = null;
      if (!pteroPipe || !pteroPipe.creatureDrawables.length) return;
      var ps = evalPteroState(tSec, reduced, pathData);
      lastPteroState = ps;
      var baseMat = mat4FlightBasis(ps.pos, ps.dir, ps.bank);
      var pteroBodyMat = mat4Mul(new Float32Array(16), baseMat, mat4Scale(PTERO_SCALE, PTERO_SCALE, PTERO_SCALE));
      var pteroFlap = ps.flap;

      for (var i = 0; i < pteroPipe.creatureDrawables.length; i++) {
        var d = pteroPipe.creatureDrawables[i];
        var c = d.creature;
        if (c.part === 'wingL' || c.part === 'wingR') {
          var angP = (c.part === 'wingR') ? pteroFlap : -pteroFlap;
          var wMatP = mat4TranslateRotateZ(c.hinge[0], c.hinge[1], c.hinge[2], angP);
          d.world = mat4Mul(new Float32Array(16), pteroBodyMat, wMatP);
        } else {
          d.world = pteroBodyMat;
        }
      }
    }

    function renderPteroLayer(bgCam, timeSec, L) {
      if (!pteroPipe) return;
      var pgl = pteroPipe.gl;
      if (!pteroPipe.drawablesOpaque.length && !pteroPipe.drawablesBlend.length) return;

      pgl.useProgram(pteroPipe.prog);
      pgl.enable(pgl.DEPTH_TEST);
      pgl.depthFunc(pgl.LEQUAL);

      if (pteroPipe.drawablesOpaque.length) {
        pgl.disable(pgl.BLEND);
        pgl.depthMask(true);
        drawMeshList(pteroPipe, pteroPipe.drawablesOpaque, null, bgCam.vp, bgCam.eye, timeSec, L, true);
      }
      if (pteroPipe.drawablesBlend.length) {
        pgl.enable(pgl.BLEND);
        pgl.blendFunc(pgl.ONE, pgl.ONE_MINUS_SRC_ALPHA);
        pgl.depthMask(false);
        drawMeshList(pteroPipe, pteroPipe.drawablesBlend, null, bgCam.vp, bgCam.eye, timeSec, L, true);
        pgl.depthMask(true);
        pgl.disable(pgl.BLEND);
      }
    }

    function updateCreatures(tSec) {
      if (!creatureDrawables.length) return;
      var dtE = 0.02;
      var birdBodyMats = {};
      var birdFlaps = {};

      for (var i = 0; i < creatureDrawables.length; i++) {
        var d = creatureDrawables[i];
        var c = d.creature;
        if (c.kind === 'bird') {
          var bi = c.idx;
          if (!birdBodyMats[bi]) {
            var b0 = evalBirdPosGltf(bi, tSec);
            var b1 = evalBirdPosGltf(bi, tSec + dtE);
            var bVel = [(b1[0] - b0[0]) / dtE, (b1[1] - b0[1]) / dtE, (b1[2] - b0[2]) / dtE];
            var sp = BIRD_SPECS[bi % BIRD_SPECS.length];
            // Negative bank dips right wing down (banking into CW right turn)
            var bBank = -(0.18 + 0.05 * Math.cos(Math.PI * 2 * (tSec / 9.5) + sp.ph));
            birdBodyMats[bi] = mat4FlightBasis(b0, bVel, bBank);
            birdFlaps[bi] = evalBirdFlap(bi, tSec);
          }
          if (c.part === 'wingL' || c.part === 'wingR') {
            var angB = (c.part === 'wingR') ? birdFlaps[bi] : -birdFlaps[bi];
            var wMatB = mat4TranslateRotateZ(c.hinge[0], c.hinge[1], c.hinge[2], angB);
            d.world = mat4Mul(new Float32Array(16), birdBodyMats[bi], wMatB);
          } else {
            d.world = birdBodyMats[bi];
          }
        } else if (c.kind === 'flock') {
          // Fallback orbit if a combined FX_Birds mesh is ever loaded
          var flockYaw = -Math.PI * 2 * (tSec / 9.5);
          var flockBob = Math.sin(Math.PI * 2 * (tSec / 4.75)) * 0.28;
          d.world = mat4Mul(new Float32Array(16), mat4RotateYTranslate(flockYaw, flockBob), c.baseWorld);
        }
      }
    }

    // Independent ground routes for Explorer (探险) and Mecha (机甲) on the island meadow.
    // Explorer: CCW meandering loop favoring the LEFT half (left-front fence lawn, inner left
    // castle path, rear garden overlook, left-rear garden, wide outer left meadow).
    // Mecha: right-half mild figure-8 / double-lobe lookout patrol (front-right lawn CCW <->
    // right-side waist <-> rear-right garden CW). Never shares the front-left lantern with Explorer.
    var EXPLORER_ROUTE_PTS = [
      [-3.25,  3.15], // 0: left-front fence lawn (pause spot)
      [-2.45,  3.75], // 1: south-west garden (west of front-left lantern at -1.40, 3.25)
      [-2.65,  2.55], // 2: inner left-front corner (clear of keep & lantern)
      [-2.78,  0.75], // 3: inner left castle path
      [-2.76, -1.10], // 4: inner left-side meadow (pause spot)
      [-2.45, -2.72], // 5: inner rear-left corner
      [-0.75, -2.95], // 6: inner center-rear garden
      [-0.10, -3.65], // 7: center-rear overlook (outer return)
      [-1.95, -3.68], // 8: left-rear garden (pause spot)
      [-3.18, -2.75], // 9: outer left-rear meadow (inside rear-left tree at -3.75, -3.50)
      [-3.95, -0.95], // 10: wide outer left meadow
      [-3.95,  1.15]  // 11: outer left-front meadow
    ];
    var EXPLORER_PAUSES = [
      { u: 0.0 / 12.0, dur: 1.9 }, // left-front fence lawn
      { u: 4.0 / 12.0, dur: 1.8 }, // left-side meadow
      { u: 8.0 / 12.0, dur: 2.2 }  // left-rear garden
    ];

    var MECHA_ROUTE_PTS = [
      [ 2.35,  3.48], // 0: right-front lawn (pause spot)
      [ 1.55,  3.02], // 1: inner right-front clearing (well right of front stairs)
      [ 2.68,  2.60], // 2: outside front-right turret corner
      [ 2.84,  1.25], // 3: inner right approach to waist
      [ 3.35,  0.00], // 4: right-side waist crossing (front-inner -> rear-outer)
      [ 3.85, -1.45], // 5: outer right-rear meadow
      [ 2.72, -3.35], // 6: right-rear garden (pause spot, inside rear-right tree at +3.75, -3.50)
      [ 1.25, -3.40], // 7: rear-right turnaround
      [ 1.85, -2.85], // 8: inner rear-right return
      [ 2.82, -2.25], // 9: cleanly outside rear-right turret corner
      [ 3.15, -0.65], // 10: approach to right-side lookout
      [ 3.55,  0.65], // 11: right-side meadow lookout (pause spot)
      [ 3.72,  2.05], // 12: outer right-front meadow
      [ 3.18,  2.85]  // 13: inside front-right tree (+3.75, +3.50)
    ];
    var MECHA_PAUSES = [
      { u:  0.0 / 14.0, dur: 2.5 }, // right-front lawn
      { u:  6.0 / 14.0, dur: 2.1 }, // right-rear garden
      { u: 11.0 / 14.0, dur: 2.4 }  // right-side meadow lookout
    ];

    // Separated personal rest poses for ?still / prefers-reduced-motion / paused (day, sunset, night).
    // Never gathered at the front lantern and never both waving together.
    var STILL_POSES = {
      day: {
        explorer: { pos: [-3.25, 0.0,  3.15], key: 'exp_wave', flip: false },
        mecha:    { pos: [ 2.35, 0.0,  3.48], key: 'mec_front', flip: false }
      },
      sunset: {
        explorer: { pos: [-3.95, 0.0,  0.10], key: 'exp_run',  flip: false },
        mecha:    { pos: [ 3.72, 0.0, -1.65], key: 'mec_wave', flip: false }
      },
      night: {
        explorer: { pos: [-3.82, 0.0, -1.80], key: 'exp_run',  flip: false },
        mecha:    { pos: [ 2.55, 0.0,  3.35], key: 'mec_front', flip: false }
      }
    };

    var WAVE_MIN_GAP = 0.90; // Minimum gap (s) between Explorer and Mecha autonomous waves
    var SOFT_SEP_DIST = 1.70; // Soft separation threshold (m) when passing

    function applyFrontStairAvoidance(x, z) {
      // Reuse front stone stair avoidance (stairs at x in [-0.9, 0.9], z > 1.8)
      if (z > 1.8 && Math.abs(x) < 1.25) {
        var stairLift = 1.0 - Math.abs(x) / 1.25;
        z = Math.max(z, 2.75 + stairLift * 0.45);
      }
      return [x, 0.0, z];
    }

    function evalClosedSplineRoute(pts, u) {
      var n = pts.length;
      var uu = ((u % 1.0) + 1.0) % 1.0;
      var s = uu * n;
      var i = Math.floor(s) % n;
      var t = s - Math.floor(s);
      var p0 = pts[(i - 1 + n) % n];
      var p1 = pts[i];
      var p2 = pts[(i + 1) % n];
      var p3 = pts[(i + 2) % n];
      var t2 = t * t, t3 = t2 * t;
      var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      var z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      return applyFrontStairAvoidance(x, z);
    }

    function evalExplorerRoute(u) {
      return evalClosedSplineRoute(EXPLORER_ROUTE_PTS, u);
    }

    function evalMechaRoute(u) {
      return evalClosedSplineRoute(MECHA_ROUTE_PTS, u);
    }

    function clampSafeLawn(x, z) {
      // Keep outside castle walls/turrets (|x|,|z| <= 2.58) and inside island meadow perimeter
      if (Math.abs(x) < 2.58 && Math.abs(z) < 2.58) {
        if (Math.abs(x) >= Math.abs(z)) x = x >= 0 ? 2.58 : -2.58;
        else z = z >= 0 ? 2.58 : -2.58;
      }
      // Keep clear of the front-left garden lantern plinth at (-1.40, 3.25)
      var ldx = x + 1.40, ldz = z - 3.25;
      var ld = Math.hypot(ldx, ldz);
      if (ld < 0.72) {
        var lx = ld > 0.01 ? ldx / ld : -1;
        var lz = ld > 0.01 ? ldz / ld : 0;
        x = -1.40 + lx * 0.72;
        z = 3.25 + lz * 0.72;
      }
      var r = Math.hypot(x, z);
      if (r > 4.20) {
        x *= 4.20 / r;
        z *= 4.20 / r;
      }
      var p = applyFrontStairAvoidance(x, z);
      return [p[0], p[2]];
    }

    function crossedRouteU(prevU, nextU, spotU) {
      if (nextU >= prevU) return prevU < spotU && spotU <= nextU;
      return spotU > prevU || spotU <= nextU;
    }

    // Per-character exclusive look-at check: returns 'explorer', 'mecha', or null (never both).
    function pickViewerLookHero(E, M, rootMat, cam, sz, now) {
      if (!rootMat || !cam || !cam.vp || !sz || !sz.w || !sz.h) return null;
      var list = [
        { id: 'explorer', H: E },
        { id: 'mecha', H: M }
      ];
      var bestHoverId = null, bestHoverD = 78;
      var bestTapId = null, bestTapD = 88;
      var tapActive = (now - viewerPointer.tapT) < 3600;
      var bestZoomId = null, bestZoomD = 0.28;
      var zoomActive = state.zoom >= 1.18;

      for (var i = 0; i < list.length; i++) {
        var H = list[i].H;
        var wp = transformPointMat4(rootMat, [H.curPos[0], H.curPos[1] + 0.62, H.curPos[2]]);
        if (wp[2] < -0.5) continue;
        var ndc = projectToNdc(cam.vp, wp);
        if (!ndc || ndc[2] < -1 || ndc[2] > 1) continue;
        var sx = (ndc[0] * 0.5 + 0.5) * sz.w;
        var sy = (0.5 - ndc[1] * 0.5) * sz.h;

        if (viewerPointer.inside) {
          var hd = Math.hypot(viewerPointer.x - sx, viewerPointer.y - sy);
          if (hd < bestHoverD) { bestHoverD = hd; bestHoverId = list[i].id; }
        }
        if (tapActive) {
          var td = Math.hypot(viewerPointer.tapX - sx, viewerPointer.tapY - sy);
          if (td < bestTapD) { bestTapD = td; bestTapId = list[i].id; }
        }
        if (zoomActive && wp[2] > 0.9) {
          var zd = Math.hypot(ndc[0], ndc[1]);
          if (zd < bestZoomD) { bestZoomD = zd; bestZoomId = list[i].id; }
        }
      }
      return bestHoverId || bestTapId || bestZoomId || null;
    }

    function updateHeroes(tSec, reduced, dt, rootMat, cam, sz, now) {
      var M = heroes.mecha;
      var E = heroes.explorer;
      var isNight = currentTimeOfDay === 'night';
      var isSunset = currentTimeOfDay === 'sunset';
      var stepDt = clamp(dt || 0.016, 0, 0.1);
      var moveRate = clamp(stepDt * 4.5, 0.02, 0.35);

      if (reduced) {
        // Reduced-motion / ?still / paused: clearly separated personal rest poses by time of day (no night reunion).
        var restSet = STILL_POSES[currentTimeOfDay] || STILL_POSES.day;
        var mRest = restSet.mecha;
        var eRest = restSet.explorer;

        M.key = mRest.key;
        M.curPos[0] = M.pos[0] = mRest.pos[0];
        M.curPos[1] = M.pos[1] = mRest.pos[1];
        M.curPos[2] = M.pos[2] = mRest.pos[2];
        M.sx = 1; M.sy = 1; M.roll = 0; M.flip = !!mRest.flip; M.shim = 0;
        M.waving = (M.key === 'mec_wave');
        M.paused = true;

        E.key = eRest.key;
        E.curPos[0] = E.pos[0] = eRest.pos[0];
        E.curPos[1] = E.pos[1] = eRest.pos[1];
        E.curPos[2] = E.pos[2] = eRest.pos[2];
        E.sx = 1; E.sy = 1; E.roll = 0; E.flip = !!eRest.flip; E.shim = 0;
        E.waving = (E.key === 'exp_wave');
        E.paused = true;
      } else {
        // 1. Per-character exclusive look-at (at most one character responds to hover/tap/zoom)
        var looked = pickViewerLookHero(E, M, rootMat, cam, sz, now);
        if (looked === 'explorer') E.lookHold = Math.min(1, E.lookHold + stepDt * 4.0);
        else E.lookHold = Math.max(0, E.lookHold - stepDt * 2.2);
        if (looked === 'mecha') M.lookHold = Math.min(1, M.lookHold + stepDt * 4.0);
        else M.lookHold = Math.max(0, M.lookHold - stepDt * 2.2);

        var lookWavingE = E.lookHold > 0.35;
        var lookWavingM = M.lookHold > 0.35;

        // 2. Independent autonomous wave timers with anti-overlap guard (never synced)
        var pair = [[E, M], [M, E]];
        for (var wi = 0; wi < 2; wi++) {
          var HW = pair[wi][0];
          if (HW.waveRem > 0) {
            HW.waveRem -= stepDt;
            if (HW.waveRem <= 0) {
              HW.waveRem = 0;
              HW.lastWaveEndT = tSec;
            }
          }
        }
        for (var ws = 0; ws < 2; ws++) {
          var HA = pair[ws][0];
          var HO = pair[ws][1];
          var haLook = (HA === E) ? lookWavingE : lookWavingM;
          var hoLook = (HO === E) ? lookWavingE : lookWavingM;
          if (HA.waveRem <= 0 && !haLook && tSec >= HA.nextWaveT) {
            var oWaving = HO.waveRem > 0 || hoLook;
            var oRecent = (tSec - HO.lastWaveEndT) < WAVE_MIN_GAP;
            var oSoon = (HO.nextWaveT - tSec) < WAVE_MIN_GAP;
            var behindKeep = (HA.curPos[2] < -2.45 && Math.abs(HA.curPos[0]) < 2.2);
            if (oWaving || oRecent || oSoon) {
              var oEnd = oWaving ? (tSec + Math.max(HO.waveRem, 0.8)) : (oSoon ? (HO.nextWaveT + HO.waveDur) : HO.lastWaveEndT);
              HA.nextWaveT = Math.max(tSec + 1.25, oEnd + WAVE_MIN_GAP + 0.35);
            } else if (behindKeep) {
              HA.nextWaveT = tSec + 1.2;
            } else {
              HA.waveRem = HA.waveDur;
              HA.nextWaveT = tSec + HA.wavePeriod;
            }
          }
        }

        var wavingE = lookWavingE || E.waveRem > 0;
        var wavingM = lookWavingM || M.waveRem > 0;

        // 3. Independent route progression + personal pause spots (same routes day, sunset & night)
        var pace = isNight ? 0.70 : (isSunset ? 0.84 : 1.0);
        var pauseScale = isNight ? 1.32 : (isSunset ? 1.12 : 1.0);

        // Soft-separation passing boost if they approach each other near the rear garden
        var curDist = Math.hypot(E.curPos[0] - M.curPos[0], E.curPos[2] - M.curPos[2]);
        var boostE = 1.0, boostM = 1.0;
        if (curDist < 1.85) {
          var eCanMove = !wavingE && E.pauseRem <= 0;
          var mCanMove = !wavingM && M.pauseRem <= 0;
          if (eCanMove && (E.curPos[0] > -0.5 || !mCanMove)) boostE = 1.60;
          else if (mCanMove) boostM = 1.60;
        }

        if (!wavingE) {
          if (E.pauseRem > 0) {
            E.pauseRem = Math.max(0, E.pauseRem - stepDt);
          } else {
            var prevUE = E.routeU;
            var nextUE = (prevUE + (stepDt * pace * boostE) / E.walkPeriod) % 1.0;
            var hitE = null;
            for (var pe = 0; pe < EXPLORER_PAUSES.length; pe++) {
              if (crossedRouteU(prevUE, nextUE, EXPLORER_PAUSES[pe].u)) { hitE = EXPLORER_PAUSES[pe]; break; }
            }
            if (hitE) {
              E.routeU = hitE.u;
              E.pauseRem = hitE.dur * pauseScale;
            } else {
              E.routeU = nextUE;
            }
          }
        }

        if (!wavingM) {
          if (M.pauseRem > 0) {
            M.pauseRem = Math.max(0, M.pauseRem - stepDt);
          } else {
            var prevUM = M.routeU;
            var nextUM = (prevUM + (stepDt * pace * boostM) / M.walkPeriod) % 1.0;
            var hitM = null;
            for (var pm = 0; pm < MECHA_PAUSES.length; pm++) {
              if (crossedRouteU(prevUM, nextUM, MECHA_PAUSES[pm].u)) { hitM = MECHA_PAUSES[pm]; break; }
            }
            if (hitM) {
              M.routeU = hitM.u;
              M.pauseRem = hitM.dur * pauseScale;
            } else {
              M.routeU = nextUM;
            }
          }
        }

        var movingE = !wavingE && E.pauseRem <= 0;
        var movingM = !wavingM && M.pauseRem <= 0;

        var runE = evalExplorerRoute(E.routeU);
        var runE2 = evalExplorerRoute(E.routeU + 0.012);
        var velE = [runE2[0] - runE[0], runE2[2] - runE[2]];

        var runM = evalMechaRoute(M.routeU);
        var runM2 = evalMechaRoute(M.routeU + 0.012);
        var velM = [runM2[0] - runM[0], runM2[2] - runM[2]];

        var targetE = wavingE ? E.curPos.slice() : runE;
        var targetM = wavingM ? M.curPos.slice() : runM;

        // Soft lateral separation if targets come within SOFT_SEP_DIST (never pushes into keep/lantern/cliff)
        var sepX = targetE[0] - targetM[0];
        var sepZ = targetE[2] - targetM[2];
        var sepD = Math.hypot(sepX, sepZ);
        if (sepD < SOFT_SEP_DIST) {
          var nxS = sepD > 0.01 ? sepX / sepD : -1;
          var nzS = sepD > 0.01 ? sepZ / sepD : 0;
          var push = Math.min(0.65, (SOFT_SEP_DIST - sepD) * 0.72);
          var wE = (movingE && !movingM) ? 0.75 : ((movingM && !movingE) ? 0.25 : 0.5);
          var wM = 1.0 - wE;
          var safeE = clampSafeLawn(targetE[0] + nxS * push * wE, targetE[2] + nzS * push * wE);
          var safeM = clampSafeLawn(targetM[0] - nxS * push * wM, targetM[2] - nzS * push * wM);
          targetE[0] = safeE[0]; targetE[2] = safeE[1];
          targetM[0] = safeM[0]; targetM[2] = safeM[1];
        }

        // Smoothly steer current ground positions toward independent targets
        var stepE = [targetE[0] - E.curPos[0], targetE[2] - E.curPos[2]];
        var stepM = [targetM[0] - M.curPos[0], targetM[2] - M.curPos[2]];
        E.curPos[0] += stepE[0] * moveRate;
        E.curPos[2] += stepE[1] * moveRate;
        M.curPos[0] += stepM[0] * moveRate;
        M.curPos[2] += stepM[1] * moveRate;

        // Compute horizontal travel velocity in screen-right direction so sprite flip matches running direction
        var cosY = Math.cos(state.yaw), sinY = Math.sin(state.yaw);
        var spdE = Math.hypot(stepE[0], stepE[1]);
        var spdM = Math.hypot(stepM[0], stepM[1]);

        E.waving = wavingE;
        E.paused = !movingE;
        M.waving = wavingM;
        M.paused = !movingM;

        // Explorer pose & animation (uses exp_wave ONLY when Explorer is actively waving)
        E.pos[0] = E.curPos[0];
        E.pos[2] = E.curPos[2];
        E.shim = 0;
        if (wavingE) {
          E.key = 'exp_wave';
          E.flip = false;
          E.roll = Math.sin(tSec * 5.2) * 0.055;
          E.sy = 1 + 0.016 * Math.sin(tSec * 3.0);
          E.sx = 1 - 0.008 * Math.sin(tSec * 3.0);
          E.pos[1] = Math.max(0.0, Math.sin(tSec * 3.6)) * 0.03;
        } else if (!movingE && spdE < 0.14) {
          // Personal pause on Explorer's route (gentle standing bob in exp_run, never stuck in exp_wave)
          var brE = Math.sin(tSec * 2.1);
          E.key = 'exp_run';
          E.roll = Math.sin(tSec * 1.5) * 0.018;
          E.sy = 1 + 0.013 * brE;
          E.sx = 1 - 0.006 * brE;
          E.pos[1] = 0.0;
        } else {
          var screenDxE = velE[0] * cosY + velE[1] * sinY;
          var strideE = tSec * 9.0 * pace;
          E.key = 'exp_run';
          E.flip = screenDxE < -0.002;
          E.pos[1] = Math.abs(Math.sin(strideE)) * 0.125;
          E.roll = (E.flip ? 0.045 : -0.045) + Math.sin(strideE * 2.0) * 0.03;
          E.sy = 1.0 + 0.034 * Math.cos(strideE * 2.0);
          E.sx = 1.0 - 0.020 * Math.cos(strideE * 2.0);
        }

        // Mecha pose & animation (uses mec_wave ONLY when Mecha is actively waving)
        M.pos[0] = M.curPos[0];
        M.pos[2] = M.curPos[2];
        M.shim = 0;
        if (wavingM) {
          M.key = 'mec_wave';
          M.flip = false;
          M.roll = Math.sin(tSec * 4.8) * 0.05;
          M.sy = 1 + 0.015 * Math.sin(tSec * 2.8);
          M.sx = 1 - 0.007 * Math.sin(tSec * 2.8);
          M.pos[1] = Math.max(0.0, Math.sin(tSec * 3.2)) * 0.025;
        } else if (!movingM && spdM < 0.14) {
          // Personal lookout pause on Mecha's route
          var brM = Math.sin(tSec * 1.8);
          M.key = 'mec_front';
          M.flip = false;
          M.sy = 1 + 0.014 * brM;
          M.sx = 1 - 0.006 * brM;
          M.roll = Math.sin(tSec * 1.2) * 0.018;
          M.pos[1] = 0.0;
        } else {
          var screenDxM = velM[0] * cosY + velM[1] * sinY;
          var strideM = tSec * 8.4 * pace + 1.3;
          M.key = 'mec_front';
          M.flip = screenDxM < -0.002;
          M.pos[1] = 0.02 + Math.abs(Math.sin(strideM)) * 0.11;
          M.roll = (M.flip ? 0.04 : -0.04) + Math.sin(strideM * 2.0) * 0.028;
          M.sy = 1.0 + 0.03 * Math.cos(strideM * 2.0);
          M.sx = 1.0 - 0.018 * Math.cos(strideM * 2.0);
        }
      }

      // 3. Combat: continuous side-to-side patrol behind the keep (unchanged)
      var B = heroes.combat;
      B.key = 'combat';
      B.sx = 1;
      B.sy = 1;
      B.flip = false; // Never mirror so the 天圆地方 logo on chest & shield stays right-way-round
      if (reduced) {
        var restP = evalCombatPosGltf(0);
        B.pos[0] = restP[0];
        B.pos[1] = restP[1];
        B.pos[2] = restP[2];
        B.roll = 0;
        B.shim = 0.45;
      } else {
        var curP = evalCombatPosGltf(tSec);
        var nxtP = evalCombatPosGltf(tSec + 0.05);
        var vx = (nxtP[0] - curP[0]) / 0.05;
        B.pos[0] = curP[0];
        B.pos[1] = curP[1];
        B.pos[2] = curP[2];
        B.roll = Math.sin(tSec * 1.4) * 0.035 - clamp(vx * 0.028, -0.14, 0.14);
        B.shim = 0.70 + 0.30 * Math.sin(tSec * 2.4);
      }
    }

    function drawUnderShadow(rootMat, vp, eye, timeSec, L) {
      if (!spriteProg || !spriteBuf || sAtt.q < 0 || !L.liftAlpha || L.liftAlpha <= 0.001) return;

      gl.useProgram(spriteProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
      gl.enableVertexAttribArray(sAtt.q);
      gl.vertexAttribPointer(sAtt.q, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, spriteTex || whiteTex);
      gl.uniform1i(sUni.uTex, 0);
      gl.uniformMatrix4fv(sUni.uVP, false, vp);
      gl.uniform3fv(sUni.uEye, eye);
      gl.uniform1f(sUni.uTime, timeSec);
      gl.uniform3fv(sUni.uTint, L.liftCol || [0.20, 0.30, 0.43]);
      gl.uniform1f(sUni.uMode, 3.0);
      gl.uniform4f(sUni.uUV, 0.0, 0.0, 1.0, 1.0);
      gl.uniform1f(sUni.uRoll, 0.0);
      gl.uniform1f(sUni.uFlip, 0.0);
      gl.uniform1f(sUni.uShim, 0.0);

      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Island-local horizontal basis transformed by rootMat so the mist lift-shadow yaws & bobs with the island
      var islandRight = [rootMat[0], rootMat[1], rootMat[2]];
      var islandFwd = [rootMat[8], rootMat[9], rootMat[10]];
      var sunDir = norm3(L.sunDir);
      gl.uniform3fv(sUni.uRight, islandRight);
      gl.uniform3fv(sUni.uFwd, islandFwd);

      // Layer A: Broad soft mist shadow bed directly below the chunkier island mass
      var pBed = transformPointMat4(rootMat, [0.12, -4.58, -0.12]);
      pBed[0] -= sunDir[0] * 0.42;
      pBed[2] -= sunDir[2] * 0.28;
      gl.uniform3fv(sUni.uPos, pBed);
      gl.uniform2f(sUni.uSz, 17.2, 14.5);
      gl.uniform1f(sUni.uAlpha, L.liftAlpha * 0.84);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Layer B: Tighter upper-mist shadow echo cupping the stepped lower rock silhouette
      var pEcho = transformPointMat4(rootMat, [0.12, -3.35, -0.12]);
      pEcho[0] -= sunDir[0] * 0.24;
      pEcho[2] -= sunDir[2] * 0.16;
      gl.uniform3fv(sUni.uPos, pEcho);
      gl.uniform2f(sUni.uSz, 14.6, 12.9);
      gl.uniform1f(sUni.uAlpha, L.liftAlpha * 0.54);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.disableVertexAttribArray(sAtt.q);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    function drawSprites(rootMat, vp, eye, timeSec, L) {
      if (!spriteProg || !spriteTex || !spriteBuf || sAtt.q < 0) return;

      // Disable unused attributes from the PBR program before switching to sprite program
      if (att.pos >= 0 && att.pos !== sAtt.q) gl.disableVertexAttribArray(att.pos);
      if (att.norm >= 0 && att.norm !== sAtt.q) gl.disableVertexAttribArray(att.norm);
      if (att.uv >= 0 && att.uv !== sAtt.q) gl.disableVertexAttribArray(att.uv);

      gl.useProgram(spriteProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
      gl.enableVertexAttribArray(sAtt.q);
      gl.vertexAttribPointer(sAtt.q, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, spriteTex);
      gl.uniform1i(sUni.uTex, 0);
      gl.uniformMatrix4fv(sUni.uVP, false, vp);
      gl.uniform3fv(sUni.uEye, eye);
      gl.uniform1f(sUni.uTime, timeSec);
      gl.uniform3fv(sUni.uTint, L.spriteTint || [1, 1, 1]);

      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      // Transform model-space character anchors by rootMat (inherits island yaw + floating bob)
      var items = [heroes.mecha, heroes.explorer, heroes.combat].map(function (H) {
        var wp = transformPointMat4(rootMat, H.pos);
        var gp = transformPointMat4(rootMat, [H.pos[0], 0.0, H.pos[2]]);
        var dx = eye[0] - wp[0], dy = eye[1] - (wp[1] + 0.65), dz = eye[2] - wp[2];
        var dist = Math.hypot(dx, dy, dz);
        // Upright camera-facing horizontal basis: right = norm(cross(up, toEye)) = norm([dz, 0, -dx])
        var rl = Math.hypot(dz, dx) || 1;
        var rx = dz / rl, rz = -dx / rl;
        var fx = dx / rl, fz = dz / rl;
        return { H: H, wp: wp, gp: gp, dist: dist, right: [rx, 0, rz], fwd: [fx, 0, fz] };
      });
      // Sort back-to-front for clean alpha compositing
      items.sort(function (a, b) { return b.dist - a.dist; });

      // Sub-pass A: Soft ground contact shadows under grounded Duang characters
      for (var i = 0; i < items.length; i++) {
        var itS = items[i], HS = itS.H;
        if (!HS.shadow) continue;
        var aS = DUANG_ATLAS[HS.key];
        var wS = DUANG_HEIGHT[HS.key] * aS[4] * HS.sx;
        gl.uniform1f(sUni.uMode, 2.0);
        gl.uniform1f(sUni.uAlpha, Math.max(0.0, 1.0 - HS.pos[1] * 2.5));
        gl.uniform3fv(sUni.uPos, itS.gp);
        gl.uniform3fv(sUni.uRight, itS.right);
        gl.uniform3fv(sUni.uFwd, itS.fwd);
        gl.uniform2f(sUni.uSz, wS * 0.92, wS * 0.56);
        gl.uniform4f(sUni.uUV, aS[0], aS[1], aS[2], aS[3]);
        gl.uniform1f(sUni.uRoll, 0.0);
        gl.uniform1f(sUni.uFlip, 0.0);
        gl.uniform1f(sUni.uShim, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // Sub-pass B: Character billboard sprites (depth-tested against castle & keep)
      for (var j = 0; j < items.length; j++) {
        var it = items[j], H = it.H;
        var a = DUANG_ATLAS[H.key];
        var hh = DUANG_HEIGHT[H.key] * H.sy;
        var ww = DUANG_HEIGHT[H.key] * a[4] * H.sx;
        gl.uniform1f(sUni.uMode, 0.0);
        gl.uniform1f(sUni.uAlpha, 1.0);
        gl.uniform3fv(sUni.uPos, it.wp);
        gl.uniform3fv(sUni.uRight, it.right);
        gl.uniform3fv(sUni.uFwd, it.fwd);
        gl.uniform2f(sUni.uSz, ww, hh);
        gl.uniform4f(sUni.uUV, a[0], a[1], a[2], a[3]);
        gl.uniform1f(sUni.uRoll, H.roll);
        gl.uniform1f(sUni.uFlip, H.flip ? 1.0 : 0.0);
        gl.uniform1f(sUni.uShim, H.shim);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      gl.disableVertexAttribArray(sAtt.q);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    function drawFlagHitDebug(rootMat, vp) {
      if (!debugBox || debugBox.aCorner < 0 || !flagTargets.length) return;
      if (att.pos >= 0 && att.pos !== debugBox.aCorner) gl.disableVertexAttribArray(att.pos);
      if (att.norm >= 0 && att.norm !== debugBox.aCorner) gl.disableVertexAttribArray(att.norm);
      if (att.uv >= 0 && att.uv !== debugBox.aCorner) gl.disableVertexAttribArray(att.uv);
      if (sAtt.q >= 0 && sAtt.q !== debugBox.aCorner) gl.disableVertexAttribArray(sAtt.q);

      var mvp = mat4Mul(new Float32Array(16), vp, rootMat);
      gl.useProgram(debugBox.prog);
      gl.uniformMatrix4fv(debugBox.uMVP, false, mvp);
      gl.enableVertexAttribArray(debugBox.aCorner);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      for (var i = 0; i < flagTargets.length; i++) {
        var ft = flagTargets[i];
        var rgb = debugBox.colors[ft.id] || [1.0, 0.9, 0.2];
        gl.uniform3fv(debugBox.uBoxMin, ft.min);
        gl.uniform3fv(debugBox.uBoxMax, ft.max);

        gl.bindBuffer(gl.ARRAY_BUFFER, debugBox.fillBuf);
        gl.vertexAttribPointer(debugBox.aCorner, 3, gl.FLOAT, false, 0, 0);
        gl.uniform4f(debugBox.uColor, rgb[0], rgb[1], rgb[2], 0.22);
        gl.drawArrays(gl.TRIANGLES, 0, 36);

        gl.bindBuffer(gl.ARRAY_BUFFER, debugBox.lineBuf);
        gl.vertexAttribPointer(debugBox.aCorner, 3, gl.FLOAT, false, 0, 0);
        gl.uniform4f(debugBox.uColor, rgb[0], rgb[1], rgb[2], 0.92);
        gl.drawArrays(gl.LINES, 0, 24);
      }

      gl.disableVertexAttribArray(debugBox.aCorner);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    /* ---------- Frame Update & Render ---------- */
    var simTime = 0;
    function render(now, dt, paused) {
      var sz = resizeCanvas();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (pteroPipe) {
        pteroPipe.gl.clearColor(0, 0, 0, 0);
        pteroPipe.gl.clear(pteroPipe.gl.COLOR_BUFFER_BIT | pteroPipe.gl.DEPTH_BUFFER_BIT);
      }
      // Gate 3D + hero sprite rendering on modelLoaded so floating Duangs never draw over the
      // empty plate while castle-island.glb is still downloading (or on missing-glb fallback).
      if (!modelLoaded) return;

      var reduced = stillMode || reduceMq.matches || paused;
      if (!reduced) simTime += dt;

      // Interpolate lighting on time-of-day transitions
      if (lightTween) {
        var k = Math.min(1, (now - lightTween.t0) / lightTween.dur);
        var e = easeInOutCubic(k);
        var F = lightTween.from, T = lightTween.to;
        curLight = {
          sunDir: lerp3(F.sunDir, T.sunDir, e),
          sunCol: lerp3(F.sunCol, T.sunCol, e),
          sunInt: lerp(F.sunInt, T.sunInt, e),
          skyCol: lerp3(F.skyCol, T.skyCol, e),
          gndCol: lerp3(F.gndCol, T.gndCol, e),
          ambInt: lerp(F.ambInt, T.ambInt, e),
          shdCol: lerp3(F.shdCol, T.shdCol, e),
          rimDir: lerp3(F.rimDir, T.rimDir, e),
          rimCol: lerp3(F.rimCol, T.rimCol, e),
          rimInt: lerp(F.rimInt, T.rimInt, e),
          emScale: lerp(F.emScale, T.emScale, e),
          lanternInt: lerp(F.lanternInt, T.lanternInt, e),
          lanternCol: lerp3(F.lanternCol, T.lanternCol, e),
          fogCol: lerp3(F.fogCol, T.fogCol, e),
          fogAmt: lerp(F.fogAmt, T.fogAmt, e),
          hazeAmt: lerp(F.hazeAmt, T.hazeAmt, e),
          underAmt: lerp(F.underAmt, T.underAmt, e),
          liftCol: lerp3(F.liftCol, T.liftCol, e),
          liftAlpha: lerp(F.liftAlpha, T.liftAlpha, e),
          exp: lerp(F.exp, T.exp, e),
          wrap: lerp(F.wrap, T.wrap, e),
          aoStr: lerp(F.aoStr, T.aoStr, e),
          normBoost: lerp(F.normBoost, T.normBoost, e),
          albedoCont: lerp(F.albedoCont, T.albedoCont, e),
          warmth: lerp3(F.warmth, T.warmth, e),
          sat: lerp(F.sat, T.sat, e),
          cont: lerp(F.cont, T.cont, e),
          spriteTint: lerp3(F.spriteTint, T.spriteTint, e)
        };
        if (k >= 1) { curLight = cloneLight(T); lightTween = null; }
      }

      // Smooth zoom interpolation
      state.zoom += (state.tZoom - state.zoom) * Math.min(1, dt * 10);

      // Yaw update: turn animation -> release inertia -> gentle idle sway
      var idle = (now - state.lastUser) > 5200;
      if (animYaw) {
        var ak = Math.min(1, (now - animYaw.t) / animYaw.dur);
        state.yaw = animYaw.from + (animYaw.to - animYaw.from) * easeInOutCubic(ak);
        if (ak >= 1) animYaw = null;
      } else if (!drag && Math.abs(state.vyaw) > 0.0004) {
        state.yaw += state.vyaw * (dt * 60);
        state.vyaw *= Math.pow(0.93, dt * 60);
      } else if (!drag && idle && !reduced) {
        state.swing += dt;
        if (state.swingBase == null) state.swingBase = state.yaw;
        var tgtYaw = state.swingBase + Math.sin(state.swing * 0.24) * 0.30;
        state.yaw += (tgtYaw - state.yaw) * Math.min(1, dt * 1.1);
      }
      if (!idle || drag || animYaw) {
        state.swingBase = null;
        state.swing = 0;
      }

      // Sync "转到背面 / 转回正面" button label
      if (turnBtn) {
        var isBack = Math.cos(state.yaw) < 0;
        if (isBack !== turnBtn._back) {
          turnBtn._back = isBack;
          turnBtn.textContent = isBack ? '转回正面' : '转到背面';
          turnBtn.setAttribute('aria-label', isBack ? '把城堡和浮空岛转回正面' : '把城堡和浮空岛转到背面');
        }
      }

      // Gentle vertical levitation bob of the floating island
      var bobY = reduced ? 0 : Math.sin(simTime * 0.85) * 0.085;
      var rootMat = mat4RotateYTranslate(state.yaw, bobY);
      var cam = computeCamera(sz.aspect);
      lastFrame.vp = cam.vp;
      lastFrame.rootMat = rootMat;
      lastFrame.w = sz.w;
      lastFrame.h = sz.h;
      lastFrame.eye = cam.eye;

      updateHeroes(simTime, reduced, dt, rootMat, cam, sz, now);

      if (modelLoaded) {
        // Background layer (#castle-ptero, z-index 1): fixed default camera locked to the empty plate
        // so zooming/yawing/pitching the castle never scales or shifts the far-mountain pterosaur.
        if (pteroPipe) {
          var bgCam = computeBgCamera(sz.aspect);
          updatePtero(simTime, reduced, computeWaterfallPath(sz.w, sz.h, bgCam));
          renderPteroLayer(bgCam, simTime, curLight);
        }

        // Foreground 3D island layer (#castle-3d, z-index 2): birds near the castle
        updateCreatures(simTime);

        // Pass 0: Soft premultiplied-alpha under-island lift-shadow in the valley mist
        drawUnderShadow(rootMat, cam.vp, cam.eye, simTime, curLight);

        gl.useProgram(prog);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);

        // Pass 1: Opaque geometry (overwrites Pass 0 wherever castle/island/birds sit)
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        drawList(drawablesOpaque, rootMat, cam.vp, cam.eye, simTime, curLight);

        // Pass 2: Translucent geometry (premultiplied alpha blend over canvas)
        if (drawablesBlend.length) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          drawList(drawablesBlend, rootMat, cam.vp, cam.eye, simTime, curLight);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      }

      // Pass 3: Official Duang character billboard sprites (only drawn once the island GLB is ready)
      if (spriteTex && modelLoaded) {
        drawSprites(rootMat, cam.vp, cam.eye, simTime, curLight);
      }

      // Pass 4 (query-param-only): translucent + wireframe turret hit volumes for ?flaghit=1 review
      if (flagHitDebug && modelLoaded) {
        drawFlagHitDebug(rootMat, cam.vp);
      }
    }

    // Start loading GLB immediately
    loadModel(MODEL_URL);

    var api = {
      render: render,
      setTime: setTime,
      setVariant: setVariant,
      resetView: resetView,
      turnBack: turnBack,
      getCanvas: function () { return canvas; },
      getPteroCanvas: function () { return pteroCanvas; },
      pteroState: function () { return lastPteroState; },
      status: function () { return modelStatus; },
      isLoaded: function () { return modelLoaded; },
      hasContent: function () { return modelLoaded || !!spriteTex; },
      flags: function () { return flagTargets; },
      angles: function () { return { yaw: state.yaw, pitch: state.pitch, zoom: state.zoom }; },
      heroes: heroes,
      heroState: function () {
        var e = heroes.explorer, m = heroes.mecha, b = heroes.combat;
        return {
          timeOfDay: currentTimeOfDay,
          explorer: { key: e.key, pos: e.pos.slice(), waving: !!e.waving, paused: !!e.paused, routeU: e.routeU },
          mecha:    { key: m.key, pos: m.pos.slice(), waving: !!m.waving, paused: !!m.paused, routeU: m.routeU },
          combat:   { key: b.key, pos: b.pos.slice() },
          distEM:   Math.hypot(e.pos[0] - m.pos[0], e.pos[2] - m.pos[2])
        };
      }
    };
    window.__castle3d = api;
    return api;
  }

  window.initCastle3D = initCastle3D;
})();
