// Zero-GC Rust + WebAssembly Engine Kernel for Gagamba Kid: Kalye Skyline.
// Moves the #1 CPU hotspots (60Hz skyscraper corner web-anchor search, viscoelastic mutual-web
// tension solver, spatial AABB raycasting, zero-GC particles/car-debris, frustum/LOD culling,
// and linear-memory 4x4 TRS matrices) into native wasm32-unknown-unknown for smooth Chromebooks.

#![allow(static_mut_refs)]

const MAX_BUILDINGS: usize = 128;
const MAX_PARTICLES: usize = 256;
const MAX_DEBRIS: usize = 96;
const MAX_MATRICES: usize = 1024;

#[derive(Clone, Copy)]
struct Building {
    id: i32,
    cx: f32, cz: f32,
    min_x: f32, max_x: f32,
    max_y: f32,
    min_z: f32, max_z: f32,
}

impl Building {
    const fn empty() -> Self {
        Self { id: 0, cx: 0.0, cz: 0.0, min_x: 0.0, max_x: 0.0, max_y: 0.0, min_z: 0.0, max_z: 0.0 }
    }
}

#[derive(Clone, Copy)]
struct Particle {
    x: f32, y: f32, z: f32,
    vx: f32, vy: f32, vz: f32,
    life: f32, max_life: f32, size: f32,
    r: f32, g: f32, b: f32, a: f32,
}

impl Particle {
    const fn empty() -> Self {
        Self { x: 0.0, y: 0.0, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, life: 0.0, max_life: 1.0, size: 0.16, r: 1.0, g: 1.0, b: 1.0, a: 1.0 }
    }
}

#[derive(Clone, Copy)]
struct Debris {
    x: f32, y: f32, z: f32,
    vx: f32, vy: f32, vz: f32,
    rx: f32, ry: f32, vrx: f32, vry: f32,
    sx: f32, sy: f32, sz: f32,
    life: f32,
    r: f32, g: f32, b: f32,
}

impl Debris {
    const fn empty() -> Self {
        Self { x: 0.0, y: 0.0, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, rx: 0.0, ry: 0.0, vrx: 0.0, vry: 0.0, sx: 0.3, sy: 0.15, sz: 0.3, life: 0.0, r: 0.8, g: 0.2, b: 0.2 }
    }
}

struct Engine {
    rng: u32,
    bld_count: usize,
    buildings: [Building; MAX_BUILDINGS],
    part_count: usize,
    particles: [Particle; MAX_PARTICLES],
    debris_count: usize,
    debris: [Debris; MAX_DEBRIS],
    part_out: [f32; MAX_PARTICLES * 8],
    part_live: usize,
    // debris_out: [x, y, z, rx, ry, sx, sy, sz, r, g, b] * live_debris
    debris_out: [f32; MAX_DEBRIS * 11],
    debris_live: usize,
    mat_pool: [f32; MAX_MATRICES * 16],
    // Raycast hit result: [t, nx, ny, nz, x, y, z, bld_id]
    ray_out: [f32; 8],
    // Best web anchor result: [found, x, y, z, nx, nz, bld_id, score]
    anchor_out: [f32; 8],
    // Viscoelastic rope acceleration output: [ax, ay, az, tension_norm]
    web_out: [f32; 4],
}

impl Engine {
    const fn new() -> Self {
        Self {
            rng: 0x2004_0628,
            bld_count: 0,
            buildings: [Building::empty(); MAX_BUILDINGS],
            part_count: 0,
            particles: [Particle::empty(); MAX_PARTICLES],
            debris_count: 0,
            debris: [Debris::empty(); MAX_DEBRIS],
            part_out: [0.0; MAX_PARTICLES * 8],
            part_live: 0,
            debris_out: [0.0; MAX_DEBRIS * 11],
            debris_live: 0,
            mat_pool: [0.0; MAX_MATRICES * 16],
            ray_out: [-1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0],
            anchor_out: [0.0; 8],
            web_out: [0.0; 4],
        }
    }

    #[inline]
    fn rand_f32(&mut self) -> f32 {
        let mut x = self.rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng = x;
        (x as f32) * (1.0 / 4294967296.0)
    }
}

