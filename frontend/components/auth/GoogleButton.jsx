'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';

export function GoogleButton({ busy, setBusy, setError }) {
  const { signInGoogle, status } = useAuth();
  const [opening, setOpening] = useState(false);

  async function start() {
    setError('');
    setOpening(true);
    setBusy(true);
    try {
      const result = await signInGoogle();
      if (result.error) setError(result.error);
    } finally {
      setOpening(false);
      setBusy(false);
    }
  }

  return (
    <div className="mb-5 space-y-4">
      <Button type="button" variant="outline" className="w-full min-h-12 text-base"
        disabled={busy || status === 'loading'} onClick={start}>
        {opening ? 'Connecting to Google...' : 'Continue with Google'}
      </Button>
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="grow border-t" />or use email<span className="grow border-t" />
      </div>
    </div>
  );
}
