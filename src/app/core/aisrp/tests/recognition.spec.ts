import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HidScannerBuffer } from '../capture/hid-scanner.utils';
import {
  CameraLeaseManager,
  buildCameraConstraints,
  createAdaptiveFrameScheduler,
  probeCameraCapabilities
} from '../capture/camera-controller.utils';
import {
  analyzeImageQuality,
  calculateSafeRoiAndScale,
  enhanceImageDataForDecode
} from '../vision/image-quality.utils';
import { parseGs1DigitalLink, parseGs1ElementString } from '../recognition/gs1-parser.utils';
import { validateBarcode, validateGtinCheckDigit } from '../recognition/barcode-validator.utils';
import { classifyQrPayload } from '../recognition/qr-intelligence.utils';
import { UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import { understandProductLabel } from '../recognition/label-understanding.utils';

function makeRgbaFrame(width: number, height: number, pixelFn: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = pixelFn(x, y);
      const p = (y * width + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = v;
      data[p + 3] = 255;
    }
  }
  return { data, width, height };
}

describe('AISRP Barcode Validator & Mod-10 Checksums', () => {
  it('validates valid EAN-13, EAN-8, UPC-A, UPC-E and ITF-14 check digits', () => {
    assert.equal(validateGtinCheckDigit('4006381333931'), true);
    assert.equal(validateBarcode('4006381333931', 'EAN_13').valid, true);
    assert.equal(validateBarcode('96385074', 'EAN_8').valid, true);
    assert.equal(validateBarcode('036000291452', 'UPC_A').valid, true);
    assert.equal(validateBarcode('04252614', 'UPC_E').valid, true);
    assert.equal(validateBarcode('04252615', 'UPC_E').valid, false);
    assert.equal(validateBarcode('10012345678902', 'ITF_14').valid, true);
  });

  it('rejects invalid EAN-13, EAN-8, and UPC-A check digits cleanly', () => {
    const ean13Bad = validateBarcode('4006381333932', 'EAN_13');
    assert.equal(ean13Bad.valid, false);
    assert.equal(ean13Bad.checkDigitValid, false);

    const ean8Bad = validateBarcode('96385075', 'EAN_8');
    assert.equal(ean8Bad.valid, false);
    assert.equal(ean8Bad.checkDigitValid, false);

    const upcaBad = validateBarcode('036000291453', 'UPC_A');
    assert.equal(upcaBad.valid, false);
    assert.equal(upcaBad.checkDigitValid, false);
  });

  it('preserves significant leading zeros and rawValue verbatim', () => {
    const raw = '  0012345678905\n';
    const res = validateBarcode(raw, 'EAN_13');
    assert.equal(res.valid, true);
    assert.equal(res.rawValue, raw);
    assert.equal(res.canonicalValue, '0012345678905');
    assert.equal(res.canonicalValue.startsWith('00'), true);
  });

  it('validates 1D/2D industrial symbologies including Code128, Code39, DataMatrix, PDF417, Aztec', () => {
    assert.equal(validateBarcode('*BRG-6204*', 'CODE_39').canonicalValue, 'BRG-6204');
    assert.equal(validateBarcode('SN-998877', 'CODE_128').valid, true);
    assert.equal(validateBarcode('DM-PAYLOAD-01', 'DATA_MATRIX').valid, true);
    assert.equal(validateBarcode('PDF417-DATA', 'PDF417').valid, true);
    assert.equal(validateBarcode('AZTEC-DATA', 'AZTEC').valid, true);
  });
});

