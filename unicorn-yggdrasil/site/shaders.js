// Photorealistic GLSL 300 es Shader Suite for Yggdrasil Micro-Voxel Unicorn Forest
// Features: Rayleigh/Mie Sky + Aurora, 2048px 16-tap PCF Soft Shadows, Micro-Voxel PBR + Bevels,
// Backlit Subsurface Scattering, 16 Dynamic Point Lights, Gerstner Rainbow Ocean & Rainbow Waves,
// Volumetric Crepuscular God-Rays, Multi-Pass HDR Bloom, and ACES Filmic Tone Mapping.

export const SKY_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vUv = pos[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(pos[gl_VertexID], 0.9999, 1.0);
}
`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamFwd;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform float uTime;
uniform float uNight;
uniform float uSurgeStrength;
uniform float uStormIntensity;
uniform float uLightningFlash;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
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
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.03 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

vec3 rainbow(float t) {
  return clamp(0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))), 0.0, 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfFov) + uCamUp * (ndc.y * uTanHalfFov));

  float h = clamp(dir.y, 0.0, 1.0);
  // Physical Rayleigh horizon-to-zenith gradient
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(h, 0.52));

  // Mie forward-scattering solar corona & luminous atmospheric glow (muted under storm overcast)
  float clearSky = 1.0 - uStormIntensity * 0.72;
  float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
  float mieGlow = pow(sunCos, 6.0) * 0.42 + pow(sunCos, 42.0) * 0.95;
  float sunDisc = smoothstep(0.9986, 0.9994, sunCos);
  sky += uSunColor * mieGlow * (1.0 - uNight * 0.55) * clearSky;
  sky += uSunColor * sunDisc * (6.0 - uNight * 3.5) * clearSky;

  // Subtle iridescent rainbow-prism atmospheric halo during Rainbow Wave surges or near sun!
  float haloRing = exp(-pow((sunCos - 0.92) * 18.0, 2.0)) * (0.20 + uSurgeStrength * 0.35);
  sky += rainbow(dir.x * 1.4 + dir.y * 2.1 + uTime * 0.08) * haloRing * (1.0 - uNight * 0.4) * (0.35 + 0.65 * clearSky);

  // Drifting sunlit volumetric-feel high clouds + brooding electric storm cloud deck!
  if (dir.y > 0.02) {
    float windSpd = 1.0 + uStormIntensity * 3.2;
    vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.15 + vec2(uTime * 0.012 * windSpd, uTime * 0.006 * windSpd);
    float c = fbm(cloudUv * (1.6 + uStormIntensity * 0.55));
    float cLo = mix(0.50, 0.26, uStormIntensity);
    float cHi = mix(0.80, 0.64, uStormIntensity);
    float cMask = smoothstep(cLo, cHi, c) * smoothstep(0.02, 0.22, dir.y) * smoothstep(0.98, 0.28, dir.y);
    vec3 cloudLit = mix(uSkyHorizon * 1.15, uSunColor * 1.35, pow(sunCos, 3.0) * 0.75 + 0.25);
    vec3 cloudShade = mix(uSkyZenith * 0.75, uSkyHorizon * 0.85, 0.5);
    vec3 stormCloudCol = mix(vec3(0.08, 0.10, 0.18), vec3(0.24, 0.28, 0.42), smoothstep(cLo, cHi, c));
    stormCloudCol += rainbow(cloudUv.x * 0.35 + uTime * 0.12) * 0.14 * uStormIntensity;
    vec3 cloudCol = mix(mix(cloudShade, cloudLit, smoothstep(0.48, 0.78, c)), stormCloudCol, uStormIntensity * 0.85);
    // Electric lightning sheet illuminating thunderheads from inside!
    cloudCol += vec3(0.85, 0.92, 1.35) * uLightningFlash * (1.1 + 1.4 * smoothstep(cLo, cHi, c));
    float cloudOpacity = mix(0.58 * (1.0 - uNight * 0.65), 0.92, uStormIntensity);
    sky = mix(sky, cloudCol, cMask * cloudOpacity);
  }

  // Dramatic sky lightning bolt flash during Electric Rainbow Storms!
  if (uLightningFlash > 0.02 && dir.y > 0.04) {
    float boltX = sin(dir.y * 28.0 + floor(uTime * 3.0) * 4.7) * 0.035 + sin(dir.y * 74.0) * 0.012;
    float boltCenter = sin(floor(uTime * 1.7) * 19.3) * 0.55;
    float bolt = exp(-abs(dir.x - boltCenter - boltX) * 65.0) * smoothstep(0.04, 0.14, dir.y) * smoothstep(0.85, 0.45, dir.y);
    sky += mix(vec3(0.85, 0.94, 1.4), rainbow(dir.y * 2.2 + uTime), 0.32) * bolt * uLightningFlash * 4.5;
    sky += vec3(0.28, 0.34, 0.52) * uLightningFlash * 0.65;
  }

  // Shimmering Aurora Borealis ribbons & starfield arching above Yggdrasil at twilight/night!
  float auroraVis = clamp(uNight * 1.25 + 0.18 + uSurgeStrength * 0.25, 0.0, 1.0);
  if (dir.y > 0.02 && auroraVis > 0.05) {
    vec2 aUv = dir.xz / (dir.y + 0.34);
    float w1 = sin(aUv.x * 2.1 + uTime * 0.35 + fbm(aUv * 1.3 + uTime * 0.05) * 3.8);
    float w2 = sin(aUv.x * 3.4 - aUv.y * 1.2 - uTime * 0.28 + fbm(aUv * 1.8) * 3.2);
    float curtain = (exp(-abs(w1) * 3.8) + 0.65 * exp(-abs(w2) * 4.2))
      * smoothstep(0.02, 0.18, dir.y) * smoothstep(0.92, 0.32, dir.y);
    vec3 auroraCol = mix(vec3(0.16, 1.0, 0.76), vec3(0.76, 0.36, 1.0), 0.5 + 0.5 * sin(aUv.y * 2.2 - uTime * 0.25));
    auroraCol = mix(auroraCol, rainbow(aUv.x * 0.30 + uTime * 0.06), 0.38 + uSurgeStrength * 0.42);
    sky += auroraCol * curtain * auroraVis * (0.55 + uNight * 1.55);
  }

  if (uNight > 0.12 && dir.y > 0.04) {
    vec2 starCell = floor(dir.xz / (dir.y + 0.3) * 180.0);
    float st = hash21(starCell);
    if (st > 0.992) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 3.2 + st * 90.0);
      sky += vec3(0.88, 0.94, 1.0) * twinkle * uNight * smoothstep(0.04, 0.25, dir.y) * 1.8;
    }
  }

  fragColor = vec4(sky, 1.0);
}
`;

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColorAo;
layout(location = 2) in vec4 aNormMat;
layout(location = 3) in vec4 aProps;

