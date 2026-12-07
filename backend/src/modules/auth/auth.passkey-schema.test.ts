import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  passkeyAuthenticationSchema,
  passkeyRegistrationSchema,
  selectContextSchema
} from './auth.schema.js';

const challengeId = '38ea8ba8-67cb-4c36-b624-8d9bd7f229d1';

describe('esquemas de passkeys', () => {
  it('acepta una respuesta de registro y normaliza el nombre', () => {
    const result = passkeyRegistrationSchema.parse({
      challenge_id: challengeId,
      nombre: '  Telefono personal  ',
      response: { id: 'credencial' }
    });

    assert.equal(result.nombre, 'Telefono personal');
  });

  it('rechaza challenges que no son UUID', () => {
    assert.equal(
      passkeyAuthenticationSchema.safeParse({
        challenge_id: 'challenge-invalido',
        response: { id: 'credencial' }
      }).success,
      false
    );
  });

  it('normaliza el propietario seleccionado', () => {
    assert.deepEqual(selectContextSchema.parse({ propietario_id: 42 }), {
      propietario_id: '42'
    });
  });
});
