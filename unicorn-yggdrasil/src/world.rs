//! Procedural 384x200x384 ultra-fine micro-voxel Yggdrasil Mountain & Unicorn Forest generator.
//! Voxel size = 0.20m (29,491,200 micro-voxels spanning 76.8m x 40.0m x 76.8m surrounded by the Rainbow Ocean).

use crate::materials::{is_walkable_surface, Mat};
use crate::math::{clamp, fbm_2d, hash3, lerp, ridge_2d, smoothstep, value_noise_3d, Rng, Vec3, SEA_LEVEL};
use std::f32::consts::PI;

pub const WORLD_X: usize = 384;
pub const WORLD_Y: usize = 200;
pub const WORLD_Z: usize = 384;
pub const VOXEL_SIZE: f32 = 0.20;

pub const HALF_X: f32 = (WORLD_X as f32) * 0.5 * VOXEL_SIZE; // 38.4m
pub const HALF_Z: f32 = (WORLD_Z as f32) * 0.5 * VOXEL_SIZE; // 38.4m

#[derive(Clone, Debug)]
pub struct PointLightSeed {
    pub pos: Vec3,
    pub color: [f32; 3],
    pub radius: f32,
    pub intensity: f32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BiomeZone {
    RainbowOcean,
    RainbowBeach,
    CocoaPuffMeadow,
    RainbowCerealGlade,
    MagicForest,
    CrystalWaterfall,
    YggdrasilSanctuary,
}

impl BiomeZone {
    pub fn label(self) -> &'static str {
        match self {
            BiomeZone::RainbowOcean => "Rainbow Ocean",
            BiomeZone::RainbowBeach => "Prismatic Shoreline",
            BiomeZone::CocoaPuffMeadow => "Cocoa Puff Meadow",
            BiomeZone::RainbowCerealGlade => "Rainbow Cereal Dew-Glade",
            BiomeZone::MagicForest => "Whispering Unicorn Forest",
            BiomeZone::CrystalWaterfall => "Crystal Waterfall Terrace",
            BiomeZone::YggdrasilSanctuary => "Yggdrasil Crown Sanctuary",
        }
    }
}

pub struct VoxelWorld {
    pub voxels: Vec<u8>,
    pub surface_y: Vec<u8>,
    pub lights: Vec<PointLightSeed>,
    pub cocoa_grove_centers: Vec<Vec3>,
    pub cereal_glade_centers: Vec<Vec3>,
    pub moss_clearing_centers: Vec<Vec3>,
    pub beach_points: Vec<Vec3>,
    pub yggdrasil_sanctuary: Vec3,
}

impl VoxelWorld {
    #[inline]
    pub fn idx(x: usize, y: usize, z: usize) -> usize {
        (y * WORLD_Z + z) * WORLD_X + x
    }

    #[inline]
    pub fn in_bounds(x: i32, y: i32, z: i32) -> bool {
        x >= 0
            && y >= 0
            && z >= 0
            && (x as usize) < WORLD_X
            && (y as usize) < WORLD_Y
            && (z as usize) < WORLD_Z
    }

    #[inline]
    pub fn get(&self, x: i32, y: i32, z: i32) -> u8 {
        if !Self::in_bounds(x, y, z) {
            return 0;
        }
        self.voxels[Self::idx(x as usize, y as usize, z as usize)]
    }

    #[inline]
    pub fn set(&mut self, x: i32, y: i32, z: i32, mat: u8) {
        if Self::in_bounds(x, y, z) {
            self.voxels[Self::idx(x as usize, y as usize, z as usize)] = mat;
        }
    }

    #[inline]
    pub fn set_if_air(&mut self, x: i32, y: i32, z: i32, mat: u8) {
        if Self::in_bounds(x, y, z) {
            let i = Self::idx(x as usize, y as usize, z as usize);
            if self.voxels[i] == 0 {
                self.voxels[i] = mat;
            }
        }
    }

    #[inline]
    pub fn world_to_voxel(wx: f32, wy: f32, wz: f32) -> (i32, i32, i32) {
        (
            ((wx + HALF_X) / VOXEL_SIZE).floor() as i32,
            (wy / VOXEL_SIZE).floor() as i32,
            ((wz + HALF_Z) / VOXEL_SIZE).floor() as i32,
        )
    }

    #[inline]
    pub fn voxel_to_world(vx: i32, vy: i32, vz: i32) -> Vec3 {
        Vec3::new(
            (vx as f32 + 0.5) * VOXEL_SIZE - HALF_X,
            (vy as f32 + 0.5) * VOXEL_SIZE,
            (vz as f32 + 0.5) * VOXEL_SIZE - HALF_Z,
        )
    }

