import { Injectable, inject } from '@angular/core';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON
} from '@simplewebauthn/browser';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import type { LoginResponse } from './models';

export interface PasskeyRecord {
  id: string;
  nombre: string;
  device_type: string;
  backed_up: boolean;
  ultimo_uso_en: string | null;
  created_at: string;
}

interface PasskeyOptions<T> {
  challenge_id: string;
  options: T;
}

@Injectable({ providedIn: 'root' })
export class PasskeyService {
  private readonly api = inject(ApiService);

  supported() {
    return browserSupportsWebAuthn();
  }

  shouldOfferRegistration(userId: string) {
    try {
      return this.supported() && !localStorage.getItem(`passkey-inline-offer:${userId}`);
    } catch {
      return false;
    }
  }

  dismissRegistrationOffer(userId: string) {
    try {
      localStorage.setItem(`passkey-inline-offer:${userId}`, '1');
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }

  list() {
    return this.api.get<PasskeyRecord[]>('/auth/passkeys');
  }

  async register(nombre: string) {
    const request = await firstValueFrom(
      this.api.post<PasskeyOptions<PublicKeyCredentialCreationOptionsJSON>>(
        '/auth/passkeys/registro/opciones',
        {}
      )
    );
    const response = await startRegistration({ optionsJSON: request.options });
    return firstValueFrom(
      this.api.post<PasskeyRecord>('/auth/passkeys/registro/verificar', {
        challenge_id: request.challenge_id,
        nombre,
        response
      })
    );
  }

  remove(id: string) {
    return this.api.delete<void>(`/auth/passkeys/${id}`);
  }

  async authenticate() {
    const request = await firstValueFrom(
      this.api.post<PasskeyOptions<PublicKeyCredentialRequestOptionsJSON>>(
        '/auth/passkeys/autenticacion/opciones',
        {}
      )
    );
    const response = await startAuthentication({ optionsJSON: request.options });
    return firstValueFrom(
      this.api.post<LoginResponse>('/auth/passkeys/autenticacion/verificar', {
        challenge_id: request.challenge_id,
        response
      })
    );
  }
}
