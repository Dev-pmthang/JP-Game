export function downloadText(filename: string, text: string, type = 'application/json'): void {
  downloadFile(filename, text, type);
}

/** Offers `data` to the player as a file download. Nothing leaves the device. */
export function downloadFile(filename: string, data: string | Uint8Array, type: string): void {
  // Bytes are copied into a buffer of their own, which is what a Blob accepts.
  const part = typeof data === 'string' ? data : new Uint8Array(data);
  const url = URL.createObjectURL(new Blob([part], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
