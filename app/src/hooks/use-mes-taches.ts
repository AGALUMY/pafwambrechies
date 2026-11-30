import { useBureau } from '@/lib/bureau';
import { todayISO } from '@/lib/format';
import { resumerMesTaches } from '@/lib/mes-taches';
import { useMember } from '@/lib/session';

/** Les tâches du bureau qui attendent la personne connectée (à utiliser seulement côté bureau). */
export function useMesTaches() {
  const { profile } = useMember();
  const bureau = useBureau();
  return resumerMesTaches(bureau.data?.taches ?? [], profile.id, todayISO());
}
