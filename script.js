// ── Title woven from strings (same idea as the generator) ───────
(function titleStringArt() {
    const canvas = document.getElementById('titleCanvas');
    if (!canvas) return;

    const W = 1000, H = 120;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Render the title text into an offscreen mask
    const mask = document.createElement('canvas');
    mask.width = W; mask.height = H;
    const mctx = mask.getContext('2d');
    mctx.fillStyle = '#fff';
    mctx.fillRect(0, 0, W, H);
    mctx.fillStyle = '#000';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';

    const text = 'String Art Generator';
    let fontSize = 86;
    const setFont = () => { mctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`; };
    setFont();
    while (mctx.measureText(text).width > W - 60 && fontSize > 12) {
        fontSize -= 2; setFont();
    }
    mctx.fillText(text, W / 2, H / 2 + 2);

    // Collect dark (ink) pixels and a fast lookup mask
    const data = mctx.getImageData(0, 0, W, H).data;
    const isDark = new Uint8Array(W * H);
    const darkPixels = [];
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            if (data[(y * W + x) * 4] < 128) {
                isDark[y * W + x] = 1;
                darkPixels.push(x, y);
            }
        }
    }
    const darkCount = darkPixels.length / 2;
    if (darkCount === 0) return;

    // Label each letter as a connected component (8-connectivity) so threads
    // never bridge two different letters.
    const label = new Int32Array(W * H).fill(-1);
    const comps = [];
    const stack = [];
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const p = y * W + x;
            if (!isDark[p] || label[p] !== -1) continue;
            const list = [];
            const id = comps.length;
            label[p] = id;
            stack.push(p);
            while (stack.length) {
                const q = stack.pop();
                const qx = q % W, qy = (q / W) | 0;
                list.push(qx, qy);
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (!dx && !dy) continue;
                        const nx = qx + dx, ny = qy + dy;
                        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                        const np = ny * W + nx;
                        if (isDark[np] && label[np] === -1) {
                            label[np] = id;
                            stack.push(np);
                        }
                    }
                }
            }
            comps.push(list);
        }
    }

    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, '#667eea');
    grad.addColorStop(1, '#764ba2');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55;

    const MIN_LEN = 6, MAX_LEN = 90;
    const TOTAL = 1800, STEP = 24, HOLD = 800;

    // A thread is valid only if EVERY sampled point lies on the ink. Densely
    // sampled + zero tolerance keeps threads strictly inside each stroke, so
    // curves and counters (S, g, G, e, a) stay crisp instead of getting bridged.
    function lineInside(x0, y0, x1, y1) {
        const len = Math.hypot(x1 - x0, y1 - y0);
        const N = Math.max(3, Math.ceil(len / 4));
        for (let k = 0; k <= N; k++) {
            const t = k / N;
            const x = Math.round(x0 + (x1 - x0) * t);
            const y = Math.round(y0 + (y1 - y0) * t);
            if (x < 0 || x >= W || y < 0 || y >= H || !isDark[y * W + x]) return false;
        }
        return true;
    }

    function pickLine() {
        for (let tries = 0; tries < 48; tries++) {
            // First endpoint anywhere on the ink (weights letters by area)
            const a = (Math.random() * darkCount) | 0;
            const x0 = darkPixels[a * 2], y0 = darkPixels[a * 2 + 1];
            // Second endpoint must come from the SAME letter
            const list = comps[label[y0 * W + x0]];
            const n = list.length / 2;
            const b = (Math.random() * n) | 0;
            const x1 = list[b * 2], y1 = list[b * 2 + 1];
            const len = Math.hypot(x1 - x0, y1 - y0);
            if (len < MIN_LEN || len > MAX_LEN) continue;
            if (!lineInside(x0, y0, x1, y1)) continue;
            return [x0, y0, x1, y1];
        }
        return null;
    }

    // Pre-build the ordered thread list once so we can play it forward & back.
    const segments = [];
    for (let guard = 0; segments.length < TOTAL && guard < TOTAL * 60; guard++) {
        const L = pickLine();
        if (L) segments.push(L);
    }
    const COUNT = segments.length;

    function render(n) {
        ctx.clearRect(0, 0, W, H);
        for (let i = 0; i < n; i++) {
            const s = segments[i];
            ctx.beginPath();
            ctx.moveTo(s[0], s[1]);
            ctx.lineTo(s[2], s[3]);
            ctx.stroke();
        }
    }

    // Boomerang: weave in, pause, un-weave, pause, repeat.
    let count = 0, dir = 1, holdUntil = 0;

    function frame(now) {
        if (now >= holdUntil) {
            count += dir * STEP;
            if (count >= COUNT) { count = COUNT; dir = -1; holdUntil = now + HOLD; }
            else if (count <= 0) { count = 0; dir = 1; holdUntil = now + HOLD; }
            render(count | 0);
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();

class StringArtGenerator {
    constructor(canvasElement) {
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d');
        this.imageData = null;
        this.pins = [];
        this.sequence = [];
        this.residual = null;
        this.lineCache = new Map();
        this._currentPin = 0;
        this._targetLines = 0;
        this._reduction = 50;
    }

    loadImage(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    // Render to an offscreen canvas so the result canvas (and its
                    // pins) are never touched while loading the image.
                    const size = Math.min(img.width, img.height);
                    const x = (img.width - size) / 2;
                    const y = (img.height - size) / 2;

                    const off = document.createElement('canvas');
                    off.width = 500;
                    off.height = 500;
                    const octx = off.getContext('2d');
                    octx.drawImage(img, x, y, size, size, 0, 0, 500, 500);

                    const imageData = octx.getImageData(0, 0, 500, 500);
                    this.imageData = this.convertToGrayscale(imageData);
                    resolve();
                };
                img.onerror = reject;
                img.src = e.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    convertToGrayscale(imageData) {
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
            const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
            data[i] = gray;
            data[i + 1] = gray;
            data[i + 2] = gray;
        }
        return imageData;
    }

    generatePins(count) {
        this.pins = [];
        const centerX = 250;
        const centerY = 250;
        const radius = 230;

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const x = Math.round(centerX + Math.cos(angle) * radius);
            const y = Math.round(centerY + Math.sin(angle) * radius);
            this.pins.push({ x, y, index: i });
        }
    }

    getPixelsOnLine(x0, y0, x1, y1) {
        const pixels = [];
        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;
        let x = x0, y = y0;

        while (true) {
            if (x >= 0 && x < 500 && y >= 0 && y < 500) {
                pixels.push(y * 500 + x);
            }
            if (x === x1 && y === y1) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx)  { err += dx; y += sy; }
        }

        return pixels;
    }

    // Cached pixel indices for the line between two pins
    getLinePixels(i, j) {
        const a = i < j ? i : j;
        const b = i < j ? j : i;
        const key = a * this.pins.length + b;
        let pixels = this.lineCache.get(key);
        if (!pixels) {
            const list = this.getPixelsOnLine(
                this.pins[a].x, this.pins[a].y,
                this.pins[b].x, this.pins[b].y
            );
            pixels = Int32Array.from(list);
            this.lineCache.set(key, pixels);
        }
        return pixels;
    }

    initGenerate(numPins, numLines) {
        if (!this.imageData) throw new Error('No image loaded');
        this.generatePins(numPins);
        this.lineCache.clear();
        this.sequence = [];
        this._currentPin = 0;
        this._targetLines = numLines;
        // Skip near-neighbour pins: short lines hug the rim and add noise.
        const minDist = 60;
        this._minDistSq = minDist * minDist;

        // Working residual image: grayscale value per pixel (0 = black, 255 = white).
        // Threads "consume" darkness here so dark areas can attract many overlapping lines.
        const total = 500 * 500;
        this.residual = new Float32Array(total);
        const data = this.imageData.data;
        for (let p = 0; p < total; p++) {
            this.residual[p] = data[p * 4];
        }
    }

    generateNextLine() {
        if (this.sequence.length >= this._targetLines) return false;

        const cp = this._currentPin;
        const cpx = this.pins[cp].x, cpy = this.pins[cp].y;
        let bestPin = -1;
        let bestScore = 0;

        for (let i = 0; i < this.pins.length; i++) {
            if (i === cp) continue;
            // Reject too-short chords (they cluster on the rim, not the image).
            const dx = this.pins[i].x - cpx, dy = this.pins[i].y - cpy;
            if (dx * dx + dy * dy < this._minDistSq) continue;

            const pixels = this.getLinePixels(cp, i);
            let sum = 0;
            for (let k = 0; k < pixels.length; k++) {
                sum += 255 - this.residual[pixels[k]];
            }
            // Average darkness, not total: pick the DARKEST line, not the longest.
            const score = sum / pixels.length;
            if (score > bestScore) { bestScore = score; bestPin = i; }
        }

        if (bestPin === -1) return false;

        // Lighten the residual along the chosen line so this darkness isn't reused fully.
        const pixels = this.getLinePixels(cp, bestPin);
        for (let k = 0; k < pixels.length; k++) {
            const idx = pixels[k];
            const v = this.residual[idx] + this._reduction;
            this.residual[idx] = v > 255 ? 255 : v;
        }

        this.sequence.push({ from: cp, to: bestPin });
        this._currentPin = bestPin;
        return true;
    }

    drawBackground() {
        this.ctx.clearRect(0, 0, 500, 500);
        this.ctx.fillStyle = '#f5f5f5';
        this.ctx.fillRect(0, 0, 500, 500);
    }

    drawPins() {
        this.ctx.fillStyle = '#333';
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = .5;
        for (const pin of this.pins) {
            this.ctx.beginPath();
            this.ctx.arc(pin.x, pin.y, 4, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.stroke();
        }
    }

    // Draw just the pin ring — used whenever there is no string art yet.
    showPins(numPins) {
        this.canvas.width = 500;
        this.canvas.height = 500;
        if (numPins != null) this.generatePins(numPins);
        this.drawBackground();
        this.drawPins();
    }

    drawPreview(lineWeight) {
        this.drawBackground();

        this.ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        this.ctx.lineWidth = lineWeight;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        for (const line of this.sequence) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.pins[line.from].x, this.pins[line.from].y);
            this.ctx.lineTo(this.pins[line.to].x, this.pins[line.to].y);
            this.ctx.stroke();
        }

        this.drawPins();
    }

    getThreadLength() {
        let total = 0;
        for (const line of this.sequence) {
            const p1 = this.pins[line.from];
            const p2 = this.pins[line.to];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            total += Math.sqrt(dx * dx + dy * dy);
        }
        return Math.round(total);
    }

    getSequenceText(diamCm) {
        let text = 'PIN SEQUENCE FOR STRING ART\n';
        text += '=============================\n\n';
        if (this.sourceFileName) text += `Source Image: ${this.sourceFileName}\n`;
        text += `Total Pins: ${this.pins.length}\n`;
        text += `Total Lines: ${this.sequence.length}\n`;
        const ratio = Math.round(this.getThreadLength() / 460);
        if (diamCm != null) {
            text += `Total Thread Length: ${(ratio * diamCm / 100).toFixed(1)} m  (board diameter: ${diamCm} cm)\n\n`;
        } else {
            text += `Total Thread Length: ${ratio}× diameter\n\n`;
        }
        text += 'Follow this sequence to create your string art:\n\n';
        for (let i = 0; i < this.sequence.length; i++) {
            const line = this.sequence[i];
            text += `Line ${i + 1}: Pin ${line.from} → Pin ${line.to}\n`;
        }
        return text;
    }
}

// UI
const generator = new StringArtGenerator(document.getElementById('canvas'));
const imageInput = document.getElementById('imageInput');
const pinsInput = document.getElementById('pinsInput');
const linesInput = document.getElementById('linesInput');
const generateBtn = document.getElementById('generateBtn');
const downloadBtn = document.getElementById('downloadBtn');
const showSequenceBtn = document.getElementById('showSequenceBtn');
const generationProgress = document.getElementById('generationProgress');
const errorElement = document.getElementById('error');
const progressElement = document.getElementById('progress');
const previewCanvas = document.getElementById('previewCanvas');
const previewWrapper = document.getElementById('previewWrapper');
const imagePreviewSection = document.getElementById('imagePreviewSection');

// Crop state
let cropState = {
    offsetX: 0, offsetY: 0, zoom: 1,
    isDragging: false, dragStartX: 0, dragStartY: 0,
    originalImage: null
};

function applyCropToGenerator() {
    if (!cropState.originalImage) return;

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 500;
    tempCanvas.height = 500;
    const tempCtx = tempCanvas.getContext('2d');

    tempCtx.fillStyle = '#ffffff';
    tempCtx.fillRect(0, 0, 500, 500);

    const scale = 500 / 400;
    const drawWidth  = cropState.originalImage.width  * cropState.zoom * scale;
    const drawHeight = cropState.originalImage.height * cropState.zoom * scale;
    const drawX = 250 - drawWidth  / 2 + cropState.offsetX * scale;
    const drawY = 250 - drawHeight / 2 + cropState.offsetY * scale;

    tempCtx.save();
    tempCtx.beginPath();
    tempCtx.arc(250, 250, 237.5, 0, Math.PI * 2);
    tempCtx.clip();
    tempCtx.drawImage(cropState.originalImage, drawX, drawY, drawWidth, drawHeight);
    tempCtx.restore();

    const imageData = tempCtx.getImageData(0, 0, 500, 500);
    generator.imageData = generator.convertToGrayscale(imageData);
}

imageInput.addEventListener('change', async (e) => {
    errorElement.classList.remove('show');
    try {
        if (e.target.files.length > 0) {
            const file = e.target.files[0];
            progressElement.classList.add('show');
            progressElement.textContent = 'Loading image…';
            await generator.loadImage(file);
            generator.sourceFileName = file.name;
            displayImagePreview(file);
            generateBtn.disabled = false;
            progressElement.classList.remove('show');
        }
    } catch (error) {
        showError('Failed to load image: ' + error.message);
        imageInput.value = '';
    }
});

function displayImagePreview(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            cropState.originalImage = img;
            cropState.offsetX = 0;
            cropState.offsetY = 0;
            cropState.zoom = 1;
            previewCanvas.width = 400;
            previewCanvas.height = 400;
            drawCropPreview();
            imagePreviewSection.classList.add('show');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function drawCropPreview() {
    const ctx = previewCanvas.getContext('2d');
    const img = cropState.originalImage;

    ctx.clearRect(0, 0, 400, 400);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, 400, 400);

    const drawWidth  = img.width  * cropState.zoom;
    const drawHeight = img.height * cropState.zoom;
    const drawX = 200 - drawWidth  / 2 + cropState.offsetX;
    const drawY = 200 - drawHeight / 2 + cropState.offsetY;

    // Blurred image as background (visible outside circle)
    ctx.filter = 'blur(10px)';
    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
    ctx.filter = 'none';

    // Crisp image clipped to circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(200, 200, 190, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
    ctx.restore();

    // Single blue circle
    ctx.strokeStyle = 'rgba(102, 126, 234, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(200, 200, 190, 0, Math.PI * 2);
    ctx.stroke();
}

previewWrapper.addEventListener('mousedown', (e) => {
    if (!cropState.originalImage) return;
    cropState.isDragging = true;
    cropState.dragStartX = e.clientX;
    cropState.dragStartY = e.clientY;
    previewWrapper.classList.add('dragging');
});

document.addEventListener('mousemove', (e) => {
    if (!cropState.isDragging) return;
    cropState.offsetX += (e.clientX - cropState.dragStartX) * 0.5;
    cropState.offsetY += (e.clientY - cropState.dragStartY) * 0.5;
    cropState.dragStartX = e.clientX;
    cropState.dragStartY = e.clientY;
    drawCropPreview();
});

document.addEventListener('mouseup', () => {
    cropState.isDragging = false;
    previewWrapper.classList.remove('dragging');
});

previewWrapper.addEventListener('wheel', (e) => {
    if (!cropState.originalImage) return;
    e.preventDefault();
    cropState.zoom += (e.deltaY > 0 ? -0.1 : 0.1);
    cropState.zoom = Math.max(0.1, Math.min(3, cropState.zoom));
    drawCropPreview();
}, { passive: false });

function getInputValue(input, defaultValue) {
    const value = input.value.trim();
    if (!value) return defaultValue;
    return parseInt(value) || defaultValue;
}

pinsInput.addEventListener('input', (e) => {
    if (e.target.value && e.target.value > 499) e.target.value = 499;
    // Refresh the pin ring; any previous result is now stale.
    generator.sequence = [];
    downloadBtn.disabled = true;
    showSequenceBtn.disabled = true;
    generationProgress.textContent = '';
    generator.showPins(getInputValue(pinsInput, 200));
});

linesInput.addEventListener('input', (e) => {
    if (e.target.value && e.target.value > 9999) e.target.value = 9999;
});

generateBtn.addEventListener('click', async () => {
    errorElement.classList.remove('show');
    try {
        applyCropToGenerator();

        generateBtn.disabled = true;
        downloadBtn.disabled = true;
        generationProgress.textContent = 'Starting…';

        const numPins  = getInputValue(pinsInput, 200);
        const numLines = getInputValue(linesInput, 1700);
        const lineWeight = 0.5;

        generator.initGenerate(numPins, numLines);

        // Background + pins first; the weave is drawn on top, pins stay visible.
        generator.drawBackground();
        generator.drawPins();
        generator.ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        generator.ctx.lineWidth = lineWeight;
        generator.ctx.lineCap = 'round';
        generator.ctx.lineJoin = 'round';

        const CHUNK = 10;
        let lastDrawnIndex = 0;

        while (generator.sequence.length < numLines) {
            let added = 0;
            for (let i = 0; i < CHUNK; i++) {
                if (!generator.generateNextLine()) break;
                added++;
            }
            if (added === 0) break;

            // Incrementally draw only the new lines
            for (let i = lastDrawnIndex; i < generator.sequence.length; i++) {
                const seg = generator.sequence[i];
                generator.ctx.beginPath();
                generator.ctx.moveTo(generator.pins[seg.from].x, generator.pins[seg.from].y);
                generator.ctx.lineTo(generator.pins[seg.to].x,   generator.pins[seg.to].y);
                generator.ctx.stroke();
            }
            lastDrawnIndex = generator.sequence.length;

            const _ratio = Math.round(generator.getThreadLength() / 460);
            const _tstr = boardDiameterCm != null
                ? `${(_ratio * boardDiameterCm / 100).toFixed(1)} m`
                : `${_ratio}× diameter`;
            generationProgress.textContent =
                `Generating… ${generator.sequence.length} / ${numLines} lines · ${_tstr}`;

            await new Promise(r => setTimeout(r, 0));
        }

        // Final draw adds the pin dots
        generator.drawPreview(lineWeight);
        updateThreadDisplays(generator.sequence.length);
        downloadBtn.disabled = false;
        showSequenceBtn.disabled = false;
        generateBtn.disabled = false;

    } catch (error) {
        showError('Generation failed: ' + error.message);
        console.error(error);
        generateBtn.disabled = false;
        generationProgress.textContent = '';
    }
});

downloadBtn.addEventListener('click', () => {
    const text = generator.getSequenceText(boardDiameterCm);
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'string_art_sequence.txt';
    a.click();
    URL.revokeObjectURL(url);
});

function showError(message) {
    errorElement.textContent = message;
    errorElement.classList.add('show');
}

// ── Diameter state & helpers ────────────────────────────────────
let boardDiameterCm = null;

function threadLengthHTML(rawPx, clickable = true) {
    const ratio = Math.round(rawPx / 460);
    if (boardDiameterCm != null) {
        const m = (ratio * boardDiameterCm / 100).toFixed(1);
        if (clickable) {
            return `${m} m <span class="diam-edit" title="Change board diameter">Ø ${boardDiameterCm} cm</span>`;
        }
        return `${m} m`;
    }
    if (clickable) {
        return `${ratio}× <span class="diam-edit" title="Click to enter board diameter in cm">diameter</span>`;
    }
    return `${ratio}× diameter`;
}

function updateThreadDisplays(lineCount) {
    const count = lineCount !== undefined ? lineCount : generator.sequence.length;
    generationProgress.innerHTML =
        `Done — ${count} lines · ${threadLengthHTML(generator.getThreadLength())}`;
    if (seqOverlay.classList.contains('show')) renderSeqDetails();
}

// ── Sequence Modal ──────────────────────────────────────────────
const seqOverlay     = document.getElementById('seqOverlay');
const seqCloseBtn    = document.getElementById('seqCloseBtn');
const seqDetails     = document.getElementById('seqDetails');
const seqCardPrev    = document.getElementById('seqCardPrev');
const seqCardCurrent = document.getElementById('seqCardCurrent');
const seqCardNext    = document.getElementById('seqCardNext');
const seqPrevBtn     = document.getElementById('seqPrevBtn');
const seqNextBtn     = document.getElementById('seqNextBtn');

let seqStep = 0;

function renderSeqDetails() {
    const file = generator.sourceFileName || '—';
    seqDetails.innerHTML =
        `<span><strong>Source:</strong> ${file}</span>` +
        `<span><strong>Pins:</strong> ${generator.pins.length}</span>` +
        `<span><strong>Lines:</strong> ${generator.sequence.length}</span>` +
        `<span><strong>Thread:</strong> ${threadLengthHTML(generator.getThreadLength(), false)}</span>`;
}

function renderSequenceStep(step) {
    const seq = generator.sequence;
    const total = seq.length;
    seqStep = Math.max(0, Math.min(step, total - 1));

    function cardHTML(index) {
        if (index < 0 || index >= total) return null;
        const s = seq[index];
        return `<div class="seq-step-label">Step ${index + 1} of ${total}</div>
                <div class="seq-pins">${s.from} &rarr; ${s.to}</div>`;
    }

    const prevHTML = cardHTML(seqStep - 1);
    if (prevHTML) {
        seqCardPrev.innerHTML = prevHTML;
        seqCardPrev.classList.remove('seq-card--empty');
    } else {
        seqCardPrev.innerHTML = '';
        seqCardPrev.classList.add('seq-card--empty');
    }

    seqCardCurrent.innerHTML = cardHTML(seqStep);

    const nextHTML = cardHTML(seqStep + 1);
    if (nextHTML) {
        seqCardNext.innerHTML = nextHTML;
        seqCardNext.classList.remove('seq-card--empty');
    } else {
        seqCardNext.innerHTML = '';
        seqCardNext.classList.add('seq-card--empty');
    }

    seqPrevBtn.disabled = seqStep === 0;
    seqNextBtn.disabled = seqStep === total - 1;
}

function openSequenceModal() {
    renderSeqDetails();
    renderSequenceStep(seqStep);
    seqOverlay.classList.add('show');
}

function closeSequenceModal() {
    seqOverlay.classList.remove('show');
}

function navigateSequence(delta) {
    renderSequenceStep(seqStep + delta);
}

showSequenceBtn.addEventListener('click', openSequenceModal);
seqCloseBtn.addEventListener('click', closeSequenceModal);
seqOverlay.addEventListener('click', (e) => { if (e.target === seqOverlay) closeSequenceModal(); });
seqPrevBtn.addEventListener('click', () => navigateSequence(-1));
seqNextBtn.addEventListener('click', () => navigateSequence(1));

document.addEventListener('keydown', (e) => {
    if (diamPopover.classList.contains('show')) return;
    if (!seqOverlay.classList.contains('show')) return;
    if (e.key === 'Escape')     closeSequenceModal();
    if (e.key === 'ArrowLeft')  navigateSequence(-1);
    if (e.key === 'ArrowRight') navigateSequence(1);
});

// ── Diameter popover ────────────────────────────────────────────
const diamPopover = document.getElementById('diamPopover');
const diamInput   = document.getElementById('diamInput');
const diamConfirm = document.getElementById('diamConfirm');

function showDiamPopover(anchor) {
    const rect = anchor.getBoundingClientRect();
    diamInput.value = boardDiameterCm != null ? boardDiameterCm : '';
    diamPopover.style.top  = (rect.bottom + 8) + 'px';
    diamPopover.style.left = Math.min(rect.left, window.innerWidth - 220) + 'px';
    diamPopover.classList.add('show');
    diamInput.focus();
    diamInput.select();
}

function hideDiamPopover() {
    diamPopover.classList.remove('show');
}

function applyDiameter() {
    const val = parseFloat(diamInput.value);
    boardDiameterCm = val > 0 ? val : null;
    hideDiamPopover();
    if (generator.sequence.length > 0) updateThreadDisplays();
}

document.addEventListener('click', (e) => {
    if (e.target.classList.contains('diam-edit')) {
        showDiamPopover(e.target);
        return;
    }
    if (!diamPopover.contains(e.target)) hideDiamPopover();
});

diamConfirm.addEventListener('click', applyDiameter);

diamInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter')  applyDiameter();
    if (e.key === 'Escape') hideDiamPopover();
});

// ── Show the pin ring straight away (and keep it persistent) ────
generator.showPins(getInputValue(pinsInput, 200));
