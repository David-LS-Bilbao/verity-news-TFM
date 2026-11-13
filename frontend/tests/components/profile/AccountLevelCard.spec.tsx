/**
 * Tests para AccountLevelCard - Step 4 Plan Mikado
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AccountLevelCard } from '@/components/profile/AccountLevelCard';

describe('AccountLevelCard', () => {
  const defaultProps = {
    articlesAnalyzed: 25,
    plan: 'FREE' as const,
    createdAt: '2026-01-15T00:00:00Z',
    userId: 'abcdefghij1234567890extra',
  };

  it('muestra el progreso de analisis', () => {
    render(<AccountLevelCard {...defaultProps} />);

    expect(screen.getByText('25 / 500')).toBeDefined();
    expect(screen.getByText('Quedan 475 analisis este mes')).toBeDefined();
  });

  it('muestra mensaje de limite mensual al llegar a 500', () => {
    render(<AccountLevelCard {...defaultProps} articlesAnalyzed={500} />);

    expect(screen.getByText('Has alcanzado el limite mensual')).toBeDefined();
  });

  it('muestra la fecha de creacion formateada', () => {
    render(<AccountLevelCard {...defaultProps} />);

    expect(screen.getByText('Miembro desde')).toBeDefined();
    // La fecha se formatea en es-ES
    expect(screen.getByText(/15 de enero de 2026/)).toBeDefined();
  });

  it('muestra el ID de usuario truncado', () => {
    render(<AccountLevelCard {...defaultProps} />);

    expect(screen.getByText('abcdefghij1234567890...')).toBeDefined();
  });

  it('renderiza el titulo de la card', () => {
    render(<AccountLevelCard {...defaultProps} />);

    expect(screen.getByText('Nivel de Cuenta')).toBeDefined();
  });
  it('states Premium monthly limits and remaining analyses without an unlimited promise', () => {
    render(<AccountLevelCard {...defaultProps} plan="PREMIUM" articlesAnalyzed={4900} />);
    expect(screen.getByText('5.000 analisis al mes')).toBeInTheDocument();
    expect(screen.getByText('200 mensajes de chat al mes')).toBeInTheDocument();
    expect(screen.getByText('4900 / 5000')).toBeInTheDocument();
    expect(screen.getByText('Quedan 100 analisis este mes')).toBeInTheDocument();
    expect(screen.queryByText(/ilimitad|sin limites/i)).not.toBeInTheDocument();
  });
  it('does not display negative monthly availability above the limit', () => {
    render(<AccountLevelCard {...defaultProps} articlesAnalyzed={501} />);
    expect(screen.getByText('Has alcanzado el limite mensual')).toBeInTheDocument();
    expect(screen.queryByText(/Quedan -/)).not.toBeInTheDocument();
  });

});
