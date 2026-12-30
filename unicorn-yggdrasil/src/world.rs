//! Expanded Procedural 448x224x448 Micro-Voxel Yggdrasil Archipelago & World Generator!
//! Voxel size = 0.22m (44,957,696 micro-voxels spanning 98.56m x 49.28m x 98.56m!)
//! Features:
//!   - 5 Randomized World Archetypes (Emerald Yggdrasil Spire, Sakura Blossom Archipelago,
//!     Amethyst Crystal Caldera, Aurora Frost-Peak Sanctuary, Cocoa-Prism Atoll)
//!   - Seed-randomized mountain geology, volcanic calderas, glowing crystal sea-caves & arches,
//!     satellite coral islets connected by walkable braided Yggdrasil root bridges, 1-3 waterfalls,
//!     thermal rainbow springs, stone rune circles, Cocoa Puff groves, and Rainbow Cereal tidepools!
//!   - Real-time chunk dirty tracking (32x32x32 chunks -> 14x7x14 = 1,372 chunks) for zero-stutter
//!     live Hoof Digging, Water Spring Flow, Crystal Spire Raising, and Diet Flora Blooms!

use crate::materials::{is_walkable_surface, is_water_voxel, Mat};
use crate::math::{clamp, fbm_2d, hash3, lerp, ridge_2d, smoothstep, value_noise_3d, Rng, Vec3, SEA_LEVEL};
use std::f32::consts::{PI, TAU};

pub const CHUNK_SIZE: usize = 32;
pub const CHUNKS_X: usize = 14;
pub const CHUNKS_Y: usize = 7;
pub const CHUNKS_Z: usize = 14;
pub const TOTAL_CHUNKS: usize = CHUNKS_X * CHUNKS_Y * CHUNKS_Z; // 1,372 chunks

pub const WORLD_X: usize = CHUNKS_X * CHUNK_SIZE; // 448
pub const WORLD_Y: usize = CHUNKS_Y * CHUNK_SIZE; // 224
pub const WORLD_Z: usize = CHUNKS_Z * CHUNK_SIZE; // 448
pub const VOXEL_SIZE: f32 = 0.22;

pub const HALF_X: f32 = (WORLD_X as f32) * 0.5 * VOXEL_SIZE; // 49.28m
pub const HALF_Z: f32 = (WORLD_Z as f32) * 0.5 * VOXEL_SIZE; // 49.28m

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WorldTheme {
    EmeraldSpire = 0,
    SakuraArchipelago = 1,
    AmethystCaldera = 2,
    AuroraFrostPeak = 3,
    CocoaPrismAtoll = 4,
}

impl WorldTheme {
    pub fn from_seed(seed: u64) -> Self {
        match (seed % 5) as usize {
            0 => Self::EmeraldSpire,
            1 => Self::SakuraArchipelago,
            2 => Self::AmethystCaldera,
            3 => Self::AuroraFrostPeak,
            _ => Self::CocoaPrismAtoll,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::EmeraldSpire => "Emerald Yggdrasil Spire",
            Self::SakuraArchipelago => "Sakura Blossom Archipelago",
            Self::AmethystCaldera => "Amethyst Crystal Caldera",
            Self::AuroraFrostPeak => "Aurora Frost-Peak Sanctuary",
            Self::CocoaPrismAtoll => "Cocoa-Prism Root Atoll",
        }
    }
    pub fn canopy_mat(self) -> u8 {
        match self {
            Self::SakuraArchipelago => Mat::RoseYggCanopy as u8,
            Self::AuroraFrostPeak => Mat::FrostYggCanopy as u8,
            _ => Mat::YggCanopy as u8,
        }
    }
}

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
    CrystalCavern,
    SatelliteIslet,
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
            BiomeZone::CrystalCavern => "Glowing Crystal Grotto",
            BiomeZone::SatelliteIslet => "Outer Rainbow Sea-Stack",
            BiomeZone::YggdrasilSanctuary => "Yggdrasil Crown Sanctuary",
        }
    }
}

pub struct VoxelWorld {
    pub seed: u64,
    pub theme: WorldTheme,
    pub voxels: Vec<u8>,
    pub surface_y: Vec<u8>,
    pub dirty_chunks: Vec<bool>,
    pub lights: Vec<PointLightSeed>,
    pub cocoa_grove_centers: Vec<Vec3>,
    pub cereal_glade_centers: Vec<Vec3>,
    pub moss_clearing_centers: Vec<Vec3>,
    pub beach_points: Vec<Vec3>,
    pub islet_centers: Vec<Vec3>,
    pub spring_sources: Vec<Vec3>,
    pub yggdrasil_sanctuary: Vec3,
    pub cocoa_center: Vec3,
    pub cereal_center: Vec3,
}

impl VoxelWorld {
    #[inline]
    pub fn idx(x: usize, y: usize, z: usize) -> usize {
        (y * WORLD_Z + z) * WORLD_X + x
    }

    #[inline]
    pub fn chunk_id(cx: usize, cy: usize, cz: usize) -> usize {
        (cy * CHUNKS_Z + cz) * CHUNKS_X + cx
    }

