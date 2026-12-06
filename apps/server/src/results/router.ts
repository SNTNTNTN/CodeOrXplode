import express, { type Request, type RequestHandler, type Response } from 'express';
import { readBearerToken, type AdminAuth } from '../api/index.js';
import { MAX_OFFLINE_PAYLOAD_CHARS, OfflinePayloadError, type OfflinePayloadErrorCode } from './offline-payload.js';
import { OfflineResultError, type OfflineResultErrorCode, type OfflineResultService } from './offline-results.js';

const MAX_BODY_BYTES = MAX_OFFLINE_PAYLOAD_CHARS + 1024;

const STATUS_BY_RESULT_ERROR: Record<OfflineResultErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  CONFLICT: 409,
};

const STATUS_BY_PAYLOAD_ERROR: Record<OfflinePayloadErrorCode, number> = {
  PAYLOAD_TOO_LARGE: 413,
  INVALID_PAYLOAD: 400,
  UNSUPPORTED_PAYLOAD_VERSION: 400,
};

export interface OfflineResultsRouterDependencies {
  offlineResults: OfflineResultService;
  adminAuth: AdminAuth;
}

function body(req: Request): Record<string, unknown> {
  return typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
}

function handle(route: (req: Request, res: Response) => void): RequestHandler {
  return (req, res, next) => {
    try {
      route(req, res);
    } catch (error) {
      if (error instanceof OfflineResultError) {
        res.status(STATUS_BY_RESULT_ERROR[error.code]).json({ error: error.code, message: error.message });
      } else if (error instanceof OfflinePayloadError) {
        res.status(STATUS_BY_PAYLOAD_ERROR[error.code]).json({ error: error.code, message: error.message });
      } else {
        next(error);
      }
    }
  };
}

export function createOfflineResultsRouter({ offlineResults, adminAuth }: OfflineResultsRouterDependencies): express.Router {
  const router = express.Router();
  const json = express.json({ limit: MAX_BODY_BYTES });

  const requireAdmin: RequestHandler = (req, res, next) => {
    if (!adminAuth.verify(readBearerToken(req))) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Admin token required' });
      return;
    }
    next();
  };

  router.post(
    '/offline/tickets',
    json,
    handle((req, res) => {
      const { nickname, participantId, moduleId, difficulty, eventId } = body(req);
      res.status(201).json({ ticket: offlineResults.issueTicket({ nickname, participantId, moduleId, difficulty, eventId }) });
    }),
  );

  router.post(
    '/offline/results',
    json,
    handle((req, res) => {
      const { result, duplicate } = offlineResults.importResult(body(req).payload);
      res.status(duplicate ? 200 : 201).json({ result, duplicate });
    }),
  );

  router.get(
    '/admin/offline-results',
    requireAdmin,
    handle((_req, res) => {
      res.json({ results: offlineResults.list() });
    }),
  );

  router.post(
    '/admin/offline-results/import',
    requireAdmin,
    json,
    handle((req, res) => {
      const { result, duplicate } = offlineResults.importResult(body(req).payload);
      res.status(duplicate ? 200 : 201).json({ result });
    }),
  );

  router.post(
    '/admin/offline-results/:importId/approve',
    requireAdmin,
    handle((req, res) => {
      res.json({ result: offlineResults.approve(req.params.importId) });
    }),
  );

  router.post(
    '/admin/offline-results/:importId/reject',
    requireAdmin,
    json,
    handle((req, res) => {
      res.json({ result: offlineResults.reject(req.params.importId, body(req).reason) });
    }),
  );

  return router;
}
