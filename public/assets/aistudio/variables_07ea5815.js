let width = 700;
let height = 700;

let canvas = document.getElementById("myCanvas");
let gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: true });

let scale = window.devicePixelRatio || 1;

canvas.style.width = width + "px";
canvas.style.height = height + "px";

canvas.width = Math.round(width * scale);
canvas.height = Math.round(height * scale);

if (gl) {
  gl.viewport(0, 0, canvas.width, canvas.height);
} else {
  console.error("WebGL 2 is not supported in this browser.");
}

let pixelStep = 3;
let dotSize = Math.max(1, Math.round(scale));
let dotStep = pixelStep * dotSize;
let dotStepX = dotStep * 2;


//-----------------------//

let camera = {
  position: { x: 0, y: 0, z: -1 },
  forward: { x: 0, y: 0, z: 1 },
  up: { x: 0, y: 1, z: 0 },
  right: { x: 1, y: 0, z: 0 },
  velocity: { x: 1, y: -0.1, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  speed: 5
};

//-----------------------//

let cameraView="";

//-----------------------//

let rotationSpeed = Math.PI/180*2;
let moveSpeed = camera.speed;

let radian = Math.PI / 180;
let fov=60;
let f= 1 / Math.tan((fov / 2)*(Math.PI / 180));
let a=height/width;
let zNear=1;
let zFar=1000;
let q=zFar/(zNear-zFar);

//-----------------------//

let leftPlane = {
normal: { x: -1, y: 0, z: 0 },
position: { x: 1, y: 0, z: 0 },
};

let rightPlane = {
normal: { x: 1, y: 0, z: 0},
position: { x: -1, y: 0, z: 0 },
};

let topPlane = {
normal: { x: 0, y: -1, z: 0 },
position: { x: 0, y: 1, z: 0 },
};

let bottomPlane = {
normal: { x: 0, y: 1, z: 0 },
position: { x: 0, y: -1, z: 0 },
};

let frontPlane = {
  normal: { x: 0, y: 0, z: -1 },
  position: { x: 0, y: 0, z: 1 },
};

let backPlane = {
  normal: { x: 0, y: 0, z: 1 },
  position: { x: 0, y: 0, z: -1 },
};

let viewFrustum = 
[
leftPlane, 
rightPlane,
topPlane,
bottomPlane,
frontPlane,
backPlane

];
//-----------------------//

let pMatrix = [
 [f / a, 0, 0, 0],
 [0, f, 0, 0],
 [0, 0, (zFar + zNear) / (zNear - zFar), (2 * zFar * zNear) / (zNear - zFar)],
 [0, 0, -1, 0]
];

//-----------------------//

let meshes = [];

//-----------------------//
let globalScale=25;
let howTall=10;
//-----------------------//


let light = "";
light.scale = 10;
light.position = { x: 0, y: camera.position.y, z: 0};
light.name = "light";
light.baseColor = { r: 255, g: 250, b: 0 };
light.rotation = { x: 0, y: 0, z: 0 };



//-----------------------//

let lastTime = performance.now();
let frameCount = 0;
let fps = 0;
let fpsTimer = performance.now();

//-----------------------//


let isSortTriDist = false;
let isClipBehindCam = true;
let isClipByDist = false;
let isClipByAngle = false;
let isClipByTriSize = false;
let isClipByPlane = false;
let isSortMeshesDist = false;

let shadingSteps = 50;

let metaObj = [];
let cellMetadata = {};
let meshKeys = [];

