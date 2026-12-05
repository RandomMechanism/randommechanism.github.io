(function () {
    const PAGE_SIZE = 20;
    const CYCLE_MS = 1500;
    const TOUCH_LONG_PRESS_MS = 500;

    function normalizeItemId(id) {
        if (typeof id !== 'string') return id;
        return id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;
    }

    function createRecipeBookView(options) {
        const {
            root,
            tabs: tabDefinitions = [],
            pageSize = PAGE_SIZE,
            filterDefault = true,
            filterOnText = '只显示可合成',
            filterOffText = '显示全部配方',
            groupKey = () => null,
            categoryFor = (recipe) => recipe.category || 'misc',
            canUse = () => false,
            counts = () => new Map(),
            inventoryKey = () => '',
            nameFor = (id) => String(id).replace(/_/g, ' '),
            itemBuilder = typeof build === 'function' ? build : null,
            onActivate = () => { },
            onHover = () => { },
            onMove = () => { },
            onLeave = () => { },
            onHint = () => { },
            onOverlayHover = null,
            overlayTitle = null,
            sound = () => { },
            decorateOverlayOption = null,
        } = options;
        let recipes = Array.isArray(options.recipes) ? options.recipes : [];
        let tags = options.tags instanceof Map
            ? options.tags
            : new Map(Object.entries(options.tags || {}));

        if (!root) throw new Error('Recipe book view requires a root element');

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

        const overlay = document.createElement('div');
        overlay.className = 'recipe-overlay';
        overlay.hidden = true;
        overlay.addEventListener('contextmenu', (event) => event.preventDefault());

        const iconTemplates = new Map();

        const tabButtons = [];
        for (let i = 0; i < tabDefinitions.length; i++) {
            const definition = tabDefinitions[i];
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'recipe-tab';
            button.style.top = (3 + 27 * i) + 'px';
            button.setAttribute('aria-label', definition.label);
            button.addEventListener('click', (event) => {
                event.preventDefault();
                sound();
                selectTab(i);
            });
            button.addEventListener('mouseenter', (event) => onHint(definition.label, event));
            button.addEventListener('mousemove', onMove);
            button.addEventListener('mouseleave', onLeave);
            (definition.icons || []).forEach((itemId, index) => {
                const icon = document.createElement('div');
                icon.className = 'recipe-tab-icon ' + (
                    definition.icons.length > 1 ? (index === 0 ? 'left' : 'right') : 'single'
                );
                appendIcon(icon, itemId);
                button.append(icon);
            });
            tabButtons.push(button);
            root.append(button);
        }

        const gridButtons = [];
        for (let i = 0; i < pageSize; i++) {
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
                sound();
                activateCollection(button, event);
            });
            button.addEventListener('pointerdown', (event) => {
                if (event.button !== 2) return;
                event.preventDefault();
                event.stopPropagation();
                if (button._collection) openOverlay(button, button._collection);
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
                    if (button._collection) openOverlay(button, button._collection);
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
                sound();
                activateCollection(button, event);
            });
            button.addEventListener('pointercancel', () => {
                clearTimeout(button._touchTimer);
                button._touchTimer = 0;
                button._touchLong = false;
            });
            button.addEventListener('mouseenter', (event) => {
                const collection = button._collection;
                if (!collection) return;
                const recipe = currentRecipe(collection);
                if (recipe) {
                    hoveredButton = button;
                    hoveredEvent = { clientX: event.clientX, clientY: event.clientY };
                    onHover(collection, recipe, event);
                }
            });
            button.addEventListener('mousemove', (event) => {
                if (hoveredButton === button) {
                    hoveredEvent = { clientX: event.clientX, clientY: event.clientY };
                }
                onMove(event);
            });
            button.addEventListener('mouseleave', () => {
                if (hoveredButton === button) {
                    hoveredButton = null;
                    hoveredEvent = null;
                }
                onLeave();
            });
            gridButtons.push(button);
            root.append(button);
        }

        root.append(search, magnifier, filterButton, pageNumber, previousButton, nextButton, overlay);

        let allCollections = [];
        let collectionsByTab = [];
        let visibleCollections = [];
        let selectedTab = 0;
        let page = 0;
        let totalPages = 1;
        let query = '';
        let filterUsable = Boolean(filterDefault);
        let lastInventoryKey = '';
        let lastCycleIndex = -1;
        let hoveredButton = null;
        let hoveredEvent = null;

        function setData({ recipes: nextRecipes = [], tags: nextTags = tags } = {}) {
            recipes = Array.isArray(nextRecipes) ? nextRecipes : [];
            tags = nextTags instanceof Map ? nextTags : new Map(Object.entries(nextTags || {}));
            for (const recipe of recipes) {
                normalizeRecipe(recipe);
            }
            buildCollections();
            filterUsable = Boolean(filterDefault);
            selectedTab = 0;
            page = 0;
            query = '';
            search.value = '';
            lastInventoryKey = '';
            lastCycleIndex = -1;
            refresh(true);
            updateFilterButton();
            render();
        }

        function normalizeSpec(spec) {
            if (Array.isArray(spec)) return spec.map(normalizeItemId);
            if (spec && typeof spec === 'object') {
                if (typeof spec.item === 'string') return [normalizeItemId(spec.item)];
                if (Array.isArray(spec.items)) return spec.items.map(normalizeItemId);
                if (typeof spec.tag === 'string') return ['#' + spec.tag];
            }
            return [];
        }

        function recipeSpecs(recipe) {
            const specs = [];
            if (recipe.type === 'shaped' && Array.isArray(recipe.pattern) && recipe.key) {
                for (const row of recipe.pattern) {
                    for (const char of row) {
                        if (char === ' ') continue;
                        const spec = recipe.key[char];
                        if (Array.isArray(spec)) specs.push(spec);
                    }
                }
            } else if (recipe.type === 'shapeless' && Array.isArray(recipe.ingredients)) {
                for (const spec of recipe.ingredients) {
                    if (Array.isArray(spec)) specs.push(spec);
                }
            } else if (recipe.type === 'smelting' && Array.isArray(recipe.ingredient)) {
                specs.push(recipe.ingredient);
            }
            return specs;
        }

        function candidateIds(spec) {
            const out = new Set();
            for (const alt of spec) {
                if (typeof alt !== 'string') continue;
                if (alt.startsWith('#')) {
                    for (const id of tagItems(alt)) out.add(normalizeItemId(id));
                } else {
                    out.add(normalizeItemId(alt));
                }
            }
            return Array.from(out);
        }

        function tagItems(tagRef) {
            const key = String(tagRef).replace(/^#/, '');
            return tags.get(key) || tags.get(normalizeItemId(key)) || [];
        }

        function normalizeRecipe(recipe) {
            if (!recipe || typeof recipe !== 'object') return recipe;
            if (recipe.result && typeof recipe.result === 'object') {
                recipe.result.id = normalizeItemId(recipe.result.id);
            }
            if (recipe.key && typeof recipe.key === 'object') {
                for (const symbol of Object.keys(recipe.key)) {
                    recipe.key[symbol] = normalizeSpec(recipe.key[symbol]);
                }
            }
            if (Array.isArray(recipe.ingredients)) {
                recipe.ingredients = recipe.ingredients.map(normalizeSpec);
            }
            if (Array.isArray(recipe.ingredient)) {
                recipe.ingredient = normalizeSpec(recipe.ingredient);
            }
            recipe._specs = recipeSpecs(recipe);
            recipe._candidateLists = recipe._specs.map(candidateIds);
            recipe._craftable = false;
            recipe._search = buildSearchText(recipe);
            return recipe;
        }

        function buildSearchText(recipe) {
            const parts = [recipe.result.id, nameFor(recipe.result.id), categoryFor(recipe)];
            for (const spec of recipe._specs) {
                for (const alt of spec) {
                    if (typeof alt !== 'string') continue;
                    if (alt.startsWith('#')) {
                        parts.push(alt.slice(1));
                        for (const id of tagItems(alt)) {
                            parts.push(id, nameFor(id));
                        }
                    } else {
                        parts.push(alt, nameFor(alt));
                    }
                }
            }
            return parts.join(' ').toLowerCase();
        }

        function buildCollections() {
            allCollections = [];
            const categoryMap = new Map();
            const groups = new Map();
            recipes.forEach((recipe, index) => {
                const category = categoryFor(recipe);
                if (!categoryMap.has(category)) categoryMap.set(category, []);
                const key = groupKey(recipe, category, index);
                let collection;
                if (key !== null && key !== undefined) {
                    const groupKeyFull = category + '\u0000' + key;
                    collection = groups.get(groupKeyFull);
                    if (!collection) {
                        collection = { category, group: String(key), entries: [] };
                        groups.set(groupKeyFull, collection);
                        categoryMap.get(category).push(collection);
                        allCollections.push(collection);
                    }
                } else {
                    collection = { category, group: null, entries: [] };
                    categoryMap.get(category).push(collection);
                    allCollections.push(collection);
                }
                collection.entries.push(recipe);
            });
            for (const collection of allCollections) {
                collection.searchText = collection.entries.map((recipe) => recipe._search).join(' ');
                collection.hasUsable = false;
            }
            collectionsByTab = tabDefinitions.map((definition) => {
                if (!definition.categories) return allCollections;
                return definition.categories.flatMap((category) => categoryMap.get(category) || []);
            });
        }

        function refresh(force = false) {
            const key = inventoryKey();
            if (!force && key === lastInventoryKey) return false;
            lastInventoryKey = key;
            const currentCounts = counts();
            for (const recipe of recipes) {
                recipe._craftable = Boolean(canUse(recipe, currentCounts));
            }
            for (const collection of allCollections) {
                collection.hasUsable = collection.entries.some((recipe) => recipe._craftable);
            }
            return true;
        }

        function currentSlotIndex() {
            return Math.floor(Date.now() / CYCLE_MS);
        }

        function displayedEntries(collection) {
            if (!collection) return [];
            if (!filterUsable) return collection.entries;
            const entries = collection.entries.filter((recipe) => recipe._craftable);
            return entries.length ? entries : collection.entries;
        }

        function currentRecipe(collection) {
            const entries = displayedEntries(collection);
            if (!entries.length) return null;
            return entries[currentSlotIndex() % entries.length] || null;
        }

        function visibleList() {
            let list = collectionsByTab[selectedTab] || [];
            if (query) list = list.filter((collection) => collection.searchText.includes(query));
            if (filterUsable) list = list.filter((collection) => collection.hasUsable);
            return list;
        }

        function selectTab(index) {
            if (index === selectedTab) return;
            closeOverlay();
            selectedTab = index;
            page = 0;
            hoveredButton = null;
            hoveredEvent = null;
            onLeave();
            updateTabSelection();
            render();
        }

        function updateTabSelection() {
            tabButtons.forEach((button, index) => {
                button.classList.toggle('selected', index === selectedTab);
            });
        }

        function updateFilterButton() {
            filterButton.classList.toggle('enabled', filterUsable);
            filterButton.setAttribute('aria-pressed', String(filterUsable));
            filterButton.setAttribute('aria-label', filterUsable ? filterOnText : filterOffText);
        }

        function render() {
            refresh();
            visibleCollections = visibleList();
            totalPages = Math.max(1, Math.ceil(visibleCollections.length / pageSize));
            page = Math.max(0, Math.min(page, totalPages - 1));
            updateTabSelection();
            for (let i = 0; i < pageSize; i++) {
                const button = gridButtons[i];
                const collection = visibleCollections[page * pageSize + i];
                if (!collection) {
                    button.hidden = true;
                    button.replaceChildren();
                    button._collection = null;
                    continue;
                }
                button.hidden = false;
                button._collection = collection;
                renderButton(button, collection);
            }
            pageNumber.hidden = totalPages <= 1;
            pageNumber.textContent = (page + 1) + '/' + totalPages;
            previousButton.hidden = !(totalPages > 1 && page > 0);
            nextButton.hidden = !(totalPages > 1 && page < totalPages - 1);
            lastCycleIndex = currentSlotIndex();
        }

        function renderButton(button, collection) {
            const entries = displayedEntries(collection);
            const recipe = currentRecipe(collection);
            button.className = 'recipe-button';
            button.classList.toggle('craftable', collection.hasUsable);
            button.classList.toggle('uncraftable', !collection.hasUsable);
            if (entries.length > 1) button.classList.add('many');
            if (!recipe) {
                button.hidden = true;
                button.replaceChildren();
                return;
            }
            button.hidden = false;
            button.dataset.recipe = recipe.result.id;
            button.dataset.category = collection.category || '';
            button.dataset.group = collection.group || '';
            button.setAttribute('aria-label', nameFor(recipe.result.id));
            button.replaceChildren();
            const stacked = entries.length > 1
                && entries.every((entry) => entry.result && entry.result.id === recipe.result.id);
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
                if (!button.hidden && button._collection) renderButton(button, button._collection);
            }
            if (hoveredButton && !hoveredButton.hidden && hoveredButton._collection && hoveredEvent) {
                const recipe = currentRecipe(hoveredButton._collection);
                if (recipe) onHover(hoveredButton._collection, recipe, hoveredEvent);
            }
            lastCycleIndex = currentSlotIndex();
        }

        function activateCollection(button, event) {
            const collection = button._collection;
            if (!collection) return;
            const recipe = currentRecipe(collection);
            if (!recipe) return;
            closeOverlay();
            onActivate(collection, recipe, event);
        }

        function openOverlay(button, collection) {
            const entries = displayedEntries(collection)
                .slice()
                .sort((a, b) => (b._craftable ? 1 : 0) - (a._craftable ? 1 : 0));
            if (entries.length <= 1) return;
            closeOverlay();
            hoveredButton = null;
            hoveredEvent = null;
            onLeave();
            const maxRow = entries.length <= 16 ? 4 : 5;
            const rows = Math.ceil(entries.length / maxRow);
            const width = Math.min(entries.length, maxRow) * 25 + 8;
            const height = rows * 25 + 8;
            overlay.style.width = width + 'px';
            overlay.style.height = height + 'px';
            const left = Math.max(0, Math.min(root.clientWidth - width, button.offsetLeft));
            const top = Math.max(0, Math.min(root.clientHeight - height, button.offsetTop));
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
                const title = typeof overlayTitle === 'function'
                    ? overlayTitle(recipe)
                    : nameFor(recipe.result.id);
                option.setAttribute('aria-label', title);
                const icon = document.createElement('div');
                icon.className = 'recipe-icon front';
                appendIcon(icon, recipe.result.id);
                option.append(icon);
                if (typeof decorateOverlayOption === 'function') {
                    decorateOverlayOption(option, recipe);
                }
                option.addEventListener('mouseenter', (event) => {
                    if (typeof onOverlayHover === 'function') onOverlayHover(recipe, event);
                    else onHint(title, event);
                });
                option.addEventListener('mousemove', onMove);
                option.addEventListener('mouseleave', onLeave);
                option.addEventListener('click', (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    closeOverlay();
                    onLeave();
                    onActivate(collection, recipe, event);
                    sound();
                });
                overlay.append(option);
            });
            overlay.hidden = false;
        }

        function closeOverlay() {
            overlay.hidden = true;
            overlay.replaceChildren();
        }

        function appendIcon(container, itemId) {
            if (!itemId || !itemBuilder) return;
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
                iconTemplates.set(itemId, Promise.resolve()
                    .then(() => itemBuilder(itemId))
                    .then((built) => (built ? built.root : null))
                    .catch((error) => {
                        console.warn('Recipe book: failed to render icon', itemId, error);
                        return null;
                    }));
            }
            return iconTemplates.get(itemId);
        }

        search.addEventListener('input', () => {
            closeOverlay();
            query = search.value.trim().toLowerCase();
            page = 0;
            render();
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
            closeOverlay();
            filterUsable = !filterUsable;
            onHint(filterUsable ? filterOnText : filterOffText, event);
            updateFilterButton();
            page = 0;
            render();
            sound();
        });
        filterButton.addEventListener('mouseenter', (event) => {
            onHint(filterUsable ? filterOnText : filterOffText, event);
        });
        filterButton.addEventListener('mousemove', onMove);
        filterButton.addEventListener('mouseleave', onLeave);
        previousButton.addEventListener('click', () => {
            if (page > 0) {
                closeOverlay();
                page -= 1;
                render();
            }
            sound();
        });
        previousButton.addEventListener('mouseenter', (event) => onHint('上一页', event));
        previousButton.addEventListener('mousemove', onMove);
        previousButton.addEventListener('mouseleave', onLeave);
        nextButton.addEventListener('click', () => {
            if (page + 1 < totalPages) {
                closeOverlay();
                page += 1;
                render();
            }
            sound();
        });
        nextButton.addEventListener('mouseenter', (event) => onHint('下一页', event));
        nextButton.addEventListener('mousemove', onMove);
        nextButton.addEventListener('mouseleave', onLeave);

        document.addEventListener('pointerdown', (event) => {
            if (overlay.hidden) return;
            if (overlay.contains(event.target)) return;
            if (event.target.closest && event.target.closest('.recipe-button')) return;
            closeOverlay();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') closeOverlay();
        });

        setInterval(() => {
            if (overlay.hidden && currentSlotIndex() !== lastCycleIndex) {
                refreshVisibleIcons();
            }
        }, 250);

        setData({ recipes, tags });

        return {
            setData,
            render,
            refresh,
            refreshStatus: () => {
                refresh(true);
                for (const button of gridButtons) {
                    if (!button.hidden && button._collection) {
                        button.classList.toggle('craftable', button._collection.hasUsable);
                        button.classList.toggle('uncraftable', !button._collection.hasUsable);
                    }
                }
            },
            closeOverlay,
            isOverlayOpen: () => !overlay.hidden,
            containsOverlay: (node) => overlay.contains(node),
            selectTab,
            get visibleCollections() { return visibleCollections; },
            get selectedTab() { return selectedTab; },
            get page() { return page; },
            get totalPages() { return totalPages; },
            get collections() { return allCollections; },
            getDisplayedEntries: (collection) => displayedEntries(collection),
            focusSearch: () => search.focus(),
            blurSearch: () => search.blur(),
        };
    }

    window.createRecipeBookView = createRecipeBookView;
})();
