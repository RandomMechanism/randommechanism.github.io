(function () {
    const app = window.inventoryApp;
    if (!app) return;

    const PANEL_W = 195;
    const PANEL_H = 136;
    const PANEL_TOP = 28;
    const STAGE_H = 192;
    const SLOT = 18;
    const GRID_COLS = 9;
    const GRID_ROWS = 5;
    const GRID_X = 9;
    const GRID_Y = 18;
    const HOTBAR_Y = 112;
    const MAIN_Y = 54;
    const TAB_W = 26;
    const TAB_H = 32;
    const SCROLLER_X = 175;
    const SCROLLER_Y = 18;
    const SCROLLER_TRACK = 112;
    const SCROLLER_THUMB = 15;
    const CREATIVE_ANIM_MS = 300;
    const STORAGE_KEY = 'randommech.creative.obtained.v1';
    const TEXTURE_BASE = 'assets/minecraft/textures/gui';
    const SPRITE_BASE = `${TEXTURE_BASE}/sprites/container/creative_inventory`;

    let tabs = [];
    let allItems = [];
    let names = {};
    let selectedKey = 'building_blocks';
    let scrollRow = 0;
    let query = '';
    let dataReady = false;
    let pendingOpen = false;
    let obtained = new Set();
    let closeTimer = 0;
    let searchFocusPending = false;
    const pressedKeys = new Set();
    let hoveredSlotRecord = null;
    let hoveredPointerX = 0;
    let hoveredPointerY = 0;

    const overlay = document.createElement('div');
    overlay.className = 'creative-overlay';
    overlay.hidden = true;

    const stage = document.createElement('div');
    stage.className = 'creative-stage';

    const panel = document.createElement('div');
    panel.className = 'creative-panel';

    const titleEl = document.createElement('div');
    titleEl.className = 'creative-title';

    const searchInput = document.createElement('input');
    searchInput.className = 'creative-search';
    searchInput.type = 'text';
    searchInput.placeholder = '搜索...';
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;
    searchInput.hidden = true;

    const gridLayer = document.createElement('div');
    gridLayer.className = 'creative-grid';
    const mainLayer = document.createElement('div');
    mainLayer.className = 'creative-main';
    mainLayer.hidden = true;
    const hotbarLayer = document.createElement('div');
    hotbarLayer.className = 'creative-hotbar';

    const scroller = document.createElement('div');
    scroller.className = 'creative-scroller';

    const destroyButton = document.createElement('button');
    destroyButton.type = 'button';
    destroyButton.className = 'creative-destroy';
    destroyButton.setAttribute('aria-label', '销毁物品');
    destroyButton.hidden = true;

    panel.append(titleEl, searchInput, gridLayer, mainLayer, hotbarLayer, scroller, destroyButton);
    stage.append(panel);
    overlay.append(stage);
    document.body.append(overlay);

    const tooltip = document.createElement('div');
    tooltip.className = 'recipe-tooltip creative-tooltip';
    tooltip.hidden = true;
    document.body.append(tooltip);

    const gridSlots = [];
    const mainSlots = [];
    const hotbarSlots = [];
    const tabButtons = new Map();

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

    function showTooltip(parts, event) {
        tooltip.replaceChildren();
        for (const part of parts) {
            if (!part || !part.text) continue;
            const line = document.createElement('div');
            if (part.hint) line.className = 'hint';
            appendShadowedText(line, part.text);
            tooltip.append(line);
        }
        if (!tooltip.childElementCount) {
            tooltip.hidden = true;
            return;
        }
        tooltip.hidden = false;
        placeTooltip(event);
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

    function moveTooltip(event) {
        if (!tooltip.hidden) placeTooltip(event);
    }

    function hideTooltip() {
        tooltip.hidden = true;
    }

    function keyToken(event) {
        return event.key || event.code || '';
    }

    function tryFocusSearch() {
        if (overlay.hidden || !overlay.classList.contains('is-open')) {
            searchFocusPending = false;
            return;
        }
        const tab = selectedTab();
        if (!tab || tab.type !== 'search') {
            searchFocusPending = false;
            return;
        }
        if (pressedKeys.size > 0) {
            searchFocusPending = true;
            return;
        }
        searchFocusPending = false;
        searchInput.focus();
    }

    function requestSearchFocus() {
        searchFocusPending = true;
        tryFocusSearch();
    }

    window.addEventListener('keydown', (event) => {
        const token = keyToken(event);
        if (token) pressedKeys.add(token);
    }, true);

    window.addEventListener('keyup', (event) => {
        const token = keyToken(event);
        if (token) pressedKeys.delete(token);
        if (searchFocusPending && pressedKeys.size === 0) {
            tryFocusSearch();
        }
    }, true);

    window.addEventListener('blur', () => {
        pressedKeys.clear();
        searchFocusPending = false;
    });

    function nameFor(itemId) {
        return names[itemId] || String(itemId).replace(/_/g, ' ');
    }

    function loadObtained() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                for (const id of list) if (typeof id === 'string') obtained.add(id);
            }
        } catch (error) {
            // localStorage 不可用时只保留当前会话状态
        }
    }

    function saveObtained() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify([...obtained].sort()));
        } catch (error) {
            // ignore
        }
    }

    function markObtained(itemId) {
        if (!itemId || obtained.has(itemId)) return false;
        obtained.add(itemId);
        return true;
    }

    function syncObtained() {
        let changed = false;
        for (const stack of app.inventory.values()) {
            if (stack && markObtained(stack.id)) changed = true;
        }
        if (app.heldItem && markObtained(app.heldItem.id)) changed = true;
        if (changed) {
            saveObtained();
            if (!overlay.hidden) updateLocks();
        }
        return changed;
    }

    loadObtained();
    syncObtained();
    setInterval(syncObtained, 200);

    function showSlotTooltip(record, event) {
        if (!record || !record.itemId) {
            hideTooltip();
            return;
        }
        const parts = [{ text: nameFor(record.itemId) }];
        if (record.kind === 'grid' && !obtained.has(record.itemId)) {
            parts.push({ text: '尚未获得', hint: true });
        }
        showTooltip(parts, event);
    }

    function refreshHoveredSlotTooltip() {
        if (!hoveredSlotRecord || overlay.hidden || !overlay.classList.contains('is-open')) return;
        if (!hoveredSlotRecord.itemId) {
            hideTooltip();
            return;
        }
        showSlotTooltip(hoveredSlotRecord, {
            clientX: hoveredPointerX,
            clientY: hoveredPointerY,
        });
    }

    function createSlot(parent, kind, appSlotId, index, left, top) {
        const el = document.createElement('div');
        el.className = 'slot creative-slot';
        el.style.left = left + 'px';
        el.style.top = top + 'px';
        const css = document.createElement('div');
        css.className = 'css3d';
        const count = document.createElement('span');
        count.className = 'count';
        count.hidden = true;
        const lock = document.createElement('div');
        lock.className = 'creative-lock';
        lock.hidden = true;
        el.append(css, count, lock);
        parent.append(el);
        const record = {
            kind,
            appSlotId,
            index,
            el,
            css,
            count,
            lock,
            itemId: null,
            token: 0,
        };
        el.addEventListener('pointerdown', (event) => {
            if (kind === 'grid') {
                onCreativeSlot(event, record);
            } else {
                onInventorySlot(event, record);
            }
        });
        el.addEventListener('mouseenter', (event) => {
            hoveredSlotRecord = record;
            hoveredPointerX = event.clientX;
            hoveredPointerY = event.clientY;
            if (app.heldItem) return;
            showSlotTooltip(record, event);
        });
        el.addEventListener('mousemove', (event) => {
            hoveredPointerX = event.clientX;
            hoveredPointerY = event.clientY;
            if (record.itemId) moveTooltip(event);
        });
        el.addEventListener('mouseleave', () => {
            if (hoveredSlotRecord === record) hoveredSlotRecord = null;
            hideTooltip();
        });
        return record;
    }

    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            const index = row * GRID_COLS + col;
            gridSlots.push(createSlot(
                gridLayer,
                'grid',
                null,
                index,
                GRID_X + col * SLOT,
                GRID_Y + row * SLOT,
            ));
        }
    }

    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            const index = row * GRID_COLS + col;
            mainSlots.push(createSlot(
                mainLayer,
                'main',
                `main.${index}`,
                index,
                GRID_X + col * SLOT,
                MAIN_Y + row * SLOT,
            ));
        }
    }

    for (let col = 0; col < GRID_COLS; col++) {
        hotbarSlots.push(createSlot(
            hotbarLayer,
            'hotbar',
            `hotbar.${col}`,
            col,
            GRID_X + col * SLOT,
            HOTBAR_Y,
        ));
    }

    function setSlot(record, itemId, options = {}) {
        const count = options.count || 0;
        const locked = Boolean(options.locked);
        record.el.classList.toggle('locked', locked);
        record.lock.hidden = !locked;
        record.count.hidden = !(count > 1);
        record.count.textContent = count > 1 ? String(count) : '';
        record.el.dataset.item = itemId || '';
        if (record.itemId === itemId) return;
        record.itemId = itemId;
        record.token += 1;
        record.css.replaceChildren();
        if (!itemId) return;
        const token = record.token;
        build(itemId).then((built) => {
            if (!built || token !== record.token || !record.el.isConnected) return;
            record.css.append(built.root);
        }).catch((error) => {
            console.warn('Creative inventory: failed to render icon', itemId, error);
        });
    }

    function updateLocks() {
        for (const record of gridSlots) {
            if (!record.itemId) continue;
            const locked = !obtained.has(record.itemId);
            record.el.classList.toggle('locked', locked);
            record.lock.hidden = !locked;
        }
    }

    function selectedTab() {
        return tabs.find((tab) => tab.key === selectedKey) || tabs[0] || null;
    }

    function searchPool() {
        const known = new Set(allItems);
        const extras = [];
        for (const id of obtained) {
            if (!known.has(id)) extras.push(id);
        }
        return extras.length ? allItems.concat(extras) : allItems;
    }

    function visibleItems() {
        const tab = selectedTab();
        if (!tab) return [];
        if (tab.type === 'search') {
            const search = query.trim().toLowerCase();
            const pool = searchPool();
            if (!search) return pool;
            return pool.filter((id) => (
                id.toLowerCase().includes(search) || nameFor(id).toLowerCase().includes(search)
            ));
        }
        if (tab.type === 'category') return tab.items;
        return [];
    }

    function maxScrollRows(items) {
        return Math.max(0, Math.ceil(items.length / GRID_COLS) - GRID_ROWS);
    }

    function renderGrid() {
        const tab = selectedTab();
        if (!tab) return;
        const items = visibleItems();
        const maxRows = maxScrollRows(items);
        scrollRow = Math.max(0, Math.min(scrollRow, maxRows));
        const start = scrollRow * GRID_COLS;
        for (let i = 0; i < gridSlots.length; i++) {
            const itemId = items[start + i] || null;
            setSlot(gridSlots[i], itemId, {
                locked: Boolean(itemId && !obtained.has(itemId)),
            });
        }
        scroller.hidden = !(tab.type === 'category' || tab.type === 'search');
        if (!scroller.hidden) {
            const enabled = maxRows > 0;
            scroller.style.backgroundImage = `url("${SPRITE_BASE}/${enabled ? 'scroller' : 'scroller_disabled'}.png")`;
            const ratio = enabled ? scrollRow / maxRows : 0;
            scroller.style.top = (SCROLLER_Y + Math.round((SCROLLER_TRACK - 17) * ratio)) + 'px';
        }
        refreshHoveredSlotTooltip();
    }

    function refreshInventorySlots() {
        for (const record of hotbarSlots) {
            const stack = app.getStack(record.appSlotId);
            setSlot(record, stack ? stack.id : null, { count: stack ? stack.count : 0 });
        }
        for (const record of mainSlots) {
            const stack = app.getStack(record.appSlotId);
            setSlot(record, stack ? stack.id : null, { count: stack ? stack.count : 0 });
        }
    }

    function onCreativeSlot(event, record) {
        if (event.button !== 0 && event.button !== 1) return;
        event.preventDefault();
        event.stopPropagation();
        const held = app.heldItem;
        const itemId = record.itemId;
        if (held) {
            // 已经拿着同一种物品时，左键继续拿一个；到达堆叠上限则不动。
            if (itemId && held.id === itemId) {
                if (event.button === 0) {
                    const limit = app.stackLimit(itemId);
                    if (held.count < limit) {
                        app.setHeldItem({ id: itemId, count: held.count + 1 });
                        app.moveHeldTo(event.clientX, event.clientY);
                        hideTooltip();
                    }
                }
                return;
            }
            // 其他物品/空格仍然沿用销毁逻辑。
            app.destroyHeldItem();
            refreshInventorySlots();
            showSlotTooltip(record, event);
            return;
        }
        if (!itemId || !obtained.has(itemId)) return;
        const count = (event.button === 1 || event.shiftKey) ? app.stackLimit(itemId) : 1;
        app.setHeldItem({ id: itemId, count });
        app.moveHeldTo(event.clientX, event.clientY);
        hideTooltip();
    }

    function onInventorySlot(event, record) {
        if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
        event.preventDefault();
        event.stopPropagation();
        app.clickSlot(record.appSlotId, event.button === 2);
        app.moveHeldTo(event.clientX, event.clientY);
        refreshInventorySlots();
        hideTooltip();
    }

    function configurePanel() {
        const tab = selectedTab();
        if (!tab) return;
        let background = 'tab_items';
        if (tab.type === 'search') background = 'tab_item_search';
        else if (tab.type === 'inventory') background = 'tab_inventory';
        panel.style.backgroundImage = `url("${TEXTURE_BASE}/container/creative_inventory/${background}.png")`;
        titleEl.textContent = tab.type === 'inventory' ? '' : tab.title;
        searchInput.hidden = tab.type !== 'search';
        gridLayer.hidden = !(tab.type === 'category' || tab.type === 'search');
        mainLayer.hidden = tab.type !== 'inventory';
        destroyButton.hidden = tab.type !== 'inventory';
        if (tab.type === 'search') {
            searchInput.value = query;
        } else {
            searchInput.value = '';
            searchInput.blur();
            searchFocusPending = false;
        }
    }

    function updateTabButtons() {
        for (const tab of tabs) {
            const button = tabButtons.get(tab.key);
            if (!button) continue;
            const selected = tab.key === selectedKey;
            button.classList.toggle('selected', selected);
            const index = Math.max(1, Math.min(7, tab.column + 1));
            button.style.backgroundImage = `url("${SPRITE_BASE}/tab_${tab.row}_${selected ? 'selected' : 'unselected'}_${index}.png")`;
        }
    }

    function selectTab(key, focus = false) {
        selectedKey = key;
        scrollRow = 0;
        query = '';
        updateTabButtons();
        configurePanel();
        renderGrid();
        refreshInventorySlots();
        const tab = selectedTab();
        if (focus && tab && tab.type === 'search') {
            requestSearchFocus();
        } else if (!tab || tab.type !== 'search') {
            searchFocusPending = false;
            searchInput.blur();
        }
    }

    function buildTabs() {
        for (const tab of tabs) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'creative-tab ' + tab.row;
            button.style.left = (tab.alignedRight
                ? PANEL_W - 27 * (7 - tab.column) + 1
                : 27 * tab.column) + 'px';
            button.style.top = (tab.row === 'top' ? 0 : 160) + 'px';
            button.setAttribute('aria-label', tab.title);
            button.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                selectTab(tab.key, true);
            });
            button.addEventListener('mouseenter', (event) => showTooltip([{ text: tab.title }], event));
            button.addEventListener('mousemove', moveTooltip);
            button.addEventListener('mouseleave', hideTooltip);
            const icon = document.createElement('div');
            icon.className = 'creative-tab-icon css3d';
            button.append(icon);
            build(tab.icon).then((built) => {
                if (!built) return;
                icon.append(built.root);
            }).catch((error) => {
                console.warn('Creative inventory: failed to render tab icon', tab.key, error);
            });
            stage.append(button);
            tabButtons.set(tab.key, button);
        }
        updateTabButtons();
    }

    function updateScale() {
        const frame = document.querySelector('.crafting-frame');
        const frameRect = frame ? frame.getBoundingClientRect() : null;
        const cssScale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--item-scale')) || 3;
        const base = frameRect && frameRect.width ? frameRect.width / 176 : cssScale;
        const fitW = (window.innerWidth - 8) / PANEL_W;
        const fitH = (window.innerHeight - 8) / STAGE_H;
        stage.style.zoom = String(Math.max(0.5, Math.min(base, fitW, fitH)));
    }

    let scaleUpdateScheduled = false;

    function scheduleScaleUpdate() {
        if (scaleUpdateScheduled) return;
        scaleUpdateScheduled = true;
        requestAnimationFrame(() => {
            scaleUpdateScheduled = false;
            if (!overlay.hidden) updateScale();
        });
    }

    if (typeof ResizeObserver === 'function') {
        const frame = document.querySelector('.crafting-frame');
        if (frame) new ResizeObserver(scheduleScaleUpdate).observe(frame);
    }
    window.addEventListener('resize', scheduleScaleUpdate);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', scheduleScaleUpdate);
    }

    function openCreativeInventory() {
        if (!dataReady) {
            pendingOpen = true;
            return;
        }
        if (!overlay.hidden && overlay.classList.contains('is-open')) return;
        if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = 0;
        }
        syncObtained();
        updateScale();
        overlay.hidden = false;
        overlay.classList.remove('is-closing');
        // 强制一次布局，确保从隐藏状态进入时过渡动画能启动
        void overlay.offsetWidth;
        overlay.classList.add('is-open');
        document.body.classList.add('creative-open');
        window.creativeInventoryOpen = true;
        selectTab(selectedKey, true);
    }


    function closeCreativeInventory() {
        if (overlay.hidden || closeTimer) return;
        if (!overlay.classList.contains('is-open')) return;
        searchFocusPending = false;
        hoveredSlotRecord = null;
        overlay.classList.remove('is-open');
        overlay.classList.add('is-closing');
        window.creativeInventoryOpen = false;
        hideTooltip();
        searchInput.blur();
        closeTimer = setTimeout(() => {
            overlay.hidden = true;
            overlay.classList.remove('is-closing');
            document.body.classList.remove('creative-open');
            closeTimer = 0;
        }, CREATIVE_ANIM_MS);
    }

    window.openCreativeInventory = openCreativeInventory;
    window.closeCreativeInventory = closeCreativeInventory;
    window.creativeInventoryOpen = false;

    overlay.addEventListener('pointerdown', (event) => {
        if (event.target === overlay) closeCreativeInventory();
    });

    document.addEventListener('keydown', (event) => {
        if (overlay.hidden) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeCreativeInventory();
        }
    }, true);

    searchInput.addEventListener('input', () => {
        query = searchInput.value;
        scrollRow = 0;
        renderGrid();
    });
    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeCreativeInventory();
        }
    });

    destroyButton.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!app.heldItem) return;
        app.destroyHeldItem();
        refreshInventorySlots();
        hideTooltip();
    });
    destroyButton.addEventListener('mouseenter', (event) => showTooltip([{ text: '销毁物品' }], event));
    destroyButton.addEventListener('mousemove', moveTooltip);
    destroyButton.addEventListener('mouseleave', hideTooltip);

    panel.addEventListener('wheel', (event) => {
        const tab = selectedTab();
        if (!tab || (tab.type !== 'category' && tab.type !== 'search')) return;
        const maxRows = maxScrollRows(visibleItems());
        if (maxRows <= 0) return;
        event.preventDefault();
        scrollRow = Math.max(0, Math.min(maxRows, scrollRow + Math.sign(event.deltaY)));
        renderGrid();
    }, { passive: false });

    let draggingScroller = false;
    scroller.addEventListener('pointerdown', (event) => {
        const tab = selectedTab();
        if (!tab || (tab.type !== 'category' && tab.type !== 'search')) return;
        const maxRows = maxScrollRows(visibleItems());
        if (maxRows <= 0) return;
        event.preventDefault();
        draggingScroller = true;
        scroller.setPointerCapture(event.pointerId);
        updateScrollerFromPointer(event);
    });
    scroller.addEventListener('pointermove', (event) => {
        if (draggingScroller) updateScrollerFromPointer(event);
    });
    scroller.addEventListener('pointerup', () => { draggingScroller = false; });
    scroller.addEventListener('pointercancel', () => { draggingScroller = false; });

    function updateScrollerFromPointer(event) {
        const rect = panel.getBoundingClientRect();
        const scale = rect.height / PANEL_H || 1;
        const localY = (event.clientY - rect.top) / scale;
        const maxRows = maxScrollRows(visibleItems());
        if (maxRows <= 0) return;
        const ratio = Math.max(0, Math.min(1, (localY - SCROLLER_Y - 7.5) / (SCROLLER_TRACK - 17)));
        scrollRow = Math.round(ratio * maxRows);
        renderGrid();
    }

    window.addEventListener('resize', () => {
        if (!overlay.hidden) updateScale();
    });

    const dataReadyPromise = Promise.all([
        fetch('data/creative-tabs.json').then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }),
        fetch('data/item-names.json').then((response) => (response.ok ? response.json() : {})).catch(() => ({})),
    ]).then(([tabData, nameData]) => {
        tabs = Array.isArray(tabData.tabs) ? tabData.tabs : [];
        names = nameData && typeof nameData === 'object' ? nameData : {};
        const ids = new Set(Array.isArray(tabData.itemIds) ? tabData.itemIds : []);
        for (const tab of tabs) {
            for (const id of tab.items || []) ids.add(id);
        }
        ids.delete('air');
        allItems = [...ids];
        dataReady = true;
        buildTabs();
        selectTab(selectedKey);
        if (pendingOpen) {
            pendingOpen = false;
            openCreativeInventory();
        }
    }).catch((error) => {
        console.error('Creative inventory: failed to load data', error);
    });

    syncObtained();
    markObtained('ice');
    setInterval(() => {
        if (!overlay.hidden) refreshInventorySlots();
    }, 250);
})();