import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { loginSchema, loginSchemaWithoutTenant } from '../utils/validationSchemas';
import type { LoginFormData } from '../utils/validationSchemas';
import { TenantSelector } from './TenantSelector';
import { PasswordInput } from './PasswordInput';
import { ErrorDisplay } from '../../../shared/components/ErrorDisplay';
import { ButtonLoadingIndicator } from '../../../shared/components/LoadingIndicator';
import { SSOButtons, type SSOProvider } from './SSOButtons';
import { CaptchaWidget } from './CaptchaWidget';
import { ContactAdminLink } from './ContactAdminLink';
import { focusFirstInvalidField } from '../utils/focusManagement';

/**
 * LoginForm component props
 */
export interface LoginFormProps {
  onSuccess: () => void;
  onMFARequired: (sessionId: string) => void;
  onSubmit: (data: LoginFormData) => Promise<{ requiresMFA: boolean; sessionId?: string }>;
  onSSOInitiate: (provider: SSOProvider, tenantId: string) => Promise<void>;
  isLoading?: boolean;
  error?: string | null;
}

/**
 * LoginForm Component
 * Main authentication form with institution selection, email/password inputs, and submission logic
 */
export function LoginForm({
  onSuccess,
  onMFARequired,
  onSubmit,
  onSSOInitiate,
  isLoading = false,
  error = null,
}: LoginFormProps) {
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [selectedTenantName, setSelectedTenantName] = useState<string | null>(null);
  const [selectedTenantContactInfo, setSelectedTenantContactInfo] = useState<{ email?: string; phone?: string } | undefined>(undefined);
  const [isSuperAdminMode, setIsSuperAdminMode] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isValid },
  } = useForm<LoginFormData>({
    resolver: zodResolver(isSuperAdminMode ? loginSchemaWithoutTenant : loginSchema) as any,
    mode: 'onChange',
    defaultValues: {
      tenantId: '',
      email: '',
      password: '',
      rememberMe: false,
      captchaToken: undefined,
    },
  });

  // Focus first invalid field when errors change
  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      // Define field order for focus priority
      const fieldOrder = ['tenantId', 'email', 'password', 'captchaToken'];
      focusFirstInvalidField(errors, fieldOrder);
    }
  }, [errors]);

  const tenantId = watch('tenantId') || '';
  const password = watch('password') || '';

  const handleTenantChange = (id: string, name: string, contactInfo?: { email?: string; phone?: string }) => {
    setValue('tenantId', id, { shouldValidate: true });
    setSelectedTenantName(name);
    setSelectedTenantContactInfo(contactInfo);
  };

  const handlePasswordChange = (value: string) => {
    setValue('password', value, { shouldValidate: true });
  };

  const handleCaptchaVerify = (token: string) => {
    setValue('captchaToken', token, { shouldValidate: true });
  };

  const handleCaptchaExpire = () => {
    setValue('captchaToken', undefined, { shouldValidate: true });
  };

  const handleFormSubmit = async (data: LoginFormData) => {
    try {
      const response = await onSubmit(data);

      if (response.requiresMFA && response.sessionId) {
        onMFARequired(response.sessionId);
      } else {
        // Reset failed attempts on successful login
        setFailedAttempts(0);
        setShowCaptcha(false);
        onSuccess();
      }
    } catch (err) {
      // Increment failed attempts
      const newFailedAttempts = failedAttempts + 1;
      setFailedAttempts(newFailedAttempts);

      // Show CAPTCHA after 3 failed attempts
      if (newFailedAttempts >= 3) {
        setShowCaptcha(true);
      }

      // Clear password field for security
      setValue('password', '');
    }
  };

  const handleSSOInitiate = async (provider: SSOProvider) => {
    if (!tenantId && !isSuperAdminMode) return;
    
    try {
      await onSSOInitiate(provider, tenantId || '');
    } catch (err) {
      // Error will be handled by parent component
    }
  };

  const handleToggleSuperAdminMode = () => {
    setIsSuperAdminMode(!isSuperAdminMode);
    // Clear tenant selection when switching modes
    if (!isSuperAdminMode) {
      setValue('tenantId', '', { shouldValidate: false });
      setSelectedTenantName(null);
      setSelectedTenantContactInfo(undefined);
    }
  };

  return (
    <form 
      onSubmit={handleSubmit(handleFormSubmit)} 
      className="space-y-4" 
      noValidate
      aria-label="Login form"
    >
      {/* Global error message */}
      {error && (
        <div role="alert" aria-live="assertive">
          <ErrorDisplay message={error} />
        </div>
      )}

      {/* SuperAdmin Mode Indicator */}
      {isSuperAdminMode && (
        <div 
          className="mb-4 p-3 bg-indigo-50 border border-indigo-200 rounded-md"
          role="status"
          aria-live="polite"
        >
          <p className="text-sm text-indigo-800 flex items-center gap-2">
            <span className="text-lg">🔧</span>
            <span>Platform Administrator Mode - Institution selection is optional</span>
          </p>
        </div>
      )}

      {/* Institution Selection - Hidden in SuperAdmin mode */}
      {!isSuperAdminMode && (
        <div>
          <label htmlFor="tenant" className="sr-only">
            Institution
          </label>
          <TenantSelector
            value={tenantId || null}
            onChange={handleTenantChange}
            error={errors.tenantId?.message}
            disabled={isLoading}
          />
        </div>
      )}

      {/* Email Input */}
      <div>
        <label htmlFor="email" className="sr-only">
          Email
        </label>
        <input
          {...register('email')}
          type="email"
          id="email"
          autoComplete="email"
          disabled={isLoading}
          placeholder="Email"
          aria-label="Email address"
          aria-required="true"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'email-error' : undefined}
          className={`
            w-full px-3 py-3 rounded-md border bg-white text-sm
            ${errors.email ? 'border-red-500' : 'border-gray-300'}
            focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent
            disabled:bg-gray-100 disabled:cursor-not-allowed
            text-gray-900 placeholder-gray-400
          `}
        />
        {errors.email && (
          <p id="email-error" className="mt-1 text-sm text-red-600" role="alert">
            {errors.email.message}
          </p>
        )}
      </div>

      {/* Password Input */}
      <div>
        <label htmlFor="password" className="sr-only">
          Password
        </label>
        <PasswordInput
          value={password}
          onChange={handlePasswordChange}
          error={errors.password?.message}
          disabled={isLoading}
          placeholder="Password"
        />
      </div>

      {/* Remember Me and Forgot Password Row */}
      <div className="flex items-center justify-between mt-2">
        <div className="flex items-center">
          <input
            {...register('rememberMe')}
            type="checkbox"
            id="rememberMe"
            disabled={isLoading}
            aria-label="Remember me for 30 days"
            className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
          />
          <label htmlFor="rememberMe" className="ml-2 block text-sm text-gray-900 font-medium cursor-pointer select-none">
            Remember me
          </label>
        </div>
        <div className="text-sm">
          <Link
            to="/forgot-password"
            className="font-medium text-gray-600 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      {/* CAPTCHA Widget (shown after 3 failed attempts) */}
      {showCaptcha && (
        <CaptchaWidget
          onVerify={handleCaptchaVerify}
          onExpire={handleCaptchaExpire}
        />
      )}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={!isValid || isLoading || (showCaptcha && !watch('captchaToken'))}
        aria-label={isLoading ? 'Signing in, please wait' : 'Sign in to your account'}
        aria-disabled={!isValid || isLoading || (showCaptcha && !watch('captchaToken'))}
        className={`
          w-full flex justify-center py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white
          transition-colors
          ${
            !isValid || isLoading || (showCaptcha && !watch('captchaToken'))
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-[#4F46E5] hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#4F46E5]'
          }
        `}
      >
        {isLoading ? (
          <>
            <ButtonLoadingIndicator />
            <span>Signing in...</span>
          </>
        ) : (
          'Sign In'
        )}
      </button>

      {/* SSO Buttons */}
      <SSOButtons
        tenantId={tenantId || ''}
        onInitiate={handleSSOInitiate}
        disabled={isLoading || (!tenantId && !isSuperAdminMode)}
        isLoading={isLoading}
      />

      {/* SuperAdmin Mode Toggle */}
      <div className="text-center text-sm mt-4 pt-4 border-t border-gray-200">
        {!isSuperAdminMode ? (
          <button
            type="button"
            onClick={handleToggleSuperAdminMode}
            className="text-indigo-600 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded px-2 py-1 inline-flex items-center gap-2 transition-colors"
            aria-label="Switch to platform administrator login mode"
          >
            <span className="text-base">🔧</span>
            <span>Platform Administrator? Sign in without institution</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleToggleSuperAdminMode}
            className="text-gray-600 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 rounded px-2 py-1 inline-flex items-center gap-2 transition-colors"
            aria-label="Switch back to regular login mode"
          >
            <span>←</span>
            <span>Back to regular login</span>
          </button>
        )}
      </div>

      {/* Contact Administrator Link */}
      <ContactAdminLink 
        tenantId={tenantId || ''} 
        tenantName={selectedTenantName}
        contactInfo={selectedTenantContactInfo}
      />
    </form>
  );
}
