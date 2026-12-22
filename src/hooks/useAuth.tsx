import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { supabase } from '@/config/supabase';
import type { Session, User } from '@supabase/supabase-js';

interface AuthContextType {
    user: User | null;
    session: Session | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<{ error: string | null }>;
    signInWithGoogle: () => Promise<{ error: string | null }>;
    signUp: (email: string, password: string, name: string, phone: string) => Promise<{ error: string | null }>;
    resetPassword: (email: string) => Promise<{ error: string | null }>;
    updatePassword: (password: string) => Promise<{ error: string | null }>;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

// Origem atual na web (produção ou teste local), usada como destino de
// retorno dos fluxos de OAuth e de redefinição de senha.
function getWebOrigin(): string | null {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return window.location.origin;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Busca sessão inicial
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            setUser(session?.user ?? null);
            setLoading(false);
        });

        // Escuta mudanças de autenticação
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
    };

    const signInWithGoogle = async () => {
        const origin = getWebOrigin();
        if (!origin) {
            return {
                error: 'O login com Google está disponível na versão web por enquanto. No aplicativo, use e-mail e senha.',
            };
        }
        // Na web, o Supabase redireciona para o Google e volta para a
        // origem atual; o supabase-js detecta a sessão na URL de retorno
        // e o onAuthStateChange acima atualiza o usuário.
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: origin },
        });
        return { error: error?.message ?? null };
    };

    const signUp = async (email: string, password: string, name: string, phone: string) => {
        const { error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { name, phone } },
        });
        return { error: error?.message ?? null };
    };

    const resetPassword = async (email: string) => {
        const origin = getWebOrigin();
        // No nativo não há origem web; o link do e-mail leva à página de
        // redefinição da versão web publicada, que conclui a troca de senha.
        const redirectTo = `${origin ?? 'https://sistema-doacoes-app.pages.dev'}/auth/reset-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        return { error: error?.message ?? null };
    };

    const updatePassword = async (password: string) => {
        const { error } = await supabase.auth.updateUser({ password });
        return { error: error?.message ?? null };
    };

    const signOut = async () => {
        try {
            await supabase.auth.signOut();
        } catch (error) {
            console.error('[useAuth] Erro ao encerrar sessão:', error);
        } finally {
            setSession(null);
            setUser(null);
        }
    };

    return (
        <AuthContext.Provider value={{ user, session, loading, signIn, signInWithGoogle, signUp, resetPassword, updatePassword, signOut }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
