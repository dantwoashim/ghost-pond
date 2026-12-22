"""Writes the data files the browser loads (maitighar.js and hydraulics.js).

These used to be one giant line each, which was impossible to read on GitHub, so now it's one record per line.
"""
import json


def _dump(value, levels, width, depth=0, **options):
    flat = json.dumps(value, separators=(",", ":"), **options)
    if not isinstance(value, (dict, list)) or depth >= levels or len(flat) <= width:
        return flat
    pad = "  " * (depth + 1)
    if isinstance(value, dict):
        items = [json.dumps(k, **options) + ":" + _dump(v, levels, width, depth + 1, **options) for k, v in value.items()]
        opening, closing = "{", "}"
    else:
        items = [_dump(v, levels, width, depth + 1, **options) for v in value]
        opening, closing = "[", "]"
    return opening + "\n" + ",\n".join(pad + item for item in items) + "\n" + "  " * depth + closing


def write_bundle(path, name, data, *, levels, width=120, encoding="utf-8", **options):
    """Split lists and objects across lines down to `levels` deep. Anything deeper, or short enough to fit
    in `width` characters, stays on one line."""
    path.write_text(f"const {name} = " + _dump(data, levels, width, **options) + ";\n", encoding=encoding)
