export const VERTEX_SHADER_LIGHT_SINGLE = `#version 300 es
precision highp float;
precision highp int;

#define MAX_POINT_LIGHTS 8

in vec3 position;
in vec4 color;
in vec3 normal;
in float aEmissive;

uniform mat4 projection;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
uniform mat4 lightMatrix;

uniform vec3 lightDir1;
uniform vec3 viewPos;

uniform vec3 ambientColor;
uniform vec3 lightColor;

uniform float ambientStrength;
uniform float diffuseStrength;
uniform float specularStrength;
uniform float shininess;

uniform int uPointLightCount;
uniform vec3 uPointLightPositions[MAX_POINT_LIGHTS];
uniform vec3 uPointLightColors[MAX_POINT_LIGHTS];
uniform vec3 uPointLightParams[MAX_POINT_LIGHTS];

uniform float camPosZ;
uniform float tileScale;

uniform int isCell;
uniform float uPerPixelLighting;

out vec4 vBaseColor;
out vec3 vNormView;
out vec3 vFragPosView;
out vec3 vLightDirView;
out vec4 vFragPosLightSpace;
out vec3 vAmbientAndDirColor;
out vec3 vPointLightColor;
out float vEmissive;
out vec3 vWorldPos;
out vec3 vWorldNorm;

void main(){
    vEmissive = aEmissive;
    vec4 worldPos4 = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos4.xyz;
    vWorldNorm = mat3(modelMatrix) * normal;
    vec3 norm = mat3(viewMatrix * modelMatrix) * normal;
    vec3 light1 = mat3(viewMatrix) * lightDir1;
    vec3 fragPosView = vec3(viewMatrix * worldPos4);

    vec3 baseColor = color.rgb;

    if(isCell == 1){
        float depth = camPosZ / tileScale / 2.0;
        float modDepth = mod(depth, 600.0);

        vec3 green = vec3(0.0, 0.6, 0.0);
        vec3 white = vec3(0.9);
        vec3 brown = vec3(0.55, 0.27, 0.07);

        float segmentSize = 200.0;
        float range = 20.0;

        vec3 c1, c2;
        if(modDepth < segmentSize){
            c1 = white; c2 = brown;
        } else if(modDepth < segmentSize * 2.0){
            c1 = brown; c2 = green;
        } else {
            c1 = green; c2 = white;
        }

        float local = mod(modDepth, segmentSize);
        float t = clamp((local - (segmentSize - range)) / range, 0.0, 1.0);
        baseColor = mix(c1, c2, t);

        float h = position.y / 2.0;
        h = clamp(h, 0.0, 1.0);
        h = pow(h, 2.0);
        float invH = h - 1.0;
        baseColor = mix(baseColor * 0.85, baseColor, invH);
    }

    vBaseColor = vec4(baseColor, color.a);
    vNormView = norm;
    vFragPosView = fragPosView;
    vLightDirView = light1;

    if (uPerPixelLighting < 0.5) {
        vec3 nNorm = normalize(norm);
        vec3 nLight1 = normalize(light1);
        vec3 viewDir = normalize(viewPos - fragPosView);
        float safeShininess = max(shininess, 1.0);

        float diff = max(dot(nNorm, nLight1), 0.0);
        float spec = pow(max(dot(nNorm, normalize(nLight1 + viewDir)), 0.0), safeShininess);

        vec3 ambient  = ambientColor * ambientStrength;
        vec3 diffuse  = lightColor * diff * diffuseStrength;
        vec3 specular = lightColor * spec * specularStrength;
        vAmbientAndDirColor = ambient + diffuse + specular;

        vec3 pointAccum = vec3(0.0);
        for (int i = 0; i < MAX_POINT_LIGHTS; i++) {
            if (i >= uPointLightCount) break;
            vec3 toLight = uPointLightPositions[i] - fragPosView;
            float dist = length(toLight);
            vec3 pDir = dist > 0.0001 ? (toLight / dist) : vec3(0.0, 1.0, 0.0);
            float intensity = uPointLightParams[i].x;
            float range = uPointLightParams[i].y;
            float decay = max(uPointLightParams[i].z, 0.01);

            float atten = 1.0;
            if (range > 0.0) {
                atten = pow(clamp(1.0 - dist / range, 0.0, 1.0), decay);
            } else {
                atten = 1.0 / (1.0 + 0.04 * dist + 0.01 * pow(dist, decay));
            }

            float pDiff = max(dot(nNorm, pDir), 0.0);
            float pSpec = pow(max(dot(nNorm, normalize(pDir + viewDir)), 0.0), safeShininess);
            vec3 pCol = uPointLightColors[i] * intensity * atten;
            pointAccum += pCol * (pDiff * diffuseStrength + pSpec * specularStrength);
        }
        vPointLightColor = pointAccum;
    } else {
        vAmbientAndDirColor = vec3(0.0);
        vPointLightColor = vec3(0.0);
    }

    vFragPosLightSpace = lightMatrix * modelMatrix * vec4(position, 1.0);
    gl_Position = projection * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;
precision highp int;

#define MAX_POINT_LIGHTS 8

in vec4 vBaseColor;
in vec3 vNormView;
in vec3 vFragPosView;
in vec3 vLightDirView;
in vec4 vFragPosLightSpace;
in vec3 vAmbientAndDirColor;
in vec3 vPointLightColor;
in float vEmissive;
in vec3 vWorldPos;
in vec3 vWorldNorm;

uniform sampler2D shadowMap;
uniform vec3 lightDir1;
uniform vec3 viewPos;
uniform vec3 uCameraPos;
uniform vec3 ambientColor;
uniform vec3 lightColor;
uniform float ambientStrength;
uniform float diffuseStrength;
uniform float specularStrength;
uniform float shininess;
uniform float uMetallic;
uniform float uRoughness;

uniform int uPointLightCount;
uniform vec3 uPointLightPositions[MAX_POINT_LIGHTS];
uniform vec3 uPointLightColors[MAX_POINT_LIGHTS];
uniform vec3 uPointLightParams[MAX_POINT_LIGHTS];
uniform vec3 uEmissive;
uniform float uEmissiveIntensity;
uniform float uGlowBoost;

uniform float uDotStep;
uniform float uDotRadius;
uniform float uUseDots;
uniform float uShadowMapSize;
uniform float uUseShadows;
uniform float uPerPixelLighting;

out vec4 fragColor;

vec3 sampleStudioEnv(vec3 dir, vec3 sunDir, float rough) {
  float y = clamp(dir.y, -1.0, 1.0);
  vec3 groundCol = vec3(0.05, 0.07, 0.10);
  vec3 horizonCol = vec3(0.28, 0.34, 0.44);
  vec3 midSkyCol = vec3(0.46, 0.62, 0.84);
  vec3 zenithCol = vec3(0.92, 0.96, 1.00);

  vec3 env = y < 0.0
    ? mix(horizonCol, groundCol, pow(-y, 0.55))
    : mix(horizonCol, mix(midSkyCol, zenithCol, pow(y, 0.75)), smoothstep(0.0, 0.9, y));

  float horizonBand = exp(-abs(y) * mix(11.0, 3.5, rough));
  env += vec3(0.34, 0.40, 0.50) * horizonBand * (1.0 - rough * 0.55);

  float sunSpec = pow(max(dot(dir, sunDir), 0.0), mix(56.0, 6.0, rough));
  env += lightColor * sunSpec * mix(1.45, 0.45, rough);

  vec3 rimDir = normalize(vec3(-sunDir.x - 0.35, 0.55, -sunDir.z));
  float rimSpec = pow(max(dot(dir, rimDir), 0.0), mix(24.0, 4.0, rough));
  env += vec3(0.55, 0.78, 1.0) * rimSpec * mix(0.85, 0.30, rough);

  return env;
}

float calculateShadow() {
  if (uUseShadows < 0.5) {
    return 0.0;
  }

  vec3 projCoords = vFragPosLightSpace.xyz / vFragPosLightSpace.w;
  projCoords = projCoords * 0.5 + 0.5;

  if (projCoords.z > 1.0 || projCoords.x < 0.0 || projCoords.x > 1.0 || projCoords.y < 0.0 || projCoords.y > 1.0)
    return 0.0;

  float currentDepth = projCoords.z;
  float bias = 0.02;
  float shadow = 0.0;
  float texelSize = 1.0 / max(uShadowMapSize, 1.0);

  for (int x = -1; x <= 0; x++) {
    for (int y = -1; y <= 0; y++) {
      float pcfDepth = texture(shadowMap, projCoords.xy + vec2(x, y) * texelSize).r;
      shadow += currentDepth - bias > pcfDepth ? 0.3 : 0.0;
    }
  }
  shadow /= 4.0;
  return shadow;
}

void main() {
  if (uUseDots > 0.5) {
    float stepY = uDotStep;
    float stepX = stepY * 2.0;

    float row = floor(gl_FragCoord.y / stepY);
    float cy = (row + 0.5) * stepY;
    float xOffset = mod(row, 2.0) * stepY;
    float col = floor((gl_FragCoord.x - xOffset) / stepX);
    float cx = xOffset + (col + 0.5) * stepX;

    vec2 d = gl_FragCoord.xy - vec2(cx, cy);
    if (dot(d, d) > uDotRadius * uDotRadius) {
      discard;
    }
  }

  vec3 dirAndAmbient = vAmbientAndDirColor;
  vec3 pointAccum = vPointLightColor;

  if (uPerPixelLighting > 0.5) {
    vec3 norm = normalize(vNormView);
    vec3 light1 = normalize(vLightDirView);
    vec3 viewDir = normalize(viewPos - vFragPosView);
    float safeShininess = max(shininess, 1.0);

    float diff = max(dot(norm, light1), 0.0);
    float spec = pow(max(dot(norm, normalize(light1 + viewDir)), 0.0), safeShininess);

    vec3 ambient  = ambientColor * ambientStrength;
    vec3 diffuse  = lightColor * diff * diffuseStrength;
    vec3 specular = lightColor * spec * specularStrength;
    dirAndAmbient = ambient + diffuse + specular;

    pointAccum = vec3(0.0);
    for (int i = 0; i < MAX_POINT_LIGHTS; i++) {
      if (i >= uPointLightCount) break;
      vec3 toLight = uPointLightPositions[i] - vFragPosView;
      float dist = length(toLight);
      vec3 pDir = dist > 0.0001 ? (toLight / dist) : vec3(0.0, 1.0, 0.0);
      float intensity = uPointLightParams[i].x;
      float range = uPointLightParams[i].y;
      float decay = max(uPointLightParams[i].z, 0.01);

      float atten = 1.0;
      if (range > 0.0) {
        atten = pow(clamp(1.0 - dist / range, 0.0, 1.0), decay);
      } else {
        atten = 1.0 / (1.0 + 0.04 * dist + 0.01 * pow(dist, decay));
      }

      float pDiff = max(dot(norm, pDir), 0.0);
      float pSpec = pow(max(dot(norm, normalize(pDir + viewDir)), 0.0), safeShininess);
      vec3 pCol = uPointLightColors[i] * intensity * atten;
      pointAccum += pCol * (pDiff * diffuseStrength + pSpec * specularStrength);
    }
  }

  float shadow = calculateShadow();
  vec3 emissiveContrib = uEmissive * uEmissiveIntensity * vEmissive;
  if (uGlowBoost > 0.0) {
    float peak = max(max(emissiveContrib.r, emissiveContrib.g), emissiveContrib.b);
    vec3 coreTint = mix(emissiveContrib, vec3(peak), clamp(uGlowBoost * 0.22, 0.0, 0.45));
    emissiveContrib = mix(emissiveContrib, coreTint, clamp(vEmissive, 0.0, 1.0));
    pointAccum *= (1.0 + uGlowBoost * 0.35);
  }

  vec3 litBase = dirAndAmbient * (1.0 - shadow) * vBaseColor.rgb
               + pointAccum * vBaseColor.rgb;

  if (uMetallic > 0.01) {
    vec3 wN = normalize(vWorldNorm);
    vec3 wV = normalize(uCameraPos - vWorldPos);
    vec3 wR = reflect(-wV, wN);
    vec3 wSun = normalize(lightDir1);
    float NdotV = max(dot(wN, wV), 0.0);
    float rough = clamp(uRoughness, 0.06, 0.98);

    vec3 F0 = mix(vec3(0.04), vBaseColor.rgb, uMetallic);
    vec3 fresnel = F0 + (1.0 - F0) * pow(1.0 - NdotV, 5.0);
    vec3 envCol = sampleStudioEnv(wR, wSun, rough);

    vec3 wH = normalize(wSun + wV);
    float metalSpec = pow(max(dot(wN, wH), 0.0), mix(64.0, 8.0, rough)) * (1.0 - shadow * 0.7);

    vec3 metalColor = litBase * (1.0 - uMetallic * 0.72)
                    + envCol * fresnel * (1.0 - shadow * 0.35) * uMetallic * 1.15
                    + lightColor * vBaseColor.rgb * metalSpec * (0.65 * uMetallic);

    metalColor = metalColor / (metalColor + vec3(0.32)) * 1.32;
    litBase = mix(litBase, metalColor, uMetallic);
  }

  vec3 finalColor = litBase + emissiveContrib;
  fragColor = vec4(finalColor, vBaseColor.a);
}
`;

