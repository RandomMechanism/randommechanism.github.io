const DEFAULT_NAMESPACE = 'minecraft';
const ASSETS_ROOT = 'assets/';
const DATA_ROOT = 'data/';

function splitResourceId(id) {
    const text = typeof id === 'string' ? id : '';
    const colon = text.indexOf(':');
    if (colon >= 0) {
        return { namespace: text.slice(0, colon), path: text.slice(colon + 1) };
    }
    return { namespace: DEFAULT_NAMESPACE, path: text };
}

function canonicalResourceId(id) {
    const { namespace, path } = splitResourceId(id);
    return `${namespace}:${path}`;
}

const namespaceOf = (id) => splitResourceId(id).namespace;
const pathOf = (id) => splitResourceId(id).path;

function normalizeItemId(id) {
    if (typeof id !== 'string') return id;
    const prefix = DEFAULT_NAMESPACE + ':';
    return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

function assetUrl(namespace, folder, path) {
    return `${ASSETS_ROOT}${namespace}/${folder}/${path}`;
}

function modelUrl(ref) {
    const { namespace, path } = splitResourceId(ref);
    return assetUrl(namespace, 'models', path + '.json');
}

function textureUrl(ref) {
    const { namespace, path } = splitResourceId(ref);
    return assetUrl(namespace, 'textures', path + '.png');
}

const ITEM_TINTS = {
    grass_block: 0x91bd59,
    short_grass: 0x91bd59,
    tall_grass: 0x91bd59,
    fern: 0x91bd59,
    large_fern: 0x91bd59,
    oak_leaves: 0x48b518,
    jungle_leaves: 0x48b518,
    acacia_leaves: 0x48b518,
    dark_oak_leaves: 0x48b518,
    mangrove_leaves: 0x48b518,
    birch_leaves: 0x80a755,
    spruce_leaves: 0x619961,
    lily_pad: 0x208030,
    vine: 0x48b518,
};

const SPECIAL_ITEM_MODEL_FALLBACKS = {
    bee_nest: ['block/bee_nest_empty'],
    infested_stone: ['block/stone'],
    infested_cobblestone: ['block/cobblestone'],
    infested_mossy_stone_bricks: ['block/mossy_stone_bricks'],
    infested_cracked_stone_bricks: ['block/cracked_stone_bricks'],
    infested_chiseled_stone_bricks: ['block/chiseled_stone_bricks'],
    infested_stone_bricks: ['block/stone_bricks'],
    infested_deepslate: ['block/deepslate'],
    shelf_mushroom: ['block/shelf_mushroom_stage0'],
    straw_bed: ['block/straw_bed_head'],
    suspicious_gravel: ['block/suspicious_gravel_0'],
    suspicious_sand: ['block/suspicious_sand_0'],
    test_block: ['block/test_block_start'],
};

const FACE_NORMALS = {
    down: [0, -1, 0],
    up: [0, 1, 0],
    north: [0, 0, -1],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    east: [1, 0, 0],
};

const FACE_DIRECTIONS = Object.keys(FACE_NORMALS);

const FACE_CORNERS = {
    up: (x0, y0, z0, x1, y1, z1) => [
        [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0],
    ],
    down: (x0, y0, z0, x1, y1, z1) => [
        [x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0],
    ],
    north: (x0, y0, z0, x1, y1, z1) => [
        [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0],
    ],
    south: (x0, y0, z0, x1, y1, z1) => [
        [x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1],
    ],
    east: (x0, y0, z0, x1, y1, z1) => [
        [x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0],
    ],
    west: (x0, y0, z0, x1, y1, z1) => [
        [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1],
    ],
};

const FACE_SHADE = {
    up: 1,
    down: 0.4,
    north: 0.4,
    south: 0.4,
    east: 0.7,
    west: 0.7,
};

const STAIR_FACE_SHADE = {
    up: 1,
    down: 0.4,
    north: 0.7,
    south: 0.7,
    east: 0.4,
    west: 0.4,
};

const SUPERSAMPLE = 4;

const TICK_MS = 50;
const TOUCH_LONG_PRESS_MS = 500;

const STACK_LIMITS = Object.assign(
    { snowball: 16 },
    (typeof window !== 'undefined' && window.ITEM_STACK_LIMITS) || {},
);

const itemTint = (itemId) => ITEM_TINTS[itemId] || ITEM_TINTS[pathOf(itemId)] || null;

const STACK_LIMIT_RULES = [
    [/_(sword|pickaxe|axe|shovel|hoe|spear|horse_armor|nautilus_armor|helmet|chestplate|leggings|boots)$/, 1],
    [/^(bow|crossbow|trident|shield|elytra|fishing_rod|flint_and_steel|shears|brush|mace|wolf_armor)$/, 1],
    [/^music_disc_/, 1],
    [/^(potion|splash_potion|lingering_potion)$/, 1],
    [/_(boat|chest_boat|raft|chest_raft|minecart)$/, 1],
    [/(^|_)shulker_box$/, 1],
    [/(^|_)bundle$/, 1],
    [/(^|_)harness$/, 1],
    [/(^|_)bed$/, 1],
    [/(^|_)banner$/, 16],
    [/(^|_)sign$/, 16],
    [/(^|_)cushion$/, 16],
    [/^bucket$/, 16],
    [/^(egg|blue_egg|brown_egg|snowball|ender_pearl|honey_bottle|armor_stand|written_book)$/, 16],
];

const DEFAULT_STACK_LIMIT = 64;

const SHOW_SINGLE_COUNT = false;

const FONT_FAMILY = 'Minecraft';
const FONT_SOURCE = 'Minecraft.otf';
const FONT_SIZE = 9;

const graphicCache = new Map();   // itemId -> Promise<graphic|null>
const graphicValues = new Map();  // itemId -> graphic|null（已加载完成）

const canFetch = typeof fetch === 'function';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const length = (v) => Math.hypot(v[0], v[1], v[2]);
const normalize = (v) => {
    const len = length(v) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
};

let fontReady = false;
let fontLoading = null;

// -------------- RENDERER

function getGraphic(itemId) {
    if (!graphicCache.has(itemId)) {
        const promise = buildGraphic(itemId)
            .catch((error) => {
                console.error(`Failed to build graphic for item ${itemId}`, error);
            })
            .then((graphic) => {
                graphicValues.set(itemId, graphic);
                return graphic;
            });
        graphicCache.set(itemId, promise);
    }
    return graphicCache.get(itemId);
}

let itemIndexPromise = null;
function loadItemIndex() {
    if (!itemIndexPromise) {
        itemIndexPromise = fetchJSON(ASSETS_ROOT + 'minecraft/models/item-index.json')
            .then((list) => (Array.isArray(list) ? new Set(list) : null))
            .catch(() => null);
    }
    return itemIndexPromise;
}

const jsonCache = new Map();
function fetchJSON(url) {
    if (!jsonCache.has(url)) {
        jsonCache.set(url, fetch(url)
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null));
    }
    return jsonCache.get(url);
}

async function buildGraphic(itemId) {
    if (!canFetch || typeof location !== 'undefined' && location.protocol === 'file:') {
        console.warn('Cannot fetch resources in this environment; using fallback graphics for item', itemId);
        return fallbackGraphic(itemId);
    }
    const itemNamespace = namespaceOf(itemId);
    const itemPath = pathOf(itemId);
    const itemIndex = await loadItemIndex();
    let model = null;
    // 有 item 模型就用 item 模型（火把、梯子等平面方块物品）；否则用 block 模型（草方块、切石机等）
    if (itemNamespace !== DEFAULT_NAMESPACE || !itemIndex || itemIndex.has(itemPath)) {
        model = await resolveModel(`${itemNamespace}:item/${itemPath}`);
    }
    if (!model) {
        if (itemPath.startsWith('waxed_')) {
            const basePath = itemPath.slice('waxed_'.length);
            if (itemIndex && itemIndex.has(basePath)) {
                model = await resolveModel(`${itemNamespace}:item/${basePath}`);
            }
            if (!model) model = await resolveModel(`${itemNamespace}:block/${basePath}`);
        }
        if (!model && (itemId === 'piston' || itemId === 'sticky_piston')) {
            model = await resolveModel(`${itemNamespace}:block/${itemPath}_inventory`);
        } else if (!model && itemId.endsWith('_button')) {
            model = await resolveModel(`${itemNamespace}:block/${itemPath}_inventory`);
        } else if (!model && itemId.endsWith('_wall')) {
            model = await resolveModel(`${itemNamespace}:block/${itemPath}_inventory`);
        } else if (!model && itemId.endsWith('_fence')) {
            model = await resolveModel(`${itemNamespace}:block/${itemPath}_inventory`);
        } else if (!model && itemId.endsWith('_trapdoor')) {
            model = (await resolveModel(`${itemNamespace}:block/${itemPath}_bottom`))
                || (await resolveModel(`${itemNamespace}:block/${itemPath}_top`))
                || (await resolveModel(`${itemNamespace}:block/${itemPath}_open`));
        }
        if (!model) {
            const fallbacks = SPECIAL_ITEM_MODEL_FALLBACKS[itemPath] || [];
            for (const fallback of fallbacks) {
                model = await resolveModel(`${itemNamespace}:${fallback}`);
                if (model) break;
            }
        }
    }
    if (!model) model = await resolveModel(`${itemNamespace}:block/${itemPath}`);
    if (!model) return fallbackGraphic(itemId);

    if (Array.isArray(model.elements) && model.elements.length) {
        return buildModelGraphic(itemId, model);
    }

    const layers = await flatLayers(model);
    if (layers.length) return makeFlatGraphic(itemId, layers);
    return fallbackGraphic(itemId);
}

