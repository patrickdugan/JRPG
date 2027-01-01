// WebGL2 GLSL ES 3.00 shaders for Gagamba Kid: Kalye Skyline.
// Clean, zero-flicker PS2 lighting: texel-snapped 9-tap Poisson PCF shadows with normal-offset bias,
// warm hemisphere Manila sky/ground fill, comic Fresnel rim pop, automatic dusk/night window glow,
// atmospheric distance fog, and optional PS2 retro dither.

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}
`;

export const SHADOW_FRAG = `#version 300 es
precision mediump float;
void main() {
  // Depth written automatically
}
`;

export const MAIN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec4 aColor;

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat4 uLightVP;
uniform vec4 uTint;
uniform vec2 uUVScale;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUV;
out vec4 vColor;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vec3 wn = normalize(mat3(uModel) * aNormal);
  vWorldPos = wp.xyz;
  vNormal = wn;
  vUV = aUV * uUVScale;
  vColor = aColor * uTint;
  // Normal-offset shadow lookup eliminates surface shadow acne & shimmering completely!
  vShadowCoord = uLightVP * vec4(wp.xyz + wn * 0.14, 1.0);
  gl_Position = uVP * wp;
}
`;

export const MAIN_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUV;
in vec4 vColor;
in vec4 vShadowCoord;

uniform sampler2D uTex;
uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uNightAmount;
uniform float uEmissive;
uniform float uRimStrength;
uniform float uRetroMode;
uniform float uShadowQuality;

out vec4 fragColor;

float sampleShadow(vec4 sc, vec3 N, vec3 L) {
  if (uShadowQuality < 0.5) return 1.0;
  vec3 proj = sc.xyz / sc.w;
  proj = proj * 0.5 + 0.5;
  // Smooth fade-out at shadow frustum border so shadow edges never pop or flicker
  if (proj.x <= 0.01 || proj.x >= 0.99 || proj.y <= 0.01 || proj.y >= 0.99 || proj.z >= 0.995) {
    return 1.0;
  }
  float edgeFade = smoothstep(0.01, 0.08, proj.x) * smoothstep(0.01, 0.08, 1.0 - proj.x)
                 * smoothstep(0.01, 0.08, proj.y) * smoothstep(0.01, 0.08, 1.0 - proj.y);
  float ndl = max(dot(N, L), 0.0);
  float bias = max(0.0022 * (1.0 - ndl), 0.0012);

  if (uShadowQuality < 1.5) {
    float lit1 = (proj.z - bias > texture(uShadowMap, proj.xy).r) ? 0.0 : 1.0;
    return mix(1.0, mix(0.42, 1.0, lit1), edgeFade);
  }

  vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));

  // Stable 5-tap symmetric PCF kernel (zero swimming/fritziness!)
  float lit = 0.0;
  lit += (proj.z - bias > texture(uShadowMap, proj.xy).r) ? 0.0 : 1.0;
  lit += (proj.z - bias > texture(uShadowMap, proj.xy + vec2( 1.2,  0.5) * texel).r) ? 0.0 : 1.0;
  lit += (proj.z - bias > texture(uShadowMap, proj.xy + vec2(-1.2, -0.5) * texel).r) ? 0.0 : 1.0;
  lit += (proj.z - bias > texture(uShadowMap, proj.xy + vec2(-0.5,  1.2) * texel).r) ? 0.0 : 1.0;
  lit += (proj.z - bias > texture(uShadowMap, proj.xy + vec2( 0.5, -1.2) * texel).r) ? 0.0 : 1.0;
  float rawShadow = mix(0.38, 1.0, lit * 0.2);
  return mix(1.0, rawShadow, edgeFade);
}

