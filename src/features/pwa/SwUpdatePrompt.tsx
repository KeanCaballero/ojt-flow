import { useRegisterSW } from 'virtual:pwa-register/react';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

export function SwUpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Registration errors should never interrupt core UI flows
    },
  });

  const shownRef = useRef(false);

  useEffect(() => {
    if (!needRefresh || shownRef.current) {
      return;
    }
    shownRef.current = true;

    toast('A new version of OJT Flow is ready', {
      duration: Infinity,
      description: 'Update now to load the latest improvements.',
      action: {
        label: 'Update',
        onClick: () => {
          void updateServiceWorker(true);
        },
      },
    });
  }, [needRefresh, updateServiceWorker]);

  return null;
}
