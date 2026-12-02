import express, { NextFunction, Request, Response } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { ensureSchema, getSql } from './db';
import { drawCycle } from './draw';
import {
  compare,
  cookieOpts,
  hash,
  ORG_COOKIE,
  ORG_MAX_AGE,
  P_COOKIE,
  P_MAX_AGE,
  requireOrg,
  signToken,
  verifyToken,
} from './auth';

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown;

const wrap =
  (fn: Handler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch((err) => {
        console.error(err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Erro interno do servidor' });
        }
      });
  };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ATTEMPTS = 5;
const LOCKED_MSG = 'Acesso bloqueado. Peça ao organizador para redefinir seu PIN.';

const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());

const SUMMARY_COLUMNS = `
  g.id, g.name, g.gift_limit_cents, to_char(g.event_date, 'YYYY-MM-DD') AS event_date,
  g.status, g.invite_token, g.created_at,
  (SELECT count(*) FROM participants p WHERE p.group_id = g.id) AS participant_count,
  (SELECT count(p.first_access_at) FROM participants p WHERE p.group_id = g.id) AS accessed_count
`;

function toSummary(r: Record<string, any>) {
  return {
    id: r['id'],
    name: r['name'],
    giftLimitCents: Number(r['gift_limit_cents']),
    eventDate: r['event_date'] ?? null,
    status: 'drawn' as const,
    inviteToken: r['invite_token'],
    participantCount: Number(r['participant_count']),
    accessedCount: Number(r['accessed_count']),
    createdAt: iso(r['created_at']),
  };
}

function toWish(r: Record<string, any>) {
  return {
    position: Number(r['position']),
    description: r['description'],
    link: r['link'] ?? null,
  };
}

export const apiRouter = express.Router();

apiRouter.use(
  wrap(async (_req, _res, next) => {
    await ensureSchema();
    next();
  }),
);

// Organizer auth

apiRouter.post(
  '/auth/register',
  wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'E-mail inválido' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres' });
    }
    const sql = getSql();
    const passwordHash = await hash(password);
    const rows = await sql.query(
      `INSERT INTO organizers (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id, email`,
      [email, passwordHash],
    );
    if (rows.length === 0) {
      return res.status(409).json({ error: 'E-mail já cadastrado' });
    }
    const org = rows[0];
    const token = await signToken({ typ: 'org', sub: org['id'] }, '7d');
    res.cookie(ORG_COOKIE, token, cookieOpts(ORG_MAX_AGE));
    return res.json({ id: org['id'], email: org['email'] });
  }),
);

apiRouter.post(
  '/auth/login',
  wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const sql = getSql();
    const rows = await sql.query(
      `SELECT id, email, password_hash FROM organizers WHERE email = $1`,
      [email],
    );
    const org = rows[0];
    if (!org || !(await compare(password, org['password_hash']))) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos' });
    }
    const token = await signToken({ typ: 'org', sub: org['id'] }, '7d');
    res.cookie(ORG_COOKIE, token, cookieOpts(ORG_MAX_AGE));
    return res.json({ id: org['id'], email: org['email'] });
  }),
);

apiRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie(ORG_COOKIE, cookieOpts());
  res.json({ ok: true });
});

apiRouter.get(
  '/auth/me',
  wrap(requireOrg),
  wrap(async (_req, res) => {
    const rows = await getSql().query(`SELECT id, email FROM organizers WHERE id = $1`, [
      res.locals['orgId'],
    ]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Não autenticado' });
    }
    return res.json({ id: rows[0]['id'], email: rows[0]['email'] });
  }),
);

// Groups

apiRouter.get(
  '/groups',
  wrap(requireOrg),
  wrap(async (_req, res) => {
    const rows = await getSql().query(
      `SELECT ${SUMMARY_COLUMNS} FROM groups g WHERE g.organizer_id = $1 ORDER BY g.created_at DESC`,
      [res.locals['orgId']],
    );
    res.json(rows.map(toSummary));
  }),
);

