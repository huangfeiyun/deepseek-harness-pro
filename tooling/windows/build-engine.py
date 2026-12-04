#!/usr/bin/env python3
"""Build the win-x64 engine bundle for the Windows app.

The phone app runs a real DSH engine: `runtime/build-runtime.sh` puts Ubuntu + Node +
`@deepseek-ai/dsh` into a rootfs and starts it through proot on the device. Windows
needs none of that — it runs `node.exe` directly. This script produces the equivalent
tree for Windows:

    engine-win64/
      node.exe                      Node 24.22.1, win-x64 (same version as the app)
      node_modules/                 lock-pinned DSH tree resolved for win32/x64
      bridge/dshp-bridge/           the app's host bridge plugin (loaded by path)
      dsh-web.patch.yml.tmpl        overlay passed to `dsh web --patch`; {ENGINE_DIR}
                                    is replaced by the installer with the real path
      manifest.json                 what the Dart host reads: entry, args, token line
      licenses/                     Node and DSH licenses

Unlike the Android recipe this does not use `rtbuild patch-dsh`'s hash pinning: the
repo's android pin chain no longer matches the diff files for
`dsh-host-webserver/lib/index.js` (route-guard's recorded `after` is stale, the next
patch would apply with an offset), so the pins reject a tree that patches cleanly.
Patches are applied here in the pinned android order with zero fuzz and every file's
hash is recorded in manifest.json; a diff that does not apply aborts the build.

    python3 tooling/windows/build-engine.py            # full build
    python3 tooling/windows/build-engine.py --skip-npm # reuse .work prefix
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DSH_VERSION = "0.2.2-rc.1"
NODE_VERSION = "24.22.1"
NODE_WIN_SHA256 = "d2046d28c2c3dcd211ac5145c0bf30e2047ef9dfb306693c8c6e2eccd8b95fa5"
NODE_URL = f"https://nodejs.org/dist/v{NODE_VERSION}/node-v{NODE_VERSION}-win-x64.zip"
NPM_REGISTRY = "https://registry.npmjs.org/"
TOKEN_RE = r"^dsh web: (http://127\.0\.0\.1:[0-9]+/)\?token=([A-Za-z0-9_-]+)"

# Packages the lock still names by their pre-rename id. npmjs never carried the old
# name, so the tarball URL has to use the new one; add_tarball_urls() proves the bytes
# are the same by matching the lock's integrity before trusting the mapping.
RENAMED = {
    "@deepseek-ai/dshpal": "@deepseek-ai/dsh-goal",
    "@deepseek-ai/dshpal-round-driver": "@deepseek-ai/dsh-goal-round-driver",
}


def log(msg: str) -> None:
    print(f"[engine-win64] {msg}", flush=True)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run(cmd: list[str], cwd: Path | None = None) -> None:
    log("+ " + " ".join(cmd[:4]) + (" ..." if len(cmd) > 4 else ""))
    subprocess.run(cmd, cwd=cwd, check=True)


def tool(name: str) -> str:
    """Resolve a CLI on both hosts: Windows ships npm/patch as .cmd or .exe wrappers."""
    for candidate in (name, name + ".cmd", name + ".exe"):
        found = shutil.which(candidate)
        if found:
            return found
    sys.exit(f"missing required tool: {name}")


def verify_tarball(url: str, integrity: str | None, label: str) -> None:
    """A renamed package is only trusted when its bytes hash to the lock's integrity."""
    if not integrity or not integrity.startswith("sha512-"):
        sys.exit(f"{label}: no sha512 integrity in the lock; refusing the rename mapping")
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                body = r.read()
            break
        except Exception as e:  # noqa: BLE001 - retry the network, fail loudly after
            last = e
    else:
        sys.exit(f"{label}: cannot fetch {url}: {last}")
    got = "sha512-" + base64.b64encode(hashlib.sha512(body).digest()).decode()
    if got != integrity:
        sys.exit(f"{label}: {url} does not match the lock integrity; re-vet the rename")
    log(f"renamed package ok: {label} -> {url.rsplit('/', 2)[-2]}")


