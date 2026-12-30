//! Crate root & zero-copy WebAssembly FFI exports for `unicorn_yggdrasil`.

pub mod diets;
pub mod genetics;
pub mod materials;
pub mod math;
pub mod mesher;
pub mod sim;
pub mod voxel_models;
pub mod world;

use crate::mesher::{MeshBuffers, VoxelVertex};
use crate::sim::Engine;
use std::cell::RefCell;

thread_local! {
    static ENGINE: RefCell<Option<Engine>> = const { RefCell::new(None) };
}

fn with_engine<R>(f: impl FnOnce(&Engine) -> R) -> R {
    ENGINE.with(|cell| {
        let borrow = cell.borrow();
        let eng = borrow.as_ref().expect("Engine not initialized");
        f(eng)
    })
}

fn with_engine_mut<R>(f: impl FnOnce(&mut Engine) -> R) -> R {
    ENGINE.with(|cell| {
        let mut borrow = cell.borrow_mut();
        let eng = borrow.as_mut().expect("Engine not initialized");
        f(eng)
    })
}

fn get_unicorn_part_mesh<'a>(eng: &'a Engine, unicorn_idx: usize, part_idx: usize) -> Option<&'a MeshBuffers> {
    let u = eng.unicorns.get(unicorn_idx)?;
    Some(match part_idx {
        0 => &u.meshes.torso,
        1 => &u.meshes.head_neck,
        2 => &u.meshes.leg,
        3 => &u.meshes.tail,
        4 => &u.meshes.wing_left,
        _ => &u.meshes.wing_right,
    })
}

fn get_food_mesh<'a>(eng: &'a Engine, food_sub_id: usize) -> &'a MeshBuffers {
    match food_sub_id {
        0 => &eng.food_meshes.cocoa_puffs,
        1..=6 => &eng.food_meshes.rainbow_cereal[(food_sub_id - 1) % 6],
        7 => &eng.food_meshes.starlight_moss,
        8 => &eng.food_meshes.yggdrasil_apple,
        _ => &eng.food_meshes.prism_kelp,
    }
}

fn get_turtle_mesh<'a>(eng: &'a Engine, part_idx: usize) -> &'a MeshBuffers {
    match part_idx {
        0 => &eng.turtle_meshes.shell_body,
        1 => &eng.turtle_meshes.head,
        2 => &eng.turtle_meshes.flipper_left,
        _ => &eng.turtle_meshes.flipper_right,
    }
}

#[no_mangle]
pub extern "C" fn init_engine(seed: u32) -> u32 {
    let eng = Engine::new(seed as u64);
    let tri_count = eng.world_tris_total as u32;
    ENGINE.with(|cell| {
        *cell.borrow_mut() = Some(eng);
    });
    tri_count
}

#[no_mangle]
pub extern "C" fn regenerate_world(seed: u32) -> u32 {
    with_engine_mut(|e| {
        e.regenerate_world(seed as u64);
        e.world_tris_total as u32
    })
}

#[no_mangle]
pub extern "C" fn set_viewport(w: f32, h: f32) {
    with_engine_mut(|e| e.set_viewport(w, h));
}

#[no_mangle]
pub extern "C" fn set_keys(mask: u32) {
    with_engine_mut(|e| e.set_keys(mask));
}

#[no_mangle]
pub extern "C" fn zoom_camera(delta: f32) {
    with_engine_mut(|e| e.zoom_camera(delta));
}

#[no_mangle]
pub extern "C" fn orbit_camera(dx: f32, dy: f32) {
    with_engine_mut(|e| e.orbit_camera(dx, dy));
}

#[no_mangle]
pub extern "C" fn trigger_action(action: u32) {
    with_engine_mut(|e| {
        e.trigger_action(action);
        e.pack_render_frame();
        e.rebuild_hud_json();
    });
}

#[no_mangle]
pub extern "C" fn tick(dt: f32) {
    with_engine_mut(|e| e.tick(dt));
}

// --- Infinite Streaming Chunked Micro-Voxel World Zero-Copy Pointers ---
#[no_mangle]
pub extern "C" fn world_gen_id() -> u32 {
    with_engine(|e| e.world_gen_id)
}

