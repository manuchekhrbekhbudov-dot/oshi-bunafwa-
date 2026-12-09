import { createContext, useContext, useState, type ReactNode } from 'react';
import { TransactionFormModal } from '../forms/TransactionForm';
import { TransferFormModal } from '../forms/TransferForm';

type Kind = 'INCOME' | 'EXPENSE' | 'TRANSFER' | null;
export interface QuickPreset { amount?: string; text?: string }
const Ctx = createContext<(k: Exclude<Kind, null>, preset?: QuickPreset) => void>(() => undefined);

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ kind: Kind; preset: QuickPreset | null }>({ kind: null, preset: null });
  const open = (kind: Exclude<Kind, null>, preset?: QuickPreset) => setState({ kind, preset: preset ?? null });
  const close = () => setState({ kind: null, preset: null });
  const kind = state.kind;
  return (
    <Ctx.Provider value={open}>
      {children}
      <TransactionFormModal open={kind === 'INCOME' || kind === 'EXPENSE'} kind={kind === 'EXPENSE' ? 'EXPENSE' : 'INCOME'} preset={state.preset} onClose={close} />
      <TransferFormModal open={kind === 'TRANSFER'} onClose={close} />
    </Ctx.Provider>
  );
}

export const useQuickAdd = () => useContext(Ctx);
