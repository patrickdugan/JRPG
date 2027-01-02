//! Ultra-fast Rust Infinite Streaming Greedy Micro-Voxel Mesher (`32x32x32` subchunks) with Seamless 4-Corner Baked AO!
//! Uses a reusable GPU slot pool so new islands and randomly generated continents stream in at 60 FPS with
//! bounded VRAM/RAM, while Hoof Digging, Poop Building, and Water Flow re-mesh in <1.5ms anywhere in the infinite world!

use crate::materials::{is_water_voxel, material_def};
use crate::world::{ChunkColumn, VoxelWorld, CHUNKS_Y, CHUNK_SIZE, VOXEL_SIZE};
use std::collections::HashMap;

/// 24-byte WebGL2-aligned vertex format shared across world chunks, unicorns, turtles, and micro-voxel foods.
#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct VoxelVertex {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub ao: u8,
    pub normal_id: u8, // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    pub roughness: u8, // 0..255 -> 0..1
    pub metallic: u8,  // 0..255 -> 0..1
    pub emissive: u8,  // 0..255 -> 0..3.0 HDR
    pub sss: u8,       // 0..255 -> 0..1
    pub sway: u8,      // 0..255 -> 0..1
    pub rainbow: u8,   // 0..255 -> 0..1
    pub flags: u8,     // bit0: fine entity scale, bit1: animated flowing spring/waterfall water
}

#[derive(Clone, Debug, Default)]
pub struct MeshBuffers {
    pub vertices: Vec<VoxelVertex>,
    pub indices: Vec<u32>,
}

impl MeshBuffers {
    pub fn clear(&mut self) {
        self.vertices.clear();
        self.indices.clear();
    }

