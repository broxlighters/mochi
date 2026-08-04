const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DEFAULT_STORAGE_KEY = "momo-paradise-state-v1";
const MAX_HISTORY_LENGTH = 60;
const MAX_LEVEL = 50;
const XP_PER_LEVEL = 100;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function integerBetween(value, min, max, fallback) {
  return Math.round(clamp(finiteNumber(value, fallback), min, max));
}

function timestamp(value, fallback) {
  const numericValue = Number(value);
  if (Number.isFinite(numericValue) && numericValue > 0) return numericValue;

  const parsedValue = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(parsedValue) ? parsedValue : fallback;
}

function characterSlice(value, maxLength) {
  return Array.from(value).slice(0, maxLength).join("");
}

function freezeEntries(entries) {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(entries).map(([key, value]) => [key, Object.freeze(value)]),
    ),
  );
}

/**
 * Food effects use the same direction as the status bars: larger values are
 * healthier. `initialQuantity` seeds a fresh save and is not shown to players.
 */
export const FOOD_CONFIG = freezeEntries({
  berry: {
    id: "berry",
    name: "Berry Bowl",
    price: 8,
    initialQuantity: 3,
    category: "fruit",
    effects: Object.freeze({ hunger: 16, happiness: 5, energy: 2, hygiene: -1 }),
  },
  carrot: {
    id: "carrot",
    name: "Crunchy Carrot",
    price: 10,
    initialQuantity: 2,
    category: "vegetable",
    effects: Object.freeze({ hunger: 20, happiness: 4, energy: 3, hygiene: 0 }),
  },
  fish: {
    id: "fish",
    name: "Grilled Fish",
    price: 16,
    initialQuantity: 2,
    category: "protein",
    effects: Object.freeze({ hunger: 30, happiness: 6, energy: 7, hygiene: -2 }),
  },
  cake: {
    id: "cake",
    name: "Cloud Cake",
    price: 18,
    initialQuantity: 1,
    category: "sweet",
    effects: Object.freeze({ hunger: 12, happiness: 18, energy: 4, hygiene: -4 }),
  },
});

// Friendly aliases keep imports readable in either store-style or UI code.
export const FOODS = FOOD_CONFIG;
export const FOOD_ITEMS = FOOD_CONFIG;

export const FIELD_CONFIG = freezeEntries({
  land: { id: "land", unlockLevel: 1 },
  water: { id: "water", unlockLevel: 3 },
  sky: { id: "sky", unlockLevel: 5 },
});

export const ZOOM_LEVELS = Object.freeze(["space", "field", "pet", "cell"]);

export const GAME_RULES = Object.freeze({
  offlineCapHours: 24,
  maxStat: 100,
  minStat: 0,
  maxLevel: MAX_LEVEL,
  xpPerLevel: XP_PER_LEVEL,
  breedCost: 60,
});

const AWAKE_RATES = Object.freeze({
  hunger: -4,
  happiness: -2.2,
  energy: -3,
  hygiene: -1.8,
});

const SLEEP_RATES = Object.freeze({
  hunger: -2.5,
  happiness: -0.6,
  energy: 15,
  hygiene: -0.8,
});

const TRAIT_KEYS = Object.freeze([
  "care",
  "playful",
  "calm",
  "land",
  "water",
  "sky",
  "fruit",
  "vegetable",
  "protein",
  "sweet",
]);

function levelForXp(xp) {
  return clamp(Math.floor(xp / XP_PER_LEVEL) + 1, 1, MAX_LEVEL);
}

function calculateDay(bornAt, now) {
  return Math.max(1, Math.floor(Math.max(0, now - bornAt) / DAY_MS) + 1);
}

function makeInventory() {
  return Object.fromEntries(
    Object.values(FOOD_CONFIG).map((food) => [food.id, food.initialQuantity]),
  );
}

function makeTraits(field = "land") {
  return Object.fromEntries(
    TRAIT_KEYS.map((key) => [key, key === field ? 1 : 0]),
  );
}

