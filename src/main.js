import {
  BookOpen,
  Check,
  CircleAlert,
  CircleHelp,
  CloudSun,
  Coins,
  Dna,
  Droplets,
  Egg,
  Feather,
  FishSymbol,
  FlaskConical,
  Flower2,
  Gamepad2,
  Heart,
  Leaf,
  Lightbulb,
  LockKeyhole,
  Microscope,
  MoonStar,
  Mountain,
  Orbit,
  Plus,
  RotateCcw,
  Save,
  ScanFace,
  Shell,
  ShoppingBag,
  ShowerHead,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Trash2,
  Trophy,
  Utensils,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  createIcons,
} from "lucide";
import "./style.css";
import "./pixel.css";
import {
  createGameEngine,
  FIELD_CONFIG,
  FOOD_CONFIG,
  ZOOM_LEVELS,
} from "./gameEngine.js";

const app = document.querySelector("#app");
const game = createGameEngine();

const gameIcons = {
  BookOpen,
  Check,
  CircleAlert,
  CircleHelp,
  CloudSun,
  Coins,
  Dna,
  Droplets,
  Egg,
  Feather,
  FishSymbol,
  FlaskConical,
  Flower2,
  Gamepad2,
  Heart,
  Leaf,
  Lightbulb,
  LockKeyhole,
  Microscope,
  MoonStar,
  Mountain,
  Orbit,
  Plus,
  RotateCcw,
  Save,
  ScanFace,
  Shell,
  ShoppingBag,
  ShowerHead,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Trash2,
  Trophy,
  Utensils,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
};

const FIELD_META = {
  land: { name: "原野", icon: "Leaf", color: "#55a875", trait: "绒芽型" },
  water: { name: "水域", icon: "Waves", color: "#3f9fb8", trait: "潮汐型" },
  sky: { name: "云海", icon: "CloudSun", color: "#8a74a9", trait: "浮羽型" },
};

const ZOOM_META = {
  space: { name: "星球", icon: "Orbit" },
  field: { name: "场景", icon: "Mountain" },
  pet: { name: "宠物", icon: "ScanFace" },
  cell: { name: "细胞", icon: "Microscope" },
};

const FOOD_META = {
  berry: { name: "浆果碗", sprite: "/assets/food-berry.svg", effect: "+16 饱腹", accent: "#ef7865" },
  carrot: { name: "脆脆胡萝卜", sprite: "/assets/food-carrot.svg", effect: "+20 饱腹", accent: "#ed9a45" },
  fish: { name: "香烤小鱼", sprite: "/assets/food-fish.svg", effect: "+30 饱腹", accent: "#4aa9bd" },
  cake: { name: "云朵蛋糕", sprite: "/assets/food-cake.svg", effect: "+18 心情", accent: "#d989a5" },
};

const STAT_META = {
  hunger: { name: "饱腹", icon: "Utensils", color: "#ef9b52" },
  happiness: { name: "心情", icon: "Heart", color: "#e86f78" },
  energy: { name: "体力", icon: "Zap", color: "#e1b538" },
  hygiene: { name: "清洁", icon: "Droplets", color: "#43a8bd" },
};

const ui = {
  sheet: null,
  labTab: "profile",
  speech: "今天也要一起探索呀！",
  petAnimation: "",
  foodFly: "",
  reaction: false,
  sound: readPreference("sound", true),
  haptics: readPreference("haptics", true),
  resetArmed: false,
  breedArmed: false,
  lockedUntil: 0,
  toasts: [],
  minigame: null,
  gameTimers: [],
  returnFocus: null,
  zoomTransition: null,
};

let state = game.getState();
let audioContext;
let zoomTransitionToken = 0;
let wheelAccumulator = 0;
let wheelGestureConsumed = false;
let wheelResetTimer;

