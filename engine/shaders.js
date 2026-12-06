export const VERTEX_SHADER_LIGHT_SINGLE = `#version 300 es
precision highp float;

in vec3 position;
in vec4 color;
in vec3 normal;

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

uniform float camPosZ;
uniform float tileScale;

uniform int isCell;
uniform float uPerPixelLighting;

out vec4 vColor;
out vec4 vBaseColor;
out vec3 vNormView;
out vec3 vFragPosView;
out vec3 vLightDirView;
out vec4 vFragPosLightSpace;

void main(){
    vec3 norm = mat3(viewMatrix * modelMatrix) * normal;
    vec3 light1 = mat3(viewMatrix) * lightDir1;
    vec3 fragPosView = vec3(viewMatrix * (modelMatrix * vec4(position, 1.0)));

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

        float diff = max(dot(nNorm, nLight1), 0.0);
        float spec = pow(max(dot(nNorm, normalize(nLight1 + viewDir)), 0.0), shininess);

        vec3 ambient  = ambientColor * ambientStrength;
        vec3 diffuse  = lightColor * diff * diffuseStrength;
        vec3 specular = lightColor * spec * specularStrength;
        vec3 lighting = ambient + diffuse + specular;
        vColor = vec4(lighting * baseColor, color.a);
    } else {
        vColor = vBaseColor;
    }

    vFragPosLightSpace = lightMatrix * modelMatrix * vec4(position, 1.0);
    gl_Position = projection * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec4 vColor;
in vec4 vBaseColor;
in vec3 vNormView;
in vec3 vFragPosView;
in vec3 vLightDirView;
in vec4 vFragPosLightSpace;

uniform sampler2D shadowMap;
uniform vec3 viewPos;
uniform vec3 ambientColor;
uniform vec3 lightColor;
uniform float ambientStrength;
uniform float diffuseStrength;
uniform float specularStrength;
uniform float shininess;

uniform float uDotStep;
uniform float uDotRadius;
uniform float uUseDots;
uniform float uShadowMapSize;
uniform float uUseShadows;
uniform float uPerPixelLighting;

out vec4 fragColor;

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

  vec4 litColor = vColor;
  if (uPerPixelLighting > 0.5) {
    vec3 norm = normalize(vNormView);
    vec3 light1 = normalize(vLightDirView);
    vec3 viewDir = normalize(viewPos - vFragPosView);

    float diff = max(dot(norm, light1), 0.0);
    float spec = pow(max(dot(norm, normalize(light1 + viewDir)), 0.0), shininess);

    vec3 ambient  = ambientColor * ambientStrength;
    vec3 diffuse  = lightColor * diff * diffuseStrength;
    vec3 specular = lightColor * spec * specularStrength;
    vec3 lighting = ambient + diffuse + specular;
    litColor = vec4(lighting * vBaseColor.rgb, vBaseColor.a);
  }

  float shadow = calculateShadow();
  vec3 finalColor = litColor.rgb * (1.0 - shadow);
  fragColor = vec4(finalColor, litColor.a);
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