function makeInitialState(now, initialField = "land") {
  const field = Object.hasOwn(FIELD_CONFIG, initialField) ? initialField : "land";

  return {
    version: 1,
    name: "Mochi",
    coins: 80,
    day: 1,
    bornAt: now,
    lastSeen: now,
    stats: {
      hunger: 82,
      happiness: 78,
      energy: 86,
      hygiene: 90,
    },
    inventory: makeInventory(),
    xp: 0,
    level: 1,
    sleeping: false,
    field,
    unlockedFields: [field],
    zoomLevel: "pet",
    careHistory: [{ type: "born", at: now, field }],
    evolutionTraits: makeTraits(field),
    generation: 1,
    lineage: [],
  };
}

function normalizeLineage(lineage, now) {
  if (!Array.isArray(lineage)) return [];

  return lineage
    .filter((entry) => entry && typeof entry === "object")
    .slice(-8)
    .map((entry) => ({
      name: characterSlice(typeof entry.name === "string" ? entry.name : "Mochi", 18),
      field: Object.hasOwn(FIELD_CONFIG, entry.field) ? entry.field : "land",
      trait: TRAIT_KEYS.includes(entry.trait) ? entry.trait : "care",
      level: integerBetween(entry.level, 1, MAX_LEVEL, 1),
      day: integerBetween(entry.day, 1, 100_000, 1),
      at: timestamp(entry.at, now),
    }));
}

function normalizeHistory(history, now, fallbackField) {
  if (!Array.isArray(history)) {
    return [{ type: "born", at: now, field: fallbackField }];
  }

  return history
    .filter((event) => event && typeof event === "object" && typeof event.type === "string")
    .slice(-MAX_HISTORY_LENGTH)
    .map((event) => {
      const normalized = {
        type: characterSlice(event.type.trim(), 24) || "care",
        at: timestamp(event.at, now),
      };

      if (Object.hasOwn(FIELD_CONFIG, event.field)) normalized.field = event.field;
      if (typeof event.item === "string") normalized.item = characterSlice(event.item, 24);
      if (Number.isFinite(Number(event.score))) normalized.score = Number(event.score);
      if (Number.isFinite(Number(event.amount))) normalized.amount = Number(event.amount);

      return normalized;
    });
}

function normalizeState(rawState, now, initialField = "land") {
  const fallback = makeInitialState(now, initialField);
  const raw = rawState && typeof rawState === "object" ? rawState : fallback;
  const bornAt = timestamp(raw.bornAt, fallback.bornAt);
  const lastSeen = timestamp(raw.lastSeen, now);
  const xp = integerBetween(raw.xp, 0, 10_000_000, fallback.xp);
  const level = levelForXp(xp);

  const unlocked = new Set(
    Array.isArray(raw.unlockedFields)
      ? raw.unlockedFields.filter((field) => Object.hasOwn(FIELD_CONFIG, field))
      : [],
  );
  for (const field of Object.values(FIELD_CONFIG)) {
    if (level >= field.unlockLevel) unlocked.add(field.id);
  }

  const requestedField = Object.hasOwn(FIELD_CONFIG, raw.field) ? raw.field : fallback.field;
  if (unlocked.size === 0) unlocked.add(fallback.field);
  const field = unlocked.has(requestedField) ? requestedField : [...unlocked][0];

  const rawStats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
  const stats = Object.fromEntries(
    Object.keys(fallback.stats).map((key) => [
      key,
      clamp(finiteNumber(rawStats[key], fallback.stats[key]), 0, 100),
    ]),
  );

  const rawInventory = raw.inventory && typeof raw.inventory === "object" ? raw.inventory : {};
  const inventory = Object.fromEntries(
    Object.values(FOOD_CONFIG).map((food) => [
      food.id,
      integerBetween(
        Object.hasOwn(rawInventory, food.id) ? rawInventory[food.id] : food.initialQuantity,
        0,
        999,
        food.initialQuantity,
      ),
    ]),
  );

  const rawTraits =
    raw.evolutionTraits && typeof raw.evolutionTraits === "object"
      ? raw.evolutionTraits
      : {};
  const evolutionTraits = Object.fromEntries(
    TRAIT_KEYS.map((key) => [key, clamp(finiteNumber(rawTraits[key], fallback.evolutionTraits[key]), 0, 1_000_000)]),
  );

  const rawName = typeof raw.name === "string" ? raw.name.trim() : "";

  return {
    version: 1,
    name: characterSlice(rawName || fallback.name, 18),
    coins: integerBetween(raw.coins, 0, 999_999, fallback.coins),
    day: calculateDay(bornAt, now),
    bornAt,
    lastSeen,
    stats,
    inventory,
    xp,
    level,
    sleeping: Boolean(raw.sleeping),
    field,
    unlockedFields: [...unlocked],
    zoomLevel: ZOOM_LEVELS.includes(raw.zoomLevel) ? raw.zoomLevel : fallback.zoomLevel,
    careHistory: normalizeHistory(raw.careHistory, bornAt, field),
    evolutionTraits,
    generation: integerBetween(raw.generation, 1, 999, fallback.generation),
    lineage: normalizeLineage(raw.lineage, now),
  };
}