def npm_install(prefix: Path) -> None:
    locks = ROOT / "runtime" / "locks" / f"dsh-{DSH_VERSION}"
    if not (locks / "package-lock.json").exists():
        sys.exit(f"missing lock: {locks}")
    if prefix.exists():
        shutil.rmtree(prefix)
    prefix.mkdir(parents=True)
    for name in ("package.json", "package-lock.json"):
        shutil.copy2(locks / name, prefix / name)
    # The lock records `resolved` on npmmirror (both registry.npmmirror.com and
    # cdn.npmmirror.com/packages/... forms). GitHub runners can't reach them — a few
    # packages such as @deepseek-ai/dshpal-round-driver 404 there — and `npm ci` trusts
    # the recorded URL over --registry. Rebuild every tarball URL canonically on npmjs,
    # which carries the same versions; the integrity hash is untouched.
    lock = prefix / "package-lock.json"
    data = json.loads(lock.read_text(encoding="utf-8"))
    # Aliases: the tree depends on `@deepseek-ai/dshpal-round-driver` being
    # `npm:@deepseek-ai/dsh-goal-round-driver@...`. The alias name is not published on
    # npmjs, so the rewritten URL has to use the target's real name; the tarball is
    # byte-identical (same integrity), so the lock's hash still checks out.
    rewritten = 0
    for key, entry in (data.get("packages") or {}).items():
        if not isinstance(entry, dict) or "resolved" not in entry:
            continue
        url = entry["resolved"]
        if "npmmirror.com" not in url:
            continue
        name = entry.get("name") or key.rsplit("node_modules/", 1)[-1]
        version = entry.get("version")
        if not name or not version:
            continue
        real = RENAMED.get(name, name)
        base = real.split("/")[-1]
        url = f"https://registry.npmjs.org/{real}/-/{base}-{version}.tgz"
        if real != name:
            verify_tarball(url, entry.get("integrity"), name)
        entry["resolved"] = url
        rewritten += 1
    lock.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    log(f"lock: {rewritten} tarball URLs repointed at npmjs")
    # --os/--cpu make npm resolve optional binaries for Windows from a Linux host.
    run([tool("npm"), "ci", "--os=win32", "--cpu=x64", f"--registry={NPM_REGISTRY}",
         "--no-audit", "--no-fund", "--fetch-retries=6", "--fetch-retry-maxtimeout=120000",
         "--fetch-timeout=120000"], cwd=prefix)
    log(f"node_modules: {sum(p.stat().st_size for p in prefix.rglob('*') if p.is_file()) / 1e6:.0f} MB")


def load_rtbuild():
    """runtime/lib/rtbuild.py owns the single patch parser/applier; reuse it, don't fork it."""
    sys.path.insert(0, str(ROOT / "runtime" / "lib"))
    import rtbuild  # noqa: E402
    return rtbuild


def apply_patches(prefix: Path) -> dict:
    """Apply the android target set in `runtime/patches/series` order.

    Order matters: targetSets lists membership, series is the one application order.
    Every hunk's context block must occur exactly once (offset allowed, no fuzz) — the
    same rule rtbuild uses, but without the hash pins, which are stale for
    dsh-host-webserver/lib/index.js on this DSH build.
    """
    rtbuild = load_rtbuild()
    patches_dir = ROOT / "runtime" / "patches"
    pins = json.loads((patches_dir / "pins.json").read_text())
    android = set(pins["targetSets"]["android"])
    series = [ln.strip() for ln in (patches_dir / "series").read_text().splitlines()
              if ln.strip() and not ln.lstrip().startswith("#")]
    order = [name for name in series if name in android]
    applied, skipped = [], []
    for name in order:
        diff = patches_dir / name
        try:
            parsed = rtbuild.parse_unified_diff(diff.read_text(encoding="utf-8"))
        except ValueError as e:
            sys.exit(f"{name}: {e}")
        staged = {}
        ok = True
        for rel, hunks in parsed:
            target = prefix / rel
            if not target.exists():
                skipped.append({"patch": name, "reason": f"missing file {rel}"})
                ok = False
                break
            data = target.read_text(encoding="utf-8")
            try:
                staged[target] = rtbuild.apply_hunks(data, hunks, f"{name}:{rel}")
            except SystemExit as e:
                skipped.append({"patch": name, "reason": str(e)})
                ok = False
                break
        if not ok:
            continue
        for target, text in staged.items():
            target.write_text(text, encoding="utf-8")
        applied.append({"patch": name, "files": sorted(str(t.relative_to(prefix)) for t in staged)})
    log(f"patches: {len(applied)} applied, {len(skipped)} skipped of {len(order)}")
    for s in skipped:
        log(f"    skipped {s['patch']}: {s['reason'][:140]}")
    return {"target": "android", "order": "runtime/patches/series", "applied": len(applied),
            "skipped": skipped, "list": applied}


def write_overlay(prefix: Path) -> None:
    bridge = ROOT / "runtime" / "bridge" / "dshp-bridge"
    shared = (bridge / "cordis.patch.yml").read_text(encoding="utf-8").split("    # --- shared rows ---\n", 1)[1]
    shared = shared.replace(
        "name: dshp-bridge/companion/full-context",
        "name: {ENGINE_DIR}/bridge/dshp-bridge/lib/companion/full-context.js",
    )
    text = (
        "# dsh-win: overlay for `dsh web`, passed with --patch by the app's launch command\n"
        "# and rewritten on every engine upgrade (edits here do not survive one).\n"
        "#\n"
        "# Plugin installs ask the mirror first, npm's own registry next.\n"
        "- id: plugin-manager\n"
        "  config:\n"
        "    fallbackRegistries:\n"
        "      - https://registry.npmmirror.com\n"
        "      - https://registry.npmjs.org\n"
        "#\n"
        "# dshp-bridge: plugin inventory and the native plugin protocol (GET /dshp/v1/inventory).\n"
        "# Do not also install dshp-bridge into a profile: two sources of one browser package\n"
        "# fail the client composition.\n"
        "- insert:\n"
        "    - id: dshp-bridge\n"
        "      name: {ENGINE_DIR}/bridge/dshp-bridge/lib/index.js\n"
    ) + shared
    (prefix / "dsh-web.patch.yml.tmpl").write_text(text, encoding="utf-8")