const resolvedModelCache = new Map();
function resolveModel(ref) {
    const key = canonicalResourceId(ref);
    if (!resolvedModelCache.has(key)) {
        resolvedModelCache.set(key, resolveModelInner(key, new Set()));
    }
    return resolvedModelCache.get(key);
}

async function resolveModelInner(ref, seen) {
    if (seen.has(ref)) return null;
    seen.add(ref);

    const raw = await loadRawModel(ref);
    if (!raw) return null;
    if (raw.builtin) {
        return {
            ref,
            builtin: true,
            textures: {},
            elements: null,
            display: {},
            gui_light: 'front',
        };
    }

    const parent = raw.parent ? await resolveModelInner(canonicalResourceId(raw.parent), seen) : null;
    return {
        ref,
        builtin: false,
        textures: Object.assign({}, parent ? parent.textures : {}, raw.textures || {}),
        elements: raw.elements !== undefined
            ? raw.elements
            : (parent ? parent.elements : null),
        display: Object.assign({}, parent ? parent.display : {}, raw.display || {}),
        gui_light: raw.gui_light || (parent ? parent.gui_light : 'side') || 'side',
        shade: raw.shade !== undefined ? raw.shade : (parent ? parent.shade : null),
    };
}

const rawModelCache = new Map();
function loadRawModel(ref) {
    const key = canonicalResourceId(ref);
    if (!rawModelCache.has(key)) {
        rawModelCache.set(key, (async () => {
            const { path } = splitResourceId(key);
            if (path === 'builtin/generated' || path === 'builtin/entity') {
                return { builtin: true };
            }
            return fetchJSON(modelUrl(key));
        })());
    }
    return rawModelCache.get(key);
}

async function fallbackGraphic(itemId) {
    console.warn('Using fallback graphic for item', itemId);
    const { namespace, path } = splitResourceId(itemId);
    for (const folder of ['item', 'block']) {
        const texture = await loadTexture(`${namespace}:${folder}/${path}`);
        if (texture) return makeFlatGraphic(itemId, [texture]);
    }
    return null;
}

const textureCache = new Map();
function loadTexture(rawPath) {
    const key = canonicalResourceId(rawPath);
    if (!textureCache.has(key)) textureCache.set(key, buildTexture(key));
    return textureCache.get(key);
}

async function buildTexture(ref) {
    const { namespace, path } = splitResourceId(ref);
    const img = await loadImage(textureUrl(ref));

    if (!img) return null;

    const texture = {
        path: ref,
        img,
        frameW: img.width,
        frameH: img.width,
        frames: [{ index: 0, time: 1 }],
        animated: false,
    };

    // 动态纹理是一张竖条带：宽度 = 一帧宽度，高度 = 帧数 * 帧高
    if (img.height > img.width && img.height % img.width === 0) {
        const meta = await fetchJSON(assetUrl(namespace, 'textures', path + '.png.mcmeta'));
        const animation = meta && meta.animation;
        if (animation) {
            const frameW = animation.width || img.width;
            const frameH = animation.height || frameW;
            const frameCount = Math.floor(img.height / frameH);
            const frametime = Math.max(1, animation.frametime || 1);
            const frames = Array.isArray(animation.frames)
                ? animation.frames
                : Array.from({ length: frameCount }, (_, i) => i);

            texture.frameW = frameW;
            texture.frameH = frameH;
            texture.frames = frames.map((frame) => (
                typeof frame === 'number'
                    ? { index: frame, time: frametime }
                    : { index: frame.index, time: Math.max(1, frame.time || frametime) }
            ));
            texture.animated = texture.frames.length > 1;
        }
    }
    return texture;
}

const imageCache = new Map();
function loadImage(url) {
    if (!imageCache.has(url)) {
        imageCache.set(url, new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
        }));
    }
    return imageCache.get(url);
}

async function buildModelGraphic(itemId, model) {
    const gui = (model.display && model.display.gui) || {};
    const matrix = eulerMatrix(gui.rotation || [0, 0, 0]);
    const scale = gui.scale || [1, 1, 1];
    const translation = gui.translation || [0, 0, 0];
    const tint = itemTint(itemId);
    const fixedShade = typeof model.shade === 'number' ? model.shade : null;
    const faceShade = (itemId.endsWith('_stairs') || itemId.endsWith('_fence') || itemId.endsWith('_wall')) ? STAIR_FACE_SHADE : FACE_SHADE;

    // 先收集所有面，统一把纹理加载好（保持方向顺序：down/up/north/south/west/east）
    const faces = [];
    for (const element of model.elements) {
        const defs = element.faces || {};
        for (const direction of FACE_DIRECTIONS) {
            const face = defs[direction];
            if (!face) continue;
            // 背面不渲染（和 MC 的物品渲染一致）
            if (!isFrontFacing(direction, element.rotation, matrix)) continue;
            const texturePath = resolveTextureVar(model.textures, face.texture);
            if (!texturePath) continue;
            faces.push({ element, direction, face, texturePath });
        }
    }

    const textures = await Promise.all(faces.map((entry) => loadTexture(entry.texturePath)));
    const quads = [];

    faces.forEach((entry, index) => {
        const texture = textures[index];
        if (!texture) {
            console.warn('Missing texture for item', itemId, entry.texturePath);
            return;
        }

        const { element, direction, face } = entry;
        const [x0, y0, z0] = element.from;
        const [x1, y1, z1] = element.to;
        const corners = FACE_CORNERS[direction](x0, y0, z0, x1, y1, z1);

        const rotatedCorners = corners.map((corner) => rotateElementPoint(corner, element.rotation));
        const points = rotatedCorners.map((corner) => projectPoint(corner, matrix, scale, translation));

        const depth = (points[0][2] + points[1][2] + points[2][2] + points[3][2]) / 4;

        // UV：先换到纹理像素坐标（UV 以 16 为整张纹理）
        const uvList = faceUVList(face, direction, element.from, element.to);
        const uScale = texture.frameW / 16;
        const vScale = texture.frameH / 16;
        const uvPixels = uvList.map(([u, v]) => [u * uScale, v * vScale]);

        const useTint = tint !== null && face.tintindex !== undefined && face.tintindex >= 0;

        quads.push({
            texture,
            points,
            uv: uvPixels,
            // CSS 3D 版本需要原始 3D 角点和 UV（未投影）
            corners: rotatedCorners,
            uvUnits: uvList,
            direction,
            depth,
            shade: fixedShade !== null ? fixedShade : faceShade[direction],
            tint: useTint ? tint : null,
        });
    });

    // 画家算法：远的先画；深度相同的保持模型里的先后顺序（草方块覆盖层靠这一点）
    quads.sort((a, b) => a.depth - b.depth);

    return {
        itemId,
        kind: 'model',
        quads,
        animated: quads.some((quad) => quad.texture.animated),
        gui: {
            rotation: gui.rotation || [0, 0, 0],
            scale,
            translation,
        },
    };
}

function eulerMatrix(rotation) {
    const rx = (rotation[0] || 0) * Math.PI / 180;
    const ry = (rotation[1] || 0) * Math.PI / 180;
    const rz = (rotation[2] || 0) * Math.PI / 180;

    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);

    // Rx * Ry * Rz
    return [
        [cy * cz, -cy * sz, sy],
        [sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy],
        [-cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy],
    ];
}

function isFrontFacing(direction, elementRotation, matrix) {
    const rotated = rotateVector(FACE_NORMALS[direction], elementRotation);
    return applyMatrix(matrix, rotated)[2] > 1e-9;
}

function rotateVector(vector, rotation) {
    if (!rotation) return vector;
    const angle = (rotation.angle || 0) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let [x, y, z] = vector;

    const axis = rotation.axis;
    if (axis === 'x') {
        const ny = y * cos - z * sin;
        const nz = y * sin + z * cos;
        y = ny;
        z = nz;
    } else if (axis === 'y') {
        const nx = x * cos + z * sin;
        const nz = -x * sin + z * cos;
        x = nx;
        z = nz;
    } else if (axis === 'z') {
        const nx = x * cos - y * sin;
        const ny = x * sin + y * cos;
        x = nx;
        y = ny;
    }
    return [x, y, z];
}

function applyMatrix(m, v) {
    return [
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    ];
}

function resolveTextureVar(textures, value, depth = 0) {
    if (depth > 16) return null;
    if (value && typeof value === 'object') value = value.sprite;
    if (typeof value !== 'string') return null;
    if (value.startsWith('#')) {
        return resolveTextureVar(textures, textures[value.slice(1)], depth + 1);
    }
    if (Object.prototype.hasOwnProperty.call(textures, value)) {
        return resolveTextureVar(textures, textures[value], depth + 1);
    }
    return value;
}

function rotateElementPoint(point, rotation) {
    if (!rotation) return point;
    const origin = rotation.origin || [8, 8, 8];
    const angle = (rotation.angle || 0) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = point[0] - origin[0];
    const y = point[1] - origin[1];
    const z = point[2] - origin[2];
    let nx = x;
    let ny = y;
    let nz = z;

    const axis = rotation.axis;
    if (axis === 'x') {
        ny = y * cos - z * sin;
        nz = y * sin + z * cos;
    } else if (axis === 'y') {
        nx = x * cos + z * sin;
        nz = -x * sin + z * cos;
    } else if (axis === 'z') {
        nx = x * cos - y * sin;
        ny = x * sin + y * cos;
    }
    return [nx + origin[0], ny + origin[1], nz + origin[2]];
}

function projectPoint(point, matrix, scale, translation) {
    const x = (point[0] - 8) / 16;
    const y = (point[1] - 8) / 16;
    const z = (point[2] - 8) / 16;
    const view = applyMatrix(matrix, [x * scale[0], y * scale[1], z * scale[2]]);
    const vx = view[0] + translation[0] / 16;
    const vy = view[1] + translation[1] / 16;
    const vz = view[2] + translation[2] / 16;
    return [8 + vx * 16, 8 - vy * 16, vz];
}

