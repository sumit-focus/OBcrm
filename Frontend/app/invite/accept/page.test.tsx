import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { jest } from '@jest/globals';

const mockReplace = jest.fn();
const mockValidateInvite = jest.fn();
const mockAcceptInvite = jest.fn();
const mockGetBranding = jest.fn();
const mockSearchParams = {
  get: jest.fn(),
};

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: mockReplace,
  }),
  useSearchParams: () => mockSearchParams,
}));

jest.mock('@/components/portal/PortalShell', () => ({
  __esModule: true,
  default: ({ title, children, aside }: any) => (
    <div>
      <h1>{title}</h1>
      <div>{aside}</div>
      <div>{children}</div>
    </div>
  ),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    isLoading: false,
    login: jest.fn(),
    user: null,
  }),
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  authAPI: {
    validateInvite: mockValidateInvite,
    acceptInvite: mockAcceptInvite,
  },
  publicAPI: {
    getBranding: mockGetBranding,
  },
}));

jest.mock('@/services/branding', () => ({
  normalizeBranding: (value: any) => value,
}));

jest.mock('@/apps/shared/routing', () => ({
  getDefaultWorkspacePath: jest.fn(() => '/tenant/dashboard'),
}));

const AcceptInvitePage = require('./page').default;

describe('AcceptInvitePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams.get.mockImplementation((...args: unknown[]) => {
      const key = String(args[0] || '');
      if (key === 'token') {
        return 'expired-token';
      }

      if (key === 'companyId') {
        return '507f1f77bcf86cd799439011';
      }

      return '';
    });
    (mockGetBranding as any).mockResolvedValue({
      data: {
        data: {
          branding: {},
        },
      },
    });
  });

  it('renders the expired invite recovery state with a login fallback', async () => {
    (mockValidateInvite as any).mockRejectedValue({
      response: {
        data: {
          message: 'This invite link has expired.',
          error: {
            state: 'expired',
            expiresAt: '2026-04-09T10:00:00.000Z',
            companyId: '507f1f77bcf86cd799439011',
          },
        },
      },
    });

    render(<AcceptInvitePage />);

    await waitFor(() => {
      expect(screen.getByText('This invite has expired')).toBeInTheDocument();
    });

    expect(screen.getByText(/return to the tenant login page/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to login/i })).toHaveAttribute(
      'href',
      '/login?companyId=507f1f77bcf86cd799439011'
    );
  });
});
