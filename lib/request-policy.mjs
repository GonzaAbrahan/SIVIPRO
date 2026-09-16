export function mutationAllowed(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
export function fileSignatureMatches(bytes, mime) {
  const starts = values => values.every((value, i) => bytes[i] === value);
  if (mime === 'image/jpeg') return starts([255,216,255]);
  if (mime === 'image/png') return starts([137,80,78,71,13,10,26,10]);
  if (mime === 'application/pdf') return starts([37,80,68,70,45]);
  return mime === 'image/webp' && starts([82,73,70,70]) && [87,69,66,80].every((v,i) => bytes[i+8] === v);
}
export function safeDownloadName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0,180) || 'comprobante';
}
