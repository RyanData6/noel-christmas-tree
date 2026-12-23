# Unique Christmas tree for this night scene.
# Combines:
# - Poly Haven fir needle cards and bark (real foliage)
# - Christmas-tree density and stacked foliage tiers, not a smooth cone
# - Glass baubles, bead garland, pinecones, gold star
# - Warm fairy lights nested in the needles
#
# blender.exe --background --python build_unique_christmas_tree.py

import math
import os
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets"
BLEND_DIR = ROOT / "blender"
TEX_DIR = ROOT / "assets" / "candidates" / "compare" / "polyhaven" / "textures"
ATLAS_PATH = BLEND_DIR / "needle-atlas.png"

TREE_HEIGHT = 7.55
TREE_RADIUS = 2.62
FOLIAGE_BOTTOM = 0.58
FOLIAGE_TOP = 7.22
TIER_COUNT = 6
TIER_OVERLAP = 1.16
SEED = 20261220

rng = random.Random(SEED)

# Image-space boxes of usable Poly Haven needle sprays. Stem sits at the
# bottom of each crop, so cards grow upward along local +Y.
SPRAYS = [
    (193, 47, 438, 318),
    (551, 101, 603, 233),
    (668, 41, 960, 377),
    (395, 296, 470, 391),
    (505, 266, 645, 409),
    (312, 409, 659, 794),
    (649, 463, 980, 849),
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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


def foliage_t(z):
    return max(0.0, min(1.0, (z - FOLIAGE_BOTTOM) / (FOLIAGE_TOP - FOLIAGE_BOTTOM)))


def envelope_radius(t):
    shoulder = 1.0 - 0.04 * math.sin(t * math.pi)
    return TREE_RADIUS * ((1.0 - t) ** 0.62) * shoulder


def tier_local(z):
    t = foliage_t(z)
    tier = min(TIER_COUNT - 1, int(t * TIER_COUNT))
    t0 = tier / TIER_COUNT
    return max(0.0, min(1.0, (t - t0) * TIER_COUNT))


def radius_at_height(z):
    # Overlapping skirts, same idea as stacked-cone Christmas trees:
    # each tier is widest at its lower rim, then tucks in before the next shelf.
    t = foliage_t(z)
    radius = 0.05
    for tier in range(TIER_COUNT):
        t0 = tier / TIER_COUNT
        t1 = min(1.0, (tier + TIER_OVERLAP) / TIER_COUNT)
        if t < t0 - 1e-6 or t > t1 + 1e-6:
            continue
        local = max(0.0, min(1.0, (t - t0) / max(1e-4, t1 - t0)))
        skirt = envelope_radius(t0) * (1.1 - 0.64 * (local ** 0.72))
        radius = max(radius, skirt)
    if t > 0.94:
        tip = envelope_radius(t) * 1.2
        radius = min(radius, max(0.07, tip))
    return max(0.05, radius)


def bake_needle_atlas():
    if not ATLAS_PATH.exists():
        raise FileNotFoundError(f"Missing baked needle atlas: {ATLAS_PATH}")
    return ATLAS_PATH


def new_principled(name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.45
    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat, bsdf


def make_needle_material(atlas_path):
    mat, bsdf = new_principled("NeedleCards", (0.07, 0.18, 0.08), roughness=0.62)
    image = bpy.data.images.load(str(atlas_path))
    image.colorspace_settings.name = "sRGB"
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
        mat.alpha_threshold = 0.32
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    mat.use_backface_culling = False
    return mat


def make_bark_material():
    mat, bsdf = new_principled("Bark", (0.18, 0.11, 0.06), roughness=0.86)
    image = bpy.data.images.load(str(TEX_DIR / "fir_sapling_medium_branches_diff_1k.jpg"))
    image.colorspace_settings.name = "sRGB"
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nor_path = TEX_DIR / "fir_sapling_medium_branches_nor_gl_1k.jpg"
    if nor_path.exists():
        nor_image = bpy.data.images.load(str(nor_path))
        nor_image.colorspace_settings.name = "Non-Color"
        nor = mat.node_tree.nodes.new("ShaderNodeTexImage")
        nor.image = nor_image
        normal = mat.node_tree.nodes.new("ShaderNodeNormalMap")
        mat.node_tree.links.new(nor.outputs["Color"], normal.inputs["Color"])
        mat.node_tree.links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def spray_uv(box, atlas_size=1024):
    x0, y0, x1, y1 = box
    pad = 2
    u0 = (x0 + pad) / atlas_size
    u1 = (x1 - pad) / atlas_size
    v1 = 1.0 - (y0 + pad) / atlas_size
    v0 = 1.0 - (y1 - pad) / atlas_size
    aspect = max(0.28, (x1 - x0) / max(1, y1 - y0))
    return (u0, v0, u1, v1, aspect)


SPRAY_UVS = [spray_uv(box) for box in SPRAYS]


def add_card(bm, matrix, width, height, uv):
    u0, v0, u1, v1, _aspect = uv
    hw = width * 0.5
    corners = [
        Vector((-hw, 0.0, 0.0)),
        Vector((hw, 0.0, 0.0)),
        Vector((hw, 0.0, height)),
        Vector((-hw, 0.0, height)),
    ]
    uv_layer = bm.loops.layers.uv.verify()
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    verts = [bm.verts.new(matrix @ corner) for corner in corners]
    face = bm.faces.new(verts)
    for loop, coord in zip(face.loops, uvs):
        loop[uv_layer].uv = coord
    # Crossed card for volume from every orbit angle.
    corners_b = [
        Vector((0.0, -hw, 0.0)),
        Vector((0.0, hw, 0.0)),
        Vector((0.0, hw, height)),
        Vector((0.0, -hw, height)),
    ]
    verts_b = [bm.verts.new(matrix @ corner) for corner in corners_b]
    face_b = bm.faces.new(verts_b)
    for loop, coord in zip(face_b.loops, uvs):
        loop[uv_layer].uv = coord


def card_matrix(origin, outward, up_hint, roll):
    z_axis = outward.normalized()
    x_axis = z_axis.cross(up_hint)
    if x_axis.length < 1e-4:
        x_axis = z_axis.cross(Vector((0.0, 0.0, 1.0)))
    x_axis.normalize()
    y_axis = x_axis.cross(z_axis).normalized()
    rot = Matrix((
        (x_axis.x, y_axis.x, z_axis.x, 0.0),
        (x_axis.y, y_axis.y, z_axis.y, 0.0),
        (x_axis.z, y_axis.z, z_axis.z, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    # Cards are authored along local +Z; rotate so +Z follows the spray.
    basis = Matrix.Rotation(roll, 4, z_axis)
    return Matrix.Translation(origin) @ basis @ rot


def add_cylinder(bm, start, end, radius_a, radius_b, segments=7):
    direction = end - start
    length = direction.length
    if length < 1e-4:
        return
    tmp = bmesh.new()
    bmesh.ops.create_cone(
        tmp,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_a,
        radius2=radius_b,
        depth=length,
    )
    z_axis = direction.normalized()
    up = Vector((0.0, 0.0, 1.0))
    if abs(z_axis.dot(up)) > 0.96:
        up = Vector((1.0, 0.0, 0.0))
    x_axis = z_axis.cross(up).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((
        (x_axis.x, y_axis.x, z_axis.x, start.x + direction.x * 0.5),
        (x_axis.y, y_axis.y, z_axis.y, start.y + direction.y * 0.5),
        (x_axis.z, y_axis.z, z_axis.z, start.z + direction.z * 0.5),
        (0.0, 0.0, 0.0, 1.0),
    ))
    uv_layer = bm.loops.layers.uv.verify()
    tmp_uv = tmp.loops.layers.uv.verify()
    vert_map = {}
    for vert in tmp.verts:
        vert_map[vert] = bm.verts.new(rot @ vert.co)
    for face in tmp.faces:
        new_face = bm.faces.new([vert_map[vert] for vert in face.verts])
        for src, dst in zip(face.loops, new_face.loops):
            dst[uv_layer].uv = src[tmp_uv].uv
    tmp.free()


def make_trunk_and_stand(bark_mat, stand_mat):
    bm = bmesh.new()
    add_cylinder(
        bm,
        Vector((0.0, 0.0, 0.0)),
        Vector((0.0, 0.0, FOLIAGE_TOP - 0.18)),
        0.16,
        0.035,
        segments=12,
    )
    trunk = mesh_from_bmesh("Trunk", bm, bark_mat)
    set_smooth(trunk)

    stand_bm = bmesh.new()
    for angle in (0.0, math.pi * 0.5):
        dx = math.cos(angle) * 0.62
        dy = math.sin(angle) * 0.62
        add_cylinder(
            stand_bm,
            Vector((-dx, -dy, 0.07)),
            Vector((dx, dy, 0.07)),
            0.055,
            0.055,
            segments=8,
        )
    add_cylinder(
        stand_bm,
        Vector((0.0, 0.0, 0.0)),
        Vector((0.0, 0.0, 0.22)),
        0.09,
        0.07,
        segments=10,
    )
    stand = mesh_from_bmesh("Stand", stand_bm, stand_mat)
    set_smooth(stand)
    return trunk, stand


def make_core(core_mat):
    bm = bmesh.new()
    layers = 16
    rings = []
    for i in range(layers):
        t = i / (layers - 1)
        z = FOLIAGE_BOTTOM + 0.08 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.28)
        radius = radius_at_height(z) * 0.22
        ring = []
        segs = 14
        for s in range(segs):
            angle = (s / segs) * math.tau
            ring.append(bm.verts.new((math.cos(angle) * radius, math.sin(angle) * radius, z)))
        rings.append(ring)
    for i in range(layers - 1):
        for s in range(14):
            bm.faces.new((
                rings[i][s],
                rings[i][(s + 1) % 14],
                rings[i + 1][(s + 1) % 14],
                rings[i + 1][s],
            ))
    obj = mesh_from_bmesh("Core", bm, core_mat)
    set_smooth(obj)
    return obj


def make_boughs(bark_mat, needle_mat):
    bark_bm = bmesh.new()
    needle_bm = bmesh.new()
    card_count = 0
    branch_tips = []
    layers = 28

    for layer in range(layers):
        t = layer / (layers - 1)
        z = FOLIAGE_BOTTOM + 0.04 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.18)
        skirt = 1.0 - min(1.0, tier_local(z) / 0.38)
        outer = radius_at_height(z) * rng.uniform(0.96 + skirt * 0.04, 1.02 + skirt * 0.04)
        branch_count = max(7, int(round(15 - t * 7 + skirt * 2)))
        twist = layer * 0.41 + rng.uniform(-0.06, 0.06)
        droop = 0.12 + skirt * 0.18 + (1.0 - t) * 0.08

        for branch in range(branch_count):
            angle = twist + (branch / branch_count) * math.tau + rng.uniform(-0.05, 0.05)
            length = outer * rng.uniform(0.92, 1.04)
            start = Vector((
                math.cos(angle) * 0.07,
                math.sin(angle) * 0.07,
                z + rng.uniform(-0.02, 0.02),
            ))
            end = Vector((
                math.cos(angle) * length,
                math.sin(angle) * length,
                z - droop * rng.uniform(0.8, 1.1),
            ))
            radius_a = 0.024 * (1.0 - t * 0.5)
            add_cylinder(bark_bm, start, end, radius_a, radius_a * 0.32, segments=6)
            branch_tips.append((end.copy(), angle, t, length))

            direction = (end - start).normalized()
            cards_on_branch = 7 + int((1.0 - t) * 7)
            for card_i in range(cards_on_branch):
                u = 0.12 + (card_i / max(1, cards_on_branch - 1)) * 0.86
                origin = start.lerp(end, u)
                origin.z += rng.uniform(-0.025, 0.035)
                spray = SPRAY_UVS[rng.randrange(len(SPRAY_UVS))]
                size = (0.36 + (1.0 - t) * 0.34 + skirt * 0.08) * rng.uniform(0.88, 1.12)
                height = size
                width = size * spray[4] * rng.uniform(0.94, 1.1)
                outward = direction + Vector((0.0, 0.0, rng.uniform(-0.12, 0.28)))
                outward += Vector((
                    math.cos(angle + math.pi * 0.5) * rng.uniform(-0.22, 0.22),
                    math.sin(angle + math.pi * 0.5) * rng.uniform(-0.22, 0.22),
                    0.0,
                ))
                roll = rng.uniform(0.0, math.tau)
                matrix = card_matrix(origin, outward, Vector((0.0, 0.0, 1.0)), roll)
                add_card(needle_bm, matrix, width, height, spray)
                card_count += 1

            if t < 0.94:
                for side in (-1.0, 1.0):
                    origin = start.lerp(end, rng.uniform(0.38, 0.82))
                    side_dir = Vector((
                        math.cos(angle + side * 0.62),
                        math.sin(angle + side * 0.62),
                        rng.uniform(-0.18, 0.12),
                    ))
                    spray = SPRAY_UVS[rng.randrange(len(SPRAY_UVS))]
                    size = (0.34 + (1.0 - t) * 0.3) * rng.uniform(0.88, 1.12)
                    matrix = card_matrix(
                        origin,
                        side_dir,
                        Vector((0.0, 0.0, 1.0)),
                        rng.uniform(0.0, math.tau),
                    )
                    add_card(needle_bm, matrix, size * spray[4], size, spray)
                    card_count += 1

        fillers = 18 + int((1.0 - t) * 14) + int(skirt * 8)
        for _ in range(fillers):
            angle = rng.uniform(0.0, math.tau)
            radial = outer * rng.uniform(0.12, 0.72)
            origin = Vector((
                math.cos(angle) * radial,
                math.sin(angle) * radial,
                z + rng.uniform(-0.07, 0.09),
            ))
            outward = Vector((
                math.cos(angle) * rng.uniform(0.35, 1.0),
                math.sin(angle) * rng.uniform(0.35, 1.0),
                rng.uniform(0.08, 0.62),
            ))
            spray = SPRAY_UVS[rng.randrange(len(SPRAY_UVS))]
            size = (0.32 + (1.0 - t) * 0.32) * rng.uniform(0.84, 1.16)
            matrix = card_matrix(origin, outward, Vector((0.0, 0.0, 1.0)), rng.uniform(0.0, math.tau))
            add_card(needle_bm, matrix, size * spray[4], size, spray)
            card_count += 1

        # Outer shell cards close the Christmas silhouette without turning it into a cone mesh.
        shell = 18 + int((1.0 - t) * 12) + int(skirt * 10)
        for shell_i in range(shell):
            angle = (shell_i / shell) * math.tau + twist * 0.5 + rng.uniform(-0.08, 0.08)
            radial = outer * rng.uniform(0.86, 1.03)
            origin = Vector((
                math.cos(angle) * radial,
                math.sin(angle) * radial,
                z - skirt * 0.04 + rng.uniform(-0.04, 0.05),
            ))
            outward = Vector((
                math.cos(angle),
                math.sin(angle),
                rng.uniform(-0.22, 0.12) - skirt * 0.16,
            ))
            spray = SPRAY_UVS[rng.randrange(len(SPRAY_UVS))]
            size = (0.36 + (1.0 - t) * 0.34) * rng.uniform(0.9, 1.12)
            matrix = card_matrix(origin, outward, Vector((0.0, 0.0, 1.0)), rng.uniform(0.0, math.tau))
            add_card(needle_bm, matrix, size * spray[4], size, spray)
            card_count += 1

    for i in range(28):
        t = i / 27
        z = FOLIAGE_TOP - 0.28 + t * 0.38
        angle = i * 2.399
        origin = Vector((math.cos(angle) * 0.04, math.sin(angle) * 0.04, z))
        outward = Vector((math.cos(angle) * 0.28, math.sin(angle) * 0.28, 0.95))
        spray = SPRAY_UVS[i % len(SPRAY_UVS)]
        size = 0.2 + (1.0 - t) * 0.12
        matrix = card_matrix(origin, outward, Vector((0.0, 0.0, 1.0)), rng.random() * math.tau)
        add_card(needle_bm, matrix, size * spray[4], size, spray)
        card_count += 1

    # Volume fill closes the crown so the tree reads as a dressed Christmas fir,
    # while the outer sprays keep a living, irregular needle silhouette.
    volume_cards = 4600
    for _ in range(volume_cards):
        t = rng.random() ** 0.9
        z = FOLIAGE_BOTTOM + 0.04 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.08)
        max_r = radius_at_height(z) * 0.8
        radial = max_r * (rng.random() ** 0.52)
        angle = rng.uniform(0.0, math.tau)
        origin = Vector((
            math.cos(angle) * radial,
            math.sin(angle) * radial,
            max(0.28, z + rng.uniform(-0.05, 0.05)),
        ))
        outward = Vector((
            math.cos(angle) * rng.uniform(0.45, 1.0),
            math.sin(angle) * rng.uniform(0.45, 1.0),
            rng.uniform(-0.12, 0.42),
        ))
        spray = SPRAY_UVS[rng.randrange(len(SPRAY_UVS))]
        size = (0.34 + (1.0 - t) * 0.36) * rng.uniform(0.86, 1.18)
        matrix = card_matrix(origin, outward, Vector((0.0, 0.0, 1.0)), rng.uniform(0.0, math.tau))
        add_card(needle_bm, matrix, size * spray[4], size, spray)
        card_count += 1

    bark = mesh_from_bmesh("Boughs", bark_bm, bark_mat)
    set_smooth(bark)
    needles = mesh_from_bmesh("NeedleCards", needle_bm, needle_mat)
    print(f"Needle cards: {card_count}, branch tips: {len(branch_tips)}")
    return bark, needles, branch_tips


def make_uv_sphere(name, radius, location, material, segments=14, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    obj = mesh_from_bmesh(name, bm, material)
    obj.location = location
    set_smooth(obj)
    return obj


def make_ornaments(branch_tips, red_mat, gold_mat, pearl_mat, green_mat):
    ornaments = []
    count = 92
    for i in range(count):
        t = 0.06 + (i / max(1, count - 1)) * 0.86
        z = FOLIAGE_BOTTOM + 0.22 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.7)
        angle = i * 2.399 + rng.uniform(-0.12, 0.12)
        radius = radius_at_height(z) * rng.uniform(1.02, 1.1)
        hang = Vector((
            math.cos(angle) * radius,
            math.sin(angle) * radius,
            z - rng.uniform(0.06, 0.16),
        ))
        roll = rng.random()
        if roll < 0.38:
            mat = red_mat
            size = rng.uniform(0.145, 0.205)
        elif roll < 0.68:
            mat = gold_mat
            size = rng.uniform(0.138, 0.195)
        elif roll < 0.86:
            mat = pearl_mat
            size = rng.uniform(0.128, 0.178)
        else:
            mat = green_mat
            size = rng.uniform(0.128, 0.18)
        ornaments.append(make_uv_sphere(f"Ornament_{i:03d}", size, hang, mat, 16, 10))
        cap = make_uv_sphere(
            f"OrnamentCap_{i:03d}",
            size * 0.22,
            hang + Vector((0.0, 0.0, size * 0.92)),
            gold_mat,
            8,
            6,
        )
        ornaments.append(cap)
    return ornaments


def make_pinecones(branch_tips, cone_mat):
    cones = []
    chosen = [tip for tip in branch_tips if tip[2] < 0.72]
    rng.shuffle(chosen)
    for i, (tip, angle, t, _length) in enumerate(chosen[:22]):
        loc = Vector((tip.x * 0.78, tip.y * 0.78, tip.z + 0.04))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=0.07)
        obj = mesh_from_bmesh(f"Pinecone_{i:02d}", bm, cone_mat)
        obj.location = loc
        obj.scale = (0.72, 0.72, 1.35)
        obj.rotation_euler = (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), angle)
        set_smooth(obj)
        cones.append(obj)
    return cones