apiRouter.post(
  '/groups',
  wrap(requireOrg),
  wrap(async (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'O nome do grupo é obrigatório' });
    }
    const giftLimitCents = body.giftLimitCents;
    if (!Number.isInteger(giftLimitCents) || giftLimitCents <= 0) {
      return res.status(400).json({ error: 'O valor limite do presente deve ser maior que zero' });
    }
    let eventDate: string | null = null;
    if (body.eventDate != null && body.eventDate !== '') {
      if (typeof body.eventDate !== 'string' || !DATE_RE.test(body.eventDate)) {
        return res.status(400).json({ error: 'Data do evento inválida' });
      }
      eventDate = body.eventDate;
    }
    if (!Array.isArray(body.participants)) {
      return res.status(400).json({ error: 'Informe a lista de participantes' });
    }
    const names: string[] = body.participants
      .filter((p: unknown) => typeof p === 'string')
      .map((p: string) => p.trim())
      .filter((p: string) => p.length > 0);
    if (names.length < 3) {
      return res.status(400).json({ error: 'São necessários pelo menos 3 participantes' });
    }
    const seen = new Set<string>();
    for (const n of names) {
      const key = n.toLowerCase();
      if (seen.has(key)) {
        return res.status(400).json({ error: `Nome duplicado: ${n}` });
      }
      seen.add(key);
    }

    const groupId = randomUUID();
    const ids = names.map(() => randomUUID());
    const inviteToken = randomBytes(16).toString('base64url');
    const pairs = drawCycle(ids);

    const sql = getSql();
    const results = await sql.transaction([
      sql.query(
        `INSERT INTO groups (id, organizer_id, name, gift_limit_cents, event_date, invite_token)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, gift_limit_cents, to_char(event_date, 'YYYY-MM-DD') AS event_date,
                   status, invite_token, created_at`,
        [groupId, res.locals['orgId'], name, giftLimitCents, eventDate, inviteToken],
      ),
      sql.query(
        `INSERT INTO participants (id, group_id, name)
         SELECT u.id, $1, u.name FROM unnest($2::uuid[], $3::text[]) AS u(id, name)`,
        [groupId, ids, names],
      ),
      sql.query(
        `INSERT INTO assignments (group_id, giver_id, receiver_id)
         SELECT $1, u.g, u.r FROM unnest($2::uuid[], $3::uuid[]) AS u(g, r)`,
        [groupId, pairs.map((p) => p[0]), pairs.map((p) => p[1])],
      ),
    ]);
    const row = (results[0] as Record<string, any>[])[0];
    return res.json(toSummary({ ...row, participant_count: names.length, accessed_count: 0 }));
  }),
);

apiRouter.get(
  '/groups/:id',
  wrap(requireOrg),
  wrap(async (req, res) => {
    const id = String(req.params['id']);
    if (!UUID_RE.test(id)) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const sql = getSql();
    const groups = await sql.query(
      `SELECT ${SUMMARY_COLUMNS} FROM groups g WHERE g.id = $1 AND g.organizer_id = $2`,
      [id, res.locals['orgId']],
    );
    if (groups.length === 0) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const participants = await sql.query(
      `SELECT p.id, p.name, p.pin_hash IS NOT NULL AS has_pin, p.first_access_at,
              (SELECT count(*) FROM wishes w WHERE w.participant_id = p.id) AS wish_count
       FROM participants p WHERE p.group_id = $1 ORDER BY p.name`,
      [id],
    );
    return res.json({
      ...toSummary(groups[0]),
      participants: participants.map((p) => ({
        id: p['id'],
        name: p['name'],
        hasPin: !!p['has_pin'],
        firstAccessAt: iso(p['first_access_at']),
        wishCount: Number(p['wish_count']),
      })),
    });
  }),
);

apiRouter.post(
  '/groups/:id/participants/:pid/reset-pin',
  wrap(requireOrg),
  wrap(async (req, res) => {
    const id = String(req.params['id']);
    const pid = String(req.params['pid']);
    if (!UUID_RE.test(id) || !UUID_RE.test(pid)) {
      return res.status(404).json({ error: 'Participante não encontrado' });
    }
    const rows = await getSql().query(
      `UPDATE participants p SET pin_hash = NULL, failed_attempts = 0
       FROM groups g
       WHERE p.id = $1 AND p.group_id = $2 AND g.id = p.group_id AND g.organizer_id = $3
       RETURNING p.id`,
      [pid, id, res.locals['orgId']],
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Participante não encontrado' });
    }
    return res.json({ ok: true });
  }),
);

