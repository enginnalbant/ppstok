import { boolean, char, index, integer, jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const aiGatewayApprovals = pgTable(
  'ai_gateway_approvals',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    scopeId: varchar('scope_id', { length: 128 }).notNull().default('default'),
    toolName: varchar('tool_name', { length: 120 }).notNull(),
    requestedBy: varchar('requested_by', { length: 120 }).notNull(),
    requestedRole: varchar('requested_role', { length: 40 }).notNull(),
    parametersJson: jsonb('parameters_json').$type<Record<string, unknown>>().notNull().default({}),
    status: varchar('status', { length: 32 }).notNull().default('PENDING_APPROVAL'),
    correlationId: varchar('correlation_id', { length: 128 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: varchar('decided_by', { length: 120 }),
    decisionNote: text('decision_note')
  },
  (t) => [index('idx_ai_gateway_approvals_scope_status').on(t.scopeId, t.status, t.createdAt)]
);

export const aiDocuments = pgTable(
  'ai_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    fileName: varchar('file_name', { length: 260 }).notNull(),
    mimeType: varchar('mime_type', { length: 120 }).notNull(),
    fileSha256: char('file_sha256', { length: 64 }).notNull().unique(),
    storageUri: varchar('storage_uri', { length: 500 }).notNull(),
    pageCount: integer('page_count').notNull().default(1),
    relatedEntityType: varchar('related_entity_type', { length: 64 }),
    relatedEntityId: varchar('related_entity_id', { length: 128 }),
    parseStatus: varchar('parse_status', { length: 32 }).notNull().default('PENDING'),
    extractedMetaJson: jsonb('extracted_meta_json').$type<Record<string, unknown>>().notNull().default({}),
    uploadedBy: varchar('uploaded_by', { length: 120 }).notNull(),
    scopeId: varchar('scope_id', { length: 128 }).notNull().default('default'),
    allowedRoles: text('allowed_roles')
      .array()
      .notNull()
      .default(sql`ARRAY['viewer','operator','procurement_manager','finance_manager','admin']::text[]`),
    sourceVersion: integer('source_version').notNull().default(1),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isSuperseded: boolean('is_superseded').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [index('idx_ai_documents_scope_freshness').on(t.scopeId, t.parseStatus, t.isSuperseded, t.createdAt)]
);

export const aiAuditLogs = pgTable('ai_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: varchar('user_id', { length: 120 }).notNull(),
  aiSessionId: varchar('ai_session_id', { length: 128 }).notNull(),
  toolName: varchar('tool_name', { length: 120 }).notNull(),
  action: varchar('action', { length: 80 }).notNull(),
  parametersJson: jsonb('parameters_json').$type<Record<string, unknown>>().notNull().default({}),
  approvalStatus: varchar('approval_status', { length: 24 }).notNull(),
  resultSummary: text('result_summary').notNull(),
  relatedEntityIds: text('related_entity_ids').array().notNull().default(sql`'{}'::text[]`),
  correlationId: varchar('correlation_id', { length: 128 }).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull()
});
