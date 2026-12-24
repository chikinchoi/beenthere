import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import type { PhotoMemory, Trip } from '../types/travel';

interface PhotoVaultProps {
  trip: Trip;
  photos: PhotoMemory[];
  onUploadPhotos: (files: FileList, dayNumber?: number, stopId?: string, caption?: string) => void;
  onDeletePhoto: (photoId: string) => void;
  lightboxPhoto: PhotoMemory | null;
  onOpenLightbox: (photo: PhotoMemory | null) => void;
}

export function PhotoVault({
  trip,
  photos,
  onUploadPhotos,
  onDeletePhoto,
  lightboxPhoto,
  onOpenLightbox,
}: PhotoVaultProps) {
  const [filterDay, setFilterDay] = useState<number>(0);
  const [uploadDay, setUploadDay] = useState<number>(1);
  const [uploadStopId, setUploadStopId] = useState<string>('');
  const [caption, setCaption] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedDayObj = trip.days.find((d) => d.dayNumber === uploadDay);
  const visiblePhotos =
    filterDay === 0 ? photos : photos.filter((p) => p.dayNumber === filterDay);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadPhotos(files, uploadDay, uploadStopId || undefined, caption.trim() || undefined);
    setCaption('');
  };

  return (
    <div className="vault-view">
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <span className="section-kicker">Saved Locally in IndexedDB · Zero Storage Fees</span>
            <h2 className="card-heading">Photo Memory Vault ({photos.length})</h2>
          </div>
          <div className="map-filter-row">
            <button
              type="button"
              className={`mini-pill ${filterDay === 0 ? 'active' : ''}`}
              onClick={() => setFilterDay(0)}
            >
              All ({photos.length})
            </button>
            {trip.days.map((d) => {
              const count = photos.filter((p) => p.dayNumber === d.dayNumber).length;
              return (
                <button
                  key={d.dayNumber}
                  type="button"
                  className={`mini-pill ${filterDay === d.dayNumber ? 'active' : ''}`}
                  onClick={() => setFilterDay(d.dayNumber)}
                >
                  D{d.dayNumber} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Upload Dropzone Bar */}
        <div className="upload-bar">
          <div className="upload-controls">
            <select
              value={uploadDay}
              onChange={(e) => {
                setUploadDay(Number(e.target.value));
                setUploadStopId('');
              }}
            >
              {trip.days.map((d) => (
                <option key={d.dayNumber} value={d.dayNumber}>
                  Day {d.dayNumber} · {d.region}
                </option>
              ))}
            </select>

            <select value={uploadStopId} onChange={(e) => setUploadStopId(e.target.value)}>
              <option value="">Attach to Day (general)</option>
              {selectedDayObj?.stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.time} · {s.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              placeholder="Caption (optional, e.g. Sunset at Yellow Pumpkin!)"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />

            <button
              type="button"
              className="btn-primary-sm"
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus size={15} />
              Upload Photos
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {visiblePhotos.length === 0 ? (
          <div className="empty-vault">
            <Camera size={32} />
            <h3>No photos added for this view yet</h3>
            <p>
              Drop in your favorite shots from Hiroshima, Simose, Onomichi Cat Alley, or Naoshima’s
              Yellow Pumpkin — photos are auto-compressed and linked right onto your itinerary stops.
            </p>
            <button
              type="button"
              className="btn-subtle-sm"
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus size={14} />
              Pick Photos from Device
            </button>
          </div>
        ) : (
          <div className="photo-masonry">
            {visiblePhotos.map((photo) => {
              const day = trip.days.find((d) => d.dayNumber === photo.dayNumber);
              const stop = day?.stops.find((s) => s.id === photo.stopId);
              return (
                <figure key={photo.id} className="photo-card">
                  <button
                    type="button"
                    className="photo-frame-btn"
                    onClick={() => onOpenLightbox(photo)}
                  >
                    <img src={photo.dataUrl} alt={photo.caption || 'Trip memory'} />
                  </button>
                  <figcaption className="photo-card-meta">
                    <div>
                      <span className="photo-tag">
                        {photo.dayNumber ? `Day ${photo.dayNumber}` : 'Trip'}
                        {stop ? ` · ${stop.name}` : ''}
                      </span>
                      {photo.caption && <p className="photo-caption">{photo.caption}</p>}
                    </div>
                    <button
                      type="button"
                      className="trash-btn"
                      title="Delete photo"
                      onClick={() => onDeletePhoto(photo.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </section>

      {lightboxPhoto && (
        <div className="modal-backdrop" onClick={() => onOpenLightbox(null)}>
          <div className="lightbox-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => onOpenLightbox(null)}
            >
              <X size={20} />
            </button>
            <img src={lightboxPhoto.dataUrl} alt={lightboxPhoto.caption || 'Travel memory'} />
            <div className="lightbox-bar">
              <span>
                {lightboxPhoto.dayNumber ? `Day ${lightboxPhoto.dayNumber}` : trip.title}
                {lightboxPhoto.caption ? ` — ${lightboxPhoto.caption}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
