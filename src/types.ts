export type TransactionType = 'expense' | 'income';

export interface Transaction {
  id?: string;
  uid: string;
  amount: number;
  category: string;
  date: any; // Firestore Timestamp
  description: string;
  type: TransactionType;
  isRecurring: boolean;
  createdAt: any;
}

export interface Budget {
  id?: string;
  uid: string;
  category: string;
  limit: number;
  period: 'monthly';
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  currency: string;
  createdAt: any;
}

export interface BankAccount {
  id?: string;
  uid: string;
  bankName: string;
  accountNumber: string;
  balance: number;
  lastUpdated: any;
}

export const CATEGORIES = [
  { name: 'Food', icon: 'Utensils', color: '#FF6B6B' },
  { name: 'Rent', icon: 'Home', color: '#4D96FF' },
  { name: 'Transport', icon: 'Car', color: '#6BCB77' },
  { name: 'Shopping', icon: 'ShoppingBag', color: '#FFD93D' },
  { name: 'Entertainment', icon: 'Film', color: '#9B59B6' },
  { name: 'Health', icon: 'HeartPulse', color: '#E74C3C' },
  { name: 'Other', icon: 'MoreHorizontal', color: '#95A5A6' },
];