    #[inline]
    pub fn chunk_coords(cid: usize) -> (usize, usize, usize) {
        let cy = cid / (CHUNKS_X * CHUNKS_Z);
        let rem = cid % (CHUNKS_X * CHUNKS_Z);
        let cz = rem / CHUNKS_X;
        let cx = rem % CHUNKS_X;
        (cx, cy, cz)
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

    /// Runtime voxel mutation that automatically flags owning + seam-adjacent 32^3 chunks dirty
    /// and updates the cached terrain column height!
    pub fn set_live(&mut self, x: i32, y: i32, z: i32, mat: u8) -> bool {
        if !Self::in_bounds(x, y, z) {
            return false;
        }
        let ux = x as usize;
        let uy = y as usize;
        let uz = z as usize;
        let idx = Self::idx(ux, uy, uz);
        if self.voxels[idx] == mat {
            return false;
        }
        self.voxels[idx] = mat;

        // Mark owning chunk + boundary neighbor chunks dirty so face culling & 4-corner AO stay seamless!
        let cx = ux / CHUNK_SIZE;
        let cy = uy / CHUNK_SIZE;
        let cz = uz / CHUNK_SIZE;
        let lx = ux % CHUNK_SIZE;
        let ly = uy % CHUNK_SIZE;
        let lz = uz % CHUNK_SIZE;

        let x_lo = if lx == 0 && cx > 0 { cx - 1 } else { cx };
        let x_hi = if lx == CHUNK_SIZE - 1 && cx + 1 < CHUNKS_X { cx + 1 } else { cx };
        let y_lo = if ly == 0 && cy > 0 { cy - 1 } else { cy };
        let y_hi = if ly == CHUNK_SIZE - 1 && cy + 1 < CHUNKS_Y { cy + 1 } else { cy };
        let z_lo = if lz == 0 && cz > 0 { cz - 1 } else { cz };
        let z_hi = if lz == CHUNK_SIZE - 1 && cz + 1 < CHUNKS_Z { cz + 1 } else { cz };

        for ncy in y_lo..=y_hi {
            for ncz in z_lo..=z_hi {
                for ncx in x_lo..=x_hi {
                    self.dirty_chunks[Self::chunk_id(ncx, ncy, ncz)] = true;
                }
            }
        }

        // Update column surface_y cleanly
        let mut top = 1u8;
        for vy in (1..WORLD_Y).rev() {
            if is_walkable_surface(self.voxels[Self::idx(ux, vy, uz)]) {
                top = vy as u8;
                break;
            }
        }
        self.surface_y[uz * WORLD_X + ux] = top;
        true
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

    /// 3D raycast for camera spring-arm collision against ALL solid terrain, roots, trunks & leaves.
    pub fn raycast_camera_hit(&self, origin: Vec3, target: Vec3) -> f32 {
        let delta = target.sub(origin);
        let dist = delta.len();
        if dist < 0.25 {
            return 1.0;
        }
        let steps = (dist / 0.18).ceil() as i32;
        for s in 2..=steps {
            let t = s as f32 / steps as f32;
            let p = origin.add(delta.scale(t));
            let (vx, vy, vz) = Self::world_to_voxel(p.x, p.y, p.z);
            let hit_solid = |dx: i32, dy: i32, dz: i32| -> bool {
                let m = self.get(vx + dx, vy + dy, vz + dz);
                m != 0 && !is_water_voxel(m)
            };
            if hit_solid(0, 0, 0)
                || hit_solid(1, 0, 0)
                || hit_solid(-1, 0, 0)
                || hit_solid(0, 1, 0)
                || hit_solid(0, -1, 0)
                || hit_solid(0, 0, 1)
                || hit_solid(0, 0, -1)
            {
                return ((s as f32 - 2.2) / steps as f32).max(0.18);
            }
        }
        1.0
    }

    /// Check if there is live spring/waterfall water right at or slightly below `(wx, wy, wz)`
    pub fn has_local_water(&self, wx: f32, wy: f32, wz: f32) -> bool {
        let (vx, vy, vz) = Self::world_to_voxel(wx, wy, wz);
        for dy in -2..=2 {
            for dz in -1..=1 {
                for dx in -1..=1 {
                    if is_water_voxel(self.get(vx + dx, vy + dy, vz + dz)) {
                        return true;
                    }
                }
            }
        }
        false
    }

    /// Headroom-aware walkable height query so unicorns walk smoothly inside carved caves,
    /// hoof-dug craters, under Yggdrasil's arch, and across braided root bridges!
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
        for isl in &self.islet_centers {
            if (wx - isl.x).hypot(wz - isl.z) < 8.5 && wy > SEA_LEVEL - 0.2 {
                return BiomeZone::SatelliteIslet;
            }
        }
        // Check if inside a carved grotto cave (solid roof directly overhead)
        let (vx, vy, vz) = Self::world_to_voxel(wx, wy + 2.6, wz);
        let mut ceiling_rock = 0;
        for dy in 0..8 {
            let m = self.get(vx, vy + dy, vz);
            if m == Mat::CliffSlate as u8 || m == Mat::DeepRock as u8 || m == Mat::MossStone as u8 {
                ceiling_rock += 1;
            }
        }
        if ceiling_rock >= 3 && r > 6.5 {
            return BiomeZone::CrystalCavern;
        }
        if wy < SEA_LEVEL + 0.25 && r > 28.0 {
            return BiomeZone::RainbowOcean;
        }
        if r < 12.0 && wy > 16.0 {
            return BiomeZone::YggdrasilSanctuary;
        }
        if (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z) < 10.5 {
            return BiomeZone::CocoaPuffMeadow;
        }
        if (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z) < 10.5 {
            return BiomeZone::RainbowCerealGlade;
        }
        if r > 30.0 && wy < 5.0 {
            return BiomeZone::RainbowBeach;
        }
        let ang = wz.atan2(wx);
        if ang > -0.45 && ang < 0.35 && r > 10.0 && r < 29.0 {
            return BiomeZone::CrystalWaterfall;
        }
        BiomeZone::MagicForest
    }

    pub fn generate(seed: u64) -> Self {
        let mut rng = Rng::new(seed ^ 0xA5A5_1337_BEEF);
        let theme = WorldTheme::from_seed(seed);

        // Randomize grove placements subtly per seed while keeping the South starter meadow welcoming!
        let cocoa_ang = rng.range(1.92, 2.38); // SW sector
        let cereal_ang = rng.range(0.68, 1.15); // SE sector
        let cocoa_center = Vec3::new(cocoa_ang.cos() * 22.0, 5.5, cocoa_ang.sin() * 22.0);
        let cereal_center = Vec3::new(cereal_ang.cos() * 22.0, 5.0, cereal_ang.sin() * 22.0);

        let mut world = Self {
            seed,
            theme,
            voxels: vec![0u8; WORLD_X * WORLD_Y * WORLD_Z],
            surface_y: vec![0u8; WORLD_X * WORLD_Z],
            dirty_chunks: vec![true; TOTAL_CHUNKS],
            lights: Vec::with_capacity(64),
            cocoa_grove_centers: Vec::new(),
            cereal_glade_centers: Vec::new(),
            moss_clearing_centers: Vec::new(),
            beach_points: Vec::new(),
            islet_centers: Vec::new(),
            spring_sources: Vec::new(),
            yggdrasil_sanctuary: Vec3::new(0.0, 19.5, 0.0),
            cocoa_center,
            cereal_center,
        };

        // 1. Expanded randomized archipelago terrain + satellite coral islets + theme-specific caldera/peaks
        world.build_mountain_terrain(&mut rng);
        world.rebuild_surface_map();

        // 2. Carve glowing subterranean Crystal Grotto caves & coastal natural stone arches!
        world.carve_caves_and_arches(&mut rng);
        world.rebuild_surface_map();

        // 3. Monumental randomized Yggdrasil World-Tree + braided root bridges reaching satellite islets!
        world.build_yggdrasil_world_tree(&mut rng);

        // 4. 1 to 3 randomized cascading Crystal Waterfalls & Geothermal Rainbow Springs!
        world.build_waterfalls_and_springs(&mut rng);

        // 5. Expanded Magic Forest, Cocoa Puff Orchards, Rainbow Cereal Atolls, Rune Circles & Shrooms!
        world.build_forest_and_groves(&mut rng);
        world.rebuild_surface_map();

        world
    }

    fn spiral_path_elevation(wx: f32, wz: f32, spin_dir: f32, summit_y: f32) -> (f32, f32) {
        let mut best_dist = 999.0f32;
        let mut best_y = 0.0f32;

        for i in 0..=64 {
            let t = i as f32 / 64.0;
            let pr = lerp(31.5, 9.6, t);
            let pang = 1.57 - t * (PI * 2.25) * spin_dir;
            let px = pr * pang.cos();
            let pz = pr * pang.sin();
            let d = (wx - px).hypot(wz - pz);
            if d < best_dist {
                best_dist = d;
                best_y = lerp(3.5, summit_y, smoothstep(0.0, 1.0, t));
            }
        }
        let prox = 1.0 - smoothstep(1.3, 3.3, best_dist);
        (prox, best_y)
    }

    fn build_mountain_terrain(&mut self, rng: &mut Rng) {
        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32; // ~12
        let noise_seed = (self.seed % 100_000) as i32;
        let spin_dir = if rng.chance(0.5) { 1.0 } else { -1.0 };

        // Generate 3-4 outer satellite sea-stack / rainbow coral islets around the main Yggdrasil mountain!
        let islet_count = 3 + (self.seed % 2) as usize;
        let mut islets: Vec<(f32, f32, f32, f32)> = Vec::new(); // (x, z, radius, height)
        for i in 0..islet_count {
            let ang = (i as f32) * (TAU / islet_count as f32) + rng.range(-0.35, 0.35) + 0.4;
            // Keep dead-south slightly clear for dramatic ocean vista
            let adj_ang = if (ang - PI * 0.5).abs() < 0.35 { ang + 0.55 } else { ang };
            let dist = rng.range(37.5, 42.5);
            let rad = rng.range(5.8, 8.2);
            let h = rng.range(4.8, 9.4);
            let ix = adj_ang.cos() * dist;
            let iz = adj_ang.sin() * dist;
            islets.push((ix, iz, rad, h));
            self.islet_centers.push(Vec3::new(ix, h, iz));
        }

        let summit_y = match self.theme {
            WorldTheme::AuroraFrostPeak => 21.2,
            WorldTheme::AmethystCaldera => 18.4,
            WorldTheme::CocoaPrismAtoll => 16.8,
            _ => 19.0,
        };
        self.yggdrasil_sanctuary = Vec3::new(0.0, summit_y + 0.3, 0.0);

        let lobes = rng.range(3.0, 6.0).round();
        let lobe_phase = rng.range(0.0, TAU);
        let terrace_strength = match self.theme {
            WorldTheme::CocoaPrismAtoll => 0.34,
            WorldTheme::AuroraFrostPeak => 0.16,
            _ => 0.24,
        };

        for vz in 0..WORLD_Z {
            let wz = (vz as f32 + 0.5) * VOXEL_SIZE - HALF_Z;
            for vx in 0..WORLD_X {
                let wx = (vx as f32 + 0.5) * VOXEL_SIZE - HALF_X;
                let r = wx.hypot(wz);
                let ang = wz.atan2(wx);

                let coast_warp = (fbm_2d(wx * 0.042, wz * 0.042, 3, noise_seed + 17) - 0.5) * 7.8
                    + (ang * lobes + lobe_phase).sin() * 1.9
                    + (ang * 3.0 + lobe_phase * 0.7).cos() * 1.6;
                let eff_r = (r + coast_warp).max(0.0);

                let island_rad = if self.theme == WorldTheme::CocoaPrismAtoll { 31.5 } else { 30.0 };
                let island_mask = 1.0 - smoothstep(island_rad, island_rad + 9.0, eff_r);
                let base_shelf = island_mask * 4.0;
                let mid_mountain = (1.0 - smoothstep(10.0, island_rad + 1.0, eff_r)).powf(1.28) * (summit_y - 5.2);
                let summit_plateau = (1.0 - smoothstep(7.5, 13.5, r)) * 2.8;

                let ridge = ridge_2d(wx * 0.058, wz * 0.058, 4, noise_seed + 41)
                    * (if self.theme == WorldTheme::AuroraFrostPeak { 4.2 } else { 3.1 })
                    * smoothstep(5.5, 14.0, r)
                    * island_mask;
                let micro = (fbm_2d(wx * 0.16, wz * 0.16, 3, noise_seed + 83) - 0.5) * 1.2 * island_mask;

                let raw_h = 0.7 + base_shelf + mid_mountain + summit_plateau + ridge + micro;
                let terrace = (raw_h * 0.44).floor() / 0.44;
                let mut h = lerp(raw_h, terrace, terrace_strength * smoothstep(4.5, 16.0, raw_h));

                // Amethyst Crystal Caldera theme: carve a dramatic ringed mountain caldera moat around Yggdrasil's central spire!
                if self.theme == WorldTheme::AmethystCaldera && r > 7.8 && r < 18.0 {
                    let moat_t = 1.0 - ((r - 12.2).abs() / 5.4).min(1.0);
                    let moat = moat_t * moat_t * (3.0 - 2.0 * moat_t);
                    h = lerp(h, 9.2, moat * 0.72);
                }

                // Satellite sea-stack islets rising gracefully out of the outer Rainbow Ocean!
                for &(ix, iz, irad, ih) in &islets {
                    let id = (wx - ix).hypot(wz - iz);
                    if id < irad + 4.5 {
                        let im = 1.0 - smoothstep(irad * 0.35, irad + 4.0, id);
                        let islet_h = 0.8 + im * im * ih + (fbm_2d(wx * 0.15, wz * 0.15, 2, noise_seed + 301) - 0.5) * 1.1 * im;
                        if islet_h > h {
                            h = islet_h;
                        }
                    }
                }

                // Flatten Yggdrasil Summit Sanctuary plateau
                let crown_flat = 1.0 - smoothstep(7.2, 12.0, r);
                h = lerp(h, summit_y, crown_flat);

                // Welcoming South Starter Clearing around (0, 26.0)
                let start_d = wx.hypot(wz - 26.0);
                if start_d < 8.5 {
                    let t = 1.0 - smoothstep(3.0, 8.5, start_d);
                    h = lerp(h, 5.0, t * 0.80);
                }

                // Cocoa Puff Meadow & Rainbow Cereal Glade amphitheaters
                let cocoa_d = (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z);
                if cocoa_d < 8.5 {
                    let t = 1.0 - smoothstep(2.5, 8.5, cocoa_d);
                    h = lerp(h, 5.8, t * 0.72);
                }
                let cereal_d = (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z);
                if cereal_d < 8.5 {
                    let t = 1.0 - smoothstep(2.5, 8.5, cereal_d);
                    h = lerp(h, 5.1, t * 0.75);
                }

                let (path_prox, path_y) = Self::spiral_path_elevation(wx, wz, spin_dir, summit_y);
                if path_prox > 0.01 && r > 9.0 && r < 33.5 {
                    h = lerp(h, path_y, path_prox * 0.88);
                }

                // Eastern Rainbow Lagoon cove
                let lagoon_d = (wx - 23.0).hypot(wz - 1.0);
                if lagoon_d < 7.2 {
                    let t = 1.0 - smoothstep(2.0, 7.2, lagoon_d);
                    h = lerp(h, 1.6, t * 0.86);
                }

                let top_vy = ((h / VOXEL_SIZE).round() as i32).clamp(1, WORLD_Y as i32 - 40);
                let n_col = fbm_2d(wx * 0.14, wz * 0.14, 3, noise_seed + 211);
                let is_path = path_prox > 0.54 && r > 9.2 && r < 32.0;

                for vy in 0..=top_vy {
                    let depth = top_vy - vy;
                    let mat = if depth == 0 {
                        if vy <= sea_vy - 2 {
                            if n_col > 0.56 && r > 22.0 {
                                Mat::PrismCoral as u8
                            } else {
                                Mat::RainbowSand as u8
                            }
                        } else if vy <= sea_vy + 5 {
                            if n_col > 0.44 {
                                Mat::RainbowSand as u8
                            } else {
                                Mat::PearlSand as u8
                            }
                        } else if is_path {
                            if hash3(vx as i32, vy, vz as i32) > 0.93 {
                                Mat::GoldenRune as u8
                            } else {
                                Mat::PathCobble as u8
                            }
                        } else if self.theme == WorldTheme::AuroraFrostPeak && vy >= 52 {
                            if n_col > 0.36 {
                                Mat::AlpineSnow as u8
                            } else {
                                Mat::StarlightMoss as u8
                            }
                        } else if self.theme == WorldTheme::AmethystCaldera && vy >= 58 && n_col > 0.58 {
                            Mat::CrystalAmethyst as u8
                        } else if r < 11.2 && vy >= 70 {
                            if n_col > 0.48 {
                                Mat::StarlightMoss as u8
                            } else {
                                Mat::EmeraldGrass as u8
                            }
                        } else if vy >= 74 {
                            if n_col > 0.58 {
                                Mat::AlpineSnow as u8
                            } else if n_col > 0.34 {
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
                        } else if self.theme == WorldTheme::AuroraFrostPeak && vy >= 52 {
                            Mat::AlpineSnow as u8
                        } else if depth <= 2 {
                            Mat::ForestMoss as u8
                        } else {
                            Mat::SoilRich as u8
                        }
                    } else if depth <= 14 {
                        // Buried Crystal Geodes hidden deep inside mountain cliffs waiting for Hoof Digging!
                        if depth >= 5 && hash3(vx as i32 / 2, vy / 2, vz as i32 / 2) > 0.965 {
                            Mat::CrystalGeode as u8
                        } else if (vy + vx as i32 / 4) % 8 == 0 {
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

    /// Carves 2-3 walkable glowing subterranean Crystal Grottos & coastal natural rock arches!
    fn carve_caves_and_arches(&mut self, rng: &mut Rng) {
        // 1. Carve 2 scenic walkthrough Crystal Grottos into the mid-mountain flanks
        for c in 0..2 {
            let ang = if c == 0 { rng.range(-2.6, -1.7) } else { rng.range(-0.85, -0.35) };
            let r_entry = 23.0;
            let r_deep = 12.5;
            let segs = 12;
            for s in 0..=segs {
                let t = s as f32 / segs as f32;
                let r = lerp(r_entry, r_deep, t);
                let a = ang + (t * PI).sin() * 0.25;
                let cx = a.cos() * r;
                let cz = a.sin() * r;
                let cy = lerp(7.2, 8.8, t);
                let rad = lerp(2.6, 3.2, (t * PI).sin());
                self.carve_ellipsoid(cx, cy, cz, rad, rad * 0.85, rad, true);
                if s == 6 || s == 11 {
                    self.lights.push(PointLightSeed {
                        pos: Vec3::new(cx, cy + 0.8, cz),
                        color: if c == 0 { [0.42, 0.90, 1.0] } else { [0.86, 0.48, 1.0] },
                        radius: 13.0,
                        intensity: 2.1,
                    });
                }
            }
        }

        // 2. Sculpt a dramatic Coastal Crystal & Basalt Sea-Arch rising out of the Rainbow Ocean!
        let arch_ang = rng.range(-2.9, -2.0);
        let ax = arch_ang.cos() * 34.0;
        let az = arch_ang.sin() * 34.0;
        let tx = -arch_ang.sin();
        let tz = arch_ang.cos();
        let span = 6.5;
        let mut prev = Vec3::new(ax - tx * span, 1.2, az - tz * span);
        for s in 1..=10 {
            let t = s as f32 / 10.0;
            let pos = Vec3::new(
                ax + tx * lerp(-span, span, t),
                1.2 + (t * PI).sin() * 8.6,
                az + tz * lerp(-span, span, t),
            );
            let mat = if s == 5 || s == 6 { Mat::CrystalAmethyst as u8 } else { Mat::MossStone as u8 };
            self.draw_capsule(prev, pos, 1.45, 1.35, mat, Some(Mat::CrystalCyan as u8));
            prev = pos;
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(ax, 10.5, az),
            color: [0.80, 0.50, 1.0],
            radius: 16.0,
            intensity: 2.2,
        });
    }

    fn carve_ellipsoid(&mut self, cx: f32, cy: f32, cz: f32, rx: f32, ry: f32, rz: f32, line_crystals: bool) {
        let (cvx, cvy, cvz) = Self::world_to_voxel(cx, cy, cz);
        let vx_r = (rx / VOXEL_SIZE).ceil() as i32 + 1;
        let vy_r = (ry / VOXEL_SIZE).ceil() as i32 + 1;
        let vz_r = (rz / VOXEL_SIZE).ceil() as i32 + 1;
        for dy in -vy_r..=vy_r {
            for dz in -vz_r..=vz_r {
                for dx in -vx_r..=vx_r {
                    let vx = cvx + dx;
                    let vy = cvy + dy;
                    let vz = cvz + dz;
                    if !Self::in_bounds(vx, vy, vz) || vy < 4 {
                        continue;
                    }
                    let p = Self::voxel_to_world(vx, vy, vz);
                    let nx = (p.x - cx) / rx;
                    let ny = (p.y - cy) / ry;
                    let nz = (p.z - cz) / rz;
                    let d = (nx * nx + ny * ny + nz * nz).sqrt();
                    if d < 0.92 {
                        self.set(vx, vy, vz, Mat::Air as u8);
                    } else if line_crystals && d < 1.12 && self.get(vx, vy, vz) != 0 {
                        if hash3(vx, vy, vz) > 0.88 {
                            let cm = if dy > 0 { Mat::CrystalCyan as u8 } else { Mat::CrystalAmethyst as u8 };
                            self.set(vx, vy, vz, cm);
                        }
                    }
                }
            }
        }
    }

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
                    let lump = (value_noise_3d(p.x * 0.68, p.y * 0.68, p.z * 0.68, seed) - 0.5) * 0.34;
                    if d <= 0.92 + lump {
                        let m = if let Some(am) = accent_mat {
                            if ny > 0.25 && value_noise_3d(p.x * 0.9, p.y * 0.9, p.z * 0.9, seed + 31) > 0.56 {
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
                                let spiral = ((wy * 0.56 + angle * 2.0).sin()).abs();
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
        let base_y = self.yggdrasil_sanctuary.y - 0.5;
        let trunk_top_y = (base_y + 15.8).min(38.0);
        let vy_start = (base_y / VOXEL_SIZE) as i32 - 8;
        let vy_end = (trunk_top_y / VOXEL_SIZE) as i32;
        let cx = (WORLD_X / 2) as i32;
        let cz = (WORLD_Z / 2) as i32;
        let twist_dir = if self.seed % 2 == 0 { 0.16 } else { -0.16 };
        let canopy_mat = self.theme.canopy_mat();
        let vein_mat = if self.theme == WorldTheme::AmethystCaldera {
            Mat::CrystalAmethyst as u8
        } else {
            Mat::YggSapVein as u8
        };

        // 1. Fluted, spiraling braided Yggdrasil trunk
        for vy in vy_start..=vy_end {
            let wy = (vy as f32 + 0.5) * VOXEL_SIZE;
            let t = clamp((wy - base_y) / (trunk_top_y - base_y), 0.0, 1.0);
            let base_rad = lerp(4.6, 2.3, t) + (1.0 - t).powf(3.0) * 1.6 + t.powf(3.0) * 0.9;
            let scan = ((base_rad + 1.6) / VOXEL_SIZE).ceil() as i32;

            for dz in -scan..=scan {
                let wz = dz as f32 * VOXEL_SIZE;
                for dx in -scan..=scan {
                    let wx = dx as f32 * VOXEL_SIZE;
                    let r = wx.hypot(wz);
                    let ang = wz.atan2(wx);
                    let twist = ang + (wy - base_y) * twist_dir;
                    let flute = (twist * 6.0).sin() * 0.42 * (1.0 - 0.3 * t);
                    let bark_n = (value_noise_3d(wx * 0.65, wy * 0.45, wz * 0.65, 91) - 0.5) * 0.28;
                    let surf_r = base_rad + flute + bark_n;

                    if r <= surf_r {
                        let in_arch_ns = wx.abs() < 2.1 && wy > base_y + 0.25 && wy < base_y + 4.3 - (wx * wx) * 0.26;
                        let in_arch_ew = wz.abs() < 2.1 && wy > base_y + 0.25 && wy < base_y + 4.3 - (wz * wz) * 0.26;
                        let in_core = r < 2.6 && wy > base_y + 0.25 && wy < base_y + 4.6;
                        if in_arch_ns || in_arch_ew || in_core {
                            continue;
                        }
                        let near_surf = r > surf_r - VOXEL_SIZE * 1.45;
                        let in_vein = (twist * 6.0).cos() > 0.89;
                        let mat = if near_surf && in_vein { vein_mat } else { Mat::YggBark as u8 };
                        self.set(cx + dx, vy, cz + dz, mat);
                    }
                }
            }
        }

        // Sacred Golden Rune Sanctuary Ring & Floating Heart Crystal
        for dz in -13..=13 {
            for dx in -13..=13 {
                let d = ((dx * dx + dz * dz) as f32).sqrt() * VOXEL_SIZE;
                if d < 2.7 && d > 1.8 {
                    self.set(cx + dx, (base_y / VOXEL_SIZE) as i32 + 1, cz + dz, Mat::GoldenRune as u8);
                }
            }
        }
        for dy in 0..7 {
            self.set(cx, (base_y / VOXEL_SIZE) as i32 + 18 + dy, cz, Mat::CrystalCyan as u8);
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, base_y + 3.2, 0.0),
            color: [1.0, 0.85, 0.40],
            radius: 19.0,
            intensity: 3.4,
        });

        // 2. Six colossal braided Yggdrasil Root Buttresses arching into the Rainbow Ocean (framing dead-south symmetrically!)
        for i in 0..6 {
            let base_ang = (i as f32) * (TAU / 6.0);
            let mut prev = Vec3::new(base_ang.cos() * 3.6, base_y + 2.8, base_ang.sin() * 3.6);
            let segs = 10;
            for s in 1..=segs {
                let t = s as f32 / segs as f32;
                let r = lerp(3.6, 37.5, t);
                let wiggle = (t * PI * 2.0 + i as f32 * 1.4).sin() * 0.12;
                let ang = base_ang + wiggle;
                let wx = ang.cos() * r;
                let wz = ang.sin() * r;
                let arch = (t * PI).sin() * 2.6;
                let wy = lerp(base_y + 2.0, SEA_LEVEL - 0.7, t.powf(0.88)) + arch * (if s >= 5 && s <= 8 { 1.15 } else { 0.45 });
                let next = Vec3::new(wx, wy, wz);
                let rad0 = lerp(1.48, 0.62, (s - 1) as f32 / segs as f32);
                let rad1 = lerp(1.48, 0.62, t);
                self.draw_capsule(prev, next, rad0, rad1, Mat::YggBark as u8, Some(vein_mat));
                if s == 4 || s == 8 {
                    self.lights.push(PointLightSeed {
                        pos: next.add(Vec3::new(0.0, 1.3, 0.0)),
                        color: [1.0, 0.78, 0.30],
                        radius: 12.0,
                        intensity: 1.5,
                    });
                }
                prev = next;
            }
        }

        // Walkable braided Yggdrasil Root Bridges extending out to each outer satellite sea-stack islet!
        let islets = self.islet_centers.clone();
        for isl in islets {
            let dir = Vec3::new(isl.x, 0.0, isl.z).norm();
            let shore_start = dir.scale(29.0);
            let y0 = self.approx_terrain_y(shore_start.x, shore_start.z);
            let y1 = self.approx_terrain_y(isl.x, isl.z);
            let p0 = Vec3::new(shore_start.x, y0.max(SEA_LEVEL + 0.6), shore_start.z);
            let mid = Vec3::new(
                lerp(shore_start.x, isl.x, 0.5),
                y0.max(y1).max(SEA_LEVEL + 2.2) + 2.1,
                lerp(shore_start.z, isl.z, 0.5),
            );
            let p1 = Vec3::new(isl.x, y1.max(SEA_LEVEL + 0.6), isl.z);
            self.draw_capsule(p0, mid, 1.15, 0.95, Mat::YggBark as u8, Some(vein_mat));
            self.draw_capsule(mid, p1, 0.95, 1.10, Mat::YggBark as u8, Some(vein_mat));
        }

        // 3. Seven sweeping cathedral limbs & themed multi-tier micro-voxel canopy!
        for i in 0..7 {
            let ang = (i as f32) * (TAU / 7.0) + rng.range(0.0, 0.25);
            let len = lerp(14.0, 20.5, (i % 3) as f32 / 2.0);
            let p0 = Vec3::new(ang.cos() * 1.6, trunk_top_y - 3.4, ang.sin() * 1.6);
            let p1 = Vec3::new(ang.cos() * (len * 0.55), trunk_top_y + 2.6, ang.sin() * (len * 0.55));
            let p2 = Vec3::new(ang.cos() * len, trunk_top_y + 4.8, ang.sin() * len);
            self.draw_capsule(p0, p1, 1.40, 0.90, Mat::YggBark as u8, Some(vein_mat));
            self.draw_capsule(p1, p2, 0.90, 0.44, Mat::YggBark as u8, Some(vein_mat));

            self.draw_organic_canopy(p1.x, (p1.y + 1.8).min(45.0), p1.z, 5.2, 2.6, 5.2, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 100 + i as i32 * 13);
            self.draw_organic_canopy(p2.x, (p2.y + 1.2).min(45.5), p2.z, 6.0, 2.8, 6.0, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 200 + i as i32 * 17);

            for v in 0..3 {
                let vt = 0.40 + v as f32 * 0.26;
                let vx_w = lerp(p1.x, p2.x, vt) + rng.range(-1.8, 1.8);
                let vz_w = lerp(p1.z, p2.z, vt) + rng.range(-1.8, 1.8);
                let top_y = lerp(p1.y, p2.y, vt);
                let vine_len = rng.range(3.5, 7.5);
                let (ivx, ivy_top, ivz) = Self::world_to_voxel(vx_w, top_y, vz_w);
                let steps = (vine_len / VOXEL_SIZE) as i32;
                for s in 0..steps {
                    let mat = if s % 4 == 0 { Mat::YggAuroraLeaf as u8 } else { canopy_mat };
                    self.set_if_air(ivx, ivy_top - s, ivz, mat);
                }
            }
        }

        // Crowning Aurora Dome atop Yggdrasil
        self.draw_organic_canopy(0.0, (trunk_top_y + 6.5).min(45.2), 0.0, 9.2, 3.8, 9.2, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 501);
        self.draw_organic_canopy(0.0, (trunk_top_y + 8.6).min(46.8), 0.0, 5.8, 2.4, 5.8, Mat::YggAuroraLeaf as u8, None, 509);
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, trunk_top_y + 3.0, 0.0),
            color: [0.42, 0.96, 0.86],
            radius: 28.0,
            intensity: 2.6,
        });
    }

    fn build_waterfalls_and_springs(&mut self, rng: &mut Rng) {
        // 1 to 3 cascading crystal waterfalls depending on seed!
        let wf_count = 1 + (self.seed % 3) as usize;
        let wf_angles = [0.06, -1.15, 2.85];
        for w in 0..wf_count {
            let base_ang = wf_angles[w] + rng.range(-0.18, 0.18);
            let steps = 50;
            for i in 0..=steps {
                let t = i as f32 / steps as f32;
                let r = lerp(10.0, 26.5, t);
                let ang = base_ang + (t * PI * 1.4).sin() * 0.08;
                let wx = ang.cos() * r;
                let wz = ang.sin() * r;
                let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
                if !Self::in_bounds(vx, 1, vz) {
                    continue;
                }
                let surf_vy = self.surface_y[vz as usize * WORLD_X + vx as usize] as i32;
                let half_w = if t > 0.72 { 5 } else { 3 };
                for dz in -half_w..=half_w {
                    for dx in -2..=2 {
                        let sx = (vx + dx).clamp(1, WORLD_X as i32 - 2);
                        let sz = (vz + dz).clamp(1, WORLD_Z as i32 - 2);
                        let col_vy = self.surface_y[sz as usize * WORLD_X + sx as usize] as i32;
                        let wy_i = col_vy.min(surf_vy + 1);
                        let wm = if t > 0.75 || (dx + dz) % 2 == 0 {
                            Mat::WaterfallFoam as u8
                        } else {
                            Mat::SpringWater as u8
                        };
                        self.set(sx, wy_i, sz, wm);
                        self.set(sx, (wy_i - 1).max(1), sz, Mat::CrystalCyan as u8);
                    }
                }
                if i == 0 {
                    let sy = self.approx_terrain_y(wx, wz);
                    self.spring_sources.push(Vec3::new(wx, sy, wz));
                }
            }
            // Flanking crystal spires at each waterfall head
            let hx = base_ang.cos() * 10.2;
            let hz = base_ang.sin() * 10.2;
            let hy = self.approx_terrain_y(hx, hz);
            self.draw_capsule(
                Vec3::new(hx, hy - 0.5, hz),
                Vec3::new(hx, hy + 3.4, hz),
                0.68,
                0.12,
                Mat::CrystalCyan as u8,
                None,
            );
            self.lights.push(PointLightSeed {
                pos: Vec3::new(hx, hy + 3.2, hz),
                color: [0.35, 0.90, 1.0],
                radius: 13.0,
                intensity: 1.9,
            });
        }

        // Geothermal Rainbow Tidepool Springs nestled on mid-mountain terraces!
        for s in 0..2 {
            let a = if s == 0 { -2.1 } else { 1.1 } + rng.range(-0.25, 0.25);
            let r = rng.range(15.5, 20.5);
            let px = a.cos() * r;
            let pz = a.sin() * r;
            let py = self.approx_terrain_y(px, pz);
            let (cvx, cvy, cvz) = Self::world_to_voxel(px, py, pz);
            for dz in -9..=9 {
                for dx in -9..=9 {
                    let d = ((dx * dx + dz * dz) as f32).sqrt();
                    if d < 7.2 {
                        self.set(cvx + dx, cvy - 1, cvz + dz, Mat::SpringWater as u8);
                        self.set(cvx + dx, cvy, cvz + dz, Mat::Air as u8);
                        self.set(cvx + dx, cvy + 1, cvz + dz, Mat::Air as u8);
                    } else if d < 9.0 {
                        self.set(cvx + dx, cvy - 1, cvz + dz, Mat::MossStone as u8);
                    }
                }
            }
            self.spring_sources.push(Vec3::new(px, py, pz));
            self.lights.push(PointLightSeed {
                pos: Vec3::new(px, py + 1.5, pz),
                color: [0.25, 0.92, 1.0],
                radius: 12.0,
                intensity: 1.7,
            });
        }
    }

    pub fn approx_terrain_y(&self, wx: f32, wz: f32) -> f32 {
        let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
        if !Self::in_bounds(vx, 1, vz) {
            return SEA_LEVEL;
        }
        let sy = self.surface_y[vz as usize * WORLD_X + vx as usize];
        (sy as f32 + 1.0) * VOXEL_SIZE
    }

    fn place_sylvan_pine(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 18.0 {
            return;
        }
        let height = rng.range(5.4, 9.6);
        let top = Vec3::new(wx + rng.range(-0.25, 0.25), base_y + height, wz + rng.range(-0.25, 0.25));
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), top, 0.34, 0.12, Mat::PineBark as u8, None);
        let needle_mat = if self.theme == WorldTheme::AuroraFrostPeak && rng.chance(0.45) {
            Mat::FrostYggCanopy as u8
        } else {
            Mat::PineNeedle as u8
        };
        for ti in 0..5 {
            let frac = ti as f32 / 4.0;
            let ty = base_y + height * (0.34 + frac * 0.66);
            let rad = lerp(2.25, 0.62, frac);
            self.draw_organic_canopy(wx, ty, wz, rad, rad * 0.62, rad, needle_mat, None, seed + ti * 19);
        }
    }

    fn place_unicorn_blossom_tree(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 18.5 {
            return;
        }
        let height = rng.range(4.8, 7.6);
        let fork = Vec3::new(wx + rng.range(-0.6, 0.6), base_y + height * 0.60, wz + rng.range(-0.6, 0.6));
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), fork, 0.35, 0.20, Mat::BlossomBark as u8, None);
        for b in 0..3 {
            let ba = (b as f32) * (TAU / 3.0) + rng.range(0.0, 0.8);
            let tip = fork.add(Vec3::new(ba.cos() * 2.0, height * 0.40, ba.sin() * 2.0));
            self.draw_capsule(fork, tip, 0.20, 0.11, Mat::BlossomBark as u8, None);
            let rad = rng.range(1.6, 2.3);
            self.draw_organic_canopy(tip.x, tip.y + 0.45, tip.z, rad, rad * 0.72, rad, Mat::BlossomPetal as u8, None, seed + b * 23);
        }
    }

