import { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { Stack, useRouter } from 'expo-router';

import {
  Map,
  Camera,
  Marker,
} from '@maplibre/maplibre-react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

import { useProducts } from '@/hooks/use-products';

import { useCartStore } from '@/stores/cart.store';

/* ---------------- Constants ---------------- */

const API_URL = 'https://lajustaunlp.com.ar/api/general/active';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const INITIAL_CENTER: [number, number] = [
  -57.9544,
  -34.9214,
];

/* ---------------- Types ---------------- */

type NodeAddress = {
  street?: string;
  number?: string;
  betweenStreets?: string;
  latitude?: number | string;
  longitude?: number | string;
};

type PickupNode = {
  id: number;
  name: string;
  address: NodeAddress;
  phone?: string | null;
  deletedAt?: string | null;
  hasFridge: boolean;
};

type ActiveNode = {
  id: number;
  node: PickupNode;
  day: string;
  dateTimeFrom: string;
  dateTimeTo: string;
};

type ActiveResponse = {
  activeNodes: ActiveNode[];
};

/* ---------------- Helpers ---------------- */

function getNodeCoordinates(address: NodeAddress): [number, number] | null {
  let latitude = Number(address.latitude);
  let longitude = Number(address.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }

  // Coordenadas de la región de La Plata.
  const isValidRegion = (
    lat: number,
    lng: number,
  ) =>
    lat >= -36 &&
    lat <= -33 &&
    lng >= -60.5 &&
    lng <= -57;

  // Algunos registros del backend tienen latitud y longitud invertidas.
  if (!isValidRegion(latitude, longitude)) {
    if (isValidRegion(longitude, latitude)) {
      [latitude, longitude] = [longitude, latitude];
    } else {
      return null;
    }
  }

  return [longitude, latitude];
}

function formatPickupDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Fecha no disponible';
  }

  const formatted = parsedDate.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatNodeAddress(address: NodeAddress): string {
  const street = address.street?.trim();
  const number = address.number?.trim();
  const betweenStreets = address.betweenStreets?.trim();

  let result = '';

  if (street) {
    result = street;

    if (number && number.toLowerCase() !== 's/n') {
      result += ` N° ${number}`;
    } else if (number) {
      result += ` ${number}`;
    }
  }

  if (betweenStreets) {
    result += result
      ? ` — ${betweenStreets}`
      : betweenStreets;
  }

  return result || 'Dirección no disponible';
}

/* ---------------- Screen ---------------- */

