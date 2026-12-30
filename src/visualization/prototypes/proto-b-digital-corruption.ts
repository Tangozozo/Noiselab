import * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';
import type { VisualPrototype, VisualRenderParams } from './visual-prototype.ts';

const CORRUPT_VERT = /* glsl */ `
  attribute float aSlice;

  uniform float uTime;
  uniform float uSubBass;
  uniform float uLowMid;
  uniform float uAir;
  uniform float uTransient;
  uniform float uGlitch;

  varying float vSlice;
  varying float vGlitch;
  varying vec2 vUvLocal;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  void main() {
    vSlice = aSlice;
    vUvLocal = uv;

    float stepT = floor(uTime * (8.0 + uAir * 22.0));
    float rnd = hash11(aSlice * 113.0 + stepT);
    float thresh = clamp(0.92 - uGlitch * 0.25 - uTransient * 0.35 - uAir * 0.18, 0.15, 0.98);
    float trigger = step(thresh, rnd);

    float shearX = (hash11(aSlice * 37.0 + stepT) - 0.5) * 2.0 * trigger * (0.12 + uGlitch * 0.55 + uTransient * 0.55 + uSubBass * 0.25);
    float shearZ = (hash11(aSlice * 71.0 + stepT) - 0.5) * 2.0 * trigger * (0.1 + uGlitch * 0.35 + uLowMid * 0.35);
    float scaleX = 1.0 + sin(aSlice * 14.0 + uTime * 2.2) * (0.12 + uSubBass * 0.45);

    vGlitch = trigger;

    vec3 localPos = position;
    localPos.x *= scaleX;

    vec4 instPos = instanceMatrix * vec4(localPos, 1.0);
    instPos.x += shearX;
    instPos.z += shearZ;

    gl_Position = projectionMatrix * modelViewMatrix * instPos;
  }
`;

const CORRUPT_FRAG = /* glsl */ `
  uniform float uRms;
  uniform float uTransient;
  uniform float uMaterial;
  uniform float uGlitch;
  uniform vec3 uFamilyTint;

  varying float vSlice;
  varying float vGlitch;
  varying vec2 vUvLocal;

  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = x + y * 4;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    float scanline = 0.86 + 0.14 * sin(gl_FragCoord.y * 1.5);
    float lum = clamp(0.18 + vSlice * 0.45 + uRms * 0.45, 0.0, 1.0);
    float dither = step(bayer4(gl_FragCoord.xy), lum);

    vec3 dark = vec3(0.03, 0.035, 0.045);
    vec3 steel = vec3(0.45, 0.50, 0.58) * uMaterial * scanline;
    vec3 accent = mix(vec3(0.97, 0.45, 0.09), uFamilyTint, 0.4);

    // Subtle chromatic edge aberration driven by uGlitch + uTransient
    float chromaSplit = vGlitch * (0.15 + uGlitch * 0.35 + uTransient * 0.35);
    vec3 col = mix(dark, steel, dither * 0.75);
    col.r += chromaSplit * 0.35;
    col.b += chromaSplit * 0.18 * step(0.5, fract(vUvLocal.x * 6.0));
    col = mix(col, accent, vGlitch * (0.45 + uTransient * 0.55));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Prototype B — DIGITAL CORRUPTION
 * Up to 256 instanced monolith strata in 1 draw call + Bayer 4x4 dithering + scanlines/chromatic edge.
 */
export class DigitalCorruptionPrototype implements VisualPrototype {
  readonly id = 'proto-b' as const;
  readonly label = 'B — Digital Corruption';

  private mesh: THREE.InstancedMesh | null = null;
  private mat: THREE.ShaderMaterial | null = null;

  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void {
    const count = quality === 'ultra' ? 256 : quality === 'high' ? 192 : quality === 'medium' ? 128 : 64;
    const height = 2.1;
    const sliceH = height / count;

    const geo = new THREE.BoxGeometry(1.15, sliceH * 0.72, 1.15);
    const sliceAttr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      sliceAttr[i] = i / Math.max(1, count - 1);
    }
    geo.setAttribute('aSlice', new THREE.InstancedBufferAttribute(sliceAttr, 1));

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRms: { value: 0 },
        uSubBass: { value: 0 },
        uLowMid: { value: 0 },
        uAir: { value: 0 },
        uTransient: { value: 0 },
        uMaterial: { value: 1.0 },
        uGlitch: { value: 0.6 },
        uFamilyTint: { value: new THREE.Color(0xf97316) },
      },
      vertexShader: CORRUPT_VERT,
      fragmentShader: CORRUPT_FRAG,
    });

    const mesh = new THREE.InstancedMesh(geo, this.mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const y = -height * 0.5 + (i + 0.5) * sliceH;
      dummy.position.set(0, y, 0);
      dummy.rotation.set(0, (i / count) * 0.4, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    this.mesh = mesh;
    scene.add(mesh);
  }

  update(
    frame: AudioFeatureFrame,
    dtSec: number,
    elapsedSec: number,
    familyTint: THREE.Color,
    renderParams?: VisualRenderParams,
  ): void {
    if (!this.mesh || !this.mat) return;
    const u = this.mat.uniforms;
    u.uTime!.value = elapsedSec;
    u.uRms!.value = frame.rms;
    u.uSubBass!.value = frame.subBass;
    u.uLowMid!.value = frame.lowMid;
    u.uAir!.value = frame.air;
    u.uTransient!.value = frame.transient;
    u.uMaterial!.value = renderParams?.materialIntensity ?? 1.0;
    u.uGlitch!.value = renderParams?.glitchIntensity ?? 0.6;
    (u.uFamilyTint!.value as THREE.Color).copy(familyTint);

    this.mesh.rotation.y += (0.15 + frame.lowMid * 0.7) * dtSec;
  }

  dispose(scene: THREE.Scene): void {
    if (!this.mesh) return;
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat?.dispose();
    this.mesh = null;
    this.mat = null;
  }
}
