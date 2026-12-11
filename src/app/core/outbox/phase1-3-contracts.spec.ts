import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const EXPECTED_AI_TABLES = [
  'ai_conversations',
  'ai_messages',
  'ai_memory',
  'ai_user_preferences',
  'ai_embeddings',
  'ai_documents',
  'ai_document_chunks',
  'ai_activity_events',
  'ai_feedback',
  'ai_learned_rules',
  'ai_training_examples',
  'ai_evaluation_datasets',
  'ai_evaluation_runs',
  'ai_model_versions',
  'ai_model_configs',
  'ai_training_jobs',
  'ai_tool_calls',
  'ai_tool_results',
  'ai_suggestions',
  'ai_prompt_versions',
  'ai_audit_logs'
] as const;

const EXPECTED_CORE_TABLES = [
  'products',
  'product_categories',
  'units',
  'warehouses',
  'warehouse_locations',
  'stock_items',
  'stock_movements',
  'stock_reservations',
  'business_partners',
  'suppliers',
  'customers',
  'current_accounts',
  'account_transactions',
  'invoices',
  'payments',
  'payment_allocations',
  'purchase_requests',
  'supplier_quotes',
  'purchase_orders',
  'goods_receipts',
  'subcontractors',
  'subcontract_orders',
  'subcontract_materials',
  'workflow_approvals',
  'reminders',
  'notifications',
  'integration_outbox'
] as const;

describe('Phase 2 & 3 — Core/AI Schema Isolation & Infrastructure Contracts', () => {
  it('defines all 21 isolated AI DB tables, pgvector HNSW indexes, and immutable audit trigger', () => {
    const sql = read('database/ai/001_ai_schema.sql');
    assert.match(sql, /CREATE EXTENSION IF NOT EXISTS vector;/);
    assert.match(sql, /vector\(384\)/);
    assert.match(sql, /USING hnsw \(embedding vector_cosine_ops\)/);
    assert.match(sql, /CREATE TRIGGER trg_ai_audit_immutable/);

    for (const table of EXPECTED_AI_TABLES) {
      assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`), `Missing AI table: ${table}`);
    }
    for (const forbiddenCore of ['stock_movements', 'purchase_orders', 'account_transactions']) {
      assert.doesNotMatch(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${forbiddenCore}\\b`));
    }
  });

  it('defines all Core DB tables including integration_outbox with zero ai_* tables', () => {
    const sql = read('database/core/001_core_schema.sql');
    for (const table of EXPECTED_CORE_TABLES) {
      assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`), `Missing Core table: ${table}`);
    }
    assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS ai_/);
  });

  it('enforces container, volume, port, and network isolation in docker-compose.yml', () => {
    const compose = read('docker-compose.yml');
    assert.match(compose, /core-postgres:/);
    assert.match(compose, /ai-postgres:/);
    assert.match(compose, /pgvector\/pgvector:pg16/);
    assert.match(compose, /core_pgdata:/);
    assert.match(compose, /ai_pgdata:/);
    assert.match(compose, /core-net:/);
    assert.match(compose, /ai-net:/);
    assert.match(compose, /127\.0\.0\.1:\$\{CORE_DB_PORT:-5432\}:5432/);
    assert.match(compose, /127\.0\.0\.1:\$\{AI_DB_PORT:-5433\}:5432/);
  });

  it('keeps .env.example free of hardcoded secrets', () => {
    const envExample = read('.env.example');
    assert.match(envExample, /^CORE_DB_PASSWORD=$/m);
    assert.match(envExample, /^AI_DB_PASSWORD=$/m);
    assert.match(envExample, /^CORE_API_INTERNAL_TOKEN=$/m);
  });

  it('registers integrationOutbox in firebase-blueprint.json and enforces delete-deny in firestore.rules', () => {
    const bp = JSON.parse(read('firebase-blueprint.json')) as {
      entities: Record<string, unknown>;
      firestore: Record<string, unknown>;
    };
    assert.ok(bp.entities['IntegrationOutboxEvent']);
    assert.ok(bp.firestore['integrationOutbox']);

    const rules = read('firestore.rules');
    assert.match(rules, /function isValidIntegrationOutboxEvent\(d\)/);
    assert.match(rules, /match \/integrationOutbox\/\{id\}/);
    assert.match(rules, /allow delete: if false; \/\/ Event history must never be deleted/);
  });
});
