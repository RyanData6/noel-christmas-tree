# Build a decorated Christmas tree in Blender 4.5 from photo references:
# - full conical fir silhouette
# - dense green needles
# - warm fairy lights and gold/red baubles
# - star topper, wooden stand, light snow on upper branches
#
# blender.exe --background --python build_christmas_tree.py

import math
import os
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets"
BLEND_DIR = ROOT / "blender"
REF_PATH = ROOT / "reference" / "christmas-tree-reference.jpg"
FULL_REF_PATH = ROOT / "reference" / "christmas-tree-full.jpg"

TREE_HEIGHT = 7.1
TREE_RADIUS = 2.62
TRUNK_HEIGHT = 0.72
FOLIAGE_BOTTOM = 0.58
SEED = 20261220

rng = random.Random(SEED)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.curves,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for item in list(block):
            block.remove(item)


def new_material(name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def link_object(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def mesh_from_bmesh(name, bm, material):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    if material:
        obj.data.materials.append(material)
    return link_object(obj)


def set_smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def radius_at_height(z):
    t = (z - FOLIAGE_BOTTOM) / max(0.001, TREE_HEIGHT - FOLIAGE_BOTTOM)
    t = min(1.0, max(0.0, t))
    # Slightly fuller lower skirt, matching a dressed fir.
    cone = (1.0 - t) ** 0.92
    swell = 1.0 + 0.08 * math.sin(t * math.pi)
    return TREE_RADIUS * cone * swell


def make_trunk(material):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=18,
        radius1=0.20,
        radius2=0.11,
        depth=TRUNK_HEIGHT + 0.55,
    )
    for vert in bm.verts:
        vert.co.z += (TRUNK_HEIGHT + 0.55) * 0.5
        wobble = 0.012 * math.sin(vert.co.z * 17.0) + 0.008 * math.cos(vert.co.z * 9.0)
        vert.co.x += wobble
        vert.co.y += wobble * 0.6
    obj = mesh_from_bmesh("Trunk", bm, material)
    set_smooth(obj)
    return obj


def make_stand(material):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=16,
        radius1=0.46,
        radius2=0.38,
        depth=0.16,
    )
    for vert in bm.verts:
        vert.co.z += 0.08
    obj = mesh_from_bmesh("TreeStand", bm, material)
    set_smooth(obj)
    return obj


def make_core(material):
    bm = bmesh.new()
    segments = 28
    rings = 18
    verts_rings = []
    for ring in range(rings + 1):
        t = ring / rings
        z = FOLIAGE_BOTTOM + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.18)
        radius = radius_at_height(z) * 0.88
        ring_verts = []
        for i in range(segments):
            angle = (i / segments) * math.tau
            noise = 0.035 * math.sin(angle * 5.0 + t * 11.0)
            ring_verts.append(
                bm.verts.new(
                    (
                        math.cos(angle) * (radius + noise),
                        math.sin(angle) * (radius + noise),
                        z,
                    )
                )
            )
        verts_rings.append(ring_verts)
    bm.verts.ensure_lookup_table()
    for ring in range(rings):
        for i in range(segments):
            v1 = verts_rings[ring][i]
            v2 = verts_rings[ring][(i + 1) % segments]
            v3 = verts_rings[ring + 1][(i + 1) % segments]
            v4 = verts_rings[ring + 1][i]
            bm.faces.new((v1, v2, v3, v4))
    tip = bm.verts.new((0.0, 0.0, TREE_HEIGHT - 0.08))
    for i in range(segments):
        bm.faces.new((verts_rings[-1][i], verts_rings[-1][(i + 1) % segments], tip))
    obj = mesh_from_bmesh("FoliageCore", bm, material)
    set_smooth(obj)
    return obj


def add_needle(bm, base, direction, length, width):
    direction = direction.normalized()
    side = direction.cross(Vector((0.0, 0.0, 1.0)))
    if side.length < 1e-4:
        side = Vector((0.0, 1.0, 0.0))
    side.normalize()
    tip = base + direction * length
    v0 = bm.verts.new(base + side * width)
    v1 = bm.verts.new(base - side * width)
    v2 = bm.verts.new(tip)
    bm.faces.new((v0, v1, v2))


