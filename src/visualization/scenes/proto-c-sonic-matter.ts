import * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';
import type { VisualPrototype, VisualRenderParams } from './visual-prototype.ts';

const MATTER_VERT = /* glsl */ `
  attribute float aPhase;

  uniform float uTime;
  uniform float uRms;
  uniform float uSubBass;
  uniform float uLowMid;
  uniform float uAir;
  uniform float uCentroid;
  uniform float uTransient;
  uniform float uGlitch;

  varying float vEnergy;

  void main() {
    vec3 p = position;

    float m = 2.0 + floor(uCentroid * 4.0);
    float n = 3.0 + uLowMid * 3.0;
    float chladni = sin(p.x * m + uTime * 0.8) * sin(p.z * n - uTime * 0.6);
    float harmonic2 = cos(p.x * (m * 2.0) - uTime * 1.1) * cos(p.z * (n * 1.5) + uTime * 0.9) * 0.45;

    float radial = length(p.xz);
    float wave = sin(radial * 7.0 - uTime * (2.5 + uSubBass * 4.0));

    p.y += (chladni + harmonic2 * uSubBass) * (0.12 + uSubBass * 0.55) + wave * (0.04 + uLowMid * 0.22);
    p.xz *= 1.0 + uTransient * 0.16 + sin(aPhase * 6.2831 + uTime) * (uAir * 0.08 + uGlitch * 0.06);

    vEnergy = clamp(abs(chladni) * 0.6 + uRms * 0.6 + uTransient * 0.5, 0.0, 1.0);

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (2.2 + uAir * 3.2 + uTransient * 2.5) * (3.4 / max(0.6, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MATTER_FRAG = /* glsl */ `
  uniform float uTransient;
  uniform float uMaterial;
  uniform vec3 uFamilyTint;
  varying float vEnergy;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    if (dot(d, d) > 0.25) discard;

    vec3 steel = vec3(0.45, 0.52, 0.62) * uMaterial;
    vec3 accent = mix(vec3(0.97, 0.45, 0.09), uFamilyTint, 0.35);
    vec3 col = mix(steel, accent, clamp(vEnergy * 0.85 + uTransient * 0.5, 0.0, 1.0));

    gl_FragColor = vec4(col, clamp((0.45 + vEnergy * 0.5) * uMaterial, 0.1, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Prototype C — SONIC MATTER
 * 2,400 particles organized into Chladni standing-wave planes + wireframe force field ring.
 */
export class SonicMatterPrototype implements VisualPrototype {
  readonly id = 'proto-c' as const;
  readonly label = 'C — Sonic Matter';

  private points: THREE.Points | null = null;
  private mat: THREE.ShaderMaterial | null = null;
  private fieldRing: THREE.LineSegments | null = null;
  private ringMat: THREE.LineBasicMaterial | null = null;

  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void {
    const count = quality === 'ultra' ? 4096 : quality === 'high' ? 2400 : quality === 'medium' ? 1200 : 500;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    const gridSide = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) {
      const gx = (i % gridSide) / Math.max(1, gridSide - 1) - 0.5;
      const gz = Math.floor(i / gridSide) / Math.max(1, gridSide - 1) - 0.5;
      pos[i * 3] = gx * 2.6;
      pos[i * 3 + 1] = (((i * 7919) % 100) / 100 - 0.5) * 0.12;
      pos[i * 3 + 2] = gz * 2.6;
      phases[i] = ((i * 31337) % 1000) / 1000;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uRms: { value: 0 },
        uSubBass: { value: 0 },
        uLowMid: { value: 0 },
        uAir: { value: 0 },
        uCentroid: { value: 0 },
        uTransient: { value: 0 },
        uMaterial: { value: 1.0 },
        uGlitch: { value: 0.4 },
        uFamilyTint: { value: new THREE.Color(0xf97316) },
      },
      vertexShader: MATTER_VERT,
      fragmentShader: MATTER_FRAG,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.rotation.x = 0.35;
    scene.add(this.points);

    this.ringMat = new THREE.LineBasicMaterial({
      color: 0x3b4454,
      transparent: true,
      opacity: 0.5,
    });
    const ringGeo = new THREE.EdgesGeometry(new THREE.CylinderGeometry(1.55, 1.55, 0.04, 32, 1));
    this.fieldRing = new THREE.LineSegments(ringGeo, this.ringMat);
    this.fieldRing.rotation.x = 0.35;
    scene.add(this.fieldRing);
  }

  update(
    frame: AudioFeatureFrame,
    dtSec: number,
    elapsedSec: number,
    familyTint: THREE.Color,
    renderParams?: VisualRenderParams,
  ): void {
    if (!this.points || !this.mat) return;
    const u = this.mat.uniforms;
    u.uTime!.value = elapsedSec;
    u.uRms!.value = frame.rms;
    u.uSubBass!.value = frame.subBass;
    u.uLowMid!.value = frame.lowMid;
    u.uAir!.value = frame.air;
    u.uCentroid!.value = frame.centroidNorm;
    u.uTransient!.value = frame.transient;
    u.uMaterial!.value = renderParams?.materialIntensity ?? 1.0;
    u.uGlitch!.value = renderParams?.glitchIntensity ?? 0.4;
    (u.uFamilyTint!.value as THREE.Color).copy(familyTint);

    const rot = (0.08 + frame.rms * 0.35) * dtSec;
    this.points.rotation.y += rot;
    if (this.fieldRing) {
      this.fieldRing.rotation.y += rot;
      this.fieldRing.scale.setScalar(1 + frame.subBass * 0.08);
    }
  }

  dispose(scene: THREE.Scene): void {
    if (this.points) {
      scene.remove(this.points);
      this.points.geometry.dispose();
    }
    if (this.fieldRing) {
      scene.remove(this.fieldRing);
      this.fieldRing.geometry.dispose();
    }
    this.mat?.dispose();
    this.ringMat?.dispose();
    this.points = null;
    this.fieldRing = null;
  }
}
