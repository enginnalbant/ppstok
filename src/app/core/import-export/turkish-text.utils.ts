import { wasmCleanTurkishMojibake } from '../wasm/wasm-text';

const TURKISH_MOJIBAKE_RULES: [RegExp, string][] = [
  [/K[I\uFFFD]{2}/g, 'KİŞİ'],
  [/KII/g, 'KİŞİ'],
  [/k[i\uFFFD]{2}/g, 'kişi'],
  [/kii/g, 'kişi'],
  [/OLU\uFFFDTURULMA|OLUTURULMA/g, 'OLUŞTURULMA'],
  [/olu\uFFFDTurulma|oluturulma/g, 'oluşturulma'],
  [/SIPARI\uFFFD?/g, 'SİPARİŞ'],
  [/sipari\uFFFDi|sipari/g, 'sipariş'],
  [/M\uFFFD{1,2}TERI|MTERI/g, 'MÜŞTERİ'],
  [/m\uFFFD{1,2}[tT]eri|mteri/g, 'müşteri'],
  [/\uFFFDDEME|DEME/g, 'ÖDEME'],
  [/\uFFFDdeme|deme/g, 'ödeme'],
  [/Y\uFFFD[TN]?[NB]?ETICI|YNETICI/g, 'YÖNETİCİ'],
  [/y\uFFFDnetici|ynetici/g, 'yönetici'],
  [/Onayland\uFFFD?/g, 'Onaylandı'],
  [/onayland\uFFFD?/g, 'onaylandı'],
  [/Haz\uFFFDrlan\uFFFDyor|Hazrlanyor/g, 'Hazırlanıyor'],
  [/haz\uFFFDrlan\uFFFDyor|hazrlanyor/g, 'hazırlanıyor'],
  [/\uFFFDdendi|dendi|\uFFFDdend\uFFFD|dend/g, 'Ödendi'],
  [/Onay A(?:\uFFFDam\uFFFDPnda|\uFFFDas\uFFFDPnda|\uFFFDamas\uFFFDPnda|\uFFFDasas\uFFFDPnda|\uFFFDas\uFFFDa|\uFFFDamas\uFFFD|\uFFFDasas\uFFFD|\uFFFDam\uFFFDnda|amasnda)/g, 'Onay Aşamasında'],
  [/Sevk Edild\uFFFD?/g, 'Sevk Edildi'],
  [/sevk edild\uFFFD?/g, 'sevk edildi'],
  [/Teslim Edild\uFFFD?/g, 'Teslim Edildi'],
  [/teslim edild\uFFFD?/g, 'teslim edildi']
];

export function cleanCorruptedTurkishText(text: string): string {
  if (!text) return text;
  let cleaned = wasmCleanTurkishMojibake(text) ?? text;
  for (const [pattern, replacement] of TURKISH_MOJIBAKE_RULES) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return cleaned;
}
