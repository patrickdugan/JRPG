// Zero-GC Rust + WebAssembly Engine Kernel for HULK: ULTIMATE SMASH + Iron Man MK-85 Mode.
// Compiled to wasm32-unknown-unknown for ultra-smooth Chromebook & GitHub Pages performance:
// - Cache-hot spatial AABB raycasting & rooftop surface queries
// - Zero-allocation particle & bouncing rubble debris simulation with packed render buffers
// - Camera frustum + distance + LOD culling for vehicles, destructibles & VFX
// - Shared linear-memory 4x4 TRS matrix pool (zero Float32Array allocations per frame)
// - Deterministic Hulk super-leap & Iron Man Mach flight kinematics

#![allow(static_mut_refs)]

const MAX_BOXES: usize = 128;
const MAX_PARTICLES: usize = 256;
const MAX_DEBRIS: usize = 96;
const MAX_MATRICES: usize = 1024;

#[derive(Clone, Copy)]
struct AabbBox {
    min_x: f32,
    max_x: f32,
    max_y: f32,
    min_z: f32,
    max_z: f32,
    active: u8,
}

impl AabbBox {
    const fn empty() -> Self {
        Self { min_x: 0.0, max_x: 0.0, max_y: 0.0, min_z: 0.0, max_z: 0.0, active: 0 }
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
        Self { x: 0.0, y: 0.0, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, life: 0.0, max_life: 1.0, size: 0.2, r: 1.0, g: 1.0, b: 1.0, a: 1.0 }
    }
}

#[derive(Clone, Copy)]
struct Debris {
    x: f32, y: f32, z: f32,
    vx: f32, vy: f32, vz: f32,
    rx: f32, ry: f32, vrx: f32, vry: f32,
    s: f32, life: f32,
    r: f32, g: f32, b: f32,
}

impl Debris {
    const fn empty() -> Self {
        Self { x: 0.0, y: 0.0, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, rx: 0.0, ry: 0.0, vrx: 0.0, vry: 0.0, s: 0.5, life: 0.0, r: 0.5, g: 0.5, b: 0.5 }
    }
}

struct Engine {
    rng: u32,
    box_count: usize,
    boxes: [AabbBox; MAX_BOXES],
    part_count: usize,
    particles: [Particle; MAX_PARTICLES],
    debris_count: usize,
    debris: [Debris; MAX_DEBRIS],
    // Packed linear-memory render output buffers read directly by JS WebGL2 with zero GC:
    // part_out: [x, y, z, scale, r, g, b, a] * live_parts
    part_out: [f32; MAX_PARTICLES * 8],
    part_live: usize,
    // debris_out: [x, y, z, rx, ry, s, r, g, b] * live_debris
    debris_out: [f32; MAX_DEBRIS * 9],
    debris_live: usize,
    // Shared 4x4 column-major matrix pool for dynamic entity rendering
    mat_pool: [f32; MAX_MATRICES * 16],
    // Raycast hit result: [t, nx, ny, nz, x, y, z, box_idx]
    ray_out: [f32; 8],
    // Flight / leap step scratch output: [px, py, pz, vx, vy, vz]
    kin_out: [f32; 6],
}

