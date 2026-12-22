import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  AI_TOOL_POLICY_CATALOG,
  evaluateGatewayAuthorization,
  roleAllowsApprovalDecision
} from './action-gateway.engine.ts';
import { SAMPLE_SUPPLIER_QUOTE_DOC } from './gateway-rag-storage.utils.ts';
import {
  RAG_EMBEDDING_DIM,
  RAG_EMBEDDING_MODEL,
  parseAndChunkDocument,
  searchRagChunks
} from './rag-document.engine.ts';

describe('Phase 8 AI Action Gateway Engine', () => {
  it('blocks viewer from DRAFT and APPROVAL_REQUIRED tools and logs immutable audit', () => {
    const draftRes = evaluateGatewayAuthorization({
      userId: 'usr_1',
      role: 'viewer',
      toolName: 'create_purchase_request_draft',
      title: 'Taslak Talep',
      description: 'Stok talebi',
      parameters: { productCode: 'PP001298', quantity: 50 }
    });
    assert.equal(draftRes.allowed, false);
    assert.equal(draftRes.status, 'DENIED');
    assert.equal(draftRes.audit.immutable, true);
    assert.equal(draftRes.audit.approvalStatus, 'DENIED');
    assert.equal(roleAllowsApprovalDecision('viewer'), false);
    assert.equal(roleAllowsApprovalDecision('procurement_manager'), true);
  });

  it('rejects raw SQL injection and excessive quantity/TRY limits', () => {
    const sqlRes = evaluateGatewayAuthorization({
      userId: 'usr_admin',
      role: 'admin',
      toolName: 'get_stock',
      title: 'Sorgu',
      description: 'Test',
      parameters: { filter: 'DROP TABLE ai_audit_logs' }
    });
    assert.equal(sqlRes.allowed, false);
    assert.match(sqlRes.reason, /SQL/i);

    const limitRes = evaluateGatewayAuthorization({
      userId: 'usr_mgr',
      role: 'procurement_manager',
      toolName: 'approve_purchase_order',
      title: 'Yüksek Tutarlı Sipariş',
      description: 'Limit testi',
      parameters: { quantity: 100, amount: 9_900_000 }
    });
    assert.equal(limitRes.allowed, false);
    assert.match(limitRes.reason, /limit/i);
  });

  it('queues APPROVAL_REQUIRED tools as PENDING_APPROVAL for authorized managers', () => {
    const res = evaluateGatewayAuthorization({
      userId: 'usr_mgr',
      role: 'procurement_manager',
      toolName: 'approve_purchase_order',
      title: '5MM SAC Sipariş Onayı',
      description: 'Emniyet stok altı tedarik',
      parameters: { productCode: 'PP001298', productName: '5MM SAC', quantity: 250, amount: 120_000 }
    });
    assert.equal(res.allowed, true);
    assert.equal(res.status, 'PENDING_APPROVAL');
    assert.ok(res.approval);
    assert.equal(res.approval?.status, 'PENDING_APPROVAL');
  });

  it('keeps TypeScript tool catalog synchronized with Python action_gateway.py', () => {
    const py = `${readFileSync(resolve('services/ai-service/gateway/action_gateway.py'), 'utf8')}\n${readFileSync(resolve('services/ai-service/gateway/catalog.py'), 'utf8')}`;
    for (const tool of AI_TOOL_POLICY_CATALOG) {
      assert.ok(py.includes(`"${tool.name}": "${tool.tier}"`), `Missing or mismatched tool in Python: ${tool.name}`);
    }
  });
});

describe('Phase 9 RAG Document Engine', () => {
  it('extracts multi-page quote rows, creates 384d vectors, and excludes REJECTED documents', () => {
    const parsed = parseAndChunkDocument({ ...SAMPLE_SUPPLIER_QUOTE_DOC, uploadedBy: 'tester' });
    assert.equal(parsed.document.pageCount, 2);
    assert.equal(parsed.document.embeddingDimension, RAG_EMBEDDING_DIM);
    assert.equal(parsed.document.verificationStatus, 'PENDING_VERIFICATION');
    assert.equal(parsed.document.extractedRows.length, 3);
    assert.ok(parsed.document.extractedRows.some(r => r.productCode === 'PP001298' && r.unitPrice === 4280.5));
    assert.equal(parsed.document.extractedRows.some(r => r.productCode === 'TEK'), false);
    assert.equal(parsed.chunks[0].vector.length, 384);

    const hitsBefore = searchRagChunks(parsed.chunks, [parsed.document], '5MM SAC LEVHA fiyat', 5);
    assert.ok(hitsBefore.length >= 1);
    assert.equal(hitsBefore[0].pageNumber, 1);

    const rejectedDoc = { ...parsed.document, verificationStatus: 'REJECTED' as const };
    const hitsRejected = searchRagChunks(parsed.chunks, [rejectedDoc], '5MM SAC LEVHA fiyat', 5);
    assert.equal(hitsRejected.length, 0);
  });

  it('aligns honest RAG embedding model, durable persistence & verification states with Python', () => {
    const py = `${readFileSync(resolve('services/ai-service/rag/document_engine.py'), 'utf8')}\n${readFileSync(resolve('services/ai-service/rag/chunker.py'), 'utf8')}`;
    assert.ok(py.includes('lexical-hash-v1'));
    assert.ok(py.includes('create_rag_repository'));
    assert.equal(RAG_EMBEDDING_MODEL, 'lexical-hash-v1');
    assert.ok(py.includes('PENDING_VERIFICATION'));
    assert.ok(py.includes('VERIFIED'));
    assert.ok(py.includes('REJECTED'));
  });
});
