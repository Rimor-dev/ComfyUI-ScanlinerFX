import { app } from "../../scripts/app.js";

const EXTENSION_NAME = "Rimor.ScanlineEffect";

const COLORS = {
    accent: "#0C759D",
    accentHover: "#113246",
    accentDark: "#040C17",
    bg: "#0D1922",
    bgWidget: "#1b3e4f",
    bgInput: "#040C0F",
    text: "#068598",
    textDim: "#48929D",
    border: "#090E0D",
    green: "#08E477",
};

const UI = {
    minWidth: 320,
    labelFontSize: 15,
    widgetFontSize: 14,
    sliderTrackHeight: 6,
    sliderThumbSize: 16,
    padding: 8,
};

const BLEND_MODES = [
    "normal", "multiply", "screen", "overlay",
    "soft_light", "hard_light", "add", "subtract", "difference"
];
const NOISE_TYPES = ["monochrome", "colorful"];

// ============================================================
// SLIDER
// ============================================================
function createSlider(node, container, label, widgetName, defaultValue, min, max, step, onSave) {
    const row = document.createElement('div');
    row.style.cssText = `display:flex;flex-direction:column;gap:4px;width:100%;font-family:monospace;`;

    const header = document.createElement('div');
    header.style.cssText = `display:flex;justify-content:space-between;align-items:center;width:100%;`;

    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.cssText = `color:${COLORS.text};font-size:${UI.labelFontSize}px;letter-spacing:1px;text-transform:uppercase;font-weight:bold;`;

    const valueEl = document.createElement('span');
    valueEl.textContent = `${defaultValue}`;
    valueEl.style.cssText = `color:${COLORS.accent};font-size:${UI.widgetFontSize}px;font-weight:bold;`;

    header.appendChild(labelEl);
    header.appendChild(valueEl);

    const track = document.createElement('div');
    track.style.cssText = `position:relative;width:100%;height:${UI.sliderTrackHeight}px;background:${COLORS.bgInput};border-radius:3px;cursor:pointer;`;

    const fill = document.createElement('div');
    fill.style.cssText = `position:absolute;left:0;top:0;height:100%;background:${COLORS.accent};border-radius:3px;pointer-events:none;`;

    const thumb = document.createElement('div');
    thumb.style.cssText = `position:absolute;top:50%;width:${UI.sliderThumbSize}px;height:${UI.sliderThumbSize}px;background:${COLORS.accent};border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;box-shadow:0 0 4px ${COLORS.accent}80;`;

    track.appendChild(fill);
    track.appendChild(thumb);
    row.appendChild(header);
    row.appendChild(track);
    container.appendChild(row);

    let currentValue = defaultValue;
    const range = max - min;
    const isInt = Number.isInteger(step) && Number.isInteger(min) && Number.isInteger(max);

    function fmt(v) { return isInt ? `${Math.round(v)}` : v.toFixed(1); }

    function updateVisual(value) {
        const pct = (value - min) / range;
        fill.style.width = (pct * 100) + '%';
        thumb.style.left = (pct * 100) + '%';
        valueEl.textContent = fmt(value);
    }

    function setValue(value, fromUser = false) {
        currentValue = Math.max(min, Math.min(max, value));
        updateVisual(currentValue);
        const w = node.widgets?.find(x => x.name === widgetName);
        if (w) { w.value = currentValue; if (w._state && typeof w._state === 'object') w._state.value = currentValue; }
        const idx = node.widgets?.findIndex(x => x.name === widgetName);
        if (idx !== undefined && idx >= 0) {
            if (!node.widgets_values) node.widgets_values = [];
            node.widgets_values[idx] = currentValue;
        }
        if (onSave) onSave(currentValue);
        if (fromUser && node.graph) node.graph.change?.();
    }

    let isDragging = false;
    function handlePointer(e) {
        const rect = track.getBoundingClientRect();
        const x = (e.clientX ?? e.touches?.[0]?.clientX) - rect.left;
        const pct = Math.max(0, Math.min(1, x / rect.width));
        const raw = min + pct * range;
        const stepped = Math.round(raw / step) * step;
        setValue(stepped, true);
    }
    track.addEventListener('pointerdown', (e) => { isDragging = true; track.setPointerCapture?.(e.pointerId); handlePointer(e); });
    track.addEventListener('pointermove', (e) => { if (isDragging) handlePointer(e); });
    track.addEventListener('pointerup', (e) => { isDragging = false; track.releasePointerCapture?.(e.pointerId); });
    track.addEventListener('dblclick', () => setValue(defaultValue, true));

    updateVisual(currentValue);
    return { getValue: () => currentValue, setValue: (v) => setValue(v, false) };
}

