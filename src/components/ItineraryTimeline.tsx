import { useRef, useState } from 'react';
import {
  Bike,
  Building2,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Footprints,
  Landmark,
  MapPin,
  Plane,
  Plus,
  Ship,
  ShoppingBag,
  SkipForward,
  Train,
  Utensils,
} from 'lucide-react';
import type { ItineraryStop, PhotoMemory, StopCategory, TransitMode, Trip } from '../types/travel';

interface ItineraryTimelineProps {
  trip: Trip;
  activeDay: number;
  selectedStopId: string | null;
  photos: PhotoMemory[];
  onSelectDay: (dayNumber: number) => void;
  onSelectStop: (stop: ItineraryStop, dayNumber: number) => void;
  onUpdateStop: (dayNumber: number, stopId: string, patch: Partial<ItineraryStop>) => void;
  onAddStop: (dayNumber: number, stop: Omit<ItineraryStop, 'id'>) => void;
  onUploadPhotoForStop: (dayNumber: number, stopId: string, files: FileList) => void;
  onOpenLightbox: (photo: PhotoMemory) => void;
}

function getCategoryIcon(cat: StopCategory) {
  switch (cat) {
    case 'flight':
      return <Plane size={14} />;
    case 'hotel':
      return <Building2 size={14} />;
    case 'museum':
      return <Landmark size={14} />;
    case 'food':
      return <Utensils size={14} />;
    case 'shopping':
      return <ShoppingBag size={14} />;
    case 'ferry':
      return <Ship size={14} />;
    case 'cycle':
      return <Bike size={14} />;
    case 'transport':
      return <Car size={14} />;
    default:
      return <Compass size={14} />;
  }
}

function getTransitBadge(mode?: TransitMode) {
  if (!mode) return null;
  const labels: Record<TransitMode, { icon: React.ReactNode; label: string }> = {
    flight: { icon: <Plane size={11} />, label: 'Flight' },
    drive: { icon: <Car size={11} />, label: 'Drive' },
    ferry: { icon: <Ship size={11} />, label: 'Ferry' },
    cycle: { icon: <Bike size={11} />, label: 'e-Bike' },
    train: { icon: <Train size={11} />, label: 'Rail' },
    ropeway: { icon: <Compass size={11} />, label: 'Ropeway' },
    walk: { icon: <Footprints size={11} />, label: 'Walk' },
  };
  const info = labels[mode];
  return (
    <span className="transit-pill">
      {info.icon}
      {info.label}
    </span>
  );
}

