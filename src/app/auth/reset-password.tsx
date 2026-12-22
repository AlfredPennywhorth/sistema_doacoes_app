import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function ResetPasswordScreen() {
    const router = useRouter();
    const { user, loading: authLoading, updatePassword } = useAuth();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    // O link do e-mail cria uma sessão de recuperação; se a autenticação
    // terminou de carregar e não há usuário, o link está expirado/inválido
    // (ou a tela foi aberta diretamente, sem o link).
    const [linkChecked, setLinkChecked] = useState(false);

    useEffect(() => {
        if (!authLoading) {
            // Pequena espera para a sessão do link ser detectada na URL.
            const timer = setTimeout(() => setLinkChecked(true), 800);
            return () => clearTimeout(timer);
        }
    }, [authLoading]);

    const linkInvalid = linkChecked && !user && !success;

    const handleReset = async () => {
        if (password.length < 6) {
            setError('A nova senha precisa ter pelo menos 6 caracteres.');
            return;
        }
        if (password !== confirmPassword) {
            setError('As senhas não conferem. Digite a mesma senha nos dois campos.');
            return;
        }
        setLoading(true);
        setError(null);
        const { error } = await updatePassword(password);
        setLoading(false);
        if (error) {
            setError('Não foi possível redefinir a senha. O link pode ter expirado; peça um novo link na tela de login.');
        } else {
            setSuccess(true);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    {/* Top App Bar */}
                    <View style={styles.appBar}>
                        <TouchableOpacity
                            onPress={() => router.replace('/auth/login')}
                            style={styles.backBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Voltar para o login"
                        >
                            <MaterialIcons name="arrow-back-ios" size={20} color="#0f172a" />
                        </TouchableOpacity>
                        <Text style={styles.appBarTitle}>Redefinir senha</Text>
                        <View style={styles.helpBtn} />
                    </View>

                    <View style={styles.headerArea}>
                        <Text style={styles.title}>Nova senha</Text>
                        <Text style={styles.subtitle}>
                            {success
                                ? 'Senha redefinida com sucesso.'
                                : linkInvalid
                                    ? 'Este link de redefinição está expirado ou inválido.'
                                    : 'Defina uma nova senha para a sua conta.'}
                        </Text>
                    </View>

                    {success ? (
                        <View style={styles.formContainer}>
                            <Text style={styles.infoText}>
                                Agora você já pode usar a nova senha para entrar.
                            </Text>
                            <TouchableOpacity
                                style={styles.loginBtn}
                                onPress={() => router.replace('/(tabs)')}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel="Ir para o aplicativo"
                            >
                                <Text style={styles.loginBtnText}>Ir para o aplicativo</Text>
                            </TouchableOpacity>
                        </View>
                    ) : linkInvalid ? (
                        <View style={styles.formContainer}>
                            <Text style={styles.infoText}>
                                Volte à tela de login, toque em &quot;Esqueceu a senha?&quot; e peça um novo link.
                            </Text>
                            <TouchableOpacity
                                style={styles.loginBtn}
                                onPress={() => router.replace('/auth/login')}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel="Voltar para o login"
                            >
                                <Text style={styles.loginBtnText}>Voltar para o login</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.formContainer}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Nova senha</Text>
                                <View style={styles.passwordContainer}>
                                    <TextInput
                                        style={styles.passwordInput}
                                        placeholder="••••••••"
                                        placeholderTextColor="#94a3b8"
                                        secureTextEntry={!showPassword}
                                        value={password}
                                        onChangeText={setPassword}
                                        autoCapitalize="none"
                                    />
                                    <TouchableOpacity style={styles.visibilityBtn} onPress={() => setShowPassword(!showPassword)}>
                                        <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={20} color="#94a3b8" />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Confirmar nova senha</Text>
                                <View style={styles.passwordContainer}>
                                    <TextInput
                                        style={styles.passwordInput}
                                        placeholder="••••••••"
                                        placeholderTextColor="#94a3b8"
                                        secureTextEntry={!showPassword}
                                        value={confirmPassword}
                                        onChangeText={setConfirmPassword}
                                        autoCapitalize="none"
                                    />
                                </View>
                            </View>

                            {error && <Text style={styles.errorText}>{error}</Text>}

                            <TouchableOpacity
                                style={[styles.loginBtn, loading && { opacity: 0.7 }]}
                                onPress={handleReset}
                                disabled={loading}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel="Salvar nova senha"
                            >
                                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginBtnText}>Salvar nova senha</Text>}
                            </TouchableOpacity>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f6f6f8',
    },
    scrollContent: {
        flexGrow: 1,
        minHeight: '100%',
    },
    appBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backBtn: {
        width: 48,
        height: 48,
        justifyContent: 'center',
    },
    appBarTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 18,
        fontWeight: 'bold',
        color: '#0f172a',
    },
    helpBtn: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerArea: {
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 40,
        paddingBottom: 32,
    },
    title: {
        fontSize: 30,
        fontWeight: 'bold',
        color: '#0f172a',
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 14,
        color: '#475569',
        marginTop: 8,
        textAlign: 'center',
    },
    formContainer: {
        paddingHorizontal: 24,
        gap: 16,
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#0f172a',
        marginLeft: 4,
    },
    passwordContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        height: 56,
    },
    passwordInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 16,
        fontSize: 16,
        color: '#0f172a',
    },
    visibilityBtn: {
        paddingHorizontal: 16,
        height: '100%',
        justifyContent: 'center',
    },
    loginBtn: {
        height: 56,
        backgroundColor: '#143db8',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 16,
        shadowColor: '#143db8',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
    },
    loginBtnText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    errorText: {
        color: '#dc2626',
        fontSize: 13,
        textAlign: 'center',
        marginBottom: 8,
    },
    infoText: {
        color: '#475569',
        fontSize: 14,
        textAlign: 'center',
        marginBottom: 8,
    },
});