function baseUVList(uv) {
    const [u1, v1, u2, v2] = uv;
    return [[u1, v1], [u1, v2], [u2, v2], [u2, v1]];
}

function faceUVList(face, direction, from, to) {
    const uv = face.uv || defaultUV(direction, from, to);
    const list = baseUVList(uv);
    const steps = ((Math.round((face.rotation || 0) / 90) % 4) + 4) % 4;
    if (!steps) return list;
    return list.map((_, index) => list[(index + steps) % 4]);
}

function defaultUV(direction, from, to) {
    const [x0, y0, z0] = from;
    const [x1, y1, z1] = to;
    switch (direction) {
        case 'up':
        case 'down':
            return [x0, z0, x1, z1];
        case 'north':
        case 'south':
            return [x0, 16 - y1, x1, 16 - y0];
        case 'east':
        case 'west':
            return [z0, 16 - y1, z1, 16 - y0];
        default:
            return [0, 0, 16, 16];
    }
}

function eulerMatrix(rotation) {
    const rx = (rotation[0] || 0) * Math.PI / 180;
    const ry = (rotation[1] || 0) * Math.PI / 180;
    const rz = (rotation[2] || 0) * Math.PI / 180;

    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);

    // Rx * Ry * Rz
    return [
        [cy * cz, -cy * sz, sy],
        [sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy],
        [-cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy],
    ];
}

async function flatLayers(model) {
    const keys = Object.keys(model.textures)
        .filter((key) => /^layer\d+$/.test(key))
        .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));

    if (!keys.length) return [];
    const paths = keys
        .map((key) => resolveTextureVar(model.textures, model.textures[key]))
        .filter(Boolean);
    const textures = await Promise.all(paths.map((path) => loadTexture(path)));
    return textures.filter(Boolean);
}

function makeFlatGraphic(itemId, layers) {
    return {
        itemId,
        kind: 'flat',
        layers,
        tint: itemTint(itemId),
        animated: layers.some((layer) => layer.animated),
    };
}

function frameAt(texture, timeMs) {
    if (!texture.animated) return 0;
    let total = 0;
    for (const frame of texture.frames) total += frame.time;
    let tick = Math.floor(timeMs / TICK_MS) % total;
    for (const frame of texture.frames) {
        if (tick < frame.time) return frame.index;
        tick -= frame.time;
    }
    return texture.frames[0].index;
}

const CLOCK_FRAME_COUNT = 64;

function clockFrameForTime(date = new Date()) {
    const seconds = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
    const sinceSix = ((seconds - 12 * 3600) % 86400 + 86400) % 86400;
    return Math.min(
        CLOCK_FRAME_COUNT - 1,
        Math.floor(sinceSix / 86400 * CLOCK_FRAME_COUNT),
    );
}

function clockTextureUrl(date = new Date()) {
    const frame = String(clockFrameForTime(date)).padStart(2, '0');
    return textureUrl(`minecraft:item/clock_${frame}`);
}

function updateClockFaces(date = new Date()) {
    const frame = clockFrameForTime(date);
    const key = String(frame);
    const url = `url("${clockTextureUrl(date)}")`;
    for (const el of document.querySelectorAll('.mc-clock-face')) {
        if (el.dataset.clockFrame === key) continue;
        el.style.backgroundImage = url;
        el.dataset.clockFrame = key;
    }
}

function setClockFaceStatic(root) {
    if (!root) return;
    const url = `url("${textureUrl('minecraft:item/clock_00')}")`;
    for (const el of root.querySelectorAll('.mc-clock-face')) {
        el.style.backgroundImage = url;
        el.dataset.clockFrame = 'static';
        el.classList.remove('mc-clock-face');
    }
}

updateClockFaces();
setInterval(() => updateClockFaces(), 10000);

const COMPASS_FRAME_COUNT = 32;
const compassState = {
    heading: null,
    available: false,
    permission: 'unknown',
    listening: false,
    requested: false,
};

function compassFrameForHeading(heading) {
    const step = 360 / COMPASS_FRAME_COUNT;
    const frame = (Math.round(heading / step) + COMPASS_FRAME_COUNT / 2) % COMPASS_FRAME_COUNT;
    return ((COMPASS_FRAME_COUNT - frame) % COMPASS_FRAME_COUNT + COMPASS_FRAME_COUNT)
        % COMPASS_FRAME_COUNT;
}

function compassFrameForState() {
    if (compassState.available && Number.isFinite(compassState.heading)) {
        return compassFrameForHeading(compassState.heading);
    }
    // 没有可用方向时，和原版指南针没有有效目标一样随机乱转
    const x = new Date().getTime() / 500;
    return Math.floor(Math.sin(x) * 6 + Math.cos(x) * 6 + x * 3) % COMPASS_FRAME_COUNT;
}

function compassTextureUrl(frame = compassFrameForState()) {
    const index = String(frame).padStart(2, '0');
    return textureUrl(`minecraft:item/compass_${index}`);
}

const compassFrameData = new Map();
let compassFramesPromise = null;

function compassFrameDataUrl(frame) {
    return compassFrameData.get(frame) || null;
}

function setCompassFaceFrame(el, frame) {
    const data = compassFrameDataUrl(frame);
    if (!data) return false;
    el.style.backgroundImage = `url("${data}")`;
    el.dataset.compassFrame = String(frame);
    return true;
}

function applyCompassFrameData() {
    const liveFrame = compassFrameForState();
    for (const el of document.querySelectorAll('.mc-compass-face')) {
        setCompassFaceFrame(el, liveFrame);
    }
    for (const el of document.querySelectorAll('.mc-compass-static')) {
        setCompassFaceFrame(el, 16);
    }
}

function ensureCompassFrames() {
    if (compassFramesPromise) return compassFramesPromise;
    compassFramesPromise = Promise.all(Array.from({ length: COMPASS_FRAME_COUNT }, (_, frame) => {
        if (compassFrameData.has(frame)) return null;
        return loadImage(compassTextureUrl(frame)).then((img) => {
            if (!img) return;
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth || img.width || 16;
                canvas.height = img.naturalHeight || img.height || 16;
                const context = canvas.getContext('2d');
                if (!context) return;
                context.drawImage(img, 0, 0);
                compassFrameData.set(frame, canvas.toDataURL('image/png'));
            } catch (error) {
                // 如果画布被污染，保留网络 URL 兜底
            }
        });
    })).then(() => {
        applyCompassFrameData();
    }).catch(() => { });
    return compassFramesPromise;
}

function compassDirectionText() {
    if (!compassState.available || !Number.isFinite(compassState.heading)) {
        return '方向：未知';
    }
    const heading = ((compassState.heading % 360) + 360) % 360;
    const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const index = Math.round(heading / 45) % names.length;
    return `方向：${names[index]}（${Math.round(heading) % 360}°）`;
}

function updateCompassFaces() {
    const faces = document.querySelectorAll('.mc-compass-face');
    if (!faces.length) return;
    const frame = compassFrameForState();
    if (!compassFrameDataUrl(frame)) {
        ensureCompassFrames();
        return;
    }
    for (const el of faces) {
        if (el.dataset.compassFrame === String(frame)) continue;
        setCompassFaceFrame(el, frame);
    }
}

function setCompassFaceStatic(root) {
    if (!root) return;
    for (const el of root.querySelectorAll('.mc-compass-face')) {
        el.classList.remove('mc-compass-face');
        el.classList.add('mc-compass-static');
        if (!setCompassFaceFrame(el, 16)) {
            el.style.backgroundImage = `url("${compassTextureUrl(16)}")`;
        }
    }
}

function handleCompassOrientation(event) {
    let heading = null;
    if (Number.isFinite(event.webkitCompassHeading)) {
        heading = event.webkitCompassHeading;
    } else if ((event.absolute || event.type === 'deviceorientationabsolute') && Number.isFinite(event.alpha)) {
        heading = 360 - event.alpha;
    }
    if (heading === null) return;
    compassState.heading = ((heading % 360) + 360) % 360;
    compassState.available = true;
    compassState.lastUpdate = performance.now();
    updateCompassFaces();
}

function startCompassOrientation() {
    if (compassState.listening) return;
    compassState.listening = true;
    window.addEventListener('deviceorientationabsolute', handleCompassOrientation, true);
    window.addEventListener('deviceorientation', handleCompassOrientation, true);
}

async function requestCompassPermission() {
    startCompassOrientation();
    if (compassState.requested) return compassState.permission;
    compassState.requested = true;
    if (typeof DeviceOrientationEvent !== 'undefined'
        && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
            const result = await DeviceOrientationEvent.requestPermission();
            compassState.permission = result;
            if (result !== 'granted') {
                compassState.available = false;
                compassState.heading = null;
            }
        } catch (error) {
            compassState.permission = 'denied';
            compassState.available = false;
            compassState.heading = null;
        }
    } else {
        compassState.permission = 'granted';
    }
    return compassState.permission;
}

startCompassOrientation();
updateCompassFaces();
setInterval(updateCompassFaces, 100);

// -------------- RENDERER 3D

async function build(itemId) {
    const graphic = await getGraphic(itemId);
    if (!graphic) return null;
    return graphic.kind === 'flat' ? buildFlat(graphic) : buildModel(graphic);
}

function animate3D(faces, timeMs) {
    for (const face of faces) {
        if (!face.texture.animated) continue;
        const frame = frameAt(face.texture, timeMs);
        face.el.style.backgroundPositionY = `${face.baseY - frame * face.bgH}px`;
    }
}

