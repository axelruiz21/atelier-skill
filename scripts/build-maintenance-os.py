#!/usr/bin/env python3
"""Build Maintenance OS as a single HTML file using only the Python standard library."""

import argparse
import difflib
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src" / "maintenance-os"
TEMPLATE = SOURCE / "index.html"
OUTPUT = ROOT / "works" / "maintenance-os.html"
STATE = SOURCE / "last-build.sha256"
INCLUDE = re.compile(rb"/\* @include ([A-Za-z0-9_.-]+) \*/\n?")


def lines_of(data):
    """Split on LF only, preserving every byte, including CRLF line endings."""
    parts = data.split(b"\n")
    result = [part + b"\n" for part in parts[:-1]]
    if parts[-1]:
        result.append(parts[-1])
    return result


def digest(data):
    return (hashlib.sha256(data).hexdigest() + "\n").encode("ascii")


def load_segments():
    """Return ordered (filename or None, content) segments; None denotes the template."""
    segments = []
    template = []
    seen = set()

    def flush():
        if template:
            segments.append([None, b"".join(template)])
            template.clear()

    for line in lines_of(TEMPLATE.read_bytes()):
        match = INCLUDE.fullmatch(line)
        if not match:
            if line.startswith(b"/* @include"):
                raise ValueError(f"Invalid include directive: {line!r}")
            template.append(line)
            continue
        name = match.group(1).decode("ascii")
        if name in (".", "..", "index.html", STATE.name):
            raise ValueError(f"Invalid included file: {name}")
        if name in seen:
            raise ValueError(f"Duplicate include: {name}")
        seen.add(name)
        flush()
        segments.append([name, (SOURCE / name).read_bytes()])
    flush()
    return segments


def assemble(segments):
    return b"".join(content for _, content in segments)


def split_replacement(old, new, owners, i1, i2, j1, j2, segments):
    """Distribute a replacement that crosses one or more fragment boundaries."""
    affected = []
    for i in range(i1, i2):
        if not affected or affected[-1] != owners[i]:
            affected.append(owners[i])
    if len(affected) == 1:
        return [(affected[0], new[j1:j2])]

    # Find where each later fragment begins in the replacement. Prefer its
    # original first line; otherwise use the most similar nearby line.
    starts = {}
    for i in range(i1, i2):
        if owners[i] not in starts:
            starts[owners[i]] = i

    cuts = [j1]
    for index in range(1, len(affected)):
        owner = affected[index]
        old_start = starts[owner]
        anchor = old[old_start]
        low = cuts[-1]
        found = next((j for j in range(low, j2) if new[j] == anchor), None)
        if found is None:
            expected = j1 + round((old_start - i1) * (j2 - j1) / (i2 - i1))
            best_score = 0.0
            for j in range(max(low, expected - 20), min(j2, expected + 21)):
                score = difflib.SequenceMatcher(None, anchor, new[j], autojunk=False).ratio()
                if score > best_score and score >= 0.6:
                    best_score = score
                    found = j
        if found is None:
            found = min(j2, max(low, expected))
        cuts.append(found)
    cuts.append(j2)
    return [
        (owner, new[cuts[index]:cuts[index + 1]])
        for index, owner in enumerate(affected)
    ]


