//! Ultra-Fine Micro-Voxel Sculptor (0.045m - 0.065m micro-voxels!) for:
//! 1. Articulated Unicorns reflecting EVERY genetic trait (coat color, coat pattern, iridescence,
//!    6 distinct horn geometries, flowing genetic mane/tail, 3 articulated wing types, bioluminescence!)
//! 2. Detailed Micro-Voxel Foods: bumpy chocolate Cocoa Puffs, hollow glazed torus Rainbow Cereal O-rings,
//!    Yggdrasil Golden Apples, Starlight Moss, and Prism Kelp!

use crate::genetics::{
    DietKind, HornAllele, ManeAllele, PatternAllele, Phenotype, SheenAllele, WingAllele,
};
use crate::math::{blend_rgb, clamp, hash3, rainbow_spectral};
use crate::mesher::{MeshBuffers, MicroGrid, MicroVoxelCell};

#[inline]
fn to_u8(v: f32) -> u8 {
    (clamp(v, 0.0, 1.0) * 255.0).round() as u8
}

#[inline]
fn rgb_u8(c: [f32; 3]) -> [u8; 3] {
    [to_u8(c[0]), to_u8(c[1]), to_u8(c[2])]
}

fn sheen_props(sheen: SheenAllele) -> (u8, u8, u8) {
    // Returns (roughness, metallic, rainbow_iridescence)
    match sheen {
        SheenAllele::Satin => (178, 12, 0),
        SheenAllele::Pearlescent => (96, 38, 62),
        SheenAllele::PrismaticRainbow => (58, 70, 210),
        SheenAllele::LiquidGold => (46, 170, 35),
    }
}

fn coat_voxel_cell(pheno: &Phenotype, x: i32, y: i32, z: i32, diet_cocoa: f32, diet_rainbow: f32) -> MicroVoxelCell {
    let mut rgb = pheno.coat_primary;
    let h = hash3(x, y, z);
    let mut emissive = 0.0f32;
    let (mut rough, metal, mut rainbow) = sheen_props(pheno.sheen);

    // Genetic coat pattern carved straight into the micro-voxels!
    match pheno.pattern {
        PatternAllele::Solid => {
            rgb = blend_rgb(rgb, pheno.coat_secondary, (h - 0.5) * 0.08 + 0.04);
        }
        PatternAllele::StarlightDapple => {
            let dapple = ((x as f32 * 0.55).sin() * (y as f32 * 0.55).cos() * (z as f32 * 0.55).sin()).abs();
            if dapple > 0.42 {
                rgb = blend_rgb(rgb, pheno.coat_secondary, 0.72);
                emissive = pheno.bioluminescence * 0.45;
            }
        }
        PatternAllele::PrismaticBrindle => {
            let stripe = ((z as f32 * 0.55 + y as f32 * 0.35).sin()).abs();
            if stripe > 0.62 {
                let spec = rainbow_spectral((z as f32) * 0.07 + (y as f32) * 0.04);
                rgb = blend_rgb(rgb, spec, 0.62);
                rainbow = rainbow.max(165);
            }
        }
        PatternAllele::AuroraPinto => {
            let patch = ((x as f32 * 0.28 + z as f32 * 0.22).sin() + (y as f32 * 0.32).cos()) * 0.5;
            if patch > 0.24 {
                rgb = blend_rgb(pheno.coat_secondary, [0.42, 0.96, 0.84], 0.38);
                emissive = pheno.bioluminescence * 0.55;
            }
        }
        PatternAllele::GalaxyFreckle => {
            if h > 0.86 {
                rgb = [0.96, 0.95, 1.0];
                emissive = 1.45 * pheno.bioluminescence.max(0.5);
            } else if ((z as f32 * 0.22 + y as f32 * 0.18).sin()) > 0.35 {
                rgb = blend_rgb(rgb, [0.58, 0.36, 0.96], 0.45);
            }
        }
        PatternAllele::CocoaSwirl => {
            let swirl = ((z as f32 * 0.42 + (y as f32 * 0.35).sin() * 2.2).sin()).abs();
            if swirl > 0.55 {
                rgb = blend_rgb(rgb, [0.36, 0.19, 0.10], 0.72);
            } else {
                rgb = blend_rgb(rgb, [0.94, 0.84, 0.70], 0.28);
            }
        }
    }

    // Epigenetic / Metabolic diet sheen shift (eating Cocoa Puffs warms coat with golden cocoa glaze;
    // eating Rainbow Cereal enhances prismatic sparkle!)
    if diet_cocoa > 0.35 {
        rgb = blend_rgb(rgb, [0.48, 0.26, 0.14], (diet_cocoa - 0.35) * 0.35);
    }
    if diet_rainbow > 0.35 {
        rainbow = rainbow.saturating_add(to_u8((diet_rainbow - 0.35) * 0.75));
        rough = rough.saturating_sub(24);
    }

    // Subtle organic dorsal highlight & belly shading
    let vert_shade = clamp(0.90 + (y as f32) * 0.015, 0.85, 1.08);
    rgb = [rgb[0] * vert_shade, rgb[1] * vert_shade, rgb[2] * vert_shade];

    MicroVoxelCell {
        solid: true,
        rgb: rgb_u8(rgb),
        roughness: rough,
        metallic: metal,
        emissive: to_u8(emissive / 3.0),
        sss: 65,
        rainbow,
    }
}

fn mane_voxel_cell(pheno: &Phenotype, t: f32) -> MicroVoxelCell {
    let (rgb, emissive, rainbow) = match pheno.mane {
        ManeAllele::MoonMist => (blend_rgb([0.84, 0.90, 1.0], [0.64, 0.76, 0.98], t), 0.35, 35),
        ManeAllele::RainbowCascade => (rainbow_spectral(t * 1.15), 0.85, 225),
        ManeAllele::CocoaCream => (blend_rgb([0.36, 0.19, 0.10], [0.96, 0.88, 0.76], t), 0.12, 0),
        ManeAllele::AuroraTeal => (blend_rgb([0.24, 0.92, 0.78], [0.56, 0.44, 0.98], t), 0.82, 110),
        ManeAllele::SolarFlare => (blend_rgb([1.0, 0.88, 0.32], [1.0, 0.42, 0.18], t), 0.95, 45),
        ManeAllele::CosmicNebula => (blend_rgb([0.52, 0.24, 0.95], [0.98, 0.44, 0.84], t), 1.05, 145),
    };
    MicroVoxelCell {
        solid: true,
        rgb: rgb_u8(rgb),
        roughness: 88,
        metallic: 28,
        emissive: to_u8(emissive / 3.0),
        sss: 175,
        rainbow,
    }
}

/// All articulated micro-voxel parts of a single Unicorn!
pub struct UnicornMeshes {
    pub torso: MeshBuffers,
    pub head_neck: MeshBuffers,
    pub leg: MeshBuffers,
    pub tail: MeshBuffers,
    pub wing_left: MeshBuffers,
    pub wing_right: MeshBuffers,
}

pub const UNICORN_MICRO_SCALE: f32 = 0.058; // Ultra-small 5.8 cm micro-voxels!

pub fn build_unicorn_meshes(pheno: &Phenotype, diet_cocoa: f32, diet_rainbow: f32) -> UnicornMeshes {
    let torso = build_torso(pheno, diet_cocoa, diet_rainbow);
    let head_neck = build_head_and_horn(pheno, diet_cocoa, diet_rainbow);
    let leg = build_leg(pheno, diet_cocoa, diet_rainbow);
    let tail = build_tail(pheno);
    let (wing_left, wing_right) = build_wings(pheno);
    UnicornMeshes {
        torso,
        head_neck,
        leg,
        tail,
        wing_left,
        wing_right,
    }
}

fn build_torso(pheno: &Phenotype, diet_cocoa: f32, diet_rainbow: f32) -> MeshBuffers {
    // Sculpted equine barrel, muscular chest, tapered waist, rounded haunches & dorsal mane ridge
    // Grid: X=12 (-6..6), Y=12, Z=24 (-12..12 where +Z is forward chest, -Z is hindquarters)
    let mut g = MicroGrid::new(14, 14, 26);
    for z in 2..24i32 {
        let tz = (z as f32 - 13.0) / 10.5; // -1..1
        // Equine anatomy profile: broader chest (tz>0.4) & rounded haunches (tz<-0.4), sleek waist
        let rx = 4.2 + 0.65 * (tz * 2.5).cos() - tz * tz * 1.45;
        let ry = 4.4 + 0.50 * tz - tz * tz * 1.35;
        let cy = 6.2 + (if tz > 0.3 { (tz - 0.3) * 1.3 } else { 0.0 }) - tz * tz * 0.4;

        for y in 1..13i32 {
            for x in 1..13i32 {
                let dx = (x as f32 - 6.5) / rx.max(1.2);
                let dy = (y as f32 - cy) / ry.max(1.2);
                if dx * dx + dy * dy <= 1.0 {
                    g.set(x, y, z, coat_voxel_cell(pheno, x, y, z, diet_cocoa, diet_rainbow));
                }
            }
        }
    }
    // Withers / upper shoulder mane cascade along top of front torso
    for z in 15..23i32 {
        let t = (z - 15) as f32 / 8.0;
        let cell = mane_voxel_cell(pheno, t);
        g.set(6, 11, z, cell);
        g.set(7, 11, z, cell);
        if z % 2 == 0 {
            g.set(5, 10, z, cell);
            g.set(8, 10, z, cell);
        }
    }
    g.build_mesh([7.0, 6.0, 13.0], UNICORN_MICRO_SCALE)
}

