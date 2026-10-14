// Copiado de may-o/src/components/orb/libs/plasma-shaders.ts (scripts/sync-shared.mjs). No editar aquí.
import { NOISE } from "@/components/orb/libs/noise-glsl"

/*
 * Shaders de la variante "plasma": todo el orbe se pinta en un cuadrado que
 * cubre el canvas, así el borde sale nítido en cualquier tamaño.
 * Capas (atrás → adelante): halo, cuerpo, plasma trasero, núcleo, plasma
 * delantero, brillo y borde.
 */

export const PLASMA_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  // El cuadrado ya está en coordenadas de pantalla: cubre todo el canvas.
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const PLASMA_FRAGMENT = /* glsl */ `
uniform float uTime;    // avanza más rápido cuanto más activo está
uniform vec2 uFit;      // corrige canvas no cuadrados
uniform float uPixel;   // cuánto mide un píxel (para suavizar bordes)
uniform float uRadius;  // radio base (más grande en orbes pequeños)
uniform float uRoom;    // espacio libre para el halo hasta el borde
uniform float uScale;   // tamaño (respira y crece con la voz)
uniform float uAmp;     // cuánto ondula el contorno
uniform float uEnergy;  // brillo de las vetas y la membrana
uniform float uGlow;    // halo y corona
uniform float uCore;    // brillo del núcleo
uniform mat3 uSpin;     // giro del plasma dentro de la esfera
uniform vec3 uNight;   // fondo del cuerpo (cambia con el tema)
uniform vec3 uColor;
uniform vec3 uBright;
varying vec2 vUv;

${NOISE}

// Pinta un color encima de lo que ya hay (de atrás hacia adelante).
vec4 paint(vec4 below, vec3 color, float alpha) {
  alpha = clamp(alpha, 0.0, 1.0);
  return vec4(
    color * alpha + below.rgb * (1.0 - alpha),
    alpha + below.a * (1.0 - alpha)
  );
}

// El radio del contorno en cada dirección: dos ondas lentas de ruido.
float outline(vec2 dir) {
  float n = snoise(vec3(dir * 0.7, uTime * 0.2));
  n += snoise(vec3(dir * 1.2 + 3.1, uTime * 0.33)) * 0.25;
  return uRadius * uScale * (1.0 + n * uAmp);
}

/*
 * Plasma en un punto: x = veta, y = su resplandor, z = nube. Las vetas son
 * donde un ruido torcido vale cero.
 */
vec3 plasma(vec3 s, float t) {
  // Torcer el espacio hace que las vetas giren en espiral.
  float twist = s.y * 1.1 + t * 0.15;
  s.xz = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * s.xz;

  vec3 warp = vec3(
    snoise(s * 0.9 + vec3(0.0, t * 0.3, 0.0)),
    snoise(s * 0.9 + vec3(5.2, 1.3, t * 0.25)),
    snoise(s * 0.9 + vec3(2.1, t * 0.2, 7.3))
  );
  vec3 w = s * 1.25 + warp * 0.8 + vec3(t * 0.1);
  float n = snoise(w);
  float distanceToVein = abs(n);
  float show = smoothstep(-0.35, 0.6, snoise(s * 0.7 + vec3(0.0, t * 0.15, 4.0)));

  // En orbes pequeños la veta se ensancha y baja su brillo (no titila).
  float blur = fwidth(n);
  const float WIDTH = 0.04;
  float vein = 1.0 - smoothstep(0.0, WIDTH + blur, distanceToVein);
  vein *= WIDTH / (WIDTH + blur) * show;

  float glow = 1.0 - smoothstep(0.0, 0.3, distanceToVein);
  float gas = smoothstep(0.0, 0.85, snoise(w * 0.5 + 3.7));
  return vec3(vein, glow * glow * show, gas);
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uFit;
  float d = length(p);
  vec2 dir = p / max(d, 1e-4);
  float r = outline(dir);
  // Distancia al contorno: negativa dentro, positiva fuera.
  float sd = d - r;
  float aa = uPixel * 1.25;

  // Lejos del orbe no hay nada que pintar.
  if (sd > uRoom) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float inside = 1.0 - smoothstep(-aa, aa, sd);
  float outside = 1.0 - inside;

  // Cada píxel es un punto de la cara delantera (z > 0) y otro de la trasera.
  vec2 q = p / r;
  float q2 = min(dot(q, q), 1.0);
  float z = sqrt(1.0 - q2);
  float limb = pow(1.0 - z, 1.4); // 0 en el centro, 1 en el borde
  float rim = pow(1.0 - z, 6.0); // solo la franja del borde

  vec3 front = plasma(uSpin * vec3(q, z), uTime);
  vec3 back = plasma(uSpin * vec3(q, -z) + 9.7, uTime * 0.85);

  vec4 color = vec4(0.0);

  // 1. Halo: se apaga antes del borde del canvas.
  float away = max(sd, 0.0);
  float flare = 0.6 + 0.4 * snoise(vec3(dir * 1.3, uTime * 0.3 + 11.0));
  float fade = max(1.0 - away / uRoom, 0.0);
  float halo = exp(-away * 10.0) * fade * fade;
  color = paint(color, uColor, halo * 0.4 * flare * uGlow * outside);

  // 2. Cuerpo: más claro al centro, más profundo al borde.
  float core = exp(-q2 * 2.2);
  vec3 body = mix(uNight, uColor, core * (0.2 + 0.35 * uCore));
  color = paint(color, body, 0.94 * inside);

  // 3. Plasma trasero y nubes de gas (profundidad).
  float backLight = (back.x * 0.5 + back.y * 0.12) * uEnergy;
  color = paint(color, uColor, backLight * (1.0 - limb * 0.7) * inside);
  float clouds = front.z * (0.25 + 0.75 * core) * uEnergy;
  color = paint(color, uColor, clouds * 0.5 * inside);
  color = paint(color, uBright, clouds * clouds * 0.3 * inside);

  // 4. Núcleo.
  color = paint(color, uBright, core * core * core * 0.6 * uCore * inside);

  // 5. Plasma delantero.
  color = paint(color, uColor, front.y * 0.4 * uEnergy * inside);
  color = paint(color, uBright, front.x * uEnergy * inside);

  // Reflejo suave arriba a la izquierda: se lee como una esfera.
  vec2 shine = (q - vec2(-0.36, 0.44)) * vec2(1.0, 1.5);
  float gloss = pow(1.0 - smoothstep(0.0, 0.5, length(shine)), 2.0);
  color = paint(color, uBright, gloss * 0.22 * inside);

  // 6. Membrana: el borde brilla y la energía corre por él.
  float flow = 0.5 + 0.5 * snoise(vec3(dir * 2.0, uTime * 0.6));
  float line = 1.0 - smoothstep(0.0, aa + 0.008, abs(sd));
  color = paint(color, uColor, rim * 0.7 * inside);
  color = paint(color, uBright, (rim * 0.5 * inside + line * 0.55) * flow * uEnergy);

  // Un grano invisible rompe las bandas de los degradados suaves.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  color.a = clamp(color.a + (grain - 0.5) / 255.0, 0.0, 1.0);

  gl_FragColor = vec4(color.rgb / max(color.a, 1e-4), color.a);
  #include <colorspace_fragment>
}
`
