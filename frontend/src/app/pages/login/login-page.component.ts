import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideFingerprint, LucideLogIn, LucideTruck } from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import type { PropietarioAcceso } from '../../core/models';
import { PasskeyService } from '../../core/passkey.service';
import { AutoDismissAlertDirective } from '../../shared/auto-dismiss-alert.directive';

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    LucideFingerprint,
    LucideLogIn,
    LucideTruck,
    AutoDismissAlertDirective
  ],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.scss'
})
export class LoginPageComponent {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly passkeys = inject(PasskeyService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly propietarios = signal<PropietarioAcceso[]>([]);
  readonly passkeyPending = signal(false);
  readonly passkeyOffer = signal<string | null>(null);
  readonly passkeySupported = this.passkeys.supported();
  readonly needsOwner = computed(() => this.propietarios().length > 0);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    propietario_id: ['']
  });

  submit() {
    this.error.set(null);

    if (this.passkeyPending()) {
      const propietarioId = this.form.controls.propietario_id.value;
      if (!propietarioId) {
        this.error.set('Selecciona un propietario para continuar.');
        return;
      }
      this.loading.set(true);
      this.auth.selectContext(propietarioId).subscribe({
        next: () => {
          this.loading.set(false);
          void this.router.navigate([this.startRoute()]);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(err?.error?.message ?? 'No se pudo seleccionar el propietario.');
        }
      });
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password, propietario_id } = this.form.getRawValue();

    this.loading.set(true);
    this.auth.login(email, password, propietario_id || undefined).subscribe({
      next: (response) => {
        this.loading.set(false);

        if (response.contexto || response.usuario.es_super_admin) {
          if (response.usuario.requiere_password) {
            void this.router.navigate(['/app/cambiar-clave'], {
              queryParams: {
                obligatorio: '1'
              }
            });
            return;
          }

          const userId = String(response.usuario.id);
          if (this.passkeys.shouldOfferRegistration(userId)) {
            this.form.controls.password.reset();
            this.passkeyOffer.set(userId);
            return;
          }
          void this.router.navigate([this.startRoute()]);
          return;
        }

        if (response.propietarios.length) {
          this.propietarios.set(response.propietarios);
          this.form.controls.propietario_id.setValue(response.propietarios[0]?.id ?? '');
          return;
        }

        this.error.set('El usuario no tiene propietarios disponibles para operar.');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo iniciar sesión.');
      }
    });
  }

  async registerFromOffer() {
    if (!this.passkeyOffer() || this.loading()) return;
    this.error.set(null);
    this.loading.set(true);
    try {
      await this.passkeys.register('Mi dispositivo');
    } catch (err: any) {
      if (err?.code !== 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
        const reason = err?.code ?? err?.name;
        this.error.set(err?.error?.message ?? (reason
          ? `No se pudo activar la passkey (${reason}).`
          : 'No se pudo activar la passkey.'));
        return;
      }
    } finally {
      this.loading.set(false);
    }
    this.continueFromOffer();
  }

  continueFromOffer() {
    const userId = this.passkeyOffer();
    if (!userId || this.loading()) return;
    this.passkeys.dismissRegistrationOffer(userId);
    void this.router.navigate([this.startRoute()]);
  }

  async loginWithPasskey() {
    this.error.set(null);
    this.loading.set(true);

    try {
      const response = await this.passkeys.authenticate();
      this.auth.setSession(response);
      this.passkeys.dismissRegistrationOffer(String(response.usuario.id));

      if (response.contexto || response.usuario.es_super_admin) {
        if (response.usuario.requiere_password) {
          await this.router.navigate(['/app/cambiar-clave'], {
            queryParams: { obligatorio: '1' }
          });
        } else {
          await this.router.navigate([this.startRoute()]);
        }
        return;
      }

      if (response.propietarios.length) {
        this.passkeyPending.set(true);
        this.propietarios.set(response.propietarios);
        this.form.controls.propietario_id.setValue(response.propietarios[0]?.id ?? '');
        return;
      }

      this.auth.clearSession();
      this.error.set('El usuario no tiene propietarios disponibles para operar.');
    } catch (err: any) {
      const cancelled = err?.name === 'NotAllowedError' || err?.name === 'AbortError';
      this.error.set(
        cancelled
          ? 'Se cancelo la autenticacion con passkey.'
          : err?.error?.message ?? 'No se pudo iniciar sesion con la passkey.'
      );
    } finally {
      this.loading.set(false);
    }
  }

  private isMobileViewport() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  private startRoute() {
    if (!this.isMobileViewport()) return '/app/dashboard';
    if (this.auth.hasOwnFleet()) return '/movil/viajes';
    if (this.auth.isIntermediary()) return '/movil/viajes-proveedores';

    return '/app/dashboard';
  }
}
