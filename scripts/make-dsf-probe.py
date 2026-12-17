"""Create a small valid stereo DSF bitstream to exercise the DSD transcode path."""
from pathlib import Path
import math
import struct
import numpy as np

out = Path(__file__).resolve().parent.parent / ".testdata" / "dsd" / "01 - 星尘脉冲.dsf"
out.parent.mkdir(parents=True, exist_ok=True)
rate = 2822400
block_bytes = 4096
blocks = 900
samples = block_bytes * 8
# Thresholded multi-tone bitstream (valid 1-bit DSD data; FFmpeg's dsd_lsbf
# decoder will low-pass it into an audible tone).
t = np.arange(blocks * samples, dtype=np.float64) / rate
left = (np.sin(2 * np.pi * 440.0 * t) + 0.35 * np.sin(2 * np.pi * 1320.0 * t) >= 0).astype(np.uint8)
right = (np.sin(2 * np.pi * 554.37 * t) + 0.35 * np.sin(2 * np.pi * 1663.11 * t) >= 0).astype(np.uint8)
left_bytes = np.packbits(left.reshape(-1, 8), axis=1, bitorder="little")
right_bytes = np.packbits(right.reshape(-1, 8), axis=1, bitorder="little")
# Each block: 4096 left bytes followed by 4096 right bytes.
left_blocks = left_bytes.reshape(blocks, block_bytes)
right_blocks = right_bytes.reshape(blocks, block_bytes)
data = np.empty((blocks, 2, block_bytes), dtype=np.uint8)
data[:, 0, :] = left_blocks
data[:, 1, :] = right_blocks
payload = data.tobytes()
total_size = 28 + 52 + 12 + len(payload)
dsd_chunk = b"DSD " + struct.pack("<QQQ", 28, total_size, 0)
fmt_chunk = b"fmt " + struct.pack("<QIIIIIIQII", 52, 1, 0, 2, 2, rate, 1, blocks * samples, block_bytes, 0)
data_chunk = b"data" + struct.pack("<Q", 12 + len(payload)) + payload
out.write_bytes(dsd_chunk + fmt_chunk + data_chunk)
print(out, out.stat().st_size, "bytes", round(blocks * samples / rate, 2), "seconds")