function buildModel(graphic) {
    const gui = graphic.gui || {
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        translation: [0, 0, 0],
    };

    // M_css = (S R S) * diag(scale)
    const rotation = toCssRotation(eulerMatrix(gui.rotation));
    const [sx, sy, sz] = gui.scale;
    const matrix = [
        [rotation[0][0] * sx, rotation[0][1] * sy, rotation[0][2] * sz],
        [rotation[1][0] * sx, rotation[1][1] * sy, rotation[1][2] * sz],
        [rotation[2][0] * sx, rotation[2][1] * sy, rotation[2][2] * sz],
    ];
    // display translation 是 1/16 方块，换算到 CSS 后 y 轴方向相反
    const [tx, ty, tz] = gui.translation;
    const translation = [tx, -ty, tz];

    const root = document.createElement('div');
    root.className = 'mc3d-model';
    root.style.transform = `matrix3d(${matrix3d(matrix, translation)})`;

    const faces = [];
    for (const quad of graphic.quads) {
        const face = buildFace(quad);
        if (!face) continue;
        root.append(face.el);
        faces.push(face);
    }
    return { root, faces };
}

function toCssRotation(matrix) {
    return [
        [matrix[0][0], -matrix[0][1], matrix[0][2]],
        [-matrix[1][0], matrix[1][1], -matrix[1][2]],
        [matrix[2][0], -matrix[2][1], matrix[2][2]],
    ];
}

function matrix3d(matrix, translation) {
    const t = translation || [0, 0, 0];
    return [
        matrix[0][0], matrix[1][0], matrix[2][0], 0,
        matrix[0][1], matrix[1][1], matrix[2][1], 0,
        matrix[0][2], matrix[1][2], matrix[2][2], 0,
        t[0], t[1], t[2], 1,
    ].join(',');
}

function buildFace(quad) {
    const corners = quad.corners;
    const uvUnits = quad.uvUnits;
    if (!corners || !uvUnits) return null;

    // MC 坐标 -> CSS 中以模型中心为原点的坐标（y 轴向下）
    const points = corners.map(([x, y, z]) => [x - 8, 8 - y, z - 8]);

    let uMin = Infinity;
    let uMax = -Infinity;
    let vMin = Infinity;
    let vMax = -Infinity;
    for (const [u, v] of uvUnits) {
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
        if (v < vMin) vMin = v;
        if (v > vMax) vMax = v;
    }
    const du = uMax - uMin;
    const dv = vMax - vMin;
    if (du < 1e-6 || dv < 1e-6) return null;

    // 找到纹理四个角对应的几何角点（UV 旋转/镜像都被这层对应关系吸收）
    const find = (u, v) => uvUnits.findIndex(([a, b]) => (
        Math.abs(a - u) < 1e-6 && Math.abs(b - v) < 1e-6
    ));
    const iTL = find(uMin, vMin);
    const iTR = find(uMax, vMin);
    const iBL = find(uMin, vMax);
    const iBR = find(uMax, vMax);
    if (iTL < 0 || iTR < 0 || iBL < 0 || iBR < 0) return null;

    const tl = points[iTL];
    const tr = points[iTR];
    const bl = points[iBL];
    const br = points[iBR];

    const uAxis = sub(tr, tl);
    const vAxis = sub(bl, tl);
    const w = length(uAxis);
    const h = length(vAxis);
    if (w < 1e-6 || h < 1e-6) return null;

    const ux = normalize(uAxis);
    const vx = normalize(vAxis);
    const nx = cross(ux, vx);
    const center = [
        (tl[0] + br[0]) / 2,
        (tl[1] + br[1]) / 2,
        (tl[2] + br[2]) / 2,
    ];

    const face = document.createElement('div');
    face.className = 'mc3d-face';
    const localW = w * SUPERSAMPLE;
    const localH = h * SUPERSAMPLE;
    face.style.width = localW + 'px';
    face.style.height = localH + 'px';
    face.style.marginLeft = (-localW / 2) + 'px';
    face.style.marginTop = (-localH / 2) + 'px';
    // 局部轴除以 SUPERSAMPLE，配合放大后的元素尺寸，几何位置保持不变
    face.style.transform = `matrix3d(${matrix3d([
        [ux[0] / SUPERSAMPLE, vx[0] / SUPERSAMPLE, nx[0]],
        [ux[1] / SUPERSAMPLE, vx[1] / SUPERSAMPLE, nx[1]],
        [ux[2] / SUPERSAMPLE, vx[2] / SUPERSAMPLE, nx[2]],
    ], center)})`;
    face.style.backgroundImage = `url("${quad.tint !== null ? tintedImage(quad.texture, quad.tint) : quad.texture.img.src}")`;

    // UV 单位 -> 背景图显示尺寸：16 个 UV 单位对应整张帧
    const bgW = ((w * 16) / du) * SUPERSAMPLE;
    const bgH = ((h * 16) / dv) * SUPERSAMPLE;
    const frames = frameCount(quad.texture);
    face.style.backgroundSize = `${bgW}px ${bgH * frames}px`;
    face.style.backgroundPosition = `${-(uMin / 16) * bgW}px ${-(vMin / 16) * bgH}px`;

    const filters = [];
    if (quad.shade < 1) filters.push(`brightness(${quad.shade})`);
    if (filters.length) face.style.filter = filters.join(' ');

    return {
        el: face,
        texture: quad.texture,
        baseY: -(vMin / 16) * bgH,
        bgH,
    };
}

function frameCount(texture) {
    return texture.animated ? Math.max(1, Math.round(texture.img.height / texture.frameH)) : 1;
}

const tintedImageCache = new Map();
function tintedImage(texture, tint) {
    const key = `${texture.path}|${tint}`;
    if (tintedImageCache.has(key)) return tintedImageCache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = texture.img.width;
    canvas.height = texture.img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(texture.img, 0, 0);
    let image;
    try {
        image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch (error) {
        // file:// 下本地图片会污染 canvas，读不了像素；退回未染色纹理
        tintedImageCache.set(key, texture.img.src);
        return texture.img.src;
    }
    const data = image.data;
    const r = ((tint >> 16) & 0xff) / 255;
    const g = ((tint >> 8) & 0xff) / 255;
    const b = (tint & 0xff) / 255;
    for (let i = 0; i < data.length; i += 4) {
        data[i] *= r;
        data[i + 1] *= g;
        data[i + 2] *= b;
    }
    ctx.putImageData(image, 0, 0);
    const url = canvas.toDataURL();
    tintedImageCache.set(key, url);
    return url;
}

function buildFlat(graphic) {
    const root = document.createElement('div');
    root.className = 'mc3d-flat';
    const faces = [];

    for (const texture of graphic.layers) {
        const layer = document.createElement('div');
        layer.className = 'mc3d-flat-layer';
        const frames = frameCount(texture);
        if (graphic.itemId === 'clock') {
            layer.classList.add('mc-clock-face');
            layer.style.backgroundImage = `url("${clockTextureUrl()}")`;
            layer.dataset.clockFrame = String(clockFrameForTime());
        } else if (graphic.itemId === 'compass') {
            layer.classList.add('mc-compass-face');
            const frame = compassFrameForState();
            if (!setCompassFaceFrame(layer, frame)) {
                layer.style.backgroundImage = `url("${compassTextureUrl(frame)}")`;
            }
            ensureCompassFrames();
        } else {
            const url = graphic.tint !== null ? tintedImage(texture, graphic.tint) : texture.img.src;
            layer.style.backgroundImage = `url("${url}")`;
        }
        layer.style.backgroundSize = `16px ${16 * frames}px`;
        layer.style.backgroundPosition = '0px 0px';
        root.append(layer);
        faces.push({ el: layer, texture, baseY: 0, bgH: 16 });
    }
    return { root, faces };
}

// -------------- INVENTORY UI

const SIZE = 16;

const MCSlots = {
    slot(id, x, y) {
        return { id, x, y };
    },

    armor() {
        const out = [];
        for (let i = 0; i < 4; i++) out.push({ id: `armor.${i}`, x: 8, y: 8 + i * 18 });
        return out;
    },

    crafting2x2() {
        const out = [];
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 2; col++) {
                out.push({ id: `craft.${row * 2 + col}`, x: 98 + col * 18, y: 18 + row * 18 });
            }
        }
        return out;
    },

    crafting3x3() {
        const out = [];
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                out.push({ id: `craft.${row * 3 + col}`, x: 30 + col * 18, y: 17 + row * 18 });
            }
        }
        return out;
    },

    result(x, y) {
        return { id: 'craft.result', x, y };
    },

    offhand() {
        return { id: 'offhand', x: 77, y: 62 };
    },

    playerInventory() {
        const out = [];
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 9; col++) {
                out.push({ id: `main.${row * 9 + col}`, x: 8 + col * 18, y: 84 + row * 18 });
            }
        }
        for (let col = 0; col < 9; col++) {
            out.push({ id: `hotbar.${col}`, x: 8 + col * 18, y: 142 });
        }
        return out;
    },
};

