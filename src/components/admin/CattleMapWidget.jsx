import React, { useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Beef, MapPin } from "lucide-react";

// Fix leaflet default marker icon issue in bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const BRANCH_GEO = {
  ladysmith: {
    label: "Ladysmith",
    isHeadOffice: true,
    coords: [-28.5595, 29.7753],
    color: "#2d6a4f",
  },
  port_shepstone: {
    label: "Port Shepstone",
    coords: [-30.7373, 30.4541],
    color: "#d4a017",
  },
  nongoma: {
    label: "Nongoma",
    coords: [-27.9064, 31.6436],
    color: "#7f5539",
  },
  durban: {
    label: "Durban",
    coords: [-29.8587, 31.0218],
    color: "#1a6b8a",
  },
};

function createBranchIcon(color, count) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="44" height="54" viewBox="0 0 44 54">
      <filter id="shadow">
        <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="rgba(0,0,0,0.3)"/>
      </filter>
      <path d="M22 0C12.6 0 5 7.6 5 17c0 13 17 37 17 37s17-24 17-37C39 7.6 31.4 0 22 0z"
        fill="${color}" filter="url(#shadow)"/>
      <circle cx="22" cy="17" r="11" fill="white" opacity="0.95"/>
      <text x="22" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="${color}">${count}</text>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: "",
    iconSize: [44, 54],
    iconAnchor: [22, 54],
    popupAnchor: [0, -50],
  });
}

export default function CattleMapWidget({ cows = [] }) {
  const [selected, setSelected] = useState(null);

  const branchStats = Object.entries(BRANCH_GEO).map(([id, geo]) => {
    const branchCows = cows.filter((c) => c.branch === id);
    return {
      id,
      ...geo,
      total: branchCows.length,
      available: branchCows.filter((c) => c.status === "available").length,
      sold: branchCows.filter((c) => c.status === "sold").length,
      reserved: branchCows.filter((c) => c.status === "reserved").length,
      cows: branchCows,
    };
  });

  const totalAvailable = branchStats.reduce((s, b) => s + b.available, 0);
  const totalAll = branchStats.reduce((s, b) => s + b.total, 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary" /> Cattle Inventory Map
            </CardTitle>
            <CardDescription>Live stock distribution across all branches</CardDescription>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Beef className="w-4 h-4 text-primary" />
            <span className="font-semibold">{totalAvailable}</span>
            <span className="text-muted-foreground">available</span>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold">{totalAll}</span>
            <span className="text-muted-foreground">total</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {/* Map */}
        <div className="h-80 w-full rounded-b-xl overflow-hidden">
          <MapContainer
            center={[-29.0, 30.5]}
            zoom={7}
            style={{ height: "100%", width: "100%" }}
            scrollWheelZoom={false}
            zoomControl={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {branchStats.map((branch) => (
              <React.Fragment key={branch.id}>
                {/* Pulse circle */}
                <Circle
                  center={branch.coords}
                  radius={branch.available * 800 + 5000}
                  pathOptions={{
                    color: branch.color,
                    fillColor: branch.color,
                    fillOpacity: 0.08,
                    weight: 1.5,
                    dashArray: "4 4",
                  }}
                />
                <Marker
                  position={branch.coords}
                  icon={createBranchIcon(branch.color, branch.available)}
                  eventHandlers={{ click: () => setSelected(branch.id === selected ? null : branch.id) }}
                >
                  <Popup>
                    <div className="min-w-[160px]">
                      <p className="font-bold text-sm mb-1">
                        {branch.label}
                        {branch.isHeadOffice && <span className="ml-1 text-xs text-yellow-600">(HQ)</span>}
                      </p>
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-gray-500">Available</span>
                          <span className="font-semibold text-green-700">{branch.available}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Reserved</span>
                          <span className="font-semibold text-yellow-600">{branch.reserved}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Sold</span>
                          <span className="font-semibold text-gray-700">{branch.sold}</span>
                        </div>
                        <div className="flex justify-between border-t pt-1 mt-1">
                          <span className="text-gray-500 font-medium">Total</span>
                          <span className="font-bold">{branch.total}</span>
                        </div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            ))}
          </MapContainer>
        </div>

        {/* Branch legend below map */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4 border-t bg-muted/20">
          {branchStats.map((branch) => (
            <div key={branch.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border hover:shadow-sm transition-shadow">
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: branch.color }} />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{branch.label}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-xs font-bold" style={{ color: branch.color }}>{branch.available}</span>
                  <span className="text-xs text-muted-foreground">avail</span>
                  {branch.reserved > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 ml-0.5 text-yellow-600 border-yellow-300">{branch.reserved} res.</Badge>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}