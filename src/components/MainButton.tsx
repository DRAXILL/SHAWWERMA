import { useEffect, useRef } from 'react';
import { getTelegramWebApp, inTelegram } from '../lib/tg';

interface MainButtonProps {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  visible?: boolean;
}

export function MainButton({
  text,
  onClick,
  disabled = false,
  loading = false,
  visible = true,
}: MainButtonProps) {
  const cbRef = useRef(onClick);

  useEffect(() => {
    cbRef.current = onClick;
  }, [onClick]);

  const tg = getTelegramWebApp();
  const isNative = Boolean(inTelegram && tg?.MainButton);

  useEffect(() => {
    if (!isNative || !tg?.MainButton) return;
    const mb = tg.MainButton;
    const handler = () => cbRef.current();
    mb.onClick(handler);
    return () => {
      mb.offClick(handler);
      mb.hide();
    };
  }, [isNative, tg]);

  useEffect(() => {
    if (!isNative || !tg?.MainButton) return;
    const mb = tg.MainButton;
    if (!visible) {
      mb.hide();
      return;
    }
    mb.setParams({
      text,
      is_visible: true,
      is_active: !disabled && !loading,
    });
    if (loading) {
      mb.showProgress();
    } else {
      mb.hideProgress();
    }
  }, [isNative, tg, text, disabled, loading, visible]);

  if (isNative || !visible) {
    return null;
  }

  return (
    <div
      style={{
        position: 'sticky',
        bottom: 0,
        paddingTop: 10,
        paddingBottom: 'calc(10px + var(--tg-safe-area-inset-bottom, 0px))',
        background: 'var(--bg, #ffffff)',
      }}
    >
      <button
        type="button"
        className="btn"
        disabled={disabled || loading}
        onClick={() => cbRef.current()}
        style={{ width: '100%' }}
      >
        {loading ? 'Отправка...' : text}
      </button>
    </div>
  );
}