    /// 3D raycast for camera spring-arm collision against ALL solid terrain, roots, trunks & leaves!
    /// Returns fraction `t` in `[0.0, 1.0]` of the first hit along `origin -> target`.
    pub fn raycast_camera_hit(&self, origin: Vec3, target: Vec3) -> f32 {
        let delta = target.sub(origin);
        let dist = delta.len();
        if dist < 0.25 {
            return 1.0;
        }
        let steps = (dist / 0.16).ceil() as i32;
        for s in 2..=steps {
            let t = s as f32 / steps as f32;
            let p = origin.add(delta.scale(t));
            let (vx, vy, vz) = Self::world_to_voxel(p.x, p.y, p.z);
            // Check 3x3 cross pad around ray point so camera near-plane never grazes a voxel corner!
            if self.get(vx, vy, vz) != 0
                || self.get(vx + 1, vy, vz) != 0
                || self.get(vx - 1, vy, vz) != 0
                || self.get(vx, vy + 1, vz) != 0
                || self.get(vx, vy - 1, vz) != 0
                || self.get(vx, vy, vz + 1) != 0
                || self.get(vx, vy, vz - 1) != 0
            {
                return ((s as f32 - 2.2) / steps as f32).max(0.18);
            }
        }
        1.0
    }

    /// Headroom-aware walkable height query so unicorns walk smoothly under Yggdrasil's arch,
    /// under tree canopies, and up braided root bridges without popping onto branches above them.
    pub fn query_ground_height(&self, wx: f32, wz: f32, ref_y: f32) -> f32 {
        let vx = ((wx + HALF_X) / VOXEL_SIZE).floor() as i32;
        let vz = ((wz + HALF_Z) / VOXEL_SIZE).floor() as i32;
        if vx < 1 || vz < 1 || vx >= (WORLD_X as i32 - 1) || vz >= (WORLD_Z as i32 - 1) {
            return 0.6;
        }

        let max_vy = (((ref_y + 1.9) / VOXEL_SIZE).floor() as i32).clamp(1, WORLD_Y as i32 - 8);
        for vy in (1..=max_vy).rev() {
            let m = self.get(vx, vy, vz);
            if is_walkable_surface(m) {
                let mut clear = true;
                for h in 1..=6 {
                    let above = self.get(vx, vy + h, vz);
                    if is_walkable_surface(above) {
                        clear = false;
                        break;
                    }
                }
                if clear {
                    return (vy + 1) as f32 * VOXEL_SIZE;
                }
            }
        }

        let sy = self.surface_y[vz as usize * WORLD_X + vx as usize];
        (sy as f32 + 1.0) * VOXEL_SIZE
    }

    pub fn query_smooth_ground(&self, wx: f32, wz: f32, ref_y: f32) -> f32 {
        let h0 = self.query_ground_height(wx, wz, ref_y);
        let r = 0.24;
        let h1 = self.query_ground_height(wx + r, wz, h0);
        let h2 = self.query_ground_height(wx - r, wz, h0);
        let h3 = self.query_ground_height(wx, wz + r, h0);
        let h4 = self.query_ground_height(wx, wz - r, h0);
        let mut sum = h0 * 2.0;
        let mut w = 2.0;
        for hn in [h1, h2, h3, h4] {
            if (hn - h0).abs() < 1.0 {
                sum += hn;
                w += 1.0;
            }
        }
        sum / w
    }

    pub fn biome_at(&self, wx: f32, wy: f32, wz: f32) -> BiomeZone {
        let r = wx.hypot(wz);
        if wy < SEA_LEVEL + 0.25 && r > 26.5 {
            return BiomeZone::RainbowOcean;
        }
        if r < 11.0 && wy > 15.0 {
            return BiomeZone::YggdrasilSanctuary;
        }
        if r > 27.5 && wy < 4.9 {
            return BiomeZone::RainbowBeach;
        }
        let ang = wz.atan2(wx);
        if ang > -0.42 && ang < 0.32 && r > 10.5 && r < 26.5 {
            return BiomeZone::CrystalWaterfall;
        }
        if ang > 1.35 && ang < 2.85 && r > 12.0 && r < 29.0 {
            return BiomeZone::CocoaPuffMeadow;
        }
        if ang > 0.32 && ang < 1.35 && r > 12.0 && r < 29.0 {
            return BiomeZone::RainbowCerealGlade;
        }
        BiomeZone::MagicForest
    }

    pub fn generate(seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let mut world = Self {
            voxels: vec![0u8; WORLD_X * WORLD_Y * WORLD_Z],
            surface_y: vec![0u8; WORLD_X * WORLD_Z],
            lights: Vec::with_capacity(48),
            cocoa_grove_centers: Vec::new(),
            cereal_glade_centers: Vec::new(),
            moss_clearing_centers: Vec::new(),
            beach_points: Vec::new(),
            yggdrasil_sanctuary: Vec3::new(0.0, 17.5, 0.0),
        };

        world.build_mountain_terrain();
        world.rebuild_surface_map(); // Snapshot clean mountain heights before trees & waterfall!
        world.build_yggdrasil_world_tree(&mut rng);
        world.build_crystal_waterfall();
        world.build_forest_and_groves(&mut rng);
        world.rebuild_surface_map();
        world
    }

