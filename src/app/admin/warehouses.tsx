import { useAuth } from '@/hooks/useAuth';
import { createWarehouse, getProfile, getWarehouses, updateWarehouse } from '@/services/databaseService';
import { geocodePublicWarehouse, type WarehouseGeocodeCandidate } from '@/utils/warehouseGeocoding';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Linking,
    Modal,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AdminWarehouses() {
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    // Guarda de interface para administradores. Não substitui as políticas RLS no banco de dados.
    const [checkingAdmin, setCheckingAdmin] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);

    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);

    // Form state
    const [editId, setEditId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [address, setAddress] = useState('');
    const [latitudeInput, setLatitudeInput] = useState('');
    const [longitudeInput, setLongitudeInput] = useState('');
    const [coordinatesDirty, setCoordinatesDirty] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [geocoding, setGeocoding] = useState(false);
    const [geocodeResults, setGeocodeResults] = useState<WarehouseGeocodeCandidate[]>([]);
    const [confirmedLocation, setConfirmedLocation] = useState<WarehouseGeocodeCandidate | null>(null);
    const [originalAddress, setOriginalAddress] = useState('');
    const [originalHasLocation, setOriginalHasLocation] = useState(false);
    const [formMessage, setFormMessage] = useState<string | null>(null);
    const requestVersion = useRef(0);
    const activeModalRef = useRef(false);
    const currentAddressRef = useRef('');

    const invalidateGeocoding = () => {
        requestVersion.current += 1;
        setGeocodeResults([]);
        setConfirmedLocation(null);
        setGeocoding(false);
    };

    const closeEditor = () => {
        activeModalRef.current = false;
        invalidateGeocoding();
        setFormMessage(null);
        setModalVisible(false);
    };

    const openEditor = (newAddress: string) => {
        invalidateGeocoding();
        currentAddressRef.current = newAddress;
        activeModalRef.current = true;
        setFormMessage(null);
        setModalVisible(true);
    };

    // Gravação de coordenadas liberada por padrão após validação do backup/P0.
    // Pode ser bloqueada explicitamente em homologação com EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE=false.
    const geocodingSaveEnabled = process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE !== 'false';

    const load = useCallback(async () => {
        setLoading(true);
        const data = await getWarehouses(true); // Include inactive
        setWarehouses(data);
        setLoading(false);
    }, []);

    const userId = user?.id ?? null;
    const isVerifiedAdmin = Boolean(userId && isAdmin && verifiedUserId === userId);

    useEffect(() => {
        let active = true;
        if (authLoading) return;

        if (!userId) {
            setIsAdmin(false);
            setVerifiedUserId(null);
            setCheckingAdmin(false);
            setLoading(false);
            return;
        }

        const verifyAdmin = async () => {
            setCheckingAdmin(true);
            setIsAdmin(false);
            setVerifiedUserId(null);
            try {
                const profile = await getProfile(userId);
                if (!active) return;
                const admin = Boolean(profile?.is_admin);
                setIsAdmin(admin);
                setVerifiedUserId(userId);
                setCheckingAdmin(false);
                if (admin) {
                    await load();
                } else {
                    setLoading(false);
                }
            } catch {
                if (!active) return;
                setIsAdmin(false);
                setVerifiedUserId(userId);
                setCheckingAdmin(false);
                setLoading(false);
            }
        };

        verifyAdmin();
        return () => {
            active = false;
        };
    }, [authLoading, userId, load]);

    const searchLocation = async () => {
        if (!isVerifiedAdmin || geocoding || submitting || !activeModalRef.current) return;
        const searchedAddress = currentAddressRef.current;
        const version = ++requestVersion.current;
        const stillCurrent = () =>
            activeModalRef.current &&
            requestVersion.current === version &&
            currentAddressRef.current === searchedAddress;
        setGeocoding(true);
        setConfirmedLocation(null);
        setGeocodeResults([]);
        setFormMessage(null);
        try {
            const candidates = await geocodePublicWarehouse(searchedAddress);
            if (!stillCurrent()) return;
            setGeocodeResults(candidates);
            if (!candidates.length) {
                setFormMessage('Localização não encontrada. Confira o endereço e pesquise novamente.');
            }
        } catch (error) {
            if (!stillCurrent()) return;
            setFormMessage(error instanceof Error ? error.message : 'Não foi possível localizar o endereço.');
        } finally {
            if (stillCurrent()) setGeocoding(false);
        }
    };

    const openLocationPreview = (candidate: WarehouseGeocodeCandidate) => {
        // Link público para conferência visual. Não inclui endereço residencial.
        const url = `https://www.openstreetmap.org/?mlat=${candidate.latitude}&mlon=${candidate.longitude}#map=17/${candidate.latitude}/${candidate.longitude}`;
        Linking.openURL(url);
    };

    const parseCoordinate = (raw: string): number | null => {
        const normalized = raw.trim().replace(',', '.');
        if (!normalized) return null;
        const parsed = Number(normalized);
        return Number.isFinite(parsed) ? parsed : null;
    };

    const handleLatitudeChange = (value: string) => {
        setFormMessage(null);
        setConfirmedLocation(null);
        setCoordinatesDirty(true);
        // Aceita colar par "lat, lng" no formato inequívoco do Google Maps (ambos com ponto decimal, ex.: "-23.5612, -46.5973").
        // Não divide números com vírgula decimal (ex.: "-23,5612").
        const pairMatch = value.trim().match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
        if (pairMatch) {
            setLatitudeInput(pairMatch[1]);
            setLongitudeInput(pairMatch[2]);
            return;
        }
        setLatitudeInput(value);
    };

    const handleLongitudeChange = (value: string) => {
        setFormMessage(null);
        setConfirmedLocation(null);
        setCoordinatesDirty(true);
        setLongitudeInput(value);
    };

    const parsedManualLat = parseCoordinate(latitudeInput);
    const parsedManualLng = parseCoordinate(longitudeInput);
    const hasValidManualCoords =
        parsedManualLat !== null &&
        parsedManualLng !== null &&
        parsedManualLat >= -90 &&
        parsedManualLat <= 90 &&
        parsedManualLng >= -180 &&
        parsedManualLng <= 180;

    const handleSave = async () => {
        if (!isVerifiedAdmin) return;

        if (!name.trim() || !address.trim()) {
            setFormMessage('Preencha o nome do local e o endereço completo.');
            return;
        }

        const hasLatText = latitudeInput.trim().length > 0;
        const hasLngText = longitudeInput.trim().length > 0;

        let resolvedCoordinates: { latitude: number; longitude: number } | null = null;
        if (confirmedLocation) {
            resolvedCoordinates = {
                latitude: confirmedLocation.latitude,
                longitude: confirmedLocation.longitude,
            };
        } else if (coordinatesDirty && (hasLatText || hasLngText)) {
            if (!hasLatText || !hasLngText) {
                setFormMessage('Informe tanto a latitude quanto a longitude, ou deixe ambos em branco.');
                return;
            }
            if (!hasValidManualCoords || parsedManualLat === null || parsedManualLng === null) {
                setFormMessage('Coordenadas inválidas. Use formato decimal (ex.: -23.5612 e -46.5973).');
                return;
            }
            resolvedCoordinates = {
                latitude: parsedManualLat,
                longitude: parsedManualLng,
            };
        }

        if (resolvedCoordinates && !geocodingSaveEnabled) {
            setFormMessage('Gravação de coordenadas bloqueada até a aprovação do backup completo do Supabase.');
            return;
        }
        if (editId && address.trim() !== originalAddress.trim() && !resolvedCoordinates && originalHasLocation) {
            setFormMessage('O endereço mudou. Pesquise ou informe as novas coordenadas antes de salvar, para não manter coordenadas antigas.');
            return;
        }

        const coordinates = resolvedCoordinates && geocodingSaveEnabled
            ? resolvedCoordinates
            : {};
        setSubmitting(true);
        let res;
        if (editId) {
            res = await updateWarehouse(editId, { name, address, ...coordinates });
        } else {
            res = await createWarehouse({ name, address, is_active: true, ...coordinates });
        }
        setSubmitting(false);

        if (res.success) {
            closeEditor();
            resetForm();
            load();
        } else {
            setFormMessage('Não foi possível salvar o galpão. Confira os dados e tente novamente.');
        }
    };

    const resetForm = () => {
        setEditId(null);
        setName('');
        setAddress('');
        setLatitudeInput('');
        setLongitudeInput('');
        setCoordinatesDirty(false);
        setOriginalAddress('');
        setOriginalHasLocation(false);
        invalidateGeocoding();
        setFormMessage(null);
    };

    const handleToggleActive = async (item: any) => {
        if (!isVerifiedAdmin) return;
        const res = await updateWarehouse(item.id, { is_active: !item.is_active });
        if (res.success) load();
    };

    if (authLoading || checkingAdmin || (userId && verifiedUserId !== userId)) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.guardContainer}>
                    <ActivityIndicator size="large" color="#003366" />
                    <Text style={styles.guardSubtitle}>Verificando permissões de administrador...</Text>
                </View>
            </SafeAreaView>
        );
    }

    if (!user || !isVerifiedAdmin) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                        <MaterialIcons name="arrow-back" size={24} color="#003366" />
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Gestão de Galpões</Text>
                        <Text style={styles.headerSub}>Área administrativa</Text>
                    </View>
                </View>
                <View style={styles.guardContainer}>
                    <MaterialIcons name="lock-outline" size={56} color="#94a3b8" />
                    <Text style={styles.guardTitle}>Acesso restrito a administradores</Text>
                    <Text style={styles.guardSubtitle}>
                        Você não possui permissão para gerenciar galpões institucionais.
                    </Text>
                    <TouchableOpacity
                        accessibilityRole="button"
                        style={styles.guardBackBtn}
                        onPress={() => router.back()}
                    >
                        <Text style={styles.guardBackBtnText}>Voltar</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const renderWarehouse = ({ item }: { item: any }) => (
        <View style={[styles.card, !item.is_active && styles.cardInactive]}>
            <View style={styles.cardInfo}>
                <Text style={[styles.cardTitle, !item.is_active && styles.textMuted]}>{item.name}</Text>
                <Text style={[styles.cardAddress, !item.is_active && styles.textMuted]}>{item.address}</Text>
            </View>
            <View style={styles.cardActions}>
                <Switch
                    value={item.is_active}
                    onValueChange={() => handleToggleActive(item)}
                    trackColor={{ false: '#cbd5e1', true: '#003366' }}
                />
                <TouchableOpacity
                    style={styles.editBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${item.name}`}
                    onPress={() => {
                        const hasCoords =
                            item.latitude !== null &&
                            item.latitude !== undefined &&
                            item.longitude !== null &&
                            item.longitude !== undefined &&
                            Number.isFinite(Number(item.latitude)) &&
                            Number.isFinite(Number(item.longitude));
                        setEditId(item.id);
                        setName(item.name);
                        setAddress(item.address);
                        setLatitudeInput(hasCoords ? String(item.latitude) : '');
                        setLongitudeInput(hasCoords ? String(item.longitude) : '');
                        setCoordinatesDirty(false);
                        setOriginalAddress(item.address || '');
                        setOriginalHasLocation(hasCoords);
                        openEditor(item.address || '');
                    }}
                >
                    <MaterialIcons name="edit" size={20} color="#64748b" />
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <MaterialIcons name="arrow-back" size={24} color="#003366" />
                </TouchableOpacity>
                <View>
                    <Text style={styles.headerTitle}>Gestão de Galpões</Text>
                    <Text style={styles.headerSub}>Almoxarifados e pontos de estocagem</Text>
                </View>
            </View>

            {loading ? (
                <ActivityIndicator size="large" color="#003366" style={{ marginTop: 40 }} />
            ) : (
                <FlatList
                    data={warehouses}
                    keyExtractor={(item) => item.id}
                    renderItem={renderWarehouse}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={styles.emptyText}>Nenhum galpão cadastrado.</Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={styles.fab}
                accessibilityRole="button"
                accessibilityLabel="Adicionar novo galpão"
                onPress={() => {
                    resetForm();
                    openEditor('');
                }}
            >
                <MaterialIcons name="add" size={28} color="#fff" />
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={closeEditor}
            >
                <View style={styles.modalOverlay}>
                    <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>{editId ? 'Editar Galpão' : 'Novo Galpão'}</Text>

                            <Text style={styles.label}>Nome do Local</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Ex: Almoxarifado Central"
                                value={name}
                                onChangeText={setName}
                            />

                            <Text style={styles.label}>Endereço Completo</Text>
                            <TextInput
                                style={[styles.input, { height: 80 }]}
                                placeholder="Rua, número, bairro..."
                                multiline
                                value={address}
                                onChangeText={(value) => {
                                    currentAddressRef.current = value;
                                    setAddress(value);
                                    invalidateGeocoding();
                                    setCoordinatesDirty(false);
                                    setLatitudeInput('');
                                    setLongitudeInput('');
                                    setFormMessage(null);
                                }}
                            />

                            <TouchableOpacity
                                style={styles.geocodeButton}
                                accessibilityRole="button"
                                disabled={geocoding || address.trim().length < 10}
                                onPress={searchLocation}
                            >
                                {geocoding ? <ActivityIndicator color="#003366" /> :
                                    <MaterialIcons name="place" size={20} color="#003366" />}
                                <Text style={styles.geocodeButtonText}>
                                    {geocoding ? 'Pesquisando posição...' : 'Buscar posição pelo endereço'}
                                </Text>
                            </TouchableOpacity>
                            <Text style={styles.geocodeHelp}>
                                Localização: Powered by Geoapify | © OpenStreetMap contributors. Verifique o ponto antes de confirmar.
                                Esta consulta é feita apenas quando você solicita.
                            </Text>
                            {formMessage && (
                                <Text accessibilityRole="alert" style={styles.formMessage}>{formMessage}</Text>
                            )}
                            {geocodeResults.length > 0 && (
                                <ScrollView style={styles.geocodeList} nestedScrollEnabled>
                                    {geocodeResults.map((candidate, index) => (
                                        <View key={`${candidate.latitude}-${candidate.longitude}-${index}`} style={styles.geocodeResult}>
                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityLabel={`Selecionar localização ${candidate.label}`}
                                                onPress={() => {
                                                    setConfirmedLocation(candidate);
                                                    setLatitudeInput(candidate.latitude.toFixed(6));
                                                    setLongitudeInput(candidate.longitude.toFixed(6));
                                                    setCoordinatesDirty(true);
                                                }}
                                                style={styles.geocodeChoice}
                                            >
                                                <MaterialIcons
                                                    name={confirmedLocation === candidate ? 'radio-button-checked' : 'radio-button-unchecked'}
                                                    size={20}
                                                    color="#003366"
                                                />
                                                <Text style={styles.geocodeLabel}>{candidate.label}</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                accessibilityRole="link"
                                                accessibilityLabel="Conferir posição no OpenStreetMap"
                                                onPress={() => openLocationPreview(candidate)}
                                                style={styles.mapLink}
                                            >
                                                <MaterialIcons name="open-in-new" size={18} color="#003366" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </ScrollView>
                            )}
                            {confirmedLocation && (
                                <Text style={styles.locationConfirm}>
                                    Posição selecionada: {confirmedLocation.latitude.toFixed(6)}, {confirmedLocation.longitude.toFixed(6)}
                                </Text>
                            )}

                            <Text style={[styles.label, { marginTop: 14 }]}>Coordenadas manuais (opcional)</Text>
                            <Text style={styles.geocodeHelp}>
                                Você pode digitar ou colar diretamente do Google Maps (ex.: -23.5612, -46.5973).
                            </Text>
                            <View style={styles.coordsRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.coordFieldLabel}>Latitude</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Ex: -23.5612"
                                        keyboardType="numbers-and-punctuation"
                                        value={latitudeInput}
                                        onChangeText={handleLatitudeChange}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.coordFieldLabel}>Longitude</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Ex: -46.5973"
                                        keyboardType="numbers-and-punctuation"
                                        value={longitudeInput}
                                        onChangeText={handleLongitudeChange}
                                    />
                                </View>
                            </View>
                            {hasValidManualCoords && parsedManualLat !== null && parsedManualLng !== null && (
                                <TouchableOpacity
                                    style={styles.previewCoordBtn}
                                    accessibilityRole="link"
                                    onPress={() =>
                                        openLocationPreview({
                                            label: name || address,
                                            latitude: parsedManualLat,
                                            longitude: parsedManualLng,
                                        })
                                    }
                                >
                                    <MaterialIcons name="open-in-new" size={16} color="#003366" />
                                    <Text style={styles.previewCoordText}>Conferir ponto no OpenStreetMap</Text>
                                </TouchableOpacity>
                            )}
                            {!geocodingSaveEnabled && (
                                <Text style={styles.geocodeGate}>
                                    Homologação: a gravação de coordenadas está bloqueada até a validação do backup do banco.
                                </Text>
                            )}

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={closeEditor}
                                >
                                    <Text style={styles.cancelBtnText}>Cancelar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.saveBtn}
                                    onPress={handleSave}
                                    disabled={submitting}
                                >
                                    {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Salvar</Text>}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    backBtn: { marginRight: 16 },
    headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#003366' },
    headerSub: { fontSize: 12, color: '#64748b' },

    guardContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 12
    },
    guardTitle: { fontSize: 18, fontWeight: 'bold', color: '#0f172a', textAlign: 'center' },
    guardSubtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', maxWidth: 340 },
    guardBackBtn: {
        marginTop: 8,
        paddingVertical: 12,
        paddingHorizontal: 24,
        backgroundColor: '#003366',
        borderRadius: 12
    },
    guardBackBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

    list: { padding: 16 },
    card: {
        flexDirection: 'row',
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 16,
        marginBottom: 12,
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4
    },
    cardInactive: { backgroundColor: '#f1f5f9', borderStyle: 'dotted', borderWidth: 1, borderColor: '#cbd5e1' },
    cardInfo: { flex: 1 },
    cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
    cardAddress: { fontSize: 13, color: '#64748b', marginTop: 4 },
    textMuted: { color: '#94a3b8' },
    cardActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    editBtn: { padding: 8 },

    fab: {
        position: 'absolute', bottom: 30, right: 30,
        width: 60, height: 60, borderRadius: 30,
        backgroundColor: '#003366', alignItems: 'center', justifyContent: 'center',
        elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6
    },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
    modalScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 16 },
    modalContent: { backgroundColor: '#fff', borderRadius: 24, padding: 24 },
    geocodeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderColor: '#93c5fd', borderWidth: 1, borderRadius: 10, padding: 12, backgroundColor: '#eff6ff', marginTop: 12 },
    geocodeButtonText: { color: '#003366', fontWeight: '700' },
    geocodeHelp: { fontSize: 12, color: '#64748b', marginTop: 8 },
    geocodeList: { maxHeight: 200, marginTop: 10 },
    geocodeResult: { flexDirection: 'row', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, padding: 8, marginBottom: 6, alignItems: 'center' },
    geocodeChoice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    geocodeLabel: { flex: 1, fontSize: 12, color: '#0f172a' },
    mapLink: { padding: 10 },
    locationConfirm: { fontSize: 12, color: '#065f46', marginTop: 8 },
    coordsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    coordFieldLabel: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 6, marginBottom: 4 },
    previewCoordBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6, marginBottom: 8, alignSelf: 'flex-start' },
    previewCoordText: { color: '#003366', fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
    geocodeGate: { fontSize: 12, color: '#92400e', marginTop: 8, marginBottom: 4 },
    formMessage: { color: '#991b1b', backgroundColor: '#fef2f2', padding: 10, borderRadius: 8, marginTop: 10, fontSize: 13 },
    modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#003366', marginBottom: 20 },
    label: { fontSize: 14, fontWeight: 'bold', color: '#64748b', marginBottom: 8 },
    input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 12, marginBottom: 16, fontSize: 15 },
    modalActions: { flexDirection: 'row', gap: 12, marginTop: 10 },
    cancelBtn: { flex: 1, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
    saveBtn: { flex: 1, height: 50, backgroundColor: '#003366', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    saveBtnText: { color: '#fff', fontWeight: 'bold' },

    empty: { alignItems: 'center', marginTop: 100 },
    emptyText: { color: '#94a3b8' }
});