apiRouter.delete(
  '/groups/:id',
  wrap(requireOrg),
  wrap(async (req, res) => {
    const id = String(req.params['id']);
    if (!UUID_RE.test(id)) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const rows = await getSql().query(
      `DELETE FROM groups WHERE id = $1 AND organizer_id = $2 RETURNING id`,
      [id, res.locals['orgId']],
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    return res.json({ ok: true });
  }),
);

// Participant

async function loadGroupByToken(token: string) {
  const rows = await getSql().query(
    `SELECT id, name, gift_limit_cents, to_char(event_date, 'YYYY-MM-DD') AS event_date
     FROM groups WHERE invite_token = $1`,
    [token],
  );
  return rows[0] ?? null;
}

async function requireParticipant(req: Request, group: Record<string, any>) {
  const payload = await verifyToken(req.cookies?.[P_COOKIE]);
  if (!payload || payload['typ'] !== 'p' || payload['groupId'] !== group['id']) {
    return null;
  }
  const rows = await getSql().query(
    `SELECT id, name FROM participants WHERE id = $1 AND group_id = $2`,
    [payload['participantId'], group['id']],
  );
  return rows[0] ?? null;
}

apiRouter.get(
  '/g/:token',
  wrap(async (req, res) => {
    const group = await loadGroupByToken(String(req.params['token']));
    if (!group) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const participants = await getSql().query(
      `SELECT id, name, pin_hash IS NOT NULL AS has_pin FROM participants
       WHERE group_id = $1 ORDER BY name`,
      [group['id']],
    );
    return res.json({
      groupName: group['name'],
      giftLimitCents: Number(group['gift_limit_cents']),
      eventDate: group['event_date'] ?? null,
      participants: participants.map((p) => ({
        id: p['id'],
        name: p['name'],
        hasPin: !!p['has_pin'],
      })),
    });
  }),
);

apiRouter.post(
  '/g/:token/enter',
  wrap(async (req, res) => {
    const group = await loadGroupByToken(String(req.params['token']));
    if (!group) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const participantId = String(req.body?.participantId ?? '');
    const pin = String(req.body?.pin ?? '');
    if (!/^\d{4}$/.test(pin)) {
      return res.status(400).json({ error: 'O PIN deve ter 4 dígitos' });
    }
    if (!UUID_RE.test(participantId)) {
      return res.status(404).json({ error: 'Participante não encontrado' });
    }
    const sql = getSql();
    const rows = await sql.query(
      `SELECT id, pin_hash, failed_attempts FROM participants WHERE id = $1 AND group_id = $2`,
      [participantId, group['id']],
    );
    const p = rows[0];
    if (!p) {
      return res.status(404).json({ error: 'Participante não encontrado' });
    }
    if (Number(p['failed_attempts']) >= MAX_ATTEMPTS) {
      return res.status(423).json({ error: LOCKED_MSG });
    }

    let authenticated = false;
    if (!p['pin_hash']) {
      const pinHash = await hash(pin);
      const set = await sql.query(
        `UPDATE participants
         SET pin_hash = $1, failed_attempts = 0, first_access_at = coalesce(first_access_at, now())
         WHERE id = $2 AND pin_hash IS NULL RETURNING id`,
        [pinHash, participantId],
      );
      authenticated = set.length > 0;
      if (!authenticated) {
        const again = await sql.query(
          `SELECT pin_hash, failed_attempts FROM participants WHERE id = $1`,
          [participantId],
        );
        p['pin_hash'] = again[0]?.['pin_hash'];
      }
    }

    if (!authenticated) {
      if (p['pin_hash'] && (await compare(pin, p['pin_hash']))) {
        await sql.query(
          `UPDATE participants
           SET failed_attempts = 0, first_access_at = coalesce(first_access_at, now())
           WHERE id = $1`,
          [participantId],
        );
      } else {
        const upd = await sql.query(
          `UPDATE participants SET failed_attempts = failed_attempts + 1
           WHERE id = $1 RETURNING failed_attempts`,
          [participantId],
        );
        const attempts = Number(upd[0]?.['failed_attempts'] ?? MAX_ATTEMPTS);
        if (attempts >= MAX_ATTEMPTS) {
          return res.status(423).json({ error: LOCKED_MSG });
        }
        return res
          .status(401)
          .json({ error: `PIN incorreto. Restam ${MAX_ATTEMPTS - attempts} tentativa(s).` });
      }
    }

    const token = await signToken(
      { typ: 'p', groupId: group['id'], participantId },
      '30d',
    );
    res.cookie(P_COOKIE, token, cookieOpts(P_MAX_AGE));
    return res.json({ ok: true });
  }),
);

apiRouter.get(
  '/g/:token/me',
  wrap(async (req, res) => {
    const group = await loadGroupByToken(String(req.params['token']));
    if (!group) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const me = await requireParticipant(req, group);
    if (!me) {
      return res.status(401).json({ error: 'Sessão inválida' });
    }
    const sql = getSql();
    const myWishes = await sql.query(
      `SELECT position, description, link FROM wishes WHERE participant_id = $1 ORDER BY position`,
      [me['id']],
    );
    const receivers = await sql.query(
      `SELECT p.id, p.name FROM assignments a JOIN participants p ON p.id = a.receiver_id
       WHERE a.giver_id = $1`,
      [me['id']],
    );
    const receiver = receivers[0];
    if (!receiver) {
      return res.status(404).json({ error: 'Sorteio não encontrado' });
    }
    const receiverWishes = await sql.query(
      `SELECT position, description, link FROM wishes WHERE participant_id = $1 ORDER BY position`,
      [receiver['id']],
    );
    return res.json({
      me: { id: me['id'], name: me['name'] },
      myWishes: myWishes.map(toWish),
      receiver: {
        id: receiver['id'],
        name: receiver['name'],
        wishes: receiverWishes.map(toWish),
      },
      groupName: group['name'],
      giftLimitCents: Number(group['gift_limit_cents']),
      eventDate: group['event_date'] ?? null,
    });
  }),
);

apiRouter.put(
  '/g/:token/me/wishes',
  wrap(async (req, res) => {
    const group = await loadGroupByToken(String(req.params['token']));
    if (!group) {
      return res.status(404).json({ error: 'Grupo não encontrado' });
    }
    const me = await requireParticipant(req, group);
    if (!me) {
      return res.status(401).json({ error: 'Sessão inválida' });
    }
    const input = req.body?.wishes;
    if (!Array.isArray(input)) {
      return res.status(400).json({ error: 'Lista de desejos inválida' });
    }
    const cleaned = input
      .map((w: any) => ({
        description: typeof w?.description === 'string' ? w.description.trim() : '',
        link: typeof w?.link === 'string' && w.link.trim() ? w.link.trim() : null,
      }))
      .filter((w) => w.description.length > 0);
    if (cleaned.length > 3) {
      return res.status(400).json({ error: 'Máximo de 3 desejos' });
    }
    for (const w of cleaned) {
      if (w.description.length > 500) {
        return res.status(400).json({ error: 'A descrição deve ter no máximo 500 caracteres' });
      }
      if (w.link && w.link.length > 1000) {
        return res.status(400).json({ error: 'O link deve ter no máximo 1000 caracteres' });
      }
    }
    const wishes = cleaned.map((w, i) => ({ position: i + 1, ...w }));
    const sql = getSql();
    const queries = [sql.query(`DELETE FROM wishes WHERE participant_id = $1`, [me['id']])];
    if (wishes.length > 0) {
      queries.push(
        sql.query(
          `INSERT INTO wishes (participant_id, position, description, link)
           SELECT $1, u.pos, u.description, u.link
           FROM unnest($2::smallint[], $3::text[], $4::text[]) AS u(pos, description, link)`,
          [
            me['id'],
            wishes.map((w) => w.position),
            wishes.map((w) => w.description),
            wishes.map((w) => w.link),
          ],
        ),
      );
    }
    await sql.transaction(queries);
    return res.json({ wishes });
  }),
);

apiRouter.post('/g/:token/logout', (_req, res) => {
  res.clearCookie(P_COOKIE, cookieOpts());
  res.json({ ok: true });
});

apiRouter.use((_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

export function jsonErrorHandler(err: any, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    return next(err);
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Erro interno do servidor' });
}
