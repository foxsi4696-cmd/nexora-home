const fs = require('fs');
let js = fs.readFileSync('app.js', 'utf8');

// Hook initSketchCamera after controls creation
const targetHook = "window.scene = scene;\r\n\r\n    // Architectural Studio Lighting Environment";
const hookCode = "window.scene = scene;\r\n    if (window.NexoraSketchCamera && typeof window.NexoraSketchCamera.initSketchCamera === 'function') {\r\n      window.NexoraSketchCamera.initSketchCamera(renderer, camera, controls, scene, store);\r\n    }\r\n\r\n    // Architectural Studio Lighting Environment";

if (js.includes(targetHook)) {
  js = js.replace(targetHook, hookCode);
  console.log('Hooked initSketchCamera (CRLF)');
} else {
  // Try LF
  const targetHookLF = "window.scene = scene;\n\n    // Architectural Studio Lighting Environment";
  const hookCodeLF = "window.scene = scene;\n    if (window.NexoraSketchCamera && typeof window.NexoraSketchCamera.initSketchCamera === 'function') {\n      window.NexoraSketchCamera.initSketchCamera(renderer, camera, controls, scene, store);\n    }\n\n    // Architectural Studio Lighting Environment";
  if (js.includes(targetHookLF)) {
    js = js.replace(targetHookLF, hookCodeLF);
    console.log('Hooked initSketchCamera (LF)');
  } else {
    console.warn('Could not find targetHook for initSketchCamera');
  }
}

// Hook double click canvas to call handleDoubleAction
const dblClickTarget = "function onDoubleClickCanvas(isAlt = false) {";
const dblClickReplacement = "function onDoubleClickCanvas(isAlt = false) {\r\n      if (window.handleDoubleAction && pointerDownState) {\r\n        window.handleDoubleAction(pointerDownState.x, pointerDownState.y);\r\n      }";

if (js.includes(dblClickTarget)) {
  js = js.replace(dblClickTarget, dblClickReplacement);
  console.log('Hooked handleDoubleAction into onDoubleClickCanvas');
} else {
  console.warn('Could not find onDoubleClickCanvas');
}

fs.writeFileSync('app.js', js, 'utf8');
console.log('app.js updated for Stage 2');
