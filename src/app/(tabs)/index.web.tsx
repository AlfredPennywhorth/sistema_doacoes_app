import { useAuth } from '@/hooks/useAuth';
import { confirmAction } from '@/utils/dialog';
import { getPublicMapCoordinates, groupDonationsByPublicLocation } from '@/utils/publicMapCoordinates';
import { getDonations, getProfile, getWarehouses } from '@/services/databaseService';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

declare global {
  interface Window {
    maplibregl?: any;
    __mapLibreLoadingPromise?: Promise<any>;
  }
}

function categoryColor(cat: string) {
  if (!cat) return '#003366';
  const c = cat.toUpperCase();
  if (c.includes('ALIMENTO')) return '#F59E0B';
  if (c.includes('VESTU')) return '#10B981';
  if (c.includes('MÓVEIS') || c.includes('MOVEIS')) return '#8B5CF6';
  if (c.includes('HOSPITAL')) return '#EF4444';
  if (c.includes('ÓRGÃO') || c.includes('ORGAO')) return '#EC4899';
  if (c.includes('BRANCA')) return '#3B82F6';
  return '#64748b';
}

function categoryIcon(cat: string) {
  if (!cat) return 'volunteer-activism';
  const c = cat.toUpperCase();
  if (c.includes('ALIMENTO')) return 'restaurant';
  if (c.includes('VESTU')) return 'checkroom';
  if (c.includes('MÓVEIS') || c.includes('MOVEIS')) return 'chair';
  if (c.includes('HOSPITAL')) return 'medical-services';
  if (c.includes('ÓRGÃO') || c.includes('ORGAO')) return 'music-note';
  if (c.includes('BRANCA')) return 'kitchen';
  return 'volunteer-activism';
}

// Vetores OpenFreeMap: sem chave e sem acesso direto aos tiles comunitarios do OSM.
const MAPLIBRE_VERSION = '5.24.0';
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// Dois CDNs para o mesmo arquivo/versionamento. A falha em um provedor
// não deve inutilizar a tela. A lista de doações continua disponível.
const MAPLIBRE_CDNS = [
  `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/`,
  `https://cdn.jsdelivr.net/npm/maplibre-gl@${MAPLIBRE_VERSION}/dist/`,
];
const SCRIPT_TIMEOUT_MS = 12000;

function loadMapLibreFrom(src: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.maplibreLoader = 'true';
    let finished = false;
    const done = (error?: Error) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      script.onload = null;
      script.onerror = null;
      if (error) {
        script.remove();
        reject(error);
      } else {
        resolve(window.maplibregl);
      }
    };
    const timeout = window.setTimeout(
      () => done(new Error('Tempo limite para baixar o MapLibre.')),
      SCRIPT_TIMEOUT_MS
    );
    script.onload = () =>
      done(window.maplibregl ? undefined : new Error('MapLibre não inicializou.'));
    script.onerror = () => done(new Error('Falha ao baixar a biblioteca MapLibre.'));
    document.body.appendChild(script);
  });
}

function loadMapLibre(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Mapa web disponível apenas no navegador.'));
  }
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (window.__mapLibreLoadingPromise) return window.__mapLibreLoadingPromise;

  window.__mapLibreLoadingPromise = (async () => {
    // O CSS é necessário para controles, marcadores e apresentação do mapa.
    if (!document.getElementById('maplibre-css')) {
      const css = document.createElement('link');
      css.id = 'maplibre-css';
      css.rel = 'stylesheet';
      css.href = `${MAPLIBRE_CDNS[0]}maplibre-gl.css`;
      css.onerror = () => {
        console.warn('[MapScreenWeb] CSS do MapLibre indisponível no CDN primário.');
        css.onerror = null;
        css.href = `${MAPLIBRE_CDNS[1]}maplibre-gl.css`;
      };
      document.head.appendChild(css);
    }

    for (const base of MAPLIBRE_CDNS) {
      try {
        return await loadMapLibreFrom(`${base}maplibre-gl.js`);
      } catch (error) {
        console.warn('[MapScreenWeb] Falha no provedor de mapa:', base, error);
      }
    }
    throw new Error('Não foi possível carregar o MapLibre nos provedores disponíveis.');
  })().catch((error) => {
    window.__mapLibreLoadingPromise = undefined;
    document.querySelectorAll('script[data-maplibre-loader="true"]')
      .forEach((script) => script.remove());
    throw error;
  });

  return window.__mapLibreLoadingPromise;
}

