import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-auth-gate',
  imports: [FormsModule, MatIconModule],
  templateUrl: './auth-gate.component.html',
  styleUrls: ['./auth-gate.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthGateComponent {
  readonly auth = inject(AuthService);

  readonly mode = signal<'login' | 'signup'>('login');
  readonly method = signal<'phone_pass' | 'phone_sms' | 'email'>('phone_pass');
  readonly displayName = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly phone = signal('');
  readonly otpCode = signal('');
  readonly submitting = signal(false);

  // Interactive 3D tilt state
  readonly tiltX = signal(0);
  readonly tiltY = signal(0);
  readonly cardTransform = computed(
    () => `perspective(1200px) rotateX(${this.tiltX()}deg) rotateY(${this.tiltY()}deg) translateZ(0)`
  );

  onCardMouseMove(ev: MouseEvent): void {
    const el = ev.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / rect.width - 0.5;
    const ny = (ev.clientY - rect.top) / rect.height - 0.5;
    this.tiltY.set(Number((nx * 10).toFixed(2)));
    this.tiltX.set(Number((-ny * 10).toFixed(2)));
  }

  resetTilt(): void { this.tiltX.set(0); this.tiltY.set(0); }

  setMode(m: 'login' | 'signup'): void { this.mode.set(m); this.auth.error.set(null); }

  setMethod(m: 'phone_pass' | 'phone_sms' | 'email'): void {
    this.method.set(m);
    this.auth.error.set(null);
    if (m !== 'phone_sms') this.auth.resetPhoneFlow();
  }

  async onGoogleAuth(): Promise<void> {
    if (this.submitting()) return;
    this.submitting.set(true);
    try { await this.auth.signInWithGoogle(this.mode() === 'signup' ? this.displayName() : undefined); }
    finally { this.submitting.set(false); }
  }

  async onPhonePassSubmit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.submitting()) return;
    this.submitting.set(true);
    try { await this.auth.signInOrUpWithPhonePassword(this.phone(), this.password(), this.mode(), this.displayName()); }
    finally { this.submitting.set(false); }
  }

  async onPhoneSubmit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.submitting()) return;
    this.submitting.set(true);
    try {
      if (this.auth.phoneStep() === 'input') {
        await this.auth.sendPhoneOtp(this.phone(), 'ppstok-recaptcha', this.mode() === 'signup' ? this.displayName() : undefined);
      } else {
        await this.auth.verifyPhoneOtp(this.otpCode());
      }
    } finally { this.submitting.set(false); }
  }

  async onEmailSubmit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.submitting()) return;
    this.submitting.set(true);
    try {
      if (this.mode() === 'signup') {
        await this.auth.signUpWithEmail(this.email(), this.password(), this.displayName());
      } else {
        await this.auth.signIn(this.email(), this.password());
      }
    } finally { this.submitting.set(false); }
  }

  async onGuestLogin(): Promise<void> {
    if (this.submitting()) return;
    this.submitting.set(true);
    try { await this.auth.signInAsGuest(); }
    finally { this.submitting.set(false); }
  }
}
