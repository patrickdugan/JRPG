//! Full 60 FPS Rust Simulation: Keyboard-driven unicorn locomotion, articulated gait animation,
//! autonomous herd AI, Cocoa Puffs / Rainbow Cereal foraging, diploid breeding, Rainbow Ocean waves,
//! instanced micro-voxel particles, dynamic lighting, and zero-copy GPU command packing.

use crate::diets::{populate_world_foods, DietProfile, FoodItem};
use crate::genetics::{
    breed_genomes, founder_genomes, generate_mythic_name, DietKind, Genome, Phenotype, WingAllele,
};
use crate::math::{
    blend_rgb, clamp, lerp, mat4_look_at, mat4_mul, mat4_ortho, mat4_perspective, mat4_trs,
    project_point, rainbow_spectral, sample_rainbow_wave_height, Mat4, Rng, Vec3, SEA_LEVEL,
};
use crate::mesher::{mesh_world, MeshBuffers};
use crate::voxel_models::{build_food_mesh_bank, build_unicorn_meshes, FoodMeshBank, UnicornMeshes};
use crate::world::{BiomeZone, VoxelWorld};
use std::f32::consts::{PI, TAU};

// Keyboard input bitflags sent from browser keydown/keyup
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
pub const ACT_SELECT_UNICORN_BASE: u32 = 100; // 100 + idx selects specific unicorn from inspector

// Audio event IDs drained by JS Web Audio synthesizer
pub const SFX_EAT_COCOA: u32 = 1;
pub const SFX_EAT_CEREAL: u32 = 2;
pub const SFX_EAT_NATURE: u32 = 3;
pub const SFX_JUMP: u32 = 4;
pub const SFX_HERD_CALL: u32 = 5;
pub const SFX_HORN_MAGIC: u32 = 6;
pub const SFX_BREED_FOAL: u32 = 7;
pub const SFX_RAINBOW_WAVE: u32 = 8;
pub const SFX_HOOF: u32 = 9;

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
    YggdrasilVista = 2,
    OrbitalShowcase = 3,
}

impl CameraMode {
    pub fn next(self) -> Self {
        match self {
            Self::CinematicFollow => Self::ClosePortrait,
            Self::ClosePortrait => Self::YggdrasilVista,
            Self::YggdrasilVista => Self::OrbitalShowcase,
            Self::OrbitalShowcase => Self::CinematicFollow,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::CinematicFollow => "Cinematic Follow",
            Self::ClosePortrait => "Photorealistic Close-Up",
            Self::YggdrasilVista => "Yggdrasil Mountain Vista",
            Self::OrbitalShowcase => "Orbital Showcase",
        }
    }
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
    pub magic_timer: f32,
    pub call_timer: f32,
    pub wing_flap_phase: f32,
    pub age: f32, // Foals start at 0.0 and reach full adult size at 45s (founders start at 99.0)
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

/// Draw command for dynamic micro-voxel meshes (unicorns + foods) packed into linear memory.
/// Stride = 20 floats: [16 floats mat4, mesh_group, sub_id, extra0, extra1]
/// mesh_group: 0 = Unicorn part (sub_id = unicorn_index * 8 + part_idx 0..5)
/// mesh_group: 1 = Food mesh (sub_id = 0 Cocoa, 1..6 RainbowCereal, 7 StarlightMoss, 8 YggApple, 9 PrismKelp)
pub const DRAW_CMD_FLOATS: usize = 20;

/// Packed global frame uniforms in WASM memory (96 floats)
/// Layout documented in `pack_render_globals` & matched identically in `renderer.js`.
pub const GLOBALS_FLOATS: usize = 96;

pub struct Engine {
    pub world: VoxelWorld,
    pub world_mesh: MeshBuffers,
    pub food_meshes: FoodMeshBank,
    pub unicorns: Vec<Unicorn>,
    pub active_idx: usize,
    pub foods: Vec<FoodItem>,
    pub next_food_id: u32,
    pub next_unicorn_id: u32,
    pub particles: Vec<Particle>,
    pub rng: Rng,

    pub time: f32,
    pub day_time: f32, // 0..1 (0.28 = golden morning sunbeams, 0.50 = midday, 0.76 = sunset, 0.96 = aurora midnight)
    pub lighting_preset: LightingPreset,
    pub camera_mode: CameraMode,
    pub cam_yaw: f32,
    pub cam_pitch: f32,
    pub cam_dist: f32,
    pub cam_pos: Vec3,
    pub cam_target: Vec3,
    pub viewport_w: f32,
    pub viewport_h: f32,

    pub keys: u32,
    pub hoof_accum: f32,

    // Rainbow Wave Surge cycle
    pub wave_cooldown: f32,
    pub surge_active: bool,
    pub surge_radius: f32,
    pub surge_strength: f32,
    pub surge_washed_shore: bool,
    pub total_waves_seen: u32,

    pub total_bred: u32,
    pub status_banner: String,
    pub status_banner_timer: f32,

    // GPU-ready flat buffers in WASM linear memory (zero-copy read by WebGL2!)
    pub globals_buf: Vec<f32>,
    pub draw_cmds_buf: Vec<f32>,
    pub lights_buf: Vec<f32>,     // Up to 16 dynamic point lights * 8 floats
    pub light_count: usize,
    pub particles_buf: Vec<f32>,  // Active particles * 8 floats (x,y,z,size,r,g,b,emissive)
    pub audio_events: Vec<u32>,
    pub hud_json: String,
}

impl Engine {
    pub fn new(seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let world = VoxelWorld::generate(seed);
        let world_mesh = mesh_world(&world);
        let food_meshes = build_food_mesh_bank();
        let foods = populate_world_foods(&world, &mut rng);
        let next_food_id = foods.len() as u32 + 1;

        // Spawn our 10 genetically distinct Gen-1 Founder Unicorns across iconic mountain spots!
        // Player starts as "Aurelia Prism" overlooking the Magic Forest, Cocoa Puff Meadow,
        // Rainbow Cereal Glade, Rainbow Ocean, and towering Yggdrasil Mountain!
        let spawn_coords: [(f32, f32, f32); 10] = [
            (0.0, 24.5, PI),          // 0: Aurelia Prism (Player) - facing Yggdrasil mountain & flanked by Cocoa & Rainbow Cereal!
            (-11.0, 17.5, 0.8),       // 1: Cacaopuff Velvet - right in Cocoa Puff Meadow!
            (15.2, 16.0, -0.7),       // 2: Bifrost Surfer - Rainbow Cereal Dew-Glade overlooking Rainbow Ocean!
            (3.5, 6.2, 2.2),          // 3: Yggdras Crown - Summit Crown Sanctuary beneath Yggdrasil's golden veins!
            (-16.0, -10.0, 0.4),      // 4: Nebula Nightshade - Bioluminescent north forest
            (-14.5, 19.5, -1.1),      // 5: Choco Bramble - Cocoa Puff Meadow buddy
            (9.5, 20.5, 2.6),         // 6: Rosaline Glaze - Near Rainbow Cereal & South trail
            (25.5, 11.5, -1.8),       // 7: Tidecrest Opal - Rainbow Beach & surf runner
            (-4.0, 7.5, 1.4),         // 8: Solstice Flare - Summit Sanctuary alicorn
            (4.5, 21.5, -2.5),        // 9: Sylvan Dewdrop - Near player for easy instant breeding/bonding!
        ];

        let mut unicorns = Vec::new();
        for (i, (name, genome)) in founder_genomes().into_iter().enumerate() {
            let pheno = genome.resolve();
            let diet = DietProfile::new(pheno.favorite_diet);
            let (sx, sz, yaw) = spawn_coords[i % spawn_coords.len()];
            let sy = world.query_ground_height(sx, sz, 32.0);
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
                magic_timer: 0.0,
                call_timer: 0.0,
                wing_flap_phase: rng.range(0.0, TAU),
                age: 99.0,
                energy: 92.0,
                stamina: 100.0,
                magic: 100.0,
                bond: 78.0, // Warm initial herd bond so breeding is intuitive right after grazing/calling!
                breed_cooldown: 0.0,
                ai_target: Vec3::new(sx, sy, sz),
                ai_timer: rng.range(1.0, 4.0),
                ai_state: "Exploring Forest",
                mesh_version: 1,
                meshes,
            });
        }