fn build_head_and_horn(pheno: &Phenotype, diet_cocoa: f32, diet_rainbow: f32) -> MeshBuffers {
    // Pivot at neck base (x=9, y=2, z=6); extends upward (+Y) and forward (+Z)
    let mut g = MicroGrid::new(18, 32, 26);

    // 1. Arched sculpted equine neck
    for step in 0..12i32 {
        let t = step as f32 / 11.0;
        let ny = 2.0 + t * 11.5;
        let nz = 6.0 + t * 4.2;
        let rx = 2.7 - t * 0.7;
        let rz = 3.1 - t * 0.8;
        for y in (ny as i32 - 1)..=(ny as i32 + 1) {
            for z in (nz as i32 - 4)..=(nz as i32 + 4) {
                for x in 5..13i32 {
                    let dx = (x as f32 - 8.5) / rx;
                    let dz = (z as f32 - nz) / rz;
                    if dx * dx + dz * dz <= 1.0 {
                        g.set(x, y, z, coat_voxel_cell(pheno, x, y, z, diet_cocoa, diet_rainbow));
                    }
                }
            }
        }
        // Flowing sculpted micro-voxel neck mane waves along back of neck!
        let mane_cell = mane_voxel_cell(pheno, t);
        let mz = (nz - rz - 0.6).round() as i32;
        let wave = ((t * 5.0).sin() * 1.1).round() as i32;
        for dy in -1..=1 {
            g.set(8, ny as i32 + dy, mz, mane_cell);
            g.set(9, ny as i32 + dy, mz, mane_cell);
            g.set(8 + wave, ny as i32 + dy, mz - 1, mane_cell);
            g.set(8 - wave, ny as i32 + dy, mz - 2, mane_cell);
        }
    }

    // 2. Refined sculpted equine head & tapered muzzle
    for z in 9..22i32 {
        let tz = (z - 9) as f32 / 12.0; // 0 = cranium, 1 = nose tip
        let cy = 15.2 - tz * 3.4;
        let rx = 2.6 - tz * 1.15;
        let ry = 2.7 - tz * 1.25;
        for y in 9..19i32 {
            for x in 5..13i32 {
                let dx = (x as f32 - 8.5) / rx.max(1.0);
                let dy = (y as f32 - cy) / ry.max(1.0);
                if dx * dx + dy * dy <= 1.0 {
                    let mut c = coat_voxel_cell(pheno, x, y, z, diet_cocoa, diet_rainbow);
                    // Velvety softer muzzle nose tip
                    if tz > 0.78 {
                        c.rgb = rgb_u8(blend_rgb(pheno.coat_secondary, [0.95, 0.80, 0.84], 0.45));
                    }
                    g.set(x, y, z, c);
                }
            }
        }
    }

    // Expressive luminous eyes!
    let eye_cell = MicroVoxelCell {
        solid: true,
        rgb: rgb_u8(blend_rgb(pheno.horn_color, [1.0, 1.0, 1.0], 0.25)),
        roughness: 18,
        metallic: 60,
        emissive: to_u8(1.65 / 3.0),
        sss: 40,
        rainbow: 90,
    };
    g.set(6, 15, 14, eye_cell);
    g.set(11, 15, 14, eye_cell);
    // Dark pupil contrast voxel right below/forward
    let pupil = MicroVoxelCell {
        solid: true,
        rgb: [22, 20, 32],
        roughness: 12,
        metallic: 30,
        emissive: 0,
        sss: 0,
        rainbow: 0,
    };
    g.set(6, 14, 15, pupil);
    g.set(11, 14, 15, pupil);

    // Pointed alert equine ears
    for dy in 0..4i32 {
        let ear = coat_voxel_cell(pheno, 6, 17 + dy, 10, diet_cocoa, diet_rainbow);
        g.set(6, 17 + dy, 10 - (dy / 2), ear);
        g.set(11, 17 + dy, 10 - (dy / 2), ear);
        if dy < 2 {
            g.set(7, 17 + dy, 10, ear);
            g.set(10, 17 + dy, 10, ear);
        }
    }

    // Forelock tuft framing the horn base
    let forelock = mane_voxel_cell(pheno, 0.15);
    g.set(8, 17, 13, forelock);
    g.set(9, 17, 13, forelock);
    g.set(8, 18, 12, forelock);

    // 3. GENETIC MICRO-VOXEL HORN! (6 distinct sculpted silhouettes with HDR emissive glow!)
    let horn_cell = |t: f32, accent: bool| -> MicroVoxelCell {
        let col = if accent {
            blend_rgb(pheno.horn_color, [1.0, 0.98, 1.0], 0.45)
        } else {
            blend_rgb(pheno.horn_color, rainbow_spectral(t * 0.8), if pheno.horn == HornAllele::CrystalPrism { 0.65 } else { 0.2 })
        };
        MicroVoxelCell {
            solid: true,
            rgb: rgb_u8(col),
            roughness: 24,
            metallic: 125,
            emissive: to_u8((1.2 + t * 1.45) / 3.0),
            sss: 185,
            rainbow: if pheno.horn == HornAllele::CrystalPrism { 220 } else { 90 },
        }
    };

    match pheno.horn {
        HornAllele::SpiralPearl => {
            for s in 0..12i32 {
                let t = s as f32 / 11.0;
                let hy = 17 + s;
                let hz = 14 + (s * 2) / 3;
                let twist = (s % 4) as i32;
                let c = horn_cell(t, twist == 0);
                g.set(8, hy, hz, c);
                if s < 8 {
                    g.set(9, hy, hz, horn_cell(t, twist == 2));
                }
            }
        }
        HornAllele::CrystalPrism => {
            for s in 0..13i32 {
                let t = s as f32 / 12.0;
                let hy = 17 + s;
                let hz = 14 + (s * 3) / 5;
                g.set(8, hy, hz, horn_cell(t, true));
                g.set(9, hy, hz, horn_cell(t, false));
                if s >= 2 && s <= 7 {
                    g.set(8, hy, hz + 1, horn_cell(t, true));
                    g.set(7 + (s % 3), hy, hz, horn_cell(t, true));
                }
            }
        }
        HornAllele::SolarLance => {
            for s in 0..14i32 {
                let t = s as f32 / 13.0;
                let hy = 17 + s;
                let hz = 14 + (s * 3) / 4;
                g.set(8, hy, hz, horn_cell(t, s % 2 == 0));
                if s < 6 {
                    g.set(9, hy, hz, horn_cell(t, true));
                }
            }
        }
        HornAllele::TwinHelix => {
            for s in 0..13i32 {
                let t = s as f32 / 12.0;
                let hy = 17 + s;
                let hz = 14 + (s * 2) / 3;
                let ang = t * std::f32::consts::TAU * 1.5;
                let ox = (ang.cos() * (1.2 - t * 0.7)).round() as i32;
                g.set(8 + ox, hy, hz, horn_cell(t, true));
                g.set(9 - ox, hy, hz, horn_cell(t, false));
            }
        }
        HornAllele::YggdrasilAntler => {
            // Majestic crown-antler branching horn with glowing golden-emerald tips!
            for s in 0..11i32 {
                let t = s as f32 / 10.0;
                let hy = 17 + s;
                let hz = 14 + s / 2;
                g.set(8, hy, hz, horn_cell(t, false));
                g.set(9, hy, hz, horn_cell(t, false));
                if s >= 4 {
                    let spread = (s - 3).min(4);
                    g.set(8 - spread, hy + 1, hz - 1, horn_cell(t, true));
                    g.set(9 + spread, hy + 1, hz - 1, horn_cell(t, true));
                }
                if s == 7 || s == 9 {
                    g.set(5, hy + 2, hz, horn_cell(1.0, true));
                    g.set(12, hy + 2, hz, horn_cell(1.0, true));
                }
            }
        }
        HornAllele::ObsidianLightning => {
            for s in 0..13i32 {
                let t = s as f32 / 12.0;
                let hy = 17 + s;
                let hz = 14 + (s * 2) / 3;
                let zig = if (s / 3) % 2 == 0 { 0 } else { 1 };
                g.set(8 + zig, hy, hz, horn_cell(t, s % 2 == 0));
                if s < 9 {
                    g.set(8, hy, hz + zig, horn_cell(t, true));
                }
            }
        }
    }

    g.build_mesh([8.5, 2.0, 6.0], UNICORN_MICRO_SCALE)
}