describe('AISRP GS1-128 & GS1 Digital Link Parser', () => {
  it('parses GS1-128 element strings with FNC1 separators for AI 01/10/11/17/21/30', () => {
    const payload = ']C10104006381333931112501151727123110LOT-42A\u001d21SN-9001\u001d3012';
    const gs1 = parseGs1ElementString(payload);
    assert.ok(gs1);
    assert.equal(gs1.gtin, '04006381333931');
    assert.equal(gs1.manufacturingDate, '2025-01-15');
    assert.equal(gs1.expirationDate, '2027-12-31');
    assert.equal(gs1.batchLot, 'LOT-42A');
    assert.equal(gs1.serialNumber, 'SN-9001');
    assert.equal(gs1.quantity, 12);

    const validated = validateBarcode(payload);
    assert.equal(validated.symbology, 'GS1_128');
    assert.equal(validated.valid, true);
    assert.equal(validated.checkDigitValid, true);
  });

  it('rejects GS1-128 when AI 01 GTIN Mod-10 check digit is corrupt', () => {
    const badGs1 = '(01)04006381333939(10)LOT1(17)280101';
    const validated = validateBarcode(badGs1);
    assert.equal(validated.symbology, 'GS1_128');
    assert.equal(validated.valid, false);
    assert.equal(validated.checkDigitValid, false);
  });

  it('parses GS1 Digital Link URLs extracting AI 01, 10, 17, 21 and 37', () => {
    const url = 'https://id.gs1.org/01/04006381333931/10/BATCH99/21/SER778?17=280630&37=24';
    const gs1 = parseGs1DigitalLink(url);
    assert.ok(gs1);
    assert.equal(gs1.gtin, '04006381333931');
    assert.equal(gs1.batchLot, 'BATCH99');
    assert.equal(gs1.serialNumber, 'SER778');
    assert.equal(gs1.expirationDate, '2028-06-30');
    assert.equal(gs1.quantity, 24);
  });
});

describe('AISRP QR Intelligence & Security Invariant', () => {
  it('classifies all QR payload types and enforces allowAutoNavigate=false always', () => {
    const internal1 = classifyQrPayload('INV-PA-0042');
    assert.equal(internal1.kind, 'aurolis_internal');
    assert.equal(internal1.stockCode, 'INV-PA-0042');
    assert.equal(internal1.allowAutoNavigate, false);

    const internal2 = classifyQrPayload('AUROLIS:SKU:BRG-6204-2RS');
    assert.equal(internal2.kind, 'aurolis_internal');
    assert.equal(internal2.stockCode, 'BRG-6204-2RS');
    assert.equal(internal2.allowAutoNavigate, false);

    const dl = classifyQrPayload('https://id.gs1.org/01/04006381333931/10/L99/21/S01?17=281231');
    assert.equal(dl.kind, 'gs1_digital_link');
    assert.equal(dl.gs1?.batchLot, 'L99');
    assert.equal(dl.allowAutoNavigate, false);

    const url = classifyQrPayload('https://supplier.example.com/item/6204-2rs');
    assert.equal(url.kind, 'product_url');
    assert.equal(url.domainHost, 'supplier.example.com');
    assert.equal(url.allowAutoNavigate, false);

    const json = classifyQrPayload('{"stockCode":"BRG-6204-2RS","qty":10}');
    assert.equal(json.kind, 'structured_json');
    assert.equal(json.stockCode, 'BRG-6204-2RS');
    assert.equal(json.allowAutoNavigate, false);

    const stock = classifyQrPayload('BRG-6204-2RS');
    assert.equal(stock.kind, 'stock_code');
    assert.equal(stock.allowAutoNavigate, false);

    const unsafe = classifyQrPayload('javascript:alert(1)');
    assert.equal(unsafe.valid, false);
    assert.equal(unsafe.allowAutoNavigate, false);
  });
});

describe('AISRP HID Scanner Wedge Buffer', () => {
  it('captures rapid <60ms bursts with leading zeros and ignores slow human typing', () => {
    const hid = new HidScannerBuffer({ maxInterKeyMs: 60 });
    const burst = '0012345678905';
    let t = 1000;
    for (const ch of burst) {
      assert.equal(hid.feed({ key: ch, timestamp: t }), null);
      t += 12;
    }
    const scanned = hid.feed({ key: 'Enter', timestamp: t });
    assert.ok(scanned);
    assert.equal(scanned.normalizedValue, '0012345678905');
    assert.equal(scanned.terminator, 'Enter');

    let slowT = 5000;
    for (const ch of 'MANUAL123') {
      assert.equal(hid.feed({ key: ch, timestamp: slowT }), null);
      slowT += 140;
    }
    assert.equal(hid.feed({ key: 'Enter', timestamp: slowT }), null);
  });
});

