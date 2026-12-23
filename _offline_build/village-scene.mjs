import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function makeCanvasTexture(THREE, renderer, draw, size = 256, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  draw(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function hash(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function createVillageScene({
  THREE,
  RoundedBoxGeometry,
  worldPanGroup,
  snowCoverMaterial,
  renderer,
  GROUND_Y,
  GLTFLoader
}) {
  const smokePuffs = [];
  const giftGroup = new THREE.Group();
  giftGroup.name = "giftGroup";

  const plasterTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.fillStyle = "#cbb79a";
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 1400; i += 1) {
      const shade = 170 + hash(i) * 50;
      context.fillStyle = `rgba(${shade}, ${shade - 18}, ${shade - 42}, 0.18)`;
      context.fillRect(hash(i + 2) * size, hash(i + 5) * size, 2 + hash(i + 8) * 5, 1 + hash(i + 9) * 3);
    }
    context.strokeStyle = "rgba(92, 64, 38, 0.12)";
    for (let y = 18; y < size; y += 28) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(size, y + 2);
      context.stroke();
    }
  });

  const timberTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.fillStyle = "#6a4328";
    context.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 18) {
      context.fillStyle = x % 36 === 0 ? "#5a3720" : "#754a2c";
      context.fillRect(x, 0, 16, size);
      context.strokeStyle = "rgba(30, 16, 8, 0.28)";
      context.beginPath();
      context.moveTo(x + 4, 0);
      context.bezierCurveTo(x + 10, size * 0.3, x + 2, size * 0.7, x + 8, size);
      context.stroke();
    }
  });

  const brickTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.fillStyle = "#6d3a2c";
    context.fillRect(0, 0, size, size);
    const brickH = 18;
    const brickW = 36;
    for (let row = 0; row < size / brickH; row += 1) {
      const offset = row % 2 ? brickW / 2 : 0;
      for (let col = -1; col < size / brickW + 1; col += 1) {
        const tone = 90 + hash(row * 20 + col) * 40;
        context.fillStyle = `rgb(${tone + 40}, ${tone - 10}, ${tone - 22})`;
        context.fillRect(col * brickW + offset + 1, row * brickH + 1, brickW - 2, brickH - 2);
      }
    }
  });

  const roofTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.fillStyle = "#3d2a24";
    context.fillRect(0, 0, size, size);
    for (let row = 0; row < 16; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const x = col * 28 + (row % 2) * 14;
        const y = row * 16;
        context.fillStyle = row % 2 ? "#4a332c" : "#3a2822";
        context.beginPath();
        context.moveTo(x, y + 14);
        context.lineTo(x + 13, y);
        context.lineTo(x + 26, y + 14);
        context.closePath();
        context.fill();
      }
    }
  });

  const needleTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    context.strokeStyle = "#3b2916";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx, size * 0.96);
    context.quadraticCurveTo(cx + 10, size * 0.5, cx - 2, size * 0.06);
    context.stroke();
    for (let i = 0; i < 120; i += 1) {
      const t = i / 119;
      const y = size * (0.9 - t * 0.8);
      const spread = 16 + (1 - Math.abs(t - 0.45) * 1.4) * 78;
      for (const side of [-1, 1]) {
        const length = spread * (0.42 + hash(i * 3 + side) * 0.58);
        context.strokeStyle = `rgba(${18 + hash(i) * 24}, ${68 + hash(i + 4) * 46}, ${24 + hash(i + 7) * 18}, 0.92)`;
        context.lineWidth = 1.05 + hash(i + 11) * 1.1;
        context.beginPath();
        context.moveTo(cx, y);
        context.quadraticCurveTo(
          cx + side * length * 0.45,
          y - 6,
          cx + side * length,
          y - 10 - hash(i + 13) * 16
        );
        context.stroke();
      }
    }
  }, 512);

  const barkTexture = makeCanvasTexture(THREE, renderer, (context, size) => {
    context.fillStyle = "#3a2618";
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i += 1) {
      context.strokeStyle = `rgba(${20 + hash(i) * 30}, ${12 + hash(i + 2) * 16}, 8, 0.45)`;
      context.lineWidth = 2 + hash(i + 3) * 3;
      context.beginPath();
      const x = hash(i + 5) * size;
      context.moveTo(x, 0);
      context.bezierCurveTo(x + 8, size * 0.3, x - 10, size * 0.7, x + 4, size);
      context.stroke();
    }
  });

  const barkMaterial = new THREE.MeshStandardMaterial({
    map: barkTexture,
    color: 0x6a4a32,
    roughness: 0.92,
    metalness: 0
  });
  const needleMaterial = new THREE.MeshStandardMaterial({
    map: needleTexture,
    color: 0xe7f6d4,
    roughness: 0.74,
    emissive: 0x102016,
    emissiveIntensity: 0.08,
    metalness: 0,
    transparent: false,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    depthWrite: true
  });
  const snowNeedleMaterial = needleMaterial.clone();
  snowNeedleMaterial.color = new THREE.Color(0xeaf3f8);
  snowNeedleMaterial.alphaTest = 0.34;
  const plasterMaterial = new THREE.MeshStandardMaterial({
    map: plasterTexture,
    color: 0xf0e2cc,
    roughness: 0.86
  });
  const timberMaterial = new THREE.MeshStandardMaterial({
    map: timberTexture,
    color: 0xc4a07a,
    roughness: 0.8
  });
  const brickMaterial = new THREE.MeshStandardMaterial({
    map: brickTexture,
    color: 0xd8b0a0,
    roughness: 0.88
  });
  const roofMaterial = new THREE.MeshStandardMaterial({
    map: roofTexture,
    color: 0x8a6a5c,
    roughness: 0.74
  });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: 0xffd7a0,
    emissive: 0xffb45a,
    emissiveIntensity: 1.85,
    roughness: 0.28
  });
  const windowFrame = new THREE.MeshStandardMaterial({
    color: 0x3a2718,
    roughness: 0.7
  });
  const doorMaterial = new THREE.MeshStandardMaterial({
    map: timberTexture,
    color: 0x8a5a38,
    roughness: 0.72
  });

  function createSantaHat(scale = 1) {
    const hat = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({
      color: 0xb31d24,
      roughness: 0.58,
      metalness: 0.04
    });
    const white = new THREE.MeshStandardMaterial({
      color: 0xf3efe6,
      roughness: 0.8
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 18), red);
    cone.rotation.z = 0.62;
    cone.position.set(0.05, 0.18, 0);
    cone.castShadow = true;
    hat.add(cone);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.042, 10, 22), white);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.03;
    hat.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), white);
    pom.position.set(0.18, 0.31, 0);
    hat.add(pom);
    hat.scale.setScalar(scale);
    return hat;
  }

  function createGiftPaper(body, accent, pattern = "dots") {
    return makeCanvasTexture(THREE, renderer, (context, size) => {
      context.fillStyle = body;
      context.fillRect(0, 0, size, size);
      context.strokeStyle = accent;
      context.fillStyle = accent;
      if (pattern === "stripe") {
        context.globalAlpha = 0.28;
        for (let x = -size; x < size * 2; x += 22) {
          context.fillRect(x, 0, 8, size);
        }
      } else if (pattern === "holly") {
        context.globalAlpha = 0.42;
        for (let y = 16; y < size; y += 36) {
          for (let x = 16; x < size; x += 36) {
            context.beginPath();
            context.ellipse(x, y, 7, 3.2, 0.6, 0, Math.PI * 2);
            context.fill();
            context.beginPath();
            context.arc(x + 5, y + 4, 2.1, 0, Math.PI * 2);
            context.fill();
          }
        }
      } else if (pattern === "snow") {
        context.globalAlpha = 0.5;
        context.lineWidth = 1.3;
        for (let y = 20; y < size; y += 40) {
          for (let x = 20; x < size; x += 40) {
            for (let arm = 0; arm < 6; arm += 1) {
              const angle = (arm / 6) * Math.PI * 2;
              context.beginPath();
              context.moveTo(x, y);
              context.lineTo(x + Math.cos(angle) * 8, y + Math.sin(angle) * 8);
              context.stroke();
            }
          }
        }
      } else {
        context.globalAlpha = 0.22;
        context.lineWidth = 1.4;
        for (let offset = -size; offset < size * 2; offset += 28) {
          context.beginPath();
          context.moveTo(offset, 0);
          context.lineTo(offset + size, size);
          context.stroke();
        }
        context.globalAlpha = 0.55;
        for (let y = 18; y < size; y += 42) {
          for (let x = 18; x < size; x += 42) {
            context.beginPath();
            context.arc(x, y, 3.2, 0, Math.PI * 2);
            context.fill();
          }
        }
      }
    });
  }

  function createBow(material, height) {
    const bow = new THREE.Group();
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 10, 24), material);
      loop.scale.set(1.15, 0.72, 0.55);
      loop.position.set(side * 0.11, height + 0.16, 0);
      loop.rotation.set(0.2, side * 0.35, side * -0.7);
      bow.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.3, 0.012), material);
      tail.position.set(side * 0.055, height - 0.02, 0.03);
      tail.rotation.z = side * 0.42;
      bow.add(tail);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), material);
    knot.scale.set(1.2, 0.8, 0.9);
    knot.position.y = height + 0.15;
    bow.add(knot);
    return bow;
  }

  function createGiftTag() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 80;
    const context = canvas.getContext("2d");
    context.fillStyle = "#f4ead2";
    context.fillRect(0, 0, 128, 80);
    context.strokeStyle = "#8f1d1d";
    context.strokeRect(6, 6, 116, 68);
    context.fillStyle = "#7b1e1e";
    context.font = "600 18px Georgia, serif";
    context.textAlign = "center";
    context.fillText("Noël", 64, 46);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.14),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, side: THREE.DoubleSide })
    );
    return tag;
  }

  const palette = [
    { body: "#7b1e1e", hex: 0x7b1e1e, ribbon: 0xd4af37, accent: "#f0d98d", hat: true, pattern: "dots", kind: "doll", doll: "teddy" },
    { body: "#0b3d2e", hex: 0x0b3d2e, ribbon: 0xd4af37, accent: "#e8dfbd", hat: false, pattern: "holly", kind: "letter", doll: "" },
    { body: "#c9a24a", hex: 0xc9a24a, ribbon: 0x7b1e1e, accent: "#fff0bd", hat: false, pattern: "stripe", kind: "card", doll: "" },
    { body: "#8f2525", hex: 0x8f2525, ribbon: 0xe2c35c, accent: "#f7e4aa", hat: true, pattern: "snow", kind: "doll", doll: "penguin" },
    { body: "#123f31", hex: 0x123f31, ribbon: 0x9d2b2b, accent: "#d8c682", hat: false, pattern: "dots", kind: "namecard", doll: "" },
    { body: "#efe6d2", hex: 0xefe6d2, ribbon: 0x1e624a, accent: "#d4af37", hat: false, pattern: "holly", kind: "doll", doll: "reindeer" },
    { body: "#9d2b2b", hex: 0x9d2b2b, ribbon: 0xf0d98d, accent: "#fff4cc", hat: false, pattern: "stripe", kind: "letter", doll: "" },
    { body: "#1d4a3a", hex: 0x1d4a3a, ribbon: 0xf0d98d, accent: "#f7e7b0", hat: false, pattern: "snow", kind: "card", doll: "" },
    { body: "#f3e6c8", hex: 0xf3e6c8, ribbon: 0x8f1d1d, accent: "#d4af37", hat: false, pattern: "dots", kind: "doll", doll: "bunny" },
    { body: "#6d1f2a", hex: 0x6d1f2a, ribbon: 0xe8d7a2, accent: "#fff4cc", hat: true, pattern: "holly", kind: "namecard", doll: "" },
    { body: "#234e3c", hex: 0x234e3c, ribbon: 0xd4af37, accent: "#f4e2b0", hat: false, pattern: "stripe", kind: "doll", doll: "snowbear" },
    { body: "#b8862f", hex: 0xb8862f, ribbon: 0x7b1e1e, accent: "#fff0bd", hat: false, pattern: "snow", kind: "letter", doll: "" },
    { body: "#f7f1e4", hex: 0xf7f1e4, ribbon: 0x1e624a, accent: "#c9a24a", hat: false, pattern: "holly", kind: "card", doll: "" },
    { body: "#8c2430", hex: 0x8c2430, ribbon: 0xf0d98d, accent: "#ffe9b0", hat: false, pattern: "dots", kind: "doll", doll: "fox" }
  ];
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x020508,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });

  palette.forEach((colors, index) => {
    const angle = (index / palette.length) * Math.PI * 2 + (hash(index + 3) - 0.5) * 0.4;
    const radius = 3.15 + hash(index + 8) * 1.55;
    const width = (index < 8 ? 0.72 : 0.52) + hash(index + 11) * 0.28;
    const height = 0.52 + hash(index + 14) * 0.34;
    const depth = 0.64 + hash(index + 17) * 0.38;
    const gift = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: colors.hex,
      map: createGiftPaper(colors.body, colors.accent, colors.pattern),
      roughness: 0.34,
      metalness: 0.08,
      emissive: colors.hex,
      emissiveIntensity: 0.04
    });
    const ribbonMaterial = new THREE.MeshStandardMaterial({
      color: colors.ribbon,
      roughness: 0.18,
      metalness: 0.78,
      emissive: colors.ribbon,
      emissiveIntensity: 0.16
    });

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28), shadowMaterial.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(width * 0.78, depth * 0.78, 1);
    shadow.position.y = -0.02;
    gift.add(shadow);

    const body = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, 0.06), bodyMaterial);
    body.position.y = height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    gift.add(body);

    const lid = new THREE.Mesh(
      new RoundedBoxGeometry(width * 1.06, height * 0.12, depth * 1.06, 4, 0.035),
      bodyMaterial
    );
    const lidGroup = new THREE.Group();
    lid.position.y = height * 0.02;
    lidGroup.position.y = height * 0.94;
    lidGroup.add(lid);
    const lidRibbonLong = new THREE.Mesh(
      new RoundedBoxGeometry(width * 0.13, height * 0.14, depth + 0.04, 3, 0.02),
      ribbonMaterial
    );
    lidRibbonLong.position.y = height * 0.02;
    lidGroup.add(lidRibbonLong);
    const lidRibbonCross = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.04, height * 0.14, depth * 0.13, 3, 0.02),
      ribbonMaterial
    );
    lidRibbonCross.position.y = height * 0.02;
    lidGroup.add(lidRibbonCross);
    lidGroup.add(createBow(ribbonMaterial, height * 0.08));
    gift.add(lidGroup);

    const tissue = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.86 })
    );
    tissue.scale.set(width * 0.34, 0.08, depth * 0.3);
    tissue.position.y = height * 0.72;
    gift.add(tissue);

    const ribbonLong = new THREE.Mesh(
      new RoundedBoxGeometry(width * 0.13, height + 0.02, depth + 0.03, 3, 0.02),
      ribbonMaterial
    );
    ribbonLong.position.y = height / 2;
    gift.add(ribbonLong);
    const ribbonCross = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.03, height + 0.02, depth * 0.13, 3, 0.02),
      ribbonMaterial
    );
    ribbonCross.position.y = height / 2;
    gift.add(ribbonCross);

    const tag = createGiftTag();
    tag.position.set(width * 0.28, height * 0.42, depth * 0.52);
    tag.rotation.y = 0.2;
    gift.add(tag);

    const snowCap = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      snowCoverMaterial
    );
    snowCap.scale.set(width * 0.42, 0.06 + hash(index) * 0.04, depth * 0.34);
    snowCap.position.set((hash(index + 2) - 0.5) * 0.08, height * 0.08, (hash(index + 4) - 0.5) * 0.05);
    lidGroup.add(snowCap);

    if (colors.hat) {
      const hat = createSantaHat(0.92);
      hat.position.set(-width * 0.12, height * 0.12, depth * 0.08);
      hat.rotation.y = 0.4;
      lidGroup.add(hat);
    }

    const ring = index < 8 ? 0 : 1;
    const placedRadius = ring === 0 ? 4.05 + hash(index + 8) * 0.7 : 5.55 + hash(index + 8) * 1.05;
    const placedAngle = (index / palette.length) * Math.PI * 2 + (hash(index + 3) - 0.5) * 0.28;
    gift.position.set(Math.cos(placedAngle) * placedRadius, GROUND_Y + 0.045, Math.sin(placedAngle) * placedRadius);
    gift.rotation.y = hash(index + 21) * Math.PI * 2;
    gift.scale.setScalar((ring === 0 ? 0.92 : 0.74) + hash(index + 24) * 0.16);
    const scatterAngle = placedAngle + 0.7 + hash(index + 31) * 0.8;
    const scatterRadius = 10.4 + hash(index + 34) * 2.1;
    gift.userData.keepsake = {
      index,
      kind: colors.kind,
      doll: colors.doll,
      lid: lidGroup,
      lidBaseY: lidGroup.position.y,
      shadow,
      home: gift.position.clone(),
      homeRotY: gift.rotation.y,
      scatter: new THREE.Vector3(
        Math.cos(scatterAngle) * scatterRadius,
        2.15 + hash(index + 37) * 3.2,
        Math.sin(scatterAngle) * scatterRadius
      ),
      open: 0,
      targetOpen: 0,
      phase: hash(index + 41) * Math.PI * 2,
      baseScale: gift.scale.x
    };
    gift.traverse((child) => {
      child.userData.giftIndex = index;
    });
    giftGroup.add(gift);
  });

  const smallPalette = [
    { model: "presentACube", kind: "letter", doll: "", body: "#8f1d1d", hex: 0x8f1d1d, ribbon: 0xd4af37, accent: "#f0d98d", pattern: "dots" },
    { model: "presentARound", kind: "doll", doll: "penguin", body: "#0f3f32", hex: 0x0f3f32, ribbon: 0xe2c35c, accent: "#f7e4aa", pattern: "holly" },
    { model: "presentBCube", kind: "card", doll: "", body: "#c9a24a", hex: 0xc9a24a, ribbon: 0x7b1e1e, accent: "#fff0bd", pattern: "stripe" },
    { model: "presentARectangle", kind: "doll", doll: "bunny", body: "#efe6d2", hex: 0xefe6d2, ribbon: 0x1e624a, accent: "#d4af37", pattern: "snow" },
    { model: "presentBRound", kind: "namecard", doll: "", body: "#6d1f2a", hex: 0x6d1f2a, ribbon: 0xe8d7a2, accent: "#fff4cc", pattern: "holly" },
    { model: "presentBRectangle", kind: "letter", doll: "", body: "#1d4a3a", hex: 0x1d4a3a, ribbon: 0xf0d98d, accent: "#f7e7b0", pattern: "dots" },
    { model: "presentACube", kind: "doll", doll: "fox", body: "#9d2b2b", hex: 0x9d2b2b, ribbon: 0xf0d98d, accent: "#fff4cc", pattern: "stripe" },
    { model: "presentARound", kind: "card", doll: "", body: "#f3e6c8", hex: 0xf3e6c8, ribbon: 0x8f1d1d, accent: "#d4af37", pattern: "holly" },
    { model: "presentBCube", kind: "doll", doll: "snowbear", body: "#234e3c", hex: 0x234e3c, ribbon: 0xd4af37, accent: "#f4e2b0", pattern: "snow" },
    { model: "presentBRound", kind: "letter", doll: "", body: "#7b1e1e", hex: 0x7b1e1e, ribbon: 0xd4af37, accent: "#f0d98d", pattern: "dots" }
  ];

  function addSmallHandmadeGift(colors, index) {
    const width = 0.28 + hash(index + 61) * 0.08;
    const height = 0.22 + hash(index + 64) * 0.08;
    const depth = 0.26 + hash(index + 67) * 0.08;
    const gift = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: colors.hex,
      map: createGiftPaper(colors.body, colors.accent, colors.pattern),
      roughness: 0.3,
      metalness: 0.1,
      emissive: colors.hex,
      emissiveIntensity: 0.05
    });
    const ribbonMaterial = new THREE.MeshStandardMaterial({
      color: colors.ribbon,
      roughness: 0.16,
      metalness: 0.84,
      emissive: colors.ribbon,
      emissiveIntensity: 0.18
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), shadowMaterial.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(width * 0.82, depth * 0.82, 1);
    shadow.position.y = -0.02;
    gift.add(shadow);
    const body = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, 0.035), bodyMaterial);
    body.position.y = height / 2;
    body.castShadow = true;
    body.userData.handmadeGift = true;
    gift.add(body);
    const lidGroup = new THREE.Group();
    lidGroup.position.y = height * 0.94;
    const lid = new THREE.Mesh(
      new RoundedBoxGeometry(width * 1.08, height * 0.16, depth * 1.08, 3, 0.025),
      bodyMaterial
    );
    lid.userData.handmadeGift = true;
    lidGroup.add(lid);
    const lidRibbon = new THREE.Mesh(
      new RoundedBoxGeometry(width * 0.16, height * 0.18, depth + 0.02, 2, 0.012),
      ribbonMaterial
    );
    lidRibbon.userData.handmadeGift = true;
    lidGroup.add(lidRibbon);
    const bow = createBow(ribbonMaterial, height * 0.02);
    bow.scale.setScalar(0.42);
    bow.traverse((child) => {
      child.userData.handmadeGift = true;
    });
    lidGroup.add(bow);
    gift.add(lidGroup);
    const ribbonLong = new THREE.Mesh(
      new RoundedBoxGeometry(width * 0.14, height + 0.01, depth + 0.02, 2, 0.012),
      ribbonMaterial
    );
    ribbonLong.position.y = height / 2;
    ribbonLong.userData.handmadeGift = true;
    gift.add(ribbonLong);
    const seal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.012, 16),
      new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.38, metalness: 0.18 })
    );
    seal.rotation.x = Math.PI / 2;
    seal.position.set(width * 0.22, height * 0.52, depth * 0.52);
    seal.userData.handmadeGift = true;
    gift.add(seal);

    const placedAngle = (index / smallPalette.length) * Math.PI * 2 + 0.31 + (hash(index + 71) - 0.5) * 0.22;
    const placedRadius = 3.42 + hash(index + 74) * 0.55 + (index % 2) * 1.55;
    gift.position.set(Math.cos(placedAngle) * placedRadius, GROUND_Y + 0.04, Math.sin(placedAngle) * placedRadius);
    gift.rotation.y = hash(index + 77) * Math.PI * 2;
    gift.scale.setScalar(0.92 + hash(index + 80) * 0.12);
    const scatterAngle = placedAngle + 0.55 + hash(index + 83) * 0.7;
    const scatterRadius = 9.6 + hash(index + 86) * 2.4;
    const giftIndex = palette.length + index;
    gift.userData.keepsake = {
      index: giftIndex,
      kind: colors.kind,
      doll: colors.doll,
      lid: lidGroup,
      lidBaseY: lidGroup.position.y,
      shadow,
      home: gift.position.clone(),
      homeRotY: gift.rotation.y,
      scatter: new THREE.Vector3(
        Math.cos(scatterAngle) * scatterRadius,
        1.85 + hash(index + 89) * 3.4,
        Math.sin(scatterAngle) * scatterRadius
      ),
      open: 0,
      targetOpen: 0,
      phase: hash(index + 92) * Math.PI * 2,
      baseScale: gift.scale.x,
      small: true,
      model: colors.model
    };
    gift.traverse((child) => {
      child.userData.giftIndex = giftIndex;
    });
    giftGroup.add(gift);
    return gift;
  }

  smallPalette.forEach((colors, index) => {
    addSmallHandmadeGift(colors, index);
  });
  worldPanGroup.add(giftGroup);

  async function loadPackedPresent(modelKey) {
    if (!GLTFLoader) return null;
    const loader = new GLTFLoader();
    const embedded = window.__GIFT_ASSETS__ && window.__GIFT_ASSETS__[modelKey];
    if (typeof embedded === "string" && embedded.startsWith("data:")) {
      const buffer = await (await fetch(embedded)).arrayBuffer();
      return new Promise((resolve, reject) => loader.parse(buffer, "", resolve, reject));
    }
    const file = {
      presentACube: "assets/gifts/present-a-cube.packed.glb",
      presentARectangle: "assets/gifts/present-a-rectangle.packed.glb",
      presentARound: "assets/gifts/present-a-round.packed.glb",
      presentBCube: "assets/gifts/present-b-cube.packed.glb",
      presentBRectangle: "assets/gifts/present-b-rectangle.packed.glb",
      presentBRound: "assets/gifts/present-b-round.packed.glb"
    }[modelKey];
    if (!file) return null;
    return loader.loadAsync(file);
  }

  async function dressSmallGifts() {
    const cache = new Map();
    for (const gift of giftGroup.children) {
      const keepsake = gift.userData.keepsake;
      if (!keepsake?.small) continue;
      try {
        if (!cache.has(keepsake.model)) {
          cache.set(keepsake.model, await loadPackedPresent(keepsake.model));
        }
        const gltf = cache.get(keepsake.model);
        if (!gltf) continue;
        const model = gltf.scene.clone(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const target = 0.34 + hash(keepsake.index + 3) * 0.06;
        const scale = target / Math.max(size.y, 0.001);
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale;
        model.traverse((child) => {
          child.userData.giftIndex = keepsake.index;
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        gift.traverse((child) => {
          if (child.userData.handmadeGift) child.visible = false;
        });
        gift.add(model);
        keepsake.lidBaseY = keepsake.lid.position.y;
      } catch (error) {
        console.warn("Small gift model failed", keepsake.model, error);
      }
    }
  }
  function mergeGiftMeshes(gift) {
    const keepsake = gift.userData.keepsake;
    if (!keepsake) return;
    mergeStaticGroup(keepsake.lid);
    const meshes = [];
    gift.traverse((object) => {
      if (!object.isMesh || object === keepsake.shadow) return;
      let node = object.parent;
      while (node && node !== gift) {
        if (node === keepsake.lid) return;
        node = node.parent;
      }
      meshes.push(object);
    });
    mergeMeshesInto(gift, meshes);
    gift.traverse((child) => {
      child.userData.giftIndex = keepsake.index;
    });
    gift.userData.glowMeshes = null;
  }

  dressSmallGifts().then(() => {
    for (const gift of giftGroup.children) mergeGiftMeshes(gift);
  });

  const firCardGeometry = new THREE.PlaneGeometry(1, 1);
  const firDummy = new THREE.Object3D();
  firDummy.rotation.order = "YXZ";

  function stampFirInstances(mesh, slots) {
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      firDummy.position.set(slot.x, slot.y, slot.z);
      firDummy.rotation.set(slot.rx, slot.ry, 0);
      firDummy.scale.set(slot.sx, slot.sy, 1);
      firDummy.updateMatrix();
      mesh.setMatrixAt(i, firDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  }

  function createFirTree(height, options = {}) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(height * 0.016, height * 0.034, height * 0.3, 9),
      barkMaterial
    );
    trunk.position.y = height * 0.15;
    trunk.castShadow = true;
    tree.add(trunk);

    const layers = options.layers || 10;
    const needleSlots = [];
    const snowSlots = [];
    for (let layer = 0; layer < layers; layer += 1) {
      const t = layer / (layers - 1);
      const y = height * (0.16 + t * 0.78);
      const radius = height * (0.3 - t * 0.24);
      const cards = Math.max(5, Math.round((options.density || 8) - t * 2));
      for (let i = 0; i < cards; i += 1) {
        const angle = (i / cards) * Math.PI * 2 + layer * 0.41 + hash(layer * 9 + i);
        const slot = {
          x: Math.cos(angle) * radius * 0.22,
          y,
          z: Math.sin(angle) * radius * 0.22,
          rx: -0.72 + t * 0.28,
          ry: angle + Math.PI / 2,
          sx: radius * 1.85,
          sy: radius * 1.45
        };
        needleSlots.push(slot);
        if (t > 0.28 && i % 2 === 0) {
          snowSlots.push({
            x: slot.x,
            y: slot.y + radius * 0.12,
            z: slot.z,
            rx: slot.rx,
            ry: slot.ry,
            sx: slot.sx * 0.92,
            sy: slot.sy * 0.55
          });
        }
      }
    }
    const needles = new THREE.InstancedMesh(firCardGeometry, needleMaterial, needleSlots.length);
    stampFirInstances(needles, needleSlots);
    tree.add(needles);
    if (snowSlots.length) {
      const snow = new THREE.InstancedMesh(firCardGeometry, snowNeedleMaterial, snowSlots.length);
      stampFirInstances(snow, snowSlots);
      tree.add(snow);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(height * 0.035, height * 0.12, 8), needleMaterial);
    tip.position.y = height * 0.96;
    tree.add(tip);
    return tree;
  }

  function addWindow(house, x, y, z, rotY = 0) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.04), windowFrame);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    house.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), windowGlow);
    glass.position.set(x, y, z);
    glass.rotation.y = rotY;
    glass.translateZ(0.025);
    house.add(glass);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), windowFrame);
    mullionV.position.copy(glass.position);
    house.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), windowFrame);
    mullionH.position.copy(glass.position);
    house.add(mullionH);
  }

  function createCottage({ wall = "plaster", chimney = true, wreath = true } = {}) {
    const house = new THREE.Group();
    const wallMaterial = wall === "timber" ? timberMaterial : wall === "brick" ? brickMaterial : plasterMaterial;
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.16, 1.38), brickMaterial);
    foundation.position.y = 0.08;
    house.add(foundation);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.12, 1.28), wallMaterial);
    body.position.y = 0.72;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 1.18, 0.78, 4, 1), roofMaterial);
    roof.position.y = 1.58;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.08, 1, 0.92);
    roof.castShadow = true;
    house.add(roof);
    // Snow follows the same pyramid pitch and sits on the roof surface,
    // matching village kits that drape a thin snow shell along each slope.
    const snowRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 1.205, 0.8, 4, 1), snowCoverMaterial);
    snowRoof.position.y = 1.612;
    snowRoof.rotation.y = Math.PI / 4;
    snowRoof.scale.set(1.112, 1.015, 0.948);
    snowRoof.castShadow = true;
    snowRoof.receiveShadow = true;
    house.add(snowRoof);
    const snowEave = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.22, 0.045, 4, 1), snowCoverMaterial);
    snowEave.position.y = 1.205;
    snowEave.rotation.y = Math.PI / 4;
    snowEave.scale.set(1.12, 1, 0.96);
    house.add(snowEave);

    addWindow(house, -0.38, 0.78, 0.65);
    addWindow(house, 0.38, 0.78, 0.65);
    addWindow(house, 0.82, 0.78, 0, Math.PI / 2);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.05), doorMaterial);
    door.position.set(0, 0.45, 0.66);
    house.add(door);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.7, roughness: 0.3 })
    );
    knob.position.set(0.1, 0.44, 0.7);
    house.add(knob);

    if (wreath) {
      const wreathMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.035, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0x1d4a2c, roughness: 0.8 })
      );
      wreathMesh.position.set(0, 0.58, 0.7);
      house.add(wreathMesh);
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xb31d24, roughness: 0.45 })
      );
      berry.position.set(0.08, 0.5, 0.72);
      house.add(berry);
    }

    if (chimney) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), brickMaterial);
      stack.position.set(0.48, 1.92, -0.18);
      stack.castShadow = true;
      house.add(stack);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), snowCoverMaterial);
      cap.position.set(0.48, 2.24, -0.18);
      house.add(cap);
      for (let i = 0; i < 5; i += 1) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.07, 8, 6),
          new THREE.MeshBasicMaterial({
            color: 0xc9d4dc,
            transparent: true,
            opacity: 0.16,
            depthWrite: false
          })
        );
        puff.position.set(0.48, 2.32, -0.18);
        puff.userData.smoke = { baseY: 2.32, phase: i * 0.55, speed: 0.16 + i * 0.025 };
        house.add(puff);
        smokePuffs.push(puff);
      }
    }

    return house;
  }

  const candyWhite = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.4 });
  const candyRed = new THREE.MeshStandardMaterial({ color: 0xc1272d, roughness: 0.4 });
  function createCandyCane(scale = 1) {
    const cane = new THREE.Group();
    const white = candyWhite;
    const red = candyRed;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 10), white);
    shaft.position.y = 0.36;
    cane.add(shaft);
    for (let i = 0; i < 6; i += 1) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 6, 12), red);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 0.1 + i * 0.1;
      cane.add(stripe);
    }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 16, Math.PI), white);
    hook.position.set(0.12, 0.72, 0);
    hook.rotation.z = Math.PI;
    cane.add(hook);
    cane.scale.setScalar(scale);
    return cane;
  }

  const snowmanSnow = new THREE.MeshStandardMaterial({ color: 0xf2f6f8, roughness: 0.78 });
  const snowmanCoal = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
  const snowmanNose = new THREE.MeshStandardMaterial({ color: 0xe07a2f, roughness: 0.5 });
  function createSnowman({
    scale = 1,
    scarfColor = 0x9d2b2b,
    hat = true,
    hatScale = 1.15
  } = {}) {
    const snowman = new THREE.Group();
    const snow = snowmanSnow;
    const coal = snowmanCoal;
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), snow);
    base.position.y = 0.36;
    base.castShadow = true;
    snowman.add(base);
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), snow);
    mid.position.y = 0.86;
    mid.castShadow = true;
    snowman.add(mid);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), snow);
    head.position.y = 1.24;
    snowman.add(head);
    for (const [x, y] of [[-0.06, 1.28], [0.06, 1.28]]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), coal);
      eye.position.set(x, y, 0.18);
      snowman.add(eye);
    }
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.03, 0.16, 8),
      snowmanNose
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.22, 0.26);
    snowman.add(nose);
    for (let i = 0; i < 3; i += 1) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), coal);
      button.position.set(0, 0.78 + i * 0.1, 0.26);
      snowman.add(button);
    }
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.04, 8, 16),
      new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.7 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.06;
    snowman.add(scarf);
    const scarfTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.28, 0.035),
      new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.72 })
    );
    scarfTail.position.set(0.12, 0.9, 0.14);
    scarfTail.rotation.z = -0.18;
    snowman.add(scarfTail);
    if (hat) {
      const hatMesh = createSantaHat(hatScale);
      hatMesh.position.y = 1.38;
      snowman.add(hatMesh);
    }
    const armMat = barkMaterial;
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.46, 6), armMat);
      arm.position.set(side * 0.34, 0.9, 0);
      arm.rotation.z = side * 0.9;
      snowman.add(arm);
    }
    snowman.scale.setScalar(scale);
    return snowman;
  }

  function createWreath(scale = 1) {
    const wreath = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.08, 10, 22),
      new THREE.MeshStandardMaterial({ color: 0x1b4a2a, roughness: 0.82 })
    );
    wreath.add(ring);
    for (let i = 0; i < 8; i += 1) {
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0xb31d24 : 0xd4af37, roughness: 0.4 })
      );
      const angle = (i / 8) * Math.PI * 2;
      berry.position.set(Math.cos(angle) * 0.28, Math.sin(angle) * 0.28, 0.04);
      wreath.add(berry);
    }
    wreath.scale.setScalar(scale);
    return wreath;
  }

  const villageRoot = new THREE.Group();
  villageRoot.name = "villageDecor";

  const firPlacements = [
    [-12.4, -11.2, 3.4],
    [-10.1, -14.6, 4.1],
    [-7.2, -12.8, 3.2],
    [-14.6, -8.4, 3.8],
    [11.8, -12.1, 3.6],
    [9.2, -14.8, 4.2],
    [13.6, -9.2, 3.3],
    [6.8, -13.6, 2.9],
    [-4.8, -16.2, 4.6],
    [4.2, -16.6, 4.4],
    [-16.2, -13.4, 3.7],
    [16.4, -13.8, 3.9],
    [-8.6, -9.4, 2.6],
    [8.4, -9.8, 2.7],
    [-1.8, -17.4, 5.1],
    [1.6, -17.8, 4.8],
    [12.8, 3.8, 3.2],
    [14.6, -1.4, 3.6],
    [11.2, 7.1, 2.7],
    [8.6, 9.4, 2.4],
    [-13.6, 2.6, 3.3],
    [-11.4, 6.8, 2.8],
    [-8.8, 9.2, 2.5],
    [15.2, -6.4, 3.4],
    [-15.4, -5.8, 3.5]
  ];
  firPlacements.forEach(([x, z, height], index) => {
    const fir = createFirTree(height, { layers: 9 + (index % 3), density: 7 + (index % 2) });
    fir.position.set(x, 0, z);
    fir.rotation.y = hash(index + 40) * Math.PI * 2;
    fir.scale.setScalar(0.92 + hash(index + 44) * 0.18);
    villageRoot.add(fir);
  });

  const cottages = [
    { x: -8.6, z: -10.8, scale: 1.42, rot: 0.22, wall: "plaster" },
    { x: -6.1, z: -12.6, scale: 1.18, rot: -0.1, wall: "timber" },
    { x: 7.0, z: -11.4, scale: 1.36, rot: -0.24, wall: "brick" },
    { x: 9.8, z: -10.6, scale: 1.16, rot: 0.18, wall: "plaster" },
    { x: -12.2, z: -13.8, scale: 1.02, rot: 0.3, wall: "timber" },
    { x: 12.6, z: -13.4, scale: 1.06, rot: -0.28, wall: "brick" },
    { x: 11.0, z: 5.4, scale: 1.24, rot: -0.82, wall: "timber" },
    { x: 12.4, z: -2.2, scale: 1.1, rot: -1.18, wall: "plaster" },
    { x: -11.2, z: 3.6, scale: 1.16, rot: 0.92, wall: "brick" },
    { x: 11.8, z: -6.4, scale: 1.04, rot: -0.46, wall: "plaster" }
  ];
  cottages.forEach((item) => {
    const house = createCottage({ wall: item.wall });
    house.position.set(item.x, 0, item.z);
    house.rotation.y = item.rot;
    house.scale.setScalar(item.scale);
    villageRoot.add(house);
  });

  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.55, metalness: 0.4 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe2a8,
    emissive: 0xffc56a,
    emissiveIntensity: 2.2,
    roughness: 0.3
  });
  function createLampPost() {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 2.55, 10), lampPoleMat);
    pole.position.y = 1.28;
    lamp.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), lampPoleMat);
    arm.position.set(0.16, 2.48, 0);
    lamp.add(arm);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), lampGlowMat);
    lantern.position.set(0.34, 2.32, 0);
    lamp.add(lantern);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.1, 8), lampPoleMat);
    cap.position.set(0.34, 2.48, 0);
    lamp.add(cap);
    const lampSnow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.05, 8), snowCoverMaterial);
    lampSnow.position.set(0.34, 2.54, 0);
    lamp.add(lampSnow);
    const lampLight = new THREE.PointLight(0xffc978, 6.2, 8, 2);
    lampLight.position.set(0.34, 2.3, 0);
    lamp.add(lampLight);
    const wreath = createWreath(0.55);
    wreath.position.set(0, 1.7, 0.08);
    lamp.add(wreath);
    return lamp;
  }
  [
    [-5.6, 4.8, 0],
    [5.6, 4.8, Math.PI],
    [8.4, 1.6, -1.2],
    [-8.6, 1.8, 1.15],
    [7.8, -4.6, -0.4]
  ].forEach(([x, z, rot]) => {
    const lamp = createLampPost();
    lamp.position.set(x, 0, z);
    lamp.rotation.y = rot;
    villageRoot.add(lamp);
  });

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(3.8, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffc978,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.03;
  villageRoot.add(glow);

  const fenceMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.78 });
  const fenceSnow = snowCoverMaterial;
  for (let i = 0; i < 18; i += 1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), fenceMaterial);
    const x = -6.4 + i * 0.75;
    post.position.set(x, 0.39, -7.4);
    post.castShadow = true;
    villageRoot.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), fenceSnow);
    cap.position.set(x, 0.8, -7.4);
    villageRoot.add(cap);
    if (i % 2 === 0) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 6),
        new THREE.MeshStandardMaterial({
          color: i % 4 === 0 ? 0xffd27a : 0xff8d78,
          emissive: i % 4 === 0 ? 0xffc45a : 0xff6a5a,
          emissiveIntensity: 1.8,
          roughness: 0.3
        })
      );
      bulb.position.set(x, 0.62, -7.32);
      villageRoot.add(bulb);
    }
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.06, 0.06), fenceMaterial);
  rail.position.set(0, 0.6, -7.4);
  villageRoot.add(rail);
  const railSnow = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.035, 0.08), fenceSnow);
  railSnow.position.set(0, 0.65, -7.4);
  villageRoot.add(railSnow);
  const fenceWreath = createWreath(1);
  fenceWreath.position.set(0, 0.72, -7.28);
  villageRoot.add(fenceWreath);

  [
    { x: -4.4, z: 3.5, rot: 0.4, scale: 1, scarf: 0x9d2b2b },
    { x: 4.8, z: 3.7, rot: -0.55, scale: 0.96, scarf: 0x2f5d8a },
    { x: 5.7, z: 3.15, rot: -0.2, scale: 0.68, scarf: 0xd9a23a, hatScale: 0.92 },
    { x: 7.4, z: 0.4, rot: -1.05, scale: 0.84, scarf: 0x3f7a52 },
    { x: -7.2, z: 0.8, rot: 0.95, scale: 0.8, scarf: 0x9d2b2b },
    { x: 6.6, z: -5.2, rot: 2.6, scale: 0.9, scarf: 0x2f5d8a },
    { x: -6.8, z: -5.4, rot: -2.4, scale: 0.86, scarf: 0xd9a23a },
    { x: -1.82, z: 6.45, rot: 0.18, scale: 0.8, scarf: 0x3f7a52, hatScale: 0.95 },
    { x: 1.88, z: 6.38, rot: -0.24, scale: 0.78, scarf: 0x9d2b2b, hatScale: 0.95 }
  ].forEach((item) => {
    const snowman = createSnowman({
      scale: item.scale,
      scarfColor: item.scarf,
      hatScale: item.hatScale || 1.15
    });
    snowman.position.set(item.x, 0, item.z);
    snowman.rotation.y = item.rot;
    villageRoot.add(snowman);
  });

  [
    [-3.2, 4.6, 1],
    [-2.6, 4.9, 0.86],
    [3.4, 4.5, 1.05],
    [4.0, 4.85, 0.9],
    [-5.8, -6.6, 0.95],
    [5.6, -6.7, 1],
    [7.2, 3.2, 0.92],
    [8.1, 2.6, 0.8],
    [-7.6, 3.4, 0.88],
    [9.4, -3.8, 0.9]
  ].forEach(([x, z, scale], index) => {
    const cane = createCandyCane(scale);
    cane.position.set(x, 0, z);
    cane.rotation.y = hash(index + 70) * Math.PI;
    villageRoot.add(cane);
  });

  const mailbox = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.2, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x7b1e1e, roughness: 0.55 })
  );
  box.position.y = 0.92;
  mailbox.add(box);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9, 8), barkMaterial);
  post.position.y = 0.45;
  mailbox.add(post);
  const mailHat = createSantaHat(0.7);
  mailHat.position.set(0, 1.04, 0);
  mailbox.add(mailHat);
  mailbox.position.set(6.5, 0, 4.7);
  villageRoot.add(mailbox);

  const sled = new THREE.Group();
  const sledWood = new THREE.MeshStandardMaterial({ color: 0x8a4a28, roughness: 0.7 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.38), sledWood);
  deck.position.y = 0.16;
  sled.add(deck);
  for (const z of [-0.16, 0.16]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.04, 0.04), new THREE.MeshStandardMaterial({
      color: 0xb0b8be,
      metalness: 0.6,
      roughness: 0.35
    }));
    runner.position.set(0, 0.04, z);
    sled.add(runner);
  }
  sled.position.set(-5.4, 0, 2.6);
  sled.rotation.y = 0.7;
  villageRoot.add(sled);

  const rightSled = sled.clone();
  rightSled.position.set(6.1, 0, 1.35);
  rightSled.rotation.y = -0.85;
  villageRoot.add(rightSled);

  const sideFenceMaterial = fenceMaterial;
  for (let i = 0; i < 10; i += 1) {
    const z = -5.6 + i * 0.78;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), sideFenceMaterial);
    post.position.set(8.9, 0.39, z);
    post.castShadow = true;
    villageRoot.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), fenceSnow);
    cap.position.set(8.9, 0.8, z);
    villageRoot.add(cap);
    if (i % 2 === 0) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 6),
        new THREE.MeshStandardMaterial({
          color: i % 4 === 0 ? 0xffd27a : 0xff8d78,
          emissive: i % 4 === 0 ? 0xffc45a : 0xff6a5a,
          emissiveIntensity: 1.8,
          roughness: 0.3
        })
      );
      bulb.position.set(8.82, 0.62, z);
      villageRoot.add(bulb);
    }
  }
  const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 7.4), sideFenceMaterial);
  sideRail.position.set(8.9, 0.6, -2.1);
  villageRoot.add(sideRail);
  const sideRailSnow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 7.4), fenceSnow);
  sideRailSnow.position.set(8.9, 0.65, -2.1);
  villageRoot.add(sideRailSnow);

  for (const [x, z, rot] of [
    [7.6, -1.8, -0.7],
    [-8.1, -1.4, 0.8]
  ]) {
    const wreathPost = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.35, 8), barkMaterial);
    post.position.y = 0.68;
    wreathPost.add(post);
    const wreath = createWreath(0.72);
    wreath.position.set(0, 1.22, 0.04);
    wreathPost.add(wreath);
    wreathPost.position.set(x, 0, z);
    wreathPost.rotation.y = rot;
    villageRoot.add(wreathPost);
  }

  function bakeMeshGeometry(mesh, rootInverse) {
    const source = mesh.geometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    mesh.updateWorldMatrix(true, false);
    const relative = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
    geometry.applyMatrix4(relative);
    return geometry;
  }

  function mergeMeshesInto(root, meshes) {
    if (meshes.length < 2) return;
    root.updateMatrixWorld(true);
    const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const buckets = new Map();
    for (const mesh of meshes) {
      const material = mesh.material;
      if (!material || Array.isArray(material)) continue;
      const key = material.uuid;
      if (!buckets.has(key)) {
        buckets.set(key, {
          material,
          geometries: [],
          castShadow: false,
          receiveShadow: false
        });
      }
      const bucket = buckets.get(key);
      bucket.geometries.push(bakeMeshGeometry(mesh, rootInverse));
      bucket.castShadow = bucket.castShadow || mesh.castShadow;
      bucket.receiveShadow = bucket.receiveShadow || mesh.receiveShadow;
    }
    for (const mesh of meshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
    }
    for (const bucket of buckets.values()) {
      const merged = mergeGeometries(bucket.geometries, false);
      bucket.geometries.forEach((geometry) => geometry.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      root.add(mesh);
    }
  }

  function mergeStaticGroup(group) {
    const meshes = [];
    group.traverse((object) => {
      if (!object.isMesh || object.isInstancedMesh) return;
      if (object.userData.smoke) return;
      meshes.push(object);
    });
    mergeMeshesInto(group, meshes);
  }

  for (const child of villageRoot.children) {
    if (child.isGroup) mergeStaticGroup(child);
  }
  mergeMeshesInto(
    villageRoot,
    villageRoot.children.filter((child) => child.isMesh && !child.userData.smoke)
  );

  worldPanGroup.add(villageRoot);

  const giftRaycaster = new THREE.Raycaster();
  const giftPointer = new THREE.Vector2();

  function giftByIndex(index) {
    return giftGroup.children.find((gift) => gift.userData.keepsake?.index === index) || null;
  }

  function closeKeepsakes(exceptIndex = -1) {
    for (const gift of giftGroup.children) {
      const keepsake = gift.userData.keepsake;
      if (!keepsake || keepsake.index === exceptIndex) continue;
      keepsake.targetOpen = 0;
    }
  }

  return {
    giftGroup,
    get giftCount() {
      return giftGroup.children.length;
    },
    gifts: giftGroup.children,
    findGiftAtPoint(clientX, clientY, camera, width, height) {
      giftPointer.x = (clientX / width) * 2 - 1;
      giftPointer.y = -(clientY / height) * 2 + 1;
      giftRaycaster.setFromCamera(giftPointer, camera);
      const hits = giftRaycaster.intersectObjects(giftGroup.children, true);
      if (!hits.length) return null;
      let node = hits[0].object;
      while (node && node.userData.giftIndex === undefined) node = node.parent;
      if (!node || node.userData.giftIndex === undefined) return null;
      return giftByIndex(node.userData.giftIndex);
    },
    openKeepsake(index) {
      const gift = giftByIndex(index);
      if (!gift) return null;
      closeKeepsakes(index);
      gift.userData.keepsake.targetOpen = 1;
      return gift.userData.keepsake;
    },
    closeKeepsakes,
    openedKeepsake() {
      const gift = giftGroup.children.find((item) => item.userData.keepsake?.targetOpen > 0.5);
      return gift ? gift.userData.keepsake : null;
    },
    update(elapsed, scatter = 0, treeYaw = 0) {
      for (const puff of smokePuffs) {
        const smoke = puff.userData.smoke;
        const t = (elapsed * smoke.speed + smoke.phase) % 1;
        puff.position.y = smoke.baseY + t * 0.72;
        puff.scale.setScalar(0.7 + t * 1.5);
        puff.material.opacity = 0.18 * (1 - t);
      }
      const lift = Math.max(0, Math.min(1, (scatter - 0.12) / 0.78));
      const ease = lift * lift * (3 - 2 * lift);
      giftGroup.rotation.y = treeYaw * ease;
      const idle = ease < 0.001;
      for (const gift of giftGroup.children) {
        const keepsake = gift.userData.keepsake;
        if (!keepsake) continue;
        if (ease < 0.55) keepsake.targetOpen = 0;
        const opening = keepsake.targetOpen > 0.001 || keepsake.open > 0.001;
        if (idle && !opening && keepsake.settled) continue;
        keepsake.open += (keepsake.targetOpen - keepsake.open) * 0.12;
        const bob = ease * Math.sin(elapsed * 0.85 + keepsake.phase) * 0.16;
        gift.position.lerpVectors(keepsake.home, keepsake.scatter, ease);
        gift.position.y += bob;
        gift.rotation.y = keepsake.homeRotY + ease * Math.sin(elapsed * 0.35 + keepsake.phase) * 0.35;
        gift.rotation.z = ease * Math.sin(elapsed * 0.42 + keepsake.phase) * 0.08;
        gift.scale.setScalar(keepsake.baseScale * (1 + ease * 0.28));
        if (!gift.userData.glowMeshes) {
          const meshes = [];
          gift.traverse((child) => {
            if (child.isMesh && child.material && child.material.emissive) meshes.push(child);
          });
          gift.userData.glowMeshes = meshes;
        }
        if (Math.abs((keepsake.lastEase ?? -1) - ease) > 0.01) {
          for (const child of gift.userData.glowMeshes) {
            if (child.material.userData.baseEmissive === undefined) {
              child.material.userData.baseEmissive = child.material.emissiveIntensity || 0;
            }
            child.material.emissiveIntensity =
              child.material.userData.baseEmissive + ease * 0.22;
          }
          keepsake.lastEase = ease;
        }
        keepsake.lid.rotation.x = -keepsake.open * 1.85;
        keepsake.lid.position.y = keepsake.lidBaseY + keepsake.open * 0.12;
        keepsake.lid.position.z = -keepsake.open * 0.08;
        keepsake.shadow.visible = ease < 0.35;
        keepsake.shadow.material.opacity = 0.34 * (1 - ease);
        keepsake.settled = idle && !opening && keepsake.open < 0.001;
      }
    }
  };
}