def build_cluster_bmesh():
    """A compact fir sprig: short twig with needles fanning to both sides."""
    bm = bmesh.new()
    twig_len = 0.22
    add_needle(bm, Vector((0.0, 0.0, 0.0)), Vector((1.0, 0.0, 0.0)), twig_len, 0.008)
    pairs = 8
    for i in range(pairs):
        t = (i + 0.3) / pairs
        origin = Vector((t * twig_len, 0.0, 0.0))
        length = 0.07 + (1.0 - t) * 0.05
        spread = 0.62 + rng.uniform(-0.08, 0.08)
        for sign in (-1.0, 1.0):
            direction = Vector((0.38, sign * spread, rng.uniform(-0.18, 0.12)))
            add_needle(bm, origin, direction, length, 0.008)
        add_needle(
            bm,
            origin,
            Vector((0.22, rng.uniform(-0.12, 0.12), 0.75)),
            length * 0.7,
            0.007,
        )
    bm.normal_update()
    return bm


def append_cluster(target_bm, cluster_bm, matrix):
    vert_map = {}
    for vert in cluster_bm.verts:
        vert_map[vert] = target_bm.verts.new(matrix @ vert.co)
    target_bm.verts.ensure_lookup_table()
    for face in cluster_bm.faces:
        try:
            target_bm.faces.new([vert_map[v] for v in face.verts])
        except ValueError:
            continue


def paint_needle_spray():
    size = 512
    image = bpy.data.images.new("NeedleSpray", width=size, height=size, alpha=True)
    pixels = [0.0] * (size * size * 4)

    def set_px(x, y, color):
        if 0 <= x < size and 0 <= y < size:
            index = (y * size + x) * 4
            pixels[index] = color[0]
            pixels[index + 1] = color[1]
            pixels[index + 2] = color[2]
            pixels[index + 3] = color[3]

    def draw_line(x0, y0, x1, y1, color, thickness=1):
        steps = int(max(abs(x1 - x0), abs(y1 - y0), 1) * 1.6)
        for step in range(steps + 1):
            t = step / steps
            x = int(x0 + (x1 - x0) * t)
            y = int(y0 + (y1 - y0) * t)
            for oy in range(-thickness, thickness + 1):
                for ox in range(-thickness, thickness + 1):
                    if ox * ox + oy * oy <= thickness * thickness + 1:
                        set_px(x + ox, y + oy, color)

    # Central twig.
    draw_line(22, 256, 496, 256, (0.08, 0.13, 0.05, 1.0), 5)
    for i in range(118):
        t = i / 117
        origin_x = 30 + t * 450
        origin_y = 256 + math.sin(t * 13.0) * 6
        length = 118 + (1.0 - t) * 96
        shade = 0.06 + rng.random() * 0.14
        color = (0.03 + shade * 0.18, 0.16 + shade * 0.85, 0.05 + shade * 0.16, 1.0)
        highlight = (0.08 + shade * 0.2, 0.28 + shade, 0.09 + shade * 0.18, 1.0)
        for sign in (-1.0, 1.0):
            angle = sign * (0.72 + rng.random() * 0.38)
            tip_x = origin_x + math.cos(angle) * length * 0.32 + 16
            tip_y = origin_y + math.sin(angle) * length
            draw_line(origin_x, origin_y, tip_x, tip_y, color, 2)
            for k in range(8):
                u = 0.12 + k * 0.11
                bx = origin_x + (tip_x - origin_x) * u
                by = origin_y + (tip_y - origin_y) * u
                draw_line(
                    bx,
                    by,
                    bx + 14,
                    by + sign * (14 + rng.random() * 12),
                    highlight if k % 2 == 0 else color,
                    1,
                )
    image.pixels = pixels
    image.pack()
    spray_path = BLEND_DIR / "needle-spray.png"
    image.filepath_raw = str(spray_path)
    image.file_format = "PNG"
    image.save()
    return image


