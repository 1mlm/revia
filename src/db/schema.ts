/**
 * REVIA database schema (SQLite via libSQL, managed with Drizzle).
 * Found items and their sealed details live in separate tables; no public route ever selects from them.
 */
import { sqliteTable, blob, text, integer, real, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

const now = () => Date.now();

/* ---------- reference geography (seeded with real Moroccan infrastructure) ---------- */
export const cities = sqliteTable('cities', {
  id: text('id').primaryKey(), // slug, e.g. "tangier"
  name: text('name').notNull(),
  region: text('region').notNull(),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
});

export const stations = sqliteTable('stations', {
  id: text('id').primaryKey(), // e.g. "tanger-ville"
  name: text('name').notNull(),
  cityId: text('city_id').notNull().references(() => cities.id),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
});

export const railEdges = sqliteTable('rail_edges', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  a: text('a').notNull().references(() => stations.id),
  b: text('b').notNull().references(() => stations.id),
  line: text('line').notNull(), // "Al Boraq" | "Conventional"
  km: real('km').notNull(),
});

export const points = sqliteTable('points', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(), // Station desk, Campus security, Airport desk, Partner shop...
  cityId: text('city_id').notNull().references(() => cities.id),
  stationId: text('station_id').references(() => stations.id),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  openMin: integer('open_min').notNull().default(360), // minutes after midnight, local time
  closeMin: integer('close_min').notNull().default(1320),
  is247: integer('is_247', { mode: 'boolean' }).notNull().default(false),
  venueName: text('venue_name'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

/* ---------- people ---------- */
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull(),
  name: text('name').notNull(),
  passHash: text('pass_hash').notNull(),
  role: text('role').notNull(), // MEMBER | STAFF | VENUE | ADMIN
  pointId: text('point_id').references(() => points.id), // staff
  venueName: text('venue_name'), // venue clients
  homeCityId: text('home_city_id').references(() => cities.id),
  karma: integer('karma').notNull().default(0), // non-cashable reputation
  failedProofs: integer('failed_proofs').notNull().default(0),
  flagged: integer('flagged', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().$defaultFn(now),
}, (t) => [uniqueIndex('users_username').on(t.username)]);

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(), // sha256 of the cookie token
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at').notNull(),
});

/* ---------- found items (private custody records) ---------- */
export const foundItems = sqliteTable('found_items', {
  id: text('id').primaryKey(),
  code: text('code').notNull(), // human reference, e.g. RV-TNG-0007
  pointId: text('point_id').notNull().references(() => points.id),
  finderId: text('finder_id').notNull().references(() => users.id),
  imagePath: text('image_path').notNull(),
  imageMime: text('image_mime').notNull(),
  category: text('category').notNull(),
  colour: text('colour'),
  brand: text('brand'),
  visibleMarks: text('visible_marks', { mode: 'json' }).$type<string[]>().notNull().default([]),
  description: text('description').notNull().default(''),
  isDocument: integer('is_document', { mode: 'boolean' }).notNull().default(false),
  feeTier: text('fee_tier').notNull(), // FREE | A | B | C
  feeMad: integer('fee_mad').notNull(),
  status: text('status').notNull().default('CUSTODY'), // AWAITING_DROPOFF (finder still holds it) | CUSTODY (checked in at the point) | ROUTED_AUTHORITIES | RETURNED; reservation = reservedReportId
  reservedReportId: text('reserved_report_id'),
  foundAt: integer('found_at').notNull(),
  embedding: text('embedding', { mode: 'json' }).$type<number[] | null>(),
  aiModel: text('ai_model'),
  createdAt: integer('created_at').notNull().$defaultFn(now),
}, (t) => [index('items_point').on(t.pointId), index('items_status').on(t.status)]);

/** Never joined into claimant-facing queries. Readable only by intake staff of the custody point (and admins). */
export const sealedDetails = sqliteTable('sealed_details', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  itemId: text('item_id').notNull().references(() => foundItems.id, { onDelete: 'cascade' }),
  idx: integer('idx').notNull(),
  text: text('text').notNull(),
  editedBy: text('edited_by'),
  updatedAt: integer('updated_at').notNull().$defaultFn(now),
});