    fn place_cocoa_puff_bush(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.7 {
            return;
        }
        self.draw_capsule(Vec3::new(wx, base_y - 0.4, wz), Vec3::new(wx, base_y + 2.1, wz), 0.30, 0.18, Mat::CocoaBark as u8, None);
        self.draw_organic_canopy(wx, base_y + 2.5, wz, 1.8, 1.25, 1.8, Mat::CocoaLeaf as u8, None, seed);
        for k in 0..6 {
            let a = (k as f32) * (TAU / 6.0) + rng.range(-0.2, 0.2);
            let px = wx + a.cos() * rng.range(1.0, 1.9);
            let pz = wz + a.sin() * rng.range(1.0, 1.9);
            let py = if k % 2 == 0 { base_y + rng.range(1.3, 2.0) } else { self.approx_terrain_y(px, pz) + 0.22 };
            let pr = rng.range(0.32, 0.44);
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
        let h = rng.range(1.5, 3.0);
        self.draw_capsule(Vec3::new(wx, base_y - 0.3, wz), Vec3::new(wx, base_y + h, wz), 0.22, 0.16, Mat::ShroomStem as u8, None);
        let cap_r = rng.range(0.85, 1.48);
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
        // 1. Cocoa Puff Meadow Grove (randomized around `self.cocoa_center`)
        for k in 0..6 {
            let a = (k as f32) * (TAU / 6.0) + rng.range(-0.3, 0.3);
            let r = rng.range(2.2, 6.2);
            let cx = self.cocoa_center.x + a.cos() * r;
            let cz = self.cocoa_center.z + a.sin() * r;
            self.place_cocoa_puff_bush(cx, cz, rng, 600 + k * 31);
            let y = self.approx_terrain_y(cx, cz);
            self.cocoa_grove_centers.push(Vec3::new(cx, y, cz));
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(self.cocoa_center.x, self.approx_terrain_y(self.cocoa_center.x, self.cocoa_center.z) + 2.4, self.cocoa_center.z),
            color: [1.0, 0.72, 0.40],
            radius: 15.0,
            intensity: 1.7,
        });

        // 2. Rainbow Cereal Dew-Glade (randomized around `self.cereal_center`)
        for k in 0..4 {
            let a = (k as f32) * (TAU / 4.0) + rng.range(-0.3, 0.3);
            let r = rng.range(2.0, 5.2);
            let cx = self.cereal_center.x + a.cos() * r;
            let cz = self.cereal_center.z + a.sin() * r;
            self.place_rainbow_cereal_basin(cx, cz, rng);
            let y = self.approx_terrain_y(cx, cz);
            self.cereal_glade_centers.push(Vec3::new(cx, y, cz));
        }

        // 3. Decorate each Satellite Sea-Stack Islet with a glowing Blossom/Crystal landmark & Rune Stone!
        let islets = self.islet_centers.clone();
        for (idx, isl) in islets.iter().enumerate() {
            let y = self.approx_terrain_y(isl.x, isl.z);
            if idx % 2 == 0 {
                self.place_unicorn_blossom_tree(isl.x, isl.z, rng, 3500 + idx as i32 * 41);
                self.place_rainbow_cereal_basin(isl.x + 2.4, isl.z - 1.6, rng);
            } else {
                self.draw_capsule(
                    Vec3::new(isl.x, y - 0.5, isl.z),
                    Vec3::new(isl.x, y + 4.5, isl.z),
                    0.85,
                    0.18,
                    Mat::CrystalAmethyst as u8,
                    Some(Mat::GoldenRune as u8),
                );
                self.place_cocoa_puff_bush(isl.x - 2.2, isl.z + 1.8, rng, 3700 + idx as i32 * 17);
            }
            self.lights.push(PointLightSeed {
                pos: Vec3::new(isl.x, y + 3.2, isl.z),
                color: if idx % 2 == 0 { [1.0, 0.65, 0.90] } else { [0.45, 0.95, 1.0] },
                radius: 14.0,
                intensity: 1.9,
            });
        }

        // 4. Coastal Rainbow Beach points
        for i in 0..22 {
            let a = (i as f32) * (TAU / 22.0);
            let r = 30.5;
            let bx = a.cos() * r;
            let bz = a.sin() * r;
            let by = self.approx_terrain_y(bx, bz);
            if by > SEA_LEVEL - 0.3 && by < SEA_LEVEL + 2.8 {
                self.beach_points.push(Vec3::new(bx, by, bz));
            }
        }

        // 5. Expanded Enchanted Forest (104 randomized Sylvan Pines & Unicorn Blossom trees!)
        let blossom_ratio = match self.theme {
            WorldTheme::SakuraArchipelago => 0.65,
            WorldTheme::CocoaPrismAtoll => 0.42,
            _ => 0.35,
        };
        for i in 0..108 {
            let ang = rng.range(-PI, PI);
            let r = rng.range(12.5, 30.0);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;

            // Keep starter scenic corridor clear
            if wx.abs() < 6.8 && wz > 14.0 {
                continue;
            }
            if (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z) < 6.0
                || (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z) < 6.0
            {
                continue;
            }
            if self.has_local_water(wx, self.approx_terrain_y(wx, wz), wz) {
                continue;
            }

            if rng.chance(blossom_ratio) {
                self.place_unicorn_blossom_tree(wx, wz, rng, 1000 + i * 37);
            } else {
                self.place_sylvan_pine(wx, wz, rng, 2000 + i * 41);
            }
        }

        // 6. Bioluminescent Mushroom Groves & Starlight Moss Clearings
        for i in 0..26 {
            let ang = (i as f32) * (TAU / 26.0) + rng.range(-0.14, 0.14);
            let r = rng.range(11.0, 27.5);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;
            if wx.abs() < 5.5 && wz > 16.0 {
                continue;
            }
            self.place_giant_shroom(wx, wz, rng);
            let y = self.approx_terrain_y(wx, wz);
            if i % 2 == 0 {
                self.moss_clearing_centers.push(Vec3::new(wx, y, wz));
            }
            if i % 5 == 0 {
                self.lights.push(PointLightSeed {
                    pos: Vec3::new(wx, y + 2.0, wz),
                    color: [0.38, 0.78, 1.0],
                    radius: 10.0,
                    intensity: 1.35,
                });
            }
        }
    }

    pub fn rebuild_surface_map(&mut self) {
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
