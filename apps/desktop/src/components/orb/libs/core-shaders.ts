import { NOISE } from "@/components/orb/libs/noise-glsl"

// Shaders de la variante "core": todo es luz semitransparente.

/*
 * ---------------------------------------------------------------------------
 * Núcleo
 * ---------------------------------------------------------------------------
 */

export const CORE_VERTEX = /* glsl */ `
uniform float uPhase;
uniform float uAmp;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vNoise;

${NOISE}

void main() {
  vNoise = snoise(position * 1.5 + vec3(uPhase * 1.2));
  vec3 displaced = position + normal * vNoise * uAmp;
  vec4 view = modelViewMatrix * vec4(displaced, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}
`

export const CORE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBright;
uniform float uIntensity;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vNoise;

void main() {
  // Más brillante donde mira hacia ti (el centro), suave hacia el borde.
  float facing = max(dot(normalize(vNormal), vViewDir), 0.0);
  float glow = pow(facing, 1.6);
  vec3 color = mix(uColor, uBright, glow * (0.45 + 0.2 * vNoise));
  // El borde del núcleo se desvanece: parece energía, no un objeto sólido.
  float alpha = pow(facing, 2.2) * uIntensity;
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`

/*
 * ---------------------------------------------------------------------------
 * Cáscara de cristal
 * ---------------------------------------------------------------------------
 */

export const SHELL_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vPosition;

void main() {
  vPosition = position;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}
`

export const SHELL_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBright;
uniform float uGlow;
uniform float uPhase;
uniform float uRadius;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vPosition;

void main() {
  float facing = max(dot(normalize(vNormal), vViewDir), 0.0);
  float rim = pow(1.0 - facing, 2.6);

  float height = vPosition.y / uRadius;
  // Líneas finas de latitud que suben despacio.
  float lines = smoothstep(0.93, 1.0, 0.5 + 0.5 * sin(height * 34.0 - uPhase * 2.5));
  // Una banda de escáner que sube y baja.
  float band = smoothstep(0.1, 0.0, abs(height - sin(uPhase * 0.7) * 0.85));

  // Solo se notan hacia el borde: el centro deja ver el núcleo.
  float edge = smoothstep(0.3, 0.85, 1.0 - facing);
  float alpha = rim * uGlow + lines * edge * 0.22 + band * (0.03 + edge * 0.12);
  vec3 color = mix(uColor, uBright, clamp(rim + band * 0.6, 0.0, 1.0));
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`

/*
 * ---------------------------------------------------------------------------
 * Anillos orbitales
 * ---------------------------------------------------------------------------
 */

export const RING_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBright;
uniform float uOpacity;
uniform float uDashes;
uniform float uHead;
varying vec2 vUv;

void main() {
  // Guiones a lo largo del anillo (0 = línea continua).
  float dash = uDashes > 0.0 ? step(0.45, fract(vUv.x * uDashes)) : 1.0;
  // El cometa: una luz que avanza con una cola que se apaga.
  float tail = pow(1.0 - fract(vUv.x - uHead), 10.0);

  float alpha = uOpacity * (dash * 0.4 + tail);
  vec3 color = mix(uColor, uBright, tail);
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`

/*
 * ---------------------------------------------------------------------------
 * Partículas
 * ---------------------------------------------------------------------------
 */

export const PARTICLE_VERTEX = /* glsl */ `
uniform float uPhase;
uniform float uAmp;
uniform float uSize;
attribute float aSeed;
varying float vTwinkle;

${NOISE}

void main() {
  // Cada punto se aleja y se acerca al centro con el ruido.
  vec3 p = position;
  p *= 1.0 + snoise(p * 1.6 + vec3(uPhase * 0.5)) * uAmp;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;

  vTwinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(uPhase * 2.2 + aSeed * 43.0));
  gl_PointSize = uSize * (0.6 + 0.8 * fract(aSeed * 7.0)) / -view.z;
}
`

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform vec3 uBright;
uniform float uOpacity;
varying float vTwinkle;

void main() {
  // Puntos redondos y suaves.
  float d = length(gl_PointCoord - 0.5);
  float alpha = smoothstep(0.5, 0.05, d) * uOpacity * vTwinkle;
  gl_FragColor = vec4(uBright, alpha);
  #include <colorspace_fragment>
}
`

/*
 * ---------------------------------------------------------------------------
 * Halo (usa RING_VERTEX)
 * ---------------------------------------------------------------------------
 */

export const GLOW_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;

void main() {
  // Aura desde el borde hacia afuera; el centro queda limpio.
  float d = distance(vUv, vec2(0.5));
  float alpha = smoothstep(0.26, 0.34, d) * smoothstep(0.5, 0.34, d) * uIntensity;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`
