const encoder = new TextEncoder();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zipUint32(value) {
  const a = new Uint8Array(4);
  new DataView(a.buffer).setUint32(0, value >>> 0, true);
  return a;
}
function zipUint16(value) {
  const a = new Uint8Array(2);
  new DataView(a.buffer).setUint16(0, value, true);
  return a;
}
function concatBytes(chunks) {
  const out = new Uint8Array(chunks.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
function zipFiles(input) {
  const files = input.map((file) => ({
      ...file,
      name: encoder.encode(file.name),
      data: typeof file.data === 'string' ? encoder.encode(file.data) : file.data,
    })),
    locals = [],
    centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = file.name,
      data = file.data,
      crc = crc32(data),
      local = concatBytes([
        zipUint32(0x04034b50),
        zipUint16(20),
        zipUint16(0),
        zipUint16(0),
        zipUint16(0),
        zipUint16(0),
        zipUint32(crc),
        zipUint32(data.length),
        zipUint32(data.length),
        zipUint16(name.length),
        zipUint16(0),
        name,
        data,
      ]);
    locals.push(local);
    const central = concatBytes([
      zipUint32(0x02014b50),
      zipUint16(20),
      zipUint16(20),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint32(crc),
      zipUint32(data.length),
      zipUint32(data.length),
      zipUint16(name.length),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint32(0),
      zipUint32(offset),
      name,
    ]);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((n, a) => n + a.length, 0),
    end = concatBytes([
      zipUint32(0x06054b50),
      zipUint16(0),
      zipUint16(0),
      zipUint16(files.length),
      zipUint16(files.length),
      zipUint32(centralSize),
      zipUint32(offset),
      zipUint16(0),
    ]);
  return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
}
function openFramesDialog() {
  if (!state.parameters.length) {
    message('Add a parameter first.', true);
    return;
  }
  $('framesDialog').showModal();
}
async function exportAnimationFrames(name, count, format) {
  const p = parameterByName(name);
  if (!p) throw Error('Choose a parameter');
  count = Math.max(2, Math.min(120, Math.floor(Number(count) || 0)));
  stopParameter(name, false);
  const original = p.value,
    files = [];
  try {
    for (let i = 0; i < count; i++) {
      p.value = numberExpr(p.min + ((p.max - p.min) * i) / (count - 1));
      renderCache.clear();
      render();
      const tag = String(i).padStart(3, '0');
      if (format === 'svg') files.push({ name: `frame-${tag}.svg`, data: exportSVG() });
      else
        files.push({
          name: `frame-${tag}.tex`,
          data: makeTikZSources({
            output: 'picture',
            macros: 'inline',
            size: 'natural',
            frame: true,
            boundary: exportPrefs.boundary,
            margin: exportPrefs.margin,
          }).tex,
        });
    }
    if (format === 'tikz') {
      const needsCalc = files.some((file) =>
        /\\hyp(?:Geodesic(?:Ideal)?|Segment|Ray|Circle|Horocycle|Diameter)[\[{]/.test(file.data)
      );
      files.push({
        name: 'beamer.tex',
        data:
          '\\documentclass{beamer}\n\\usepackage{tikz,amsmath,pgffor}\n' +
          latexExtra(currentLatex(), 'preamble') +
          latexExtra(currentLatex(), 'macros') +
          '\\begin{document}\n' +
          (needsCalc ? '\\usetikzlibrary{calc}\n' : '') +
          '\\foreach \\i in {' +
          Array.from({ length: count }, (_, i) => String(i).padStart(3, '0')).join(',') +
          '}{\\begin{frame}\\input{frame-\\i.tex}\\end{frame}}\n\\end{document}\n',
      });
    }
  } finally {
    p.value = original;
    renderCache.clear();
    render();
  }
  return { files, blob: zipFiles(files), count: format === 'tikz' ? count + 1 : count };
}
