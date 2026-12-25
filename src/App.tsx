import { useEffect, useMemo, useState } from 'react';
import { Globe2, Map as MapIcon, Wallet, X } from 'lucide-react';
import { DEFAULT_TRIPS } from './data/japanHiroshimaTrip';
import {
  compressImageFile,
  loadPhotos,
  loadTrips,
  saveAllTrips,
  savePhoto,
  saveTrip,
} from './lib/storage';
import type { ExpenseItem, ItineraryStop, PhotoMemory, Trip } from './types/travel';
import { OverviewPage } from './components/OverviewPage';
import { DayPage } from './components/DayPage';
import { ExpenseLedger } from './components/ExpenseLedger';
import { BeenMapPage } from './components/BeenMapPage';
import { TripHubModal } from './components/TripHubModal';

type ActivePage = 'overview' | 'atlas' | 'expenses' | number;

function parseHashPage(): ActivePage {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'expenses') return 'expenses';
  if (hash === 'map' || hash === 'atlas') return 'atlas';
  const match = /^day-(\d+)$/.exec(hash);
  if (match) return Number(match[1]);
  return 'overview';
}

export default function App() {
  const [trips, setTrips] = useState<Trip[]>(DEFAULT_TRIPS);
  const [activeTripId, setActiveTripId] = useState<string>(DEFAULT_TRIPS[0].id);
  const [photos, setPhotos] = useState<PhotoMemory[]>([]);
  const [page, setPage] = useState<ActivePage>(() => parseHashPage());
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
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const navigate = (next: ActivePage) => {
    setPage(next);
    const nextHash =
      next === 'overview'
        ? '#trip'
        : next === 'atlas'
          ? '#map'
          : next === 'expenses'
            ? '#expenses'
            : `#day-${next}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onHash = () => setPage(parseHashPage());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, []);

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

  const handleAddStop = (dayNumber: number, stopData: Omit<ItineraryStop, 'id'>) => {
    const id = `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveTrip((trip) => ({
      ...trip,
      days: trip.days.map((d) =>
        d.dayNumber !== dayNumber
          ? d
          : {
              ...d,
              stops: [...d.stops, { ...stopData, id }].sort((a, b) => a.time.localeCompare(b.time)),
            },
      ),
    }));
    showToast(`Added ${stopData.name}`);
  };

  const handleAddExpense = (item: Omit<ExpenseItem, 'id'>) => {
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveTrip((trip) => ({
      ...trip,
      expenses: [{ ...item, id }, ...trip.expenses],
    }));
    showToast(`Added ${item.name}`);
  };

  const handleDeleteExpense = (expenseId: string) => {
    updateActiveTrip((trip) => ({
      ...trip,
      expenses: trip.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const handleUploadPhotos = async (dayNumber: number, stopId: string, files: FileList) => {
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
          caption: file.name.replace(/\.[^.]+$/, ''),
          dataUrl,
          createdAt: new Date().toISOString(),
        };
        await savePhoto(photo);
        created.push(photo);
      } catch {
        // skip
      }
    }
    if (created.length > 0) {
      setPhotos((prev) => [...created, ...prev]);
      showToast(`Saved ${created.length} photo${created.length > 1 ? 's' : ''}`);
    }
  };

  const handleCreateTrip = (newTrip: Trip) => {
    setTrips((prev) => [newTrip, ...prev]);
    void saveTrip(newTrip);
    setActiveTripId(newTrip.id);
    navigate('overview');
  };

  const handleExportBackup = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), app: 'beenThere', trips, photos }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `beenthere-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as { trips?: Trip[]; photos?: PhotoMemory[] };
      if (Array.isArray(parsed.trips) && parsed.trips.length > 0) {
        setTrips(parsed.trips);
        await saveAllTrips(parsed.trips);
        setActiveTripId(parsed.trips[0].id);
      }
      if (Array.isArray(parsed.photos)) {
        for (const ph of parsed.photos) await savePhoto(ph);
        setPhotos(parsed.photos);
      }
      showToast('Backup restored');
    } catch {
      showToast('Invalid JSON');
    }
  };

  const activeDayObj =
    typeof page === 'number'
      ? activeTrip.days.find((d) => d.dayNumber === page) ?? activeTrip.days[0]
      : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-row">
          <button
            type="button"
            className="brand-btn"
            onClick={() => navigate('overview')}
          >
            <img src="/apple-touch-icon.png?v=2" alt="beenThere" className="brand-icon-img" />
            <span className="brand-name">beenThere</span>
          </button>

          <div className="topbar-actions">
            <button
              id="nav-atlas"
              type="button"
              className={`topbar-map-btn ${page === 'atlas' ? 'active' : ''}`}
              onClick={() => navigate(page === 'atlas' ? 'overview' : 'atlas')}
            >
              <MapIcon size={14} />
              <span>Map</span>
            </button>

            <button
              id="btn-open-passport"
              type="button"
              className="passport-btn"
              onClick={() => setShowTripHub(true)}
            >
              <Globe2 size={14} />
              <span>{activeTrip.country} ({trips.length})</span>
            </button>
          </div>
        </div>

        {/* Clean Page-Per-Day + Expenses Strip */}
        <nav className="page-strip" aria-label="Trip pages">
          <button
            id="nav-overview"
            type="button"
            className={`page-pill ${page === 'overview' ? 'active' : ''}`}
            onClick={() => navigate('overview')}
          >
            Trip
          </button>

          {activeTrip.days.map((d) => (
            <button
              key={d.dayNumber}
              id={`nav-day-${d.dayNumber}`}
              type="button"
              className={`page-pill ${page === d.dayNumber ? 'active' : ''}`}
              onClick={() => navigate(d.dayNumber)}
            >
              <span className="day-dot" style={{ background: d.color }} />
              D{d.dayNumber}
            </button>
          ))}

          <button
            id="nav-expenses"
            type="button"
            className={`page-pill ${page === 'expenses' ? 'active' : ''}`}
            onClick={() => navigate('expenses')}
          >
            <Wallet size={13} />
            Expenses
          </button>
        </nav>
      </header>

      <main className="main-wrap">
        {page === 'overview' && (
          <OverviewPage
            trip={activeTrip}
            onOpenDay={(dayNum) => navigate(dayNum)}
            onOpenExpenses={() => navigate('expenses')}
          />
        )}

        {page === 'atlas' && (
          <BeenMapPage
            trips={trips}
            activeTrip={activeTrip}
            onSelectTrip={(id) => setActiveTripId(id)}
            onOpenTripDay={(id, dayNum) => {
              setActiveTripId(id);
              navigate(dayNum);
            }}
          />
        )}

        {typeof page === 'number' && activeDayObj && (
          <DayPage
            trip={activeTrip}
            day={activeDayObj}
            photos={tripPhotos}
            onGoDay={(dayNum) => navigate(dayNum)}
            onAddStop={handleAddStop}
            onUploadPhotoForStop={(dNum, sId, files) => void handleUploadPhotos(dNum, sId, files)}
            onOpenLightbox={setLightboxPhoto}
          />
        )}

        {page === 'expenses' && (
          <ExpenseLedger
            trip={activeTrip}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}
      </main>

      {showTripHub && (
        <TripHubModal
          trips={trips}
          activeTripId={activeTrip.id}
          onSelectTrip={(id) => {
            setActiveTripId(id);
            navigate('overview');
          }}
          onCreateTrip={handleCreateTrip}
          onExportBackup={handleExportBackup}
          onImportBackup={(f) => void handleImportBackup(f)}
          onClose={() => setShowTripHub(false)}
        />
      )}

      {lightboxPhoto && (
        <div className="modal-backdrop" onClick={() => setLightboxPhoto(null)}>
          <div className="lightbox-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxPhoto(null)}
            >
              <X size={18} />
            </button>
            <img src={lightboxPhoto.dataUrl} alt={lightboxPhoto.caption || 'Photo'} />
          </div>
        </div>
      )}

      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
}