function readPreference(key, fallback) {
  try {
    const value = localStorage.getItem(`momo-ui-${key}`);
    return value === null ? fallback : value === "true";
  } catch {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(`momo-ui-${key}`, String(value));
  } catch {
    // The game remains fully usable when storage is unavailable.
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function averageStats(stats = state.stats) {
  const values = Object.values(stats);
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function stageFor(current = state) {
  if (current.level >= 5) return "绽放期";
  if (current.level >= 3) return "探索期";
  if (current.level >= 2) return "成长芽";
  return "幼芽期";
}

function moodFor(current = state) {
  if (current.sleeping) return "熟睡中";
  const average = averageStats(current.stats);
  if (Math.min(...Object.values(current.stats)) < 20) return "需要照顾";
  if (average > 86) return "闪闪发光";
  if (current.stats.happiness > 70) return "心情很好";
  return "有点无聊";
}

function dominantTrait(current = state) {
  const keys = ["fruit", "vegetable", "protein", "sweet", "playful", "calm"];
  const labels = {
    fruit: "果香基因",
    vegetable: "青叶基因",
    protein: "强健基因",
    sweet: "甜梦基因",
    playful: "活力基因",
    calm: "静谧基因",
  };
  const key = keys.sort((a, b) => current.evolutionTraits[b] - current.evolutionTraits[a])[0];
  return labels[key] || "原生基因";
}

function sceneAsset() {
  return state.sleeping ? "/assets/island-night.svg" : "/assets/island-day.svg";
}

function petAsset() {
  if (state.sleeping) return "/assets/pet-sleep.svg";
  if (state.level >= 5 && state.field === "sky") return "/assets/pet-sky.svg";
  if (state.level >= 3 && state.field === "water") return "/assets/pet-water.svg";
  return "/assets/pet-momo.svg";
}

function icon(name) {
  const kebabName = name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  return `<i data-lucide="${kebabName}" aria-hidden="true"></i>`;
}

function renderFieldTabs() {
  return Object.entries(FIELD_META)
    .map(([id, field]) => {
      const unlocked = state.unlockedFields.includes(id);
      const unlockLevel = FIELD_CONFIG[id].unlockLevel;
      const label = unlocked ? field.name : `${field.name}，${unlockLevel} 级解锁`;
      return `
        <button
          class="field-tab"
          type="button"
          role="tab"
          aria-selected="${state.field === id}"
          aria-label="${label}"
          title="${label}"
          data-action="field"
          data-field="${id}"
          style="--field-accent:${field.color}"
        >
          ${icon(unlocked ? field.icon : "LockKeyhole")}
        </button>
      `;
    })
    .join("");
}

function renderStats() {
  return Object.entries(STAT_META)
    .map(([key, meta]) => {
      const value = Math.round(state.stats[key]);
      return `
        <div
          class="stat ${value < 25 ? "is-low" : ""}"
          role="progressbar"
          aria-label="${meta.name}"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow="${value}"
        >
          <div class="stat-head">
            <span>${icon(meta.icon)}${meta.name}</span>
            <span class="stat-value">${value}</span>
          </div>
          <div class="meter" aria-hidden="true"><i style="--value:${value}%;--meter-color:${meta.color}"></i></div>
        </div>
      `;
    })
    .join("");
}

function renderActionDock() {
  const sleeping = state.sleeping;
  const hygieneLow = state.stats.hygiene < 45;
  const hungerLow = state.stats.hunger < 35;
  return `
    <nav class="action-dock" aria-label="照料操作">
      <button class="action-button" type="button" data-action="open-feed" aria-disabled="${sleeping}">
        ${hungerLow ? '<span class="attention-dot" aria-hidden="true"></span>' : ""}
        <span class="action-icon">${icon("Utensils")}</span><span>喂食</span>
      </button>
      <button class="action-button" type="button" data-action="clean" aria-disabled="${sleeping}">
        ${hygieneLow ? '<span class="attention-dot" aria-hidden="true"></span>' : ""}
        <span class="action-icon">${icon("ShowerHead")}</span><span>清洁</span>
      </button>
      <button class="action-button" type="button" data-action="play" aria-disabled="${sleeping}">
        <span class="action-icon">${icon("Gamepad2")}</span><span>游戏</span>
      </button>
      <button class="action-button" type="button" data-action="sleep" aria-current="${sleeping}">
        <span class="action-icon">${icon(sleeping ? "Sun" : "MoonStar")}</span><span>${sleeping ? "唤醒" : "休息"}</span>
      </button>
      <button class="action-button" type="button" data-action="open-lab" aria-current="${ui.sheet === "lab"}">
        <span class="action-icon">${icon("Microscope")}</span><span>实验室</span>
      </button>
    </nav>
  `;
}

function renderSheet() {
  if (!ui.sheet) return "";
  const sheet = ui.sheet === "feed" ? renderFeedSheet() : ui.sheet === "lab" ? renderLabSheet() : renderSettingsSheet();
  return `
    <button class="backdrop" type="button" data-action="close-sheet" aria-label="关闭弹层"></button>
    ${sheet}
  `;
}

function renderFeedSheet() {
  const items = Object.entries(FOOD_CONFIG)
    .map(([id, food]) => {
      const meta = FOOD_META[id];
      const quantity = state.inventory[id] || 0;
      return `
        <button
          class="food-item"
          type="button"
          data-action="feed"
          data-food="${id}"
          ${quantity <= 0 ? "disabled" : ""}
          aria-label="喂食${meta.name}，库存 ${quantity}"
          style="--food-accent:${meta.accent}"
        >
          <span class="food-count">×${quantity}</span>
          <span class="food-emoji" aria-hidden="true"><img src="${meta.sprite}" alt="" /></span>
          <strong>${meta.name}</strong>
          <span class="food-meta">${meta.effect}</span>
        </button>
      `;
    })
    .join("");

  return `
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="feed-title">
      <header class="sheet-header">
        <div class="sheet-title">
          <h2 id="feed-title">选择食物</h2>
          <p>饮食偏好会慢慢改变成长方向</p>
        </div>
        <button class="icon-button" type="button" data-action="close-sheet" aria-label="关闭" title="关闭">${icon("X")}</button>
      </header>
      <div class="sheet-content">
        <p class="section-label">背包</p>
        <div class="food-grid">${items}</div>
        <div class="quick-note">${icon("Lightbulb")}<span>食物吃完后，可以在实验室商店用探索币补充。</span></div>
      </div>
    </section>
  `;
}

function renderLabSheet() {
  const tabs = [
    ["profile", "观察"],
    ["genes", "基因"],
    ["collection", "图鉴"],
    ["shop", "商店"],
  ]
    .map(
      ([id, label]) => `
        <button class="lab-tab" type="button" role="tab" aria-selected="${ui.labTab === id}" data-action="lab-tab" data-tab="${id}">${label}</button>
      `,
    )
    .join("");

  const content =
    ui.labTab === "profile"
      ? renderProfile()
      : ui.labTab === "genes"
        ? renderGenes()
        : ui.labTab === "collection"
          ? renderCollection()
          : renderShop();

  return `
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="lab-title">
      <header class="sheet-header">
        <div class="sheet-title">
          <h2 id="lab-title">MOMO 生态实验室</h2>
          <p>第 ${state.generation} 代 · 研究编号 MO-${String(state.bornAt).slice(-6)}</p>
        </div>
        <button class="icon-button" type="button" data-action="close-sheet" aria-label="关闭" title="关闭">${icon("X")}</button>
      </header>
      <div class="sheet-content">
        <div class="lab-tabs" role="tablist" aria-label="实验室视图">${tabs}</div>
        ${content}
      </div>
    </section>
  `;
}

function renderProfile() {
  const mistakes = state.careHistory.filter((entry) => entry.type === "care_miss").length;
  const progress = state.xp % 100;
  const field = FIELD_META[state.field];
  return `
    <div class="lab-overview">
      <div class="lab-portrait">
        <span class="level-tag">LV.${state.level}</span>
        <img src="${petAsset()}" alt="${escapeHtml(state.name)} 的观察图" />
      </div>
      <div class="data-list">
        <div class="data-row"><span>成长阶段</span><strong>${stageFor()}</strong></div>
        <div class="data-row"><span>生态类型</span><strong>${field.trait}</strong></div>
        <div class="data-row"><span>生命天数</span><strong>第 ${state.day} 天</strong></div>
        <div class="data-row"><span>综合活力</span><strong>${averageStats()}%</strong></div>
        <div class="data-row"><span>照料疏漏</span><strong>${mistakes} 次</strong></div>
        <div class="data-row"><span>成长进度</span><strong>${progress} / 100</strong></div>
      </div>
    </div>
    <div class="trait-list" aria-label="当前特征">
      <span class="trait">${icon("Dna")} ${dominantTrait()}</span>
      <span class="trait">${icon(field.icon)} ${field.name}亲和</span>
      <span class="trait">${icon("Sparkles")} ${moodFor()}</span>
    </div>
  `;
}

function renderGenes() {
  const ready = state.level >= 5;
  const parent = state.lineage.at(-1);
  return `
    <div class="gene-panel">
      <div class="gene-line">
        <div class="gene-parent">
          <img src="/assets/pet-momo.svg" alt="当前宠物" />
          <span>${escapeHtml(state.name)}</span>
        </div>
        <div class="gene-arrow">${icon("Dna")}<span class="sr-only">基因组合</span></div>
        <div class="gene-child">
          ${ready ? icon("Egg") : icon("LockKeyhole")}
          <span>${ready ? "新生命样本" : "5 级开放培育"}</span>
        </div>
      </div>
      ${parent ? `<div class="data-row"><span>上一代</span><strong>${escapeHtml(parent.name)} · ${FIELD_META[parent.field].trait} · LV.${parent.level}</strong></div>` : ""}
      <div class="quick-note">${icon("FlaskConical")}<span>新一代会继承占优饮食、环境亲和与性格倾向。单人培育也可进行。</span></div>
      <button class="primary-button" type="button" data-action="breed" ${ready ? "" : "disabled"}>${icon("Dna")}${ui.breedArmed ? "确认开启新一代" : "培育新蛋 · 60 枚"}</button>
    </div>
  `;
}

function renderCollection() {
  const discovered = clamp(state.level + 1, 2, 12);
  const items = Array.from({ length: 12 }, (_, index) => {
    const isKnown = index < discovered;
    return `<div class="collection-item ${isKnown ? "discovered" : ""}" aria-label="${isKnown ? `已发现样本 ${index + 1}` : "未发现样本"}">${icon(isKnown ? ["Sprout", "Shell", "FishSymbol", "Feather", "Flower2"][index % 5] : "CircleHelp")}</div>`;
  }).join("");
  return `
    <p class="section-label">已发现 ${discovered} / 12 种基础生态形态</p>
    <div class="collection-grid">${items}</div>
    <div class="quick-note">${icon("BookOpen")}<span>更换生活环境与饮食结构，会解锁不同形态记录。</span></div>
  `;
}

function renderShop() {
  const items = Object.entries(FOOD_CONFIG)
    .map(([id, food]) => {
      const meta = FOOD_META[id];
      return `
        <div class="shop-item">
          <div class="shop-emoji" aria-hidden="true"><img src="${meta.sprite}" alt="" /></div>
          <div>
            <strong>${meta.name}</strong>
            <span class="shop-meta">库存 ${state.inventory[id]} · ${food.price} 枚</span>
          </div>
          <button class="buy-button" type="button" data-action="buy" data-food="${id}" ${state.coins < food.price ? "disabled" : ""} aria-label="购买一份${meta.name}">${icon("Plus")}</button>
        </div>
      `;
    })
    .join("");
  return `<div class="shop-grid">${items}</div>`;
}

function renderSettingsSheet() {
  return `
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header class="sheet-header">
        <div class="sheet-title">
          <h2 id="settings-title">游戏设置</h2>
          <p>进度会自动保存在当前浏览器</p>
        </div>
        <button class="icon-button" type="button" data-action="close-sheet" aria-label="关闭" title="关闭">${icon("X")}</button>
      </header>
      <div class="sheet-content">
        <form class="settings-form" data-form="rename">
          <label class="form-label">宠物名字
            <input class="text-input" name="petName" maxlength="18" value="${escapeHtml(state.name)}" autocomplete="off" />
          </label>
          <button class="primary-button" type="submit">${icon("Save")}保存名字</button>
          <div class="setting-row">
            <div><strong>音效</strong><span>互动、收集与照料反馈</span></div>
            <button class="switch" type="button" role="switch" aria-checked="${ui.sound}" data-action="toggle-sound" aria-label="切换音效"></button>
          </div>
          <div class="setting-row">
            <div><strong>触感反馈</strong><span>支持的移动设备会轻微振动</span></div>
            <button class="switch" type="button" role="switch" aria-checked="${ui.haptics}" data-action="toggle-haptics" aria-label="切换触感反馈"></button>
          </div>
          <div class="settings-actions">
            <span></span>
            <button class="danger-button" type="button" data-action="${ui.resetArmed ? "reset-confirm" : "reset-arm"}">${icon("RotateCcw")}${ui.resetArmed ? "确认重新孵化" : "重新孵化"}</button>
          </div>
        </form>
      </div>
    </section>
  `;
}

function renderMinigame() {
  if (!ui.minigame) return "";
  const result = ui.minigame.phase === "result";
  return `
    <section class="game-modal" role="dialog" aria-modal="true" aria-labelledby="minigame-title">
      <header class="minigame-header">
        <button class="icon-button" type="button" data-action="close-game" aria-label="退出游戏" title="退出">${icon("X")}</button>
        <div class="minigame-title">
          <strong id="minigame-title">星尘采集</strong>
          <span>触碰出现的能量球</span>
        </div>
        <div class="game-counter"><span id="game-score">${ui.minigame.score}</span> pts</div>
      </header>
      <div class="minigame-area" id="minigame-area" aria-label="星尘采集游戏区域">
        ${result ? renderGameResult() : ""}
      </div>
    </section>
  `;
}

function renderGameResult() {
  const result = ui.minigame;
  return `
    <div class="game-result">
      <div class="result-content">
        <div class="trophy">${icon("Trophy")}</div>
        <h2>${result.score} 分</h2>
        <p>活力提升 ${result.xp} · 获得 ${result.coins} 枚探索币</p>
        <button class="primary-button" type="button" data-action="close-game">${icon("Check")}收下奖励</button>
      </div>
    </div>
  `;
}

function renderToasts() {
  return `<div class="toast-stack" aria-live="polite">${ui.toasts
    .map((toast) => `<div class="toast">${icon(toast.icon)}<span>${escapeHtml(toast.message)}</span></div>`)
    .join("")}</div>`;
}

function render() {
  const zoomIndex = ZOOM_LEVELS.indexOf(state.zoomLevel);
  const field = FIELD_META[state.field];
  const dirty = state.stats.hygiene < 48 && !state.sleeping;
  const sleepingLabel = state.sleeping ? `<div class="sleep-banner">${icon("MoonStar")} 正在恢复体力</div>` : "";
  const zoomTransitionClass = ui.zoomTransition
    ? ` is-zooming zoom-${ui.zoomTransition.direction} zoom-${ui.zoomTransition.phase}`
    : "";
  app.innerHTML = `
    <div class="game-shell${zoomTransitionClass}" data-field="${state.field}" data-zoom="${state.zoomLevel}" data-sleeping="${state.sleeping}">
      <header class="topbar">
        <div class="identity">
          <span class="brand-orbit" aria-hidden="true"></span>
          <div class="identity-copy"><strong>${escapeHtml(state.name)}</strong><span>第 ${state.day} 天 · ${stageFor()}</span></div>
        </div>
        <div class="top-actions">
          <div class="currency" aria-label="${state.coins} 枚探索币">${icon("Coins")}<span>${state.coins}</span></div>
          <button class="icon-button" type="button" data-action="open-settings" aria-label="设置" title="设置">${icon(ui.sound ? "Volume2" : "VolumeX")}</button>
        </div>
      </header>

      <div class="field-switcher" role="tablist" aria-label="生活环境">${renderFieldTabs()}</div>

      <main class="world" aria-label="${field.name}生态区" aria-busy="${Boolean(ui.zoomTransition)}">
        <div class="scene-camera">
          <img class="scene-art" src="${sceneAsset()}" alt="" aria-hidden="true" />
          <div class="scene-tint" aria-hidden="true"></div>
          <div class="space-layer" aria-hidden="${state.zoomLevel !== "space"}">
            <div class="stars"></div><div class="planet"></div><div class="space-label">MO-01 · 生命信号稳定</div>
          </div>
          <div class="cell-layer" aria-hidden="${state.zoomLevel !== "cell"}">
            <div class="microscope-ring"><span class="microbe one"></span><span class="microbe two"></span><span class="microbe three"></span></div>
            <div class="cell-readout">细胞活力 ${averageStats()}% · ${averageStats() > 55 ? "状态稳定" : "需要照料"}</div>
          </div>

          <div
            class="pet-wrap ${ui.petAnimation} ${dirty ? "is-dirty" : ""}"
            role="button"
            tabindex="0"
            data-action="pet"
            aria-label="摸摸${escapeHtml(state.name)}"
          >
            <span class="pet-glow" aria-hidden="true"></span>
            ${ui.speech ? `<span class="speech">${escapeHtml(ui.speech)}</span>` : ""}
            ${ui.reaction ? '<span class="reaction" aria-hidden="true">♥</span>' : ""}
            ${ui.foodFly ? `<span class="food-fly" aria-hidden="true"><img src="${ui.foodFly}" alt="" /></span>` : ""}
            <img class="pet-sprite" src="${petAsset()}" alt="${escapeHtml(state.name)}，${moodFor()}" draggable="false" />
          </div>

          ${dirty ? `<button class="ground-object" type="button" data-action="clean" aria-label="清理污渍" title="清理污渍">${icon("Trash2")}</button>` : ""}
        </div>

        ${ui.zoomTransition ? '<div class="zoom-transition" aria-hidden="true"><span class="zoom-reticle"><i></i></span></div>' : ""}

        <aside class="zoom-control" aria-label="缩放观察层级">
          <button class="icon-button" type="button" data-action="zoom-out" ${zoomIndex === 0 || ui.zoomTransition ? "disabled" : ""} aria-label="缩小视角" title="缩小视角">${icon("ZoomOut")}</button>
          <div class="zoom-level" aria-live="polite">${icon(ZOOM_META[state.zoomLevel].icon)}<span>${ZOOM_META[state.zoomLevel].name}</span></div>
          <button class="icon-button" type="button" data-action="zoom-in" ${zoomIndex === ZOOM_LEVELS.length - 1 || ui.zoomTransition ? "disabled" : ""} aria-label="放大视角" title="放大视角">${icon("ZoomIn")}</button>
        </aside>

        ${sleepingLabel}
        <section class="status-dock" aria-label="宠物状态">${renderStats()}</section>
      </main>

      ${renderActionDock()}
      ${renderSheet()}
      ${renderMinigame()}
      ${renderToasts()}
    </div>
  `;

  createIcons({ icons: gameIcons });
}

function focusSoon(selector) {
  window.requestAnimationFrame(() => document.querySelector(selector)?.focus());
}

function openSheet(name, returnFocus) {
  ui.sheet = name;
  ui.returnFocus = returnFocus;
  ui.resetArmed = false;
  ui.breedArmed = false;
  render();
  const initialFocus =
    name === "feed"
      ? ".sheet .food-item:not(:disabled)"
      : name === "lab"
        ? '.sheet .lab-tab[aria-selected="true"]'
        : '.sheet input[name="petName"]';
  focusSoon(initialFocus);
}

function closeSheet() {
  const returnFocus = ui.returnFocus;
  ui.sheet = null;
  ui.returnFocus = null;
  ui.resetArmed = false;
  ui.breedArmed = false;
  render();
  if (returnFocus) focusSoon(returnFocus);
}

function setSpeech(message, duration = 2800) {
  ui.speech = message;
  render();
  window.clearTimeout(setSpeech.timer);
  setSpeech.timer = window.setTimeout(() => {
    ui.speech = "";
    render();
  }, duration);
}

function animatePet(className, duration = 800) {
  ui.petAnimation = className;
  window.clearTimeout(animatePet.timer);
  animatePet.timer = window.setTimeout(() => {
    ui.petAnimation = "";
    ui.foodFly = "";
    render();
  }, duration);
}

function pushToast(message, iconName = "Sparkles") {
  const toast = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, message, icon: iconName };
  ui.toasts = [...ui.toasts.slice(-1), toast];
  render();
  window.setTimeout(() => {
    ui.toasts = ui.toasts.filter((item) => item.id !== toast.id);
    render();
  }, 2600);
}

function pulse(type = "soft") {
  if (ui.haptics && navigator.vibrate) navigator.vibrate(type === "success" ? [18, 24, 25] : 18);
  if (!ui.sound) return;

  try {
    audioContext ||= new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(type === "success" ? 620 : 430, now);
    oscillator.frequency.exponentialRampToValueAtTime(type === "success" ? 880 : 560, now + .12);
    gain.gain.setValueAtTime(.055, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + .16);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + .17);
  } catch {
    // Audio feedback is optional and never blocks an action.
  }
}

function ensureAwake(message = "它睡得正香，先唤醒吧") {
  if (!state.sleeping) return true;
  pushToast(message, "MoonStar");
  return false;
}

function feedPet(id) {
  if (!ensureAwake()) return;
  if (!FOOD_CONFIG[id] || state.inventory[id] <= 0) {
    pushToast("背包里没有这份食物了", "ShoppingBag");
    return;
  }
  const returnFocus = ui.returnFocus;
  ui.sheet = null;
  ui.returnFocus = null;
  ui.foodFly = FOOD_META[id].sprite;
  ui.speech = id === "cake" ? "甜甜的，心情起飞！" : "好吃！再来一口～";
  ui.petAnimation = "is-eating";
  game.feed(id);
  pulse("success");
  animatePet("is-eating", 900);
  if (returnFocus) focusSoon(returnFocus);
}

function cleanPet() {
  if (!ensureAwake()) return;
  if (Date.now() < ui.lockedUntil) return;
  if (state.stats.hygiene > 96) {
    setSpeech("已经很干净啦！");
    return;
  }
  ui.lockedUntil = Date.now() + 900;
  ui.speech = "泡泡洗得亮晶晶！";
  ui.reaction = true;
  ui.petAnimation = "is-reacting";
  game.clean();
  pulse("success");
  window.setTimeout(() => {
    ui.reaction = false;
    ui.petAnimation = "";
    ui.speech = "";
    render();
  }, 1200);
}

function touchPet() {
  if (state.zoomLevel === "space" || state.zoomLevel === "cell") return;
  ui.reaction = true;
  ui.petAnimation = "is-reacting";
  ui.speech = state.sleeping ? "Zzz..." : ["嘿嘿，好痒！", "我也喜欢你！", "一起看看星球吧！"][Math.floor(Math.random() * 3)];
  render();
  pulse();
  window.setTimeout(() => {
    ui.reaction = false;
    ui.petAnimation = "";
    ui.speech = "";
    render();
  }, 1200);
}

function switchZoom(direction) {
  if (ui.zoomTransition) return false;
  const index = ZOOM_LEVELS.indexOf(state.zoomLevel);
  const nextIndex = clamp(index + direction, 0, ZOOM_LEVELS.length - 1);
  if (nextIndex === index) return false;

  const token = ++zoomTransitionToken;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const exitDuration = reducedMotion ? 0 : 220;
  const enterDuration = reducedMotion ? 0 : 360;
  const target = ZOOM_LEVELS[nextIndex];

  ui.zoomTransition = {
    direction: direction > 0 ? "in" : "out",
    phase: "exit",
    target,
    token,
  };
  render();
  pulse();

  window.setTimeout(() => {
    if (ui.zoomTransition?.token !== token) return;
    ui.zoomTransition.phase = "enter";
    game.setZoom(target);

    window.setTimeout(() => {
      if (ui.zoomTransition?.token !== token) return;
      ui.zoomTransition = null;
      render();
    }, enterDuration);
  }, exitDuration);

  return true;
}

function openMinigame() {
  if (!ensureAwake()) return;
  ui.sheet = null;
  ui.minigame = { phase: "playing", score: 0, endAt: Date.now() + 12000, coins: 0, xp: 0 };
  render();
  focusSoon('[data-action="close-game"]');
  startMinigameLoop();
}

function startMinigameLoop() {
  clearGameTimers();
  spawnOrb();
  ui.gameTimers.push(window.setInterval(spawnOrb, 720));
  ui.gameTimers.push(
    window.setInterval(() => {
      if (!ui.minigame || ui.minigame.phase !== "playing") return;
      const remaining = Math.max(0, ui.minigame.endAt - Date.now());
      const title = document.querySelector(".minigame-title span");
      if (title) title.textContent = `剩余 ${(remaining / 1000).toFixed(1)} 秒`;
      if (remaining <= 0) finishMinigame();
    }, 100),
  );
}

function spawnOrb() {
  if (!ui.minigame || ui.minigame.phase !== "playing") return;
  const area = document.querySelector("#minigame-area");
  if (!area || area.querySelectorAll(".orb:not(.hit)").length >= 4) return;
  const orb = document.createElement("button");
  const colors = ["#f6c956", "#ef7865", "#75c899", "#57bdcd", "#d58eae"];
  orb.className = "orb";
  orb.type = "button";
  orb.dataset.action = "orb";
  orb.setAttribute("aria-label", "收集星尘");
  orb.style.left = `${12 + Math.random() * 76}%`;
  orb.style.top = `${13 + Math.random() * 74}%`;
  orb.style.setProperty("--orb", colors[Math.floor(Math.random() * colors.length)]);
  orb.innerHTML = icon("Star");
  area.append(orb);
  createIcons({ icons: gameIcons });
  const timer = window.setTimeout(() => orb.remove(), 1550);
  ui.gameTimers.push(timer);
}

function hitOrb(button) {
  if (!ui.minigame || ui.minigame.phase !== "playing" || button.classList.contains("hit")) return;
  button.classList.add("hit");
  ui.minigame.score += 10;
  const score = document.querySelector("#game-score");
  if (score) score.textContent = String(ui.minigame.score);
  pulse();
  window.setTimeout(() => button.remove(), 260);
}

function finishMinigame() {
  if (!ui.minigame || ui.minigame.phase !== "playing") return;
  clearGameTimers();
  const scoreRatio = clamp(Math.round((ui.minigame.score / 160) * 100), 0, 100);
  ui.minigame.phase = "result";
  ui.minigame.coins = Math.round(5 + (scoreRatio / 100) * 15);
  ui.minigame.xp = Math.round(8 + (scoreRatio / 100) * 22);
  game.rewardPlay(scoreRatio);
  pulse("success");
  focusSoon('.result-content [data-action="close-game"]');
}

function clearGameTimers() {
  ui.gameTimers.forEach((timer) => {
    window.clearInterval(timer);
    window.clearTimeout(timer);
  });
  ui.gameTimers = [];
}

function closeMinigame() {
  clearGameTimers();
  ui.minigame = null;
  render();
  focusSoon('[data-action="play"]');
}

function attemptBreed() {
  if (state.level < 5) return;
  if (state.coins < 60) {
    pushToast("还需要更多探索币才能培育", "Coins");
    return;
  }
  if (!ui.breedArmed) {
    ui.breedArmed = true;
    render();
    return;
  }
  ui.breedArmed = false;
  ui.sheet = null;
  ui.speech = "新的生命种子孵化啦！";
  game.breed();
  pulse("success");
  pushToast(`第 ${state.generation} 代诞生，继承了 ${dominantTrait()}`, "Egg");
}

app.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  if (action === "field") {
    const field = target.dataset.field;
    if (!state.unlockedFields.includes(field)) {
      pushToast(`${FIELD_META[field].name}将在 ${FIELD_CONFIG[field].unlockLevel} 级解锁`, "LockKeyhole");
      return;
    }
    game.setField(field);
    pulse();
  } else if (action === "zoom-in") {
    switchZoom(1);
  } else if (action === "zoom-out") {
    switchZoom(-1);
  } else if (action === "pet") {
    touchPet();
  } else if (action === "open-feed") {
    if (ensureAwake()) {
      openSheet("feed", '[data-action="open-feed"]');
    }
  } else if (action === "feed") {
    feedPet(target.dataset.food);
  } else if (action === "clean") {
    cleanPet();
  } else if (action === "sleep") {
    ui.sheet = null;
    if (state.sleeping) {
      ui.speech = "早安！今天去哪儿？";
      game.wake();
      pulse("success");
    } else {
      ui.speech = "晚安，星球见～";
      game.rest();
      pulse();
    }
  } else if (action === "play") {
    openMinigame();
  } else if (action === "open-lab") {
    openSheet("lab", '[data-action="open-lab"]');
  } else if (action === "open-settings") {
    openSheet("settings", '[data-action="open-settings"]');
  } else if (action === "close-sheet") {
    closeSheet();
  } else if (action === "lab-tab") {
    ui.labTab = target.dataset.tab;
    render();
    focusSoon(`[data-tab="${ui.labTab}"]`);
  } else if (action === "buy") {
    const id = target.dataset.food;
    if (state.coins < FOOD_CONFIG[id].price) {
      pushToast("探索币不够，玩小游戏可以获得", "Coins");
      return;
    }
    game.buyFood(id);
    pulse("success");
    pushToast(`${FOOD_META[id].name}已放进背包`, "ShoppingBag");
  } else if (action === "toggle-sound") {
    ui.sound = !ui.sound;
    savePreference("sound", ui.sound);
    render();
    if (ui.sound) pulse("success");
  } else if (action === "toggle-haptics") {
    ui.haptics = !ui.haptics;
    savePreference("haptics", ui.haptics);
    render();
    pulse();
  } else if (action === "reset-arm") {
    ui.resetArmed = true;
    render();
  } else if (action === "reset-confirm") {
    ui.resetArmed = false;
    ui.sheet = null;
    game.reset();
    pushToast("一颗新的生命种子已经孵化", "Egg");
  } else if (action === "breed") {
    attemptBreed();
  } else if (action === "orb") {
    hitOrb(target);
  } else if (action === "close-game") {
    closeMinigame();
  }
});

