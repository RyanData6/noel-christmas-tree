const DOLL_ASSETS = {
  teddy: "teddy",
  penguin: "penguin",
  bunny: "bunny",
  fox: "fox",
  reindeer: "reindeer",
  snowbear: "snowbear"
};

const LETTERS = [
  {
    to: "致 拆开礼物的人",
    greeting: "圣诞夜里，灯还亮着。",
    body: "这封信没有很长的句子。只想让你知道，有人把冬天里最软的一点暖意，悄悄放进了这只礼盒。愿你拆开它的时候，刚好被惦记碰到。",
    close: "平安喜乐，圣诞快乐。",
    sign: "一直记得你的人"
  },
  {
    to: "致 今晚的你",
    greeting: "雪落下来的时候，我想写信。",
    body: "外面很冷，屋里却有一盏小灯。我把没说完的祝福折好，放进信封。你若愿意慢慢看，就会发现每一行都是认真写下的。",
    close: "愿你被温柔对待，也把温柔留给自己。",
    sign: "写信的人"
  },
  {
    to: "致 亲爱的你",
    greeting: "这是一封可以反复打开的信。",
    body: "礼物会拆完，纸会留下。我把想说的话写在这张纸上：谢谢你出现在这一年里。往后的冬天，也希望你身边一直有热茶和灯光。",
    close: "圣诞快乐，明年也请好好的。",
    sign: "把祝福折进礼盒的人"
  }
];

const CARDS = [
  {
    title: "圣诞贺卡",
    front: "Merry Christmas",
    inside: "灯还亮着，雪还在下。愿你今晚被温柔惦记，往后也有值得期待的小事。"
  },
  {
    title: "冬日贺卡",
    front: "平安夜",
    inside: "把一句没说完的祝福，留给拆开礼物的人。愿你今夜好梦，明朝仍有光。"
  }
];

const NAMECARDS = [
  {
    name: "Noël",
    line: "圣诞快乐",
    note: "把一句祝福，轻轻放在你手心。"
  },
  {
    name: "平安",
    line: "愿你今夜被灯火照亮",
    note: "小小名片，装着大大的惦记。"
  }
];

function hash(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function paperTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  context.fillStyle = "#f3e6c8";
  context.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i += 1) {
    const shade = 210 + hash(i) * 30;
    context.fillStyle = `rgba(${shade}, ${shade - 18}, ${shade - 42}, 0.16)`;
    context.fillRect(hash(i + 2) * 512, hash(i + 5) * 512, 1 + hash(i + 8) * 3, 1);
  }
  context.strokeStyle = "rgba(140, 96, 48, 0.08)";
  for (let y = 28; y < 512; y += 28) {
    context.beginPath();
    context.moveTo(24, y);
    context.lineTo(488, y);
    context.stroke();
  }
  return canvas.toDataURL("image/png");
}

async function loadAsset(GLTFLoader, key) {
  const loader = new GLTFLoader();
  const embedded = window.__GIFT_ASSETS__ && window.__GIFT_ASSETS__[key];
  if (typeof embedded === "string" && embedded.startsWith("data:")) {
    const buffer = await (await fetch(embedded)).arrayBuffer();
    return new Promise((resolve, reject) => loader.parse(buffer, "", resolve, reject));
  }
  const fallback = {
    teddy: "assets/keepsakes/teddy.glb",
    penguin: "assets/keepsakes/penguin.glb",
    bunny: "assets/keepsakes/bunny.glb",
    fox: "assets/keepsakes/fox.glb",
    reindeer: "assets/keepsakes/reindeer.glb",
    snowbear: "assets/keepsakes/snowbear.glb",
    envelope: "assets/keepsakes/envelope.glb",
    card: "assets/keepsakes/card.glb"
  }[key];
  if (!fallback) throw new Error("Missing keepsake asset " + key);
  return loader.loadAsync(fallback);
}

function fitModel(THREE, root, targetSize) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z) || 1;
  root.position.sub(center);
  const holder = new THREE.Group();
  holder.add(root);
  holder.scale.setScalar(targetSize / longest);
  holder.position.y = 0.02;
  return holder;
}

