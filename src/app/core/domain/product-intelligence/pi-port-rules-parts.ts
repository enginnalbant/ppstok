import type { PiConfidenceBand } from '../../../models';

export interface PortTaxonomyHit {
  anaGrup: string;
  kategori: string;
  altKategori: string;
  variantNote: string;
  confidenceBand: PiConfidenceBand;
  reviewNote: string;
}

const ALT_MATERIAL_MAP: Array<[RegExp, string]> = [
  [/\bmdf\b/, 'MDF'],
  [/\b(birch|hus)\b/, 'HUŞ (BIRCH)'],
  [/\b(solid|masif)\b/, 'MASİF (SOLID)'],
  [/\b(wood|ahsap)\b/, 'AHŞAP (WOOD)'],
  [/\bmetal\b/, 'METAL'],
  [/\b(other|diger)\b/, 'DİĞER (OTHER)']
];

function extractParenVariant(name: string): { inside: string; hasParens: boolean } {
  const m = name.match(/\(([^)]+)\)\s*$/);
  return m ? { inside: m[1].trim(), hasParens: true } : { inside: '', hasParens: false };
}

function detectMachineMaterial(normInside: string): string {
  for (const [re, label] of ALT_MATERIAL_MAP) {
    if (re.test(normInside)) return label;
  }
  return 'DİĞER (OTHER)';
}

export function matchFinishedMachine(code: string, name: string, norm: string): PortTaxonomyHit | null {
  if (norm.includes('logo')) return null;
  const { inside, hasParens } = extractParenVariant(name);
  const normIn = norm.match(/\(([^)]+)\)\s*$/)?.[1] ?? norm;
  const isBaseBoxOrBoard =
    /^pp(27|28|57|61|62|63|64)990{8}/i.test(code) ||
    ['massage bed', 'balance board', 'surf balance board', 'spring board', 'swedish wall', 'lego box'].includes(norm) ||
    norm.startsWith('pyramid box');
  const variantNote = (hasParens && !/^pp\d{2}990{8}$/i.test(code)) ? inside : 'ANA KART (VARYANTSIZ)';

  if (!norm.startsWith('pilates spor aleti') && !isBaseBoxOrBoard) return null;

  const ag = 'MAMUL - PİLATES SPOR ALETİ';
  const katlar = (ak: string): PortTaxonomyHit => ({
    anaGrup: ag, kategori: 'PILATES SPOR ALETİ - KATLANIR REFORMER', altKategori: ak, variantNote, confidenceBand: 'HIGH', reviewNote: ''
  });

  if (norm.includes('katlanir metal') && norm.includes('tower reformer')) return katlar('KATLANIR TOWER');
  if (norm.includes('reformer') && norm.includes('aluminum')) return katlar('ALÜMİNYUM KATLANIR');
  if (norm.includes('reformer') && norm.includes('ahsap katlanir')) return katlar('AHŞAP KATLANIR');
  if (norm.includes('katlanir metal')) return katlar('METAL KATLANIR');

  if (norm.includes('combo cadillac reformer')) {
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - COMBO CADILLAC REFORMER', altKategori: detectMachineMaterial(normIn), variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('tower reformer')) {
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - TOWER REFORMER', altKategori: detectMachineMaterial(normIn), variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('trapeze table cadillac')) {
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - TRAPEZE TABLE CADILLAC', altKategori: detectMachineMaterial(normIn), variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('pilates spor aleti - reformer')) {
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - REFORMER (SABİT GÖVDE)', altKategori: detectMachineMaterial(normIn), variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('barrel')) {
    const ak = norm.includes('arc barrel') ? 'ARC BARREL' : norm.includes('ladder barrel') ? 'LADDER BARREL' : 'AHŞAP BARREL';
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - BARREL', altKategori: ak, variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('combo chair')) {
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - COMBO CHAIR', altKategori: 'AHŞAP (WOOD)', variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('platform') || norm.includes('orbit') || norm.includes('spine corrector')) {
    const ak = norm.includes('platform') ? 'PLATFORM' : norm.includes('orbit') ? 'ORBIT' : 'SPINE CORRECTOR';
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - PLATFORM / ORBIT / SPINE CORRECTOR', altKategori: ak, variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('lego box') || norm.includes('pyramid box') || norm.includes('swedish wall') || norm.includes('spring wall')) {
    const ak = norm.includes('lego box') ? 'LEGO BOX' : norm.includes('pyramid box') ? 'PYRAMID BOX' : norm.includes('swedish wall') ? 'SWEDISH WALL' : 'SPRING WALL';
    return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - BOX / WALL', altKategori: ak, variantNote, confidenceBand: 'HIGH', reviewNote: '' };
  }
  const akOther = norm.includes('massage bed') ? 'MASSAGE BED' : norm.includes('surf balance') ? 'SURF BALANCE BOARD' : norm.includes('balance board') ? 'BALANCE BOARD' : 'SPRING BOARD';
  return { anaGrup: ag, kategori: 'PILATES SPOR ALETİ - DİĞER ALETLER (MASSAGE BED / BALANCE / SPRING BOARD)', altKategori: akOther, variantNote, confidenceBand: 'HIGH', reviewNote: '' };
}

