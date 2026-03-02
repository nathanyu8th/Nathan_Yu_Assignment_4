// Vertex shader program
var VSHADER_SOURCE = `
  attribute vec4 a_Position;
  attribute vec2 a_UV;
  attribute vec4 a_Color;
  attribute float a_texColorWeight;
  varying vec2 v_UV;
  varying vec4 v_Color;
  varying float v_texColorWeight;
  uniform mat4 u_ViewMatrix;
  uniform mat4 u_ProjectionMatrix;
  void main() {
    gl_Position = u_ProjectionMatrix * u_ViewMatrix * a_Position;
    v_UV = a_UV;
    v_Color = a_Color;
    v_texColorWeight = a_texColorWeight;
  }`;

// Fragment shader program
var FSHADER_SOURCE = `
  uniform sampler2D u_Sampler0;
  precision mediump float;
  varying vec2 v_UV;
  varying vec4 v_Color;
  varying float v_texColorWeight;
  void main() {
    float t = v_texColorWeight;
    gl_FragColor = (1.0-t) * v_Color + t * texture2D(u_Sampler0, v_UV);
  }`;

// Global Variables
let canvas;
let gl;
let g_globalAngleX = 0;
let g_globalAngleY = 0;
let g_globalTransformMatrix = new Matrix4();
let g_trackballRotationMatrix = new Matrix4();
let a_Position;
let a_Color;
let a_texColorWeight;
let a_UV;
let u_Sampler0;
let u_ViewMatrix;
let u_ProjectionMatrix;
let u_ModelMatrix;

let camera = new Camera();

function setupWegbGL() {
  canvas = document.getElementById("webgl");

  // Get the rendering context for WebGL
  gl = canvas.getContext("webgl", { preserveDrawingBuffer: true });
  if (!gl) {
    console.log("Failed to get the rendering context for WebGL");
    return;
  }
  // gl.enable(gl.BLEND);
  // gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);

  gl.enable(gl.CULL_FACE);
  gl.frontFace(gl.CCW);
  gl.cullFace(gl.BACK);
}

function connectVariablesToGLSL() {
  if (!initShaders(gl, VSHADER_SOURCE, FSHADER_SOURCE)) {
    console.log("Failed to intialize shaders.");
    return;
  }

  a_Position = gl.getAttribLocation(gl.program, "a_Position");
  if (a_Position < 0) {
    console.log("Failed to get the storage location of a_Position");
    return;
  }

  a_Color = gl.getAttribLocation(gl.program, "a_Color");
  if (!a_Color) {
    console.log("Failed to get the storage location of a_Color");
    return;
  }

  a_texColorWeight = gl.getAttribLocation(gl.program, "a_texColorWeight");
  if (!a_texColorWeight) {
    console.log("Failed to get locaiton of a_texColorWeight");
    return;
  }

  a_UV = gl.getAttribLocation(gl.program, "a_UV");
  if (!a_UV) {
    console.log("Failed to get the storeage location of a_UV");
    return;
  }

  u_Sampler0 = gl.getUniformLocation(gl.program, "u_Sampler0");
  if (!u_Sampler0) {
    console.log("Failed to get the storeage location of u_Sampler0");
    return false;
  }

  u_ViewMatrix = gl.getUniformLocation(gl.program, "u_ViewMatrix");
  if (!u_ViewMatrix) {
    console.log("Failed to get the storeage location of u_ViewMatrix");
    return false;
  }

  u_ProjectionMatrix = gl.getUniformLocation(gl.program, "u_ProjectionMatrix");
  if (!u_ProjectionMatrix) {
    console.log("Failed to get the storeage location of u_ProjectionMatrix");
    return false;
  }
}

function initTextures() {
  var image = new Image();
  if (!image) {
    console.log("Failed to create the image object");
    return false;
  }

  image.onload = function () {
    sendTextureToGLSL(image);
    renderAllChunks();
  };
  image.src = "./textures/texture_atlas.png";

  return true;
}

function sendTextureToGLSL(image) {
  var texture = gl.createTexture();
  if (!texture) {
    console.log("Failed to create texture object");
    return false;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.uniform1i(u_Sampler0, 0);
  console.log("finished loadTexture");
}

//gloabls
let focused = false;
let chosenBlock = BLOCK_TYPES.STONE;

function hash2D(x, z, seed = 1337) {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x, z, seed = 1337) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const x1 = x0 + 1,     z1 = z0 + 1;

  const sx = smoothstep(x - x0);
  const sz = smoothstep(z - z0);

  const n00 = hash2D(x0, z0, seed);
  const n10 = hash2D(x1, z0, seed);
  const n01 = hash2D(x0, z1, seed);
  const n11 = hash2D(x1, z1, seed);

  const ix0 = n00 * (1 - sx) + n10 * sx;
  const ix1 = n01 * (1 - sx) + n11 * sx;

  return ix0 * (1 - sz) + ix1 * sz; 
}


