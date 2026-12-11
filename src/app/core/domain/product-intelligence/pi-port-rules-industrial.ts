import type { PortTaxonomyHit } from './pi-port-rules-parts';

export function matchFasteners(norm: string): PortTaxonomyHit | null {
  const ag = 'BAĞLANTI ELEMANLARI';
  const hit = (kategori: string, altKategori: string, confidenceBand: PortTaxonomyHit['confidenceBand'] = 'HIGH', reviewNote = ''): PortTaxonomyHit => ({
    anaGrup: ag, kategori, altKategori, variantNote: '', confidenceBand, reviewNote
  });

  if (norm.includes('kelebek') || norm.includes('stoper') || norm.includes('tirtikli kaucuk ayak') || norm.includes('tirtikli ayak') || (norm.includes('ayarli') && norm.includes('ayak'))) {
    const ak = norm.includes('kelebek') ? 'KELEBEK' : norm.includes('stoper') ? 'STOPER' : 'AYAK';
    return hit('KELEBEK / STOPER / AYAK (M6-M10)', ak);
  }
  if (norm.includes('sunta vidasi')) return hit('SUNTA VİDASI', 'SUNTA VİDASI');
  if (norm.includes('akilli') || norm.includes('matkap uclu') || norm.includes('cati vidasi')) {
    const ak = norm.includes('akilli') ? 'AKILLI' : norm.includes('matkap uclu') ? 'MATKAP UÇLU' : 'ÇATI VİDASI';
    const med = norm.includes('yhb matkap');
    return hit('AKILLI VİDA / MATKAP UÇLU / ÇATI VİDASI', ak, med ? 'MEDIUM' : 'HIGH', med ? 'YHB matkap uçlu vida MATKAP UÇLU grubunda değerlendirildi.' : '');
  }
  if ((norm.includes('havsa') || /\bhb\b/.test(norm)) && !norm.includes('freze') && !norm.includes('ucu') && !norm.includes('matkap')) {
    const ak = norm.includes('imbus') || norm.includes('alyan') ? 'İMBUS / ALYAN' : norm.includes('yildiz') ? 'YILDIZ' : 'CİVATA';
    return hit('HAVŞA BAŞLI VİDA', ak);
  }
  if (norm.includes('bombe')) return hit('BOMBE BAŞLI İMBUS CİVATA', 'BOMBE BAŞLI');
  if (norm.includes('imbus') || (norm.includes('alyan') && (norm.includes('civata') || norm.includes('vida')))) return hit('İMBUS (ALYAN) BAŞLI CİVATA', 'İMBUS');
  if (norm.includes('altigen')) return hit('ALTIGEN BAŞLI CİVATA', 'ALTIGEN');
  if (norm.includes('ysb') || norm.includes('yhb') || (norm.includes('yildiz basli') && !norm.includes('havsa'))) {
    const med = norm.includes('yhb civata');
    return hit('YILDIZ BAŞLI CİVATA / VİDA (YSB-YHB)', 'YILDIZ', med ? 'MEDIUM' : 'HIGH', med ? 'YHB kısaltması YILDIZ BAŞLI grubuna atandı.' : '');
  }
  if (norm.includes('setskur')) return hit('SETSKUR', 'SETSKUR');
  if (norm.includes('piton') || norm.includes('dubel') || norm.includes('segman')) {
    const ak = norm.includes('piton') ? 'PİTON' : norm.includes('dubel') ? 'DÜBEL' : 'SEGMAN';
    return hit('PİTON / DÜBEL / SEGMAN VB.', ak);
  }
  if (!norm.includes('pulsuz') && (/\bpul\b|\bpulu\b/.test(norm) || norm.includes('rondela'))) {
    const ak = norm.includes('sase') ? 'ŞASE PULU' : norm.includes('yayli rondela') ? 'YAYLI RONDELA' : norm.includes('ince') ? 'İNCE PUL' : norm.includes('kalin') ? 'KALIN PUL' : 'DÜZ PUL';
    return hit('PUL', ak);
  }
  if (norm.includes('somun') && !norm.includes('somunlu')) {
    const ak = norm.includes('fiberli') ? 'FİBERLİ' : norm.includes('kor') ? 'KÖR' : norm.includes('flansli percin') ? 'FLANŞLI PERÇİN' : norm.includes('agac somunu') ? 'AĞAÇ SOMUNU' : 'DÜZ / UZUN';
    return hit('SOMUN', ak);
  }
  if (norm.includes('zimba') || norm.includes('tel zimba')) return hit('ZIMBA TELİ / ÇİVİ', 'ZIMBA');
  return null;
}

