'use client';
import { privateReason, reasonNotice, reasonWarning } from '@/lib/admin/reason';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAdminAuthority } from '@/hooks/useAdminAuthority';
import { useAdminRead } from '@/hooks/useAdminRead';
import { actions, statuses, limits, policyUrl, type Command, type Limits, type OperationalView, type Operation, type Policy } from '@/lib/admin/operational-policy';
import { useAdminArea, useAdminDashboard } from './admin-context';

const button='min-h-11 rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50';
const primary=button+' bg-blue-700 text-white hover:bg-blue-800';
const field='mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-600 dark:bg-zinc-900';
const box='space-y-3 rounded-xl border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900';
const names={freeAnalysis:'FREE · Análisis',freeChat:'FREE · Mensajes',premiumAnalysis:'PREMIUM · Análisis',premiumChat:'PREMIUM · Mensajes'};
const date=(v:string)=>new Date(v).toLocaleString('es-ES',{timeZone:'Europe/Madrid'});
const describe=(p:Limits)=>'FREE '+p.freeAnalysis+' análisis y '+p.freeChat+' mensajes · PREMIUM '+p.premiumAnalysis+' análisis y '+p.premiumChat+' mensajes';
const messages:Record<string,string>={
  REAUTH_REQUIRED:'Cierra sesión y vuelve a entrar con Google. Los cambios globales requieren una autenticación de los últimos cinco minutos.',
  VALIDATION_ERROR:'Revisa las cuotas y el motivo. Los límites de FREE no pueden superar los de PREMIUM.',
  VERSION_CONFLICT:'La versión ha cambiado. Cancela y actualiza la política antes de editar.',
  CAPABILITY_REQUIRED:'La cuenta ya no permite esta operación.',
  RATE_LIMITED:'Espera antes de repetir. Hay un intervalo mínimo de 10 minutos entre copias y un minuto entre vistas previas.',
  NO_CHANGE:'Los valores coinciden con la política actual.',
  OPERATION_IN_PROGRESS:'Hay una tarea pendiente o que requiere revisión. Consulta el historial.',
};
const uncertain='No se pudo confirmar el resultado. Consulta el historial antes de repetir la operación.';
function description(cmd:Command) {
  switch(cmd.action) {
    case 'pause':return cmd.paused?'Detener nuevas solicitudes de IA.':'Retirar la pausa administrativa. La IA del entorno seguirá desactivada.';
    case 'limits':return describe(cmd);
    case 'backup':return 'Copiar las dos bases locales y verificar su restauración en volúmenes separados. La copia manual se conserva fuera de la rotación diaria.';
    case 'preview':return 'Calcular las noticias candidatas sin borrar datos. Los favoritos quedan protegidos.';
  }
}
function History({items}:{items:Operation[]}) {
  return <details className={box}>
    <summary className="cursor-pointer font-semibold">Historial de políticas y mantenimiento ({items.length})</summary>
    {!items.length && <p>Sin operaciones registradas.</p>}
    {items.map(row=><article key={row.id} className="space-y-1 border-t pt-3 [overflow-wrap:anywhere]">
      <h4 className="font-semibold">{actions[row.action]} · {statuses[row.status]}</h4>
      <p>{date(row.startedAt)}{row.finishedAt && ' → '+date(row.finishedAt)} (Madrid) · Versión {row.version}</p>
      {row.before && row.after && (row.action==='limits' ? <><p>Antes · {describe(row.before)}</p><p>Propuesta · {describe(row.after)}</p></> :
        <p>Pausa · {row.before.paused?'Sí':'No'} → {row.after.paused?'Sí':'No'}</p>)}
      <p>{row.reason}</p><p className="text-xs">Operador · {row.actorUid} · Referencia · {row.id}</p>
    </article>)}
  </details>;
}
type Scope='limits'|'pause'|'system'|'history';
export function OperationalControls({scope,refresh}:{scope:Scope;refresh?:()=>void}) {
  const {uid,allowed}=useAdminArea();
  const {user,getToken}=useAuth();
  const dashboard=useAdminDashboard();
  const authority=useAdminAuthority();
  const read=useAdminRead<OperationalView>(policyUrl);
  const received=read.data?.data;
  const data=received?.policy && Array.isArray(received.history) ? received : null;
  const auth=authority.data?.data;
  const [edit,setEdit]=useState<{action:Command['action'];version:number;policy:Policy}|null>(null);
  const [draft,setDraft]=useState<{command:Command;key:string}|null>(null);
  const [receipt,setReceipt]=useState<Operation|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const pending=useRef<AbortController|null>(null);
  const review=useRef<HTMLHeadingElement>(null);
  const authorized=!!uid && allowed && uid===user?.uid && uid===auth?.uid && auth.writesAvailable;
  const owner=authorized && auth?.owner;
  const backup=authorized && (owner || auth?.capabilities?.includes('operations.backup.request'));
  const canEdit=edit?.action==='backup'?backup:owner;
  const running=data?.history.find(e=>e.status==='PENDING'||e.status==='RUNNING');
  const reload=read.reload;
  const follow=useRef(false);
  const failures=useRef(0);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[uid,scope]);
  useEffect(()=>{if(draft)review.current?.focus();},[draft]);
  useEffect(()=>{
    if(edit || read.loading || !allowed || uid!==user?.uid)return;
    if(data){
      follow.current=!!running;
      failures.current=0;
    }
    if(!follow.current || failures.current>=3 ||
      (!data && read.status!==undefined && read.status<500))return;
    // Poll only reads. A temporary outage must never resubmit a maintenance command.
    const timer=setTimeout(()=>{
      if(!data)failures.current++;
      reload();
    },data?7000:10000);
    return ()=>clearTimeout(timer);
  },[running,edit,reload,data,read.loading,read.status,allowed,uid,user?.uid]);
  const final=receipt && data?.history.find(e=>e.id===receipt.id);
  const finished=final?.status==='COMPLETED' && (receipt?.status==='PENDING'||receipt?.status==='RUNNING');
  const refreshDashboard=dashboard.reload;
  useEffect(()=>{if(finished)refreshDashboard();},[finished,refreshDashboard]);
  if(!allowed || !uid || uid!==user?.uid) return null;
  if(!data)return <div className={box}>{read.loading?'Consultando política local…':(receipt?.status==='PENDING'||receipt?.status==='RUNNING')?'No se ha podido confirmar el estado. Vuelve a consultar antes de repetir la operación.':'Política local no disponible.'}
    {!read.loading && <button className={button} type="button" onClick={reload}>Volver a consultar política</button>}</div>;
  if(scope==='history')return <History items={data.history}/>;
  function start(action:Command['action']) {
    if(!data)return;
    setReceipt(null);setDraft(null);setError('');setEdit({action,version:data.version,policy:data.policy});
  }
  function prepare(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!edit || !canEdit || busy || draft)return;
    const form=new FormData(event.currentTarget);
    const reason=String(form.get('reason')??'').trim();
    if([...reason].length<10){setError('Escribe un motivo de al menos 10 caracteres.');return;}
    if(privateReason(reason)){setError(reasonWarning);return;}
    const base={reason,expectedVersion:edit.version};
    let command:Command;
    if(edit.action==='limits'){
      const values={freeAnalysis:Number(form.get('freeAnalysis')),freeChat:Number(form.get('freeChat')),
        premiumAnalysis:Number(form.get('premiumAnalysis')),premiumChat:Number(form.get('premiumChat'))};
      if(values.freeAnalysis>values.premiumAnalysis || values.freeChat>values.premiumChat){setError(messages.VALIDATION_ERROR);return;}
      if(describe(values)===describe(edit.policy)){setError(messages.NO_CHANGE);return;}
      command={...base,action:'limits',...values};
    }else if(edit.action==='pause')command={...base,action:'pause',paused:!edit.policy.paused};
    else command={...base,action:edit.action};
    setError('');setDraft({command,key:crypto.randomUUID()});
  }
  async function confirm() {
    if(!draft || !canEdit || pending.current || !uid)return;
    const ctrl=new AbortController();
    pending.current=ctrl;setBusy(true);setError('');
    const timeout=setTimeout(()=>ctrl.abort(),25000);
    try {
      const token=await getToken();
      if(ctrl.signal.aborted || !token)throw Error();
      const response=await fetch(policyUrl,{method:'POST',cache:'no-store',redirect:'error',signal:ctrl.signal,
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':draft.key},body:JSON.stringify(draft.command)});
      const reply=await response.json();
      if(pending.current!==ctrl)return;
      if(response.status===401)window.dispatchEvent(new Event('verity:admin-access-denied'));
      if(!response.ok){
        const code=reply?.error?.code;
        setError(Object.hasOwn(messages,code)?messages[code]:uncertain);return;
      }
      const result=reply?.data as Operation;
      if(!reply?.success || !result?.id || result.actorUid!==uid || result.action!==draft.command.action || !Object.hasOwn(statuses,result.status))throw Error();
      follow.current=result.status==='PENDING'||result.status==='RUNNING';
      failures.current=0;
      setReceipt(result);setEdit(null);setDraft(null);reload();refresh?.();dashboard.reload();
    }catch{if(pending.current===ctrl)setError(uncertain);}
    finally{clearTimeout(timeout);if(pending.current===ctrl){pending.current=null;setBusy(false);}}
  }
  const latestMaintenance=scope==='system' ? data.history.find(e=>e.action==='backup'||e.action==='preview') : undefined;
  const last=final??receipt??running??latestMaintenance;
  const blocked=data.history.some(e=>['REVIEW','RUNNING','PENDING'].includes(e.status));
  return <div className="space-y-4">
    <section className={box} aria-label="Controles de operación">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{scope==='limits'?'Política mensual':scope==='pause'?'Control de IA':'Mantenimiento local'}</h3>
        <button type="button" className={button} disabled={!!edit} onClick={()=>{reload();authority.reload();refresh?.();dashboard.reload();}}>Actualizar política</button>
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-300">Perfil local · Versión {data.version} · {data.changedAt?'Vigente desde '+date(data.changedAt)+' (Madrid)':'Valores iniciales'} · Sin reinicio</p>
      {scope==='limits' && <p>Los nuevos límites se aplican en la próxima comprobación. Se conserva el consumo del mes y los permisos de cada cuenta.</p>}
      {scope==='pause' && <><p>Pausa administrativa · <strong>{data.policy.paused?'Activa':'Inactiva'}</strong></p>
        <p>La autorización de chat o análisis sigue sujeta al entorno y al saldo disponible. Retirar la pausa no habilita proveedores, cancela solicitudes enviadas ni devuelve reservas. Techo acumulado de 4 €.</p></>}
      {scope==='system' && <p>El gestor comprueba la cola cada minuto. Espera al resultado de la verificación antes de considerar válida una copia.</p>}
      {last && <p role="status" className="rounded-lg bg-zinc-100 p-3 [overflow-wrap:anywhere] dark:bg-zinc-800">{actions[last.action]} · {statuses[last.status]} · {last.id}</p>}
      {owner && auth?.reauthenticationRequired && <p>Para cambiar políticas o solicitar una vista previa, cierra sesión y vuelve a entrar con Google. Dispones de cinco minutos.</p>}
      {!edit && <div className="flex flex-wrap gap-2">
        {owner && scope==='limits' && <button type="button" className={primary} onClick={()=>start('limits')}>Editar cuotas</button>}
        {owner && scope==='pause' && <button type="button" className={primary} onClick={()=>start('pause')}>{data.policy.paused?'Retirar pausa':'Pausar nuevas solicitudes'}</button>}
        {owner && scope==='system' && <button type="button" className={button} disabled={blocked} onClick={()=>start('preview')}>Actualizar vista previa</button>}
        {backup && scope==='system' && <button type="button" className={primary} disabled={blocked} onClick={()=>start('backup')}>Solicitar copia verificada</button>}
        {!owner && !(scope==='system' && backup) && <p>Solo consulta para esta cuenta.</p>}
      </div>}
      {edit && canEdit && <div className="space-y-3 border-t pt-3">
        <form hidden={!!draft} className="space-y-3" onSubmit={prepare}>
          {edit.action==='limits' && <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(names) as (keyof Limits)[]).map(k=>
            <label key={k}>{names[k]}<input className={field} name={k} type="number" step={1} required min={1} max={limits[k]} defaultValue={edit.policy[k]} />
              <span className="text-xs">De 1 a {limits[k]} al mes</span></label>)}</div>}
          <label className="block">Motivo de la operación<input className={field} aria-describedby="operation-reason-notice" name="reason" required minLength={10} maxLength={500} placeholder="Sin datos personales ni secretos" /></label>
          <p id="operation-reason-notice" className="text-sm">{reasonNotice}</p>
          <button type="submit" className={primary}>Revisar operación</button>
        </form>
        {draft && <div className="space-y-3"><h4 ref={review} tabIndex={-1} className="font-semibold">Confirma la operación · {actions[draft.command.action]}</h4>
          {draft.command.action==='limits' && <p>Antes · {describe(edit.policy)}</p>}
          <p>{description(draft.command)}</p><p className="[overflow-wrap:anywhere]">Motivo · {draft.command.reason}</p>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || (edit.action!=='backup' && auth?.reauthenticationRequired)} className={primary} onClick={confirm}>{busy?'Enviando…':'Confirmar operación'}</button>
          <button type="button" className={button} disabled={busy} onClick={()=>{setDraft(null);setError('');}}>Editar propuesta</button></div></div>}
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={busy} className={button} onClick={()=>{setEdit(null);setDraft(null);setError('');}}>Cancelar</button>
      </div>}
    </section>
    <History items={data.history}/>
  </div>;
}
