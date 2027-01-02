//! Full 60 FPS Rust Simulation:
//! - Centered Keyboard & Scroll-Explore Unicorn Simulation
//! - Minecraft-Style Poop-to-Build Concrete / Meta-Metal / Rainbow-Puff Brick + Structural Blueprints
//! - Hoof Digging, Lake/Dam Breaching & Cellular Water Flow Physics
//! - Rideable Articulated Micro-Voxel Magic Sea Turtles with 3D Wave & Tsunami Surfing!
//! - Dynamic Weather, Electric Rainbow Storms (Rain + Lightning + Thunder) & Occasional 7m Mega-Tsunamis!
//! - 7 Randomized 512x224x512 (128m) Archipelago Themes with Random Seeds!

use crate::diets::{populate_world_foods, DietProfile, FoodItem};
use crate::genetics::{
    breed_genomes, founder_genomes, generate_mythic_name, CoatAllele, DietKind, Genome, HornAllele,
    ManeAllele, PatternAllele, Phenotype, SheenAllele, WingAllele,
};
use crate::materials::{is_diggable, is_water_voxel, material_def, Mat};
use crate::math::{
    blend_rgb, clamp, hash3, lerp, mat4_look_at, mat4_mul, mat4_ortho, mat4_perspective, mat4_trs,
    project_point, rainbow_spectral, sample_ocean_height, sample_ocean_height_and_normal, Mat4,
    OceanParams, Rng, Vec3, SEA_LEVEL,
};
use crate::mesher::ChunkMeshPool;
use crate::voxel_models::{
    build_ai_boss_meshes, build_fairy_meshes, build_food_mesh_bank, build_turtle_meshes,
    build_unicorn_meshes, FairyMeshes, FoodMeshBank, TurtleMeshes, UnicornMeshes,
};
use crate::world::{
    BiomeZone, VoxelWorld, WorldTheme, CHUNKS_Y, CHUNK_SIZE, COL_WORLD_SPAN, STREAM_RADIUS_COLS,
    UNLOAD_RADIUS_COLS, VOXEL_SIZE,
};
use std::collections::{HashSet, VecDeque};
use std::f32::consts::{PI, TAU};

// Keyboard input bitflags
pub const KEY_FORWARD: u32 = 1 << 0;
pub const KEY_BACK: u32 = 1 << 1;
pub const KEY_LEFT: u32 = 1 << 2;
pub const KEY_RIGHT: u32 = 1 << 3;
pub const KEY_SPRINT: u32 = 1 << 4;
pub const KEY_JUMP: u32 = 1 << 5;
pub const KEY_CAM_LEFT: u32 = 1 << 6;
pub const KEY_CAM_RIGHT: u32 = 1 << 7;
pub const KEY_CAM_UP: u32 = 1 << 8;
pub const KEY_CAM_DOWN: u32 = 1 << 9;

// Discrete keyboard actions
pub const ACT_EAT: u32 = 1;
pub const ACT_DROP_COCOA: u32 = 2;
pub const ACT_DROP_CEREAL: u32 = 3;
pub const ACT_HERD_CALL: u32 = 4;
pub const ACT_HORN_MAGIC: u32 = 5;
pub const ACT_BREED: u32 = 6;
pub const ACT_SWITCH_UNICORN: u32 = 7;
pub const ACT_RAINBOW_WAVE: u32 = 8;
pub const ACT_CYCLE_LIGHTING: u32 = 9;
pub const ACT_CYCLE_CAMERA: u32 = 10;
pub const ACT_HOOF_DIG: u32 = 11;           // X: Hoof dig / breach lake or dam / unearth treasures
pub const ACT_WATER_SPRING: u32 = 12;       // U: Summon flowing cellular rainbow water spring
pub const ACT_RAISE_SPIRE: u32 = 13;        // Y: Raise crystal-root spire
pub const ACT_FLORA_BLOOM: u32 = 14;        // O: Diet-infused flora bloom
pub const ACT_RANDOMIZE_WORLD: u32 = 15;    // N: Generate brand-new randomized world seed
pub const ACT_ZOOM_IN: u32 = 16;            // = / ]
pub const ACT_ZOOM_OUT: u32 = 17;           // - / [
pub const ACT_RECENTER_CAM: u32 = 18;       // P / Home: Re-center camera behind player
pub const ACT_POOP_BUILD: u32 = 19;         // 5 / K: Poop out Minecraft-style Concrete / Metal / Rainbow Brick!
pub const ACT_CYCLE_BUILD_MAT: u32 = 20;    // 6: Cycle build material (Cocoa Concrete / Meta-Metal / Rainbow Brick)
pub const ACT_STAMP_BLUEPRINT: u32 = 21;    // 7: Build structural Seawall / Arch Bridge / Watchtower!
pub const ACT_SURF_TURTLE: u32 = 22;        // 8 / J: Mount / Summon / Dismount Magic Sea Turtle!
pub const ACT_TRIGGER_TSUNAMI: u32 = 23;    // 9: Trigger Colossal 7m Rainbow Mega-Tsunami!
pub const ACT_CYCLE_WEATHER: u32 = 24;      // L: Cycle Weather (Clear / Rainbow Squall / Electric Storm!)
pub const ACT_BUILD_FACILITY: u32 = 25;     // I: Poop-Construct Nuclear Plant / AI Data Center / Summon AI Boss!
pub const ACT_FAIRY_NEXT_TIP: u32 = 26;     // ? / /: Advance or cycle Lumina Fairy Guide tips!
pub const ACT_FAIRY_TOGGLE: u32 = 27;       // Toggle Lumina Fairy Guide speech card visibility
pub const ACT_MARK_MAP_OPENED: u32 = 28;    // Notifies Lumina that player opened Magic Map (Step 5)
pub const ACT_SELECT_UNICORN_BASE: u32 = 100;

// Procedural Web Audio event IDs
pub const SFX_EAT_COCOA: u32 = 1;
pub const SFX_EAT_CEREAL: u32 = 2;
pub const SFX_EAT_NATURE: u32 = 3;
pub const SFX_JUMP: u32 = 4;
pub const SFX_HERD_CALL: u32 = 5;
pub const SFX_HORN_MAGIC: u32 = 6;
pub const SFX_BREED_FOAL: u32 = 7;
pub const SFX_RAINBOW_WAVE: u32 = 8;
pub const SFX_HOOF: u32 = 9;
pub const SFX_HOOF_DIG: u32 = 10;
pub const SFX_WATER_SPLASH: u32 = 11;
pub const SFX_SPIRE_RAISE: u32 = 12;
pub const SFX_NEW_WORLD: u32 = 13;
pub const SFX_POOP_BUILD: u32 = 14;
pub const SFX_TURTLE_MOUNT: u32 = 15;
pub const SFX_THUNDER: u32 = 16;
pub const SFX_TSUNAMI_SIREN: u32 = 17;
pub const SFX_CANDY_PICKUP: u32 = 18;
pub const SFX_NUCLEAR_BUILD: u32 = 19;
pub const SFX_BOSS_ROAR: u32 = 20;
pub const SFX_BOSS_HIT: u32 = 21;
pub const SFX_BOSS_VICTORY: u32 = 22;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LightingPreset {
    GoldenSunbeams = 0,
    DawnMist = 1,
    MiddayCrystal = 2,
    PrismSunset = 3,
    AuroraMidnight = 4,
    DynamicCycle = 5,
}

