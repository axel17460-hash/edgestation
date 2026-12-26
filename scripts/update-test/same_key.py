"""Checks that a signature file comes from the key that the app trusts. It compares the key ids.

    python scripts/update-test/same_key.py <tauri.conf.json> <file.sig>
"""

import base64
import json
import sys


def key_id(encoded):
    """The id in a minisign file, which Tauri stores as base64. It follows a 2 byte algorithm."""
    line = base64.b64decode(encoded).decode().splitlines()[1]
    return base64.b64decode(line)[2:10]


with open(sys.argv[1]) as file:
    trusted = key_id(json.load(file)["plugins"]["updater"]["pubkey"])
with open(sys.argv[2]) as file:
    signed = key_id(file.read())
if trusted != signed:
    raise SystemExit(f"Signed with key {signed.hex()}, but the app trusts {trusted.hex()}")
print("The app trusts this signature")
