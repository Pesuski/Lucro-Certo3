
export type TransactionType = 'income' | 'expense';
export type AccountType = 'personal' | 'business';

export interface Transaction {
  id: string;
  userId?: string;
  type: TransactionType;
  amount: number;
  description: string;
  date: string;
  category: string;
  account: AccountType;
}

export interface Debt {
  id: string;
  userId?: string;
  type: 'to_pay' | 'to_receive';
  person: string;
  amount: number;
  description: string;
  dueDate: string;
  paid: boolean;
}

export interface Task {
  id: string;
  userId?: string;
  text: string;
  completed: boolean;
}

export interface AppData {
  transactions: Transaction[];
  debts: Debt[];
  tasks: Task[];
  monthlyGoal: number;
  dailyGoal: number;
  hasSeenTutorial: boolean;
  growthSimulation: {
    profitPerSale: number;
    salesPerDay: number;
  };
  checklistResetTime?: string;
  lastResetDate?: string;
  alarms?: RoutineAlarm[];
}

export interface RoutineAlarm {
  id: string;
  label: string;
  time: string;
  enabled: boolean;
  soundType: 'default' | 'fast' | 'gentle' | 'digital' | 'custom';
  customSoundUrl?: string | null;
}
