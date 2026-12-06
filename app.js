(() => {
  "use strict";

  const STORAGE_KEY = "wte_user_state_v1";
  const WHEEL_MAX_ITEMS = 12;
  const COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 小時

  const TIME_OPTIONS = [
    { key: "breakfast", label: "早餐" },
    { key: "lunch", label: "午餐" },
    { key: "tea", label: "下午茶" },
    { key: "dinner", label: "晚餐" },
    { key: "late", label: "宵夜" }
  ];

  const BUDGET_OPTIONS = [
    { key: "$", label: "$ 銅板價" },
    { key: "$$", label: "$$ 100–250" },
    { key: "$$$", label: "$$$ 250+" }
  ];

  const PEOPLE_OPTIONS = [
    { key: "solo", label: "一個人吃" },
    { key: "group", label: "2–4 人小聚" }
  ];

  const EXCLUDE_OPTIONS = [
    { key: "garlic", label: "蒜頭" },
    { key: "spicy", label: "辣味" },
    { key: "alcohol", label: "酒精" },
    { key: "soupy", label: "湯湯水水" },
    { key: "fried", label: "炸物" },
    { key: "beef", label: "牛" },
    { key: "pork", label: "豬" },
    { key: "seafood", label: "海鮮" },
    { key: "fastfood", label: "速食" }
  ];

  const WHEEL_PALETTE = [
    "#2c3549", "#3b2f4a", "#263e45", "#43332c",
    "#2f3d56", "#3d334c", "#2a443c", "#47392e",
    "#333c52", "#443043", "#283b4a", "#3f3b2e"
  ];

  // 本機直接開檔（CORS 限制）時的備援清單
  const FALLBACK_PRESETS = [
    { id: "p01", name: "滷肉飯", category: "國民小吃", time: ["lunch", "dinner", "late"], budget: ["$"], people: ["solo", "group"], exclude: ["pork"], searchQuery: "滷肉飯" },
    { id: "p06", name: "牛肉麵", category: "國民小吃", time: ["lunch", "dinner", "late"], budget: ["$$"], people: ["solo", "group"], exclude: ["soupy", "beef"], searchQuery: "牛肉麵" },
    { id: "p13", name: "石二鍋", category: "連鎖餐飲", time: ["lunch", "dinner"], budget: ["$$", "$$$"], people: ["solo", "group"], exclude: ["soupy"], searchQuery: "石二鍋" },
    { id: "p14", name: "薩莉亞", category: "連鎖餐飲", time: ["lunch", "tea", "dinner"], budget: ["$$"], people: ["solo", "group"], exclude: [], searchQuery: "薩莉亞" },
    { id: "p15", name: "八方雲集", category: "連鎖餐飲", time: ["lunch", "dinner"], budget: ["$", "$$"], people: ["solo", "group"], exclude: ["pork"], searchQuery: "八方雲集" },
    { id: "p21", name: "麥當勞", category: "速食炸物", time: ["breakfast", "lunch", "tea", "dinner", "late"], budget: ["$$"], people: ["solo", "group"], exclude: ["fried", "fastfood"], searchQuery: "麥當勞" },
    { id: "p28", name: "雞腿便當", category: "便當與餐盒", time: ["lunch", "dinner"], budget: ["$$"], people: ["solo"], exclude: ["fried"], searchQuery: "雞腿飯 便當" },
    { id: "p30", name: "水煮健康餐盒", category: "便當與餐盒", time: ["lunch", "dinner"], budget: ["$$"], people: ["solo"], exclude: [], searchQuery: "健康餐盒" },
    { id: "p32", name: "日式拉麵", category: "異國與聚餐", time: ["lunch", "dinner", "late"], budget: ["$$", "$$$"], people: ["solo", "group"], exclude: ["soupy", "pork"], searchQuery: "日式拉麵" },
    { id: "p42", name: "便利商店組合餐", category: "手搖與點心", time: ["breakfast", "lunch", "tea", "dinner", "late"], budget: ["$", "$$"], people: ["solo"], exclude: [], searchQuery: "便利商店" }
  ];

  // App State
  let presets = [];
  let userState = loadUserState();
  let filters = {
    time: detectCurrentTimeSlot(),
    budget: null,
    people: null,
    exclude: new Set()
  };

  let ignoreCooldownTemp = false;
  let preferredMode = userState.preferredMode || "wheel";
  let activeMode = preferredMode;
  let isSpinning = false;
  let currentCandidates = [];
  let lastWinner = null;
  let wheelRotation = 0;

  // Web Audio
  let audioCtx = null;

  // DOM Elements
  const $ = (id) => document.getElementById(id);
  const el = {
    muteBtn: $("muteBtn"),
    listBtn: $("listBtn"),
    modeWheelBtn: $("modeWheelBtn"),
    modeSlotBtn: $("modeSlotBtn"),
    modeNotice: $("modeNotice"),
    matchCount: $("matchCount"),
    cooldownBadge: $("cooldownBadge"),
    stageWheel: $("stageWheel"),
    wheelCanvas: $("wheelCanvas"),
    wheelPointer: $("wheelPointer"),
    stageSlot: $("stageSlot"),
    slotTrack: $("slotTrack"),
    stageEmpty: $("stageEmpty"),
    emptyMsg: $("emptyMsg"),
    ignoreCooldownBtn: $("ignoreCooldownBtn"),
    resetFiltersEmptyBtn: $("resetFiltersEmptyBtn"),
    spinBtn: $("spinBtn"),
    resultCard: $("resultCard"),
    resultCategory: $("resultCategory"),
    resultBudget: $("resultBudget"),
    resultName: $("resultName"),
    resultTags: $("resultTags"),
    btnMaps: $("btnMaps"),
    btnPanda: $("btnPanda"),
    btnUber: $("btnUber"),
    btnCopy: $("btnCopy"),
    btnConfirmEat: $("btnConfirmEat"),
    btnReroll: $("btnReroll"),
    filterToggleBtn: $("filterToggleBtn"),
    filterPanel: $("filterPanel"),
    activeFilterCount: $("activeFilterCount"),
    resetFiltersBtn: $("resetFiltersBtn"),
    filterTime: $("filterTime"),
    filterBudget: $("filterBudget"),
    filterPeople: $("filterPeople"),
    filterExclude: $("filterExclude"),
    listModal: $("listModal"),
    closeModalBtn: $("closeModalBtn"),
    addCustomForm: $("addCustomForm"),
    customNameInput: $("customNameInput"),
    clearAllCooldownBtn: $("clearAllCooldownBtn"),
    candidateList: $("candidateList"),
    footerEmail: $("footerEmail"),
    toast: $("toast")
  };

  // --- Initialization ---
  async function init() {
    renderFooterEmail();
    renderMuteIcon();
    buildFilterChips();
    bindEvents();
    await loadPresets();
    cleanExpiredCooldowns();
    refreshUI();
    registerSW();
  }

  function detectCurrentTimeSlot() {
    const h = new Date().getHours();
    if (h >= 5 && h < 10) return "breakfast";
    if (h >= 10 && h < 14) return "lunch";
    if (h >= 14 && h < 17) return "tea";
    if (h >= 17 && h < 21) return "dinner";
    return "late";
  }

  async function loadPresets() {
    try {
      const res = await fetch("./data/presets.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        presets = data;
        return;
      }
    } catch (err) {
      console.warn("無法載入 data/presets.json，啟用內建備援清單：", err);
    }
    presets = FALLBACK_PRESETS;
  }

  function loadUserState() {
    const defaults = {
      version: 1,
      muted: false,
      preferredMode: "wheel",
      hiddenIds: [],
      cooldowns: {},
      customItems: []
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
        cooldowns: parsed.cooldowns && typeof parsed.cooldowns === "object" ? parsed.cooldowns : {},
        customItems: Array.isArray(parsed.customItems) ? parsed.customItems : []
      };
    } catch {
      return defaults;
    }
  }

  function saveUserState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      // 忽略私密瀏覽配額錯誤
    }
  }

  function cleanExpiredCooldowns() {
    const now = Date.now();
    let changed = false;
    for (const [id, until] of Object.entries(userState.cooldowns)) {
      if (until <= now) {
        delete userState.cooldowns[id];
        changed = true;
      }
    }
    if (changed) saveUserState();
  }

  function getAllItems() {
    return [...userState.customItems, ...presets];
  }

  // --- Filter Engine ---
  function computePool() {
    cleanExpiredCooldowns();
    const now = Date.now();
    const hiddenSet = new Set(userState.hiddenIds);

    const matchedWithoutCooldown = getAllItems().filter((item) => {
      if (hiddenSet.has(item.id)) return false;
      if (filters.time && !item.time.includes(filters.time)) return false;
      if (filters.budget && !item.budget.includes(filters.budget)) return false;
      if (filters.people && !item.people.includes(filters.people)) return false;
      for (const ex of filters.exclude) {
        if (item.exclude && item.exclude.includes(ex)) return false;
      }
      return true;
    });

    const cooledCount = matchedWithoutCooldown.filter(
      (item) => (userState.cooldowns[item.id] || 0) > now
    ).length;

    const available = ignoreCooldownTemp
      ? matchedWithoutCooldown
      : matchedWithoutCooldown.filter((item) => (userState.cooldowns[item.id] || 0) <= now);

    return { available, cooledCount };
  }

  function refreshUI() {
    const { available, cooledCount } = computePool();
    currentCandidates = available;

    el.matchCount.textContent = String(available.length);

    if (cooledCount > 0 && !ignoreCooldownTemp) {
      el.cooldownBadge.classList.remove("hidden");
      el.cooldownBadge.querySelector("strong").textContent = String(cooledCount);
    } else {
      el.cooldownBadge.classList.add("hidden");
    }

    updateActiveFilterCount();

    // 超過 12 項自動鎖定為老虎機
    const mustUseSlot = available.length > WHEEL_MAX_ITEMS;
    if (mustUseSlot) {
      activeMode = "slot";
      el.modeWheelBtn.disabled = true;
      el.modeWheelBtn.classList.add("is-disabled");
      el.modeNotice.classList.remove("hidden");
    } else {
      activeMode = preferredMode;
      el.modeWheelBtn.disabled = false;
      el.modeWheelBtn.classList.remove("is-disabled");
      el.modeNotice.classList.add("hidden");
    }

    el.modeWheelBtn.classList.toggle("active", activeMode === "wheel");
    el.modeWheelBtn.setAttribute("aria-selected", String(activeMode === "wheel"));
    el.modeSlotBtn.classList.toggle("active", activeMode === "slot");
    el.modeSlotBtn.setAttribute("aria-selected", String(activeMode === "slot"));

    // 切換舞台狀態
    if (available.length === 0) {
      el.stageWheel.classList.add("hidden");
      el.stageSlot.classList.add("hidden");
      el.stageEmpty.classList.remove("hidden");
      el.spinBtn.disabled = true;

      if (cooledCount > 0) {
        el.emptyMsg.textContent = `符合條件的 ${cooledCount} 項都在冷卻中`;
        el.ignoreCooldownBtn.classList.remove("hidden");
      } else {
        el.emptyMsg.textContent = "條件太嚴格了，沒有符合的餐點";
        el.ignoreCooldownBtn.classList.add("hidden");
      }
      return;
    }

    el.stageEmpty.classList.add("hidden");
    el.spinBtn.disabled = isSpinning;

    if (activeMode === "wheel") {
      el.stageWheel.classList.remove("hidden");
      el.stageSlot.classList.add("hidden");
      drawWheel();
    } else {
      el.stageWheel.classList.add("hidden");
      el.stageSlot.classList.remove("hidden");
      renderSlotIdle();
    }
  }

  // --- Filter Chips ---
  function buildFilterChips() {
    renderSingleSelectRow(el.filterTime, TIME_OPTIONS, () => filters.time, (val) => {
      filters.time = filters.time === val ? null : val;
      ignoreCooldownTemp = false;
      syncChipStates();
      refreshUI();
    });

    renderSingleSelectRow(el.filterBudget, BUDGET_OPTIONS, () => filters.budget, (val) => {
      filters.budget = filters.budget === val ? null : val;
      ignoreCooldownTemp = false;
      syncChipStates();
      refreshUI();
    });

    renderSingleSelectRow(el.filterPeople, PEOPLE_OPTIONS, () => filters.people, (val) => {
      filters.people = filters.people === val ? null : val;
      ignoreCooldownTemp = false;
      syncChipStates();
      refreshUI();
    });

    el.filterExclude.innerHTML = "";
    EXCLUDE_OPTIONS.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip exclude";
      btn.dataset.key = opt.key;
      btn.textContent = "不要" + opt.label;
      btn.addEventListener("click", () => {
        if (filters.exclude.has(opt.key)) {
          filters.exclude.delete(opt.key);
        } else {
          filters.exclude.add(opt.key);
        }
        ignoreCooldownTemp = false;
        syncChipStates();
        refreshUI();
      });
      el.filterExclude.appendChild(btn);
    });

    syncChipStates();
  }

  function renderSingleSelectRow(container, options, getter, onSelect) {
    container.innerHTML = "";
    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.dataset.key = opt.key;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => onSelect(opt.key));
      container.appendChild(btn);
    });
  }

  function syncChipStates() {
    el.filterTime.querySelectorAll(".chip").forEach((b) => {
      b.classList.toggle("active", b.dataset.key === filters.time);
    });
    el.filterBudget.querySelectorAll(".chip").forEach((b) => {
      b.classList.toggle("active", b.dataset.key === filters.budget);
    });
    el.filterPeople.querySelectorAll(".chip").forEach((b) => {
      b.classList.toggle("active", b.dataset.key === filters.people);
    });
    el.filterExclude.querySelectorAll(".chip").forEach((b) => {
      b.classList.toggle("active", filters.exclude.has(b.dataset.key));
    });
  }

  function updateActiveFilterCount() {
    const count =
      (filters.time ? 1 : 0) +
      (filters.budget ? 1 : 0) +
      (filters.people ? 1 : 0) +
      filters.exclude.size;

    if (count > 0) {
      el.activeFilterCount.textContent = String(count);
      el.activeFilterCount.classList.remove("hidden");
    } else {
      el.activeFilterCount.classList.add("hidden");
    }
  }

  function resetAllFilters() {
    filters.time = null;
    filters.budget = null;
    filters.people = null;
    filters.exclude.clear();
    ignoreCooldownTemp = false;
    syncChipStates();
    refreshUI();
    showToast("已重置全部篩選");
  }

  // --- Wheel Renderer & Animator ---
  function drawWheel() {
    const canvas = el.wheelCanvas;
    const items = currentCandidates;
    if (!items.length) return;

    const dpr = window.devicePixelRatio || 1;
    const cssSize = canvas.clientWidth || 290;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const radius = cssSize / 2 - 4;
    const count = items.length;
    const sliceAngle = (2 * Math.PI) / count;

    items.forEach((item, i) => {
      const start = wheelRotation + i * sliceAngle;
      const end = start + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();

      ctx.fillStyle = WHEEL_PALETTE[i % WHEEL_PALETTE.length];
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();

      // Label
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + sliceAngle / 2);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f3f5f9";
      const fontSize = count <= 6 ? 14 : count <= 9 ? 13 : 11.5;
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif`;

      const label = item.name.length > 7 ? item.name.slice(0, 6) + "…" : item.name;
      ctx.fillText(label, radius - 14, 0);
      ctx.restore();
    });

    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 179, 71, 0.55)";
    ctx.stroke();
  }

  function spinWheel(winnerIndex) {
    const count = currentCandidates.length;
    const sliceAngle = (2 * Math.PI) / count;
    const pointerAngle = 1.5 * Math.PI; // 12 點鐘方向
    const jitter = (Math.random() - 0.5) * 0.65;

    let desiredMod = (pointerAngle - (winnerIndex + 0.5 + jitter) * sliceAngle) % (2 * Math.PI);
    if (desiredMod < 0) desiredMod += 2 * Math.PI;

    const startRot = wheelRotation;
    const currentMod = ((startRot % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let delta = desiredMod - currentMod;
    if (delta <= 0) delta += 2 * Math.PI;

    const spins = 5 + Math.floor(Math.random() * 2);
    const totalDelta = spins * 2 * Math.PI + delta;
    const duration = 3400;
    const startTime = performance.now();
    let lastSliceIdx = -1;

    function frame(now) {
      const t = Math.min((now - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 4);
      wheelRotation = startRot + totalDelta * ease;
      drawWheel();

      const norm = ((pointerAngle - wheelRotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const currentIdx = Math.floor(norm / sliceAngle) % count;
      if (currentIdx !== lastSliceIdx) {
        lastSliceIdx = currentIdx;
        playTick();
        bumpPointer();
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        finishSpin(currentCandidates[winnerIndex]);
      }
    }

    requestAnimationFrame(frame);
  }

  function bumpPointer() {
    el.wheelPointer.classList.add("pointer-bump");
    clearTimeout(bumpPointer._t);
    bumpPointer._t = setTimeout(() => el.wheelPointer.classList.remove("pointer-bump"), 60);
  }

  // --- Slot Machine Renderer & Animator ---
  function createSlotRow(item) {
    const row = document.createElement("div");
    row.className = "slot-item";

    const title = document.createElement("div");
    title.className = "slot-item-name";
    title.textContent = item.name;

    const sub = document.createElement("div");
    sub.className = "slot-item-sub";
    sub.textContent = `${item.category} · ${item.budget.join("/")}`;

    row.appendChild(title);
    row.appendChild(sub);
    return row;
  }

  function renderSlotIdle() {
    const items = currentCandidates;
    if (!items.length) return;

    const centerItem = lastWinner && items.some((x) => x.id === lastWinner.id)
      ? lastWinner
      : items[0];
    const centerIdx = items.findIndex((x) => x.id === centerItem.id);
    const prevItem = items[(centerIdx - 1 + items.length) % items.length];
    const nextItem = items[(centerIdx + 1) % items.length];

    el.slotTrack.innerHTML = "";
    [prevItem, centerItem, nextItem].forEach((item) => {
      el.slotTrack.appendChild(createSlotRow(item));
    });
    el.slotTrack.style.transform = "translateY(0px)";
  }

  function spinSlot(winnerIndex) {
    const items = currentCandidates;
    const winner = items[winnerIndex];
    const itemHeight = 64;
    const totalRows = 30;
    const strip = [];

    for (let i = 0; i < totalRows; i++) {
      strip.push(items[Math.floor(Math.random() * items.length)]);
    }
    // 確保最後三格為 [上一個, 中獎者, 下一個]
    strip.push(items[(winnerIndex - 1 + items.length) % items.length]);
    strip.push(winner);
    strip.push(items[(winnerIndex + 1) % items.length]);

    el.slotTrack.innerHTML = "";
    strip.forEach((item) => el.slotTrack.appendChild(createSlotRow(item)));

    const targetIndex = strip.length - 2; // winner 在倒數第二格，置中需扣 1 格高度
    const targetY = (targetIndex - 1) * itemHeight;
    const duration = 2900;
    const startTime = performance.now();
    let lastStep = 0;

    function frame(now) {
      const t = Math.min((now - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 4);
      const currentY = targetY * ease;
      el.slotTrack.style.transform = `translateY(-${currentY}px)`;

      const step = Math.floor(currentY / itemHeight);
      if (step !== lastStep) {
        lastStep = step;
        playTick();
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        finishSpin(winner);
      }
    }

    requestAnimationFrame(frame);
  }

  // --- Spin Flow ---
  function startSpin() {
    if (isSpinning || currentCandidates.length === 0) return;

    unlockAudio();
    isSpinning = true;
    el.spinBtn.disabled = true;
    el.spinBtn.querySelector(".spin-btn-text").textContent = "挑選中…";
    el.resultCard.classList.add("hidden");

    let winnerIndex = Math.floor(Math.random() * currentCandidates.length);
    // 超過 1 個選項時，盡量不連續兩次抽到同一個
    if (currentCandidates.length > 1 && lastWinner && currentCandidates[winnerIndex].id === lastWinner.id) {
      winnerIndex = (winnerIndex + 1 + Math.floor(Math.random() * (currentCandidates.length - 1))) % currentCandidates.length;
    }

    if (activeMode === "wheel") {
      spinWheel(winnerIndex);
    } else {
      spinSlot(winnerIndex);
    }
  }

  function finishSpin(winner) {
    isSpinning = false;
    lastWinner = winner;
    el.spinBtn.disabled = false;
    el.spinBtn.querySelector(".spin-btn-text").textContent = "幫我決定！";

    playWin();
    showResult(winner);
  }

  function showResult(item) {
    el.resultCategory.textContent = item.category;
    el.resultBudget.textContent = item.budget.join(" / ");
    el.resultName.textContent = item.name;

    const timeLabels = item.time
      .map((t) => TIME_OPTIONS.find((o) => o.key === t)?.label)
      .filter(Boolean)
      .join(" · ");
    el.resultTags.textContent = timeLabels ? `適合時段：${timeLabels}` : "全時段推薦";

    const query = encodeURIComponent(item.searchQuery || item.name);
    el.btnMaps.href = `https://www.google.com/maps/search/?api=1&query=${query}`;
    el.btnPanda.href = `https://www.foodpanda.com.tw/search?q=${query}`;
    el.btnUber.href = `https://www.ubereats.com/tw/search?q=${query}`;

    el.resultCard.classList.remove("hidden");
    el.resultCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // --- Web Audio Synthesizer ---
  function unlockAudio() {
    if (userState.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function playTick() {
    if (userState.muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.025);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  function playWin() {
    if (userState.muted || !audioCtx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const base = audioCtx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const t = base + idx * 0.075;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  function renderMuteIcon() {
    el.muteBtn.textContent = userState.muted ? "🔇" : "🔊";
    el.muteBtn.setAttribute("aria-pressed", String(userState.muted));
  }

  // --- List & Cooldown Modal ---
  function openModal() {
    renderModalList();
    el.listModal.classList.remove("hidden");
  }

  function closeModal() {
    el.listModal.classList.add("hidden");
  }

  function renderModalList() {
    cleanExpiredCooldowns();
    const now = Date.now();
    const hiddenSet = new Set(userState.hiddenIds);
    const items = getAllItems();

    el.candidateList.innerHTML = "";

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "candidate-row";
      const isHidden = hiddenSet.has(item.id);
      const coolUntil = userState.cooldowns[item.id] || 0;
      const isCooled = coolUntil > now;
      if (isHidden) li.classList.add("is-hidden-item");

      const info = document.createElement("div");
      info.className = "candidate-info";

      const title = document.createElement("span");
      title.className = "candidate-title";
      title.textContent = item.name;

      const sub = document.createElement("span");
      sub.className = "candidate-sub";
      if (isCooled) {
        const hrs = Math.max(1, Math.ceil((coolUntil - now) / 3600000));
        sub.textContent = `${item.category} · ❄️ 冷卻中（剩約 ${hrs} 小時）`;
      } else {
        sub.textContent = `${item.category} · ${item.budget.join("/")}`;
      }

      info.appendChild(title);
      info.appendChild(sub);

      const actions = document.createElement("div");
      actions.className = "candidate-actions";

      if (isCooled) {
        const unfreezeBtn = document.createElement("button");
        unfreezeBtn.type = "button";
        unfreezeBtn.className = "mini-btn cool";
        unfreezeBtn.textContent = "解凍";
        unfreezeBtn.addEventListener("click", () => {
          delete userState.cooldowns[item.id];
          saveUserState();
          renderModalList();
          refreshUI();
          showToast(`已解凍「${item.name}」`);
        });
        actions.appendChild(unfreezeBtn);
      }

      if (item.id.startsWith("custom_")) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "mini-btn del";
        delBtn.textContent = "刪除";
        delBtn.addEventListener("click", () => {
          userState.customItems = userState.customItems.filter((c) => c.id !== item.id);
          delete userState.cooldowns[item.id];
          saveUserState();
          renderModalList();
          refreshUI();
          showToast(`已刪除「${item.name}」`);
        });
        actions.appendChild(delBtn);
      } else {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "mini-btn";
        toggleBtn.textContent = isHidden ? "恢復" : "隱藏";
        toggleBtn.addEventListener("click", () => {
          if (hiddenSet.has(item.id)) {
            userState.hiddenIds = userState.hiddenIds.filter((id) => id !== item.id);
          } else {
            userState.hiddenIds.push(item.id);
          }
          saveUserState();
          renderModalList();
          refreshUI();
        });
        actions.appendChild(toggleBtn);
      }

      li.appendChild(info);
      li.appendChild(actions);
      el.candidateList.appendChild(li);
    });
  }

  // --- Events ---
  function bindEvents() {
    el.spinBtn.addEventListener("click", startSpin);
    el.btnReroll.addEventListener("click", startSpin);

    el.modeWheelBtn.addEventListener("click", () => {
      if (isSpinning || el.modeWheelBtn.disabled) return;
      preferredMode = "wheel";
      userState.preferredMode = "wheel";
      saveUserState();
      refreshUI();
    });

    el.modeSlotBtn.addEventListener("click", () => {
      if (isSpinning) return;
      preferredMode = "slot";
      userState.preferredMode = "slot";
      saveUserState();
      refreshUI();
    });

    el.muteBtn.addEventListener("click", () => {
      userState.muted = !userState.muted;
      saveUserState();
      renderMuteIcon();
      showToast(userState.muted ? "已靜音" : "已開啟音效");
    });

    el.btnCopy.addEventListener("click", async () => {
      if (!lastWinner) return;
      const text = lastWinner.searchQuery || lastWinner.name;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已複製「${text}」`);
      } catch {
        showToast("複製失敗，請手動選取文字");
      }
    });

    el.btnConfirmEat.addEventListener("click", () => {
      if (!lastWinner) return;
      userState.cooldowns[lastWinner.id] = Date.now() + COOLDOWN_MS;
      saveUserState();
      showToast(`已鎖定「${lastWinner.name}」，48 小時內不會重複抽到`);
      refreshUI();
    });

    el.filterToggleBtn.addEventListener("click", () => {
      const expanded = el.filterToggleBtn.getAttribute("aria-expanded") === "true";
      el.filterToggleBtn.setAttribute("aria-expanded", String(!expanded));
      el.filterPanel.classList.toggle("hidden", expanded);
    });

    el.resetFiltersBtn.addEventListener("click", resetAllFilters);
    el.resetFiltersEmptyBtn.addEventListener("click", resetAllFilters);

    el.ignoreCooldownBtn.addEventListener("click", () => {
      ignoreCooldownTemp = true;
      refreshUI();
      showToast("本次暫時忽略冷卻限制");
    });

    el.listBtn.addEventListener("click", openModal);
    el.closeModalBtn.addEventListener("click", closeModal);
    el.listModal.addEventListener("click", (e) => {
      if (e.target === el.listModal) closeModal();
    });

    el.addCustomForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = el.customNameInput.value.trim();
      if (!name) return;

      const newItem = {
        id: "custom_" + Date.now(),
        name,
        category: "私房愛店",
        time: ["breakfast", "lunch", "tea", "dinner", "late"],
        budget: ["$", "$$", "$$$"],
        people: ["solo", "group"],
        exclude: [],
        searchQuery: name
      };

      userState.customItems.unshift(newItem);
      saveUserState();
      el.customNameInput.value = "";
      renderModalList();
      refreshUI();
      showToast(`已加入私房店「${name}」`);
    });

    el.clearAllCooldownBtn.addEventListener("click", () => {
      userState.cooldowns = {};
      saveUserState();
      renderModalList();
      refreshUI();
      showToast("已解除全部冷卻");
    });

    window.addEventListener("resize", () => {
      if (activeMode === "wheel" && !isSpinning) drawWheel();
    });
  }

  // --- Utilities ---
  function renderFooterEmail() {
    const user = "x778888778";
    const domain = "gmail.com";
    const addr = `${user}@${domain}`;
    const link = document.createElement("a");
    link.href = `mailto:${addr}`;
    link.textContent = addr;
    el.footerEmail.appendChild(link);
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.remove("show"), 2000);
  }

  function registerSW() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  init();
})();