def make_lights(warm_mat, gold_mat):
    lights = []
    samples = 190
    turns = 8.4
    for i in range(samples):
        t = i / (samples - 1)
        z = FOLIAGE_BOTTOM + 0.18 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.42)
        radius = radius_at_height(z) * 1.08
        angle = t * turns * math.tau
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z - 0.02))
        mat = warm_mat if i % 3 else gold_mat
        lights.append(make_uv_sphere(f"Light_{i:03d}", 0.058, loc, mat, 8, 6))
    inner = 36
    for i in range(inner):
        t = i / (inner - 1)
        z = FOLIAGE_BOTTOM + 0.3 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.6)
        radius = radius_at_height(z) * 0.62
        angle = t * 6.6 * math.tau + 0.8
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        lights.append(make_uv_sphere(f"InnerLight_{i:03d}", 0.03, loc, warm_mat, 8, 6))
    return lights


def make_garland(bead_mat):
    beads = []
    samples = 260
    turns = 5.2
    for i in range(samples):
        t = i / (samples - 1)
        z = FOLIAGE_BOTTOM + 0.4 + t * (FOLIAGE_TOP - FOLIAGE_BOTTOM - 0.85)
        radius = radius_at_height(z) * 1.045
        angle = -t * turns * math.tau + 0.6
        loc = Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))
        beads.append(make_uv_sphere(f"Garland_{i:03d}", 0.038, loc, bead_mat, 8, 6))
    return beads


