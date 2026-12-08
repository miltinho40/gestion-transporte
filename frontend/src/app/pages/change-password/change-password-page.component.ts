import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideFingerprint, LucideKeyRound, LucideSave, LucideTrash2 } from '@lucide/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { PasskeyService, type PasskeyRecord } from '../../core/passkey.service';
import { AutoDismissAlertDirective } from '../../shared/auto-dismiss-alert.directive';

interface ChangePasswordResponse {
  message: string;
}

@Component({
  selector: 'app-change-password-page',
  imports: [
    ReactiveFormsModule,
    LucideFingerprint,
    LucideKeyRound,
    LucideSave,
    LucideTrash2,
    AutoDismissAlertDirective
  ],
  templateUrl: './change-password-page.component.html',
  styleUrl: './change-password-page.component.scss'
})
export class ChangePasswordPageComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly passkeyService = inject(PasskeyService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly userName = this.auth.usuario()?.nombre ?? 'Usuario';
  readonly forced = computed(() => this.auth.requiresPasswordChange());
  readonly passkeys = signal<PasskeyRecord[]>([]);
  readonly passkeyLoading = signal(false);
  readonly passkeySupported = this.passkeyService.supported();

  readonly form = this.fb.nonNullable.group({
    current_password: ['', Validators.required],
    new_password: ['', [Validators.required, Validators.minLength(8)]],
    confirm_password: ['', [Validators.required, Validators.minLength(8)]]
  });

  ngOnInit() {
    if (!this.forced()) this.loadPasskeys();
  }

  async registerPasskey() {
    const nombre = window.prompt('Nombre para reconocer esta passkey:', 'Mi dispositivo')?.trim();
    if (!nombre) return;

    this.clearNotices();
    this.passkeyLoading.set(true);
    try {
      await this.passkeyService.register(nombre);
      const user = this.auth.usuario();
      if (user) this.passkeyService.dismissRegistrationOffer(String(user.id));
      this.message.set('Passkey registrada correctamente.');
      this.loadPasskeys();
    } catch (err: any) {
      this.error.set(this.registrationError(err));
    } finally {
      this.passkeyLoading.set(false);
    }
  }

  private registrationError(err: { name?: string; code?: string; error?: { message?: string } }) {
    if (err?.error?.message) return err.error.message;
    switch (err?.code) {
      case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
        return 'Ya hay una passkey de esta cuenta en el gestor de credenciales que elegiste.';
      case 'ERROR_INVALID_DOMAIN':
      case 'ERROR_INVALID_RP_ID':
        return `El navegador rechazó el dominio configurado para las passkeys (${err.code}).`;
      case 'ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT':
      case 'ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT':
        return 'El gestor seleccionado no admite el registro requerido. Verifica que el teléfono tenga bloqueo de pantalla y un gestor de passkeys habilitado.';
    }
    if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
      return `El navegador no completó el registro (${err.name}). Revisa el bloqueo de pantalla y el gestor de passkeys, y prueba desde el navegador del teléfono.`;
    }
    const reason = err?.code ?? err?.name;
    return reason ? `No se pudo registrar la passkey (${reason}).` : 'No se pudo registrar la passkey.';
  }

  removePasskey(passkey: PasskeyRecord) {
    if (!window.confirm(`Eliminar la passkey "${passkey.nombre}"?`)) return;
    this.clearNotices();
    this.passkeyLoading.set(true);
    this.passkeyService.remove(passkey.id).subscribe({
      next: () => {
        this.passkeyLoading.set(false);
        this.message.set('Passkey eliminada.');
        this.loadPasskeys();
      },
      error: (err) => {
        this.passkeyLoading.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo eliminar la passkey.');
      }
    });
  }

  passkeyDate(value: string | null) {
    return value ? new Date(value).toLocaleString('es-EC') : 'Nunca utilizada';
  }

  submit() {
    this.message.set(null);
    this.error.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const payload = this.form.getRawValue();

    if (payload.new_password !== payload.confirm_password) {
      this.form.controls.confirm_password.setErrors({ mismatch: true });
      this.error.set('La nueva clave y la confirmacion no coinciden.');
      return;
    }

    if (payload.current_password === payload.new_password) {
      this.form.controls.new_password.setErrors({ samePassword: true });
      this.error.set('La nueva clave debe ser diferente a la actual.');
      return;
    }

    this.loading.set(true);
    const shouldRedirect = this.forced();
    this.api.patch<ChangePasswordResponse>('/auth/password', payload).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.auth.markPasswordChanged();
        this.message.set(response.message);
        this.form.reset();

        if (shouldRedirect) {
          window.setTimeout(() => {
            void this.router.navigate([this.startRoute()]);
          }, 700);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo cambiar la clave.');
      }
    });
  }

  private loadPasskeys() {
    this.passkeyService.list().subscribe({
      next: (passkeys) => this.passkeys.set(passkeys),
      error: (err) => this.error.set(err?.error?.message ?? 'No se pudieron cargar las passkeys.')
    });
  }

  private clearNotices() {
    this.message.set(null);
    this.error.set(null);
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