// ============================================================
// COMBO
// ============================================================
function createCombo(node, container, label, widgetName, options, defaultValue, onSave) {
    const row = document.createElement('div');
    row.style.cssText = `display:flex;flex-direction:column;gap:4px;width:100%;font-family:monospace;`;

    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.cssText = `color:${COLORS.text};font-size:${UI.labelFontSize}px;letter-spacing:1px;text-transform:uppercase;font-weight:bold;`;

    const select = document.createElement('select');
    select.style.cssText = `background:${COLORS.bgInput};color:${COLORS.accent};border:1px solid ${COLORS.border};border-radius:4px;padding:6px 8px;font-family:monospace;font-size:${UI.labelFontSize}px;font-weight:bold;outline:none;width:100%;box-sizing:border-box;`;

    options.forEach(opt => {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt.replace(/_/g, ' ').toUpperCase();
        if (opt === defaultValue) o.selected = true;
        select.appendChild(o);
    });

    select.addEventListener('change', () => {
        const w = node.widgets?.find(x => x.name === widgetName);
        if (w) { w.value = select.value; if (w._state && typeof w._state === 'object') w._state.value = select.value; }
        const idx = node.widgets?.findIndex(x => x.name === widgetName);
        if (idx !== undefined && idx >= 0) {
            if (!node.widgets_values) node.widgets_values = [];
            node.widgets_values[idx] = select.value;
        }
        if (onSave) onSave(select.value);
        node.graph?.change?.();
    });
    select.addEventListener('click', (e) => e.stopPropagation());

    row.appendChild(labelEl);
    row.appendChild(select);
    container.appendChild(row);

    return {
        getValue: () => select.value,
        setValue: (v) => {
            select.value = v;
            const w = node.widgets?.find(x => x.name === widgetName);
            if (w) { w.value = v; if (w._state && typeof w._state === 'object') w._state.value = v; }
            const idx = node.widgets?.findIndex(x => x.name === widgetName);
            if (idx !== undefined && idx >= 0) {
                if (!node.widgets_values) node.widgets_values = [];
                node.widgets_values[idx] = v;
            }
        },
    };
}

// ============================================================
// CHECKBOX
// ============================================================
function createCheckbox(node, container, label, widgetName, defaultValue, onSave) {
    const row = document.createElement('div');
    row.style.cssText = `display:flex;align-items:center;gap:10px;width:100%;cursor:pointer;user-select:none;font-family:monospace;padding:4px 0;`;

    const box = document.createElement('div');
    let checked = !!defaultValue;
    const updateBox = () => {
        box.style.background = checked ? COLORS.green : COLORS.bgInput;
        box.style.borderColor = checked ? COLORS.accent : COLORS.border;
        box.textContent = checked ? '☉' : '';
    };
    box.style.cssText = `width:24px;height:24px;background:${COLORS.bgInput};border:2px solid ${COLORS.border};border-radius:5px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:16px;font-weight:bold;transition:all 0.15s;`;
    updateBox();

    const text = document.createElement('span');
    text.textContent = label;
    text.style.cssText = `color:${COLORS.text};font-size:${UI.labelFontSize}px;font-weight:bold;letter-spacing:0.5px;`;

    row.addEventListener('click', (e) => {
        e.stopPropagation();
        checked = !checked;
        updateBox();
        const w = node.widgets?.find(x => x.name === widgetName);
        if (w) { w.value = checked; if (w._state && typeof w._state === 'object') w._state.value = checked; }
        const idx = node.widgets?.findIndex(x => x.name === widgetName);
        if (idx !== undefined && idx >= 0) {
            if (!node.widgets_values) node.widgets_values = [];
            node.widgets_values[idx] = checked;
        }
        if (onSave) onSave(checked);
        node.graph?.change?.();
    });

    row.appendChild(box);
    row.appendChild(text);
    container.appendChild(row);

    return {
        getValue: () => checked,
        setValue: (v) => { checked = !!v; updateBox(); },
    };
}

