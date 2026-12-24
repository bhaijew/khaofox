"use client";

import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, LocateFixed, MapPin } from "lucide-react";

interface LocationPickerMapProps {
  areaSlug?: string;
  latitude: number | null;
  longitude: number | null;
  onLocationChange: (loc: {
    latitude: number;
    longitude: number;
    address?: string;
    areaSlug?: string;
  }) => void;
  heightClassName?: string;
}

const DEFAULT_CENTERS: Record<string, [number, number]> = {
  sohawa: [33.1333, 73.4167],
  "gujar-khan": [33.2556, 73.3047],
  "dhok-amb": [33.0998, 73.2934],
  jhelum: [32.9425, 73.7257],
  chakwal: [32.9328, 72.863],
  dina: [33.0281, 73.6003],
};

export function LocationPickerMap({
  areaSlug = "sohawa",
  latitude,
  longitude,
  onLocationChange,
  heightClassName = "h-44 sm:h-52",
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const [locating, setLocating] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const onChangeRef = useRef(onLocationChange);
  useEffect(() => {
    onChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  const reverseLookup = useCallback(async (lat: number, lng: number) => {
    setStatusNote("Fetching address from GPS...");
    try {
      const res = await fetch(
        `/api/geocode/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          address?: string;
          areaSlug?: string;
          latitude?: number;
          longitude?: number;
        };
        onChangeRef.current({
          latitude: data.latitude ?? lat,
          longitude: data.longitude ?? lng,
          address: data.address,
          areaSlug: data.areaSlug,
        });
        setStatusNote("Live pin & address synced!");
        return;
      }
    } catch {
      // Fallback to raw coordinates
    }
    onChangeRef.current({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    });
    setStatusNote("Pin updated (enter street details below if needed).");
  }, []);

  const placeOrMoveMarker = useCallback(
    (lat: number, lng: number, pan = true) => {
      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map) return;

      if (!markerRef.current) {
        const pinIcon = L.divIcon({
          className: "khaofox-map-pin",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#E4002B;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(225,29,72,0.45);color:#ffffff;font-weight:800;font-size:14px;">●</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const marker = L.marker([lat, lng], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map);

        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          void reverseLookup(pos.lat, pos.lng);
        });

        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([lat, lng]);
      }

      if (pan) {
        map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: true });
      }
    },
    [reverseLookup]
  );

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;
      const initialCenter: [number, number] =
        latitude !== null && longitude !== null
          ? [latitude, longitude]
          : DEFAULT_CENTERS[areaSlug] ?? DEFAULT_CENTERS.sohawa;

      const map = L.map(containerRef.current, {
        center: initialCenter,
        zoom: latitude !== null && longitude !== null ? 16 : 14,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        placeOrMoveMarker(e.latlng.lat, e.latlng.lng, false);
        void reverseLookup(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;

      if (latitude !== null && longitude !== null) {
        placeOrMoveMarker(latitude, longitude, false);
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center map when user switches area dropdown and hasn't pinned GPS yet
  useEffect(() => {
    if (!mapRef.current) return;
    if (latitude !== null && longitude !== null) {
      placeOrMoveMarker(latitude, longitude, false);
      return;
    }
    const center = DEFAULT_CENTERS[areaSlug] ?? DEFAULT_CENTERS.sohawa;
    mapRef.current.setView(center, 14, { animate: true });
  }, [areaSlug, latitude, longitude, placeOrMoveMarker]);

  function handleFetchLiveGps() {
    setGeoError(null);
    setStatusNote(null);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoError("GPS is not supported in this browser. Tap on the map to pin your location.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        placeOrMoveMarker(lat, lng, true);
        await reverseLookup(lat, lng);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError("Location permission denied. Allow GPS in browser settings or tap directly on the map below.");
        } else {
          setGeoError("Could not lock GPS signal. Tap directly on the map below to set your pin.");
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600">
          <MapPin className="h-3.5 w-3.5 text-[#E4002B]" />
          <span>
            {latitude !== null && longitude !== null
              ? `Pinned: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
              : "Tap map or fetch live GPS pin"}
          </span>
        </span>

        <div className="flex items-center gap-2">
          {latitude !== null && longitude !== null && (
            <a
              href={`https://www.google.com/maps?q=${latitude},${longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-[#E4002B]"
            >
              <span>Maps</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            type="button"
            onClick={handleFetchLiveGps}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#E4002B] px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#C20024] disabled:opacity-50"
          >
            <LocateFixed
              className={`h-3.5 w-3.5 ${locating ? "animate-spin" : ""}`}
            />
            <span>{locating ? "Fetching GPS..." : "Fetch Live Location"}</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`relative z-0 w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 ${heightClassName}`}
      />

      {statusNote && (
        <p className="text-[11px] font-semibold text-emerald-700">
          {statusNote}
        </p>
      )}
      {geoError && (
        <p className="rounded-[5px] bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
          {geoError}
        </p>
      )}
    </div>
  );
}
