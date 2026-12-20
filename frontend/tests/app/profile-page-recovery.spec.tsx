import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
const actions=vi.hoisted(()=>({reload:vi.fn(),push:vi.fn()}));
// The session is supplied by the hook double. Do not initialize the Node SDK in jsdom.
vi.mock('@/lib/firebase',()=>({auth:null,authReady:Promise.resolve()}));
vi.mock('@/hooks/useProfileAuth',()=>({useProfileAuth:()=>({user:{uid:'A'},authLoading:false,getToken:vi.fn()})}));
vi.mock('@/hooks/useAdminAccess',()=>({useAdminAccess:()=>({isAdmin:false})}));
vi.mock('@/hooks/useProfile',()=>({useProfile:()=>({profile:null,loading:false,saving:false,save:vi.fn(),error:'Profile unavailable',reload:actions.reload})}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:actions.push})}));
vi.mock('@/components/profile',()=>({ProfileHeader:()=>null,UsageStatsCard:()=>null,AccountLevelCard:()=>null,CategoryPreferences:()=>null}));
vi.mock('@/components/subscription/pricing-modal',()=>({PricingModal:()=>null}));
import ProfilePage from '@/app/profile/page';
it('keeps a recoverable error view for a signed-in user instead of an empty page',()=>{
 render(<ProfilePage/>);expect(screen.getByRole('alert')).toBeVisible();fireEvent.click(screen.getByRole('button',{name:'Reintentar'}));expect(actions.reload).toHaveBeenCalledOnce();fireEvent.click(screen.getByRole('button',{name:'Volver al inicio'}));expect(actions.push).toHaveBeenCalledWith('/');
});