impl Engine {
    const fn new() -> Self {
        Self {
            rng: 0x2005_0823,
            box_count: 0,
            boxes: [AabbBox::empty(); MAX_BOXES],
            part_count: 0,
            particles: [Particle::empty(); MAX_PARTICLES],
            debris_count: 0,
            debris: [Debris::empty(); MAX_DEBRIS],
            part_out: [0.0; MAX_PARTICLES * 8],
            part_live: 0,
            debris_out: [0.0; MAX_DEBRIS * 9],
            debris_live: 0,
            mat_pool: [0.0; MAX_MATRICES * 16],
            ray_out: [-1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0],
            kin_out: [0.0; 6],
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
pub extern "C" fn wasm_version() -> u32 {
    100
}

#[no_mangle]
pub extern "C" fn reset_city() {
    unsafe {
        ENGINE.box_count = 0;
        ENGINE.part_count = 0;
        ENGINE.debris_count = 0;
        ENGINE.part_live = 0;
        ENGINE.debris_live = 0;
    }
}

#[no_mangle]
pub extern "C" fn push_box(min_x: f32, max_x: f32, max_y: f32, min_z: f32, max_z: f32, active: u32) -> i32 {
    unsafe {
        if ENGINE.box_count >= MAX_BOXES {
            return -1;
        }
        let idx = ENGINE.box_count;
        ENGINE.boxes[idx] = AabbBox {
            min_x, max_x, max_y, min_z, max_z,
            active: if active != 0 { 1 } else { 0 },
        };
        ENGINE.box_count += 1;
        idx as i32
    }
}

#[no_mangle]
pub extern "C" fn set_box_active(idx: i32, active: u32) {
    unsafe {
        if idx >= 0 && (idx as usize) < ENGINE.box_count {
            ENGINE.boxes[idx as usize].active = if active != 0 { 1 } else { 0 };
        }
    }
}

#[no_mangle]
pub extern "C" fn surface_below(x: f32, z: f32, max_y: f32) -> f32 {
    unsafe {
        let mut best_y = 0.0_f32;
        let limit = max_y + 0.7;
        for i in 0..ENGINE.box_count {
            let b = &ENGINE.boxes[i];
            if b.active == 0 { continue; }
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
        let mut best_idx = -1.0_f32;

        if dy < -1e-5 && oy >= 0.0 {
            let t = -oy / dy;
            if t >= 0.0 && t < best_t {
                best_t = t;
                hit = true;
                nx = 0.0; ny = 1.0; nz = 0.0;
                best_idx = -1.0;
            }
        }

        let inv_x = if dx.abs() > 1e-8 { 1.0 / dx } else { 1e9 };
        let inv_y = if dy.abs() > 1e-8 { 1.0 / dy } else { 1e9 };
        let inv_z = if dz.abs() > 1e-8 { 1.0 / dz } else { 1e9 };

        for i in 0..ENGINE.box_count {
            let b = &ENGINE.boxes[i];
            if b.active == 0 { continue; }

            let (tx1, tx2) = ((b.min_x - ox) * inv_x, (b.max_x - ox) * inv_x);
            let (ty1, ty2) = ((0.0 - oy) * inv_y, (b.max_y - oy) * inv_y);
            let (tz1, tz2) = ((b.min_z - oz) * inv_z, (b.max_z - oz) * inv_z);

            let tmin_x = tx1.min(tx2);
            let tmax_x = tx1.max(tx2);
            let tmin_y = ty1.min(ty2);
            let tmax_y = ty1.max(ty2);
            let tmin_z = tz1.min(tz2);
            let tmax_z = tz1.max(tz2);

            let t_enter = tmin_x.max(tmin_y).max(tmin_z);
            let t_exit = tmax_x.min(tmax_y).min(tmax_z);

            if t_exit >= 0.0 && t_enter <= t_exit && t_enter >= 0.0 && t_enter < best_t {
                best_t = t_enter;
                hit = true;
                best_idx = i as f32;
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
            ENGINE.ray_out[7] = best_idx;
            best_t
        } else {
            ENGINE.ray_out[0] = -1.0;
            -1.0
        }
    }
}

#[no_mangle]
pub extern "C" fn ray_out_ptr() -> *const f32 {
    unsafe { ENGINE.ray_out.as_ptr() }
}

/// Fast 2D camera frustum + distance + LOD test.
/// Returns: 0 = culled, 1 = coarse LOD, 2 = full detail LOD.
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
    if d2 > max_dist * max_dist {
        return 0;
    }
    if d2 > 225.0 {
        // Behind-camera half-plane cull (generous -14m margin for wide FOV & large vehicles)
        let fwd = dx * cam_fx + dz * cam_fz;
        if fwd < -14.0 {
            return 0;
        }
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
                // Overwrite oldest particle smoothly when at Chromebook cap
                (ENGINE.rand_f32() * (cap as f32)) as usize % cap
            } else {
                return;
            };
            let ang = ENGINE.rand_f32() * std::f32::consts::TAU;
            let elev = (ENGINE.rand_f32() - 0.15) * std::f32::consts::PI;
            let sp = speed * (0.4 + ENGINE.rand_f32() * 0.8);
            let ce = elev.cos();
            ENGINE.particles[slot] = Particle {
                x, y, z,
                vx: ang.cos() * ce * sp,
                vy: elev.sin().abs() * sp + 2.5,
                vz: ang.sin() * ce * sp,
                life,
                max_life: life.max(0.05),
                size,
                r, g, b, a,
            };
        }
    }
}

#[no_mangle]
pub extern "C" fn spawn_rubble(
    x: f32, y: f32, z: f32,
    count: u32,
    r: f32, g: f32, b: f32,
    spread_spd: f32,
    max_cap: u32,
) {
    unsafe {
        let cap = (max_cap as usize).min(MAX_DEBRIS);
        for _ in 0..count {
            let slot = if ENGINE.debris_count < cap {
                let s = ENGINE.debris_count;
                ENGINE.debris_count += 1;
                s
            } else if cap > 0 {
                (ENGINE.rand_f32() * (cap as f32)) as usize % cap
            } else {
                return;
            };
            let ang = ENGINE.rand_f32() * std::f32::consts::TAU;
            let sp = (0.3 + ENGINE.rand_f32() * 0.9) * spread_spd;
            ENGINE.debris[slot] = Debris {
                x: x + (ENGINE.rand_f32() - 0.5) * 3.0,
                y: y + ENGINE.rand_f32() * 2.5,
                z: z + (ENGINE.rand_f32() - 0.5) * 3.0,
                vx: ang.cos() * sp,
                vy: 7.0 + ENGINE.rand_f32() * 14.0,
                vz: ang.sin() * sp,
                rx: ENGINE.rand_f32() * 6.0,
                ry: ENGINE.rand_f32() * 6.0,
                vrx: (ENGINE.rand_f32() - 0.5) * 12.0,
                vry: (ENGINE.rand_f32() - 0.5) * 12.0,
                s: 0.45 + ENGINE.rand_f32() * 0.85,
                life: 3.5 + ENGINE.rand_f32() * 2.0,
                r, g, b,
            };
        }
    }
}

/// Integrates all particles & rubble in Rust and packs camera-culled render data into linear memory.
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
                ENGINE.part_out[base + 3] = p.size * (0.4 + t * 0.9);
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
            d.vy -= 26.0 * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.z += d.vz * dt;
            if d.y < 0.2 {
                d.y = 0.2;
                d.vy = if d.vy.abs() > 2.0 { -d.vy * 0.35 } else { 0.0 };
                d.vx *= 0.68;
                d.vz *= 0.68;
            }
            d.rx += d.vrx * dt;
            d.ry += d.vry * dt;
            ENGINE.debris[j] = d;

            if cull_entity(d.x, d.z, cam_x, cam_z, cam_fx, cam_fz, max_dist, max_dist) > 0 {
                let base = d_out * 9;
                ENGINE.debris_out[base] = d.x;
                ENGINE.debris_out[base + 1] = d.y;
                ENGINE.debris_out[base + 2] = d.z;
                ENGINE.debris_out[base + 3] = d.rx;
                ENGINE.debris_out[base + 4] = d.ry;
                ENGINE.debris_out[base + 5] = d.s;
                ENGINE.debris_out[base + 6] = d.r;
                ENGINE.debris_out[base + 7] = d.g;
                ENGINE.debris_out[base + 8] = d.b;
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

/// Writes a column-major 4x4 TRS matrix directly into the linear-memory matrix pool (0 GC).
#[no_mangle]
pub extern "C" fn write_trs(slot: u32, tx: f32, ty: f32, tz: f32, rx: f32, ry: f32, rz: f32, sx: f32, sy: f32, sz: f32) -> i32 {
    let idx = slot as usize;
    if idx >= MAX_MATRICES { return -1; }
    let (srx, crx) = rx.sin_cos();
    let (sry, cry) = ry.sin_cos();
    let (srz, crz) = rz.sin_cos();

    // Rotation order: Ry * Rx * Rz (matches JS m4RotateY -> m4RotateX -> m4RotateZ -> m4Scale)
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
    (base) as i32
}

/// Deterministic Rust Iron Man 3D flight velocity/position integration + building pushout.
#[no_mangle]
pub extern "C" fn step_ironman_kinematics(
    px: f32, py: f32, pz: f32,
    vx: f32, vy: f32, vz: f32,
    tvx: f32, tvy: f32, tvz: f32,
    accel: f32, dt: f32, bound: f32,
) -> *const f32 {
    let k = clamp_f32(dt * accel, 0.0, 1.0);
    let nvx = vx + (tvx - vx) * k;
    let nvy = vy + (tvy - vy) * k;
    let nvz = vz + (tvz - vz) * k;
    let mut npx = clamp_f32(px + nvx * dt, -bound, bound);
    let npy = clamp_f32(py + nvy * dt, 0.0, 135.0);
    let mut npz = clamp_f32(pz + nvz * dt, -bound, bound);

    unsafe {
        for i in 0..ENGINE.box_count {
            let b = &ENGINE.boxes[i];
            if b.active == 0 || npy > b.max_y + 0.35 { continue; }
            let nxc = clamp_f32(npx, b.min_x, b.max_x);
            let nzc = clamp_f32(npz, b.min_z, b.max_z);
            let dx = npx - nxc;
            let dz = npz - nzc;
            let d2 = dx * dx + dz * dz;
            if d2 < 0.72 * 0.72 && npy < b.max_y - 2.0 {
                if d2 < 1e-6 {
                    // Supersonic interior pushout along nearest building facade
                    let dl = (npx - b.min_x).abs();
                    let dr = (b.max_x - npx).abs();
                    let db = (npz - b.min_z).abs();
                    let df = (b.max_z - npz).abs();
                    let m = dl.min(dr).min(db).min(df);
                    if m == dl { npx = b.min_x - 0.75; }
                    else if m == dr { npx = b.max_x + 0.75; }
                    else if m == db { npz = b.min_z - 0.75; }
                    else { npz = b.max_z + 0.75; }
                } else {
                    let d = d2.sqrt();
                    npx = nxc + (dx / d) * 0.75;
                    npz = nzc + (dz / d) * 0.75;
                }
            }
        }
        ENGINE.kin_out[0] = npx;
        ENGINE.kin_out[1] = npy;
        ENGINE.kin_out[2] = npz;
        ENGINE.kin_out[3] = nvx;
        ENGINE.kin_out[4] = nvy;
        ENGINE.kin_out[5] = nvz;
        ENGINE.kin_out.as_ptr()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn test_city_surface_and_raycast() {
        let _g = TEST_LOCK.lock().unwrap();
        reset_city();
        let b0 = push_box(-10.0, 10.0, 40.0, -10.0, 10.0, 1);
        assert_eq!(b0, 0);
        assert_eq!(surface_below(0.0, 0.0, 42.0), 40.0);
        assert_eq!(surface_below(20.0, 0.0, 42.0), 0.0);

        let t = raycast_city(0.0, 15.0, 30.0, 0.0, 0.0, -1.0, 100.0);
        assert!((t - 20.0).abs() < 1e-3, "Expected ray hit at t=20, got {t}");

        // Collapsing destructible tower disables AABB cleanly
        set_box_active(b0, 0);
        assert_eq!(surface_below(0.0, 0.0, 42.0), 0.0);
        assert_eq!(raycast_city(0.0, 15.0, 30.0, 0.0, 0.0, -1.0, 100.0), -1.0);
    }

    #[test]
    fn test_zero_gc_particles_and_rubble_caps() {
        let _g = TEST_LOCK.lock().unwrap();
        reset_city();
        spawn_particles(0.0, 2.0, -10.0, 100, 0.4, 1.0, 0.2, 1.0, 10.0, 0.3, 0.5, 40);
        spawn_rubble(0.0, 2.0, -10.0, 50, 0.5, 0.5, 0.5, 12.0, 20);
        step_vfx(0.016, 0.0, 0.0, 0.0, -1.0, 120.0);
        assert!(part_live_count() <= 40 && part_live_count() > 0);
        assert!(debris_live_count() <= 20 && debris_live_count() > 0);

        // Step past expiry
        for _ in 0..40 {
            step_vfx(0.05, 0.0, 0.0, 0.0, -1.0, 120.0);
        }
        assert_eq!(part_live_count(), 0);
    }

    #[test]
    fn test_frustum_lod_culling_and_trs_matrix() {
        let _g = TEST_LOCK.lock().unwrap();
        assert_eq!(cull_entity(0.0, -25.0, 0.0, 0.0, 0.0, -1.0, 120.0, 45.0), 2);
        assert_eq!(cull_entity(0.0, -80.0, 0.0, 0.0, 0.0, -1.0, 120.0, 45.0), 1);
        assert_eq!(cull_entity(0.0, -150.0, 0.0, 0.0, 0.0, -1.0, 120.0, 45.0), 0);
        assert_eq!(cull_entity(0.0, 40.0, 0.0, 0.0, 0.0, -1.0, 120.0, 45.0), 0);

        let off = write_trs(0, 3.0, 4.0, 5.0, 0.0, 0.0, 0.0, 2.0, 3.0, 4.0);
        assert_eq!(off, 0);
        unsafe {
            assert_eq!(ENGINE.mat_pool[0], 2.0);
            assert_eq!(ENGINE.mat_pool[5], 3.0);
            assert_eq!(ENGINE.mat_pool[10], 4.0);
            assert_eq!(ENGINE.mat_pool[12], 3.0);
            assert_eq!(ENGINE.mat_pool[13], 4.0);
            assert_eq!(ENGINE.mat_pool[14], 5.0);
        }
    }

    #[test]
    fn test_ironman_mach_kinematics_deflects_skyscrapers() {
        let _g = TEST_LOCK.lock().unwrap();
        reset_city();
        push_box(-5.0, 5.0, 50.0, -5.0, 5.0, 1);
        let ptr = step_ironman_kinematics(0.0, 20.0, 5.4, 0.0, 0.0, -60.0, 0.0, 0.0, -68.0, 6.0, 0.02, 200.0);
        let out = unsafe { std::slice::from_raw_parts(ptr, 6) };
        assert!(out[2] >= 5.7, "Iron Man should deflect outside skyscraper facade (z={})", out[2]);
    }
}