def make_star(material):
    bm = bmesh.new()
    outer = 0.44
    inner = 0.18
    thickness = 0.07
    front = []
    back = []
    for i in range(10):
        radius = outer if i % 2 == 0 else inner
        angle = (i / 10) * math.tau + math.pi / 2
        x = math.cos(angle) * radius
        y = math.sin(angle) * radius
        front.append(bm.verts.new((x, y, thickness * 0.5)))
        back.append(bm.verts.new((x, y, -thickness * 0.5)))
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(10):
        bm.faces.new((front[i], front[(i + 1) % 10], back[(i + 1) % 10], back[i]))
    obj = mesh_from_bmesh("Star", bm, material)
    obj.location = (0.0, 0.0, FOLIAGE_TOP + 0.42)
    obj.rotation_euler = (math.radians(90.0), 0.0, math.radians(12.0))
    return obj


def setup_preview():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 720
    scene.render.resolution_y = 980
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("NightWorld")
    scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()
    bg = nodes.new("ShaderNodeBackground")
    output = nodes.new("ShaderNodeOutputWorld")
    bg.inputs["Color"].default_value = (0.012, 0.02, 0.04, 1.0)
    bg.inputs["Strength"].default_value = 0.35
    links.new(bg.outputs["Background"], output.inputs["Surface"])

    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam_data.lens = 50
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    link_object(cam)
    cam.location = (0.0, -16.8, 4.55)
    cam.rotation_euler = (math.radians(84.0), 0.0, 0.0)
    scene.camera = cam

    key = bpy.data.lights.new("Key", "AREA")
    key.energy = 620
    key.color = (1.0, 0.86, 0.68)
    key.size = 4.5
    key_obj = bpy.data.objects.new("Key", key)
    link_object(key_obj)
    key_obj.location = (3.4, -5.2, 7.4)
    key_obj.rotation_euler = (math.radians(52.0), 0.0, math.radians(28.0))

    rim = bpy.data.lights.new("Rim", "AREA")
    rim.energy = 180
    rim.color = (0.45, 0.62, 1.0)
    rim.size = 3.2
    rim_obj = bpy.data.objects.new("Rim", rim)
    link_object(rim_obj)
    rim_obj.location = (-4.2, 3.6, 5.8)
    rim_obj.rotation_euler = (math.radians(65.0), 0.0, math.radians(-140.0))

    fill = bpy.data.lights.new("Fill", "POINT")
    fill.energy = 36
    fill.color = (1.0, 0.78, 0.48)
    fill_obj = bpy.data.objects.new("Fill", fill)
    link_object(fill_obj)
    fill_obj.location = (0.0, -2.4, 3.8)

    if hasattr(scene, "eevee"):
        if hasattr(scene.eevee, "use_bloom"):
            scene.eevee.use_bloom = True
            scene.eevee.bloom_intensity = 0.12
            scene.eevee.bloom_threshold = 0.85


