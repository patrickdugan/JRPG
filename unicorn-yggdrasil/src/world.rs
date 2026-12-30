//! Infinite Streaming Micro-Voxel World Engine (`32x224x32` column chunks at `0.25m`, `4x4x4 = 1m` Minecraft blocks)!
//! Zero world barriers, zero end-of-world fall-off!
//! Features:
//!   - Home Yggdrasil Archipelago (`ccx, ccz in -8..8`, 7 randomized world themes, braided World-Tree,
//!     floating sky-crystal islets, coastal sea-arches, grottos, waterfalls, mountain lakes & South Surf Pier).
//!   - Infinite Archipelago Islands scattered across `88m x 88m` ocean sectors in 6 distinct island archetypes
//!     (Cocoa Puff Volcano Atoll, Rainbow Cereal Coral Isle, Sakura Pagoda Isle, Amethyst Crystal Spire Isle,
//!      Aurora Frost Glacier Isle, and Ancient Meta-Concrete Ruin Isle).
//!   - A Massive Randomly Generated Primary Continent (`~380m x 300m`, anchored ~140m offshore in a random heading
//!     per seed) PLUS infinite procedural macro-continents beyond — complete with beaches, emerald forests,
//!     cocoa savannahs, sakura valleys, inland rivers/lakes, and 40m alpine/crystal/volcanic mountain ranges!

use crate::genetics::DietKind;
use crate::materials::{is_walkable_surface, is_water_voxel, Mat};
use crate::math::{clamp, fbm_2d, hash3, lerp, ridge_2d, smoothstep, value_noise_3d, Rng, Vec3, SEA_LEVEL};
use std::collections::{HashMap, HashSet};
use std::f32::consts::{PI, TAU};

pub const CHUNK_SIZE: usize = 32;
pub const CHUNKS_Y: usize = 7;
pub const WORLD_Y: usize = CHUNKS_Y * CHUNK_SIZE; // 224 voxels = 56.0m vertical height
pub const VOXEL_SIZE: f32 = 0.25;                 // 4x4x4 micro-voxels = EXACT 1.00m Minecraft block!
pub const COL_WORLD_SPAN: f32 = (CHUNK_SIZE as f32) * VOXEL_SIZE; // 8.0m per column

/// Home Yggdrasil synchronous generation radius in chunk columns (-8..8 -> -64m..+64m)
pub const HOME_COL_MIN: i32 = -8;
pub const HOME_COL_MAX: i32 = 7;

/// Active streaming render radius around the player (`21` columns = `168m` in every direction = `336m` span!)
pub const STREAM_RADIUS_COLS: i32 = 21;
/// Distance beyond which GPU meshes & unedited procedural distant columns are cleanly recycled
pub const UNLOAD_RADIUS_COLS: i32 = 25;

/// Spacing of the infinite archipelago island grid
pub const ISLAND_SECTOR_SIZE: f32 = 88.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WorldTheme {
    EmeraldSpire = 0,
    SakuraArchipelago = 1,
    AmethystCaldera = 2,
    AuroraFrostPeak = 3,
    CocoaPrismAtoll = 4,
    ObsidianTwinPeaks = 5,
    RainbowCoralReefs = 6,
}

