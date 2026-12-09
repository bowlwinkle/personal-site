#!/usr/bin/env python3
"""Check ArcGIS layers before (and after) adding them to Ridgeline.

Usage:
  python3 probe.py <layer-url> [<layer-url> ...]
  python3 probe.py --states        # every layer URL in src/hunt/states/*.ts

A layer URL ends in the layer number, e.g.
  https://example.gov/arcgis/rest/services/Foo/MapServer/2

For each layer it prints: name, geometry, feature count, whether a browser on
localhost may fetch it (CORS), copyright text, the fields, and any fields that
look like personal data (owner names, mailing addresses). Read-only: it only
asks for metadata and a count, never bulk data.
"""
import json
import pathlib
import re
import subprocess
import sys
import urllib.parse

ORIGIN = "http://localhost:3000"
PERSONAL = ("owner", "addr", "mail", "taxpayer", "grantee", "careof", "dba", "phone", "email")


def curl(url, headers=False):
    args = ["curl", "-s", "-m", "45", "-H", f"Origin: {ORIGIN}"]
    if headers:
        args += ["-D", "-", "-o", "/dev/null"]
    return subprocess.run(args + [url], capture_output=True, text=True).stdout


def probe(layer):
    layer = layer.split("/query")[0].rstrip("/")
    try:
        meta = json.loads(curl(layer + "?f=json") or "{}")
    except json.JSONDecodeError:
        print(f"✗ {layer}\n    not JSON (down, or not an ArcGIS layer)")
        return False
    if "error" in meta:
        print(f"✗ {layer}\n    error: {meta['error'].get('message')}")
        return False
    count_url = layer + "/query?" + urllib.parse.urlencode(
        {"where": "1=1", "returnCountOnly": "true", "f": "json"}
    )
    try:
        count = json.loads(curl(count_url)).get("count", "?")
    except json.JSONDecodeError:
        count = "?"
    cors = [
        l.split(":", 1)[1].strip()
        for l in curl(count_url, headers=True).splitlines()
        if l.lower().startswith("access-control-allow-origin")
    ]
    fields = [f["name"] for f in meta.get("fields") or []]
    personal = [f for f in fields if any(k in f.lower() for k in PERSONAL)]
    adv = meta.get("advancedQueryCapabilities") or {}
    ok = bool(cors) and cors[0] in ("*", ORIGIN)
    print(f"{'✓' if ok else '✗'} {meta.get('name')}  ({layer})")
    print(f"    {meta.get('geometryType')}, {count} features, "
          f"max {meta.get('maxRecordCount')} per request, "
          f"paging {'yes' if adv.get('supportsPagination') else 'no'}")
    print(f"    CORS: {cors[0] if cors else 'NONE: browsers cannot use it'}")
    print(f"    copyright: {(meta.get('copyrightText') or '(none given)')[:120]}")
    print(f"    fields: {', '.join(fields[:30])}{' ...' if len(fields) > 30 else ''}")
    if personal:
        print(f"    ⚠ may hold personal data: {', '.join(personal)}"
              " (fine if it's an agency name; never request owner names or addresses)")
    return ok


def state_layers():
    root = pathlib.Path(__file__).resolve().parents[4] / "src" / "hunt" / "states"
    urls = set()
    for f in root.glob("*.ts"):
        text = f.read_text()
        consts = dict(re.findall(r"const (\w+) =\s*'([^']+)'", text))
        for m in re.finditer(r"(https://[^'`\s]+/(?:MapServer|FeatureServer)/\d+)", text):
            urls.add(m.group(1))
        for m in re.finditer(r"\$\{(\w+)\}(/[\w./()-]*(?:MapServer|FeatureServer)/\d+)", text):
            if m.group(1) in consts:
                urls.add(consts[m.group(1)] + m.group(2))
        for name, base in consts.items():
            if re.search(r"(MapServer|FeatureServer)/\d+$", base):
                urls.add(base)
            for m in re.finditer(r"\$\{" + name + r"\}/(\d+)", text):
                urls.add(f"{base}/{m.group(1)}")
    return sorted(urls)


if __name__ == "__main__":
    targets = state_layers() if sys.argv[1:] == ["--states"] else sys.argv[1:]
    if not targets:
        print(__doc__)
        sys.exit(2)
    results = [probe(u) for u in targets]
    print(f"\n{sum(results)}/{len(results)} layers usable from the browser")
    sys.exit(0 if all(results) else 1)
