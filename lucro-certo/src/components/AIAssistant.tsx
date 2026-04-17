import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { getAITips } from '../services/geminiService';
import { AppData } from '../types';
import { cn } from '../lib/utils';

interface AIAssistantProps {
  data: AppData;
  stats: any;
}

export function AIAssistant({ data, stats }: AIAssistantProps) {
  const [tip, setTip] = useState<string>(() => localStorage.getItem('last_ai_tip') || '');
  const [loading, setLoading] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  const fetchTip = async (force = false) => {
    // Check cache
    const lastFetch = localStorage.getItem('last_ai_fetch_time');
    const now = Date.now();
    const cacheValid = lastFetch && (now - parseInt(lastFetch)) < 1000 * 60 * 30; // 30 minutes

    if (!force && tip && cacheValid) {
      return;
    }

    setLoading(true);
    setErrorStatus(null);
    try {
      const newTip = await getAITips(data, stats);
      setTip(newTip);
      localStorage.setItem('last_ai_tip', newTip);
      localStorage.setItem('last_ai_fetch_time', now.toString());
    } catch (e: any) {
      if (e.message === 'QUOTA_EXCEEDED') {
        setErrorStatus('QUOTA');
        setTip("Dicas em repouso! O limite de mensagens da IA foi atingido. Tente novamente em alguns minutos.");
      } else {
        setTip("Mantenha o controle das suas finanças e foque no seu lucro!");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTip();
  }, []);

  return (
    <Card className={cn(
      "border-accent-green/20 bg-accent-green/5 shadow-none overflow-hidden relative group transition-colors",
      errorStatus === 'QUOTA' && "border-amber-500/20 bg-amber-500/5"
    )}>
      <CardContent className="p-3">
        <div className="flex items-start gap-3">
          <div className={cn(
            "p-2 rounded-xl shrink-0",
            errorStatus === 'QUOTA' ? "bg-amber-500/10" : "bg-accent-green/10"
          )}>
            <Sparkles className={cn(
              "w-5 h-5 animate-pulse",
              errorStatus === 'QUOTA' ? "text-amber-500" : "text-accent-green"
            )} />
          </div>
          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between">
              <p className={cn(
                "text-[10px] font-bold uppercase tracking-widest",
                errorStatus === 'QUOTA' ? "text-amber-500" : "text-accent-green"
              )}>
                {errorStatus === 'QUOTA' ? 'IA em Pausa' : 'Dica da IA'}
              </p>
              <button 
                onClick={() => fetchTip(true)} 
                disabled={loading}
                className="text-muted-foreground hover:text-accent-green transition-colors disabled:opacity-50"
              >
                <RefreshCw className={cn("w-3 h-3", loading && "animate-spin")} />
              </button>
            </div>
            <AnimatePresence mode="wait">
              <motion.p 
                key={tip}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="text-sm font-medium leading-tight"
              >
                {loading ? "Pensando em uma dica estratégica..." : tip}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