static mut ENGINE: Engine = Engine::new();

#[inline]
fn clamp_f32(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo { lo } else if v > hi { hi } else { v }
}

#[no_mangle]
pub extern "C" fn wasm_version() -> u32 { 100 }

#[no_mangle]
pub extern "C" fn reset_city() {
    unsafe {
        ENGINE.bld_count = 0;
        ENGINE.part_count = 0;
        ENGINE.debris_count = 0;
        ENGINE.part_live = 0;
        ENGINE.debris_live = 0;
    }
}

#[no_mangle]
pub extern "C" fn push_building(id: i32, cx: f32, cz: f32, min_x: f32, max_x: f32, max_y: f32, min_z: f32, max_z: f32) -> i32 {
    unsafe {
        if ENGINE.bld_count >= MAX_BUILDINGS { return -1; }
        let idx = ENGINE.bld_count;
        ENGINE.buildings[idx] = Building { id, cx, cz, min_x, max_x, max_y, min_z, max_z };
        ENGINE.bld_count += 1;
        idx as i32
    }
}

#[no_mangle]
pub extern "C" fn surface_below(x: f32, z: f32, max_y: f32) -> f32 {
    unsafe {
        let mut best_y = 0.0_f32;
        let limit = max_y + 0.55;
        for i in 0..ENGINE.bld_count {
            let b = &ENGINE.buildings[i];
            if x >= b.min_x - 0.15 && x <= b.max_x + 0.15 && z >= b.min_z - 0.15 && z <= b.max_z + 0.15 {
                if b.max_y <= limit && b.max_y > best_y {
                    best_y = b.max_y;
                }
            }
        }
        best_y
    }
}

#[no_mangle]
pub extern "C" fn raycast_city(ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, max_dist: f32) -> f32 {
    unsafe {
        let mut best_t = max_dist;
        let mut hit = false;
        let mut nx = 0.0_f32;
        let mut ny = 1.0_f32;
        let mut nz = 0.0_f32;
        let mut best_id = -1.0_f32;

        if dy < -1e-5 && oy >= 0.0 {
            let t = -oy / dy;
            if t >= 0.0 && t < best_t {
                best_t = t;
                hit = true;
                nx = 0.0; ny = 1.0; nz = 0.0;
                best_id = -1.0;
            }
        }

        let inv_x = if dx.abs() > 1e-8 { 1.0 / dx } else { 1e9 };
        let inv_y = if dy.abs() > 1e-8 { 1.0 / dy } else { 1e9 };
        let inv_z = if dz.abs() > 1e-8 { 1.0 / dz } else { 1e9 };

        for i in 0..ENGINE.bld_count {
            let b = &ENGINE.buildings[i];
            let (tx1, tx2) = ((b.min_x - ox) * inv_x, (b.max_x - ox) * inv_x);
            let (ty1, ty2) = ((0.0 - oy) * inv_y, (b.max_y - oy) * inv_y);
            let (tz1, tz2) = ((b.min_z - oz) * inv_z, (b.max_z - oz) * inv_z);

            let tmin_x = tx1.min(tx2); let tmax_x = tx1.max(tx2);
            let tmin_y = ty1.min(ty2); let tmax_y = ty1.max(ty2);
            let tmin_z = tz1.min(tz2); let tmax_z = tz1.max(tz2);

            let t_enter = tmin_x.max(tmin_y).max(tmin_z);
            let t_exit = tmax_x.min(tmax_y).min(tmax_z);

            if t_exit >= 0.0 && t_enter <= t_exit && t_enter >= 0.0 && t_enter < best_t {
                best_t = t_enter;
                hit = true;
                best_id = b.id as f32;
                if t_enter == tmin_x {
                    nx = if dx > 0.0 { -1.0 } else { 1.0 }; ny = 0.0; nz = 0.0;
                } else if t_enter == tmin_y {
                    nx = 0.0; ny = if dy > 0.0 { -1.0 } else { 1.0 }; nz = 0.0;
                } else {
                    nx = 0.0; ny = 0.0; nz = if dz > 0.0 { -1.0 } else { 1.0 };
                }
            }
        }

        if hit {
            ENGINE.ray_out[0] = best_t;
            ENGINE.ray_out[1] = nx;
            ENGINE.ray_out[2] = ny;
            ENGINE.ray_out[3] = nz;
            ENGINE.ray_out[4] = ox + dx * best_t;
            ENGINE.ray_out[5] = oy + dy * best_t;
            ENGINE.ray_out[6] = oz + dz * best_t;
            ENGINE.ray_out[7] = best_id;
            best_t
        } else {
            ENGINE.ray_out[0] = -1.0;
            -1.0
        }
    }
}

