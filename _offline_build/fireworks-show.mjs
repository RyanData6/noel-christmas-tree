const TAU = Math.PI * 2;
const GLYPHS = ["圣", "诞", "快", "乐"];
const GLYPH_COLORS = [
  [
    [1.0, 0.28, 0.36],
    [1.0, 0.78, 0.22],
    [1.0, 0.48, 0.82],
    [1.0, 0.94, 0.62]
  ],
  [
    [0.18, 0.96, 0.68],
    [1.0, 0.9, 0.28],
    [0.36, 0.78, 1.0],
    [0.78, 1.0, 0.46]
  ],
  [
    [1.0, 0.36, 0.86],
    [1.0, 0.82, 0.28],
    [1.0, 0.34, 0.4],
    [0.7, 0.52, 1.0]
  ],
  [
    [0.32, 0.68, 1.0],
    [0.82, 0.42, 1.0],
    [0.34, 0.98, 0.86],
    [1.0, 0.86, 0.34]
  ]
];
const PHRASE_GAP_SECONDS = 60;
const REGULAR_GAP_SECONDS_DESKTOP = 8.4;
const REGULAR_GAP_SECONDS_MOBILE = 11.2;

const PATTERNS = {
  peony: { count: 210, speed: 6.15, drag: 1.28, gravity: 1.85, life: 2.95, trail: 0.78, strobe: 0 },
  chrysanthemum: { count: 236, speed: 6.45, drag: 1.12, gravity: 1.95, life: 3.25, trail: 1, strobe: 0 },
  willow: { count: 176, speed: 5.25, drag: 0.92, gravity: 2.65, life: 4.05, trail: 1, strobe: 11 },
  ring: { count: 128, speed: 5.85, drag: 1.22, gravity: 1.52, life: 2.85, trail: 0.9, strobe: 0 },
  palm: { count: 112, speed: 6.05, drag: 0.98, gravity: 2.25, life: 3.55, trail: 1, strobe: 0 },
  heart: { count: 156, speed: 4.85, drag: 1.32, gravity: 1.25, life: 2.95, trail: 0.82, strobe: 0 }
};

function hash(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function sphereDir(index, count, seed) {
  const z = hash(seed + index * 1.7) * 2 - 1;
  const phi = hash(seed + index * 2.3) * TAU;
  const radial = Math.sqrt(Math.max(0, 1 - z * z));
  return [radial * Math.cos(phi), radial * Math.sin(phi), z];
}

function directionFor(pattern, index, count, seed) {
  if (pattern === "heart") {
    const t = (index / count) * TAU;
    const fill = hash(seed + index) < 0.28 ? 0.45 + hash(seed + index + 3) * 0.5 : 1;
    const x = ((16 * Math.sin(t) ** 3) / 17) * fill;
    const y = ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17) * fill;
    const length = Math.hypot(x, y, 0.04) || 1;
    return [x / length, y / length, 0.04];
  }
  if (pattern === "ring") {
    const t = (index / count) * TAU + hash(seed) * 0.2;
    const tilt = 0.22 + hash(seed + 4) * 0.18;
    return [Math.cos(t), Math.sin(t) * tilt, Math.sin(t)];
  }
  if (pattern === "palm") {
    const arm = index % 7;
    const along = Math.floor(index / 7) / Math.max(1, Math.ceil(count / 7));
    const angle = (arm / 7) * TAU + hash(seed) * 0.4;
    const rise = 0.55 + along * 0.35;
    const spread = 0.28 + along * 0.72;
    const x = Math.cos(angle) * spread;
    const z = Math.sin(angle) * spread;
    const length = Math.hypot(x, rise, z) || 1;
    return [x / length, rise / length, z / length];
  }
  const dir = sphereDir(index, count, seed);
  if (pattern === "willow") {
    dir[1] = dir[1] * 0.62 + 0.28;
    const length = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    return [dir[0] / length, dir[1] / length, dir[2] / length];
  }
  return dir;
}

