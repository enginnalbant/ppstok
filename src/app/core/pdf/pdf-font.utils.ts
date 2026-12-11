import type { jsPDF } from 'jspdf';

export function formatDateTr(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
}

export function pdfSafe(text: string | undefined | null, hasLoadedFont: boolean): string {
  if (!text) return '';
  if (hasLoadedFont) return text;
  return text
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C');
}

async function fetchFontBase64(url: string): Promise<string | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function loadPdfUnicodeFont(doc: jsPDF): Promise<boolean> {
  try {
    const base64Reg = await fetchFontBase64(
      'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Regular.ttf'
    );
    if (!base64Reg) return false;

    doc.addFileToVFS('Roboto-Regular.ttf', base64Reg);
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');

    const base64Bold = await fetchFontBase64(
      'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Medium.ttf'
    );
    if (base64Bold) {
      doc.addFileToVFS('Roboto-Bold.ttf', base64Bold);
      doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
    }

    doc.setFont('Roboto', 'normal');
    return true;
  } catch (e) {
    console.warn('Roboto font stream failed. Falling back to Helvetica with ASCII transcription:', e);
    return false;
  }
}
