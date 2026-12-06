let profiler = createProfiler(document.getElementById("fps-overlay"));

function createMesh({ path, name = null, scale = 1, position = { x: 0, y: 0, z: 0 }, rotation = { x: 0, y: 0, z: 0 } }) {
  let raw = loadMiniMesh(path);
  normalizeMesh(raw);
  centerMeshOnGround(raw);

  let mesh = uploadMeshToGPU(raw);

  if (!name) {
    let match = path.match(/\/([^\/]+)\.txt$/);
    name = match ? match[1] : "unnamed";
  }

  mesh.name = name;
  mesh.scale = scale;
  mesh.position = position;
  mesh.rotation = rotation;

  metaObj.push(mesh);

  return mesh;
}

let tree25 = createMesh({
  path: "obj/tree25.txt",
  scale: globalScale,
  position: { x: -50, y: 0, z: 0 },
  rotation: { x: 0, y: 1, z: 0 }
});

let sword25 = createMesh({
  path: "obj/sword25.txt",
  scale: globalScale,
  position: { x: 50, y: 0, z: 0 }
});

let pig = createMesh({
  path: "obj/pig1.txt",
  scale: globalScale,
  position: { x: 0, y: 0, z: 50 }
});

let pig2 = createMesh({
  path: "obj/pig2.txt",
  scale: pig.scale,
  position: pig.position,
  rotation: pig.rotation
});

let pigAnimation = ["pig1", "pig2"];
let animationSpeed = 350;

let currentFrameIndex = 0;
let activeMeta = pigAnimation[currentFrameIndex];

function animate(animationList) {
  if (!animate.running) {
    setInterval(() => {
      currentFrameIndex = (currentFrameIndex + 1) % animationList.length;
      activeMeta = animationList[currentFrameIndex];
    }, animationSpeed);
    animate.running = true;
  }

  return animationList.filter(name => name !== activeMeta);
}

camera.position.z = -520;
camera.position.x = 0;
camera.position.y = 10;

let tick = 0;

drawHorizonStripe("#a8d8ff", "#4caa4f");
syncDotPanelUI();

function main() {
  profiler.beginFrame();

  let now = performance.now();
  frameCount++;
  if (now - fpsTimer >= 500) {
    fps = Math.round((frameCount * 1000) / (now - fpsTimer));
    fpsTimer = now;
    frameCount = 0;
  }

  sword25.rotation.y += radian;
  tree25.rotation.y += radian;
  pig.rotation.y += radian;

  let skipNames = animate(pigAnimation);
  renderWebGLScene(metaObj, skipNames);

  updateCamera();

  tick++;
  if (tick >= 1000000) {
    tick = 0;
  }

  profiler.draw();
  profiler.reset();

  requestAnimationFrame(main);
}

window.onload = requestAnimationFrame(main);