uniform mat4 uLightVP;
uniform mat4 uModel;
uniform float uTime;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float sway = aProps.y;
  if (sway > 0.01) {
    float ph = wp.x * 0.65 + wp.z * 0.55 + wp.y * 0.25 + uTime * 1.9;
    wp.x += sin(ph) * 0.055 * sway;
    wp.z += cos(ph * 0.87) * 0.045 * sway;
  }
  gl_Position = uLightVP * wp;
}
`;

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

export const OCCLUSION_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColorAo;
layout(location = 2) in vec4 aNormMat;
layout(location = 3) in vec4 aProps;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float sway = aProps.y;
  if (sway > 0.01) {
    float ph = wp.x * 0.65 + wp.z * 0.55 + wp.y * 0.25 + uTime * 1.9;
    wp.x += sin(ph) * 0.055 * sway;
    wp.z += cos(ph * 0.87) * 0.045 * sway;
  }
  gl_Position = uViewProj * wp;
}
`;

export const OCCLUSION_FS = `#version 300 es
precision highp float;
out vec4 fragColor;
void main() {
  // Solid micro-voxels occlude volumetric crepuscular sun shafts
  fragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`;

export const VOXEL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColorAo; // rgb, ao
layout(location = 2) in vec4 aNormMat; // normalId (0..5/255), roughness, metallic, emissive (0..3)
layout(location = 3) in vec4 aProps;   // sss, sway, rainbow, flags

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat4 uLightVP;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec3 vColor;
out float vAo;
out float vRoughness;
out float vMetallic;
out float vEmissive;
out float vSss;
out float vRainbow;
out float vFlags;
out vec4 vShadowCoord;

