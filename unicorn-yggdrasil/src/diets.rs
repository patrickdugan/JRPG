//! Diets & Metabolic System: Cocoa Puffs, Rainbow Cereal, Starlight Moss,
//! Yggdrasil Golden Apples, and Prism Kelp.

use crate::genetics::DietKind;
use crate::math::{clamp, Rng, Vec3};
use crate::world::VoxelWorld;

#[derive(Clone, Debug)]
pub struct FoodItem {
    pub id: u32,
    pub kind: DietKind,
    pub pos: Vec3,
    pub yaw: f32,
    pub bob_phase: f32,
    pub color_variant: u8, // For Rainbow Cereal ring color variety!
    pub eaten_timer: f32,  // > 0 means waiting to respawn (0 = available now)
    pub player_dropped: bool,
}

#[derive(Clone, Debug)]
pub struct DietProfile {
    pub shares: [f32; DietKind::COUNT], // Normalized rolling shares (sum = 1.0)
    pub total_eaten: [u32; DietKind::COUNT],
    pub cocoa_zoomies_timer: f32,       // Stamina & bouncy endurance buff from Cocoa Puffs
    pub rainbow_rush_timer: f32,        // Prismatic speed, air-lift & rainbow trail from Rainbow Cereal
    pub yggdrasil_radiance_timer: f32,  // Golden glow & mutation boost from Yggdrasil Golden Apples
    pub wave_stride_timer: f32,         // Aquatic surf speed from Prism Kelp
    pub harmony_bonus: bool,            // True when eating >= 3 distinct diets!
}

impl DietProfile {
    pub fn new(favorite: DietKind) -> Self {
        let mut shares = [0.10; DietKind::COUNT];
        shares[favorite as usize] = 0.60;
        Self {
            shares,
            total_eaten: [0; DietKind::COUNT],
            cocoa_zoomies_timer: 0.0,
            rainbow_rush_timer: 0.0,
            yggdrasil_radiance_timer: 0.0,
            wave_stride_timer: 0.0,
            harmony_bonus: false,
        }
    }

    pub fn tick(&mut self, dt: f32) {
        self.cocoa_zoomies_timer = (self.cocoa_zoomies_timer - dt).max(0.0);
        self.rainbow_rush_timer = (self.rainbow_rush_timer - dt).max(0.0);
        self.yggdrasil_radiance_timer = (self.yggdrasil_radiance_timer - dt).max(0.0);
        self.wave_stride_timer = (self.wave_stride_timer - dt).max(0.0);
    }

    /// Consumes a food item and updates rolling diet shares, active buffs, and returns
    /// `(energy_gain, stamina_gain, magic_gain, bond_gain, flavor_message)`.
    pub fn consume(
        &mut self,
        kind: DietKind,
        favorite: DietKind,
        secondary: DietKind,
    ) -> (f32, f32, f32, f32, &'static str) {
        let idx = kind as usize;
        self.total_eaten[idx] += 1;

        // Exponential moving blend into diet composition
        for i in 0..DietKind::COUNT {
            self.shares[i] *= 0.78;
        }
        self.shares[idx] += 0.22;
        let sum: f32 = self.shares.iter().sum();
        if sum > 1e-5 {
            for s in &mut self.shares {
                *s /= sum;
            }
        }

        // Check Harmony Diet (at least 3 different diets each >= 12% share)
        let diverse = self.shares.iter().filter(|&&s| s >= 0.12).count();
        self.harmony_bonus = diverse >= 3;

        let aff_mult = if kind == favorite {
            1.45
        } else if kind == secondary {
            1.20
        } else {
            1.0
        };

        match kind {
            DietKind::CocoaPuffs => {
                self.cocoa_zoomies_timer = clamp(self.cocoa_zoomies_timer + 18.0 * aff_mult, 0.0, 45.0);
                (
                    26.0 * aff_mult,
                    48.0 * aff_mult,
                    10.0,
                    18.0 * aff_mult,
                    "Crunched Cocoa Puffs! Cocoa Zoomies stamina surge!",
                )
            }
            DietKind::RainbowCereal => {
                self.rainbow_rush_timer = clamp(self.rainbow_rush_timer + 16.0 * aff_mult, 0.0, 40.0);
                (
                    24.0 * aff_mult,
                    32.0 * aff_mult,
                    34.0 * aff_mult,
                    16.0 * aff_mult,
                    "Ate Rainbow Cereal rings! Prismatic Sugar-Rush active!",
                )
            }
            DietKind::StarlightMoss => (
                32.0 * aff_mult,
                22.0,
                30.0 * aff_mult,
                14.0,
                "Grazed Starlight Moss! Calm bioluminescence restored.",
            ),
            DietKind::YggdrasilApple => {
                self.yggdrasil_radiance_timer = clamp(self.yggdrasil_radiance_timer + 30.0 * aff_mult, 0.0, 60.0);
                (
                    42.0 * aff_mult,
                    38.0 * aff_mult,
                    45.0 * aff_mult,
                    28.0 * aff_mult,
                    "Ate Yggdrasil Golden Apple! Rare genetic radiance awakened!",
                )
            }
            DietKind::PrismKelp => {
                self.wave_stride_timer = clamp(self.wave_stride_timer + 22.0 * aff_mult, 0.0, 45.0);
                (
                    22.0 * aff_mult,
                    34.0 * aff_mult,
                    22.0 * aff_mult,
                    15.0,
                    "Ate Prism Kelp! Rainbow Wave-Stride agility boosted!",
                )
            }
        }
    }