    pub fn push_quad(
        &mut self,
        p0: [f32; 3],
        p1: [f32; 3],
        p2: [f32; 3],
        p3: [f32; 3],
        ao: [u8; 4],
        rgb: [u8; 3],
        normal_id: u8,
        roughness: u8,
        metallic: u8,
        emissive: u8,
        sss: u8,
        sway: u8,
        rainbow: u8,
        flags: u8,
    ) {
        let base = self.vertices.len() as u32;
        let pts = [p0, p1, p2, p3];
        for i in 0..4 {
            self.vertices.push(VoxelVertex {
                x: pts[i][0],
                y: pts[i][1],
                z: pts[i][2],
                r: rgb[0],
                g: rgb[1],
                b: rgb[2],
                ao: ao[i],
                normal_id,
                roughness,
                metallic,
                emissive,
                sss,
                sway,
                rainbow,
                flags,
            });
        }
        if (ao[0] as u16 + ao[2] as u16) > (ao[1] as u16 + ao[3] as u16) {
            self.indices.extend_from_slice(&[base, base + 1, base + 2, base, base + 2, base + 3]);
        } else {
            self.indices.extend_from_slice(&[base + 1, base + 2, base + 3, base + 1, base + 3, base]);
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct ChunkMesh {
    pub mesh: MeshBuffers,
    pub version: u32,
    pub key: (i32, usize, i32),
    pub active: bool,
}

/// Zero-copy slot-pooled streaming chunk mesh manager!
/// Exposes flat `slots` directly to WebGL2 while recycling evicted slots when sailing across infinite oceans.
pub struct ChunkMeshPool {
    pub slots: Vec<ChunkMesh>,
    pub free_slots: Vec<usize>,
    pub key_to_slot: HashMap<(i32, usize, i32), usize>,
    pub verts_total: usize,
    pub tris_total: usize,
}

impl ChunkMeshPool {
    pub fn new() -> Self {
        Self {
            slots: Vec::with_capacity(1400),
            free_slots: Vec::with_capacity(256),
            key_to_slot: HashMap::with_capacity(1400),
            verts_total: 0,
            tris_total: 0,
        }
    }

    pub fn slot_for_or_alloc(&mut self, key: (i32, usize, i32)) -> usize {
        if let Some(&sid) = self.key_to_slot.get(&key) {
            return sid;
        }
        let sid = if let Some(reused) = self.free_slots.pop() {
            reused
        } else {
            let idx = self.slots.len();
            self.slots.push(ChunkMesh::default());
            idx
        };
        self.key_to_slot.insert(key, sid);
        sid
    }

    pub fn release_key(&mut self, key: (i32, usize, i32)) {
        if let Some(sid) = self.key_to_slot.remove(&key) {
            let slot = &mut self.slots[sid];
            self.verts_total = self.verts_total.saturating_sub(slot.mesh.vertices.len());
            self.tris_total = self.tris_total.saturating_sub(slot.mesh.indices.len() / 3);
            slot.mesh.clear();
            slot.active = false;
            slot.version = slot.version.wrapping_add(1).max(1);
            self.free_slots.push(sid);
        }
    }

    pub fn remesh_key(&mut self, world: &VoxelWorld, key: (i32, usize, i32)) {
        let (ccx, cy, ccz) = key;
        let mut temp = MeshBuffers::default();
        mesh_subchunk(world, ccx, cy, ccz, &mut temp);

        if temp.indices.is_empty() {
            // Empty subchunk: release slot if one existed so GPU deletes VAO cleanly!
            self.release_key(key);
            return;
        }

        let sid = self.slot_for_or_alloc(key);
        let slot = &mut self.slots[sid];
        self.verts_total = self.verts_total.saturating_sub(slot.mesh.vertices.len());
        self.tris_total = self.tris_total.saturating_sub(slot.mesh.indices.len() / 3);

        self.verts_total += temp.vertices.len();
        self.tris_total += temp.indices.len() / 3;
        slot.mesh = temp;
        slot.key = key;
        slot.active = true;
        slot.version = slot.version.wrapping_add(1).max(1);
    }

    /// Re-meshes dirty subchunks closest to `(player_ccx, player_ccz)` first!
    pub fn remesh_dirty(
        &mut self,
        world: &mut VoxelWorld,
        player_ccx: i32,
        player_ccz: i32,
        max_per_frame: usize,
    ) -> usize {
        if world.dirty_subchunks.is_empty() {
            return 0;
        }
        let mut list: Vec<(i32, (i32, usize, i32))> = world
            .dirty_subchunks
            .iter()
            .map(|&k| {
                let d2 = (k.0 - player_ccx) * (k.0 - player_ccx) + (k.2 - player_ccz) * (k.2 - player_ccz);
                (d2, k)
            })
            .collect();
        list.sort_unstable_by_key(|&(d2, _)| d2);

        let mut rebuilt = 0usize;
        for (_, key) in list.into_iter().take(max_per_frame) {
            world.dirty_subchunks.remove(&key);
            self.remesh_key(world, key);
            rebuilt += 1;
        }
        rebuilt
    }

    /// Recycles GPU mesh slots & evicts distant unedited procedural columns beyond `unload_radius_cols`!
    /// Home Yggdrasil columns (`pinned`) and any `player_edited` columns stay preserved in RAM forever
    /// (their GPU meshes simply re-appear automatically when you sail back!).
    pub fn evict_far(
        &mut self,
        world: &mut VoxelWorld,
        player_ccx: i32,
        player_ccz: i32,
        unload_radius_cols: i32,
    ) {
        let r2_mesh = unload_radius_cols * unload_radius_cols;
        let to_release: Vec<(i32, usize, i32)> = self
            .key_to_slot
            .keys()
            .copied()
            .filter(|&(ccx, _, ccz)| {
                let dx = ccx - player_ccx;
                let dz = ccz - player_ccz;
                dx * dx + dz * dz > r2_mesh
            })
            .collect();
        for key in to_release {
            self.release_key(key);
        }

        let r2_ram = (unload_radius_cols + 4) * (unload_radius_cols + 4);
        let cols_to_evict: Vec<(i32, i32)> = world
            .columns
            .iter()
            .filter(|&(&(ccx, ccz), col)| {
                if col.pinned || col.player_edited {
                    return false;
                }
                let dx = ccx - player_ccx;
                let dz = ccz - player_ccz;
                dx * dx + dz * dz > r2_ram
            })
            .map(|(&k, _)| k)
            .collect();
        for ck in cols_to_evict {
            world.columns.remove(&ck);
            world.generated_cols.remove(&ck);
            for cy in 0..CHUNKS_Y {
                world.dirty_subchunks.remove(&(ck.0, cy, ck.1));
            }
        }
    }
}

#[inline]
fn f_to_u8(v: f32) -> u8 {
    (v.clamp(0.0, 1.0) * 255.0).round() as u8
}

#[inline]
fn vertex_ao(side1: bool, side2: bool, corner: bool) -> u8 {
    let occ = if side1 && side2 {
        3
    } else {
        (side1 as u8) + (side2 as u8) + (corner as u8)
    };
    match occ {
        0 => 255,
        1 => 220,
        2 => 176,
        _ => 136,
    }
}

#[inline]
fn is_opaque(world: &VoxelWorld, x: i32, y: i32, z: i32) -> bool {
    let m = world.get(x, y, z);
    m != 0 && !is_water_voxel(m)
}

/// Greedy-meshes a single `32x32x32` subchunk `(ccx, cy, ccz)` seamlessly across infinite column boundaries!
pub fn mesh_subchunk(world: &VoxelWorld, ccx: i32, cy: usize, ccz: i32, out: &mut MeshBuffers) {
    out.clear();

    let Some(col) = world.columns.get(&(ccx, ccz)) else {
        return;
    };
    let y0_u = cy * CHUNK_SIZE;
    if y0_u >= col.alloc_y {
        return;
    }

    // Fast emptiness check inside this column's 32^3 subchunk slab!
    let mut any_non_air = false;
    let y_end_u = (y0_u + CHUNK_SIZE).min(col.alloc_y);
    'scan: for y in y0_u..y_end_u {
        let base = ChunkColumn::lidx(0, y, 0);
        let slice = &col.voxels[base..base + CHUNK_SIZE * CHUNK_SIZE];
        for &b in slice {
            if b != 0 {
                any_non_air = true;
                break 'scan;
            }
        }
    }
    if !any_non_air {
        return;
    }

    let x0 = ccx * (CHUNK_SIZE as i32);
    let y0 = y0_u as i32;
    let z0 = ccz * (CHUNK_SIZE as i32);
    let origin = [x0, y0, z0];

    let mut mask = [0u32; CHUNK_SIZE * CHUNK_SIZE];
    let mut ao_buf = [[255u8; 4]; CHUNK_SIZE * CHUNK_SIZE];

    for d in 0..3usize {
        let u = (d + 1) % 3;
        let v = (d + 2) % 3;
        let mut q = [0i32; 3];
        q[d] = 1;

        for back_face in [false, true] {
            let normal_id: u8 = match (d, back_face) {
                (0, false) => 0,
                (0, true) => 1,
                (1, false) => 2,
                (1, true) => 3,
                (2, false) => 4,
                _ => 5,
            };

            let mut x = [0i32; 3];
            for slice_local in 0..CHUNK_SIZE as i32 {
                x[d] = origin[d] + slice_local;
                mask.fill(0);

                let mut any_visible = false;
                for j in 0..CHUNK_SIZE {
                    x[v] = origin[v] + j as i32;
                    for i in 0..CHUNK_SIZE {
                        x[u] = origin[u] + i as i32;

                        let cur = col.get_local((x[0] - x0) as usize, x[1] as usize, (x[2] - z0) as usize);
                        if cur == 0 {
                            continue;
                        }
                        let nx = x[0] + if back_face { -q[0] } else { q[0] };
                        let ny = x[1] + if back_face { -q[1] } else { q[1] };
                        let nz = x[2] + if back_face { -q[2] } else { q[2] };
                        if ny < 0 {
                            continue;
                        }
                        let nb = world.get(nx, ny, nz);
                        let cur_water = is_water_voxel(cur);
                        let nb_water = is_water_voxel(nb);
                        if nb != 0 && !(nb_water && !cur_water) {
                            continue;
                        }

                        let mut su = [0i32; 3];
                        let mut sv = [0i32; 3];
                        su[u] = 1;
                        sv[v] = 1;

                        let (a00, a10, a11, a01) = if cur_water {
                            (255, 255, 255, 255)
                        } else {
                            let sample = |du_s: i32, dv_s: i32| -> bool {
                                is_opaque(
                                    world,
                                    nx + su[0] * du_s + sv[0] * dv_s,
                                    ny + su[1] * du_s + sv[1] * dv_s,
                                    nz + su[2] * du_s + sv[2] * dv_s,
                                )
                            };
                            let s_um = sample(-1, 0);
                            let s_up = sample(1, 0);
                            let s_vm = sample(0, -1);
                            let s_vp = sample(0, 1);
                            (
                                vertex_ao(s_um, s_vm, sample(-1, -1)),
                                vertex_ao(s_up, s_vm, sample(1, -1)),
                                vertex_ao(s_up, s_vp, sample(1, 1)),
                                vertex_ao(s_um, s_vp, sample(-1, 1)),
                            )
                        };

                        let q_ao = |val: u8| -> u32 {
                            match val {
                                255 => 3,
                                220 => 2,
                                176 => 1,
                                _ => 0,
                            }
                        };
                        let idx_m = j * CHUNK_SIZE + i;
                        let ao_key = q_ao(a00) | (q_ao(a10) << 2) | (q_ao(a11) << 4) | (q_ao(a01) << 6);
                        mask[idx_m] = ((cur as u32) << 8) | ao_key | 0x8000_0000;
                        ao_buf[idx_m] = [a00, a10, a11, a01];
                        any_visible = true;
                    }
                }

                if !any_visible {
                    continue;
                }

                for j in 0..CHUNK_SIZE {
                    let mut i = 0;
                    while i < CHUNK_SIZE {
                        let key = mask[j * CHUNK_SIZE + i];
                        if key == 0 {
                            i += 1;
                            continue;
                        }
                        let ao_arr = ao_buf[j * CHUNK_SIZE + i];
                        let mat_id = ((key >> 8) & 0xFF) as u8;
                        let uniform_ao = ao_arr[0] == ao_arr[1] && ao_arr[1] == ao_arr[2] && ao_arr[2] == ao_arr[3];

                        let mut w = 1usize;
                        let mut h = 1usize;
                        if uniform_ao {
                            while i + w < CHUNK_SIZE && mask[j * CHUNK_SIZE + (i + w)] == key {
                                w += 1;
                            }
                            'height: while j + h < CHUNK_SIZE {
                                for k in 0..w {
                                    if mask[(j + h) * CHUNK_SIZE + (i + k)] != key {
                                        break 'height;
                                    }
                                }
                                h += 1;
                            }
                        }

                        for dy in 0..h {
                            for dx in 0..w {
                                mask[(j + dy) * CHUNK_SIZE + (i + dx)] = 0;
                            }
                        }

                        let mut base_pos = [0.0f32; 3];
                        base_pos[d] = if back_face { x[d] as f32 } else { (x[d] + 1) as f32 };
                        base_pos[u] = (origin[u] + i as i32) as f32;
                        base_pos[v] = (origin[v] + j as i32) as f32;

                        let mut du_vec = [0.0f32; 3];
                        let mut dv_vec = [0.0f32; 3];
                        du_vec[u] = w as f32;
                        dv_vec[v] = h as f32;

                        let to_world = |p: [f32; 3]| -> [f32; 3] {
                            [p[0] * VOXEL_SIZE, p[1] * VOXEL_SIZE, p[2] * VOXEL_SIZE]
                        };

                        let c00 = to_world(base_pos);
                        let c10 = to_world([base_pos[0] + du_vec[0], base_pos[1] + du_vec[1], base_pos[2] + du_vec[2]]);
                        let c11 = to_world([
                            base_pos[0] + du_vec[0] + dv_vec[0],
                            base_pos[1] + du_vec[1] + dv_vec[1],
                            base_pos[2] + du_vec[2] + dv_vec[2],
                        ]);
                        let c01 = to_world([base_pos[0] + dv_vec[0], base_pos[1] + dv_vec[1], base_pos[2] + dv_vec[2]]);

                        let md = material_def(mat_id);
                        let rgb = [f_to_u8(md.color[0]), f_to_u8(md.color[1]), f_to_u8(md.color[2])];
                        let rough = f_to_u8(md.roughness);
                        let metal = f_to_u8(md.metallic);
                        let emis = f_to_u8(md.emissive / 3.0);
                        let sss = f_to_u8(md.sss);
                        let sway = f_to_u8(md.sway);
                        let rainbow = f_to_u8(md.rainbow_tint);
                        let flags = if is_water_voxel(mat_id) { 2 } else { 0 };

                        if !back_face {
                            out.push_quad(
                                c00, c10, c11, c01,
                                [ao_arr[0], ao_arr[1], ao_arr[2], ao_arr[3]],
                                rgb, normal_id, rough, metal, emis, sss, sway, rainbow, flags,
                            );
                        } else {
                            out.push_quad(
                                c00, c01, c11, c10,
                                [ao_arr[0], ao_arr[3], ao_arr[2], ao_arr[1]],
                                rgb, normal_id, rough, metal, emis, sss, sway, rainbow, flags,
                            );
                        }

                        i += w;
                    }
                }
            }
        }
    }
}

/// Compact micro-voxel sculptor grid for articulated unicorn parts, Magic Sea Turtles & fine food models.
#[derive(Clone, Copy)]
pub struct MicroVoxelCell {
    pub solid: bool,
    pub rgb: [u8; 3],
    pub roughness: u8,
    pub metallic: u8,
    pub emissive: u8,
    pub sss: u8,
    pub rainbow: u8,
}

impl Default for MicroVoxelCell {
    fn default() -> Self {
        Self {
            solid: false,
            rgb: [255, 255, 255],
            roughness: 140,
            metallic: 10,
            emissive: 0,
            sss: 40,
            rainbow: 0,
        }
    }
}

pub struct MicroGrid {
    pub sx: usize,
    pub sy: usize,
    pub sz: usize,
    pub cells: Vec<MicroVoxelCell>,
}

impl MicroGrid {
    pub fn new(sx: usize, sy: usize, sz: usize) -> Self {
        Self {
            sx,
            sy,
            sz,
            cells: vec![MicroVoxelCell::default(); sx * sy * sz],
        }
    }

