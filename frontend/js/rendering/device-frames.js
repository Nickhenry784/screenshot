(function () {
    const PRESET_MANIFEST_URL = 'frontend/config/device-frame-presets.json';
    const fallbackPresets = [
        { framePresetId: 'none', label: 'No Device Frame', src: null, thumbStyle: 'none' },
        { framePresetId: 'iphone15pro180', label: 'iPhone 15 Pro', src: 'img/iphone15pro180.png', thumbSrc: 'img/iphone15pro180.png', autoDetectScreenRect: true }
    ];

    let presets = fallbackPresets.map(normalizePreset);
    const presetCache = new Map();
    let onLoadCallback = null;
    let preloadPromise = null;
    let currentSelectedPresetId = 'none';

    function getFrameMetrics(placement, framePreset) {
        const screenRect = framePreset?.screenRect;
        if (!placement || !screenRect) return null;

        const frameWidth = placement.width / screenRect.width;
        const frameHeight = placement.height / screenRect.height;
        const frameX = placement.x - frameWidth * screenRect.x;
        const frameY = placement.y - frameHeight * screenRect.y;
        const centerX = frameX + frameWidth / 2;
        const centerY = frameY + frameHeight / 2;
        const screenRadius = Math.max(0, (screenRect.radius || 0) * frameWidth);
        const screenArea = {
            x: frameX + frameWidth * screenRect.x,
            y: frameY + frameHeight * screenRect.y,
            width: frameWidth * screenRect.width,
            height: frameHeight * screenRect.height,
            radius: screenRadius
        };

        return {
            screenRect,
            frameX,
            frameY,
            frameWidth,
            frameHeight,
            centerX,
            centerY,
            screenRadius,
            screenArea
        };
    }

    function getFrameContentImagePlacement(img, screenArea, frameContent) {
        const content = frameContent || {};
        const fit = content.fit === 'contain' ? 'contain' : 'cover';
        const userScale = Math.max(0.1, (content.scale || 100) / 100);
        const baseScale = fit === 'contain'
            ? Math.min(screenArea.width / img.width, screenArea.height / img.height)
            : Math.max(screenArea.width / img.width, screenArea.height / img.height);
        const finalScale = baseScale * userScale;
        const drawWidth = img.width * finalScale;
        const drawHeight = img.height * finalScale;
        const offsetX = (content.offsetX || 0) * 0.01 * screenArea.width;
        const offsetY = (content.offsetY || 0) * 0.01 * screenArea.height;

        return {
            x: screenArea.x + (screenArea.width - drawWidth) / 2 + offsetX,
            y: screenArea.y + (screenArea.height - drawHeight) / 2 + offsetY,
            width: drawWidth,
            height: drawHeight
        };
    }

    function normalizePreset(preset) {
        const framePresetId = preset?.framePresetId || preset?.id || 'none';
        return {
            ...preset,
            framePresetId,
            label: preset?.label || framePresetId,
            src: preset?.src || null,
            thumbSrc: preset?.thumbSrc || preset?.src || null,
            thumbStyle: preset?.thumbStyle || (framePresetId === 'none' ? 'none' : 'image'),
            autoDetectScreenRect: preset?.autoDetectScreenRect !== false
        };
    }

    function detectDeviceFrameScreenRect(image) {
        const canvasEl = document.createElement('canvas');
        canvasEl.width = image.naturalWidth || image.width;
        canvasEl.height = image.naturalHeight || image.height;
        const context = canvasEl.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);

        const { data, width, height } = context.getImageData(0, 0, canvasEl.width, canvasEl.height);
        let minX = width;
        let maxX = -1;
        let minY = height;
        let maxY = -1;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = (y * width + x) * 4;
                const alpha = data[idx + 3];
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];

                if (alpha > 220 && r < 12 && g < 12 && b < 12) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }

        if (maxX < minX || maxY < minY) {
            return { x: 0.03, y: 0.03, width: 0.94, height: 0.94, radius: 0.05 };
        }

        return {
            x: minX / width,
            y: minY / height,
            width: (maxX - minX + 1) / width,
            height: (maxY - minY + 1) / height,
            radius: 0.05
        };
    }

    function buildDeviceFrameOverlay(image, screenRect) {
        const canvasEl = document.createElement('canvas');
        canvasEl.width = image.naturalWidth || image.width;
        canvasEl.height = image.naturalHeight || image.height;
        const context = canvasEl.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);

        if (screenRect && typeof screenRect.x === 'number' && typeof screenRect.y === 'number' &&
            typeof screenRect.width === 'number' && typeof screenRect.height === 'number') {
            const clearX = screenRect.x * canvasEl.width;
            const clearY = screenRect.y * canvasEl.height;
            const clearWidth = screenRect.width * canvasEl.width;
            const clearHeight = screenRect.height * canvasEl.height;
            const clearRadius = Math.max(0, (screenRect.radius || 0) * canvasEl.width);

            context.save();
            context.globalCompositeOperation = 'destination-out';
            context.beginPath();
            context.roundRect(clearX, clearY, clearWidth, clearHeight, clearRadius);
            context.fill();
            context.restore();
            return canvasEl;
        }

        const imageData = context.getImageData(0, 0, canvasEl.width, canvasEl.height);
        const { data } = imageData;

        for (let i = 0; i < data.length; i += 4) {
            const alpha = data[i + 3];
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            if (alpha > 220 && r < 18 && g < 18 && b < 18) {
                data[i + 3] = 0;
            }
        }

        context.putImageData(imageData, 0, 0);
        return canvasEl;
    }

    function getNoFrameThumbMarkup() {
        return `
            <div class="device-frame-thumb none">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="8" />
                    <path d="M6 6l12 12" />
                </svg>
            </div>
        `;
    }

    function getPresetThumbMarkup(preset) {
        if (preset.thumbStyle === 'none' || !preset.thumbSrc) {
            return getNoFrameThumbMarkup();
        }

        return `
            <div class="device-frame-thumb">
                <img src="${preset.thumbSrc}" alt="" />
            </div>
        `;
    }

    function renderPresetOptions() {
        const container = document.getElementById('device-frame-options');
        if (!container) return;

        container.innerHTML = presets.map((preset) => `
            <button
                class="device-frame-option"
                data-frame-preset-id="${preset.framePresetId}"
                type="button"
            >
                ${getPresetThumbMarkup(preset)}
                <span>${preset.label}</span>
            </button>
        `).join('');

        updateDropdownUI(currentSelectedPresetId);
    }

    async function loadPresetManifest() {
        try {
            const response = await fetch(PRESET_MANIFEST_URL, { cache: 'no-cache' });
            if (!response.ok) {
                throw new Error(`Failed to load preset manifest: ${response.status}`);
            }

            const payload = await response.json();
            const manifestPresets = Array.isArray(payload) ? payload : payload?.presets;
            if (Array.isArray(manifestPresets) && manifestPresets.length > 0) {
                presets = manifestPresets.map(normalizePreset);
            } else {
                presets = fallbackPresets.map(normalizePreset);
            }
        } catch (error) {
            console.warn('Using fallback device frame presets.', error);
            presets = fallbackPresets.map(normalizePreset);
        }

        renderPresetOptions();
    }

    function loadImage(src) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = src;
        });
    }

    async function cachePresetAssets(preset) {
        if (!preset || preset.framePresetId === 'none') return;
        if (presetCache.has(preset.framePresetId)) return;

        const frameImageSrc = preset.src || preset.overlaySrc;
        if (!frameImageSrc) return;

        const frameImage = await loadImage(frameImageSrc);
        const overlayImageSrc = preset.overlaySrc || frameImageSrc;
        const resolvedScreenRect = preset.screenRect || (preset.autoDetectScreenRect ? detectDeviceFrameScreenRect(frameImage) : null);
        const overlayImage = overlayImageSrc === frameImageSrc
            ? buildDeviceFrameOverlay(frameImage, resolvedScreenRect)
            : await loadImage(overlayImageSrc);

        presetCache.set(preset.framePresetId, {
            ...preset,
            image: frameImage,
            overlay: overlayImage,
            screenRect: resolvedScreenRect
        });

        if (typeof onLoadCallback === 'function') onLoadCallback(preset.framePresetId);
    }

    function preload() {
        if (!preloadPromise) {
            preloadPromise = loadPresetManifest().then(() => Promise.all(
                presets.map((preset) => cachePresetAssets(preset).catch((error) => {
                    console.error('Failed to preload device frame preset:', preset.framePresetId, error);
                    return null;
                }))
            ));
        }

        return preloadPromise;
    }

    function setOnLoad(callback) {
        onLoadCallback = callback;
    }

    function getPreset(framePresetId) {
        return presets.find((preset) => preset.framePresetId === framePresetId) || presets[0] || normalizePreset(fallbackPresets[0]);
    }

    function getLoadedPreset(framePresetId) {
        return presetCache.get(framePresetId) || null;
    }

    function updateDropdownUI(selectedId = 'none') {
        currentSelectedPresetId = selectedId;

        const triggerLabel = document.querySelector('#device-frame-trigger span');
        if (triggerLabel) {
            triggerLabel.textContent = getPreset(selectedId).label;
        }

        document.querySelectorAll('.device-frame-option').forEach((option) => {
            option.classList.toggle('active', option.dataset.framePresetId === selectedId);
        });
    }

    function drawFramedScreenshotToContext(context, img, settings, placement, framePreset, applyTransform) {
        const frameImage = framePreset?.image;
        const frameOverlay = framePreset?.overlay || frameImage;
        const metrics = getFrameMetrics(placement, framePreset);
        if (!frameImage || !frameOverlay || !metrics) return false;

        const {
            frameX,
            frameY,
            frameWidth,
            frameHeight,
            centerX,
            centerY,
            screenArea
        } = metrics;
        const imagePlacement = getFrameContentImagePlacement(img, screenArea, settings.frameContent);

        context.save();
        applyTransform(context, centerX, centerY, settings);

        if (settings.shadow && settings.shadow.enabled) {
            const shadowOpacity = settings.shadow.opacity / 100;
            const shadowColor = settings.shadow.color + Math.round(shadowOpacity * 255).toString(16).padStart(2, '0');
            context.shadowColor = shadowColor;
            context.shadowBlur = settings.shadow.blur;
            context.shadowOffsetX = settings.shadow.x;
            context.shadowOffsetY = settings.shadow.y;
            context.drawImage(frameOverlay, frameX, frameY, frameWidth, frameHeight);
            context.shadowColor = 'transparent';
            context.shadowBlur = 0;
            context.shadowOffsetX = 0;
            context.shadowOffsetY = 0;
        }

        context.save();
        context.beginPath();
        context.roundRect(screenArea.x, screenArea.y, screenArea.width, screenArea.height, screenArea.radius);
        context.clip();
        context.drawImage(img, imagePlacement.x, imagePlacement.y, imagePlacement.width, imagePlacement.height);
        context.restore();

        context.drawImage(frameOverlay, frameX, frameY, frameWidth, frameHeight);
        context.restore();
        return true;
    }

    window.deviceFrameRenderer = {
        preload,
        setOnLoad,
        getPreset,
        getLoadedPreset,
        getFrameMetrics,
        updateDropdownUI,
        drawFramedScreenshotToContext
    };
})();
