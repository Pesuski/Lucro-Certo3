/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Calculator, 
  History, 
  TrendingUp, 
  TrendingDown, 
  AlertCircle, 
  CheckCircle2, 
  Plus, 
  Wallet, 
  Briefcase, 
  Target, 
  Users, 
  ListTodo,
  ChevronRight,
  ChevronLeft,
  BarChart3,
  Calendar as CalendarIcon,
  Trash2,
  DollarSign,
  Percent,
  ArrowLeftRight,
  Sun,
  Moon,
  RefreshCw,
  Settings,
  Clock,
  Bell,
  BellRing,
  Music,
  Upload,
  Quote
} from 'lucide-react';
import { format, startOfDay, startOfWeek, startOfMonth, isSameDay, isSameWeek, isSameMonth, parseISO, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

import { playSound } from '@/lib/sounds';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';

import { AIAssistant } from './components/AIAssistant';
import { CashFlow } from './components/CashFlow';
import { useLocalStorage } from './hooks/useLocalStorage';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  collection, 
  query, 
  where, 
  orderBy,
  OperationType,
  handleFirestoreError
} from './lib/firebase';
import { ENTREPRENEUR_QUOTES, Quote as QuoteData } from './constants/quotes';
import { AppData, Transaction, Debt, Task, TransactionType, AccountType, RoutineAlarm } from './types';
import { cn } from './lib/utils';
// Dynamic imports used in PDF generation