export function matchReadyAccessory(code: string, norm: string): PortTaxonomyHit | null {
  const isPpa = code.toUpperCase().startsWith('PPA');
  const isNamedAcc =
    (norm.includes('trapeze tahtasi') && !norm.startsWith('masif')) ||
    norm.includes('el kaydirmazi') ||
    (norm.includes('push through bar') && !norm.includes('salincak') && !norm.includes('imbus') && !norm.includes('saplama') && !norm.includes('pimi') && !norm.includes('govde')) ||
    norm.includes('baslik (takim)') ||
    norm.includes('tasiyici yay seti');
  if (!isPpa && !isNamedAcc) return null;

  const ag = 'MAMUL - AKSESUAR / SATIŞA HAZIR PARÇA';
  const kat = 'PILATES AKSESUARLARI (SATIŞA HAZIR)';
  let ak = 'DİĞER AKSESUAR';
  if (norm.includes('handle')) ak = 'HANDLE (TUTAMAK) SETİ';
  else if (norm.includes('foot strap')) ak = 'FOOT STRAPS';
  else if (norm.includes('pulley') || norm.includes('pully') || norm.includes('rope')) ak = 'PULLEY / HALAT';
  else if (norm.includes('head rest') || norm.includes('shoulder pad') || norm.includes('carrier')) ak = 'PAD / HEAD REST / CARRIER';
  else if (norm.includes('platform') || norm.includes('jump board') || norm.includes('reformer box')) ak = 'PLATFORM / BOX / JUMP BOARD';
  else if (norm.includes('spring') || norm.includes('yay seti')) ak = 'YAY (SPRING)';
  else if (norm.includes('trapeze tahtasi') || norm.includes('el kaydirmazi') || norm.includes('push through bar') || norm.includes('baslik') || norm.includes('set')) ak = 'PARÇA SETİ / AKSESUAR';

  const variantNote = isPpa ? 'PPA katalog kodu' : isNamedAcc ? norm.replace(/^pilates spor aleti\s*-\s*/i, '').toUpperCase() : '';
  return { anaGrup: ag, kategori: kat, altKategori: ak, variantNote, confidenceBand: 'HIGH', reviewNote: '' };
}