function createInventory(options) {
    const {
        gui,
        fitContainer = gui,
        worldWidth = 176,
        slots: slotDefs = [],
        items = {},
        recipe = null,
        quickMove = null,
    } = options || {};

    if (!gui) throw new Error('createInventory: gui is required');
    const definitions = Array.isArray(slotDefs) ? slotDefs : [];

    /** 格子 id -> 元素 / CSS 3D 场景 / 绘制 token */
    const slots = new Map();
    const cssLayers = new Map();
    const slotCanvases = new Set();
    const countElements = new Map()
    const slotCss = new Map();
    const cssTokens = new Map();

    /** 格子 id -> 物品 id */
    const inventory = new Map();
    for (const [slotId, value] of Object.entries(items)) {
        const stack = normalizeStack(value);
        if (stack) inventory.set(slotId, stack);
    }
    /** 鼠标上拿着的物品；null 表示空手 */
    let heldItem = null;

    const recipeConfig = recipe && recipe.grid && recipe.result ? recipe : null;
    const recipeGrid = recipeConfig ? recipeConfig.grid : null;
    const recipeSlots = recipeGrid && Array.isArray(recipeGrid.slots) ? recipeGrid.slots : [];
    const recipeGridWidth = recipeGrid ? Number(recipeGrid.width) || 0 : 0;
    const recipeGridHeight = recipeGrid ? Number(recipeGrid.height) || 0 : 0;
    const recipeResultSlot = recipeConfig ? recipeConfig.result : null;
    const recipeGridSet = new Set(recipeSlots);
    const storageSlots = definitions
        .map((definition) => definition.id)
        .filter((slotId) => slotId && !recipeGridSet.has(slotId) && slotId !== recipeResultSlot);
    /** 解析后的配方索引：{ tags: Map<string, Set<string>>, recipes: [] } */
    let recipeIndex = null;
    let resolveRecipeReady = null;
    const recipeReady = new Promise((resolve) => {
        resolveRecipeReady = resolve;
    });
    /** 输出格的虚拟结果；不放进 inventory */
    let resultStack = null;
    const quickMoveGroups = Array.isArray(quickMove)
        ? quickMove
            .filter((group) => group && Array.isArray(group.slots) && Array.isArray(group.targets))
            .map((group) => ({
                slots: group.slots,
                targets: group.targets.filter((target) => Array.isArray(target)),
            }))
        : [];

    /** 输出格读虚拟结果，其它格读库存 */
    function slotStack(slotId) {
        if (recipeResultSlot && slotId === recipeResultSlot) return resultStack;
        return inventory.get(slotId) || null;
    }

    // ------------------------------------------------------------ 手持 DOM

    const heldCss = document.createElement('div');
    heldCss.className = 'held-css';
    heldCss.hidden = true;
    const heldCssScene = document.createElement('div');
    heldCssScene.className = 'css3d';
    heldCss.append(heldCssScene);

    const heldCount = document.createElement('div');
    heldCount.className = 'held-count';
    heldCount.hidden = true;
    heldCount.setAttribute('aria-hidden', 'true');

    document.body.append(heldCss, heldCount);

    // --------------------------------------------------------------- 格子

    for (const definition of definitions) {
        const { id, x, y, w = SIZE, h = SIZE } = definition;
        if (!id || slots.has(id)) continue;

        const el = document.createElement('div');
        el.className = 'slot';
        el.dataset.slot = id;
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        if (w !== SIZE) el.style.width = w + 'px';
        if (h !== SIZE) el.style.height = h + 'px';

        const count = document.createElement('span');
        count.className = 'count';
        count.setAttribute('aria-hidden', 'true');

        const cssLayer = document.createElement('div');
        cssLayer.className = 'css3d';

        el.append(count, cssLayer);
        gui.append(el);

        slots.set(id, el);
        slotCanvases.add(id);
        countElements.set(id, count);
        cssLayers.set(id, cssLayer);
    }

    function countText(count) {
        if (!(count > 0)) return '';
        if (count === 1 && !SHOW_SINGLE_COUNT) return '';
        return String(count);
    }

    function setCount(el, count) {
        const text = countText(count);
        el.textContent = text && isFontReady() ? text : '';
    }

    function paintCount(slotId) {
        const stack = slotStack(slotId);
        setCount(countElements.get(slotId), stack ? stack.count : 0);
    }

    function paintHeldCount() {
        setCount(heldCount, heldItem ? heldItem.count : 0);
        heldCount.hidden = !heldItem || !countText(heldItem.count);
    }

    // ------------------------------------------------------------- 绘制

    function paintSlotCss(slotId) {
        const layer = cssLayers.get(slotId);
        const stack = slotStack(slotId);
        const itemId = stack ? stack.id : null;
        const token = (cssTokens.get(slotId) || 0) + 1;
        cssTokens.set(slotId, token);

        if (!itemId) {
            layer.replaceChildren();
            slotCss.delete(slotId);
            return;
        }

        const cached = slotCss.get(slotId);
        if (cached && cached.itemId === itemId) return;

        layer.replaceChildren();
        slotCss.delete(slotId);

        build(itemId).then((built) => {
            const current = slotStack(slotId);
            if (cssTokens.get(slotId) !== token) return;
            if (!current || current.id !== itemId) return;
            if (!built) return;
            if (slotId === 'craft.result') {
                if (itemId === 'clock') {
                    setClockFaceStatic(built.root);
                }
                if (itemId === 'compass') {
                    setCompassFaceStatic(built.root);
                }
            }
            layer.append(built.root);
            slotCss.set(slotId, { itemId, root: built.root, faces: built.faces });
        }).catch((e) => {
            console.error(`Failed to build item ${itemId} for slot ${slotId}`, e);
        });
    }

    function paintSlot(slotId, time) {
        paintCount(slotId);
        paintSlotCss(slotId);
    }

    let heldCssToken = 0;
    let heldCssRecord = null;
    function paintHeldCss() {
        const itemId = heldItem ? heldItem.id : null;
        const token = ++heldCssToken;

        if (!itemId) {
            heldCss.hidden = true;
            heldCssScene.replaceChildren();
            heldCssRecord = null;
            return;
        }

        heldCss.hidden = false;
        if (heldCssRecord && heldCssRecord.itemId === itemId) return;

        heldCssScene.replaceChildren();
        heldCssRecord = null;

        build(itemId).then((built) => {
            if (token !== heldCssToken || !heldItem || heldItem.id !== itemId) return;
            if (!built) return;
            heldCssScene.append(built.root);
            heldCssRecord = { itemId, root: built.root, faces: built.faces };
        }).catch((e) => {
            console.error(`Failed to build item ${itemId} for held item`, e);
        });
    }

    function paintHeld(time) {
        paintHeldCount();
        paintHeldCss();
    }

    /** 让拿着的物品跟着鼠标（物品中心对齐鼠标指针） */
    function moveHeld(event) {
        heldCss.style.left = event.clientX + 'px';
        heldCss.style.top = event.clientY + 'px';
        heldCount.style.left = event.clientX + 'px';
        heldCount.style.top = event.clientY + 'px';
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

    function normalizeRecipe(rawRecipe) {
        if (!rawRecipe || typeof rawRecipe !== 'object') return rawRecipe;
        const recipe = Object.assign({}, rawRecipe);
        if (recipe.result && typeof recipe.result === 'object') {
            recipe.result = Object.assign({}, recipe.result, {
                id: normalizeItemId(recipe.result.id),
            });
        }
        if (recipe.key && typeof recipe.key === 'object') {
            recipe.key = Object.fromEntries(Object.entries(recipe.key).map(([symbol, spec]) => (
                [symbol, normalizeIngredientSpec(spec)]
            )));
        }
        if (Array.isArray(recipe.ingredients)) {
            recipe.ingredients = recipe.ingredients.map(normalizeIngredientSpec);
        }
        return recipe;
    }

    function normalizeRecipeIndex(raw) {
        const tags = new Map();
        for (const [name, values] of Object.entries((raw && raw.tags) || {})) {
            if (Array.isArray(values)) tags.set(name, new Set(values.map((id) => normalizeItemId(id))));
        }
        const recipes = raw && Array.isArray(raw.recipes)
            ? raw.recipes.map(normalizeRecipe)
            : [];
        return { tags, recipes };
    }

    function ingredientMatches(spec, itemId) {
        if (!Array.isArray(spec)) return false;
        const normalizedItem = normalizeItemId(itemId);
        for (const alt of spec) {
            if (typeof alt !== 'string') continue;
            if (alt.startsWith('#')) {
                const set = recipeIndex.tags.get(alt.slice(1));
                if (set && set.has(normalizedItem)) return true;
            } else if (normalizeItemId(alt) === normalizedItem) {
                return true;
            }
        }
        return false;
    }

    function readRecipeGrid() {
        const grid = [];
        for (let y = 0; y < recipeGridHeight; y++) {
            const row = [];
            for (let x = 0; x < recipeGridWidth; x++) {
                const slotId = recipeSlots[y * recipeGridWidth + x];
                row.push(slotId ? inventory.get(slotId) || null : null);
            }
            grid.push(row);
        }
        return grid;
    }

    function matchShapedOrientation(recipe, grid, mirrored) {
        const pattern = recipe.pattern;
        const key = recipe.key || {};
        if (!Array.isArray(pattern) || !pattern.length) return false;

        let pMinR = Infinity;
        let pMaxR = -1;
        let pMinC = Infinity;
        let pMaxC = -1;
        for (let r = 0; r < pattern.length; r++) {
            const row = pattern[r] || '';
            for (let c = 0; c < row.length; c++) {
                if (row[c] === ' ') continue;
                pMinR = Math.min(pMinR, r);
                pMaxR = Math.max(pMaxR, r);
                pMinC = Math.min(pMinC, c);
                pMaxC = Math.max(pMaxC, c);
            }
        }
        if (pMaxR < 0) return false;
        const pW = pMaxC - pMinC + 1;
        const pH = pMaxR - pMinR + 1;
        if (pW > recipeGridWidth || pH > recipeGridHeight) return false;

        let gMinR = Infinity;
        let gMaxR = -1;
        let gMinC = Infinity;
        let gMaxC = -1;
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (!grid[r][c]) continue;
                gMinR = Math.min(gMinR, r);
                gMaxR = Math.max(gMaxR, r);
                gMinC = Math.min(gMinC, c);
                gMaxC = Math.max(gMaxC, c);
            }
        }
        if (gMaxR < 0) return false;
        if (gMaxC - gMinC + 1 !== pW || gMaxR - gMinR + 1 !== pH) return false;

        for (let r = 0; r < pH; r++) {
            const patternRow = pattern[pMinR + r] || '';
            for (let c = 0; c < pW; c++) {
                const patternCol = mirrored ? pW - 1 - c : c;
                const ch = patternRow[pMinC + patternCol] || ' ';
                const stack = grid[gMinR + r][gMinC + c];
                if (ch === ' ') {
                    if (stack) return false;
                    continue;
                }
                if (!stack) return false;
                if (!ingredientMatches(key[ch], stack.id)) return false;
            }
        }
        return true;
    }

    function matchShaped(recipe, grid) {
        return matchShapedOrientation(recipe, grid, false) || matchShapedOrientation(recipe, grid, true);
    }

    function matchShapeless(recipe, grid) {
        const ingredients = recipe.ingredients;
        if (!Array.isArray(ingredients)) return false;
        const items = [];
        for (const row of grid) {
            for (const stack of row) {
                if (stack) items.push(stack.id);
            }
        }
        if (items.length !== ingredients.length) return false;

        const used = new Array(items.length).fill(false);
        function visit(index) {
            if (index === ingredients.length) return true;
            const spec = ingredients[index];
            for (let i = 0; i < items.length; i++) {
                if (used[i] || !ingredientMatches(spec, items[i])) continue;
                used[i] = true;
                if (visit(index + 1)) return true;
                used[i] = false;
            }
            return false;
        }
        return visit(0);
    }

    function findRecipe() {
        if (!recipeIndex || !recipeGridWidth || !recipeGridHeight) return null;
        const grid = readRecipeGrid();
        let any = false;
        for (const row of grid) {
            if (row.some(Boolean)) {
                any = true;
                break;
            }
        }
        if (!any) return null;

        for (const recipe of recipeIndex.recipes) {
            if (!recipe || !recipe.result) continue;
            if (recipe.type === 'shaped' && matchShaped(recipe, grid)) return recipe;
            if (recipe.type === 'shapeless' && matchShapeless(recipe, grid)) return recipe;
        }
        return null;
    }

    function refreshRecipe() {
        if (!recipeConfig || !recipeResultSlot || !slots.has(recipeResultSlot)) return;
        const recipe = findRecipe();
        const next = recipe
            ? {
                id: recipe.result.id,
                count: Math.min(
                    stackLimit(recipe.result.id),
                    Math.max(1, Math.floor(recipe.result.count) || 1),
                ),
            }
            : null;
        const same = (!next && !resultStack)
            || (next && resultStack && next.id === resultStack.id && next.count === resultStack.count);
        resultStack = next;
        if (!same) paintSlot(recipeResultSlot);
    }

    function consumeIngredients() {
        for (const slotId of recipeSlots) {
            const stack = inventory.get(slotId);
            if (!stack) continue;
            stack.count -= 1;
            if (stack.count <= 0) inventory.delete(slotId);
            paintSlot(slotId);
        }
    }

    function clearGridToStorage() {
        let movedAll = true;
        for (const slotId of recipeSlots) {
            const stack = inventory.get(slotId);
            if (!stack) continue;
            const remaining = addToTargets(stack.id, stack.count, [storageSlots]);
            if (remaining > 0) {
                stack.count = remaining;
                movedAll = false;
            } else {
                inventory.delete(slotId);
            }
            paintSlot(slotId);
        }
        return movedAll;
    }

    function ingredientCandidates(spec) {
        if (!Array.isArray(spec)) return [];
        const out = new Set();
        for (const alt of spec) {
            if (typeof alt !== 'string') continue;
            if (alt.startsWith('#')) {
                const set = recipeIndex.tags.get(alt.slice(1));
                if (set) for (const id of set) out.add(id);
            } else {
                out.add(alt);
            }
        }
        return Array.from(out);
    }

    function recipePlacements(recipe) {
        const placements = [];
        if (recipe.type === 'shaped') {
            const pattern = recipe.pattern;
            const key = recipe.key || {};
            if (!Array.isArray(pattern) || !pattern.length) return placements;
            let minR = Infinity;
            let maxR = -1;
            let minC = Infinity;
            let maxC = -1;
            for (let r = 0; r < pattern.length; r++) {
                for (let c = 0; c < pattern[r].length; c++) {
                    if (pattern[r][c] === ' ') continue;
                    minR = Math.min(minR, r);
                    maxR = Math.max(maxR, r);
                    minC = Math.min(minC, c);
                    maxC = Math.max(maxC, c);
                }
            }
            if (maxR < 0) return placements;
            const w = maxC - minC + 1;
            const h = maxR - minR + 1;
            if (w > recipeGridWidth || h > recipeGridHeight) return placements;
            const startX = w < recipeGridWidth / 2
                ? Math.floor(recipeGridWidth / 2 - w / 2) : 0;
            const startY = h < recipeGridHeight / 2
                ? Math.floor(recipeGridHeight / 2 - h / 2) : 0;
            for (let r = 0; r < h; r++) {
                const row = pattern[minR + r];
                for (let c = 0; c < w; c++) {
                    const ch = row[minC + c];
                    if (ch === ' ' || !ch || !key[ch]) continue;
                    placements.push({
                        slotId: recipeSlots[(startY + r) * recipeGridWidth + startX + c],
                        spec: key[ch],
                    });
                }
            }
        } else if (Array.isArray(recipe.ingredients)) {
            const count = Math.min(recipe.ingredients.length, recipeSlots.length);
            for (let i = 0; i < count; i++) {
                placements.push({ slotId: recipeSlots[i], spec: recipe.ingredients[i] });
            }
        }
        return placements.filter((placement) => placement.slotId);
    }

    function gridBounds(grid) {
        let minR = Infinity;
        let maxR = -1;
        let minC = Infinity;
        let maxC = -1;
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (!grid[r][c]) continue;
                minR = Math.min(minR, r);
                maxR = Math.max(maxR, r);
                minC = Math.min(minC, c);
                maxC = Math.max(maxC, c);
            }
        }
        return { minR, maxR, minC, maxC, width: maxC - minC + 1, height: maxR - minR + 1 };
    }

    function addOneSetToGrid(recipe) {
        const grid = readRecipeGrid();
        const placements = [];
        if (recipe.type === 'shaped') {
            const normal = matchShapedOrientation(recipe, grid, false);
            const mirrored = !normal && matchShapedOrientation(recipe, grid, true);
            if (!normal && !mirrored) return null;
            const pattern = recipe.pattern;
            const key = recipe.key || {};
            let pMinR = Infinity;
            let pMaxR = -1;
            let pMinC = Infinity;
            let pMaxC = -1;
            for (let r = 0; r < pattern.length; r++) {
                for (let c = 0; c < pattern[r].length; c++) {
                    if (pattern[r][c] === ' ') continue;
                    pMinR = Math.min(pMinR, r);
                    pMaxR = Math.max(pMaxR, r);
                    pMinC = Math.min(pMinC, c);
                    pMaxC = Math.max(pMaxC, c);
                }
            }
            if (pMaxR < 0) return null;
            const pW = pMaxC - pMinC + 1;
            const pH = pMaxR - pMinR + 1;
            const bounds = gridBounds(grid);
            for (let r = 0; r < pH; r++) {
                const patternRow = pattern[pMinR + r] || '';
                for (let c = 0; c < pW; c++) {
                    const patternCol = mirrored ? pW - 1 - c : c;
                    const ch = patternRow[pMinC + patternCol] || ' ';
                    if (ch === ' ' || !key[ch]) continue;
                    const stack = grid[bounds.minR + r][bounds.minC + c];
                    if (!stack) return null;
                    placements.push({
                        slotId: recipeSlots[(bounds.minR + r) * recipeGridWidth
                            + bounds.minC + c],
                        spec: key[ch],
                    });
                }
            }
        } else if (Array.isArray(recipe.ingredients)) {
            if (!matchShapeless(recipe, grid)) return null;
            for (let r = 0; r < recipeGridHeight; r++) {
                for (let c = 0; c < recipeGridWidth; c++) {
                    if (!grid[r][c]) continue;
                    placements.push({
                        slotId: recipeSlots[r * recipeGridWidth + c],
                        spec: null,
                    });
                }
            }
        } else {
            return null;
        }

        if (!placements.length) return null;
        const additions = [];
        for (const placement of placements) {
            const stack = inventory.get(placement.slotId);
            if (!stack) return null;
            if (placement.spec && !ingredientMatches(placement.spec, stack.id)) return null;
            if (stack.count >= stackLimit(stack.id)) {
                return { ok: false, reason: 'full' };
            }
            additions.push({ slotId: placement.slotId, id: stack.id });
        }

        const counts = availableStorageCounts();
        const needed = new Map();
        for (const addition of additions) {
            needed.set(addition.id, (needed.get(addition.id) || 0) + 1);
        }
        for (const [id, count] of needed) {
            if ((counts.get(id) || 0) < count) return { ok: false, reason: 'missing' };
        }

        for (const [id, count] of needed) {
            takeFromStorage(id, count);
        }
        for (const addition of additions) {
            const stack = inventory.get(addition.slotId);
            stack.count += 1;
            paintSlot(addition.slotId);
        }
        refreshRecipe();
        return { ok: true, sets: 1, added: true };
    }

    function findAssignment(placements, sets, counts, ingredientLists) {
        const remaining = new Map(counts);
        const chosen = new Map();
        const order = placements
            .map((placement, index) => ({ placement, index, candidates: ingredientLists[index] }))
            .sort((a, b) => a.candidates.length - b.candidates.length);
        let nodes = 0;

        function visit(pos) {
            if (pos >= order.length) return true;
            if (++nodes > 20000) return false;
            const { placement, index, candidates } = order[pos];
            const viable = candidates
                .filter((id) => (remaining.get(id) || 0) >= sets)
                .sort((a, b) => (remaining.get(b) || 0) - (remaining.get(a) || 0));
            for (const id of viable) {
                remaining.set(id, remaining.get(id) - sets);
                chosen.set(index, id);
                if (visit(pos + 1)) return true;
                chosen.delete(index);
                remaining.set(id, remaining.get(id) + sets);
            }
            return false;
        }

        return visit(0) ? chosen : null;
    }

    function maxCraftableSets(placements, counts, ingredientLists) {
        let max = 64;
        for (const candidates of ingredientLists) {
            let total = 0;
            for (const id of candidates) total += counts.get(id) || 0;
            max = Math.min(max, total);
        }
        if (max <= 0) return 0;
        let low = 0;
        let high = max;
        while (low < high) {
            const mid = Math.ceil((low + high) / 2);
            if (findAssignment(placements, mid, counts, ingredientLists)) low = mid;
            else high = mid - 1;
        }
        return low;
    }

    function takeFromStorage(itemId, count) {
        let remaining = count;
        for (const slotId of storageSlots) {
            const stack = inventory.get(slotId);
            if (!stack || stack.id !== itemId) continue;
            const take = Math.min(stack.count, remaining);
            stack.count -= take;
            remaining -= take;
            if (stack.count <= 0) inventory.delete(slotId);
            paintSlot(slotId);
            if (remaining <= 0) break;
        }
        return remaining <= 0;
    }

    function placeRecipe(recipe, useMaxItems) {
        if (!recipeConfig || !recipeIndex || !recipe) return { ok: false };
        if (!useMaxItems) {
            const added = addOneSetToGrid(recipe);
            if (added) return added;
        }
        const placements = recipePlacements(recipe);
        if (!placements.length) return { ok: false };
        const cleared = clearGridToStorage();
        refreshRecipe();
        if (!cleared) return { ok: false, reason: 'no-room' };

        const counts = availableStorageCounts();
        const ingredientLists = placements.map((placement) => (
            ingredientCandidates(placement.spec).filter((id) => (counts.get(id) || 0) > 0)
        ));
        if (ingredientLists.some((list) => list.length === 0)) {
            return { ok: false, ghost: true };
        }

        let sets = 0;
        let assignment = null;
        if (useMaxItems) {
            sets = maxCraftableSets(placements, counts, ingredientLists);
            if (sets > 0) assignment = findAssignment(placements, sets, counts, ingredientLists);
        } else {
            assignment = findAssignment(placements, 1, counts, ingredientLists);
            if (assignment) sets = 1;
        }
        if (!assignment || sets < 1) return { ok: false, ghost: true };

        // 合成格里的每一格也受该物品堆叠上限约束（例如雪球 16）
        for (const id of assignment.values()) {
            sets = Math.min(sets, stackLimit(id));
        }

        const totals = new Map();
        for (const id of assignment.values()) {
            totals.set(id, (totals.get(id) || 0) + sets);
        }
        for (const [id, count] of totals) {
            takeFromStorage(id, count);
        }
        for (let i = 0; i < placements.length; i++) {
            const slotId = placements[i].slotId;
            inventory.set(slotId, { id: assignment.get(i), count: sets });
            paintSlot(slotId);
        }
        refreshRecipe();
        return { ok: true, sets };
    }

    function availableStorageCounts() {
        const counts = new Map();
        for (const slotId of storageSlots) {
            const stack = inventory.get(slotId);
            if (!stack) continue;
            counts.set(stack.id, (counts.get(stack.id) || 0) + stack.count);
        }
        return counts;
    }

    function takeRecipeResult(right) {
        if (right || !resultStack) return false;
        const limit = stackLimit(resultStack.id);
        const count = Math.min(resultStack.count, limit);

        if (!heldItem) {
            heldItem = { id: resultStack.id, count };
        } else {
            if (heldItem.id !== resultStack.id) return false;
            const space = limit - heldItem.count;
            if (space <= 0 || count > space) return false;
            heldItem.count += count;
        }

        if (normalizeItemId(resultStack.id) === 'compass') requestCompassPermission();
        consumeIngredients();
        refreshRecipe();
        paintHeld();
        return true;
    }

    function quickMoveGroupFor(slotId) {
        for (const group of quickMoveGroups) {
            if (group.slots.includes(slotId)) return group;
        }
        return null;
    }

    function targetCapacity(itemId, targets) {
        const limit = stackLimit(itemId);
        let capacity = 0;
        for (const target of targets) {
            for (const slotId of target) {
                const stack = inventory.get(slotId);
                if (!stack) capacity += limit;
                else if (stack.id === itemId) capacity += Math.max(0, limit - stack.count);
            }
        }
        return capacity;
    }

    function addToTargets(itemId, count, targets) {
        const limit = stackLimit(itemId);
        let remaining = count;
        const changed = new Set();

        for (const target of targets) {
            for (const slotId of target) {
                if (remaining <= 0) break;
                const stack = inventory.get(slotId);
                if (!stack || stack.id !== itemId || stack.count >= limit) continue;
                const move = Math.min(limit - stack.count, remaining);
                stack.count += move;
                remaining -= move;
                changed.add(slotId);
            }
            if (remaining <= 0) break;
        }

        for (const target of targets) {
            for (const slotId of target) {
                if (remaining <= 0) break;
                if (inventory.get(slotId)) continue;
                const move = Math.min(limit, remaining);
                inventory.set(slotId, { id: itemId, count: move });
                remaining -= move;
                changed.add(slotId);
            }
            if (remaining <= 0) break;
        }

        for (const slotId of changed) paintSlot(slotId);
        return remaining;
    }

    function quickMoveResult(targets) {
        if (!resultStack) return false;
        const itemId = resultStack.id;
        let crafted = 0;

        while (resultStack && resultStack.id === itemId) {
            const count = Math.min(resultStack.count, stackLimit(itemId));
            if (targetCapacity(itemId, targets) < count) break;
            const remaining = addToTargets(itemId, count, targets);
            if (remaining > 0) break;
            if (crafted === 0 && normalizeItemId(itemId) === 'compass') requestCompassPermission();
            consumeIngredients();
            refreshRecipe();
            crafted += 1;
        }
        return crafted > 0;
    }

    function performQuickMove(slotId) {
        const group = quickMoveGroupFor(slotId);
        if (!group) return false;

        if (recipeResultSlot && slotId === recipeResultSlot) {
            return quickMoveResult(group.targets);
        }

        const stack = inventory.get(slotId);
        if (!stack) return false;

        const remaining = addToTargets(stack.id, stack.count, group.targets);
        const moved = stack.count - remaining;
        if (moved <= 0) return false;

        stack.count = remaining;
        if (stack.count <= 0) inventory.delete(slotId);
        paintSlot(slotId);

        const touchesGrid = recipeGridSet.has(slotId)
            || group.targets.some((target) => target.some((targetSlot) => recipeGridSet.has(targetSlot)));
        if (touchesGrid) refreshRecipe();
        return true;
    }

    // ------------------------------------------------------------- 交互

    function applyClick(slotId, right) {
        if (recipeResultSlot && slotId === recipeResultSlot) {
            return takeRecipeResult(right);
        }
        const changed = applySlotClick(slotId, right);
        if (changed && recipeGridSet.has(slotId)) refreshRecipe();
        return changed;
    }

    function applySlotClick(slotId, right) {
        const stack = inventory.get(slotId) || null;

        // 空手
        if (!heldItem) {
            if (!stack) return false;
            const take = right ? Math.ceil(stack.count / 2) : stack.count;
            heldItem = { id: stack.id, count: take };
            stack.count -= take;
            if (stack.count <= 0) inventory.delete(slotId);
            return true;
        }

        // 目标为空气
        if (!stack) {
            if (right) {
                inventory.set(slotId, { id: heldItem.id, count: 1 });
                heldItem.count -= 1;
                if (heldItem.count <= 0) heldItem = null;
            } else {
                inventory.set(slotId, heldItem);
                heldItem = null;
            }
            return true;
        }

        // 目标同种物品
        if (stack.id === heldItem.id) {
            const limit = stackLimit(stack.id);
            if (right) {
                if (stack.count >= limit) return false;
                stack.count += 1;
                heldItem.count -= 1;
            } else {
                const space = limit - stack.count;
                if (space <= 0) return false;
                const move = Math.min(space, heldItem.count);
                stack.count += move;
                heldItem.count -= move;
            }
            if (heldItem.count <= 0) heldItem = null;
            return true;
        }

        // 目标不同种物品：左键交换，右键无效
        if (right) return false;
        inventory.set(slotId, heldItem);
        heldItem = stack;
        return true;
    }

    let touchPress = null;
    function clearTouchPress() {
        if (!touchPress) return;
        clearTimeout(touchPress.timer);
        touchPress = null;
    }

    gui.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'touch') {
            const slot = event.target.closest('.slot');
            if (!slot) return;
            event.preventDefault();
            clearTouchPress();
            const press = {
                slotId: slot.dataset.slot,
                long: false,
                startX: event.clientX,
                startY: event.clientY,
                timer: 0,
            };
            press.timer = setTimeout(() => {
                if (touchPress !== press) return;
                press.long = true;
                const changed = applyClick(press.slotId, true);
                if (changed) {
                    paintSlot(press.slotId);
                    paintHeld();
                }
                moveHeld(event);
            }, TOUCH_LONG_PRESS_MS);
            touchPress = press;
            moveHeld(event);
            return;
        }

        if (event.button !== 0 && event.button !== 2) return;

        const slot = event.target.closest('.slot');
        if (!slot) return; // 点在面板空白处，什么都不做

        event.preventDefault();
        const slotId = slot.dataset.slot;
        if (event.shiftKey && event.button === 0) {
            performQuickMove(slotId);
        } else {
            const changed = applyClick(slotId, event.button === 2);
            if (changed) {
                paintSlot(slotId);
                paintHeld();
            }
        }
        moveHeld(event);
    });

    gui.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'touch' || !touchPress) return;
        if (Math.hypot(event.clientX - touchPress.startX, event.clientY - touchPress.startY) > 10) {
            clearTouchPress();
        }
    });

    gui.addEventListener('pointerup', (event) => {
        if (event.pointerType !== 'touch' || !touchPress) return;
        const press = touchPress;
        clearTouchPress();
        if (press.long) return;
        const changed = applyClick(press.slotId, false);
        if (changed) {
            paintSlot(press.slotId);
            paintHeld();
        }
        moveHeld(event);
    });

    gui.addEventListener('pointercancel', clearTouchPress);

    document.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('pointermove', (event) => {
        if (heldItem) moveHeld(event);
    });

    // ------------------------------------------------------- 动画

    let lastAnimationBucket = -1;
    function animate(now) {
        const bucket = Math.floor(now / 50);
        if (bucket !== lastAnimationBucket) {
            lastAnimationBucket = bucket;
            for (const record of slotCss.values()) {
                animate3D(record.faces, now);
            }
            if (heldCssRecord) animate3D(heldCssRecord.faces, now);
        }
        requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);

    // ------------------------------------------------- 缩放 / 分辨率

    /** 测量显示尺寸，同步 --item-scale、画布分辨率（以及 gui 的 transform） */
    function syncScale() {
        const rect = fitContainer.getBoundingClientRect();
        if (!rect.width) return;

        const scale = rect.width / worldWidth;
        document.documentElement.style.setProperty('--item-scale', String(scale));

        // fitContainer 只是“尺寸来源”时，用 transform 把 176x166 的世界缩放到它
        if (fitContainer !== gui) {
            gui.style.zoom = scale;
        }
    }

    let scaleObserver = null;
    let scaleScheduled = false;

    /** 把连续的 resize 回调合并到一帧，避免平滑缩放时反复重绘所有画布 */
    function scheduleScaleSync() {
        if (scaleScheduled) return;
        scaleScheduled = true;
        requestAnimationFrame(() => {
            scaleScheduled = false;
            syncScale();
        });
    }

    if (typeof ResizeObserver === 'function') {
        scaleObserver = new ResizeObserver(scheduleScaleSync);
        scaleObserver.observe(fitContainer);
    }
    window.addEventListener('resize', scheduleScaleSync);
    syncScale();

    function setRenderMode() {
        document.body.classList.add('mode-css3d');
        for (const slotId of slotCanvases.keys()) paintSlot(slotId);
        paintHeld();
    }

    loadFont().then((ok) => {
        if (!ok) return;
        for (const slotId of slots.keys()) paintCount(slotId);
        paintHeldCount();
    });

    if (recipeConfig) {
        const recipeIndexUrl = recipeConfig.index || (DATA_ROOT + 'recipe-index.json');
        fetch(recipeIndexUrl)
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            })
            .then((raw) => {
                recipeIndex = normalizeRecipeIndex(raw);
                refreshRecipe();
                resolveRecipeReady(true);
            })
            .catch(() => {
                resolveRecipeReady(false);
            });
    } else {
        resolveRecipeReady(true);
    }

    // ---------------------------------------------------------- 提示

    if (location.protocol === 'file:') {
        const notice = document.createElement('p');
        notice.className = 'notice';
        notice.innerHTML = '3D 模型需要 HTTP 环境，请用本地服务器打开本页（如 <code>python -m http.server</code>）';
        document.body.append(notice);
    }

    return {
        inventory,
        slots,
        slotCss,
        stackLimit,
        getStack(slotId) {
            return slotStack(slotId);
        },
        setStack(slotId, value) {
            if (recipeResultSlot && slotId === recipeResultSlot) return null;
            const stack = normalizeStack(value);
            if (stack) inventory.set(slotId, stack);
            else inventory.delete(slotId);
            paintSlot(slotId);
            if (recipeGridSet.has(slotId)) refreshRecipe();
            return stack;
        },
        paintAll() {
            for (const slotId of slots.keys()) paintSlot(slotId);
        },
        placeRecipe,
        recipePlacements,
        recipeReady,
        recipeLayout: {
            width: recipeGridWidth,
            height: recipeGridHeight,
            slots: recipeSlots.slice(),
            result: recipeResultSlot,
        },
        get heldItem() {
            return heldItem;
        },
        clickSlot(slotId, right = false) {
            const changed = applyClick(slotId, Boolean(right));
            if (changed) {
                paintSlot(slotId);
                paintHeld();
            }
            return changed;
        },
        setHeldItem(value) {
            const stack = normalizeStack(value);
            heldItem = stack;
            paintHeld();
            return stack;
        },
        destroyHeldItem() {
            if (!heldItem) return false;
            heldItem = null;
            paintHeld();
            return true;
        },
        addStackToSlots(stack, slotIds) {
            if (!stack || !Array.isArray(slotIds) || !slotIds.length) return stack ? stack.count : 0;
            return addToTargets(stack.id, stack.count, [slotIds]);
        },
        moveHeldTo(x, y) {
            if (!heldItem) return;
            heldCss.style.left = x + 'px';
            heldCss.style.top = y + 'px';
            heldCount.style.left = x + 'px';
            heldCount.style.top = y + 'px';
        },
        setRenderMode
    };
}

