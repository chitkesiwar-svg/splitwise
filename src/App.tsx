import React, { useState, useEffect, useMemo, Component } from 'react';
import { 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  Timestamp,
  orderBy,
  limit,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocs,
  writeBatch,
  deleteDoc
} from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = "Something went wrong.";
      if (this.state.error && this.state.error.message) {
        try {
          const parsed = JSON.parse(this.state.error.message);
          if (parsed.operationType) {
            displayMessage = `Permission denied during ${parsed.operationType} on ${parsed.path}. Please check your access rights.`;
          }
        } catch (e) {
          displayMessage = this.state.error.message;
        }
      }

      return (
        <div className="min-h-screen bg-[#0A0A0A] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full p-8 bg-zinc-900 border border-rose-500/20 rounded-3xl text-center space-y-4">
            <X className="mx-auto text-rose-500" size={48} />
            <h2 className="text-xl font-bold">Application Error</h2>
            <p className="text-zinc-400 text-sm">{displayMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="px-6 py-2 bg-white text-black rounded-xl font-medium"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
import { 
  LayoutDashboard, 
  PlusCircle, 
  PieChart, 
  Settings, 
  LogOut, 
  TrendingUp, 
  TrendingDown, 
  Wallet,
  MessageSquare,
  X,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Utensils,
  Home,
  Car,
  ShoppingBag,
  Film,
  HeartPulse,
  MoreHorizontal,
  Sparkles,
  Send,
  Scan,
  Tag,
  Activity,
  Lightbulb,
  RefreshCw,
  Mic,
  MessageCircle,
  LineChart,
  Zap,
  ShieldCheck,
  Layers,
  Star,
  CreditCard,
  Building2,
  Fingerprint,
  Trash2
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart as RePieChart,
  Pie
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { format, startOfMonth, endOfMonth, isSameMonth } from 'date-fns';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { Transaction, Budget, CATEGORIES, TransactionType, BankAccount } from './types';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const ICON_MAP: Record<string, any> = {
  Utensils, Home, Car, ShoppingBag, Film, HeartPulse, MoreHorizontal, Wallet
};

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'expense' | 'income'>('expense');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics' | 'assistant' | 'features' | 'accounts'>('dashboard');
  const [savingsGoal, setSavingsGoal] = useState(60); // Default 60% savings goal
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [isAllTransactionsModalOpen, setIsAllTransactionsModalOpen] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiChat, setAiChat] = useState<{ role: 'user' | 'ai', text: string, createdAt?: any }[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{
    amount?: number;
    description?: string;
    category?: string;
    date?: string;
  } | null>(null);

  // Form states for Add Transaction
  const [formAmount, setFormAmount] = useState('');
  const [formCategory, setFormCategory] = useState(CATEGORIES[0].name);
  const [formDate, setFormDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [formDescription, setFormDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Reset form when modal opens
  useEffect(() => {
    if (isAddModalOpen) {
      setFormAmount('');
      setFormCategory(CATEGORIES[0].name);
      setFormDate(format(new Date(), 'yyyy-MM-dd'));
      setFormDescription('');
      setScanResult(null);
      setFormError(null);
    }
  }, [isAddModalOpen]);

  // Update form when scan result is available
  useEffect(() => {
    if (scanResult) {
      if (scanResult.amount) setFormAmount(scanResult.amount.toString());
      if (scanResult.category) setFormCategory(scanResult.category);
      if (scanResult.date) setFormDate(scanResult.date);
      if (scanResult.description) setFormDescription(scanResult.description);
    }
  }, [scanResult]);

  // Auth Listener
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        const userRef = doc(db, 'users', u.uid);
        try {
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: u.uid,
              email: u.email,
              displayName: u.displayName,
              currency: 'INR',
              createdAt: serverTimestamp()
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'users');
        }
      }
    });
    return unsubscribe;
  }, []);

  // Data Listeners
  useEffect(() => {
    if (!user) return;

    const qExpenses = query(
      collection(db, 'expenses'),
      where('uid', '==', user.uid),
      orderBy('date', 'desc')
    );

    const unsubscribeExpenses = onSnapshot(qExpenses, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'expenses'));

    const qBudgets = query(
      collection(db, 'budgets'),
      where('uid', '==', user.uid)
    );

    const unsubscribeBudgets = onSnapshot(qBudgets, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Budget));
      setBudgets(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'budgets'));

    const qBanks = query(
      collection(db, 'bank_accounts'),
      where('uid', '==', user.uid)
    );

    const unsubscribeBanks = onSnapshot(qBanks, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BankAccount));
      setBankAccounts(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'bank_accounts'));

    const qChat = query(
      collection(db, 'chat_history'),
      where('uid', '==', user.uid),
      orderBy('createdAt', 'asc')
    );

    const unsubscribeChat = onSnapshot(qChat, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ 
        role: doc.data().role, 
        text: doc.data().text,
        createdAt: doc.data().createdAt
      } as any));
      setAiChat(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'chat_history'));

    return () => {
      unsubscribeExpenses();
      unsubscribeBudgets();
      unsubscribeBanks();
      unsubscribeChat();
    };
  }, [user]);

  const stats = useMemo(() => {
    const now = new Date();
    const currentMonthTransactions = transactions.filter(t => {
      const tDate = t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date);
      return isSameMonth(tDate, now);
    });

    const income = currentMonthTransactions
      .filter(t => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);

    const expenses = currentMonthTransactions
      .filter(t => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);

    const balance = income - expenses;
    const totalBankBalance = bankAccounts.reduce((acc, b) => acc + b.balance, 0);

    const categoryData = CATEGORIES.map(cat => {
      const amount = currentMonthTransactions
        .filter(t => t.category === cat.name && t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);
      return { name: cat.name, value: amount, color: cat.color };
    }).filter(c => c.value > 0);

    return { income, expenses, balance, totalBankBalance, categoryData, currentMonthTransactions };
  }, [transactions, bankAccounts]);

  const handleAddTransaction = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const amount = parseFloat(formAmount);
    if (isNaN(amount) || amount <= 0) {
      setFormError("Please enter a valid amount greater than 0");
      return;
    }

    const type = modalType;
    const category = type === 'income' ? 'Income' : formCategory;
    const description = formDescription || (type === 'income' ? 'Income' : 'Expense');
    const date = formDate;

    if (!date) {
      setFormError("Please select a date");
      return;
    }

    try {
      await addDoc(collection(db, 'expenses'), {
        uid: user.uid,
        amount,
        category,
        type,
        description,
        date: Timestamp.fromDate(new Date(date)),
        isRecurring: false,
        createdAt: serverTimestamp()
      });
      setIsAddModalOpen(false);
    } catch (err) {
      setFormError("Failed to save transaction. Please try again.");
      console.error(err);
    }
  };

  const handleReceiptScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsScanning(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64Data = (reader.result as string).split(',')[1];
          
          const prompt = `Extract transaction details from this receipt. 
          Return ONLY a JSON object with these keys: 
          "amount" (number), "description" (string), "category" (one of: ${CATEGORIES.map(c => c.name).join(', ')}), "date" (string in YYYY-MM-DD format).
          If it's from Swiggy Instamart, set category to "Food".
          If you can't find a value, use null.`;

          const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: {
              parts: [
                { text: prompt },
                { inlineData: { mimeType: file.type, data: base64Data } }
              ]
            },
            config: { responseMimeType: "application/json" }
          });

          const result = JSON.parse(response.text);
          setScanResult(result);
        } catch (error) {
          console.error("Scan processing error:", error);
        } finally {
          setIsScanning(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Scan error:", error);
      setIsScanning(false);
    }
  };

  const handleAddBankAccount = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;

    const formData = new FormData(e.currentTarget);
    const bankName = formData.get('bankName') as string;
    const accountNumber = formData.get('accountNumber') as string;
    const balance = parseFloat(formData.get('balance') as string);

    try {
      await addDoc(collection(db, 'bank_accounts'), {
        uid: user.uid,
        bankName,
        accountNumber,
        balance,
        lastUpdated: serverTimestamp()
      });
      setIsBankModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'bank_accounts');
    }
  };

  const clearChatHistory = async () => {
    if (!user) return;
    if (!confirm("Are you sure you want to clear your chat history?")) return;

    try {
      const q = query(collection(db, 'chat_history'), where('uid', '==', user.uid));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'chat_history');
    }
  };

  const deleteTransaction = async (id: string) => {
    if (!confirm("Are you sure you want to delete this transaction?")) return;
    try {
      await deleteDoc(doc(db, 'expenses', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'expenses');
    }
  };

  const askAI = async (message?: string) => {
    const msgToAsk = message || aiMessage;
    if (!msgToAsk.trim() || isAiLoading || !user) return;
    
    const userMsg = msgToAsk;
    if (!message) setAiMessage('');
    setIsAiLoading(true);

    try {
      // Save user message to history
      await addDoc(collection(db, 'chat_history'), {
        uid: user.uid,
        role: 'user',
        text: userMsg,
        createdAt: serverTimestamp()
      });

      const context = `
        User's current financial state:
        - Monthly Income: ₹${stats.income}
        - Monthly Expenses: ₹${stats.expenses}
        - Current Balance: ₹${stats.balance}
        - Total Bank Balance: ₹${stats.totalBankBalance}
        - Bank Accounts: ${bankAccounts.map(b => `${b.bankName} (****${b.accountNumber.slice(-4)}): ₹${b.balance}`).join(', ')}
        - Top Spending Categories: ${stats.categoryData.map(c => `${c.name}: ₹${c.value}`).join(', ')}
        
        Recent Transactions:
        ${transactions.slice(0, 5).map(t => `- ${t.type}: ₹${t.amount} for ${t.category} (${t.description})`).join('\n')}
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Context: ${context}\n\nUser Question: ${userMsg}`,
        config: {
          systemInstruction: `You are SpendWise AI, a helpful and witty financial assistant. 
          Your goal is to provide practical, encouraging, and data-driven advice.
          
          CRITICAL FORMATTING RULES:
          1. Use Markdown tables whenever presenting lists of data, spending breakdowns, or comparisons.
          2. Use bold text for key figures and categories.
          3. Keep responses clean, well-organized, and presentable.
          4. If the user asks about spending, always try to break it down into a table with columns like "Category", "Amount", and "Percentage of Total".
          5. Use bullet points for advice and tips.
          6. Maintain a professional yet friendly tone.`
        }
      });

      const aiResponseText = response.text || "I'm sorry, I couldn't process that.";

      // Save AI response to history
      await addDoc(collection(db, 'chat_history'), {
        uid: user.uid,
        role: 'ai',
        text: aiResponseText,
        createdAt: serverTimestamp()
      });

    } catch (err) {
      console.error("AI Error:", err);
    } finally {
      setIsAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <motion.div 
          animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="text-emerald-500 font-bold text-2xl tracking-tighter"
        >
          SPENDWISE
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-6xl font-bold tracking-tighter bg-gradient-to-br from-white to-white/40 bg-clip-text text-transparent">
              SpendWise
            </h1>
            <p className="text-zinc-400 text-lg">Financial mindfulness, powered by AI.</p>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/5 text-left">
              <TrendingUp className="text-emerald-500 mb-2" size={24} />
              <h3 className="font-medium">Track</h3>
              <p className="text-xs text-zinc-500">Log expenses in seconds.</p>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/5 text-left">
              <Sparkles className="text-violet-500 mb-2" size={24} />
              <h3 className="font-medium">Analyze</h3>
              <p className="text-xs text-zinc-500">AI-driven insights.</p>
            </div>
          </div>

          <button 
            onClick={signInWithGoogle}
            className="w-full py-4 bg-white text-black font-semibold rounded-2xl hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Sidebar / Navigation */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-zinc-900/80 backdrop-blur-xl border border-white/10 rounded-full px-6 py-3 flex items-center gap-8 z-50 shadow-2xl">
        <button 
          onClick={() => setActiveTab('dashboard')}
          className={`p-2 rounded-full transition-all ${activeTab === 'dashboard' ? 'bg-white text-black scale-110' : 'text-zinc-500 hover:text-white'}`}
        >
          <LayoutDashboard size={20} />
        </button>
        <button 
          onClick={() => setActiveTab('analytics')}
          className={`p-2 rounded-full transition-all ${activeTab === 'analytics' ? 'bg-white text-black scale-110' : 'text-zinc-500 hover:text-white'}`}
        >
          <PieChart size={20} />
        </button>
        <button 
          onClick={() => setActiveTab('features')}
          className={`p-2 rounded-full transition-all ${activeTab === 'features' ? 'bg-white text-black scale-110' : 'text-zinc-500 hover:text-white'}`}
        >
          <Star size={20} />
        </button>
        <button 
          onClick={() => setActiveTab('accounts')}
          className={`p-2 rounded-full transition-all ${activeTab === 'accounts' ? 'bg-white text-black scale-110' : 'text-zinc-500 hover:text-white'}`}
        >
          <Building2 size={20} />
        </button>
        <button 
          onClick={() => setIsAddModalOpen(true)}
          className="p-3 bg-emerald-500 text-white rounded-full shadow-lg shadow-emerald-500/20 hover:scale-110 active:scale-95 transition-all"
        >
          <PlusCircle size={24} />
        </button>
        <button 
          onClick={() => setActiveTab('assistant')}
          className={`p-2 rounded-full transition-all ${activeTab === 'assistant' ? 'bg-white text-black scale-110' : 'text-zinc-500 hover:text-white'}`}
        >
          <MessageSquare size={20} />
        </button>
        <button 
          onClick={logout}
          className="p-2 text-zinc-500 hover:text-red-400 transition-all"
        >
          <LogOut size={20} />
        </button>
      </nav>

      <main className="max-w-5xl mx-auto p-6 pb-32">
        {/* Header */}
        <header className="flex items-center justify-between mb-12">
          <div>
            <h2 className="text-zinc-500 text-sm font-medium uppercase tracking-widest mb-1">Overview</h2>
            <h1 className="text-3xl font-bold tracking-tight">Welcome back, {user.displayName?.split(' ')[0]}</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-zinc-500 uppercase tracking-tighter">Bank Balance</p>
              <p className="text-xl font-mono font-bold text-emerald-500">₹{stats.totalBankBalance.toLocaleString()}</p>
            </div>
            <img src={user.photoURL || ''} className="w-12 h-12 rounded-2xl border border-white/10" alt="Profile" />
          </div>
        </header>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-zinc-900/40 border border-white/5 p-6 rounded-3xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                    <TrendingUp size={80} />
                  </div>
                  <p className="text-zinc-500 text-sm mb-1">Monthly Income</p>
                  <h3 className="text-3xl font-bold text-emerald-400">₹{stats.income.toLocaleString()}</h3>
                  <div className="mt-4 flex items-center gap-1 text-xs text-emerald-500/60 bg-emerald-500/10 w-fit px-2 py-1 rounded-full">
                    <ArrowUpRight size={12} />
                    <span>+12% from last month</span>
                  </div>
                </div>

                <div className="bg-zinc-900/40 border border-white/5 p-6 rounded-3xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                    <TrendingDown size={80} />
                  </div>
                  <p className="text-zinc-500 text-sm mb-1">Monthly Expenses</p>
                  <h3 className="text-3xl font-bold text-rose-400">₹{stats.expenses.toLocaleString()}</h3>
                  <div className="mt-4 flex items-center gap-1 text-xs text-rose-500/60 bg-rose-500/10 w-fit px-2 py-1 rounded-full">
                    <ArrowDownRight size={12} />
                    <span>85% of budget used</span>
                  </div>
                </div>

                <div className="bg-emerald-500 p-6 rounded-3xl text-black relative overflow-hidden shadow-xl shadow-emerald-500/20">
                  <div className="absolute -bottom-4 -right-4 opacity-20">
                    <Wallet size={120} />
                  </div>
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-black/60 text-sm font-medium mb-1">Safe to Spend</p>
                      <h3 className="text-3xl font-bold">₹{(stats.balance * (1 - savingsGoal / 100)).toLocaleString()}</h3>
                    </div>
                    <button 
                      onClick={() => setIsGoalModalOpen(true)}
                      className="p-2 bg-black/10 rounded-xl hover:bg-black/20 transition-colors"
                    >
                      <Settings size={16} />
                    </button>
                  </div>
                  <p className="mt-4 text-xs font-medium text-black/40">Based on your {savingsGoal}% savings goal</p>
                </div>
              </div>

              {/* Monthly Transactions */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold">Monthly Transactions</h3>
                    <div className="text-xs text-zinc-500 bg-zinc-900/50 px-3 py-1 rounded-full border border-white/5">
                      {format(new Date(), 'MMMM yyyy')}
                    </div>
                  </div>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                    {stats.currentMonthTransactions.map((t, i) => {
                      const CatIcon = ICON_MAP[CATEGORIES.find(c => c.name === t.category)?.icon || 'MoreHorizontal'];
                      return (
                        <motion.div 
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.05 }}
                          key={t.id} 
                          className="flex items-center justify-between p-4 bg-zinc-900/30 border border-white/5 rounded-2xl hover:bg-zinc-900/50 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-white transition-colors">
                              <CatIcon size={20} />
                            </div>
                            <div>
                              <p className="font-medium">{t.description || t.category}</p>
                              <p className="text-xs text-zinc-500">{format(t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date), 'MMM dd, yyyy')}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className={`font-mono font-bold ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {t.type === 'income' ? '+' : '-'}₹{t.amount.toLocaleString()}
                            </div>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteTransaction(t.id);
                              }}
                              className="p-2 text-zinc-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                    {stats.currentMonthTransactions.length === 0 && (
                      <div className="py-12 text-center text-zinc-500 border-2 border-dashed border-white/5 rounded-3xl">
                        No transactions this month.
                      </div>
                    )}
                  </div>
                  {stats.currentMonthTransactions.length > 0 && (
                    <button 
                      onClick={() => setIsAllTransactionsModalOpen(true)}
                      className="w-full py-3 bg-zinc-900/50 border border-white/5 rounded-2xl text-sm text-zinc-400 hover:text-white hover:bg-zinc-900 transition-all flex items-center justify-center gap-2 group"
                    >
                      View All Transactions
                      <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  )}
                </div>

                {/* Quick Insights */}
                <div className="space-y-4">
                  <h3 className="text-xl font-bold">Spending Pulse</h3>
                  <div className="bg-zinc-900/40 border border-white/5 p-6 rounded-3xl h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.categoryData.slice(0, 4)}>
                        <XAxis dataKey="name" hide />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#18181b', border: 'none', borderRadius: '12px', fontSize: '12px' }}
                          itemStyle={{ color: '#fff' }}
                        />
                        <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                          {stats.categoryData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="p-4 bg-violet-500/10 border border-violet-500/20 rounded-2xl flex gap-3">
                    <Sparkles className="text-violet-400 shrink-0" size={20} />
                    <p className="text-xs text-violet-200/80 leading-relaxed">
                      SpendWise AI noticed you've spent 15% more on <strong>Food</strong> this week. Consider meal prepping to save ~₹3000!
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'analytics' && (
            <motion.div 
              key="analytics"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-zinc-900/40 border border-white/5 p-8 rounded-3xl">
                  <h3 className="text-xl font-bold mb-8">Category Breakdown</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <RePieChart>
                        <Pie
                          data={stats.categoryData}
                          innerRadius={80}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {stats.categoryData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#18181b', border: 'none', borderRadius: '12px' }}
                        />
                      </RePieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mt-8">
                    {stats.categoryData.map(c => (
                      <div key={c.name} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                        <span className="text-xs text-zinc-400">{c.name}</span>
                        <span className="text-xs font-bold ml-auto text-rose-500">₹{c.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-zinc-900/40 border border-white/5 p-8 rounded-3xl">
                  <h3 className="text-xl font-bold mb-8">Budget Status</h3>
                  <div className="space-y-6">
                    {CATEGORIES.slice(0, 5).map(cat => {
                      const spent = stats.categoryData.find(c => c.name === cat.name)?.value || 0;
                      const budget = budgets.find(b => b.category === cat.name)?.limit || 500;
                      const percent = Math.min((spent / budget) * 100, 100);
                      return (
                        <div key={cat.name} className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="text-zinc-400">{cat.name}</span>
                            <span className="font-mono"><span className="text-rose-500">₹{spent}</span> / ₹{budget}</span>
                          </div>
                          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${percent}%` }}
                              className={`h-full rounded-full ${percent > 90 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'features' && (
            <motion.div 
              key="features"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <div className="text-center space-y-4 max-w-2xl mx-auto">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-500 rounded-full text-xs font-bold uppercase tracking-widest">
                  <Sparkles size={14} />
                  Next-Gen Capabilities
                </div>
                <h2 className="text-4xl font-bold tracking-tight">AI Financial Assistant</h2>
                <p className="text-zinc-400">SpendWise isn't just a tracker; it's a smart financial companion that evolves with your habits.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[
                  { title: "Smart Receipt Scanning", desc: "Instantly extract data from receipts and invoices using Gemini Vision.", icon: Scan, color: "text-blue-400", bg: "bg-blue-400/10" },
                  { title: "Auto Categorization", desc: "AI automatically tags your transactions with 99% accuracy.", icon: Tag, color: "text-emerald-400", bg: "bg-emerald-400/10" },
                  { title: "Behavior Analysis", desc: "Understand the 'why' behind your spending with deep behavioral insights.", icon: Activity, color: "text-violet-400", bg: "bg-violet-400/10" },
                  { title: "Savings Suggestions", desc: "Personalized tips to cut costs and grow your wealth faster.", icon: Lightbulb, color: "text-yellow-400", bg: "bg-yellow-400/10" },
                  { title: "Subscription Tracking", desc: "Detect price hikes and unused subscriptions automatically.", icon: RefreshCw, color: "text-rose-400", bg: "bg-rose-400/10" },
                  { title: "Voice Logging", desc: "Log expenses hands-free with natural language voice commands.", icon: Mic, color: "text-orange-400", bg: "bg-orange-400/10" },
                  { title: "WhatsApp/SMS Logging", desc: "Text your expenses to SpendWise and let AI do the rest.", icon: MessageCircle, color: "text-green-400", bg: "bg-green-400/10" },
                  { title: "Predictive Forecasting", desc: "See your future bank balance based on current spending trends.", icon: LineChart, color: "text-cyan-400", bg: "bg-cyan-400/10" },
                  { title: "Budget Recommendations", desc: "AI-generated budgets tailored to your income and goals.", icon: Zap, color: "text-amber-400", bg: "bg-amber-400/10" },
                ].map((feature, i) => (
                  <motion.div 
                    key={feature.title}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="p-6 bg-zinc-900/40 border border-white/5 rounded-[32px] hover:bg-zinc-900/60 transition-all group"
                  >
                    <div className={`w-12 h-12 ${feature.bg} ${feature.color} rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                      <feature.icon size={24} />
                    </div>
                    <h3 className="font-bold mb-2">{feature.title}</h3>
                    <p className="text-sm text-zinc-500 leading-relaxed">{feature.desc}</p>
                  </motion.div>
                ))}
              </div>

              <div className="p-8 bg-gradient-to-br from-emerald-500/20 to-transparent border border-emerald-500/20 rounded-[40px] flex flex-col md:flex-row items-center gap-8">
                <div className="flex-1 space-y-4 text-center md:text-left">
                  <h3 className="text-2xl font-bold">Ready to level up?</h3>
                  <p className="text-zinc-400">Start chatting with SpendWise AI to experience these features today.</p>
                  <button 
                    onClick={() => setActiveTab('assistant')}
                    className="px-8 py-3 bg-emerald-500 text-black font-bold rounded-2xl hover:bg-emerald-400 transition-all"
                  >
                    Open AI Assistant
                  </button>
                </div>
                <div className="w-full md:w-1/3 aspect-square bg-zinc-900 rounded-3xl border border-white/10 flex items-center justify-center relative overflow-hidden">
                   <Sparkles className="text-emerald-500/20 absolute -top-4 -right-4" size={160} />
                   <div className="relative z-10 text-center space-y-2">
                      <div className="text-4xl font-bold text-emerald-500">98%</div>
                      <div className="text-xs text-zinc-500 uppercase tracking-widest">Accuracy Rate</div>
                   </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'accounts' && (
            <motion.div 
              key="accounts"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight">Bank Accounts</h2>
                  <p className="text-zinc-500">Manage your linked bank accounts and balances.</p>
                </div>
                <button 
                  onClick={() => setIsBankModalOpen(true)}
                  className="px-6 py-3 bg-white text-black font-bold rounded-2xl hover:bg-zinc-200 transition-all flex items-center gap-2"
                >
                  <PlusCircle size={20} />
                  Add Account
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {bankAccounts.map((account, i) => (
                  <motion.div 
                    key={account.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.1 }}
                    className="p-8 bg-zinc-900/40 border border-white/5 rounded-[40px] relative overflow-hidden group"
                  >
                    <div className="absolute -bottom-6 -right-6 opacity-5 group-hover:opacity-10 transition-opacity">
                      <Building2 size={160} />
                    </div>
                    <div className="flex justify-between items-start mb-12">
                      <div className="w-12 h-12 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center">
                        <Building2 size={24} />
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-zinc-500 uppercase tracking-widest">Balance</p>
                        <p className="text-2xl font-mono font-bold text-emerald-500">₹{account.balance.toLocaleString()}</p>
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-1">{account.bankName}</h3>
                      <div className="flex items-center gap-2 text-zinc-500">
                        <Fingerprint size={14} />
                        <p className="text-sm font-mono">•••• {account.accountNumber.slice(-4)}</p>
                      </div>
                    </div>
                  </motion.div>
                ))}
                {bankAccounts.length === 0 && (
                  <div className="md:col-span-2 py-20 text-center text-zinc-500 border-2 border-dashed border-white/5 rounded-[40px]">
                    <Building2 className="mx-auto mb-4 opacity-20" size={48} />
                    <p>No bank accounts linked yet.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'assistant' && (
            <motion.div 
              key="assistant"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="h-[calc(100vh-250px)] flex flex-col bg-zinc-900/40 border border-white/5 rounded-3xl overflow-hidden"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center text-black">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold">SpendWise AI</h3>
                    <p className="text-xs text-zinc-500">Always active • Financial Coach</p>
                  </div>
                </div>
                <button 
                  onClick={clearChatHistory}
                  className="p-2 text-zinc-500 hover:text-rose-500 transition-colors"
                  title="Clear History"
                >
                  <Trash2 size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {aiChat.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-40">
                    <MessageSquare size={48} />
                    <p className="max-w-xs">Ask me anything about your spending, savings, or financial goals.</p>
                  </div>
                )}
                {aiChat.map((msg, i) => (
                  <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] p-4 rounded-2xl ${msg.role === 'user' ? 'bg-emerald-500 text-black font-medium' : 'bg-zinc-800 text-zinc-100'}`}>
                      <div className="markdown-body">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.text}
                        </ReactMarkdown>
                      </div>
                    </div>
                    {msg.createdAt && (
                      <span className="text-[10px] text-zinc-500 mt-1 px-2">
                        {format(msg.createdAt instanceof Timestamp ? msg.createdAt.toDate() : new Date(), 'MMM dd, HH:mm')}
                      </span>
                    )}
                  </div>
                ))}
                {isAiLoading && (
                  <div className="flex justify-start">
                    <div className="bg-zinc-800 p-4 rounded-2xl flex gap-2">
                      <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1 }} className="w-2 h-2 bg-zinc-500 rounded-full" />
                      <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-2 h-2 bg-zinc-500 rounded-full" />
                      <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-2 h-2 bg-zinc-500 rounded-full" />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-white/5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    "How much did I spend this month?",
                    "What's my biggest expense category?",
                    "Can I afford a ₹5000 purchase?",
                    "Give me tips to save more"
                  ].map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => askAI(suggestion)}
                      className="text-[10px] px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-white/5 rounded-full text-zinc-400 hover:text-white transition-all"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <input 
                    type="text" 
                    value={aiMessage}
                    onChange={(e) => setAiMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && askAI()}
                    placeholder="Ask SpendWise AI..."
                    className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 pl-6 pr-14 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                  />
                  <button 
                    onClick={() => askAI()}
                    disabled={isAiLoading}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-emerald-500 text-black rounded-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
                  >
                    <Send size={20} />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Add Transaction Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-white/10 rounded-[32px] p-8 shadow-2xl"
            >
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="absolute top-6 right-6 text-zinc-500 hover:text-white"
              >
                <X size={24} />
              </button>
              
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold">New Transaction</h2>
                <div className="flex gap-2">
                  <label className="cursor-pointer p-2 bg-violet-500/10 text-violet-400 rounded-xl hover:bg-violet-500/20 transition-all flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
                    {isScanning ? (
                      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                        <RefreshCw size={16} />
                      </motion.div>
                    ) : (
                      <Scan size={16} />
                    )}
                    {isScanning ? 'Scanning...' : 'Scan Receipt'}
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleReceiptScan} 
                      className="hidden" 
                      disabled={isScanning}
                    />
                  </label>
                </div>
              </div>
              
              <form onSubmit={handleAddTransaction} className="space-y-6">
                {formError && (
                  <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400 text-xs flex items-center gap-2">
                    <Activity size={14} />
                    {formError}
                  </div>
                )}
                <div className="flex p-1 bg-zinc-800 rounded-2xl">
                  <button 
                    type="button"
                    onClick={() => setModalType('expense')}
                    className={`flex-1 py-2 text-center rounded-xl transition-all ${modalType === 'expense' ? 'bg-zinc-700 text-white' : 'text-zinc-500'}`}
                  >
                    Expense
                  </button>
                  <button 
                    type="button"
                    onClick={() => setModalType('income')}
                    className={`flex-1 py-2 text-center rounded-xl transition-all ${modalType === 'income' ? 'bg-zinc-700 text-white' : 'text-zinc-500'}`}
                  >
                    Income
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Amount</label>
                  <div className="relative">
                    <span className="absolute left-6 top-1/2 -translate-y-1/2 text-zinc-500 font-mono">₹</span>
                    <input 
                      required 
                      name="amount"
                      type="number" 
                      step="0.01"
                      placeholder="0.00"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 pl-12 pr-6 text-2xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {modalType === 'expense' && (
                    <div className="space-y-2">
                      <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Category</label>
                      <select 
                        name="category" 
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 px-4 focus:outline-none"
                      >
                        {CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className={`space-y-2 ${modalType === 'income' ? 'col-span-2' : ''}`}>
                    <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Date</label>
                    <input 
                      required 
                      name="date"
                      type="date" 
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 px-4 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Description</label>
                  <input 
                    name="description"
                    type="text" 
                    placeholder="What was this for?"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 px-6 focus:outline-none"
                  />
                </div>

                <button 
                  type="submit"
                  disabled={isScanning}
                  className="w-full py-4 bg-emerald-500 text-black font-bold rounded-2xl hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                >
                  {isScanning ? 'Processing Receipt...' : 'Save Transaction'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Bank Account Modal */}
      <AnimatePresence>
        {isBankModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBankModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-white/10 rounded-[32px] p-8 shadow-2xl"
            >
              <button 
                onClick={() => setIsBankModalOpen(false)}
                className="absolute top-6 right-6 text-zinc-500 hover:text-white"
              >
                <X size={24} />
              </button>
              
              <h2 className="text-2xl font-bold mb-8">Link Bank Account</h2>
              
              <form onSubmit={handleAddBankAccount} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Bank Name</label>
                  <input 
                    required 
                    name="bankName"
                    type="text" 
                    placeholder="e.g. Axis Bank"
                    className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 px-6 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Account Number</label>
                  <input 
                    required 
                    name="accountNumber"
                    type="text" 
                    placeholder="Last 4 digits or full number"
                    className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 px-6 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Current Balance</label>
                  <div className="relative">
                    <span className="absolute left-6 top-1/2 -translate-y-1/2 text-zinc-500 font-mono">₹</span>
                    <input 
                      required 
                      name="balance"
                      type="number" 
                      step="0.01"
                      placeholder="0.00"
                      className="w-full bg-zinc-800 border border-white/5 rounded-2xl py-4 pl-12 pr-6 text-2xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full py-4 bg-white text-black font-bold rounded-2xl hover:bg-zinc-200 transition-all shadow-lg"
                >
                  Link Account
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {isGoalModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsGoalModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-white/10 rounded-[32px] p-8 shadow-2xl"
            >
              <button 
                onClick={() => setIsGoalModalOpen(false)}
                className="absolute top-6 right-6 text-zinc-500 hover:text-white"
              >
                <X size={24} />
              </button>
              
              <h2 className="text-2xl font-bold mb-8">Set Savings Goal</h2>
              
              <div className="space-y-8">
                <div className="space-y-4">
                  <div className="flex justify-between items-end">
                    <label className="text-xs text-zinc-500 uppercase tracking-widest ml-1">Monthly Savings Goal</label>
                    <span className="text-3xl font-mono font-bold text-emerald-500">{savingsGoal}%</span>
                  </div>
                  <input 
                    type="range"
                    min="0"
                    max="100"
                    value={savingsGoal}
                    onChange={(e) => setSavingsGoal(parseInt(e.target.value))}
                    className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] text-zinc-500 uppercase tracking-widest">
                    <span>Spend Everything</span>
                    <span>Save Everything</span>
                  </div>
                </div>

                <div className="p-6 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Sparkles size={16} />
                    <span className="text-xs font-bold uppercase tracking-wider">AI Projection</span>
                  </div>
                  <p className="text-sm text-emerald-200/80 leading-relaxed">
                    With a <strong className="text-emerald-400">{savingsGoal}%</strong> goal, you'll aim to save <strong className="text-emerald-400">₹{(stats.balance * (savingsGoal / 100)).toLocaleString()}</strong> this month.
                  </p>
                  <p className="text-xs text-zinc-500">
                    Your "Safe to Spend" amount will be adjusted to <strong className="text-zinc-300">₹{(stats.balance * (1 - savingsGoal / 100)).toLocaleString()}</strong>.
                  </p>
                </div>

                <button 
                  onClick={() => setIsGoalModalOpen(false)}
                  className="w-full py-4 bg-white text-black font-bold rounded-2xl hover:bg-zinc-200 transition-all shadow-lg"
                >
                  Apply Goal
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {isAllTransactionsModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAllTransactionsModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-2xl bg-zinc-900 border border-white/10 rounded-[32px] p-8 shadow-2xl flex flex-col max-h-[80vh]"
            >
              <button 
                onClick={() => setIsAllTransactionsModalOpen(false)}
                className="absolute top-6 right-6 text-zinc-500 hover:text-white"
              >
                <X size={24} />
              </button>
              
              <div className="mb-8">
                <h2 className="text-2xl font-bold">All Transactions</h2>
                <p className="text-zinc-500 text-sm">Full history of your spending and income</p>
              </div>
              
              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-3">
                {transactions.map((t) => {
                  const CatIcon = ICON_MAP[CATEGORIES.find(c => c.name === t.category)?.icon || 'MoreHorizontal'];
                  return (
                    <div 
                      key={t.id} 
                      className="flex items-center justify-between p-4 bg-zinc-800/50 border border-white/5 rounded-2xl group"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-zinc-700 flex items-center justify-center text-zinc-400">
                          <CatIcon size={18} />
                        </div>
                        <div>
                          <p className="font-medium text-sm">{t.description || t.category}</p>
                          <p className="text-[10px] text-zinc-500">{format(t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date), 'MMM dd, yyyy')}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className={`font-mono font-bold text-sm ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {t.type === 'income' ? '+' : '-'}₹{t.amount.toLocaleString()}
                        </div>
                        <button 
                          onClick={() => deleteTransaction(t.id)}
                          className="p-2 text-zinc-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
