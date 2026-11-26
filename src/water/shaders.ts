export const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

export const simulationShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uState;
  uniform vec2 uTexel;
  uniform vec2 uSize;
  uniform vec4 uStrokes[11];
  uniform float uForces[11];
  uniform float uInject;
  varying vec2 vUv;

  void main() {
    vec2 state = texture2D(uState, vUv).rg;
    float left = texture2D(uState, vUv - vec2(uTexel.x, 0.)).r;
    float right = texture2D(uState, vUv + vec2(uTexel.x, 0.)).r;
    float down = texture2D(uState, vUv - vec2(0., uTexel.y)).r;
    float up = texture2D(uState, vUv + vec2(0., uTexel.y)).r;
    float laplacian = left + right + down + up - 4. * state.r;
    float height = state.r + (state.r - state.g) * .993 + laplacian * .24;
    // A short pressure stroke displaces water along the entire fingertip path.
    // The negative core and raised shoulder create a trough and a bow wave.
    if (uInject > .5) {
      for (int i = 0; i < 11; i++) {
        if (uForces[i] <= 0.) continue;
        vec2 a = uStrokes[i].xy * uSize;
        vec2 b = uStrokes[i].zw * uSize;
        vec2 ab = b - a;
        float t = clamp(dot(vUv * uSize - a, ab) / max(dot(ab, ab), .001), 0., 1.);
        float d = length(vUv * uSize - a - ab * t);
        float radius = 7. + min(length(ab) * .12, 6.);
        float core = exp(-d * d / (radius * radius));
        float shoulder = exp(-pow((d - radius * 1.7) / (radius * .8), 2.));
        height += (-core + shoulder * .23) * uForces[i];
      }
    }
    // Absorb at the edges rather than reflecting waves back into the frame.
    vec2 edge = min(vUv, 1. - vUv) * uSize;
    float absorb = smoothstep(0., 26., min(edge.x, edge.y));
    height *= mix(.84, 1., absorb);
    gl_FragColor = vec4(clamp(height, -3., 3.), state.r, 0., 1.);
  }
`

export const surfaceShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uState;
  uniform sampler2D uVideo;
  uniform vec2 uTexel;
  uniform vec2 uSize;
  uniform vec2 uVideoScale;
  uniform float uCamera;
  uniform float uTime;
  uniform float uStrength;
  varying vec2 vUv;

  vec3 pool(vec2 uv) {
    vec2 p = (uv - .5) * vec2(uSize.x / uSize.y, 1.);
    float glow = exp(-length(p - vec2(.2, .05)) * 2.5);
    vec3 color = mix(vec3(.018, .046, .058), vec3(.045, .19, .22), glow);
    // Delicate reflected light makes refraction visible before the camera starts.
    vec2 q = uv * vec2(uSize.x / uSize.y, 1.) * 11.;
    q += vec2(sin(q.y * .8 + uTime * .1), cos(q.x * .65 - uTime * .13)) * .28;
    vec2 grid = abs(fract(q) - .5);
    float lines = 1. - smoothstep(.008, .027, min(grid.x, grid.y));
    color += vec3(.045, .16, .18) * lines * .15;
    float caustic = sin(q.x * 1.3 + sin(q.y * .9 + uTime * .14))
      * sin(q.y * 1.4 - cos(q.x * .8 - uTime * .12));
    color += vec3(.06, .18, .18) * pow(max(caustic, 0.), 10.) * .38;
    return color;
  }

  vec3 background(vec2 uv) {
    if (uCamera < .5) return pool(uv);
    vec2 cameraUv = (uv - .5) * uVideoScale + .5;
    cameraUv.x = 1. - cameraUv.x;
    return sRGBTransferEOTF(texture2D(uVideo, clamp(cameraUv, .001, .999))).rgb;
  }

  void main() {
    float left = texture2D(uState, vUv - vec2(uTexel.x, 0.)).r;
    float right = texture2D(uState, vUv + vec2(uTexel.x, 0.)).r;
    float down = texture2D(uState, vUv - vec2(0., uTexel.y)).r;
    float up = texture2D(uState, vUv + vec2(0., uTexel.y)).r;
    vec2 slope = vec2(right - left, up - down);
    vec2 offset = slope * .095 * uStrength;
    // Convert to screen pixels to keep refraction circular on portrait screens.
    offset.x *= uSize.y / uSize.x;
    vec2 uv = clamp(vUv + offset, .001, .999);
    vec3 color = background(uv);
    vec3 normal = normalize(vec3(-slope * 4., 1.));
    vec3 light = normalize(vec3(-.45, .7, 1.));
    float highlight = pow(max(dot(normal, normalize(light + vec3(0., 0., 1.))), 0.), 65.);
    float wave = min(length(slope) * 3., 1.);
    color += vec3(.7, .94, 1.) * highlight * wave * .4 * uStrength;
    color += vec3(.04, .13, .15) * wave * .13;
    color *= 1. - min(wave * .12 * uStrength, .2);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }
`
