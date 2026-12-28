import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob } from './download';
import { downloadQrPng } from './qr';

vi.mock('./download', () => ({ downloadBlob: vi.fn() }));
vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,iVBORw0KGgo=') },
}));

describe('QR PNG download under the production CSP', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.fails('#132: does not fetch a data: URL (connect-src is only self)', async () => {
    // The server's `default-src 'self'` is the connect-src: the browser rejects fetch('data:…')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Refused to connect (CSP)')));
    await downloadQrPng('http://hotel-pc:3000/?key=abc', 'housekeeper-qr.png');
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'image/png', size: 8 }),
      'housekeeper-qr.png',
    );
  });
});
