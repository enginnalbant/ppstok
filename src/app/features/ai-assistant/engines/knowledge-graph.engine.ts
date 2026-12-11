import type {
  BusinessKnowledgeGraph,
  GraphEdge,
  GraphNode,
  GraphNodeLabel,
  GraphRelationshipType,
  Warehouse
} from '../../../models';
import type { LiveBusinessSnapshot } from './ai-intent-router.utils';

export { computeGraphLayout, findNodeNeighborhood } from './knowledge-graph-layout.utils';

export function buildBusinessKnowledgeGraph(
  snap: LiveBusinessSnapshot,
  warehouses: Warehouse[] = [],
  maxPerDomain = 10
): BusinessKnowledgeGraph {
  const now = new Date().toISOString();
  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const putNode = (node: GraphNode): void => {
    if (node.sourceId.trim()) nodeMap.set(node.id, node);
  };
  const putEdge = (source: string, target: string, type: GraphRelationshipType, weight = 1): void => {
    if (!nodeMap.has(source) || !nodeMap.has(target)) return;
    const id = `${source}|${type}|${target}`;
    edgeMap.set(id, { id, source, target, type, weight });
  };

  const activeOrders = snap.orders.filter(o => !o.cancelled).slice(0, maxPerDomain);
  const referencedCodes = new Set<string>();
  activeOrders.forEach(o => (o.items || []).forEach(i => referencedCodes.add(i.productCode)));

  const prioritizedStocks = [
    ...snap.stocks.filter(s => referencedCodes.has(s.productCode)),
    ...snap.stocks.filter(s => !referencedCodes.has(s.productCode) && (s.safetyStock ?? 0) > 0 && (s.initialQty ?? 0) <= (s.safetyStock ?? 0)),
    ...snap.stocks
  ].filter((s, idx, arr) => arr.findIndex(x => x.id === s.id) === idx).slice(0, maxPerDomain);

  for (const wh of warehouses.slice(0, 4)) {
    putNode({
      id: `WAREHOUSE-${wh.id}`, label: 'Warehouse', sourceId: wh.id, sourceSystem: 'CORE_FIRESTORE',
      name: wh.name, subtitle: wh.code, sourceVersion: 1, lastSyncedAt: now,
      metadata: { code: wh.code, active: wh.active }
    });
  }
  const primaryWhId = warehouses[0] ? `WAREHOUSE-${warehouses[0].id}` : null;

  for (const st of prioritizedStocks) {
    const qty = Number(st.initialQty ?? 0);
    const min = Number(st.safetyStock ?? 0);
    const pid = `PRODUCT-${st.productCode}`;
    putNode({
      id: pid, label: 'Product', sourceId: st.id, sourceSystem: 'CORE_FIRESTORE',
      name: st.productName, subtitle: `${st.productCode} · ${qty}/${min} ${st.unit}`,
      riskTone: min > 0 && qty <= min ? 'danger' : 'normal',
      sourceVersion: 1, lastSyncedAt: now, metadata: { code: st.productCode, qty, safetyStock: min }
    });
    if (primaryWhId) putEdge(pid, primaryWhId, 'STORED_AT', qty);
  }

  const orderCariIds = new Set(activeOrders.map(o => o.cariId).filter(Boolean));
  const prioritizedCariler = [
    ...snap.cariler.filter(c => orderCariIds.has(c.id)),
    ...snap.cariler.filter(c => !orderCariIds.has(c.id))
  ].slice(0, maxPerDomain);

  for (const c of prioritizedCariler) {
    putNode({
      id: `SUPPLIER-${c.id}`, label: 'Supplier', sourceId: c.id, sourceSystem: 'CORE_FIRESTORE',
      name: c.name, subtitle: c.authorizedPerson || 'Tedarikçi / Cari', sourceVersion: 1, lastSyncedAt: now,
      metadata: { taxNo: c.taxNo || '' }
    });
  }

  for (const ord of activeOrders.slice(0, 4)) {
    const poId = `PURCHASEORDER-${ord.id}`;
    putNode({
      id: poId, label: 'PurchaseOrder', sourceId: ord.id, sourceSystem: 'CORE_FIRESTORE',
      name: ord.orderNo, subtitle: ord.siparisDurumu || 'Açık', sourceVersion: 1, lastSyncedAt: now,
      metadata: { date: ord.date, items: ord.items?.length ?? 0 }
    });
    const supId = `SUPPLIER-${ord.cariId}`;
    if (nodeMap.has(supId)) putEdge(poId, supId, 'BELONGS_TO');
    for (const item of ord.items || []) {
      const pid = `PRODUCT-${item.productCode}`;
      if (nodeMap.has(pid)) {
        if (nodeMap.has(supId)) putEdge(supId, pid, 'SUPPLIES', Number(item.quantity || 1));
        putEdge(pid, poId, 'ORDERED_AS', Number(item.quantity || 1));
      }
    }
  }

  for (const f of snap.fasonIsler.slice(0, 4)) {
    const subId = `SUBCONTRACTOR-${f.subcontractorId || f.subcontractorName}`;
    const foId = `SUBCONTRACTORDER-${f.id}`;
    putNode({
      id: subId, label: 'Subcontractor', sourceId: f.subcontractorId || f.id, sourceSystem: 'CORE_FIRESTORE',
      name: f.subcontractorName || 'Fason Atölye', subtitle: 'Fasoncu', sourceVersion: 1, lastSyncedAt: now, metadata: {}
    });
    putNode({
      id: foId, label: 'SubcontractOrder', sourceId: f.id, sourceSystem: 'CORE_FIRESTORE',
      name: f.fasonNo || f.productName, subtitle: `${f.status} · ${f.quantity} Ad`,
      riskTone: f.status !== 'TESLİM ALINDI' && f.status !== 'İPTAL' ? 'warning' : 'normal',
      sourceVersion: 1, lastSyncedAt: now, metadata: { qty: f.quantity, received: f.receivedQty ?? 0 }
    });
    putEdge(foId, subId, 'PROCESSED_BY', Number(f.quantity || 1));
    const matchedProd = prioritizedStocks.find(s => s.productName === f.productName || s.productCode === f.productCode);
    if (matchedProd) putEdge(`PRODUCT-${matchedProd.productCode}`, subId, 'OUTSOURCED_TO');
  }

  for (const r of snap.requisitions.slice(0, 4)) {
    const rid = `PURCHASEREQUEST-${r.id}`;
    putNode({
      id: rid, label: 'PurchaseRequest', sourceId: r.id, sourceSystem: 'CORE_FIRESTORE',
      name: `${r.productCode} Talebi`, subtitle: `${r.quantity} Ad · ${r.urgency}`,
      riskTone: r.urgency === 'Kritik' ? 'danger' : 'normal',
      sourceVersion: 1, lastSyncedAt: now, metadata: { qty: r.quantity, status: r.status }
    });
    if (nodeMap.has(`PRODUCT-${r.productCode}`)) putEdge(`PRODUCT-${r.productCode}`, rid, 'REQUESTED_AS', r.quantity);
  }

  const nodes = Array.from(nodeMap.values());
  const countsByLabel: Partial<Record<GraphNodeLabel, number>> = {};
  for (const n of nodes) countsByLabel[n.label] = (countsByLabel[n.label] ?? 0) + 1;
  return { nodes, edges: Array.from(edgeMap.values()), builtAt: now, countsByLabel };
}