export default function MapScreenWeb() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [search, setSearch] = useState('');
  const [donations, setDonations] = useState<any[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [donationsError, setDonationsError] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const mapRef = useRef<any>(null);
  const mapContainerRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  const loadData = React.useCallback(async () => {
    setDonationsError(false);
    setSelectedGroupKey(null);
    try {
      const [data, warehouses] = await Promise.all([
        getDonations(null, null, true),
        getWarehouses(),
      ]);
      // Coordenadas exatas só vêm do cadastro institucional do galpão ativo,
      // cuja divulgação foi expressamente autorizada pelo responsável.
      // Não consultar latitude/longitude privadas da tabela items.
      const warehousesById = new Map(
        (warehouses || []).map((warehouse: any) => [warehouse.id, warehouse])
      );
      setDonations((data || []).map((item: any) => ({
        ...item,
        warehouse: item.warehouse_id
          ? (warehousesById.get(item.warehouse_id) || item.warehouse)
          : item.warehouse,
      })));

      if (user) {
        const profile = await getProfile(user.id);
        setIsAdmin(Boolean(profile?.is_admin));
      }
    } catch (error) {
      console.error('[MapScreenWeb] Erro ao carregar dados:', error instanceof Error ? error.message : 'unknown');
      setDonationsError(true);
    }
  }, [user]);

  useFocusEffect(
    React.useCallback(() => {
      loadData();
      // Ao voltar para a aba, o canvas pode estar em branco (a tela fica
      // montada e oculta sob o detalhe). Redimensionar e repintar após o
      // layout ficar visível evita o mapa azul/vazio.
      const frame = requestAnimationFrame(() => {
        mapRef.current?.resize();
        mapRef.current?.triggerRepaint();
      });
      return () => cancelAnimationFrame(frame);
    }, [loadData])
  );

  const filteredDonations = useMemo(() => {
    if (!search.trim()) return donations;
    const s = search.toLowerCase();
    return donations.filter(
      (d) =>
        d.title?.toLowerCase().includes(s) ||
        d.category?.toLowerCase().includes(s) ||
        d.description?.toLowerCase().includes(s)
    );
  }, [donations, search]);

  const donationsWithPublicLocation = useMemo(
    () =>
      filteredDonations.filter(
        (item) => item.status === 'available' && getPublicMapCoordinates(item) !== null
      ),
    [filteredDonations]
  );

  const withoutMappedLocation = useMemo(
    () =>
      filteredDonations.filter(
        (item) =>
          item.status === 'available' &&
          item.warehouse_id &&
          getPublicMapCoordinates(item) === null
      ).length,
    [filteredDonations]
  );

  const locationGroups = useMemo(
    () => groupDonationsByPublicLocation(donationsWithPublicLocation),
    [donationsWithPublicLocation]
  );
  const selectedGroup = locationGroups.find((group) => group.key === selectedGroupKey);
  const visibleDonations = selectedGroup ? selectedGroup.items : filteredDonations;


  useEffect(() => {
    let active = true;
    let mapLoadTimeout: ReturnType<typeof setTimeout> | undefined;
    setMapReady(false);
    setMapError(null);

    loadMapLibre()
      .then((MapLibre) => {
        if (!active || !MapLibre || mapRef.current) return;

        const element = mapContainerRef.current;
        if (!element) return;

        // MapLibre GL JS v5.24 distribuído em UMD não garante a API
        // estática supported(). O erro "supported is not a function"
        // interrompia o mapa antes da criação do objeto.
        if (typeof MapLibre.Map !== 'function') {
          setMapError('Biblioteca do mapa inválida. Tente novamente.');
          return;
        }

        let map: any;
        try {
          map = new MapLibre.Map({
          container: element,
          style: MAP_STYLE,
          center: [-46.6333, -23.5505],
          zoom: 10,
          attributionControl: true,
          });
        } catch (error) {
          console.error('[MapScreenWeb] Erro na criação do mapa:', error);
          setMapError('O navegador não conseguiu inicializar o mapa interativo.');
          return;
        }

        map.addControl(new MapLibre.NavigationControl(), 'top-left');
        mapRef.current = map;

        mapLoadTimeout = setTimeout(() => {
          if (active) setMapError('O mapa demorou para carregar. Tente novamente ou consulte a lista de doações.');
        }, 20000);
        let mapLoaded = false;
        map.once('load', () => {
          mapLoaded = true;
          if (mapLoadTimeout) clearTimeout(mapLoadTimeout);
          if (active) {
            setMapError(null);
            setMapReady(true);
            map.resize();
          }
        });
        map.on('error', (event: any) => {
          console.error('[MapScreenWeb] Falha de recurso do mapa:', event.error);
          // Erro de estilo/fonte antes do primeiro load deixa o mapa azul e
          // vazio: mostrar a mensagem com "Tentar novamente". Erros isolados
          // de tile depois do load não devem esconder um mapa já funcional.
          if (active && !mapLoaded) {
            if (mapLoadTimeout) clearTimeout(mapLoadTimeout);
            setMapError('Não foi possível carregar o mapa. Tente novamente ou consulte a lista de doações.');
          }
        });
        // Se o navegador descartar o contexto WebGL (tela oculta, memória),
        // o canvas apaga e nada repinta: recriar o mapa.
        map.getCanvas()?.addEventListener('webglcontextlost', (event: Event) => {
          event.preventDefault();
          if (active) setMapAttempt((attempt) => attempt + 1);
        });
      })
      .catch((error) => {
        console.error('[MapScreenWeb] Erro ao inicializar mapa:', error);
        if (active) setMapError('Nao foi possivel carregar o mapa. A lista de doacoes continua disponivel.');
      });

    return () => {
      active = false;
      if (mapLoadTimeout) clearTimeout(mapLoadTimeout);
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [mapAttempt]);

  useEffect(() => {
    if (!mapReady || !window.maplibregl || !mapRef.current) return;

    const MapLibre = window.maplibregl;
    const map = mapRef.current;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const coordinates: [number, number][] = [];

    locationGroups.forEach((group) => {
      const [lng, lat] = group.point;
      coordinates.push(group.point);

      // Um único marcador por local. Se houver múltiplas doações no mesmo
      // galpão ou coordenada pública, abre-se uma lista acessível de escolhas.
      const marker = group.items.length === 1
        ? new MapLibre.Marker({ color: categoryColor(group.items[0].category) })
        : new MapLibre.Marker({
            element: (() => {
              const circle = document.createElement('div');
              circle.style.cssText = 'width:42px;height:42px;border-radius:50%;background:#003366;color:#fff;border:3px solid #fff;box-shadow:0 2px 8px #0004;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;cursor:pointer;';
              circle.textContent = String(group.items.length);
              return circle;
            })(),
          });
      marker.setLngLat([lng, lat]).addTo(map);

      const element = marker.getElement();
      element.title = group.items.length === 1
        ? group.items[0].title || 'Ver doação'
        : `Ver ${group.items.length} doações neste local`;
      element.setAttribute('role', 'button');
      element.setAttribute('tabindex', '0');
      element.setAttribute('aria-label', element.title);
      const openMarker = () => {
        if (group.items.length === 1) {
          router.push({ pathname: '/donate/[id]', params: { id: group.items[0].id } });
        } else {
          // Reaproveita a lista rolável da vitrine abaixo do mapa.
          // Não cria outro painel que ultrapasse a altura da tela mobile.
          setSelectedGroupKey(group.key);
        }
      };
      element.addEventListener('click', openMarker);
      element.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openMarker();
        }
      });

      markersRef.current.push(marker);
    });

    if (coordinates.length === 1) {
      map.flyTo({ center: coordinates[0], zoom: 13 });
    } else if (coordinates.length > 1) {
      const bounds = new MapLibre.LngLatBounds(coordinates[0], coordinates[0]);
      coordinates.slice(1).forEach((point) => bounds.extend(point));
      map.fitBounds(bounds, { padding: 40, maxZoom: 14 });
    }
  }, [locationGroups, mapReady, router]);

  const handleLogout = async () => {
    const confirmed = await confirmAction({
      title: 'Sair',
      message: 'Deseja encerrar sua sessão?',
      cancelText: 'Cancelar',
      confirmText: 'Sair',
      destructive: true,
    });
    if (!confirmed) return;

    await signOut();
    router.replace('/auth/login');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topBar}>
        <View style={styles.searchBar}>
          <MaterialIcons name="search" size={20} color="#64748b" />
          <TextInput
            placeholder="Buscar doações..."
            style={styles.searchInput}
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setSelectedGroupKey(null);
            }}
          />
        </View>
        {isAdmin && (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push('/admin/warehouses')}
            accessibilityRole="button"
            accessibilityLabel="Gestão de Galpões"
          >
            <MaterialIcons name="warehouse" size={20} color="#003366" />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push('/help')}
          accessibilityRole="button"
          accessibilityLabel="Central de Ajuda"
        >
          <MaterialIcons name="help-outline" size={20} color="#003366" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Configurações, Privacidade e Conta"
        >
          <MaterialIcons name="settings" size={20} color="#003366" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Sair da conta"
        >
          <MaterialIcons name="logout" size={20} color="#003366" />
        </TouchableOpacity>
      </View>

      <View style={styles.mapCard}>
        <View style={styles.mapHeader}>
          <View>
            <Text style={styles.mapTitle}>Mapa de doações</Text>
            <Text style={styles.mapSubtitle}>
              Exibe somente localização pública aproximada.
            </Text>
          </View>
          <View style={styles.mapCount}>
            <Text style={styles.mapCountText}>{donationsWithPublicLocation.length}</Text>
          </View>
        </View>

        <View ref={(node: any) => { mapContainerRef.current = node; }} style={styles.map} />

        {mapError && (
          <View style={styles.mapMessage}>
            <MaterialIcons name="info-outline" size={18} color="#475569" />
            <Text style={styles.mapMessageText}>{mapError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Tentar carregar mapa novamente"
              onPress={() => setMapAttempt((attempt) => attempt + 1)}
              style={styles.retryMap}
            >
              <Text style={styles.retryMapText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        )}

        {!mapError && mapReady && donationsWithPublicLocation.length === 0 && (
          <View style={styles.mapMessage}>
            <MaterialIcons name="location-off" size={18} color="#475569" />
            <Text style={styles.mapMessageText}>
              {withoutMappedLocation > 0
                ? `${withoutMappedLocation} doação(ões) vinculada(s) a galpão ainda sem coordenadas públicas confirmadas. Consulte Gestão de Galpões.`
                : 'Nenhuma doação filtrada possui localização pública para exibir.'}
            </Text>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.sectionTitle}>Doações disponíveis</Text>
        {selectedGroup && !donationsError && (
          <View style={styles.locationFilter}>
            <View style={{ flex: 1 }}>
              <Text style={styles.locationFilterTitle}>Local selecionado no mapa</Text>
              <Text style={styles.locationFilterCount}>
                {selectedGroup.items.length} {selectedGroup.items.length === 1 ? 'doação disponível' : 'doações disponíveis'} neste local
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Limpar filtro de local e mostrar todas as doações"
              onPress={() => setSelectedGroupKey(null)}
              style={styles.clearLocationFilter}
            >
              <MaterialIcons name="close" size={16} color="#003366" />
              <Text style={styles.clearLocationFilterText}>Mostrar todas</Text>
            </TouchableOpacity>
          </View>
        )}
        {donationsError ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.emptyText}>Não foi possível carregar as doações. Tente novamente.</Text>
            <TouchableOpacity onPress={loadData} accessibilityRole="button">
              <Text style={styles.title}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        ) : visibleDonations.length === 0 ? (
          <Text style={styles.emptyText}>Nenhuma doação encontrada.</Text>
        ) : (
          visibleDonations.map((item) => {
            const isReserved = item.status === 'reserved';
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.card, isReserved ? styles.cardReserved : styles.cardAvailable]}
                onPress={() => router.push({ pathname: '/donate/[id]', params: { id: item.id } })}
              >
                <View style={[styles.badge, { backgroundColor: `${categoryColor(item.category)}20` }]}>
                  <MaterialIcons name={categoryIcon(item.category)} size={18} color={categoryColor(item.category)} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.title}>{item.title}</Text>
                    <View style={[styles.statusPill, isReserved ? styles.statusPillReserved : styles.statusPillAvailable]}>
                      <Text style={styles.statusPillText}>{isReserved ? 'RESERVADO' : 'DISPONÍVEL'}</Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>{item.category}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color="#94a3b8" />
              </TouchableOpacity>
            );
          })
        )}
        <View style={styles.legalFooter}>
          <TouchableOpacity onPress={() => router.push('/help')} accessibilityRole="link">
            <Text style={styles.legalLink}>Ajuda</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>•</Text>
          <TouchableOpacity onPress={() => router.push('/privacy')} accessibilityRole="link">
            <Text style={styles.legalLink}>Privacidade</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>•</Text>
          <TouchableOpacity onPress={() => router.push('/delete-account')} accessibilityRole="link">
            <Text style={styles.legalLink}>Excluir conta</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, marginLeft: 8, color: '#0f172a' },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCard: {
    marginHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
  mapHeader: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
  },
  mapTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  mapSubtitle: { marginTop: 3, fontSize: 12, color: '#64748b' },
  mapCount: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e0f2fe',
  },
  mapCountText: { color: '#0369a1', fontWeight: '700' },
  map: { width: '100%', height: 340, backgroundColor: '#e2e8f0' },
  mapMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
  },
  mapMessageText: { flex: 1, color: '#475569', fontSize: 13 },
  retryMap: { paddingVertical: 8, paddingHorizontal: 10, backgroundColor: '#e0f2fe', borderRadius: 8 },
  retryMapText: { color: '#0369a1', fontSize: 12, fontWeight: '700' },
  locationFilter: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 10, backgroundColor: '#e0f2fe', padding: 12,
  },
  locationFilterTitle: { color: '#003366', fontWeight: '700', fontSize: 13 },
  locationFilterCount: { color: '#475569', fontSize: 12, marginTop: 3 },
  clearLocationFilter: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    padding: 8, borderRadius: 8, backgroundColor: '#fff',
  },
  clearLocationFilterText: { color: '#003366', fontWeight: '700', fontSize: 12 },
  list: { padding: 12, paddingBottom: 32, gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  emptyText: { color: '#64748b', paddingVertical: 18 },
  card: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 5,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
  },
  cardAvailable: {
    borderLeftColor: '#16a34a',
  },
  cardReserved: {
    borderLeftColor: '#dc2626',
    backgroundColor: '#fef2f2',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusPillAvailable: {
    backgroundColor: '#16a34a',
  },
  statusPillReserved: {
    backgroundColor: '#dc2626',
  },
  statusPillText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#0f172a', fontWeight: '700' },
  meta: { color: '#64748b', marginTop: 2, fontSize: 12 },
  legalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  legalLink: { color: '#003366', fontSize: 12, fontWeight: '600' },
  legalDot: { color: '#94a3b8', fontSize: 12 },
});
