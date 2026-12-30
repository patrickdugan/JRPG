//! Crate root & zero-copy WebAssembly FFI exports for `unicorn_yggdrasil` (Chunked Real-Time World).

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

// --- Chunked Micro-Voxel World Zero-Copy Pointers (Real-Time Hoof Digging & Water Transforms!) ---
#[no_mangle]
pub extern "C" fn world_gen_id() -> u32 {
    with_engine(|e| e.world_gen_id)
}

#[no_mangle]
pub extern "C" fn chunk_count() -> usize {
    with_engine(|e| e.chunks.len())
}

#[no_mangle]
pub extern "C" fn chunk_version(cid: usize) -> u32 {
    with_engine(|e| e.chunks.get(cid).map(|c| c.version).unwrap_or(0))
}

#[no_mangle]
pub extern "C" fn chunk_vbo_ptr(cid: usize) -> *const u8 {
    with_engine(|e| {
        e.chunks
            .get(cid)
            .map(|c| c.mesh.vertices.as_ptr() as *const u8)
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn chunk_vbo_bytes(cid: usize) -> usize {
    with_engine(|e| {
        e.chunks
            .get(cid)
            .map(|c| c.mesh.vertices.len() * std::mem::size_of::<VoxelVertex>())
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn chunk_ibo_ptr(cid: usize) -> *const u32 {
    with_engine(|e| {
        e.chunks
            .get(cid)
            .map(|c| c.mesh.indices.as_ptr())
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn chunk_ibo_len(cid: usize) -> usize {
    with_engine(|e| e.chunks.get(cid).map(|c| c.mesh.indices.len()).unwrap_or(0))
}

// --- Articulated Unicorn Micro-Voxel Mesh Zero-Copy Pointers ---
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

// --- Micro-Voxel Food Mesh Zero-Copy Pointers ---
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

// --- Per-Frame GPU Uniforms, Draw Commands, Dynamic Lights, Water Ripples, Instanced Particles & HUD JSON ---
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
    use crate::math::{sample_rainbow_wave_height, Rng, SEA_LEVEL};
    use crate::sim::{
        ACT_BREED, ACT_CYCLE_CAMERA, ACT_CYCLE_LIGHTING, ACT_DROP_CEREAL, ACT_DROP_COCOA, ACT_EAT,
        ACT_FLORA_BLOOM, ACT_HERD_CALL, ACT_HOOF_DIG, ACT_HORN_MAGIC, ACT_RAINBOW_WAVE,
        ACT_RAISE_SPIRE, ACT_RANDOMIZE_WORLD, ACT_SWITCH_UNICORN, ACT_WATER_SPRING, KEY_FORWARD,
        KEY_JUMP, KEY_SPRINT,
    };

    #[test]
    fn test_vertex_size_is_24_bytes() {
        assert_eq!(std::mem::size_of::<VoxelVertex>(), 24);
    }

    #[test]
    fn test_rainbow_wave_surge_raises_ocean_surface() {
        let calm = sample_rainbow_wave_height(45.0, 0.0, 1.0, 0.0, 45.0);
        let surge = sample_rainbow_wave_height(45.0, 0.0, 1.0, 1.0, 45.0);
        assert!(calm > SEA_LEVEL - 1.0 && calm < SEA_LEVEL + 1.0);
        assert!(surge > calm + 1.0, "Rainbow surge should visibly elevate wave crest");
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
    fn test_expanded_world_hoof_dig_water_transforms_scroll_and_randomization() {
        let mut eng = Engine::new(2026);
        let init_hit = eng.world.raycast_camera_hit(eng.cam_target, eng.cam_pos);
        assert!(init_hit > 0.90, "Starting camera should have an unobstructed view, hit={}", init_hit);

        // Verify the player unicorn projects DEAD-CENTER on camera (screen x,y ~ 0.50, 0.50)!
        let u0 = &eng.unicorns[0];
        let p_center = u0.pos.add(crate::math::Vec3::new(0.0, 1.18 * u0.scale(), 0.0));
        let vp: [f32; 16] = eng.globals_buf[0..16].try_into().unwrap();
        let (sx, sy, vis) = crate::math::project_point(p_center, &vp);
        assert!(vis && (sx - 0.5).abs() < 0.04 && (sy - 0.5).abs() < 0.04,
            "Player unicorn must be dead-center on camera! got ({:.3}, {:.3}, vis={})", sx, sy, vis);

        println!(
            "Expanded Chunked World ({} seed #{}): {} verts, {} tris across {} chunks ({} satellite islets)",
            eng.world.theme.label(),
            eng.world_seed,
            eng.world_verts_total,
            eng.world_tris_total,
            eng.chunks.len(),
            eng.world.islet_centers.len()
        );
        assert!(eng.world_tris_total > 350_000, "Expected rich expanded micro-voxel archipelago mesh");
        assert!(eng.world.islet_centers.len() >= 3, "Expected outer satellite sea-stack islets");
        assert_eq!(eng.unicorns.len(), 10);

        // 1. Test Hoof Digging (`X`) carves real micro-voxels & increments chunk versions!
        let versions_before: u64 = eng.chunks.iter().map(|c| c.version as u64).sum();
        eng.trigger_action(ACT_HOOF_DIG);
        eng.tick(1.0 / 60.0);
        let versions_after_dig: u64 = eng.chunks.iter().map(|c| c.version as u64).sum();
        assert!(eng.total_dug_voxels > 20, "Hoof dig should carve micro-voxels, got {}", eng.total_dug_voxels);
        assert!(versions_after_dig > versions_before, "Hoof dig should incrementally re-mesh dirty chunks");

        // 2. Test Live Flowing Water Spring (`U`) + cellular water flow + ripples!
        eng.trigger_action(ACT_WATER_SPRING);
        for _ in 0..8 {
            eng.tick(1.0 / 60.0);
        }
        assert!(eng.ripples.len() >= 1, "Water spring should emit expanding water ripple rings");
        let versions_after_water: u64 = eng.chunks.iter().map(|c| c.version as u64).sum();
        assert!(versions_after_water > versions_after_dig, "Flowing water should re-mesh affected chunks");

        // 3. Test Crystal-Root Spire Raise (`Y`) & Diet Flora Bloom (`O`)!
        eng.trigger_action(ACT_RAISE_SPIRE);
        eng.tick(1.0 / 60.0);
        eng.trigger_action(ACT_FLORA_BLOOM);
        eng.tick(1.0 / 60.0);
        assert!(eng.total_transforms >= 4, "Expected hoof dig + water spring + spire + bloom transforms");

        // 4. Test Scroll Zoom & Mouse Orbit!
        let z0 = eng.user_zoom_dist;
        eng.zoom_camera(5.0);
        assert!(eng.user_zoom_dist > z0 + 2.0, "Scroll zoom out should increase camera distance");
        eng.orbit_camera(40.0, 15.0);
        eng.tick(1.0 / 60.0);

        // 5. Test Keyboard Run, Cocoa Puffs, Rainbow Cereal, Breeding, Rainbow Wave!
        eng.set_keys(KEY_FORWARD | KEY_SPRINT | KEY_JUMP);
        for _ in 0..20 {
            eng.tick(1.0 / 60.0);
        }
        eng.set_keys(0);
        eng.trigger_action(ACT_DROP_COCOA);
        eng.trigger_action(ACT_EAT);
        eng.trigger_action(ACT_DROP_CEREAL);
        let last_f = eng.foods.last().unwrap().pos;
        eng.unicorns[0].pos = last_f;
        eng.trigger_action(ACT_EAT);
        assert!(eng.unicorns[0].diet.rainbow_rush_timer > 0.0);
        eng.trigger_action(ACT_HERD_CALL);
        eng.trigger_action(ACT_HORN_MAGIC);
        eng.trigger_action(ACT_RAINBOW_WAVE);
        eng.trigger_action(ACT_CYCLE_LIGHTING);
        eng.trigger_action(ACT_CYCLE_CAMERA);
        eng.unicorns[1].pos = eng.unicorns[0].pos;
        eng.trigger_action(ACT_BREED);
        assert_eq!(eng.unicorns.len(), 11);
        eng.trigger_action(ACT_SWITCH_UNICORN);

        // 6. Test World Randomization (`N`) generates a brand-new world theme & increments world_gen_id!
        let old_seed = eng.world_seed;
        let old_theme = eng.world.theme;
        eng.trigger_action(ACT_RANDOMIZE_WORLD);
        assert_ne!(eng.world_seed, old_seed, "Randomize world should pick a new seed");
        assert_ne!(eng.world.theme, old_theme, "Randomize world should select a fresh archipelago theme");
        assert_eq!(eng.world_gen_id, 2);
        assert!(eng.hud_json.contains("\"worldTheme\":"));
        assert!(eng.hud_json.contains("\"dugVoxels\":"));
    }
}