export default function PickupNodeScreen() {
  const router = useRouter();

  const [selectedNodeId, setSelectedNodeId] =
    useState<number | null>(null);

  const [activeNodes, setActiveNodes] = useState<ActiveNode[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [nodesError, setNodesError] = useState(false);

  /* ---------------- Cart ---------------- */

  const {
    cart,
    loadCart,
  } = useCartStore();

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  /* ---------------- Products ---------------- */

  const productIds = useMemo(
    () => cart.map((item) => item.productId),
    [cart],
  );

  const productsOptions = useMemo(
    () => ({
      ids: productIds,
    }),
    [productIds],
  );

  const {
    products,
    loading: productsLoading,
  } = useProducts(productsOptions);

  const needsCold = products.some(
    (product) => product.needCold === true,
  );

  /* ---------------- Active nodes API ---------------- */

  useEffect(() => {
    let cancelled = false;

    const fetchActiveNodes = async () => {
      try {
        setNodesLoading(true);
        setNodesError(false);

        const response = await fetch(API_URL);

        if (!response.ok) {
          throw new Error('Error al obtener los nodos activos');
        }

        const data: ActiveResponse = await response.json();

        if (!Array.isArray(data.activeNodes)) {
          throw new Error('Respuesta inválida del servidor');
        }

        if (!cancelled) {
          setActiveNodes(data.activeNodes);
        }
      } catch (error) {
        console.error('Error cargando nodos activos:', error);

        if (!cancelled) {
          setNodesError(true);
        }
      } finally {
        if (!cancelled) {
          setNodesLoading(false);
        }
      }
    };

    fetchActiveNodes();

    return () => {
      cancelled = true;
    };
  }, []);

  const loading = nodesLoading || productsLoading;

  /* ---------------- Available nodes ---------------- */

  const availableNodes = useMemo(() => {
    return activeNodes.filter((activeNode) => {
      const node = activeNode.node;

      if (!node || node.deletedAt != null) {
        return false;
      }

      const nodeName = node.name
        .trim()
        .toUpperCase();

      if (
        nodeName.startsWith('NO ELEGIR') ||
        nodeName.startsWith('DELIVERY')
      ) {
        return false;
      }

      if (needsCold && !node.hasFridge) {
        return false;
      }

      if (!getNodeCoordinates(node.address)) {
        return false;
      }

      return true;
    });
  }, [activeNodes, needsCold]);

  /* ---------------- Selected node ---------------- */

  const selectedNode = useMemo(
    () =>
      availableNodes.find(
        (activeNode) => activeNode.id === selectedNodeId,
      ) ?? null,
    [availableNodes, selectedNodeId],
  );

  /* ---------------- Continue ---------------- */

  const handleContinue = () => {
    if (!selectedNode) {
      return;
    }

    router.push({
      pathname: '/cart/pickup/confirm-pickup-node-final',
      params: {
        // Identificador del nodo físico.
        nodeId: selectedNode.node.id.toString(),

        // Identificador de la disponibilidad y su horario.
        activeNodeId: selectedNode.id.toString(),
      },
    });
  };

  /* ---------------- Loading ---------------- */

  if (loading) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Elegir nodo de retiro',
          }}
        />

        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color="#2E7D32"
          />

          <ThemedText>
            Cargando nodos de retiro...
          </ThemedText>
        </ThemedView>
      </>
    );
  }

  /* ---------------- Error ---------------- */

  if (nodesError) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Elegir nodo de retiro',
          }}
        />

        <ThemedView style={styles.messageContainer}>
          <IconSymbol
            name="exclamationmark.triangle"
            size={32}
            color="#D32F2F"
          />

          <ThemedText style={styles.errorText}>
            No se pudieron cargar los nodos de retiro.
          </ThemedText>
        </ThemedView>
      </>
    );
  }

  /* ---------------- UI ---------------- */

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Elegir nodo de retiro',
        }}
      />

      <ThemedView style={styles.container}>
        <View style={styles.content}>

          <ThemedText style={styles.description}>
            Seleccioná en el mapa el lugar donde
            querés retirar tu compra.
          </ThemedText>

          {needsCold && (
            <View style={styles.coldWarning}>
              <IconSymbol
                name="snowflake"
                size={20}
                color="#1565C0"
              />

              <ThemedText style={styles.coldWarningText}>
                Tu compra contiene productos que
                necesitan frío. Solo se muestran
                nodos que cuentan con heladera.
              </ThemedText>
            </View>
          )}

          {/* ---------------- Map ---------------- */}

          <View style={styles.mapContainer}>
            <Map
              mapStyle={MAP_STYLE}
              style={styles.map}
            >
              <Camera
                center={INITIAL_CENTER}
                zoom={12}
              />

              {availableNodes.map((activeNode) => {
                const coordinates = getNodeCoordinates(
                  activeNode.node.address,
                );

                if (!coordinates) {
                  return null;
                }

                const selected =
                  selectedNodeId === activeNode.id;

                return (
                  <Marker
                    key={activeNode.id.toString()}
                    id={activeNode.id.toString()}
                    lngLat={coordinates}
                    anchor="bottom"
                    onPress={() => {
                      setSelectedNodeId(activeNode.id);
                    }}
                  >
                    <View
                      style={[
                        styles.marker,
                        selected && styles.selectedMarker,
                      ]}
                    >
                      <IconSymbol
                        name="mappin.and.ellipse"
                        size={selected ? 28 : 24}
                        color="#FFFFFF"
                      />
                    </View>
                  </Marker>
                );
              })}
            </Map>
          </View>

          {/* ---------------- Node information ---------------- */}

          <View style={styles.nodeInfoContainer}>
            {selectedNode ? (
              <>
                <ThemedText style={styles.nodeName}>
                  {selectedNode.node.name}
                </ThemedText>

                <View style={styles.infoRow}>
                  <IconSymbol
                    name="mappin.and.ellipse"
                    size={16}
                    color="#666666"
                  />

                  <ThemedText style={styles.nodeAddress}>
                    {formatNodeAddress(
                      selectedNode.node.address,
                    )}
                  </ThemedText>
                </View>

                <View style={styles.infoRow}>
                  <IconSymbol
                    name="calendar"
                    size={16}
                    color="#666666"
                  />

                  <ThemedText style={styles.nodeDetails}>
                    Fecha: {formatPickupDate(selectedNode.day)}
                  </ThemedText>
                </View>

                <View style={styles.infoRow}>
                  <IconSymbol
                    name="clock"
                    size={16}
                    color="#666666"
                  />

                  <ThemedText style={styles.nodeDetails}>
                    Horario: {selectedNode.dateTimeFrom} a{' '}
                    {selectedNode.dateTimeTo}
                  </ThemedText>
                </View>

                {/* PARA MOSTRAR TELEFONOS Y SI TIENE REFRIGERACION (ME PARECIO INFO DE MAS)

                {selectedNode.node.phone && (
                  <View style={styles.infoRow}>
                    <IconSymbol
                      name="phone.fill"
                      size={16}
                      color="#666666"
                    />

                    <ThemedText style={styles.nodeDetails}>
                      {selectedNode.node.phone}
                    </ThemedText>
                  </View>
                )}

                {selectedNode.node.hasFridge && (
                  <View style={styles.infoRow}>
                    <IconSymbol
                      name="snowflake"
                      size={16}
                      color="#1565C0"
                    />

                    <ThemedText style={styles.nodeDetails}>
                      Cuenta con heladera
                    </ThemedText>
                  </View>
                )}

                */}

              </>
            ) : (
              <ThemedText style={styles.selectNodeText}>
                Tocá un marcador del mapa para ver
                la información del nodo.
              </ThemedText>
            )}
          </View>

          {availableNodes.length === 0 && (
            <ThemedText style={styles.errorText}>
              No hay nodos disponibles para esta compra.
            </ThemedText>
          )}

        </View>

        {/* ---------------- Continue button ---------------- */}

        <View style={styles.footer}>
          <Pressable
            style={[
              styles.continueButton,
              !selectedNode && styles.disabledButton,
            ]}
            onPress={handleContinue}
            disabled={!selectedNode}
          >
            <ThemedText style={styles.continueButtonText}>
              Continuar
            </ThemedText>
          </Pressable>
        </View>

      </ThemedView>
    </>
  );
}

