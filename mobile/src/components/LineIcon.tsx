import React from 'react';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';

interface LineIconProps {
  name: string;
  size?: number;
  color?: string;
  style?: any;
}

/**
 * Componente que mapea nombres de Line Icons a iconos equivalentes de MaterialCommunityIcons
 * Para usar iconos de Line Icons en React Native
 */
const LineIcon: React.FC<LineIconProps> = ({ name, size = 24, color = '#000', style }) => {
  // Mapeo de nombres de Line Icons a MaterialCommunityIcons
  const iconMap: Record<string, { library: 'MaterialCommunityIcons' | 'MaterialIcons'; name: string }> = {
    // Usuario/Persona
    'lni-user': { library: 'MaterialCommunityIcons', name: 'account' },
    'lni-user-alt': { library: 'MaterialCommunityIcons', name: 'account-circle' },
    
    // Logout/Salir
    'lni-exit': { library: 'MaterialCommunityIcons', name: 'logout' },
    'lni-exit-up': { library: 'MaterialCommunityIcons', name: 'logout-variant' },
    
    // Tienda/Comercio
    'lni-store': { library: 'MaterialCommunityIcons', name: 'store' },
    'lni-shopping-basket': { library: 'MaterialCommunityIcons', name: 'shopping' },
    
    // Ubicación
    'lni-map-marker': { library: 'MaterialCommunityIcons', name: 'map-marker' },
    'lni-map': { library: 'MaterialCommunityIcons', name: 'map' },
    'lni-location': { library: 'MaterialCommunityIcons', name: 'map-marker-outline' },
    
    // Paquete/Entrega
    'lni-package': { library: 'MaterialCommunityIcons', name: 'package-variant' },
    'lni-delivery': { library: 'MaterialCommunityIcons', name: 'truck-delivery' },
    'lni-box': { library: 'MaterialCommunityIcons', name: 'cube-outline' },
    
    // Dinero/Wallet
    'lni-wallet': { library: 'MaterialCommunityIcons', name: 'wallet-outline' },
    'lni-money-protection': { library: 'MaterialCommunityIcons', name: 'cash-multiple' },
    
    // Check/Completado
    'lni-checkmark-circle': { library: 'MaterialCommunityIcons', name: 'check-circle' },
    'lni-checkmark': { library: 'MaterialCommunityIcons', name: 'check' },
    
    // Flechas
    'lni-arrow-left': { library: 'MaterialCommunityIcons', name: 'chevron-left' },
    'lni-arrow-right': { library: 'MaterialCommunityIcons', name: 'chevron-right' },
    'lni-arrow-up': { library: 'MaterialCommunityIcons', name: 'chevron-up' },
    'lni-arrow-down': { library: 'MaterialCommunityIcons', name: 'chevron-down' },
    
    // Punto/Bullet
    'lni-dot-circle': { library: 'MaterialCommunityIcons', name: 'circle-small' },
    'lni-circle': { library: 'MaterialCommunityIcons', name: 'circle-outline' },
  };

  const iconInfo = iconMap[name];
  
  if (!iconInfo) {
    // Si no hay mapeo, usar un icono por defecto
    return <MaterialCommunityIcons name="help-circle" size={size} color={color} style={style} />;
  }

  if (iconInfo.library === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={iconInfo.name as any} size={size} color={color} style={style} />;
  } else {
    return <MaterialIcons name={iconInfo.name as any} size={size} color={color} style={style} />;
  }
};

export default LineIcon;