vec3 decodeNormal(float idByte) {
  int id = int(floor(idByte * 255.0 + 0.5));
  if (id == 0) return vec3( 1.0,  0.0,  0.0);
  if (id == 1) return vec3(-1.0,  0.0,  0.0);
  if (id == 2) return vec3( 0.0,  1.0,  0.0);
  if (id == 3) return vec3( 0.0, -1.0,  0.0);
  if (id == 4) return vec3( 0.0,  0.0,  1.0);
  return vec3( 0.0,  0.0, -1.0);
}

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float sway = aProps.y;
  if (sway > 0.01) {
    float ph = wp.x * 0.65 + wp.z * 0.55 + wp.y * 0.25 + uTime * 1.9;
    wp.x += sin(ph) * 0.055 * sway;
    wp.z += cos(ph * 0.87) * 0.045 * sway;
  }

  vec3 localN = decodeNormal(aNormMat.x);
  mat3 normalMat = mat3(uModel);
  vec3 worldN = normalize(normalMat * localN);

  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vNormal = worldN;
  vColor = aColorAo.rgb;
  vAo = aColorAo.a;
  vRoughness = clamp(aNormMat.y, 0.06, 0.98);
  vMetallic = aNormMat.z;
  vEmissive = aNormMat.w * 3.0;
  vSss = aProps.x;
  vRainbow = aProps.z;
  vFlags = aProps.w * 255.0;
  vShadowCoord = uLightVP * vec4(wp.xyz + worldN * 0.045, 1.0);

  gl_Position = uViewProj * wp;
}
`;

export const VOXEL_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vColor;
in float vAo;
in float vRoughness;
in float vMetallic;
in float vEmissive;
in float vSss;
in float vRainbow;
in float vFlags;
in vec4 vShadowCoord;

out vec4 fragColor;

uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uNight;
uniform float uSeaLevel;
uniform float uSurgeStrength;
uniform float uStormIntensity;
uniform float uLightningFlash;
uniform int uLightCount;
uniform vec4 uLightPosRad[16];
uniform vec4 uLightColInt[16];

const float PI = 3.14159265;

const vec2 POISSON[16] = vec2[](
  vec2(-0.94201624, -0.39906216), vec2( 0.94558609, -0.76890725),
  vec2(-0.09418410, -0.92938870), vec2( 0.34495938,  0.29387760),
  vec2(-0.91588581,  0.45771432), vec2(-0.81544232, -0.87912464),
  vec2(-0.38277543,  0.27676845), vec2( 0.97484398,  0.75648379),
  vec2( 0.44323325, -0.97511554), vec2( 0.53742981, -0.47373420),
  vec2(-0.26496911, -0.41893023), vec2( 0.79197514,  0.19090188),
  vec2(-0.24188840,  0.99706507), vec2(-0.81409955,  0.91437590),
  vec2( 0.19984126,  0.78641367), vec2( 0.14383161, -0.14100790)
);

float hash31(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

vec3 spectral(float t) {
  return clamp(0.52 + 0.48 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))), 0.0, 1.0);
}

float calcShadow(vec4 sc, float ndotl) {
  vec3 proj = sc.xyz / sc.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.999) {
    return 1.0;
  }
  float bias = max(0.00028, 0.00095 * (1.0 - ndotl));
  float texel = 1.0 / 2048.0;
  float rot = hash31(floor(vWorldPos * 14.0)) * 6.28318;
  mat2 rm = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));

  float lit = 0.0;
  for (int i = 0; i < 16; i++) {
    vec2 ofs = (rm * POISSON[i]) * (texel * 1.65);
    float d = texture(uShadowMap, proj.xy + ofs).r;
    lit += (proj.z - bias <= d) ? 1.0 : 0.0;
  }
  return lit / 16.0;
}

float distributionGGX(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d + 0.0001);
}

float geometrySmith(float NdotV, float NdotL, float rough) {
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float gv = NdotV / (NdotV * (1.0 - k) + k);
  float gl = NdotL / (NdotL * (1.0 - k) + k);
  return gv * gl;
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Micro-voxel cell coordinate (0.25m infinite world grid -> 4x4x4 = 1m Minecraft blocks everywhere, 0.056m for entities!)
  int flagBits = int(floor(vFlags + 0.5));
  bool isEntity = (flagBits & 1) != 0;
  bool isFlowWater = (flagBits & 2) != 0;
  vec3 cellPos = isEntity
    ? (vLocalPos / 0.056)
    : (vWorldPos / 0.25);

  vec3 cellId = floor(cellPos - N * 0.02);
  vec3 f = fract(cellPos);

  // Subtle photorealistic chamfered micro-voxel bevel edge shading!
  vec3 an = abs(N);
  vec2 faceUv = (an.y > 0.5) ? f.xz : ((an.x > 0.5) ? f.zy : f.xy);
  vec2 edgeDist = min(faceUv, 1.0 - faceUv);
  float minEdge = min(edgeDist.x, edgeDist.y);
  float bevelShade = smoothstep(0.0, 0.09, minEdge);
  float bevelCatch = (1.0 - bevelShade) * 0.16;

  // Individual micro-voxel organic micro-grain variation (preserves crisp micro-voxel richness across greedy quads!)
  float grain = (hash31(cellId) - 0.5) * (isEntity ? 0.045 : 0.105);
  vec3 albedo = clamp(vColor * (1.0 + grain), 0.0, 1.0);
  float dynEmissive = vEmissive;

  // Animated sparkling flow streaks & concentric ripples on live carved SpringWater & WaterfallFoam!
  if (isFlowWater) {
    float flowWave = sin(vWorldPos.y * 4.8 + uTime * 7.2 + sin(vWorldPos.x * 2.2 + vWorldPos.z * 2.2) * 1.5);
    float poolRip = sin(length(vWorldPos.xz) * 3.4 - uTime * 4.8 + sin(vWorldPos.x * 1.8) * 1.2);
    float foamStreak = smoothstep(0.45, 0.95, 0.5 + 0.5 * mix(flowWave, poolRip, an.y));
    vec3 prismFlow = spectral(vWorldPos.y * 0.14 + (vWorldPos.x + vWorldPos.z) * 0.06 - uTime * 0.35);
    albedo = mix(albedo, mix(vec3(0.92, 0.99, 1.0), prismFlow, 0.45), foamStreak * 0.65);
    dynEmissive += foamStreak * 0.85;
    N = normalize(N + vec3(flowWave * 0.08, 0.0, poolRip * 0.08));
  }

  // Iridescent / Rainbow-tinted materials (Rainbow Sand, Prism Coral, Aurora Leaves, Rainbow Cereal, Prismatic Unicorns!)
  if (vRainbow > 0.01) {
    float viewFres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float specPhase = dot(vWorldPos, vec3(0.045, 0.06, 0.035)) + viewFres * 0.75 + uTime * 0.12 + hash31(cellId) * 0.18;
    vec3 prism = spectral(specPhase);
    albedo = mix(albedo, mix(albedo * 1.15, prism, 0.72), vRainbow * (0.45 + 0.55 * viewFres));
  }

  // Convert sRGB albedo to linear working space
  vec3 baseCol = pow(albedo, vec3(2.2));
  baseCol *= (0.91 + 0.09 * bevelShade);

  vec3 F0 = mix(vec3(0.04), baseCol, vMetallic);
  float effRough = mix(vRoughness, max(0.10, vRoughness * 0.62), uStormIntensity * 0.68);
  float NdotV = max(dot(N, V), 0.001);
  float NdotL = max(dot(N, L), 0.0);

  // 16-tap Soft Shadow Map lookup
  float shadow = calcShadow(vShadowCoord, NdotL);

  // Direct Sun / Moon GGX PBR Lighting
  vec3 H = normalize(V + L);
  float NdotH = max(dot(N, H), 0.0);
  float D = distributionGGX(NdotH, effRough);
  float G = geometrySmith(NdotV, NdotL, effRough);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 spec = (D * G * F) / (4.0 * NdotV * NdotL + 0.001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - vMetallic);

  float sunInt = mix(3.25, 0.72, uNight) * (1.0 - uStormIntensity * 0.42);
  vec3 sunRad = uSunColor * sunInt;
  vec3 direct = (kD * baseCol / PI + spec) * sunRad * NdotL * shadow;

  // Backlit Subsurface Scattering for Yggdrasil canopy leaves, blossoms, unicorn coats/wings, & cereal glaze!
  if (vSss > 0.01) {
    float backLit = pow(clamp(dot(V, -L + N * 0.35), 0.0, 1.0), 3.0);
    float wrap = max(0.0, (dot(N, L) + 0.55) / 1.55);
    direct += baseCol * sunRad * vSss * (backLit * 0.78 * shadow + wrap * 0.18) * (0.45 + 0.55 * vAo);
  }

  // Micro-voxel bevel edge specular catchlight
  direct += uSunColor * bevelCatch * (0.30 + 0.70 * shadow) * (1.0 - effRough * 0.6) * NdotL;

  // Rich Physically-Motivated Hemisphere Sky + Warm Forest Ground Bounce Ambient with Baked 4-Corner Voxel AO!
  float aoCurve = pow(clamp(vAo, 0.35, 1.0), 1.18);
  float skyBlend = N.y * 0.5 + 0.5;
  vec3 groundBounce = mix(vec3(0.09, 0.17, 0.11), vec3(0.20, 0.30, 0.20), 1.0 - uNight);
  vec3 skyAmb = mix(uSkyHorizon * 0.46, uSkyZenith * 0.60, 0.48);
  vec3 ambient = mix(groundBounce, skyAmb, skyBlend) * baseCol * aoCurve * (0.86 - uNight * 0.30);

  // Electric Lightning Flash illumination across the entire micro-voxel archipelago!
  if (uLightningFlash > 0.01) {
    ambient += vec3(0.75, 0.88, 1.25) * baseCol * uLightningFlash * 1.45 * (0.35 + 0.65 * skyBlend) * aoCurve;
  }

  // Subtle sky reflection on smooth / glossy micro-voxels (crystals, meta-metal, rain-slick concrete, hooves, rainbow cereal!)
  vec3 R = reflect(-V, N);
  vec3 envRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 0.6 + 0.3, 0.0, 1.0));
  vec3 F_env = fresnelSchlick(NdotV, F0);
  ambient += envRefl * F_env * (1.0 - effRough) * (1.0 - effRough) * (0.65 + uStormIntensity * 0.35) * aoCurve;

  // Up to 16 Real-Time Dynamic Point Lights (Unicorn horns, Yggdrasil sap veins, shrooms, crystals!)
  vec3 localLights = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uLightPosRad[i].xyz;
    float lRad = uLightPosRad[i].w;
    vec3 toL = lPos - vWorldPos;
    float dist = length(toL);
    if (dist < lRad) {
      vec3 ld = toL / max(dist, 0.001);
      float att = pow(clamp(1.0 - dist / lRad, 0.0, 1.0), 2.0) * uLightColInt[i].w;
      float ndl = max(dot(N, ld), 0.0);
      vec3 lh = normalize(V + ld);
      float sp = pow(max(dot(N, lh), 0.0), mix(64.0, 8.0, vRoughness)) * (1.0 - vRoughness) * 0.45;
      localLights += uLightColInt[i].rgb * (baseCol * ndl + sp) * att * 0.72;
    }
  }

  // Underwater Rainbow Ocean Caustics on submerged coastal micro-voxels!
  if (vWorldPos.y < uSeaLevel + 0.25) {
    float subDepth = clamp((uSeaLevel + 0.25 - vWorldPos.y) * 0.35, 0.0, 1.0);
    float c1 = sin(vWorldPos.x * 2.4 + uTime * 2.2) * cos(vWorldPos.z * 2.3 - uTime * 1.8);
    float c2 = sin((vWorldPos.x - vWorldPos.z) * 1.9 + uTime * 2.7);
    float caust = pow(clamp(0.5 + 0.5 * (c1 * 0.6 + c2 * 0.4), 0.0, 1.0), 4.0);
    vec3 rainbowCaust = spectral(vWorldPos.x * 0.08 + vWorldPos.z * 0.06 + uTime * 0.25);
    localLights += rainbowCaust * caust * subDepth * (0.9 + uSurgeStrength * 0.8);
    baseCol = mix(baseCol, baseCol * vec3(0.55, 0.92, 1.05), subDepth * 0.45);
  }

  // HDR Emissive self-glow (Unicorn horns, Yggdrasil Golden Sap, Shrooms, Crystals, Rainbow Cereal, Live Springs!)
  vec3 emissive = baseCol * dynEmissive * 1.35;

  vec3 color = direct + ambient + localLights + emissive;

  // Photorealistic Aerial Perspective + Distant Horizon Clarity (so Islands & Continent Peaks beckon across the sea!)
  float dist = length(uCamPos - vWorldPos);
  float fogDensity = 0.0038 + uStormIntensity * 0.0028;
  float distFog = 1.0 - exp(-pow(dist * fogDensity, 1.45));
  float heightMist = exp(-max(vWorldPos.y - uSeaLevel, 0.0) * 0.14) * (0.18 + uStormIntensity * 0.16) * smoothstep(24.0, 120.0, dist);
  float fogAmt = clamp(distFog + heightMist, 0.0, 0.88);
  vec3 fogTarget = mix(uFogColor, uSunColor * 1.05, pow(max(dot(-V, L), 0.0), 5.0) * 0.42 * (1.0 - uStormIntensity * 0.6));
  color = mix(color, pow(clamp(fogTarget, 0.0, 1.5), vec3(2.2)), fogAmt);

  fragColor = vec4(color, 1.0);
}
`;

