//! Real Diploid Mendelian + Polygenic + Epigenetic Unicorn Genetics Engine.
//! 10 heritable loci determine coat color, coat pattern, iridescence, horn morphology,
//! horn aura color, mane/tail chromatics, wing genetics, stature, diet affinity, and bioluminescence.

use crate::math::{blend_rgb, clamp, lerp, rainbow_spectral, rgb_to_hex, Rng};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CoatAllele {
    SnowPearl = 0,
    MoonSilver = 1,
    MidnightObsidian = 2,
    RoseQuartz = 3,
    CocoaVelvet = 4,
    CeladonMoss = 5,
    SolarGold = 6,
    TwilightAmethyst = 7,
}

impl CoatAllele {
    pub const COUNT: usize = 8;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::SnowPearl,
            1 => Self::MoonSilver,
            2 => Self::MidnightObsidian,
            3 => Self::RoseQuartz,
            4 => Self::CocoaVelvet,
            5 => Self::CeladonMoss,
            6 => Self::SolarGold,
            _ => Self::TwilightAmethyst,
        }
    }
    pub fn rgb(self) -> [f32; 3] {
        match self {
            Self::SnowPearl => [0.95, 0.94, 0.98],
            Self::MoonSilver => [0.76, 0.82, 0.92],
            Self::MidnightObsidian => [0.16, 0.16, 0.28],
            Self::RoseQuartz => [0.96, 0.70, 0.82],
            Self::CocoaVelvet => [0.44, 0.25, 0.15],
            Self::CeladonMoss => [0.58, 0.86, 0.74],
            Self::SolarGold => [0.98, 0.82, 0.42],
            Self::TwilightAmethyst => [0.58, 0.42, 0.88],
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::SnowPearl => "Cw",
            Self::MoonSilver => "Cs",
            Self::MidnightObsidian => "Ck",
            Self::RoseQuartz => "Cr",
            Self::CocoaVelvet => "Cc",
            Self::CeladonMoss => "Cm",
            Self::SolarGold => "Cg",
            Self::TwilightAmethyst => "Ca",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::SnowPearl => "Snow Pearl",
            Self::MoonSilver => "Moon Silver",
            Self::MidnightObsidian => "Midnight Obsidian",
            Self::RoseQuartz => "Rose Quartz",
            Self::CocoaVelvet => "Cocoa Velvet",
            Self::CeladonMoss => "Celadon Moss",
            Self::SolarGold => "Solar Gold",
            Self::TwilightAmethyst => "Twilight Amethyst",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PatternAllele {
    Solid = 0,
    StarlightDapple = 1,
    PrismaticBrindle = 2,
    AuroraPinto = 3,
    GalaxyFreckle = 4,
    CocoaSwirl = 5,
}

impl PatternAllele {
    pub const COUNT: usize = 6;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::Solid,
            1 => Self::StarlightDapple,
            2 => Self::PrismaticBrindle,
            3 => Self::AuroraPinto,
            4 => Self::GalaxyFreckle,
            _ => Self::CocoaSwirl,
        }
    }
    pub fn dominance(self) -> u8 {
        match self {
            Self::GalaxyFreckle => 5,
            Self::PrismaticBrindle => 4,
            Self::AuroraPinto => 3,
            Self::CocoaSwirl => 3,
            Self::StarlightDapple => 2,
            Self::Solid => 1,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::Solid => "Silken Solid",
            Self::StarlightDapple => "Starlight Dappled",
            Self::PrismaticBrindle => "Prismatic Brindle",
            Self::AuroraPinto => "Aurora Pinto",
            Self::GalaxyFreckle => "Cosmic Galaxy",
            Self::CocoaSwirl => "Cocoa Swirl",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::Solid => "p",
            Self::StarlightDapple => "Pd",
            Self::PrismaticBrindle => "Pb",
            Self::AuroraPinto => "Pa",
            Self::GalaxyFreckle => "Pg",
            Self::CocoaSwirl => "Pc",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HornAllele {
    SpiralPearl = 0,
    CrystalPrism = 1,
    SolarLance = 2,
    TwinHelix = 3,
    YggdrasilAntler = 4,
    ObsidianLightning = 5,
}

impl HornAllele {
    pub const COUNT: usize = 6;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::SpiralPearl,
            1 => Self::CrystalPrism,
            2 => Self::SolarLance,
            3 => Self::TwinHelix,
            4 => Self::YggdrasilAntler,
            _ => Self::ObsidianLightning,
        }
    }
    pub fn dominance(self) -> u8 {
        match self {
            Self::YggdrasilAntler => 6,
            Self::TwinHelix => 5,
            Self::CrystalPrism => 4,
            Self::ObsidianLightning => 3,
            Self::SolarLance => 2,
            Self::SpiralPearl => 1,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::SpiralPearl => "Spiral Pearl",
            Self::CrystalPrism => "Crystal Prism",
            Self::SolarLance => "Solar Lance",
            Self::TwinHelix => "Twin-Helix Alicorn",
            Self::YggdrasilAntler => "Yggdrasil Antler",
            Self::ObsidianLightning => "Obsidian Lightning",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::SpiralPearl => "h",
            Self::CrystalPrism => "Hp",
            Self::SolarLance => "Hs",
            Self::TwinHelix => "Hx",
            Self::YggdrasilAntler => "Hy",
            Self::ObsidianLightning => "Hl",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ManeAllele {
    MoonMist = 0,
    RainbowCascade = 1,
    CocoaCream = 2,
    AuroraTeal = 3,
    SolarFlare = 4,
    CosmicNebula = 5,
}

impl ManeAllele {
    pub const COUNT: usize = 6;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::MoonMist,
            1 => Self::RainbowCascade,
            2 => Self::CocoaCream,
            3 => Self::AuroraTeal,
            4 => Self::SolarFlare,
            _ => Self::CosmicNebula,
        }
    }
    pub fn dominance(self) -> u8 {
        match self {
            Self::RainbowCascade => 6,
            Self::CosmicNebula => 5,
            Self::AuroraTeal => 4,
            Self::SolarFlare => 3,
            Self::CocoaCream => 2,
            Self::MoonMist => 1,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::MoonMist => "Moonlit Mist",
            Self::RainbowCascade => "Rainbow Cascade",
            Self::CocoaCream => "Cocoa Cream",
            Self::AuroraTeal => "Aurora Teal",
            Self::SolarFlare => "Solar Flare",
            Self::CosmicNebula => "Cosmic Nebula",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::MoonMist => "m",
            Self::RainbowCascade => "Mr",
            Self::CocoaCream => "Mc",
            Self::AuroraTeal => "Ma",
            Self::SolarFlare => "Ms",
            Self::CosmicNebula => "Mn",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WingAllele {
    None = 0,
    CrystalGlider = 1,
    FeatheredAlicorn = 2,
    PrismButterfly = 3,
}

impl WingAllele {
    pub const COUNT: usize = 4;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::None,
            1 => Self::CrystalGlider,
            2 => Self::FeatheredAlicorn,
            _ => Self::PrismButterfly,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::None => "Swift Courser (Wingless)",
            Self::CrystalGlider => "Crystal Gliders",
            Self::FeatheredAlicorn => "Feathered Alicorn",
            Self::PrismButterfly => "Prismatic Butterfly",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::None => "w",
            Self::CrystalGlider => "Wg",
            Self::FeatheredAlicorn => "Wf",
            Self::PrismButterfly => "Wb",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SheenAllele {
    Satin = 0,
    Pearlescent = 1,
    PrismaticRainbow = 2,
    LiquidGold = 3,
}

impl SheenAllele {
    pub const COUNT: usize = 4;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::Satin,
            1 => Self::Pearlescent,
            2 => Self::PrismaticRainbow,
            _ => Self::LiquidGold,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::Satin => "Velvet Satin",
            Self::Pearlescent => "Opalescent Pearl",
            Self::PrismaticRainbow => "Rainbow Iridescent",
            Self::LiquidGold => "Yggdrasil Liquid Gold",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::Satin => "i",
            Self::Pearlescent => "Ip",
            Self::PrismaticRainbow => "Ir",
            Self::LiquidGold => "Ig",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DietKind {
    CocoaPuffs = 0,
    RainbowCereal = 1,
    StarlightMoss = 2,
    YggdrasilApple = 3,
    PrismKelp = 4,
}

impl DietKind {
    pub const COUNT: usize = 5;
    pub fn from_usize(i: usize) -> Self {
        match i % Self::COUNT {
            0 => Self::CocoaPuffs,
            1 => Self::RainbowCereal,
            2 => Self::StarlightMoss,
            3 => Self::YggdrasilApple,
            _ => Self::PrismKelp,
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::CocoaPuffs => "Cocoa Puffs",
            Self::RainbowCereal => "Rainbow Cereal",
            Self::StarlightMoss => "Starlight Moss",
            Self::YggdrasilApple => "Yggdrasil Golden Apples",
            Self::PrismKelp => "Prism Kelp",
        }
    }
    pub fn code(self) -> &'static str {
        match self {
            Self::CocoaPuffs => "Dc",
            Self::RainbowCereal => "Dr",
            Self::StarlightMoss => "Dm",
            Self::YggdrasilApple => "Dy",
            Self::PrismKelp => "Dk",
        }
    }
}

/// Complete diploid genome (maternal + paternal alleles across 10 loci)
#[derive(Clone, Debug)]
pub struct Genome {
    pub coat: [CoatAllele; 2],
    pub pattern: [PatternAllele; 2],
    pub sheen: [SheenAllele; 2],
    pub horn: [HornAllele; 2],
    pub mane: [ManeAllele; 2],
    pub wings: [WingAllele; 2],
    pub diet_affinity: [DietKind; 2],
    pub stature_genes: [f32; 2],     // 0.84..1.22 polygenic scale
    pub horn_hue_genes: [f32; 2],    // 0.0..1.0 spectral horn light hue
    pub biolum_genes: [f32; 2],      // 0.15..1.0 flank/hoof luminescence
    pub generation: u32,
    pub parent_a: Option<String>,
    pub parent_b: Option<String>,
    pub mutation_note: Option<String>,
}

/// Resolved observable traits & physics/visual modifiers from a Genome
#[derive(Clone, Debug)]
pub struct Phenotype {
    pub coat_primary: [f32; 3],
    pub coat_secondary: [f32; 3],
    pub pattern: PatternAllele,
    pub sheen: SheenAllele,
    pub horn: HornAllele,
    pub horn_color: [f32; 3],
    pub mane: ManeAllele,
    pub wings: WingAllele,
    pub stature: f32,
    pub bioluminescence: f32,
    pub favorite_diet: DietKind,
    pub secondary_diet: DietKind,
    pub speed_mult: f32,
    pub jump_mult: f32,
    pub stamina_mult: f32,
    pub magic_power: f32,
    pub glide_lift: f32,
    pub coat_hex: String,
    pub horn_hex: String,
}

impl Genome {
    pub fn resolve(&self) -> Phenotype {
        // Codominant coat blending (weighted 62% first + 38% second for vibrant hybrid coats!)
        let c0 = self.coat[0].rgb();
        let c1 = self.coat[1].rgb();
        let coat_primary = blend_rgb(c0, c1, 0.38);
        let coat_secondary = if self.coat[0] == self.coat[1] {
            blend_rgb(c0, [1.0, 0.96, 1.0], 0.35)
        } else {
            blend_rgb(c1, [1.0, 0.92, 0.98], 0.22)
        };

        let pattern = if self.pattern[0].dominance() >= self.pattern[1].dominance() {
            self.pattern[0]
        } else {
            self.pattern[1]
        };

        // Sheen: highest expressivity wins (Prismatic > LiquidGold > Pearlescent > Satin)
        let sheen = if (self.sheen[0] as u8) >= (self.sheen[1] as u8) {
            self.sheen[0]
        } else {
            self.sheen[1]
        };

        let horn = if self.horn[0].dominance() >= self.horn[1].dominance() {
            self.horn[0]
        } else {
            self.horn[1]
        };

        let mane = if self.mane[0].dominance() >= self.mane[1].dominance() {
            self.mane[0]
        } else {
            self.mane[1]
        };

        // Wings: recessive-codominant — need at least one non-None allele;
        // heterozygote W/w yields CrystalGlider unless both carry full wings!
        let wings = match (self.wings[0], self.wings[1]) {
            (WingAllele::None, WingAllele::None) => WingAllele::None,
            (WingAllele::None, other) | (other, WingAllele::None) => {
                if other == WingAllele::FeatheredAlicorn || other == WingAllele::PrismButterfly {
                    WingAllele::CrystalGlider
                } else {
                    other
                }
            }
            (a, b) => {
                if (a as u8) >= (b as u8) { a } else { b }
            }
        };

        let stature = clamp((self.stature_genes[0] + self.stature_genes[1]) * 0.5, 0.84, 1.24);
        let bioluminescence = clamp((self.biolum_genes[0] + self.biolum_genes[1]) * 0.5, 0.15, 1.0);
        let horn_hue = ((self.horn_hue_genes[0] + self.horn_hue_genes[1]) * 0.5).rem_euclid(1.0);
        let horn_color = match horn {
            HornAllele::SolarLance => [1.0, 0.84, 0.34],
            HornAllele::YggdrasilAntler => [0.55, 1.0, 0.72],
            HornAllele::ObsidianLightning => [0.76, 0.42, 1.0],
            _ => rainbow_spectral(horn_hue),
        };

        let favorite_diet = self.diet_affinity[0];
        let secondary_diet = self.diet_affinity[1];

        // Derive physical stats from genetics
        let mut speed_mult = lerp(1.14, 0.92, (stature - 0.84) / 0.40);
        let mut jump_mult = 1.0 + if wings != WingAllele::None { 0.24 } else { 0.0 };
        let mut stamina_mult = lerp(0.92, 1.22, (stature - 0.84) / 0.40);
        let mut magic_power = 0.85 + bioluminescence * 0.55;
        let glide_lift = match wings {
            WingAllele::None => 0.0,
            WingAllele::CrystalGlider => 0.55,
            WingAllele::FeatheredAlicorn => 0.82,
            WingAllele::PrismButterfly => 0.90,
        };

        if favorite_diet == DietKind::RainbowCereal {
            speed_mult += 0.08;
            jump_mult += 0.06;
        } else if favorite_diet == DietKind::CocoaPuffs {
            stamina_mult += 0.18;
        } else if favorite_diet == DietKind::YggdrasilApple {
            magic_power += 0.22;
        }

        if horn == HornAllele::TwinHelix || horn == HornAllele::YggdrasilAntler {
            magic_power += 0.25;
        }
        if wings == WingAllele::None {
            speed_mult += 0.06; // Wingless coursers are extra nimble ground sprinters!
        }

        Phenotype {
            coat_primary,
            coat_secondary,
            pattern,
            sheen,
            horn,
            horn_color,
            mane,
            wings,
            stature,
            bioluminescence,
            favorite_diet,
            secondary_diet,
            speed_mult,
            jump_mult,
            stamina_mult,
            magic_power,
            glide_lift,
            coat_hex: rgb_to_hex(coat_primary),
            horn_hex: rgb_to_hex(horn_color),
        }
    }

    pub fn genotype_summary(&self) -> String {
        format!(
            "{}/{} {}/{} {}/{} {}/{} {}/{} {}/{}",
            self.coat[0].code(), self.coat[1].code(),
            self.pattern[0].code(), self.pattern[1].code(),
            self.sheen[0].code(), self.sheen[1].code(),
            self.horn[0].code(), self.horn[1].code(),
            self.mane[0].code(), self.mane[1].code(),
            self.wings[0].code(), self.wings[1].code(),
        )
    }
}

/// Mendelian independent assortment + polygenic blending + diet-amplified beneficial mutations!
pub fn breed_genomes(
    a: &Genome,
    name_a: &str,
    b: &Genome,
    name_b: &str,
    mutation_bonus: f32,
    rng: &mut Rng,
) -> Genome {
    let pick = |pair: [usize; 2], rng: &mut Rng| -> usize {
        if rng.chance(0.5) { pair[0] } else { pair[1] }
    };

    let mut coat = [
        CoatAllele::from_usize(pick([a.coat[0] as usize, a.coat[1] as usize], rng)),
        CoatAllele::from_usize(pick([b.coat[0] as usize, b.coat[1] as usize], rng)),
    ];
    let mut pattern = [
        PatternAllele::from_usize(pick([a.pattern[0] as usize, a.pattern[1] as usize], rng)),
        PatternAllele::from_usize(pick([b.pattern[0] as usize, b.pattern[1] as usize], rng)),
    ];
    let mut sheen = [
        SheenAllele::from_usize(pick([a.sheen[0] as usize, a.sheen[1] as usize], rng)),
        SheenAllele::from_usize(pick([b.sheen[0] as usize, b.sheen[1] as usize], rng)),
    ];
    let mut horn = [
        HornAllele::from_usize(pick([a.horn[0] as usize, a.horn[1] as usize], rng)),
        HornAllele::from_usize(pick([b.horn[0] as usize, b.horn[1] as usize], rng)),
    ];
    let mut mane = [
        ManeAllele::from_usize(pick([a.mane[0] as usize, a.mane[1] as usize], rng)),
        ManeAllele::from_usize(pick([b.mane[0] as usize, b.mane[1] as usize], rng)),
    ];
    let mut wings = [
        WingAllele::from_usize(pick([a.wings[0] as usize, a.wings[1] as usize], rng)),
        WingAllele::from_usize(pick([b.wings[0] as usize, b.wings[1] as usize], rng)),
    ];
    let diet_affinity = [
        DietKind::from_usize(pick([a.diet_affinity[0] as usize, a.diet_affinity[1] as usize], rng)),
        DietKind::from_usize(pick([b.diet_affinity[0] as usize, b.diet_affinity[1] as usize], rng)),
    ];

    let stature_genes = [
        clamp(a.stature_genes[rng.range_usize(0, 2)] + rng.range(-0.04, 0.04), 0.84, 1.24),
        clamp(b.stature_genes[rng.range_usize(0, 2)] + rng.range(-0.04, 0.04), 0.84, 1.24),
    ];
    let horn_hue_genes = [
        (a.horn_hue_genes[rng.range_usize(0, 2)] + rng.range(-0.06, 0.06)).rem_euclid(1.0),
        (b.horn_hue_genes[rng.range_usize(0, 2)] + rng.range(-0.06, 0.06)).rem_euclid(1.0),
    ];
    let biolum_genes = [
        clamp(a.biolum_genes[rng.range_usize(0, 2)] + rng.range(-0.08, 0.08), 0.15, 1.0),
        clamp(b.biolum_genes[rng.range_usize(0, 2)] + rng.range(-0.08, 0.08), 0.15, 1.0),
    ];

    // Diet & Rainbow-Wave boosted beneficial mutation!
    let mut mutation_note = None;
    let mut_prob = clamp(0.14 + mutation_bonus * 0.36, 0.14, 0.58);
    if rng.chance(mut_prob) {
        match rng.range_usize(0, 6) {
            0 => {
                wings[0] = WingAllele::FeatheredAlicorn;
                wings[1] = WingAllele::FeatheredAlicorn;
                mutation_note = Some("Awakened Feathered Alicorn Wings!".to_string());
            }
            1 => {
                wings[0] = WingAllele::PrismButterfly;
                wings[1] = WingAllele::PrismButterfly;
                mutation_note = Some("Awakened Prismatic Butterfly Wings!".to_string());
            }
            2 => {
                mane[0] = ManeAllele::RainbowCascade;
                sheen[0] = SheenAllele::PrismaticRainbow;
                mutation_note = Some("Spontaneous Rainbow Cascade Mutation!".to_string());
            }
            3 => {
                horn[0] = HornAllele::YggdrasilAntler;
                mutation_note = Some("Yggdrasil Crown-Antler Horn Mutation!".to_string());
            }
            4 => {
                pattern[0] = PatternAllele::GalaxyFreckle;
                coat[0] = CoatAllele::TwilightAmethyst;
                mutation_note = Some("Cosmic Nebula Starlight Coat Mutation!".to_string());
            }
            _ => {
                horn[0] = HornAllele::TwinHelix;
                sheen[0] = SheenAllele::LiquidGold;
                mutation_note = Some("Liquid-Gold Twin-Helix Alicorn Mutation!".to_string());
            }
        }
    }

    Genome {
        coat,
        pattern,
        sheen,
        horn,
        mane,
        wings,
        diet_affinity,
        stature_genes,
        horn_hue_genes,
        biolum_genes,
        generation: a.generation.max(b.generation) + 1,
        parent_a: Some(name_a.to_string()),
        parent_b: Some(name_b.to_string()),
        mutation_note,
    }
}

pub fn generate_mythic_name(rng: &mut Rng) -> String {
    const PREFIX: &[&str] = &[
        "Aure", "Lumi", "Prism", "Ygg", "Cacao", "Bifro", "Sola", "Vesper",
        "Nebu", "Sylva", "Crys", "Velv", "Zeph", "Melo", "Astra", "Glaze",
    ];
    const SUFFIX: &[&str] = &[
        "lia", "rion", "vane", "puff", "dora", "stride", "gleam", "crest",
        "wisp", "horn", "mane", "bloom", "wave", "spark", "song", "veil",
    ];
    format!(
        "{}{}",
        PREFIX[rng.range_usize(0, PREFIX.len())],
        SUFFIX[rng.range_usize(0, SUFFIX.len())]
    )
}

/// Curated diverse Gen-1 founder herd showcasing every coat, horn, wing, mane, and diet archetype!
pub fn founder_genomes() -> Vec<(&'static str, Genome)> {
    vec![
        (
            "Aurelia Prism",
            Genome {
                coat: [CoatAllele::SnowPearl, CoatAllele::RoseQuartz],
                pattern: [PatternAllele::StarlightDapple, PatternAllele::Solid],
                sheen: [SheenAllele::PrismaticRainbow, SheenAllele::Pearlescent],
                horn: [HornAllele::CrystalPrism, HornAllele::SpiralPearl],
                mane: [ManeAllele::RainbowCascade, ManeAllele::MoonMist],
                wings: [WingAllele::FeatheredAlicorn, WingAllele::FeatheredAlicorn],
                diet_affinity: [DietKind::RainbowCereal, DietKind::YggdrasilApple],
                stature_genes: [1.02, 1.04],
                horn_hue_genes: [0.56, 0.62],
                biolum_genes: [0.78, 0.85],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Cacaopuff Velvet",
            Genome {
                coat: [CoatAllele::CocoaVelvet, CoatAllele::SolarGold],
                pattern: [PatternAllele::CocoaSwirl, PatternAllele::StarlightDapple],
                sheen: [SheenAllele::LiquidGold, SheenAllele::Satin],
                horn: [HornAllele::SolarLance, HornAllele::SpiralPearl],
                mane: [ManeAllele::CocoaCream, ManeAllele::SolarFlare],
                wings: [WingAllele::None, WingAllele::CrystalGlider],
                diet_affinity: [DietKind::CocoaPuffs, DietKind::StarlightMoss],
                stature_genes: [1.10, 1.14],
                horn_hue_genes: [0.11, 0.14],
                biolum_genes: [0.46, 0.55],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Bifrost Surfer",
            Genome {
                coat: [CoatAllele::MoonSilver, CoatAllele::CeladonMoss],
                pattern: [PatternAllele::PrismaticBrindle, PatternAllele::AuroraPinto],
                sheen: [SheenAllele::PrismaticRainbow, SheenAllele::PrismaticRainbow],
                horn: [HornAllele::TwinHelix, HornAllele::CrystalPrism],
                mane: [ManeAllele::RainbowCascade, ManeAllele::AuroraTeal],
                wings: [WingAllele::PrismButterfly, WingAllele::PrismButterfly],
                diet_affinity: [DietKind::RainbowCereal, DietKind::PrismKelp],
                stature_genes: [0.92, 0.96],
                horn_hue_genes: [0.48, 0.54],
                biolum_genes: [0.85, 0.92],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Yggdras Crown",
            Genome {
                coat: [CoatAllele::CeladonMoss, CoatAllele::SolarGold],
                pattern: [PatternAllele::AuroraPinto, PatternAllele::StarlightDapple],
                sheen: [SheenAllele::LiquidGold, SheenAllele::Pearlescent],
                horn: [HornAllele::YggdrasilAntler, HornAllele::YggdrasilAntler],
                mane: [ManeAllele::AuroraTeal, ManeAllele::SolarFlare],
                wings: [WingAllele::None, WingAllele::None],
                diet_affinity: [DietKind::YggdrasilApple, DietKind::StarlightMoss],
                stature_genes: [1.18, 1.22],
                horn_hue_genes: [0.32, 0.38],
                biolum_genes: [0.88, 0.94],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Nebula Nightshade",
            Genome {
                coat: [CoatAllele::MidnightObsidian, CoatAllele::TwilightAmethyst],
                pattern: [PatternAllele::GalaxyFreckle, PatternAllele::GalaxyFreckle],
                sheen: [SheenAllele::Pearlescent, SheenAllele::PrismaticRainbow],
                horn: [HornAllele::ObsidianLightning, HornAllele::TwinHelix],
                mane: [ManeAllele::CosmicNebula, ManeAllele::RainbowCascade],
                wings: [WingAllele::FeatheredAlicorn, WingAllele::None],
                diet_affinity: [DietKind::StarlightMoss, DietKind::RainbowCereal],
                stature_genes: [1.04, 1.08],
                horn_hue_genes: [0.78, 0.84],
                biolum_genes: [0.95, 1.00],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Choco Bramble",
            Genome {
                coat: [CoatAllele::CocoaVelvet, CoatAllele::CocoaVelvet],
                pattern: [PatternAllele::CocoaSwirl, PatternAllele::Solid],
                sheen: [SheenAllele::Satin, SheenAllele::Pearlescent],
                horn: [HornAllele::SpiralPearl, HornAllele::SolarLance],
                mane: [ManeAllele::CocoaCream, ManeAllele::CocoaCream],
                wings: [WingAllele::None, WingAllele::None],
                diet_affinity: [DietKind::CocoaPuffs, DietKind::CocoaPuffs],
                stature_genes: [0.96, 1.02],
                horn_hue_genes: [0.09, 0.13],
                biolum_genes: [0.35, 0.42],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Rosaline Glaze",
            Genome {
                coat: [CoatAllele::RoseQuartz, CoatAllele::SnowPearl],
                pattern: [PatternAllele::StarlightDapple, PatternAllele::PrismaticBrindle],
                sheen: [SheenAllele::Pearlescent, SheenAllele::PrismaticRainbow],
                horn: [HornAllele::SpiralPearl, HornAllele::CrystalPrism],
                mane: [ManeAllele::RainbowCascade, ManeAllele::SolarFlare],
                wings: [WingAllele::PrismButterfly, WingAllele::CrystalGlider],
                diet_affinity: [DietKind::RainbowCereal, DietKind::CocoaPuffs],
                stature_genes: [0.88, 0.92],
                horn_hue_genes: [0.90, 0.95],
                biolum_genes: [0.68, 0.74],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Tidecrest Opal",
            Genome {
                coat: [CoatAllele::MoonSilver, CoatAllele::SnowPearl],
                pattern: [PatternAllele::AuroraPinto, PatternAllele::Solid],
                sheen: [SheenAllele::Pearlescent, SheenAllele::PrismaticRainbow],
                horn: [HornAllele::CrystalPrism, HornAllele::TwinHelix],
                mane: [ManeAllele::AuroraTeal, ManeAllele::MoonMist],
                wings: [WingAllele::CrystalGlider, WingAllele::CrystalGlider],
                diet_affinity: [DietKind::PrismKelp, DietKind::RainbowCereal],
                stature_genes: [1.00, 1.05],
                horn_hue_genes: [0.52, 0.58],
                biolum_genes: [0.72, 0.80],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Solstice Flare",
            Genome {
                coat: [CoatAllele::SolarGold, CoatAllele::RoseQuartz],
                pattern: [PatternAllele::PrismaticBrindle, PatternAllele::Solid],
                sheen: [SheenAllele::LiquidGold, SheenAllele::LiquidGold],
                horn: [HornAllele::SolarLance, HornAllele::YggdrasilAntler],
                mane: [ManeAllele::SolarFlare, ManeAllele::RainbowCascade],
                wings: [WingAllele::FeatheredAlicorn, WingAllele::FeatheredAlicorn],
                diet_affinity: [DietKind::YggdrasilApple, DietKind::CocoaPuffs],
                stature_genes: [1.06, 1.12],
                horn_hue_genes: [0.10, 0.16],
                biolum_genes: [0.80, 0.88],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
        (
            "Sylvan Dewdrop",
            Genome {
                coat: [CoatAllele::CeladonMoss, CoatAllele::SnowPearl],
                pattern: [PatternAllele::StarlightDapple, PatternAllele::AuroraPinto],
                sheen: [SheenAllele::Pearlescent, SheenAllele::Satin],
                horn: [HornAllele::YggdrasilAntler, HornAllele::SpiralPearl],
                mane: [ManeAllele::AuroraTeal, ManeAllele::MoonMist],
                wings: [WingAllele::None, WingAllele::PrismButterfly],
                diet_affinity: [DietKind::StarlightMoss, DietKind::PrismKelp],
                stature_genes: [0.94, 0.98],
                horn_hue_genes: [0.38, 0.44],
                biolum_genes: [0.76, 0.82],
                generation: 1,
                parent_a: None,
                parent_b: None,
                mutation_note: None,
            },
        ),
    ]
}