export function createKeepsakeInspect({ THREE, GLTFLoader, mobile = false }) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let holder = null;
  let frame = 0;
  let running = false;
  let yaw = 0.45;
  let pitch = 0.18;
  let distance = 2.35;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pinchStart = 0;
  let pinchDistance = 0;
  let autoSpin = true;
  let canvas = null;
  let paperUrl = "";

  function ensureRenderer(host) {
    if (renderer) return;
    canvas = document.createElement("canvas");
    canvas.className = "keepsake-canvas";
    host.insertBefore(canvas, host.firstChild);
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobile,
      alpha: true,
      powerPreference: mobile ? "low-power" : "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.1 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
    const hemi = new THREE.HemisphereLight(0xfff1d6, 0x3a2a22, 1.15);
    const key = new THREE.DirectionalLight(0xfff4de, 1.55);
    key.position.set(1.6, 2.4, 2.2);
    const fill = new THREE.DirectionalLight(0xb9d4ff, 0.45);
    fill.position.set(-2.1, 0.8, -1.2);
    scene.add(hemi, key, fill);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 32),
      new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.28 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.72;
    scene.add(ground);

    const resize = () => {
      const width = host.clientWidth || 320;
      const height = host.clientHeight || 280;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    };
    resize();
    host._keepsakeResize = resize;

    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      autoSpin = false;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      yaw += (event.clientX - lastX) * 0.01;
      pitch = Math.max(-0.7, Math.min(0.85, pitch + (event.clientY - lastY) * 0.008));
      lastX = event.clientX;
      lastY = event.clientY;
    });
    const endDrag = () => {
      dragging = false;
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        distance = Math.max(1.35, Math.min(3.6, distance + event.deltaY * 0.0022));
      },
      { passive: false }
    );
    canvas.addEventListener("touchstart", (event) => {
      if (event.touches.length === 2) {
        pinchStart = Math.hypot(
          event.touches[0].clientX - event.touches[1].clientX,
          event.touches[0].clientY - event.touches[1].clientY
        );
        pinchDistance = distance;
      }
    });
    canvas.addEventListener("touchmove", (event) => {
      if (event.touches.length !== 2 || !pinchStart) return;
      const now = Math.hypot(
        event.touches[0].clientX - event.touches[1].clientX,
        event.touches[0].clientY - event.touches[1].clientY
      );
      distance = Math.max(1.35, Math.min(3.6, pinchDistance * (pinchStart / Math.max(1, now))));
    });
  }

  function clearHolder() {
    if (!holder || !scene) return;
    scene.remove(holder);
    holder.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
    });
    holder = null;
  }

  function tick() {
    if (!running || !renderer) return;
    frame = requestAnimationFrame(tick);
    if (autoSpin) yaw += 0.006;
    if (holder) {
      holder.rotation.y = yaw;
      holder.rotation.x = pitch;
    }
    camera.position.set(0, 0.12, distance);
    camera.lookAt(0, 0.02, 0);
    renderer.render(scene, camera);
  }

  async function showModel(host, key, size) {
    ensureRenderer(host);
    host._keepsakeResize?.();
    clearHolder();
    yaw = 0.45;
    pitch = 0.16;
    distance = 2.35;
    autoSpin = true;
    const gltf = await loadAsset(GLTFLoader, key);
    holder = fitModel(THREE, gltf.scene, size);
    scene.add(holder);
    canvas.style.visibility = "visible";
    if (key === "card" || key === "envelope") {
      yaw = 0.08;
      pitch = 0.04;
      autoSpin = false;
    }
    running = true;
    cancelAnimationFrame(frame);
    tick();
  }

  function hideModel() {
    running = false;
    cancelAnimationFrame(frame);
    clearHolder();
    if (renderer) renderer.clear();
    if (canvas) canvas.style.visibility = "hidden";
  }

  function letterFor(index) {
    return LETTERS[index % LETTERS.length];
  }

  function cardFor(index) {
    return CARDS[index % CARDS.length];
  }

  function namecardFor(index) {
    return NAMECARDS[index % NAMECARDS.length];
  }

  function paperStyle() {
    if (!paperUrl) paperUrl = paperTexture();
    return paperUrl;
  }

  return {
    letterFor,
    cardFor,
    namecardFor,
    paperStyle,
    dollKey(doll) {
      return DOLL_ASSETS[doll] || "teddy";
    },
    async showDoll(host, doll) {
      await showModel(host, DOLL_ASSETS[doll] || "teddy", 1.35);
    },
    async showEnvelope(host) {
      await showModel(host, "envelope", 1.45);
    },
    async showCard(host) {
      await showModel(host, "card", 1.5);
    },
    hide: hideModel,
    resize(host) {
      host?._keepsakeResize?.();
    }
  };
}
