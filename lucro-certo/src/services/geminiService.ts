import { GoogleGenAI } from "@google/genai";
import { AppData } from "../types";

const getAI = () => {
  const apiKey = typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : undefined;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not defined");
  }
  return new GoogleGenAI({ apiKey });
};

export async function getAITips(data: AppData, stats: any) {
  const prompt = `
    Você é um assistente financeiro inteligente para o app "Lucro Certo".
    Seu objetivo é dar dicas diretas, curtas e guiar o usuário sobre o que fazer com base nos dados dele.
    
    DADOS ATUAIS:
    - Saldo Negócio: R$ ${stats.businessBalance}
    - Saldo Pessoal: R$ ${stats.personalBalance}
    - Lucro Mensal: R$ ${stats.monthlyProfit}
    - Receita Mensal: R$ ${stats.monthlyRevenue}
    - Gastos Mensais: R$ ${stats.monthlyExpenses}
    - Meta Mensal: R$ ${data.monthlyGoal}
    - Dívidas a Pagar: R$ ${stats.toPay}
    - Dívidas a Receber: R$ ${stats.toReceive}
    - Checklist Pendente: ${data.tasks.filter(t => !t.completed).length} tarefas
    
    INSTRUÇÕES:
    - Seja extremamente curto e direto (máximo 2 frases).
    - Dê uma dica prática ou faça uma pergunta provocativa sobre as finanças.
    - Use um tom motivador mas realista.
    - Se houver prejuízo, foque em redução de custos.
    - Se houver lucro, foque em reinvestimento ou metas.
    - Se houver muitas dívidas a receber, sugira cobrança.
    
    Responda apenas com a dica/pergunta.
  `;
  
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Continue focado no seu lucro!";
  } catch (error: any) {
    if (error?.message?.includes('429') || error?.status === 429 || error?.message?.includes('RESOURCE_EXHAUSTED')) {
      throw new Error("QUOTA_EXCEEDED");
    }
    console.error("Erro ao buscar dicas da IA:", error);
    return "Mantenha o controle das suas vendas hoje!";
  }
}