    fn spiral_path_elevation(wx: f32, wz: f32) -> (f32, f32) {
        let mut best_dist = 999.0f32;
        let mut best_y = 0.0f32;

        for i in 0..=64 {
            let t = i as f32 / 64.0;
            let pr = lerp(29.0, 9.2, t);
            let pang = 1.57 - t * (PI * 2.25);
            let px = pr * pang.cos();
            let pz = pr * pang.sin();
            let d = (wx - px).hypot(wz - pz);
            if d < best_dist {
                best_dist = d;
                best_y = lerp(3.5, 17.2, smoothstep(0.0, 1.0, t));
            }
        }
        let prox = 1.0 - smoothstep(1.3, 3.2, best_dist);
        (prox, best_y)
    }

    fn build_mountain_terrain(&mut self) {
        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32; // ~13

        for vz in 0..WORLD_Z {
            let wz = (vz as f32 + 0.5) * VOXEL_SIZE - HALF_Z;
            for vx in 0..WORLD_X {
                let wx = (vx as f32 + 0.5) * VOXEL_SIZE - HALF_X;
                let r = wx.hypot(wz);
                let ang = wz.atan2(wx);

                let coast_warp = (fbm_2d(wx * 0.048, wz * 0.048, 3, 17) - 0.5) * 6.8
                    + (ang * 5.0).sin() * 1.2
                    + (ang * 3.0 + 0.8).cos() * 1.6;
                let eff_r = (r + coast_warp).max(0.0);

                let island_mask = 1.0 - smoothstep(27.0, 35.5, eff_r);
                let base_shelf = island_mask * 3.8;
                let mid_mountain = (1.0 - smoothstep(9.5, 28.0, eff_r)).powf(1.32) * 12.6;
                let summit_plateau = (1.0 - smoothstep(7.0, 12.5, r)) * 2.8;

                let ridge = ridge_2d(wx * 0.065, wz * 0.065, 4, 41) * 3.0 * smoothstep(5.5, 13.0, r) * island_mask;
                let micro = (fbm_2d(wx * 0.18, wz * 0.18, 3, 83) - 0.5) * 1.15 * island_mask;

                let raw_h = 0.7 + base_shelf + mid_mountain + summit_plateau + ridge + micro;
                let terrace = (raw_h * 0.45).floor() / 0.45;
                let mut h = lerp(raw_h, terrace, 0.22 * smoothstep(4.8, 15.0, raw_h));

                // Yggdrasil Summit Sanctuary plateau at y = 17.2m
                let crown_flat = 1.0 - smoothstep(7.0, 11.8, r);
                h = lerp(h, 17.2, crown_flat);

                // Scenic South Starter Overlook & Meadow amphitheater around (0, 24.5)
                let start_d = wx.hypot(wz - 24.5);
                if start_d < 8.5 {
                    let t = 1.0 - smoothstep(3.0, 8.5, start_d);
                    h = lerp(h, 4.9, t * 0.78);
                }

                // Cocoa Puff Meadow (SW) & Rainbow Cereal Glade (SE)
                let cocoa_d = (wx + 11.5).hypot(wz - 17.0);
                if cocoa_d < 8.0 {
                    let t = 1.0 - smoothstep(2.5, 8.0, cocoa_d);
                    h = lerp(h, 5.8, t * 0.72);
                }
                let cereal_d = (wx - 13.5).hypot(wz - 16.0);
                if cereal_d < 8.0 {
                    let t = 1.0 - smoothstep(2.5, 8.0, cereal_d);
                    h = lerp(h, 5.0, t * 0.75);
                }

                let (path_prox, path_y) = Self::spiral_path_elevation(wx, wz);
                if path_prox > 0.01 && r > 8.5 && r < 31.5 {
                    h = lerp(h, path_y, path_prox * 0.88);
                }

                // Eastern Coastal Rainbow Lagoon
                let lagoon_d = (wx - 21.5).hypot(wz - 1.0);
                if lagoon_d < 6.8 {
                    let t = 1.0 - smoothstep(2.0, 6.8, lagoon_d);
                    h = lerp(h, 1.7, t * 0.86);
                }

                let top_vy = ((h / VOXEL_SIZE).round() as i32).clamp(1, WORLD_Y as i32 - 36);
                let n_col = fbm_2d(wx * 0.14, wz * 0.14, 3, 211);
                let is_path = path_prox > 0.54 && r > 9.0 && r < 30.0;

                for vy in 0..=top_vy {
                    let depth = top_vy - vy;
                    let mat = if depth == 0 {
                        if vy <= sea_vy - 2 {
                            if n_col > 0.60 && r > 21.0 {
                                Mat::PrismCoral as u8
                            } else {
                                Mat::RainbowSand as u8
                            }
                        } else if vy <= sea_vy + 5 {
                            if n_col > 0.46 {
                                Mat::RainbowSand as u8
                            } else {
                                Mat::PearlSand as u8
                            }
                        } else if is_path {
                            if hash3(vx as i32, vy, vz as i32) > 0.94 {
                                Mat::GoldenRune as u8
                            } else {
                                Mat::PathCobble as u8
                            }
                        } else if r < 10.8 && vy >= 78 {
                            if n_col > 0.50 {
                                Mat::StarlightMoss as u8
                            } else {
                                Mat::EmeraldGrass as u8
                            }
                        } else if vy >= 76 {
                            if n_col > 0.62 {
                                Mat::AlpineSnow as u8
                            } else if n_col > 0.36 {
                                Mat::StarlightMoss as u8
                            } else {
                                Mat::MossStone as u8
                            }
                        } else if n_col > 0.64 {
                            Mat::StarlightMoss as u8
                        } else if n_col > 0.32 {
                            Mat::EmeraldGrass as u8
                        } else {
                            Mat::ForestMoss as u8
                        }
                    } else if depth <= 3 {
                        if vy <= sea_vy + 4 {
                            Mat::PearlSand as u8
                        } else if vy >= 68 {
                            Mat::MossStone as u8
                        } else if depth <= 2 {
                            // Keep lush velvety moss/grass across sloped micro-voxel risers (no harsh dark dirt checkerboard!)
                            Mat::ForestMoss as u8
                        } else {
                            Mat::SoilRich as u8
                        }
                    } else if depth <= 12 {
                        if (vy + vx as i32 / 4) % 8 == 0 {
                            Mat::MossStone as u8
                        } else {
                            Mat::CliffSlate as u8
                        }
                    } else {
                        Mat::DeepRock as u8
                    };

                    self.voxels[Self::idx(vx, vy as usize, vz)] = mat;
                }
            }
        }
    }

