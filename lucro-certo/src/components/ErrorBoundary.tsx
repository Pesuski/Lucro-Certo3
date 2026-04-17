
import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './ui/button';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let errorMessage = "Ocorreu um erro inesperado.";
      
      try {
        // Check if it's a Firestore error JSON
        if (this.state.error?.message.startsWith('{')) {
          const errInfo = JSON.parse(this.state.error.message);
          if (errInfo.error.includes('permission-denied')) {
            errorMessage = "Você não tem permissão para acessar estes dados. Verifique se está logado corretamente.";
          } else if (errInfo.error.includes('quota-exceeded')) {
            errorMessage = "Limite de uso do banco de dados atingido. Tente novamente amanhã.";
          }
        }
      } catch (e) {
        // Fallback to default message
      }

      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-card border border-border rounded-3xl p-8 text-center space-y-6 shadow-xl">
            <div className="flex justify-center">
              <div className="p-4 bg-accent-red/10 rounded-full">
                <AlertCircle className="w-12 h-12 text-accent-red" />
              </div>
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-serif italic font-bold">Ops! Algo deu errado</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {errorMessage}
              </p>
            </div>
            <Button 
              className="w-full rounded-2xl bg-accent-green text-background font-bold hover:bg-accent-green/90 h-12"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="w-4 h-4 mr-2" /> Recarregar Aplicativo
            </Button>
            {process.env.NODE_ENV === 'development' && this.state.error && (
              <pre className="mt-4 p-4 bg-black/10 rounded-lg text-[10px] text-left overflow-auto max-h-40 text-muted-foreground">
                {this.state.error.stack}
              </pre>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
