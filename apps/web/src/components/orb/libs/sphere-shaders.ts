import { NOISE } from "@/components/orb/libs/noise-glsl"

// Shaders de la variante "sphere": esfera deformada con ruido 3D (`uAmp`, `uPhase`).

export const ORB_VERTEX = /* glsl */ `
uniform float uPhase;
uniform float uAmp;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vNoise;

${NOISE}

void main() {
  // Dos capas de ruido: una ola grande y una textura fina encima.
  float big = snoise(position * 1.3 + vec3(uPhase));
  float fine = snoise(position * 3.4 - vec3(uPhase * 0.8)) * 0.35;
  vNoise = big + fine;

  // La forma sigue sobre todo la ola grande: el borde queda suave.
  vec3 displaced = position + normal * (big + fine * 0.15) * uAmp;
  vec4 view = modelViewMatrix * vec4(displaced, 1.0);

  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}
`

export const ORB_FRAGMENT = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uLight;
uniform float uGlow;
uniform float uDim;
uniform float uPhase;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vNoise;

void main() {
  vec3 normal = normalize(vNormal);
  // Fresnel: 0 en el centro, 1 en el borde (como una burbuja de vidrio).
  float facing = max(dot(normal, vViewDir), 0.0);
  float fresnel = pow(1.0 - facing, 3.0);

  // Cuerpo: azul noche con corrientes de azul medio que fluyen.
  float flow = clamp(0.2 + 0.3 * vNoise, 0.0, 1.0);
  vec3 color = mix(uDeep, uMid, flow);
  // Luz interna: brilla más hacia el centro y se mueve despacio.
  float shimmer = 0.5 + 0.5 * sin(vNoise * 2.5 + uPhase * 1.3);
  color += uMid * shimmer * pow(facing, 2.0) * 0.22;
  // Borde de luz azul clara.
  color = mix(color, uLight, clamp(fresnel * uGlow * 1.4, 0.0, 1.0));
  // Luz desde arriba a la izquierda: un brillo suave y un reflejo pequeño.
  float key = max(dot(normal, normalize(vec3(-0.45, 0.65, 0.6))), 0.0);
  color += uLight * 0.12 * pow(key, 4.0);
  color += vec3(1.0) * 0.35 * pow(key, 40.0);

  color *= 1.0 - uDim;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`

export const HALO_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;

void main() {
  // Brillo redondo que se apaga hacia afuera.
  float d = distance(vUv, vec2(0.5));
  float alpha = smoothstep(0.5, 0.18, d) * uIntensity * 1.8;
  gl_FragColor = vec4(uColor * alpha, alpha);
  #include <colorspace_fragment>
}
`
