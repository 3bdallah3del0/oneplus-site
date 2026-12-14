#!/usr/bin/env python3
"""Invisible forensic watermark for ONE+ Events project images.

Embeds a short ownership payload into mid-frequency DCT coefficients of the
luma channel (8x8 blocks, parity of a quantized coefficient, heavy repetition).
Invisible to the eye, survives JPEG re-saving, and proves ownership of any
leaked copy. This is NOT a viewing barrier: it changes nothing a visitor sees.

Usage:
  python3 scripts/watermark.py embed  assets/img/project-*.jpg
  python3 scripts/watermark.py verify assets/img/project-dental.jpg [...]
"""
import sys, struct, zlib
import numpy as np
from PIL import Image

MAGIC = b"1PWM"
PAYLOAD = "ONE+ Events | oneplusevents.com | 2026"
Q = 12.0           # quantization step for the marked coefficient
POS_LIST = ((2, 3), (3, 2))  # mid-frequency DCT positions marked with the same bit

# Orthonormal 8x8 DCT-II matrix
_n = np.arange(8)
C = np.cos((2 * _n[None, :] + 1) * _n[:, None] * np.pi / 16)
C[0, :] *= 1 / np.sqrt(2)
C *= np.sqrt(2 / 8)
Ci = C.T


def _bits(data: bytes):
    for byte in data:
        for i in range(7, -1, -1):
            yield (byte >> i) & 1


def _frame(text: str) -> bytes:
    body = text.encode("utf-8")
    return MAGIC + struct.pack(">H", len(body)) + body + struct.pack(">I", zlib.crc32(MAGIC + body) & 0xFFFFFFFF)


def _blocks(y):
    h, w = y.shape
    h8, w8 = h - h % 8, w - w % 8
    y = y[:h8, :w8]
    b = y.reshape(h8 // 8, 8, w8 // 8, 8).swapaxes(1, 2)  # (bh, bw, 8, 8)
    return b, (h, w)


def embed(path: str):
    img = Image.open(path).convert("YCbCr")
    y, cb, cr = (np.asarray(c, dtype=np.float32) for c in img.split())
    blocks, orig_shape = _blocks(y)
    blocks = np.ascontiguousarray(blocks)  # make reshape below a view, so blk[:] writes land
    bh, bw = blocks.shape[:2]
    total = bh * bw
    bits = list(_bits(_frame(PAYLOAD)))
    rep = max(1, total // len(bits))
    flat = blocks.reshape(-1, 8, 8)
    for bi, bit in enumerate(bits):
        for r in range(rep):
            blk = flat[(bi * rep + r) % total]
            d = C @ blk @ Ci
            for pos in POS_LIST:
                k = int(np.round(d[pos] / Q))
                if (k & 1) != bit:
                    k += 1 if d[pos] >= k * Q else -1
                d[pos] = k * Q
            blk[:] = Ci @ d @ C
    y2 = np.clip(blocks.swapaxes(1, 2).reshape(bh * 8, bw * 8), 0, 255)
    out = np.zeros_like(y)
    out[: y2.shape[0], : y2.shape[1]] = y2
    out[:, y2.shape[1]:] = y[:, y2.shape[1]:]
    out[y2.shape[0]:, :] = y[y2.shape[0]:, :]
    # Save straight from YCbCr (JPEG's native mode) to avoid a lossy RGB roundtrip.
    Image.merge("YCbCr", [Image.fromarray(a.astype(np.uint8)) for a in (out, cb, cr)]) \
        .save(path, "JPEG", quality=92)
    print(f"embedded ({rep}x redundancy): {path}")


def _hamming_vs_expected(votes, rep: int) -> int:
    expected = list(_bits(_frame(PAYLOAD)))
    pred = [1 if votes[i] > rep else 0 for i in range(len(expected))]  # votes max = 2*rep (two coefficients)
    return sum(1 for a, b in zip(pred, expected) if a != b)


def verify(path: str) -> bool:
    img = Image.open(path)
    img.draft("YCbCr", img.size)  # decode to luma directly, no RGB roundtrip
    y = np.asarray(img.split()[0], dtype=np.float32)
    blocks, _ = _blocks(y)
    flat = blocks.reshape(-1, 8, 8)
    total = flat.shape[0]
    frame_len = len(_frame(PAYLOAD))
    nbits = frame_len * 8
    rep = max(1, total // nbits)
    votes = np.zeros(nbits)
    for idx, blk in enumerate(flat):
        if idx >= nbits * rep:
            break
        bit_pos = idx // rep
        d = C @ blk @ Ci
        for pos in POS_LIST:
            votes[bit_pos] += int(np.round(d[pos] / Q)) & 1
    got = bytearray()
    for i in range(0, nbits, 8):
        byte = 0
        for j in range(8):
            byte = (byte << 1) | (1 if votes[i + j] > rep / 2 else 0)
        got.append(byte)
    # The payload is a fixed known string: verdict = near-exact match to the
    # expected frame (JPEG re-save noise may flip a couple of bits out of 384).
    dist = _hamming_vs_expected(votes, rep)
    ok = got[:4] == MAGIC and dist <= 8
    note = f"hamming {dist}/384"
    print(f"{'VERIFIED' if ok else 'NOT FOUND'}: {path} {note}")
    return ok


if __name__ == "__main__":
    mode, files = sys.argv[1], sys.argv[2:]
    if mode == "embed":
        for f in files:
            embed(f)
    elif mode == "verify":
        sys.exit(0 if all(verify(f) for f in files) else 1)
    else:
        sys.exit("usage: watermark.py embed|verify <files...>")
