import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-auth-gate',
  imports: [FormsModule, MatIconModule],
  templateUrl: './auth-gate.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthGateComponent {
  readonly auth = inject(AuthService);
  readonly email = signal('');
  readonly password = signal('');
  readonly submitting = signal(false);

  async onSubmit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.submitting()) return;
    this.submitting.set(true);
    try {
      await this.auth.signIn(this.email(), this.password());
    } finally {
      this.submitting.set(false);
    }
  }
}