        let start_pos = unicorns[0].pos;
        let mut engine = Self {
            world,
            world_mesh,
            food_meshes,
            unicorns,
            active_idx: 0,
            foods,
            next_food_id,
            next_unicorn_id: 11,
            particles: Vec::with_capacity(2048),
            rng,
            time: 0.0,
            day_time: 0.27, // Crisp Golden Sunbeams streaming through Yggdrasil!
            lighting_preset: LightingPreset::GoldenSunbeams,
            camera_mode: CameraMode::CinematicFollow,
            cam_yaw: 0.14, // South behind Aurelia looking UP at the towering Yggdrasil Mountain & canopy!
            cam_pitch: 0.02,
            cam_dist: 7.4,
            cam_pos: Vec3::new(start_pos.x + 1.05, start_pos.y + 2.45, start_pos.z + 7.2),
            cam_target: start_pos.add(Vec3::new(-0.18, 2.35, -1.6)),
            viewport_w: 1280.0,
            viewport_h: 720.0,
            keys: 0,
            hoof_accum: 0.0,
            wave_cooldown: 16.0,
            surge_active: true, // Start with a dramatic incoming Rainbow Wave greeting the player!
            surge_radius: 56.0,
            surge_strength: 0.92,
            surge_washed_shore: false,
            total_waves_seen: 1,
            total_bred: 0,
            status_banner: "Welcome to Yggdrasil Unicorn Forest — WASD Run • F Eat Cocoa Puffs/Rainbow Cereal • V Rainbow Wave • B Breed".to_string(),
            status_banner_timer: 8.0,
            globals_buf: vec![0.0; GLOBALS_FLOATS],
            draw_cmds_buf: Vec::with_capacity(256 * DRAW_CMD_FLOATS),
            lights_buf: vec![0.0; 16 * 8],
            light_count: 0,
            particles_buf: Vec::with_capacity(2048 * 8),
            audio_events: Vec::with_capacity(32),
            hud_json: String::with_capacity(4096),
        };