function stackLimit(itemId) {
    const path = pathOf(itemId);
    if (Object.prototype.hasOwnProperty.call(STACK_LIMITS, path)) {
        return STACK_LIMITS[path];
    }
    for (const [pattern, limit] of STACK_LIMIT_RULES) {
        if (pattern.test(itemId)) return limit;
    }
    return DEFAULT_STACK_LIMIT;
}

function normalizeStack(value) {
    if (value == null) return null;

    let id;
    let count;
    if (typeof value === 'string') {
        id = value;
        count = 1;
    } else if (Array.isArray(value)) {
        id = value[0];
        count = value[1];
    } else if (typeof value === 'object') {
        id = value.id ?? value.item;
        count = value.count;
    }
    if (!id) return null;
    id = normalizeItemId(id);

    const limit = stackLimit(id);
    let n = Number.isFinite(count) ? Math.floor(count) : 1;
    n = Math.min(limit, Math.max(1, n));
    return { id, count: n };
}

/** 加载字模表；完成后返回 true。重复调用共享同一个 Promise。 */
function loadFont() {
    if (fontLoading) return fontLoading;
    fontLoading = (async () => {
        try {
            if (typeof FontFace === 'function' && document.fonts) {
                const face = new FontFace(FONT_FAMILY, `url("${FONT_SOURCE}")`);
                document.fonts.add(await face.load());
            } else if (document.fonts && document.fonts.load) {
                await document.fonts.load(`${FONT_SIZE}px "${FONT_FAMILY}"`);
            }
            fontReady = true;
        } catch (error) {
            console.warn(`Failed to load font ${FONT_SOURCE}`, error);
            fontReady = false;
        }
        return fontReady;
    })();
    return fontLoading;
}

