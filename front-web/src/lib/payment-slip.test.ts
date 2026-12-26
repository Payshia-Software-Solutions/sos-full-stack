import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadPaymentSlip } from './payment-slip';
import { LMS_API_URL } from './config';

function slipForm() {
  const fd = new FormData();
  fd.append('studentNumber', '123');
  fd.append('amount', '15000');
  fd.append('bank', 'Bank of Ceylon (BOC)');
  fd.append('branch', 'Pelmadulla Branch');
  fd.append('paymentReason', 'course');
  fd.append('slip', new File(['x'], 'slip.jpg', { type: 'image/jpeg' }));
  return fd;
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('uploadPaymentSlip', () => {
  it('posts the slip to the API without custom headers, so no CORS preflight is needed', async () => {
    const fetchMock = mockFetch(Response.json({ success: true, message: 'ok', reference: 7 }, { status: 201 }));

    const res = await uploadPaymentSlip(slipForm());

    expect(res).toEqual({ success: true, message: 'ok', reference: 7 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${LMS_API_URL}/payment-portal-requests`);
    expect(init.method).toBe('POST');
    expect(init.headers).toBeUndefined();
    expect(init.body.get('number_type')).toBe('ref_number');
    expect(init.body.get('reference')).toBe('123');
    expect(init.body.get('slip').name).toBe('slip.jpg');
  });

  it('shows the API error message', async () => {
    mockFetch(Response.json({ success: false, error: 'Duplicate image detected.' }, { status: 409 }));
    expect(await uploadPaymentSlip(slipForm())).toEqual({ success: false, message: 'Duplicate image detected.' });
  });

  it('reports the status when the host answers with an HTML error page', async () => {
    mockFetch(new Response('<html>406</html>', { status: 406 }));
    const res = await uploadPaymentSlip(slipForm());
    expect(res.success).toBe(false);
    expect(res.message).toContain('406');
  });

  it('does not call the API without a slip', async () => {
    const fetchMock = mockFetch(Response.json({}));
    const fd = slipForm();
    fd.delete('slip');
    expect((await uploadPaymentSlip(fd)).success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
