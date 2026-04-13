import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { jest } from '@jest/globals';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockLogin = jest.fn();
const mockAuthLogin = jest.fn();
const mockValidateInvite = jest.fn();
const mockAcceptInvite = jest.fn();
const mockGetBranding = jest.fn();
const mockSearchParams = {
  get: jest.fn(),
};
const mockAuthState = {
  isAuthenticated: false,
  isLoading: false,
  login: mockAuthLogin,
  user: null,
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
  useAuth: () => mockAuthState,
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
    localStorage.clear();
    mockAuthState.isAuthenticated = false;
    mockAuthState.isLoading = false;
    mockAuthState.login = mockAuthLogin;
    mockAuthState.user = null;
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

  it('routes a platform owner to the platform dashboard after login', async () => {
    (mockLogin as any).mockResolvedValue({
      data: {
        data: {
          token: 'jwt-token',
          redirectPath: '/platform/dashboard',
          user: {
            id: 'platform-user-1',
            role: 'super_admin',
            primaryRoleKey: 'super_admin',
            workspaceZone: 'platform',
          },
        },
      },
    });
    (mockAuthLogin as any).mockResolvedValue({
      id: 'platform-user-1',
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      workspaceZone: 'platform',
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText(/you@company\.com/i), {
      target: { value: 'owner@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/enter your secure password/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /access workspace/i }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/platform/dashboard');
    });

    expect(JSON.parse(localStorage.getItem('trust-education-login-preferences') || '{}')).toEqual(
      expect.objectContaining({
        email: 'owner@example.com',
        companyId: '',
        remember: true,
      })
    );
  });
});
