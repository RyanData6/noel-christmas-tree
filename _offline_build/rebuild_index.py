from pathlib import Path
import base64
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "_offline_build"
BACKUP = ROOT / "index.codex-backup.html"
ENTRY = BUILD / "app-entry.mjs"
BUNDLE = BUILD / "app-bundle.js"
GLB = ROOT / "assets" / "christmas-tree.glb"
OUT = ROOT / "index.html"

GIFT_ASSETS = {
    "teddy": ROOT / "assets" / "keepsakes" / "teddy.glb",
    "penguin": ROOT / "assets" / "keepsakes" / "penguin.glb",
    "bunny": ROOT / "assets" / "keepsakes" / "bunny.glb",
    "fox": ROOT / "assets" / "keepsakes" / "fox.glb",
    "reindeer": ROOT / "assets" / "keepsakes" / "reindeer.glb",
    "snowbear": ROOT / "assets" / "keepsakes" / "snowbear.glb",
    "envelope": ROOT / "assets" / "keepsakes" / "envelope.glb",
    "card": ROOT / "assets" / "keepsakes" / "card.glb",
    "presentACube": ROOT / "assets" / "gifts" / "present-a-cube.packed.glb",
    "presentARectangle": ROOT / "assets" / "gifts" / "present-a-rectangle.packed.glb",
    "presentARound": ROOT / "assets" / "gifts" / "present-a-round.packed.glb",
    "presentBCube": ROOT / "assets" / "gifts" / "present-b-cube.packed.glb",
    "presentBRectangle": ROOT / "assets" / "gifts" / "present-b-rectangle.packed.glb",
    "presentBRound": ROOT / "assets" / "gifts" / "present-b-round.packed.glb",
}


def data_url(path: Path) -> str:
    payload = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:model/gltf-binary;base64,{payload}"


def main():
    if not BACKUP.exists():
        raise SystemExit("Missing backup index.codex-backup.html")
    if not GLB.exists():
        raise SystemExit("Missing assets/christmas-tree.glb")
    missing = [str(path) for path in GIFT_ASSETS.values() if not path.exists()]
    if missing:
        raise SystemExit("Missing gift assets:\n" + "\n".join(missing))

    subprocess.check_call(
        [
            "npx",
            "esbuild",
            str(ENTRY),
            "--bundle",
            "--format=esm",
            "--outfile=" + str(BUNDLE),
            "--log-level=info",
        ],
        cwd=str(BUILD),
        shell=True,
    )

    html = BACKUP.read_text(encoding="utf-8")
    marker = '<script type="module">'
    index = html.find(marker)
    if index < 0:
        raise SystemExit("Could not find module script in backup HTML")
    prefix = html[:index]
    prefix = prefix.replace("<span>散开</span>", "<span>碎片</span>")
    bundle = BUNDLE.read_text(encoding="utf-8")
    glb_b64 = base64.b64encode(GLB.read_bytes()).decode("ascii")
    asset_entries = ",\n".join(
        f'    {key!r}: "{data_url(path)}"' for key, path in GIFT_ASSETS.items()
    )
    embed = (
        '  <script id="gift-payload">window.__GIFT_PAYLOAD__ = null;</script>\n'
        "  <script>window.__TREE_GLB_DATA__ = "
        f'"data:model/gltf-binary;base64,{glb_b64}";</script>\n'
        "  <script>window.__GIFT_ASSETS__ = {\n"
        f"{asset_entries}\n"
        "  };</script>\n"
    )
    output = (
        prefix
        + embed
        + '  <script type="module">'
        + bundle
        + "\n</script>\n</body>\n</html>\n"
    )
    OUT.write_text(output, encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")
    print(f"Bundle {BUNDLE.stat().st_size} bytes")
    print(f"GLB {GLB.stat().st_size} bytes")
    print(f"Backup untouched {BACKUP.stat().st_size} bytes")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
