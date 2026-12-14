import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getTelegramWebApp, inTelegram } from '../lib/tg';

export function useBackButton(customBack?: () => void) {
  const navigate = useNavigate();
  const customBackRef = useRef(customBack);

  useEffect(() => {
    customBackRef.current = customBack;
  }, [customBack]);

  useEffect(() => {
    const tg = getTelegramWebApp();
    const bb = tg?.BackButton;
    if (!inTelegram || !bb) return;

    const handleBack = () => {
      if (customBackRef.current) {
        customBackRef.current();
      } else {
        navigate(-1);
      }
    };

    bb.show();
    bb.onClick(handleBack);
    return () => {
      bb.offClick(handleBack);
      bb.hide();
    };
  }, [navigate]);
}