def make_card_material(image):
    mat = new_material("NeedleCards", (0.08, 0.24, 0.1), roughness=0.7)
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    if hasattr(mat, "blend_method"):
        mat.blend_method = "CLIP"
    if hasattr(mat, "shadow_method"):
        mat.shadow_method = "CLIP"
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.35
    mat.use_backface_culling = False
    return mat


def append_card(bm, matrix, width, height):
    hw = width * 0.5
    hh = height * 0.5
    corners = [
        Vector((-hw, 0.0, -hh)),
        Vector((hw, 0.0, -hh)),
        Vector((hw, 0.0, hh)),
        Vector((-hw, 0.0, hh)),
    ]
    verts = [bm.verts.new(matrix @ corner) for corner in corners]
    face = bm.faces.new(verts)
    uv_layer = bm.loops.layers.uv.verify()
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    # Crossed card for volume.
    corners_b = [
        Vector((0.0, -hw, -hh)),
        Vector((0.0, hw, -hh)),
        Vector((0.0, hw, hh)),
        Vector((0.0, -hw, hh)),
    ]
    verts_b = [bm.verts.new(matrix @ corner) for corner in corners_b]
    face_b = bm.faces.new(verts_b)
    for loop, uv in zip(face_b.loops, uvs):
        loop[uv_layer].uv = uv


def make_branch_layers(material):
    """Stacked drooping fir shelves that fill the silhouette between needle cards."""
    target = bmesh.new()
    layers = 13
    for layer in range(layers):
        t = layer / (layers - 1)
        z_base = FOLIAGE_BOTTOM + 0.04 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.62)
        radius = radius_at_height(z_base + 0.12) * (0.74 + 0.04 * math.sin(layer * 1.9))
        height = 0.48 + (1.0 - t) * 0.28
        tmp = bmesh.new()
        bmesh.ops.create_cone(
            tmp,
            cap_ends=True,
            cap_tris=False,
            segments=26,
            radius1=max(0.18, radius),
            radius2=0.07 + (1.0 - t) * 0.05,
            depth=height,
        )
        for vert in tmp.verts:
            radial = math.hypot(vert.co.x, vert.co.y)
            if radial > 0.04:
                droop = (radial / max(radius, 0.001)) ** 1.35
                vert.co.z -= droop * (0.16 + (1.0 - t) * 0.1)
                wobble = 1.0 + 0.035 * math.sin(layer * 2.3 + math.atan2(vert.co.y, vert.co.x) * 5.0)
                vert.co.x *= wobble
                vert.co.y *= wobble
            vert.co.z += z_base + height * 0.28
        vert_map = {}
        for vert in tmp.verts:
            vert_map[vert] = target.verts.new(vert.co)
        target.verts.ensure_lookup_table()
        for face in tmp.faces:
            try:
                target.faces.new([vert_map[v] for v in face.verts])
            except ValueError:
                continue
        tmp.free()
    obj = mesh_from_bmesh("BranchLayers", target, material)
    set_smooth(obj)
    return obj


