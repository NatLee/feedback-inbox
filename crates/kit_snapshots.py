#!/usr/bin/env python3
"""Detect hand edits and drift in the shared kits vendored beside access-kit.

  python3 crates/kit_snapshots.py                      check every kit that has a SNAPSHOT.json
  python3 crates/kit_snapshots.py --against DIR        also compare with another host's crates directory
  python3 crates/kit_snapshots.py --write KIT [KIT..]  record a reviewed change, then copy the kit to every host

access-kit keeps its own stricter script; this one reuses its file walk. A kit's
snapshot covers its manifest, documents, sources and tests, not Cargo.lock.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

CRATES = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('snapshot', CRATES / 'access-kit/scripts/snapshot.py')
snapshot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(snapshot)
snapshot.SELECT = ['Cargo.toml', 'README.md', 'INTERFACE.md', 'OPINION_INTERFACE.md', 'src', 'tests']

def manifest(kit):
    files = {p.relative_to(kit).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in snapshot.source_files(kit)}
    source = ''.join(f'{path}:{digest}\n' for path, digest in files.items()).encode()
    return {'package': kit.name, 'source_sha256': hashlib.sha256(source).hexdigest(), 'files': files}

def differences(expected, actual):
    old, new = expected['files'], actual['files']
    return sorted(path for path in old.keys() | new.keys() if old.get(path) != new.get(path))

def recorded(crates):
    return sorted(p.parent for p in crates.glob('*/SNAPSHOT.json') if p.parent.name != 'access-kit')

def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--write', nargs='+', metavar='KIT')
    parser.add_argument('--against', type=Path, metavar='DIR')
    args = parser.parse_args()
    for name in args.write or []:
        kit = CRATES / name
        if name == 'access-kit' or not (kit / 'Cargo.toml').is_file():
            parser.error(f'{name} is not a kit handled by this script')
        (kit / 'SNAPSHOT.json').write_text(json.dumps(manifest(kit), indent=2, sort_keys=True) + '\n')
    kits = recorded(CRATES)
    if not kits:
        sys.exit('FAIL no kit has a SNAPSHOT.json')
    failed = False
    for kit in kits:
        actual = manifest(kit)
        changed = differences(json.loads((kit / 'SNAPSHOT.json').read_text()), actual)
        other = args.against / kit.name if args.against else None
        drifted = differences(manifest(other), actual) if other and other.is_dir() else []
        failed |= bool(changed or drifted)
        for label, paths in (('differs from its snapshot', changed), (f'differs from {other}', drifted)):
            if paths:
                print(f'FAIL {kit.name} {label}: ' + ', '.join(paths))
        if not changed and not drifted:
            print(f"PASS {kit.name} {actual['source_sha256']}")
    sys.exit(failed)

if __name__ == '__main__':
    main()