const INITIAL_DATA: AppData = {
  transactions: [],
  debts: [],
  tasks: [
    { id: '1', text: 'Conferir caixa', completed: false },
    { id: '2', text: 'Pagar contas do dia', completed: false },
    { id: '3', text: 'Atualizar estoque', completed: false },
  ],
  monthlyGoal: 5000,
  dailyGoal: 200,
  hasSeenTutorial: false,
  growthSimulation: {
    profitPerSale: 0,
    salesPerDay: 0,
  },
  checklistResetTime: '00:00',
  lastResetDate: '',
  alarms: [],
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [localData, setLocalData] = useLocalStorage<AppData>('lucro_certo_data', INITIAL_DATA);
  const [data, setData] = useState<AppData>(INITIAL_DATA);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isQuickActionOpen, setIsQuickActionOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [currentTool, setCurrentTool] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncPrompt, setShowSyncPrompt] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    id: string;
    type: 'transaction' | 'debt' | 'task' | null;
    title: string;
  }>({
    isOpen: false,
    id: '',
    type: null,
    title: ''
  });

  // Theme effect
  React.useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, 
      (currentUser) => {
        setUser(currentUser);
        setIsAuthReady(true);
      },
      (error) => {
        console.error("Auth Error:", error);
        setIsAuthReady(true);
      }
    );

    // Fallback if auth takes too long (e.g. 5 seconds)
    const timeout = setTimeout(() => {
      setIsAuthReady(true);
    }, 5000);

    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  // Sync with Firestore or LocalStorage
  React.useEffect(() => {
    if (!isAuthReady) return;

    if (!user) {
      setData(localData);
      return;
    }

    // Listen to user settings
    const userDocRef = doc(db, 'users', user.uid);
    const unsubUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const userData = docSnap.data();
        setData(prev => ({
          ...prev,
          monthlyGoal: userData.monthlyGoal ?? prev.monthlyGoal,
          dailyGoal: userData.dailyGoal ?? prev.dailyGoal,
          hasSeenTutorial: userData.hasSeenTutorial ?? prev.hasSeenTutorial,
          growthSimulation: userData.growthSimulation ?? prev.growthSimulation,
          checklistResetTime: userData.checklistResetTime ?? prev.checklistResetTime,
          lastResetDate: userData.lastResetDate ?? prev.lastResetDate,
        }));

        // Check if we should prompt for sync
        const hasLocalData = localData.transactions.length > 0 || localData.debts.length > 0;
        if (hasLocalData && !userData.hasSyncedLocalData) {
          setShowSyncPrompt(true);
        }
      } else {
        // Initialize user doc
        setDoc(userDocRef, {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          monthlyGoal: INITIAL_DATA.monthlyGoal,
          dailyGoal: INITIAL_DATA.dailyGoal,
          hasSeenTutorial: false,
          growthSimulation: INITIAL_DATA.growthSimulation
        }).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}`));
      }
    }, (e) => handleFirestoreError(e, OperationType.GET, `users/${user.uid}`));

    // Listen to transactions
    const qTransactions = query(collection(db, 'transactions'), where('userId', '==', user.uid), orderBy('date', 'desc'));
    const unsubTransactions = onSnapshot(qTransactions, (snapshot) => {
      const transactions = snapshot.docs.map(doc => doc.data() as Transaction);
      setData(prev => ({ ...prev, transactions }));
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'transactions'));

    // Listen to debts
    const qDebts = query(collection(db, 'debts'), where('userId', '==', user.uid), orderBy('dueDate', 'desc'));
    const unsubDebts = onSnapshot(qDebts, (snapshot) => {
      const debts = snapshot.docs.map(doc => doc.data() as Debt);
      setData(prev => ({ ...prev, debts }));
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'debts'));

    // Listen to tasks
    const qTasks = query(collection(db, 'tasks'), where('userId', '==', user.uid));
    const unsubTasks = onSnapshot(qTasks, (snapshot) => {
      const tasks = snapshot.docs.map(doc => doc.data() as Task);
      setData(prev => ({ ...prev, tasks }));
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'tasks'));

    // Listen to alarms
    const qAlarms = query(collection(db, 'alarms'), where('userId', '==', user.uid));
    const unsubAlarms = onSnapshot(qAlarms, (snapshot) => {
      const alarms = snapshot.docs.map(doc => doc.data() as RoutineAlarm);
      setData(prev => ({ ...prev, alarms }));
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'alarms'));

    return () => {
      unsubUser();
      unsubTransactions();
      unsubDebts();
      unsubTasks();
      unsubAlarms();
    };
  }, [user, isAuthReady]);

  // Update Data Helper (Handles both Local and Remote)
  const updateData = async (updater: (prev: AppData) => AppData) => {
    const newData = updater(data);
    
    if (!user) {
      setLocalData(newData);
      setData(newData);
      return;
    }

    // If user is logged in, we rely on onSnapshot for state updates, 
    // but we need to trigger the writes here for the specific changes.
    // This is a bit simplified; in a real app we'd target specific fields.
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success('Login realizado com sucesso!');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao fazer login');
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setShowSyncPrompt(false);
      toast.success('Sessão encerrada');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao sair');
    }
  };

  const syncLocalData = async () => {
    if (!user) return;
    setIsSyncing(true);
    try {
      const batch: Promise<any>[] = [];
      
      // Sync transactions
      localData.transactions.forEach(t => {
        const newT = { ...t, userId: user.uid };
        batch.push(setDoc(doc(db, 'transactions', t.id), newT));
      });

      // Sync debts
      localData.debts.forEach(d => {
        const newD = { ...d, userId: user.uid };
        batch.push(setDoc(doc(db, 'debts', d.id), newD));
      });

      // Sync tasks
      localData.tasks.forEach(t => {
        const newT = { ...t, userId: user.uid };
        batch.push(setDoc(doc(db, 'tasks', t.id), newT));
      });

      // Update user doc to mark sync as done
      batch.push(setDoc(doc(db, 'users', user.uid), { 
        hasSyncedLocalData: true 
      }, { merge: true }));

      await Promise.all(batch);
      
      // Clear local data after successful sync
      setLocalData(INITIAL_DATA);
      setShowSyncPrompt(false);
      toast.success('Dados sincronizados com sucesso!');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao sincronizar dados');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirm.type || !deleteConfirm.id) return;
    
    if (deleteConfirm.type === 'transaction') {
      deleteTransaction(deleteConfirm.id);
    } else if (deleteConfirm.type === 'debt') {
      deleteDebt(deleteConfirm.id);
    } else if (deleteConfirm.type === 'task') {
      deleteTask(deleteConfirm.id);
    }
    
    setDeleteConfirm({ isOpen: false, id: '', type: null, title: '' });
  };

  // Ensure data has all required fields (migration for existing users)
  React.useEffect(() => {
    const needsMigration = !data.growthSimulation || 
                          data.hasSeenTutorial === undefined || 
                          !data.tasks || 
                          data.tasks.length === 0 && INITIAL_DATA.tasks.length > 0;

    if (needsMigration) {
      const migrated = {
        ...INITIAL_DATA,
        ...data,
        tasks: data.tasks?.length > 0 ? data.tasks : INITIAL_DATA.tasks,
        growthSimulation: data.growthSimulation || INITIAL_DATA.growthSimulation,
        hasSeenTutorial: data.hasSeenTutorial ?? INITIAL_DATA.hasSeenTutorial,
      };
      
      if (!user) {
        setLocalData(migrated);
      }
      setData(migrated);
    }
  }, [data, user]);
  
  // State for forms
  const [isAddingTransaction, setIsAddingTransaction] = useState(false);
  const [isAddingDebt, setIsAddingDebt] = useState(false);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [isManagingChecklist, setIsManagingChecklist] = useState(false);
  const [isManagingAlarms, setIsManagingAlarms] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<RoutineAlarm | null>(null);
  const [activeQuote, setActiveQuote] = useState<QuoteData | null>(null);
  const [newAlarmTime, setNewAlarmTime] = useState('08:00');
  const [newAlarmLabel, setNewAlarmLabel] = useState('');
  const [newAlarmSound, setNewAlarmSound] = useState<RoutineAlarm['soundType']>('default');
  const [newAlarmCustomUrl, setNewAlarmCustomUrl] = useState<string | undefined>(undefined);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const currentOscillatorRef = React.useRef<OscillatorNode | null>(null);
  const customAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const lastTriggeredAlarmRef = React.useRef<string | null>(null);
  const [timeUntilReset, setTimeUntilReset] = useState<{ label: string, color: string } | null>(null);

  useEffect(() => {
    const updateCountdown = () => {
      if (!data.checklistResetTime) {
        setTimeUntilReset(null);
        return;
      }

      const now = new Date();
      const [resetHour, resetMinute] = data.checklistResetTime.split(':').map(Number);
      
      let resetTime = new Date(now);
      resetTime.setHours(resetHour, resetMinute, 0, 0);

      // If reset time for today has passed, the next reset is tomorrow
      if (now >= resetTime) {
        // However, if we are in the same minute as resetTime, we might be resetting.
        // But for the countdown, if now > resetTime, we point to the next day's reset.
        if (now.getTime() - resetTime.getTime() > 60000) {
           resetTime.setDate(resetTime.getDate() + 1);
        } else if (now.getTime() > resetTime.getTime()) {
           // Small buffer to avoid jumping to 24h immediately while the reset effect might be running
           resetTime.setDate(resetTime.getDate() + 1);
        }
      }

      const diffMs = resetTime.getTime() - now.getTime();
      const totalDayMs = 24 * 60 * 60 * 1000;
      const percentage = (diffMs / totalDayMs) * 100;

      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

      const timeLabel = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
      
      let colorClass = 'text-accent-green';
      if (percentage < 25) {
        colorClass = 'text-accent-red';
      } else if (percentage < 50) {
        colorClass = 'text-amber-500';
      }

      setTimeUntilReset({ label: timeLabel, color: colorClass });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [data.checklistResetTime]);

  useEffect(() => {
    const checkReset = () => {
      if (!data.checklistResetTime) return;
      
      const now = new Date();
      const todayStr = format(now, 'yyyy-MM-dd');
      
      // If already reset today, skip
      if (data.lastResetDate === todayStr) return;

      const [resetHour, resetMinute] = data.checklistResetTime.split(':').map(Number);
      const resetTimeToday = new Date(now);
      resetTimeToday.setHours(resetHour, resetMinute, 0, 0);

      if (now >= resetTimeToday) {
        if (user) {
          import('firebase/firestore').then(({ updateDoc }) => {
            updateDoc(doc(db, 'users', user.uid), { lastResetDate: todayStr }).catch(e => handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`));
          });
          // Note: tasks reset will be handled by their individual documents if we wanted to be thorough,
          // but here we are resetting them in bulk which might be tricky if they are in a collection.
          // For now, let's keep the local update which triggers the UI.
          // In a real multi-user app, we'd need a server-side job or a bulk update.
        }
        setData(prev => ({
          ...prev,
          tasks: prev.tasks.map(t => ({ ...t, completed: false })),
          lastResetDate: todayStr
        }));
      }
    };

    checkReset();
    const interval = setInterval(checkReset, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [data.checklistResetTime, data.lastResetDate]);

  // Alarm sound logic
  const stopAlarmSound = () => {
    if (currentOscillatorRef.current) {
      currentOscillatorRef.current.stop();
      currentOscillatorRef.current = null;
    }
    if (customAudioRef.current) {
      customAudioRef.current.pause();
      customAudioRef.current.currentTime = 0;
      customAudioRef.current = null;
    }
  };

  const playAlarmSound = (alarm: RoutineAlarm) => {
    stopAlarmSound();

    if (alarm.soundType === 'custom' && alarm.customSoundUrl) {
      const audio = new Audio(alarm.customSoundUrl);
      audio.loop = true;
      audio.play().catch(console.error);
      customAudioRef.current = audio;
      return;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    // Different sound patterns
    switch (alarm.soundType) {
      case 'fast':
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        break;
      case 'gentle':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        break;
      case 'digital':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        break;
      default:
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(550, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
    }

    osc.start();
    currentOscillatorRef.current = osc;
  };

  // Alarm system check
  useEffect(() => {
    const checkAlarms = () => {
      if (!data.alarms || data.alarms.length === 0) return;

      const now = new Date();
      const currentTime = format(now, 'HH:mm');
      
      const triggeredAlarm = data.alarms.find(alarm => 
        alarm.enabled && alarm.time === currentTime
      );

      const triggerKey = triggeredAlarm ? `${triggeredAlarm.id}-${currentTime}` : null;

      if (triggeredAlarm && lastTriggeredAlarmRef.current !== triggerKey) {
        lastTriggeredAlarmRef.current = triggerKey;
        setActiveAlarm(triggeredAlarm);
        // Select random quote
        const randomIndex = Math.floor(Math.random() * ENTREPRENEUR_QUOTES.length);
        setActiveQuote(ENTREPRENEUR_QUOTES[randomIndex]);
        playAlarmSound(triggeredAlarm);
      }
    };

    const interval = setInterval(checkAlarms, 1000); // Check every second
    return () => clearInterval(interval);
  }, [data.alarms, activeAlarm]);
  const [newTaskText, setNewTaskText] = useState('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterAccount, setFilterAccount] = useState<'all' | 'business' | 'personal'>('all');
  const [newTransaction, setNewTransaction] = useState<Partial<Transaction>>({
    type: 'income',
    account: 'business',
    date: new Date().toISOString().split('T')[0],
    category: 'Venda',
  });

  const [newDebt, setNewDebt] = useState<Partial<Debt>>({
    type: 'to_receive',
    dueDate: new Date().toISOString().split('T')[0],
  });

  // Calculations
  const stats = useMemo(() => {
    const now = new Date();
    const transactions = data.transactions;

    const calculateTotal = (list: Transaction[]) => list.reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
    const calculateIncome = (list: Transaction[]) => list.reduce((acc, t) => acc + (t.type === 'income' ? t.amount : 0), 0);
    const calculateExpense = (list: Transaction[]) => list.reduce((acc, t) => acc + (t.type === 'expense' ? t.amount : 0), 0);

    const businessTransactions = transactions.filter(t => t.account === 'business');
    const personalTransactions = transactions.filter(t => t.account === 'personal');

    const daily = businessTransactions.filter(t => isSameDay(parseISO(t.date), now));
    const weekly = businessTransactions.filter(t => isSameWeek(parseISO(t.date), now));
    const monthly = businessTransactions.filter(t => isSameMonth(parseISO(t.date), now));

    const lastMonth = businessTransactions.filter(t => isSameMonth(parseISO(t.date), subMonths(now, 1)));
    const lastMonthProfit: number = Number(calculateTotal(lastMonth));
    const currentMonthProfit: number = Number(calculateTotal(monthly));
    const profitTrend: number = lastMonthProfit === 0 ? 0 : (((currentMonthProfit as any) - (lastMonthProfit as any)) / Math.abs(lastMonthProfit as any)) * 100;

    // Category analysis
    const categoryStats = businessTransactions.reduce((acc, t) => {
      if (t.type === 'income') {
        acc[t.category] = (acc[t.category] || 0) + t.amount;
      }
      return acc;
    }, {} as Record<string, number>);

    const topCategories = Object.entries(categoryStats)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .slice(0, 3);

    const totalIncome = calculateIncome(businessTransactions);

    const toPay = (data.debts || []).filter(d => d.type === 'to_pay' && !d.paid).reduce((acc, d) => acc + (Number(d.amount) || 0), 0);
    const toReceive = (data.debts || []).filter(d => d.type === 'to_receive' && !d.paid).reduce((acc, d) => acc + (Number(d.amount) || 0), 0);

    return {
      totalBalance: calculateTotal(transactions),
      businessBalance: calculateTotal(businessTransactions),
      personalBalance: calculateTotal(personalTransactions),
      dailyProfit: calculateTotal(daily),
      weeklyProfit: calculateTotal(weekly),
      monthlyProfit: calculateTotal(monthly),
      monthlyRevenue: calculateIncome(monthly),
      monthlyExpenses: calculateExpense(monthly),
      dailyRevenue: calculateIncome(daily),
      profitTrend,
      hasLastMonthData: lastMonth.length > 0,
      isProfit: calculateTotal(monthly) >= 0,
      toPay,
      toReceive,
      topCategories: topCategories.map(([name, value]) => ({
        name,
        value,
        percentage: Number(totalIncome) > 0 ? (Number(value) / Number(totalIncome)) * 100 : 0
      }))
    };
  }, [data.transactions, data.debts]);

  const alerts = useMemo(() => {
    const list = [];
    if (stats.monthlyExpenses > stats.monthlyRevenue) {
      list.push({ type: 'error', message: 'Você está gastando mais do que ganha este mês!' });
    }
    if (stats.hasLastMonthData && stats.profitTrend < 0 && Math.abs(stats.profitTrend) > 10) {
      list.push({ type: 'warning', message: `Seu lucro caiu ${Math.abs(stats.profitTrend).toFixed(1)}% em relação ao mês passado.` });
    }
    if (stats.monthlyRevenue >= data.monthlyGoal) {
      list.push({ type: 'success', message: 'Parabéns! Você atingiu sua meta mensal!' });
    }
    return list;
  }, [stats, data.monthlyGoal]);

  const uniqueCategories = useMemo(() => {
    const categories = new Set(data.transactions.map(t => t.category));
    return Array.from(categories).sort();
  }, [data.transactions]);

  // Notifications for Goals
  useEffect(() => {
    if (!data.monthlyGoal || !data.dailyGoal) return;

    const monthlyProgress = stats.monthlyRevenue / data.monthlyGoal;
    const dailyProgress = stats.dailyRevenue / data.dailyGoal;

    // Daily Goal Toasts
    if (stats.dailyRevenue >= data.dailyGoal && data.dailyGoal > 0) {
      playSound('celebration');
      toast.success('Meta diária batida!', {
        description: `Parabéns! Você alcançou sua meta de R$ ${data.dailyGoal.toLocaleString('pt-BR')} hoje.`,
        id: 'daily-goal-reached'
      });
    } else if (dailyProgress >= 0.8 && dailyProgress < 1 && data.dailyGoal > 0) {
      toast.info('Quase lá!', {
        description: `Você atingiu 80% da sua meta diária! Faltam apenas R$ ${(data.dailyGoal - stats.dailyRevenue).toLocaleString('pt-BR')}.`,
        id: 'daily-goal-near'
      });
    }

    // Monthly Goal Toasts
    if (stats.monthlyRevenue >= data.monthlyGoal && data.monthlyGoal > 0) {
      playSound('celebration');
      toast.success('Meta mensal atingida! 🚀', {
        description: `Incrível! Você bateu sua meta de faturamento de R$ ${data.monthlyGoal.toLocaleString('pt-BR')}.`,
        id: 'monthly-goal-reached'
      });
    } else if (monthlyProgress >= 0.8 && monthlyProgress < 1 && data.monthlyGoal > 0) {
      toast.info('Meta mensal se aproximando!', {
        description: `Você já alcançou 80% da sua meta mensal. Falta pouco para bater os R$ ${data.monthlyGoal.toLocaleString('pt-BR')}!`,
        id: 'monthly-goal-near'
      });
    }
  }, [stats.monthlyRevenue, stats.dailyRevenue, data.monthlyGoal, data.dailyGoal]);

  const filteredTransactions = useMemo(() => {
    return data.transactions.filter(t => {
      const matchesDate = !filterDate || t.date === filterDate;
      const matchesType = filterType === 'all' || t.type === filterType;
      const matchesCategory = filterCategory === 'all' || t.category === filterCategory;
      const matchesAccount = filterAccount === 'all' || t.account === filterAccount;
      return matchesDate && matchesType && matchesCategory && matchesAccount;
    });
  }, [data.transactions, filterDate, filterType, filterCategory, filterAccount]);

  const handleAddTransaction = async () => {
    if (!newTransaction.amount || !newTransaction.description) {
      playSound('error');
      toast.error('Preencha o valor e a descrição');
      return;
    }

    const transaction: Transaction = {
      id: crypto.randomUUID(),
      userId: user?.uid || 'local',
      type: newTransaction.type as TransactionType,
      amount: Number(newTransaction.amount),
      description: newTransaction.description as string,
      date: newTransaction.date as string,
      category: newTransaction.category as string,
      account: newTransaction.account as AccountType,
    };

    if (user) {
      try {
        await setDoc(doc(db, 'transactions', transaction.id), transaction);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `transactions/${transaction.id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        transactions: [transaction, ...prev.transactions]
      }));
      setLocalData(prev => ({
        ...prev,
        transactions: [transaction, ...prev.transactions]
      }));
    }

    setIsAddingTransaction(false);
    playSound('cash');
    setNewTransaction({
      type: 'income',
      account: 'business',
      date: new Date().toISOString().split('T')[0],
      category: 'Venda',
    });
    toast.success('Lançamento registrado!');
  };

  const deleteTransaction = async (id: string) => {
    if (user) {
      try {
        const { deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, 'transactions', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `transactions/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        transactions: prev.transactions.filter(t => t.id !== id)
      }));
      setLocalData(prev => ({
        ...prev,
        transactions: prev.transactions.filter(t => t.id !== id)
      }));
    }
    playSound('delete');
    toast.success('Lançamento removido');
  };

  const handleAddDebt = async () => {
    if (!newDebt.amount || !newDebt.person) {
      playSound('error');
      toast.error('Preencha o valor e o nome');
      return;
    }

    const debt: Debt = {
      id: crypto.randomUUID(),
      userId: user?.uid || 'local',
      type: newDebt.type as 'to_pay' | 'to_receive',
      person: newDebt.person as string,
      amount: Number(newDebt.amount),
      description: newDebt.description || '',
      dueDate: newDebt.dueDate as string,
      paid: false,
    };

    if (user) {
      try {
        await setDoc(doc(db, 'debts', debt.id), debt);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `debts/${debt.id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        debts: [debt, ...prev.debts]
      }));
      setLocalData(prev => ({
        ...prev,
        debts: [debt, ...prev.debts]
      }));
    }

    setIsAddingDebt(false);
    playSound('success');
    setNewDebt({
      type: 'to_receive',
      dueDate: new Date().toISOString().split('T')[0],
    });
    toast.success('Dívida registrada!');
  };

  const toggleDebtPaid = async (id: string) => {
    if (user) {
      try {
        const { updateDoc } = await import('firebase/firestore');
        const debt = data.debts.find(d => d.id === id);
        if (debt) {
          await updateDoc(doc(db, 'debts', id), { paid: !debt.paid });
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `debts/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        debts: prev.debts.map(d => d.id === id ? { ...d, paid: !d.paid } : d)
      }));
      setLocalData(prev => ({
        ...prev,
        debts: prev.debts.map(d => d.id === id ? { ...d, paid: !d.paid } : d)
      }));
    }
    playSound('click');
    playSound('switch');
    toast.success('Status atualizado');
  };

  const handleAddTask = async () => {
    if (!newTaskText.trim()) {
      playSound('error');
      toast.error('Digite o texto da tarefa');
      return;
    }

    const task: Task = {
      id: crypto.randomUUID(),
      userId: user?.uid || 'local',
      text: newTaskText,
      completed: false,
    };

    if (user) {
      try {
        await setDoc(doc(db, 'tasks', task.id), task);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `tasks/${task.id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        tasks: [...prev.tasks, task]
      }));
      setLocalData(prev => ({
        ...prev,
        tasks: [...prev.tasks, task]
      }));
    }

    setNewTaskText('');
    setIsAddingTask(false);
    playSound('success');
    toast.success('Tarefa adicionada!');
  };

  const deleteTask = async (id: string) => {
    if (user) {
      try {
        const { deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, 'tasks', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `tasks/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        tasks: prev.tasks.filter(t => t.id !== id)
      }));
      setLocalData(prev => ({
        ...prev,
        tasks: prev.tasks.filter(t => t.id !== id)
      }));
    }
    toast.success('Tarefa removida');
  };

  const handleAddAlarm = async () => {
    if (!newAlarmTime) {
      toast.error('Escolha um horário');
      return;
    }

    const alarm: RoutineAlarm = {
      id: crypto.randomUUID(),
      label: newAlarmLabel || 'Alarme',
      time: newAlarmTime,
      enabled: true,
      soundType: newAlarmSound,
      customSoundUrl: newAlarmCustomUrl || null,
    };

    if (user) {
      try {
        await setDoc(doc(db, 'alarms', alarm.id), {
          ...alarm,
          userId: user.uid
        });
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `alarms/${alarm.id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        alarms: [...(prev.alarms || []), alarm]
      }));
      setLocalData(prev => ({
        ...prev,
        alarms: [...(prev.alarms || []), alarm]
      }));
    }

    setNewAlarmLabel('');
    setNewAlarmCustomUrl(undefined);
    playSound('success');
    toast.success('Alarme configurado!');
  };

  const deleteAlarm = async (id: string) => {
    if (user) {
      try {
        const { deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, 'alarms', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `alarms/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        alarms: (prev.alarms || []).filter(a => a.id !== id)
      }));
      setLocalData(prev => ({
        ...prev,
        alarms: (prev.alarms || []).filter(a => a.id !== id)
      }));
    }
    toast.success('Alarme removido');
  };

  const toggleAlarm = async (id: string) => {
    const alarm = (data.alarms || []).find(a => a.id === id);
    if (!alarm) return;

    if (user) {
      try {
        const { updateDoc } = await import('firebase/firestore');
        await updateDoc(doc(db, 'alarms', id), { enabled: !alarm.enabled });
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `alarms/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        alarms: (prev.alarms || []).map(a => a.id === id ? { ...a, enabled: !a.enabled } : a)
      }));
      setLocalData(prev => ({
        ...prev,
        alarms: (prev.alarms || []).map(a => a.id === id ? { ...a, enabled: !a.enabled } : a)
      }));
    }
    playSound('click');
  };

  const deleteDebt = async (id: string) => {
    if (user) {
      try {
        const { deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, 'debts', id));
      } catch (e) {
        playSound('error');
        handleFirestoreError(e, OperationType.DELETE, `debts/${id}`);
      }
    } else {
      setData(prev => ({
        ...prev,
        debts: prev.debts.filter(d => d.id !== id)
      }));
      setLocalData(prev => ({
        ...prev,
        debts: prev.debts.filter(d => d.id !== id)
      }));
    }
    playSound('delete');
    toast.success('Dívida removida');
  };

  const tutorialSteps = [
    {
      title: "Bem-vindo ao Lucro Certo!",
      description: "Sua nova ferramenta para gerir as finanças do seu negócio de forma profissional e simples.",
      icon: <LayoutDashboard className="w-16 h-16 text-accent-green" />,
      tab: 'dashboard'
    },
    {
      title: "Painel de Controle",
      description: "No 'Início', você acompanha seus saldos, tarefas do dia e o lucro consolidado de forma visual.",
      icon: <TrendingUp className="w-16 h-16 text-accent-green" />,
      tab: 'dashboard'
    },
    {
      title: "Gestão de Saldos",
      description: "Em 'Saldos', registre entradas e saídas. Use filtros por categoria e tipo para organizar seu extrato.",
      icon: <History className="w-16 h-16 text-accent-green" />,
      tab: 'transactions'
    },
    {
      title: "Análise e Relatórios",
      description: "Veja seu fluxo de caixa detalhado e gere PDFs profissionais para acompanhar o crescimento do seu negócio.",
      icon: <BarChart3 className="w-16 h-16 text-accent-green" />,
      tab: 'reports'
    },
    {
      title: "Metas e Ferramentas",
      description: "Defina objetivos de ganho, controle dívidas e use o simulador para projetar seu faturamento futuro.",
      icon: <Target className="w-16 h-16 text-accent-green" />,
      tab: 'goals'
    },
    {
      title: "Tudo Pronto!",
      description: "O Lucro Certo é privado e seguro. Seus dados são salvos localmente e você tem total controle.",
      icon: <CheckCircle2 className="w-16 h-16 text-accent-green" />,
      tab: 'dashboard'
    }
  ];

  const finishTutorial = () => {
    setData(prev => ({ ...prev, hasSeenTutorial: true }));
  };

  const tabs = ['dashboard', 'transactions', 'reports', 'goals'];
  
  const handleSwipe = (direction: 'left' | 'right') => {
    const currentIndex = tabs.indexOf(activeTab);
    if (direction === 'left' && currentIndex < tabs.length - 1) {
      setActiveTab(tabs[currentIndex + 1]);
    } else if (direction === 'right' && currentIndex > 0) {
      setActiveTab(tabs[currentIndex - 1]);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-12 border-t-2 border-b-2 border-primary"></div>
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24 font-sans text-foreground">
      {/* Tutorial Overlay */}
      <AnimatePresence>
        {!data.hasSeenTutorial && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-md flex items-center justify-center p-3"
          >
            <motion.div 
              key={tutorialStep}
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.1, y: -20 }}
              className="max-w-xs w-full text-center space-y-4"
            >
              <div className="flex justify-center">
                <div className="p-4 bg-white/5 rounded-2xl border border-border">
                  {tutorialSteps[tutorialStep].icon}
                </div>
              </div>
              
              <div className="space-y-3">
                <h2 className="text-xl font-serif italic font-bold">{tutorialSteps[tutorialStep].title}</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {tutorialSteps[tutorialStep].description}
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-4">
                <Button 
                  size="lg"
                  className="w-full rounded-2xl bg-accent-green text-background font-bold hover:bg-accent-green/90 h-12 text-lg"
                  onClick={() => {
                    playSound('notification');
                    const nextStep = tutorialStep + 1;
                    if (nextStep < tutorialSteps.length) {
                      setTutorialStep(nextStep);
                      const targetTab = tutorialSteps[nextStep].tab;
                      if (targetTab) setActiveTab(targetTab as any);
                    } else {
                      finishTutorial();
                      setActiveTab('dashboard');
                    }
                  }}
                >
                  {tutorialStep === tutorialSteps.length - 1 ? "Começar Agora" : "Próximo"}
                </Button>
                
                <div className="flex justify-center gap-1.5">
                  {tutorialSteps.map((_, i) => (
                    <div 
                      key={i} 
                      className={cn(
                        "h-1.5 rounded-full transition-all duration-300",
                        i === tutorialStep ? "w-6 bg-accent-green" : "w-1.5 bg-border"
                      )} 
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Header */}
      <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md px-4 py-2.5 border-b border-border/50">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex flex-col cursor-pointer active:scale-95 transition-transform" onClick={() => { setActiveTab("dashboard"); playSound("click"); }}><h1 className="text-xl font-serif italic font-bold tracking-tight text-foreground leading-tight">Lucro Certo</h1>
            <div className="flex items-center gap-1.5">
              <div className={cn("w-1.5 h-1.5 rounded-full", stats.isProfit ? "bg-accent-green" : "bg-accent-red")} />
              <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.15em]">{stats.isProfit ? 'Operando em Lucro' : 'Operando em Prejuízo'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full w-8 h-8 text-muted-foreground hover:bg-muted"
              onClick={() => {
                playSound('click');
                setTheme(theme === 'dark' ? 'light' : 'dark');
              }}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            {user ? (
              <Dialog>
                <DialogTrigger render={<button className="w-8 h-8 rounded-full border border-accent-green overflow-hidden ring-2 ring-accent-green/10" />}>
                  <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}`} alt={user.displayName} referrerPolicy="no-referrer" />
                </DialogTrigger>
                <DialogContent className="bg-card border-border rounded-2xl sm:max-w-sm p-6">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-full border-2 border-accent-green overflow-hidden">
                        <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}`} alt={user.displayName} referrerPolicy="no-referrer" />
                      </div>
                      <div>
                        <h4 className="font-serif italic text-xl">{user.displayName}</h4>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                    
                    <div className="p-4 bg-accent-green/5 rounded-2xl border border-accent-green/10 flex items-center gap-3">
                      <div className="w-8 h-8 bg-accent-green/20 rounded-full flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4 text-accent-green" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-accent-green">Sincronização Ativa</p>
                        <p className="text-[10px] text-muted-foreground">Seus dados estão na nuvem.</p>
                      </div>
                    </div>

                    <Button variant="outline" className="w-full rounded-2xl h-12 border-accent-red/20 text-accent-red hover:bg-accent-red/5" onClick={() => { playSound('click'); handleLogout(); }}>
                      Encerrar Sessão
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            ) : (
              <div className="flex items-center gap-3">
                <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/20 rounded-full px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest sm:flex hidden">
                  Offline
                </Badge>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="rounded-full border-accent-green text-accent-green hover:bg-accent-green/10 h-8 px-4 text-xs font-bold"
                  onClick={() => {
                    playSound('click');
                    handleLogin();
                  }}
                >
                  Entrar
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 pb-24 space-y-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.x > 100) handleSwipe('right');
              if (info.offset.x < -100) handleSwipe('left');
            }}
            className="space-y-6 touch-pan-y"
          >
            {activeTab === 'dashboard' && (
              <div className="space-y-6 pb-16">
                {/* AI Assistant */}
                <AIAssistant data={data} stats={stats} />

                {/* Primary Wallet Style Balance Card */}
                <Card className="border-none bg-gradient-to-br from-accent-green/20 to-accent-green/5 shadow-none rounded-2xl overflow-hidden">
                  <CardContent className="p-6">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="text-[10px] font-bold text-accent-green uppercase tracking-[0.2em] mb-1">Saldo Consolidado</p>
                        <h3 className="text-2xl font-serif font-bold">R$ {stats.totalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</h3>
                      </div>
                      <div className="w-10 h-10 bg-accent-green text-background rounded-full flex items-center justify-center shadow-lg shadow-accent-green/20">
                        <Wallet className="w-5 h-5" />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Negócio</p>
                        <p className="text-sm font-bold">R$ {stats.businessBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Pessoal</p>
                        <p className="text-sm font-bold opacity-60">R$ {stats.personalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                      </div>
                    </div>
                  </CardContent>
                  <div className="px-4 py-2 bg-white/5 border-t border-white/5 flex justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-accent-red" />
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">A Pagar: R$ {stats.toPay.toLocaleString('pt-BR')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-accent-green" />
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">A Receber: R$ {stats.toReceive.toLocaleString('pt-BR')}</span>
                    </div>
                  </div>
                </Card>

                {/* Performance Bento Grid */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Monthly Profit - Full Width */}
                  <Card className="col-span-2 border-none bg-card shadow-none p-3.5 rounded-2xl relative overflow-hidden group">
                    <div className="flex justify-between items-start relative z-10">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-[0.15em] mb-1">Lucro Real do Mês</p>
                        <h4 className={cn("text-3xl font-serif font-bold", stats.monthlyProfit >= 0 ? "text-accent-green" : "text-accent-red")}>
                          R$ {stats.monthlyProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </h4>
                      </div>
                      <div className={cn("p-2.5 rounded-2xl", stats.monthlyProfit >= 0 ? "bg-accent-green/10 text-accent-green" : "bg-accent-red/10 text-accent-red")}>
                        {stats.monthlyProfit >= 0 ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                      </div>
                    </div>
                    
                    <div className="mt-4 flex items-center gap-3 relative z-10">
                      {stats.hasLastMonthData && (
                        <Badge variant="outline" className={cn("h-6 border-none px-2 font-bold text-[10px]", stats.profitTrend >= 0 ? "bg-accent-green/10 text-accent-green" : "bg-accent-red/10 text-accent-red")}>
                          {stats.profitTrend >= 0 ? '↑' : '↓'} {Math.abs(stats.profitTrend).toFixed(0)}% vs mês ant.
                        </Badge>
                      )}
                      <p className="text-[10px] text-muted-foreground">Calculado: Entradas - Saídas</p>
                    </div>

                    {/* Decorative element */}
                    <div className={cn("absolute -right-4 -bottom-4 w-24 h-24 rounded-full blur-3xl opacity-10", stats.monthlyProfit >= 0 ? "bg-accent-green" : "bg-accent-red")} />
                  </Card>

                  {/* Revenue Today - Square */}
                  <Card className="border-none bg-card shadow-none p-4 rounded-3xl flex flex-col justify-between aspect-square">
                    <div className="flex justify-between items-start">
                      <div className="p-2 bg-amber-500/10 rounded-xl">
                        <DollarSign className="w-4 h-4 text-amber-500" />
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">Entradas Hoje</p>
                      <p className="text-xl font-bold font-serif text-amber-500">
                        R$ {stats.dailyRevenue.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                  </Card>

                  {/* Monthly Goal Progress - Square */}
                  <Card className="border-none bg-card shadow-none p-4 rounded-3xl flex flex-col justify-between aspect-square">
                    <div className="flex justify-between items-start">
                      <div className="p-2 bg-indigo-500/10 rounded-xl">
                        <Target className="w-4 h-4 text-indigo-500" />
                      </div>
                      <div className="flex -space-x-1">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500">
                          {Math.min((stats.monthlyRevenue / data.monthlyGoal) * 100, 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">Meta Mensal</p>
                      <div className="space-y-1">
                        <p className="text-lg font-bold font-serif leading-none">
                          R$ {stats.monthlyRevenue.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
                        </p>
                        <div className="h-1 w-full bg-indigo-500/10 rounded-full overflow-hidden">
                          <motion.div 
                            className="h-full bg-indigo-500"
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min((stats.monthlyRevenue / data.monthlyGoal) * 100, 100)}%` }}
                            transition={{ duration: 1, ease: "easeOut" }}
                          />
                        </div>
                      </div>
                    </div>
                  </Card>
                </div>

                {/* Quick Access Tools Row */}
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide px-1">
                  <button 
                    onClick={() => {
                      playSound('click');
                      setCurrentTool('simulation');
                      setActiveTab('goals');
                    }}
                    className="flex-shrink-0 flex items-center gap-2 p-3 bg-card border border-border rounded-2xl"
                  >
                    <Calculator className="w-4 h-4 text-indigo-500" />
                    <span className="text-xs font-bold uppercase tracking-tighter">Simulador</span>
                  </button>
                  <button 
                    onClick={() => {
                      playSound('click');
                      setIsAddingTask(true);
                    }}
                    className="flex-shrink-0 flex items-center gap-2 p-3 bg-card border border-border rounded-2xl"
                  >
                    <ListTodo className="w-4 h-4 text-accent-green" />
                    <span className="text-xs font-bold uppercase tracking-tighter">Nova Tarefa</span>
                  </button>
                  <button 
                    onClick={() => setIsAddingDebt(true)}
                    className="flex-shrink-0 flex items-center gap-2 p-3 bg-card border border-border rounded-2xl"
                  >
                    <Users className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-bold uppercase tracking-tighter">Nova Dívida</span>
                  </button>
                  <button 
                    onClick={() => setIsManagingAlarms(true)}
                    className="flex-shrink-0 flex items-center gap-2 p-3 bg-card border border-border rounded-2xl"
                  >
                    <Bell className="w-4 h-4 text-rose-500" />
                    <span className="text-xs font-bold uppercase tracking-tighter">Alarmes</span>
                  </button>
                </div>

                {/* Daily Checklist Simplified */}
                <Card className="border-none bg-card shadow-none rounded-3xl overflow-hidden">
                  <CardHeader className="p-4 pb-1 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <div className="flex flex-col">
                        <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Checklist Diário</CardTitle>
                        {timeUntilReset && (
                          <div className={cn("text-[9px] font-mono font-bold flex items-center gap-1", timeUntilReset.color)}>
                            <Clock className="w-2.5 h-2.5" />
                            {timeUntilReset.label}
                          </div>
                        )}
                      </div>
                      <button 
                        onClick={() => setIsManagingChecklist(true)}
                        className="p-1 hover:bg-muted rounded-md transition-colors text-muted-foreground hover:text-foreground"
                      >
                        <Settings className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-[10px] font-bold text-accent-green uppercase tracking-widest">{data.tasks.filter(t => t.completed).length}/{data.tasks.length}</span>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 space-y-0.5">
                    {data.tasks.length === 0 ? (
                      <div className="text-center py-6 flex flex-col items-center gap-2">
                        <ListTodo className="w-8 h-8 text-muted-foreground/20" />
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Nenhuma tarefa</p>
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="h-7 text-[9px] rounded-lg mt-1"
                          onClick={() => setIsManagingChecklist(true)}
                        >
                          Configurar
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {data.tasks.slice(0, 5).map(task => (
                          <div key={task.id} className="flex items-center justify-between py-1.5 group">
                            <div className="flex items-center space-x-3 overflow-hidden">
                              <Checkbox 
                                id={`dash-${task.id}`} 
                                checked={task.completed} 
                                onCheckedChange={(checked) => {
                                  if (checked) playSound('pop');
                                  setData(prev => ({
                                    ...prev,
                                    tasks: prev.tasks.map(t => t.id === task.id ? { ...t, completed: !!checked } : t)
                                  }));
                                }}
                                className="w-4 h-4 border-white/20 data-[state=checked]:bg-accent-green data-[state=checked]:border-accent-green flex-shrink-0"
                              />
                              <label 
                                htmlFor={`dash-${task.id}`} 
                                className={cn(
                                  "text-sm font-medium leading-none truncate cursor-pointer", 
                                  task.completed && "line-through text-muted-foreground"
                                )}
                              >
                                {task.text}
                              </label>
                            </div>
                            <button 
                              onClick={() => {
                                playSound('delete');
                                setData(prev => ({
                                  ...prev,
                                  tasks: prev.tasks.filter(t => t.id !== task.id)
                                }));
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1 hover:text-accent-red transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {data.tasks.length > 5 && (
                      <button 
                        onClick={() => setIsManagingChecklist(true)}
                        className="w-full text-center py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] hover:text-accent-green"
                      >
                        Ver Todas ({data.tasks.length})
                      </button>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

          {activeTab === 'transactions' && (
            <div className="space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-serif italic font-bold">Histórico</h2>
                  <Button 
                    className="h-10 rounded-full bg-indigo-600 hover:bg-indigo-700 font-bold px-6 shadow-lg shadow-indigo-500/20"
                    onClick={() => setIsAddingTransaction(true)}
                  >
                    <Plus className="w-4 h-4 mr-2" /> Novo
                  </Button>
                </div>

                <Card className="border border-border bg-card shadow-none rounded-2xl p-2">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label className="text-[9px] uppercase tracking-wider text-muted-foreground ml-2">Data</Label>
                      <Input 
                        type="date" 
                        className="h-9 text-xs rounded-xl bg-background border-border" 
                        value={filterDate}
                        onChange={(e) => setFilterDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] uppercase tracking-wider text-muted-foreground ml-2">Tipo</Label>
                      <Select value={filterType} onValueChange={(v) => setFilterType(v as any)}>
                        <SelectTrigger className="h-9 text-xs rounded-xl bg-background border-border">
                          <SelectValue placeholder="Todos" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todos</SelectItem>
                          <SelectItem value="income">Entradas</SelectItem>
                          <SelectItem value="expense">Saídas</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] uppercase tracking-wider text-muted-foreground ml-2">Categoria</Label>
                      <Select value={filterCategory} onValueChange={setFilterCategory}>
                        <SelectTrigger className="h-9 text-xs rounded-xl bg-background border-border">
                          <SelectValue placeholder="Todas" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          {uniqueCategories.map(cat => (
                            <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] uppercase tracking-wider text-muted-foreground ml-2">Conta</Label>
                      <Select value={filterAccount} onValueChange={(v) => setFilterAccount(v as any)}>
                        <SelectTrigger className="h-9 text-xs rounded-xl bg-background border-border">
                          <SelectValue placeholder="Todas" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todas</SelectItem>
                          <SelectItem value="business">Negócio</SelectItem>
                          <SelectItem value="personal">Pessoal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {(filterDate || filterType !== 'all' || filterCategory !== 'all' || filterAccount !== 'all') && (
                    <div className="flex justify-end mt-2">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-6 text-[9px] uppercase tracking-widest text-accent-red font-bold hover:bg-accent-red/5"
                        onClick={() => {
                          setFilterDate('');
                          setFilterType('all');
                          setFilterCategory('all');
                          setFilterAccount('all');
                        }}
                      >
                        Limpar Filtros
                      </Button>
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-3 pb-24">
                {filteredTransactions.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <History className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>Nenhum lançamento encontrado.</p>
                  </div>
                ) : (
                  filteredTransactions.map(t => (
                    <Card key={t.id} className="border border-border bg-card shadow-none overflow-hidden group">
                      <CardContent className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center shrink-0",
                            t.type === 'income' ? "bg-accent-green/10 text-accent-green" : "bg-accent-red/10 text-accent-red"
                          )}>
                            {t.type === 'income' ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
                          </div>
                          <div>
                            <p className="text-sm font-bold">{t.description}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t.category}</span>
                              <span className="text-[10px] text-border">•</span>
                              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                                {t.account === 'business' ? 'Negócio' : 'Pessoal'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right flex items-center gap-3">
                          <div>
                            <p className={cn("text-sm font-bold", t.type === 'income' ? "text-accent-green" : "text-accent-red")}>
                              {t.type === 'income' ? '+' : '-'} R$ {t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </p>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-tighter">{format(parseISO(t.date), 'dd MMM', { locale: ptBR })}</p>
                          </div>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-8 w-8 text-muted-foreground hover:text-accent-red opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => setDeleteConfirm({
                              isOpen: true,
                              id: t.id,
                              type: 'transaction',
                              title: 'Excluir Lançamento'
                            })}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'goals' && (
            <div className="space-y-6 pb-20">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-serif italic font-bold">Metas e Ferramentas</h2>
              </div>

              {/* Settings / Goals */}
              <Card className="border border-border bg-card shadow-none rounded-3xl">
                <CardHeader className="pb-2">
                  <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Metas Mensais</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Meta de Faturamento (R$)</Label>
                    <Input 
                      type="number" 
                      value={data.monthlyGoal} 
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setData(prev => ({ ...prev, monthlyGoal: val }));
                        if (val > 0) playSound('type');
                      }}
                      className="bg-background border-border rounded-xl h-12 font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Meta de Ganho Diário (R$)</Label>
                    <Input 
                      type="number" 
                      value={data.dailyGoal} 
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setData(prev => ({ ...prev, dailyGoal: val }));
                        if (val > 0) playSound('type');
                      }}
                      className="bg-background border-border rounded-xl h-12 font-bold"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Debt Management */}
              <Card className="border border-border bg-card shadow-none rounded-3xl">
                <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-accent-green" />
                    <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Controle de Dívidas</CardTitle>
                  </div>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 rounded-full hover:bg-white/5"
                    onClick={() => setIsAddingDebt(true)}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {data.debts.length === 0 ? (
                    <div className="text-center py-4 text-muted-foreground text-[10px] uppercase tracking-widest">
                      Nenhuma dívida registrada.
                    </div>
                  ) : (
                    data.debts.map(debt => {
                      const today = startOfDay(new Date());
                      const dueDate = startOfDay(parseISO(debt.dueDate));
                      const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                      const isOverdue = dueDate < today && !debt.paid;
                      const isDueSoon = diffDays >= 0 && diffDays <= 3 && !debt.paid;

                      return (
                        <div key={debt.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-transparent hover:border-border transition-all group">
                          <div className="flex items-center gap-3">
                            <Checkbox 
                              checked={debt.paid} 
                              onCheckedChange={() => toggleDebtPaid(debt.id)}
                              className="border-muted-foreground data-[state=checked]:bg-accent-green data-[state=checked]:border-accent-green"
                            />
                            <div className={cn(debt.paid && "opacity-50 line-through")}>
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold">{debt.person}</p>
                                {!debt.paid && isOverdue && (
                                  <Badge variant="destructive" className="h-4 px-1.5 text-[8px] uppercase font-bold animate-pulse">Vencido</Badge>
                                )}
                                {!debt.paid && isDueSoon && !isOverdue && (
                                  <Badge className="h-4 px-1.5 text-[8px] uppercase font-bold bg-amber-500 hover:bg-amber-600 text-white">Próximo</Badge>
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground uppercase tracking-tighter">
                                {debt.type === 'to_receive' ? 'A Receber' : 'A Pagar'} • {format(parseISO(debt.dueDate), 'dd/MM')}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "text-sm font-bold", 
                              debt.paid ? "text-muted-foreground" : 
                              isOverdue ? "text-accent-red" : 
                              isDueSoon ? "text-amber-500" :
                              debt.type === 'to_receive' ? "text-accent-green" : "text-accent-red"
                            )}>
                              R$ {debt.amount.toLocaleString('pt-BR')}
                            </span>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-6 w-6 text-muted-foreground hover:text-accent-red opacity-0 group-hover:opacity-100"
                              onClick={() => setDeleteConfirm({
                                isOpen: true,
                                id: debt.id,
                                type: 'debt',
                                title: 'Excluir Dívida'
                              })}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Growth Simulator View */}
              <Card className="border border-border bg-card shadow-none rounded-3xl">
                <CardHeader className="pb-2">
                  <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Simulador de Crescimento</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Ganho por Venda (R$)</Label>
                      <Input 
                        type="number" 
                        placeholder="R$ 0,00" 
                        className="bg-background border-border rounded-xl h-12 text-lg font-bold"
                        value={data.growthSimulation?.profitPerSale === 0 ? '' : data.growthSimulation?.profitPerSale}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : Number(e.target.value);
                          setData(prev => ({ 
                            ...prev, 
                            growthSimulation: { ...(prev.growthSimulation || INITIAL_DATA.growthSimulation), profitPerSale: val } 
                          }));
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Vendas por Dia</Label>
                      <Input 
                        type="number" 
                        placeholder="0" 
                        className="bg-background border-border rounded-xl h-12 text-lg font-bold"
                        value={data.growthSimulation?.salesPerDay === 0 ? '' : data.growthSimulation?.salesPerDay}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : Number(e.target.value);
                          setData(prev => ({ 
                            ...prev, 
                            growthSimulation: { ...(prev.growthSimulation || INITIAL_DATA.growthSimulation), salesPerDay: val } 
                          }));
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4">
                    <div className="p-4 bg-white/5 rounded-2xl border border-border">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1">Ganho Diário</p>
                      <p className="text-xl font-bold text-accent-green">
                        R$ {((data.growthSimulation?.profitPerSale || 0) * (data.growthSimulation?.salesPerDay || 0)).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <div className="p-4 bg-white/5 rounded-2xl border border-border">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1">Ganho Mensal</p>
                      <p className="text-2xl font-serif font-bold text-accent-green">
                        R$ {((data.growthSimulation?.profitPerSale || 0) * (data.growthSimulation?.salesPerDay || 0) * 30).toLocaleString('pt-BR')}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Data Management */}
              <div className="pt-3">
                <Dialog>
                  <DialogTrigger render={<Button variant="outline" className="w-full rounded-2xl font-bold border-accent-red/20 text-accent-red hover:bg-accent-red/5 h-12" />}>
                    <Trash2 className="w-4 h-4 mr-2" /> Limpar Todos os Dados
                  </DialogTrigger>
                  <DialogContent className="bg-card border-border rounded-[2.5rem] sm:max-w-sm p-6">
                    <div className="space-y-6 text-center">
                      <DialogTitle className="font-serif italic text-2xl">Confirmar Exclusão</DialogTitle>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        Tem certeza que deseja apagar TODOS os seus lançamentos, dívidas e tarefas? Esta ação é irreversível.
                      </p>
                      <div className="flex flex-col gap-3">
                        <Button 
                          variant="destructive" 
                          className="w-full rounded-2xl font-bold h-14 text-white bg-accent-red hover:bg-accent-red/90"
                          onClick={() => {
                            setData(INITIAL_DATA);
                            toast.success('Todos os dados foram apagados');
                          }}
                        >
                          Sim, Apagar Tudo
                        </Button>
                        <DialogClose render={<Button variant="ghost" className="w-full rounded-2xl h-12 text-muted-foreground" />}>
                          Cancelar
                        </DialogClose>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <h2 className="text-lg font-bold">Relatórios e Fluxo</h2>
              
              <CashFlow transactions={data.transactions} />

              <Card className="border border-border bg-card shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Resumo do Mês Atual</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-accent-green" />
                        <span className="text-sm font-bold uppercase tracking-wider">Faturamento</span>
                      </div>
                      <span className="text-sm font-bold">R$ {stats.monthlyRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-accent-red" />
                        <span className="text-sm font-bold uppercase tracking-wider">Gastos</span>
                      </div>
                      <span className="text-sm font-bold text-accent-red">R$ {stats.monthlyExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <Separator className="bg-border" />
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold uppercase tracking-widest">Lucro Líquido</span>
                      <span className={cn("text-2xl font-serif font-bold", stats.monthlyProfit >= 0 ? "text-accent-green" : "text-accent-red")}>
                        R$ {stats.monthlyProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 space-y-4">
                    <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em]">Top Categorias (Faturamento)</h4>
                    <div className="space-y-4">
                      {stats.topCategories.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Sem dados suficientes.</p>
                      ) : (
                        stats.topCategories.map((cat, i) => (
                          <div key={i} className="space-y-1.5">
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] font-bold uppercase tracking-wider">{cat.name}</span>
                              <span className="text-[10px] font-bold">{cat.percentage.toFixed(0)}%</span>
                            </div>
                            <div className="h-1.5 bg-border rounded-full overflow-hidden">
                              <div className="h-full bg-accent-green" style={{ width: `${cat.percentage}%` }} />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-4">
                <Button 
                  variant="outline" 
                  className="w-full rounded-xl border-border text-foreground font-bold hover:bg-white/5"
                  onClick={async () => {
                    try {
                      toast.success('Gerando relatório PDF...');
                      
                      // Dynamic imports to avoid global fetch property conflicts
                      const { jsPDF } = await import('jspdf');
                      const { default: autoTable } = await import('jspdf-autotable');
                      
                      const doc = new jsPDF();
                      
                      // Add Title
                      doc.setFontSize(20);
                      doc.setTextColor(40);
                      doc.text("Relatório Financeiro - Lucro Certo", 14, 22);
                      
                      doc.setFontSize(11);
                      doc.setTextColor(100);
                      doc.text(`Gerado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 14, 30);

                      // Summary Stats
                      const totalIncome = data.transactions
                        .filter(t => t.type === 'income')
                        .reduce((acc, t) => acc + t.amount, 0);
                      const totalExpense = data.transactions
                        .filter(t => t.type === 'expense')
                        .reduce((acc, t) => acc + t.amount, 0);
                      const balance = totalIncome - totalExpense;

                      doc.setFontSize(12);
                      doc.setTextColor(0);
                      doc.text(`Resumo Geral:`, 14, 45);
                      doc.text(`Total de Entradas: R$ ${totalIncome.toFixed(2)}`, 14, 52);
                      doc.text(`Total de Saídas: R$ ${totalExpense.toFixed(2)}`, 14, 59);
                      doc.text(`Saldo Atual: R$ ${balance.toFixed(2)}`, 14, 66);

                      // Transactions Table
                      const tableHeaders = [['Data', 'Tipo', 'Categoria', 'Valor', 'Descrição']];
                      const tableData = data.transactions
                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                        .map(t => [
                          format(parseISO(t.date), 'dd/MM/yyyy'),
                          t.type === 'income' ? 'Entrada' : 'Saída',
                          t.category,
                          `R$ ${t.amount.toFixed(2)}`,
                          t.description || '-'
                        ]);

                      autoTable(doc, {
                        startY: 75,
                        head: tableHeaders,
                        body: tableData,
                        theme: 'striped',
                        headStyles: { fillColor: [34, 197, 94] }, // accent-green color
                        styles: { fontSize: 10 }
                      });

                      doc.save(`relatorio-financeiro-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
                      toast.success('PDF baixado com sucesso!');
                    } catch (error) {
                      console.error('Erro ao gerar PDF:', error);
                      toast.error('Erro ao gerar o arquivo PDF.');
                    }
                  }}
                >
                  <BarChart3 className="w-4 h-4 mr-2" /> PDF / Imprimir
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full rounded-xl border-border text-foreground font-bold hover:bg-white/5"
                  onClick={() => {
                    const headers = ['Data', 'Tipo', 'Categoria', 'Valor', 'Descricao'];
                    const rows = data.transactions.map(t => [
                      t.date,
                      t.type === 'income' ? 'Entrada' : 'Saida',
                      t.category,
                      t.amount.toString(),
                      t.description || ''
                    ]);
                    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
                    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                    const link = document.createElement("a");
                    const url = URL.createObjectURL(blob);
                    link.setAttribute("href", url);
                    link.setAttribute("download", `relatorio_financeiro_${format(new Date(), 'yyyy-MM-dd')}.csv`);
                    link.style.visibility = 'hidden';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    toast.success('Dados exportados em CSV!');
                  }}
                >
                  <Plus className="w-4 h-4 mr-2 rotate-45" /> Exportar CSV
                </Button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </main>

      {/* Sync Prompt Dialog */}
      <Dialog open={showSyncPrompt} onOpenChange={setShowSyncPrompt}>
        <DialogContent className="bg-card border-border rounded-3xl sm:max-w-sm p-6">
          <div className="flex flex-col gap-4">
            <div className="space-y-2">
              <DialogTitle className="font-serif italic text-2xl text-foreground">Sincronizar Dados?</DialogTitle>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Encontramos dados salvos neste dispositivo. Deseja movê-los para sua conta Google para acessá-los de qualquer lugar?
              </p>
            </div>

            <div className="p-4 bg-accent-green/5 rounded-2xl border border-accent-green/10 flex items-start gap-3">
              <ArrowLeftRight className="w-5 h-5 text-accent-green shrink-0 mt-1" />
              <div>
                <p className="text-sm font-bold">Importar dados locais</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Seus lançamentos, dívidas e tarefas serão vinculados ao seu e-mail.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <Button 
                className="w-full rounded-2xl bg-accent-green text-background font-bold hover:bg-accent-green/90 h-14 text-base transition-all active:scale-[0.98]" 
                onClick={syncLocalData}
                disabled={isSyncing}
              >
                {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : null}
                Sim, Sincronizar Agora
              </Button>
              <Button 
                variant="ghost" 
                className="w-full rounded-2xl text-muted-foreground h-12 hover:bg-muted transition-all" 
                onClick={() => setShowSyncPrompt(false)}
                disabled={isSyncing}
              >
                Agora não
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteConfirm.isOpen} onOpenChange={(open) => setDeleteConfirm(prev => ({ ...prev, isOpen: open }))}>
        <DialogContent className="bg-card border-border rounded-3xl sm:max-w-sm p-6">
          <div className="flex flex-col gap-4">
            <div className="space-y-2">
              <DialogTitle className="font-serif italic text-2xl text-foreground">{deleteConfirm.title}</DialogTitle>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Tem certeza que deseja excluir este item? Esta ação não pode ser desfeita e os dados serão removidos permanentemente.
              </p>
            </div>
            
            <div className="flex flex-col gap-3">
              <Button 
                className="w-full rounded-2xl bg-accent-red text-white font-bold hover:bg-accent-red/90 h-14 text-base transition-all active:scale-[0.98]" 
                onClick={handleConfirmDelete}
              >
                Excluir Permanentemente
              </Button>
              <Button 
                variant="ghost" 
                className="w-full rounded-2xl text-muted-foreground h-12 hover:bg-muted transition-all" 
                onClick={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
              >
                Cancelar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border px-6 py-3 z-20 pb-safe-area-inset-bottom shadow-2xl shadow-black/50">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <NavButton 
            active={activeTab === 'dashboard'} 
            onClick={() => {
              setActiveTab('dashboard');
              playSound('click');
            }} 
            icon={<LayoutDashboard className="w-5 h-5" />} 
            label="Início" 
          />
          <NavButton 
            active={activeTab === 'transactions'} 
            onClick={() => {
              setActiveTab('transactions');
              playSound('click');
            }} 
            icon={<History className="w-5 h-5" />} 
            label="Saldos" 
          />
          
          <div className="px-2">
            <Dialog open={isQuickActionOpen} onOpenChange={setIsQuickActionOpen}>
              <DialogTrigger render={<button className="w-14 h-14 bg-accent-green text-background rounded-2xl flex items-center justify-center shadow-lg shadow-accent-green/20 transform -translate-y-4 active:scale-90 transition-transform" />}>
                <Plus className="w-8 h-8 stroke-[3]" />
              </DialogTrigger>
              <DialogContent className="bg-card border-border rounded-[2.5rem] sm:max-w-xs p-6">
                <div className="space-y-6">
                  <div className="text-center space-y-1">
                    <DialogTitle className="font-serif italic text-2xl">Novo Lançamento</DialogTitle>
                    <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">Escolha o tipo de registro</p>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      onClick={() => {
                        setNewTransaction(prev => ({ ...prev, type: 'income' }));
                        setIsAddingTransaction(true);
                        setIsQuickActionOpen(false);
                        playSound('click');
                      }}
                      className="p-4 bg-accent-green/10 border border-accent-green/20 rounded-3xl flex flex-col items-center gap-2 active:scale-95 transition-transform"
                    >
                      <ArrowUpCircle className="w-8 h-8 text-accent-green" />
                      <span className="text-[10px] font-bold uppercase text-accent-green">Ganho</span>
                    </button>
                    <button 
                      onClick={() => {
                        setNewTransaction(prev => ({ ...prev, type: 'expense' }));
                        setIsAddingTransaction(true);
                        setIsQuickActionOpen(false);
                        playSound('click');
                      }}
                      className="p-4 bg-accent-red/10 border border-accent-red/20 rounded-3xl flex flex-col items-center gap-2 active:scale-95 transition-transform"
                    >
                      <ArrowDownCircle className="w-8 h-8 text-accent-red" />
                      <span className="text-[10px] font-bold uppercase text-accent-red">Gasto</span>
                    </button>
                    <button 
                      onClick={() => {
                        setIsAddingDebt(true);
                        setIsQuickActionOpen(false);
                        playSound('click');
                      }}
                      className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-3xl flex flex-col items-center gap-2 active:scale-95 transition-transform"
                    >
                      <Users className="w-8 h-8 text-amber-500" />
                      <span className="text-[10px] font-bold uppercase text-amber-500">Dívida</span>
                    </button>
                    <button 
                      onClick={() => {
                        setIsAddingTask(true);
                        setIsQuickActionOpen(false);
                        playSound('click');
                      }}
                      className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-3xl flex flex-col items-center gap-2 active:scale-95 transition-transform"
                    >
                      <ListTodo className="w-8 h-8 text-indigo-500" />
                      <span className="text-[10px] font-bold uppercase text-indigo-500">Tarefa</span>
                    </button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <NavButton 
            active={activeTab === 'reports'} 
            onClick={() => {
              setActiveTab('reports');
              playSound('click');
            }} 
            icon={<BarChart3 className="w-5 h-5" />} 
            label="Análise" 
          />
          <NavButton 
            active={activeTab === 'goals'} 
            onClick={() => {
              setActiveTab('goals');
              playSound('click');
            }} 
            icon={<Target className="w-5 h-5" />} 
            label="Metas" 
          />
        </div>
      </nav>

      {/* Global Action Dialogs */}
      <Dialog open={isAddingTransaction} onOpenChange={setIsAddingTransaction}>
        <DialogContent className="sm:max-w-[425px] rounded-[2.5rem] p-6">
          <DialogHeader>
            <DialogTitle className="font-serif italic text-2xl">Novo Lançamento</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-2">
              <Button 
                variant={newTransaction.type === 'income' ? 'default' : 'outline'}
                className={cn("rounded-xl", newTransaction.type === 'income' && "bg-emerald-500 hover:bg-emerald-600")}
                onClick={() => setNewTransaction(prev => ({ ...prev, type: 'income', category: 'Venda' }))}
              >
                <ArrowUpCircle className="w-4 h-4 mr-2" /> Entrada
              </Button>
              <Button 
                variant={newTransaction.type === 'expense' ? 'default' : 'outline'}
                className={cn("rounded-xl", newTransaction.type === 'expense' && "bg-rose-500 hover:bg-rose-600")}
                onClick={() => setNewTransaction(prev => ({ ...prev, type: 'expense', category: 'Custo' }))}
              >
                <ArrowDownCircle className="w-4 h-4 mr-2" /> Saída
              </Button>
            </div>
            
            <div className="space-y-2">
              <Label>Valor</Label>
              <Input 
                type="number" 
                placeholder="0,00" 
                className="rounded-xl"
                autoFocus
                value={newTransaction.amount || ''}
                onChange={(e) => {
                  setNewTransaction(prev => ({ ...prev, amount: Number(e.target.value) }));
                  playSound('type');
                }}
              />
            </div>

            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input 
                placeholder="Ex: Venda de bolo" 
                className="rounded-xl"
                value={newTransaction.description || ''}
                onChange={(e) => {
                  setNewTransaction(prev => ({ ...prev, description: e.target.value }));
                  playSound('type');
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Conta</Label>
                <Select 
                  value={newTransaction.account} 
                  onValueChange={(v) => setNewTransaction(prev => ({ ...prev, account: v as AccountType }))}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business">Negócio</SelectItem>
                    <SelectItem value="personal">Pessoal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Input 
                  value={newTransaction.category || ''}
                  onChange={(e) => setNewTransaction(prev => ({ ...prev, category: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Data</Label>
              <Input 
                type="date" 
                className="rounded-xl"
                value={newTransaction.date}
                onChange={(e) => setNewTransaction(prev => ({ ...prev, date: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2 mt-4">
            <Button 
              onClick={() => {
                playSound('click');
                handleAddTransaction();
              }} 
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 h-12"
            >
              Salvar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddingDebt} onOpenChange={setIsAddingDebt}>
        <DialogContent className="bg-card border-border rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-serif italic text-2xl">Nova Dívida</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-2">
              <Button 
                variant={newDebt.type === 'to_receive' ? 'default' : 'outline'} 
                className={cn("rounded-xl", newDebt.type === 'to_receive' && "bg-accent-green text-background hover:bg-accent-green/90")}
                onClick={() => setNewDebt(prev => ({ ...prev, type: 'to_receive' }))}
              >
                A Receber
              </Button>
              <Button 
                variant={newDebt.type === 'to_pay' ? 'default' : 'outline'} 
                className={cn("rounded-xl", newDebt.type === 'to_pay' && "bg-accent-red text-white hover:bg-accent-red/90")}
                onClick={() => setNewDebt(prev => ({ ...prev, type: 'to_pay' }))}
              >
                A Pagar
              </Button>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider">Pessoa</Label>
              <Input 
                placeholder="Nome da pessoa" 
                className="bg-background border-border rounded-xl" 
                value={newDebt.person || ''}
                onChange={(e) => {
                  setNewDebt(prev => ({ ...prev, person: e.target.value }));
                  playSound('type');
                }}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider">Valor</Label>
              <Input 
                type="number" 
                placeholder="Valor" 
                className="bg-background border-border rounded-xl" 
                value={newDebt.amount || ''}
                onChange={(e) => setNewDebt(prev => ({ ...prev, amount: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider">Vencimento</Label>
              <Input 
                type="date" 
                className="bg-background border-border rounded-xl" 
                value={newDebt.dueDate}
                onChange={(e) => setNewDebt(prev => ({ ...prev, dueDate: e.target.value }))}
              />
            </div>
            <Button 
              onClick={() => {
                playSound('click');
                handleAddDebt();
              }} 
              className="w-full rounded-xl bg-accent-green text-background font-bold hover:bg-accent-green/90"
            >
              Salvar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddingTask} onOpenChange={setIsAddingTask}>
        <DialogContent className="bg-card border-border rounded-3xl sm:max-w-xs p-6">
          <DialogHeader>
            <DialogTitle className="font-serif italic text-2xl">Nova Tarefa</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider">Descrição</Label>
              <Input 
                placeholder="O que precisa ser feito?" 
                className="bg-background border-border rounded-xl" 
                value={newTaskText}
                onChange={(e) => {
                  setNewTaskText(e.target.value);
                  playSound('type');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddTask();
                }}
              />
            </div>
            <Button onClick={handleAddTask} className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 h-12">Adicionar</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isManagingChecklist} onOpenChange={setIsManagingChecklist}>
        <DialogContent className="bg-card border-border rounded-[2.5rem] p-6 sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="font-serif italic text-2xl text-foreground">Gerenciar Checklist</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 pt-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground">Reset Automático</Label>
                <div className="flex items-center gap-2 bg-background border rounded-xl px-3 py-1.5 focus-within:ring-1 ring-accent-green/50">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  <input 
                    type="time" 
                    className="bg-transparent border-none focus:outline-none text-xs font-bold text-foreground"
                    value={data.checklistResetTime || '00:00'}
                    onChange={async (e) => {
                      const newTime = e.target.value;
                      setData(prev => ({ ...prev, checklistResetTime: newTime }));
                      if (user) {
                        try {
                          const { updateDoc } = await import('firebase/firestore');
                          await updateDoc(doc(db, 'users', user.uid), { checklistResetTime: newTime });
                        } catch (err) {
                          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
                        }
                      }
                    }}
                  />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                As tarefas serão marcadas como não concluídas automaticamente no horário escolhido todos os dias.
              </p>
            </div>

            <Separator className="bg-border/50" />

            <div className="space-y-3">
              <Label className="text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground">Suas Tarefas</Label>
              <div className="flex gap-2">
                <Input 
                  placeholder="Nova tarefa..." 
                  className="bg-background border-border rounded-xl h-10 text-xs"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTask();
                  }}
                />
                <Button 
                  onClick={handleAddTask} 
                  className="rounded-xl bg-accent-green text-background hover:bg-accent-green/90 h-10 px-4"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              <div className="max-h-[250px] overflow-y-auto pr-1 space-y-1 custom-scrollbar">
                {data.tasks.map(task => (
                  <div key={task.id} className="flex items-center justify-between p-2 rounded-xl hover:bg-muted/30 transition-colors group">
                    <span className="text-sm font-medium truncate flex-1 text-foreground">{task.text}</span>
                    <button 
                      onClick={() => {
                        playSound('delete');
                        setData(prev => ({
                          ...prev,
                          tasks: prev.tasks.filter(t => t.id !== task.id)
                        }));
                      }}
                      className="text-muted-foreground hover:text-accent-red transition-colors p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {data.tasks.length === 0 && (
                  <p className="text-[10px] text-muted-foreground text-center py-4 uppercase tracking-[0.2em]">Nenhuma tarefa</p>
                )}
              </div>
            </div>
          </div>
          <div className="mt-3">
            <Button 
              onClick={() => setIsManagingChecklist(false)}
              className="w-full rounded-2xl bg-muted hover:bg-muted/80 text-foreground font-bold h-12"
            >
              Concluído
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isManagingAlarms} onOpenChange={setIsManagingAlarms}>
        <DialogContent className="bg-card border-border rounded-[2.5rem] p-6 sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-serif italic text-2xl text-foreground">Meus Alarmes</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 pt-4">
            <div className="space-y-4">
              <Label className="text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground">Configurar Novo</Label>
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Input 
                    placeholder="Nome (ex: Treino, Remédio)" 
                    className="bg-background border-border rounded-xl h-10 text-xs flex-1"
                    value={newAlarmLabel}
                    onChange={(e) => setNewAlarmLabel(e.target.value)}
                  />
                  <div className="flex items-center gap-2 bg-background border rounded-xl px-3 h-10 ring-accent-green/50">
                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                    <input 
                      type="time" 
                      className="bg-transparent border-none focus:outline-none text-xs font-bold text-foreground"
                      value={newAlarmTime}
                      onChange={(e) => setNewAlarmTime(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
                  {(['default', 'fast', 'gentle', 'digital'] as const).map(sound => (
                    <button
                      key={sound}
                      onClick={() => {
                        setNewAlarmSound(sound);
                        setNewAlarmCustomUrl(undefined);
                      }}
                      className={cn(
                        "flex-shrink-0 px-3 py-1.5 rounded-full border text-[10px] font-bold uppercase transition-all",
                        newAlarmSound === sound && !newAlarmCustomUrl
                          ? "bg-accent-green text-background border-accent-green"
                          : "bg-background text-muted-foreground border-border"
                      )}
                    >
                      {sound === 'default' ? 'Padrão' : sound === 'fast' ? 'Rápido' : sound === 'gentle' ? 'Suave' : 'Digital'}
                    </button>
                  ))}
                  <div className="flex-shrink-0 relative">
                    <input 
                      type="file" 
                      accept="audio/*" 
                      className="hidden" 
                      id="alarm-upload"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const url = URL.createObjectURL(file);
                          setNewAlarmCustomUrl(url);
                          setNewAlarmSound('custom');
                        }
                      }}
                    />
                    <label 
                      htmlFor="alarm-upload"
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[10px] font-bold uppercase cursor-pointer transition-all",
                        newAlarmSound === 'custom'
                          ? "bg-accent-green text-background border-accent-green"
                          : "bg-background text-muted-foreground border-border"
                      )}
                    >
                      <Upload className="w-3 h-3" />
                      {newAlarmCustomUrl ? 'Áudio Submetido' : 'Subir Áudio'}
                    </label>
                  </div>
                </div>

                <Button 
                  onClick={handleAddAlarm} 
                  className="w-full rounded-xl bg-accent-green text-background font-bold hover:bg-accent-green/90 h-10"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Salvar Alarme
                </Button>
              </div>

              <div className="max-h-[250px] overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                {(data.alarms || []).map(alarm => (
                  <div key={alarm.id} className="flex items-center justify-between p-3 rounded-2xl bg-muted/20 border border-border/50 hover:bg-muted/30 transition-colors group">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{alarm.time}</span>
                        <div className="p-1 rounded-md bg-muted/40">
                          {alarm.soundType === 'custom' ? <Music className="w-3 h-3 text-accent-green" /> : <Bell className="w-3 h-3 text-muted-foreground" />}
                        </div>
                      </div>
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{alarm.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox 
                        checked={alarm.enabled}
                        onCheckedChange={() => toggleAlarm(alarm.id)}
                        className="w-5 h-5 border-white/20 data-[state=checked]:bg-accent-green data-[state=checked]:border-accent-green"
                      />
                      <button 
                        onClick={() => deleteAlarm(alarm.id)}
                        className="text-muted-foreground hover:text-accent-red transition-colors p-2"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {(data.alarms || []).length === 0 && (
                  <p className="text-[10px] text-muted-foreground text-center py-8 uppercase tracking-[0.2em]">Nenhum alarme configurado</p>
                )}
              </div>
            </div>
          </div>
          <div className="mt-6">
            <Button 
              onClick={() => setIsManagingAlarms(false)}
              className="w-full rounded-2xl bg-muted hover:bg-muted/80 text-foreground font-bold h-12"
            >
              Concluído
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!activeAlarm} onOpenChange={() => {
        stopAlarmSound();
        setActiveAlarm(null);
      }}>
        <DialogContent className="bg-accent-green border-none rounded-[3rem] p-8 sm:max-w-md overflow-hidden">
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex flex-col items-center gap-8 text-center"
          >
            <div className="relative">
              <motion.div 
                animate={{ rotate: [0, -10, 10, -10, 10, 0] }}
                transition={{ duration: 0.5, repeat: Infinity }}
                className="w-24 h-24 bg-background/20 rounded-full flex items-center justify-center text-background shadow-2xl"
              >
                <BellRing className="w-12 h-12" />
              </motion.div>
              <div className="absolute -inset-4 bg-background/10 rounded-full -z-10 animate-ping" />
            </div>
            
            <div className="space-y-1">
              <h2 className="text-5xl font-black font-serif text-background italic leading-none">{activeAlarm?.time}</h2>
              <p className="text-[10px] uppercase font-bold tracking-[0.4em] text-background/80 mt-2">{activeAlarm?.label || 'DESPERTADOR'}</p>
            </div>

            <motion.div 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="bg-background/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 w-full"
            >
              <Quote className="w-6 h-6 text-background/50 mb-3 mx-auto" strokeWidth={3} />
              <p className="text-lg font-bold text-background leading-relaxed mb-4 italic">
                "{activeQuote?.text}"
              </p>
              <p className="text-[10px] uppercase font-black tracking-widest text-background/60">
                — {activeQuote?.author}
              </p>
            </motion.div>

            <Button 
              onClick={() => {
                playSound('click');
                stopAlarmSound();
                setActiveAlarm(null);
              }}
              className="w-full rounded-[2rem] bg-background text-accent-green hover:bg-background/90 font-black h-20 text-xl uppercase tracking-widest shadow-2xl border-b-4 border-accent-green/20 active:border-b-0 active:translate-y-1 transition-all"
            >
              DESLIGAR
            </Button>
          </motion.div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button 
      onClick={() => {
        if (!active) playSound('woosh');
        onClick();
      }}
      className={cn(
        "flex flex-col items-center gap-1 px-1 py-2 rounded-2xl transition-all flex-1 relative min-w-0 overflow-hidden",
        active ? "text-accent-green" : "text-muted-foreground"
      )}
    >
      {active && (
        <motion.div 
          layoutId="nav-bg"
          className="absolute inset-0 bg-accent-green/10 rounded-2xl -z-10"
          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
        />
      )}
      <div className={cn("transition-transform duration-200", active && "scale-110")}>
        {icon}
      </div>
      <span className="text-[9px] font-bold uppercase tracking-tight leading-none truncate w-full text-center">{label}</span>
    </button>
  );
}
