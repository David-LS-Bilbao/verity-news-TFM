import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {AdminAreaContext,AdminDashboardContext} from '@/components/admin/admin-context';
import {OperationalControls} from '@/components/admin/operational-controls';
import {limits} from '@/lib/admin/operational-policy';
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{uid:'actor'},getToken:async()=>'token'})}));
const result=(data:unknown,status=200)=>Response.json({success:true,data,meta:{schemaVersion:'verity-admin/v1'}},{status});
function setup(scope:'pause'|'limits'|'system',owner=true,stale=false) {
  const post=vi.fn();
  const authority={uid:'actor',owner,reauthenticationRequired:stale,writesAvailable:true,capabilities:['operations.backup.request']};
  const policy={...limits,paused:false};
  const fetcher=vi.fn(async(url:string,init:RequestInit)=>{
    if(url.endsWith('/authority'))return result(authority);
    if(init.method==='POST'){
      post(init);const cmd=JSON.parse(String(init.body));
      return result({...cmd,id:'ref',actorUid:'actor',status:'COMPLETED'});
    }
    return result({history:[],policy,version:3,defaults:policy,changedAt:null});
  });
  vi.stubGlobal('fetch',fetcher);
  render(<AdminAreaContext.Provider value={{allowed:true,uid:'actor'}}><AdminDashboardContext.Provider value={{loading:false,error:null,data:null,reload:vi.fn()}}>
    <OperationalControls scope={scope}/></AdminDashboardContext.Provider></AdminAreaContext.Provider>);
  return post;
}
const click=async(name:string)=>fireEvent.click(await screen.findByRole('button',{name}));
function reason(){fireEvent.change(screen.getByLabelText('Motivo de la operación'),{target:{value:'Revisión de prueba local'}});}
afterEach(()=>vi.unstubAllGlobals());
describe('operational controls',()=>{
  it('reviews a quota change before one submission and binds version and reason',async()=>{
    const post=setup('limits');
    await click('Editar cuotas');
    fireEvent.change(screen.getByRole('spinbutton',{name:/FREE · Análisis/}),{target:{value:'300'}});
    reason();await click('Revisar operación');
    expect(post).not.toHaveBeenCalled();await click('Confirmar operación');
    await waitFor(()=>expect(post).toHaveBeenCalledTimes(1));
    expect(JSON.parse(post.mock.calls[0][0].body)).toEqual({...limits,action:'limits',freeAnalysis:300,expectedVersion:3,reason:'Revisión de prueba local'});
  });
  it('keeps global policy confirmation locked without fresh authentication',async()=>{
    const post=setup('pause',true,true);await click('Pausar nuevas solicitudes');reason();await click('Revisar operación');
    expect(screen.getByText('Confirmar operación')).toBeDisabled();expect(post).not.toHaveBeenCalled();
  });
  it('does not expose retention or send a backup on cancel to a delegated operator',async()=>{
    const post=setup('system',false);await click('Solicitar copia verificada');reason();await click('Revisar operación');
    expect(screen.queryByText('Actualizar vista previa')).toBeNull();await click('Cancelar');expect(post).not.toHaveBeenCalled();
  });
});
