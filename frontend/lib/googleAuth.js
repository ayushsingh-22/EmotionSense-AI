import { GoogleAuthProvider, browserPopupRedirectResolver, reauthenticateWithPopup, signInWithPopup } from 'firebase/auth';

function provider() {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return google;
}

export function googleOnly(identity) {
  const providers = identity.providerData.map(entry => entry.providerId);
  return providers.includes('google.com') && !providers.includes('password');
}

// initializeAuth uses explicit persistence. Load the popup resolver only on a user gesture.
export function googleLogin(auth) {
  return signInWithPopup(auth, provider(), browserPopupRedirectResolver);
}

export function confirmGoogle(identity) {
  return reauthenticateWithPopup(identity, provider(), browserPopupRedirectResolver);
}
