
    import { createVillageScene } from "./village-scene.mjs";
    import { createFireworksShow } from "./fireworks-show.mjs";
    import { createKeepsakeInspect } from "./keepsake-inspect.mjs";

    // 默认照片数据。首次打开时可从这些内嵌照片建立照片库。
    const DEFAULT_PHOTO_FILES = [
      { baseName: "photo1", ext: "jpg", note: "照片 01" },
      { baseName: "photo2", ext: "jpg", note: "照片 02" },
      { baseName: "photo3", ext: "jpg", note: "照片 03" },
      { baseName: "photo5", ext: "jpg", note: "照片 05" },
      { baseName: "photo6", ext: "jpg", note: "照片 06" },
      { baseName: "photo7", ext: "jpg", note: "照片 07" },
      { baseName: "photo8", ext: "jpg", note: "照片 08" },
      { baseName: "photo9", ext: "jpg", note: "照片 09" },
      { baseName: "photo10", ext: "jpg", note: "照片 10" },
      { baseName: "photo11", ext: "jpg", note: "照片 11" },
      { baseName: "photo13", ext: "jpg", note: "照片 13" },
      { baseName: "photo14", ext: "jpg", note: "照片 14" }
    ];
    let PHOTO_FILES = DEFAULT_PHOTO_FILES.slice();
    let PHOTO_COUNT = PHOTO_FILES.length;

    /**
     * 14 个卡槽沿黄金角螺旋均匀分布。黄金角避免照片在某一侧重叠，
     * 半径随高度轻微收束，让画框像真正挂在树冠外侧。
     * 真实树冠比这个初值更宽，载入模型后再按树的轮廓把卡槽外推。
     */
    const PHOTO_GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
    const PHOTO_TREE_CLEARANCE = 1.18;
    const PHOTO_CARD_HALF_HEIGHT = 0.36;
    function buildPhotoSlots(count) {
      if (count <= 0) return [];
      return Array.from({ length: count }, (_, index) => {
        const t = (index + 0.5) / count;
        const y = -1.55 + t * 4.85;
        const angle = index * PHOTO_GOLDEN_ANGLE + (index % 2) * 0.12;
        const radius = 3.18 - t * 1.22 + Math.sin(index * 1.7) * 0.06;
        return {
          x: Math.sin(angle) * radius,
          y,
          z: Math.cos(angle) * radius,
          rotY: angle,
          scale: 0.66 + (index % 3) * 0.035
        };
      });
    }
    let photoSlots = buildPhotoSlots(PHOTO_COUNT);

    // 手势判定阈值集中于此，避免移动端反复翻阅长代码。
    const PINCH_RATIO_THRESHOLD = 0.26; // 拇指尖与食指尖距离 / 手掌长度
    const PINCH_ABSOLUTE_THRESHOLD = 0.048; // 归一化坐标下的兜底距离
    const GESTURE_HOLD_FRAMES = 3; // 握拳连续 3 帧即生效，过滤手部抖动
    const PINCH_HOLD_FRAMES = 2; // 捏合连续 2 帧后触发，避免误触
    const FOCUS_SCALE = 2.8;
    const PARTICLE_COUNT = 50000;
    const PHOTO_TREE_SAMPLE_COUNT = 24000;
    const TREE_SOURCE_FILE = "tree-source.jpg";
    const TREE_SOURCE_MAX_EDGE = 512;
    const TREE_SOURCE_GAMMA = 1.42;
    const TREE_SOURCE_EDGE_BOOST = 0.72;
    const TREE_SOURCE_LUMA_THRESHOLD = 0.09;
    const PHOTO_TREE_DEPTH_SCALE = 2.0;
    // 恢复原始程序化螺旋树；tree-source 照片采样代码保留但不再启用。
    const USE_PROCEDURAL_TREE = true;
    const ORNAMENT_COUNT = 0;
    const TREE_HEIGHT = 8.35;
    const TREE_RADIUS = 3.02;
    const TREE_TIER_COUNT = 6;
    const TREE_TIER_OVERLAP = 1.16;
    function treeTierRadius(t) {
      const height = Math.min(1, Math.max(0, t));
      const envelope = (u) =>
        Math.pow(1 - u, 0.62) * TREE_RADIUS * (1 - 0.04 * Math.sin(u * Math.PI));
      let radius = 0.08;
      for (let tier = 0; tier < TREE_TIER_COUNT; tier += 1) {
        const t0 = tier / TREE_TIER_COUNT;
        const t1 = Math.min(1, (tier + TREE_TIER_OVERLAP) / TREE_TIER_COUNT);
        if (height < t0 || height > t1) continue;
        const local = Math.min(1, Math.max(0, (height - t0) / Math.max(0.0001, t1 - t0)));
        const skirt = envelope(t0) * (1.1 - 0.64 * Math.pow(local, 0.72));
        radius = Math.max(radius, skirt);
      }
      if (height > 0.94) {
        radius = Math.min(radius, Math.max(0.08, envelope(height) * 1.2));
      }
      return radius;
    }
    const SCATTER_CORE_RADIUS = 6.55;
    const FRAGMENT_COUNT = 14000;
    const GROUND_Y = 0;
    const TREE_BOTTOM_LOCAL = -TREE_HEIGHT * 0.48;
    const TREE_WORLD_OFFSET_Y = -TREE_BOTTOM_LOCAL;
    const GROWTH_DURATION_SECONDS = 12.2;
    const GROWTH_SPIRAL_TURNS = 7.2;
    const GROWTH_BODY_END = 0.84;
    const GROWTH_STAR_START = 0.82;
    const IS_MOBILE_SCENE =
      typeof window !== "undefined" &&
      (window.matchMedia("(pointer: coarse)").matches ||
        Math.min(window.innerWidth, window.innerHeight) < 760);
    const SNOW_COUNT = IS_MOBILE_SCENE ? 720 : 2200;
    const GROUND_SPARKLE_COUNT = 420;
    const MOON_POSITION = { x: 6.4, y: 12.6, z: -17.2 };
    const AUTO_ROTATE_SPEED = 0.15;
    const POINT_ROTATION_SENSITIVITY = 0.005;
    const OPEN_GESTURE_HOLD_FRAMES = 10; // 张手静止约半秒才散开，移动时优先旋转
    const PALM_MOVE_DEAD_ZONE = 0.006; // 只检测横向归一化位移
    const PALM_ROTATION_SENSITIVITY = 3.2;

    const canvasWrap = document.getElementById("canvas-wrap");
    const videoEl = document.getElementById("cam-video");
    const loaderEl = document.getElementById("loader");
    const loaderStatusEl = document.getElementById("loader-status");
    const gestureHintEl = document.getElementById("gesture-hint");
    const handStateEl = document.getElementById("hand-state");
    const photoCountEl = document.getElementById("photo-count");
    const photoManagerButton = document.getElementById("btn-photos");
    const photoManagerModal = document.getElementById("photo-manager-modal");
    const photoManagerClose = document.getElementById("photo-manager-close");
    const photoManagerList = document.getElementById("photo-manager-list");
    const photoManagerCount = document.getElementById("photo-manager-count");
    const photoManagerReset = document.getElementById("photo-manager-reset");
    const photoManagerCancel = document.getElementById("photo-manager-cancel");
    const photoManagerAdd = document.getElementById("photo-manager-add");
    const photoManagerSave = document.getElementById("photo-manager-save");
    const photoManagerFile = document.getElementById("photo-manager-file");
    const musicButton = document.getElementById("btn-music");
    const letterButton = document.getElementById("btn-letter");
    const letterModal = document.getElementById("letter-modal");
    const letterCloseButton = document.getElementById("letter-close");
    const toastEl = document.getElementById("toast");
    const photoFocusOverlay = document.getElementById("photo-focus-overlay");
    const photoFocusImage = document.getElementById("photo-focus-image");
    const photoFocusCaption = document.getElementById("photo-focus-caption");
    const photoFocusClose = document.getElementById("photo-focus-close");
    const photoPreviewStage = document.querySelector(".photo-preview-stage");
    const photoTransformButtons = Array.from(
      document.querySelectorAll("[data-photo-action]")
    );

    const PHOTO_LIBRARY_DB_NAME = "noel-photo-library";
    const PHOTO_LIBRARY_STORE = "settings";
    const PHOTO_LIBRARY_KEY = "active-library";
    const MAX_MANAGED_PHOTOS = 30;
    let activePhotoLibrary = [];
    let workingPhotoLibrary = [];
    let pendingPhotoReplaceIndex = null;
    let photoManagerLastFocus = null;

    function defaultPhotoLibrary() {
      return DEFAULT_PHOTO_FILES.map((file, index) => {
        const fileName = `${file.baseName}.${normaliseExtension(file.ext)}`;
        const stableNumber = file.baseName.replace(/\D/g, "") || String(index + 1);
        return {
          id: `default-${stableNumber}`,
          key: fileName,
          name: fileName,
          dataUrl: window.__EMBEDDED_PHOTOS__?.[fileName] || null,
          url: fileName
        };
      });
    }

    function applyPhotoLibrary(library) {
      activePhotoLibrary = Array.isArray(library)
        ? library.filter((item) => {
            if (!item || (!item.dataUrl && !item.url)) return false;
            // 清理旧版本缓存中的两张已删除默认照片，但不影响用户后来替换的同位置照片。
            const removedDefault =
              item.id === "default-4" ||
              item.id === "default-12" ||
              item.key === "photo4.jpg" ||
              item.key === "photo12.jpg";
            return !removedDefault;
          })
        : [];
      PHOTO_COUNT = activePhotoLibrary.length;
      PHOTO_FILES = activePhotoLibrary.map((item, index) => {
        const sourceName = String(item.name || `photo-${index + 1}.jpg`);
        const dotIndex = sourceName.lastIndexOf(".");
        return {
          baseName: dotIndex > 0 ? sourceName.slice(0, dotIndex) : sourceName,
          ext: dotIndex > 0 ? sourceName.slice(dotIndex + 1) : "jpg",
          note: `照片 ${String(index + 1).padStart(2, "0")}`,
          key: item.key || item.id || `managed-${index + 1}`,
          dataUrl: item.dataUrl || item.url || ""
        };
      });
      photoSlots = buildPhotoSlots(PHOTO_COUNT);
      photoCountEl.textContent = `0 / ${PHOTO_FILES.length}`;
    }

    function openPhotoLibraryDb() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error("IndexedDB unavailable"));
          return;
        }
        const request = window.indexedDB.open(PHOTO_LIBRARY_DB_NAME, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(PHOTO_LIBRARY_STORE)) {
            database.createObjectStore(PHOTO_LIBRARY_STORE);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
      });
    }

    async function readStoredPhotoLibrary() {
      try {
        const database = await openPhotoLibraryDb();
        return await new Promise((resolve, reject) => {
          const transaction = database.transaction(PHOTO_LIBRARY_STORE, "readonly");
          const request = transaction.objectStore(PHOTO_LIBRARY_STORE).get(PHOTO_LIBRARY_KEY);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
          transaction.oncomplete = () => database.close();
        });
      } catch (error) {
        return null;
      }
    }

    async function writeStoredPhotoLibrary(library) {
      const database = await openPhotoLibraryDb();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(PHOTO_LIBRARY_STORE, "readwrite");
        transaction.objectStore(PHOTO_LIBRARY_STORE).put(library, PHOTO_LIBRARY_KEY);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    }

    const LETTER_STORAGE_KEY = "noel-letter-v1";
    const GIFT_PAYLOAD_ID_KEY = "noel-gift-payload-id";
    const DEFAULT_LETTER = {
      title: "圣诞快乐",
      greeting: "亲爱的朋友：",
      body:
        "愿这棵慢慢亮起来的圣诞树，把我没能当面说出的祝福，轻轻送到你身边。\n\n谢谢你出现在我平凡的日子里。愿你今晚被灯火温柔照亮，往后的每一天都有人惦念，也有值得期待的小事。雪会落在枝头，停一停，再轻轻离开；愿你心里的暖，留得比冬天更久。\n\n圣诞快乐。无论此刻你在哪里，都希望平安、勇气和爱一直陪着你。",
      signature: "Merry Christmas\n愿你被这世界温柔相待"
    };
    let introUnlocked = new URLSearchParams(location.search).get("skipopen") === "1";
    let giftOpeningActive = !introUnlocked;

    function readGiftPayload() {
      const payload = window.__GIFT_PAYLOAD__;
      return payload && typeof payload === "object" ? payload : null;
    }

    function readStoredLetter() {
      try {
        const saved = JSON.parse(localStorage.getItem(LETTER_STORAGE_KEY) || "null");
        return saved && typeof saved === "object" ? saved : null;
      } catch (error) {
        return null;
      }
    }

    function currentLetterContent() {
      const payload = readGiftPayload();
      const storedId = localStorage.getItem(GIFT_PAYLOAD_ID_KEY);
      if (payload?.letter && storedId !== String(payload.id || "")) {
        return { ...DEFAULT_LETTER, ...payload.letter };
      }
      return { ...DEFAULT_LETTER, ...(readStoredLetter() || payload?.letter || {}) };
    }

    function saveLetterContent(letter) {
      try {
        localStorage.setItem(LETTER_STORAGE_KEY, JSON.stringify(letter));
      } catch (error) {
        // 本地存储不可用时，本次编辑仍然有效。
      }
    }

    function ensureSendableLetter() {
      const stored = readStoredLetter();
      const body = String(stored?.body || "");
      const title = String(stored?.title || "");
      if (
        !stored ||
        body.includes("可以改的测试信") ||
        body.includes("ordinary") ||
        body.includes("愿这一树的星光") ||
        title.includes("给你的圣诞信")
      ) {
        saveLetterContent({ ...DEFAULT_LETTER });
      }
    }

    async function initializePhotoLibrary() {
      const payload = readGiftPayload();
      const storedId = localStorage.getItem(GIFT_PAYLOAD_ID_KEY);
      if (Array.isArray(payload?.photos) && storedId !== String(payload.id || "")) {
        applyPhotoLibrary(payload.photos);
        try {
          await writeStoredPhotoLibrary(payload.photos);
          localStorage.setItem(GIFT_PAYLOAD_ID_KEY, String(payload.id || "shared"));
          if (payload.letter) saveLetterContent({ ...DEFAULT_LETTER, ...payload.letter });
        } catch (error) {
          // 共享礼物在无法写入本地库时，仍使用内嵌内容。
        }
        return;
      }
      const stored = await readStoredPhotoLibrary();
      applyPhotoLibrary(Array.isArray(stored) ? stored : defaultPhotoLibrary());
    }

    function readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error("读取图片失败"));
        reader.readAsDataURL(file);
      });
    }

    function loadDataUrlImage(dataUrl) {
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("图片解码失败"));
        image.src = dataUrl;
      });
    }

    async function prepareManagedPhoto(file) {
      const rawDataUrl = await readFileAsDataUrl(file);
      const image = await loadDataUrlImage(rawDataUrl);
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#050b08";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", 0.88);
    }

    function managerItemImage(item) {
      return item.dataUrl || item.url || "";
    }

    function renderPhotoManager() {
      photoManagerList.replaceChildren();
      photoManagerCount.textContent = `${workingPhotoLibrary.length} 张`;
      if (!workingPhotoLibrary.length) {
        const empty = document.createElement("div");
        empty.className = "photo-manager-empty";
        empty.textContent = "还没有照片，点击下方“添加照片”。";
        photoManagerList.appendChild(empty);
        return;
      }

      workingPhotoLibrary.forEach((item, index) => {
        const row = document.createElement("article");
        row.className = "photo-manager-item";
        const thumb = document.createElement("div");
        thumb.className = "photo-manager-thumb";
        const image = document.createElement("img");
        image.src = managerItemImage(item);
        image.alt = "";
        thumb.appendChild(image);

        const meta = document.createElement("div");
        meta.className = "photo-manager-meta";
        const order = document.createElement("div");
        order.className = "photo-manager-index";
        order.textContent = `PHOTO ${String(index + 1).padStart(2, "0")}`;
        const name = document.createElement("div");
        name.className = "photo-manager-name";
        name.textContent = item.name || `照片 ${index + 1}`;
        const actions = document.createElement("div");
        actions.className = "photo-manager-item-actions";

        const replaceButton = document.createElement("button");
        replaceButton.type = "button";
        replaceButton.className = "manager-small-button";
        replaceButton.textContent = "替换";
        replaceButton.addEventListener("click", () => {
          pendingPhotoReplaceIndex = index;
          photoManagerFile.multiple = false;
          photoManagerFile.value = "";
          photoManagerFile.click();
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "manager-small-button danger";
        deleteButton.textContent = "删除";
        deleteButton.addEventListener("click", async () => {
          workingPhotoLibrary.splice(index, 1);
          renderPhotoManager();
          await persistWorkingPhotos("照片已自动保存，关闭管理页后会重新布置到树上。");
        });

        actions.append(replaceButton, deleteButton);
        meta.append(order, name, actions);
        row.append(thumb, meta);
        photoManagerList.appendChild(row);
      });
    }

    function openPhotoManager() {
      photoManagerLastFocus = document.activeElement;
      workingPhotoLibrary = activePhotoLibrary.map((item) => ({ ...item }));
      pendingPhotoReplaceIndex = null;
      renderPhotoManager();
      photoManagerModal.hidden = false;
      photoManagerClose.focus();
    }

    function closePhotoManager() {
      photoManagerModal.hidden = true;
      pendingPhotoReplaceIndex = null;
      const changed =
        JSON.stringify(workingPhotoLibrary) !== JSON.stringify(activePhotoLibrary);
      if (changed) {
        writeStoredPhotoLibrary(workingPhotoLibrary)
          .then(() => window.location.reload())
          .catch(() => {
            showToast("当前浏览器无法保存照片库，请检查隐私模式设置。", {
              isError: true,
              duration: 4500
            });
          });
      }
      if (photoManagerLastFocus && typeof photoManagerLastFocus.focus === "function") {
        photoManagerLastFocus.focus();
      }
    }

    photoManagerButton.addEventListener("click", openPhotoManager);
    photoManagerClose.addEventListener("click", closePhotoManager);
    photoManagerCancel.addEventListener("click", closePhotoManager);
    photoManagerModal.addEventListener("click", (event) => {
      if (event.target === photoManagerModal) closePhotoManager();
    });
    photoManagerAdd.addEventListener("click", () => {
      pendingPhotoReplaceIndex = null;
      photoManagerFile.multiple = true;
      photoManagerFile.value = "";
      photoManagerFile.click();
    });
    async function persistWorkingPhotos(message) {
      try {
        await writeStoredPhotoLibrary(workingPhotoLibrary);
        activePhotoLibrary = workingPhotoLibrary.map((item) => ({ ...item }));
        if (message) showToast(message);
      } catch (error) {
        showToast("当前浏览器无法保存照片库，请检查隐私模式设置。", {
          isError: true,
          duration: 4500
        });
      }
    }

    photoManagerReset.addEventListener("click", async () => {
      workingPhotoLibrary = defaultPhotoLibrary();
      renderPhotoManager();
      await persistWorkingPhotos("已恢复默认照片，关闭管理页后会重新布置到树上。");
    });
    photoManagerFile.addEventListener("change", async () => {
      const files = Array.from(photoManagerFile.files || []);
      if (!files.length) return;
      photoManagerAdd.disabled = true;
      try {
        if (pendingPhotoReplaceIndex !== null) {
          const dataUrl = await prepareManagedPhoto(files[0]);
          const previous = workingPhotoLibrary[pendingPhotoReplaceIndex];
          workingPhotoLibrary[pendingPhotoReplaceIndex] = {
            id: `custom-${Date.now()}-${pendingPhotoReplaceIndex}`,
            key: `custom-${Date.now()}-${pendingPhotoReplaceIndex}`,
            name: files[0].name || previous?.name || "照片.jpg",
            dataUrl
          };
        } else {
          const available = Math.max(0, MAX_MANAGED_PHOTOS - workingPhotoLibrary.length);
          for (const file of files.slice(0, available)) {
            const dataUrl = await prepareManagedPhoto(file);
            workingPhotoLibrary.push({
              id: `custom-${Date.now()}-${workingPhotoLibrary.length}-${Math.random().toString(36).slice(2, 7)}`,
              key: `custom-${Date.now()}-${workingPhotoLibrary.length}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name || "照片.jpg",
              dataUrl
            });
          }
          if (files.length > available) {
            showToast(`最多保存 ${MAX_MANAGED_PHOTOS} 张照片。`, { duration: 3500 });
          }
        }
        pendingPhotoReplaceIndex = null;
        renderPhotoManager();
        await persistWorkingPhotos("照片已自动保存，关闭管理页后会重新布置到树上。");
      } catch (error) {
        showToast("图片读取失败，请换一张图片重试。", { isError: true, duration: 3500 });
      } finally {
        photoManagerAdd.disabled = false;
        photoManagerFile.value = "";
      }
    });
    photoManagerSave.addEventListener("click", async () => {
      photoManagerSave.disabled = true;
      photoManagerSave.textContent = "保存中…";
      try {
        await writeStoredPhotoLibrary(workingPhotoLibrary);
        window.location.reload();
      } catch (error) {
        photoManagerSave.disabled = false;
        photoManagerSave.textContent = "保存并应用";
        showToast("当前浏览器无法保存照片库，请检查隐私模式设置。", {
          isError: true,
          duration: 4500
        });
      }
    });

    const PHOTO_ADJUSTMENTS_KEY = "noel-photo-adjustments-v1";

    function createDefaultPhotoAdjustment() {
      return { rotation: 0, flipX: 1, flipY: 1 };
    }

    function readPhotoAdjustments() {
      try {
        const saved = JSON.parse(localStorage.getItem(PHOTO_ADJUSTMENTS_KEY) || "{}");
        return saved && typeof saved === "object" ? saved : {};
      } catch (error) {
        // file:// 或隐私模式下 localStorage 可能被禁用，调整仍可在本次预览中使用。
        return {};
      }
    }

    let photoAdjustments = readPhotoAdjustments();

    function savePhotoAdjustments() {
      try {
        localStorage.setItem(PHOTO_ADJUSTMENTS_KEY, JSON.stringify(photoAdjustments));
      } catch (error) {
        // 存储失败不影响照片查看和本次调整。
      }
    }

    function photoAdjustmentKey(index) {
      const file = PHOTO_FILES[index];
      if (!file) return `photo-slot-${index}`;
      return file.key || `${file.baseName}.${normaliseExtension(file.ext)}`;
    }

    function getPhotoAdjustment(index) {
      const key = photoAdjustmentKey(index);
      const saved = photoAdjustments[key];
      return {
        rotation: Number.isFinite(saved?.rotation) ? ((Math.round(saved.rotation / 90) * 90) % 360 + 360) % 360 : 0,
        flipX: saved?.flipX === -1 ? -1 : 1,
        flipY: saved?.flipY === -1 ? -1 : 1
      };
    }

    function setPhotoAdjustment(index, adjustment) {
      const key = photoAdjustmentKey(index);
      photoAdjustments[key] = adjustment;
      savePhotoAdjustments();
    }

    let toastTimer = 0;
    let audioEngine = null;
    let letterLastFocus = null;

    function setLoaderStatus(message) {
      loaderStatusEl.textContent = message;
    }

    function nextFrame() {
      return new Promise((resolve) => requestAnimationFrame(() => resolve()));
    }

    function showGiftOpening() {
      if (!giftOpeningActive) return;
      const overlay = document.getElementById("gift-envelope-overlay");
      if (overlay) overlay.hidden = false;
    }

    function hideLoader(delay = 450) {
      window.setTimeout(() => {
        loaderEl.classList.add("done");
        window.setTimeout(showGiftOpening, 280);
      }, delay);
    }

    function showToast(message, options = {}) {
      const { persistent = false, isError = false, duration = 5200 } = options;
      window.clearTimeout(toastTimer);
      toastEl.textContent = message;
      toastEl.classList.toggle("error", isError);
      toastEl.classList.add("show");
      if (!persistent) {
        toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), duration);
      }
    }

    function letterFields() {
      return {
        title: document.getElementById("letter-title"),
        greeting: document.getElementById("letter-greeting"),
        body: document.getElementById("letter-body-text"),
        signature: document.getElementById("letter-signature")
      };
    }

    function collectLetterContent() {
      const fields = letterFields();
      return {
        title: fields.title?.innerText.trim() || DEFAULT_LETTER.title,
        greeting: fields.greeting?.innerText.trim() || DEFAULT_LETTER.greeting,
        body: fields.body?.innerText.trim() || DEFAULT_LETTER.body,
        signature: fields.signature?.innerText.trim() || DEFAULT_LETTER.signature
      };
    }

    function applyLetterContent(letter) {
      const fields = letterFields();
      if (fields.title) fields.title.textContent = letter.title;
      if (fields.greeting) fields.greeting.textContent = letter.greeting;
      if (fields.body) fields.body.textContent = letter.body;
      if (fields.signature) fields.signature.textContent = letter.signature;
    }

    function unlockIntro() {
      if (introUnlocked) return;
      introUnlocked = true;
      giftOpeningActive = false;
      const envelope = document.getElementById("gift-envelope-overlay");
      if (envelope) envelope.hidden = true;
      const shareButton = document.getElementById("btn-share");
      if (shareButton) shareButton.hidden = false;
    }

    function setLetterEditable(editable) {
      const fields = letterFields();
      for (const field of Object.values(fields)) {
        if (!field) continue;
        field.setAttribute("contenteditable", editable ? "true" : "false");
        field.setAttribute("spellcheck", "false");
      }
      const actions = letterModal.querySelector(".letter-actions");
      if (actions) actions.hidden = !editable;
      const continueButton = document.getElementById("letter-continue");
      if (continueButton) continueButton.hidden = editable;
      letterModal.classList.toggle("letter-readonly", !editable);
      letterModal.classList.toggle("letter-editable", editable);
    }

    function openLetter() {
      letterLastFocus = document.activeElement;
      applyLetterContent(currentLetterContent());
      setLetterEditable(!giftOpeningActive);
      letterModal.hidden = false;
      letterCloseButton.focus();
    }

    function closeLetter() {
      if (letterModal.hidden) return;
      if (!giftOpeningActive) saveLetterContent(collectLetterContent());
      letterModal.hidden = true;
      if (giftOpeningActive) unlockIntro();
      if (letterLastFocus && typeof letterLastFocus.focus === "function") {
        letterLastFocus.focus();
      }
    }

    function injectGiftChrome() {
      document.getElementById("gift-envelope-overlay")?.remove();
      document.getElementById("btn-share")?.remove();
      document.getElementById("gift-chrome-style")?.remove();
      const style = document.createElement("style");
      style.id = "gift-chrome-style";
      style.textContent = `
        #gift-envelope-overlay {
          position: fixed; inset: 0; z-index: 92;
          display: grid; place-items: center;
          background:
            radial-gradient(circle at 50% 38%, rgba(28, 58, 48, 0.42), rgba(4, 9, 14, 0.9) 62%),
            linear-gradient(180deg, rgba(8, 16, 24, 0.2), rgba(4, 8, 12, 0.55));
        }
        #gift-envelope-overlay[hidden] { display: none; }
        .gift-stage { display: grid; justify-items: center; gap: 18px; }
        .gift-kicker {
          margin: 0; color: #f0e2b8; letter-spacing: 0.18em;
          font: 500 13px/1.4 "Songti SC", "Noto Serif SC", serif;
        }
        .gift-envelope {
          width: min(360px, 84vw); height: 232px; position: relative;
          cursor: pointer; transform: rotate(-2.4deg);
          filter: drop-shadow(0 22px 30px rgba(0,0,0,0.48));
          border: 0; padding: 0; background: transparent;
        }
        .gift-envelope-back, .gift-envelope-front, .gift-envelope-flap, .gift-envelope-peek {
          position: absolute; inset: 0; border-radius: 6px;
        }
        .gift-envelope-back {
          background:
            linear-gradient(180deg, rgba(255,255,255,0.18), transparent 28%),
            repeating-linear-gradient(0deg, rgba(90, 62, 28, 0.05) 0 2px, transparent 2px 5px),
            #e7d3ae;
          border: 1px solid rgba(122, 86, 36, 0.35);
        }
        .gift-envelope-peek {
          inset: 18px 22px auto; height: 86px; border-radius: 3px;
          background: #f6edd8; box-shadow: 0 8px 16px rgba(70, 42, 16, 0.12);
          transform: translateY(18px); transition: transform 0.55s ease 0.18s;
        }
        .gift-envelope.open .gift-envelope-peek { transform: translateY(-36px); }
        .gift-envelope-front {
          top: 42%;
          background:
            linear-gradient(180deg, #e2cba6, #d0b48a);
          clip-path: polygon(0 0, 50% 28%, 100% 0, 100% 100%, 0 100%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.28);
          z-index: 2;
        }
        .gift-envelope-flap {
          background:
            linear-gradient(180deg, #f3e4c6, #dcc39a 72%);
          clip-path: polygon(0 0, 100% 0, 50% 62%);
          transform-origin: top center;
          transition: transform 0.7s cubic-bezier(.2,.8,.2,1);
          z-index: 3;
          box-shadow: 0 8px 12px rgba(90, 58, 24, 0.12);
        }
        .gift-envelope.open .gift-envelope-flap { transform: rotateX(168deg); }
        .gift-envelope-seal {
          position: absolute; left: 50%; top: 52%; width: 58px; height: 58px;
          margin: -29px 0 0 -29px; border-radius: 50%; z-index: 4;
          background: radial-gradient(circle at 32% 28%, #e25a4c, #8d1d1d 68%, #5c1212);
          border: 2px solid #e4c56d; color: #f8e7b0;
          display: grid; place-items: center;
          font: 700 22px/1 Cinzel, Georgia, serif;
          box-shadow: 0 6px 10px rgba(70, 16, 12, 0.35);
        }
        .gift-envelope-to {
          position: absolute; left: 28px; bottom: 28px; z-index: 2;
          color: #5a3b1c; font: 600 18px/1 "Songti SC", "Noto Serif SC", serif;
        }
        .gift-envelope-hint {
          margin: 0; color: #f0e2b8;
          font: 500 14px/1.4 "Songti SC", "Noto Serif SC", serif;
        }
        #letter-title, #letter-greeting, #letter-body-text, #letter-signature {
          outline: none;
        }
        #letter-body-text, #letter-signature { white-space: pre-wrap; }
        #letter-body-text { min-height: 7.5em; }
        .letter-readonly #letter-title,
        .letter-readonly #letter-greeting,
        .letter-readonly #letter-body-text,
        .letter-readonly #letter-signature {
          cursor: default;
          caret-color: transparent;
        }
        .letter-actions { display: flex; gap: 10px; margin-top: 18px; }
        .letter-actions[hidden], .letter-continue[hidden] { display: none; }
        .letter-actions button, .letter-continue {
          flex: 1; border: 1px solid rgba(212,175,55,0.45); background: rgba(12, 32, 24, 0.8);
          color: #f3e6bc; padding: 10px 12px; border-radius: 6px; cursor: pointer;
        }
        .letter-actions .primary, .letter-continue {
          background: #8f1d1d; border-color: #d4af37;
        }
        .letter-continue { width: 100%; margin-top: 18px; }
        body.ui-hidden .topbar,
        body.ui-hidden .photo-status,
        body.ui-hidden #gesture-hint,
        body.ui-hidden #hand-state,
        body.ui-hidden #btn-share {
          opacity: 0;
          pointer-events: none;
        }
      `;
      document.head.appendChild(style);

      const overlay = document.createElement("div");
      overlay.id = "gift-envelope-overlay";
      overlay.hidden = true;
      overlay.innerHTML = `
        <div class="gift-stage">
          <p class="gift-kicker">一份给你的圣诞礼物</p>
          <button class="gift-envelope" id="gift-envelope" type="button" aria-label="打开圣诞信封">
            <span class="gift-envelope-back"></span>
            <span class="gift-envelope-peek"></span>
            <span class="gift-envelope-front"></span>
            <span class="gift-envelope-flap"></span>
            <span class="gift-envelope-seal">✦</span>
            <span class="gift-envelope-to">致 你</span>
          </button>
          <p class="gift-envelope-hint">点开信封</p>
        </div>
      `;
      document.body.appendChild(overlay);

      const letterBody = letterModal.querySelector(".letter-body");
      if (letterBody) {
        letterBody.innerHTML = `
          <p id="letter-greeting"></p>
          <p id="letter-body-text"></p>
          <p class="letter-signature" id="letter-signature"></p>
          <div class="letter-actions" hidden>
            <button type="button" id="letter-save">保存信件</button>
            <button type="button" class="primary" id="letter-share">送出这份礼物</button>
          </div>
          <button type="button" class="letter-continue" id="letter-continue">打开这棵树</button>
        `;
      }
      const title = document.getElementById("letter-title");
      if (title) title.setAttribute("contenteditable", "false");
      applyLetterContent(currentLetterContent());
      setLetterEditable(false);

      const persistLetter = () => {
        if (giftOpeningActive) return;
        saveLetterContent(collectLetterContent());
      };
      letterModal.addEventListener("input", persistLetter);
      document.getElementById("letter-save")?.addEventListener("click", () => {
        persistLetter();
        showToast("信件已保存。");
      });
      document.getElementById("letter-share")?.addEventListener("click", () => {
        persistLetter();
        exportGiftPackage();
      });
      document.getElementById("letter-continue")?.addEventListener("click", closeLetter);

      const envelope = document.getElementById("gift-envelope");
      const openEnvelope = () => {
        if (!giftOpeningActive || envelope.classList.contains("open")) return;
        envelope.classList.add("open");
        window.setTimeout(() => {
          overlay.hidden = true;
          openLetter();
        }, 780);
      };
      envelope.addEventListener("click", openEnvelope);

      const tools = document.querySelector(".tools");
      if (tools) {
        const shareButton = document.createElement("button");
        shareButton.id = "btn-share";
        shareButton.className = "glass-button";
        shareButton.type = "button";
        shareButton.title = "送出这份礼物";
        shareButton.setAttribute("aria-label", "送出这份礼物");
        shareButton.innerHTML = `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 8.5 12 4l8 4.5v9L12 22 4 17.5v-9Z"></path>
            <path d="M12 12v10"></path>
            <path d="m4 8.5 8 3.5 8-3.5"></path>
          </svg>
        `;
        shareButton.hidden = giftOpeningActive;
        shareButton.addEventListener("click", () => {
          saveLetterContent(collectLetterContent());
          exportGiftPackage();
        });
        tools.appendChild(shareButton);
      }
    }

    async function exportGiftPackage() {
      const payload = {
        id: `gift-${Date.now()}`,
        letter: collectLetterContent(),
        photos: activePhotoLibrary
      };
      saveLetterContent(payload.letter);
      try {
        await writeStoredPhotoLibrary(activePhotoLibrary);
      } catch (error) {
        // 导出文件本身会带走照片，本地写入失败也不阻断分享。
      }
      let html = "";
      try {
        const pageUrl = new URL(location.href);
        pageUrl.search = "";
        pageUrl.hash = "";
        html = await (await fetch(pageUrl.href, { cache: "no-store" })).text();
      } catch (error) {
        html = `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;
      }
      const payloadScript = `<script id="gift-payload">window.__GIFT_PAYLOAD__ = ${JSON.stringify(payload).replace(/</g, "\\u003c")};</script>`;
      const payloadMarker = /<script id="gift-payload">[\s\S]*?<\/script>/;
      if (payloadMarker.test(html)) {
        html = html.replace(payloadMarker, payloadScript);
      } else if (html.includes("</head>")) {
        html = html.replace("</head>", `${payloadScript}\n</head>`);
      } else {
        html = payloadScript + html;
      }
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "圣诞礼物.html";
      link.click();
      URL.revokeObjectURL(url);
      showToast("礼物文件已准备好，发给对方后会看到你的照片和信件。", { duration: 5200 });
    }

    letterButton.addEventListener("click", openLetter);
    letterCloseButton.addEventListener("click", closeLetter);
    letterModal.addEventListener("click", (event) => {
      if (event.target === letterModal) closeLetter();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeLetter();
        if (!photoManagerModal.hidden) closePhotoManager();
      }
    });

    function setHandStatus(label, manual = false) {
      handStateEl.querySelector("span").textContent = label;
      handStateEl.classList.toggle("manual", manual);
      handStateEl.classList.toggle("live", !manual);
    }

    function setPhotoCount(count) {
      photoCountEl.textContent = `${count} / ${PHOTO_FILES.length}`;
    }

    function enterManualMode(message) {
      gestureHintEl.classList.add("manual");
      setHandStatus("触摸模式", true);
      showToast(message || "摄像头未开启，可使用触摸或鼠标拖拽旋转。", { duration: 6000 });
    }

    function normaliseExtension(ext) {
      return String(ext || "jpg").replace(/^\./, "").toLowerCase();
    }

    function photoFileUrl(fileConfig) {
      if (fileConfig.dataUrl) return fileConfig.dataUrl;
      const fileName = `${fileConfig.baseName}.${normaliseExtension(fileConfig.ext)}`;
      return window.__EMBEDDED_PHOTOS__?.[fileName] || fileName;
    }

    /**
     * 音乐按钮完全使用 Web Audio 振荡器合成铃声，不请求外部音频文件，
     * 因此 file:// 打开时也不会遇到媒体跨域或 404 问题。
     */
    function createAudioEngine() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("Web Audio 不可用");
      }

      const context = new AudioContextClass();
      const master = context.createGain();
      master.gain.value = 0.72;
      master.connect(context.destination);

      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46, 880, 698.46];
      let noteIndex = 0;
      let timer = 0;
      let running = false;

      function bell(frequency, when) {
        const fundamental = context.createOscillator();
        const overtone = context.createOscillator();
        const gain = context.createGain();
        const overtoneGain = context.createGain();

        fundamental.type = "sine";
        fundamental.frequency.setValueAtTime(frequency, when);
        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(frequency * 2.01, when);
        overtoneGain.gain.value = 0.075;

        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(0.085, when + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.18);

        fundamental.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(master);

        fundamental.start(when);
        overtone.start(when);
        fundamental.stop(when + 1.25);
        overtone.stop(when + 1.25);
      }

      function tick() {
        if (!running) return;
        const now = context.currentTime + 0.02;
        bell(notes[noteIndex % notes.length], now);
        noteIndex += 1;
        timer = window.setTimeout(tick, 565);
      }

      return {
        async start() {
          if (context.state === "suspended") await context.resume();
          if (running) return;
          running = true;
          tick();
        },
        stop() {
          running = false;
          window.clearTimeout(timer);
        }
      };
    }

    musicButton.addEventListener("click", async () => {
      const shouldPlay = musicButton.getAttribute("aria-pressed") !== "true";
      musicButton.setAttribute("aria-pressed", String(shouldPlay));

      if (shouldPlay) {
        try {
          if (!audioEngine) audioEngine = createAudioEngine();
          await audioEngine.start();
        } catch (error) {
          musicButton.setAttribute("aria-pressed", "false");
          showToast("当前浏览器无法启动铃声。", { duration: 3600 });
        }
      } else if (audioEngine) {
        audioEngine.stop();
      }
    });

    /**
     * 动态导入而非静态 import：这样 CDN 抛错时可以被捕获，
     * 页面会切换到无 WebGL 依赖的 Canvas 2D 粒子树，并保留拖拽旋转。
     */
    async function importThreeModulesFromImportMap() {
      const THREE = await import("three");
      const [
        { EffectComposer },
        { RenderPass },
        { UnrealBloomPass },
        { OrbitControls },
        { CSS2DRenderer, CSS2DObject },
        { RoundedBoxGeometry },
        { RoomEnvironment },
        { GLTFLoader }
      ] = await Promise.all([
        import("three/addons/postprocessing/EffectComposer.js"),
        import("three/addons/postprocessing/RenderPass.js"),
        import("three/addons/postprocessing/UnrealBloomPass.js"),
        import("three/addons/controls/OrbitControls.js"),
        import("three/addons/renderers/CSS2DRenderer.js"),
        import("three/addons/geometries/RoundedBoxGeometry.js"),
        import("three/addons/environments/RoomEnvironment.js"),
        import("three/addons/loaders/GLTFLoader.js")
      ]);
      return {
        THREE,
        EffectComposer,
        RenderPass,
        UnrealBloomPass,
        OrbitControls,
        CSS2DRenderer,
        CSS2DObject,
        RoundedBoxGeometry,
        RoomEnvironment,
        GLTFLoader
      };
    }

    async function importThreeModulesFromCdn(baseUrl) {
      const [
        THREE,
        { EffectComposer },
        { RenderPass },
        { UnrealBloomPass },
        { OrbitControls },
        { CSS2DRenderer, CSS2DObject },
        { RoundedBoxGeometry },
        { RoomEnvironment },
        { GLTFLoader }
      ] = await Promise.all([
        import(baseUrl),
        import(`${baseUrl}/examples/jsm/postprocessing/EffectComposer.js`),
        import(`${baseUrl}/examples/jsm/postprocessing/RenderPass.js`),
        import(`${baseUrl}/examples/jsm/postprocessing/UnrealBloomPass.js`),
        import(`${baseUrl}/examples/jsm/controls/OrbitControls.js`),
        import(`${baseUrl}/examples/jsm/renderers/CSS2DRenderer.js`),
        import(`${baseUrl}/examples/jsm/geometries/RoundedBoxGeometry.js`),
        import(`${baseUrl}/examples/jsm/environments/RoomEnvironment.js`),
        import(`${baseUrl}/examples/jsm/loaders/GLTFLoader.js`)
      ]);
      return {
        THREE,
        EffectComposer,
        RenderPass,
        UnrealBloomPass,
        OrbitControls,
        CSS2DRenderer,
        CSS2DObject,
        RoundedBoxGeometry,
        RoomEnvironment,
        GLTFLoader
      };
    }

    function importWithTimeout(loader, timeoutMs, label) {
      return Promise.race([
        loader(),
        new Promise((_, reject) => {
          window.setTimeout(
            () => reject(new Error(`${label} 加载超时`)),
            timeoutMs
          );
        })
      ]);
    }

    async function importThreeModules() {
      const loaders = [
        {
          label: "jsDelivr import map",
          run: () => importThreeModulesFromImportMap(),
          timeout: 9000
        },
        {
          label: "esm.sh",
          run: () => importThreeModulesFromCdn("https://esm.sh/three@0.160.0"),
          timeout: 12000
        },
        {
          label: "Skypack",
          run: () => importThreeModulesFromCdn("https://cdn.skypack.dev/three@0.160.0"),
          timeout: 12000
        }
      ];
      const failures = [];
      for (const loader of loaders) {
        try {
          const modules = await importWithTimeout(loader.run, loader.timeout, loader.label);
          window.__CHRISTMAS_ACTIVE_IMPORT_SOURCE__ = loader.label;
          return modules;
        } catch (error) {
          failures.push({
            source: loader.label,
            message: String(error?.message || error)
          });
        }
      }
      window.__CHRISTMAS_IMPORT_ERRORS__ = failures;
      throw new Error(failures.map((failure) => `${failure.source}: ${failure.message}`).join("; "));
    }

    function makePlaceholderTexture(THREE, index) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 640;
      const context = canvas.getContext("2d");

      const background = context.createLinearGradient(0, 0, 512, 640);
      background.addColorStop(0, "#10291f");
      background.addColorStop(0.52, "#06110d");
      background.addColorStop(1, "#190b0b");
      context.fillStyle = background;
      context.fillRect(0, 0, 512, 640);

      context.strokeStyle = "rgba(212, 175, 55, 0.42)";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(256, 170);
      context.lineTo(338, 286);
      context.lineTo(256, 402);
      context.lineTo(174, 286);
      context.closePath();
      context.stroke();

      context.strokeStyle = "rgba(212, 175, 55, 0.18)";
      context.strokeRect(28, 28, 456, 584);
      context.fillStyle = "rgba(239, 223, 170, 0.7)";
      context.font = "500 24px Cinzel, Times New Roman, serif";
      context.textAlign = "center";
      context.fillText("PHOTO", 256, 302);
      context.fillStyle = "rgba(212, 175, 55, 0.72)";
      context.font = "400 17px Cinzel, Times New Roman, serif";
      context.fillText(String(index + 1).padStart(2, "0"), 256, 336);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      return texture;
    }

    function makeCaptionTexture(THREE, index) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 96;
      const context = canvas.getContext("2d");
      context.clearRect(0, 0, 512, 96);
      context.fillStyle = "rgba(239, 223, 170, 0.84)";
      context.font = "500 22px Cinzel, Times New Roman, serif";
      context.textAlign = "center";
      context.fillText(`NO. ${String(index + 1).padStart(2, "0")}`, 256, 44);
      context.fillStyle = "rgba(212, 175, 55, 0.7)";
      context.fillRect(218, 64, 76, 1);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      return texture;
    }

    function coverTexture(texture, planeWidth, planeHeight) {
      const image = texture.image;
      const imageWidth = image?.naturalWidth || image?.width || 1;
      const imageHeight = image?.naturalHeight || image?.height || 1;
      const imageAspect = imageWidth / imageHeight;
      const planeAspect = planeWidth / planeHeight;

      texture.wrapS = 1001; // THREE.ClampToEdgeWrapping
      texture.wrapT = 1001;
      texture.repeat.set(1, 1);
      texture.offset.set(0, 0);

      if (imageAspect > planeAspect) {
        const repeatX = planeAspect / imageAspect;
        texture.repeat.x = repeatX;
        texture.offset.x = (1 - repeatX) / 2;
      } else {
        const repeatY = imageAspect / planeAspect;
        texture.repeat.y = repeatY;
        texture.offset.y = (1 - repeatY) / 2;
      }
      texture.needsUpdate = true;
    }

    async function startThreeExperience(modules) {
      const {
        THREE,
        EffectComposer,
        RenderPass,
        UnrealBloomPass,
        OrbitControls,
        CSS2DRenderer,
        CSS2DObject,
        RoundedBoxGeometry,
        RoomEnvironment,
        GLTFLoader
      } = modules;
      let blenderTree = null;
      let treeFragments = null;
      let treeSurfaceSamples = null;
      let renderer = null;
      let animationFrame = 0;
      let camera = null;
      let controls = null;
      let composer = null;
      let bloomPass = null;
      let cssRenderer = null;
      let star = null;
      let starLight = null;
      let auroraSystem = null;
      let particleMaterial = null;
      let ornamentSystem = null;
      let photoGroup = null;
      let treeScene = null;
      let treeRotator = null;
      let worldPanGroup = null;
      let snowPoints = null;
      let snowPositions = null;
      let snowSpeeds = null;
      let snowMaterial = null;
      let snowSystem = null;
      let treeSnowSystem = null;
      let weatherUniforms = null;
      let snowGroundUniforms = null;
      let giftGroup = null;
      let villageScene = null;
      let growthSpiral = null;
      let treeClippingOn = false;
      const treeGrowClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
      const reflectionGrowClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      let groundSparkles = null;
      let groundSparkleMaterial = null;
      let treeReflection = null;
      let treeReflectionGround = null;
      let treeLightRayGroup = null;
      const treeLightRayMaterials = [];
      const auroraLights = [];
      let photoSlotsBuilt = [];
      let currentForm = 1;
      let targetForm = 1;
      let focusTarget = null;
      let pinchActive = false;
      let photoViewPinned = false;
      let activePhotoAdjustmentIndex = null;
      let photoPreviewFitFrame = 0;
      let focusBlend = 0;
      let loadedPhotos = 0;
      let settledPhotos = 0;
      let cameraStream = null;
      let handLandmarker = null;
      let cameraReady = false;
      let lastHandTime = 0;
      let lastVideoTime = -1;
      let gestureCandidate = null;
      let gestureStreak = 0;
      let pinchStreak = 0;
      let pinchReleaseStreak = 0;
      let missingHandFrames = 0;
      let handStarting = false;
      let handDelegate = "GPU";
      let debugHandsPaused = false;
      let growthProgress = 0;
      let assemblyProgress = 0;
      const forceComplete = new URLSearchParams(location.search).get("complete") === "1";
      let sceneStartedAt = 0;
      let growthStartedAt = 0;
      let assemblyStartedAt = 0;
      let growthElapsed = 0;
      let assemblyElapsed = 0;
      let treeStarMeshes = [];
      let treeMaterialEntries = [];
      let starBurst = null;
      let treeTopper = null;
      let lastFormedOpacity = 1;
      const isMobileScene = IS_MOBILE_SCENE;
      let lowPowerScene =
        isMobileScene ||
        (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
        (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
      let growthBudgetActive = true;
      let scenePaused = false;
      const targetPixelRatio = () => {
        const cap = lowPowerScene ? 1.15 : 1.35;
        return Math.min(window.devicePixelRatio || 1, cap);
      };
      let debugGrowthOverride = forceComplete ? 1 : null;
      let fireworksArmed = false;
      const handsDisabled = new URLSearchParams(location.search).get("nohands") === "1";
      let orbitInteracting = false;
      let autoRotateResumeAt = 0;
      let pointGestureActive = false;
      let pointLastX = null;
      let palmGestureActive = false;
      let palmLastX = null;
      let lastPinchPhotoIndex = null;
      let meteorSystem = null;
      let nightSkySystem = null;
      let starlightPoints = null;
      let starlightMaterial = null;
      let photoTapStart = null;

      setLoaderStatus("正在准备…");
      await nextFrame();

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07101c);
      scene.fog = new THREE.FogExp2(0x16324c, 0.012);
      const moonDirection = new THREE.Vector3(
        MOON_POSITION.x,
        MOON_POSITION.y,
        MOON_POSITION.z
      ).normalize();
      weatherUniforms = {
        uTime: { value: 0 },
        uWind: { value: new THREE.Vector3(0.42, 0, 0.16) }
      };
      const useDomPhotoCards =
        window.location.protocol === "file:" ||
        new URLSearchParams(location.search).get("domphotos") === "1";
      worldPanGroup = new THREE.Group();
      worldPanGroup.name = "scenePanRoot";
      scene.add(worldPanGroup);
      treeScene = new THREE.Group();
      treeScene.position.y = TREE_WORLD_OFFSET_Y;
      worldPanGroup.add(treeScene);
      treeRotator = new THREE.Group();
      treeRotator.rotation.y = -0.24;
      treeScene.add(treeRotator);

      const isPortrait = () => window.innerHeight > window.innerWidth * 1.08;
      camera = new THREE.PerspectiveCamera(
        isPortrait() ? 50 : 42,
        window.innerWidth / window.innerHeight,
        0.1,
        120
      );
      camera.position.set(0, TREE_WORLD_OFFSET_Y + 0.55, isPortrait() ? 18.6 : 14.8);

      renderer = new THREE.WebGLRenderer({
        antialias: !isMobileScene && !lowPowerScene,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false
      });
      try {
        const gl = renderer.getContext();
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const gpuName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "") : "";
        const discreteGpu = /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc\s*a\d/i.test(gpuName);
        const integratedGpu = /intel|uhd graphics|iris|hd graphics|radeon graphics|mali|adreno/i.test(gpuName);
        if (integratedGpu && !discreteGpu) lowPowerScene = true;
      } catch (error) {
        // Keep the memory and core based fallback when the GPU name is hidden.
      }
      renderer.setPixelRatio(targetPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.94;
      renderer.setClearColor(0x030b18, 1);
      renderer.shadowMap.enabled = !isMobileScene && !lowPowerScene;
      renderer.shadowMap.type = lowPowerScene ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.localClippingEnabled = true;
      renderer.domElement.setAttribute("aria-label", "可拖拽旋转的 3D 粒子圣诞树");
      canvasWrap.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const nightEnvScene = new THREE.Scene();
      nightEnvScene.add(new THREE.HemisphereLight(0x8eafd0, 0x1a1612, 0.55));
      const nightEnvMoon = new THREE.DirectionalLight(0xc5d8f0, 0.28);
      nightEnvMoon.position.copy(moonDirection);
      nightEnvScene.add(nightEnvMoon);
      const environmentTexture = pmrem.fromScene(nightEnvScene, 0.06).texture;
      scene.environment = environmentTexture;
      pmrem.dispose();

      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.3,
        0.26,
        0.96
      );
      composer.addPass(bloomPass);

      function createAuroraCurtains() {
        const uniforms = {
          iResolution: { value: new THREE.Vector2(2, 2) },
          iTime: { value: 0 },
          uSpeed: { value: 0.55 },
          uSeed: { value: 19.6 },
          uAuroraGain: { value: 90 },
          uColorBase: { value: new THREE.Color(0x2fbc8a) },
          uColorHigh: { value: new THREE.Color(0xf1cf7a) },
          uColorAccent: { value: new THREE.Color(0x7b1e1e) },
          uCamBasis: { value: new THREE.Matrix3() },
          uCameraPosition: { value: new THREE.Vector3() },
          uFov: { value: camera.fov },
          uDebugMode: { value: 0 }
        };
        const material = new THREE.ShaderMaterial({
          uniforms,
          defines: { AURORA_STEPS: 36 },
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          vertexShader: `
            void main() {
              gl_Position = vec4(position.xy, 0.0, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec2 iResolution;
            uniform float iTime;
            uniform float uSpeed;
            uniform float uSeed;
            uniform float uAuroraGain;
            uniform vec3 uColorBase;
            uniform vec3 uColorHigh;
            uniform vec3 uColorAccent;
            uniform mat3 uCamBasis;
            uniform vec3 uCameraPosition;
            uniform float uFov;
            uniform int uDebugMode;

            const float RAY_ITERATIONS = float(AURORA_STEPS);
            const float LUMINANCE_FACTOR = 0.038;
            const vec3 BOUND_LOW = vec3(-34.0, 4.8, -34.0);
            const vec3 BOUND_HIGH = vec3(34.0, 14.2, 44.0);
            const float VOLUME_DEPTH = 9.4;

            float hash3(vec3 p) {
              p = fract(p * vec3(0.1031, 0.1030, 0.0973));
              p += dot(p, p.yxz + 33.33);
              return fract((p.xxy + p.yxx) * p.zyx).x;
            }

            float hash1(float value) {
              vec3 p = fract(vec3(value) * 0.1031);
              p += dot(p, p.yzx + 19.19);
              return fract((p.x + p.y) * p.z);
            }

            float noise3(vec3 coord) {
              vec3 cell = floor(coord);
              vec3 f = fract(coord);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(
                  mix(hash3(cell), hash3(cell + vec3(1.0, 0.0, 0.0)), f.x),
                  mix(hash3(cell + vec3(0.0, 1.0, 0.0)), hash3(cell + vec3(1.0, 1.0, 0.0)), f.x),
                  f.y
                ),
                mix(
                  mix(hash3(cell + vec3(0.0, 0.0, 1.0)), hash3(cell + vec3(1.0, 0.0, 1.0)), f.x),
                  mix(hash3(cell + vec3(0.0, 1.0, 1.0)), hash3(cell + vec3(1.0, 1.0, 1.0)), f.x),
                  f.y
                ),
                f.z
              );
            }

            float lineNoise(float x) {
              float i = floor(x);
              float f = fract(x);
              float u = f * f * (3.0 - 2.0 * f);
              return mix(hash1(i) * 2.0 - 1.0, hash1(i + 1.0) * 2.0 - 1.0, u);
            }

            float fbmCurtain(vec3 p) {
              float value = 0.0;
              float weight = 1.0;
              float sum = 0.0;
              float frequency = 1.0;
              for (int i = 0; i < 3; i++) {
                value += (1.0 - noise3(p * frequency)) * weight;
                sum += weight;
                weight *= 0.5;
                frequency *= 2.0;
              }
              return clamp(value / sum, 0.0, 1.0);
            }

            vec2 boxHit(vec3 origin, vec3 direction) {
              vec3 lower = (BOUND_LOW - origin) / direction;
              vec3 upper = (BOUND_HIGH - origin) / direction;
              vec3 minimum = min(lower, upper);
              vec3 maximum = max(lower, upper);
              return vec2(
                max(max(minimum.x, minimum.y), minimum.z),
                min(min(maximum.x, maximum.y), maximum.z)
              );
            }

            float curtainDensity(vec3 point, float timeFlow) {
              float height01 = clamp((point.y - BOUND_LOW.y) / VOLUME_DEPTH, 0.0, 1.0);
              vec3 warped = vec3(
                point.x * 0.14,
                timeFlow * 1.2,
                point.z * 0.12 + timeFlow * 0.5
              );
              warped.xz += vec2(uSeed * 1.7, uSeed * 2.9);
              warped.x += height01 * 0.85 + cos(point.z * 0.12) * 3.1;
              warped.x += lineNoise(point.z * 0.15 + timeFlow * 2.0) * 0.08;

              float base = fbmCurtain(warped);
              vec3 shape = vec3(
                base,
                (point.y - BOUND_LOW.y) * 0.05 + 0.48,
                base
              );
              shape.y += lineNoise(timeFlow + warped.z) * 0.03;
              shape.y += lineNoise(-timeFlow * 2.0 + warped.z) * 0.03;
              float density = pow(0.55 / max(length(shape), 0.000001), 12.0);
              density *= cos(warped.x * 0.13);
              return max(density, 0.0);
            }

            vec3 tint(float height01) {
              vec3 color = mix(uColorBase, uColorHigh, height01);
              return mix(color, uColorAccent, smoothstep(0.58, 1.0, height01) * 0.12);
            }

            float pixelJitter(vec2 pixel) {
              vec3 p = fract(vec3(pixel.xyx + vec2(iTime * 13.0, iTime * 27.0).xyy) * 0.1031);
              p += dot(p, p.yzx + 33.33);
              return fract((p.x + p.y) * p.z);
            }

            void main() {
              vec2 screen = gl_FragCoord.xy - iResolution.xy * 0.5;
              float focal = (0.5 * iResolution.y) / tan(radians(uFov) * 0.5);
              vec3 direction = normalize(uCamBasis * vec3(screen, -focal));
              vec2 hit = boxHit(uCameraPosition, direction);
              if (hit.x <= 0.0 || hit.x >= hit.y) {
                if (uDebugMode == 2) gl_FragColor = vec4(1.0, 0.0, 0.0, 0.15);
                else discard;
                return;
              }
              if (uDebugMode == 2) {
                gl_FragColor = vec4(0.05, 0.35, 1.0, 0.22);
                return;
              }

              float lengthInVolume = hit.y - hit.x;
              float stepLength = lengthInVolume / RAY_ITERATIONS;
              float traceDistance = hit.x + stepLength * pixelJitter(gl_FragCoord.xy) * 0.25;
              float timeFlow = iTime * uSpeed;
              vec3 radiance = vec3(0.0);
              float densityAccum = 0.0;
              for (int i = 0; i < AURORA_STEPS; i++) {
                vec3 point = uCameraPosition + direction * traceDistance;
                float density = curtainDensity(point, timeFlow);
                float height01 = clamp((point.y - BOUND_LOW.y) / VOLUME_DEPTH, 0.0, 1.0);
                densityAccum += density;
                radiance += density * tint(height01) * stepLength;
                traceDistance += stepLength;
              }
              if (uDebugMode == 1) {
                gl_FragColor = vec4(vec3(clamp(densityAccum, 0.0, 1.0)), densityAccum > 0.001 ? 1.0 : 0.0);
                return;
              }
              vec3 emission = radiance * LUMINANCE_FACTOR * uAuroraGain;
              gl_FragColor = vec4(emission, 1.0);
            }
          `
        });

        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
        mesh.name = "auroraCurtains";
        mesh.frustumCulled = false;
        mesh.renderOrder = -1000;
        scene.add(mesh);

        return {
          mesh,
          material,
          uniforms,
          update(elapsed, activeCamera) {
            uniforms.iTime.value = elapsed;
            activeCamera.updateMatrixWorld(true);
            uniforms.uCamBasis.value.setFromMatrix4(activeCamera.matrixWorld);
            uniforms.uCameraPosition.value.copy(activeCamera.position);
            uniforms.uFov.value = activeCamera.fov;
          },
          setResolution(activeRenderer) {
            const size = activeRenderer.getDrawingBufferSize(new THREE.Vector2());
            uniforms.iResolution.value.copy(size);
          },
          setEnabled(enabled) {
            mesh.visible = Boolean(enabled);
          },
          setIntensity(value) {
            uniforms.uAuroraGain.value = Math.max(0, Number(value) || 0);
          },
          setDebugMode(mode) {
            uniforms.uDebugMode.value = Number(mode) || 0;
          },
          dispose() {
            mesh.geometry.dispose();
            material.dispose();
          }
        };
      }

      function createAuroraWaves() {
        const group = new THREE.Group();
        group.name = "auroraWaves";
        const geometry = new THREE.PlaneGeometry(24, 3.2, 96, 10);
        const configs = [
          { color: 0x32d39d, opacity: 0.21, offsetY: -2.45, phase: 0.15, speed: 0.64, tilt: -0.035 },
          { color: 0x73e3ca, opacity: 0.18, offsetY: -1.2, phase: 1.45, speed: 0.54, tilt: 0.028 },
          { color: 0xf1cf7a, opacity: 0.2, offsetY: 0.0, phase: 2.8, speed: 0.6, tilt: -0.018 },
          { color: 0xe79a85, opacity: 0.15, offsetY: 1.2, phase: 4.1, speed: 0.48, tilt: 0.04 },
          { color: 0xb64c57, opacity: 0.12, offsetY: 2.4, phase: 5.35, speed: 0.46, tilt: -0.03 }
        ];
        const materials = [];
        const meshes = [];

        for (let index = 0; index < configs.length; index += 1) {
          const config = configs[index];
          const material = new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uPhase: { value: config.phase },
              uSpeed: { value: config.speed },
              uColor: { value: new THREE.Color(config.color) },
              uOpacity: { value: config.opacity },
              uDebugMode: { value: 0 }
            },
            vertexShader: `
              uniform float uTime;
              uniform float uPhase;
              uniform float uSpeed;
              varying vec2 vUv;

              void main() {
                vUv = uv;
                vec3 transformed = position;
                transformed.z +=
                  sin(uv.x * 9.0 + uTime * uSpeed + uPhase) * 0.09 +
                  sin(uv.x * 21.0 - uTime * uSpeed * 0.7 + uPhase * 1.7) * 0.035;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform float uPhase;
              uniform vec3 uColor;
              uniform float uOpacity;
              uniform int uDebugMode;
              varying vec2 vUv;

              void main() {
                float center =
                  0.5 +
                  sin(vUv.x * 6.2 + uTime * 0.48 + uPhase) * 0.13 +
                  sin(vUv.x * 15.0 - uTime * 0.36 + uPhase * 1.6) * 0.038;
                float distanceToBand = abs(vUv.y - center);
                float halfWidth = 0.076 + sin(vUv.x * 8.0 + uPhase) * 0.012;
                float body = 1.0 - smoothstep(halfWidth * 0.28, halfWidth, distanceToBand);
                float inner = pow(max(0.0, 1.0 - distanceToBand / halfWidth), 2.6);
                float edgeFade = smoothstep(0.0, 0.11, vUv.x) * smoothstep(0.0, 0.11, 1.0 - vUv.x);
                float flowingBand = 0.68 + 0.32 * sin(vUv.x * 27.0 - uTime * 1.05 + uPhase * 2.2);
                float alpha = (body * 0.58 + inner * 0.42) * edgeFade * flowingBand * uOpacity;
                if (uDebugMode == 1) {
                  gl_FragColor = vec4(1.0, 0.65, 0.15, 0.65);
                  return;
                }
                if (alpha < 0.004) discard;
                gl_FragColor = vec4(uColor * (1.18 + inner * 0.82), alpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            depthTest: true,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.y = config.offsetY;
          mesh.rotation.z = config.tilt;
          mesh.renderOrder = -500 - index;
          mesh.frustumCulled = false;
          group.add(mesh);
          materials.push(material);
          meshes.push({ mesh, config });
        }
        scene.add(group);

        const direction = new THREE.Vector3();
        return {
          mesh: group,
          uniforms: {
            uAuroraGain: { value: 1 },
            uDebugMode: { value: 0 }
          },
          update(elapsed, activeCamera) {
            activeCamera.getWorldDirection(direction);
            group.position.copy(controls.target).addScaledVector(direction, 19);
            group.position.y += 5.0;
            group.quaternion.copy(activeCamera.quaternion);
            for (let index = 0; index < meshes.length; index += 1) {
              const { mesh, config } = meshes[index];
              const material = mesh.material;
              material.uniforms.uTime.value = elapsed;
              mesh.position.y =
                config.offsetY +
                Math.sin(elapsed * 0.22 + config.phase) * 0.24;
              mesh.rotation.z =
                config.tilt + Math.sin(elapsed * 0.17 + config.phase * 0.7) * 0.025;
            }
          },
          setResolution() {},
          setEnabled(enabled) {
            group.visible = Boolean(enabled);
          },
          setIntensity(value) {
            const normalized = Math.max(0, Number(value) || 0);
            const gain = normalized > 5 ? normalized / 90 : normalized;
            this.uniforms.uAuroraGain.value = gain;
            for (let index = 0; index < materials.length; index += 1) {
              materials[index].uniforms.uOpacity.value = configs[index].opacity * gain;
            }
          },
          setDebugMode(mode) {
            const numeric = Number(mode) || 0;
            this.uniforms.uDebugMode.value = numeric;
            for (const material of materials) material.uniforms.uDebugMode.value = numeric;
          },
          dispose() {
            geometry.dispose();
            for (const material of materials) material.dispose();
          }
        };
      }

      function createAuroraWraps() {
        const group = new THREE.Group();
        group.name = "auroraWraps";
        const configs = [
          { color: 0x32d39d, opacity: 0.34, baseAngle: 0.1, turns: 0.72, phase: 0.2, width: 0.16 },
          { color: 0x73e3ca, opacity: 0.29, baseAngle: 1.36, turns: 0.58, phase: 1.45, width: 0.14 },
          { color: 0xf1cf7a, opacity: 0.33, baseAngle: 2.62, turns: 0.68, phase: 2.7, width: 0.17 },
          { color: 0xe79a85, opacity: 0.25, baseAngle: 3.94, turns: 0.54, phase: 3.9, width: 0.13 },
          { color: 0xb64c57, opacity: 0.22, baseAngle: 5.18, turns: 0.64, phase: 5.1, width: 0.15 }
        ];
        const materials = [];
        const meshes = [];
        const segmentCount = 128;
        const bottomY = TREE_BOTTOM_LOCAL + 1.62;
        const topY = TREE_BOTTOM_LOCAL + TREE_HEIGHT - 0.28;

        for (let ribbonIndex = 0; ribbonIndex < configs.length; ribbonIndex += 1) {
          const config = configs[ribbonIndex];
          const positions = [];
          const uvs = [];
          const indices = [];
          for (let index = 0; index <= segmentCount; index += 1) {
            const t = index / segmentCount;
            const y = THREE.MathUtils.lerp(bottomY, topY, t);
            const radius =
              Math.pow(1 - t, 0.92) * TREE_RADIUS * 1.06 +
              Math.sin(t * Math.PI * 4 + config.phase) * 0.025;
            const angle =
              config.baseAngle +
              t * config.turns * Math.PI * 2 +
              Math.sin(t * Math.PI * 3 + config.phase) * 0.08;
            const halfWidth =
              config.width * (0.84 + Math.sin(t * Math.PI * 5 + config.phase) * 0.12);
            const x = Math.cos(angle) * Math.max(0.06, radius);
            const z = Math.sin(angle) * Math.max(0.06, radius);
            positions.push(x, y - halfWidth, z, x, y + halfWidth, z);
            uvs.push(t, 0, t, 1);
            if (index < segmentCount) {
              const base = index * 2;
              indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
            }
          }

          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
          geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
          geometry.setIndex(indices);
          const material = new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uGrowth: { value: 0 },
              uPhase: { value: config.phase },
              uColor: { value: new THREE.Color(config.color) },
              uOpacity: { value: config.opacity },
              uDebugMode: { value: 0 }
            },
            vertexShader: `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform float uGrowth;
              uniform float uPhase;
              uniform vec3 uColor;
              uniform float uOpacity;
              uniform int uDebugMode;
              varying vec2 vUv;

              void main() {
                float crossFade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
                float centerLine = exp(-pow((vUv.y - 0.5) * 7.0, 2.0));
                float flow = 0.62 + 0.38 * sin(vUv.x * 42.0 - uTime * 1.15 + uPhase * 2.0);
                float shimmer = 0.82 + 0.18 * sin(uTime * 0.75 + uPhase);
                float reveal = smoothstep(vUv.x - 0.1, vUv.x + 0.05, uGrowth);
                float alpha = uOpacity * (0.42 + centerLine * 0.58) * crossFade * flow * shimmer * reveal;
                if (uDebugMode == 1) {
                  gl_FragColor = vec4(1.0, 0.65, 0.15, 0.48);
                  return;
                }
                if (alpha < 0.004) discard;
                vec3 color = uColor * (1.08 + centerLine * 0.55 + flow * 0.22);
                gl_FragColor = vec4(color, alpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            depthTest: true,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.renderOrder = 6 + ribbonIndex;
          mesh.frustumCulled = false;
          group.add(mesh);
          materials.push(material);
          meshes.push({ mesh, config });
        }

        treeRotator.add(group);
        return {
          mesh: group,
          uniforms: {
            uAuroraGain: { value: 1 },
            uDebugMode: { value: 0 }
          },
          update(elapsed) {
            for (const material of materials) {
              material.uniforms.uTime.value = elapsed;
              material.uniforms.uGrowth.value = growthProgress;
            }
          },
          setResolution() {},
          setEnabled(enabled) {
            group.visible = Boolean(enabled);
          },
          setScatter(scatter) {
            const overlay = scatter > 0.42;
            const gain = this.uniforms.uAuroraGain.value;
            for (let index = 0; index < materials.length; index += 1) {
              materials[index].depthTest = !overlay;
              materials[index].uniforms.uOpacity.value =
                configs[index].opacity * (overlay ? 1.68 : 1) * gain;
              meshes[index].mesh.renderOrder = overlay ? 22 + index : 6 + index;
            }
          },
          setIntensity(value) {
            const normalized = Math.max(0, Number(value) || 0);
            const gain = normalized > 5 ? normalized / 90 : normalized;
            this.uniforms.uAuroraGain.value = gain;
            for (let index = 0; index < materials.length; index += 1) {
              materials[index].uniforms.uOpacity.value = configs[index].opacity * gain;
            }
          },
          setDebugMode(mode) {
            const numeric = Number(mode) || 0;
            this.uniforms.uDebugMode.value = numeric;
            for (const material of materials) material.uniforms.uDebugMode.value = numeric;
          },
          dispose() {
            for (const item of meshes) item.mesh.geometry.dispose();
            for (const material of materials) material.dispose();
          }
        };
      }

      auroraSystem = createAuroraWraps();
      auroraSystem.setResolution(renderer);

      function createFloatingLightRibbons() {
        const group = new THREE.Group();
        group.name = "floatingLightRibbons";
        const colors = [0x32d39d, 0x73e3ca, 0xf1cf7a, 0xe79a85, 0xb64c57, 0xffe2a0];
        const ribbons = [];
        for (let i = 0; i < 18; i += 1) {
          const material = new THREE.MeshBasicMaterial({
            color: colors[i % colors.length],
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false
          });
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), material);
          mesh.frustumCulled = false;
          group.add(mesh);
          const angle = (i / 18) * Math.PI * 2;
          ribbons.push({
            mesh,
            material,
            phase: i * 0.7,
            home: new THREE.Vector3(Math.cos(angle) * 2.4, TREE_BOTTOM_LOCAL + 2.2 + (i % 6) * 0.7, Math.sin(angle) * 2.4),
            scatter: new THREE.Vector3(
              Math.cos(angle + 0.8) * (7.2 + (i % 5) * 0.45),
              1.6 + (i % 7) * 0.55,
              Math.sin(angle + 0.8) * (7.2 + (i % 5) * 0.45)
            )
          });
        }
        treeRotator.add(group);
        return {
          update(elapsed, scatter) {
            const ease = THREE.MathUtils.smoothstep(scatter, 0.18, 0.86);
            group.visible = ease > 0.02;
            for (const ribbon of ribbons) {
              ribbon.mesh.position.lerpVectors(ribbon.home, ribbon.scatter, ease);
              ribbon.mesh.position.y += Math.sin(elapsed * 0.9 + ribbon.phase) * 0.12 * ease;
              ribbon.mesh.rotation.set(
                Math.sin(elapsed * 0.4 + ribbon.phase) * 0.4,
                elapsed * 0.25 + ribbon.phase,
                Math.cos(elapsed * 0.5 + ribbon.phase) * 0.5
              );
              const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 3.4 + ribbon.phase));
              ribbon.material.opacity = ease * 0.72 * twinkle;
            }
          }
        };
      }
      const floatingLightRibbons = createFloatingLightRibbons();

      if (useDomPhotoCards) {
        // file:// 下 Chromium 禁止把本地图片上传为 WebGL 纹理。
        // 照片仍由 THREE.TextureLoader 读取，但用 CSS2D 卡槽跟随 3D 场景，
        // 从而在本地直开时既保留照片，又避免 SecurityError。
        cssRenderer = new CSS2DRenderer();
        cssRenderer.domElement.className = "photo-dom-layer";
        cssRenderer.setSize(window.innerWidth, window.innerHeight);
        canvasWrap.appendChild(cssRenderer.domElement);
      }

      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, TREE_WORLD_OFFSET_Y - 0.15, 0);
      controls.enableDamping = true;
      controls.dampingFactor = 0.055;
      controls.enablePan = false;
      controls.rotateSpeed = 0.58;
      controls.zoomSpeed = 0.72;
      controls.minDistance = 6.2;
      controls.maxDistance = 28;
      controls.minPolarAngle = Math.PI * 0.2;
      controls.maxPolarAngle = Math.PI * 0.79;
      controls.touches.ONE = THREE.TOUCH.ROTATE;
      controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      controls.addEventListener("start", () => {
        orbitInteracting = true;
      });
      controls.addEventListener("end", () => {
        orbitInteracting = false;
        autoRotateResumeAt = performance.now() + 1200;
      });
      renderer.domElement.addEventListener("pointerdown", () => {
        orbitInteracting = true;
      });
      window.addEventListener("pointerup", () => {
        if (!orbitInteracting) return;
        orbitInteracting = false;
        autoRotateResumeAt = performance.now() + 1200;
      });
      window.addEventListener("pointercancel", () => {
        orbitInteracting = false;
        autoRotateResumeAt = performance.now() + 1200;
      });

      scene.add(new THREE.AmbientLight(0x7d93b8, 0.22));
      scene.add(new THREE.HemisphereLight(0x9eb6d8, 0x1a140e, 0.32));
      const keyLight = new THREE.SpotLight(0xffd7a0, 72, 48, 0.58, 0.55, 1.45);
      keyLight.position.set(8, 13, 12);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 36;
      scene.add(keyLight);
      const moonLight = new THREE.DirectionalLight(0xc5d8f0, 0.78);
      moonLight.position.copy(moonDirection).multiplyScalar(28);
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 2;
      moonLight.shadow.camera.far = 48;
      moonLight.shadow.camera.left = -16;
      moonLight.shadow.camera.right = 16;
      moonLight.shadow.camera.top = 16;
      moonLight.shadow.camera.bottom = -16;
      moonLight.shadow.bias = -0.0008;
      scene.add(moonLight);
      const rimLight = new THREE.SpotLight(0x587dff, 58, 46, 0.64, 0.72, 1.4);
      rimLight.position.set(-10, 9, -10);
      scene.add(rimLight);
      const redLight = new THREE.PointLight(0x7b1e1e, 10, 17, 2);
      redLight.position.set(-3.6, 2.4, 2.8);
      scene.add(redLight);

      // 低强度的冷蓝与玫瑰色补光，让雪地、礼物和树身在不同角度都有色彩层次。
      const iceLight = new THREE.PointLight(0x76d7ff, 18, 24, 1.9);
      iceLight.position.set(5.8, 5.2, -5.2);
      scene.add(iceLight);
      const roseLight = new THREE.PointLight(0xff7d9a, 11, 20, 2.1);
      roseLight.position.set(-5.2, 3.4, 4.6);
      scene.add(roseLight);
      const amberLight = new THREE.PointLight(0xffc76f, 14, 19, 2);
      amberLight.position.set(3.3, 1.7, 5.4);
      scene.add(amberLight);
      const treeHeartLight = new THREE.PointLight(0xffc978, 18, 10.5, 1.7);
      treeHeartLight.position.set(0, TREE_WORLD_OFFSET_Y + 0.7, 0);
      scene.add(treeHeartLight);
      const treeCanopyLight = new THREE.PointLight(0xffe0a0, 12, 9.2, 1.8);
      treeCanopyLight.position.set(0.35, TREE_WORLD_OFFSET_Y + 3.1, 0.55);
      scene.add(treeCanopyLight);
      const treeFillLight = new THREE.PointLight(0xd7e7ff, 8, 14, 1.8);
      treeFillLight.position.set(1.8, TREE_WORLD_OFFSET_Y + 1.8, 4.6);
      scene.add(treeFillLight);
      auroraLights.push(
        { light: iceLight, base: 15, swing: 5, phase: 0.2 },
        { light: roseLight, base: 9, swing: 3.5, phase: 2.1 },
        { light: amberLight, base: 12, swing: 4, phase: 4.4 }
      );

      function makeSnowGroundTexture() {
        const size = 512;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        const image = context.createImageData(size, size);

        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const index = (y * size + x) * 4;
            const u = x / size;
            const v = y / size;
            const bands =
              Math.sin((u * 9.0 + v * 4.0) * Math.PI * 2) * 3.5 +
              Math.cos((v * 13.0 - u * 5.0) * Math.PI * 2) * 2.5;
            const grain = (Math.random() - 0.5) * 12;
            image.data[index] = Math.max(0, Math.min(255, 226 + bands + grain));
            image.data[index + 1] = Math.max(0, Math.min(255, 236 + bands + grain));
            image.data[index + 2] = Math.max(0, Math.min(255, 244 + bands + grain * 0.6));
            image.data[index + 3] = 255;
          }
        }
        context.putImageData(image, 0, 0);

        for (let i = 0; i < 180; i += 1) {
          const x = Math.random() * size;
          const y = Math.random() * size;
          const radius = 0.7 + Math.random() * 2.2;
          const glow = context.createRadialGradient(x, y, 0, x, y, radius);
          glow.addColorStop(0, "rgba(255,255,255,0.95)");
          glow.addColorStop(0.35, "rgba(235,246,255,0.62)");
          glow.addColorStop(1, "rgba(215,232,244,0)");
          context.fillStyle = glow;
          context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }

        context.globalCompositeOperation = "destination-in";
        const edgeFade = context.createRadialGradient(256, 256, 48, 256, 256, 256);
        edgeFade.addColorStop(0, "rgba(255,255,255,1)");
        edgeFade.addColorStop(0.56, "rgba(255,255,255,0.92)");
        edgeFade.addColorStop(0.82, "rgba(255,255,255,0.48)");
        edgeFade.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = edgeFade;
        context.fillRect(0, 0, size, size);
        context.globalCompositeOperation = "source-over";

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.repeat.set(1, 1);
        texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 6);
        return texture;
      }

      const groundGeometry = new THREE.PlaneGeometry(64, 64, 96, 96);
      groundGeometry.rotateX(-Math.PI / 2);

      const groundMaterial = new THREE.MeshStandardMaterial({
        color: 0xe8f0f6,
        map: makeSnowGroundTexture(),
        roughness: 0.84,
        metalness: 0,
        emissive: 0x1a2834,
        emissiveIntensity: 0.04,
        envMapIntensity: 0.16,
        transparent: true,
        opacity: 0.76,
        depthWrite: false
      });
      snowGroundUniforms = {
        uSnowScale: { value: 0.18 },
        uSnowSeed: { value: new THREE.Vector2(8.3, 2.1) },
        uSnowCoverage: { value: 0.92 },
        uSnowEdge: { value: 0.14 },
        uSnowColor: { value: new THREE.Color(0xe7eef6) },
        uSnowRoughness: { value: 0.82 },
        uSnowDepth: { value: 0.12 },
        uSnowBumpScale: { value: 0.55 },
        uSnowBumpStrength: { value: 0.78 },
        uSparkle: { value: 0.28 },
        uSparkleScale: { value: 78.0 },
        uTime: weatherUniforms.uTime
      };
      const snowNoiseGlsl = `
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 345.45));
          p += dot(p, p + 34.345);
          return fract(p.x * p.y);
        }
        float snowNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float snowFbm(vec2 p) {
          float value = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 5; i++) {
            value += amp * snowNoise(p);
            p *= 2.03;
            amp *= 0.5;
          }
          return value;
        }
        float snowMaskAt(vec2 worldXZ) {
          float n = snowFbm(worldXZ * uSnowScale + uSnowSeed);
          float threshold = 1.0 - uSnowCoverage;
          return smoothstep(threshold - uSnowEdge, threshold + uSnowEdge, n);
        }
        float snowHeightAt(vec2 worldXZ) {
          float mask = snowMaskAt(worldXZ);
          float drift = snowFbm(worldXZ * uSnowBumpScale);
          float h = mask * (1.0 - 0.4 * uSnowBumpStrength + 0.4 * uSnowBumpStrength * drift);
          return uSnowDepth * h;
        }
        vec3 snowSurfaceNormal(vec2 worldXZ) {
          float e = 0.12;
          float h0 = snowHeightAt(worldXZ);
          float hx = snowHeightAt(worldXZ + vec2(e, 0.0));
          float hz = snowHeightAt(worldXZ + vec2(0.0, e));
          vec2 grad = vec2(hx - h0, hz - h0) / e;
          return normalize(vec3(-grad.x, 1.0, -grad.y));
        }
      `;
      groundMaterial.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, snowGroundUniforms);
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vSnowWorld;
            uniform float uSnowScale;
            uniform vec2 uSnowSeed;
            uniform float uSnowCoverage;
            uniform float uSnowEdge;
            uniform float uSnowDepth;
            uniform float uSnowBumpScale;
            uniform float uSnowBumpStrength;
            ${snowNoiseGlsl}`
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vec2 snowXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
            transformed += normalize(objectNormal) * snowHeightAt(snowXZ);
            vSnowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vSnowWorld;
            uniform float uSnowScale;
            uniform vec2 uSnowSeed;
            uniform float uSnowCoverage;
            uniform float uSnowEdge;
            uniform vec3 uSnowColor;
            uniform float uSnowRoughness;
            uniform float uSnowDepth;
            uniform float uSnowBumpScale;
            uniform float uSnowBumpStrength;
            uniform float uSparkle;
            uniform float uSparkleScale;
            uniform float uTime;
            ${snowNoiseGlsl}`
          )
          .replace(
            "#include <map_fragment>",
            `#include <map_fragment>
            float snowMask = snowMaskAt(vSnowWorld.xz);
            float snowShade = 0.86 + 0.14 * snowFbm(vSnowWorld.xz * uSnowBumpScale * 2.0);
            vec3 snowAlbedo = uSnowColor * snowShade;
            float sparkleHash = hash21(floor(vSnowWorld.xz * uSparkleScale));
            float twinkle = 0.5 + 0.5 * sin(uTime * 2.4 + sparkleHash * 28.0);
            float sparkle = step(0.988, sparkleHash) * twinkle * uSparkle;
            snowAlbedo += sparkle;
            diffuseColor.rgb = mix(diffuseColor.rgb, snowAlbedo, snowMask);`
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, uSnowRoughness, snowMask);
            roughnessFactor = mix(roughnessFactor, 0.12, sparkle * snowMask);`
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
            vec3 snowN = snowSurfaceNormal(vSnowWorld.xz);
            vec3 snowView = normalize((viewMatrix * vec4(snowN, 0.0)).xyz);
            normal = normalize(mix(normal, snowView, snowMask));`
          );
      };
      groundMaterial.customProgramCacheKey = () => "christmas-snow-ground-v1";
      const snowGround = new THREE.Mesh(groundGeometry, groundMaterial);
      snowGround.position.y = GROUND_Y;
      snowGround.receiveShadow = true;
      snowGround.renderOrder = 1;
      worldPanGroup.add(snowGround);

      const snowCoverMaterial = new THREE.MeshStandardMaterial({
        color: 0xe4eef5,
        roughness: 0.82,
        metalness: 0.0,
        emissive: 0x15202a,
        emissiveIntensity: 0.02,
        envMapIntensity: 0.2
      });

      function createSnowMounds() {
        const moundGeometry = new THREE.SphereGeometry(
          1,
          20,
          10,
          0,
          Math.PI * 2,
          0,
          Math.PI / 2
        );
        for (let i = 0; i < 18; i += 1) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 1.35 + Math.random() * 1.55;
          const mound = new THREE.Mesh(moundGeometry, snowCoverMaterial);
          const size = 0.34 + Math.random() * 0.68;
          mound.position.set(
            Math.cos(angle) * radius,
            GROUND_Y - 0.012,
            Math.sin(angle) * radius
          );
          mound.scale.set(size * (0.9 + Math.random() * 0.45), 0.1 + Math.random() * 0.15, size);
          mound.rotation.y = Math.random() * Math.PI * 2;
          worldPanGroup.add(mound);
        }
      }

      createSnowMounds();

      function makeSnowflakeTexture() {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext("2d");
        const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, "rgba(255,255,255,1)");
        gradient.addColorStop(0.28, "rgba(244,250,255,0.92)");
        gradient.addColorStop(0.62, "rgba(220,237,250,0.45)");
        gradient.addColorStop(1, "rgba(220,237,250,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 64, 64);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        return texture;
      }

      function createSnowfall() {
        const geometry = new THREE.InstancedBufferGeometry();
        const quad = new THREE.PlaneGeometry(1, 1);
        geometry.index = quad.index;
        geometry.attributes.position = quad.attributes.position;
        geometry.attributes.uv = quad.attributes.uv;

        const seeds = new Float32Array(SNOW_COUNT * 3);
        const randoms = new Float32Array(SNOW_COUNT);
        for (let i = 0; i < SNOW_COUNT; i += 1) {
          seeds[i * 3] = Math.random();
          seeds[i * 3 + 1] = Math.random();
          seeds[i * 3 + 2] = Math.random();
          randoms[i] = Math.random();
        }
        geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));
        geometry.setAttribute("aRand", new THREE.InstancedBufferAttribute(randoms, 1));
        geometry.instanceCount = SNOW_COUNT;

        snowMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: makeSnowflakeTexture() },
            uTime: weatherUniforms.uTime,
            uWind: weatherUniforms.uWind,
            uCameraPos: { value: new THREE.Vector3() },
            uVolume: { value: new THREE.Vector3(26, 16, 26) },
            uSpeed: { value: 0.58 },
            uSize: { value: 0.026 },
            uSway: { value: 0.22 },
            uOpacity: { value: 0.78 }
          },
          vertexShader: `
            attribute vec3 aSeed;
            attribute float aRand;
            uniform float uTime;
            uniform vec3 uWind;
            uniform vec3 uCameraPos;
            uniform vec3 uVolume;
            uniform float uSpeed;
            uniform float uSize;
            uniform float uSway;
            varying vec2 vUv;
            varying float vRand;

            void main() {
              vUv = uv;
              vRand = aRand;
              vec3 origin = uCameraPos - vec3(uVolume.x * 0.5, uVolume.y * 0.38, uVolume.z * 0.5);
              float speed = uSpeed * (0.62 + 0.7 * aRand);
              vec3 base = aSeed * uVolume;
              float phase = aRand * 6.2831853;
              vec3 sway = vec3(
                sin(uTime * 0.7 + phase) + 0.35 * sin(uTime * 1.6 + phase * 1.7),
                0.0,
                cos(uTime * 0.6 + phase) + 0.35 * cos(uTime * 1.3 + phase * 1.3)
              ) * uSway * (0.4 + 0.6 * aRand);
              vec3 disp = vec3(uWind.x, -speed, uWind.z) * uTime + sway;
              vec3 pos = mod(base + disp - origin, uVolume) + origin;
              float dist = length(pos - uCameraPos);
              float size = uSize * (0.55 + 0.9 * aRand) * smoothstep(1.2, 3.4, dist);
              vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
              vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
              vec3 world = pos + right * (position.x * size) + up * (position.y * size);
              gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            uniform float uOpacity;
            varying vec2 vUv;
            varying float vRand;

            void main() {
              float mask = texture2D(uMap, vUv).a;
              float d = length(vUv - 0.5) * 2.0;
              float disc = smoothstep(1.0, 0.12, d);
              float alpha = max(mask, disc * 0.85) * uOpacity * (0.5 + 0.5 * vRand);
              if (alpha < 0.02) discard;
              gl_FragColor = vec4(0.93, 0.97, 1.0, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.NormalBlending,
          toneMapped: false
        });

        snowPoints = new THREE.Mesh(geometry, snowMaterial);
        snowPoints.frustumCulled = false;
        snowPoints.renderOrder = 3;
        worldPanGroup.add(snowPoints);
        snowSystem = {
          update(activeCamera) {
            snowMaterial.uniforms.uCameraPos.value.copy(activeCamera.position);
          }
        };
      }

      createSnowfall();
      if (lowPowerScene && snowPoints?.geometry) {
        snowPoints.geometry.instanceCount = Math.min(SNOW_COUNT, isMobileScene ? 520 : 860);
      }

      function createTreeSnowSystem() {
        if (isMobileScene) {
          treeSnowSystem = {
            sitting: 0,
            falling: 0,
            incoming: 0,
            update() {}
          };
          return;
        }
        const count = 48;
        const geometry = new THREE.PlaneGeometry(1, 1);
        const material = new THREE.MeshBasicMaterial({
          map: makeSnowflakeTexture(),
          color: 0xf7fcff,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
          depthTest: false,
          side: THREE.DoubleSide,
          toneMapped: false
        });
        const mesh = new THREE.InstancedMesh(geometry, material, count);
        mesh.name = "treeSnow";
        mesh.frustumCulled = false;
        mesh.renderOrder = 8;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        worldPanGroup.add(mesh);

        const dummy = new THREE.Object3D();
        const localPoint = new THREE.Vector3();
        const worldPoint = new THREE.Vector3();
        const landingWorld = new THREE.Vector3();
        const flakes = Array.from({ length: count }, (_, index) => ({
          index,
          state: "idle",
          local: new THREE.Vector3(),
          world: new THREE.Vector3(),
          sitUntil: 0,
          fallAge: 0,
          fallSpeed: 1.6,
          drift: 0,
          size: 0.07,
          opacity: 0,
          releaseAt: 0
        }));

        function toWorldPan(local, target) {
          worldPoint.copy(local);
          treeRotator.localToWorld(worldPoint);
          worldPanGroup.worldToLocal(worldPoint);
          target.copy(worldPoint);
        }

        function nearPhoto(local) {
          for (const slot of photoSlotsBuilt) {
            if (slot.homePosition.distanceToSquared(local) < 0.09) return true;
          }
          return false;
        }

        function pickLanding(growth) {
          const revealY =
            TREE_BOTTOM_LOCAL + THREE.MathUtils.clamp(growth, 0.18, 1) * TREE_HEIGHT;
          if (treeSurfaceSamples?.count) {
            for (let attempt = 0; attempt < 10; attempt += 1) {
              const sampleIndex = Math.floor(Math.random() * treeSurfaceSamples.count);
              const i3 = sampleIndex * 3;
              const ny = treeSurfaceSamples.normals[i3 + 1];
              const y = treeSurfaceSamples.positions[i3 + 1];
              if (ny < 0.28 || y > revealY - 0.08 || y < TREE_BOTTOM_LOCAL + 0.55) continue;
              localPoint.set(
                treeSurfaceSamples.positions[i3],
                y + 0.07,
                treeSurfaceSamples.positions[i3 + 2]
              );
              if (nearPhoto(localPoint)) continue;
              return localPoint.clone();
            }
          }
          const t = 0.16 + Math.random() * 0.74;
          const y = TREE_BOTTOM_LOCAL + t * TREE_HEIGHT;
          if (y > revealY) return null;
          const radius = Math.pow(1 - t, 0.9) * TREE_RADIUS * (0.38 + Math.random() * 0.46);
          const angle = Math.random() * Math.PI * 2;
          localPoint.set(Math.cos(angle) * radius, y + 0.04, Math.sin(angle) * radius);
          if (nearPhoto(localPoint)) return null;
          return localPoint.clone();
        }

        function startIncoming(flake, growth) {
          const landing = pickLanding(growth);
          if (!landing) {
            flake.state = "idle";
            flake.opacity = 0;
            return false;
          }
          flake.local.copy(landing);
          toWorldPan(flake.local, landingWorld);
          flake.world.set(
            landingWorld.x + (Math.random() - 0.5) * 0.22,
            landingWorld.y + 1.35 + Math.random() * 1.15,
            landingWorld.z + (Math.random() - 0.5) * 0.22
          );
          flake.state = "incoming";
          flake.fallAge = 0;
          flake.releaseAt = 0;
          flake.size = 0.062 + Math.random() * 0.028;
          flake.opacity = 0.72 + Math.random() * 0.22;
          flake.drift = (Math.random() - 0.5) * 0.16;
          flake.fallSpeed = 1.15 + Math.random() * 0.55;
          return true;
        }

        function sitFlake(flake, now) {
          flake.state = "sit";
          flake.sitUntil = now + 1500 + Math.random() * 1600;
          flake.opacity = 0.82 + Math.random() * 0.16;
          toWorldPan(flake.local, flake.world);
        }

        function beginFall(flake, now, scatterBurst) {
          if (flake.state === "sit" || flake.state === "queued") {
            toWorldPan(flake.local, flake.world);
          }
          flake.state = "fall";
          flake.fallAge = 0;
          flake.releaseAt = now;
          flake.fallSpeed = scatterBurst ? 0.46 + Math.random() * 0.28 : 0.68 + Math.random() * 0.32;
          if (scatterBurst) {
            flake.world.x += (Math.random() - 0.5) * 0.55;
            flake.world.z += (Math.random() - 0.5) * 0.55;
          }
        }

        treeSnowSystem = {
          sitting: 0,
          falling: 0,
          incoming: 0,
          lastSpawnAt: 0,
          update(elapsed, delta, form, growth) {
            const now = performance.now();
            const canSit =
              Boolean(blenderTree) &&
              form > 0.9 &&
              growth > 0.9 &&
              targetForm > 0.5 &&
              blenderTree.visible;
            let sitting = 0;
            let falling = 0;
            let incoming = 0;
            let active = 0;

            treeRotator.updateMatrixWorld(true);

            for (const flake of flakes) {
              if (flake.state !== "idle") active += 1;
            }
            if (!canSit && active === 0) {
              if (mesh.visible) {
                mesh.visible = false;
                this.sitting = 0;
                this.falling = 0;
                this.incoming = 0;
              }
              return;
            }

            if (canSit && active < 16 && now - this.lastSpawnAt > 320) {
              for (const flake of flakes) {
                if (flake.state !== "idle") continue;
                if (startIncoming(flake, growth)) {
                  this.lastSpawnAt = now;
                  active += 1;
                }
                break;
              }
            }

            for (const flake of flakes) {
              if (!canSit && (flake.state === "sit" || flake.state === "incoming")) {
                flake.releaseAt = now + Math.random() * 180;
                flake.state = "queued";
              }
              if (flake.state === "queued" && now >= flake.releaseAt) {
                beginFall(flake, now, true);
              }

              if (flake.state === "incoming") {
                toWorldPan(flake.local, landingWorld);
                flake.world.y -= flake.fallSpeed * delta;
                flake.world.x +=
                  (landingWorld.x - flake.world.x) * Math.min(1, delta * 2.4) +
                  weatherUniforms.uWind.value.x * 0.18 * delta;
                flake.world.z +=
                  (landingWorld.z - flake.world.z) * Math.min(1, delta * 2.4) +
                  weatherUniforms.uWind.value.z * 0.16 * delta;
                incoming += 1;
                if (flake.world.y <= landingWorld.y + 0.03) sitFlake(flake, now);
              }

              if (flake.state === "sit") {
                if (now >= flake.sitUntil) beginFall(flake, now, false);
                else {
                  toWorldPan(flake.local, flake.world);
                  sitting += 1;
                }
              }

              if (flake.state === "fall") {
                flake.fallAge += delta;
                flake.world.y -= flake.fallSpeed * delta;
                flake.world.x += (weatherUniforms.uWind.value.x * 0.42 + flake.drift) * delta;
                flake.world.z += weatherUniforms.uWind.value.z * 0.34 * delta;
                flake.opacity = Math.max(0, 0.94 - Math.max(0, flake.fallAge - 1.4) * 0.22);
                falling += 1;
                if (flake.world.y < GROUND_Y + 0.05 || flake.fallAge > 7.2) {
                  flake.state = "idle";
                  flake.opacity = 0;
                }
              }

              dummy.position.copy(flake.world);
              dummy.quaternion.copy(camera.quaternion);
              const visible =
                flake.opacity > 0.03 &&
                (flake.state === "incoming" || flake.state === "sit" || flake.state === "fall");
              dummy.scale.setScalar(visible ? flake.size * Math.max(0.35, flake.opacity) : 0.0001);
              dummy.updateMatrix();
              mesh.setMatrixAt(flake.index, dummy.matrix);
            }

            mesh.instanceMatrix.needsUpdate = true;
            mesh.visible = sitting + falling + incoming > 0;
            this.sitting = sitting;
            this.falling = falling;
            this.incoming = incoming;
          }
        };

        for (const flake of flakes) {
          dummy.scale.setScalar(0.0001);
          dummy.updateMatrix();
          mesh.setMatrixAt(flake.index, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }

      function createGroundSparkles() {
        const positions = new Float32Array(GROUND_SPARKLE_COUNT * 3);
        const colors = new Float32Array(GROUND_SPARKLE_COUNT * 3);
        const sizes = new Float32Array(GROUND_SPARKLE_COUNT);
        const seeds = new Float32Array(GROUND_SPARKLE_COUNT);
        const palette = [
          new THREE.Color(0xbde8ff),
          new THREE.Color(0xffe3a1),
          new THREE.Color(0xff9eb4),
          new THREE.Color(0x72d9b0)
        ];

        for (let i = 0; i < GROUND_SPARKLE_COUNT; i += 1) {
          const i3 = i * 3;
          const radius = 2.0 + Math.sqrt(Math.random()) * 7.5;
          const angle = Math.random() * Math.PI * 2;
          positions[i3] = Math.cos(angle) * radius;
          positions[i3 + 1] = GROUND_Y + 0.025 + Math.random() * 0.035;
          positions[i3 + 2] = Math.sin(angle) * radius;
          const tint = palette[Math.floor(Math.random() * palette.length)];
          colors[i3] = tint.r;
          colors[i3 + 1] = tint.g;
          colors[i3 + 2] = tint.b;
          sizes[i] = 1.0 + Math.random() * 2.8;
          seeds[i] = Math.random();
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

        groundSparkleMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) }
          },
          vertexShader: `
            attribute vec3 aColor;
            attribute float aSize;
            attribute float aSeed;
            uniform float uTime;
            uniform float uDpr;
            varying vec3 vColor;
            varying float vOpacity;

            void main() {
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              float pulse = 0.42 + 0.58 * pow(abs(sin(uTime * 1.55 + aSeed * 21.0)), 2.0);
              gl_PointSize = aSize * uDpr * pulse;
              gl_Position = projectionMatrix * mvPosition;
              vColor = aColor;
              vOpacity = pulse * (0.32 + aSeed * 0.48);
            }
          `,
          fragmentShader: `
            varying vec3 vColor;
            varying float vOpacity;

            void main() {
              float alpha = smoothstep(0.5, 0.04, length(gl_PointCoord - vec2(0.5))) * vOpacity;
              if (alpha < 0.01) discard;
              gl_FragColor = vec4(vColor * 1.45, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        });

        groundSparkles = new THREE.Points(geometry, groundSparkleMaterial);
        groundSparkles.frustumCulled = false;
        worldPanGroup.add(groundSparkles);
      }

      function createTreeReflection(source) {
        if (!source) return null;
        const mirror = new THREE.Group();
        mirror.name = "treeReflection";
        mirror.scale.y = -1;
        mirror.position.y = TREE_BOTTOM_LOCAL * 2;
        const cloned = source.clone(true);
        cloned.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = false;
          object.receiveShadow = false;
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          const next = materials.map((material) => {
            const clonedMaterial = material.clone();
            clonedMaterial.transparent = true;
            clonedMaterial.opacity = 0.52;
            clonedMaterial.depthWrite = false;
            clonedMaterial.side = THREE.DoubleSide;
            if ((clonedMaterial.name || "").includes("Needle")) {
              clonedMaterial.alphaTest = 0.28;
            }
            clonedMaterial.userData.baseOpacity = 0.52;
            clonedMaterial.needsUpdate = true;
            return clonedMaterial;
          });
          object.material = Array.isArray(object.material) ? next : next[0];
        });
        mirror.add(cloned);
        mirror.userData.tree = cloned;
        treeRotator.add(mirror);

        const ground = new THREE.Mesh(
          new THREE.CircleGeometry(4.8, 56),
          new THREE.MeshBasicMaterial({
            color: 0x8eabc0,
            transparent: true,
            opacity: 0.2,
            depthWrite: false
          })
        );
        ground.name = "treeReflectionGround";
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = GROUND_Y + 0.018;
        worldPanGroup.add(ground);
        treeReflectionGround = ground;
        return mirror;
      }

      if (groundSparkles) groundSparkles.visible = false;

      function makeGiftPaperTexture(bodyColor, accentColor) {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const context = canvas.getContext("2d");
        context.fillStyle = bodyColor;
        context.fillRect(0, 0, 256, 256);

        context.strokeStyle = accentColor;
        context.globalAlpha = 0.16;
        context.lineWidth = 1.2;
        for (let offset = -256; offset < 512; offset += 34) {
          context.beginPath();
          context.moveTo(offset, 0);
          context.lineTo(offset + 256, 256);
          context.stroke();
        }

        context.globalAlpha = 0.36;
        context.fillStyle = accentColor;
        for (let i = 0; i < 34; i += 1) {
          const x = Math.random() * 256;
          const y = Math.random() * 256;
          context.beginPath();
          context.arc(x, y, 1 + Math.random() * 2, 0, Math.PI * 2);
          context.fill();
        }
        context.globalAlpha = 1;

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1.65, 1.65);
        texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
        return texture;
      }

      function setMeshClipping(root, planes) {
        if (!root) return;
        root.traverse((object) => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (!material) continue;
            material.clippingPlanes = planes;
            material.clipShadows = Boolean(planes);
            material.needsUpdate = true;
          }
        });
      }

      const spiralGrowthUniform = { value: 0 };
      const spiralTreeInvUniform = { value: new THREE.Matrix4() };

      function applySpiralGrowthMaterial(material) {
        if (!material || material.userData.spiralGrowthReady) return material;
        material.userData.spiralGrowthReady = true;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uSpiralGrowth = spiralGrowthUniform;
          shader.uniforms.uSpiralTurns = { value: GROWTH_SPIRAL_TURNS };
          shader.uniforms.uTreeBottom = { value: TREE_BOTTOM_LOCAL };
          shader.uniforms.uTreeHeight = { value: TREE_HEIGHT };
          shader.uniforms.uTreeInv = spiralTreeInvUniform;
          shader.uniforms.uSkipSpiral = { value: material.userData.skipSpiralGrowth ? 1 : 0 };
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              `#include <common>
              varying vec3 vSpiralWorld;`
            )
            .replace(
              "#include <project_vertex>",
              `#include <project_vertex>
              vSpiralWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <common>",
              `#include <common>
              varying vec3 vSpiralWorld;
              uniform float uSpiralGrowth;
              uniform float uSpiralTurns;
              uniform float uTreeBottom;
              uniform float uTreeHeight;
              uniform float uSkipSpiral;
              uniform mat4 uTreeInv;`
            )
            .replace(
              "#include <clipping_planes_fragment>",
              `#include <clipping_planes_fragment>
              if (uSkipSpiral < 0.5 && uSpiralGrowth < 0.999) {
                vec3 spiralLocal = (uTreeInv * vec4(vSpiralWorld, 1.0)).xyz;
                float spiralY = spiralLocal.y;
                if (spiralY < uTreeBottom - 0.05) {
                  spiralY = uTreeBottom - (spiralY - uTreeBottom);
                }
                float spiralHeight = clamp((spiralY - uTreeBottom) / max(uTreeHeight, 0.001), 0.0, 1.0);
                float spiralAng = atan(spiralLocal.z, spiralLocal.x);
                float spiralAround = fract(spiralAng / 6.2831853 + 1.0);
                float turnWidth = 1.0 / max(uSpiralTurns, 0.001);
                float spiralPath = clamp(spiralHeight + (spiralAround - 0.5) * turnWidth * 0.94, 0.0, 1.0);
                float edge = 0.028;
                if (spiralPath > uSpiralGrowth + edge) discard;
                if (spiralPath > uSpiralGrowth - edge) {
                  float fade = smoothstep(uSpiralGrowth + edge, uSpiralGrowth - edge, spiralPath);
                  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
                  if (dither > fade) discard;
                }
              }`
            );
        };
        material.customProgramCacheKey = () =>
          material.userData.skipSpiralGrowth
            ? "christmas-spiral-growth-star-v3"
            : "christmas-spiral-growth-v3";
        material.needsUpdate = true;
        return material;
      }

      function applySpiralGrowth(root) {
        if (!root) return;
        root.traverse((object) => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) applySpiralGrowthMaterial(material);
        });
      }

      function collectStarMeshes(root) {
        const meshes = [];
        if (!root) return meshes;
        root.traverse((object) => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          const isStar = object.name === "Star" || materials.some((material) =>
            material && (material.name === "Star" || material.userData.skipSpiralGrowth)
          );
          if (isStar) meshes.push(object);
        });
        return meshes;
      }

      function orientStarPointUp(mesh) {
        if (!mesh || !mesh.geometry || mesh.userData.pointUp) return;
        const geometry = mesh.geometry;
        geometry.computeBoundingBox();
        const center = geometry.boundingBox.getCenter(new THREE.Vector3());
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        for (let i = 0; i < position.count; i += 1) {
          position.setX(i, center.x * 2 - position.getX(i));
          position.setY(i, center.y * 2 - position.getY(i));
          if (normal) {
            normal.setX(i, -normal.getX(i));
            normal.setY(i, -normal.getY(i));
          }
        }
        position.needsUpdate = true;
        if (normal) normal.needsUpdate = true;
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        mesh.userData.pointUp = true;
      }

      function collectTreeMaterials(root) {
        const entries = [];
        if (!root) return entries;
        root.traverse((object) => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (material) entries.push(material);
          }
        });
        return entries;
      }

      function createStarBurst() {
        const count = isMobileScene ? 42 : 78;
        const positions = new Float32Array(count * 3);
        const velocities = [];
        for (let i = 0; i < count; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI * 0.62;
          const speed = 1.4 + Math.random() * 2.2;
          velocities.push(
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed * 0.55 + 0.8 + Math.random() * 1.4,
            Math.sin(phi) * Math.sin(theta) * speed
          );
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const points = new THREE.Points(
          geometry,
          new THREE.PointsMaterial({
            map: makeSnowflakeTexture(),
            color: 0xffe7a8,
            size: isMobileScene ? 0.16 : 0.13,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true,
            toneMapped: false
          })
        );
        points.frustumCulled = false;
        points.renderOrder = 10;
        points.visible = false;
        treeRotator.add(points);
        return {
          points,
          velocities,
          count,
          origin: new THREE.Vector3(0, TREE_BOTTOM_LOCAL + TREE_HEIGHT + 0.12, 0),
          update(progress) {
            const active = progress > 0.02 && progress < 1.35;
            points.visible = active;
            if (!active) {
              points.material.opacity = 0;
              return;
            }
            const t = Math.min(progress, 1);
            const array = geometry.attributes.position.array;
            for (let i = 0; i < count; i += 1) {
              array[i * 3] = this.origin.x + velocities[i * 3] * t * 0.72;
              array[i * 3 + 1] = this.origin.y + velocities[i * 3 + 1] * t * 0.72;
              array[i * 3 + 2] = this.origin.z + velocities[i * 3 + 2] * t * 0.72;
            }
            geometry.attributes.position.needsUpdate = true;
            points.material.opacity = progress < 1 ? 0.95 : Math.max(0, 1 - (progress - 1) * 2.4);
          }
        };
      }

      function makeStarSpikeTexture() {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        const cx = size / 2;
        const cy = size / 2;
        const halo = context.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
        halo.addColorStop(0, "rgba(255,248,220,1)");
        halo.addColorStop(0.16, "rgba(255,226,150,0.72)");
        halo.addColorStop(0.42, "rgba(255,206,110,0.16)");
        halo.addColorStop(1, "rgba(255,196,90,0)");
        context.fillStyle = halo;
        context.fillRect(0, 0, size, size);
        context.globalCompositeOperation = "lighter";
        const drawSpike = (length, width, alpha) => {
          const gradient = context.createLinearGradient(cx - length, cy, cx + length, cy);
          gradient.addColorStop(0, "rgba(255,236,180,0)");
          gradient.addColorStop(0.5, `rgba(255,244,210,${alpha})`);
          gradient.addColorStop(1, "rgba(255,236,180,0)");
          context.fillStyle = gradient;
          context.fillRect(cx - length, cy - width / 2, length * 2, width);
        };
        const spikeAt = (angle, length, width, alpha) => {
          context.save();
          context.translate(cx, cy);
          context.rotate(angle);
          context.translate(-cx, -cy);
          drawSpike(length, width, alpha);
          context.restore();
        };
        spikeAt(0, size * 0.48, size * 0.038, 0.92);
        spikeAt(Math.PI / 2, size * 0.48, size * 0.038, 0.92);
        spikeAt(Math.PI / 4, size * 0.3, size * 0.016, 0.34);
        spikeAt((3 * Math.PI) / 4, size * 0.3, size * 0.016, 0.34);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        return texture;
      }

      function makeStarHaloTexture() {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
        gradient.addColorStop(0, "rgba(255,244,210,0.95)");
        gradient.addColorStop(0.22, "rgba(255,214,120,0.42)");
        gradient.addColorStop(0.55, "rgba(255,196,90,0.1)");
        gradient.addColorStop(1, "rgba(255,180,70,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        return texture;
      }

      function starTwinkleAmount(elapsed) {
        const slow = 0.5 + 0.5 * Math.sin(elapsed * 2.15);
        const fast = 0.5 + 0.5 * Math.sin(elapsed * 6.4 + 1.7);
        const flash = Math.pow(Math.max(0, Math.sin(elapsed * 3.3 + 0.4)), 8);
        return 0.62 + slow * 0.22 + fast * 0.1 + flash * 0.38;
      }

      function createTreeTopperStar(root) {
        if (!root) return null;
        const sourceStar = collectStarMeshes(root)[0];
        if (!sourceStar) return null;

        root.updateMatrixWorld(true);
        treeRotator.updateMatrixWorld(true);
        sourceStar.updateWorldMatrix(true, false);
        const box = new THREE.Box3().setFromObject(sourceStar);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        treeRotator.worldToLocal(center);

        const outer = Math.max(size.x, size.y) * 0.5;
        const inner = outer * 0.4;
        const shape = new THREE.Shape();
        for (let i = 0; i < 10; i += 1) {
          const radius = i % 2 === 0 ? outer : inner;
          const angle = (i / 10) * Math.PI * 2 + Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          if (i === 0) shape.moveTo(x, y);
          else shape.lineTo(x, y);
        }
        shape.closePath();

        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth: Math.max(0.08, outer * 0.2),
          bevelEnabled: true,
          bevelThickness: Math.max(0.018, outer * 0.055),
          bevelSize: Math.max(0.014, outer * 0.045),
          bevelSegments: 2
        });
        geometry.center();

        const material = new THREE.MeshStandardMaterial({
          color: 0xe8c56a,
          emissive: 0xffc45a,
          emissiveIntensity: 0.48,
          metalness: 0.86,
          roughness: 0.18,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        material.userData.skipSpiralGrowth = true;

        const group = new THREE.Group();
        group.name = "treeTopperStar";
        group.position.copy(center);
        group.visible = false;

        const front = new THREE.Mesh(geometry, material);
        const side = new THREE.Mesh(geometry, material);
        side.rotation.y = Math.PI / 2;
        front.renderOrder = 9;
        side.renderOrder = 9;
        group.add(front);
        group.add(side);

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: makeStarHaloTexture(),
            color: 0xffe2a0,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          })
        );
        halo.scale.setScalar(outer * 2.05);
        halo.renderOrder = 8;
        group.add(halo);

        const spikes = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: makeStarSpikeTexture(),
            color: 0xfff1c8,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          })
        );
        spikes.scale.setScalar(outer * 2.15);
        spikes.renderOrder = 11;
        group.add(spikes);

        const sparkleCount = isMobileScene ? 16 : 32;
        const sparklePositions = new Float32Array(sparkleCount * 3);
        const sparklePhases = new Float32Array(sparkleCount);
        const sparkleRadii = new Float32Array(sparkleCount);
        for (let i = 0; i < sparkleCount; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const radius = outer * (0.72 + Math.random() * 0.85);
          sparkleRadii[i] = radius;
          sparklePhases[i] = Math.random() * Math.PI * 2;
          sparklePositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
          sparklePositions[i * 3 + 1] = Math.cos(phi) * radius * 0.82;
          sparklePositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
        }
        const sparkleGeometry = new THREE.BufferGeometry();
        sparkleGeometry.setAttribute("position", new THREE.BufferAttribute(sparklePositions, 3));
        const sparkles = new THREE.Points(
          sparkleGeometry,
          new THREE.PointsMaterial({
            map: makeSnowflakeTexture(),
            color: 0xffe7b0,
            size: isMobileScene ? 0.11 : 0.09,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true,
            toneMapped: false
          })
        );
        sparkles.frustumCulled = false;
        sparkles.renderOrder = 10;
        group.add(sparkles);
        treeRotator.add(group);

        sourceStar.visible = false;

        return {
          group,
          material,
          halo,
          spikes,
          sparkles,
          sparklePhases,
          sparkleRadii,
          sparkleCount,
          twinkle: 0,
          update(elapsed, starEase, formed) {
            const visible = starEase > 0.012 && formed > 0.85;
            group.visible = visible;
            sourceStar.visible = false;
            if (!visible) {
              material.opacity = 0;
              halo.material.opacity = 0;
              spikes.material.opacity = 0;
              sparkles.material.opacity = 0;
              this.twinkle = 0;
              return;
            }

            const twinkle = starTwinkleAmount(elapsed);
            this.twinkle = twinkle;
            const fade = THREE.MathUtils.smoothstep(starEase, 0.02, 1);
            group.rotation.y = Math.sin(elapsed * 0.42) * 0.34;
            group.rotation.z = Math.sin(elapsed * 0.68) * 0.045;

            material.opacity = fade;
            material.emissiveIntensity = (0.3 + twinkle * 0.52) * fade;
            material.depthWrite = fade > 0.96;
            material.transparent = fade < 0.999;

            halo.material.opacity = (0.1 + twinkle * 0.16) * fade;
            halo.scale.setScalar(outer * (1.85 + twinkle * 0.32));

            spikes.material.opacity = (0.08 + twinkle * 0.26) * fade;
            spikes.material.rotation = elapsed * 0.18;
            spikes.scale.setScalar(outer * (1.9 + twinkle * 0.42));

            const positions = sparkleGeometry.attributes.position.array;
            for (let i = 0; i < sparkleCount; i += 1) {
              const phase = sparklePhases[i];
              const radius = sparkleRadii[i] * (0.92 + 0.08 * Math.sin(elapsed * 1.4 + phase));
              const angle = elapsed * (0.35 + (i % 5) * 0.05) + phase;
              positions[i * 3] = Math.cos(angle) * radius;
              positions[i * 3 + 1] =
                Math.sin(phase * 1.7) * outer * 0.35 + Math.sin(elapsed * 1.8 + phase) * outer * 0.12;
              positions[i * 3 + 2] = Math.sin(angle) * radius;
            }
            sparkleGeometry.attributes.position.needsUpdate = true;
            const sparklePulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 7.2));
            sparkles.material.opacity = sparklePulse * fade * 0.9;
            sparkles.material.size = (isMobileScene ? 0.1 : 0.085) * (0.75 + twinkle * 0.45);

            if (starLight) {
              starLight.position.copy(group.position);
              starLight.intensity = (0.38 + twinkle * 1.45) * fade;
            }
          }
        };
      }

      function layeredGrowth(progress) {
        return THREE.MathUtils.clamp(progress, 0, 1);
      }

      function growthWrapRadius(t) {
        const u = THREE.MathUtils.clamp(t, 0, 1);
        // Stay outside the needle silhouette so the growth beam reads as one curve.
        return Math.max(0.36, 4.15 * Math.pow(1 - u, 0.7) + 0.34);
      }

      function createGrowthSpiral() {
        const turns = GROWTH_SPIRAL_TURNS;
        const segments = 640;
        const points = [];
        for (let i = 0; i <= segments; i += 1) {
          const t = i / segments;
          const y = TREE_BOTTOM_LOCAL + 0.06 + t * (TREE_HEIGHT - 0.1);
          const radius = growthWrapRadius(t);
          const angle = t * turns * Math.PI * 2;
          points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
        }
        const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.12);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, segments, 0.052, 8, false),
          new THREE.ShaderMaterial({
            uniforms: {
              uGrowth: { value: 0 },
              uTime: { value: 0 },
              uFade: { value: 1 }
            },
            vertexShader: `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uGrowth;
              uniform float uTime;
              uniform float uFade;
              varying vec2 vUv;
              void main() {
                if (vUv.x > uGrowth) discard;
                float head = smoothstep(uGrowth - 0.045, uGrowth, vUv.x);
                float pulse = 0.72 + 0.28 * sin(uTime * 5.0 + vUv.x * 28.0);
                vec3 color = mix(vec3(1.0, 0.78, 0.32), vec3(1.0, 0.96, 0.78), head);
                float alpha = (0.55 + head * 0.45) * pulse * uFade;
                gl_FragColor = vec4(color * (1.15 + head * 1.4), alpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          })
        );
        tube.frustumCulled = false;
        tube.renderOrder = 8;

        const glow = new THREE.Mesh(
          new THREE.TubeGeometry(curve, segments, 0.13, 8, false),
          new THREE.ShaderMaterial({
            uniforms: {
              uGrowth: { value: 0 },
              uFade: { value: 1 }
            },
            vertexShader: `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uGrowth;
              uniform float uFade;
              varying vec2 vUv;
              void main() {
                if (vUv.x > uGrowth) discard;
                float head = smoothstep(uGrowth - 0.06, uGrowth, vUv.x);
                gl_FragColor = vec4(1.0, 0.82, 0.38, (0.16 + head * 0.22) * uFade);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          })
        );
        glow.frustumCulled = false;
        glow.renderOrder = 7;

        const helixCount = isMobileScene ? 720 : 1600;
        const helixPositions = new Float32Array(helixCount * 3);
        const helixPoint = new THREE.Vector3();
        for (let i = 0; i < helixCount; i += 1) {
          curve.getPointAt(i / (helixCount - 1), helixPoint);
          const jitter = 0.035;
          helixPositions[i * 3] = helixPoint.x + (Math.random() - 0.5) * jitter;
          helixPositions[i * 3 + 1] = helixPoint.y + (Math.random() - 0.5) * jitter;
          helixPositions[i * 3 + 2] = helixPoint.z + (Math.random() - 0.5) * jitter;
        }
        const helixGeometry = new THREE.BufferGeometry();
        helixGeometry.setAttribute("position", new THREE.BufferAttribute(helixPositions, 3));
        const helix = new THREE.Points(
          helixGeometry,
          new THREE.PointsMaterial({
            map: makeSnowflakeTexture(),
            color: 0xffe6a8,
            size: 0.13,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true,
            toneMapped: false
          })
        );
        helix.frustumCulled = false;
        helix.renderOrder = 9;

        const head = new THREE.Group();
        const headCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 12),
          new THREE.MeshBasicMaterial({
            color: 0xfff1c2,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false
          })
        );
        const headGlow = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 14, 12),
          new THREE.MeshBasicMaterial({
            color: 0xffc45a,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false
          })
        );
        const headLight = new THREE.PointLight(0xffd27a, 0, 3.2, 2);
        head.add(headCore, headGlow, headLight);

        const group = new THREE.Group();
        group.name = "growthSpiral";
        group.add(glow, tube, helix, head);
        treeRotator.add(group);

        return {
          group,
          curve,
          tube,
          glow,
          helix,
          helixCount,
          head,
          headLight,
          fade: 1,
          update(progress, elapsed, formed) {
            const drawing = formed > 0.85 && progress < 0.999;
            this.fade = drawing ? 1 : Math.max(0, this.fade - 0.028);
            this.group.visible = this.fade > 0.01 && progress > 0.002;
            const draw = THREE.MathUtils.clamp(progress, 0, 1);
            this.tube.material.uniforms.uGrowth.value = draw;
            this.tube.material.uniforms.uTime.value = elapsed;
            this.tube.material.uniforms.uFade.value = this.fade;
            this.glow.material.uniforms.uGrowth.value = draw;
            this.glow.material.uniforms.uFade.value = this.fade;
            this.helix.geometry.setDrawRange(0, Math.max(1, Math.floor(draw * this.helixCount)));
            this.helix.material.opacity = 0.95 * this.fade;
            this.curve.getPointAt(Math.min(draw, 0.999), this.head.position);
            this.head.visible = this.group.visible;
            this.headLight.intensity = drawing ? 5.4 : 0;
            const pulse = 1 + Math.sin(elapsed * 6.0) * 0.08;
            this.head.scale.setScalar(pulse);
          }
        };
      }

      function createGiftBoxes() {
        const palette = [
          { body: "#7b1e1e", hex: 0x7b1e1e, ribbon: 0xd4af37, accent: "#f0d98d" },
          { body: "#0b3d2e", hex: 0x0b3d2e, ribbon: 0xd4af37, accent: "#e8dfbd" },
          { body: "#d4af37", hex: 0xd4af37, ribbon: 0x7b1e1e, accent: "#fff0bd" },
          { body: "#8f2525", hex: 0x8f2525, ribbon: 0xe2c35c, accent: "#f7e4aa" },
          { body: "#123f31", hex: 0x123f31, ribbon: 0x9d2b2b, accent: "#d8c682" }
        ];
        const shadowMaterial = new THREE.MeshBasicMaterial({
          color: 0x020508,
          transparent: true,
          opacity: 0.32,
          depthWrite: false
        });
        giftGroup = new THREE.Group();

        for (let i = 0; i < palette.length; i += 1) {
          const angle = (i / palette.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
          const radius = 3.2 + Math.random() * 1.45;
          const width = 0.72 + Math.random() * 0.5;
          const height = 0.56 + Math.random() * 0.38;
          const depth = 0.68 + Math.random() * 0.46;
          const colors = palette[i];
          const gift = new THREE.Group();

          const bodyMaterial = new THREE.MeshPhysicalMaterial({
            color: colors.hex,
            map: makeGiftPaperTexture(colors.body, colors.accent),
            roughness: 0.48,
            metalness: 0.08,
            clearcoat: 0.28,
            clearcoatRoughness: 0.48,
            emissive: colors.hex,
            emissiveIntensity: 0.035
          });
          const ribbonMaterial = new THREE.MeshPhysicalMaterial({
            color: colors.ribbon,
            roughness: 0.22,
            metalness: 0.72,
            clearcoat: 0.85,
            clearcoatRoughness: 0.16,
            emissive: colors.ribbon,
            emissiveIntensity: 0.16
          });

          const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28), shadowMaterial);
          shadow.rotation.x = -Math.PI / 2;
          shadow.scale.set(width * 0.76, depth * 0.76, 1);
          shadow.position.y = -0.025;
          gift.add(shadow);

          const body = new THREE.Mesh(
            new RoundedBoxGeometry(width, height, depth, 4, 0.075),
            bodyMaterial
          );
          body.position.y = height / 2;
          gift.add(body);

          const lid = new THREE.Mesh(
            new RoundedBoxGeometry(width * 1.07, height * 0.14, depth * 1.07, 3, 0.045),
            bodyMaterial
          );
          lid.position.y = height * 0.94;
          gift.add(lid);

          const ribbonLong = new THREE.Mesh(
            new RoundedBoxGeometry(width * 0.15, height + 0.04, depth + 0.035, 3, 0.025),
            ribbonMaterial
          );
          ribbonLong.position.y = height / 2;
          gift.add(ribbonLong);

          const ribbonCross = new THREE.Mesh(
            new RoundedBoxGeometry(width + 0.035, height + 0.04, depth * 0.15, 3, 0.025),
            ribbonMaterial
          );
          ribbonCross.position.y = height / 2;
          gift.add(ribbonCross);

          const bowLeft = new THREE.Mesh(
            new THREE.TorusGeometry(0.16, 0.038, 8, 28),
            ribbonMaterial
          );
          bowLeft.position.set(-0.09, height + 0.14, 0);
          bowLeft.rotation.set(0, 0, -0.58);
          gift.add(bowLeft);

          const bowRight = bowLeft.clone();
          bowRight.position.x = 0.09;
          bowRight.rotation.z = 0.58;
          gift.add(bowRight);

          const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), ribbonMaterial);
          knot.position.y = height + 0.14;
          knot.scale.set(1.15, 0.85, 0.9);
          gift.add(knot);

          const snowCap = new THREE.Mesh(
            new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            snowCoverMaterial
          );
          snowCap.scale.set(width * 0.45, 0.075 + Math.random() * 0.055, depth * 0.36);
          snowCap.position.set(
            (Math.random() - 0.5) * 0.08,
            height + 0.015,
            (Math.random() - 0.5) * 0.06
          );
          gift.add(snowCap);

          gift.position.set(
            Math.cos(angle) * radius,
            GROUND_Y + 0.045,
            Math.sin(angle) * radius
          );
          gift.rotation.y = Math.random() * Math.PI * 2;
          gift.scale.setScalar(0.84 + Math.random() * 0.24);
          giftGroup.add(gift);
        }

        worldPanGroup.add(giftGroup);
      }

      villageScene = createVillageScene({
        THREE,
        RoundedBoxGeometry,
        worldPanGroup,
        snowCoverMaterial,
        renderer,
        GROUND_Y,
        GLTFLoader
      });
      giftGroup = villageScene.giftGroup;
      const fireworksShow = createFireworksShow({
        THREE,
        scene,
        camera,
        mobile: IS_MOBILE_SCENE
      });
      let keepsakeOverlay = null;
      let keepsakeRevealTimer = 0;
      let keepsakeOpenedAt = 0;

      const keepsakeInspect = createKeepsakeInspect({
        THREE,
        GLTFLoader,
        mobile: IS_MOBILE_SCENE
      });
      let keepsakeLetterOpen = false;
      let keepsakePaperZoom = 1;
      let keepsakePaperTiltX = 0;
      let keepsakePaperTiltY = 0;

      function keepsakeCopy(keepsake) {
        if (keepsake.kind === "letter") {
          const letter = keepsakeInspect.letterFor(keepsake.index);
          return { title: "一封小信", hint: "拖动信封可以端详，点拆开后能把信拿近看。" };
        }
        if (keepsake.kind === "card") {
          return { title: "圣诞贺卡", hint: "拖动贺卡可以端详，打开后能把内页拿近看。" };
        }
        if (keepsake.kind === "namecard") {
          return { title: "祝福名片", hint: "拖动或双指缩放，把这张名片拿近看。" };
        }
        const dollNames = {
          teddy: "小熊玩偶",
          penguin: "企鹅玩偶",
          reindeer: "驯鹿玩偶",
          bunny: "兔子玩偶",
          snowbear: "雪熊玩偶",
          fox: "小狐狸玩偶"
        };
        return {
          title: dollNames[keepsake.doll] || "圣诞玩偶",
          hint: "拖动旋转，滚轮或双指可以把玩偶拿近端详。"
        };
      }

      function applyPaperTransform(overlay) {
        const paper = overlay.querySelector(".keepsake-paper");
        if (!paper) return;
        paper.style.transform = `rotateX(${keepsakePaperTiltX}deg) rotateY(${keepsakePaperTiltY}deg) scale(${keepsakePaperZoom})`;
      }

      function ensureKeepsakeOverlay() {
        if (keepsakeOverlay) return keepsakeOverlay;
        const style = document.createElement("style");
        style.id = "keepsake-style";
        style.textContent = `
          #keepsake-overlay {
            position: fixed; inset: 0; z-index: 40;
            display: grid; place-items: center;
            background: rgba(6, 8, 12, 0.72);
            backdrop-filter: blur(10px);
          }
          #keepsake-overlay[hidden] { display: none; }
          .keepsake-stage {
            width: min(560px, 94vw);
            color: #f4ead2;
            font-family: "Songti SC", "Noto Serif SC", Georgia, serif;
          }
          .keepsake-view {
            position: relative;
            height: min(52vh, 420px);
            border-radius: 18px;
            overflow: hidden;
            background:
              radial-gradient(circle at 50% 18%, rgba(255, 214, 140, 0.16), transparent 42%),
              linear-gradient(180deg, #1a1410, #0c1014 70%);
            box-shadow: 0 24px 50px rgba(0,0,0,0.42);
            touch-action: none;
          }
          .keepsake-canvas { width: 100%; height: 100%; display: block; }
          .keepsake-paper-wrap {
            position: absolute; inset: 0; z-index: 2;
            display: grid; place-items: center;
            perspective: 900px;
            padding: 18px;
            background: linear-gradient(180deg, #1a1410, #0c1014 70%);
          }
          .keepsake-paper-wrap[hidden] { display: none; }
          .keepsake-paper {
            width: min(340px, 78vw);
            min-height: 250px;
            padding: 28px 26px 22px;
            color: #4a3118;
            background-size: cover;
            box-shadow: 0 18px 36px rgba(0,0,0,0.28);
            transform-origin: center center;
            cursor: grab;
            user-select: none;
          }
          .keepsake-paper h2 {
            margin: 0 0 10px;
            font-size: 22px;
            font-weight: 600;
            font-family: "KaiTi", "STKaiti", "Kaiti SC", serif;
          }
          .keepsake-paper p {
            margin: 0 0 10px;
            line-height: 1.85;
            white-space: pre-wrap;
            font-family: "KaiTi", "STKaiti", "Kaiti SC", serif;
            font-size: 17px;
          }
          .keepsake-paper .sign { text-align: right; margin-top: 16px; }
          .keepsake-hint {
            margin: 12px 4px 0;
            color: rgba(244, 234, 210, 0.78);
            font-size: 14px;
            text-align: center;
          }
          .keepsake-actions {
            display: flex; gap: 10px; margin-top: 12px;
          }
          .keepsake-actions button {
            flex: 1; border: 1px solid #d4af37;
            background: #8f1d1d; color: #f8e7b0; padding: 10px 12px;
            border-radius: 8px; cursor: pointer;
          }
          .keepsake-actions button.secondary {
            background: transparent; color: #f4ead2;
          }
        `;
        document.head.appendChild(style);
        const overlay = document.createElement("div");
        overlay.id = "keepsake-overlay";
        overlay.hidden = true;
        overlay.innerHTML = `
          <div class="keepsake-stage">
            <div class="keepsake-view">
              <div class="keepsake-paper-wrap" hidden>
                <article class="keepsake-paper"></article>
              </div>
            </div>
            <p class="keepsake-hint"></p>
            <div class="keepsake-actions">
              <button type="button" class="keepsake-open">拆开</button>
              <button type="button" class="secondary keepsake-close">收好这份礼物</button>
            </div>
          </div>
        `;
        overlay.addEventListener("click", (event) => {
          if (event.target === overlay) closeKeepsakeOverlay();
        });
        overlay.querySelector(".keepsake-close").addEventListener("click", closeKeepsakeOverlay);
        overlay.querySelector(".keepsake-open").addEventListener("click", () => {
          const keepsake = villageScene?.openedKeepsake();
          if (keepsake) revealKeepsakePaper(overlay, keepsake);
        });
        const paper = overlay.querySelector(".keepsake-paper");
        let paperDrag = null;
        paper.addEventListener("pointerdown", (event) => {
          paperDrag = { x: event.clientX, y: event.clientY };
          paper.setPointerCapture(event.pointerId);
        });
        paper.addEventListener("pointermove", (event) => {
          if (!paperDrag) return;
          keepsakePaperTiltY = Math.max(-18, Math.min(18, keepsakePaperTiltY + (event.clientX - paperDrag.x) * 0.18));
          keepsakePaperTiltX = Math.max(-14, Math.min(14, keepsakePaperTiltX - (event.clientY - paperDrag.y) * 0.16));
          paperDrag = { x: event.clientX, y: event.clientY };
          applyPaperTransform(overlay);
        });
        paper.addEventListener("pointerup", () => {
          paperDrag = null;
        });
        paper.addEventListener(
          "wheel",
          (event) => {
            event.preventDefault();
            keepsakePaperZoom = Math.max(0.82, Math.min(1.7, keepsakePaperZoom - event.deltaY * 0.0014));
            applyPaperTransform(overlay);
          },
          { passive: false }
        );
        let paperPinch = 0;
        paper.addEventListener("touchstart", (event) => {
          if (event.touches.length === 2) {
            paperPinch = Math.hypot(
              event.touches[0].clientX - event.touches[1].clientX,
              event.touches[0].clientY - event.touches[1].clientY
            );
          }
        });
        paper.addEventListener("touchmove", (event) => {
          if (event.touches.length !== 2 || !paperPinch) return;
          const now = Math.hypot(
            event.touches[0].clientX - event.touches[1].clientX,
            event.touches[0].clientY - event.touches[1].clientY
          );
          keepsakePaperZoom = Math.max(0.82, Math.min(1.7, keepsakePaperZoom * (now / paperPinch)));
          paperPinch = now;
          applyPaperTransform(overlay);
        });
        document.body.appendChild(overlay);
        keepsakeOverlay = overlay;
        window.addEventListener("resize", () => {
          keepsakeInspect.resize(overlay.querySelector(".keepsake-view"));
        });
        return overlay;
      }

      function closeKeepsakeOverlay() {
        window.clearTimeout(keepsakeRevealTimer);
        villageScene?.closeKeepsakes();
        keepsakeInspect.hide();
        keepsakeLetterOpen = false;
        if (keepsakeOverlay) keepsakeOverlay.hidden = true;
      }

      function fillPaper(overlay, keepsake) {
        const paper = overlay.querySelector(".keepsake-paper");
        paper.style.backgroundImage = `url("${keepsakeInspect.paperStyle()}")`;
        if (keepsake.kind === "letter") {
          const letter = keepsakeInspect.letterFor(keepsake.index);
          paper.innerHTML = `
            <h2>${letter.to}</h2>
            <p>${letter.greeting}</p>
            <p>${letter.body}</p>
            <p>${letter.close}</p>
            <p class="sign">${letter.sign}</p>
          `;
          return;
        }
        if (keepsake.kind === "card") {
          const card = keepsakeInspect.cardFor(keepsake.index);
          paper.innerHTML = `
            <h2>${card.title}</h2>
            <p>${card.front}</p>
            <p>${card.inside}</p>
          `;
          return;
        }
        const card = keepsakeInspect.namecardFor(keepsake.index);
        paper.innerHTML = `
          <h2>${card.name}</h2>
          <p>${card.line}</p>
          <p>${card.note}</p>
        `;
      }

      function revealKeepsakePaper(overlay, keepsake) {
        keepsakeLetterOpen = true;
        keepsakePaperZoom = 1;
        keepsakePaperTiltX = 0;
        keepsakePaperTiltY = 0;
        fillPaper(overlay, keepsake);
        overlay.querySelector(".keepsake-paper-wrap").hidden = false;
        overlay.querySelector(".keepsake-open").hidden = true;
        overlay.querySelector(".keepsake-hint").textContent = "拖动纸页可以端详，滚轮或双指能放大缩小。";
        applyPaperTransform(overlay);
        if (keepsake.kind !== "namecard") keepsakeInspect.hide();
      }

      async function showKeepsakeOverlay(keepsake) {
        const overlay = ensureKeepsakeOverlay();
        const copy = keepsakeCopy(keepsake);
        const view = overlay.querySelector(".keepsake-view");
        overlay.querySelector(".keepsake-paper-wrap").hidden = true;
        overlay.querySelector(".keepsake-hint").textContent = copy.hint;
        overlay.querySelector(".keepsake-open").hidden = keepsake.kind === "doll";
        overlay.querySelector(".keepsake-open").textContent =
          keepsake.kind === "letter" ? "拆开信封" : keepsake.kind === "card" ? "打开贺卡" : "拿近看";
        overlay.hidden = false;
        keepsakeOpenedAt = performance.now();
        keepsakeLetterOpen = false;
        try {
          if (keepsake.kind === "doll") await keepsakeInspect.showDoll(view, keepsake.doll);
          else if (keepsake.kind === "letter") await keepsakeInspect.showEnvelope(view);
          else if (keepsake.kind === "card") await keepsakeInspect.showCard(view);
          else revealKeepsakePaper(overlay, keepsake);
        } catch (error) {
          console.warn("Keepsake model failed", error);
          revealKeepsakePaper(overlay, keepsake);
        }
      }

      function tryOpenKeepsake(clientX, clientY) {
        if (!villageScene || photoScatterAmount() < 0.72) return false;
        const gift = villageScene.findGiftAtPoint(
          clientX,
          clientY,
          camera,
          window.innerWidth,
          window.innerHeight
        );
        if (!gift) return false;
        const keepsake = villageScene.openKeepsake(gift.userData.keepsake.index);
        window.clearTimeout(keepsakeRevealTimer);
        keepsakeRevealTimer = window.setTimeout(() => showKeepsakeOverlay(keepsake), 280);
        return true;
      }


      function blackbodyStarColor(tempK) {
        const t = tempK / 100;
        let r;
        let g;
        let b;
        if (t <= 66) {
          r = 255;
          g = 99.4708025861 * Math.log(t) - 161.1195681661;
          b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
        } else {
          r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
          g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
          b = 255;
        }
        return [
          THREE.MathUtils.clamp(r, 0, 255) / 255,
          THREE.MathUtils.clamp(g, 0, 255) / 255,
          THREE.MathUtils.clamp(b, 0, 255) / 255
        ];
      }

      function randomStarTemperature() {
        const roll = Math.random();
        if (roll < 0.004) return 18000 + Math.random() * 12000;
        if (roll < 0.03) return 9800 + Math.random() * 7000;
        if (roll < 0.12) return 7400 + Math.random() * 2200;
        if (roll < 0.28) return 5900 + Math.random() * 1400;
        if (roll < 0.52) return 4600 + Math.random() * 1200;
        if (roll < 0.78) return 3600 + Math.random() * 900;
        return 2700 + Math.random() * 800;
      }

      function createNightEnvironment() {
        const skyGeometry = new THREE.SphereGeometry(58, 48, 28);
        const skyMaterial = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: {
            uMoonDir: { value: moonDirection.clone() },
            uTime: { value: 0 }
          },
          vertexShader: `
            varying vec3 vWorld;
            void main() {
              vec4 world = modelMatrix * vec4(position, 1.0);
              vWorld = world.xyz;
              gl_Position = projectionMatrix * viewMatrix * world;
            }
          `,
          fragmentShader: `
            uniform vec3 uMoonDir;
            uniform float uTime;
            varying vec3 vWorld;

            float hash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }
            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              float a = hash(i);
              float b = hash(i + vec2(1.0, 0.0));
              float c = hash(i + vec2(0.0, 1.0));
              float d = hash(i + vec2(1.0, 1.0));
              vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
            }
            float fbm(vec2 p) {
              float value = 0.0;
              float amp = 0.5;
              for (int i = 0; i < 5; i++) {
                value += amp * noise(p);
                p = p * 2.07 + vec2(17.1, 9.2);
                amp *= 0.5;
              }
              return value;
            }

            void main() {
              vec3 dir = normalize(vWorld);
              float h = clamp(dir.y, -0.18, 1.0);
              float zenith = pow(max(h, 0.0), 0.68);
              vec3 zenithColor = vec3(0.006, 0.012, 0.036);
              vec3 midColor = vec3(0.022, 0.044, 0.10);
              vec3 horizonColor = vec3(0.048, 0.078, 0.14);
              vec3 groundColor = vec3(0.02, 0.03, 0.05);
              vec3 color = mix(horizonColor, midColor, smoothstep(0.0, 0.38, h));
              color = mix(color, zenithColor, zenith);
              color = mix(groundColor, color, smoothstep(-0.14, 0.06, h));

              float horizonGlow = pow(1.0 - abs(h), 5.5) * smoothstep(-0.08, 0.18, h);
              color += vec3(0.08, 0.11, 0.18) * horizonGlow * 0.55;
              float airglow = pow(max(h, 0.0), 1.8) * 0.035;
              color += vec3(0.04, 0.08, 0.12) * airglow;

              vec3 galacticPole = normalize(vec3(0.88, 0.22, 0.16));
              float band = abs(dot(dir, galacticPole));
              float envelope = exp(-band * band / 0.032);
              vec3 tangent = normalize(cross(galacticPole, vec3(0.0, 1.0, 0.0)));
              vec3 bitangent = normalize(cross(galacticPole, tangent));
              vec2 mwUv = vec2(dot(dir, tangent), dot(dir, bitangent)) * 3.4;
              float clouds = fbm(mwUv + vec2(uTime * 0.004, 0.0));
              float dust = fbm(mwUv * 1.7 + 8.4);
              float lanes = smoothstep(0.42, 0.72, dust);
              float core = pow(max(dot(dir, normalize(vec3(-0.22, 0.38, -0.90))), 0.0), 5.0);
              float milky = envelope * (0.18 + clouds * 0.55) * (1.0 - lanes * 0.62);
              milky += envelope * core * 0.22;
              vec3 milkyColor = mix(vec3(0.42, 0.52, 0.78), vec3(0.78, 0.70, 0.58), clouds);
              color += milkyColor * milky * 0.46 * smoothstep(-0.02, 0.18, h);

              float moonCos = max(dot(dir, normalize(uMoonDir)), 0.0);
              float aureole = pow(moonCos, 36.0) * 0.12 + pow(moonCos, 110.0) * 0.22;
              color += vec3(0.52, 0.64, 0.86) * aureole;
              gl_FragColor = vec4(color, 1.0);
            }
          `
        });
        const sky = new THREE.Mesh(skyGeometry, skyMaterial);
        sky.name = "nightSky";
        worldPanGroup.add(sky);

        const starCount = 3400;
        const starPositions = new Float32Array(starCount * 3);
        const starSizes = new Float32Array(starCount);
        const starPhases = new Float32Array(starCount);
        const starTwinkle = new Float32Array(starCount);
        const starColors = new Float32Array(starCount * 3);
        const starSpikes = new Float32Array(starCount);
        for (let i = 0; i < starCount; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(THREE.MathUtils.lerp(0.02, 0.96, Math.random()));
          const radius = 47 + Math.random() * 7;
          starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
          starPositions[i * 3 + 1] = Math.cos(phi) * radius * 0.78 + 5.4;
          starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
          const magnitude = Math.pow(Math.random(), 1.65);
          const bright = magnitude > 0.92;
          starSizes[i] = bright ? 2.8 + Math.random() * 2.1 : 0.62 + magnitude * 1.95;
          starPhases[i] = Math.random() * Math.PI * 2;
          starTwinkle[i] = 0.35 + Math.random() * 1.4;
          starSpikes[i] = bright ? 1 : 0;
          const rgb = blackbodyStarColor(randomStarTemperature());
          const luma = bright ? 1.15 : 0.55 + magnitude * 0.55;
          starColors[i * 3] = rgb[0] * luma;
          starColors[i * 3 + 1] = rgb[1] * luma;
          starColors[i * 3 + 2] = rgb[2] * luma;
        }
        const starGeometry = new THREE.BufferGeometry();
        starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
        starGeometry.setAttribute("aSize", new THREE.BufferAttribute(starSizes, 1));
        starGeometry.setAttribute("aPhase", new THREE.BufferAttribute(starPhases, 1));
        starGeometry.setAttribute("aTwinkle", new THREE.BufferAttribute(starTwinkle, 1));
        starGeometry.setAttribute("aColor", new THREE.BufferAttribute(starColors, 3));
        starGeometry.setAttribute("aSpike", new THREE.BufferAttribute(starSpikes, 1));
        const starMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
            uTime: { value: 0 }
          },
          vertexShader: `
            attribute float aSize;
            attribute float aPhase;
            attribute float aTwinkle;
            attribute vec3 aColor;
            attribute float aSpike;
            uniform float uDpr;
            uniform float uTime;
            varying vec3 vColor;
            varying float vAlpha;
            varying float vSpike;
            void main() {
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              float twinkle = 0.58 + 0.42 * sin(uTime * (1.15 + aTwinkle * 2.1) + aPhase);
              gl_PointSize = aSize * uDpr * (168.0 / max(12.0, -mvPosition.z)) * (0.86 + 0.14 * twinkle);
              gl_Position = projectionMatrix * mvPosition;
              vColor = aColor;
              vAlpha = twinkle;
              vSpike = aSpike;
            }
          `,
          fragmentShader: `
            varying vec3 vColor;
            varying float vAlpha;
            varying float vSpike;
            void main() {
              vec2 uv = gl_PointCoord - vec2(0.5);
              float d = length(uv);
              float core = smoothstep(0.5, 0.06, d);
              float spike = 0.0;
              if (vSpike > 0.5) {
                spike = max(
                  smoothstep(0.08, 0.0, abs(uv.x)) * smoothstep(0.5, 0.0, abs(uv.y)),
                  smoothstep(0.08, 0.0, abs(uv.y)) * smoothstep(0.5, 0.0, abs(uv.x))
                ) * 0.55;
              }
              float alpha = max(core, spike) * vAlpha;
              if (alpha < 0.02) discard;
              gl_FragColor = vec4(vColor, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        });
        const starField = new THREE.Points(starGeometry, starMaterial);
        starField.frustumCulled = false;
        worldPanGroup.add(starField);

        const moonMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uLightDir: { value: new THREE.Vector3(-0.35, 0.28, 0.89).normalize() }
          },
          vertexShader: `
            varying vec3 vNormal;
            varying vec3 vObj;
            void main() {
              vNormal = normalize(normalMatrix * normal);
              vObj = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uLightDir;
            varying vec3 vNormal;
            varying vec3 vObj;
            float hash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }
            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              float a = hash(i);
              float b = hash(i + vec2(1.0, 0.0));
              float c = hash(i + vec2(0.0, 1.0));
              float d = hash(i + vec2(1.0, 1.0));
              vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
            }
            void main() {
              float craters = noise(vObj.xy * 7.5) * 0.55 + noise(vObj.yz * 13.0) * 0.3 + noise(vObj.zx * 21.0) * 0.15;
              float maria = smoothstep(0.42, 0.7, noise(vObj.xy * 3.2 + 2.4));
              float lambert = 0.38 + 0.62 * max(dot(normalize(vNormal), normalize(uLightDir)), 0.0);
              vec3 albedo = mix(vec3(0.78, 0.82, 0.90), vec3(0.52, 0.56, 0.64), maria * 0.55);
              albedo *= 0.82 + craters * 0.28;
              gl_FragColor = vec4(albedo * lambert, 1.0);
            }
          `
        });
        const moon = new THREE.Mesh(new THREE.SphereGeometry(1.28, 36, 24), moonMaterial);
        moon.position.set(MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z);
        worldPanGroup.add(moon);
        const moonGlow = new THREE.Mesh(
          new THREE.SphereGeometry(1.78, 20, 14),
          new THREE.MeshBasicMaterial({
            color: 0xb9d4ff,
            transparent: true,
            opacity: 0.07,
            depthWrite: false
          })
        );
        moonGlow.position.copy(moon.position);
        worldPanGroup.add(moonGlow);

        nightSkySystem = {
          update(elapsed) {
            skyMaterial.uniforms.uTime.value = elapsed;
            starMaterial.uniforms.uTime.value = elapsed;
          },
          setDpr(dpr) {
            starMaterial.uniforms.uDpr.value = dpr;
          }
        };

        const hillMaterial = new THREE.MeshStandardMaterial({
          color: 0xc5d5e2,
          roughness: 0.94,
          metalness: 0,
          emissive: 0x1a2a38,
          emissiveIntensity: 0.06
        });
        const hillShade = new THREE.MeshStandardMaterial({
          color: 0x7f96a8,
          roughness: 0.97,
          metalness: 0
        });
        for (let i = 0; i < 9; i += 1) {
          const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), i % 2 ? hillMaterial : hillShade);
          const angle = -1.15 + i * 0.28;
          hill.position.set(Math.sin(angle) * 24, -0.85, -18.5 - (i % 3) * 1.6);
          hill.scale.set(6.2 + (i % 3) * 0.8, 1.7 + (i % 2) * 0.55, 3.8);
          hill.receiveShadow = true;
          worldPanGroup.add(hill);
        }

      }

      createNightEnvironment();

      function createTreeLightRays({
        treePositions,
        particleLumas,
        count,
        bottomY,
        topY,
        baseRadius
      }) {
        const binCount = 24;
        const height = Math.max(0.001, topY - bottomY);
        const radiusSamples = Array.from({ length: binCount }, () => []);
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          const y = treePositions[i3 + 1];
          if (y < bottomY || y > topY) continue;
          if (particleLumas && particleLumas[i] < 0.12) continue;
          const bin = THREE.MathUtils.clamp(
            Math.floor(((y - bottomY) / height) * binCount),
            0,
            binCount - 1
          );
          radiusSamples[bin].push(
            Math.hypot(treePositions[i3], treePositions[i3 + 2])
          );
        }

        let envelope = radiusSamples.map((samples, bin) => {
          if (!samples.length) {
            const falloff = 1 - bin / Math.max(1, binCount - 1);
            return Math.max(0.1, baseRadius * falloff);
          }
          samples.sort((a, b) => a - b);
          return samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.78))];
        });
        for (let pass = 0; pass < 2; pass += 1) {
          envelope = envelope.map((value, index, source) => {
            const previous = source[Math.max(0, index - 1)];
            const next = source[Math.min(source.length - 1, index + 1)];
            return (previous + value * 2 + next) * 0.25;
          });
        }

        function radiusAt(t) {
          const scaled = THREE.MathUtils.clamp(t, 0, 1) * (binCount - 1);
          const low = Math.floor(scaled);
          const high = Math.min(binCount - 1, low + 1);
          const mix = scaled - low;
          return THREE.MathUtils.lerp(envelope[low], envelope[high], mix);
        }

        const rayConfigs = [
          { color: 0xffe1a0, opacity: 0.11, startT: 0.14, span: 0.14 },
          { color: 0xd4af37, opacity: 0.12, startT: 0.23, span: 0.17 },
          { color: 0xf1cf7a, opacity: 0.095, startT: 0.33, span: 0.12 },
          { color: 0x7b1e1e, opacity: 0.088, startT: 0.43, span: 0.16 },
          { color: 0x236b4d, opacity: 0.082, startT: 0.53, span: 0.13 },
          { color: 0xffe9bd, opacity: 0.105, startT: 0.63, span: 0.15 },
          { color: 0xe8bd5e, opacity: 0.115, startT: 0.72, span: 0.11 },
          { color: 0xf7d98d, opacity: 0.1, startT: 0.8, span: 0.09 }
        ];
        const geometry = new THREE.CylinderGeometry(0.03, 0.14, 1, 18, 1, true);
        geometry.translate(0, 0.5, 0);
        treeLightRayGroup = new THREE.Group();
        treeLightRayGroup.name = "treeLightRays";

        for (let i = 0; i < rayConfigs.length; i += 1) {
          const ray = rayConfigs[i];
          const material = new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uColor: { value: new THREE.Color(ray.color) },
              uPhase: { value: i * 1.37 },
              uOpacity: { value: ray.opacity }
            },
            vertexShader: `
              varying vec2 vUv;
              varying vec3 vViewNormal;
              varying vec3 vViewDirection;

              void main() {
                vUv = uv;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vViewNormal = normalize(normalMatrix * normal);
                vViewDirection = normalize(-mvPosition.xyz);
                gl_Position = projectionMatrix * mvPosition;
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform vec3 uColor;
              uniform float uPhase;
              uniform float uOpacity;
              varying vec2 vUv;
              varying vec3 vViewNormal;
              varying vec3 vViewDirection;

              void main() {
                float verticalFade = smoothstep(0.0, 0.08, vUv.y) *
                  (1.0 - smoothstep(0.48, 1.0, vUv.y));
                float rim = pow(
                  1.0 - abs(dot(normalize(vViewNormal), normalize(vViewDirection))),
                  1.8
                );
                float shimmer = 0.86 + 0.14 * sin(uTime * 0.72 + uPhase);
                float alpha = uOpacity * verticalFade * (0.32 + rim * 0.68) * shimmer;
                if (alpha < 0.0025) discard;
                gl_FragColor = vec4(uColor * 1.35, alpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false
          });

          const angle = i * 2.399963 + 0.35;
          const startT = ray.startT;
          const endT = Math.min(0.94, startT + ray.span);
          const startY = THREE.MathUtils.lerp(bottomY, topY, startT);
          const endY = THREE.MathUtils.lerp(bottomY, topY, endT);
          const startRadius = Math.max(0.08, radiusAt(startT) * 0.82);
          const endRadius = Math.max(0.05, radiusAt(endT) * 0.62);
          const start = new THREE.Vector3(
            Math.cos(angle) * startRadius,
            startY,
            Math.sin(angle) * startRadius
          );
          const end = new THREE.Vector3(
            Math.cos(angle) * endRadius,
            endY,
            Math.sin(angle) * endRadius
          );
          const direction = end.clone().sub(start);
          const rayLength = Math.max(0.1, direction.length());
          const beam = new THREE.Mesh(geometry, material);
          beam.position.copy(start);
          beam.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            direction.normalize()
          );
          const widthScale = 1.0 + (i % 3) * 0.12;
          beam.scale.set(widthScale, rayLength, widthScale);
          beam.userData.startY = startY;
          beam.userData.endY = endY;
          beam.userData.startRadius = startRadius;
          beam.userData.endRadius = endRadius;
          treeLightRayGroup.add(beam);
          treeLightRayMaterials.push(material);
        }

        // 光束放在树内部，随树一起自动旋转和平移。
        treeRotator.add(treeLightRayGroup);
      }

      function createSeededRandom(initialSeed) {
        let state = initialSeed >>> 0;
        return function random() {
          state = (state + 0x6d2b79f5) >>> 0;
          let value = state;
          value = Math.imul(value ^ (value >>> 15), value | 1);
          value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
          return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
      }

      function loadImageSource(source) {
        return new Promise((resolve, reject) => {
          const image = new Image();
          image.decoding = "async";
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error(`无法读取 ${source}`));
          image.src = source;
        });
      }

      function srgbChannelToLinear(channel) {
        const value = channel / 255;
        return value <= 0.04045
          ? value / 12.92
          : Math.pow((value + 0.055) / 1.055, 2.4);
      }

      async function sampleTreeSourceImage(source) {
        const image = await loadImageSource(source);
        const sourceWidth = image.naturalWidth || image.width;
        const sourceHeight = image.naturalHeight || image.height;
        if (!sourceWidth || !sourceHeight) throw new Error("树照片尺寸无效");

        const scale = Math.min(
          1,
          TREE_SOURCE_MAX_EDGE / Math.max(sourceWidth, sourceHeight)
        );
        const width = Math.max(1, Math.round(sourceWidth * scale));
        const height = Math.max(1, Math.round(sourceHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        const pixelCount = width * height;
        const lumas = new Float32Array(pixelCount);

        for (let index = 0; index < pixelCount; index += 1) {
          const offset = index * 4;
          lumas[index] =
            (pixels[offset] * 0.2126 +
              pixels[offset + 1] * 0.7152 +
              pixels[offset + 2] * 0.0722) /
            255;
        }

        const validIndices = [];
        const cumulativeWeights = [];
        let totalWeight = 0;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const index = y * width + x;
            const luma = lumas[index];
            if (luma < TREE_SOURCE_LUMA_THRESHOLD) continue;

            const left = lumas[y * width + Math.max(0, x - 1)];
            const right = lumas[y * width + Math.min(width - 1, x + 1)];
            const up = lumas[Math.max(0, y - 1) * width + x];
            const down = lumas[Math.min(height - 1, y + 1) * width + x];
            const edgeStrength = Math.min(
              1,
              Math.hypot(right - left, down - up) * 2.4
            );
            const weight =
              Math.pow(luma, TREE_SOURCE_GAMMA) *
              (1 + TREE_SOURCE_EDGE_BOOST * edgeStrength);
            if (weight <= 0) continue;

            totalWeight += weight;
            validIndices.push(index);
            cumulativeWeights.push(totalWeight);
          }
        }

        if (!validIndices.length || totalWeight <= 0) {
          throw new Error("树照片中没有足够的有效粒子采样区域");
        }

        const count = PHOTO_TREE_SAMPLE_COUNT;
        const treePositions = new Float32Array(count * 3);
        const scatterPositions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const particleLumas = new Float32Array(count);
        const seeds = new Float32Array(count);
        const random = createSeededRandom(0x5eedc0de);

        function pickWeightedPixel() {
          const target = random() * totalWeight;
          let low = 0;
          let high = cumulativeWeights.length - 1;
          while (low < high) {
            const middle = (low + high) >>> 1;
            if (cumulativeWeights[middle] < target) low = middle + 1;
            else high = middle;
          }
          return validIndices[low];
        }

        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          const pixelIndex = pickWeightedPixel();
          const pixelX = pixelIndex % width;
          const pixelY = Math.floor(pixelIndex / width);
          const jitterX = pixelX + random() - 0.5;
          const jitterY = pixelY + random() - 0.5;
          const photoX = (jitterX / Math.max(1, width - 1)) * 2 - 1;
          const photoY = 1 - (jitterY / Math.max(1, height - 1)) * 2;
          const luma = lumas[pixelIndex];
          const treeX = photoX * 2.2;
          const treeY = photoY * 3.0;
          const treeZ = (luma - 0.5) * PHOTO_TREE_DEPTH_SCALE;
          treePositions[i3] = treeX;
          treePositions[i3 + 1] = treeY;
          treePositions[i3 + 2] = treeZ;

          // 球面均匀采样散开方向，确保粒子在 X/Y/Z 三个方向都有体积。
          const scatterAzimuth = random() * Math.PI * 2;
          const scatterCosPolar = random() * 2 - 1;
          const scatterSinPolar = Math.sqrt(
            Math.max(0, 1 - scatterCosPolar * scatterCosPolar)
          );
          const directionX = scatterSinPolar * Math.cos(scatterAzimuth);
          const directionY = scatterCosPolar;
          const directionZ = scatterSinPolar * Math.sin(scatterAzimuth);

          // 亮部是树的主体，散开距离短；暗部轮廓和边缘向外散得更远。
          const scatterDistance =
            THREE.MathUtils.lerp(7.0, 1.5, Math.pow(luma, 0.55)) *
            (0.6 + random() * 0.8);
          const tangent =
            Math.abs(directionZ) < 0.92
              ? {
                  x: -directionY,
                  y: directionX,
                  z: 0
                }
              : {
                  x: 0,
                  y: -directionZ,
                  z: directionY
                };
          const tangentLength = Math.max(
            0.0001,
            Math.hypot(tangent.x, tangent.y, tangent.z)
          );
          const tangentOffset = (random() * 2 - 1) * 0.5;
          scatterPositions[i3] =
            treeX + directionX * scatterDistance + (tangent.x / tangentLength) * tangentOffset;
          scatterPositions[i3 + 1] =
            treeY + directionY * scatterDistance + (tangent.y / tangentLength) * tangentOffset;
          scatterPositions[i3 + 2] =
            treeZ + directionZ * scatterDistance + (tangent.z / tangentLength) * tangentOffset;

          const colorOffset = pixelIndex * 4;
          colors[i3] = srgbChannelToLinear(pixels[colorOffset]);
          colors[i3 + 1] = srgbChannelToLinear(pixels[colorOffset + 1]);
          colors[i3 + 2] = srgbChannelToLinear(pixels[colorOffset + 2]);
          particleLumas[i] = luma;
          seeds[i] = random();
        }

        return {
          count,
          treePositions,
          scatterPositions,
          colors,
          particleLumas,
          seeds,
          sourceWidth,
          sourceHeight,
          sampleWidth: width,
          sampleHeight: height,
          validPixelRatio: validIndices.length / pixelCount
        };
      }

      async function loadPhotoTreeSample() {
        const search = new URLSearchParams(location.search);
        if (USE_PROCEDURAL_TREE || search.get("fallbacktree") === "1") {
          return null;
        }
        const embeddedSource =
          typeof window.__TREE_SOURCE_DATA__ === "string" &&
          window.__TREE_SOURCE_DATA__.startsWith("data:image/")
            ? window.__TREE_SOURCE_DATA__
            : null;
        const sources = search.get("treesource") === "embedded"
          ? []
          : [TREE_SOURCE_FILE];
        if (embeddedSource) sources.push(embeddedSource);

        for (const source of sources) {
          try {
            return await sampleTreeSourceImage(source);
          } catch (error) {
            // file:// 下同目录图片可能污染 Canvas，继续尝试内嵌的 tree-source 副本。
          }
        }
        return null;
      }

      setLoaderStatus("正在读取树照片…");
      await nextFrame();

      const photoTreeSample = await loadPhotoTreeSample();
      const usingPhotoParticles = Boolean(photoTreeSample);
      if (!usingPhotoParticles) {
        showToast("树照片未载入，已使用默认粒子树。", { duration: 5000 });
      }
      const activeParticleCount = usingPhotoParticles
        ? photoTreeSample.count
        : PARTICLE_COUNT;
      let treePositions;
      let nebulaPositions;
      let formationPositions;
      let particleColors;
      let particleLumas;
      let particleSeeds;
      if (usingPhotoParticles) {
        treePositions = photoTreeSample.treePositions;
        nebulaPositions = photoTreeSample.scatterPositions;
        formationPositions = photoTreeSample.treePositions;
        particleColors = photoTreeSample.colors;
        particleLumas = photoTreeSample.particleLumas;
        particleSeeds = photoTreeSample.seeds;
      } else {
        treePositions = new Float32Array(PARTICLE_COUNT * 3);
        nebulaPositions = new Float32Array(PARTICLE_COUNT * 3);
        formationPositions = new Float32Array(PARTICLE_COUNT * 3);
        particleColors = new Float32Array(PARTICLE_COUNT * 3);
        particleLumas = new Float32Array(PARTICLE_COUNT);
        particleLumas.fill(0.5);
        particleSeeds = new Float32Array(PARTICLE_COUNT);
      }
      const green = new THREE.Color(0x0b3d2e);
      const greenLight = new THREE.Color(0x1e624a);
      const gold = new THREE.Color(0xd4af37);
      const goldSoft = new THREE.Color(0xefdfaa);
      const crimson = new THREE.Color(0x7b1e1e);
      const iceBlue = new THREE.Color(0x8fd8ff);
      const rose = new THREE.Color(0xff7894);
      const violet = new THREE.Color(0xbba5ff);
      const color = new THREE.Color();
      const tau = Math.PI * 2;

      if (!usingPhotoParticles) {
        for (let i = 0; i < PARTICLE_COUNT; i += 1) {
          const i3 = i * 3;
          const seed = Math.random();
          particleSeeds[i] = seed;

          // 高度按轻微偏下的分布采样，让树底看起来更丰满。
          const t = Math.pow(Math.random(), 0.86);
          const y = TREE_HEIGHT * 0.52 - t * TREE_HEIGHT;
          const strand = i % 3;
          const spiral = i % 4 !== 0;
          const wave = 0.9 + Math.sin(t * 18 + strand * 2.1) * 0.1;
          const outerRadius = Math.pow(t, 0.9) * TREE_RADIUS * wave;
          const radiusScale = spiral
            ? 0.94 + Math.random() * 0.12
            : 0.55 + Math.random() * 0.48;
          const angle = spiral
            ? t * tau * 8.2 + strand * (tau / 3) + (Math.random() - 0.5) * 0.07
            : Math.random() * tau;
          const radius = outerRadius * radiusScale;

          treePositions[i3] = Math.cos(angle) * radius + (Math.random() - 0.5) * 0.035;
          treePositions[i3 + 1] = y + (Math.random() - 0.5) * 0.04;
          treePositions[i3 + 2] = Math.sin(angle) * radius + (Math.random() - 0.5) * 0.035;

          const phi = Math.acos(2 * Math.random() - 1);
          const theta = Math.random() * tau + (Math.random() - 0.5) * 0.4;
          const nebulaRadius = 2.2 + Math.pow(Math.random(), 0.55) * 5.2;
          nebulaPositions[i3] = Math.sin(phi) * Math.cos(theta) * nebulaRadius;
          nebulaPositions[i3 + 1] = Math.cos(phi) * nebulaRadius * 0.68;
          nebulaPositions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * nebulaRadius;

          // 流星散开的星芒先在树上方形成一条旋转光带，再被 uAssembly 收束进树形。
          const ribbonT = Math.random();
          const ribbonAngle =
            ribbonT * Math.PI * 2 * 4.4 +
            strand * (Math.PI * 2 / 3) +
            seed * 0.9;
          const ribbonRadius = 2.8 + Math.pow(seed, 0.7) * 5.8;
          formationPositions[i3] =
            Math.cos(ribbonAngle) * ribbonRadius + (ribbonT - 0.5) * 2.4;
          formationPositions[i3 + 1] = 1.1 + ribbonT * 5.2 + Math.sin(ribbonAngle * 1.7) * 0.55;
          formationPositions[i3 + 2] = Math.sin(ribbonAngle) * ribbonRadius - 1.2;

          const colorRoll = Math.random();
          if (colorRoll < 0.42) {
            color.copy(gold).lerp(goldSoft, Math.random() * 0.75);
          } else if (colorRoll < 0.72) {
            color.set(0xfff1c8).lerp(goldSoft, Math.random() * 0.45);
          } else if (colorRoll < 0.86) {
            color.copy(crimson).lerp(rose, Math.random() * 0.55);
          } else if (colorRoll < 0.94) {
            color.copy(greenLight).lerp(gold, Math.random() * 0.4);
          } else {
            color.copy(iceBlue).lerp(goldSoft, Math.random() * 0.35);
          }

          const brightness = 0.92 + Math.random() * 0.7;
          particleColors[i3] = color.r * brightness;
          particleColors[i3 + 1] = color.g * brightness;
          particleColors[i3 + 2] = color.b * brightness;
        }
      }

      createTreeLightRays({
        treePositions,
        particleLumas,
        count: activeParticleCount,
        bottomY: usingPhotoParticles ? -3 : TREE_BOTTOM_LOCAL,
        topY: usingPhotoParticles ? 3 : TREE_BOTTOM_LOCAL + TREE_HEIGHT,
        baseRadius: usingPhotoParticles ? 2.2 : TREE_RADIUS
      });

      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute("position", new THREE.BufferAttribute(treePositions, 3));
      particleGeometry.setAttribute("aNebula", new THREE.BufferAttribute(nebulaPositions, 3));
      particleGeometry.setAttribute("aFormation", new THREE.BufferAttribute(formationPositions, 3));
      particleGeometry.setAttribute("aColor", new THREE.BufferAttribute(particleColors, 3));
      particleGeometry.setAttribute("aLuma", new THREE.BufferAttribute(particleLumas, 1));
      particleGeometry.setAttribute("aSeed", new THREE.BufferAttribute(particleSeeds, 1));
      particleGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);

      particleMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uForm: { value: 1 },
          uAssembly: { value: usingPhotoParticles ? 1 : 0 },
          uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uGrowth: { value: 0 },
          uTreeBottom: { value: usingPhotoParticles ? -3 : TREE_BOTTOM_LOCAL },
          uTreeHeight: { value: usingPhotoParticles ? 6 : TREE_HEIGHT },
          uPhotoMode: { value: usingPhotoParticles ? 1 : 0 },
          uMeshTree: { value: 0 }
        },
        vertexShader: `
          attribute vec3 aNebula;
          attribute vec3 aFormation;
          attribute vec3 aColor;
          attribute float aLuma;
          attribute float aSeed;

          uniform float uTime;
          uniform float uForm;
          uniform float uAssembly;
          uniform float uDpr;
          uniform float uGrowth;
          uniform float uTreeBottom;
          uniform float uTreeHeight;
          uniform float uPhotoMode;
          uniform float uMeshTree;

          varying vec3 vColor;
          varying float vAlpha;
          varying float vTwinkle;
          varying float vGrowthFlash;
          varying float vDiamond;

          void main() {
            float assemblyEase = smoothstep(0.0, 1.0, uAssembly);
            vec3 treeShape = mix(aFormation, position, assemblyEase);
            vec3 particle = mix(aNebula, treeShape, uForm);

            float fallbackRotation = uTime * mix(0.045, 0.075, uForm);
            float photoRotation = uTime * (1.0 - uForm) * 0.06;
            float rotation = mix(fallbackRotation, photoRotation, uPhotoMode);
            float c = cos(rotation);
            float s = sin(rotation);
            particle.xz = mat2(c, -s, s, c) * particle.xz;

            float fallbackDrift = mix(0.16, 0.018, uForm);
            float photoDrift = mix(0.22, 0.006, uForm);
            float drift = mix(fallbackDrift, photoDrift, uPhotoMode);
            float phase = aSeed * 6.2831853;
            particle.x += sin(uTime * 0.72 + phase) * drift;
            particle.y += cos(uTime * 0.51 + phase * 1.3) * drift * 0.62;
            particle.z += cos(uTime * 0.63 + phase * 0.8) * drift;

            vec4 mvPosition = modelViewMatrix * vec4(particle, 1.0);
            float fallbackTwinkle = 0.5 + 0.7 * sin(uTime * 1.8 + phase * 5.2);
            float photoTwinkle = 0.5 + 0.24 * sin(uTime * 1.45 + phase * 5.2);
            float twinkle = mix(fallbackTwinkle, photoTwinkle, uPhotoMode);
            float heightT = clamp((position.y - uTreeBottom) / uTreeHeight, 0.0, 1.0);
            float growthThreshold = 0.03 + heightT * 0.92;
            float reveal = smoothstep(growthThreshold, growthThreshold + 0.045, uGrowth);
            float growthFlash =
              (1.0 - smoothstep(0.0, 0.08, abs(uGrowth - growthThreshold))) *
              step(0.001, uGrowth);
            float perspective = clamp(10.0 / max(2.0, -mvPosition.z), 0.58, 1.55);
            float meshLight = step(0.78, aSeed);
            float fallbackSize = mix(1.15 + aSeed * 0.72, (2.05 + aSeed * 0.85) * meshLight, uMeshTree);
            float photoSize = 1.4 + aLuma * 1.95;
            float pointSize = mix(fallbackSize, photoSize, uPhotoMode);
            gl_PointSize = pointSize * perspective * uDpr * reveal * (1.0 + growthFlash * 0.9);
            gl_Position = projectionMatrix * mvPosition;

            float scatterAmount = 1.0 - uForm;
            float photoLuma = dot(aColor, vec3(0.2126, 0.7152, 0.0722));
            vec3 desaturatedColor = mix(aColor, vec3(photoLuma), scatterAmount * 0.2);
            vec3 photoColor = desaturatedColor * (0.94 + twinkle * 0.2 + growthFlash * 0.65);
            vec3 fallbackColor = aColor * (0.75 + twinkle * 0.58 + growthFlash * 0.9);
            fallbackColor *= mix(1.0, 1.18, uMeshTree);
            vColor = mix(fallbackColor, photoColor, uPhotoMode);
            float fallbackAlpha =
              mix(0.22, 0.7, clamp(0.5 + twinkle * 0.5, 0.15, 1.0)) * mix(0.58, 0.86 * meshLight, uMeshTree);
            float photoAlpha = mix(0.65, 0.94, uForm);
            vAlpha = mix(fallbackAlpha, photoAlpha, uPhotoMode) * reveal;
            vTwinkle = twinkle;
            vGrowthFlash = growthFlash;
            vDiamond = mix(step(0.85, aSeed), step(0.96, aSeed), uPhotoMode);
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          varying float vTwinkle;
          varying float vGrowthFlash;
          varying float vDiamond;

          void main() {
            vec2 centered = gl_PointCoord - vec2(0.5);
            float distanceToCenter = length(centered);
            float alpha = smoothstep(0.5, 0.06, distanceToCenter) * vAlpha;
            float sharpCore = smoothstep(0.17, 0.0, distanceToCenter) * vDiamond;
            alpha = clamp(alpha + sharpCore * (0.55 + vGrowthFlash * 0.65), 0.0, 1.0);
            if (alpha < 0.012) discard;
            vec3 diamondColor = vec3(1.0, 0.94, 0.74) * sharpCore * (1.15 + vGrowthFlash * 1.4);
            vec3 finalColor = vColor * (1.0 + vTwinkle * 0.42 + vGrowthFlash * 1.2) + diamondColor;
            gl_FragColor = vec4(finalColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });

      const particles = new THREE.Points(particleGeometry, particleMaterial);
      particles.frustumCulled = false;
      treeRotator.add(particles);

      function readTexturePixels(texture) {
        const image = texture?.image;
        if (!image || !image.width || !image.height) return null;
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        return {
          width: canvas.width,
          height: canvas.height,
          data: context.getImageData(0, 0, canvas.width, canvas.height).data,
          flipY: Boolean(texture.flipY)
        };
      }

      function samplePixel(pixels, u, v) {
        if (!pixels) return [0.18, 0.38, 0.2];
        const wrappedU = ((u % 1) + 1) % 1;
        const wrappedV = ((v % 1) + 1) % 1;
        const x = Math.min(pixels.width - 1, Math.floor(wrappedU * pixels.width));
        const yNorm = pixels.flipY ? 1 - wrappedV : wrappedV;
        const y = Math.min(pixels.height - 1, Math.floor(yNorm * pixels.height));
        const index = (y * pixels.width + x) * 4;
        return [
          pixels.data[index] / 255,
          pixels.data[index + 1] / 255,
          pixels.data[index + 2] / 255,
          pixels.data[index + 3] / 255
        ];
      }

      function makeBulbEmissiveMap(texture) {
        const pixels = readTexturePixels(texture);
        if (!pixels) return null;
        const canvas = document.createElement("canvas");
        canvas.width = pixels.width;
        canvas.height = pixels.height;
        const context = canvas.getContext("2d");
        const imageData = context.createImageData(pixels.width, pixels.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const r = pixels.data[i];
          const g = pixels.data[i + 1];
          const b = pixels.data[i + 2];
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const maxc = Math.max(r, g, b);
          const minc = Math.min(r, g, b);
          const sat = maxc === 0 ? 0 : (maxc - minc) / maxc;
          const isBulb = luma > 198 && sat < 0.28 && r > 180 && g > 170;
          imageData.data[i] = isBulb ? 255 : 0;
          imageData.data[i + 1] = isBulb ? 226 : 0;
          imageData.data[i + 2] = isBulb ? 164 : 0;
          imageData.data[i + 3] = 255;
        }
        context.putImageData(imageData, 0, 0);
        const emissiveMap = new THREE.CanvasTexture(canvas);
        emissiveMap.flipY = texture.flipY;
        emissiveMap.colorSpace = THREE.SRGBColorSpace;
        emissiveMap.needsUpdate = true;
        return emissiveMap;
      }

      function measureTreeRadiusProfile(root) {
        root.updateMatrixWorld(true);
        treeRotator.updateMatrixWorld(true);
        const bins = 40;
        const minY = TREE_BOTTOM_LOCAL - 0.2;
        const maxY = TREE_BOTTOM_LOCAL + TREE_HEIGHT + 0.3;
        const maxR = new Float32Array(bins);
        const point = new THREE.Vector3();
        root.traverse((mesh) => {
          if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
          const position = mesh.geometry.attributes.position;
          for (let i = 0; i < position.count; i += 1) {
            point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
            treeRotator.worldToLocal(point);
            const t = (point.y - minY) / Math.max(maxY - minY, 0.001);
            const bin = THREE.MathUtils.clamp(Math.floor(t * bins), 0, bins - 1);
            const radius = Math.hypot(point.x, point.z);
            if (radius > maxR[bin]) maxR[bin] = radius;
          }
        });
        return { bins, minY, maxY, maxR };
      }

      function fitPhotoSlotsOutsideTree(root) {
        if (!root || !photoSlots.length) return;
        const profile = measureTreeRadiusProfile(root);
        photoSlots = photoSlots.map((slot) => {
          const halfHeight = PHOTO_CARD_HALF_HEIGHT * slot.scale;
          let treeRadius = 0;
          for (let i = 0; i < profile.bins; i += 1) {
            const y0 = profile.minY + (i / profile.bins) * (profile.maxY - profile.minY);
            const y1 = profile.minY + ((i + 1) / profile.bins) * (profile.maxY - profile.minY);
            if (y1 < slot.y - halfHeight || y0 > slot.y + halfHeight) continue;
            treeRadius = Math.max(treeRadius, profile.maxR[i]);
          }
          const currentRadius = Math.hypot(slot.x, slot.z);
          const radius = Math.max(currentRadius, treeRadius + PHOTO_TREE_CLEARANCE);
          const angle = Math.atan2(slot.x, slot.z);
          return {
            ...slot,
            x: Math.sin(angle) * radius,
            z: Math.cos(angle) * radius
          };
        });
      }

      function collectTreeSurfaceSamples(root, count) {
        root.updateMatrixWorld(true);
        treeRotator.updateMatrixWorld(true);
        const meshes = [];
        root.traverse((object) => {
          if (object.isMesh && object.geometry?.attributes?.position) {
            meshes.push(object);
          }
        });
        if (!meshes.length) return null;

        const triangles = [];
        let totalArea = 0;
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const c = new THREE.Vector3();
        const ab = new THREE.Vector3();
        const ac = new THREE.Vector3();
        const local = new THREE.Vector3();

        for (const mesh of meshes) {
          const geometry = mesh.geometry;
          const position = geometry.attributes.position;
          const normal = geometry.attributes.normal;
          const uv = geometry.attributes.uv;
          const index = geometry.index;
          const triCount = index ? index.count / 3 : position.count / 3;
          const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          const pixels = readTexturePixels(material?.map);
          for (let tri = 0; tri < triCount; tri += 1) {
            const i0 = index ? index.getX(tri * 3) : tri * 3;
            const i1 = index ? index.getX(tri * 3 + 1) : tri * 3 + 1;
            const i2 = index ? index.getX(tri * 3 + 2) : tri * 3 + 2;
            a.fromBufferAttribute(position, i0).applyMatrix4(mesh.matrixWorld);
            b.fromBufferAttribute(position, i1).applyMatrix4(mesh.matrixWorld);
            c.fromBufferAttribute(position, i2).applyMatrix4(mesh.matrixWorld);
            treeRotator.worldToLocal(a);
            treeRotator.worldToLocal(b);
            treeRotator.worldToLocal(c);
            ab.subVectors(b, a);
            ac.subVectors(c, a);
            const area = ab.cross(ac).length() * 0.5;
            if (area < 1e-8) continue;
            totalArea += area;
            triangles.push({
              mesh,
              i0,
              i1,
              i2,
              area,
              pixels,
              hasNormal: Boolean(normal),
              hasUv: Boolean(uv)
            });
          }
        }
        if (!triangles.length || totalArea <= 0) return null;

        const positions = new Float32Array(count * 3);
        const normals = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count);
        const n0 = new THREE.Vector3();
        const n1 = new THREE.Vector3();
        const n2 = new THREE.Vector3();
        const normalMatrix = new THREE.Matrix3();

        for (let i = 0; i < count; i += 1) {
          let chosen = triangles[triangles.length - 1];
          let u = 0.33;
          let v = 0.33;
          let w = 0.34;
          let color = [0.22, 0.42, 0.2, 1];
          for (let attempt = 0; attempt < 10; attempt += 1) {
            let pick = Math.random() * totalArea;
            chosen = triangles[triangles.length - 1];
            for (let t = 0; t < triangles.length; t += 1) {
              pick -= triangles[t].area;
              if (pick <= 0) {
                chosen = triangles[t];
                break;
              }
            }
            u = Math.random();
            v = Math.random();
            if (u + v > 1) {
              u = 1 - u;
              v = 1 - v;
            }
            w = 1 - u - v;
            color = [0.22, 0.42, 0.2, 1];
            if (chosen.hasUv && chosen.pixels) {
              const uv = chosen.mesh.geometry.attributes.uv;
              const uu =
                uv.getX(chosen.i0) * w + uv.getX(chosen.i1) * u + uv.getX(chosen.i2) * v;
              const vv =
                uv.getY(chosen.i0) * w + uv.getY(chosen.i1) * u + uv.getY(chosen.i2) * v;
              color = samplePixel(chosen.pixels, uu, vv);
              if ((color[3] ?? 1) < 0.28) continue;
            }
            break;
          }
          const mesh = chosen.mesh;
          const geometry = mesh.geometry;
          const position = geometry.attributes.position;
          a.fromBufferAttribute(position, chosen.i0).applyMatrix4(mesh.matrixWorld);
          b.fromBufferAttribute(position, chosen.i1).applyMatrix4(mesh.matrixWorld);
          c.fromBufferAttribute(position, chosen.i2).applyMatrix4(mesh.matrixWorld);
          local.set(
            a.x * w + b.x * u + c.x * v,
            a.y * w + b.y * u + c.y * v,
            a.z * w + b.z * u + c.z * v
          );
          treeRotator.worldToLocal(local);
          const i3 = i * 3;
          positions[i3] = local.x;
          positions[i3 + 1] = local.y;
          positions[i3 + 2] = local.z;

          if (chosen.hasNormal) {
            normalMatrix.getNormalMatrix(mesh.matrixWorld);
            n0.fromBufferAttribute(geometry.attributes.normal, chosen.i0).applyMatrix3(normalMatrix).normalize();
            n1.fromBufferAttribute(geometry.attributes.normal, chosen.i1).applyMatrix3(normalMatrix).normalize();
            n2.fromBufferAttribute(geometry.attributes.normal, chosen.i2).applyMatrix3(normalMatrix).normalize();
            local.set(
              n0.x * w + n1.x * u + n2.x * v,
              n0.y * w + n1.y * u + n2.y * v,
              n0.z * w + n1.z * u + n2.z * v
            ).normalize();
            normals[i3] = local.x;
            normals[i3 + 1] = local.y;
            normals[i3 + 2] = local.z;
          } else {
            normals[i3] = positions[i3];
            normals[i3 + 1] = 0.2;
            normals[i3 + 2] = positions[i3 + 2];
          }

          colors[i3] = color[0];
          colors[i3 + 1] = color[1];
          colors[i3 + 2] = color[2];
          seeds[i] = Math.random();
        }

        return { positions, normals, colors, seeds, count };
      }

      function findMeshByName(root, name) {
        let found = null;
        root.traverse((object) => {
          if (!found && object.isMesh && object.name === name) found = object;
        });
        return found;
      }

      function toTreeLocal(mesh, vertexIndex, target) {
        target.fromBufferAttribute(mesh.geometry.attributes.position, vertexIndex);
        target.applyMatrix4(mesh.matrixWorld);
        treeRotator.worldToLocal(target);
        return target;
      }

      function makeScatterTarget(index, count, seed) {
        const golden = Math.PI * (3 - Math.sqrt(5));
        const heightMix = (seed * 0.7548776662 + index * 0.5698402909) % 1;
        const radiusMix = (seed * 0.38196601125 + index * 0.6180339887) % 1;
        const y =
          TREE_BOTTOM_LOCAL -
          0.15 +
          heightMix * (TREE_HEIGHT + 4.4) +
          (seed - 0.5) * 0.45;
        const radius = SCATTER_CORE_RADIUS + Math.pow(radiusMix, 0.82) * 4.55;
        const angle = index * golden + seed * 5.3;
        return new THREE.Vector3(
          Math.cos(angle) * radius,
          y,
          Math.sin(angle) * radius
        );
      }

      function extractNeedleCardPieces(mesh, maxCount) {
        const geometry = mesh.geometry;
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        const uv = geometry.attributes.uv;
        const cardCount = Math.floor(position.count / 8);
        const step = Math.max(1, Math.ceil(cardCount / maxCount));
        const pieces = [];
        const vertex = new THREE.Vector3();
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
        mesh.updateMatrixWorld(true);
        for (let card = 0; card < cardCount; card += step) {
          const base = card * 8;
          const localPositions = [];
          const localNormals = [];
          const uvs = [];
          const home = new THREE.Vector3();
          for (let i = 0; i < 8; i += 1) {
            toTreeLocal(mesh, base + i, vertex);
            localPositions.push(vertex.x, vertex.y, vertex.z);
            home.add(vertex);
            if (normal) {
              vertex.fromBufferAttribute(normal, base + i).applyMatrix3(normalMatrix).normalize();
              localNormals.push(vertex.x, vertex.y, vertex.z);
            } else {
              localNormals.push(0, 1, 0);
            }
            if (uv) uvs.push(uv.getX(base + i), uv.getY(base + i));
            else uvs.push(0, 0);
          }
          home.multiplyScalar(1 / 8);
          for (let i = 0; i < 8; i += 1) {
            localPositions[i * 3] -= home.x;
            localPositions[i * 3 + 1] -= home.y;
            localPositions[i * 3 + 2] -= home.z;
          }
          pieces.push({
            home,
            localPositions: new Float32Array(localPositions),
            localNormals: new Float32Array(localNormals),
            uvs: new Float32Array(uvs),
            indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
            seed: ((card * 0.6180339887) % 1)
          });
        }
        return pieces;
      }

      function extractConnectedPieces(mesh, maxCount, maxTrianglesPerPiece = 28) {
        const geometry = mesh.geometry;
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        const uv = geometry.attributes.uv;
        const index = geometry.index;
        const vertCount = position.count;
        const parent = new Int32Array(vertCount);
        for (let i = 0; i < vertCount; i += 1) parent[i] = i;
        const find = (value) => {
          let current = value;
          while (parent[current] !== current) {
            parent[current] = parent[parent[current]];
            current = parent[current];
          }
          return current;
        };
        const union = (a, b) => {
          const pa = find(a);
          const pb = find(b);
          if (pa !== pb) parent[pb] = pa;
        };
        const triCount = index ? index.count / 3 : vertCount / 3;
        const readIndex = (offset) => (index ? index.getX(offset) : offset);
        for (let tri = 0; tri < triCount; tri += 1) {
          const i0 = readIndex(tri * 3);
          const i1 = readIndex(tri * 3 + 1);
          const i2 = readIndex(tri * 3 + 2);
          union(i0, i1);
          union(i1, i2);
        }
        const groups = new Map();
        for (let tri = 0; tri < triCount; tri += 1) {
          const i0 = readIndex(tri * 3);
          const root = find(i0);
          if (!groups.has(root)) groups.set(root, []);
          groups.get(root).push(tri);
        }
        const rawPieces = [];
        for (const triangles of groups.values()) {
          for (let start = 0; start < triangles.length; start += maxTrianglesPerPiece) {
            rawPieces.push(triangles.slice(start, start + maxTrianglesPerPiece));
          }
        }
        const step = Math.max(1, Math.ceil(rawPieces.length / Math.max(maxCount, 1)));
        const pieces = [];
        const vertex = new THREE.Vector3();
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
        mesh.updateMatrixWorld(true);
        for (let pieceIndex = 0; pieceIndex < rawPieces.length; pieceIndex += step) {
          const triangles = rawPieces[pieceIndex];
          const remap = new Map();
          const localPositions = [];
          const localNormals = [];
          const uvs = [];
          const indices = [];
          const home = new THREE.Vector3();
          for (const tri of triangles) {
            for (let corner = 0; corner < 3; corner += 1) {
              const source = readIndex(tri * 3 + corner);
              if (!remap.has(source)) {
                const next = remap.size;
                remap.set(source, next);
                toTreeLocal(mesh, source, vertex);
                localPositions.push(vertex.x, vertex.y, vertex.z);
                home.add(vertex);
                if (normal) {
                  vertex.fromBufferAttribute(normal, source).applyMatrix3(normalMatrix).normalize();
                  localNormals.push(vertex.x, vertex.y, vertex.z);
                } else {
                  localNormals.push(0, 1, 0);
                }
                if (uv) uvs.push(uv.getX(source), uv.getY(source));
                else uvs.push(0, 0);
              }
              indices.push(remap.get(source));
            }
          }
          if (!remap.size) continue;
          home.multiplyScalar(1 / remap.size);
          for (let i = 0; i < remap.size; i += 1) {
            localPositions[i * 3] -= home.x;
            localPositions[i * 3 + 1] -= home.y;
            localPositions[i * 3 + 2] -= home.z;
          }
          pieces.push({
            home,
            localPositions: new Float32Array(localPositions),
            localNormals: new Float32Array(localNormals),
            uvs: new Float32Array(uvs),
            indices,
            seed: ((pieceIndex * 0.4142135623) % 1)
          });
        }
        return pieces;
      }

      function buildFragmentMesh(pieces, material, name) {
        if (!pieces.length) return null;
        let vertexCount = 0;
        let indexCount = 0;
        for (const piece of pieces) {
          vertexCount += piece.localPositions.length / 3;
          indexCount += piece.indices.length;
        }
        const positions = new Float32Array(vertexCount * 3);
        const normals = new Float32Array(vertexCount * 3);
        const uvs = new Float32Array(vertexCount * 2);
        const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
        let vertexOffset = 0;
        let indexOffset = 0;
        for (const piece of pieces) {
          const count = piece.localPositions.length / 3;
          piece.vertexOffset = vertexOffset;
          positions.set(piece.localPositions, vertexOffset * 3);
          normals.set(piece.localNormals, vertexOffset * 3);
          uvs.set(piece.uvs, vertexOffset * 2);
          for (let i = 0; i < piece.indices.length; i += 1) {
            indices[indexOffset + i] = piece.indices[i] + vertexOffset;
          }
          vertexOffset += count;
          indexOffset += piece.indices.length;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
        geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
        geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = name;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        treeRotator.add(mesh);
        return mesh;
      }

      function createTreeFragmentSystem(root) {
        if (!root) return null;
        root.updateMatrixWorld(true);
        treeRotator.updateMatrixWorld(true);
        const groups = [];
        const needleMesh = findMeshByName(root, "NeedleCards");
        if (needleMesh) {
          groups.push({
            name: "fragmentNeedles",
            material: needleMesh.material,
            pieces: extractNeedleCardPieces(needleMesh, 1080)
          });
        }
        const piecePlan = [
          ["Bark", 120, 18],
          ["OrnamentRed", 28, 80],
          ["OrnamentGold", 32, 80],
          ["OrnamentPearl", 18, 80],
          ["OrnamentGreen", 16, 80],
          ["Pinecone", 22, 40],
          ["WarmLight", 54, 24],
          ["GoldLight", 22, 24],
          ["Garland", 28, 16],
          ["Star", 1, 40]
        ];
        for (const [meshName, maxCount, maxTriangles] of piecePlan) {
          const mesh = findMeshByName(root, meshName);
          if (!mesh) continue;
          groups.push({
            name: `fragment${meshName}`,
            material: mesh.material,
            pieces: extractConnectedPieces(mesh, maxCount, maxTriangles)
          });
        }

        const allPieces = [];
        for (const group of groups) {
          for (const piece of group.pieces) allPieces.push(piece);
        }
        if (!allPieces.length) return null;
        allPieces.forEach((piece, index) => {
          piece.scatter = makeScatterTarget(index, allPieces.length, piece.seed);
        });

        const meshes = [];
        for (const group of groups) {
          const material = Array.isArray(group.material)
            ? group.material[0].clone()
            : group.material.clone();
          material.transparent = false;
          material.opacity = 1;
          material.depthWrite = true;
          if ((material.name || "").includes("Needle")) {
            material.side = THREE.DoubleSide;
            material.alphaTest = 0.32;
          }
          const mesh = buildFragmentMesh(group.pieces, material, group.name);
          if (mesh) meshes.push({ mesh, pieces: group.pieces });
        }

        const scratchPosition = new THREE.Vector3();
        const scratchNormal = new THREE.Vector3();
        const scratchCenter = new THREE.Vector3();
        const scratchEuler = new THREE.Euler();
        const scratchQuat = new THREE.Quaternion();

        return {
          count: allPieces.length,
          meshes,
          update(elapsed, form, growth) {
            const scatter = 1 - THREE.MathUtils.smoothstep(form, 0.08, 0.96);
            const visible = growth > 0.42 && scatter > 0.02;
            const ease = scatter * scatter * (3 - 2 * scatter);
            for (const entry of meshes) {
              entry.mesh.visible = visible;
              if (!visible) continue;
              const positions = entry.mesh.geometry.attributes.position.array;
              const normals = entry.mesh.geometry.attributes.normal.array;
              for (const piece of entry.pieces) {
                const drift = ease * (0.04 + piece.seed * 0.08);
                scratchCenter.set(
                  THREE.MathUtils.lerp(piece.home.x, piece.scatter.x, ease) +
                    Math.sin(elapsed * 0.55 + piece.seed * 11.0) * drift,
                  THREE.MathUtils.lerp(piece.home.y, piece.scatter.y, ease) +
                    Math.cos(elapsed * 0.48 + piece.seed * 8.0) * drift * 0.65,
                  THREE.MathUtils.lerp(piece.home.z, piece.scatter.z, ease) +
                    Math.cos(elapsed * 0.51 + piece.seed * 6.5) * drift
                );
                const radial = Math.hypot(scratchCenter.x, scratchCenter.z);
                const minRadial = THREE.MathUtils.lerp(0.2, SCATTER_CORE_RADIUS - 0.18, ease);
                if (radial < minRadial) {
                  const push = minRadial / Math.max(radial, 0.001);
                  scratchCenter.x *= push;
                  scratchCenter.z *= push;
                }
                scratchEuler.set(
                  ease * (piece.seed * 5.4 + elapsed * (0.25 + piece.seed * 0.4)),
                  ease * (piece.seed * 4.1 - elapsed * 0.22),
                  ease * (piece.seed * 3.6 + elapsed * 0.18)
                );
                scratchQuat.setFromEuler(scratchEuler);
                const vertCount = piece.localPositions.length / 3;
                for (let i = 0; i < vertCount; i += 1) {
                  const i3 = i * 3;
                  scratchPosition.set(
                    piece.localPositions[i3],
                    piece.localPositions[i3 + 1],
                    piece.localPositions[i3 + 2]
                  ).applyQuaternion(scratchQuat);
                  scratchNormal.set(
                    piece.localNormals[i3],
                    piece.localNormals[i3 + 1],
                    piece.localNormals[i3 + 2]
                  ).applyQuaternion(scratchQuat);
                  const out = (piece.vertexOffset + i) * 3;
                  positions[out] = scratchCenter.x + scratchPosition.x;
                  positions[out + 1] = scratchCenter.y + scratchPosition.y;
                  positions[out + 2] = scratchCenter.z + scratchPosition.z;
                  normals[out] = scratchNormal.x;
                  normals[out + 1] = scratchNormal.y;
                  normals[out + 2] = scratchNormal.z;
                }
              }
              entry.mesh.geometry.attributes.position.needsUpdate = true;
              entry.mesh.geometry.attributes.normal.needsUpdate = true;
            }
          }
        };
      }

      function fitRealisticTree(root) {
        root.position.set(0, 0, 0);
        root.rotation.set(0, 0, 0);
        root.scale.setScalar(1);
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const fit = TREE_HEIGHT / Math.max(size.y, 0.001);
        root.scale.setScalar(fit);
        root.updateMatrixWorld(true);
        box.setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        root.position.x -= center.x;
        root.position.z -= center.z;
        root.position.y += TREE_BOTTOM_LOCAL - box.min.y;
        root.userData.fitScale = root.scale.x;
        root.updateMatrixWorld(true);
      }

      async function loadBlenderChristmasTree() {
        if (!GLTFLoader) return null;
        setLoaderStatus("正在载入真实圣诞树…");
        await nextFrame();
        const loader = new GLTFLoader();
        let gltf = null;
        const embedded =
          typeof window.__TREE_GLB_DATA__ === "string" &&
          window.__TREE_GLB_DATA__.startsWith("data:")
            ? window.__TREE_GLB_DATA__
            : null;
        try {
          if (embedded) {
            const response = await fetch(embedded);
            const buffer = await response.arrayBuffer();
            gltf = await new Promise((resolve, reject) => {
              loader.parse(buffer, "", resolve, reject);
            });
          } else {
            gltf = await loader.loadAsync("assets/christmas-tree.glb");
          }
        } catch (error) {
          console.warn("Realistic tree failed to load", error);
          return null;
        }

        const root = gltf.scene;
        root.name = "realisticChristmasTree";
        root.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          const nextMaterials = materials.map((material) => {
            if (!material) return material;
            const cloned = material.clone();
            const materialName = cloned.name || object.name || "";
            const isNeedle = materialName.includes("Needle");
            const isWarmLight = materialName.includes("WarmLight");
            const isGoldLight = materialName.includes("GoldLight");
            const isStar = materialName === "Star" || object.name === "Star";
            cloned.side = isNeedle ? THREE.DoubleSide : THREE.FrontSide;
            cloned.transparent = false;
            cloned.opacity = 1;
            cloned.depthWrite = true;
            cloned.alphaTest = isNeedle ? 0.32 : 0;
            cloned.envMapIntensity = isNeedle ? 0.46 : 0.82;
            if (cloned.map) cloned.map.colorSpace = THREE.SRGBColorSpace;
            if (isNeedle) {
              cloned.color = new THREE.Color(0xe4f6d4);
              cloned.roughness = 0.68;
              cloned.metalness = 0;
            }
            if (isWarmLight || isGoldLight || isStar) {
              cloned.emissive = new THREE.Color(isStar ? 0xffd978 : isGoldLight ? 0xffc45a : 0xffd089);
              cloned.emissiveIntensity = isStar ? 0.72 : isGoldLight ? 2.15 : 2.45;
              cloned.toneMapped = true;
            } else {
              cloned.emissiveIntensity = 0;
            }
            if (isStar) cloned.userData.skipSpiralGrowth = true;
            cloned.userData.baseAlphaTest = cloned.alphaTest;
            cloned.needsUpdate = true;
            return cloned;
          });
          object.material = Array.isArray(object.material) ? nextMaterials : nextMaterials[0];
        });
        treeRotator.add(root);
        fitRealisticTree(root);
        return root;
      }

      blenderTree = await loadBlenderChristmasTree();
      let prepareTreeExtras = () => {};
      if (blenderTree) {
        particleMaterial.uniforms.uMeshTree.value = 1;
        orientStarPointUp(collectStarMeshes(blenderTree)[0]);
        applySpiralGrowth(blenderTree);
        treeStarMeshes = collectStarMeshes(blenderTree);
        treeMaterialEntries = collectTreeMaterials(blenderTree);
        for (const mesh of treeStarMeshes) {
          mesh.userData.baseScale = mesh.scale.clone();
          mesh.visible = false;
        }
        growthSpiral = createGrowthSpiral();
        starBurst = createStarBurst();
        treeTopper = createTreeTopperStar(blenderTree);
        auroraSystem?.setEnabled(true);
        let treeExtrasReady = false;
        prepareTreeExtras = () => {
          if (treeExtrasReady || !blenderTree) return;
          treeExtrasReady = true;
          treeSurfaceSamples = collectTreeSurfaceSamples(
            blenderTree,
            lowPowerScene ? 6000 : FRAGMENT_COUNT
          );
          createTreeSnowSystem();
          treeFragments = createTreeFragmentSystem(blenderTree);
          if (!lowPowerScene && !isMobileScene) {
            treeReflection = createTreeReflection(blenderTree);
            applySpiralGrowth(treeReflection?.userData.tree);
            const reflectionStars = collectStarMeshes(treeReflection?.userData.tree);
            for (const mesh of reflectionStars) {
              mesh.userData.baseScale = mesh.scale.clone();
              mesh.visible = false;
            }
            treeStarMeshes = treeStarMeshes.concat(reflectionStars);
          }
          const positions = particleGeometry.attributes.position.array;
          const colors = particleGeometry.attributes.aColor.array;
          const lightGold = new THREE.Color(0xffd27a);
          const lightWarm = new THREE.Color(0xfff4d2);
          const lightRed = new THREE.Color(0xff8d78);
          for (let i = 0; i < activeParticleCount; i += 1) {
            const i3 = i * 3;
            if (!treeSurfaceSamples) continue;
            const sampleIndex = i % treeSurfaceSamples.count;
            const s3 = sampleIndex * 3;
            const lift = 0.14 + particleSeeds[i] * 0.08;
            positions[i3] =
              treeSurfaceSamples.positions[s3] + treeSurfaceSamples.normals[s3] * lift;
            positions[i3 + 1] =
              treeSurfaceSamples.positions[s3 + 1] + treeSurfaceSamples.normals[s3 + 1] * lift;
            positions[i3 + 2] =
              treeSurfaceSamples.positions[s3 + 2] + treeSurfaceSamples.normals[s3 + 2] * lift;
            const roll = particleSeeds[i];
            color.copy(roll > 0.93 ? lightRed : roll > 0.62 ? lightWarm : lightGold);
            const brightness = 0.95 + particleSeeds[i] * 0.55;
            colors[i3] = color.r * brightness;
            colors[i3 + 1] = color.g * brightness;
            colors[i3 + 2] = color.b * brightness;
          }
          particleGeometry.attributes.position.needsUpdate = true;
          particleGeometry.attributes.aColor.needsUpdate = true;
        };
        if (forceComplete) prepareTreeExtras();
      }

      function createOrnamentTree() {
        if (ORNAMENT_COUNT === 0) {
          return {
            meshes: [],
            ornaments: [],
            update() {}
          };
        }
        const kinds = [
          {
            weight: 0.36,
            geometry: new THREE.BoxGeometry(0.42, 0.42, 0.42),
            material: new THREE.MeshStandardMaterial({
              color: 0x05251a,
              roughness: 0.58,
              metalness: 0.24,
              emissive: 0x02150d,
              emissiveIntensity: 0.38
            })
          },
          {
            weight: 0.27,
            geometry: new THREE.BoxGeometry(0.36, 0.36, 0.36),
            material: new THREE.MeshPhysicalMaterial({
              color: 0xffd36a,
              roughness: 0.16,
              metalness: 1.0,
              clearcoat: 0.72,
              clearcoatRoughness: 0.14,
              emissive: 0x5d3d00,
              emissiveIntensity: 0.16
            })
          },
          {
            weight: 0.24,
            geometry: new THREE.SphereGeometry(0.22, 18, 14),
            material: new THREE.MeshPhysicalMaterial({
              color: 0xffdf84,
              roughness: 0.13,
              metalness: 1.0,
              clearcoat: 1.0,
              clearcoatRoughness: 0.1,
              emissive: 0x7b5000,
              emissiveIntensity: 0.22
            })
          },
          {
            weight: 0.09,
            geometry: new THREE.SphereGeometry(0.23, 18, 14),
            material: new THREE.MeshPhysicalMaterial({
              color: 0x8f2424,
              roughness: 0.18,
              metalness: 0.32,
              clearcoat: 1.0,
              clearcoatRoughness: 0.12,
              emissive: 0x3b0808,
              emissiveIntensity: 0.24
            })
          },
          {
            weight: 0.04,
            geometry: new THREE.OctahedronGeometry(0.25, 0),
            material: new THREE.MeshStandardMaterial({
              color: 0xfff1b8,
              roughness: 0.08,
              metalness: 0.88,
              emissive: 0xffcf5c,
              emissiveIntensity: 0.5
            })
          }
        ];

        const assignments = new Array(ORNAMENT_COUNT);
        const counts = new Array(kinds.length).fill(0);
        for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
          let roll = Math.random();
          let kindIndex = 0;
          while (kindIndex < kinds.length - 1) {
            roll -= kinds[kindIndex].weight;
            if (roll <= 0) break;
            kindIndex += 1;
          }
          assignments[i] = kindIndex;
          counts[kindIndex] += 1;
        }

        const meshes = kinds.map((kind, kindIndex) => {
          const mesh = new THREE.InstancedMesh(
            kind.geometry,
            kind.material,
            Math.max(1, counts[kindIndex])
          );
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          mesh.frustumCulled = false;
          treeRotator.add(mesh);
          return mesh;
        });

        const nextIndices = new Array(kinds.length).fill(0);
        const ornaments = [];
        for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
          const kindIndex = assignments[i];
          const t = Math.pow(Math.random(), 0.88);
          const y = TREE_HEIGHT * 0.52 - t * TREE_HEIGHT;
          const strand = i % 5;
          const spiral = i % 6 !== 0;
          const radiusScale = spiral ? 0.9 + Math.random() * 0.16 : 0.18 + Math.random() * 0.72;
          const radius = Math.pow(t, 0.9) * TREE_RADIUS * radiusScale;
          const angle =
            t * Math.PI * 2 * 12 +
            strand * (Math.PI * 2 / 5) +
            (Math.random() - 0.5) * 0.24;

          const treePosition = new THREE.Vector3(
            Math.cos(angle) * radius,
            y + (Math.random() - 0.5) * 0.08,
            Math.sin(angle) * radius
          );
          const formationPosition = new THREE.Vector3(
            Math.cos(angle * 0.55) * (4.8 + Math.random() * 5.4),
            1.6 + Math.random() * 5.6,
            Math.sin(angle * 0.55) * (4.8 + Math.random() * 5.4) - 1.8
          );
          const phi = Math.acos(2 * Math.random() - 1);
          const theta = Math.random() * Math.PI * 2;
          const nebulaRadius = 2.3 + Math.pow(Math.random(), 0.58) * 6.4;
          const nebulaPosition = new THREE.Vector3(
            Math.sin(phi) * Math.cos(theta) * nebulaRadius,
            Math.cos(phi) * nebulaRadius * 0.72,
            Math.sin(phi) * Math.sin(theta) * nebulaRadius
          );

          ornaments.push({
            kindIndex,
            instanceIndex: nextIndices[kindIndex]++,
            treePosition,
            formationPosition,
            nebulaPosition,
            size: 0.34 + Math.random() * 0.58,
            rotation: new THREE.Euler(
              Math.random() * Math.PI * 2,
              Math.random() * Math.PI * 2,
              Math.random() * Math.PI * 2
            ),
            spin: 0.15 + Math.random() * 0.45,
            threshold: 0.03 + THREE.MathUtils.clamp((y - TREE_BOTTOM_LOCAL) / TREE_HEIGHT, 0, 1) * 0.92,
            phase: Math.random() * Math.PI * 2
          });
        }

        const dummy = new THREE.Object3D();
        const position = new THREE.Vector3();

        return {
          meshes,
          ornaments,
          update(elapsed, growth, assembly, form) {
            const assemblyEase = assembly * assembly * (3 - 2 * assembly);
            for (const ornament of ornaments) {
              const reveal = THREE.MathUtils.smoothstep(
                growth,
                ornament.threshold,
                ornament.threshold + 0.045
              );
              const treeX = THREE.MathUtils.lerp(
                ornament.formationPosition.x,
                ornament.treePosition.x,
                assemblyEase
              );
              const treeY = THREE.MathUtils.lerp(
                ornament.formationPosition.y,
                ornament.treePosition.y,
                assemblyEase
              );
              const treeZ = THREE.MathUtils.lerp(
                ornament.formationPosition.z,
                ornament.treePosition.z,
                assemblyEase
              );
              position.set(
                THREE.MathUtils.lerp(ornament.nebulaPosition.x, treeX, form),
                THREE.MathUtils.lerp(ornament.nebulaPosition.y, treeY, form),
                THREE.MathUtils.lerp(ornament.nebulaPosition.z, treeZ, form)
              );
              position.x += Math.sin(elapsed * 0.9 + ornament.phase) * 0.012 * form;
              position.y += Math.cos(elapsed * 0.7 + ornament.phase) * 0.009 * form;

              const twinkle = 0.88 + Math.sin(elapsed * 2.2 + ornament.phase) * 0.12;
              const visibleScale = reveal * ornament.size * twinkle;
              dummy.position.copy(position);
              dummy.rotation.set(
                ornament.rotation.x + elapsed * ornament.spin * 0.28,
                ornament.rotation.y + elapsed * ornament.spin,
                ornament.rotation.z + elapsed * ornament.spin * 0.18
              );
              dummy.scale.setScalar(Math.max(0.0001, visibleScale));
              dummy.updateMatrix();
              meshes[ornament.kindIndex].setMatrixAt(ornament.instanceIndex, dummy.matrix);
            }
            for (const mesh of meshes) {
              mesh.instanceMatrix.needsUpdate = true;
            }
          }
        };
      }

      ornamentSystem = createOrnamentTree();

      // 远处星尘不使用照片或纹理，保持轻量。
      const dustCount = 1400;
      const dustPositions = new Float32Array(dustCount * 3);
      const dustColors = new Float32Array(dustCount * 3);
      const dustPalette = [gold, greenLight, iceBlue, rose, violet];
      for (let i = 0; i < dustCount; i += 1) {
        const i3 = i * 3;
        const radius = 12 + Math.random() * 26;
        const phi = Math.acos(2 * Math.random() - 1);
        const theta = Math.random() * tau;
        dustPositions[i3] = Math.sin(phi) * Math.cos(theta) * radius;
        dustPositions[i3 + 1] = Math.cos(phi) * radius;
        dustPositions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
        const dustColor = dustPalette[Math.floor(Math.random() * dustPalette.length)];
        dustColors[i3] = dustColor.r;
        dustColors[i3 + 1] = dustColor.g;
        dustColors[i3 + 2] = dustColor.b;
      }
      const dustGeometry = new THREE.BufferGeometry();
      dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      dustGeometry.setAttribute("color", new THREE.BufferAttribute(dustColors, 3));
      const dustMaterial = new THREE.PointsMaterial({
        size: 0.035,
        map: makeDustTexture(THREE),
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      });
      worldPanGroup.add(new THREE.Points(dustGeometry, dustMaterial));

      function makeStarFlareTexture() {
        const canvas = document.createElement("canvas");
        canvas.width = 128;
        canvas.height = 128;
        const context = canvas.getContext("2d");
        context.clearRect(0, 0, 128, 128);
        context.globalCompositeOperation = "lighter";

        const core = context.createRadialGradient(64, 64, 0, 64, 64, 64);
        core.addColorStop(0, "rgba(255,255,255,1)");
        core.addColorStop(0.12, "rgba(255,246,212,0.98)");
        core.addColorStop(0.34, "rgba(239,205,115,0.48)");
        core.addColorStop(0.7, "rgba(212,175,55,0.1)");
        core.addColorStop(1, "rgba(212,175,55,0)");
        context.fillStyle = core;
        context.fillRect(0, 0, 128, 128);

        const horizontal = context.createLinearGradient(0, 64, 128, 64);
        horizontal.addColorStop(0, "rgba(255,255,255,0)");
        horizontal.addColorStop(0.36, "rgba(255,241,189,0.1)");
        horizontal.addColorStop(0.5, "rgba(255,255,255,0.95)");
        horizontal.addColorStop(0.64, "rgba(255,241,189,0.1)");
        horizontal.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = horizontal;
        context.fillRect(0, 61, 128, 6);

        const vertical = context.createLinearGradient(64, 0, 64, 128);
        vertical.addColorStop(0, "rgba(255,255,255,0)");
        vertical.addColorStop(0.36, "rgba(255,241,189,0.1)");
        vertical.addColorStop(0.5, "rgba(255,255,255,0.92)");
        vertical.addColorStop(0.64, "rgba(255,241,189,0.1)");
        vertical.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = vertical;
        context.fillRect(61, 0, 6, 128);

        for (let i = 0; i < 4; i += 1) {
          context.save();
          context.translate(64, 64);
          context.rotate(Math.PI / 4 + i * Math.PI / 2);
          const ray = context.createLinearGradient(0, 0, 52, 0);
          ray.addColorStop(0, "rgba(255,255,255,0.72)");
          ray.addColorStop(1, "rgba(255,255,255,0)");
          context.fillStyle = ray;
          context.fillRect(8, -0.7, 44, 1.4);
          context.restore();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        return texture;
      }

      function createStarlightPoints() {
        const count = 260;
        const positions = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const phases = new Float32Array(count);
        const thresholds = new Float32Array(count);
        const colors = new Float32Array(count * 3);
        const starPalette = [goldSoft, iceBlue, rose, greenLight, violet];

        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          const t = Math.pow(Math.random(), 0.78);
          const y = TREE_HEIGHT * 0.52 - t * TREE_HEIGHT;
          const radius = Math.pow(t, 0.9) * TREE_RADIUS * (0.8 + Math.random() * 0.35);
          const angle = Math.random() * tau;
          positions[i3] = Math.cos(angle) * radius;
          positions[i3 + 1] = y + (Math.random() - 0.5) * 0.18;
          positions[i3 + 2] = Math.sin(angle) * radius;
          sizes[i] = 0.07 + Math.random() * 0.14;
          phases[i] = Math.random();
          thresholds[i] = 0.03 + THREE.MathUtils.clamp((y - TREE_BOTTOM_LOCAL) / TREE_HEIGHT, 0, 1) * 0.92;
          const tint = starPalette[Math.floor(Math.random() * starPalette.length)];
          colors[i3] = tint.r;
          colors[i3 + 1] = tint.g;
          colors[i3 + 2] = tint.b;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
        geometry.setAttribute("aThreshold", new THREE.BufferAttribute(thresholds, 1));
        geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));

        starlightMaterial = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: makeStarFlareTexture() },
            uTime: { value: 0 },
            uGrowth: { value: 0 },
            uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) }
          },
          vertexShader: `
            attribute float aSize;
            attribute float aPhase;
            attribute float aThreshold;
            attribute vec3 aColor;
            uniform float uTime;
            uniform float uGrowth;
            uniform float uDpr;
            varying float vAlpha;
            varying vec3 vColor;

            void main() {
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              float reveal = smoothstep(aThreshold, aThreshold + 0.05, uGrowth);
              float pulse = 0.35 + 0.65 * pow(abs(sin(uTime * 2.1 + aPhase * 6.2831853)), 2.0);
              float perspective = clamp(9.0 / max(2.0, -mvPosition.z), 0.6, 1.5);
              gl_PointSize = aSize * 95.0 * perspective * uDpr * reveal;
              gl_Position = projectionMatrix * mvPosition;
              vAlpha = reveal * pulse;
              vColor = aColor;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            varying float vAlpha;
            varying vec3 vColor;
            void main() {
              vec4 texel = texture2D(uMap, gl_PointCoord);
              float alpha = texel.a * vAlpha;
              if (alpha < 0.008) discard;
              gl_FragColor = vec4(texel.rgb * vColor * 1.55, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        });

        starlightPoints = new THREE.Points(geometry, starlightMaterial);
        starlightPoints.frustumCulled = false;
        treeRotator.add(starlightPoints);
      }

      createStarlightPoints();

      function createMeteorSystem() {
        const flareTexture = makeStarFlareTexture();
        const introConfigs = [
          {
            start: new THREE.Vector3(-12.5, TREE_WORLD_OFFSET_Y + 6.2, -4.2),
            end: new THREE.Vector3(11.5, TREE_WORLD_OFFSET_Y + 2.5, -1.5),
            delay: 240,
            duration: 1450,
            headScale: 0.72,
            color: 0xffe7a4
          },
          {
            start: new THREE.Vector3(10.5, TREE_WORLD_OFFSET_Y + 7.6, -5.5),
            end: new THREE.Vector3(-9.5, TREE_WORLD_OFFSET_Y + 4.3, -2.2),
            delay: 780,
            duration: 1600,
            headScale: 0.52,
            color: 0xbfe8ff
          },
          {
            start: new THREE.Vector3(-3.5, TREE_WORLD_OFFSET_Y + 8.5, -6.5),
            end: new THREE.Vector3(8.5, TREE_WORLD_OFFSET_Y + 5.1, -3.8),
            delay: 1250,
            duration: 1350,
            headScale: 0.42,
            color: 0xbfe8ff
          }
        ];

        function makeMeteor(config) {
          const trailSegmentCount = config.trailSegmentCount || 28;
          const trailPositions = new Float32Array(trailSegmentCount * 3);
          const trailFade = new Float32Array(trailSegmentCount);
          for (let i = 0; i < trailSegmentCount; i += 1) {
            trailFade[i] = i / (trailSegmentCount - 1);
          }
          const trailGeometry = new THREE.BufferGeometry();
          trailGeometry.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
          trailGeometry.setAttribute("aTrail", new THREE.BufferAttribute(trailFade, 1));
          const trailMaterial = new THREE.ShaderMaterial({
            uniforms: {
              uOpacity: { value: 0 },
              uColor: { value: new THREE.Color(config.color || 0xbfe8ff) }
            },
            vertexShader: `
              attribute float aTrail;
              uniform float uOpacity;
              varying float vAlpha;
              void main() {
                vAlpha = pow(1.0 - aTrail, 2.2) * uOpacity;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform vec3 uColor;
              varying float vAlpha;
              void main() {
                if (vAlpha < 0.008) discard;
                gl_FragColor = vec4(uColor * 1.8, vAlpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false
          });
          const trail = new THREE.Line(trailGeometry, trailMaterial);
          trail.frustumCulled = false;
          scene.add(trail);

          const headMaterial = new THREE.SpriteMaterial({
            map: flareTexture,
            color: config.color || 0xcdefff,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0
          });
          const head = new THREE.Sprite(headMaterial);
          head.scale.setScalar(config.headScale || 0.48);
          head.visible = false;
          scene.add(head);

          const trailSprites = Array.from({ length: config.comet ? 8 : 5 }, (_, spriteIndex) => {
            const sprite = new THREE.Sprite(headMaterial.clone());
            sprite.visible = false;
            sprite.scale.setScalar(0.12);
            sprite.userData.trailIndex = spriteIndex;
            scene.add(sprite);
            return sprite;
          });

          return {
            start: config.start ? config.start.clone() : new THREE.Vector3(),
            end: config.end ? config.end.clone() : new THREE.Vector3(),
            delay: config.delay || 0,
            duration: config.duration || 1200,
            headScale: config.headScale || 0.48,
            color: config.color || 0xbfe8ff,
            ambient: Boolean(config.ambient),
            comet: Boolean(config.comet),
            active: false,
            localStartedAt: 0,
            trail,
            trailMaterial,
            head,
            headMaterial,
            trailSprites,
            trailStep: config.comet ? 0.01 : 0.016
          };
        }

        const items = introConfigs.map((config) => makeMeteor(config));
        const ambientPool = Array.from({ length: 5 }, () =>
          makeMeteor({
            ambient: true,
            headScale: 0.46,
            duration: 1100,
            color: 0xd7f1ff
          })
        );
        const comet = makeMeteor({
          ambient: true,
          comet: true,
          headScale: 0.78,
          duration: 4200,
          trailSegmentCount: 42,
          color: 0xfff1c8
        });
        items.push(...ambientPool, comet);

        function paintMeteor(meteor, local) {
          const active = local >= 0 && local <= 1;
          meteor.trail.visible = active;
          meteor.head.visible = active;
          meteor.active = active;
          if (!active) {
            for (const sprite of meteor.trailSprites) sprite.visible = false;
            return;
          }

          const eased = 1 - Math.pow(1 - local, meteor.comet ? 1.35 : 3);
          const headPosition = meteor.start.clone().lerp(meteor.end, eased);
          meteor.head.position.copy(headPosition);
          meteor.head.scale.setScalar(meteor.headScale * (meteor.comet ? 1.15 : 1));
          meteor.headMaterial.opacity = Math.sin(local * Math.PI) * (meteor.comet ? 0.82 : 0.94);
          meteor.trailMaterial.uniforms.uOpacity.value =
            Math.sin(local * Math.PI) * (meteor.comet ? 0.62 : 0.9);

          const positions = meteor.trail.geometry.attributes.position;
          for (let i = 0; i < positions.count; i += 1) {
            const behind = THREE.MathUtils.clamp(eased - i * meteor.trailStep, 0, 1);
            const point = meteor.start.clone().lerp(meteor.end, behind);
            const sway = meteor.comet ? 0.08 : 0.025;
            point.y += Math.sin(i * 0.42 + local * 8) * sway;
            if (meteor.comet) point.x += Math.sin(i * 0.18 + local * 3.2) * 0.05;
            positions.setXYZ(i, point.x, point.y, point.z);
          }
          positions.needsUpdate = true;

          const fade = Math.sin(local * Math.PI);
          meteor.trailSprites.forEach((sprite, spriteIndex) => {
            const behind = THREE.MathUtils.clamp(
              eased - (spriteIndex + 1) * (meteor.comet ? 0.045 : 0.07),
              0,
              1
            );
            const point = meteor.start.clone().lerp(meteor.end, behind);
            sprite.position.copy(point);
            sprite.visible = behind > 0.02 && behind < eased;
            sprite.material.opacity = fade * (meteor.comet ? 0.28 : 0.38) * (1 - spriteIndex / meteor.trailSprites.length);
            sprite.material.color.copy(meteor.headMaterial.color);
            sprite.scale.setScalar(meteor.headScale * (0.42 - spriteIndex * 0.035));
          });
        }

        function spawnAmbientMeteor(now, asComet) {
          const meteor = asComet ? comet : ambientPool.find((entry) => !entry.active);
          if (!meteor || meteor.active) return;
          const fromLeft = Math.random() > 0.5;
          const startX = fromLeft ? -16 - Math.random() * 6 : 16 + Math.random() * 6;
          const startY = TREE_WORLD_OFFSET_Y + 7.4 + Math.random() * 5.2;
          const startZ = -8 - Math.random() * 8;
          const travelX = (fromLeft ? 1 : -1) * (10 + Math.random() * 12);
          const travelY = -(3.2 + Math.random() * 4.4);
          const travelZ = 1.2 + Math.random() * 3.4;
          meteor.start.set(startX, startY, startZ);
          meteor.end.set(startX + travelX, startY + travelY, startZ + travelZ);
          meteor.duration = asComet ? 3800 + Math.random() * 1400 : 980 + Math.random() * 720;
          meteor.headScale = asComet ? 1.05 : 0.48 + Math.random() * 0.32;
          meteor.color = asComet ? 0xfff1c8 : Math.random() > 0.45 ? 0xd7f1ff : 0xffe7a4;
          meteor.trailMaterial.uniforms.uColor.value.setHex(meteor.color);
          meteor.headMaterial.color.setHex(meteor.color);
          meteor.localStartedAt = now;
          meteor.active = true;
        }

        meteorSystem = {
          startedAt: 0,
          items,
          nextAmbientAt: 0,
          nextCometAt: 0,
          update(elapsedMilliseconds) {
            const time = elapsedMilliseconds - this.startedAt;
            for (const meteor of items) {
              if (meteor.ambient) {
                if (!meteor.active) {
                  meteor.trail.visible = false;
                  meteor.head.visible = false;
                  for (const sprite of meteor.trailSprites) sprite.visible = false;
                  continue;
                }
                paintMeteor(meteor, (elapsedMilliseconds - meteor.localStartedAt) / meteor.duration);
                continue;
              }
              paintMeteor(meteor, (time - meteor.delay) / meteor.duration);
            }

            if (this.startedAt <= 0) return;
            if (!this.nextAmbientAt) {
              this.nextAmbientAt = this.startedAt + 4200;
              this.nextCometAt = this.startedAt + 16000;
            }
            if (elapsedMilliseconds >= this.nextAmbientAt) {
              spawnAmbientMeteor(elapsedMilliseconds, false);
              this.nextAmbientAt = elapsedMilliseconds + 2400 + Math.random() * 3800;
            }
            if (elapsedMilliseconds >= this.nextCometAt) {
              spawnAmbientMeteor(elapsedMilliseconds, true);
              this.nextCometAt = elapsedMilliseconds + 22000 + Math.random() * 16000;
            }
          },
          isActive() {
            return items.some((meteor) => meteor.active || meteor.trail.visible);
          }
        };
      }

      createMeteorSystem();

      const starShape = new THREE.Shape();
      const outer = 0.43;
      const inner = 0.18;
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? outer : inner;
        const angle = (i / 10) * tau + Math.PI / 2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) starShape.moveTo(x, y);
        else starShape.lineTo(x, y);
      }
      starShape.closePath();

      const starGeometry = new THREE.ExtrudeGeometry(starShape, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.018,
        bevelSegments: 2
      });
      starGeometry.center();
      const starMaterial = new THREE.MeshStandardMaterial({
        color: 0xefdfaa,
        emissive: 0xd4af37,
        emissiveIntensity: 0,
        metalness: 0.82,
        roughness: 0.22,
        transparent: true,
        opacity: 0
      });
      star = new THREE.Mesh(starGeometry, starMaterial);
      star.position.set(0, TREE_BOTTOM_LOCAL + TREE_HEIGHT + 0.16, 0);
      star.renderOrder = 8;
      star.rotation.x = -0.08;
      star.visible = false;
      treeRotator.add(star);

      starLight = new THREE.PointLight(0xffe6a0, 0, 8, 2);
      starLight.position.copy(star.position);
      treeRotator.add(starLight);

      setLoaderStatus("正在准备…");
      await nextFrame();

      if (blenderTree) fitPhotoSlotsOutsideTree(blenderTree);

      photoGroup = new THREE.Group();
      treeRotator.add(photoGroup);
      const cardWidth = 0.46;
      const cardHeight = 0.66;
      const pictureWidth = cardWidth - 0.08;
      const pictureHeight = 0.48;
      const photoBackMaterial = new THREE.MeshStandardMaterial({
        color: 0x0b3d2e,
        emissive: 0x03100c,
        emissiveIntensity: 0.28,
        metalness: 0.2,
        roughness: 0.58
      });
      const textureLoader = new THREE.TextureLoader();

      // 关键：不设置 crossOrigin，允许 file:// 页面读取同目录图片。
      // 若强制 anonymous，部分浏览器会把本地文件当作跨域资源而拒绝。
      textureLoader.crossOrigin = undefined;

      for (let index = 0; index < photoSlots.length; index += 1) {
        const layout = photoSlots[index];
        const root = new THREE.Group();
        root.position.set(layout.x, layout.y, layout.z);
        root.rotation.y = layout.rotY;
        root.scale.setScalar(layout.scale);

        const frameMaterial = new THREE.MeshStandardMaterial({
          color: 0xd4af37,
          emissive: 0x5d4812,
          emissiveIntensity: 0.16,
          metalness: 0.92,
          roughness: 0.28
        });
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(cardWidth + 0.05, cardHeight + 0.05, 0.03),
          frameMaterial
        );
        root.add(frame);

        const paperMaterial = new THREE.MeshStandardMaterial({
          color: 0x08130f,
          emissive: 0x07120e,
          emissiveIntensity: 0.5,
          roughness: 0.62,
          metalness: 0.18
        });
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(cardWidth, cardHeight), paperMaterial);
        paper.position.z = 0.021;
        root.add(paper);

        const photoMaterial = new THREE.MeshBasicMaterial({
          map: makePlaceholderTexture(THREE, index),
          color: 0xffffff,
          // 只渲染正面，避免从卡片背面看到水平镜像的照片。
          side: THREE.FrontSide,
          toneMapped: false
        });
        const photo = new THREE.Mesh(
          new THREE.PlaneGeometry(pictureWidth, pictureHeight),
          photoMaterial
        );
        photo.position.set(0, 0.055, 0.036);
        photo.userData.photoFidelity = true;
        root.add(photo);

        const captionMaterial = new THREE.MeshBasicMaterial({
          map: makeCaptionTexture(THREE, index),
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide,
          toneMapped: false
        });
        const caption = new THREE.Mesh(
          new THREE.PlaneGeometry(pictureWidth, 0.07),
          captionMaterial
        );
        caption.position.set(0, -0.255, 0.037);
        caption.userData.photoFidelity = true;
        root.add(caption);

        const innerLine = new THREE.Mesh(
          new THREE.PlaneGeometry(pictureWidth + 0.014, pictureHeight + 0.012),
          new THREE.MeshBasicMaterial({
            color: 0xd4af37,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
            side: THREE.FrontSide,
            toneMapped: false
          })
        );
        innerLine.position.set(0, 0.055, 0.032);
        root.add(innerLine);

        // 背面使用独立的墨绿色卡纸，不再复用照片平面，因此从背后看不会镜像。
        const back = new THREE.Mesh(
          new THREE.PlaneGeometry(cardWidth, cardHeight),
          photoBackMaterial
        );
        back.position.z = -0.021;
        back.rotation.y = Math.PI;
        root.add(back);

        let domAnchor = null;
        let domCard = null;
        let domWindow = null;
        let cssObject = null;
        if (useDomPhotoCards) {
          domAnchor = document.createElement("div");
          domAnchor.className = "dom-photo-anchor";
          domCard = document.createElement("div");
          domCard.className = "dom-photo-card";
          domCard.innerHTML = `
            <div class="dom-photo-shell">
              <div class="dom-photo-window">
                <span class="dom-photo-placeholder">PHOTO ${String(index + 1).padStart(2, "0")}</span>
              </div>
              <span class="dom-photo-caption">NO. ${String(index + 1).padStart(2, "0")}</span>
            </div>
          `;
          domWindow = domCard.querySelector(".dom-photo-window");
          domAnchor.appendChild(domCard);
          cssObject = new CSS2DObject(domAnchor);
          root.add(cssObject);
        }

        // 卡片内部按绘制层级手动排序，聚焦时整体浮到最上层。
        frame.renderOrder = 10;
        paper.renderOrder = 11;
        back.renderOrder = 11;
        innerLine.renderOrder = 12;
        photo.renderOrder = 13;
        caption.renderOrder = 14;

        photoGroup.add(root);

        const scatterAngle = layout.rotY + (index % 2 === 0 ? 0.08 : -0.08);
        const homeRadius = Math.hypot(layout.x, layout.z);
        const scatterRadius = Math.max(3.82 + (index % 3) * 0.16, homeRadius + 0.78);
        const slot = {
          index,
          root,
          photo,
          caption,
          homePosition: root.position.clone(),
          homeQuaternion: root.quaternion.clone(),
          homeScale: layout.scale,
          scatterPosition: new THREE.Vector3(
            Math.sin(scatterAngle) * scatterRadius,
            layout.y + 0.58 + (index % 4) * 0.07,
            Math.cos(scatterAngle) * scatterRadius
          ),
          materials: [
            frameMaterial,
            paperMaterial,
            photoBackMaterial,
            innerLine.material,
            photoMaterial,
            captionMaterial
          ],
          meshes: [frame, paper, back, innerLine, photo, caption],
          domAnchor,
          domCard,
          domWindow,
          cssObject,
          layout,
          loaded: false,
          imageUrl: null,
          depthForeground: false
        };
        if (useDomPhotoCards) {
          for (const mesh of slot.meshes) mesh.visible = false;
          domCard.addEventListener("pointerdown", (event) => {
            event.stopPropagation();
          });
          domCard.addEventListener("pointerup", (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (slot.loaded && slot.imageUrl) {
              beginPhotoFocus(slot, { pinned: true });
            }
          });
        }
        photoSlotsBuilt.push(slot);

        const fileConfig = PHOTO_FILES[index];
        const url = photoFileUrl(fileConfig);
        textureLoader.load(
          url,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = true;
            slot.imageUrl = url;
            if (useDomPhotoCards) {
              const image = texture.image;
              image.className = "dom-photo-image";
              image.alt = "";
              slot.domWindow.replaceChildren(image);
              slot.domCard.classList.add("has-image");
              // 不把 file:// 图片上传到 WebGL，避免浏览器抛 SecurityError。
              texture.dispose();
            } else {
              texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
              texture.minFilter = THREE.LinearMipmapLinearFilter;
              texture.magFilter = THREE.LinearFilter;
              texture.generateMipmaps = true;
              coverTexture(texture, pictureWidth, pictureHeight);
              const previousMap = slot.photo.material.map;
              slot.photo.material.map = texture;
              slot.photo.material.needsUpdate = true;
              if (previousMap) previousMap.dispose();
            }
            slot.loaded = true;
            loadedPhotos += 1;
            settledPhotos += 1;
            setPhotoCount(loadedPhotos);
            finishPhotoSettling();
          },
          undefined,
          () => {
            // 缺图或扩展名不符时只保留占位，不让 TextureLoader 异常中断主渲染。
            settledPhotos += 1;
            finishPhotoSettling();
          }
        );
      }

      installPhotoTapControls();

      function finishPhotoSettling() {
        if (settledPhotos !== photoSlots.length) return;
        if (loadedPhotos < photoSlots.length) {
          showToast(
            `已载入 ${loadedPhotos} / ${PHOTO_FILES.length} 张照片，其余卡槽保留金色占位框。`,
            { duration: 5000 }
          );
        }
      }

      function makeDustTexture(THREEClass) {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 48;
        const context = canvas.getContext("2d");
        const gradient = context.createRadialGradient(24, 24, 0, 24, 24, 24);
        gradient.addColorStop(0, "rgba(255,255,255,1)");
        gradient.addColorStop(0.32, "rgba(255,245,214,0.76)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 48, 48);
        const texture = new THREEClass.CanvasTexture(canvas);
        texture.minFilter = THREEClass.LinearFilter;
        texture.magFilter = THREEClass.LinearFilter;
        texture.generateMipmaps = false;
        return texture;
      }

      function setForm(mode) {
        targetForm = mode === "nebula" ? 0 : 1;
      }

      function selectedSlotToScreenCenter() {
        const projected = new THREE.Vector3();
        let selected = null;
        let bestScore = Number.POSITIVE_INFINITY;

        for (const slot of photoSlotsBuilt) {
          slot.root.updateWorldMatrix(true, false);
          slot.root.getWorldPosition(projected);
          projected.project(camera);

          const distance = Math.hypot(projected.x, projected.y);
          const outsidePenalty = projected.z < -1 || projected.z > 1 ? 6 : 0;
          const loadedBonus = slot.loaded ? 0.035 : 0;
          const score = distance + outsidePenalty - loadedBonus;

          if (score < bestScore) {
            bestScore = score;
            selected = slot;
          }
        }
        return selected;
      }

      const photoHitWorld = new THREE.Vector3();
      const photoHitProjected = new THREE.Vector3();
      const photoHitQuaternion = new THREE.Quaternion();
      const photoHitNormal = new THREE.Vector3();
      const photoHitView = new THREE.Vector3();

      const photoRaycaster = new THREE.Raycaster();
      const photoPointer = new THREE.Vector2();

      function findPhotoSlotAtPoint(clientX, clientY) {
        if (!photoGroup || !photoGroup.visible) return null;
        const tapRadius = isPortrait() ? 58 : 50;
        photoPointer.x = (clientX / window.innerWidth) * 2 - 1;
        photoPointer.y = -(clientY / window.innerHeight) * 2 + 1;
        photoRaycaster.setFromCamera(photoPointer, camera);
        const hittable = [];
        for (const slot of photoSlotsBuilt) {
          if (!slot.loaded) continue;
          for (const mesh of slot.meshes) {
            if (mesh.visible) hittable.push(mesh);
          }
        }
        const hits = photoRaycaster.intersectObjects(hittable, false);
        if (hits.length) {
          const hitSlot = photoSlotsBuilt.find((slot) => slot.meshes.includes(hits[0].object));
          if (hitSlot?.loaded && hitSlot.imageUrl) return hitSlot;
        }

        let selected = null;
        let bestScore = Number.POSITIVE_INFINITY;

        for (const slot of photoSlotsBuilt) {
          if (!slot.loaded) continue;
          slot.root.updateWorldMatrix(true, false);
          slot.root.getWorldPosition(photoHitWorld);
          photoHitProjected.copy(photoHitWorld).project(camera);
          if (photoHitProjected.z < -1 || photoHitProjected.z > 1) continue;

          const screenX = (photoHitProjected.x * 0.5 + 0.5) * window.innerWidth;
          const screenY = (-photoHitProjected.y * 0.5 + 0.5) * window.innerHeight;
          const screenDistance = Math.hypot(clientX - screenX, clientY - screenY);
          if (screenDistance > tapRadius) continue;

          slot.root.getWorldQuaternion(photoHitQuaternion);
          photoHitNormal.set(0, 0, 1).applyQuaternion(photoHitQuaternion);
          photoHitView.copy(camera.position).sub(photoHitWorld).normalize();
          if (photoHitNormal.dot(photoHitView) < -0.15) continue;

          const score =
            screenDistance + camera.position.distanceTo(photoHitWorld) * 0.18;
          if (score < bestScore) {
            bestScore = score;
            selected = slot;
          }
        }
        return selected;
      }

      function installPhotoTapControls() {
        const canvas = renderer.domElement;
        canvas.addEventListener("pointerdown", (event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          photoTapStart = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            at: performance.now()
          };
        });
        canvas.addEventListener("pointercancel", () => {
          photoTapStart = null;
        });
        canvas.addEventListener("pointerup", (event) => {
          if (!photoTapStart || photoTapStart.id !== event.pointerId) return;
          const isTap =
            performance.now() - photoTapStart.at < 650 &&
            Math.hypot(event.clientX - photoTapStart.x, event.clientY - photoTapStart.y) < 16;
          photoTapStart = null;
          if (!isTap || pinchActive || !letterModal.hidden) return;
          const slot = findPhotoSlotAtPoint(event.clientX, event.clientY);
          if (slot) beginPhotoFocus(slot, { pinned: true });
          else tryOpenKeepsake(event.clientX, event.clientY);
        });
      }

      function setSlotDepth(slot, foreground) {
        const next = Boolean(foreground);
        if (slot.depthForeground === next) return;
        slot.depthForeground = next;
        for (const material of slot.materials) {
          material.depthTest = !next;
          material.needsUpdate = true;
        }
        for (const mesh of slot.meshes) {
          mesh.renderOrder = next ? 50 + (mesh.renderOrder % 50) : mesh.renderOrder % 50;
        }
      }

      function applyPhotoPreviewTransform() {
        if (
          activePhotoAdjustmentIndex === null ||
          !photoFocusImage.naturalWidth ||
          !photoFocusImage.naturalHeight
        ) {
          return;
        }

        const adjustment = getPhotoAdjustment(activePhotoAdjustmentIndex);
        const rotation = adjustment.rotation;
        const quarterTurn = rotation === 90 || rotation === 270;
        const naturalWidth = photoFocusImage.naturalWidth;
        const naturalHeight = photoFocusImage.naturalHeight;
        const fitWidth = quarterTurn ? naturalHeight : naturalWidth;
        const fitHeight = quarterTurn ? naturalWidth : naturalHeight;
        const stageWidth = Math.max(1, photoPreviewStage.clientWidth);
        const stageHeight = Math.max(1, photoPreviewStage.clientHeight);
        const scale = Math.min(stageWidth / fitWidth, stageHeight / fitHeight) * 0.985;

        photoFocusImage.style.width = `${naturalWidth * scale}px`;
        photoFocusImage.style.height = `${naturalHeight * scale}px`;
        photoFocusImage.style.transform =
          `rotate(${rotation}deg) scaleX(${adjustment.flipX}) scaleY(${adjustment.flipY})`;
      }

      function schedulePhotoPreviewTransform() {
        window.cancelAnimationFrame(photoPreviewFitFrame);
        photoPreviewFitFrame = window.requestAnimationFrame(() => {
          photoPreviewFitFrame = 0;
          applyPhotoPreviewTransform();
        });
      }

      function setPhotoPreviewContent(slot) {
        activePhotoAdjustmentIndex = slot.index;
        photoFocusImage.alt = `照片 ${String(slot.index + 1).padStart(2, "0")}`;
        photoFocusImage.src = slot.imageUrl;
        photoFocusCaption.textContent =
          `NO. ${String(slot.index + 1).padStart(2, "0")}`;
        schedulePhotoPreviewTransform();
      }

      photoFocusImage.addEventListener("load", schedulePhotoPreviewTransform);
      photoTransformButtons.forEach((button) => {
        button.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (activePhotoAdjustmentIndex === null || !photoViewPinned) return;

          const adjustment = getPhotoAdjustment(activePhotoAdjustmentIndex);
          switch (button.dataset.photoAction) {
            case "rotate-left":
              adjustment.rotation = (adjustment.rotation - 90 + 360) % 360;
              break;
            case "rotate-right":
              adjustment.rotation = (adjustment.rotation + 90) % 360;
              break;
            case "flip-x":
              adjustment.flipX *= -1;
              break;
            case "flip-y":
              adjustment.flipY *= -1;
              break;
            case "reset":
              Object.assign(adjustment, createDefaultPhotoAdjustment());
              break;
          }
          setPhotoAdjustment(activePhotoAdjustmentIndex, adjustment);
          applyPhotoPreviewTransform();
          schedulePhotoPreviewTransform();
        });
      });

      function nextLoadedPhotoSlot(currentSlot, direction = 1) {
        if (!currentSlot || !photoSlotsBuilt.length) return null;
        const step = direction < 0 ? -1 : 1;
        for (let offset = 1; offset <= photoSlotsBuilt.length; offset += 1) {
          const index =
            (currentSlot.index + step * offset + photoSlotsBuilt.length * 4) %
            photoSlotsBuilt.length;
          const candidate = photoSlotsBuilt[index];
          if (candidate?.loaded && candidate.imageUrl) return candidate;
        }
        return null;
      }

      function advancePinchPhoto(direction = 1) {
        if (!pinchActive || !focusTarget) return false;
        const nextSlot = nextLoadedPhotoSlot(focusTarget, direction);
        if (!nextSlot) return false;
        setSlotDepth(focusTarget, false);
        focusTarget = nextSlot;
        lastPinchPhotoIndex = nextSlot.index;
        setSlotDepth(nextSlot, true);
        setPhotoPreviewContent(nextSlot);
        return true;
      }

      function beginPhotoFocus(slot = null, options = {}) {
        const requestedSlot = slot || null;
        if (pinchActive) {
          if (!requestedSlot || requestedSlot === focusTarget) return;
          setSlotDepth(focusTarget, false);
          focusTarget = requestedSlot;
          setSlotDepth(focusTarget, true);
          photoViewPinned = Boolean(options.pinned);
          photoFocusOverlay.classList.toggle("pinned", photoViewPinned);
          if (!photoViewPinned) lastPinchPhotoIndex = focusTarget.index;
          setPhotoPreviewContent(focusTarget);
          return;
        }
        // 永远选当前投影下离屏幕中心最近的一张，因此即使正面没有照片，
        // 捏合也会聚焦到最近卡槽，不会出现“无照片可聚焦”的死路。
        const previousPinchSlot =
          lastPinchPhotoIndex === null ? null : photoSlotsBuilt[lastPinchPhotoIndex];
        focusTarget =
          requestedSlot ||
          (previousPinchSlot
            ? nextLoadedPhotoSlot(previousPinchSlot)
            : selectedSlotToScreenCenter());
        focusTarget = focusTarget || selectedSlotToScreenCenter();
        if (!focusTarget) return;
        if (!focusTarget.loaded || !focusTarget.imageUrl) {
          showToast("这张照片尚未载入。", { duration: 2800 });
          return;
        }
        if (requestedSlot) lastPinchPhotoIndex = focusTarget.index;
        pinchActive = true;
        photoViewPinned = Boolean(options.pinned);
        photoFocusOverlay.classList.toggle("pinned", photoViewPinned);
        if (!photoViewPinned) lastPinchPhotoIndex = focusTarget.index;
        setSlotDepth(focusTarget, true);
        setPhotoPreviewContent(focusTarget);
        photoFocusOverlay.setAttribute("aria-hidden", "false");
        setHandStatus("切换照片");
      }

      function endPhotoFocus(force = false) {
        // 点击查看会保持到用户主动关闭；捏合预览仍然在松手后自动归位。
        if (photoViewPinned && !force) return;
        pinchActive = false;
        photoViewPinned = false;
        photoFocusOverlay.classList.remove("pinned");
        autoRotateResumeAt = performance.now() + 650;
        setHandStatus(cameraReady ? "手势已连接" : "触摸模式", !cameraReady);
      }

      photoFocusClose.addEventListener("click", (event) => {
        event.stopPropagation();
        endPhotoFocus(true);
      });
      photoFocusOverlay.addEventListener("click", (event) => {
        if (event.target === photoFocusOverlay) endPhotoFocus(true);
      });
      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && pinchActive) endPhotoFocus(true);
      });
      window.addEventListener("keydown", (event) => {
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) return;
        if (!letterModal.hidden || !photoManagerModal.hidden) return;
        const key = event.key;
        if (key === "h" || key === "H") {
          document.body.classList.toggle("ui-hidden");
          return;
        }
        if (key === "t" || key === "T") {
          if (pinchActive) endPhotoFocus(true);
          setForm("tree");
          setHandStatus("成树");
          return;
        }
        if (key === "s" || key === "S") {
          setForm("nebula");
          setHandStatus("碎片");
          return;
        }
        if ((key === "ArrowRight" || key === "ArrowLeft") && pinchActive) {
          event.preventDefault();
          advancePinchPhoto(key === "ArrowLeft" ? -1 : 1);
          return;
        }
        if (key === "c" || key === "C") {
          const link = document.createElement("a");
          link.download = "noel-christmas-tree.png";
          link.href = renderer.domElement.toDataURL("image/png");
          link.click();
        }
      });

      const lookHelper = new THREE.Object3D();
      const focusPosition = new THREE.Vector3();
      const cameraDirection = new THREE.Vector3();
      const faceQuaternion = new THREE.Quaternion();
      const restQuaternion = new THREE.Quaternion();
      const restPosition = new THREE.Vector3();
      const photoFaceWorld = new THREE.Vector3();
      const domWorldPosition = new THREE.Vector3();
      const focusPositionLocal = new THREE.Vector3();
      const parentWorldQuaternion = new THREE.Quaternion();

      function photoScatterAmount() {
        return 1 - THREE.MathUtils.smoothstep(currentForm, 0.1, 0.94);
      }

      function writePhotoRestPosition(slot, scatterAmount, floatY, target) {
        target.set(
          THREE.MathUtils.lerp(slot.homePosition.x, slot.scatterPosition.x, scatterAmount),
          THREE.MathUtils.lerp(slot.homePosition.y, slot.scatterPosition.y, scatterAmount) + floatY,
          THREE.MathUtils.lerp(slot.homePosition.z, slot.scatterPosition.z, scatterAmount)
        );
        return target;
      }

      function writePhotoFaceQuaternion(slot, target) {
        slot.root.updateWorldMatrix(true, false);
        slot.root.getWorldPosition(photoFaceWorld);
        lookHelper.position.copy(photoFaceWorld);
        lookHelper.quaternion.identity();
        lookHelper.lookAt(camera.position);
        photoGroup.getWorldQuaternion(parentWorldQuaternion);
        parentWorldQuaternion.invert();
        target.copy(parentWorldQuaternion).multiply(lookHelper.quaternion);
        return target;
      }

      function updatePhotoFocusOverlay() {
        const canShow =
          Boolean(focusTarget && focusTarget.loaded && focusTarget.imageUrl) &&
          focusBlend > 0.35;
        const reveal = canShow
          ? THREE.MathUtils.smoothstep(focusBlend, 0.35, 0.96)
          : 0;

        photoFocusOverlay.style.opacity = String(reveal);
        photoFocusOverlay.classList.toggle("show", reveal > 0.001);
        photoFocusOverlay.setAttribute("aria-hidden", reveal > 0.001 ? "false" : "true");
        photoFocusOverlay.querySelector(".photo-focus-card").style.transform =
          `scale(${(0.88 + reveal * 0.12).toFixed(4)})`;

        if (focusTarget) {
          focusTarget.root.visible = reveal < 0.94;
        }
        if (reveal <= 0.001) {
          if (focusTarget) focusTarget.root.visible = true;
        }
      }

      function updateDomCard(slot, isSelected, eased) {
        if (!slot.domCard) return;
        slot.root.getWorldPosition(domWorldPosition);
        const baseDistance = isPortrait() ? 14.4 : 12.25;
        const distance = Math.max(0.6, camera.position.distanceTo(domWorldPosition));
        const perspectiveScale = baseDistance / distance;
        const rootScale = slot.root.scale.x / slot.homeScale;
        const focusEase = isSelected ? eased : 0;
        const tilt = slot.layout.rotY * 7 * (1 - focusEase);
        const scale = perspectiveScale * rootScale;

        slot.domCard.style.transform =
          `translate(-50%, -50%) scale(${scale.toFixed(4)}) rotate(${tilt.toFixed(3)}deg)`;
        slot.domAnchor.style.zIndex = isSelected
          ? "1000"
          : String(Math.max(1, Math.round(900 - distance * 10)));
        if (slot.cssObject) {
          slot.cssObject.renderOrder = isSelected
            ? 10000
            : Math.max(1, Math.round(900 - distance * 10));
        }
      }

      function updatePhotoFocus(delta) {
        const now = performance.now();
        const desiredBlend = pinchActive ? 1 : 0;
        const damping = 1 - Math.exp(-delta * 6.2);
        focusBlend += (desiredBlend - focusBlend) * damping;
        const eased = focusBlend * focusBlend * (3 - 2 * focusBlend);
        const timestamp = now * 0.001;

        camera.getWorldDirection(cameraDirection);
        focusPosition.copy(camera.position).addScaledVector(cameraDirection, isPortrait() ? 4.8 : 4.25);
        photoGroup.updateWorldMatrix(true, false);
        focusPositionLocal.copy(focusPosition);
        photoGroup.worldToLocal(focusPositionLocal);
        photoGroup.getWorldQuaternion(parentWorldQuaternion);
        parentWorldQuaternion.invert();

        const scatterAmount = photoScatterAmount();
        for (const slot of photoSlotsBuilt) {
          const isSelected = slot === focusTarget && focusBlend > 0.002;
          const floatY = Math.sin(timestamp * (isSelected ? 1.35 : 0.9) + slot.index * 1.8) *
            (isSelected ? 0.012 : 0.018 + scatterAmount * 0.07);
          writePhotoRestPosition(slot, scatterAmount, floatY, restPosition);
          if (scatterAmount > 0.02) writePhotoFaceQuaternion(slot, restQuaternion);
          else restQuaternion.copy(slot.homeQuaternion);
          const restScale = slot.homeScale * (1 + scatterAmount * 0.46);

          if (isSelected) {
            slot.root.position.set(
              THREE.MathUtils.lerp(restPosition.x, focusPositionLocal.x, eased),
              THREE.MathUtils.lerp(restPosition.y, focusPositionLocal.y + floatY, eased),
              THREE.MathUtils.lerp(restPosition.z, focusPositionLocal.z, eased)
            );

            lookHelper.position.copy(focusPosition);
            lookHelper.position.y += floatY;
            lookHelper.quaternion.identity();
            lookHelper.lookAt(camera.position);
            faceQuaternion.copy(parentWorldQuaternion).multiply(lookHelper.quaternion);
            slot.root.quaternion.slerpQuaternions(restQuaternion, faceQuaternion, eased);

            const scale = THREE.MathUtils.lerp(restScale, slot.homeScale * FOCUS_SCALE, eased);
            slot.root.scale.setScalar(scale);
          } else {
            const returnSpeed = 1 - Math.exp(-delta * 10);
            slot.root.position.x += (restPosition.x - slot.root.position.x) * returnSpeed;
            slot.root.position.y += (restPosition.y - slot.root.position.y) * returnSpeed;
            slot.root.position.z += (restPosition.z - slot.root.position.z) * returnSpeed;
            slot.root.quaternion.slerp(restQuaternion, returnSpeed);
            const currentScale = slot.root.scale.x;
            slot.root.scale.setScalar(
              currentScale + (restScale - currentScale) * returnSpeed
            );
            const keepForeground = scatterAmount > 0.42;
            if (slot === focusTarget && focusBlend < 0.01) {
              setSlotDepth(slot, keepForeground);
            } else if (slot !== focusTarget) {
              setSlotDepth(slot, keepForeground);
            }
          }
          updateDomCard(slot, isSelected, eased);
        }

        if (!pinchActive && focusBlend < 0.008) {
          focusBlend = 0;
          if (focusTarget) {
            setSlotDepth(focusTarget, photoScatterAmount() > 0.42);
            focusTarget.root.visible = true;
            focusTarget = null;
          }
        }
        updatePhotoFocusOverlay();
      }

      function landmarkDistance(first, second) {
        const z1 = first.z || 0;
        const z2 = second.z || 0;
        return Math.hypot(first.x - second.x, first.y - second.y, z1 - z2);
      }

      function classifyGesture(landmarks) {
        if (!landmarks || landmarks.length < 21) return null;

        const wrist = landmarks[0];
        const middleMcp = landmarks[9];
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const palmLength = Math.max(0.06, landmarkDistance(wrist, middleMcp));
        const pinchDistance = landmarkDistance(thumbTip, indexTip);

        function fingerIsExtended(mcpIndex, pipIndex, tipIndex) {
          const mcp = landmarks[mcpIndex];
          const pip = landmarks[pipIndex];
          const tip = landmarks[tipIndex];
          const segmentX = pip.x - mcp.x;
          const segmentY = pip.y - mcp.y;
          const straightX = tip.x - pip.x;
          const straightY = tip.y - pip.y;
          const dot = segmentX * straightX + segmentY * straightY;
          const segmentLength = Math.hypot(segmentX, segmentY);
          const tipLength = Math.hypot(straightX, straightY);
          return dot > 0 && tipLength > segmentLength * 0.72;
        }

        const extended = [
          fingerIsExtended(5, 6, 8),
          fingerIsExtended(9, 10, 12),
          fingerIsExtended(13, 14, 16),
          fingerIsExtended(17, 18, 20)
        ];
        const extendedCount = extended.filter(Boolean).length;
        const indexExtended = extended[0];
        const thumbExtended =
          landmarkDistance(landmarks[4], landmarks[2]) >
          landmarkDistance(landmarks[3], landmarks[2]) * 1.04;

        // 捏合优先。除以手掌长度可抵消手离镜头远近的影响；
        // 同时要求至少一根其他手指有伸展迹象，避免握拳被误判成捏合。
        const pinchByRatio = pinchDistance / palmLength < PINCH_RATIO_THRESHOLD;
        const pinchByDistance = pinchDistance < PINCH_ABSOLUTE_THRESHOLD;
        const notFistLike = indexExtended || extendedCount >= 2;
        if ((pinchByRatio || pinchByDistance) && notFistLike) {
          return "pinch";
        }

        // 保留食指识别结果用于兼容旧调试接口，正式交互改由张开的手掌控制跟随。
        if (extended[0] && !extended[1] && !extended[2] && !extended[3]) {
          return "point";
        }

        if (extendedCount >= 3 && (thumbExtended || extendedCount === 4)) {
          return "open";
        }
        if (extendedCount <= 1) {
          return "fist";
        }
        return null;
      }

      function updateModeGesture(gesture) {
        if (gesture !== "fist" && gesture !== "open") {
          gestureCandidate = null;
          gestureStreak = 0;
          return;
        }
        if (gestureCandidate === gesture) {
          gestureStreak += 1;
        } else {
          gestureCandidate = gesture;
          gestureStreak = 1;
        }
        const requiredFrames =
          gesture === "open" ? OPEN_GESTURE_HOLD_FRAMES : GESTURE_HOLD_FRAMES;
        if (gestureStreak >= requiredFrames) {
          if (gesture === "fist" && pinchActive) endPhotoFocus(true);
          setForm(gesture === "fist" ? "tree" : "nebula");
          setHandStatus(gesture === "fist" ? "握拳 · 成树" : "张手 · 碎片");
          gestureStreak = 0;
        }
      }

      function endPalmGesture() {
        if (!palmGestureActive) return;
        palmGestureActive = false;
        palmLastX = null;
        autoRotateResumeAt = performance.now() + 950;
      }

      function palmCenter(landmarks) {
        return { x: landmarks[9]?.x ?? landmarks[0].x };
      }

      function updatePalmGesture(landmarks) {
        const center = palmCenter(landmarks);
        if (!palmGestureActive) {
          palmGestureActive = true;
          palmLastX = center.x;
          setHandStatus("手掌旋转");
          return false;
        }

        const deltaX = center.x - palmLastX;
        palmLastX = center.x;
        if (Math.abs(deltaX) < PALM_MOVE_DEAD_ZONE) return false;

        // 只取横向位移，旋转包含照片卡槽的整个树体。
        treeRotator.rotation.y += deltaX * PALM_ROTATION_SENSITIVITY;
        autoRotateResumeAt = performance.now() + 950;
        setHandStatus("手掌旋转");
        return true;
      }

      function endPointGesture() {
        if (!pointGestureActive) return;
        pointGestureActive = false;
        pointLastX = null;
        autoRotateResumeAt = performance.now() + 700;
      }

      function updatePointGesture(landmarks) {
        const x = landmarks[8].x;
        if (!pointGestureActive) {
          pointGestureActive = true;
          pointLastX = x;
          setHandStatus("食指旋转");
          return;
        }

        const deltaX = x - pointLastX;
        pointLastX = x;
        if (Math.abs(deltaX) < 0.008) return;
        treeRotator.rotation.y += deltaX * POINT_ROTATION_SENSITIVITY;
        autoRotateResumeAt = performance.now() + 900;
        setHandStatus("食指旋转");
      }

      function updatePinchGesture(gesture) {
        if (gesture === "pinch") {
          pinchStreak += 1;
          pinchReleaseStreak = 0;
          if (!photoViewPinned && pinchStreak >= PINCH_HOLD_FRAMES) {
            if (growthProgress > 0.92) {
              beginPhotoFocus();
            }
          }
        } else {
          pinchStreak = 0;
          if (pinchActive && !photoViewPinned) {
            pinchReleaseStreak += 1;
            if (pinchReleaseStreak >= 2) {
              endPhotoFocus();
            }
          }
        }
      }

      function processHandFrame(now) {
        if (debugHandsPaused) return;
        if (!cameraReady || !handLandmarker || videoEl.readyState < 2) return;
        const interval = handDelegate === "GPU" ? 46 : 95;
        if (now - lastHandTime < interval) return;
        if (videoEl.currentTime === lastVideoTime) return;
        lastHandTime = now;
        lastVideoTime = videoEl.currentTime;

        let result;
        try {
          result = handLandmarker.detectForVideo(videoEl, now);
        } catch (error) {
          switchToManual("手势追踪中断，已切换触摸拖拽模式。");
          return;
        }

        const landmarks = result?.landmarks?.[0];
        if (!landmarks) {
          endPalmGesture();
          endPointGesture();
          missingHandFrames += 1;
          if (pinchActive && !photoViewPinned && missingHandFrames >= 3) {
            endPhotoFocus();
          }
          if (missingHandFrames === 12) {
            setHandStatus("手势已连接");
          }
          return;
        }

        missingHandFrames = 0;
        const gesture = classifyGesture(landmarks);
        updatePinchGesture(gesture);
        if (gesture === "open" && !pinchActive) {
          const movingPalm = updatePalmGesture(landmarks);
          // 手掌移动优先；只有张手并保持静止时才进入“散开”。
          endPointGesture();
          updateModeGesture(movingPalm ? null : "open");
        } else if (gesture === "point" && !pinchActive) {
          endPalmGesture();
          updateModeGesture(null);
          updatePointGesture(landmarks);
        } else {
          endPalmGesture();
          endPointGesture();
          if (!pinchActive) updateModeGesture(gesture);
        }
      }

      async function createHandLandmarker(FilesetResolver, HandLandmarker, wasmBase) {
        const vision = await FilesetResolver.forVisionTasks(
          wasmBase
        );
        const options = {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        };

        try {
          handDelegate = "GPU";
          return await HandLandmarker.createFromOptions(vision, options);
        } catch (gpuError) {
          // 个别移动浏览器没有可用的 WebGL delegate，自动退回 CPU。
          handDelegate = "CPU";
          options.baseOptions.delegate = "CPU";
          return await HandLandmarker.createFromOptions(vision, options);
        }
      }

      async function startHandTracking() {
        if (handStarting || cameraReady) return;
        handStarting = true;
        setHandStatus("等待手势");

        try {
          if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("Camera API unavailable");
          }

          cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: "user",
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { ideal: 30, max: 30 }
            }
          });

          videoEl.srcObject = cameraStream;
          await videoEl.play();
          setHandStatus("连接手势");

          // MediaPipe 使用直接 URL，并准备备用 CDN；即使失败，3D 树仍保持可拖拽。
          let visionModule;
          let visionConfig = null;
          const visionSources = [
            {
              moduleUrl:
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs",
              wasmBase:
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
            },
            {
              moduleUrl:
                "https://unpkg.com/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs",
              wasmBase:
                "https://unpkg.com/@mediapipe/tasks-vision@0.10.14/wasm"
            }
          ];
          for (const source of visionSources) {
            try {
              visionModule = await import(source.moduleUrl);
              visionConfig = source;
              break;
            } catch (error) {
              // 继续尝试下一个 MediaPipe CDN。
            }
          }
          if (!visionModule || !visionConfig) {
            throw new Error("Gesture CDN unavailable");
          }

          handLandmarker = await createHandLandmarker(
            visionModule.FilesetResolver,
            visionModule.HandLandmarker,
            visionConfig.wasmBase
          );
          cameraReady = true;
          setHandStatus("手势已连接");
          showToast("手势已连接：握拳成树，张手旋转，食指旋转，捏合看照片。", { duration: 4300 });
        } catch (error) {
          cameraReady = false;
          stopCameraStream();
          switchToManual("摄像头或手势服务不可用，可使用触摸 / 鼠标拖拽旋转。");
        } finally {
          handStarting = false;
        }
      }

      function stopCameraStream() {
        if (!cameraStream) return;
        for (const track of cameraStream.getTracks()) {
          track.stop();
        }
        cameraStream = null;
        videoEl.srcObject = null;
      }

      function switchToManual(message) {
        cameraReady = false;
        if (handLandmarker) {
          try {
            handLandmarker.close();
          } catch (error) {
            // 已经释放时忽略。
          }
          handLandmarker = null;
        }
        stopCameraStream();
        endPalmGesture();
        endPointGesture();
        if (!photoViewPinned) pinchActive = false;
        pinchStreak = 0;
        pinchReleaseStreak = 0;
        enterManualMode(message);
      }

      function onResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const pixelRatio = targetPixelRatio();

        camera.aspect = width / height;
        camera.fov = isPortrait() ? 50 : 42;
        camera.updateProjectionMatrix();

        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(width, height);
        if (auroraSystem) auroraSystem.setResolution(renderer);
        composer.setPixelRatio(pixelRatio);
        composer.setSize(width, height);
        if (bloomPass) bloomPass.setSize(width, height);
        if (particleMaterial) particleMaterial.uniforms.uDpr.value = pixelRatio;
        if (snowMaterial?.uniforms.uDpr) snowMaterial.uniforms.uDpr.value = pixelRatio;
        if (starlightMaterial) starlightMaterial.uniforms.uDpr.value = pixelRatio;
        if (nightSkySystem) nightSkySystem.setDpr(pixelRatio);
        if (groundSparkleMaterial) groundSparkleMaterial.uniforms.uDpr.value = pixelRatio;
        if (cssRenderer) cssRenderer.setSize(width, height);
        if (activePhotoAdjustmentIndex !== null) schedulePhotoPreviewTransform();
      }

      window.addEventListener("resize", onResize);
      window.addEventListener("orientationchange", () => {
        window.setTimeout(onResize, 180);
      });

      const clock = new THREE.Clock();

      function renderPhotoFidelityPass() {
        if (useDomPhotoCards || !photoGroup || !photoGroup.visible) return;

        const previousAutoClear = renderer.autoClear;
        const previousAutoClearColor = renderer.autoClearColor;
        const previousAutoClearDepth = renderer.autoClearDepth;
        const previousToneMapping = renderer.toneMapping;
        const scattered = photoScatterAmount() > 0.42;
        const previousDepth = [];
        for (const slot of photoSlotsBuilt) {
          previousDepth.push({
            photo: slot.photo.material.depthTest,
            caption: slot.caption.material.depthTest
          });
          if (scattered) {
            slot.photo.material.depthTest = false;
            slot.caption.material.depthTest = false;
          }
        }

        renderer.setRenderTarget(null);
        renderer.autoClear = false;
        renderer.autoClearColor = false;

        if (!scattered && blenderTree && blenderTree.visible) {
          const colorWriteState = [];
          blenderTree.traverse((object) => {
            if (!object.isMesh) return;
            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];
            for (const material of materials) {
              if (!material) continue;
              colorWriteState.push([material, material.colorWrite]);
              material.colorWrite = false;
            }
          });
          renderer.autoClearDepth = true;
          renderer.clearDepth();
          renderer.render(blenderTree, camera);
          for (const [material, colorWrite] of colorWriteState) {
            material.colorWrite = colorWrite;
          }
        }

        renderer.autoClearDepth = false;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.render(photoGroup, camera);

        renderer.toneMapping = previousToneMapping;
        renderer.autoClear = previousAutoClear;
        renderer.autoClearColor = previousAutoClearColor;
        renderer.autoClearDepth = previousAutoClearDepth;
        photoSlotsBuilt.forEach((slot, index) => {
          slot.photo.material.depthTest = previousDepth[index].photo;
          slot.caption.material.depthTest = previousDepth[index].caption;
        });
      }

      function renderSceneFrame() {
        composer.render();
        renderPhotoFidelityPass();
        if (cssRenderer) cssRenderer.render(scene, camera);
      }

      function animate() {
        if (scenePaused) return;
        animationFrame = requestAnimationFrame(animate);
        const delta = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;
        const now = performance.now();

        if (!sceneStartedAt) {
          sceneStartedAt = now + 100;
          if (meteorSystem) meteorSystem.startedAt = sceneStartedAt + 120;
        }
        if (!introUnlocked && debugGrowthOverride === null) {
          growthProgress = 0;
          assemblyProgress = 0;
          growthStartedAt = 0;
          assemblyStartedAt = 0;
          growthElapsed = 0;
          assemblyElapsed = 0;
        } else if (debugGrowthOverride === null) {
          if (!growthStartedAt) {
            growthStartedAt = now + 280;
            assemblyStartedAt = now + 160;
          }
          const growthRaw = THREE.MathUtils.clamp(
            (now - growthStartedAt) / (GROWTH_DURATION_SECONDS * 1000),
            0,
            1
          );
          growthProgress = growthRaw;
          const assemblyRaw = THREE.MathUtils.clamp(
            (now - assemblyStartedAt) / 5200,
            0,
            1
          );
          assemblyProgress = 1 - Math.pow(1 - assemblyRaw, 3);
        } else {
          growthProgress = debugGrowthOverride;
          assemblyProgress = debugGrowthOverride;
        }

        const bodyProgress = THREE.MathUtils.clamp(growthProgress / GROWTH_BODY_END, 0, 1);
        const starProgress = THREE.MathUtils.clamp(
          (growthProgress - GROWTH_STAR_START) / (1 - GROWTH_STAR_START),
          0,
          1
        );
        const starEase =
          starProgress <= 0 ? 0 : 1 - Math.pow(1 - starProgress, 3);
        const starGlow = starEase * (0.82 + 0.18 * Math.sin(Math.min(starProgress, 1) * Math.PI));

        currentForm += (targetForm - currentForm) * (1 - Math.exp(-delta * 3.8));
        particleMaterial.uniforms.uForm.value = currentForm;
        particleMaterial.uniforms.uTime.value = elapsed;
        particleMaterial.uniforms.uGrowth.value = growthProgress;
        particleMaterial.uniforms.uAssembly.value = usingPhotoParticles
          ? 1
          : assemblyProgress;
        ornamentSystem.update(elapsed, growthProgress, assemblyProgress, currentForm);
        if (starlightMaterial) {
          starlightMaterial.uniforms.uTime.value = elapsed;
          starlightMaterial.uniforms.uGrowth.value = growthProgress;
        }
        if (groundSparkleMaterial) {
          groundSparkleMaterial.uniforms.uTime.value = elapsed;
        }
        for (const entry of auroraLights) {
          entry.light.intensity =
            entry.base + Math.sin(elapsed * 0.55 + entry.phase) * entry.swing;
        }
        if (treeLightRayGroup) {
          treeLightRayGroup.visible = layeredGrowth(growthProgress) > 0.72;
          for (const material of treeLightRayMaterials) {
            material.uniforms.uTime.value = elapsed;
          }
        }
        if (meteorSystem) meteorSystem.update(now);
        if (nightSkySystem) nightSkySystem.update(elapsed);

        const photoReveal =
          THREE.MathUtils.smoothstep(assemblyProgress, 0.18, 0.62) *
          THREE.MathUtils.smoothstep(starEase, 0.35, 1);
        photoGroup.visible = photoReveal > 0.01;
        if (cssRenderer) {
          cssRenderer.domElement.style.opacity = String(photoReveal);
        }

        if (blenderTree) {
          const layerReveal = bodyProgress;
          const formed = THREE.MathUtils.smoothstep(currentForm, 0.18, 0.9);
          blenderTree.visible = layerReveal > 0.01 && formed > 0.02;
          const fitScale = blenderTree.userData.fitScale || 1;
          blenderTree.scale.setScalar(fitScale);
          treeRotator.updateMatrixWorld(true);
          spiralTreeInvUniform.value.copy(treeRotator.matrixWorld).invert();
          spiralGrowthUniform.value =
            bodyProgress >= 0.999 || formed < 0.9
              ? 1
              : Math.max(0.001, bodyProgress - 0.016);
          growthSpiral?.update(layerReveal, elapsed, formed);
          if (Math.abs(formed - lastFormedOpacity) > 0.008 || formed >= 0.999) {
            const restoreOpaque = formed >= 0.999 && lastFormedOpacity < 0.999;
            if (formed < 0.999 || restoreOpaque) {
              for (const material of treeMaterialEntries) {
                const needle = (material.name || "").includes("Needle");
                const starMat = material.userData.skipSpiralGrowth;
                if (starMat) continue;
                material.transparent = formed < 0.98;
                material.opacity = formed;
                material.alphaTest = needle ? material.userData.baseAlphaTest || 0.32 : 0;
                material.depthWrite = formed > 0.72;
              }
            }
            lastFormedOpacity = formed;
          }
          for (const mesh of treeStarMeshes) {
            const baseScale = mesh.userData.baseScale;
            if (baseScale) mesh.scale.copy(baseScale);
            let underMainTree = false;
            let node = mesh;
            while (node) {
              if (node === blenderTree) {
                underMainTree = true;
                break;
              }
              node = node.parent;
            }
            if (underMainTree) {
              mesh.visible = false;
              continue;
            }
            mesh.visible = starEase > 0.012 && formed > 0.85;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
              if (!material) continue;
              material.emissiveIntensity = 0.22 + starGlow * 0.7 + Math.sin(elapsed * 2.4) * 0.08 * starEase;
              if (starEase < 0.999) {
                material.transparent = true;
                material.opacity = starEase;
                material.depthWrite = false;
                material.userData.starSettled = false;
              } else if (!material.userData.starSettled) {
                material.transparent = false;
                material.opacity = 1;
                material.depthWrite = true;
                material.userData.starSettled = true;
              }
            }
          }
          treeTopper?.update(elapsed, starEase, formed);
          starBurst?.update(starProgress * 1.25);
        }
        if (treeFragments) {
          treeFragments.update(elapsed, currentForm, growthProgress);
        }
        if (treeReflection && blenderTree) {
          const reflectionFade = THREE.MathUtils.smoothstep(growthProgress, 0.94, 1);
          const reflectionReady =
            !isMobileScene &&
            !lowPowerScene &&
            blenderTree.visible &&
            currentForm > 0.9 &&
            growthProgress > 0.84;
          treeReflection.visible = reflectionReady;
          if (treeReflectionGround) {
            treeReflectionGround.visible = reflectionReady && reflectionFade > 0.01;
            treeReflectionGround.material.opacity = 0.2 * reflectionFade;
          }
          treeReflection.userData.tree.scale.copy(blenderTree.scale);
          if (reflectionReady && reflectionFade < 0.999) {
            treeReflection.userData.tree.traverse((object) => {
              if (!object.isMesh) return;
              const materials = Array.isArray(object.material)
                ? object.material
                : [object.material];
              for (const material of materials) {
                if (!material) continue;
                const nextOpacity = (material.userData.baseOpacity || 0.52) * reflectionFade;
                if (Math.abs((material.opacity || 0) - nextOpacity) > 0.004) {
                  material.opacity = nextOpacity;
                }
              }
            });
          }
        }
        const scatterAmount = photoScatterAmount();
        villageScene?.update(elapsed, scatterAmount, treeRotator.rotation.y);
        if (
          scatterAmount < 0.45 &&
          keepsakeOverlay &&
          !keepsakeOverlay.hidden &&
          performance.now() - keepsakeOpenedAt > 1600
        ) {
          closeKeepsakeOverlay();
        }
        if (!fireworksArmed && introUnlocked && growthProgress > 0.98) {
          fireworksArmed = true;
          fireworksShow?.resetSchedule?.(elapsed, 16, 3.6);
        }
        fireworksShow?.update(elapsed, introUnlocked && growthProgress > 0.98);
        floatingLightRibbons?.update(elapsed, scatterAmount);
        if (treeFragments) {
          for (const entry of treeFragments.meshes) {
            const name = entry.mesh.name || "";
            if (!/WarmLight|GoldLight|Garland/.test(name) || !entry.mesh.material) continue;
            const material = entry.mesh.material;
            const base = name.includes("Gold") ? 2.15 : name.includes("Garland") ? 0.85 : 2.45;
            const phase = name.includes("Gold") ? 1.7 : name.includes("Garland") ? 0.6 : 0.2;
            material.emissive = material.emissive || new THREE.Color(name.includes("Garland") ? 0xf0d48a : 0xffd089);
            material.emissiveIntensity = base * (0.42 + 0.58 * (0.5 + 0.5 * Math.sin(elapsed * 3.1 + phase)));
          }
        }
        if (blenderTree) {
          particles.visible = false;
        }

        if (star) {
          const starReveal = THREE.MathUtils.smoothstep(layeredGrowth(growthProgress), 0.94, 1);
          star.rotation.y = elapsed * 0.33;
          star.rotation.z = Math.sin(elapsed * 0.9) * 0.075;
          const pulse = 1.8 + Math.sin(elapsed * 2.1) * 0.45;
          star.visible = !blenderTree && starReveal > 0.002;
          star.material.opacity = starReveal;
          star.material.emissiveIntensity = pulse * starReveal;
          star.scale.setScalar(0.65 + starReveal * 0.35);
          if (!treeTopper) {
            starLight.intensity = blenderTree
              ? (0.4 + 2.7 * starEase) * (0.92 + Math.sin(elapsed * 2.1) * 0.08)
              : (11 + Math.sin(elapsed * 2.1) * 3) * starReveal;
            if (blenderTree) {
              starLight.position.set(0, TREE_BOTTOM_LOCAL + TREE_HEIGHT + 0.08, 0);
            }
          } else if (!blenderTree) {
            starLight.intensity = (11 + Math.sin(elapsed * 2.1) * 3) * starReveal;
          }
        }

        if (weatherUniforms) {
          weatherUniforms.uTime.value = elapsed;
          weatherUniforms.uWind.value.set(
            0.38 + Math.sin(elapsed * 0.17) * 0.12,
            0,
            0.14 + Math.cos(elapsed * 0.13) * 0.08
          );
        }
        if (snowSystem) snowSystem.update(camera);
        if (treeSnowSystem) treeSnowSystem.update(elapsed, delta, currentForm, growthProgress);

        if (
          !pinchActive &&
          focusBlend < 0.01 &&
          !orbitInteracting &&
          !palmGestureActive &&
          !pointGestureActive &&
          now >= autoRotateResumeAt
        ) {
          treeRotator.rotation.y += AUTO_ROTATE_SPEED * delta;
        }

        updatePhotoFocus(delta);
        processHandFrame(performance.now());
        controls.update(delta);
        if (auroraSystem) {
          auroraSystem.setEnabled(growthProgress >= 0.9 && starEase > 0.2);
          auroraSystem.setScatter?.(photoScatterAmount());
          auroraSystem.update(elapsed, camera);
        }
        const growing = growthProgress < 0.995;
        growthBudgetActive = growing;
        const allowShadows = !isMobileScene && !lowPowerScene;
        if (renderer.shadowMap.enabled !== allowShadows) {
          renderer.shadowMap.enabled = allowShadows;
        }
        if (allowShadows) renderer.shadowMap.needsUpdate = true;
        if (bloomPass) {
          bloomPass.enabled = !(lowPowerScene && growing);
        }
        renderSceneFrame();
      }

      async function warmupScenePipelines() {
        if (!blenderTree) return;
        setLoaderStatus("正在预热灯火与光影");
        try {
          renderer.compile(scene, camera);
        } catch (error) {
          // 个别环境不支持 compile，后续帧仍会完成着色器准备。
        }

        photoGroup.visible = true;
        if (cssRenderer) cssRenderer.domElement.style.opacity = "1";

        for (const value of [0.18, 0.42, 0.7, 0.9, 1]) {
          debugGrowthOverride = value;
          for (let i = 0; i < 4; i += 1) await nextFrame();
        }
        for (let i = 0; i < 10; i += 1) await nextFrame();

        targetForm = 0;
        for (let i = 0; i < 40; i += 1) await nextFrame();
        targetForm = 1;
        for (let i = 0; i < 40; i += 1) await nextFrame();

        if (forceComplete) {
          debugGrowthOverride = 1;
          growthProgress = 1;
          assemblyProgress = 1;
          currentForm = 1;
          targetForm = 1;
          return;
        }

        debugGrowthOverride = null;
        growthProgress = 0;
        assemblyProgress = 0;
        growthStartedAt = 0;
        assemblyStartedAt = 0;
        sceneStartedAt = 0;
        currentForm = 1;
        targetForm = 1;
        lastFormedOpacity = 1;
        photoGroup.visible = false;
        if (cssRenderer) cssRenderer.domElement.style.opacity = "0";
        spiralGrowthUniform.value = introUnlocked ? spiralGrowthUniform.value : 0.001;
        if (!introUnlocked) {
          for (const mesh of treeStarMeshes) {
            mesh.visible = false;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
              if (material) material.userData.starSettled = false;
            }
          }
          starBurst?.update(0);
          treeTopper?.update(0, 0, 1);
          if (growthSpiral) {
            growthSpiral.fade = 1;
            growthSpiral.update(0, 0, 1);
          }
          particleMaterial.uniforms.uGrowth.value = 0;
          particleMaterial.uniforms.uAssembly.value = 0;
          particleMaterial.uniforms.uForm.value = 1;
          if (starlightMaterial) starlightMaterial.uniforms.uGrowth.value = 0;
        }
        fireworksShow?.resetSchedule?.(clock.elapsedTime, 16, 3.6);
        await nextFrame();
        await nextFrame();
      }

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          scenePaused = true;
          if (animationFrame) cancelAnimationFrame(animationFrame);
          animationFrame = 0;
          clock.stop();
          return;
        }
        if (!scenePaused) return;
        scenePaused = false;
        clock.start();
        animate();
      });

      onResize();
      ornamentSystem.update(0, 0, 0, 1);
      renderSceneFrame();
      await nextFrame();
      await nextFrame();
      animate();
      prepareTreeExtras();
      await warmupScenePipelines();
      hideLoader(180);

      // 等待场景完成后再请求摄像头，避免权限弹窗遮住首屏。
      window.setTimeout(() => {
        let handsStartQueued = false;
        const beginHands = () => {
          if (handsDisabled) return;
          if (!introUnlocked || growthProgress < 0.999) {
            window.setTimeout(beginHands, 240);
            return;
          }
          if (handsStartQueued) return;
          handsStartQueued = true;
          window.setTimeout(() => startHandTracking(), 2600);
        };
        beginHands();
      }, 720);

      window.__CHRISTMAS_TREE__ = {
        mode: "three",
        getState() {
          return {
            mode: "three",
            cameraReady,
            handDelegate,
            loadedPhotos,
            settledPhotos,
            form: currentForm,
            growthProgress,
            bodyProgress: THREE.MathUtils.clamp(growthProgress / GROWTH_BODY_END, 0, 1),
            starProgress: THREE.MathUtils.clamp(
              (growthProgress - GROWTH_STAR_START) / (1 - GROWTH_STAR_START),
              0,
              1
            ),
            starTwinkle: treeTopper ? treeTopper.twinkle : 0,
            starTopperVisible: Boolean(treeTopper?.group.visible),
            assemblyProgress,
            particleMode: usingPhotoParticles ? "photo" : "procedural",
            particleCount: activeParticleCount,
            auroraEnabled: Boolean(auroraSystem?.mesh.visible),
            auroraIntensity: auroraSystem?.uniforms.uAuroraGain.value ?? 0,
            photoTreeSource: photoTreeSample
              ? {
                  width: photoTreeSample.sourceWidth,
                  height: photoTreeSample.sourceHeight,
                  sampleWidth: photoTreeSample.sampleWidth,
                  sampleHeight: photoTreeSample.sampleHeight,
                  validPixelRatio: photoTreeSample.validPixelRatio,
                  depthScale: PHOTO_TREE_DEPTH_SCALE
                }
              : null,
            treeRotationY: treeRotator.rotation.y,
            orbitInteracting,
            focusedSlot: focusTarget ? focusTarget.index : null,
            focusBlend,
            focusedScale: focusTarget ? focusTarget.root.scale.x : null,
            pinchActive,
            photoViewPinned,
            palmGestureActive,
            pointGestureActive,
            photoCount: photoSlotsBuilt.length,
            ornamentCount: ORNAMENT_COUNT,
            fragmentCount: treeFragments ? treeFragments.count : 0,
            scatterCoreRadius: SCATTER_CORE_RADIUS,
            photoScatter: photoScatterAmount(),
            realisticTree: Boolean(blenderTree),
            snowCount: SNOW_COUNT,
            treeSnowSitting: treeSnowSystem ? treeSnowSystem.sitting : 0,
            treeSnowFalling: treeSnowSystem ? treeSnowSystem.falling : 0,
            treeSnowIncoming: treeSnowSystem ? treeSnowSystem.incoming : 0,
            groundSparkleCount: 0,
            treeReflection: Boolean(treeReflection),
            treeLightRayCount: treeLightRayMaterials.length,
            giftCount: villageScene ? villageScene.giftCount : 0,
            keepsakeOpen: Boolean(villageScene?.openedKeepsake()),
            fireworkLaunched: fireworksShow ? fireworksShow.launched : 0,
            fireworkActive: fireworksShow ? fireworksShow.active : 0,
            fireworkGlyph: fireworksShow ? fireworksShow.glyph : "",
            introUnlocked,
            layerGrowth: true,
            starlightCount: 260,
            meteorCount: meteorSystem ? meteorSystem.items.length : 0,
            meteorActive: Boolean(meteorSystem && meteorSystem.isActive()),
            groundY: GROUND_Y,
            photoRenderMode: useDomPhotoCards ? "css2d-file-safe" : "webgl-texture",
            manualMode: gestureHintEl.classList.contains("manual"),
            cameraPosition: {
              x: camera.position.x,
              y: camera.position.y,
              z: camera.position.z
            }
          };
        },
        setForm(mode) {
          setForm(mode);
        },
        simulateGesture(gesture) {
          if (gesture === "pinch-start" || gesture === "pinch") {
            if (growthProgress > 0.92) {
              beginPhotoFocus();
            }
          } else if (gesture === "pinch-end") {
            endPhotoFocus();
          } else {
            updateModeGesture(gesture);
          }
        },
        openPhotoPreview(index) {
          const slot = photoSlotsBuilt[Number(index)];
          if (!slot) return false;
          beginPhotoFocus(slot, { pinned: true });
          return Boolean(focusTarget === slot && pinchActive);
        },
        openKeepsake(index) {
          const keepsake = villageScene?.openKeepsake(Number(index));
          if (!keepsake) return false;
          showKeepsakeOverlay(keepsake);
          return true;
        },
        closeKeepsake() {
          closeKeepsakeOverlay();
          return true;
        },
        launchFirework() {
          fireworksShow?.launch(clock.elapsedTime);
          return fireworksShow ? fireworksShow.launched : 0;
        },
        launchRegularFirework() {
          fireworksShow?.launchRegular?.(clock.elapsedTime);
          return fireworksShow ? fireworksShow.launched : 0;
        },
        armFireworks(phraseDelay = 16, regularDelay = 3.6) {
          fireworksArmed = true;
          fireworksShow?.resetSchedule?.(clock.elapsedTime, Number(phraseDelay), Number(regularDelay));
          return true;
        },
        getScatterLayout() {
          return {
            form: currentForm,
            scatterCoreRadius: SCATTER_CORE_RADIUS,
            photoScatter: photoScatterAmount(),
            photos: photoSlotsBuilt.map((slot) => ({
              index: slot.index,
              radius: Math.hypot(slot.root.position.x, slot.root.position.z),
              homeRadius: Math.hypot(slot.homePosition.x, slot.homePosition.z),
              scatterRadius: Math.hypot(slot.scatterPosition.x, slot.scatterPosition.z),
              y: slot.root.position.y,
              homeY: slot.homePosition.y
            }))
          };
        },
        setAmbientSnowVisible(visible) {
          if (snowPoints) snowPoints.visible = Boolean(visible);
          return Boolean(snowPoints?.visible);
        },
        getTreeSnowDebug() {
          const mesh = worldPanGroup?.getObjectByName("treeSnow");
          if (!mesh) return null;
          const matrix = new THREE.Matrix4();
          const position = new THREE.Vector3();
          const scale = new THREE.Vector3();
          const quaternion = new THREE.Quaternion();
          const samples = [];
          for (let i = 0; i < mesh.count && samples.length < 8; i += 1) {
            mesh.getMatrixAt(i, matrix);
            matrix.decompose(position, quaternion, scale);
            if (scale.x < 0.01) continue;
            const projected = position.clone().project(camera);
            samples.push({
              x: position.x,
              y: position.y,
              z: position.z,
              scale: scale.x,
              sx: (projected.x * 0.5 + 0.5) * window.innerWidth,
              sy: (-projected.y * 0.5 + 0.5) * window.innerHeight
            });
          }
          return {
            visible: mesh.visible,
            sitting: treeSnowSystem?.sitting || 0,
            falling: treeSnowSystem?.falling || 0,
            incoming: treeSnowSystem?.incoming || 0,
            samples
          };
        },
        getPhotoScreenPositions() {
          const world = new THREE.Vector3();
          return photoSlotsBuilt.map((slot) => {
            slot.root.updateWorldMatrix(true, false);
            slot.root.getWorldPosition(world);
            const projected = world.clone().project(camera);
            return {
              index: slot.index,
              loaded: slot.loaded,
              x: (projected.x * 0.5 + 0.5) * window.innerWidth,
              y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
              z: projected.z
            };
          });
        },
        closePhotoPreview() {
          endPhotoFocus(true);
        },
        advancePinchPhotoPreview() {
          if (!pinchActive) return false;
          return advancePinchPhoto(1);
        },
        classifyGesture(landmarks) {
          return classifyGesture(landmarks);
        },
        setGrowth(value) {
          if (value === null || value === undefined) {
            debugGrowthOverride = null;
            return;
          }
          const numeric = Number(value);
          debugGrowthOverride = Number.isFinite(numeric)
            ? THREE.MathUtils.clamp(numeric, 0, 1)
            : null;
        },
        replayIntro() {
          debugGrowthOverride = null;
          sceneStartedAt = 0;
          growthStartedAt = 0;
          assemblyStartedAt = 0;
          growthElapsed = 0;
          assemblyElapsed = 0;
          growthProgress = 0;
          assemblyProgress = 0;
          lastFormedOpacity = 1;
          currentForm = 1;
          targetForm = 1;
          treeRotator.rotation.y = -0.24;
          photoGroup.visible = false;
          spiralGrowthUniform.value = 0.001;
          for (const mesh of treeStarMeshes) {
            mesh.visible = false;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
              if (material) material.userData.starSettled = false;
            }
          }
          starBurst?.update(0);
          treeTopper?.update(0, 0, 1);
          if (growthSpiral) {
            growthSpiral.fade = 1;
            growthSpiral.update(0, 0, 1);
          }
          if (meteorSystem) {
            meteorSystem.startedAt = 0;
            meteorSystem.nextAmbientAt = 0;
            meteorSystem.nextCometAt = 0;
          }
          particleMaterial.uniforms.uGrowth.value = 0;
          particleMaterial.uniforms.uAssembly.value = 0;
          particleMaterial.uniforms.uForm.value = 1;
          if (starlightMaterial) starlightMaterial.uniforms.uGrowth.value = 0;
        },
        rotateTree(deltaX) {
          treeRotator.rotation.y += Number(deltaX || 0) * POINT_ROTATION_SENSITIVITY;
          return treeRotator.rotation.y;
        },
        setBloomEnabled(enabled) {
          bloomPass.enabled = Boolean(enabled);
          return bloomPass.enabled;
        },
        setAuroraEnabled(enabled) {
          auroraSystem?.setEnabled(enabled);
          return Boolean(auroraSystem?.mesh.visible);
        },
        setAuroraIntensity(value) {
          auroraSystem?.setIntensity(value);
          return auroraSystem?.uniforms.uAuroraGain.value ?? 0;
        },
        setAuroraDebug(mode) {
          auroraSystem?.setDebugMode(mode);
          return auroraSystem?.uniforms.uDebugMode.value ?? 0;
        },
        renderDirect() {
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
        },
        renderWithPost() {
          renderSceneFrame();
        },
        getRenderInfo() {
          return {
            passes: composer.passes.map((pass) => ({
              type: pass.constructor.name,
              enabled: pass.enabled,
              renderToScreen: pass.renderToScreen
            })),
            clearColor: renderer.getClearColor(new THREE.Color()).getHexString(),
            outputColorSpace: renderer.outputColorSpace,
            toneMapping: renderer.toneMapping,
            exposure: renderer.toneMappingExposure
          };
        },
        simulatePalmMove(fromX, fromY, toX, toY) {
          const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
          const ids = [0, 5, 9, 13, 17];
          for (const id of ids) {
            landmarks[id].x = Number(fromX);
            landmarks[id].y = Number(fromY);
          }
          palmGestureActive = false;
          updatePalmGesture(landmarks);
          for (const id of ids) {
            landmarks[id].x = Number(toX);
            landmarks[id].y = Number(toY);
          }
          const moved = updatePalmGesture(landmarks);
          return {
            moved,
            palmGestureActive,
            rotationY: treeRotator.rotation.y
          };
        },
        simulatePointMove(fromX, toX) {
          const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
          pointGestureActive = false;
          landmarks[8].x = Number(fromX);
          updatePointGesture(landmarks);
          landmarks[8].x = Number(toX);
          updatePointGesture(landmarks);
          return {
            rotationY: treeRotator.rotation.y,
            pointGestureActive
          };
        },
        pauseHands(paused) {
          debugHandsPaused = Boolean(paused);
        },
        simulateCameraDenied() {
          switchToManual("摄像头权限未开启，可使用触摸 / 鼠标拖拽旋转。");
        },
        cleanup() {
          cancelAnimationFrame(animationFrame);
          stopCameraStream();
          controls.dispose();
          auroraSystem?.dispose();
          renderer.dispose();
          cssRenderer?.domElement?.remove();
        }
      };
      window.__XMAS_RENDER_CONTEXT__ = { scene, camera, renderer, composer, bloomPass, controls };

      // 页面关闭前停止摄像头，避免指示灯常亮。
      window.addEventListener("pagehide", stopCameraStream);
    }

    /**
     * 极端降级：Three.js CDN 或 WebGL 不可用时启用。
     * 仍绘制螺旋粒子树、六张照片卡槽，并支持鼠标/触摸横向拖拽旋转。
     */
    function startCanvasFallback(reason) {
      canvasWrap.replaceChildren();
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-label", "轻量 2D 粒子圣诞树，可触摸或鼠标拖拽旋转");
      canvasWrap.appendChild(canvas);
      const context = canvas.getContext("2d");

      const slotImages = PHOTO_FILES.map(() => null);
      let loadedPhotos = 0;
      let settledPhotos = 0;
      let yaw = 0;
      let targetYaw = 0;
      let dragging = false;
      let pointerX = 0;
      let width = 0;
      let height = 0;
      let dpr = 1;
      let animationFrame = 0;
      let lastDrawTime = 0;
      let fallbackGrowth = 0;
      const fallbackStartedAt = performance.now();

      function setSize() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      setSize();
      gestureHintEl.classList.add("manual");
      setHandStatus("轻量模式", true);
      enterManualMode(reason || "视觉资源暂不可用，已切换轻量模式。");

      const treeParticles = [];
      for (let i = 0; i < 3600; i += 1) {
        const t = Math.pow(Math.random(), 0.84);
        const spiral = i % 4 !== 0;
        const radius = Math.pow(t, 0.9) * (spiral ? 1 : 0.7) * (1 - Math.random() * 0.16);
        const angle = spiral
          ? t * Math.PI * 2 * 8.2 + (i % 3) * (Math.PI * 2 / 3) + Math.random() * 0.06
          : Math.random() * Math.PI * 2;
        const colorRoll = Math.random();
        treeParticles.push({
          x: Math.cos(angle) * radius,
          y: 0.5 - t,
          z: Math.sin(angle) * radius,
          color: colorRoll < 0.68 ? "#1e624a" : colorRoll < 0.92 ? "#d4af37" : "#7b1e1e",
          alpha: 0.32 + Math.random() * 0.66,
          size: 0.55 + Math.random() * 1.25,
          threshold: Math.min(1, Math.max(0, t))
        });
      }

      const dust = Array.from({ length: 220 }, () => ({
        x: Math.random(),
        y: Math.random(),
        alpha: 0.14 + Math.random() * 0.46,
        size: Math.random() < 0.86 ? 1 : 1.8
      }));

      const fallbackSnow = Array.from({ length: 160 }, () => ({
        x: Math.random(),
        y: Math.random(),
        speed: 0.000055 + Math.random() * 0.00009,
        size: 0.8 + Math.random() * 2.1,
        alpha: 0.25 + Math.random() * 0.5
      }));

      const fallbackGifts = Array.from({ length: 5 }, (_, index) => ({
        x: -0.42 + index * 0.21 + (Math.random() - 0.5) * 0.08,
        width: 0.09 + Math.random() * 0.06,
        height: 0.07 + Math.random() * 0.055,
        color: ["#7b1e1e", "#0b3d2e", "#d4af37", "#8f2525", "#123f31"][index],
        ribbon: index === 2 ? "#7b1e1e" : "#d4af37"
      }));

      for (let index = 0; index < PHOTO_FILES.length; index += 1) {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => {
          slotImages[index] = image;
          loadedPhotos += 1;
          settledPhotos += 1;
          setPhotoCount(loadedPhotos);
          if (settledPhotos === PHOTO_FILES.length && loadedPhotos < PHOTO_FILES.length) {
            showToast(`已载入 ${loadedPhotos} / ${PHOTO_FILES.length} 张照片，其余卡槽使用金色占位框。`, {
              duration: 4800
            });
          }
        };
        image.onerror = () => {
          settledPhotos += 1;
          if (settledPhotos === PHOTO_FILES.length && loadedPhotos < PHOTO_FILES.length) {
            showToast(`已载入 ${loadedPhotos} / ${PHOTO_FILES.length} 张照片，其余卡槽使用金色占位框。`, {
              duration: 4800
            });
          }
        };
        image.src = photoFileUrl(PHOTO_FILES[index]);
      }

      function drawStar(cx, cy, radius, rotation) {
        context.save();
        context.translate(cx, cy);
        context.rotate(rotation);
        context.beginPath();
        for (let i = 0; i < 10; i += 1) {
          const r = i % 2 === 0 ? radius : radius * 0.42;
          const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
          const x = Math.cos(angle) * r;
          const y = Math.sin(angle) * r;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.shadowColor = "#d4af37";
        context.shadowBlur = 28;
        context.fillStyle = "#efdfaa";
        context.fill();
        context.restore();
      }

      function transformPoint(point, scale, cx, cy) {
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        const rotatedX = point.x * cos - point.z * sin;
        const rotatedZ = point.x * sin + point.z * cos;
        const perspective = 1 / (1.65 - rotatedZ * 0.2);
        return {
          x: cx + rotatedX * scale * perspective,
          y: cy - point.y * scale * perspective,
          depth: rotatedZ,
          perspective
        };
      }

      function drawPhoto(slot, index, scale, cx, cy) {
        const projected = transformPoint(slot, scale * 0.92, cx, cy);
        const cardHeight = Math.min(height * 0.072, 58) * projected.perspective;
        const cardWidth = cardHeight * 0.79;
        const image = slotImages[index];
        context.save();
        context.translate(projected.x, projected.y);
        context.shadowColor = "rgba(212,175,55,0.34)";
        context.shadowBlur = 16;
        context.fillStyle = "#d4af37";
        context.fillRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
        context.shadowBlur = 0;
        context.fillStyle = "#07130f";
        context.fillRect(
          -cardWidth / 2 + 3,
          -cardHeight / 2 + 3,
          cardWidth - 6,
          cardHeight - 6
        );

        const pictureX = -cardWidth / 2 + 7;
        const pictureY = -cardHeight / 2 + 7;
        const pictureW = cardWidth - 14;
        const pictureH = cardHeight * 0.65;
        context.fillStyle = "#050b08";
        context.fillRect(pictureX, pictureY, pictureW, pictureH);

        if (image) {
          const imageAspect = image.naturalWidth / image.naturalHeight;
          const boxAspect = pictureW / pictureH;
          let sourceX = 0;
          let sourceY = 0;
          let sourceW = image.naturalWidth;
          let sourceH = image.naturalHeight;
          if (imageAspect > boxAspect) {
            sourceW = image.naturalHeight * boxAspect;
            sourceX = (image.naturalWidth - sourceW) / 2;
          } else {
            sourceH = image.naturalWidth / boxAspect;
            sourceY = (image.naturalHeight - sourceH) / 2;
          }
          context.drawImage(
            image,
            sourceX,
            sourceY,
            sourceW,
            sourceH,
            pictureX,
            pictureY,
            pictureW,
            pictureH
          );
        } else {
          context.strokeStyle = "rgba(212,175,55,0.52)";
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(0, pictureY + pictureH * 0.22);
          context.lineTo(pictureW * 0.14, pictureY + pictureH * 0.5);
          context.lineTo(0, pictureY + pictureH * 0.78);
          context.lineTo(-pictureW * 0.14, pictureY + pictureH * 0.5);
          context.closePath();
          context.stroke();
        }

        context.fillStyle = "rgba(239,223,170,0.76)";
        context.font = `${Math.max(6, cardHeight * 0.085)}px Cinzel, Times New Roman, serif`;
        context.textAlign = "center";
        context.fillText(`NO. ${String(index + 1).padStart(2, "0")}`, 0, cardHeight / 2 - 9);
        context.restore();
      }

      function drawFallbackAurora(time, centerX, centerY, scale) {
        context.save();
        context.globalCompositeOperation = "screen";
        context.filter = "blur(8px)";
        const colors = [
          "rgba(50,211,157,0.42)",
          "rgba(115,227,202,0.34)",
          "rgba(241,207,122,0.4)",
          "rgba(231,154,133,0.28)",
          "rgba(182,76,87,0.24)"
        ];
        const topY = centerY - (TREE_BOTTOM_LOCAL + TREE_HEIGHT) * scale;
        const bottomY = centerY - TREE_BOTTOM_LOCAL * scale;
        for (let band = 0; band < 5; band += 1) {
          const phase = time * 0.00028 + band * 1.18;
          const startX =
            centerX +
            (band - 2) * scale * 1.55 +
            Math.sin(phase * 0.7) * scale * 0.18;
          const gradient = context.createLinearGradient(0, topY, 0, bottomY);
          gradient.addColorStop(0, "rgba(255,255,255,0)");
          gradient.addColorStop(0.18, colors[band]);
          gradient.addColorStop(0.74, colors[band]);
          gradient.addColorStop(1, "rgba(255,255,255,0)");
          context.strokeStyle = gradient;
          context.lineWidth = scale * (0.14 + (band % 2) * 0.035);
          context.beginPath();
          for (let segment = 0; segment <= 36; segment += 1) {
            const t = segment / 36;
            const y = topY + (bottomY - topY) * t;
            const spread = 0.25 + t * 0.85;
            const x =
              startX +
              Math.sin(t * Math.PI * 3.2 + phase) * scale * 0.42 * spread;
            if (segment === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          context.stroke();
        }
        context.restore();
      }

      function draw(time) {
        animationFrame = requestAnimationFrame(draw);
        const deltaMs = lastDrawTime > 0 ? Math.min(50, time - lastDrawTime) : 16;
        if (lastDrawTime > 0 && !dragging) {
          targetYaw += AUTO_ROTATE_SPEED * deltaMs / 1000;
        }
        lastDrawTime = time;
        const growthRaw = Math.min(1, Math.max(0, (time - fallbackStartedAt - 850) / 5200));
        fallbackGrowth = 1 - Math.pow(1 - growthRaw, 3);
        yaw += (targetYaw - yaw) * 0.07;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);
        context.fillStyle = "#000";
        context.fillRect(0, 0, width, height);

        for (const point of dust) {
          const flicker = 0.75 + Math.sin(time * 0.0014 + point.x * 30) * 0.25;
          context.globalAlpha = point.alpha * flicker;
          context.fillStyle = point.size > 1.2 ? "#d4af37" : "#d7dfd6";
          context.fillRect(point.x * width, point.y * height, point.size, point.size);
        }
        context.globalAlpha = 1;

        const treeScale = Math.min(width, height) * 0.105;
        const cx = width * 0.5;
        const cy = height * 0.51;
        const groundCenterY = cy + TREE_HEIGHT * 0.52 * treeScale * 0.92;
        drawFallbackAurora(time, cx, cy, treeScale);

        const snowGlow = context.createRadialGradient(
          cx,
          groundCenterY,
          5,
          cx,
          groundCenterY,
          width * 0.58
        );
        snowGlow.addColorStop(0, "#eef5fa");
        snowGlow.addColorStop(0.46, "#cbdbe6");
        snowGlow.addColorStop(1, "rgba(180,198,211,0)");
        context.fillStyle = snowGlow;
        context.beginPath();
        context.ellipse(cx, groundCenterY, width * 0.58, treeScale * 1.1, 0, 0, Math.PI * 2);
        context.fill();

        for (const giftData of fallbackGifts) {
          const giftWidth = giftData.width * width;
          const giftHeight = giftData.height * width;
          const giftX = cx + giftData.x * width;
          context.fillStyle = giftData.color;
          context.fillRect(giftX - giftWidth / 2, groundCenterY - giftHeight, giftWidth, giftHeight);
          context.fillStyle = giftData.ribbon;
          context.fillRect(giftX - giftWidth * 0.08, groundCenterY - giftHeight, giftWidth * 0.16, giftHeight);
          context.strokeStyle = "rgba(235,245,250,0.9)";
          context.lineWidth = 2;
          context.beginPath();
          context.ellipse(
            giftX,
            groundCenterY - giftHeight + 1,
            giftWidth * 0.45,
            giftHeight * 0.13,
            0,
            Math.PI,
            Math.PI * 2
          );
          context.stroke();
        }

        const sortedSlots = photoSlots
          .map((slot, index) => ({ slot, index }))
          .sort((a, b) => {
            const az = a.slot.x * Math.sin(yaw) + a.slot.z * Math.cos(yaw);
            const bz = b.slot.x * Math.sin(yaw) + b.slot.z * Math.cos(yaw);
            return az - bz;
          });
        const splitIndex = Math.ceil(sortedSlots.length / 2);

        for (const item of sortedSlots.slice(0, splitIndex)) {
          drawPhoto(item.slot, item.index, treeScale, cx, cy);
        }

        context.save();
        context.shadowBlur = 9;
        context.shadowColor = "rgba(30,98,74,0.45)";
        for (const particle of treeParticles) {
          if (particle.threshold > fallbackGrowth) continue;
          const projected = transformPoint(particle, treeScale, cx, cy);
          const shimmer = 0.82 + Math.sin(time * 0.0019 + particle.y * 31) * 0.18;
          context.globalAlpha = particle.alpha * shimmer;
          context.fillStyle = particle.color;
          context.beginPath();
          context.arc(projected.x, projected.y, particle.size * projected.perspective, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
        context.globalAlpha = 1;

        for (const item of sortedSlots.slice(splitIndex)) {
          drawPhoto(item.slot, item.index, treeScale, cx, cy);
        }

        if (fallbackGrowth > 0.96) {
          context.globalAlpha = Math.min(1, (fallbackGrowth - 0.96) / 0.04);
          drawStar(
            cx,
            cy - TREE_HEIGHT * 0.52 * treeScale - 16,
            Math.min(width, height) * 0.022,
            Math.sin(time * 0.0008) * 0.12
          );
          context.globalAlpha = 1;
        }

        for (const flake of fallbackSnow) {
          flake.y += flake.speed * deltaMs;
          if (flake.y > 1.04) {
            flake.y = -0.03;
            flake.x = Math.random();
          }
          context.globalAlpha = flake.alpha;
          context.fillStyle = "#f2f8ff";
          context.beginPath();
          context.arc(flake.x * width, flake.y * height, flake.size, 0, Math.PI * 2);
          context.fill();
        }
        context.globalAlpha = 1;
      }

      function pointerDown(event) {
        dragging = true;
        pointerX = event.clientX;
        canvas.setPointerCapture?.(event.pointerId);
      }

      function pointerMove(event) {
        if (!dragging) return;
        const delta = event.clientX - pointerX;
        pointerX = event.clientX;
        targetYaw += delta * 0.008;
      }

      function pointerUp() {
        dragging = false;
      }

      canvas.addEventListener("pointerdown", pointerDown);
      canvas.addEventListener("pointermove", pointerMove);
      canvas.addEventListener("pointerup", pointerUp);
      canvas.addEventListener("pointercancel", pointerUp);
      window.addEventListener("resize", setSize);

      window.__CHRISTMAS_TREE__ = {
        mode: "fallback",
        getState() {
          return {
            mode: "fallback",
            cameraReady: false,
            loadedPhotos,
            settledPhotos,
            photoCount: photoSlots.length,
            yaw,
            targetYaw,
            growthProgress: fallbackGrowth
          };
        }
      };

      hideLoader(320);
      requestAnimationFrame(draw);
    }

    async function boot() {
      setLoaderStatus("正在准备…");
      ensureSendableLetter();
      injectGiftChrome();
      let modules;
      await initializePhotoLibrary();
      if (new URLSearchParams(location.search).get("canvas2d") === "1") {
        startCanvasFallback("已启用轻量模式；触摸或鼠标拖拽仍可旋转。");
        return;
      }

      try {
        modules = await importThreeModules();
      } catch (error) {
        window.__CHRISTMAS_IMPORT_ERROR__ = {
          message: String(error?.message || error),
          attempts: window.__CHRISTMAS_IMPORT_ERRORS__ || []
        };
        showToast("视觉资源暂不可用，已切换轻量模式。", {
          persistent: true,
          isError: true
        });
        startCanvasFallback("视觉资源暂不可用，已切换轻量模式；触摸或鼠标拖拽仍可旋转。");
        return;
      }

      try {
        await startThreeExperience(modules);
      } catch (error) {
        window.__CHRISTMAS_LAST_ERROR__ = {
          message: String(error?.message || error),
          stack: String(error?.stack || "")
        };
        canvasWrap.replaceChildren();
        showToast("场景暂时无法显示，已切换轻量模式。", {
          persistent: true,
          isError: true
        });
        startCanvasFallback("场景暂时无法显示，已切换轻量模式；触摸或鼠标拖拽仍可旋转。");
      }
    }

    boot();
  