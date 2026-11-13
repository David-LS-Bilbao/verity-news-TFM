import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FeedClassificationBar } from '@/app/feeds/[id]/FeedClassificationBar';
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
describe('reader feed controls', () => {
  it('retains filters without offering administrative jobs', () => {
    render(<FeedClassificationBar feedId="fixture" currentAnalysisFilter="completed" />);
    expect(screen.getAllByRole('combobox')).toHaveLength(3);
    expect(screen.queryByRole('button', {name:/clasificar|analizar|sincronizar/i})).toBeNull();
    fireEvent.change(screen.getByLabelText('Tipo de artículo'), {target:{value:'true'}});
    expect(push).toHaveBeenCalledWith('/feeds/fixture?political=true&analysis=completed');
  });
});
