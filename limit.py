"""Set the sole defined memory's maximum on the checksum-pinned Wisp binary."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
data = bytearray(path.read_bytes())
pos = 8
while pos < len(data):
    start = pos
    section = data[pos]
    pos += 1
    size = shift = 0
    while True:
        byte = data[pos]
        pos += 1
        size |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            break
    pos += size
    if section == 5:
        # One memory, minimum 258 pages. Add maximum 1024 pages (64 MiB).
        if data[start:pos] != bytes.fromhex("05 04 01 00 82 02"):
            raise ValueError("Review the new Wisp memory layout")
        data[start:pos] = bytes.fromhex("05 06 01 01 82 02 80 08")
        path.write_bytes(data)
        break
else:
    raise ValueError("Missing Wisp memory")