    /// Smooth organic micro-voxel foliage/cluster cloud (ZERO internal Swiss-cheese holes -> 2x higher FPS + MagicaVoxel silkiness!)
    fn draw_organic_canopy(&mut self, cx: f32, cy: f32, cz: f32, rx: f32, ry: f32, rz: f32, mat: u8, accent_mat: Option<u8>, seed: i32) {
        let vx_r = (rx / VOXEL_SIZE).ceil() as i32 + 2;
        let vy_r = (ry / VOXEL_SIZE).ceil() as i32 + 2;
        let vz_r = (rz / VOXEL_SIZE).ceil() as i32 + 2;
        let (cvx, cvy, cvz) = Self::world_to_voxel(cx, cy, cz);

        for dy in -vy_r..=vy_r {
            for dz in -vz_r..=vz_r {
                for dx in -vx_r..=vx_r {
                    let vx = cvx + dx;
                    let vy = cvy + dy;
                    let vz = cvz + dz;
                    if !Self::in_bounds(vx, vy, vz) {
                        continue;
                    }
                    let p = Self::voxel_to_world(vx, vy, vz);
                    let nx = (p.x - cx) / rx;
                    let ny = (p.y - cy) / ry;
                    let nz = (p.z - cz) / rz;
                    let d = (nx * nx + ny * ny + nz * nz).sqrt();
                    let lump = (value_noise_3d(p.x * 0.72, p.y * 0.72, p.z * 0.72, seed) - 0.5) * 0.34;
                    if d <= 0.92 + lump {
                        let m = if let Some(am) = accent_mat {
                            if ny > 0.25 && value_noise_3d(p.x * 0.9, p.y * 0.9, p.z * 0.9, seed + 31) > 0.58 {
                                am
                            } else {
                                mat
                            }
                        } else {
                            mat
                        };
                        self.set(vx, vy, vz, m);
                    }
                }
            }
        }
    }

    fn draw_capsule(&mut self, a: Vec3, b: Vec3, r_start: f32, r_end: f32, mat: u8, vein_mat: Option<u8>) {
        let pad = r_start.max(r_end) + VOXEL_SIZE;
        let (x0, y0, z0) = Self::world_to_voxel(a.x.min(b.x) - pad, a.y.min(b.y) - pad, a.z.min(b.z) - pad);
        let (x1, y1, z1) = Self::world_to_voxel(a.x.max(b.x) + pad, a.y.max(b.y) + pad, a.z.max(b.z) + pad);

        let ab = b.sub(a);
        let ab_len2 = ab.dot(ab).max(1e-5);

        for vy in y0.max(1)..=y1.min(WORLD_Y as i32 - 2) {
            let wy = (vy as f32 + 0.5) * VOXEL_SIZE;
            for vz in z0.max(1)..=z1.min(WORLD_Z as i32 - 2) {
                let wz = (vz as f32 + 0.5) * VOXEL_SIZE - HALF_Z;
                for vx in x0.max(1)..=x1.min(WORLD_X as i32 - 2) {
                    let wx = (vx as f32 + 0.5) * VOXEL_SIZE - HALF_X;
                    let ap = Vec3::new(wx - a.x, wy - a.y, wz - a.z);
                    let t = clamp(ap.dot(ab) / ab_len2, 0.0, 1.0);
                    let closest = a.add(ab.scale(t));
                    let d = Vec3::new(wx - closest.x, wy - closest.y, wz - closest.z).len();
                    let rad = lerp(r_start, r_end, t);
                    if d <= rad {
                        let mut m = mat;
                        if let Some(vm) = vein_mat {
                            if d > rad - VOXEL_SIZE * 1.25 {
                                let angle = (wz - closest.z).atan2(wx - closest.x);
                                let spiral = ((wy * 0.58 + angle * 2.0).sin()).abs();
                                if spiral > 0.93 {
                                    m = vm;
                                }
                            }
                        }
                        self.set(vx, vy, vz, m);
                    }
                }
            }
        }
    }

