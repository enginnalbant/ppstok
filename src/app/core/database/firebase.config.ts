import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../../../firebase-applet-config.json';

export const FIREBASE_CONFIG = firebaseConfig;

export const firebaseApp = getApps().length === 0 ? initializeApp(FIREBASE_CONFIG) : getApp();
export const firestore = getFirestore(firebaseApp, FIREBASE_CONFIG.firestoreDatabaseId);
export const firebaseAuth = getAuth(firebaseApp);
export const googleAuthProvider = new GoogleAuthProvider();