/* ---------- loss reports ---------- */
export const lossReports = sqliteTable('loss_reports', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  ownerId: text('owner_id').notNull().references(() => users.id),
  inputText: text('input_text'),
  audioPath: text('audio_path'),
  audioMime: text('audio_mime'),
  transcript: text('transcript'),
  detectedLang: text('detected_lang'),
  translationEn: text('translation_en'),
  translationFr: text('translation_fr'),
  category: text('category'),
  colour: text('colour'),
  brand: text('brand'),
  distinctiveMarks: text('distinctive_marks', { mode: 'json' }).$type<string[]>().notNull().default([]),
  isDocument: integer('is_document', { mode: 'boolean' }).notNull().default(false),
  isStolen: integer('is_stolen', { mode: 'boolean' }).notNull().default(false),
  locationMode: text('location_mode').notNull(), // MY_CITY | OTHER_CITY | TRIP | NOT_SURE
  homeCityId: text('home_city_id').references(() => cities.id),
  lostCityId: text('lost_city_id').references(() => cities.id),
  pinLat: real('pin_lat'),
  pinLon: real('pin_lon'),
  radiusKm: real('radius_km'),
  transport: text('transport'), // TRAIN | BUS | TAXI | WALKING
  originStationId: text('origin_station_id'),
  destStationId: text('dest_station_id'),
  originCityId: text('origin_city_id'),
  destCityId: text('dest_city_id'),
  routeStops: text('route_stops', { mode: 'json' }).$type<string[]>().notNull().default([]), // station ids or city ids
  routeGeometry: text('route_geometry', { mode: 'json' }).$type<[number, number][]>().notNull().default([]),
  timeFrom: integer('time_from').notNull(),
  timeTo: integer('time_to').notNull(),
  status: text('status').notNull().default('ACTIVE'), // NEEDS_INFO | ACTIVE | WATCH | PROOF | VERIFIED | HANDOVER | RETURNED | DOCUMENT_ROUTED | CLOSED
  followUps: text('follow_ups', { mode: 'json' }).$type<{ key: string; question: string }[]>().notNull().default([]),
  answers: text('answers', { mode: 'json' }).$type<Record<string, string>>().notNull().default({}),
  dayOffset: integer('day_offset').notNull().default(0), // "simulate widening" control
  embedding: text('embedding', { mode: 'json' }).$type<number[] | null>(),
  matchedItemId: text('matched_item_id'),
  proofStatus: text('proof_status').notNull().default('NONE'), // NONE | PENDING | PASSED | LOCKED
  fraudFlag: integer('fraud_flag', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().$defaultFn(now),
  updatedAt: integer('updated_at').notNull().$defaultFn(now),
}, (t) => [index('reports_owner').on(t.ownerId), index('reports_status').on(t.status)]);

export const matches = sqliteTable('matches', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  reportId: text('report_id').notNull().references(() => lossReports.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => foundItems.id, { onDelete: 'cascade' }),
  total: real('total').notNull(),
  sCategory: real('s_category').notNull(),
  sColour: real('s_colour').notNull(),
  sBrand: real('s_brand').notNull(),
  sPlace: real('s_place').notNull(),
  sTime: real('s_time').notNull(),
  semantic: real('semantic'),
  level: text('level').notNull(), // LOCAL | REGION | NATIONAL
  decision: text('decision').notNull(), // PROOF | WATCH | IGNORE
  updatedAt: integer('updated_at').notNull().$defaultFn(now),
}, (t) => [uniqueIndex('match_pair').on(t.reportId, t.itemId)]);

