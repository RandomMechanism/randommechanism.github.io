(() => {
    const app = window.inventoryApp;
    if (!app || typeof build !== 'function') return;

    const RECIPE_URL = 'data/recipe-index.json';
    const SOUND_URL = 'assets/minecraft/sounds/block/furnace/fire_crackle.ogg';
    const CLOSE_ANIM_MS = 240;
    const BOOK_TABS = [
        { label: '搜索', icons: ['compass'], categories: null },
        { label: '食物', icons: ['cooked_porkchop'], categories: ['food'] },
        { label: '方块', icons: ['bricks'], categories: ['blocks'] },
        { label: '杂项', icons: ['lava_bucket', 'apple'], categories: ['misc'] },
    ];
    const MAIN_SLOT_IDS = Array.from({ length: 27 }, (_, index) => `main.${index}`);
    const HOTBAR_SLOT_IDS = Array.from({ length: 9 }, (_, index) => `hotbar.${index}`);
    const PLAYER_SLOT_IDS = MAIN_SLOT_IDS.concat(HOTBAR_SLOT_IDS);

    const overlay = document.createElement('div');
    overlay.className = 'furnace-overlay';
    overlay.hidden = true;

    const shell = document.createElement('div');
    shell.className = 'furnace-shell';

    const book = document.createElement('div');
    book.className = 'furnace-book';

    const panel = document.createElement('div');
    panel.className = 'furnace-panel';

    const title = document.createElement('div');
    title.className = 'furnace-title';
    title.textContent = '熔炉';

    const inventoryLabel = document.createElement('div');
    inventoryLabel.className = 'furnace-inventory-label';
    inventoryLabel.textContent = '物品栏';

    const flame = document.createElement('div');
    flame.className = 'furnace-flame';
    const flameFill = document.createElement('div');
    flameFill.className = 'furnace-flame-fill';
    flame.append(flameFill);

    const progress = document.createElement('div');
    progress.className = 'furnace-progress';
    const progressFill = document.createElement('div');
    progressFill.className = 'furnace-progress-fill';
    progress.append(progressFill);

    const bookToggle = document.createElement('button');
    bookToggle.type = 'button';
    bookToggle.className = 'recipe-book-toggle furnace-book-toggle';
    bookToggle.setAttribute('aria-label', '关闭配方书');
    bookToggle.setAttribute('aria-pressed', 'true');

    panel.append(title, inventoryLabel, flame, progress, bookToggle);
    shell.append(book, panel);
    overlay.append(shell);
    document.body.append(overlay);

    const tooltip = document.createElement('div');
    tooltip.className = 'recipe-tooltip furnace-tooltip';
    tooltip.hidden = true;
    document.body.append(tooltip);

    let names = {};
    let recipes = [];
    let tags = new Map();
    let recipeByInput = new Map();
    let dataReady = false;
    let pendingOpen = false;
    let closeTimer = 0;
    let audioBlocked = false;
    let bookView = null;
    let furnaceBookOpen = true;
    let hoveredSlot = null;
    let hoveredX = 0;
    let hoveredY = 0;

    const furnaceState = {
        input: null,
        fuel: null,
        output: null,
        burnTime: 0,
        burnDuration: 0,
        cookTime: 0,
        cookTotal: 0,
    };

    const furnaceRecords = {};
    const playerRecords = [];

    const audio = new Audio(SOUND_URL);
    audio.loop = true;
    audio.preload = 'auto';

    const FUEL_TICKS = {
        coal: 1600,
        charcoal: 1600,
        coal_block: 16000,
        lava_bucket: 20000,
        blaze_rod: 2400,
        dried_kelp_block: 4000,
        stick: 100,
        bamboo: 50,
        dead_bush: 100,
        crafting_table: 300,
        chest: 300,
        trapped_chest: 300,
        barrel: 300,
        bookshelf: 300,
        chiseled_bookshelf: 300,
        lectern: 300,
        composter: 300,
        ladder: 300,
        note_block: 300,
        jukebox: 300,
        beehive: 300,
        bee_nest: 300,
        cartography_table: 300,
        fletching_table: 300,
        smithing_table: 300,
        loom: 300,
        wooden_sword: 200,
        wooden_pickaxe: 200,
        wooden_axe: 200,
        wooden_shovel: 200,
        wooden_hoe: 200,
    };

    function nameFor(id) {
        return names[id] || String(id).replace(/_/g, ' ');
    }

    function descriptionFor(itemId) {
        const id = normalizeId(String(itemId || ''));
        if (!id.startsWith('music_disc_')) return '';
        return names[`${id}.desc`] || '';
    }

    function normalizeId(id) {
        if (typeof id !== 'string') return id;
        return id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;
    }

    async function loadNamespaceNames(recipeList) {
        const namespaces = new Set();
        const addId = (id) => {
            if (typeof id !== 'string' || id.startsWith('#')) return;
            const colon = id.indexOf(':');
            if (colon < 0) return;
            const namespace = id.slice(0, colon);
            if (namespace && namespace !== 'minecraft') namespaces.add(namespace);
        };
        for (const recipe of recipeList || []) {
            if (recipe.result) addId(recipe.result.id);
            for (const spec of recipe.ingredients || []) {
                for (const alt of Array.isArray(spec) ? spec : []) addId(alt);
            }
            for (const alt of recipe.ingredient || []) addId(alt);
            for (const spec of Object.values(recipe.key || {})) {
                for (const alt of Array.isArray(spec) ? spec : []) addId(alt);
            }
        }
        for (const stack of app.inventory.values()) addId(stack.id);
        for (const values of tags.values()) {
            for (const id of values) addId(id);
        }
        await Promise.all(Array.from(namespaces, async (namespace) => {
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

    function fuelTicks(id) {
        if (!id) return 0;
        const path = String(id).split(':').pop();
        if (Object.prototype.hasOwnProperty.call(FUEL_TICKS, path)) return FUEL_TICKS[path];
        if (/_planks$|_log$|_wood$|_stem$|_hyphae$|_fence$|_fence_gate$|_stairs$|_trapdoor$|_pressure_plate$/.test(path)) return 300;
        if (/_slab$/.test(path)) return 150;
        if (/_sapling$/.test(path)) return 100;
        if (/_door$/.test(path)) return 200;
        if (/_button$/.test(path)) return 100;
        return 0;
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
        hoveredX = event.clientX;
        hoveredY = event.clientY;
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

    function shiftPlayerSlot(slotId) {
        const stack = app.getStack(slotId);
        if (!stack) return false;
        const isFuel = fuelTicks(stack.id) > 0;
        const isSmeltable = recipeByInput.has(stack.id);
        if (isSmeltable || isFuel) {
            const key = isSmeltable ? 'input' : 'fuel';
            const target = slotStack(key);
            if (target && target.id !== stack.id) return false;
            const space = app.stackLimit(stack.id) - (target ? target.count : 0);
            const moved = Math.max(0, Math.min(space, stack.count));
            if (moved <= 0) return false;
            setSlotStack(key, target
                ? { id: target.id, count: target.count + moved }
                : { id: stack.id, count: moved });
            app.setStack(slotId, stack.count - moved > 0
                ? { id: stack.id, count: stack.count - moved }
                : null);
            tickFurnace();
            updateFurnaceUI();
            refreshPlayerSlots();
            updateBookAvailability();
            updateAudio();
            return true;
        }
        const targets = slotId.startsWith('main.') ? HOTBAR_SLOT_IDS : MAIN_SLOT_IDS;
        const remaining = app.addStackToSlots(stack, targets);
        if (remaining >= stack.count) return false;
        app.setStack(slotId, remaining > 0 ? { id: stack.id, count: remaining } : null);
        refreshPlayerSlots();
        updateBookAvailability();
        return true;
    }

    function shiftFurnaceSlot(record) {
        const stack = slotStack(record.slotKey);
        if (!stack) return false;
        const targets = record.slotKey === 'output'
            ? HOTBAR_SLOT_IDS.concat(MAIN_SLOT_IDS)
            : PLAYER_SLOT_IDS;
        const remaining = app.addStackToSlots(stack, targets);
        if (remaining >= stack.count) return false;
        setSlotStack(record.slotKey, remaining > 0 ? { id: stack.id, count: remaining } : null);
        refreshPlayerSlots();
        updateFurnaceUI();
        updateBookAvailability();
        updateAudio();
        return true;
    }

    function createSlot(kind, slotKey, appSlotId, left, top) {
        const el = document.createElement('div');
        el.className = 'slot furnace-slot';
        el.style.left = left + 'px';
        el.style.top = top + 'px';
        const css = document.createElement('div');
        css.className = 'css3d';
        const count = document.createElement('span');
        count.className = 'count';
        count.hidden = true;
        el.append(css, count);
        panel.append(el);

        const record = {
            kind,
            slotKey,
            appSlotId,
            el,
            css,
            count,
            itemId: null,
            token: 0,
        };
        if (appSlotId) el.dataset.slot = appSlotId;

        el.addEventListener('pointerdown', (event) => {
            if (event.shiftKey && event.button === 0) {
                event.preventDefault();
                event.stopPropagation();
                if (record.kind === 'player') shiftPlayerSlot(record.appSlotId);
                else shiftFurnaceSlot(record);
                return;
            }
            if (record.kind === 'player') {
                event.preventDefault();
                event.stopPropagation();
                audioBlocked = false;
                app.clickSlot(record.appSlotId, event.button === 2);
                app.moveHeldTo(event.clientX, event.clientY);
                refreshPlayerSlots();
                updateBookAvailability();
                updateAudio();
                return;
            }
            onFurnaceSlot(event, record);
        });

        el.addEventListener('mouseenter', (event) => {
            hoveredSlot = record;
            hoveredX = event.clientX;
            hoveredY = event.clientY;
            const stack = record.kind === 'player' ? app.getStack(record.appSlotId) : slotStack(record.slotKey);
            if (stack) {
                const parts = [{ text: nameFor(stack.id) }];
                const description = descriptionFor(stack.id);
                if (description) parts.push({ text: description, hint: true });
                showTooltip(parts, event);
            }
        });
        el.addEventListener('mousemove', (event) => {
            hoveredX = event.clientX;
            hoveredY = event.clientY;
            moveTooltip(event);
        });
        el.addEventListener('mouseleave', () => {
            if (hoveredSlot === record) hoveredSlot = null;
            hideTooltip();
        });

        return record;
    }

    function setSlotVisual(record, stack) {
        const itemId = stack ? stack.id : null;
        const count = stack ? stack.count : 0;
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
            console.warn('Furnace: failed to render icon', itemId, error);
        });
    }

    function slotStack(key) {
        return key === 'input' ? furnaceState.input
            : key === 'fuel' ? furnaceState.fuel
                : furnaceState.output;
    }

    function setSlotStack(key, stack) {
        if (key === 'input') furnaceState.input = stack;
        else if (key === 'fuel') furnaceState.fuel = stack;
        else furnaceState.output = stack;
    }

    function makeStack(id, count = 1) {
        if (!id) return null;
        return { id, count: Math.max(1, Math.min(app.stackLimit(id), count)) };
    }

    function setHeld(stack, event) {
        app.setHeldItem(stack);
        if (stack && event) app.moveHeldTo(event.clientX, event.clientY);
    }

    function onFurnaceSlot(event, record) {
        if (event.button !== 0 && event.button !== 2) return;
        event.preventDefault();
        event.stopPropagation();
        audioBlocked = false;
        const right = event.button === 2;
        const held = app.heldItem;
        const slot = slotStack(record.slotKey);
        const isOutput = record.slotKey === 'output';

        if (isOutput) {
            if (!slot) return;
            if (!held) {
                setHeld(slot, event);
                setSlotStack('output', null);
            } else if (held.id === slot.id) {
                const space = app.stackLimit(slot.id) - held.count;
                const moved = Math.min(space, slot.count);
                if (moved > 0) {
                    held.count += moved;
                    slot.count -= moved;
                    if (slot.count <= 0) setSlotStack('output', null);
                    setHeld(held, event);
                }
            }
            updateFurnaceUI();
            updateBookAvailability();
            updateAudio();
            return;
        }

        if (!held) {
            if (!slot) return;
            const take = right ? Math.max(1, Math.ceil(slot.count / 2)) : slot.count;
            const taken = { id: slot.id, count: take };
            slot.count -= take;
            if (slot.count <= 0) setSlotStack(record.slotKey, null);
            setHeld(taken, event);
            updateFurnaceUI();
            updateBookAvailability();
            updateAudio();
            return;
        }

        if (!slot) {
            const put = right ? 1 : held.count;
            setSlotStack(record.slotKey, makeStack(held.id, put));
            held.count -= put;
            setHeld(held.count > 0 ? held : null, event);
        } else if (slot.id === held.id) {
            const space = app.stackLimit(slot.id) - slot.count;
            const moved = Math.min(space, right ? 1 : held.count);
            if (moved > 0) {
                slot.count += moved;
                held.count -= moved;
                setHeld(held.count > 0 ? held : null, event);
            }
        } else if (!right) {
            const old = slot;
            setSlotStack(record.slotKey, held);
            setHeld(old, event);
        }
        tickFurnace();
        updateFurnaceUI();
        updateBookAvailability();
        updateAudio();
    }

    function canOutput(recipe) {
        if (!recipe) return false;
        if (!furnaceState.output) return true;
        return furnaceState.output.id === recipe.result.id
            && furnaceState.output.count + recipe.result.count <= app.stackLimit(recipe.result.id);
    }

    function tickFurnace() {
        let changed = false;
        const input = furnaceState.input;
        const recipe = input ? recipeByInput.get(input.id) : null;
        const outputOK = canOutput(recipe);

        if (furnaceState.burnTime > 0) {
            furnaceState.burnTime -= 1;
            changed = true;
        }

        if (furnaceState.burnTime <= 0 && recipe && outputOK && furnaceState.fuel) {
            const ticks = fuelTicks(furnaceState.fuel.id);
            if (ticks > 0) {
                furnaceState.fuel.count -= 1;
                if (furnaceState.fuel.count <= 0) furnaceState.fuel = null;
                furnaceState.burnDuration = ticks;
                furnaceState.burnTime = ticks;
                changed = true;
            }
        }

        if (furnaceState.burnTime > 0 && recipe && outputOK) {
            if (furnaceState.cookTotal !== recipe.cookingtime) {
                furnaceState.cookTotal = recipe.cookingtime;
                furnaceState.cookTime = 0;
            }
            furnaceState.cookTime += 1;
            changed = true;
            if (furnaceState.cookTime >= furnaceState.cookTotal) {
                furnaceState.input.count -= 1;
                if (furnaceState.input.count <= 0) furnaceState.input = null;
                if (!furnaceState.output) {
                    furnaceState.output = { id: recipe.result.id, count: recipe.result.count };
                } else {
                    furnaceState.output.count += recipe.result.count;
                }
                furnaceState.cookTime = 0;
            }
        } else {
            if (furnaceState.cookTime !== 0) {
                furnaceState.cookTime = 0;
                changed = true;
            }
            if (furnaceState.cookTotal !== 0) {
                furnaceState.cookTotal = 0;
                changed = true;
            }
        }
        return changed;
    }

    function updateFurnaceUI() {
        setSlotVisual(furnaceRecords.input, furnaceState.input);
        setSlotVisual(furnaceRecords.fuel, furnaceState.fuel);
        setSlotVisual(furnaceRecords.output, furnaceState.output);
        const burnFraction = furnaceState.burnDuration > 0
            ? Math.max(0, Math.min(1, furnaceState.burnTime / furnaceState.burnDuration))
            : 0;
        flameFill.style.height = Math.ceil(14 * burnFraction) + 'px';
        flame.hidden = burnFraction <= 0;
        const cookFraction = furnaceState.cookTotal > 0
            ? Math.max(0, Math.min(1, furnaceState.cookTime / furnaceState.cookTotal))
            : 0;
        progressFill.style.width = Math.round(24 * cookFraction) + 'px';
    }

    function refreshPlayerSlots() {
        for (const record of playerRecords) {
            setSlotVisual(record, app.getStack(record.appSlotId));
        }
    }

    function tagValues(tagRef) {
        const key = normalizeId(String(tagRef).replace(/^#/, ''));
        return tags.get(key) || [];
    }

    function resolvedIngredients(recipe) {
        const out = [];
        for (const alt of recipe.ingredient || []) {
            const id = normalizeId(alt);
            if (id.startsWith('#')) {
                for (const item of tagValues(id)) out.push(normalizeId(item));
            } else {
                out.push(id);
            }
        }
        return out;
    }

    function ingredientAvailable(recipe) {
        const ids = new Set(resolvedIngredients(recipe));
        const current = furnaceState.input;
        if (current && ids.has(current.id) && current.count < app.stackLimit(current.id)) return true;
        for (let i = 0; i < 27; i++) {
            const stack = app.getStack(`main.${i}`);
            if (stack && ids.has(stack.id)) return true;
        }
        for (let i = 0; i < 9; i++) {
            const stack = app.getStack(`hotbar.${i}`);
            if (stack && ids.has(stack.id)) return true;
        }
        return false;
    }

    function appendBookIcon(container, itemId) {
        if (!itemId) return;
        build(itemId).then((built) => {
            if (!built || !container.isConnected) return;
            container.append(built.root);
        }).catch(() => { });
    }

    function overlayInputId(recipe) {
        const ids = resolvedIngredients(recipe);
        if (!ids.length) return null;
        if (furnaceState.input && ids.includes(furnaceState.input.id)) return furnaceState.input.id;
        for (const slotId of MAIN_SLOT_IDS.concat(HOTBAR_SLOT_IDS)) {
            const stack = app.getStack(slotId);
            if (stack && ids.includes(stack.id)) return stack.id;
        }
        return ids[0];
    }

    function decorateFurnaceOverlayOption(option, recipe) {
        option.querySelector('.recipe-icon')?.remove();
        const inputId = overlayInputId(recipe);
        if (!inputId) return;
        const icon = document.createElement('div');
        icon.className = 'recipe-icon front';
        option.dataset.input = inputId;
        option.append(icon);
        appendBookIcon(icon, inputId);
    }

    function updateBookAvailability() {
        if (bookView) bookView.refreshStatus();
    }

    function renderBook() {
        if (bookView) bookView.render();
    }

    function useRecipe(recipe) {
        if (!recipe) return;
        const ids = new Set(resolvedIngredients(recipe));
        if (furnaceState.input && !ids.has(furnaceState.input.id)) return;
        if (furnaceState.input && furnaceState.input.count >= app.stackLimit(furnaceState.input.id)) return;
        let foundSlot = null;
        let foundStack = null;
        for (let i = 0; i < 27; i++) {
            const stack = app.getStack(`main.${i}`);
            if (stack && ids.has(stack.id)) {
                foundSlot = `main.${i}`;
                foundStack = stack;
                break;
            }
        }
        if (!foundSlot) {
            for (let i = 0; i < 9; i++) {
                const stack = app.getStack(`hotbar.${i}`);
                if (stack && ids.has(stack.id)) {
                    foundSlot = `hotbar.${i}`;
                    foundStack = stack;
                    break;
                }
            }
        }
        if (!foundSlot) return;
        if (foundStack.count > 1) {
            app.setStack(foundSlot, { id: foundStack.id, count: foundStack.count - 1 });
        } else {
            app.setStack(foundSlot, null);
        }
        if (!furnaceState.input) {
            furnaceState.input = { id: foundStack.id, count: 1 };
        } else {
            furnaceState.input.count += 1;
        }
        tickFurnace();
        refreshPlayerSlots();
        updateFurnaceUI();
        updateBookAvailability();
        updateAudio();
    }

    function updateAudio() {
        const active = furnaceState.burnTime > 0;
        if (!active) {
            if (!audio.paused) audio.pause();
            return;
        }
        let volume = 0.55;
        if (overlay.hidden) volume = 0.14;
        if (document.hidden) volume = 0.03;
        if (document.body.classList.contains('creative-open')) volume = Math.min(volume, 0.14);
        audio.volume = volume;
        if (audio.paused && !audioBlocked) {
            audio.play().catch(() => {
                audioBlocked = true;
            });
        }
    }

    function updateScale() {
        const frame = document.querySelector('.crafting-frame');
        const frameRect = frame ? frame.getBoundingClientRect() : null;
        const base = frameRect && frameRect.width ? frameRect.width / 176 : 3;
        const fitW = (window.innerWidth - 16) / 361;
        const fitH = (window.innerHeight - 16) / 166;
        shell.style.zoom = String(Math.max(0.5, Math.min(base, fitW, fitH)));
    }

    let scaleScheduled = false;
    function scheduleScale() {
        if (scaleScheduled) return;
        scaleScheduled = true;
        requestAnimationFrame(() => {
            scaleScheduled = false;
            if (!overlay.hidden) updateScale();
        });
    }
    if (typeof ResizeObserver === 'function') {
        const frame = document.querySelector('.crafting-frame');
        if (frame) new ResizeObserver(scheduleScale).observe(frame);
    }
    window.addEventListener('resize', scheduleScale);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleScale);

    function setFurnaceBookOpen(open) {
        furnaceBookOpen = Boolean(open);
        shell.classList.toggle('book-closed', !furnaceBookOpen);
        bookToggle.setAttribute('aria-pressed', String(furnaceBookOpen));
        bookToggle.setAttribute('aria-label', furnaceBookOpen ? '关闭配方书' : '打开配方书');
        if (!furnaceBookOpen) {
            if (bookView) bookView.closeOverlay();
            hideTooltip();
        } else if (bookView) {
            bookView.render();
        }
    }

    bookToggle.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        audioBlocked = false;
        setFurnaceBookOpen(!furnaceBookOpen);
        playClickSound();
    });
    bookToggle.addEventListener('mouseenter', (event) => {
        showTooltip([{ text: furnaceBookOpen ? '关闭配方书' : '打开配方书' }], event);
    });
    bookToggle.addEventListener('mousemove', moveTooltip);
    bookToggle.addEventListener('mouseleave', hideTooltip);

    function openFurnaceScreen() {
        if (!dataReady) {
            pendingOpen = true;
            return;
        }
        if (!overlay.hidden && overlay.classList.contains('is-open')) return;
        if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = 0;
        }
        overlay.hidden = false;
        void overlay.offsetWidth;
        overlay.classList.add('is-open');
        document.body.classList.add('furnace-open');
        window.furnaceOpen = true;
        audioBlocked = false;
        updateScale();
        updateFurnaceUI();
        refreshPlayerSlots();
        renderBook();
        updateAudio();
    }

    function closeFurnaceScreen() {
        if (overlay.hidden || closeTimer) return;
        overlay.classList.remove('is-open');
        document.body.classList.remove('furnace-open');
        window.furnaceOpen = false;
        hideTooltip();
        updateAudio();
        closeTimer = setTimeout(() => {
            overlay.hidden = true;
            closeTimer = 0;
        }, CLOSE_ANIM_MS);
    }

    window.openFurnaceScreen = openFurnaceScreen;
    window.closeFurnaceScreen = closeFurnaceScreen;

    overlay.addEventListener('pointerdown', (event) => {
        if (event.target === overlay) {
            closeFurnaceScreen();
            return;
        }
        audioBlocked = false;
        updateAudio();
    });
    document.addEventListener('keydown', (event) => {
        if (overlay.hidden) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeFurnaceScreen();
        }
    }, true);
    document.addEventListener('visibilitychange', updateAudio);

    // slots
    furnaceRecords.input = createSlot('furnace', 'input', null, 56, 17);
    furnaceRecords.fuel = createSlot('furnace', 'fuel', null, 56, 53);
    furnaceRecords.output = createSlot('furnace', 'output', null, 116, 35);
    for (let i = 0; i < 27; i++) {
        playerRecords.push(createSlot('player', null, `main.${i}`, 8 + (i % 9) * 18, 84 + Math.floor(i / 9) * 18));
    }
    for (let i = 0; i < 9; i++) {
        playerRecords.push(createSlot('player', null, `hotbar.${i}`, 8 + i * 18, 142));
    }

    Promise.all([
        fetch(RECIPE_URL).then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }),
        fetch('data/item-names.json').then((response) => (response.ok ? response.json() : {})).catch(() => ({})),
    ]).then(async ([recipeData, nameData]) => {
        names = nameData && typeof nameData === 'object' ? nameData : {};
        recipes = Array.isArray(recipeData.recipes)
            ? recipeData.recipes.filter((recipe) => recipe && recipe.type === 'smelting')
            : [];
        tags = new Map(Object.entries(recipeData.tags || {}).map(([key, values]) => [
            normalizeId(key),
            Array.isArray(values) ? values.map(normalizeId) : [],
        ]));
        await loadNamespaceNames(recipeData.recipes);
        recipeByInput = new Map();
        for (const recipe of recipes) {
            for (const alt of recipe.ingredient || []) {
                const id = normalizeId(alt);
                if (id.startsWith('#')) {
                    for (const item of tagValues(id)) {
                        if (!recipeByInput.has(item)) recipeByInput.set(item, recipe);
                    }
                } else if (!recipeByInput.has(id)) {
                    recipeByInput.set(id, recipe);
                }
            }
        }
        bookView = createRecipeBookView({
            root: book,
            recipes,
            tags,
            tabs: BOOK_TABS,
            filterDefault: false,
            filterOnText: '只显示可熔炼',
            filterOffText: '显示全部熔炼配方',
            groupKey: (recipe) => recipe.result.id,
            categoryFor: (recipe) => recipe.category || 'misc',
            canUse: (recipe) => ingredientAvailable(recipe),
            nameFor,
            itemBuilder: build,
            onActivate: (collection, recipe) => {
                audioBlocked = false;
                useRecipe(recipe);
            },
            onHover: (collection, recipe, event) => {
                const parts = [{ text: nameFor(recipe.result.id) }];
                const entries = bookView ? bookView.getDisplayedEntries(collection) : collection.entries;
                if (entries.length > 1) {
                    parts.push({ text: '共 ' + entries.length + ' 个配方', hint: true });
                    parts.push({ text: '单击鼠标右键获取更多信息' });
                }
                showTooltip(parts, event);
            },
            onMove: moveTooltip,
            onLeave: hideTooltip,
            onHint: (text, event) => showTooltip([{ text }], event),
            overlayTitle: (recipe) => resolvedIngredients(recipe).map(nameFor).join(' / '),
            decorateOverlayOption: decorateFurnaceOverlayOption,
            sound: () => {
                playClickSound();
                audioBlocked = false;
            },
        });
        dataReady = true;
        updateFurnaceUI();
        renderBook();
        if (pendingOpen) {
            pendingOpen = false;
            openFurnaceScreen();
        }
    }).catch((error) => {
        console.error('Furnace: failed to load recipes', error);
    });

    let lastTick = performance.now();
    setInterval(() => {
        const now = performance.now();
        let ticks = Math.floor((now - lastTick) / 50);
        if (ticks <= 0) return;
        lastTick += ticks * 50;
        if (ticks > 12000) {
            ticks = 12000;
            lastTick = now;
        }
        let changed = false;
        for (let i = 0; i < ticks; i++) {
            if (tickFurnace()) changed = true;
        }
        if (changed || !overlay.hidden) {
            updateFurnaceUI();
            if (!overlay.hidden) {
                refreshPlayerSlots();
                updateBookAvailability();
            }
        }
        updateAudio();
    }, 50);

    setInterval(() => {
        if (!overlay.hidden) {
            refreshPlayerSlots();
            updateBookAvailability();
        }
    }, 250);
})();
