from .scanline_effect_nodes import ScanlineEffect

NODE_CLASS_MAPPINGS = {
    "Rimor_ScanlineEffect": ScanlineEffect,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "Rimor_ScanlineEffect": "Scanline Effect",
}

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]