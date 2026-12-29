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

#[no_mangle]
pub extern "C" fn init_engine(seed: u32) -> u32 {
    let eng = Engine::new(seed as u64 + 0x51A2_BEEF);
    let tri_count = (eng.world_mesh.indices.len() / 3) as u32;
    ENGINE.with(|cell| {
        *cell.borrow_mut() = Some(eng);
    });
    tri_count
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

// --- Static World Micro-Voxel Mesh Zero-Copy Pointers ---
#[no_mangle]
pub extern "C" fn world_vbo_ptr() -> *const u8 {
    with_engine(|e| e.world_mesh.vertices.as_ptr() as *const u8)
}

#[no_mangle]
pub extern "C" fn world_vbo_bytes() -> usize {
    with_engine(|e| e.world_mesh.vertices.len() * std::mem::size_of::<VoxelVertex>())
}

#[no_mangle]
pub extern "C" fn world_ibo_ptr() -> *const u32 {
    with_engine(|e| e.world_mesh.indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn world_ibo_len() -> usize {
    with_engine(|e| e.world_mesh.indices.len())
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

// --- Micro-Voxel Food Mesh Zero-Copy Pointers (Cocoa Puffs, 6 Rainbow Cereal Rings, Moss, Apple, Kelp) ---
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

// --- Per-Frame GPU Uniforms, Draw Commands, Dynamic Lights, Instanced Particles & HUD JSON ---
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
    use crate::genetics::{breed_genomes, founder_genomes, DietKind};
    use crate::math::{sample_rainbow_wave_height, Rng, SEA_LEVEL};
    use crate::sim::{
        ACT_BREED, ACT_CYCLE_CAMERA, ACT_CYCLE_LIGHTING, ACT_DROP_CEREAL, ACT_DROP_COCOA, ACT_EAT,
        ACT_HERD_CALL, ACT_HORN_MAGIC, ACT_RAINBOW_WAVE, ACT_SWITCH_UNICORN, KEY_FORWARD, KEY_JUMP,
        KEY_SPRINT,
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
    fn test_engine_world_diets_keyboard_breeding_and_waves() {
        let mut eng = Engine::new(42);
        // Verify starting camera sightline is completely unobstructed (no foreground tree clipping!)
        let init_hit = eng.world.raycast_camera_hit(eng.cam_target, eng.cam_pos);
        assert!(init_hit > 0.95, "Starting camera should have an unobstructed view of unicorn & Yggdrasil, hit={}", init_hit);

        // Verify massive micro-voxel Yggdrasil mountain meshed cleanly
        println!("World mesh: {} verts, {} tris", eng.world_mesh.vertices.len(), eng.world_mesh.indices.len() / 3);
        assert!(eng.world_mesh.vertices.len() > 200_000, "Expected rich micro-voxel world mesh");
        assert!(eng.world_mesh.indices.len() % 3 == 0);
        assert_eq!(eng.unicorns.len(), 10);
        assert!(eng.food_meshes.cocoa_puffs.vertices.len() > 400);
        assert!(eng.food_meshes.rainbow_cereal[0].vertices.len() > 400);

        // Verify Cocoa Puffs & Rainbow Cereal exist in world
        let cocoa_n = eng.foods.iter().filter(|f| f.kind == DietKind::CocoaPuffs).count();
        let cereal_n = eng.foods.iter().filter(|f| f.kind == DietKind::RainbowCereal).count();
        assert!(cocoa_n >= 20, "Expected abundant Cocoa Puffs");
        assert!(cereal_n >= 20, "Expected abundant Rainbow Cereal");

        // Test keyboard run + sprint + jump
        let start_pos = eng.unicorns[0].pos;
        eng.set_keys(KEY_FORWARD | KEY_SPRINT | KEY_JUMP);
        for _ in 0..30 {
            eng.tick(1.0 / 60.0);
        }
        let moved = eng.unicorns[0].pos.sub(start_pos).len();
        assert!(moved > 1.5, "Keyboard running should move player unicorn cleanly, moved={}", moved);

        // Test scattering & eating Cocoa Puffs -> Cocoa Zoomies buff!
        eng.set_keys(0);
        eng.trigger_action(ACT_DROP_COCOA);
        eng.trigger_action(ACT_EAT);
        assert!(eng.unicorns[0].diet.cocoa_zoomies_timer > 0.0 || eng.unicorns[0].diet.total_eaten.iter().sum::<u32>() > 0);

        // Test scattering & eating Rainbow Cereal -> Rainbow Sugar Rush!
        eng.trigger_action(ACT_DROP_CEREAL);
        // Move right onto dropped cereal
        let last_f = eng.foods.last().unwrap().pos;
        eng.unicorns[0].pos = last_f;
        eng.trigger_action(ACT_EAT);
        assert!(eng.unicorns[0].diet.rainbow_rush_timer > 0.0, "Eating Rainbow Cereal should activate Sugar-Rush");

        // Test Herd Call, Horn Magic, Rainbow Wave, Camera & Lighting cycle
        eng.trigger_action(ACT_HERD_CALL);
        eng.trigger_action(ACT_HORN_MAGIC);
        eng.trigger_action(ACT_RAINBOW_WAVE);
        assert!(eng.surge_active);
        eng.trigger_action(ACT_CYCLE_LIGHTING);
        eng.trigger_action(ACT_CYCLE_CAMERA);

        // Test Breeding spawns a Gen-2 foal with micro-voxel meshes!
        eng.unicorns[1].pos = eng.unicorns[0].pos;
        eng.trigger_action(ACT_BREED);
        assert_eq!(eng.unicorns.len(), 11);
        assert_eq!(eng.unicorns[10].genome.generation, 2);
        assert!(eng.unicorns[10].meshes.torso.vertices.len() > 200);

        // Test Tab switching to another unicorn
        eng.trigger_action(ACT_SWITCH_UNICORN);
        assert_eq!(eng.active_idx, 1);

        // Verify HUD JSON is valid and rich
        assert!(eng.hud_json.contains("\"herd\":["));
        assert!(eng.hud_json.contains("Cocoa Puffs"));
    }
}
