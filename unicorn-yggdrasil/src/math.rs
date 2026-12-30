//! Deterministic PRNG, 2D/3D procedural noise, Vec3/Mat4 linear algebra,
//! color conversion, and shared CPU/GPU Multi-Octave Rainbow Ocean, Storm Chop,
//! Tidal Wave & Mega-Tsunami physics (with analytic 3D surface normals for Magic Turtle surfing!).

use std::f32::consts::PI;

pub const SEA_LEVEL: f32 = 2.75;

#[derive(Clone, Copy, Debug)]
pub struct OceanParams {
    pub time: f32,
    pub storm_intensity: f32,    // 0.0 (calm) .. 1.0 (raging rainbow storm!)
    pub surge_strength: f32,     // 0.0 .. 1.0 (regular Rainbow Wave Surge)
    pub surge_radius: f32,       // radial front distance from surge center
    pub surge_center_x: f32,     // world X center of Rainbow Wave Surge
    pub surge_center_z: f32,     // world Z center of Rainbow Wave Surge
    pub tsunami_strength: f32,   // 0.0 .. 1.0 (massive 6.5m-8m Mega-Tsunami wall!)
    pub tsunami_pos: f32,        // signed plane coordinate along tsunami travel axis
    pub tsunami_dir_x: f32,      // unit travel vector X
    pub tsunami_dir_z: f32,      // unit travel vector Z
}

