import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { auditContextFromRequest, recordAuditEvent } from '../../utils/audit.js';
import { clientIpFromRequest } from '../../utils/request-ip.js';
import {
  clearRefreshCookie,
  readCookie,
  REFRESH_COOKIE_NAME,
  revokeUserSession,
  setRefreshCookie
} from './auth.session.js';
import {
  acceptInvitation,
  changePassword,
  getMe,
  login,
  refreshSession,
  selectSessionContext
} from './auth.service.js';
import {
  authenticatePasskey,
  authenticationOptions,
  listPasskeys,
  registerPasskey,
  registrationOptions,
  removePasskey
} from './auth.passkey.js';

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await login(req.body, {
    clientIp: clientIpFromRequest(req),
    userAgent: req.get('user-agent') ?? null
  });
  const { refresh_token: refreshToken, ...response } = result;
  setRefreshCookie(res, refreshToken);
  await recordAuditEvent({
    propietarioId: response.contexto?.propietario_id,
    usuarioId: response.usuario.id,
    ip: clientIpFromRequest(req),
    userAgent: req.get('user-agent') ?? null,
    entidad: 'auth',
    accion: 'login',
    resumen: `Inicio de sesión: ${response.usuario.email}`,
    despues: {
      usuario: response.usuario,
      contexto: response.contexto
    }
  });
  res.json(response);
});

export const meController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getMe(
    req.user!.usuario_id,
    req.user?.propietario_id,
    req.user!.sesion_id!
  );
  res.json(result);
});

export const refreshController = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = readCookie(req, REFRESH_COOKIE_NAME);
  if (!refreshToken) {
    clearRefreshCookie(res);
    res.status(401).json({ message: 'Sesión no disponible' });
    return;
  }

  const result = await refreshSession(refreshToken, {
    clientIp: clientIpFromRequest(req),
    userAgent: req.get('user-agent') ?? null
  });
  const { refresh_token: nextRefreshToken, ...response } = result;
  setRefreshCookie(res, nextRefreshToken);
  res.json(response);
});

export const logoutController = asyncHandler(async (req: Request, res: Response) => {
  await revokeUserSession(readCookie(req, REFRESH_COOKIE_NAME));
  clearRefreshCookie(res);
  res.status(204).send();
});

export const acceptInvitationController = asyncHandler(async (req: Request, res: Response) => {
  const result = await acceptInvitation(req.body);
  res.json(result);
});

export const changePasswordController = asyncHandler(async (req: Request, res: Response) => {
  const result = await changePassword(
    req.user!.usuario_id,
    req.body,
    req.user?.sesion_id
  );
  await recordAuditEvent({
    ...auditContextFromRequest(req),
    entidad: 'auth',
    accion: 'cambiar_clave',
    resumen: 'Cambio de clave del usuario logueado'
  });
  res.json(result);
});

export const listPasskeysController = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listPasskeys(req.user!.usuario_id));
});

export const passkeyRegistrationOptionsController = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(await registrationOptions(req.user!.usuario_id, req.get('origin')));
  }
);

export const registerPasskeyController = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerPasskey(req.user!.usuario_id, req.body, req.get('origin'));
  await recordAuditEvent({
    ...auditContextFromRequest(req),
    entidad: 'auth',
    accion: 'registrar_passkey',
    resumen: `Passkey registrada: ${result.nombre}`
  });
  res.status(201).json(result);
});

export const removePasskeyController = asyncHandler(async (req: Request, res: Response) => {
  await removePasskey(req.user!.usuario_id, String(req.params.id));
  await recordAuditEvent({
    ...auditContextFromRequest(req),
    entidad: 'auth',
    accion: 'eliminar_passkey',
    resumen: 'Passkey eliminada por el usuario'
  });
  res.status(204).send();
});

export const passkeyAuthenticationOptionsController = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(await authenticationOptions(req.get('origin')));
  }
);

export const authenticatePasskeyController = asyncHandler(async (req: Request, res: Response) => {
  const result = await authenticatePasskey(req.body, {
    origin: req.get('origin'),
    clientIp: clientIpFromRequest(req),
    userAgent: req.get('user-agent') ?? null
  });
  const { refresh_token: refreshToken, ...response } = result;
  setRefreshCookie(res, refreshToken);
  await recordAuditEvent({
    propietarioId: response.contexto?.propietario_id,
    usuarioId: response.usuario.id,
    ip: clientIpFromRequest(req),
    userAgent: req.get('user-agent') ?? null,
    entidad: 'auth',
    accion: 'login_passkey',
    resumen: `Inicio de sesion con passkey: ${response.usuario.email}`
  });
  res.json(response);
});

export const selectContextController = asyncHandler(async (req: Request, res: Response) => {
  const result = await selectSessionContext(
    req.user!.usuario_id,
    req.user!.sesion_id!,
    req.body.propietario_id
  );
  res.json(result);
});