#[no_mangle]
pub extern "C" fn ray_out_ptr() -> *const f32 { unsafe { ENGINE.ray_out.as_ptr() } }

/// Evaluates skyscraper upper-facade & rooftop corner web anchors in pure Rust (zero JS GC!).
#[no_mangle]
pub extern "C" fn find_best_building_anchor(
    px: f32, py: f32, pz: f32,
    fwd_x: f32, fwd_z: f32,
    side_pref: f32,
    exclude_bld_id: i32,
) -> i32 {
    unsafe {
        let right_x = -fwd_z;
        let right_z = fwd_x;
        let mut best_score = -1.0e9_f32;
        let mut found = 0i32;

        for i in 0..ENGINE.bld_count {
            let b = &ENGINE.buildings[i];
            if b.id == exclude_bld_id || b.max_y < py + 3.0 { continue; }
            let dx_c = b.cx - px;
            let dz_c = b.cz - pz;
            if dx_c * dx_c + dz_c * dz_c > 78.0 * 78.0 { continue; }

            let ay = clamp_f32(py + 16.0, 9.0, b.max_y - 0.8);
            let corners = [
                (b.min_x, b.min_z, -0.707_f32, -0.707_f32),
                (b.max_x, b.min_z,  0.707_f32, -0.707_f32),
                (b.min_x, b.max_z, -0.707_f32,  0.707_f32),
                (b.max_x, b.max_z,  0.707_f32,  0.707_f32),
            ];
            for (cx, cz, nx, nz) in corners {
                let vx = cx - px;
                let vy = ay - py;
                let vz = cz - pz;
                let d3 = (vx * vx + vy * vy + vz * vz).sqrt();
                if d3 < 7.0 || d3 > 58.0 || vy < 3.0 { continue; }
                let hdist = (vx * vx + vz * vz).sqrt().max(0.001);
                let align = (vx * fwd_x + vz * fwd_z) / hdist;
                if align < 0.12 { continue; }
                let lat = (vx * right_x + vz * right_z) / hdist;
                let side_bonus = if side_pref != 0.0 { lat * side_pref * 18.0 } else { -lat.abs() * 6.0 };
                let ideal_d = 26.0;
                let score = align * 48.0 + (vy / d3) * 24.0 - (d3 - ideal_d).abs() * 0.75 + side_bonus;
                if score > best_score {
                    best_score = score;
                    found = 1;
                    ENGINE.anchor_out[0] = 1.0;
                    ENGINE.anchor_out[1] = cx;
                    ENGINE.anchor_out[2] = ay;
                    ENGINE.anchor_out[3] = cz;
                    ENGINE.anchor_out[4] = nx;
                    ENGINE.anchor_out[5] = nz;
                    ENGINE.anchor_out[6] = b.id as f32;
                    ENGINE.anchor_out[7] = score;
                }
            }
        }
        if found == 0 {
            ENGINE.anchor_out[0] = 0.0;
        }
        found
    }
}

#[no_mangle]
pub extern "C" fn anchor_out_ptr() -> *const f32 { unsafe { ENGINE.anchor_out.as_ptr() } }

