import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const SAVE_KEY = "jva-3d-action-save-v1";
const WORLD_HALF = 200;
const GROUND_Y = 1;

const ROLE_CONFIG = {
    elf: {
      name: "Лесные эльфы",
      faction: "elves",
      spawn: new THREE.Vector3(-120, GROUND_Y, 120),
      objectives: [
        "Удерживайте лесную деревню и отбивайте набеги.",
        "Грабьте караваны между нейтральной и имперской зонами.",
        "Сдержите удар стражи и войск злодея."
      ]
    },
    guard: {
      name: "Охрана дворца",
      faction: "guards",
      spawn: new THREE.Vector3(120, GROUND_Y, -120),
      objectives: [
        "Слушайтесь командира во дворце (E рядом с ним).",
        "Защищайте дворец от диверсантов и партизан.",
        "Ходите в ответные рейды на врагов империи."
      ]
    },
    villain: {
      name: "Злодей",
      faction: "villain",
      spawn: new THREE.Vector3(120, GROUND_Y, 120),
      objectives: [
        "Копите силу в горном форте и держите рубеж.",
        "Прикажите штурм дворца (T) и ведите войско.",
        "Отбивайтесь от эльфийских партизан и шпионов."
      ]
    }
  };

const FACTION_COLORS = {
    elves: 0x2f9d45,
    guards: 0x4c79ff,
    villain: 0xd25548,
    neutral: 0xc8b88a
  };

const FACTION_LABEL = {
    elves: "эльф",
    guards: "стражник",
    villain: "злодей",
    neutral: "нейтрал"
  };

const COST = {
    arm: 90,
    leg: 120,
    eye: 80,
    wheelchair: 50,
    kit: 25
  };

const ROLE_BUTTONS = Array.from(document.querySelectorAll(".role-btn"));
const menuEl = document.getElementById("menu");
const hudEl = document.getElementById("hud");
const messageEl = document.getElementById("message");
const eyeMaskEl = document.getElementById("eyeMask");
const hudRole = document.getElementById("hudRole");
const hudZone = document.getElementById("hudZone");
const hudHp = document.getElementById("hudHp");
const hudGold = document.getElementById("hudGold");
const hudKits = document.getElementById("hudKits");
const hudKills = document.getElementById("hudKills");
const hudInjuries = document.getElementById("hudInjuries");
const hudObjective = document.getElementById("hudObjective");

const canvas = document.getElementById("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x93b6cf);
scene.fog = new THREE.Fog(0x93b6cf, 80, 320);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 650);
camera.position.set(0, 86, 168);
camera.lookAt(0, 0, 0);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enabled = false;
orbitControls.enableDamping = true;

const ambient = new THREE.HemisphereLight(0xe8f4ff, 0x3e3120, 0.66);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xffffff, 1.08);
sun.position.set(55, 130, 48);
sun.castShadow = true;
sun.shadow.mapSize.width = 2048;
sun.shadow.mapSize.height = 2048;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 400;
sun.shadow.camera.left = -170;
sun.shadow.camera.right = 170;
sun.shadow.camera.top = 170;
sun.shadow.camera.bottom = -170;
scene.add(sun);

const tempA = new THREE.Vector3();
const tempB = new THREE.Vector3();
const moveVec = new THREE.Vector3();

const keys = Object.create(null);
const trees = [];
const units = [];
const caravans = [];
const interactables = [];

const runtime = {
    started: false,
    roleKey: null,
    currentObjective: "",
    objectiveTimer: 0,
    waveTimer: 0,
    caravanTimer: 9,
    guardDiscipline: 0,
    disciplineWarnCd: 0,
    villainCommandCd: 0
  };

const player = {
    mesh: createCharacterMesh(0xf2f4f8),
    roleName: "",
    faction: "neutral",
    yaw: Math.PI,
    velocityY: 0,
    onGround: true,
    health: 100,
    gold: 120,
    kits: 2,
    kills: 0,
    dead: false,
    hasWheelchair: false,
    wheelchairMode: false,
    attackCd: 0,
    injuries: {
      arm: false,
      leg: false,
      eye: false,
      bleeding: false
    },
    prosthetics: {
      arm: false,
      leg: false,
      eye: false
    }
  };
player.mesh.visible = false;
scene.add(player.mesh);

let messageTimer = null;
const clock = new THREE.Clock();