function copyState(state) {
  return {
    ...state,
    stats: { ...state.stats },
    inventory: { ...state.inventory },
    unlockedFields: [...state.unlockedFields],
    careHistory: state.careHistory.map((event) => ({ ...event })),
    evolutionTraits: { ...state.evolutionTraits },
    lineage: state.lineage.map((entry) => ({ ...entry })),
  };
}

function dominantInheritedTrait(traits) {
  return ["fruit", "vegetable", "protein", "sweet", "playful", "calm"].sort(
    (left, right) => traits[right] - traits[left],
  )[0];
}

function appendHistory(state, event) {
  state.careHistory = [...state.careHistory, event].slice(-MAX_HISTORY_LENGTH);
}

function addXp(state, amount) {
  const previousLevel = state.level;
  state.xp = integerBetween(state.xp + amount, 0, 10_000_000, state.xp);
  state.level = levelForXp(state.xp);

  for (const field of Object.values(FIELD_CONFIG)) {
    if (state.level >= field.unlockLevel && !state.unlockedFields.includes(field.id)) {
      state.unlockedFields.push(field.id);
    }
  }

  if (state.level > previousLevel) {
    state.coins = clamp(state.coins + (state.level - previousLevel) * 20, 0, 999_999);
  }
}

function applyElapsedTime(source, now) {
  const state = copyState(source);
  const uncappedElapsed = Math.max(0, now - state.lastSeen);
  const elapsed = Math.min(uncappedElapsed, GAME_RULES.offlineCapHours * HOUR_MS);
  const hours = elapsed / HOUR_MS;
  const rates = state.sleeping ? SLEEP_RATES : AWAKE_RATES;
  let newCareMistakes = 0;

  for (const stat of Object.keys(state.stats)) {
    const before = state.stats[stat];
    const after = clamp(before + rates[stat] * hours, 0, 100);
    state.stats[stat] = after;
    if (before >= 20 && after < 20) newCareMistakes += 1;
  }

  if (newCareMistakes > 0) {
    state.evolutionTraits.care = Math.max(0, state.evolutionTraits.care - newCareMistakes);
    appendHistory(state, {
      type: "care_miss",
      at: now,
      field: state.field,
      amount: newCareMistakes,
    });
  }

  state.day = calculateDay(state.bornAt, now);
  state.lastSeen = now;
  return state;
}

