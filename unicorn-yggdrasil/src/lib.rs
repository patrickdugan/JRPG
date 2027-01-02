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
        9 => &eng.food_meshes.prism_kelp,
        10 => &eng.food_meshes.candy_peppermint,
        11 => &eng.food_meshes.candy_purple_sparkle,
        12 => &eng.food_meshes.candy_rainbow_gummy,
        _ => &eng.food_meshes.candy_uranium_pop,
    }
}

fn get_boss_part_mesh<'a>(eng: &'a Engine, part_idx: usize) -> &'a MeshBuffers {
    match part_idx {
        0 => &eng.boss_meshes.torso,
        1 => &eng.boss_meshes.head_neck,
        2 => &eng.boss_meshes.leg,
        3 => &eng.boss_meshes.tail,
        4 => &eng.boss_meshes.wing_left,
        _ => &eng.boss_meshes.wing_right,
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

fn get_fairy_mesh<'a>(eng: &'a Engine, part_idx: usize) -> &'a MeshBuffers {
    match part_idx {
        0 => &eng.fairy_meshes.body,
        1 => &eng.fairy_meshes.wing_left,
        _ => &eng.fairy_meshes.wing_right,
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
pub extern "C" fn set_perf_profile(profile: u32) {
    with_engine_mut(|e| e.set_perf_profile(profile as u8));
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

#[no_mangle]
pub extern "C" fn chunk_vis_ptr() -> *const u8 {
    with_engine(|e| e.chunk_vis_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn chunk_vis_len() -> usize {
    with_engine(|e| e.chunk_vis_buf.len())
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

// --- Articulated Cyber-Mecha AI Unicorn Final Boss Mesh Pointers ---
#[no_mangle]
pub extern "C" fn boss_vbo_ptr(part_idx: usize) -> *const u8 {
    with_engine(|e| get_boss_part_mesh(e, part_idx).vertices.as_ptr() as *const u8)
}

#[no_mangle]
pub extern "C" fn boss_vbo_bytes(part_idx: usize) -> usize {
    with_engine(|e| get_boss_part_mesh(e, part_idx).vertices.len() * std::mem::size_of::<VoxelVertex>())
}

#[no_mangle]
pub extern "C" fn boss_ibo_ptr(part_idx: usize) -> *const u32 {
    with_engine(|e| get_boss_part_mesh(e, part_idx).indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn boss_ibo_len(part_idx: usize) -> usize {
    with_engine(|e| get_boss_part_mesh(e, part_idx).indices.len())
}

// --- Voxely Feminine Tutorial Fairy Guide (Lumina) Mesh Pointers ---
#[no_mangle]
pub extern "C" fn fairy_vbo_ptr(part_idx: usize) -> *const u8 {
    with_engine(|e| get_fairy_mesh(e, part_idx).vertices.as_ptr() as *const u8)
}

#[no_mangle]
pub extern "C" fn fairy_vbo_bytes(part_idx: usize) -> usize {
    with_engine(|e| get_fairy_mesh(e, part_idx).vertices.len() * std::mem::size_of::<VoxelVertex>())
}

#[no_mangle]
pub extern "C" fn fairy_ibo_ptr(part_idx: usize) -> *const u32 {
    with_engine(|e| get_fairy_mesh(e, part_idx).indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn fairy_ibo_len(part_idx: usize) -> usize {
    with_engine(|e| get_fairy_mesh(e, part_idx).indices.len())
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

// --- Zero-Copy Magic Map Rasterizer, Waypoints & Bifrost Warp FFI ---
#[no_mangle]
pub extern "C" fn render_magic_map(cx: f32, cz: f32, half_span: f32, size: u32) -> usize {
    with_engine_mut(|e| e.render_magic_map(cx, cz, half_span, size as usize))
}

#[no_mangle]
pub extern "C" fn magic_map_ptr() -> *const u8 {
    with_engine(|e| e.magic_map_rgba.as_ptr())
}

#[no_mangle]
pub extern "C" fn magic_map_json_ptr() -> *const u8 {
    with_engine(|e| e.magic_map_json.as_ptr())
}

#[no_mangle]
pub extern "C" fn magic_map_json_len() -> usize {
    with_engine(|e| e.magic_map_json.len())
}

#[no_mangle]
pub extern "C" fn set_magic_waypoint(wx: f32, wz: f32) {
    with_engine_mut(|e| e.set_magic_waypoint(wx, wz));
}

#[no_mangle]
pub extern "C" fn clear_magic_waypoint() {
    with_engine_mut(|e| e.clear_magic_waypoint());
}

#[no_mangle]
pub extern "C" fn bifrost_warp(wx: f32, wz: f32) {
    with_engine_mut(|e| e.bifrost_warp(wx, wz));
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
                    // Check center AND crescent rim points so Crescent Atoll lagoons also register!
                    let r_rim = isl.radius * 0.62;
                    let max_ih = [
                        (isl.center_x, isl.center_z),
                        (isl.center_x + r_rim, isl.center_z),
                        (isl.center_x - r_rim, isl.center_z),
                        (isl.center_x, isl.center_z + r_rim),
                        (isl.center_x, isl.center_z - r_rim),
                    ]
                    .iter()
                    .map(|&(px, pz)| eng.world.sample_outer_terrain(px, pz).0)
                    .fold(0.0f32, f32::max);
                    if max_ih > SEA_LEVEL + 2.5 {
                        found_outer_islands += 1;
                    }
                }
            }
        }
        assert!(found_outer_islands >= 4, "Expected >= 4 discoverable outer islands, got {}", found_outer_islands);

        let cx = eng.world.continent.center_x;
        let cz = eng.world.continent.center_z;
        let (ch, ckind, _) = eng.world.sample_outer_terrain(cx, cz);
        assert_eq!(ckind, 20, "Continent center should register as continent terrain (kind=20)");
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

    #[test]
    fn test_island_randomizations_central_yggdrasil_and_magic_map() {
        use std::collections::HashSet;

        let mut seen_archetypes = HashSet::new();
        let mut seen_shapes = HashSet::new();
        let mut continent_headings = Vec::new();

        for &seed in &[2026u64, 77777, 424242] {
            let world = crate::world::VoxelWorld::generate(seed);
            // Central Yggdrasil invariant: always anchored at (0,0), sector (0,0) reserved!
            assert!(
                world.island_in_sector(0, 0).is_none(),
                "Sector (0,0) must stay permanently reserved for Central Yggdrasil!"
            );
            let ygg_peak = world.approx_terrain_y(0.0, 0.0);
            assert!(
                ygg_peak > 14.0,
                "Yggdrasil Mountain must remain central at (0,0) on seed {}, got y={:.2}",
                seed,
                ygg_peak
            );
            continent_headings.push(world.continent.dir_angle);

            let islands = world.collect_islands_in_bounds(0.0, 0.0, 290.0);
            assert!(
                islands.len() >= 10,
                "Seed {} should spawn a rich archipelago of >=10 islands in map bounds, got {}",
                seed,
                islands.len()
            );
            for isl in &islands {
                // Every outer island must respect the clean navigable surf ring around Central Yggdrasil!
                assert!(
                    isl.center_x.hypot(isl.center_z) >= 74.0,
                    "Outer island {} too close to Central Yggdrasil (0,0)",
                    isl.name
                );
                seen_archetypes.insert(isl.archetype as u8);
                seen_shapes.insert(isl.shape as u8);
            }
        }

        println!(
            "Island Randomization Diversity across 3 seeds: {}/10 archetypes, {}/5 shapes, continent headings={:?}",
            seen_archetypes.len(),
            seen_shapes.len(),
            continent_headings
        );
        assert!(seen_archetypes.len() >= 8, "Expected >=8 distinct island archetypes, got {}", seen_archetypes.len());
        assert_eq!(seen_shapes.len(), 5, "Expected all 5 distinct island macro-shapes!");

        // Test Magic Map RGBA rasterization, JSON cartography, Waypoint Beacon & Bifrost Warp!
        let mut eng = Engine::new(2026);
        let rgba_len = eng.render_magic_map(0.0, 0.0, 260.0, 128);
        assert_eq!(rgba_len, 128 * 128 * 4);
        assert!(eng.magic_map_json.contains("\"yggdrasil\":{\"x\":0,\"z\":0"));
        assert!(eng.magic_map_json.contains("\"continent\":{"));
        assert!(eng.magic_map_json.contains("\"islands\":["));

        // Verify map RGBA has real land/ocean/Yggdrasil visual contrast (not solid fill!)
        let mut distinct_rgb = HashSet::new();
        for px in eng.magic_map_rgba.chunks_exact(4).step_by(7) {
            distinct_rgb.insert((px[0] / 16, px[1] / 16, px[2] / 16));
        }
        assert!(distinct_rgb.len() >= 12, "Magic Map RGBA should render rich cartographic colors, got {} buckets", distinct_rgb.len());

        // Pick a randomized outer island, set Magic Waypoint, and Bifrost Warp straight onto it!
        let islands = eng.world.collect_islands_in_bounds(0.0, 0.0, 220.0);
        let target = &islands[0];
        eng.set_magic_waypoint(target.center_x, target.center_z);
        assert!(eng.waypoint_active);
        assert!(eng.compass_hint.contains("★"));

        eng.bifrost_warp(target.center_x, target.center_z);
        let p = eng.unicorns[eng.active_idx].pos;
        assert!(p.x.hypot(p.z) >= 60.0, "Bifrost Warp should transport player to outer island, got ({:.1},{:.1})", p.x, p.z);
        assert!(p.y >= SEA_LEVEL, "Bifrost Warp must land safely above sea level, got y={:.2}", p.y);
        assert!(!eng.discovered_islands.is_empty(), "Warping to a randomized island should mark it discovered!");

        // Bifrost Warp back to Central Yggdrasil (0, 0) -> safely lands at South Clearing (0, 31)!
        eng.bifrost_warp(0.0, 0.0);
        let ph = eng.unicorns[eng.active_idx].pos;
        assert!((ph.x).abs() < 2.0 && (ph.z - 31.0).abs() < 2.0, "Warping to Yggdrasil Center should land at (0, 31), got ({:.1},{:.1})", ph.x, ph.z);
    }

    #[test]
    fn test_thematic_castles_magic_candies_nuclear_datacenter_and_ai_unicorn_boss() {
        use crate::sim::ACT_BUILD_FACILITY;

        let mut eng = Engine::new(2026);
        // 1. Verify all 5 Thematic Castles (Peppermint, Rainbow, Amethyst Purple-Sparkle, Cocoa, Frost) exist!
        assert_eq!(eng.world.castles.len(), 5, "Should generate all 5 iconic Thematic Castles!");
        assert!(eng.world.castles.iter().any(|c| c.name.contains("Peppermint")));
        assert!(eng.world.castles.iter().any(|c| c.name.contains("Rainbow")));
        assert!(eng.world.castles.iter().any(|c| c.name.contains("Purple Sparkle")));
        assert!(eng.candies.len() >= 30, "Expected >=30 Magic Candies around castles, got {}", eng.candies.len());
        assert!(eng.boss_meshes.torso.vertices.len() > 400, "AI Unicorn Boss torso mesh should be richly sculpted");
        assert!(eng.food_meshes.candy_peppermint.vertices.len() > 200);
        assert!(eng.food_meshes.candy_uranium_pop.vertices.len() > 200);

        // 2. Collect Magic Candies -> stock Uranium-235 & AI Silicon!
        let u_start = eng.stock_uranium;
        let ai_start = eng.stock_silicon;
        for ci in 0..8 {
            let cpos = eng.candies[ci].pos;
            eng.unicorns[0].pos = cpos;
            eng.tick(1.0 / 60.0);
        }
        assert!(eng.candies_collected >= 6, "Walking over Magic Candies should collect them automatically!");
        assert!(eng.stock_uranium > u_start + 12, "Candies should yield Uranium-235! got {}", eng.stock_uranium);
        assert!(eng.stock_silicon > ai_start + 12, "Candies should yield AI Silicon! got {}", eng.stock_silicon);

        // 3. Poop out a glowing Uranium-235 Fuel Rod block via [6 -> 5]!
        eng.build_mat = crate::sim::BuildMaterial::UraniumRod;
        let u_before_poop = eng.stock_uranium;
        eng.trigger_action(ACT_POOP_BUILD);
        assert_eq!(eng.stock_uranium, u_before_poop - 1);
        assert_eq!(eng.uranium_blocks_pooped, 1);

        // 4. Construct all 3 Nuclear Plant stages + 3 AI Data Center stages -> awakens AI UNICORN FINAL BOSS!
        eng.stock_uranium = 20;
        eng.stock_silicon = 20;
        for _ in 0..6 {
            eng.trigger_action(ACT_BUILD_FACILITY);
        }
        assert_eq!(eng.nuclear_stage, 3, "Nuclear Power Plant should reach Stage 3/3");
        assert_eq!(eng.datacenter_stage, 3, "AI Data Center should reach Stage 3/3");
        assert!(eng.ai_boss.active, "Completing Nuclear Plant + AI Data Center MUST awaken AI Unicorn Boss!");
        assert_eq!(eng.ai_boss.phase, 1);

        // 5. Fight & Defeat OMEGA-PRISM (AI Unicorn Boss) using Horn Magic, Uranium Poop Overload & Tsunami!
        let herd_before = eng.unicorns.len();
        eng.unicorns[0].pos = eng.ai_boss.pos.add(crate::math::Vec3::new(4.0, -4.0, 0.0));
        eng.build_mat = crate::sim::BuildMaterial::UraniumRod;
        eng.stock_uranium = 10;
        let mut steps = 0;
        while eng.ai_boss.active && steps < 15 {
            eng.unicorns[0].magic = 100.0;
            eng.trigger_action(ACT_POOP_BUILD); // -185 Uranium Poop Overload!
            if eng.ai_boss.active {
                eng.trigger_action(ACT_HORN_MAGIC); // -115 Horn Beam!
            }
            eng.tick(1.0 / 60.0);
            steps += 1;
        }
        assert!(!eng.ai_boss.active, "Player should defeat OMEGA-PRISM AI Unicorn Boss!");
        assert_eq!(eng.ai_boss.defeated_count, 1);
        assert_eq!(eng.unicorns.len(), herd_before + 1, "Defeating AI Unicorn Boss should reward Omega-Mini foal!");
        assert!(eng.unicorns.last().unwrap().name.contains("Omega-Mini"));

        // Verify Magic Map JSON exposes Castles, Nuclear Plant, Data Center & Boss!
        eng.render_magic_map(0.0, 0.0, 320.0, 128);
        assert!(eng.magic_map_json.contains("\"castles\":["));
        assert!(eng.magic_map_json.contains("Peppermint Candy Citadel"));
        assert!(eng.magic_map_json.contains("\"nuclearPlant\":{\"built\":true"));
        assert!(eng.magic_map_json.contains("\"dataCenter\":{\"built\":true"));
    }

    #[test]
    fn test_tutorial_fairy_frustum_culling_and_chromebook_profile() {
        use crate::sim::{ACT_BUILD_FACILITY, ACT_FAIRY_NEXT_TIP, ACT_FAIRY_TOGGLE, ACT_MARK_MAP_OPENED};

        let mut eng = Engine::new(2026);
        // 1. Verify Lumina the voxely feminine fairy mesh & HUD exposure
        assert!(eng.fairy_meshes.body.vertices.len() > 800, "Fairy body should be finely micro-voxel sculpted");
        assert!(eng.fairy_meshes.wing_left.vertices.len() > 150, "Fairy left butterfly wing should be sculpted");
        assert!(eng.fairy_meshes.wing_right.vertices.len() > 150, "Fairy right butterfly wing should be sculpted");
        assert_eq!(eng.fairy.step, 1);
        assert!(eng.fairy.guide_visible);
        assert!(eng.hud_json.contains("\"fairyTitle\":\"Hi! I'm Lumina"));

        // 2. Verify Rust 6-plane frustum culling works & culls off-screen chunks!
        assert_eq!(eng.chunk_vis_buf.len(), eng.mesh_pool.slots.len());
        let active_slots = eng.mesh_pool.slots.iter().filter(|s| s.active && !s.mesh.indices.is_empty()).count();
        let cam_visible = eng.chunk_vis_buf.iter().filter(|&&m| (m & 1) != 0).count();
        let shadow_visible = eng.chunk_vis_buf.iter().filter(|&&m| (m & 2) != 0).count();
        println!(
            "Rust Frustum Culling: active={} chunks -> cam_visible={} ({:.0}%), shadow_visible={} ({:.0}%)",
            active_slots,
            cam_visible,
            (cam_visible as f32 / active_slots.max(1) as f32) * 100.0,
            shadow_visible,
            (shadow_visible as f32 / active_slots.max(1) as f32) * 100.0
        );
        assert!(cam_visible > 10 && cam_visible < active_slots, "Frustum culling must keep visible chunks and cull behind-camera chunks!");

        // 3. Verify progressive auto-advancing Fairy Tutorial steps (1 -> 7)
        eng.set_keys(KEY_FORWARD | KEY_JUMP);
        for _ in 0..40 { eng.tick(1.0 / 60.0); }
        eng.set_keys(0);
        assert_eq!(eng.fairy.step, 2, "Moving + jumping should advance Lumina to Step 2!");

        eng.trigger_action(ACT_EAT);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.fairy.step, 3, "Eating a treat should advance Lumina to Step 3!");

        eng.trigger_action(ACT_POOP_BUILD);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.fairy.step, 4, "Poop-building a block should advance Lumina to Step 4!");

        let cpos = eng.candies[0].pos;
        eng.unicorns[0].pos = cpos;
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.fairy.step, 5, "Collecting a Magic Candy should advance Lumina to Step 5!");

        eng.trigger_action(ACT_MARK_MAP_OPENED);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.fairy.step, 6, "Opening Magic Map should advance Lumina to Step 6!");

        eng.stock_uranium = 8;
        eng.trigger_action(ACT_BUILD_FACILITY);
        eng.tick(1.0 / 60.0);
        assert_eq!(eng.fairy.step, 7, "Building Nuclear Plant Stage 1 should advance Lumina to Step 7!");

        eng.trigger_action(ACT_FAIRY_NEXT_TIP);
        assert_eq!(eng.fairy.step, 8);
        eng.trigger_action(ACT_FAIRY_TOGGLE);
        assert!(!eng.fairy.guide_visible);

        // 4. Verify Chromebook Fast profile (0) applies cleanly and tightens shadow frustum culling!
        eng.set_perf_profile(0);
        assert_eq!(eng.perf_profile, 0);
        assert!(eng.hud_json.contains("\"perfProfile\":0"));
        let cb_active = eng.mesh_pool.slots.iter().filter(|s| s.active && !s.mesh.indices.is_empty()).count();
        let cb_shadow = eng.chunk_vis_buf.iter().filter(|&&m| (m & 2) != 0).count();
        assert!(cb_shadow < cb_active, "Chromebook Fast mode should cull far shadow chunks too ({} < {})", cb_shadow, cb_active);
    }
}
