// Cafe 3D Test — ミカとホシノがカフェでくつろぐリアルタイム3Dのテスト
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { preparePuppet, playOn, stepPuppet, disposePuppet, mxSharedUniforms, updateMxLightDirection, outlineUniforms } from "./ba-puppet.js";

const $ = (id) => document.getElementById(id);

/* ---------- 生徒と衣装 ---------- */
const CHARS = {
  mika: {
    name: "ミカ", outfits: [["mika", "制服"], ["mika_sw", "水着"]],
    touch: ["なになに？☆", "先生、ちゃんと休んでる？", "えへへ、構ってくれるの？"],
    gift: "わぁ、お花！ 先生ありがと☆",
  },
  hoshino: {
    name: "ホシノ", outfits: [["hoshino", "制服"], ["hoshino_sw", "水着"], ["hoshino_bt", "臨戦"]],
    touch: ["うへ〜、どうしたの〜？", "おじさん、ちょっと眠いかも〜", "先生もお昼寝する〜？"],
    gift: "うへ、お花だ〜。ありがとね〜",
  },
};
const K = 0.5;                                                      // 部屋の縮尺（キャラがちび体型なので部屋も小さく）
const FLOOR = { minX: -2.3 * K, maxX: 2.3 * K, minZ: -2.0 * K, maxZ: 2.4 * K };   // 歩ける範囲
const BLOCKS = [];                                                  // 家具（歩けない四角）

/* ---------- 描画の土台 ---------- */
const canvas = $("cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
let pixelRatio = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xF3EEE6);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
camera.position.set(2.9, 2.4, 3.7);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.35, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 1.6; controls.maxDistance = 6.5;
controls.minPolarAngle = 0.55; controls.maxPolarAngle = 1.3;
controls.minAzimuthAngle = -0.15; controls.maxAzimuthAngle = Math.PI / 2 + 0.15;   // 壁の外側に回り込まない

scene.add(new THREE.HemisphereLight(0xffffff, 0xC9B9A3, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(3.2, 6, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 16 });
scene.add(sun, sun.target);
updateMxLightDirection(32, 48);                                     // トゥーン陰影の光の向き

/* ---------- 部屋 ---------- */
function plankTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d");
  for (let i = 0; i < 8; i++) {
    const shade = 200 + (i * 37 % 5) * 6;
    g.fillStyle = `rgb(${shade},${shade - 38},${shade - 80})`; g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = "rgba(90,60,30,.25)"; g.fillRect(0, i * 64, 512, 2);
    g.fillRect((i * 173) % 512, i * 64, 2, 64);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4;
  return t;
}
const lam = (color) => new THREE.MeshLambertMaterial({ color });
const room = new THREE.Group(); room.scale.setScalar(K); scene.add(room);
const addR = (m) => { room.add(m); return m; };
const blockR = (minX, maxX, minZ, maxZ) => BLOCKS.push({ minX: minX * K, maxX: maxX * K, minZ: minZ * K, maxZ: maxZ * K });
function box(w, h, d, color, x, y, z, { shadow = true, block = false } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; addR(m);
  if (block) blockR(x - w / 2 - .45, x + w / 2 + .45, z - d / 2 - .45, z + d / 2 + .45);
  return m;
}
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ map: plankTexture() }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; addR(floor);
  box(6, 3.2, .12, 0xEAF1F6, 0, 1.6, -3.06, { shadow: false });           // 奥の壁
  box(.12, 3.2, 6, 0xF6EFE4, -3.06, 1.6, 0, { shadow: false });            // 左の壁
  box(6, .18, .16, 0xFFFFFF, 0, .09, -2.94, { shadow: false });             // 幅木
  box(.16, .18, 6, 0xFFFFFF, -2.94, .09, 0, { shadow: false });
  // 窓
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshBasicMaterial({ color: 0xBFE3F7 }));
  win.position.set(.6, 1.85, -2.99); addR(win);
  box(2.36, .1, .08, 0xFFFFFF, .6, 2.53, -2.97, { shadow: false }); box(2.36, .1, .08, 0xFFFFFF, .6, 1.17, -2.97, { shadow: false });
  box(.06, 1.3, .08, 0xFFFFFF, .6, 1.85, -2.97, { shadow: false });
  // 棚と観葉植物
  box(1.6, .9, .45, 0xB98B5E, -2.6, .45, -1.2, { block: true });
  box(.36, .36, .36, 0xE9E2D6, -2.6, 1.08, -1.6); box(.3, .5, .3, 0x5FA36A, -2.6, 1.15, -.9);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .18, .4, 16), lam(0xD8C3A5)); pot.position.set(2.5, .2, -2.5); pot.castShadow = true; addR(pot);
  const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(.45, 1), lam(0x6FB377)); leaf.position.set(2.5, .8, -2.5); leaf.castShadow = true; addR(leaf);
  blockR(1.9, 3, -3, -1.9);
  // ソファ
  box(1.9, .42, .8, 0x7FB6C9, -.6, .21, -2.5, { block: true }); box(1.9, .55, .2, 0x6AA3B8, -.6, .62, -2.85);
  // テーブルと椅子
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .06, 32), lam(0xFFFFFF)); top.position.set(1.4, .72, .9); top.castShadow = top.receiveShadow = true; addR(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(.06, .1, .7, 12), lam(0x9AA4AE)); leg.position.set(1.4, .35, .9); leg.castShadow = true; addR(leg);
  blockR(.5, 2.3, 0, 1.8);
  // ラグ
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.3, 48), new THREE.MeshLambertMaterial({ color: 0xC7E3E3 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-.6, .005, .2); rug.receiveShadow = true; addR(rug);
}
buildRoom();
const blocked = (x, z) => BLOCKS.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);