export function ItineraryTimeline({
  trip,
  activeDay,
  selectedStopId,
  photos,
  onSelectDay,
  onSelectStop,
  onUpdateStop,
  onAddStop,
  onUploadPhotoForStop,
  onOpenLightbox,
}: ItineraryTimelineProps) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [addingToDay, setAddingToDay] = useState<number | null>(null);
  const [newStopName, setNewStopName] = useState('');
  const [newStopTime, setNewStopTime] = useState('14:00');
  const [newStopArea, setNewStopArea] = useState('');
  const [newStopCat, setNewStopCat] = useState<StopCategory>('sight');
  const [newStopCost, setNewStopCost] = useState('');
  const [newStopNote, setNewStopNote] = useState('');
  const fileTargetRef = useRef<{ dayNumber: number; stopId: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleDays =
    activeDay === 0 ? trip.days : trip.days.filter((d) => d.dayNumber === activeDay);

  const handleOpenPhotoPicker = (dayNumber: number, stopId: string) => {
    fileTargetRef.current = { dayNumber, stopId };
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const target = fileTargetRef.current;
    if (files && files.length > 0 && target) {
      onUploadPhotoForStop(target.dayNumber, target.stopId, files);
    }
    e.target.value = '';
  };

  const submitNewStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingToDay || !newStopName.trim()) return;
    const dayObj = trip.days.find((d) => d.dayNumber === addingToDay);
    const refStop = dayObj?.stops[dayObj.stops.length - 1];
    onAddStop(addingToDay, {
      time: newStopTime || '12:00',
      name: newStopName.trim(),
      area: newStopArea.trim() || dayObj?.region || trip.country,
      category: newStopCat,
      transitToHere: 'walk',
      lat: refStop ? refStop.lat + 0.002 : 34.395,
      lng: refStop ? refStop.lng + 0.002 : 132.455,
      costHkd: newStopCost ? Number(newStopCost) : undefined,
      note: newStopNote.trim() || undefined,
      status: 'visited',
    });
    setAddingToDay(null);
    setNewStopName('');
    setNewStopArea('');
    setNewStopCost('');
    setNewStopNote('');
  };

  const cycleStatus = (current: ItineraryStop['status']): ItineraryStop['status'] => {
    if (current === 'visited') return 'skipped';
    if (current === 'skipped') return 'planned';
    return 'visited';
  };

  return (
    <div className="timeline-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={handleFileChange}
      />

      <div className="timeline-header">
        <div>
          <span className="section-kicker">Day-by-Day Memory Journal</span>
          <h2 className="card-heading">Itinerary & Relived Moments</h2>
        </div>

        <div className="timeline-day-tabs">
          <button
            type="button"
            className={`mini-pill ${activeDay === 0 ? 'active' : ''}`}
            onClick={() => onSelectDay(0)}
          >
            All {trip.days.length} Days
          </button>
          {trip.days.map((d) => (
            <button
              key={d.dayNumber}
              type="button"
              className={`mini-pill ${activeDay === d.dayNumber ? 'active' : ''}`}
              onClick={() => onSelectDay(d.dayNumber)}
            >
              <span className="day-dot" style={{ background: d.color }} />
              Day {d.dayNumber}
            </button>
          ))}
        </div>
      </div>

      <div className="days-stack">
        {visibleDays.map((day) => {
          const stay = trip.hotels.find((h) => h.id === day.stayId);
          return (
            <article key={day.dayNumber} className="day-section">
              <header className="day-banner" style={{ '--day-accent': day.color } as React.CSSProperties}>
                <div className="day-banner-left">
                  <span className="day-number-tag">
                    Day {day.dayNumber} · {day.weekday} {day.date.slice(5)}
                  </span>
                  <h3>{day.title}</h3>
                  <p className="day-subtitle">{day.subtitle}</p>
                </div>
                <div className="day-banner-right">
                  {stay && (
                    <div className="day-stay-pill">
                      <Building2 size={13} />
                      <span>{stay.name}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-subtle-sm"
                    onClick={() => setAddingToDay(day.dayNumber)}
                  >
                    <Plus size={13} />
                    Add Stop
                  </button>
                </div>
              </header>

              {addingToDay === day.dayNumber && (
                <form className="inline-add-form" onSubmit={submitNewStop}>
                  <div className="form-row-grid">
                    <input
                      type="text"
                      placeholder="Place name (e.g. Miyajima Ferry)"
                      value={newStopName}
                      onChange={(e) => setNewStopName(e.target.value)}
                      required
                    />
                    <input
                      type="time"
                      value={newStopTime}
                      onChange={(e) => setNewStopTime(e.target.value)}
                    />
                    <select
                      value={newStopCat}
                      onChange={(e) => setNewStopCat(e.target.value as StopCategory)}
                    >
                      <option value="sight">Sight</option>
                      <option value="museum">Museum</option>
                      <option value="food">Food / Cafe</option>
                      <option value="hotel">Hotel</option>
                      <option value="shopping">Shopping</option>
                      <option value="transport">Transport</option>
                      <option value="ferry">Ferry</option>
                      <option value="cycle">Cycle</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Area"
                      value={newStopArea}
                      onChange={(e) => setNewStopArea(e.target.value)}
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Cost HK$ (opt)"
                      value={newStopCost}
                      onChange={(e) => setNewStopCost(e.target.value)}
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Memory note (optional)"
                    value={newStopNote}
                    onChange={(e) => setNewStopNote(e.target.value)}
                  />
                  <div className="inline-form-actions">
                    <button type="submit" className="btn-primary-sm">
                      Save Stop
                    </button>
                    <button
                      type="button"
                      className="btn-ghost-sm"
                      onClick={() => setAddingToDay(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <ol className="stops-list">
                {day.stops.map((stop, idx) => {
                  const isSelected = stop.id === selectedStopId;
                  const stopPhotos = photos.filter((p) => p.stopId === stop.id);

                  return (
                    <li
                      key={stop.id}
                      className={`stop-row ${isSelected ? 'is-selected' : ''} status-${stop.status}`}
                      onClick={() => onSelectStop(stop, day.dayNumber)}
                    >
                      <div className="stop-rail">
                        <span
                          className="stop-index"
                          style={{ background: stop.status === 'skipped' ? '#94A3B8' : day.color }}
                        >
                          {idx + 1}
                        </span>
                        {idx < day.stops.length - 1 && <span className="stop-line" />}
                      </div>

                      <div className="stop-body">
                        <div className="stop-top-line">
                          <span className="stop-time">
                            <Clock size={12} />
                            {stop.time}
                          </span>
                          <span className="stop-cat-badge">
                            {getCategoryIcon(stop.category)}
                            {stop.category}
                          </span>
                          {getTransitBadge(stop.transitToHere)}
                          <span className="stop-area">
                            <MapPin size={11} />
                            {stop.area}
                          </span>
                          {stop.costHkd !== undefined && (
                            <span className="stop-cost-badge">
                              HK${stop.costHkd.toLocaleString('en-US', {
                                minimumFractionDigits: stop.costHkd % 1 === 0 ? 0 : 2,
                              })}
                            </span>
                          )}
                        </div>

                        <div className="stop-title-row">
                          <div>
                            <h4 className="stop-name">{stop.name}</h4>
                            {stop.englishName && stop.englishName !== stop.name && (
                              <span className="stop-english">{stop.englishName}</span>
                            )}
                          </div>

                          <div
                            className="stop-quick-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={`status-toggle is-${stop.status}`}
                              title="Click to toggle Visited / Skipped / Planned"
                              onClick={() =>
                                onUpdateStop(day.dayNumber, stop.id, {
                                  status: cycleStatus(stop.status),
                                })
                              }
                            >
                              {stop.status === 'skipped' ? (
                                <SkipForward size={12} />
                              ) : (
                                <CheckCircle2 size={12} />
                              )}
                              {stop.status === 'visited'
                                ? 'Visited'
                                : stop.status === 'skipped'
                                  ? 'Skipped'
                                  : 'Planned'}
                            </button>

                            <button
                              type="button"
                              className="icon-action-btn"
                              title="Add photos to this stop"
                              onClick={() => handleOpenPhotoPicker(day.dayNumber, stop.id)}
                            >
                              <Camera size={13} />
                              <span>Photo</span>
                            </button>
                          </div>
                        </div>

                        {editingNoteId === stop.id ? (
                          <div
                            className="note-editor"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <textarea
                              rows={2}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Write what you loved, ordered, or want to remember..."
                            />
                            <div className="inline-form-actions">
                              <button
                                type="button"
                                className="btn-primary-sm"
                                onClick={() => {
                                  onUpdateStop(day.dayNumber, stop.id, { note: noteDraft.trim() });
                                  setEditingNoteId(null);
                                }}
                              >
                                Save Memory
                              </button>
                              <button
                                type="button"
                                className="btn-ghost-sm"
                                onClick={() => setEditingNoteId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p
                            className="stop-note"
                            title="Click to edit memory note"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingNoteId(stop.id);
                              setNoteDraft(stop.note ?? '');
                            }}
                          >
                            {stop.note || 'Add a personal memory note...'}
                          </p>
                        )}

                        {stopPhotos.length > 0 && (
                          <div
                            className="stop-photo-strip"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {stopPhotos.map((photo) => (
                              <button
                                key={photo.id}
                                type="button"
                                className="stop-photo-thumb"
                                onClick={() => onOpenLightbox(photo)}
                              >
                                <img src={photo.dataUrl} alt={photo.caption || stop.name} />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </article>
          );
        })}
      </div>
    </div>
  );
}
