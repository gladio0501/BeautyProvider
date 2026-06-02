'use client';

import { useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

// Helper to determine category details (emoji and gradient colors) based on salon name
const getCategoryDetails = (name = "") => {
  const n = name.toLowerCase();
  
  // Lash & Brow / Rzęsy & Brwi
  if (
    n.includes('lash') || 
    n.includes('brow') || 
    n.includes('rzęs') || 
    n.includes('brwi') || 
    n.includes('makijaż') || 
    n.includes('makeup') || 
    n.includes('wizaż')
  ) {
    return { emoji: '👁️', colorStart: '#60a5fa', colorEnd: '#1d4ed8', id: 'lash' }; // Blue
  }
  
  // Nails / Paznokcie
  if (
    n.includes('nail') || 
    n.includes('manicure') || 
    n.includes('pedicure') || 
    n.includes('paznok') || 
    n.includes('hybryd') || 
    n.includes('pazur')
  ) {
    return { emoji: '💅', colorStart: '#c084fc', colorEnd: '#7e22ce', id: 'nails' }; // Purple
  }
  
  // Hair / Fryzjer / Barber / Strzyżenie
  if (
    n.includes('hair') || 
    n.includes('fryzjer') || 
    n.includes('barber') || 
    n.includes('strzyż') || 
    n.includes('fryzur') || 
    n.includes('czesanie') || 
    n.includes('koloryz') || 
    n.includes('salon fryzjerski')
  ) {
    return { emoji: '✂️', colorStart: '#f472b6', colorEnd: '#be185d', id: 'hair' }; // Pink
  }
  
  // Spa / Skin / Massage / Clinic / Kosmetyczny
  if (
    n.includes('spa') || 
    n.includes('skin') || 
    n.includes('massage') || 
    n.includes('masaż') || 
    n.includes('clinic') || 
    n.includes('kosmetyc') || 
    n.includes('twarz') || 
    n.includes('terap') || 
    n.includes('estetycz') || 
    n.includes('gabinet') || 
    n.includes('odnowa') || 
    n.includes('ciało')
  ) {
    return { emoji: '🌸', colorStart: '#34d399', colorEnd: '#047857', id: 'spa' }; // Emerald
  }
  
  // Fallback
  return { emoji: '✨', colorStart: '#818cf8', colorEnd: '#4338ca', id: 'fallback' }; // Indigo
};

// Custom SVG icon generator for marker pins representing salon categories
const createCustomIcon = (rating, isSelected, salonName) => {
  const details = getCategoryDetails(salonName);
  const emoji = details.emoji;
  
  // Selected markers use a premium rose gradient, while others use their category-specific gradients
  const startColor = isSelected ? '#fb7185' : details.colorStart;
  const endColor = isSelected ? '#e11d48' : details.colorEnd;
  const gradId = `grad-${details.id}-${isSelected ? 'sel' : 'unsel'}`;

  const containerSize = 64; // Large dimensions to prevent clipping
  const pinSize = isSelected ? 42 : 36;
  
  // Calculate relative coordinates to center the pin inside the container
  const left = (containerSize - pinSize) / 2;
  const top = containerSize - pinSize - 4; // 4px buffer from bottom edge

  const svgHtml = `
    <div style="position: relative; width: ${containerSize}px; height: ${containerSize}px; display: block; overflow: visible;">
      <!-- Glowing active background pulse ring if selected -->
      ${isSelected ? `
        <div style="
          position: absolute;
          left: ${left - 8}px;
          top: ${top - 8}px;
          width: ${pinSize + 16}px;
          height: ${pinSize + 16}px;
          border-radius: 50%;
          background-color: ${startColor};
          animation: custom-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          pointer-events: none;
          z-index: 0;
        "></div>
      ` : ''}

      <!-- Pin Wrapper -->
      <div style="
        position: absolute;
        left: ${left}px;
        top: ${top}px;
        width: ${pinSize}px;
        height: ${pinSize}px;
        z-index: 5;
      ">
        <!-- SVG Pin with Gradient and Drop Shadow -->
        <svg style="
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
          height: 100%;
          filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.4));
          z-index: 1;
        " viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${startColor}" />
              <stop offset="100%" stop-color="${endColor}" />
            </linearGradient>
          </defs>
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" 
                fill="url(#${gradId})"
                stroke="${isSelected ? '#fbbf24' : '#ffffff'}" 
                stroke-width="${isSelected ? '2' : '1.2'}" 
                stroke-linejoin="round"/>
        </svg>
        
        <!-- Emoji Centered in Pin Bubble (Explicit z-index & flex styling) -->
        <div style="
          position: absolute;
          display: flex;
          align-items: center;
          justify-content: center;
          left: 25%;
          top: 10%;
          width: 50%;
          height: 50%;
          font-size: ${isSelected ? '18px' : '14px'};
          line-height: 1;
          pointer-events: none;
          z-index: 10;
          user-select: none;
        ">
          ${emoji}
        </div>
      </div>

      <!-- Rating Badge Overlay (Sibling to Pin Wrapper, highest z-index & solid background to prevent bleed-through) -->
      <div style="
        position: absolute;
        left: ${left + pinSize - 8}px;
        top: ${top + pinSize / 2}px;
        background: #09090b;
        border: 1px solid ${isSelected ? '#fbbf24' : '#27272a'};
        color: #fbbf24;
        font-size: 9px;
        font-weight: 900;
        border-radius: 9999px;
        padding: 2px 6px;
        display: flex;
        align-items: center;
        gap: 2.5px;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.6);
        pointer-events: none;
        z-index: 999;
        font-family: system-ui, -apple-system, sans-serif;
        white-space: nowrap;
      ">
        <span style="font-size: 8px; line-height: 1;">⭐</span>
        <span style="color: #f4f4f5; line-height: 1;">${rating ? rating.toFixed(1) : 'N/A'}</span>
      </div>
    </div>
  `;

  return L.divIcon({
    html: svgHtml,
    className: 'custom-salon-marker-wrapper',
    iconSize: [containerSize, containerSize],
    iconAnchor: [containerSize / 2, containerSize - 4],
    popupAnchor: [0, -pinSize - 4],
  });
};

// Event handler component to capture viewport boundaries
function MapEventsHandler({ onBoundsChange }) {
  const map = useMapEvents({
    moveend() {
      const bounds = map.getBounds();
      const min_lat = bounds.getSouth();
      const max_lat = bounds.getNorth();
      const min_lng = bounds.getWest();
      const max_lng = bounds.getEast();
      onBoundsChange({ min_lat, max_lat, min_lng, max_lng });
    },
  });

  // Execute once on initial mount
  useEffect(() => {
    const timer = setTimeout(() => {
      const bounds = map.getBounds();
      const min_lat = bounds.getSouth();
      const max_lat = bounds.getNorth();
      const min_lng = bounds.getWest();
      const max_lng = bounds.getEast();
      onBoundsChange({ min_lat, max_lat, min_lng, max_lng });
    }, 100);
    return () => clearTimeout(timer);
  }, [map, onBoundsChange]);

  return null;
}

// Recenter map when target position changes
function MapRecenter({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, 15, { animate: true });
    }
  }, [center, map]);
  return null;
}