const keysPressed = {};
function addActionsForHTML() {
  canvas = document.getElementById("webgl");

  canvas.addEventListener("click", () => {
    canvas.requestPointerLock();
  });


  let renderSlider = document.getElementById("render");
  renderSlider.value = 2;
  renderSlider.addEventListener("input", function () {
    renderDistance = chunkSize * renderSlider.value;
  });

  function onMouseMove(e) {
    if (document.pointerLockElement !== canvas) return;

    const sensitivity = 0.1;

    const yaw = e.movementX * sensitivity;
    const pitch = -e.movementY * sensitivity;

    camera.panYawDegrees(yaw);
    camera.panPitchDegrees(pitch);
  }

  function keyPressDown(e) {
    keysPressed[e.code] = true;
  }
  function keyPressUp(e) {
    keysPressed[e.code] = false;
  }

  function getBlockInFront(camera, cubeSize, distance = 2.0) {
    let forward = new Vector3();
    forward.set(camera.at).sub(camera.eye).normalize();

    let worldPos = new Vector3();
    worldPos
      .set(camera.eye)
      .add(new Vector3().set(forward).mul(cubeSize * distance));

    let x = Math.round(worldPos.elements[0] / cubeSize);
    let y = Math.round(worldPos.elements[1] / cubeSize);
    let z = Math.round(worldPos.elements[2] / cubeSize);

    return { x, y, z };
  }

  function mouseClick(e) {
    const { x, y, z } = getBlockInFront(camera, cubeSize);

    if (e.button === 0) {
      placeWorldBlock(chosenBlock, x, y, z);
    }

    if (e.button === 2) {
      removeWorldBlock(x, y, z);
    }
  }

  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      document.addEventListener("mousemove", onMouseMove);

      document.addEventListener("keydown", keyPressDown);

      document.addEventListener("keyup", keyPressUp);

      canvas.addEventListener("mousedown", mouseClick);
    } else {
      document.removeEventListener("mousemove", onMouseMove);

      document.removeEventListener("keydown", keyPressDown);

      document.removeEventListener("keyup", keyPressUp);

      canvas.addEventListener("mousedown", mouseClick);
    }
  });
}

var g_chunksList = [];

//Draw chunks
function renderAllChunks() {

  var startTime = performance.now();

  gl.uniformMatrix4fv(u_ProjectionMatrix, false, camera.projMatrix.elements);

  gl.uniformMatrix4fv(u_ViewMatrix, false, camera.viewMatrix.elements);

  // Clear <canvas>
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  var len = g_chunksList.length;
  for (var i = 0; i < len; i++) {
    g_chunksList[i].render();
  }

  var duration = performance.now() - startTime;
  sendTextToHTML(
    "numdot: " +
      len +
      " ms: " +
      Math.floor(duration) +
      " fps: " +
      Math.floor(10000 / duration) / 10,
    "numdot",
  );
}


let sky;
let renderDistance = chunkSize*2;
function renderNecessaryChunks() {
  var startTime = performance.now();

  gl.uniformMatrix4fv(u_ProjectionMatrix, false, camera.projMatrix.elements);

  gl.uniformMatrix4fv(u_ViewMatrix, false, camera.viewMatrix.elements);

  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  sky.reset();
  sky.matrix.translate(camera.eye.elements[0], camera.eye.elements[1], camera.eye.elements[2]);
  sky.matrix.scale(renderDistance*2, renderDistance*2, renderDistance*2);
  sky.compute();
  gl.disable(gl.CULL_FACE);
  sky.render();
  gl.enable(gl.CULL_FACE);

  var len = g_chunksList.length;
  for (var i = 0; i < len; i++) {
    if ((g_chunksList[i].x/2) > camera.at.elements[0]+renderDistance || 
        (g_chunksList[i].x/2) < camera.at.elements[0]-renderDistance ||
        (g_chunksList[i].y/2) > camera.at.elements[1]+renderDistance || 
        (g_chunksList[i].y/2) < camera.at.elements[1]-renderDistance ||
        (g_chunksList[i].z/2) > camera.at.elements[2]+renderDistance || 
        (g_chunksList[i].z/2) < camera.at.elements[2]-renderDistance
      ) {
        continue;
    } else {
        g_chunksList[i].render();
    }
  }

  var duration = performance.now() - startTime;
  sendTextToHTML(
    "numdot: " +
      len +
      " ms: " +
      Math.floor(duration) +
      " fps: " +
      Math.floor(10000 / duration) / 10,
    "numdot",
  );
}

function sendTextToHTML(text, htmlID) {
  var htmlElm = document.getElementById(htmlID);
  if (!htmlElm) {
    console.log("Failed to get " + htmlID + " from HTML");
  }
  htmlElm.innerHTML = text;
}