/// Viscoelastic web-strand spring-damper solver (k = 32.0, c = 4.2).
#[no_mangle]
pub extern "C" fn solve_viscoelastic_web(
    px: f32, py: f32, pz: f32,
    vx: f32, vy: f32, vz: f32,
    ax: f32, ay: f32, az: f32,
    rest_len: f32,
    stiffness: f32,
    damping: f32,
) -> *const f32 {
    let rx = px - ax;
    let ry = py - ay;
    let rz = pz - az;
    let dist = (rx * rx + ry * ry + rz * rz).sqrt().max(0.001);
    let stretch = dist - rest_len;
    unsafe {
        if stretch > 0.0 {
            let ux = rx / dist;
            let uy = ry / dist;
            let uz = rz / dist;
            let v_rad = vx * ux + vy * uy + vz * uz;
            let pull = (stiffness * stretch + damping * v_rad.max(0.0)).min(95.0);
            ENGINE.web_out[0] = -ux * pull;
            ENGINE.web_out[1] = -uy * pull;
            ENGINE.web_out[2] = -uz * pull;
            ENGINE.web_out[3] = clamp_f32(stretch / 3.5, 0.0, 1.0);
        } else {
            ENGINE.web_out[0] = 0.0;
            ENGINE.web_out[1] = 0.0;
            ENGINE.web_out[2] = 0.0;
            ENGINE.web_out[3] = 0.0;
        }
        ENGINE.web_out.as_ptr()
    }
}

#[no_mangle]
pub extern "C" fn cull_entity(
    ex: f32, ez: f32,
    cam_x: f32, cam_z: f32,
    cam_fx: f32, cam_fz: f32,
    max_dist: f32, detail_dist: f32,
) -> i32 {
    let dx = ex - cam_x;
    let dz = ez - cam_z;
    let d2 = dx * dx + dz * dz;
    if d2 > max_dist * max_dist { return 0; }
    if d2 > 225.0 {
        let fwd = dx * cam_fx + dz * cam_fz;
        if fwd < -14.0 { return 0; }
    }
    if d2 <= detail_dist * detail_dist { 2 } else { 1 }
}

#[no_mangle]
pub extern "C" fn spawn_particles(
    x: f32, y: f32, z: f32,
    count: u32,
    r: f32, g: f32, b: f32, a: f32,
    speed: f32, size: f32, life: f32,
    max_cap: u32,
) {
    unsafe {
        let cap = (max_cap as usize).min(MAX_PARTICLES);
        for _ in 0..count {
            let slot = if ENGINE.part_count < cap {
                let s = ENGINE.part_count;
                ENGINE.part_count += 1;
                s
            } else if cap > 0 {
                (ENGINE.rand_f32() * (cap as f32)) as usize % cap
            } else {
                return;
            };
            let ang = ENGINE.rand_f32() * std::f32::consts::TAU;
            let elev = (ENGINE.rand_f32() - 0.25) * std::f32::consts::PI;
            let sp = speed * (0.4 + ENGINE.rand_f32() * 0.8);
            let ce = elev.cos();
            ENGINE.particles[slot] = Particle {
                x, y, z,
                vx: ang.cos() * ce * sp,
                vy: elev.sin() * sp + 1.5,
                vz: ang.sin() * ce * sp,
                life, max_life: life.max(0.05), size,
                r, g, b, a,
            };
        }
    }
}

#[no_mangle]
pub extern "C" fn spawn_debris(
    x: f32, y: f32, z: f32,
    fx: f32, fz: f32,
    br: f32, bg: f32, bb: f32,
    count: u32,
    max_cap: u32,
) {
    unsafe {
        let cap = (max_cap as usize).min(MAX_DEBRIS);
        for i in 0..count {
            let slot = if ENGINE.debris_count < cap {
                let s = ENGINE.debris_count;
                ENGINE.debris_count += 1;
                s
            } else if cap > 0 {
                (ENGINE.rand_f32() * (cap as f32)) as usize % cap
            } else {
                return;
            };
            let spread = (ENGINE.rand_f32() - 0.5) * 10.0;
            let is_glass = i % 3 == 0;
            let is_tire = i == 0 || i == 1;
            let (r, g, b) = if is_tire { (0.14, 0.15, 0.18) } else if is_glass { (0.76, 0.92, 1.0) } else { (br, bg, bb) };
            ENGINE.debris[slot] = Debris {
                x: x + (ENGINE.rand_f32() - 0.5) * 1.4,
                y: y + ENGINE.rand_f32() * 0.8,
                z: z + (ENGINE.rand_f32() - 0.5) * 1.4,
                vx: -fx * (4.0 + ENGINE.rand_f32() * 8.0) + fz * spread,
                vy: 5.5 + ENGINE.rand_f32() * 8.5,
                vz: -fz * (4.0 + ENGINE.rand_f32() * 8.0) - fx * spread,
                rx: ENGINE.rand_f32() * 6.0,
                ry: ENGINE.rand_f32() * 6.0,
                vrx: (ENGINE.rand_f32() - 0.5) * 14.0,
                vry: (ENGINE.rand_f32() - 0.5) * 14.0,
                sx: if is_tire { 0.55 } else if is_glass { 0.24 } else { 0.35 + ENGINE.rand_f32() * 0.32 },
                sy: if is_tire { 0.22 } else { 0.08 + ENGINE.rand_f32() * 0.14 },
                sz: if is_tire { 0.55 } else { 0.28 + ENGINE.rand_f32() * 0.28 },
                life: 3.2 + ENGINE.rand_f32() * 1.6,
                r, g, b,
            };
        }
    }
}