// Individual Marker Component with Hover Popup Interactions
function SalonMarker({ salon, isSelected, onSelectSalon }) {
  const markerRef = useRef(null);

  const eventHandlers = useMemo(() => ({
    mouseover: () => {
      if (markerRef.current) {
        const marker = markerRef.current;
        if (marker._hoverTimeout) {
          clearTimeout(marker._hoverTimeout);
          marker._hoverTimeout = null;
        }
        marker.openPopup();
      }
    },
    mouseout: () => {
      if (markerRef.current) {
        const marker = markerRef.current;
        marker._hoverTimeout = setTimeout(() => {
          marker.closePopup();
        }, 150);
      }
    },
    click: () => {
      onSelectSalon(salon);
    }
  }), [salon, onSelectSalon]);

  const popupHandlers = {
    onMouseEnter: () => {
      if (markerRef.current) {
        const marker = markerRef.current;
        if (marker._hoverTimeout) {
          clearTimeout(marker._hoverTimeout);
          marker._hoverTimeout = null;
        }
      }
    },
    onMouseLeave: () => {
      if (markerRef.current) {
        const marker = markerRef.current;
        marker.closePopup();
      }
    }
  };

  return (
    <Marker
      ref={markerRef}
      position={[salon.latitude, salon.longitude]}
      icon={createCustomIcon(salon.rating, isSelected, salon.name)}
      eventHandlers={eventHandlers}
    >
      <Popup className="premium-popup" closeButton={false}>
        <div 
          {...popupHandlers}
          className="p-2 text-zinc-100 bg-zinc-900/90 rounded border border-zinc-800 backdrop-blur-md min-w-[200px]"
        >
          <h3 className="font-bold text-sm text-pink-500 mb-1 leading-tight">{salon.name}</h3>
          <p className="text-[11px] text-zinc-400 mb-2">{salon.address}</p>
          
          <div className="flex items-center justify-between text-xs mb-3">
            <span className="flex items-center text-amber-400">
              ⭐ <span className="ml-1 font-semibold text-zinc-200">{salon.rating ? salon.rating.toFixed(1) : 'N/A'}</span>
            </span>
            <span className="text-zinc-400">
              Reviews: <span className="text-zinc-200 font-semibold">{salon.reviews_count}</span>
            </span>
            <span className="text-pink-400 font-semibold">{salon.price_range || '$$'}</span>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => onSelectSalon(salon)}
              className="flex-1 text-center py-1 bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold rounded transition-colors duration-200"
            >
              Details
            </button>
            {salon.website && salon.website.toLowerCase().includes('booksy.com') && (
              <a
                href={salon.website.startsWith('http') ? salon.website : `https://${salon.website}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 text-center py-1 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded transition-colors duration-200 flex items-center justify-center"
              >
                Book Now
              </a>
            )}
          </div>
        </div>
      </Popup>
    </Marker>
  );
}

export default function Map({ salons, selectedSalon, onSelectSalon, onBoundsChange }) {
  const warsawCenter = [52.2297, 21.0122]; // Default center of Warsaw

  return (
    <div className="w-full h-full relative">
      <MapContainer
        center={warsawCenter}
        zoom={12}
        scrollWheelZoom={true}
        className="w-full h-full z-0"
        style={{ background: '#09090b' }}
      >
        {/* Premium Dark Map Tiles from CartoDB */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={20}
        />

        {/* Dynamically Recenter Map */}
        <MapRecenter center={selectedSalon ? [selectedSalon.latitude, selectedSalon.longitude] : null} />

        {/* Listen to movements to filter by bounding box */}
        <MapEventsHandler onBoundsChange={onBoundsChange} />

        {/* Render Markers for each salon */}
        {salons.map((salon) => {
          if (!salon.latitude || !salon.longitude) return null;
          const isSelected = selectedSalon && selectedSalon.id === salon.id;

          return (
            <SalonMarker
              key={salon.id}
              salon={salon}
              isSelected={isSelected}
              onSelectSalon={onSelectSalon}
            />
          );
        })}
      </MapContainer>

      {/* Styled Popup & Animation Customizations via CSS Injection */}
      <style jsx global>{`
        .custom-salon-marker-wrapper {
          overflow: visible !important;
        }
        
        .premium-popup .leaflet-popup-content-wrapper {
          background: transparent !important;
          box-shadow: none !important;
          padding: 0 !important;
        }
        .premium-popup .leaflet-popup-content {
          margin: 0 !important;
        }
        .premium-popup .leaflet-popup-tip {
          background: #18181b !important;
          border: 1px solid #27272a;
        }

        @keyframes custom-ping {
          0% {
            transform: scale(1);
            opacity: 0.6;
          }
          70%, 100% {
            transform: scale(1.6);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}