function resolveStorage(providedStorage) {
  if (providedStorage === null) return null;
  if (providedStorage !== undefined) return providedStorage;

  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readStoredState(storage, storageKey) {
  if (!storage) return null;

  try {
    const value = storage.getItem(storageKey);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function writeStoredState(storage, storageKey, state) {
  if (!storage) return false;

  try {
    storage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function foodIdFrom(item) {
  if (typeof item === "string") return item;
  return item && typeof item === "object" && typeof item.id === "string" ? item.id : "";
}

/**
 * Creates an isolated, serializable game store.
 *
 * Options are intentionally small: `storage`, `storageKey`, `now`,
 * `initialState`, and `initialField`. Pass `storage: null` for memory-only use.
 */
export function createGameEngine(options = {}) {
  const storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
  const storage = resolveStorage(options.storage);
  const nowProvider = typeof options.now === "function" ? options.now : Date.now;
  const initialField = Object.hasOwn(FIELD_CONFIG, options.initialField)
    ? options.initialField
    : "land";
  const listeners = new Set();

  function currentTime() {
    const value = Number(nowProvider());
    return Number.isFinite(value) && value > 0 ? value : Date.now();
  }

  const startedAt = currentTime();
  const storedState = readStoredState(storage, storageKey);
  let state = normalizeState(storedState || options.initialState, startedAt, initialField);
  state = applyElapsedTime(state, startedAt);
  writeStoredState(storage, storageKey, state);

  function notify(type, payload = {}) {
    const snapshot = copyState(state);
    const event = Object.freeze({ type, at: state.lastSeen, ...payload });

    for (const listener of listeners) {
      try {
        listener(snapshot, event);
      } catch (error) {
        if (typeof console !== "undefined" && typeof console.error === "function") {
          console.error("Game engine subscriber failed", error);
        }
      }
    }
  }

  function commit(type, reducer, payload = {}) {
    const now = currentTime();
    const next = applyElapsedTime(state, now);
    reducer(next, now);
    state = normalizeState(next, now, initialField);
    writeStoredState(storage, storageKey, state);
    notify(type, payload);
    return copyState(state);
  }

  function getState() {
    return copyState(state);
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("subscribe expects a function");
    }

    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function sync() {
    return commit("sync", () => {});
  }

  function feed(item) {
    const itemId = foodIdFrom(item);
    const food = FOOD_CONFIG[itemId];
    if (!food) return getState();

    return commit("feed", (next, now) => {
      if (next.sleeping || next.inventory[itemId] <= 0) return;

      next.inventory[itemId] -= 1;
      for (const [stat, change] of Object.entries(food.effects)) {
        next.stats[stat] = clamp(next.stats[stat] + change, 0, 100);
      }
      next.evolutionTraits[food.category] += 1;
      next.evolutionTraits[next.field] += 0.2;
      next.evolutionTraits.care += 0.5;
      addXp(next, 5);
      appendHistory(next, { type: "feed", at: now, field: next.field, item: itemId });
    }, { item: itemId });
  }

  function buyFood(item, quantity = 1) {
    const itemId = foodIdFrom(item);
    const food = FOOD_CONFIG[itemId];
    if (!food) return getState();
    const count = integerBetween(quantity, 1, 20, 1);

    return commit("buy_food", (next, now) => {
      const cost = food.price * count;
      if (next.coins < cost || next.inventory[itemId] + count > 999) return;

      next.coins -= cost;
      next.inventory[itemId] += count;
      appendHistory(next, {
        type: "buy_food",
        at: now,
        field: next.field,
        item: itemId,
        amount: count,
      });
    }, { item: itemId, amount: count });
  }

  function clean() {
    return commit("clean", (next, now) => {
      if (next.sleeping) return;

      next.stats.hygiene = clamp(next.stats.hygiene + 36, 0, 100);
      next.stats.happiness = clamp(next.stats.happiness + 3, 0, 100);
      next.stats.energy = clamp(next.stats.energy - 2, 0, 100);
      next.evolutionTraits.care += 1;
      next.evolutionTraits[next.field] += 0.15;
      addXp(next, 4);
      appendHistory(next, { type: "clean", at: now, field: next.field });
    });
  }

  function rest() {
    return commit("rest", (next, now) => {
      if (next.sleeping) return;

      next.sleeping = true;
      next.evolutionTraits.calm += 0.5;
      appendHistory(next, { type: "rest", at: now, field: next.field });
    });
  }

  function wake() {
    return commit("wake", (next, now) => {
      if (!next.sleeping) return;

      next.sleeping = false;
      appendHistory(next, { type: "wake", at: now, field: next.field });
    });
  }

  function rewardPlay(score = 0) {
    const safeScore = clamp(finiteNumber(score, 0), 0, 100);
    const performance = safeScore / 100;
    const coinReward = Math.round(5 + performance * 15);
    const xpReward = Math.round(8 + performance * 22);

    return commit("play", (next, now) => {
      if (next.sleeping) return;

      next.coins = clamp(next.coins + coinReward, 0, 999_999);
      next.stats.happiness = clamp(next.stats.happiness + 12 + performance * 10, 0, 100);
      next.stats.energy = clamp(next.stats.energy - 9, 0, 100);
      next.stats.hunger = clamp(next.stats.hunger - 5, 0, 100);
      next.stats.hygiene = clamp(next.stats.hygiene - 3, 0, 100);
      next.evolutionTraits.playful += 0.5 + performance;
      next.evolutionTraits[next.field] += 0.25;
      addXp(next, xpReward);
      appendHistory(next, {
        type: "play",
        at: now,
        field: next.field,
        score: safeScore,
      });
    }, { score: safeScore, coins: coinReward, xp: xpReward });
  }

  function rename(name) {
    if (typeof name !== "string") return getState();
    const nextName = characterSlice(name.trim(), 18);
    if (!nextName) return getState();

    return commit("rename", (next) => {
      next.name = nextName;
    }, { name: nextName });
  }

  function setField(field) {
    if (!Object.hasOwn(FIELD_CONFIG, field)) return getState();

    return commit("set_field", (next, now) => {
      if (!next.unlockedFields.includes(field) || next.field === field) return;

      next.field = field;
      next.evolutionTraits[field] += 1;
      appendHistory(next, { type: "set_field", at: now, field });
    }, { field });
  }

  function setZoom(zoomLevel) {
    if (!ZOOM_LEVELS.includes(zoomLevel)) return getState();

    return commit("set_zoom", (next) => {
      next.zoomLevel = zoomLevel;
    }, { zoomLevel });
  }

  function breed() {
    return commit("breed", (next, now) => {
      if (next.sleeping || next.level < 5 || next.coins < GAME_RULES.breedCost) return;

      const inheritedTrait = dominantInheritedTrait(next.evolutionTraits);
      next.lineage = [
        ...next.lineage,
        {
          name: next.name,
          field: next.field,
          trait: inheritedTrait,
          level: next.level,
          day: next.day,
          at: now,
        },
      ].slice(-8);
      next.generation += 1;
      next.coins -= GAME_RULES.breedCost;
      next.bornAt = now;
      next.day = 1;
      next.xp = 0;
      next.level = 1;
      next.sleeping = false;
      next.stats = { hunger: 88, happiness: 88, energy: 92, hygiene: 96 };
      next.evolutionTraits = Object.fromEntries(
        TRAIT_KEYS.map((key) => [key, next.evolutionTraits[key] * 0.18]),
      );
      next.evolutionTraits[inheritedTrait] += 2;
      next.evolutionTraits[next.field] += 2;
      next.evolutionTraits.care += 1;
      next.careHistory = [{ type: "born", at: now, field: next.field }];
    });
  }

  function reset() {
    const now = currentTime();
    state = makeInitialState(now, initialField);
    writeStoredState(storage, storageKey, state);
    notify("reset");
    return copyState(state);
  }

  function destroy() {
    listeners.clear();
  }

  const actions = Object.freeze({
    feed,
    buyFood,
    clean,
    rest,
    wake,
    rewardPlay,
    rename,
    setField,
    setZoom,
    breed,
    reset,
    sync,
  });

  return Object.freeze({
    getState,
    subscribe,
    ...actions,
    actions,
    destroy,
  });
}