function isFontReady() {
    return fontReady;
}

function playClickSound() {
    const audio = document.getElementById('clickSound');
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().catch(() => { /* ignore */ });
}

// -------------------------------------------------------------

const craftingGrid = MCSlots.crafting3x3();
const playerSlots = MCSlots.playerInventory();
const mainSlots = playerSlots.slice(0, 27).map((slot) => slot.id);
const hotbarSlots = playerSlots.slice(27).map((slot) => slot.id);
const craftSlots = craftingGrid.map((slot) => slot.id);

window.inventoryApp = createInventory({
    gui: document.getElementById('craftingGui'),
    fitContainer: document.querySelector('.crafting-frame'),
    worldWidth: 176,
    slots: [
        ...craftingGrid,
        MCSlots.result(124, 35),
        ...playerSlots,
    ],
    quickMove: [
        // 主物品栏 -> 合成格，快捷栏
        { slots: mainSlots, targets: [craftSlots, hotbarSlots] },
        // 快捷栏 -> 合成格，主物品栏
        { slots: hotbarSlots, targets: [craftSlots, mainSlots] },
        // 合成格 / 输出格 -> 主物品栏，快捷栏
        { slots: [...craftSlots, 'craft.result'], targets: [mainSlots, hotbarSlots] },
    ],
    recipe: {
        index: 'data/recipe-index.json',
        grid: { width: 3, height: 3, slots: craftingGrid.map((slot) => slot.id) },
        result: 'craft.result',
    },
    items: {
        'craft.0': ['oak_planks', 4],
        'craft.1': ['oak_planks', 4],
        'craft.3': ['oak_planks', 4],
        'craft.4': ['oak_planks', 4],

        'main.0': 'diamond_sword',
        'main.1': 'diamond_pickaxe',
        'main.2': ['grass_block', 64],
        'main.3': ['cobblestone', 48],
        'main.4': ['oak_log', 32],
        'main.5': 'stonecutter',
        'main.6': 'lectern',
        'main.7': ['glass', 16],
        'main.8': ['oak_leaves', 64],
        'main.9': ['bookshelf', 8],
        'main.10': ['oak_planks', 32],
        'main.11': ['torch', 64],
        'main.12': ['redstone', 64],
        'main.13': 'comparator',
        'main.14': ['snowball', 16],
        'main.15': ['snowball', 7],

        'hotbar.0': 'iron_sword',
        'hotbar.1': 'bow',
        'hotbar.2': ['arrow', 32],
        'hotbar.3': ['diamond', 12],
        'hotbar.4': ['emerald', 8],
        'hotbar.5': ['gold_ingot', 32],
        'hotbar.6': ['iron_ingot', 48],
        'hotbar.7': ['coal', 24],
        'hotbar.8': ['apple', 5],
    },
});

inventoryApp.setRenderMode();