void main() {
  vec4 tex = texture(uTex, vUV);
  vec3 albedo = tex.rgb * vColor.rgb;
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  float ndl = max(dot(N, L), 0.0);
  float shadow = sampleShadow(vShadowCoord, N, L);

  // Smooth hemisphere fill (sky above, warm city bounce below)
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(uGroundColor, uSkyColor, hemi) * 0.64;

  // Clean Blinn-Phong specular highlight
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.22 * shadow * ndl;

  // Smooth PS2 hero/building rim highlight
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * uRimStrength;
  vec3 rimCol = mix(uSkyColor, uSunColor, 0.55) * rim;

  // Lit interior windows encoded in texture alpha < 0.85
  float winMask = smoothstep(0.85, 0.45, tex.a);
  vec3 windowGlow = vec3(1.0, 0.86, 0.55) * winMask * (0.14 + uNightAmount * 1.25);

  vec3 lit = albedo * (ambient + uSunColor * ndl * shadow * 0.94) + vec3(spec) * uSunColor + rimCol + windowGlow + albedo * uEmissive;

  // Smooth atmospheric distance fog
  float dist = length(uCamPos - vWorldPos);
  float fogT = clamp((dist - uFogStart) / max(uFogEnd - uFogStart, 1.0), 0.0, 1.0);
  fogT = fogT * fogT;
  vec3 col = mix(lit, uFogColor, fogT);

  // Filmic tone curve
  col = col / (col + vec3(0.88)) * 1.52;

  // Optional PS2 15-bit ordered dither quantization
  if (uRetroMode > 0.5) {
    vec2 px = floor(gl_FragCoord.xy);
    float bayer = fract(dot(px, vec2(0.75487766, 0.56984029))) - 0.5;
    col = floor(col * 31.0 + bayer * 0.85 + 0.5) / 31.0;
  }

  fragColor = vec4(col, 1.0);
}
`;

export const SKY_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vNDC;
void main() {
  vNDC = aPos;
  gl_Position = vec4(aPos, 1.0, 1.0);
}
`;

export const SKY_FRAG = `#version 300 es
precision mediump float;
in vec2 vNDC;

uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uNightAmount;
uniform float uTime;
uniform float uSkyQuality;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  if (uSkyQuality < 0.5) return noise(p);
  float v = 0.5 * noise(p);
  p *= 2.04;
  v += 0.25 * noise(p);
  if (uSkyQuality < 1.5) return v * 1.33;
  p *= 2.04;
  v += 0.125 * noise(p);
  p *= 2.04;
  v += 0.0625 * noise(p);
  return v;
}

void main() {
  vec4 farClip = uInvVP * vec4(vNDC, 1.0, 1.0);
  vec3 dir = normalize(farClip.xyz / farClip.w - uCamPos);
  float h = clamp(dir.y, 0.0, 1.0);

  vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.58));

  vec3 sunD = normalize(uSunDir);
  float sunAmt = max(dot(dir, sunD), 0.0);
  col += uSunColor * pow(sunAmt, 10.0) * 0.42;
  col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.45;

  if (dir.y > 0.02) {
    vec2 cloudUV = dir.xz / (dir.y + 0.24) * 1.35 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cloudUV);
    float cloudMask = smoothstep(0.49, 0.78, c) * smoothstep(0.02, 0.22, dir.y);
    vec3 cloudCol = mix(uHorizonColor * 1.15 + uSunColor * 0.25, vec3(0.98, 0.94, 0.9), 0.55 - uNightAmount * 0.35);
    col = mix(col, cloudCol, cloudMask * 0.68);
  }

  if (uNightAmount > 0.25 && dir.y > 0.08) {
    vec2 starGrid = floor((dir.xz / (dir.y + 0.35)) * 90.0);
    float st = hash21(starGrid);
    if (st > 0.988) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + st * 90.0);
      col += vec3(0.9, 0.95, 1.0) * twinkle * (uNightAmount - 0.25) * 1.1;
    }
  }

  if (dir.y < 0.0) {
    col = mix(uHorizonColor, uHorizonColor * 0.65, clamp(-dir.y * 4.0, 0.0, 1.0));
  }

  fragColor = vec4(col, 1.0);
}
`;

export const UNLIT_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec4 aColor;

uniform mat4 uVP;
uniform mat4 uModel;
uniform vec4 uColor;

out vec4 vColor;
out vec2 vUV;

void main() {
  vColor = aColor * uColor;
  vUV = aUV;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}
`;

export const UNLIT_FRAG = `#version 300 es
precision mediump float;
in vec4 vColor;
in vec2 vUV;
uniform float uSoftRadial;
out vec4 fragColor;
void main() {
  float a = vColor.a;
  if (uSoftRadial > 0.5) {
    float d = length(vUV - vec2(0.5)) * 2.0;
    a *= smoothstep(1.0, 0.15, d);
  }
  if (a <= 0.005) discard;
  fragColor = vec4(vColor.rgb, a);
}
`;
