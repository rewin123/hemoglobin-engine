"""Measure native development builds with empty caches, offline except cargo fetch."""
import json
import os
from pathlib import Path
import platform
import shutil
import statistics
import subprocess
import tempfile
import time

root = Path(__file__).resolve().parents[2]


def output(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


def measure(folder, blood):
    env = os.environ.copy()
    if blood:
        cache = folder.parent / "cache"
        home = folder.parent / "home"
        home.mkdir()
        env.update(HOME=str(home), XDG_CACHE_HOME=str(cache), BLOOD_CPU="generic")
        cache /= "blood"
        src = folder / "benchmarks/movement.blood"
        cmd = ["blood", "build", "hb.measure.main", "--dev", "-o", "dev"]
        needle = "dx: 1,"
    else:
        cache = folder / "target"
        src = folder / "src/main.rs"
        cmd = ["cargo", "build", "--locked", "--offline", "--jobs", "4"]
        needle = "dx:1,"
        env["CARGO_TARGET_DIR"] = str(cache)
        subprocess.run(["cargo", "fetch", "--locked", "--target", "x86_64-unknown-linux-gnu"],
                       cwd=folder, env=env, check=True)
    assert not cache.exists()
    original = src.read_text()
    assert original.count(needle) == 1
    samples = []
    for i in range(6):
        if i:
            src.write_text(original.replace(needle, needle.replace("1", str(i + 1))))
        start = time.perf_counter()
        subprocess.run(cmd, env=env, cwd=folder, check=True, stdout=2)
        elapsed = time.perf_counter() - start
        disk = int(output("du", "-s", "-B1", str(cache)).split()[0])
        if not blood:
            # The Cargo output and deps executable are hard links, counted only once by du.
            disk -= (cache / "debug/bevy-move").stat().st_blocks * 512
        samples.append({"seconds": round(elapsed, 4), "cache_bytes": disk})
    return {"samples": samples, "edit_median": statistics.median(s["seconds"] for s in samples[1:])}


if __name__ == "__main__":
    result = {"platform": platform.platform(), "blood": output("blood", "--version"),
              "rust": output("rustc", "--version"), "bevy_ecs": "0.20.1"}
    with tempfile.TemporaryDirectory() as directory:
        for name in ["hemoglobin", "bevy"]:
            folder = Path(directory) / name
            shutil.copytree(root if name == "hemoglobin" else Path(__file__).parent / "bevy", folder,
                            ignore=shutil.ignore_patterns(".git", ".blood", "dist", "node_modules", "target"))
            result[name] = measure(folder, name == "hemoglobin")
    print(json.dumps(result, indent=2))