function sampleGlyph(char, maxPoints) {
  const size = 320;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#fff";
  context.strokeStyle = "#fff";
  context.lineJoin = "round";
  context.miterLimit = 2;
  context.lineWidth = char === "诞" ? 5 : 7;
  context.font = '700 236px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.strokeText(char, size * 0.5, size * 0.53);
  context.fillText(char, size * 0.5, size * 0.53);
  const pixels = context.getImageData(0, 0, size, size).data;
  const filledAt = (x, y) =>
    x >= 0 && y >= 0 && x < size && y < size && pixels[(y * size + x) * 4] >= 78;
  const collect = (step) => {
    const points = [];
    for (let y = 1; y < size - 1; y += step) {
      for (let x = 1; x < size - 1; x += step) {
        if (!filledAt(x, y)) continue;
        points.push([(x / size - 0.5) * 2, (0.5 - y / size) * 2]);
      }
    }
    return points;
  };
  let step = 2;
  let picked = collect(step);
  while (picked.length > maxPoints && step < 8) {
    step += 1;
    picked = collect(step);
  }
  if (picked.length > maxPoints) {
    const stride = picked.length / maxPoints;
    const reduced = [];
    for (let i = 0; i < maxPoints; i += 1) {
      reduced.push(picked[Math.min(picked.length - 1, Math.floor(i * stride))]);
    }
    picked = reduced;
  }
  if (!picked.length) return [[0, 0]];
  let minX = 1;
  let maxX = -1;
  let minY = 1;
  let maxY = -1;
  for (const point of picked) {
    minX = Math.min(minX, point[0]);
    maxX = Math.max(maxX, point[0]);
    minY = Math.min(minY, point[1]);
    maxY = Math.max(maxY, point[1]);
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const span = Math.max(maxX - minX, maxY - minY, 0.2);
  return picked.map((point) => [(point[0] - cx) / span, (point[1] - cy) / span]);
}

function makeGlowTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.16, "rgba(255,244,214,0.72)");
  gradient.addColorStop(0.42, "rgba(255,196,120,0.18)");
  gradient.addColorStop(1, "rgba(255,160,80,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createFireworksShow({ THREE, scene, camera = null, mobile = false }) {
  const group = new THREE.Group();
  group.name = "fireworksShow";
  scene.add(group);

  const trailPoints = mobile ? 5 : 8;
  const trailSegs = trailPoints - 1;
  const maxSparks = mobile ? 460 : 820;
  const maxHeads = maxSparks * trailPoints;
  const maxRockets = 4;
  const regularGap = mobile ? REGULAR_GAP_SECONDS_MOBILE : REGULAR_GAP_SECONDS_DESKTOP;
  const glyphBudgets = GLYPHS.map((char) =>
    char === "诞" ? (mobile ? 280 : 400) : mobile ? 230 : 340
  );
  const glyphLibrary = GLYPHS.map((char, index) => sampleGlyph(char, glyphBudgets[index]));
  const glyphCapacity = glyphBudgets.reduce((sum, count) => sum + count, 0);
  let currentGlyph = "";

  const spPosX = new Float32Array(maxSparks);
  const spPosY = new Float32Array(maxSparks);
  const spPosZ = new Float32Array(maxSparks);
  const spVelX = new Float32Array(maxSparks);
  const spVelY = new Float32Array(maxSparks);
  const spVelZ = new Float32Array(maxSparks);
  const spColR = new Float32Array(maxSparks);
  const spColG = new Float32Array(maxSparks);
  const spColB = new Float32Array(maxSparks);
  const spCol2R = new Float32Array(maxSparks);
  const spCol2G = new Float32Array(maxSparks);
  const spCol2B = new Float32Array(maxSparks);
  const spAge = new Float32Array(maxSparks);
  const spLife = new Float32Array(maxSparks);
  const spDrag = new Float32Array(maxSparks);
  const spGravity = new Float32Array(maxSparks);
  const spSize = new Float32Array(maxSparks);
  const spStrobe = new Float32Array(maxSparks);
  const spBrightness = new Float32Array(maxSparks);
  const spTrailFade = new Float32Array(maxSparks);
  const spWind = new Float32Array(maxSparks);
  const spHistX = new Float32Array(maxSparks * trailPoints);
  const spHistY = new Float32Array(maxSparks * trailPoints);
  const spHistZ = new Float32Array(maxSparks * trailPoints);

  const headPos = new Float32Array(maxHeads * 3);
  const headCol = new Float32Array(maxHeads * 3);
  const headSize = new Float32Array(maxHeads);
  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute("position", new THREE.BufferAttribute(headPos, 3));
  headGeo.setAttribute("color", new THREE.BufferAttribute(headCol, 3));
  headGeo.setAttribute("aSize", new THREE.BufferAttribute(headSize, 1));
  headGeo.setDrawRange(0, 0);
  const headMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    toneMapped: false,
    uniforms: {
      uPixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, mobile ? 1.15 : 2) }
    },
    vertexShader: `
      attribute float aSize;
      uniform float uPixelRatio;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (520.0 / max(8.0, -mv.z)), 4.2, ${mobile ? 52.0 : 78.0});
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p);
        if (r > 0.5) discard;
        float core = exp(-r * r * 38.0);
        float halo = exp(-r * r * 6.4) * 0.82;
        float flare = (exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 5.4) + exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 5.4)) * 0.24;
        vec3 col = vColor * (halo + flare + core * 0.9) + vec3(0.62, 0.56, 0.46) * core;
        gl_FragColor = vec4(col, clamp(core + halo, 0.0, 1.0));
      }
    `
  });
  headMat.depthTest = false;
  const heads = new THREE.Points(headGeo, headMat);
  heads.frustumCulled = false;
  heads.renderOrder = 40;
  group.add(heads);

  const trailPos = new Float32Array(maxSparks * trailSegs * 6);
  const trailCol = new Float32Array(maxSparks * trailSegs * 6);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  trailGeo.setDrawRange(0, 0);
  const trails = new THREE.LineSegments(
    trailGeo,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  trails.material.depthTest = false;
  trails.frustumCulled = false;
  trails.renderOrder = 39;
  group.add(trails);

  const glyphPos = new Float32Array(glyphCapacity * 3);
  const glyphCol = new Float32Array(glyphCapacity * 3);
  const glyphFrom = new Float32Array(glyphCapacity * 3);
  const glyphLocalX = new Float32Array(glyphCapacity);
  const glyphLocalY = new Float32Array(glyphCapacity);
  const glyphChar = new Uint8Array(glyphCapacity);
  const glyphGeo = new THREE.BufferGeometry();
  glyphGeo.setAttribute("position", new THREE.BufferAttribute(glyphPos, 3));
  glyphGeo.setAttribute("color", new THREE.BufferAttribute(glyphCol, 3));
  glyphGeo.setDrawRange(0, 0);
  const glyphMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    toneMapped: false,
    uniforms: {
      uPixelRatio: {
        value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, mobile ? 1.15 : 2)
      },
      uPointSize: { value: mobile ? 5.2 : 6.0 },
      uOpacity: { value: 1 }
    },
    vertexShader: `
      uniform float uPixelRatio;
      uniform float uPointSize;
      varying vec3 vColor;
      void main() {
        vColor = color;
        gl_PointSize = uPointSize * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p);
        if (r > 0.5) discard;
        float core = exp(-r * r * 16.0);
        float halo = exp(-r * r * 5.2) * 0.28;
        float glow = core + halo;
        gl_FragColor = vec4(vColor * glow * 1.42, clamp(glow, 0.0, 1.0) * uOpacity);
      }
    `
  });
  const glyphCloud = new THREE.Points(glyphGeo, glyphMat);
  glyphCloud.frustumCulled = false;
  glyphCloud.renderOrder = 84;
  group.add(glyphCloud);
  let glyphCount = 0;
  let glyphAge = 0;
  const glyphLife = 9.4;
  const glyphForm = 0.7;
  const pendingGlyphBursts = [];

  const glowTex = makeGlowTexture(THREE);
  const flashes = [];
  const rockets = [];
  let activeSparks = 0;
  let nextRegularAt = 3.6;
  let nextPhraseAt = 16;
  let launched = 0;
  let lastElapsed = -1;
  let trailSampleAcc = 0;
  let phraseSerial = 0;
  let frozenPhrase = null;

  const palette = [
    [0xffd27a, 0xfff1c4, 0xff9a4a],
    [0xff6f86, 0xffd0d8, 0xffc46a],
    [0x8fe7c8, 0xe7fff6, 0xffe7b0],
    [0xffc46a, 0xfff4d2, 0xff7a4a],
    [0xf2f6ff, 0xffffff, 0xb9d7ff],
    [0xff8ad4, 0xffd6f0, 0xffe7b0]
  ];
  const patternOrder = ["chrysanthemum", "willow", "peony", "palm", "ring", "willow", "heart", "chrysanthemum"];

  const glyphRight = new THREE.Vector3(1, 0, 0);
  const glyphUp = new THREE.Vector3(0, 1, 0);
  const glyphFacing = new THREE.Vector3(0, 0, 1);
  const glyphLook = new THREE.Vector3();

  function spawnFlash(position, color, scale) {
    const material = new THREE.SpriteMaterial({
      map: glowTex,
      color: color.clone().lerp(new THREE.Color(1, 1, 1), 0.5),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 1,
      toneMapped: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.setScalar(scale * 0.35);
    group.add(sprite);
    flashes.push({ sprite, material, age: 0, duration: 0.24, maxScale: scale });
  }

  function spawnSpark(x, y, z, vx, vy, vz, c1, c2, spec) {
    if (activeSparks >= maxSparks) return;
    const i = activeSparks++;
    spPosX[i] = x;
    spPosY[i] = y;
    spPosZ[i] = z;
    spVelX[i] = vx;
    spVelY[i] = vy;
    spVelZ[i] = vz;
    spColR[i] = c1.r;
    spColG[i] = c1.g;
    spColB[i] = c1.b;
    spCol2R[i] = c2.r;
    spCol2G[i] = c2.g;
    spCol2B[i] = c2.b;
    spAge[i] = 0;
    spDrag[i] = spec.drag;
    spGravity[i] = spec.gravity;
    spSize[i] = spec.size;
    spStrobe[i] = spec.strobe;
    spBrightness[i] = spec.brightness;
    spTrailFade[i] = spec.trail;
    spWind[i] = spec.wind == null ? 1 : spec.wind;
    spLife[i] = spec.life * (spec.stable ? 1 : 0.86 + hash(launched * 9 + i) * 0.28);
    const base = i * trailPoints;
    for (let h = 0; h < trailPoints; h += 1) {
      spHistX[base + h] = x;
      spHistY[base + h] = y;
      spHistZ[base + h] = z;
    }
  }

  function removeSpark(index) {
    const last = --activeSparks;
    if (index === last) return;
    spPosX[index] = spPosX[last];
    spPosY[index] = spPosY[last];
    spPosZ[index] = spPosZ[last];
    spVelX[index] = spVelX[last];
    spVelY[index] = spVelY[last];
    spVelZ[index] = spVelZ[last];
    spColR[index] = spColR[last];
    spColG[index] = spColG[last];
    spColB[index] = spColB[last];
    spCol2R[index] = spCol2R[last];
    spCol2G[index] = spCol2G[last];
    spCol2B[index] = spCol2B[last];
    spAge[index] = spAge[last];
    spLife[index] = spLife[last];
    spDrag[index] = spDrag[last];
    spGravity[index] = spGravity[last];
    spSize[index] = spSize[last];
    spStrobe[index] = spStrobe[last];
    spBrightness[index] = spBrightness[last];
    spTrailFade[index] = spTrailFade[last];
    spWind[index] = spWind[last];
    const dst = index * trailPoints;
    const src = last * trailPoints;
    for (let h = 0; h < trailPoints; h += 1) {
      spHistX[dst + h] = spHistX[src + h];
      spHistY[dst + h] = spHistY[src + h];
      spHistZ[dst + h] = spHistZ[src + h];
    }
  }

  function updateCameraBasis() {
    if (!camera) {
      glyphLook.set(0, 0, -1);
      glyphRight.set(1, 0, 0);
      glyphUp.set(0, 1, 0);
      glyphFacing.set(0, 0, 1);
      return;
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(glyphLook);
    glyphRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    glyphUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    glyphFacing.copy(glyphLook).multiplyScalar(-1);
  }

  function viewMetrics(farBoost) {
    updateCameraBasis();
    const portrait =
      typeof window !== "undefined" && window.innerHeight > window.innerWidth * 1.08;
    const camDist = camera ? camera.position.length() : 16;
    const dist = Math.max(farBoost ? 42 : 24, camDist + (farBoost ? 24 : 7));
    const fov = camera ? camera.fov : portrait ? 50 : 42;
    const aspect =
      camera && camera.aspect
        ? camera.aspect
        : typeof window !== "undefined"
          ? window.innerWidth / Math.max(1, window.innerHeight)
          : 1;
    const halfH = Math.tan((fov * Math.PI) / 360) * dist;
    const halfW = halfH * aspect;
    return { portrait, dist, halfH, halfW, aspect };
  }

  function skyPoint(dist, halfH, halfW, rightAmount, upAmount) {
    const origin = camera
      ? camera.position.clone()
      : new THREE.Vector3(0, 4.2, 16);
    origin.addScaledVector(glyphLook, dist);
    origin.addScaledVector(glyphRight, rightAmount * halfW);
    origin.addScaledVector(glyphUp, upAmount * halfH);
    return origin;
  }

  function phraseLayout() {
    const metrics = viewMetrics(true);
    const { portrait, dist, halfH, halfW } = metrics;
    const widthBudget = halfW * 2 * (portrait ? 0.7 : 0.62);
    const heightBudget = halfH * 2 * (portrait ? 0.096 : 0.118);
    const charSize = Math.min(widthBudget / 4.52, heightBudget);
    const gap = charSize * 0.22;
    const phraseWidth = charSize * 4 + gap * 3;
    const halfChar = charSize * 0.54;
    const topLimit = halfH * 0.82;
    const bottomLimit = halfH * (portrait ? 0.5 : 0.44);
    let centerUp = halfH * (portrait ? 0.68 : 0.62);
    if (centerUp + halfChar > topLimit) centerUp = topLimit - halfChar;
    if (centerUp - halfChar < bottomLimit) centerUp = Math.min(topLimit - halfChar, bottomLimit + halfChar);
    const origin = skyPoint(dist, halfH, halfW, portrait ? -0.22 : -0.14, 0);
    origin.addScaledVector(glyphUp, centerUp);
    const centers = [];
    const startX = -phraseWidth * 0.5 + charSize * 0.5;
    for (let i = 0; i < GLYPHS.length; i += 1) {
      centers.push(origin.clone().addScaledVector(glyphRight, startX + i * (charSize + gap)));
    }
    const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
    const charPx = (charSize / Math.max(0.001, halfH * 2)) * viewportH;
    const pointSize = Math.max(5.4, Math.min(mobile ? 6.8 : 7.6, charPx / 13));
    return {
      origin,
      centers,
      charSize,
      pointSize,
      right: glyphRight.clone(),
      up: glyphUp.clone(),
      facing: glyphFacing.clone(),
      dist
    };
  }

  function regularBurstOrigin() {
    const metrics = viewMetrics(false);
    const side = hash(launched + 2) < 0.5 ? -1 : 1;
    const rightAmount = side * (0.28 + hash(launched + 4) * 0.2);
    const upAmount = 0.5 + hash(launched + 6) * 0.12;
    return skyPoint(metrics.dist, metrics.halfH, metrics.halfW, rightAmount, upAmount);
  }

  function clonePhraseLayout(layout) {
    return {
      origin: layout.origin.clone(),
      centers: layout.centers.map((center) => center.clone()),
      charSize: layout.charSize,
      pointSize: layout.pointSize,
      right: layout.right.clone(),
      up: layout.up.clone(),
      facing: layout.facing.clone(),
      dist: layout.dist
    };
  }

  function writeGlyphTargets(layout, ease) {
    for (let i = 0; i < glyphCount; i += 1) {
      const i3 = i * 3;
      const center = layout.centers[glyphChar[i]] || layout.origin;
      const tx =
        center.x +
        layout.right.x * glyphLocalX[i] * layout.charSize +
        layout.up.x * glyphLocalY[i] * layout.charSize;
      const ty =
        center.y +
        layout.right.y * glyphLocalX[i] * layout.charSize +
        layout.up.y * glyphLocalY[i] * layout.charSize;
      const tz =
        center.z +
        layout.right.z * glyphLocalX[i] * layout.charSize +
        layout.up.z * glyphLocalY[i] * layout.charSize;
      glyphPos[i3] = glyphFrom[i3] + (tx - glyphFrom[i3]) * ease;
      glyphPos[i3 + 1] = glyphFrom[i3 + 1] + (ty - glyphFrom[i3 + 1]) * ease;
      glyphPos[i3 + 2] = glyphFrom[i3 + 2] + (tz - glyphFrom[i3 + 2]) * ease;
    }
    glyphGeo.attributes.position.needsUpdate = true;
  }

  function formPhrase(bursts) {
    const layout = frozenPhrase || clonePhraseLayout(phraseLayout());
    frozenPhrase = layout;
    glyphCount = 0;
    glyphAge = 0;
    glyphMat.uniforms.uOpacity.value = 1;
    glyphMat.uniforms.uPointSize.value = layout.pointSize;
    currentGlyph = GLYPHS.join("");
    for (let b = 0; b < bursts.length; b += 1) {
      const rocket = bursts[b];
      const charIndex = rocket.glyphIndex;
      const points = rocket.glyphPoints || [];
      spawnFlash(rocket.pos, rocket.colorA, mobile ? 5.2 : 6.6);
      const sparkCount = Math.min(maxSparks - activeSparks, mobile ? 10 : 18);
      for (let i = 0; i < sparkCount; i += 1) {
        const dir = sphereDir(i, sparkCount, phraseSerial * 13 + b * 7 + i);
        spawnSpark(
          rocket.pos.x,
          rocket.pos.y,
          rocket.pos.z,
          dir[0] * 2.6,
          dir[1] * 2.6,
          dir[2] * 2.6,
          rocket.colorA,
          rocket.colorB,
          {
            life: 0.68,
            drag: 2.1,
            gravity: 1.5,
            size: mobile ? 2.8 : 3.4,
            strobe: 0,
            brightness: 2.3,
            trail: 0.72
          }
        );
      }
      for (let i = 0; i < points.length && glyphCount < glyphCapacity; i += 1) {
        const slot = glyphCount++;
        const i3 = slot * 3;
        glyphChar[slot] = charIndex;
        glyphLocalX[slot] = points[i][0] + (hash(phraseSerial * 7 + slot * 1.9) - 0.5) * 0.012;
        glyphLocalY[slot] = points[i][1] + (hash(phraseSerial * 11 + slot * 2.7) - 0.5) * 0.012;
        glyphFrom[i3] = rocket.pos.x;
        glyphFrom[i3 + 1] = rocket.pos.y;
        glyphFrom[i3 + 2] = rocket.pos.z;
        glyphPos[i3] = rocket.pos.x;
        glyphPos[i3 + 1] = rocket.pos.y;
        glyphPos[i3 + 2] = rocket.pos.z;
        const palettePair = GLYPH_COLORS[charIndex] || GLYPH_COLORS[0];
        const mix = hash(phraseSerial * 5 + slot * 1.7);
        const tone = palettePair[Math.min(palettePair.length - 1, Math.floor(mix * palettePair.length))];
        const sparkle = 1.02 + hash(phraseSerial + slot) * 0.12;
        glyphCol[i3] = tone[0] * sparkle;
        glyphCol[i3 + 1] = tone[1] * sparkle;
        glyphCol[i3 + 2] = tone[2] * sparkle;
      }
    }
    writeGlyphTargets(layout, 0);
    glyphGeo.setDrawRange(0, glyphCount);
    glyphGeo.attributes.color.needsUpdate = true;
  }

  function updateGlyph(dt) {
    if (!glyphCount) {
      glyphGeo.setDrawRange(0, 0);
      return;
    }
    glyphAge += dt;
    if (glyphAge >= glyphLife) {
      glyphCount = 0;
      currentGlyph = "";
      frozenPhrase = null;
      glyphGeo.setDrawRange(0, 0);
      return;
    }
    const form = Math.min(1, glyphAge / glyphForm);
    const ease = 1 - Math.pow(1 - form, 2.4);
    const fadeStart = glyphLife - 1.3;
    const opacity = glyphAge < fadeStart ? 1 : Math.max(0, 1 - (glyphAge - fadeStart) / 1.3);
    glyphMat.uniforms.uOpacity.value = opacity;
    const layout = frozenPhrase;
    if (!layout) return;
    glyphMat.uniforms.uPointSize.value = layout.pointSize;
    writeGlyphTargets(layout, ease);
  }

  function burst(rocket) {
    if (rocket.pattern === "glyph") {
      pendingGlyphBursts.push(rocket);
      if (pendingGlyphBursts.length >= GLYPHS.length) {
        formPhrase(pendingGlyphBursts.splice(0, pendingGlyphBursts.length));
      }
      return;
    }
    const spec = PATTERNS[rocket.pattern];
    const count = Math.min(
      maxSparks - activeSparks,
      mobile ? Math.round(spec.count * 0.72) : spec.count
    );
    const colorA = rocket.colorA;
    const colorB = rocket.colorB;
    const colorC = rocket.colorC;
    spawnFlash(rocket.pos, colorA, mobile ? 11.5 : 16.5);
    for (let i = 0; i < count; i += 1) {
      const dir = directionFor(rocket.pattern, i, count, launched * 17 + i);
      const speed = spec.speed * (0.78 + hash(launched + i) * 0.38);
      const mix = hash(launched * 3 + i);
      const start = mix < 0.55 ? colorA : colorB;
      const end = rocket.pattern === "willow" ? colorC : colorB;
      spawnSpark(
        rocket.pos.x,
        rocket.pos.y,
        rocket.pos.z,
        dir[0] * speed,
        dir[1] * speed + (rocket.pattern === "willow" ? 0.45 : 0),
        dir[2] * speed,
        start,
        end,
        {
          life: spec.life,
          drag: spec.drag,
          gravity: spec.gravity,
          size: (mobile ? 5.0 : 6.4) + hash(launched + i + 4) * 2.1,
          strobe: spec.strobe,
          brightness: 3.35,
          trail: spec.trail
        }
      );
    }
    if (!mobile) {
      const core = Math.min(36, maxSparks - activeSparks);
      for (let i = 0; i < core; i += 1) {
        const dir = sphereDir(i, core, launched * 5 + i);
        spawnSpark(
          rocket.pos.x,
          rocket.pos.y,
          rocket.pos.z,
          dir[0] * spec.speed * 0.38,
          dir[1] * spec.speed * 0.38,
          dir[2] * spec.speed * 0.38,
          colorB,
          colorA,
          {
            life: spec.life * 0.55,
            drag: spec.drag + 0.2,
            gravity: spec.gravity * 0.8,
            size: 2.4,
            strobe: 0,
            brightness: 2.8,
            trail: 0.45
          }
        );
      }
    }
  }

  function pushRocket(spec) {
    rockets.push(spec);
  }

  function launchRegular(elapsed) {
    if (rockets.length) return;
    const pattern = patternOrder[launched % patternOrder.length];
    const colors = palette[launched % palette.length];
    const origin = regularBurstOrigin();
    const start = new THREE.Vector3(
      origin.x * 0.08 + (hash(launched + 3) - 0.5) * 1.4,
      0.45,
      Math.max(1.2, origin.z * 0.12)
    );
    pushRocket({
      pattern,
      pos: start.clone(),
      start,
      origin,
      age: 0,
      flight: 1.72 + hash(launched + 11) * 0.18,
      colorA: new THREE.Color(colors[0]),
      colorB: new THREE.Color(colors[1]),
      colorC: new THREE.Color(colors[2]),
      trailTimer: 0
    });
    launched += 1;
    currentGlyph = "";
    nextRegularAt = elapsed + regularGap;
  }

  function launchPhrase(elapsed) {
    if (rockets.length || glyphCount) return false;
    frozenPhrase = clonePhraseLayout(phraseLayout());
    const layout = frozenPhrase;
    const flight = 1.86;
    const colors = [
      [0xff6b78, 0xffd36a, 0xfff1c4],
      [0x5dffc4, 0xffef7a, 0xe7fff6],
      [0xff8ad4, 0xffe08a, 0xffd6f0],
      [0x7ec8ff, 0xc89bff, 0xf2f6ff]
    ];
    phraseSerial += 1;
    pendingGlyphBursts.length = 0;
    updateCameraBasis();
    const launchBase = camera
      ? camera.position.clone().addScaledVector(glyphLook, 5.4)
      : new THREE.Vector3(0, 0.42, 12);
    for (let i = 0; i < GLYPHS.length; i += 1) {
      const origin = layout.centers[i].clone();
      const start = launchBase.clone().addScaledVector(layout.right, (i - 1.5) * 0.92);
      start.y = 0.42;
      pushRocket({
        pattern: "glyph",
        glyphIndex: i,
        glyphPoints: glyphLibrary[i],
        pos: start.clone(),
        start,
        origin,
        age: 0,
        flight,
        colorA: new THREE.Color(colors[i][0]),
        colorB: new THREE.Color(colors[i][1]),
        colorC: new THREE.Color(colors[i][2]),
        trailTimer: 0
      });
    }
    launched += GLYPHS.length;
    currentGlyph = GLYPHS.join("");
    nextPhraseAt = elapsed + PHRASE_GAP_SECONDS;
    nextRegularAt = elapsed + Math.max(regularGap, 7.5);
    return true;
  }

  function updateSparks(elapsed, dt) {
    trailSampleAcc += dt;
    const shiftTrail = trailSampleAcc >= 0.016;
    if (shiftTrail) trailSampleAcc = Math.min(trailSampleAcc - 0.016, 0.016);
    const windX = Math.sin(elapsed * 0.31) * 0.18;
    let i = 0;
    while (i < activeSparks) {
      spAge[i] += dt;
      if (spAge[i] >= spLife[i] || spPosY[i] < 0.2) {
        removeSpark(i);
        continue;
      }
      const dragFactor = Math.exp(-spDrag[i] * dt);
      spVelX[i] = spVelX[i] * dragFactor + windX * dt * spWind[i];
      spVelY[i] = spVelY[i] * dragFactor - spGravity[i] * dt;
      spVelZ[i] = spVelZ[i] * dragFactor;
      spPosX[i] += spVelX[i] * dt;
      spPosY[i] += spVelY[i] * dt;
      spPosZ[i] += spVelZ[i] * dt;

      const hBase = i * trailPoints;
      if (shiftTrail) {
        for (let h = trailPoints - 1; h > 0; h -= 1) {
          spHistX[hBase + h] = spHistX[hBase + h - 1];
          spHistY[hBase + h] = spHistY[hBase + h - 1];
          spHistZ[hBase + h] = spHistZ[hBase + h - 1];
        }
      }
      spHistX[hBase] = spPosX[i];
      spHistY[hBase] = spPosY[i];
      spHistZ[hBase] = spPosZ[i];

      const t = spAge[i] / spLife[i];
      const fade = Math.pow(1 - t, 1.4);
      let flicker = 1;
      if (spStrobe[i] > 0) {
        flicker = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * spStrobe[i] + i * 1.7), 3);
      }
      const bri = spBrightness[i] * fade * flicker;
      const cr = THREE.MathUtils.lerp(spColR[i], spCol2R[i], t);
      const cg = THREE.MathUtils.lerp(spColG[i], spCol2G[i], t);
      const cb = THREE.MathUtils.lerp(spColB[i], spCol2B[i], t);
      let headIndex = i * trailPoints;
      let i3 = headIndex * 3;
      headPos[i3] = spPosX[i];
      headPos[i3 + 1] = spPosY[i];
      headPos[i3 + 2] = spPosZ[i];
      headCol[i3] = cr * bri;
      headCol[i3 + 1] = cg * bri;
      headCol[i3 + 2] = cb * bri;
      headSize[headIndex] = spSize[i] * (0.55 + 0.55 * fade) * (0.78 + 0.22 * flicker);
      for (let h = 1; h < trailPoints; h += 1) {
        const bead = headIndex + h;
        const b3 = bead * 3;
        const fadeBead = Math.pow(1 - h / trailPoints, 1.25) * spTrailFade[i] * fade;
        headPos[b3] = spHistX[hBase + h];
        headPos[b3 + 1] = spHistY[hBase + h];
        headPos[b3 + 2] = spHistZ[hBase + h];
        headCol[b3] = cr * bri * fadeBead;
        headCol[b3 + 1] = cg * bri * fadeBead;
        headCol[b3 + 2] = cb * bri * fadeBead;
        headSize[bead] = spSize[i] * (0.42 + 0.38 * fadeBead);
      }

      const tf = spTrailFade[i] * fade * 1.15;
      let segPtr = i * trailSegs * 6;
      for (let s = 0; s < trailSegs; s += 1) {
        const w0 = Math.pow(1 - s / trailSegs, 1.35) * tf * spBrightness[i];
        const w1 = Math.pow(1 - (s + 1) / trailSegs, 1.35) * tf * spBrightness[i];
        const a = hBase + s;
        const b = hBase + s + 1;
        trailPos[segPtr] = spHistX[a];
        trailPos[segPtr + 1] = spHistY[a];
        trailPos[segPtr + 2] = spHistZ[a];
        trailPos[segPtr + 3] = spHistX[b];
        trailPos[segPtr + 4] = spHistY[b];
        trailPos[segPtr + 5] = spHistZ[b];
        trailCol[segPtr] = cr * bri * w0;
        trailCol[segPtr + 1] = cg * bri * w0;
        trailCol[segPtr + 2] = cb * bri * w0;
        trailCol[segPtr + 3] = cr * bri * w1;
        trailCol[segPtr + 4] = cg * bri * w1;
        trailCol[segPtr + 5] = cb * bri * w1;
        segPtr += 6;
      }
      i += 1;
    }
    headGeo.setDrawRange(0, activeSparks * trailPoints);
    headGeo.attributes.position.needsUpdate = true;
    headGeo.attributes.color.needsUpdate = true;
    headGeo.attributes.aSize.needsUpdate = true;
    trailGeo.setDrawRange(0, activeSparks * trailSegs * 2);
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function busy() {
    return rockets.length > 0 || activeSparks > 8 || glyphCount > 0 || pendingGlyphBursts.length > 0;
  }

  return {
    group,
    resetSchedule(elapsed, phraseDelay = 16, regularDelay = 3.6) {
      nextPhraseAt = elapsed + phraseDelay;
      nextRegularAt = elapsed + regularDelay;
    },
    launch(elapsed) {
      rockets.length = 0;
      activeSparks = 0;
      glyphCount = 0;
      pendingGlyphBursts.length = 0;
      frozenPhrase = null;
      glyphGeo.setDrawRange(0, 0);
      launchPhrase(elapsed);
    },
    launchRegular(elapsed) {
      rockets.length = 0;
      activeSparks = 0;
      launchRegular(elapsed);
    },
    update(elapsed, enabled) {
      const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, elapsed - lastElapsed));
      lastElapsed = elapsed;
      if (enabled) {
        if (elapsed >= nextPhraseAt) {
          if (busy()) nextPhraseAt = elapsed + 0.7;
          else launchPhrase(elapsed);
        } else if (elapsed >= nextRegularAt && elapsed < nextPhraseAt - 2.4) {
          if (busy()) nextRegularAt = elapsed + 0.55;
          else launchRegular(elapsed);
        }
      }
      for (let r = rockets.length - 1; r >= 0; r -= 1) {
        const rocket = rockets[r];
        rocket.age += dt;
        const u = Math.min(1, rocket.age / rocket.flight);
        const ease = 1 - Math.pow(1 - u, 1.65);
        rocket.pos.lerpVectors(rocket.start, rocket.origin, ease);
        rocket.trailTimer += dt;
        if (rocket.trailTimer > (mobile ? 0.045 : 0.028) && activeSparks < maxSparks) {
          rocket.trailTimer = 0;
          spawnSpark(
            rocket.pos.x,
            rocket.pos.y,
            rocket.pos.z,
            (hash(elapsed * 20 + r) - 0.5) * 0.25,
            -0.55,
            (hash(elapsed * 13 + r) - 0.5) * 0.25,
            rocket.pattern === "glyph" ? rocket.colorA : new THREE.Color(1, 0.86, 0.52),
            rocket.pattern === "glyph" ? rocket.colorB : new THREE.Color(1, 0.62, 0.28),
            { life: 0.52, drag: 2.4, gravity: 1.2, size: 3.6, strobe: 0, brightness: 2.7, trail: 0.95 }
          );
        }
        if (u >= 1) {
          burst(rocket);
          rockets.splice(r, 1);
        }
      }
      updateSparks(elapsed, dt);
      updateGlyph(dt);
      for (let f = flashes.length - 1; f >= 0; f -= 1) {
        const flash = flashes[f];
        flash.age += dt;
        const t = flash.age / flash.duration;
        flash.material.opacity = Math.max(0, 1 - t);
        flash.sprite.scale.setScalar(flash.maxScale * (0.35 + t * 0.9));
        if (t >= 1) {
          group.remove(flash.sprite);
          flash.material.dispose();
          flashes.splice(f, 1);
        }
      }
    },
    get active() {
      return rockets.length + (activeSparks > 0 || glyphCount > 0 ? 1 : 0);
    },
    get launched() {
      return launched;
    },
    get glyph() {
      return currentGlyph;
    }
  };
}
