'use client';
import { privateReason, reasonNotice, reasonWarning } from '@/lib/admin/reason';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { FeedDomain, FeedManagementData, FeedManagementRequest } from '@/lib/admin/feed-management';

const input = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-600 dark:bg-zinc-900';
const secondary = 'min-h-11 rounded-lg border border-zinc-300 px-4 py-2 disabled:opacity-50 dark:border-zinc-600';
const primary = 'min-h-11 rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800 disabled:opacity-50';

interface Props {
  domain: FeedDomain;
  data: FeedManagementData;
  initial: FeedManagementRequest;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (request: FeedManagementRequest) => void;
  clearError: () => void;
}

export function FeedEditor({ domain, data, initial, busy, error, onClose, onConfirm, clearError }: Props) {
  const mba = domain === 'mba';
  const [draft, setDraft] = useState<FeedManagementRequest | null>(null);
  const review = useRef<HTMLHeadingElement>(null);
  const reason = useRef<HTMLInputElement>(null);
  useEffect(() => { if (draft) review.current?.focus(); }, [draft]);

  const source = data.feeds.find(row => row.id === initial.id);
  const medium = (id?: string) => data.outlets?.find(outlet => outlet.id === id)?.name;
  const sourceName = source?.name ?? medium(source?.outletId);
  const title = initial.action === 'sync' ? 'Sincronizar fuente' : (initial.id ? 'Editar ' : 'Añadir ') + (initial.action === 'outlet' ? 'medio' : 'fuente');
  const sync = initial.action === 'sync';

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || draft) return;
    const fields = new FormData(event.currentTarget);
    const get = (field: string) => String(fields.get(field) ?? '').trim();
    const base = { id: initial.id, expectedVersion: initial.expectedVersion, reason: get('reason') };
    if (privateReason(base.reason)) {
      reason.current?.setCustomValidity(reasonWarning);
      reason.current?.reportValidity();
      return;
    }
    if (Array.from(base.reason).length < 10) {
      reason.current?.setCustomValidity('Indica un motivo de al menos 10 caracteres sin contar los espacios exteriores.');
      reason.current?.reportValidity();
      return;
    }
    if (initial.action === 'sync') setDraft({ ...base, action: 'sync' });
    else if (initial.action === 'outlet') {
      setDraft({ ...base, action: 'outlet', name: get('name'), countryId: get('countryId'), websiteUrl: get('websiteUrl') || null });
    } else {
      setDraft({
        ...base, action: 'feed', url: get('url'), category: get('category') || null, active: fields.has('active'),
        ...(mba ? { outletId: initial.id ? initial.outletId : get('outletId') } : { name: get('name') }),
      });
    }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl bg-white p-5 text-sm text-zinc-950 shadow-xl dark:bg-zinc-900 dark:text-zinc-100"
        onInteractOutside={event => event.preventDefault()}>
        <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
        <Dialog.Description className="text-zinc-600 dark:text-zinc-300">
          {mba ? 'Media Bias Atlas' : 'Verity News'} · {sync ? 'Se consultará únicamente este RSS, sin análisis de IA.' : 'Revisa la propuesta antes de guardarla. Usa solo direcciones públicas sin credenciales.'}
        </Dialog.Description>
        {sync && <p className="break-all">{sourceName} · {source?.url}</p>}
        <form onSubmit={prepare} hidden={!!draft} className="space-y-3">
          {initial.action === 'outlet' && <>
            <label className="block">País<select required className={input} name="countryId" defaultValue={initial.countryId}>
              <option value="">Selecciona el país</option>
              {data.countries?.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></label>
            <label className="block">Nombre del medio<input className={input} name="name" required minLength={2} maxLength={120} defaultValue={initial.name} /></label>
            <label className="block">Sitio web (opcional)<input className={input} type="url" name="websiteUrl" maxLength={2048} defaultValue={initial.websiteUrl ?? ''} /></label>
          </>}
          {initial.action === 'feed' && <>
            {mba ? <label className="block">Medio<select required className={input} name="outletId" disabled={!!initial.id} defaultValue={initial.outletId}>
              <option value="">Selecciona el medio</option>
              {data.outlets?.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></label> : <label className="block">Nombre del medio<input className={input} name="name" required maxLength={120} defaultValue={initial.name} /></label>}
            <label className="block">Dirección RSS<input className={input} type="url" name="url" required maxLength={mba ? 2048 : 1024} defaultValue={initial.url} /></label>
            {mba ? <label className="block">Categoría (opcional)<input className={input} name="category" maxLength={80} defaultValue={initial.category ?? ''} /></label> :
              <label className="block">Categoría<select className={input} required name="category" defaultValue={initial.category ?? ''}>
                <option value="">Selecciona la categoría</option>
                {data.categories?.map(value => <option key={value} value={value}>{value === 'espana' ? 'Nacional' : value}</option>)}
              </select></label>}
            <label className="flex min-h-11 items-center gap-2"><input className="size-5" name="active" type="checkbox" defaultChecked={initial.active} />Fuente activa</label>
            <p>Desmarca la casilla para pausar futuras descargas. Los trabajos ya iniciados pueden terminar.</p>
          </>}
          <label className="block">Motivo de la operación<input required className={input} ref={reason} aria-describedby="feed-reason-notice" name="reason" minLength={10} maxLength={500}
            placeholder="Entre 10 y 500 caracteres" onInput={event => event.currentTarget.setCustomValidity('')} /></label>
          <p id="feed-reason-notice" className="text-sm">{reasonNotice}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" className={primary}>{sync ? 'Revisar sincronización' : 'Revisar cambios'}</button>
            <button type="button" className={secondary} onClick={onClose}>Cancelar</button>
          </div>
        </form>
        {draft && <div className="space-y-3 [overflow-wrap:anywhere]">
          <h3 ref={review} tabIndex={-1} className="font-semibold">Paso 2 de 2 · Confirma la operación</h3>
          {draft.action === 'feed' && <>
            <p>{draft.name ?? medium(draft.outletId)} · {draft.category === 'espana' ? 'Nacional' : draft.category ?? 'Sin categoría'}</p>
            <p>{draft.url}</p><p className="font-medium">{draft.active ? 'Fuente activa' : 'Fuente en pausa'}</p>
          </>}
          {draft.action === 'outlet' && <>
            <p>{draft.name} · {data.countries?.find(row => row.id === draft.countryId)?.name}</p>
            <p>{draft.websiteUrl ?? 'Sin sitio web'}</p>
          </>}
          <p>Motivo · {draft.reason}</p>
          {draft.expectedVersion !== null && <p className="text-xs">Versión original · {draft.expectedVersion}</p>}
          {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" disabled={busy} className={primary} onClick={() => onConfirm(draft)}>
              {busy ? 'Enviando…' : sync ? 'Confirmar sincronización' : 'Confirmar y guardar cambios'}
            </button>
            <button type="button" disabled={busy} className={secondary} onClick={() => { clearError(); setDraft(null); }}>Editar propuesta</button>
            <button type="button" disabled={busy} className={secondary} onClick={onClose}>Cancelar</button>
          </div>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
