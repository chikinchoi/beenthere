import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  Compass,
  Globe2,
  Map as MapIcon,
  Wallet,
} from 'lucide-react';
import { DEFAULT_TRIPS } from './data/japanHiroshimaTrip';
import {
  compressImageFile,
  deletePhoto,
  loadPhotos,
  loadTrips,
  saveAllTrips,
  savePhoto,
  saveTrip,
} from './lib/storage';
import type {
  ExpenseItem,
  HotelStay,
  ItineraryStop,
  PhotoMemory,
  Trip,
} from './types/travel';
import { JourneyStage3D } from './components/JourneyStage3D';
import { InteractiveMap } from './components/InteractiveMap';
import { ItineraryTimeline } from './components/ItineraryTimeline';
import { StaysAndTransport } from './components/StaysAndTransport';
import { ExpenseLedger } from './components/ExpenseLedger';
import { PhotoVault } from './components/PhotoVault';
import { TripHubModal } from './components/TripHubModal';

type SectionTab = 'relive' | 'stays' | 'expenses' | 'photos';

export default function App() {
  const [trips, setTrips] = useState<Trip[]>(DEFAULT_TRIPS);
  const [activeTripId, setActiveTripId] = useState<string>(DEFAULT_TRIPS[0].id);
  const [photos, setPhotos] = useState<PhotoMemory[]>([]);
  const [activeTab, setActiveTab] = useState<SectionTab>('relive');
  const [activeDay, setActiveDay] = useState<number>(1);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [showTripHub, setShowTripHub] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<PhotoMemory | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0],
    [trips, activeTripId],
  );

  const tripPhotos = useMemo(
    () => photos.filter((p) => p.tripId === activeTrip.id),
    [photos, activeTrip.id],
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Load persisted trips & photos from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loadedTrips, loadedPhotos] = await Promise.all([loadTrips(), loadPhotos()]);
      if (cancelled) return;
      if (loadedTrips.length > 0) {
        setTrips(loadedTrips);
        setActiveTripId(loadedTrips[0].id);
      }
      setPhotos(loadedPhotos);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateActiveTrip = (updater: (prev: Trip) => Trip) => {
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== activeTrip.id) return t;
        const next = updater(t);
        void saveTrip(next);
        return next;
      }),
    );
  };

  const handleUpdateStop = (
    dayNumber: number,
    stopId: string,
    patch: Partial<ItineraryStop>,
  ) => {
    updateActiveTrip((trip) => ({
      ...trip,
      days: trip.days.map((d) =>
        d.dayNumber !== dayNumber
          ? d
          : {
              ...d,
              stops: d.stops.map((s) => (s.id === stopId ? { ...s, ...patch } : s)),
            },
      ),
    }));
  };

  const handleAddStop = (dayNumber: number, stopData: Omit<ItineraryStop, 'id'>) => {
    const id = `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveTrip((trip) => ({
      ...trip,
      days: trip.days.map((d) =>
        d.dayNumber !== dayNumber
          ? d
          : {
              ...d,
              stops: [...d.stops, { ...stopData, id }].sort((a, b) =>
                a.time.localeCompare(b.time),
              ),
            },
      ),
    }));
    setSelectedStopId(id);
    showToast(`Added "${stopData.name}" to Day ${dayNumber}`);
  };

  const handleAddExpense = (item: Omit<ExpenseItem, 'id'>) => {
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveTrip((trip) => ({
      ...trip,
      expenses: [{ ...item, id }, ...trip.expenses],
    }));
    showToast(`Logged ${item.name}`);
  };

  const handleDeleteExpense = (expenseId: string) => {
    updateActiveTrip((trip) => ({
      ...trip,
      expenses: trip.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const handleUploadPhotos = async (
    files: FileList,
    dayNumber?: number,
    stopId?: string,
    caption?: string,
  ) => {
    const created: PhotoMemory[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await compressImageFile(file);
        const photo: PhotoMemory = {
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tripId: activeTrip.id,
          dayNumber,
          stopId,
          caption: caption || file.name.replace(/\.[^.]+$/, ''),
          dataUrl,
          createdAt: new Date().toISOString(),
        };
        await savePhoto(photo);
        created.push(photo);
      } catch {
        // Skip unreadable image files
      }
    }
    if (created.length > 0) {
      setPhotos((prev) => [...created, ...prev]);
      showToast(`Saved ${created.length} ${created.length === 1 ? 'photo' : 'photos'} to vault`);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    await deletePhoto(photoId);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    if (lightboxPhoto?.id === photoId) setLightboxPhoto(null);
  };

  const handleCreateTrip = (newTrip: Trip) => {
    setTrips((prev) => [newTrip, ...prev]);
    void saveTrip(newTrip);
    setActiveTripId(newTrip.id);
    setActiveDay(1);
    setSelectedStopId(null);
    setActiveTab('relive');
    showToast(`Created trip "${newTrip.title}"`);
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'RoamAtlas',
      trips,
      photos,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roamatlas-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded RoamAtlas JSON backup');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { trips?: Trip[]; photos?: PhotoMemory[] };
      if (Array.isArray(parsed.trips) && parsed.trips.length > 0) {
        setTrips(parsed.trips);
        await saveAllTrips(parsed.trips);
        setActiveTripId(parsed.trips[0].id);
      }
      if (Array.isArray(parsed.photos)) {
        for (const ph of parsed.photos) {
          await savePhoto(ph);
        }
        setPhotos(parsed.photos);
      }
      showToast('Restored RoamAtlas backup');
    } catch {
      showToast('Invalid backup JSON file');
    }
  };

  const handleLocateHotel = (hotel: HotelStay) => {
    const firstDay = hotel.dayNumbers[0] ?? 0;
    setActiveDay(firstDay);
    setActiveTab('relive');
    const matchingStop = activeTrip.days
      .flatMap((d) => d.stops)
      .find(
        (s) =>
          s.category === 'hotel' &&
          (s.name.toLowerCase().includes(hotel.name.toLowerCase().slice(0, 6)) ||
            (Math.abs(s.lat - hotel.lat) < 0.005 && Math.abs(s.lng - hotel.lng) < 0.005)),
      );
    if (matchingStop) {
      setSelectedStopId(matchingStop.id);
    }
  };

  const handleFocusByDioramaNode = (nodeId: string) => {
    const foundDay = activeTrip.days.find((d) => d.stops.some((s) => s.dioramaNodeId === nodeId));
    if (foundDay) {
      const stop = foundDay.stops.find((s) => s.dioramaNodeId === nodeId);
      setActiveDay(foundDay.dayNumber);
      if (stop) setSelectedStopId(stop.id);
    }
  };

  // Summary metrics for top masthead
  const travelSpend = activeTrip.expenses
    .filter((e) => !e.isOptionalTripCost)
    .reduce((sum, e) => sum + e.amountHkd, 0);
  const totalStops = activeTrip.days.reduce((sum, d) => sum + d.stops.length, 0);

  return (
    <div className="app-shell">
      {/* Top Editorial Masthead */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              <Compass size={19} />
            </div>
            <div>
              <span className="brand-name">RoamAtlas</span>
              <span className="brand-tagline">3D Travel Journal & Spend Ledger</span>
            </div>
          </div>

          <nav className="main-nav" aria-label="Trip sections">
            <button
              id="nav-relive"
              type="button"
              className={`nav-tab ${activeTab === 'relive' ? 'active' : ''}`}
              onClick={() => setActiveTab('relive')}
            >
              <MapIcon size={15} />
              Relive & Map
            </button>
            <button
              id="nav-stays"
              type="button"
              className={`nav-tab ${activeTab === 'stays' ? 'active' : ''}`}
              onClick={() => setActiveTab('stays')}
            >
              <Building2 size={15} />
              Stays & Flights
            </button>
            <button
              id="nav-expenses"
              type="button"
              className={`nav-tab ${activeTab === 'expenses' ? 'active' : ''}`}
              onClick={() => setActiveTab('expenses')}
            >
              <Wallet size={15} />
              Expenses
            </button>
            <button
              id="nav-photos"
              type="button"
              className={`nav-tab ${activeTab === 'photos' ? 'active' : ''}`}
              onClick={() => setActiveTab('photos')}
            >
              <Camera size={15} />
              Photos ({tripPhotos.length})
            </button>
          </nav>

          <button
            id="btn-open-passport"
            type="button"
            className="passport-btn"
            onClick={() => setShowTripHub(true)}
          >
            <Globe2 size={15} />
            <span>My Trips ({trips.length})</span>
          </button>
        </div>
      </header>

      <main className="page-container">
        {/* Trip Masthead Summary */}
        <section className="trip-hero-header">
          <div className="trip-title-col">
            <div className="trip-meta-line">
              <span className="country-tag">{activeTrip.country}</span>
              <span>
                {activeTrip.startDate} → {activeTrip.endDate}
              </span>
              <span>·</span>
              <span>{activeTrip.days.length} Days</span>
              <span>·</span>
              <span>{activeTrip.travelers.join(' & ')}</span>
            </div>
            <h1 className="trip-h1">{activeTrip.title}</h1>
            <p className="trip-lead">{activeTrip.summaryNote}</p>
          </div>

          <div className="trip-quick-stats">
            <div className="stat-item">
              <span className="stat-label">Travel Spend</span>
              <strong className="stat-num">
                HK${travelSpend.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </strong>
              <span className="stat-sub">
                HK${Math.round(travelSpend / Math.max(1, activeTrip.travelers.length)).toLocaleString()} / person
              </span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-label">Stays</span>
              <strong className="stat-num">{activeTrip.hotels.length}</strong>
              <span className="stat-sub">
                {activeTrip.hotels.reduce((s, h) => s + h.nights, 0)} nights
              </span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-label">Pinned Stops</span>
              <strong className="stat-num">{totalStops}</strong>
              <span className="stat-sub">{tripPhotos.length} photos</span>
            </div>
          </div>
        </section>

        {/* Hero Three.js Interactive 3D Stage */}
        <JourneyStage3D
          trip={activeTrip}
          allTrips={trips}
          activeDay={activeDay}
          onSelectDay={setActiveDay}
          onFocusStopByNode={handleFocusByDioramaNode}
        />

        {/* Active Section View */}
        {activeTab === 'relive' && (
          <section className="relive-split">
            <div className="relive-map-col">
              <InteractiveMap
                trip={activeTrip}
                activeDay={activeDay}
                selectedStopId={selectedStopId}
                onSelectDay={setActiveDay}
                onSelectStop={(stop, dayNum) => {
                  setSelectedStopId(stop.id);
                  if (activeDay !== 0 && activeDay !== dayNum) {
                    setActiveDay(dayNum);
                  }
                }}
              />
            </div>

            <div className="relive-timeline-col">
              <ItineraryTimeline
                trip={activeTrip}
                activeDay={activeDay}
                selectedStopId={selectedStopId}
                photos={tripPhotos}
                onSelectDay={setActiveDay}
                onSelectStop={(stop) => setSelectedStopId(stop.id)}
                onUpdateStop={handleUpdateStop}
                onAddStop={handleAddStop}
                onUploadPhotoForStop={(dayNum, stopId, files) =>
                  void handleUploadPhotos(files, dayNum, stopId)
                }
                onOpenLightbox={(photo) => {
                  setLightboxPhoto(photo);
                  setActiveTab('photos');
                }}
              />
            </div>
          </section>
        )}

        {activeTab === 'stays' && (
          <StaysAndTransport trip={activeTrip} onLocateHotel={handleLocateHotel} />
        )}

        {activeTab === 'expenses' && (
          <ExpenseLedger
            trip={activeTrip}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === 'photos' && (
          <PhotoVault
            trip={activeTrip}
            photos={tripPhotos}
            onUploadPhotos={(files, dayNum, stopId, cap) =>
              void handleUploadPhotos(files, dayNum, stopId, cap)
            }
            onDeletePhoto={(id) => void handleDeletePhoto(id)}
            lightboxPhoto={lightboxPhoto}
            onOpenLightbox={setLightboxPhoto}
          />
        )}
      </main>

      <footer className="site-footer">
        <span>RoamAtlas · Built for Cloudflare Workers Free Tier</span>
        <span>All edits & photos persist locally in your browser vault (exportable as JSON anytime)</span>
      </footer>

      {showTripHub && (
        <TripHubModal
          trips={trips}
          activeTripId={activeTrip.id}
          onSelectTrip={(id) => {
            setActiveTripId(id);
            setActiveDay(1);
            setSelectedStopId(null);
          }}
          onCreateTrip={handleCreateTrip}
          onExportBackup={handleExportBackup}
          onImportBackup={(f) => void handleImportBackup(f)}
          onClose={() => setShowTripHub(false)}
        />
      )}

      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
}