export function detectPartAltKategori(kat: string, norm: string): string {
  if (kat === 'YEDEK PARÇA - İÇ / DIŞ DÖKÜM') return 'DÖKÜM';
  if (kat === 'YEDEK PARÇA - PUSH THROUGH BAR') {
    if (norm.includes('pim') || norm.includes('mil')) return 'PİM / MİL';
    if (norm.includes('saplama')) return 'SAC / LAMA / PLAKA PARÇA';
    return 'DİĞER PARÇA';
  }
  if (norm.includes('somun') || norm.includes('somunu') || (norm.includes('civata') && !norm.includes('burcu'))) return 'CİVATA / SOMUN / SAPLAMA';
  const hasSheetSpec = /\b(2mm|3mm|4mm|5mm|6mm|8mm|10mm|15mm|saci|lama|plaka|bayragi|yuvasi|tarafi)\b/.test(norm) ||
    (kat === 'YEDEK PARÇA - METAL KATLANIR' && (norm.includes('orta 3mm') || norm.includes('takoz') || norm.includes('saplama')));
  if (hasSheetSpec && !norm.includes('boru') && !norm.includes('burc') && !norm.includes('teker') && !/\bpim\b|\bpimi\b/.test(norm)) return 'SAC / LAMA / PLAKA PARÇA';
  if (norm.includes('saci') || norm.includes('lama') || norm.includes('plaka') || norm.includes('yuvasi') || norm.includes('bayragi') || norm.includes('tarafi') || norm.includes('capraz')) return 'SAC / LAMA / PLAKA PARÇA';
  if (norm.includes('borusu') || norm.includes('bastonu') || norm.includes('baston') || ((/\bboru\b|\bprofil\b|\bdirek\b/.test(norm)) && !norm.includes('burc') && !norm.includes('cap') && !norm.includes('capi'))) return 'BORU / PROFİL / DİREK';
  if (norm.includes('burc')) return 'BURÇ';
  if (norm.includes('pimi') || norm.includes('mili') || /\bpim\b|\bmil\b/.test(norm)) return 'PİM / MİL';
  if (norm.includes('teker')) return 'TEKER';
  if (norm.includes('dokum')) return 'DÖKÜM';
  if (norm.includes('makara')) return kat === 'ORTAK PARÇA / AKSESUAR (AİLESİZ)' ? 'MAKARA / HALAT' : 'MAKARA';
  if (norm.includes('omuzluk') || norm.includes('elcik') || norm.includes('footstrap')) return kat === 'ORTAK PARÇA / AKSESUAR (AİLESİZ)' ? 'OMUZLUK / ELCİK / FOOTSTRAPS' : 'OMUZLUK / ELCİK';
  if (norm.includes('stoper') || norm.includes('takoz')) return 'STOPER / TAKOZ';
  if (norm.includes('mekanizma') || norm.includes('vites') || (kat === 'YEDEK PARÇA - METAL KATLANIR' && norm.includes('baglanti') && !norm.includes('kapama') && !norm.includes('ayak'))) return 'MEKANİZMA / BAĞLANTI';
  if (norm.includes('takim') || norm.includes('set') || norm.includes('kit')) return 'TAKIM / SET';
  if (norm.includes('sac') || norm.includes('kapama') || norm.includes('mentese') || norm.includes('tetik') || norm.includes('tasiyici') || norm.includes('baglanti') || norm.includes('govde') || norm.includes('ray')) return 'SAC / LAMA / PLAKA PARÇA';
  return 'DİĞER PARÇA';
}

