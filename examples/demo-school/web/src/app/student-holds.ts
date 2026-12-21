import { useQuery } from '@tanstack/react-query';
import { studentHoldsKey } from './query-keys.ts';
import { useSlotGate } from './slot-gate.tsx';

/** The current holds of the student, which every page reads through one query, so that Slot Gate is asked once. */
export function useStudentHolds() {
  const client = useSlotGate();
  return useQuery({
    queryKey: studentHoldsKey,
    queryFn: ({ signal }) => client.listStudentHolds({ signal }),
  });
}
