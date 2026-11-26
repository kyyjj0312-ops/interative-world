import { FLOW_STEPS } from './model.ts'

export const screenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`

export const backgroundFragment = /* glsl */ `
  uniform sampler2D uVideo;
  uniform sampler2D uMask;
  uniform vec2 uVideoScale;
  uniform vec4 uBounds;
  uniform vec3 uCheekLeft;
  uniform vec3 uCheekRight;
  uniform float uCamera;
  uniform float uFace;
  varying vec2 vUv;
  void main() {
    vec2 cameraUv = (vUv - .5) * uVideoScale + .5;
    vec3 color = vec3(.026, .023, .028);
    if (uCamera > .5) color = sRGBTransferEOTF(texture2D(uVideo, vec2(1. - cameraUv.x, cameraUv.y))).rgb;
    if (uFace > .001) {
      vec2 local = (cameraUv - uBounds.xy) / uBounds.zw;
      if (all(greaterThan(local, vec2(0.))) && all(lessThan(local, vec2(1.)))) {
        // Feather the cover inward along the same contour as the live patch.
        // The interior stays opaque, including the eyes, nose and mouth.
        float mask = smoothstep(.48, .98, texture2D(uMask, local).r) * uFace;
        vec3 skin = mix(uCheekLeft, uCheekRight, smoothstep(.12, .88, local.x));
        color = mix(color, skin, mask);
      }
    }
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }
`

export const faceVertex = /* glsl */ `
  uniform vec4 uBounds;
  uniform vec2 uDrawnSize;
  uniform vec2 uScreen;
  uniform vec4 uGrabs[2];
  uniform float uRadius;
  varying vec2 vUv;
  varying vec2 vCameraUv;
  varying float vStretch;
  void main() {
    vUv = uv;
    vCameraUv = uBounds.xy + uv * uBounds.zw;
    vec2 rest = (vCameraUv - .5) * uDrawnSize + uScreen * .5;
    vec2 p = rest;
    for (int g = 0; g < 2; g++) {
      if (dot(uGrabs[g].zw, uGrabs[g].zw) < .00001) continue;
      vec2 movement = uGrabs[g].zw / float(${FLOW_STEPS});
      for (int i = 0; i < ${FLOW_STEPS}; i++) {
        vec2 center = uGrabs[g].xy + movement * float(i);
        vec2 distance = p - center;
        float weight = exp(-dot(distance, distance) / (uRadius * uRadius));
        p += movement * weight;
      }
    }
    vStretch = length(p - rest) / max(uRadius, 1.);
    gl_Position = vec4(p / uScreen * 2. - 1., 0., 1.);
  }
`

export const faceFragment = /* glsl */ `
  uniform sampler2D uVideo;
  uniform sampler2D uMask;
  uniform float uFace;
  varying vec2 vUv;
  varying vec2 vCameraUv;
  varying float vStretch;
  void main() {
    float alpha = smoothstep(.45, .85, texture2D(uMask, vUv).r) * uFace;
    if (alpha < .008) discard;
    vec3 color = sRGBTransferEOTF(texture2D(uVideo, vec2(1. - vCameraUv.x, vCameraUv.y))).rgb;
    // Barely perceptible tension shading, without adding a faceted surface.
    color *= 1. - min(vStretch * .018, .055);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`
