// Preserve backwards compatibility for shared #v=1&... URLs pointing to root
if (window.location.hash.startsWith('#v=')) {
  window.location.replace(`./app.html${window.location.hash}`);
}

import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { HeroAcousticCanvas } from './hero-shader.ts';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: 'power3.out', duration: 0.85 });

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

function splitWordsAccessible(element: HTMLElement): void {
  if (element.dataset.motionSplit === 'true') return;
  const text = (element.textContent || '').trim();
  if (!text) return;

  element.setAttribute('aria-label', text);
  const parts = text.split(/(\s+)/);
  element.textContent = '';

  for (const part of parts) {
    if (!part.trim()) {
      element.appendChild(document.createTextNode(part));
      continue;
    }
    const mask = document.createElement('span');
    mask.className = 'motion-word-mask';
    mask.setAttribute('aria-hidden', 'true');

    const word = document.createElement('span');
    word.className = 'motion-word';
    word.textContent = part;

    mask.appendChild(word);
    element.appendChild(mask);
  }
  element.dataset.motionSplit = 'true';
}

function initAudioTriggers(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-audio-trigger]'));
  const audios = Array.from(document.querySelectorAll<HTMLAudioElement>('audio'));

  const syncButtons = () => {
    for (const btn of buttons) {
      const targetId = btn.dataset.audioTrigger;
      const audio = targetId ? (document.getElementById(targetId) as HTMLAudioElement | null) : null;
      const playing = Boolean(audio && !audio.paused && !audio.ended);
      btn.classList.toggle('active', playing);
      btn.setAttribute('aria-pressed', String(playing));
      btn.textContent = playing ? '⏸ Pause' : '▶ Écouter';
    }
  };

  for (const audio of audios) {
    audio.addEventListener('play', () => {
      for (const other of audios) {
        if (other !== audio && !other.paused) other.pause();
      }
      syncButtons();
    });
    audio.addEventListener('pause', syncButtons);
    audio.addEventListener('ended', syncButtons);
  }

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.audioTrigger;
      const audio = targetId ? (document.getElementById(targetId) as HTMLAudioElement | null) : null;
      if (!audio) return;
      if (audio.paused) void audio.play();
      else audio.pause();
    });
  }
}

let lenis: Lenis | null = null;
let heroCanvas: HeroAcousticCanvas | null = null;
let gsapCtx: gsap.Context | null = null;
let tickFn: ((time: number) => void) | null = null;

function initMotionAndWebGL(): void {
  const heroContainer = document.getElementById('hero-canvas');
  if (!reduceMotion && heroContainer) {
    heroCanvas = new HeroAcousticCanvas(heroContainer);
  }

  if (reduceMotion) {
    gsap.set('[data-motion-text], [data-reveal], [data-reveal-item], [data-image-reveal]', {
      autoAlpha: 1,
      clearProps: 'all',
    });
    return;
  }

  document.documentElement.classList.add('has-motion');

  lenis = new Lenis({
    lerp: 0.085,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    anchors: true,
  });
  lenis.on('scroll', ScrollTrigger.update);
  tickFn = (time: number) => lenis?.raf(time * 1000);
  gsap.ticker.add(tickFn);
  gsap.ticker.lagSmoothing(0);

  gsapCtx = gsap.context(() => {
    // Hero title + elements
    const heroTitle = document.querySelector<HTMLElement>('.hero-title');
    if (heroTitle) {
      splitWordsAccessible(heroTitle);
      gsap.set(heroTitle, { autoAlpha: 1 });
      gsap.fromTo(
        heroTitle.querySelectorAll('.motion-word'),
        { yPercent: 105, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 0.9, ease: 'power4.out', stagger: 0.045 },
      );
    }

    gsap.fromTo(
      '[data-hero-anim]',
      { y: 20, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.85, ease: 'power3.out', stagger: 0.08, delay: 0.15 },
    );

    // Section heading reveals
    gsap.utils.toArray<HTMLElement>("[data-motion-text='words']:not(.hero-title)").forEach((el) => {
      splitWordsAccessible(el);
      gsap.set(el, { autoAlpha: 1 });
      gsap.fromTo(
        el.querySelectorAll('.motion-word'),
        { yPercent: 105, autoAlpha: 0 },
        {
          yPercent: 0,
          autoAlpha: 1,
          duration: 0.85,
          ease: 'power4.out',
          stagger: 0.04,
          scrollTrigger: { trigger: el, start: 'top 84%', once: true },
        },
      );
    });

    // Staggered groups
    gsap.utils.toArray<HTMLElement>('[data-reveal-group]').forEach((group) => {
      const items = group.querySelectorAll<HTMLElement>('[data-reveal-item]');
      gsap.set(group, { autoAlpha: 1 });
      gsap.fromTo(
        items,
        { y: 26, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.8,
          ease: 'power3.out',
          stagger: 0.06,
          scrollTrigger: { trigger: group, start: 'top 84%', once: true },
        },
      );
    });

    // Single blocks
    gsap.utils.toArray<HTMLElement>('[data-reveal]:not([data-reveal-item])').forEach((el) => {
      gsap.set(el, { autoAlpha: 1 });
      gsap.fromTo(
        el,
        { y: 24, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        },
      );
    });

    // Cockpit image clip reveal + subtle parallax
    gsap.utils.toArray<HTMLElement>('[data-image-reveal]').forEach((fig) => {
      const img = fig.querySelector('img');
      gsap.set(fig, { autoAlpha: 1 });
      const tl = gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 84%', once: true } });
      tl.fromTo(
        fig,
        { clipPath: 'inset(0 0 100% 0)' },
        { clipPath: 'inset(0 0 0% 0)', duration: 1.0, ease: 'power4.out' },
      );
      if (img) {
        tl.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 1.1, ease: 'power4.out' }, 0);
      }
    });

    gsap.utils.toArray<HTMLElement>('[data-parallax-image]').forEach((img) => {
      const speed = Number(img.dataset.parallaxSpeed || 0.1);
      const section = img.closest('[data-parallax-section]') || img;
      gsap.to(img, {
        y: () => -window.innerHeight * speed,
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 1,
          invalidateOnRefresh: true,
        },
      });
    });

    // Magnetic buttons (desktop fine pointer only)
    if (!isCoarsePointer) {
      gsap.utils.toArray<HTMLElement>('[data-magnetic]').forEach((el) => {
        const strength = Number(el.dataset.magnetic || 0.16);
        const xTo = gsap.quickTo(el, 'x', { duration: 0.4, ease: 'power3.out' });
        const yTo = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' });

        el.addEventListener('pointermove', (e: PointerEvent) => {
          const rect = el.getBoundingClientRect();
          xTo((e.clientX - rect.left - rect.width / 2) * strength);
          yTo((e.clientY - rect.top - rect.height / 2) * strength);
        });
        el.addEventListener('pointerleave', () => {
          xTo(0);
          yTo(0);
        });
      });
    }
  });

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

initAudioTriggers();
initMotionAndWebGL();

window.addEventListener('pagehide', () => {
  if (tickFn) gsap.ticker.remove(tickFn);
  gsapCtx?.revert();
  lenis?.destroy();
  heroCanvas?.dispose();
  lenis = null;
  heroCanvas = null;
  gsapCtx = null;
});