export function matchSparePartOrSpring(code: string, norm: string): PortTaxonomyHit | null {
  const ag = 'YEDEK PARÇA / YARI MAMUL';
  if (norm.includes('yay') && !norm.includes('yayli') && !norm.includes('yaylan') && !norm.includes('rondela') && !norm.includes('askisi') && !norm.includes('yuvasi')) {
    const ak = norm.includes('kisa') ? 'KISA YAY' : norm.includes('uzun') ? 'UZUN YAY' : 'YAY AKSESUARI';
    const isMed = norm.includes('ozel yay tutucu');
    return { anaGrup: ag, kategori: 'YAY (REFORMER YAYLARI)', altKategori: ak, variantNote: '', confidenceBand: isMed ? 'MEDIUM' : 'HIGH', reviewNote: isMed ? 'M8 özel yay tutucu cıvata YAY AKSESUARI altında sınıflandı.' : '' };
  }

  const familyRules: Array<[boolean, string]> = [
    [norm.includes('metal katlanir'), 'YEDEK PARÇA - METAL KATLANIR'],
    [norm.includes('cadillac') || norm.includes('tower'), 'YEDEK PARÇA - TOWER / CADILLAC'],
    [norm.includes('masif') && !norm.includes('kayin'), 'YEDEK PARÇA - MASİF'],
    [norm.includes('aluminyum') && !norm.includes('sprey') && !norm.includes('freze'), 'YEDEK PARÇA - ALÜMİNYUM KATLANIR'],
    [norm.includes('ahsap katlanir'), 'YEDEK PARÇA - AHŞAP KATLANIR'],
    [norm.includes('metal yatak'), 'YEDEK PARÇA - METAL YATAK'],
    [norm.includes('tasiyici') || norm.includes('araba'), 'YEDEK PARÇA - TAŞIYICI (ARABA)'],
    [norm.includes('footbar'), 'YEDEK PARÇA - FOOTBAR'],
    [norm.includes('push through'), 'YEDEK PARÇA - PUSH THROUGH BAR'],
    [norm.includes('chair'), 'YEDEK PARÇA - CHAIR / COMBO CHAIR'],
    [norm.includes('barel') || norm.includes('barrel'), 'YEDEK PARÇA - BAREL (BARREL)'],
    [norm.includes('springwall') || norm.includes('spring wall'), 'YEDEK PARÇA - SPRING WALL'],
    [norm.includes('ic dokum') || norm.includes('dis dokum') || norm.endsWith('dokum'), 'YEDEK PARÇA - İÇ / DIŞ DÖKÜM']
  ];
  for (const [matched, kat] of familyRules) {
    if (matched) return { anaGrup: ag, kategori: kat, altKategori: detectPartAltKategori(kat, norm), variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }

  const shared = 'ORTAK PARÇA / AKSESUAR (AİLESİZ)';
  if (!norm.includes('poset') && (norm.includes('karabina') || norm.includes('kilit') || norm.includes('rulman') || norm.includes('kopru') || norm === 'mentese')) {
    const isMed = norm.includes('cem kilit') || norm.includes('5mm kopru');
    return { anaGrup: ag, kategori: shared, altKategori: 'KARABİNA / KİLİT / MENTEŞE / RULMAN', variantNote: '', confidenceBand: isMed ? 'MEDIUM' : 'HIGH', reviewNote: isMed ? 'Ortak donanım parçası varsayımıyla atandı.' : '' };
  }
  if (norm.includes('halat') && !norm.includes('iskota') && !norm.includes('polyester')) return { anaGrup: ag, kategori: shared, altKategori: 'MAKARA / HALAT', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('makara tahtasi')) return { anaGrup: ag, kategori: shared, altKategori: 'MAKARA / HALAT', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('reformer mat') || (/\bmat\b/.test(norm) && !norm.includes('vernik') && !norm.includes('lake') && !norm.includes('sprey') && !norm.includes('boya'))) return { anaGrup: ag, kategori: shared, altKategori: 'MAT', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('omuzluk') || norm.includes('elcik') || norm.includes('footstrap')) {
    const ak = norm.includes('pim') || norm.includes('mil') ? 'PİM / MİL' : 'OMUZLUK / ELCİK / FOOTSTRAPS';
    return { anaGrup: ag, kategori: shared, altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('silikon teker') || (norm.includes('teker') && !norm.includes('stoper'))) return { anaGrup: ag, kategori: shared, altKategori: 'TEKER', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('sehpa') || norm.includes('jumpboard') || (norm.includes('minder') && !norm.includes('kutu')) || norm.includes('bilyali mil') || (norm.includes('traktor') && norm.includes('mil')) || (norm.includes('pim') && !code.startsWith('PP9'))) {
    const ak = norm.includes('pim') || norm.includes('mil') ? 'PİM / MİL' : 'SEHPA / JUMPBOARD / DİĞER';
    return { anaGrup: ag, kategori: shared, altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  return null;
}