impl WorldTheme {
    pub const COUNT: usize = 7;
    pub fn from_seed(seed: u64) -> Self {
        match (seed.wrapping_sub(2026) % Self::COUNT as u64) as usize {
            0 => Self::EmeraldSpire,
            1 => Self::SakuraArchipelago,
            2 => Self::AmethystCaldera,
            3 => Self::AuroraFrostPeak,
            4 => Self::CocoaPrismAtoll,
            5 => Self::ObsidianTwinPeaks,
            _ => Self::RainbowCoralReefs,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::EmeraldSpire => "Emerald Yggdrasil Spire",
            Self::SakuraArchipelago => "Sakura Blossom Archipelago",
            Self::AmethystCaldera => "Amethyst Crystal Caldera",
            Self::AuroraFrostPeak => "Aurora Frost-Peak Sanctuary",
            Self::CocoaPrismAtoll => "Cocoa-Prism Root Atoll",
            Self::ObsidianTwinPeaks => "Obsidian Twin-Peaks Volcano",
            Self::RainbowCoralReefs => "Sunken Rainbow Coral Reefs",
        }
    }
    pub fn canopy_mat(self) -> u8 {
        match self {
            Self::SakuraArchipelago => Mat::RoseYggCanopy as u8,
            Self::AuroraFrostPeak => Mat::FrostYggCanopy as u8,
            Self::RainbowCoralReefs => Mat::YggAuroraLeaf as u8,
            _ => Mat::YggCanopy as u8,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IslandArchetype {
    CocoaVolcano = 0,
    RainbowCoral = 1,
    SakuraPagoda = 2,
    AmethystSpire = 3,
    AuroraGlacier = 4,
    RuinSanctuary = 5,
}

impl IslandArchetype {
    pub fn from_u64(v: u64) -> Self {
        match v % 6 {
            0 => Self::CocoaVolcano,
            1 => Self::RainbowCoral,
            2 => Self::SakuraPagoda,
            3 => Self::AmethystSpire,
            4 => Self::AuroraGlacier,
            _ => Self::RuinSanctuary,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::CocoaVolcano => "Cocoa Volcano Atoll",
            Self::RainbowCoral => "Rainbow Cereal Coral Isle",
            Self::SakuraPagoda => "Sakura Blossom Isle",
            Self::AmethystSpire => "Amethyst Crystal Isle",
            Self::AuroraGlacier => "Aurora Frost Glacier Isle",
            Self::RuinSanctuary => "Ancient Meta-Ruin Isle",
        }
    }
}

#[derive(Clone, Debug)]
pub struct IslandInfo {
    pub id: u64,
    pub name: String,
    pub center_x: f32,
    pub center_z: f32,
    pub radius: f32,
    pub peak_height: f32,
    pub archetype: IslandArchetype,
}

#[derive(Clone, Debug)]
pub struct ContinentSpec {
    pub name: String,
    pub center_x: f32,
    pub center_z: f32,
    pub dir_angle: f32,
    pub major_rad: f32,
    pub minor_rad: f32,
    pub axis_x: f32,
    pub axis_z: f32,
    pub perp_x: f32,
    pub perp_z: f32,
    pub theme_variant: u8,
}

#[derive(Clone, Debug)]
pub struct PointLightSeed {
    pub pos: Vec3,
    pub color: [f32; 3],
    pub radius: f32,
    pub intensity: f32,
}

#[derive(Clone, Debug)]
pub struct StreamedFeatureSpawn {
    pub foods: Vec<(DietKind, Vec3)>,
    pub lights: Vec<PointLightSeed>,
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
    UnchartedIsland,
    ContinentCoast,
    ContinentForest,
    ContinentHighlands,
    ContinentVolcanicPeaks,
}

impl BiomeZone {
    pub fn label(self) -> &'static str {
        match self {
            BiomeZone::RainbowOcean => "Endless Rainbow Sea",
            BiomeZone::RainbowBeach => "Prismatic Shoreline",
            BiomeZone::CocoaPuffMeadow => "Cocoa Puff Meadow",
            BiomeZone::RainbowCerealGlade => "Rainbow Cereal Dew-Glade",
            BiomeZone::MagicForest => "Whispering Unicorn Forest",
            BiomeZone::CrystalWaterfall => "Crystal Waterfall Terrace",
            BiomeZone::CrystalCavern => "Glowing Crystal Grotto",
            BiomeZone::SatelliteIslet => "Outer Rainbow Sea-Stack",
            BiomeZone::YggdrasilSanctuary => "Yggdrasil Crown Sanctuary",
            BiomeZone::UnchartedIsland => "Distant Archipelago Island",
            BiomeZone::ContinentCoast => "Continent Golden Coast",
            BiomeZone::ContinentForest => "Continent Wildlands",
            BiomeZone::ContinentHighlands => "Continent Alpine Highlands",
            BiomeZone::ContinentVolcanicPeaks => "Continent Crystal Peaks",
        }
    }
}

/// Compact vertical micro-voxel column (`32 x alloc_y x 32`, growing dynamically in 32-voxel slabs up to 224).
/// Pure open-ocean columns keep `alloc_y = 0` (`0 bytes` of voxel RAM!).
#[derive(Clone, Debug)]
pub struct ChunkColumn {
    pub alloc_y: usize,
    pub voxels: Vec<u8>,
    pub surface_y: [u8; CHUNK_SIZE * CHUNK_SIZE],
    pub pinned: bool,        // Home Yggdrasil columns stay cached in RAM
    pub player_edited: bool, // Any column touched by Poop-Build / Hoof-Dig / Springs persists forever!
}

impl ChunkColumn {
    pub fn empty(pinned: bool) -> Self {
        Self {
            alloc_y: 0,
            voxels: Vec::new(),
            surface_y: [0u8; CHUNK_SIZE * CHUNK_SIZE],
            pinned,
            player_edited: false,
        }
    }

    pub fn with_height(req_y: usize, pinned: bool) -> Self {
        let alloc_y = ((req_y + CHUNK_SIZE - 1) / CHUNK_SIZE * CHUNK_SIZE).min(WORLD_Y);
        Self {
            alloc_y,
            voxels: vec![0u8; CHUNK_SIZE * alloc_y * CHUNK_SIZE],
            surface_y: [0u8; CHUNK_SIZE * CHUNK_SIZE],
            pinned,
            player_edited: false,
        }
    }

    #[inline]
    pub fn ensure_height(&mut self, req_y: usize) {
        if req_y <= self.alloc_y {
            return;
        }
        let next_y = ((req_y + CHUNK_SIZE - 1) / CHUNK_SIZE * CHUNK_SIZE).min(WORLD_Y);
        self.voxels.resize(CHUNK_SIZE * next_y * CHUNK_SIZE, 0);
        self.alloc_y = next_y;
    }

    #[inline]
    pub fn lidx(lx: usize, vy: usize, lz: usize) -> usize {
        (vy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx
    }

    #[inline]
    pub fn get_local(&self, lx: usize, vy: usize, lz: usize) -> u8 {
        if vy >= self.alloc_y {
            return 0;
        }
        self.voxels[Self::lidx(lx, vy, lz)]
    }

    #[inline]
    pub fn set_local(&mut self, lx: usize, vy: usize, lz: usize, mat: u8) {
        if vy >= WORLD_Y {
            return;
        }
        if mat != 0 {
            self.ensure_height(vy + 1);
        } else if vy >= self.alloc_y {
            return;
        }
        self.voxels[Self::lidx(lx, vy, lz)] = mat;
    }

    pub fn rebuild_surface_map(&mut self) {
        if self.alloc_y == 0 {
            self.surface_y.fill(0);
            return;
        }
        for lz in 0..CHUNK_SIZE {
            for lx in 0..CHUNK_SIZE {
                let mut top = 0u8;
                for vy in (1..self.alloc_y).rev() {
                    let m = self.voxels[Self::lidx(lx, vy, lz)];
                    if is_walkable_surface(m) {
                        top = vy as u8;
                        break;
                    }
                }
                self.surface_y[lz * CHUNK_SIZE + lx] = top;
            }
        }
    }
}

pub struct VoxelWorld {
    pub seed: u64,
    pub noise_seed: i32,
    pub theme: WorldTheme,
    pub continent: ContinentSpec,
    pub columns: HashMap<(i32, i32), ChunkColumn>,
    /// Columns whose procedural terrain has been evaluated (includes 0-byte open-ocean markers so we never re-scan!)
    pub generated_cols: HashSet<(i32, i32)>,
    /// Subchunks `(ccx, cy, ccz)` waiting for greedy re-meshing
    pub dirty_subchunks: HashSet<(i32, usize, i32)>,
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
    pub fn in_y_bounds(y: i32) -> bool {
        y >= 0 && (y as usize) < WORLD_Y
    }

    /// Always returns true horizontally (infinite world!), checking only vertical ceiling `0..224`.
    #[inline]
    pub fn in_bounds(_x: i32, y: i32, _z: i32) -> bool {
        Self::in_y_bounds(y)
    }

    #[inline]
    pub fn is_home_col(ccx: i32, ccz: i32) -> bool {
        ccx >= HOME_COL_MIN && ccx <= HOME_COL_MAX && ccz >= HOME_COL_MIN && ccz <= HOME_COL_MAX
    }

    #[inline]
    pub fn voxel_to_col(vx: i32, vz: i32) -> (i32, i32, usize, usize) {
        let ccx = vx.div_euclid(CHUNK_SIZE as i32);
        let ccz = vz.div_euclid(CHUNK_SIZE as i32);
        let lx = vx.rem_euclid(CHUNK_SIZE as i32) as usize;
        let lz = vz.rem_euclid(CHUNK_SIZE as i32) as usize;
        (ccx, ccz, lx, lz)
    }

    #[inline]
    pub fn world_to_voxel(wx: f32, wy: f32, wz: f32) -> (i32, i32, i32) {
        (
            (wx / VOXEL_SIZE).floor() as i32,
            (wy / VOXEL_SIZE).floor() as i32,
            (wz / VOXEL_SIZE).floor() as i32,
        )
    }

    #[inline]
    pub fn voxel_to_world(vx: i32, vy: i32, vz: i32) -> Vec3 {
        Vec3::new(
            (vx as f32 + 0.5) * VOXEL_SIZE,
            (vy as f32 + 0.5) * VOXEL_SIZE,
            (vz as f32 + 0.5) * VOXEL_SIZE,
        )
    }

    #[inline]
    pub fn world_to_col(wx: f32, wz: f32) -> (i32, i32) {
        (
            (wx / COL_WORLD_SPAN).floor() as i32,
            (wz / COL_WORLD_SPAN).floor() as i32,
        )
    }

    #[inline]
    pub fn get(&self, x: i32, y: i32, z: i32) -> u8 {
        if !Self::in_y_bounds(y) {
            return 0;
        }
        let (ccx, ccz, lx, lz) = Self::voxel_to_col(x, z);
        if let Some(col) = self.columns.get(&(ccx, ccz)) {
            col.get_local(lx, y as usize, lz)
        } else {
            0
        }
    }

    /// Direct write during initial Home generation (auto-allocates column if inside home bounds or already present).
    #[inline]
    pub fn set(&mut self, x: i32, y: i32, z: i32, mat: u8) {
        if !Self::in_y_bounds(y) {
            return;
        }
        let (ccx, ccz, lx, lz) = Self::voxel_to_col(x, z);
        let pinned = Self::is_home_col(ccx, ccz);
        let col = self
            .columns
            .entry((ccx, ccz))
            .or_insert_with(|| ChunkColumn::empty(pinned));
        col.set_local(lx, y as usize, lz, mat);
    }

    #[inline]
    pub fn set_if_air(&mut self, x: i32, y: i32, z: i32, mat: u8) {
        if self.get(x, y, z) == 0 {
            self.set(x, y, z, mat);
        }
    }

    /// Live runtime voxel mutation ANYWHERE in the infinite world!
    /// Auto-loads target column if needed, marks column `player_edited = true` so your builds persist forever,
    /// and marks owning + seam-adjacent `32^3` subchunks dirty for `<1.5ms` incremental GPU re-meshing!
    pub fn set_live(&mut self, x: i32, y: i32, z: i32, mat: u8) -> bool {
        if !Self::in_y_bounds(y) {
            return false;
        }
        let (ccx, ccz, lx, lz) = Self::voxel_to_col(x, z);
        let uy = y as usize;
        if !self.generated_cols.contains(&(ccx, ccz)) {
            let _ = self.generate_streaming_column(ccx, ccz);
        }
        let pinned = Self::is_home_col(ccx, ccz);
        let col = self
            .columns
            .entry((ccx, ccz))
            .or_insert_with(|| ChunkColumn::empty(pinned));
        if col.get_local(lx, uy, lz) == mat {
            return false;
        }
        col.set_local(lx, uy, lz, mat);
        col.player_edited = true;

        // Recompute single-column surface_y cleanly
        let mut top = 0u8;
        for vy in (1..col.alloc_y).rev() {
            if is_walkable_surface(col.get_local(lx, vy, lz)) {
                top = vy as u8;
                break;
            }
        }
        col.surface_y[lz * CHUNK_SIZE + lx] = top;

        let cy = uy / CHUNK_SIZE;
        let ly = uy % CHUNK_SIZE;

        let cx_lo = if lx == 0 { ccx - 1 } else { ccx };
        let cx_hi = if lx == CHUNK_SIZE - 1 { ccx + 1 } else { ccx };
        let cy_lo = if ly == 0 && cy > 0 { cy - 1 } else { cy };
        let cy_hi = if ly == CHUNK_SIZE - 1 && cy + 1 < CHUNKS_Y { cy + 1 } else { cy };
        let cz_lo = if lz == 0 { ccz - 1 } else { ccz };
        let cz_hi = if lz == CHUNK_SIZE - 1 { ccz + 1 } else { ccz };

        for ncy in cy_lo..=cy_hi {
            for ncz in cz_lo..=cz_hi {
                for ncx in cx_lo..=cx_hi {
                    if self.columns.contains_key(&(ncx, ncz)) {
                        self.dirty_subchunks.insert((ncx, ncy, ncz));
                    }
                }
            }
        }
        true
    }

    pub fn mark_column_dirty(&mut self, ccx: i32, ccz: i32) {
        if let Some(col) = self.columns.get(&(ccx, ccz)) {
            let max_cy = ((col.alloc_y + CHUNK_SIZE - 1) / CHUNK_SIZE).min(CHUNKS_Y);
            for cy in 0..max_cy {
                self.dirty_subchunks.insert((ccx, cy, ccz));
            }
        }
    }

    pub fn raycast_camera_hit(&self, origin: Vec3, target: Vec3) -> f32 {
        let delta = target.sub(origin);
        let dist = delta.len();
        if dist < 2.2 {
            return 1.0;
        }
        let steps = (dist / 0.25).ceil() as i32;
        for s in 3..=steps {
            let t = s as f32 / steps as f32;
            let p = origin.add(delta.scale(t));
            let (vx, vy, vz) = Self::world_to_voxel(p.x, p.y, p.z);
            let m = self.get(vx, vy, vz);
            if is_walkable_surface(m) {
                return ((s as f32 - 2.0) / steps as f32).max(2.6 / dist);
            }
        }
        1.0
    }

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

    /// Queries solid walkable ground height ANYWHERE in the infinite world!
    /// Uses exact loaded micro-voxels when resident (supporting bridges, caves, Minecraft concrete buildings),
    /// and seamlessly falls back to deterministic infinite seabed/island/continent height so nothing ever falls off!
    pub fn query_ground_height(&self, wx: f32, wz: f32, ref_y: f32) -> f32 {
        let vx = (wx / VOXEL_SIZE).floor() as i32;
        let vz = (wz / VOXEL_SIZE).floor() as i32;
        let (ccx, ccz, lx, lz) = Self::voxel_to_col(vx, vz);

        if let Some(col) = self.columns.get(&(ccx, ccz)) {
            if col.alloc_y == 0 {
                return 0.65;
            }
            let max_vy = (((ref_y + 2.2) / VOXEL_SIZE).floor() as i32)
                .clamp(1, (col.alloc_y as i32 - 1).max(1));
            for vy in (1..=max_vy).rev() {
                let m = col.get_local(lx, vy as usize, lz);
                if is_walkable_surface(m) {
                    let mut clear = true;
                    for h in 1..=6 {
                        let above = col.get_local(lx, (vy + h) as usize, lz);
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
            let sy = col.surface_y[lz * CHUNK_SIZE + lx];
            if sy > 0 {
                return (sy as f32 + 1.0) * VOXEL_SIZE;
            }
            return 0.65;
        }

        // Seamless analytic fallback outside currently streamed columns -> NEVER drops into void!
        let (h, _, _) = self.sample_outer_terrain(wx, wz);
        h.max(0.65)
    }

    pub fn query_smooth_ground(&self, wx: f32, wz: f32, ref_y: f32) -> f32 {
        let h0 = self.query_ground_height(wx, wz, ref_y);
        let r = 0.28;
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

    pub fn approx_terrain_y(&self, wx: f32, wz: f32) -> f32 {
        let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
        let (ccx, ccz, lx, lz) = Self::voxel_to_col(vx, vz);
        if let Some(col) = self.columns.get(&(ccx, ccz)) {
            let sy = col.surface_y[lz * CHUNK_SIZE + lx];
            if sy > 0 {
                return (sy as f32 + 1.0) * VOXEL_SIZE;
            }
        }
        let (h, _, _) = self.sample_outer_terrain(wx, wz);
        h.max(0.65)
    }

    // =========================================================================
    // INFINITE ARCHIPELAGO ISLANDS & RANDOMLY GENERATED CONTINENT MATH!
    // =========================================================================

    fn make_continent_spec(seed: u64) -> ContinentSpec {
        let mut rng = Rng::new(seed ^ 0xC047_14E4_7777);
        // Place the Primary Randomly Generated Continent ~295m center (~130-150m nearest beach!)
        // in a randomized compass heading per seed so every seed has a brand-new voyage!
        let dir_angle = rng.range(-PI, PI);
        let center_dist = rng.range(275.0, 315.0);
        let center_x = dir_angle.cos() * center_dist;
        let center_z = dir_angle.sin() * center_dist;
        let major_rad = rng.range(165.0, 210.0);
        let minor_rad = rng.range(125.0, 160.0);
        let rot = dir_angle + rng.range(-0.6, 0.6);
        let theme_variant = (rng.next_u64() % 5) as u8;

        let prefixes = [
            "Aurelia", "Solstice", "Valkyrie", "Celestia", "Hyperion",
            "Prismara", "Elysium", "Starfall", "Sylvaria", "Avalon",
        ];
        let suffixes = [
            "Prime Continent", "Prism Continent", "Highland Continent",
            "Wilds Continent", "Crown Continent", "Crystal Continent",
        ];
        let name = format!(
            "{} {}",
            prefixes[rng.range_usize(0, prefixes.len())],
            suffixes[rng.range_usize(0, suffixes.len())],
        );

        ContinentSpec {
            name,
            center_x,
            center_z,
            dir_angle,
            major_rad,
            minor_rad,
            axis_x: rot.cos(),
            axis_z: rot.sin(),
            perp_x: -rot.sin(),
            perp_z: rot.cos(),
            theme_variant,
        }
    }

    /// Deterministically resolves the optional Archipelago Island in sector `(sx, sz)`.
    pub fn island_in_sector(&self, sx: i32, sz: i32) -> Option<IslandInfo> {
        // Reserve sector (0, 0) exclusively for Yggdrasil Home Archipelago
        if sx == 0 && sz == 0 {
            return None;
        }
        let h_raw = hash3(sx.wrapping_mul(31), self.noise_seed, sz.wrapping_mul(47));
        let is_near_ring = sx.abs() <= 1 && sz.abs() <= 1;
        // Guarantee abundant discoverable islands around Yggdrasil (90% near ring, 72% infinite ocean!)
        let threshold = if is_near_ring { 0.10 } else { 0.28 };
        if h_raw < threshold {
            return None;
        }

        let h2 = hash3(sx.wrapping_mul(73) + 11, self.noise_seed + 5, sz.wrapping_mul(19) - 3);
        let h3 = hash3(sx.wrapping_mul(13) - 7, self.noise_seed + 17, sz.wrapping_mul(61) + 9);
        let h4 = hash3(sx.wrapping_mul(97) + 3, self.noise_seed + 29, sz.wrapping_mul(23) + 5);

        let jitter_x = (h2 - 0.5) * (ISLAND_SECTOR_SIZE * 0.44);
        let jitter_z = (h3 - 0.5) * (ISLAND_SECTOR_SIZE * 0.44);
        let mut cx = (sx as f32) * ISLAND_SECTOR_SIZE + jitter_x;
        let mut cz = (sz as f32) * ISLAND_SECTOR_SIZE + jitter_z;

        // Keep safe open surf channel around Home Yggdrasil (r >= 78m)
        let r0 = cx.hypot(cz);
        if r0 < 78.0 {
            let scale = 80.0 / r0.max(1.0);
            cx *= scale;
            cz *= scale;
        }

        // Skip placing standalone islands deep inside dry continental interior
        if self.continent_mask(cx, cz) > 0.32 {
            return None;
        }

        let radius = lerp(11.0, 21.0, h4);
        let peak_height = lerp(8.5, 19.5, hash3(sx + 41, self.noise_seed + 71, sz - 19));
        let arch_hash = ((sx as i64).wrapping_mul(73856093) ^ (sz as i64).wrapping_mul(19349663) ^ (self.seed as i64)) as u64;
        let archetype = IslandArchetype::from_u64(arch_hash);

        let adj = [
            "Whispering", "Prismatic", "Sunlit", "Shimmering", "Velvet",
            "Gilded", "Starlit", "Emerald", "Sunken", "Radiant",
        ];
        let name = format!("{} {}", adj[(arch_hash as usize / 6) % adj.len()], archetype.label());

        Some(IslandInfo {
            id: arch_hash,
            name,
            center_x: cx,
            center_z: cz,
            radius,
            peak_height,
            archetype,
        })
    }

    /// Evaluates smooth `[0.0 .. 1.0]` continental landmass mask anywhere in infinite 2D space!
    /// Combines the Guaranteed Primary Discovery Continent (~135m offshore) + Endless Far Macro-Continents!
    #[inline]
    pub fn continent_mask(&self, wx: f32, wz: f32) -> f32 {
        let r_origin = wx.hypot(wz);
        // Protect Home Yggdrasil sea ring (keep r < 118m open ocean / archipelago islands!)
        let home_clear = smoothstep(106.0, 134.0, r_origin);
        if home_clear <= 0.001 {
            return 0.0;
        }

        // 1. Guaranteed Primary Randomly Generated Discovery Continent
        let dx = wx - self.continent.center_x;
        let dz = wz - self.continent.center_z;
        let u = (dx * self.continent.axis_x + dz * self.continent.axis_z) / self.continent.major_rad;
        let v = (dx * self.continent.perp_x + dz * self.continent.perp_z) / self.continent.minor_rad;
        let warp = (fbm_2d(wx * 0.0085, wz * 0.0085, 4, self.noise_seed + 601) - 0.5) * 0.62
            + (fbm_2d(wx * 0.022, wz * 0.022, 3, self.noise_seed + 643) - 0.5) * 0.24;
        let ellip_d = u.hypot(v) + warp;
        let primary = 1.0 - smoothstep(0.62, 1.08, ellip_d);

        // 2. Infinite Far Procedural Macro-Continents anywhere across the endless ocean (`r > 420m`)!
        let far_gate = smoothstep(380.0, 500.0, r_origin);
        let far_macro = if far_gate > 0.001 {
            let n = fbm_2d(wx * 0.0024, wz * 0.0024, 4, self.noise_seed + 911);
            let detail = (fbm_2d(wx * 0.011, wz * 0.011, 3, self.noise_seed + 977) - 0.5) * 0.16;
            smoothstep(0.51, 0.72, n + detail) * far_gate
        } else {
            0.0
        };

        primary.max(far_macro) * home_clear
    }

    /// Evaluates outer procedural terrain height, surface archetype hint, and river/water flag anywhere outside Home Yggdrasil!
    /// Returns `(height_m, kind_code, is_inland_water)` where:
    /// `kind_code`: `0` = ocean seabed, `1..=6` = island archetype + 1, `10` = Continent!
    pub fn sample_outer_terrain(&self, wx: f32, wz: f32) -> (f32, u8, bool) {
        let mut h = 0.45f32;
        let mut kind = 0u8;
        let mut inland_water = false;

        // 1. Evaluate Continent Terrain (beaches, forests, inland river valleys, lakes & 38m mountain peaks!)
        let cm = self.continent_mask(wx, wz);
        if cm > 0.01 {
            let plains = fbm_2d(wx * 0.018, wz * 0.018, 4, self.noise_seed + 701);
            let ridges = ridge_2d(wx * 0.013, wz * 0.013, 4, self.noise_seed + 733);
            let micro = (fbm_2d(wx * 0.085, wz * 0.085, 3, self.noise_seed + 769) - 0.5) * 1.4;

            // Smooth coastal rise -> lush foothills -> towering continental mountain range!
            let coast_shelf = smoothstep(0.02, 0.22, cm) * 4.2;
            let rolling = smoothstep(0.14, 0.55, cm) * (4.5 + plains * 8.5);
            let mountain_mask = smoothstep(0.32, 0.85, cm) * smoothstep(0.38, 0.82, ridges);
            let peaks = mountain_mask * 26.5;

            let mut ch = 0.8 + coast_shelf + rolling + peaks + micro * cm;

            // Carved winding continental rivers & high alpine lakes!
            let river_n = (fbm_2d(wx * 0.012, wz * 0.012, 3, self.noise_seed + 821) - 0.5).abs();
            if cm > 0.16 && ch < 13.5 && river_n < 0.036 {
                let rt = 1.0 - smoothstep(0.010, 0.036, river_n);
                ch = lerp(ch, 3.3, rt * 0.90);
                if rt > 0.45 && ch <= 4.35 {
                    inland_water = true;
                }
            }

            if ch > h {
                h = ch;
                kind = 10;
            }
        }

        // 2. Check nearby Archipelago Island sectors (3x3 neighborhood around world sector)
        let sx0 = (wx / ISLAND_SECTOR_SIZE).round() as i32;
        let sz0 = (wz / ISLAND_SECTOR_SIZE).round() as i32;
        for dsz in -1..=1 {
            for dsx in -1..=1 {
                if let Some(isl) = self.island_in_sector(sx0 + dsx, sz0 + dsz) {
                    let dx = wx - isl.center_x;
                    let dz = wz - isl.center_z;
                    let d = dx.hypot(dz);
                    if d < isl.radius + 9.0 {
                        let ang = dz.atan2(dx);
                        let warp = ((fbm_2d(wx * 0.06, wz * 0.06, 3, self.noise_seed + 411) - 0.5) * 4.5
                            + (ang * 3.0 + (isl.id as f32) * 0.1).sin() * 1.6)
                            * smoothstep(1.5, 8.5, d);
                        let eff_d = (d + warp).max(0.0);
                        let m = 1.0 - smoothstep(isl.radius * 0.18, isl.radius + 6.5, eff_d);
                        let ridge = ridge_2d(wx * 0.08, wz * 0.08, 3, self.noise_seed + 457) * 3.2 * m;
                        let mut ih = 0.65 + smoothstep(0.02, 0.35, m) * 3.5 + m * m * (isl.peak_height - 3.5) + ridge;
                        // Volcanic caldera dip or glacier terrace
                        if isl.archetype == IslandArchetype::CocoaVolcano && eff_d < 4.5 {
                            ih = lerp(ih, 6.8, 1.0 - smoothstep(1.2, 4.5, eff_d));
                        } else if isl.archetype == IslandArchetype::SakuraPagoda {
                            let terr = (ih * 0.5).floor() / 0.5;
                            ih = lerp(ih, terr, 0.45 * m);
                        }
                        if ih > h {
                            h = ih;
                            kind = (isl.archetype as u8) + 1;
                            inland_water = false;
                        }
                    }
                }
            }
        }

        (h, kind, inland_water)
    }

    /// Generates a single `32 x alloc_y x 32` streaming column outside Home Yggdrasil in `<0.4ms`!
    /// Open-ocean columns return immediately with 0 bytes allocated.
    pub fn generate_streaming_column(&mut self, ccx: i32, ccz: i32) -> StreamedFeatureSpawn {
        let mut spawn = StreamedFeatureSpawn {
            foods: Vec::new(),
            lights: Vec::new(),
        };
        if self.generated_cols.contains(&(ccx, ccz)) {
            return spawn;
        }
        self.generated_cols.insert((ccx, ccz));

        let wx0 = (ccx as f32) * COL_WORLD_SPAN;
        let wz0 = (ccz as f32) * COL_WORLD_SPAN;

        // Fast 5-point probe to skip pure open-ocean columns in microseconds (0 RAM, 0 tris!)
        let mut any_land = false;
        let mut max_h = 0.0f32;
        let mut dom_kind = 0u8;
        for &(ox, oz) in &[
            (0.0, 0.0),
            (COL_WORLD_SPAN, 0.0),
            (0.0, COL_WORLD_SPAN),
            (COL_WORLD_SPAN, COL_WORLD_SPAN),
            (COL_WORLD_SPAN * 0.5, COL_WORLD_SPAN * 0.5),
        ] {
            let (h, k, _) = self.sample_outer_terrain(wx0 + ox, wz0 + oz);
            if h > 1.75 || k != 0 {
                any_land = true;
            }
            if h > max_h {
                max_h = h;
                dom_kind = k;
            }
        }
        if !any_land {
            return spawn;
        }

        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32; // 11
        let est_top = ((max_h / VOXEL_SIZE).ceil() as usize + 38).min(WORLD_Y);
        let mut col = ChunkColumn::with_height(est_top, false);
        let mut any_solid_above_bed = false;

        let mut tree_candidates: Vec<(f32, f32, f32, u8)> = Vec::new();

        for lz in 0..CHUNK_SIZE {
            let vz = ccz * (CHUNK_SIZE as i32) + lz as i32;
            let wz = (vz as f32 + 0.5) * VOXEL_SIZE;
            for lx in 0..CHUNK_SIZE {
                let vx = ccx * (CHUNK_SIZE as i32) + lx as i32;
                let wx = (vx as f32 + 0.5) * VOXEL_SIZE;

                let (h, kind, inland_water) = self.sample_outer_terrain(wx, wz);
                if h <= 1.25 && kind == 0 {
                    continue;
                }
                any_solid_above_bed = true;
                let top_vy = ((h / VOXEL_SIZE).round() as i32).clamp(1, WORLD_Y as i32 - 36);
                let n_col = fbm_2d(wx * 0.11, wz * 0.11, 2, self.noise_seed + 521);
                let biome_n = fbm_2d(wx * 0.015, wz * 0.015, 2, self.noise_seed + 887);

                let water_surface_vy = (4.35 / VOXEL_SIZE).round() as i32;
                let fill_top = if inland_water { top_vy.max(water_surface_vy) } else { top_vy };

                for vy in 0..=fill_top {
                    let mat = if inland_water && vy > top_vy {
                        if vy == fill_top && n_col > 0.68 { Mat::WaterfallFoam as u8 } else { Mat::SpringWater as u8 }
                    } else {
                        let depth = top_vy - vy;
                        if depth == 0 {
                            if vy <= sea_vy - 2 {
                                if n_col > 0.48 { Mat::PrismCoral as u8 } else { Mat::RainbowSand as u8 }
                            } else if vy <= sea_vy + 3 {
                                if kind == 2 || n_col > 0.46 { Mat::RainbowSand as u8 } else { Mat::PearlSand as u8 }
                            } else {
                                match kind {
                                    1 => {
                                        // Cocoa Volcano Atoll
                                        if vy >= 44 {
                                            if n_col > 0.65 { Mat::AmberMagmaSap as u8 } else { Mat::ObsidianBasalt as u8 }
                                        } else {
                                            if n_col > 0.45 { Mat::CocoaBark as u8 } else { Mat::ForestMoss as u8 }
                                        }
                                    }
                                    2 => {
                                        // Rainbow Cereal Coral Isle
                                        if n_col > 0.56 { Mat::PrismCoral as u8 } else if n_col > 0.28 { Mat::RainbowSand as u8 } else { Mat::StarlightMoss as u8 }
                                    }
                                    3 => {
                                        // Sakura Blossom Isle
                                        if n_col > 0.55 { Mat::EmeraldGrass as u8 } else { Mat::ForestMoss as u8 }
                                    }
                                    4 => {
                                        // Amethyst Crystal Isle
                                        if vy >= 38 && n_col > 0.48 { Mat::CrystalAmethyst as u8 } else { Mat::StarlightMoss as u8 }
                                    }
                                    5 => {
                                        // Aurora Frost Glacier Isle
                                        if vy >= 22 { Mat::AlpineSnow as u8 } else { Mat::CrystalCyan as u8 }
                                    }
                                    6 => {
                                        // Ancient Meta-Ruin Isle
                                        if vy >= 26 && n_col > 0.55 { Mat::PathCobble as u8 } else { Mat::MossStone as u8 }
                                    }
                                    _ => {
                                        // Randomly Generated Continent multi-biome surface!
                                        if vy >= 102 {
                                            if self.continent.theme_variant == 3 && n_col > 0.62 {
                                                Mat::AmberMagmaSap as u8
                                            } else {
                                                Mat::AlpineSnow as u8
                                            }
                                        } else if vy >= 74 {
                                            if biome_n > 0.62 { Mat::CrystalAmethyst as u8 } else if n_col > 0.5 { Mat::AlpineSnow as u8 } else { Mat::MossStone as u8 }
                                        } else if biome_n < 0.34 {
                                            // Cocoa Puff Savannah
                                            if n_col > 0.58 { Mat::EmeraldGrass as u8 } else { Mat::ForestMoss as u8 }
                                        } else if biome_n > 0.68 {
                                            // Starlight & Sakura Highlands
                                            if n_col > 0.52 { Mat::StarlightMoss as u8 } else { Mat::EmeraldGrass as u8 }
                                        } else {
                                            if n_col > 0.44 { Mat::EmeraldGrass as u8 } else { Mat::ForestMoss as u8 }
                                        }
                                    }
                                }
                            }
                        } else if depth <= 2 {
                            if vy <= sea_vy + 3 { Mat::PearlSand as u8 } else if kind == 5 { Mat::AlpineSnow as u8 } else { Mat::ForestMoss as u8 }
                        } else if depth <= 10 {
                            if kind == 1 { Mat::ObsidianBasalt as u8 } else if (vy + lx as i32 / 4) % 7 == 0 { Mat::MossStone as u8 } else { Mat::CliffSlate as u8 }
                        } else {
                            Mat::DeepRock as u8
                        }
                    };
                    col.set_local(lx, vy as usize, lz, mat);
                }

                // Collect 1 centered landmark/tree per 8m x 8m column so canopies sit cleanly inside column!
                if !inland_water && lx == 16 && lz == 16 {
                    if top_vy > sea_vy + 4 && top_vy < 120 {
                        let roll = hash3(vx, top_vy, vz);
                        if roll > 0.42 {
                            tree_candidates.push((wx, (top_vy as f32 + 1.0) * VOXEL_SIZE, wz, kind));
                        }
                    }
                }
            }
        }

        if !any_solid_above_bed {
            return spawn;
        }

        col.rebuild_surface_map();
        let alloc_top = col.alloc_y;
        self.columns.insert((ccx, ccz), col);

        // Place micro-voxel trees, cocoa puff bushes, crystal spires, cereal bowls, or ancient concrete ruins!
        let mut col_rng = Rng::new(
            self.seed
                ^ ((ccx as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15))
                ^ ((ccz as u64).wrapping_mul(0xBF58_476D_1CE4_E5B9)),
        );
        for (i, (tx, ty, tz, kind)) in tree_candidates.into_iter().take(2).enumerate() {
            let s = (ccx * 73 + ccz * 37 + i as i32 * 19).wrapping_abs();
            match kind {
                1 => {
                    // Cocoa Volcano Atoll -> Cocoa Puff bushes + warm cocoa food!
                    self.place_cocoa_puff_bush(tx, tz, &mut col_rng, s);
                    if col_rng.chance(0.45) {
                        spawn.foods.push((DietKind::CocoaPuffs, Vec3::new(tx + 1.2, ty + 0.1, tz + 0.8)));
                    }
                }
                2 => {
                    // Rainbow Cereal Coral Isle -> Glowing Cereal Crystal Bowl + Rainbow Cereal!
                    self.place_rainbow_cereal_basin(tx, tz, &mut col_rng);
                    if col_rng.chance(0.55) {
                        spawn.foods.push((DietKind::RainbowCereal, Vec3::new(tx + 1.1, ty + 0.4, tz - 0.9)));
                    }
                }
                3 => {
                    // Sakura Blossom Isle
                    self.place_unicorn_blossom_tree(tx, tz, &mut col_rng, s);
                    if col_rng.chance(0.35) {
                        spawn.foods.push((DietKind::YggdrasilApple, Vec3::new(tx + 1.2, ty + 0.1, tz + 1.0)));
                    }
                }
                4 => {
                    // Amethyst Crystal Spire Isle
                    self.draw_capsule(
                        Vec3::new(tx, ty - 0.4, tz),
                        Vec3::new(tx, ty + col_rng.range(4.0, 7.5), tz),
                        0.85,
                        0.18,
                        Mat::CrystalAmethyst as u8,
                        Some(Mat::CrystalCyan as u8),
                    );
                    if col_rng.chance(0.40) {
                        spawn.lights.push(PointLightSeed {
                            pos: Vec3::new(tx, ty + 4.5, tz),
                            color: [0.82, 0.46, 1.0],
                            radius: 15.0,
                            intensity: 1.8,
                        });
                    }
                }
                5 => {
                    // Aurora Frost Glacier Isle
                    self.place_sylvan_pine(tx, tz, &mut col_rng, s);
                    if col_rng.chance(0.35) {
                        spawn.foods.push((DietKind::StarlightMoss, Vec3::new(tx + 1.0, ty + 0.1, tz + 1.0)));
                    }
                }
                6 => {
                    // Ancient Meta-Concrete Ruin Isle -> Weathered concrete & meta-metal beacon pillars!
                    let (bvx, bvy, bvz) = Self::world_to_voxel(tx, ty, tz);
                    let ph = col_rng.range_usize(10, 20) as i32;
                    for dy in 0..ph {
                        for dz in -2..=2i32 {
                            for dx in -2..=2i32 {
                                if dx.abs() == 2 || dz.abs() == 2 {
                                    let m = if dy == ph - 1 {
                                        Mat::SeawallTrim as u8
                                    } else if (dx + dy + dz) % 4 == 0 {
                                        Mat::MetaMetal as u8
                                    } else {
                                        Mat::CocoaConcrete as u8
                                    };
                                    self.set(bvx + dx, bvy + dy, bvz + dz, m);
                                }
                            }
                        }
                    }
                    if col_rng.chance(0.45) {
                        spawn.foods.push((DietKind::CocoaPuffs, Vec3::new(tx, ty + 0.1, tz)));
                    }
                }
                _ => {
                    // Sprawling Randomly Generated Continent: mixed pines, sakura blossoms, cocoa bushes, shrooms & spires!
                    let biome_n = fbm_2d(tx * 0.015, tz * 0.015, 2, self.noise_seed + 887);
                    if biome_n < 0.34 {
                        self.place_cocoa_puff_bush(tx, tz, &mut col_rng, s);
                        if col_rng.chance(0.30) {
                            spawn.foods.push((DietKind::CocoaPuffs, Vec3::new(tx + 1.2, ty + 0.1, tz)));
                        }
                    } else if biome_n > 0.68 {
                        if col_rng.chance(0.60) {
                            self.place_unicorn_blossom_tree(tx, tz, &mut col_rng, s);
                        } else {
                            self.place_giant_shroom(tx, tz, &mut col_rng);
                        }
                        if col_rng.chance(0.28) {
                            spawn.foods.push((DietKind::RainbowCereal, Vec3::new(tx - 1.2, ty + 0.1, tz + 0.8)));
                        }
                    } else {
                        if col_rng.chance(0.58) {
                            self.place_sylvan_pine(tx, tz, &mut col_rng, s);
                        } else if col_rng.chance(0.55) {
                            self.place_unicorn_blossom_tree(tx, tz, &mut col_rng, s);
                        } else {
                            self.place_giant_shroom(tx, tz, &mut col_rng);
                        }
                        if col_rng.chance(0.18) {
                            let fk = if col_rng.chance(0.4) { DietKind::YggdrasilApple } else { DietKind::StarlightMoss };
                            spawn.foods.push((fk, Vec3::new(tx + 1.0, ty + 0.1, tz + 1.0)));
                        }
                    }
                }
            }
        }

        // Rebuild surface map after decorations & mark own + seam-adjacent columns dirty for crisp seamless AO!
        let final_alloc_top = if let Some(c) = self.columns.get_mut(&(ccx, ccz)) {
            c.rebuild_surface_map();
            c.alloc_y
        } else {
            alloc_top
        };
        let max_cy = ((final_alloc_top + CHUNK_SIZE - 1) / CHUNK_SIZE).min(CHUNKS_Y).max(2);
        for cy in 0..max_cy {
            self.dirty_subchunks.insert((ccx, cy, ccz));
            for (ox, oz) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                if self.columns.contains_key(&(ccx + ox, ccz + oz)) {
                    self.dirty_subchunks.insert((ccx + ox, cy, ccz + oz));
                }
            }
        }
        let _ = dom_kind;
        spawn
    }

    /// Queries the player's current landmass/island/continent and compass bearings to the Continent & nearest Island!
    /// Returns `(current_region_label, discovered_island_opt, on_continent, compass_text)`.
    pub fn explore_status(
        &self,
        wx: f32,
        wy: f32,
        wz: f32,
    ) -> (String, Option<(u64, String)>, bool, String) {
        let on_land = wy > SEA_LEVEL + 0.25;
        let cm = self.continent_mask(wx, wz);

        // 1. Check Continent landfall
        if on_land && cm > 0.08 {
            let sub = if wy > 22.0 {
                "Alpine Crystal Peaks"
            } else if wy > 11.0 {
                "Wild Highlands"
            } else if wy > 5.0 {
                "Emerald Wildlands"
            } else {
                "Golden Coast"
            };
            let region = format!("{} ({})", self.continent.name, sub);
            let dist_home = wx.hypot(wz);
            let home_dir = Self::compass_dir(-wx, -wz);
            let compass = format!("Yggdrasil {} {:.0}m", home_dir, dist_home);
            return (region, None, true, compass);
        }

        // 2. Check Distant Archipelago Island landfall
        let sx0 = (wx / ISLAND_SECTOR_SIZE).round() as i32;
        let sz0 = (wz / ISLAND_SECTOR_SIZE).round() as i32;
        let mut nearest_island: Option<(f32, IslandInfo)> = None;
        let mut standing_island: Option<IslandInfo> = None;

        for dsz in -2..=2 {
            for dsx in -2..=2 {
                if let Some(isl) = self.island_in_sector(sx0 + dsx, sz0 + dsz) {
                    let d = (wx - isl.center_x).hypot(wz - isl.center_z);
                    if on_land && d < isl.radius + 5.5 {
                        standing_island = Some(isl.clone());
                    }
                    if d > isl.radius + 4.0 {
                        if nearest_island.as_ref().map(|(bd, _)| d < *bd).unwrap_or(true) {
                            nearest_island = Some((d, isl));
                        }
                    }
                }
            }
        }

        // Estimate distance to the Continent's nearest shoreline (not center!)
        let to_cont_x = self.continent.center_x - wx;
        let to_cont_z = self.continent.center_z - wz;
        let cont_center_d = to_cont_x.hypot(to_cont_z);
        let cont_shore_d = (cont_center_d - (self.continent.major_rad * 0.52)).max(0.0);
        let cont_dir = Self::compass_dir(to_cont_x, to_cont_z);

        let compass = if let Some((idist, ref nisl)) = nearest_island {
            let idir = Self::compass_dir(nisl.center_x - wx, nisl.center_z - wz);
            format!("Continent {} {:.0}m • Isle {} {:.0}m", cont_dir, cont_shore_d, idir, idist)
        } else {
            format!("Continent {} {:.0}m", cont_dir, cont_shore_d)
        };

        if let Some(isl) = standing_island {
            return (isl.name.clone(), Some((isl.id, isl.name)), false, compass);
        }

        let r0 = wx.hypot(wz);
        let region = if r0 < 58.0 {
            self.theme.label().to_string()
        } else {
            "Endless Rainbow Sea".to_string()
        };
        (region, None, false, compass)
    }

    #[inline]
    pub fn compass_dir(dx: f32, dz: f32) -> &'static str {
        // -Z is North, +Z is South, +X is East, -X is West
        let ang = dx.atan2(-dz); // 0 = N, PI/2 = E, -PI/2 = W, +-PI = S
        let idx = (((ang + TAU + PI / 8.0) % TAU) / (PI / 4.0)).floor() as usize % 8;
        ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][idx]
    }

    pub fn biome_at(&self, wx: f32, wy: f32, wz: f32) -> BiomeZone {
        let cm = self.continent_mask(wx, wz);
        if cm > 0.08 && wy > SEA_LEVEL + 0.15 {
            return if wy > 23.0 {
                BiomeZone::ContinentVolcanicPeaks
            } else if wy > 12.0 {
                BiomeZone::ContinentHighlands
            } else if wy > 5.0 {
                BiomeZone::ContinentForest
            } else {
                BiomeZone::ContinentCoast
            };
        }

        let r = wx.hypot(wz);
        if r > 62.0 {
            return if wy > SEA_LEVEL + 0.3 {
                BiomeZone::UnchartedIsland
            } else {
                BiomeZone::RainbowOcean
            };
        }

        for isl in &self.islet_centers {
            if (wx - isl.x).hypot(wz - isl.z) < 9.5 && wy > SEA_LEVEL - 0.2 {
                return BiomeZone::SatelliteIslet;
            }
        }
        let (vx, vy, vz) = Self::world_to_voxel(wx, wy + 2.6, wz);
        let mut ceiling_rock = 0;
        for dy in 0..7 {
            let m = self.get(vx, vy + dy, vz);
            if m == Mat::CliffSlate as u8 || m == Mat::DeepRock as u8 || m == Mat::ObsidianBasalt as u8 {
                ceiling_rock += 1;
            }
        }
        if ceiling_rock >= 3 && r > 7.5 {
            return BiomeZone::CrystalCavern;
        }
        if wy < SEA_LEVEL + 0.35 && r > 33.0 {
            return BiomeZone::RainbowOcean;
        }
        if r < 14.0 && wy > 17.0 {
            return BiomeZone::YggdrasilSanctuary;
        }
        if (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z) < 12.0 {
            return BiomeZone::CocoaPuffMeadow;
        }
        if (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z) < 12.0 {
            return BiomeZone::RainbowCerealGlade;
        }
        if r > 34.0 && wy < 5.5 {
            return BiomeZone::RainbowBeach;
        }
        let ang = wz.atan2(wx);
        if ang > -0.45 && ang < 0.35 && r > 12.0 && r < 34.0 {
            return BiomeZone::CrystalWaterfall;
        }
        BiomeZone::MagicForest
    }

    // =========================================================================
    // HOME YGGDRASIL WORLD-TREE ARCHIPELAGO GENERATOR (ccx, ccz in -8..=7)
    // =========================================================================

    pub fn generate(seed: u64) -> Self {
        let mut rng = Rng::new(seed ^ 0xA5A5_1337_BEEF);
        let noise_seed = ((seed ^ (seed >> 16)) & 0x7FFF_FFFF) as i32;
        let theme = WorldTheme::from_seed(seed);
        let continent = Self::make_continent_spec(seed);

        let cocoa_ang = rng.range(1.90, 2.38);
        let cereal_ang = rng.range(0.68, 1.16);
        let cocoa_center = Vec3::new(cocoa_ang.cos() * 26.0, 5.8, cocoa_ang.sin() * 26.0);
        let cereal_center = Vec3::new(cereal_ang.cos() * 26.0, 5.2, cereal_ang.sin() * 26.0);

        let mut world = Self {
            seed,
            noise_seed,
            theme,
            continent,
            columns: HashMap::with_capacity(400),
            generated_cols: HashSet::with_capacity(600),
            dirty_subchunks: HashSet::with_capacity(1400),
            lights: Vec::with_capacity(96),
            cocoa_grove_centers: Vec::new(),
            cereal_glade_centers: Vec::new(),
            moss_clearing_centers: Vec::new(),
            beach_points: Vec::new(),
            islet_centers: Vec::new(),
            spring_sources: Vec::new(),
            yggdrasil_sanctuary: Vec3::new(0.0, 22.0, 0.0),
            cocoa_center,
            cereal_center,
        };

        // Mark Home Yggdrasil columns as generated
        for ccz in HOME_COL_MIN..=HOME_COL_MAX {
            for ccx in HOME_COL_MIN..=HOME_COL_MAX {
                world.generated_cols.insert((ccx, ccz));
            }
        }

        world.build_mountain_terrain(&mut rng);
        world.rebuild_home_surface_maps();

        world.carve_caves_and_arches(&mut rng);
        world.rebuild_home_surface_maps();

        world.build_yggdrasil_world_tree(&mut rng);
        world.build_floating_sky_islets(&mut rng);
        world.build_waterfalls_and_springs(&mut rng);
        world.build_forest_and_groves(&mut rng);
        world.rebuild_home_surface_maps();

        // Mark all non-empty Home Yggdrasil subchunks dirty for initial mesh
        let keys: Vec<(i32, i32)> = world.columns.keys().copied().collect();
        for (ccx, ccz) in keys {
            world.mark_column_dirty(ccx, ccz);
        }

        world
    }

    fn rebuild_home_surface_maps(&mut self) {
        for col in self.columns.values_mut() {
            col.rebuild_surface_map();
        }
    }

    fn spiral_path_elevation(wx: f32, wz: f32, spin_dir: f32, summit_y: f32) -> (f32, f32) {
        let mut best_dist = 999.0f32;
        let mut best_y = 0.0f32;
        for i in 0..=64 {
            let t = i as f32 / 64.0;
            let pr = lerp(37.5, 11.0, t);
            let pang = 1.57 - t * (PI * 2.35) * spin_dir;
            let px = pr * pang.cos();
            let pz = pr * pang.sin();
            let d = (wx - px).hypot(wz - pz);
            if d < best_dist {
                best_dist = d;
                best_y = lerp(3.8, summit_y, smoothstep(0.0, 1.0, t));
            }
        }
        let prox = 1.0 - smoothstep(1.4, 3.6, best_dist);
        (prox, best_y)
    }

    fn build_mountain_terrain(&mut self, rng: &mut Rng) {
        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32; // 11
        let noise_seed = self.noise_seed;
        let spin_dir = if rng.chance(0.5) { 1.0 } else { -1.0 };

        // 4 to 6 Home Satellite Sea-Stack Islets around Yggdrasil
        let islet_count = 4 + (self.seed % 3) as usize;
        let mut islets: Vec<(f32, f32, f32, f32)> = Vec::new();
        for i in 0..islet_count {
            let ang = (i as f32) * (TAU / islet_count as f32) + rng.range(-0.32, 0.32);
            let adj_ang = if (ang - 1.57).abs() < 0.34 { ang + 0.48 } else { ang };
            let dist = rng.range(46.0, 54.0);
            let rad = rng.range(6.4, 9.2);
            let h = rng.range(5.2, 11.2);
            let ix = adj_ang.cos() * dist;
            let iz = adj_ang.sin() * dist;
            islets.push((ix, iz, rad, h));
            self.islet_centers.push(Vec3::new(ix, h, iz));
        }

        let summit_y = match self.theme {
            WorldTheme::AuroraFrostPeak => 24.5,
            WorldTheme::ObsidianTwinPeaks => 23.5,
            WorldTheme::AmethystCaldera => 21.0,
            WorldTheme::RainbowCoralReefs => 18.0,
            WorldTheme::CocoaPrismAtoll => 19.2,
            _ => 21.8,
        };
        self.yggdrasil_sanctuary = Vec3::new(0.0, summit_y + 0.3, 0.0);

        let peak_ang = rng.range(0.0, TAU);
        let peak_a = (peak_ang.cos() * 19.0, peak_ang.sin() * 19.0);
        let peak_b = (-peak_ang.cos() * 19.0, -peak_ang.sin() * 19.0);

        let lobes = rng.range(3.0, 6.0).round();
        let lobe_phase = rng.range(0.0, TAU);
        let terrace_strength = match self.theme {
            WorldTheme::CocoaPrismAtoll => 0.34,
            WorldTheme::AuroraFrostPeak => 0.16,
            _ => 0.24,
        };

        for ccz in HOME_COL_MIN..=HOME_COL_MAX {
            for ccx in HOME_COL_MIN..=HOME_COL_MAX {
                let mut col = ChunkColumn::empty(true);
                let mut any_solid = false;

                for lz in 0..CHUNK_SIZE {
                    let vz = ccz * (CHUNK_SIZE as i32) + lz as i32;
                    let wz = (vz as f32 + 0.5) * VOXEL_SIZE;
                    for lx in 0..CHUNK_SIZE {
                        let vx = ccx * (CHUNK_SIZE as i32) + lx as i32;
                        let wx = (vx as f32 + 0.5) * VOXEL_SIZE;
                        let r = wx.hypot(wz);
                        let ang = wz.atan2(wx);

                        let coast_warp = (fbm_2d(wx * 0.036, wz * 0.036, 3, noise_seed + 17) - 0.5) * 9.5
                            + (ang * lobes + lobe_phase).sin() * 2.4
                            + (ang * 3.0 + lobe_phase * 0.7).cos() * 2.0;
                        let eff_r = (r + coast_warp).max(0.0);

                        let island_rad = match self.theme {
                            WorldTheme::RainbowCoralReefs => 33.0,
                            WorldTheme::CocoaPrismAtoll => 39.0,
                            _ => 36.5,
                        };
                        let island_mask = 1.0 - smoothstep(island_rad, island_rad + 10.5, eff_r);
                        let base_shelf = island_mask * 4.4;
                        let mid_mountain = (1.0 - smoothstep(11.0, island_rad + 1.5, eff_r)).powf(1.26) * (summit_y - 5.6);
                        let summit_plateau = (1.0 - smoothstep(8.0, 15.0, r)) * 3.0;

                        let ridge = ridge_2d(wx * 0.052, wz * 0.052, 4, noise_seed + 41)
                            * (if self.theme == WorldTheme::AuroraFrostPeak { 4.8 } else { 3.5 })
                            * smoothstep(6.0, 16.0, r)
                            * island_mask;
                        let micro = (fbm_2d(wx * 0.14, wz * 0.14, 3, noise_seed + 83) - 0.5) * 1.3 * island_mask;

                        let raw_h = 0.75 + base_shelf + mid_mountain + summit_plateau + ridge + micro;
                        let terrace = (raw_h * 0.42).floor() / 0.42;
                        let mut h = lerp(raw_h, terrace, terrace_strength * smoothstep(4.8, 17.5, raw_h));

                        if self.theme == WorldTheme::AmethystCaldera && r > 8.5 && r < 21.5 {
                            let moat_t = 1.0 - ((r - 14.5).abs() / 6.5).min(1.0);
                            let moat = moat_t * moat_t * (3.0 - 2.0 * moat_t);
                            h = lerp(h, 9.5, moat * 0.74);
                        } else if self.theme == WorldTheme::ObsidianTwinPeaks {
                            for &(px, pz) in &[peak_a, peak_b] {
                                let pd = (wx - px).hypot(wz - pz);
                                if pd < 13.0 {
                                    let pt = 1.0 - smoothstep(1.5, 13.0, pd);
                                    h += pt * pt * 9.5;
                                }
                            }
                        } else if self.theme == WorldTheme::RainbowCoralReefs && r > 15.0 && r < 30.0 {
                            let lag_t = 1.0 - ((r - 22.0).abs() / 7.5).min(1.0);
                            let lag = lag_t * lag_t * (3.0 - 2.0 * lag_t);
                            if (ang * 2.0).sin() > -0.1 {
                                h = lerp(h, 2.0, lag * 0.78);
                            }
                        }

                        for &(ix, iz, irad, ih) in &islets {
                            let id = (wx - ix).hypot(wz - iz);
                            if id < irad + 5.0 {
                                let im = 1.0 - smoothstep(irad * 0.35, irad + 4.5, id);
                                let islet_h = 0.8 + im * im * ih + (fbm_2d(wx * 0.14, wz * 0.14, 2, noise_seed + 301) - 0.5) * 1.2 * im;
                                if islet_h > h {
                                    h = islet_h;
                                }
                            }
                        }

                        let crown_flat = 1.0 - smoothstep(7.8, 13.2, r);
                        h = lerp(h, summit_y, crown_flat);

                        // Welcoming Sunlit South Valley & Starter Clearing around (0, 31.0)
                        let start_d = wx.hypot(wz - 31.0);
                        if start_d < 10.5 {
                            let t = 1.0 - smoothstep(3.5, 10.5, start_d);
                            h = lerp(h, 5.4, t * 0.88);
                        }
                        if wz > 13.0 && wz < 34.0 && wx.abs() < 12.5 {
                            let lat = 1.0 - smoothstep(3.5, 12.5, wx.abs());
                            let lon = smoothstep(13.0, 22.0, wz) * (1.0 - smoothstep(29.0, 34.0, wz));
                            let valley_h = lerp(16.5, 5.6, smoothstep(13.0, 30.0, wz));
                            h = lerp(h, h.min(valley_h), lat * lon * 0.86);
                        }

                        let cocoa_d = (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z);
                        if cocoa_d < 9.5 {
                            let t = 1.0 - smoothstep(2.8, 9.5, cocoa_d);
                            h = lerp(h, 6.0, t * 0.72);
                        }
                        let cereal_d = (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z);
                        if cereal_d < 9.5 {
                            let t = 1.0 - smoothstep(2.8, 9.5, cereal_d);
                            h = lerp(h, 5.2, t * 0.75);
                        }

                        let (path_prox, path_y) = Self::spiral_path_elevation(wx, wz, spin_dir, summit_y);
                        if path_prox > 0.01 && r > 10.0 && r < 39.0 {
                            h = lerp(h, path_y, path_prox * 0.88);
                        }

                        let lagoon_d = (wx - 27.0).hypot(wz - 1.5);
                        if lagoon_d < 8.5 {
                            let t = 1.0 - smoothstep(2.4, 8.5, lagoon_d);
                            h = lerp(h, 1.7, t * 0.86);
                        }

                        if h <= 1.0 {
                            continue;
                        }
                        any_solid = true;

                        let top_vy = ((h / VOXEL_SIZE).round() as i32).clamp(1, WORLD_Y as i32 - 44);
                        let n_col = fbm_2d(wx * 0.13, wz * 0.13, 3, noise_seed + 211);
                        let is_path = path_prox > 0.54 && r > 10.5 && r < 37.0;

                        for vy in 0..=top_vy {
                            let depth = top_vy - vy;
                            let mat = if depth == 0 {
                                if vy <= sea_vy - 2 {
                                    if n_col > 0.52 && r > 22.0 { Mat::PrismCoral as u8 } else { Mat::RainbowSand as u8 }
                                } else if vy <= sea_vy + 4 {
                                    if n_col > 0.44 { Mat::RainbowSand as u8 } else { Mat::PearlSand as u8 }
                                } else if is_path {
                                    if hash3(vx, vy, vz) > 0.93 { Mat::GoldenRune as u8 } else { Mat::PathCobble as u8 }
                                } else if self.theme == WorldTheme::ObsidianTwinPeaks && vy >= 50 {
                                    if n_col > 0.68 { Mat::AmberMagmaSap as u8 } else { Mat::ObsidianBasalt as u8 }
                                } else if self.theme == WorldTheme::AuroraFrostPeak && vy >= 48 {
                                    if n_col > 0.34 { Mat::AlpineSnow as u8 } else { Mat::StarlightMoss as u8 }
                                } else if self.theme == WorldTheme::AmethystCaldera && vy >= 54 && n_col > 0.56 {
                                    Mat::CrystalAmethyst as u8
                                } else if r < 12.5 && vy >= 68 {
                                    if n_col > 0.48 { Mat::StarlightMoss as u8 } else { Mat::EmeraldGrass as u8 }
                                } else if vy >= 72 {
                                    if n_col > 0.58 { Mat::AlpineSnow as u8 } else if n_col > 0.34 { Mat::StarlightMoss as u8 } else { Mat::MossStone as u8 }
                                } else if n_col > 0.64 {
                                    Mat::StarlightMoss as u8
                                } else if n_col > 0.32 {
                                    Mat::EmeraldGrass as u8
                                } else {
                                    Mat::ForestMoss as u8
                                }
                            } else if depth <= 3 {
                                if vy <= sea_vy + 3 {
                                    Mat::PearlSand as u8
                                } else if self.theme == WorldTheme::ObsidianTwinPeaks && vy >= 48 {
                                    Mat::ObsidianBasalt as u8
                                } else if self.theme == WorldTheme::AuroraFrostPeak && vy >= 48 {
                                    Mat::AlpineSnow as u8
                                } else if depth <= 2 {
                                    Mat::ForestMoss as u8
                                } else {
                                    Mat::SoilRich as u8
                                }
                            } else if depth <= 14 {
                                if depth >= 5 && hash3(vx / 2, vy / 2, vz / 2) > 0.965 {
                                    Mat::CrystalGeode as u8
                                } else if self.theme == WorldTheme::ObsidianTwinPeaks {
                                    Mat::ObsidianBasalt as u8
                                } else if (vy + vx / 4) % 8 == 0 {
                                    Mat::MossStone as u8
                                } else {
                                    Mat::CliffSlate as u8
                                }
                            } else {
                                Mat::DeepRock as u8
                            };
                            col.set_local(lx, vy as usize, lz, mat);
                        }
                    }
                }

                if any_solid {
                    self.columns.insert((ccx, ccz), col);
                }
            }
        }
    }

    fn carve_caves_and_arches(&mut self, rng: &mut Rng) {
        for c in 0..3 {
            let ang = match c {
                0 => rng.range(-2.65, -1.75),
                1 => rng.range(-0.90, -0.35),
                _ => rng.range(2.60, 3.05),
            };
            for s in 0..16 {
                let t = s as f32 / 15.0;
                let r = lerp(29.0, 12.5, t);
                let a = ang + (t * PI).sin() * 0.24;
                let cx = a.cos() * r;
                let cz = a.sin() * r;
                let cy = lerp(7.8, 9.6, t);
                let rad = lerp(2.8, 3.5, (t * PI).sin());
                self.carve_ellipsoid(cx, cy, cz, rad, rad * 0.85, rad, true);
                if s == 6 || s == 11 {
                    self.lights.push(PointLightSeed {
                        pos: Vec3::new(cx, cy + 0.8, cz),
                        color: if c == 0 { [0.42, 0.90, 1.0] } else { [0.86, 0.48, 1.0] },
                        radius: 14.0,
                        intensity: 2.1,
                    });
                }
            }
        }

        for k in 0..2 {
            let arch_ang = if k == 0 { rng.range(-2.8, -1.9) } else { rng.range(0.15, 0.75) };
            let ax = arch_ang.cos() * 44.0;
            let az = arch_ang.sin() * 44.0;
            let tx = -arch_ang.sin();
            let tz = arch_ang.cos();
            let span = 8.0;
            let mut prev = Vec3::new(ax - tx * span, 1.2, az - tz * span);
            for s in 1..=10 {
                let t = s as f32 / 10.0;
                let pos = Vec3::new(
                    ax + tx * lerp(-span, span, t),
                    1.2 + (t * PI).sin() * 10.5,
                    az + tz * lerp(-span, span, t),
                );
                let mat = if s == 5 || s == 6 { Mat::CrystalAmethyst as u8 } else { Mat::MossStone as u8 };
                self.draw_capsule(prev, pos, 1.6, 1.5, mat, Some(Mat::CrystalCyan as u8));
                prev = pos;
            }
            self.lights.push(PointLightSeed {
                pos: Vec3::new(ax, 12.2, az),
                color: [0.80, 0.50, 1.0],
                radius: 18.0,
                intensity: 2.2,
            });
        }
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
                    if !Self::in_y_bounds(vy) || vy < 4 {
                        continue;
                    }
                    let p = Self::voxel_to_world(vx, vy, vz);
                    let d = ((p.x - cx) / rx).powi(2) + ((p.y - cy) / ry).powi(2) + ((p.z - cz) / rz).powi(2);
                    if d < 0.88 {
                        self.set(vx, vy, vz, Mat::Air as u8);
                    } else if line_crystals && d < 1.24 && self.get(vx, vy, vz) != 0 && hash3(vx, vy, vz) > 0.88 {
                        let cm = if dy > 0 { Mat::CrystalCyan as u8 } else { Mat::CrystalAmethyst as u8 };
                        self.set(vx, vy, vz, cm);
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
            let vy = cvy + dy;
            if !Self::in_y_bounds(vy) {
                continue;
            }
            for dz in -vz_r..=vz_r {
                for dx in -vx_r..=vx_r {
                    let vx = cvx + dx;
                    let vz = cvz + dz;
                    let p = Self::voxel_to_world(vx, vy, vz);
                    let nx = (p.x - cx) / rx;
                    let ny = (p.y - cy) / ry;
                    let nz = (p.z - cz) / rz;
                    let d = (nx * nx + ny * ny + nz * nz).sqrt();
                    let lump = (value_noise_3d(p.x * 0.62, p.y * 0.62, p.z * 0.62, seed) - 0.5) * 0.34;
                    if d <= 0.92 + lump {
                        let m = if let Some(am) = accent_mat {
                            if ny > 0.25 && value_noise_3d(p.x * 0.85, p.y * 0.85, p.z * 0.85, seed + 31) > 0.56 {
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
            for vz in z0..=z1 {
                let wz = (vz as f32 + 0.5) * VOXEL_SIZE;
                for vx in x0..=x1 {
                    let wx = (vx as f32 + 0.5) * VOXEL_SIZE;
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
                                let spiral = ((wy * 0.54 + angle * 2.0).sin()).abs();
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
        let base_y = self.yggdrasil_sanctuary.y - 1.5;
        let trunk_top_y = (base_y + 18.0).min(42.5);
        let canopy_mat = self.theme.canopy_mat();
        let vein_mat = if self.theme == WorldTheme::ObsidianTwinPeaks {
            Mat::AmberMagmaSap as u8
        } else {
            Mat::YggSapVein as u8
        };

        let mut prev_center = Vec3::new(0.0, base_y - 2.0, 0.0);
        for s in 1..=12 {
            let t = s as f32 / 12.0;
            let cur = Vec3::new(
                (t * 2.4).sin() * 0.75,
                lerp(base_y - 2.0, trunk_top_y, t),
                (t * 1.9).cos() * 0.65,
            );
            let r0 = lerp(5.4, 3.0, (s - 1) as f32 / 12.0);
            let r1 = lerp(5.4, 3.0, t);
            self.draw_capsule(prev_center, cur, r0, r1, Mat::YggBark as u8, Some(vein_mat));
            prev_center = cur;
        }

        for z_step in -16..=16 {
            let wz = z_step as f32 * 0.44;
            self.carve_ellipsoid(0.0, base_y + 2.8, wz, 2.35, 2.85, 1.4, false);
        }
        let (scx, scy, scz) = Self::world_to_voxel(0.0, base_y + 0.5, 0.0);
        for dz in -10..=10 {
            for dx in -10..=10 {
                if dx * dx + dz * dz <= 100 {
                    let mat = if (dx * dx + dz * dz) >= 64 { Mat::GoldenRune as u8 } else { Mat::PathCobble as u8 };
                    self.set(scx + dx, scy, scz + dz, mat);
                }
            }
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, base_y + 4.4, 0.0),
            color: [1.0, 0.86, 0.42],
            radius: 26.0,
            intensity: 2.5,
        });

        let root_count = 6;
        for i in 0..root_count {
            let base_ang = (i as f32) * (TAU / root_count as f32) + 0.25 + rng.range(-0.10, 0.10);
            let mut prev = Vec3::new(base_ang.cos() * 3.4, base_y + 3.2, base_ang.sin() * 3.4);
            for seg in 1..=9 {
                let t = seg as f32 / 9.0;
                let r = lerp(3.4, 34.5, t);
                let ang = base_ang + (t * PI * 1.15).sin() * 0.18;
                let wx = ang.cos() * r;
                let wz = ang.sin() * r;
                let ground = self.approx_terrain_y(wx, wz);
                let wy = if seg <= 2 { lerp(base_y + 2.4, ground + 0.4, t * 1.8) } else { ground + (t * PI).sin() * 1.25 - 0.15 };
                let cur = Vec3::new(wx, wy, wz);
                let rad = lerp(2.05, 0.72, t);
                self.draw_capsule(prev, cur, rad, rad * 0.90, Mat::YggBark as u8, Some(vein_mat));
                prev = cur;
            }
        }

        let islets_clone = self.islet_centers.clone();
        for (idx, isl) in islets_clone.iter().enumerate() {
            if idx % 2 != 0 {
                continue;
            }
            let dir = Vec3::new(isl.x, 0.0, isl.z).norm();
            let p_start = Vec3::new(dir.x * 33.5, 5.2, dir.z * 33.5);
            let p_end = Vec3::new(isl.x - dir.x * 3.0, isl.y.min(7.5), isl.z - dir.z * 3.0);
            let mut prev = p_start;
            for seg in 1..=7 {
                let t = seg as f32 / 7.0;
                let cur = Vec3::new(
                    lerp(p_start.x, p_end.x, t),
                    lerp(p_start.y, p_end.y, t) + (t * PI).sin() * 2.8,
                    lerp(p_start.z, p_end.z, t),
                );
                self.draw_capsule(prev, cur, 1.35, 1.25, Mat::YggBark as u8, Some(vein_mat));
                prev = cur;
            }
        }

        let branch_count = 7;
        for b in 0..branch_count {
            let ang = (b as f32) * (TAU / branch_count as f32) + rng.range(-0.15, 0.15);
            let start = Vec3::new(ang.cos() * 1.8, trunk_top_y - 2.6 + (b % 2) as f32 * 1.2, ang.sin() * 1.8);
            let mid = Vec3::new(ang.cos() * 9.5, (trunk_top_y + 2.4).min(46.0), ang.sin() * 9.5);
            let tip = Vec3::new(ang.cos() * 15.5, (trunk_top_y + 5.8).min(49.5), ang.sin() * 15.5);
            self.draw_capsule(start, mid, 1.95, 1.25, Mat::YggBark as u8, Some(vein_mat));
            self.draw_capsule(mid, tip, 1.25, 0.65, Mat::YggBark as u8, Some(vein_mat));

            self.draw_organic_canopy(mid.x, mid.y + 1.8, mid.z, 6.2, 3.0, 6.2, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 100 + b as i32 * 17);
            self.draw_organic_canopy(tip.x, tip.y + 1.4, tip.z, 7.6, 3.5, 7.6, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 200 + b as i32 * 29);

            for v in 0..4 {
                let va = ang + rng.range(-0.35, 0.35);
                let vr = rng.range(7.0, 14.8);
                let vx_w = va.cos() * vr;
                let vz_w = va.sin() * vr;
                let (ivx, ivy_top, ivz) = Self::world_to_voxel(vx_w, (tip.y - 0.5).min(46.5), vz_w);
                let vine_len = rng.range_usize(14, 28) as i32;
                for s in 0..vine_len {
                    let mat = if s % 4 == 0 { Mat::YggAuroraLeaf as u8 } else { canopy_mat };
                    self.set_if_air(ivx, ivy_top - s, ivz, mat);
                }
                let _ = v;
            }
        }

        self.draw_organic_canopy(0.0, (trunk_top_y + 7.2).min(51.0), 0.0, 10.2, 4.0, 10.2, canopy_mat, Some(Mat::YggAuroraLeaf as u8), 501);
        self.draw_organic_canopy(0.0, (trunk_top_y + 9.5).min(53.0), 0.0, 6.4, 2.6, 6.4, Mat::YggAuroraLeaf as u8, None, 509);
        self.lights.push(PointLightSeed {
            pos: Vec3::new(0.0, trunk_top_y + 3.4, 0.0),
            color: [0.42, 0.96, 0.86],
            radius: 30.0,
            intensity: 2.6,
        });
    }

    fn build_floating_sky_islets(&mut self, rng: &mut Rng) {
        let count = 3 + (self.seed % 2) as usize;
        for i in 0..count {
            let a = (i as f32) * (TAU / count as f32) + rng.range(0.2, 0.8);
            let r = rng.range(24.0, 32.0);
            let cx = a.cos() * r;
            let cz = a.sin() * r;
            let cy = rng.range(31.0, 38.0);
            let rad = rng.range(3.2, 4.6);
            let (cvx, cvy, cvz) = Self::world_to_voxel(cx, cy, cz);
            let rv = (rad / VOXEL_SIZE).ceil() as i32;
            for dy in -rv..=2 {
                let t = (dy + rv) as f32 / (rv + 2) as f32;
                let lr = rad * t;
                for dz in -rv..=rv {
                    for dx in -rv..=rv {
                        let d = ((dx * dx + dz * dz) as f32).sqrt() * VOXEL_SIZE;
                        if d <= lr {
                            let m = if dy >= 1 {
                                Mat::StarlightMoss as u8
                            } else if dy < -rv / 2 {
                                Mat::CrystalCyan as u8
                            } else {
                                Mat::MossStone as u8
                            };
                            self.set(cvx + dx, cvy + dy, cvz + dz, m);
                        }
                    }
                }
            }
            self.lights.push(PointLightSeed {
                pos: Vec3::new(cx, cy - rad * 0.6, cz),
                color: [0.45, 0.92, 1.0],
                radius: 16.0,
                intensity: 1.9,
            });
        }
    }

    fn build_waterfalls_and_springs(&mut self, rng: &mut Rng) {
        let wf_count = 2 + (self.seed % 3) as usize;
        let wf_angles = [0.06, -1.18, 2.82, -2.35];
        for w in 0..wf_count {
            let base_ang = wf_angles[w] + rng.range(-0.18, 0.18);
            let steps = 54;
            for i in 0..=steps {
                let t = i as f32 / steps as f32;
                let r = lerp(11.5, 32.0, t);
                let ang = base_ang + (t * PI * 1.4).sin() * 0.08;
                let wx = ang.cos() * r;
                let wz = ang.sin() * r;
                let (vx, _, vz) = Self::world_to_voxel(wx, 0.0, wz);
                let surf_vy = ((self.approx_terrain_y(wx, wz) / VOXEL_SIZE) as i32 - 1).max(1);
                let half_w = if t > 0.72 { 5 } else { 3 };
                for dz in -half_w..=half_w {
                    for dx in -2..=2 {
                        let sx = vx + dx;
                        let sz = vz + dz;
                        let sp = Self::voxel_to_world(sx, 0, sz);
                        let col_vy = ((self.approx_terrain_y(sp.x, sp.z) / VOXEL_SIZE) as i32 - 1).max(1);
                        let wy_i = col_vy.min(surf_vy + 1);
                        let wm = if t > 0.75 || (dx + dz) % 2 == 0 {
                            Mat::WaterfallFoam as u8
                        } else {
                            Mat::SpringWater as u8
                        };
                        self.set(sx, wy_i, sz, wm);
                        self.set(sx, (wy_i - 1).max(1), sz, Mat::CrystalCyan as u8);
                        if dx.abs() == 2 || dz.abs() == half_w {
                            for b in 1..=3i32 {
                                if wy_i - b > 1 && self.get(sx, wy_i - b, sz) != 0 {
                                    self.set(sx, wy_i - b, sz, Mat::MossStone as u8);
                                }
                            }
                        }
                    }
                }
                if i == 0 {
                    let sy = self.approx_terrain_y(wx, wz);
                    self.spring_sources.push(Vec3::new(wx, sy, wz));
                }
            }
            let hx = base_ang.cos() * 11.5;
            let hz = base_ang.sin() * 11.5;
            let hy = self.approx_terrain_y(hx, hz);
            self.draw_capsule(Vec3::new(hx, hy - 0.5, hz), Vec3::new(hx, hy + 3.6, hz), 0.72, 0.14, Mat::CrystalCyan as u8, None);
            self.lights.push(PointLightSeed {
                pos: Vec3::new(hx, hy + 3.4, hz),
                color: [0.35, 0.90, 1.0],
                radius: 14.0,
                intensity: 1.9,
            });
        }

        for s in 0..3 {
            let a = [-2.1, 1.15, -0.55][s] + rng.range(-0.22, 0.22);
            let r = rng.range(17.5, 24.5);
            let px = a.cos() * r;
            let pz = a.sin() * r;
            let py = self.approx_terrain_y(px, pz);
            let (cvx, cvy, cvz) = Self::world_to_voxel(px, py, pz);
            for dz in -10..=10 {
                for dx in -10..=10 {
                    let d = ((dx * dx + dz * dz) as f32).sqrt();
                    if d < 8.2 {
                        self.set(cvx + dx, cvy - 2, cvz + dz, Mat::CrystalCyan as u8);
                        self.set(cvx + dx, cvy - 1, cvz + dz, Mat::SpringWater as u8);
                        self.set(cvx + dx, cvy, cvz + dz, Mat::Air as u8);
                        self.set(cvx + dx, cvy + 1, cvz + dz, Mat::Air as u8);
                    } else if d < 10.2 {
                        self.set(cvx + dx, cvy - 1, cvz + dz, Mat::MossStone as u8);
                    }
                }
            }
            self.spring_sources.push(Vec3::new(px, py, pz));
            self.lights.push(PointLightSeed {
                pos: Vec3::new(px, py + 1.6, pz),
                color: [0.25, 0.92, 1.0],
                radius: 13.0,
                intensity: 1.7,
            });
        }
    }

    fn place_sylvan_pine(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 32.0 {
            return;
        }
        let height = rng.range(5.6, 10.2);
        let top = Vec3::new(wx + rng.range(-0.25, 0.25), base_y + height, wz + rng.range(-0.25, 0.25));
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), top, 0.36, 0.14, Mat::PineBark as u8, None);
        let needle_mat = if self.theme == WorldTheme::AuroraFrostPeak && rng.chance(0.45) {
            Mat::FrostYggCanopy as u8
        } else {
            Mat::PineNeedle as u8
        };
        for ti in 0..5 {
            let frac = ti as f32 / 4.0;
            let ty = base_y + height * (0.34 + frac * 0.66);
            let rad = lerp(2.4, 0.68, frac);
            self.draw_organic_canopy(wx, ty, wz, rad, rad * 0.62, rad, needle_mat, None, seed + ti * 19);
        }
    }

    fn place_unicorn_blossom_tree(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 1.0 || base_y > 30.0 {
            return;
        }
        let height = rng.range(5.0, 8.2);
        let fork = Vec3::new(wx + rng.range(-0.6, 0.6), base_y + height * 0.60, wz + rng.range(-0.6, 0.6));
        self.draw_capsule(Vec3::new(wx, base_y - 0.5, wz), fork, 0.38, 0.22, Mat::BlossomBark as u8, None);
        for b in 0..3 {
            let ba = (b as f32) * (TAU / 3.0) + rng.range(0.0, 0.8);
            let tip = fork.add(Vec3::new(ba.cos() * 2.1, height * 0.40, ba.sin() * 2.1));
            self.draw_capsule(fork, tip, 0.22, 0.12, Mat::BlossomBark as u8, None);
            let rad = rng.range(1.7, 2.4);
            self.draw_organic_canopy(tip.x, tip.y + 0.45, tip.z, rad, rad * 0.72, rad, Mat::BlossomPetal as u8, None, seed + b * 23);
        }
    }

    fn place_cocoa_puff_bush(&mut self, wx: f32, wz: f32, rng: &mut Rng, seed: i32) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.7 {
            return;
        }
        self.draw_capsule(Vec3::new(wx, base_y - 0.4, wz), Vec3::new(wx, base_y + 2.2, wz), 0.32, 0.20, Mat::CocoaBark as u8, None);
        self.draw_organic_canopy(wx, base_y + 2.6, wz, 1.9, 1.3, 1.9, Mat::CocoaLeaf as u8, None, seed);
        for k in 0..6 {
            let a = (k as f32) * (TAU / 6.0) + rng.range(-0.2, 0.2);
            let px = wx + a.cos() * rng.range(1.1, 2.0);
            let pz = wz + a.sin() * rng.range(1.1, 2.0);
            let py = if k % 2 == 0 { base_y + rng.range(1.3, 2.1) } else { self.approx_terrain_y(px, pz) + 0.25 };
            let pr = rng.range(0.34, 0.46);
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
                    let rim = 3.6 + dy as f32 * 0.65;
                    if dy == 0 && d <= rim {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                    } else if d <= rim && d >= rim - 1.3 {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                    } else if dy == 2 && d < rim - 1.4 && rng.chance(0.75) {
                        self.set(cvx + dx, cvy + dy, cvz + dz, Mat::CerealRingGlaze as u8);
                    }
                }
            }
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(wx, base_y + 1.5, wz),
            color: [1.0, 0.64, 0.92],
            radius: 11.0,
            intensity: 1.5,
        });
    }

    fn place_giant_shroom(&mut self, wx: f32, wz: f32, rng: &mut Rng) {
        let base_y = self.approx_terrain_y(wx, wz);
        if base_y < SEA_LEVEL + 0.8 {
            return;
        }
        let h = rng.range(1.6, 3.2);
        self.draw_capsule(Vec3::new(wx, base_y - 0.3, wz), Vec3::new(wx, base_y + h, wz), 0.25, 0.18, Mat::ShroomStem as u8, None);
        let cap_r = rng.range(0.95, 1.55);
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
        for k in 0..7 {
            let a = (k as f32) * (TAU / 7.0) + rng.range(-0.3, 0.3);
            let r = rng.range(2.4, 7.2);
            let cx = self.cocoa_center.x + a.cos() * r;
            let cz = self.cocoa_center.z + a.sin() * r;
            self.place_cocoa_puff_bush(cx, cz, rng, 600 + k * 31);
            let y = self.approx_terrain_y(cx, cz);
            self.cocoa_grove_centers.push(Vec3::new(cx, y, cz));
        }
        self.lights.push(PointLightSeed {
            pos: Vec3::new(self.cocoa_center.x, self.approx_terrain_y(self.cocoa_center.x, self.cocoa_center.z) + 2.5, self.cocoa_center.z),
            color: [1.0, 0.72, 0.40],
            radius: 16.0,
            intensity: 1.7,
        });

        for k in 0..5 {
            let a = (k as f32) * (TAU / 5.0) + rng.range(-0.3, 0.3);
            let r = rng.range(2.2, 6.2);
            let cx = self.cereal_center.x + a.cos() * r;
            let cz = self.cereal_center.z + a.sin() * r;
            self.place_rainbow_cereal_basin(cx, cz, rng);
            let y = self.approx_terrain_y(cx, cz);
            self.cereal_glade_centers.push(Vec3::new(cx, y, cz));
        }

        let islets = self.islet_centers.clone();
        for (idx, isl) in islets.iter().enumerate() {
            let y = self.approx_terrain_y(isl.x, isl.z);
            if idx % 2 == 0 {
                self.place_unicorn_blossom_tree(isl.x, isl.z, rng, 3500 + idx as i32 * 41);
                self.place_rainbow_cereal_basin(isl.x + 2.6, isl.z - 1.8, rng);
            } else {
                self.draw_capsule(
                    Vec3::new(isl.x, y - 0.5, isl.z),
                    Vec3::new(isl.x, y + 5.2, isl.z),
                    0.95,
                    0.20,
                    Mat::CrystalAmethyst as u8,
                    Some(Mat::GoldenRune as u8),
                );
                self.place_cocoa_puff_bush(isl.x - 2.4, isl.z + 2.0, rng, 3700 + idx as i32 * 17);
            }
            self.lights.push(PointLightSeed {
                pos: Vec3::new(isl.x, y + 3.6, isl.z),
                color: if idx % 2 == 0 { [1.0, 0.65, 0.90] } else { [0.45, 0.95, 1.0] },
                radius: 16.0,
                intensity: 1.9,
            });
        }

        // South Starter Coastal Pier (concrete + meta-metal launching dock pointing toward Magic Turtle & open sea!)
        for s in 0..16i32 {
            let wz = 35.5 + (s as f32) * 0.5;
            let (vx, _, vz) = Self::world_to_voxel(0.0, 0.0, wz);
            let py = ((SEA_LEVEL + 0.65) / VOXEL_SIZE).round() as i32;
            for dx in -4..=4i32 {
                let m = if dx.abs() == 4 { Mat::MetaMetal as u8 } else { Mat::CocoaConcrete as u8 };
                self.set(vx + dx, py, vz, m);
                if s % 4 == 0 && dx.abs() == 4 {
                    for p in 1..py {
                        self.set(vx + dx, p, vz, Mat::CocoaConcrete as u8);
                    }
                    self.set(vx + dx, py + 1, vz, Mat::SeawallTrim as u8);
                }
            }
        }

        for i in 0..26 {
            let a = (i as f32) * (TAU / 26.0);
            let r = 37.5;
            let bx = a.cos() * r;
            let bz = a.sin() * r;
            let by = self.approx_terrain_y(bx, bz);
            if by > SEA_LEVEL - 0.3 && by < SEA_LEVEL + 3.2 {
                self.beach_points.push(Vec3::new(bx, by, bz));
            }
        }

        let blossom_ratio = match self.theme {
            WorldTheme::SakuraArchipelago => 0.65,
            WorldTheme::CocoaPrismAtoll => 0.42,
            _ => 0.35,
        };
        for i in 0..124 {
            let ang = rng.range(-PI, PI);
            let r = rng.range(13.5, 36.5);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;
            if wx.abs() < 7.5 && wz > 16.0 {
                continue;
            }
            if (wx - self.cocoa_center.x).hypot(wz - self.cocoa_center.z) < 6.5
                || (wx - self.cereal_center.x).hypot(wz - self.cereal_center.z) < 6.5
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

        for i in 0..30 {
            let ang = (i as f32) * (TAU / 30.0) + rng.range(-0.14, 0.14);
            let r = rng.range(12.0, 33.5);
            let wx = ang.cos() * r;
            let wz = ang.sin() * r;
            if wx.abs() < 6.0 && wz > 18.0 {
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
                    radius: 11.0,
                    intensity: 1.35,
                });
            }
        }
    }
}
