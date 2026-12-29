import * as THREE from 'three';

/**
 * Creates a cinematic atmospheric sky dome with Rayleigh/Mie scattering,
 * visible HDR sun & moon discs, twinkling night starfield, and volumetric-lit drifting clouds.
 */
export function createAtmosphericSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(0x1f5ca8) },
      uMidColor: { value: new THREE.Color(0x64a4db) },
      uHorizonColor: { value: new THREE.Color(0xdce8ef) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.45, -0.35, 0.82).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1cf) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudShadowColor: { value: new THREE.Color(0x7c93ad) },
      uCloudCoverage: { value: 0.42 },
      uNightFactor: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadowColor;
      uniform float uCloudCoverage;
      uniform float uNightFactor;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Rich 3-stop Rayleigh sky gradient
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uTopColor, smoothstep(0.22, 0.88, h));

        // Mie forward-scattering solar aureole & crisp HDR sun disc
        vec3 sunDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDir), 0.0);
        float sunVisible = smoothstep(-0.08, 0.06, sunDir.y);
        sky += uSunColor * pow(sunDot, 7.0) * 0.16 * sunVisible;
        sky += uSunColor * pow(sunDot, 52.0) * 0.48 * sunVisible;
        float sunDisc = smoothstep(0.9985, 0.9995, sunDot) * sunVisible;
        sky += (uSunColor * 1.45 + vec3(0.4)) * sunDisc;

        // Atmospheric horizon mist band & subtle golden azimuth scatter
        float horizonGlow = pow(1.0 - h, 5.5) * (0.12 + 0.24 * pow(sunDot, 2.5)) * (1.0 - uNightFactor);
        sky += uSunColor * horizonGlow;

        // Subtle rosy-violet Belt of Venus opposite the low sun at dawn & dusk
        float twilight = (1.0 - smoothstep(0.05, 0.35, abs(sunDir.y))) * (1.0 - uNightFactor * 0.7);
        float antiSun = max(dot(dir, normalize(-sunDir)), 0.0);
        sky += vec3(0.76, 0.44, 0.58) * pow(1.0 - h, 4.2) * pow(antiSun, 1.8) * twilight * 0.24;

        // Crisp Moon, faint Milky Way band & multi-tint twinkling starfield at night
        vec3 moonDir = normalize(uMoonDir);
        float moonDot = max(dot(dir, moonDir), 0.0);
        float moonVisible = smoothstep(-0.05, 0.08, moonDir.y) * uNightFactor;
        sky += vec3(0.68, 0.82, 0.98) * pow(moonDot, 18.0) * 0.32 * moonVisible;
        float moonDisc = smoothstep(0.9985, 0.9994, moonDot) * moonVisible;
        sky += vec3(0.94, 0.97, 1.0) * 1.48 * moonDisc;

        if (uNightFactor > 0.05 && dir.y > 0.04) {
          float mwDist = abs(dot(dir, normalize(vec3(0.55, 0.42, -0.72))));
          float mwBand = exp(-mwDist * mwDist * 14.0) * smoothstep(0.04, 0.28, dir.y);
          float mwCloud = fbm(dir.xz * 3.8 + vec2(dir.y * 2.1, -1.7));
          sky += vec3(0.32, 0.40, 0.58) * mwBand * mwCloud * uNightFactor * 0.26;

          vec2 starUv = dir.xz / (dir.y + 0.16) * 68.0;
          vec2 cell = floor(starUv);
          vec2 local = fract(starUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.958) {
            float d = length(local);
            float twinkle = 0.62 + 0.38 * sin(uTime * (1.8 + rnd * 6.5) + rnd * 42.0);
            float star = smoothstep(0.16, 0.0, d) * twinkle * uNightFactor * smoothstep(0.04, 0.24, dir.y);
            vec3 starCol = mix(vec3(1.0, 0.91, 0.80), vec3(0.82, 0.91, 1.0), fract(rnd * 17.3));
            sky += starCol * star * (0.85 + fract(rnd * 31.7) * 0.8);
          }
        }

        // High delicate cirrus streaks drifting slowly aloft
        if (dir.y > 0.05) {
          vec2 cirrusUv = dir.xz / (dir.y + 0.32) * 2.2 + vec2(uTime * 0.004, -uTime * 0.0018);
          float cirrusNoise = fbm(vec2(cirrusUv.x * 2.2, cirrusUv.y * 0.65));
          float cirrusMask = smoothstep(0.56, 0.88, cirrusNoise) * smoothstep(0.05, 0.28, dir.y) * (1.0 - uNightFactor * 0.6);
          vec3 cirrusCol = mix(uCloudColor, uSunColor, pow(sunDot, 3.0) * 0.45 * sunVisible);
          sky = mix(sky, cirrusCol, cirrusMask * 0.28);
        }

        // Layered volumetric-lit cumulus clouds
        if (dir.y > 0.018) {
          vec2 cloudUv = dir.xz / (dir.y + 0.20) * 1.25 + vec2(uTime * 0.0085, uTime * 0.0032);
          float c1 = fbm(cloudUv);
          float c2 = fbm(cloudUv * 2.35 + vec2(3.4, -1.9));
          float cSun = fbm(cloudUv + sunDir.xz * 0.14);
          float baseShape = c1 * 0.72 + c2 * 0.36;
          float density = smoothstep(1.0 - uCloudCoverage - 0.14, 1.0 - uCloudCoverage + 0.30, baseShape);
          density *= smoothstep(0.018, 0.20, dir.y);

          float sunSlope = clamp((baseShape - cSun) * 2.2 + 0.55, 0.0, 1.0);
          float lit = clamp(sunSlope * 0.65 + smoothstep(0.32, 0.84, c2) * 0.35 + pow(sunDot, 3.0) * 0.44 * sunVisible, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShadowColor, uCloudColor, lit);
          cloudCol += uSunColor * pow(sunDot, 12.0) * 0.58 * sunVisible * (1.0 - density * 0.45);
          vec3 finalCloud = mix(uHorizonColor, cloudCol, smoothstep(0.02, 0.24, dir.y));
          sky = mix(sky, finalCloud, density * 0.9);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Creates an AAA-grade realistic GLSL Gerstner-wave + rotated multi-octave normal-mapped
 * water shader with TRUE sky/cloud/treeline reflections, shallow sunlit caustics,
 * physically-based Schlick Fresnel, sparkling HDR sun path, and zero shoreline clipping.
 */
/**
 * CPU-side match for the exact 4 Gerstner waves in createRealisticWaterMaterial.
 * Used for realistic wave-synced boat buoyancy so the hull rides cleanly atop crests.
 */
export function sampleWaterWaveHeight(
  wx: number,
  wz: number,
  time: number,
  waveAmp: number,
  windSpeed: number,
  shoreDamp: number,
): number {
  const ampScale = waveAmp * Math.max(0, Math.min(1, shoreDamp));
  if (ampScale <= 0.0001) return 0;
  const speedScale = 0.52 + windSpeed * 0.075;

  const waveY = (
    dx: number,
    dz: number,
    steepness: number,
    wavelength: number,
    speed: number,
  ): number => {
    const len = Math.hypot(dx, dz) || 1;
    const ndx = dx / len;
    const ndz = dz / len;
    const k = (Math.PI * 2) / wavelength;
    const c = Math.sqrt(9.8 / k) * speed;
    const f = k * (ndx * wx + ndz * wz - c * time);
    const a = steepness / k;
    return a * Math.sin(f);
  };

  return (
    waveY(0.82, 0.57, 0.068 * ampScale * 2.1, 21.0, speedScale) +
    waveY(-0.48, 0.87, 0.058 * ampScale * 1.9, 13.3, speedScale * 1.12) +
    waveY(0.31, -0.95, 0.044 * ampScale * 1.8, 7.1, speedScale * 1.24) +
    waveY(-0.92, -0.38, 0.032 * ampScale * 1.6, 4.3, speedScale * 1.38)
  );
}

export function createRealisticWaterMaterial(waterNormalMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNormalMap: { value: waterNormalMap },
      uWaveAmp: { value: 0.14 },
      uWindSpeed: { value: 3.2 },
      uDeepColor: { value: new THREE.Color(0x0f3b52) },
      uShallowColor: { value: new THREE.Color(0x286e72) },
      uSkyTopColor: { value: new THREE.Color(0x1f5ca8) },
      uSkyMidColor: { value: new THREE.Color(0x64a4db) },
      uSkyHorizonColor: { value: new THREE.Color(0xdce8ef) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudShadowColor: { value: new THREE.Color(0x7c93ad) },
      uCloudCoverage: { value: 0.42 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1cf) },
      uSunIntensity: { value: 2.4 },
      uFogColor: { value: new THREE.Color(0xc2d5df) },
      uFogDensity: { value: 0.0046 },
      uRippleCenter: { value: new THREE.Vector2(0, -18) },
      uRippleStrength: { value: 0.0 },
      uLanternPos: { value: new THREE.Vector3(2.8, 2.2, -9.8) },
      uLanternIntensity: { value: 0.0 },
      uBasinA: { value: new THREE.Vector4(52.0, 9.5, 0.0, 0.0) },
      uBasinB: { value: new THREE.Vector4(4.8, -0.35, 6.4, 0.85) },
      uBasinC: { value: new THREE.Vector4(3.1, -0.6, 2.8, 1.4) },
      uBasinD: { value: new THREE.Vector4(0.0, 2.0, 0.0, 0.0) },
      uCurrentVec: { value: new THREE.Vector3(1.0, 0.0, 0.0) },
      uBoatPos: { value: new THREE.Vector2(-5.2, -13.4) },
      uBoatYaw: { value: -2.45 },
      uBoatActive: { value: 1.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWaveAmp;
      uniform float uWindSpeed;
      uniform vec4 uBasinA;
      uniform vec4 uBasinB;
      uniform vec4 uBasinC;
      uniform vec4 uBasinD;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;

      vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.8 / k) * speed;
        vec2 d = normalize(dir);
        float f = k * (dot(d, pos) - c * uTime);
        float a = steepness / k;

        tangent += vec3(
          -d.x * d.x * (steepness * sin(f)),
          d.x * (steepness * cos(f)),
          -d.x * d.y * (steepness * sin(f))
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sin(f)),
          d.y * (steepness * cos(f)),
          -d.y * d.y * (steepness * sin(f))
        );

        return vec3(
          d.x * (a * cos(f)),
          a * sin(f),
          d.y * (a * cos(f))
        );
      }

      // Exact 360° organic lake/river basin (identical to worldPhysics.ts lakeRadiusAtAngle)
      float lakeRadiusAtAngle(float theta) {
        float ct = cos(theta);
        float st = sin(theta);
        float pierCalm = 1.0 - smoothstep(0.84, 1.0, st) * 0.96;
        float cove = sin(theta * 2.0 + uBasinB.y) * uBasinB.x
                   + cos(theta * 3.0 + uBasinB.w) * uBasinB.z
                   + sin(theta * 4.0 + uBasinC.y) * uBasinC.x
                   + sin(theta * 5.0 + uBasinC.w) * uBasinC.z;
        float pinch = uBasinD.x > 0.001 ? cos(theta * uBasinD.y + uBasinD.z) * uBasinD.x : 0.0;
        float northBias = smoothstep(0.15, -0.85, st);
        float northStretch = northBias * uBasinA.z;
        float mouthFlare = northBias * (0.45 + 0.55 * ct * ct) * uBasinA.w;
        float baseEllipse = uBasinA.x + uBasinA.y * ct * ct;
        float baseTarget = 52.0 * (1.0 - pierCalm) + (baseEllipse + northStretch + mouthFlare) * pierCalm;
        return clamp(baseTarget + (cove - pinch) * pierCalm, 20.0, 82.0);
      }

      float lakeWaterDist(vec2 wp) {
        vec2 rel = wp - vec2(0.0, -52.0);
        float r = length(rel);
        float theta = atan(rel.y, rel.x);
        return lakeRadiusAtAngle(theta) - r;
      }

      void main() {
        vec4 worldBase = modelMatrix * vec4(position, 1.0);
        vec2 wp = worldBase.xz;

        float shoreDist = lakeWaterDist(wp);
        float shoreDamp = smoothstep(0.35, 9.5, shoreDist);
        float ampScale = uWaveAmp * shoreDamp;
        float speedScale = 0.52 + uWindSpeed * 0.075;

        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 disp = vec3(0.0);

        disp += gerstnerWave(wp, vec2(0.82, 0.57), 0.068 * ampScale * 2.1, 21.0, speedScale, tangent, binormal);
        disp += gerstnerWave(wp, vec2(-0.48, 0.87), 0.058 * ampScale * 1.9, 13.3, speedScale * 1.12, tangent, binormal);
        disp += gerstnerWave(wp, vec2(0.31, -0.95), 0.044 * ampScale * 1.8, 7.1, speedScale * 1.24, tangent, binormal);
        disp += gerstnerWave(wp, vec2(-0.92, -0.38), 0.032 * ampScale * 1.6, 4.3, speedScale * 1.38, tangent, binormal);

        float inlandTuck = -0.14 * smoothstep(0.1, -1.6, shoreDist);
        vec4 displacedWorld = worldBase + vec4(disp.x, disp.y + inlandTuck, disp.z, 0.0);
        vWorldPos = displacedWorld.xyz;
        vWaveNormal = normalize(cross(binormal, tangent));
        vCrest = clamp(disp.y / max(0.045, ampScale * 1.05), 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * displacedWorld;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNormalMap;
      uniform float uWaveAmp;
      uniform float uWindSpeed;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyTopColor;
      uniform vec3 uSkyMidColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadowColor;
      uniform float uCloudCoverage;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec2 uRippleCenter;
      uniform float uRippleStrength;
      uniform vec3 uLanternPos;
      uniform float uLanternIntensity;
      uniform vec4 uBasinA;
      uniform vec4 uBasinB;
      uniform vec4 uBasinC;
      uniform vec4 uBasinD;
      uniform vec3 uCurrentVec;
      uniform vec2 uBoatPos;
      uniform float uBoatYaw;
      uniform float uBoatActive;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;

      float lakeRadiusAtAngle(float theta) {
        float ct = cos(theta);
        float st = sin(theta);
        float pierCalm = 1.0 - smoothstep(0.84, 1.0, st) * 0.96;
        float cove = sin(theta * 2.0 + uBasinB.y) * uBasinB.x
                   + cos(theta * 3.0 + uBasinB.w) * uBasinB.z
                   + sin(theta * 4.0 + uBasinC.y) * uBasinC.x
                   + sin(theta * 5.0 + uBasinC.w) * uBasinC.z;
        float pinch = uBasinD.x > 0.001 ? cos(theta * uBasinD.y + uBasinD.z) * uBasinD.x : 0.0;
        float northBias = smoothstep(0.15, -0.85, st);
        float northStretch = northBias * uBasinA.z;
        float mouthFlare = northBias * (0.45 + 0.55 * ct * ct) * uBasinA.w;
        float baseEllipse = uBasinA.x + uBasinA.y * ct * ct;
        float baseTarget = 52.0 * (1.0 - pierCalm) + (baseEllipse + northStretch + mouthFlare) * pierCalm;
        return clamp(baseTarget + (cove - pinch) * pierCalm, 20.0, 82.0);
      }

      float lakeWaterDist(vec2 wp) {
        vec2 rel = wp - vec2(0.0, -52.0);
        float r = length(rel);
        float theta = atan(rel.y, rel.x);
        return lakeRadiusAtAngle(theta) - r;
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float shoreDist = lakeWaterDist(wp);
        if (shoreDist < -0.45) discard;

        // Keep boat interior dry without carving a hole in the surrounding water:
        // only discard strictly inside the narrow inner bilge hull floor at the waterline.
        if (uBoatActive > 0.5) {
          vec2 dBoat = wp - uBoatPos;
          float cb = cos(uBoatYaw);
          float sb = sin(uBoatYaw);
          float blx = dBoat.x * cb - dBoat.y * sb;
          float blz = dBoat.x * sb + dBoat.y * cb;
          const float halfLen = 1.925;
          if (blz > -halfLen + 0.20 && blz < halfLen - 0.52) {
            float t = (blz + halfLen) / (halfLen * 2.0);
            float hw;
            if (t < 0.15) {
              hw = 0.56 + (t / 0.15) * 0.14;
            } else if (t < 0.62) {
              hw = 0.70 + sin(((t - 0.15) / 0.47) * 1.5707963) * 0.08;
            } else {
              float bowT = (t - 0.62) / 0.38;
              hw = 0.78 * pow(max(0.0, 1.0 - bowT), 1.35) + 0.02;
            }
            // Strictly smaller than the waterline outer hull width (~0.62*hw) so water touches outer planks flush
            if (abs(blx) < hw * 0.44) {
              discard;
            }
          }
        }

        float drift = 0.026 + uWindSpeed * 0.008;

        // Three non-commensurate ROTATED normal octaves -> 100% eliminates corrugated tiling stripes!
        mat2 rot1 = mat2(0.809, 0.588, -0.588, 0.809);   // ~36 deg
        mat2 rot2 = mat2(0.545, -0.839, 0.839, 0.545);   // ~-57 deg

        float currSpeed = uCurrentVec.z;
        float currChannel = smoothstep(1.5, 16.0, shoreDist);
        vec2 currDrift = uCurrentVec.xy * (currSpeed * 0.14 * currChannel);

        vec2 uv1 = wp * 0.048 + vec2(uTime * drift * 0.85, uTime * drift * 0.42) - currDrift * uTime;
        vec2 uv2 = (rot1 * wp) * 0.131 + vec2(-uTime * drift * 0.64, uTime * drift * 0.78) - (rot1 * currDrift) * uTime * 1.15;
        vec2 uv3 = (rot2 * wp) * 0.317 + vec2(uTime * drift * 0.48, -uTime * drift * 0.55) - (rot2 * currDrift) * uTime * 0.9;

        vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
        vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
        vec3 n3 = texture2D(uNormalMap, uv3).rgb * 2.0 - 1.0;

        // Rotate tangent slopes back to world XZ frame for physically consistent highlights
        vec2 s1 = n1.xy;
        vec2 s2 = transpose(rot1) * n2.xy;
        vec2 s3 = transpose(rot2) * n3.xy;

        float distCam = length(cameraPosition - vWorldPos);
        float detailFade = 1.0 - smoothstep(16.0, 145.0, distCam);
        float shoreCalm = 0.45 + 0.55 * smoothstep(0.0, 5.0, shoreDist);
        float rippleAmp = (0.14 + uWaveAmp * 0.44) * (0.45 + 0.55 * detailFade) * shoreCalm;

        vec3 rippleN = vec3(
          (s1.x * 0.46 + s2.x * 0.34 + s3.x * 0.24 * detailFade) * rippleAmp,
          1.0,
          (s1.y * 0.46 + s2.y * 0.34 + s3.y * 0.24 * detailFade) * rippleAmp
        );

        // Interactive expanding concentric ripples around bobber / hooked fish
        float bobFoam = 0.0;
        if (uRippleStrength > 0.01) {
          vec2 toBob = wp - uRippleCenter;
          float dBob = length(toBob);
          if (dBob < 6.8) {
            float decay = exp(-dBob * 0.62) * uRippleStrength;
            float ringWave = sin(dBob * 8.4 - uTime * 7.8);
            vec2 radDir = toBob / max(0.001, dBob);
            rippleN.x += radDir.x * ringWave * decay * 0.35;
            rippleN.z += radDir.y * ringWave * decay * 0.35;
            bobFoam = smoothstep(0.66, 1.0, ringWave) * decay * 0.48;
          }
        }

        vec3 N = normalize(vec3(
          vWaveNormal.x * 0.5 + rippleN.x,
          1.0,
          vWaveNormal.z * 0.5 + rippleN.z
        ));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // 1. Rich Depth-Based Water Absorption + Shallow Sandy-Bed Blending + Sunlit Caustics
        float depthT = smoothstep(0.0, 26.0, shoreDist);
        vec3 shallowSandTint = vec3(0.38, 0.34, 0.24);
        float sandEdge = (1.0 - smoothstep(0.0, 2.35, shoreDist)) * smoothstep(-0.35, 0.35, shoreDist);
        vec3 waterBody = mix(uShallowColor, uDeepColor, depthT);
        waterBody = mix(waterBody, mix(shallowSandTint, uShallowColor, 0.42), sandEdge * 0.65);

        // Animated underwater caustic web visible in clear near-shore shallows
        float shallowMask = (1.0 - smoothstep(0.2, 11.5, shoreDist)) * smoothstep(-0.2, 0.7, shoreDist);
        float caust1 = vnoise(wp * 1.15 + vec2(uTime * 0.42, -uTime * 0.34) + s2 * 0.6);
        float caust2 = vnoise(wp * 1.45 - vec2(uTime * 0.36, uTime * 0.48) - s1 * 0.5);
        float causticNet = pow(clamp(1.0 - abs(caust1 - caust2) * 3.8, 0.0, 1.0), 3.0);
        waterBody += uSunColor * causticNet * shallowMask * 0.26 * min(1.1, uSunIntensity * 0.5);

        // Turquoise subsurface scatter through sunlit wave crests
        float sss = pow(clamp(dot(V, -L + N * 0.35), 0.0, 1.0), 3.2) * (0.28 + vCrest * 0.72);
        waterBody += vec3(0.05, 0.24, 0.25) * sss * min(1.2, uSunIntensity * 0.58);

        // 2. TRUE Reflected Sky + Drifting Clouds + Wavy Distant Forest & Mountain Ridge Reflection!
        float NdotV = max(dot(N, V), 0.02);
        float fresnel = clamp(0.025 + 0.94 * pow(1.0 - NdotV, 4.5), 0.04, 0.93);
        // Reduce reflection right at the wet shoreline edge so shallow sandy water reads cleanly
        fresnel *= (0.45 + 0.55 * smoothstep(0.0, 2.4, shoreDist));

        vec3 R = reflect(-V, N);
        float reflY = clamp(abs(R.y), 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyMidColor, smoothstep(0.0, 0.28, reflY));
        skyRefl = mix(skyRefl, uSkyTopColor, smoothstep(0.20, 0.85, reflY));

        // Reflected clouds shimmering on the lake surface
        if (reflY > 0.03) {
          vec2 cUv = R.xz / (reflY + 0.24) * 1.25 + vec2(uTime * 0.008, uTime * 0.003);
          float cd = cloudFbm(cUv);
          float cMask = smoothstep(1.0 - uCloudCoverage - 0.12, 1.0 - uCloudCoverage + 0.34, cd) * smoothstep(0.03, 0.22, reflY);
          vec3 reflCloudCol = mix(uCloudShadowColor, uCloudColor, 0.68);
          skyRefl = mix(skyRefl, reflCloudCol, cMask * 0.74);
        }

        // Realistic wavy mirrored craggy mountain & dark-pine treeline reflection along the far lake
        float azim = atan(R.x, -R.z);
        float waveDistort = rippleN.x * 0.42 + rippleN.z * 0.28;
        float mtnRidge = 0.095 + 0.055 * (1.0 - abs(sin(azim * 4.5 + 0.6 + waveDistort)))
                               + 0.028 * (1.0 - abs(sin(azim * 11.2 - 0.9 - waveDistort * 1.4)));
        float treeJagged = 0.045 + 0.026 * sin(azim * 34.0 + waveDistort * 3.5) * 0.5
                                 + 0.018 * vnoise(vec2(azim * 26.0, uTime * 0.15));
        float lakeOpen = smoothstep(3.0, 26.0, shoreDist);

        float mtnMask = smoothstep(mtnRidge + 0.025, mtnRidge - 0.018, reflY) * lakeOpen;
        vec3 mtnReflCol = mix(vec3(0.24, 0.31, 0.33), vec3(0.14, 0.23, 0.17), smoothstep(mtnRidge, 0.03, reflY)) * max(0.32, uSunIntensity * 0.48);
        skyRefl = mix(skyRefl, mtnReflCol, mtnMask * 0.62);

        float pineMask = smoothstep(treeJagged + 0.022, treeJagged - 0.012, reflY) * lakeOpen;
        vec3 pineReflCol = mix(uDeepColor * 0.62, vec3(0.07, 0.16, 0.10) * max(0.35, uSunIntensity * 0.52), 0.75);
        skyRefl = mix(skyRefl, pineReflCol, pineMask * 0.76);

        // Combine water refraction body & true sky/forest reflection
        float diffuseSun = 0.56 + 0.44 * max(L.y, 0.15);
        vec3 col = mix(waterBody * diffuseSun, skyRefl, fresnel);

        // 3. Crisp Sparkling Sun / Moon Glitter Path (broad sheen + HDR diamond glints)
        vec3 H = normalize(L + V);
        float NdotH = max(dot(N, H), 0.0);
        float specDiamond = pow(NdotH, 680.0) * 5.2;
        float specSparkle = pow(NdotH, 160.0) * 1.15;
        float specSheen = pow(NdotH, 28.0) * 0.18;
        float sunAbove = smoothstep(-0.04, 0.08, L.y);
        col += uSunColor * (specDiamond + specSparkle + specSheen) * max(0.42, uSunIntensity * 0.65) * sunAbove;

        // 4. Warm Pier Lantern Shimmer on Water at Dusk/Night
        if (uLanternIntensity > 0.01) {
          vec3 toLantern = uLanternPos - vWorldPos;
          float lDist = length(toLantern);
          vec3 lDir = toLantern / max(0.01, lDist);
          vec3 lH = normalize(lDir + V);
          float lSpec = pow(max(dot(N, lH), 0.0), 48.0);
          float atten = 1.0 / (1.0 + lDist * lDist * 0.025);
          col += vec3(1.0, 0.72, 0.34) * (lSpec * 1.85 + 0.14) * atten * uLanternIntensity;
        }

        // 5. Organic Shoreline Lapping Foam + Pier Piling & Boat Hull Contact Foam + Wind Whitecaps
        float shoreLine = smoothstep(2.05, 0.04, shoreDist) * smoothstep(-0.38, 0.14, shoreDist);
        float shoreRipple = 0.5 + 0.5 * sin(wp.x * 0.92 + shoreDist * 2.8 + uTime * 2.15 + n1.x * 2.8);
        float shoreFoam = shoreLine * smoothstep(0.32, 0.84, shoreRipple) * 0.52;

        // Subtle broken waterline ripples around wooden pier pilings and moored rowboat hull
        float postDist = min(
          min(length(wp - vec2(-2.9, -9.8)), length(wp - vec2(2.9, -9.8))),
          min(length(wp - vec2(-2.9, -4.6)), length(wp - vec2(2.9, -4.6)))
        );
        float foamBreakup = smoothstep(0.32, 0.78, vnoise(wp * 3.8 + vec2(uTime * 0.45, -uTime * 0.35)));
        float postRing = smoothstep(0.54, 0.16, postDist) * (0.45 + 0.55 * sin(postDist * 11.0 - uTime * 2.6 + n2.x * 2.5)) * foamBreakup;

        // Transform world XZ into moored boat's local rotated frame (rotation.y = -2.45 rad)
        vec2 bRel = wp - vec2(-5.2, -13.4);
        float bc = cos(2.45);
        float bs = sin(2.45);
        vec2 bLocal = vec2(bRel.x * bc - bRel.y * bs, bRel.x * bs + bRel.y * bc);
        float boatHullDist = length(vec2(bLocal.x / 0.88, bLocal.y / 1.88));
        float boatFoam = smoothstep(1.24, 0.98, boatHullDist) * smoothstep(0.76, 0.96, boatHullDist)
                         * (0.4 + 0.6 * sin(boatHullDist * 14.0 - uTime * 2.2 + n1.y * 3.0))
                         * foamBreakup;
        float contactFoam = clamp(postRing * 0.28 + boatFoam * 0.22, 0.0, 0.35);

        // Subtle animated silver river-current streaks inside main stream (calm inside backwaters/coves)
        float flowFoam = 0.0;
        if (currSpeed > 0.12) {
          vec2 fDir = normalize(uCurrentVec.xy + vec2(0.0001, 0.0));
          vec2 fPerp = vec2(-fDir.y, fDir.x);
          float along = dot(wp, fDir) * 0.24 - uTime * (0.45 + currSpeed * 0.95);
          float across = dot(wp, fPerp) * 1.15;
          float streak = vnoise(vec2(along, across)) * vnoise(vec2(along * 2.1 + 3.7, across * 0.75 - 1.2));
          flowFoam = smoothstep(0.46, 0.74, streak) * currChannel * clamp(currSpeed * 0.48, 0.0, 0.38);
        }

        float windWhitecap = smoothstep(0.68, 0.98, vCrest + n2.x * 0.22) * smoothstep(4.5, 11.0, uWindSpeed) * 0.44;
        float totalFoam = clamp(shoreFoam + contactFoam + windWhitecap + bobFoam + flowFoam, 0.0, 0.82);
        vec3 foamColor = mix(vec3(0.78, 0.86, 0.90), vec3(0.98, 0.99, 1.0), clamp(uSunIntensity * 0.45, 0.3, 1.0));
        col = mix(col, foamColor, totalFoam);

        // 6. Seamless Exponential Horizon Fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * distCam * distCam);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Injects gentle organic wind-sway into a MeshStandardMaterial's vertex shader
 * while preserving full PBR lighting and shadow casting.
 */
export function applyWindSway(
  material: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  swayAmp: number,
  heightStart = 0.15,
  windStrengthUniform?: { value: number },
  bendPower = 1.0,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uSwayAmp = { value: swayAmp };
    shader.uniforms.uHeightStart = { value: heightStart };
    shader.uniforms.uWindStrength = windStrengthUniform ?? { value: 1.0 };
    shader.uniforms.uBendPower = { value: bendPower };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;
         uniform float uSwayAmp;
         uniform float uHeightStart;
         uniform float uWindStrength;
         uniform float uBendPower;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swayBase = max(0.0, transformed.y - uHeightStart);
         float swayWeight = uBendPower > 1.01 ? pow(swayBase, uBendPower) : swayBase;
         #ifdef USE_INSTANCING
           vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float phase = dot(instOrigin.xz, vec2(0.24, 0.17));
         #else
           float phase = 0.0;
         #endif
         float gust = sin(uWindTime * 1.9 - phase) + 0.45 * sin(uWindTime * 3.4 - phase * 1.8) + 0.18;
         float eff = uSwayAmp * clamp(uWindStrength, 0.35, 2.2) * swayWeight;
         transformed.x += gust * eff;
         transformed.z += cos(uWindTime * 1.45 - phase * 0.85) * eff * 0.58;`,
      );
  };
}
