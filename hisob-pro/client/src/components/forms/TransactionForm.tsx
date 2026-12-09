import { useEffect, useMemo, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { Banknote, Building2, Camera, CreditCard, ScanLine, Sparkles, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Field';
import { useI18n } from '../../i18n';
import { useAccounts, useCategories, useFinanceMutation } from '../../hooks/queries';
import { api, ApiError } from '../../lib/api';
import { toLocalInput } from '../../lib/dates';
import { normalizeAmount, validAmount } from '../../lib/format';
import { compressImage, photoUrl } from '../../lib/image';
import { enqueue, newClientId } from '../../lib/offline';
import type { AccountType, Currency, PaymentMethod, Transaction } from '../../lib/types';
import { useFormErrors } from './useForm';

const PM_ICON = { CASH: Banknote, CARD: CreditCard, BANK: Building2 };
const defaultPm = (t: AccountType): PaymentMethod => (t === 'CASH' ? 'CASH' : t === 'BANK' ? 'BANK' : 'CARD');

export function TransactionFormModal({
  open,
  onClose,
  kind,
  initial,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  kind: 'INCOME' | 'EXPENSE';
  initial?: Transaction | null;
  /** Аз овоз: маблағ ва матн пешакӣ пур карда мешаванд */
  preset?: { amount?: string; text?: string } | null;
}) {
  const { t, lang } = useI18n();
  const accounts = useAccounts();
  const cats = useCategories(kind);
  const { errors, setErrors, handle, toast } = useFormErrors();
  const active = useMemo(() => (accounts.data?.accounts ?? []).filter((a) => !a.archived), [accounts.data]);

  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('TJS');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [occurredAt, setOccurredAt] = useState(toLocalInput());
  const [text, setText] = useState('');
  const [pm, setPm] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  // Сурат: newPhoto — сурати нав (dataURL); removePhoto — сурати мавҷуда нест карда шавад
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const receipt = useQuery({ queryKey: ['receipt-enabled'], queryFn: () => api.get<{ enabled: boolean }>('/receipt'), staleTime: 10 * 60_000, enabled: open });

  // Ҳангоми кушодан ҳамаи майдонҳо якбора гузошта мешаванд (ҳисоби амалиёти таҳриршаванда иваз намешавад)
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setNewPhoto(null);
    setRemovePhoto(false);
    if (initial) {
      setAmount(initial.amount);
      setCurrency(initial.currency);
      setAccountId(initial.accountId);
      setCategoryId(initial.categoryId ?? '');
      setOccurredAt(toLocalInput(initial.occurredAt));
      setText((kind === 'INCOME' ? initial.source : initial.purpose) ?? '');
      setPm(initial.paymentMethod ?? 'CASH');
      setNote(initial.note ?? '');
    } else {
      const first = active.find((a) => a.currency === 'TJS');
      setAmount(preset?.amount ?? '');
      setCurrency('TJS');
      setAccountId(first?.id ?? '');
      setPm(first ? defaultPm(first.type) : 'CASH');
      setCategoryId('');
      setOccurredAt(toLocalInput());
      setText(preset?.text ?? '');
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const forCurrency = active.filter((a) => a.currency === currency);

  // Агар ҳисобҳо дертар бор шаванд (формаи нав), аввалин ҳисоби мувофиқро интихоб мекунем
  useEffect(() => {
    if (open && !initial && !accountId && forCurrency[0]) {
      setAccountId(forCurrency[0].id);
      setPm(defaultPm(forCurrency[0].type));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active.length]);

  /** Иваз кардани асъор аз ҷониби корбар → ҳисоби мувофиқ интихоб мешавад */
  const changeCurrency = (c: Currency) => {
    setCurrency(c);
    const first = active.find((a) => a.currency === c);
    setAccountId(first?.id ?? '');
    if (first) setPm(defaultPm(first.type));
  };

  /** Ҳисоб иваз шуд → усули пардохт мувофиқи навъи ҳисоб (нақд → Нақд, корт → Корт, бонк → Бонк) */
  const changeAccount = (id: string) => {
    setAccountId(id);
    const acc = active.find((a) => a.id === id);
    if (acc) setPm(defaultPm(acc.type));
  };

  useEffect(() => {
    if (open && !initial && !categoryId && cats.data?.length) setCategoryId(cats.data[0].id);
  }, [open, cats.data, categoryId, initial]);

  const mutation = useFinanceMutation(async () => {
    const body = {
      amount: normalizeAmount(amount),
      currency,
      accountId,
      categoryId: categoryId || null,
      occurredAt,
      [kind === 'INCOME' ? 'source' : 'purpose']: text || null,
      paymentMethod: pm,
      note: note || null,
    };
    const clientId = initial ? null : newClientId();
    let res: { transaction: Transaction };
    try {
      res = await (initial
        ? api.patch<{ transaction: Transaction }>(`/transactions/${initial.id}`, body)
        : api.post<{ transaction: Transaction }>('/transactions', { type: kind, ...body, clientId }));
    } catch (e) {
      // 📴 Бе интернет: нигоҳ медорем ва баъд худкор мефиристем (сурат — танҳо бо интернет)
      if (!initial && clientId && e instanceof ApiError && e.status === 0) {
        enqueue({ clientId, body: { type: kind, ...body }, at: Date.now() });
        return { offline: true } as unknown as { transaction: Transaction };
      }
      throw e;
    }
    if ((res as unknown as { offline?: boolean }).offline) return res;
    const id = res.transaction.id;
    if (newPhoto) await api.put(`/transactions/${id}/photo`, { data: newPhoto });
    else if (removePhoto && initial?.hasPhoto) await api.del(`/transactions/${id}/photo`);
    return res;
  });

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      setNewPhoto(await compressImage(file));
      setRemovePhoto(false);
    } catch {
      toast(t('photoError'), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };
  /** 🧾 Сурати чек → маблағ, мағоза, категория, сана */
  const scanReceipt = async (file: File | undefined) => {
    if (!file) return;
    setScanning(true);
    try {
      const data = await compressImage(file, 1600, 0.85);
      setNewPhoto(data);
      setRemovePhoto(false);
      const r = await api.post<{ total: string; currency: Currency | null; merchant: string | null; date: string | null; categoryId: string | null; items: { name: string; amount: number | null }[] }>('/receipt/read', { data });
      if (r.currency && r.currency !== currency && active.some((a) => a.currency === r.currency)) changeCurrency(r.currency);
      setAmount(r.total);
      if (r.categoryId) setCategoryId(r.categoryId);
      if (r.merchant) setText(r.merchant.slice(0, 200));
      if (r.date && r.date <= toLocalInput().slice(0, 10)) setOccurredAt(`${r.date}T${toLocalInput().slice(11, 16)}`);
      const items = r.items.filter((i) => i.name).map((i) => (i.amount ? `${i.name} ${i.amount}` : i.name)).join(', ');
      if (items) setNote(items.slice(0, 1000));
      toast(`🧾 ${r.total} ${r.currency ?? ''}`.trim());
    } catch (e) {
      toast(e instanceof ApiError ? e.message : t('photoError'), 'error');
    } finally {
      setScanning(false);
    }
  };

  const preview = newPhoto ?? (initial?.hasPhoto && !removePhoto ? photoUrl(initial.id, initial.updatedAt) : null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!validAmount(amount)) errs.amount = t('amount') + ' ?';
    if (!accountId) errs.accountId = t('noAccountsForCurrency');
    if (!occurredAt) errs.occurredAt = t('dateTime') + ' ?';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      const r = (await mutation.mutateAsync(undefined)) as unknown as { offline?: boolean };
      toast(r?.offline ? (lang === 'ru' ? '📴 Нет интернета — сохранено, отправим автоматически' : '📴 Интернет нест — нигоҳ дошта шуд, худкор фиристода мешавад') : t('saved'));
      onClose();
    } catch (err) {
      handle(err);
    }
  };

  const isIncome = kind === 'INCOME';
  const title = initial ? (isIncome ? t('editIncome') : t('editExpense')) : isIncome ? t('newIncome') : t('newExpense');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <span className={clsx('h-2.5 w-2.5 rounded-full', isIncome ? 'bg-emerald-500' : 'bg-rose-500')} />
          {title}
        </span>
      }
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button form="tx-form" type="submit" loading={mutation.isPending} disabled={photoBusy || scanning} variant={isIncome ? 'success' : 'primary'}>
            {t('save')}
          </Button>
        </>
      }
    >
      {/* Телефон: майдонҳо зич (ду-ду дар як қатор), «Усули пардохт» дар боло — бе scroll-и зиёд */}
      <form id="tx-form" onSubmit={submit} className="grid grid-cols-2 gap-3 sm:gap-4" noValidate>
        {!isIncome && !initial && receipt.data?.enabled && (
          <label
            data-testid="receipt-scan"
            className={clsx(
              'receipt-scan group relative col-span-2 flex h-12 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-sm font-bold text-white shadow-md shadow-fuchsia-500/20 transition active:scale-[.98]',
              scanning && 'pointer-events-none',
            )}
          >
            {scanning && <span className="receipt-beam absolute inset-x-0 h-1 bg-white/80 shadow-[0_0_14px_white]" />}
            {scanning ? <Sparkles className="h-5 w-5 animate-pulse" /> : <ScanLine className="h-5 w-5" />}
            {scanning ? t('receiptReading') : t('receiptScan')}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              data-testid="receipt-input"
              onChange={(e) => {
                void scanReceipt(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        )}
        <Field label={t('amount')} error={errors.amount} className="col-span-2">
          <div className="flex gap-2">
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              invalid={!!errors.amount}
              className="h-14 min-w-0 flex-1 text-2xl font-bold"
              aria-label={t('amount')}
            />
            <Select
              value={currency}
              onChange={(e) => changeCurrency(e.target.value as Currency)}
              disabled={!!initial}
              className="h-14 w-[5.75rem] shrink-0 font-semibold sm:w-28"
              aria-label={t('currency')}
              title={t('currency')}
            >
              <option value="TJS">TJS</option>
              <option value="USD">USD</option>
              <option value="RUB">RUB</option>
            </Select>
          </div>
        </Field>
        <Field label={t('paymentMethod')} className="col-span-2">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('paymentMethod')}>
            {(['CASH', 'CARD', 'BANK'] as const).map((m) => {
              const Icon = PM_ICON[m];
              return (
                <button
                  type="button"
                  key={m}
                  role="radio"
                  aria-checked={pm === m}
                  onClick={() => setPm(m)}
                  className={clsx(
                    'flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-1 text-sm font-semibold transition',
                    pm === m
                      ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300'
                      : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-white/10',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(`pm_${m}`)}</span>
                </button>
              );
            })}
          </div>
        </Field>
        <Field label={t('category')} error={errors.categoryId}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t('noCategory')}</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('account')} error={errors.accountId} hint={t('accountCurrencyHint')} hintDesktopOnly>
          <Select value={accountId} onChange={(e) => changeAccount(e.target.value)} invalid={!!errors.accountId}>
            {!forCurrency.length && <option value="">—</option>}
            {forCurrency.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={isIncome ? t('source') : t('purpose')} error={errors.source || errors.purpose} className="col-span-2 sm:col-span-1">
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />
        </Field>
        <Field label={t('dateTime')} error={errors.occurredAt} hint="Asia/Dushanbe" hintDesktopOnly className="col-span-2 sm:col-span-1">
          <Input type="datetime-local" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} invalid={!!errors.occurredAt} />
        </Field>
        <Field label={`${t('note')} (${t('optional')})`} error={errors.note} className="col-span-2">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={1}
            className="max-h-40 min-h-[44px] resize-none [field-sizing:content] sm:min-h-[64px]"
          />
        </Field>
        <Field label={t('photo')} hint={t('photoHint')} hintDesktopOnly className="col-span-2">
          {preview ? (
            <div className="relative inline-block">
              <img src={preview} alt={t('photo')} className="h-32 max-w-full rounded-xl border border-slate-200 object-cover dark:border-white/10" />
              <button
                type="button"
                onClick={() => {
                  setNewPhoto(null);
                  setRemovePhoto(true);
                }}
                className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-rose-600 text-white shadow-lg"
                aria-label={t('removePhoto')}
                title={t('removePhoto')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label
              className={clsx(
                'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-500 transition hover:border-brand-500 hover:text-brand-500 dark:border-white/15',
                photoBusy && 'pointer-events-none opacity-60',
              )}
            >
              <Camera className="h-5 w-5" />
              {photoBusy ? t('loading') : t('addPhoto')}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                data-testid="photo-input"
                onChange={(e) => {
                  void pickPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </Field>
      </form>
    </Modal>
  );
}