fn build_leg(pheno: &Phenotype, diet_cocoa: f32, diet_rainbow: f32) -> MeshBuffers {
    // Pivot at hip/shoulder top (x=2.5, y=13.5, z=2.5), extends down to glowing hoof at y=0!
    let mut g = MicroGrid::new(5, 15, 5);
    let hoof_col = blend_rgb(pheno.horn_color, [1.0, 0.94, 0.80], 0.35);
    let hoof_cell = MicroVoxelCell {
        solid: true,
        rgb: rgb_u8(hoof_col),
        roughness: 38,
        metallic: 145,
        emissive: to_u8((0.65 + pheno.bioluminescence * 0.8) / 3.0),
        sss: 60,
        rainbow: 110,
    };

    for y in 0..14i32 {
        let is_hoof = y <= 2;
        let is_upper = y >= 9;
        for z in 1..4i32 {
            for x in 1..4i32 {
                if !is_upper && !is_hoof && (x == 1 || x == 3) && (z == 1 || z == 3) {
                    continue; // Sleek refined equine cannon bone
                }
                if is_hoof {
                    g.set(x, y, z, hoof_cell);
                } else {
                    g.set(x, y, z, coat_voxel_cell(pheno, x, y, z, diet_cocoa, diet_rainbow));
                }
            }
        }
        // Silky fetlock feathering right above the hoof!
        if y == 3 || y == 4 {
            g.set(2, y, 0, mane_voxel_cell(pheno, 0.8));
        }
    }
    g.build_mesh([2.5, 13.5, 2.5], UNICORN_MICRO_SCALE)
}

fn build_tail(pheno: &Phenotype) -> MeshBuffers {
    // Lush sweeping micro-voxel tail curving backward (-Z) and down (-Y) from pivot (3, 13, 12)
    let mut g = MicroGrid::new(7, 15, 14);
    for s in 0..13i32 {
        let t = s as f32 / 12.0;
        let z = 12 - s;
        let y = 13 - ((t * t * 11.5).round() as i32);
        let width: i32 = if s > 2 && s < 10 { 1 } else { 0 };
        let cell = mane_voxel_cell(pheno, t);
        for dx in -width..=width {
            for dy in -1i32..=1i32 {
                if (dx.abs() + dy.abs()) <= 1 + width {
                    g.set(3 + dx, y + dy, z, cell);
                }
            }
        }
    }
    g.build_mesh([3.5, 13.0, 12.5], UNICORN_MICRO_SCALE)
}

fn build_wings(pheno: &Phenotype) -> (MeshBuffers, MeshBuffers) {
    if pheno.wings == WingAllele::None {
        return (MeshBuffers::default(), MeshBuffers::default());
    }

    let make_side = |sign: i32| -> MeshBuffers {
        // Wing pivot at shoulder attachment (x=1 for +X left wing, x=18 for -X right wing)
        let mut g = MicroGrid::new(20, 16, 16);
        let origin_x = if sign > 0 { 1 } else { 18 };

        match pheno.wings {
            WingAllele::None => {}
            WingAllele::CrystalGlider => {
                for s in 0..11i32 {
                    let t = s as f32 / 10.0;
                    let x = origin_x + sign * s;
                    let y_top = 7 + (s * 2) / 3;
                    let z_lead = 12 - s / 2;
                    let chord = (5 - s / 3).max(2);
                    for dz in 0..chord {
                        let cell = MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(blend_rgb(pheno.horn_color, [0.85, 0.98, 1.0], 0.4 + t * 0.4)),
                            roughness: 22,
                            metallic: 90,
                            emissive: to_u8((0.95 + t * 0.8) / 3.0),
                            sss: 210,
                            rainbow: 185,
                        };
                        g.set(x, y_top - dz / 2, z_lead - dz, cell);
                    }
                }
            }
            WingAllele::FeatheredAlicorn => {
                // Majestic swept feathered alicorn wing with layered primary micro-voxel feathers!
                for s in 0..16i32 {
                    let t = s as f32 / 15.0;
                    let x = origin_x + sign * s;
                    let arch_y = 6 + ((t * std::f32::consts::PI * 0.72).sin() * 7.5).round() as i32;
                    let lead_z = 13 - (s * 3) / 5;
                    let span_z = (8 - s / 3).max(3);
                    for dz in 0..span_z {
                        let ft = dz as f32 / span_z as f32;
                        // Feathered notched trailing edge
                        if dz == span_z - 1 && s % 2 == 1 {
                            continue;
                        }
                        let col = if ft > 0.62 {
                            blend_rgb(pheno.horn_color, [1.0, 0.98, 1.0], 0.35)
                        } else {
                            blend_rgb(pheno.coat_primary, [1.0, 0.99, 1.0], 0.55)
                        };
                        let cell = MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 112,
                            metallic: 22,
                            emissive: to_u8((0.08 + ft * 0.32 * pheno.bioluminescence) / 3.0),
                            sss: 195,
                            rainbow: if pheno.sheen == SheenAllele::PrismaticRainbow { 115 } else { 35 },
                        };
                        g.set(x, arch_y - (dz / 3), lead_z - dz, cell);
                    }
                }
            }
            WingAllele::PrismButterfly => {
                // Radiant stained-glass rainbow butterfly wings with glowing veins!
                for s in 0..15i32 {
                    let t = s as f32 / 14.0;
                    let x = origin_x + sign * s;
                    for dy in -4..=7i32 {
                        for dz in -5..=4i32 {
                            let lobe = (t - 0.55).hypot((dy as f32 - 2.0) / 7.0);
                            let lower_lobe = (t - 0.42).hypot((dy as f32 + 2.5) / 5.0);
                            if (lobe < 0.48 || lower_lobe < 0.36) && dz.abs() == 0 {
                                let is_edge = lobe > 0.41 || lower_lobe > 0.30;
                                let col = if is_edge {
                                    [0.18, 0.14, 0.28]
                                } else {
                                    rainbow_spectral(t * 0.9 + (dy as f32) * 0.05)
                                };
                                let cell = MicroVoxelCell {
                                    solid: true,
                                    rgb: rgb_u8(col),
                                    roughness: 28,
                                    metallic: 75,
                                    emissive: to_u8((if is_edge { 0.1 } else { 1.35 }) / 3.0),
                                    sss: 230,
                                    rainbow: 235,
                                };
                                g.set(x, 6 + dy, 9 - s / 3 + dz, cell);
                            }
                        }
                    }
                }
            }
        }
        g.build_mesh([origin_x as f32 + 0.5, 6.5, 11.5], UNICORN_MICRO_SCALE)
    };

    (make_side(1), make_side(-1))
}

/// Pre-built ultra-fine micro-voxel meshes for all 5 food types + 4 Magic Candies!
/// Indices exposed to WebGL2 (`group = 1.0`):
/// `0` Cocoa Puffs, `1..=6` Rainbow Cereal, `7` Starlight Moss, `8` Yggdrasil Apple, `9` Prism Kelp,
/// `10` Peppermint Swirl Candy, `11` Purple Sparkle Fizz Star, `12` Rainbow Prism Gummy, `13` Sour Uranium Isotope Pop!
pub struct FoodMeshBank {
    pub cocoa_puffs: MeshBuffers,
    pub rainbow_cereal: [MeshBuffers; 6],
    pub starlight_moss: MeshBuffers,
    pub yggdrasil_apple: MeshBuffers,
    pub prism_kelp: MeshBuffers,
    pub candy_peppermint: MeshBuffers,
    pub candy_purple_sparkle: MeshBuffers,
    pub candy_rainbow_gummy: MeshBuffers,
    pub candy_uranium_pop: MeshBuffers,
}

pub fn build_food_mesh_bank() -> FoodMeshBank {
    FoodMeshBank {
        cocoa_puffs: build_cocoa_puffs_mesh(),
        rainbow_cereal: [
            build_rainbow_cereal_mesh(0),
            build_rainbow_cereal_mesh(1),
            build_rainbow_cereal_mesh(2),
            build_rainbow_cereal_mesh(3),
            build_rainbow_cereal_mesh(4),
            build_rainbow_cereal_mesh(5),
        ],
        starlight_moss: build_starlight_moss_mesh(),
        yggdrasil_apple: build_yggdrasil_apple_mesh(),
        prism_kelp: build_prism_kelp_mesh(),
        candy_peppermint: build_candy_peppermint_mesh(),
        candy_purple_sparkle: build_candy_purple_sparkle_mesh(),
        candy_rainbow_gummy: build_candy_rainbow_gummy_mesh(),
        candy_uranium_pop: build_candy_uranium_pop_mesh(),
    }
}