buildWorld();
bindEvents();
animate();

  function buildWorld() {
    addGroundTile(-100, -100, 0x7f8f62);
    addGroundTile(100, -100, 0x9095a2);
    addGroundTile(-100, 100, 0x4d7e4d);
    addGroundTile(100, 100, 0x6e6558);

    const grid = new THREE.GridHelper(400, 40, 0x4e5f71, 0x4e5f71);
    grid.position.y = 0.02;
    scene.add(grid);

    createZoneLabel("1. Люди (нейтрал)", -100, -100);
    createZoneLabel("2. Император", 100, -100);
    createZoneLabel("3. Эльфы", -100, 100);
    createZoneLabel("4. Злодей (горы)", 100, 100);

    createPalace();
    createElfVillage();
    createNeutralTown();
    createFort();
    createMountains();
    createForest(230);
    createInteractableNPCs();
  }

  function addGroundTile(centerX, centerZ, color) {
    const tile = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.02 })
    );
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(centerX, 0, centerZ);
    tile.receiveShadow = true;
    scene.add(tile);
  }

  function createZoneLabel(text, x, z) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createTextTexture(text),
        transparent: true,
        depthWrite: false
      })
    );
    sprite.position.set(x, 15, z);
    sprite.scale.set(42, 8.4, 1);
    scene.add(sprite);
  }

  function createTextTexture(text) {
    const canvas2d = document.createElement("canvas");
    canvas2d.width = 512;
    canvas2d.height = 128;
    const ctx = canvas2d.getContext("2d");
    ctx.fillStyle = "rgba(10, 16, 24, 0.65)";
    ctx.fillRect(0, 12, 512, 104);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.strokeRect(4, 16, 504, 96);
    ctx.fillStyle = "#f7fbff";
    ctx.font = "bold 44px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 64);
    const tex = new THREE.CanvasTexture(canvas2d);
    tex.needsUpdate = true;
    return tex;
  }

  function createPalace() {
    const palace = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(30, 14, 22),
      new THREE.MeshStandardMaterial({ color: 0xc5ccd8, roughness: 0.7 })
    );
    base.position.y = 7;
    base.castShadow = true;
    base.receiveShadow = true;
    palace.add(base);

    for (const dx of [-13, 13]) {
      for (const dz of [-9, 9]) {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 3.8, 18, 10),
          new THREE.MeshStandardMaterial({ color: 0xa9b6cb, roughness: 0.74 })
        );
        tower.position.set(dx, 9, dz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        palace.add(tower);
      }
    }

    palace.position.set(112, 0, -118);
    scene.add(palace);
  }

  function createElfVillage() {
    for (let i = 0; i < 8; i += 1) {
      const x = -165 + (i % 4) * 16 + rand(-2, 2);
      const z = 68 + Math.floor(i / 4) * 22 + rand(-2, 2);
      addHouse(x, z, 0x6d4f37, 0x2f5a2e);
    }
  }

  function createNeutralTown() {
    for (let i = 0; i < 7; i += 1) {
      const x = -165 + (i % 3) * 20 + rand(-3, 3);
      const z = -160 + Math.floor(i / 3) * 20 + rand(-3, 3);
      addHouse(x, z, 0x856246, 0x6a3f2f);
    }
  }

  function createFort() {
    const fort = new THREE.Group();
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.85 });
    const parts = [
      { x: 0, y: 3.8, z: -15, sx: 36, sy: 7.5, sz: 3 },
      { x: 0, y: 3.8, z: 15, sx: 36, sy: 7.5, sz: 3 },
      { x: -16.5, y: 3.8, z: 0, sx: 3, sy: 7.5, sz: 30 },
      { x: 16.5, y: 3.8, z: 0, sx: 3, sy: 7.5, sz: 30 }
    ];

    for (const p of parts) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(p.sx, p.sy, p.sz), wallMaterial);
      wall.position.set(p.x, p.y, p.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      fort.add(wall);
    }

    const keep = new THREE.Mesh(
      new THREE.BoxGeometry(12, 11, 12),
      new THREE.MeshStandardMaterial({ color: 0x5e5852, roughness: 0.86 })
    );
    keep.position.y = 5.7;
    keep.castShadow = true;
    keep.receiveShadow = true;
    fort.add(keep);

    fort.position.set(128, 0, 124);
    scene.add(fort);
  }

  function createMountains() {
    const mountainMaterial = new THREE.MeshStandardMaterial({ color: 0x7a7068, roughness: 0.93 });
    for (let i = 0; i < 24; i += 1) {
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(rand(5, 12), rand(9, 25), 8),
        mountainMaterial
      );
      mountain.position.set(rand(24, 192), rand(-1, 2), rand(24, 192));
      mountain.castShadow = true;
      mountain.receiveShadow = true;
      scene.add(mountain);
    }
  }

  function addHouse(x, z, wallColor, roofColor) {
    const group = new THREE.Group();

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(8, 4.2, 8),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88 })
    );
    walls.position.y = 2.1;
    walls.castShadow = true;
    walls.receiveShadow = true;
    group.add(walls);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(6, 3.3, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.8 })
    );
    roof.position.y = 5.6;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    group.position.set(x, 0, z);
    scene.add(group);
  }

  function createForest(count) {
    const billTex = createTreeBillboardTexture();
    for (let i = 0; i < count; i += 1) {
      const position = new THREE.Vector3(rand(-188, -20), 0, rand(18, 190));

      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: billTex,
          transparent: true,
          depthWrite: false
        })
      );
      sprite.position.set(position.x, 6, position.z);
      sprite.scale.set(rand(6.5, 9.5), rand(10, 14), 1);
      scene.add(sprite);

      const treeModel = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.45, 4.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a3c24, roughness: 0.92 })
      );
      trunk.position.y = 2.1;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      treeModel.add(trunk);

      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(2.4, 6.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x2d6e2e, roughness: 0.84 })
      );
      crown.position.y = 6.4;
      crown.castShadow = true;
      crown.receiveShadow = true;
      treeModel.add(crown);

      treeModel.position.copy(position);
      treeModel.visible = false;
      scene.add(treeModel);

      trees.push({
        position,
        sprite,
        treeModel
      });
    }
  }

  function createTreeBillboardTexture() {
    const cvs = document.createElement("canvas");
    cvs.width = 128;
    cvs.height = 128;
    const ctx = cvs.getContext("2d");
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = "#5d4228";
    ctx.fillRect(54, 74, 18, 42);
    ctx.fillStyle = "#2f7f31";
    ctx.beginPath();
    ctx.arc(64, 62, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3f9a42";
    ctx.beginPath();
    ctx.arc(52, 56, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(79, 49, 18, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(cvs);
    tex.needsUpdate = true;
    return tex;
  }

  function createInteractableNPCs() {
    addInteractable("merchant", "Торговец людей", new THREE.Vector3(-122, GROUND_Y, -122), 0xd8c18d, "neutral");
    addInteractable("commander", "Командир дворца", new THREE.Vector3(112, GROUND_Y, -102), 0x7da6ff, "guards");
    addInteractable("healer", "Эльф-лекарь", new THREE.Vector3(-142, GROUND_Y, 122), 0x66c274, "elves");
    addInteractable("merchant", "Кузнец злодея", new THREE.Vector3(144, GROUND_Y, 118), 0xd37c70, "villain");
  }

  function addInteractable(type, name, position, color, faction) {
    const marker = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.6, 1.7, 9),
      new THREE.MeshStandardMaterial({ color, roughness: 0.62 })
    );
    body.position.y = 0.85;
    body.castShadow = true;
    marker.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf5ead8, roughness: 0.58 })
    );
    head.position.y = 1.95;
    head.castShadow = true;
    marker.add(head);

    marker.position.copy(position);
    scene.add(marker);

    interactables.push({
      type,
      name,
      faction,
      marker,
      radius: 7
    });
  }

  function bindEvents() {
    ROLE_BUTTONS.forEach((btn) => {
      btn.addEventListener("click", () => {
        startGame(btn.dataset.role);
      });
    });

    window.addEventListener("keydown", (event) => {
      keys[event.code] = true;
      if (event.repeat) {
        return;
      }

      if (event.code === "KeyF") {
        playerAttack();
      } else if (event.code === "KeyE") {
        interact();
      } else if (event.code === "KeyH") {
        useMedicalKit();
      } else if (event.code === "KeyG") {
        robCaravan();
      } else if (event.code === "KeyP") {
        buyFromMerchant();
      } else if (event.code === "KeyC") {
        toggleWheelchairMode();
      } else if (event.code === "KeyT") {
        commandAssault();
      } else if (event.code === "KeyK") {
        saveGame();
      } else if (event.code === "KeyL") {
        loadGame();
      }
    });

    window.addEventListener("keyup", (event) => {
      keys[event.code] = false;
    });

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  function createCharacterMesh(color) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.52 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf0ddc9, roughness: 0.54 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.54, 1.7, 10), bodyMat);
    body.position.y = 1.4;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 14), headMat);
    head.position.y = 2.5;
    head.castShadow = true;
    group.add(head);

    return group;
  }

  function startGame(roleKey, loadedState = null) {
    const config = ROLE_CONFIG[roleKey];
    if (!config) {
      showMessage("Неизвестная роль.");
      return;
    }

    clearDynamicObjects();

    runtime.started = true;
    runtime.roleKey = roleKey;
    runtime.objectiveTimer = 0;
    runtime.waveTimer = 2.4;
    runtime.caravanTimer = 8.5;
    runtime.guardDiscipline = 0;
    runtime.disciplineWarnCd = 0;
    runtime.villainCommandCd = 0;
    runtime.currentObjective = pickObjective(roleKey);

    player.mesh.visible = true;
    player.mesh.position.copy(config.spawn);
    player.mesh.position.y = GROUND_Y;
    player.mesh.rotation.set(0, Math.PI, 0);
    player.yaw = Math.PI;
    player.velocityY = 0;
    player.onGround = true;
    player.roleName = config.name;
    player.faction = config.faction;
    player.health = 100;
    player.gold = 120;
    player.kits = 2;
    player.kills = 0;
    player.dead = false;
    player.attackCd = 0;
    player.hasWheelchair = false;
    player.wheelchairMode = false;
    player.injuries.arm = false;
    player.injuries.leg = false;
    player.injuries.eye = false;
    player.injuries.bleeding = false;
    player.prosthetics.arm = false;
    player.prosthetics.leg = false;
    player.prosthetics.eye = false;

    spawnAmbientConflict();
    spawnGroup(config.faction, config.spawn.clone(), 3, 10, {
      health: 75,
      speed: 5.1,
      attackDamage: 10
    });

    if (loadedState) {
      applyLoadedState(loadedState);
    }

    menuEl.classList.add("hidden");
    hudEl.classList.remove("hidden");
    showMessage(`${config.name}: война началась.`);
  }

  function applyLoadedState(data) {
    if (!data || typeof data !== "object") {
      return;
    }

    if (data.pos && typeof data.pos.x === "number" && typeof data.pos.z === "number") {
      player.mesh.position.set(
        clamp(data.pos.x, -WORLD_HALF + 2, WORLD_HALF - 2),
        GROUND_Y,
        clamp(data.pos.z, -WORLD_HALF + 2, WORLD_HALF - 2)
      );
    }
    if (typeof data.yaw === "number") {
      player.yaw = data.yaw;
      player.mesh.rotation.y = data.yaw;
    }

    if (typeof data.health === "number") player.health = clamp(data.health, 1, 100);
    if (typeof data.gold === "number") player.gold = Math.max(0, Math.floor(data.gold));
    if (typeof data.kits === "number") player.kits = Math.max(0, Math.floor(data.kits));
    if (typeof data.kills === "number") player.kills = Math.max(0, Math.floor(data.kills));

    if (data.injuries) {
      player.injuries.arm = Boolean(data.injuries.arm);
      player.injuries.leg = Boolean(data.injuries.leg);
      player.injuries.eye = Boolean(data.injuries.eye);
      player.injuries.bleeding = Boolean(data.injuries.bleeding);
    }

    if (data.prosthetics) {
      player.prosthetics.arm = Boolean(data.prosthetics.arm);
      player.prosthetics.leg = Boolean(data.prosthetics.leg);
      player.prosthetics.eye = Boolean(data.prosthetics.eye);
    }

    player.hasWheelchair = Boolean(data.hasWheelchair);
    player.wheelchairMode = Boolean(data.wheelchairMode);

    if (typeof data.objective === "string" && data.objective.length > 2) {
      runtime.currentObjective = data.objective;
    }

    if (typeof data.guardDiscipline === "number") {
      runtime.guardDiscipline = clamp(data.guardDiscipline, 0, 300);
    }
  }

  function clearDynamicObjects() {
    for (const unit of units) {
      scene.remove(unit.mesh);
    }
    units.length = 0;

    for (const caravan of caravans) {
      scene.remove(caravan.mesh);
    }
    caravans.length = 0;
  }

  function pickObjective(roleKey) {
    const pack = ROLE_CONFIG[roleKey].objectives;
    return pack[Math.floor(Math.random() * pack.length)];
  }

  function spawnAmbientConflict() {
    spawnGroup("guards", new THREE.Vector3(116, GROUND_Y, -112), 5, 16, { health: 78, speed: 4.6, attackDamage: 9 });
    spawnGroup("elves", new THREE.Vector3(-130, GROUND_Y, 126), 5, 18, { health: 76, speed: 4.7, attackDamage: 9 });
    spawnGroup("villain", new THREE.Vector3(126, GROUND_Y, 126), 5, 18, { health: 80, speed: 4.8, attackDamage: 10 });
  }

  function spawnGroup(faction, center, count, spread, opts = {}) {
    for (let i = 0; i < count; i += 1) {
      spawnUnit(
        faction,
        new THREE.Vector3(center.x + rand(-spread, spread), GROUND_Y, center.z + rand(-spread, spread)),
        opts
      );
    }
  }

  function spawnUnit(faction, position, opts = {}) {
    const mesh = createCharacterMesh(FACTION_COLORS[faction] || 0xffffff);
    mesh.position.copy(position);
    mesh.position.y = GROUND_Y;
    scene.add(mesh);

    const unit = {
      faction,
      mesh,
      health: opts.health || 70,
      speed: opts.speed || 4.5,
      attackDamage: opts.attackDamage || 8,
      attackCd: rand(0.05, 0.55),
      alive: true,
      corpseLifetime: 26,
      mission: opts.mission || null,
      anchor: position.clone(),
      wanderTime: rand(0, 100)
    };
    units.push(unit);
    return unit;
  }

  function spawnWave() {
    const aliveCount = units.reduce((n, unit) => n + (unit.alive ? 1 : 0), 0);
    if (aliveCount > 78 || !runtime.started) {
      return;
    }

    if (runtime.roleKey === "elf") {
      spawnGroup("guards", new THREE.Vector3(-12, GROUND_Y, 92), 3, 12);
      spawnGroup("villain", new THREE.Vector3(88, GROUND_Y, 128), 2, 12);
      spawnGroup("elves", player.mesh.position.clone(), 1, 13, { health: 80, speed: 5 });
    } else if (runtime.roleKey === "guard") {
      spawnGroup("elves", new THREE.Vector3(-25, GROUND_Y, 25), 3, 16);
      spawnGroup("villain", new THREE.Vector3(98, GROUND_Y, 22), 3, 15);
      spawnGroup("guards", new THREE.Vector3(112, GROUND_Y, -102), 1, 9, { health: 82, speed: 4.9 });
    } else if (runtime.roleKey === "villain") {
      spawnGroup("guards", new THREE.Vector3(102, GROUND_Y, -22), 3, 14);
      spawnGroup("elves", new THREE.Vector3(-42, GROUND_Y, 105), 3, 16);
      spawnGroup("villain", player.mesh.position.clone(), 1, 10, { health: 84, speed: 5.1 });
    }
  }

  function spawnCaravan() {
    const routes = [
      {
        start: new THREE.Vector3(-170, GROUND_Y, -164),
        end: new THREE.Vector3(160, GROUND_Y, -118)
      },
      {
        start: new THREE.Vector3(-170, GROUND_Y, -150),
        end: new THREE.Vector3(-126, GROUND_Y, 120)
      },
      {
        start: new THREE.Vector3(-130, GROUND_Y, 128),
        end: new THREE.Vector3(130, GROUND_Y, 128)
      }
    ];

    const route = routes[Math.floor(Math.random() * routes.length)];
    const mesh = createCaravanMesh();
    mesh.position.copy(route.start);
    scene.add(mesh);

    caravans.push({
      mesh,
      start: route.start.clone(),
      end: route.end.clone(),
      progress: 0,
      speed: rand(4.5, 6.2),
      robbed: false
    });
  }

  function createCaravanMesh() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.8, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x996d42, roughness: 0.82 })
    );
    body.position.y = 1.4;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const top = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 1.4, 2),
      new THREE.MeshStandardMaterial({ color: 0xc1a174, roughness: 0.74 })
    );
    top.position.y = 2.45;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.4, 14);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x2f2f2f, roughness: 0.88 });
    const wheelPos = [
      [-1.6, 0.6, -1.15],
      [1.6, 0.6, -1.15],
      [-1.6, 0.6, 1.15],
      [1.6, 0.6, 1.15]
    ];

    for (const [x, y, z] of wheelPos) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, y, z);
      wheel.castShadow = true;
      group.add(wheel);
    }

    return group;
  }

  function updateCaravans(dt) {
    for (let i = caravans.length - 1; i >= 0; i -= 1) {
      const caravan = caravans[i];
      tempA.subVectors(caravan.end, caravan.start);
      const pathLength = Math.max(1, tempA.length());
      caravan.progress += (caravan.speed * dt) / pathLength;
      const t = clamp(caravan.progress, 0, 1);
      caravan.mesh.position.lerpVectors(caravan.start, caravan.end, t);
      caravan.mesh.lookAt(caravan.end.x, GROUND_Y, caravan.end.z);

      if (caravan.progress >= 1) {
        scene.remove(caravan.mesh);
        caravans.splice(i, 1);
      }
    }
  }

  function updateUnits(dt) {
    for (let i = units.length - 1; i >= 0; i -= 1) {
      const unit = units[i];
      if (!unit.alive) {
        unit.corpseLifetime -= dt;
        if (unit.corpseLifetime <= 0) {
          scene.remove(unit.mesh);
          units.splice(i, 1);
        }
        continue;
      }

      unit.attackCd -= dt;

      const target = pickTargetForUnit(unit);
      if (target) {
        const targetPos = target.kind === "player" ? player.mesh.position : target.unit.mesh.position;
        moveUnitToward(unit, targetPos, unit.speed * dt);
        const distSq = unit.mesh.position.distanceToSquared(targetPos);
        if (distSq < 3.6 && unit.attackCd <= 0) {
          if (target.kind === "player") {
            dealDamageToPlayer(unit.attackDamage, unit.faction);
          } else {
            damageUnit(target.unit, unit.attackDamage, unit.faction);
          }
          unit.attackCd = 0.95 + Math.random() * 0.5;
        }
      } else if (unit.mission === "assault_palace") {
        moveUnitToward(unit, new THREE.Vector3(112, GROUND_Y, -112), unit.speed * dt);
      } else {
        unit.wanderTime += dt;
        const wanderTarget = tempB.set(
          unit.anchor.x + Math.sin(unit.wanderTime + unit.anchor.x * 0.04) * 5,
          GROUND_Y,
          unit.anchor.z + Math.cos(unit.wanderTime + unit.anchor.z * 0.04) * 5
        );
        moveUnitToward(unit, wanderTarget, unit.speed * 0.45 * dt);
      }
    }
  }

  function pickTargetForUnit(unit) {
    let winner = null;
    let winnerKind = null;
    let bestDistSq = Infinity;

    if (!player.dead && areHostile(unit.faction, player.faction)) {
      const dSq = unit.mesh.position.distanceToSquared(player.mesh.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        winner = player;
        winnerKind = "player";
      }
    }

    for (const other of units) {
      if (other === unit || !other.alive) continue;
      if (!areHostile(unit.faction, other.faction)) continue;
      const dSq = unit.mesh.position.distanceToSquared(other.mesh.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        winner = other;
        winnerKind = "unit";
      }
    }

    if (!winner || bestDistSq > 1600) {
      return null;
    }

    return winnerKind === "player" ? { kind: "player" } : { kind: "unit", unit: winner };
  }

  function moveUnitToward(unit, targetPos, step) {
    tempA.subVectors(targetPos, unit.mesh.position);
    tempA.y = 0;
    const len = tempA.length();
    if (len < 0.01) return;
    tempA.divideScalar(len);
    unit.mesh.position.addScaledVector(tempA, step);
    unit.mesh.position.x = clamp(unit.mesh.position.x, -WORLD_HALF + 2, WORLD_HALF - 2);
    unit.mesh.position.z = clamp(unit.mesh.position.z, -WORLD_HALF + 2, WORLD_HALF - 2);
    unit.mesh.rotation.y = Math.atan2(tempA.x, tempA.z);
  }

  function areHostile(a, b) {
    if (a === b) return false;
    if (a === "neutral" || b === "neutral") return false;
    return true;
  }

  function damageUnit(unit, amount, attackerFaction) {
    if (!unit || !unit.alive) return;
    unit.health -= amount;
    if (unit.health <= 0) {
      unit.alive = false;
      unit.health = 0;
      unit.mesh.rotation.x = Math.PI / 2;
      unit.mesh.position.y = 0.45;
      tintMesh(unit.mesh, 0x252525);
      unit.corpseLifetime = 30;

      if (attackerFaction === "player") {
        player.kills += 1;
        const reward = randInt(8, 19);
        player.gold += reward;
      }
    }
  }

  function tintMesh(root, color) {
    root.traverse((obj) => {
      if (!obj.material || !obj.material.color) return;
      obj.material = obj.material.clone();
      obj.material.color.setHex(color);
    });
  }

  function dealDamageToPlayer(amount) {
    if (player.dead || !runtime.started) return;
    player.health -= amount;
    if (Math.random() < 0.11) {
      applyRandomInjury();
    }
    if (player.health <= 0) {
      player.health = 0;
      player.dead = true;
      showMessage("Вы погибли. Нажмите L, чтобы загрузить сохранение.", 4.5);
    }
  }

  function applyRandomInjury() {
    const options = [];
    if (!player.injuries.arm) options.push("arm");
    if (!player.injuries.leg) options.push("leg");
    if (!player.injuries.eye) options.push("eye");

    if (!options.length) {
      player.injuries.bleeding = true;
      showMessage("Сильное кровотечение. Лечитесь (H).");
      return;
    }

    const injury = options[Math.floor(Math.random() * options.length)];
    player.injuries[injury] = true;
    player.injuries.bleeding = true;

    if (injury === "arm") {
      showMessage("Тяжёлая рана руки. Без лечения можно умереть.");
    } else if (injury === "leg") {
      showMessage("Нога разбита: ползите, лечитесь или ставьте протез.");
    } else if (injury === "eye") {
      showMessage("Глаз повреждён: часть экрана больше не видна.");
    }
  }

  function playerAttack() {
    if (!runtime.started || player.dead) return;
    if (player.attackCd > 0) return;
    player.attackCd = 0.48;

    let closest = null;
    let best = 3.8 * 3.8;

    for (const unit of units) {
      if (!unit.alive || !areHostile(player.faction, unit.faction)) continue;
      const dSq = unit.mesh.position.distanceToSquared(player.mesh.position);
      if (dSq < best) {
        best = dSq;
        closest = unit;
      }
    }

    if (!closest) {
      showMessage("Удар мимо.", 1.1);
      return;
    }

    let damage = 24;
    if (player.injuries.arm && !player.prosthetics.arm) {
      damage = 13;
    }
    if (Math.random() < 0.28) {
      damage *= 1.35;
    }
    damageUnit(closest, damage, "player");
  }

  function updatePlayer(dt) {
    if (!runtime.started || player.dead) return;

    player.attackCd = Math.max(0, player.attackCd - dt);
    runtime.disciplineWarnCd = Math.max(0, runtime.disciplineWarnCd - dt);

    if (keys.ArrowLeft) player.yaw += 2.35 * dt;
    if (keys.ArrowRight) player.yaw -= 2.35 * dt;
    player.mesh.rotation.y = player.yaw;

    let axisX = 0;
    let axisZ = 0;
    if (keys.KeyA) axisX -= 1;
    if (keys.KeyD) axisX += 1;
    if (keys.KeyW) axisZ += 1;
    if (keys.KeyS) axisZ -= 1;

    let speed = 10.8;
    if (player.injuries.leg && !player.prosthetics.leg) {
      speed = player.wheelchairMode ? 6.2 : 3.1;
    }
    if (player.wheelchairMode && (!player.injuries.leg || player.prosthetics.leg)) {
      player.wheelchairMode = false;
    }

    if (axisX !== 0 || axisZ !== 0) {
      moveVec.set(axisX, 0, axisZ).normalize();
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const worldX = moveVec.x * cos + moveVec.z * sin;
      const worldZ = moveVec.z * cos - moveVec.x * sin;
      player.mesh.position.x += worldX * speed * dt;
      player.mesh.position.z += worldZ * speed * dt;
    }

    if (keys.Space && player.onGround && !player.wheelchairMode) {
      player.velocityY = 8.8;
      player.onGround = false;
    }

    player.velocityY -= 19.2 * dt;
    player.mesh.position.y += player.velocityY * dt;
    if (player.mesh.position.y <= GROUND_Y) {
      player.mesh.position.y = GROUND_Y;
      player.velocityY = 0;
      player.onGround = true;
    }

    player.mesh.position.x = clamp(player.mesh.position.x, -WORLD_HALF + 2, WORLD_HALF - 2);
    player.mesh.position.z = clamp(player.mesh.position.z, -WORLD_HALF + 2, WORLD_HALF - 2);

    if (player.injuries.bleeding) {
      player.health -= dt * 3.8;
      if (player.health <= 0) {
        player.health = 0;
        player.dead = true;
        showMessage("Вы истекли кровью. Нажмите L для загрузки.", 4.4);
      }
    }

    if (runtime.roleKey === "guard") {
      runtime.guardDiscipline += dt;
      if (runtime.guardDiscipline > 95) {
        player.health -= dt * 1.5;
        if (runtime.disciplineWarnCd <= 0) {
          runtime.disciplineWarnCd = 8;
          showMessage("Командир недоволен: вы нарушаете приказ.");
        }
      }
    }
  }

  function updateCamera() {
    if (!runtime.started || !player.mesh.visible) return;
    const offset = tempA.set(0, 8.2, -14).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
    const desired = tempB.copy(player.mesh.position).add(offset);
    camera.position.lerp(desired, 0.11);
    camera.lookAt(player.mesh.position.x, player.mesh.position.y + 2, player.mesh.position.z);
  }

  function updateTreeLOD() {
    if (!runtime.started) return;
    const p = player.mesh.position;
    for (const tree of trees) {
      const dist = p.distanceTo(tree.position);
      if (dist > 42) {
        tree.sprite.visible = true;
        tree.treeModel.visible = false;
      } else {
        tree.sprite.visible = false;
        tree.treeModel.visible = true;
      }
    }
  }

  function updateRoleSystems(dt) {
    if (!runtime.started || player.dead) return;

    runtime.objectiveTimer += dt;
    runtime.waveTimer += dt;
    runtime.caravanTimer += dt;
    runtime.villainCommandCd = Math.max(0, runtime.villainCommandCd - dt);

    if (runtime.objectiveTimer >= 70) {
      runtime.objectiveTimer = 0;
      runtime.currentObjective = pickObjective(runtime.roleKey);
    }

    if (runtime.waveTimer >= 12) {
      runtime.waveTimer = 0;
      spawnWave();
    }

    if (runtime.caravanTimer >= 24) {
      runtime.caravanTimer = 0;
      spawnCaravan();
    }
  }

  function nearestInteractable(maxDist = 7) {
    let winner = null;
    let bestDistSq = maxDist * maxDist;
    for (const it of interactables) {
      const dSq = player.mesh.position.distanceToSquared(it.marker.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        winner = it;
      }
    }
    return winner;
  }

  function interact() {
    if (!runtime.started || player.dead) return;
    const it = nearestInteractable();
    if (!it) {
      showMessage("Взаимодействовать не с кем.");
      return;
    }

    if (it.type === "commander") {
      if (runtime.roleKey === "guard") {
        runtime.guardDiscipline = 0;
        runtime.currentObjective = pickObjective("guard");
        showMessage("Командир дал приказ. Выполняйте задачу.");
      } else if (runtime.roleKey === "villain") {
        showMessage("Вы командуете сами. Нажмите T для штурма.");
      } else {
        showMessage("Командир не верит эльфам.");
      }
      return;
    }

    if (it.type === "healer") {
      const isFriendly = it.faction === player.faction || it.faction === "neutral";
      const price = isFriendly ? 0 : 35;
      if (player.gold < price) {
        showMessage("Не хватает золота на лечение.");
        return;
      }
      player.gold -= price;
      player.health = 100;
      player.injuries.bleeding = false;
      showMessage(price > 0 ? `Лечение выполнено за ${price} золота.` : "Лекарь вас вылечил.");
      return;
    }

    if (it.type === "merchant") {
      showMessage("Торговец: нажмите P для покупки.");
    }
  }

  function useMedicalKit() {
    if (!runtime.started || player.dead) return;
    if (player.kits <= 0) {
      showMessage("Аптечек нет.");
      return;
    }
    player.kits -= 1;
    player.health = clamp(player.health + 40, 0, 100);
    player.injuries.bleeding = false;
    showMessage("Вы перевязали раны.");
  }

  function buyFromMerchant() {
    if (!runtime.started || player.dead) return;
    const it = nearestInteractable();
    if (!it || it.type !== "merchant") {
      showMessage("Рядом нет торговца.");
      return;
    }

    const needArm = player.injuries.arm && !player.prosthetics.arm;
    const needLeg = player.injuries.leg && !player.prosthetics.leg;
    const needEye = player.injuries.eye && !player.prosthetics.eye;

    if (needArm && player.gold >= COST.arm) {
      player.gold -= COST.arm;
      player.prosthetics.arm = true;
      player.injuries.bleeding = false;
      showMessage("Куплен протез руки.");
      return;
    }
    if (needLeg && player.gold >= COST.leg) {
      player.gold -= COST.leg;
      player.prosthetics.leg = true;
      player.injuries.bleeding = false;
      player.wheelchairMode = false;
      showMessage("Куплен протез ноги.");
      return;
    }
    if (needEye && player.gold >= COST.eye) {
      player.gold -= COST.eye;
      player.prosthetics.eye = true;
      showMessage("Куплен глазной протез.");
      return;
    }
    if (needLeg && !player.hasWheelchair && player.gold >= COST.wheelchair) {
      player.gold -= COST.wheelchair;
      player.hasWheelchair = true;
      player.wheelchairMode = true;
      showMessage("Куплена коляска. Нажмите C для переключения.");
      return;
    }
    if (player.gold >= COST.kit) {
      player.gold -= COST.kit;
      player.kits += 1;
      showMessage("Куплена аптечка.");
      return;
    }

    showMessage("Недостаточно золота.");
  }

  function toggleWheelchairMode() {
    if (!runtime.started || player.dead) return;
    if (!player.hasWheelchair) {
      showMessage("У вас нет коляски. Купите её у торговца (P).");
      return;
    }
    if (player.prosthetics.leg) {
      showMessage("С протезом ноги коляска не нужна.");
      return;
    }
    player.wheelchairMode = !player.wheelchairMode;
    showMessage(player.wheelchairMode ? "Режим: коляска." : "Режим: пешком.");
  }

  function commandAssault() {
    if (!runtime.started || player.dead) return;
    if (runtime.roleKey !== "villain") {
      return;
    }
    if (runtime.villainCommandCd > 0) {
      showMessage(`Приказ недоступен ещё ${Math.ceil(runtime.villainCommandCd)} c.`);
      return;
    }

    runtime.villainCommandCd = 45;
    spawnGroup("villain", player.mesh.position.clone(), 6, 13, {
      health: 86,
      speed: 5.5,
      attackDamage: 11,
      mission: "assault_palace"
    });
    runtime.currentObjective = "Штурмуйте дворец вместе с отрядом.";
    showMessage("Приказ отдан: общий штурм дворца.");
  }

  function robCaravan() {
    if (!runtime.started || player.dead) return;
    let candidate = null;
    let best = 7 * 7;

    for (const caravan of caravans) {
      if (caravan.robbed) continue;
      const dSq = caravan.mesh.position.distanceToSquared(player.mesh.position);
      if (dSq < best) {
        best = dSq;
        candidate = caravan;
      }
    }

    if (!candidate) {
      showMessage("Караван слишком далеко.");
      return;
    }

    candidate.robbed = true;
    tintMesh(candidate.mesh, 0x5f3f2a);
    const reward = randInt(45, 96);
    player.gold += reward;
    showMessage(`Караван ограблен. +${reward} золота.`);

    if (runtime.roleKey !== "guard") {
      spawnGroup("guards", player.mesh.position.clone(), 2, 11, { health: 72, speed: 5.2 });
    } else {
      runtime.guardDiscipline += 45;
      showMessage("Командир узнал о грабеже. Штраф по дисциплине.");
    }
  }

  function saveGame() {
    if (!runtime.started) {
      showMessage("Сначала начните игру.");
      return;
    }

    const data = {
      version: 1,
      role: runtime.roleKey,
      pos: {
        x: player.mesh.position.x,
        z: player.mesh.position.z
      },
      yaw: player.yaw,
      health: player.health,
      gold: player.gold,
      kits: player.kits,
      kills: player.kills,
      injuries: { ...player.injuries },
      prosthetics: { ...player.prosthetics },
      hasWheelchair: player.hasWheelchair,
      wheelchairMode: player.wheelchairMode,
      objective: runtime.currentObjective,
      guardDiscipline: runtime.guardDiscipline
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    showMessage("Сохранено.");
  }

  function loadGame() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      showMessage("Сохранение не найдено.");
      return;
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      showMessage("Ошибка загрузки сохранения.");
      return;
    }

    const role = data.role && ROLE_CONFIG[data.role] ? data.role : "elf";
    startGame(role, data);
    showMessage("Сохранение загружено.");
  }

  function updateHUD() {
    if (!runtime.started) return;

    hudRole.textContent = player.roleName;
    hudZone.textContent = getZoneName(player.mesh.position);
    hudHp.textContent = String(Math.max(0, Math.round(player.health)));
    hudGold.textContent = String(Math.floor(player.gold));
    hudKits.textContent = String(player.kits);
    hudKills.textContent = String(player.kills);
    hudObjective.textContent = runtime.currentObjective;
    hudInjuries.textContent = getInjuryText();

    if (player.injuries.eye && !player.prosthetics.eye) {
      eyeMaskEl.classList.remove("hidden");
    } else {
      eyeMaskEl.classList.add("hidden");
    }
  }

  function getInjuryText() {
    const items = [];
    if (player.injuries.arm && !player.prosthetics.arm) items.push("нет руки");
    if (player.injuries.leg && !player.prosthetics.leg) items.push("нет ноги");
    if (player.injuries.eye && !player.prosthetics.eye) items.push("нет глаза");
    if (player.injuries.bleeding) items.push("кровотечение");
    if (player.wheelchairMode) items.push("коляска");
    return items.length ? items.join(", ") : "нет";
  }

  function getZoneName(pos) {
    if (pos.x < 0 && pos.z < 0) return "1 - зона людей (нейтрал)";
    if (pos.x >= 0 && pos.z < 0) return "2 - зона императора (дворец)";
    if (pos.x < 0 && pos.z >= 0) return "3 - зона эльфов";
    return "4 - зона злодея (горы/форт)";
  }

  function showMessage(text, seconds = 2.3) {
    messageEl.textContent = text;
    messageEl.classList.add("show");
    if (messageTimer) {
      clearTimeout(messageTimer);
    }
    messageTimer = setTimeout(() => {
      messageEl.classList.remove("show");
    }, seconds * 1000);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (runtime.started) {
      updatePlayer(dt);
      updateRoleSystems(dt);
      updateUnits(dt);
      updateCaravans(dt);
      updateTreeLOD();
      updateCamera();
      updateHUD();
    }

    orbitControls.update();
    renderer.render(scene, camera);
  }

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
