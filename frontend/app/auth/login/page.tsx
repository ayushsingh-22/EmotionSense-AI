'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { DemoButton } from "@/components/auth/DemoButton";
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { signIn, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      const returnTo = new URLSearchParams(window.location.search).get('returnTo');
      const destination = URL.canParse(returnTo ?? '/', window.location.origin)
        ? new URL(returnTo ?? '/', window.location.origin)
        : new URL(window.location.origin);
      const safe = destination.origin === window.location.origin &&
        !destination.pathname.startsWith('//') && destination.pathname !== '/auth/login';
      router.replace(safe ? destination.pathname + destination.search + destination.hash : '/');
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    const { error } = await signIn(email, password);
    if (error === 'EmailNotVerified') {
      sessionStorage.setItem('mindhaven-verification-email', email);
      router.push('/auth/verify-email');
    }
    setIsLoading(false);
  };

  return (
    <div className="auth-layout">
      <Card className="w-full max-w-md overflow-hidden border">
        <div className="auth-landscape" aria-hidden="true" />
        <CardHeader className="pb-5 text-center">
          <h1 className="text-3xl font-semibold">Log in</h1>
          <CardDescription className="text-body-md">
            Welcome back to MindHaven.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3">
              <Label htmlFor="email" className="text-sm font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
                className="h-12 rounded-2xl focus:border-primary"
              />
            </div>
            
            <div className="space-y-3">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                  className="h-12 rounded-2xl focus:border-primary pr-12"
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
            </div>

            <Button 
              type="submit" 
              className="w-full min-h-12 text-base"
              disabled={isLoading || !email || !password}
            >
              {isLoading ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
          <div className="mt-3"><DemoButton /></div>

          <div className="mt-8 text-center">
            <Link href="/auth/forgot-password" className="text-primary hover:underline">Forgot password?</Link>
            <p className="text-sm text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href="/auth/signup" className="text-primary font-medium hover:underline transition-colors">
                Sign up
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