    #[inline]
    pub fn set(&mut self, x: i32, y: i32, z: i32, cell: MicroVoxelCell) {
        if x >= 0 && y >= 0 && z >= 0 && (x as usize) < self.sx && (y as usize) < self.sy && (z as usize) < self.sz {
            let idx = (y as usize * self.sz + z as usize) * self.sx + x as usize;
            self.cells[idx] = cell;
        }
    }

    #[inline]
    pub fn is_solid(&self, x: i32, y: i32, z: i32) -> bool {
        if x < 0 || y < 0 || z < 0 || (x as usize) >= self.sx || (y as usize) >= self.sy || (z as usize) >= self.sz {
            return false;
        }
        self.cells[(y as usize * self.sz + z as usize) * self.sx + x as usize].solid
    }

    pub fn build_mesh(&self, pivot: [f32; 3], scale: f32) -> MeshBuffers {
        let mut mesh = MeshBuffers::default();
        let dirs: [([i32; 3], u8, [[f32; 3]; 4], [i32; 3], [i32; 3]); 6] = [
            ([1, 0, 0], 0, [[1.0, 0.0, 0.0], [1.0, 1.0, 0.0], [1.0, 1.0, 1.0], [1.0, 0.0, 1.0]], [0, 1, 0], [0, 0, 1]),
            ([-1, 0, 0], 1, [[0.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 1.0, 1.0], [0.0, 1.0, 0.0]], [0, 0, 1], [0, 1, 0]),
            ([0, 1, 0], 2, [[0.0, 1.0, 0.0], [0.0, 1.0, 1.0], [1.0, 1.0, 1.0], [1.0, 1.0, 0.0]], [0, 0, 1], [1, 0, 0]),
            ([0, -1, 0], 3, [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [1.0, 0.0, 1.0], [0.0, 0.0, 1.0]], [1, 0, 0], [0, 0, 1]),
            ([0, 0, 1], 4, [[0.0, 0.0, 1.0], [1.0, 0.0, 1.0], [1.0, 1.0, 1.0], [0.0, 1.0, 1.0]], [1, 0, 0], [0, 1, 0]),
            ([0, 0, -1], 5, [[0.0, 0.0, 0.0], [0.0, 1.0, 0.0], [1.0, 1.0, 0.0], [1.0, 0.0, 0.0]], [0, 1, 0], [1, 0, 0]),
        ];

        for y in 0..self.sy as i32 {
            for z in 0..self.sz as i32 {
                for x in 0..self.sx as i32 {
                    let cell = self.cells[(y as usize * self.sz + z as usize) * self.sx + x as usize];
                    if !cell.solid {
                        continue;
                    }
                    for &(n, nid, corners, u_ax, v_ax) in &dirs {
                        let nx = x + n[0];
                        let ny = y + n[1];
                        let nz = z + n[2];
                        if self.is_solid(nx, ny, nz) {
                            continue;
                        }
                        let mut pts = [[0.0f32; 3]; 4];
                        let mut ao = [255u8; 4];
                        let corner_signs = [(-1, -1), (1, -1), (1, 1), (-1, 1)];
                        for c in 0..4 {
                            pts[c] = [
                                (x as f32 + corners[c][0] - pivot[0]) * scale,
                                (y as f32 + corners[c][1] - pivot[1]) * scale,
                                (z as f32 + corners[c][2] - pivot[2]) * scale,
                            ];
                            let (su, sv) = corner_signs[c];
                            let s1 = self.is_solid(nx + u_ax[0] * su, ny + u_ax[1] * su, nz + u_ax[2] * su);
                            let s2 = self.is_solid(nx + v_ax[0] * sv, ny + v_ax[1] * sv, nz + v_ax[2] * sv);
                            let sc = self.is_solid(
                                nx + u_ax[0] * su + v_ax[0] * sv,
                                ny + u_ax[1] * su + v_ax[1] * sv,
                                nz + u_ax[2] * su + v_ax[2] * sv,
                            );
                            ao[c] = vertex_ao(s1, s2, sc);
                        }
                        mesh.push_quad(
                            pts[0], pts[1], pts[2], pts[3],
                            ao, cell.rgb, nid,
                            cell.roughness, cell.metallic, cell.emissive,
                            cell.sss, 0, cell.rainbow, 1,
                        );
                    }
                }
            }
        }
        mesh
    }
}