    pub fn dominant_diet(&self) -> DietKind {
        let mut best_i = 0;
        let mut best_v = -1.0;
        for (i, &v) in self.shares.iter().enumerate() {
            if v > best_v {
                best_v = v;
                best_i = i;
            }
        }
        DietKind::from_usize(best_i)
    }

    pub fn mutation_bonus(&self) -> f32 {
        let mut bonus = 0.0;
        if self.yggdrasil_radiance_timer > 0.0 {
            bonus += 0.35;
        }
        if self.rainbow_rush_timer > 0.0 {
            bonus += 0.18;
        }
        if self.harmony_bonus {
            bonus += 0.15;
        }
        bonus
    }

    pub fn active_buff_label(&self) -> String {
        let mut parts: Vec<&str> = Vec::new();
        if self.cocoa_zoomies_timer > 0.0 {
            parts.push("Cocoa Zoomies");
        }
        if self.rainbow_rush_timer > 0.0 {
            parts.push("Rainbow Sugar-Rush");
        }
        if self.yggdrasil_radiance_timer > 0.0 {
            parts.push("Yggdrasil Radiance");
        }
        if self.wave_stride_timer > 0.0 {
            parts.push("Wave-Stride");
        }
        if self.harmony_bonus {
            parts.push("Harmony Diet");
        }
        if parts.is_empty() {
            "Natural Forager".to_string()
        } else {
            parts.join(" • ")
        }
    }
}

/// Populates the Yggdrasil mountain biomes with Cocoa Puffs, Rainbow Cereal, Starlight Moss,
/// Yggdrasil Golden Apples, and Prism Kelp!
pub fn populate_world_foods(world: &VoxelWorld, rng: &mut Rng) -> Vec<FoodItem> {
    let mut foods = Vec::with_capacity(140);
    let mut next_id = 1u32;

    let mut push_food = |kind: DietKind, wx: f32, wz: f32, rng: &mut Rng| {
        let wy = world.query_ground_height(wx, wz, 28.0);
        foods.push(FoodItem {
            id: next_id,
            kind,
            pos: Vec3::new(wx, wy + 0.08, wz),
            yaw: rng.range(0.0, std::f32::consts::TAU),
            bob_phase: rng.range(0.0, std::f32::consts::TAU),
            color_variant: (next_id % 6) as u8,
            eaten_timer: 0.0,
            player_dropped: false,
        });
        next_id += 1;
    };

    // 1. Abundant Cocoa Puffs throughout the Cocoa Puff Meadow + scattered forest trails!
    for center in &world.cocoa_grove_centers {
        for _ in 0..5 {
            let a = rng.range(0.0, std::f32::consts::TAU);
            let r = rng.range(1.4, 4.4);
            push_food(DietKind::CocoaPuffs, center.x + a.cos() * r, center.z + a.sin() * r, rng);
        }
    }
    // Plus welcoming starter Cocoa Puffs right in the opening clearing to the left of Aurelia!
    for (x, z) in [(-2.6, 24.4), (-4.5, 23.0), (-1.9, 26.6), (-7.2, 21.2)] {
        push_food(DietKind::CocoaPuffs, x, z, rng);
    }

    // 2. Sparkling Rainbow Cereal rings in the Rainbow Cereal Dew-Glade & along the Rainbow Beach!
    for center in &world.cereal_glade_centers {
        for _ in 0..6 {
            let a = rng.range(0.0, std::f32::consts::TAU);
            let r = rng.range(1.6, 4.6);
            push_food(DietKind::RainbowCereal, center.x + a.cos() * r, center.z + a.sin() * r, rng);
        }
    }
    // Welcoming starter Rainbow Cereal rings right in the opening clearing to the right of Aurelia!
    for (x, z) in [(2.5, 24.4), (4.4, 23.1), (1.8, 26.8), (7.5, 21.4)] {
        push_food(DietKind::RainbowCereal, x, z, rng);
    }

    // 2b. Bonus rare foods out on the outer Satellite Sea-Stack Islets!
    for (idx, isl) in world.islet_centers.iter().enumerate() {
        let kind = if idx % 2 == 0 { DietKind::RainbowCereal } else { DietKind::CocoaPuffs };
        push_food(kind, isl.x + 1.4, isl.z + 1.0, rng);
        push_food(DietKind::YggdrasilApple, isl.x - 1.2, isl.z - 1.2, rng);
    }

    // 3. Starlight Moss clearings across the middle mountain magic forest
    for center in &world.moss_clearing_centers {
        for _ in 0..2 {
            let a = rng.range(0.0, std::f32::consts::TAU);
            let r = rng.range(1.5, 3.6);
            push_food(DietKind::StarlightMoss, center.x + a.cos() * r, center.z + a.sin() * r, rng);
        }
    }

    // 4. Sacred Yggdrasil Golden Apples circling the summit Crown Sanctuary!
    for i in 0..10 {
        let a = (i as f32) * (std::f32::consts::TAU / 10.0) + 0.3;
        let r = rng.range(5.2, 8.8);
        push_food(DietKind::YggdrasilApple, a.cos() * r, a.sin() * r, rng);
    }

    // 5. Prism Kelp & washed-up Rainbow Cereal along the Rainbow Ocean beach!
    for (i, bp) in world.beach_points.iter().enumerate() {
        push_food(DietKind::PrismKelp, bp.x, bp.z, rng);
        if i % 2 == 0 {
            push_food(
                DietKind::RainbowCereal,
                bp.x * 0.96 + rng.range(-1.2, 1.2),
                bp.z * 0.96 + rng.range(-1.2, 1.2),
                rng,
            );
        }
    }

    foods
}
