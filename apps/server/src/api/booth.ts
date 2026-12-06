import express, { type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { BoothError, STATUS_BY_BOOTH_ERROR } from '../booth-error.js';
import type { EventService } from '../events/index.js';
import type { LeaderboardService } from '../leaderboard/index.js';
import type { RewardService } from '../rewards/index.js';
import type { AdminAuth } from './admin-auth.js';
import { readBearerToken } from './bearer.js';

export interface BoothRouterDependencies {
  events: EventService;
  rewards: RewardService;
  leaderboard: LeaderboardService;
  adminAuth: AdminAuth;
  maxPayloadBytes: number;
}

function body(req: Request): Record<string, unknown> {
  return typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
}

function query(req: Request, name: string): string | undefined {
  const value = req.query[name];
  return typeof value === 'string' ? value : undefined;
}

function handle(route: (req: Request, res: Response) => void): RequestHandler {
  return (req, res, next) => {
    try {
      route(req, res);
    } catch (error) {
      if (error instanceof BoothError) {
        res.status(STATUS_BY_BOOTH_ERROR[error.code]).json({ error: error.code, message: error.message });
        return;
      }
      next(error);
    }
  };
}

export function createBoothRouter(deps: BoothRouterDependencies): express.Router {
  const { events, rewards, leaderboard, adminAuth } = deps;
  const router = express.Router();
  const json = express.json({ limit: deps.maxPayloadBytes });

  const requireAdmin: RequestHandler = (req, res, next) => {
    if (!adminAuth.verify(readBearerToken(req))) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Admin token required' });
      return;
    }
    next();
  };

  router.get(
    '/events',
    handle((_req, res) => {
      res.json({ events: events.list(), currentEventId: String(events.getActive().id) });
    }),
  );

  router.get(
    '/events/:eventId',
    handle((req, res) => {
      const event = events.getById(events.resolveStrictEventId(req.params.eventId));
      res.json({
        event: {
          eventId: event.settings.eventId,
          eventName: event.settings.eventName,
          status: event.status,
          acceptingSessions: event.settings.acceptingSessions,
        },
      });
    }),
  );

  router.get(
    '/settings',
    handle((req, res) => {
      res.json({ settings: events.getById(events.resolveEventId(query(req, 'eventId'))).settings });
    }),
  );

  router.get(
    '/leaderboard',
    handle((req, res) => {
      res.json(
        leaderboard.leaderboard({
          eventId: query(req, 'eventId'),
          mode: query(req, 'mode'),
          difficulty: query(req, 'difficulty'),
          limit: query(req, 'limit'),
        }),
      );
    }),
  );

  router.post(
    '/rewards/claims',
    json,
    handle((req, res) => {
      const { claim, created } = rewards.claim(body(req).sessionId, readBearerToken(req));
      res.status(created ? 201 : 200).json({ claim });
    }),
  );

  router.get(
    '/admin/settings',
    requireAdmin,
    handle((req, res) => {
      res.json({ settings: events.getById(events.resolveEventId(query(req, 'eventId'))).settings });
    }),
  );

  router.put(
    '/admin/settings',
    requireAdmin,
    json,
    handle((req, res) => {
      const payload = body(req);
      res.json({ settings: events.updateSettings(payload, query(req, 'eventId') ?? payload.eventId) });
    }),
  );

  router.get(
    '/admin/events',
    requireAdmin,
    handle((_req, res) => {
      res.json({ events: events.list() });
    }),
  );

  router.post(
    '/admin/events',
    requireAdmin,
    json,
    handle((req, res) => {
      res.status(201).json({ settings: events.create(body(req).eventName) });
    }),
  );

  router.post(
    '/admin/events/:eventId/select',
    requireAdmin,
    handle((req, res) => {
      res.json({ settings: events.select(req.params.eventId) });
    }),
  );

  router.post(
    '/admin/events/:eventId/close',
    requireAdmin,
    handle((req, res) => {
      res.json({ settings: events.close(req.params.eventId) });
    }),
  );

  router.post(
    '/admin/events/reset',
    requireAdmin,
    json,
    handle((req, res) => {
      res.status(201).json({ settings: events.reset(body(req).eventName) });
    }),
  );

  router.get(
    '/admin/rewards',
    requireAdmin,
    handle((req, res) => {
      res.json(rewards.inventory(query(req, 'eventId')));
    }),
  );

  router.post(
    '/admin/rewards',
    requireAdmin,
    json,
    handle((req, res) => {
      res.status(201).json({ reward: rewards.createReward(body(req)) });
    }),
  );

  router.put(
    '/admin/rewards/config',
    requireAdmin,
    json,
    handle((req, res) => {
      res.json(rewards.updateConfig(body(req)));
    }),
  );

  router.get(
    '/admin/claims',
    requireAdmin,
    handle((req, res) => {
      res.json({ claims: rewards.listClaims(query(req, 'eventId')) });
    }),
  );

  router.post(
    '/admin/claims/:claimId/confirm',
    requireAdmin,
    handle((req, res) => {
      res.json({ claim: rewards.confirm(req.params.claimId) });
    }),
  );

  router.get(
    '/admin/stats',
    requireAdmin,
    handle((req, res) => {
      res.json({ stats: leaderboard.stats(query(req, 'eventId')) });
    }),
  );

  router.get(
    '/admin/stats/export.csv',
    requireAdmin,
    handle((req, res) => {
      const csv = leaderboard.exportCsv(query(req, 'eventId'));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="codeorxplode-results.csv"');
      res.send(csv);
    }),
  );

  const bodyErrorHandler: ErrorRequestHandler = (error: { type?: string }, _req, res, next) => {
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'PAYLOAD_TOO_LARGE' });
    } else if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'INVALID_JSON' });
    } else {
      next(error);
    }
  };
  router.use(bodyErrorHandler);

  return router;
}