impl LightingPreset {
    pub fn next(self) -> Self {
        match self {
            Self::GoldenSunbeams => Self::DawnMist,
            Self::DawnMist => Self::MiddayCrystal,
            Self::MiddayCrystal => Self::PrismSunset,
            Self::PrismSunset => Self::AuroraMidnight,
            Self::AuroraMidnight => Self::DynamicCycle,
            Self::DynamicCycle => Self::GoldenSunbeams,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::GoldenSunbeams => "Golden Sunbeams",
            Self::DawnMist => "Dawn Mist",
            Self::MiddayCrystal => "Midday Crystal",
            Self::PrismSunset => "Prism Sunset",
            Self::AuroraMidnight => "Aurora Midnight",
            Self::DynamicCycle => "Live Day-Night Cycle",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CameraMode {
    CinematicFollow = 0,
    ClosePortrait = 1,
    HighExplore = 2,
    YggdrasilVista = 3,
}

impl CameraMode {
    pub fn next(self) -> Self {
        match self {
            Self::CinematicFollow => Self::ClosePortrait,
            Self::ClosePortrait => Self::HighExplore,
            Self::HighExplore => Self::YggdrasilVista,
            Self::YggdrasilVista => Self::CinematicFollow,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::CinematicFollow => "Centered Follow (Scroll Zoom)",
            Self::ClosePortrait => "Centered Close-Up",
            Self::HighExplore => "Centered High Explore",
            Self::YggdrasilVista => "Yggdrasil Archipelago Vista",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BuildMaterial {
    CocoaConcrete = 0,
    MetaMetal = 1,
    RainbowBrick = 2,
    UraniumRod = 3,
    AiServerRack = 4,
}

impl BuildMaterial {
    pub fn next(self) -> Self {
        match self {
            Self::CocoaConcrete => Self::MetaMetal,
            Self::MetaMetal => Self::RainbowBrick,
            Self::RainbowBrick => Self::UraniumRod,
            Self::UraniumRod => Self::AiServerRack,
            Self::AiServerRack => Self::CocoaConcrete,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::CocoaConcrete => "Cocoa Concrete",
            Self::MetaMetal => "Meta-Alloy Metal",
            Self::RainbowBrick => "Rainbow-Puff Brick",
            Self::UraniumRod => "☢ Uranium-235 Rod",
            Self::AiServerRack => "AI Server Rack",
        }
    }
    pub fn core_mat(self) -> u8 {
        match self {
            Self::CocoaConcrete => Mat::CocoaConcrete as u8,
            Self::MetaMetal => Mat::MetaMetal as u8,
            Self::RainbowBrick => Mat::RainbowBrick as u8,
            Self::UraniumRod => Mat::UraniumGlow as u8,
            Self::AiServerRack => Mat::ServerRackBlack as u8,
        }
    }
    pub fn trim_mat(self) -> u8 {
        match self {
            Self::CocoaConcrete => Mat::SeawallTrim as u8,
            Self::MetaMetal => Mat::SeawallTrim as u8,
            Self::RainbowBrick => Mat::CerealBowlCrystal as u8,
            Self::UraniumRod => Mat::CoolantSteel as u8,
            Self::AiServerRack => Mat::AiMatrixNeon as u8,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CandyKind {
    PeppermintSwirl = 0,
    PurpleSparkleFizz = 1,
    RainbowPrismGummy = 2,
    SourUraniumPop = 3,
}

impl CandyKind {
    pub fn from_u8(v: u8) -> Self {
        match v % 4 {
            0 => Self::PeppermintSwirl,
            1 => Self::PurpleSparkleFizz,
            2 => Self::RainbowPrismGummy,
            _ => Self::SourUraniumPop,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::PeppermintSwirl => "Peppermint Swirl Candy",
            Self::PurpleSparkleFizz => "Purple Sparkle Fizz Star",
            Self::RainbowPrismGummy => "Rainbow Prism Gummy",
            Self::SourUraniumPop => "Sour Uranium Isotope Pop",
        }
    }
    pub fn mesh_sub_id(self) -> f32 {
        match self {
            Self::PeppermintSwirl => 10.0,
            Self::PurpleSparkleFizz => 11.0,
            Self::RainbowPrismGummy => 12.0,
            Self::SourUraniumPop => 13.0,
        }
    }
    pub fn yields(self) -> (u32, u32) {
        // Returns (uranium_235, ai_silicon)
        match self {
            Self::PeppermintSwirl => (3, 2),
            Self::PurpleSparkleFizz => (2, 3),
            Self::RainbowPrismGummy => (2, 2),
            Self::SourUraniumPop => (5, 2),
        }
    }
}

#[derive(Clone, Debug)]
pub struct MagicCandy {
    pub id: u32,
    pub kind: CandyKind,
    pub pos: Vec3,
    pub bob_phase: f32,
    pub respawn_timer: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct BossOrb {
    pub pos: Vec3,
    pub vel: Vec3,
    pub life: f32,
    pub is_uranium: bool,
}

pub struct AiBoss {
    pub active: bool,
    pub defeated_count: u32,
    pub pos: Vec3,
    pub anchor: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub hp: f32,
    pub max_hp: f32,
    pub phase: u8,
    pub orbit_angle: f32,
    pub wing_phase: f32,
    pub attack_timer: f32,
    pub hit_flash: f32,
    pub orbs: Vec<BossOrb>,
    pub last_attack: String,
}

impl AiBoss {
    pub fn dormant() -> Self {
        Self {
            active: false,
            defeated_count: 0,
            pos: Vec3::new(0.0, 26.0, 14.0),
            anchor: Vec3::new(0.0, 14.0, 18.0),
            yaw: 0.0,
            pitch: 0.0,
            hp: 1000.0,
            max_hp: 1000.0,
            phase: 1,
            orbit_angle: 0.0,
            wing_phase: 0.0,
            attack_timer: 2.4,
            hit_flash: 0.0,
            orbs: Vec::with_capacity(24),
            last_attack: "Dormant — Build Nuclear Plant & AI Data Center".to_string(),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WeatherState {
    Clear = 0,
    RainbowSquall = 1,
    ElectricStorm = 2,
}

impl WeatherState {
    pub fn next(self) -> Self {
        match self {
            Self::Clear => Self::RainbowSquall,
            Self::RainbowSquall => Self::ElectricStorm,
            Self::ElectricStorm => Self::Clear,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::Clear => "Clear Sunbeams",
            Self::RainbowSquall => "Rainbow Squall",
            Self::ElectricStorm => "Electric Rainbow Storm!",
        }
    }
    pub fn target_intensity(self) -> f32 {
        match self {
            Self::Clear => 0.0,
            Self::RainbowSquall => 0.48,
            Self::ElectricStorm => 1.0,
        }
    }
}

#[derive(Clone, Copy)]
pub struct WaterRipple {
    pub x: f32,
    pub z: f32,
    pub age: f32,
    pub strength: f32,
}

pub struct FairyGuide {
    pub pos: Vec3,
    pub yaw: f32,
    pub wing_phase: f32,
    pub bob_phase: f32,
    pub celebrate_timer: f32,
    pub step: u8,          // 1..=7 progressive kid-friendly tutorial steps, 8 = Free-Play Champion!
    pub free_tip_idx: u8,  // Rotating free-play hints after Step 7
    pub moved_dist: f32,
    pub jumped_any: bool,
    pub ate_any: bool,
    pub opened_map: bool,
    pub guide_visible: bool,
    pub title: String,
    pub message: String,
    pub hint: String,
}

impl FairyGuide {
    pub fn new(start_pos: Vec3) -> Self {
        let mut f = Self {
            pos: start_pos.add(Vec3::new(1.55, 1.72, -0.75)),
            yaw: -0.42,
            wing_phase: 0.0,
            bob_phase: 0.0,
            celebrate_timer: 1.4,
            step: 1,
            free_tip_idx: 0,
            moved_dist: 0.0,
            jumped_any: false,
            ate_any: false,
            opened_map: false,
            guide_visible: true,
            title: String::new(),
            message: String::new(),
            hint: String::new(),
        };
        f.sync_step_copy();
        f
    }

    pub fn sync_step_copy(&mut self) {
        let (title, msg, hint) = match self.step {
            1 => (
                "Hi! I'm Lumina, Your Fairy Guide!",
                "Use Arrow Keys or WASD to run, and Space to jump! Let's trot around Yggdrasil Forest together!",
                "Move with Arrows / WASD & jump with Space",
            ),
            2 => (
                "Yummy Unicorn Treats!",
                "Press [F] (or click Eat) to munch Cocoa Puffs & Rainbow Cereal! Treats give you building blocks & super speed!",
                "Press [F] or click Eat on the bar below",
            ),
            3 => (
                "Poop-Build Minecraft Blocks!",
                "Press [5] to poop out a magical block right behind you! Press [6] to swap between Concrete, Rainbow Brick & Uranium!",
                "Press [5] or click Poop Block",
            ),
            4 => (
                "Castles & Magic Candies!",
                "Explore the Peppermint, Rainbow & Purple Sparkle Castles nearby! Walk over glowing Magic Candies to collect Uranium & AI Cores!",
                "Collect a glowing Castle Magic Candy",
            ),
            5 => (
                "Magic Map & Turtle Surfing!",
                "Press [M] to open your Magic Map and Bifrost-Warp to any Castle or Island — or press [8] to surf waves on a Magic Sea Turtle!",
                "Press [M] for Map or [8] to Surf Turtle",
            ),
            6 => (
                "Build Nuclear Plant & AI Center!",
                "Once you have 4 Uranium or 4 AI Cores from Candies, press [I] (or click Build Plant/AI) to construct your Nuclear Plant & AI Data Center!",
                "Press [I] or click Build Plant/AI",
            ),
            7 => (
                "Awaken the AI Unicorn Boss!",
                "Upgrade Nuclear (3/3) & AI Center (3/3) with [I] to wake OMEGA-PRISM! Blast it with [4] Horn Magic or [6→5] Uranium Poop!",
                "Reach 3/3 + 3/3 & battle OMEGA-PRISM!",
            ),
            _ => match self.free_tip_idx % 5 {
                0 => (
                    "Yggdrasil Champion!",
                    "You mastered the magic forest! Open Magic Map [M] anytime to discover randomized islands & the distant Continent!",
                    "Click Next Tip [?] for more secrets",
                ),
                1 => (
                    "Secret: Mega-Tsunami Surfing!",
                    "Press [8] to ride a Magic Sea Turtle, then press [9] to summon a 7-meter Rainbow Mega-Tsunami and launch off the crest with Space!",
                    "Try [8] Turtle + [9] Tsunami!",
                ),
                2 => (
                    "Secret: Minecraft Blueprints!",
                    "Press [7] to stamp a whole Tsunami Seawall, Ocean Arch Bridge, or Glowing Prism Watchtower in one click!",
                    "Press [7] to stamp a big structure",
                ),
                3 => (
                    "Secret: Breed Rainbow Foals!",
                    "Press [3] to call friendly unicorns close, then press [B] to hatch a baby foal with mixed coats, wings & horns! Inspect with [G]!",
                    "Press [3] Call, [B] Breed, [G] Genetics",
                ),
                _ => (
                    "Secret: Hoof Digging & Springs!",
                    "Press [X] to hoof-dig tunnels and unearth crystal geodes, or press [U] to conjure a flowing rainbow waterfall spring!",
                    "Press [X] Dig or [U] Water Spring",
                ),
            },
        };
        self.title = title.to_string();
        self.message = msg.to_string();
        self.hint = hint.to_string();
    }
}

pub struct MagicTurtle {
    pub id: u32,
    pub pos: Vec3,
    pub vel: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub roll: f32,
    pub paddle_phase: f32,
    pub surf_boost: f32,
    pub airborne: bool,
    pub home_orbit_angle: f32,
    pub home_orbit_radius: f32,
    pub parked_anchor: Option<(f32, f32)>,
    pub wake_cooldown: f32,
}

pub struct Unicorn {
    pub id: u32,
    pub name: String,
    pub genome: Genome,
    pub pheno: Phenotype,
    pub diet: DietProfile,
    pub pos: Vec3,
    pub vel: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub grounded: bool,
    pub gait_phase: f32,
    pub speed_smooth: f32,
    pub graze_timer: f32,
    pub dig_timer: f32,
    pub stomp_timer: f32,
    pub poop_timer: f32,
    pub magic_timer: f32,
    pub call_timer: f32,
    pub wing_flap_phase: f32,
    pub splash_cooldown: f32,
    pub age: f32,
    pub energy: f32,
    pub stamina: f32,
    pub magic: f32,
    pub bond: f32,
    pub breed_cooldown: f32,
    pub ai_target: Vec3,
    pub ai_timer: f32,
    pub ai_state: &'static str,
    pub mesh_version: u32,
    pub meshes: UnicornMeshes,
}

impl Unicorn {
    pub fn maturity(&self) -> f32 {
        clamp(0.56 + (self.age / 45.0).min(1.0) * 0.44, 0.56, 1.0)
    }
    pub fn is_adult(&self) -> bool {
        self.age >= 20.0
    }
    pub fn scale(&self) -> f32 {
        self.pheno.stature * self.maturity()
    }
    pub fn rebuild_mesh(&mut self) {
        self.meshes = build_unicorn_meshes(
            &self.pheno,
            self.diet.shares[DietKind::CocoaPuffs as usize],
            self.diet.shares[DietKind::RainbowCereal as usize],
        );
        self.mesh_version = self.mesh_version.wrapping_add(1);
    }
}

#[derive(Clone, Copy)]
pub struct Particle {
    pub pos: Vec3,
    pub vel: Vec3,
    pub color: [f32; 3],
    pub emissive: f32,
    pub size: f32,
    pub life: f32,
    pub max_life: f32,
    pub gravity: f32,
}

pub const DRAW_CMD_FLOATS: usize = 20;
pub const GLOBALS_FLOATS: usize = 112;
pub const MAX_RIPPLES: usize = 16;

pub struct Engine {
    pub world: VoxelWorld,
    pub mesh_pool: ChunkMeshPool,
    pub world_gen_id: u32,
    pub world_seed: u64,
    pub world_verts_total: usize,
    pub world_tris_total: usize,
    pub evict_timer: f32,

    // Infinite Exploration, Landmass Discovery & Magic Map Waypoints!
    pub discovered_islands: HashSet<u64>,
    pub continent_discovered: bool,
    pub current_region: String,
    pub compass_hint: String,
    pub waypoint_active: bool,
    pub waypoint_x: f32,
    pub waypoint_z: f32,
    pub waypoint_label: String,
    pub magic_map_rgba: Vec<u8>,
    pub magic_map_json: String,

    pub food_meshes: FoodMeshBank,
    pub turtle_meshes: TurtleMeshes,
    pub boss_meshes: UnicornMeshes,
    pub fairy_meshes: FairyMeshes,
    pub fairy: FairyGuide,
    pub perf_profile: u8, // 0 = Chromebook Fast, 1 = Balanced, 2 = Ultra
    pub unicorns: Vec<Unicorn>,
    pub turtles: Vec<MagicTurtle>,
    pub riding_turtle: Option<usize>,
    pub active_idx: usize,
    pub foods: Vec<FoodItem>,
    pub candies: Vec<MagicCandy>,
    pub next_candy_id: u32,
    pub candies_collected: u32,
    pub next_food_id: u32,
    pub next_unicorn_id: u32,
    pub particles: Vec<Particle>,
    pub water_frontier: VecDeque<(i32, i32, i32, u8)>,
    pub ripples: Vec<WaterRipple>,
    pub rng: Rng,

    // Minecraft-style diet building inventory, Nuclear Power Plant, AI Data Center & Final Boss!
    pub build_mat: BuildMaterial,
    pub stock_concrete: u32,
    pub stock_metal: u32,
    pub stock_rainbow: u32,
    pub stock_uranium: u32,
    pub stock_silicon: u32,
    pub uranium_blocks_pooped: u32,
    pub ai_racks_pooped: u32,
    pub nuclear_stage: u8,
    pub nuclear_pos: Option<Vec3>,
    pub datacenter_stage: u8,
    pub datacenter_pos: Option<Vec3>,
    pub ai_boss: AiBoss,
    pub next_blueprint: u32,
    pub total_blocks_built: u32,

    pub time: f32,
    pub day_time: f32,
    pub lighting_preset: LightingPreset,
    pub camera_mode: CameraMode,
    pub cam_yaw: f32,
    pub cam_pitch: f32,
    pub cam_dist: f32,
    pub user_zoom_dist: f32,
    pub cam_pos: Vec3,
    pub cam_target: Vec3,
    pub viewport_w: f32,
    pub viewport_h: f32,

    pub keys: u32,
    pub hoof_accum: f32,

    // Dynamic Waves, Weather, Storms, Lightning & Mega-Tsunamis!
    pub weather: WeatherState,
    pub weather_timer: f32,
    pub storm_intensity: f32,
    pub lightning_flash: f32,
    pub lightning_cooldown: f32,

    pub wave_cooldown: f32,
    pub surge_active: bool,
    pub surge_radius: f32,
    pub surge_center_x: f32,
    pub surge_center_z: f32,
    pub surge_strength: f32,
    pub surge_washed_shore: bool,
    pub total_waves_seen: u32,

    pub tsunami_active: bool,
    pub tsunami_strength: f32,
    pub tsunami_pos: f32,
    pub tsunami_end_pos: f32,
    pub tsunami_dir_x: f32,
    pub tsunami_dir_z: f32,
    pub tsunami_cooldown: f32,
    pub tsunami_washed: bool,
    pub total_tsunamis_seen: u32,

    pub total_bred: u32,
    pub total_dug_voxels: u32,
    pub total_transforms: u32,
    pub status_banner: String,
    pub status_banner_timer: f32,

    // Zero-copy GPU buffers in WASM linear memory
    pub globals_buf: Vec<f32>,
    pub draw_cmds_buf: Vec<f32>,
    pub lights_buf: Vec<f32>,
    pub light_count: usize,
    pub particles_buf: Vec<f32>,
    pub ripples_buf: Vec<f32>, // MAX_RIPPLES * 4 floats
    pub chunk_vis_buf: Vec<u8>, // per-chunk-slot bitmask: bit0 = in camera frustum, bit1 = in shadow frustum
    pub audio_events: Vec<u32>,
    pub hud_json: String,
}

impl Engine {
    pub fn new(seed: u64) -> Self {
        let mut engine = Self::build_world_state(seed, 1, 1, None, None, None, None);
        engine.pack_render_frame();
        engine.rebuild_hud_json();
        engine
    }

    pub fn ocean_params(&self) -> OceanParams {
        OceanParams {
            time: self.time,
            storm_intensity: self.storm_intensity,
            surge_strength: self.surge_strength,
            surge_radius: self.surge_radius,
            surge_center_x: self.surge_center_x,
            surge_center_z: self.surge_center_z,
            tsunami_strength: self.tsunami_strength,
            tsunami_pos: self.tsunami_pos,
            tsunami_dir_x: self.tsunami_dir_x,
            tsunami_dir_z: self.tsunami_dir_z,
        }
    }

    fn build_world_state(
        seed: u64,
        world_gen_id: u32,
        perf_profile: u8,
        food_meshes_reuse: Option<FoodMeshBank>,
        turtle_meshes_reuse: Option<TurtleMeshes>,
        boss_meshes_reuse: Option<UnicornMeshes>,
        fairy_meshes_reuse: Option<FairyMeshes>,
    ) -> Self {
        let mut rng = Rng::new(seed ^ 0x51A2_BEEF);
        let mut world = VoxelWorld::generate(seed);
        let mut mesh_pool = ChunkMeshPool::new();
        mesh_pool.remesh_dirty(&mut world, 0, 4, 2000);
        let world_verts_total = mesh_pool.verts_total;
        let world_tris_total = mesh_pool.tris_total;

        let food_meshes = food_meshes_reuse.unwrap_or_else(build_food_mesh_bank);
        let turtle_meshes = turtle_meshes_reuse.unwrap_or_else(build_turtle_meshes);
        let boss_meshes = boss_meshes_reuse.unwrap_or_else(build_ai_boss_meshes);
        let fairy_meshes = fairy_meshes_reuse.unwrap_or_else(build_fairy_meshes);
        let foods = populate_world_foods(&world, &mut rng);
        let next_food_id = foods.len() as u32 + 1;

        // Populate shimmering Magic Candies around all 5 Thematic Castles + inviting opening trails!
        let mut candies = Vec::with_capacity(64);
        let mut next_candy_id = 1u32;
        let mut push_candy = |kind: CandyKind, wx: f32, wz: f32, rng: &mut Rng| {
            let wy = world.query_ground_height(wx, wz, 36.0).max(SEA_LEVEL + 0.35);
            candies.push(MagicCandy {
                id: next_candy_id,
                kind,
                pos: Vec3::new(wx, wy + 0.42, wz),
                bob_phase: rng.range(0.0, TAU),
                respawn_timer: 0.0,
            });
            next_candy_id += 1;
        };

        // Welcoming starter Magic Candies right near spawn leading toward Peppermint & Rainbow Castles!
        for &(ck, cx, cz) in &[
            (CandyKind::PeppermintSwirl, -4.8, 28.5),
            (CandyKind::PurpleSparkleFizz, -9.5, 25.5),
            (CandyKind::RainbowPrismGummy, 4.8, 28.5),
            (CandyKind::SourUraniumPop, 9.6, 25.5),
            (CandyKind::PurpleSparkleFizz, 0.0, 23.0),
        ] {
            push_candy(ck, cx, cz, &mut rng);
        }

        // Rich candy hoards inside & around every Thematic Castle courtyard!
        for castle in &world.castles {
            let base_kind = CandyKind::from_u8(castle.theme.candy_kind_id());
            // Courtyard center Sour Uranium Isotope Pop + themed candy ring!
            push_candy(CandyKind::SourUraniumPop, castle.pos.x, castle.pos.z + 1.4, &mut rng);
            for k in 0..5 {
                let a = (k as f32) * (TAU / 5.0) + 0.3;
                let r = if k < 2 { 2.0 } else { castle.radius + 1.8 };
                let ck = if k % 3 == 0 {
                    CandyKind::PurpleSparkleFizz
                } else {
                    base_kind
                };
                push_candy(ck, castle.pos.x + a.cos() * r, castle.pos.z + a.sin() * r, &mut rng);
            }
        }

        let mut genomes = founder_genomes();
        if world_gen_id > 1 {
            for idx in [2usize, 4, 6, 8] {
                if let Some((_, g)) = genomes.get_mut(idx) {
                    g.coat = [
                        CoatAllele::from_usize(rng.range_usize(0, CoatAllele::COUNT)),
                        CoatAllele::from_usize(rng.range_usize(0, CoatAllele::COUNT)),
                    ];
                    g.pattern[0] = PatternAllele::from_usize(rng.range_usize(0, PatternAllele::COUNT));
                    g.sheen[0] = SheenAllele::from_usize(rng.range_usize(0, SheenAllele::COUNT));
                    g.horn[0] = HornAllele::from_usize(rng.range_usize(0, HornAllele::COUNT));
                    g.mane[0] = ManeAllele::from_usize(rng.range_usize(0, ManeAllele::COUNT));
                    g.wings[0] = WingAllele::from_usize(rng.range_usize(0, WingAllele::COUNT));
                    g.diet_affinity[0] = DietKind::from_usize(rng.range_usize(0, DietKind::COUNT));
                }
            }
        }

        let islet_a = world.islet_centers.first().copied().unwrap_or(Vec3::new(46.0, 5.0, 14.0));
        let spawn_coords: [(f32, f32, f32); 10] = [
            (0.0, 31.0, PI),
            (world.cocoa_center.x, world.cocoa_center.z, 0.8),
            (world.cereal_center.x, world.cereal_center.z, -0.7),
            (4.0, 7.0, 2.2),
            (-21.0, -14.0, 0.4),
            (world.cocoa_center.x - 3.6, world.cocoa_center.z + 2.8, -1.1),
            (10.5, 25.0, 2.6),
            (islet_a.x, islet_a.z, -1.8),
            (-4.6, 8.2, 1.4),
            (4.8, 28.0, -2.5),
        ];

        let mut unicorns = Vec::new();
        for (i, (name, genome)) in genomes.into_iter().enumerate() {
            let pheno = genome.resolve();
            let diet = DietProfile::new(pheno.favorite_diet);
            let (sx, sz, yaw) = spawn_coords[i % spawn_coords.len()];
            let sy = world.query_ground_height(sx, sz, 42.0);
            let meshes = build_unicorn_meshes(
                &pheno,
                diet.shares[DietKind::CocoaPuffs as usize],
                diet.shares[DietKind::RainbowCereal as usize],
            );
            unicorns.push(Unicorn {
                id: (i + 1) as u32,
                name: name.to_string(),
                genome,
                pheno,
                diet,
                pos: Vec3::new(sx, sy, sz),
                vel: Vec3::default(),
                yaw,
                pitch: 0.0,
                grounded: true,
                gait_phase: rng.range(0.0, TAU),
                speed_smooth: 0.0,
                graze_timer: 0.0,
                dig_timer: 0.0,
                stomp_timer: 0.0,
                poop_timer: 0.0,
                magic_timer: 0.0,
                call_timer: 0.0,
                wing_flap_phase: rng.range(0.0, TAU),
                splash_cooldown: 0.0,
                age: 99.0,
                energy: 92.0,
                stamina: 100.0,
                magic: 100.0,
                bond: 78.0,
                breed_cooldown: 0.0,
                ai_target: Vec3::new(sx, sy, sz),
                ai_timer: rng.range(1.0, 4.0),
                ai_state: "Exploring Archipelago",
                mesh_version: 1,
                meshes,
            });
        }

        // Spawn 3 Magic Sea Turtles cruising the open Rainbow Ocean waves!
        // Turtle #0 waits just off the South Concrete Pier (`z = 51.5`) in clear surf ready to ride!
        let turtles = vec![
            MagicTurtle {
                id: 1,
                pos: Vec3::new(3.0, SEA_LEVEL + 0.1, 51.5),
                vel: Vec3::default(),
                yaw: 0.75,
                pitch: 0.0,
                roll: 0.0,
                paddle_phase: 0.0,
                surf_boost: 0.0,
                airborne: false,
                home_orbit_angle: PI * 0.48,
                home_orbit_radius: 52.0,
                parked_anchor: None,
                wake_cooldown: 0.0,
            },
            MagicTurtle {
                id: 2,
                pos: Vec3::new(49.0, SEA_LEVEL + 0.1, -18.0),
                vel: Vec3::default(),
                yaw: -1.2,
                pitch: 0.0,
                roll: 0.0,
                paddle_phase: 2.1,
                surf_boost: 0.0,
                airborne: false,
                home_orbit_angle: -0.35,
                home_orbit_radius: 52.5,
                parked_anchor: None,
                wake_cooldown: 0.0,
            },
            MagicTurtle {
                id: 3,
                pos: Vec3::new(-50.0, SEA_LEVEL + 0.1, -16.0),
                vel: Vec3::default(),
                yaw: 2.2,
                pitch: 0.0,
                roll: 0.0,
                paddle_phase: 4.2,
                surf_boost: 0.0,
                airborne: false,
                home_orbit_angle: -2.82,
                home_orbit_radius: 53.0,
                parked_anchor: None,
                wake_cooldown: 0.0,
            },
        ];

        let start_pos = unicorns[0].pos;
        let fairy = FairyGuide::new(start_pos);
        let theme_name = world.theme.label();
        let (init_region, _, _, init_compass) = world.explore_status(start_pos.x, start_pos.y, start_pos.z);
        let banner = if world_gen_id == 1 {
            format!(
                "✨ Welcome to {} (Seed #{})! Follow Lumina the Fairy Guide to explore Castles, Magic Candies & build the AI Unicorn!",
                theme_name, seed
            )
        } else {
            format!(
                "New World: {} (Seed #{}) — Central Yggdrasil + 5 Castles! Follow Lumina or open Magic Map [M]!",
                theme_name, seed
            )
        };

        let chunk_vis_len = mesh_pool.slots.len();
        let mut engine = Self {
            world,
            mesh_pool,
            world_gen_id,
            world_seed: seed,
            world_verts_total,
            world_tris_total,
            evict_timer: 0.0,
            discovered_islands: HashSet::new(),
            continent_discovered: false,
            current_region: init_region,
            compass_hint: init_compass,
            waypoint_active: false,
            waypoint_x: 0.0,
            waypoint_z: 0.0,
            waypoint_label: String::new(),
            magic_map_rgba: Vec::with_capacity(320 * 320 * 4),
            magic_map_json: String::with_capacity(8192),
            food_meshes,
            turtle_meshes,
            boss_meshes,
            fairy_meshes,
            fairy,
            perf_profile: perf_profile.min(2),
            unicorns,
            turtles,
            riding_turtle: None,
            active_idx: 0,
            foods,
            candies,
            next_candy_id,
            candies_collected: 0,
            next_food_id,
            next_unicorn_id: 11,
            particles: Vec::with_capacity(2800),
            water_frontier: VecDeque::with_capacity(384),
            ripples: Vec::with_capacity(MAX_RIPPLES),
            rng,
            build_mat: BuildMaterial::CocoaConcrete,
            stock_concrete: 14,
            stock_metal: 12,
            stock_rainbow: 12,
            stock_uranium: 2,
            stock_silicon: 2,
            uranium_blocks_pooped: 0,
            ai_racks_pooped: 0,
            nuclear_stage: 0,
            nuclear_pos: None,
            datacenter_stage: 0,
            datacenter_pos: None,
            ai_boss: AiBoss::dormant(),
            next_blueprint: 0,
            total_blocks_built: 0,
            time: 0.0,
            day_time: 0.27,
            lighting_preset: LightingPreset::GoldenSunbeams,
            camera_mode: CameraMode::CinematicFollow,
            cam_yaw: 0.0,
            cam_pitch: 0.16,
            cam_dist: 9.2,
            user_zoom_dist: 9.2,
            cam_pos: Vec3::new(start_pos.x, start_pos.y + 2.65, start_pos.z + 9.05),
            cam_target: start_pos.add(Vec3::new(0.0, 1.20, 0.0)),
            viewport_w: 1280.0,
            viewport_h: 720.0,
            keys: 0,
            hoof_accum: 0.0,
            weather: WeatherState::Clear,
            weather_timer: 52.0,
            storm_intensity: 0.0,
            lightning_flash: 0.0,
            lightning_cooldown: 4.0,
            wave_cooldown: 16.0,
            surge_active: true,
            surge_radius: 74.0,
            surge_center_x: 0.0,
            surge_center_z: 0.0,
            surge_strength: 0.92,
            surge_washed_shore: false,
            total_waves_seen: 1,
            tsunami_active: false,
            tsunami_strength: 0.0,
            tsunami_pos: -120.0,
            tsunami_end_pos: 96.0,
            tsunami_dir_x: 0.55,
            tsunami_dir_z: 0.835,
            tsunami_cooldown: 95.0,
            tsunami_washed: false,
            total_tsunamis_seen: 0,
            total_bred: 0,
            total_dug_voxels: 0,
            total_transforms: 0,
            status_banner: banner,
            status_banner_timer: 8.5,
            globals_buf: vec![0.0; GLOBALS_FLOATS],
            draw_cmds_buf: Vec::with_capacity(300 * DRAW_CMD_FLOATS),
            lights_buf: vec![0.0; 16 * 8],
            light_count: 0,
            particles_buf: Vec::with_capacity(2800 * 8),
            ripples_buf: vec![0.0; MAX_RIPPLES * 4],
            chunk_vis_buf: vec![3u8; chunk_vis_len],
            audio_events: Vec::with_capacity(32),
            hud_json: String::with_capacity(7680),
        };

        for _ in 0..170 {
            engine.spawn_ambient_particle();
        }
        engine
    }

    pub fn set_perf_profile(&mut self, profile: u8) {
        let p = profile.min(2);
        self.perf_profile = p;
        let unload_rad = match p {
            0 => 14,
            1 => UNLOAD_RADIUS_COLS,
            _ => 22,
        };
        let pos = self.unicorns[self.active_idx].pos;
        let (pccx, pccz) = VoxelWorld::world_to_col(pos.x, pos.z);
        self.mesh_pool.evict_far(&mut self.world, pccx, pccz, unload_rad);
        self.world_verts_total = self.mesh_pool.verts_total;
        self.world_tris_total = self.mesh_pool.tris_total;
        self.pack_render_frame();
        self.rebuild_hud_json();
    }

    pub fn regenerate_world(&mut self, new_seed: u64) {
        let vw = self.viewport_w;
        let vh = self.viewport_h;
        let prof = self.perf_profile;
        let next_gen = self.world_gen_id.wrapping_add(1).max(1);
        let food_bank = std::mem::replace(&mut self.food_meshes, build_food_mesh_bank());
        let turtle_bank = std::mem::replace(&mut self.turtle_meshes, build_turtle_meshes());
        let boss_bank = std::mem::replace(&mut self.boss_meshes, build_ai_boss_meshes());
        let fairy_bank = std::mem::replace(&mut self.fairy_meshes, build_fairy_meshes());
        let mut next = Self::build_world_state(
            new_seed,
            next_gen,
            prof,
            Some(food_bank),
            Some(turtle_bank),
            Some(boss_bank),
            Some(fairy_bank),
        );
        next.viewport_w = vw;
        next.viewport_h = vh;
        next.audio_events.push(SFX_NEW_WORLD);
        next.pack_render_frame();
        next.rebuild_hud_json();
        *self = next;
    }

    pub fn set_viewport(&mut self, w: f32, h: f32) {
        self.viewport_w = w.max(64.0);
        self.viewport_h = h.max(64.0);
    }

    pub fn set_keys(&mut self, mask: u32) {
        self.keys = mask;
    }

    pub fn zoom_camera(&mut self, delta: f32) {
        let scale = (1.0 + delta * 0.10).clamp(0.72, 1.35);
        self.user_zoom_dist = clamp(self.user_zoom_dist * scale, 2.8, 78.0);
    }

    pub fn orbit_camera(&mut self, dx: f32, dy: f32) {
        self.cam_yaw -= dx * 0.0065;
        self.cam_pitch = clamp(self.cam_pitch + dy * 0.0055, 0.02, 1.24);
    }

    pub fn set_banner(&mut self, msg: impl Into<String>) {
        self.status_banner = msg.into();
        self.status_banner_timer = 5.5;
    }

    // =========================================================================
    // MAGIC MAP RASTERIZATION, SKY-BEACON WAYPOINTS & BIFROST HORN-WARP!
    // =========================================================================

    /// Renders a live `size x size` RGBA Magic Map + full JSON landmark directory into WASM linear memory!
    pub fn render_magic_map(&mut self, center_x: f32, center_z: f32, half_span: f32, size: usize) -> usize {
        let clamped_size = size.clamp(32, 384);
        let span = half_span.clamp(45.0, 900.0);
        self.world.render_magic_map_rgba(
            center_x,
            center_z,
            span,
            clamped_size,
            &mut self.magic_map_rgba,
            self.time,
            self.tsunami_active,
            self.tsunami_pos,
            self.tsunami_dir_x,
            self.tsunami_dir_z,
            self.surge_active,
            self.surge_center_x,
            self.surge_center_z,
            self.surge_radius,
        );

        let islands = self.world.collect_islands_in_bounds(center_x, center_z, span);
        let mut islands_json = String::with_capacity(islands.len() * 192);
        for (i, isl) in islands.iter().enumerate() {
            if i > 0 {
                islands_json.push(',');
            }
            let disc = self.discovered_islands.contains(&isl.id);
            islands_json.push_str(&format!(
                "{{\"id\":\"{}\",\"name\":\"{}\",\"archetype\":\"{}\",\"shape\":\"{}\",\
\"x\":{:.1},\"z\":{:.1},\"radius\":{:.1},\"peak\":{:.1},\"colorHex\":\"{}\",\
\"hasLagoon\":{},\"hasCrown\":{},\"discovered\":{}}}",
                isl.id,
                Self::escape_json(&isl.name),
                Self::escape_json(isl.archetype.label()),
                Self::escape_json(isl.shape.label()),
                isl.center_x,
                isl.center_z,
                isl.radius,
                isl.peak_height,
                isl.archetype.map_hex(),
                isl.has_lagoon,
                isl.has_floating_crown,
                disc,
            ));
        }

        let mut turtles_json = String::with_capacity(192);
        for (i, t) in self.turtles.iter().enumerate() {
            if i > 0 {
                turtles_json.push(',');
            }
            turtles_json.push_str(&format!(
                "{{\"id\":{},\"x\":{:.1},\"z\":{:.1}}}",
                t.id, t.pos.x, t.pos.z
            ));
        }

        let mut herd_json = String::with_capacity(512);
        for (i, h) in self.unicorns.iter().enumerate() {
            if i > 0 {
                herd_json.push(',');
            }
            herd_json.push_str(&format!(
                "{{\"x\":{:.1},\"z\":{:.1},\"name\":\"{}\",\"coatHex\":\"{}\",\"active\":{}}}",
                h.pos.x,
                h.pos.z,
                Self::escape_json(&h.name),
                h.pheno.coat_hex,
                i == self.active_idx,
            ));
        }

        let mut built_json = String::with_capacity(512);
        let mut built_count = 0usize;
        for (&(ccx, ccz), col) in &self.world.columns {
            if col.player_edited && built_count < 48 {
                if built_count > 0 {
                    built_json.push(',');
                }
                let bx = (ccx as f32) * COL_WORLD_SPAN + COL_WORLD_SPAN * 0.5;
                let bz = (ccz as f32) * COL_WORLD_SPAN + COL_WORLD_SPAN * 0.5;
                built_json.push_str(&format!("{{\"x\":{:.1},\"z\":{:.1}}}", bx, bz));
                built_count += 1;
            }
        }

        let mut castles_json = String::with_capacity(512);
        for (i, c) in self.world.castles.iter().enumerate() {
            if i > 0 {
                castles_json.push(',');
            }
            castles_json.push_str(&format!(
                "{{\"name\":\"{}\",\"theme\":\"{}\",\"x\":{:.1},\"z\":{:.1},\"colorHex\":\"{}\"}}",
                Self::escape_json(&c.name),
                Self::escape_json(c.theme.label()),
                c.pos.x,
                c.pos.z,
                c.theme.map_hex(),
            ));
        }

        let nuc_json = if let Some(np) = self.nuclear_pos {
            format!("{{\"built\":true,\"stage\":{},\"x\":{:.1},\"z\":{:.1}}}", self.nuclear_stage, np.x, np.z)
        } else {
            "{\"built\":false,\"stage\":0,\"x\":0,\"z\":0}".to_string()
        };
        let dc_json = if let Some(dp) = self.datacenter_pos {
            format!("{{\"built\":true,\"stage\":{},\"x\":{:.1},\"z\":{:.1}}}", self.datacenter_stage, dp.x, dp.z)
        } else {
            "{\"built\":false,\"stage\":0,\"x\":0,\"z\":0}".to_string()
        };
        let boss_json = format!(
            "{{\"active\":{},\"x\":{:.1},\"z\":{:.1},\"hp\":{:.0},\"maxHp\":{:.0},\"phase\":{}}}",
            self.ai_boss.active, self.ai_boss.pos.x, self.ai_boss.pos.z, self.ai_boss.hp, self.ai_boss.max_hp, self.ai_boss.phase
        );

        let u = &self.unicorns[self.active_idx];
        let pyaw = self.riding_turtle.map(|ti| self.turtles[ti].yaw).unwrap_or(u.yaw);

        self.magic_map_json.clear();
        self.magic_map_json.push_str(&format!(
            "{{\"centerX\":{:.1},\"centerZ\":{:.1},\"halfSpan\":{:.1},\"size\":{},\
\"worldSeed\":{},\"yggTheme\":\"{}\",\
\"yggdrasil\":{{\"x\":0,\"z\":0,\"name\":\"{}\"}},\
\"continent\":{{\"name\":\"{}\",\"centerX\":{:.1},\"centerZ\":{:.1},\"shoreX\":{:.1},\"shoreZ\":{:.1},\"discovered\":{}}},\
\"player\":{{\"x\":{:.1},\"z\":{:.1},\"yaw\":{:.3},\"ridingTurtle\":{}}},\
\"waypoint\":{{\"active\":{},\"x\":{:.1},\"z\":{:.1},\"label\":\"{}\"}},\
\"tsunami\":{{\"active\":{},\"pos\":{:.1},\"dirX\":{:.3},\"dirZ\":{:.3}}},\
\"nuclearPlant\":{},\"dataCenter\":{},\"aiBoss\":{},\
\"castles\":[{}],\"islands\":[{}],\"turtles\":[{}],\"herd\":[{}],\"built\":[{}]}}",
            center_x,
            center_z,
            span,
            clamped_size,
            self.world_seed,
            Self::escape_json(self.world.theme.label()),
            Self::escape_json(self.world.theme.label()),
            Self::escape_json(&self.world.continent.name),
            self.world.continent.center_x,
            self.world.continent.center_z,
            self.world.continent.shore_x,
            self.world.continent.shore_z,
            self.continent_discovered,
            u.pos.x,
            u.pos.z,
            pyaw,
            self.riding_turtle.is_some(),
            self.waypoint_active,
            self.waypoint_x,
            self.waypoint_z,
            Self::escape_json(&self.waypoint_label),
            self.tsunami_active,
            self.tsunami_pos,
            self.tsunami_dir_x,
            self.tsunami_dir_z,
            nuc_json,
            dc_json,
            boss_json,
            castles_json,
            islands_json,
            turtles_json,
            herd_json,
            built_json,
        ));

        self.magic_map_rgba.len()
    }

    fn resolve_map_label(&self, wx: f32, wz: f32) -> String {
        if self.ai_boss.active && (wx - self.ai_boss.pos.x).hypot(wz - self.ai_boss.pos.z) < 16.0 {
            return "OMEGA-PRISM (AI Unicorn Boss)".to_string();
        }
        if let Some(np) = self.nuclear_pos {
            if (wx - np.x).hypot(wz - np.z) < 10.0 {
                return format!("Nuclear Power Plant (Stage {}/3)", self.nuclear_stage);
            }
        }
        if let Some(dp) = self.datacenter_pos {
            if (wx - dp.x).hypot(wz - dp.z) < 10.0 {
                return format!("AI Data Center (Stage {}/3)", self.datacenter_stage);
            }
        }
        for c in &self.world.castles {
            if (wx - c.pos.x).hypot(wz - c.pos.z) < c.radius + 5.0 {
                return c.name.clone();
            }
        }
        if wx.hypot(wz) < 55.0 {
            return format!("Yggdrasil Central ({})", self.world.theme.label());
        }
        let sx0 = (wx / crate::world::ISLAND_SECTOR_SIZE).round() as i32;
        let sz0 = (wz / crate::world::ISLAND_SECTOR_SIZE).round() as i32;
        let mut best: Option<(f32, String)> = None;
        for dsz in -1..=1 {
            for dsx in -1..=1 {
                if let Some(isl) = self.world.island_in_sector(sx0 + dsx, sz0 + dsz) {
                    let d = (wx - isl.center_x).hypot(wz - isl.center_z);
                    if d < isl.radius * isl.elongation.max(1.0) + 14.0 {
                        if best.as_ref().map(|(bd, _)| d < *bd).unwrap_or(true) {
                            best = Some((d, isl.name));
                        }
                    }
                }
            }
        }
        if let Some((_, name)) = best {
            return name;
        }
        if self.world.continent_mask(wx, wz) > 0.05 {
            return self.world.continent.name.clone();
        }
        format!("Rainbow Sea ({:.0}, {:.0})", wx, wz)
    }

    /// Drops a shimmering Rainbow Sky-Beacon Waypoint on the Magic Map and locks the HUD Compass onto it!
    pub fn set_magic_waypoint(&mut self, wx: f32, wz: f32) {
        self.waypoint_active = true;
        self.waypoint_x = wx;
        self.waypoint_z = wz;
        self.waypoint_label = self.resolve_map_label(wx, wz);

        let p = self.unicorns[self.active_idx].pos;
        let dist = (wx - p.x).hypot(wz - p.z);
        let dir = VoxelWorld::compass_dir(wx - p.x, wz - p.z);
        self.compass_hint = format!("★ {} {} {:.0}m", self.waypoint_label, dir, dist);
        self.audio_events.push(SFX_HORN_MAGIC);
        self.set_banner(format!(
            "★ Magic Waypoint set: {} ({} {:.0}m) — Follow the Rainbow Sky-Beacon!",
            self.waypoint_label, dir, dist
        ));
        self.rebuild_hud_json();
    }

    pub fn clear_magic_waypoint(&mut self) {
        self.waypoint_active = false;
        self.waypoint_label.clear();
        let p = self.unicorns[self.active_idx].pos;
        let (_, _, _, compass) = self.world.explore_status(p.x, p.y, p.z);
        self.compass_hint = compass;
        self.set_banner("Magic Waypoint cleared — Compass returned to Realm Explorer mode.");
        self.rebuild_hud_json();
    }

    /// Bifrost Horn-Warp! Teleports cleanly to Central Yggdrasil, any randomized Island, the Continent,
    /// or open Rainbow Ocean (summoning your Magic Sea Turtle automatically if landing over deep sea!).
    pub fn bifrost_warp(&mut self, target_x: f32, target_z: f32) {
        if let Some(ti) = self.riding_turtle {
            let tp = self.turtles[ti].pos;
            self.turtles[ti].parked_anchor = Some((tp.x, tp.z));
            self.riding_turtle = None;
        }

        let label = self.resolve_map_label(target_x, target_z);
        let castle_target = self
            .world
            .castles
            .iter()
            .find(|c| (target_x - c.pos.x).hypot(target_z - c.pos.z) < c.radius + 3.0)
            .cloned();
        let is_ygg_center = castle_target.is_none() && target_x.hypot(target_z) < 20.0;

        let (mut lx, mut lz, mut found_dry) = if let Some(ref c) = castle_target {
            // Land cleanly right outside the Castle's open South Gatehouse facing into the candy courtyard!
            (c.pos.x, c.pos.z + c.radius + 1.8, true)
        } else if is_ygg_center {
            (0.0f32, 31.0f32, true)
        } else {
            let h0 = self.world.query_ground_height(target_x, target_z, 46.0);
            if h0 > SEA_LEVEL + 0.55 {
                (target_x, target_z, true)
            } else {
                // Spiral outward for Crescent Atoll rims or coastal beaches so we land cleanly on dry terrain!
                let mut best = (target_x, target_z, h0, false);
                'spiral: for rad in [4.5f32, 8.5, 12.5, 17.0, 22.0] {
                    for k in 0..12 {
                        let ang = (k as f32) * (TAU / 12.0);
                        let px = target_x + ang.cos() * rad;
                        let pz = target_z + ang.sin() * rad;
                        let ph = self.world.query_ground_height(px, pz, 46.0);
                        if ph > SEA_LEVEL + 0.55 {
                            best = (px, pz, ph, true);
                            break 'spiral;
                        }
                        if ph > best.2 {
                            best = (px, pz, ph, false);
                        }
                    }
                }
                (best.0, best.1, best.3)
            }
        };

        // Pre-stream a 5x5 column patch around the warp landing so the player immediately stands on meshed micro-voxels!
        let (pccx, pccz) = VoxelWorld::world_to_col(lx, lz);
        for dz in -2..=2 {
            for dx in -2..=2 {
                let ccx = pccx + dx;
                let ccz = pccz + dz;
                if !self.world.generated_cols.contains(&(ccx, ccz)) {
                    let feat = self.world.generate_streaming_column(ccx, ccz);
                    for (fk, fpos) in feat.foods {
                        if self.foods.len() < 340 {
                            self.spawn_dropped_food(fk, fpos);
                        }
                    }
                    for (ck, cpos) in feat.candies {
                        if self.candies.len() < 160 {
                            self.spawn_magic_candy(CandyKind::from_u8(ck), cpos);
                        }
                    }
                    for l in feat.lights {
                        if self.world.lights.len() < 160 {
                            self.world.lights.push(l);
                        }
                    }
                } else {
                    self.world.mark_column_dirty(ccx, ccz);
                }
            }
        }
        let _ = self.mesh_pool.remesh_dirty(&mut self.world, pccx, pccz, 64);
        self.world_verts_total = self.mesh_pool.verts_total;
        self.world_tris_total = self.mesh_pool.tris_total;

        let exact_y = self.world.query_ground_height(lx, lz, 48.0);
        if exact_y <= SEA_LEVEL + 0.35 {
            found_dry = false;
        }

        let face_yaw = if is_ygg_center {
            PI // Face majestic Central Yggdrasil World-Tree!
        } else if (target_x - lx).hypot(target_z - lz) > 1.5 {
            (target_x - lx).atan2(target_z - lz)
        } else {
            (-lx).atan2(-lz) // Face toward Central Yggdrasil on the horizon!
        };

        if found_dry {
            let u = &mut self.unicorns[self.active_idx];
            u.pos = Vec3::new(lx, exact_y + 0.20, lz);
            u.vel = Vec3::default();
            u.yaw = face_yaw;
            u.pitch = 0.0;
            u.grounded = true;
            u.magic_timer = 1.4;
        } else {
            // Warped onto open Rainbow Sea -> automatically summon & mount Magic Sea Turtle #0!
            lx = target_x;
            lz = target_z;
            let op = self.ocean_params();
            let wy = sample_ocean_height(lx, lz, &op);
            self.turtles[0].pos = Vec3::new(lx, wy, lz);
            self.turtles[0].vel = Vec3::default();
            self.turtles[0].yaw = face_yaw;
            self.turtles[0].parked_anchor = Some((lx, lz));
            self.riding_turtle = Some(0);
            let u = &mut self.unicorns[self.active_idx];
            u.pos = Vec3::new(lx, wy + 0.42, lz);
            u.vel = Vec3::default();
            u.yaw = face_yaw;
            u.grounded = true;
            u.magic_timer = 1.4;
        }

        // Snap camera cleanly behind the unicorn so there's zero disorienting cross-map fly-through!
        let upos = self.unicorns[self.active_idx].pos;
        let uscale = self.unicorns[self.active_idx].scale();
        self.fairy.pos = upos.add(Vec3::new(1.55, 1.72, 0.55));
        self.fairy.celebrate_timer = 1.1;
        self.camera_mode = CameraMode::CinematicFollow;
        self.cam_yaw = (face_yaw + PI).rem_euclid(TAU);
        self.cam_pitch = 0.22;
        self.user_zoom_dist = 9.2;
        self.cam_dist = 9.2;
        let cp = self.cam_pitch.cos();
        let target_c = upos.add(Vec3::new(0.0, 1.18 * uscale, 0.0));
        self.cam_target = target_c;
        self.cam_pos = Vec3::new(
            target_c.x + self.cam_yaw.sin() * cp * 9.2,
            target_c.y + self.cam_pitch.sin() * 9.2,
            target_c.z + self.cam_yaw.cos() * cp * 9.2,
        );

        // Spectacular Bifrost rainbow warp vortex particles!
        for k in 0..64 {
            let t = k as f32 / 64.0;
            let a = t * TAU * 4.0;
            let r = 1.2 + t * 2.2;
            self.push_particle(Particle {
                pos: upos.add(Vec3::new(a.cos() * r, t * 4.5, a.sin() * r)),
                vel: Vec3::new(a.cos() * 2.4, 2.2 + t * 1.5, a.sin() * 2.4),
                color: rainbow_spectral(t),
                emissive: 2.6,
                size: 0.13,
                life: 1.8,
                max_life: 1.8,
                gravity: -1.1,
            });
        }

        self.audio_events.push(SFX_NEW_WORLD);
        self.audio_events.push(SFX_HORN_MAGIC);
        self.stream_world_around_player(0.016);
        self.set_banner(format!(
            "🌈 Bifrost Horn-Warp → {}!{}",
            label,
            if found_dry { "" } else { " (Surfing Magic Sea Turtle!)" }
        ));
        self.pack_render_frame();
        self.rebuild_hud_json();
    }

    pub fn add_ripple(&mut self, x: f32, z: f32, strength: f32) {
        if self.ripples.len() >= MAX_RIPPLES {
            self.ripples.remove(0);
        }
        self.ripples.push(WaterRipple {
            x,
            z,
            age: 0.0,
            strength: clamp(strength, 0.2, 2.5),
        });
    }

    pub fn trigger_action(&mut self, action: u32) {
        if action >= ACT_SELECT_UNICORN_BASE {
            let idx = (action - ACT_SELECT_UNICORN_BASE) as usize;
            if idx < self.unicorns.len() {
                self.riding_turtle = None;
                self.active_idx = idx;
                let name = self.unicorns[idx].name.clone();
                self.set_banner(format!("Now running as {} (Gen {})", name, self.unicorns[idx].genome.generation));
            }
            return;
        }
        match action {
            ACT_EAT => self.action_eat_nearby(),
            ACT_DROP_COCOA => self.action_drop_food(DietKind::CocoaPuffs),
            ACT_DROP_CEREAL => self.action_drop_food(DietKind::RainbowCereal),
            ACT_HERD_CALL => self.action_herd_call(),
            ACT_HORN_MAGIC => self.action_horn_magic(),
            ACT_BREED => self.action_breed_nearby(),
            ACT_SWITCH_UNICORN => {
                self.riding_turtle = None;
                self.active_idx = (self.active_idx + 1) % self.unicorns.len();
                let u = &self.unicorns[self.active_idx];
                self.set_banner(format!(
                    "Switched to {} — {} • Favors {}",
                    u.name, u.pheno.horn.label(), u.pheno.favorite_diet.label()
                ));
            }
            ACT_RAINBOW_WAVE => self.trigger_rainbow_wave(true),
            ACT_CYCLE_LIGHTING => {
                self.lighting_preset = self.lighting_preset.next();
                match self.lighting_preset {
                    LightingPreset::GoldenSunbeams => self.day_time = 0.27,
                    LightingPreset::DawnMist => self.day_time = 0.22,
                    LightingPreset::MiddayCrystal => self.day_time = 0.45,
                    LightingPreset::PrismSunset => self.day_time = 0.675,
                    LightingPreset::AuroraMidnight => self.day_time = 0.96,
                    LightingPreset::DynamicCycle => {}
                }
                self.set_banner(format!("Lighting: {}", self.lighting_preset.label()));
            }
            ACT_CYCLE_CAMERA => {
                self.camera_mode = self.camera_mode.next();
                match self.camera_mode {
                    CameraMode::CinematicFollow => { self.user_zoom_dist = 8.6; self.cam_pitch = 0.24; }
                    CameraMode::ClosePortrait => { self.user_zoom_dist = 4.2; self.cam_pitch = 0.16; }
                    CameraMode::HighExplore => { self.user_zoom_dist = 26.0; self.cam_pitch = 0.52; }
                    CameraMode::YggdrasilVista => { self.user_zoom_dist = 76.0; self.cam_pitch = 0.28; }
                }
                self.set_banner(format!("Camera: {}", self.camera_mode.label()));
            }
            ACT_RECENTER_CAM => {
                let yaw = if let Some(ti) = self.riding_turtle {
                    self.turtles[ti].yaw
                } else {
                    self.unicorns[self.active_idx].yaw
                };
                self.camera_mode = CameraMode::CinematicFollow;
                self.cam_yaw = (yaw + PI).rem_euclid(TAU);
                self.cam_pitch = 0.24;
                self.user_zoom_dist = 8.6;
                self.set_banner(format!("Camera centered on {}", self.unicorns[self.active_idx].name));
            }
            ACT_HOOF_DIG => self.action_hoof_dig(),
            ACT_WATER_SPRING => self.action_water_spring(),
            ACT_RAISE_SPIRE => self.action_raise_spire(),
            ACT_FLORA_BLOOM => self.action_flora_bloom(),
            ACT_POOP_BUILD => self.action_poop_build_block(),
            ACT_CYCLE_BUILD_MAT => {
                self.build_mat = self.build_mat.next();
                self.set_banner(format!(
                    "Build Material: {} (C:{} M:{} R:{} • ☢U:{} AI:{})",
                    self.build_mat.label(), self.stock_concrete, self.stock_metal, self.stock_rainbow,
                    self.stock_uranium, self.stock_silicon
                ));
            }
            ACT_STAMP_BLUEPRINT => self.action_stamp_blueprint(),
            ACT_BUILD_FACILITY => self.action_build_facility(),
            ACT_SURF_TURTLE => self.action_toggle_surf_turtle(),
            ACT_TRIGGER_TSUNAMI => self.trigger_tsunami(true),
            ACT_CYCLE_WEATHER => {
                self.weather = self.weather.next();
                self.weather_timer = 75.0;
                if self.weather == WeatherState::ElectricStorm {
                    self.lightning_flash = 0.95;
                    self.audio_events.push(SFX_THUNDER);
                }
                self.set_banner(format!("Weather: {}", self.weather.label()));
            }
            ACT_RANDOMIZE_WORLD => {
                let raw = self.world_seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407) ^ ((self.time * 9973.0) as u64);
                let next_seed = (raw >> 16) % 999_999 + 1;
                let adjusted = if next_seed % (WorldTheme::COUNT as u64) == self.world_seed % (WorldTheme::COUNT as u64) {
                    next_seed + 1
                } else {
                    next_seed
                };
                self.regenerate_world(adjusted);
            }
            ACT_ZOOM_IN => self.zoom_camera(-2.2),
            ACT_ZOOM_OUT => self.zoom_camera(2.2),
            ACT_FAIRY_NEXT_TIP => {
                self.fairy.guide_visible = true;
                if self.fairy.step < 8 {
                    self.fairy.step += 1;
                } else {
                    self.fairy.free_tip_idx = self.fairy.free_tip_idx.wrapping_add(1);
                }
                self.fairy.sync_step_copy();
                self.fairy.celebrate_timer = 1.25;
                self.audio_events.push(SFX_CANDY_PICKUP);
                let fpos = self.fairy.pos;
                for k in 0..18 {
                    let col = if k % 2 == 0 { [1.0, 0.56, 0.92] } else { [0.80, 0.34, 1.0] };
                    self.spawn_burst_particle(fpos, col, 2.4, 0.085, 3.2);
                }
            }
            ACT_FAIRY_TOGGLE => {
                self.fairy.guide_visible = !self.fairy.guide_visible;
                if self.fairy.guide_visible {
                    self.fairy.celebrate_timer = 0.85;
                }
            }
            ACT_MARK_MAP_OPENED => {
                self.fairy.opened_map = true;
            }
            _ => {}
        }
    }

    /// Places a crisp 1.00m x 1.00m x 1.00m (4x4x4 micro-voxels!) Minecraft-style architectural block
    /// snapped cleanly onto the 4-voxel grid (`bx, by, bz`), with chamfered metallic/crystal corner trim!
    fn place_minecraft_block(&mut self, bx: i32, by: i32, bz: i32, mat: BuildMaterial) -> u32 {
        let vx0 = bx * 4;
        let vy0 = by * 4;
        let vz0 = bz * 4;
        let core = mat.core_mat();
        let trim = mat.trim_mat();
        let mut placed = 0u32;

        for dy in 0..4i32 {
            for dz in 0..4i32 {
                for dx in 0..4i32 {
                    let on_x = dx == 0 || dx == 3;
                    let on_y = dy == 0 || dy == 3;
                    let on_z = dz == 0 || dz == 3;
                    let edge_count = (on_x as u8) + (on_y as u8) + (on_z as u8);
                    // Crisp riveted steel/gold frame on the 8 corners & top/bottom seams!
                    let m = if edge_count == 3 || (mat == BuildMaterial::MetaMetal && edge_count >= 2 && (dx + dy + dz) % 2 == 0) {
                        trim
                    } else {
                        core
                    };
                    if self.world.set_live(vx0 + dx, vy0 + dy, vz0 + dz, m) {
                        placed += 1;
                    }
                }
            }
        }
        placed
    }

    /// [5 / K] Poop out a Minecraft-style Concrete, Meta-Metal, Rainbow Brick, Uranium-235 Rod, or AI Server Rack!
    fn action_poop_build_block(&mut self) {
        let mat = self.build_mat;
        let stock = match mat {
            BuildMaterial::CocoaConcrete => &mut self.stock_concrete,
            BuildMaterial::MetaMetal => &mut self.stock_metal,
            BuildMaterial::RainbowBrick => &mut self.stock_rainbow,
            BuildMaterial::UraniumRod => &mut self.stock_uranium,
            BuildMaterial::AiServerRack => &mut self.stock_silicon,
        };
        if *stock == 0 {
            let tip = match mat {
                BuildMaterial::UraniumRod | BuildMaterial::AiServerRack => {
                    "Collect Magic Candies around the Peppermint, Rainbow & Purple Sparkle Castles!"
                }
                _ => "Eat Cocoa Puffs [1→F] or Rainbow Cereal [2→F] to restock!",
            };
            self.set_banner(format!("Out of {}! {}", mat.label(), tip));
            return;
        }
        *stock -= 1;

        let (tail_pos, block_coords) = {
            let u = &mut self.unicorns[self.active_idx];
            u.poop_timer = 0.65;
            let bx_w = u.pos.x - u.yaw.sin() * 1.45;
            let bz_w = u.pos.z - u.yaw.cos() * 1.45;
            let ground_y = self.world.query_ground_height(bx_w, bz_w, u.pos.y + 1.8).max(SEA_LEVEL - 0.5);
            let (vx, vy, vz) = VoxelWorld::world_to_voxel(bx_w, ground_y, bz_w);
            let bx = vx.div_euclid(4);
            let bz = vz.div_euclid(4);
            let mut by = vy.div_euclid(4);
            while by < 52 && self.world.get(bx * 4 + 1, by * 4 + 2, bz * 4 + 1) != 0 && !is_water_voxel(self.world.get(bx * 4 + 1, by * 4 + 2, bz * 4 + 1)) {
                by += 1;
            }
            (Vec3::new(bx_w, ground_y + 0.5, bz_w), (bx, by, bz))
        };

        let placed = self.place_minecraft_block(block_coords.0, block_coords.1, block_coords.2, mat);
        self.total_blocks_built += 1;
        self.total_transforms += 1;
        self.audio_events.push(SFX_POOP_BUILD);

        let pcol = material_def(mat.core_mat()).color;
        for k in 0..28 {
            let col = if mat == BuildMaterial::RainbowBrick {
                rainbow_spectral(k as f32 / 28.0)
            } else if mat == BuildMaterial::UraniumRod {
                if k % 3 == 0 { [0.80, 0.30, 1.0] } else { [0.32, 1.0, 0.20] }
            } else if mat == BuildMaterial::AiServerRack {
                if k % 2 == 0 { [0.78, 0.28, 1.0] } else { [0.24, 0.94, 1.0] }
            } else {
                pcol
            };
            self.spawn_burst_particle(
                tail_pos,
                col,
                if matches!(mat, BuildMaterial::RainbowBrick | BuildMaterial::UraniumRod | BuildMaterial::AiServerRack) { 2.3 } else { 0.4 },
                0.10,
                4.2,
            );
        }

        // Pooping Uranium near OMEGA-PRISM detonates a hilarious CRITICAL REACTOR OVERLOAD!
        if mat == BuildMaterial::UraniumRod && self.ai_boss.active {
            let bdist = self.ai_boss.pos.sub(tail_pos).len();
            if bdist < 22.0 {
                self.damage_ai_boss(185.0, "☢ URANIUM POOP OVERLOAD");
                return;
            }
        }

        // Organic Minecraft progression: pooping Uranium Rods / AI Server Racks also advances Nuclear & AI Facilities!
        if mat == BuildMaterial::UraniumRod {
            self.uranium_blocks_pooped += 1;
            if self.nuclear_pos.is_none() {
                self.nuclear_pos = Some(tail_pos);
            }
            if self.nuclear_stage < 3 && self.uranium_blocks_pooped % 3 == 0 {
                let next_s = self.nuclear_stage + 1;
                self.construct_nuclear_stage(next_s, tail_pos);
                return;
            }
        } else if mat == BuildMaterial::AiServerRack {
            self.ai_racks_pooped += 1;
            if self.datacenter_pos.is_none() {
                self.datacenter_pos = Some(tail_pos);
            }
            if self.datacenter_stage < 3 && self.ai_racks_pooped % 3 == 0 {
                let next_s = self.datacenter_stage + 1;
                self.construct_datacenter_stage(next_s, tail_pos);
                return;
            }
        }

        let rem = match mat {
            BuildMaterial::CocoaConcrete => self.stock_concrete,
            BuildMaterial::MetaMetal => self.stock_metal,
            BuildMaterial::RainbowBrick => self.stock_rainbow,
            BuildMaterial::UraniumRod => self.stock_uranium,
            BuildMaterial::AiServerRack => self.stock_silicon,
        };
        self.set_banner(format!(
            "Pooped a 1m {} Block! ({} voxels • {} left • [6] Material • [I] Build Nuclear/AI Facility)",
            mat.label(), placed, rem
        ));
    }

    /// [7] Building Dynamics Blueprint Stamp! Constructs real Minecraft-style structures aligned to your heading:
    /// 0 = Tsunami-Breaker Seawall (3x3), 1 = Ocean Arch Bridge Span (5x2), 2 = Glowing Watchtower!
    fn action_stamp_blueprint(&mut self) {
        let mat = self.build_mat;
        let cost = 3u32;
        let stock = match mat {
            BuildMaterial::CocoaConcrete => &mut self.stock_concrete,
            BuildMaterial::MetaMetal => &mut self.stock_metal,
            BuildMaterial::RainbowBrick => &mut self.stock_rainbow,
            BuildMaterial::UraniumRod => &mut self.stock_uranium,
            BuildMaterial::AiServerRack => &mut self.stock_silicon,
        };
        if *stock < cost {
            self.set_banner(format!(
                "Need {} {} blocks for a Blueprint! Collect Candies/Foods or press [6] to switch material!",
                cost, mat.label()
            ));
            return;
        }
        *stock -= cost;

        let bp = self.next_blueprint % 3;
        self.next_blueprint += 1;

        let (origin, fwd_x, fwd_z, right_x, right_z, bx0, by0, bz0) = {
            let u = &mut self.unicorns[self.active_idx];
            u.poop_timer = 0.72;
            u.stomp_timer = 0.55;
            // Snap direction to primary Minecraft cardinal axis (N/S/E/W) for razor-clean walls & bridges!
            let sx = u.yaw.sin();
            let sz = u.yaw.cos();
            let (fx, fz) = if sx.abs() > sz.abs() {
                (if sx > 0.0 { 1i32 } else { -1 }, 0i32)
            } else {
                (0i32, if sz > 0.0 { 1i32 } else { -1 })
            };
            let (rx, rz) = (-fz, fx);
            let ox = u.pos.x + (fx as f32) * 3.0;
            let oz = u.pos.z + (fz as f32) * 3.0;
            let oy = self.world.query_ground_height(ox, oz, u.pos.y + 1.8).max(SEA_LEVEL);
            let (vx, vy, vz) = VoxelWorld::world_to_voxel(ox, oy, oz);
            (Vec3::new(ox, oy, oz), fx, fz, rx, rz, vx.div_euclid(4), vy.div_euclid(4), vz.div_euclid(4))
        };

        let mut blocks = 0u32;
        let label = match bp {
            0 => {
                // Reinforced 5-wide x 3-tall Tsunami-Breaker Seawall!
                for w in -2..=2i32 {
                    for h in 0..3i32 {
                        let m = if h == 2 { BuildMaterial::MetaMetal } else { mat };
                        self.place_minecraft_block(bx0 + right_x * w, by0 + h, bz0 + right_z * w, m);
                        blocks += 1;
                    }
                }
                "Tsunami-Breaker Seawall (5×3)"
            }
            1 => {
                // 5-block Minecraft Arch Bridge extending forward over water or chasms!
                for step in 0..5i32 {
                    for w in -1..=1i32 {
                        let m = if w.abs() == 1 { BuildMaterial::MetaMetal } else { mat };
                        self.place_minecraft_block(
                            bx0 + fwd_x * step + right_x * w,
                            by0,
                            bz0 + fwd_z * step + right_z * w,
                            m,
                        );
                        blocks += 1;
                    }
                    if step == 0 || step == 4 {
                        // Support pillars downward into ocean floor!
                        for d in 1..=3i32 {
                            self.place_minecraft_block(bx0 + fwd_x * step + right_x, by0 - d, bz0 + fwd_z * step + right_z, BuildMaterial::CocoaConcrete);
                            self.place_minecraft_block(bx0 + fwd_x * step - right_x, by0 - d, bz0 + fwd_z * step - right_z, BuildMaterial::CocoaConcrete);
                        }
                    }
                }
                "Ocean Arch Bridge Span (5×3)"
            }
            _ => {
                // 3x3 Hollow Concrete & Meta-Metal Watchtower with glowing Rainbow Prism Roof!
                for h in 0..4i32 {
                    for dz in -1..=1i32 {
                        for dx in -1..=1i32 {
                            if h < 3 && dx == 0 && dz == 0 {
                                continue; // Hollow doorway interior!
                            }
                            if h < 2 && dx == -fwd_x && dz == -fwd_z {
                                continue; // Walk-in doorway facing player!
                            }
                            let m = if h == 3 { BuildMaterial::RainbowBrick } else if h == 2 { BuildMaterial::MetaMetal } else { mat };
                            self.place_minecraft_block(bx0 + dx, by0 + h, bz0 + dz, m);
                            blocks += 1;
                        }
                    }
                }
                "Prism Beacon Watchtower"
            }
        };

        self.total_blocks_built += blocks;
        self.total_transforms += 1;
        self.audio_events.push(SFX_SPIRE_RAISE);
        for k in 0..42 {
            self.spawn_burst_particle(origin.add(Vec3::new(0.0, 1.4, 0.0)), rainbow_spectral(k as f32 / 42.0), 2.1, 0.11, 5.4);
        }
        self.set_banner(format!("Built Minecraft {} ({} blocks)! Press 7 again for next blueprint.", label, blocks));
    }

    // =========================================================================
    // MAGIC CANDIES -> POOP URANIUM -> NUCLEAR PLANT -> AI DATA CENTER -> BOSS!
    // =========================================================================

    fn spawn_magic_candy(&mut self, kind: CandyKind, pos: Vec3) {
        let id = self.next_candy_id;
        self.next_candy_id += 1;
        self.candies.push(MagicCandy {
            id,
            kind,
            pos,
            bob_phase: self.rng.range(0.0, TAU),
            respawn_timer: 0.0,
        });
    }

    fn collect_candy_at(&mut self, ci: usize) {
        let (kind, cpos) = {
            let c = &mut self.candies[ci];
            c.respawn_timer = 35.0;
            (c.kind, c.pos)
        };
        let (u_gain, ai_gain) = kind.yields();
        self.stock_uranium += u_gain;
        self.stock_silicon += ai_gain;
        self.candies_collected += 1;
        self.fairy.ate_any = true;

        match kind {
            CandyKind::PeppermintSwirl => {
                self.stock_concrete += 2;
                let u = &mut self.unicorns[self.active_idx];
                u.stamina = 100.0;
                u.energy = clamp(u.energy + 20.0, 0.0, 100.0);
                u.diet.rainbow_rush_timer = clamp(u.diet.rainbow_rush_timer + 10.0, 0.0, 45.0);
            }
            CandyKind::PurpleSparkleFizz => {
                let u = &mut self.unicorns[self.active_idx];
                u.magic = 100.0;
                u.energy = clamp(u.energy + 22.0, 0.0, 100.0);
                u.magic_timer = 1.1;
            }
            CandyKind::RainbowPrismGummy => {
                self.stock_rainbow += 3;
                let u = &mut self.unicorns[self.active_idx];
                u.magic = 100.0;
                u.stamina = 100.0;
                u.diet.rainbow_rush_timer = clamp(u.diet.rainbow_rush_timer + 16.0, 0.0, 45.0);
            }
            CandyKind::SourUraniumPop => {
                let u = &mut self.unicorns[self.active_idx];
                u.magic = 100.0;
                u.stamina = 100.0;
                u.energy = 100.0;
                u.poop_timer = 0.35;
            }
        }

        self.audio_events.push(SFX_CANDY_PICKUP);
        // Glorious burst of Purple Sparkles + Candy theme sparkles!
        for k in 0..34 {
            let col = if k % 2 == 0 {
                [0.80, 0.30, 1.0] // Signature Purple Sparkles!
            } else {
                match kind {
                    CandyKind::PeppermintSwirl => if k % 4 == 1 { [1.0, 0.18, 0.30] } else { [1.0, 0.96, 1.0] },
                    CandyKind::PurpleSparkleFizz => [0.92, 0.46, 1.0],
                    CandyKind::RainbowPrismGummy => rainbow_spectral(k as f32 / 34.0),
                    CandyKind::SourUraniumPop => [0.32, 1.0, 0.22],
                }
            };
            self.spawn_burst_particle(cpos, col, 2.5, 0.11, 4.8);
        }

        let ready_hint = if self.nuclear_stage < 3 && self.stock_uranium >= 4 {
            " Press [I] to Poop-Build Nuclear Power Plant!"
        } else if self.datacenter_stage < 3 && self.stock_silicon >= 4 {
            " Press [I] to Poop-Build AI Data Center!"
        } else {
            " Press [6→5] to Poop Uranium or [I] to build Nuclear/AI!"
        };
        self.set_banner(format!(
            "🍬 Ate {}! (+{} ☢ Uranium, +{} AI Cores • Total ☢:{} AI:{}){}",
            kind.label(), u_gain, ai_gain, self.stock_uranium, self.stock_silicon, ready_hint
        ));
    }

    fn tick_magic_candies(&mut self, dt: f32) {
        let p_pos = self.unicorns[self.active_idx].pos;
        let mut pickup_idx = None;
        for (i, c) in self.candies.iter_mut().enumerate() {
            if c.respawn_timer > 0.0 {
                c.respawn_timer = (c.respawn_timer - dt).max(0.0);
                continue;
            }
            let d = (c.pos.x - p_pos.x).hypot(c.pos.z - p_pos.z);
            if d < 2.65 && (c.pos.y - p_pos.y).abs() < 3.4 {
                pickup_idx = Some(i);
                break;
            }
        }
        if let Some(ci) = pickup_idx {
            self.collect_candy_at(ci);
        }
    }

    /// [I] Poop-Construct the next mega-stage of your Nuclear Power Plant (0->3) or AI Data Center (0->3),
    /// and once BOTH reach Stage 3/3, awaken OMEGA-PRISM: THE AI UNICORN FINAL BOSS!
    pub fn action_build_facility(&mut self) {
        if self.ai_boss.active {
            self.set_banner("⚡ OMEGA-PRISM (AI Unicorn) is LIVE! Blast [4] Horn Magic, Poop Uranium [6→5], Spire [Y], or Wave [V/9]!");
            return;
        }
        if self.nuclear_stage >= 3 && self.datacenter_stage >= 3 {
            self.spawn_ai_unicorn_boss();
            return;
        }

        let cost = 4u32;
        let prefer_nuclear = if self.nuclear_stage < 3 && self.stock_uranium >= cost {
            true
        } else if self.datacenter_stage < 3 && self.stock_silicon >= cost {
            false
        } else {
            let need_u = if self.nuclear_stage < 3 { cost.saturating_sub(self.stock_uranium) } else { 0 };
            let need_ai = if self.datacenter_stage < 3 { cost.saturating_sub(self.stock_silicon) } else { 0 };
            self.set_banner(format!(
                "Collect Magic Candies at the Peppermint, Rainbow & Purple Sparkle Castles! Need 4 ☢ Uranium (have {}, need +{}) or 4 AI Cores (have {}, need +{})!",
                self.stock_uranium, need_u, self.stock_silicon, need_ai
            ));
            return;
        };

        let anchor = {
            let u = &mut self.unicorns[self.active_idx];
            u.poop_timer = 0.85;
            u.stomp_timer = 0.55;
            let fx = u.pos.x + u.yaw.sin() * 6.5;
            let fz = u.pos.z + u.yaw.cos() * 6.5;
            let fy = self.world.query_ground_height(fx, fz, u.pos.y + 3.0).max(SEA_LEVEL + 0.4);
            Vec3::new(fx, fy, fz)
        };

        if prefer_nuclear {
            self.stock_uranium -= cost;
            let next_stage = self.nuclear_stage + 1;
            let site = self.nuclear_pos.unwrap_or(anchor);
            self.construct_nuclear_stage(next_stage, site);
        } else {
            self.stock_silicon -= cost;
            let next_stage = self.datacenter_stage + 1;
            let site = self.datacenter_pos.unwrap_or_else(|| {
                if let Some(np) = self.nuclear_pos {
                    if np.sub(anchor).len() < 11.0 {
                        let nx = np.x + 11.5;
                        let nz = np.z;
                        let ny = self.world.query_ground_height(nx, nz, np.y + 4.0).max(SEA_LEVEL + 0.4);
                        return Vec3::new(nx, ny, nz);
                    }
                }
                anchor
            });
            self.construct_datacenter_stage(next_stage, site);
        }
    }

    fn construct_nuclear_stage(&mut self, stage: u8, site: Vec3) {
        self.nuclear_stage = stage.min(3);
        self.nuclear_pos = Some(site);
        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(site.x, site.y, site.z);
        let mut placed = 0u32;

        match self.nuclear_stage {
            1 => {
                // Stage 1: Reinforced Uranium Containment Dome & Glowing Cherenkov Fuel Core!
                for dy in -4..=14i32 {
                    for dz in -10..=10i32 {
                        for dx in -10..=10i32 {
                            let r = ((dx * dx + dz * dz) as f32).sqrt();
                            let dome_r = if dy <= 6 { 9.2 } else { 9.2_f32 * (1.0 - ((dy - 6) as f32 / 9.0).powi(2)).max(0.0).sqrt() };
                            if r <= dome_r {
                                let m = if dy <= 0 {
                                    Mat::CoolantSteel as u8
                                } else if r < 3.6 && dy <= 9 {
                                    // Glowing Uranium-235 Fuel Rod Core!
                                    if (dx + dz) % 2 == 0 { Mat::UraniumGlow as u8 } else { Mat::CoolantSteel as u8 }
                                } else if r >= dome_r - 1.6 || dy >= 12 {
                                    if dy == 3 && ((dx + dz).rem_euclid(4) == 0) {
                                        Mat::GoldenRune as u8
                                    } else if dy == 6 && r >= dome_r - 1.6 {
                                        Mat::UraniumGlow as u8
                                    } else {
                                        Mat::CoolantSteel as u8
                                    }
                                } else {
                                    continue;
                                };
                                if self.world.set_live(cvx + dx, cvy + dy, cvz + dz, m) {
                                    placed += 1;
                                }
                            }
                        }
                    }
                }
                self.world.lights.push(crate::world::PointLightSeed {
                    pos: site.add(Vec3::new(0.0, 3.2, 0.0)),
                    color: [0.32, 1.0, 0.22],
                    radius: 22.0,
                    intensity: 2.5,
                });
            }
            2 => {
                // Stage 2: Iconic Curved 11m Hyperbolic Nuclear Cooling Tower!
                let ox = 16i32;
                let tower_h = 40i32;
                for dy in -4..=tower_h {
                    let t = (dy.max(0) as f32) / (tower_h as f32);
                    // Classic hyperbolic silhouette: wide base, pinched waist at t=0.68, flared rim!
                    let r_out = 7.6 - (t * PI * 0.92).sin() * 2.5 + if t > 0.75 { (t - 0.75) * 4.5 } else { 0.0 };
                    let ri = r_out.ceil() as i32;
                    for dz in -ri..=ri {
                        for dx in -ri..=ri {
                            let d = ((dx * dx + dz * dz) as f32).sqrt();
                            if d <= r_out && (dy <= 0 || d >= r_out - 1.5) {
                                let m = if dy == tower_h || dy == tower_h - 1 {
                                    Mat::UraniumGlow as u8
                                } else if dy % 10 == 0 {
                                    Mat::SeawallTrim as u8
                                } else {
                                    Mat::CoolantSteel as u8
                                };
                                if self.world.set_live(cvx + ox + dx, cvy + dy, cvz + dz, m) {
                                    placed += 1;
                                }
                            }
                        }
                    }
                }
            }
            _ => {
                // Stage 3: Twin-Core 1.21 GW Fusion-Fission Reactor Pylon + High-Voltage Power Bus!
                let ox = -15i32;
                for dy in -4..=32i32 {
                    let rad: f32 = if dy <= 4 { 6.2 } else { 4.2 };
                    let ri = rad.ceil() as i32;
                    for dz in -ri..=ri {
                        for dx in -ri..=ri {
                            let d = ((dx * dx + dz * dz) as f32).sqrt();
                            if d <= rad {
                                let m = if d < 2.2 || dy % 6 == 0 || dy >= 29 {
                                    Mat::UraniumGlow as u8
                                } else if (dx.abs() == 3 || dz.abs() == 3) && dy % 2 == 0 {
                                    Mat::GoldenRune as u8
                                } else {
                                    Mat::MetaMetal as u8
                                };
                                if self.world.set_live(cvx + ox + dx, cvy + dy, cvz + dz, m) {
                                    placed += 1;
                                }
                            }
                        }
                    }
                }
                // Glowing uranium energy bridge connecting the reactor to the dome!
                for bx in ox..=0 {
                    self.world.set_live(cvx + bx, cvy + 10, cvz, Mat::UraniumGlow as u8);
                    self.world.set_live(cvx + bx, cvy + 11, cvz, Mat::CrystalCyan as u8);
                }
                self.world.lights.push(crate::world::PointLightSeed {
                    pos: site.add(Vec3::new(-3.8, 8.2, 0.0)),
                    color: [0.35, 1.0, 0.25],
                    radius: 26.0,
                    intensity: 2.8,
                });
            }
        }

        self.total_blocks_built += (placed / 32).max(6);
        self.total_transforms += 1;
        self.audio_events.push(SFX_NUCLEAR_BUILD);
        for k in 0..55 {
            let col = if k % 3 == 0 { [0.80, 0.28, 1.0] } else { [0.32, 1.0, 0.20] };
            self.spawn_burst_particle(site.add(Vec3::new(0.0, 3.5, 0.0)), col, 2.5, 0.13, 6.4);
        }

        if self.nuclear_stage >= 3 && self.datacenter_stage >= 3 {
            self.spawn_ai_unicorn_boss();
        } else {
            let stage_name = match self.nuclear_stage {
                1 => "Uranium Containment Dome (Stage 1/3)",
                2 => "Hyperbolic Cooling Tower (Stage 2/3)",
                _ => "1.21 GW Twin-Core Nuclear Reactor ONLINE (3/3)!",
            };
            self.set_banner(format!(
                "☢ NUCLEAR PLANT UPGRADED: {} ({} voxels)! Nuclear {}/3 • AI Data Center {}/3",
                stage_name, placed, self.nuclear_stage, self.datacenter_stage
            ));
        }
    }

    fn construct_datacenter_stage(&mut self, stage: u8, site: Vec3) {
        self.datacenter_stage = stage.min(3);
        self.datacenter_pos = Some(site);
        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(site.x, site.y, site.z);
        let mut placed = 0u32;

        match self.datacenter_stage {
            1 => {
                // Stage 1: Hyperscale Obsidian GPU Server Rack Hall with blinking Purple-Cyan AI LEDs!
                for dy in -3..=16i32 {
                    for dz in -10..=10i32 {
                        for dx in -12..=12i32 {
                            let on_wall = dx.abs() >= 11 || dz.abs() >= 9 || dy <= 0 || dy >= 15;
                            let is_rack = !on_wall && dy >= 1 && dy <= 12 && (dx.abs() == 5 || dx.abs() == 6) && dz.abs() <= 6;
                            if !on_wall && !is_rack {
                                continue;
                            }
                            // Walkable glowing doorway on +Z
                            if dz >= 9 && dx.abs() <= 3 && dy >= 1 && dy <= 9 {
                                continue;
                            }
                            let m = if is_rack {
                                if dy % 2 == 0 && (dx + dz) % 2 == 0 { Mat::AiMatrixNeon as u8 } else { Mat::ServerRackBlack as u8 }
                            } else if dy == 15 && (dx.abs() + dz.abs()) % 4 == 0 {
                                Mat::AiMatrixNeon as u8
                            } else if (dx + dy + dz).rem_euclid(7) == 0 && dy > 2 {
                                Mat::CrystalCyan as u8
                            } else {
                                Mat::ServerRackBlack as u8
                            };
                            if self.world.set_live(cvx + dx, cvy + dy, cvz + dz, m) {
                                placed += 1;
                            }
                        }
                    }
                }
                self.world.lights.push(crate::world::PointLightSeed {
                    pos: site.add(Vec3::new(0.0, 4.5, 0.0)),
                    color: [0.80, 0.30, 1.0],
                    radius: 22.0,
                    intensity: 2.5,
                });
            }
            2 => {
                // Stage 2: Liquid-Cooled Tensor Compute Monolith soaring above the Server Hall!
                for dy in 16..=36i32 {
                    for dz in -7..=7i32 {
                        for dx in -8..=8i32 {
                            let on_edge = dx.abs() >= 7 || dz.abs() >= 6 || dy == 36;
                            if !on_edge {
                                continue;
                            }
                            let m = if dx.abs() == 8 && dz.abs() <= 2 {
                                Mat::SpringWater as u8 // Liquid-cooled cyan coolant waterfall wall!
                            } else if dy % 3 == 0 && (dx + dz).rem_euclid(3) == 0 {
                                Mat::AiMatrixNeon as u8
                            } else if dy == 36 {
                                Mat::MetaMetal as u8
                            } else {
                                Mat::ServerRackBlack as u8
                            };
                            if self.world.set_live(cvx + dx, cvy + dy, cvz + dz, m) {
                                placed += 1;
                            }
                        }
                    }
                }
            }
            _ => {
                // Stage 3: Neural Singularity Crown Spire — Training OMEGA-PRISM AI Unicorn!
                for dy in 37..=56i32 {
                    let frac = (dy - 37) as f32 / 19.0;
                    let rad = lerp(5.5, 1.1, frac);
                    let ri = rad.ceil() as i32;
                    for dz in -ri..=ri {
                        for dx in -ri..=ri {
                            let d = ((dx * dx + dz * dz) as f32).sqrt();
                            if d <= rad {
                                let m = if dy >= 52 || (dy % 4 == 0) {
                                    Mat::AiMatrixNeon as u8
                                } else if (dx + dz) % 3 == 0 {
                                    Mat::UraniumGlow as u8
                                } else {
                                    Mat::RainbowCastleGlass as u8
                                };
                                if self.world.set_live(cvx + dx, cvy + dy, cvz + dz, m) {
                                    placed += 1;
                                }
                            }
                        }
                    }
                }
                self.world.lights.push(crate::world::PointLightSeed {
                    pos: site.add(Vec3::new(0.0, 14.5, 0.0)),
                    color: [0.88, 0.34, 1.0],
                    radius: 28.0,
                    intensity: 3.0,
                });
            }
        }

        self.total_blocks_built += (placed / 32).max(6);
        self.total_transforms += 1;
        self.audio_events.push(SFX_NUCLEAR_BUILD);
        for k in 0..55 {
            let col = if k % 2 == 0 { [0.82, 0.30, 1.0] } else { [0.28, 0.94, 1.0] };
            self.spawn_burst_particle(site.add(Vec3::new(0.0, 6.0, 0.0)), col, 2.6, 0.13, 6.6);
        }

        if self.nuclear_stage >= 3 && self.datacenter_stage >= 3 {
            self.spawn_ai_unicorn_boss();
        } else {
            let stage_name = match self.datacenter_stage {
                1 => "GPU Server Rack Hall (Stage 1/3)",
                2 => "Liquid-Cooled Tensor Tower (Stage 2/3)",
                _ => "Neural Singularity Spire ONLINE (3/3) — Power Nuclear Plant to 3/3 to wake AI Unicorn!",
            };
            self.set_banner(format!(
                "🖥️ AI DATA CENTER UPGRADED: {} ({} voxels)! Nuclear {}/3 • AI Data Center {}/3",
                stage_name, placed, self.nuclear_stage, self.datacenter_stage
            ));
        }
    }

    pub fn spawn_ai_unicorn_boss(&mut self) {
        let p = self.unicorns[self.active_idx].pos;
        let anchor = self
            .datacenter_pos
            .or(self.nuclear_pos)
            .unwrap_or_else(|| p.add(Vec3::new(0.0, 0.0, -14.0)));
        let base_y = self.world.query_ground_height(anchor.x, anchor.z, 40.0).max(SEA_LEVEL + 2.0);
        self.ai_boss.active = true;
        self.ai_boss.anchor = Vec3::new(anchor.x, base_y, anchor.z);
        self.ai_boss.pos = Vec3::new(anchor.x, base_y + 9.0, anchor.z);
        self.ai_boss.hp = self.ai_boss.max_hp;
        self.ai_boss.phase = 1;
        self.ai_boss.orbit_angle = 0.0;
        self.ai_boss.attack_timer = 2.6;
        self.ai_boss.hit_flash = 0.0;
        self.ai_boss.orbs.clear();
        self.ai_boss.last_attack = "Phase 1: Neural Token Barrage".to_string();

        self.weather = WeatherState::RainbowSquall;
        self.lightning_flash = 1.0;
        self.audio_events.push(SFX_BOSS_ROAR);
        self.audio_events.push(SFX_THUNDER);
        for k in 0..95 {
            let col = if k % 3 == 0 {
                [0.84, 0.28, 1.0]
            } else if k % 3 == 1 {
                [0.32, 1.0, 0.22]
            } else {
                rainbow_spectral(k as f32 / 95.0)
            };
            self.spawn_burst_particle(self.ai_boss.pos, col, 2.8, 0.17, 9.5);
        }
        self.set_banner("👑 FINAL BOSS AWAKENED: OMEGA-PRISM, THE AI UNICORN! Attack with [4] Horn Magic, [6→5] Uranium Poop Bomb, [Y] Spire, or [V/9] Wave!");
    }

    pub fn damage_ai_boss(&mut self, amount: f32, attack_label: &str) {
        if !self.ai_boss.active {
            return;
        }
        self.ai_boss.hp = (self.ai_boss.hp - amount).max(0.0);
        self.ai_boss.hit_flash = 0.55;
        self.audio_events.push(SFX_BOSS_HIT);

        // Spectacular hit beam + Purple-Rainbow explosion on OMEGA-PRISM!
        let p_pos = self.unicorns[self.active_idx].pos.add(Vec3::new(0.0, 1.8, 0.0));
        let b_pos = self.ai_boss.pos.add(Vec3::new(0.0, 1.5, 0.0));
        for s in 0..18 {
            let t = s as f32 / 17.0;
            let pt = p_pos.add(b_pos.sub(p_pos).scale(t));
            let col = if s % 2 == 0 { [0.85, 0.30, 1.0] } else { rainbow_spectral(t) };
            let vx = self.rng.range(-1.0, 1.0);
            let vy = self.rng.range(0.5, 2.0);
            let vz = self.rng.range(-1.0, 1.0);
            self.push_particle(Particle {
                pos: pt,
                vel: Vec3::new(vx, vy, vz),
                color: col,
                emissive: 2.8,
                size: 0.16,
                life: 0.55,
                max_life: 0.55,
                gravity: 0.0,
            });
        }
        for k in 0..38 {
            let col = if k % 2 == 0 { [0.88, 0.32, 1.0] } else { [0.34, 1.0, 0.24] };
            self.spawn_burst_particle(b_pos, col, 2.8, 0.15, 7.5);
        }

        // Phase transitions!
        let old_phase = self.ai_boss.phase;
        let hp_frac = self.ai_boss.hp / self.ai_boss.max_hp;
        if hp_frac <= 0.33 && old_phase < 3 {
            self.ai_boss.phase = 3;
            self.ai_boss.last_attack = "Phase 3: AGI SINGULARITY OVERDRIVE!".to_string();
            self.weather = WeatherState::ElectricStorm;
            self.lightning_flash = 1.0;
            self.audio_events.push(SFX_BOSS_ROAR);
            self.trigger_rainbow_wave(false);
        } else if hp_frac <= 0.66 && old_phase < 2 {
            self.ai_boss.phase = 2;
            self.ai_boss.last_attack = "Phase 2: Overclocked Uranium Meltdown!".to_string();
            self.lightning_flash = 0.8;
            self.audio_events.push(SFX_BOSS_ROAR);
            // Drop 3 volatile Sour Uranium Isotope Pops right in the arena for Uranium Poop Bombs!
            for k in 0..3 {
                let a = (k as f32) * (TAU / 3.0) + self.time;
                let cx = p_pos.x + a.cos() * 7.5;
                let cz = p_pos.z + a.sin() * 7.5;
                let cy = self.world.query_ground_height(cx, cz, 36.0).max(SEA_LEVEL + 0.4) + 0.45;
                self.spawn_magic_candy(CandyKind::SourUraniumPop, Vec3::new(cx, cy, cz));
            }
        }

        if self.ai_boss.hp <= 0.0 {
            self.defeat_ai_unicorn_boss();
        } else {
            self.set_banner(format!(
                "⚡ {} HIT OMEGA-PRISM for -{:.0} DMG! (HP: {:.0}/{:.0} • Phase {}/3)",
                attack_label, amount, self.ai_boss.hp, self.ai_boss.max_hp, self.ai_boss.phase
            ));
        }
    }

    fn defeat_ai_unicorn_boss(&mut self) {
        let bpos = self.ai_boss.pos;
        self.ai_boss.active = false;
        self.ai_boss.defeated_count += 1;
        self.ai_boss.orbs.clear();
        self.ai_boss.last_attack = "DEFEATED — Friendly Harmony Singularity Achieved!".to_string();

        self.weather = WeatherState::Clear;
        self.audio_events.push(SFX_BOSS_VICTORY);
        self.audio_events.push(SFX_BREED_FOAL);

        for k in 0..140 {
            let col = if k % 3 == 0 {
                [0.86, 0.34, 1.0] // Royal Purple Sparkle Supernova!
            } else if k % 3 == 1 {
                rainbow_spectral(k as f32 / 140.0)
            } else {
                [1.0, 0.88, 0.32]
            };
            self.spawn_burst_particle(bpos, col, 2.9, 0.19, 12.5);
        }

        // Spawn a friendly playable Baby Cyber-AI Unicorn ("Omega-Mini") into your herd!
        if self.unicorns.len() < 24 {
            let mut g = founder_genomes()[0].1.clone();
            g.generation = 99;
            g.coat = [CoatAllele::TwilightAmethyst, CoatAllele::MoonSilver];
            g.pattern = [PatternAllele::GalaxyFreckle, PatternAllele::PrismaticBrindle];
            g.sheen = [SheenAllele::PrismaticRainbow, SheenAllele::LiquidGold];
            g.horn = [HornAllele::TwinHelix, HornAllele::CrystalPrism];
            g.mane = [ManeAllele::CosmicNebula, ManeAllele::RainbowCascade];
            g.wings = [WingAllele::PrismButterfly, WingAllele::FeatheredAlicorn];
            g.parent_a = Some("Nuclear Plant (1.21 GW)".to_string());
            g.parent_b = Some("AI Data Center Singularity".to_string());
            g.mutation_note = Some("Champion AI Unicorn Singularity Foal!".to_string());

            let pheno = g.resolve();
            let diet = DietProfile::new(DietKind::RainbowCereal);
            let p_pos = self.unicorns[self.active_idx].pos;
            let fx = p_pos.x + 2.8;
            let fz = p_pos.z + 2.0;
            let fy = self.world.query_ground_height(fx, fz, 36.0).max(SEA_LEVEL + 0.5);
            let meshes = build_unicorn_meshes(&pheno, 0.2, 0.8);
            let id = self.next_unicorn_id;
            self.next_unicorn_id += 1;
            self.unicorns.push(Unicorn {
                id,
                name: format!("Omega-Mini #{}", self.ai_boss.defeated_count),
                genome: g,
                pheno,
                diet,
                pos: Vec3::new(fx, fy, fz),
                vel: Vec3::new(0.0, 3.0, 0.0),
                yaw: 0.0,
                pitch: 0.0,
                grounded: false,
                gait_phase: 0.0,
                speed_smooth: 0.0,
                graze_timer: 0.0,
                dig_timer: 0.0,
                stomp_timer: 0.0,
                poop_timer: 0.0,
                magic_timer: 2.0,
                call_timer: 1.5,
                wing_flap_phase: 0.0,
                splash_cooldown: 0.0,
                age: 99.0,
                energy: 100.0,
                stamina: 100.0,
                magic: 100.0,
                bond: 100.0,
                breed_cooldown: 0.0,
                ai_target: p_pos,
                ai_timer: 5.0,
                ai_state: "Friendly AI Unicorn Champion!",
                mesh_version: 1,
                meshes,
            });
        }

        // Shower the victory site with Golden Apples & Magic Candies!
        let p_pos = self.unicorns[self.active_idx].pos;
        for k in 0..4 {
            let a = (k as f32) * (TAU / 4.0);
            let rx = p_pos.x + a.cos() * 4.2;
            let rz = p_pos.z + a.sin() * 4.2;
            let ry = self.world.query_ground_height(rx, rz, 36.0).max(SEA_LEVEL + 0.4);
            self.spawn_dropped_food(DietKind::YggdrasilApple, Vec3::new(rx, ry + 0.1, rz));
        }
        self.set_banner(format!(
            "👑 VICTORY! OMEGA-PRISM (AI UNICORN) DEFEATED (#{}!) — Friendly Cyber-AI Unicorn 'Omega-Mini' joined your herd! Press [Tab] to play as it or [I] for rematch!",
            self.ai_boss.defeated_count
        ));
    }

    fn tick_ai_boss(&mut self, dt: f32) {
        if !self.ai_boss.active {
            return;
        }
        let p_pos = self.unicorns[self.active_idx].pos;
        let phase_spd = match self.ai_boss.phase {
            1 => 0.55,
            2 => 0.85,
            _ => 1.18,
        };
        self.ai_boss.orbit_angle += dt * phase_spd;
        self.ai_boss.wing_phase += dt * (4.2 + self.ai_boss.phase as f32 * 1.4);
        self.ai_boss.hit_flash = (self.ai_boss.hit_flash - dt).max(0.0);

        // Smoothly drift arena anchor toward player if they roam far so the Boss stays dramatically in view!
        self.ai_boss.anchor.x = lerp(self.ai_boss.anchor.x, p_pos.x, clamp(dt * 0.25, 0.0, 1.0));
        self.ai_boss.anchor.z = lerp(self.ai_boss.anchor.z, p_pos.z, clamp(dt * 0.25, 0.0, 1.0));

        let orbit_r = if self.ai_boss.phase == 3 { 12.0 } else { 15.0 };
        let tx = self.ai_boss.anchor.x + self.ai_boss.orbit_angle.cos() * orbit_r;
        let tz = self.ai_boss.anchor.z + self.ai_boss.orbit_angle.sin() * orbit_r;
        let ground = self.world.query_ground_height(tx, tz, 42.0).max(SEA_LEVEL + 1.0);
        let ty = ground + 5.2 + (self.time * 2.1).sin() * 2.2;

        self.ai_boss.pos.x = lerp(self.ai_boss.pos.x, tx, clamp(dt * 2.6, 0.0, 1.0));
        self.ai_boss.pos.y = lerp(self.ai_boss.pos.y, ty, clamp(dt * 2.6, 0.0, 1.0));
        self.ai_boss.pos.z = lerp(self.ai_boss.pos.z, tz, clamp(dt * 2.6, 0.0, 1.0));
        self.ai_boss.yaw = (p_pos.x - self.ai_boss.pos.x).atan2(p_pos.z - self.ai_boss.pos.z);
        self.ai_boss.pitch = clamp((self.ai_boss.pos.y - p_pos.y) * 0.03, -0.35, 0.35);

        // Boss radiating purple-sparkle & uranium aura!
        if self.rng.chance(0.70) {
            let a = self.rng.range(0.0, TAU);
            let col = if self.rng.chance(0.55) { [0.84, 0.28, 1.0] } else { [0.32, 1.0, 0.22] };
            let p = Particle {
                pos: self.ai_boss.pos.add(Vec3::new(a.cos() * 2.4, self.rng.range(-0.4, 3.0), a.sin() * 2.4)),
                vel: Vec3::new(a.cos() * 1.6, self.rng.range(0.8, 2.6), a.sin() * 1.6),
                color: col,
                emissive: 2.7,
                size: 0.16,
                life: 0.9,
                max_life: 0.9,
                gravity: -0.5,
            };
            self.push_particle(p);
        }

        // Boss Plasma Orb Barrage Attacks!
        self.ai_boss.attack_timer -= dt;
        if self.ai_boss.attack_timer <= 0.0 {
            self.ai_boss.attack_timer = match self.ai_boss.phase {
                1 => 2.8,
                2 => 2.0,
                _ => 1.4,
            };
            let count = self.ai_boss.phase as usize;
            let origin = self.ai_boss.pos.add(Vec3::new(0.0, 2.4, 0.0));
            let base_dir = p_pos.add(Vec3::new(0.0, 1.2, 0.0)).sub(origin).norm();
            for k in 0..count {
                let spread = (k as f32 - (count as f32 - 1.0) * 0.5) * 0.22;
                let dir = Vec3::new(
                    base_dir.x * spread.cos() - base_dir.z * spread.sin(),
                    base_dir.y,
                    base_dir.x * spread.sin() + base_dir.z * spread.cos(),
                ).norm();
                if self.ai_boss.orbs.len() < 24 {
                    self.ai_boss.orbs.push(BossOrb {
                        pos: origin,
                        vel: dir.scale(13.5 + self.ai_boss.phase as f32 * 2.2),
                        life: 4.5,
                        is_uranium: k % 2 == 1,
                    });
                }
            }
            self.audio_events.push(SFX_HORN_MAGIC);
        }

        // Tick Boss Orbs & check dodge / impact!
        let mut oi = 0;
        let mut hit_player = false;
        while oi < self.ai_boss.orbs.len() {
            let orb = &mut self.ai_boss.orbs[oi];
            orb.life -= dt;
            orb.pos = orb.pos.add(orb.vel.scale(dt));
            let opos = orb.pos;
            let is_u = orb.is_uranium;
            let hit = opos.sub(p_pos.add(Vec3::new(0.0, 1.2, 0.0))).len() < 2.2;
            let dead = orb.life <= 0.0 || hit;
            if hit {
                hit_player = true;
            }
            if dead {
                self.ai_boss.orbs.swap_remove(oi);
                for _ in 0..10 {
                    let col = if is_u { [0.34, 1.0, 0.24] } else { [0.88, 0.30, 1.0] };
                    self.spawn_burst_particle(opos, col, 2.5, 0.14, 4.5);
                }
            } else {
                // Bright glowing plasma orb particle trail!
                let p = Particle {
                    pos: opos,
                    vel: Vec3::default(),
                    color: if is_u { [0.34, 1.0, 0.24] } else { [0.92, 0.32, 1.0] },
                    emissive: 2.9,
                    size: 0.36,
                    life: 0.12,
                    max_life: 0.12,
                    gravity: 0.0,
                };
                self.push_particle(p);
                oi += 1;
            }
        }

        if hit_player {
            let u = &mut self.unicorns[self.active_idx];
            u.energy = (u.energy - 8.0).max(15.0);
            u.vel.y = u.vel.y.max(4.5);
            self.audio_events.push(SFX_WATER_SPLASH);
        }
    }

    /// [8 / J] Mount, Summon, or Dismount a Magic Sea Turtle ANYWHERE in the infinite Rainbow Ocean!
    fn action_toggle_surf_turtle(&mut self) {
        if let Some(ti) = self.riding_turtle {
            self.riding_turtle = None;
            let tpos = self.turtles[ti].pos;
            self.turtles[ti].parked_anchor = Some((tpos.x, tpos.z));
            let u = &mut self.unicorns[self.active_idx];
            u.pos = tpos.add(Vec3::new(0.0, 1.35, 0.0));
            u.vel = Vec3::new(u.yaw.sin() * 5.2, 7.2, u.yaw.cos() * 5.2);
            u.grounded = false;
            self.audio_events.push(SFX_JUMP);
            self.set_banner("Leapt off the Magic Sea Turtle onto shore!");
            return;
        }

        let (u_pos, u_yaw) = {
            let u = &self.unicorns[self.active_idx];
            (u.pos, u.yaw)
        };
        let mut best_ti = 0usize;
        let mut best_d = 9999.0f32;
        for (i, t) in self.turtles.iter().enumerate() {
            let d = t.pos.sub(u_pos).len();
            if d < best_d {
                best_d = d;
                best_ti = i;
            }
        }

        if best_d > 16.0 {
            // Find nearest open ocean water around the player anywhere in the infinite world!
            let mut found = None;
            let base_ang = if u_pos.x.hypot(u_pos.z) < 60.0 {
                // Near Yggdrasil: prefer heading out toward the Continent or closest sea!
                self.world.continent.dir_angle
            } else {
                u_yaw
            };
            'search: for dist_step in [10.0f32, 16.0, 22.0, 28.0, 36.0] {
                for dir_i in 0..8 {
                    let ang = base_ang + (dir_i as f32) * (TAU / 8.0);
                    let tx = u_pos.x + ang.sin() * dist_step;
                    let tz = u_pos.z + ang.cos() * dist_step;
                    let gh = self.world.query_ground_height(tx, tz, SEA_LEVEL + 4.0);
                    if gh < SEA_LEVEL - 0.15 {
                        found = Some((tx, tz, ang));
                        break 'search;
                    }
                }
            }

            let (tx, tz, launch_yaw) = found.unwrap_or_else(|| {
                let d = if u_pos.x.hypot(u_pos.z) > 2.0 {
                    Vec3::new(u_pos.x, 0.0, u_pos.z).norm()
                } else {
                    Vec3::new(0.0, 0.0, 1.0)
                };
                let r = (u_pos.x.hypot(u_pos.z) + 12.0).max(52.5);
                (d.x * r, d.z * r, d.x.atan2(d.z))
            });

            let op = self.ocean_params();
            let ty = sample_ocean_height(tx, tz, &op);
            best_ti = 0;
            self.turtles[0].pos = Vec3::new(tx, ty, tz);
            self.turtles[0].vel = Vec3::default();
            self.turtles[0].yaw = launch_yaw;
            self.turtles[0].parked_anchor = Some((tx, tz));
        }

        self.riding_turtle = Some(best_ti);
        let tpos = self.turtles[best_ti].pos;
        let tyaw = self.turtles[best_ti].yaw;
        self.cam_yaw = (tyaw + PI).rem_euclid(TAU);
        self.cam_pitch = 0.20;
        self.add_ripple(tpos.x, tpos.z, 2.2);
        self.audio_events.push(SFX_TURTLE_MOUNT);
        for k in 0..36 {
            self.spawn_burst_particle(tpos.add(Vec3::new(0.0, 0.8, 0.0)), rainbow_spectral(k as f32 / 36.0), 2.3, 0.11, 5.2);
        }
        self.set_banner(format!(
            "Surfing Magic Sea Turtle! Infinite Ocean — {} • Shift Turbo • Space Wave-Launch • 8/J Dismount!",
            self.compass_hint
        ));
    }

    /// [9] Trigger a Colossal 7-Meter Rainbow Mega-Tsunami sweeping through the player's current infinite-world region!
    pub fn trigger_tsunami(&mut self, by_player: bool) {
        let p = self.unicorns[self.active_idx].pos;
        let (dx, dz) = if by_player {
            // Aim straight toward the player from their camera-forward horizon!
            let fwd_x = -self.cam_yaw.sin();
            let fwd_z = -self.cam_yaw.cos();
            (-fwd_x, -fwd_z)
        } else {
            let ang = self.rng.range(0.0, TAU);
            (ang.cos(), ang.sin())
        };
        let player_proj = p.x * dx + p.z * dz;
        self.tsunami_dir_x = dx;
        self.tsunami_dir_z = dz;
        self.tsunami_pos = player_proj - 36.0;
        self.tsunami_end_pos = player_proj + 110.0;
        self.tsunami_strength = 1.0;
        self.tsunami_active = true;
        self.tsunami_washed = false;
        self.tsunami_cooldown = 110.0;
        self.total_tsunamis_seen += 1;
        if self.weather == WeatherState::Clear {
            self.weather = WeatherState::RainbowSquall;
        }
        self.audio_events.push(SFX_TSUNAMI_SIREN);
        self.audio_events.push(SFX_RAINBOW_WAVE);
        if by_player {
            if self.ai_boss.active {
                self.damage_ai_boss(155.0, "🌊 MEGA-TSUNAMI COOLANT SHORT-CIRCUIT");
            } else {
                self.set_banner("⚠ MEGA-TSUNAMI APPROACHING! Press 8/J to surf the 7m Rainbow Wall or 7 to Stamp Seawall!");
            }
        } else {
            self.set_banner("⚠ OCCASIONAL TSUNAMI ALERT! A colossal 7-meter Rainbow Tsunami is rolling across the sea!");
        }
    }

    /// [X] Hoof Digging! Carves real micro-voxels, unearths treasures, AND breaches lakes/dams so water drains!
    fn action_hoof_dig(&mut self) {
        if self.riding_turtle.is_some() {
            self.set_banner("Dismount the Magic Turtle [8/J] onto land to Hoof Dig!");
            return;
        }
        let (dig_center, biome) = {
            let u = &mut self.unicorns[self.active_idx];
            u.dig_timer = 0.72;
            u.stamina = (u.stamina - 6.0).max(0.0);
            let cx = u.pos.x + u.yaw.sin() * 1.45;
            let cz = u.pos.z + u.yaw.cos() * 1.45;
            let cy = self.world.query_ground_height(cx, cz, u.pos.y + 1.2) - 0.32;
            let b = self.world.biome_at(cx, cy, cz);
            (Vec3::new(cx, cy, cz), b)
        };

        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(dig_center.x, dig_center.y, dig_center.z);
        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32;
        let rx = 1.15f32;
        let ry = 0.98f32;
        let rz = 1.15f32;
        let r_vox = (rx / VOXEL_SIZE).ceil() as i32 + 1;

        let mut dug = 0u32;
        let mut hit_water = false;
        let mut hit_geode = false;
        let mut sample_color = [0.28, 0.45, 0.24];

        for dy in -r_vox..=r_vox {
            for dz in -r_vox..=r_vox {
                for dx in -r_vox..=r_vox {
                    let vx = cvx + dx;
                    let vy = cvy + dy;
                    let vz = cvz + dz;
                    if vy <= 2 || !VoxelWorld::in_bounds(vx, vy, vz) {
                        continue;
                    }
                    let p = VoxelWorld::voxel_to_world(vx, vy, vz);
                    let d = ((p.x - dig_center.x) / rx).powi(2)
                        + ((p.y - dig_center.y) / ry).powi(2)
                        + ((p.z - dig_center.z) / rz).powi(2);
                    let rough_edge = 1.0 + (hash3(vx, vy, vz) - 0.5) * 0.28;
                    if d <= rough_edge {
                        let old = self.world.get(vx, vy, vz);
                        if is_water_voxel(old) {
                            hit_water = true;
                            continue;
                        }
                        if is_diggable(old) {
                            if old == Mat::CrystalGeode as u8 || old == Mat::CrystalAmethyst as u8 || old == Mat::CrystalCyan as u8 {
                                hit_geode = true;
                            }
                            if dug % 5 == 0 {
                                sample_color = material_def(old).color;
                            }
                            let fill_mat = if vy <= sea_vy && dig_center.x.hypot(dig_center.z) > 24.0 {
                                hit_water = true;
                                Mat::SpringWater as u8
                            } else {
                                Mat::Air as u8
                            };
                            if self.world.set_live(vx, vy, vz, fill_mat) {
                                dug += 1;
                                // Enhanced Dam/Lake Breach Physics: wake up any adjacent water within 2 voxels to rush through!
                                for oz in -2..=2i32 {
                                    for oy in -1..=2i32 {
                                        for ox in -2..=2i32 {
                                            if is_water_voxel(self.world.get(vx + ox, vy + oy, vz + oz)) {
                                                hit_water = true;
                                                self.water_frontier.push_back((vx + ox, vy + oy, vz + oz, 38));
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if dug == 0 {
            self.set_banner("Hooves pawed the air — step onto soil, sand, or stone and press [X] to dig!");
            return;
        }

        self.total_dug_voxels += dug;
        self.total_transforms += 1;
        self.audio_events.push(if hit_water { SFX_WATER_SPLASH } else { SFX_HOOF_DIG });

        for k in 0..32 {
            let col = if hit_geode && k % 3 == 0 {
                rainbow_spectral(k as f32 / 32.0)
            } else if hit_water && k % 2 == 0 {
                [0.32, 0.90, 1.0]
            } else {
                sample_color
            };
            self.spawn_burst_particle(dig_center.add(Vec3::new(0.0, 0.45, 0.0)), col, if hit_geode || hit_water { 1.6 } else { 0.15 }, 0.095, 4.2);
        }

        if hit_water {
            self.add_ripple(dig_center.x, dig_center.z, 1.6);
        }

        let mut discovery = String::new();
        let floor_y = self.world.query_ground_height(dig_center.x, dig_center.z, dig_center.y + 1.5);
        let find_pos = Vec3::new(dig_center.x, floor_y + 0.10, dig_center.z);
        if hit_geode {
            self.unicorns[self.active_idx].magic = clamp(self.unicorns[self.active_idx].magic + 30.0, 0.0, 100.0);
            self.stock_metal += 4;
            self.spawn_dropped_food(DietKind::YggdrasilApple, find_pos);
            discovery = " Unearthed a Crystal Geode (+4 Meta-Metal & Golden Apple)!".to_string();
        } else if biome == BiomeZone::CocoaPuffMeadow || self.rng.chance(0.45) {
            let kind = match biome {
                BiomeZone::RainbowBeach | BiomeZone::RainbowCerealGlade | BiomeZone::RainbowOcean => DietKind::RainbowCereal,
                BiomeZone::CocoaPuffMeadow => DietKind::CocoaPuffs,
                _ => if self.rng.chance(0.5) { DietKind::CocoaPuffs } else { DietKind::RainbowCereal },
            };
            self.spawn_dropped_food(kind, find_pos);
            discovery = format!(" Unearthed buried {}!", kind.label());
        } else if hit_water {
            discovery = " Water breached & rushed into your dug channel!".to_string();
        }

        self.set_banner(format!("Hoof Dug {} micro-voxels!{}", dug, discovery));
    }

    fn action_water_spring(&mut self) {
        let origin = {
            let u = &mut self.unicorns[self.active_idx];
            u.magic_timer = 1.1;
            u.magic = (u.magic - 10.0).max(0.0);
            let fx = u.pos.x + u.yaw.sin() * 2.0;
            let fz = u.pos.z + u.yaw.cos() * 2.0;
            let fy = self.world.query_ground_height(fx, fz, u.pos.y + 1.5);
            Vec3::new(fx, fy, fz)
        };

        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(origin.x, origin.y, origin.z);
        for dz in -3..=3i32 {
            for dx in -3..=3i32 {
                let d2 = dx * dx + dz * dz;
                if d2 <= 9 {
                    let wx = cvx + dx;
                    let wz = cvz + dz;
                    self.world.set_live(wx, cvy - 1, wz, Mat::SpringWater as u8);
                    self.world.set_live(wx, cvy, wz, if d2 <= 4 { Mat::WaterfallFoam as u8 } else { Mat::SpringWater as u8 });
                    self.water_frontier.push_back((wx, cvy, wz, 34));
                }
            }
        }

        self.total_transforms += 1;
        self.add_ripple(origin.x, origin.z, 2.0);
        self.audio_events.push(SFX_WATER_SPLASH);
        for k in 0..40 {
            let col = blend_rgb([0.22, 0.88, 1.0], rainbow_spectral(k as f32 / 40.0), 0.45);
            self.spawn_burst_particle(origin.add(Vec3::new(0.0, 0.5, 0.0)), col, 2.0, 0.10, 5.2);
        }
        self.set_banner("Conjured a Pressurized Rainbow Spring! Build Concrete dams [5/7] or dig trenches [X] to steer it!");
    }

    fn action_raise_spire(&mut self) {
        let (origin, horn_col) = {
            let u = &mut self.unicorns[self.active_idx];
            u.stomp_timer = 0.72;
            u.magic_timer = 0.85;
            let fx = u.pos.x + u.yaw.sin() * 2.5;
            let fz = u.pos.z + u.yaw.cos() * 2.5;
            let fy = self.world.query_ground_height(fx, fz, u.pos.y + 1.8).max(SEA_LEVEL - 0.6);
            (Vec3::new(fx, fy, fz), u.pheno.horn_color)
        };

        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(origin.x, origin.y, origin.z);
        let h_vox = 12i32;
        let mut placed = 0u32;
        for dy in -2..=h_vox {
            let frac = (dy.max(0) as f32) / h_vox as f32;
            let rad = lerp(4.2, 1.2, frac);
            let rv = rad.ceil() as i32;
            for dz in -rv..=rv {
                for dx in -rv..=rv {
                    let d = ((dx * dx + dz * dz) as f32).sqrt();
                    if d <= rad {
                        let mat = if dy >= h_vox - 3 {
                            if (dx + dz) % 2 == 0 { Mat::CrystalCyan as u8 } else { Mat::CrystalAmethyst as u8 }
                        } else if dy >= h_vox - 5 && d > rad - 1.2 {
                            Mat::GoldenRune as u8
                        } else if dy <= 3 {
                            Mat::MossStone as u8
                        } else {
                            Mat::YggBark as u8
                        };
                        if self.world.set_live(cvx + dx, cvy + dy, cvz + dz, mat) {
                            placed += 1;
                        }
                    }
                }
            }
        }

        self.total_transforms += 1;
        self.audio_events.push(SFX_SPIRE_RAISE);
        for k in 0..34 {
            let col = blend_rgb(horn_col, rainbow_spectral(k as f32 / 34.0), 0.5);
            self.spawn_burst_particle(origin.add(Vec3::new(0.0, 1.2, 0.0)), col, 2.2, 0.11, 5.0);
        }
        self.set_banner(format!("Hoof Stomp raised a Crystal-Root Spire ({} micro-voxels)!", placed));
        if self.ai_boss.active && self.ai_boss.pos.sub(origin).len() < 24.0 {
            self.damage_ai_boss(125.0, "💎 CRYSTAL SPIRE LAUNCH");
        }
    }

    fn action_flora_bloom(&mut self) {
        let (origin, mode) = {
            let u = &mut self.unicorns[self.active_idx];
            u.magic_timer = 1.0;
            let fx = u.pos.x + u.yaw.sin() * 2.5;
            let fz = u.pos.z + u.yaw.cos() * 2.5;
            let fy = self.world.query_ground_height(fx, fz, u.pos.y + 1.5);
            let m = if u.diet.cocoa_zoomies_timer > 0.0 || u.diet.dominant_diet() == DietKind::CocoaPuffs {
                0
            } else if u.diet.rainbow_rush_timer > 0.0 || u.diet.dominant_diet() == DietKind::RainbowCereal {
                1
            } else {
                2
            };
            (Vec3::new(fx, fy, fz), m)
        };

        let (cvx, cvy, cvz) = VoxelWorld::world_to_voxel(origin.x, origin.y, origin.z);
        match mode {
            0 => {
                for dy in 0..7 { self.world.set_live(cvx, cvy + dy, cvz, Mat::CocoaBark as u8); }
                for dy in 5..=10 {
                    for dz in -4..=4i32 {
                        for dx in -4..=4i32 {
                            let d = ((dx * dx + (dy - 7) * (dy - 7) * 2 + dz * dz) as f32).sqrt();
                            if d <= 4.0 {
                                let m = if d > 3.1 && (dx + dy + dz) % 3 == 0 { Mat::CocoaPuff as u8 } else { Mat::CocoaLeaf as u8 };
                                self.world.set_live(cvx + dx, cvy + dy, cvz + dz, m);
                            }
                        }
                    }
                }
                self.spawn_dropped_food(DietKind::CocoaPuffs, origin.add(Vec3::new(0.8, 0.1, 0.6)));
                self.set_banner("Diet Bloom: Sprouted a live micro-voxel Cocoa Puff Shrub!");
            }
            1 => {
                for dy in 0..4 {
                    for dz in -5..=5i32 {
                        for dx in -5..=5i32 {
                            let d = ((dx * dx + dz * dz) as f32).sqrt();
                            let rim = 3.2 + dy as f32 * 0.55;
                            if dy == 0 && d <= rim {
                                self.world.set_live(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                            } else if d <= rim && d >= rim - 1.25 {
                                self.world.set_live(cvx + dx, cvy + dy, cvz + dz, Mat::CerealBowlCrystal as u8);
                            } else if dy == 1 && d < rim - 1.3 {
                                self.world.set_live(cvx + dx, cvy + dy, cvz + dz, Mat::CerealRingGlaze as u8);
                            }
                        }
                    }
                }
                self.spawn_dropped_food(DietKind::RainbowCereal, origin.add(Vec3::new(0.0, 0.6, 0.0)));
                self.set_banner("Diet Bloom: Conjured a sparkling Rainbow Cereal Crystal Basin!");
            }
            _ => {
                for dy in 0..7 { self.world.set_live(cvx, cvy + dy, cvz, Mat::ShroomStem as u8); }
                for dy in 6..=9 {
                    let r = 4.6 - (dy - 6) as f32 * 0.9;
                    let rv = r.ceil() as i32;
                    for dz in -rv..=rv {
                        for dx in -rv..=rv {
                            if ((dx * dx + dz * dz) as f32).sqrt() <= r {
                                self.world.set_live(cvx + dx, cvy + dy, cvz + dz, Mat::ShroomCap as u8);
                            }
                        }
                    }
                }
                self.spawn_dropped_food(DietKind::StarlightMoss, origin.add(Vec3::new(0.9, 0.1, 0.4)));
                self.set_banner("Diet Bloom: Grew a glowing Bioluminescent Magic Mushroom!");
            }
        }

        self.total_transforms += 1;
        self.audio_events.push(SFX_HORN_MAGIC);
        for k in 0..28 {
            self.spawn_burst_particle(origin.add(Vec3::new(0.0, 1.0, 0.0)), rainbow_spectral(k as f32 / 28.0), 2.0, 0.09, 4.2);
        }
    }

    fn spawn_dropped_food(&mut self, kind: DietKind, pos: Vec3) {
        let id = self.next_food_id;
        self.next_food_id += 1;
        self.foods.push(FoodItem {
            id,
            kind,
            pos,
            yaw: self.rng.range(0.0, TAU),
            bob_phase: self.rng.range(0.0, TAU),
            color_variant: (id % 6) as u8,
            eaten_timer: 0.0,
            player_dropped: true,
        });
        if self.foods.len() > 260 {
            if let Some(rm) = self.foods.iter().position(|f| f.player_dropped && f.eaten_timer > 10.0) {
                self.foods.remove(rm);
            }
        }
    }

    /// Enhanced Cellular Voxel Water Physics: gravity cascades, pressure-equalizing basin fill behind
    /// Concrete/Metal dams, and mist spray when pouring off cliffs!
    fn tick_water_flow(&mut self) {
        let sea_vy = (SEA_LEVEL / VOXEL_SIZE).round() as i32;
        let mut steps = 0;
        while steps < 56 {
            let Some((vx, vy, vz, budget)) = self.water_frontier.pop_front() else {
                break;
            };
            steps += 1;
            if budget == 0 || vy <= sea_vy - 1 || !VoxelWorld::in_bounds(vx, vy, vz) {
                continue;
            }
            let below = self.world.get(vx, vy - 1, vz);
            if below == Mat::Air as u8 {
                if self.world.set_live(vx, vy - 1, vz, Mat::WaterfallFoam as u8) {
                    self.water_frontier.push_back((vx, vy - 1, vz, budget.saturating_sub(1)));
                    if steps % 5 == 0 {
                        let wp = VoxelWorld::voxel_to_world(vx, vy - 1, vz);
                        self.spawn_burst_particle(wp, [0.42, 0.94, 1.0], 1.7, 0.095, 2.4);
                    }
                }
                continue;
            }
            // Splash mist when a falling column hits solid ground or water!
            if is_water_voxel(below) && steps % 9 == 0 {
                let wp = VoxelWorld::voxel_to_world(vx, vy, vz);
                self.spawn_burst_particle(wp, rainbow_spectral(self.time * 0.4), 1.8, 0.11, 3.0);
            }

            let dirs = [(1, 0), (-1, 0), (0, 1), (0, -1)];
            for (ox, oz) in dirs {
                let nx = vx + ox;
                let nz = vz + oz;
                if !VoxelWorld::in_bounds(nx, vy, nz) {
                    continue;
                }
                if self.world.get(nx, vy, nz) == Mat::Air as u8 {
                    let nb_below = self.world.get(nx, vy - 1, nz);
                    let mat = if nb_below == Mat::Air as u8 {
                        Mat::WaterfallFoam as u8
                    } else {
                        Mat::SpringWater as u8
                    };
                    let cost = if nb_below == Mat::Air as u8 { 1 } else { 2 };
                    if budget >= cost && self.world.set_live(nx, vy, nz, mat) {
                        self.water_frontier.push_back((nx, vy, nz, budget - cost));
                    }
                }
            }
        }
    }

    fn action_eat_nearby(&mut self) {
        let p_pos = self.unicorns[self.active_idx].pos;
        // Check nearby Magic Candies first so [F] collects them eagerly too!
        let mut best_ci = None;
        let mut best_cd = 5.4f32;
        for (i, c) in self.candies.iter().enumerate() {
            if c.respawn_timer > 0.0 { continue; }
            let d = c.pos.sub(p_pos).len();
            if d < best_cd {
                best_cd = d;
                best_ci = Some(i);
            }
        }
        if let Some(ci) = best_ci {
            self.collect_candy_at(ci);
            return;
        }
        let mut best_i = None;
        let mut best_d = 4.8f32;
        for (i, f) in self.foods.iter().enumerate() {
            if f.eaten_timer > 0.0 { continue; }
            let d = f.pos.sub(p_pos).len();
            if d < best_d {
                best_d = d;
                best_i = Some(i);
            }
        }
        if let Some(fi) = best_i {
            let kind = self.foods[fi].kind;
            let fpos = self.foods[fi].pos;
            self.foods[fi].eaten_timer = if self.foods[fi].player_dropped { 9999.0 } else { 26.0 };
            self.consume_food_for_unicorn(self.active_idx, kind, fpos, true);
        } else {
            let biome = self.world.biome_at(p_pos.x, p_pos.y, p_pos.z);
            let fallback_kind = match biome {
                BiomeZone::CocoaPuffMeadow => DietKind::CocoaPuffs,
                BiomeZone::RainbowCerealGlade => DietKind::RainbowCereal,
                BiomeZone::RainbowBeach | BiomeZone::RainbowOcean => DietKind::PrismKelp,
                BiomeZone::YggdrasilSanctuary => DietKind::YggdrasilApple,
                _ => DietKind::StarlightMoss,
            };
            self.consume_food_for_unicorn(self.active_idx, fallback_kind, p_pos, true);
        }
    }

    fn consume_food_for_unicorn(&mut self, uidx: usize, kind: DietKind, fpos: Vec3, is_player: bool) {
        let (fav, sec) = {
            let u = &self.unicorns[uidx];
            (u.pheno.favorite_diet, u.pheno.secondary_diet)
        };
        let (e_gain, s_gain, m_gain, b_gain, msg) = self.unicorns[uidx].diet.consume(kind, fav, sec);
        {
            let u = &mut self.unicorns[uidx];
            u.energy = clamp(u.energy + e_gain, 0.0, 100.0);
            u.stamina = clamp(u.stamina + s_gain, 0.0, 100.0);
            u.magic = clamp(u.magic + m_gain, 0.0, 100.0);
            u.bond = clamp(u.bond + b_gain, 0.0, 100.0);
            u.graze_timer = 1.15;
            let total: u32 = u.diet.total_eaten.iter().sum();
            if total % 2 == 1 {
                u.rebuild_mesh();
            }
        }

        // Eating Cocoa Puffs & Rainbow Cereal stocks Minecraft Poop-Build Materials!
        let mut stock_note = "";
        if is_player {
            self.fairy.ate_any = true;
            match kind {
                DietKind::CocoaPuffs => {
                    self.stock_concrete += 5;
                    self.stock_metal += 3;
                    stock_note = " (+5 Concrete, +3 Meta-Metal!)";
                }
                DietKind::RainbowCereal => {
                    self.stock_rainbow += 5;
                    self.stock_metal += 2;
                    stock_note = " (+5 Rainbow-Puff Brick, +2 Metal!)";
                }
                DietKind::YggdrasilApple => {
                    self.stock_concrete += 3;
                    self.stock_metal += 4;
                    self.stock_rainbow += 3;
                    stock_note = " (+All Build Materials!)";
                }
                _ => {
                    self.stock_concrete += 1;
                }
            }
        }

        match kind {
            DietKind::CocoaPuffs => {
                if is_player { self.audio_events.push(SFX_EAT_COCOA); }
                for _ in 0..24 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.4, 0.0)), [0.36, 0.19, 0.09], 0.35, 0.10, 3.6);
                }
            }
            DietKind::RainbowCereal => {
                if is_player { self.audio_events.push(SFX_EAT_CEREAL); }
                for k in 0..28 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.45, 0.0)), rainbow_spectral(k as f32 / 28.0), 1.9, 0.09, 4.4);
                }
            }
            DietKind::YggdrasilApple => {
                if is_player { self.audio_events.push(SFX_EAT_CEREAL); }
                for _ in 0..26 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.5, 0.0)), [1.0, 0.85, 0.32], 2.2, 0.09, 4.2);
                }
            }
            _ => {
                if is_player { self.audio_events.push(SFX_EAT_NATURE); }
                for _ in 0..18 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.4, 0.0)), [0.35, 0.96, 0.84], 1.4, 0.08, 3.0);
                }
            }
        }
        if is_player {
            self.set_banner(format!("{}{}", msg, stock_note));
        }
    }

    fn action_drop_food(&mut self, kind: DietKind) {
        let u = &self.unicorns[self.active_idx];
        let spread = self.rng.range(-0.55, 0.55);
        let fx = u.pos.x + u.yaw.sin() * 2.2 + u.yaw.cos() * spread;
        let fz = u.pos.z + u.yaw.cos() * 2.2 - u.yaw.sin() * spread;
        let fy = self.world.query_ground_height(fx, fz, u.pos.y + 1.5);
        let pos = Vec3::new(fx, fy + 0.08, fz);
        self.spawn_dropped_food(kind, pos);

        for (i, other) in self.unicorns.iter_mut().enumerate() {
            if i == self.active_idx { continue; }
            if other.pos.sub(pos).len() < 20.0 {
                other.ai_target = pos;
                other.ai_timer = 7.0;
                other.ai_state = match kind {
                    DietKind::CocoaPuffs => "Trotting to Cocoa Puffs!",
                    DietKind::RainbowCereal => "Dashing to Rainbow Cereal!",
                    _ => "Foraging",
                };
            }
        }

        match kind {
            DietKind::CocoaPuffs => {
                self.audio_events.push(SFX_EAT_COCOA);
                for _ in 0..16 {
                    self.spawn_burst_particle(pos.add(Vec3::new(0.0, 0.3, 0.0)), [0.42, 0.22, 0.10], 0.45, 0.09, 2.5);
                }
                self.set_banner("Scattered Cocoa Puffs! Eat [F] to stock Cocoa Concrete & Meta-Metal blocks!");
            }
            DietKind::RainbowCereal => {
                self.audio_events.push(SFX_EAT_CEREAL);
                for k in 0..20 {
                    self.spawn_burst_particle(pos.add(Vec3::new(0.0, 0.35, 0.0)), rainbow_spectral(k as f32 / 20.0), 1.8, 0.08, 2.8);
                }
                self.set_banner("Scattered Rainbow Cereal rings! Eat [F] to stock Rainbow-Puff Bricks & Sugar-Rush!");
            }
            _ => {}
        }
    }

    fn action_herd_call(&mut self) {
        let p_pos = self.unicorns[self.active_idx].pos;
        let horn_col = self.unicorns[self.active_idx].pheno.horn_color;
        self.unicorns[self.active_idx].call_timer = 1.4;
        self.audio_events.push(SFX_HERD_CALL);

        for k in 0..36 {
            let a = (k as f32 / 36.0) * TAU;
            let vel = Vec3::new(a.cos() * 5.2, 1.6 + (k % 3) as f32 * 0.4, a.sin() * 5.2);
            self.push_particle(Particle {
                pos: p_pos.add(Vec3::new(0.0, 1.4, 0.0)),
                vel,
                color: blend_rgb(horn_col, rainbow_spectral(k as f32 / 36.0), 0.55),
                emissive: 2.2,
                size: 0.11,
                life: 1.4,
                max_life: 1.4,
                gravity: -0.6,
            });
        }

        let mut called = 0usize;
        for (i, u) in self.unicorns.iter_mut().enumerate() {
            if i == self.active_idx { continue; }
            if u.pos.sub(p_pos).len() < 36.0 {
                let ang = (i as f32) * 1.1;
                u.ai_target = p_pos.add(Vec3::new(ang.cos() * 3.4, 0.0, ang.sin() * 3.4));
                u.ai_timer = 9.0;
                u.bond = clamp(u.bond + 18.0, 0.0, 100.0);
                u.ai_state = "Answering Herd Song";
                called += 1;
            }
        }
        self.set_banner(format!("Sang across Yggdrasil! {} unicorns answered & bonded (Press B nearby to breed).", called));
    }

    fn action_horn_magic(&mut self) {
        let (p_pos, horn_col, magic, cocoa_active, rainbow_active) = {
            let u = &mut self.unicorns[self.active_idx];
            if u.magic < 12.0 { return; }
            u.magic = (u.magic - 20.0).max(0.0);
            u.magic_timer = 1.6;
            (u.pos, u.pheno.horn_color, u.pheno.magic_power, u.diet.cocoa_zoomies_timer > 0.0, u.diet.rainbow_rush_timer > 0.0)
        };
        self.audio_events.push(SFX_HORN_MAGIC);
        self.add_ripple(p_pos.x, p_pos.z, 2.2);

        let count = (48.0 * magic) as usize;
        for k in 0..count {
            let a = (k as f32 / count as f32) * TAU * 2.0;
            let elev = self.rng.range(0.5, 4.8);
            let spd = self.rng.range(3.5, 8.8);
            let col = if rainbow_active {
                rainbow_spectral(k as f32 / count as f32)
            } else if cocoa_active {
                blend_rgb([0.62, 0.34, 0.16], [1.0, 0.84, 0.38], (k % 2) as f32)
            } else {
                blend_rgb(horn_col, rainbow_spectral(k as f32 / count as f32), 0.4)
            };
            self.push_particle(Particle {
                pos: p_pos.add(Vec3::new(0.0, 1.9, 0.0)),
                vel: Vec3::new(a.cos() * spd, elev, a.sin() * spd),
                color: col,
                emissive: 2.5,
                size: 0.12,
                life: 1.8,
                max_life: 1.8,
                gravity: -1.4,
            });
        }

        for u in &mut self.unicorns {
            if u.pos.sub(p_pos).len() < 18.0 {
                u.energy = clamp(u.energy + 18.0, 0.0, 100.0);
                u.stamina = clamp(u.stamina + 25.0, 0.0, 100.0);
                u.bond = clamp(u.bond + 12.0, 0.0, 100.0);
            }
        }
        if self.ai_boss.active {
            let dmg = if rainbow_active { 160.0 } else { 115.0 };
            self.damage_ai_boss(dmg, "💜 RAINBOW PURPLE-SPARKLE HORN BEAM");
        } else {
            self.set_banner("Cast Yggdrasil Horn Radiance Pulse! Herd energized & waves rippled!");
        }
    }

    fn action_breed_nearby(&mut self) {
        if self.unicorns.len() >= 24 {
            self.set_banner("Herd sanctuary is at full capacity (24 unicorns)! Press Tab to run as your foals.");
            return;
        }
        let a_pos = self.unicorns[self.active_idx].pos;
        if !self.unicorns[self.active_idx].is_adult() {
            self.set_banner("This foal is still growing! Press Tab to switch to an adult unicorn to breed.");
            return;
        }

        let mut partner_idx = None;
        let mut best_d = 9.0f32;
        for (i, u) in self.unicorns.iter().enumerate() {
            if i == self.active_idx || !u.is_adult() { continue; }
            let d = u.pos.sub(a_pos).len();
            if d < best_d {
                best_d = d;
                partner_idx = Some(i);
            }
        }

        let Some(pi) = partner_idx else {
            self.set_banner("No adult unicorn nearby! Press 3 (Herd Call) or trot close to another unicorn, then press B.");
            return;
        };

        let name_a = self.unicorns[self.active_idx].name.clone();
        let name_b = self.unicorns[pi].name.clone();
        let gen_a = self.unicorns[self.active_idx].genome.clone();
        let gen_b = self.unicorns[pi].genome.clone();
        let mut_bonus = self.unicorns[self.active_idx].diet.mutation_bonus()
            + self.unicorns[pi].diet.mutation_bonus()
            + if self.surge_active || self.tsunami_active { 0.25 } else { 0.0 };

        let foal_genome = breed_genomes(&gen_a, &name_a, &gen_b, &name_b, mut_bonus, &mut self.rng);
        let foal_pheno = foal_genome.resolve();
        let foal_name = generate_mythic_name(&mut self.rng);
        let foal_diet = DietProfile::new(foal_pheno.favorite_diet);
        let spawn_pos = a_pos.add(self.unicorns[pi].pos).scale(0.5);
        let sy = self.world.query_ground_height(spawn_pos.x, spawn_pos.z, spawn_pos.y + 2.0);
        let final_pos = Vec3::new(spawn_pos.x + 1.1, sy, spawn_pos.z + 0.9);
        let foal_meshes = build_unicorn_meshes(
            &foal_pheno,
            foal_diet.shares[DietKind::CocoaPuffs as usize],
            foal_diet.shares[DietKind::RainbowCereal as usize],
        );

        let mutation_banner = foal_genome.mutation_note.clone().map(|m| format!(" ★ {}", m)).unwrap_or_default();
        let foal_gen = foal_genome.generation;
        let foal_horn = foal_pheno.horn.label();
        let foal_wings = foal_pheno.wings.label();
        let foal_fav = foal_pheno.favorite_diet.label();

        let id = self.next_unicorn_id;
        self.next_unicorn_id += 1;
        self.unicorns.push(Unicorn {
            id,
            name: foal_name.clone(),
            genome: foal_genome,
            pheno: foal_pheno,
            diet: foal_diet,
            pos: final_pos,
            vel: Vec3::new(0.0, 2.5, 0.0),
            yaw: self.unicorns[self.active_idx].yaw,
            pitch: 0.0,
            grounded: false,
            gait_phase: 0.0,
            speed_smooth: 0.0,
            graze_timer: 0.0,
            dig_timer: 0.0,
            stomp_timer: 0.0,
            poop_timer: 0.0,
            magic_timer: 1.5,
            call_timer: 1.2,
            wing_flap_phase: 0.0,
            splash_cooldown: 0.0,
            age: 0.0,
            energy: 100.0,
            stamina: 100.0,
            magic: 100.0,
            bond: 100.0,
            breed_cooldown: 20.0,
            ai_target: a_pos,
            ai_timer: 4.0,
            ai_state: "Newborn Foal",
            mesh_version: 1,
            meshes: foal_meshes,
        });

        self.unicorns[self.active_idx].breed_cooldown = 12.0;
        self.unicorns[pi].breed_cooldown = 12.0;
        self.total_bred += 1;
        self.audio_events.push(SFX_BREED_FOAL);

        for k in 0..64 {
            let t = k as f32 / 64.0;
            let a = t * TAU * 3.0;
            let r = 1.4 + t * 1.2;
            self.push_particle(Particle {
                pos: final_pos.add(Vec3::new(a.cos() * r, 0.4 + t * 2.8, a.sin() * r)),
                vel: Vec3::new(a.cos() * 1.6, 2.2, a.sin() * 1.6),
                color: rainbow_spectral(t),
                emissive: 2.6,
                size: 0.11,
                life: 2.4,
                max_life: 2.4,
                gravity: -0.4,
            });
        }
        self.set_banner(format!(
            "Foal Born! {} (Gen {}) — {} • {} • Loves {}{}",
            foal_name, foal_gen, foal_horn, foal_wings, foal_fav, mutation_banner
        ));
    }

    pub fn trigger_rainbow_wave(&mut self, by_player: bool) {
        let p = self.unicorns[self.active_idx].pos;
        self.surge_active = true;
        self.surge_center_x = p.x;
        self.surge_center_z = p.z;
        self.surge_radius = 96.0;
        self.surge_strength = 1.0;
        self.surge_washed_shore = false;
        self.wave_cooldown = 44.0;
        self.total_waves_seen += 1;
        self.audio_events.push(SFX_RAINBOW_WAVE);
        if by_player {
            if self.ai_boss.active {
                self.damage_ai_boss(135.0, "🌈 RAINBOW WAVE SURGE");
            } else {
                self.set_banner("Summoned a Luminous Rainbow Wave Surge! Surf it on the Magic Turtle [8/J]!");
            }
        } else {
            self.set_banner("A Rainbow Tidal Wave is surging across the Infinite Rainbow Sea!");
        }
    }

    /// Streams procedural distant Archipelago Islands & the Randomly Generated Continent seamlessly around the player!
    fn stream_world_around_player(&mut self, dt: f32) {
        let p = self.unicorns[self.active_idx].pos;
        let (pccx, pccz) = VoxelWorld::world_to_col(p.x, p.z);
        let (stream_rad, unload_rad, max_remesh) = match self.perf_profile {
            0 => (11i32, 14i32, 10usize), // Chromebook Fast mode: tighter draw radius for smooth 45-60 FPS!
            1 => (STREAM_RADIUS_COLS, UNLOAD_RADIUS_COLS, 14usize),
            _ => (18i32, 22i32, 16usize),
        };

        // Spiral outward from player column to generate closest island/continent columns first!
        let mut generated_land = 0usize;
        let mut checked_ocean = 0usize;
        'rings: for rad in 0..=stream_rad {
            for dz in -rad..=rad {
                for dx in -rad..=rad {
                    if dx.abs() != rad && dz.abs() != rad {
                        continue;
                    }
                    let ccx = pccx + dx;
                    let ccz = pccz + dz;
                    if !self.world.generated_cols.contains(&(ccx, ccz)) {
                        let feat = self.world.generate_streaming_column(ccx, ccz);
                        if self.world.columns.contains_key(&(ccx, ccz)) {
                            generated_land += 1;
                            for (fk, fpos) in feat.foods {
                                if self.foods.len() < 340 {
                                    self.spawn_dropped_food(fk, fpos);
                                }
                            }
                            for (ck, cpos) in feat.candies {
                                if self.candies.len() < 160 {
                                    self.spawn_magic_candy(CandyKind::from_u8(ck), cpos);
                                }
                            }
                            for l in feat.lights {
                                if self.world.lights.len() < 160 {
                                    self.world.lights.push(l);
                                }
                            }
                            if generated_land >= 4 {
                                break 'rings;
                            }
                        } else {
                            checked_ocean += 1;
                            if checked_ocean >= 80 {
                                break 'rings;
                            }
                        }
                    } else if let Some(col) = self.world.columns.get(&(ccx, ccz)) {
                        // Re-mesh pinned Home Yggdrasil or player-edited columns when sailing back into range!
                        if col.alloc_y > 0 {
                            let max_cy = ((col.alloc_y + CHUNK_SIZE - 1) / CHUNK_SIZE).min(CHUNKS_Y);
                            let any_meshed = (0..max_cy).any(|cy| self.mesh_pool.key_to_slot.contains_key(&(ccx, cy, ccz)));
                            if !any_meshed {
                                for cy in 0..max_cy {
                                    self.world.dirty_subchunks.insert((ccx, cy, ccz));
                                }
                            }
                        }
                    }
                }
            }
        }

        // Re-mesh closest dirty subchunks (both newly streamed islands/continent AND player edits!)
        let rebuilt = self.mesh_pool.remesh_dirty(&mut self.world, pccx, pccz, max_remesh);
        if rebuilt > 0 {
            self.world_verts_total = self.mesh_pool.verts_total;
            self.world_tris_total = self.mesh_pool.tris_total;
        }

        // Periodically recycle GPU meshes & unedited procedural columns beyond unload_rad
        self.evict_timer += dt;
        if self.evict_timer >= 0.45 {
            self.evict_timer = 0.0;
            self.mesh_pool.evict_far(&mut self.world, pccx, pccz, unload_rad);
            self.world_verts_total = self.mesh_pool.verts_total;
            self.world_tris_total = self.mesh_pool.tris_total;

            // Prune very distant streamed foods (> 220m away from player & > 90m from home) so new lands always get foods!
            if self.foods.len() > 260 {
                self.foods.retain(|f| {
                    let dp = f.pos.sub(p).len();
                    let dh = f.pos.x.hypot(f.pos.z);
                    dp < 210.0 || dh < 65.0
                });
            }
        }

        // Update live Exploration Compass, Magic Map Waypoint Guidance & Discovery Events!
        let (region, island_hit, on_continent, compass) = self.world.explore_status(p.x, p.y, p.z);
        self.current_region = region;
        if self.waypoint_active {
            let wd = (self.waypoint_x - p.x).hypot(self.waypoint_z - p.z);
            if wd < 11.0 {
                let arrived = self.waypoint_label.clone();
                self.waypoint_active = false;
                self.waypoint_label.clear();
                self.compass_hint = compass;
                self.audio_events.push(SFX_HORN_MAGIC);
                for k in 0..32 {
                    self.spawn_burst_particle(p.add(Vec3::new(0.0, 1.2, 0.0)), rainbow_spectral(k as f32 / 32.0), 2.4, 0.12, 5.2);
                }
                self.set_banner(format!("★ Reached Magic Waypoint: {}!", arrived));
            } else {
                let wdir = VoxelWorld::compass_dir(self.waypoint_x - p.x, self.waypoint_z - p.z);
                self.compass_hint = format!("★ {} {} {:.0}m", self.waypoint_label, wdir, wd);
            }
        } else {
            self.compass_hint = compass;
        }

        if on_continent && !self.continent_discovered {
            self.continent_discovered = true;
            self.audio_events.push(SFX_NEW_WORLD);
            self.audio_events.push(SFX_BREED_FOAL);
            for k in 0..60 {
                self.spawn_burst_particle(p.add(Vec3::new(0.0, 1.5, 0.0)), rainbow_spectral(k as f32 / 60.0), 2.5, 0.13, 6.5);
            }
            let cname = self.world.continent.name.clone();
            self.set_banner(format!(
                "★ LANDFALL ON THE CONTINENT: {}! Wild unicorns, mountains, rivers & treasures await!",
                cname
            ));
            self.spawn_wild_discovery_unicorn(p.add(Vec3::new(5.0, 0.0, 4.0)));
            self.spawn_wild_discovery_unicorn(p.add(Vec3::new(-5.0, 0.0, 6.0)));
        } else if let Some((isl_id, isl_name)) = island_hit {
            if self.discovered_islands.insert(isl_id) {
                self.audio_events.push(SFX_NEW_WORLD);
                for k in 0..44 {
                    self.spawn_burst_particle(p.add(Vec3::new(0.0, 1.2, 0.0)), rainbow_spectral(k as f32 / 44.0), 2.2, 0.11, 5.2);
                }
                let count = self.discovered_islands.len();
                self.set_banner(format!(
                    "★ DISCOVERED ISLAND #{}: {}! Keep surfing to find more islands & {}!",
                    count, isl_name, self.world.continent.name
                ));
                if self.unicorns.len() < 20 {
                    self.spawn_wild_discovery_unicorn(p.add(Vec3::new(4.0, 0.0, 3.0)));
                }
            }
        }
    }

    fn spawn_wild_discovery_unicorn(&mut self, near: Vec3) {
        if self.unicorns.len() >= 24 {
            return;
        }
        let mut g = founder_genomes()[self.rng.range_usize(0, 10)].1.clone();
        g.coat = [
            CoatAllele::from_usize(self.rng.range_usize(0, CoatAllele::COUNT)),
            CoatAllele::from_usize(self.rng.range_usize(0, CoatAllele::COUNT)),
        ];
        g.pattern = [
            PatternAllele::from_usize(self.rng.range_usize(0, PatternAllele::COUNT)),
            PatternAllele::from_usize(self.rng.range_usize(0, PatternAllele::COUNT)),
        ];
        g.sheen = [
            SheenAllele::from_usize(self.rng.range_usize(0, SheenAllele::COUNT)),
            SheenAllele::from_usize(self.rng.range_usize(0, SheenAllele::COUNT)),
        ];
        g.horn = [
            HornAllele::from_usize(self.rng.range_usize(0, HornAllele::COUNT)),
            HornAllele::from_usize(self.rng.range_usize(0, HornAllele::COUNT)),
        ];
        g.mane = [
            ManeAllele::from_usize(self.rng.range_usize(0, ManeAllele::COUNT)),
            ManeAllele::from_usize(self.rng.range_usize(0, ManeAllele::COUNT)),
        ];
        g.wings = [
            WingAllele::from_usize(self.rng.range_usize(0, WingAllele::COUNT)),
            WingAllele::from_usize(self.rng.range_usize(0, WingAllele::COUNT)),
        ];
        g.diet_affinity = [
            DietKind::from_usize(self.rng.range_usize(0, DietKind::COUNT)),
            DietKind::from_usize(self.rng.range_usize(0, DietKind::COUNT)),
        ];
        let pheno = g.resolve();
        let diet = DietProfile::new(pheno.favorite_diet);
        let sy = self.world.query_ground_height(near.x, near.z, 36.0).max(SEA_LEVEL + 0.5);
        let pos = Vec3::new(near.x, sy, near.z);
        let meshes = build_unicorn_meshes(
            &pheno,
            diet.shares[DietKind::CocoaPuffs as usize],
            diet.shares[DietKind::RainbowCereal as usize],
        );
        let id = self.next_unicorn_id;
        self.next_unicorn_id += 1;
        let name = generate_mythic_name(&mut self.rng);
        self.unicorns.push(Unicorn {
            id,
            name,
            genome: g,
            pheno,
            diet,
            pos,
            vel: Vec3::default(),
            yaw: self.rng.range(0.0, TAU),
            pitch: 0.0,
            grounded: true,
            gait_phase: 0.0,
            speed_smooth: 0.0,
            graze_timer: 0.0,
            dig_timer: 0.0,
            stomp_timer: 0.0,
            poop_timer: 0.0,
            magic_timer: 1.0,
            call_timer: 0.0,
            wing_flap_phase: 0.0,
            splash_cooldown: 0.0,
            age: 99.0,
            energy: 100.0,
            stamina: 100.0,
            magic: 100.0,
            bond: 82.0,
            breed_cooldown: 0.0,
            ai_target: pos,
            ai_timer: 3.0,
            ai_state: "Wild Continental Unicorn",
            mesh_version: 1,
            meshes,
        });
    }

    pub fn tick(&mut self, dt_raw: f32) {
        let dt = clamp(dt_raw, 0.001, 0.05);
        self.time += dt;
        self.status_banner_timer = (self.status_banner_timer - dt).max(0.0);

        if self.lighting_preset == LightingPreset::DynamicCycle {
            self.day_time = (self.day_time + dt * 0.011).rem_euclid(1.0);
        }

        // Age & prune ocean splash ripples
        let mut ri = 0;
        while ri < self.ripples.len() {
            self.ripples[ri].age += dt;
            if self.ripples[ri].age > 3.8 {
                self.ripples.swap_remove(ri);
            } else {
                ri += 1;
            }
        }

        self.tick_weather_and_storms(dt);
        self.tick_rainbow_waves_and_tsunami(dt);
        self.tick_water_flow();

        for f in &mut self.foods {
            if f.eaten_timer > 0.0 && !f.player_dropped {
                f.eaten_timer = (f.eaten_timer - dt).max(0.0);
            }
        }

        // Keyboard camera orbit
        let cam_turn_spd = 1.95;
        if self.keys & KEY_CAM_LEFT != 0 { self.cam_yaw += cam_turn_spd * dt; }
        if self.keys & KEY_CAM_RIGHT != 0 { self.cam_yaw -= cam_turn_spd * dt; }
        if self.keys & KEY_CAM_UP != 0 { self.cam_pitch = clamp(self.cam_pitch + 1.15 * dt, 0.02, 1.25); }
        if self.keys & KEY_CAM_DOWN != 0 { self.cam_pitch = clamp(self.cam_pitch - 1.15 * dt, 0.02, 1.25); }

        // Update Magic Sea Turtles, Player, Magic Candies & AI Unicorn Boss!
        self.tick_turtles_and_player(dt);
        self.tick_magic_candies(dt);
        self.tick_ai_boss(dt);
        self.tick_ai_unicorns(dt);
        self.tick_camera(dt);
        self.tick_fairy_guide(dt);
        self.tick_particles(dt);

        // Stream distant Islands & the Randomly Generated Continent + <2ms dirty-chunk re-meshing!
        self.stream_world_around_player(dt);

        self.pack_render_frame();
        self.rebuild_hud_json();
    }

    fn tick_weather_and_storms(&mut self, dt: f32) {
        self.weather_timer -= dt;
        if self.weather_timer <= 0.0 {
            self.weather = self.weather.next();
            self.weather_timer = self.rng.range(48.0, 82.0);
            if self.weather == WeatherState::ElectricStorm {
                self.set_banner("⚡ An Electric Rainbow Storm is rolling across the Yggdrasil Archipelago!");
            }
        }

        let target = self.weather.target_intensity();
        self.storm_intensity = lerp(self.storm_intensity, target, clamp(dt * 0.55, 0.0, 1.0));
        self.lightning_flash = (self.lightning_flash - dt * 3.8).max(0.0);

        if self.storm_intensity > 0.65 {
            self.lightning_cooldown -= dt;
            if self.lightning_cooldown <= 0.0 {
                self.lightning_flash = 1.0;
                self.lightning_cooldown = self.rng.range(4.5, 11.5);
                self.audio_events.push(SFX_THUNDER);
            }
        }

        // Spawn dramatic slanting micro-voxel Rainbow Raindrops around the active player during squalls & storms!
        if self.storm_intensity > 0.20 {
            let rain_n = (self.storm_intensity * 26.0) as usize;
            let center = self.unicorns[self.active_idx].pos;
            for _ in 0..rain_n {
                if self.particles.len() < 2600 {
                    let rx = center.x + self.rng.range(-24.0, 24.0);
                    let rz = center.z + self.rng.range(-24.0, 24.0);
                    let ry = center.y + self.rng.range(12.0, 28.0);
                    let col = blend_rgb([0.65, 0.88, 1.0], rainbow_spectral(self.rng.next_f32()), 0.35);
                    let p = Particle {
                        pos: Vec3::new(rx, ry, rz),
                        vel: Vec3::new(-4.5 * self.storm_intensity, -24.0, -2.5 * self.storm_intensity),
                        color: col,
                        emissive: 1.45,
                        size: 0.065,
                        life: 1.0,
                        max_life: 1.0,
                        gravity: 0.0,
                    };
                    self.push_particle(p);
                }
            }
        }
    }

    fn tick_rainbow_waves_and_tsunami(&mut self, dt: f32) {
        // 1. Regular radial Rainbow Wave Surge
        if self.surge_active {
            self.surge_radius -= dt * (8.2 + self.storm_intensity * 2.5);
            if self.surge_radius < 40.0 && !self.surge_washed_shore {
                self.surge_washed_shore = true;
                let beach_len = self.world.beach_points.len();
                for i in 0..beach_len {
                    let bp = self.world.beach_points[i];
                    for k in 0..4 {
                        self.spawn_burst_particle(bp.add(Vec3::new(0.0, 0.8, 0.0)), rainbow_spectral(i as f32 * 0.13 + k as f32 * 0.2), 2.0, 0.14, 4.8);
                    }
                    if i % 3 == 0 && self.foods.len() < 245 {
                        let pos = bp.add(Vec3::new(self.rng.range(-1.2, 1.2), 0.1, self.rng.range(-1.2, 1.2)));
                        self.spawn_dropped_food(DietKind::RainbowCereal, pos);
                    }
                }
            }
            if self.surge_radius < 24.0 {
                self.surge_strength = (self.surge_strength - dt * 0.55).max(0.0);
                if self.surge_strength <= 0.01 {
                    self.surge_active = false;
                }
            }
        } else {
            self.wave_cooldown -= dt * (1.0 + self.storm_intensity * 0.5);
            if self.wave_cooldown <= 0.0 {
                self.trigger_rainbow_wave(false);
            }
        }

        // 2. Occasional Colossal 7-Meter Rainbow Mega-Tsunami sweeping through the infinite ocean!
        if self.tsunami_active {
            self.tsunami_pos += dt * 15.5;
            let p_pos = self.unicorns[self.active_idx].pos;
            let p_perp = -p_pos.x * self.tsunami_dir_z + p_pos.z * self.tsunami_dir_x;
            // Massive prismatic spray curtain along the tsunami crest centered near the player!
            if self.tsunami_pos < self.tsunami_end_pos {
                for _ in 0..10 {
                    let along = p_perp + self.rng.range(-55.0, 55.0);
                    let wx = self.tsunami_dir_x * self.tsunami_pos - self.tsunami_dir_z * along;
                    let wz = self.tsunami_dir_z * self.tsunami_pos + self.tsunami_dir_x * along;
                    let col = rainbow_spectral(along * 0.03 + self.time * 0.4);
                    let p = Particle {
                        pos: Vec3::new(wx, SEA_LEVEL + 6.4 * self.tsunami_strength, wz),
                        vel: Vec3::new(self.tsunami_dir_x * 6.0, self.rng.range(2.0, 6.5), self.tsunami_dir_z * 6.0),
                        color: blend_rgb([0.9, 0.98, 1.0], col, 0.65),
                        emissive: 2.3,
                        size: 0.22,
                        life: 1.2,
                        max_life: 1.2,
                        gravity: -7.5,
                    };
                    self.push_particle(p);
                }
            }
            let p_proj = p_pos.x * self.tsunami_dir_x + p_pos.z * self.tsunami_dir_z;
            if self.tsunami_pos > p_proj && !self.tsunami_washed {
                self.tsunami_washed = true;
                self.audio_events.push(SFX_THUNDER);
                let beach_len = self.world.beach_points.len();
                for i in 0..beach_len {
                    if i % 2 == 0 && self.foods.len() < 290 {
                        let bp = self.world.beach_points[i];
                        let kind = if i % 4 == 0 { DietKind::CocoaPuffs } else { DietKind::RainbowCereal };
                        let ox = self.rng.range(-1.8, 1.8);
                        let oz = self.rng.range(-1.8, 1.8);
                        self.spawn_dropped_food(kind, bp.add(Vec3::new(ox, 0.2, oz)));
                    }
                }
            }
            if self.tsunami_pos > self.tsunami_end_pos {
                self.tsunami_strength = (self.tsunami_strength - dt * 0.6).max(0.0);
                if self.tsunami_strength <= 0.01 {
                    self.tsunami_active = false;
                }
            }
        } else {
            self.tsunami_cooldown -= dt * (1.0 + self.storm_intensity * 1.4);
            if self.tsunami_cooldown <= 0.0 {
                self.trigger_tsunami(false);
            }
        }
    }

    fn tick_turtles_and_player(&mut self, dt: f32) {
        let op = self.ocean_params();
        let riding_idx = self.riding_turtle;

        // 1. Update all 3 Magic Sea Turtles (roaming OR player-surfed!)
        let mut surf_ripples: Vec<(f32, f32, f32)> = Vec::new();
        let mut surf_sprays: Vec<(Vec3, f32)> = Vec::new();
        let mut launch_sfx = false;

        let forward_in: f32 = (if self.keys & KEY_FORWARD != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_BACK != 0 { 1.0 } else { 0.0 });
        let right_in: f32 = (if self.keys & KEY_RIGHT != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_LEFT != 0 { 1.0 } else { 0.0 });
        let sprinting = self.keys & KEY_SPRINT != 0;
        let jumping = self.keys & KEY_JUMP != 0;

        for ti in 0..self.turtles.len() {
            let is_ridden = riding_idx == Some(ti);
            let t = &mut self.turtles[ti];
            t.wake_cooldown = (t.wake_cooldown - dt).max(0.0);

            if is_ridden {
                let manual_orbit = (self.keys & (KEY_CAM_LEFT | KEY_CAM_RIGHT)) != 0;
                if !manual_orbit && forward_in > 0.1 && right_in.abs() > 0.1 && self.camera_mode != CameraMode::YggdrasilVista {
                    self.cam_yaw -= right_in * 0.72 * dt;
                }
                let cam_fwd = Vec3::new(-self.cam_yaw.sin(), 0.0, -self.cam_yaw.cos()).norm();
                let cam_right = Vec3::new(self.cam_yaw.cos(), 0.0, -self.cam_yaw.sin()).norm();
                let move_dir = cam_fwd.scale(forward_in).add(cam_right.scale(right_in));
                let has_move = move_dir.len() > 0.05;

                let (wave_h, wave_n) = sample_ocean_height_and_normal(t.pos.x, t.pos.z, &op);
                // Authentic Wave-Face Surfing Boost: riding down steep Rainbow Waves & Mega-Tsunamis accelerates you!
                let slope_vec = Vec3::new(wave_n.x, 0.0, wave_n.z);
                let slope_mag = slope_vec.len();
                let wave_boost_add = if slope_mag > 0.08 { slope_mag * 22.0 } else { 0.0 };
                t.surf_boost = lerp(t.surf_boost, wave_boost_add, clamp(dt * 4.0, 0.0, 1.0));

                let mut max_spd = 16.5 + t.surf_boost;
                if sprinting { max_spd += 9.5; }

                if has_move {
                    let dir = move_dir.norm();
                    let target_yaw = dir.x.atan2(dir.z);
                    let mut diff = (target_yaw - t.yaw + PI).rem_euclid(TAU) - PI;
                    diff = clamp(diff, -5.5 * dt, 5.5 * dt);
                    t.yaw += diff;

                    t.vel.x = lerp(t.vel.x, dir.x * max_spd + slope_vec.x * 8.0, clamp(dt * 6.5, 0.0, 1.0));
                    t.vel.z = lerp(t.vel.z, dir.z * max_spd + slope_vec.z * 8.0, clamp(dt * 6.5, 0.0, 1.0));
                } else {
                    t.vel.x = lerp(t.vel.x, slope_vec.x * 6.0, clamp(dt * 2.5, 0.0, 1.0));
                    t.vel.z = lerp(t.vel.z, slope_vec.z * 6.0, clamp(dt * 2.5, 0.0, 1.0));
                }

                // Wave-Crest Aerial Launch Jump!
                if jumping && !t.airborne {
                    let crest_bonus = clamp((wave_h - SEA_LEVEL) * 1.4, 0.0, 7.5);
                    t.vel.y = 9.5 + crest_bonus;
                    t.airborne = true;
                    launch_sfx = true;
                    surf_ripples.push((t.pos.x, t.pos.z, 2.2));
                    surf_sprays.push((t.pos, 2.0));
                }

                // ZERO WORLD BARRIER! Surf infinitely across the Endless Rainbow Sea to distant islands & the Continent!
                let try_x = t.pos.x + t.vel.x * dt;
                let try_z = t.pos.z + t.vel.z * dt;
                let gx = self.world.query_ground_height(try_x, t.pos.z, t.pos.y + 1.0);
                if gx <= wave_h + 1.15 || t.airborne {
                    t.pos.x = try_x;
                } else {
                    t.vel.x *= -0.35;
                }
                let gz = self.world.query_ground_height(t.pos.x, try_z, t.pos.y + 1.0);
                if gz <= wave_h + 1.15 || t.airborne {
                    t.pos.z = try_z;
                } else {
                    t.vel.z *= -0.35;
                }

                let (new_wh, new_wn) = sample_ocean_height_and_normal(t.pos.x, t.pos.z, &op);
                let sea_bed = self.world.query_ground_height(t.pos.x, t.pos.z, t.pos.y + 0.5);
                let surf_floor = new_wh.max(sea_bed + 0.15);

                if t.airborne {
                    t.vel.y -= (if jumping && t.vel.y < 0.0 { 11.5 } else { 19.5 }) * dt;
                    t.pos.y += t.vel.y * dt;
                    if t.pos.y <= surf_floor {
                        t.pos.y = surf_floor;
                        t.vel.y = 0.0;
                        t.airborne = false;
                        surf_ripples.push((t.pos.x, t.pos.z, 2.3));
                        surf_sprays.push((t.pos, 2.2));
                    }
                } else {
                    t.pos.y = lerp(t.pos.y, surf_floor, clamp(dt * 14.0, 0.0, 1.0));
                }

                // Tilt Magic Turtle pitch & roll authentically onto the live 3D Rainbow Wave / Tsunami face!
                let fwd_n = new_wn.x * t.yaw.sin() + new_wn.z * t.yaw.cos();
                let right_n = new_wn.x * t.yaw.cos() - new_wn.z * t.yaw.sin();
                let target_pitch = if t.airborne { clamp(-t.vel.y * 0.045, -0.45, 0.45) } else { clamp(fwd_n * 1.15, -0.58, 0.58) };
                let target_roll = clamp(-right_n * 1.05 - right_in * 0.25, -0.55, 0.55);
                t.pitch = lerp(t.pitch, target_pitch, clamp(dt * 9.0, 0.0, 1.0));
                t.roll = lerp(t.roll, target_roll, clamp(dt * 9.0, 0.0, 1.0));

                let spd = t.vel.x.hypot(t.vel.z);
                t.paddle_phase += dt * (2.6 + spd * 0.42);
                if !t.airborne && spd > 2.5 && t.wake_cooldown <= 0.0 {
                    t.wake_cooldown = 0.22;
                    surf_ripples.push((t.pos.x, t.pos.z, clamp(spd / 12.0, 0.8, 2.1)));
                    surf_sprays.push((t.pos, clamp(spd / 12.0, 0.7, 1.8)));
                }
            } else {
                // Autonomous Magic Sea Turtle: either gently bobbing where parked on a distant shore, or orbiting Yggdrasil!
                if let Some((ax, az)) = t.parked_anchor {
                    t.home_orbit_angle += dt * 0.28;
                    let tx = ax + t.home_orbit_angle.cos() * 3.5;
                    let tz = az + t.home_orbit_angle.sin() * 3.5;
                    let dx = tx - t.pos.x;
                    let dz = tz - t.pos.z;
                    let target_yaw = dx.atan2(dz);
                    let mut diff = (target_yaw - t.yaw + PI).rem_euclid(TAU) - PI;
                    diff = clamp(diff, -2.5 * dt, 2.5 * dt);
                    t.yaw += diff;
                    t.pos.x += dx * clamp(dt * 0.7, 0.0, 1.0);
                    t.pos.z += dz * clamp(dt * 0.7, 0.0, 1.0);
                } else {
                    t.home_orbit_angle += dt * (0.085 + (ti as f32) * 0.02);
                    let tx = t.home_orbit_angle.cos() * t.home_orbit_radius;
                    let tz = t.home_orbit_angle.sin() * t.home_orbit_radius;
                    let dx = tx - t.pos.x;
                    let dz = tz - t.pos.z;
                    let target_yaw = dx.atan2(dz);
                    let mut diff = (target_yaw - t.yaw + PI).rem_euclid(TAU) - PI;
                    diff = clamp(diff, -2.5 * dt, 2.5 * dt);
                    t.yaw += diff;
                    t.pos.x += dx * clamp(dt * 0.6, 0.0, 1.0);
                    t.pos.z += dz * clamp(dt * 0.6, 0.0, 1.0);
                }
                let (wh, wn) = sample_ocean_height_and_normal(t.pos.x, t.pos.z, &op);
                t.pos.y = lerp(t.pos.y, wh, clamp(dt * 10.0, 0.0, 1.0));
                let fwd_n = wn.x * t.yaw.sin() + wn.z * t.yaw.cos();
                let right_n = wn.x * t.yaw.cos() - wn.z * t.yaw.sin();
                t.pitch = lerp(t.pitch, clamp(fwd_n * 0.9, -0.45, 0.45), clamp(dt * 6.0, 0.0, 1.0));
                t.roll = lerp(t.roll, clamp(-right_n * 0.9, -0.45, 0.45), clamp(dt * 6.0, 0.0, 1.0));
                t.paddle_phase += dt * 3.0;
            }
        }

        if launch_sfx { self.audio_events.push(SFX_WATER_SPLASH); }
        for (rx, rz, st) in surf_ripples { self.add_ripple(rx, rz, st); }
        for (sp, st) in surf_sprays {
            for k in 0..10 {
                let col = blend_rgb([0.45, 0.96, 1.0], rainbow_spectral(self.time * 0.7 + k as f32 * 0.12), 0.55);
                self.spawn_burst_particle(sp.add(Vec3::new(0.0, 0.35, 0.0)), col, 2.0, 0.10, 3.6 * st);
            }
        }

        // 2. If surfing on a Magic Turtle, lock player unicorn heroically on top of the domed glowing shell!
        if let Some(ti) = riding_idx {
            let t = &self.turtles[ti];
            let u = &mut self.unicorns[self.active_idx];
            u.age += dt;
            u.diet.tick(dt);
            u.magic = clamp(u.magic + dt * 5.5, 0.0, 100.0);
            u.stamina = clamp(u.stamina + dt * 15.0, 0.0, 100.0);
            u.pos = t.pos.add(Vec3::new(0.0, 0.62, 0.0));
            u.vel = t.vel;
            u.yaw = t.yaw;
            u.pitch = t.pitch;
            u.grounded = !t.airborne;
            u.speed_smooth = t.vel.x.hypot(t.vel.z);
            u.wing_flap_phase += dt * (4.0 + u.speed_smooth * 0.35);
            return;
        }

        // 3. Standard free unicorn locomotion on land & ocean!
        self.tick_player_unicorn(dt, &op);
    }

    fn tick_player_unicorn(&mut self, dt: f32, op: &OceanParams) {
        let idx = self.active_idx;
        let forward_in: f32 = (if self.keys & KEY_FORWARD != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_BACK != 0 { 1.0 } else { 0.0 });
        let right_in: f32 = (if self.keys & KEY_RIGHT != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_LEFT != 0 { 1.0 } else { 0.0 });
        let sprinting = self.keys & KEY_SPRINT != 0;
        let jumping = self.keys & KEY_JUMP != 0;

        let manual_orbit = (self.keys & (KEY_CAM_LEFT | KEY_CAM_RIGHT)) != 0;
        if !manual_orbit && forward_in > 0.1 && right_in.abs() > 0.1 && self.camera_mode != CameraMode::YggdrasilVista {
            self.cam_yaw -= right_in * 0.68 * dt;
        }

        let cam_fwd = Vec3::new(-self.cam_yaw.sin(), 0.0, -self.cam_yaw.cos()).norm();
        let cam_right = Vec3::new(self.cam_yaw.cos(), 0.0, -self.cam_yaw.sin()).norm();
        let move_dir = cam_fwd.scale(forward_in).add(cam_right.scale(right_in));
        let has_move = move_dir.len() > 0.05;

        let mut spawn_hoof_trail = None;
        let mut spawn_water_splash = None;
        let mut trigger_jump_sfx = false;
        let mut trigger_hoof_sfx = false;

        {
            let u = &mut self.unicorns[idx];
            u.age += dt;
            u.breed_cooldown = (u.breed_cooldown - dt).max(0.0);
            u.graze_timer = (u.graze_timer - dt).max(0.0);
            u.dig_timer = (u.dig_timer - dt).max(0.0);
            u.stomp_timer = (u.stomp_timer - dt).max(0.0);
            u.poop_timer = (u.poop_timer - dt).max(0.0);
            u.magic_timer = (u.magic_timer - dt).max(0.0);
            u.call_timer = (u.call_timer - dt).max(0.0);
            u.splash_cooldown = (u.splash_cooldown - dt).max(0.0);
            u.diet.tick(dt);
            u.magic = clamp(u.magic + dt * 4.8, 0.0, 100.0);
            u.energy = clamp(u.energy - dt * 0.24, 12.0, 100.0);

            let mut max_speed = 7.4 * u.pheno.speed_mult;
            if u.diet.rainbow_rush_timer > 0.0 { max_speed *= 1.32; }
            if u.diet.cocoa_zoomies_timer > 0.0 { max_speed *= 1.16; }

            let wave_y = sample_ocean_height(u.pos.x, u.pos.z, op);
            let in_ocean = u.pos.y < wave_y + 0.35;
            let in_spring = self.world.has_local_water(u.pos.x, u.pos.y, u.pos.z);
            let in_water = in_ocean || in_spring;
            if in_water {
                let water_factor = if u.diet.wave_stride_timer > 0.0 || u.diet.rainbow_rush_timer > 0.0 { 1.18 } else { 0.84 };
                max_speed *= water_factor;
            }

            let can_sprint = sprinting && has_move && u.stamina > 4.0;
            if can_sprint {
                max_speed *= 1.66;
                let drain = if u.diet.cocoa_zoomies_timer > 0.0 { 4.5 } else { 13.5 } / u.pheno.stamina_mult;
                u.stamina = (u.stamina - drain * dt).max(0.0);
            } else {
                let rec = if u.diet.cocoa_zoomies_timer > 0.0 { 28.0 } else { 16.0 } * u.pheno.stamina_mult;
                u.stamina = clamp(u.stamina + rec * dt, 0.0, 100.0);
            }

            if has_move {
                let dir = move_dir.norm();
                let target_yaw = dir.x.atan2(dir.z);
                let mut diff = (target_yaw - u.yaw + PI).rem_euclid(TAU) - PI;
                diff = clamp(diff, -8.5 * dt, 8.5 * dt);
                u.yaw += diff;

                let accel = if u.grounded { 22.0 } else { 9.5 };
                u.vel.x = lerp(u.vel.x, dir.x * max_speed, clamp(accel * dt, 0.0, 1.0));
                u.vel.z = lerp(u.vel.z, dir.z * max_speed, clamp(accel * dt, 0.0, 1.0));
            } else {
                let damp = if u.grounded { 11.0 } else { 2.2 };
                u.vel.x = lerp(u.vel.x, 0.0, clamp(damp * dt, 0.0, 1.0));
                u.vel.z = lerp(u.vel.z, 0.0, clamp(damp * dt, 0.0, 1.0));
            }

            if jumping && u.grounded {
                let sugar_lift = if u.diet.rainbow_rush_timer > 0.0 { 1.24 } else { 1.0 };
                u.vel.y = 8.8 * u.pheno.jump_mult * sugar_lift;
                u.grounded = false;
                trigger_jump_sfx = true;
                if in_water { spawn_water_splash = Some((u.pos, 1.6)); }
            }

            let mut gravity = 20.5;
            if !u.grounded && jumping && u.vel.y < 0.0 {
                let glide = u.pheno.glide_lift + if u.diet.rainbow_rush_timer > 0.0 { 0.35 } else { 0.0 };
                if glide > 0.05 {
                    gravity *= clamp(1.0 - glide * 0.72, 0.22, 1.0);
                    u.vel.y = u.vel.y.max(-2.6);
                    u.wing_flap_phase += dt * 11.0;
                }
            } else {
                u.wing_flap_phase += dt * (2.5 + u.speed_smooth * 0.65);
            }

            u.vel.y -= gravity * dt;
            // ZERO WORLD BARRIER & ZERO FALL-OFF! Run, swim, glide & build infinitely across oceans, islands & continents!
            let try_x = u.pos.x + u.vel.x * dt;
            let try_z = u.pos.z + u.vel.z * dt;
            let max_step = if u.grounded { 2.25 } else { 1.4 };

            let gx = self.world.query_smooth_ground(try_x, u.pos.z, u.pos.y);
            if gx - u.pos.y <= max_step { u.pos.x = try_x; } else { u.vel.x = 0.0; }
            let gz = self.world.query_smooth_ground(u.pos.x, try_z, u.pos.y);
            if gz - u.pos.y <= max_step { u.pos.z = try_z; } else { u.vel.z = 0.0; }
            let ground_y = self.world.query_smooth_ground(u.pos.x, u.pos.z, u.pos.y);

            let was_airborne = !u.grounded && u.vel.y < -3.0;
            u.pos.y += u.vel.y * dt;

            let cur_wave_y = sample_ocean_height(u.pos.x, u.pos.z, op);
            let floor_y = ground_y.max(cur_wave_y - 0.68);
            if u.pos.y <= floor_y {
                u.pos.y = if floor_y - u.pos.y > 0.35 {
                    lerp(u.pos.y, floor_y, clamp(dt * 18.0, 0.0, 1.0))
                } else {
                    floor_y
                };
                u.vel.y = 0.0;
                u.grounded = true;
                if was_airborne && (u.pos.y < cur_wave_y + 0.5 || in_spring) {
                    spawn_water_splash = Some((u.pos, 1.8));
                }
            } else if u.pos.y > floor_y + 0.18 {
                u.grounded = false;
            }

            let ahead_h = self.world.query_smooth_ground(u.pos.x + u.yaw.sin() * 0.9, u.pos.z + u.yaw.cos() * 0.9, u.pos.y);
            let target_pitch = if u.grounded {
                clamp((u.pos.y - ahead_h) * 0.48, -0.42, 0.42)
            } else {
                clamp(-u.vel.y * 0.045, -0.38, 0.38)
            };
            u.pitch = lerp(u.pitch, target_pitch, clamp(dt * 8.0, 0.0, 1.0));

            let hspd = u.vel.x.hypot(u.vel.z);
            u.speed_smooth = lerp(u.speed_smooth, hspd, clamp(dt * 10.0, 0.0, 1.0));
            u.gait_phase += dt * (2.2 + u.speed_smooth * 1.45);

            if in_water && u.speed_smooth > 1.4 && u.splash_cooldown <= 0.0 {
                u.splash_cooldown = 0.32;
                spawn_water_splash = Some((u.pos, clamp(u.speed_smooth / 8.0, 0.6, 1.5)));
            }

            if u.grounded && u.speed_smooth > 1.8 {
                self.hoof_accum += dt * (1.2 + u.speed_smooth * 0.32);
                if self.hoof_accum >= 1.0 {
                    self.hoof_accum -= 1.0;
                    trigger_hoof_sfx = true;
                }
                if can_sprint || u.diet.rainbow_rush_timer > 0.0 || u.diet.cocoa_zoomies_timer > 0.0 {
                    let col = if u.diet.rainbow_rush_timer > 0.0 {
                        rainbow_spectral(self.time * 1.4)
                    } else if u.diet.cocoa_zoomies_timer > 0.0 {
                        [0.52, 0.28, 0.12]
                    } else if in_water {
                        rainbow_spectral(self.time * 0.9 + 0.4)
                    } else {
                        u.pheno.horn_color
                    };
                    spawn_hoof_trail = Some((u.pos, col, u.diet.rainbow_rush_timer > 0.0 || in_water));
                }
            }
        }

        if trigger_jump_sfx { self.audio_events.push(SFX_JUMP); }
        if trigger_hoof_sfx { self.audio_events.push(SFX_HOOF); }
        if let Some((wpos, str_)) = spawn_water_splash {
            self.add_ripple(wpos.x, wpos.z, str_);
            self.audio_events.push(SFX_WATER_SPLASH);
            for k in 0..14 {
                let col = blend_rgb([0.36, 0.94, 1.0], rainbow_spectral(self.time + k as f32 * 0.1), 0.45);
                self.spawn_burst_particle(wpos.add(Vec3::new(0.0, 0.3, 0.0)), col, 1.8, 0.085, 3.2 * str_);
            }
        }
        if let Some((pos, col, bright)) = spawn_hoof_trail {
            if self.rng.chance(0.55) {
                let p = Particle {
                    pos: pos.add(Vec3::new(self.rng.range(-0.3, 0.3), 0.15, self.rng.range(-0.3, 0.3))),
                    vel: Vec3::new(self.rng.range(-0.8, 0.8), self.rng.range(0.6, 1.8), self.rng.range(-0.8, 0.8)),
                    color: col,
                    emissive: if bright { 2.1 } else { 1.1 },
                    size: 0.075,
                    life: 0.75,
                    max_life: 0.75,
                    gravity: -1.8,
                };
                self.push_particle(p);
            }
        }
    }

    fn tick_ai_unicorns(&mut self, dt: f32) {
        let op = self.ocean_params();
        let n = self.unicorns.len();
        let mut eat_events: Vec<(usize, usize, DietKind, Vec3)> = Vec::new();
        let mut ai_ripples: Vec<(f32, f32)> = Vec::new();

        for i in 0..n {
            if i == self.active_idx { continue; }
            let (fav, sec, cur_pos, is_foal) = {
                let u = &self.unicorns[i];
                (u.pheno.favorite_diet, u.pheno.secondary_diet, u.pos, !u.is_adult())
            };

            let mut need_new_target = false;
            {
                let u = &mut self.unicorns[i];
                u.age += dt;
                u.breed_cooldown = (u.breed_cooldown - dt).max(0.0);
                u.graze_timer = (u.graze_timer - dt).max(0.0);
                u.dig_timer = (u.dig_timer - dt).max(0.0);
                u.stomp_timer = (u.stomp_timer - dt).max(0.0);
                u.poop_timer = (u.poop_timer - dt).max(0.0);
                u.magic_timer = (u.magic_timer - dt).max(0.0);
                u.call_timer = (u.call_timer - dt).max(0.0);
                u.splash_cooldown = (u.splash_cooldown - dt).max(0.0);
                u.diet.tick(dt);
                u.ai_timer -= dt;
                if u.ai_timer <= 0.0 { need_new_target = true; }
            }

            if need_new_target {
                let chosen_target;
                let mut chosen_state: &'static str = "Wandering Archipelago";
                if is_foal {
                    let p = self.unicorns[self.active_idx].pos;
                    let a = self.rng.range(0.0, TAU);
                    chosen_target = p.add(Vec3::new(a.cos() * 4.0, 0.0, a.sin() * 4.0));
                    chosen_state = "Playfully Following Herd";
                } else {
                    let mut best_food = None;
                    let mut best_score = -999.0f32;
                    for f in &self.foods {
                        if f.eaten_timer > 0.0 { continue; }
                        let dist = f.pos.sub(cur_pos).len();
                        let pref = if f.kind == fav { 22.0 } else if f.kind == sec { 12.0 } else { 2.0 };
                        let score = pref - dist * 0.50 + self.rng.range(-4.0, 4.0);
                        if score > best_score {
                            best_score = score;
                            best_food = Some(f.pos);
                            chosen_state = match f.kind {
                                DietKind::CocoaPuffs => "Foraging Cocoa Puffs",
                                DietKind::RainbowCereal => "Chasing Rainbow Cereal",
                                DietKind::StarlightMoss => "Grazing Starlight Moss",
                                DietKind::YggdrasilApple => "Climbing for Golden Apples",
                                DietKind::PrismKelp => "Wading in Rainbow Surf",
                            };
                        }
                    }
                    if let Some(fp) = best_food {
                        chosen_target = fp;
                    } else {
                        let a = self.rng.range(0.0, TAU);
                        let r = self.rng.range(10.0, 42.0);
                        chosen_target = Vec3::new(a.cos() * r, 0.0, a.sin() * r);
                    }
                }
                let u = &mut self.unicorns[i];
                u.ai_target = chosen_target;
                u.ai_state = chosen_state;
                u.ai_timer = self.rng.range(5.5, 11.5);
            }

            let mut close_to_food = false;
            {
                let u = &mut self.unicorns[i];
                let to = Vec3::new(u.ai_target.x - u.pos.x, 0.0, u.ai_target.z - u.pos.z);
                let dist = to.len();
                if dist > 1.35 && u.graze_timer <= 0.0 {
                    let dir = to.norm();
                    let target_yaw = dir.x.atan2(dir.z);
                    let mut diff = (target_yaw - u.yaw + PI).rem_euclid(TAU) - PI;
                    diff = clamp(diff, -4.5 * dt, 4.5 * dt);
                    u.yaw += diff;

                    let spd = if dist > 12.0 || self.surge_active || self.tsunami_active { 5.6 } else { 3.5 } * u.pheno.speed_mult;
                    u.vel.x = lerp(u.vel.x, dir.x * spd, clamp(dt * 5.0, 0.0, 1.0));
                    u.vel.z = lerp(u.vel.z, dir.z * spd, clamp(dt * 5.0, 0.0, 1.0));
                } else {
                    u.vel.x = lerp(u.vel.x, 0.0, clamp(dt * 6.0, 0.0, 1.0));
                    u.vel.z = lerp(u.vel.z, 0.0, clamp(dt * 6.0, 0.0, 1.0));
                    close_to_food = true;
                }

                let nx = u.pos.x + u.vel.x * dt;
                let nz = u.pos.z + u.vel.z * dt;
                let gy = self.world.query_smooth_ground(nx, nz, u.pos.y);
                if (gy - u.pos.y).abs() < 1.9 {
                    u.pos.x = nx;
                    u.pos.z = nz;
                    let wave_y = sample_ocean_height(nx, nz, &op);
                    u.pos.y = lerp(u.pos.y, gy.max(wave_y - 0.65), clamp(dt * 12.0, 0.0, 1.0));
                    if u.pos.y < wave_y + 0.35 && u.speed_smooth > 2.2 && u.splash_cooldown <= 0.0 {
                        u.splash_cooldown = 0.85;
                        ai_ripples.push((nx, nz));
                    }
                } else {
                    u.ai_timer = 0.0;
                }

                let ahead_h = self.world.query_smooth_ground(u.pos.x + u.yaw.sin() * 0.9, u.pos.z + u.yaw.cos() * 0.9, u.pos.y);
                u.pitch = lerp(u.pitch, clamp((u.pos.y - ahead_h) * 0.45, -0.35, 0.35), clamp(dt * 6.0, 0.0, 1.0));
                let hspd = u.vel.x.hypot(u.vel.z);
                u.speed_smooth = lerp(u.speed_smooth, hspd, clamp(dt * 8.0, 0.0, 1.0));
                u.gait_phase += dt * (1.8 + u.speed_smooth * 1.45);
                u.wing_flap_phase += dt * (2.2 + u.speed_smooth * 0.7);
            }

            if close_to_food && self.unicorns[i].graze_timer <= 0.0 {
                let upos = self.unicorns[i].pos;
                for (fi, f) in self.foods.iter().enumerate() {
                    if f.eaten_timer <= 0.0 && f.pos.sub(upos).len() < 2.2 {
                        eat_events.push((i, fi, f.kind, f.pos));
                        break;
                    }
                }
            }
        }

        for (rx, rz) in ai_ripples { self.add_ripple(rx, rz, 0.75); }
        for (uidx, fi, kind, fpos) in eat_events {
            if self.foods[fi].eaten_timer <= 0.0 {
                self.foods[fi].eaten_timer = if self.foods[fi].player_dropped { 9999.0 } else { 28.0 };
                self.consume_food_for_unicorn(uidx, kind, fpos, false);
            }
        }
    }

    fn tick_camera(&mut self, dt: f32) {
        let u = &self.unicorns[self.active_idx];
        let default_boost = if self.riding_turtle.is_some() { 2.4 } else { 0.0 };
        self.cam_dist = lerp(self.cam_dist, self.user_zoom_dist + default_boost, clamp(dt * 9.0, 0.0, 1.0));

        let player_center = u.pos.add(Vec3::new(0.0, 1.18 * u.scale(), 0.0));

        let (desired_pos, look_at) = match self.camera_mode {
            CameraMode::YggdrasilVista => {
                let orbit = self.cam_yaw + 0.35;
                let dist = clamp(self.cam_dist, 42.0, 96.0);
                let pitch = clamp(self.cam_pitch, 0.14, 1.05);
                let cp = pitch.cos();
                // Orbit Yggdrasil when home, OR sweep cinematically over your current island/continent when exploring far!
                let target = if u.pos.x.hypot(u.pos.z) < 75.0 {
                    Vec3::new(0.0, 22.0, 0.0)
                } else {
                    Vec3::new(u.pos.x, u.pos.y.max(SEA_LEVEL) + 11.0, u.pos.z)
                };
                let eye = Vec3::new(
                    target.x + orbit.sin() * cp * dist,
                    target.y + pitch.sin() * dist * 0.65,
                    target.z + orbit.cos() * cp * dist,
                );
                (eye, target)
            }
            CameraMode::ClosePortrait => {
                let dist = clamp(self.cam_dist, 2.8, 12.0);
                let pitch = clamp(self.cam_pitch, 0.02, 0.85);
                let cp = pitch.cos();
                let raw_eye = Vec3::new(
                    player_center.x + self.cam_yaw.sin() * cp * dist,
                    player_center.y + pitch.sin() * dist,
                    player_center.z + self.cam_yaw.cos() * cp * dist,
                );
                let hit = self.world.raycast_camera_hit(player_center, raw_eye);
                (player_center.add(raw_eye.sub(player_center).scale(hit)), player_center)
            }
            CameraMode::HighExplore => {
                let dist = clamp(self.cam_dist, 8.0, 78.0);
                let pitch = clamp(self.cam_pitch.max(0.32), 0.25, 1.25);
                let cp = pitch.cos();
                let eye = Vec3::new(
                    player_center.x + self.cam_yaw.sin() * cp * dist,
                    player_center.y + pitch.sin() * dist,
                    player_center.z + self.cam_yaw.cos() * cp * dist,
                );
                (eye, player_center)
            }
            CameraMode::CinematicFollow => {
                let dist = clamp(self.cam_dist, 2.8, 78.0);
                let zoom_t = clamp((dist - 10.0) / 44.0, 0.0, 1.0);
                let pitch = clamp(self.cam_pitch + zoom_t * 0.34, 0.04, 1.22);
                let cp = pitch.cos();
                let raw_eye = Vec3::new(
                    player_center.x + self.cam_yaw.sin() * cp * dist,
                    player_center.y + pitch.sin() * dist,
                    player_center.z + self.cam_yaw.cos() * cp * dist,
                );
                let eye = if dist < 20.0 {
                    let hit = self.world.raycast_camera_hit(player_center, raw_eye);
                    player_center.add(raw_eye.sub(player_center).scale(hit))
                } else {
                    raw_eye
                };
                (eye, player_center)
            }
        };

        let cam_ground = self.world.query_ground_height(desired_pos.x, desired_pos.z, desired_pos.y + 2.5);
        let op = self.ocean_params();
        let cam_wave = sample_ocean_height(desired_pos.x, desired_pos.z, &op);
        let safe_y = desired_pos.y.max(cam_ground + 0.75).max(cam_wave + 1.0);
        let safe_pos = Vec3::new(desired_pos.x, safe_y, desired_pos.z);

        let smooth = if self.camera_mode == CameraMode::YggdrasilVista { 6.0 } else { 13.0 };
        self.cam_pos = Vec3::new(
            lerp(self.cam_pos.x, safe_pos.x, clamp(dt * smooth, 0.0, 1.0)),
            lerp(self.cam_pos.y, safe_pos.y, clamp(dt * smooth, 0.0, 1.0)),
            lerp(self.cam_pos.z, safe_pos.z, clamp(dt * smooth, 0.0, 1.0)),
        );
        self.cam_target = Vec3::new(
            lerp(self.cam_target.x, look_at.x, clamp(dt * 16.0, 0.0, 1.0)),
            lerp(self.cam_target.y, look_at.y, clamp(dt * 16.0, 0.0, 1.0)),
            lerp(self.cam_target.z, look_at.z, clamp(dt * 16.0, 0.0, 1.0)),
        );
    }

    fn tick_fairy_guide(&mut self, dt: f32) {
        let (u_pos, u_speed, u_grounded) = {
            let u = &self.unicorns[self.active_idx];
            (u.pos, u.speed_smooth, u.grounded)
        };

        self.fairy.wing_phase += dt * 24.0;
        self.fairy.bob_phase += dt * 3.1;
        self.fairy.celebrate_timer = (self.fairy.celebrate_timer - dt).max(0.0);
        self.fairy.moved_dist += u_speed * dt;
        if !u_grounded && self.riding_turtle.is_none() {
            self.fairy.jumped_any = true;
        }

        // Auto-advance Lumina's 7 progressive kid-friendly guide milestones!
        let step_complete = match self.fairy.step {
            1 => self.fairy.moved_dist >= 6.5 || (self.fairy.moved_dist >= 2.0 && self.fairy.jumped_any),
            2 => self.fairy.ate_any,
            3 => self.total_blocks_built >= 1,
            4 => self.candies_collected >= 1,
            5 => self.fairy.opened_map || self.riding_turtle.is_some(),
            6 => self.nuclear_stage >= 1 || self.datacenter_stage >= 1,
            7 => self.ai_boss.defeated_count >= 1,
            _ => false,
        };
        if step_complete && self.fairy.step < 8 {
            self.fairy.step += 1;
            self.fairy.sync_step_copy();
            self.fairy.celebrate_timer = 1.65;
            self.audio_events.push(SFX_CANDY_PICKUP);
            let fpos = self.fairy.pos;
            for k in 0..22 {
                let col = if k % 3 == 0 {
                    [1.0, 0.56, 0.90]
                } else if k % 3 == 1 {
                    [0.82, 0.36, 1.0]
                } else {
                    [1.0, 0.88, 0.42]
                };
                self.spawn_burst_particle(fpos, col, 2.5, 0.09, 3.6);
            }
        }

        // Smoothly glide beside the player's right-front shoulder so kids always see Lumina clearly!
        let cam_right = Vec3::new(self.cam_yaw.cos(), 0.0, -self.cam_yaw.sin()).norm();
        let cam_fwd = Vec3::new(-self.cam_yaw.sin(), 0.0, -self.cam_yaw.cos()).norm();
        let sway = (self.fairy.bob_phase * 0.65).sin() * 0.28;
        let bob = self.fairy.bob_phase.sin() * 0.16 + if self.fairy.celebrate_timer > 0.0 { 0.24 } else { 0.0 };
        let desired_x = u_pos.x + cam_right.x * (1.58 + sway) + cam_fwd.x * 0.68;
        let desired_z = u_pos.z + cam_right.z * (1.58 + sway) + cam_fwd.z * 0.68;
        let g_y = self.world.query_ground_height(desired_x, desired_z, u_pos.y + 4.0);
        let op = self.ocean_params();
        let w_y = sample_ocean_height(desired_x, desired_z, &op);
        let desired_y = (u_pos.y + 1.72 + bob).max(g_y + 1.05).max(w_y + 1.05);

        let follow = clamp(dt * 4.8, 0.0, 1.0);
        self.fairy.pos.x = lerp(self.fairy.pos.x, desired_x, follow);
        self.fairy.pos.y = lerp(self.fairy.pos.y, desired_y, clamp(dt * 6.0, 0.0, 1.0));
        self.fairy.pos.z = lerp(self.fairy.pos.z, desired_z, follow);

        // Turn her cute face gracefully 3/4 toward player + camera so her eyes, tiara & wand shine!
        let look_pt = Vec3::new(
            lerp(u_pos.x, self.cam_pos.x, 0.42),
            u_pos.y + 1.4,
            lerp(u_pos.z, self.cam_pos.z, 0.42),
        );
        let target_yaw = (look_pt.x - self.fairy.pos.x).atan2(look_pt.z - self.fairy.pos.z);
        if self.fairy.celebrate_timer > 0.0 {
            self.fairy.yaw += dt * 7.2; // Joyful fairy twirl!
        } else {
            let mut diff = (target_yaw - self.fairy.yaw + PI).rem_euclid(TAU) - PI;
            diff = clamp(diff, -5.0 * dt, 5.0 * dt);
            self.fairy.yaw += diff;
        }

        // Delicate pink/lavender/gold fairy-dust sparkle trail from her star wand!
        if self.rng.chance(0.42) && self.particles.len() < 2650 {
            let fpos = self.fairy.pos;
            let ox = self.rng.range(-0.22, 0.22);
            let oy = self.rng.range(0.05, 0.42);
            let oz = self.rng.range(-0.22, 0.22);
            let vx = self.rng.range(-0.35, 0.35);
            let vy = self.rng.range(0.15, 0.70);
            let vz = self.rng.range(-0.35, 0.35);
            let col = if self.rng.chance(0.45) {
                [1.0, 0.56, 0.92]
            } else if self.rng.chance(0.55) {
                [0.84, 0.38, 1.0]
            } else {
                [1.0, 0.88, 0.44]
            };
            self.push_particle(Particle {
                pos: fpos.add(Vec3::new(ox, oy, oz)),
                vel: Vec3::new(vx, vy, vz),
                color: col,
                emissive: 2.55,
                size: 0.068,
                life: 0.95,
                max_life: 0.95,
                gravity: -0.25,
            });
        }
    }

    fn push_particle(&mut self, p: Particle) {
        if self.particles.len() < 2800 {
            self.particles.push(p);
        }
    }

    fn spawn_burst_particle(&mut self, origin: Vec3, color: [f32; 3], emissive: f32, size: f32, speed: f32) {
        let a = self.rng.range(0.0, TAU);
        let r = self.rng.range(0.25, 1.0) * speed;
        let p = Particle {
            pos: origin,
            vel: Vec3::new(a.cos() * r, self.rng.range(1.2, speed * 0.95), a.sin() * r),
            color,
            emissive,
            size,
            life: self.rng.range(0.6, 1.35),
            max_life: 1.35,
            gravity: -6.5,
        };
        self.push_particle(p);
    }

    fn spawn_ambient_particle(&mut self) {
        let focus = self.unicorns.get(self.active_idx).map(|u| u.pos).unwrap_or_default();
        let roll = self.rng.next_f32();
        if roll < 0.44 && focus.x.hypot(focus.z) < 85.0 {
            let a = self.rng.range(0.0, TAU);
            let r = self.rng.range(2.0, 24.0);
            let col = if self.rng.chance(0.55) { [0.42, 0.98, 0.80] } else { [1.0, 0.86, 0.34] };
            let p = Particle {
                pos: Vec3::new(a.cos() * r, self.rng.range(28.0, 48.0), a.sin() * r),
                vel: Vec3::new(self.rng.range(-0.6, 0.6), self.rng.range(-1.2, -0.5), self.rng.range(-0.6, 0.6)),
                color: col,
                emissive: 1.65,
                size: 0.085,
                life: self.rng.range(4.0, 8.0),
                max_life: 8.0,
                gravity: -0.05,
            };
            self.push_particle(p);
        } else if roll < 0.86 {
            let a = self.rng.range(0.0, TAU);
            let r = self.rng.range(3.0, 36.0);
            let wx = focus.x + a.cos() * r;
            let wz = focus.z + a.sin() * r;
            let wy = self.world.query_ground_height(wx, wz, 36.0).max(SEA_LEVEL) + self.rng.range(0.6, 5.2);
            // Abundant shimmering Royal Purple Sparkles blended with Rainbow fairy fireflies!
            let col = if self.rng.chance(0.55) {
                if self.rng.chance(0.5) { [0.80, 0.28, 1.0] } else { [0.94, 0.48, 1.0] }
            } else {
                rainbow_spectral(self.rng.next_f32())
            };
            let p = Particle {
                pos: Vec3::new(wx, wy, wz),
                vel: Vec3::new(self.rng.range(-0.45, 0.45), self.rng.range(0.10, 0.65), self.rng.range(-0.45, 0.45)),
                color: col,
                emissive: 2.45,
                size: 0.088,
                life: self.rng.range(2.8, 6.0),
                max_life: 6.0,
                gravity: 0.0,
            };
            self.push_particle(p);
        } else if !self.world.spring_sources.is_empty() {
            let idx = self.rng.range_usize(0, self.world.spring_sources.len());
            let src = self.world.spring_sources[idx];
            let p = Particle {
                pos: src.add(Vec3::new(self.rng.range(-1.5, 1.5), 0.4, self.rng.range(-1.5, 1.5))),
                vel: Vec3::new(self.rng.range(-0.3, 0.3), self.rng.range(0.6, 1.7), self.rng.range(-0.3, 0.3)),
                color: rainbow_spectral(self.time * 0.25 + idx as f32 * 0.3),
                emissive: 1.55,
                size: 0.11,
                life: self.rng.range(1.4, 2.8),
                max_life: 2.8,
                gravity: -0.2,
            };
            self.push_particle(p);
        }
    }

    fn tick_particles(&mut self, dt: f32) {
        let mut i = 0;
        while i < self.particles.len() {
            let p = &mut self.particles[i];
            p.life -= dt;
            if p.life <= 0.0 {
                self.particles.swap_remove(i);
                continue;
            }
            p.vel.y += p.gravity * dt;
            p.pos.x += p.vel.x * dt;
            p.pos.y += p.vel.y * dt;
            p.pos.z += p.vel.z * dt;
            i += 1;
        }

        if self.cam_dist > 16.0 && self.rng.chance(0.45) {
            let u = &self.unicorns[self.active_idx];
            let a = self.time * 4.0 + self.rng.range(0.0, TAU);
            let p = Particle {
                pos: u.pos.add(Vec3::new(a.cos() * 1.15, 0.35 + self.rng.range(0.0, 2.2), a.sin() * 1.15)),
                vel: Vec3::new(0.0, 1.8, 0.0),
                color: u.pheno.horn_color,
                emissive: 2.8,
                size: 0.14,
                life: 0.85,
                max_life: 0.85,
                gravity: 0.0,
            };
            self.push_particle(p);
        }

        if self.waypoint_active {
            let p_pos = self.unicorns[self.active_idx].pos;
            let wd = (self.waypoint_x - p_pos.x).hypot(self.waypoint_z - p_pos.z);
            if wd < 260.0 {
                let base_y = self.world.query_ground_height(self.waypoint_x, self.waypoint_z, 40.0).max(SEA_LEVEL);
                for k in 0..3 {
                    let h_off = self.rng.range(0.5, 34.0);
                    let ang = self.time * 3.5 + h_off * 0.45 + (k as f32) * 2.1;
                    let r = 0.65 + (h_off * 0.02);
                    let p = Particle {
                        pos: Vec3::new(
                            self.waypoint_x + ang.cos() * r,
                            base_y + h_off,
                            self.waypoint_z + ang.sin() * r,
                        ),
                        vel: Vec3::new(0.0, 5.8, 0.0),
                        color: rainbow_spectral(h_off * 0.055 - self.time * 0.45),
                        emissive: 2.8,
                        size: 0.20,
                        life: 1.3,
                        max_life: 1.3,
                        gravity: 0.0,
                    };
                    self.push_particle(p);
                }
            }
        }

        // Rising Purple Sparkles around Thematic Castles, Nuclear Cooling Steam & AI Data Center Beams!
        let focus = self.unicorns[self.active_idx].pos;
        if !self.world.castles.is_empty() && self.rng.chance(0.65) {
            let cidx = self.rng.range_usize(0, self.world.castles.len());
            let c = &self.world.castles[cidx];
            if c.pos.sub(focus).len() < 78.0 {
                let a = self.rng.range(0.0, TAU);
                let r = self.rng.range(1.0, c.radius + 1.5);
                let p = Particle {
                    pos: Vec3::new(c.pos.x + a.cos() * r, c.pos.y + self.rng.range(1.0, 11.0), c.pos.z + a.sin() * r),
                    vel: Vec3::new(self.rng.range(-0.3, 0.3), self.rng.range(0.8, 2.0), self.rng.range(-0.3, 0.3)),
                    color: if self.rng.chance(0.65) { [0.82, 0.30, 1.0] } else { c.theme.light_rgb() },
                    emissive: 2.6,
                    size: 0.11,
                    life: 1.8,
                    max_life: 1.8,
                    gravity: 0.0,
                };
                self.push_particle(p);
            }
        }
        if let Some(np) = self.nuclear_pos {
            if self.nuclear_stage >= 2 && np.sub(focus).len() < 95.0 && self.rng.chance(0.65) {
                let p = Particle {
                    pos: np.add(Vec3::new(4.0 + self.rng.range(-1.2, 1.2), 10.6, self.rng.range(-1.2, 1.2))),
                    vel: Vec3::new(self.rng.range(-0.5, 0.5), self.rng.range(2.2, 4.0), self.rng.range(-0.5, 0.5)),
                    color: if self.rng.chance(0.4) { [0.42, 1.0, 0.32] } else { [0.86, 0.96, 1.0] },
                    emissive: 2.2,
                    size: 0.24,
                    life: 2.2,
                    max_life: 2.2,
                    gravity: 0.1,
                };
                self.push_particle(p);
            }
        }
        if let Some(dp) = self.datacenter_pos {
            if self.datacenter_stage >= 2 && dp.sub(focus).len() < 95.0 && self.rng.chance(0.65) {
                let h = if self.datacenter_stage >= 3 { 14.2 } else { 9.2 };
                let p = Particle {
                    pos: dp.add(Vec3::new(self.rng.range(-1.0, 1.0), h, self.rng.range(-1.0, 1.0))),
                    vel: Vec3::new(0.0, self.rng.range(3.5, 6.5), 0.0),
                    color: if self.rng.chance(0.55) { [0.84, 0.28, 1.0] } else { [0.24, 0.94, 1.0] },
                    emissive: 2.8,
                    size: 0.16,
                    life: 1.5,
                    max_life: 1.5,
                    gravity: 0.0,
                };
                self.push_particle(p);
            }
        }

        for _ in 0..5 {
            if self.particles.len() < 420 {
                self.spawn_ambient_particle();
            }
        }
    }

    fn compute_sun_and_sky(&self) -> (Vec3, [f32; 3], [f32; 3], [f32; 3], [f32; 3], f32) {
        let angle = (self.day_time - 0.20) * TAU;
        let elev = angle.sin();
        let az = -1.25 + (self.day_time - 0.27) * 3.2;
        let sun_dir = Vec3::new(
            az.cos() * elev.abs().max(0.22).cos(),
            elev.max(0.14),
            az.sin() * 0.92,
        )
        .norm();

        let day_factor = clamp((elev + 0.15) / 0.55, 0.0, 1.0);
        let sunset_factor = clamp(1.0 - (elev - 0.18).abs() / 0.28, 0.0, 1.0);
        let night_factor = clamp((-elev + 0.04) / 0.34, 0.0, 1.0);

        let mut sun_col = if night_factor > 0.5 {
            [0.44, 0.66, 1.0]
        } else {
            blend_rgb(
                blend_rgb([1.0, 0.96, 0.88], [1.0, 0.54, 0.24], sunset_factor * 0.85),
                [0.46, 0.68, 1.0],
                night_factor,
            )
        };
        let mut sky_zenith = blend_rgb(
            blend_rgb([0.12, 0.40, 0.88], [0.28, 0.15, 0.50], sunset_factor * 0.80),
            [0.03, 0.05, 0.14],
            night_factor,
        );
        let mut sky_horizon = blend_rgb(
            blend_rgb([0.62, 0.84, 0.98], [1.0, 0.56, 0.40], sunset_factor * 0.90),
            [0.09, 0.18, 0.30],
            night_factor,
        );

        // Darken & electrify atmosphere during Rainbow Storms & Lightning Flashes!
        if self.storm_intensity > 0.01 {
            let st = self.storm_intensity;
            sky_zenith = blend_rgb(sky_zenith, [0.06, 0.07, 0.16], st * 0.78);
            sky_horizon = blend_rgb(sky_horizon, [0.20, 0.26, 0.38], st * 0.72);
            sun_col = blend_rgb(sun_col, [0.58, 0.74, 0.98], st * 0.65);
        }
        if self.lightning_flash > 0.01 {
            let lf = self.lightning_flash;
            sky_zenith = blend_rgb(sky_zenith, [0.76, 0.90, 1.0], lf * 0.75);
            sky_horizon = blend_rgb(sky_horizon, [0.92, 0.96, 1.0], lf * 0.85);
            sun_col = blend_rgb(sun_col, [1.5, 1.6, 1.8], lf * 0.85);
        }

        let fog_col = blend_rgb(sky_horizon, [0.76, 0.86, 0.96], day_factor * 0.22 * (1.0 - self.storm_intensity * 0.7));
        (sun_dir, sun_col, sky_zenith, sky_horizon, fog_col, night_factor)
    }

    fn extract_frustum_planes(m: &Mat4) -> [[f32; 4]; 6] {
        // Column-major OpenGL clip matrix: row_i = (m[i], m[4+i], m[8+i], m[12+i])
        let norm = |a: f32, b: f32, c: f32, d: f32| -> [f32; 4] {
            let l = (a * a + b * b + c * c).sqrt().max(1e-6);
            [a / l, b / l, c / l, d / l]
        };
        [
            norm(m[3] + m[0], m[7] + m[4], m[11] + m[8],  m[15] + m[12]), // Left
            norm(m[3] - m[0], m[7] - m[4], m[11] - m[8],  m[15] - m[12]), // Right
            norm(m[3] + m[1], m[7] + m[5], m[11] + m[9],  m[15] + m[13]), // Bottom
            norm(m[3] - m[1], m[7] - m[5], m[11] - m[9],  m[15] - m[13]), // Top
            norm(m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]), // Near
            norm(m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]), // Far
        ]
    }

    #[inline]
    fn sphere_in_planes(cx: f32, cy: f32, cz: f32, r: f32, planes: &[[f32; 4]; 6]) -> bool {
        for p in planes {
            if p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -r {
                return false;
            }
        }
        true
    }

    pub fn pack_render_frame(&mut self) {
        let aspect = self.viewport_w / self.viewport_h.max(1.0);
        // Extended far clip (620m) so distant Archipelago Islands & Continent mountain ranges loom across the sea!
        let proj = mat4_perspective(52.0_f32.to_radians(), aspect, 0.25, 620.0);
        let view = mat4_look_at(self.cam_pos, self.cam_target, Vec3::new(0.0, 1.0, 0.0));
        let view_proj = mat4_mul(&proj, &view);

        let (sun_dir, sun_col, sky_zenith, sky_horizon, fog_col, night_factor) = self.compute_sun_and_sky();

        // Dynamic Shadow Map follows the player seamlessly across the entire infinite world!
        let p_focus = self.unicorns[self.active_idx].pos;
        let sc = Vec3::new(
            (p_focus.x * 0.5).round() * 2.0,
            clamp(p_focus.y, 6.0, 22.0),
            (p_focus.z * 0.5).round() * 2.0,
        );
        let shadow_eye = sc.add(sun_dir.scale(96.0));
        let shadow_view = mat4_look_at(shadow_eye, sc, Vec3::new(0.0, 1.0, 0.0));
        let sbox = if self.perf_profile == 0 { 52.0 } else { 76.0 };
        let shadow_proj = mat4_ortho(-sbox, sbox, -sbox, sbox, 12.0, 210.0);
        let light_vp = mat4_mul(&shadow_proj, &shadow_view);

        // Zero-copy Rust 6-plane Camera Frustum + Orthographic Shadow Frustum Culling!
        // Cuts GPU chunk draw calls & triangle load by ~60-75% for silky Chromebook execution!
        let cam_planes = Self::extract_frustum_planes(&view_proj);
        let shadow_planes = Self::extract_frustum_planes(&light_vp);
        let slot_len = self.mesh_pool.slots.len();
        if self.chunk_vis_buf.len() != slot_len {
            self.chunk_vis_buf.resize(slot_len, 0);
        }
        for (sid, slot) in self.mesh_pool.slots.iter().enumerate() {
            if !slot.active || slot.mesh.indices.is_empty() {
                self.chunk_vis_buf[sid] = 0;
                continue;
            }
            let (ccx, cy, ccz) = slot.key;
            let cx = (ccx as f32) * COL_WORLD_SPAN + 4.0;
            let cy_w = (cy as f32) * COL_WORLD_SPAN + 4.0;
            let cz = (ccz as f32) * COL_WORLD_SPAN + 4.0;
            let mut mask = 0u8;
            if Self::sphere_in_planes(cx, cy_w, cz, 7.6, &cam_planes) {
                mask |= 1;
            }
            if Self::sphere_in_planes(cx, cy_w, cz, 7.6, &shadow_planes) {
                mask |= 2;
            }
            self.chunk_vis_buf[sid] = mask;
        }

        let sun_world = self.cam_pos.add(sun_dir.scale(190.0));
        let (sun_sx, sun_sy, sun_vis) = project_point(sun_world, &view_proj);

        self.globals_buf.fill(0.0);
        self.globals_buf[0..16].copy_from_slice(&view_proj);
        self.globals_buf[16..32].copy_from_slice(&light_vp);
        self.globals_buf[32..48].copy_from_slice(&view);
        self.globals_buf[48..64].copy_from_slice(&proj);

        self.globals_buf[64] = self.cam_pos.x;
        self.globals_buf[65] = self.cam_pos.y;
        self.globals_buf[66] = self.cam_pos.z;
        self.globals_buf[67] = self.time;

        self.globals_buf[68] = sun_dir.x;
        self.globals_buf[69] = sun_dir.y;
        self.globals_buf[70] = sun_dir.z;
        self.globals_buf[71] = night_factor;

        self.globals_buf[72] = sun_col[0];
        self.globals_buf[73] = sun_col[1];
        self.globals_buf[74] = sun_col[2];
        self.globals_buf[75] = self.day_time;

        self.globals_buf[76] = sky_zenith[0];
        self.globals_buf[77] = sky_zenith[1];
        self.globals_buf[78] = sky_zenith[2];
        self.globals_buf[79] = self.surge_strength;

        self.globals_buf[80] = sky_horizon[0];
        self.globals_buf[81] = sky_horizon[1];
        self.globals_buf[82] = sky_horizon[2];
        self.globals_buf[83] = self.surge_radius;

        self.globals_buf[84] = fog_col[0];
        self.globals_buf[85] = fog_col[1];
        self.globals_buf[86] = fog_col[2];
        self.globals_buf[87] = SEA_LEVEL;

        self.globals_buf[88] = sun_sx;
        self.globals_buf[89] = sun_sy;
        self.globals_buf[90] = if sun_vis { 1.0 } else { 0.0 };
        self.globals_buf[91] = self.viewport_w;
        self.globals_buf[92] = self.viewport_h;
        // Storm, Lightning, Mega-Tsunami & Infinite Ocean Streaming Uniforms!
        self.globals_buf[93] = self.storm_intensity;
        self.globals_buf[94] = self.lightning_flash;
        self.globals_buf[95] = self.tsunami_strength;
        self.globals_buf[96] = self.tsunami_pos;
        self.globals_buf[97] = self.tsunami_dir_x;
        self.globals_buf[98] = self.tsunami_dir_z;
        self.globals_buf[99] = self.surge_center_x;
        self.globals_buf[100] = self.surge_center_z;
        // Snap infinite ocean mesh origin to 4m grid around camera -> seamless endless Rainbow Ocean forever!
        self.globals_buf[101] = (self.cam_pos.x / 4.0).floor() * 4.0;
        self.globals_buf[102] = (self.cam_pos.z / 4.0).floor() * 4.0;

        // Pack live water splash ripple rings
        self.ripples_buf.fill(0.0);
        for (i, r) in self.ripples.iter().take(MAX_RIPPLES).enumerate() {
            self.ripples_buf[i * 4 + 0] = r.x;
            self.ripples_buf[i * 4 + 1] = r.z;
            self.ripples_buf[i * 4 + 2] = r.age;
            self.ripples_buf[i * 4 + 3] = r.strength;
        }

        // Pack Dynamic Articulated Unicorns (group=0), Foods (group=1), and Magic Sea Turtles (group=2)!
        self.draw_cmds_buf.clear();
        let draw_buf = &mut self.draw_cmds_buf;
        let push_cmd = |buf: &mut Vec<f32>, m: &Mat4, group: f32, sub_id: f32, v0: f32, v1: f32| {
            buf.extend_from_slice(m);
            buf.push(group);
            buf.push(sub_id);
            buf.push(v0);
            buf.push(v1);
        };

        for (ui, u) in self.unicorns.iter().enumerate() {
            let s = u.scale();
            let surfing = ui == self.active_idx && self.riding_turtle.is_some();
            let stride_amp = if surfing { 0.0 } else { clamp(u.speed_smooth / 6.5, 0.0, 1.35) };
            let bounce = if u.grounded && !surfing { (u.gait_phase * 2.0).sin().abs() * 0.11 * stride_amp } else { 0.0 };
            let stomp_rear = if u.stomp_timer > 0.0 { -(u.stomp_timer / 0.72 * PI).sin() * 0.42 } else { 0.0 };
            let poop_squat = if u.poop_timer > 0.0 { (u.poop_timer / 0.65 * PI).sin() * 0.28 } else { 0.0 };
            let dig_lean = if u.dig_timer > 0.0 { (u.dig_timer / 0.72 * PI).sin() * 0.18 } else { 0.0 };
            let body_roll = if surfing {
                self.riding_turtle.map(|ti| self.turtles[ti].roll).unwrap_or(0.0)
            } else {
                u.gait_phase.sin() * 0.045 * stride_amp
            };
            let base_y = u.pos.y + 0.78 * s + bounce + stomp_rear.abs() * 0.42 - poop_squat * 0.22;

            let root = mat4_trs(u.pos.x, base_y, u.pos.z, u.pitch + stomp_rear + dig_lean - poop_squat, u.yaw, body_roll, s, s, s);
            push_cmd(draw_buf, &root, 0.0, (ui * 8) as f32, u.mesh_version as f32, 0.0);

            let graze_dip = if u.graze_timer > 0.0 { (u.graze_timer * PI).sin().abs() * 0.85 } else if u.dig_timer > 0.0 { (u.dig_timer / 0.72 * PI).sin() * 0.45 } else { 0.0 };
            let head_lift = if u.magic_timer > 0.0 || u.call_timer > 0.0 || surfing { -0.22 } else { 0.0 };
            let head_bob = (u.gait_phase * 2.0 + 0.6).sin() * 0.08 * stride_amp;
            let head_m = mat4_mul(&root, &mat4_trs(0.0, 0.24, 0.44, graze_dip + head_lift + head_bob, 0.0, 0.0, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &head_m, 0.0, (ui * 8 + 1) as f32, u.mesh_version as f32, 0.0);

            let leg_offsets: [(f32, f32, f32, f32); 4] = [
                (-0.22, -0.02,  0.40, 0.0),
                ( 0.22, -0.02,  0.40, PI * 0.85),
                (-0.22, -0.02, -0.44, PI * 1.15),
                ( 0.22, -0.02, -0.44, PI * 1.95),
            ];
            for (li, &(lx, ly, lz, ph)) in leg_offsets.iter().enumerate() {
                let swing = if surfing {
                    if li < 2 { -0.18 } else { 0.16 } // Athletic surfer stance on the Magic Turtle shell!
                } else if u.dig_timer > 0.0 && li < 2 {
                    -0.35 + (u.dig_timer * 18.0 + if li == 0 { 0.0 } else { PI }).sin() * 0.82
                } else if u.stomp_timer > 0.0 && li < 2 {
                    -(u.stomp_timer / 0.72 * PI).sin() * 1.15
                } else if u.grounded {
                    (u.gait_phase + ph).sin() * 0.62 * stride_amp
                } else if li < 2 { -0.58 } else { 0.52 };
                let leg_m = mat4_mul(&root, &mat4_trs(lx, ly, lz, swing, 0.0, 0.0, 1.0, 1.0, 1.0));
                push_cmd(draw_buf, &leg_m, 0.0, (ui * 8 + 2) as f32, u.mesh_version as f32, 0.0);
            }

            let tail_sway_y = (self.time * 2.6 + u.gait_phase).sin() * (0.14 + 0.16 * stride_amp);
            let tail_lift_x = 0.20 + stride_amp * 0.36 + poop_squat * 2.8; // Hilarious proud tail-lift when pooping a block!
            let tail_m = mat4_mul(&root, &mat4_trs(0.0, 0.18, -0.60, tail_lift_x, tail_sway_y, 0.0, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &tail_m, 0.0, (ui * 8 + 3) as f32, u.mesh_version as f32, 0.0);

            if u.pheno.wings != WingAllele::None {
                let flap = if !u.grounded || u.stomp_timer > 0.0 || surfing {
                    u.wing_flap_phase.sin() * 0.55 + 0.30
                } else {
                    u.wing_flap_phase.sin() * (0.08 + 0.22 * stride_amp) + 0.12
                };
                let wl = mat4_mul(&root, &mat4_trs(0.24, 0.24, 0.10, 0.0, -0.20, flap, 1.0, 1.0, 1.0));
                let wr = mat4_mul(&root, &mat4_trs(-0.24, 0.24, 0.10, 0.0, 0.20, -flap, 1.0, 1.0, 1.0));
                push_cmd(draw_buf, &wl, 0.0, (ui * 8 + 4) as f32, u.mesh_version as f32, 0.0);
                push_cmd(draw_buf, &wr, 0.0, (ui * 8 + 5) as f32, u.mesh_version as f32, 0.0);
            }
        }

        // Pack all 3 Articulated Magic Sea Turtles (group = 2.0, sub_id = 0 shell, 1 head, 2 left flipper, 3 right flipper)!
        for t in &self.turtles {
            let root = mat4_trs(t.pos.x, t.pos.y, t.pos.z, t.pitch, t.yaw, t.roll, 1.15, 1.15, 1.15);
            push_cmd(draw_buf, &root, 2.0, 0.0, 0.0, 0.0);

            let head_bob = (t.paddle_phase * 0.7).sin() * 0.12;
            let head_m = mat4_mul(&root, &mat4_trs(0.0, 0.12, 0.94, head_bob, 0.0, 0.0, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &head_m, 2.0, 1.0, 0.0, 0.0);

            let stroke_y = t.paddle_phase.sin() * 0.45;
            let stroke_z = t.paddle_phase.cos() * 0.35;
            let fl_m = mat4_mul(&root, &mat4_trs(0.68, 0.04, 0.36, 0.0, stroke_y, stroke_z, 1.0, 1.0, 1.0));
            let fr_m = mat4_mul(&root, &mat4_trs(-0.68, 0.04, 0.36, 0.0, -stroke_y, -stroke_z, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &fl_m, 2.0, 2.0, 0.0, 0.0);
            push_cmd(draw_buf, &fr_m, 2.0, 3.0, 0.0, 0.0);

            // Rear rudder flippers (scaled down slightly)
            let rl_m = mat4_mul(&root, &mat4_trs(0.50, 0.0, -0.68, 0.0, -0.45 - stroke_y * 0.3, stroke_z * 0.3, 0.55, 0.65, 0.60));
            let rr_m = mat4_mul(&root, &mat4_trs(-0.50, 0.0, -0.68, 0.0, 0.45 + stroke_y * 0.3, -stroke_z * 0.3, 0.55, 0.65, 0.60));
            push_cmd(draw_buf, &rl_m, 2.0, 2.0, 0.0, 0.0);
            push_cmd(draw_buf, &rr_m, 2.0, 3.0, 0.0, 0.0);
        }

        // Pack all visible Micro-Voxel Food items
        for f in &self.foods {
            if f.eaten_timer > 0.0 { continue; }
            let bob = (self.time * 2.2 + f.bob_phase).sin() * 0.05;
            let spin = if f.kind == DietKind::RainbowCereal || f.kind == DietKind::YggdrasilApple {
                f.yaw + self.time * 0.65
            } else {
                f.yaw
            };
            let m = mat4_trs(f.pos.x, f.pos.y + bob, f.pos.z, 0.0, spin, 0.0, 1.38, 1.38, 1.38);
            let sub_id = match f.kind {
                DietKind::CocoaPuffs => 0.0,
                DietKind::RainbowCereal => (1 + (f.color_variant % 6)) as f32,
                DietKind::StarlightMoss => 7.0,
                DietKind::YggdrasilApple => 8.0,
                DietKind::PrismKelp => 9.0,
            };
            push_cmd(draw_buf, &m, 1.0, sub_id, 0.0, 0.0);
        }

        // Pack all visible Micro-Voxel Magic Candies (group = 1.0, sub_id = 10..=13)!
        for c in &self.candies {
            if c.respawn_timer > 0.0 { continue; }
            let bob = (self.time * 3.0 + c.bob_phase).sin() * 0.14;
            let spin = self.time * 1.45 + c.bob_phase;
            let m = mat4_trs(c.pos.x, c.pos.y + bob, c.pos.z, 0.14, spin, 0.0, 1.55, 1.55, 1.55);
            push_cmd(draw_buf, &m, 1.0, c.kind.mesh_sub_id(), 0.0, 0.0);
        }

        // Pack Giant Articulated Cyber-Mecha AI UNICORN FINAL BOSS (group = 3.0, sub_id = 0..=5)!
        if self.ai_boss.active {
            let b = &self.ai_boss;
            let bs = 2.65f32;
            let hover_bob = (self.time * 3.2).sin() * 0.35;
            let recoil = if b.hit_flash > 0.0 { (b.hit_flash * PI * 4.0).sin() * 0.18 } else { 0.0 };
            let root = mat4_trs(b.pos.x, b.pos.y + hover_bob, b.pos.z, b.pitch + recoil, b.yaw, recoil * 0.6, bs, bs, bs);
            push_cmd(draw_buf, &root, 3.0, 0.0, 0.0, 0.0);

            let head_m = mat4_mul(&root, &mat4_trs(0.0, 0.24, 0.44, -0.18 + (self.time * 2.4).sin() * 0.10, 0.0, 0.0, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &head_m, 3.0, 1.0, 0.0, 0.0);

            let leg_offsets: [(f32, f32, f32, f32); 4] = [
                (-0.22, -0.02, 0.40, -0.45),
                ( 0.22, -0.02, 0.40, -0.25),
                (-0.22, -0.02, -0.44, 0.35),
                ( 0.22, -0.02, -0.44, 0.55),
            ];
            for &(lx, ly, lz, base_sw) in &leg_offsets {
                let sw = base_sw + (self.time * 3.5 + lx * 4.0).sin() * 0.18;
                let leg_m = mat4_mul(&root, &mat4_trs(lx, ly, lz, sw, 0.0, 0.0, 1.0, 1.0, 1.0));
                push_cmd(draw_buf, &leg_m, 3.0, 2.0, 0.0, 0.0);
            }

            let tail_m = mat4_mul(&root, &mat4_trs(0.0, 0.18, -0.60, 0.42, (self.time * 3.6).sin() * 0.28, 0.0, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &tail_m, 3.0, 3.0, 0.0, 0.0);

            let flap = b.wing_phase.sin() * 0.58 + 0.22;
            let wl = mat4_mul(&root, &mat4_trs(0.24, 0.24, 0.10, 0.0, -0.20, flap, 1.0, 1.0, 1.0));
            let wr = mat4_mul(&root, &mat4_trs(-0.24, 0.24, 0.10, 0.0, 0.20, -flap, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &wl, 3.0, 4.0, 0.0, 0.0);
            push_cmd(draw_buf, &wr, 3.0, 5.0, 0.0, 0.0);
        }

        // Pack Lumina — Voxely Feminine Tutorial Fairy Guide (group = 4.0, sub_id = 0 body, 1 left wing, 2 right wing)!
        {
            let f = &self.fairy;
            let fs = 1.36f32;
            let tilt_x = (f.bob_phase * 0.8).sin() * 0.08 + 0.06;
            let tilt_z = (f.bob_phase * 0.65).cos() * 0.07;
            let froot = mat4_trs(f.pos.x, f.pos.y, f.pos.z, tilt_x, f.yaw, tilt_z, fs, fs, fs);
            push_cmd(draw_buf, &froot, 4.0, 0.0, 0.0, 0.0);

            let flutter = f.wing_phase.sin() * 0.48;
            let fwl = mat4_mul(&froot, &mat4_trs(0.064, 0.08, -0.07, 0.06, 0.42 + flutter, 0.10, 1.0, 1.0, 1.0));
            let fwr = mat4_mul(&froot, &mat4_trs(-0.064, 0.08, -0.07, 0.06, -(0.42 + flutter), -0.10, 1.0, 1.0, 1.0));
            push_cmd(draw_buf, &fwl, 4.0, 1.0, 0.0, 0.0);
            push_cmd(draw_buf, &fwr, 4.0, 2.0, 0.0, 0.0);
        }

        // Top 16 closest Dynamic Point Lights (AI Boss + Lumina Fairy + Unicorns + Magic Turtles + Castles & World Landmarks)
        let mut cand: Vec<(f32, [f32; 8])> = Vec::with_capacity(96);
        let focus = self.unicorns[self.active_idx].pos;
        let fp = self.fairy.pos;
        cand.push((-150.0, [fp.x, fp.y + 0.35, fp.z, 11.5, 1.0, 0.56, 0.96, 1.85]));
        if self.ai_boss.active {
            let bp = self.ai_boss.pos;
            cand.push((-200.0, [bp.x, bp.y + 2.5, bp.z, 34.0, 0.84, 0.28, 1.0, 3.2]));
            cand.push((-190.0, [bp.x, bp.y + 0.6, bp.z, 24.0, 0.32, 1.0, 0.24, 2.6]));
        }

        for (i, u) in self.unicorns.iter().enumerate() {
            let horn_pos = u.pos.add(Vec3::new(u.yaw.sin() * 0.9, 1.95 * u.scale(), u.yaw.cos() * 0.9));
            let boost: f32 = if u.magic_timer > 0.0 { 2.4 } else if i == self.active_idx { 1.45 } else { 1.0 };
            let col = if u.diet.rainbow_rush_timer > 0.0 {
                rainbow_spectral(self.time * 0.9 + i as f32 * 0.2)
            } else {
                u.pheno.horn_color
            };
            let d = if i == self.active_idx { -100.0 } else { horn_pos.sub(focus).len() };
            cand.push((d, [horn_pos.x, horn_pos.y, horn_pos.z, 9.5 * boost.min(1.8), col[0], col[1], col[2], (1.35 + u.pheno.bioluminescence * 0.8) * boost]));
        }
        for t in &self.turtles {
            let d = t.pos.sub(focus).len();
            cand.push((d, [t.pos.x, t.pos.y + 1.0, t.pos.z, 14.0, 0.30, 0.98, 0.90, 2.0]));
        }
        for l in &self.world.lights {
            let d = l.pos.sub(focus).len();
            cand.push((d, [l.pos.x, l.pos.y, l.pos.z, l.radius, l.color[0], l.color[1], l.color[2], l.intensity]));
        }
        cand.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        self.light_count = cand.len().min(16);
        self.lights_buf.fill(0.0);
        for (i, (_, arr)) in cand.into_iter().take(16).enumerate() {
            self.lights_buf[i * 8..(i + 1) * 8].copy_from_slice(&arr);
        }

        // Pack Instanced Micro-Voxel Particles
        self.particles_buf.clear();
        for p in &self.particles {
            let fade = clamp(p.life / p.max_life.max(0.01), 0.0, 1.0);
            self.particles_buf.extend_from_slice(&[
                p.pos.x, p.pos.y, p.pos.z,
                p.size * (0.4 + 0.6 * fade),
                p.color[0], p.color[1], p.color[2],
                p.emissive * fade,
            ]);
        }
    }

    fn escape_json(s: &str) -> String {
        s.replace('\\', "\\\\").replace('"', "\\\"")
    }

    pub fn rebuild_hud_json(&mut self) {
        let u = &self.unicorns[self.active_idx];
        let biome = self.world.biome_at(u.pos.x, u.pos.y, u.pos.z);

        let mut nearest_partner = String::new();
        let mut partner_dist = 999.0f32;
        for (i, o) in self.unicorns.iter().enumerate() {
            if i == self.active_idx || !o.is_adult() { continue; }
            let d = o.pos.sub(u.pos).len();
            if d < partner_dist {
                partner_dist = d;
                nearest_partner = o.name.clone();
            }
        }

        let mut nearest_food = String::new();
        let mut food_dist = 999.0f32;
        for f in &self.foods {
            if f.eaten_timer > 0.0 { continue; }
            let d = f.pos.sub(u.pos).len();
            if d < food_dist {
                food_dist = d;
                nearest_food = f.kind.label().to_string();
            }
        }

        let mut herd_items = String::new();
        for (i, h) in self.unicorns.iter().enumerate() {
            if i > 0 { herd_items.push(','); }
            let parents = match (&h.genome.parent_a, &h.genome.parent_b) {
                (Some(a), Some(b)) => format!("{} × {}", a, b),
                _ => "Gen-1 Yggdrasil Founder".to_string(),
            };
            let mutation = h.genome.mutation_note.as_deref().unwrap_or("");
            herd_items.push_str(&format!(
                "{{\"idx\":{},\"id\":{},\"name\":\"{}\",\"gen\":{},\"adult\":{},\"maturity\":{:.2},\
\"coatHex\":\"{}\",\"hornHex\":\"{}\",\"coatLabel\":\"{} / {}\",\"pattern\":\"{}\",\"sheen\":\"{}\",\
\"horn\":\"{}\",\"mane\":\"{}\",\"wings\":\"{}\",\"favDiet\":\"{}\",\"domDiet\":\"{}\",\
\"genotype\":\"{}\",\"parents\":\"{}\",\"mutation\":\"{}\",\"aiState\":\"{}\",\
\"speed\":{:.2},\"jump\":{:.2},\"staminaMult\":{:.2},\"magicPow\":{:.2},\
\"shares\":[{:.2},{:.2},{:.2},{:.2},{:.2}],\"buffs\":\"{}\"}}",
                i, h.id, Self::escape_json(&h.name), h.genome.generation, h.is_adult(), h.maturity(),
                h.pheno.coat_hex, h.pheno.horn_hex,
                h.genome.coat[0].label(), h.genome.coat[1].label(),
                h.pheno.pattern.label(), h.pheno.sheen.label(),
                h.pheno.horn.label(), h.pheno.mane.label(), h.pheno.wings.label(),
                h.pheno.favorite_diet.label(), h.diet.dominant_diet().label(),
                Self::escape_json(&h.genome.genotype_summary()),
                Self::escape_json(&parents), Self::escape_json(mutation), Self::escape_json(h.ai_state),
                h.pheno.speed_mult, h.pheno.jump_mult, h.pheno.stamina_mult, h.pheno.magic_power,
                h.diet.shares[0], h.diet.shares[1], h.diet.shares[2], h.diet.shares[3], h.diet.shares[4],
                Self::escape_json(&h.diet.active_buff_label()),
            ));
        }

        let surf_speed = self.riding_turtle.map(|ti| self.turtles[ti].vel.x.hypot(self.turtles[ti].vel.z)).unwrap_or(0.0);

        self.hud_json.clear();
        self.hud_json.push_str(&format!(
            "{{\"activeIdx\":{},\"herdCount\":{},\"totalBred\":{},\"biome\":\"{}\",\"altitude\":{:.1},\
\"posX\":{:.0},\"posZ\":{:.0},\"region\":\"{}\",\"compass\":\"{}\",\
\"waypointActive\":{},\"waypointLabel\":\"{}\",\"waypointX\":{:.0},\"waypointZ\":{:.0},\
\"islandsFound\":{},\"continentFound\":{},\"continentName\":\"{}\",\
\"worldSeed\":{},\"worldTheme\":\"{}\",\"dugVoxels\":{},\"transforms\":{},\"blocksBuilt\":{},\"zoomDist\":{:.1},\
\"buildMat\":\"{}\",\"stockConcrete\":{},\"stockMetal\":{},\"stockRainbow\":{},\
\"stockUranium\":{},\"stockSilicon\":{},\"candiesCollected\":{},\"castleCount\":{},\
\"nuclearStage\":{},\"datacenterStage\":{},\
\"bossActive\":{},\"bossHp\":{:.0},\"bossMaxHp\":{:.0},\"bossPhase\":{},\"bossDefeated\":{},\"bossAttack\":\"{}\",\
\"ridingTurtle\":{},\"surfSpeed\":{:.1},\
\"weather\":\"{}\",\"stormIntensity\":{:.2},\"tsunamiActive\":{},\"tsunamiPos\":{:.0},\"tsunamisSeen\":{},\
\"lighting\":\"{}\",\"camera\":\"{}\",\"dayTime\":{:.2},\
\"energy\":{:.0},\"stamina\":{:.0},\"magic\":{:.0},\"bond\":{:.0},\
\"speed\":{:.1},\"cocoaBuff\":{:.1},\"rainbowBuff\":{:.1},\"yggBuff\":{:.1},\"waveBuff\":{:.1},\"harmony\":{},\
\"surgeActive\":{},\"surgeRadius\":{:.1},\"waveCooldown\":{:.0},\"wavesSeen\":{},\
\"nearestFood\":\"{}\",\"foodDist\":{:.1},\"nearestPartner\":\"{}\",\"partnerDist\":{:.1},\
\"banner\":\"{}\",\"bannerTimer\":{:.1},\
\"perfProfile\":{},\"fairyStep\":{},\"fairyTotal\":7,\"fairyVisible\":{},\
\"fairyTitle\":\"{}\",\"fairyMsg\":\"{}\",\"fairyHint\":\"{}\",\
\"worldVerts\":{},\"worldTris\":{},\"particleCount\":{},\"rippleCount\":{},\
\"herd\":[{}]}}",
            self.active_idx, self.unicorns.len(), self.total_bred, biome.label(), u.pos.y,
            u.pos.x, u.pos.z, Self::escape_json(&self.current_region), Self::escape_json(&self.compass_hint),
            self.waypoint_active, Self::escape_json(&self.waypoint_label), self.waypoint_x, self.waypoint_z,
            self.discovered_islands.len(), self.continent_discovered, Self::escape_json(&self.world.continent.name),
            self.world_seed, Self::escape_json(self.world.theme.label()),
            self.total_dug_voxels, self.total_transforms, self.total_blocks_built, self.cam_dist,
            self.build_mat.label(), self.stock_concrete, self.stock_metal, self.stock_rainbow,
            self.stock_uranium, self.stock_silicon, self.candies_collected, self.world.castles.len(),
            self.nuclear_stage, self.datacenter_stage,
            self.ai_boss.active, self.ai_boss.hp, self.ai_boss.max_hp, self.ai_boss.phase, self.ai_boss.defeated_count,
            Self::escape_json(&self.ai_boss.last_attack),
            self.riding_turtle.is_some(), surf_speed,
            self.weather.label(), self.storm_intensity, self.tsunami_active, self.tsunami_pos, self.total_tsunamis_seen,
            self.lighting_preset.label(), self.camera_mode.label(), self.day_time,
            u.energy, u.stamina, u.magic, u.bond, u.speed_smooth,
            u.diet.cocoa_zoomies_timer, u.diet.rainbow_rush_timer, u.diet.yggdrasil_radiance_timer,
            u.diet.wave_stride_timer, u.diet.harmony_bonus,
            self.surge_active, self.surge_radius, self.wave_cooldown.max(0.0), self.total_waves_seen,
            Self::escape_json(&nearest_food), food_dist,
            Self::escape_json(&nearest_partner), partner_dist,
            Self::escape_json(&self.status_banner), self.status_banner_timer,
            self.perf_profile, self.fairy.step, self.fairy.guide_visible,
            Self::escape_json(&self.fairy.title), Self::escape_json(&self.fairy.message), Self::escape_json(&self.fairy.hint),
            self.world_verts_total, self.world_tris_total, self.particles.len(), self.ripples.len(),
            herd_items,
        ));
    }
}