def make_needles(material):
    spray = paint_needle_spray()
    card_material = make_card_material(spray)
    cards = bmesh.new()
    cards.loops.layers.uv.verify()
    card_count = 2800
    for i in range(card_count):
        t = rng.random() ** 0.78
        z = FOLIAGE_BOTTOM + 0.02 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.22)
        radius = radius_at_height(z)
        angle = rng.uniform(0.0, math.tau)
        shell = 0.62 + rng.random() * 0.4
        radial = radius * shell
        droop = 0.16 + (1.0 - t) * 0.24
        outward = Vector((math.cos(angle), math.sin(angle), -droop)).normalized()
        scale = (0.48 + (1.0 - t) * 0.58) * rng.uniform(0.82, 1.16)
        matrix = (
            Matrix.Translation((math.cos(angle) * radial, math.sin(angle) * radial, z))
            @ outward.to_track_quat("X", "Z").to_matrix().to_4x4()
            @ Matrix.Scale(scale, 4)
            @ Euler((rng.uniform(-0.25, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(-0.4, 0.4))).to_matrix().to_4x4()
        )
        append_card(cards, matrix, 0.52, 0.32)
    card_obj = mesh_from_bmesh("NeedleCards", cards, card_material)

    # Geometric sprigs keep the silhouette from looking like flat cards only.
    cluster_bm = build_cluster_bmesh()
    foliage = bmesh.new()
    cluster_total = 0
    cluster_count = 3000
    for i in range(cluster_count):
        t = rng.random() ** 0.82
        z = FOLIAGE_BOTTOM + 0.04 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.28)
        radius = radius_at_height(z)
        angle = rng.uniform(0.0, math.tau)
        radial = radius * (0.58 + rng.random() * 0.42)
        droop = 0.12 + (1.0 - t) * 0.2
        outward = Vector((math.cos(angle), math.sin(angle), -droop)).normalized()
        scale = (0.85 + (1.0 - t) * 0.6) * rng.uniform(0.9, 1.15)
        matrix = (
            Matrix.Translation((math.cos(angle) * radial, math.sin(angle) * radial, z))
            @ outward.to_track_quat("X", "Z").to_matrix().to_4x4()
            @ Matrix.Scale(scale, 4)
        )
        append_cluster(foliage, cluster_bm, matrix)
        cluster_total += 1
    cluster_bm.free()
    needle_obj = mesh_from_bmesh("Needles", foliage, material)
    print(f"Needle cards: {card_count}, sprigs: {cluster_total}, card faces: {len(card_obj.data.polygons)}")
    return needle_obj


def make_uv_sphere(name, radius, location, material, segments=16, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    obj = mesh_from_bmesh(name, bm, material)
    obj.location = location
    set_smooth(obj)
    return obj


def make_ornaments(gold_mat, red_mat, pearl_mat):
    ornaments = []
    count = 156
    for i in range(count):
        t = rng.random() ** 0.85
        z = FOLIAGE_BOTTOM + 0.25 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.85)
        radius = radius_at_height(z) * rng.uniform(0.86, 1.02)
        angle = rng.uniform(0.0, math.tau)
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        roll = rng.random()
        if roll < 0.46:
            mat = gold_mat
            size = rng.uniform(0.10, 0.155)
        elif roll < 0.78:
            mat = red_mat
            size = rng.uniform(0.095, 0.148)
        else:
            mat = pearl_mat
            size = rng.uniform(0.085, 0.128)
        obj = make_uv_sphere(f"Ornament_{i:03d}", size, loc, mat, 14, 8)
        # Tiny cap.
        cap = make_uv_sphere(f"OrnamentCap_{i:03d}", size * 0.22, loc + Vector((0, 0, size * 0.92)), gold_mat, 8, 6)
        ornaments.extend((obj, cap))
    return ornaments


def make_lights(warm_mat, gold_mat):
    lights = []
    turns = 11.5
    samples = 420
    for i in range(samples):
        t = i / (samples - 1)
        z = FOLIAGE_BOTTOM + 0.16 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.5)
        radius = radius_at_height(z) * 0.97
        angle = t * turns * math.tau
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        mat = warm_mat if i % 3 else gold_mat
        obj = make_uv_sphere(f"Light_{i:03d}", 0.042, loc, mat, 8, 6)
        lights.append(obj)
    # A second inner spiral so the tree reads as lit from within.
    inner_samples = 180
    for i in range(inner_samples):
        t = i / (inner_samples - 1)
        z = FOLIAGE_BOTTOM + 0.28 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.7)
        radius = radius_at_height(z) * 0.62
        angle = t * 8.4 * math.tau + 0.7
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        obj = make_uv_sphere(f"InnerLight_{i:03d}", 0.03, loc, warm_mat, 8, 6)
        lights.append(obj)
    return lights


