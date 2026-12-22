import { Injectable, signal } from '@angular/core';
import { clampScenePixelRatio } from '../rendering/scene-host-registry.utils';

@Injectable({ providedIn: 'root' })
export class Z0ThreeBackgroundEngine {
  readonly backend = signal<'webgpu-ready' | 'webgl2' | 'css-static'>('css-static');
  private rafId: number | null = null;
  private disposeFn: (() => void) | null = null;

  async mountAmbientField(container: HTMLElement | null, enabled: boolean): Promise<void> {
    this.dispose();
    if (!enabled || !container || typeof window === 'undefined') return;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || document.hidden) return;

    try {
      const THREE = await import('three');
      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 320);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(clampScenePixelRatio(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height);
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0.35;';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      camera.position.z = 6;

      const geo = new THREE.PlaneGeometry(14, 10, 16, 16);
      const mat = new THREE.MeshBasicMaterial({ color: 0xe8eef8, wireframe: true, transparent: true, opacity: 0.16 });
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);

      const onVis = () => {
        if (document.hidden && this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      };
      document.addEventListener('visibilitychange', onVis);

      const tick = () => {
        if (document.hidden) return;
        mesh.rotation.z += 0.0004;
        renderer.render(scene, camera);
        this.rafId = requestAnimationFrame(tick);
      };
      tick();

      this.backend.set('gpu' in navigator ? 'webgpu-ready' : 'webgl2');
      this.disposeFn = () => {
        document.removeEventListener('visibilitychange', onVis);
        if (this.rafId !== null) cancelAnimationFrame(this.rafId);
        this.rafId = null;
        geo.dispose();
        mat.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        this.backend.set('css-static');
      };
    } catch {
      this.backend.set('css-static');
    }
  }

  dispose(): void {
    if (this.disposeFn) {
      this.disposeFn();
      this.disposeFn = null;
    }
  }
}
