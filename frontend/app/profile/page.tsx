'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { User, Check, Edit, Trash2, AlertTriangle, Heart, BarChart3 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { getEmergencyContact, setEmergencyContactNotifications } from '@/lib/api';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { GradientHeader } from '@/components/ui/GradientHeader';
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
  const { user, profile, signOut, updateProfile, deleteAccount, deleteAllData } = useAuth();
  const router = useRouter();
  
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  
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

  useEffect(() => {
    if (profile?.full_name) {
      setFullName(profile.full_name);
    }
  }, [profile]);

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

  const handleUpdateProfile = async () => {
    if (!user) return;

    try {
      await updateProfile({ full_name: fullName });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        title: 'Error',
        description: 'Failed to update profile. Please try again.',
        variant: 'destructive',
      });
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
      <div className="text-center space-y-4">
        <GradientHeader 
          title="Your Profile"
          subtitle="Manage your account and look back at how you’ve been feeling."
          className="text-center items-center"
        />
      </div>

      {/* Profile Information */}
      <GlassPanel 
        title="Profile Information"
        icon={<User className="h-6 w-6" />}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold">Email</Label>
              <Input
                id="email"
                value={user?.email || ''}
                disabled
                className="h-12 rounded-2xl border-2 bg-background/60 backdrop-blur-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-sm font-semibold">Full Name</Label>
              <div className="flex space-x-2">
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!isEditing}
                  className={isEditing 
                    ? "h-12 rounded-2xl border-2 border-primary/60 focus:ring-4 focus:ring-primary/20" 
                    : "h-12 rounded-2xl border-2 bg-background/60 backdrop-blur-sm"}
                />
                <Button
                  onClick={isEditing ? handleUpdateProfile : () => setIsEditing(true)}
                  variant={isEditing ? 'default' : 'outline'}
                  size="icon"
                  aria-label={isEditing ? "Save full name" : "Edit full name"}
                  className="size-12 rounded-2xl"
                >
                  {isEditing ? <Check aria-hidden="true" /> : <Edit aria-hidden="true" />}
                </Button>
              </div>
            </div>
          </div>
          
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Member Since</Label>
            <p className="text-sm text-muted-foreground bg-background/60 p-4 rounded-2xl border-2 border-border/40 backdrop-blur-sm font-medium">
              {profile?.created_at && Number.isFinite(Date.parse(profile.created_at)) ? new Date(profile.created_at).toLocaleDateString() : 'N/A'}
            </p>
          </div>
        </div>
      </GlassPanel>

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
          <p className="text-sm text-muted-foreground mb-4">Your safety net for emotional support</p>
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
                        <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs font-medium rounded-full">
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
                      <span className="mr-2 flex-shrink-0">ℹ️</span>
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
                      <span className="text-4xl">⚠️</span>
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
                    <span className="text-xl mr-2">💙</span>
                    Add Emergency Contact Now
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </GlassPanel>

      {/* Account Actions */}
      <a href="/auth/change-password" className="inline-block text-blue-700 underline">Change password</a>
      <GlassPanel 
        title="Danger Zone"
        icon={<AlertTriangle className="h-6 w-6" />}
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 border-2 border-red-200 dark:border-red-800 rounded-xl bg-gradient-to-r from-red-50 to-pink-50 dark:from-red-950/20 dark:to-pink-950/20 hover:from-red-100 hover:to-pink-100 dark:hover:from-red-950/40 dark:hover:to-pink-950/40 transition-all duration-200">
            <div className="mb-3 sm:mb-0">
              <h4 className="font-semibold text-red-800 dark:text-red-200">Delete Account</h4>  
              <p className="text-sm text-red-600 dark:text-red-300">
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

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 border-2 border-border rounded-xl bg-gradient-to-r from-gray-50 to-slate-50 dark:from-gray-800/50 dark:to-slate-800/50 hover:from-gray-100 hover:to-slate-100 dark:hover:from-gray-800 dark:hover:to-slate-800 transition-all duration-200">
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
              className="border-border text-muted-foreground hover:bg-gray-100 dark:hover:bg-gray-800"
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
