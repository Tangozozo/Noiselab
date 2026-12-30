import * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';
import type { VisualPrototype } from './visual-prototype.ts';

const CORE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSubBass;
  uniform float uHighMid;
  uniform float uTransient;
  uniform float uCentroid;

  varying vec3 vNormalView;
  varying float vStress;

  void main() {
    float k = 2.5 + uCentroid * 6.0;
    float rib = sin(position.y * k * 2.0 + uTime * 1.4) * cos(position.x * k - uTime * 0.9);
    float micro = sin(position.z * 18.0 + uTime * 7.5) * uHighMid * 0.035;
    float disp = rib * (0.04 + uSubBass * 0.34 + uTransient * 0.25) + micro;

    vStress = abs(disp) * 2.8 + uTransient * 0.7;
    vec3 displaced = position + normal * disp;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const CORE_FRAG = /* glsl */ `
  uniform float uRms;
  uniform float uHighMid;
  uniform float uTransient;
  uniform vec3 uFamilyTint;

  varying vec3 vNormalView;
  varying float vStress;

  void main() {
    vec3 n = normalize(vNormalView);
    float fresnel = pow(1.0 - max(dot(n, vec3(0.0, 0.0, 1.0)), 0.0), 2.5);
    float brushed = 0.5 + 0.5 * sin(n.y * 42.0 + n.x * 8.0);

    vec3 graphite = vec3(0.045, 0.05, 0.06);
    vec3 chrome = vec3(0.55, 0.60, 0.68) * (0.3 + brushed * 0.25 + uHighMid * 0.7);
    vec3 signalOrange = mix(vec3(0.97, 0.45, 0.09), uFamilyTint, 0.35);

    vec3 col = mix(graphite, chrome, fresnel * 0.85);
    col += signalOrange * clamp(vStress * (0.35 + uRms * 0.85), 0.0, 1.5);
    col += signalOrange * uTransient * 0.35;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Prototype A — INDUSTRIAL RESONANCE
 * Faceted metallic core + 3 concentric gyroscopic resonance rings + technical wireframe cage.
 */
export class IndustrialResonancePrototype implements VisualPrototype {
  readonly id = 'proto-a' as const;
  readonly label = 'A — Industrial Resonance';

  private group: THREE.Group | null = null;
  private coreMat: THREE.ShaderMaterial | null = null;
  private rings: THREE.Mesh[] = [];
  private ringMat: THREE.MeshBasicMaterial | null = null;
  private cageMat: THREE.LineBasicMaterial | null = null;

  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void {
    const group = new THREE.Group();
    const detail = quality === 'high' ? 4 : quality === 'medium' ? 3 : 2;
    const tubular = quality === 'high' ? 48 : quality === 'medium' ? 32 : 20;

    this.coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRms: { value: 0 },
        uSubBass: { value: 0 },
        uHighMid: { value: 0 },
        uTransient: { value: 0 },
        uCentroid: { value: 0 },
        uFamilyTint: { value: new THREE.Color(0xf97316) },
      },
      vertexShader: CORE_VERT,
      fragmentShader: CORE_FRAG,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, detail), this.coreMat);
    group.add(core);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x647082,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
    });

    const ringRadii = [1.05, 1.32, 1.58];
    this.rings = ringRadii.map((r, idx) => {
      const geo = new THREE.TorusGeometry(r, 0.022 + idx * 0.006, 6, tubular);
      const mesh = new THREE.Mesh(geo, this.ringMat!);
      mesh.rotation.x = idx * 0.65;
      mesh.rotation.y = idx * 0.9;
      group.add(mesh);
      return mesh;
    });

    this.cageMat = new THREE.LineBasicMaterial({
      color: 0x384152,
      transparent: true,
      opacity: 0.45,
    });
    const cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.78, 1));
    group.add(new THREE.LineSegments(cageGeo, this.cageMat));

    this.group = group;
    scene.add(group);
  }

  update(
    frame: AudioFeatureFrame,
    dtSec: number,
    elapsedSec: number,
    familyTint: THREE.Color,
  ): void {
    if (!this.group || !this.coreMat) return;

    const u = this.coreMat.uniforms;
    u.uTime!.value = elapsedSec;
    u.uRms!.value = frame.rms;
    u.uSubBass!.value = frame.subBass;
    u.uHighMid!.value = frame.highMid;
    u.uTransient!.value = frame.transient;
    u.uCentroid!.value = frame.centroidNorm;
    (u.uFamilyTint!.value as THREE.Color).copy(familyTint);

    this.group.rotation.y += (0.12 + frame.rms * 0.45) * dtSec;

    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i]!;
      const dir = i % 2 === 0 ? 1 : -1;
      const band = i === 0 ? frame.subBass : i === 1 ? frame.lowMid : frame.highMid;
      ring.rotation.x += dir * (0.15 + band * 1.4) * dtSec;
      ring.rotation.z += dir * (0.08 + frame.transient * 2.1) * dtSec;
      const s = 1 + band * 0.1 + frame.transient * 0.08;
      ring.scale.setScalar(s);
    }

    if (this.ringMat) {
      this.ringMat.opacity = 0.45 + frame.rms * 0.5;
    }
    if (this.cageMat) {
      this.cageMat.opacity = 0.25 + frame.air * 0.55;
    }
  }

  dispose(scene: THREE.Scene): void {
    if (!this.group) return;
    scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
      }
    });
    this.coreMat?.dispose();
    this.ringMat?.dispose();
    this.cageMat?.dispose();
    this.rings = [];
    this.group = null;
  }
}