def make_garland(bead_mat):
    beads = []
    turns = 5.0
    samples = 190
    for i in range(samples):
        t = i / (samples - 1)
        z = FOLIAGE_BOTTOM + 0.35 + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.9)
        radius = radius_at_height(z) * 1.01
        angle = -t * turns * math.tau + 0.8
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        beads.append(make_uv_sphere(f"Garland_{i:03d}", 0.022, loc, bead_mat, 8, 6))
    return beads


def make_star(material):
    bm = bmesh.new()
    outer = 0.38
    inner = 0.16
    thickness = 0.07
    front = []
    back = []
    for i in range(10):
        radius = outer if i % 2 == 0 else inner
        angle = (i / 10) * math.tau - math.pi / 2
        x = math.cos(angle) * radius
        y = math.sin(angle) * radius
        front.append(bm.verts.new((x, y, thickness * 0.5)))
        back.append(bm.verts.new((x, y, -thickness * 0.5)))
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(10):
        bm.faces.new((front[i], front[(i + 1) % 10], back[(i + 1) % 10], back[i]))
    obj = mesh_from_bmesh("Star", bm, material)
    obj.location = (0.0, 0.0, TREE_HEIGHT + 0.42)
    obj.scale = (1.42, 1.42, 1.42)
    obj.rotation_euler = (math.radians(90.0), 0.0, math.radians(18.0))
    return obj


def make_snow_caps(material):
    caps = []
    for i in range(64):
        t = 0.35 + rng.random() * 0.62
        z = FOLIAGE_BOTTOM + t * (TREE_HEIGHT - FOLIAGE_BOTTOM - 0.3)
        radius = radius_at_height(z) * rng.uniform(0.35, 0.92)
        angle = rng.uniform(0.0, math.tau)
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z + 0.04))
        obj = make_uv_sphere(f"SnowCap_{i:03d}", rng.uniform(0.05, 0.11), loc, material, 8, 6)
        obj.scale = (1.4, 1.1, 0.38)
        caps.append(obj)
    return caps


def add_reference_empty():
    if REF_PATH.exists():
        img = bpy.data.images.load(str(REF_PATH))
        bpy.ops.object.empty_add(type="IMAGE", location=(4.8, -6.2, 3.4))
        empty = bpy.context.active_object
        empty.name = "ReferencePhoto"
        empty.data = img
        empty.empty_display_size = 4.5
        empty.rotation_euler = (math.radians(90.0), 0.0, math.radians(28.0))
    if FULL_REF_PATH.exists():
        img = bpy.data.images.load(str(FULL_REF_PATH))
        bpy.ops.object.empty_add(type="IMAGE", location=(-5.2, -6.0, 3.6))
        empty = bpy.context.active_object
        empty.name = "ReferenceFullTree"
        empty.data = img
        empty.empty_display_size = 4.8
        empty.rotation_euler = (math.radians(90.0), 0.0, math.radians(-24.0))


