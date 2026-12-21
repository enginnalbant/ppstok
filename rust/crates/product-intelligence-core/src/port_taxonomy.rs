use crate::terminology::normalize_text;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ConfidenceBand {
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PortTaxonomyClassification {
    pub stock_code: String,
    pub product_name: String,
    pub ana_depo_qty: f64,
    pub ana_grup: String,
    pub kategori: String,
    pub alt_kategori: String,
    pub variant_note: String,
    pub confidence_band: ConfidenceBand,
    pub review_note: String,
}

pub fn classify_port_pilates_item(
    stock_code: &str,
    name: &str,
    qty: f64,
) -> PortTaxonomyClassification {
    let norm = normalize_text(name);
    let cu = stock_code.trim().to_uppercase();
    let (ag, kat, ak, band, note) = if norm.contains("logo") {
        (
            "AMBALAJ / ETİKET / LOGO",
            "LOGO (MÜŞTERİ / MARKA)",
            "LOGO",
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("sticker") || norm.contains("etiket") {
        (
            "AMBALAJ / ETİKET / LOGO",
            "ETİKET / STICKER / KART",
            "ETİKET-STICKER",
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("kolisi") || norm.contains("kutusu") || norm.contains("puf minder") {
        (
            "AMBALAJ / ETİKET / LOGO",
            "KOLİ / KUTU (BASKILI AMBALAJ)",
            if norm.contains("kolisi") {
                "KOLİ"
            } else {
                "KUTU / MİNDER KUTUSU"
            },
            ConfidenceBand::High,
            "",
        )
    } else if cu.starts_with("PPA")
        || norm.contains("el kaydirmazi")
        || norm.contains("trapeze tahtasi")
    {
        (
            "MAMUL - AKSESUAR / SATIŞA HAZIR PARÇA",
            "PILATES AKSESUARLARI (SATIŞA HAZIR)",
            "PARÇA SETİ / AKSESUAR",
            ConfidenceBand::High,
            "",
        )
    } else if norm.starts_with("pilates spor aleti") {
        let kat = if norm.contains("combo cadillac") {
            "PILATES SPOR ALETİ - COMBO CADILLAC REFORMER"
        } else if norm.contains("katlanir") {
            "PILATES SPOR ALETİ - KATLANIR REFORMER"
        } else if norm.contains("tower reformer") {
            "PILATES SPOR ALETİ - TOWER REFORMER"
        } else if norm.contains("trapeze table") {
            "PILATES SPOR ALETİ - TRAPEZE TABLE CADILLAC"
        } else {
            "PILATES SPOR ALETİ - REFORMER (SABİT GÖVDE)"
        };
        let ak = if norm.contains("mdf") {
            "MDF"
        } else if norm.contains("birch") {
            "HUŞ (BIRCH)"
        } else if norm.contains("solid") {
            "MASİF (SOLID)"
        } else if norm.contains("metal") {
            "METAL"
        } else {
            "AHŞAP (WOOD)"
        };
        (
            "MAMUL - PİLATES SPOR ALETİ",
            kat,
            ak,
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("footbar") {
        (
            "YEDEK PARÇA / YARI MAMUL",
            "YEDEK PARÇA - FOOTBAR",
            if norm.contains("somun") {
                "CİVATA / SOMUN / SAPLAMA"
            } else {
                "BURÇ"
            },
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("push through") {
        (
            "YEDEK PARÇA / YARI MAMUL",
            "YEDEK PARÇA - PUSH THROUGH BAR",
            if norm.contains("pim") || norm.contains("mil") {
                "PİM / MİL"
            } else {
                "DİĞER PARÇA"
            },
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("yay") && !norm.contains("yayli") {
        (
            "YEDEK PARÇA / YARI MAMUL",
            "YAY (REFORMER YAYLARI)",
            if norm.contains("kisa") {
                "KISA YAY"
            } else if norm.contains("uzun") {
                "UZUN YAY"
            } else {
                "YAY AKSESUARI"
            },
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("havsa") {
        (
            "BAĞLANTI ELEMANLARI",
            "HAVŞA BAŞLI VİDA",
            if norm.contains("imbus") {
                "İMBUS / ALYAN"
            } else {
                "CİVATA"
            },
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("bombe") {
        (
            "BAĞLANTI ELEMANLARI",
            "BOMBE BAŞLI İMBUS CİVATA",
            "BOMBE BAŞLI",
            ConfidenceBand::High,
            "",
        )
    } else if norm.contains("somun") {
        (
            "BAĞLANTI ELEMANLARI",
            "SOMUN",
            if norm.contains("fiberli") {
                "FİBERLİ"
            } else {
                "DÜZ / UZUN"
            },
            ConfidenceBand::High,
            "",
        )
    } else if !norm.contains("pulsuz") && norm.contains("pul") {
        (
            "BAĞLANTI ELEMANLARI",
            "PUL",
            "DÜZ PUL",
            ConfidenceBand::High,
            "",
        )
    } else {
        (
            "NEW: İNCELEME",
            "NEW: İNCELEME GEREKLİ",
            "BELİRSİZ",
            ConfidenceBand::Low,
            "Otomatik inceleme gerektirir.",
        )
    };

    PortTaxonomyClassification {
        stock_code: stock_code.trim().to_string(),
        product_name: name.to_string(),
        ana_depo_qty: qty,
        ana_grup: ag.to_string(),
        kategori: kat.to_string(),
        alt_kategori: ak.to_string(),
        variant_note: String::new(),
        confidence_band: band,
        review_note: note.to_string(),
    }
}
