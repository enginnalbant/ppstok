import { wasmComputeTextStats, wasmTurkishTextTransform } from '../../../core/wasm/wasm-text';

export interface TextStats {
  charCount: number;
  wordCount: number;
  lineCount: number;
}

const INDUSTRIAL_DICTIONARY: Record<string, Record<string, string>> = {
  sipariş: { en: 'order', de: 'Bestellung' },
  stok: { en: 'stock', de: 'Lagerbestand' },
  cari: { en: 'current account', de: 'Kontokorrent' },
  fiyat: { en: 'price', de: 'Preis' },
  hammadde: { en: 'raw material', de: 'Rohstoff' },
  teslimat: { en: 'delivery', de: 'Lieferung' }
};

export function applyTextTransform(content: string, mode: string): string {
  if (!content) return '';
  const wasmOut = wasmTurkishTextTransform(content, mode);
  if (wasmOut !== null) return wasmOut;
  switch (mode) {
    case 'uppercase':
      return content.toLocaleUpperCase('tr-TR');
    case 'lowercase':
      return content.toLocaleLowerCase('tr-TR');
    case 'titlecase':
      return content
        .split(' ')
        .map(word => {
          if (!word) return '';
          return word.charAt(0).toLocaleUpperCase('tr-TR') + word.slice(1).toLocaleLowerCase('tr-TR');
        })
        .join(' ');
    case 'trim':
      return content
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .join('\n');
    case 'sort':
      return content
        .split('\n')
        .sort((a, b) => a.localeCompare(b, 'tr-TR'))
        .join('\n');
    case 'reverse':
      return content.split('').reverse().join('');
    case 'slugify':
      return content
        .toLocaleLowerCase('tr-TR')
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ş/g, 's')
        .replace(/ı/g, 'i')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
    default:
      return '';
  }
}

export function computeTextStats(content: string): TextStats {
  const safeContent = content || '';
  const wasmStats = wasmComputeTextStats(safeContent);
  if (wasmStats !== null) return wasmStats;
  return {
    charCount: safeContent.length,
    wordCount: safeContent.trim() ? safeContent.trim().split(/\s+/).length : 0,
    lineCount: safeContent ? safeContent.split('\n').length : 0
  };
}

export function normalizeBookmarkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return 'https://' + trimmed;
  }
  return trimmed;
}

export function inferBookmarkIcon(url: string): string {
  if (url.includes('alibaba')) return 'shopping_bag';
  if (url.includes('tcmb') || url.includes('doviz') || url.includes('bank')) return 'payments';
  if (url.includes('mevzuat') || url.includes('gov')) return 'gavel';
  if (url.includes('gmail') || url.includes('mail')) return 'mail';
  return 'link';
}

export function simulateIndustrialTranslation(text: string, src: string, target: string): string {
  let result = text;
  if (src === 'tr') {
    const lowerText = text.toLowerCase();
    for (const [key, trans] of Object.entries(INDUSTRIAL_DICTIONARY)) {
      if (lowerText.includes(key)) {
        const replacement = trans[target] || trans['en'];
        result = result.replace(new RegExp(key, 'gi'), replacement);
      }
    }
  }

  if (result === text) {
    if (target === 'en') {
      return `[Simulated Translation to English]: "${text}" (Connect Gemini API key in Settings > Secrets to translate with production AI).`;
    }
    if (target === 'de') {
      return `[Simulated Translation to German]: "${text}" (Connect Gemini API key in Settings > Secrets for German translations).`;
    }
  }
  return result;
}

export async function callGeminiTranslateApi(systemInstruction: string, prompt: string): Promise<string> {
  const win = window as any;
  const apiKey = win.GEMINI_API_KEY || win.process?.env?.GEMINI_API_KEY || '';
  if (!apiKey) {
    throw new Error('Gemini API key is not configured');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: { temperature: 0.7, maxOutputTokens: 1000 }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error('Gemini API call failed');
  }

  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}