/// Rich bumpy chocolate micro-voxel Cocoa Puffs pile (cluster of 7 crispy puffed chocolate spheres!)
fn build_cocoa_puffs_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(16, 12, 16);
    let centers: [(f32, f32, f32, f32); 7] = [
        (8.0, 3.0, 8.0, 2.7),
        (4.5, 2.6, 6.2, 2.4),
        (11.3, 2.7, 6.6, 2.4),
        (6.0, 2.6, 11.0, 2.4),
        (10.6, 2.6, 10.6, 2.3),
        (7.8, 6.2, 7.6, 2.5),
        (9.8, 5.4, 9.2, 2.0),
    ];

    for y in 0..12i32 {
        for z in 0..16i32 {
            for x in 0..16i32 {
                let mut hit = false;
                for &(cx, cy, cz, rad) in &centers {
                    let d = ((x as f32 - cx).powi(2) + (y as f32 - cy).powi(2) + (z as f32 - cz).powi(2)).sqrt();
                    let puff_bump = (hash3(x, y, z) - 0.5) * 0.65;
                    if d <= rad + puff_bump {
                        hit = true;
                        break;
                    }
                }
                if hit {
                    let h = hash3(x * 3, y * 5, z * 7);
                    // Crispy dark-cocoa & milk-chocolate micro-voxel shades + warm cocoa sugar flecks!
                    let col = if h > 0.85 {
                        [0.48, 0.28, 0.16]
                    } else if h > 0.35 {
                        [0.34, 0.17, 0.08]
                    } else {
                        [0.24, 0.11, 0.05]
                    };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 112,
                            metallic: 12,
                            emissive: 10,
                            sss: 35,
                            rainbow: 0,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([8.0, 0.5, 8.0], 0.044)
}

/// Iconic sculpted hollow micro-voxel Rainbow Cereal cluster (3 stacked colorful frosted torus O-rings!)
fn build_rainbow_cereal_mesh(variant: usize) -> MeshBuffers {
    let mut g = MicroGrid::new(16, 12, 16);
    let palette: [[f32; 3]; 6] = [
        [1.00, 0.22, 0.30], // Berry Red
        [1.00, 0.58, 0.14], // Tangerine Orange
        [1.00, 0.90, 0.18], // Lemon Gold
        [0.24, 0.90, 0.42], // Lime Emerald
        [0.20, 0.82, 1.00], // Sky Blue-Raspberry
        [0.78, 0.34, 1.00], // Grape Violet
    ];

    // 3 overlapping hollow micro-voxel torus cereal rings in vivid rainbow colors!
    let rings: [(f32, f32, f32, f32, f32, usize); 3] = [
        (6.4, 2.2, 6.8, 3.3, 1.25, variant % 6),
        (10.0, 2.2, 9.6, 3.2, 1.25, (variant + 2) % 6),
        (8.0, 5.2, 8.0, 3.3, 1.28, (variant + 4) % 6),
    ];

    for y in 0..12i32 {
        for z in 0..16i32 {
            for x in 0..16i32 {
                for &(cx, cy, cz, major_r, minor_r, ci) in &rings {
                    let dx = x as f32 - cx;
                    let dz = z as f32 - cz;
                    let dy = y as f32 - cy;
                    let radial = (dx * dx + dz * dz).sqrt() - major_r;
                    let tube_d = (radial * radial + dy * dy).sqrt();
                    if tube_d <= minor_r {
                        let is_frosting = dy > 0.35 && hash3(x, y, z) > 0.62;
                        let col = if is_frosting {
                            blend_rgb(palette[ci], [1.0, 0.99, 1.0], 0.62)
                        } else {
                            palette[ci]
                        };
                        g.set(
                            x, y, z,
                            MicroVoxelCell {
                                solid: true,
                                rgb: rgb_u8(col),
                                roughness: if is_frosting { 34 } else { 58 },
                                metallic: 20,
                                emissive: to_u8(0.68 / 3.0),
                                sss: 120,
                                rainbow: 125,
                            },
                        );
                    }
                }
            }
        }
    }
    g.build_mesh([8.0, 0.8, 8.0], 0.045)
}

fn build_starlight_moss_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(14, 10, 14);
    for y in 0..9i32 {
        for z in 1..13i32 {
            for x in 1..13i32 {
                let d = ((x as f32 - 6.5).powi(2) + (z as f32 - 6.5).powi(2)).sqrt();
                let h = 2.5 + (6.0 - d).max(0.0) * 0.7 + hash3(x, 0, z) * 2.2;
                if (y as f32) < h && d < 5.6 {
                    let tip = (y as f32) > h - 1.3;
                    let col = if tip { [0.46, 1.0, 0.88] } else { [0.16, 0.64, 0.50] };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 95,
                            metallic: 12,
                            emissive: to_u8((if tip { 1.45 } else { 0.35 }) / 3.0),
                            sss: 175,
                            rainbow: 50,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([7.0, 0.5, 7.0], 0.048)
}

fn build_yggdrasil_apple_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(12, 13, 12);
    for y in 1..10i32 {
        for z in 1..11i32 {
            for x in 1..11i32 {
                let dx = (x as f32 - 5.5) / 4.0;
                let dy = (y as f32 - 5.2) / 3.8;
                let dz = (z as f32 - 5.5) / 4.0;
                if dx * dx + dy * dy + dz * dz <= 1.0 {
                    let top_dimple = y >= 8 && (dx * dx + dz * dz) < 0.18;
                    if !top_dimple {
                        g.set(
                            x, y, z,
                            MicroVoxelCell {
                                solid: true,
                                rgb: [255, 212, 72],
                                roughness: 28,
                                metallic: 175,
                                emissive: to_u8(1.65 / 3.0),
                                sss: 130,
                                rainbow: 45,
                            },
                        );
                    }
                }
            }
        }
    }
    // Stem & glowing aurora leaf
    let stem = MicroVoxelCell { solid: true, rgb: [92, 58, 32], roughness: 190, metallic: 0, emissive: 0, sss: 0, rainbow: 0 };
    let leaf = MicroVoxelCell { solid: true, rgb: [96, 248, 198], roughness: 65, metallic: 30, emissive: to_u8(1.2 / 3.0), sss: 200, rainbow: 90 };
    g.set(5, 9, 5, stem);
    g.set(5, 10, 5, stem);
    g.set(6, 10, 5, leaf);
    g.set(7, 11, 5, leaf);
    g.set(7, 10, 6, leaf);
    g.build_mesh([6.0, 1.0, 6.0], 0.048)
}

fn build_prism_kelp_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(12, 16, 12);
    for strand in 0..3i32 {
        let bx = 4 + strand * 2;
        let bz = 5 + (strand % 2) * 2;
        for y in 0..14i32 {
            let sway = ((y as f32 * 0.55 + strand as f32 * 1.4).sin() * 1.3).round() as i32;
            let col = rainbow_spectral((y as f32) * 0.07 + strand as f32 * 0.25);
            let cell = MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(blend_rgb(col, [0.22, 0.88, 0.78], 0.45)),
                roughness: 52,
                metallic: 25,
                emissive: to_u8(0.85 / 3.0),
                sss: 195,
                rainbow: 190,
            };
            g.set(bx + sway, y, bz, cell);
            if y % 3 == 1 {
                g.set(bx + sway + 1, y, bz + 1, cell);
            }
        }
    }
    g.build_mesh([6.0, 0.5, 6.0], 0.048)
}

pub fn food_kind_index(kind: DietKind) -> usize {
    kind as usize
}

/// Ultra-fine articulated micro-voxel Magic Sea Turtle for surfing Rainbow Waves & Tsunamis!
/// Built at 0.068m micro-voxels (~3.1m long, ~2.5m wide shell for a unicorn to surf proudly on top!).
pub struct TurtleMeshes {
    pub shell_body: MeshBuffers,
    pub head: MeshBuffers,
    pub flipper_left: MeshBuffers,
    pub flipper_right: MeshBuffers,
}

pub const TURTLE_MICRO_SCALE: f32 = 0.068;

pub fn build_turtle_meshes() -> TurtleMeshes {
    TurtleMeshes {
        shell_body: build_turtle_shell(),
        head: build_turtle_head(),
        flipper_left: build_turtle_flipper(1),
        flipper_right: build_turtle_flipper(-1),
    }
}

fn build_turtle_shell() -> MeshBuffers {
    // Grid: X=28 (center 14), Y=14 (bottom 2..top 12), Z=34 (center 17, +Z forward)
    let mut g = MicroGrid::new(28, 14, 34);
    for y in 2..13i32 {
        for z in 2..32i32 {
            for x in 2..26i32 {
                let nx = (x as f32 - 13.5) / 11.2;
                let nz = (z as f32 - 16.5) / 14.0;
                let r2 = nx * nx + nz * nz;
                if r2 > 1.0 {
                    continue;
                }
                let dome_h = 2.0 + (1.0 - r2).sqrt() * 8.6;
                let yf = y as f32;
                if yf >= 2.0 && yf <= dome_h {
                    let is_belly = y <= 3;
                    let is_rim = r2 > 0.78 && y <= 5;
                    // Hexagonal glowing prismatic scute pattern on the domed carapace!
                    let scute_x = ((x as f32 * 0.58).sin()).abs();
                    let scute_z = ((z as f32 * 0.48 + (x as f32 * 0.25).sin()).sin()).abs();
                    let is_ridge = (scute_x > 0.88 || scute_z > 0.88) && yf > dome_h - 1.3;
                    let is_crest = nx.abs() < 0.14 && yf > dome_h - 1.2;

                    let cell = if is_belly {
                        MicroVoxelCell {
                            solid: true,
                            rgb: [236, 224, 178],
                            roughness: 135,
                            metallic: 20,
                            emissive: 10,
                            sss: 60,
                            rainbow: 0,
                        }
                    } else if is_rim {
                        MicroVoxelCell {
                            solid: true,
                            rgb: [255, 206, 78],
                            roughness: 46,
                            metallic: 165,
                            emissive: to_u8(0.95 / 3.0),
                            sss: 60,
                            rainbow: 85,
                        }
                    } else if is_crest || is_ridge {
                        let spec = rainbow_spectral((z as f32) * 0.045 + (x as f32) * 0.03);
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(blend_rgb(spec, [0.35, 1.0, 0.92], 0.45)),
                            roughness: 28,
                            metallic: 95,
                            emissive: to_u8(1.55 / 3.0),
                            sss: 180,
                            rainbow: 220,
                        }
                    } else {
                        let emerald = blend_rgb([0.08, 0.46, 0.44], [0.18, 0.72, 0.62], hash3(x, y, z));
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(emerald),
                            roughness: 64,
                            metallic: 38,
                            emissive: to_u8(0.24 / 3.0),
                            sss: 95,
                            rainbow: 110,
                        }
                    };
                    g.set(x, y, z, cell);
                }
            }
        }
    }
    // Cute tapered sea-turtle tail at -Z
    for s in 0..5i32 {
        let col = [46, 176, 150];
        let c = MicroVoxelCell { solid: true, rgb: col, roughness: 90, metallic: 18, emissive: 22, sss: 80, rainbow: 65 };
        g.set(13, 3, 2 - s / 2, c);
        g.set(14, 3, 2 - s / 2, c);
    }
    g.build_mesh([14.0, 3.0, 17.0], TURTLE_MICRO_SCALE)
}

fn build_turtle_head() -> MeshBuffers {
    let mut g = MicroGrid::new(12, 10, 14);
    for z in 1..12i32 {
        let t = (z - 1) as f32 / 10.0;
        let rx = 2.6 + (t * std::f32::consts::PI).sin() * 1.1;
        let ry = 2.2 + (t * std::f32::consts::PI).sin() * 0.9;
        let cy = 4.2 + t * 1.2;
        for y in 1..9i32 {
            for x in 1..11i32 {
                let dx = (x as f32 - 5.5) / rx;
                let dy = (y as f32 - cy) / ry;
                if dx * dx + dy * dy <= 1.0 {
                    let skin = blend_rgb([0.16, 0.72, 0.62], [0.42, 0.94, 0.82], t * 0.6 + hash3(x, y, z) * 0.3);
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(skin),
                            roughness: 84,
                            metallic: 22,
                            emissive: to_u8(0.30 / 3.0),
                            sss: 120,
                            rainbow: 75,
                        },
                    );
                }
            }
        }
    }
    // Glowing golden-cyan friendly eyes + crown gem!
    let eye = MicroVoxelCell { solid: true, rgb: [255, 232, 108], roughness: 16, metallic: 60, emissive: to_u8(1.8 / 3.0), sss: 60, rainbow: 60 };
    let pupil = MicroVoxelCell { solid: true, rgb: [18, 22, 34], roughness: 12, metallic: 20, emissive: 0, sss: 0, rainbow: 0 };
    g.set(3, 6, 8, eye);
    g.set(8, 6, 8, eye);
    g.set(3, 6, 9, pupil);
    g.set(8, 6, 9, pupil);
    let gem = MicroVoxelCell { solid: true, rgb: [120, 245, 255], roughness: 14, metallic: 120, emissive: to_u8(2.2 / 3.0), sss: 160, rainbow: 240 };
    g.set(5, 8, 7, gem);
    g.set(6, 8, 7, gem);
    g.set(5, 9, 7, gem);
    g.build_mesh([6.0, 4.0, 1.5], TURTLE_MICRO_SCALE)
}

