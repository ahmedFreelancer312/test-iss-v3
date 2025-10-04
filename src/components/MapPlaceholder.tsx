// D:\nasa\test 2\cosmic-countdown-web\src\components\MapPlaceholder.tsx
"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Satellite } from "lucide-react";
import L from "leaflet";

/**
 * MapPlaceholder.tsx
 * - Vanilla Leaflet implementation (no react-leaflet)
 * - Live ISS position from https://api.wheretheiss.at/v1/satellites/25544
 * - Dark basemap (Carto dark tiles)
 * - Custom ISS SVG icon marker
 * - Orbit trail (keeps last N points)
 * - Leaflet CSS injected dynamically so no global CSS required
 *
 * Notes:
 * - Map zoom is fixed to show the whole world (zoom = 2)
 * - Marker updates smoothly without re-creating the map
 */

const ISS_SVG_URL =
  "/stock-vector-international-space-station-icon-iss-symbol-1683555472-removebg-preview.png";
// "https://upload.wikimedia.org/wikipedia/commons/d/d0/International_Space_Station.svg";
const FETCH_INTERVAL_MS = 5000;
const TRAIL_MAX_POINTS = 30;
const INITIAL_CENTER: [number, number] = [0, 0];
const INITIAL_ZOOM = 2;

const createISSIcon = () =>
  L.icon({
    iconUrl: ISS_SVG_URL,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -12],
    className: "iss-marker-icon",
  });

const MapPlaceholder: React.FC = () => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const trailLineRef = useRef<L.Polyline | null>(null);
  const trailPointsRef = useRef<[number, number][]>([]);
  const [lastPosition, setLastPosition] = useState<[number, number] | null>(
    null
  );

  // inject Leaflet CSS (if not already present)
  useEffect(() => {
    const id = "leaflet-css";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    const styleId = "leaflet-tailwind-overrides";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.innerHTML = `
        .leaflet-container { border-radius: 16px !important; }
        .iss-marker-icon img { display: block; width: 42px; height: 42px; }
        /* improve pointer events for the map inside your design */
        .leaflet-container { touch-action: pan-y; }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // initialize map (once)
  useEffect(() => {
    if (!mapRef.current) return;
    if (leafletMapRef.current) return; // already initialized

    // create map
    const map = L.map(mapRef.current as HTMLElement, {
      center: INITIAL_CENTER as L.LatLngExpression,
      zoom: INITIAL_ZOOM,
      scrollWheelZoom: false,
      attributionControl: false,
      zoomControl: true,
    });

    // dark tiles (Carto dark)
    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      {
        maxZoom: 19,
        subdomains: "abcd",
      }
    ).addTo(map);

    // add a (initially hidden) polyline for the trail
    const trailLine = L.polyline([], {
      color: "#7dd3fc",
      weight: 2,
      opacity: 0.9,
      dashArray: "4 6",
      interactive: false,
    }).addTo(map);

    // create marker but don't set position yet
    const issIcon = createISSIcon();
    const marker = L.marker(INITIAL_CENTER as L.LatLngExpression, {
      icon: issIcon,
      interactive: false,
    }).addTo(map);

    // store refs
    leafletMapRef.current = map;
    markerRef.current = marker;
    trailLineRef.current = trailLine;

    // cleanup on unmount
    return () => {
      try {
        map.remove();
      } catch (e) {
        // ignore cleanup errors
      }
      leafletMapRef.current = null;
      markerRef.current = null;
      trailLineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapRef.current]);

  // fetch ISS position periodically and update marker + trail
  useEffect(() => {
    let mounted = true;
    const fetchAndUpdate = async () => {
      try {
        const res = await fetch(
          "https://api.wheretheiss.at/v1/satellites/25544"
        );
        if (!res.ok) throw new Error("ISS API error");
        const data = await res.json();

        const lat = Number(data.latitude);
        const lon = Number(data.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

        const newPos: [number, number] = [lat, lon];

        if (!mounted) return;

        setLastPosition(newPos);

        // update marker position smoothly
        if (markerRef.current) {
          try {
            markerRef.current.setLatLng(newPos as L.LatLngExpression);
          } catch (e) {
            // ignore setLatLng errors
          }
        }

        // update trail points (keep last TRAIL_MAX_POINTS)
        trailPointsRef.current = [...trailPointsRef.current, newPos].slice(
          -TRAIL_MAX_POINTS
        );
        if (trailLineRef.current) {
          trailLineRef.current.setLatLngs(
            trailPointsRef.current as L.LatLngExpression[]
          );
        }
      } catch (e) {
        // silent fail (could show UI error later)
      }
    };

    // initial fetch immediately, then interval
    fetchAndUpdate();
    const id = setInterval(fetchAndUpdate, FETCH_INTERVAL_MS);

    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  return (
    <section className="relative py-20">
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <h2 className="text-3xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-primary via-secondary to-primary bg-clip-text text-transparent">
            LIVE TRACKING
          </h2>
          <p className="text-muted-foreground">
            Real-time ISS position and trajectory
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="relative max-w-5xl mx-auto"
        >
          <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-lg" />

          <div className="relative bg-gradient-to-br from-card via-star-field to-card border-2 border-primary/50 rounded-2xl p-4 md:p-8 min-h-[420px] md:min-h-[620px] flex flex-col items-center justify-center overflow-hidden shadow-glow">
            {/* Grid pattern */}
            <div className="absolute inset-0 opacity-10">
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage: `
                    linear-gradient(hsl(var(--primary)) 1px, transparent 1px),
                    linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)
                  `,
                  backgroundSize: "50px 50px",
                }}
              />
            </div>

            {/* Top satellite animation retained */}
            <motion.div
              animate={{
                y: [-8, 8, -8],
                rotate: [0, 6, -6, 0],
              }}
              transition={{
                duration: 6,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="relative z-10 mb-6"
            >
              <div className="absolute inset-0 bg-primary/30 blur-2xl rounded-full" />
              <Satellite className="w-16 h-16 md:w-28 md:h-28 text-primary relative animate-glow-pulse" />
            </motion.div>

            {/* Map wrapper (rounded corners) */}
            <div
              className="relative z-10 w-full max-w-4xl mx-auto"
              style={{ width: "100%" }}
            >
              <div
                className="rounded-xl overflow-hidden shadow-lg"
                style={{
                  borderRadius: 16,
                  boxShadow: "0 8px 40px rgba(2,6,23,0.6)",
                }}
              >
                {/* actual map element */}
                <div
                  ref={mapRef}
                  style={{
                    height: 460,
                    width: "100%",
                    borderRadius: 16,
                    background:
                      "linear-gradient(180deg, rgba(0,0,0,0.25), rgba(0,0,0,0.35))",
                  }}
                />
              </div>
            </div>

            {/* Text under map */}
            <div className="relative z-10 text-center mt-6">
              <motion.h3
                animate={{ opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="text-2xl md:text-3xl font-bold text-primary mb-2 tracking-wider"
              >
                🚀 ISS LIVE MAP
              </motion.h3>
              <p className="text-sm md:text-base text-muted-foreground max-w-xl mx-auto">
                Live position from the ISS public API — updates every 5 seconds.
                Orbit trail shows recent path.
              </p>
            </div>

            {/* Decorative orbits */}
            <div className="absolute inset-0 pointer-events-none">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] border border-primary/20 rounded-full"
              />
              <motion.div
                animate={{ rotate: -360 }}
                transition={{ duration: 32, repeat: Infinity, ease: "linear" }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[150%] h-[150%] border border-secondary/20 rounded-full"
              />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default MapPlaceholder;
