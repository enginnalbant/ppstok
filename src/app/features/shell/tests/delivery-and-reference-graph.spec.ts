import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  SHELL_FEATURE_FLAGS,
  evaluateWorkspacePreferenceMigration,
  isFlagEligibleForCohort,
  resolveRollbackRoute
} from '../delivery/rollout-rollback-safety.utils';
import {
  DELIVERY_WAVE_BACKLOG,
  FRONTEND_RISK_REGISTER,
  auditRiskRegister,
  validateWaveDependencies
} from '../delivery/delivery-roadmap-risk.utils';
import {
  routeDesignReferenceQuery,
  validateReferenceGraphIntegrity
} from '../delivery/reference-graph-query.utils';

describe('09-delivery: Rollout Flags, Rollback Safety & Migration', () => {
  it('defines all 5 shell flags defaulting safe and preserves active route on rollback', () => {
    assert.equal(Object.keys(SHELL_FEATURE_FLAGS).length, 5);
    assert.equal(isFlagEligibleForCohort('shell-v2', 'internal-test'), false);
    assert.equal(isFlagEligibleForCohort('shell-v2', 'internal-test', true), true);

    const rollback = resolveRollbackRoute('/inventory/stock-123');
    assert.equal(rollback.shellMode, 'legacy');
    assert.equal(rollback.targetUrl, '/inventory/stock-123?shell=legacy');
    assert.equal(rollback.businessDataUntouched, true);

    const kept = evaluateWorkspacePreferenceMigration(1, 1);
    assert.equal(kept.action, 'kept');

    const incompatible = evaluateWorkspacePreferenceMigration(99, 1);
    assert.equal(incompatible.action, 'reset-presentation-only');
    assert.equal(incompatible.businessDataUntouched, true);
    assert.equal(incompatible.recoverySnapshotStored, true);
  });

  it('validates 8-wave dependency graph and P0/P1 risk register completeness', () => {
    assert.equal(DELIVERY_WAVE_BACKLOG.length, 8);
    const waveAudit = validateWaveDependencies(DELIVERY_WAVE_BACKLOG);
    assert.equal(waveAudit.valid, true);
    assert.deepEqual(waveAudit.errors, []);

    assert.ok(FRONTEND_RISK_REGISTER.length >= 5);
    const riskAudit = auditRiskRegister(FRONTEND_RISK_REGISTER);
    assert.equal(riskAudit.passed, true);
    assert.deepEqual(riskAudit.gaps, []);
  });
});

describe('10-references: Narrow AI Routing & Curated Reference Graph Integrity', () => {
  it('routes window drag, glass card, and font queries narrowly without excluded paths', () => {
    const drag = routeDesignReferenceQuery('window drag');
    assert.equal(drag.intentCategory, 'shell-window-interaction');
    assert.ok(drag.referencePaths.length >= 2 && drag.referencePaths.length <= 6);
    assert.ok(drag.ppstokTargetDocs.some(d => d.includes('accessibility-interaction')));

    const glass = routeDesignReferenceQuery('glass card');
    assert.equal(glass.intentCategory, 'liquid-glass-surface');
    assert.ok(glass.referencePaths.some(p => p.includes('glasscn-components')));
    assert.ok(glass.referencePaths.some(p => p.includes('liquidGL/package')));
    assert.ok(glass.referencePaths.every(p => !p.includes('references/hig/') && !p.includes('liquidGL/assets/')));

    const font = routeDesignReferenceQuery('font typography');
    assert.equal(font.intentCategory, 'typography-and-color');
    assert.ok(font.ppstokTargetDocs.some(d => d.includes('font-manifest.json')));
  });

  it('validates docs/frontend-design/reference-graph.json has zero dangling edges or excluded assets', () => {
    const graphPath = join(process.cwd(), 'docs', 'frontend-design', 'reference-graph.json');
    const rawGraph = JSON.parse(readFileSync(graphPath, 'utf8'));
    const report = validateReferenceGraphIntegrity(rawGraph);
    assert.equal(report.valid, true, `Graph integrity errors: ${report.errors.join('; ')}`);
    assert.ok(report.nodeCount > 0);
    assert.ok(report.edgeCount > 0);
  });
});