#[no_mangle]
pub extern "C" fn chunk_count() -> usize {
    with_engine(|e| e.mesh_pool.slots.len())
}

#[no_mangle]
pub extern "C" fn chunk_version(cid: usize) -> u32 {
    with_engine(|e| e.mesh_pool.slots.get(cid).map(|c| c.version).unwrap_or(0))
}

#[no_mangle]
pub extern "C" fn chunk_vbo_ptr(cid: usize) -> *const u8 {
    with_engine(|e| {
        e.mesh_pool
            .slots
            .get(cid)
            .map(|c| c.mesh.vertices.as_ptr() as *const u8)
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn chunk_vbo_bytes(cid: usize) -> usize {
    with_engine(|e| {
        e.mesh_pool
            .slots
            .get(cid)
            .map(|c| c.mesh.vertices.len() * std::mem::size_of::<VoxelVertex>())
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn chunk_ibo_ptr(cid: usize) -> *const u32 {
    with_engine(|e| {
        e.mesh_pool
            .slots
            .get(cid)
            .map(|c| c.mesh.indices.as_ptr())
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn chunk_ibo_len(cid: usize) -> usize {
    with_engine(|e| e.mesh_pool.slots.get(cid).map(|c| c.mesh.indices.len()).unwrap_or(0))
}

// --- Articulated Unicorn Mesh Pointers ---
#[no_mangle]
pub extern "C" fn unicorn_count() -> usize {
    with_engine(|e| e.unicorns.len())
}

#[no_mangle]
pub extern "C" fn unicorn_mesh_version(unicorn_idx: usize) -> u32 {
    with_engine(|e| e.unicorns.get(unicorn_idx).map(|u| u.mesh_version).unwrap_or(0))
}

#[no_mangle]
pub extern "C" fn unicorn_vbo_ptr(unicorn_idx: usize, part_idx: usize) -> *const u8 {
    with_engine(|e| {
        get_unicorn_part_mesh(e, unicorn_idx, part_idx)
            .map(|m| m.vertices.as_ptr() as *const u8)
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn unicorn_vbo_bytes(unicorn_idx: usize, part_idx: usize) -> usize {
    with_engine(|e| {
        get_unicorn_part_mesh(e, unicorn_idx, part_idx)
            .map(|m| m.vertices.len() * std::mem::size_of::<VoxelVertex>())
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn unicorn_ibo_ptr(unicorn_idx: usize, part_idx: usize) -> *const u32 {
    with_engine(|e| {
        get_unicorn_part_mesh(e, unicorn_idx, part_idx)
            .map(|m| m.indices.as_ptr())
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn unicorn_ibo_len(unicorn_idx: usize, part_idx: usize) -> usize {
    with_engine(|e| {
        get_unicorn_part_mesh(e, unicorn_idx, part_idx)
            .map(|m| m.indices.len())
            .unwrap_or(0)
    })
}

// --- Micro-Voxel Food Mesh Pointers ---
#[no_mangle]
pub extern "C" fn food_vbo_ptr(sub_id: usize) -> *const u8 {
    with_engine(|e| get_food_mesh(e, sub_id).vertices.as_ptr() as *const u8)
}

#[no_mangle]
pub extern "C" fn food_vbo_bytes(sub_id: usize) -> usize {
    with_engine(|e| get_food_mesh(e, sub_id).vertices.len() * std::mem::size_of::<VoxelVertex>())
}

#[no_mangle]
pub extern "C" fn food_ibo_ptr(sub_id: usize) -> *const u32 {
    with_engine(|e| get_food_mesh(e, sub_id).indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn food_ibo_len(sub_id: usize) -> usize {
    with_engine(|e| get_food_mesh(e, sub_id).indices.len())
}

// --- Articulated Magic Sea Turtle Mesh Pointers ---
#[no_mangle]
pub extern "C" fn turtle_vbo_ptr(part_idx: usize) -> *const u8 {
    with_engine(|e| get_turtle_mesh(e, part_idx).vertices.as_ptr() as *const u8)
}

#[no_mangle]
pub extern "C" fn turtle_vbo_bytes(part_idx: usize) -> usize {
    with_engine(|e| get_turtle_mesh(e, part_idx).vertices.len() * std::mem::size_of::<VoxelVertex>())
}

#[no_mangle]
pub extern "C" fn turtle_ibo_ptr(part_idx: usize) -> *const u32 {
    with_engine(|e| get_turtle_mesh(e, part_idx).indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn turtle_ibo_len(part_idx: usize) -> usize {
    with_engine(|e| get_turtle_mesh(e, part_idx).indices.len())
}

// --- Per-Frame GPU Uniforms, Draw Commands, Lights, Ripples, Particles & HUD JSON ---
#[no_mangle]
pub extern "C" fn globals_ptr() -> *const f32 {
    with_engine(|e| e.globals_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn globals_len() -> usize {
    with_engine(|e| e.globals_buf.len())
}

#[no_mangle]
pub extern "C" fn draw_cmds_ptr() -> *const f32 {
    with_engine(|e| e.draw_cmds_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn draw_cmds_count() -> usize {
    with_engine(|e| e.draw_cmds_buf.len() / sim::DRAW_CMD_FLOATS)
}

#[no_mangle]
pub extern "C" fn lights_ptr() -> *const f32 {
    with_engine(|e| e.lights_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn lights_count() -> usize {
    with_engine(|e| e.light_count)
}

#[no_mangle]
pub extern "C" fn ripples_ptr() -> *const f32 {
    with_engine(|e| e.ripples_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn ripples_count() -> usize {
    with_engine(|e| e.ripples.len().min(sim::MAX_RIPPLES))
}

#[no_mangle]
pub extern "C" fn particles_ptr() -> *const f32 {
    with_engine(|e| e.particles_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn particles_count() -> usize {
    with_engine(|e| e.particles_buf.len() / 8)
}

#[no_mangle]
pub extern "C" fn hud_json_ptr() -> *const u8 {
    with_engine(|e| e.hud_json.as_ptr())
}

#[no_mangle]
pub extern "C" fn hud_json_len() -> usize {
    with_engine(|e| e.hud_json.len())
}

#[no_mangle]
pub extern "C" fn audio_events_ptr() -> *const u32 {
    with_engine(|e| e.audio_events.as_ptr())
}

#[no_mangle]
pub extern "C" fn audio_events_len() -> usize {
    with_engine(|e| e.audio_events.len())
}

#[no_mangle]
pub extern "C" fn clear_audio_events() {
    with_engine_mut(|e| e.audio_events.clear());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::genetics::{breed_genomes, founder_genomes};
    use crate::math::{sample_ocean_height, sample_rainbow_wave_height, OceanParams, Rng, SEA_LEVEL};
    use crate::sim::{
        ACT_BREED, ACT_CYCLE_BUILD_MAT, ACT_CYCLE_CAMERA, ACT_CYCLE_LIGHTING, ACT_CYCLE_WEATHER,
        ACT_DROP_CEREAL, ACT_DROP_COCOA, ACT_EAT, ACT_FLORA_BLOOM, ACT_HERD_CALL, ACT_HOOF_DIG,
        ACT_HORN_MAGIC, ACT_POOP_BUILD, ACT_RAINBOW_WAVE, ACT_RAISE_SPIRE, ACT_RANDOMIZE_WORLD,
        ACT_STAMP_BLUEPRINT, ACT_SURF_TURTLE, ACT_SWITCH_UNICORN, ACT_TRIGGER_TSUNAMI,
        ACT_WATER_SPRING, KEY_FORWARD, KEY_JUMP, KEY_SPRINT,
    };

    #[test]
    fn test_vertex_size_is_24_bytes() {
        assert_eq!(std::mem::size_of::<VoxelVertex>(), 24);
    }

    #[test]
    fn test_rainbow_wave_and_mega_tsunami_elevation() {
        let calm = sample_rainbow_wave_height(45.0, 0.0, 1.0, 0.0, 45.0);
        let surge = sample_rainbow_wave_height(45.0, 0.0, 1.0, 1.0, 45.0);
        assert!(calm > SEA_LEVEL - 1.2 && calm < SEA_LEVEL + 1.2);
        assert!(surge > calm + 1.4, "Rainbow surge should visibly elevate wave crest");

        let tsunami_p = OceanParams {
            time: 2.0,
            storm_intensity: 0.8,
            tsunami_strength: 1.0,
            tsunami_pos: 20.0,
            tsunami_dir_x: 1.0,
            tsunami_dir_z: 0.0,
            ..OceanParams::default()
        };
        let t_crest = sample_ocean_height(20.0, 0.0, &tsunami_p);
        assert!(t_crest > SEA_LEVEL + 5.0, "Mega-Tsunami should raise a >5m wave wall, got {}", t_crest);
    }

    #[test]
    fn test_diploid_genetics_inheritance_and_lineage() {
        let founders = founder_genomes();
        assert_eq!(founders.len(), 10);
        let mut rng = Rng::new(777);
        let child = breed_genomes(&founders[0].1, founders[0].0, &founders[1].1, founders[1].0, 0.0, &mut rng);
        assert_eq!(child.generation, 2);
        assert_eq!(child.parent_a.as_deref(), Some("Aurelia Prism"));
        assert_eq!(child.parent_b.as_deref(), Some("Cacaopuff Velvet"));
        let p = child.resolve();
        assert!(p.stature >= 0.84 && p.stature <= 1.24);
        assert!(p.coat_hex.starts_with('#') && p.coat_hex.len() == 7);
    }

    #[test]
    fn test_bigger_world_poop_building_turtle_surfing_storms_and_tsunamis() {
        let mut eng = Engine::new(2026);
        let init_hit = eng.world.raycast_camera_hit(eng.cam_target, eng.cam_pos);
        assert!(init_hit > 0.90, "Starting camera should have an unobstructed view, hit={}", init_hit);

        // Verify player unicorn is dead-center on camera!
        let u0 = &eng.unicorns[0];
        let p_center = u0.pos.add(crate::math::Vec3::new(0.0, 1.18 * u0.scale(), 0.0));
        let vp: [f32; 16] = eng.globals_buf[0..16].try_into().unwrap();
        let (sx, sy, vis) = crate::math::project_point(p_center, &vp);
        assert!(vis && (sx - 0.5).abs() < 0.04 && (sy - 0.5).abs() < 0.04);

        println!(
            "Infinite Streaming Micro-Voxel World ({} seed #{} -> Continent '{}'): {} verts, {} tris across {} active mesh slots ({} home islets, {} turtles)",
            eng.world.theme.label(),
            eng.world_seed,
            eng.world.continent.name,
            eng.world_verts_total,
            eng.world_tris_total,
            eng.mesh_pool.slots.len(),
            eng.world.islet_centers.len(),
            eng.turtles.len()
        );
        assert!(eng.world_tris_total > 400_000);
        assert!(eng.world.islet_centers.len() >= 4);
        assert_eq!(eng.turtles.len(), 3);
        assert!(eng.turtle_meshes.shell_body.vertices.len() > 800);

        // Verify distant Archipelago Islands & Randomly Generated Continent exist and generate real solid micro-voxels!
        let mut found_outer_islands = 0usize;
        for sz in -2..=2 {
            for sx in -2..=2 {
                if let Some(isl) = eng.world.island_in_sector(sx, sz) {
                    let (ih, _, _) = eng.world.sample_outer_terrain(isl.center_x, isl.center_z);
                    if ih > SEA_LEVEL + 3.0 {
                        found_outer_islands += 1;
                    }
                }
            }
        }
        assert!(found_outer_islands >= 4, "Expected >= 4 discoverable outer islands, got {}", found_outer_islands);

        let cx = eng.world.continent.center_x;
        let cz = eng.world.continent.center_z;
        let (ch, ckind, _) = eng.world.sample_outer_terrain(cx, cz);
        assert_eq!(ckind, 10, "Continent center should register as continent terrain");
        assert!(ch > SEA_LEVEL + 4.0, "Continent center should rise high above sea level, got {}", ch);

        // Test ZERO BARRIER & ZERO FALL-OFF: travel straight onto the distant Randomly Generated Continent (~295m away!),
        // verify streaming generates real voxel columns, triggers continent discovery, and Poop-Building works there!
        eng.unicorns[0].pos = crate::math::Vec3::new(cx, ch + 1.0, cz);
        eng.unicorns[0].vel = crate::math::Vec3::new(0.0, 0.0, 0.0);
        for _ in 0..12 {
            eng.tick(1.0 / 60.0);
        }
        assert!(eng.unicorns[0].pos.x.hypot(eng.unicorns[0].pos.z) > 180.0, "Player must NOT be clamped back to 62m!");
        assert!(eng.unicorns[0].pos.y > SEA_LEVEL, "Player must NOT fall off the world on the Continent!");
        assert!(eng.continent_discovered, "Landing on the Continent should trigger continent discovery!");
        let built_before = eng.total_blocks_built;
        eng.trigger_action(ACT_POOP_BUILD);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.total_blocks_built, built_before + 1, "Poop-Building should work anywhere on the distant Continent!");

        // Return home to test remaining home interactions
        let home_y = eng.world.query_ground_height(0.0, 31.0, 15.0);
        eng.unicorns[0].pos = crate::math::Vec3::new(0.0, home_y, 31.0);
        eng.tick(1.0 / 60.0);

        // 1. Test Minecraft-style Poop-to-Build Concrete, Meta-Metal & Rainbow-Puff Brick + Blueprint Stamp!
        let start_concrete = eng.stock_concrete;
        eng.trigger_action(ACT_POOP_BUILD);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.stock_concrete, start_concrete - 1);
        assert!(eng.total_blocks_built >= 2);

        eng.trigger_action(ACT_CYCLE_BUILD_MAT); // -> Meta-Alloy Metal
        eng.trigger_action(ACT_STAMP_BLUEPRINT); // Builds 5x3 Seawall!
        eng.tick(1.0 / 60.0);
        assert!(eng.total_blocks_built >= 17, "Blueprint seawall should place 15 blocks");

        // 2. Test Hoof Digging, Water Spring, Spire Raise & Flora Bloom!
        eng.trigger_action(ACT_HOOF_DIG);
        eng.trigger_action(ACT_WATER_SPRING);
        eng.trigger_action(ACT_RAISE_SPIRE);
        eng.trigger_action(ACT_FLORA_BLOOM);
        for _ in 0..8 { eng.tick(1.0 / 60.0); }
        assert!(eng.total_dug_voxels > 10);

        // 3. Test Storms & Mega-Tsunami!
        eng.trigger_action(ACT_CYCLE_WEATHER);
        eng.trigger_action(ACT_CYCLE_WEATHER); // Electric Rainbow Storm!
        assert!(eng.lightning_flash > 0.5);
        eng.trigger_action(ACT_TRIGGER_TSUNAMI);
        assert!(eng.tsunami_active);
        assert_eq!(eng.total_tsunamis_seen, 1);

        // 4. Test Magic Sea Turtle Surfing past old 86m barrier & Wave-Launch Jump!
        eng.trigger_action(ACT_SURF_TURTLE);
        assert!(eng.riding_turtle.is_some(), "Should mount Magic Sea Turtle");
        let ti = eng.riding_turtle.unwrap();
        eng.turtles[ti].pos = crate::math::Vec3::new(0.0, SEA_LEVEL + 0.5, 110.0);
        eng.set_keys(KEY_FORWARD | KEY_SPRINT | KEY_JUMP);
        for _ in 0..25 { eng.tick(1.0 / 60.0); }
        eng.set_keys(0);
        assert!(eng.turtles[ti].pos.x.hypot(eng.turtles[ti].pos.z) > 90.0, "Magic Turtle must surf freely past old 86m barrier!");
        assert!(eng.ripples.len() >= 1);
        eng.trigger_action(ACT_SURF_TURTLE); // Dismount
        assert!(eng.riding_turtle.is_none());

        // 5. Test Cocoa Puffs restocking concrete/metal, Rainbow Cereal restocking rainbow bricks, Breeding & Random Seed!
        let c_before = eng.stock_concrete;
        eng.trigger_action(ACT_DROP_COCOA);
        let cf = eng.foods.last().unwrap().pos;
        eng.unicorns[0].pos = cf;
        eng.trigger_action(ACT_EAT);
        assert!(eng.stock_concrete > c_before, "Eating Cocoa Puffs should restock Cocoa Concrete!");

        let r_before = eng.stock_rainbow;
        eng.trigger_action(ACT_DROP_CEREAL);
        let rf = eng.foods.last().unwrap().pos;
        eng.unicorns[0].pos = rf;
        eng.trigger_action(ACT_EAT);
        assert!(eng.stock_rainbow > r_before, "Eating Rainbow Cereal should restock Rainbow-Puff Bricks!");

        eng.trigger_action(ACT_HERD_CALL);
        eng.trigger_action(ACT_HORN_MAGIC);
        eng.trigger_action(ACT_RAINBOW_WAVE);
        eng.trigger_action(ACT_CYCLE_LIGHTING);
        eng.trigger_action(ACT_CYCLE_CAMERA);
        let prev_u = eng.unicorns.len();
        eng.unicorns[1].pos = eng.unicorns[0].pos;
        eng.trigger_action(ACT_BREED);
        assert_eq!(eng.unicorns.len(), prev_u + 1);
        eng.trigger_action(ACT_SWITCH_UNICORN);

        let old_seed = eng.world_seed;
        eng.trigger_action(ACT_RANDOMIZE_WORLD);
        assert_ne!(eng.world_seed, old_seed);
        assert_eq!(eng.world_gen_id, 2);
        assert!(eng.hud_json.contains("\"stockConcrete\":"));
        assert!(eng.hud_json.contains("\"continentName\":"));
        assert!(eng.hud_json.contains("\"compass\":"));
    }

    #[test]
    fn test_continent_decorations() {
        let mut world = crate::world::VoxelWorld::generate(2026);
        let cx = world.continent.center_x;
        let cz = world.continent.center_z;
        let (ccx0, ccz0) = crate::world::VoxelWorld::world_to_col(cx, cz);
        let mut counts = [0usize; 42];
        let mut total_foods = 0usize;
        for dz in -3..=3 {
            for dx in -3..=3 {
                let f = world.generate_streaming_column(ccx0 + dx, ccz0 + dz);
                total_foods += f.foods.len();
                if let Some(col) = world.columns.get(&(ccx0 + dx, ccz0 + dz)) {
                    for &m in &col.voxels {
                        if (m as usize) < 42 { counts[m as usize] += 1; }
                    }
                }
            }
        }
        let (h0, k0, iw0) = world.sample_outer_terrain(cx, cz);
        let n0 = crate::math::fbm_2d(cx * 0.11, cz * 0.11, 2, world.noise_seed + 521);
        let b0 = crate::math::fbm_2d(cx * 0.015, cz * 0.015, 2, world.noise_seed + 887);
        let r0 = crate::math::hash3((cx / 0.25) as i32, (h0 / 0.25) as i32, (cz / 0.25) as i32);
        println!("DEBUG sample({:.1},{:.1}): h={:.2} kind={} iw={} n_col={:.3} biome_n={:.3} hash3={:.3} noise_seed={}",
            cx, cz, h0, k0, iw0, n0, b0, r0, world.noise_seed);
        println!("Continent ({:.0},{:.0}) col({},{}) foods={} EmeraldGrass={} ForestMoss={} PineNeedle={} BlossomPetal={} CocoaPuff={} ShroomCap={}",
            cx, cz, ccx0, ccz0, total_foods, counts[6], counts[5], counts[16], counts[18], counts[21], counts[24]);
        assert!(counts[16] + counts[18] + counts[21] + counts[24] > 50, "Continent MUST have lush trees/bushes/shrooms!");
    }
}