export const OCEAN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aXZ;

uniform mat4 uViewProj;
uniform float uTime;
uniform float uSeaLevel;
uniform float uStormIntensity;
uniform float uSurgeStrength;
uniform float uSurgeRadius;
uniform vec2 uSurgeCenter;
uniform vec2 uOceanOffset;
uniform float uTsunamiStrength;
uniform float uTsunamiPos;
uniform vec2 uTsunamiDir;

out vec3 vWorldPos;
out vec3 vNormal;
out float vWaveCrest;
out float vSurgeMask;
out float vTsunamiMask;

// Matched 100% identically to Rust sample_ocean_height() in src/math.rs — Infinite Seamless Ocean!
float waveHeight(vec2 p, out float surgeOut, out float tsunamiOut) {
  float chop = 1.0 + uStormIntensity * 1.45;
  float spd = 1.0 + uStormIntensity * 0.42;
  float t = uTime * spd;

  float w1 = sin(p.x * 0.12 + p.y * 0.08 + t * 1.35) * 0.28 * chop;
  float w2 = sin(-p.x * 0.07 + p.y * 0.15 + t * 1.72) * 0.20 * chop;
  float w3 = sin(p.x * 0.26 - p.y * 0.22 + t * 2.45) * 0.10 * chop;
  float w4 = sin(p.x * 0.44 + p.y * 0.37 - t * 3.10) * 0.06 * (0.4 + uStormIntensity * 1.4);

  vec2 sd = p - uSurgeCenter;
  float dist = length(sd);
  float ring = sin(dist * 0.20 - t * 1.75) * 0.17 * (1.0 + uStormIntensity * 0.65);

  float surge = 0.0;
  if (uSurgeStrength > 0.001) {
    float delta = dist - uSurgeRadius;
    float env = exp(-(delta * delta) / 56.0);
    float ang = atan(sd.y, sd.x);
    surge = env * uSurgeStrength * 2.25 * (0.78 + 0.22 * sin(ang * 6.0 + uTime * 2.2));
  }

  float tsunami = 0.0;
  float tCrest = 0.0;
  if (uTsunamiStrength > 0.001) {
    float proj = p.x * uTsunamiDir.x + p.y * uTsunamiDir.y;
    float perp = -p.x * uTsunamiDir.y + p.y * uTsunamiDir.x;
    float curve = sin(perp * 0.045 + uTime * 0.6) * 3.5;
    float delta = proj - (uTsunamiPos + curve);
    float crest = exp(-(delta * delta) / 82.0) * 6.8;
    float trough = exp(-((delta - 12.5) * (delta - 12.5)) / 70.0) * 1.45;
    tsunami = (crest - trough) * uTsunamiStrength;
    tCrest = crest * uTsunamiStrength;
  }

  surgeOut = surge;
  tsunamiOut = tCrest;
  return uSeaLevel + w1 + w2 + w3 + w4 + ring + surge + tsunami;
}

