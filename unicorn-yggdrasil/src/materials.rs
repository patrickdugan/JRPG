//! Micro-voxel PBR material catalog — including Minecraft-style architectural build blocks,
//! Thematic Castles (Peppermint, Rainbow, Purple Sparkle Amethyst, Cocoa, Frost),
//! Pooped Uranium-235 Nuclear Plant blocks, and Hyperscale AI Data Center Server Racks!

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mat {
    Air = 0,
    DeepRock = 1,
    CliffSlate = 2,
    MossStone = 3,
    SoilRich = 4,
    ForestMoss = 5,
    EmeraldGrass = 6,
    StarlightMoss = 7,
    RainbowSand = 8,
    PearlSand = 9,
    PrismCoral = 10,
    YggBark = 11,
    YggSapVein = 12,
    YggCanopy = 13,
    YggAuroraLeaf = 14,
    PineBark = 15,
    PineNeedle = 16,
    BlossomBark = 17,
    BlossomPetal = 18,
    CocoaBark = 19,
    CocoaLeaf = 20,
    CocoaPuff = 21,
    CrystalCyan = 22,
    CrystalAmethyst = 23,
    ShroomCap = 24,
    ShroomStem = 25,
    AlpineSnow = 26,
    WaterfallFoam = 27,
    GoldenRune = 28,
    CerealBowlCrystal = 29,
    CerealRingGlaze = 30,
    PathCobble = 31,
    SpringWater = 32,
    CrystalGeode = 33,
    RoseYggCanopy = 34,
    FrostYggCanopy = 35,
    // --- Minecraft-Style Architectural Build Materials ---
    CocoaConcrete = 36,     // Warm dark cocoa architectural concrete
    MetaMetal = 37,         // Gleaming chrome/steel meta-alloy structural block
    RainbowBrick = 38,      // Luminous iridescent rainbow-puff prism architectural brick
    SeawallTrim = 39,       // Reinforced chamfered gold-titanium trim
    ObsidianBasalt = 40,    // Volcanic dark obsidian
    AmberMagmaSap = 41,     // Glowing orange-gold volcanic Yggdrasil sap veins
    // --- Thematic Castles, Magic Candies, Nuclear Plant & AI Data Center Materials ---
    PeppermintRed = 42,      // Glossy crimson candy-cane stripe brick for Peppermint Castles!
    PeppermintWhite = 43,    // Frosted white peppermint sugar glaze for Peppermint Castles!
    RoyalAmethystStone = 44, // Sparkling royal purple castle masonry with violet glint!
    RainbowCastleGlass = 45, // Prismatic stained-glass & crystal spire for Rainbow Castles!
    GoldCitadelBrick = 46,   // Gilded royal battlements & gold trim!
    FrostCastleIce = 47,     // Glacial translucent ice masonry for Frost Palaces!
    UraniumGlow = 48,        // Radioactive electric Cherenkov-lime Uranium-235 rod block (pooped from Magic Candies!)
    CoolantSteel = 49,       // Nuclear reactor containment concrete & cooling tower steel!
    ServerRackBlack = 50,    // Obsidian hyperscale AI Data Center GPU server cabinet!
    AiMatrixNeon = 51,       // Blazing cyber-purple & rainbow-cyan AI neural core LEDs!
}

#[derive(Clone, Copy, Debug)]
pub struct MaterialDef {
    pub color: [f32; 3],
    pub roughness: f32,
    pub metallic: f32,
    pub emissive: f32,
    pub sss: f32,
    pub sway: f32,
    pub rainbow_tint: f32,
}

