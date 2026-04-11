const { parentPort, workerData } = require('worker_threads');

function encodePDF({ imageData, width, height, quality }) {
  try {
    const canvas = createOffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imageData, 0, 0);

    return canvas.convertToBlob({ type: 'image/jpeg', quality }).then(jpegBlob => {
      return jpegBlob.arrayBuffer().then(jpegBuffer => {
        const jpegData = new Uint8Array(jpegBuffer);
        const pdf = buildMinimalPDF(jpegData, width, height);
        return { success: true, data: pdf.buffer, size: pdf.byteLength };
      });
    }).catch(err => ({ success: false, error: err.message }));
  } catch (err) {
    return Promise.resolve({ success: false, error: err.message });
  }
}

function buildMinimalPDF(jpegData, imgWidth, imgHeight) {
  const ptWidth = (imgWidth * 72) / 96;
  const ptHeight = (imgHeight * 72) / 96;
  const streamContent = `q ${ptWidth.toFixed(2)} 0 0 ${ptHeight.toFixed(2)} 0 0 cm /Im0 Do Q`;

  const header = '%PDF-1.4\n';
  const catalog = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  const pages = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
  const page = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptWidth.toFixed(2)} ${ptHeight.toFixed(2)}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>\nendobj\n`;
  const contentStream = `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
  const imageHeader = `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegData.length} >>\nstream\n`;
  const imageFooter = '\nendstream\nendobj\n';

  const offsets = [];
  offsets.push(header.length);
  offsets.push(offsets[0] + catalog.length);
  offsets.push(offsets[1] + pages.length);
  offsets.push(offsets[2] + page.length);
  offsets.push(offsets[3] + contentStream.length);
  offsets.push(offsets[4] + imageHeader.length);

  const xrefOffset = offsets[5] + jpegData.length + imageFooter.length;
  const xref = `xref\n0 6\n0000000000 65535 f \n${String(offsets[0]).padStart(10, '0')} 00000 n \n${String(offsets[1]).padStart(10, '0')} 00000 n \n${String(offsets[2]).padStart(10, '0')} 00000 n \n${String(offsets[3]).padStart(10, '0')} 00000 n \n${String(offsets[4]).padStart(10, '0')} 00000 n \n`;
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const result = new Uint8Array(xrefOffset + xref.length + trailer.length);
  let pos = 0;

  function write(str) {
    for (let i = 0; i < str.length; i++) result[pos++] = str.charCodeAt(i);
  }

  write(header);
  write(catalog);
  write(pages);
  write(page);
  write(contentStream);
  write(imageHeader);

  for (let i = 0; i < jpegData.length; i++) {
    result[pos++] = jpegData[i];
  }

  write(imageFooter);
  write(xref);
  write(trailer);

  return result;
}

function createOffscreenCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

if (typeof parentPort !== 'undefined') {
  parentPort.on('message', (data) => {
    const { type, payload } = data;

    switch (type) {
      case 'encode-pdf':
        encodePDF(payload).then(result => {
          parentPort.postMessage({ type: 'pdf-result', payload: result });
        });
        break;

      default:
        console.warn('Unknown worker message type:', type);
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { encodePDF, buildMinimalPDF };
}
