import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_CONFIG = {
  projectId: 'studio-8759954374-bc57b',
  appId: '1:1047118049529:web:99d0fd870c8ea7b380b228',
  apiKey: 'AIzaSyB8mcN7HVeFoYBMD4vxvN_7obJ33QkJmMI',
  authDomain: 'studio-8759954374-bc57b.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-9ec3a4ff-0681-4afe-a18e-248f2bbdd464',
  storageBucket: 'studio-8759954374-bc57b.firebasestorage.app',
  messagingSenderId: '1047118049529'
} as const;

export const firebaseApp = getApps().length === 0 ? initializeApp(FIREBASE_CONFIG) : getApp();
export const firestore = getFirestore(firebaseApp, FIREBASE_CONFIG.firestoreDatabaseId);