export const SHADOW_VERTEX_SHADER = `#version 300 es
in vec3 position;
uniform mat4 lightMatrix;
uniform mat4 modelMatrix;
void main() {
  gl_Position = lightMatrix * modelMatrix * vec4(position, 1.0);
}`;

export const SHADOW_FRAGMENT_SHADER = `#version 300 es
precision highp float;
void main() {
}`;

export const BG_DOT_VERTEX_SHADER = `#version 300 es
precision highp float;
void main() {
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const BG_DOT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDotStep;
uniform float uDotSize;
uniform vec3 uColorTop;
uniform vec3 uColorBottom;

out vec4 fragColor;

void main() {
  float stepY = max(2.0, uDotStep * 2.0);
  float stepX = stepY * 2.0;

  float row = floor(gl_FragCoord.y / stepY);
  float cy = (row + 0.5) * stepY;
  float xOffset = mod(row, 2.0) * stepY;
  float col = floor((gl_FragCoord.x - xOffset) / stepX);
  float cx = xOffset + (col + 0.5) * stepX;

  vec2 d = abs(gl_FragCoord.xy - vec2(cx, cy));
  float halfDot = max(0.5, uDotSize * 0.55);
  if (d.x > halfDot || d.y > halfDot) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float ny = gl_FragCoord.y / uResolution.y;
  float t = clamp((ny - 0.63) / 0.03, 0.0, 1.0);
  vec3 skyGround = mix(uColorBottom, uColorTop, t) * 0.7;
  fragColor = vec4(skyGround, 1.0);
}
`;
