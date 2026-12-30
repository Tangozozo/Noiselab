import {
  BufferGeometry,
  Color,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three';

const HERO_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  varying float vElev;
  varying vec2 vUv;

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

  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave = sin(pos.x * 1.4 + uTime * 0.55) * cos(pos.y * 1.1 - uTime * 0.38);
    float n = noise(pos.xy * 0.75 + vec2(uTime * 0.14, -uTime * 0.09));
    float ptrDist = length(uv - (uPointer * 0.5 + 0.5));
    float ripple = exp(-ptrDist * 4.5) * 0.45 * sin(ptrDist * 18.0 - uTime * 2.2);
    float elev = wave * 0.32 + (n - 0.5) * 0.65 + ripple;
    pos.z += elev;
    vElev = elev;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const HERO_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;
  varying float vElev;
  varying vec2 vUv;

  void main() {
    float gridX = abs(fract(vUv.x * 36.0 - 0.5) - 0.5) / fwidth(vUv.x * 36.0);
    float gridY = abs(fract(vUv.y * 22.0 - 0.5) - 0.5) / fwidth(vUv.y * 22.0);
    float line = 1.0 - min(min(gridX, gridY), 1.0);

    float ridge = smoothstep(0.18, 0.62, vElev);
    vec3 col = mix(uBaseColor, vec3(0.24, 0.28, 0.35), line * 0.65);
    col = mix(col, uAccentColor, ridge * line * 0.85);

    float fade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
    gl_FragColor = vec4(col, fade * (0.28 + line * 0.55));
  }
`;

/**
 * Standing-wave acoustic mesh for the landing hero.
 * Capped DPR <= 1.5, zero per-frame allocation, pauses when offscreen or hidden.
 */
export class HeroAcousticCanvas {
  private readonly container: HTMLElement;
  private renderer: WebGLRenderer | null = null;
  private scene: Scene | null = null;
  private camera: PerspectiveCamera | null = null;
  private geometry: BufferGeometry | null = null;
  private material: ShaderMaterial | null = null;
  private rafId: number | null = null;
  private observer: IntersectionObserver | null = null;
  private isVisible = true;
  private disposed = false;
  private readonly pointer = new Vector2(0, 0);
  private readonly targetPointer = new Vector2(0, 0);
  private startMs = performance.now();

  constructor(container: HTMLElement) {
    this.container = container;
    this.init();
  }

  private init(): void {
    try {
      const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

      const scene = new Scene();
      const aspect = (this.container.clientWidth || 1) / Math.max(1, this.container.clientHeight || 1);
      const camera = new PerspectiveCamera(46, aspect, 0.1, 40);
      camera.position.set(0, -3.4, 2.7);
      camera.lookAt(0, 0.4, 0);

      const geometry = new PlaneGeometry(14, 9, 96, 64);
      const material = new ShaderMaterial({
        vertexShader: HERO_VERT,
        fragmentShader: HERO_FRAG,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uPointer: { value: this.pointer },
          uBaseColor: { value: new Color('#0c0e12') },
          uAccentColor: { value: new Color('#f97316') },
        },
      });

      const mesh = new Mesh(geometry, material);
      mesh.rotation.x = -0.22;
      scene.add(mesh);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.geometry = geometry;
      this.material = material;

      this.container.appendChild(renderer.domElement);
      renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
      window.addEventListener('resize', this.onResize);
      window.addEventListener('pointermove', this.onPointerMove, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      this.observer = new IntersectionObserver(
        (entries) => {
          this.isVisible = Boolean(entries[0]?.isIntersecting);
          if (this.isVisible && !document.hidden) this.startLoop();
          else this.stopLoop();
        },
        { threshold: 0.05 },
      );
      this.observer.observe(this.container);
      this.startLoop();
    } catch {
      this.dispose();
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.targetPointer.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1);
  };

  private readonly onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.stopLoop();
    else if (this.isVisible) this.startLoop();
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.stopLoop();
  };

  private startLoop(): void {
    if (this.disposed || this.rafId !== null) return;
    const tick = (now: number) => {
      if (this.disposed || !this.renderer || !this.scene || !this.camera || !this.material) return;
      this.pointer.lerp(this.targetPointer, 0.06);
      this.material.uniforms.uTime!.value = (now - this.startMs) * 0.001;
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.observer?.disconnect();
    this.observer = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.remove();
      this.renderer.dispose();
      this.renderer = null;
    }
    this.geometry?.dispose();
    this.material?.dispose();
    this.geometry = null;
    this.material = null;
    this.scene = null;
    this.camera = null;
  }
}