// ============================================================
// COLOR PICKER
// ============================================================
function createColorPicker(node, container, label, widgetName, defaultValue, onSave) {
    const row = document.createElement('div');
    row.style.cssText = `display:flex;flex-direction:column;gap:4px;width:100%;font-family:monospace;`;

    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.cssText = `color:${COLORS.text};font-size:${UI.labelFontSize}px;letter-spacing:1px;text-transform:uppercase;font-weight:bold;`;

    const wrap = document.createElement('div');
    wrap.style.cssText = `display:flex;align-items:center;gap:8px;width:100%;`;

    // Контейнер для свотча + input
    const swatchWrap = document.createElement('div');
    swatchWrap.style.cssText = `position:relative;width:36px;height:36px;flex-shrink:0;overflow:hidden;border-radius:6px;`;

    // Видимый свотч (не перехватывает клики)
    const swatch = document.createElement('div');
    swatch.style.cssText = `
        position:absolute;top:0;left:0;width:36px;height:36px;
        border-radius:6px;pointer-events:none;z-index:1;
        background:${defaultValue};border:2px solid ${COLORS.border};
        box-sizing:border-box;transition:border-color 0.15s;
    `;

    // Невидимый input color — ПОВЕРХ свотча, перехватывает клики
    const input = document.createElement('input');
    input.type = 'color';
    input.value = defaultValue;
    input.style.cssText = `
        position:absolute;top:0;left:0;width:36px;height:36px;
        opacity:0;cursor:pointer;z-index:2;border:none;padding:0;margin:0;
    `;

    // Подпись с hex
    const hexLabel = document.createElement('span');
    hexLabel.textContent = defaultValue.toUpperCase();
    hexLabel.style.cssText = `color:${COLORS.accent};font-family:monospace;font-size:${UI.widgetFontSize}px;font-weight:bold;letter-spacing:0.5px;`;

    swatchWrap.appendChild(swatch);
    swatchWrap.appendChild(input);

    // Подсветка при наведении — вешаем на swatchWrap, а не на swatch
    swatchWrap.addEventListener('mouseenter', () => { swatch.style.borderColor = COLORS.accent; });
    swatchWrap.addEventListener('mouseleave', () => { swatch.style.borderColor = COLORS.border; });

    function commit(val) {
        swatch.style.background = val;
        hexLabel.textContent = val.toUpperCase();
        input.value = val;
        const w = node.widgets?.find(x => x.name === widgetName);
        if (w) { w.value = val; if (w._state && typeof w._state === 'object') w._state.value = val; }
        const idx = node.widgets?.findIndex(x => x.name === widgetName);
        if (idx !== undefined && idx >= 0) {
            if (!node.widgets_values) node.widgets_values = [];
            node.widgets_values[idx] = val;
        }
        if (onSave) onSave(val);
        node.graph?.change?.();
    }

    input.addEventListener('input', (e) => commit(e.target.value));

    wrap.appendChild(swatchWrap);
    wrap.appendChild(hexLabel);
    row.appendChild(labelEl);
    row.appendChild(wrap);
    container.appendChild(row);

    return {
        getValue: () => input.value,
        setValue: (v) => { if (v) { input.value = v; swatch.style.background = v; hexLabel.textContent = v.toUpperCase(); } },
    };
}

