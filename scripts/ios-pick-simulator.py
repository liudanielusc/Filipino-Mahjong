#!/usr/bin/env python3
"""macOS only. Picks iOS simulators for the CI scripts.

Xcode 27 images ship a two-display "iPhone Duo" with its own device-specific iOS runtime (CI run 46597315131,
2026-12-01): taking "the newest runtime" or "the last iPhone listed" picked it, and `simctl io screenshot` then
refused ("Cannot choose between 2 displays") and creating an iPhone 17 Pro on that runtime failed ("Unable to create
a device"). So:

  ios-pick-simulator.py device           -> UDID of an available single-screen iPhone on a general iOS runtime
                                            (preferring the models below); details on stderr
  ios-pick-simulator.py runtime "<type>" -> identifier of the newest available iOS runtime that supports that
                                            device type (by name), or exit 1
"""
import json
import subprocess
import sys

PREFERRED = ["iPhone 17", "iPhone 18 Pro", "iPhone 17 Pro", "iPhone 16 Pro", "iPhone 16", "iPhone 18", "iPhone Air"]
MULTI_SCREEN = ("Duo", "Fold")


def simctl(*args):
    return json.loads(subprocess.run(["xcrun", "simctl", "list", *args, "-j"], check=True, capture_output=True, text=True).stdout)


def version_key(r):
    return [int(x) for x in r["version"].split(".") if x.isdigit()]


def ios_runtimes():
    rs = [r for r in simctl("runtimes")["runtimes"] if r.get("platform") == "iOS" and r.get("isAvailable")]
    return sorted(rs, key=version_key, reverse=True)


def supports(runtime, type_name):
    types = runtime.get("supportedDeviceTypes")
    if types is None:  # simctl without the list (older than Xcode 11): let simctl decide
        return True
    return any(t.get("name") == type_name for t in types)


def general(runtime):
    # a general iOS runtime supports more than one iPhone model; a device-specific one (the Duo's) supports one
    types = runtime.get("supportedDeviceTypes") or []
    iphones = {t.get("name") for t in types if str(t.get("name", "")).startswith("iPhone")}
    return len(iphones) > 1 if types else True


def pick_device():
    devices = simctl("devices", "available")["devices"]
    for rt in ios_runtimes():
        if not general(rt):
            continue
        devs = [d for d in devices.get(rt["identifier"], []) if d["name"].startswith("iPhone") and not any(m in d["name"] for m in MULTI_SCREEN)]
        if not devs:
            continue
        devs.sort(key=lambda d: PREFERRED.index(d["name"]) if d["name"] in PREFERRED else len(PREFERRED))
        d = devs[0]
        print(f"{rt['identifier']} {d['name']}", file=sys.stderr)
        print(d["udid"])
        return 0
    print("no single-screen iPhone simulator on a general iOS runtime", file=sys.stderr)
    return 1


def pick_runtime(type_name):
    for rt in ios_runtimes():
        if supports(rt, type_name):
            print(rt["identifier"])
            return 0
    print(f"no available iOS runtime supports {type_name}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "device":
        sys.exit(pick_device())
    if len(sys.argv) >= 3 and sys.argv[1] == "runtime":
        sys.exit(pick_runtime(sys.argv[2]))
    print(__doc__, file=sys.stderr)
    sys.exit(2)