function buildAllChunks() {
  for (let i = 0; i < g_chunksList.length; i++) {
    g_chunksList[i].build();
  }
}

function buildGround() {
  const half = worldSize / 2;
  for (let x = -half; x < half; x++) {
    for (let z = -half; z < half; z++) {
      addWorldBlock(BLOCK_TYPES.GRASS, x, 0, z);
    }
  }
}

//used help of GPT to create pattern
const sizeX = 100;
const sizeZ = 100;
const sizeY = 20;

let map = Array(sizeY).fill().map(() =>
  Array(sizeZ).fill().map(() =>
    Array(sizeX).fill(0)
  )
);

const centerX = Math.floor(sizeX / 2);
const centerZ = Math.floor(sizeZ / 2);

for (let z = 0; z < sizeZ; z++) {
  for (let x = 0; x < sizeX; x++) {
    const dx = x - centerX;
    const dz = z - centerZ;

    //main island
    const dist = Math.sqrt(dx * dx + dz * dz);
    const maxDist = Math.sqrt(centerX * centerX + centerZ * centerZ);
    let falloff = Math.max(0, 1.0 - dist / maxDist);

    falloff = falloff * falloff;

    // small islands
    let bumps = 0.0;
    const numIslands = 10;       // how many small islands
    const seed = 9001;          // change this to get a different layout
    const ringMin = maxDist * 0.35;
    const ringMax = maxDist * 0.85;

    for (let i = 0; i < numIslands; i++) {

      const a = (hash2D(i, 0, seed) * Math.PI * 2);
      const r = ringMin + (ringMax - ringMin) * hash2D(i, 1, seed);

      const ix = centerX + Math.cos(a) * r;
      const iz = centerZ + Math.sin(a) * r;

      const ddx = x - ix;
      const ddz = z - iz;
      const d = Math.sqrt(ddx * ddx + ddz * ddz);

      // deterministic island radius + height strength
      const radius = 6 + 10 * hash2D(i, 2, seed);     // ~6..16 blocks
      const strength = 0.25 + 0.55 * hash2D(i, 3, seed); // ~0.25..0.8

      // radial bump (smooth falloff)
      let b = Math.max(0, 1.0 - d / radius);
      b = b * b; // soften edge
      bumps += strength * b;
    }

    // Combine main + bumps (cap so it doesn’t go crazy tall)
    const islandMask = Math.min(1.0, falloff + bumps);


    const n = valueNoise2D(x * 0.08, z * 0.08, 1337) * 2 - 1;

    const seaLevel = 4;
    const islandHeight = 12;

    let height = Math.floor(seaLevel + islandMask * islandHeight + n * 2);

    // Clamp to your world height
    height = Math.max(1, Math.min(sizeY - 1, height));

    for (let y = 0; y < sizeY; y++) {
      if (y < height - 2) map[y][z][x] = 4; // stone
      else if (y < height - 1) map[y][z][x] = 3; // dirt
      else if (y < height) map[y][z][x] = 2; // grass
    }
  }
}

for (let z = 0; z < sizeZ; z++) {
  for (let x = 0; x < sizeX; x++) {
    for (let y = sizeY - 1; y >= 0; y--) {
      if (map[y][z][x] === BLOCK_TYPES.GRASS) {
        let rand = Math.random();
        if (y > 3 && y < 20 && rand < 0.025) {
          map[y + 1][z][x] = BLOCK_TYPES.PUMPKIN;
        }
        if (y > 3 && y < 20 && rand > 0.025 && rand < 0.042) {
          map[y + 1][z][x] = BLOCK_TYPES.LUCKY;
        }
        break;
      }
    }
  }
}