/* ---------------- Styles ---------------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },

  description: {
    fontSize: 14,
    marginBottom: 12,
  },

  coldWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    marginBottom: 12,
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
  },

  coldWarningText: {
    flex: 1,
    color: '#1565C0',
    fontSize: 12,
  },

  mapContainer: {
    flex: 1,
    minHeight: 180,
    overflow: 'hidden',
    borderRadius: 12,
    marginBottom: 12,
  },

  map: {
    flex: 1,
  },

  marker: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  selectedMarker: {
    width: 46,
    height: 46,
    backgroundColor: '#1565C0',
    borderWidth: 3,
  },

  nodeInfoContainer: {
    minHeight: 125,
    justifyContent: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#80808015',
    gap: 7,
  },

  nodeName: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 2,
  },

  nodeAddress: {
    flex: 1,
    fontSize: 13,
  },

  nodeDetails: {
    fontSize: 13,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  selectNodeText: {
    fontSize: 13,
    color: '#777777',
    textAlign: 'center',
  },

  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },

  continueButton: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    borderRadius: 10,
  },

  disabledButton: {
    backgroundColor: '#A5A5A5',
    opacity: 0.6,
  },

  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },

  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },

  messageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },

  errorText: {
    color: '#D32F2F',
    textAlign: 'center',
    fontSize: 14,
  },
});