/* ---------- 画面サイズ ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 40 : 30;                                       // 縦画面は少し広角に
  camera.updateProjectionMatrix();
  outlineUniforms.uRes.value.set(w * pixelRatio, h * pixelRatio);
  outlineUniforms.uWidth.value = 1.3 * pixelRatio;
}
addEventListener("resize", resize); resize();

/* ---------- モデルの読み込み ---------- */
const GLB = {};                                                      // outfitId -> gltf（読み込み済みを使い回す）
async function fetchGlb(id, onProgress) {
  const res = await fetch(`${id}.glb`);
  if (!res.ok) throw new Error(`${id}.glb が見つかりません (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0, reader = res.body.getReader(), chunks = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress?.(got, total); }
  return new Blob(chunks).arrayBuffer();
}
const clipName = (p, base) => (p.clips.find((c) => c.name === base) || p.clips.find((c) => c.name.endsWith("_" + base)) || {}).name;
// 歩きモーションの「前に進む移動量」を消して、その場歩きにする（移動はこちらで動かす）
function makeInPlace(p, name) {
  const clip = p.clips.find((c) => c.name === name); if (!clip) return 0;
  let dist = 0;
  for (const t of clip.tracks) {
    if (!/\.position$/.test(t.name) || !/^(Bip001|Bip001_Pelvis|root)\./i.test(t.name.split("/").pop())) continue;
    const v = t.values, n = v.length / 3;
    dist = Math.max(dist, Math.hypot(v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 2] - v[2]));
    for (let i = 0; i < n; i++) { v[i * 3] = v[0]; v[i * 3 + 2] = v[2]; }
  }
  return dist / Math.max(clip.duration, .01);                        // 元の歩く速さ（m/秒）
}
async function loadPuppet(outfitId, onProgress) {
  if (!GLB[outfitId]) GLB[outfitId] = new GLTFLoader().parseAsync(await fetchGlb(outfitId, onProgress), "");
  const gltf = await GLB[outfitId];
  const g = { ...gltf, scene: SkeletonUtils.clone(gltf.scene), animations: gltf.animations };   // 毎回複製（骨ごと）
  const p = preparePuppet(g, { name: outfitId });
  p.idle = clipName(p, "Cafe_Idle"); p.walk = clipName(p, "Cafe_Walk"); p.react = clipName(p, "Cafe_Reaction");
  makeInPlace(p, p.walk);
  p.walkSpeed = p.height * .6;                                       // 身長に合わせた歩く速さ
  return p;
}

/* ---------- 生徒（動きの管理） ---------- */
const students = [];
function makeHitbox(height) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, height + .15, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.position.y = (height + .15) / 2; return m;
}
async function spawn(key, outfitId, x, z, onProgress) {
  const p = await loadPuppet(outfitId, onProgress);
  const holder = new THREE.Group(); holder.add(p.root); holder.position.set(x, 0, z);
  const hit = makeHitbox(p.height); holder.add(hit);
  scene.add(holder);
  mxSharedUniforms.uModelScale.value = Math.max(.01, p.height / 1.25);
  const s = { key, outfitId, p, holder, hit, state: "idle", timer: 1 + Math.random() * 3, yaw: Math.random() * 6.28, target: null, faceTo: null, bubble: null };
  hit.userData.student = s;
  holder.rotation.y = s.yaw;
  playOn(p, p.idle, { fade: 0 });
  students.push(s);
  return s;
}
function setIdle(s, wait = 4 + Math.random() * 6) { s.state = "idle"; s.timer = wait; s.target = null; playOn(s.p, s.p.idle, { fade: .3 }); }
function pickTarget(s) {
  for (let i = 0; i < 30; i++) {
    const x = THREE.MathUtils.lerp(FLOOR.minX, FLOOR.maxX, Math.random()), z = THREE.MathUtils.lerp(FLOOR.minZ, FLOOR.maxZ, Math.random());
    if (blocked(x, z)) continue;
    if (Math.hypot(x - s.holder.position.x, z - s.holder.position.z) < .6) continue;
    if (students.some((o) => o !== s && Math.hypot(x - o.holder.position.x, z - o.holder.position.z) < .55)) continue;
    if (pathBlocked(s.holder.position.x, s.holder.position.z, x, z)) continue;
    return new THREE.Vector2(x, z);
  }
  return null;
}
function pathBlocked(x0, z0, x1, z1) { for (let t = .1; t < 1; t += .1) if (blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return true; return false; }
function turnToward(s, yaw, dt, speed = 6) {
  let d = yaw - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  s.yaw += THREE.MathUtils.clamp(d, -speed * dt, speed * dt); s.holder.rotation.y = s.yaw;
  return Math.abs(d) < .05;
}
function update(s, dt) {
  if (s.state === "idle") {
    s.timer -= dt;
    if (s.timer <= 0) { const t = pickTarget(s); if (t) { s.target = t; s.state = "turn"; } else s.timer = 2; }
  } else if (s.state === "turn") {
    const yaw = Math.atan2(s.target.x - s.holder.position.x, s.target.y - s.holder.position.z);
    if (turnToward(s, yaw, dt)) { s.state = "walk"; playOn(s.p, s.p.walk, { fade: .25 }); }
  } else if (s.state === "walk") {
    const pos = s.holder.position, dx = s.target.x - pos.x, dz = s.target.y - pos.z, dist = Math.hypot(dx, dz);
    turnToward(s, Math.atan2(dx, dz), dt, 4);
    const stepLen = s.p.walkSpeed * dt;
    const other = students.find((o) => o !== s && Math.hypot(pos.x + dx / dist * .35 - o.holder.position.x, pos.z + dz / dist * .35 - o.holder.position.z) < .3);
    if (other) return setIdle(s, 1.5 + Math.random() * 2);            // ぶつかりそうなら立ち止まる
    if (dist <= stepLen) { pos.x = s.target.x; pos.z = s.target.y; setIdle(s); }
    else { pos.x += dx / dist * stepLen; pos.z += dz / dist * stepLen; }
  } else if (s.state === "react") {
    if (s.faceTo != null) turnToward(s, s.faceTo, dt, 7);
  }
  stepPuppet(s.p, dt);
}
function react(s) {
  s.state = "react"; s.target = null;
  const c = camera.position, pos = s.holder.position;
  s.faceTo = Math.atan2(c.x - pos.x, c.z - pos.z);                    // こっちを向く
  playOn(s.p, s.p.react, { once: true, fade: .2, onEnd: () => setIdle(s, 3 + Math.random() * 4) });
}

/* ---------- 吹き出し・絆 ---------- */
const BOND_KEY = "cafe3d-bond", GIFT_KEY = "cafe3d-gifts";
let bond = {}; try { bond = JSON.parse(localStorage.getItem(BOND_KEY) || "{}"); } catch {}
let gifts = 20; try { const g = localStorage.getItem(GIFT_KEY); if (g != null) gifts = +g; } catch {}
const save = () => { try { localStorage.setItem(BOND_KEY, JSON.stringify(bond)); localStorage.setItem(GIFT_KEY, gifts); } catch {} };
const need = (lv) => 20 + lv * 15;
let selected = null;
function addBond(s, n) {
  const b = bond[s.key] ??= { lv: 1, exp: 0, touched: 0 };
  b.exp += n; while (b.exp >= need(b.lv) && b.lv < 20) { b.exp -= need(b.lv); b.lv++; }
  save(); paintBond();
  if (n) floatText(s, `絆 +${n}`);
}
function paintBond() {
  const s = selected; if (!s) return;
  const b = bond[s.key] ?? { lv: 1, exp: 0 };
  $("bondCard").innerHTML = `${CHARS[s.key].name}　絆 Lv <b>${b.lv}</b><div class="gauge"><i style="width:${Math.min(100, b.exp / need(b.lv) * 100)}%"></i></div>`;
  $("giftN").textContent = gifts; $("giftBtn").disabled = !gifts;
}
const headPos = new THREE.Vector3();
function screenOf(s, up = .25) {
  (s.p.head ?? s.holder).getWorldPosition(headPos); headPos.y += up;
  headPos.project(camera);
  return { x: (headPos.x * .5 + .5) * innerWidth, y: (-headPos.y * .5 + .5) * innerHeight };
}
function say(s, text) {
  s.bubble?.el.remove();
  const el = document.createElement("div"); el.className = "bubble"; el.textContent = text; document.body.appendChild(el);
  s.bubble = { el, until: performance.now() + 2600 };
}
function floatText(s, text) {
  const el = document.createElement("div"); el.className = "plus"; el.textContent = text;
  const { x, y } = screenOf(s, .45); el.style.left = x + "px"; el.style.top = y + "px";
  document.body.appendChild(el); setTimeout(() => el.remove(), 1100);
}
function paintBubbles() {
  for (const s of students) {
    if (!s.bubble) continue;
    if (performance.now() > s.bubble.until) { s.bubble.el.remove(); s.bubble = null; continue; }
    const { x, y } = screenOf(s); s.bubble.el.style.left = x + "px"; s.bubble.el.style.top = y + "px";
  }
}

/* ---------- タップ ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;   // ドラッグ（カメラ回転）は除く
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(students.map((s) => s.hit))[0];
  if (!hit) return;
  const s = hit.object.userData.student; selected = s;
  const b = bond[s.key] ??= { lv: 1, exp: 0, touched: 0 };
  const fresh = Date.now() - (b.touched || 0) > 3 * 3600e3;          // 3時間に1回だけ絆が上がる
  if (fresh) b.touched = Date.now();
  react(s); const lines = CHARS[s.key].touch; say(s, lines[Math.random() * lines.length | 0]);
  addBond(s, fresh ? 15 : 0); paintBond();
});
$("giftBtn").onclick = () => {
  const s = selected ?? students[0]; if (!s || !gifts) return;
  gifts--; react(s); say(s, CHARS[s.key].gift); addBond(s, 60);
};

/* ---------- 着替え ---------- */
const sheet = $("sheet");
$("dressBtn").onclick = () => {
  $("sheetTitle").textContent = "着替え";
  $("sheetBody").innerHTML = Object.entries(CHARS).map(([k, c]) => c.outfits.map(([id, label]) => {
    const on = students.find((s) => s.key === k)?.outfitId === id;
    return `<button class="btn ${on ? "" : "sub"}" data-k="${k}" data-o="${id}">${c.name}・${label}</button>`;
  }).join("")).join("") + `<button class="btn sub" data-close="1">閉じる</button>`;
  sheet.classList.add("on");
};
$("sheetBody").onclick = async (e) => {
  const { k, o, close } = e.target.dataset;
  if (close) return sheet.classList.remove("on");
  if (!k) return;
  sheet.classList.remove("on");
  const old = students.find((s) => s.key === k); if (old?.outfitId === o) return;
  showLoading(`${CHARS[k].name}が着替え中…`);
  const pos = old ? old.holder.position.clone() : new THREE.Vector3();
  const s = await spawn(k, o, pos.x, pos.z, progress);
  if (old) { s.yaw = old.yaw; s.holder.rotation.y = s.yaw; old.bubble?.el.remove(); scene.remove(old.holder); disposePuppet(old.p); students.splice(students.indexOf(old), 1); }
  if (selected === old) selected = s;
  hideLoading(); react(s); say(s, "どう？似合う？"); paintBond();
};

/* ---------- 読み込み表示 ---------- */
function showLoading(t) { $("loadText").textContent = t; $("loadBar").style.width = "0"; $("loading").style.display = "flex"; }
function hideLoading() { $("loading").style.display = "none"; }
const progress = (got, total) => { if (total) $("loadBar").style.width = Math.min(100, got / total * 100) + "%"; };

/* ---------- 毎フレーム ---------- */
const clock = new THREE.Clock();
let frames = 0, fpsT = 0, lowFor = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  for (const s of students) update(s, dt);
  controls.update();
  renderer.render(scene, camera);
  paintBubbles();
  // 重い端末では自動で解像度を少し下げて、なめらかさを優先
  frames++; fpsT += dt;
  if (fpsT >= 1) {
    const fps = frames / fpsT; $("fps").textContent = `${fps.toFixed(0)} fps / ×${pixelRatio}`;
    lowFor = fps < 40 ? lowFor + 1 : 0;
    if (lowFor >= 3 && pixelRatio > 1.25) { pixelRatio = Math.max(1.25, pixelRatio - .25); resize(); lowFor = 0; }
    frames = 0; fpsT = 0;
  }
  requestAnimationFrame(loop);
}
$("ttl").onclick = () => { const f = $("fps"); f.style.display = f.style.display === "block" ? "none" : "block"; };

/* ---------- 起動 ---------- */
(async () => {
  try {
    showLoading("ミカを呼んでいます…");
    await spawn("mika", "mika", -.3, .35, progress);
    showLoading("ホシノを呼んでいます…");
    await spawn("hoshino", "hoshino", .35, -.45, progress);
    selected = students[0]; paintBond(); hideLoading();
    loop();
  } catch (e) {
    $("loadText").textContent = "読み込みに失敗しました：" + e.message;
  }
})();
