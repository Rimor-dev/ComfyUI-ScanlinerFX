import torch
import numpy as np


# ============================================================
# BLEND MODES (numpy, 0..1)
# ============================================================
def blend_normal(base, top): return top
def blend_multiply(base, top): return base * top
def blend_screen(base, top): return 1.0 - (1.0 - base) * (1.0 - top)
def blend_overlay(base, top):
    return np.where(base < 0.5, 2.0 * base * top, 1.0 - 2.0 * (1.0 - base) * (1.0 - top))
def blend_soft_light(base, top):
    return np.where(
        top < 0.5,
        2.0 * base * top + base * base * (1.0 - 2.0 * top),
        2.0 * base * (1.0 - top) + np.sqrt(np.clip(base, 0, 1)) * (2.0 * top - 1.0),
    )
def blend_hard_light(base, top):
    return np.where(top < 0.5, 2.0 * base * top, 1.0 - 2.0 * (1.0 - base) * (1.0 - top))
def blend_add(base, top): return np.clip(base + top, 0.0, 1.0)
def blend_subtract(base, top): return np.clip(base - top, 0.0, 1.0)
def blend_difference(base, top): return np.abs(base - top)

BLEND_MODES = {
    "normal": blend_normal,
    "multiply": blend_multiply,
    "screen": blend_screen,
    "overlay": blend_overlay,
    "soft_light": blend_soft_light,
    "hard_light": blend_hard_light,
    "add": blend_add,
    "subtract": blend_subtract,
    "difference": blend_difference,
}


def hex_to_rgb(hex_color: str):
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        return (0.0, 0.0, 0.0)
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))


