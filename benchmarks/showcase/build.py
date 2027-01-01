"""Compare two equivalent native ECS dev builds. All timed builds are offline."""
import json
import os
from pathlib import Path
import platform
import shutil
import statistics
import struct
import subprocess
import sys
import tempfile
import time

here = Path(__file__).resolve().parent
root = here.parents[1]


def output(*cmd, **kwargs):
    return subprocess.check_output(cmd, text=True, **kwargs).strip()


def verify(binary, multiplier):
    # Four ticks of exactly (multiplier, 2, -1) summed over all 100,000 IDs.
    expected = struct.unpack("<III", struct.pack("<fff", 400000*multiplier, 800000, -400000))
    actual = tuple(map(int, output(str(binary)).split()))
    if actual != expected:
        raise RuntimeError(f"{binary.name} generated {actual}, expected {expected}")
    return actual


def measure(base, mode):
    folder = base / "source"
    blood = mode == "hemoglobin"
    shutil.copytree(root if blood else here / "bevy", folder,
                    ignore=shutil.ignore_patterns(".git", ".blood", "dist", "node_modules", "target", "hb"))
    env = os.environ.copy()
    for key in ["CARGO_INCREMENTAL", "RUSTFLAGS", "CARGO_ENCODED_RUSTFLAGS",
                "RUSTC_WRAPPER", "RUSTC_WORKSPACE_WRAPPER", "CARGO_PROFILE_DEV_DEBUG"]:
        env.pop(key, None)
    if blood:
        home = base / "home"
        home.mkdir()
        cache = home / ".cache" / "blood"
        env.update(HOME=str(home), XDG_CACHE_HOME=str(cache.parent), BLOOD_CPU="generic", BLOOD_JOBS="4")
        src = folder / "benchmarks/showcase/flight.blood"
        cmd = ["blood", "build", "hb.flight_build.main", "--dev", "--offline", "-o", "dev"]
        binary = folder / "dev"
    else:
        cache = folder / "target"
        src = folder / "src/main.rs"
        cmd = ["cargo", "build", "--locked", "--offline", "--jobs", "4"]
        binary = cache / "debug/bevy-move"
        env["CARGO_TARGET_DIR"] = str(cache)
        if mode == "bevy_no_debug":
            env["CARGO_PROFILE_DEV_DEBUG"] = "0"
    assert not cache.exists()
    original = src.read_text()
    needle = "x: 64.0,"
    assert original.count(needle) == 1
    samples = []
    for i in range(6):
        if i:
            src.write_text(original.replace(needle, f"x: {64*(i+1)}.0,"))
        start = time.perf_counter()
        subprocess.run(cmd, env=env, cwd=folder, check=True, stdout=2)
        elapsed = time.perf_counter() - start
        # du counts hard links once. Cargo's executable is inside target, Blood's is outside its cache.
        disk = int(output("du", "-s", "-B1", str(cache)).split()[0])
        executable = binary.stat().st_blocks * 512
        if not blood:
            disk -= executable
        sample = {"seconds": round(elapsed, 4), "cache_bytes": disk, "executable_bytes": executable,
                  "xyz_sum_bits": verify(binary, i+1)}
        samples.append(sample)
        print(mode, sample, file=sys.stderr, flush=True)
    return samples


if __name__ == "__main__":
    result = {"platform": platform.platform(), "blood": output("blood", "--version"),
              "rust": output("rustc", "--version"), "bevy_ecs": "0.20.1",
              "entities": 100000, "rendering": False, "jobs": 4}
    subprocess.run(["cargo", "fetch", "--locked", "--target", "x86_64-unknown-linux-gnu"],
                   cwd=here / "bevy", check=True)
    runs = {name: [] for name in ["hemoglobin", "bevy", "bevy_no_debug"]}
    # Reverse the order in the second pair. The debug-off control is reported separately.
    for name in ["hemoglobin", "bevy", "bevy", "hemoglobin", "hemoglobin", "bevy", "bevy_no_debug"]:
        with tempfile.TemporaryDirectory() as directory:
            runs[name].append(measure(Path(directory).resolve(), name))
    for name, series in runs.items():
        result[name] = {
            "clean_median": statistics.median(s[0]["seconds"] for s in series),
            "cache_median": statistics.median(s[0]["cache_bytes"] for s in series),
            "edit_median": statistics.median(t["seconds"] for s in series for t in s[1:]),
            "runs": series,
        }
    print(json.dumps(result, indent=2))
