export type StopCategory =
  | 'flight'
  | 'hotel'
  | 'museum'
  | 'sight'
  | 'food'
  | 'shopping'
  | 'transport'
  | 'ferry'
  | 'cycle';

export type TransitMode = 'flight' | 'drive' | 'ferry' | 'cycle' | 'train' | 'walk' | 'ropeway';

export type ExpenseCategory =
  | 'flights'
  | 'hotels'
  | 'transport'
  | 'tickets'
  | 'food'
  | 'cash'
  | 'other';

export interface AirportInfo {
  code: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export interface FlightLeg {
  id: string;
  direction: 'outbound' | 'return';
  airline: string;
  flightCode: string;
  from: AirportInfo;
  to: AirportInfo;
  date: string;
  departTime: string;
  arriveTime: string;
  distanceKm: number;
  notes?: string;
}

export interface HotelStay {
  id: string;
  name: string;
  localName?: string;
  area: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  priceHkd: number;
  paidBy: string;
  lat: number;
  lng: number;
  dayNumbers: number[];
  highlight?: string;
}

export interface ItineraryStop {
  id: string;
  time: string;
  name: string;
  englishName?: string;
  area: string;
  category: StopCategory;
  transitToHere?: TransitMode;
  lat: number;
  lng: number;
  costHkd?: number;
  note?: string;
  status: 'visited' | 'planned' | 'skipped';
  dioramaNodeId?: string;
}

export interface ItineraryDay {
  dayNumber: number;
  date: string;
  weekday: string;
  title: string;
  subtitle: string;
  region: string;
  color: string;
  funnyCaption: string;
  primaryVehicle: TransitMode;
  stayId?: string;
  stops: ItineraryStop[];
}

export interface ExpenseItem {
  id: string;
  name: string;
  category: ExpenseCategory;
  amountHkd: number;
  originalAmount?: number;
  originalCurrency?: 'HKD' | 'JPY' | 'USD' | 'EUR' | 'TWD' | 'KRW';
  paidBy: string;
  remarks?: string;
  isOptionalTripCost?: boolean;
  dayNumber?: number;
}

export interface PhotoMemory {
  id: string;
  tripId: string;
  dayNumber?: number;
  stopId?: string;
  caption: string;
  dataUrl: string;
  takenLabel?: string;
  createdAt: string;
}

export interface TripGuideSection {
  id: string;
  title: string;
  badge: string;
  bullets: string[];
}

export interface Trip {
  id: string;
  title: string;
  subtitle: string;
  country: string;
  countryCode: string;
  startDate: string;
  endDate: string;
  travelers: string[];
  homeCurrency: string;
  localCurrency: string;
  exchangeRateHint: number; // e.g. 1 HKD = 19.5 JPY
  accentColor: string;
  hasSetoDiorama?: boolean;
  theme3d?: 'hiroshima' | 'melbourne' | 'hokkaido';
  summaryNote: string;
  flights: FlightLeg[];
  hotels: HotelStay[];
  days: ItineraryDay[];
  expenses: ExpenseItem[];
  guides: TripGuideSection[];
}
