import type {
  AuthenticationResponseJSON,
  AuthenticatorTransport,
  RegistrationResponseJSON
} from '@simplewebauthn/server';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from '@simplewebauthn/server';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import type { PasskeyAuthenticationInput, PasskeyRegistrationInput } from './auth.schema.js';
import { loginVerifiedUser } from './auth.service.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const REGISTRATION = 'REGISTRATION';
const AUTHENTICATION = 'AUTHENTICATION';

interface RequestContext {
  origin?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
}

const allowedOrigins = () =>
  (env.PASSKEY_ORIGINS || env.FRONTEND_URL)
    .split(',')
    .map((value) => value.trim().replace(/\/$/, ''))
    .filter(Boolean);

const relyingParty = (requestOrigin?: string | null) => {
  const origin = (requestOrigin || env.FRONTEND_URL).replace(/\/$/, '');
  if (!allowedOrigins().includes(origin)) throw new AppError('Origen no permitido para passkeys', 403);
  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    throw new AppError('Origen no valido para passkeys', 400);
  }
  return { origin, rpID: env.PASSKEY_RP_ID || hostname };
};

const saveChallenge = async (challenge: string, purpose: string, userId?: bigint) => {
  const expires = new Date(Date.now() + CHALLENGE_TTL_MS);
  await prisma.passkeyChallenge.deleteMany({
    where: {
      OR: [
        { expira_en: { lte: new Date() } },
        ...(userId ? [{ usuario_id: userId, proposito: purpose, usado_en: null }] : [])
      ]
    }
  });
  return prisma.passkeyChallenge.create({
    data: {
      usuario_id: userId,
      challenge,
      proposito: purpose,
      expira_en: expires
    }
  });
};

const consumeChallenge = async (id: string, purpose: string, userId?: bigint) => {
  return prisma.$transaction(async (tx) => {
    const challenge = await tx.passkeyChallenge.findFirst({
      where: {
        id,
        proposito: purpose,
        usado_en: null,
        expira_en: { gt: new Date() },
        ...(userId ? { usuario_id: userId } : {})
      }
    });
    if (!challenge) throw new AppError('El intento de passkey expiro. Intenta nuevamente.', 409);
    const claimed = await tx.passkeyChallenge.updateMany({
      where: { id, usado_en: null },
      data: { usado_en: new Date() }
    });
    if (claimed.count !== 1) throw new AppError('El intento de passkey ya fue utilizado.', 409);
    return challenge;
  });
};

export const listPasskeys = async (usuarioId: string) => {
  return prisma.passkeyCredential.findMany({
    where: { usuario_id: BigInt(usuarioId) },
    select: { id: true, nombre: true, device_type: true, backed_up: true, ultimo_uso_en: true, created_at: true },
    orderBy: { created_at: 'desc' }
  });
};

export const registrationOptions = async (usuarioId: string, requestOrigin?: string | null) => {
  const userId = BigInt(usuarioId);
  const usuario = await prisma.usuario.findFirst({
    where: { id: userId, activo: true },
    include: { passkeys: true }
  });
  if (!usuario) throw new AppError('Usuario no disponible', 404);
  const { rpID } = relyingParty(requestOrigin);
  const options = await generateRegistrationOptions({
    rpName: env.PASSKEY_RP_NAME,
    rpID,
    userID: new TextEncoder().encode(usuario.id.toString()),
    userName: usuario.email,
    userDisplayName: usuario.nombre,
    timeout: CHALLENGE_TTL_MS,
    attestationType: 'none',
    excludeCredentials: usuario.passkeys.map((credential) => ({
      id: credential.credential_id,
      transports: credential.transports as AuthenticatorTransport[]
    })),
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'required'
    }
  });
  const challenge = await saveChallenge(options.challenge, REGISTRATION, userId);
  return { challenge_id: challenge.id, options };
};

export const registerPasskey = async (
  usuarioId: string,
  input: PasskeyRegistrationInput,
  requestOrigin?: string | null
) => {
  const userId = BigInt(usuarioId);
  const challenge = await consumeChallenge(input.challenge_id, REGISTRATION, userId);
  const { origin, rpID } = relyingParty(requestOrigin);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: input.response as RegistrationResponseJSON,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true
    });
  } catch {
    throw new AppError('No se pudo verificar la passkey.', 400);
  }
  if (!verification.verified || !verification.registrationInfo)
    throw new AppError('La passkey no fue verificada.', 400);
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  try {
    return await prisma.passkeyCredential.create({
      data: {
        usuario_id: userId,
        credential_id: credential.id,
        public_key: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        transports: credential.transports ?? [],
        device_type: credentialDeviceType,
        backed_up: credentialBackedUp,
        nombre: input.nombre
      },
      select: { id: true, nombre: true, device_type: true, backed_up: true, ultimo_uso_en: true, created_at: true }
    });
  } catch {
    throw new AppError('Esta passkey ya esta registrada.', 409);
  }
};

export const removePasskey = async (usuarioId: string, id: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    throw new AppError('Identificador de passkey invalido', 400);
  const removed = await prisma.passkeyCredential.deleteMany({
    where: { id, usuario_id: BigInt(usuarioId) }
  });
  if (!removed.count) throw new AppError('Passkey no encontrada', 404);
};

export const authenticationOptions = async (requestOrigin?: string | null) => {
  const { rpID } = relyingParty(requestOrigin);
  const options = await generateAuthenticationOptions({
    rpID,
    timeout: CHALLENGE_TTL_MS,
    userVerification: 'required'
  });
  const challenge = await saveChallenge(options.challenge, AUTHENTICATION);
  return { challenge_id: challenge.id, options };
};

export const authenticatePasskey = async (
  input: PasskeyAuthenticationInput,
  context?: RequestContext
) => {
  const challenge = await consumeChallenge(input.challenge_id, AUTHENTICATION);
  const response = input.response as AuthenticationResponseJSON;
  if (!response || typeof response.id !== 'string')
    throw new AppError('Respuesta de passkey invalida.', 400);
  const stored = await prisma.passkeyCredential.findUnique({
    where: { credential_id: response.id },
    include: { usuario: true }
  });
  if (!stored?.usuario.activo) throw new AppError('No se pudo verificar la passkey.', 401);
  const { origin, rpID } = relyingParty(context?.origin);
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: stored.credential_id,
        publicKey: new Uint8Array(stored.public_key),
        counter: Number(stored.counter),
        transports: stored.transports as AuthenticatorTransport[]
      },
      requireUserVerification: true
    });
  } catch {
    throw new AppError('No se pudo verificar la passkey.', 401);
  }
  if (!verification.verified) throw new AppError('No se pudo verificar la passkey.', 401);
  await prisma.passkeyCredential.update({
    where: { id: stored.id },
    data: {
      counter: BigInt(verification.authenticationInfo.newCounter),
      ultimo_uso_en: new Date()
    }
  });
  return loginVerifiedUser(stored.usuario_id, input.propietario_id, {
    clientIp: context?.clientIp,
    userAgent: context?.userAgent
  });
};
