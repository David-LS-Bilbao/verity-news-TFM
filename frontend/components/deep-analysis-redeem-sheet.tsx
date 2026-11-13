'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface DeepAnalysisRedeemSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  onRedeem: (code: string) => Promise<boolean>;
}

export function DeepAnalysisRedeemSheet({
  isOpen,
  onOpenChange,
  isSubmitting,
  onRedeem,
}: DeepAnalysisRedeemSheetProps) {
  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0">
        <SheetHeader className="border-b px-6 pt-6 pb-4">
          <SheetTitle>Activar Analisis profundo</SheetTitle>
          <SheetDescription>
            Introduce tu codigo promocional para desbloquear esta funcionalidad premium.
          </SheetDescription>
        </SheetHeader>
        <RedeemCodeForm key={isOpen ? 'open' : 'closed'} onOpenChange={onOpenChange} isSubmitting={isSubmitting} onRedeem={onRedeem} />
      </SheetContent>
    </Sheet>
  );
}

function RedeemCodeForm({ onOpenChange, isSubmitting, onRedeem }: Omit<DeepAnalysisRedeemSheetProps, 'isOpen'>) {
  const [code, setCode] = useState('');
  const [hasError, setHasError] = useState(false);
  const normalizedCode = code.trim().toUpperCase();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!normalizedCode || isSubmitting) {
      return;
    }

    const ok = await onRedeem(normalizedCode);
    if (ok) {
      onOpenChange(false);
      return;
    }

    setHasError(true);
  };

  return (
    <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="deep-analysis-code">Codigo promocional</Label>
        <Input
          id="deep-analysis-code"
          autoComplete="off"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            if (hasError) {
              setHasError(false);
            }
          }}
          placeholder="Ej: VERITY_DEEP"
          aria-invalid={hasError}
        />
      </div>

      <Button type="submit" className="w-full" disabled={!normalizedCode || isSubmitting}>
        {isSubmitting ? 'Activando...' : 'Activar con codigo'}
      </Button>
    </form>
  );
}
