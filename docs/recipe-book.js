(function () {
    const app = window.inventoryApp;
    const root = document.getElementById('recipeBook');
    if (!app || !root || typeof build !== 'function') {
        console.warn('Recipe book: inventory app or renderer is missing');
        return;
    }

    const CATEGORY_ORDER = ['equipment', 'building', 'misc', 'redstone'];
    const DEFAULT_NAMESPACE = 'minecraft';

    function normalizeItemId(id) {
        if (typeof id !== 'string') return id;
        const prefix = DEFAULT_NAMESPACE + ':';
        return id.startsWith(prefix) ? id.slice(prefix.length) : id;
    }

    function splitItemId(id) {
        const text = typeof id === 'string' ? id : '';
        const colon = text.indexOf(':');
        if (colon >= 0) {
            return { namespace: text.slice(0, colon), path: text.slice(colon + 1) };
        }
        return { namespace: DEFAULT_NAMESPACE, path: text };
    }
    const TABS = [
        { label: '搜索', icons: ['compass'], category: null },
        { label: '装备', icons: ['iron_axe', 'golden_sword'], category: 'equipment' },
        { label: '建筑方块', icons: ['bricks'], category: 'building' },
        { label: '杂项', icons: ['lava_bucket', 'apple'], category: 'misc' },
        { label: '红石', icons: ['redstone'], category: 'redstone' },
    ];
    const PAGE_SIZE = 20;
    const SLOT_MS = 1500;

    let recipes = [];
    let tags = new Map();
    let names = {};
    let allCollections = [];
    let collectionsByTab = [];
    let selectedTab = 0;
    let page = 0;
    let query = '';
    let filterCraftable = true;
    let visibleCollections = [];
    let totalPages = 1;
    let lastInventoryKey = '';
    let lastSlotIndex = -1;

    const tabs = [];
    const gridButtons = [];
    const iconTemplates = new Map();

    const search = document.createElement('input');
    search.className = 'recipe-search';
    search.type = 'search';
    search.placeholder = '搜索...';
    search.maxLength = 50;
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.setAttribute('aria-label', '搜索配方');

    const magnifier = document.createElement('div');
    magnifier.className = 'recipe-search-icon-hit';
    magnifier.style.cssText = 'position:absolute;left:8px;top:13px;width:17px;height:14px;cursor:text;z-index:2;';

    const filterButton = document.createElement('button');
    filterButton.type = 'button';
    filterButton.className = 'recipe-filter';
    filterButton.setAttribute('aria-label', '显示全部');
    filterButton.setAttribute('aria-pressed', 'false');

    const pageNumber = document.createElement('div');
    pageNumber.className = 'recipe-page-number';
    pageNumber.hidden = true;

    const previousButton = document.createElement('button');
    previousButton.type = 'button';
    previousButton.className = 'recipe-page-button previous';
    previousButton.hidden = true;
    previousButton.setAttribute('aria-label', '上一页');

    const nextButton = document.createElement('button');
    nextButton.type = 'button';
    nextButton.className = 'recipe-page-button next';
    nextButton.hidden = true;
    nextButton.setAttribute('aria-label', '下一页');

    const tooltip = document.createElement('div');
    tooltip.className = 'recipe-tooltip';
    tooltip.hidden = true;

    const bookFrame = document.querySelector('.recipe-book-frame');
    let bookOpen = true;

    const toggleButton = document.createElement('button');
    toggleButton.type = 'button';
    toggleButton.className = 'recipe-book-toggle';
    toggleButton.setAttribute('aria-label', '配方书');
    toggleButton.setAttribute('aria-pressed', 'true');
    toggleButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        playClickSound();
        setBookOpen(!bookOpen);
    });
    toggleButton.addEventListener('mouseenter', (event) => {
        showSimpleTooltip(bookOpen ? '关闭配方书' : '打开配方书', event);
    });
    toggleButton.addEventListener('mousemove', positionTooltip);
    toggleButton.addEventListener('mouseleave', hideTooltip);
    const guiElement = document.getElementById('craftingGui');
    if (guiElement) {
        guiElement.append(toggleButton);
    } else {
        document.body.append(toggleButton);
    }

    function setBookOpen(open) {
        bookOpen = open;
        if (bookFrame) bookFrame.hidden = !open;
        toggleButton.setAttribute('aria-pressed', String(open));
        if (!open) {
            closeRecipeOverlay();
            clearGhost();
            hideTooltip();
            search.blur();
        } else {
            renderRecipePage();
        }
    }

    const overlay = document.createElement('div');
    overlay.className = 'recipe-overlay';
    overlay.hidden = true;
    overlay.addEventListener('contextmenu', (event) => event.preventDefault());

    for (let i = 0; i < PAGE_SIZE; i++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'recipe-button';
        button.hidden = true;
        button.style.left = (11 + 25 * (i % 5)) + 'px';
        button.style.top = (31 + 25 * Math.floor(i / 5)) + 'px';
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (Date.now() - (button._touchHandledAt || 0) < 800) return;
            playClickSound();
            activateRecipe(button, event.shiftKey);
        });
        button.addEventListener('pointerdown', (event) => {
            if (event.button !== 2) return;
            event.preventDefault();
            event.stopPropagation();
            if (button._collection) openRecipeOverlay(button, button._collection);
        });
        button.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'touch') {
                if (event.pointerType === 'mouse') button._touchHandledAt = 0;
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            clearTimeout(button._touchTimer);
            button._touchLong = false;
            button._touchTimer = setTimeout(() => {
                button._touchLong = true;
                button._touchHandledAt = Date.now();
                if (button._collection) openRecipeOverlay(button, button._collection);
            }, TOUCH_LONG_PRESS_MS);
        });
        button.addEventListener('pointerup', (event) => {
            if (event.pointerType !== 'touch') return;
            clearTimeout(button._touchTimer);
            button._touchTimer = 0;
            if (button._touchLong) {
                button._touchLong = false;
                return;
            }
            button._touchHandledAt = Date.now();
            playClickSound();
            activateRecipe(button, false);
        });
        button.addEventListener('pointercancel', () => {
            clearTimeout(button._touchTimer);
            button._touchTimer = 0;
            button._touchLong = false;
        });
        button.addEventListener('mouseenter', (event) => showRecipeTooltip(button, event));
        button.addEventListener('mousemove', positionTooltip);
        button.addEventListener('mouseleave', hideTooltip);
        gridButtons.push(button);
        root.append(button);
    }

    for (let i = 0; i < TABS.length; i++) {
        const definition = TABS[i];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'recipe-tab';
        button.style.top = (3 + 27 * i) + 'px';
        button.setAttribute('aria-label', definition.label);
        button.addEventListener('click', (event) => {
            event.preventDefault();
            playClickSound();
            selectTab(i);
        });
        button.addEventListener('mouseenter', (event) => {
            showSimpleTooltip(definition.label, event);
        });
        button.addEventListener('mousemove', positionTooltip);
        button.addEventListener('mouseleave', hideTooltip);

        definition.icons.forEach((itemId, index) => {
            const icon = document.createElement('div');
            icon.className = 'recipe-tab-icon ' + (
                definition.icons.length > 1 ? (index === 0 ? 'left' : 'right') : 'single'
            );
            appendIcon(icon, itemId);
            button.append(icon);
        });
        tabs.push(button);
        root.append(button);
    }

    root.append(search, magnifier, filterButton, pageNumber, previousButton, nextButton, overlay);
    document.body.append(tooltip);

    const PONDER_HOLD_MS = 1000;
    const PONDER_DECAY_MS = 2000;
    const PONDER_BARS = 40;
    const TOUCH_LONG_PRESS_MS = 500;
    const PONDER_ACTIONS = {
        'elements-plus:steel_pipe': {
            type: 'url',
            url: 'https://baileovoyaa.github.io/Elements-Plus/',
        },
        clock: {
            type: 'clock',
        },
        compass: {
            type: 'compass',
        },
        campfire: {
            type: 'url',
            url: 'https://randommechanism.github.io/AdofaiStyleChinese',
        },
        chest: {
            type: 'creative',
        }
    };

    let hoveredPonderId = null;
    let hoveredPonderEnabled = false;
    let hoveredPonderNote = '';
    let hoveredPonderTouch = false;
    let touchMode = false;
    let touchHeldVisible = false;
    let touchHeldSignature = '';
    const ponder = {
        itemId: null,
        progress: 0,
        holdElapsed: 0,
        holding: false,
        completed: false,
        raf: 0,
        last: 0,
    };

    const clockModal = document.createElement('div');
    clockModal.className = 'ponder-clock-modal';
    clockModal.hidden = true;
    clockModal.innerHTML = `
        <div class="ponder-clock-panel">
            <div class="ponder-clock-face" role="img" aria-label="当前时间的时钟"></div>
            <div class="ponder-clock-label">当前系统时间</div>
            <div class="ponder-clock-time"></div>
            <div class="ponder-clock-hint">按 Esc 或点击屏幕关闭</div>
        </div>
    `;
    document.body.append(clockModal);
    let clockModalTimer = 0;
    let clockModalCloseTimer = 0;
    const CLOCK_MODAL_ANIM_MS = 360;

    function isPonderable(itemId) {
        return Object.prototype.hasOwnProperty.call(PONDER_ACTIONS, normalizeItemId(itemId));
    }

    function setHoveredPonder(itemId, enabled = true, note = '', touch = false) {
        const nextId = itemId && isPonderable(itemId) ? normalizeItemId(itemId) : null;
        const nextEnabled = Boolean(nextId && enabled);
        const nextNote = nextId && !nextEnabled ? note : '';
        const nextTouch = Boolean(nextEnabled && touch);
        if (hoveredPonderId === nextId
            && hoveredPonderEnabled === nextEnabled
            && hoveredPonderNote === nextNote
            && hoveredPonderTouch === nextTouch) {
            return;
        }
        hoveredPonderId = nextId;
        hoveredPonderEnabled = nextEnabled;
        hoveredPonderNote = nextNote;
        hoveredPonderTouch = nextTouch;
        resetPonder();
    }

    function ponderBorderColor(progress) {
        const dark = [45, 10, 99];
        const blue = [63, 132, 255];
        const white = [255, 255, 255];
        const t = Math.max(0, Math.min(1, progress));
        const from = t < 0.72 ? dark : blue;
        const to = t < 0.72 ? blue : white;
        const k = t < 0.72 ? t / 0.72 : (t - 0.72) / 0.28;
        const mix = from.map((value, index) => Math.round(value + (to[index] - value) * k));
        return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
    }

    function updatePonderUI() {
        const progressEl = tooltip.querySelector('.ponder-progress');
        if (progressEl) {
            progressEl.hidden = !(ponder.holding || ponder.progress > 0);
            const filled = Math.round(ponder.progress * PONDER_BARS);
            Array.from(progressEl.children).forEach((bar, index) => {
                bar.classList.toggle('filled', index < filled);
            });
        }
        const active = hoveredPonderEnabled && (ponder.holding || ponder.progress > 0);
        tooltip.classList.toggle('ponder-active', active);
        tooltip.style.borderColor = active ? ponderBorderColor(ponder.progress) : '';
    }

    function appendPonderUI() {
        if (!hoveredPonderId) return;
        const hintText = hoveredPonderEnabled
            ? (hoveredPonderTouch ? '按住提示框开始思索' : '按住 [W] 开始思索')
            : hoveredPonderNote;
        if (!hintText) return;
        const hint = document.createElement('div');
        hint.className = 'ponder-hint';
        appendShadowedText(hint, hintText);
        tooltip.append(hint);
        if (!hoveredPonderEnabled) return;
        const progress = document.createElement('div');
        progress.className = 'ponder-progress';
        progress.hidden = true;
        for (let i = 0; i < PONDER_BARS; i++) {
            progress.append(document.createElement('span'));
        }
        tooltip.append(progress);
    }

    function resetPonder() {
        if (ponder.raf) {
            cancelAnimationFrame(ponder.raf);
            ponder.raf = 0;
        }
        ponder.itemId = null;
        ponder.progress = 0;
        ponder.holdElapsed = 0;
        ponder.holding = false;
        ponder.completed = false;
        tooltip.classList.remove('ponder-active');
        tooltip.style.borderColor = '';
        const progressEl = tooltip.querySelector('.ponder-progress');
        if (progressEl) progressEl.hidden = true;
    }

    function startPonderLoop() {
        if (ponder.raf) return;
        ponder.last = performance.now();
        const tick = (now) => {
            const dt = Math.min(64, Math.max(0, now - ponder.last));
            ponder.last = now;
            if (ponder.holding) {
                ponder.holdElapsed += dt;
                ponder.progress = Math.min(1, Math.pow(ponder.holdElapsed / PONDER_HOLD_MS, 2));
            } else if (ponder.progress > 0) {
                ponder.progress = Math.max(0, ponder.progress - dt / PONDER_DECAY_MS);
            }
            updatePonderUI();
            if (ponder.progress >= 1) {
                ponder.raf = 0;
                completePonder();
                return;
            }
            if (ponder.holding || ponder.progress > 0) {
                ponder.raf = requestAnimationFrame(tick);
            } else {
                ponder.raf = 0;
            }
        };
        ponder.raf = requestAnimationFrame(tick);
    }

    function startPonder(itemId) {
        if (!itemId || !isPonderable(itemId) || !hoveredPonderEnabled
            || tooltip.hidden || ponder.completed) {
            return;
        }
        const id = normalizeItemId(itemId);
        if (ponder.itemId !== id) {
            ponder.itemId = id;
            ponder.progress = 0;
            ponder.holdElapsed = 0;
        }
        ponder.holding = true;
        ponder.holdElapsed = Math.sqrt(Math.max(0, ponder.progress)) * PONDER_HOLD_MS;
        updatePonderUI();
        startPonderLoop();
    }

    function stopPonderHold() {
        ponder.completed = false;
        if (!ponder.holding) return;
        ponder.holding = false;
        if (ponder.progress > 0) startPonderLoop();
    }

    function jumpToPonderUrl(url) {
        const win = window.open(url, '_blank');
        if (win) {
            try {
                win.opener = null;
            } catch (error) {
                // ignore
            }
        } else {
            window.location.href = url;
        }
    }

    function formatClockTime(date) {
        const pad = (value) => String(value).padStart(2, '0');
        return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} `
            + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    }

    function updateClockModal() {
        const now = new Date();
        const face = clockModal.querySelector('.ponder-clock-face');
        const time = clockModal.querySelector('.ponder-clock-time');
        if (face) {
            const url = typeof clockTextureUrl === 'function'
                ? clockTextureUrl(now)
                : 'assets/minecraft/textures/item/clock_00.png';
            face.style.backgroundImage = `url("${url}")`;
        }
        if (time) time.textContent = formatClockTime(now);
    }

    function openClockModal() {
        if (clockModalCloseTimer) {
            clearTimeout(clockModalCloseTimer);
            clockModalCloseTimer = 0;
        }
        updateClockModal();
        clockModal.hidden = false;
        // 强制一次布局，确保从隐藏状态切换到显示状态时过渡动画能启动
        void clockModal.offsetWidth;
        clockModal.classList.add('is-open');
        if (clockModalTimer) clearInterval(clockModalTimer);
        clockModalTimer = setInterval(updateClockModal, 250);
    }

    function closeClockModal() {
        if (clockModal.hidden || clockModalCloseTimer) return;
        if (clockModalTimer) {
            clearInterval(clockModalTimer);
            clockModalTimer = 0;
        }
        clockModal.classList.remove('is-open');
        clockModalCloseTimer = setTimeout(() => {
            clockModal.hidden = true;
            clockModalCloseTimer = 0;
        }, CLOCK_MODAL_ANIM_MS);
    }

    clockModal.addEventListener('click', closeClockModal);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !clockModal.hidden) {
            event.preventDefault();
            closeClockModal();
        }
    });

    const compassModal = document.createElement('div');
    compassModal.className = 'ponder-clock-modal ponder-compass-modal';
    compassModal.hidden = true;
    compassModal.innerHTML = `
        <div class="ponder-clock-panel">
            <div class="ponder-clock-face" role="img" aria-label="当前设备方向的指南针"></div>
            <div class="ponder-clock-label">当前设备方向</div>
            <div class="ponder-clock-time"></div>
            <div class="ponder-clock-hint">按 Esc 或点击屏幕关闭</div>
        </div>
    `;
    document.body.append(compassModal);
    let compassModalTimer = 0;
    let compassModalCloseTimer = 0;

    function compassDirectionSafe() {
        return typeof compassDirectionText === 'function' ? compassDirectionText() : '方向：未知';
    }

    function updateCompassModal() {
        const face = compassModal.querySelector('.ponder-clock-face');
        const direction = compassModal.querySelector('.ponder-clock-time');
        if (face) {
            const frame = typeof compassFrameForState === 'function' ? compassFrameForState() : 0;
            const url = typeof compassTextureUrl === 'function'
                ? compassTextureUrl(frame)
                : 'assets/minecraft/textures/item/compass_00.png';
            face.style.backgroundImage = `url("${url}")`;
        }
        if (direction) direction.textContent = compassDirectionSafe();
    }

    function openCompassModal() {
        if (compassModalCloseTimer) {
            clearTimeout(compassModalCloseTimer);
            compassModalCloseTimer = 0;
        }
        updateCompassModal();
        compassModal.hidden = false;
        void compassModal.offsetWidth;
        compassModal.classList.add('is-open');
        if (compassModalTimer) clearInterval(compassModalTimer);
        compassModalTimer = setInterval(updateCompassModal, 100);
    }

    function closeCompassModal() {
        if (compassModal.hidden || compassModalCloseTimer) return;
        if (compassModalTimer) {
            clearInterval(compassModalTimer);
            compassModalTimer = 0;
        }
        compassModal.classList.remove('is-open');
        compassModalCloseTimer = setTimeout(() => {
            compassModal.hidden = true;
            compassModalCloseTimer = 0;
        }, CLOCK_MODAL_ANIM_MS);
    }

    compassModal.addEventListener('click', closeCompassModal);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !compassModal.hidden) {
            event.preventDefault();
            closeCompassModal();
        }
    });

    function completePonder() {
        const itemId = ponder.itemId || hoveredPonderId;
        const action = itemId ? PONDER_ACTIONS[normalizeItemId(itemId)] : null;
        if (!action) return;
        ponder.holding = false;
        ponder.progress = 1;
        ponder.completed = true;
        updatePonderUI();
        window.setTimeout(() => {
            if (action.type === 'url') {
                jumpToPonderUrl(action.url);
            } else if (action.type === 'clock') {
                hideTooltip();
                openClockModal();
            } else if (action.type === 'compass') {
                hideTooltip();
                openCompassModal();
            } else if (action.type === 'creative') {
                hideTooltip();
                if (typeof window.openCreativeInventory === 'function') {
                    window.openCreativeInventory();
                }
            }
            ponder.progress = 0;
            ponder.holdElapsed = 0;
            ponder.completed = false;
            updatePonderUI();
        }, 80);
    }

    document.addEventListener('keydown', (event) => {
        if (!clockModal.hidden || !compassModal.hidden) return;
        if (event.code !== 'KeyW' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
            return;
        }
        if (!hoveredPonderId || !hoveredPonderEnabled || tooltip.hidden) return;
        event.preventDefault();
        startPonder(hoveredPonderId);
    });

    document.addEventListener('keyup', (event) => {
        if (event.code === 'KeyW') stopPonderHold();
    });

    window.addEventListener('blur', () => {
        ponder.completed = false;
        if (!ponder.holding) return;
        ponder.holding = false;
        if (ponder.progress > 0) startPonderLoop();
    });

    document.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'touch') {
            if (!touchMode) {
                touchMode = true;
                if (event.target !== tooltip && !tooltip.contains(event.target)) {
                    hideTooltip();
                }
            }
        } else if (event.pointerType === 'mouse' && touchMode) {
            touchMode = false;
            hideTooltip();
        }
    }, true);

    document.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'mouse' && touchMode) {
            touchMode = false;
            hideTooltip();
        }
    }, true);

    function syncTouchHeldTooltip() {
        if (!touchMode) {
            if (touchHeldVisible) hideTooltip();
            return;
        }
        if (!clockModal.hidden || !compassModal.hidden) {
            if (touchHeldVisible) hideTooltip();
            return;
        }
        const held = app.heldItem;
        if (!held) {
            if (touchHeldVisible) hideTooltip();
            return;
        }
        const minuteKey = held.id === 'clock' ? String(Math.floor(Date.now() / 60000)) : '';
        const compassKey = held.id === 'compass' ? compassDirectionSafe() : '';
        const signature = `${held.id}|${held.count}|${minuteKey}|${compassKey}`;
        if (touchHeldVisible && signature === touchHeldSignature) return;
        if (isPonderable(held.id)) {
            setHoveredPonder(held.id, true, '', true);
        } else {
            setHoveredPonder(null);
        }
        const parts = [{ text: recipeName(held.id) }];
        if (held.id === 'clock') {
            const time = new Date().toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
            });
            parts.push({ text: '当前时间 ' + time, hint: true });
        }
        if (held.id === 'compass') {
            parts.push({ text: compassDirectionSafe(), hint: true });
        }
        showTooltipParts(parts, null, { touchHeld: true });
        touchHeldVisible = true;
        touchHeldSignature = signature;
    }

    let touchPonderPointer = null;

    tooltip.addEventListener('pointerdown', (event) => {
        if (!touchMode || !touchHeldVisible || !hoveredPonderEnabled) return;
        event.preventDefault();
        event.stopPropagation();
        touchPonderPointer = event.pointerId;
        try {
            tooltip.setPointerCapture(event.pointerId);
        } catch (error) {
            // ignore
        }
        startPonder(hoveredPonderId);
    });

    tooltip.addEventListener('pointerup', (event) => {
        if (touchPonderPointer !== event.pointerId) return;
        touchPonderPointer = null;
        stopPonderHold();
    });

    tooltip.addEventListener('pointercancel', (event) => {
        if (touchPonderPointer !== event.pointerId) return;
        touchPonderPointer = null;
        stopPonderHold();
    });

    window.addEventListener('pointerup', (event) => {
        if (touchPonderPointer === null || touchPonderPointer !== event.pointerId) return;
        touchPonderPointer = null;
        stopPonderHold();
    });

    window.addEventListener('pointercancel', (event) => {
        if (touchPonderPointer === null || touchPonderPointer !== event.pointerId) return;
        touchPonderPointer = null;
        stopPonderHold();
    });

    let hoveredSlotId = null;

    function slotTooltip(slotId, event) {
        if (app.heldItem) {
            hideTooltip();
            return;
        }
        const stack = app.getStack(slotId);
        if (!stack) {
            hideTooltip();
            return;
        }
        const isResultSlot = slotId === 'craft.result';
        if (isResultSlot) {
            setHoveredPonder(stack.id, false, '合成后可思索');
        } else {
            setHoveredPonder(stack.id, true);
        }
        const parts = [{ text: recipeName(stack.id) }];
        if (!isResultSlot) {
            if (stack.id === 'clock') {
                const time = new Date().toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                });
                parts.push({ text: '当前时间 ' + time, hint: true });
            }
            else if (stack.id === 'compass') {
                parts.push({ text: compassDirectionSafe(), hint: true });
            }
        }
        showTooltipParts(parts, event);
    }

    for (const [slotId, element] of app.slots) {
        element.addEventListener('mouseenter', (event) => {
            hoveredSlotId = slotId;
            slotTooltip(slotId, event);
        });
        element.addEventListener('mousemove', (event) => {
            if (hoveredSlotId === slotId) slotTooltip(slotId, event);
        });
        element.addEventListener('mouseleave', () => {
            if (hoveredSlotId !== slotId) return;
            hoveredSlotId = null;
            hideTooltip();
        });
        element.addEventListener('pointerdown', () => {
            hideTooltip();
        });
        element.addEventListener('pointerup', (event) => {
            if (hoveredSlotId !== slotId) return;
            const target = document.elementFromPoint(event.clientX, event.clientY);
            if (!target || (target !== element && !element.contains(target))) return;
            slotTooltip(slotId, event);
        });
    }

    document.addEventListener('pointerdown', (event) => {
        if (overlay.hidden) return;
        if (overlay.contains(event.target)) return;
        if (event.target.closest && event.target.closest('.recipe-button')) return;
        closeRecipeOverlay();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeRecipeOverlay();
    });

    search.addEventListener('input', () => {
        closeRecipeOverlay();
        query = search.value.trim().toLowerCase();
        page = 0;
        renderRecipePage();
    });
    search.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            search.blur();
            event.stopPropagation();
        }
    });
    magnifier.addEventListener('click', () => search.focus());

    filterButton.addEventListener('click', (event) => {
        event.preventDefault();
        closeRecipeOverlay();
        filterCraftable = !filterCraftable;
        updateFilterButton();
        page = 0;
        renderRecipePage();
        playClickSound();
    });
    filterButton.addEventListener('mouseenter', (event) => {
        showSimpleTooltip(filterCraftable ? '只显示可合成' : '显示全部配方', event);
    });
    filterButton.addEventListener('mousemove', positionTooltip);
    filterButton.addEventListener('mouseleave', hideTooltip);

    previousButton.addEventListener('click', () => {
        if (page > 0) {
            closeRecipeOverlay();
            page -= 1;
            renderRecipePage();
        }
        playClickSound();
    });
    previousButton.addEventListener('mouseenter', (event) => showSimpleTooltip('上一页', event));
    previousButton.addEventListener('mousemove', positionTooltip);
    previousButton.addEventListener('mouseleave', hideTooltip);
    nextButton.addEventListener('click', () => {
        if (page + 1 < totalPages) {
            closeRecipeOverlay();
            page += 1;
            renderRecipePage();
        }
        playClickSound();
    });
    nextButton.addEventListener('mouseenter', (event) => showSimpleTooltip('下一页', event));
    nextButton.addEventListener('mousemove', positionTooltip);
    nextButton.addEventListener('mouseleave', hideTooltip);

    const craftingGui = document.getElementById('craftingGui');
    if (craftingGui) {
        craftingGui.addEventListener('pointerdown', () => clearGhost());
    }

    function recipeName(itemId) {
        if (names[itemId]) return names[itemId];
        const { namespace, path } = splitItemId(itemId);
        return names[`${namespace}:${path}`] || names[path] || String(path).replace(/_/g, ' ');
    }

    function ingredientCandidates(spec) {
        if (!Array.isArray(spec)) return [];
        const out = new Set();
        for (const alt of spec) {
            if (typeof alt !== 'string') continue;
            if (alt.startsWith('#')) {
                const set = tags.get(alt.slice(1));
                if (set) for (const id of set) out.add(normalizeItemId(id));
            } else {
                out.add(normalizeItemId(alt));
            }
        }
        return Array.from(out);
    }

    function recipeSpecs(recipe) {
        const specs = [];
        if (recipe.type === 'shaped' && Array.isArray(recipe.pattern) && recipe.key) {
            for (const row of recipe.pattern) {
                for (const ch of row) {
                    if (ch === ' ') continue;
                    const spec = recipe.key[ch];
                    if (Array.isArray(spec)) specs.push(spec);
                }
            }
        } else if (Array.isArray(recipe.ingredients)) {
            specs.push(...recipe.ingredients);
        }
        return specs;
    }

    function buildSearchText(recipe) {
        const parts = [recipe.result.id, recipeName(recipe.result.id), recipe.category || ''];
        for (const spec of recipe._specs) {
            for (const alt of spec) {
                if (typeof alt !== 'string') continue;
                if (alt.startsWith('#')) {
                    const tag = alt.slice(1);
                    parts.push(tag);
                    const set = tags.get(tag);
                    if (set) {
                        for (const id of set) parts.push(id, recipeName(id));
                    }
                } else {
                    parts.push(alt, recipeName(alt));
                }
            }
        }
        return parts.join(' ').toLowerCase();
    }

    function buildCollections() {
        const byCategory = new Map(CATEGORY_ORDER.map((category) => [category, []]));
        const byGroup = new Map();
        for (const recipe of recipes) {
            const category = CATEGORY_ORDER.includes(recipe.category) ? recipe.category : 'misc';
            const group = typeof recipe.group === 'string' && recipe.group ? recipe.group : null;
            let collection = null;
            if (group) {
                const key = category + '\u0000' + group;
                collection = byGroup.get(key) || null;
                if (!collection) {
                    collection = { category, group, entries: [] };
                    byGroup.set(key, collection);
                    byCategory.get(category).push(collection);
                }
            } else {
                collection = { category, group: null, entries: [] };
                byCategory.get(category).push(collection);
            }
            collection.entries.push(recipe);
        }
        const byCat = new Map(CATEGORY_ORDER.map((category) => [category, byCategory.get(category)]));
        allCollections = CATEGORY_ORDER.flatMap((category) => byCat.get(category));
        collectionsByTab = [
            allCollections,
            ...CATEGORY_ORDER.map((category) => byCat.get(category)),
        ];
        for (const collection of allCollections) {
            collection.searchText = collection.entries.map((recipe) => recipe._search).join(' ');
            collection.hasCraftable = false;
        }
    }

    function normalizeIngredientSpec(spec) {
        if (Array.isArray(spec)) return spec.map((entry) => normalizeItemId(entry));
        if (spec && typeof spec === 'object') {
            if (typeof spec.item === 'string') return [normalizeItemId(spec.item)];
            if (Array.isArray(spec.items)) return spec.items.map((entry) => normalizeItemId(entry));
            if (typeof spec.tag === 'string') return ['#' + spec.tag];
        }
        return [];
    }

    function normalizeRecipe(recipe) {
        if (!recipe || typeof recipe !== 'object') return recipe;
        const copy = { ...recipe };
        if (copy.result && typeof copy.result === 'object') {
            copy.result = { ...copy.result, id: normalizeItemId(copy.result.id) };
        }
        if (copy.key && typeof copy.key === 'object') {
            copy.key = Object.fromEntries(Object.entries(copy.key).map(([symbol, spec]) => (
                [symbol, normalizeIngredientSpec(spec)]
            )));
        }
        if (Array.isArray(copy.ingredients)) {
            copy.ingredients = copy.ingredients.map(normalizeIngredientSpec);
        }
        return copy;
    }

    async function loadNamespaceNames(recipeList) {
        const namespaceSet = new Set();
        const addId = (id) => {
            if (typeof id !== 'string' || id.startsWith('#')) return;
            const { namespace } = splitItemId(id);
            if (namespace !== DEFAULT_NAMESPACE) namespaceSet.add(namespace);
        };
        for (const recipe of recipeList) {
            if (recipe.result) addId(recipe.result.id);
            for (const spec of recipe._specs || []) {
                for (const alt of spec) addId(alt);
            }
        }
        for (const stack of app.inventory.values()) addId(stack.id);
        for (const values of tags.values()) {
            for (const id of values) addId(id);
        }

        await Promise.all(Array.from(namespaceSet, async (namespace) => {
            for (const locale of ['zh_cn', 'en_us']) {
                const response = await fetch(`assets/${namespace}/lang/${locale}.json`).catch(() => null);
                if (!response || !response.ok) continue;
                const lang = await response.json().catch(() => null);
                if (!lang || typeof lang !== 'object') continue;
                for (const prefix of [`item.${namespace}.`, `block.${namespace}.`]) {
                    for (const [key, value] of Object.entries(lang)) {
                        if (!key.startsWith(prefix) || typeof value !== 'string') continue;
                        names[`${namespace}:${key.slice(prefix.length)}`] = value;
                    }
                }
                break;
            }
        }));
    }

    function load() {
        Promise.all([
            fetch('data/recipe-index.json').then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            }),
            fetch('data/item-names.json').then((response) => (response.ok ? response.json() : {})).catch(() => ({})),
        ]).then(async ([raw, nameData]) => {
            names = {};
            for (const [key, value] of Object.entries(nameData && typeof nameData === 'object' ? nameData : {})) {
                names[normalizeItemId(key)] = value;
            }
            tags = new Map();
            for (const [name, values] of Object.entries((raw && raw.tags) || {})) {
                if (Array.isArray(values)) tags.set(name, new Set(values.map((id) => normalizeItemId(id))));
            }
            recipes = (raw && Array.isArray(raw.recipes) ? raw.recipes : []).map((recipe) => {
                const copy = normalizeRecipe(recipe);
                copy._specs = recipeSpecs(copy);
                copy._candidateLists = copy._specs.map(ingredientCandidates);
                copy._craftable = false;
                return copy;
            });
            await loadNamespaceNames(recipes);
            for (const recipe of recipes) {
                recipe._search = buildSearchText(recipe);
            }
            if (app.recipeReady) {
                try {
                    await app.recipeReady;
                } catch (error) {
                    console.warn('Recipe book: recipe index is not ready', error);
                }
            }
            buildCollections();
            refreshCraftability(true);
            updateFilterButton();
            renderRecipePage();
            startPolling();
        }).catch((error) => {
            console.error('Failed to load recipe book data', error);
        });
    }

    function inventoryKey() {
        const parts = [];
        for (const [slotId, stack] of app.inventory) {
            parts.push(slotId + '=' + stack.id + '*' + stack.count);
        }
        parts.sort();
        return parts.join('|');
    }

    function availableCounts() {
        const counts = new Map();
        for (const stack of app.inventory.values()) {
            counts.set(stack.id, (counts.get(stack.id) || 0) + stack.count);
        }
        return counts;
    }

    function canCraftRecipe(recipe, counts) {
        const order = recipe._candidateLists
            .map((list) => list.filter((id) => (counts.get(id) || 0) > 0))
            .sort((a, b) => a.length - b.length);
        if (!order.length || order.some((list) => !list.length)) return false;
        const remaining = new Map(counts);
        let nodes = 0;
        function visit(index) {
            if (index >= order.length) return true;
            if (++nodes > 5000) return false;
            for (const id of order[index]) {
                if ((remaining.get(id) || 0) <= 0) continue;
                remaining.set(id, remaining.get(id) - 1);
                if (visit(index + 1)) return true;
                remaining.set(id, remaining.get(id) + 1);
            }
            return false;
        }
        return visit(0);
    }

    function refreshCraftability(force = false) {
        const key = inventoryKey();
        if (!force && key === lastInventoryKey) return;
        lastInventoryKey = key;
        const counts = availableCounts();
        for (const recipe of recipes) {
            recipe._craftable = canCraftRecipe(recipe, counts);
        }
        for (const collection of allCollections) {
            collection.hasCraftable = collection.entries.some((recipe) => recipe._craftable);
        }
    }

    function currentSlotIndex() {
        return Math.floor(Date.now() / SLOT_MS);
    }

    function displayedEntries(collection) {
        if (!collection) return [];
        if (!filterCraftable) return collection.entries;
        const entries = collection.entries.filter((recipe) => recipe._craftable);
        return entries.length ? entries : collection.entries;
    }

    function currentRecipe(collection) {
        const entries = displayedEntries(collection);
        if (!entries.length) return null;
        return entries[currentSlotIndex() % entries.length] || null;
    }

    function computeVisibleCollections() {
        let list = collectionsByTab[selectedTab] || [];
        if (query) {
            list = list.filter((collection) => collection.searchText.includes(query));
        }
        if (filterCraftable) {
            list = list.filter((collection) => collection.hasCraftable);
        }
        return list;
    }

    function selectTab(index) {
        if (index === selectedTab) return;
        closeRecipeOverlay();
        selectedTab = index;
        page = 0;
        hideTooltip();
        updateTabSelection();
        renderRecipePage();
    }

    function updateTabSelection() {
        tabs.forEach((button, index) => {
            button.classList.toggle('selected', index === selectedTab);
        });
    }

    function updateFilterButton() {
        filterButton.classList.toggle('enabled', filterCraftable);
        filterButton.setAttribute('aria-pressed', String(filterCraftable));
        filterButton.setAttribute('aria-label', filterCraftable ? '只显示可合成' : '显示全部配方');
    }

    function renderRecipePage() {
        refreshCraftability();
        visibleCollections = computeVisibleCollections();
        totalPages = Math.max(1, Math.ceil(visibleCollections.length / PAGE_SIZE));
        if (page >= totalPages) page = totalPages - 1;
        if (page < 0) page = 0;
        updateTabSelection();

        for (let i = 0; i < PAGE_SIZE; i++) {
            const button = gridButtons[i];
            const collection = visibleCollections[page * PAGE_SIZE + i];
            if (!collection) {
                button.hidden = true;
                button.replaceChildren();
                button._collection = null;
                continue;
            }
            button.hidden = false;
            button._collection = collection;
            renderRecipeButton(button, collection);
        }

        pageNumber.hidden = totalPages <= 1;
        pageNumber.textContent = (page + 1) + '/' + totalPages;
        previousButton.hidden = !(totalPages > 1 && page > 0);
        nextButton.hidden = !(totalPages > 1 && page < totalPages - 1);
        lastSlotIndex = currentSlotIndex();
    }

    function renderRecipeButton(button, collection) {
        const entries = displayedEntries(collection);
        const recipe = currentRecipe(collection);
        button.className = 'recipe-button';
        button.classList.toggle('craftable', collection.hasCraftable);
        button.classList.toggle('uncraftable', !collection.hasCraftable);
        if (entries.length > 1) button.classList.add('many');
        button.replaceChildren();
        if (!recipe) {
            button.hidden = true;
            return;
        }
        button.hidden = false;
        button.dataset.recipe = recipe.result.id;
        button.dataset.category = collection.category || '';
        button.dataset.group = collection.group || '';
        const stacked = entries.length > 1
            && entries.every((entry) => entry.result.id === recipe.result.id);
        if (stacked) {
            const back = document.createElement('div');
            back.className = 'recipe-icon back';
            appendIcon(back, recipe.result.id);
            button.append(back);
        }
        const front = document.createElement('div');
        front.className = 'recipe-icon front';
        appendIcon(front, recipe.result.id);
        button.append(front);
    }

    function refreshVisibleIcons() {
        for (const button of gridButtons) {
            if (!button.hidden && button._collection) {
                renderRecipeButton(button, button._collection);
            }
        }
    }

    function appendIcon(container, itemId) {
        if (!itemId) return;
        const layer = document.createElement('div');
        layer.className = 'css3d';
        container.append(layer);
        getIconTemplate(itemId).then((template) => {
            if (!template || !layer.isConnected) return;
            const node = template.cloneNode(true);
            if (typeof setClockFaceStatic === 'function') setClockFaceStatic(node);
            if (typeof setCompassFaceStatic === 'function') setCompassFaceStatic(node);
            layer.append(node);
        });
    }

    function getIconTemplate(itemId) {
        if (!iconTemplates.has(itemId)) {
            iconTemplates.set(itemId, build(itemId)
                .then((built) => (built ? built.root : null))
                .catch((error) => {
                    console.warn('Recipe book: failed to render icon', itemId, error);
                    return null;
                }));
        }
        return iconTemplates.get(itemId);
    }

    function displayItemForSpec(spec) {
        if (!Array.isArray(spec)) return null;
        for (const alt of spec) {
            if (typeof alt !== 'string') continue;
            if (alt.startsWith('#')) {
                const set = tags.get(alt.slice(1));
                if (set && set.size) return set.values().next().value;
            } else {
                return alt;
            }
        }
        return null;
    }

    function clearGhost() {
        for (const slot of app.slots.values()) {
            for (const child of Array.from(slot.children)) {
                if (child.classList && child.classList.contains('ghost')) child.remove();
            }
        }
    }

    function addGhost(slot, itemId, isResult) {
        if (!slot || !itemId) return;
        const ghost = document.createElement('div');
        ghost.className = isResult ? 'ghost result' : 'ghost';
        const icon = document.createElement('div');
        icon.className = 'ghost-icon';
        ghost.append(icon);
        slot.append(ghost);
        appendIcon(icon, itemId);
    }

    function showGhost(recipe) {
        clearGhost();
        const placements = app.recipePlacements(recipe);
        for (const placement of placements) {
            const slot = app.slots.get(placement.slotId);
            addGhost(slot, displayItemForSpec(placement.spec), false);
        }
        const resultSlot = app.recipeLayout && app.recipeLayout.result
            ? app.slots.get(app.recipeLayout.result)
            : null;
        addGhost(resultSlot, recipe.result.id, true);
    }

    function gridPositionForSlot(slotId) {
        const slots = app.recipeLayout ? app.recipeLayout.slots : [];
        const index = slots.indexOf(slotId);
        if (index < 0) return null;
        return { x: index % 3, y: Math.floor(index / 3) };
    }

    function appendMiniIcon(button, itemId, slotId) {
        const pos = gridPositionForSlot(slotId);
        if (!pos || !itemId) return;
        const icon = document.createElement('div');
        icon.className = 'mini-icon';
        icon.style.left = (5 + pos.x * 7 - 8) + 'px';
        icon.style.top = (5 + pos.y * 7 - 8) + 'px';
        button.append(icon);
        appendIcon(icon, itemId);
    }

    function openRecipeOverlay(button, collection) {
        const entries = displayedEntries(collection)
            .slice()
            .sort((a, b) => (b._craftable ? 1 : 0) - (a._craftable ? 1 : 0));
        if (entries.length <= 1) return;
        closeRecipeOverlay();
        hideTooltip();
        const maxRow = entries.length <= 16 ? 4 : 5;
        const rows = Math.ceil(entries.length / maxRow);
        const width = Math.min(entries.length, maxRow) * 25 + 8;
        const height = rows * 25 + 8;
        overlay.style.width = width + 'px';
        overlay.style.height = height + 'px';
        let left = button.offsetLeft;
        let top = button.offsetTop;
        left = Math.max(0, Math.min(147 - width, left));
        top = Math.max(0, Math.min(166 - height, top));
        overlay.style.left = left + 'px';
        overlay.style.top = top + 'px';
        overlay.replaceChildren();

        entries.forEach((recipe, index) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'recipe-overlay-button';
            if (!recipe._craftable) option.classList.add('disabled');
            option.style.left = (25 * (index % maxRow)) + 'px';
            option.style.top = (1 + 25 * Math.floor(index / maxRow)) + 'px';
            option.setAttribute('aria-label', recipeName(recipe.result.id));
            const placements = app.recipePlacements(recipe);
            for (const placement of placements) {
                appendMiniIcon(option, displayItemForSpec(placement.spec), placement.slotId);
            }
            option.addEventListener('mouseenter', (event) => {
                showSimpleTooltip(recipeName(recipe.result.id), event);
            });
            option.addEventListener('mousemove', positionTooltip);
            option.addEventListener('mouseleave', hideTooltip);
            option.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                closeRecipeOverlay();
                hideTooltip();
                activateRecipeEntry(recipe, event.shiftKey);
                playClickSound();
            });
            overlay.append(option);
        });
        overlay.hidden = false;
    }

    function closeRecipeOverlay() {
        overlay.hidden = true;
        overlay.replaceChildren();
    }

    function activateRecipe(button, shiftKey) {
        const collection = button._collection;
        if (!collection) return;
        const recipe = currentRecipe(collection);
        if (!recipe) return;
        closeRecipeOverlay();
        hideTooltip();
        activateRecipeEntry(recipe, Boolean(shiftKey));
    }

    function activateRecipeEntry(recipe, shiftKey) {
        const result = app.placeRecipe(recipe, shiftKey);
        if (!result || !result.ok) {
            if (result && result.ghost) showGhost(recipe);
            else clearGhost();
        } else {
            clearGhost();
        }
        refreshCraftability(true);
        renderRecipePage();
    }

    function appendShadowedText(parent, text) {
        const value = String(text ?? '');
        let run = '';
        let ascii = null;
        const flush = () => {
            if (!run) return;
            const span = document.createElement('span');
            span.className = ascii ? 'mc-shadow-ascii' : 'mc-shadow-unicode';
            span.textContent = run;
            parent.append(span);
            run = '';
        };
        for (const char of value) {
            const isAscii = char.codePointAt(0) < 128;
            if (ascii !== null && isAscii !== ascii) flush();
            ascii = isAscii;
            run += char;
        }
        flush();
    }

    function placeTooltip(event) {
        const pad = 8;
        tooltip.style.left = (event.clientX + 12) + 'px';
        tooltip.style.top = (event.clientY + 12) + 'px';
        const rect = tooltip.getBoundingClientRect();
        if (rect.right > window.innerWidth - pad) {
            tooltip.style.left = Math.max(pad, window.innerWidth - rect.width - pad) + 'px';
        }
        if (rect.bottom > window.innerHeight - pad) {
            tooltip.style.top = Math.max(pad, event.clientY - rect.height - pad) + 'px';
        }
    }

    function positionTooltip(event) {
        if (touchMode) return;
        if (!tooltip.hidden) placeTooltip(event);
    }

    function showTooltipParts(parts, event, options = {}) {
        const touchHeld = Boolean(options.touchHeld);
        tooltip.replaceChildren();
        for (const part of parts) {
            const line = document.createElement('div');
            if (part.hint) line.className = 'hint';
            appendShadowedText(line, part.text);
            tooltip.append(line);
        }
        if (hoveredPonderId) appendPonderUI();
        tooltip.classList.toggle('touch-held-tooltip', touchHeld);
        if (!touchHeld) {
            touchHeldVisible = false;
            touchHeldSignature = '';
            tooltip.style.left = '';
            tooltip.style.top = '';
        }
        tooltip.hidden = false;
        if (!touchHeld) placeTooltip(event);
        updatePonderUI();
    }

    function showSimpleTooltip(text, event) {
        if (touchMode) return;
        setHoveredPonder(null);
        showTooltipParts([{ text }], event);
    }

    function showRecipeTooltip(button, event) {
        if (touchMode) return;
        const collection = button._collection;
        if (!collection) return;
        const recipe = currentRecipe(collection);
        if (!recipe) return;
        setHoveredPonder(recipe.result.id, false, '合成后可思索');
        const entries = displayedEntries(collection);
        const parts = [{ text: recipeName(recipe.result.id) }];
        if (entries.length > 1) {
            parts.push({
                text: '共 ' + entries.length + ' 个配方',
                hint: true,
            });
            parts.push({
                text: '单击鼠标右键获取更多信息',
            });
        }
        showTooltipParts(parts, event);
    }

    function hideTooltip() {
        hoveredPonderId = null;
        hoveredPonderEnabled = false;
        hoveredPonderNote = '';
        hoveredPonderTouch = false;
        touchHeldVisible = false;
        touchHeldSignature = '';
        resetPonder();
        tooltip.classList.remove('touch-held-tooltip');
        tooltip.style.left = '';
        tooltip.style.top = '';
        tooltip.hidden = true;
    }

    function startPolling() {
        setInterval(() => {
            if (!bookOpen || !recipes.length) return;
            if (inventoryKey() !== lastInventoryKey) {
                closeRecipeOverlay();
                refreshCraftability(true);
                renderRecipePage();
                return;
            }
            const index = currentSlotIndex();
            if (index !== lastSlotIndex) {
                lastSlotIndex = index;
                refreshVisibleIcons();
            }
        }, 250);
    }

    updateFilterButton();
    setInterval(syncTouchHeldTooltip, 100);
    load();
})();