#[no_mangle]
pub extern "C" fn step_vfx(dt: f32, cam_x: f32, cam_z: f32, cam_fx: f32, cam_fz: f32, max_dist: f32) {
    unsafe {
        let mut p_out = 0usize;
        let mut i = 0usize;
        while i < ENGINE.part_count {
            let mut p = ENGINE.particles[i];
            p.life -= dt;
            if p.life <= 0.0 {
                ENGINE.part_count -= 1;
                ENGINE.particles[i] = ENGINE.particles[ENGINE.part_count];
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            ENGINE.particles[i] = p;

            if cull_entity(p.x, p.z, cam_x, cam_z, cam_fx, cam_fz, max_dist, max_dist) > 0 {
                let t = p.life / p.max_life;
                let base = p_out * 8;
                ENGINE.part_out[base] = p.x;
                ENGINE.part_out[base + 1] = p.y;
                ENGINE.part_out[base + 2] = p.z;
                ENGINE.part_out[base + 3] = p.size * (0.4 + t * 0.8);
                ENGINE.part_out[base + 4] = p.r;
                ENGINE.part_out[base + 5] = p.g;
                ENGINE.part_out[base + 6] = p.b;
                ENGINE.part_out[base + 7] = p.a * t;
                p_out += 1;
            }
            i += 1;
        }
        ENGINE.part_live = p_out;

        let mut d_out = 0usize;
        let mut j = 0usize;
        while j < ENGINE.debris_count {
            let mut d = ENGINE.debris[j];
            d.life -= dt;
            if d.life <= 0.0 {
                ENGINE.debris_count -= 1;
                ENGINE.debris[j] = ENGINE.debris[ENGINE.debris_count];
                continue;
            }
            d.vy -= 24.0 * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.z += d.vz * dt;
            if d.y < 0.08 {
                d.y = 0.08;
                d.vy = if d.vy.abs() > 1.8 { -d.vy * 0.42 } else { 0.0 };
                d.vx *= 0.72; d.vz *= 0.72;
                d.vrx *= 0.6; d.vry *= 0.6;
            }
            d.rx += d.vrx * dt;
            d.ry += d.vry * dt;
            ENGINE.debris[j] = d;

            if cull_entity(d.x, d.z, cam_x, cam_z, cam_fx, cam_fz, max_dist, max_dist) > 0 {
                let base = d_out * 11;
                ENGINE.debris_out[base] = d.x;
                ENGINE.debris_out[base + 1] = d.y;
                ENGINE.debris_out[base + 2] = d.z;
                ENGINE.debris_out[base + 3] = d.rx;
                ENGINE.debris_out[base + 4] = d.ry;
                ENGINE.debris_out[base + 5] = d.sx;
                ENGINE.debris_out[base + 6] = d.sy;
                ENGINE.debris_out[base + 7] = d.sz;
                ENGINE.debris_out[base + 8] = d.r;
                ENGINE.debris_out[base + 9] = d.g;
                ENGINE.debris_out[base + 10] = d.b;
                d_out += 1;
            }
            j += 1;
        }
        ENGINE.debris_live = d_out;
    }
}

#[no_mangle]
pub extern "C" fn part_out_ptr() -> *const f32 { unsafe { ENGINE.part_out.as_ptr() } }

#[no_mangle]
pub extern "C" fn part_live_count() -> u32 { unsafe { ENGINE.part_live as u32 } }

#[no_mangle]
pub extern "C" fn debris_out_ptr() -> *const f32 { unsafe { ENGINE.debris_out.as_ptr() } }

#[no_mangle]
pub extern "C" fn debris_live_count() -> u32 { unsafe { ENGINE.debris_live as u32 } }

#[no_mangle]
pub extern "C" fn mat_pool_ptr() -> *const f32 { unsafe { ENGINE.mat_pool.as_ptr() } }

#[no_mangle]
pub extern "C" fn write_trs(slot: u32, tx: f32, ty: f32, tz: f32, rx: f32, ry: f32, rz: f32, sx: f32, sy: f32, sz: f32) -> i32 {
    let idx = slot as usize;
    if idx >= MAX_MATRICES { return -1; }
    let (srx, crx) = rx.sin_cos();
    let (sry, cry) = ry.sin_cos();
    let (srz, crz) = rz.sin_cos();

    let r00 = cry * crz + sry * srx * srz;
    let r01 = crx * srz;
    let r02 = -sry * crz + cry * srx * srz;

    let r10 = -cry * srz + sry * srx * crz;
    let r11 = crx * crz;
    let r12 = sry * srz + cry * srx * crz;

    let r20 = sry * crx;
    let r21 = -srx;
    let r22 = cry * crx;

    let base = idx * 16;
    unsafe {
        let m = &mut ENGINE.mat_pool;
        m[base]      = r00 * sx; m[base + 1]  = r01 * sx; m[base + 2]  = r02 * sx; m[base + 3]  = 0.0;
        m[base + 4]  = r10 * sy; m[base + 5]  = r11 * sy; m[base + 6]  = r12 * sy; m[base + 7]  = 0.0;
        m[base + 8]  = r20 * sz; m[base + 9]  = r21 * sz; m[base + 10] = r22 * sz; m[base + 11] = 0.0;
        m[base + 12] = tx;       m[base + 13] = ty;       m[base + 14] = tz;       m[base + 15] = 1.0;
    }
    base as i32
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn test_corner_web_anchor_and_viscoelastic_solver() {
        let _g = TEST_LOCK.lock().unwrap();
        reset_city();
        push_building(7, 14.0, -24.0, 6.0, 22.0, 46.0, -32.0, -16.0);
        let ok = find_best_building_anchor(0.0, 8.0, 0.0, 0.0, -1.0, 0.0, -1);
        assert_eq!(ok, 1, "Should locate forward-right skyscraper corner web anchor");
        unsafe {
            assert_eq!(ENGINE.anchor_out[6], 7.0);
            assert!(ENGINE.anchor_out[2] > 10.0, "Anchor height must be elevated above player");
        }

        let ptr = solve_viscoelastic_web(0.0, 5.0, 0.0, 0.0, -10.0, 0.0, 0.0, 25.0, 0.0, 18.0, 32.0, 4.2);
        let out = unsafe { std::slice::from_raw_parts(ptr, 4) };
        assert!(out[1] > 50.0, "Stretched viscoelastic web must pull strongly upward (ay={})", out[1]);
        assert!(out[3] > 0.5, "Tension norm should register stretch");
    }

    #[test]
    fn test_particles_debris_and_culling() {
        let _g = TEST_LOCK.lock().unwrap();
        reset_city();
        spawn_particles(0.0, 2.0, -12.0, 90, 0.46, 1.0, 0.14, 1.0, 8.0, 0.2, 0.5, 48);
        spawn_debris(0.0, 1.0, -12.0, 0.0, -1.0, 0.9, 0.2, 0.2, 40, 20);
        step_vfx(0.016, 0.0, 0.0, 0.0, -1.0, 115.0);
        assert!(part_live_count() <= 48 && part_live_count() > 0);
        assert!(debris_live_count() <= 20 && debris_live_count() > 0);
        assert_eq!(cull_entity(0.0, 35.0, 0.0, 0.0, 0.0, -1.0, 115.0, 42.0), 0);
    }
}