impl Default for OceanParams {
    fn default() -> Self {
        Self {
            time: 0.0,
            storm_intensity: 0.0,
            surge_strength: 0.0,
            surge_radius: 90.0,
            surge_center_x: 0.0,
            surge_center_z: 0.0,
            tsunami_strength: 0.0,
            tsunami_pos: -120.0,
            tsunami_dir_x: 0.6,
            tsunami_dir_z: 0.8,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Rng {
    state: u64,
}

impl Rng {
    pub fn new(seed: u64) -> Self {
        Self {
            state: if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed },
        }
    }

    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        ((self.next_u64() >> 40) as f32) * (1.0 / 16_777_216.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }

    #[inline]
    pub fn range_usize(&mut self, lo: usize, hi_exclusive: usize) -> usize {
        if hi_exclusive <= lo {
            return lo;
        }
        lo + (self.next_u64() as usize) % (hi_exclusive - lo)
    }

    #[inline]
    pub fn chance(&mut self, p: f32) -> bool {
        self.next_f32() < p
    }
}

#[inline]
pub fn hash3(x: i32, y: i32, z: i32) -> f32 {
    // Unsigned u32 Murmur/xxHash-style mix -> true uniform [0.0, 1.0)!
    let mut u = (x as u32)
        .wrapping_mul(374_761_393)
        .wrapping_add((y as u32).wrapping_mul(668_265_263))
        .wrapping_add((z as u32).wrapping_mul(2_246_822_519));
    u = (u ^ (u >> 13)).wrapping_mul(1_274_126_177);
    u ^= u >> 16;
    (u >> 8) as f32 * (1.0 / 16_777_216.0)
}

#[inline]
pub fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    v.max(lo).min(hi)
}

#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline]
pub fn smoothstep(e0: f32, e1: f32, x: f32) -> f32 {
    let t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline]
pub fn value_noise_2d(x: f32, z: f32, seed: i32) -> f32 {
    let xi = x.floor() as i32;
    let zi = z.floor() as i32;
    let xf = x - xi as f32;
    let zf = z - zi as f32;
    let u = xf * xf * (3.0 - 2.0 * xf);
    let v = zf * zf * (3.0 - 2.0 * zf);

    let a = hash3(xi, seed, zi);
    let b = hash3(xi + 1, seed, zi);
    let c = hash3(xi, seed, zi + 1);
    let d = hash3(xi + 1, seed, zi + 1);

    lerp(lerp(a, b, u), lerp(c, d, u), v)
}

pub fn fbm_2d(x: f32, z: f32, octaves: usize, seed: i32) -> f32 {
    let mut val = 0.0;
    let mut amp = 0.5;
    let mut freq = 1.0;
    let mut norm = 0.0;
    for i in 0..octaves {
        val += amp * value_noise_2d(x * freq, z * freq, seed + (i as i32) * 97);
        norm += amp;
        amp *= 0.5;
        freq *= 2.03;
    }
    val / norm
}

pub fn ridge_2d(x: f32, z: f32, octaves: usize, seed: i32) -> f32 {
    let mut val = 0.0;
    let mut amp = 0.5;
    let mut freq = 1.0;
    let mut norm = 0.0;
    for i in 0..octaves {
        let n = 1.0 - (value_noise_2d(x * freq, z * freq, seed + (i as i32) * 131) * 2.0 - 1.0).abs();
        val += amp * n * n;
        norm += amp;
        amp *= 0.5;
        freq *= 2.07;
    }
    val / norm
}

pub fn value_noise_3d(x: f32, y: f32, z: f32, seed: i32) -> f32 {
    let xi = x.floor() as i32;
    let yi = y.floor() as i32;
    let zi = z.floor() as i32;
    let xf = x - xi as f32;
    let yf = y - yi as f32;
    let zf = z - zi as f32;
    let u = xf * xf * (3.0 - 2.0 * xf);
    let v = yf * yf * (3.0 - 2.0 * yf);
    let w = zf * zf * (3.0 - 2.0 * zf);

    let n000 = hash3(xi + seed, yi, zi);
    let n100 = hash3(xi + 1 + seed, yi, zi);
    let n010 = hash3(xi + seed, yi + 1, zi);
    let n110 = hash3(xi + 1 + seed, yi + 1, zi);
    let n001 = hash3(xi + seed, yi, zi + 1);
    let n101 = hash3(xi + 1 + seed, yi, zi + 1);
    let n011 = hash3(xi + seed, yi + 1, zi + 1);
    let n111 = hash3(xi + 1 + seed, yi + 1, zi + 1);

    let nx00 = lerp(n000, n100, u);
    let nx10 = lerp(n010, n110, u);
    let nx01 = lerp(n001, n101, u);
    let nx11 = lerp(n011, n111, u);

    lerp(lerp(nx00, nx10, v), lerp(nx01, nx11, v), w)
}

pub fn rainbow_spectral(phase: f32) -> [f32; 3] {
    let p = phase.rem_euclid(1.0);
    let tau = 2.0 * PI;
    let r = 0.52 + 0.48 * (tau * p).cos();
    let g = 0.50 + 0.48 * (tau * (p - 0.3333)).cos();
    let b = 0.54 + 0.46 * (tau * (p - 0.6667)).cos();
    [clamp(r, 0.0, 1.0), clamp(g, 0.0, 1.0), clamp(b, 0.0, 1.0)]
}

pub fn rgb_to_hex(c: [f32; 3]) -> String {
    let r = (clamp(c[0], 0.0, 1.0) * 255.0).round() as u8;
    let g = (clamp(c[1], 0.0, 1.0) * 255.0).round() as u8;
    let b = (clamp(c[2], 0.0, 1.0) * 255.0).round() as u8;
    format!("#{:02x}{:02x}{:02x}", r, g, b)
}

pub fn blend_rgb(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

/// Shared multi-octave Rainbow Ocean + Storm Swell + Radial Tidal Wave + Directional Mega-Tsunami height!
/// Matched 100% identically in GLSL `OCEAN_VS`.
#[inline]
pub fn sample_ocean_height(x: f32, z: f32, p: &OceanParams) -> f32 {
    let chop = 1.0 + p.storm_intensity * 1.45;
    let spd = 1.0 + p.storm_intensity * 0.42;
    let t = p.time * spd;

    let w1 = (x * 0.12 + z * 0.08 + t * 1.35).sin() * 0.28 * chop;
    let w2 = (-x * 0.07 + z * 0.15 + t * 1.72).sin() * 0.20 * chop;
    let w3 = (x * 0.26 - z * 0.22 + t * 2.45).sin() * 0.10 * chop;
    let w4 = (x * 0.44 + z * 0.37 - t * 3.10).sin() * 0.06 * (0.4 + p.storm_intensity * 1.4);

    let sx = x - p.surge_center_x;
    let sz = z - p.surge_center_z;
    let dist = sx.hypot(sz);
    let ring = (dist * 0.20 - t * 1.75).sin() * 0.17 * (1.0 + p.storm_intensity * 0.65);

    // Regular Radial Rainbow Wave Surge (V key) — radiates from current exploration region!
    let mut surge = 0.0;
    if p.surge_strength > 0.001 {
        let delta = dist - p.surge_radius;
        let env = (-(delta * delta) / 56.0).exp();
        let angle = sz.atan2(sx);
        surge = env * p.surge_strength * 2.25 * (0.78 + 0.22 * (angle * 6.0 + p.time * 2.2).sin());
    }

    // Colossal Mega-Tsunami Wave Wall (with realistic leading drawdown trough + towering 6.8m crest!)
    let mut tsunami = 0.0;
    if p.tsunami_strength > 0.001 {
        let proj = x * p.tsunami_dir_x + z * p.tsunami_dir_z;
        let perp = -x * p.tsunami_dir_z + z * p.tsunami_dir_x;
        let curve = (perp * 0.045 + p.time * 0.6).sin() * 3.5;
        let delta = proj - (p.tsunami_pos + curve);
        // Steep asymmetric tsunami crest + leading drawdown trough ahead (+delta)
        let crest = (-(delta * delta) / 82.0).exp() * 6.8;
        let trough = (-((delta - 12.5) * (delta - 12.5)) / 70.0).exp() * 1.45;
        tsunami = (crest - trough) * p.tsunami_strength;
    }

    SEA_LEVEL + w1 + w2 + w3 + w4 + ring + surge + tsunami
}

/// Convenience legacy wrapper for unit tests & quick callers
#[inline]
pub fn sample_rainbow_wave_height(
    x: f32,
    z: f32,
    time: f32,
    surge_strength: f32,
    surge_radius: f32,
) -> f32 {
    sample_ocean_height(
        x,
        z,
        &OceanParams {
            time,
            surge_strength,
            surge_radius,
            ..OceanParams::default()
        },
    )
}

/// Samples exact 3D wave height + surface normal for authentic Magic Turtle surfing pitch/roll & boost!
#[inline]
pub fn sample_ocean_height_and_normal(x: f32, z: f32, p: &OceanParams) -> (f32, Vec3) {
    let eps = 0.45;
    let h0 = sample_ocean_height(x, z, p);
    let hx = sample_ocean_height(x + eps, z, p);
    let hz = sample_ocean_height(x, z + eps, p);
    let n = Vec3::new(h0 - hx, eps, h0 - hz).norm();
    (h0, n)
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Vec3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

impl Vec3 {
    #[inline]
    pub const fn new(x: f32, y: f32, z: f32) -> Self {
        Self { x, y, z }
    }

    #[inline]
    pub fn add(self, o: Self) -> Self {
        Self::new(self.x + o.x, self.y + o.y, self.z + o.z)
    }

    #[inline]
    pub fn sub(self, o: Self) -> Self {
        Self::new(self.x - o.x, self.y - o.y, self.z - o.z)
    }

    #[inline]
    pub fn scale(self, s: f32) -> Self {
        Self::new(self.x * s, self.y * s, self.z * s)
    }

    #[inline]
    pub fn dot(self, o: Self) -> f32 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }

    #[inline]
    pub fn cross(self, o: Self) -> Self {
        Self::new(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }

    #[inline]
    pub fn len(self) -> f32 {
        (self.x * self.x + self.y * self.y + self.z * self.z).sqrt()
    }

    #[inline]
    pub fn norm(self) -> Self {
        let l = self.len();
        if l > 1e-6 {
            self.scale(1.0 / l)
        } else {
            Self::new(0.0, 1.0, 0.0)
        }
    }

    #[inline]
    pub fn to_arr(self) -> [f32; 3] {
        [self.x, self.y, self.z]
    }
}

pub type Mat4 = [f32; 16];

pub fn mat4_identity() -> Mat4 {
    [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]
}

pub fn mat4_mul(a: &Mat4, b: &Mat4) -> Mat4 {
    let mut out = [0.0f32; 16];
    for col in 0..4 {
        let b0 = b[col * 4];
        let b1 = b[col * 4 + 1];
        let b2 = b[col * 4 + 2];
        let b3 = b[col * 4 + 3];
        out[col * 4]     = b0 * a[0] + b1 * a[4] + b2 * a[8]  + b3 * a[12];
        out[col * 4 + 1] = b0 * a[1] + b1 * a[5] + b2 * a[9]  + b3 * a[13];
        out[col * 4 + 2] = b0 * a[2] + b1 * a[6] + b2 * a[10] + b3 * a[14];
        out[col * 4 + 3] = b0 * a[3] + b1 * a[7] + b2 * a[11] + b3 * a[15];
    }
    out
}

pub fn mat4_perspective(fovy: f32, aspect: f32, near: f32, far: f32) -> Mat4 {
    let f = 1.0 / (fovy * 0.5).tan();
    let nf = 1.0 / (near - far);
    let mut out = [0.0f32; 16];
    out[0] = f / aspect.max(0.1);
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1.0;
    out[14] = 2.0 * far * near * nf;
    out
}

pub fn mat4_ortho(left: f32, right: f32, bottom: f32, top: f32, near: f32, far: f32) -> Mat4 {
    let lr = 1.0 / (left - right);
    let bt = 1.0 / (bottom - top);
    let nf = 1.0 / (near - far);
    let mut out = [0.0f32; 16];
    out[0] = -2.0 * lr;
    out[5] = -2.0 * bt;
    out[10] = 2.0 * nf;
    out[12] = (left + right) * lr;
    out[13] = (top + bottom) * bt;
    out[14] = (far + near) * nf;
    out[15] = 1.0;
    out
}

pub fn mat4_look_at(eye: Vec3, target: Vec3, up: Vec3) -> Mat4 {
    let z = eye.sub(target).norm();
    let x = up.cross(z).norm();
    let y = z.cross(x);
    [
        x.x, y.x, z.x, 0.0,
        x.y, y.y, z.y, 0.0,
        x.z, y.z, z.z, 0.0,
        -x.dot(eye), -y.dot(eye), -z.dot(eye), 1.0,
    ]
}

/// Translation * Yaw(Y) * Pitch(X) * Roll(Z) * Scale
pub fn mat4_trs(
    tx: f32, ty: f32, tz: f32,
    rx: f32, ry: f32, rz: f32,
    sx: f32, sy: f32, sz: f32,
) -> Mat4 {
    let (sy_, cy) = ry.sin_cos();
    let (sx_, cx) = rx.sin_cos();
    let (sz_, cz) = rz.sin_cos();

    let m00 = cy * cz + sy_ * sx_ * sz_;
    let m01 = cx * sz_;
    let m02 = -sy_ * cz + cy * sx_ * sz_;

    let m10 = -cy * sz_ + sy_ * sx_ * cz;
    let m11 = cx * cz;
    let m12 = sy_ * sz_ + cy * sx_ * cz;

    let m20 = sy_ * cx;
    let m21 = -sx_;
    let m22 = cy * cx;

    [
        m00 * sx, m01 * sx, m02 * sx, 0.0,
        m10 * sy, m11 * sy, m12 * sy, 0.0,
        m20 * sz, m21 * sz, m22 * sz, 0.0,
        tx,       ty,       tz,       1.0,
    ]
}

pub fn project_point(p: Vec3, vp: &Mat4) -> (f32, f32, bool) {
    let cx = vp[0] * p.x + vp[4] * p.y + vp[8] * p.z + vp[12];
    let cy = vp[1] * p.x + vp[5] * p.y + vp[9] * p.z + vp[13];
    let cz = vp[2] * p.x + vp[6] * p.y + vp[10] * p.z + vp[14];
    let cw = vp[3] * p.x + vp[7] * p.y + vp[11] * p.z + vp[15];
    if cw <= 0.001 {
        return (-1.0, -1.0, false);
    }
    let sx = (cx / cw) * 0.5 + 0.5;
    let sy = (cy / cw) * 0.5 + 0.5;
    (sx, sy, cz / cw <= 1.0)
}
