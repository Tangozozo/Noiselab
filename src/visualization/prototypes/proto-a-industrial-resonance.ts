import * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';
import type { VisualPrototype, VisualRenderParams } from './visual-prototype.ts';

const CORE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSubBass;
  uniform float uHighMid;
  uniform float uTransient;
  uniform float uCentroid;
  uniform float uGlitch;

  varying vec3 vViewPos;
  varying float vStress;

  void main() {
    float k = 2.5 + uCentroid * 6.0;
    float rib = sin(position.y * k * 2.0 + uTime * 1.4) * cos(position.x * k - uTime * 0.9);
    float micro = sin(position.z * 18.0 + uTime * 7.5) * (uHighMid * 0.035 + uGlitch * 0.025);
    float stepSnap = floor(position.y * 12.0 + uTime * 6.0) * 0.012 * uGlitch * uTransient;
    float disp = rib * (0.04 + uSubBass * 0.34 + uTransient * 0.25) + micro + stepSnap;

    vStress = abs(disp) * 2.8 + uTransient * 0.7;
    vec3 displaced = position + normal * disp;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAG = /* glsl */ `
  uniform float uRms;
  uniform float uHighMid;
  uniform float uTransient;
  uniform float uMaterial;
  uniform vec3 uFamilyTint;

  varying vec3 vViewPos;
  varying float vStress;

  void main() {
    // Derivative normals from displaced geometry for crisp machined metallic facets
    vec3 dx = dFdx(vViewPos);
    vec3 dy = dFdy(vViewPos);
    vec3 n = normalize(cross(dx, dy));
    if (length(n) < 0.01) n = vec3(0.0, 0.0, 1.0);

    vec3 viewDir = normalize(-vViewPos);
    vec3 keyLight = normalize(vec3(0.45, 0.75, 0.65));
    float diffuse = max(dot(n, keyLight), 0.0);
    vec3 halfVec = normalize(keyLight + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 28.0) * uMaterial;
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.3);

    vec3 graphite = vec3(0.035, 0.04, 0.05);
    vec3 chrome = vec3(0.55, 0.62, 0.72) * (0.22 + diffuse * 0.48 + uHighMid * 0.55) * uMaterial;
    vec3 signalOrange = mix(vec3(0.97, 0.45, 0.09), uFamilyTint, 0.35);

    vec3 col = mix(graphite, chrome, fresnel * 0.8 + diffuse * 0.25);
    col += vec3(0.85, 0.9, 0.98) * spec * 0.55;
    col += signalOrange * clamp(vStress * (0.35 + uRms * 0.85), 0.0, 1.5);
    col += signalOrange * uTransient * 0.35;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const RING_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vNormalView = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RING_FRAG = /* glsl */ `
  uniform float uRms;
  uniform float uTransient;
  uniform float uMaterial;
  uniform vec3 uFamilyTint;

  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(-vViewPos);
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), viewDir), 0.0), 2.0);
    vec3 steel = vec3(0.32, 0.37, 0.44) * uMaterial;
    vec3 accent = mix(vec3(0.97, 0.45, 0.09), uFamilyTint, 0.35);
    vec3 col = mix(steel, accent, clamp(fresnel * 0.45 + uTransient * 0.85, 0.0, 1.0));
    float alpha = clamp(0.45 + uRms * 0.45 + fresnel * 0.25, 0.2, 0.95);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Prototype A — INDUSTRIAL RESONANCE
 * Faceted metallic core (derivative normals + specular) + 3 concentric machined shader rings + wireframe cage.
 */
export class IndustrialResonancePrototype implements VisualPrototype {
  readonly id = 'proto-a' as const;
  readonly label = 'A — Industrial Resonance';

  private group: THREE.Group | null = null;
  private coreMat: THREE.ShaderMaterial | null = null;
  private rings: THREE.Mesh[] = [];
  private ringMat: THREE.ShaderMaterial | null = null;
  private cageMat: THREE.LineBasicMaterial | null = null;

  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void {
    const group = new THREE.Group();
    const detail = quality === 'ultra' ? 5 : quality === 'high' ? 4 : quality === 'medium' ? 3 : 2;
    const tubular = quality === 'ultra' ? 72 : quality === 'high' ? 48 : quality === 'medium' ? 32 : 20;

    this.coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRms: { value: 0 },
        uSubBass: { value: 0 },
        uHighMid: { value: 0 },
        uTransient: { value: 0 },
        uCentroid: { value: 0 },
        uMaterial: { value: 1.0 },
        uGlitch: { value: 0.4 },
        uFamilyTint: { value: new THREE.Color(0xf97316) },
      },
      vertexShader: CORE_VERT,
      fragmentShader: CORE_FRAG,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, detail), this.coreMat);
    group.add(core);

    this.ringMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uRms: { value: 0 },
        uTransient: { value: 0 },
        uMaterial: { value: 1.0 },
        uFamilyTint: { value: new THREE.Color(0xf97316) },
      },
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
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
    renderParams?: VisualRenderParams,
  ): void {
    if (!this.group || !this.coreMat) return;

    const u = this.coreMat.uniforms;
    u.uTime!.value = elapsedSec;
    u.uRms!.value = frame.rms;
    u.uSubBass!.value = frame.subBass;
    u.uHighMid!.value = frame.highMid;
    u.uTransient!.value = frame.transient;
    u.uCentroid!.value = frame.centroidNorm;
    u.uMaterial!.value = renderParams?.materialIntensity ?? 1.0;
    u.uGlitch!.value = renderParams?.glitchIntensity ?? 0.4;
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
      const ru = this.ringMat.uniforms;
      ru.uRms!.value = frame.rms;
      ru.uTransient!.value = frame.transient;
      ru.uMaterial!.value = renderParams?.materialIntensity ?? 1.0;
      (ru.uFamilyTint!.value as THREE.Color).copy(familyTint);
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
