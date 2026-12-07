# ComfyUI-ScanlinerFX

A custom node for ComfyUI that applies a CRT scanline effect to images.

<img src="example workflow/2026-12-07_20-40-13.png" alt="main" width="50%">

## Features

- **Scanline pattern** — alternating filled and transparent bands, with adjustable band height from 1 to 20 px
- **Fill color** — picked via a native color palette with eyedropper (defaults to black)
- **Jitter** — random horizontal shift of each band for an analog CRT look
- **Blend modes** — normal, multiply, screen, overlay, soft_light, hard_light, add, subtract, difference
- **Layer opacity** — controls effect intensity (0–100%)
- **Noise** — color or monochrome, with adjustable strength and choice of order (before/after blending)
- **Vignette** — radial darkening from center to edges with adjustable strength

<img src="example workflow/flow.png" alt="main" width="50%">

## Requirements

- ComfyUI (current version)
- PyTorch, NumPy (standard ComfyUI dependencies)

## License

MIT

---

Want me to add a workflow example (before/after screenshot) or a parameter reference table? Just say the word.