app.addEventListener(
  "wheel",
  (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(".world") || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

    event.preventDefault();
    const modeScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? window.innerHeight
        : 1;
    const delta = event.deltaY * modeScale;
    if (!delta) return;

    window.clearTimeout(wheelResetTimer);
    wheelResetTimer = window.setTimeout(() => {
      wheelAccumulator = 0;
      wheelGestureConsumed = false;
    }, 180);

    if (ui.zoomTransition || wheelGestureConsumed) return;
    if (wheelAccumulator && Math.sign(wheelAccumulator) !== Math.sign(delta)) wheelAccumulator = 0;
    wheelAccumulator += delta;
    if (Math.abs(wheelAccumulator) < 36) return;

    wheelGestureConsumed = true;
    const direction = wheelAccumulator < 0 ? 1 : -1;
    wheelAccumulator = 0;
    switchZoom(direction);
  },
  { passive: false },
);

app.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (ui.minigame) closeMinigame();
    else if (ui.sheet) closeSheet();
    return;
  }

  const modal = document.querySelector(".sheet, .game-modal");
  if (event.key === "Tab" && modal) {
    const focusable = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')];
    if (focusable.length) {
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  const pet = event.target.closest('[data-action="pet"]');
  if (pet && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    touchPet();
  }
});

app.addEventListener("submit", (event) => {
  if (!event.target.matches('[data-form="rename"]')) return;
  event.preventDefault();
  const form = new FormData(event.target);
  const name = String(form.get("petName") || "").trim();
  if (!name) {
    pushToast("名字不能为空", "CircleAlert");
    return;
  }
  game.rename(name);
  pulse("success");
  pushToast("名字已经保存", "Check");
});

game.subscribe((nextState, event) => {
  const previousLevel = state.level;
  state = nextState;
  if (state.level > previousLevel) {
    ui.speech = `升级到 ${state.level} 级啦！`;
    ui.reaction = true;
  }
  if (event.type === "set_field") ui.speech = `${FIELD_META[state.field].name}的空气不一样呢！`;
  render();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !ui.minigame) game.sync();
});

window.addEventListener("focus", () => {
  if (!ui.minigame) game.sync();
});

window.setInterval(() => {
  if (!ui.minigame) game.sync();
}, 60_000);

render();
