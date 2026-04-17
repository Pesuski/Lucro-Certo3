import React, { useMemo, useState } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  Cell,
  LineChart,
  Line,
  ComposedChart,
  Area
} from 'recharts';
import { format, startOfDay, startOfWeek, startOfMonth, eachDayOfInterval, subDays, isSameDay, parseISO, subWeeks, subMonths, eachWeekOfInterval, eachMonthOfInterval } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Transaction } from '../types';
import { BarChart3, LineChart as LineChartIcon, LayoutPanelTop } from 'lucide-react';

interface CashFlowProps {
  transactions: Transaction[];
}

type ChartType = 'bar' | 'line' | 'candle';

export function CashFlow({ transactions }: CashFlowProps) {
  const [chartType, setChartType] = useState<ChartType>('bar');

  const processData = (interval: Date[], filterFn: (t: Transaction, date: Date, nextDate?: Date) => boolean) => {
    return interval.map((date, i) => {
      const filtered = transactions.filter(t => filterFn(t, date, interval[i+1]));
      const income = filtered.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
      const expense = filtered.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
      
      return {
        name: interval.length > 10 ? format(date, 'MMM', { locale: ptBR }) : format(date, 'EEE', { locale: ptBR }),
        fullName: format(date, 'dd/MM/yyyy'),
        entrada: income,
        saida: expense,
        saldo: income - expense,
        // For candle: [low, high]
        range: [expense, income],
        isPositive: income >= expense
      };
    });
  };

  const dailyData = useMemo(() => {
    const end = new Date();
    const start = subDays(end, 6);
    const interval = eachDayOfInterval({ start, end });
    return processData(interval, (t, date) => isSameDay(parseISO(t.date), date));
  }, [transactions]);

  const weeklyData = useMemo(() => {
    const end = new Date();
    const start = subWeeks(end, 3);
    const interval = eachWeekOfInterval({ start, end });
    return interval.map((date, i) => {
      const nextDate = i === interval.length - 1 ? new Date(end.getTime() + 86400000) : interval[i+1];
      const filtered = transactions.filter(t => {
        const tDate = parseISO(t.date);
        return tDate >= date && tDate < nextDate;
      });
      const income = filtered.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
      const expense = filtered.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
      return {
        name: `Sem ${i + 1}`,
        fullName: `Semana ${i + 1}`,
        entrada: income,
        saida: expense,
        saldo: income - expense,
        range: [expense, income],
        isPositive: income >= expense
      };
    });
  }, [transactions]);

  const monthlyData = useMemo(() => {
    const end = new Date();
    const start = subMonths(end, 5);
    const interval = eachMonthOfInterval({ start, end });
    return processData(interval, (t, date) => {
      const tDate = parseISO(t.date);
      return tDate.getMonth() === date.getMonth() && tDate.getFullYear() === date.getFullYear();
    });
  }, [transactions]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-card border border-border p-3 rounded-xl shadow-xl">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2 text-muted-foreground">{payload[0].payload.fullName || label}</p>
          {payload.map((entry: any, index: number) => {
            if (entry.dataKey === 'range') return null;
            return (
              <div key={index} className="flex justify-between gap-3 items-center">
                <span className="text-xs font-medium" style={{ color: entry.color }}>{entry.name}:</span>
                <span className="text-xs font-bold">R$ {entry.value.toLocaleString('pt-BR')}</span>
              </div>
            );
          })}
        </div>
      );
    }
    return null;
  };

  const renderChart = (data: any[]) => {
    if (chartType === 'bar') {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.1)" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 'bold' }} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10 }} />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(128,128,128,0.05)' }} />
            <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', paddingBottom: '20px' }} />
            <Bar name="Entradas" dataKey="entrada" fill="#10b981" radius={[4, 4, 0, 0]} barSize={15} />
            <Bar name="Saídas" dataKey="saida" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={15} />
            <Bar name="Saldo" dataKey="saldo" radius={[4, 4, 0, 0]} barSize={15}>
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.saldo >= 0 ? '#3b82f6' : '#f59e0b'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'line') {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.1)" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 'bold' }} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10 }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', paddingBottom: '20px' }} />
            <Line name="Entradas" type="monotone" dataKey="entrada" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            <Line name="Saídas" type="monotone" dataKey="saida" stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            <Line name="Saldo" type="monotone" dataKey="saldo" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    // Candle Chart (Simulated with ComposedChart and Range Bar)
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.1)" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 'bold' }} dy={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: 'currentColor', fontSize: 10 }} />
          <Tooltip content={<CustomTooltip />} />
          <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', paddingBottom: '20px' }} />
          
          {/* Candle Body */}
          <Bar name="Corpo (Entrada/Saída)" dataKey="range" barSize={20}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.isPositive ? '#10b981' : '#ef4444'} fillOpacity={0.6} stroke={entry.isPositive ? '#10b981' : '#ef4444'} strokeWidth={1} />
            ))}
          </Bar>
          
          {/* Saldo Line */}
          <Line name="Saldo" type="monotone" dataKey="saldo" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Fluxo de Caixa</h2>
        <div className="flex bg-white/5 rounded-xl p-1 border border-border">
          <button 
            onClick={() => setChartType('bar')}
            className={cn("p-2 rounded-lg transition-all", chartType === 'bar' ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setChartType('line')}
            className={cn("p-2 rounded-lg transition-all", chartType === 'line' ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <LineChartIcon className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setChartType('candle')}
            className={cn("p-2 rounded-lg transition-all", chartType === 'candle' ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <LayoutPanelTop className="w-4 h-4" />
          </button>
        </div>
      </div>

      <Tabs defaultValue="daily" className="w-full">
        <TabsList className="grid w-full grid-cols-3 bg-white/5 rounded-xl p-1">
          <TabsTrigger value="daily" className="rounded-lg text-[10px] font-bold uppercase tracking-wider">Diário</TabsTrigger>
          <TabsTrigger value="weekly" className="rounded-lg text-[10px] font-bold uppercase tracking-wider">Semanal</TabsTrigger>
          <TabsTrigger value="monthly" className="rounded-lg text-[10px] font-bold uppercase tracking-wider">Mensal</TabsTrigger>
        </TabsList>

        <div className="mt-4 h-[350px]">
          <TabsContent value="daily" className="h-full mt-0">
            <Card className="border border-border bg-card shadow-none h-full">
              <CardHeader className="pb-0">
                <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Últimos 7 Dias</CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                {renderChart(dailyData)}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="weekly" className="h-full mt-0">
            <Card className="border border-border bg-card shadow-none h-full">
              <CardHeader className="pb-0">
                <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Últimas 4 Semanas</CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                {renderChart(weeklyData)}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="monthly" className="h-full mt-0">
            <Card className="border border-border bg-card shadow-none h-full">
              <CardHeader className="pb-0">
                <CardTitle className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Últimos 6 Meses</CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                {renderChart(monthlyData)}
              </CardContent>
            </Card>
          </TabsContent>
        </div>
      </Tabs>

      <Card className="border border-border bg-card shadow-none">
        <CardContent className="p-3">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Legenda</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#10b981]" />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Entradas</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#ef4444]" />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Saídas</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#3b82f6]" />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Saldo Positivo</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#f59e0b]" />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Saldo Negativo</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function cn(...classes: any[]) {
  return classes.filter(Boolean).join(' ');
}
