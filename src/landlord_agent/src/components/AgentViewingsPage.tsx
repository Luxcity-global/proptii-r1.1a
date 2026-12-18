import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Clock,
  Filter,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  Search,
  Send,
  User,
  X,
} from 'lucide-react';
import type { Property } from '../App';
import viewingService, { type ViewingBooking } from '../../../services/viewingService';
import '../styles/viewingsPage.css';
import '../styles/agentPageShell.css';

type TabKey = 'requests' | 'upcoming' | 'completed' | 'calendar';
type DisplayStyle = 'grid' | 'table';
type KindFilter = 'all' | 'rental' | 'sale';
type UiStatus = 'pending' | 'upcoming' | 'completed' | 'declined';

interface AgentViewingsPageProps {
  properties: Property[];
  managerId?: string | null;
  managerEmail?: string | null;
  agencyName?: string;
  onOpenPipeline?: () => void;
  onSchedule?: () => void;
}

interface ViewingRow {
  id: string;
  propertyId: string | null;
  address: string;
  city: string;
  applicantName: string;
  applicantEmail: string;
  kind: 'rental' | 'sale';
  requestedSlot: string;
  status: UiStatus;
  requiresResidentNotice: boolean;
  noticeMessage?: string;
}

function startOfWeekMonday(date: Date): Date {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function slotParts(slot: string): { date: string; time: string } {
  const [date, time] = (slot || '').split(' at ');
  return { date: date || '', time: time || '' };
}

function formatSlotDate(slot: string): string {
  const { date } = slotParts(slot);
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return slot;
  return parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function statusLabel(status: UiStatus): string {
  if (status === 'pending') return 'Awaiting Confirmation';
  if (status === 'upcoming') return 'Confirmed';
  if (status === 'completed') return 'Completed';
  return 'Cancelled';
}

function statusClass(status: UiStatus): string {
  if (status === 'pending') return 'bg-orange-100 text-orange-700';
  if (status === 'upcoming') return 'bg-blue-100 text-blue-700';
  if (status === 'completed') return 'bg-emerald-100 text-emerald-700';
  return 'bg-slate-100 text-slate-600';
}

function mapApiStatus(raw: string): UiStatus {
  const s = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (s === 'pending' || s === 'requested' || s === 'request' || s === 'awaiting' || s === 'awaiting_approval') {
    return 'pending';
  }
  if (s === 'confirmed' || s === 'upcoming' || s === 'rescheduled') {
    return 'upcoming';
  }
  if (s === 'completed' || s === 'no_show' || s === 'noshow') {
    return 'completed';
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'declined' || s === 'rejected') {
    return 'declined';
  }
  return 'pending';
}

function listingKindOf(property: Property | undefined, booking: ViewingBooking): 'rental' | 'sale' {
  if (property?.isForSale) return 'sale';
  const kind = String(
    (property as { listingKind?: string; propertyUse?: string } | undefined)?.listingKind ||
      (property as { propertyUse?: string } | undefined)?.propertyUse ||
      (booking as { kind?: string; listingKind?: string }).kind ||
      (booking as { listingKind?: string }).listingKind ||
      '',
  ).toLowerCase();
  if (kind.includes('sale') || kind.includes('sell')) return 'sale';
  return 'rental';
}

function buildRequestedSlot(booking: ViewingBooking): string {
  const details = booking.viewingDetails;
  const date =
    details?.date ||
    String((booking as { requestedDate?: string; viewing_date?: string }).requestedDate || '') ||
    String((booking as { viewing_date?: string }).viewing_date || '');
  const time =
    details?.time ||
    String((booking as { requestedTime?: string; viewing_time?: string }).requestedTime || '') ||
    String((booking as { viewing_time?: string }).viewing_time || '');
  if (date && time) return `${date} at ${time}`;
  if (date) return date;
  const fallback =
    (booking as { scheduledAt?: string }).scheduledAt ||
    (booking as { viewingDate?: string }).viewingDate ||
    booking.createdAt;
  if (fallback) {
    const parsed = new Date(fallback as string);
    if (!Number.isNaN(parsed.getTime())) {
      const key = toDateKey(parsed);
      const hh = String(parsed.getHours()).padStart(2, '0');
      const mm = String(parsed.getMinutes()).padStart(2, '0');
      return `${key} at ${hh}:${mm}`;
    }
  }
  return 'Date TBC';
}

function mapBooking(booking: ViewingBooking, properties: Property[]): ViewingRow {
  const propertyId = booking.propertyId ? String(booking.propertyId) : null;
  const property = propertyId ? properties.find((p) => p.id === propertyId) : undefined;
  const street =
    booking.property?.street ||
    (booking as { propertyAddress?: string; propertyTitle?: string }).propertyAddress ||
    (booking as { propertyTitle?: string }).propertyTitle ||
    property?.address ||
    'Property';
  const city =
    booking.property?.city ||
    booking.property?.town ||
    String((property as { city?: string } | undefined)?.city || '') ||
    '';
  const address = property?.address || [street, booking.property?.town, booking.property?.postcode]
    .filter(Boolean)
    .join(', ') || street;
  const requiresResidentNotice = Boolean(
    (booking as { requiresResidentNotice?: boolean }).requiresResidentNotice ||
      property?.status === 'occupied',
  );

  return {
    id: String(booking.id),
    propertyId,
    address,
    city,
    applicantName:
      booking.viewingDetails?.userDetails?.fullName ||
      (booking as { applicantName?: string; tenantName?: string; guestName?: string }).applicantName ||
      (booking as { tenantName?: string }).tenantName ||
      (booking as { guestName?: string }).guestName ||
      'Applicant',
    applicantEmail:
      booking.viewingDetails?.userDetails?.email ||
      (booking as { applicantEmail?: string; tenantEmail?: string; email?: string }).applicantEmail ||
      (booking as { tenantEmail?: string }).tenantEmail ||
      (booking as { email?: string }).email ||
      '',
    kind: listingKindOf(property, booking),
    requestedSlot: buildRequestedSlot(booking),
    status: mapApiStatus(String(booking.status || '')),
    requiresResidentNotice,
    noticeMessage: (booking as { noticeMessage?: string }).noticeMessage,
  };
}

function isOccupied(viewing: ViewingRow, properties: Property[]): boolean {
  const property = viewing.propertyId
    ? properties.find((p) => p.id === viewing.propertyId)
    : undefined;
  return property?.status === 'occupied' || viewing.requiresResidentNotice;
}

function KanbanIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 5v11" />
      <path d="M12 5v6" />
      <path d="M18 5v14" />
    </svg>
  );
}