// ============================================================
// REGISTRATION
// ============================================================
app.registerExtension({
    name: EXTENSION_NAME,

    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        console.log("[Scanline] beforeRegisterNodeDef:", nodeType.comfyClass, "| nodeData.name:", nodeData?.name);
        if (nodeType.comfyClass === "Rimor_ScanlineEffect") {
            const onNodeCreated = nodeType.prototype.onNodeCreated;

            nodeType.prototype.onNodeCreated = function () {
                const result = onNodeCreated?.apply(this, arguments);
                const node = this;

                try {
                    if (node.widgets) {
                        for (const w of node.widgets) {
                            if ([
                                "line_height", "line_color", "jitter",
                                "blend_opacity", "blend_mode",
                                "noise_strength", "noise_type", "noise_after_blend",
                                "vignette", "vignette_strength"
                            ].includes(w.name)) {
                                w.hidden = true;
                                w.computeSize = () => [0, -4];
                            }
                        }
                    }

                    const minWidth = UI.minWidth;
                    const originalComputeSize = node.computeSize?.bind(node);
                    node.computeSize = function (width) {
                        let size = originalComputeSize ? originalComputeSize(width) : [width || this.size[0], 380];
                        if (size[0] < minWidth) size[0] = minWidth;
                        return size;
                    };
                    if (node.size[0] < minWidth) node.size[0] = minWidth;

                    const container = document.createElement('div');
                    container.style.cssText = `
                        display:flex;flex-direction:column;gap:8px;width:100%;height:100%;
                        padding:${UI.padding}px;box-sizing:border-box;font-family:monospace;
                        background:${COLORS.bg};border-radius:8px;
                    `;
                    node.addDOMWidget("scanline_main", "main_container", container, { serialize: false });
                    node._scanlineContainer = container;

                    let saveTimeout;
                    const saveSettings = () => {
                        clearTimeout(saveTimeout);
                        saveTimeout = setTimeout(() => {
                            node.properties = node.properties || {};
                            node.properties.scanlineSettings = {
                                line_height: lineHeightSlider.getValue(),
                                line_color: colorPicker.getValue(),
                                jitter: jitterCheckbox.getValue(),
                                blend_opacity: opacitySlider.getValue(),
                                blend_mode: blendModeCombo.getValue(),
                                noise_strength: noiseStrengthSlider.getValue(),
                                noise_type: noiseTypeCombo.getValue(),
                                noise_after_blend: noiseAfterBlendCheckbox.getValue(),
                                vignette: vignetteCheckbox.getValue(),
                                vignette_strength: vignetteStrengthSlider.getValue(),
                            };
                            node.graph?.change?.();
                        }, 200);
                    };

                    // ---- PATTERN ----
                    const patternSec = document.createElement('div');
                    patternSec.style.cssText = `display:flex;flex-direction:column;gap:6px;width:100%;`;
                    container.appendChild(patternSec);

                    const patternTitle = document.createElement('div');
                    patternTitle.textContent = "PATTERN";
                    patternTitle.style.cssText = `color:${COLORS.textDim};font-size:${UI.labelFontSize}px;font-weight:bold;letter-spacing:1px;border-bottom:1px solid ${COLORS.border};padding-bottom:4px;`;
                    patternSec.appendChild(patternTitle);

                    const lhValue = node.widgets?.find(w => w.name === "line_height")?.value ?? 1;
                    const lineHeightSlider = createSlider(node, patternSec, "Line Height", "line_height", lhValue, 1, 20, 1, saveSettings);

                    const colorValue = node.widgets?.find(w => w.name === "line_color")?.value ?? "#000000";
                    const colorPicker = createColorPicker(node, patternSec, "Line Color", "line_color", colorValue, saveSettings);

                    const jitterValue = node.widgets?.find(w => w.name === "jitter")?.value ?? false;
                    const jitterCheckbox = createCheckbox(node, patternSec, "Jitter (analog CRT)", "jitter", jitterValue, saveSettings);

                    // ---- BLEND ----
                    const blendSec = document.createElement('div');
                    blendSec.style.cssText = `display:flex;flex-direction:column;gap:6px;width:100%;margin-top:8px;padding-top:8px;border-top:1px solid ${COLORS.border};`;
                    container.appendChild(blendSec);

                    const blendTitle = document.createElement('div');
                    blendTitle.textContent = "BLEND";
                    blendTitle.style.cssText = `color:${COLORS.textDim};font-size:${UI.labelFontSize}px;font-weight:bold;letter-spacing:1px;border-bottom:1px solid ${COLORS.border};padding-bottom:4px;`;
                    blendSec.appendChild(blendTitle);

                    const bmValue = node.widgets?.find(w => w.name === "blend_mode")?.value ?? "normal";
                    const blendModeCombo = createCombo(node, blendSec, "Blend Mode", "blend_mode", BLEND_MODES, bmValue, saveSettings);

                    const opValue = node.widgets?.find(w => w.name === "blend_opacity")?.value ?? 50.0;
                    const opacitySlider = createSlider(node, blendSec, "Opacity", "blend_opacity", opValue, 0.0, 100.0, 0.1, saveSettings);

                    // ---- NOISE ----
                    const noiseSec = document.createElement('div');
                    noiseSec.style.cssText = `display:flex;flex-direction:column;gap:6px;width:100%;margin-top:8px;padding-top:8px;border-top:1px solid ${COLORS.border};`;
                    container.appendChild(noiseSec);

                    const noiseTitle = document.createElement('div');
                    noiseTitle.textContent = "NOISE";
                    noiseTitle.style.cssText = `color:${COLORS.textDim};font-size:${UI.labelFontSize}px;font-weight:bold;letter-spacing:1px;border-bottom:1px solid ${COLORS.border};padding-bottom:4px;`;
                    noiseSec.appendChild(noiseTitle);

                    const nsValue = node.widgets?.find(w => w.name === "noise_strength")?.value ?? 0.0;
                    const noiseStrengthSlider = createSlider(node, noiseSec, "Strength", "noise_strength", nsValue, 0.0, 100.0, 0.1, saveSettings);

                    const ntValue = node.widgets?.find(w => w.name === "noise_type")?.value ?? "monochrome";
                    const noiseTypeCombo = createCombo(node, noiseSec, "Noise Type", "noise_type", NOISE_TYPES, ntValue, saveSettings);

                    const nabValue = node.widgets?.find(w => w.name === "noise_after_blend")?.value ?? true;
                    const noiseAfterBlendCheckbox = createCheckbox(node, noiseSec, "Noise After Blend", "noise_after_blend", nabValue, saveSettings);

                    // ---- VIGNETTE ----
                    const vigSec = document.createElement('div');
                    vigSec.style.cssText = `display:flex;flex-direction:column;gap:6px;width:100%;margin-top:8px;padding-top:8px;border-top:1px solid ${COLORS.border};`;
                    container.appendChild(vigSec);

                    const vigTitle = document.createElement('div');
                    vigTitle.textContent = "VIGNETTE";
                    vigTitle.style.cssText = `color:${COLORS.textDim};font-size:${UI.labelFontSize}px;font-weight:bold;letter-spacing:1px;border-bottom:1px solid ${COLORS.border};padding-bottom:4px;`;
                    vigSec.appendChild(vigTitle);

                    const vigValue = node.widgets?.find(w => w.name === "vignette")?.value ?? false;
                    const vignetteCheckbox = createCheckbox(node, vigSec, "Enable Vignette", "vignette", vigValue, saveSettings);

                    const vigStrValue = node.widgets?.find(w => w.name === "vignette_strength")?.value ?? 50.0;
                    const vignetteStrengthSlider = createSlider(node, vigSec, "Strength", "vignette_strength", vigStrValue, 0.0, 100.0, 0.1, saveSettings);

                    // ---- Лого ----
                    const logo = document.createElement('div');
                    logo.style.cssText = `display:flex;align-items:center;justify-content:center;padding:4px 6px;height:28px;background:linear-gradient(180deg,${COLORS.bg},#0a0a0a);border-radius:8px;margin-top:auto;box-sizing:border-box;width:100%;`;
                    logo.innerHTML = `
                        <svg width="180" height="20" viewBox="0 0 180 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <circle cx="10" cy="10" r="6" stroke="${COLORS.accent}" stroke-width="1" opacity="0.5"/>
                            <path d="M5 10 Q7.5 5 10 10 T15 10" stroke="${COLORS.accent}" stroke-width="1.5" fill="none"/>
                            <text x="24" y="15" fill="${COLORS.accent}" font-size="12" font-family="monospace" font-weight="bold" letter-spacing="1">SCANLINE FX</text>
                        </svg>
                    `;
                    container.appendChild(logo);

                    // ---- Восстановление ----
                    const origOnConfigure = node.onConfigure;
                    node.onConfigure = function () {
                        if (origOnConfigure) origOnConfigure.apply(this, arguments);

                        const getVal = (name, dflt) => {
                            const idx = node.widgets?.findIndex(w => w.name === name);
                            if (idx !== undefined && idx >= 0 && node.widgets_values?.[idx] !== undefined) {
                                return node.widgets_values[idx];
                            }
                            const w = node.widgets?.find(x => x.name === name);
                            return w ? w.value : dflt;
                        };

                        const s = node.properties?.scanlineSettings;
                        if (s) {
                            if (s.line_height !== undefined) lineHeightSlider.setValue(parseFloat(s.line_height));
                            if (s.blend_opacity !== undefined) opacitySlider.setValue(parseFloat(s.blend_opacity));
                            if (s.blend_mode !== undefined) blendModeCombo.setValue(s.blend_mode);
                            if (s.line_color !== undefined) colorPicker.setValue(s.line_color);
                            if (s.noise_strength !== undefined) noiseStrengthSlider.setValue(parseFloat(s.noise_strength));
                            if (s.noise_type !== undefined) noiseTypeCombo.setValue(s.noise_type);
                            if (s.noise_after_blend !== undefined) noiseAfterBlendCheckbox.setValue(!!s.noise_after_blend);
                            if (s.jitter !== undefined) jitterCheckbox.setValue(!!s.jitter);
                            if (s.vignette !== undefined) vignetteCheckbox.setValue(!!s.vignette);
                            if (s.vignette_strength !== undefined) vignetteStrengthSlider.setValue(parseFloat(s.vignette_strength));
                        } else {
                            lineHeightSlider.setValue(parseFloat(getVal("line_height", 1)));
                            opacitySlider.setValue(parseFloat(getVal("blend_opacity", 50.0)));
                            blendModeCombo.setValue(getVal("blend_mode", "normal"));
                            colorPicker.setValue(getVal("line_color", "#000000"));
                            noiseStrengthSlider.setValue(parseFloat(getVal("noise_strength", 0.0)));
                            noiseTypeCombo.setValue(getVal("noise_type", "monochrome"));
                            noiseAfterBlendCheckbox.setValue(getVal("noise_after_blend", true) === true || getVal("noise_after_blend", true) === "true");
                            jitterCheckbox.setValue(getVal("jitter", false) === true || getVal("jitter", false) === "true");
                            vignetteCheckbox.setValue(getVal("vignette", false) === true || getVal("vignette", false) === "true");
                            vignetteStrengthSlider.setValue(parseFloat(getVal("vignette_strength", 50.0)));
                        }
                    };

                } catch (e) {
                    console.error("[Scanline] onNodeCreated error:", e);
                }

                return result;
            };
        }
    }
});