fn build_turtle_flipper(sign: i32) -> MeshBuffers {
    let mut g = MicroGrid::new(18, 6, 12);
    let ox = if sign > 0 { 1 } else { 16 };
    for s in 0..14i32 {
        let t = s as f32 / 13.0;
        let x = ox + sign * s;
        let chord = ((1.0 - t * 0.58) * 6.5).round() as i32;
        let z_lead = 9 - (s / 2);
        for dz in 0..chord.max(2) {
            let lead = dz == 0;
            let col = if lead {
                rainbow_spectral(t * 0.85 + 0.35)
            } else {
                blend_rgb([0.14, 0.68, 0.60], [0.32, 0.90, 0.84], t)
            };
            let cell = MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(col),
                roughness: if lead { 34 } else { 76 },
                metallic: if lead { 80 } else { 20 },
                emissive: to_u8((if lead { 1.35 } else { 0.32 }) / 3.0),
                sss: 140,
                rainbow: if lead { 210 } else { 85 },
            };
            g.set(x, 2, z_lead - dz, cell);
            if s < 8 && dz < chord - 1 {
                g.set(x, 3, z_lead - dz, cell);
            }
        }
    }
    g.build_mesh([ox as f32 + 0.5, 2.5, 8.0], TURTLE_MICRO_SCALE)
}

// =============================================================================
// SCULPTED MICRO-VOXEL MAGIC CANDIES (COLLECT TO POOP URANIUM & AI CORES!)
// =============================================================================