def join_meshes_by_material():
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH" or not obj.data.materials:
            continue
        if obj.name.startswith("Preview"):
            continue
        key = obj.data.materials[0].name
        groups.setdefault(key, []).append(obj)
    for material_name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(objects) < 2:
            objects[0].name = material_name
            continue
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
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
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
    atlas = bake_needle_atlas()

    needle_mat = make_needle_material(atlas)
    needle_bsdf = next(node for node in needle_mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    needle_bsdf.inputs["Base Color"].default_value = (0.78, 1.08, 0.74, 1.0)
    bark_mat = make_bark_material()
    core_mat, _ = new_principled("Core", (0.012, 0.035, 0.018), roughness=0.92)
    stand_mat, _ = new_principled("Stand", (0.14, 0.08, 0.04), roughness=0.7)
    red_mat, red_bsdf = new_principled("OrnamentRed", (0.46, 0.045, 0.055), metallic=0.92, roughness=0.12)
    gold_mat, gold_bsdf = new_principled("OrnamentGold", (0.82, 0.62, 0.22), metallic=1.0, roughness=0.14)
    pearl_mat, _ = new_principled("OrnamentPearl", (0.86, 0.82, 0.74), metallic=0.72, roughness=0.16)
    green_mat, _ = new_principled("OrnamentGreen", (0.08, 0.28, 0.16), metallic=0.78, roughness=0.14)
    cone_mat, _ = new_principled("Pinecone", (0.22, 0.12, 0.06), roughness=0.78)
    garland_mat, _ = new_principled("Garland", (0.84, 0.68, 0.32), metallic=0.95, roughness=0.18)
    warm_mat, _ = new_principled(
        "WarmLight",
        (1.0, 0.86, 0.55),
        roughness=0.22,
        emission=(1.0, 0.82, 0.42),
        emission_strength=8.2,
    )
    bulb_gold_mat, _ = new_principled(
        "GoldLight",
        (1.0, 0.78, 0.32),
        roughness=0.2,
        emission=(1.0, 0.74, 0.28),
        emission_strength=5.4,
    )
    star_mat, _ = new_principled(
        "Star",
        (0.95, 0.78, 0.32),
        metallic=0.78,
        roughness=0.16,
        emission=(1.0, 0.82, 0.38),
        emission_strength=2.2,
    )
    if "Coat Weight" in red_bsdf.inputs:
        red_bsdf.inputs["Coat Weight"].default_value = 0.7
        gold_bsdf.inputs["Coat Weight"].default_value = 0.45

    make_trunk_and_stand(bark_mat, stand_mat)
    make_core(core_mat)
    _bark, _needles, tips = make_boughs(bark_mat, needle_mat)
    make_ornaments(tips, red_mat, gold_mat, pearl_mat, green_mat)
    make_pinecones(tips, cone_mat)
    make_lights(warm_mat, bulb_gold_mat)
    make_garland(garland_mat)
    make_star(star_mat)
    setup_preview()

    blend_path = BLEND_DIR / "unique_christmas_tree.blend"
    preview_path = BLEND_DIR / "unique-preview-front.png"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.context.scene.render.filepath = str(preview_path)
    bpy.ops.render.render(write_still=True)

    cam = bpy.context.scene.camera
    cam.location = (10.2, -12.4, 4.5)
    cam.rotation_euler = (math.radians(76.0), 0.0, math.radians(40.0))
    bpy.context.scene.render.filepath = str(BLEND_DIR / "unique-preview-quarter.png")
    bpy.ops.render.render(write_still=True)

    glb_path = OUT_DIR / "christmas-tree.unique.glb"
    export_glb(glb_path)
    print(f"Saved blend: {blend_path}")
    print(f"Saved glb: {glb_path} size={os.path.getsize(glb_path)}")
    print(f"Saved preview: {preview_path}")


if __name__ == "__main__":
    main()