# ============================================================
# SCANLINE EFFECT NODE
# ============================================================
class ScanlineEffect:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "line_height": ("INT", {"default": 1, "min": 1, "max": 20, "step": 1}),
                "line_color": ("STRING", {"default": "#000000"}),
                "jitter": ("BOOLEAN", {"default": False}),
                "blend_opacity": ("FLOAT", {"default": 50.0, "min": 0.0, "max": 100.0, "step": 0.1}),
                "blend_mode": (list(BLEND_MODES.keys()), {"default": "normal"}),
                "noise_strength": ("FLOAT", {"default": 0.0, "min": 0.0, "max": 100.0, "step": 0.1}),
                "noise_type": (["monochrome", "colorful"], {"default": "monochrome"}),
                "noise_after_blend": ("BOOLEAN", {"default": True}),
                "vignette": ("BOOLEAN", {"default": False}),
                "vignette_strength": ("FLOAT", {"default": 50.0, "min": 0.0, "max": 100.0, "step": 0.1}),
            },
        }

    RETURN_TYPES = ("IMAGE",)
    FUNCTION = "apply"
    CATEGORY = "Rimor_dev/postprocess"

    @classmethod
    def IS_CHANGED(cls, **kwargs):
        return float("nan")

    def apply(
        self, image,
        line_height=1, line_color="#000000", jitter=False,
        blend_opacity=50.0, blend_mode="normal",
        noise_strength=0.0, noise_type="monochrome", noise_after_blend=True,
        vignette=False, vignette_strength=50.0,
    ):
        img = image.cpu().numpy() if isinstance(image, torch.Tensor) else np.array(image)
        B, H, W, C = img.shape

        # --- 1. Паттерн с опциональным дрожанием ---
        # pattern_alpha: [H, W, 1], 1 = заливка, 0 = прозрачно
        pattern_alpha = self._build_pattern(H, W, line_height, jitter)
        pattern_alpha = np.tile(pattern_alpha[None], (B, 1, 1, 1))  # [B, H, W, 1]

        # --- 2. Цветной слой ---
        r, g, b = hex_to_rgb(line_color)
        pattern_rgb = np.broadcast_to(
            np.array([r, g, b], dtype=np.float32)[None, None, None, :],
            (B, H, W, 3)
        ).copy()

        # Альфа-канал сохраняем отдельно
        alpha_channel = None
        if C == 4:
            alpha_channel = img[..., 3:4]
            base_rgb = img[..., :3]
        else:
            base_rgb = img

        # --- 3. Блендинг ---
        opacity = max(0.0, min(100.0, float(blend_opacity))) / 100.0
        fn = BLEND_MODES.get(blend_mode, blend_normal)

        def apply_overlay(base):
            # Блендим base с pattern_rgb, но ТОЛЬКО там, где pattern_alpha == 1
            blended = fn(base, pattern_rgb)
            # Смешиваем с учётом маски и общей прозрачности
            alpha = pattern_alpha * opacity  # [B, H, W, 1]
            return base * (1.0 - alpha) + blended * alpha

        if noise_after_blend:
            blended = apply_overlay(base_rgb)
            blended = np.clip(blended, 0.0, 1.0)
            blended = self._apply_noise(blended, noise_strength, noise_type)
        else:
            base_noisy = self._apply_noise(base_rgb, noise_strength, noise_type)
            blended = apply_overlay(base_noisy)
            blended = np.clip(blended, 0.0, 1.0)

        # --- 4. Виньетка ---
        if vignette and vignette_strength > 0:
            blended = self._apply_vignette(blended, vignette_strength)

        # --- 5. Сборка ---
        if alpha_channel is not None:
            out = np.concatenate([blended, alpha_channel], axis=-1)
        else:
            out = blended

        print(f"\033[92m[Scanline]\033[0m "
              f"h={line_height}px | jitter={jitter} | mode={blend_mode} | "
              f"opacity={blend_opacity:.0f}% | color={line_color} | "
              f"noise={noise_strength:.0f}% ({noise_type}, after={noise_after_blend}) | "
              f"vignette={vignette}@{vignette_strength:.0f}% | "
              f"batch={B} shape={out.shape}")

        return (torch.from_numpy(out.astype(np.float32)),)

    # --------------------------------------------------------
    # Pattern builder
    # --------------------------------------------------------
    @staticmethod
    def _build_pattern(H: int, W: int, line_height: int, jitter: bool) -> np.ndarray:
        pattern = np.zeros((H, W, 1), dtype=np.float32)

        if not jitter:
            for y in range(H):
                if (y // line_height) % 2 == 0:
                    pattern[y, :, 0] = 1.0
            return pattern

        for band_start in range(0, H, line_height):
            band_end = min(band_start + line_height, H)
            if (band_start // line_height) % 2 != 0:
                continue
            shift = np.random.randint(0, max(1, W // 8))
            pattern[band_start:band_end, :, 0] = 1.0
            if shift > 0:
                pattern[band_start:band_end, :shift, 0] = 0.0
        return pattern

    # --------------------------------------------------------
    # Noise
    # --------------------------------------------------------
    @staticmethod
    def _apply_noise(rgb: np.ndarray, strength: float, noise_type: str) -> np.ndarray:
        s = max(0.0, min(100.0, float(strength))) / 100.0
        if s <= 0.0:
            return rgb
        B, H, W, _ = rgb.shape
        if noise_type == "monochrome":
            noise = np.random.randn(B, H, W, 1).astype(np.float32)
            noise = np.broadcast_to(noise, (B, H, W, 3))
        else:
            noise = np.random.randn(B, H, W, 3).astype(np.float32)
        return np.clip(rgb + noise * s, 0.0, 1.0)

    # --------------------------------------------------------
    # Vignette
    # --------------------------------------------------------
    @staticmethod
    def _apply_vignette(rgb: np.ndarray, strength: float) -> np.ndarray:
        s = max(0.0, min(100.0, float(strength))) / 100.0
        if s <= 0.0:
            return rgb
        B, H, W, _ = rgb.shape

        ys = np.linspace(-1.0, 1.0, H, dtype=np.float32)[:, None]
        xs = np.linspace(-1.0, 1.0, W, dtype=np.float32)[None, :]
        dist = np.sqrt(xs * xs + ys * ys) / np.sqrt(2.0)
        dist = np.clip(dist, 0.0, 1.0)

        t = dist * dist * (3.0 - 2.0 * dist)
        mask = 1.0 - s * t

        return np.clip(rgb * mask[None, :, :, None], 0.0, 1.0)


# ============================================================
# REGISTRATION
# ============================================================
NODE_CLASS_MAPPINGS = {
    "Rimor_ScanlineEffect": ScanlineEffect,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "Rimor_ScanlineEffect": "Scanline Effect",
}

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS"]