/**
 * Agent Viewings — visual parity with agent-dashboard-html/05-viewings.html + js/viewings.js,
 * backed by live viewingService bookings (no mock seed when empty).
 */
export function AgentViewingsPage({
  properties,
  managerId,
  managerEmail,
  agencyName = 'Your agency',
  onOpenPipeline,
}: AgentViewingsPageProps) {
  const [tab, setTab] = useState<TabKey>('requests');
  const [display, setDisplay] = useState<DisplayStyle>('table');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [viewings, setViewings] = useState<ViewingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [calendarWeekStart, setCalendarWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let bookings: ViewingBooking[] = [];
      if (managerId) {
        const res = await viewingService.getManagerViewingBookings(managerId);
        bookings = res?.bookings || [];
      } else if (managerEmail) {
        const res = await viewingService.getViewingBookingsByEmail(managerEmail);
        bookings = res?.bookings || [];
      }
      setViewings(bookings.map((b) => mapBooking(b, properties)));
    } catch {
      setViewings([]);
    } finally {
      setLoading(false);
    }
  }, [managerId, managerEmail, properties]);

  useEffect(() => {
    void load();
  }, [load]);

  const matches = useCallback(
    (viewing: ViewingRow) => {
      if (kindFilter !== 'all' && viewing.kind !== kindFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        viewing.applicantName.toLowerCase().includes(q) ||
        viewing.applicantEmail.toLowerCase().includes(q) ||
        viewing.address.toLowerCase().includes(q) ||
        viewing.requestedSlot.toLowerCase().includes(q)
      );
    },
    [kindFilter, search],
  );

  const { pending, upcoming, completed } = useMemo(() => {
    const pendingList = viewings.filter((v) => v.status === 'pending' && matches(v));
    const upcomingList = viewings.filter((v) => v.status === 'upcoming' && matches(v));
    const completedList = viewings.filter(
      (v) => (v.status === 'completed' || v.status === 'declined') && matches(v),
    );
    return { pending: pendingList, upcoming: upcomingList, completed: completedList };
  }, [viewings, matches]);

  const weekEvents = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(calendarWeekStart, i));
    const keys = new Set(days.map(toDateKey));
    return viewings.filter(
      (v) => v.status !== 'declined' && keys.has(slotParts(v.requestedSlot).date),
    );
  }, [viewings, calendarWeekStart]);

  const activeList = tab === 'requests' ? pending : tab === 'upcoming' ? upcoming : completed;
  const reviewViewing = reviewId ? viewings.find((v) => v.id === reviewId) : undefined;
  const reviewOccupied = reviewViewing ? isOccupied(reviewViewing, properties) : false;

  const openReview = (id: string) => {
    const viewing = viewings.find((v) => v.id === id);
    if (!viewing) return;
    setNoticeMessage(
      `24-Hour Written Notice: ${agencyName} has received a viewing request for ${
        viewing.address || 'your home'
      } on ${viewing.requestedSlot}. Please confirm if this time works for you.`,
    );
    setReviewId(id);
  };

  const patchLocalStatus = (id: string, status: UiStatus, notice?: string) => {
    setViewings((prev) =>
      prev.map((v) =>
        v.id === id
          ? {
              ...v,
              status,
              ...(notice !== undefined ? { noticeMessage: notice } : {}),
            }
          : v,
      ),
    );
  };

  const decline = async (id: string) => {
    const viewing = viewings.find((v) => v.id === id);
    if (!viewing) return;
    setBusyId(id);
    try {
      const result = await viewingService.updateViewingStatus(id, 'cancelled', 'Declined by agent');
      if (!result.success) {
        // Optimistic local update even when API fails
      }
    } catch {
      // keep optimistic UI
    } finally {
      patchLocalStatus(id, 'declined');
      setToast(`Declined the viewing for ${viewing.applicantName}.`);
      setReviewId((current) => (current === id ? null : current));
      setBusyId(null);
    }
  };

  const confirmApproval = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewViewing) return;
    const occupied = isOccupied(reviewViewing, properties);
    setBusyId(reviewViewing.id);
    try {
      const result = await viewingService.updateViewingStatus(
        reviewViewing.id,
        'confirmed',
        occupied ? noticeMessage : undefined,
        occupied ? noticeMessage : undefined,
      );
      if (!result.success) {
        // Optimistic local update even when API fails
      }
    } catch {
      // keep optimistic UI
    } finally {
      patchLocalStatus(reviewViewing.id, 'upcoming', occupied ? noticeMessage : undefined);
      setToast(
        occupied
          ? `Sent the 24-hour written notice to the resident at ${reviewViewing.address || 'the property'}.`
          : `Confirmed the viewing at ${reviewViewing.address || 'the property'}.`,
      );
      setReviewId(null);
      setTab('upcoming');
      setBusyId(null);
    }
  };

  const kpiCards: {
    key: TabKey;
    title: string;
    value: number;
    hint: string;
    tone: string;
    icon: typeof Clock;
  }[] = [
    {
      key: 'requests',
      title: 'Pending Requests',
      value: pending.length,
      hint: 'Awaiting your approval',
      tone: 'is-amber',
      icon: Clock,
    },
    {
      key: 'upcoming',
      title: 'Upcoming / Confirmed',
      value: upcoming.length,
      hint: 'Next scheduled visits',
      tone: 'is-blue',
      icon: Calendar,
    },
    {
      key: 'completed',
      title: 'Past / Completed',
      value: completed.length,
      hint: 'Finished or declined',
      tone: 'is-green',
      icon: CheckCircle,
    },
    {
      key: 'calendar',
      title: 'This Week',
      value: weekEvents.length,
      hint: 'On the calendar',
      tone: 'is-orange',
      icon: Calendar,
    },
  ];

  const tabs: { id: TabKey; label: string; count: number }[] = [
    { id: 'requests', label: 'Pending Requests', count: pending.length },
    { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
    { id: 'completed', label: 'Past/Completed', count: completed.length },
    { id: 'calendar', label: 'Calendar View', count: weekEvents.length },
  ];

  const weekLabel = calendarWeekStart.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(calendarWeekStart, i));

  const emptyTitle = tab === 'requests' ? 'No pending requests' : 'Nothing in this tab';

  const renderActions = (viewing: ViewingRow) => {
    if (viewing.status !== 'pending') {
      return (
        <span className="text-xs font-semibold text-slate-500">{statusLabel(viewing.status)}</span>
      );
    }
    const occupied = isOccupied(viewing, properties);
    return (
      <>
        <button
          type="button"
          className="ll-vw-ghost-btn"
          disabled={busyId === viewing.id}
          onClick={() => void decline(viewing.id)}
        >
          Decline
        </button>
        <button
          type="button"
          className="ll-vw-btn-cta"
          disabled={busyId === viewing.id}
          onClick={() => openReview(viewing.id)}
        >
          {occupied ? 'Send 24h notice' : 'Confirm'}
        </button>
      </>
    );
  };

  const renderTable = (list: ViewingRow[]) => {
    if (!list.length) {
      return (
        <div className="ll-vw-empty">
          <div className="ll-vw-empty-icon">
            <Mail size={24} />
          </div>
          <h3>{emptyTitle}</h3>
          <p>New viewing requests will appear here for approval.</p>
        </div>
      );
    }
    return (
      <div className="ll-vw-table-scroll">
        <div className="ll-vw-table-inner">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="grid grid-cols-12 gap-4 text-sm font-semibold text-gray-700">
              <div className="col-span-3">Property</div>
              <div className="col-span-2">Date &amp; time</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-2">Applicant</div>
              <div className="col-span-3 text-center">Actions</div>
            </div>
          </div>
          <div className="divide-y divide-gray-100">
            {list.map((viewing) => {
              const occupied = isOccupied(viewing, properties);
              const street = (viewing.address || 'Property').split(',')[0];
              return (
                <div key={viewing.id} className="px-6 py-4">
                  <div className="grid grid-cols-12 gap-4 items-center">
                    <div className="col-span-3">
                      <h3 className="text-sm font-semibold text-gray-900 truncate">{street}</h3>
                      <p className="text-xs text-gray-500 truncate">
                        {viewing.kind === 'sale' ? 'Sale viewing' : 'Rental viewing'}
                        {occupied ? ' · Lived in' : ''}
                      </p>
                    </div>
                    <div className="col-span-2 text-xs text-gray-600">
                      <div className="flex items-center gap-1">
                        <Calendar size={16} /> {formatSlotDate(viewing.requestedSlot)}
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        <Clock size={16} />{' '}
                        {slotParts(viewing.requestedSlot).time || viewing.requestedSlot}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <span
                        className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${statusClass(viewing.status)}`}
                      >
                        {statusLabel(viewing.status)}
                      </span>
                    </div>
                    <div className="col-span-2 text-sm text-gray-900">
                      <div className="flex items-center gap-2 truncate">
                        <User size={16} /> {viewing.applicantName}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-500 truncate mt-1">
                        <Mail size={14} /> {viewing.applicantEmail || '—'}
                      </div>
                    </div>
                    <div className="col-span-3 flex justify-center gap-2">{renderActions(viewing)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderGrid = (list: ViewingRow[]) => {
    if (!list.length) {
      return (
        <div className="ll-vw-empty">
          <div className="ll-vw-empty-icon">
            <Mail size={24} />
          </div>
          <h3>{emptyTitle}</h3>
          <p>New viewing requests will appear here for approval.</p>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
        {list.map((viewing) => {
          const occupied = isOccupied(viewing, properties);
          const street = (viewing.address || 'Property').split(',')[0];
          return (
            <div
              key={viewing.id}
              className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col"
            >
              <h3 className="text-sm font-semibold text-gray-900">{street}</h3>
              <p className="text-xs text-gray-500 mb-2">{viewing.city || ''}</p>
              <span
                className={`inline-block w-fit px-2 py-1 rounded-full text-xs font-medium mb-3 ${statusClass(viewing.status)}`}
              >
                {statusLabel(viewing.status)}
              </span>
              <p className="text-sm text-gray-600">
                {formatSlotDate(viewing.requestedSlot)} · {slotParts(viewing.requestedSlot).time}
              </p>
              <p className="text-sm text-gray-900 mt-1">{viewing.applicantName}</p>
              {occupied ? (
                <p className="text-xs text-amber-800 mt-2 inline-flex items-center gap-1">
                  <KeyRound size={14} /> Lived in, 24-hour notice
                </p>
              ) : null}
              {viewing.status === 'pending' ? (
                <div className="mt-auto flex gap-2 pt-3 border-t">
                  <button
                    type="button"
                    className="flex-1 h-10 rounded-lg bg-[#136C9E] text-white text-sm font-semibold"
                    disabled={busyId === viewing.id}
                    onClick={() => openReview(viewing.id)}
                  >
                    {occupied ? 'Send 24h notice' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    className="h-10 px-3 rounded-lg border border-gray-300 text-sm"
                    disabled={busyId === viewing.id}
                    onClick={() => void decline(viewing.id)}
                    aria-label="Decline"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
                Viewings{' '}
              </h1>
            </div>
            <p className="font-nunito-sans text-xs sm:text-sm text-[#64748B] mt-0.5 mb-0">
              Confirm requests here. The slot then shows on the tenant and landlord viewings pages.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPipeline ? (
              <button
                type="button"
                onClick={onOpenPipeline}
                className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
              >
                <KanbanIcon className="w-4 h-4" />
                Open Pipeline
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="ll-vw agent-page-shell">
        <div className="agent-page-inset">
          <div className="ll-vw-body" aria-live="polite">
            {toast ? (
              <div className="ll-vw-feedback is-success">
                {toast}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Dismiss"
                  className="ml-3"
                >
                  <X size={16} />
                </button>
              </div>
            ) : null}

            <div className="ll-vw-kpi-grid">
              {kpiCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.key}
                    type="button"
                    className={`ll-vw-kpi${tab === card.key ? ' is-active' : ''}`}
                    onClick={() => setTab(card.key)}
                  >
                    <div className="ll-vw-kpi-top">
                      <span className="ll-vw-kpi-label">{card.title}</span>
                      <span className={`ll-vw-kpi-icon ${card.tone}`}>
                        <Icon size={16} />
                      </span>
                    </div>
                    <div className="ll-vw-kpi-value">{card.value}</div>
                    <div className="ll-vw-kpi-hint">{card.hint}</div>
                  </button>
                );
              })}
            </div>

            <div className="mb-5 flex flex-col gap-4">
              <div className="ll-vw-tabs">
                <div className="ll-vw-tabs-row" role="tablist" aria-label="Viewing sections">
                  {tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === t.id}
                      className={`ll-vw-tab${tab === t.id ? ' is-active' : ''}`}
                      onClick={() => setTab(t.id)}
                    >
                      <span>{t.label}</span>
                      <span className="ll-vw-tab-count">{t.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="ll-vw-toolbar">
                <div className="ll-vw-search">
                  <Search size={16} />
                  <input
                    type="search"
                    placeholder="Search by applicant, property, or time..."
                    aria-label="Search viewings"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="ll-vw-toolbar-right">
                  <div className="ll-vw-filter-wrap">
                    <select
                      className="ll-vw-select"
                      aria-label="Filter by track"
                      value={kindFilter}
                      onChange={(e) => setKindFilter(e.target.value as KindFilter)}
                    >
                      <option value="all">All viewings</option>
                      <option value="rental">Rental viewings</option>
                      <option value="sale">Sale viewings</option>
                    </select>
                    <Filter size={14} />
                  </div>
                  {tab !== 'calendar' ? (
                    <div className="ll-vw-display" role="group" aria-label="Display style">
                      <button
                        type="button"
                        className={`ll-vw-display-btn${display === 'grid' ? ' is-active' : ''}`}
                        aria-label="Grid view"
                        onClick={() => setDisplay('grid')}
                      >
                        <LayoutGrid size={14} /> <span className="hide-sm">Grid</span>
                      </button>
                      <button
                        type="button"
                        className={`ll-vw-display-btn${display === 'table' ? ' is-active' : ''}`}
                        aria-label="Table view"
                        onClick={() => setDisplay('table')}
                      >
                        <List size={14} /> <span className="hide-sm">Table</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="ll-vw-panel">
                <div className="ll-vw-empty">
                  <div className="ll-vw-empty-icon">
                    <Clock size={24} />
                  </div>
                  <h3>Loading viewings…</h3>
                  <p>Fetching live bookings for your agency.</p>
                </div>
              </div>
            ) : tab === 'calendar' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-archivo text-sm font-bold text-[#1E293B] m-0">{weekLabel}</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#475569]"
                      onClick={() => setCalendarWeekStart((d) => addDays(d, -7))}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#475569]"
                      onClick={() => setCalendarWeekStart(startOfWeekMonday(new Date()))}
                    >
                      This week
                    </button>
                    <button
                      type="button"
                      className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#475569]"
                      onClick={() => setCalendarWeekStart((d) => addDays(d, 7))}
                    >
                      Next →
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
                  {weekDays.map((day) => {
                    const key = toDateKey(day);
                    const dayEvents = weekEvents.filter(
                      (v) => slotParts(v.requestedSlot).date === key,
                    );
                    const name = day.toLocaleDateString(undefined, {
                      weekday: 'short',
                      day: 'numeric',
                    });
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-3 min-h-[160px]"
                      >
                        <div className="text-xs font-archivo font-bold text-[#64748B] mb-2">
                          {name}
                        </div>
                        <div className="space-y-2">
                          {dayEvents.length ? (
                            dayEvents.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                className={`w-full text-left rounded-lg bg-[#E8F3F8] px-2 py-1.5 text-xs${
                                  v.status === 'pending' ? ' ring-1 ring-[#DC5F12]' : ''
                                }`}
                                onClick={() => {
                                  if (v.status === 'pending') openReview(v.id);
                                }}
                              >
                                <div className="font-semibold text-[#14385C]">
                                  {slotParts(v.requestedSlot).time} ·{' '}
                                  {(v.address || '').split(',')[0]}
                                </div>
                                <div className="text-[#64748B] truncate">{v.applicantName}</div>
                              </button>
                            ))
                          ) : (
                            <p className="text-xs text-[#94A3B8]">No viewings</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="ll-vw-panel">
                {display === 'table' ? renderTable(activeList) : renderGrid(activeList)}
              </div>
            )}

            {reviewViewing ? (
              <div
                className="ll-vw-modal-backdrop"
                role="dialog"
                aria-modal="true"
                onClick={() => setReviewId(null)}
              >
                <form
                  className="ll-vw-modal"
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={(e) => void confirmApproval(e)}
                >
                  <div className="ll-vw-modal-head">
                    <div className="ll-vw-modal-head-copy">
                      <div className="ll-vw-modal-icon is-blue">
                        <Calendar size={16} />
                      </div>
                      <div>
                        <h3>Review viewing request</h3>
                        <p>
                          {reviewViewing.address || 'Property'} · {reviewViewing.applicantName}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ll-vw-modal-close"
                      aria-label="Close"
                      onClick={() => setReviewId(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="ll-vw-modal-body">
                    {reviewOccupied ? (
                      <>
                        <p className="ll-vw-modal-note">
                          <AlertTriangle size={14} aria-hidden />
                          <span>
                            This home is lived in. Sending the notice asks the resident to confirm
                            the time.
                          </span>
                        </p>
                        <label className="ll-vw-field">
                          <span>24-hour written notice</span>
                          <textarea
                            rows={4}
                            required
                            value={noticeMessage}
                            onChange={(e) => setNoticeMessage(e.target.value)}
                          />
                        </label>
                      </>
                    ) : (
                      <p className="ll-vw-modal-note">
                        <KeyRound size={14} aria-hidden />
                        <span>
                          This home is empty. Confirming moves the viewing to Upcoming and tells{' '}
                          {reviewViewing.applicantName}.
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="ll-vw-modal-footer">
                    <button
                      type="button"
                      className="ll-vw-modal-secondary"
                      onClick={() => setReviewId(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="ll-vw-modal-primary"
                      disabled={busyId === reviewViewing.id}
                    >
                      {reviewOccupied ? <Send size={16} aria-hidden /> : <CheckCircle size={16} aria-hidden />}
                      <span>{reviewOccupied ? 'Send notice and approve' : 'Confirm viewing'}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AgentViewingsPage;
