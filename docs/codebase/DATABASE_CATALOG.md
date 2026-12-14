# Database & Model Catalog

> **Provenance Note:** Uses Firebase Cloud Firestore (`src/app/core/database/db.service.ts`) and TypeScript domain models (`src/app/models/`). No InvenTree database tables or upstream InvenTree components exist in this repository.

## Firestore Collections (5)
| Collection | Referenced In |
|---|---|
| `inventoryCounters` | `src/app/core/database/firestore-receipt-tx.utils.ts` |
| `inventorySettings` | `src/app/core/database/firestore-helpers.ts` |
| `stockItems` | `src/app/core/database/firestore-receipt-tx.utils.ts` |
| `stockReceipts` | `src/app/core/database/firestore-receipt-tx.utils.ts` |
| `stoklar` | `src/app/core/database/firestore-receipt-tx.utils.ts` |

## Domain Models (141)
| Model | File | Lines |
|---|---|---|
| `ReportTemplateId` | `src/app/models/ai-analytics-learning.models.ts` | L1-L5 |
| `StockCoverageForecastRow` | `src/app/models/ai-analytics-learning.models.ts` | L7-L17 |
| `AnalyticsDashboardSummary` | `src/app/models/ai-analytics-learning.models.ts` | L19-L46 |
| `StructuredReportDataset` | `src/app/models/ai-analytics-learning.models.ts` | L48-L57 |
| `GeneratedReportRecord` | `src/app/models/ai-analytics-learning.models.ts` | L59-L67 |
| `AiMemoryLayer` | `src/app/models/ai-analytics-learning.models.ts` | L69-L69 |
| `LearnedRuleStatus` | `src/app/models/ai-analytics-learning.models.ts` | L70-L70 |
| `AiMemoryRecord` | `src/app/models/ai-analytics-learning.models.ts` | L72-L79 |
| `AiFeedbackLogRecord` | `src/app/models/ai-analytics-learning.models.ts` | L81-L89 |
| `AiLearnedRuleRecord` | `src/app/models/ai-analytics-learning.models.ts` | L91-L101 |
| `AiModelVersionRecord` | `src/app/models/ai-analytics-learning.models.ts` | L103-L112 |
| `EvalCaseResult` | `src/app/models/ai-analytics-learning.models.ts` | L114-L122 |
| `AiEvaluationRunRecord` | `src/app/models/ai-analytics-learning.models.ts` | L124-L136 |
| `AiRuntimeProviderId` | `src/app/models/ai-assistant.models.ts` | L1-L6 |
| `AiProviderPreset` | `src/app/models/ai-assistant.models.ts` | L8-L15 |
| `AiRuntimeConfig` | `src/app/models/ai-assistant.models.ts` | L60-L67 |
| `AiExecutionStep` | `src/app/models/ai-assistant.models.ts` | L69-L75 |
| `AiKpiItem` | `src/app/models/ai-assistant.models.ts` | L77-L81 |
| `AiTablePayload` | `src/app/models/ai-assistant.models.ts` | L83-L88 |
| `AiChartPayload` | `src/app/models/ai-assistant.models.ts` | L90-L97 |
| `AiApprovalAction` | `src/app/models/ai-assistant.models.ts` | L99-L108 |
| `AiMessageFeedback` | `src/app/models/ai-assistant.models.ts` | L110-L114 |
| `AiChatAttachment` | `src/app/models/ai-assistant.models.ts` | L116-L122 |
| `AiChatMessage` | `src/app/models/ai-assistant.models.ts` | L124-L139 |
| `AiConversationSession` | `src/app/models/ai-assistant.models.ts` | L141-L147 |
| `AiUserRole` | `src/app/models/ai-governance-rag.models.ts` | L1-L6 |
| `AiToolPermissionTier` | `src/app/models/ai-governance-rag.models.ts` | L8-L8 |
| `AiRoleDefinition` | `src/app/models/ai-governance-rag.models.ts` | L10-L15 |
| `AiToolPolicyEntry` | `src/app/models/ai-governance-rag.models.ts` | L17-L22 |
| `GatewayDecisionStatus` | `src/app/models/ai-governance-rag.models.ts` | L24-L24 |
| `GatewayApprovalStatus` | `src/app/models/ai-governance-rag.models.ts` | L25-L25 |
| `GatewayApprovalRecord` | `src/app/models/ai-governance-rag.models.ts` | L27-L40 |
| `GatewayAuditEntry` | `src/app/models/ai-governance-rag.models.ts` | L42-L54 |
| `RagDocumentVerificationStatus` | `src/app/models/ai-governance-rag.models.ts` | L56-L56 |
| `RagExtractedQuoteRow` | `src/app/models/ai-governance-rag.models.ts` | L58-L64 |
| `RagDocumentChunk` | `src/app/models/ai-governance-rag.models.ts` | L66-L75 |
| `RagDocumentRecord` | `src/app/models/ai-governance-rag.models.ts` | L77-L92 |
| `RagSearchHit` | `src/app/models/ai-governance-rag.models.ts` | L94-L103 |
| `Cari` | `src/app/models/cari.models.ts` | L1-L8 |
| `CariMovement` | `src/app/models/cari.models.ts` | L10-L34 |
| `MutabakatRecord` | `src/app/models/cari.models.ts` | L36-L45 |
| `CariFasonFiyatHistory` | `src/app/models/cari.models.ts` | L47-L52 |
| `CariFasonFiyat` | `src/app/models/cari.models.ts` | L54-L64 |
| `DataDomainOwner` | `src/app/models/data-ownership.models.ts` | L1-L8 |
| `ProjectionTarget` | `src/app/models/data-ownership.models.ts` | L10-L10 |
| `EntityOwnershipContract` | `src/app/models/data-ownership.models.ts` | L12-L19 |
| `InventorySubView` | `src/app/models/inventory-dashboard.models.ts` | L1-L8 |
| `InventoryEventType` | `src/app/models/inventory-dashboard.models.ts` | L10-L22 |
| `InventoryDomainEvent` | `src/app/models/inventory-dashboard.models.ts` | L24-L35 |
| `DashboardWidgetId` | `src/app/models/inventory-dashboard.models.ts` | L37-L49 |
| `DashboardWidgetConfig` | `src/app/models/inventory-dashboard.models.ts` | L51-L57 |
| `InventorySettings` | `src/app/models/inventory-dashboard.models.ts` | L59-L69 |
| `IntelligenceCategory` | `src/app/models/inventory-dashboard.models.ts` | L71-L71 |
| `IntelligenceSeverity` | `src/app/models/inventory-dashboard.models.ts` | L72-L72 |
| `IntelligenceInsight` | `src/app/models/inventory-dashboard.models.ts` | L74-L85 |
| `BarcodeEntityType` | `src/app/models/inventory-dashboard.models.ts` | L87-L87 |
| `InventoryBarcodePayload` | `src/app/models/inventory-dashboard.models.ts` | L89-L95 |
| `InventoryIntelligenceExtensionPoint` | `src/app/models/inventory-dashboard.models.ts` | L97-L103 |
| `PartCategory` | `src/app/models/inventory-engine.models.ts` | L1-L7 |
| `PartAttribute` | `src/app/models/inventory-engine.models.ts` | L9-L13 |
| `PartAttachment` | `src/app/models/inventory-engine.models.ts` | L15-L21 |
| `StockItemStatus` | `src/app/models/inventory-engine.models.ts` | L23-L23 |
| `Warehouse` | `src/app/models/inventory-engine.models.ts` | L25-L34 |
| `StockLocation` | `src/app/models/inventory-engine.models.ts` | L36-L47 |
| `StockItem` | `src/app/models/inventory-engine.models.ts` | L54-L73 |
| `SupplierPricePoint` | `src/app/models/inventory-engine.models.ts` | L75-L81 |
| `SupplierPart` | `src/app/models/inventory-engine.models.ts` | L83-L100 |
| `PurchaseQuotationSlot` | `src/app/models/inventory-engine.models.ts` | L102-L111 |
| `PurchaseQuotationComparison` | `src/app/models/inventory-engine.models.ts` | L113-L126 |
| `InventoryOperationType` | `src/app/models/inventory-engine.models.ts` | L128-L135 |
| `InventoryLedgerEntry` | `src/app/models/inventory-engine.models.ts` | L137-L155 |
| `StokKarti` | `src/app/models/inventory.models.ts` | L3-L32 |
| `StokHareketiType` | `src/app/models/inventory.models.ts` | L34-L34 |
| `StokHareketi` | `src/app/models/inventory.models.ts` | L36-L55 |
| `StockReceiptLine` | `src/app/models/inventory.models.ts` | L57-L75 |
| `StockReceipt` | `src/app/models/inventory.models.ts` | L77-L95 |
| `InventoryCounter` | `src/app/models/inventory.models.ts` | L97-L102 |
| `AutoReorderItem` | `src/app/models/inventory.models.ts` | L104-L119 |
| `StokSayimRapor` | `src/app/models/inventory.models.ts` | L121-L132 |
| `GraphNodeLabel` | `src/app/models/knowledge-graph.models.ts` | L19-L19 |
| `GraphRelationshipType` | `src/app/models/knowledge-graph.models.ts` | L39-L39 |
| `GraphNode` | `src/app/models/knowledge-graph.models.ts` | L41-L52 |
| `GraphEdge` | `src/app/models/knowledge-graph.models.ts` | L54-L61 |
| `PositionedGraphNode` | `src/app/models/knowledge-graph.models.ts` | L63-L67 |
| `BusinessKnowledgeGraph` | `src/app/models/knowledge-graph.models.ts` | L69-L74 |
| `GraphNodeNeighborhood` | `src/app/models/knowledge-graph.models.ts` | L76-L81 |
| `OutboxQueueStats` | `src/app/models/knowledge-graph.models.ts` | L83-L90 |
| `OutboxProcessorLogEntry` | `src/app/models/knowledge-graph.models.ts` | L92-L100 |
| `Delivery` | `src/app/models/order.models.ts` | L1-L6 |
| `SiparisKalem` | `src/app/models/order.models.ts` | L8-L19 |
| `Siparis` | `src/app/models/order.models.ts` | L21-L34 |
| `PlannedOrderItem` | `src/app/models/order.models.ts` | L36-L44 |
| `PlannedOrder` | `src/app/models/order.models.ts` | L46-L55 |
| `Requisition` | `src/app/models/order.models.ts` | L57-L67 |
| `RequisitionList` | `src/app/models/order.models.ts` | L69-L76 |
| `OutboxEventType` | `src/app/models/outbox.models.ts` | L25-L25 |
| `OutboxAggregateType` | `src/app/models/outbox.models.ts` | L40-L40 |
| `OutboxProcessingStatus` | `src/app/models/outbox.models.ts` | L50-L50 |
| `IntegrationOutboxEvent` | `src/app/models/outbox.models.ts` | L63-L80 |
| `PiPolicyConfig` | `src/app/models/product-intelligence-governance.models.ts` | L3-L11 |
| `PiTerminologyRule` | `src/app/models/product-intelligence-governance.models.ts` | L13-L21 |
| `PiDiscoveredFamily` | `src/app/models/product-intelligence-governance.models.ts` | L23-L39 |
| `PiDuplicateCategoryAlert` | `src/app/models/product-intelligence-governance.models.ts` | L41-L49 |
| `PiCategoryVersionSnapshot` | `src/app/models/product-intelligence-governance.models.ts` | L51-L57 |
| `PiCategoryChangePreview` | `src/app/models/product-intelligence-governance.models.ts` | L59-L67 |
| `PiFeedbackEvent` | `src/app/models/product-intelligence-governance.models.ts` | L69-L80 |
| `PiVerifiedExample` | `src/app/models/product-intelligence-governance.models.ts` | L82-L91 |
| `PiScenarioCheck` | `src/app/models/product-intelligence-governance.models.ts` | L93-L99 |
| `PiEvaluationReport` | `src/app/models/product-intelligence-governance.models.ts` | L101-L120 |
| `PiAuditEvent` | `src/app/models/product-intelligence-governance.models.ts` | L122-L132 |
| `PiModelEntry` | `src/app/models/product-intelligence-governance.models.ts` | L134-L143 |
| `PiConfidenceBand` | `src/app/models/product-intelligence-taxonomy.models.ts` | L1-L1 |
| `PiAuditFlagType` | `src/app/models/product-intelligence-taxonomy.models.ts` | L3-L7 |
| `PiPortCsvRowInput` | `src/app/models/product-intelligence-taxonomy.models.ts` | L9-L14 |
| `PiPortClassification` | `src/app/models/product-intelligence-taxonomy.models.ts` | L16-L27 |
| `PiPortAuditFlag` | `src/app/models/product-intelligence-taxonomy.models.ts` | L29-L36 |
| `PiPortSummaryRow` | `src/app/models/product-intelligence-taxonomy.models.ts` | L38-L45 |
| `PiPortDeepBreakdownRow` | `src/app/models/product-intelligence-taxonomy.models.ts` | L47-L53 |
| `PiDecisionAction` | `src/app/models/product-intelligence.models.ts` | L3-L7 |
| `PiCategoryLifecycleState` | `src/app/models/product-intelligence.models.ts` | L9-L20 |
| `PiKnowledgeStatus` | `src/app/models/product-intelligence.models.ts` | L22-L22 |
| `PiRelationType` | `src/app/models/product-intelligence.models.ts` | L24-L36 |
| `PiProductInput` | `src/app/models/product-intelligence.models.ts` | L38-L48 |
| `PiExtractedExpression` | `src/app/models/product-intelligence.models.ts` | L50-L55 |
| `PiExtractedAttribute` | `src/app/models/product-intelligence.models.ts` | L57-L63 |
| `PiProductAnalysis` | `src/app/models/product-intelligence.models.ts` | L65-L78 |
| `PiConfidenceBreakdown` | `src/app/models/product-intelligence.models.ts` | L80-L85 |
| `PiCategoryCandidateScore` | `src/app/models/product-intelligence.models.ts` | L87-L94 |
| `PiClassificationResult` | `src/app/models/product-intelligence.models.ts` | L96-L121 |
| `PiCategoryNode` | `src/app/models/product-intelligence.models.ts` | L123-L134 |
| `PiKnowledgeEdge` | `src/app/models/product-intelligence.models.ts` | L136-L147 |
| `SubcontractingWork` | `src/app/models/subcontracting.models.ts` | L1-L18 |
| `SubcontractingOrder` | `src/app/models/subcontracting.models.ts` | L20-L25 |
| `NoteNotebook` | `src/app/models/workspace.models.ts` | L1-L5 |
| `PlanningNote` | `src/app/models/workspace.models.ts` | L7-L13 |
| `PlanningTodo` | `src/app/models/workspace.models.ts` | L15-L22 |
| `CalendarEvent` | `src/app/models/workspace.models.ts` | L24-L32 |
| `PlanningReminder` | `src/app/models/workspace.models.ts` | L34-L41 |
| `Bookmark` | `src/app/models/workspace.models.ts` | L43-L49 |
| `JobShipment` | `src/app/models/workspace.models.ts` | L51-L78 |
| `Sablon` | `src/app/models/workspace.models.ts` | L80-L89 |

See [DATABASE_RELATIONSHIPS.md](./graphs/DATABASE_RELATIONSHIPS.md).
