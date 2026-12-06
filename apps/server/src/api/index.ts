import express, { type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { SessionError, type SessionErrorCode, type SessionService } from '../sessions/index.js';
import type { AdminAuth } from './admin-auth.js';
import { readBearerToken } from './bearer.js';

export { createAdminAuth, type AdminAuth, type AdminAuthOptions, type LoginResult } from './admin-auth.js';
export { createBoothRouter, type BoothRouterDependencies } from './booth.js';
export { readBearerToken } from './bearer.js';

export const MAX_PAYLOAD_BYTES = 16 * 1024;

const STATUS_BY_ERROR: Record<SessionErrorCode, number> = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  INVALID_INPUT: 400,
  NOT_ACCEPTING: 409,
  CONFLICT: 409,
};

export interface ApiDependencies {
  sessions: SessionService;
  adminAuth: AdminAuth;
}

function sendError(res: Response, status: number, error: string, message?: string): void {
  res.status(status).json(message ? { error, message } : { error });
}

function handle(route: (req: Request, res: Response) => void): RequestHandler {
  return (req, res, next) => {
    try {
      route(req, res);
    } catch (error) {
      if (error instanceof SessionError) {
        sendError(res, STATUS_BY_ERROR[error.code], error.code, error.message);
        return;
      }
      next(error);
    }
  };
}

function body(req: Request): Record<string, unknown> {
  return typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
}

export function createApiRouter({ sessions, adminAuth }: ApiDependencies): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: MAX_PAYLOAD_BYTES }));

  const requireAdmin: RequestHandler = (req, res, next) => {
    if (!adminAuth.verify(readBearerToken(req))) {
      sendError(res, 401, 'UNAUTHORIZED', 'Admin token required');
      return;
    }
    next();
  };

  router.post(
    '/sessions',
    handle((req, res) => {
      const { nickname, participantId, difficulty, eventId } = body(req);
      res.status(201).json(sessions.create({ nickname, participantId, difficulty, eventId }));
    }),
  );

  router.get(
    '/sessions/:sessionId',
    handle((req, res) => {
      res.json({ session: sessions.getForPlayer(req.params.sessionId, readBearerToken(req)) });
    }),
  );

  router.post(
    '/sessions/:sessionId/start',
    handle((req, res) => {
      const { session, events } = sessions.start(req.params.sessionId, readBearerToken(req));
      res.json({ session, events });
    }),
  );

  router.post(
    '/sessions/:sessionId/actions',
    handle((req, res) => {
      const { actionId, moduleId, revision, payload } = body(req);
      res.json(
        sessions.submitAction(req.params.sessionId, readBearerToken(req), { actionId, moduleId, revision, payload }),
      );
    }),
  );

  router.post(
    '/sessions/:sessionId/offline-actions',
    handle((req, res) => {
      res.json({ session: sessions.submitOfflineActions(req.params.sessionId, readBearerToken(req), body(req).actions) });
    }),
  );

  router.post(
    '/admin/sessions/offline-import',
    requireAdmin,
    handle((req, res) => {
      res.json({ session: sessions.importOfflinePayload(body(req).payload) });
    }),
  );

  router.get(
    '/spectator/sessions',
    handle((req, res) => {
      const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : undefined;
      res.json({ sessions: sessions.listActive(eventId) });
    }),
  );

  router.get(
    '/spectator/sessions/:sessionId',
    handle((req, res) => {
      res.json({ session: sessions.get(req.params.sessionId) });
    }),
  );

  router.post('/admin/login', (req, res) => {
    const result = adminAuth.login(body(req).password, req.ip ?? 'unknown');
    if (result.ok) {
      res.json({ token: result.token, expiresAtMs: result.expiresAtMs });
    } else if (result.reason === 'disabled') {
      sendError(res, 503, 'ADMIN_DISABLED', 'Set ADMIN_PASSWORD to enable admin login');
    } else if (result.reason === 'rate-limited') {
      res.setHeader('Retry-After', Math.ceil(result.retryAfterMs / 1000).toString());
      sendError(res, 429, 'RATE_LIMITED', 'Too many failed logins');
    } else {
      sendError(res, 401, 'UNAUTHORIZED', 'Wrong password');
    }
  });

  router.post(
    '/admin/sessions/:sessionId/reset',
    requireAdmin,
    handle((req, res) => {
      const { session, events } = sessions.reset(req.params.sessionId);
      res.json({ session, events });
    }),
  );

  router.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND');
  });

  const errorHandler: ErrorRequestHandler = (error: { type?: string; status?: number }, _req, res, _next) => {
    if (error.type === 'entity.too.large') {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE');
    } else if (error.type === 'entity.parse.failed') {
      sendError(res, 400, 'INVALID_JSON');
    } else {
      console.error(error);
      sendError(res, 500, 'INTERNAL_ERROR');
    }
  };
  router.use(errorHandler);

  return router;
}
