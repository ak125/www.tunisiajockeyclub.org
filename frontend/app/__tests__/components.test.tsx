import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';

// Import des composants à tester
import { ExecutiveBadge, ExecutiveButton, ExecutiveStatus } from '../components/ui/executive-components';

// Mock des dépendances
vi.mock('react-router', () => ({
  useLoaderData: () => ({
    user: {
      id: '1',
      firstName: 'Admin',
      lastName: 'Test',
      role: 'admin',
      username: 'admin'
    },
    systemHealth: {
      isHealthy: true,
      status: 'operational',
      lastCheck: new Date().toISOString(),
      environment: 'test'
    },
    metrics: {
      horses: { total: '45', change: '+5.2%', description: 'Chevaux enregistrés' },
      users: { total: '10', change: '+12.1%', description: 'Utilisateurs actifs' },
      races: { total: '5', change: '+8.3%', description: 'Courses programmées' },
      jockeys: { total: '5', change: '+3.7%', description: 'Jockeys certifiés' }
    },
    recentActivity: [],
    upcomingEvents: []
  }),
  useRevalidator: () => ({
    revalidate: vi.fn(),
    state: 'idle'
  }),
  Form: ({ children, ...props }: any) => <form {...props}>{children}</form>,
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    span: ({ children, ...props }: any) => <span {...props}>{children}</span>,
    button: ({ children, ...props }: any) => <button {...props}>{children}</button>
  },
  AnimatePresence: ({ children }: any) => <>{children}</>
}));

describe('Executive Components', () => {
  describe('ExecutiveBadge', () => {
    it('renders with default props', () => {
      render(<ExecutiveBadge>Test Badge</ExecutiveBadge>);
      expect(screen.getByText('Test Badge')).toBeInTheDocument();
    });

    it('applies correct variant classes', () => {
      render(<ExecutiveBadge variant="ministerial">Ministerial</ExecutiveBadge>);
      const badge = screen.getByText('Ministerial');
      expect(badge).toHaveClass('bg-gradient-to-r', 'from-red-800', 'to-red-900');
    });

    it('applies correct size classes', () => {
      render(<ExecutiveBadge size="lg">Large Badge</ExecutiveBadge>);
      const badge = screen.getByText('Large Badge');
      expect(badge).toHaveClass('px-6', 'py-3', 'text-base', 'font-bold');
    });

    it('renders with custom className', () => {
      render(<ExecutiveBadge className="custom-class">Custom</ExecutiveBadge>);
      const badge = screen.getByText('Custom');
      expect(badge).toHaveClass('custom-class');
    });
  });

  describe('ExecutiveButton', () => {
    it('renders with children', () => {
      render(<ExecutiveButton>Click me</ExecutiveButton>);
      expect(screen.getByRole('button', { name: 'Click me' })).toBeInTheDocument();
    });

    it('calls onClick when clicked', async () => {
      const handleClick = vi.fn();
      render(<ExecutiveButton onClick={handleClick}>Click me</ExecutiveButton>);
      
      await userEvent.click(screen.getByRole('button', { name: 'Click me' }));
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('is disabled when disabled prop is true', () => {
      render(<ExecutiveButton disabled>Disabled</ExecutiveButton>);
      const button = screen.getByRole('button', { name: 'Disabled' });
      expect(button).toBeDisabled();
    });

    it('shows loading state', () => {
      render(<ExecutiveButton loading>Loading</ExecutiveButton>);
      expect(screen.getByText('Traitement...')).toBeInTheDocument();
    });

    it('renders with icon', () => {
      render(<ExecutiveButton icon={<span>🔥</span>}>With Icon</ExecutiveButton>);
      expect(screen.getByText('🔥')).toBeInTheDocument();
      expect(screen.getByText('With Icon')).toBeInTheDocument();
    });

    it('applies correct variant classes', () => {
      render(<ExecutiveButton variant="ministerial">Ministerial</ExecutiveButton>);
      const button = screen.getByRole('button', { name: 'Ministerial' });
      expect(button).toHaveClass('bg-gradient-to-r', 'from-red-800', 'to-red-900');
    });
  });

  describe('ExecutiveStatus', () => {
    it('renders with status and label', () => {
      render(<ExecutiveStatus status="operational" label="System Status" />);
      // Majuscules appliquées en CSS : le texte du DOM reste celui fourni.
      expect(screen.getByText('System Status')).toHaveClass('uppercase');
    });

    it('shows correct color for operational status', () => {
      render(<ExecutiveStatus status="operational" />);
      const statusDot = screen.getByRole('img', { name: /statut/i });
      expect(statusDot.firstChild).toHaveClass('bg-emerald-500');
    });

    it('shows correct color for critical status', () => {
      render(<ExecutiveStatus status="critical" />);
      const statusDot = screen.getByRole('img', { name: 'Statut : CRITIQUE' });
      expect(statusDot.firstChild).toHaveClass('bg-red-500');
    });

    it('applies correct size', () => {
      render(<ExecutiveStatus status="operational" size="lg" />);
      const statusDot = screen.getByRole('img', { name: /statut/i });
      expect(statusDot.firstChild).toHaveClass('w-4', 'h-4');
    });
  });
});

// Tests d'accessibilité
describe('Accessibility', () => {
  it('should have proper ARIA labels', () => {
    render(
      <ExecutiveButton aria-label="Close dialog">
        ✕
      </ExecutiveButton>
    );

    const button = screen.getByRole('button', { name: 'Close dialog' });
    expect(button).toBeInTheDocument();
  });

  it('should support keyboard navigation', async () => {
    const handleClick = vi.fn();
    render(<ExecutiveButton onClick={handleClick}>Submit</ExecutiveButton>);

    const button = screen.getByRole('button', { name: 'Submit' });
    button.focus();
    
    await userEvent.keyboard('{Enter}');
    expect(handleClick).toHaveBeenCalledTimes(1);

    await userEvent.keyboard(' ');
    expect(handleClick).toHaveBeenCalledTimes(2);
  });

  it('should have proper color contrast', () => {
    render(<ExecutiveBadge variant="authority">Authority</ExecutiveBadge>);
    const badge = screen.getByText('Authority');
    
    // Vérifier que les classes de couleur sont appliquées
    expect(badge).toHaveClass('text-white');
    expect(badge).toHaveClass('bg-gradient-to-r');
  });
});
