import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { jest } from '@jest/globals';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockLogin = jest.fn();
const mockValidateInvite = jest.fn();
const mockAcceptInvite = jest.fn();
const mockGetBranding = jest.fn();
const mockSearchParams = {
  get: jest.fn(),
};

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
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
    login: mockLogin,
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

const LoginPage = require('./page').default;

describe('LoginPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams.get.mockImplementation((...args: unknown[]) => {
      const key = String(args[0] || '');
      if (key === 'companyId') {
        return '507f1f77bcf86cd799439011';
      }

      return '';
    });
    (mockGetBranding as any).mockResolvedValue({
      data: {
        data: {
          branding: {
            companyName: 'Activation Hold Consultancy',
            supportEmail: 'support@activation-hold.test',
          },
        },
      },
    });
  });

  it('shows the inactive workspace guidance after a tenant-scoped login failure', async () => {
    (mockLogin as any).mockRejectedValue({
      isAxiosError: true,
      response: {
        data: {
          message: 'Company is inactive',
        },
      },
    });

    render(<LoginPage />);

    await screen.findByText(/tenant workspace detected/i);

    fireEvent.change(screen.getByPlaceholderText(/you@company\.com/i), {
      target: { value: 'tenant.hold.owner@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/enter your secure password/i), {
      target: { value: 'ActivationHoldPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /access workspace/i }));

    await waitFor(() => {
      expect(screen.getByText(/waiting for activation/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/support@activation-hold.test/i)).toBeInTheDocument();
    expect(screen.getByText(/tenant-specific sign-in is enabled/i)).toBeInTheDocument();
  });
});
