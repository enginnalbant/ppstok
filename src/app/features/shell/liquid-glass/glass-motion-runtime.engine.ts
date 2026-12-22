import { Injectable } from '@angular/core';
import { MotionOwnerRegistry, resolveMotionPlan } from '../rendering/motion-policy.utils';

@Injectable({ providedIn: 'root' })
export class GlassMotionRuntimeEngine {
  private readonly owners = new MotionOwnerRegistry();

  async animateWindowReveal(element: HTMLElement | null, key: string): Promise<void> {
    if (!element || typeof window === 'undefined') return;
    const plan = resolveMotionPlan('window-open', {
      prefersReducedMotion: this.isReducedMotion(),
      tabHidden: document.hidden,
      powerSave: false
    });
    if (plan.engine === 'none') return;
    if (plan.reduced) {
      element.style.opacity = '1';
      return;
    }
    try {
      const motion = await import('motion');
      const ctrl = motion.animate(
        element,
        { opacity: [0, 1], transform: ['translateY(8px) scale(0.985)', 'translateY(0px) scale(1)'] },
        { duration: plan.durationMs / 1000, ease: [0.2, 0, 0, 1] }
      );
      this.owners.claim(key, 'transform', 'motion', () => ctrl.stop());
    } catch {
      element.style.opacity = '1';
    }
  }

  async animateStaggeredTimeline(elements: readonly HTMLElement[], key: string): Promise<void> {
    if (!elements.length || typeof window === 'undefined' || this.isReducedMotion() || document.hidden) return;
    try {
      const anime = await import('animejs');
      const anim = anime.animate(elements as unknown as HTMLElement[], {
        opacity: [0, 1],
        translateY: [6, 0],
        duration: 220,
        delay: (_el: unknown, i: number) => Math.min(i * 28, 180),
        ease: 'outQuad'
      });
      this.owners.claim(key, 'opacity', 'anime', () => anim.pause());
    } catch {
      // CSS fallback already visible
    }
  }

  cancelAll(): void {
    this.owners.cancelAll();
  }

  private isReducedMotion(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  }
}
