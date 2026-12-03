'use client';

import { useState, useEffect } from 'react';
import { validateNewPassword, passwordChecklist, PASSWORD_MIN_LENGTH, NAME_MAX_LENGTH } from '@/lib/passwordPolicy';
import { REGISTER_ERROR_MESSAGES } from '@/lib/registerContract';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Activity } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';

export default function SignUpPage() {
  const [fullName, setFullName] = useState('');
  const [isAdult, setIsAdult] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const { signUp, user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  // Redirect if already authenticated (FIXED: moved to useEffect)
  useEffect(() => {
    if (user) {
      router.push('/');
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName || !email || !password) {
      setError('Please fill in all fields');
      return;
    }

    if ([...fullName].length > NAME_MAX_LENGTH) {
      setError(REGISTER_ERROR_MESSAGES.NAME_TOO_LONG);
      return;
    }

    if (!isAdult) {
      setError(REGISTER_ERROR_MESSAGES.ADULT_CONFIRMATION_REQUIRED);
      return;
    }

    const passwordCheck = validateNewPassword(password, { email, fullName });
    if (!passwordCheck.ok) {
      setError(passwordCheck.reason);
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address');
      return;
    }

    try {
      setIsLoading(true);
      
      const result = await signUp(email, password, fullName, isAdult);
      
      if (!result.error) {
        toast({ title: 'Check your email', description: 'If eligible, a verification code will be sent.' });
        router.push('/auth/verify-email');
      } else {
        setError(result.error || 'Failed to create account. Please try again.');
      }
    } catch (error) {
      console.error('Unexpected error during signup:', error);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 dark:from-gray-950 dark:via-blue-950 dark:to-purple-950 px-4 py-8">
      <Card className="w-full max-w-md border-0 shadow-2xl bg-white/80 dark:bg-gray-900/80 backdrop-blur-md">
        <CardHeader className="text-center pb-6">
          <div className="flex items-center justify-center mb-6">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full blur-lg opacity-30"></div>
              <Activity className="relative h-10 w-10 text-transparent bg-gradient-to-r from-blue-500 to-purple-600 bg-clip-text mr-3" />
            </div>
            <span className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              MindHaven
            </span>
          </div>
          <CardTitle className="text-3xl font-bold mb-2">Create an account</CardTitle>
          <CardDescription className="text-lg">
            Start your emotional intelligence journey
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-sm font-medium">Full Name</Label>
              <Input
                id="fullName"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={NAME_MAX_LENGTH}
                required
                disabled={isLoading}
                className="h-12 rounded-xl border-2 focus:border-blue-500 transition-all duration-300"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
                className="h-12 rounded-xl border-2 focus:border-blue-500 transition-all duration-300"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={`Create a password (min. ${PASSWORD_MIN_LENGTH} characters)`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                  minLength={PASSWORD_MIN_LENGTH}
                  aria-describedby="password-rules"
                  className="h-12 rounded-xl border-2 focus:border-blue-500 transition-all duration-300 pr-12"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <ul id="password-rules" aria-live="polite" className="space-y-1 text-sm">
                {passwordChecklist(password, { email, fullName }).map((rule) => (
                  <li key={rule.id} data-rule={rule.id} data-ok={rule.ok} className={rule.ok ? 'text-green-700 dark:text-green-400' : 'text-muted-foreground'}>
                    <span aria-hidden="true">{rule.ok ? '✓' : '○'}</span> {rule.label}
                    <span className="sr-only">{rule.ok ? ' (met)' : ' (not met yet)'}</span>
                  </li>
                ))}
              </ul>
            </div>

            <label className="flex items-center gap-2 text-sm"><input type="checkbox" required checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} disabled={isLoading} /> I am 18 or older</label>
            <Button 
              type="submit" 
              className="w-full h-12 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-medium rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105" 
              disabled={isLoading || !fullName || !email || !password || !isAdult}
            >
              {isLoading ? (
                <div className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Creating account...
                </div>
              ) : (
                'Create account'
              )}
            </Button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link href="/auth/login" className="text-blue-600 hover:text-blue-700 font-medium hover:underline transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