export function matchCoatingsAndTools(code: string, norm: string): PortTaxonomyHit | null {
  if (norm.includes('macun')) return { anaGrup: 'BOYA / KİMYASAL / YAPIŞTIRICI', kategori: 'MACUN / DOLGU', altKategori: 'MACUN', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('yapistirici') || norm.includes('tutkal') || norm.includes('aktivator') || norm.includes('loctite') || norm.includes('glue')) {
    return { anaGrup: 'BOYA / KİMYASAL / YAPIŞTIRICI', kategori: 'YAPIŞTIRICI / TUTKAL VB.', altKategori: 'YAPIŞTIRICI', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('dyson siyah') || norm.includes('lake') || norm.includes('tiner') || norm.includes('vernik') || norm.includes('sprey') || norm.includes('rotus') || norm.includes('pu astar') || norm.includes('sertlestirici') || norm.includes('ibavet') || norm.includes('akrilik boya')) {
    const ak = norm.includes('dyson') ? 'BOYA' : norm.includes('vernik') ? 'VERNİK' : norm.includes('lake') ? 'LAKE' : norm.includes('sprey') ? 'SPREY' : norm.includes('rotus') ? 'RÖTUŞ KALEMİ' : norm.includes('tiner') ? 'TİNER' : norm.includes('astar') ? 'ASTAR' : norm.includes('sertlestirici') ? 'SERTLEŞTİRİCİ' : 'BOYA';
    const isLow = norm.includes('dyson siyah');
    return { anaGrup: 'BOYA / KİMYASAL / YAPIŞTIRICI', kategori: 'BOYA / TİNER / VERNİK VB.', altKategori: ak, variantNote: '', confidenceBand: isLow ? 'LOW' : 'HIGH', reviewNote: isLow ? 'DYSON SİYAH ürün kimliği belirsiz (boya/pigment varsayımı).' : '' };
  }

  const agTool = 'AŞINDIRICI / KESİCİ TAKIM / EL ALETİ';
  if (norm.includes('flap') || (norm.includes('karbosan') && norm.includes('inox') && norm.includes('mavi'))) {
    const isMed = norm.includes('inox') && norm.includes('mavi');
    return { anaGrup: agTool, kategori: 'ZIMPARA / FLAP DİSK / KESİCİ TAŞ', altKategori: 'FLAP DİSK', variantNote: '', confidenceBand: isMed ? 'MEDIUM' : 'HIGH', reviewNote: isMed ? '40 kum inox zımpara FLAP DİSK olarak yorumlandı.' : '' };
  }
  if (norm.includes('zimpara tabani')) return { anaGrup: agTool, kategori: 'ZIMPARA / FLAP DİSK / KESİCİ TAŞ', altKategori: 'ZIMPARA TABANI', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('kesici tas')) return { anaGrup: agTool, kategori: 'ZIMPARA / FLAP DİSK / KESİCİ TAŞ', altKategori: 'KESİCİ TAŞ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('zimpara') || norm.includes('cirtli disk')) return { anaGrup: agTool, kategori: 'ZIMPARA / FLAP DİSK / KESİCİ TAŞ', altKategori: 'ZIMPARA', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('matkap ucu')) return { anaGrup: agTool, kategori: 'KESİCİ TAKIM (MATKAP / FREZE / KILAVUZ)', altKategori: 'MATKAP UCU', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('havsa') || norm.includes('freze')) return { anaGrup: agTool, kategori: 'KESİCİ TAKIM (MATKAP / FREZE / KILAVUZ)', altKategori: 'HAVŞA UCU / FREZE', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('kilavuz kolu')) return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'KILAVUZ KOLU', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('kilavuz')) return { anaGrup: agTool, kategori: 'KESİCİ TAKIM (MATKAP / FREZE / KILAVUZ)', altKategori: 'KILAVUZ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('bits') || norm.includes('yildiz uc') || norm.includes('pz1') || norm.includes('pz2')) return { anaGrup: agTool, kategori: 'KESİCİ TAKIM (MATKAP / FREZE / KILAVUZ)', altKategori: 'BİTS / UÇ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('cekic')) return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'ÇEKİÇ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('dekopaj')) return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'DEKOPAJ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('falcata')) return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'FALÇATA / BIÇAK', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('hortum') || norm.includes('jak') || norm.includes('tabanca suzgeci')) return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'PNÖMATİK / HORTUM / SÜZGEÇ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('anahtar') || norm.includes('allen alyan') || code === 'PP900699') return { anaGrup: agTool, kategori: 'EL ALETİ / ATÖLYE EKİPMANI', altKategori: 'ANAHTAR', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  return null;
}

export function matchRawTextilePackOverhead(code: string, norm: string): PortTaxonomyHit | null {
  const cu = code.toUpperCase();
  if (norm.includes('kontrplak') || norm.includes('suntalam') || norm.includes('mdflam') || norm.includes('mdf ham') || norm.includes('kayin solid') || (norm.includes('hus') && norm.includes('x'))) {
    const ak = norm.includes('kontrplak') ? 'KONTRPLAK' : norm.includes('suntalam') ? 'SUNTALAM' : norm.includes('mdflam') ? 'MDFLAM' : norm.includes('mdf ham') ? 'MDF HAM' : norm.includes('kayin solid') ? 'KAYIN SOLİD' : 'HUŞ';
    return { anaGrup: 'HAMMADDE (LEVHA / BORU)', kategori: 'LEVHA / PLAKA (SUNTALAM / MDF / KONTRPLAK / HUŞ)', altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('boru boy') || norm.includes('pvc boru')) return { anaGrup: 'HAMMADDE (LEVHA / BORU)', kategori: 'BORU (HAMMADDE)', altKategori: 'BORU', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };

  if (norm.includes('sunger') && !norm.includes('zimpara') && !norm.includes('elcik')) return { anaGrup: 'DÖŞEME / TEKSTİL / SÜNGER', kategori: 'SÜNGER / KÖPÜK', altKategori: 'SÜNGER', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('makaron')) {
    return { anaGrup: 'DÖŞEME / TEKSTİL / SÜNGER', kategori: 'ŞERİT / İP / HALAT / TOKA', altKategori: 'MAKARON', variantNote: '', confidenceBand: 'MEDIUM', reviewNote: 'MAKARON kullanım alanı net değil; ŞERİT/İP grubuna atandı.' };
  }
  if (norm.includes('serit') || norm.includes('kolon') || norm.includes('fitil') || norm.includes('toka') || norm.includes('fermuar') || norm.includes('numara ip') || norm.includes('numara siyah ip') || norm.includes('iskota polyester')) {
    const ak = norm.includes('fitil') ? 'FİTİL' : norm.includes('toka') ? 'TOKA' : norm.includes('fermuar') ? 'FERMUAR' : norm.includes('halat') ? 'HALAT' : norm.includes('ip') ? 'İP' : 'ŞERİT / KOLON';
    return { anaGrup: 'DÖŞEME / TEKSTİL / SÜNGER', kategori: 'ŞERİT / İP / HALAT / TOKA', altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (norm.includes('deri') || norm.includes('coventry') || norm.includes('pelus') || (norm.includes('astar') && !norm.includes('ibavet')) || norm.includes('kumas') || norm === 'tela' || norm.includes('elyaf')) {
    const ak = norm.includes('pelus') ? 'PELÜŞ' : norm.includes('astar') ? 'ASTAR' : norm.includes('kumas') ? 'KUMAŞ' : norm === 'tela' ? 'TELA' : norm.includes('elyaf') ? 'ELYAF' : 'DERİ';
    const isMed = norm.includes('coventry');
    return { anaGrup: 'DÖŞEME / TEKSTİL / SÜNGER', kategori: 'DÖŞEME MALZEMESİ (DERİ / PELÜŞ / KUMAŞ / ASTAR)', altKategori: ak, variantNote: '', confidenceBand: isMed ? 'MEDIUM' : 'HIGH', reviewNote: isMed ? 'Deri markası varsayımıyla DERİ olarak atandı.' : '' };
  }

  if (norm.includes('kaydirmaz')) return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'KAUÇUK / KEÇE / KAYDIRMAZ', altKategori: 'KAYDIRMAZ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('kece')) return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'KAUÇUK / KEÇE / KAYDIRMAZ', altKategori: 'KEÇE', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('kaucuk') && !norm.includes('hortum')) return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'KAUÇUK / KEÇE / KAYDIRMAZ', altKategori: 'KAUÇUK', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('euro clamp') || norm.includes('euroclamp') || norm.includes('euro klamp')) return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'TAPA / KAPAK / EUROCLAMP', altKategori: 'EUROCLAMP (BORU BAĞLANTI)', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('tapa') || norm.includes('profil kapama') || norm.includes('boru kapagi')) {
    const med = cu.startsWith('PKT');
    return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'TAPA / KAPAK / EUROCLAMP', altKategori: 'TAPA / KAPAK', variantNote: '', confidenceBand: med ? 'MEDIUM' : 'HIGH', reviewNote: med ? 'PKT kodu paket/tapa ihtimali nedeniyle inceleme notu eklendi.' : '' };
  }
  if ((norm.includes('kaynak') || norm.includes('karisim gazi')) && !norm.includes('eldiven')) return { anaGrup: 'YARDIMCI MALZEME (KAUÇUK / TAPA / KAYNAK)', kategori: 'KAYNAK MALZEMESİ', altKategori: 'KAYNAK TELİ / UCU / GAZ', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };

  if (norm.includes('koli bandi') || norm.includes('kagit bant')) return { anaGrup: 'AMBALAJ / ETİKET / LOGO', kategori: 'AMBALAJ SARF (BANT / STREÇ / NAYLON / POŞET)', altKategori: 'BANT', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (norm.includes('strec') || norm.includes('naylon') || norm.includes('battaniye') || norm.includes('kilitli poset') || norm.includes('kablo bagi') || norm.includes('cember')) {
    const ak = norm.includes('strec') ? 'STREÇ' : norm.includes('naylon') || norm.includes('battaniye') ? 'NAYLON / BATTANİYE' : norm.includes('poset') ? 'POŞET' : 'ÇEMBER / KABLO BAĞI';
    return { anaGrup: 'AMBALAJ / ETİKET / LOGO', kategori: 'AMBALAJ SARF (BANT / STREÇ / NAYLON / POŞET)', altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }

  if (norm.includes('eldiven') || norm.includes('maske') || norm.includes('gozlugu')) {
    const ak = norm.includes('eldiven') ? 'ELDİVEN' : norm.includes('maske') ? 'MASKE' : 'GÖZLÜK';
    return { anaGrup: 'GENEL GİDER (İSG / OFİS / TEMİZLİK)', kategori: 'İŞ GÜVENLİĞİ (İSG)', altKategori: ak, variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  }
  if (cu.startsWith('PPOFS') || norm.includes('toner') || norm.includes('zarf')) return { anaGrup: 'GENEL GİDER (İSG / OFİS / TEMİZLİK)', kategori: 'OFİS / KIRTASİYE', altKategori: 'KIRTASİYE', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  if (cu.startsWith('PPM')) return { anaGrup: 'GENEL GİDER (İSG / OFİS / TEMİZLİK)', kategori: 'TEMİZLİK / MUTFAK / İKRAM', altKategori: 'TEMİZLİK-MUTFAK', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' };
  return null;
}