let castle = [
  [],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 5, 5, 5, 5, 5, 5, 5, 5, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    [2, 2, 2, 4, 0, 0, 4, 2, 2, 2],
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    [2, 2, 2, 4, 0, 0, 4, 2, 2, 2],
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    [2, 2, 2, 4, 0, 0, 4, 2, 2, 2],
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    [2, 2, 2, 4, 0, 0, 4, 2, 2, 2],
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 5, 5, 5, 5, 5, 5, 5, 5, 2]),
    Array(10).fill().map(()=>2),
  ],
  [
    Array(10).fill().map(()=>2),
    ...Array(8).fill().map(() => [2, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
    Array(10).fill().map(()=>2),
  ],

  [
    [2, 2, 0, 0, 0, 0, 0, 0, 2, 2],
    [2, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [2, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [2, 2, 0, 0, 0, 0, 0, 0, 2, 2],
  ],
  [
    [2, 0, 0, 0, 0, 0, 0, 0, 0, 2],
    ...Array(2).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    ...Array(2).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [2, 0, 0, 0, 0, 0, 0, 0, 0, 2],
  ],
  [
    [],
    ...Array(2).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    ...Array(2).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [],
  ],
  [
    [],
    ...Array(8).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [],
  ],
  [
    [],
    ...Array(8).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [],
  ],
  [
    [],
    ...Array(8).fill().map(() => [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
    [],
  ],
  [
    [],
    ...Array(8).fill().map(() => [0, 0, 0, 1, 1, 1, 1, 0, 0, 0]),
    [],
  ],
  [
    [],
    ...Array(8).fill().map(() => [4, 4, 4, 4, 4, 4, 4, 4, 4, 4]),
    [],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  
];

function buildMap(map, offX = 0, offY = 0, offZ = 0) {
  for (let y = 0; y < map.length; y++) {
    for (let z = 0; z < map[y].length; z++) {
      for (let x = 0; x < map[y][z].length; x++) {
        const block = map[y][z][x];
        if (block === 0) continue;
        addWorldBlock(block, x + offX, y + offY, z + offZ);
      }
    }
  }
}

function getTopSolidY(map, x, z) {
  if (x < 0 || x >= sizeX || z < 0 || z >= sizeZ) return 0;
  for (let y = sizeY - 1; y >= 0; y--) {
    if (map[y][z][x] !== 0) return y;
  }
  return 0;
}

function getCastleDims(castle) {
  let depth = 0;
  let width = 0;
  for (let y = 0; y < castle.length; y++) {
    depth = Math.max(depth, castle[y].length);
    for (let z = 0; z < castle[y].length; z++) {
      width = Math.max(width, castle[y][z].length);
    }
  }
  return { width, depth };
}

function getFootprintMaxGroundY(map, offX, offZ, w, d) {
  let maxY = 0;
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      maxY = Math.max(maxY, getTopSolidY(map, offX + x, offZ + z));
    }
  }
  return maxY;
}


let lastFrame = performance.now() / 1000.0;
let now;
let deltaTime;

function tick() {
  now = performance.now() / 1000.0;
  deltaTime = now - lastFrame;
  lastFrame = now;
  // console.log(g_seconds);
  if (keysPressed["KeyW"]) {
    camera.moveForward(deltaTime);
  }
  if (keysPressed["KeyS"]) {
    camera.moveBackwards(deltaTime);
  }
  if (keysPressed["KeyA"]) {
    camera.moveLeft(deltaTime);
  }
  if (keysPressed["KeyD"]) {
    camera.moveRight(deltaTime);
  }
  if (keysPressed["KeyQ"]) {
    camera.panLeft(deltaTime);
  }
  if (keysPressed["KeyE"]) {
    camera.panRight(deltaTime);
  }
  if (keysPressed["KeyR"]) {
    camera.panUp(deltaTime);
  }
  if (keysPressed["KeyT"]) {
    camera.panDown(deltaTime);
  }
  if (keysPressed["Digit1"]){
    chosenBlock = BLOCK_TYPES.LUCKY;
  }
  if (keysPressed["Digit2"]){
    chosenBlock = BLOCK_TYPES.GRASS;
  }
  if (keysPressed["Digit3"]){
    chosenBlock = BLOCK_TYPES.DIRT;
  }
  if (keysPressed["Digit4"]){
    chosenBlock = BLOCK_TYPES.STONE;
  }
  if (keysPressed["Digit5"]){
    chosenBlock = BLOCK_TYPES.OAK_PLANK;
  }
  if (keysPressed["Digit6"]){
    chosenBlock = BLOCK_TYPES.PUMPKIN;
  }
  renderNecessaryChunks();
  requestAnimationFrame(tick);
}

function main() {
  //set up canvas and gl variabls
  setupWegbGL();
  initTextures();

  //set up actions for the HTML UI elements
  connectVariablesToGLSL();

  //set up actions for the HTML UI elements
  addActionsForHTML();

  //Proof of concept
  chunkify();

  buildGround();

  buildMap(map);
  // center castle on main island
  const { width: cW, depth: cD } = getCastleDims(castle);
  const castleOffX = Math.floor(centerX - cW / 2);
  const castleOffZ = Math.floor(centerZ - cD / 2);

  // place it on top of the highest ground under its footprint
  const groundY = getFootprintMaxGroundY(map, castleOffX, castleOffZ, cW, cD);

  // put castle base 1 block above ground (so it doesn't embed)
  const castleOffY = groundY - 3;

  buildMap(castle, castleOffX, castleOffY, castleOffZ);

  buildAllChunks();


  sky = new Sky([101/255,153/255,253/255, 1.0]);


  tick();

  // Specify the color for clearing <canvas>
  gl.clearColor(0.0, 0.0, 0.0, 1.0);

  // Clear <canvas>
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
}