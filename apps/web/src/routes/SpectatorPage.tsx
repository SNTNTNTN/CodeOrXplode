import { useEffect, useState } from 'react';
import { defaultBoothAdapter, subscribeAdminAuthChanges } from '../admin';
import { SpectatorView } from '../spectator';
import { NotFoundPage } from './NotFoundPage';

type AccessState = 'checking' | 'granted' | 'denied';

export function SpectatorPage() {
  const [access, setAccess] = useState<AccessState>('checking');

  useEffect(() => {
    let active = true;

    const verify = () => {
      defaultBoothAdapter
        .verifyAdminSession()
        .then((granted) => {
          if (active) {
            setAccess(granted ? 'granted' : 'denied');
          }
        })
        .catch(() => {
          if (active) {
            setAccess('denied');
          }
        });
    };

    verify();
    const unsubscribe = subscribeAdminAuthChanges(verify);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (access === 'checking') {
    return null;
  }

  return access === 'granted' ? <SpectatorView /> : <NotFoundPage />;
}