def setup_preview():
    world = bpy.data.worlds.new("NightWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.01, 0.02, 0.045, 1.0)
    bg.inputs[1].default_value = 0.35

    bpy.ops.object.light_add(type="AREA", location=(4.5, -5.5, 7.5))
    key = bpy.context.active_object
    key.data.energy = 850
    key.data.color = (1.0, 0.86, 0.62)
    key.data.size = 4.5

    bpy.ops.object.light_add(type="AREA", location=(-5.0, 3.5, 5.0))
    rim = bpy.context.active_object
    rim.data.energy = 280
    rim.data.color = (0.45, 0.62, 1.0)
    rim.data.size = 5.0

    bpy.ops.object.light_add(type="POINT", location=(0.0, 0.0, 3.4))
    fill = bpy.context.active_object
    fill.data.energy = 120
    fill.data.color = (1.0, 0.78, 0.42)

    bpy.ops.object.camera_add(location=(0.0, -14.8, 4.1), rotation=(math.radians(82.0), 0.0, 0.0))
    cam = bpy.context.active_object
    cam.data.lens = 42
    bpy.context.scene.camera = cam

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 1600
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    if hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 48
        if hasattr(scene.eevee, "use_bloom"):
            scene.eevee.use_bloom = True
            scene.eevee.bloom_intensity = 0.18
            scene.eevee.bloom_threshold = 0.7


def join_meshes_by_material():
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH" or not obj.data.materials:
            continue
        key = obj.data.materials[0].name
        groups.setdefault(key, []).append(obj)
    for material_name, objects in groups.items():
        if len(objects) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        with bpy.context.temp_override(
            active_object=objects[0],
            selected_objects=objects,
            selected_editable_objects=objects,
        ):
            bpy.ops.object.join()
        objects[0].name = material_name
        objects[0].data.name = material_name


def export_glb(path):
    join_meshes_by_material()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and not obj.name.startswith("Preview"):
            obj.select_set(True)
    bpy.context.view_layer.objects.active = next(
        obj for obj in bpy.context.scene.objects if obj.type == "MESH"
    )
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_yup=True,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    BLEND_DIR.mkdir(parents=True, exist_ok=True)
    clear_scene()

    needle_mat = new_material("Needles", (0.035, 0.16, 0.07), roughness=0.72)
    core_mat = new_material("Core", (0.012, 0.04, 0.024), roughness=0.9)
    branch_mat = new_material("Branches", (0.018, 0.08, 0.038), roughness=0.84)
    trunk_mat = new_material("Trunk", (0.16, 0.09, 0.045), roughness=0.78)
    stand_mat = new_material("Stand", (0.12, 0.07, 0.04), roughness=0.62)
    gold_mat = new_material("Gold", (0.83, 0.64, 0.22), metallic=1.0, roughness=0.18)
    red_mat = new_material("Red", (0.48, 0.07, 0.08), metallic=0.35, roughness=0.22)
    pearl_mat = new_material("Pearl", (0.86, 0.82, 0.72), metallic=0.55, roughness=0.2)
    warm_mat = new_material(
        "WarmLight",
        (1.0, 0.86, 0.55),
        roughness=0.25,
        emission=(1.0, 0.82, 0.45),
        emission_strength=9.5,
    )
    bulb_gold_mat = new_material(
        "GoldLight",
        (1.0, 0.78, 0.32),
        roughness=0.22,
        emission=(1.0, 0.74, 0.28),
        emission_strength=8.2,
    )
    star_mat = new_material(
        "Star",
        (0.96, 0.78, 0.32),
        metallic=0.72,
        roughness=0.18,
        emission=(1.0, 0.82, 0.38),
        emission_strength=4.6,
    )
    snow_mat = new_material("Snow", (0.86, 0.91, 0.96), roughness=0.9)

    make_stand(stand_mat)
    make_trunk(trunk_mat)
    make_core(core_mat)
    make_branch_layers(branch_mat)
    make_needles(needle_mat)
    make_ornaments(gold_mat, red_mat, pearl_mat)
    make_lights(warm_mat, bulb_gold_mat)
    make_garland(gold_mat)
    make_star(star_mat)
    make_snow_caps(snow_mat)
    add_reference_empty()
    setup_preview()

    blend_path = BLEND_DIR / "christmas_tree.blend"
    glb_path = OUT_DIR / "christmas-tree.glb"
    preview_path = BLEND_DIR / "preview-front.png"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    export_glb(glb_path)

    bpy.context.scene.render.filepath = str(preview_path)
    bpy.ops.render.render(write_still=True)

    # Three-quarter view.
    cam = bpy.context.scene.camera
    cam.location = (8.6, -10.4, 4.0)
    cam.rotation_euler = (math.radians(78.0), 0.0, math.radians(40.0))
    bpy.context.scene.render.filepath = str(BLEND_DIR / "preview-quarter.png")
    bpy.ops.render.render(write_still=True)

    print(f"Saved blend: {blend_path}")
    print(f"Saved glb: {glb_path} size={os.path.getsize(glb_path)}")
    print(f"Saved preview: {preview_path}")


if __name__ == "__main__":
    main()