describe('AISRP Camera Lease Guard, Scheduler & Decoder Adapter', () => {
  it('enforces single camera lease ownership and supports preemption & release', () => {
    const mgr = new CameraLeaseManager();
    let revoked = false;
    const first = mgr.acquire('wizard-scanner', { onRevoke: () => { revoked = true; } });
    assert.equal(first.granted, true);
    const dup = mgr.acquire('requisition-modal');
    assert.equal(dup.granted, false);
    assert.equal(dup.activeOwnerId, 'wizard-scanner');

    const preempted = mgr.acquire('requisition-modal', { preempt: true });
    assert.equal(preempted.granted, true);
    assert.equal(revoked, true);
    assert.equal(mgr.release(preempted.lease!.leaseId), true);
    assert.equal(mgr.getActiveLease(), null);
    assert.equal((buildCameraConstraints({ highRes: true }).video as MediaTrackConstraints).width !== undefined, true);
    assert.equal(probeCameraCapabilities(null).torch, false);
  });

  it('prevents overlapping decode jobs via processing lock and runs only one decoder backend per frame', async () => {
    let releaseFrame!: () => void;
    const gate = new Promise<void>(r => { releaseFrame = r; });
    const scheduler = createAdaptiveFrameScheduler(null, { onFrame: () => gate });
    const firstTick = scheduler.triggerTick();
    const overlap = await scheduler.triggerTick();
    assert.equal(overlap, false);
    assert.equal(scheduler.getDroppedFrames(), 1);
    releaseFrame();
    assert.equal(await firstTick, true);

    let zxingCalled = 0;
    const adapter = new UnifiedBarcodeDecoderAdapter({
      nativeDetectorFactory: () => ({
        detect: async () => [{ rawValue: '4006381333931', format: 'ean_13' }]
      }),
      zxingReaderFactory: async () => {
        zxingCalled++;
        throw new Error('should not initialize zxing when native succeeds');
      }
    });
    const decoded = await adapter.decode({});
    assert.equal(decoded?.backend, 'native');
    assert.equal(decoded?.validation.valid, true);
    assert.equal(zxingCalled, 0);
  });
});

describe('AISRP Image Quality & Industrial Label Understanding', () => {
  it('distinguishes sharp vs blurry frames, computes safe ROI, and enhances contrast', () => {
    const blurry = makeRgbaFrame(32, 32, () => 120);
    const sharp = makeRgbaFrame(32, 32, (x, y) => ((x + y) % 2 === 0 ? 20 : 235));
    const blurReport = analyzeImageQuality(blurry);
    const sharpReport = analyzeImageQuality(sharp);
    assert.equal(blurReport.isBlurry, true);
    assert.equal(sharpReport.isBlurry, false);
    assert.ok(sharpReport.sharpnessScore > blurReport.sharpnessScore);

    const roi = calculateSafeRoiAndScale(3840, 2160, { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }, 1280);
    assert.ok(roi.targetWidth <= 1280 && roi.targetHeight <= 1280);

    const lowContrast = makeRgbaFrame(24, 24, x => (x < 12 ? 110 : 130));
    const enhanced = enhanceImageDataForDecode(lowContrast, 'contrast');
    assert.equal(enhanced.data[0], 0);
    assert.equal(enhanced.data[(24 * 12 + 20) * 4], 255);
  });

  it('extracts structured fields from bearing, Siemens, and Turkish fastener labels', () => {
    const brg = understandProductLabel('SKF BRG-6204-2RS\n20 x 47 x 14 mm Çelik\nLOT:L2409 EXP:2028-06-30 10 ADET');
    assert.equal(brg.stockCode, 'BRG-6204-2RS');
    assert.equal(brg.model, '6204-2RS');
    assert.equal(brg.brand, 'SKF');
    assert.equal(brg.dimensions, '20 x 47 x 14 mm');
    assert.equal(brg.material, 'Steel');
    assert.equal(brg.batchNumber, 'L2409');
    assert.equal(brg.expDate, '2028-06-30');
    assert.equal(brg.packagingQty, 10);
    assert.equal(brg.unit, 'Adet');
    assert.ok(brg.fields.every(f => f.validationStatus === 'pending'));

    const trFastener = understandProductLabel('BMB BŞL VİDA M8X30 ZN');
    assert.equal(trFastener.dimensions, 'M8x30');
    assert.equal(trFastener.surface, 'Zinc');
    assert.equal(trFastener.attributes['productType'], 'Screw');
    assert.equal(trFastener.attributes['headType'], 'Rounded Head (Bombe)');
    assert.equal(trFastener.attributes['thread'], 'M8');
    assert.equal(trFastener.attributes['length'], '30mm');
    assert.ok(trFastener.fields.every(f => f.validationStatus === 'pending'));

    const siemens = understandProductLabel('SIEMENS 3WL2112-4AS32-1AA0 SN:S-88412');
    assert.equal(siemens.brand, 'SIEMENS');
    assert.equal(siemens.model, '3WL2112-4AS32-1AA0');
    assert.equal(siemens.serialNumber, 'S-88412');
  });
});