pub const MATERIALS: [MaterialDef; 52] = [
    // 0: Air
    MaterialDef { color: [0.0, 0.0, 0.0], roughness: 1.0, metallic: 0.0, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 1: DeepRock
    MaterialDef { color: [0.21, 0.22, 0.27], roughness: 0.86, metallic: 0.05, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 2: CliffSlate
    MaterialDef { color: [0.33, 0.36, 0.42], roughness: 0.78, metallic: 0.08, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 3: MossStone
    MaterialDef { color: [0.30, 0.43, 0.34], roughness: 0.82, metallic: 0.02, emissive: 0.0, sss: 0.08, sway: 0.0, rainbow_tint: 0.0 },
    // 4: SoilRich
    MaterialDef { color: [0.28, 0.20, 0.14], roughness: 0.92, metallic: 0.0, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 5: ForestMoss
    MaterialDef { color: [0.19, 0.50, 0.26], roughness: 0.82, metallic: 0.0, emissive: 0.0, sss: 0.28, sway: 0.0, rainbow_tint: 0.0 },
    // 6: EmeraldGrass
    MaterialDef { color: [0.25, 0.59, 0.28], roughness: 0.78, metallic: 0.0, emissive: 0.0, sss: 0.34, sway: 0.0, rainbow_tint: 0.0 },
    // 7: StarlightMoss
    MaterialDef { color: [0.22, 0.80, 0.70], roughness: 0.48, metallic: 0.06, emissive: 0.65, sss: 0.58, sway: 0.0, rainbow_tint: 0.15 },
    // 8: RainbowSand
    MaterialDef { color: [0.86, 0.80, 0.78], roughness: 0.52, metallic: 0.12, emissive: 0.08, sss: 0.10, sway: 0.0, rainbow_tint: 0.42 },
    // 9: PearlSand
    MaterialDef { color: [0.90, 0.86, 0.79], roughness: 0.60, metallic: 0.08, emissive: 0.02, sss: 0.05, sway: 0.0, rainbow_tint: 0.10 },
    // 10: PrismCoral
    MaterialDef { color: [0.96, 0.48, 0.70], roughness: 0.32, metallic: 0.12, emissive: 0.48, sss: 0.48, sway: 0.0, rainbow_tint: 0.82 },
    // 11: YggBark
    MaterialDef { color: [0.31, 0.22, 0.16], roughness: 0.84, metallic: 0.06, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 12: YggSapVein
    MaterialDef { color: [1.00, 0.81, 0.28], roughness: 0.18, metallic: 0.38, emissive: 2.10, sss: 0.65, sway: 0.0, rainbow_tint: 0.0 },
    // 13: YggCanopy
    MaterialDef { color: [0.20, 0.63, 0.38], roughness: 0.64, metallic: 0.0, emissive: 0.10, sss: 0.80, sway: 0.78, rainbow_tint: 0.05 },
    // 14: YggAuroraLeaf
    MaterialDef { color: [0.40, 0.94, 0.80], roughness: 0.38, metallic: 0.16, emissive: 0.92, sss: 0.88, sway: 0.92, rainbow_tint: 0.55 },
    // 15: PineBark
    MaterialDef { color: [0.33, 0.23, 0.16], roughness: 0.88, metallic: 0.0, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 16: PineNeedle
    MaterialDef { color: [0.13, 0.42, 0.25], roughness: 0.74, metallic: 0.0, emissive: 0.0, sss: 0.60, sway: 0.55, rainbow_tint: 0.0 },
    // 17: BlossomBark
    MaterialDef { color: [0.77, 0.74, 0.71], roughness: 0.72, metallic: 0.04, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 18: BlossomPetal
    MaterialDef { color: [0.98, 0.68, 0.85], roughness: 0.52, metallic: 0.02, emissive: 0.26, sss: 0.82, sway: 0.85, rainbow_tint: 0.12 },
    // 19: CocoaBark
    MaterialDef { color: [0.26, 0.14, 0.08], roughness: 0.80, metallic: 0.02, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 20: CocoaLeaf
    MaterialDef { color: [0.30, 0.54, 0.22], roughness: 0.70, metallic: 0.0, emissive: 0.0, sss: 0.52, sway: 0.60, rainbow_tint: 0.0 },
    // 21: CocoaPuff
    MaterialDef { color: [0.35, 0.18, 0.09], roughness: 0.46, metallic: 0.05, emissive: 0.08, sss: 0.14, sway: 0.08, rainbow_tint: 0.0 },
    // 22: CrystalCyan
    MaterialDef { color: [0.36, 0.90, 1.00], roughness: 0.12, metallic: 0.26, emissive: 1.45, sss: 0.76, sway: 0.0, rainbow_tint: 0.15 },
    // 23: CrystalAmethyst
    MaterialDef { color: [0.78, 0.42, 0.98], roughness: 0.14, metallic: 0.28, emissive: 1.35, sss: 0.74, sway: 0.0, rainbow_tint: 0.18 },
    // 24: ShroomCap
    MaterialDef { color: [0.38, 0.72, 1.00], roughness: 0.34, metallic: 0.06, emissive: 1.45, sss: 0.72, sway: 0.15, rainbow_tint: 0.45 },
    // 25: ShroomStem
    MaterialDef { color: [0.87, 0.85, 0.79], roughness: 0.66, metallic: 0.0, emissive: 0.12, sss: 0.36, sway: 0.0, rainbow_tint: 0.0 },
    // 26: AlpineSnow
    MaterialDef { color: [0.93, 0.96, 1.00], roughness: 0.40, metallic: 0.06, emissive: 0.08, sss: 0.38, sway: 0.0, rainbow_tint: 0.05 },
    // 27: WaterfallFoam
    MaterialDef { color: [0.66, 0.94, 1.00], roughness: 0.10, metallic: 0.10, emissive: 1.05, sss: 0.70, sway: 0.28, rainbow_tint: 0.60 },
    // 28: GoldenRune
    MaterialDef { color: [1.00, 0.86, 0.40], roughness: 0.22, metallic: 0.58, emissive: 1.75, sss: 0.22, sway: 0.0, rainbow_tint: 0.0 },
    // 29: CerealBowlCrystal
    MaterialDef { color: [0.90, 0.96, 1.00], roughness: 0.12, metallic: 0.18, emissive: 0.40, sss: 0.58, sway: 0.0, rainbow_tint: 0.22 },
    // 30: CerealRingGlaze
    MaterialDef { color: [1.00, 0.58, 0.78], roughness: 0.20, metallic: 0.08, emissive: 0.65, sss: 0.38, sway: 0.0, rainbow_tint: 1.00 },
    // 31: PathCobble
    MaterialDef { color: [0.58, 0.55, 0.54], roughness: 0.72, metallic: 0.06, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.06 },
    // 32: SpringWater
    MaterialDef { color: [0.18, 0.82, 0.96], roughness: 0.08, metallic: 0.14, emissive: 0.72, sss: 0.82, sway: 0.18, rainbow_tint: 0.68 },
    // 33: CrystalGeode
    MaterialDef { color: [0.94, 0.56, 1.00], roughness: 0.10, metallic: 0.45, emissive: 1.85, sss: 0.65, sway: 0.0, rainbow_tint: 0.75 },
    // 34: RoseYggCanopy
    MaterialDef { color: [0.96, 0.56, 0.80], roughness: 0.54, metallic: 0.04, emissive: 0.28, sss: 0.84, sway: 0.82, rainbow_tint: 0.25 },
    // 35: FrostYggCanopy
    MaterialDef { color: [0.54, 0.86, 1.00], roughness: 0.36, metallic: 0.14, emissive: 0.52, sss: 0.86, sway: 0.76, rainbow_tint: 0.38 },
    // 36: CocoaConcrete
    MaterialDef { color: [0.50, 0.44, 0.40], roughness: 0.66, metallic: 0.10, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.0 },
    // 37: MetaMetal
    MaterialDef { color: [0.76, 0.82, 0.90], roughness: 0.16, metallic: 0.94, emissive: 0.18, sss: 0.0, sway: 0.0, rainbow_tint: 0.16 },
    // 38: RainbowBrick
    MaterialDef { color: [0.96, 0.64, 0.92], roughness: 0.22, metallic: 0.28, emissive: 0.82, sss: 0.48, sway: 0.0, rainbow_tint: 0.95 },
    // 39: SeawallTrim
    MaterialDef { color: [0.88, 0.74, 0.36], roughness: 0.24, metallic: 0.88, emissive: 0.42, sss: 0.0, sway: 0.0, rainbow_tint: 0.08 },
    // 40: ObsidianBasalt
    MaterialDef { color: [0.16, 0.15, 0.21], roughness: 0.48, metallic: 0.22, emissive: 0.0, sss: 0.0, sway: 0.0, rainbow_tint: 0.08 },
    // 41: AmberMagmaSap
    MaterialDef { color: [1.00, 0.46, 0.14], roughness: 0.16, metallic: 0.32, emissive: 2.30, sss: 0.65, sway: 0.0, rainbow_tint: 0.0 },
    // 42: PeppermintRed — glossy crimson candy-cane stripe!
    MaterialDef { color: [0.96, 0.16, 0.26], roughness: 0.20, metallic: 0.12, emissive: 0.36, sss: 0.42, sway: 0.0, rainbow_tint: 0.04 },
    // 43: PeppermintWhite — frosted bright sugar-cream glaze!
    MaterialDef { color: [0.98, 0.96, 0.99], roughness: 0.24, metallic: 0.10, emissive: 0.22, sss: 0.38, sway: 0.0, rainbow_tint: 0.08 },
    // 44: RoyalAmethystStone — shimmering royal purple castle masonry!
    MaterialDef { color: [0.58, 0.24, 0.90], roughness: 0.26, metallic: 0.32, emissive: 0.64, sss: 0.46, sway: 0.0, rainbow_tint: 0.30 },
    // 45: RainbowCastleGlass — radiant prismatic stained glass!
    MaterialDef { color: [0.96, 0.72, 1.00], roughness: 0.10, metallic: 0.30, emissive: 1.40, sss: 0.72, sway: 0.0, rainbow_tint: 1.00 },
    // 46: GoldCitadelBrick — gilded royal castle limestone & gold trim!
    MaterialDef { color: [0.95, 0.80, 0.42], roughness: 0.28, metallic: 0.56, emissive: 0.32, sss: 0.15, sway: 0.0, rainbow_tint: 0.06 },
    // 47: FrostCastleIce — crystal glacial palace ice!
    MaterialDef { color: [0.64, 0.92, 1.00], roughness: 0.10, metallic: 0.22, emissive: 0.68, sss: 0.80, sway: 0.0, rainbow_tint: 0.26 },
    // 48: UraniumGlow — blazing Cherenkov neon-lime Uranium-235 rod block!
    MaterialDef { color: [0.30, 1.00, 0.18], roughness: 0.14, metallic: 0.44, emissive: 2.50, sss: 0.78, sway: 0.0, rainbow_tint: 0.06 },
    // 49: CoolantSteel — brushed nuclear reactor containment steel/concrete!
    MaterialDef { color: [0.60, 0.67, 0.74], roughness: 0.42, metallic: 0.62, emissive: 0.06, sss: 0.0, sway: 0.0, rainbow_tint: 0.04 },
    // 50: ServerRackBlack — sleek obsidian AI Data Center GPU cabinet!
    MaterialDef { color: [0.11, 0.12, 0.18], roughness: 0.26, metallic: 0.80, emissive: 0.08, sss: 0.0, sway: 0.0, rainbow_tint: 0.10 },
    // 51: AiMatrixNeon — electric purple-cyan AI Data Center neural core!
    MaterialDef { color: [0.80, 0.30, 1.00], roughness: 0.12, metallic: 0.46, emissive: 2.60, sss: 0.70, sway: 0.0, rainbow_tint: 0.76 },
];

#[inline]
pub fn material_def(id: u8) -> MaterialDef {
    MATERIALS[(id as usize).min(MATERIALS.len() - 1)]
}

#[inline]
pub fn is_foliage(id: u8) -> bool {
    matches!(id, 13 | 14 | 16 | 18 | 20 | 21 | 24 | 27 | 32 | 34 | 35)
}

#[inline]
pub fn is_water_voxel(id: u8) -> bool {
    id == Mat::SpringWater as u8 || id == Mat::WaterfallFoam as u8
}

#[inline]
pub fn is_walkable_surface(id: u8) -> bool {
    id != 0 && !matches!(id, 13 | 14 | 16 | 18 | 20 | 27 | 32 | 34 | 35)
}

#[inline]
pub fn is_diggable(id: u8) -> bool {
    id != 0 && id != Mat::YggSapVein as u8 && id != Mat::GoldenRune as u8 && id != Mat::AmberMagmaSap as u8
}

#[inline]
pub fn is_player_built(id: u8) -> bool {
    matches!(id, 36 | 37 | 38 | 39 | 48 | 49 | 50 | 51)
}