def refresh_segments(segments, target):
    old = lines_of(assemble(segments))
    new = lines_of(target)
    owners = []
    for index, (_, content) in enumerate(segments):
        owners.extend([index] * len(lines_of(content)))

    # A fragment without a final newline can merge with the following fragment.
    # This is unusual; fail safely rather than assigning lines incorrectly.
    if len(owners) != len(old):
        raise ValueError(
            "Cannot refresh: a source fragment is missing its final newline. "
            "Restore the newline or refresh from a previously committed source state."
        )

    output = [[] for _ in segments]

    def insertion_owner(position, inserted):
        if not old:
            return 0
        if position == 0:
            return owners[0]
        if position == len(old):
            return owners[-1]
        previous = owners[position - 1]
        following = owners[position]
        if previous == following:
            return previous
        # Keep insertions at the edges of script and style elements inside them.
        if segments[previous][0] is None and segments[following][0] is not None:
            return following
        if segments[following][0] is None:
            return previous
        # Content directly attached to the following fragment belongs to it.
        # A separate block ending in a blank line is appended to the preceding
        # fragment, preserving the following fragment's section header.
        if inserted and inserted[-1].strip():
            return following
        return previous

    matcher = difflib.SequenceMatcher(None, old, new, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(i2 - i1):
                output[owners[i1 + offset]].append(new[j1 + offset])
        elif tag == "insert":
            output[insertion_owner(i1, new[j1:j2])].extend(new[j1:j2])
        elif tag == "replace":
            for owner, chunk in split_replacement(old, new, owners, i1, i2, j1, j2, segments):
                output[owner].extend(chunk)
        elif tag != "delete":
            raise ValueError(f"Unexpected diff operation: {tag}")

    result = [[name, b"".join(output[index])] for index, (name, _) in enumerate(segments)]
    if assemble(result) != target:
        raise ValueError("Refresh could not reproduce the input HTML exactly.")
    return result


def write_if_changed(path, data):
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)


def save_segments(segments):
    template = []
    for name, content in segments:
        if name is None:
            for line in lines_of(content):
                if line.startswith(b"/* @include"):
                    raise ValueError("HTML template content conflicts with an include directive.")
            template.append(content)
        else:
            template.append(f"/* @include {name} */\n".encode("ascii"))
    # Validate before writing anything.
    for name, content in segments:
        if name is not None:
            write_if_changed(SOURCE / name, content)
    write_if_changed(TEMPLATE, b"".join(template))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="fail if the committed HTML differs from the source")
    mode.add_argument(
        "--refresh",
        nargs="?",
        const=str(OUTPUT),
        metavar="HTML",
        help="update source fragments from an edited HTML file (default: works/maintenance-os.html)",
    )
    parser.add_argument("--force", action="store_true", help="overwrite conflicting changes when building or refreshing")
    args = parser.parse_args()
    if args.force and args.check:
        parser.error("--force cannot be combined with --check")

    try:
        segments = load_segments()
        built = assemble(segments)
        current = OUTPUT.read_bytes() if OUTPUT.exists() else None
        synced = STATE.read_bytes() if STATE.exists() else None

        if args.check:
            if current != built:
                if current is None:
                    detail = "file is missing"
                else:
                    offset = next(
                        (i for i, (a, b) in enumerate(zip(current, built)) if a != b),
                        min(len(current), len(built)),
                    )
                    line = built[:offset].count(b"\n") + 1
                    detail = f"first difference at line {line}"
                print(
                    f"works/maintenance-os.html is out of date ({detail}). "
                    "Run python3 scripts/build-maintenance-os.py.",
                    file=sys.stderr,
                )
                return 1
            print("works/maintenance-os.html is up to date.")
            return 0

        if args.refresh is not None:
            target = Path(args.refresh).read_bytes()
            if (
                not args.force
                and synced is not None
                and digest(built) != synced
                and built != target
            ):
                raise ValueError(
                    "Source fragments contain unbuilt changes. Build them first, "
                    "or use --refresh --force to discard those source changes."
                )
            refreshed = refresh_segments(segments, target)
            save_segments(refreshed)
            write_if_changed(OUTPUT, target)
            write_if_changed(STATE, digest(target))
            print("Refreshed src/maintenance-os from the edited HTML.")
            return 0

        if (
            not args.force
            and current is not None
            and current != built
            and synced is not None
            and digest(current) != synced
        ):
            raise ValueError(
                "works/maintenance-os.html was edited directly. "
                "Run python3 scripts/build-maintenance-os.py --refresh to import those edits, "
                "or use --force to overwrite the HTML with the source fragments."
            )
        write_if_changed(OUTPUT, built)
        write_if_changed(STATE, digest(built))
        print("Built works/maintenance-os.html.")
        return 0
    except (OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