void main() {
  vec2 worldXZ = aXZ + uOceanOffset;
  float s0, sx, sz, t0, tx, tz;
  float h0 = waveHeight(worldXZ, s0, t0);
  float eps = 0.45;
  float hx = waveHeight(worldXZ + vec2(eps, 0.0), sx, tx);
  float hz = waveHeight(worldXZ + vec2(0.0, eps), sz, tz);

  vec3 n = normalize(vec3(h0 - hx, eps, h0 - hz));
  vec3 wp = vec3(worldXZ.x, h0, worldXZ.y);

  vWorldPos = wp;
  vNormal = n;
  vWaveCrest = clamp((h0 - uSeaLevel + 0.35) / 1.85, 0.0, 2.2);
  vSurgeMask = clamp(s0 / 1.65, 0.0, 1.35);
  vTsunamiMask = clamp(t0 / 4.2, 0.0, 1.6);

  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const OCEAN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in float vWaveCrest;
in float vSurgeMask;
in float vTsunamiMask;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uNight;
uniform float uSurgeStrength;
uniform float uStormIntensity;
uniform float uLightningFlash;
uniform float uSurgeRadius;
uniform int uRippleCount;
uniform vec4 uRipples[16];

vec3 rainbow(float t) {
  return clamp(0.50 + 0.50 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))), 0.0, 1.0);
}

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Layered animated micro-capillary ripples + storm chop + Magic Turtle / unicorn wake rings!
  float stormScale = 1.0 + uStormIntensity * 1.15;
  float r1 = sin(vWorldPos.x * 1.45 + vWorldPos.z * 0.92 + uTime * 2.8) * 0.045 * stormScale;
  float r2 = cos(vWorldPos.x * 0.88 - vWorldPos.z * 1.72 + uTime * 3.4) * 0.040 * stormScale;
  float r3 = sin((vWorldPos.x + vWorldPos.z) * 2.9 - uTime * 4.1) * 0.024 * stormScale;

  float splashFoam = 0.0;
  vec2 splashGrad = vec2(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uRippleCount) break;
    vec4 rp = uRipples[i];
    vec2 diff = vWorldPos.xz - rp.xy;
    float d = length(diff);
    float ringR = rp.z * 5.4;
    float band = exp(-pow((d - ringR) * 0.70, 2.0));
    float fade = exp(-rp.z * 0.82) * rp.w;
    float osc = sin((d - ringR) * 4.4);
    float amp = band * fade;
    splashFoam += amp * (0.58 + 0.42 * osc);
    if (d > 0.05) {
      splashGrad += (diff / d) * (osc * amp * 0.24);
    }
  }

  vec3 N = normalize(vNormal + vec3(r1 + r3 + splashGrad.x, 0.0, r2 - r3 + splashGrad.y));

  float NdotV = max(dot(N, V), 0.02);
  float fresnel = pow(1.0 - NdotV, 4.2);

  float camDist = length(uCamPos - vWorldPos);
  float distFromHome = length(vWorldPos.xz);
  float swirl = sin(vWorldPos.x * 0.036 + uTime * 0.22) * 0.32 + cos(vWorldPos.z * 0.032 - uTime * 0.18) * 0.28;
  float waveBand = sin(vWorldPos.x * 0.014 - vWorldPos.z * 0.016 + uTime * 0.14) * 1.15;
  float specPhase = waveBand - uTime * 0.16 + swirl + (N.x + N.z) * 0.90 + fresnel * 0.72 + vTsunamiMask * 0.55;
  vec3 prismBand = rainbow(specPhase);
  vec3 deepOcean = mix(vec3(0.03, 0.17, 0.34), vec3(0.02, 0.07, 0.19), max(uNight, uStormIntensity * 0.65));
  vec3 shallowTeal = vec3(0.10, 0.66, 0.78);
  float shoreProx = 1.0 - smoothstep(34.0, 56.0, distFromHome);
  float horizonCalm = smoothstep(320.0, 56.0, camDist);

  // Blend deep jewel ocean -> luminous rainbow wave swells -> towering Mega-Tsunami emerald-rainbow translucent wall!
  vec3 waterBody = mix(deepOcean, shallowTeal, shoreProx * 0.62);
  waterBody = mix(waterBody, vec3(0.06, 0.55, 0.72) + prismBand * 0.45, clamp(vTsunamiMask * 0.65, 0.0, 0.82));
  float rainbowWeight = clamp((0.30 + 0.34 * vWaveCrest + 0.38 * fresnel) * (0.35 + 0.65 * horizonCalm) + vSurgeMask * 0.75 + vTsunamiMask * 0.55, 0.0, 0.96);
  waterBody = mix(waterBody, pow(prismBand, vec3(1.42)) * (0.74 + 0.52 * min(vWaveCrest, 1.5)), rainbowWeight);

  // Reflected sky + solar glitter path + storm lightning flash shimmer!
  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(pow(uSkyHorizon, vec3(2.0)), pow(uSkyZenith, vec3(2.0)), clamp(R.y * 0.8 + 0.15, 0.0, 1.0));
  vec3 H = normalize(V + L);
  float sunGlint = pow(max(dot(N, H), 0.0), 340.0) * 6.5 + pow(max(dot(N, H), 0.0), 36.0) * 0.55;
  vec3 glintCol = mix(uSunColor, prismBand * 1.4, 0.38 + vSurgeMask * 0.45 + vTsunamiMask * 0.3);

  // Sparkling coastal surf foam, open-sea wave whitecaps, Rainbow Surge crest & colossal Mega-Tsunami wall foam!
  float foamNoise = 0.5 + 0.5 * sin(vWorldPos.x * 1.85 + sin(vWorldPos.z * 1.55 + uTime * 2.5) * 2.4);
  float coastalFoam = smoothstep(46.0, 35.5, distFromHome) * smoothstep(0.38, 0.82, foamNoise + sin(distFromHome * 1.3 - uTime * 3.0) * 0.35);
  float stormWhitecap = (0.12 + uStormIntensity * 0.88) * smoothstep(0.62, 1.35, vWaveCrest) * (0.45 + 0.55 * foamNoise);
  float crestFoam = smoothstep(0.42, 1.05, vSurgeMask) * (0.55 + 0.45 * foamNoise);
  float tsunamiFoam = smoothstep(0.45, 1.35, vTsunamiMask) * (0.65 + 0.35 * foamNoise);
  float foam = clamp(coastalFoam * 0.82 + stormWhitecap * 0.85 + crestFoam * 1.15 + tsunamiFoam * 1.35 + splashFoam * 0.95, 0.0, 1.0);
  vec3 foamCol = mix(vec3(0.95, 0.98, 1.0), prismBand * 1.65, 0.40 + vSurgeMask * 0.40 + min(vTsunamiMask, 1.0) * 0.45 + clamp(splashFoam, 0.0, 0.45));

  vec3 col = mix(waterBody, skyRefl, clamp(0.14 + fresnel * 0.72, 0.0, 0.88));
  col += glintCol * sunGlint * (1.0 - uNight * 0.45) * (1.0 - uStormIntensity * 0.45);
  col += vec3(0.70, 0.88, 1.25) * uLightningFlash * (0.45 + 1.35 * fresnel);
  // Luminous emissive lift on surging Rainbow Wave front, towering Mega-Tsunami crest & surf wake ripples!
  col += prismBand * (vSurgeMask * 1.20 + vTsunamiMask * 0.95 + splashFoam * 0.92);
  col = mix(col, foamCol * (1.28 - uNight * 0.32), foam);

  // Horizon aerial fog blend (matches distant island & continent clarity!)
  float fog = clamp(1.0 - exp(-pow(camDist * (0.0038 + uStormIntensity * 0.0026), 1.55)), 0.0, 0.96);
  col = mix(col, pow(clamp(uFogColor, 0.0, 1.5), vec3(2.2)), fog);

  float alpha = clamp(0.78 + (1.0 - shoreProx) * 0.20 + foam * 0.20 + fresnel * 0.18 + vTsunamiMask * 0.22, 0.74, 0.99);
  fragColor = vec4(col, alpha);
}
`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aCubePos;
layout(location = 1) in vec4 aInstPosSize; // xyz, size
layout(location = 2) in vec4 aInstColEmis; // rgb, emissive

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vColor;
out float vEmissive;

void main() {
  float ang = uTime * 2.4 + aInstPosSize.x * 3.1 + aInstPosSize.z * 2.7;
  float c = cos(ang), s = sin(ang);
  vec3 p = aCubePos;
  p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  vec3 wp = aInstPosSize.xyz + p * aInstPosSize.w;

  vColor = aInstColEmis.rgb;
  vEmissive = aInstColEmis.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vEmissive;
out vec4 fragColor;
void main() {
  vec3 lin = pow(clamp(vColor, 0.0, 1.0), vec3(1.8));
  fragColor = vec4(lin * (0.85 + vEmissive * 1.15), 1.0);
}
`;