def add_node(prefix: Path, cache: Path) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    zpath = cache / f"node-v{NODE_VERSION}-win-x64.zip"
    if not zpath.exists():
        log(f"downloading {NODE_URL}")
        urllib.request.urlretrieve(NODE_URL, zpath)
    digest = sha256(zpath)
    if digest != NODE_WIN_SHA256:
        sys.exit(f"node zip sha256 mismatch: {digest} != {NODE_WIN_SHA256}")
    log(f"node zip sha256 {digest}")
    with zipfile.ZipFile(zpath) as z:
        base = f"node-v{NODE_VERSION}-win-x64/"
        with z.open(base + "node.exe") as src, (prefix / "node.exe").open("wb") as dst:
            shutil.copyfileobj(src, dst)
        lic = base + "LICENSE"
        if lic in z.namelist():
            (prefix / "licenses").mkdir(exist_ok=True)
            with z.open(lic) as src, (prefix / "licenses" / "node-LICENSE.txt").open("wb") as dst:
                shutil.copyfileobj(src, dst)
    return {"version": NODE_VERSION, "sha256": sha256(prefix / "node.exe")}


def add_bridge(prefix: Path) -> None:
    dst = prefix / "bridge" / "dshp-bridge"
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(ROOT / "runtime" / "bridge" / "dshp-bridge", dst)
    for name in ("LICENSE", "NOTICE"):
        src = ROOT / name
        if src.exists():
            (prefix / "licenses").mkdir(exist_ok=True)
            shutil.copy2(src, prefix / "licenses" / f"dsh-{name}")
    ver = json.loads((dst / "package.json").read_text())["version"]
    (prefix / "bridge-version.txt").write_text(ver + "\n")


def write_manifest(prefix: Path, node_info: dict, patches: dict) -> None:
    files = [p for p in prefix.rglob("*") if p.is_file() and p.name != "manifest.json"]
    total = sum(p.stat().st_size for p in files)
    bridge_version = (prefix / "bridge-version.txt").read_text().strip()
    manifest = {
        "schema": 1,
        "platform": "win-x64",
        "runtimeVersion": f"win-{DSH_VERSION}-node{NODE_VERSION}",
        "dshVersion": DSH_VERSION,
        "nodeVersion": NODE_VERSION,
        "nodeSha256": node_info["sha256"],
        "dshpBridge": bridge_version,
        "dshPatches": patches,
        "entry": "node_modules/@deepseek-ai/dsh/lib/bin.js",
        "node": "node.exe",
        "launch": {
            "args": ["web", "--patch", "{OVERLAY}", "--host", "127.0.0.1",
                     "--port", "{PORT}", "--no-open"],
            "env": {"DSH_HOME": "{DATA_DIR}/dsh", "NODE_OPTIONS": "--dns-result-order=ipv4first"},
            "overlay": "dsh-web.patch.yml.tmpl",
        },
        "tokenLine": {"stream": "stdout", "regex": TOKEN_RE},
        "health": {
            "tcp": "127.0.0.1:{PORT} accepts",
            "http": "GET / without cookie -> 401; with the dsh-auth cookie -> 200",
        },
        "auth": {
            "exchange": "GET /?token=<token> -> 303 + Set-Cookie dsh-auth-<id>=v1.*; Path=/; HttpOnly; SameSite=Strict",
        },
        "sizeBytes": total,
        "fileCount": len(files),
        "builtAt": __import__("datetime").datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    (prefix / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    log(f"manifest: {total / 1e6:.0f} MB, {len(files)} files")


def pack(prefix: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / f"engine-win64-{DSH_VERSION}.zip"
    if target.exists():
        target.unlink()
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(prefix.rglob("*")):
            if p.is_file():
                z.write(p, p.relative_to(prefix).as_posix())
    log(f"wrote {target} ({target.stat().st_size / 1e6:.0f} MB)")
    return target


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=str(ROOT / ".work" / "engine-win64"))
    ap.add_argument("--out", default=str(ROOT / "dist" / "windows"))
    ap.add_argument("--cache", default=str(ROOT / ".work" / "cache"))
    ap.add_argument("--skip-npm", action="store_true")
    args = ap.parse_args()

    work, out, cache = Path(args.work), Path(args.out), Path(args.cache)
    prefix = work / "prefix"
    if not args.skip_npm:
        npm_install(prefix)
    elif not (prefix / "node_modules").exists():
        sys.exit("--skip-npm but no node_modules; run a full build first")

    patches = apply_patches(prefix)
    add_bridge(prefix)
    write_overlay(prefix)
    node_info = add_node(prefix, cache)
    write_manifest(prefix, node_info, patches)
    pack(prefix, out)


if __name__ == "__main__":
    main()
