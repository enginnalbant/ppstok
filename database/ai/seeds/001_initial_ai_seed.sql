-- =============================================================================
-- INITIAL AI DATABASE SEED (IDEMPOTENT)
-- Seeds baseline Qwen3.5 4B model metadata, conservative local config, and v1 prompt.
-- =============================================================================

INSERT INTO ai_model_versions (model_name, version_tag, provider, quantization, status, is_current, notes)
VALUES (
    'qwen3.5:4b',
    'v1.0.0-base',
    'ollama',
    'Q4_K_M',
    'ACTIVE',
    TRUE,
    'Baseline local Qwen3.5 4B model via Ollama (Apache-2.0).'
)
ON CONFLICT (model_name, version_tag) DO NOTHING;

INSERT INTO ai_model_configs (model_version_id, num_ctx, temperature, top_p, max_tokens, extra_params_json)
SELECT id, 8192, 0.20, 0.90, 2048, '{"repeat_penalty": 1.05}'::jsonb
FROM ai_model_versions
WHERE model_name = 'qwen3.5:4b' AND version_tag = 'v1.0.0-base'
ON CONFLICT (model_version_id) DO NOTHING;

INSERT INTO ai_prompt_versions (prompt_name, version, system_prompt, is_active, created_by)
VALUES (
    'bi_operations_assistant',
    'v1.0.0',
    'Sen Stok, Satınalma, Cari ve Fason yönetimi için yerel çalışan İş Zekası ve Operasyon Asistanısın. ' ||
    'Asla veri uydurma; tüm stok, cari, fiyat, sipariş ve fason bilgilerini yalnızca tanımlı araçlardan al. ' ||
    'Finansal ve stok hesaplarını deterministik servis çıktılarından yorumla. ' ||
    'Kritik yazma/onay işlemlerini doğrudan çalıştırma; her zaman taslak ve sunucu onay akışı öner.',
    TRUE,
    'system'
)
ON CONFLICT (prompt_name, version) DO NOTHING;
