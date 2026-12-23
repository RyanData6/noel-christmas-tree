from pathlib import Path
import json
import struct

ROOT = Path(__file__).resolve().parent.parent
GIFT_DIR = ROOT / "assets" / "gifts"
COLORMAP = GIFT_DIR / "Textures" / "colormap.png"


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67:
        raise SystemExit(f"Not a GLB: {path}")
    json_len, json_type = struct.unpack_from("<II", data, 12)
    json_bytes = data[20 : 20 + json_len]
    bin_offset = 20 + json_len
    blob = bytearray()
    if bin_offset + 8 <= len(data):
        bin_len, bin_type = struct.unpack_from("<II", data, bin_offset)
        blob = bytearray(data[bin_offset + 8 : bin_offset + 8 + bin_len])
    return json.loads(json_bytes.decode("utf-8")), blob


def write_glb(path: Path, gltf, blob: bytes):
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_bytes += b" " * ((4 - len(json_bytes) % 4) % 4)
    blob = blob + (b"\x00" * ((4 - len(blob) % 4) % 4))
    total = 12 + 8 + len(json_bytes) + 8 + len(blob)
    with path.open("wb") as handle:
        handle.write(struct.pack("<III", 0x46546C67, 2, total))
        handle.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        handle.write(json_bytes)
        handle.write(struct.pack("<II", len(blob), 0x004E4942))
        handle.write(blob)


def pack_one(src: Path, dest: Path, image_bytes: bytes):
    gltf, blob = read_glb(src)
    images = gltf.get("images") or []
    if not images:
        dest.write_bytes(src.read_bytes())
        return
    buffers = gltf.setdefault("buffers", [{"byteLength": len(blob)}])
    views = gltf.setdefault("bufferViews", [])
    for image in images:
        uri = image.get("uri")
        if not uri:
            continue
        while len(blob) % 4:
            blob.append(0)
        offset = len(blob)
        blob.extend(image_bytes)
        views.append(
            {
                "buffer": 0,
                "byteOffset": offset,
                "byteLength": len(image_bytes),
            }
        )
        image.pop("uri", None)
        image["mimeType"] = "image/png"
        image["bufferView"] = len(views) - 1
    buffers[0]["byteLength"] = len(blob)
    write_glb(dest, gltf, bytes(blob))


def main():
    if not COLORMAP.exists():
        raise SystemExit("Missing holiday colormap.png")
    image_bytes = COLORMAP.read_bytes()
    packed = []
    for src in sorted(GIFT_DIR.glob("present-*.glb")):
        if src.name.endswith(".packed.glb"):
            continue
        dest = src.with_name(src.stem + ".packed.glb")
        pack_one(src, dest, image_bytes)
        packed.append(f"{dest.name} {dest.stat().st_size}")
    print("\n".join(packed))


if __name__ == "__main__":
    main()
