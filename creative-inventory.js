(function () {
    const app = window.inventoryApp;
    if (!app) return;

    const PANEL_W = 195;
    const PANEL_H = 136;
    const PANEL_TOP = 28;
    const STAGE_H = 192;
    const PAGER_H = 24;
    const SHELL_H = STAGE_H + PAGER_H;
    const TABS_PER_PAGE = 10;
    const PERSISTENT_TAB_KEYS = new Set(['hotbar', 'search', 'op_blocks', 'inventory']);
    const PAGED_TAB_SLOTS = [
        { row: 'top', column: 0 },
        { row: 'top', column: 1 },
        { row: 'top', column: 2 },
        { row: 'top', column: 3 },
        { row: 'top', column: 4 },
        { row: 'bottom', column: 0 },
        { row: 'bottom', column: 1 },
        { row: 'bottom', column: 2 },
        { row: 'bottom', column: 3 },
        { row: 'bottom', column: 4 },
    ];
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
    let onlyObtained = false;
    let currentTabPage = 0;
    let tabPageCount = 1;
    let recipeData = null;
    let recipeEntries = [];
    const tagItems = new Map();
    let reachableItems = new Set();
    let recipeResultIds = new Set();
    let recipeCycleItems = new Set();
    let recipeUsedIngredients = new Set();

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

    const searchMirror = document.createElement('div');
    searchMirror.className = 'creative-search-mirror';
    searchMirror.setAttribute('aria-hidden', 'true');
    searchMirror.hidden = true;
    const searchMirrorText = document.createElement('div');
    searchMirrorText.className = 'creative-search-mirror-text';
    searchMirror.append(searchMirrorText);

    const searchMeasure = document.createElement('div');
    searchMeasure.className = 'creative-search-measure';
    document.body.append(searchMeasure);

    const onlyToggle = document.createElement('label');
    onlyToggle.className = 'creative-only-toggle';
    const onlyCheckbox = document.createElement('input');
    onlyCheckbox.type = 'checkbox';
    onlyCheckbox.className = 'creative-only-input';
    onlyCheckbox.setAttribute('aria-label', '只显示已有物品');
    const onlyBox = document.createElement('span');
    onlyBox.className = 'creative-only-box';
    const onlyLabel = document.createElement('span');
    onlyLabel.className = 'creative-only-label';
    onlyLabel.textContent = '只显示已有物品';
    onlyToggle.append(onlyCheckbox, onlyBox, onlyLabel);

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

    panel.append(titleEl, searchMirror, searchInput, onlyToggle, gridLayer, mainLayer, hotbarLayer, scroller, destroyButton);
    stage.append(panel);

    const shell = document.createElement('div');
    shell.className = 'creative-shell';

    const pager = document.createElement('div');
    pager.className = 'creative-pager';
    const previousPageButton = document.createElement('button');
    previousPageButton.type = 'button';
    previousPageButton.className = 'creative-page-button previous';
    previousPageButton.textContent = '<';
    previousPageButton.setAttribute('aria-label', '上一页');
    const nextPageButton = document.createElement('button');
    nextPageButton.type = 'button';
    nextPageButton.className = 'creative-page-button next';
    nextPageButton.textContent = '>';
    nextPageButton.setAttribute('aria-label', '下一页');
    const pageLabel = document.createElement('div');
    pageLabel.className = 'creative-page-label';
    pager.append(previousPageButton, pageLabel, nextPageButton);
    shell.append(pager, stage);
    overlay.append(shell);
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

    function appendSearchRuns(parent, text) {
        let run = '';
        let ascii = null;
        const flush = () => {
            if (!run) return;
            const span = document.createElement('span');
            span.className = ascii ? 'creative-search-ascii' : 'creative-search-unicode';
            span.textContent = run;
            parent.append(span);
            run = '';
        };
        for (const char of text) {
            const isAscii = char.codePointAt(0) < 128;
            if (ascii !== null && isAscii !== ascii) flush();
            ascii = isAscii;
            run += char;
        }
        flush();
    }

    function measureSearchText(text) {
        searchMeasure.replaceChildren();
        appendSearchRuns(searchMeasure, text);
        return searchMeasure.getBoundingClientRect().width;
    }

    function syncSearchMirrorScroll() {
        if (searchInput.hidden) return;
        const value = searchInput.value;
        if (!value) {
            searchInput.scrollLeft = 0;
            searchMirrorText.style.transform = 'translateX(0px)';
            return;
        }
        const width = searchInput.clientWidth || 80;
        const start = searchInput.selectionStart ?? value.length;
        const end = searchInput.selectionEnd ?? start;
        const caretIndex = searchInput.selectionDirection === 'backward' ? start : end;
        const caretX = measureSearchText(value.slice(0, caretIndex));
        const totalWidth = measureSearchText(value);
        let scroll = Math.max(0, Math.min(totalWidth - width, searchInput.scrollLeft || 0));
        if (totalWidth <= width) {
            scroll = 0;
        } else if (caretX < scroll + 1) {
            scroll = Math.max(0, caretX - 1);
        } else if (caretX > scroll + width - 1) {
            scroll = Math.min(totalWidth - width, caretX - width + 1);
        }
        searchInput.scrollLeft = scroll;
        const actualScroll = searchInput.scrollLeft || scroll;
        searchMirrorText.style.transform = `translateX(${-actualScroll}px)`;
    }

    function renderSearchMirror() {
        const value = searchInput.value;
        const text = value || searchInput.placeholder || '';
        searchMirror.hidden = searchInput.hidden;
        searchMirror.classList.toggle('placeholder', !value);
        searchMirrorText.replaceChildren();
        appendSearchRuns(searchMirrorText, text);
        syncSearchMirrorScroll();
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

    function descriptionFor(itemId) {
        const id = String(itemId || '').replace(/^minecraft:/, '');
        if (!id.startsWith('music_disc_')) return '';
        return names[`${id}.desc`] || '';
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

    function normalizeRecipeId(value) {
        if (typeof value !== 'string') return '';
        if (value.startsWith('#')) return '#' + normalizeRecipeId(value.slice(1));
        return value.startsWith('minecraft:') ? value.slice('minecraft:'.length) : value;
    }

    function buildRecipeGraph() {
        tagItems.clear();
        recipeEntries = [];
        recipeResultIds = new Set();
        if (!recipeData) return;
        for (const [key, values] of Object.entries(recipeData.tags || {})) {
            if (!Array.isArray(values)) continue;
            tagItems.set(normalizeRecipeId(key), values.map(normalizeRecipeId));
        }
        for (const recipe of recipeData.recipes || []) {
            const result = normalizeRecipeId(recipe.result && recipe.result.id);
            if (!result) continue;
            const groups = [];
            if (recipe.type === 'shaped') {
                const chars = new Set();
                for (const row of recipe.pattern || []) {
                    for (const char of row) if (char !== ' ') chars.add(char);
                }
                for (const char of chars) {
                    const group = recipe.key && recipe.key[char];
                    if (!Array.isArray(group)) continue;
                    groups.push(group.map(normalizeRecipeId));
                }
            } else if (recipe.type === 'shapeless') {
                for (const group of recipe.ingredients || []) {
                    if (!Array.isArray(group)) continue;
                    groups.push(group.map(normalizeRecipeId));
                }
            } else if (recipe.type === 'smelting') {
                const group = Array.isArray(recipe.ingredient) ? recipe.ingredient : [];
                if (!group.length) continue;
                groups.push(group.map(normalizeRecipeId));
            } else {
                continue;
            }
            recipeEntries.push({ result, groups });
            recipeResultIds.add(result);
        }
        buildRecipeCycles();
    }

    function buildRecipeCycles() {
        recipeUsedIngredients = new Set();
        const graph = new Map();
        const ensureNode = (id) => {
            if (!graph.has(id)) graph.set(id, new Set());
            return graph.get(id);
        };
        for (const recipe of recipeEntries) {
            ensureNode(recipe.result);
            for (const group of recipe.groups) {
                for (const ingredient of group) {
                    if (ingredient.startsWith('#')) {
                        for (const item of tagItems.get(ingredient.slice(1)) || []) {
                            recipeUsedIngredients.add(item);
                            ensureNode(item).add(recipe.result);
                        }
                    } else {
                        recipeUsedIngredients.add(ingredient);
                        ensureNode(ingredient).add(recipe.result);
                    }
                }
            }
        }

        // Tarjan SCC：同一个强连通分量里的物品可以沿配方互相循环到达。
        const indexByNode = new Map();
        const lowByNode = new Map();
        const stack = [];
        const onStack = new Set();
        let nextIndex = 0;
        const visit = (node) => {
            indexByNode.set(node, nextIndex);
            lowByNode.set(node, nextIndex);
            nextIndex += 1;
            stack.push(node);
            onStack.add(node);
            for (const next of graph.get(node) || []) {
                if (!indexByNode.has(next)) {
                    visit(next);
                    lowByNode.set(node, Math.min(lowByNode.get(node), lowByNode.get(next)));
                } else if (onStack.has(next)) {
                    lowByNode.set(node, Math.min(lowByNode.get(node), indexByNode.get(next)));
                }
            }
            if (lowByNode.get(node) !== indexByNode.get(node)) return;
            const component = [];
            let current;
            do {
                current = stack.pop();
                onStack.delete(current);
                component.push(current);
            } while (current !== node);
            if (component.length > 1 || (graph.get(node) || new Set()).has(node)) {
                for (const item of component) recipeCycleItems.add(item);
            }
        };
        for (const node of graph.keys()) {
            if (!indexByNode.has(node)) visit(node);
        }
    }

    function computeReachableItems() {
        const reachable = new Set();
        for (const id of obtained) {
            const normalized = normalizeRecipeId(id);
            if (normalized) reachable.add(normalized);
        }
        if (!recipeData) return reachable;
        const groupSatisfied = (group) => group.some((entry) => {
            if (entry.startsWith('#')) {
                const items = tagItems.get(entry.slice(1)) || [];
                return items.some((item) => reachable.has(item));
            }
            return reachable.has(entry);
        });
        let changed = true;
        while (changed) {
            changed = false;
            for (const recipe of recipeEntries) {
                if (reachable.has(recipe.result)) continue;
                if (recipe.groups.every(groupSatisfied)) {
                    reachable.add(recipe.result);
                    changed = true;
                }
            }
        }
        return reachable;
    }

    function recomputeReachable() {
        reachableItems = computeReachableItems();
    }

    function isUnobtainable(itemId) {
        if (!recipeData || !itemId) return false;
        const unlocked = obtained.has(itemId) || obtained.has(`minecraft:${itemId}`);
        return !unlocked && !reachableItems.has(normalizeRecipeId(itemId));
    }

    function recipeInfo() {
        syncObtained();
        recomputeReachable();
        const categories = {};
        const allUnobtainable = new Set();
        const allNoRecipe = new Set();
        const allCycle = new Set();
        const allNoRecipeNoUse = new Set();
        const allUnobtainableNoRecipeNoUse = new Set();
        for (const tab of tabs) {
            if (tab.type !== 'category') continue;
            const unobtainable = [];
            const seen = new Set();
            for (const itemId of tab.items || []) {
                if (!itemId || seen.has(itemId) || !isUnobtainable(itemId)) continue;
                seen.add(itemId);
                unobtainable.push(itemId);
            }
            const noRecipe = unobtainable.filter((itemId) => (
                !recipeResultIds.has(normalizeRecipeId(itemId))
            ));
            const recipeCycle = unobtainable.filter((itemId) => (
                recipeCycleItems.has(normalizeRecipeId(itemId))
            ));
            const noRecipeNoUse = [];
            const noRecipeNoUseSeen = new Set();
            if (recipeData) {
                for (const itemId of tab.items || []) {
                    if (!itemId || noRecipeNoUseSeen.has(itemId)) continue;
                    const normalized = normalizeRecipeId(itemId);
                    if (recipeResultIds.has(normalized) || recipeUsedIngredients.has(normalized)) continue;
                    noRecipeNoUseSeen.add(itemId);
                    noRecipeNoUse.push(itemId);
                }
            }
            const unobtainableNoRecipeNoUse = noRecipeNoUse.filter((itemId) => isUnobtainable(itemId));
            categories[tab.key] = {
                title: tab.title,
                unobtainable,
                noRecipe,
                recipeCycle,
                noRecipeNoUse,
                unobtainableNoRecipeNoUse,
            };
            for (const id of unobtainable) allUnobtainable.add(id);
            for (const id of noRecipe) allNoRecipe.add(id);
            for (const id of recipeCycle) allCycle.add(id);
            for (const id of noRecipeNoUse) allNoRecipeNoUse.add(id);
            for (const id of unobtainableNoRecipeNoUse) allUnobtainableNoRecipeNoUse.add(id);
        }
        return {
            categories,
            unobtainable: [...allUnobtainable],
            noRecipe: [...allNoRecipe],
            recipeCycle: [...allCycle],
            noRecipeNoUse: [...allNoRecipeNoUse],
            unobtainableNoRecipeNoUse: [...allUnobtainableNoRecipeNoUse],
        };
    }

    window.debug = window.debug && typeof window.debug === 'object' ? window.debug : {};
    window.debug.recipeInfo = recipeInfo;

    function syncObtained() {
        let changed = false;
        for (const stack of app.inventory.values()) {
            if (stack && markObtained(stack.id)) changed = true;
        }
        if (app.heldItem && markObtained(app.heldItem.id)) changed = true;
        if (changed) {
            saveObtained();
            recomputeReachable();
            if (!overlay.hidden) {
                updateLocks();
                refreshHoveredSlotTooltip();
                if (onlyObtained) renderGrid();
            }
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
        const description = descriptionFor(record.itemId);
        if (description) parts.push({ text: description, hint: true });
        if (record.kind === 'grid' && !obtained.has(record.itemId)) {
            parts.push({
                text: isUnobtainable(record.itemId) ? '不可获得' : '尚未获得',
                hint: true,
            });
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
        const unobtainable = locked && Boolean(options.unobtainable);
        record.el.classList.toggle('locked', locked);
        record.el.classList.toggle('unobtainable', unobtainable);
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
            const unobtainable = locked && isUnobtainable(record.itemId);
            record.el.classList.toggle('locked', locked);
            record.el.classList.toggle('unobtainable', unobtainable);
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
        const matchesFilter = (id) => !onlyObtained || obtained.has(id);
        if (tab.type === 'search') {
            const search = query.trim().toLowerCase();
            const pool = searchPool();
            const filtered = search
                ? pool.filter((id) => (
                    id.toLowerCase().includes(search) || nameFor(id).toLowerCase().includes(search)
                ))
                : pool;
            return filtered.filter(matchesFilter);
        }
        if (tab.type === 'category') return (tab.items || []).filter(matchesFilter);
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
            const locked = Boolean(itemId && !obtained.has(itemId));
            setSlot(gridSlots[i], itemId, {
                locked,
                unobtainable: locked && isUnobtainable(itemId),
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
        onlyToggle.classList.toggle('search', tab.type === 'search');
        onlyToggle.hidden = tab.type === 'inventory';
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
        renderSearchMirror();
    }

    function updateTabButtons() {
        for (const tab of tabs) {
            const button = tabButtons.get(tab.key);
            if (!button) continue;
            const selected = tab.key === selectedKey;
            button.classList.toggle('selected', selected);
            const row = button.dataset.spriteRow || tab.row;
            const column = Number(button.dataset.spriteColumn ?? tab.column);
            const index = Math.max(1, Math.min(7, column + 1));
            button.style.backgroundImage = `url("${SPRITE_BASE}/tab_${row}_${selected ? 'selected' : 'unselected'}_${index}.png")`;
        }
    }

    function placeTabButton(tab, row, column, alignedRight) {
        const button = tabButtons.get(tab.key);
        if (!button) return;
        button.hidden = false;
        button.classList.toggle('top', row === 'top');
        button.classList.toggle('bottom', row === 'bottom');
        button.style.left = (alignedRight
            ? PANEL_W - 27 * (7 - column) + 1
            : 27 * column) + 'px';
        button.style.top = (row === 'top' ? 0 : 160) + 'px';
        button.dataset.spriteRow = row;
        button.dataset.spriteColumn = String(column);
    }

    function updatePagerControls() {
        pageLabel.textContent = `${currentTabPage + 1} / ${tabPageCount}`;
        previousPageButton.disabled = currentTabPage <= 0;
        nextPageButton.disabled = currentTabPage >= tabPageCount - 1;
    }

    function updateTabLayout() {
        const pagedTabs = tabs.filter((tab) => !PERSISTENT_TAB_KEYS.has(tab.key));
        tabPageCount = Math.max(1, Math.ceil(pagedTabs.length / TABS_PER_PAGE));
        currentTabPage = Math.max(0, Math.min(currentTabPage, tabPageCount - 1));
        const start = currentTabPage * TABS_PER_PAGE;
        for (const tab of tabs) {
            const button = tabButtons.get(tab.key);
            if (button) button.hidden = true;
        }
        const persistentPositions = {
            hotbar: { row: 'top', column: 5 },
            search: { row: 'top', column: 6 },
            op_blocks: { row: 'bottom', column: 5 },
            inventory: { row: 'bottom', column: 6 },
        };
        for (const tab of tabs) {
            if (!PERSISTENT_TAB_KEYS.has(tab.key)) continue;
            const position = persistentPositions[tab.key];
            if (!position) continue;
            if (tab.key == 'op_blocks') continue;
            placeTabButton(tab, position.row, position.column, true);
        }
        for (let index = start; index < Math.min(pagedTabs.length, start + TABS_PER_PAGE); index++) {
            const slot = PAGED_TAB_SLOTS[index - start];
            if (!slot) continue;
            placeTabButton(pagedTabs[index], slot.row, slot.column, false);
        }
        updatePagerControls();
        updateTabButtons();
    }

    function changeTabPage(delta) {
        if (!dataReady) return;
        const next = Math.max(0, Math.min(tabPageCount - 1, currentTabPage + delta));
        if (next === currentTabPage) return;
        playClickSound();
        currentTabPage = next;
        updateTabLayout();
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
            button.className = 'creative-tab';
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
        updateTabLayout();
    }

    function updateScale() {
        const frame = document.querySelector('.crafting-frame');
        const frameRect = frame ? frame.getBoundingClientRect() : null;
        const cssScale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--item-scale')) || 3;
        const base = frameRect && frameRect.width ? frameRect.width / 176 : cssScale;
        const fitW = (window.innerWidth - 8) / PANEL_W;
        const fitH = (window.innerHeight - 8) / SHELL_H;
        shell.style.zoom = String(Math.max(0.5, Math.min(base, fitW, fitH)));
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

    previousPageButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        changeTabPage(-1);
    });
    nextPageButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        changeTabPage(1);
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
        renderSearchMirror();
    });
    searchInput.addEventListener('compositionupdate', renderSearchMirror);
    searchInput.addEventListener('compositionend', renderSearchMirror);
    searchInput.addEventListener('keyup', syncSearchMirrorScroll);
    searchInput.addEventListener('click', syncSearchMirrorScroll);
    searchInput.addEventListener('select', syncSearchMirrorScroll);
    searchInput.addEventListener('scroll', syncSearchMirrorScroll);
    searchInput.addEventListener('focus', syncSearchMirrorScroll);
    document.addEventListener('selectionchange', () => {
        if (document.activeElement === searchInput) syncSearchMirrorScroll();
    });
    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeCreativeInventory();
        }
    });

    onlyCheckbox.addEventListener('change', () => {
        onlyObtained = onlyCheckbox.checked;
        scrollRow = 0;
        renderGrid();
        playClickSound();
    });
    onlyToggle.addEventListener('mouseenter', (event) => {
        if (selectedTab() && selectedTab().type === 'search') {
            showTooltip([{ text: '只显示已有物品' }], event);
        }
    });
    onlyToggle.addEventListener('mousemove', moveTooltip);
    onlyToggle.addEventListener('mouseleave', hideTooltip);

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

    const dataReadyPromise = Promise.all([
        fetch('data/creative-tabs.json').then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }),
        fetch('data/item-names.json').then((response) => (response.ok ? response.json() : {})).catch(() => ({})),
        fetch('data/recipe-index.json')
            .then((response) => (response.ok ? response.json() : null))
            .catch(() => null),
    ]).then(([tabData, nameData, recipeIndex]) => {
        tabs = Array.isArray(tabData.tabs) ? tabData.tabs : [];
        names = nameData && typeof nameData === 'object' ? nameData : {};
        const MOD_TAB_KEY = 'elements_plus';
        const MOD_ITEM_ID = 'elements-plus:steel_pipe';
        if (!tabs.some((tab) => tab.key === MOD_TAB_KEY)) {
            tabs.push({
                key: MOD_TAB_KEY,
                title: '元素++',
                icon: MOD_ITEM_ID,
                type: 'category',
                row: 'top',
                column: 0,
                alignedRight: false,
                items: [MOD_ITEM_ID],
            });
        }
        names[MOD_ITEM_ID] = names[MOD_ITEM_ID] || '钢管';
        names.steel_pipe = names.steel_pipe || '钢管';
        recipeData = recipeIndex && Array.isArray(recipeIndex.recipes) ? recipeIndex : null;
        buildRecipeGraph();
        recomputeReachable();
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
        let info = recipeInfo();
        info.noRecipe.filter(item => !info.noRecipeNoUse.includes(item)).forEach((itemId) => {
            markObtained(itemId);
        });
        info = recipeInfo();
        info.recipeCycle.filter(item => !info.noRecipeNoUse.includes(item)).forEach((itemId) => {
            markObtained(itemId);
        });
        recomputeReachable();
    }).catch((error) => {
        console.error('Creative inventory: failed to load data', error);
    });

    syncObtained();
    setInterval(() => {
        if (!overlay.hidden) refreshInventorySlots();
    }, 250);
})();