export const agentLogs = sqliteTable('agent_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  reportId: text('report_id').notNull().references(() => lossReports.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // INFO | DECISION | WARN
  title: text('title').notNull(),
  detail: text('detail').notNull().default(''),
  internal: integer('internal', { mode: 'boolean' }).notNull().default(false), // hidden from the claimant
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

/* ---------- proof, chat, handover ---------- */
export const proofAttempts = sqliteTable('proof_attempts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  reportId: text('report_id').notNull().references(() => lossReports.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull(),
  claimantId: text('claimant_id').notNull().references(() => users.id),
  answer: text('answer').notNull(),
  passed: integer('passed', { mode: 'boolean' }).notNull(),
  matchedCount: integer('matched_count').notNull(),
  feedback: text('feedback').notNull(),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  reportId: text('report_id').notNull().references(() => lossReports.id, { onDelete: 'cascade' }),
  senderId: text('sender_id').notNull().references(() => users.id),
  side: text('side').notNull(), // OWNER | FINDER
  text: text('text').notNull(),
  blocked: integer('blocked', { mode: 'boolean' }).notNull().default(false),
  reason: text('reason'),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

export const handovers = sqliteTable('handovers', {
  id: text('id').primaryKey(),
  reportId: text('report_id').notNull().references(() => lossReports.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => foundItems.id),
  mode: text('mode').notNull(), // POINT_PICKUP | TRANSFER | SAFE_SPOT | COURIER | PROXY
  destPointId: text('dest_point_id').references(() => points.id),
  proxyName: text('proxy_name'),
  deadline: integer('deadline'),
  feeMad: real('fee_mad').notNull().default(0),
  extraMad: real('extra_mad').notNull().default(0),
  tipMad: real('tip_mad').notNull().default(0),
  totalMad: real('total_mad').notNull().default(0),
  splitFinder: real('split_finder').notNull().default(0),
  splitPoint: real('split_point').notNull().default(0),
  splitRevia: real('split_revia').notNull().default(0),
  escrowState: text('escrow_state').notNull().default('UNPAID'), // UNPAID | ESCROW_HELD | RELEASED_ON_SCAN | AUTO_RELEASED_48H | DISPUTED | REFUNDED
  paymentRef: text('payment_ref'),
  code: text('code'), // 6-digit one-time code, only returned to the owner
  codeExpiresAt: integer('code_expires_at'),
  codeAttempts: integer('code_attempts').notNull().default(0),
  safeSpot: text('safe_spot', { mode: 'json' }).$type<{ name: string; lat: number; lon: number; kind: string } | null>(),
  windowStart: integer('window_start'),
  windowEnd: integer('window_end'),
  deliveredAt: integer('delivered_at'),
  releasedAt: integer('released_at'),
  releaseReason: text('release_reason'),
  verifiedBy: text('verified_by'),
  createdAt: integer('created_at').notNull().$defaultFn(now),
  updatedAt: integer('updated_at').notNull().$defaultFn(now),
}, (t) => [uniqueIndex('handover_report').on(t.reportId)]);

export const escrowEvents = sqliteTable('escrow_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  handoverId: text('handover_id').notNull().references(() => handovers.id, { onDelete: 'cascade' }),
  from: text('from_state').notNull(),
  to: text('to_state').notNull(),
  note: text('note').notNull().default(''),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

export const liveLocations = sqliteTable('live_locations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  handoverId: text('handover_id').notNull().references(() => handovers.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  side: text('side').notNull(),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  expiresAt: integer('expires_at').notNull(),
  updatedAt: integer('updated_at').notNull().$defaultFn(now),
}, (t) => [uniqueIndex('live_loc').on(t.handoverId, t.userId)]);

export const karmaEvents = sqliteTable('karma_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

export const payouts = sqliteTable('payouts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  handoverId: text('handover_id').notNull().references(() => handovers.id),
  party: text('party').notNull(), // FINDER | POINT | REVIA
  partyRef: text('party_ref'),
  amountMad: real('amount_mad').notNull(),
  createdAt: integer('created_at').notNull().$defaultFn(now),
});

/* ---------- monitoring ---------- */
/** One row per API request: feeds the technical KPI (error rate). No personal data is stored here. */
export const requestMetrics = sqliteTable('request_metrics', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  at: integer('at').notNull(),
  method: text('method').notNull(),
  path: text('path').notNull(), // ids replaced by :id
  status: integer('status').notNull(),
  ms: integer('ms').notNull(),
  /** true for expected "AI unavailable" answers (no key, free-tier busy, daily cap): not counted as errors */
  excluded: integer('excluded', { mode: 'boolean' }).notNull().default(false),
}, (t) => [index('req_at').on(t.at)]);

/** Eval runs posted by the eval workflow: feeds the agent KPI (eval pass rate). */
export const evalRuns = sqliteTable('eval_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  batchId: text('batch_id').notNull(),
  evalName: text('eval_name').notNull(),
  run: integer('run').notNull(),
  passed: integer('passed', { mode: 'boolean' }).notNull(),
  detail: text('detail').notNull().default(''),
  model: text('model').notNull().default(''),
  commit: text('commit').notNull().default(''),
  at: integer('at').notNull(),
}, (t) => [index('eval_batch').on(t.batchId)]);

/** Counters stored in the database so they survive restarts: login attempts, code guesses, daily AI allowance. */
export const counters = sqliteTable('counters', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: integer('reset_at').notNull(),
});

/** STORAGE_DRIVER=db: private uploads kept in the database itself (no extra storage account needed for a demo). */
export const files = sqliteTable('files', {
  key: text('key').primaryKey(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  data: blob('data', { mode: 'buffer' }).notNull(),
  createdAt: integer('created_at').notNull(),
});