export const POST_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vUv = pos[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(pos[gl_VertexID], 0.0, 1.0);
}
`;

export const GODRAY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uOcclusionTex;
uniform vec2 uSunScreen;
uniform float uSunVisible;
uniform vec3 uSunColor;
uniform float uNight;

void main() {
  if (uSunVisible < 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 uv = vUv;
  vec2 delta = (uv - uSunScreen) * (1.0 / 42.0) * 0.88;
  float decay = 0.945;
  float illum = 1.0;
  float accum = 0.0;

  for (int i = 0; i < 42; i++) {
    uv -= delta;
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      float s = texture(uOcclusionTex, uv).r;
      accum += s * illum;
    }
    illum *= decay;
  }
  float distFade = exp(-length(vUv - uSunScreen) * 1.15);
  float strength = (accum / 42.0) * distFade * mix(1.05, 0.30, uNight);
  fragColor = vec4(uSunColor * strength, 1.0);
}
`;

export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSceneTex;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(1.12, 2.25, lum);
  fragColor = vec4(c * soft, 1.0);
}
`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDir;

void main() {
  float w[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(uTex, vUv).rgb * w[0];
  for (int i = 1; i < 5; i++) {
    vec2 o = uDir * float(i) * 1.8;
    sum += texture(uTex, vUv + o).rgb * w[i];
    sum += texture(uTex, vUv - o).rgb * w[i];
  }
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform sampler2D uGodRayTex;
uniform float uSurgeStrength;
uniform float uTsunamiStrength;
uniform float uLightningFlash;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  // Subtle prismatic optical dispersion during dramatic Rainbow Wave Surges & Mega-Tsunamis!
  vec2 fromCenter = vUv - 0.5;
  float ca = 0.0012 + uSurgeStrength * 0.0028 + uTsunamiStrength * 0.0024;
  vec3 scene;
  scene.r = texture(uSceneTex, vUv + fromCenter * ca).r;
  scene.g = texture(uSceneTex, vUv).g;
  scene.b = texture(uSceneTex, vUv - fromCenter * ca).b;

  vec3 bloom = texture(uBloomTex, vUv).rgb;
  vec3 rays = texture(uGodRayTex, vUv).rgb;

  vec3 hdr = scene + bloom * (0.34 + uLightningFlash * 0.22) + rays * 0.62;
  vec3 mapped = acesToneMap(hdr * 1.08);

  // Subtle cinematic vignette
  float vig = 1.0 - dot(fromCenter, fromCenter) * 0.42;
  mapped *= clamp(vig, 0.72, 1.0);

  // Linear -> sRGB gamma
  vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(srgb, 1.0);
}
`;