        // Seed initial ambient magical forest fireflies & Yggdrasil golden leaves
        for _ in 0..140 {
            engine.spawn_ambient_particle();
        }
        engine.pack_render_frame();
        engine.rebuild_hud_json();
        engine
    }

    pub fn set_viewport(&mut self, w: f32, h: f32) {
        self.viewport_w = w.max(64.0);
        self.viewport_h = h.max(64.0);
    }

    pub fn set_keys(&mut self, mask: u32) {
        self.keys = mask;
    }

    pub fn set_banner(&mut self, msg: impl Into<String>) {
        self.status_banner = msg.into();
        self.status_banner_timer = 5.5;
    }

    pub fn trigger_action(&mut self, action: u32) {
        if action >= ACT_SELECT_UNICORN_BASE {
            let idx = (action - ACT_SELECT_UNICORN_BASE) as usize;
            if idx < self.unicorns.len() {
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
                self.active_idx = (self.active_idx + 1) % self.unicorns.len();
                let u = &self.unicorns[self.active_idx];
                self.set_banner(format!(
                    "Switched to {} — {} • Favors {}",
                    u.name,
                    u.pheno.horn.label(),
                    u.pheno.favorite_diet.label()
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
                self.set_banner(format!("Camera: {}", self.camera_mode.label()));
            }
            _ => {}
        }
    }

    fn action_eat_nearby(&mut self) {
        let p_pos = self.unicorns[self.active_idx].pos;
        let mut best_i = None;
        let mut best_d = 4.6f32;
        for (i, f) in self.foods.iter().enumerate() {
            if f.eaten_timer > 0.0 {
                continue;
            }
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
            // Even in open meadow, player can graze Starlight Forest Moss anywhere on land!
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
            // Rebuild micro-voxel coat mesh periodically to reflect epigenetic Cocoa/Rainbow glaze shift!
            let total: u32 = u.diet.total_eaten.iter().sum();
            if total % 2 == 1 {
                u.rebuild_mesh();
            }
        }

        // Burst of rich micro-voxel crumbs / sugar-glaze sparkles!
        match kind {
            DietKind::CocoaPuffs => {
                if is_player {
                    self.audio_events.push(SFX_EAT_COCOA);
                }
                for _ in 0..24 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.4, 0.0)), [0.36, 0.19, 0.09], 0.35, 0.10, 3.6);
                }
            }
            DietKind::RainbowCereal => {
                if is_player {
                    self.audio_events.push(SFX_EAT_CEREAL);
                }
                for k in 0..28 {
                    let col = rainbow_spectral(k as f32 / 28.0);
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.45, 0.0)), col, 1.9, 0.09, 4.4);
                }
            }
            DietKind::YggdrasilApple => {
                if is_player {
                    self.audio_events.push(SFX_EAT_CEREAL);
                }
                for _ in 0..26 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.5, 0.0)), [1.0, 0.85, 0.32], 2.2, 0.09, 4.2);
                }
            }
            _ => {
                if is_player {
                    self.audio_events.push(SFX_EAT_NATURE);
                }
                for _ in 0..18 {
                    self.spawn_burst_particle(fpos.add(Vec3::new(0.0, 0.4, 0.0)), [0.35, 0.96, 0.84], 1.4, 0.08, 3.0);
                }
            }
        }

        if is_player {
            self.set_banner(msg);
        }
    }

    fn action_drop_food(&mut self, kind: DietKind) {
        let u = &self.unicorns[self.active_idx];
        let spread = self.rng.range(-0.55, 0.55);
        let fx = u.pos.x + u.yaw.sin() * 2.2 + u.yaw.cos() * spread;
        let fz = u.pos.z + u.yaw.cos() * 2.2 - u.yaw.sin() * spread;
        let fy = self.world.query_ground_height(fx, fz, u.pos.y + 1.5);
        let pos = Vec3::new(fx, fy + 0.08, fz);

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

        // Cap dropped foods cleanly so memory stays tight
        if self.foods.len() > 210 {
            if let Some(rm) = self.foods.iter().position(|f| f.player_dropped && f.eaten_timer > 10.0) {
                self.foods.remove(rm);
            }
        }

        // Lure nearby unicorns who love this treat!
        for (i, other) in self.unicorns.iter_mut().enumerate() {
            if i == self.active_idx {
                continue;
            }
            if other.pos.sub(pos).len() < 18.0 {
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
                self.set_banner("Scattered crunchy Cocoa Puffs! Press F to eat or watch the herd gather.");
            }
            DietKind::RainbowCereal => {
                self.audio_events.push(SFX_EAT_CEREAL);
                for k in 0..20 {
                    let col = rainbow_spectral(k as f32 / 20.0);
                    self.spawn_burst_particle(pos.add(Vec3::new(0.0, 0.35, 0.0)), col, 1.8, 0.08, 2.8);
                }
                self.set_banner("Scattered sparkling Rainbow Cereal rings! Press F to trigger Prismatic Sugar-Rush.");
            }
            _ => {}
        }
    }

    fn action_herd_call(&mut self) {
        let p_pos = self.unicorns[self.active_idx].pos;
        let horn_col = self.unicorns[self.active_idx].pheno.horn_color;
        self.unicorns[self.active_idx].call_timer = 1.4;
        self.audio_events.push(SFX_HERD_CALL);

        // Radiant harmonic ring of particles
        for k in 0..36 {
            let a = (k as f32 / 36.0) * TAU;
            let vel = Vec3::new(a.cos() * 5.2, 1.6 + (k % 3) as f32 * 0.4, a.sin() * 5.2);
            let col = blend_rgb(horn_col, rainbow_spectral(k as f32 / 36.0), 0.55);
            self.push_particle(Particle {
                pos: p_pos.add(Vec3::new(0.0, 1.4, 0.0)),
                vel,
                color: col,
                emissive: 2.2,
                size: 0.11,
                life: 1.4,
                max_life: 1.4,
                gravity: -0.6,
            });
        }

        let mut called = 0usize;
        for (i, u) in self.unicorns.iter_mut().enumerate() {
            if i == self.active_idx {
                continue;
            }
            let d = u.pos.sub(p_pos).len();
            if d < 28.0 {
                let ang = (i as f32) * 1.1;
                u.ai_target = p_pos.add(Vec3::new(ang.cos() * 3.4, 0.0, ang.sin() * 3.4));
                u.ai_timer = 9.0;
                u.bond = clamp(u.bond + 18.0, 0.0, 100.0);
                u.ai_state = "Answering Herd Song";
                called += 1;
            }
        }
        self.set_banner(format!(
            "Sang across Yggdrasil! {} unicorns answered & bonded (Press B nearby to breed).",
            called
        ));
    }

    fn action_horn_magic(&mut self) {
        let (p_pos, horn_col, magic, cocoa_active, rainbow_active) = {
            let u = &mut self.unicorns[self.active_idx];
            if u.magic < 15.0 {
                return;
            }
            u.magic = (u.magic - 22.0).max(0.0);
            u.magic_timer = 1.6;
            (
                u.pos,
                u.pheno.horn_color,
                u.pheno.magic_power,
                u.diet.cocoa_zoomies_timer > 0.0,
                u.diet.rainbow_rush_timer > 0.0,
            )
        };
        self.audio_events.push(SFX_HORN_MAGIC);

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

        // Heal & energize nearby herd members!
        for u in &mut self.unicorns {
            if u.pos.sub(p_pos).len() < 15.0 {
                u.energy = clamp(u.energy + 18.0, 0.0, 100.0);
                u.stamina = clamp(u.stamina + 25.0, 0.0, 100.0);
                u.bond = clamp(u.bond + 12.0, 0.0, 100.0);
            }
        }

        let spell_name = if rainbow_active {
            "Prismatic Rainbow-Cereal Nova!"
        } else if cocoa_active {
            "Golden Cocoa-Puff Whirlwind!"
        } else {
            "Yggdrasil Horn Radiance Pulse!"
        };
        self.set_banner(format!("Cast {} Herd energized & bonded.", spell_name));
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

        // Find nearest adult partner within 8.5m
        let mut partner_idx = None;
        let mut best_d = 8.5f32;
        for (i, u) in self.unicorns.iter().enumerate() {
            if i == self.active_idx || !u.is_adult() {
                continue;
            }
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
            + if self.surge_active { 0.22 } else { 0.0 };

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

        let mutation_banner = foal_genome
            .mutation_note
            .clone()
            .map(|m| format!(" ★ {}", m))
            .unwrap_or_default();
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
            magic_timer: 1.5,
            call_timer: 1.2,
            wing_flap_phase: 0.0,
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

        // Sparkling double-helix DNA rainbow burst!
        for k in 0..64 {
            let t = k as f32 / 64.0;
            let a = t * TAU * 3.0;
            let r = 1.4 + t * 1.2;
            let col = rainbow_spectral(t);
            self.push_particle(Particle {
                pos: final_pos.add(Vec3::new(a.cos() * r, 0.4 + t * 2.8, a.sin() * r)),
                vel: Vec3::new(a.cos() * 1.6, 2.2, a.sin() * 1.6),
                color: col,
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
        self.surge_active = true;
        self.surge_radius = 78.0;
        self.surge_strength = 1.0;
        self.surge_washed_shore = false;
        self.wave_cooldown = 44.0;
        self.total_waves_seen += 1;
        self.audio_events.push(SFX_RAINBOW_WAVE);
        if by_player {
            self.set_banner("Summoned a Luminous Rainbow Wave Surge! Watch the prismatic swell wash Rainbow Cereal ashore!");
        } else {
            self.set_banner("A Rainbow Tidal Wave is surging across the Rainbow Ocean toward Yggdrasil!");
        }
    }

    pub fn tick(&mut self, dt_raw: f32) {
        let dt = clamp(dt_raw, 0.001, 0.05);
        self.time += dt;
        self.status_banner_timer = (self.status_banner_timer - dt).max(0.0);

        // 1. Dynamic time-of-day cycle (if enabled)
        if self.lighting_preset == LightingPreset::DynamicCycle {
            self.day_time = (self.day_time + dt * 0.011).rem_euclid(1.0);
        }

        // 2. Rainbow Ocean Wave Surge progression & beach Rainbow Cereal wash-up!
        self.tick_rainbow_waves(dt);

        // 3. Respawn eaten world foods
        for f in &mut self.foods {
            if f.eaten_timer > 0.0 && !f.player_dropped {
                f.eaten_timer = (f.eaten_timer - dt).max(0.0);
            }
        }

        // 4. Update camera orbit from keyboard (Q/E/R/Z)
        let cam_turn_spd = 1.85;
        if self.keys & KEY_CAM_LEFT != 0 {
            self.cam_yaw += cam_turn_spd * dt;
        }
        if self.keys & KEY_CAM_RIGHT != 0 {
            self.cam_yaw -= cam_turn_spd * dt;
        }
        if self.keys & KEY_CAM_UP != 0 {
            self.cam_pitch = clamp(self.cam_pitch + 1.1 * dt, -0.05, 1.15);
        }
        if self.keys & KEY_CAM_DOWN != 0 {
            self.cam_pitch = clamp(self.cam_pitch - 1.1 * dt, -0.05, 1.15);
        }
        if self.camera_mode == CameraMode::OrbitalShowcase {
            self.cam_yaw += 0.24 * dt;
        }

        // 5. Simulate active keyboard-controlled Player Unicorn + Autonomous Herd AI
        self.tick_player_unicorn(dt);
        self.tick_ai_unicorns(dt);

        // 6. Smooth follow camera tracking active unicorn
        self.tick_camera(dt);

        // 7. Update micro-voxel particles (ambient leaves, fireflies, waterfall mist, bursts)
        self.tick_particles(dt);

        // 8. Pack zero-copy GPU buffers for WebGL2!
        self.pack_render_frame();
        self.rebuild_hud_json();
    }

    fn tick_rainbow_waves(&mut self, dt: f32) {
        if self.surge_active {
            self.surge_radius -= dt * 7.8;
            if self.surge_radius < 32.5 && !self.surge_washed_shore {
                self.surge_washed_shore = true;
                // Wave breaks along Yggdrasil's shoreline -> prismatic mist + fresh Rainbow Cereal washed ashore!
                let beach_len = self.world.beach_points.len();
                for i in 0..beach_len {
                    let bp = self.world.beach_points[i];
                    for k in 0..5 {
                        let col = rainbow_spectral((i as f32 * 0.13) + k as f32 * 0.18);
                        self.spawn_burst_particle(bp.add(Vec3::new(0.0, 0.7, 0.0)), col, 2.0, 0.13, 4.5);
                    }
                    // Wash fresh Rainbow Cereal onto beach spots!
                    if i % 3 == 0 && self.foods.len() < 195 {
                        let id = self.next_food_id;
                        self.next_food_id += 1;
                        self.foods.push(FoodItem {
                            id,
                            kind: DietKind::RainbowCereal,
                            pos: bp.add(Vec3::new(self.rng.range(-1.2, 1.2), 0.1, self.rng.range(-1.2, 1.2))),
                            yaw: self.rng.range(0.0, TAU),
                            bob_phase: self.rng.range(0.0, TAU),
                            color_variant: (id % 6) as u8,
                            eaten_timer: 0.0,
                            player_dropped: true,
                        });
                    }
                }
            }
            if self.surge_radius < 22.0 {
                self.surge_strength = (self.surge_strength - dt * 0.55).max(0.0);
                if self.surge_strength <= 0.01 {
                    self.surge_active = false;
                }
            }
        } else {
            self.wave_cooldown -= dt;
            if self.wave_cooldown <= 0.0 {
                self.trigger_rainbow_wave(false);
            }
        }
    }

    fn tick_player_unicorn(&mut self, dt: f32) {
        let idx = self.active_idx;
        let forward_in = (if self.keys & KEY_FORWARD != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_BACK != 0 { 1.0 } else { 0.0 });
        let right_in = (if self.keys & KEY_RIGHT != 0 { 1.0 } else { 0.0 })
            - (if self.keys & KEY_LEFT != 0 { 1.0 } else { 0.0 });
        let sprinting = self.keys & KEY_SPRINT != 0;
        let jumping = self.keys & KEY_JUMP != 0;

        // Camera-relative horizontal movement vectors (so WASD always moves intuitively relative to view!)
        let cam_fwd = Vec3::new(-self.cam_yaw.sin(), 0.0, -self.cam_yaw.cos()).norm();
        let cam_right = Vec3::new(self.cam_yaw.cos(), 0.0, -self.cam_yaw.sin()).norm();
        let move_dir = cam_fwd.scale(forward_in).add(cam_right.scale(right_in));
        let has_move = move_dir.len() > 0.05;

        let mut spawn_hoof_trail = None;
        let mut trigger_jump_sfx = false;
        let mut trigger_hoof_sfx = false;

        {
            let u = &mut self.unicorns[idx];
            u.age += dt;
            u.breed_cooldown = (u.breed_cooldown - dt).max(0.0);
            u.graze_timer = (u.graze_timer - dt).max(0.0);
            u.magic_timer = (u.magic_timer - dt).max(0.0);
            u.call_timer = (u.call_timer - dt).max(0.0);
            u.diet.tick(dt);
            u.magic = clamp(u.magic + dt * 4.5, 0.0, 100.0);
            u.energy = clamp(u.energy - dt * 0.28, 12.0, 100.0);

            // Diet + Genetics speed & stamina modifiers!
            let mut max_speed = 6.8 * u.pheno.speed_mult;
            if u.diet.rainbow_rush_timer > 0.0 {
                max_speed *= 1.32;
            }
            if u.diet.cocoa_zoomies_timer > 0.0 {
                max_speed *= 1.16;
            }
            let in_water = u.pos.y < SEA_LEVEL + 0.35;
            if in_water {
                let water_factor = if u.diet.wave_stride_timer > 0.0 || u.diet.rainbow_rush_timer > 0.0 {
                    1.15
                } else {
                    0.78
                };
                max_speed *= water_factor;
            }

            let can_sprint = sprinting && has_move && u.stamina > 4.0;
            if can_sprint {
                max_speed *= 1.62;
                let drain = if u.diet.cocoa_zoomies_timer > 0.0 { 4.5 } else { 13.5 } / u.pheno.stamina_mult;
                u.stamina = (u.stamina - drain * dt).max(0.0);
            } else {
                let rec = if u.diet.cocoa_zoomies_timer > 0.0 { 28.0 } else { 16.0 } * u.pheno.stamina_mult;
                u.stamina = clamp(u.stamina + rec * dt, 0.0, 100.0);
            }

            if has_move {
                let dir = move_dir.norm();
                let target_yaw = dir.x.atan2(dir.z);
                // Smooth shortest-angle yaw interpolation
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

            // Jump + Wing-Glide / Rainbow-Cereal Sugar Lift!
            if jumping && u.grounded {
                let sugar_lift = if u.diet.rainbow_rush_timer > 0.0 { 1.24 } else { 1.0 };
                u.vel.y = 8.4 * u.pheno.jump_mult * sugar_lift;
                u.grounded = false;
                trigger_jump_sfx = true;
            }

            let mut gravity = 20.5;
            if !u.grounded && jumping && u.vel.y < 0.0 {
                let glide = u.pheno.glide_lift
                    + if u.diet.rainbow_rush_timer > 0.0 { 0.35 } else { 0.0 };
                if glide > 0.05 {
                    gravity *= clamp(1.0 - glide * 0.72, 0.22, 1.0);
                    u.vel.y = u.vel.y.max(-2.6);
                    u.wing_flap_phase += dt * 11.0;
                }
            } else {
                u.wing_flap_phase += dt * (2.5 + u.speed_smooth * 0.65);
            }

            u.vel.y -= gravity * dt;
            let next_x = clamp(u.pos.x + u.vel.x * dt, -38.5, 38.5);
            let next_z = clamp(u.pos.z + u.vel.z * dt, -38.5, 38.5);
            let ground_y = self.world.query_smooth_ground(next_x, next_z, u.pos.y);

            // Prevent walking straight through steep vertical rock walls (> 1.55m jump needed)
            if ground_y - u.pos.y > 1.55 && u.grounded {
                u.vel.x *= -0.2;
                u.vel.z *= -0.2;
            } else {
                u.pos.x = next_x;
                u.pos.z = next_z;
            }

            u.pos.y += u.vel.y * dt;

            // Rainbow Ocean buoyancy so unicorns can swim/wade joyfully out into the Rainbow Waves!
            let wave_y = sample_rainbow_wave_height(
                u.pos.x,
                u.pos.z,
                self.time,
                self.surge_strength,
                self.surge_radius,
            );
            let floor_y = ground_y.max(wave_y - 0.68);
            if u.pos.y <= floor_y {
                u.pos.y = floor_y;
                u.vel.y = 0.0;
                u.grounded = true;
            } else if u.pos.y > floor_y + 0.18 {
                u.grounded = false;
            }

            // Compute terrain slope pitch for realistic uphill/downhill mountain galloping!
            let ahead_h = self.world.query_smooth_ground(
                u.pos.x + u.yaw.sin() * 0.9,
                u.pos.z + u.yaw.cos() * 0.9,
                u.pos.y,
            );
            let target_pitch = if u.grounded {
                clamp((u.pos.y - ahead_h) * 0.48, -0.42, 0.42)
            } else {
                clamp(-u.vel.y * 0.045, -0.38, 0.38)
            };
            u.pitch = lerp(u.pitch, target_pitch, clamp(dt * 8.0, 0.0, 1.0));

            let hspd = u.vel.x.hypot(u.vel.z);
            u.speed_smooth = lerp(u.speed_smooth, hspd, clamp(dt * 10.0, 0.0, 1.0));
            u.gait_phase += dt * (2.2 + u.speed_smooth * 1.45);

            // Hoofbeat SFX & diet-infused hoof spark trails!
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
                    } else if u.pos.y <= wave_y + 0.1 {
                        rainbow_spectral(self.time * 0.9 + 0.4)
                    } else {
                        u.pheno.horn_color
                    };
                    spawn_hoof_trail = Some((u.pos, col, u.diet.rainbow_rush_timer > 0.0));
                }
            }
        }

        if trigger_jump_sfx {
            self.audio_events.push(SFX_JUMP);
        }
        if trigger_hoof_sfx {
            self.audio_events.push(SFX_HOOF);
        }
        if let Some((pos, col, rainbow)) = spawn_hoof_trail {
            if self.rng.chance(0.55) {
                let p = Particle {
                    pos: pos.add(Vec3::new(self.rng.range(-0.3, 0.3), 0.15, self.rng.range(-0.3, 0.3))),
                    vel: Vec3::new(self.rng.range(-0.8, 0.8), self.rng.range(0.6, 1.8), self.rng.range(-0.8, 0.8)),
                    color: col,
                    emissive: if rainbow { 2.1 } else { 1.1 },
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
        let n = self.unicorns.len();
        let mut eat_events: Vec<(usize, usize, DietKind, Vec3)> = Vec::new();

        for i in 0..n {
            if i == self.active_idx {
                continue;
            }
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
                u.magic_timer = (u.magic_timer - dt).max(0.0);
                u.call_timer = (u.call_timer - dt).max(0.0);
                u.diet.tick(dt);
                u.ai_timer -= dt;
                if u.ai_timer <= 0.0 {
                    need_new_target = true;
                }
            }

            if need_new_target {
                // Foals playfully follow the player or nearest adult; adults forage for their favorite diet!
                let chosen_target;
                let mut chosen_state: &'static str = "Wandering Forest";

                if is_foal {
                    let p = self.unicorns[self.active_idx].pos;
                    let a = self.rng.range(0.0, TAU);
                    chosen_target = p.add(Vec3::new(a.cos() * 3.8, 0.0, a.sin() * 3.8));
                    chosen_state = "Playfully Following Herd";
                } else {
                    // Look for available preferred food (Cocoa Puffs, Rainbow Cereal, etc.)
                    let mut best_food = None;
                    let mut best_score = -999.0f32;
                    for f in &self.foods {
                        if f.eaten_timer > 0.0 {
                            continue;
                        }
                        let dist = f.pos.sub(cur_pos).len();
                        let pref = if f.kind == fav {
                            22.0
                        } else if f.kind == sec {
                            12.0
                        } else {
                            2.0
                        };
                        let score = pref - dist * 0.65 + self.rng.range(-4.0, 4.0);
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
                        let r = self.rng.range(8.0, 29.0);
                        chosen_target = Vec3::new(a.cos() * r, 0.0, a.sin() * r);
                    }
                }

                let u = &mut self.unicorns[i];
                u.ai_target = chosen_target;
                u.ai_state = chosen_state;
                u.ai_timer = self.rng.range(5.5, 11.5);
            }

            // Steer AI unicorn smoothly toward its target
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

                    let spd = if dist > 10.0 || self.surge_active { 5.4 } else { 3.4 } * u.pheno.speed_mult;
                    u.vel.x = lerp(u.vel.x, dir.x * spd, clamp(dt * 5.0, 0.0, 1.0));
                    u.vel.z = lerp(u.vel.z, dir.z * spd, clamp(dt * 5.0, 0.0, 1.0));
                } else {
                    u.vel.x = lerp(u.vel.x, 0.0, clamp(dt * 6.0, 0.0, 1.0));
                    u.vel.z = lerp(u.vel.z, 0.0, clamp(dt * 6.0, 0.0, 1.0));
                    close_to_food = true;
                }

                let nx = clamp(u.pos.x + u.vel.x * dt, -36.5, 36.5);
                let nz = clamp(u.pos.z + u.vel.z * dt, -36.5, 36.5);
                let gy = self.world.query_smooth_ground(nx, nz, u.pos.y);
                if (gy - u.pos.y).abs() < 1.8 {
                    u.pos.x = nx;
                    u.pos.z = nz;
                    let wave_y = sample_rainbow_wave_height(nx, nz, self.time, self.surge_strength, self.surge_radius);
                    u.pos.y = lerp(u.pos.y, gy.max(wave_y - 0.65), clamp(dt * 12.0, 0.0, 1.0));
                } else {
                    u.ai_timer = 0.0; // Pick a gentler route
                }

                let ahead_h = self.world.query_smooth_ground(
                    u.pos.x + u.yaw.sin() * 0.9,
                    u.pos.z + u.yaw.cos() * 0.9,
                    u.pos.y,
                );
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

        for (uidx, fi, kind, fpos) in eat_events {
            if self.foods[fi].eaten_timer <= 0.0 {
                self.foods[fi].eaten_timer = if self.foods[fi].player_dropped { 9999.0 } else { 28.0 };
                self.consume_food_for_unicorn(uidx, kind, fpos, false);
            }
        }
    }

    fn tick_camera(&mut self, dt: f32) {
        let u = &self.unicorns[self.active_idx];

        let (desired_pos, look_at) = match self.camera_mode {
            CameraMode::YggdrasilVista => {
                // Sweeping unobstructed scenic vantage over the Rainbow Ocean framing the entire
                // Yggdrasil Mountain, Magic Forest, and surging Rainbow Waves!
                let orbit = self.cam_yaw + 0.35;
                let dist = 48.0;
                let eye = Vec3::new(orbit.sin() * dist, 23.5, orbit.cos() * dist);
                let target = Vec3::new(0.0, 14.5, 0.0);
                (eye, target)
            }
            CameraMode::OrbitalShowcase => {
                let look = u.pos.add(Vec3::new(0.0, 1.8, 0.0));
                let dist = 10.5;
                let pitch = 0.26f32;
                let cp = pitch.cos();
                let raw_eye = Vec3::new(
                    look.x + self.cam_yaw.sin() * cp * dist,
                    look.y + pitch.sin() * dist + 0.8,
                    look.z + self.cam_yaw.cos() * cp * dist,
                );
                let hit = self.world.raycast_camera_hit(look, raw_eye);
                let eye = look.add(raw_eye.sub(look).scale(hit));
                (eye, look)
            }
            CameraMode::ClosePortrait => {
                let look = u.pos.add(Vec3::new(0.0, 1.25, 0.0));
                let dist = 3.85;
                let pitch = 0.14f32;
                let cp = pitch.cos();
                // Front-3/4 portrait angle showing horn, eyes, wings, and nearby Cocoa Puffs / Rainbow Cereal!
                let portrait_yaw = self.cam_yaw;
                let raw_eye = Vec3::new(
                    look.x + portrait_yaw.sin() * cp * dist,
                    look.y + pitch.sin() * dist + 0.35,
                    look.z + portrait_yaw.cos() * cp * dist,
                );
                let hit = self.world.raycast_camera_hit(look, raw_eye);
                let eye = look.add(raw_eye.sub(look).scale(hit));
                (eye, look)
            }
            CameraMode::CinematicFollow => {
                // Slightly raised look-ahead so Yggdrasil's golden trunk & canopy soar right above the unicorn!
                let look = u.pos.add(Vec3::new(
                    -self.cam_yaw.sin() * 1.6,
                    2.30,
                    -self.cam_yaw.cos() * 1.6,
                ));
                let dist = 7.4;
                let pitch = clamp(self.cam_pitch, -0.06, 0.85);
                let cp = pitch.cos();
                let raw_eye = Vec3::new(
                    look.x + self.cam_yaw.sin() * cp * dist,
                    look.y + pitch.sin() * dist + 0.15,
                    look.z + self.cam_yaw.cos() * cp * dist,
                );
                // True 3D Voxel Spring-Arm Collision: never clip into cliffs or hide behind foliage cubes!
                let hit = self.world.raycast_camera_hit(look, raw_eye);
                let eye = look.add(raw_eye.sub(look).scale(hit));
                (eye, look)
            }
        };

        // Keep camera safely above walkable terrain & ocean surface
        let cam_ground = self.world.query_ground_height(desired_pos.x, desired_pos.z, desired_pos.y + 3.0);
        let safe_y = desired_pos.y.max(cam_ground + 0.85).max(SEA_LEVEL + 1.1);
        let safe_pos = Vec3::new(desired_pos.x, safe_y, desired_pos.z);

        let smooth = if self.camera_mode == CameraMode::YggdrasilVista { 5.5 } else { 9.5 };
        self.cam_pos = Vec3::new(
            lerp(self.cam_pos.x, safe_pos.x, clamp(dt * smooth, 0.0, 1.0)),
            lerp(self.cam_pos.y, safe_pos.y, clamp(dt * smooth, 0.0, 1.0)),
            lerp(self.cam_pos.z, safe_pos.z, clamp(dt * smooth, 0.0, 1.0)),
        );
        self.cam_target = Vec3::new(
            lerp(self.cam_target.x, look_at.x, clamp(dt * 11.0, 0.0, 1.0)),
            lerp(self.cam_target.y, look_at.y, clamp(dt * 11.0, 0.0, 1.0)),
            lerp(self.cam_target.z, look_at.z, clamp(dt * 11.0, 0.0, 1.0)),
        );
    }

    fn push_particle(&mut self, p: Particle) {
        if self.particles.len() < 2400 {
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
        let roll = self.rng.next_f32();
        if roll < 0.45 {
            // Drifting golden/aurora Yggdrasil leaves descending from the World-Tree canopy!
            let a = self.rng.range(0.0, TAU);
            let r = self.rng.range(2.0, 19.0);
            let col = if self.rng.chance(0.55) {
                [0.42, 0.98, 0.80]
            } else {
                [1.0, 0.86, 0.34]
            };
            let p = Particle {
                pos: Vec3::new(a.cos() * r, self.rng.range(24.0, 40.0), a.sin() * r),
                vel: Vec3::new(self.rng.range(-0.6, 0.6), self.rng.range(-1.2, -0.5), self.rng.range(-0.6, 0.6)),
                color: col,
                emissive: 1.65,
                size: 0.085,
                life: self.rng.range(4.0, 8.0),
                max_life: 8.0,
                gravity: -0.05,
            };
            self.push_particle(p);
        } else if roll < 0.78 {
            // Forest bioluminescent fireflies / magic spores
            let a = self.rng.range(0.0, TAU);
            let r = self.rng.range(8.0, 29.0);
            let wx = a.cos() * r;
            let wz = a.sin() * r;
            let wy = self.world.query_ground_height(wx, wz, 26.0) + self.rng.range(0.6, 4.2);
            let col = rainbow_spectral(self.rng.next_f32());
            let p = Particle {
                pos: Vec3::new(wx, wy, wz),
                vel: Vec3::new(self.rng.range(-0.4, 0.4), self.rng.range(-0.15, 0.35), self.rng.range(-0.4, 0.4)),
                color: col,
                emissive: 2.1,
                size: 0.065,
                life: self.rng.range(3.0, 6.5),
                max_life: 6.5,
                gravity: 0.0,
            };
            self.push_particle(p);
        } else {
            // Prismatic waterfall mist particles along the eastern cascade!
            let t = self.rng.next_f32();
            let wx = lerp(11.0, 22.8, t) + self.rng.range(-1.0, 1.0);
            let wz = 0.5 + (t * PI * 1.5).sin() * 1.4 + self.rng.range(-1.0, 1.0);
            let wy = self.world.query_ground_height(wx, wz, 25.0) + self.rng.range(0.2, 1.6);
            let p = Particle {
                pos: Vec3::new(wx, wy, wz),
                vel: Vec3::new(self.rng.range(0.3, 1.2), self.rng.range(0.4, 1.4), self.rng.range(-0.4, 0.4)),
                color: rainbow_spectral(t * 1.5 + self.time * 0.2),
                emissive: 1.4,
                size: 0.11,
                life: self.rng.range(1.2, 2.4),
                max_life: 2.4,
                gravity: -0.6,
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
        // Maintain lush living ambient particle atmosphere
        for _ in 0..4 {
            if self.particles.len() < 320 {
                self.spawn_ambient_particle();
            }
        }
    }

    fn compute_sun_and_sky(&self) -> (Vec3, [f32; 3], [f32; 3], [f32; 3], [f32; 3], f32) {
        // day_time in 0..1 -> sun arcs behind & around Yggdrasil (-Z north-east at golden hour!)
        // so volumetric crepuscular god-rays pour straight through Yggdrasil's canopy onto the player!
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

        let sun_col = if night_factor > 0.5 {
            [0.44, 0.66, 1.0] // Moonlit silver-azure key light
        } else {
            blend_rgb(
                blend_rgb([1.0, 0.96, 0.88], [1.0, 0.54, 0.24], sunset_factor * 0.85),
                [0.46, 0.68, 1.0],
                night_factor,
            )
        };
        let sky_zenith = blend_rgb(
            blend_rgb([0.12, 0.40, 0.88], [0.28, 0.15, 0.50], sunset_factor * 0.80),
            [0.03, 0.05, 0.14],
            night_factor,
        );
        let sky_horizon = blend_rgb(
            blend_rgb([0.62, 0.84, 0.98], [1.0, 0.56, 0.40], sunset_factor * 0.90),
            [0.09, 0.18, 0.30],
            night_factor,
        );
        let fog_col = blend_rgb(sky_horizon, [0.76, 0.86, 0.96], day_factor * 0.25);

        (sun_dir, sun_col, sky_zenith, sky_horizon, fog_col, night_factor)
    }

    pub fn pack_render_frame(&mut self) {
        let aspect = self.viewport_w / self.viewport_h.max(1.0);
        let proj = mat4_perspective(52.0_f32.to_radians(), aspect, 0.25, 260.0);
        let view = mat4_look_at(self.cam_pos, self.cam_target, Vec3::new(0.0, 1.0, 0.0));
        let view_proj = mat4_mul(&proj, &view);

        let (sun_dir, sun_col, sky_zenith, sky_horizon, fog_col, night_factor) = self.compute_sun_and_sky();

        // Tighter shadow camera around the Yggdrasil mountain & unicorn forest for crisp cast shadows!
        let shadow_eye = sun_dir.scale(66.0).add(Vec3::new(0.0, 12.0, 0.0));
        let shadow_view = mat4_look_at(shadow_eye, Vec3::new(0.0, 10.0, 4.0), Vec3::new(0.0, 1.0, 0.0));
        let shadow_proj = mat4_ortho(-38.0, 38.0, -38.0, 38.0, 12.0, 130.0);
        let light_vp = mat4_mul(&shadow_proj, &shadow_view);

        let sun_world = self.cam_pos.add(sun_dir.scale(160.0));
        let (sun_sx, sun_sy, sun_vis) = project_point(sun_world, &view_proj);

        // Pack `globals_buf` (96 floats)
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

        // Pack Dynamic Articulated Unicorn + Micro-Voxel Food Draw Commands!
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
            let stride_amp = clamp(u.speed_smooth / 6.5, 0.0, 1.35);
            let bounce = if u.grounded {
                (u.gait_phase * 2.0).sin().abs() * 0.11 * stride_amp
            } else {
                0.08
            };
            let body_roll = u.gait_phase.sin() * 0.045 * stride_amp;
            let base_y = u.pos.y + 0.78 * s + bounce;

            // Root transform for the unicorn's torso
            let root = mat4_trs(u.pos.x, base_y, u.pos.z, u.pitch, u.yaw, body_roll, s, s, s);
            push_cmd(draw_buf, &root, 0.0, (ui * 8) as f32, u.mesh_version as f32, 0.0);

            // Articulated Neck + Head + Genetic Horn
            let graze_dip = if u.graze_timer > 0.0 {
                (u.graze_timer * PI).sin().abs() * 0.85
            } else {
                0.0
            };
            let head_lift = if u.magic_timer > 0.0 || u.call_timer > 0.0 { -0.26 } else { 0.0 };
            let head_bob = (u.gait_phase * 2.0 + 0.6).sin() * 0.08 * stride_amp;
            let head_local = mat4_trs(0.0, 0.24, 0.44, graze_dip + head_lift + head_bob, 0.0, 0.0, 1.0, 1.0, 1.0);
            let head_m = mat4_mul(&root, &head_local);
            push_cmd(draw_buf, &head_m, 0.0, (ui * 8 + 1) as f32, u.mesh_version as f32, 0.0);

            // 4 Articulated Legs (authentic 4-beat walk / gallop phase offsets + jump tuck!)
            let leg_offsets: [(f32, f32, f32, f32); 4] = [
                (-0.22, -0.02,  0.40, 0.0),         // Front-Left
                ( 0.22, -0.02,  0.40, PI * 0.85),   // Front-Right
                (-0.22, -0.02, -0.44, PI * 1.15),   // Back-Left
                ( 0.22, -0.02, -0.44, PI * 1.95),   // Back-Right
            ];
            for (li, &(lx, ly, lz, ph)) in leg_offsets.iter().enumerate() {
                let swing = if u.grounded {
                    (u.gait_phase + ph).sin() * 0.62 * stride_amp
                } else {
                    if li < 2 { -0.58 } else { 0.52 }
                };
                let leg_local = mat4_trs(lx, ly, lz, swing, 0.0, 0.0, 1.0, 1.0, 1.0);
                let leg_m = mat4_mul(&root, &leg_local);
                push_cmd(draw_buf, &leg_m, 0.0, (ui * 8 + 2) as f32, u.mesh_version as f32, 0.0);
            }

            // Flowing Articulated Tail
            let tail_sway_y = (self.time * 2.6 + u.gait_phase).sin() * (0.14 + 0.16 * stride_amp);
            let tail_lift_x = 0.20 + stride_amp * 0.36;
            let tail_local = mat4_trs(0.0, 0.18, -0.60, tail_lift_x, tail_sway_y, 0.0, 1.0, 1.0, 1.0);
            let tail_m = mat4_mul(&root, &tail_local);
            push_cmd(draw_buf, &tail_m, 0.0, (ui * 8 + 3) as f32, u.mesh_version as f32, 0.0);

            // Articulated Genetic Wings (Left + Right) when present!
            if u.pheno.wings != WingAllele::None {
                let flap = if !u.grounded {
                    u.wing_flap_phase.sin() * 0.72 + 0.25
                } else {
                    u.wing_flap_phase.sin() * (0.08 + 0.22 * stride_amp) + 0.12
                };
                let wl = mat4_mul(&root, &mat4_trs(0.24, 0.24, 0.10, 0.0, -0.20, flap, 1.0, 1.0, 1.0));
                let wr = mat4_mul(&root, &mat4_trs(-0.24, 0.24, 0.10, 0.0, 0.20, -flap, 1.0, 1.0, 1.0));
                push_cmd(draw_buf, &wl, 0.0, (ui * 8 + 4) as f32, u.mesh_version as f32, 0.0);
                push_cmd(draw_buf, &wr, 0.0, (ui * 8 + 5) as f32, u.mesh_version as f32, 0.0);
            }
        }

        // Pack all visible Micro-Voxel Food items (Cocoa Puffs, Rainbow Cereal rings, etc.)
        for f in &self.foods {
            if f.eaten_timer > 0.0 {
                continue;
            }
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

        // Pack top 16 closest Dynamic Point Lights (Player horn + nearby herd horns + Yggdrasil + mushrooms!)
        let mut cand: Vec<(f32, [f32; 8])> = Vec::with_capacity(48);
        let focus = self.unicorns[self.active_idx].pos;

        // Unicorn Horn Point Lights!
        for (i, u) in self.unicorns.iter().enumerate() {
            let horn_pos = u.pos.add(Vec3::new(u.yaw.sin() * 0.9, 1.95 * u.scale(), u.yaw.cos() * 0.9));
            let boost: f32 = if u.magic_timer > 0.0 { 2.4 } else if i == self.active_idx { 1.45 } else { 1.0 };
            let col = if u.diet.rainbow_rush_timer > 0.0 {
                rainbow_spectral(self.time * 0.9 + i as f32 * 0.2)
            } else {
                u.pheno.horn_color
            };
            let d = if i == self.active_idx { -100.0 } else { horn_pos.sub(focus).len() };
            cand.push((
                d,
                [
                    horn_pos.x, horn_pos.y, horn_pos.z,
                    9.5 * boost.min(1.8),
                    col[0], col[1], col[2],
                    (1.35 + u.pheno.bioluminescence * 0.8) * boost,
                ],
            ));
        }

        // World landmark point lights (Yggdrasil Heart, Sap Veins, Crystals, Shrooms, Cereal Bowls, Cocoa Grove)
        for l in &self.world.lights {
            let d = l.pos.sub(focus).len();
            cand.push((
                d,
                [l.pos.x, l.pos.y, l.pos.z, l.radius, l.color[0], l.color[1], l.color[2], l.intensity],
            ));
        }
        cand.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        self.light_count = cand.len().min(16);
        self.lights_buf.fill(0.0);
        for (i, (_, arr)) in cand.into_iter().take(16).enumerate() {
            self.lights_buf[i * 8..(i + 1) * 8].copy_from_slice(&arr);
        }

        // Pack Instanced Micro-Voxel Particles (8 floats/particle: x,y,z,size,r,g,b,emissive)
        self.particles_buf.clear();
        for p in &self.particles {
            let fade = clamp(p.life / p.max_life.max(0.01), 0.0, 1.0);
            self.particles_buf.extend_from_slice(&[
                p.pos.x,
                p.pos.y,
                p.pos.z,
                p.size * (0.4 + 0.6 * fade),
                p.color[0],
                p.color[1],
                p.color[2],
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

        // Find nearest partner for breeding indicator & nearest food hint
        let mut nearest_partner = String::new();
        let mut partner_dist = 999.0f32;
        for (i, o) in self.unicorns.iter().enumerate() {
            if i == self.active_idx || !o.is_adult() {
                continue;
            }
            let d = o.pos.sub(u.pos).len();
            if d < partner_dist {
                partner_dist = d;
                nearest_partner = o.name.clone();
            }
        }

        let mut nearest_food = String::new();
        let mut food_dist = 999.0f32;
        for f in &self.foods {
            if f.eaten_timer > 0.0 {
                continue;
            }
            let d = f.pos.sub(u.pos).len();
            if d < food_dist {
                food_dist = d;
                nearest_food = f.kind.label().to_string();
            }
        }

        let mut herd_items = String::new();
        for (i, h) in self.unicorns.iter().enumerate() {
            if i > 0 {
                herd_items.push(',');
            }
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
                i,
                h.id,
                Self::escape_json(&h.name),
                h.genome.generation,
                h.is_adult(),
                h.maturity(),
                h.pheno.coat_hex,
                h.pheno.horn_hex,
                h.genome.coat[0].label(),
                h.genome.coat[1].label(),
                h.pheno.pattern.label(),
                h.pheno.sheen.label(),
                h.pheno.horn.label(),
                h.pheno.mane.label(),
                h.pheno.wings.label(),
                h.pheno.favorite_diet.label(),
                h.diet.dominant_diet().label(),
                Self::escape_json(&h.genome.genotype_summary()),
                Self::escape_json(&parents),
                Self::escape_json(mutation),
                Self::escape_json(h.ai_state),
                h.pheno.speed_mult,
                h.pheno.jump_mult,
                h.pheno.stamina_mult,
                h.pheno.magic_power,
                h.diet.shares[0],
                h.diet.shares[1],
                h.diet.shares[2],
                h.diet.shares[3],
                h.diet.shares[4],
                Self::escape_json(&h.diet.active_buff_label()),
            ));
        }

        self.hud_json.clear();
        self.hud_json.push_str(&format!(
            "{{\"activeIdx\":{},\"herdCount\":{},\"totalBred\":{},\"biome\":\"{}\",\"altitude\":{:.1},\
\"lighting\":\"{}\",\"camera\":\"{}\",\"dayTime\":{:.2},\
\"energy\":{:.0},\"stamina\":{:.0},\"magic\":{:.0},\"bond\":{:.0},\
\"speed\":{:.1},\"cocoaBuff\":{:.1},\"rainbowBuff\":{:.1},\"yggBuff\":{:.1},\"waveBuff\":{:.1},\"harmony\":{},\
\"surgeActive\":{},\"surgeRadius\":{:.1},\"waveCooldown\":{:.0},\"wavesSeen\":{},\
\"nearestFood\":\"{}\",\"foodDist\":{:.1},\"nearestPartner\":\"{}\",\"partnerDist\":{:.1},\
\"banner\":\"{}\",\"bannerTimer\":{:.1},\
\"worldVerts\":{},\"worldTris\":{},\"particleCount\":{},\
\"herd\":[{}]}}",
            self.active_idx,
            self.unicorns.len(),
            self.total_bred,
            biome.label(),
            u.pos.y,
            self.lighting_preset.label(),
            self.camera_mode.label(),
            self.day_time,
            u.energy,
            u.stamina,
            u.magic,
            u.bond,
            u.speed_smooth,
            u.diet.cocoa_zoomies_timer,
            u.diet.rainbow_rush_timer,
            u.diet.yggdrasil_radiance_timer,
            u.diet.wave_stride_timer,
            u.diet.harmony_bonus,
            self.surge_active,
            self.surge_radius,
            self.wave_cooldown.max(0.0),
            self.total_waves_seen,
            Self::escape_json(&nearest_food),
            food_dist,
            Self::escape_json(&nearest_partner),
            partner_dist,
            Self::escape_json(&self.status_banner),
            self.status_banner_timer,
            self.world_mesh.vertices.len(),
            self.world_mesh.indices.len() / 3,
            self.particles.len(),
            herd_items,
        ));
    }
}
