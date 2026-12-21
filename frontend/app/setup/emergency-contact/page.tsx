'use client';
import { ShieldCheck, BellRing, HeartHandshake } from "lucide-react";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { EmergencyContactForm } from '@/components/auth/EmergencyContactForm';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

export default function EmergencyContactSetup() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const [canSkip, setCanSkip] = useState(false);

  useEffect(() => {
    // Allow skip after 3 seconds to encourage filling it out
    const timer = setTimeout(() => {
      setCanSkip(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-red-600 dark:text-red-400 mb-4">Please log in first</p>
          <Button onClick={() => router.push('/auth/login')}>
            Log in
          </Button>
        </div>
      </div>
    );
  }

  const handleSuccess = () => {
    toast({
      title: 'Setup Complete',
      description: 'Your emergency contact has been saved. Welcome!',
      variant: 'default'
    });
    // Redirect to home after success
    setTimeout(() => {
      router.push('/');
    }, 1000);
  };

  const handleSkip = () => {
    toast({
      title: 'Skipped',
      description: 'You can add an emergency contact later in your profile settings.',
      variant: 'default'
    });
    router.push('/');
  };

  return (
    <div className=" flex items-center justify-center p-4">
      <div className="w-full">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-on-surface mb-2">
            Your emergency contact
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Add someone you trust. With your consent, MindHaven can email them if it notices you may be struggling.
            You can turn email alerts off anytime.
          </p>
        </div>

        {/* Form Container */}
        <div className="flex justify-center mb-6">
          <EmergencyContactForm
            userId={user.id}
            onSuccess={handleSuccess}
          />
        </div>

        {/* Skip Button */}
        {canSkip && (
          <div className="text-center">
            <button
              onClick={handleSkip}
              className="text-sm text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300 underline"
            >
              Skip for now →
            </button>
          </div>
        )}

        {/* Info Section */}
        <div className="mt-12 max-w-2xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-card rounded-lg p-4 text-center">
            <ShieldCheck aria-hidden="true" className="mx-auto mb-2 text-primary" />
            <h3 className="font-semibold text-on-surface mb-1">
              Private & Secure
            </h3>
            <p className="text-sm text-muted-foreground">
              Your contact info is encrypted and only shared with authorized personnel
            </p>
          </div>

          <div className="bg-card rounded-lg p-4 text-center">
            <BellRing aria-hidden="true" className="mx-auto mb-2 text-primary" />
            <h3 className="font-semibold text-on-surface mb-1">
              Alerts Only When Needed
            </h3>
            <p className="text-sm text-muted-foreground">
              Alerts are sent only when high-risk indicators are detected
            </p>
          </div>

          <div className="bg-card rounded-lg p-4 text-center">
            <HeartHandshake aria-hidden="true" className="mx-auto mb-2 text-primary" />
            <h3 className="font-semibold text-on-surface mb-1">
              You&apos;re Not Alone
            </h3>
            <p className="text-sm text-muted-foreground">
              Reaching out for support is a sign of strength
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