    fn build_yggdrasil_world_tree(&mut self, rng: &mut Rng) {
        // Monumental Yggdrasil World-Tree crowning the summit (base y = 17.0m, soaring up to y = 39.2m!)
        let base_y = 17.0f32;
        let trunk_top_y = 31.8f32;
        let vy_start = (base_y / VOXEL_SIZE) as i32 - 8;
        let vy_end = (trunk_top_y / VOXEL_SIZE) as i32;
        let cx = (WORLD_X / 2) as i32;
        let cz = (WORLD_Z / 2) as i32;

        // 1. Fluted, twisted braided trunk with radiant golden Yggdrasil Sap Veins
        for vy in vy_start..=vy_end {
            let wy = (vy as f32 + 0.5) * VOXEL_SIZE;
            let t = clamp((wy - base_y) / (trunk_top_y - base_y), 0.0, 1.0);
            let base_rad = lerp(4.4, 2.2, t) + (1.0 - t).powf(3.0) * 1.5 + t.powf(3.0) * 0.85;
            let scan = ((base_rad + 1.6) / VOXEL_SIZE).ceil() as i32;

            for dz in -scan..=scan {
                let wz = dz as f32 * VOXEL_SIZE;
                for dx in -scan..=scan {
                    let wx = dx as f32 * VOXEL_SIZE;
                    let r = wx.hypot(wz);
                    let ang = wz.atan2(wx);
                    let twist = ang + (wy - base_y) * 0.16;
                    let flute = (twist * 6.0).sin() * 0.40 * (1.0 - 0.3 * t);
                    let bark_n = (value_noise_3d(wx * 0.65, wy * 0.45, wz * 0.65, 91) - 0.5) * 0.28;
                    let surf_r = base_rad + flute + bark_n;

                    if r <= surf_r {
                        // Grand walkable Hollow Heart Sanctuary Arch through the trunk base!
                        let in_arch_ns = wx.abs() < 2.0 && wy > base_y + 0.25 && wy < base_y + 4.1 - (wx * wx) * 0.26;
                        let in_arch_ew = wz.abs() < 2.0 && wy > base_y + 0.25 && wy < base_y + 4.1 - (wz * wz) * 0.26;
                        let in_core = r < 2.5 && wy > base_y + 0.25 && wy < base_y + 4.4;
                        if in_arch_ns || in_arch_ew || in_core {
                            continue;
                        }
                        let near_surf = r > surf_r - VOXEL_SIZE * 1.45;
                        let in_vein = (twist * 6.0).cos() > 0.89;
                        let mat = if near_surf && in_vein {
                            Mat::YggSapVein as u8
                        } else {
                            Mat::YggBark as u8
                        };
                        self.set(cx + dx, vy, cz + dz, mat);
                    }
                }
            }
        }

        // Sacred Golden Rune ring & glowing Heart Crystal Spire inside Yggdrasil's hollow sanctuary
        for dz in -13..=13 {
            for dx in -13..=13 {
                let d = ((dx * dx + dz * dz) as f32).sqrt() * VOXEL_SIZE;
                if d < 2.6 && d > 1.7 {
                    self.set(cx + dx, (base_y / VOXEL_SIZE) as i32 + 1, cz + dz, Mat::GoldenRune as u8);
                }
            }
        }
        for dy in 0..7 {
            self.set(cx, (base_y / VOXEL_SIZE) as i32 + 18 + dy, cz, Mat::CrystalCyan as u8);
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, base_y + 3.0, 0.0),
            color: [1.0, 0.85, 0.40],
            radius: 18.0,
            intensity: 3.4,
        });

        // 2. Six colossal braided Yggdrasil Root Buttresses arching down into the Rainbow Ocean!
        // Angles at 0, 60, 120, 180, 240, 300 deg frame dead-south (90 deg) symmetrically like a cathedral avenue!
        for i in 0..6 {
            let base_ang = (i as f32) * (PI * 2.0 / 6.0);
            let mut prev = Vec3::new(base_ang.cos() * 3.4, base_y + 2.8, base_ang.sin() * 3.4);
            let segs = 9;
            for s in 1..=segs {
                let t = s as f32 / segs as f32;
                let r = lerp(3.4, 34.0, t);
                let wiggle = (t * PI * 2.0 + i as f32 * 1.4).sin() * 0.13;
                let ang = base_ang + wiggle;
                let wx = ang.cos() * r;
                let wz = ang.sin() * r;
                let arch = (t * PI).sin() * 2.4;
                let wy = lerp(base_y + 2.0, SEA_LEVEL - 0.7, t.powf(0.88)) + arch * (if s >= 5 && s <= 7 { 1.15 } else { 0.45 });
                let next = Vec3::new(wx, wy, wz);
                let rad0 = lerp(1.42, 0.58, (s - 1) as f32 / segs as f32);
                let rad1 = lerp(1.42, 0.58, t);
                self.draw_capsule(prev, next, rad0, rad1, Mat::YggBark as u8, Some(Mat::YggSapVein as u8));
                if s == 4 || s == 7 {
                    self.lights.push(PointLightSeed {
                        pos: next.add(Vec3::new(0.0, 1.3, 0.0)),
                        color: [1.0, 0.78, 0.30],
                        radius: 11.0,
                        intensity: 1.5,
                    });
                }
                prev = next;
            }
        }

        // 3. Seven sweeping cathedral limbs & multi-tier emerald-and-aurora micro-voxel canopy!
        for i in 0..7 {
            let ang = (i as f32) * (PI * 2.0 / 7.0) + 0.22;
            let len = lerp(13.0, 18.2, (i % 3) as f32 / 2.0);
            let p0 = Vec3::new(ang.cos() * 1.5, trunk_top_y - 3.2, ang.sin() * 1.5);
            let p1 = Vec3::new(ang.cos() * (len * 0.55), trunk_top_y + 2.4, ang.sin() * (len * 0.55));
            let p2 = Vec3::new(ang.cos() * len, trunk_top_y + 4.4, ang.sin() * len);
            self.draw_capsule(p0, p1, 1.35, 0.88, Mat::YggBark as u8, Some(Mat::YggSapVein as u8));
            self.draw_capsule(p1, p2, 0.88, 0.42, Mat::YggBark as u8, Some(Mat::YggSapVein as u8));

            self.draw_organic_canopy(p1.x, (p1.y + 1.8).min(37.5), p1.z, 4.8, 2.5, 4.8, Mat::YggCanopy as u8, Some(Mat::YggAuroraLeaf as u8), 100 + i as i32 * 13);
            self.draw_organic_canopy(p2.x, (p2.y + 1.2).min(37.5), p2.z, 5.6, 2.6, 5.6, Mat::YggCanopy as u8, Some(Mat::YggAuroraLeaf as u8), 200 + i as i32 * 17);

            // Delicate hanging bioluminescent aurora vines
            for v in 0..3 {
                let vt = 0.42 + v as f32 * 0.26;
                let vx_w = lerp(p1.x, p2.x, vt) + rng.range(-1.6, 1.6);
                let vz_w = lerp(p1.z, p2.z, vt) + rng.range(-1.6, 1.6);
                let top_y = lerp(p1.y, p2.y, vt);
                let vine_len = rng.range(3.2, 6.8);
                let (ivx, ivy_top, ivz) = Self::world_to_voxel(vx_w, top_y, vz_w);
                let steps = (vine_len / VOXEL_SIZE) as i32;
                for s in 0..steps {
                    let mat = if s % 4 == 0 { Mat::YggAuroraLeaf as u8 } else { Mat::YggCanopy as u8 };
                    self.set_if_air(ivx, ivy_top - s, ivz, mat);
                }
            }
        }

        // Crowning Aurora Canopy Dome atop Yggdrasil
        self.draw_organic_canopy(0.0, 35.8, 0.0, 8.6, 3.6, 8.6, Mat::YggCanopy as u8, Some(Mat::YggAuroraLeaf as u8), 501);
        self.draw_organic_canopy(0.0, 37.6, 0.0, 5.4, 2.2, 5.4, Mat::YggAuroraLeaf as u8, None, 509);
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, 34.0, 0.0),
            color: [0.42, 0.96, 0.86],
            radius: 26.0,
            intensity: 2.5,
        });
    }

    fn build_crystal_waterfall(&mut self) {
        // Cascading Prismatic Waterfall clinging cleanly down the eastern mountain slope into the Rainbow Lagoon!
        let steps = 46;
        for i in 0..=steps {
            let t = i as f32 / steps as f32;
            let wx = lerp(9.8, 22.2, t);
            let wz = 0.5 + (t * PI * 1.5).sin() * 1.3;
            // Read the clean mountain terrain height from surface_y (never self-stacking onto previous waterfall voxels!)
            let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
            if !Self::in_bounds(vx, 1, vz) {
                continue;
            }
            let surf_vy = self.surface_y[vz as usize * WORLD_X + vx as usize] as i32;
            let half_w = if t > 0.72 { 5 } else { 4 };
            for dz in -half_w..=half_w {
                for dx in -2..=2 {
                    let sx = (vx + dx).clamp(1, WORLD_X as i32 - 2);
                    let sz = (vz + dz).clamp(1, WORLD_Z as i32 - 2);
                    let col_vy = self.surface_y[sz as usize * WORLD_X + sx as usize] as i32;
                    let wy_i = col_vy.min(surf_vy + 1);
                    self.set(sx, wy_i, sz, Mat::WaterfallFoam as u8);
                    self.set(sx, (wy_i - 1).max(1), sz, Mat::CrystalCyan as u8);
                }
            }
        }
        let crystals = [
            (Vec3::new(9.8, 16.5, -1.7), Vec3::new(9.4, 20.2, -2.1), 0.72, Mat::CrystalCyan as u8),
            (Vec3::new(10.4, 16.3, 2.8), Vec3::new(10.9, 19.6, 3.3), 0.62, Mat::CrystalAmethyst as u8),
            (Vec3::new(19.5, 3.0, -2.8), Vec3::new(20.2, 6.5, -3.4), 0.75, Mat::CrystalCyan as u8),
            (Vec3::new(20.0, 3.0, 4.4), Vec3::new(20.8, 6.0, 5.0), 0.68, Mat::CrystalAmethyst as u8),
        ];
        for (a, b, r, mat) in crystals {
            self.draw_capsule(a, b, r, 0.12, mat, None);
            self.lights.push(PointLightSeed {
                pos: b,
                color: if mat == Mat::CrystalCyan as u8 { [0.35, 0.90, 1.0] } else { [0.82, 0.45, 1.0] },
                radius: 12.0,
                intensity: 1.8,
            });
        }
    }

    fn approx_terrain_y(&self, wx: f32, wz: f32) -> f32 {
        let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
        if !Self::in_bounds(vx, 1, vz) {
            return SEA_LEVEL;
        }
        let sy = self.surface_y[vz as usize * WORLD_X + vx as usize];
        (sy as f32 + 1.0) * VOXEL_SIZE
    }

    fn place_sylvan_pine(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 16.5 {
            return;
        }
        let height = rng.range(5.2, 9.2);
        let top = Vec3::new(wx + rng.range(-0.25, 0.25), base_y + height, wz + rng.range(-0.25, 0.25));
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), top, 0.34, 0.12, Mat::PineBark as u8, None);

        // Smooth organic tiered micro-voxel conifer boughs (zero Swiss-cheese noise!)
        let tiers = 5;
        for ti in 0..tiers {
            let frac = ti as f32 / (tiers - 1) as f32;
            let ty = base_y + height * (0.34 + frac * 0.66);
            let rad = lerp(2.2, 0.62, frac);
            self.draw_organic_canopy(wx, ty, wz, rad, rad * 0.62, rad, Mat::PineNeedle as u8, None, seed + ti * 19);
        }
    }

    fn place_unicorn_blossom_tree(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 16.8 {
            return;
        }
        let height = rng.range(4.6, 7.2);
        let lean_x = rng.range(-1.0, 1.0);
        let lean_z = rng.range(-1.0, 1.0);
        let fork = Vec3::new(wx + lean_x * 0.5, base_y + height * 0.60, wz + lean_z * 0.5);
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), fork, 0.34, 0.20, Mat::BlossomBark as u8, None);

        for b in 0..3 {
            let ba = (b as f32) * (PI * 2.0 / 3.0) + rng.range(0.0, 0.8);
            let tip = fork.add(Vec3::new(ba.cos() * 1.9, height * 0.40, ba.sin() * 1.9));
            self.draw_capsule(fork, tip, 0.20, 0.11, Mat::BlossomBark as u8, None);
            let rad = rng.range(1.6, 2.2);
            self.draw_organic_canopy(tip.x, tip.y + 0.45, tip.z, rad, rad * 0.72, rad, Mat::BlossomPetal as u8, None, seed + b * 23);
        }
    }

    fn place_cocoa_puff_bush(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.7 {
            return;
        }
        let trunk_top = Vec3::new(wx, base_y + 2.0, wz);
        self.draw_capsule(Vec3::new(wx, base_y - 0.4, wz), trunk_top, 0.30, 0.18, Mat::CocoaBark as u8, None);
        self.draw_organic_canopy(wx, base_y + 2.4, wz, 1.75, 1.25, 1.75, Mat::CocoaLeaf as u8, None, seed);

        for k in 0..6 {
            let a = (k as f32) * (PI * 2.0 / 6.0) + rng.range(-0.2, 0.2);
            let px = wx + a.cos() * rng.range(1.0, 1.8);
            let pz = wz + a.sin() * rng.range(1.0, 1.8);
            let py = if k % 2 == 0 {
                base_y + rng.range(1.3, 1.95)
            } else {
                self.approx_terrain_y(px, pz) + 0.22
            };
            let pr = rng.range(0.30, 0.42);
            self.draw_organic_canopy(px, py, pz, pr, pr, pr, Mat::CocoaPuff as u8, None, seed + k * 7);
        }
    }

    fn place_rainbow_cereal_basin(&mut self, wx: f32, wz: f32, rng: &mut Rng) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.3 {
            return;
        }
        let (cvx, cvy, cvz) = Self::world_to_voxel(wx, base_y, wz);
        for dy in 0..5 {
            for dz in -7..=7 {
                for dx in -7..=7 {
                    let d = ((dx * dx + dz * dz) as f32).sqrt();
                    let rim = 3.8 + dy as f32 * 0.72;
                    if dy == 0 && d <= rim {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                    } else if d <= rim && d >= rim - 1.4 {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                    } else if dy == 2 && d < rim - 1.5 && rng.chance(0.75) {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealRingGlaze as u8);
                    }
                }
            }
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(wx, base_y + 1.4, wz),
            color: [1.0, 0.64, 0.92],
            radius: 10.0,
            intensity: 1.5,
        });
    }

    fn place_giant_shroom(&mut self, wx: f32, wz: f32, rng: &mut Rng) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.8 {
            return;
        }
        let h = rng.range(1.5, 2.9);
        let top = Vec3::new(wx, base_y + h, wz);
        self.draw_capsule(Vec3::new(wx, base_y - 0.3, wz), top, 0.22, 0.16, Mat::ShroomStem as u8, None);
        let cap_r = rng.range(0.85, 1.45);
        let (cvx, cvy, cvz) = Self::world_to_voxel(wx, base_y + h, wz);
        let rv = (cap_r / VOXEL_SIZE).ceil() as i32;
        for dy in 0..=4 {
            let layer_r = cap_r * (1.0 - dy as f32 * 0.20);
            for dz in -rv..=rv {
                for dx in -rv..=rv {
                    let d = ((dx * dx + dz * dz) as f32).sqrt() * VOXEL_SIZE;
                    if d <= layer_r {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::ShroomCap as u8);
                    }
                }
            }
        }
    }

    fn build_forest_and_groves(&mut self, rng: &mut Rng) {
        // 1. Designated Cocoa Puff Meadow Grove (SW)
        let cocoa_spots = [
            (-9.5, 17.5), (-13.5, 19.0), (-7.5, 21.0), (-14.0, 14.5), (-11.0, 22.5), (-17.0, 16.5),
        ];
        for (idx, (cx, cz)) in cocoa_spots.iter().enumerate() {
            self.place_cocoa_puff_bush(*cx, *cz, rng, 600 + idx as i32 * 31);
            let y = self.approx_terrain_y(*cx, *cz);
            self.cocoa_grove_centers.push(Vec3::new(*cx, y, *cz));
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(-11.5, self.approx_terrain_y(-11.5, 18.0) + 2.2, 18.0),
            color: [1.0, 0.72, 0.40],
            radius: 14.0,
            intensity: 1.7,
        });

        // 2. Designated Rainbow Cereal Dew-Glade (SE)
        let cereal_spots = [
            (12.5, 16.0), (16.5, 14.5), (10.5, 19.5), (16.0, 18.5),
        ];
        for (cx, cz) in cereal_spots {
            self.place_rainbow_cereal_basin(cx, cz, rng);
            let y = self.approx_terrain_y(cx, cz);
            self.cereal_glade_centers.push(Vec3::new(cx, y, cz));
        }

        // 3. Coastal Rainbow Beach points
        for i in 0..18 {
            let a = (i as f32) * (PI * 2.0 / 18.0);
            let r = 28.5;
            let bx = a.cos() * r;
            let bz = a.sin() * r;
            let by = self.approx_terrain_y(bx, bz);
            if by > SEA_LEVEL - 0.3 && by < SEA_LEVEL + 2.6 {
                self.beach_points.push(Vec3::new(bx, by, bz));
            }
        }

        // 4. Enchanted Forest Trees encircling the mountain — keeping the starter sightline (x in -6..6, z in 15..35)
        //    WIDE OPEN so the towering Yggdrasil World-Tree & glowing mountain frame cleanly on Frame 1!
        for i in 0..88 {
            let ang = rng.range(-PI, PI);
            let r = rng.range(12.0, 27.5);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;

            // Keep starter scenic corridor & camera zone wide open!
            if wx.abs() < 6.8 && wz > 13.0 {
                continue;
            }
            let (path_p, _) = Self::spiral_path_elevation(wx, wz);
            if path_p > 0.25 {
                continue;
            }
            if (wx + 11.5).hypot(wz - 17.5) < 5.5 || (wx - 13.5).hypot(wz - 16.5) < 5.5 {
                continue;
            }
            if ang > -0.35 && ang < 0.28 && r > 10.0 && r < 24.0 {
                continue;
            }

            if i % 3 == 0 {
                self.place_unicorn_blossom_tree(wx, wz, rng, 1000 + i * 37);
            } else {
                self.place_sylvan_pine(wx, wz, rng, 2000 + i * 41);
            }
        }

        // 5. Bioluminescent Mushroom Groves & Starlight Moss Clearings
        for i in 0..22 {
            let ang = (i as f32) * (PI * 2.0 / 22.0) + rng.range(-0.14, 0.14);
            let r = rng.range(10.5, 24.5);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;
            if wx.abs() < 5.5 && wz > 16.0 {
                continue;
            }
            let (path_p, _) = Self::spiral_path_elevation(wx, wz);
            if path_p > 0.35 {
                continue;
            }
            self.place_giant_shroom(wx, wz, rng);
            let y = self.approx_terrain_y(wx, wz);
            if i % 2 == 0 {
                self.moss_clearing_centers.push(Vec3::new(wx, y, wz));
            }
            if i % 4 == 0 {
                self.lights.push(PointLightSeed {
                    pos: Vec3::new(wx, y + 2.0, wz),
                    color: [0.38, 0.78, 1.0],
                    radius: 9.5,
                    intensity: 1.35,
                });
            }
        }
    }

    fn rebuild_surface_map(&mut self) {
        for vz in 0..WORLD_Z {
            for vx in 0..WORLD_X {
                let mut top = 1u8;
                for vy in (1..WORLD_Y).rev() {
                    let m = self.voxels[Self::idx(vx, vy, vz)];
                    if is_walkable_surface(m) {
                        top = vy as u8;
                        break;
                    }
                }
                self.surface_y[vz * WORLD_X + vx] = top;
            }
        }
    }
}