/// [sub_id 10] Iconic Red-and-White Swirled Peppermint Candy Disc with shiny twisted wrappers!
fn build_candy_peppermint_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(20, 14, 10);
    for y in 1..13i32 {
        for x in 1..19i32 {
            for z in 2..8i32 {
                let dx = x as f32 - 9.5;
                let dy = y as f32 - 6.5;
                let dz = (z as f32 - 4.5) * 1.45;
                let r = (dx * dx + dy * dy).sqrt();
                if r <= 5.2 && (r * r / 27.0 + dz * dz / 7.5) <= 1.0 {
                    let ang = dy.atan2(dx) + r * 0.62;
                    let stripe = (ang * 3.0).sin() > 0.0;
                    let col = if stripe { [0.98, 0.14, 0.24] } else { [0.99, 0.98, 1.0] };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 28,
                            metallic: 24,
                            emissive: to_u8(0.95 / 3.0),
                            sss: 145,
                            rainbow: 35,
                        },
                    );
                } else if dx.abs() > 4.6 && dx.abs() < 8.8 && (dy.abs() <= (dx.abs() - 3.6) * 0.85) && z == 4 || (dx.abs() > 4.6 && dx.abs() < 8.8 && (dy.abs() <= (dx.abs() - 3.6) * 0.75) && z == 5) {
                    // Flared candy wrapper ends!
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: [255, 224, 240],
                            roughness: 22,
                            metallic: 80,
                            emissive: to_u8(0.75 / 3.0),
                            sss: 190,
                            rainbow: 140,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([9.5, 1.0, 4.5], 0.056)
}

/// [sub_id 11] Radiant Purple Sparkle Fizz Star-Gem Candy!
fn build_candy_purple_sparkle_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(16, 16, 16);
    for y in 1..15i32 {
        for z in 1..15i32 {
            for x in 1..15i32 {
                let dx = (x as f32 - 7.5).abs();
                let dy = (y as f32 - 7.5).abs();
                let dz = (z as f32 - 7.5).abs();
                // Sharp faceted 3D 6-pointed star-octahedron crystal candy!
                let core = dx + dy + dz <= 7.2;
                let spike_x = dx <= 6.8 && (dy + dz) <= 2.4;
                let spike_y = dy <= 6.8 && (dx + dz) <= 2.4;
                let spike_z = dz <= 6.8 && (dx + dy) <= 2.4;
                if core || spike_x || spike_y || spike_z {
                    let edge = (dx + dy + dz) > 5.2 || dx > 4.5 || dy > 4.5 || dz > 4.5;
                    let col = if edge {
                        [0.95, 0.56, 1.00]
                    } else {
                        [0.58, 0.18, 0.98]
                    };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 16,
                            metallic: 96,
                            emissive: to_u8((if edge { 2.4 } else { 1.55 }) / 3.0),
                            sss: 195,
                            rainbow: 155,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([7.5, 1.0, 7.5], 0.056)
}

/// [sub_id 12] Iridescent Layered Rainbow Prism Gummy Gem Candy!
fn build_candy_rainbow_gummy_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(14, 16, 14);
    for y in 1..15i32 {
        let t = (y - 1) as f32 / 13.0;
        let rad = 1.6 + (t * std::f32::consts::PI).sin() * 4.4;
        for z in 1..13i32 {
            for x in 1..13i32 {
                let d = ((x as f32 - 6.5).powi(2) + (z as f32 - 6.5).powi(2)).sqrt();
                if d <= rad {
                    let spec = rainbow_spectral(t * 1.15);
                    let sparkle = hash3(x, y, z) > 0.80;
                    let col = if sparkle { [1.0, 0.98, 1.0] } else { spec };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 18,
                            metallic: 55,
                            emissive: to_u8((if sparkle { 2.3 } else { 1.35 }) / 3.0),
                            sss: 215,
                            rainbow: 240,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([6.5, 1.0, 6.5], 0.056)
}

/// [sub_id 13] Electric Neon-Lime Sour Uranium Isotope Candy Pop with Atomic Orbit Rings!
fn build_candy_uranium_pop_mesh() -> MeshBuffers {
    let mut g = MicroGrid::new(16, 16, 16);
    for y in 1..15i32 {
        for z in 1..15i32 {
            for x in 1..15i32 {
                let dx = x as f32 - 7.5;
                let dy = y as f32 - 7.5;
                let dz = z as f32 - 7.5;
                let r = (dx * dx + dy * dy + dz * dz).sqrt();
                let in_core = r <= 3.6;
                // Two tilted glowing purple-cyan atomic electron rings around the green uranium core!
                let ring1 = ((dx.hypot(dz) - 5.8).abs() <= 0.85) && (dy - dx * 0.45).abs() <= 0.85;
                let ring2 = ((dy.hypot(dz) - 5.8).abs() <= 0.85) && (dx + dy * 0.45).abs() <= 0.85;
                if in_core {
                    let bright = r > 2.5;
                    let col = if bright { [0.46, 1.0, 0.24] } else { [0.18, 0.92, 0.14] };
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 18,
                            metallic: 110,
                            emissive: to_u8(2.65 / 3.0),
                            sss: 210,
                            rainbow: 30,
                        },
                    );
                } else if ring1 || ring2 {
                    g.set(
                        x, y, z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: [210, 108, 255],
                            roughness: 16,
                            metallic: 120,
                            emissive: to_u8(2.4 / 3.0),
                            sss: 180,
                            rainbow: 180,
                        },
                    );
                }
            }
        }
    }
    g.build_mesh([7.5, 1.0, 7.5], 0.058)
}

// =============================================================================
// FINAL BOSS: OMEGA-PRISM, THE CYBER-MECHA AI UNICORN! (Articulated Micro-Voxel)
// =============================================================================

/// Articulated giant Cyber-Mecha AI Unicorn Final Boss (`group = 3.0`, parts `0..=5`)!
pub fn build_ai_boss_meshes() -> UnicornMeshes {
    let armor = |x: i32, y: i32, z: i32, core_glow: bool| -> MicroVoxelCell {
        if core_glow {
            // Blazing radioactive Uranium-235 chest reactor core!
            return MicroVoxelCell {
                solid: true,
                rgb: [82, 255, 58],
                roughness: 14,
                metallic: 130,
                emissive: to_u8(2.9 / 3.0),
                sss: 210,
                rainbow: 40,
            };
        }
        let circuit = ((x + y * 2 + z) % 5 == 0) && (x % 2 == 0 || z % 3 == 0);
        if circuit {
            let violet = (z % 2) == 0;
            MicroVoxelCell {
                solid: true,
                rgb: if violet { [214, 88, 255] } else { [68, 238, 255] },
                roughness: 16,
                metallic: 120,
                emissive: to_u8(2.55 / 3.0),
                sss: 165,
                rainbow: 175,
            }
        } else {
            let panel = ((x / 3 + z / 4) % 2) == 0;
            MicroVoxelCell {
                solid: true,
                rgb: if panel { [36, 40, 58] } else { [186, 198, 224] },
                roughness: if panel { 44 } else { 24 },
                metallic: 235,
                emissive: 18,
                sss: 0,
                rainbow: 42,
            }
        }
    };

    // 0. Cyber-Mecha Torso with glowing Uranium-235 Chest Reactor & Neural Spine!
    let torso = {
        let mut g = MicroGrid::new(14, 14, 26);
        for z in 2..24i32 {
            let tz = (z as f32 - 13.0) / 10.5;
            let rx = 4.5 + 0.7 * (tz * 2.4).cos() - tz * tz * 1.4;
            let ry = 4.6 + 0.55 * tz - tz * tz * 1.3;
            let cy = 6.2 + (if tz > 0.3 { (tz - 0.3) * 1.3 } else { 0.0 }) - tz * tz * 0.4;
            for y in 1..13i32 {
                for x in 1..13i32 {
                    let dx = (x as f32 - 6.5) / rx.max(1.2);
                    let dy = (y as f32 - cy) / ry.max(1.2);
                    if dx * dx + dy * dy <= 1.0 {
                        let reactor = z >= 18 && z <= 23 && (x - 6).abs() <= 2 && (y - 6).abs() <= 2;
                        g.set(x, y, z, armor(x, y, z, reactor));
                    }
                }
            }
        }
        // Glowing AI neural spine fins along dorsal back!
        for z in 6..23i32 {
            let spec = rainbow_spectral((z - 6) as f32 / 17.0);
            let fin = MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(blend_rgb(spec, [0.80, 0.32, 1.0], 0.55)),
                roughness: 16,
                metallic: 120,
                emissive: to_u8(2.6 / 3.0),
                sss: 180,
                rainbow: 210,
            };
            g.set(6, 11, z, fin);
            g.set(7, 11, z, fin);
            if z % 2 == 0 {
                g.set(6, 12, z, fin);
                g.set(7, 12, z, fin);
            }
        }
        g.build_mesh([7.0, 6.0, 13.0], UNICORN_MICRO_SCALE)
    };

    // 1. Cyber-Head with Glowing Red-Violet Visor & Twin Plasma-Prism AI Laser Horn!
    let head_neck = {
        let mut g = MicroGrid::new(18, 34, 26);
        for step in 0..12i32 {
            let t = step as f32 / 11.0;
            let ny = 2.0 + t * 11.5;
            let nz = 6.0 + t * 4.2;
            let rx = 2.8 - t * 0.65;
            let rz = 3.2 - t * 0.75;
            for y in (ny as i32 - 1)..=(ny as i32 + 1) {
                for z in (nz as i32 - 4)..=(nz as i32 + 4) {
                    for x in 5..13i32 {
                        let dx = (x as f32 - 8.5) / rx;
                        let dz = (z as f32 - nz) / rz;
                        if dx * dx + dz * dz <= 1.0 {
                            g.set(x, y, z, armor(x, y, z, false));
                        }
                    }
                }
            }
            // Electric violet server-blade neck mane!
            let mz = (nz - rz - 0.6).round() as i32;
            let blade = MicroVoxelCell {
                solid: true,
                rgb: [204, 78, 255],
                roughness: 16,
                metallic: 110,
                emissive: to_u8(2.4 / 3.0),
                sss: 170,
                rainbow: 195,
            };
            g.set(8, ny as i32, mz, blade);
            g.set(9, ny as i32, mz, blade);
            g.set(8, ny as i32, mz - 1, blade);
            g.set(9, ny as i32, mz - 2, blade);
        }
        // Angular mecha-equine head
        for z in 9..22i32 {
            let tz = (z - 9) as f32 / 12.0;
            let cy = 15.2 - tz * 3.2;
            let rx = 2.7 - tz * 1.1;
            let ry = 2.8 - tz * 1.2;
            for y in 9..19i32 {
                for x in 5..13i32 {
                    let dx = (x as f32 - 8.5) / rx.max(1.0);
                    let dy = (y as f32 - cy) / ry.max(1.0);
                    if dx * dx + dy * dy <= 1.0 {
                        g.set(x, y, z, armor(x, y, z, false));
                    }
                }
            }
        }
        // Blazing crimson-magenta AI scanner visor across eyes!
        let visor = MicroVoxelCell {
            solid: true,
            rgb: [255, 52, 168],
            roughness: 10,
            metallic: 160,
            emissive: to_u8(2.95 / 3.0),
            sss: 180,
            rainbow: 140,
        };
        for x in 5..=12i32 {
            g.set(x, 15, 15, visor);
            g.set(x, 14, 16, visor);
        }
        // Crown antennae ears
        for dy in 0..5i32 {
            let ant = armor(6, 17 + dy, 10, dy == 4);
            g.set(6, 17 + dy, 10 - dy / 2, ant);
            g.set(11, 17 + dy, 10 - dy / 2, ant);
        }
        // Colossal 16-voxel Plasma Singularity Horn with orbiting purple-green energy!
        for s in 0..16i32 {
            let t = s as f32 / 15.0;
            let hy = 17 + s;
            let hz = 14 + (s * 2) / 3;
            let col = if s % 3 == 0 { [0.35, 1.0, 0.25] } else { rainbow_spectral(t * 1.4) };
            let hc = MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(col),
                roughness: 12,
                metallic: 150,
                emissive: to_u8(2.95 / 3.0),
                sss: 210,
                rainbow: 230,
            };
            g.set(8, hy, hz, hc);
            g.set(9, hy, hz, hc);
            if s >= 3 && s <= 11 {
                let ang = t * std::f32::consts::TAU * 2.0;
                let ox = (ang.cos() * 1.6).round() as i32;
                g.set(8 + ox, hy, hz, hc);
            }
        }
        g.build_mesh([8.5, 2.0, 6.0], UNICORN_MICRO_SCALE)
    };

    // 2. Armored Cyber-Leg with Neon-Green Uranium Plasma Hoof!
    let leg = {
        let mut g = MicroGrid::new(5, 15, 5);
        for y in 0..14i32 {
            let is_hoof = y <= 2;
            for z in 1..4i32 {
                for x in 1..4i32 {
                    if !is_hoof && y < 9 && (x == 1 || x == 3) && (z == 1 || z == 3) {
                        continue;
                    }
                    g.set(x, y, z, armor(x, y, z, is_hoof));
                }
            }
        }
        g.build_mesh([2.5, 13.5, 2.5], UNICORN_MICRO_SCALE)
    };

    // 3. Plasma Fiber-Optic AI Tail!
    let tail = {
        let mut g = MicroGrid::new(7, 15, 14);
        for s in 0..13i32 {
            let t = s as f32 / 12.0;
            let z = 12 - s;
            let y = 13 - ((t * t * 11.0).round() as i32);
            let col = blend_rgb([0.82, 0.28, 1.0], rainbow_spectral(t), 0.50);
            let cell = MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(col),
                roughness: 16,
                metallic: 120,
                emissive: to_u8(2.6 / 3.0),
                sss: 190,
                rainbow: 215,
            };
            g.set(3, y, z, cell);
            if s > 2 && s < 10 {
                g.set(2, y, z, cell);
                g.set(4, y, z, cell);
            }
        }
        g.build_mesh([3.5, 13.0, 12.5], UNICORN_MICRO_SCALE)
    };

    // 4 & 5. Massive Cyber-Hologram Alicorn Energy Wings!
    let make_cyber_wing = |sign: i32| -> MeshBuffers {
        let mut g = MicroGrid::new(20, 16, 16);
        let ox = if sign > 0 { 1 } else { 18 };
        for s in 0..18i32 {
            let t = s as f32 / 17.0;
            let x = ox + sign * s;
            let arch_y = 6 + ((t * std::f32::consts::PI * 0.72).sin() * 8.0).round() as i32;
            let lead_z = 13 - (s * 3) / 5;
            let span_z = (9 - s / 3).max(3);
            for dz in 0..span_z {
                if dz == span_z - 1 && s % 2 == 1 {
                    continue;
                }
                let is_spar = dz == 0;
                let cell = if is_spar {
                    armor(x, arch_y, lead_z, false)
                } else {
                    let ft = dz as f32 / span_z as f32;
                    let col = if ft > 0.65 {
                        [0.32, 1.0, 0.28]
                    } else {
                        blend_rgb([0.78, 0.26, 1.0], [0.22, 0.92, 1.0], ft)
                    };
                    MicroVoxelCell {
                        solid: true,
                        rgb: rgb_u8(col),
                        roughness: 14,
                        metallic: 110,
                        emissive: to_u8(2.65 / 3.0),
                        sss: 220,
                        rainbow: 225,
                    }
                };
                g.set(x, arch_y - dz / 3, lead_z - dz, cell);
            }
        }
        g.build_mesh([ox as f32 + 0.5, 6.5, 11.5], UNICORN_MICRO_SCALE)
    };

    UnicornMeshes {
        torso,
        head_neck,
        leg,
        tail,
        wing_left: make_cyber_wing(1),
        wing_right: make_cyber_wing(-1),
    }
}

// =============================================================================
// LUMINA — VOXELY FEMININE TUTORIAL FAIRY GUIDE (Articulated Micro-Voxel!)
// =============================================================================

/// Articulated micro-voxel feminine Fairy Guide (`group = 4.0`, parts `0=body, 1=wing_left, 2=wing_right`)!
pub struct FairyMeshes {
    pub body: MeshBuffers,
    pub wing_left: MeshBuffers,
    pub wing_right: MeshBuffers,
}

pub const FAIRY_MICRO_SCALE: f32 = 0.032; // Ultra-cute 3.2cm micro-voxels (~0.92m tall hovering fairy!)

pub fn build_fairy_meshes() -> FairyMeshes {
    let skin = MicroVoxelCell {
        solid: true,
        rgb: [255, 224, 214],
        roughness: 110,
        metallic: 6,
        emissive: to_u8(0.35 / 3.0),
        sss: 170,
        rainbow: 15,
    };
    let blush = MicroVoxelCell {
        solid: true,
        rgb: [255, 162, 198],
        roughness: 95,
        metallic: 10,
        emissive: to_u8(0.55 / 3.0),
        sss: 185,
        rainbow: 25,
    };
    let eye_sparkle = MicroVoxelCell {
        solid: true,
        rgb: [120, 232, 255],
        roughness: 12,
        metallic: 80,
        emissive: to_u8(1.85 / 3.0),
        sss: 90,
        rainbow: 120,
    };
    let eye_dark = MicroVoxelCell {
        solid: true,
        rgb: [46, 22, 82],
        roughness: 18,
        metallic: 30,
        emissive: 10,
        sss: 0,
        rainbow: 0,
    };
    let tiara_gold = MicroVoxelCell {
        solid: true,
        rgb: [255, 218, 96],
        roughness: 20,
        metallic: 190,
        emissive: to_u8(2.1 / 3.0),
        sss: 80,
        rainbow: 90,
    };
    let tiara_gem = MicroVoxelCell {
        solid: true,
        rgb: [216, 102, 255],
        roughness: 12,
        metallic: 120,
        emissive: to_u8(2.6 / 3.0),
        sss: 200,
        rainbow: 190,
    };
    let wand_star = MicroVoxelCell {
        solid: true,
        rgb: [255, 234, 118],
        roughness: 12,
        metallic: 160,
        emissive: to_u8(2.85 / 3.0),
        sss: 210,
        rainbow: 210,
    };

    // 0. Feminine Fairy Body: Flared Layered Lavender-Pink Petal Dress, Flowing Golden-Rose Hair, Tiara & Star Wand!
    let body = {
        let mut g = MicroGrid::new(18, 30, 16);

        // Graceful dangling dainty shoes & legs peeking softly under the petal dress (y = 1..6)
        let slipper = MicroVoxelCell {
            solid: true,
            rgb: [255, 132, 212],
            roughness: 42,
            metallic: 60,
            emissive: to_u8(0.95 / 3.0),
            sss: 120,
            rainbow: 110,
        };
        for y in 1..=5i32 {
            let m = if y <= 2 { slipper } else { skin };
            g.set(7, y, 8, m);
            g.set(10, y, 8, m);
            if y == 1 {
                g.set(7, y, 9, slipper);
                g.set(10, y, 9, slipper);
            }
        }

        // Flared scalloped Lavender-Rose Fairy Petal Dress Skirt (y = 4..13)
        for y in 4..=13i32 {
            let t = (y - 4) as f32 / 9.0; // 0 = scalloped hem, 1 = slender waist
            let base_r = 5.2 - t * 3.1;
            for z in 2..14i32 {
                for x in 3..15i32 {
                    let dx = x as f32 - 8.5;
                    let dz = z as f32 - 8.0;
                    let r = dx.hypot(dz);
                    let ang = dz.atan2(dx);
                    // Scalloped 6-petal flower hem flare!
                    let petal = (ang * 6.0).cos() * (1.0 - t) * 0.95;
                    if r <= base_r + petal && (y >= 11 || r >= base_r + petal - 2.2) {
                        let is_hem = y <= 6 || r > base_r + petal - 0.8;
                        let is_sash = y == 13;
                        let col = if is_sash {
                            [1.0, 0.80, 0.24]
                        } else if is_hem {
                            [0.98, 0.44, 0.86] // Crisp rose-magenta scalloped petal edge!
                        } else {
                            blend_rgb([0.62, 0.20, 0.92], [0.96, 0.34, 0.74], t * 0.75 + (ang.sin() * 0.25 + 0.25))
                        };
                        g.set(
                            x, y, z,
                            MicroVoxelCell {
                                solid: true,
                                rgb: rgb_u8(col),
                                roughness: if is_sash { 28 } else { 62 },
                                metallic: if is_sash { 170 } else { 35 },
                                emissive: to_u8((if is_sash { 0.85 } else if is_hem { 0.45 } else { 0.26 }) / 3.0),
                                sss: 165,
                                rainbow: if is_hem { 120 } else { 70 },
                            },
                        );
                    }
                }
            }
        }

        // Fitted Shimmering Bodice & Delicate Shoulders (y = 14..19)
        for y in 14..=18i32 {
            let rx = if y == 14 { 2.1 } else if y <= 16 { 2.5 } else { 2.2 };
            let rz = if y <= 16 { 2.1 } else { 1.8 };
            for z in 5..11i32 {
                for x in 5..13i32 {
                    let dx = (x as f32 - 8.5) / rx;
                    let dz = (z as f32 - 8.0) / rz;
                    if dx * dx + dz * dz <= 1.0 {
                        let is_bodice = y <= 16 || (y == 17 && (x == 7 || x == 10));
                        let cell = if is_bodice {
                            MicroVoxelCell {
                                solid: true,
                                rgb: [212, 84, 228],
                                roughness: 54,
                                metallic: 45,
                                emissive: to_u8(0.32 / 3.0),
                                sss: 145,
                                rainbow: 90,
                            }
                        } else {
                            skin
                        };
                        g.set(x, y, z, cell);
                    }
                }
            }
        }

        // Slender neck
        g.set(8, 19, 8, skin);
        g.set(9, 19, 8, skin);

        // Graceful arms: left arm gently raised, right arm holding glowing Star Fairy Wand!
        for step in 0..4i32 {
            g.set(5 - step / 2, 17 - step / 2, 8 + step / 2, skin);
            g.set(12 + step / 2, 17 + step / 2, 9 + step / 2, skin);
        }
        // Star-Tipped Magic Fairy Wand in right hand (+X, +Z)!
        for ws in 0..7i32 {
            g.set(14, 18 + ws, 11 + ws / 3, tiara_gold);
        }
        // Sparkling 3D Star Tip on Wand!
        for &(ox, oy, oz) in &[(0, 0, 0), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)] {
            g.set(14 + ox, 25 + oy, 13 + oz, if ox == 0 && oy == 0 && oz == 0 { wand_star } else { tiara_gem });
        }

        // Expressive Cute Feminine Head (y = 20..26)
        for y in 20..=26i32 {
            for z in 5..12i32 {
                for x in 5..13i32 {
                    let dx = (x as f32 - 8.5) / 3.1;
                    let dy = (y as f32 - 23.0) / 3.2;
                    let dz = (z as f32 - 8.2) / 3.0;
                    if dx * dx + dy * dy + dz * dz <= 1.0 {
                        g.set(x, y, z, skin);
                    }
                }
            }
        }
        // Cute pointed pixie ears
        g.set(5, 23, 8, skin);
        g.set(4, 24, 7, skin);
        g.set(12, 23, 8, skin);
        g.set(13, 24, 7, skin);

        // Big sparkling feminine fairy eyes & rosy cheeks on +Z face!
        g.set(7, 23, 11, eye_sparkle);
        g.set(7, 24, 11, eye_dark);
        g.set(10, 23, 11, eye_sparkle);
        g.set(10, 24, 11, eye_dark);
        g.set(6, 22, 11, blush);
        g.set(11, 22, 11, blush);
        g.set(8, 21, 11, blush);
        g.set(9, 21, 11, blush);

        // Long Flowing Wavy Golden-Rose & Lavender Hair + Crown Framing Bangs!
        let hair_cell = |y: i32, x: i32| -> MicroVoxelCell {
            let t = ((y - 10) as f32 / 17.0).clamp(0.0, 1.0);
            let col = blend_rgb([0.86, 0.36, 0.88], [0.98, 0.74, 0.34], t * 0.72 + ((x as f32) * 0.1).sin() * 0.12);
            MicroVoxelCell {
                solid: true,
                rgb: rgb_u8(col),
                roughness: 64,
                metallic: 25,
                emissive: to_u8(0.24 / 3.0),
                sss: 140,
                rainbow: 65,
            }
        };
        // Hair crown & side bangs
        for y in 23..=27i32 {
            for z in 4..=11i32 {
                for x in 5..=12i32 {
                    let dx = (x as f32 - 8.5) / 3.6;
                    let dy = (y as f32 - 23.8) / 3.6;
                    let dz = (z as f32 - 7.8) / 3.5;
                    let d2 = dx * dx + dy * dy + dz * dz;
                    if d2 <= 1.0 && d2 >= 0.55 && !(z >= 10 && y <= 24) {
                        g.set(x, y, z, hair_cell(y, x));
                    }
                }
            }
        }
        // Long cascading wavy hair flowing down her back (y = 10..24, z = 4..6)
        for y in 10..=23i32 {
            let wave = (((y as f32) * 0.55).sin() * 1.1).round() as i32;
            let width = if y > 14 { 3 } else { 2 };
            for dx in -width..=width {
                let x = 8 + dx + (if dx >= 0 { 1 } else { 0 });
                let z = 5 - ((23 - y) / 6).min(1) + (if (dx + y) % 3 == 0 { 0 } else { -1 });
                g.set(x + wave / 2, y, z.max(2), hair_cell(y, x));
            }
        }

        // Sparkling Flower-Star Tiara Crown atop her head!
        for x in 6..=11i32 {
            g.set(x, 27, 9, tiara_gold);
        }
        g.set(8, 28, 10, tiara_gem);
        g.set(9, 28, 10, tiara_gem);
        g.set(7, 28, 9, tiara_gold);
        g.set(10, 28, 9, tiara_gold);

        g.build_mesh([8.5, 14.0, 8.0], FAIRY_MICRO_SCALE)
    };

    // 1 & 2. Delicate Iridescent Double-Lobed Butterfly Fairy Wings!
    let make_fairy_wing = |sign: i32| -> MeshBuffers {
        let mut g = MicroGrid::new(16, 18, 8);
        let ox = if sign > 0 { 1 } else { 14 };
        for s in 0..13i32 {
            let t = s as f32 / 12.0;
            let x = ox + sign * s;
            for dy in -6..=8i32 {
                let upper = (t - 0.56).hypot((dy as f32 - 3.2) / 5.4);
                let lower = (t - 0.44).hypot((dy as f32 + 3.2) / 4.2);
                if upper < 0.48 || lower < 0.36 {
                    let is_rim = upper > 0.39 || lower > 0.28;
                    let col = if is_rim {
                        [0.94, 0.38, 0.96] // Crisp orchid-magenta butterfly rim!
                    } else {
                        blend_rgb([0.62, 0.28, 0.98], [0.30, 0.84, 1.0], t * 0.6 + (dy as f32 + 6.0) * 0.03)
                    };
                    let z = 4 - (s / 4);
                    g.set(
                        x,
                        8 + dy,
                        z,
                        MicroVoxelCell {
                            solid: true,
                            rgb: rgb_u8(col),
                            roughness: 22,
                            metallic: 60,
                            emissive: to_u8((if is_rim { 0.88 } else { 0.52 }) / 3.0),
                            sss: 195,
                            rainbow: 185,
                        },
                    );
                }
            }
        }
        g.build_mesh([ox as f32 + 0.5, 8.0, 4.0], FAIRY_MICRO_SCALE)
    };

    FairyMeshes {
        body,
        wing_left: make_fairy_wing(1),
        wing_right: make_fairy_wing(-1),
    }
}
