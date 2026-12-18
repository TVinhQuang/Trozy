import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './api';
import { Modal } from './ui';

type Review = { message: string; resolve: (confirmed: boolean) => void };

export function useDuplicateReview(scope: string) {
  const waiting = useRef<Review | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const active = useRef(scope);
  useEffect(() => {
    active.current = scope;
    setReview(null);
    return () => {
      active.current = '';
      waiting.current?.resolve(false);
      waiting.current = null;
    };
  }, [scope]);

  const submit = useCallback(async (path: string, method: string, input: Record<string,unknown>) => {
    const send = (payload: Record<string,unknown>) => api(path, {method, body: JSON.stringify(payload)});
    try {
      return await send(input);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 409 || !error.duplicateToken ||
          waiting.current || active.current !== scope) throw error;
      const allowed = await new Promise<boolean>(resolve => {
        waiting.current = {message:error.message,resolve};
        setConfirmed(false);
        setReview(waiting.current);
      });
      if (!allowed || scope !== active.current) throw new Error('Đã dừng thao tác. Không ghi thêm giao dịch.');
      // A new conflict, even after approval, must be reviewed again.
      return send({...input,duplicateToken:error.duplicateToken});
    }
  }, [scope]);

  function finish(allowed: boolean) {
    waiting.current?.resolve(allowed);
    waiting.current = null;
    setReview(null);
  }
  const dialog = review && <Modal title="Kiểm tra giao dịch trùng" onClose={() => finish(false)}>
    <div className="stack duplicate-review">
      <p>{review.message}</p>
      <p>Nếu vừa bấm lưu hai lần hoặc mất kết nối, hãy giữ giao dịch đã có.</p>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        <span>Tôi đã đối chiếu và xác nhận đây là một giao dịch khác.</span></label>
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => finish(false)}>Không ghi thêm</button>
        <button type="button" className="btn btn-warning" disabled={!confirmed} onClick={() => finish(true)}>Ghi giao dịch riêng</button>
      </div>
    </div>
  </Modal>;
  return {submit,dialog};
}
