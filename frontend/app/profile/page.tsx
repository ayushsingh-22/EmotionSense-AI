'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Edit, Info, Trash2, AlertTriangle, Heart, BarChart3 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { getEmergencyContact, setEmergencyContactNotifications } from '@/lib/api';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { ProfileIdentity } from '@/components/profile/ProfileIdentity';
import { DeleteDataDialog, DeleteAccountDialog } from '@/components/auth/DeleteConfirmationDialog';
import { EmergencyContactForm } from '@/components/auth/EmergencyContactForm';
import { EmotionAnalytics } from '@/components/profile/EmotionAnalytics';
import { AuthGuard } from '@/components/auth/AuthGuard';

interface EmergencyContact {
  contact_name: string;
  contact_email: string;
  contact_phone?: string;
  notify_enabled: boolean;
}

export default function ProfilePage() {
  const { user, signOut, deleteAccount, deleteAllData } = useAuth();
  const router = useRouter();
  
  // Emergency Contact State
  const [emergencyContact, setEmergencyContact] = useState<EmergencyContact | null>(null);
  const [showEmergencyForm, setShowEmergencyForm] = useState(false);
  const [emergencyLoading, setEmergencyLoading] = useState(false);
  const [updatingAlerts, setUpdatingAlerts] = useState(false);

  // Dialog States
  const [deleteDataDialogOpen, setDeleteDataDialogOpen] = useState(false);
  const [deleteAccountDialogOpen, setDeleteAccountDialogOpen] = useState(false);
  const [isDeletingData, setIsDeletingData] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);


  const fetchEmergencyContact = useCallback(async () => {
    if (!user) return;
    
    try {
      setEmergencyLoading(true);
      const data = await getEmergencyContact(user.id);
      setEmergencyContact(data);
    } catch (error) {
      console.error('Error fetching emergency contact:', error);
      setEmergencyContact(null);
    } finally {
      setEmergencyLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const fetchData = async () => {
      if (user) {
        await fetchEmergencyContact();
      }
    };
    fetchData();
  }, [user, fetchEmergencyContact]);

  const handleToggleEmergencyAlerts = async () => {
    if (!emergencyContact || updatingAlerts) return;
    try {
      setUpdatingAlerts(true);
      const updated = await setEmergencyContactNotifications(!emergencyContact.notify_enabled);
      setEmergencyContact(updated);
    } catch {
      toast({ title: 'Could not update alerts', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setUpdatingAlerts(false);
    }
  };

  const handleDeleteAllData = async (password: string) => {
    if (!user) return;

    try {
      setIsDeletingData(true);

      const { error } = await deleteAllData(password);
      if (error) throw new Error(error);

      toast({
        title: 'Data deleted',
        description: 'Your account and all its data have been permanently deleted.',
      });
      setDeleteDataDialogOpen(false);
      router.push('/');
    } catch (error) {
      console.error('Error deleting data:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete data. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeletingData(false);
    }
  };

  const handleDeleteAccount = async (password: string) => {
    if (!user) return;

    try {
      setIsDeletingAccount(true);

      const { error } = await deleteAccount(password);
      if (error) throw new Error(error);

      router.push('/');
    } catch (error) {
      console.error('Error deleting account:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete account. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <AuthGuard requireAuth>
      <div className="max-w-5xl mx-auto space-y-6">
      <h1 className="text-headline-lg-mobile sm:text-headline-lg">Your profile</h1>
      <ProfileIdentity />

      {/* Emotion Analytics */}
      <GlassPanel 
        title="Emotion Analytics"
        icon={<BarChart3 className="h-6 w-6" />}
      >
        {user && <EmotionAnalytics userId={user.id} />}
      </GlassPanel>

      {/* Emergency Contact Management - Enhanced */}
      <GlassPanel 
        title="Emergency Contact"
        icon={<Heart className="h-6 w-6" />}
      >
        <div>
          <p className="text-sm text-muted-foreground mb-4">Choose who to contact and whether to send alerts.</p>
          {showEmergencyForm ? (
            <EmergencyContactForm
              userId={user?.id || ''}
              onSuccess={() => {
                setShowEmergencyForm(false);
                fetchEmergencyContact();
                toast({
                  title: 'Success',
                  description: emergencyContact
                    ? 'Emergency contact updated successfully'
                    : 'Emergency contact saved successfully',
                  variant: 'default'
                });
              }}
              onCancel={() => setShowEmergencyForm(false)}
              isModal={true}
              initialContact={emergencyContact}
            />
          ) : (
            <div className="space-y-4">
              {emergencyLoading ? (
                <div className="text-center py-8">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container-low mb-4 animate-pulse">
                    <span className="text-2xl">💙</span>
                  </div>
                  <p className="text-muted-foreground">Loading emergency contact...</p>
                </div>
              ) : emergencyContact ? (
                <div className="space-y-4">
                  {/* Contact Information Card */}
                  <div className="p-5 bg-primary-container/50 border-2 border-border rounded-xl shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-sm font-semibold text-primary flex items-center">
                        <span className="w-2 h-2 bg-primary rounded-full mr-2 animate-pulse"></span>
                        Contact Information
                      </p>
                      {emergencyContact.notify_enabled && (
                        <span className="px-2 py-1 bg-secondary-container text-on-secondary-container text-xs font-medium rounded-full">
                          ✓ Active
                        </span>
                      )}
                    </div>
                    
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2 bg-card p-3 rounded-lg">
                        <span className="text-sm text-primary font-medium">Name:</span>
                        <span className="text-sm font-semibold text-primary text-right">{emergencyContact.contact_name}</span>
                      </div>
                      <div className="flex flex-wrap items-start justify-between gap-2 bg-card p-3 rounded-lg">
                        <span className="text-sm text-primary font-medium">Email:</span>
                        <span className="text-sm font-semibold text-primary text-right break-all">{emergencyContact.contact_email}</span>
                      </div>
                      {emergencyContact.contact_phone && (
                        <div className="flex flex-wrap items-start justify-between gap-2 bg-card p-3 rounded-lg">
                          <span className="text-sm text-primary font-medium">Phone:</span>
                          <span className="text-sm font-semibold text-primary text-right">{emergencyContact.contact_phone}</span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-start justify-between gap-2 bg-card p-3 rounded-lg">
                        <span className="text-sm text-primary font-medium">Notifications:</span>
                        <span className="text-sm font-semibold text-primary text-right">
                          {emergencyContact.notify_enabled ? '✓ Enabled' : '✗ Disabled'}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  {/* Info Banner */}
                  <div className="p-3 bg-surface-container-low border border-border rounded-lg">
                    <p className="text-xs text-primary flex items-start">
                      <Info size={16} aria-hidden="true" className="mr-2 shrink-0" />
                      <span>When enabled, MindHaven may tell this contact that you may be struggling and suggest they check in. Your messages and risk details are not included.</span>
                    </p>
                  </div>
                  
                  <Button onClick={handleToggleEmergencyAlerts} disabled={updatingAlerts} variant="outline" className="w-full">
                    {emergencyContact.notify_enabled ? 'Turn off emergency alerts' : 'Turn on emergency alerts'}
                  </Button>
                  {/* Action Button */}
                  <Button
                    onClick={() => setShowEmergencyForm(true)}
                    variant="outline"
                    className="w-full border-2 border-border text-primary hover:bg-primary-container font-medium"
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Update Emergency Contact
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Warning Banner for No Contact */}
                  <div className="p-6 bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-950/20 dark:to-orange-950/20 border-2 border-yellow-300 dark:border-yellow-800 rounded-xl text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-yellow-100 dark:bg-yellow-900/30 mb-4">
                      <AlertTriangle aria-hidden="true" />
                    </div>
                    <h4 className="text-lg font-semibold text-yellow-900 dark:text-yellow-100 mb-2">
                      No Emergency Contact Set
                    </h4>
                    <p className="text-sm text-yellow-800 dark:text-yellow-200 mb-4">
                      Add someone you trust. With your consent, MindHaven can email them if it notices you may be struggling.
                    </p>
                  </div>
                  
                  {/* Add Contact Button */}
                  <Button
                    onClick={() => setShowEmergencyForm(true)}
                    className="w-full bg-primary text-on-primary font-medium whitespace-normal py-3 text-base"
                  >
                    <Heart aria-hidden="true" />
                    Add Emergency Contact Now
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </GlassPanel>

      {/* Account Actions */}
      <GlassPanel 
        title="Account actions"
        icon={<AlertTriangle className="h-6 w-6" />}
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-error-container p-4">
            <div className="mb-3 sm:mb-0">
              <h4 className="font-semibold text-on-error-container">Delete Account</h4>
              <p className="text-sm text-on-error-container">
                Permanently delete your account and all associated data
              </p>
            </div>
            <Button
              onClick={() => setDeleteAccountDialogOpen(true)}
              variant="destructive"
              size="sm"
              className="bg-error text-on-error font-medium"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete Account
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-surface-container-low p-4">
            <div className="mb-3 sm:mb-0">
              <h4 className="font-semibold text-on-surface">Sign Out</h4>
              <p className="text-sm text-muted-foreground">
                Sign out of your account
              </p>
            </div>
            <Button
              onClick={signOut}
              variant="outline"
              size="sm"
              className="border-border bg-card hover:bg-surface-variant"
            >
              Sign Out
            </Button>
          </div>
        </div>
      </GlassPanel>

      {/* Delete Confirmation Dialogs */}
      <DeleteDataDialog
        open={deleteDataDialogOpen}
        onOpenChange={setDeleteDataDialogOpen}
        onConfirm={handleDeleteAllData}
        isLoading={isDeletingData}
      />

      <DeleteAccountDialog
        open={deleteAccountDialogOpen}
        onOpenChange={setDeleteAccountDialogOpen}
        onConfirm={handleDeleteAccount}
        userEmail={user?.email || ''}
        isLoading={isDeletingAccount}
      />
      </div>
    </AuthGuard>
  );
}
